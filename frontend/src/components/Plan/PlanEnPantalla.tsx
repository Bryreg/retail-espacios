import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { MiPlan } from "../../api/plan";
import type { SedesDeMiPlan } from "../../api/sedesDelPlan";
import { cuandoSePaga } from "../../utils/cobroPorSede";
import { useFixtureStore } from "../../store/fixtureStore";
import { usePlanStore } from "../../store/planStore";
import { pesos } from "../../utils/indicadores";
import { porUnidad } from "./FormasDePago";
import { abrirAgregarSede, esEjemploPorSede, fechaCorta, fueraDelPlan, leerPlan, unidadDelPrecio, usePlan, useSedesDelPlan } from "./usePlan";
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
 * · `LineaDelPlanEnPlanogramas` — lo mismo en «Distribuir la cara» (el
 *   planograma, 2026-11-26): se arma y se ve en pantalla; guardarlo es del
 *   plan pago. Al dueño, el precio; al administrador, a quién pedírselo; al
 *   trabajador del equipo que planifica, sin un monto.
 *
 * Las cuatro primeras no muestran un monto. Las dos líneas sí, y sólo el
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

// Desde el 2026-11-26 (decisión del dueño) los planogramas también son del
// plan pago: el gratis sirve para dibujar el plano, los muebles y conocer el
// sistema. La integración con el ERP no se nombra acá: está detrás de un
// interruptor y, apagada, no existe (la nombra la lista que manda el servidor).
const QUE_SE_PUEDE =
  "Puedes dibujar el plano y sus muebles, cargar tarifas y temporadas, invitar a tu equipo y conocer el sistema. "
  + "Los contratos, las reservas y los planogramas se guardan con el plan activo.";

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

/**
 * «Distribuir la cara» (el planograma) en plan gratis: una línea arriba, como
 * en Contratos. Lo armado se ve en pantalla y no se guarda solo (el
 * autoguardado se apaga en gratis); al guardar o publicar se abre «Activar el
 * plan». Quién ve qué lo manda el servidor: el precio sólo le llega al dueño,
 * los dueños sólo al administrador, y al trabajador ni una cosa ni la otra.
 */
