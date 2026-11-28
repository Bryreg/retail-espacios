import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, X } from "lucide-react";
import { describeError } from "../../api/client";
import { pagarSedeEnLinea, pedirSede, type SedesDeMiPlan } from "../../api/sedesDelPlan";
import { useAuthStore } from "../../store/authStore";
import { usePlanStore } from "../../store/planStore";
import { useModalAbierto } from "../../tema";
import { pesos } from "../../utils/indicadores";
import { fechaLarga, hoyPagas, primeroDelMesSiguiente, reglaDelMes } from "../../utils/cobroPorSede";
import { leerSedes } from "./usePlan";
import "../../plan.css";

/**
 * «Agregar la sede NORTE a tu plan» (el cobro por sede, 2026-11-27, dibujos 2a,
 * 2b y 3a aprobados por el dueño, con el mes calendario).
 *
 * Se abre cuando se quiere guardar un contrato, una reserva o un planograma de
 * una sede que no está en el plan: Contratos y Planogramas preguntan ANTES de
 * mandar (`sedeSinPagar`), y el interceptor de `api/client.ts` lo abre ante el
 * 402 con `X-Plan: sede` desde cualquier otra pantalla. Va ENCIMA: lo armado
 * sigue ahí al cerrarlo. En plan gratis, con la regla, es la activación: la
 * sede desde la que se activa.
 *
 * Quién ve qué lo manda el servidor (`GET /clientes/mi-plan/sedes`): el dueño,
 * el precio de hoy por cada camino y los botones; el administrador, que no
 * está en el plan y a quién pedírselo, sin montos ni botón; el trabajador del
 * equipo, que se lo pida a quien administra.
 *
 * **Pagar en línea abre el pago en OTRA pestaña** (el de «Activar el plan» se
 * va de la página): así lo armado no se pierde. Esta ventana pregunta cada 3 s
 * hasta que la sede está en el plan y dice «vuelve a tocar Guardar».
 */
