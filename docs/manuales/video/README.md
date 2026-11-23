# Video explicativo de la portada («cómo se usa RECABRA») — EN PAUSA

Estado al 2026-11-23: **guion aprobado por el dueño; el video NO está hecho.** El dueño pidió
dejarlo para después. Esta carpeta guarda lo necesario para retomarlo sin el chat donde nació.

## Decisiones del dueño
- Video corto (~75–85 s) de cómo se usa el sistema, para la portada pública.
- **Sin voz ni música:** la locución la pone él después con ElevenLabs. Hay que entregarle el video,
  el guion con los tiempos de cada frase y el archivo de subtítulos.
- Grabaciones reales de la app (nada generado por IA), con títulos cortos por paso, cursor visible y
  acercamientos.
- **Ningún cliente ni proveedor real en pantalla** (nada de «Galerías»). El corte final se graba
  sobre la **sede de ejemplo** del plan gratis (`services/sede_de_ejemplo.py`): es lo que ve quien se
  registra. Conviene grabar sobre un supermercado recién fundado (las fechas de la sede de ejemplo
  son relativas al día del alta y envejecen).
- Las cuentas de video conectadas (Higgsfield, 21st) estaban en plan gratuito y sin créditos: el
  montaje se hace local con Playwright + ffmpeg.

## Guion aprobado (texto literal de la locución y de los subtítulos; español neutro)
1. Apertura. «¿Sabes qué espacios de tu supermercado están libres, quién ocupa cada uno y hasta cuándo?»
2. El plano. «En RECABRA dibujas el plano de cada sede, con sus góndolas, puntas y neveras.»
3. Las tarifas. «Defines cuánto vale cada tipo de espacio.»
4. El contrato. «Para vender, eliges las fechas, tocas el espacio en el plano y guardas el contrato. El proveedor recibe el correo.»
5. El montaje. «Quien monta recibe un enlace en su celular, ve dónde queda y confirma con una foto. Sin contraseñas.»
6. Los indicadores. «Y tú ves cuánto se cobra al mes, qué vence pronto y qué falta por montar.»
7. Cierre. «Empieza gratis: dibuja tu plano y recorre una sede de ejemplo.»

## Qué hay acá
- `ENCARGO.md`: el encargo completo (qué mostrar en cada escena, calidad, entregables). Las rutas
  `$S/…` eran de una carpeta temporal que ya no existe: reemplazarlas por una carpeta de trabajo nueva.
- `grabador/`: el grabador **a medio hacer** (no llegó a producir un corte). `escenas.json` es el
  archivo que se toca (datos de ejemplo, rutas, selectores, tiempos, acercamientos); `grabar.cjs`
  graba, `componer.cjs` + `componer.html` montan, `sembrar-video.py` + `levantar-video.sh` levantan
  una copia sembrada con las herramientas de `docs/manuales/herramientas/`. Todo se configura por
  variables de entorno (`grabador/entorno.sh`). Hoy siembra un «Supermercado Ejemplo» propio; al
  retomarlo, cambiarlo por la sede de ejemplo del plan gratis.

## Dónde va el video cuando esté (la portada ya tiene el hueco, oculto mientras no haya archivos)
En `frontend/public/video/`, con estos nombres exactos:
- `recabra-como-funciona.mp4` (obligatorio; H.264, 1920×1080 o 1280×720, con faststart, ≤ 15–20 MB)
- `recabra-como-funciona.jpg` (obligatorio; póster 1280×720, ≤ 150 kB)
- `recabra-como-funciona.webm` (opcional) y `recabra-como-funciona.es.vtt` (subtítulos, opcional)

Y sus datos en `frontend/src/pages/Landing/video.ts` (`titulo`, `descripcion`, `duracion` ISO 8601,
`fecha`, `transcripcion`). Sin `fecha` no se publica el `VideoObject` ni la entrada del sitemap.
Después: reconstruir y reiniciar.
