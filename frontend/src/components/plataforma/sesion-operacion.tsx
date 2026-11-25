/**
 * Cómo opera la tienda de un cliente (2026-11-25): las lecturas nuevas de la
 * asesoría, dibujadas. Todo sale de `GET /plataforma/clientes/{slug}/operacion`
 * (`OperacionCliente`), que trae sólo conteos y días: ni nombres, ni correos,
 * ni códigos. Las formas son las de `graficos.tsx` (README-graficos.md):
 * `BarrasConteo`, `BarraPartes`, `MedidorChico`. Con cero datos, la frase lo dice.
 *
 *   · `OperacionSesion`  — el capítulo de la sesión de asesoría, una sección por
 *     pregunta del cliente (`data-lectura="montajes|equipo|planogramas|renovaciones|salidas"`).
 *   · `OperacionResumen` — lo mismo en cinco renglones, para «Para asesorarlo».
 *   · `OperacionInforme` — la parte que se le muestra al cliente en su informe.
 */
import type { ReactNode } from "react";
import type { OperacionCliente } from "../../api/plataforma";
import { BarraPartes, BarrasConteo, MedidorChico, type FilaConteo } from "./graficos";
import { plata, plural } from "./formato";

type Op = OperacionCliente;

const TRAMO_MONTAJE: Record<string, string> = {
  "0": "el mismo día o antes",
  "1_3": "de 1 a 3 días",
  "4_7": "de 4 a 7 días",
  mas_7: "más de 7 días",
};
const TRAMO_RENOVACION: Record<string, string> = {
  despues: "después de vencer",
  "0_15": "0 a 15 días antes",
  "16_30": "16 a 30 días antes",
  "31_60": "31 a 60 días antes",
  mas_60: "más de 60 días antes",
};
const ROL_TXT: Record<string, string> = {
  owner: "Dueño",
  admin: "Administración",
  worker: "Tienda",
  montaje: "Enlace de montaje",
};
const GRUPO_TXT: Record<string, string> = {
  ingresos: "ingresos",
  contratos: "contratos y ventas",
  plano: "plano",
  montajes: "montajes y planogramas",
  equipo_y_ajustes: "equipo y ajustes",
  otras: "otras",
};
const MOTIVO_TXT: Record<string, string> = {
  sin_material: "falta material",
  sin_producto: "falta producto",
  espacio_ocupado: "espacio ocupado",
  otro: "otro motivo",
};

const dias = (n: number | null): string => (n === null ? "sin dato" : plural(Math.round(n), "día", "días"));

/** Las filas del montaje, en el orden en que se atienden. */
function filasMontaje(m: Op["montajes"]): FilaConteo[] {
  const e = m.por_estado;
  return [
    { t: "verificado", n: e.verificado },
    { t: "montado, sin verificar", n: e.sin_verificar },
    { t: "no coincide", n: e.no_coincide, fuerte: true },
    { t: "no se pudo", n: e.no_se_pudo, fuerte: true },
    { t: "sin montar", n: e.sin_montar, fuerte: true },
    { t: "espera la planometría", n: e.esperando_planometria },
  ];
}

/** «De 9 contratos que ya deben estar montados, 1 está verificado…» */
function fraseMontaje(m: Op["montajes"]): string {
  if (m.contratos === 0) return "No tiene contratos que ya deban estar montados.";
  const e = m.por_estado;
  const montados = e.verificado + e.sin_verificar + e.no_coincide;
  const pendientes = e.sin_montar + e.esperando_planometria + e.no_se_pudo;
  const verif = `${e.verificado} ${e.verificado === 1 ? "verificado" : "verificados"}`;
  const faltan = pendientes === 1 ? "falta 1" : `faltan ${pendientes}`;
  return `De ${plural(m.contratos, "contrato que ya debe estar montado", "contratos que ya deben estar montados")}, ${plural(montados, "está montado", "están montados")} (${verif}) y ${faltan}.`;
}

function fraseTiempos(m: Op["montajes"]): string {
  const a = m.dias_hasta_montaje;
  const b = m.dias_hasta_verificacion;
  if (a.contratos === 0) return "Todavía no hay montajes registrados de los contratos de los últimos 12 meses: no se puede decir cuánto tarda.";
  return `Lo típico (la mitad de los casos tarda eso o menos): se monta a ${dias(a.mediana)} del inicio del contrato` +
    (b.contratos > 0 ? ` y se verifica a ${dias(b.mediana)} del montaje.` : "; ningún montaje se verificó todavía.");
}

