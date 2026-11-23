import { PUBLICO } from "./entorno";
import { RUTAS_DEL_VIDEO, VIDEO } from "./video";

/**
 * El video de «Cómo funciona», alojado en el propio sitio.
 *
 * Reglas (no son cosméticas):
 *  · `<video>` nativo y archivos propios: sin reproductor de terceros, sin
 *    `iframe`, sin scripts. Entra bajo la CSP de siempre (`default-src 'self'`).
 *  · `preload="none"` y póster con medidas: el video no baja un byte hasta que
 *    alguien toca reproducir, así que no pesa en el LCP; la caja reserva su
 *    16:9 desde el primer pintado y no mueve nada (CLS 0).
 *  · Sin `autoplay`. `controls` y `playsInline` para el celular.
 *  · La transcripción va ENTERA en el HTML servido (plegada): es lo que leen
 *    los buscadores y los asistentes, y quien no puede oír el video.
 *
 * Si los archivos no están en el build (`PUBLICO.video === null`), no dibuja
 * nada: la portada se publica igual, antes de que llegue el video.
 */
export default function SeccionVideo({ id = "video" }: { id?: string }) {
  const hay = PUBLICO.video;
  if (!hay) return null;
  return (
    <figure className="video" id={id}>
      <div className="video__caja">
        <video
          controls
          playsInline
          preload="none"
          poster={RUTAS_DEL_VIDEO.poster}
          width={VIDEO.ancho}
          height={VIDEO.alto}
          aria-label={VIDEO.titulo}
        >
          {hay.webm && <source src={RUTAS_DEL_VIDEO.webm} type="video/webm" />}
          <source src={RUTAS_DEL_VIDEO.mp4} type="video/mp4" />
          {hay.vtt && (
            <track kind="captions" src={RUTAS_DEL_VIDEO.vtt} srcLang="es" label="Español" default />
          )}
          <a href={RUTAS_DEL_VIDEO.mp4}>Descargar el video «{VIDEO.titulo}»</a>
        </video>
      </div>
      <figcaption className="video__pie">{VIDEO.descripcion}</figcaption>
      {VIDEO.transcripcion.length > 0 && (
        <details className="video__texto">
          <summary>Transcripción del video</summary>
          {VIDEO.transcripcion.map((p, i) => <p key={i}>{p}</p>)}
        </details>
      )}
    </figure>
  );
}
