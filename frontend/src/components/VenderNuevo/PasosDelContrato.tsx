/**
 * Los pasos 2 a 4 del Vender nuevo y «Venta lista»: el contrato a todo el
 * ancho y, a la derecha, «Dónde quedan» (el plano en miniatura).
 *
 *  · Paso 2, para quién y a qué precio: lo común (fechas, proveedor, marca,
 *    el valor) y una fila por mueble con su lápiz (sus fechas, su proveedor,
 *    su marca y, con la pieza de hoy, cómo se vende y su precio).
 *  · Paso 3, mostrárselo: el 3D de hoy, un botón por proveedor (cada uno ve
 *    sólo lo suyo). Se puede saltar.
 *  · Paso 4, cerrar: la frase, lo que choca, qué pasa al cerrar, el contrato
 *    mueble por mueble agrupado por proveedor, «Apartar sin firmar» y
 *    «Firmar contrato».
 *  · Venta lista: lo firmado, a quién se avisó y «Qué sigue» (la planometría
 *    y «Distribuir la cara», las piezas de hoy).
 */
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Box, Camera, Check, ChevronRight, CircleAlert, FilePenLine, Info, Loader2, Mail, Maximize2,
  Pencil, Send, UserRound, X,
} from "lucide-react";
import type { DatosDeVenderNuevo } from "./tipos";
import type { Motor } from "./motores";
import { BotonPresentar, CabeceraDeLaVenta, type EstadoDeLaVenta, type Paso } from "./VenderNuevo";
import { caraDe, cuentaDeLaVenta, fraseDeLaVenta } from "./agrupar";
import { alMes, choqueDe, conPrecio, conY, dia, meses, plata, plural } from "./util";
import { CampoProveedor } from "../Contrato/CamposDelContrato";
import { Avisos, carasDelVisorDe, Fila, QuePasaAhora } from "../Contrato/ModoVender";
import ConfirmarEdicion from "../Contrato/ConfirmarEdicion";
import { CampoFecha } from "./CampoFecha";
import TerminarLaVenta from "../Contrato/TerminarLaVenta";
import NotifyPreview from "../NotifyPreview";
import type { CaraDelVisor } from "../Contrato/VisorDeVenta";
import type { LineaDelContrato, ResumenContrato } from "../Contrato/Contrato";
import { useFixtureStore } from "../../store/fixtureStore";
import { textoDeCortes } from "../Contrato/Contrato";
import { nombreDelContrato, notaDelReemplazo, resumenDeCambios } from "../../utils/edicionDeContrato";
import { montajeAlGuardar, NOTA_DE_LA_PLANOMETRIA, type ResultadoDeTerminar } from "../../utils/montajeDelContrato";
import { pbDeTexto, pct } from "../../utils/participaciones";
import { hoyEnColombia } from "../../utils/canon";
import { meses as mesesDe, sumarDias } from "../../utils/meses";
import { useEsSedeDeEjemplo } from "../Plan/PlanEnPantalla";
import { internosVendidosEnLaParte } from "../../utils/slotsDeLasPartes";
import { parteDeSufijo } from "../../utils/partes";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export type CierreDeLaVenta =
  | { estado: "revisando" | "firmando"; texto: string }
  | { estado: "error"; texto: string };

type Fila = { l: LineaDelContrato; m: Motor };