export default function AgregarSede({ sede, onCerrar, onVerSedes }: {
  sede: string;
  onCerrar: () => void;
  /** Lleva a Ajustes › Cuenta › Suscripción (y cierra esto). */
  onVerSedes?: () => void;
}) {
  useModalAbierto();
  const titulo = useId();
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const salida = useRef<HTMLButtonElement>(null);
  const token = useAuthStore((s) => s.token);
  const rol = useAuthStore((s) => s.role);
  const guardado = usePlanStore((s) => (s.deSedes === token ? s.sedes : null));
  const [datos, setDatos] = useState<SedesDeMiPlan | null>(guardado);
  const [leyendo, setLeyendo] = useState(true);
  const [pidiendo, setPidiendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    void leerSedes().then((d) => { if (vivo) { if (d) setDatos(d); setLeyendo(false); } });
    return () => { vivo = false; };
  }, []);

  // Con el pago abierto en otra pestaña: se pregunta hasta que la sede entra.
  useEffect(() => {
    if (!esperando) return;
    const id = window.setInterval(() => {
      void leerSedes().then((d) => { if (d) setDatos(d); });
    }, 3000);
    return () => window.clearInterval(id);
  }, [esperando]);

  useEffect(() => {
    const app = document.getElementById("root");
    const antes = document.activeElement as HTMLElement | null;
    app?.setAttribute("inert", "");
    cerrar.current?.focus();
    return () => {
      app?.removeAttribute("inert");
      if (antes && document.contains(antes)) antes.focus();
    };
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [onCerrar]);

  const teclado = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const focos = [...(caja.current?.querySelectorAll<HTMLElement>("button:not(:disabled), [href], [tabindex]:not([tabindex='-1'])") ?? [])];
    if (focos.length === 0) return;
    const primero = focos[0], ultimo = focos[focos.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  };

  async function pedir(cotizacion: boolean) {
    if (pidiendo) return;
    setPidiendo(true);
    setError("");
    try {
      const nuevo = await pedirSede(sede, cotizacion);
      setDatos(nuevo);
      usePlanStore.getState().setSedes(nuevo, useAuthStore.getState().token);
      window.setTimeout(() => salida.current?.focus(), 0);
    } catch (e) {
      setError(describeError(e, "No se pudo enviar el pedido. Prueba de nuevo en un rato."));
    } finally {
      setPidiendo(false);
    }
  }

  async function pagar() {
    if (pagando) return;
    setPagando(true);
    setError("");
    // La pestaña se abre YA (dentro del toque: si no, el navegador la bloquea)
    // y después se le da la dirección firmada del checkout de Wompi.
    const pestana = window.open("", "_blank");
    try {
      const { url } = await pagarSedeEnLinea(sede);
      if (!/^https:\/\/checkout\.wompi\.co\//.test(url)) throw new Error("La dirección del pago no es la de Wompi.");
      if (pestana) {
        pestana.opener = null;
        pestana.location.href = url;
      } else {
        window.location.assign(url);
        return;
      }
      setEsperando(true);
    } catch (e) {
      pestana?.close();
      setError(describeError(e, "No se pudo abrir el pago en línea. Prueba de nuevo en un rato."));
    } finally {
      setPagando(false);
    }
  }

  const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
  const fila = datos?.sedes?.find((s) => s.sede === sede);
  const yaEsta = !!fila?.en_plan;
  const esDueno = !!datos?.agregar || !!datos?.proxima;
  const precio = datos?.agregar ?? null;
  const pendiente = datos?.pendientes?.find((p) => p.sede === sede) ?? null;
  const gratis = datos?.plan === "gratis";
  const hoy = datos?.hoy ?? "";
  const fin = datos?.fin_de_mes ?? "";
  const mitad = !!precio?.mitad;
  const esEjemplo = !!datos?.sede_de_ejemplo && sede === datos.sede_de_ejemplo;
  const tituloTxt = esEjemplo
    ? "La sede de ejemplo es para practicar"
    : yaEsta
    ? `${sede} ya está en tu plan`
    : !esDueno
      ? `${sede} no está en el plan`
      : gratis ? `Activar el plan con la sede ${sede}` : `Agregar la sede ${sede} a tu plan`;
  const aQuien = datos?.duenos && datos.duenos.length > 0 ? ` (${datos.duenos.join(", ")})` : "";

  return createPortal(
    <div className="plan-fondo" data-capa-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={caja} className="plan-dialogo sede-dialogo" role="dialog" aria-modal="true" aria-labelledby={titulo}
        onKeyDown={teclado} data-agregar-sede={sede} data-rol={esDueno ? "duenio" : rol === "admin" ? "admin" : "equipo"}>
        <header>
          <h2 id={titulo}>{tituloTxt}</h2>
          <button ref={cerrar} type="button" className="plan-cerrar" aria-label="Cerrar" onClick={onCerrar}>
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </header>

        {esEjemplo ? (
          <p data-sede-de-ejemplo>
            En la sede de ejemplo no se guardan contratos, reservas ni planogramas nuevos, y no se agrega al plan.{" "}
            <b>Lo que armaste no se pierde</b>: cierra esta ventana y lo encuentras como lo dejaste. Para trabajar de
            verdad, usa una sede propia. La sede de ejemplo se puede borrar desde su franja «Ejemplo».
          </p>
        ) : yaEsta ? (
          <p data-sede-en-el-plan>
            Ya puedes guardar contratos, reservas y planogramas en {sede}: vuelve a tocar el botón de guardar. Lo que
            armaste sigue en pantalla.
          </p>
        ) : !esDueno ? (
          <>
            <p>
              El plan de RECABRA se paga <b>por sede</b> y {sede} todavía no está en el plan, por eso esto no se guarda.{" "}
              <b>Lo que armaste no se pierde</b>: cierra esta ventana y lo encuentras como lo dejaste.
            </p>
            {rol === "admin" ? (
              <p data-pedirselo>
                Agregar la sede lo hace <b>el dueño del supermercado</b>{aQuien}, desde esta misma ventana o desde
                Ajustes › Cuenta › Sedes de tu plan. Apenas la agregue, vuelve a tocar el botón de guardar.
              </p>
            ) : (
              <p data-pedirselo>Agregar la sede lo hace el dueño del supermercado: pídeselo a quien administra.</p>
            )}
          </>
        ) : (
          <>
            <p>
              Tu plan cobra <b>por sede</b> y {sede} todavía no está pagada, por eso esto no se guarda.{" "}
              <b>Lo que armaste no se pierde</b>: cierra esta ventana y lo encuentras como lo dejaste, o agrega la sede y
              vuelve a tocar el botón de guardar.
            </p>
            <div className="plan-incluye" style={{ gridTemplateColumns: "1fr" }}>
              <section data-plan="pago" aria-label={`Con ${sede} en tu plan`}>
                <h3>Con {sede} en tu plan</h3>
                <ul>
                  <li><Check {...ICONO} /><span>Guardar contratos, reservas y planogramas en {sede}, con sus avisos, montajes e indicadores</span></li>
                  <li><Check {...ICONO} /><span>Dibujar {sede} sigue siendo libre, como hasta ahora</span></li>
                </ul>
              </section>
            </div>

            {precio && hoy && (
              <div data-cuanto-cuesta>
                <h3 className="sede-subtitulo">Cuánto cuesta este mes</h3>
                <p>
                  <b>{reglaDelMes(hoy, datos?.dia_de_la_mitad)}</b> {hoyPagas(hoy, fin, sede, mitad)}
                </p>
                {mitad && !precio.cotizar && (
                  <table className="sede-cuenta" data-plata>
                    <thead><tr><th></th>{precio.en_linea_mes_cop !== null && <th>En línea</th>}<th>Por transferencia</th></tr></thead>
                    <tbody>
                      <tr><td>Precio del mes por sede</td>
                        {precio.en_linea_mes_cop !== null && <td>{pesos(precio.en_linea_mes_cop)}</td>}
                        <td>{pesos(precio.transferencia_mes_cop)}</td></tr>
                      <tr><td>Descuento por agregarla después de la mitad (50 %)</td>
                        {precio.en_linea_mes_cop !== null && <td>− {pesos(precio.en_linea_mes_cop - (precio.en_linea_cop ?? 0))}</td>}
                        <td>− {pesos(precio.transferencia_mes_cop - precio.transferencia_cop)}</td></tr>
                      <tr className="tot"><td>Total este mes</td>
                        {precio.en_linea_cop !== null && <td>{pesos(precio.en_linea_cop)}</td>}
                        <td>{pesos(precio.transferencia_cop)}</td></tr>
                    </tbody>
                  </table>
                )}
              </div>
            )}
            {!precio && !leyendo && (
              <p data-sin-precio>El precio por sede todavía no está publicado: al pedirla, RECABRA te escribe con el valor antes de cobrarte nada.</p>
            )}

            {precio?.cotizar ? (
              <div className="plan-estado" data-cotizar>
                <span>
                  Con {sede} pasas de {precio.cotizar_mas_de_sedes} sedes: con más de {precio.cotizar_mas_de_sedes} sedes, el
                  valor se cotiza. Pide la cotización y RECABRA te escribe.
                </span>
              </div>
            ) : precio && !pendiente && (
              <div className="plan-formas" data-plata>
                {precio.en_linea_cop !== null && datos?.en_linea && (
                  <section data-forma="en_linea" aria-label="Pagar en línea">
                    <h3>Pagar en línea</h3>
                    <p className="plan-precio-forma"><span className="cifra">{pesos(precio.en_linea_cop)}</span> por {sede}, este mes</p>
                    <p>Tarjeta, PSE o Bancolombia, en otra pestaña. {sede} queda en tu plan al instante.</p>
                    <div className="plan-forma-accion">
                      <button type="button" className="btn-principal" onClick={() => { void pagar(); }} disabled={pagando || esperando} data-pagar-sede>
                        {pagando ? "Abriendo…" : "Pagar en línea"}
                      </button>
                    </div>
                  </section>
                )}
                <section data-forma="transferencia" aria-label="Pagar por transferencia">
                  <h3>Pagar por transferencia</h3>
                  <p className="plan-precio-forma"><span className="cifra">{pesos(precio.transferencia_cop)}</span> por {sede}, este mes</p>
                  <p>
                    {precio.en_linea_cop !== null && datos?.en_linea
                      ? <>Ahorras {pesos(precio.en_linea_cop - precio.transferencia_cop)}. </>
                      : null}
                    RECABRA agrega {sede} a tu plan cuando ve el pago en el banco.
                  </p>
                  <div className="plan-forma-accion">
                    <button type="button" className="btn-principal" onClick={() => { void pedir(false); }} disabled={pidiendo} data-pedir-sede>
                      {pidiendo ? "Enviando…" : "Pedir que se agregue"}
                    </button>
                  </div>
                </section>
              </div>
            )}

            {esperando && !yaEsta && (
              <div className="plan-estado" role="status" data-esperando-pago>
                <span>Se abrió el pago en otra pestaña. Cuando Wompi lo confirme, {sede} queda en tu plan y esta ventana lo dice.</span>
              </div>
            )}

            {pendiente && (
              <div className="plan-estado" role="status" data-sede-pedida>
                <CheckCircle2 {...ICONO} />
                <span>
                  <b>{pendiente.medio === "cotizacion" ? "Pediste la cotización" : `Pediste agregar ${sede}`}
                    {pendiente.pedida_el ? ` el ${fechaLarga(pendiente.pedida_el)}` : ""}.</b>{" "}
                  {pendiente.medio === "cotizacion"
                    ? "RECABRA te escribe con el valor."
                    : <>Transfiere {pendiente.monto_cop ? <b>{pesos(pendiente.monto_cop)}</b> : "el valor"}; RECABRA agrega {sede} a tu plan cuando ve el pago en el banco.</>}
                </span>
              </div>
            )}
            {pendiente && pendiente.medio !== "cotizacion" && datos?.instrucciones && (
              <pre className="plan-transferencia" data-transferencia>{datos.instrucciones}</pre>
            )}

            {precio && fin && !precio.cotizar && (
              <p className="plan-formas-nota" data-plata>
                <b>Desde el {fechaLarga(primeroDelMesSiguiente(fin))}</b>, {sede} va en tu cuenta de cobro de cada mes,{" "}
                {precio.en_linea_mes_cop !== null && datos?.en_linea
                  ? <><b>{pesos(precio.en_linea_mes_cop)}</b> en línea o <b>{pesos(precio.transferencia_mes_cop)}</b> por transferencia</>
                  : <b>{pesos(precio.transferencia_mes_cop)}</b>}
                , mientras esté en uso (con contratos, reservas o planogramas publicados). Un mes sin uso no se cobra.
              </p>
            )}
          </>
        )}
        {error && <div className="plan-error" role="alert">{error}</div>}
        {!datos && !leyendo && (
          <div className="plan-error" role="alert">No se pudo leer el plan. Cierra esta ventana y prueba de nuevo.</div>
        )}

        <div className="plan-acciones">
          {esDueno && onVerSedes && !esEjemplo && (
            <button type="button" className="sec" style={{ marginRight: "auto" }} onClick={onVerSedes} data-ver-sedes>
              Ver las sedes de mi plan
            </button>
          )}
          {esDueno && precio?.cotizar && !pendiente && !yaEsta && !esEjemplo && (
            <button type="button" className="btn-principal" onClick={() => { void pedir(true); }} disabled={pidiendo} data-pedir-cotizacion>
              {pidiendo ? "Enviando…" : "Pedir cotización"}
            </button>
          )}
          <button ref={salida} type="button" className="sec" onClick={onCerrar}>
            {esEjemplo || yaEsta || pendiente || !esDueno ? "Cerrar" : "Ahora no"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