function fraseEquipo(e: Op["equipo"]): string {
  const conCuenta = e.roles.filter((r) => r.personas !== null);
  const personas = conCuenta.reduce((s, r) => s + (r.personas ?? 0), 0);
  const entraron = conCuenta.reduce((s, r) => s + (r.entraron ?? 0), 0);
  if (personas === 0) return "Nadie tiene acceso a su cuenta.";
  return `${plural(personas, "persona tiene", "personas tienen")} acceso; ${plural(entraron, "entró", "entraron")} en los últimos ${e.dias} días.`;
}

function frasePlanogramas(p: Op["planogramas"]): string {
  if (p.caras === 0) return "Su plano no tiene muebles que no se vendan: no hay planogramas de la tienda que revisar.";
  return `De ${plural(p.caras, "cara", "caras")} de muebles que no se venden, ${p.con_planograma} ${p.con_planograma === 1 ? "tiene" : "tienen"} planograma y ${p.sin_planograma} no.`;
}

function fraseRenovaciones(r: Op["renovaciones"]): string {
  const v = r.vencen_60d;
  const ya = v.renovados + v.reasignados;
  const antes = r.renovadas === 0
    ? "No hay renovaciones anteriores que medir."
    : r.mediana_dias_antes === null
      ? `Renovó ${plural(r.renovadas, "contrato", "contratos")}, sin la fecha en que se firmó la siguiente.`
      : `Renovó ${plural(r.renovadas, "contrato", "contratos")}; lo típico es firmar la siguiente ${r.mediana_dias_antes < 0 ? `${dias(-r.mediana_dias_antes)} después de vencer` : `${dias(r.mediana_dias_antes)} antes de vencer`}.`;
  const ahora = v.total === 0
    ? " Nada vence en los próximos 60 días."
    : ` De lo que vence en 60 días (${v.total}), ${ya} ya ${ya === 1 ? "tiene" : "tienen"} la siguiente firmada y ${v.sin_siguiente} no.`;
  return antes + ahora;
}

function filasSalidas(s: Op["salidas"]): FilaConteo[] {
  const c = s.por_causa;
  return [
    { t: "venció sin renovar", n: c.vencio_sin_renovar.contratos, extra: `${plata(c.vencio_sin_renovar.canon_mensual)} al mes`, fuerte: true },
    { t: "se canceló antes", n: c.cancelado.contratos, extra: `${plata(c.cancelado.canon_mensual)} al mes`, fuerte: true },
    { t: "se borró su sede", n: c.sede_borrada.contratos, extra: `${plata(c.sede_borrada.canon_mensual)} al mes` },
    { t: "siguió con el mismo", n: s.renovados },
    { t: "pasó a otro proveedor", n: s.reasignados },
  ];
}

function fraseSalidas(s: Op["salidas"]): string {
  const c = s.por_causa;
  const se = c.vencio_sin_renovar.contratos + c.cancelado.contratos + c.sede_borrada.contratos;
  const plataSe = c.vencio_sin_renovar.canon_mensual + c.cancelado.canon_mensual + c.sede_borrada.canon_mensual;
  if (se === 0) return "En los últimos 12 meses no se le fue ningún contrato.";
  return `En los últimos 12 meses ${plural(se, "contrato terminó", "contratos terminaron")} sin seguir, por ${plata(plataSe)} al mes.`;
}

function Seccion({ lectura, titulo, frase, children }: { lectura: string; titulo: string; frase: string; children?: ReactNode }) {
  return (
    <div className="plat-bloque" data-lectura={lectura} style={{ marginTop: "var(--s5)" }}>
      <div className="plat-fig-tit">{titulo}</div>
      <p className="plat-frase">{frase}</p>
      {children}
    </div>
  );
}

