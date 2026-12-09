/**
 * La configuración del SITIO PÚBLICO, leída del entorno en el momento del
 * build. UNA sola fuente: la usan `vite.config.ts` (para lo que el navegador
 * dibuja en la portada) y `scripts/sitio/generar.mjs` (para el HTML servido,
 * el sitemap, `robots.txt`, `llms.txt` y los datos estructurados).
 *
 * Todo tiene un valor por defecto prudente: sin ninguna variable el build sale
 * igual, con la dirección de hoy, sin precio publicado y sin video.
 *
 *   SITIO_URL                  la dirección pública, sin barra al final.
 *                              Es la MISMA variable que lee el backend
 *                              (`app/sitio_publico.py`, `services/mailer.py`).
 *   PLAN_PRECIO_COP            pesos enteros del plan pago al mes («250000»).
 *                              Vacía: no se publica ningún precio ni la
 *                              oferta paga. Es la MISMA variable que lee la
 *                              app para «Activar el plan» (`services/plan.py`):
 *                              el precio se carga una sola vez.
 *   PLAN_PRECIO_UNIDAD         `supermercado_mes` (por defecto) o `sede_mes`,
 *                              como en la app.
 *   PLAN_DESCUENTO_DESDE_SEDE, PLAN_DESCUENTO_PCT, PLAN_COTIZAR_MAS_DE_SEDES
 *                              sólo por sede: con cuántas sedes baja el precio
 *                              de TODAS y cuánto («6» y «20»), y con más de
 *                              cuántas se cotiza («10»). Las mismas tres de la app.
 *   PLAN_PRECIO_EN_LINEA_COP, WOMPI_PUBLIC_KEY
 *                              el pago en línea con Wompi (2026-11-25): con
 *                              las dos (y la llave pública DE PRODUCCIÓN,
 *                              `pub_prod_…`; con `pub_test_…`, como siempre), la página dice
 *                              los dos precios —en línea, el de lista, y por
 *                              transferencia, con descuento— y deja de decir
 *                              «sin pasarela». Sin alguna, como siempre. Los
 *                              dos SECRETOS de Wompi no entran al build: la app
 *                              exige además esos dos para encenderlo, así que
 *                              se cargan las cuatro juntas (docs/operacion.md).
 *   INTEGRACION_ERP            la API de integración con el ERP (2026-11-26):
 *                              encendida (los mismos valores que la app,
 *                              `services/integracion_erp.py`), las páginas
 *                              dicen que el plan pago la trae; apagada, no la
 *                              nombran (no existe). Es la MISMA variable.
 *   CHAT_DE_SERVICIO           el chat de ayuda dentro de la app (2026-12-01):
 *                              encendido (los mismos valores que la app,
 *                              `services/chat_de_servicio.py`), la portada y las
 *                              páginas lo anuncian; apagado, no lo nombran.
 *   SITIO_CORREO_CONTACTO      correo comercial; vacío, no se nombra ninguno.
 *   SITIO_RAZON_SOCIAL, SITIO_NIT, SITIO_CIUDAD, SITIO_CORREO_DATOS
 *                              el pie legal; vacíos, quedan los `[COMPLETAR]`
 *                              que le tocan al abogado.
 *   GOOGLE_SITE_VERIFICATION   el `content` de la meta de Search Console.
 *   BING_SITE_VERIFICATION     el `content` de `msvalidate.01` (Bing).
 *   ROBOTS_IA_ENTRENAMIENTO    «permitir» (por defecto) o «bloquear»: los
 *                              rastreadores que juntan texto para ENTRENAR
 *                              modelos. Los de búsqueda y respuesta de las IA
 *                              van siempre permitidos.
 */
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

export const SITIO_URL_POR_DEFECTO = "https://retail-espacios.onrender.com";

/** Los archivos del video de la portada. Los entrega quien lo produce. */
export const ARCHIVOS_DEL_VIDEO = {
  mp4: "video/recabra-como-funciona.mp4",
  webm: "video/recabra-como-funciona.webm",
  poster: "video/recabra-como-funciona.jpg",
  /** Opcional: el póster SIN letras para pantallas angostas, donde la barra de
   *  controles tapaba la frase del póster (dibujo aprobado 2026-12-09). */
  posterCelular: "video/recabra-como-funciona-celular.jpg",
  vtt: "video/recabra-como-funciona.es.vtt",
};

