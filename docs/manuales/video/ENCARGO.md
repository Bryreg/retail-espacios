# Video explicativo de RECABRA para la portada («cómo se usa», ~75–85 s)

Tu carpeta de trabajo y entregables: `$S/video/` (S = /tmp/claude-0/-home-user-retail-espacios/7442c445-f376-5dad-8c63-d4539f4e40c0/scratchpad).
NO commitees nada en ningún repo ni rama, no hagas push, no toques `docs/`. No subas nada a
servicios externos (ni el video, ni capturas, ni textos): todo se hace en esta máquina.

## Qué se pide
Un video corto que muestre cómo se usa el sistema, hecho con **grabaciones reales de la app**
(nada generado por IA), montado con títulos breves, cursor visible y acercamientos. **Sin voz ni
música**: el dueño le pone la locución después con ElevenLabs, así que la duración de cada escena
tiene que alcanzar para leer su frase a ritmo natural, y hay que entregarle los tiempos.

## Guion aprobado por el dueño (texto literal de la locución y de los subtítulos; español neutro)
1. Apertura. «¿Sabes qué espacios de tu supermercado están libres, quién ocupa cada uno y hasta cuándo?»
2. El plano. «En RECABRA dibujas el plano de cada sede, con sus góndolas, puntas y neveras.»
3. Las tarifas. «Defines cuánto vale cada tipo de espacio.»
4. El contrato. «Para vender, eliges las fechas, tocas el espacio en el plano y guardas el contrato. El proveedor recibe el correo.»
5. El montaje. «Quien monta recibe un enlace en su celular, ve dónde queda y confirma con una foto. Sin contraseñas.»
6. Los indicadores. «Y tú ves cuánto se cobra al mes, qué vence pronto y qué falta por montar.»
7. Cierre. «Empieza gratis: dibuja tu plano y recorre una sede de ejemplo.»

Qué mostrar en cada escena (ajustá con criterio mirando la app real):
1. Tarjeta de título sobre fondo de marca (o sobre el plano 3D de la sede, atenuado) con la pregunta corta en pantalla.
2. «Plano de la sede»: en Editar, sumar/arrastrar un mueble del catálogo al plano 2D; ver los códigos; pasar un momento al 3D.
3. Ajustes › Comercial › tarifas: los montos en pesos por tipo de espacio.
4. «Contratos»: elegir fechas, tocar un espacio libre en el plano, escribir el proveedor, ver el total, «Guardar contrato» → «Contrato guardado».
5. El enlace de montaje en un CELULAR (viewport de teléfono, compuesto dentro de un marco de teléfono sobre fondo de marca): «Dónde queda», «Lo monté», la foto, «Confirmar» → listo. Si entra, un segundo en «Montajes» del computador mostrando que quedó reportado.
6. «Inicio» (las cuatro cifras) y un paseo corto por «Indicadores» (mapa de oportunidades / contratos).
7. Tarjeta de cierre: «Empieza gratis» + el nombre RECABRA. Sin URL (el dominio todavía no está decidido): dejá el texto de la URL como parámetro vacío.

En pantalla van sólo títulos cortos por paso («1 · Dibuja el plano», «2 · Define tarifas», …), no
la frase entera: la frase va en la voz y en el archivo de subtítulos.

