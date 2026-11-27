import { create } from "zustand";
import type { MiPlan } from "../api/plan";
import type { SedesDeMiPlan } from "../api/sedesDelPlan";

/**
 * El plan del supermercado y el diálogo «Activar el plan» (2026-11-23).
 *
 * No se persiste: lleva el precio y los datos para pagar, y la máquina puede
 * ser compartida. Se lee del servidor al entrar (`usePlan` en
 * `components/Plan/usePlan.ts`) y cada vez que se abre el diálogo.
 *
 * `abierto` es lo que abre el diálogo desde CUALQUIER pantalla: lo prende el
 * interceptor de `api/client.ts` cuando una escritura de contratos vuelve 402
 * con `X-Plan: gratis`, y Contratos antes de mandar nada. Lo que la persona
 * armó no se toca: el diálogo va encima y la pantalla sigue como estaba.
 */
interface EstadoDelPlan {
  /** `null`: todavía no se leyó (o no se pudo). */
  plan: MiPlan | null;
  /** De qué sesión es lo leído (el token), para no mostrarle a una el plan de otra. */
  de: string | null;
  setPlan: (plan: MiPlan | null, de: string | null) => void;
  abierto: boolean;
  abrir: () => void;
  cerrar: () => void;
  // ── El cobro por sede (2026-11-27) ──
  /** Las sedes del plan (de la sesión `deSedes`); `null`: sin leer. */
  sedes: SedesDeMiPlan | null;
  deSedes: string | null;
  setSedes: (sedes: SedesDeMiPlan | null, de: string | null) => void;
  /** La sede de «Agregar la sede … a tu plan», abierto; `null`: cerrado. */
  sedeAbierta: string | null;
  abrirSede: (sede: string) => void;
  cerrarSede: () => void;
}

export const usePlanStore = create<EstadoDelPlan>()((set) => ({
  plan: null,
  de: null,
  setPlan: (plan, de) => set({ plan, de }),
  abierto: false,
  abrir: () => set((s) => (s.abierto ? s : { abierto: true })),
  cerrar: () => set((s) => (s.abierto ? { abierto: false } : s)),
  sedes: null,
  deSedes: null,
  setSedes: (sedes, deSedes) => set({ sedes, deSedes }),
  sedeAbierta: null,
  abrirSede: (sede) => set({ sedeAbierta: sede }),
  cerrarSede: () => set((s) => (s.sedeAbierta ? { sedeAbierta: null } : s)),
}));
