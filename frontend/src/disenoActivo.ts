/**
 * ¿Está puesto el sistema de diseño de la etapa 2 (`html[data-diseno="nuevo"]`,
 * lo pone el armazón con «Probar el diseño nuevo» encendido)?
 *
 * Para lo que pinta con colores ESCRITOS (hex) y no con tokens: los planos
 * (isométrico y 3D) y la hoja de la guía. Los tokens de CSS ya cambian solos
 * (`diseno.css`). Encender o apagar el interruptor recarga la página, así que
 * alcanza con leerlo al dibujar o al cargar el módulo.
 */
export function disenoNuevoActivo(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.diseno === "nuevo";
}

/** Los cuatro estados de `tokens.md`, en hex (para lo que no lee tokens). */
export const ESTADOS_DEL_DISENO = {
  libre: "#047857",
  vendido: "#B42318",
  parte: "#DD6B20",
  parteTexto: "#9A4A0F",
  apartado: "#1D6FD8",
} as const;
