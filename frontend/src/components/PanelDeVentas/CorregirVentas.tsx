import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Camera, Mail, Trash2, Upload, User } from "lucide-react";
import { describeError } from "../../api/client";
import { dejarlaLibre, deshacerElEstado, deshacerPasarALaBase, deshacerSuPct, pasarALaBase, ponerleSuPct } from "../../api/corregir";
import { avisosAlTerminarVarios, terminarVarios, type AvisosAlTerminarVarios } from "../../api/fichaDelContrato";
import { deshacerLaSubida, recordarElArmado, subirLaFotoTu } from "../../api/panelDeVentas";
import { useFixtureStore } from "../../store/fixtureStore";
import { deshacerElAviso, resolverElAviso } from "../../api/avisosDeQuienMonta";
import { corregirPrecio, deshacerPrecio } from "../../api/precioSinForma";
import { getSpaceByCode, updateSpaceStatus } from "../../api/spaces";
import { Dialogo } from "./comunes";
import DatosPorCorregir, { type AvisoDeLaPagina } from "./DatosPorCorregir";
import { casosDeVentas, puntosDelPct, type BotonDelCaso, type CasoPorCorregir, type EntradaDeCorregir } from "./corregir";
import { fecha, plural } from "./ventas";
import { listaY } from "./ficha";

const TerminarContrato = lazy(() => import("../Contrato/TerminarContrato"));

/**
 * «Datos por corregir» del Panel de ventas (etapa 5 D; MAPA §3.7, ronda 16,
 * dibujos 01 a 04): los casos de `corregir.ts` y lo que hace cada botón.
 *
 * · Lo que no avisa a nadie trae «Deshacer» 10 minutos (decisión 1): pasarlo a
 *   la base, «¿al mes o el total?», ponerle su % o la cara entera, liberarla.
 * · Lo que avisa por correo no se deshace: cancelar el contrato de la base,
 *   terminar lo que queda de una participación, pedirle la foto a quien monta.
 * · Ronda 19 (decisiones del dueño, 30 dic 2026): «Subir la foto tú» en
 *   «Montaje sin reporte» (el de «Revisar el armado»: se deshace 10 minutos) y
 *   «Dejarla libre» en «Ocupado sin contrato» (borra la marca vieja del plano:
 *   no se deshace). «Distribución para revisar» queda con «Revisar la cara».
 * · Lo que se hace en otra pantalla lleva ahí: Diseñar el plano, Vender, la cara
 *   en Distribuir.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface DatosDeCorregir {
  entrada: EntradaDeCorregir;
  cargando: boolean;
  /** «Hoy, 16 dic 2026» del día de Colombia. */
  hoy: string;
  /** Si la sede es la de ejemplo (no sale ningún correo). */
  deEjemplo: boolean;
  acciones: {
    /** Vuelve al panel (con el aviso de lo último hecho, si se quiere). */
    volver: () => void;
    /** Diseñar el plano (2D). */
    abrirDiseno: () => void;
    /** «Volver a venderla por partes»: el mueble, en Diseñar el plano. */
    venderlaPorPartes: (fixtureId: string | null) => void;
    /** La cara, en Distribuir. */
    abrirLaCara: (fixtureId: string, cara: "A" | "B") => void;
    /** Vender con ese espacio (registrar su contrato). */
    registrar: (espacio: string) => void;
    /** «Apartarla de verdad»: la marca a mano sale y se abre Vender con ese espacio. */
    apartar: (espacio: string) => void;
    /** Algo cambió: se relee lo comercial, la importación, el precio y el montaje. */
    recargar: () => void;
  };
}

type Dlg =
  | { tipo: "pct"; caso: CasoPorCorregir }
  | { tipo: "foto"; caso: CasoPorCorregir }
  | { tipo: "terminar"; caso: CasoPorCorregir }
  | { tipo: "cancelar"; caso: CasoPorCorregir; spaceId: number; leaseId: number };

