# El video de la portada: las fuentes

Es «Qué resuelve RECABRA, en un minuto»: 1:32, publicado en
`frontend/public/video/recabra-como-funciona.mp4` y aprobado por el dueño el
2026-12-09 (PRs #154 y #156). Aquí está todo lo necesario para rehacerlo o
cambiarlo sin depender de la sesión que lo hizo. La historia y las decisiones
están en `docs/ESTADO.md` › *El video de la portada: «Qué resuelve RECABRA, en un
minuto»*.

| carpeta | qué hay |
|---|---|
| `dibujo/` | El storyboard aprobado (computador y celular). **Primero el dibujo**: un cambio a lo que se ve se dibuja aquí antes de programarlo. |
| `voz/` | La voz «Alex 11f»: el guion (`lineas.tsv`), los scripts y la receta paso a paso (`RECETA.md`). |
| `remotion/` | El video dibujado en código (Remotion 4.0.532), con las voces ya hechas en `public/v2/`. |

## Reglas del video

Además de las del repositorio:

- **Todo dibujado en código.** No es una grabación de la app, a propósito («no
  queremos que nos la copien»).
- **Sin imágenes de IA, sin nombres reales (solo «(ejemplo)») y sin música.** La
  música se le pregunta al dueño antes.
- **Lo que se promete sale de `features/landing/outputs/copy.md` §14.** RECABRA
  no genera ni firma contratos: el trato se cierra con un apretón de manos y el
  contrato se registra sobre el mueble.
- **La voz corre en la máquina.** No se usan servicios en la nube ni se clonan
  voces de personas.

## Rehacer el video de la portada

```bash
cd video/remotion
npm ci
npx tsc --noEmit
sh render.sh V2-Largo          # → out/V2-Largo.mp4 (1920×1080)
```

Primero se revisa el render con shot-qc, que dice qué cuadros parpadean:

```bash
python3 -I ../../.claude/skills/shot-qc/scripts/revisar_video.py out/V2-Largo.mp4 --medidas 1920x1080
```

Chromium deja a veces un cuadro suelto mal pintado: uno negro o una tesela. Si
shot-qc encuentra parpadeos, esos cuadros se rehacen:

```bash
CHROME=… node parchar.mjs V2-Largo out/V2-Largo.mp4 out/V2-Largo-ok.mp4 1611
```

Después se pasa a la web y se revisa contra la página:

```bash
ffmpeg -i out/V2-Largo-ok.mp4 -vf scale=1280:720:flags=lanczos -c:v libx264 -crf 22 -preset slow \
  -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart ../../frontend/public/video/recabra-como-funciona.mp4
python3 -I ../../.claude/skills/shot-qc/scripts/revisar_video.py
```

Si cambia la duración, se actualiza `duracion` en
`frontend/src/pages/Landing/video.ts`. Si cambia lo que dice Alex, también
`transcripcion`. En GitHub, shot-qc corre solo en cada PR que toca el video.

## Dónde se cambia cada cosa

- **Lo que dice la voz:** `voz/lineas.tsv`. Después se sigue `voz/RECETA.md`, se
  copian los `.wav` a `remotion/public/v2/` y se actualizan las duraciones en
  `remotion/src/voz-v2.json`.
- **Escenas, orden y pausas:** `remotion/src/v2/Pelicula.tsx` (`LARGO`).
  - Cada escena dura lo que dura su voz, más 0,3 s.
  - `pausas` agrega segundos después de una voz. En «Una punta vacía» hay 1,8 s,
    para que se vea el mueble marcado en el plano antes de que salga la punta
    vacía.
  - `ENTRA` (24 cuadros) es cuánto espera la cámara antes de entrar.
- **Los dibujos (muebles, productos, personas):** `remotion/src/v2/dibujo-base.ts`
  y `Cerca.ts`.

## Qué falta

- **Versiones corta y vertical (para redes).** `V2-Corto`, `V2-Corto-Vertical` y
  `V2-Largo-Vertical` existen, pero las cortas usan las voces anteriores (`c_*`,
  `raf2`, `ordena`), sin la receta 11f, y ninguna se ha usado. Antes de
  publicarlas: pasar sus líneas por la receta y que el dueño las vea.
- **Música:** no tiene. Si se agrega, se le pregunta antes al dueño.
