/**
 * Las cuentas de las páginas de Planogramas (etapa F9 del rediseño, MAPA §4):
 * frentes, «Ubicar en la cara» con − y +, «Agregar productos», «Pasar al
 * borrador» y el acomodo de las piezas en franjas. Puro (sin React ni red).
 *
 * El dibujo mide en frentes: **cada frente es el 5 % de la cara** («Cambia los
 * frentes de cada producto con − y +. Cada frente es el 5 % de la cara; el que
 * sigue en la guía cede o recibe el espacio»). La base guarda el % de cada
 * pieza (en puntos básicos) y su lugar en la cara; los frentes salen del %.
 * Cada cambio vuelve a acomodar las piezas en franjas de izquierda a derecha,
 * en el orden de la guía y sin pisar lo vendido (`acomodarSolas`, la misma
 * cuenta exacta del servidor).
 */
import type { Poligono } from "../../utils/zonasGeometria";
import type { Exclusion } from "../../utils/zonasGeometria";
import { acomodarSolas, cajaDe, poligonoDeRect } from "../../utils/piezas";
import type { PiezaEnEdicion } from "../../utils/planograma";
import type { ProductoDelReparto } from "../../api/avisosDeQuienMonta";

/** Un frente: el 5 % de la cara (el dibujo, `frentes()`). */
export const PB_POR_FRENTE = 500;
/** Lo menos que se le deja a un producto: 1 % (sin topes todavía: «Para decidir»). */
export const PB_MINIMO = 100;

/** Los frentes por entrepaño de un %. */
export const frentesDe = (pb: number): number => Math.round(pb / PB_POR_FRENTE);
/** «7», o «menos de 1». */
export const textoDeFrentes = (pb: number): string => (pb > 0 && frentesDe(pb) === 0 ? "menos de 1" : String(frentesDe(pb)));

