import { useEffect } from "react";
import { create } from "zustand";
import { useAuthStore } from "./authStore";
import { getDisponible, type Disponible } from "../api/integracion";

/** La integración con el ERP (2026-11-26), vista desde cualquier pantalla.
 *
 *  `disponible` lo decide el SERVIDOR: `null` mientras no contestó, `false` si
 *  la integración está apagada (404) o no se pudo leer, y si no, lo que hay
 *  (cuántos productos mandó el ERP y si el dueño ya generó una llave). Con
 *  `false` no se dibuja nada nuevo: la pantalla queda como antes.
 *
 *  Se lee una vez por sesión (`para`: el token con que se leyó; otra sesión
 *  vuelve a leer) y otra cuando la tarjeta genera o revoca una llave. Nada de
 *  esto se guarda en el navegador. */
interface IntegracionState {
  disponible: Disponible | false | null;
  para: string | null;
  cargar: (token: string | null, otraVez?: boolean) => void;
  /** «Falta el NIT del proveedor» (Contratos) abre Ajustes › Comercial con
   *  ese proveedor a la vista. */
  proveedorAEnfocar: number | null;
  enfocarProveedor: (id: number | null) => void;
}

let enCurso: Promise<void> | null = null;
/** Cuándo se leyó: lo que manda el ERP llega mientras la app está abierta
 *  (el catálogo puede aparecer en medio de la sesión), así que una lectura de
 *  más de un minuto se repite al volver a pedirla. */
let leidoEn = 0;
const VIGENCIA_MS = 60_000;

export const useIntegracion = create<IntegracionState>((set, get) => ({
  disponible: null,
  para: null,
  proveedorAEnfocar: null,
  enfocarProveedor: (id) => set({ proveedorAEnfocar: id }),
  cargar: (token, otraVez = false) => {
    if (!token) { set({ disponible: false, para: null }); return; }
    const fresco = Date.now() - leidoEn < VIGENCIA_MS;
    if (!otraVez && get().para === token && (enCurso || (get().disponible !== null && fresco))) return;
    set({ para: token, ...(get().para === token ? {} : { disponible: null }) });
    const pedido = getDisponible()
      .then((d) => { leidoEn = Date.now(); if (get().para === token) set({ disponible: d }); })
      .catch(() => { leidoEn = Date.now(); if (get().para === token) set({ disponible: false }); })
      .finally(() => { if (enCurso === pedido) enCurso = null; });
    enCurso = pedido;
  },
}));

/** Lo de arriba, pedido con la sesión de ahora. `null` mientras no se sabe. */
export function useDisponible(): Disponible | false | null {
  const token = useAuthStore((s) => s.token);
  const cargar = useIntegracion((s) => s.cargar);
  useEffect(() => { cargar(token); }, [token, cargar]);
  return useIntegracion((s) => (s.para === token ? s.disponible : null));
}