export default function CorregirVentas({ datos }: { datos: DatosDeCorregir }) {
  const { entrada, acciones } = datos;
  const casos = useMemo(() => casosDeVentas(entrada), [entrada]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  /** «Pedirle la foto» ya se hizo hoy (una vez al día). */
  const [pedidas, setPedidas] = useState<Set<string>>(new Set());

  const [avisos, setAvisos] = useState<AvisoDeLaPagina[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), deshacer ? 12_000 : 8_000);
  }, []);
  /** Lo hecho: se relee todo y el aviso trae «Deshacer» si no avisó a nadie. */
  const listo = (texto: string, deshacer?: () => Promise<unknown>) => {
    acciones.recargar();
    avisar(texto, deshacer ? async () => { await deshacer(); acciones.recargar(); } : undefined);
  };
  const correr = async (caso: CasoPorCorregir, accion: string, hacer: () => Promise<void>) => {
    setOcupado(`${caso.clave}|${accion}`);
    try { await hacer(); } catch (e) { avisar(describeError(e, "No se pudo hacer. Prueba de nuevo.")); } finally { setOcupado(null); }
  };

  const casosVisibles = useMemo(() => casos.map((c) => {
    if (c.clave.startsWith("mv-") && pedidas.has(c.clave)) {
      return { ...c, botones: c.botones.map((b) => (b.accion === "pedirle-la-foto" ? { ...b, deshabilitado: "Ya se la pediste hoy: llega con la foto." } : b)) };
    }
    return c;
  }), [casos, pedidas]);

  const onBoton = (caso: CasoPorCorregir, b: BotonDelCaso) => {
    const d = caso.datos ?? {};
    const espacio = String(d.espacio ?? "");
    const codigo = String(d.codigo ?? espacio);
    switch (b.accion) {
      case "ubicar-en-el-plano": case "abrir-diseno": acciones.abrirDiseno(); return;
      case "venderla-por-partes": acciones.venderlaPorPartes((d.fixtureId as string | null) ?? null); return;
      case "abrir-la-cara": if (d.fixtureId) acciones.abrirLaCara(String(d.fixtureId), (d.cara as "A" | "B") ?? "A"); return;
      case "registrar-su-contrato": acciones.registrar(espacio); return;
      case "apartarla-de-verdad": acciones.apartar(espacio); return;
      case "ponerle-su-pct": setDlg({ tipo: "pct", caso }); return;
      case "subir-la-foto-tu": setDlg({ tipo: "foto", caso }); return;
      // Ronda 17 [C-8]: descartar el aviso de quien monta. No le avisa a nadie: se deshace.
      case "descartar-aviso": {
        const id = Number(d.aviso);
        void correr(caso, b.accion, async () => {
          await resolverElAviso(id, "descartar");
          listo(`Descartaste el aviso de ${String(d.autor || "quien monta")} sobre ${codigo}.`, () => deshacerElAviso(id));
        });
        return;
      }
      case "dejarla-libre": {
        const sedeDelPlano = String(d.sede ?? "");
        void correr(caso, b.accion, async () => {
          const plano = useFixtureStore.getState();
          // Lo que esta pantalla tenga sin guardar sube primero: así el plano
          // que se vuelve a guardar es el de todos y no se pisa nada.
          if (plano.dirty[sedeDelPlano]) await plano.flushPending();
          try {
            await dejarlaLibre(espacio, useFixtureStore.getState().serverRev[sedeDelPlano] ?? null);
          } catch (e) {
            // Otra persona guardó el plano en el medio (409 `layout_conflict`):
            // no se cambió nada. Se trae lo de ahora y el aviso lo dice con las
            // palabras del servidor.
            if ((e as { response?: { status?: number } })?.response?.status === 409) {
              acciones.recargar();
              void useFixtureStore.getState().pollForChanges();
            }
            throw e;
          }
          // El plano tiene otra revisión: la pantalla la trae (sin cambios que
          // ver), así el próximo guardado de Diseñar el plano no choca.
          void useFixtureStore.getState().pollForChanges();
          listo(`Dejaste libre ${codigo}: se borró la marca «Ocupado» vieja del plano. No se deshace.`);
        });
        return;
      }
      case "terminar-lo-que-queda": setDlg({ tipo: "terminar", caso }); return;
      case "cancelar-de-la-base":
        void correr(caso, b.accion, async () => {
          const s = await getSpaceByCode(espacio);
          const lease = s?.active_lease ?? s?.upcoming_lease ?? null;
          if (!s || !lease) throw new Error("Ese contrato ya no está: recarga la página.");
          setDlg({ tipo: "cancelar", caso, spaceId: s.id, leaseId: lease.id });
        });
        return;
      case "pasar-a-la-base":
        void correr(caso, b.accion, async () => {
          await pasarALaBase(espacio);
          listo(`Pasaste a la base el contrato de ${codigo}.`, () => deshacerPasarALaBase(espacio));
        });
        return;
      case "es-al-mes": case "es-el-total": {
        const contratos = (d.contratos as { leaseId: number; valor: number }[]) ?? [];
        const modo = b.accion === "es-al-mes" ? "mensual" : "total";
        void correr(caso, b.accion, async () => {
          await corregirPrecio(modo, contratos.map((c) => ({ lease_id: c.leaseId, valor: c.valor })));
          listo(`Marcaste ${contratos.length === 1 ? "el contrato" : `los ${contratos.length} contratos`} como valor ${modo === "mensual" ? "al mes" : "total"}.`,
            () => deshacerPrecio(contratos.map((c) => c.leaseId)));
        });
        return;
      }
      case "es-la-cara-entera": {
        const leaseId = Number(d.leaseId);
        void correr(caso, b.accion, async () => {
          await ponerleSuPct(leaseId, 10_000);
          listo(`Dejaste el contrato ${codigo} como la cara entera.`, () => deshacerSuPct(leaseId));
        });
        return;
      }
      case "liberarla":
        void correr(caso, b.accion, async () => {
          const s = await getSpaceByCode(espacio);
          if (!s) throw new Error("Ese espacio ya no está: recarga la página.");
          await updateSpaceStatus(s.id, "free");
          listo(`Liberaste ${codigo}.`, () => deshacerElEstado(s.id));
        });
        return;
      case "pedirle-la-foto": {
        const leaseId = Number(d.leaseId);
        void correr(caso, b.accion, async () => {
          const r = await recordarElArmado(leaseId);
          setPedidas((p) => new Set(p).add(caso.clave));
          const a = r.a.length === 1 ? r.a[0] : "quien monta";
          avisar(r.sede_de_ejemplo ? `Le pediste a ${a} la foto de ${codigo}. En la sede de ejemplo no sale ningún correo.` : `Le pediste a ${a} la foto de ${codigo}.`);
        });
        return;
      }
    }
  };

  const deshacer = async (a: AvisoDeLaPagina) => {
    setAvisos((x) => x.filter((y) => y.id !== a.id));
    try { await a.deshacer?.(); avisar("Listo: se deshizo."); } catch (e) { avisar(describeError(e, "No se pudo deshacer.")); }
  };

  return (
    <DatosPorCorregir sede={entrada.sede} panel="Panel de ventas" casos={casosVisibles} cargando={datos.cargando} ocupado={ocupado}
      onBoton={onBoton} onVolver={acciones.volver} avisos={avisos} onDeshacer={(a) => void deshacer(a)}>
      {dlg?.tipo === "pct" && (
        <PonerleSuPct caso={dlg.caso} onCerrar={() => setDlg(null)}
          onListo={(pct, leaseId) => { setDlg(null); listo(`Le pusiste el ${pct} al contrato ${String(dlg.caso.datos?.codigo ?? "")}.`, () => deshacerSuPct(leaseId)); }} />
      )}
      {dlg?.tipo === "foto" && (
        <SubirLaFotoDelCaso caso={dlg.caso} sede={entrada.sede} quienMonta={entrada.quienMonta} onCerrar={() => setDlg(null)}
          onListo={(texto, deshacer) => { setDlg(null); listo(texto, deshacer); }} />
      )}
      {dlg?.tipo === "terminar" && (
        <TerminarLoQueQueda caso={dlg.caso} hoy={datos.hoy} quienMonta={entrada.quienMonta} onCerrar={() => setDlg(null)}
          onListo={(texto) => { setDlg(null); acciones.recargar(); avisar(texto); }} />
      )}
      {dlg?.tipo === "cancelar" && (
        <Suspense fallback={null}>
          <TerminarContrato spaceId={dlg.spaceId} leaseId={dlg.leaseId} nombre={String(dlg.caso.datos?.codigo ?? "")}
            onCerrar={() => setDlg(null)} onTerminado={(t) => { setDlg(null); acciones.recargar(); avisar(t); }} />
        </Suspense>
      )}
    </DatosPorCorregir>
  );
}

