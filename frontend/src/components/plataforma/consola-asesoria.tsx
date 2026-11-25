/* ============================================================================
   RECABRA · Plataforma — la asesoría en la consola (2026-11-25)

   Pedido del dueño: «falta mucho en los apartados de asesoría». A la sesión
   de un cliente sólo se llegaba por un enlace de texto en su ficha, y la cola
   de llamadas vivía dentro del Informe de cartera. Ahora:

     · **Asesoría** (pestaña del menú): la cola de llamadas —mudada del
       Informe, no copiada, con su amarillo en la llamada #1— y la lista de
       clientes con su sesión y su informe a un paso.
     · **Para asesorarlo** (bloque de la ficha): dónde está el cliente, lo que
       falta para poder asesorarlo, su lugar en la cola, su última sesión y,
       si el operador lo pide, sus hallazgos y lo que se le propone.

   LA REGLA DE PRIVACIDAD, que es lo que no puede fallar:
     · La pestaña lee `/metricas` y `/adopcion` al entrar, como el Informe:
       las dos barren a todos y dejan su línea en el reporte de cada uno.
     · La ficha NO abre la base de nadie. Lo que el bloque dice sin pedir nada
       sale del registro (`/ficha`, `/clientes`) o de las cifras que la
       consola ya leyó. Las cifras se piden con «Leer sus cifras» (el botón de
       siempre) y los hallazgos con «Leer sus hallazgos», que pide
       `/clientes/{slug}/detalle` —el MISMO endpoint de la sesión— y deja la
       MISMA línea «detalle» en el reporte de transparencia de ese cliente.
       Ninguna lectura silenciosa.
     · Los hallazgos se cuentan con las funciones de la sesión
       (`sesion-datos.ts`): título del hallazgo y acción, nunca
       `recomendaciones[].explicacion`, y nunca la tarifa de referencia.
   ========================================================================== */

import { useMemo, useState } from "react";
import { describeError } from "../../api/client";
import {
  getDetalleCliente,
  getOperacionCliente,
  type OperacionCliente,
  type ClienteMetricas,
  type ClientePlataforma,
  type DetalleCliente,
  type FichaCliente,
} from "../../api/plataforma";
import type { FilaCola, OrdenCola } from "./cartera-datos";
import { urgentes } from "./cartera-datos";
import { ColaLlamadas } from "./cartera-cola";
import { useListaLarga } from "./lista-larga";
import { accionRec, dejaDeGanar, derivar, TITULO_HALLAZGO, type Contexto } from "./sesion-datos";
import { ESTADO_CUENTA_TXT, fechaCorta, mesLargo, num, pct, plata, plural, SIN_DATO } from "./formato";
import {
  BarraPartes,
  claveEstados,
  Enfasis,
  EstadoMarca,
  MarcaFila,
  MedidorChico,
  RielVencimientos,
  Unidades,
  unidadesPorTipo,
} from "./graficos";
import { DejaDeGanarFigura } from "./sesion-piezas";
import { OperacionResumen } from "./sesion-operacion";
import { hoyEnColombia } from "../../utils/canon";

// ═══ La pestaña «Asesoría» ═══════════════════════════════════════════════════

