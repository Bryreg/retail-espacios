/**
 * Vender varios muebles a varios proveedores: «Tu venta» se parte en PEDIDOS,
 * uno por proveedor, marca, correo y fechas (etapa 3), y desde la etapa 4 todos
 * van JUNTOS en una venta (`POST /api/ventas`, todo o nada): si una línea no
 * entra, no se firma nada. Puro: lo corre `scripts/probar-vender-nuevo.mjs`.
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

/** Editar el contrato ENTERO de un proveedor (2026-12-31): un pedido por
 *  mueble, porque cada uno es SU contrato (su huella). Lo común y lo propio,
 *  como `agrupar`; el orden, el de los muebles. */
export function agruparPorMueble(espacios: readonly CaraElegida[], comun: Comun, propios: Readonly<Record<string, Propio>>,
  correos: Readonly<Record<string, string>> = {}): Grupo[] {
  const delComun = `${norm(comun.proveedor)}|${norm(comun.marca)}|${comun.desde}|${comun.hasta}`;
  return espacios.map((e) => {
    const p = propios[caraDe(e)] ?? {};
    const proveedor = (p.proveedor ?? comun.proveedor).trim();
    const marca = (p.marca ?? comun.marca).trim();
    const desde = p.desde || comun.desde;
    const hasta = p.hasta || comun.hasta;
    const clave = `${norm(proveedor)}|${norm(marca)}|${desde}|${hasta}`;
    return { clave, proveedor, marca, correo: correoDe(proveedor, comun, correos), desde, hasta, comun: clave === delComun, espacios: [e] };
  });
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

/** «Vendes 4 muebles en un contrato, a 2 proveedores» (el dibujo aprobado,
 *  ronda 14 y 15): desde la etapa 4 la venta es UNA, firmada de una vez. */
export function fraseDeLaVenta(muebles: number, proveedores: number, apartando = false): string {
  const verbo = apartando ? "Apartas" : "Vendes";
  const m = `${muebles} ${muebles === 1 ? "mueble" : "muebles"} en un contrato`;
  return proveedores > 1 ? `${verbo} ${m}, a ${proveedores} proveedores.` : `${verbo} ${m}.`;
}
