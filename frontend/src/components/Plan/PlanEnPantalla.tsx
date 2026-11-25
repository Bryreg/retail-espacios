import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { MiPlan } from "../../api/plan";
import { useFixtureStore } from "../../store/fixtureStore";
import { usePlanStore } from "../../store/planStore";
import { pesos } from "../../utils/indicadores";
import { porUnidad } from "./FormasDePago";
import { fechaCorta, leerPlan, unidadDelPrecio, usePlan } from "./usePlan";
import "../../plan.css";

/**
 * Dónde está el supermercado, dicho en la pantalla sin molestar (2026-11-23):
 *
 * · `FilaDelPlan` — «Plan gratis» en el menú de la cuenta, con «Activar el
 *   plan» para quien administra.
 * · `PlanEnElInicio` — un renglón en el Inicio, sólo para quien administra.
 * · `PlanEnAjustes` — Ajustes › Cuenta: el plan y cómo activarlo.
 * · `FranjaDeEjemplo` — la franja «Ejemplo» mientras se mira la sede de
 *   ejemplo, con «Borrar la sede de ejemplo».
 * · `PlanEnContratos` — en Contratos, mientras se arma un contrato en plan
 *   gratis: que guardarlo es del plan pago, cuánto cuesta y el camino a
 *   «Planes y precio» (decisión del dueño, 2026-11-23).
 *
 * Las cuatro primeras no muestran un monto. `PlanEnContratos` sí, y sólo el
 * que mandó el servidor (`plan.precio`, que le llega nada más que al dueño):
 * el detalle y cómo se paga están en el módulo «Planes y precio» y en
 * «Activar el plan». Con el plan activo (Galerías, los clientes de antes, los
 * que ya pagaron) ninguna dibuja nada.
 */

/** El menú de la cuenta: «Plan gratis» y, para quien administra, el camino. */
export function FilaDelPlan({ esAdmin, onAbrir }: { esAdmin: boolean; onAbrir: () => void }) {
  const plan = usePlan();
  if (plan?.plan !== "gratis") return null;
  return (
    <div className="plan-fila" data-plan-en-la-cuenta>
      <span className="plan-rotulo">Plan gratis</span>
      {esAdmin && (
        <button type="button" role="menuitem" onClick={() => { onAbrir(); usePlanStore.getState().abrir(); }}>
          Activar el plan
        </button>
      )}
    </div>
  );
}

const QUE_SE_PUEDE =
  "Puedes dibujar el plano, cargar tarifas y temporadas, invitar a tu equipo y armar planogramas. "
  + "Los contratos y las reservas se guardan con el plan activo.";

/** El Inicio, sólo para quien administra: una línea, sin amarillo. */
export function PlanEnElInicio({ esAdmin }: { esAdmin: boolean }) {
  const plan = usePlan();
  if (!esAdmin || plan?.plan !== "gratis") return null;
  return (
    <section className="ini-plan" data-plan-en-el-inicio aria-label="Plan gratis">
      <span className="plan-rotulo">Plan gratis</span>
      <span className="txt">
        {plan.solicitud
          ? <>Solicitud de activación enviada el {fechaCorta(plan.solicitud.enviada_el)}. Mientras tanto: {QUE_SE_PUEDE.charAt(0).toLowerCase() + QUE_SE_PUEDE.slice(1)}</>
          : QUE_SE_PUEDE}
      </span>
      <button type="button" onClick={() => usePlanStore.getState().abrir()} data-activar-desde-inicio>
        {plan.solicitud ? "Ver la solicitud" : "Activar el plan"}
      </button>
    </section>
  );
}

/** Ajustes › Cuenta › Plan. Sólo se dibuja en plan gratis. */
export function PlanEnAjustes({ titulo }: { titulo: React.CSSProperties }) {
  const plan = usePlan();
  if (plan?.plan !== "gratis") return null;
  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }} data-plan-en-ajustes>
      <div style={titulo}>Plan</div>
      <div className="ini-plan" style={{ border: 0, padding: 0, background: "transparent" }}>
        <span className="plan-rotulo">Plan gratis</span>
        <span className="txt">
          {plan.solicitud ? `Solicitud de activación enviada el ${fechaCorta(plan.solicitud.enviada_el)}. ` : ""}
          {QUE_SE_PUEDE}
        </span>
        <button type="button" onClick={() => usePlanStore.getState().abrir()}>
          {plan.solicitud ? "Ver la solicitud" : "Activar el plan"}
        </button>
      </div>
    </div>
  );
}

/**
 * Contratos, en plan gratis y para quien administra: el precio «aparece otra
 * vez» en el momento en que alguien se pone a armar un contrato, sin esperar a
 * «Guardar contrato». Una línea arriba de la pantalla, que no tapa nada: el
 * contrato se sigue armando y el total se sigue viendo.
 */
export function PlanEnContratos({ esAdmin, onVerPlanes }: { esAdmin: boolean; onVerPlanes: () => void }) {
  return <LineaDelPlanEnContratos plan={usePlan()} esAdmin={esAdmin} onVerPlanes={onVerPlanes} />;
}

