/**
 * El primer día en que una cara tomada vuelve a estar libre, para «Vendidos o
 * apartados en tus fechas» del Vender nuevo (etapa 3). Con la MISMA cuenta que
 * pinta el plano y la escalera (`daysTakenInRange`), y mirando sólo los días
 * que pueden ser: el siguiente al último de las fechas y el siguiente al fin
 * de cada cosa que la toma (la cara y sus partes o participaciones).
 */
import { daysTakenInRange } from "../../types/fixtures";
import { toISODate } from "../../types/seasons";

type Ocupa = Parameters<typeof daysTakenInRange>[0];

const diaSiguiente = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
const deISO = (s: string) => { const [a, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };

export function diaEnQueSeLibera(cara: Ocupa & { tambien?: Ocupa[] }, hasta: Date): string | null {
  const todas: Ocupa[] = [cara, ...(cara.tambien ?? [])];
  const libre = (d: Date) => todas.every((o) => daysTakenInRange(o, d, d) === 0);
  const candidatos = [diaSiguiente(hasta), ...todas.flatMap((o) => (o.endDate ? [diaSiguiente(deISO(o.endDate))] : []))]
    .filter((d) => d > hasta)
    .sort((a, b) => a.getTime() - b.getTime());
  const d = candidatos.find(libre);
  return d ? toISODate(d) : null;
}
