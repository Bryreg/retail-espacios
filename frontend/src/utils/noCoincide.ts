/**
 * «No coincide con la tienda» (2026-11-24, pedido del dueño): quien
 * administra la sede mira la ficha de un espacio, va a la tienda y lo que ve
 * no es lo que dice el sistema. Antes tenía que saber en qué otra pantalla se
 * arreglaba; ahora la ficha le ofrece, según el estado del espacio, los
 * caminos que YA existen. Nada de esto es nuevo en el servidor:
 *
 * · Libre en el sistema, ocupado en la tienda:
 *   - «Registrar el contrato»: si hay un acuerdo, se vende (Contratos con ese
 *     espacio, `negociar`).
 *   - «Sacarlo de venta»: «Mantenimiento», el mismo `PATCH /spaces/{id}/status`
 *     de Plano de la sede › Estado. «Ocupado» a mano NO existe a propósito
 *     (`FloorPlan2D.cambiarEstado`: un ocupado sin contrato es el fantasma que
 *     la base vino a eliminar), así que no se inventa acá.
 * · Vendido en el sistema, vacío o mal armado en la tienda:
 *   - «Registrar que no se pudo»: «Registrar montaje» con «No pude» marcado
 *     (termina en Pendientes › No se pudo montar).
 *   - «Marcar que no coincide»: «Verificar montaje» con «No coincide» marcado,
 *     sólo si hay un reporte de montado que verificar.
 *
 * Pura, para probarla sin pantalla (`probar-lista-montajes`).
 */

export type OpcionNoCoincide = "registrar_contrato" | "sacar_de_venta" | "no_pude_montar" | "montaje_no_coincide";

export interface EspacioQueNoCoincide {
  /** Se vende (lo que no se alquila no tiene estado comercial). */
  rentable: boolean;
  /** Libre hoy, entero: sin contrato, sin reserva, sin partes vendidas, sin
   *  participaciones tomadas, y no en mantenimiento. */
  libre: boolean;
  /** Tiene un contrato de verdad (no una reserva). */
  conContrato: boolean;
  /** Le toca montarlo (la regla de Montajes: ya corre, o empieza en 7 días
   *  o menos), o alguien ya lo reportó. */
  tocaMontar: boolean;
  /** Lo que dice el último reporte de montaje de ESE contrato. */
  reporte: "montado" | "no_montado" | null;
}

/** Qué ofrece la ventana, en ese orden. Vacío: no hay botón. */
export function opcionesNoCoincide(e: EspacioQueNoCoincide): OpcionNoCoincide[] {
  if (!e.rentable) return [];
  if (e.libre && !e.conContrato) return ["registrar_contrato", "sacar_de_venta"];
  if (e.conContrato && e.tocaMontar) {
    return e.reporte === "montado" ? ["montaje_no_coincide", "no_pude_montar"] : ["no_pude_montar"];
  }
  return [];
}

/** Lo que dice cada opción: lo que se ve en la tienda, qué hace y su botón. */
export const TEXTO_NO_COINCIDE: Record<OpcionNoCoincide, { pregunta: string; que: string; boton: string }> = {
  registrar_contrato: {
    pregunta: "Alguien lo está usando",
    que: "Si hay un acuerdo, regístralo: se abre Contratos con este espacio.",
    boton: "Registrar el contrato",
  },
  sacar_de_venta: {
    pregunta: "No se puede vender por ahora",
    que: "Dañado, en obra o lo usa la tienda: queda fuera de venta («Mantenimiento»), como en Plano de la sede › Estado, donde se devuelve a «Disponible».",
    boton: "Sacarlo de venta",
  },
  montaje_no_coincide: {
    pregunta: "Está armado distinto a lo pedido",
    que: "Se abre «Verificar montaje» con «No coincide» marcado: escribes qué corregir y, si quieres, el aviso sale de nuevo a quien monta.",
    boton: "Marcar que no coincide",
  },
  no_pude_montar: {
    pregunta: "Está vacío o no se pudo armar",
    que: "Se abre «Registrar montaje» con «No pude» marcado: eliges el motivo y queda en Pendientes.",
    boton: "Registrar que no se pudo",
  },
};