/** El capítulo de la sesión: una sección por pregunta. */
export function OperacionSesion({ op }: { op: Op }) {
  const { montajes: m, equipo: e, planogramas: p, renovaciones: r, salidas: s } = op;
  const motivos = Object.entries(m.motivos_no_se_pudo);
  return (
    <div data-operacion>
      <Seccion lectura="montajes" titulo="¿Lo que vendió está montado y verificado, y cuánto tarda?" frase={fraseMontaje(m)}>
        <BarrasConteo filas={filasMontaje(m)} unidad={["contrato", "contratos"]} vacio="Ningún contrato debe estar montado todavía." />
        {motivos.length > 0 ? (
          <p className="plat-nota">
            Por qué no se pudo: {motivos.map(([k, n]) => `${MOTIVO_TXT[k] ?? k} (${n})`).join(", ")}.
          </p>
        ) : null}
        <p className="plat-frase" style={{ marginTop: "var(--s4)" }}>{fraseTiempos(m)}</p>
        <div style={{ display: "flex", gap: "var(--s6)", flexWrap: "wrap" }}>
          <div>
            <div className="plat-nota">Del inicio del contrato al montaje</div>
            <BarrasConteo
              ancho={420}
              ancho_rotulo={150}
              filas={m.dias_hasta_montaje.tramos.map((t) => ({ t: TRAMO_MONTAJE[t.tramo] ?? t.tramo, n: t.contratos, fuerte: t.tramo === "mas_7" }))}
              unidad={["contrato", "contratos"]}
              vacio="Sin montajes registrados en 12 meses."
            />
          </div>
          <div>
            <div className="plat-nota">Del montaje a la verificación</div>
            <BarrasConteo
              ancho={420}
              ancho_rotulo={150}
              filas={m.dias_hasta_verificacion.tramos.map((t) => ({ t: TRAMO_MONTAJE[t.tramo] ?? t.tramo, n: t.contratos, fuerte: t.tramo === "mas_7" }))}
              unidad={["montaje", "montajes"]}
              vacio="Ningún montaje verificado en 12 meses."
            />
          </div>
        </div>
      </Seccion>

      <Seccion lectura="equipo" titulo="¿Su equipo usa el sistema?" frase={fraseEquipo(e)}>
        {e.roles.length === 0 ? (
          <p className="plat-nota">Nadie con acceso y nada anotado en {e.dias} días.</p>
        ) : (
          <div style={{ display: "grid", gap: "var(--s4)" }}>
            {e.roles.map((rol) => {
              const acciones = Object.entries(rol.acciones);
              const total = acciones.reduce((a, [, n]) => a + n, 0);
              return (
                <div key={rol.rol} data-rol={rol.rol} style={{ display: "flex", gap: "var(--s5)", flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ width: 300 }}>
                    {rol.personas !== null ? (
                      <MedidorChico
                        valor={rol.entraron ?? 0}
                        total={Math.max(rol.personas, 1)}
                        cifra={`${ROL_TXT[rol.rol] ?? rol.rol}: ${rol.entraron ?? 0} de ${plural(rol.personas, "persona", "personas")} ${rol.entraron === 1 ? "entró" : "entraron"}`}
                        sub={`en ${e.dias} días`}
                        ancho={300}
                      />
                    ) : (
                      <p className="plat-nota" style={{ margin: 0 }}>
                        <b>{ROL_TXT[rol.rol] ?? rol.rol}</b>: sin cuenta, desde el enlace de montaje.
                      </p>
                    )}
                  </div>
                  <BarraPartes
                    ancho={520}
                    cifra={`${plural(total, "acción anotada", "acciones anotadas")}`}
                    partes={acciones.map(([g, n], i) => ({ t: GRUPO_TXT[g] ?? g, v: n, tono: i % 2 === 0 ? "dato" : "dato-tenue" }))}
                    vacio="Ninguna acción anotada en estos días."
                  />
                </div>
              );
            })}
          </div>
        )}
        <p className="plat-nota">Sólo cantidades, por rol: nunca quién, ni su correo, ni lo que dice la línea de su bitácora.</p>
      </Seccion>

      <Seccion lectura="planogramas" titulo="¿Qué muebles de la tienda no tienen planograma?" frase={frasePlanogramas(p)}>
        {p.caras > 0 ? (
          <div style={{ display: "flex", gap: "var(--s6)", flexWrap: "wrap", alignItems: "flex-start" }}>
            <MedidorChico
              valor={p.con_planograma}
              total={p.caras}
              cifra={`${p.con_planograma} de ${plural(p.caras, "cara", "caras")} con planograma`}
              sub={p.por_sede.length > 1 ? p.por_sede.map((x) => `${x.sede}: ${x.sin_planograma} sin`).join(" · ") : `${p.sin_planograma} sin planograma`}
              ancho={320}
            />
            <div>
              <div className="plat-nota">La guía de la versión que rige</div>
              <BarrasConteo
                ancho={480}
                ancho_rotulo={150}
                filas={[
                  { t: "montada y revisada", n: p.guia.coincide },
                  { t: "montada, sin revisar", n: p.guia.por_revisar },
                  { t: "no coincide", n: p.guia.no_coincide, fuerte: true },
                  { t: "no se pudo", n: p.guia.no_se_pudo, fuerte: true },
                  { t: "sin montar", n: p.guia.sin_montar, fuerte: true },
                  { t: "todavía no rige", n: p.guia.no_rige },
                ]}
                unidad={["cara", "caras"]}
                vacio="Ninguna cara tiene planograma todavía."
              />
            </div>
          </div>
        ) : null}
      </Seccion>

      <Seccion lectura="renovaciones" titulo="¿Con cuánta anticipación renueva?" frase={fraseRenovaciones(r)}>
        <div style={{ display: "flex", gap: "var(--s6)", flexWrap: "wrap", alignItems: "flex-start" }}>
          <div>
            <div className="plat-nota">Cuándo se firmó la siguiente, contra el vencimiento</div>
            <BarrasConteo
              ancho={460}
              ancho_rotulo={150}
              filas={r.tramos.map((t) => ({ t: TRAMO_RENOVACION[t.tramo] ?? t.tramo, n: t.contratos, fuerte: t.tramo === "despues" }))}
              unidad={["renovación", "renovaciones"]}
              vacio={r.renovadas > 0 ? "Sin la fecha de firma de sus renovaciones." : "Sin renovaciones anteriores."}
            />
            {r.sin_fecha_de_firma > 0 ? (
              <p className="plat-nota">{plural(r.sin_fecha_de_firma, "renovación", "renovaciones")} sin la fecha en que se firmó (anterior a la bitácora).</p>
            ) : null}
          </div>
          <div>
            <div className="plat-nota">Lo que vence en 60 días</div>
            <BarraPartes
              ancho={400}
              cifra={plural(r.vencen_60d.total, "contrato", "contratos")}
              partes={[
                { t: "ya renovado", v: r.vencen_60d.renovados, tono: "dato" },
                { t: "ya tiene otro proveedor", v: r.vencen_60d.reasignados, tono: "dato-tenue" },
                { t: "sin nada firmado", v: r.vencen_60d.sin_siguiente, tono: "hueco" },
              ]}
              vacio="Nada vence en los próximos 60 días."
            />
          </div>
        </div>
      </Seccion>

      <Seccion lectura="salidas" titulo="¿Por qué se fueron los proveedores?" frase={fraseSalidas(s)}>
        <BarrasConteo filas={filasSalidas(s)} unidad={["contrato", "contratos"]} vacio="Ningún contrato terminó en 12 meses." />
        <p className="plat-nota">
          La causa sale de una lista fija del sistema (venció sin otro contrato después, se canceló, se borró su sede): RECABRA
          no guarda un motivo escrito por nadie, así que no hay texto libre que mostrar ni que agrupar.
        </p>
      </Seccion>
    </div>
  );
}

