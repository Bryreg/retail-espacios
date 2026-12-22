/**
 * Vender varios muebles a varios proveedores SIN cambiar la base (etapa 3 del
 * rediseño; decisión del dueño, 2026-12-22): «Tu venta» se parte en PEDIDOS de
 * hoy (`POST /api/contratos/vender`, uno por proveedor, marca, correo y
 * fechas). Cada pedido es todo o nada; entre pedidos no hay transacción: se
 * revisan todos antes de firmar (`?validar=1`, la vista previa del motor) y se
 * guardan uno tras otro. Si uno falla a la mitad, lo guardado se queda y lo que
 * falló sigue en «Tu venta». Puro: lo corre `scripts/probar-vender-nuevo.mjs`.
 */
import type { CaraElegida } from "../Contrato/Contrato";

/** Lo que una fila cambia respecto de lo común (el lápiz). */
export interface Propio {
  desde?: string;
  hasta?: string;
  proveedor?: string;
  marca?: string;
}

export interface Comun {
  proveedor: string;
  marca: string;
  correo: string;
  desde: string;
  hasta: string;
}

export interface Grupo {
  clave: string;
  proveedor: string;
  marca: string;
  correo: string;
  desde: string;
  hasta: string;
  /** ¿Es el de lo común? (el primero; sus fechas mueven las del plano). */
  comun: boolean;
  espacios: CaraElegida[];
}

/** La cara de un espacio (una parte va con su cara: el lápiz es de la fila). */
export const caraDe = (e: Pick<CaraElegida, "fixture" | "face">) => `${e.fixture.id}-${e.face}`;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** El correo de un proveedor: el suyo si se escribió, el común si es el
 *  proveedor común, si no ninguno. */
export function correoDe(proveedor: string, comun: Comun, correos: Record<string, string>): string {
  const k = norm(proveedor);
  if (correos[k] !== undefined) return correos[k];
  return k === norm(comun.proveedor) ? comun.correo : "";
}

/** Los pedidos de la venta, en orden: primero el de lo común, después los
 *  demás en el orden en que aparecen sus muebles. */
export function agrupar(espacios: readonly CaraElegida[], comun: Comun, propios: Readonly<Record<string, Propio>>,
  correos: Readonly<Record<string, string>> = {}): Grupo[] {
  const grupos = new Map<string, Grupo>();
  const delComun = `${norm(comun.proveedor)}|${norm(comun.marca)}|${comun.desde}|${comun.hasta}`;
  for (const e of espacios) {
    const p = propios[caraDe(e)] ?? {};
    const proveedor = (p.proveedor ?? comun.proveedor).trim();
    const marca = (p.marca ?? comun.marca).trim();
    const desde = p.desde || comun.desde;
    const hasta = p.hasta || comun.hasta;
    const clave = `${norm(proveedor)}|${norm(marca)}|${desde}|${hasta}`;
    const g = grupos.get(clave) ?? {
      clave, proveedor, marca, correo: correoDe(proveedor, comun, correos), desde, hasta, comun: clave === delComun, espacios: [],
    };
    g.espacios.push(e);
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((a, b) => Number(b.comun) - Number(a.comun));
}

/** Cuántos muebles (caras) y cuántos proveedores tiene la venta. */
export function cuentaDeLaVenta(grupos: readonly Grupo[]): { muebles: number; proveedores: number } {
  const caras = new Set<string>();
  const proveedores = new Set<string>();
  for (const g of grupos) {
    for (const e of g.espacios) caras.add(caraDe(e));
    if (g.proveedor.trim()) proveedores.add(norm(g.proveedor));
  }
  return { muebles: caras.size, proveedores: proveedores.size };
}

/** «Vendes 4 muebles a 2 proveedores» (decisión del dueño: nada de «en un
 *  contrato», que hoy son contratos de un mueble cada uno). */
export function fraseDeLaVenta(muebles: number, proveedores: number, apartando = false): string {
  const verbo = apartando ? "Apartas" : "Vendes";
  const m = `${muebles} ${muebles === 1 ? "mueble" : "muebles"}`;
  if (proveedores <= 1) return `${verbo} ${m}${proveedores === 1 ? " a 1 proveedor" : ""}.`;
  return `${verbo} ${m} a ${proveedores} proveedores.`;
}

/** Lo que dice la pantalla cuando un pedido falla a la mitad. */
export function textoDelCorte(firmados: readonly string[], fallados: readonly string[], motivo: string): string {
  const f = firmados.length ? `Quedaron firmados: ${firmados.join(", ")}.` : "No se firmó nada.";
  const n = fallados.length ? ` No se firmaron: ${fallados.join(", ")}${motivo ? ` (${motivo.replace(/\.$/, "")})` : ""}. Siguen en «Tu venta» para reintentar.` : "";
  return f + n;
}
