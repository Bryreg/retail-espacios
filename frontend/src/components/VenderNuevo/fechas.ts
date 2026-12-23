/** Las fechas del Vender nuevo, en español («29 dic 2026») y en ISO. Puro: lo
 *  prueba `scripts/probar-vender-nuevo.mjs`. */
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «2026-12-29» → «29 dic 2026». */
export function fechaEnTexto(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${+m[3]} ${MESES[+m[2] - 1]} ${m[1]}` : "";
}

const dosCifras = (n: number) => String(n).padStart(2, "0");
function valida(a: number, m: number, d: number): string | null {
  if (!(a >= 1900 && a <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCMonth() !== m - 1) return null;
  return `${a}-${dosCifras(m)}-${dosCifras(d)}`;
}

/** Lo escrito → ISO, o `null` si no se entiende. */
export function fechaDeTexto(t: string): string | null {
  const s = t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+de\s+/g, " ").replace(/\./g, "");
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return valida(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/.exec(s);
  if (m) {
    const k = LARGOS.findIndex((l) => l.startsWith(m![2]) && m![2].length >= 3);
    const i = k >= 0 ? k : MESES.indexOf(m[2].slice(0, 3));
    if (i >= 0) return valida(+m[3], i + 1, +m[1]);
  }
  return null;
}

export function masDias(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return `${f.getUTCFullYear()}-${dosCifras(f.getUTCMonth() + 1)}-${dosCifras(f.getUTCDate())}`;
}

