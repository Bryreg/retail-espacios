#!/usr/bin/env python3
"""Revisión fija del video de la portada (y de sus versiones para redes).

Mide con ffmpeg/ffprobe —sin modelos, sin internet, sólo la biblioteca estándar—
y dice «pasa» o «no pasa» con el motivo de cada falla. Basado en `shot_qc.py` de
mojomast/open-higgsfield-skills@5a1a2d4 (MIT, ver ../LICENSE), con los límites
ajustados al video de RECABRA (dibujado en código, con pausas a propósito y fondos
oscuros) y con dos revisiones nuevas: el parpadeo de un solo cuadro y el audio.

  python3 revisar_video.py                 # el video de la portada, contra Landing/video.ts
  python3 revisar_video.py otro.mp4 --duracion 30 --medidas 1080x1920
  python3 revisar_video.py ... --json      # el informe entero, para otra herramienta

Sale con 0 si pasa y 1 si no.
"""
import argparse, json, operator, os, re, shutil, statistics, subprocess, sys

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
VIDEO_PORTADA = os.path.join(RAIZ, "frontend", "public", "video", "recabra-como-funciona.mp4")
POSTER_PORTADA = os.path.join(RAIZ, "frontend", "public", "video", "recabra-como-funciona.jpg")
VIDEO_TS = os.path.join(RAIZ, "frontend", "src", "pages", "Landing", "video.ts")

# Límites. Medidos sobre el video aprobado el 2026-12-09 (1:32, voz 11f):
PAUSA_MAX_S = 4.0       # su pausa más larga es de 2,9 s; más de 4 s quieto es un trabado
NEGRO_INICIO_S = 0.5    # el fundido de entrada dura 0,4 s
NEGRO_FINAL_S = 1.0     # un fundido de salida, si algún día lo lleva
SALTO_LUZ_P95 = 12.0    # parpadeo de brillo general (el aprobado: 0,7)
BORROSO_MAX = 8.0       # mediana de `blurdetect` (el aprobado: 4,1)
LUFS_MIN, LUFS_MAX = -18.0, -14.0   # volumen integrado (el aprobado: -15,9)
PICO_MAX_DB = -0.5      # pico real; el AAC sube unas décimas sobre el limitador
PESO_MAX_MB = 8.0       # la portada lo baja en celulares
TOLERANCIA_S = 1.0      # duración real contra la declarada en video.ts

FF = shutil.which("ffmpeg") or "ffmpeg"
FP = shutil.which("ffprobe") or "ffprobe"


def ff(video, *args, timeout=600):
    r = subprocess.run([FF, "-hide_banner", "-nostats", "-nostdin", "-i", video, *args, "-f", "null", "-"],
                       capture_output=True, text=True, timeout=timeout)
    return r.stderr


