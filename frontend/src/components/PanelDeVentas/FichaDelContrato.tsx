import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle, ArrowLeft, CircleCheck, Clock, Download, FileText, Image as ImagenIcono, Info, Mail,
  MoreHorizontal, Pencil, RotateCcw, Send, Sheet, Trash2, Upload, User,
} from "lucide-react";
import { describeError } from "../../api/client";
import { deleteSpaceFile, fileUrl, listSpaceFiles, uploadSpaceFile, type SpaceFileMeta } from "../../api/files";
import { darleMasDias, deshacerElApartado } from "../../api/panelDeVentas";
import {
  avisosAlTerminarVarios, bitacoraDe, correosDeLaVenta, fichaDeLaVenta, reenviarElContrato, terminarVarios,
  type AvisosAlTerminarVarios, type CorreosDeLaVenta, type FichaDeLaVenta, type FilaDeCorreos, type VistaDelCorreo,
} from "../../api/fichaDelContrato";
import type { CobroPorVentas } from "../../api/cobros";
import type { LineaDeHechoHoy } from "../../api/panelDeVentas";
import { alMesDelCobro, mesDelCorte, ultimoCorte } from "../Supervisar/plata";
import { MOTIVOS_DE_FIN } from "../Contrato/TerminarContrato";
import {
  PESTANAS_DE_LA_FICHA, armarLaFicha, estadoDeLaVenta, estadoDelMueble, fraseDeTerminado, hastaCuando, listaY, menuDeTerminar,
  muebles as mueblesDe, nombreDelMueble, opcionesParaTerminar, pestanaDe, quienesAvisados, seTermina, tituloDeLaFicha,
  tituloDeTerminar, type Alcance, type ContratoDeLaFicha, type MuebleDeLaFicha, type Pestana,
} from "./ficha";
import { motivoSinEditarEntero, fecha, masDias, plural, pesos, porRenovar, type LineaDelPanel } from "./ventas";
import { horaDe, sinElCorreo } from "./hechoHoy";
import { Def, Dialogo, Menu } from "./comunes";
import { AnotarLasVentasDialogo, CancelarApartadoDialogo, SoltarDialogo } from "./dialogos";
import "./panel-de-ventas.css";
import "./ficha-del-contrato.css";

/**
 * La ficha del contrato (etapa 5 B del rediseño; MAPA §3.2; ronda 15, dibujos
 * 01 a 08; ronda 16, dibujos 15 y 17 a 19). Una página dentro del Panel de
 * ventas: `/ventas/panel/contrato/c12`. «← Panel de ventas» o Esc vuelven al
 * panel como estaba.
 *
 * Lo que suma cada mueble, su armado y en qué va son las MISMAS líneas del
 * panel (`ficha.ts`); del servidor sale qué líneas son de la venta, el correo
 * de cada proveedor, los correos que salieron y lo que avisa al terminar.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface DatosDeLaFicha {
  clave: string;
  sede: string;
  hoy: string;
  lineas: LineaDelPanel[];
  /** Quién recibe los avisos de montaje (sus correos); null mientras se pregunta. */
  quienMonta: string[] | null;
  cobroDe: (leaseId: number) => CobroPorVentas | null;
  /** Lo hecho afuera que vuelve a esta ficha con su aviso (editar el contrato
   *  entero, 2026-12-31): avisa por correo, sin «Deshacer». */
  aviso?: { n: number; texto: string } | null;
  /** Ya se mostró: no vuelve a salir al abrir otra ficha. */
  alVerElAviso?: () => void;
  acciones: {
    /** Vuelve al panel con el aviso de lo hecho (y su «Deshacer», si no avisó a nadie). */
    volver: (aviso?: string, deshacer?: () => Promise<void>) => void;
    /** Con varios muebles, el contrato entero; si no se pudo abrir, por qué. */
    /** `abrir`: el contrato entero con el lápiz de `l` ya abierto (ronda 20, 4 A). */
    editar: (l: LineaDelPanel, delContrato: LineaDelPanel[], abrir?: boolean) => void | null | Promise<string | null>;
    renovar: (l: LineaDelPanel) => void;
    /** «Ofrecérsela a otro» (etapa 5 C). */
    ofrecer: (l: LineaDelPanel) => void;
    /** «Firmar contrato» de un apartado (etapa 5 C): el paso «Cerrar» con sus muebles. */
    firmar: (l: LineaDelPanel) => void;
    ubicar: (l: LineaDelPanel) => void;
    /** Se anotó un corte (o se deshizo). */
    recargarCortes: (l: LineaDelPanel, monto: number | null) => void;
    verEnElPlano: (l: LineaDelPanel) => void;
    verElArmado: (l: LineaDelPanel) => void;
    /** Se terminó algo: se releen los contratos de la sede. */
    recargar: () => void;
  };
}

/** Un correo, como se lee: asunto, renglones y pie. */
function Correo({ c }: { c: VistaDelCorreo }) {
  return (
    <div className="fc-correo" data-correo>
      <p className="pv-semi">{c.asunto}</p>
      <table className="pv-tabla pv-tabla-lectura fc-correo-tabla">
        <tbody>{c.filas.map(([a, b], i) => <tr key={i}><td>{a}</td><td className="pv-medio">{b}</td></tr>)}</tbody>
      </table>
      <p className="pv-chico pv-c2">{c.pie}</p>
    </div>
  );
}

/** «Ver el correo», dentro del diálogo de terminar (se abre ahí mismo). */
function VerCorreo({ c }: { c: VistaDelCorreo }) {
  return (
    <details className="fc-ver-correo" data-ver-correo>
      <summary className="pv-enlace">Ver el correo</summary>
      <p className="pv-rotulo pv-c2">Para: {c.para.join(", ")}</p>
      <Correo c={c} />
    </details>
  );
}

function cuandoSalio(iso: string | null): string {
  if (!iso) return "Sin fecha en la bitácora";
  return `${fecha(new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10))}, ${horaDe(iso)}`;
}

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void> }

