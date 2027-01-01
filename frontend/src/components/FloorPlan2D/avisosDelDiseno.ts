/** Un aviso de abajo de Diseñar el plano. */
export interface AvisoDelDiseno { id: number; texto: string; deshacer?: boolean }

/** El aviso que trae «Deshacer» (ronda 20, decisión 2 A): sólo el último que
 *  se puede deshacer. «Deshacer» vuelve UN paso atrás (como Ctrl Z y el de
 *  arriba), así que en un aviso de antes desharía otra cosa que la que dice.
 *  Puro: lo prueba `probar-ronda20`. */
export function ultimoQueSeDeshace(avisos: readonly AvisoDelDiseno[]): number | null {
  for (let i = avisos.length - 1; i >= 0; i--) if (avisos[i].deshacer) return avisos[i].id;
  return null;
}
