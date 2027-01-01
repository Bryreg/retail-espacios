/**
 * Las direcciones del sitio, en un solo lugar.
 *
 * `RUTAS_DE_LA_APP`: el primer tramo de cada dirección que atiende la
 * APLICACIÓN (lo que está detrás del ingreso, el ingreso mismo y las dos
 * páginas legales que dibuja la app). El servidor contesta el cascarón de la
 * app para esas y, para cualquier otra dirección que no sea una página pública
 * ni un archivo, un **404 de verdad** (`backend/app/sitio_publico.py`, que lee
 * esta lista de `dist/publico/rutas.json`).
 *
 * Una pantalla nueva con dirección propia se anota acá: si falta, quien
 * recarga esa pantalla recibe «no existe». `probar-sitio.mjs` compara esta
 * lista con `src/modulos.ts` y con las rutas de `src/App.tsx`.
 */
export const RUTAS_DE_LA_APP = [
  "login",
  "contratos",
  "indicadores",
  // El Inicio de antes, dentro del Panel de ventas, con el diseño nuevo
  // (etapa 1 del rediseño: `src/estructura.ts`). Apagado lleva al Inicio.
  "hoy",
  // El Panel de ventas (etapa 5 A del rediseño, `/ventas/panel`): con el diseño
  // nuevo y para quien administra. Apagado lleva al Inicio.
  "ventas",
  // El Panel de planogramas (etapa 5 E, `/planogramas/panel`): con el diseño
  // nuevo y para quien administra. Apagado lleva al Inicio.
  "planogramas",
  // La ficha del espacio (etapa 5 D, `/vender/espacio/SEDE-PUN-03`): una página
  // de Vender con el diseño nuevo y para quien administra. Apagado lleva al Inicio.
  "vender",
  "montajes",
  // La app de quien monta (etapa F9, `/monta`): con el diseño nuevo. Apagado
  // lleva al Inicio.
  "monta",
  "plano",
  "planes",
  "pago-en-linea",
  "plataforma",
  "reporte-plataforma",
  "renumerar",
  "taller",
  "politica-datos",
  "terminos",
];

/** De esas, las que SÍ se indexan (son públicas y dicen algo). El resto sale
 *  con `X-Robots-Tag: noindex`. `/terminos` no: su texto lo da el servidor sólo
 *  cuando los términos están vigentes. */
export const DE_LA_APP_QUE_SE_INDEXAN = ["politica-datos"];

/** Lo que `robots.txt` cierra. `/login` queda fuera a propósito: tiene que
 *  poder leerse para que el `noindex` de su cabecera valga (una dirección
 *  cerrada en robots puede aparecer igual en un buscador, sin descripción). */
export const CERRADAS_EN_ROBOTS = [
  "/api/",
  "/contratos",
  "/indicadores",
  "/hoy",
  "/ventas",
  "/planogramas",
  "/vender",
  "/montajes",
  "/monta",
  "/plano",
  "/planes",
  "/pago-en-linea",
  "/plataforma",
  "/reporte-plataforma",
  "/renumerar",
  "/taller",
];

/** Las páginas de contenido, en el orden en que se enlazan. */
export const CONTENIDOS = [
  "que-es-recabra.md",
  "como-funciona.md",
  "guia-espacios.md",
  "glosario.md",
  "preguntas-frecuentes.md",
  "precios.md",
];
