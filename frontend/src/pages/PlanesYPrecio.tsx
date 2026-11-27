import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Minus } from "lucide-react";
import { describeError } from "../api/client";
import { pagarActivacionEnLinea, pedirActivacion, type MiPlan } from "../api/plan";
import { AvisoSinLeer } from "../components/AvisoSinLeer";
import { FormasDePago, porUnidad } from "../components/Plan/FormasDePago";
import { detalleDelPrecio, fechaCorta, irAlCheckout, leerPlan, unidadDelPrecio, usePlan } from "../components/Plan/usePlan";
import { useAuthStore } from "../store/authStore";
import { usePlanStore } from "../store/planStore";
import { pesos } from "../utils/indicadores";
import "../plan.css";

/**
 * El módulo «Planes y precio» (`/planes`, decisión del dueño, 2026-11-23): los
 * dos planes lado a lado, cuánto cuesta el plan pago y cómo se activa, en una
 * pantalla propia y no sólo detrás de «Activar el plan».
 *
 * **Quién ve qué lo sigue decidiendo el servidor** (`GET /clientes/mi-plan`),
 * igual que en el diálogo: el dueño ve el precio (si RECABRA lo configuró),
 * cómo se paga y «Pedir la activación»; un administrador que no es dueño ve
 * los planes y a quién pedírselo, sin un monto. Quien no administra no entra
 * (`modulos.puedeAbrir`). Acá no se escribe ningún número: el precio sale de
 * `plan.precio` y pasa por `pesos()`.
 *
 * Con el plan ya activo no hay precio de lista que mostrar —cada supermercado
 * tiene lo que pactó—: dice que está activo y lleva a «Suscripción y
 * facturación», que es donde están sus cuentas de cobro.
 *
 * Con el pago en línea encendido (2026-11-25, `como_se_paga.en_linea`, sólo al
 * dueño) muestra los dos precios —en línea y por transferencia, con
 * descuento— y las dos formas de pagar (`FormasDePago`). Apagado, como antes.
 */