export function Asesoria({
  periodo,
  clientes,
  cola,
  cifrasError,
  adopcionError,
  orden,
  setOrden,
  abrirSesion,
  abrirInforme,
  onFicha,
}: {
  periodo: string;
  clientes: ClientePlataforma[] | null;
  /** `null` mientras las cifras no llegan. */
  cola: FilaCola[] | null;
  cifrasError: string | null;
  adopcionError: string | null;
  orden: OrdenCola;
  setOrden: (o: OrdenCola) => void;
  abrirSesion: (slug: string) => void;
  abrirInforme: (slug: string) => void;
  onFicha: (slug: string) => void;
}) {
  const filasUrgentes = cola ? urgentes(cola) : [];
  return (
    <div data-consola-asesoria>
      <div className="plat-tapa">
        <div className="rotulo">Asesoría</div>
        <h1>¿A quién llamo primero y qué le propongo?</h1>
        <div className="cred">
          <span>
            <b>Periodo</b> {mesLargo(periodo)}
          </span>
          <span>
            <b>Para cada cliente</b> su sesión de asesoría (lo que se le propone) y su informe (lo que se le entrega)
          </span>
        </div>
      </div>

      {cifrasError && (
        <div className="plat-aviso" role="alert">
          <span className="rotulo">No se pudieron leer las cifras</span>
          {cifrasError}
        </div>
      )}

      <section className="plat-cap" id="a-cola" data-asesoria="a-cola">
        <div className="plat-cap-cab">
          <span className="num">1</span>
          <h2>La cola de llamadas</h2>
          <span className="der">la adopción es una columna, no un panel</span>
        </div>
        {cola ? (
          <>
            <p className="plat-frase">
              De {plural(cola.length, "cliente", "clientes")},{" "}
              <em>
                {filasUrgentes.length}{" "}
                {filasUrgentes.length === 1 ? "necesita una llamada" : "necesitan una llamada"} esta semana
              </em>
              {filasUrgentes.length > 0 ? `: ${resumenUrgentes(filasUrgentes)}.` : "."}
            </p>
            <div className="plat-fuente">metricas.clientes[] · adopcion.clientes[] · orden calculado en el frontend</div>
            {/* La cola de un vistazo: cuántos hay de cada señal; las que
                piden llamada esta semana en la tinta de dato, el resto en gris. */}
            <div data-asesoria="senales" style={{ margin: "var(--s3) 0" }}>
              <BarraPartes
                partes={senalesDeLaCola(cola)}
                cifra={`${plural(filasUrgentes.length, "llamada", "llamadas")} esta semana de ${plural(cola.length, "cliente", "clientes")}`}
                ancho={940}
                titulo={`La cola por señal: ${senalesDeLaCola(cola).map((p) => `${p.v} ${p.t}`).join(", ")}`}
                vacio="No hay clientes en la cola."
              />
            </div>
            <ColaLlamadas
              filas={cola}
              orden={orden}
              onOrden={setOrden}
              onAbrirSesion={abrirSesion}
              onRevisarConexion={onFicha}
            />
            <p className="plat-nota">
              El orden por defecto es riesgo, no dinero: el número más grande de la tabla casi nunca es el que se va
              esta semana. El orden por dinero está a un clic y la regla se lee arriba de la lista.
              {adopcionError
                ? ` La adopción no se pudo leer (${adopcionError}), así que las señales de cuenta fantasma, dormida y sin cuentas no entran en este orden.`
                : ""}
            </p>
          </>
        ) : (
          !cifrasError && <p className="plat-nota">Leyendo las cifras de la cartera…</p>
        )}
      </section>

      <section className="plat-cap" id="a-sesiones" data-asesoria="a-sesiones">
        <div className="plat-cap-cab">
          <span className="num">2</span>
          <h2>La sesión de cada cliente</h2>
          <span className="der">{clientes ? plural(clientes.filter((c) => c.activo).length, "cliente activo", "clientes activos") : SIN_DATO}</span>
        </div>
        <ListaDeSesiones
          clientes={clientes}
          cola={cola}
          abrirSesion={abrirSesion}
          abrirInforme={abrirInforme}
          onFicha={onFicha}
        />
        <p className="plat-nota">
          Abrir la sesión o el informe lee la base de ese cliente y deja la línea «detalle» en el registro de
          RECABRA (sólo lo ve RECABRA). Un cliente archivado no sale aquí: no entra en el análisis. Para lo de su cuenta (plan, cobros,
          acceso), su nombre abre la ficha.
        </p>
      </section>
    </div>
  );
}