export function LineaDelPlanEnPlanogramas({ plan, esAdmin, onActivar }: {
  plan: MiPlan | null; esAdmin: boolean; onActivar: () => void;
}) {
  if (plan?.plan !== "gratis") return null;
  const precio = esAdmin && plan.duena && plan.precio
    ? plan.como_se_paga?.en_linea
      ? <>: <b data-plata>{pesos(plan.como_se_paga.en_linea.valor_cop)}</b> {porUnidad(plan.como_se_paga.en_linea.unidad)} en
          línea o <b data-plata>{pesos(plan.precio.valor_cop)}</b> por transferencia.</>
      : <>: <b data-plata>{pesos(plan.precio.valor_cop)}</b> {unidadDelPrecio(plan.precio.unidad)}.</>
    : null;
  return (
    <section className="ini-plan plan-en-contratos" data-plan-en-planogramas aria-label="Plan gratis">
      <span className="plan-rotulo">Plan gratis</span>
      <span className="txt">
        Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago
        {!esAdmin
          ? ": pídeselo a quien administra."
          : precio ?? (!plan.duena
            ? <>: lo activa el dueño del supermercado{plan.duenos && plan.duenos.length > 0 ? ` (${plan.duenos.join(", ")})` : ""}.</>
            : ".")}
      </span>
      {esAdmin && <button type="button" onClick={onActivar} data-activar-desde-planograma>Activar el plan</button>}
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

// ─── El cobro por sede (2026-11-27; dibujos 1, 3a, 3b y 5) ──────────────────
//
// Con la regla encendida para este supermercado, una sede que no está en el
// plan no guarda contratos, reservas ni planogramas. Lo que se dice, por rol
// (lo manda el servidor en `GET /clientes/mi-plan/sedes`): al dueño el precio
// de hoy y «Agregar esta sede»; al administrador, a quién pedírselo; al
// trabajador, que se lo pida a quien administra. Ningún monto fuera del dueño.

function rotuloNoEsta(sedes: SedesDeMiPlan, sede: string): string {
  return sedes.agregar || sedes.proxima ? `${sede} no está en tu plan` : `${sede} no está en el plan`;
}

/** La línea de Contratos (y donde se guardan reservas) y de Planogramas. */
export function LineaDeSedeSinPagar({ que, esAdmin }: { que: "contrato" | "planograma"; esAdmin: boolean }) {
  const sede = useFixtureStore((s) => s.sede);
  const sedes = useSedesDelPlan();
  return <LineaDeSedeSinPagarDe sedes={sedes} sede={sede} que={que} esAdmin={esAdmin} />;
}

/** La línea, dadas las sedes que mandó el servidor (lo que dibuja `probar-plan.mjs`). */
export function LineaDeSedeSinPagarDe({ sedes, sede, que, esAdmin }: {
  sedes: SedesDeMiPlan | null; sede: string | null; que: "contrato" | "planograma"; esAdmin: boolean;
}) {
  if (!sedes || !sede || sedes.plan === "gratis" || !fueraDelPlan(sedes, sede)) return null;
  const nombre = sede.trim().toUpperCase();
  if (esEjemploPorSede(sedes, nombre)) {
    // La sede de ejemplo (2026-11-28): para practicar; no se agrega ni se paga.
    return (
      <section className="ini-plan plan-en-contratos" data-sede-de-ejemplo-sin-guardar aria-label="Sede de ejemplo">
        <span className="plan-rotulo">Sede de ejemplo</span>
        <span className="txt">
          {que === "contrato" ? "Puedes armar el contrato y ver el total" : "Puedes armar el planograma y ver cómo queda"}, pero en la
          sede de ejemplo no se guarda: es para practicar. Para trabajar de verdad, usa una sede propia; la sede de ejemplo se
          puede borrar desde su franja «Ejemplo».
        </span>
      </section>
    );
  }
  const arma = que === "contrato" ? "Puedes armar el contrato y ver el total" : "Puedes armar el planograma y ver cómo queda";
  const a = sedes.agregar;
  const aQuien = sedes.duenos && sedes.duenos.length > 0 ? ` (${sedes.duenos.join(", ")})` : "";
  return (
    <section className="ini-plan plan-en-contratos" data-sede-sin-pagar={nombre} aria-label="Sede sin pagar">
      <span className="plan-rotulo">{rotuloNoEsta(sedes, nombre)}</span>
      <span className="txt">
        {arma}; para guardarlo,{" "}
        {a && sedes.hoy
          ? a.cotizar
            ? <>agrega la sede a tu plan: con ella pasas de {a.cotizar_mas_de_sedes} sedes y el valor se cotiza.</>
            : <>agrega la sede a tu plan:{" "}
                {a.en_linea_mes_cop !== null && sedes.en_linea
                  ? <><b data-plata>{pesos(a.en_linea_mes_cop)}</b> al mes en línea o <b data-plata>{pesos(a.transferencia_mes_cop)}</b> por transferencia</>
                  : <><b data-plata>{pesos(a.transferencia_mes_cop)}</b> al mes</>}
                {" "}({cuandoSePaga(sedes.hoy, a.mitad, sedes.dia_de_la_mitad)}).</>
          : sedes.agregar === null
            ? "agrega la sede a tu plan."
            : esAdmin
              ? <>el dueño del supermercado tiene que agregar la sede al plan{aQuien}.</>
              : "la sede tiene que estar en el plan: pídeselo a quien administra."}
      </span>
      {sedes.agregar !== undefined && (
        <button type="button" onClick={() => abrirAgregarSede(nombre)} data-agregar-sede-desde-linea>
          {a?.cotizar ? "Pedir cotización" : "Agregar esta sede"}
        </button>
      )}
    </section>
  );
}

/** El Inicio de una sede sin pagar: a todos (el trabajador, sin montos). */
export function SedeSinPagarEnElInicio({ esAdmin }: { esAdmin: boolean }) {
  const sede = useFixtureStore((s) => s.sede);
  const sedes = useSedesDelPlan();
  if (!sedes || !sede || sedes.plan === "gratis" || !fueraDelPlan(sedes, sede)) return null;
  // La sede de ejemplo ya tiene su franja «Ejemplo» arriba.
  if (esEjemploPorSede(sedes, sede)) return null;
  const nombre = sede.trim().toUpperCase();
  const a = sedes.agregar;
  const aQuien = sedes.duenos && sedes.duenos.length > 0 ? ` (${sedes.duenos.join(", ")})` : "";
  return (
    <section className="ini-plan" style={{ margin: "0 0 14px" }} data-sede-sin-pagar-inicio={nombre} aria-label="Sede sin pagar">
      <span className="plan-rotulo">{rotuloNoEsta(sedes, nombre)}</span>
      <span className="txt">
        {a && sedes.hoy
          ? <>Puedes dibujarla y armar contratos para ver el total. Para guardarlos, agrega la sede:{" "}
              {a.cotizar ? "con ella el valor se cotiza." : `${cuandoSePaga(sedes.hoy, a.mitad, sedes.dia_de_la_mitad).replace(", el mes completo", " pagas el mes completo")}.`}</>
          : esAdmin
            ? <>Puedes dibujarla y armar contratos para ver el total. Para guardarlos, el dueño del supermercado tiene que agregarla al plan{aQuien}.</>
            : "En esta sede todavía no se guardan contratos, reservas ni planogramas. Si los necesitas, pídeselo a quien administra."}
      </span>
      {sedes.agregar !== undefined && (
        <button type="button" onClick={() => abrirAgregarSede(nombre)} data-agregar-sede-desde-inicio>Agregar esta sede</button>
      )}
    </section>
  );
}

/** «Sin pagar», al lado del selector de sede (a quien administra). */
export function RotuloSinPagar({ sede }: { sede: string | null }) {
  const sedes = useSedesDelPlan();
  if (!sedes || sedes.plan === "gratis" || !fueraDelPlan(sedes, sede) || esEjemploPorSede(sedes, sede)) return null;
  return <span className="plan-rotulo sede-sin-pagar" data-rotulo-sin-pagar>Sin pagar</span>;
}