/** «35 %», «14,4 %». */
export const pct = (pb: number): string => `${String(Math.round(pb) / 100).replace(".", ",")} %`;
/** «+10 pp», «−10 pp», «0 pp». */
export const pp = (pb: number): string => {
  const n = Math.round(pb) / 100;
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${String(Math.abs(n)).replace(".", ",")} pp`;
};

/** Las piezas en el orden de la guía: de izquierda a derecha (las sin ubicar, al final). */
export function enElOrdenDeLaGuia<T extends { vertices: Poligono | null }>(piezas: readonly T[]): T[] {
  const con = piezas.map((p, i) => ({ p, i, caja: p.vertices ? cajaDe([p.vertices]) : null }));
  con.sort((a, b) => {
    if (!a.caja || !b.caja) return a.caja ? -1 : b.caja ? 1 : a.i - b.i;
    return (a.caja.u0 - b.caja.u0) || (b.caja.v1 - a.caja.v1) || a.i - b.i;
  });
  return con.map((x) => x.p);
}

/** − o + de un frente al producto `i` (en el orden de la guía): el que sigue
 *  cede o recibe (el último, con el de antes). null si no se puede (nadie
 *  queda con menos de 1 %, y hacen falta dos). */
export function cambiarUnFrente<T extends { pb: number }>(piezas: readonly T[], i: number, d: 1 | -1): T[] | null {
  if (piezas.length < 2 || i < 0 || i >= piezas.length) return null;
  const j = i + 1 < piezas.length ? i + 1 : i - 1;
  const a = piezas[i].pb + d * PB_POR_FRENTE, b = piezas[j].pb - d * PB_POR_FRENTE;
  if (a < PB_MINIMO || b < PB_MINIMO) return null;
  return piezas.map((p, k) => (k === i ? { ...p, pb: a } : k === j ? { ...p, pb: b } : p));
}

/** «Agregar a la cara»: en una cara vacía los productos se reparten lo libre
 *  en partes iguales; si ya tiene, cada nuevo entra con 1 frente que cede el
 *  más grande (o la mitad del más grande, si es chico). */
export function agregarAlReparto(piezas: readonly { destinoId: number; pb: number }[], nuevos: readonly number[], libre: number):
  { destinoId: number; pb: number }[] {
  const fuera = piezas.map((p) => ({ ...p }));
  const ya = new Set(fuera.map((p) => p.destinoId));
  const solos = nuevos.filter((n) => !ya.has(n));
  if (solos.length === 0) return fuera;
  if (fuera.length === 0) {
    const parte = Math.floor(libre / solos.length);
    return solos.map((destinoId, i) => ({ destinoId, pb: parte + (i === 0 ? libre - parte * solos.length : 0) }));
  }
  for (const destinoId of solos) {
    const mayor = fuera.reduce((m, p) => (p.pb > m.pb ? p : m), fuera[0]);
    const cede = Math.min(PB_POR_FRENTE, Math.floor(mayor.pb / 2));
    if (cede < PB_MINIMO) continue;
    mayor.pb -= cede;
    fuera.push({ destinoId, pb: cede });
  }
  return fuera;
}

/** «Pasar al borrador»: cada producto con lo sugerido (lo escrito a mano, con
 *  lo suyo). Nadie queda con menos de 1 % (lo pone el que más tiene), y la
 *  suma es la de hoy. */
export function conLoSugerido<T extends { destinoId: number; pb: number }>(piezas: readonly T[], productos: readonly ProductoDelReparto[]): T[] {
  const sug = new Map(productos.map((p) => [p.destino_id, p.sugerido_pb]));
  const total = piezas.reduce((s, p) => s + p.pb, 0);
  const fuera = piezas.map((p) => ({ ...p, pb: Math.max(PB_MINIMO, sug.get(p.destinoId) ?? p.pb) }));
  const dif = total - fuera.reduce((s, p) => s + p.pb, 0);
  if (dif !== 0 && fuera.length) {
    const mayor = fuera.reduce((m, p) => (p.pb > m.pb ? p : m), fuera[0]);
    mayor.pb += dif;
  }
  return fuera;
}

/** Las piezas en franjas, de izquierda a derecha en este orden, sin pisar lo
 *  vendido con lugar. La que no entra queda sin ubicar (`vertices: null`). */
export function acomodarEnFranjas(sup: { ancho: number; alto: number; exclusiones: readonly Exclusion[] },
  piezas: readonly { destinoId: number; pb: number }[], vendido: readonly Poligono[][]): PiezaEnEdicion[] {
  const cara = { ancho: sup.ancho, alto: sup.alto, exclusiones: sup.exclusiones };
  const fijas = vendido.filter((P) => P.length).map((poligonos, i) => ({ spaceId: -(i + 1), poligonos }));
  const puestas = acomodarSolas(cara, piezas.map((p) => ({ spaceId: p.destinoId, pb: p.pb })), fijas, () => true);
  return piezas.map((p) => {
    const r = puestas.get(p.destinoId);
    return { destinoId: p.destinoId, pb: p.pb, vertices: r ? poligonoDeRect(r) : null };
  });
}

/** Las dos reglas fijas de «Sugerir el reparto» (ronda 20, decisión 5 A), como
 *  las dice la frase de arriba de la tabla. Las aplica el servidor
 *  (`services/ofrecer.py › reparto`); no se configuran ni se guardan. */
export const REGLAS_FIJAS = "Nadie baja de 1 frente (el 5 % de la cara). Un producto con menos de 13 semanas de ventas se queda con lo que tiene hoy.";

/** La línea de «Qué se mide» (ronda 20, decisión 6 A). */
export const SE_MIDE_ASI = "Se abre así cada vez. Si tu ERP no manda las unidades de todos los productos, mide en pesos y lo dice. Las «Sugerencias de reparto» del Panel de planogramas miden igual.";

/** El porqué de un producto en «Sugerir el reparto» (§4.2). */
export function porqueDe(p: ProductoDelReparto, umbral = 100): string {
  if (!p.con_erp) return "Escrito a mano: no tiene ventas del ERP, se queda con lo que tiene.";
  if (p.regla === "nuevo") return "Tiene menos de 13 semanas de ventas: se queda con lo que tiene hoy.";
  const dif = p.sugerido_pb - p.hoy_pb;
  const vende = p.ventas_pb ?? 0;
  if (p.regla === "minimo") return `Vende el ${pct(vende)} de lo de la cara: queda con 1 frente, el mínimo.`;
  if (vende === 0) return "No vendió en estas semanas.";
  if (Math.abs(dif) < umbral) return `Vende el ${pct(vende)} de lo de la cara: queda casi igual.`;
  return `Vende el ${pct(vende)} de lo de la cara: ${dif > 0 ? "sube" : "baja"} ${String(Math.abs(Math.round(dif) / 100)).replace(".", ",")} puntos.`;
}
