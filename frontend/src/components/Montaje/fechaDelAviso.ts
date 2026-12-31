/**
 * Cuándo llegó un aviso de quien monta (ronda 17): «hoy, 8:40 a. m.» o «el 11
 * dic 2026, 3:20 p. m.», con la hora de Colombia. Puro.
 */
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const diaDe = (t: number) => new Date(t - 5 * 3_600_000).toISOString().slice(0, 10);

export function horaDelAviso(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(t);
}

export function fechaCorta(iso: string, ahora: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = diaDe(t);
  if (d === diaDe(ahora)) return `hoy, ${horaDelAviso(iso)}`;
  return `el ${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}, ${horaDelAviso(iso)}`;
}
