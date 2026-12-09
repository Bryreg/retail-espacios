/**
 * El video de «Cómo funciona», en UN solo lugar.
 *
 * De acá salen la sección de la portada (`SeccionVideo.tsx`), la de
 * `/como-funciona`, el `VideoObject` de los datos estructurados y la entrada de
 * video del sitemap (`scripts/sitio/generar.mjs`).
 *
 * Los ARCHIVOS no viven en el código: los entrega quien produce el video, en
 * `frontend/public/video/` y con estos nombres exactos. Mientras falte el
 * `.mp4` o el póster, el build no publica nada del video: ni la sección, ni el
 * `VideoObject`, ni la entrada del sitemap (`config.mjs` → `hayVideo`).
 *
 *   public/video/recabra-como-funciona.mp4      obligatorio (H.264 + AAC)
 *   public/video/recabra-como-funciona.jpg      obligatorio (el póster, 1280 × 720)
 *   public/video/recabra-como-funciona-celular.jpg  opcional (el póster sin letras,
 *                                               para pantallas angostas)
 *   public/video/recabra-como-funciona.webm     opcional (VP9 u AV1; se ofrece primero)
 *   public/video/recabra-como-funciona.es.vtt   opcional (subtítulos en español)
 *
 * Lo que sí se escribe acá, a mano, cuando el video esté listo: la duración, la
 * fecha y la transcripción. Sin `fecha` no se publica el `VideoObject` (Google
 * exige `uploadDate`); la sección sí.
 */
export interface DatosDelVideo {
  titulo: string;
  descripcion: string;
  /** ISO 8601: «PT2M10S» son 2 minutos y 10 segundos. Vacío: no se declara. */
  duracion: string;
  /** El día que se publicó, «2026-12-01». Vacío: no se publica el `VideoObject`. */
  fecha: string;
  /** Lo que se dice en el video, párrafo por párrafo. Va entero en la página. */
  transcripcion: string[];
  ancho: number;
  alto: number;
}

export const VIDEO: DatosDelVideo = {
  titulo: "Qué resuelve RECABRA, en un minuto",
  descripcion:
    "Los espacios que dejan de producir en un supermercado —la punta vacía, el contrato vencido, " +
    "el montaje que nadie comprueba— y cómo RECABRA los pone en orden en un solo plano.",
  duracion: "PT1M32S",
  fecha: "2026-12-09",
  // Lo que dice Alex, frase por frase (el video trae además los subtítulos quemados).
  transcripcion: [
    "Cada espacio de tu supermercado puede producir. ¿Sabes cuánto está produciendo hoy?",
    "Una punta vacía hace tres semanas.",
    "Un producto que sigue exhibido aunque su contrato venció hace un mes. Nadie se enteró.",
    "Un proveedor que pagó y dice que nunca le montaron.",
    "Una góndola que cada tienda surte a su manera.",
    "¿Por qué pasa? Porque todo vive en una hoja de cálculo y en la memoria de una persona.",
    "RECABRA pone todo lo que se exhibe en tu supermercado en un solo plano.",
    "Vende cada espacio: ves lo libre por fechas y por temporada, vendes con tu tarifa a la vista, y cada contrato queda sobre su mueble.",
    "¿Un proveedor quiere más espacio? Muéstrale en 3D cómo se verá su producto en tu tienda, y cierra el trato ahí mismo.",
    "Que nada se te pase: te avisa antes de cada vencimiento, y quien monta reporta con una foto, con fecha. Tú la verificas.",
    "Y lo que no alquilas, igual en todas tus sedes: armas el planograma de cada góndola, y cada tienda la monta en el mismo orden, con su guía numerada.",
    "¿Cobras por porcentaje de las ventas? RECABRA te propone el corte con los datos de tu sistema, y tú lo apruebas.",
    "Y en una sola pantalla ves cuánto entra, qué vence y qué falta por montar.",
    "Que ningún espacio de tu tienda deje de producir sin que te enteres. Empieza gratis: dibuja tu plano y recorre una sede de ejemplo.",
  ],
  ancho: 1280,
  alto: 720,
};

/** Las direcciones con que la página pide cada archivo. */
export const RUTAS_DEL_VIDEO = {
  mp4: "/video/recabra-como-funciona.mp4",
  webm: "/video/recabra-como-funciona.webm",
  poster: "/video/recabra-como-funciona.jpg",
  /** El póster sin letras para pantallas angostas (opcional; ver `SeccionVideo.tsx`). */
  posterCelular: "/video/recabra-como-funciona-celular.jpg",
  vtt: "/video/recabra-como-funciona.es.vtt",
} as const;
