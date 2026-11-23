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
  titulo: "Cómo funciona RECABRA",
  descripcion:
    "Recorrido corto por RECABRA: el plano de la sede, las tarifas, el contrato sobre el mueble, " +
    "el montaje confirmado con foto y los indicadores de ocupación e ingreso.",
  duracion: "",
  fecha: "",
  transcripcion: [],
  ancho: 1280,
  alto: 720,
};

/** Las direcciones con que la página pide cada archivo. */
export const RUTAS_DEL_VIDEO = {
  mp4: "/video/recabra-como-funciona.mp4",
  webm: "/video/recabra-como-funciona.webm",
  poster: "/video/recabra-como-funciona.jpg",
  vtt: "/video/recabra-como-funciona.es.vtt",
} as const;