export default function FichaDelContrato({ datos }: { datos: DatosDeLaFicha }) {
  const { clave, sede, hoy, acciones } = datos;
  const quienMonta = datos.quienMonta && datos.quienMonta.length === 1 ? datos.quienMonta[0] : "quien monta";
  const [ficha, setFicha] = useState<FichaDeLaVenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    setError(null);
    fichaDeLaVenta(clave).then((f) => { if (vivo) setFicha(f); })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer el contrato.")); });
    return () => { vivo = false; };
  }, [clave, vuelta]);
  const contratos = useMemo(() => (ficha ? armarLaFicha(ficha.lineas, datos.lineas, hoy) : []), [ficha, datos.lineas, hoy]);
  const todos = useMemo(() => mueblesDe(contratos), [contratos]);
  const [tab, setTab] = useState<Pestana>(() => pestanaDe(window.location.search));

  // ── Avisos de abajo (lo que avisa por correo va sin «Deshacer»; lo que no,
  //    con «Deshacer» 10 minutos: los apartados y anotar las ventas, 5 C) ──
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), deshacer ? 12_000 : 8_000);
  }, []);
  const [dlg, setDlg] = useState<{ tipo: "soltar" | "cancelar" | "anotar"; l: LineaDelPanel } | null>(null);
  const [dandoDias, setDandoDias] = useState(false);
  const avisoVisto = useRef(0);
  useEffect(() => {
    const a = datos.aviso;
    if (!a || a.n === avisoVisto.current) return;
    avisoVisto.current = a.n;
    avisar(a.texto);
    datos.alVerElAviso?.();
  }, [datos.aviso, avisar]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Lo que no avisa: se relee todo y el aviso trae «Deshacer». */
  const listo = (texto: string, deshacer?: () => Promise<void>) => {
    acciones.recargar(); setVuelta((x) => x + 1);
    avisar(texto, deshacer ? async () => { await deshacer(); acciones.recargar(); setVuelta((x) => x + 1); } : undefined);
  };
  const darDias = (l: LineaDelPanel) => {
    if (l.reservaId === null || dandoDias) return;
    const rid = l.reservaId;
    setDandoDias(true);
    darleMasDias(rid, 7).then((r) => listo(`Le diste 7 días más al apartado de la ${l.nombre}: se suelta el ${fecha(masDias(r.caduca, 1))}.`,
      async () => { await deshacerElApartado(rid); }))
      .catch((e) => avisar(describeError(e, "No se le pudieron dar más días."))).finally(() => setDandoDias(false));
  };

  // Esc vuelve al panel, como «←» (si no hay un diálogo abierto encima).
  const [terminar, setTerminar] = useState<{ desde: MuebleDeLaFicha; alcance: Alcance } | null>(null);
  const [reenviar, setReenviar] = useState<ContratoDeLaFicha | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || terminar || reenviar || dlg) return;
      if (document.querySelector(".pv-velo")) return;
      acciones.volver();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [acciones, terminar, reenviar, dlg]);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (ficha) titulo.current?.focus(); }, [ficha]);

  const volverA = (
    <button type="button" className="pv-enlace fc-volver" onClick={() => acciones.volver()} data-volver-al-panel>
      <ArrowLeft {...IC} /> Panel de ventas
    </button>
  );

  if (error || (ficha && !contratos.length)) {
    return (
      <div className="pv fc" data-ficha-del-contrato>
        {volverA}
        <h1 className="fc-titulo" tabIndex={-1} ref={titulo}>{error ? "No se pudo abrir el contrato" : "Este contrato ya no está"}</h1>
        <p className="pv-c2">{error ?? "Se terminó, se canceló o se soltó. Queda en el historial del espacio."}</p>
      </div>
    );
  }
  if (!ficha) return <div className="pv fc" data-ficha-del-contrato>{volverA}<p className="pv-c2" role="status">Abriendo el contrato…</p></div>;

  const uno = contratos.length === 1;
  const apartado = todos.every((m) => m.linea.apartado);
  const porVencer = todos.find((m) => m.etapa === "porvencer" && !m.linea.siguienteFirmado) ?? todos.find((m) => porRenovar(m.linea, hoy));
  const editar = (l: LineaDelPanel, del: LineaDelPanel[], abrir?: boolean) => {
    void Promise.resolve(acciones.editar(l, del, abrir)).then((r) => { if (r) avisar(r); });
  };
  /** «Editar este mueble» (ronda 20, decisión 4 A; MAPA §3.2): el contrato
   *  ENTERO de su proveedor con el lápiz de ese mueble abierto. Lo que la app
   *  no sabe editar junto (muebles que se cobran distinto, dos en la misma
   *  cara) sigue abriendo sólo ese mueble, como antes. */
  const editarEsteMueble = (l: LineaDelPanel) => {
    const c = contratos.find((x) => x.muebles.some((m) => m.linea === l));
    const vivos = (c?.muebles ?? []).filter((m) => !m.linea.apartado && m.linea.leaseId !== null).map((m) => m.linea);
    if (vivos.length > 1 && !motivoSinEditarEntero(vivos)) editar(l, vivos, true);
    else editar(l, [l]);
  };
  const editarItems = contratos.map((c) => {
    const vivos = c.muebles.filter((m) => !m.linea.apartado && m.linea.leaseId !== null).map((m) => m.linea);
    const sin = vivos.length === 0 ? "No tiene un contrato firmado." : vivos.length > 1
      ? motivoSinEditarEntero(vivos)?.replace("en la ficha", "en «Muebles y fechas»") ?? null : null;
    return {
      texto: `El contrato con ${c.proveedor}`,
      onClick: sin ? undefined : () => editar(vivos[0], vivos),
      deshabilitado: sin ?? undefined,
    };
  });
  const terminarItems = menuDeTerminar(contratos);
  const reenviables = contratos.filter((c) => c.muebles.some(seTermina));

  const barra = apartado ? (
    <>
      <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" onClick={() => acciones.firmar(todos[0].linea)} data-accion="firmar">Firmar contrato</button>
      <button type="button" className="pv-btn pv-btn-chico" disabled={dandoDias} onClick={() => darDias(todos[0].linea)} data-accion="dias">Darle 7 días más</button>
    </>
  ) : (
    <>
      {porVencer && <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" onClick={() => acciones.renovar(porVencer.linea)} data-accion="renovar">Renovar</button>}
      {uno && editarItems.length === 1 ? (
        <button type="button" className="pv-btn pv-btn-chico" data-accion="editar" aria-disabled={editarItems[0].deshabilitado ? true : undefined}
          title={editarItems[0].deshabilitado} onClick={() => editarItems[0].onClick?.()}><Pencil {...IC} /> Editar</button>
      ) : <Menu texto="Editar" icono={<Pencil {...IC} />} items={editarItems} dataMenu="editar" />}
      {reenviables.length === 1 ? (
        <button type="button" className="pv-btn pv-btn-chico" aria-haspopup="dialog" data-accion="reenviar" onClick={() => setReenviar(reenviables[0])}><Send {...IC} /> Reenviar</button>
      ) : reenviables.length > 1 ? (
        <Menu texto="Reenviar" icono={<Send {...IC} />} dataMenu="reenviar" items={reenviables.map((c) => ({ texto: `El contrato con ${c.proveedor}`, onClick: () => setReenviar(c) }))} />
      ) : null}
      {terminarItems.length === 1 ? (
        <button type="button" className="pv-btn pv-btn-chico" aria-haspopup="dialog" data-accion="terminar"
          onClick={() => setTerminar({ desde: terminarItems[0].desde, alcance: "linea" })}><Trash2 {...IC} /> Terminar contrato</button>
      ) : terminarItems.length > 1 ? (
        <Menu texto="Terminar contrato" icono={<Trash2 {...IC} />} dataMenu="terminar"
          items={terminarItems.map((t) => ({ texto: t.texto, data: t.alcance, onClick: () => setTerminar({ desde: t.desde, alcance: t.alcance }) }))} />
      ) : null}
    </>
  );
  // «⋯ Más acciones de esta venta» (MAPA §3.2): «Soltarlo ya» y «Ofrecérsela a
  // otro» si aplica, «Ver en el plano», «Ver el armado» y, en un apartado,
  // «Cancelar el apartado…».
  const mas = [
    ...(apartado ? [{ texto: "Soltarlo ya", data: "soltar", onClick: () => setDlg({ tipo: "soltar", l: todos[0].linea }) }] : []),
    ...(!apartado && porVencer ? [{ texto: "Ofrecérsela a otro", data: "ofrecer", onClick: () => acciones.ofrecer(porVencer.linea) }] : []),
    { texto: "Ver en el plano", onClick: () => acciones.verEnElPlano(todos[0].linea) },
    ...todos.filter((m) => !["sin", "aprobado"].includes(m.linea.armado.estado) && m.linea.leaseId !== null)
      .map((m) => ({ texto: `Ver el armado${todos.length > 1 ? ` de ${m.linea.nombre}` : ""}`, onClick: () => acciones.verElArmado(m.linea) })),
    ...(apartado ? [{ texto: "Cancelar el apartado…", data: "cancelar", peligro: true, onClick: () => setDlg({ tipo: "cancelar", l: todos[0].linea }) }] : []),
  ];

  const provs = contratos.map((c) => c.proveedor);
  const fijo = todos.filter((m) => !m.linea.porVentas && !m.linea.apartado).reduce((a, m) => a + m.linea.alMes, 0);
  const apartadoAlMes = todos.filter((m) => m.linea.apartado).reduce((a, m) => a + m.linea.alMes, 0);
  const porVentas = todos.filter((m) => m.linea.porVentas);
  const pctDe = (m: MuebleDeLaFicha) => (m.linea.leaseId !== null ? datos.cobroDe(m.linea.leaseId)?.porcentaje ?? null : null);
  const hc = hastaCuando(contratos);
  const conBloque = (c: ContratoDeLaFicha, i: number, cuerpo: ReactNode) => (
    <section key={c.proveedorId} className="fc-bloque" aria-labelledby={uno ? undefined : `fc-cp-${i}`}>
      {!uno && <h2 className="fc-bloque-tit" id={`fc-cp-${i}`}>Contrato con {c.proveedor}</h2>}
      {cuerpo}
    </section>
  );

  return (
    <div className="pv fc" data-ficha-del-contrato={clave}>
      <div className="fc-cab">
        <div className="pv-cab-txt">
          {volverA}
          <h1 className="fc-titulo" tabIndex={-1} ref={titulo}>{tituloDeLaFicha(contratos)}</h1>
          <div className="pv-fila fc-sub">
            <span className={`fc-ins fc-ins-${estadoDeLaVenta(contratos) === "Apartado" ? "apartado" : "vendido"}`}><i aria-hidden="true" />{estadoDeLaVenta(contratos)}</span>
            {!uno && <><span className="pv-ins">{contratos.length} contratos, uno por proveedor</span>
              <Def titulo="Uno por proveedor">Cada proveedor firma su contrato y recibe solo el suyo: nunca ve los muebles, las fechas ni el dinero del otro.</Def></>}
          </div>
        </div>
        <div className="fc-barra" data-barra-de-acciones>
          {barra}
          <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta="Más acciones de esta venta" items={mas} dataMenu="mas" />
        </div>
      </div>

      <div className="pv-tarjeta fc-ficha">
        <dl className="fc-resumen">
          <div><dt>Qué se vendió</dt><dd>{plural(todos.length, "mueble", "muebles")}{todos.some((m) => m.linea.esParticipacion) ? ", por partes" : ""}</dd></div>
          <div><dt>A quién</dt><dd>{listaY(provs)}</dd></div>
          <div><dt>Cuánto al mes</dt><dd data-cuanto-al-mes>{[
            fijo ? pesos(fijo) : null,
            apartadoAlMes && !fijo ? pesos(apartadoAlMes) : null,
            porVentas.length ? (porVentas.length === 1 && pctDe(porVentas[0]) !== null ? `el ${String(pctDe(porVentas[0])).replace(".", ",")} % de las ventas` : "un % de las ventas") : null,
          ].filter(Boolean).join(" y ") || pesos(0)}</dd></div>
          <div><dt>Hasta cuándo</dt><dd>{hc.apartado ? `Sin firmar hasta el ${fecha(hc.apartado)}` : <>{fecha(hc.hasta)}{hc.distintas && <span className="pv-chico pv-c2"> (el último)</span>}</>}</dd></div>
        </dl>
        {apartado && (
          <p className="pv-linea-estado fc-apartado"><Clock {...IC} /><span>Apartado sin firmar hasta el <b>{fecha(hc.apartado)}</b>.</span>
            <Def titulo="Si caduca">Si no se firma, al día siguiente se suelta solo: el espacio queda libre en Vender y el apartado sale del panel. Al proveedor no le llega ningún correo: el aviso sale al firmar.</Def></p>
        )}
        <nav className="fc-pestanas" aria-label="Partes de la ficha">
          {PESTANAS_DE_LA_FICHA.map(([k, t]) => (
            <button key={k} type="button" className="fc-pestana" aria-current={tab === k ? "page" : undefined} data-pestana={k}
              onClick={() => { setTab(k); const u = new URL(window.location.href); u.searchParams.set("tab", k); window.history.replaceState(window.history.state, "", u); }}>{t}</button>
          ))}
        </nav>
        <div className="fc-cuerpo" data-cuerpo={tab}>
          {tab === "muebles" && contratos.map((c, i) => conBloque(c, i, (
            <ul className="fc-lineas">
              {c.muebles.map((m) => {
                const l = m.linea;
                const pct = pctDe(m);
                return (
                  <li key={m.clave} data-mueble={m.clave}>
                    <div className="crece">
                      <b className="pv-medio">{nombreDelMueble(l)}</b> <span className="pv-cod">{l.tipo}</span>
                      <div className="pv-chico pv-c2">{fecha(l.desde)} – {fecha(l.hasta)} · {l.marca ? `marca ${l.marca}` : "sin marca"} · lo monta {quienMonta}</div>
                      {l.esParticipacion && (
                        <div className="pv-linea-estado fc-cara">
                          <Info {...IC} />
                          <span>{l.sinUbicar ? <>Falta ubicar a <b>{l.proveedor}</b>{l.pct !== null ? ` (${l.pct} %)` : ""} en la cara.</> : "Dónde va en la cara: lo dice la distribución de la cara."}</span>
                          <button type="button" className="pv-enlace" onClick={() => acciones.ubicar(l)}>{l.sinUbicar ? "Ubicarla en la cara" : "Ver dónde va en la cara"}</button>
                        </div>
                      )}
                    </div>
                    <span className="pv-num pv-medio fc-valor">{l.porVentas ? (pct !== null ? `el ${String(pct).replace(".", ",")} %` : "un %") : pesos(l.alMes)}</span>
                    <span className="pv-chico pv-c2 fc-etapa">{estadoDelMueble(m)}</span>
                    {todos.length > 1 && (
                      <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta={`Más acciones: ${l.nombre}`} dataMenu="fila" items={[
                        { texto: "Editar este mueble", onClick: () => editarEsteMueble(l), deshabilitado: l.apartado || l.leaseId === null ? "Un apartado se edita al firmarlo." : undefined },
                        ...(seTermina(m) ? [{ texto: "Terminar solo este mueble…", peligro: true, data: "terminar-solo", onClick: () => setTerminar({ desde: m, alcance: "linea" as const }) }] : []),
                      ]} />
                    )}
                  </li>
                );
              })}
            </ul>
          )))}
          {tab === "cobro" && contratos.map((c, i) => conBloque(c, i, <Cobro c={c} cobroDe={datos.cobroDe} onAnotar={(l) => setDlg({ tipo: "anotar", l })} />))}
          {tab === "correos" && <Correos clave={clave} contratos={contratos} vuelta={vuelta} />}
          {tab === "archivos" && <Archivos ficha={ficha} contratos={contratos} avisar={avisar} />}
          {tab === "historial" && <Historial ficha={ficha} contratos={contratos} />}
        </div>
      </div>

      {terminar && (
        <TerminarDialogo clave={clave} contratos={contratos} desde={terminar.desde} alcanceInicial={terminar.alcance} quienMonta={quienMonta}
          onCerrar={() => setTerminar(null)}
          onTerminado={(texto, quedan) => {
            setTerminar(null);
            acciones.recargar();
            if (quedan) { setVuelta((x) => x + 1); avisar(texto); } else acciones.volver(texto);
          }} />
      )}
      {reenviar && (
        <ReenviarDialogo clave={clave} c={reenviar} sede={sede} ejemplo={ficha.sede_de_ejemplo} quienMonta={quienMonta}
          onCerrar={() => setReenviar(null)}
          onListo={(texto) => { setReenviar(null); setVuelta((x) => x + 1); avisar(texto); }} />
      )}

      {/* Soltar o cancelar el apartado entero: la ficha ya no tiene nada; vuelve al panel con «Deshacer». */}
      {dlg?.tipo === "soltar" && <SoltarDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, d) => { setDlg(null); acciones.recargar(); acciones.volver(t, d); }} />}
      {dlg?.tipo === "cancelar" && <CancelarApartadoDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, d) => { setDlg(null); acciones.recargar(); acciones.volver(t, d); }} />}
      {dlg?.tipo === "anotar" && (
        <AnotarLasVentasDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, monto, d) => {
          const l = dlg.l;
          setDlg(null); acciones.recargarCortes(l, monto); setVuelta((x) => x + 1);
          avisar(t, async () => { await d(); acciones.recargarCortes(l, null); setVuelta((x) => x + 1); });
        }} />
      )}

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className="pv-aviso" role="status"><CircleCheck {...IC} /><span className="crece">{a.texto}</span>
            {a.deshacer && (
              <button type="button" className="pv-btn" onClick={() => {
                const f = a.deshacer!;
                setAvisos((xs) => xs.filter((x) => x.id !== a.id));
                f().then(() => avisar("Listo: se deshizo.")).catch((e) => avisar(describeError(e, "No se pudo deshacer.")));
              }}><RotateCcw {...IC} /> Deshacer</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Cobro ────────────────────────────────────────────────────────────────
function Cobro({ c, cobroDe, onAnotar }: { c: ContratoDeLaFicha; cobroDe: (id: number) => CobroPorVentas | null; onAnotar: (l: LineaDelPanel) => void }) {
  return (
    <div className="pv-pila">
      {c.muebles.map((m) => {
        const l = m.linea;
        const cobro = l.leaseId !== null ? cobroDe(l.leaseId) : null;
        const varios = c.muebles.length > 1 ? <p className="pv-chico pv-semi">{nombreDelMueble(l)}</p> : null;
        if (!l.porVentas || !cobro) {
          return (
            <div key={m.clave}>{varios}
              <dl className="fc-kv">
                <dt>Cómo se cobra</dt><dd>{l.apartado ? "Valor fijo, al firmar" : "Valor fijo"}</dd>
                <dt>Al mes</dt><dd>{pesos(l.alMes)}</dd>
                <dt>Desde</dt><dd>{fecha(l.desde)}</dd>
              </dl>
            </div>
          );
        }
        const u = ultimoCorte(cobro.cortes);
        const pct = String(cobro.porcentaje).replace(".", ",");
        const cortes = [...cobro.cortes].sort((a, b) => a.periodo_hasta.localeCompare(b.periodo_hasta));
        return (
          <div key={m.clave} data-cobro-por-ventas>{varios}
            <dl className="fc-kv">
              <dt>Cómo se cobra</dt><dd>El {pct} % de sus ventas <Def titulo="De sus ventas">Se cobra el {pct} % de lo que {l.proveedor} vende en este mueble. Nunca se suman ventas de otro proveedor.</Def></dd>
              <dt>Corte</dt><dd>{cobro.corte === "al_final" ? "Al final del contrato" : "Cada mes"}</dd>
              <dt>En «Valor contratado»</dt>
              <dd data-valor-contratado-cobro>{u ? `${pesos(alMesDelCobro(cobro))} al mes · lo del último corte, ${mesDelCorte(u.periodo_hasta)}` : "$ 0 · todavía sin corte"} <Def titulo="En «Valor contratado»">Un contrato por % de las ventas suma lo de su último corte anotado. Sin corte todavía, suma $ 0 hasta que anotes el primero.</Def></dd>
            </dl>
            <div className="pv-fila fc-cortes-cab">
              <h3 className="pv-chico pv-semi crece">Cortes</h3>
              {l.corte && <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" onClick={() => onAnotar(l)} data-accion="anotar">Anotar las ventas de {l.corte.mes}</button>}
            </div>
            {cortes.length ? (
              <div className="pv-tabla-env" tabIndex={0} role="region" aria-label="Cortes">
                <table className="pv-tabla">
                  <caption className="sr-only">Cortes de {l.proveedor}</caption>
                  <thead><tr><th scope="col">Mes</th><th scope="col" className="num">Ventas</th><th scope="col" className="num">Se cobra</th><th scope="col">Estado</th></tr></thead>
                  <tbody>{cortes.map((k) => (
                    <tr key={k.periodo_hasta}><td>{mesDelCorte(k.periodo_hasta)}</td><td className="num pv-num">{pesos(k.ventas)}</td><td className="num pv-num">{pesos(k.monto)}</td><td>Anotado</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="pv-chico pv-c2">Todavía no se anotó ningún corte.</p>}
          </div>
        );
      })}
    </div>
  );
}

// ── Correos ──────────────────────────────────────────────────────────────
const TITULO_DEL_CORREO: Record<FilaDeCorreos["tipo"], string> = {
  proveedor: "El correo del proveedor", comercial: "El resumen de la venta, para comercial", montaje: "El aviso de montaje",
  recordar: "El recordatorio a quien monta", cambio: "Tu contrato cambió", fin: "Tu contrato terminó",
};

function Correos({ clave, contratos, vuelta }: { clave: string; contratos: ContratoDeLaFicha[]; vuelta: number }) {
  const [c, setC] = useState<CorreosDeLaVenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<FilaDeCorreos | null>(null);
  useEffect(() => {
    let vivo = true;
    correosDeLaVenta(clave).then((x) => { if (vivo) setC(x); }).catch((e) => { if (vivo) setError(describeError(e, "No se pudieron leer los correos.")); });
    return () => { vivo = false; };
  }, [clave, vuelta]);
  if (error) return <p className="pv-chico pv-error">{error}</p>;
  if (!c) return <p className="pv-chico pv-c2" role="status">Leyendo los correos…</p>;
  const uno = contratos.length === 1;
  const de = contratos.map((k) => c.contratos.find((x) => x.proveedor_id === k.proveedorId)).filter(Boolean) as CorreosDeLaVenta["contratos"];
  return (
    <>
      {de.map((k, i) => (
        <section key={k.proveedor_id} className="fc-bloque" data-correos-de={k.proveedor}>
          {!uno && <h2 className="fc-bloque-tit" id={`fc-co-${i}`}>Contrato con {k.proveedor}</h2>}
          <p className="pv-chico pv-c2">Lo que salió por correo de este contrato, a quién y cuándo. <Def titulo="Ver el correo">Se arma ahora, con los datos de hoy: RECABRA no guarda una copia de cada correo. Si el contrato cambió después, lo ves como quedó.</Def></p>
          {k.filas.length === 0 ? <p className="pv-chico pv-c2">Todavía ninguno: el correo al proveedor sale al firmar.</p> : (
            <div className="pv-tabla-env">
              <table className="pv-tabla fc-tabla-correos" data-correos>
                <caption className="sr-only">Correos del contrato con {k.proveedor}</caption>
                <thead><tr><th scope="col">Qué correo</th><th scope="col">A quién</th><th scope="col">Cuándo</th><th scope="col"><span className="sr-only">Ver</span></th></tr></thead>
                <tbody>{k.filas.map((f, j) => (
                  <tr key={j} data-fila-correo={f.tipo}>
                    <td><b className="pv-medio">{f.que}</b><div className="pv-rotulo pv-c2">{f.nota}</div></td>
                    <td>{f.a_quien}{f.direccion.length > 0 && <div className="pv-rotulo pv-c2">{f.direccion.join(", ")}</div>}</td>
                    <td className="pv-chico">{c.sede_de_ejemplo ? "No salió: es de práctica" : !c.correo_listo ? "No salió: el envío no está configurado" : !f.salio ? "No salió" : cuandoSalio(f.cuando)}</td>
                    <td>{f.correo ? <button type="button" className="pv-enlace" aria-haspopup="dialog" aria-label={`Ver el correo «${f.que}»`} onClick={() => setViendo(f)}>Ver el correo</button>
                      : f.sin_vista ? <span className="pv-rotulo pv-c2" title={f.sin_vista}>Sin copia</span> : null}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {c.sede_de_ejemplo && <p className="pv-rotulo pv-c2">En la sede de ejemplo no sale ningún correo: esto es lo que saldría.</p>}
      {viendo?.correo && (
        <Dialogo titulo={TITULO_DEL_CORREO[viendo.tipo]} onCerrar={() => setViendo(null)} data="ver-correo"
          pie={<button type="button" className="pv-btn" onClick={() => setViendo(null)}>Cerrar</button>}>
          <p className="pv-linea-estado"><Info {...IC} /><span>Armado ahora, con los datos de hoy. RECABRA no guarda una copia del que salió.</span></p>
          <p className="pv-chico pv-c2">Para: {viendo.correo.para.join(", ") || "nadie"}. {viendo.tipo === "proveedor" ? "Solo su contrato: nada de otros proveedores." : viendo.tipo === "comercial" ? "Es interno: lleva los precios." : "Sin precios."}</p>
          <Correo c={viendo.correo} />
        </Dialogo>
      )}
    </>
  );
}

// ── Archivos ─────────────────────────────────────────────────────────────
function tipoDeArchivo(a: SpaceFileMeta): { t: string; ic: ReactNode } {
  if (a.content_type.startsWith("image/")) return { t: "Foto", ic: <ImagenIcono {...IC} /> };
  if (/sheet|excel|csv/i.test(a.content_type) || /\.(xlsx?|csv)$/i.test(a.filename)) return { t: "Excel", ic: <Sheet {...IC} /> };
  if (/pdf/i.test(a.content_type)) return { t: "PDF", ic: <FileText {...IC} /> };
  return { t: "Archivo", ic: <FileText {...IC} /> };
}
const peso = (b: number) => (b >= 1_048_576 ? `${(b / 1_048_576).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Archivos({ ficha, contratos, avisar }: { ficha: FichaDeLaVenta; contratos: ContratoDeLaFicha[]; avisar: (t: string) => void }) {
  const espacios = useMemo(() => {
    const vivos = new Set(mueblesDe(contratos).map((m) => m.clave));
    const L: { spaceId: number; nombre: string }[] = [];
    for (const x of ficha.lineas) {
      if (!vivos.has(x.clave) || x.space_id === null || L.some((y) => y.spaceId === x.space_id)) continue;
      const m = mueblesDe(contratos).find((y) => y.clave === x.clave);
      L.push({ spaceId: x.space_id, nombre: m ? m.linea.nombre : x.codigo });
    }
    return L;
  }, [ficha, contratos]);
  return <ArchivosDeEspacios espacios={espacios} avisar={avisar} />;
}

/** Los archivos de uno o más espacios (la pestaña «Archivos» de la ficha del
 *  contrato y el bloque «Archivos» de la ficha del espacio, etapa 5 D): Bajar,
 *  «Eliminar…» (no se deshace) y «Subir un archivo». */
export function ArchivosDeEspacios({ espacios, avisar, vacio = "Todavía no hay archivos de estos muebles." }: {
  espacios: { spaceId: number; nombre: string }[]; avisar: (t: string) => void; vacio?: string;
}) {
  const [archivos, setArchivos] = useState<(SpaceFileMeta & { mueble: string })[] | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [borrar, setBorrar] = useState<(SpaceFileMeta & { mueble: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [destino, setDestino] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let vivo = true;
    Promise.all(espacios.map((e) => listSpaceFiles(e.spaceId).then((fs) => fs.map((f) => ({ ...f, mueble: e.nombre })))))
      .then((xs) => { if (vivo) setArchivos(xs.flat().sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at))); })
      .catch((e) => { if (vivo) { setArchivos([]); setError(describeError(e, "No se pudieron leer los archivos.")); } });
    return () => { vivo = false; };
  }, [espacios, vuelta]);
  const subir = async (f: File) => {
    const sp = destino ?? espacios[0]?.spaceId;
    if (!sp) return;
    setSubiendo(true); setError(null);
    try { await uploadSpaceFile(sp, f); avisar(`Subiste «${f.name}».`); setVuelta((x) => x + 1); }
    catch (e) { setError(describeError(e, "No se pudo subir el archivo.")); }
    finally { setSubiendo(false); if (input.current) input.current.value = ""; }
  };
  return (
    <section className="fc-bloque pd-archivos" data-archivos>
      {archivos === null ? <p className="pv-chico pv-c2" role="status">Leyendo los archivos…</p> : archivos.length === 0 ? (
        <p className="pv-chico pv-c2">{vacio}</p>
      ) : (
        <ul className="fc-archivos">
          {archivos.map((a) => { const t = tipoDeArchivo(a); return (
            <li key={a.id} data-archivo={a.id}>
              <span className="fc-archivo-ic">{t.ic}</span>
              <div className="crece"><b className="pv-medio">{a.filename}</b><div className="pv-chico pv-c2">{t.t}, {peso(a.size)} · {a.mueble} · subido el {fecha(a.uploaded_at.slice(0, 10))}</div></div>
              <a className="pv-btn pv-btn-chico pv-btn-fantasma" href={fileUrl(a.id)} download={a.filename}><Download {...IC} /> Bajar</a>
              <button type="button" className="pv-btn pv-btn-chico pv-btn-fantasma" aria-haspopup="dialog" onClick={() => setBorrar(a)} data-eliminar-archivo><Trash2 {...IC} /> Eliminar…</button>
            </li>
          ); })}
        </ul>
      )}
      <div className="pv-soltar fc-subir">
        <Upload {...IC} size={20} />
        <div className="crece"><b className="pv-medio">Subir un archivo</b><div className="pv-chico pv-c2">PDF, Excel o una foto: la planometría, el contrato firmado, fotos viejas.</div></div>
        {espacios.length > 1 && (
          <label className="pv-campo fc-destino"><span className="sr-only">De qué mueble</span>
            <select value={destino ?? espacios[0].spaceId} onChange={(e) => setDestino(Number(e.target.value))}>
              {espacios.map((e) => <option key={e.spaceId} value={e.spaceId}>{e.nombre}</option>)}
            </select>
          </label>
        )}
        <input ref={input} type="file" className="sr-only" accept=".pdf,.xls,.xlsx,.csv,image/*" tabIndex={-1}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); }} />
        <button type="button" className="pv-btn pv-btn-chico" disabled={subiendo} onClick={() => input.current?.click()}>{subiendo ? "Subiendo…" : "Elegir el archivo"}</button>
      </div>
      {error && <p className="pv-error" role="alert">{error}</p>}
      {borrar && (
        <Dialogo titulo={`¿Eliminar «${borrar.filename}»?`} onCerrar={() => setBorrar(null)} data="eliminar-archivo"
          pie={<>
            <button type="button" className="pv-btn pv-btn-fantasma" onClick={() => setBorrar(null)}>Dejarlo así</button>
            <button type="button" className="pv-btn fc-btn-peligro" data-si-eliminar onClick={async () => {
              const a = borrar; setBorrar(null);
              try { await deleteSpaceFile(a.id); avisar(`Eliminaste «${a.filename}» de ${a.mueble}.`); setVuelta((x) => x + 1); }
              catch (e) { setError(describeError(e, "No se pudo eliminar el archivo.")); }
            }}><Trash2 {...IC} /> Eliminar</button>
          </>}>
          <p>Se quita de la ficha de {borrar.mueble} para todos y se borra. No se deshace: si lo necesitas otra vez, súbelo de nuevo.</p>
        </Dialogo>
      )}
    </section>
  );
}

// ── Historial ────────────────────────────────────────────────────────────
function Historial({ ficha, contratos }: { ficha: FichaDeLaVenta; contratos: ContratoDeLaFicha[] }) {
  const [lineas, setLineas] = useState<LineaDeHechoHoy[] | null>(null);
  useEffect(() => {
    let vivo = true;
    const leases = ficha.lineas.map((x) => x.lease_id).filter((x): x is number => x !== null);
    const reservas = ficha.lineas.map((x) => x.reserva_id).filter((x): x is number => x !== null);
    const codigos = ficha.lineas.map((x) => x.espacio).filter((x): x is string => !!x);
    const desde = ficha.lineas.map((x) => x.desde).sort()[0] ?? "";
    Promise.all([
      bitacoraDe("contrato", leases), bitacoraDe("reserva", reservas),
      ficha.venta_id !== null ? bitacoraDe("venta", [ficha.venta_id]) : Promise.resolve([]),
      bitacoraDe("espacio", codigos),
    ]).then(([a, b, c, d]) => {
      if (!vivo) return;
      const primero = [...a, ...b, ...c].map((x) => String(x.at)).sort()[0] ?? `${desde}T00:00:00Z`;
      // Lo del armado es del espacio: sólo lo de este contrato (desde que se firmó).
      const armado = d.filter((x) => String(x.at) >= primero);
      const todas = [...a, ...b, ...c, ...armado];
      const vistas = new Set<number>();
      setLineas(todas.filter((x) => (vistas.has(x.id) ? false : (vistas.add(x.id), true))).sort((x, y) => String(y.at).localeCompare(String(x.at))));
    }).catch(() => { if (vivo) setLineas([]); });
    return () => { vivo = false; };
  }, [ficha]);
  if (lineas === null) return <p className="pv-chico pv-c2" role="status">Leyendo el historial…</p>;
  if (!lineas.length) return <p className="pv-chico pv-c2">Todavía no hay nada anotado de {plural(mueblesDe(contratos).length, "este mueble", "estos muebles")}.</p>;
  return (
    <section className="fc-bloque">
      <ol className="fc-historial" data-historial>
        {lineas.map((l) => {
          const t = sinElCorreo(l.texto ?? l.detalle).replace(/ · motivo: .*$/, (m) => m);
          const iso = String(l.at);
          return (
            <li key={l.id} data-accion={l.accion}>
              <div className="pv-medio">{l.titulo}{t ? `: ${t}` : ""}</div>
              <div className="pv-chico pv-c2">{fecha(new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10))}, {horaDe(iso)}{l.tuyo ? ", por ti" : l.quien ? `, por ${l.quien}` : ""}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ── «¿Terminar…?» (ronda 15, dibujos 02 a 07) ────────────────────────────
export function TerminarDialogo({ clave, contratos, desde, alcanceInicial, quienMonta, onCerrar, onTerminado }: {
  clave: string; contratos: ContratoDeLaFicha[]; desde: MuebleDeLaFicha; alcanceInicial: Alcance; quienMonta: string;
  onCerrar: () => void; onTerminado: (texto: string, quedan: boolean) => void;
}) {
  const ops = useMemo(() => opcionesParaTerminar(contratos, desde), [contratos, desde]);
  const [al, setAl] = useState<Alcance>(ops.some((o) => o.alcance === alcanceInicial) ? alcanceInicial : ops[0]?.alcance ?? "linea");
  const op = ops.find((o) => o.alcance === al) ?? ops[0];
  const [avisos, setAvisos] = useState<AvisosAlTerminarVarios | null>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [motivo, setMotivo] = useState<string>(MOTIVOS_DE_FIN[0]);
  const [terminando, setTerminando] = useState(false);
  const [error, setError] = useState("");
  const claves = op?.claves ?? [];
  const llave = claves.join(",");
  useEffect(() => {
    let vivo = true;
    setAvisos(null); setSinLeer(false);
    avisosAlTerminarVarios(clave, llave.split(",")).then((a) => { if (vivo) setAvisos(a); }).catch(() => { if (vivo) setSinLeer(true); });
    return () => { vivo = false; };
  }, [clave, llave]);
  const proveedor = contratos.find((c) => c.muebles.some((m) => m.clave === desde.clave))?.proveedor ?? "";
  const muchos = claves.length > 1;
  const terminar = async () => {
    if (terminando) return;
    setTerminando(true); setError("");
    try {
      const r = await terminarVarios(clave, claves, motivo, al);
      const quedan = mueblesDe(contratos).filter((m) => !claves.includes(m.clave)).length > 0;
      onTerminado(`${fraseDeTerminado(al, claves.length, desde, proveedor)} ${quienesAvisados(r.avisos, quienMonta)}`.trim(), quedan);
    } catch (e) {
      setError(describeError(e, "No se pudo terminar. No se terminó nada."));
      setTerminando(false);
    }
  };
  const qm = avisos?.quien_monta;
  const deLa = (xs: string[]) => listaY(xs.map((x) => `la ${x}`));
  return (
    <Dialogo titulo={tituloDeTerminar(al, desde, proveedor)} onCerrar={onCerrar} data="terminar"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar} disabled={terminando}>Dejarlo así</button>
        <button type="button" className="pv-btn fc-btn-peligro" onClick={terminar} disabled={terminando} data-si-terminar>
          <Trash2 {...IC} /> {terminando ? "Terminando…" : al === "venta" ? "Sí, terminar toda la venta" : "Sí, terminar"}
        </button>
      </>}>
      {ops.length > 1 && (
        <fieldset className="fc-alcance">
          <legend className="pv-chico pv-medio">Qué se termina</legend>
          {ops.map((o) => (
            <label key={o.alcance} className="pv-casilla fc-radio">
              <input type="radio" name="fc-alcance" value={o.alcance} checked={o.alcance === al} onChange={() => setAl(o.alcance)} />
              <span>{o.texto}{o.alcance === "linea" && <span className="pv-cod"> {desde.linea.tipo}</span>}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="pv-alerta pv-alerta-error">
        <AlertTriangle {...IC} />
        <p className="crece">Termina hoy{avisos ? <>, <b className="pv-semi">{fecha(avisos.termina)}</b></> : ""}. {muchos ? `Los ${claves.length} espacios quedan libres` : "El espacio queda libre"} en Vender y {muchos ? "dejan" : "deja"} de contar en ocupación e ingresos. El dibujo de cómo debe quedar y la foto del armado <b className="pv-semi">se quedan</b>: son la prueba de lo que se acordó y de lo que se armó.</p>
      </div>
      <label className="pv-campo">
        <span>Motivo (queda en la bitácora; no va en ningún correo)</span>
        <select value={motivo} onChange={(e) => setMotivo(e.target.value)} data-motivo-de-fin>
          {MOTIVOS_DE_FIN.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <section aria-labelledby="fc-fin-avisos" className="pv-pila-2" data-a-quien-le-avisamos>
        <h3 id="fc-fin-avisos" className="pv-chico pv-semi">A quién le avisamos por correo</h3>
        {avisos ? (
          <ul className="fc-avisos-fin">
            {avisos.proveedores.map((p) => (
              <li key={p.proveedor ?? ""} data-aviso-proveedor>
                {p.proveedor_correo ? <Mail {...IC} /> : <AlertTriangle {...IC} />}
                <div className="crece">
                  {p.proveedor_correo ? (<>
                    <p><b className="pv-medio">{p.proveedor}</b> <span className="pv-chico pv-c2">{p.proveedor_correo}</span></p>
                    <p className="pv-chico pv-c2">«Tu contrato terminó», solo con {deLa(p.espacios)}. Sin el motivo.</p>
                    {p.al_proveedor && <VerCorreo c={p.al_proveedor} />}
                  </>) : <p><b className="pv-medio">{p.proveedor}</b> no tiene correo: avísale tú.</p>}
                </div>
              </li>
            ))}
            {qm && (qm.retira.length > 0 || qm.no_armar.length > 0) && (
              <li data-aviso-quien-monta>
                <User {...IC} />
                <div className="crece">
                  <p><b className="pv-medio">{quienMonta}</b> <span className="pv-chico pv-c2">quien monta · sin precios</span></p>
                  {qm.retira.length > 0 && <p className="pv-chico pv-c2">«Retira la exhibición» de {deLa(qm.retira)}: {qm.retira.length > 1 ? "ya estaban armadas" : "ya estaba armada"}.</p>}
                  {qm.no_armar.length > 0 && <p className="pv-chico pv-c2">«Ya no tienes que armarla»: {deLa(qm.no_armar)}, que todavía no {qm.no_armar.length > 1 ? "estaban armadas" : "estaba armada"}.</p>}
                  {qm.a_quien_monta && <VerCorreo c={qm.a_quien_monta} />}
                </div>
              </li>
            )}
            {qm && qm.por_que_no === "sin_correos" && (
              <li data-aviso-quien-monta><User {...IC} /><p className="pv-chico pv-c2 crece">A quien monta no le llega nada: esta sede no tiene a quién avisar de montaje.</p></li>
            )}
            {qm && qm.nada.length > 0 && qm.por_que_no !== "sin_correos" && (
              <li data-aviso-quien-monta-nada><User {...IC} /><p className="pv-chico pv-c2 crece">A {quienMonta} no le llega nada de {deLa(qm.nada)}: todavía no le había llegado el armado.</p></li>
            )}
          </ul>
        ) : sinLeer ? <p className="pv-chico pv-c2">No se pudo leer a quién se le avisa. Al terminar, el proveedor y quien monta reciben su correo igual.</p>
          : <p className="pv-chico pv-c2" role="status">Viendo a quién se le avisa…</p>}
        {avisos?.sede_de_ejemplo && <p className="pv-rotulo pv-c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>}
        {avisos && !avisos.sede_de_ejemplo && !avisos.correo_listo && <p className="pv-rotulo pv-c2">El envío de correos no está configurado: no sale ninguno.</p>}
      </section>
      <p className="pv-chico pv-c2" data-no-se-deshace>No se deshace. Si fue un error, vuelve a venderlo desde Vender.</p>
      {error && <p role="alert" className="pv-error">{error}</p>}
    </Dialogo>
  );
}

// ── «Reenviar» ───────────────────────────────────────────────────────────
export function ReenviarDialogo({ clave, c, sede, ejemplo, quienMonta, onCerrar, onListo }: {
  clave: string; c: ContratoDeLaFicha; sede: string; ejemplo: boolean; quienMonta: string;
  onCerrar: () => void; onListo: (texto: string) => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const enviar = async () => {
    setEnviando(true); setError("");
    try {
      const r = await reenviarElContrato(clave, c.proveedorId);
      const a = r.avisos;
      const quien = a.sede_de_ejemplo || ejemplo ? "En la sede de ejemplo no salió ningún correo."
        : !a.smtp_listo ? "No salió ningún correo: el envío no está configurado."
        : `Le llegó de nuevo a ${listaY([...(a.proveedor.length ? [c.proveedor] : []), ...(a.comercial.length ? ["comercial"] : []), ...(a.montaje.length ? [quienMonta] : [])]) || "nadie"}.`;
      onListo(`Reenviaste el contrato con ${c.proveedor}. ${quien}`);
    } catch (e) {
      setError(describeError(e, "No se pudo reenviar."));
      setEnviando(false);
    }
  };
  return (
    <Dialogo titulo={`¿Reenviar el contrato con ${c.proveedor}?`} onCerrar={onCerrar} data="reenviar"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar} disabled={enviando}>Dejarlo así</button>
        <button type="button" className="pv-btn pv-btn-pri" onClick={enviar} disabled={enviando} data-si-reenviar><Send {...IC} /> {enviando ? "Reenviando…" : "Reenviar"}</button>
      </>}>
      <p>Se envía de nuevo, igual que al firmarlo, a:</p>
      <ul className="fc-puntos pv-chico">
        <li><b>Comercial</b>: gerente y administrador de {sede}.</li>
        <li><b>El proveedor</b>: {c.correo ?? "sin correo"}, solo su contrato.</li>
        <li><b>Montaje</b>: {quienMonta}, sin precios.</li>
      </ul>
      <p className="pv-chico pv-c2">Le escribe a otras personas: no se deshace.</p>
      {ejemplo && <p className="pv-chico pv-c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>}
      {error && <p role="alert" className="pv-error">{error}</p>}
    </Dialogo>
  );
}
