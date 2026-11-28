import { useEffect } from "react";
import { getMiPlan, type MiPlan } from "../../api/plan";
import { getSedesDeMiPlan, type SedesDeMiPlan } from "../../api/sedesDelPlan";
import { useFixtureStore } from "../../store/fixtureStore";
import { useAuthStore } from "../../store/authStore";
import { usePlanStore } from "../../store/planStore";

let enVuelo: { token: string; promesa: Promise<MiPlan | null> } | null = null;

/** Lee el plan del servidor y lo deja en el store. `null` si no se pudo: la
 *  pantalla sigue (sin rótulo de plan) y, llegado el caso, decide el servidor. */
export function leerPlan(): Promise<MiPlan | null> {
  const token = useAuthStore.getState().token;
  if (!token) return Promise.resolve(null);
  // Un solo pedido a la vez por sesión: al entrar lo piden a la par la franja,
  // el menú de la cuenta y el Inicio.
  if (enVuelo && enVuelo.token === token) return enVuelo.promesa;
  const promesa = (async () => {
    try {
      const plan = await getMiPlan();
      // La sesión pudo cambiar mientras se esperaba: lo leído era de la otra.
      if (useAuthStore.getState().token === token) usePlanStore.getState().setPlan(plan, token);
      return plan;
    } catch {
      return null;
    } finally {
      if (enVuelo?.token === token) enVuelo = null;
    }
  })();
  enVuelo = { token, promesa };
  return promesa;
}


/** ¿El supermercado SIGUE en plan gratis? Vuelve a preguntar: la operadora
 *  pudo activarlo mientras la pantalla estaba abierta, y entonces «Guardar
 *  contrato» tiene que guardar, no abrir «Activar el plan». Si no se puede
 *  preguntar, `false`: se manda el pedido y decide el servidor. */
export async function sigueGratis(): Promise<boolean> {
  const antes = usePlanStore.getState().plan;
  if (antes && antes.plan !== "gratis") return false;
  const ahora = await leerPlan();
  return ahora?.plan === "gratis";
}

/** Abre «Activar el plan» encima de la pantalla en uso. (Con el cobro por
 *  sede, el tablero lo dibuja como «Agregar la sede … a tu plan».) */
export function abrirActivarElPlan(): void {
  usePlanStore.getState().abrir();
}

// ─── El cobro por sede (2026-11-27) ─────────────────────────────────────────

let sedesEnVuelo: { token: string; promesa: Promise<SedesDeMiPlan | null> } | null = null;

/** Lee las sedes del plan y las deja en el store. `null` si no se pudo: la
 *  pantalla sigue sin rótulos y, llegado el caso, decide el servidor. */
export function leerSedes(): Promise<SedesDeMiPlan | null> {
  const token = useAuthStore.getState().token;
  if (!token) return Promise.resolve(null);
  if (sedesEnVuelo && sedesEnVuelo.token === token) return sedesEnVuelo.promesa;
  const promesa = (async () => {
    try {
      const sedes = await getSedesDeMiPlan();
      if (useAuthStore.getState().token === token) usePlanStore.getState().setSedes(sedes, token);
      return sedes;
    } catch {
      return null;
    } finally {
      if (sedesEnVuelo?.token === token) sedesEnVuelo = null;
    }
  })();
  sedesEnVuelo = { token, promesa };
  return promesa;
}

/** Las sedes del plan de esta sesión (`null` mientras no se leyeron). Con la
 *  regla apagada para este supermercado llega `{ aplica: false }` y nada de la
 *  pantalla cambia. */
export function useSedesDelPlan(): SedesDeMiPlan | null {
  const token = useAuthStore((s) => s.token);
  const sedes = usePlanStore((s) => (s.deSedes === token ? s.sedes : null));
  const de = usePlanStore((s) => s.deSedes);
  useEffect(() => {
    if (token && de !== token) void leerSedes();
  }, [token, de]);
  return sedes;
}

/** ¿Esa sede está fuera del plan? (`false` si no hay regla o si no se sabe;
 *  la de ejemplo, con la regla, siempre está fuera). */