/** «Subir la foto del armado de …» (ronda 19, decisión 1, dibujo 1-A): el de
 *  «Revisar el armado» del panel (`POST /mounts/desde-la-oficina`). Queda como
 *  el reporte del armado de ese contrato, con su foto; a quien monta no le
 *  llega nada. Marcada «Ya la miré», queda aprobada y el caso se va. Se
 *  deshace durante 10 minutos (`DELETE /mounts/{id}`). */
function SubirLaFotoDelCaso({ caso, sede, quienMonta, onCerrar, onListo }: {
  caso: CasoPorCorregir; sede: string; quienMonta: string[] | null;
  onCerrar: () => void; onListo: (texto: string, deshacer: () => Promise<void>) => void;
}) {
  const d = caso.datos ?? {};
  const codigo = String(d.codigo ?? "");
  const espacio = String(d.espacio ?? "");
  const quien = quienMonta && quienMonta.length === 1 ? quienMonta[0] : "quien monta";
  const [foto, setFoto] = useState<File | null>(null);
  const [aprobada, setAprobada] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const subir = async () => {
    if (guardando) return;
    if (!foto) { setError("Elige la foto primero."); return; }
    setGuardando(true); setError(null);
    try {
      const m = await subirLaFotoTu(espacio, sede, foto, aprobada);
      onListo(aprobada ? `Subiste la foto del armado de ${codigo}: quedó aprobada.` : `Subiste la foto del armado de ${codigo}: queda «Foto por revisar» en el panel.`,
        () => deshacerLaSubida(m.id));
    } catch (e) {
      setError(describeError(e, "No se pudo subir la foto. Prueba de nuevo."));
      setGuardando(false);
    }
  };
  return (
    <Dialogo titulo={`Subir la foto del armado de ${codigo}`} onCerrar={onCerrar} data="subir-la-foto-del-caso"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="pv-btn pv-btn-pri" disabled={guardando} onClick={() => void subir()} data-subir-la-foto><Upload {...IC} /> Subir la foto</button>
      </>}>
      <p className="pv-chico pv-c2">{d.proveedor ? `${String(d.proveedor)}, ` : ""}{d.desde ? `desde el ${fecha(String(d.desde))}. ` : ""}Si tomaste tú la foto en la tienda, o te llegó por otro lado. Queda como la foto del armado de este contrato; a {quien} no le llega ningún correo.</p>
      <div className="pv-soltar">
        <Camera {...IC} size={20} />
        <div className="crece">
          {foto ? <><b className="pv-medio">{foto.name}</b><div className="pv-chico pv-c2">Foto, {(foto.size / 1_048_576).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB</div></>
            : <span className="pv-c2">Todavía no elegiste la foto.</span>}
        </div>
        <button type="button" className="pv-btn pv-btn-chico" onClick={() => entrada.current?.click()}>{foto ? "Elegir otra" : "Elegir la foto"}</button>
      </div>
      <label className="pv-casilla">
        <input type="checkbox" checked={aprobada} onChange={(e) => setAprobada(e.target.checked)} data-ya-la-mire />
        <span>Ya la miré: está bien armada. <span className="pv-c2">Se aprueba y el caso se va de Datos por corregir.</span></span>
      </label>
      <p className="pv-chico pv-c2">Se deshace durante 10 minutos, en el aviso de abajo y en «Hecho hoy».</p>
      {error && <p className="pv-error" role="alert">{error}</p>}
      {/* Al final: el foco de entrada va a «Elegir la foto», no a esto. */}
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" tabIndex={-1} aria-hidden
        onChange={(e) => { setFoto(e.target.files?.[0] ?? null); setError(null); }} data-foto-de-la-oficina />
    </Dialogo>
  );
}