export function PasosDelContrato({
  datos, motores, paso, presentar, onPresentar, estado, titulo, onIrAPaso, onFechas, onAbrir3D, onFirmar, cierre,
  firmados, onTerminar, onCancelar, onGuardarEntero,
}: {
  datos: DatosDeVenderNuevo;
  motores: Motor[];
  paso: Paso;
  presentar: boolean;
  onPresentar: (on: boolean) => void;
  estado: EstadoDeLaVenta;
  titulo: React.RefObject<HTMLHeadingElement>;
  onIrAPaso: (p: Paso) => void;
  onFechas: (desde: string, hasta: string) => void;
  onAbrir3D: (motor: string | null, cara: CaraDelVisor) => void;
  onFirmar: (tipo: "contrato" | "reserva") => void;
  cierre: CierreDeLaVenta | null;
  firmados: ResumenContrato[];
  onTerminar: () => void;
  onCancelar: () => void;
  /** «Guardar y reenviar» del contrato entero (2026-12-31). */
  onGuardarEntero?: () => void;
}) {
  const k = datos.contrato;
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const comunM = motores.find((m) => m.grupo.comun) ?? motores[0] ?? null;
  /** Editar el contrato ENTERO de un proveedor (2026-12-31): un motor por mueble. */
  const entero = k.semilla?.entero ?? null;
  /** Editar UN contrato (el de siempre). */
  const edita = entero ? null : comunM?.c.edita ?? null;
  const editando = !!edita || !!entero;
  // En el orden en que se eligieron (no por pedido): el lápiz no las mueve.
  const orden = new Map(k.espacios.map((e, i) => [caraDe(e), i] as const));
  const filas: Fila[] = motores.flatMap((m) => m.c.lineas.map((l) => ({ l, m })))
    .sort((a, b) => (orden.get(caraDe(a.l)) ?? 0) - (orden.get(caraDe(b.l)) ?? 0));
  const { muebles, proveedores } = cuentaDeLaVenta(motores.map((m) => m.grupo));
  const varios = filas.length > 1;
  const nombresProv = [...new Map(motores.filter((m) => m.grupo.proveedor.trim()).map((m) => [norm(m.grupo.proveedor), m.grupo.proveedor.trim()])).values()];

  // ── El valor de toda la venta ───────────────────────────────────────────
  const ventas = estado.valor === "ventas";
  const ventasPb = ventas ? pbDeTexto(estado.ventasTexto) : null;
  const sumaMes = filas.reduce((t, { l, m }) => t + (conPrecio(l) ? alMes(l, m.c) : 0), 0);
  const sumaTotal = filas.reduce((t, { l }) => t + (conPrecio(l) ? l.monto : 0), 0);
  const valorTxt = ventas ? `el ${ventasPb !== null ? pct(ventasPb).replace(/\s*%$/, "") : "…"} % de sus ventas`
    : estado.valor === "mensual" ? `${plata(sumaMes)} al mes` : `${plata(sumaTotal)} en total`;
  const valorDe = (l: LineaDelContrato, m: Motor) => (ventas ? (ventasPb !== null ? pct(ventasPb) : "—")
    : !conPrecio(l) ? "—" : estado.valor === "mensual" ? plata(alMes(l, m.c)) : plata(l.monto));
  const sumaDe = (ms: Motor[]) => {
    const ls = ms.flatMap((m) => m.c.lineas.map((l) => ({ l, m })));
    if (ventas) return valorTxt;
    return estado.valor === "mensual"
      ? `${plata(ls.reduce((t, { l, m }) => t + (conPrecio(l) ? alMes(l, m.c) : 0), 0))} al mes`
      : `${plata(ls.reduce((t, { l }) => t + (conPrecio(l) ? l.monto : 0), 0))} en total`;
  };

  // ── Lo que falta para cerrar (lo dice el motor de cada pedido) ─────────
  const chocan = filas.filter(({ l }) => !!choqueDe(l));
  const sinProveedor = motores.some((m) => !m.grupo.proveedor.trim() && m.c.lineas.length > 0);
  // Editando el contrato entero, lo que no cambió no frena: sólo lo que cambia.
  const cambian = entero ? motores.filter((m) => m.c.lineas.length > 0 && !!m.c.edicion && (m.c.edicion.cambios.length > 0 || m.c.edicion.reemplazo)) : [];
  const otroFalta = (entero ? cambian : motores).find((m) => m.c.lineas.length > 0 && !m.c.puedeGuardar)?.c.falta ?? null;
  const motivo = sinProveedor ? "Falta el proveedor." : chocan.length ? "Un mueble choca con otra venta en sus fechas." : otroFalta ? `${otroFalta}.` : "";
  const hoy = comunM?.c.hoy ?? hoyEnColombia();
  const hastaMin = motores.reduce((h, m) => (m.grupo.hasta < h ? m.grupo.hasta : h), "9999-12-31");
  const faltaReserva = motores.map((m) => (m.c.lineas.length ? m.c.faltaReserva : null)).find(Boolean) ?? null;

  // El apartado: 7 días, a la vista y editable (decisión del dueño, 2026-12-22).
  useEffect(() => {
    if (paso !== 4 || estado.caduca || !filas.length) return;
    const siete = sumarDias(hoy, 7);
    estado.setCaduca(siete > hastaMin ? hastaMin : siete);
  }, [paso, filas.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── El lápiz de cada fila ────────────────────────────────────────────────
  const [abierta, setAbierta] = useState<string | null>(null);
  // Editando el contrato entero desde un mueble («Editar este mueble» o el
  // «⋯» de su tarjeta): ese mueble empieza con su lápiz abierto (ronda 20, 4 A).
  const abrioElSuyo = useRef<string | null>(null);
  useEffect(() => {
    const quiere = entero?.abrir;
    if (!quiere || abrioElSuyo.current === k.semilla?.id) return;
    const f = filas.find(({ l }) => `${l.fixture.id}-${l.face}` === quiere);
    if (!f) return;
    abrioElSuyo.current = k.semilla?.id ?? null;
    setAbierta(f.l.clave);
  }, [entero?.abrir, k.semilla?.id, filas.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [confirmando, setConfirmando] = useState(false);
  const ocupado = cierre?.estado === "revisando" || cierre?.estado === "firmando" || motores.some((m) => m.c.estado === "guardando");

  const tituloPaso = paso === 5 ? "Venta lista"
    : entero ? (paso === 2 ? `Editar el contrato con ${entero.proveedor}` : "Guardar y avisar")
    : edita ? (paso === 2 ? `Editar el contrato con ${edita.antes.proveedor}` : "Guardar y avisar")
    : paso === 2 ? "Para quién y a qué precio" : paso === 3 ? "Mostrárselo al proveedor" : "Cerrar la venta";

  const atras = (p: Paso) => (
    <button type="button" className="vn-btn" onClick={() => onIrAPaso(p)} disabled={ocupado}>
      <ArrowLeft {...ICONO} />Atrás
    </button>
  );
  const total = (arriba = false) => (filas.length && !(presentar && proveedores > 1) ? (
    <p className={`vn-total${arriba ? " arriba" : ""}`} aria-live="polite">
      <span>{varios ? "Contrato completo" : "Valor"}</span>
      <b className="vn-num">{valorTxt}</b>
    </p>
  ) : <span className="vn-empuja" />);

  // ── Cada paso ────────────────────────────────────────────────────────────
  let cuerpo: React.ReactNode = null;
  let pie: React.ReactNode = null;

  if (paso !== 5 && !filas.length) {
    cuerpo = (
      <div className="vn-vacio">
        <p><b>Todavía no elegiste ningún espacio.</b> Empieza por las fechas y un espacio libre.</p>
        <button type="button" className="vn-btn vn-btn-pri" onClick={() => onIrAPaso(1)}>Elegir un espacio</button>
      </div>
    );
  } else if (paso === 2) {
    const primera = filas[0]?.l;
    cuerpo = (
      <>
        {edita && (
          <div className="vn-banda-edicion" data-editando={edita.leaseId}>
            <FilePenLine {...ICONO} />
            <div className="crece">
              <b>Editando el contrato de <span className="vn-cod">{nombreDelContrato(edita.antes)}</span></b>
              <span className="vn-chico">{edita.antes.proveedor} · {dia(edita.antes.desde)} – {dia(edita.antes.hasta)}</span>
            </div>
          </div>
        )}
        <section className="vn-comun" aria-labelledby="vn-comun-tit">
          <h2 id="vn-comun-tit" className="vn-comun-tit">
            {varios ? "Aplica a todos los muebles salvo los que cambies"
              : <>{primera?.fixture.label || primera?.nombre} <span className="vn-cod">{primera?.visible}</span>{primera?.tipo === "pc" && primera.pb > 0 ? `, el ${pct(primera.pb)} de la cara` : ""}</>}
          </h2>
          <FechasComunes edita={editando} arranco={entero
            ? motores.some((m) => !!m.c.edita?.arranco && !estado.propios[caraDe(m.grupo.espacios[0])]?.desde) : !!edita?.arranco} desde={estado.comun.desde} hasta={estado.comun.hasta}
            onFechas={onFechas} onCambiar={() => onIrAPaso(1)} varios={varios}
            mostrar={() => {
              const deEl = motores.filter((m) => proveedores <= 1 || m.grupo.comun);
              const caras = deEl.flatMap((m) => carasDelVisorDe(m.c.lineas, nombresPropios));
              if (caras.length) onAbrir3D(null, caras[caras.length - 1]);
            }}
            sePuedeMostrar={motores.some((m) => carasDelVisorDe(m.c.lineas, nombresPropios).length > 0)} />
          <div className="vn-rejilla-2">
            <div className="vn-campo">
              <span className="vn-rot" id="vn-prov-rot">{varios && !edita ? "Proveedor común" : "Proveedor"}</span>
              <CampoProveedor valor={estado.comun.proveedor} onCambio={(v) => estado.setComun({ proveedor: v })} />
            </div>
            <label className="vn-campo">
              <span className="vn-rot">{varios && !edita ? "Marca común (opcional)" : "Marca (opcional)"}</span>
              <input className="vn-entrada" value={estado.comun.marca} onChange={(e) => estado.setComun({ marca: e.target.value })}
                placeholder="La que va en el espacio…" autoComplete="off" />
            </label>
          </div>
          <ElValor estado={estado} motores={motores} filas={filas} varios={varios} />
          {comunM?.c.avisoCortes && (
            <p className="vn-chico" data-aviso-cortes>
              {comunM.c.avisoCortes}
              {comunM.c.corte === "mensual" && /^Queda/.test(comunM.c.avisoCortes) ? ". Si ya los cobraste por fuera, elige «Al final»." : "."}
            </p>
          )}
        </section>
        <CorreoYNota estado={estado} edita={editando} proveedores={nombresProv} sede={comunM?.c.sede ?? datos.sede}
          correoEdicion={edita && comunM ? { valor: comunM.c.correo, cambiar: (v) => { comunM.c.setCorreo(v); estado.setComun({ correo: v }); } } : null} />
        {editando && (
          // Ronda 16, dibujo 11 (etapa 5 C): a un contrato firmado no se le agregan muebles.
          <div className="vn-otro-mueble" data-otro-mueble>
            <p className="vn-chico"><Info size={14} aria-hidden /><span><b className="vn-semi">¿Otro mueble?</b> A un contrato firmado no se le agregan muebles: véndelo aparte desde Vender y queda en su propio contrato, con su correo.</span></p>
            <button type="button" className="vn-enlace" onClick={onTerminar} data-vender-otro-espacio>Vender otro espacio</button>
          </div>
        )}
        {varios && chocan.length > 0 && (
          <div className="vn-alerta vn-alerta-error" role="alert">
            <CircleAlert {...ICONO} />
            <div className="crece"><b>{chocan.length === 1 ? "Un mueble choca" : `${chocan.length} muebles chocan`} con otra venta en sus fechas.</b> Está marcado en rojo en la lista de los muebles.</div>
          </div>
        )}
        {varios ? (
          <ListaDeMuebles filas={filas} estado={estado} abierta={abierta} setAbierta={setAbierta} valorDe={valorDe}
            col={ventas ? "De sus ventas" : estado.valor === "mensual" ? "Al mes" : "En total"} datos={datos} edita={!!edita} entero={!!entero} />
        ) : filas[0] && (
          <details className="vn-plegado" open={!!filas[0].l.sinElegir || (filas[0].l.tipo === "pc" && filas[0].l.pb <= 0) || !!edita || undefined}>
            <summary><ChevronRight {...ICONO} />Cómo se vende y su precio</summary>
            <div className="vn-plegado-cuerpo vn-fila-de-hoy">
              <Fila l={filas[0].l} c={filas[0].m.c} sePuedeQuitar={false} onResaltar={k.onResaltar}
                onSumarEnTodas={k.onSumarEnTodas} abierta onAbrir={() => {}} ocupacionDe={filas[0].m.c.ocupacionDe} onVenderAsi={k.onVenderAsi} />
            </div>
          </details>
        )}
        {!varios && filas[0] && <NotaDeRepisas l={filas[0].l} />}
      </>
    );
    pie = editando ? (
      <>
        <button type="button" className="vn-btn" onClick={k.onSalirDeEdicion} data-salir-de-la-edicion>
          {k.rotuloDeSalir ? <><ArrowLeft {...ICONO} />{k.rotuloDeSalir}</> : <><X {...ICONO} />Salir sin cambios</>}
        </button>
        {total()}
        <button type="button" className="vn-btn vn-btn-pri" data-vn-siguiente aria-keyshortcuts="Control+Enter" onClick={() => onIrAPaso(4)}>
          Siguiente: revisar y avisar
        </button>
      </>
    ) : (
      <>
        {atras(1)}
        {total()}
        <button type="button" className="vn-btn vn-btn-fantasma" onClick={() => onIrAPaso(4)}>Cerrar sin mostrar</button>
        <button type="button" className="vn-btn vn-btn-pri" data-vn-siguiente aria-keyshortcuts="Control+Enter" onClick={() => onIrAPaso(3)}>
          Siguiente: mostrárselo
        </button>
      </>
    );
  } else if (paso === 3) {
    const porProveedor = motores.filter((m) => m.c.lineas.length);
    const grupos = [...new Map(porProveedor.map((m) => [norm(m.grupo.proveedor), porProveedor.filter((x) => norm(x.grupo.proveedor) === norm(m.grupo.proveedor))])).values()];
    const abrirDe = (ms: Motor[]) => {
      const caras = ms.flatMap((m) => carasDelVisorDe(m.c.lineas, nombresPropios));
      if (caras.length) onAbrir3D(ms[0].id, caras[caras.length - 1]);
    };
    cuerpo = (
      <>
        <Inerte className="vn-previa">{datos.plano({ presentar })}</Inerte>
        {grupos.length > 1 ? (
          <>
            <p className="vn-semi">Cada proveedor ve solo lo suyo:</p>
            <div className="vn-pila">
              {grupos.map((ms) => {
                const n = new Set(ms.flatMap((m) => m.c.lineas.map((l) => `${l.fixture.id}-${l.face}`))).size;
                const puede = ms.some((m) => carasDelVisorDe(m.c.lineas, nombresPropios).length > 0);
                return (
                  <button key={ms[0].id} type="button" className="vn-btn vn-btn-ancho" data-ver-3d disabled={!puede}
                    title={puede ? undefined : "Ninguno de sus muebles se puede mostrar en 3D en estas fechas."}
                    onClick={() => abrirDe(ms)}>
                    <Maximize2 {...ICONO} />Mostrar a {ms[0].grupo.proveedor.trim() || "(sin proveedor)"} ({plural(n, "mueble", "muebles")})
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <button type="button" className="vn-btn vn-btn-grande vn-btn-ancho" data-ver-3d onClick={() => abrirDe(porProveedor)}
            disabled={!porProveedor.some((m) => carasDelVisorDe(m.c.lineas, nombresPropios).length > 0)}>
            <Maximize2 {...ICONO} />Mostrar en pantalla completa
          </button>
        )}
        <p className="vn-chico">No verá precios ni a otros proveedores. Este paso se puede saltar.{" "}
          <span className="vn-def" title="Su nombre, su espacio, sus fechas y tres tomas: de frente, tres cuartos y de cerca. Puede probar su producto. No verá precios ni a otros proveedores.">
            <Info size={14} aria-label="Qué verá" /></span>
        </p>
      </>
    );
    pie = presentar ? (
      <>
        <button type="button" className="vn-btn" onClick={() => onPresentar(false)}>Salir de presentar</button>
        {total()}
      </>
    ) : (
      <>
        {atras(2)}
        {total()}
        <button type="button" className="vn-btn vn-btn-pri" data-vn-siguiente aria-keyshortcuts="Control+Enter" onClick={() => onIrAPaso(4)}>
          Siguiente: cerrar la venta
        </button>
      </>
    );
  } else if (paso === 4) {
    const primera = filas[0];
    const apartando = estado.caduca;
    const primeraQueChoca = chocan[0];
    cuerpo = (
      <>
        {entero ? (
          <EdicionEntera motores={motores} cambian={cambian} proveedor={entero.proveedor} sede={comunM?.c.sede ?? datos.sede} quienMonta={k.quienMonta ?? null} />
        ) : edita && comunM ? (
          <Edicion m={comunM} />
        ) : varios ? (
          <p className="vn-frase">
            {fraseDeLaVenta(muebles, proveedores)}{" "}
            <span className="vn-def" title="Más abajo está cada mueble con su proveedor, sus fechas y su valor."><Info size={14} aria-label="Mueble por mueble" /></span>
          </p>
        ) : primera && (
          <p className="vn-frase">
            Le vendes {primera.l.tipo === "pc" && primera.l.pb > 0 ? `el ${pct(primera.l.pb)} de ` : ""}{primera.l.visible} a <b>{primera.m.grupo.proveedor.trim() || "…"}</b>{" "}
            del <b>{dia(primera.m.grupo.desde)}</b> al <b>{dia(primera.m.grupo.hasta)}</b> por <b>{valorTxt}</b>.
          </p>
        )}
        {primeraQueChoca && (
          <div className="vn-alerta vn-alerta-error" role="alert">
            <CircleAlert {...ICONO} />
            <div className="crece">
              <b>{chocan.length === 1 ? "Un mueble choca" : `${chocan.length} muebles chocan`} con otra venta en sus fechas.</b>{" "}
              <button type="button" className="vn-enlace" onClick={() => { setAbierta(primeraQueChoca.l.clave); onIrAPaso(2); }}>Cambiar sus fechas</button>
            </div>
          </div>
        )}
        {sinProveedor && (
          <div className="vn-alerta vn-alerta-error" role="alert">
            <CircleAlert {...ICONO} />
            <div className="crece">
              <b>Falta el proveedor{varios ? " de algún mueble" : ""}.</b> Sin él no se puede apartar ni firmar.{" "}
              <button type="button" className="vn-enlace" onClick={() => onIrAPaso(2)}>Escribir el proveedor</button>
            </div>
          </div>
        )}
        {!sinProveedor && !chocan.length && otroFalta && (!entero || cambian.length > 0) && (
          <div className="vn-alerta vn-alerta-error" role="alert">
            <CircleAlert {...ICONO} />
            <div className="crece"><b>{otroFalta}.</b> <button type="button" className="vn-enlace" onClick={() => onIrAPaso(2)}>Volver al paso 2</button></div>
          </div>
        )}
        <AvisoDelCierre cierre={cierre} motores={motores} />
        {!editando && (
          <div>
            <h2 className="vn-chico vn-semi">Qué pasa al cerrar</h2>
            <ul className="vn-puntos vn-chico">
              <li>
                <span className="vn-caduca">
                  Si lo apartas y no se firma, queda apartado hasta el{" "}
                  <CampoFecha chica etiqueta="Apartado hasta" valor={apartando} min={hoy} max={hastaMin} onCambio={estado.setCaduca} />
                  {" "}y después se libera solo.
                </span>
                {faltaReserva && <span className="vn-txt-error"> {faltaReserva}</span>}
              </li>
              <li>Queda en el plano y entra al Panel de ventas.</li>
              <QuienMonta sede={comunM?.c.sede ?? datos.sede} varios={varios} desde={primera?.m.grupo.desde ?? ""} />
              <li>Si pusiste el correo, {proveedores > 1 ? "cada proveedor recibe el resumen de lo suyo" : "el proveedor recibe el resumen"}.</li>
            </ul>
            <NotifyPreview sede={comunM?.c.sede ?? datos.sede} />
          </div>
        )}
        {varios && !editando && (
          <section aria-labelledby="vn-firma-tit" className="vn-firma">
            <h2 id="vn-firma-tit" className="vn-semi">El contrato, mueble por mueble</h2>
            {[...new Map(motores.filter((m) => m.c.lineas.length).map((m) => [norm(m.grupo.proveedor), m])).keys()].map((p) => {
              const ms = motores.filter((m) => norm(m.grupo.proveedor) === p && m.c.lineas.length);
              const n = new Set(ms.flatMap((m) => m.c.lineas.map((l) => `${l.fixture.id}-${l.face}`))).size;
              return (
                <div className="vn-grupo" key={p || "sin"}>
                  <div className="vn-grupo-cab">
                    <span><b>{ms[0].grupo.proveedor.trim() || "Sin proveedor"}</b> firma {plural(n, "mueble", "muebles")}</span>
                    <span>{sumaDe(ms)}</span>
                  </div>
                  <ul>
                    {ms.flatMap((m) => m.c.lineas.map((l) => {
                      const ch = choqueDe(l);
                      return (
                        <li key={`${m.id}|${l.clave}`} className={`vn-fm${ch ? " con-choque" : ""}`}>
                          <div className="vn-fm-fila sin-lapiz">
                            <span className="vn-fm-cod">{l.visible}</span>
                            <span className="vn-fm-fechas">{dia(m.grupo.desde)} – {dia(m.grupo.hasta)}</span>
                            <span className="vn-fm-prov">{m.grupo.marca.trim() || <span className="vn-c2">sin marca</span>}</span>
                            <span className="vn-fm-valor vn-num">{valorDe(l, m)}</span>
                          </div>
                          {ch && <p className="vn-fm-choque"><CircleAlert size={14} aria-hidden />{ch}</p>}
                        </li>
                      );
                    }))}
                  </ul>
                </div>
              );
            })}
            {proveedores > 1 && (
              <p className="vn-nota-firma"><UserRound {...ICONO} /><span><b>Cada proveedor firma su parte</b> y recibe solo lo suyo: nunca ve los muebles ni el dinero del otro.</span></p>
            )}
          </section>
        )}
      </>
    );
    const soloForma = !!edita && !!comunM?.c.soloForma;
    const soloFormaEntero = !!entero && cambian.length > 0 && cambian.every((m) => m.c.soloForma);
    const motivoEntero = !cambian.length ? "Todavía no cambiaste nada." : sinProveedor ? "Falta el proveedor."
      : chocan.length ? "Un mueble choca con otra venta en sus fechas." : otroFalta ? `${otroFalta}.` : "";
    pie = entero ? (
      <>
        {total(true)}
        <button type="button" className="vn-btn" onClick={() => onIrAPaso(2)} disabled={ocupado}><ArrowLeft {...ICONO} />Atrás</button>
        <button type="button" className="vn-btn vn-btn-fantasma" onClick={k.onSalirDeEdicion} disabled={ocupado}>No guardar</button>
        <span className="vn-empuja" />
        <button type="button" className="vn-btn vn-btn-pri" data-guardar-edicion data-guardar-entero disabled={ocupado || !!motivoEntero}
          title={motivoEntero || undefined} onClick={onGuardarEntero}>
          {ocupado ? <Loader2 {...ICONO} className="vn-gira" /> : soloFormaEntero ? <Check {...ICONO} /> : <Send {...ICONO} />}
          {ocupado ? "Guardando…" : soloFormaEntero ? "Guardar cambios" : "Guardar y reenviar"}
        </button>
      </>
    ) : edita && comunM ? (
      <>
        {total(true)}
        <button type="button" className="vn-btn" onClick={() => onIrAPaso(2)} disabled={ocupado}><ArrowLeft {...ICONO} />Atrás</button>
        <button type="button" className="vn-btn vn-btn-fantasma" onClick={k.onSalirDeEdicion} disabled={ocupado}>No guardar</button>
        <span className="vn-empuja" />
        <button type="button" className="vn-btn vn-btn-pri" data-guardar-edicion disabled={ocupado || !comunM.c.puedeGuardar}
          title={comunM.c.falta ?? undefined}
          onClick={soloForma ? () => void comunM.c.guardar() : () => setConfirmando(true)}>
          {ocupado ? <Loader2 {...ICONO} className="vn-gira" /> : soloForma ? <Check {...ICONO} /> : <Send {...ICONO} />}
          {soloForma ? "Guardar cambios" : "Guardar y reenviar"}
        </button>
      </>
    ) : (
      <>
        {total(true)}
        {atras(3)}
        <button type="button" className="vn-btn vn-btn-fantasma" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
        <span className="vn-empuja" />
        <button type="button" className="vn-btn" data-apartar disabled={ocupado || !!motivo || !!faltaReserva}
          title={motivo || faltaReserva || undefined} onClick={() => onFirmar("reserva")}>Apartar sin firmar</button>
        <button type="button" className="vn-btn vn-btn-pri" data-firmar disabled={ocupado || !!motivo} title={motivo || undefined}
          onClick={() => onFirmar("contrato")}>
          {cierre?.estado === "firmando" || cierre?.estado === "revisando" ? <><Loader2 {...ICONO} className="vn-gira" />Firmando…</> : "Firmar contrato"}
        </button>
      </>
    );
  } else if (paso === 5) {
    cuerpo = <VentaLista firmados={firmados} datos={datos} />;
    pie = (
      <>
        {firmados[0] && firmados[0].tipo !== "reserva" && (
          <VerSuTarjeta firmado={firmados[0]} datos={datos} />
        )}
        {k.onVolver && (
          <button type="button" className="vn-btn" onClick={() => { const v = k.onVolver!; onTerminar(); v(); }} data-volver-a-supervisar>
            <ArrowLeft {...ICONO} />{k.rotuloDeVolver}
          </button>
        )}
        <span className="vn-empuja" />
        <button type="button" className="vn-btn" onClick={onTerminar} data-vender-otro>Vender otro espacio</button>
      </>
    );
  }

  const codigos = paso === 5 ? firmados.flatMap((f) => f.espacios) : filas.map(({ l }) => l.visible);
  return (
    <>
      <CabeceraDeLaVenta
        paso={paso === 5 ? 5 : paso}
        titulo={tituloPaso}
        refTitulo={titulo}
        enlaces={!presentar && !editando && paso !== 5}
        onIrAPaso={onIrAPaso}
        presentar={presentar}
        acciones={paso === 3 && !editando ? <BotonPresentar presentar={presentar} onPresentar={onPresentar} /> : undefined}
      />
      <div className="vn-contrato-dos">
        <section className="vn-tarjeta vn-contrato" aria-label={tituloPaso}>
          <div className="vn-contrato-cuerpo">{cuerpo}</div>
          {pie && <div className="vn-contrato-pie">{pie}</div>}
        </section>
        <aside className="vn-tarjeta vn-mini" aria-labelledby="vn-mini-tit">
          <h2 id="vn-mini-tit" className="vn-chico vn-semi">Dónde quedan</h2>
          {paso !== 3 && <Inerte className="vn-mini-plano">{datos.plano({ presentar, sinRotulos: true })}</Inerte>}
          <p className="vn-chico">{codigos.length ? `${plural(codigos.length, "mueble", "muebles")}: ${codigos.join(", ")}` : "Sin muebles todavía."}</p>
          {!editando && !presentar && paso !== 5 && (
            <button type="button" className="vn-enlace" onClick={() => onIrAPaso(1)}>Cambiar los muebles o las fechas</button>
          )}
        </aside>
      </div>
      {edita && comunM && confirmando && (
        <ConfirmarEdicion c={comunM.c} onVolver={() => setConfirmando(false)}
          onGuardar={() => { setConfirmando(false); void comunM.c.guardar(); }} />
      )}
    </>
  );
}

/** Un plano para mirar, no para tocar: ni el mouse ni el teclado entran
 *  (`inert`, que React 18 no conoce como propiedad). */
function Inerte({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.setAttribute("inert", ""); }, []);
  return <div className={className} aria-hidden="true" ref={ref}>{children}</div>;
}

/** Las fechas comunes: el rango y «Cambiar» (al paso 1); editando, en su
 *  lugar, con el «Desde» quieto si el contrato ya arrancó. */
function FechasComunes({ edita, arranco, desde, hasta, onFechas, onCambiar, varios, mostrar, sePuedeMostrar }: {
  edita: boolean; arranco: boolean; desde: string; hasta: string; onFechas: (d: string, h: string) => void;
  onCambiar: () => void; varios: boolean; mostrar: () => void; sePuedeMostrar: boolean;
}) {
  const [abiertas, setAbiertas] = useState(false);
  const n = desde <= hasta ? meses(Math.max(0, mesesDe(desde, hasta))) : "";
  return (
    <>
      <div className="vn-comun-fechas">
        <span className="vn-rot">Fechas</span>
        <span className="crece">{dia(desde)} – {dia(hasta)}{n ? `, ${n}` : ""}</span>
        <button type="button" className="vn-enlace" aria-label={`Cambiar las fechas${varios ? " comunes" : ""}`}
          aria-expanded={edita ? abiertas : undefined} onClick={edita ? () => setAbiertas((x) => !x) : onCambiar}>Cambiar</button>
        <button type="button" className="vn-btn vn-btn-chico" data-ver-3d aria-haspopup="dialog" onClick={mostrar} disabled={!sePuedeMostrar}
          title={sePuedeMostrar ? undefined : "Ninguno de estos muebles se puede mostrar en 3D en estas fechas."}>
          <Box {...ICONO} />Mostrar en 3D
        </button>
      </div>
      {edita && abiertas && (
        <div className="vn-rejilla-2">
          <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Desde</span>
            <CampoFecha etiqueta="Desde" valor={desde} disabled={arranco} onCambio={(d) => onFechas(d, hasta)}
              describedBy={arranco ? "vn-arranco" : undefined} />
            {arranco && <span className="vn-chico" id="vn-arranco" data-desde-bloqueado>Ya arrancó: el «Desde» no se mueve.</span>}
          </div>
          <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Hasta</span>
            <CampoFecha etiqueta="Hasta" valor={hasta} min={desde} onCambio={(h) => onFechas(desde, h)} />
          </div>
        </div>
      )}
    </>
  );
}


/** «El valor»: Total | Mensual | % de ventas y, debajo, su control. */
function ElValor({ estado, motores, filas, varios }: { estado: EstadoDeLaVenta; motores: Motor[]; filas: Fila[]; varios: boolean }) {
  const con = filas.filter(({ l }) => conPrecio(l));
  /** Sin tarifa de referencia no hay de dónde sacar el precio: el campo
   *  aparece abierto, para escribirlo. */
  const sinTarifa = con.some(({ l }) => l.ref === null);
  const [cambiando, setCambiando] = useState(sinTarifa);
  useEffect(() => { if (sinTarifa) setCambiando(true); }, [sinTarifa]);
  const mensual = con.reduce((t, { l, m }) => t + alMes(l, m.c), 0);
  const total = con.reduce((t, { l }) => t + l.monto, 0);
  const tarifa = con.reduce((t, { l, m }) => t + (l.ref ?? (m.c.nMeses ? alMes(l, m.c) : 0)), 0);
  const aMano = con.some(({ l, m }) => m.c.tocado(l.clave));
  const fuente = !con.length ? "Elige cuánto de la cara para ver el precio."
    : aMano ? "Cambiado a mano." : varios ? "Suma de las tarifas." : "La tarifa de referencia.";
  /** Escribir el valor de TODA la venta: se reparte entre los muebles según
   *  su tarifa (sin tarifa, parejo); lo que no se divide justo, al primero. */
  const repartir = (txt: string, modo: "mensual" | "total") => {
    const n = Number(txt.replace(/\D/g, "")) || 0;
    if (!con.length) return;
    const pesos = con.map(({ l }) => l.ref ?? 0);
    const suma = pesos.reduce((a, b) => a + b, 0);
    const partes = con.map((_, i) => Math.floor(suma > 0 ? (n * pesos[i]) / suma : n / con.length));
    partes[0] += n - partes.reduce((a, b) => a + b, 0);
    con.forEach(({ l, m }, i) => {
      // Cada línea se escribe como se lee («al mes» o «total»); la pantalla
      // da el total del periodo: se pasa a lo de la línea.
      const v = modo === l.modo ? partes[i] : modo === "total" ? Math.round(partes[i] / Math.max(1, m.c.nMeses)) : partes[i] * m.c.nMeses;
      m.c.escribirValor(l.clave, String(v));
    });
  };
  const seg = (v: "total" | "mensual" | "ventas", t: string) => (
    <button type="button" role="radio" aria-checked={estado.valor === v} tabIndex={estado.valor === v ? 0 : -1}
      onClick={() => estado.setValor(v)}
      onKeyDown={(e) => {
        const orden = ["total", "mensual", "ventas"] as const;
        const i = orden.indexOf(estado.valor);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const j = (i + (e.key === "ArrowRight" ? 1 : 2)) % 3;
          estado.setValor(orden[j]);
          requestAnimationFrame(() => (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus());
        }
      }}>{t}</button>
  );
  const pb = estado.valor === "ventas" ? pbDeTexto(estado.ventasTexto) : null;
  const m0 = motores.find((m) => m.c.lineas.length);
  const cortes = m0?.c.cortes ?? [];
  return (
    <>
      <div className="vn-valor-fila">
        <div className="vn-campo">
          <span className="vn-rot" id="vn-valor-rot">El valor</span>
          <div className="vn-seg" role="radiogroup" aria-labelledby="vn-valor-rot">
            {seg("total", "Total")}{seg("mensual", "Mensual")}{seg("ventas", "% de ventas")}
          </div>
        </div>
        {estado.valor === "mensual" ? (cambiando ? (
          <label className="vn-campo"><span className="vn-rot">Precio al mes</span>
            <span className="vn-unidad">
              <input className="vn-entrada" aria-label="Precio al mes" inputMode="numeric" autoFocus={!sinTarifa} value={mensual ? mensual.toLocaleString("es-CO") : ""}
                onChange={(e) => repartir(e.target.value, "mensual")} aria-describedby="vn-precio-ayuda" autoComplete="off" />
              <span>$</span>
            </span>
            <span className="vn-chico" id="vn-precio-ayuda">
              {sinTarifa ? "Sin tarifa de referencia: escribe el precio." : <>La tarifa da {plata(tarifa)}.{" "}
                <button type="button" className="vn-enlace" onClick={() => setCambiando(false)}>Listo</button></>}
            </span>
          </label>
        ) : (
          <div className="vn-campo">
            <span className="vn-rot">Precio al mes</span>
            <span className="vn-chico vn-fuente">{fuente}{" "}
              <button type="button" className="vn-enlace" aria-label="Cambiar el precio al mes" onClick={() => setCambiando(true)}>Cambiar</button>
            </span>
          </div>
        )) : estado.valor === "total" ? (
          <label className="vn-campo"><span className="vn-rot">Monto por todo el periodo</span>
            <span className="vn-unidad">
              <input className="vn-entrada" aria-label="Monto por todo el periodo" inputMode="numeric" value={total.toLocaleString("es-CO")} autoComplete="off"
                onChange={(e) => repartir(e.target.value, "total")} />
              <span>$</span>
            </span>
          </label>
        ) : (
          <div className="vn-campo">
            <label className="vn-campo"><span className="vn-rot">% de sus ventas</span>
              <span className="vn-unidad">
                <input className="vn-entrada" aria-label="% de sus ventas" inputMode="decimal" value={estado.ventasTexto} placeholder="8" autoComplete="off"
                  onChange={(e) => estado.setVentasTexto(e.target.value)} aria-describedby="vn-pv-ayuda"
                  aria-invalid={estado.ventasTexto.trim() !== "" && pb === null ? true : undefined} />
                <span>%</span>
              </span>
            </label>
          </div>
        )}
      </div>
      {estado.valor === "ventas" && (
        <div className="vn-corte">
          <p className="vn-chico" id="vn-pv-ayuda">Paga ese porcentaje de lo que vende ahí, con las ventas del ERP.</p>
          <div className="vn-corte-fila">
            <span className="vn-rot" id="vn-corte-rot">El corte</span>
            <div className="vn-seg vn-seg-chico" role="group" aria-labelledby="vn-corte-rot">
              <button type="button" aria-pressed={estado.corte === "mensual"} onClick={() => estado.setCorte("mensual")}>Cada mes</button>
              <button type="button" aria-pressed={estado.corte === "al_final"} onClick={() => estado.setCorte("al_final")}>Al final</button>
            </div>
            <span className="vn-chico">{cortes.length === 0 ? "Elige las fechas para ver los cortes."
              : estado.corte === "al_final" ? `Se calcula al final: ${textoDeCortes(cortes)}.` : `Se calcula en cada corte: ${textoDeCortes(cortes)}.`}</span>
          </div>
        </div>
      )}
    </>
  );
}

/** «Correo y nota para el proveedor (opcional)», plegado. Con varios
 *  proveedores, un correo para cada uno. Editando, sólo el correo (la nota
 *  interna no viaja: Vender lo mira el proveedor). */
function CorreoYNota({ estado, edita, proveedores, sede, correoEdicion }: {
  estado: EstadoDeLaVenta; edita: boolean; proveedores: string[]; sede: string;
  correoEdicion: { valor: string; cambiar: (v: string) => void } | null;
}) {
  const otros = proveedores.filter((p) => norm(p) !== norm(estado.comun.proveedor));
  return (
    <details className="vn-plegado">
      <summary><ChevronRight {...ICONO} />{edita ? "Correo del proveedor (opcional)" : `Correo y nota para ${proveedores.length > 1 ? "los proveedores" : "el proveedor"} (opcional)`}</summary>
      <div className="vn-plegado-cuerpo vn-pila">
        <label className="vn-campo">
          <span className="vn-rot"><Mail size={14} aria-hidden /> Correo{otros.length ? ` de ${estado.comun.proveedor.trim() || "el proveedor común"}` : ""}</span>
          <input className="vn-entrada" type="email" autoComplete="email" spellCheck={false} placeholder="nombre@proveedor.com…"
            value={correoEdicion ? correoEdicion.valor : estado.comun.correo}
            onChange={(e) => (correoEdicion ? correoEdicion.cambiar(e.target.value) : estado.setComun({ correo: e.target.value }))} />
        </label>
        {edita && <span className="vn-chico">Se completa solo si el proveedor no tenía uno: el que ya tiene no se cambia.</span>}
        {!edita && otros.map((p) => (
          <label className="vn-campo" key={p}>
            <span className="vn-rot"><Mail size={14} aria-hidden /> Correo de {p}</span>
            <input className="vn-entrada" type="email" autoComplete="off" spellCheck={false} placeholder="nombre@proveedor.com…"
              value={estado.correos[norm(p)] ?? ""} onChange={(e) => estado.setCorreo(p, e.target.value)} />
          </label>
        ))}
        {!edita && (
          <label className="vn-campo">
            <span className="vn-rot">Nota</span>
            <textarea className="vn-entrada" rows={3} value={estado.comun.nota} onChange={(e) => estado.setComun({ nota: e.target.value })}
              placeholder="Algo que haya que saber de este acuerdo…" />
          </label>
        )}
        <NotifyPreview sede={sede} />
      </div>
    </details>
  );
}

/** Los muebles de la venta: una fila por línea (código, fechas, proveedor y
 *  valor). Lo propio va en negrita y se cambia en el lápiz de la fila. */
function ListaDeMuebles({ filas, estado, abierta, setAbierta, valorDe, col, datos, edita, entero = false }: {
  filas: Fila[]; estado: EstadoDeLaVenta; abierta: string | null; setAbierta: (k: string | null) => void;
  valorDe: (l: LineaDelContrato, m: Motor) => string; col: string; datos: DatosDeVenderNuevo; edita: boolean;
  /** Editar el contrato entero: no se quita ni se agrega un mueble, ni cambia cómo se vende. */
  entero?: boolean;
}) {
  const hayPropio = Object.keys(estado.propios).length > 0;
  const largo = filas.length > 6;
  return (
    <section className="vn-grupo vn-fm-lista" aria-labelledby="vn-fm-tit">
      <div className="vn-grupo-cab">
        <span id="vn-fm-tit">{plural(new Set(filas.map(({ l }) => `${l.fixture.id}-${l.face}`)).size, "mueble", "muebles")}</span>
        {hayPropio && <span className="vn-fm-ley">En negrita, lo propio de cada uno</span>}
        <span>{col}</span>
      </div>
      <ul className={largo ? "vn-desliza" : undefined} tabIndex={largo ? 0 : undefined}
        aria-label={largo ? `${filas.length} muebles; la lista se desplaza` : undefined}>
        {filas.map((f) => (
          <FilaDeMueble key={`${f.m.id}|${f.l.clave}`} f={f} estado={estado} abierta={abierta === f.l.clave}
            onAbrir={(on) => setAbierta(on ? f.l.clave : null)} valor={valorDe(f.l, f.m)} datos={datos} edita={edita}
            entero={entero} sePuedeQuitar={filas.length > 1 && !edita && !entero} />
        ))}
      </ul>
    </section>
  );
}

function FilaDeMueble({ f, estado, abierta, onAbrir, valor, datos, edita, entero = false, sePuedeQuitar }: {
  f: Fila; estado: EstadoDeLaVenta; abierta: boolean; onAbrir: (on: boolean) => void; valor: string;
  datos: DatosDeVenderNuevo; edita: boolean; entero?: boolean; sePuedeQuitar: boolean;
}) {
  const { l, m } = f;
  const k = datos.contrato;
  const cara = caraDe(l);
  const propio = estado.propios[cara] ?? {};
  const g = m.grupo;
  const fechasPropias = !!propio.desde || !!propio.hasta;
  const otroProv = propio.proveedor !== undefined && norm(propio.proveedor) !== norm(estado.comun.proveedor);
  const otraMarca = propio.marca !== undefined && norm(propio.marca) !== norm(estado.comun.marca);
  const ch = choqueDe(l);
  const [b, setB] = useState({ desde: g.desde, hasta: g.hasta, proveedor: g.proveedor, marca: g.marca });
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (abierta) setB({ desde: g.desde, hasta: g.hasta, proveedor: g.proveedor, marca: g.marca }); }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps
  const aplicar = () => {
    const c = estado.comun;
    const p = {
      ...(b.desde && b.desde !== c.desde ? { desde: b.desde } : {}),
      ...(b.hasta && b.hasta !== c.hasta ? { hasta: b.hasta } : {}),
      ...(norm(b.proveedor) !== norm(c.proveedor) ? { proveedor: b.proveedor } : {}),
      ...(norm(b.marca) !== norm(c.marca) ? { marca: b.marca } : {}),
    };
    // Lo propio es de la cara: todas sus líneas (sus partes) van juntas.
    estado.setPropio(cara, Object.keys(p).length ? p : null);
    onAbrir(false);
  };
  const neg = (x: React.ReactNode, on: boolean, que: string) => (on ? <><b>{x}</b><span className="sr-only"> ({que})</span></> : x);
  const idEd = `vn-ed-${cara}-${l.clave}`.replace(/[^\w-]/g, "_");
  return (
    <li className={`vn-fm${ch ? " con-choque" : ""}${abierta ? " abierta" : ""}`}
      onMouseEnter={() => k.onResaltar([`${l.fixture.id}-${l.face}`])} onMouseLeave={() => k.onResaltar(null)}>
      <div className="vn-fm-fila con-lapiz">
        <span className="vn-fm-cod" title={l.nombre}><span className="sr-only">{l.nombre}, </span>{l.visible}
          {l.tipo === "pc" && l.pb > 0 && <span className="vn-fm-parte">{pct(l.pb)}</span>}</span>
        <span className="vn-fm-fechas">{neg(`${dia(g.desde)} – ${dia(g.hasta)}`, fechasPropias, "fechas propias")}</span>
        <span className="vn-fm-prov">
          {g.proveedor.trim() ? neg(g.proveedor.trim(), otroProv, "otro proveedor") : <span className="vn-fm-falta">sin proveedor</span>}
          {otraMarca && g.marca.trim() ? <> · {neg(g.marca.trim(), true, "otra marca")}</> : null}
        </span>
        <span className="vn-fm-valor vn-num">{valor}</span>
        <button type="button" className="vn-btn vn-btn-chico vn-btn-fantasma vn-btn-solo" aria-label={`Cambiar ${l.visible}`}
          aria-expanded={abierta} aria-controls={abierta ? idEd : undefined} onClick={() => onAbrir(!abierta)}>
          <Pencil {...ICONO} />
        </button>
      </div>
      {ch && <p className="vn-fm-choque" id={`${idEd}-ch`}><CircleAlert size={14} aria-hidden />{ch}</p>}
      <NotaDeRepisas l={l} />
      {abierta && (
        <div className="vn-fm-editor" id={idEd} ref={ref} role="group" aria-label={`Datos propios de ${l.visible}`}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onAbrir(false); } }}>
          {!edita && (
            <div className="vn-rejilla-2">
              <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Desde</span>
                <CampoFecha etiqueta="Desde" valor={b.desde} onCambio={(d) => setB((x) => ({ ...x, desde: d }))}
                  disabled={entero && !!m.c.edita?.arranco}
                  describedBy={entero && m.c.edita?.arranco ? `${idEd}-arranco` : ch ? `${idEd}-ch` : undefined} />
                {entero && m.c.edita?.arranco && <span className="vn-chico" id={`${idEd}-arranco`}>Ya arrancó: el «Desde» no se mueve.</span>}</div>
              <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Hasta</span>
                <CampoFecha etiqueta="Hasta" valor={b.hasta} min={b.desde} onCambio={(h) => setB((x) => ({ ...x, hasta: h }))}
                  describedBy={ch ? `${idEd}-ch` : undefined} /></div>
              <div className="vn-campo"><span className="vn-rot">Proveedor de este mueble</span>
                <CampoProveedor valor={b.proveedor} onCambio={(v) => setB({ ...b, proveedor: v })} /></div>
              <label className="vn-campo"><span className="vn-rot">Marca (opcional)</span>
                <input className="vn-entrada" value={b.marca} autoComplete="off" onChange={(e) => setB({ ...b, marca: e.target.value })} /></label>
            </div>
          )}
          <div className="vn-fila-de-hoy">
            <p className="vn-chico vn-semi">Cómo se vende y su precio</p>
            <Fila l={l} c={m.c} sePuedeQuitar={sePuedeQuitar} onResaltar={k.onResaltar}
              onSumarEnTodas={entero ? undefined : k.onSumarEnTodas} abierta onAbrir={() => {}} ocupacionDe={m.c.ocupacionDe}
              onVenderAsi={entero ? undefined : k.onVenderAsi} />
          </div>
          <div className="vn-fila-acc">
            {!edita && <button type="button" className="vn-btn vn-btn-chico vn-btn-pri" onClick={aplicar}>Listo</button>}
            {edita && <button type="button" className="vn-btn vn-btn-chico vn-btn-pri" onClick={() => onAbrir(false)}>Listo</button>}
            {!edita && (
              <button type="button" className="vn-btn vn-btn-chico" onClick={() => { estado.setPropio(cara, null); onAbrir(false); }}>Igual que los demás</button>
            )}
            <span className="vn-chico vn-solo-ancho">Esc cierra sin perder lo escrito.</span>
          </div>
        </div>
      )}
    </li>
  );
}

/** Los espacios internos que el plano da por vendidos aparte (marcados en el
 *  3D, sin contrato en la base): «3 internos vendidos». No frena la venta. */
function NotaDeRepisas({ l }: { l: LineaDelContrato }) {
  if (l.tipo === "pc" || choqueDe(l)) return null;
  const partes = l.partes.map((p) => parteDeSufijo(p)).filter((p): p is NonNullable<typeof p> => !!p);
  const n = partes.length > 0
    ? partes.reduce((t, p) => t + internosVendidosEnLaParte(l.fixture, l.face, p), 0)
    : (l.fixture.slots ?? []).filter((s) => s.status === "occupied" || s.status === "reserved").length;
  if (n <= 0) return null;
  return (
    <p className="vn-fm-nota vn-chico" data-repisas-vendidas={n}>
      <Info size={14} aria-hidden />
      {n === 1 ? "1 interno vendido" : `${n} internos vendidos`} aparte en el plano (3D), sin contrato: revisa si siguen vigentes antes de cerrar.
    </p>
  );
}

/** «A quien monta le llega…». La sede de ejemplo no avisa a nadie. */
function QuienMonta({ sede, varios, desde }: { sede: string; varios: boolean; desde: string }) {
  const ejemplo = useEsSedeDeEjemplo(sede);
  if (ejemplo) return <li>Es la sede de práctica: no se avisa a nadie.</li>;
  return <li>A quien monta le llega {varios ? "un armado por mueble, cada uno en su fecha" : `el armado para el ${dia(desde)}`}, cuando tenga su plano.</li>;
}

/** Editando el contrato ENTERO (MAPA §2.2, `venta/4?editar=ID`): lo que cambia
 *  de cada mueble (antes → ahora) y a quién se le envía de nuevo. */
function EdicionEntera({ motores, cambian, proveedor, sede, quienMonta }: {
  motores: Motor[]; cambian: Motor[]; proveedor: string; sede: string; quienMonta: string[] | null;
}) {
  const ejemplo = useEsSedeDeEjemplo(sede);
  const filas = cambian.flatMap((m) => (m.c.edicion?.cambios ?? []).map((x) => ({ cod: m.c.lineas[0]?.visible ?? "", ...x, id: m.id })));
  const ahora = (cambian[0] ?? motores[0])?.c.proveedor.trim() || proveedor;
  const soloForma = cambian.length > 0 && cambian.every((m) => m.c.soloForma);
  const correo = (cambian[0] ?? motores[0])?.c.correoDestino;
  return (
    <div className="vn-pila" data-edicion-entera>
      <p className="vn-frase">{filas.length ? <>Cambia el contrato con <b>{ahora}</b>:</> : "Todavía no cambiaste nada."}</p>
      {filas.length > 0 && (
        <ul className="vn-puntos vn-chico" data-que-cambia>
          {filas.map((x) => (
            <li key={`${x.id}|${x.campo}`}><b className="vn-semi">{x.cod}</b>: {x.campo.toLowerCase()} <s>{x.antes}</s> → <b>{x.ahora}</b></li>
          ))}
        </ul>
      )}
      {soloForma ? (
        <p className="vn-chico" data-aviso-correos data-sin-reenvio><Mail size={14} aria-hidden /> <b>Solo cambia cómo se lee el precio:</b> no se envía de nuevo a los correos.</p>
      ) : (
        <div data-aviso-correos>
          <h2 className="vn-chico vn-semi">Se envía de nuevo a</h2>
          <ul className="vn-puntos vn-chico">
            <li><b>Comercial</b>: gerente y administrador de {sede}.</li>
            <li><b>El proveedor</b>: {correo || "sin correo: avísale tú"}, solo su contrato, con el asunto «Tu contrato cambió».</li>
            <li><b>Montaje</b>: {quienMonta?.length ? conY(quienMonta) : quienMonta ? `nadie recibe los avisos de montaje de ${sede}` : `quien recibe los avisos de montaje de ${sede}`}, sin precios{cambian.some((m) => m.c.edita?.montajePendiente) ? " (lo que todavía no tiene su dibujo, cuando lo tenga)" : ""}.</li>
          </ul>
          {ejemplo && <p className="vn-chico">En la sede de ejemplo no sale ningún correo: es para practicar.</p>}
          <p className="vn-chico" data-no-se-deshace>Avisa por correo: no se deshace.</p>
        </div>
      )}
    </div>
  );
}

/** Editando: qué contrato es, qué cambia y a quién se le envía de nuevo. */
function Edicion({ m }: { m: Motor }) {
  const c = m.c;
  const edita = c.edita!;
  return (
    <div className="vn-pila">
      <p className="vn-frase">Guardas los cambios del contrato de <b>{nombreDelContrato(edita.antes)}</b> con <b>{edita.antes.proveedor}</b>.</p>
      {c.edicion && (c.edicion.cambios.length > 0 || c.edicion.reemplazo) ? (
        <div data-que-cambia>
          <h2 className="vn-chico vn-semi">Qué cambia: {resumenDeCambios(c.edicion.cambios)}{c.edicion.reemplazo ? " · se reemplaza el contrato" : ""}</h2>
          <ul className="vn-puntos vn-chico">
            {c.edicion.cambios.map((x) => (
              <li key={x.campo}>{x.campo}: <s>{x.antes}</s> → <b>{x.ahora}</b></li>
            ))}
          </ul>
          {c.edicion.reemplazo && <p className="vn-chico" data-reemplazo>{notaDelReemplazo(edita, c.nuevos)}</p>}
        </div>
      ) : <p className="vn-chico">Todavía no cambiaste nada.</p>}
      {c.soloForma ? (
        <p className="vn-chico" data-aviso-correos data-sin-reenvio><Mail size={14} aria-hidden /> <b>Sólo cambia cómo se lee el precio:</b> no se envía de nuevo a los correos.</p>
      ) : (
        <p className="vn-chico" data-aviso-correos><Mail size={14} aria-hidden /> <b>Al guardar, se envía de nuevo a los correos:</b> comercial · el proveedor ({c.correoDestino}) · montaje
          {c.edicion?.reemplazo || edita.montajePendiente ? " (cuando la cara tenga su plano)" : ""}.</p>
      )}
      {c.error && <p className="vn-txt-error vn-chico" role="alert"><AlertTriangle size={14} aria-hidden /> {c.error}</p>}
    </div>
  );
}

/** Lo que pasó al tocar «Firmar» o «Apartar»: revisando, el error, o la
 *  venta partida (lo que quedó firmado y lo que no). */
function AvisoDelCierre({ cierre, motores }: { cierre: CierreDeLaVenta | null; motores: Motor[] }) {
  const errorDelMotor = motores.map((m) => m.c.error).find(Boolean) ?? "";
  if (!cierre) return errorDelMotor ? <div className="vn-alerta vn-alerta-error" role="alert"><AlertTriangle {...ICONO} /><div className="crece">{errorDelMotor}</div></div> : null;
  if (cierre.estado === "revisando" || cierre.estado === "firmando") {
    return <p className="vn-chico" role="status"><Loader2 size={14} className="vn-gira" aria-hidden /> {cierre.estado === "revisando" ? "Revisando la venta con el servidor…" : "Firmando…"}</p>;
  }
  return <div className="vn-alerta vn-alerta-error" role="alert" data-no-se-firmo-nada><AlertTriangle {...ICONO} /><div className="crece">{cierre.texto}</div></div>;
}

/** «Ver su tarjeta»: la ficha del primer espacio firmado, en Indicadores. */
function VerSuTarjeta({ firmado, datos }: { firmado: ResumenContrato; datos: DatosDeVenderNuevo }) {
  const t = firmado.porTerminar?.[0];
  const f = t ? datos.fixtures.find((x) => x.id === t.fixtureId) : null;
  if (!t || !f) return null;
  return <button type="button" className="vn-btn" onClick={() => datos.contrato.onVerFicha(t.fixtureId, t.cara)} data-ver-la-ficha>Ver su tarjeta</button>;
}

/** «Venta lista»: lo firmado y «Qué sigue». */
function VentaLista({ firmados, datos }: { firmados: ResumenContrato[]; datos: DatosDeVenderNuevo }) {
  const [resultados, setResultados] = useState<Record<string, ResultadoDeTerminar>>({});
  const reserva = firmados.length > 0 && firmados.every((f) => f.tipo === "reserva");
  const editado = firmados.find((f) => f.editado)?.editado;
  const nombres = firmados.flatMap((f) => f.espacios);
  const provs = [...new Set(firmados.map((f) => f.proveedor))];
  const cobro = (f: ResumenContrato) => (f.cobro.modo === "ventas" ? `${pct(Math.round(f.cobro.porcentaje * 100))} de las ventas`
    : f.total > 0 ? `${plata(f.total)} en total` : "");
  const listaY = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
  if (!firmados.length) {
    return <div className="vn-vacio"><p><b>No hay una venta en curso.</b></p></div>;
  }
  return (
    <div className="vn-pila">
      <span className="vn-listo-ic" aria-hidden="true"><Check size={24} strokeWidth={2} /></span>
      <div>
        <h2 className="vn-h2" data-guardado={firmados[0].tipo}>
          {editado ? (editado.reemplazo ? "Listo: contrato reemplazado" : "Listo: cambios guardados")
            : `Listo: ${reserva ? "apartaste" : "vendiste"} ${listaY(nombres)}`}
        </h2>
        {firmados.map((f, i) => (
          <p className="vn-c2" key={i}>
            {f.proveedor}, del {dia(f.desde)} al {dia(f.hasta)}{cobro(f) ? `, ${cobro(f)}` : ""}
            {f.tipo === "reserva" && f.caduca ? `. Apartado hasta el ${dia(f.caduca)}; si no se firma, se libera solo el ${dia(sumarDias(f.caduca, 1))}` : ""}.
          </p>
        ))}
        {provs.length > 1 && <p className="vn-chico">Cada proveedor firmó su parte y recibe solo lo suyo.</p>}
      </div>
      <div className="vn-alerta vn-que-sigue" data-que-sigue>
        <Camera {...ICONO} />
        <div className="crece vn-pila">
          <b>Qué sigue</b>
          {firmados.map((f, i) => {
            const porTerminar = f.tipo !== "reserva" && !f.editado ? f.porTerminar ?? [] : [];
            const alGuardar = f.editado ? null : montajeAlGuardar(f.avisos);
            const nota = porTerminar.length > 0 ? null : alGuardar ? alGuardar.nota : NOTA_DE_LA_PLANOMETRIA;
            return (
              <div key={i} className="vn-pila">
                {firmados.length > 1 && <span className="vn-chico vn-semi">{f.proveedor} · {f.espacios.join(", ")}</span>}
                {f.tipo === "reserva" ? (
                  <p className="vn-chico" data-reserva-sin-avisos>Todavía no es un contrato: no salió ningún correo. Los avisos salen cuando se confirma.</p>
                ) : f.editado?.sinReenvio ? (
                  <p className="vn-chico" data-sin-reenvio>Sólo cambió cómo se lee el precio: no se envió de nuevo a los correos.</p>
                ) : (
                  <>
                    {porTerminar.length > 0 ? (
                      <>
                        <span className="vn-chico">Sube la foto o el dibujo de cómo debe quedar armado, para que quien monta lo arme igual.</span>
                        <TerminarLaVenta porTerminar={porTerminar}
                          onResuelto={(espacio, r) => setResultados((x) => ({ ...x, [espacio]: r }))}
                          onDistribuir={(fixtureId, cara) => datos.contrato.onDistribuir(f, fixtureId, cara)} />
                      </>
                    ) : nota && (!f.editado || (!f.editado.reemplazo && !f.editado.conPlanometria)) ? (
                      <p className="vn-chico" data-planometria-en-supervisar>{nota}</p>
                    ) : null}
                    <div className="vn-chico vn-avisos"><Avisos avisos={f.avisos} /></div>
                    {!f.editado && (
                      <details className="vn-plegado vn-plegado-chico">
                        <summary><ChevronRight size={14} aria-hidden />Cómo sigue hasta quedar armado</summary>
                        <div className="vn-plegado-cuerpo"><QuePasaAhora datos={f} resultados={resultados} /></div>
                      </details>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
