# El video de la portada y la voz de Alex: lo aprendido

> Engram (pendiente de cargar) · `video/portada` · sesión del 2026-12-08 al
> 2026-12-10. Las fuentes están en [`video/`](../../video/README.md) y la receta
> de la voz en [`video/voz/RECETA.md`](../../video/voz/RECETA.md).

## Cómo trabaja el dueño con el video

- **Elige oyendo y viendo**, no leyendo. Se le mandan muestras numeradas («11b…11f»,
  «12», «14») y responde con el número y lo que no le gusta. Cada ronda cambia
  **una sola cosa**, para saber cuál arregló el problema.
- **Sus palabras y lo que había detrás:**
  - «Ruido» era el pitido metálico de Kokoro. Lo arregló Vocos.
  - «Slowmotion» era el final de las preguntas arrastrado. Lo arregló acortar los
    últimos 380 ms.
  - «Parece que lo estuviese leyendo» era generar frase por frase. Lo arregló
    generar cada línea de una pasada.
  - «No se alcanza a ver» era que faltaba tiempo en pantalla. Se agregó pausa
    después de la voz y se demoró la entrada de la cámara.
- **«Aprobado, abre PR y merge, sin tanta revisión»** quiere decir que no hace
  falta revisión local extra. El merge sigue siendo solo con GitHub en verde.

## Voz (Kokoro `em_alex`)

- **`lang="es"` en Kokoro es español de España** (dice «z»). Para Latinoamérica:
  fonemizar con `es-419` y endurecer ð→d, β→b, ɣ→ɡ, x→h.
- **`Kokoro.create()` parte en la puntuación** y genera cada pedazo aparte: suena
  leído. `_create_audio(tokenizer.known(fonemas), estilo, 1.05)` con la línea
  entera suena corrido.
- **Kokoro dice las preguntas bajando**, como una afirmación.
  - Solo se suben las de sí o no; las de qué / por qué / cuánto bajan en español.
  - Funcionó así: primero acortar el final y después subir el tono con WORLD
    (+4,5 st en 330 ms).
  - Dentro de una línea, el fin de la pregunta se busca en el punto de menos
    energía cerca de donde cae el «?».
- **El modelo bueno es el fp32** (`kokoro-v1.0.onnx`, 325 MB), no el int8.
- **Vocos limpia, DeepFilterNet no.** DeepFilterNet casi no cambia nada; Vocos
  (`charactr/vocos-mel-24khz`) quita los pitos de 4,8 y 9,6 kHz.
- **Un script llamado `vocos.py` tapa la librería** (`import vocos` se importa a
  sí mismo).
- **Edge TTS no sirve en la nube:** el proxy no deja pasar WebSockets.

## Render (Remotion)

- **Chromium deja cuadros sueltos mal pintados**: uno negro o una tesela. Se
  encuentran con shot-qc (`.claude/skills/shot-qc`) y se rehacen con
  `video/remotion/parchar.mjs`.
- **El ritmo sale de la voz:** cada escena dura su línea más 0,3 s. Al cambiar
  una voz hay que actualizar `voz-v2.json`, o la imagen se desfasa.
- **shot-qc trae límites genéricos.** Sin ajustar daba 55 puntos con alarmas
  falsas: las pausas a propósito, el fundido y los fondos oscuros. Los límites de
  RECABRA se midieron sobre el video aprobado.

## Lo que debe quedar en el repo el mismo día

Las fuentes del video vivieron dos días solo en el disco temporal de la sesión.
Si el contenedor se hubiera reciclado, se perdían la voz, el proyecto y el
storyboard. Ahora están en `video/`.
