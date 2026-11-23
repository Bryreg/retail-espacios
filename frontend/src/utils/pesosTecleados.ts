/**
 * Un monto en pesos ENTEROS escrito como se escribe acá: «450.000»,
 * «450000», «$ 450.000», «$450.000» o «450,000» (un teclado en inglés).
 *
 * **El punto nunca es decimal.** Un campo de tarifa era `type=number` y
 * «250.000» se guardaba como 250 —mil veces menos— con «Guardado» al lado:
 * una tarifa así rompe «paga por debajo» de Pendientes sin que nadie lo vea.
 *
 * Las reglas:
 * - Sólo cifras: tal cual.
 * - Cifras en grupos de TRES separados por punto (o por coma, siempre el
 *   mismo): miles.
 * - Al final, una coma con una o dos cifras son centavos, y se descartan
 *   (`450.000,50` → 450.000): la tarifa es al peso.
 * - Cualquier otra cosa («250.00», «4.5», «abc») no se entiende: `null`, y el
 *   campo lo dice en vez de guardar otro número.
 *
 * Puro, sin React: lo prueba `probar-pesos.mjs`.
 */

export interface PesosLeidos {
  /** Los pesos, 0 si el campo está vacío, o `null` si no se entiende. */
  valor: number | null;
  /** Por qué no se entiende (o `null`). */
  error: string | null;
}

export const EJEMPLO_DE_PESOS = "450.000";

export function leerPesos(texto: string): PesosLeidos {
  const t = (texto ?? "").replace(/[$\s ]/g, "").replace(/^COP/i, "");
  if (!t) return { valor: 0, error: null };
  // Los centavos van con coma y una o dos cifras, después de los miles.
  const m = t.match(/^(\d+|\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*)(?:,\d{1,2})?$/);
  if (!m) {
    return { valor: null, error: `No se entiende el monto: escribilo en pesos, por ejemplo ${EJEMPLO_DE_PESOS}.` };
  }
  // «450,000,50»: la coma de los miles no puede ser también la de los centavos.
  if (m[2] === "," && /,\d{1,2}$/.test(t)) {
    return { valor: null, error: `No se entiende el monto: escribilo en pesos, por ejemplo ${EJEMPLO_DE_PESOS}.` };
  }
  const n = Number(m[1].replace(/[.,]/g, ""));
  return Number.isSafeInteger(n) ? { valor: n, error: null } : { valor: null, error: "El monto es demasiado grande." };
}

/** Los pesos como se leen en el campo: 450000 → «450.000»; 0 → «». */
export function textoDePesos(n: number | null | undefined): string {
  return n && n > 0 ? Math.round(n).toLocaleString("es-CO") : "";
}