/** «Ponerle su % al contrato …» (ronda 16, dibujo 02). */
function PonerleSuPct({ caso, onCerrar, onListo }: { caso: CasoPorCorregir; onCerrar: () => void; onListo: (pct: string, leaseId: number) => void }) {
  const d = caso.datos ?? {};
  const leaseId = Number(d.leaseId);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const pb = puntosDelPct(texto);
  const guardar = async () => {
    if (guardando) return;
    if (pb === null) { setError("Escribe un % entre 0,01 y 100."); return; }
    setGuardando(true); setError("");
    try {
      await ponerleSuPct(leaseId, pb);
      onListo(`${texto.trim().replace(/\s*%$/, "").replace(".", ",")} %`, leaseId);
    } catch (e) {
      setError(describeError(e, "No se pudo guardar el %."));
      setGuardando(false);
    }
  };
  return (
    <Dialogo titulo={`Ponerle su % al contrato ${String(d.codigo ?? "")}`} onCerrar={onCerrar} data="ponerle-su-pct"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="pv-btn pv-btn-pri" disabled={guardando} onClick={() => void guardar()} data-guardar-pct>Guardar el %</button>
      </>}>
      <p className="pv-chico pv-c2">{d.proveedor ? `${String(d.proveedor)}, ` : ""}del {fecha(String(d.desde))} al {fecha(String(d.hasta))}. Hoy cuenta como la cara entera de la {String(d.cara ?? "cara")}.</p>
      <label className="pv-pila-2">
        <span className="pv-semi pv-chico">% de la cara que le toca</span>
        <span className="pd-pct"><input inputMode="decimal" value={texto} onChange={(e) => { setTexto(e.target.value); setError(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") void guardar(); }} aria-describedby="pd-pct-nota" aria-invalid={error ? true : undefined} /><span aria-hidden>%</span></span>
      </label>
      {error && <p className="pv-error" role="alert">{error}</p>}
      <p className="pv-chico pv-c2" id="pd-pct-nota">El resto de la cara queda libre para vender. Su contrato no cambia: al proveedor no le llega ningún correo.</p>
    </Dialogo>
  );
}

/** «¿Terminar la participación de … en la …?» (ronda 16, dibujo 03): avisa por
 *  correo al proveedor (solo lo suyo, sin el motivo) y no se deshace. Es la
 *  baja de siempre de cada contrato (`POST /api/ventas/c<id>/terminar`). */
function TerminarLoQueQueda({ caso, hoy, quienMonta, onCerrar, onListo }: {
  caso: CasoPorCorregir; hoy: string; quienMonta: string[] | null; onCerrar: () => void; onListo: (texto: string) => void;
}) {
  const d = caso.datos ?? {};
  const leaseIds = (d.leaseIds as number[]) ?? [];
  const codigo = String(d.codigo ?? "");
  const proveedores = (d.proveedores as string[]) ?? [];
  const [vistas, setVistas] = useState<AvisosAlTerminarVarios[] | null>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [terminando, setTerminando] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let vivo = true;
    Promise.all(leaseIds.map((id) => avisosAlTerminarVarios(`c${id}`, [`c${id}`])))
      .then((v) => { if (vivo) setVistas(v); }).catch(() => { if (vivo) setSinLeer(true); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaseIds.join(",")]);
  const provs = (vistas ?? []).flatMap((v) => v.proveedores);
  const monta = (vistas ?? []).map((v) => v.quien_monta).find((q) => q && (q.retira.length || q.no_armar.length)) ?? null;
  const ejemplo = (vistas ?? []).some((v) => v.sede_de_ejemplo);
  const quien = quienMonta && quienMonta.length === 1 ? quienMonta[0] : "quien monta";
  const titulo = proveedores.length === 1 ? `¿Terminar la participación de ${proveedores[0]} en la ${codigo}?` : `¿Terminar lo que queda en la ${codigo}?`;
  const terminar = async () => {
    if (terminando) return;
    setTerminando(true); setError("");
    try {
      const avisados: string[] = [];
      for (const id of leaseIds) {
        const r = await terminarVarios(`c${id}`, [`c${id}`], "Participación sin mueble", "linea");
        avisados.push(...r.enviado_a);
      }
      onListo(`Terminaste ${plural(leaseIds.length, "participación", "participaciones")} en la ${codigo}.${ejemplo ? " En la sede de ejemplo no salió ningún correo." : provs.length ? ` Le avisamos por correo a ${listaY(provs.map((p) => p.proveedor ?? "su proveedor"))}.` : ""}`);
    } catch (e) {
      setError(describeError(e, "No se pudo terminar."));
      setTerminando(false);
    }
  };
  return (
    <Dialogo titulo={titulo} onCerrar={onCerrar} data="terminar-lo-que-queda"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar}>Dejarlo así</button>
        <button type="button" className="pv-btn fc-btn-peligro" disabled={terminando || !vistas} onClick={() => void terminar()} data-si-terminar><Trash2 {...IC} /> Sí, terminar</button>
      </>}>
      <div className="pv-alerta pv-alerta-error"><AlertTriangle {...IC} /><p>Termina hoy, <strong>{fecha(hoy)}</strong>. Deja de contar en la {codigo}, que ya no se vende por partes.</p></div>
      <div className="pv-pila-2">
        <p className="pv-semi pv-chico">A quién le avisamos por correo</p>
        {sinLeer ? <p className="pv-error">No se pudo leer a quién se avisa. Cierra y vuelve a intentar.</p> : !vistas ? <p className="pv-chico pv-c2" role="status">Buscando a quién se avisa…</p> : (
          <ul className="fc-avisos-fin">
            {provs.map((p, i) => (
              <li key={i}><Mail {...IC} /><div><b className="pv-medio">{p.proveedor ?? "El proveedor"}</b> <span className="pv-chico pv-c2">{p.proveedor_correo ?? "sin correo"}</span>
                <div className="pv-chico pv-c2">«Tu contrato terminó», solo con lo suyo. Sin el motivo.</div></div></li>
            ))}
            <li><User {...IC} /><div className="pv-chico pv-c2">{monta && (monta.retira.length || monta.no_armar.length)
              ? `A ${quien} le llega un correo, sin precios: ${monta.retira.length ? "«Retira la exhibición»" : "«Ya no tienes que armarla»"}.`
              : `A ${quien} no le llega nada: la ${codigo} no estaba en ninguna tarea suya.`}</div></li>
          </ul>
        )}
        {ejemplo && <p className="pv-rotulo pv-c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>}
      </div>
      <p className="pv-chico pv-c2">No se deshace. Si fue un error, vuelve a venderla desde Vender.</p>
      {error && <p className="pv-error" role="alert">{error}</p>}
    </Dialogo>
  );
}
