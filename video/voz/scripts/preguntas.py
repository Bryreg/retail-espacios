# Paso 3 · Sube el final de las preguntas de sí o no (gancho al final; trato y ventas al principio). «¿Por qué pasa?» no se toca.
# Correr desde video/voz/trabajo/ con el entorno de Vocos:  ../.vocos/bin/python ../scripts/preguntas.py
import json, subprocess, sys, os, numpy as np, soundfile as sf
PY = sys.executable; AQUI = os.path.dirname(os.path.abspath(__file__)); os.makedirs("listo", exist_ok=True); os.makedirs("tmp", exist_ok=True)
cortes = json.load(open("crudo/cortes.json"))
def sube(src, dst, r, tramo):
    subprocess.run([PY, os.path.join(AQUI, "acortar-final.py"), src, "tmp/c.wav", "380", "1.3"], check=True)
    subprocess.run([PY, os.path.join(AQUI, "pregunta.py"), "tmp/c.wav", dst, str(r), str(tramo)], check=True)
plan = {"gancho": ("fin", 4.5, 330), "trato": (0, 4.5, 330), "ventas": (0, 4.5, 330)}
for linea in cortes:
    w, sr = sf.read(f"crudo/{linea}.wav")
    if linea not in plan: sf.write(f"listo/{linea}.wav", w, sr); continue
    cual, r, tramo = plan[linea]
    if cual == "fin": sube(f"crudo/{linea}.wav", f"listo/{linea}.wav", r, tramo); continue
    m = int(cortes[linea][cual] * sr)
    sf.write("tmp/a.wav", w[:m], sr); sube("tmp/a.wav", "tmp/a2.wav", r, tramo)
    a, _ = sf.read("tmp/a2.wav"); sf.write(f"listo/{linea}.wav", np.concatenate([a, w[m:]]), sr)
