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

/** A quién le llegó «Tu contrato cambió» al guardar el contrato entero: lo
 *  ENCOLADO por el servidor, nunca supuesto (sin correos ni dinero). */
export function avisadosAlEditar(a: {
  smtp_listo: boolean; comercial: string[]; proveedor: string[]; montaje: string[]; sede_de_ejemplo?: boolean;
} | null | undefined, sinReenvio = false): string {
  if (!a) return "";
  if (sinReenvio) return "Solo cambió cómo se lee el precio: no salió ningún correo.";
  if (a.sede_de_ejemplo) return "En la sede de ejemplo no salió ningún correo.";
  if (!a.smtp_listo) return "No salió ningún correo: el envío no está configurado.";
  const quienes = [
    ...(a.comercial.length ? ["comercial"] : []),
    ...(a.proveedor.length ? [a.proveedor.length === 1 ? "el proveedor" : "los proveedores"] : []),
    ...(a.montaje.length ? ["quien monta"] : []),
  ];
  return quienes.length ? `Les avisamos por correo a ${conY(quienes)}.` : "No salió ningún correo.";
}
