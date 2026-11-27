import client from "./client";
import type { CheckoutEnLinea } from "./plan";

// ─── El cobro por sede (2026-11-27) ─────────────────────────────────────────
//
// Con `COBRO_POR_SEDE` encendido en el servidor y el supermercado en la regla,
// cada sede se paga por mes: una sede que no está en el plan no GUARDA
// contratos, reservas ni planogramas (`backend/app/services/cobro_por_sede.py`
// contesta 402 con `X-Plan: sede`). Esto es lo que la pantalla lee para decir
// qué sedes están en el plan y cuánto cuesta agregar una.
//
// **Quién ve qué lo arma el servidor**: el trabajador recibe sólo qué sedes
// están en el plan; el administrador, además qué tiene en uso cada una y a
// quién pedírselo; el dueño, además lo pagado, el precio de hoy y la próxima
// cuenta. Un campo que no viene no se muestra. Nunca en `localStorage`.

export interface UsoDeSede {
  contratos: number;
  reservas: number;
  planogramas: number;
}

export interface SedeDelPlan {
  sede: string;
  en_plan: boolean;
  dibujada: boolean;
  // ── administración ──
  en_uso?: UsoDeSede | null;
  /** Ya se pidió: por transferencia o una cotización. */
  pedida?: "transferencia" | "cotizacion" | "en_linea" | null;
  // ── sólo el dueño, si está en el plan ──
  origen?: "al_encender" | "cuenta" | "activacion" | "agregada" | "operadora";
  periodo?: string;
  mitad?: boolean;
  monto_cop?: number | null;
  medio?: string | null;
  desde?: string | null;
}

export interface PrecioDeAgregar {
  /** Hoy es después del día 15: este mes se paga la mitad. */
  mitad: boolean;
  transferencia_mes_cop: number;
  en_linea_mes_cop: number | null;
  transferencia_cop: number;
  en_linea_cop: number | null;
  /** Con esta sede se pasa de las que se cotizan: no hay botón de pagar. */
  cotizar: boolean;
  cotizar_mas_de_sedes: number | null;
}

export interface CuentaDeUnMes {
  sedes: number;
  descuento_pct: number;
  valor_sede_transferencia_cop: number;
  valor_sede_en_linea_cop: number | null;
  total_cop: number;
  descuento_transferencia_cop: number;
  total_transferencia_cop: number;
  cotizar: boolean;
}

export interface SedesDeMiPlan {
  aplica: boolean;
  plan?: "gratis" | "pago";
  /** Hoy, en Colombia (`AAAA-MM-DD`). */
  hoy?: string;
  periodo?: string;
  fin_de_mes?: string;
  dia_de_la_mitad?: number;
  sede_de_ejemplo?: string | null;
  sedes?: SedeDelPlan[];
  /** Para un administrador que no es dueño: a quién pedírselo. */
  duenos?: string[];
  // ── sólo el dueño ──
  agregar?: PrecioDeAgregar | null;
  proxima?: { periodo: string; sedes_en_uso: string[]; cuenta: CuentaDeUnMes | null };
  en_linea?: boolean;
  instrucciones?: string | null;
  pendientes?: { sede: string; medio: string; monto_cop: number | null; pedida_el: string | null }[];
  solicitud_nueva?: boolean;
}

export const getSedesDeMiPlan = (): Promise<SedesDeMiPlan> =>
  client.get<SedesDeMiPlan>("/clientes/mi-plan/sedes").then((r) => r.data);

/** «Pedir que se agregue» (por transferencia) o «Pedir cotización». Sólo el dueño. */
export const pedirSede = (sede: string, cotizacion = false): Promise<SedesDeMiPlan> =>
  client.post<SedesDeMiPlan>("/clientes/mi-plan/sedes/solicitud", { sede, cotizacion }).then((r) => r.data);

/** «Pagar en línea» una sede (en plan gratis, la activación con esa sede). Sólo el dueño. */
export const pagarSedeEnLinea = (sede: string): Promise<CheckoutEnLinea & { sede: string }> =>
  client.post<CheckoutEnLinea & { sede: string }>("/clientes/mi-plan/sedes/pago-en-linea", { sede }).then((r) => r.data);
