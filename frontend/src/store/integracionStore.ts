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
    // Apagada (404) no se vuelve a preguntar en la sesión: a lo sumo UN pedido
    // por carga, y sólo cuando una pantalla que la usa se abre.
    const apagada = get().disponible === false;
    if (!otraVez && get().para === token && (enCurso || apagada || (get().disponible !== null && fresco))) return;
    set({ para: token, ...(get().para === token ? {} : { disponible: null }) });
    const pedido = getDisponible()
      .then((d) => { leidoEn = Date.now(); if (get().para === token) set({ disponible: d }); })
      .catch(() => { leidoEn = Date.now(); if (get().para === token) set({ disponible: false }); })
      .finally(() => { if (enCurso === pedido) enCurso = null; });
    enCurso = pedido;
  },
}));

/** Lo de arriba, pedido con la sesión de ahora. `null` mientras no se sabe.
 *  `pedir` en falso: no se pregunta (la pantalla que lo usa no está a la vista)
 *  y se contesta `null`, así el Inicio no hace ningún pedido de más. */
export function useDisponible(pedir = true): Disponible | false | null {
  const token = useAuthStore((s) => s.token);
  const cargar = useIntegracion((s) => s.cargar);
  useEffect(() => { if (pedir) cargar(token); }, [token, cargar, pedir]);
  const d = useIntegracion((s) => (s.para === token ? s.disponible : null));
  return pedir ? d : null;
}
