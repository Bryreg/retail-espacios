import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, Minus, X } from "lucide-react";
import { describeError } from "../../api/client";
import { pagarActivacionEnLinea, pedirActivacion, type MiPlan } from "../../api/plan";
import { pesos } from "../../utils/indicadores";
import { useAuthStore } from "../../store/authStore";
import { usePlanStore } from "../../store/planStore";
import { useModalAbierto } from "../../tema";
import { FormasDePago } from "./FormasDePago";
import { detalleDelPrecio, fechaCorta, irAlCheckout, leerPlan, unidadDelPrecio } from "./usePlan";
import "../../plan.css";

/**
 * «Activar el plan» (2026-11-23): lo que se abre cuando, en plan gratis,
 * alguien quiere guardar un contrato o una reserva —desde Contratos, la
 * planilla, renovar, confirmar una reserva, una participación, una repisa del
 * 3D o la importación del plano—, un planograma o una llave de la
 * integración con el ERP (2026-11-26). Lo abre `api/client.ts` al ver el 402 con
 * `X-Plan: gratis`, y Contratos antes de mandar nada.
 *
 * Va ENCIMA de la pantalla, que no se desmonta: lo que la persona armó sigue
 * ahí al cerrarlo.
 *
 * **Quién ve qué lo decide el servidor** (`GET /clientes/mi-plan`): el dueño ve
 * el precio (si RECABRA lo configuró; si no, se dice que le escriben con el
 * valor: acá no se inventa un número), cómo se paga y «Pedir la activación»;
 * un administrador que no es dueño ve que hay que activar y a quién
 * pedírselo, sin un solo monto. Al trabajador no se le abre: no hace contratos.
 *
 * Un diálogo de verdad: `role="dialog"` con `aria-modal`, el resto de la app
 * `inert`, Escape y «Ahora no» cierran, el foco vuelve a donde estaba, y
 * mientras está abierto se lleva el amarillo (`data-capa-modal`).
 *
 * **Con el pago en línea encendido** (2026-11-25; el servidor manda
 * `como_se_paga.en_linea`, sólo al dueño): en lugar de «Precio» y «Cómo se
 * paga», las dos tarjetas de `FormasDePago` —en línea con Wompi, y por
 * transferencia con descuento—, cada una con su botón. Apagado, todo como antes.
 */