def sondear(ruta):
    r = subprocess.run([FP, "-v", "error", "-show_streams", "-show_format", "-of", "json", ruta],
                       capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise SystemExit(f"No se pudo leer {ruta}: {r.stderr.strip()}")
    return json.loads(r.stdout)


def arranque_rapido(ruta):
    """`+faststart`: el índice (moov) va antes de los datos (mdat), así el navegador arranca sin bajar todo."""
    with open(ruta, "rb") as f:
        while True:
            cab = f.read(8)
            if len(cab) < 8:
                return False
            tam, tipo = int.from_bytes(cab[:4], "big"), cab[4:]
            if tipo == b"moov":
                return True
            if tipo == b"mdat":
                return False
            if tam == 1:
                tam = int.from_bytes(f.read(8), "big") - 8
            elif tam == 0:
                return False
            f.seek(tam - 8, 1)


def parpadeos(video, ancho, alto):
    """Cuadros sueltos que se apartan de sus dos vecinos cuando los vecinos se parecen entre sí:
    la falla de Chromium al renderizar (un cuadro negro, una tesela). Misma regla que el detector
    con que se revisó el video aprobado, a 128 px de ancho."""
    w = 128
    h = max(2, round(w * alto / ancho / 2) * 2)
    if alto > ancho:                       # vertical: 128 de alto
        h = 128
        w = max(2, round(h * ancho / alto / 2) * 2)
    n = w * h
    proc = subprocess.Popen([FF, "-v", "error", "-nostdin", "-i", video, "-vf", f"scale={w}:{h},format=gray",
                             "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    dif = lambda a, b: sum(map(abs, map(operator.sub, a, b))) / n
    malos, prev2, prev1, i = [], None, None, 0
    while True:
        cuadro = proc.stdout.read(n)
        if len(cuadro) < n:
            break
        if prev2 is not None:
            a, b = dif(prev1, prev2), dif(prev1, cuadro)
            if min(a, b) > 1.2 and dif(prev2, cuadro) < 0.35 * min(a, b):
                malos.append(i - 1)
        prev2, prev1, i = prev1, cuadro, i + 1
    proc.wait()
    return malos


def medir(video, info):
    m = {}
    e = ff(video, "-an", "-vf", "freezedetect=n=0.003:d=0.5")
    ini = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", e)]
    dur = [float(x) for x in re.findall(r"freeze_duration: ([\d.]+)", e)]
    m["pausas"] = [{"desde": round(s, 2), "dura": round(d, 2)} for s, d in zip(ini, dur)]
    e = ff(video, "-an", "-vf", "blackdetect=d=0.1:pix_th=0.10")
    m["negro"] = [{"desde": float(s), "hasta": float(t)}
                  for s, t in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", e)]
    e = ff(video, "-an", "-vf", "select='gt(scene,0.35)',showinfo")
    m["cortes"] = len(re.findall(r"pts_time:", e))
    e = ff(video, "-an", "-vf", "signalstats,metadata=mode=print")
    yavg = [float(x) for x in re.findall(r"lavfi\.signalstats\.YAVG=([\d.]+)", e)]
    saltos = sorted(abs(b - a) for a, b in zip(yavg, yavg[1:]))
    m["cuadros"] = len(yavg)
    m["salto_luz_p95"] = round(saltos[int(0.95 * (len(saltos) - 1))], 2) if saltos else 0.0
    e = ff(video, "-an", "-vf", "blurdetect,metadata=mode=print")
    b = [float(x) for x in re.findall(r"lavfi\.blur=([\d.]+)", e)]
    m["borroso_mediana"] = round(statistics.median(b), 2) if b else None
    m["parpadeos"] = parpadeos(video, info["ancho"], info["alto"])
    if info["audio"]:
        e = ff(video, "-vn", "-af", "ebur128=peak=true")
        resumen = e[e.rfind("Summary:"):]
        lufs = re.search(r"I:\s+(-?[\d.]+) LUFS", resumen)
        pico = re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", resumen)
        m["lufs"] = float(lufs.group(1)) if lufs else None
        m["pico_db"] = float(pico.group(1)) if pico and pico.group(1) != "-inf" else None
    return m


def declarado_en_video_ts():
    try:
        src = open(VIDEO_TS, encoding="utf-8").read()
    except OSError:
        return None
    d = re.search(r'duracion:\s*"PT(?:(\d+)M)?(?:(\d+)S)?"', src)
    an = re.search(r"\bancho:\s*(\d+)", src)
    al = re.search(r"\balto:\s*(\d+)", src)
    if not (d and an and al):
        return None
    return {"duracion": int(d.group(1) or 0) * 60 + int(d.group(2) or 0), "ancho": int(an.group(1)), "alto": int(al.group(1))}


def revisar(video, duracion=None, medidas=None, portada=False):
    d = sondear(video)
    st = d.get("streams", [])
    v = next((s for s in st if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")), {})
    a = next((s for s in st if s.get("codec_type") == "audio"), None)
    info = {"ancho": int(v.get("width", 0)), "alto": int(v.get("height", 0)), "codec": v.get("codec_name"),
            "pixeles": v.get("pix_fmt"), "audio": a is not None, "codec_audio": (a or {}).get("codec_name"),
            "duracion": round(float(v.get("duration") or d["format"].get("duration") or 0), 3),
            "fps": v.get("avg_frame_rate"), "mb": round(os.path.getsize(video) / 1e6, 2),
            "arranque_rapido": arranque_rapido(video)}
    m = medir(video, info)
    fallas, notas = [], []

    if portada:
        dec = declarado_en_video_ts()
        if dec is None:
            fallas.append("No se pudo leer la duración y las medidas de Landing/video.ts.")
        else:
            duracion = duracion if duracion is not None else dec["duracion"]
            medidas = medidas or f'{dec["ancho"]}x{dec["alto"]}'
        if os.path.exists(POSTER_PORTADA):
            p = next(s for s in sondear(POSTER_PORTADA)["streams"] if s.get("codec_type") == "video")
            if medidas and f'{p["width"]}x{p["height"]}' != medidas:
                fallas.append(f'El póster mide {p["width"]}x{p["height"]} y el video {medidas}.')
        else:
            fallas.append("Falta el póster recabra-como-funciona.jpg (sin él la página no publica el video).")

    if info["codec"] != "h264" or info["pixeles"] != "yuv420p":
        fallas.append(f'Formato {info["codec"]}/{info["pixeles"]}: tiene que ser h264/yuv420p para que lo abra cualquier navegador.')
    if not info["audio"]:
        fallas.append("No tiene audio.")
    elif info["codec_audio"] != "aac":
        fallas.append(f'El audio es {info["codec_audio"]}: tiene que ser AAC.')
    if not info["arranque_rapido"]:
        fallas.append("Le falta +faststart: el navegador tendría que bajarlo entero antes de empezar.")
    if medidas and f'{info["ancho"]}x{info["alto"]}' != medidas:
        fallas.append(f'Mide {info["ancho"]}x{info["alto"]} y se esperaba {medidas}.')
    if duracion is not None and abs(info["duracion"] - duracion) > TOLERANCIA_S:
        fallas.append(f'Dura {info["duracion"]:.1f} s y se esperaban {duracion} s'
                      + (" (cambiar «duracion» en Landing/video.ts si el video nuevo es así)." if portada else "."))
    if info["mb"] > PESO_MAX_MB:
        fallas.append(f'Pesa {info["mb"]} MB (máximo {PESO_MAX_MB:g}): se baja lento en celulares.')

    largas = [p for p in m["pausas"] if p["dura"] > PAUSA_MAX_S]
    if largas:
        fallas.append("Imagen trabada más de %g s en: %s." % (PAUSA_MAX_S, ", ".join(f'{p["desde"]:.1f} s ({p["dura"]:.1f} s)' for p in largas)))
    fin = info["duracion"]
    negro = [n for n in m["negro"] if not (n["desde"] < 0.05 and n["hasta"] <= NEGRO_INICIO_S)
             and not (n["hasta"] >= fin - 0.05 and n["desde"] >= fin - NEGRO_FINAL_S)]
    if negro:
        fallas.append("Pantalla negra fuera de los fundidos en: %s." % ", ".join(f'{n["desde"]:.1f}–{n["hasta"]:.1f} s' for n in negro))
    if m["parpadeos"]:
        fps = eval_fps(info["fps"])
        fallas.append("Posibles parpadeos de un cuadro en: %s (rehacer esos cuadros con parchar)." % ", ".join(
            f"cuadro {c} ({c / fps:.2f} s)" for c in m["parpadeos"][:15]))
    if m["salto_luz_p95"] > SALTO_LUZ_P95:
        fallas.append(f'El brillo salta de cuadro a cuadro (p95 {m["salto_luz_p95"]}, máximo {SALTO_LUZ_P95:g}).')
    if m["borroso_mediana"] is not None and m["borroso_mediana"] > BORROSO_MAX:
        fallas.append(f'Se ve borroso (mediana {m["borroso_mediana"]}, máximo {BORROSO_MAX:g}).')
    if info["audio"]:
        if m.get("lufs") is None or not (LUFS_MIN <= m["lufs"] <= LUFS_MAX):
            fallas.append(f'Volumen {m.get("lufs")} LUFS: tiene que quedar entre {LUFS_MIN:g} y {LUFS_MAX:g}.')
        if m.get("pico_db") is not None and m["pico_db"] > PICO_MAX_DB:
            fallas.append(f'El pico llega a {m["pico_db"]} dB (máximo {PICO_MAX_DB:g}): puede sonar rajado.')

    notas.append(f'{len(m["pausas"])} pausas quietas (la más larga {max([p["dura"] for p in m["pausas"]] or [0]):.1f} s), '
                 f'{m["cortes"]} cambios de escena: en este video son a propósito.')
    return {"video": video, "info": info, "medido": m, "fallas": fallas, "notas": notas, "pasa": not fallas}


def eval_fps(txt):
    try:
        n, d = (txt or "30/1").split("/")
        return float(n) / float(d) or 30.0
    except (ValueError, ZeroDivisionError):
        return 30.0


def main(argv=None):
    p = argparse.ArgumentParser(description="Revisión fija del video de la portada.")
    p.add_argument("video", nargs="?", help="por defecto, el de la portada")
    p.add_argument("--duracion", type=float, help="segundos esperados (en la portada sale de video.ts)")
    p.add_argument("--medidas", help="p. ej. 1280x720 o 1080x1920 (en la portada sale de video.ts)")
    p.add_argument("--json", action="store_true")
    a = p.parse_args(argv)
    video = a.video or VIDEO_PORTADA
    if not os.path.exists(video):
        raise SystemExit(f"No existe {video}")
    portada = os.path.abspath(video) == os.path.abspath(VIDEO_PORTADA)
    r = revisar(video, a.duracion, a.medidas, portada)
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=1))
    else:
        i = r["info"]
        print(f'{os.path.relpath(video)} · {i["ancho"]}x{i["alto"]} · {i["duracion"]:.1f} s · {i["mb"]} MB · '
              f'{r["medido"]["cuadros"]} cuadros')
        for f in r["fallas"]:
            print("  ✘ " + f)
        for n in r["notas"]:
            print("  · " + n)
        print("PASA" if r["pasa"] else f'NO PASA ({len(r["fallas"])} falla{"s" if len(r["fallas"]) != 1 else ""})')
    return 0 if r["pasa"] else 1


if __name__ == "__main__":
    sys.exit(main())
