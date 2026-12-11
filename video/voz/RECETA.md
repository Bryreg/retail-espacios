# Receta: la voz «Alex 11f»

Es la voz del video de la portada, aprobada por el dueño el 2026-12-09 (PR #156).
Aquí está solo lo que quedó: las pruebas descartadas no se incluyen. Seguida tal
cual, da **los mismos 14 archivos, byte por byte**, que `../remotion/public/v2/`.
Se comprobó el 2026-12-10.

## Qué es

- **Voz:** Kokoro-82M, voz `em_alex` (hombre). Corre **en la máquina**, sin
  servicios de afuera y sin costo.
- **Cuatro retoques que la hicieron sonar nativa y fluida:**
  1. **Pronunciación latina, consonantes firmes.** Fonemas `es-419` (la «s» y no la
     «z» de España) y d/b/g/j duras (ð→d, β→b, ɣ→ɡ, x→h). Además se escribe como se
     dice: «Recabra», «tres dé».
  2. **Cada línea de una sola pasada** (`k._create_audio` con la línea entera).
     `k.create(...)` la parte en la puntuación y suena «leído».
  3. **Las preguntas de sí o no suben al final.** Se acorta el final arrastrado
     (380 ms ×1,3) y se sube el tono +4,5 semitonos en 330 ms con WORLD.
     Las preguntas con qué / por qué / cuánto («¿Por qué pasa?») bajan en
     español, así que no se tocan.
  4. **Vocos** vuelve a sintetizar la onda y quita el pitido metálico del modelo
     (4,8 y 9,6 kHz).
- **Al final:** EQ y compresión suaves, cada línea a −18,5 LUFS, limitador 0,84.
  Sale WAV mono de 24 kHz.

## Paso 0 · Preparar (una vez)

Hace falta ffmpeg. Todo queda en `video/voz/`, ignorado por git (`.gitignore`).

```bash
cd video/voz
uv venv -q --python python3.12 .kokoro
uv pip install -q --python .kokoro/bin/python "kokoro-onnx==0.6.1" "soundfile==0.14.0"
# trae phonemizer 3.6.0, espeakng-loader 0.2.4, onnxruntime 1.32.0
uv venv -q --python python3.11 .vocos
uv pip install -q --python .vocos/bin/python --index-url https://download.pytorch.org/whl/cpu "torch==2.6.0" "torchaudio==2.6.0"
uv pip install -q --python .vocos/bin/python "vocos==0.1.0" "pyworld==0.3.5" "soundfile==0.14.0" "numpy==1.26.4"
mkdir -p trabajo && cd trabajo
R=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
curl -sL --fail -o kokoro.onnx $R/kokoro-v1.0.onnx
curl -sL --fail -o voices.bin  $R/voices-v1.0.bin
sha256sum kokoro.onnx voices.bin
```

Las sumas tienen que dar esto:

```
7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5  kokoro.onnx
bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d  voices.bin
```

`kokoro.onnx` es el modelo fp32 de 325 MB; **no** usar la versión int8. El modelo
de Vocos (`charactr/vocos-mel-24khz`) se baja solo de Hugging Face la primera vez.

## Pasos 1 a 5

El guion es `lineas.tsv`: un ID, un tabulador y el texto. Para cambiar lo que
dice Alex, se cambia ahí. Todo lo demás corre desde `video/voz/trabajo/`:

```bash
../.kokoro/bin/python ../scripts/generar.py     # 2 · crudo/<id>.wav, cada línea de una pasada
../.vocos/bin/python  ../scripts/preguntas.py   # 3 · listo/: suben las preguntas de sí o no
../.vocos/bin/python  ../scripts/limpiar.py     # 4 · vocos/: sin el pitido
sh ../scripts/master.sh                         # 5 · final/: −18,5 LUFS por línea
```

Qué hace cada script:

- **`preguntas.py`:** decide qué preguntas suben. `gancho` tiene la pregunta al
  final. En `trato` y `ventas` va al principio: se corta donde termina, se sube y
  se vuelve a pegar. Para una línea nueva con pregunta de sí o no, se agrega a
  `plan`.
- **`acortar-final.py` y `pregunta.py`:** los llama `preguntas.py`.

## Paso 6 · Al video

1. Copiar `trabajo/final/*.wav` a `../remotion/public/v2/`.
2. Poner la duración de cada línea (`ffprobe`) en `../remotion/src/voz-v2.json`.
   Si es una línea nueva, agregar también su texto: de ahí salen los subtítulos.
3. Renderizar y revisar como dice `../README.md`.

## Lo que se probó y NO va

Esta lista existe para no repetir las pruebas:

- **Edge TTS:** el proxy de la nube no deja pasar WebSockets.
- **Piper y Chatterbox** (también con la voz del dueño clonada): se compararon y
  el dueño se quedó con Alex. Su grabación se borró y no se guarda.
- **DeepFilterNet:** casi no cambia nada.
- **`lang="es"` en Kokoro:** suena a España, con la «z».
- **Generar frase por frase:** suena leído.
