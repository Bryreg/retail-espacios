/* ============================================================================
   RECABRA · Plataforma — «Sistema» y «Ajustes» (2026-11-24)

   SISTEMA: cómo está el servicio para poder responder por él. Si responde
   (`/api/health/ready`, lo mismo que mira Render), el disco de la base contra
   su cuota, la última vuelta de mantenimiento, las bases que no responden,
   quién tiene correos sin salir, las conexiones (`PanelCapacidad`, el mismo de
   antes) y dónde se ve el respaldo nocturno, que vive en GitHub.

   AJUSTES: lo que se puede ajustar del sistema, con su valor VIGENTE y dónde
   se cambia. Son variables de entorno de Render y se cambian allá, a
   propósito: esta pantalla no tiene un solo campo que escriba (decisión de
   seguridad del dueño). De una clave secreta sólo se dice si está puesta.
   ========================================================================== */

import { useEffect, useState } from "react";
import type { AjustesVigentes, ClientePlataforma, SaludPlataforma } from "../../api/plataforma";
import { PanelCapacidad } from "./cartera-operativo";
import { num, plata, plural, SIN_DATO } from "./formato";
import { BarraPartes, EstadoMarca, MedidorChico } from "./graficos";

/** El umbral de alerta del disco, el mismo que `base.alerta` del servidor. */
const ALERTA_DISCO = 0.7;

type Disponible = "si" | "no" | "leyendo";

/** `/api/health/ready`: 200 si el registro contesta. No es de la plataforma ni
 *  deja línea: es la misma puerta que mira Render. */
function useDisponible(): Disponible {
  const [d, setD] = useState<Disponible>("leyendo");
  useEffect(() => {
    let vivo = true;
    fetch("/api/health/ready", { cache: "no-store" })
      .then((r) => { if (vivo) setD(r.ok ? "si" : "no"); })
      .catch(() => { if (vivo) setD("no"); });
    return () => { vivo = false; };
  }, []);
  return d;
}

const cuando = (iso: string | undefined): string => {
  if (!iso) return SIN_DATO;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return SIN_DATO;
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(d);
};

