# Paso 2 · Cada línea de lineas.tsv, de una pasada, con Kokoro em_alex (es-419, consonantes firmes).
# Correr desde video/voz/trabajo/ con el entorno de Kokoro:  ../.kokoro/bin/python ../scripts/generar.py
# Escribe crudo/<id>.wav y crudo/cortes.json. Ver ../RECETA.md.
import json, os, numpy as np, soundfile as sf, espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from kokoro_onnx import Kokoro
D = "crudo"; os.makedirs(D, exist_ok=True)
lineas = dict(l.rstrip("\n").split("\t", 1) for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lineas.tsv"), encoding="utf-8") if "\t" in l)
k = Kokoro("kokoro.onnx", "voices.bin"); estilo = k.get_voice_style("em_alex")

def ph(t):
    # Escribir como se dice; fonemas latinos; consonantes firmes.
    t = t.replace("RECABRA", "Recabra").replace("3D", "tres dé")
    return (k.tokenizer.phonemize(t, "es-419")
            .replace("ð", "d").replace("β", "b").replace("ɣ", "ɡ").replace("x", "h"))

cortes = {}
for i, texto in lineas.items():
    f = k.tokenizer.known(ph(texto))
    w, sr = k._create_audio(f, estilo, 1.05)        # TODA la línea de una pasada, velocidad 1,05
    e = np.convolve(w**2, np.ones(480)/480, "same"); act = np.where(e > e.max()*0.001)[0]
    w = w[max(0, act[0]-480): act[-1]+2400]          # recorta silencios (20 ms antes, 100 ms después)
    marcas = []
    for j, c in enumerate(f):                         # dónde cae cada «?» que no es el final
        if c == "?" and j < len(f) - 2:
            est = j / len(f) * len(w); lo, hi = int(est - 0.30*sr), int(est + 0.40*sr)
            e2 = np.convolve(w**2, np.ones(1440)/1440, "same"); marcas.append(int(lo + np.argmin(e2[lo:hi])))
    sf.write(f"{D}/{i}.wav", w, sr); cortes[i] = [m/sr for m in marcas]
    print(i, round(len(w)/sr, 2), "s")
json.dump(cortes, open(f"{D}/cortes.json", "w"))
