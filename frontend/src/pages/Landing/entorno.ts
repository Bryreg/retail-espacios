/**
 * Lo que el BUILD le dice a la portada (`vite.config.ts` lo hornea en
 * `__RECABRA_PUBLICO__`; lo arma `scripts/sitio/config.mjs` leyendo el entorno).
 *
 * Es lo único de la portada que cambia de un despliegue a otro: el valor del
 * plan pago, los datos del pie legal y si el video ya está entregado. Fuera de
 * Vite (las pruebas `probar-*.mjs`, que empaquetan con esbuild) la constante no
 * existe y vale el estado por defecto: sin precio publicado, sin video y con
 * los `[COMPLETAR]` legales, que es también lo que sale si no se configura
 * nada.
 */
export interface Publico {
  /** «$ 250.000», o vacío: entonces la portada dice que se informa al pedir la activación. */
  precio: string;
  /** «al mes, por supermercado», o vacío. */
  precioUnidad: string;
  correoContacto: string;
  razonSocial: string;
  nit: string;
  ciudad: string;
  correoDatos: string;
  /** `null`: los archivos del video no están en el build y la sección no se dibuja. */
  video: { webm: boolean; vtt: boolean } | null;
}

declare const __RECABRA_PUBLICO__: Publico | undefined;

const POR_DEFECTO: Publico = {
  precio: "", precioUnidad: "", correoContacto: "", razonSocial: "", nit: "", ciudad: "",
  correoDatos: "", video: null,
};

export const PUBLICO: Publico =
  typeof __RECABRA_PUBLICO__ !== "undefined" && __RECABRA_PUBLICO__
    ? { ...POR_DEFECTO, ...__RECABRA_PUBLICO__ }
    : POR_DEFECTO;
