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
  /** El pago en línea (2026-11-25): el precio de lista, «$ 507.000», o vacío
   *  (apagado: la portada es la de siempre, un precio y sin pasarela). */
  precioEnLinea: string;
  /** La integración con el ERP encendida en el build (2026-11-26): sólo
   *  entonces la portada dice que el plan pago la trae. */
  integracion: boolean;
  /** El chat de servicio al cliente encendido en el build (2026-12-01): sólo
   *  entonces la portada anuncia la ayuda dentro de la app. La MISMA variable
   *  que lee la app (`CHAT_DE_SERVICIO`); apagado, no existe y no se promete. */
  chat: boolean;
  correoContacto: string;
  razonSocial: string;
  nit: string;
  ciudad: string;
  correoDatos: string;
  /** `null`: los archivos del video no están en el build y la sección no se dibuja. */
  video: { webm: boolean; vtt: boolean; posterCelular?: boolean } | null;
}

declare const __RECABRA_PUBLICO__: Publico | undefined;

const POR_DEFECTO: Publico = {
  precio: "", precioUnidad: "", precioEnLinea: "", integracion: false, chat: false, correoContacto: "", razonSocial: "", nit: "", ciudad: "",
  correoDatos: "", video: null,
};

export const PUBLICO: Publico =
  typeof __RECABRA_PUBLICO__ !== "undefined" && __RECABRA_PUBLICO__
    ? { ...POR_DEFECTO, ...__RECABRA_PUBLICO__ }
    : POR_DEFECTO;
