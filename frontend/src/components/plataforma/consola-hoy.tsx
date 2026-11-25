/* ============================================================================
   RECABRA · Plataforma — «Hoy»: lo que pide atención (2026-11-24)

   La entrada de la consola. Arriba, cómo está el sistema de un vistazo; abajo,
   lo que espera una acción de la operadora, EN EL ORDEN EN QUE SE ATIENDE:

     1. lo que está fallando (bases que no responden, correos que no salen,
        la última vuelta de mantenimiento, el disco de la base);
     2. quién pidió activar el plan;
     3. los pagos: cuentas de cobro vencidas o por vencer;
     4. a quién llamar hoy (2026-11-25): las llamadas urgentes de la cola de
        Asesoría, con su motivo —la MISMA cola y la misma regla, sin el
        amarillo, que es de la cola—;
     5. los pedidos de supresión de datos;
     6. las altas que quedaron en lista de espera;
     7. las cuentas sin uso.

   Cada cosa se resuelve AQUÍ, con las mismas tablas y ventanas de siempre
   (`TablaPlanes`, `TablaCobros`, `TablaSupresiones`, `PanelCapacidad`): no se
   copió un formulario. Lo de un cliente lleva a su ficha.

   Lo que lee: `/pendientes` (activaciones y cobros, una lectura que deja la
   línea «pendientes» en la transparencia de todos), `/salud` (no deja línea),
   y la lista de clientes y de supresiones que la consola ya tiene. La cola
   necesita las cifras de todos (`/metricas` y `/adopcion`, que dejan su línea
   en el reporte de cada uno): si la consola todavía no las leyó, se piden con
   «Armar la lista de llamadas», nunca solas al entrar.
   ========================================================================== */

import type { ClientePlataforma, PendientesDeHoy, SaludPlataforma } from "../../api/plataforma";
import type { SolicitudSupresion } from "../../api/derechos";
import { PanelCapacidad, TablaSupresiones } from "./cartera-operativo";
import { TablaPlanes } from "./cartera-planes";
import { TablaCobros } from "./cartera-cobros";
import { fechaCorta, plural, SIN_DATO } from "./formato";
import { urgentes, type FilaCola } from "./cartera-datos";

/** Cuántas llamadas de la cola se muestran en «Hoy»; el resto, en Asesoría. */
const LLAMADAS_EN_HOY = 5;

/** Cuántas cosas piden atención: lo que dice el menú al lado de «Hoy». */
export function cuantasPendientes(
  pendientes: PendientesDeHoy | null,
  salud: SaludPlataforma | null,
  supresiones: SolicitudSupresion[] | null,
): number | null {
  if (!pendientes || !salud || !supresiones) return null;
  return (
    pendientes.solicitudes.length +
    pendientes.cobros.length +
    supresiones.filter((s) => s.estado === "pendiente").length +
    salud.altas_en_espera.length +
    salud.clientes_degradados.length +
    (salud.clientes_con_correos_pendientes?.length ?? 0)
  );
}

function Seccion({ id, numero, titulo, cuenta, children }: {
  id: string; numero: string; titulo: string; cuenta: string; children: React.ReactNode;
}) {
  return (
    <section className="plat-cap" id={id} data-hoy={id}>
      <div className="plat-cap-cab">
        <span className="num">{numero}</span>
        <h2>{titulo}</h2>
        <span className="der">{cuenta}</span>
      </div>
      {children}
    </section>
  );
}

