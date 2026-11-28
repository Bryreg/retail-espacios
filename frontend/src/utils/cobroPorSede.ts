/**
 * El cobro por sede (2026-11-27), dicho en palabras: las fechas escritas para
 * el cliente («Hasta el 15 de diciembre se paga el mes completo; desde el 16,
 * la mitad. Hoy es 20 de diciembre…»). Puro y sin dependencias: lo prueba
 * `scripts/probar-plan.mjs`.
 *
 * Se cobra por MES CALENDARIO: agregar una sede hasta el día 15 inclusive
 * cuesta el mes completo; desde el 16, la mitad. La regla, en el servidor
 * (`backend/app/services/cobro_por_sede.py`); acá sólo se escribe.
 */

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

function partes(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** `2026-12-20` → «20 de diciembre». */
export function fechaLarga(iso: string): string {
  const p = partes(iso);
  return p ? `${p[2]} de ${MESES[p[1] - 1]}` : iso;
}

/** `2026-12` → «diciembre». */
export function nombreDelMes(periodo: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(periodo);
  return m ? MESES[Number(m[2]) - 1] ?? periodo : periodo;
}

/** El día siguiente al fin de mes: `2026-12-31` → `2027-01-01`. */
export function primeroDelMesSiguiente(finDeMes: string): string {
  const p = partes(finDeMes);
  if (!p) return finDeMes;
  const [a, m] = p[1] === 12 ? [p[0] + 1, 1] : [p[0], p[1] + 1];
  return `${a}-${String(m).padStart(2, "0")}-01`;
}

/** «Hasta el 15 de diciembre se paga el mes completo; desde el 16, la mitad.» */
export function reglaDelMes(hoy: string, diaDeLaMitad = 15): string {
  const p = partes(hoy);
  if (!p) return "";
  return `Hasta el ${diaDeLaMitad} de ${MESES[p[1] - 1]} se paga el mes completo; desde el ${diaDeLaMitad + 1}, la mitad.`;
}

/** «Hoy es 20 de diciembre: pagas la mitad y NORTE queda en tu plan hasta el
 *  31 de diciembre.» */
export function hoyPagas(hoy: string, finDeMes: string, sede: string, mitad: boolean): string {
  return `Hoy es ${fechaLarga(hoy)}: ${mitad ? "ya pasó la mitad del mes, así que pagas la mitad" : "pagas el mes completo"}`
    + ` y ${sede} queda en tu plan hasta el ${fechaLarga(finDeMes)}.`;
}

/** Lo corto, para una línea: «hasta el 15 de diciembre, el mes completo; desde
 *  el 16, la mitad» o, pasado el 15, «desde el 16 de diciembre, este mes se
 *  paga la mitad». */
export function cuandoSePaga(hoy: string, mitad: boolean, diaDeLaMitad = 15): string {
  const p = partes(hoy);
  if (!p) return "";
  const mes = MESES[p[1] - 1];
  return mitad
    ? `desde el ${diaDeLaMitad + 1} de ${mes}, este mes se paga la mitad`
    : `hasta el ${diaDeLaMitad} de ${mes}, el mes completo; desde el ${diaDeLaMitad + 1}, la mitad`;
}

/** «2 contratos, 1 reserva y 1 planograma publicado» (o «sin contratos,
 *  reservas ni planogramas»). */
export function usoEnPalabras(uso: { contratos: number; reservas: number; planogramas: number } | null | undefined): string {
  if (!uso) return "sin contratos, reservas ni planogramas";
  const cosas: string[] = [];
  const n = (k: number, uno: string, varios: string) => { if (k > 0) cosas.push(`${k} ${k === 1 ? uno : varios}`); };
  n(uso.contratos, "contrato", "contratos");
  n(uso.reservas, "reserva", "reservas");
  n(uso.planogramas, "planograma publicado", "planogramas publicados");
  if (!cosas.length) return "sin contratos, reservas ni planogramas";
  return cosas.length === 1 ? cosas[0] : `${cosas.slice(0, -1).join(", ")} y ${cosas[cosas.length - 1]}`;
}
