import { useEffect, useRef } from "react";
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
 *
 * El póster del celular (dibujo aprobado 2026-12-09): en una pantalla angosta
 * la barra de controles tapaba la frase del póster, así que ahí va uno sin
 * letras. `poster` no admite `media`, así que el HTML trae el de siempre (el que
 * leen los buscadores) y el de celular se pone por script: `arranque.js` en
 * las páginas servidas y este efecto cuando la portada la dibuja React. Los
 * dos usan `ANCHO_DEL_CELULAR`.
 */
const ANCHO_DEL_CELULAR = "(max-width: 820px)";
export default function SeccionVideo({ id = "video" }: { id?: string }) {
  const hay = PUBLICO.video;
  const ref = useRef<HTMLVideoElement>(null);
  const celular = hay?.posterCelular ? RUTAS_DEL_VIDEO.posterCelular : undefined;
  useEffect(() => {
    const v = ref.current;
    if (!v || !celular || typeof window.matchMedia !== "function") return;
    if (window.matchMedia(ANCHO_DEL_CELULAR).matches && v.paused && v.currentTime === 0) v.poster = celular;
  }, [celular]);
  if (!hay) return null;
  return (
    <figure className="video" id={id}>
      <div className="video__caja">
        <video
          ref={ref}
          controls
          playsInline
          preload="none"
          poster={RUTAS_DEL_VIDEO.poster}
          width={VIDEO.ancho}
          height={VIDEO.alto}
          aria-label={VIDEO.titulo}
          data-poster-celular={celular}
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
