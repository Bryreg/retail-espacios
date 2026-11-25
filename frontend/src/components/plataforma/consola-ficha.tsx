/* ============================================================================
   RECABRA · Plataforma — la ficha de un cliente (2026-11-24)

   Para responderle a un supermercado que escribe o llama («no me llegan los
   correos», «no puedo entrar», «no me deja hacer contratos», «¿qué pasó con mi
   cuenta?»): todo lo suyo junto, con las acciones a la mano.

     · Su cuenta: estado, ciclo de vida y uso — la MISMA fila de «Clientes»
       (`TablaEstados`), con Cambiar, Renombrar, Archivar, Reactivar, Pasar a
       base propia, Borrar y el reporte de transparencia.
     · Su plan y su historial — la misma tabla de «Cobros y planes»
       (`TablaPlanes`): Activar plan, Bajar a gratis, Pasar a pago sin pago.
     · Sus cobros — la misma fila de la cartera (`TablaCobros`): suscripción,
       emitir, cuentas de cobro y «Registrar pago».
     · Quiénes tienen acceso (cuántos, por rol), si su base responde, si tiene
       correos sin salir, sus pedidos de supresión y lo último que la
       plataforma hizo o miró de él.

   Lee `/clientes/{slug}/ficha`, que deja la línea «ficha» sólo en el reporte
   de transparencia de ESTE cliente, y no abre su base de negocio. Sus sedes y
   su ocupación salen de las métricas, que leen a todos: se piden con un botón.

     · Para asesorarlo (2026-11-25, `consola-asesoria.tsx`): dónde está, su
       lugar en la cola, lo que falta para asesorarlo y su última sesión, con
       lo que la consola ya tiene; sus hallazgos, sólo con «Leer sus
       hallazgos» (deja «detalle», como la sesión). Y los dos botones: la
       sesión y el informe para el cliente.
   ========================================================================== */

import { useCallback, useEffect, useState } from "react";
import { describeError } from "../../api/client";
import {
  getFichaCliente,
  type ClienteMetricas,
  type ClientePlataforma,
  type FichaCliente,
} from "../../api/plataforma";
import type { SolicitudSupresion } from "../../api/derechos";
import { TablaEstados, TablaSupresiones } from "./cartera-operativo";
import { TablaPlanes } from "./cartera-planes";
import { TablaCobros, mapaDeModos } from "./cartera-cobros";
import { ParaAsesorarlo } from "./consola-asesoria";
import type { FilaCola } from "./cartera-datos";
import { ESTADO_CUENTA_TXT, fechaCorta, num, pct, plata, plural, SIN_DATO } from "./formato";
import { etiquetaAccion } from "../../pages/ReportePlataforma";
import { diaEnColombia } from "../../utils/canon";
import { EstadoMarca } from "./graficos";

type TonoPregunta = "bien" | "mal" | "atencion";

/** Las cuatro preguntas de quien llama, cada una con su respuesta como
 *  estado: el tono (sí / no / atención), la palabra y el detalle corto. Son
 *  las MISMAS reglas que antes se escribían en párrafo; nada cambió de qué
 *  responde cada una. */
