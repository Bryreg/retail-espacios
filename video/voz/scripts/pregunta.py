# Paso 3 (lo llama preguntas.py) · Sube el tono del último tramo con WORLD (pyworld): la pregunta de sí o no sube.
# uso: pregunta.py ENTRADA SALIDA SUBIDA_SEMITONOS TRAMO_MS
import sys, numpy as np, soundfile as sf, pyworld as pw
src, dst, subida = sys.argv[1], sys.argv[2], float(sys.argv[3])
tramo_ms = float(sys.argv[4]) if len(sys.argv) > 4 else 400
x, fs = sf.read(src); x = x.astype(np.float64); fp = 5.0
f0, t = pw.harvest(x, fs, f0_floor=60, f0_ceil=300, frame_period=fp)
sp = pw.cheaptrick(x, f0, t, fs); ap = pw.d4c(x, f0, t, fs)
v = f0 > 0; idx = np.where(v)[0]; fin = idx[-1]; ini = fin - int(tramo_ms / fp)
media = np.median(f0[v][f0[v] > 85])
st = np.where(v, 12*np.log2(np.maximum(f0, 1)/media), 0)
pre = (np.arange(len(f0)) >= ini - 12) & (np.arange(len(f0)) < ini + 4) & v
s0 = max(np.median(st[pre]) if pre.any() else 0.0, -2.0)
liso = np.convolve(st, np.ones(10)/10, mode="same"); nuevo = f0.copy()
for i in range(ini, fin + 1):
    if not v[i]: continue
    k = (i - ini) / max(1, fin - ini); k = 0.5 - 0.5*np.cos(np.pi*k)
    nuevo[i] = media * 2**((s0 + (subida - s0)*k + 0.5*(st[i] - liso[i]))/12)
y = pw.synthesize(nuevo, sp, ap, fs, fp)
y = y[:len(x)] if len(y) >= len(x) else np.pad(y, (0, len(x)-len(y)))
sf.write(dst, (y / np.abs(y).max() * np.abs(x).max()).astype(np.float32), fs)
