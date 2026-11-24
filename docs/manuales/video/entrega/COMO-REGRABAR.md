# Cómo regrabar el video «RECABRA · cómo funciona»

El video se hace con la app DE VERDAD: una copia local, sobre la **sede de ejemplo de un
supermercado recién fundado**, recorrida con Playwright. No se filma la pantalla: de cada estado se
saca una captura nítida y un compositor arma los cuadros (cámara, cursor, rótulos, tarjetas); ffmpeg
los une. Nada sale de la máquina y no se toca ninguna base del repositorio.

## El comando único

```sh
cd frontend && npm run build && cd ..        # la app que se graba (frontend/dist)
sh <carpeta>/grabador/todo.sh                # de cero a los entregables, en <carpeta>/entrega/
```

`todo.sh` hace, en orden: levanta el servidor sobre una base nueva y funda el supermercado
(`levantar.sh`), graba (`grabar.cjs`), compone (`componer.cjs`), monta (`montar.cjs`) y apaga el
servidor. A calidad final tarda unos 17 minutos (6 de grabar, 4 de componer, 7 de codificar);
`VIDEO_ESCALA=1 sh todo.sh` hace un borrador algo más rápido (capturas chicas: sirve para revisar
tiempos y encuadres, no para publicar). Con `VIDEO_CONSTRUIR=1` reconstruye antes `frontend/dist`.

Lo que necesita (se cambia en `entorno.sh` o con variables de entorno):

| Variable | Qué es | Por defecto |
|---|---|---|
| `VIDEO_RAIZ` | el repositorio (usa `backend/`, `frontend/dist` y `frontend/e2e/app_e2e.py`) | el repositorio donde está `grabador/` |
| `PYTHON` | un Python 3.11 con las dependencias del backend | `python3` (hay que apuntarlo a un entorno con `backend/requirements.txt` instalado) |
| `VIDEO_CHROMIUM` | el Chromium que abre Playwright | `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` |
| `VIDEO_NODE_MODULES` | dónde está `playwright` | `frontend/node_modules` |
| `VIDEO_PUERTO` | el puerto del servidor | `8941` |
| `VIDEO_DIR` | la carpeta de trabajo (cuadros, `tmp/`, `entrega/`) | `$TMPDIR/recabra-video` (fuera del repositorio: pesa cerca de 2 GB) |

Además: `node` y `ffmpeg` (con `libx264` y `libvpx-vp9`).

## El archivo que se toca: `escenas.json`

Todo lo que cambia entre una grabación y otra está ahí; el código sólo tiene las primitivas.

- **`video`**: nombre de salida, tamaño, cuadros por segundo, el fundido entre tomas, la calidad
  (`crf_mp4`, `crf_webm`: más bajo = más calidad y más peso), el segundo del póster
  (`poster_segundo`), el ritmo de lectura con que se estima cada frase (`palabras_por_segundo`) y
  `url` (la dirección de la tarjeta de cierre; vacía = no se dibuja).
- **`datos`**: el nombre del supermercado que se funda, el correo de su dueño (el que se ve arriba
  a la derecha), lo que se escribe en pantalla (`textos`: el proveedor, quién monta, el destino del
  planograma) y los dibujos que se suben (`dibujos`: la planometría y la «foto» del montaje, que
  salen de `recursos/punta.html`).
- **`prohibido`**: textos que no pueden aparecer en pantalla. Si aparece uno, la grabación se
  detiene y dice en qué captura. Ahí van los nombres reales que no deban salir.
- **`escenas`**: una por frase del guion. Cada una tiene su `titulo` (el rótulo corto), su `frase`
  LITERAL (va a los subtítulos y al guion, no a la pantalla), opcionalmente `partes` (en qué
  momento cae cada trozo de la frase) y una o varias `tomas` con sus `pasos`.

Los pasos, uno por renglón: `ir` (abrir una ruta), `clic`, `mover`, `escribir`, `tecla`,
`arrastrar`, `rueda`, `desplazar`, `archivo` (elegir un archivo), `camara` (adónde mira: `"todo"`,
una zona `rect`, o un elemento `sel`, con `zoom`), `pausa`, `rotulo` (esconder o mostrar el rótulo),
`preparar` (dejar algo listo por la API: el enlace de montaje, el enlace de la guía) y
`fuera_de_camara` (lo que se hace sin que se vea). Cada paso puede llevar `despues` (segundos que
se queda quieto), `momento` (una nota que va al guion con su tiempo) y `marca` (un nombre al que se
ancla una parte de la frase). Un elemento se señala con `{ "rol", "nombre" }`, `{ "texto" }`,
`{ "placeholder" }`, `{ "etiqueta" }`, `{ "sel" }` o un punto `{ "x", "y" }` de la ventana de
1600×900.

