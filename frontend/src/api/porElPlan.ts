/**
 * ¿Este error es el 402 del PLAN GRATIS? (2026-11-23)
 *
 * `backend/app/plan.py` contesta 402 con la cabecera `X-Plan: gratis` cuando un
 * supermercado en plan gratis quiere escribir un contrato o una reserva. Es
 * OTRA cabecera que la del estado de cuenta (`X-Estado-Cuenta`), a propósito:
 * aquello es la cobranza (franja o bloqueo); esto abre «Activar el plan» encima
 * de la pantalla, sin tocar lo que la persona armó. Vale para todo camino que
 * escribe contratos —Contratos, la planilla, renovar, confirmar una reserva,
 * una participación, una repisa del 3D—: lo mira el interceptor de
 * `api/client.ts` y ninguna pantalla tiene que saberlo.
 *
 * Aparte y sin dependencias para poder probarla sola (`probar-plan.mjs`).
 */
export function esPorElPlan(err: unknown): boolean {
  const res = (err as { response?: { status?: number; headers?: unknown } } | null | undefined)?.response;
  if (res?.status !== 402) return false;
  // Axios deja los nombres en minúsculas; un 402 de otro origen (o un proxy
  // que corta la cabecera) no la trae y sigue su camino como cualquier error.
  const crudo = (res.headers as Record<string, unknown> | undefined)?.["x-plan"];
  return typeof crudo === "string" && crudo.trim().toLowerCase() === "gratis";
}