function preguntasDeLaFicha(ficha: FichaCliente): Array<{
  clave: string; pregunta: string; tono: TonoPregunta; palabra: string; detalle: string;
}> {
  const c = ficha.cliente;
  const p = ficha.personas;
  const nadie = p.duenos + p.administradores + p.trabajadores === 0;
  const acceso = nadie
    ? "No tiene ni una persona con acceso."
    : `Tienen acceso ${plural(p.duenos, "dueño", "dueños")}, ${plural(p.administradores, "administrador", "administradores")} y ${plural(p.trabajadores, "persona de la tienda", "personas de la tienda")}${
        p.invitaciones_pendientes > 0 ? `; ${plural(p.invitaciones_pendientes, "invitación espera", "invitaciones esperan")} a que la acepten` : ""
      }.`;
  const entrar: [TonoPregunta, string, string] = !c.activo
    ? ["mal", "No", "La cuenta está archivada. Se reactiva en «Su cuenta», abajo."]
    : c.estado === "suspendido"
      ? ["mal", "No", "La cuenta está suspendida. Se cambia en «Su cuenta», abajo."]
      : !ficha.base_responde
        ? ["mal", "Su base no responde", "Sus pedidos reciben «no disponible». Se reintenta sola; ver Sistema."]
        : c.estado === "solo_lectura"
          ? ["atencion", "Sí, en sólo lectura", "Ve todo y no guarda cambios."]
          : ["bien", "Sí", "La cuenta está activa y su base responde."];
  const pidio = ficha.plan.solicitudes.some((s) => s.estado === "pendiente");
  const contratos: [TonoPregunta, string, string] =
    ficha.plan.plan === "gratis"
      ? ["mal", "No", pidio
          ? "Está en plan gratis y pidió la activación. Se activa en «Su plan», abajo."
          : "Está en plan gratis (todo menos contratos y reservas). Se activa en «Su plan», abajo."]
      : c.estado === "solo_lectura" || c.estado === "suspendido"
        ? ["mal", "No", "No mientras su cuenta no esté activa."]
        : ["bien", "Sí", "Tiene el plan pago y la cuenta activa."];
  const correos: [TonoPregunta, string, string] = ficha.correos_sin_salir
    ? ["atencion", "Hay correos sin salir", "Se están reintentando solos. Si siguen sin salir, el proveedor de correo está rechazando el envío: ver Sistema."]
    : ["bien", "Sí", "No tiene correos esperando reintento: lo que mandó RECABRA salió. Si no lo ve, que revise el correo no deseado."];
  const cobro = ficha.cobro;
  const debe: [TonoPregunta, string, string] =
    !cobro || cobro.exento
      ? ["bien", "No", "No tiene suscripción: no se le cobra."]
      : cobro.dias_atraso !== null
        ? ["mal", "Sí", `${plata(cobro.saldo_pendiente_cop)} con ${plural(cobro.dias_atraso, "día", "días")} de atraso.`]
        : ["bien", "No", cobro.proxima_factura
            ? `Está al día; la próxima cuenta vence el ${fechaCorta(cobro.proxima_factura.vence_el)}.`
            : "Está al día."];
  return [
    { clave: "entrar", pregunta: "¿Puede entrar?", tono: entrar[0], palabra: entrar[1], detalle: `${entrar[2]} ${acceso}` },
    { clave: "contratos", pregunta: "¿Puede hacer contratos?", tono: contratos[0], palabra: contratos[1], detalle: contratos[2] },
    { clave: "correos", pregunta: "¿Le llegan los correos?", tono: correos[0], palabra: correos[1], detalle: correos[2] },
    { clave: "debe", pregunta: "¿Debe algo?", tono: debe[0], palabra: debe[1], detalle: debe[2] },
  ];
}

function Bloque({ id, titulo, der, children }: { id: string; titulo: string; der?: string; children: React.ReactNode }) {
  return (
    <section className="plat-cap" id={id}>
      <div className="plat-cap-cab">
        <h2>{titulo}</h2>
        {der && <span className="der">{der}</span>}
      </div>
      {children}
    </section>
  );
}

