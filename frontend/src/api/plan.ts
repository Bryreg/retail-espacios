import client from "./client";

// ─── El plan del supermercado: gratis o pago (2026-11-23) ───────────────────
//
// En plan gratis se dibuja el plano y los muebles; contratos, reservas,
// planogramas y la integración con el ERP son del plan pago (2026-11-26). Lo decide el
// SERVIDOR (`backend/app/plan.py`): toda ruta que escribe un contrato contesta
// 402 con la cabecera `X-Plan: gratis`, y `api/client.ts` abre «Activar el
// plan». Esto es lo que la pantalla lee para decir dónde está.
//
// **Quién ve qué lo arma el servidor** (`services/plan.py::mi_plan`), no la
// pantalla: al trabajador le llega el plan y nada más; a un administrador que
// no es dueño, que hay que activar y a quién pedírselo; al dueño, además el
// precio (si RECABRA lo configuró) y cómo se paga. La pantalla dibuja lo que
// llega: un campo que no viene no se muestra, y no hay nada que esconder.
//
// Nunca se guarda en `localStorage`: lleva precio y datos para pagar.

export type Plan = "gratis" | "pago";

export interface PrecioDelPlan {
  /** Pesos enteros, al mes. */
  valor_cop: number;
  unidad: "supermercado_mes" | "sede_mes";
  /** Sólo por sede: con cuántas sedes baja el precio de TODAS, cuánto y a cuánto queda cada una. */
  descuento?: { desde_sede: number; pct: number; valor_cop: number };
  /** Sólo por sede: con más sedes que éstas, el valor se cotiza. */
  cotizar_mas_de_sedes?: number;
}

/** El pago en línea con Wompi (2026-11-25). Llega sólo al dueño y sólo con
 *  las cuatro variables cargadas en el servidor; si no, la clave no viene y la
 *  pantalla es la de siempre (un precio, sólo transferencia). */
export interface PagoEnLineaDelPlan {
  /** El precio de lista por unidad al mes, pagando en línea. */
  valor_cop: number;
  unidad: "supermercado_mes" | "sede_mes";
  /** Lo que se ahorra por unidad pagando por transferencia. */
  ahorro_cop: number;
  /** El descuento por cantidad de sedes, sobre el precio en línea. */
  descuento?: { desde_sede: number; pct: number; valor_cop: number };
  /** Las sedes de este supermercado que se cobran (sin la de ejemplo). */
  sedes: number;
  /** Lo que se paga en línea al mes por esas sedes; `null`: se cotiza. */
  total_cop: number | null;
}

export interface ComoSePaga {
  /** La transferencia; con el pago en línea encendido viene además `en_linea`. */
  medio: string;
  /** Los datos para transferir, o `null` si todavía no le tocan verlos. */
  instrucciones: string | null;
  /** Aparecen al pedir la activación. */
  instrucciones_al_pedir: boolean;
  en_linea?: PagoEnLineaDelPlan;
}

export interface MiPlan {
  plan: Plan;
  /** Lo dice la membresía, no el rol del token. */
  duena: boolean;
  /** El nombre de la sede de ejemplo, si el supermercado la tiene. */
  sede_de_ejemplo: string | null;
  // ── Sólo administración, en plan gratis ──
  solicitud?: { enviada_en: string; enviada_el: string } | null;
  incluye_gratis?: string[];
  incluye_pago?: string[];
  /** Para un administrador que no es dueño: a quién pedírselo. */
  duenos?: string[];
  // ── Sólo el dueño ──
  precio?: PrecioDelPlan | null;
  como_se_paga?: ComoSePaga;
  /** Respuesta de «Pedir la activación»: si se creó ahora o ya estaba. */
  solicitud_nueva?: boolean;
}

export const getMiPlan = (): Promise<MiPlan> =>
  client.get<MiPlan>("/clientes/mi-plan").then((r) => r.data);

/** «Pedir la activación». Pedirla dos veces no duplica nada. */
export const pedirActivacion = (): Promise<MiPlan> =>
  client.post<MiPlan>("/clientes/mi-plan/solicitud").then((r) => r.data);

export interface EjemploBorrado {
  borrada: boolean;
  sede: string;
  contratos: number;
  espacios: number;
  proveedores: number;
}

/** «Borrar la sede de ejemplo»: se va de verdad, con todo lo suyo. */
export const borrarSedeDeEjemplo = (): Promise<EjemploBorrado> =>
  client.post<EjemploBorrado>("/clientes/sede-de-ejemplo/borrar").then((r) => r.data);

/** Lo que devuelve «Pagar en línea»: la dirección del checkout de Wompi, ya
 *  firmada por el servidor, y la referencia del intento. */
export interface CheckoutEnLinea {
  referencia: string;
  monto_cop: number;
  url: string;
}

/** «Pagar en línea» desde «Activar el plan» (sólo el dueño). */
export const pagarActivacionEnLinea = (): Promise<CheckoutEnLinea> =>
  client.post<CheckoutEnLinea>("/clientes/mi-plan/pago-en-linea").then((r) => r.data);
