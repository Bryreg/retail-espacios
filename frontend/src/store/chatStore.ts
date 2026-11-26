import { create } from "zustand";

/** El chat de servicio al cliente (2026-11-25), visto desde el supermercado.
 *
 *  `disponible` lo decide el SERVIDOR: `null` mientras no contestó, `true` si
 *  el chat está encendido y esta persona es el dueño, `false` si no (404 con el
 *  chat apagado, 403 para un administrador o un trabajador). Con `false` no se
 *  dibuja nada: ni el botón «Ayuda» ni «Enviar el comprobante por el chat».
 *
 *  Nada de esto se guarda en el navegador: es por sesión. */
export interface CuentaParaElComprobante {
  id: number;
  numero: string | null;
}

interface ChatState {
  disponible: boolean | null;
  abierto: boolean;
  sinLeer: number;
  /** El mensaje que se va a mandar queda asociado a esta cuenta de cobro. */
  cuenta: CuentaParaElComprobante | null;
  setDisponible: (v: boolean) => void;
  setSinLeer: (n: number) => void;
  abrir: (cuenta?: CuentaParaElComprobante | null) => void;
  cerrar: () => void;
  soltarCuenta: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
  disponible: null,
  abierto: false,
  sinLeer: 0,
  cuenta: null,
  setDisponible: (v) => set(v ? { disponible: true } : { disponible: false, abierto: false, sinLeer: 0 }),
  setSinLeer: (n) => set({ sinLeer: n }),
  abrir: (cuenta = null) => set({ abierto: true, cuenta }),
  cerrar: () => set({ abierto: false, cuenta: null }),
  soltarCuenta: () => set({ cuenta: null }),
}));