export function FichaDelCliente({
  slug,
  volver,
  onVolver,
  metricasDelCliente,
  metricasPedidas,
  onPedirMetricas,
  onCambioEnLaLista,
  onBorrado,
  enlaceReporte,
  abrirSesion,
  abrirInforme,
  periodo,
  enLaCola,
  totalCola,
}: {
  slug: string;
  /** A dónde lleva «← Volver» (el nombre de la pestaña de la que se vino). */
  volver: string;
  onVolver: () => void;
  /** La fila de este cliente en las métricas del periodo, si ya se leyeron. */
  metricasDelCliente: ClienteMetricas | null;
  metricasPedidas: boolean;
  onPedirMetricas: () => void;
  /** Cambió su fila de estado: la lista de «Clientes» se entera. */
  onCambioEnLaLista: (slug: string, patch: Partial<ClientePlataforma>) => void;
  onBorrado: (slug: string) => void;
  enlaceReporte: (slug: string) => void;
  abrirSesion: (slug: string) => void;
  abrirInforme: (slug: string) => void;
  /** El periodo de la consola: el de la sesión, el informe y los hallazgos. */
  periodo: string;
  enLaCola: { fila: FilaCola; puesto: number } | null;
  totalCola: number;
}) {
  const [ficha, setFicha] = useState<FichaCliente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [editando, setEditando] = useState<string | null>(null);
  const [supresiones, setSupresiones] = useState<SolicitudSupresion[] | null>(null);

  useEffect(() => {
    let vivo = true;
    setError(null);
    getFichaCliente(slug)
      .then((f) => {
        if (!vivo) return;
        setFicha(f);
        setSupresiones(f.supresiones);
      })
      .catch((err) => {
        if (vivo) setError(describeError(err, "No se pudo leer la ficha del cliente."));
      });
    return () => {
      vivo = false;
    };
  }, [slug, vuelta]);
  const releer = useCallback(() => setVuelta((n) => n + 1), []);

  const cabecera = (
    <button type="button" className="plat-btn mini" onClick={onVolver} data-volver>
      ← Volver a {volver}
    </button>
  );

  if (error) return <>{cabecera}<div className="plat-aviso" role="alert" style={{ marginTop: "var(--s3)" }}>{error}</div></>;
  if (!ficha) return <>{cabecera}<p className="plat-nota">Abriendo la ficha…</p></>;

  const c = ficha.cliente;
  const p = ficha.personas;
  const m = metricasDelCliente?.metricas ?? null;
  const planTexto =
    ficha.plan.plan === "gratis" ? "plan gratis" : ficha.plan.fila?.sin_fila ? "completo (de antes)" : "plan pago";
  const cartera = ficha.cobro
    ? { hoy: ficha.hoy, cobranza_automatica: ficha.cobranza_automatica, clientes: [ficha.cobro] }
    : null;

  return (
    <div data-ficha-cliente={c.slug}>
      {cabecera}
      <div className="plat-tapa" style={{ marginTop: "var(--s4)" }}>
        <div className="rotulo">Ficha del cliente</div>
        <h1>{c.nombre}</h1>
        <div className="cred">
          <span><b>Código</b> <span className="cod">{c.slug}</span></span>
          <span><b>Cuenta</b> {c.activo ? ESTADO_CUENTA_TXT[c.estado] ?? c.estado : "archivada"}</span>
          <span><b>Plan</b> {planTexto}</span>
          <span><b>Alta</b> {c.alta ? fechaCorta(c.alta) : SIN_DATO}</span>
          <span><b>Último ingreso</b> {c.ultimo_ingreso ? fechaCorta(c.ultimo_ingreso) : "nadie entró todavía"}</span>
        </div>
      </div>

      {/* Lo que se le contesta primero a quien llama: cuatro preguntas, cada
          una con su respuesta como estado (forma + palabra + tono) y la
          explicación corta debajo (2026-11-25; antes, cuatro párrafos). */}
      <div className="plat-bloque" data-ficha-resumen>
        <div className="plat-preguntas">
          {preguntasDeLaFicha(ficha).map((q) => (
            <div key={q.clave} className="plat-pregunta" data-tono={q.tono} data-pregunta={q.clave}>
              <div className="q">{q.pregunta}</div>
              <EstadoMarca tono={q.tono} palabra={q.palabra} />
              <div className="d">{q.detalle}</div>
            </div>
          ))}
        </div>
      </div>

      <ParaAsesorarlo
        ficha={ficha}
        periodo={periodo}
        metricasDelCliente={metricasDelCliente}
        enLaCola={enLaCola}
        totalCola={totalCola}
        cifrasPedidas={metricasPedidas}
        onPedirCifras={onPedirMetricas}
        abrirSesion={abrirSesion}
        abrirInforme={abrirInforme}
      />

      <Bloque id="f-cuenta" titulo="Su cuenta" der="estado, ciclo de vida y uso">
        <TablaEstados
          clientes={[c]}
          modos={mapaDeModos(cartera)}
          error={null}
          abierto={editando}
          onAbrir={setEditando}
          onGuardado={(s, patch) => {
            setFicha((f) => (f ? { ...f, cliente: { ...f.cliente, ...patch } } : f));
            onCambioEnLaLista(s, patch);
          }}
          onBorrado={(s) => {
            onBorrado(s);
            onVolver();
          }}
          onCicloCambiado={releer}
          enlaceReporte={enlaceReporte}
        />
        <p className="plat-nota">
          Cambiar el estado corta o restringe el servicio de inmediato; el motivo lo lee la dueña. Archivar se deshace;
          borrar no.
        </p>
      </Bloque>

      <Bloque id="f-plan" titulo="Su plan" der={planTexto}>
        {ficha.plan.fila ? (
          <TablaPlanes
            planes={{ clientes: [ficha.plan.fila], solicitudes: ficha.plan.solicitudes, precio: ficha.plan.precio }}
            error={null}
            onCambio={releer}
            onSuscripcion={releer}
            deUnCliente
          />
        ) : (
          <p className="plat-nota">Sin datos del plan.</p>
        )}
        {ficha.plan.historial.length > 0 && (
          <>
            <div className="plat-fig-tit" style={{ marginTop: "var(--s3)" }}>
              Lo que cambió del plan · {plural(ficha.plan.historial.length, "cambio", "cambios")}
            </div>
            <div className="tabla-scroll">
              <table>
                <thead><tr><th>Cuándo</th><th>De</th><th>A</th><th>Por qué</th><th>Quién</th></tr></thead>
                <tbody>
                  {ficha.plan.historial.map((h) => (
                    <tr key={h.id}>
                      <td className="cod">{h.en ? diaEnColombia(h.en) : SIN_DATO}</td>
                      <td>{h.de}</td>
                      <td>{h.a}</td>
                      <td>{[h.motivo, h.referencia_pago ? `ref. ${h.referencia_pago}` : null].filter(Boolean).join(" · ") || SIN_DATO}</td>
                      <td className="cod">{h.actor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Bloque>

      <Bloque id="f-cobros" titulo="Sus cobros" der={ficha.cobro?.exento ? "exento" : ficha.cobro?.suscripcion ? "con suscripción" : SIN_DATO}>
        <TablaCobros cartera={cartera} error={null} onCambio={releer} onEstadoMovido={onCambioEnLaLista} sinEnsayo />
      </Bloque>

      <Bloque id="f-uso" titulo="Su uso" der="sedes, personas y espacios">
        <div className="plat-bloque">
          <div className="plat-kpis plat-vistazo" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
            <div className="plat-kpi">
              <div className="et">Personas con acceso</div>
              <div className="v">{p.duenos + p.administradores + p.trabajadores}</div>
              <div className="c">{`${p.duenos} dueño · ${p.administradores} admin. · ${p.trabajadores} de la tienda`}</div>
            </div>
            <div className="plat-kpi">
              <div className="et">Días sin ingreso</div>
              <div className="v">{c.dias_sin_ingreso ?? SIN_DATO}</div>
              <div className="c">{c.sin_uso ? "sin uso" : "en uso"}{c.archivar_desde ? ` · avisado: se elimina el ${fechaCorta(c.archivar_desde)}` : ""}</div>
            </div>
            <div className="plat-kpi">
              <div className="et">Sedes con plano · espacios</div>
              <div className="v">{m ? `${m.sedes_con_plano} · ${num(m.espacios_comercializables)}` : SIN_DATO}</div>
              <div className="c">{m ? `${pct(m.ocupacion_pct)} de ocupación` : metricasDelCliente?.error ? "su base no se dejó leer" : "sin leer"}</div>
            </div>
            <div className="plat-kpi">
              <div className="et">Ingreso contratado del mes</div>
              <div className="v">{m ? plata(m.ingreso_contratado_mes) : SIN_DATO}</div>
              <div className="c">{m ? `${m.usuarios_con_cuenta} con cuenta` : ""}</div>
            </div>
          </div>
          {!m && (
            <p className="plat-nota" style={{ margin: 0 }}>
              {metricasPedidas
                ? "Leyendo las cifras de los supermercados…"
                : "Sus sedes, espacios e ingreso se leen con «Leer sus cifras», en «Para asesorarlo»."}
            </p>
          )}
        </div>
      </Bloque>

      <Bloque id="f-paso" titulo="Lo último que pasó" der={`últimos ${ficha.historia.dias} días`}>
        <ul className="plat-lista-hoy">
          <li>
            Su base {ficha.base_responde ? "responde" : <b>no responde</b>}; {ficha.correos_sin_salir ? <b>tiene correos sin salir</b> : "no tiene correos sin salir"}.
          </li>
        </ul>
        {ficha.historia.lineas.length === 0 ? (
          <p className="plat-nota">La plataforma no hizo ni miró nada de este cliente en estos días.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead><tr><th>Día</th><th>Qué hizo la plataforma</th><th>Quién</th></tr></thead>
              <tbody>
                {ficha.historia.lineas.map((l, i) => (
                  <tr key={`${l.fecha}-${l.accion}-${i}`}>
                    <td className="cod">{l.fecha}</td>
                    <td>{etiquetaAccion(l.accion)}</td>
                    <td className="cod">{l.operador}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="plat-nota">
          {plural(ficha.historia.total, "línea", "líneas")} en total, del registro de RECABRA: el cliente ya no lo ve en su
          reporte de transparencia (decisión del 2026-11-25). Todos los accesos, por operador, en el{" "}
          <button type="button" className="plat-enlace" onClick={() => enlaceReporte(c.slug)}>reporte en modo operador</button>.
          Lo que pasa adentro del supermercado (contratos, montajes) está en su propia bitácora, que sólo ve él.
        </p>
        {supresiones && supresiones.length > 0 && (
          <>
            <div className="plat-fig-tit">Sus pedidos de supresión · {plural(supresiones.length, "pedido", "pedidos")}</div>
            <TablaSupresiones filas={supresiones} error={null} setFilas={setSupresiones} />
          </>
        )}
      </Bloque>
    </div>
  );
}