export default function PlanesYPrecio({ onVerSuscripcion }: { onVerSuscripcion: () => void }) {
  const plan = usePlan();
  const [leyendo, setLeyendo] = useState(true);
  const [pidiendo, setPidiendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState("");

  // Al entrar se vuelve a preguntar: la operadora pudo activar el plan, o el
  // otro dueño pudo mandar la solicitud, con esta pantalla cerrada.
  const leer = useCallback(() => {
    setLeyendo(true);
    void leerPlan().then(() => setLeyendo(false));
  }, []);
  useEffect(() => { leer(); }, [leer]);

  async function pedir() {
    if (pidiendo) return;
    setPidiendo(true);
    setError("");
    try {
      const nuevo = await pedirActivacion();
      usePlanStore.getState().setPlan(nuevo, useAuthStore.getState().token);
    } catch (e) {
      setError(describeError(e, "No se pudo enviar la solicitud. Prueba de nuevo en un rato."));
    } finally {
      setPidiendo(false);
    }
  }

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

  return (
    <VistaDePlanes plan={plan} leyendo={leyendo} pidiendo={pidiendo} error={error}
      onPedir={() => { void pedir(); }} onReintentar={leer} onVerSuscripcion={onVerSuscripcion}
      pagando={pagando} onPagar={() => { void pagar(); }} />
  );
}

/** Lo que se ve, dado el plan que mandó el servidor. Sin estado ni pedidos:
 *  es lo que dibuja `probar-plan.mjs` para cada rol. */
export function VistaDePlanes({ plan, leyendo, pidiendo, error, onPedir, onReintentar, onVerSuscripcion,
  pagando = false, onPagar = () => {} }: {
  plan: MiPlan | null;
  leyendo: boolean;
  pidiendo: boolean;
  error: string;
  onPedir: () => void;
  onReintentar: () => void;
  onVerSuscripcion: () => void;
  pagando?: boolean;
  onPagar?: () => void;
}) {
  const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
  const activo = plan?.plan === "pago";
  const pedida = plan?.solicitud ?? null;
  const pago = plan?.como_se_paga;
  const enLinea = plan?.duena && plan.precio ? pago?.en_linea ?? null : null;
  // Con el pago en línea, el descuento por sedes se dice una vez, debajo de
  // las dos formas de pagar (`FormasDePago`).
  const detalle = plan?.precio && !enLinea ? detalleDelPrecio(plan.precio, pesos) : null;

  return (
    <div className="planes-pagina" data-planes-y-precio data-rol={plan ? (plan.duena ? "duenio" : "admin") : undefined}>
      <header className="planes-cabeza">
        <h1>Planes y precio</h1>
        {plan && (
          <span className="plan-rotulo" data-mi-plan={plan.plan}>
            Tu plan: {activo ? "Plan pago, activo" : "Plan gratis"}
          </span>
        )}
      </header>

      {!plan && leyendo && <p className="planes-nota">Leyendo tu plan…</p>}
      {!plan && !leyendo && <AvisoSinLeer que={["tu plan"]} onReintentar={onReintentar} />}

      {plan && activo && (
        <section className="planes-activo" data-plan-activo>
          <p>
            <b>Tu plan pago está activo.</b> Puedes registrar contratos y reservas y armar planogramas, además de
            todo lo del plan gratis: el plano, los muebles, las tarifas y el equipo.
          </p>
          <p>Lo que pactaste con RECABRA, tus cuentas de cobro y cómo pagar están en Ajustes › Cuenta.</p>
          <div className="plan-acciones" style={{ justifyContent: "flex-start" }}>
            <button type="button" className="sec" onClick={onVerSuscripcion} data-ver-suscripcion>
              Ver suscripción y facturación
            </button>
          </div>
        </section>
      )}

      {plan && !activo && (
        <>
          <p className="planes-nota">
            RECABRA tiene dos planes. Con el <b>plan gratis</b> dibujas el plano y los muebles y conoces el sistema.
            El <b>plan pago</b> hace falta para guardar contratos, reservas y planogramas
            {plan.incluye_pago?.some((x) => x.includes("ERP")) ? " y para la integración con el ERP" : ""}.
          </p>

          <div className="planes-tarjetas">
            <section className="planes-tarjeta" data-plan="gratis" aria-label="Plan gratis">
              <h2>Plan gratis</h2>
              <p className="planes-precio"><span className="cifra">Sin costo</span></p>
              <p className="planes-sub">Es el plan que tienes hoy.</p>
              {plan.incluye_gratis && (
                <ul>{plan.incluye_gratis.map((x) => <li key={x}><Minus {...ICONO} /><span>{x}</span></li>)}</ul>
              )}
            </section>

            <section className="planes-tarjeta" data-plan="pago" aria-label="Plan pago">
              <h2>Plan pago</h2>
              {/* El precio, sólo si el servidor lo mandó (al dueño). */}
              {enLinea && plan.precio ? (
                <>
                  <p className="planes-precio" data-precio="si" data-plata>
                    <span className="cifra">{pesos(enLinea.valor_cop)}</span> {porUnidad(enLinea.unidad)} en línea
                  </p>
                  <p className="planes-sub" data-plata>
                    O {pesos(plan.precio.valor_cop)} {porUnidad(plan.precio.unidad)} por transferencia, con descuento.
                  </p>
                </>
              ) : plan.duena ? (
                <p className="planes-precio" data-precio={plan.precio ? "si" : "no"} data-plata>
                  {plan.precio
                    ? <><span className="cifra">{pesos(plan.precio.valor_cop)}</span> {unidadDelPrecio(plan.precio.unidad)}</>
                    : "El valor todavía no está publicado. Al pedir la activación, RECABRA te escribe con él antes de cobrarte nada."}
                </p>
              ) : (
                <p className="planes-precio" data-pedirselo>
                  El precio y la activación los ve <b>el dueño del supermercado</b>
                  {plan.duenos && plan.duenos.length > 0 ? <> ({plan.duenos.join(", ")})</> : null}.
                </p>
              )}
              {detalle && <p className="planes-sub" data-precio-detalle>{detalle}</p>}
              <p className="planes-sub">Todo lo del plan gratis y, además:</p>
              {plan.incluye_pago && (
                <ul>{plan.incluye_pago.map((x) => <li key={x}><Check {...ICONO} /><span>{x}</span></li>)}</ul>
              )}
            </section>
          </div>

          {enLinea && (
            <section className="planes-como" aria-label="Cómo se activa y cómo se paga">
              <h2>Cómo se activa y cómo se paga</h2>
              <FormasDePago plan={plan} pidiendo={pidiendo} pagando={pagando} onPedir={onPedir} onPagar={onPagar} />
            </section>
          )}

          {plan.duena && pago && !enLinea && (
            <section className="planes-como" aria-label="Cómo se activa y cómo se paga">
              <h2>Cómo se activa y cómo se paga</h2>
              <ol>
                <li>Pides la activación desde aquí.</li>
                <li>Pagas por transferencia, con los datos que te da RECABRA.</li>
                <li>Cuando llega el pago, RECABRA activa tu plan y te avisa por correo.</li>
              </ol>
              <p>
                No se usa pasarela ni se piden datos de tarjeta.
                {pago.instrucciones
                  ? null
                  : pago.instrucciones_al_pedir
                    ? " Los datos para transferir aparecen aquí al pedir la activación."
                    : " RECABRA te escribe con los datos para transferir."}
              </p>
              {pago.instrucciones && <pre className="plan-transferencia" data-transferencia>{pago.instrucciones}</pre>}
            </section>
          )}

          {pedida && (
            <div className="plan-estado" role="status" data-solicitud-enviada>
              <CheckCircle2 {...ICONO} />
              <span>
                <b>Solicitud enviada el {fechaCorta(pedida.enviada_el)}.</b>{" "}
                {plan.duena
                  ? "RECABRA te escribe a tu correo para seguir. Apenas se active, vas a poder guardar contratos y planogramas."
                  : "La pidió el dueño; apenas RECABRA la active, vas a poder guardar contratos y planogramas."}
              </span>
            </div>
          )}
          {error && <div className="plan-error" role="alert">{error}</div>}

          {plan.duena && !pedida && !enLinea && (
            <div className="plan-acciones" style={{ justifyContent: "flex-start" }}>
              <button type="button" className="btn-principal" onClick={onPedir} disabled={pidiendo} data-pedir-activacion>
                {pidiendo ? "Enviando…" : "Pedir la activación"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