function ListaDeSesiones({
  clientes,
  cola,
  abrirSesion,
  abrirInforme,
  onFicha,
}: {
  clientes: ClientePlataforma[] | null;
  cola: FilaCola[] | null;
  abrirSesion: (slug: string) => void;
  abrirInforme: (slug: string) => void;
  onFicha: (slug: string) => void;
}) {
  /* El orden es el de la cola cuando ya se leyó (lo urgente arriba); sin
     ella, por nombre. Lo mínimo para decidir sale de lo que la consola ya
     tiene: el registro (cuenta, último ingreso) y, si se leyeron, las cifras. */
  const filas = useMemo(() => {
    const puesto = new Map((cola ?? []).map((f, i) => [f.slug, i]));
    const deCola = new Map((cola ?? []).map((f) => [f.slug, f]));
    return (clientes ?? [])
      .filter((c) => c.activo)
      .map((c) => ({ c, f: deCola.get(c.slug) ?? null, i: puesto.get(c.slug) ?? null }))
      .sort((a, b) =>
        a.i !== null && b.i !== null ? a.i - b.i : a.i !== null ? -1 : b.i !== null ? 1 : a.c.nombre.localeCompare(b.c.nombre, "es")
      );
  }, [clientes, cola]);
  const lista = useListaLarga(filas, textoDeLaFila, { rotulo: "Buscar un cliente" });
  /* La barrita del ingreso: la escala es el ingreso más alto de la lista. */
  const maxIngreso = Math.max(0, ...filas.map(({ f }) => f?.cliente.metricas?.ingreso_contratado_mes ?? 0));
  if (!clientes) return <p className="plat-nota">Cargando la lista de clientes…</p>;
  if (filas.length === 0) return <p className="plat-nota">No hay clientes activos en el registro.</p>;
  return (
    <>
      {lista.buscador}
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>En la cola</th>
              <th>Cuenta · último ingreso</th>
              <th className="num">Ocupación</th>
              <th className="num">Ingreso del mes</th>
              <th>Abrir</th>
            </tr>
          </thead>
          <tbody>
            {lista.visibles.map(({ c, f, i }) => {
              const m = f?.cliente.metricas ?? null;
              return (
                <tr key={c.slug} data-sesion-de={c.slug}>
                  <td>
                    <button type="button" className="plat-enlace" onClick={() => onFicha(c.slug)} data-abrir-ficha={c.slug}>
                      {c.nombre}
                    </button>
                  </td>
                  <td>{f && i !== null ? <>{i + 1} · <span className={`plat-chip plat-chip--${f.enfasis}`}>{f.palabra}</span></> : SIN_DATO}</td>
                  <td>
                    {ESTADO_CUENTA_TXT[c.estado] ?? c.estado} ·{" "}
                    {c.ultimo_ingreso ? fechaCorta(c.ultimo_ingreso) : "nadie entró todavía"}
                  </td>
                  <td className="num">
                    <MarcaFila valor={m ? m.ocupacion_pct : null} max={100} texto={m ? pct(m.ocupacion_pct) : SIN_DATO} />
                  </td>
                  <td className="num">
                    <MarcaFila
                      valor={m ? m.ingreso_contratado_mes : null}
                      max={maxIngreso}
                      texto={m ? plata(m.ingreso_contratado_mes) : SIN_DATO}
                    />
                  </td>
                  <td>
                    <span style={{ display: "inline-flex", gap: "var(--s2)", flexWrap: "wrap" }}>
                      <button type="button" className="plat-btn mini" onClick={() => abrirSesion(c.slug)} title={`Abrir la sesión de asesoría de ${c.nombre}`}>
                        Sesión
                      </button>
                      <button type="button" className="plat-btn mini" onClick={() => abrirInforme(c.slug)} title={`Ver el informe para ${c.nombre}`}>
                        Informe
                      </button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lista.pie}
    </>
  );
}

const textoDeLaFila = (x: { c: ClientePlataforma }): string => `${x.c.nombre} ${x.c.slug}`;

/** Las partes de la barra de la cola: una por señal, en el orden de la
 *  cola; las que piden llamada esta semana en la tinta de dato. */
function senalesDeLaCola(cola: FilaCola[]) {
  const urg = new Set(urgentes(cola).map((f) => f.slug));
  const m = new Map<string, { t: string; v: number; tono: "dato" | "resto" }>();
  cola.forEach((f) => {
    const g = m.get(f.palabra) ?? { t: f.palabra, v: 0, tono: urg.has(f.slug) ? ("dato" as const) : ("resto" as const) };
    g.v += 1;
    m.set(f.palabra, g);
  });
  return [...m.values()];
}

/** La enumeración de la frase de la cola: una razón por señal, sin repetir. */
function resumenUrgentes(filas: FilaCola[]): string {
  const porSenal = new Map<string, number>();
  filas.forEach((f) => porSenal.set(f.palabra, (porSenal.get(f.palabra) ?? 0) + 1));
  return [...porSenal].map(([palabra, n]) => `${n} ${(FRASE_SENAL[palabra] ?? [palabra, palabra])[n === 1 ? 0 : 1]}`).join(", ");
}

const FRASE_SENAL: Record<string, [string, string]> = {
  "sin dato": ["no se deja leer", "no se dejan leer"],
  fantasma: ["tiene contratos y nadie entra", "tienen contratos y nadie entra"],
  dormida: ["tiene cuentas y no entra hace más de un mes", "tienen cuentas y no entran hace más de un mes"],
  "sin cuentas": ["paga y no tiene ni una cuenta de usuario", "pagan y no tienen ni una cuenta de usuario"],
  "cobra por debajo": ["cobra por debajo de su propia tarifa", "cobran por debajo de su propia tarifa"],
};

// ═══ El bloque «Para asesorarlo» de la ficha ═════════════════════════════════

export function ParaAsesorarlo({
  ficha,
  periodo,
  metricasDelCliente,
  enLaCola,
  totalCola,
  cifrasPedidas,
  onPedirCifras,
  abrirSesion,
  abrirInforme,
}: {
  ficha: FichaCliente;
  periodo: string;
  metricasDelCliente: ClienteMetricas | null;
  /** Su fila y su puesto (desde 1) en la cola de llamadas, si las cifras ya se leyeron. */
  enLaCola: { fila: FilaCola; puesto: number } | null;
  totalCola: number;
  cifrasPedidas: boolean;
  onPedirCifras: () => void;
  abrirSesion: (slug: string) => void;
  abrirInforme: (slug: string) => void;
}) {
  const c = ficha.cliente;
  const m = metricasDelCliente?.metricas ?? null;
  const personas = ficha.personas.duenos + ficha.personas.administradores + ficha.personas.trabajadores;

  /* Lo que se le pide a la base del cliente: sólo con el botón. */
  const [detalle, setDetalle] = useState<DetalleCliente | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);
  /* Cómo opera su tienda (2026-11-25): otra lectura de su base, con el mismo
     botón y su propia línea «operacion» en el registro de RECABRA. Si no se
     deja leer, los hallazgos se muestran igual. */
  const [operacion, setOperacion] = useState<OperacionCliente | null>(null);
  const leerHallazgos = () => {
    setLeyendo(true);
    setErrorDetalle(null);
    getOperacionCliente(c.slug, periodo)
      .then(setOperacion)
      .catch(() => setOperacion(null));
    getDetalleCliente(c.slug, periodo)
      .then(setDetalle)
      .catch((err) => setErrorDetalle(describeError(err, "No se pudieron leer sus hallazgos.")))
      .finally(() => setLeyendo(false));
  };

  /* Lo que le falta para poder asesorarlo: del registro y de las cifras ya
     leídas, sin abrir su base. */
  const falta: string[] = [];
  if (!c.activo) falta.push("la cuenta está archivada: no entra en el análisis");
  if (c.estado === "suspendido") falta.push("la cuenta está suspendida");
  if (!ficha.base_responde) falta.push("su base no responde ahora");
  if (ficha.plan.plan === "gratis") falta.push("está en plan gratis: no puede hacer contratos");
  if (personas === 0) falta.push("no tiene ni una persona con acceso");
  else if (!c.ultimo_ingreso) falta.push("nadie de su equipo entró todavía");
  else if ((c.dias_sin_ingreso ?? 0) > 30) falta.push(`nadie de su equipo entra hace ${plural(c.dias_sin_ingreso ?? 0, "día", "días")}`);
  if (m) {
    if (m.sedes_con_plano === 0) falta.push("no tiene un plano cargado: sin espacios no hay ocupación ni oportunidades");
    if (!m.tarifa_configurada) falta.push("no tiene tarifa de referencia: no se puede decir si cobra bien");
    else if (m.contratos_sin_tarifa > 0)
      falta.push(`${plural(m.contratos_sin_tarifa, "contrato queda", "contratos quedan")} sin tarifa aplicable`);
  }

  const ultimaSesion = ficha.historia.lineas.find((l) => l.accion === "detalle") ?? null;

  return (
    <section className="plat-cap" id="f-asesoria" data-para-asesorarlo>
      <div className="plat-cap-cab">
        <h2>Para asesorarlo</h2>
        <span className="der">{mesLargo(periodo)}</span>
      </div>
      <ul className="plat-lista-hoy">
        <li data-asesorarlo="donde">
          <b>Dónde está.</b>{" "}
          {m ? (
            <>
              {plural(m.sedes_con_plano, "sede", "sedes")} con plano, {num(m.espacios_comercializables)} espacios al{" "}
              {pct(m.ocupacion_pct)} de ocupación; factura {plata(m.ingreso_contratado_mes)} al mes
              {m.spread_pct === null
                ? ""
                : m.spread_pct === 0
                  ? " y cobra lo mismo que su propia tarifa"
                  : ` y cobra ${pct(Math.abs(m.spread_pct))} ${m.spread_pct < 0 ? "menos" : "más"} que su propia tarifa`}
              .
              {/* La ocupación como medidor, antes de leer sus espacios (con
                  los hallazgos leídos, abajo, va una marca por espacio). */}
              {!detalle ? (
                <div style={{ marginTop: "var(--s2)" }} data-asesorarlo="medidor">
                  <MedidorChico
                    valor={m.ocupacion_pct}
                    total={100}
                    cifra={m.ocupacion_pct === null ? SIN_DATO : `${pct(m.ocupacion_pct)} ocupado`}
                    sub={`de ${plural(m.espacios_comercializables, "espacio comercializable", "espacios comercializables")}`}
                    ancho={340}
                  />
                </div>
              ) : null}
            </>
          ) : metricasDelCliente?.error ? (
            "su base no se dejó leer en las cifras de este periodo."
          ) : cifrasPedidas ? (
            "leyendo las cifras de los supermercados…"
          ) : (
            <>
              sus sedes, ocupación e ingreso salen de las cifras de todos los supermercados (dejan una línea en el registro
              de RECABRA de cada uno).{" "}
              <button type="button" className="plat-btn mini" onClick={onPedirCifras}>
                Leer sus cifras
              </button>
            </>
          )}
        </li>
        {enLaCola && (
          <li data-asesorarlo="cola">
            <b>En la cola de llamadas.</b> Puesto {enLaCola.puesto} de {totalCola},{" "}
            <span className={`plat-chip plat-chip--${enLaCola.fila.enfasis}`}>{enLaCola.fila.palabra}</span>:{" "}
            {enLaCola.fila.razon}
            {enLaCola.fila.plata.valor !== null ? ` (${enLaCola.fila.plata.texto}, ${enLaCola.fila.plata.sub})` : ""}
          </li>
        )}
        <li data-asesorarlo="falta">
          <b>Lo que falta para poder asesorarlo.</b>{" "}
          {falta.length === 0 ? (
            <EstadoMarca tono="bien" palabra="Nada">
              {m
                ? "tiene plano, tarifa, contratos que leer y un equipo que entra."
                : "por su cuenta; lo del negocio (plano, tarifa) se ve con sus cifras."}
            </EstadoMarca>
          ) : (
            <EstadoMarca tono="atencion" palabra={plural(falta.length, "cosa", "cosas")}>
              {falta.join("; ") + "."}
            </EstadoMarca>
          )}
        </li>
        <li data-asesorarlo="ultima">
          <b>La última sesión.</b>{" "}
          {ultimaSesion
            ? `Se abrió el ${fechaCorta(ultimaSesion.fecha)} (${ultimaSesion.operador}), para ${ultimaSesion.periodo.split(":")[1] ?? ultimaSesion.periodo}.`
            : `No se le abrió una sesión de asesoría en los últimos ${ficha.historia.dias} días.`}
        </li>
      </ul>

      <div className="plat-bloque" data-asesorarlo="hallazgos">
        {detalle ? (
          <>
            <Hallazgos detalle={detalle} />
            {operacion ? <OperacionResumen op={operacion} /> : null}
          </>
        ) : (
          <p className="plat-nota" style={{ margin: 0 }}>
            Lo que vence, los hallazgos, lo que se le propone y cómo opera su tienda (montajes, equipo, planogramas,
            renovaciones) salen de su base: leerlos deja las líneas «detalle» y «operacion» en el registro de RECABRA, las
            mismas que deja la sesión.{" "}
            <button type="button" className="plat-btn mini" onClick={leerHallazgos} disabled={leyendo}>
              {leyendo ? "Leyendo…" : "Leer sus hallazgos"}
            </button>
          </p>
        )}
        {errorDetalle && (
          <div className="plat-aviso" role="alert">
            <span className="rotulo">No se pudieron leer sus hallazgos</span>
            {errorDetalle}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: "var(--s3)", flexWrap: "wrap", marginTop: "var(--s3)" }}>
        <button type="button" className="plat-btn" onClick={() => abrirSesion(c.slug)} data-abrir-sesion={c.slug}>
          Abrir la sesión de asesoría
        </button>
        <button type="button" className="plat-btn" onClick={() => abrirInforme(c.slug)} data-abrir-informe={c.slug}>
          Ver el informe para el cliente
        </button>
      </div>
      <p className="plat-nota">
        La sesión y el informe leen su base y dejan la línea «detalle» en el registro de RECABRA, como hoy.
      </p>
    </section>
  );
}

/** Lo principal de la sesión, en dibujos (2026-11-25): lo que deja de ganar
 *  al mes con su desglose, la ocupación (una marca por espacio), lo que
 *  vence (el riel de 60 días desde hoy), de quién depende (en contratos y en
 *  dinero) y las tres primeras recomendaciones como hallazgo y propuesta. Con
 *  las MISMAS funciones y los mismos dibujos de la sesión, así que no pueden
 *  contar dos cosas distintas. Todo sale del detalle ya leído. */
function Hallazgos({ detalle }: { detalle: DetalleCliente }) {
  const der = derivar(detalle);
  const ctx: Contexto = { detalle, der };
  const primeras = [...der.recomendaciones.alta, ...der.recomendaciones.media, ...der.recomendaciones.baja].slice(0, 3);
  const vence = der.porVencer;
  // Lo ya renovado no está en riesgo (2026-11-25).
  const renovados = vence.filter((x) => x.renovado).length;
  const enRiesgo = vence.filter((x) => !x.renovado).reduce((s, x) => s + (x.espacio.contrato?.canon_mensual ?? 0), 0);
  const top = der.proveedorTop;
  const pesoTop = top && der.ingresoMes > 0 ? (top.canon_total / der.ingresoMes) * 100 : null;
  return (
    <div data-hallazgos>
      <DejaDeGanarFigura calculo={dejaDeGanar(detalle, der)} ancho={860} />

      <p className="plat-frase" style={{ marginTop: "var(--s4)" }} data-hallazgo-bloque="ocupacion">
        Ocupación: {num(der.ocupados + der.seLiberan)} de {plural(der.espacios.length, "espacio", "espacios")} con
        contrato ({der.ocupacionContratadaPct === null ? SIN_DATO : pct(der.ocupacionContratadaPct)}, la misma cuenta de
        «Dónde está» y de la cola)
        {der.reservados > 0 ? `, más ${plural(der.reservados, "reservado que no está", "reservados que no están")} en oferta` : ""};{" "}
        {num(der.enOferta)} en oferta.
      </p>
      <Unidades
        grupos={unidadesPorTipo(der.espacios, detalle.resumen_por_tipo)}
        clave={claveEstados(der.espacios)}
        titulo={`Una marca por espacio, por tipo: ${num(der.espacios.length)} espacios, ${num(der.libres)} libres`}
        tabla
      />

      <p className="plat-frase" style={{ marginTop: "var(--s4)" }} data-hallazgo-bloque="vence">
        Lo que vence:{" "}
        {vence.length === 0
          ? "ningún contrato sobre el plano vence en los próximos 60 días."
          : `${plural(vence.length, "contrato vence", "contratos vencen")} en los próximos 60 días${renovados > 0 ? ` (${renovados} ya con el siguiente firmado)` : ""}; en riesgo, ${plata(enRiesgo)} al mes; el primero, ${vence[0].espacio.codigo}, el ${fechaCorta(vence[0].espacio.contrato?.fin)}.`}
      </p>
      {vence.length > 0 ? (
        <RielVencimientos
          espacios={vence.map((x) => x.espacio)}
          hasta={detalle.hasta}
          hoy={hoyEnColombia()}
          etiquetaOrigen="hoy"
          tabla
        />
      ) : null}

      <p className="plat-frase" style={{ marginTop: "var(--s4)" }} data-hallazgo-bloque="proveedores">
        De quién depende:{" "}
        {top
          ? `${top.nombre}, con ${pct(top.participacion_pct)} de los contratos${pesoTop !== null ? ` y ${pct(pesoTop)} del dinero` : ""}.`
          : "no tiene proveedores con contratos este periodo."}
      </p>
      {top ? <Enfasis proveedores={detalle.proveedores} lecturaDinero tabla /> : null}

      <ul className="plat-lista-hoy" style={{ margin: "var(--s4) 0 0" }}>
        {primeras.length === 0 ? (
          <li>Sin hallazgos este periodo.</li>
        ) : (
          primeras.map((r) => (
            <li key={r.id} data-hallazgo={r.tipo}>
              <b>{TITULO_HALLAZGO[r.tipo]}.</b> Se le propone: {accionRec(r, ctx)}
              {r.valor_estimado_mensual > 0 ? ` (≈ ${plata(r.valor_estimado_mensual)} al mes)` : ""}.
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
