/** Lo que comparten los pasos del Vender nuevo. */
import type { Contrato, LineaDelContrato } from "../Contrato/Contrato";
import { pesosExactos, diaConAnio } from "../../utils/edicionDeContrato";
import { textoDeMeses } from "../../utils/meses";

export const plata = pesosExactos;
export const dia = diaConAnio;
export const meses = textoDeMeses;

/** Lo que vale la línea al mes, como se ofrece: lo escrito si es «al mes»; si
 *  es un total, repartido en los meses del contrato. */
export function alMes(l: LineaDelContrato, c: Contrato): number {
  if (l.modo === "mensual") return l.numero;
  return c.nMeses > 0 ? Math.round(l.numero / c.nMeses) : l.numero;
}

/** ¿La línea lleva precio? (un % sin elegir o unas partes sin marcar, no). */
export const conPrecio = (l: LineaDelContrato) => !l.sinElegir && !(l.tipo === "pc" && l.pb <= 0);

/** Sacar la línea de la venta, con sus partes (lo mismo que la «×» de hoy). */
export function quitarLinea(l: LineaDelContrato, c: Contrato) {
  if (l.tipo === "partes" && l.items.length > 0) {
    for (const it of l.items) c.onQuitar(l.fixture.id, l.face, it.parte ?? undefined);
    c.onQuitar(l.fixture.id, l.face);
  } else c.onQuitar(l.fixture.id, l.face, l.tipo === "pieza" ? l.parte ?? undefined : undefined);
}

/** Lo que choca de la línea, en palabras que puede leer el proveedor (sin
 *  nombres ni plata): lo que dijo el servidor gana. */
export function choqueDe(l: LineaDelContrato): string | null {
  if (l.rechazo?.mensaje) return l.rechazo.mensaje;
  if (l.choqueServidor.length) return l.choqueServidor.join(" ");
  if (l.tipo === "pc") {
    if (l.disponibilidad !== "libre") return "No queda nada libre de esta cara en estas fechas.";
    return l.noEntra ? "Ya no entra ese porcentaje en estas fechas." : null;
  }
  if (l.disponibilidad === "libre") return null;
  return l.disponibilidad === "parcial" ? "Choca con otra venta: parte de sus fechas ya está vendida." : "Choca con otra venta en sus fechas.";
}

/** «Navidad», «Navidad y Escolar», «Navidad, Escolar y Semana Santa». */
export const conY = (xs: readonly string[]) =>
  xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