export function PanelSistema({
  salud,
  error,
  clientes,
  onFicha,
}: {
  salud: SaludPlataforma | null;
  error: string | null;
  clientes: ClientePlataforma[] | null;
  onFicha: (slug: string) => void;
}) {
  const disponible = useDisponible();
  const nombre = (slug: string) => clientes?.find((c) => c.slug === slug)?.nombre ?? slug;
  const base = salud?.base ?? null;
  const mant = salud?.ultimo_mantenimiento ?? null;
  const conCorreos = salud?.clientes_con_correos_pendientes ?? [];
  const lista = (slugs: string[]) =>
    slugs.map((s, i) => (
      <span key={s}>
        {i > 0 ? ", " : ""}
        <button type="button" className="plat-enlace" onClick={() => onFicha(s)} data-abrir-ficha={s}>{nombre(s)}</button>
      </span>
    ));

  return (
    <div data-consola-sistema>
      <div className="plat-tapa">
        <div className="rotulo">Sistema</div>
        <h1>¿Cómo está el servicio?</h1>
        <div className="cred">
          <span><b>Ahora</b> {disponible === "leyendo" ? "preguntando…" : disponible === "si" ? "responde" : "no responde"}</span>
          <span><b>Disco</b> {base ? `${base.mb.toLocaleString("es-CO")} de ${base.cuota_mb.toLocaleString("es-CO")} MB` : SIN_DATO}</span>
        </div>
      </div>
      {error && <div className="plat-aviso" role="alert">{error}</div>}
      {!salud && !error && <p className="plat-nota">Leyendo cómo está el sistema…</p>}
      {salud && (
        <>
          <section className="plat-cap" id="s-disponible">
            <div className="plat-cap-cab"><h2>Disponibilidad y disco</h2></div>
            <div className="plat-bloque">
              {/* Cuatro lecturas como estado o medidor (2026-11-25): el
                  servicio, el disco contra su cuota con la marca del 70 %, y
                  las bases y los correos, con los nombres para abrir la ficha. */}
              <div className="plat-kpis plat-vistazo" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
                <div className="plat-kpi" data-sistema="servicio">
                  <div className="et">El servicio</div>
                  <EstadoMarca
                    tono={disponible === "si" ? "bien" : disponible === "no" ? "mal" : "sin_dato"}
                    palabra={disponible === "si" ? "Responde" : disponible === "no" ? "No responde" : "Preguntando"}
                  />
                  <div className="c">lo mismo que mira Render en /api/health/ready</div>
                </div>
                <div className="plat-kpi" data-sistema="disco">
                  <div className="et">El disco de la base</div>
                  <MedidorChico
                    valor={base ? base.mb : null}
                    total={base ? base.cuota_mb : 0}
                    cifra={base ? `${(Math.round(base.uso * 1000) / 10).toLocaleString("es-CO")} % · ${base.mb.toLocaleString("es-CO")} de ${base.cuota_mb.toLocaleString("es-CO")} MB` : SIN_DATO}
                    sub={base ? (base.alerta ? "pasó la marca del 70 %: ver docs/operacion.md §15" : "la marca: el 70 %, donde avisa") : "Sin medición todavía."}
                    umbral={base ? { valor: base.cuota_mb * ALERTA_DISCO, rotulo: "70 %" } : null}
                    ancho={220}
                  />
                </div>
                <div className="plat-kpi" data-sistema="bases">
                  <div className="et">Las bases de los clientes</div>
                  <EstadoMarca
                    tono={salud.clientes_degradados.length === 0 ? "bien" : "mal"}
                    palabra={salud.clientes_degradados.length === 0 ? "Todas responden" : plural(salud.clientes_degradados.length, "no responde", "no responden")}
                  />
                  <div className="c">{salud.clientes_degradados.length ? lista(salud.clientes_degradados) : null}</div>
                </div>
                <div className="plat-kpi" data-sistema="correos">
                  <div className="et">Los correos</div>
                  <EstadoMarca
                    tono={conCorreos.length === 0 ? "bien" : "atencion"}
                    palabra={conCorreos.length === 0 ? "Salen" : plural(conCorreos.length, "cliente con correos sin salir", "clientes con correos sin salir")}
                  />
                  <div className="c">{conCorreos.length ? lista(conCorreos) : "ningún cliente con correos esperando"}</div>
                </div>
              </div>
              <p className="plat-nota" style={{ margin: 0 }}>
                Un correo que no sale se reintenta solo durante un día; al séptimo intento queda abandonado. Si en el
                registro de Render aparece «HTTP 401», la clave del proveedor de correo se revocó: se cambia en Render.
              </p>
            </div>
          </section>

          <section className="plat-cap" id="s-mantenimiento">
            <div className="plat-cap-cab"><h2>Mantenimiento y respaldo</h2></div>
            <div className="plat-bloque">
              {mant ? (
                <div className="plat-mosaico" data-sistema="mantenimiento">
                  <div>
                    <div className="et">La última vuelta</div>
                    <EstadoMarca tono={mant.con_falla > 0 ? "mal" : "bien"} palabra={mant.con_falla > 0 ? `Falló en ${mant.con_falla}` : "Sin fallas"}>
                      {cuando(mant.terminado)} ({mant.origen === "cron" ? "la programada" : "la del arranque"}), en{" "}
                      {mant.segundos.toLocaleString("es-CO")} s, sobre {plural(mant.clientes, "supermercado", "supermercados")}.
                    </EstadoMarca>
                  </div>
                  <div>
                    <div className="et">Los correos de esa vuelta</div>
                    <BarraPartes
                      cifra={plural(mant.correos_enviados + mant.correos_fallidos + mant.correos_pendientes, "correo", "correos")}
                      partes={[
                        { t: "enviados", v: mant.correos_enviados, tono: "dato" },
                        { t: "esperando reintento", v: mant.correos_pendientes, tono: "hueco" },
                        { t: "fallidos", v: mant.correos_fallidos, tono: "resto" },
                      ]}
                      ancho={300}
                      vacio="En esa vuelta no salió ningún correo."
                    />
                  </div>
                  {mant.cuentas_sin_uso?.resumen && (
                    <div>
                      <div className="et">Cuentas sin uso</div>
                      <p className="plat-nota" style={{ margin: 0 }}>{mant.cuentas_sin_uso.resumen}</p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="plat-nota" style={{ margin: 0 }}>
                  Todavía no corrió una vuelta de mantenimiento desde que arrancó el servicio (en el plan gratuito, Render
                  lo duerme y lo despierta el mantenimiento programado cada 3 horas).
                </p>
              )}
              <p className="plat-nota">
                <b>El respaldo nocturno</b> lo toma GitHub cada noche a la 1:41 y no pasa por esta pantalla: se ve en GitHub,
                Actions › «Respaldo nocturno» (verde = salió). Si falla, GitHub le escribe a quien lo programó. Cómo
                restaurar: <span className="cod">docs/operacion.md</span> §3 y §4.
              </p>
            </div>
          </section>

          <section className="plat-cap" id="s-capacidad">
            <div className="plat-cap-cab"><h2>Capacidad y altas en espera</h2></div>
            <div className="plat-mosaico" data-sistema="capacidad" style={{ marginBottom: "var(--s3)" }}>
              <div>
                <div className="et">Conexiones a las bases</div>
                <MedidorChico
                  valor={salud.motores.conexiones}
                  total={salud.motores.tope_conexiones}
                  cifra={`${num(salud.motores.conexiones)} de ${num(salud.motores.tope_conexiones)}`}
                  sub={salud.motores.tope_conexiones > 0 ? "contra el tope de conexiones" : `${plural(salud.motores.conexiones, "conexión abierta", "conexiones abiertas")}: esta base no tiene un tope de conexiones que medir.`}
                  ancho={280}
                />
              </div>
              <div>
                <div className="et">Bases abiertas en memoria</div>
                <MedidorChico
                  valor={salud.motores.abiertos}
                  total={salud.motores.tope_motores}
                  cifra={`${num(salud.motores.abiertos)} de ${num(salud.motores.tope_motores)}`}
                  sub={salud.motores.tope_motores > 0 ? "contra el tope de bases abiertas" : `${plural(salud.motores.abiertos, "base abierta", "bases abiertas")}: sin tope que medir.`}
                  ancho={280}
                />
              </div>
            </div>
            <PanelCapacidad salud={salud} error={null} />
            <p className="plat-nota">
              Los topes están en Ajustes. Cuándo subir de plan y qué tocar: <span className="cod">docs/operacion.md</span> §15.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

export function PanelAjustes({ ajustes, error }: { ajustes: AjustesVigentes | null; error: string | null }) {
  const grupos = ajustes ? [...new Set(ajustes.ajustes.map((a) => a.grupo))] : [];
  return (
    <div data-consola-ajustes>
      <div className="plat-tapa">
        <div className="rotulo">Ajustes</div>
        <h1>¿Cómo está ajustado el sistema?</h1>
        <div className="cred">
          <span><b>Dónde se cambia</b> {ajustes?.donde ?? "Render › el servicio › Environment"}</span>
          <span><b>Desde aquí</b> sólo se leen</span>
        </div>
      </div>
      <p className="plat-nota">
        Cada valor es el que el sistema está usando ahora (el de por defecto si la variable no está puesta). Se cambian en
        Render, en las variables del servicio, y valen desde el reinicio que hace Render al guardarlas; el paso a paso de
        cada una está en <span className="cod">docs/operacion.md</span> (§1, §12, §13 y §15). De una clave secreta sólo se dice si
        está puesta.
      </p>
      {error && <div className="plat-aviso" role="alert">{error}</div>}
      {!ajustes && !error && <p className="plat-nota">Leyendo los ajustes…</p>}
      {grupos.map((g) => {
        const filas = ajustes!.ajustes.filter((a) => a.grupo === g);
        return (
          <section className="plat-cap" key={g} data-grupo-ajustes={g}>
            <div className="plat-cap-cab"><h2>{g}</h2><span className="der">{plural(filas.length, "ajuste", "ajustes")}</span></div>
            <div className="tabla-scroll">
              <table>
                <thead><tr><th>Ajuste</th><th>Vigente</th><th>Por defecto</th><th>Qué hace</th></tr></thead>
                <tbody>
                  {filas.map((a) => (
                    <tr key={a.variable} data-ajuste={a.variable}>
                      <td className="cod">{a.variable}</td>
                      <td style={{ fontWeight: 600 }}>
                        {a.variable === "PLAN_PRECIO_COP" && /^\d+$/.test(a.valor) ? `${plata(Number(a.valor))} al mes` : a.valor || SIN_DATO}
                      </td>
                      <td className="mut">{a.por_defecto ?? SIN_DATO}</td>
                      <td>{a.que}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
