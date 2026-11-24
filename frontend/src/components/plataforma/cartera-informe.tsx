/* ============================================================================
   RECABRA · Plataforma — el informe de cartera (la pestaña «Informe»)

   Es el documento de siempre («¿Cómo va el negocio y a quién llamo
   primero?»), mudado de `pages/Plataforma.tsx` sin cambiarle una frase: el
   titular con la corrección de composición, la tendencia anotada, la cola de
   llamadas, quién cobra por debajo, la adopción y de dónde sale.

   Lo que ya no está acá (2026-11-24, la consola por tareas): el capítulo «Lo
   operativo». Sus cajones —estados de cuenta, cobros, planes, supresiones,
   capacidad, derechos de una persona— tienen ahora su pestaña, en el orden del
   trabajo (Hoy · Clientes · Cobros y planes · Datos personales · Sistema), y
   «Revisar la conexión» de la cola abre la ficha del cliente.

   La página arma los datos (`/metricas`, `/tendencia`, `/adopcion`) y este
   componente los cuenta. El periodo viaja con el clic a la sesión.
   ========================================================================== */

import type React from "react";
import {
  CONSOLIDADO_SLUG,
  type Adopcion,
  type MetricasPlataforma,
  type PuntoTendencia,
  type Tendencia,
} from "../../api/plataforma";
import {
  CLAVE_ADOPCION,
  DosLineasConteo,
  EjeSpread,
  LineaIngreso,
  Medidor,
  Unidades,
  unidadesAdopcion,
} from "./graficos";
import { mesCorto, mesLargo, num, pct, plata, plural, puntos, sig, SIN_DATO } from "./formato";
import {
  anotacionIngreso,
  anotacionesDenominador,
  armarCola,
  avisoDenominador,
  casiCero,
  fraseAdopcion,
  fraseSpread,
  movimiento,
  urgentes,
  type Composicion,
  type FilaCola,
  type OrdenCola,
} from "./cartera-datos";
import { ColaLlamadas } from "./cartera-cola";
import { diaEnColombia } from "../../utils/canon";

/** Los capítulos del informe: el índice de la izquierda los nombra debajo de
 *  «Informe de cartera». */
export const CAPITULOS_INFORME: Array<{ id: string; num: string; titulo: string }> = [
  { id: "c-titular", num: "1.1", titulo: "El titular" },
  { id: "c-tendencia", num: "1.2", titulo: "La tendencia de 12 meses" },
  { id: "c-cola", num: "1.3", titulo: "La cola de llamadas" },
  { id: "c-spread", num: "1.4", titulo: "Quién cobra por debajo" },
  { id: "c-adopcion", num: "1.5", titulo: "La adopción" },
  { id: "c-fuente", num: "1.6", titulo: "De dónde sale" },
];

const haceMin = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return SIN_DATO;
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 1) return "recién";
  if (min === 1) return "hace 1 min";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
};

// ─── Piezas del documento ──────────────────────────────────────────────────

function Capitulo({
  id,
  numero,
  titulo,
  der,
  children,
}: {
  id: string;
  numero: string;
  titulo: string;
  der?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="plat-cap" id={id}>
      <div className="plat-cap-cab">
        <span className="num">{numero}</span>
        <h2>{titulo}</h2>
        {der && <span className="der">{der}</span>}
      </div>
      {children}
    </section>
  );
}

/** La frase-conclusión y, debajo, la ruta del JSON de la que sale. Es el
 *  contrato de cada bloque: si el bloque dibujado no la deja leer en tres
 *  segundos, el bloque está mal. */
function Frase({ chica, ruta, children }: { chica?: boolean; ruta: string; children: React.ReactNode }) {
  return (
    <>
      <p className={"plat-frase" + (chica ? " chica" : "")}>{children}</p>
      <div className="plat-fuente">{ruta}</div>
    </>
  );
}