/** ¿Es la sede de ejemplo (con la regla del cobro por sede)? */
export function esEjemploPorSede(sedes: SedesDeMiPlan | null, sede: string | null | undefined): boolean {
  return !!(sedes?.aplica && sede && sedes.sede_de_ejemplo && sede.trim().toUpperCase() === sedes.sede_de_ejemplo);
}

export function fueraDelPlan(sedes: SedesDeMiPlan | null, sede: string | null | undefined): boolean {
  if (!sedes?.aplica || !sede) return false;
  const nombre = sede.trim().toUpperCase();
  // La sede de ejemplo (2026-11-28): con la regla, nunca está en el plan
  // (es para practicar; no guarda nada nuevo ni se paga).
  if (sedes.sede_de_ejemplo && nombre === sedes.sede_de_ejemplo) return true;
  const fila = sedes.sedes?.find((s) => s.sede === nombre);
  return !fila?.en_plan;
}

/** ¿La sede SIGUE fuera del plan? Vuelve a preguntar (la pudieron agregar con
 *  la pantalla abierta). Si no se puede preguntar, `false`: decide el servidor.
 *  Si está fuera, abre «Agregar la sede … a tu plan» y no se manda nada. */
export async function sedeSinPagar(sede: string | null | undefined): Promise<boolean> {
  const antes = usePlanStore.getState().sedes;
  if (antes && !antes.aplica) return false;
  const ahora = await leerSedes();
  if (!fueraDelPlan(ahora, sede)) return false;
  usePlanStore.getState().abrirSede((sede ?? "").trim().toUpperCase());
  return true;
}

/** «Agregar esta sede»: la sede elegida en el selector. */
export function abrirAgregarSede(sede?: string | null): void {
  const nombre = (sede ?? useFixtureStore.getState().sede ?? "").trim().toUpperCase();
  if (nombre) usePlanStore.getState().abrirSede(nombre);
}

/** El plan de esta sesión (o `null` mientras no se leyó). Lo pide una vez por
 *  sesión; lo vuelven a pedir el diálogo al abrirse y `sigueGratis`. */
export function usePlan(): MiPlan | null {
  const token = useAuthStore((s) => s.token);
  const plan = usePlanStore((s) => (s.de === token ? s.plan : null));
  const de = usePlanStore((s) => s.de);
  useEffect(() => {
    if (token && de !== token) void leerPlan();
  }, [token, de]);
  return plan;
}

/** «por supermercado» / «por sede». */
export const unidadDelPrecio = (u: "supermercado_mes" | "sede_mes"): string =>
  u === "sede_mes" ? "al mes por sede" : "al mes por supermercado";

/** El descuento por cantidad de sedes y desde cuántas se cotiza, en una frase;
 *  `null` si el servidor no mandó ninguna de las dos cosas. Las mismas palabras
 *  que la página pública (`scripts/sitio/config.mjs`, `detalleDelPrecio`). */
export function detalleDelPrecio(
  p: { descuento?: { desde_sede: number; pct: number; valor_cop: number }; cotizar_mas_de_sedes?: number },
  pesos: (n: number) => string,
): string | null {
  const frases: string[] = [];
  if (p.descuento) {
    frases.push(`Con ${p.descuento.desde_sede} sedes o más, cada sede cuesta ${pesos(p.descuento.valor_cop)} al mes (${p.descuento.pct} % menos).`);
  }
  if (p.cotizar_mas_de_sedes) frases.push(`Con más de ${p.cotizar_mas_de_sedes} sedes, el valor se cotiza.`);
  return frases.length ? frases.join(" ") : null;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** `2026-11-23` → «23 nov 2026»: la fecha corta de toda la app. */
export function fechaCorta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MESES[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** Se va al checkout de Wompi (la dirección la arma y la firma el servidor).
 *  Una navegación y no un formulario: la política de contenido no deja mandar
 *  formularios a otro origen (`form-action 'self'`). */
export function irAlCheckout(url: string): void {
  if (!/^https:\/\/checkout\.wompi\.co\//.test(url)) throw new Error("La dirección del pago no es la de Wompi.");
  window.location.assign(url);
}
