import { useEffect } from "react";

/**
 * Lleva a la sección del `#ancla` de la dirección (2026-11-22). Estas páginas
 * llegan en un pedazo aparte (`lazy` en `App.tsx`): cuando el navegador busca
 * el ancla, el título todavía no existe y se queda arriba de todo. Se busca de
 * nuevo apenas la página está dibujada.
 */
export function useIrAlAncla(listo = true): void {
  useEffect(() => {
    if (!listo || typeof window === "undefined") return;
    const ancla = decodeURIComponent(window.location.hash.slice(1));
    if (!ancla) return;
    const el = document.getElementById(ancla);
    if (el) el.scrollIntoView({ block: "start" });
  }, [listo]);
}