function Kpi({
  hero,
  et,
  v,
  c,
}: {
  hero?: boolean;
  et: string;
  v: string;
  c?: React.ReactNode[];
}) {
  return (
    <div className={"plat-kpi" + (hero ? " hero" : "")}>
      <div className="et">{et}</div>
      <div className="v">{v}</div>
      {c && c.length > 0 && (
        <div className="c">
          {c.map((linea, i) => (
            <div key={i}>{linea}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Aviso({ rotulo, children }: { rotulo?: string; children: React.ReactNode }) {
  return (
    <div className="plat-aviso">
      {rotulo && <span className="rotulo">{rotulo}</span>}
      {children}
    </div>
  );
}

// ─── 1.1 · La tabla de la corrección de composición ────────────────────────

function TablaComposicion({ comp, mes }: { comp: Composicion; mes: string }) {
  const cols = [
    { k: "pub", t: comp.mesAnterior ? `${mesCorto(comp.mesAnterior)} publicado` : "mes anterior", col: comp.publicado },
    {
      k: "cmp",
      t: comp.mesAnterior ? `${mesCorto(comp.mesAnterior)} comparable` : "comparable",
      col: comp.comparable,
      tachado: false,
    },
    { k: "act", t: mesCorto(mes), col: comp.actual },
  ];
  const filas: Array<{ q: string; f: (c: Composicion["actual"] | null) => string }> = [
    { q: "clientes en la cuenta", f: (c) => (c ? c.clientes : SIN_DATO) },
    { q: "espacios comercializables", f: (c) => (c ? num(c.espacios) : SIN_DATO) },
    { q: "ocupación", f: (c) => (c ? pct(c.ocupacion) : SIN_DATO) },
    { q: "ingreso contratado", f: (c) => (c ? plata(c.ingreso) : SIN_DATO) },
  ];
  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th />
            {cols.map((c) => (
              <th key={c.k} className="num">
                {c.t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.q}>
              <td>{f.q}</td>
              {cols.map((c) => (
                <td key={c.k} className="num">
                  {c.k === "pub" && !comp.mismaComposicion && comp.comparable ? (
                    <span className="tachado">{f.f(c.col)}</span>
                  ) : (
                    f.f(c.col)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── 1.5 · Cohortes: tabla, sin gráfico ────────────────────────────────────

function TablaCohortes({ adopcion }: { adopcion: Adopcion }) {
  if (adopcion.cohortes.length === 0) return <p className="plat-nota">Sin cohortes: ningún cliente tiene fecha de alta.</p>;
  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th>Cohorte (mes de alta)</th>
            <th className="num">Clientes</th>
            <th className="num">Con acceso en 30 días</th>
            <th className="num">Retención</th>
            <th>Clases</th>
          </tr>
        </thead>
        <tbody>
          {adopcion.cohortes.map((h) => {
            const ret = h.retencion_30d_pct === null ? null : Math.round((h.clientes * h.retencion_30d_pct) / 100);
            const clases = (["activa", "fantasma", "dormida", "sin_cuentas", "nueva"] as const)
              .filter((k) => h[k] > 0)
              .map((k) => `${h[k]} ${k.replace("_", " ")}`)
              .join(" · ");
            return (
              <tr key={h.cohorte ?? "sin-fecha"}>
                <td>{h.cohorte ?? "sin fecha de alta"}</td>
                <td className="num">{h.clientes}</td>
                <td className="num">{ret === null ? SIN_DATO : `${ret} de ${h.clientes}`}</td>
                <td className="num">
                  {h.retencion_30d_pct === null ? SIN_DATO : `${pct(h.retencion_30d_pct, 0)} (n = ${h.clientes})`}
                </td>
                <td>{clases || SIN_DATO}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── El informe ────────────────────────────────────────────────────────────

export function InformeDeCartera({
  periodo,
  selectorDePeriodo,
  esMesEnCurso,
  metricas,
  metricasError,
  cargando,
  tendencia,
  tendenciaError,
  adopcion,
  adopcionError,
  composicion,
  cola,
  orden,
  setOrden,
  abrirSesion,
  revisarConexion,
}: {
  periodo: string;
  /** El `<select>` del periodo: lo arma la página, que es quien lo guarda. */
  selectorDePeriodo: React.ReactNode;
  esMesEnCurso: boolean;
  metricas: MetricasPlataforma | null;
  metricasError: string | null;
  cargando: boolean;
  tendencia: Tendencia | null;
  tendenciaError: string | null;
  adopcion: Adopcion | null;
  adopcionError: string | null;
  composicion: Composicion | null;
  cola: FilaCola[];
  orden: OrdenCola;
  setOrden: (o: OrdenCola) => void;
  abrirSesion: (slug: string) => void;
  revisarConexion: (slug: string) => void;
}) {
  const cons = metricas?.consolidado ?? null;
  const filasUrgentes = urgentes(cola);
  return (
    <>
            <div className="plat-tapa">
              <div className="rotulo">Informe de cartera</div>
              <h1>¿Cómo va el negocio y a quién llamo primero?</h1>
              <div className="plat-ctrl" style={{ margin: "var(--s2) 0" }}>{selectorDePeriodo}</div>
              <div className="cred">
                <span>
                  <b>Periodo</b>{" "}
                  <span className="cod">
                    {metricas ? `${metricas.periodo.anio_mes} · ${metricas.periodo.desde} a ${metricas.periodo.hasta}` : periodo}
                  </span>
                </span>
                <span>
                  <b>Cobertura</b>{" "}
                  {cons
                    ? `${cons.clientes_total - cons.clientes_con_error} de ${cons.clientes_total} clientes leídos` +
                      (cons.clientes_con_error > 0
                        ? ` · ${plural(cons.clientes_con_error, "con error", "con error")}`
                        : "")
                    : SIN_DATO}
                </span>
                <span>
                  <b>Generado</b>{" "}
                  <span className="cod">
                    {metricas ? `${haceMin(metricas.generado_en)}${metricas.de_cache ? " · de caché" : ""}` : cargando ? "cargando…" : SIN_DATO}
                  </span>
                </span>
              </div>
            </div>

            {metricasError && <Aviso rotulo="No se pudieron leer las métricas">{metricasError}</Aviso>}

            {/* ═══ 1.1 · El titular ═══ */}
            <Capitulo id="c-titular" numero="1.1" titulo="El titular" der="todo contra el mes comparable">
              {cons && composicion ? (
                <>
                  <Frase ruta="metricas.consolidado · tendencia[__consolidado__].serie · tendencia[<slug ilegible>].serie">
                    La cartera factura <em>{plata(cons.ingreso_contratado_mes)}</em> este mes sobre{" "}
                    {num(cons.espacios_comercializables)} espacios en{" "}
                    {plural(cons.sedes_con_plano, "sede", "sedes")}, al <em>{pct(cons.ocupacion_pct)}</em> de
                    ocupación
                    {composicion.mismaComposicion
                      ? `. Contra ${mesLargo(composicion.mesAnterior)}, con los mismos clientes en la cuenta, el ingreso ${movimiento(composicion.deltaIngresoPct)} y la ocupación se movió ${puntos(casiCero(composicion.deltaOcupacion))}.`
                      : composicion.comparable
                        ? `. Contra el ${mesCorto(composicion.mesAnterior)} publicado parece ${(composicion.deltaIngresoCrudo ?? 0) < 0 ? "perder" : "ganar"} ${plata(Math.abs(composicion.deltaIngresoCrudo ?? 0))}, y no es eso lo que pasó: ${composicion.quitados.map((q) => q.nombre).join(", ")} ${composicion.quitados.length === 1 ? "salió" : "salieron"} de las dos puntas de la cuenta. A igual composición fueron ${plata(composicion.comparable.ingreso)} y ${pct(composicion.comparable.ocupacion)}: el ingreso ${movimiento(composicion.deltaIngresoPct)}.`
                        : `. El mes anterior no se puede usar como referencia todavía: ${composicion.motivoSinComparable ?? "no hay con qué compararlo"}`}
                  </Frase>

                  <div className="plat-bloque">
                    <div className="plat-kpis" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
                      <Kpi
                        hero
                        et="Ingreso contratado del mes"
                        v={plata(cons.ingreso_contratado_mes)}
                        c={lineasDeltaIngreso(composicion)}
                      />
                      <Kpi
                        et="Espacios · sedes con plano"
                        v={`${num(cons.espacios_comercializables)} · ${cons.sedes_con_plano}`}
                        c={[
                          `sobre ${plural(cons.clientes_total - cons.clientes_con_error, "cliente leído", "clientes leídos")}`,
                          composicion.publicado
                            ? `${mesCorto(composicion.mesAnterior)} publicó ${num(composicion.publicado.espacios)}`
                            : "sin mes anterior con qué compararlo",
                        ]}
                      />
                      <Kpi
                        et="Canon promedio mensual"
                        v={plata(cons.canon_promedio_mensual)}
                        c={[
                          "promedio de la cartera",
                          "es el «contra qué» de cada cliente en su sesión",
                        ]}
                      />
                    </div>
                    <Medidor
                      ocupacionPct={cons.ocupacion_pct}
                      espaciosComercializables={cons.espacios_comercializables}
                      referencia={referenciaMedidor(composicion)}
                      nota={notaMedidor(composicion)}
                      tabla
                    />
                  </div>

                  <div className="plat-bloque">
                    <p className="plat-frase chica">{fraseComposicion(composicion)}</p>
                    <div className="plat-fig-tit">La corrección de composición, para que se pueda auditar</div>
                    <TablaComposicion comp={composicion} mes={periodo} />
                    <p className="plat-nota">
                      {composicion.mismaComposicion
                        ? "Los dos meses cuentan los mismos clientes, así que el delta se lee directo: no hay corrección que hacer."
                        : composicion.comparable
                          ? "El delta grande va contra la columna del medio. La primera se muestra igual, tachada: nunca se esconde, se explica. La columna comparable se arma restándole al mes anterior lo que ese mismo mes aportaba cada cliente que hoy no se deja leer, leído de su propio snapshot."
                          : `Sin columna del medio: ${composicion.motivoSinComparable ?? "no se puede recomponer"} Por eso el delta grande va tachado y no se publica ninguno en su lugar.`}
                      <br />
                      La cartera <b>no publica</b> el total de contratos activos. Se podría despejar (ingreso ÷ canon
                      promedio) y eso es una inferencia, no un dato: no se muestra.
                    </p>
                  </div>
                </>
              ) : (
                <p className="plat-nota">
                  {metricasError
                    ? "Sin métricas para este periodo."
                    : tendenciaError
                      ? `El titular necesita la tendencia para saber contra qué medirse, y no se pudo leer: ${tendenciaError}`
                      : "Cargando el consolidado…"}
                </p>
              )}
            </Capitulo>

            {/* ═══ 1.2 · La tendencia ═══ */}
            <Capitulo
              id="c-tendencia"
              numero="1.2"
              titulo="La tendencia de 12 meses, anotada"
              der="contra su propio pasado"
            >
              {tendenciaError && <Aviso rotulo="No se pudo leer la tendencia">{tendenciaError}</Aviso>}
              {tendencia ? (
                <>
                  <Frase
                    chica
                    ruta={`tendencia[${CONSOLIDADO_SLUG}].serie[${tendencia.desde} … ${tendencia.hasta}]`}
                  >
                    {fraseTendencia(tendencia.serie)}
                  </Frase>
                  <div className="plat-bloque">
                    <DosLineasConteo
                      serie={tendencia.serie}
                      anotaciones={anotacionesDenominador(tendencia.serie)}
                      tabla
                    />
                    <p className="plat-frase chica">{fraseIngresoSerie(tendencia.serie)}</p>
                    <LineaIngreso serie={tendencia.serie} anotaciones={anotacionIngreso(tendencia.serie)} />
                  </div>
                  {avisoDenominador(tendencia.serie) && (
                    <Aviso rotulo="Por qué conteos y no un porcentaje">{avisoDenominador(tendencia.serie)}</Aviso>
                  )}
                </>
              ) : (
                !tendenciaError && <p className="plat-nota">Cargando los doce meses…</p>
              )}
            </Capitulo>

            {/* ═══ 1.3 · La cola de llamadas ═══ */}
            <Capitulo
              id="c-cola"
              numero="1.3"
              titulo="La cola de llamadas"
              der="la adopción es una columna, no un panel"
            >
              {metricas ? (
                <>
                  <Frase ruta="metricas.clientes[] · adopcion.clientes[] · orden calculado en el frontend">
                    De {plural(cola.length, "cliente", "clientes")},{" "}
                    <em>
                      {filasUrgentes.length}{" "}
                      {filasUrgentes.length === 1 ? "necesita una llamada" : "necesitan una llamada"} esta semana
                    </em>
                    {filasUrgentes.length > 0 ? `: ${resumenUrgentes(filasUrgentes)}.` : "."}
                  </Frase>
                  <ColaLlamadas
                    filas={cola}
                    orden={orden}
                    onOrden={setOrden}
                    onAbrirSesion={abrirSesion}
                    onRevisarConexion={revisarConexion}
                  />
                  <p className="plat-nota">
                    El orden por defecto es riesgo, no dinero: el número más grande de la tabla casi nunca es el que se
                    va esta semana. El orden por dinero está a un clic y la regla se lee arriba de la lista.
                    {adopcionError ? ` La adopción no se pudo leer (${adopcionError}), así que las señales de cuenta fantasma, dormida y sin cuentas no entran en este orden.` : ""}
                  </p>
                </>
              ) : (
                <p className="plat-nota">Cargando la cartera…</p>
              )}
            </Capitulo>

            {/* ═══ 1.4 · El spread ═══ */}
            <Capitulo
              id="c-spread"
              numero="1.4"
              titulo="Quién cobra por debajo de lo que dice que vale"
              der="contra cero"
            >
              {metricas ? (
                <>
                  <Frase chica ruta="metricas.clientes[].metricas.spread_pct · .tarifa_configurada · .contratos_sin_tarifa">
                    {fraseSpread(metricas)}
                  </Frase>
                  <div className="plat-bloque">
                    <EjeSpread clientes={metricas.clientes} tabla />
                  </div>
                  <p className="plat-nota">
                    La <b>tarifa de referencia</b> de un cliente no sale nunca de su base: aquí sólo viaja su relación
                    (cuánto cobra contra ella) y si existe. Un cliente sin tarifa cargada no tiene spread: se cuenta
                    aparte, con su nombre, y no se dibuja en cero.
                  </p>
                </>
              ) : (
                <p className="plat-nota">Cargando el spread…</p>
              )}
            </Capitulo>

            {/* ═══ 1.5 · La adopción ═══ */}
            <Capitulo id="c-adopcion" numero="1.5" titulo="La adopción" der="quién no usa lo que paga">
              {adopcionError && <Aviso rotulo="No se pudo leer la adopción">{adopcionError}</Aviso>}
              {adopcion ? (
                <>
                  <Frase chica ruta="adopcion.clientes[].clasificacion · adopcion.cohortes[]">
                    {fraseAdopcion(adopcion)}
                  </Frase>
                  <div className="plat-bloque">
                    <Unidades
                      grupos={unidadesAdopcion(adopcion.clientes)}
                      disposicion="columnas"
                      clave={CLAVE_ADOPCION}
                      titulo="Una marca por cliente, agrupadas por clase de adopción"
                      tabla
                    />
                    <p className="plat-frase chica" style={{ marginTop: "var(--s5)" }}>
                      {fraseCohortes(adopcion)}
                    </p>
                    <div className="plat-fig-tit">
                      Cohortes por mes de alta · {plural(adopcion.cohortes.length, "fila", "filas")}, sin gráfico
                    </div>
                    <TablaCohortes adopcion={adopcion} />
                    <p className="plat-nota">
                      Con uno o dos clientes por cohorte, «0 % de retención» y «100 %» son la misma información que «0
                      de 2» y «1 de 1». Manda el conteo; el porcentaje va al lado, con su n.
                    </p>
                  </div>
                  <p className="plat-nota">
                    La adopción no es un panel aparte: es la columna «señal» y la línea de días sin acceso de la cola
                    de arriba. Un cliente fantasma no es una estadística, es una llamada.
                  </p>
                </>
              ) : (
                !adopcionError && <p className="plat-nota">Cargando la adopción…</p>
              )}
            </Capitulo>

            {/* ═══ 1.6 · De dónde sale ═══ */}
            <Capitulo id="c-fuente" numero="1.6" titulo="De dónde sale">
              <div className="plat-pie">
                <div>
                  <b>Periodo</b>
                  {metricas
                    ? `${metricas.periodo.anio_mes} (${metricas.periodo.desde} a ${metricas.periodo.hasta})${esMesEnCurso ? " — mes en curso, parcial" : " — mes cerrado"}`
                    : SIN_DATO}
                </div>
                <div>
                  <b>Generado</b>
                  {metricas
                    ? `${metricas.generado_en.replace("T", " ").replace("Z", " UTC")}${metricas.de_cache ? " · de caché" : " · lectura en vivo"}`
                    : SIN_DATO}
                </div>
                <div>
                  <b>Cobertura</b>
                  {cons
                    ? `${cons.clientes_total - cons.clientes_con_error} de ${cons.clientes_total} clientes leídos; el consolidado es la suma de esos${cons.clientes_con_error > 0 ? `. ${plural(cons.clientes_con_error, "base devolvió error", "bases devolvieron error")} y quedó fuera de las dos puntas de la cuenta` : ""}.`
                    : SIN_DATO}
                </div>
                {!esMesEnCurso && (
                  <div>
                    <b>Un mes cerrado se recalcula, no se relee</b>
                    Las métricas de un periodo pasado se vuelven a calcular sobre las bases de HOY, con los clientes
                    que hay hoy: la base de un cliente guarda sus contratos como están ahora, no como estaban ese mes.
                    La foto de ese mes tal como se publicó vive en la rejilla de doce meses de arriba, que sí sale del
                    snapshot — si las dos no coinciden, ésa es la razón.
                  </div>
                )}
                <div>
                  <b>La ventana de la tendencia</b>
                  {tendencia
                    ? `${tendencia.meses} meses, de ${tendencia.desde} a ${tendencia.hasta}. No toma el periodo de arriba: la serie termina siempre en el mes en curso.`
                    : SIN_DATO}
                </div>
                <div>
                  <b>La adopción</b>
                  {adopcion
                    ? `Calculada a hoy (${diaEnColombia(adopcion.generado_en)}), no al periodo elegido. Las clases las decide el backend una sola vez; el frontend no las re-deriva de fechas.`
                    : SIN_DATO}
                </div>
                <div>
                  <b>Lo que no se muestra nunca</b>
                  La tarifa de referencia del cliente. Sólo su relación (spread) y si existe. Los nombres de proveedor
                  llegan saneados del backend y se pintan tal cual.
                </div>
                <div>
                  <b>Lo que no se publica</b>
                  El total de contratos activos por cliente y la participación de un proveedor sobre él: sin
                  denominador publicado, un porcentaje es un número inventado. Esa lectura vive en el detalle de cada
                  cliente.
                </div>
                <div>
                  <b>Bitácora</b>
                  Cada consulta de métricas, tendencia, detalle y reporte queda anotada con el correo del operador, la
                  fecha y el periodo — y el cliente la puede ver en su reporte de transparencia.
                </div>
              </div>
            </Capitulo>
    </>
  );
}

// ─── Cuentas de render que no valen un archivo aparte ──────────────────────
/** Las dos líneas que acompañan a la cifra hero. El delta va contra la
 *  columna comparable; el crudo se muestra igual, tachado, con la palabra
 *  «composición distinta». Nunca se esconde: se explica. */
function lineasDeltaIngreso(c: Composicion): React.ReactNode[] {
  if (!c.mesAnterior || !c.publicado) {
    return [<span key="s">Sin mes anterior publicado con qué compararlo.</span>];
  }
  /* Un delta de cero se escribe «sin cambio», no «$ 0 · 0,0 %»: dos ceros con
     signo es más difícil de leer que la palabra. */
  const delta =
    (c.deltaIngreso ?? 0) === 0 ? (
      <b>sin cambio</b>
    ) : (
      <b>
        {sig(c.deltaIngreso, (v) => plata(v))} · {sig(casiCero(c.deltaIngresoPct), (v) => pct(v))}
      </b>
    );
  if (c.mismaComposicion) {
    return [
      <span key="a">
        {delta} contra {mesLargo(c.mesAnterior)} ({plata(c.publicado.ingreso)}), con los mismos clientes en la
        cuenta.
      </span>,
      <span key="b">
        Ocupación: {puntos(casiCero(c.deltaOcupacion))} contra {pct(c.publicado.ocupacion)}.
      </span>,
    ];
  }
  if (c.comparable) {
    return [
      <span key="a">
        {delta} contra {mesCorto(c.mesAnterior)} a igual composición ({plata(c.comparable.ingreso)}).
      </span>,
      <span key="b">
        <span className="tachado">
          {sig(c.deltaIngresoCrudo, (v) => plata(v))} contra el {mesCorto(c.mesAnterior)} publicado
        </span>{" "}
        — composición distinta: {c.quitados.map((q) => q.nombre).join(", ")} salió de la cuenta.
      </span>,
    ];
  }
  return [
    <span key="a">
      <span className="tachado">
        {sig(c.deltaIngresoCrudo, (v) => plata(v))} contra el {mesCorto(c.mesAnterior)} publicado
      </span>{" "}
      — no es comparable.
    </span>,
    <span key="b">{c.motivoSinComparable}</span>,
  ];
}

function referenciaMedidor(c: Composicion): { pct: number; rotulo: string } | null {
  if (c.comparable && c.comparable.ocupacion !== null && c.mesAnterior) {
    return {
      pct: c.comparable.ocupacion,
      rotulo: c.mismaComposicion ? `${mesCorto(c.mesAnterior)}` : `${mesCorto(c.mesAnterior)} comparable`,
    };
  }
  return null;
}

function notaMedidor(c: Composicion): string {
  if (c.comparable && c.comparable.ocupacion !== null && c.mesAnterior) {
    return `contra ${mesCorto(c.mesAnterior)}${c.mismaComposicion ? "" : " a igual composición"}: ${puntos(casiCero(c.deltaOcupacion))}`;
  }
  return `sin marca de referencia: ${c.motivoSinComparable ?? "no hay mes anterior comparable"}`;
}

/** La frase-conclusión de la tabla de composición. La tabla es el paso a paso
 *  de una resta; la frase dice CUÁNTO corrige esa resta, con la cifra. Sin
 *  ella, el medidor de arriba se lleva la única conclusión del capítulo y la
 *  auditoría queda sin titular. */
function fraseComposicion(c: Composicion): string {
  if (!c.mesAnterior || !c.publicado) {
    return "No hay un mes anterior publicado con qué compararse: la tabla trae 1 sola columna, la de este mes, y no hay corrección que auditar.";
  }
  if (c.mismaComposicion) {
    return (
      `Los dos meses cuentan los mismos ${c.publicado.clientes} clientes: la corrección es de ` +
      `${plata(0)} y el delta de arriba (${sig(c.deltaIngreso, (v) => plata(v))}) se lee directo, sin columna del medio.`
    );
  }
  if (c.comparable) {
    const ing = c.quitados.reduce((t, q) => t + q.ingreso, 0);
    const esp = c.quitados.reduce((t, q) => t + q.espacios, 0);
    return (
      `${c.quitados.map((q) => q.nombre).join(", ")} ${c.quitados.length === 1 ? "aportaba" : "aportaban"} ` +
      `${plata(ing)} y ${num(esp)} espacios en ${mesLargo(c.mesAnterior)}, y este mes ${c.quitados.length === 1 ? "no está" : "no están"} ` +
      `en la cuenta: quitarlo${c.quitados.length === 1 ? "" : "s"} baja el mes anterior de ${plata(c.publicado.ingreso)} a ` +
      `${plata(c.comparable.ingreso)}. Ésa es la columna del medio, y contra ella se mide el ` +
      `${sig(c.deltaIngreso, (v) => plata(v))} de arriba.`
    );
  }
  return (
    `Sin columna del medio: ${c.motivoSinComparable ?? "no se puede recomponer"} El delta crudo contra ` +
    `${mesLargo(c.mesAnterior)} (${sig(c.deltaIngresoCrudo, (v) => plata(v))}) queda tachado y no se publica ninguno en su lugar.`
  );
}

/** La frase-conclusión del panel de plata. La rejilla de conteos de arriba
 *  cuenta caras; ésta cuenta pesos, y son dos lecturas distintas sobre la
 *  misma rejilla de meses: cada una necesita su propia conclusión. */
function fraseIngresoSerie(serie: PuntoTendencia[]): string {
  const con = serie.filter((p) => !p.sin_dato && p.ingreso_contratado_mes !== null);
  if (con.length < 2)
    return `${plural(con.length, "mes de la ventana trae", "meses de la ventana traen")} ingreso publicado: con menos de 2 no hay tramo que contar en el panel de dinero.`;
  const primero = con[0];
  const ultimo = con[con.length - 1];
  const a = primero.ingreso_contratado_mes as number;
  const b = ultimo.ingreso_contratado_mes as number;
  const pico = con.reduce((m, p) => ((p.ingreso_contratado_mes as number) > (m.ingreso_contratado_mes as number) ? p : m), con[0]);
  return (
    `En dinero, de ${mesCorto(primero.periodo)} a ${mesCorto(ultimo.periodo)} la cartera pasó de ${plata(a)} a ` +
    `${plata(b)} (${sig(b - a, (v) => plata(v))}${a > 0 ? ` · ${sig(((b / a - 1) * 100), (v) => pct(v))}` : ""}), ` +
    `con el techo de la ventana en ${mesCorto(pico.periodo)} (${plata(pico.ingreso_contratado_mes)}). ` +
    `Es el mismo eje de meses de arriba y otra unidad: por eso va en su propio panel y no en un segundo eje.`
  );
}

/** La frase-conclusión de la tabla de cohortes. Manda el conteo, no el
 *  porcentaje: con una o dos altas por mes, «0 %» y «100 %» son la misma
 *  información que «0 de 2» y «1 de 1». */
function fraseCohortes(adopcion: Adopcion): string {
  const h = adopcion.cohortes;
  if (h.length === 0) return "0 clientes tienen fecha de alta: no hay una sola cohorte que seguir.";
  const conRet = h.filter((x) => x.retencion_30d_pct !== null);
  const altas = h.reduce((t, x) => t + x.clientes, 0);
  const entraron = conRet.reduce((t, x) => t + Math.round((x.clientes * (x.retencion_30d_pct as number)) / 100), 0);
  const base = conRet.reduce((t, x) => t + x.clientes, 0);
  if (base === 0) {
    return `${plural(h.length, "cohorte de alta", "cohortes de alta")} y ${plural(altas, "cliente", "clientes")} en total, y ninguna tiene retención calculable todavía: la tabla dice «sin dato», no cero.`;
  }
  return (
    `De ${plural(altas, "cliente dado de alta", "clientes dados de alta")} en ` +
    `${plural(h.length, "cohorte", "cohortes")}, ${num(entraron)} de ${num(base)} entraron dentro de los 30 días ` +
    `(${pct((entraron / base) * 100, 0)}). Con cohortes de uno o dos, el conteo manda y el porcentaje va al lado con su n: ` +
    `por eso son cinco filas de tabla y no un gráfico.`
  );
}

/** La frase-conclusión de la rejilla de doce meses. Sale del dato: el tramo
 *  de ocupación más largo, y si el denominador se movió, la cifra que lo
 *  explica. */
function fraseTendencia(serie: PuntoTendencia[]): string {
  const con = serie.filter((p) => !p.sin_dato && p.ocupacion_pct !== null);
  if (con.length < 2) return "Todavía no hay dos meses con snapshot: la tendencia no tiene qué contar.";
  const primero = con[0];
  const ultimo = con[con.length - 1];
  const dOc = (ultimo.ocupacion_pct as number) - (primero.ocupacion_pct as number);
  const dEsp = (ultimo.espacios_comercializables ?? 0) - (primero.espacios_comercializables ?? 0);
  const dIng =
    ultimo.ingreso_contratado_mes !== null && primero.ingreso_contratado_mes !== null
      ? ultimo.ingreso_contratado_mes - primero.ingreso_contratado_mes
      : null;
  const sinDato = serie.filter((p) => p.sin_dato).length;
  return (
    `De ${mesCorto(primero.periodo)} a ${mesCorto(ultimo.periodo)} la ocupación de la cartera pasó de ` +
    `${pct(primero.ocupacion_pct)} a ${pct(ultimo.ocupacion_pct)} (${puntos(dOc)}) mientras el inventario se movía ` +
    `${sig(dEsp, (v) => num(v))} espacios` +
    (dIng !== null ? ` y el ingreso ${sig(dIng, (v) => plata(v))}` : "") +
    `. Por eso el dibujo va en conteos: la brecha entre las dos líneas es la ocupación, y el escalón del denominador ` +
    `se ve como lo que es.` +
    (sinDato > 0 ? ` ${plural(sinDato, "mes no tiene snapshot", "meses no tienen snapshot")} y van como hueco, no como recta entre vecinos.` : "")
  );
}

/** La enumeración de la frase de la cola: una razón por señal, sin repetir. */
function resumenUrgentes(filas: ReturnType<typeof armarCola>): string {
  const porSenal = new Map<string, number>();
  filas.forEach((f) => porSenal.set(f.palabra, (porSenal.get(f.palabra) ?? 0) + 1));
  const partes = [...porSenal].map(([palabra, n]) => `${n} ${n === 1 ? articulo(palabra) : articuloPlural(palabra)}`);
  return partes.join(", ");
}

const FRASE_SENAL: Record<string, [string, string]> = {
  "sin dato": ["no se deja leer", "no se dejan leer"],
  fantasma: ["tiene contratos y nadie entra", "tienen contratos y nadie entra"],
  dormida: ["tiene cuentas y no entra hace más de un mes", "tienen cuentas y no entran hace más de un mes"],
  "sin cuentas": ["paga y no tiene ni una cuenta de usuario", "pagan y no tienen ni una cuenta de usuario"],
  "cobra por debajo": ["cobra por debajo de su propia tarifa", "cobran por debajo de su propia tarifa"],
};

const articulo = (palabra: string) => FRASE_SENAL[palabra]?.[0] ?? palabra;
const articuloPlural = (palabra: string) => FRASE_SENAL[palabra]?.[1] ?? palabra;