export default function ActivarElPlan({ onCerrar, onVerPlanes }: {
  onCerrar: () => void;
  /** Lleva al módulo «Planes y precio» (y cierra esto). */
  onVerPlanes?: () => void;
}) {
  useModalAbierto();
  const titulo = useId();
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const salida = useRef<HTMLButtonElement>(null);
  const token = useAuthStore((s) => s.token);
  const guardado = usePlanStore((s) => (s.de === token ? s.plan : null));
  const [plan, setPlan] = useState<MiPlan | null>(guardado);
  const [leyendo, setLeyendo] = useState(true);
  const [pidiendo, setPidiendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState("");

  // Al abrir se vuelve a preguntar: la solicitud pudo mandarla otro dueño, o
  // la operadora pudo activar el plan mientras la pantalla estaba abierta.
  useEffect(() => {
    let vivo = true;
    void leerPlan().then((p) => { if (vivo) { if (p) setPlan(p); setLeyendo(false); } });
    return () => { vivo = false; };
  }, []);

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

  // Escape cierra desde donde esté el foco. Se escucha en la ventana y no en
  // la caja: al pedir la activación el botón que tenía el foco desaparece, el
  // foco cae al `<body>` y un `onKeyDown` de la caja ya no se entera (lo
  // encontró el recorrido E2E). En captura, y sin dejarlo pasar: detrás puede
  // estar Ajustes, que también cierra con Escape.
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

  /** Tab no sale del diálogo (además de `inert`). */
  const teclado = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const focos = [...(caja.current?.querySelectorAll<HTMLElement>("button:not(:disabled), [href], [tabindex]:not([tabindex='-1'])") ?? [])];
    if (focos.length === 0) return;
    const primero = focos[0], ultimo = focos[focos.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  };

  async function pedir() {
    if (pidiendo) return;
    setPidiendo(true);
    setError("");
    try {
      const nuevo = await pedirActivacion();
      setPlan(nuevo);
      usePlanStore.getState().setPlan(nuevo, useAuthStore.getState().token);
      // El botón que tenía el foco se va: el foco pasa a «Cerrar».
      window.setTimeout(() => salida.current?.focus(), 0);
    } catch (e) {
      setError(describeError(e, "No se pudo enviar la solicitud. Prueba de nuevo en un rato."));
    } finally {
      setPidiendo(false);
    }
  }

  /** «Pagar en línea»: el servidor arma la dirección firmada del checkout de
   *  Wompi y se va para allá. La vuelta (`/pago-en-linea`) no cree nada: le
   *  pregunta al servidor. */
  async function pagar() {
    if (pagando) return;
    setPagando(true);
    setError("");
    try {
      irAlCheckout((await pagarActivacionEnLinea()).url);
    } catch (e) {
      setError(describeError(e, "No se pudo abrir el pago en línea. Prueba de nuevo en un rato."));
      setPagando(false);
    }
  }

  const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
  const activo = plan?.plan === "pago";
  const pedida = plan?.solicitud ?? null;
  const pago = plan?.como_se_paga;
  const enLinea = !!(plan?.duena && pago?.en_linea && plan.precio);
  // La integración se nombra sólo si el servidor la cuenta en el plan pago
  // (con el interruptor `INTEGRACION_ERP` encendido): apagada, no existe.
  const conErp = !!plan?.incluye_pago?.some((x) => x.includes("ERP"));
  return createPortal(
    <div className="plan-fondo" data-capa-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={caja} className="plan-dialogo" role="dialog" aria-modal="true" aria-labelledby={titulo}
        onKeyDown={teclado} data-activar-plan data-rol={plan ? (plan.duena ? "duenio" : "admin") : undefined}>
        <header>
          <h2 id={titulo}>{activo ? "Tu plan ya está activo" : "Activar el plan"}</h2>
          <button ref={cerrar} type="button" className="plan-cerrar" aria-label="Cerrar" onClick={onCerrar}>
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </header>

        {activo ? (
          <p data-plan-activo>Ya puedes guardar contratos, reservas y planogramas: vuelve a tocar el botón.</p>
        ) : (
          <>
            <p>
              Los <b>contratos</b>, las <b>reservas</b>{conErp ? ", los " : " y los "}<b>planogramas</b>
              {conErp ? <> y la <b>integración con el ERP</b></> : null} son del plan pago. Lo que armaste sigue en
              pantalla: cierra esta ventana y lo encuentras como lo dejaste.
            </p>
            {plan?.incluye_gratis && plan.incluye_pago && (
              <div className="plan-incluye">
                <section data-plan="gratis" aria-label="Tu plan gratis incluye">
                  <h3>Tu plan gratis incluye</h3>
                  <ul>{plan.incluye_gratis.map((x) => <li key={x}><Minus {...ICONO} /><span>{x}</span></li>)}</ul>
                </section>
                <section data-plan="pago" aria-label="Con el plan activo">
                  <h3>Con el plan activo, además</h3>
                  <ul>{plan.incluye_pago.map((x) => <li key={x}><Check {...ICONO} /><span>{x}</span></li>)}</ul>
                </section>
              </div>
            )}

            {/* Con el pago en línea encendido: las dos formas de pagar. */}
            {enLinea && plan && (
              <FormasDePago plan={plan} pidiendo={pidiendo} pagando={pagando}
                onPedir={() => { void pedir(); }} onPagar={() => { void pagar(); }} />
            )}

            {/* El dueño: el precio y cómo se paga. Sólo si el servidor lo mandó. */}
            {plan?.duena && pago && !enLinea && (
              <dl className="plan-datos" data-plata>
                <div>
                  <dt>Precio</dt>
                  <dd data-precio={plan.precio ? "si" : "no"}>
                    {plan.precio
                      ? <>
                          <span className="cifra">{pesos(plan.precio.valor_cop)}</span> {unidadDelPrecio(plan.precio.unidad)}
                          {detalleDelPrecio(plan.precio, pesos) && <><br /><span data-precio-detalle>{detalleDelPrecio(plan.precio, pesos)}</span></>}
                        </>
                      : "Todavía no está publicado. Al pedir la activación, RECABRA te escribe con el valor antes de cobrarte nada."}
                  </dd>
                </div>
                <div>
                  <dt>Cómo se paga</dt>
                  <dd>
                    Por transferencia. Cuando llega el pago, RECABRA activa tu plan y te avisa por correo. No se usa
                    pasarela ni se piden datos de tarjeta.
                    {pago.instrucciones
                      ? <pre className="plan-transferencia" data-transferencia>{pago.instrucciones}</pre>
                      : pago.instrucciones_al_pedir
                        ? " Los datos para transferir aparecen aquí al pedir la activación."
                        : " RECABRA te escribe con los datos para transferir."}
                  </dd>
                </div>
              </dl>
            )}

            {/* Un administrador que no es dueño: a quién pedírselo. Sin plata. */}
            {plan && !plan.duena && (
              <p data-pedirselo>
                Activar el plan lo pide <b>el dueño del supermercado</b>
                {plan.duenos && plan.duenos.length > 0 ? <> ({plan.duenos.join(", ")})</> : null}
                , desde esta misma ventana o desde Ajustes › Cuenta.
              </p>
            )}

            {pedida && (
              <div className="plan-estado" role="status" data-solicitud-enviada>
                <CheckCircle2 {...ICONO} />
                <span>
                  <b>Solicitud enviada el {fechaCorta(pedida.enviada_el)}.</b>{" "}
                  {plan?.duena
                    ? "RECABRA te escribe a tu correo para seguir. Apenas se active, vas a poder guardar contratos y planogramas."
                    : "La pidió el dueño; apenas RECABRA la active, vas a poder guardar contratos y planogramas."}
                </span>
              </div>
            )}
            {error && <div className="plan-error" role="alert">{error}</div>}
            {!plan && !leyendo && (
              <div className="plan-error" role="alert">No se pudo leer el plan. Cierra esta ventana y prueba de nuevo.</div>
            )}
          </>
        )}

        <div className="plan-acciones">
          {onVerPlanes && !activo && (
            <button type="button" className="sec" style={{ marginRight: "auto" }} onClick={onVerPlanes} data-ver-planes>
              Ver planes y precio
            </button>
          )}
          <button ref={salida} type="button" className="sec" onClick={onCerrar}>
            {activo || pedida || (plan && !plan.duena) ? "Cerrar" : "Ahora no"}
          </button>
          {!activo && plan?.duena && !pedida && !enLinea && (
            <button type="button" className="btn-principal" onClick={() => { void pedir(); }} disabled={pidiendo} data-pedir-activacion>
              {pidiendo ? "Enviando…" : "Pedir la activación"}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
