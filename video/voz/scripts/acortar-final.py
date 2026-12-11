# Paso 3 (lo llama preguntas.py) · Acelera sólo el final (sin cambiar el tono), con fundido: quita el final arrastrado.
# uso: acortar-final.py ENTRADA SALIDA TRAMO_MS TEMPO
import sys, subprocess, numpy as np, soundfile as sf, tempfile
src, dst, tramo, tempo = sys.argv[1], sys.argv[2], float(sys.argv[3]) / 1000, float(sys.argv[4])
x, sr = sf.read(src); e = np.convolve(x**2, np.ones(240)/240, "same"); fin = np.where(e > e.max()*0.002)[0][-1]
corte = max(0, int(fin - tramo*sr)); d = tempfile.mkdtemp()
sf.write(f"{d}/a.wav", x[:corte + int(0.03*sr)], sr); sf.write(f"{d}/b.wav", x[corte:], sr)
subprocess.run(["ffmpeg","-nostdin","-loglevel","error","-y","-i",f"{d}/b.wav","-af",f"atempo={tempo}",f"{d}/b2.wav"], check=True)
subprocess.run(["ffmpeg","-nostdin","-loglevel","error","-y","-i",f"{d}/a.wav","-i",f"{d}/b2.wav",
                "-filter_complex","acrossfade=d=0.03:c1=tri:c2=tri",dst], check=True)
