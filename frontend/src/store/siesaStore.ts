import { create } from "zustand";
import { estadoSiesa, type EstadoSiesa } from "../api/siesa";

/** El estado del conector Siesa (2026-11-30) para Ajustes: lo lee quien
 *  administra (el dueño, con las credenciales ocultas; el administrador, sin
 *  ellas). `null` mientras no contestó; `false` si no se pudo leer (apagado o
 *  sin permiso): entonces no se dibuja nada. Nada se guarda en el navegador. */
interface SiesaState {
  estado: EstadoSiesa | false | null;
  cargar: () => Promise<void>;
}

let enCurso: Promise<void> | null = null;

export const useSiesa = create<SiesaState>((set) => ({
  estado: null,
  cargar: () => {
    if (enCurso) return enCurso;
    enCurso = estadoSiesa()
      .then((e) => set({ estado: e }))
      .catch(() => set({ estado: false }))
      .finally(() => { enCurso = null; });
    return enCurso;
  },
}));

/** Abre Ajustes en ese tema y lleva la vista al bloque (`data-bloque-ajustes`). */
export function irAlBloque(abrir: () => void, bloque: string) {
  abrir();
  window.setTimeout(() => {
    const el = document.querySelector(`[data-bloque-ajustes="${bloque}"]`);
    el?.scrollIntoView({ block: "start" });
  }, 250);
}