const haceCuanto = (iso: string | undefined): string => {
  if (!iso) return SIN_DATO;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return SIN_DATO;
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 60) return min <= 1 ? "hace un momento" : `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
};

export function Hoy({
  pendientes,
  pendientesError,
  salud,
  saludError,
  clientes,
  supresiones,
  supresionesError,
  setSupresiones,
  onRecargar,
  onEstadoMovido,
  onFicha,
  irA,
  cola = null,
  cifrasPedidas = false,
  cifrasError = null,
  onPedirCifras = () => undefined,
  abrirSesion = () => undefined,
}: {
  pendientes: PendientesDeHoy | null;
  pendientesError: string | null;
  salud: SaludPlataforma | null;
  saludError: string | null;
  clientes: ClientePlataforma[] | null;
  supresiones: SolicitudSupresion[] | null;
  supresionesError: string | null;
  setSupresiones: React.Dispatch<React.SetStateAction<SolicitudSupresion[] | null>>;
  /** Se resolvió algo de «Hoy»: se vuelve a leer lo pendiente. */
  onRecargar: () => void;
  onEstadoMovido: (slug: string, patch: Partial<ClientePlataforma>) => void;
  onFicha: (slug: string) => void;
  irA: (ver: "sistema" | "clientes" | "datos" | "asesoria") => void;
  /** La cola de llamadas, si las cifras ya se leyeron. */
  cola?: FilaCola[] | null;
  cifrasPedidas?: boolean;
  cifrasError?: string | null;
  onPedirCifras?: () => void;
  abrirSesion?: (slug: string) => void;
}) {
  const llamadas = cola ? urgentes(cola) : [];
  const nombre = (slug: string) => clientes?.find((c) => c.slug === slug)?.nombre ?? slug;
  const activos = clientes?.filter((c) => c.activo) ?? null;
  const sinUso = (clientes ?? []).filter((c) => c.sin_uso);
  const degradados = salud?.clientes_degradados ?? [];
  const conCorreos = salud?.clientes_con_correos_pendientes ?? [];
  const mant = salud?.ultimo_mantenimiento ?? null;
  const base = salud?.base ?? null;
  const supPendientes = (supresiones ?? []).filter((s) => s.estado === "pendiente");
  const total = cuantasPendientes(pendientes, salud, supresiones);
  const hoyTexto = pendientes ? fechaCorta(pendientes.hoy) : SIN_DATO;

  const fallas: Array<{ clave: string; texto: React.ReactNode }> = [];
  degradados.forEach((slug) =>
    fallas.push({
      clave: `base-${slug}`,
      texto: (
        <>
          La base de <BotonFicha slug={slug} nombre={nombre(slug)} onFicha={onFicha} /> no responde: sus pedidos reciben
          «no disponible». Se reintenta sola cada minuto y en cada mantenimiento.
        </>
      ),
    })
  );
  conCorreos.forEach((slug) =>
    fallas.push({
      clave: `correo-${slug}`,
      texto: (
        <>
          <BotonFicha slug={slug} nombre={nombre(slug)} onFicha={onFicha} /> tiene correos que no salieron. Se reintentan
          solos (5 min, 30 min, 2 h…); si el proveedor de correo rechaza la clave, se arregla en Render.
        </>
      ),
    })
  );
  if (mant && mant.con_falla > 0)
    fallas.push({
      clave: "mant",
      texto: <>La última vuelta de mantenimiento falló en {plural(mant.con_falla, "supermercado", "supermercados")}: el detalle está en el registro de Render.</>,
    });
  if (base?.alerta)
    fallas.push({
      clave: "base",
      texto: <>La base ocupa {Math.round(base.uso * 100)} % de su cuota ({base.mb.toLocaleString("es-CO")} de {base.cuota_mb.toLocaleString("es-CO")} MB): ver Sistema.</>,
    });

  return (
    <div data-consola-hoy>
      <div className="plat-tapa">
        <div className="rotulo">Hoy · {hoyTexto}</div>
        <h1>¿Qué pide atención hoy?</h1>
        <div className="cred">
          <span>
            <b>Pendiente</b> {total === null ? "cargando…" : total === 0 ? "nada" : plural(total, "cosa", "cosas")}
          </span>
          <span>
            <b>Orden</b> lo que falla, quién pide activar, los pagos, a quién llamar, los datos personales, las altas y las
            cuentas sin uso
          </span>
        </div>
      </div>

      {/* El vistazo: cómo está el sistema hoy. */}
      <div className="plat-bloque">
        <div className="plat-kpis plat-vistazo" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
          <div className="plat-kpi">
            <div className="et">Clientes activos</div>
            <div className="v">{activos ? activos.length : SIN_DATO}</div>
            <div className="c">
              {clientes ? `${plural(clientes.length - (activos?.length ?? 0), "archivado", "archivados")} · ${sinUso.length} sin uso` : SIN_DATO}
            </div>
          </div>
          <div className="plat-kpi">
            <div className="et">Pagos que piden atención</div>
            <div className="v">{pendientes ? pendientes.cobros.length : SIN_DATO}</div>
            <div className="c">
              {pendientes
                ? `${pendientes.cobros.filter((c) => c.dias_atraso !== null).length} con atraso · ${plural(pendientes.solicitudes.length, "pide", "piden")} activar`
                : SIN_DATO}
            </div>
          </div>
          <div className="plat-kpi">
            <div className="et">El sistema</div>
            <div className="v">{salud ? (degradados.length === 0 && conCorreos.length === 0 ? "en orden" : "con fallas") : SIN_DATO}</div>
            <div className="c">
              {salud
                ? `${plural(degradados.length, "base sin responder", "bases sin responder")} · ${plural(conCorreos.length, "cliente", "clientes")} con correos sin salir`
                : SIN_DATO}
            </div>
          </div>
          <div className="plat-kpi">
            <div className="et">Mantenimiento y base</div>
            <div className="v">{mant ? haceCuanto(mant.terminado) : SIN_DATO}</div>
            <div className="c">
              {base ? `la base ocupa ${base.mb.toLocaleString("es-CO")} de ${base.cuota_mb.toLocaleString("es-CO")} MB` : "sin medición de la base"}
              {mant ? ` · la última vuelta tardó ${mant.segundos.toLocaleString("es-CO")} s` : " · sin vuelta desde el último arranque"}
            </div>
          </div>
        </div>
        <p className="plat-nota" style={{ margin: 0 }}>
          El respaldo nocturno no pasa por esta pantalla: se ve en GitHub, Actions › «Respaldo nocturno».{" "}
          <button type="button" className="plat-enlace" onClick={() => irA("sistema")}>Ver el sistema</button>
        </p>
      </div>

      {pendientesError && <div className="plat-aviso" role="alert"><span className="rotulo">No se pudo leer lo pendiente</span>{pendientesError}</div>}
      {saludError && <div className="plat-aviso" role="alert"><span className="rotulo">No se pudo leer cómo está el sistema</span>{saludError}</div>}

      <Seccion id="h-fallas" numero="1" titulo="Lo que está fallando" cuenta={salud ? plural(fallas.length, "aviso", "avisos") : SIN_DATO}>
        {!salud ? (
          <p className="plat-nota">Leyendo cómo está el sistema…</p>
        ) : fallas.length === 0 ? (
          <p className="plat-nota">Nada falla: todas las bases responden y no hay correos esperando reintento.</p>
        ) : (
          <ul className="plat-lista-hoy">
            {fallas.map((f) => <li key={f.clave}>{f.texto}</li>)}
          </ul>
        )}
      </Seccion>

      <Seccion id="h-activar" numero="2" titulo="Piden activar el plan" cuenta={pendientes ? plural(pendientes.solicitudes.length, "pedido", "pedidos") : SIN_DATO}>
        {pendientes && pendientes.solicitudes.length === 0 ? (
          <p className="plat-nota">Nadie está esperando la activación.</p>
        ) : (
          <>
            <TablaPlanes
              planes={pendientes ? { clientes: pendientes.planes, solicitudes: pendientes.solicitudes, precio: pendientes.precio } : null}
              error={pendientesError}
              onCambio={onRecargar}
              onSuscripcion={() => undefined}
              soloSolicitudes
            />
            <p className="plat-nota">
              Cuando entra la transferencia, <b>Activar plan</b> registra la suscripción y lo pasa a pago en un paso; al
              dueño le llega «Su plan de RECABRA está activo».
            </p>
          </>
        )}
      </Seccion>

      <Seccion id="h-pagos" numero="3" titulo="Pagos por registrar y cuentas vencidas" cuenta={pendientes ? plural(pendientes.cobros.length, "cliente", "clientes") : SIN_DATO}>
        {pendientes && pendientes.cobros.length === 0 ? (
          <p className="plat-nota">
            Nadie debe ni tiene una cuenta de cobro que venza en los próximos {pendientes.dias_por_vencer} días.
          </p>
        ) : (
          <>
            <TablaCobros
              cartera={pendientes ? { hoy: pendientes.hoy, cobranza_automatica: pendientes.cobranza_automatica, clientes: pendientes.cobros } : null}
              error={pendientesError}
              onCambio={onRecargar}
              onEstadoMovido={onEstadoMovido}
              sinEnsayo
            />
            <p className="plat-nota">
              Están los que deben, los que tienen una cuenta que vence en los próximos{" "}
              {pendientes?.dias_por_vencer ?? 5} días y aquellos cuyo estado de cuenta no es el que corresponde por lo que
              deben. «Cuentas de cobro» abre sus cuentas con «Registrar pago».
            </p>
          </>
        )}
      </Seccion>

      <Seccion
        id="h-llamar"
        numero="4"
        titulo="A quién llamar hoy"
        cuenta={cola ? plural(llamadas.length, "llamada", "llamadas") : SIN_DATO}
      >
        {cifrasError ? (
          <div className="plat-aviso" role="alert">
            <span className="rotulo">No se pudieron leer las cifras</span>
            {cifrasError}
          </div>
        ) : !cola ? (
          <p className="plat-nota">
            {cifrasPedidas ? (
              "Leyendo las cifras de los supermercados…"
            ) : (
              <>
                La lista sale de la cola de llamadas, que lee las cifras de todos los supermercados: deja una línea en el
                reporte de transparencia de cada uno, la misma que Asesoría y el Informe.{" "}
                <button type="button" className="plat-btn mini" onClick={onPedirCifras} data-armar-llamadas>
                  Armar la lista de llamadas
                </button>
              </>
            )}
          </p>
        ) : llamadas.length === 0 ? (
          <p className="plat-nota">
            Nadie necesita una llamada esta semana: ningún cliente está sin leer, sin uso con contratos ni cobra por debajo
            de su tarifa.
          </p>
        ) : (
          <ul className="plat-lista-hoy">
            {llamadas.slice(0, LLAMADAS_EN_HOY).map((f) => (
              <li key={f.slug} data-llamar={f.slug}>
                <BotonFicha slug={f.slug} nombre={f.nombre} onFicha={onFicha} />{" "}
                <span className={`plat-chip plat-chip--${f.enfasis}`}>{f.palabra}</span> · {f.razon}
                {f.plata.valor !== null ? <> <b>{f.plata.texto}</b> {f.plata.sub}</> : null}{" "}·{" "}
                {f.accion === "sesion" ? (
                  <button type="button" className="plat-enlace" onClick={() => abrirSesion(f.slug)}>
                    Abrir la sesión
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="plat-nota">
          {cola && llamadas.length > LLAMADAS_EN_HOY ? `Se ven ${LLAMADAS_EN_HOY} de ${llamadas.length}. ` : ""}
          Es la cola de Asesoría con su regla: primero lo que no se puede ver, después el dinero que se puede ir este mes,
          después el que no está entrando.{" "}
          <button type="button" className="plat-enlace" onClick={() => irA("asesoria")}>
            Ver la cola entera
          </button>
        </p>
      </Seccion>

      <Seccion id="h-datos" numero="5" titulo="Pedidos de supresión de datos" cuenta={supresiones ? plural(supPendientes.length, "pendiente", "pendientes") : SIN_DATO}>
        {supresiones && supPendientes.length === 0 ? (
          <p className="plat-nota">
            No hay pedidos de supresión pendientes. Si una persona escribe pidiendo sus datos o que se borren, se atiende en{" "}
            <button type="button" className="plat-enlace" onClick={() => irA("datos")}>Datos personales</button>.
          </p>
        ) : (
          <>
            <TablaSupresiones
              filas={supresiones ? supPendientes : null}
              error={supresionesError}
              setFilas={(cambio) =>
                setSupresiones((prev) => {
                  if (!prev) return prev;
                  const nuevas = typeof cambio === "function" ? cambio(prev.filter((s) => s.estado === "pendiente")) : cambio;
                  const porId = new Map((nuevas ?? []).map((s) => [s.id, s]));
                  return prev.map((s) => porId.get(s.id) ?? s);
                })
              }
            />
            <p className="plat-nota">
              Se contesta en 10 días hábiles (consulta) o 15 (reclamo), Ley 1581. Marcarla atendida no borra nada.
            </p>
          </>
        )}
      </Seccion>

      <Seccion id="h-altas" numero="6" titulo="Altas en lista de espera" cuenta={salud ? plural(salud.altas_en_espera.length, "en espera", "en espera") : SIN_DATO}>
        {salud && salud.altas_en_espera.length === 0 ? (
          <p className="plat-nota">Nadie quedó en lista de espera.</p>
        ) : (
          <>
            <PanelCapacidad salud={salud} error={saludError} />
            <p className="plat-nota">
              Para habilitarla, la persona vuelve a intentarlo al día siguiente, o se sube el tope en Render (
              <span className="cod">ALTAS_POR_DIA</span>, <span className="cod">ALTAS_POR_IP_DIA</span>) y se le avisa.
            </p>
          </>
        )}
      </Seccion>

      <Seccion id="h-sin-uso" numero="7" titulo="Cuentas sin uso" cuenta={clientes ? plural(sinUso.length, "cuenta", "cuentas") : SIN_DATO}>
        {clientes && sinUso.length === 0 ? (
          <p className="plat-nota">Todas las cuentas activas tuvieron un ingreso en los últimos días.</p>
        ) : (
          <ul className="plat-lista-hoy">
            {sinUso.map((c) => (
              <li key={c.slug} data-sin-uso={c.slug}>
                <BotonFicha slug={c.slug} nombre={c.nombre} onFicha={onFicha} /> ·{" "}
                {c.ultimo_ingreso ? `último ingreso el ${fechaCorta(c.ultimo_ingreso)}` : "nadie entró todavía"}
                {c.dias_sin_ingreso !== null ? ` (${plural(c.dias_sin_ingreso, "día", "días")})` : ""}
                {c.archivar_desde ? ` · avisado: se elimina el ${fechaCorta(c.archivar_desde)}` : ""}
              </li>
            ))}
          </ul>
        )}
        <p className="plat-nota">
          Una cuenta del plan gratis sin uso recibe un aviso y se elimina sólo con <span className="cod">ELIMINAR_INACTIVAS</span>{" "}
          prendido (ver Ajustes); apagado, el mantenimiento sólo ensaya. Para hablar con el cliente antes, abre su ficha.
        </p>
      </Seccion>
    </div>
  );
}

function BotonFicha({ slug, nombre, onFicha }: { slug: string; nombre: string; onFicha: (slug: string) => void }) {
  return (
    <button type="button" className="plat-enlace" onClick={() => onFicha(slug)} data-abrir-ficha={slug}>
      {nombre}
    </button>
  );
}
