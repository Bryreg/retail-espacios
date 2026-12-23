import { alMesDe, meses } from "../../utils/meses";

/**
 * La plata de Supervisar en UNA unidad a la vez (rediseño, PR 2; dibujo
 * aprobado en `docs/maquetas/rediseno-2026-10/supervisar.html`, paso 4).
 *
 * Lo que guarda un contrato es el TOTAL de todo su plazo (`monthly_rent`, que
 * Vender nunca prorrateó: `docs/rediseno/vender-api.md` §1). Supervisar decía
 * «al mes» al lado de ese total, y con un contrato de tres meses la cifra
 * salía tres veces más grande de lo que entra en un mes. Ahora hay UN selector
 * en la franja —«Plata: Al mes | Total»— y lo siguen las tres cosas que dicen
 * plata: las cifras, la columna de valor de «Estado por espacio» y «Quién
 * paga el canon». Nunca dos unidades en pantalla a la vez.
 *
 *  · **Al mes**: el total de cada contrato repartido en SUS meses, con la
 *    cuenta de `utils/meses.ts` (la gemela de `services/meses.py`, con los
 *    mismos casos). Nada de dividir por 30 a mano: del 1 al 30 de noviembre es
 *    un mes, del 1 de noviembre al 31 de enero son tres.
 *  · **Total**: lo firmado.
 *
 * Un contrato que se cobra por % de las ventas no tiene total: cuenta lo que ya
 * se cargó en sus cortes (`GET /api/cobros`), con la misma regla —al mes es lo
 * cargado repartido en los meses del contrato—. Una reserva no cuenta nunca
 * (`conLaReserva` en `DashboardView`). La tarifa de referencia está escrita al
 * mes: en «Total» se multiplica por los meses del periodo que se está mirando.
 *
 * Sólo para quien administra: el trabajador no ve plata, ni el selector. Lo
 * que se elige se recuerda en este navegador (`useUnidadDePlata.ts`).
 *
 * Puro y sin React: lo carga `probar-comercial` tal cual.
 */

export type UnidadDePlata = "mes" | "total";

/** El encabezado de la columna de valor de la tabla. */
export const ROTULO_DEL_VALOR: Record<UnidadDePlata, string> = {
  mes: "Valor al mes",
  total: "Valor total",
};

/** Al peso, con los medios hacia arriba (la cuenta de `utils/meses.ts`). */
function alPeso(x: number): number {
  return Math.floor(x + 0.5);
}

/** El total de un contrato en la unidad elegida. Sin fechas que se entiendan
 *  (`meses` da 0) se queda con el total: no se inventa un plazo. */
export function enLaUnidad(total: number, desde: string, hasta: string, unidad: UnidadDePlata): number {
  if (!(total > 0)) return 0;
  if (unidad === "total") return total;
  return alMesDe(total, desde, hasta);
}

/** Lo mínimo de un contrato por % de las ventas que hace falta para contarlo. */
export interface CobroParaContar {
  desde: string;
  hasta: string;
  /** Lo cargado en todos sus cortes. */
  cobrado: number;
  cortes: { periodo_desde: string; periodo_hasta: string; monto: number }[];
}

/** «$ 0 · todavía sin corte»: cómo se dice un contrato por % de las ventas que
 *  todavía no tiene ningún corte (decisión del dueño, 23 dic 2026). */
export const TODAVIA_SIN_CORTE = "todavía sin corte";

/** El último corte cargado (el de `periodo_hasta` más tardío), o null. */
export function ultimoCorte<T extends { periodo_desde: string; periodo_hasta: string }>(cortes: readonly T[]): T | null {
  let u: T | null = null;
  for (const c of cortes) if (!u || c.periodo_hasta > u.periodo_hasta) u = c;
  return u;
}

/** Lo que un contrato por % de las ventas suma «al mes» en «Valor contratado»:
 *  lo de su ÚLTIMO corte, repartido en los meses de ese corte (uno «al final»
 *  cubre todo el contrato). No el promedio de lo cobrado en todo el plazo ni un
 *  mínimo: decisión del dueño (22 dic 2026, ronda 15). Sin corte todavía, 0. */
export function alMesDelCobro(c: CobroParaContar): number {
  const u = ultimoCorte(c.cortes);
  return u ? enLaUnidad(u.monto, u.periodo_desde, u.periodo_hasta, "mes") : 0;
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «oct 2026»: el mes de un corte, por su último día (`2026-10-31`). */
export function mesDelCorte(iso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${MESES_CORTOS[Number(m[2]) - 1]} ${m[1]}` : iso;
}

/** Un contrato por % de las ventas en la unidad elegida: «Al mes», lo del
 *  último corte (`alMesDelCobro`); «Total», lo cargado en todos sus cortes. */
export function cobroEnLaUnidad(c: CobroParaContar, unidad: UnidadDePlata): number {
  return unidad === "mes" ? alMesDelCobro(c) : enLaUnidad(c.cobrado, c.desde, c.hasta, "total");
}

/** Una tarifa de referencia (que es AL MES) en la unidad elegida: en «Total»,
 *  por los meses del periodo que se está mirando. */
export function tarifaEnLaUnidad(tarifaAlMes: number, desde: string, hasta: string, unidad: UnidadDePlata): number {
  if (!(tarifaAlMes > 0)) return 0;
  if (unidad === "mes") return tarifaAlMes;
  const m = meses(desde, hasta);
  return m > 0 ? alPeso(tarifaAlMes * m) : tarifaAlMes;
}

/** «Bajo tarifa de referencia» vive en `utils/meses.ts`: la cuenta la hace
 *  `kpis`, que también corre con Vender abierto, y Vender no alcanza este
 *  módulo (`probar-vender`). Se re-exporta para las pruebas. */
export { bajoLaTarifa } from "../../utils/meses";

/** «8 % de las ventas», con la coma de acá («7,5 %»). */
export function textoDelCobro(porcentaje: number): string {
  return `${Number(porcentaje).toLocaleString("es-CO", { maximumFractionDigits: 2 })} % de las ventas`;
}

/** «8 % ventas»: la celda de la tabla, donde no entra la frase entera. */
export function textoCortoDelCobro(porcentaje: number): string {
  return `${Number(porcentaje).toLocaleString("es-CO", { maximumFractionDigits: 2 })} % ventas`;
}