const limpio = (v) => String(v ?? "").trim();

/** «https://x.com/» → «https://x.com»; lo que no es una dirección http(s), la de hoy. */
export function sitioNormalizado(valor) {
  const v = limpio(valor).replace(/\/+$/, "");
  if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(v)) return SITIO_URL_POR_DEFECTO;
  return v;
}

/** `250000` → `$ 250.000`. Montos siempre completos. */
export function pesos(n) {
  return "$ " + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Los pesos enteros de la variable, o `null` si no es un número que sirva. */
export function precioEntero(valor) {
  const solo = limpio(valor).replace(/[$.\s]/g, "");
  if (!/^\d{4,12}$/.test(solo)) return null;
  const n = Number(solo);
  return n > 0 ? n : null;
}

/** Un interruptor de la app: `1`, `true`, `si`, `sí` u `on` lo encienden. */
const encendida = (v) => ["1", "true", "si", "sí", "on"].includes(limpio(v).toLowerCase());

const esArchivo = (p) => {
  try { return existsSync(p) && statSync(p).isFile() && statSync(p).size > 0; } catch { return false; }
};

/** Cómo se cobra, con las palabras de «Activar el plan» de la app
 *  (`PLAN_PRECIO_UNIDAD`: `supermercado_mes` —por defecto— o `sede_mes`). */
export function unidadDelPrecio(valor) {
  return limpio(valor).toLowerCase() === "sede_mes" ? "al mes por sede" : "al mes por supermercado";
}

const enteroEntre = (valor, minimo, maximo) => {
  const solo = limpio(valor);
  if (!/^\d{1,6}$/.test(solo)) return null;
  const n = Number(solo);
  return n >= minimo && n <= maximo ? n : null;
};

/** El descuento por cantidad de sedes y desde cuántas se cotiza, con las
 *  palabras de «Activar el plan» (`components/Plan/usePlan.ts`). Sólo cuando se
 *  cobra por sede; sin las variables, cadena vacía.
 *  `PLAN_DESCUENTO_DESDE_SEDE`, `PLAN_DESCUENTO_PCT`, `PLAN_COTIZAR_MAS_DE_SEDES`:
 *  las mismas tres de la app (`services/plan.precio`). */
export function detalleDelPrecio(env, precio) {
  if (!precio || limpio(env.PLAN_PRECIO_UNIDAD).toLowerCase() !== "sede_mes") return "";
  const frases = [];
  const desde = enteroEntre(env.PLAN_DESCUENTO_DESDE_SEDE, 2, 10000);
  const pct = enteroEntre(env.PLAN_DESCUENTO_PCT, 1, 90);
  if (desde && pct) frases.push(`Con ${desde} sedes o más, cada sede cuesta ${pesos(Math.round(precio * (100 - pct) / 100))} al mes (${pct} % menos).`);
  const masDe = enteroEntre(env.PLAN_COTIZAR_MAS_DE_SEDES, 1, 100000);
  if (masDe) frases.push(`Con más de ${masDe} sedes, el valor se cotiza.`);
  return frases.join(" ");
}

/** El precio en línea por unidad (pesos enteros), o `null`: apagado. Sólo con
 *  precio de transferencia, una llave pública de Wompi DE PRODUCCIÓN
 *  (`pub_prod_…`) y un precio en línea que no sea menor que el de
 *  transferencia. Con llaves de prueba (`pub_test_…`) la página pública sigue
 *  como siempre: el pago en línea de pruebas es sólo de los clientes de
 *  `WOMPI_PRUEBAS_PARA`, dentro de la app. */
export function precioEnLinea(env, precio) {
  const enLinea = precioEntero(env.PLAN_PRECIO_EN_LINEA_COP);
  const llave = limpio(env.WOMPI_PUBLIC_KEY);
  if (!precio || !enLinea || enLinea < precio || !/^pub_prod_\S+$/.test(llave)) return null;
  return enLinea;
}

/** El descuento por cantidad de sedes dicho para las dos formas de pagar, con
 *  las palabras que aprobó el dueño (las mismas de `FormasDePago.tsx`). */
export function detalleDeLasDosFormas(env, precio, enLinea) {
  if (!precio || !enLinea || limpio(env.PLAN_PRECIO_UNIDAD).toLowerCase() !== "sede_mes") return "";
  const frases = [];
  const desde = enteroEntre(env.PLAN_DESCUENTO_DESDE_SEDE, 2, 10000);
  const pct = enteroEntre(env.PLAN_DESCUENTO_PCT, 1, 90);
  const con = (v) => pesos(Math.round(v * (100 - pct) / 100));
  if (desde && pct) frases.push(`Con ${desde} sedes o más, ${pct} % menos en las dos formas de pago: cada sede cuesta ${con(enLinea)} en línea o ${con(precio)} por transferencia.`);
  const masDe = enteroEntre(env.PLAN_COTIZAR_MAS_DE_SEDES, 1, 100000);
  if (masDe) frases.push(`Con más de ${masDe} sedes, el valor se cotiza.`);
  return frases.join(" ");
}

/**
 * @param {Record<string,string|undefined>} env
 * @param {string} carpetaPublica  `frontend/public`: de ahí sale si hay video.
 */
export function configDelSitio(env = process.env, carpetaPublica = "") {
  const precio = precioEntero(env.PLAN_PRECIO_COP);
  const enLinea = precioEnLinea(env, precio);
  const hay = (rel) => !!carpetaPublica && esArchivo(join(carpetaPublica, rel));
  const video = {
    mp4: hay(ARCHIVOS_DEL_VIDEO.mp4),
    webm: hay(ARCHIVOS_DEL_VIDEO.webm),
    poster: hay(ARCHIVOS_DEL_VIDEO.poster),
    posterCelular: hay(ARCHIVOS_DEL_VIDEO.posterCelular),
    vtt: hay(ARCHIVOS_DEL_VIDEO.vtt),
  };
  const entrenamiento = limpio(env.ROBOTS_IA_ENTRENAMIENTO).toLowerCase();
  return {
    sitio: sitioNormalizado(env.SITIO_URL),
    precio,
    precioTexto: precio ? pesos(precio) : "",
    precioUnidad: precio ? unidadDelPrecio(env.PLAN_PRECIO_UNIDAD) : "",
    precioDetalle: enLinea ? detalleDeLasDosFormas(env, precio, enLinea) : detalleDelPrecio(env, precio),
    /** El pago en línea: el precio de lista por unidad, o `null` (apagado). */
    precioEnLinea: enLinea,
    precioEnLineaTexto: enLinea ? pesos(enLinea) : "",
    /** La integración con el ERP, encendida en el build. */
    integracion: encendida(env.INTEGRACION_ERP),
    /** El chat de servicio al cliente, encendido en el build. */
    chat: encendida(env.CHAT_DE_SERVICIO),
    correoContacto: limpio(env.SITIO_CORREO_CONTACTO),
    razonSocial: limpio(env.SITIO_RAZON_SOCIAL),
    nit: limpio(env.SITIO_NIT),
    ciudad: limpio(env.SITIO_CIUDAD),
    correoDatos: limpio(env.SITIO_CORREO_DATOS),
    google: limpio(env.GOOGLE_SITE_VERIFICATION),
    bing: limpio(env.BING_SITE_VERIFICATION),
    entrenamientoIA: ["bloquear", "no", "0", "false"].includes(entrenamiento) ? "bloquear" : "permitir",
    video,
    /** El video se publica sólo con el archivo y su póster (sin póster no hay
     *  `thumbnailUrl`, que el `VideoObject` exige). */
    hayVideo: video.mp4 && video.poster,
  };
}

/** Lo que viaja al navegador (`__RECABRA_PUBLICO__`): sólo lo que la portada dibuja. */
export function paraElNavegador(c) {
  return {
    precio: c.precioTexto,
    precioUnidad: c.precioUnidad,
    precioEnLinea: c.precioEnLineaTexto,
    integracion: c.integracion,
    chat: c.chat,
    correoContacto: c.correoContacto,
    razonSocial: c.razonSocial,
    nit: c.nit,
    ciudad: c.ciudad,
    correoDatos: c.correoDatos,
    video: c.hayVideo ? { webm: c.video.webm, vtt: c.video.vtt, posterCelular: c.video.posterCelular } : null,
  };
}