/** Lo mismo en cinco renglones, para «Para asesorarlo» de la ficha. */
export function OperacionResumen({ op }: { op: Op }) {
  return (
    <div data-operacion-resumen>
      <p className="plat-frase" style={{ marginTop: "var(--s4)" }} data-lectura="montajes">
        Montajes: {fraseMontaje(op.montajes)}
      </p>
      <BarraPartes
        ancho={600}
        partes={filasMontaje(op.montajes).map((f) => ({ t: f.t, v: f.n, tono: f.fuerte ? "hueco" : f.t === "verificado" ? "dato" : "dato-tenue" }))}
        vacio="Ningún contrato debe estar montado todavía."
      />
      <ul className="plat-lista-hoy" style={{ margin: "var(--s3) 0 0" }}>
        <li data-lectura="tiempos">{fraseTiempos(op.montajes)}</li>
        <li data-lectura="equipo">Su equipo: {fraseEquipo(op.equipo)}</li>
        <li data-lectura="planogramas">Planogramas de la tienda: {frasePlanogramas(op.planogramas)}</li>
        <li data-lectura="renovaciones">Renovaciones: {fraseRenovaciones(op.renovaciones)}</li>
        <li data-lectura="salidas">Salidas: {fraseSalidas(op.salidas)}</li>
      </ul>
    </div>
  );
}

/** Para el informe que se le entrega al cliente: lo de su tienda en sus
 *  palabras (montajes, planogramas y renovaciones). El equipo por rol y las
 *  salidas se quedan en la sesión: son para conversarlos, no para imprimirlos. */
export function OperacionInforme({ op }: { op: Op }) {
  const m = op.montajes;
  return (
    <div data-operacion-informe>
      <p className="plat-frase">{fraseMontaje(m)}</p>
      <BarrasConteo filas={filasMontaje(m)} unidad={["contrato", "contratos"]} vacio="Ningún contrato debe estar montado todavía." />
      <p className="plat-frase" style={{ marginTop: "var(--s4)" }}>{fraseTiempos(m)}</p>
      <p className="plat-frase" style={{ marginTop: "var(--s4)" }}>{frasePlanogramas(op.planogramas)}</p>
      <p className="plat-frase" style={{ marginTop: "var(--s4)" }}>{fraseRenovaciones(op.renovaciones)}</p>
    </div>
  );
}
