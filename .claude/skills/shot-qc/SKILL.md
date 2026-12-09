---
name: shot-qc
description: Revisión fija, sin modelos y sin internet, del video de la portada de RECABRA y de sus versiones para redes. Mide con ffmpeg el formato (h264/AAC/+faststart), la duración y medidas contra Landing/video.ts, el póster, la imagen trabada, la pantalla negra, los parpadeos de un cuadro, la nitidez y el volumen, y dice «PASA» o «NO PASA» con el motivo. Usar después de cada render y antes de reemplazar frontend/public/video/.
---

# shot-qc (ajustada a RECABRA)

Son mediciones, no opiniones: si alguien (o un modelo que «mira» el video) dice
que se ve bien y los números dicen que no, mandan los números.

```bash
python3 -I .claude/skills/shot-qc/scripts/revisar_video.py
```

Sin argumentos revisa `frontend/public/video/recabra-como-funciona.mp4` contra lo
que declara `frontend/src/pages/Landing/video.ts` (duración, ancho y alto) y el
póster `recabra-como-funciona.jpg`. Para otra versión (la corta o la vertical,
para redes):

```bash
python3 -I .claude/skills/shot-qc/scripts/revisar_video.py ruta/al/video.mp4 --duracion 30 --medidas 1080x1920
```

Sale con 0 si pasa y 1 si no; `--json` da el informe entero. Tarda ~1,5 min con
el video de 1:32. Sólo necesita `ffmpeg`/`ffprobe` (6 o más) y Python 3.

## Qué revisa y por qué esos límites

Los límites se midieron sobre el video aprobado el 2026-12-09 (voz «11f»).

| revisión | falla cuando | el aprobado |
|---|---|---|
| formato | no es h264 + yuv420p, el audio no es AAC o le falta `+faststart` | ok |
| medidas y duración | no coinciden con `video.ts` (±1 s) | 1280×720, 91,8 s («PT1M32S») |
| póster | falta o no mide lo mismo que el video | 1280×720 |
| peso | más de 8 MB | 4,8 MB |
| imagen trabada | algo queda quieto más de 4 s | la pausa más larga, 2,9 s |
| pantalla negra | negro fuera del fundido de entrada (0,5 s) o de salida (1 s) | sólo 0,4 s al empezar |
| parpadeo de un cuadro | un cuadro distinto de sus dos vecinos, que se parecen entre sí (la falla de Chromium al renderizar: un cuadro negro, una tesela) | 0 |
| brillo que salta | p95 del salto de brillo entre cuadros > 12 | 0,7 |
| borroso | mediana de `blurdetect` > 8 | 4,1 |
| volumen | fuera de −18 a −14 LUFS | −15,9 |
| pico | más de −0,5 dB (el AAC sube unas décimas sobre el limitador) | −0,8 |

**Lo que el original marcaba y acá no**, porque en este video es a propósito:
las pausas quietas cortas (hay 47), los cambios de escena y el «recorte» de
blancos y negros (los fondos oscuros y la interfaz dibujada son negro y blanco
puros). Se informan como notas, no como fallas.

## Si falla

- **Parpadeo:** rehacer esos cuadros como imagen fija y pegarlos encima (el
  `parchar.mjs` del proyecto Remotion, ver ESTADO › *El video de la portada*).
- **Duración:** si el video nuevo dura distinto a propósito, cambiar
  `duracion` en `Landing/video.ts` (la usa el `VideoObject` de los buscadores).
- **Volumen o pico:** volver a masterizar la voz (−18,5 LUFS por línea y
  `alimiter=limit=0.84`), no subir el volumen del mp4 final.
- **Formato:** `-c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart`.

## En GitHub

`.github/workflows/video.yml` la corre en cada PR que toque
`frontend/public/video/`, `Landing/video.ts` o esta skill. No corre en los demás
PR, así que no gasta minutos.

## Origen

`scripts/revisar_video.py` parte de `skills/shot-qc/scripts/shot_qc.py` de
[mojomast/open-higgsfield-skills](https://github.com/mojomast/open-higgsfield-skills)
(MIT, commit `5a1a2d4`, leído entero el 2026-12-09; usa sólo ffmpeg local, sin
red). Cambios de RECABRA: límites ajustados, mensajes en español, el
cruce con `video.ts` y el póster, el parpadeo de un cuadro (el detector con que
se revisó el video aprobado, sin numpy) y el volumen. El resto de esa colección
—generar imágenes y video con IA en GPU— **no se usa**: va contra la regla de no
usar imágenes de IA en el video.
