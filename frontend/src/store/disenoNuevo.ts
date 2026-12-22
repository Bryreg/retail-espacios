import { create } from "zustand";
import { LLAVE_DISENO_NUEVO } from "../estructura";

/**
 * El interruptor «Probar el diseño nuevo» (etapa 1 del rediseño): apagado por
 * defecto y guardado en ESTE navegador. Sirve para que el dueño lo pruebe en
 * producción sin cambiarle la app a nadie más. No viaja al servidor ni a otra
 * computadora; sin almacenamiento (navegación privada) queda apagado.
 */
function leer(): boolean {
  try { return window.localStorage.getItem(LLAVE_DISENO_NUEVO) === "1"; } catch { return false; }
}

interface EstadoDelInterruptor {
  nuevo: boolean;
  poner: (v: boolean) => void;
}

export const useDisenoNuevo = create<EstadoDelInterruptor>()((set) => ({
  nuevo: typeof window === "undefined" ? false : leer(),
  poner: (v) => {
    try {
      if (v) window.localStorage.setItem(LLAVE_DISENO_NUEVO, "1");
      else window.localStorage.removeItem(LLAVE_DISENO_NUEVO);
    } catch { /* queda en esta pestaña */ }
    set({ nuevo: v });
  },
}));