**La duración** de cada escena es la de sus pasos, y como mínimo lo que tarda su frase leída a
ritmo natural más un 15 % (lo que falte se queda quieto al final). Si se mide la locución real,
poner `voz_ref` (segundos) en la escena. `guion-con-tiempos.md` se regenera solo.

## Regrabar una parte

```sh
sh grabador/levantar.sh                         # servidor + supermercado nuevo
sh grabador/grabar.sh --solo tarifas            # una escena (o una toma: --solo montaje-2)
sh grabador/componer.sh                         # compone todo y monta los entregables
sh grabador/apagar.sh
```

Ojo: las escenas CAMBIAN los datos (la 2 suma un mueble, la 4 hace un contrato, la 5 lo monta, la
6 publica un planograma) y las siguientes cuentan con eso. Regrabar una suelta sólo sirve si lo que
necesita sigue como lo espera; ante la duda, `todo.sh`. `node grabador/montar.cjs --sin-video`
rehace sólo los subtítulos, el guion y la hoja de contacto (o `sh grabador/montar.sh --sin-video`, que pone el entorno) (por ejemplo, después de cambiar
`partes`).

## Qué hace cada archivo

| Archivo | Qué hace |
|---|---|
| `todo.sh` | El comando único. |
| `entorno.sh` | Rutas, puerto y el secreto de la base descartable. |
| `servidor.sh` | El backend real sobre una base SQLite nueva, sirviendo `frontend/dist`. Es el servidor de los recorridos E2E con cuentas (`frontend/e2e/app_e2e.py`): la app de verdad con un verificador de identidad de prueba, para poder fundar un supermercado sin Firebase. El correo queda «configurado» contra un puerto cerrado de la misma máquina: no sale ningún mensaje. |
| `grabar.sh` / `componer.sh` / `montar.sh` | Cada etapa por separado, con el entorno puesto. |
| `levantar.sh` / `apagar.sh` | Levanta el servidor y funda el supermercado / lo apaga. |
| `fundar.cjs` | Funda «Supermercado Ejemplo» por el alta de verdad (nace en plan gratis, con su sede `EJEMPLO`) y le activa el plan como lo haría la operadora desde la consola, para que «Guardar contrato» guarde y no se vea «Plan gratis». La sede de ejemplo se conserva. |
| `sesion.cjs` | Abre Chromium, pone la sesión del dueño en el navegador (sin la bandeja de Pendientes ni la tarjeta del primer día) y firma el enlace de montaje. |
| `grabar.cjs` | Recorre la app y deja `cuadros/<toma>/*.png` y `linea-de-tiempo.json`. |
| `componer.cjs` + `componer.html` | Arma cada cuadro del video (1920×1080): la captura con el encuadre de la cámara, el cursor, la marca del clic, el rótulo, el marco de teléfono y las tarjetas de apertura y cierre. Deja `cuadros-salida/`. |
| `montar.cjs` | ffmpeg: une las tomas con un fundido y saca el `.mp4`, el `.webm`, los pósteres, los subtítulos, el guion con tiempos y la hoja de contacto. |
| `recursos/punta.html` | Los dos dibujos que se suben a la app (planometría y «foto»). Son dibujos a propósito. |

## Por qué se ve nítido

La ventana del computador mide 1600×900 (el tamaño en que la app se dibuja a escala 1) y se captura
a `deviceScaleFactor` 3: 4800×2700 píxeles por captura, en PNG. Un acercamiento de 2× usa 2400
píxeles de ancho para llenar 1920: nunca se agranda una imagen. El celular (390×844) se captura
también a 3×. No se usa el video de Playwright.

## Lo que hay que saber de la sede de ejemplo

- **No manda correos**, por decisión de producto. Al guardar un contrato en ella, debajo de
  «Contrato guardado» la app dice «No se avisó a nadie. No hay contactos cargados para esta sede.».
  La frase del guion («El proveedor recibe el correo») describe una sede real; por eso la escena 3
  no abre «Correo y nota para el proveedor» y termina en un acercamiento al bloque «Contrato
  guardado» (segunda toma de la escena `contrato`). Para mostrar la confirmación al proveedor
  («Enviada, sin tarifas») habría que grabar esa escena en una sede propia del supermercado.
- Las fechas de la sede de ejemplo son relativas al día del alta: cada grabación funda un
  supermercado nuevo, así que las cifras son siempre las del «primer día».
- Arriba se ve la franja «Ejemplo»: es de la app y dice la verdad (proveedores, marcas y contratos
  inventados).

## Dónde va el video

En `frontend/public/video/` con estos nombres: `recabra-como-funciona.mp4`,
`recabra-como-funciona.jpg` (póster 1280×720), `recabra-como-funciona.webm` y
`recabra-como-funciona.es.vtt`; y sus datos (`duracion`, `fecha`, `transcripcion`) en
`frontend/src/pages/Landing/video.ts`. Después, reconstruir.
