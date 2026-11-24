/**
 * Dos cuentas del mini-mapa del montaje (`components/MiniMapa/MiniMapa.tsx`),
 * aparte del componente para poder probarlas sin dibujar nada
 * (`scripts/probar-montajes.mjs`).
 */

/** «de» + «el mostrador» es «del mostrador», y «a» + «el mural», «al mural».
 *  Las frases del catálogo traen su artículo («el mostrador de carnes», «las
 *  cajas»); pegarlas tal cual decía «a unos 2 m de el mostrador». Espeja
 *  `_con` de `backend/app/services/layout_lookup.py`: la frase del correo y la
 *  de la pantalla tienen que ser la misma. */
export function conPreposicion(preposicion: "a" | "de", frase: string): string {
  return frase.startsWith("el ") ? `${preposicion}l ${frase.slice(3)}` : `${preposicion} ${frase}`;
}

/** Dónde centrar un rótulo de `anchoT` px para que entre entero en un dibujo
 *  de `ancho` px: el `x` pedido, corrido hacia adentro si se salía. */
export function centroQueEntra(x: number, anchoT: number, ancho: number, aire = 3): number {
  const medio = anchoT / 2 + aire;
  if (ancho <= 2 * medio) return ancho / 2;
  return Math.min(Math.max(x, medio), ancho - medio);
}
