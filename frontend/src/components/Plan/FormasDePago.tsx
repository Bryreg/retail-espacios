import type { MiPlan, PagoEnLineaDelPlan, PrecioDelPlan } from "../../api/plan";
import { pesos } from "../../utils/indicadores";

/**
 * Las dos formas de pagar el plan (decisión del dueño, 2026-11-25): **en
 * línea** con Wompi —tarjeta, PSE o Bancolombia, al precio de lista— y **por
 * transferencia**, con descuento. Se dice siempre «descuento por
 * transferencia», nunca «recargo».
 *
 * Sólo se dibuja si el servidor mandó `como_se_paga.en_linea` (sólo al dueño,
 * y sólo con el pago en línea encendido). Si no, «Activar el plan» y «Planes y
 * precio» quedan como antes: un precio y sólo transferencia.
 *
 * Ningún número está escrito: todos salen del servidor y pasan por `pesos()`.
 * Los textos son los que aprobó el dueño, palabra por palabra.
 */

/** «por sede al mes» / «por supermercado al mes». */
export const porUnidad = (u: "supermercado_mes" | "sede_mes"): string =>
  u === "sede_mes" ? "por sede al mes" : "por supermercado al mes";

/** «Ahorras $ 17.000 por sede. RECABRA activa tu plan cuando ve el pago en el banco.» */
export function fraseDelAhorro(enLinea: PagoEnLineaDelPlan): string {
  const cuanto = enLinea.unidad === "sede_mes" ? `${pesos(enLinea.ahorro_cop)} por sede` : `${pesos(enLinea.ahorro_cop)} al mes`;
  return `Ahorras ${cuanto}. RECABRA activa tu plan cuando ve el pago en el banco.`;
}

/** El descuento por cantidad de sedes, dicho para las dos formas de pago:
 *  «Con 6 sedes o más, 20 % menos en las dos formas de pago: cada sede cuesta
 *  $ 405.600 en línea o $ 392.000 por transferencia. Con más de 10 sedes, el
 *  valor se cotiza.» `null` si no hay ni descuento ni cotización. */
export function fraseDeLasSedes(enLinea: PagoEnLineaDelPlan, precio: PrecioDelPlan): string | null {
  const frases: string[] = [];
  if (enLinea.descuento && precio.descuento) {
    frases.push(
      `Con ${enLinea.descuento.desde_sede} sedes o más, ${enLinea.descuento.pct} % menos en las dos formas de pago: ` +
        `cada sede cuesta ${pesos(enLinea.descuento.valor_cop)} en línea o ${pesos(precio.descuento.valor_cop)} por transferencia.`,
    );
  }
  if (precio.cotizar_mas_de_sedes) frases.push(`Con más de ${precio.cotizar_mas_de_sedes} sedes, el valor se cotiza.`);
  return frases.length ? frases.join(" ") : null;
}

export function FormasDePago({ plan, pidiendo, pagando, onPedir, onPagar }: {
  plan: MiPlan;
  pidiendo: boolean;
  pagando: boolean;
  onPedir: () => void;
  onPagar: () => void;
}) {
  const pago = plan.como_se_paga;
  const enLinea = pago?.en_linea;
  const precio = plan.precio;
  if (!pago || !enLinea || !precio) return null;
  const pedida = !!plan.solicitud;
  const sedes = fraseDeLasSedes(enLinea, precio);
  return (
    <>
      <div className="plan-formas" data-plata data-formas-de-pago>
        <section data-forma="en_linea" aria-label="Pagar en línea">
          <h3>Pagar en línea</h3>
          <p className="plan-precio-forma">
            <span className="cifra">{pesos(enLinea.valor_cop)}</span> {porUnidad(enLinea.unidad)}
          </p>
          <p>Tarjeta, PSE o Bancolombia. Tu plan se activa al instante.</p>
          {enLinea.total_cop !== null && enLinea.unidad === "sede_mes" && enLinea.sedes > 1 && (
            <p data-total-en-linea>Por tus {enLinea.sedes} sedes: {pesos(enLinea.total_cop)} al mes.</p>
          )}
          {enLinea.total_cop === null ? (
            <p data-se-cotiza>Con tus {enLinea.sedes} sedes, el valor se cotiza: pide la activación.</p>
          ) : (
            <div className="plan-forma-accion">
              <button type="button" className="btn-principal" onClick={onPagar} disabled={pagando} data-pagar-en-linea>
                {pagando ? "Abriendo Wompi…" : "Pagar en línea"}
              </button>
            </div>
          )}
        </section>
        <section data-forma="transferencia" aria-label="Pagar por transferencia">
          <h3>Pagar por transferencia</h3>
          <p className="plan-precio-forma">
            <span className="cifra">{pesos(precio.valor_cop)}</span> {porUnidad(precio.unidad)}
          </p>
          <p>{fraseDelAhorro(enLinea)}</p>
          {pedida ? (
            pago.instrucciones
              ? <pre className="plan-transferencia" data-transferencia>{pago.instrucciones}</pre>
              : <p>RECABRA te escribe con los datos para transferir.</p>
          ) : (
            <div className="plan-forma-accion">
              <button type="button" className="btn-principal" onClick={onPedir} disabled={pidiendo} data-pedir-activacion>
                {pidiendo ? "Enviando…" : "Pedir la activación"}
              </button>
            </div>
          )}
        </section>
      </div>
      {sedes && <p className="plan-formas-nota" data-precio-detalle>{sedes}</p>}
    </>
  );
}
