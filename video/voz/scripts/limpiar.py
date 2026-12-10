# Paso 4 · Re-síntesis con Vocos (charactr/vocos-mel-24khz): quita el pitido de Kokoro. listo/ → vocos/.
# Correr desde video/voz/trabajo/:  ../.vocos/bin/python ../scripts/limpiar.py   (no llamarlo vocos.py: taparía la librería)
import glob, os, torch, torchaudio
from vocos import Vocos
os.makedirs("vocos", exist_ok=True)
v = Vocos.from_pretrained("charactr/vocos-mel-24khz").eval()
for f in sorted(glob.glob("listo/*.wav")):
    y, sr = torchaudio.load(f); y = y.float()            # Kokoro ya sale a 24 kHz
    with torch.inference_mode(): o = v.decode(v.feature_extractor(y))
    torchaudio.save(f"vocos/{os.path.basename(f)}", o[:, :y.shape[1]], 24000)
