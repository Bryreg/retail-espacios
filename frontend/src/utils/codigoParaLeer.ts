import { codigoVisibleDe, partirCodigo } from "./partes";

/**
 * El código de un espacio como lo escribe la pantalla (`codigoVisibleDe`), a
 * partir del código corto que guarda la base: «PUN-02-EN2» → «PUN-02·EN2»,
 * «GON-02-PC1» → «GON-02·A·PC1» (de un mueble de dos caras), «GON-05-B» →
 * «GON-05·B». Montajes, el enlace de montaje y su formulario decían la forma
 * con guiones, e Indicadores y Pendientes la del punto (2026-11-22).
 *
 * `doble`: si el mueble tiene dos caras (`isDoubleGondola`/`carasDe`). Sin
 * saberlo, la cara A va sin su letra.
 */
export function codigoParaLeer(corto: string, doble = false): string {
  const p = partirCodigo(corto);
  return codigoVisibleDe(p.base, p.cara, doble || p.cara === "B", p.parte);
}
