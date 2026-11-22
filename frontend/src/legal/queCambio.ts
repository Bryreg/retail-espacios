/**
 * Qué cambió en la versión vigente de la política, para el aviso que pide
 * aceptarla de nuevo (2026-11-22): decía «Actualizamos la Política…» sin decir
 * qué versión ni qué cambió. Sale de la fila de la versión en «Historial de
 * versiones» (§11) del mismo documento que se publica, así que no hay un
 * segundo texto que mantener.
 */

/** La versión vigente: «**Versión: 2026-11-v4 · …**» del encabezado. */
export function versionDeLaPolitica(md: string): string | null {
  const m = /\*\*Versión:\s*([0-9]{4}-[0-9]{2}-v\d+)/.exec(md);
  return m ? m[1] : null;
}

/** El texto de la fila de esa versión en el historial, sin las marcas de
 *  markdown (negrita, cursiva, código). `null` si no está. */
export function queCambioEn(md: string, version: string): string | null {
  for (const linea of md.split("\n")) {
    const t = linea.trim();
    if (!t.startsWith("|")) continue;
    const celdas = t.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
    if (celdas.length < 2) continue;
    if (celdas[0].replace(/[*`]/g, "").trim() !== version) continue;
    return celdas.slice(1).join(" | ").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*([^*\s][^*]*?)\*/g, "$1").replace(/`(.+?)`/g, "$1");
  }
  return null;
}

/** Lo que muestra el aviso: la versión y qué cambió. */
export function novedadesDeLaPolitica(md: string): { version: string; texto: string | null } | null {
  const version = versionDeLaPolitica(md);
  return version ? { version, texto: queCambioEn(md, version) } : null;
}