## Datos que se graban
- La app corre local, sembrada, sin tocar producción. Código: armá un worktree de `origin/main`
  (`cd /home/user/retail-espacios && git fetch -q origin main && git worktree add $S/lz-v origin/main --detach && ln -sfn /home/user/retail-espacios/frontend/node_modules $S/lz-v/frontend/node_modules`),
  copiá ahí las herramientas de los manuales, que no están en main
  (`mkdir -p $S/lz-v/docs/manuales && cp -r /home/user/retail-espacios/docs/manuales/herramientas $S/lz-v/docs/manuales/`;
  leé `COMO-SE-HACE.md`, `levantar.sh`, `sembrar.py`, `comun.cjs`), `npx vite build` en
  `$S/lz-v/frontend` y `cd $S/lz-v/docs/manuales/herramientas && TZ=America/Bogota MANUAL_PUERTO=8815 MANUAL_TMP=$S/video/tmp PYTHON=$S/venv/bin/python sh levantar.sh`.
  Clave admin `admin-manual`. Playwright: `require("playwright")` desde `/home/user/retail-espacios/frontend`,
  Chromium en `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. Apagá el servidor al terminar.
- **Nada de un cliente real en pantalla.** La siembra de los manuales muestra el supermercado
  «Galerías» (cliente real): en ESTA copia temporal cambiá el nombre que se ve por uno neutro
  («Supermercado Ejemplo») y los proveedores/marcas por nombres claramente de ejemplo que no
  sean de empresas existentes; correos con dominios `ejemplo.co`/`example.com`. Hacelo en tu copia
  de `sembrar.py` o en la base temporal, nunca en el repo.
- IMPORTANTE: esta primera versión es un **borrador de la cadena completa**. El corte final se
  va a volver a grabar sobre la «sede de ejemplo» del plan gratis (otro frente la está
  construyendo). Por eso el grabador tiene que ser **reproducible con un comando** y con los
  datos/selectores/textos de cada escena en un archivo de configuración aparte, para regrabar
  cambiando ese archivo.

## Calidad
- Salida 1920×1080, 30 fps, H.264 (`yuv420p`, `+faststart`), sin pista de audio (o muda), peso
  objetivo ≤ 10 MB (es contenido de pantalla: comprime bien; subí calidad antes que bajar peso
  si hace falta, tope 15 MB). También `.webm` (VP9) si sale más liviano, y un póster `.jpg` 1920×1080.
- El video grabado por Playwright (`recordVideo`) es de bitrate bajo y borroso: capturá con
  calidad de verdad (screencast por CDP o capturas cuadro a cuadro con `deviceScaleFactor` alto)
  para que los acercamientos (hasta ~2×) sigan nítidos. Letra de la app legible cuando el video
  se vea a ~900 px de ancho en la portada: usá acercamientos a la zona donde pasa la acción.
- Cursor visible y suave (la app no lo dibuja en capturas: inyectá uno), con una marca al hacer
  clic. Escritura a ritmo humano. Sin saltos bruscos, sin parpadeos, sin destellos.
- Títulos y tarjetas con la identidad de la app: colores y tipografías de
  `frontend/src/tema.css` (tokens `--accent`, `--ink`, `--surface`, `--f-display`, …; son pilas
  de sistema: verificá que el Chromium local las pinte bien) y el estilo de la portada
  (`frontend/src/pages/Landing/`). Podés dibujarlos como HTML y capturarlos con Chromium.
  Tema claro.
- Cada escena dura lo que su frase leída a ritmo natural + ~15 % (medí cada frase con una voz
  local sólo como referencia de duración: `cd $S/video && echo "frase" | ./tts/bin/python -m piper -m voces/es_MX-claude-high.onnx -f /tmp/x.wav` y `ffprobe`). No incluyas esa voz en el video.
- Montaje con `ffmpeg` (está en `/usr/bin/ffmpeg`).

## Entregables en `$S/video/entrega/`
- `recabra-como-funciona.mp4` (+ `.webm` si conviene) y `recabra-como-funciona.jpg` (póster).
- `recabra-como-funciona.es.vtt`: subtítulos con las 7 frases literales, alineadas a sus escenas.
- `guion-con-tiempos.md`: por escena, inicio y fin (mm:ss.d), la frase literal y la duración
  disponible, para que el dueño ajuste la locución de ElevenLabs.
- `hoja-de-contacto.jpg`: un cuadro cada 2 s con su tiempo, para revisar de un vistazo.
- `COMO-REGRABAR.md`: el comando único y qué archivo se toca para regrabar con otros datos.

## Antes de terminar
Mirá vos mismo los cuadros (Read de la hoja de contacto y de cuadros sueltos a tamaño completo):
que no aparezca «Galerías» ni ningún nombre real, que no haya textos cortados, cursores
perdidos, pantallas a medio cargar, ni la bandeja de Pendientes tapando; que cada escena
muestre lo que dice su frase. Corregí y volvé a generar hasta que quede limpio.

Informe final: rutas de los entregables, duración y peso, tabla de escenas con tiempos, qué
datos de ejemplo usaste, cómo capturaste (para que yo confíe en la nitidez), qué quedó
imperfecto y qué cambiarías al regrabar sobre la sede de ejemplo.