/** La línea, dado el plan que mandó el servidor (lo que dibuja `probar-plan.mjs`). */
export function LineaDelPlanEnContratos({ plan, esAdmin, onVerPlanes }: {
  plan: MiPlan | null; esAdmin: boolean; onVerPlanes: () => void;
}) {
  if (!esAdmin || plan?.plan !== "gratis") return null;
  return (
    <section className="ini-plan plan-en-contratos" data-plan-en-contratos aria-label="Plan gratis">
      <span className="plan-rotulo">Plan gratis</span>
      <span className="txt">
        Puedes armar el contrato y ver el total. Para guardarlo hace falta el plan pago
        {plan.duena && plan.precio && plan.como_se_paga?.en_linea
          // Con el pago en línea encendido (2026-11-25), los dos precios.
          ? <>: <b data-plata>{pesos(plan.como_se_paga.en_linea.valor_cop)}</b> {porUnidad(plan.como_se_paga.en_linea.unidad)} en
              línea o <b data-plata>{pesos(plan.precio.valor_cop)}</b> por transferencia.</>
          : plan.duena && plan.precio
            ? <>: <b data-plata>{pesos(plan.precio.valor_cop)}</b> {unidadDelPrecio(plan.precio.unidad)}.</>
            : "."}
      </span>
      <button type="button" onClick={onVerPlanes} data-ver-planes>Ver planes y precio</button>
    </section>
  );
}

/** ¿Esa sede es la de ejemplo de este supermercado? */
export function useEsSedeDeEjemplo(sede: string | null | undefined): boolean {
  const plan = usePlan();
  return !!sede && !!plan?.sede_de_ejemplo && sede.trim().toUpperCase() === plan.sede_de_ejemplo;
}

/** La sede de ejemplo de este supermercado, o `null`. */
export function useSedeDeEjemplo(): string | null {
  return usePlan()?.sede_de_ejemplo ?? null;
}

/**
 * La franja «Ejemplo»: arriba de todo mientras la sede elegida es la de
 * ejemplo. Dice que lo que se ve es inventado y, a quien administra, le deja
 * borrarla. Con el plan ya activo lo ofrece primero («ya no hace falta»).
 *
 * Borrarla pasa por `removeSede` del store —el mismo camino que «Eliminar
 * sede»—: el servidor la borra de verdad (no va a la papelera) y el store la
 * suelta de este navegador, así no vuelve a subirse sola.
 */
export function FranjaDeEjemplo({ esAdmin }: { esAdmin: boolean }) {
  const sede = useFixtureStore((s) => s.sede);
  const plan = usePlan();
  const esEjemplo = useEsSedeDeEjemplo(sede);
  const [preguntando, setPreguntando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState("");
  // Está montada siempre en el tablero (como la franja de la cuenta), así que
  // es la que mantiene el plan al día sin que nadie vuelva a entrar:
  // · la sede de ejemplo se borró por otro camino («⋯» del plano, otra
  //   pestaña): el plan ya no la nombra;
  // · en plan gratis, al volver a la pestaña: la operadora pudo activarlo.
  const sedes = useFixtureStore((s) => s.sedes);
  const ejemplo = plan?.sede_de_ejemplo ?? null;
  const gratis = plan?.plan === "gratis";
  useEffect(() => {
    if (ejemplo && !sedes.includes(ejemplo)) void leerPlan();
  }, [sedes, ejemplo]);
  useEffect(() => {
    if (!gratis) return;
    let ultima = Date.now();
    const alVolver = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 60_000) return;
      ultima = Date.now();
      void leerPlan();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [gratis]);
  if (!esEjemplo || !plan) return null;
  const activo = plan.plan === "pago";

  async function borrar() {
    if (borrando) return;
    setBorrando(true);
    setError("");
    const estado = useFixtureStore.getState();
    const siguiente = estado.sedes.find((s) => s !== sede);
    const r = await estado.removeSede(sede);
    if (!r.ok) {
      setError(r.error ?? "No se pudo borrar la sede de ejemplo.");
      setBorrando(false);
      return;
    }
    if (siguiente) useFixtureStore.getState().setSede(siguiente);
    await leerPlan();
    void useFixtureStore.getState().syncFromServer();
    setBorrando(false);
    setPreguntando(false);
  }

  return (
    <div className="franja-ejemplo" role="note" aria-label="Datos de ejemplo" data-franja-ejemplo>
      <span className="marca"><FlaskConical size={14} strokeWidth={1.75} aria-hidden /> Ejemplo</span>
      {preguntando ? (
        <>
          <span className="txt" role="alert">
            ¿Borrar la sede de ejemplo? Se van su plano y sus contratos, reservas y montajes inventados. No se puede deshacer.
            {error ? ` ${error}` : ""}
          </span>
          <button type="button" onClick={() => { setPreguntando(false); setError(""); }} disabled={borrando}>Dejarla</button>
          <button type="button" className="peligro" onClick={() => { void borrar(); }} disabled={borrando} data-confirmar-borrar-ejemplo>
            {borrando ? "Borrando…" : "Sí, borrarla"}
          </button>
        </>
      ) : (
        <>
          <span className="txt">
            {activo && esAdmin
              ? "Tu plan ya está activo: esta sede de ejemplo ya no hace falta. Sus proveedores, marcas y contratos son inventados."
              : "Esta sede es de ejemplo: sus proveedores, marcas y contratos son inventados, para que veas cómo funciona. No manda correos."}
          </span>
          {esAdmin && (
            <button type="button" onClick={() => setPreguntando(true)} data-borrar-ejemplo>
              Borrar la sede de ejemplo
            </button>
          )}
        </>
      )}
    </div>
  );
}
