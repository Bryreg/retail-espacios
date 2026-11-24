/**
 * MONTAJE: de los cuadros del compositor a los entregables.
 *
 *   entrega/recabra-como-funciona.mp4   H.264 yuv420p, 1920×1080, 30 fps, +faststart, sin audio
 *   entrega/recabra-como-funciona.webm  VP9
 *   entrega/recabra-como-funciona.jpg   póster 1280×720 (≤ 150 kB) y -1080.jpg (1920×1080)
 *   entrega/recabra-como-funciona.es.vtt  subtítulos: las frases literales, alineadas a sus escenas
 *   entrega/guion-con-tiempos.md        por escena: inicio, fin, frase y duración disponible
 *   entrega/hoja-de-contacto.jpg        un cuadro cada 2 s con su tiempo
 *   entrega/COMO-REGRABAR.md            copia de la de esta carpeta
 *
 * Une las tomas con un fundido (`video.transicion`) en un maestro sin pérdida
 * (tmp/maestro.mkv) y de ahí codifica todo. `node montar.cjs --sin-video` rehace
 * sólo los textos (subtítulos y guion) y la hoja de contacto.
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { lanzar, DIR, TMP } = require("./sesion.cjs");

const CFG = JSON.parse(fs.readFileSync(process.env.VIDEO_ESCENAS || path.join(__dirname, "escenas.json"), "utf8"));
const LINEA = JSON.parse(fs.readFileSync(path.join(DIR, "linea-de-tiempo.json"), "utf8"));
const PLAN = JSON.parse(fs.readFileSync(path.join(DIR, "plan.json"), "utf8"));
const ENTREGA = path.join(DIR, "entrega");
const NOMBRE = CFG.video.salida, FPS = CFG.video.fps, T = CFG.video.transicion;
const SIN_VIDEO = process.argv.includes("--sin-video");
const MAESTRO = path.join(TMP, "maestro.mkv");
fs.mkdirSync(ENTREGA, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

const ffmpeg = (args, o = {}) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"], ...o });
const pesoKB = (f) => fs.statSync(f).size / 1024;
const mmss = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const vtt = (t) => `${String(Math.floor(t / 3600)).padStart(2, "0")}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${(t % 60).toFixed(3).padStart(6, "0")}`;
const palabras = (s) => s.trim().split(/\s+/).length;
const leer = (s) => palabras(s) / CFG.video.palabras_por_segundo;       // segundos de locución, estimados

// ── Los tiempos: escenas, partes de la frase y momentos ──────────────────────
function tiempos() {
  const escenas = [];
  let t = 0;
  LINEA.escenas.forEach((esc, i) => {
    const inicio = t, tomas = [];
    for (const toma of esc.tomas) { tomas.push({ ...toma, inicio: t }); t += toma.duracion; }
    escenas.push({ n: i + 1, id: esc.id, titulo: esc.titulo, frase: esc.frase, partes: esc.partes, voz_ref: esc.voz_ref, inicio, fin: t, tomas });
  });
  for (const e of escenas) {
    const marca = (nombre) => {
      for (const tm of e.tomas) if (tm.marcas && nombre in tm.marcas) return tm.inicio + tm.marcas[nombre];
      console.log(`   ⚠ escena ${e.id}: no hay marca «${nombre}» en la grabación; esa parte de la frase queda al empezar la escena`);
      return e.inicio + 0.45;
    };
    const partes = e.partes && e.partes.length ? e.partes : [{ texto: e.frase, desde: 0.45 }];
    if (partes.map((p) => p.texto).join(" ") !== e.frase) throw new Error(`Escena ${e.id}: las partes no suman la frase literal`);
    e.cues = partes.map((p) => ({ texto: p.texto, t0: (p.marca ? marca(p.marca) : e.inicio + (p.desde ?? 0.45)) + (p.corrimiento || 0) }));
    e.cues.forEach((c, i) => {
      const tope = i + 1 < e.cues.length ? e.cues[i + 1].t0 - 0.12 : e.fin - 0.15;
      c.t0 = Math.max(e.inicio + 0.2, c.t0);
      c.voz = leer(c.texto);
      c.t1 = Math.min(tope, c.t0 + Math.max(1.6, c.voz * CFG.video.holgura_de_la_frase + 0.4));
      if (c.t1 < c.t0 + 0.8) c.t1 = c.t0 + 0.8;
      if (c.t1 - c.t0 < c.voz) console.log(`   ⚠ ${e.id}: «${c.texto.slice(0, 30)}…» tiene ${(c.t1 - c.t0).toFixed(1)} s y la frase pide ${c.voz.toFixed(1)} s`);
    });
    e.momentos = e.tomas.flatMap((tm) => (tm.momentos || []).map((m) => ({ t: tm.inicio + m.t, texto: m.texto })));
  }
  return { escenas, total: t };
}

// ── El video ─────────────────────────────────────────────────────────────────
function maestro() {
  const entradas = [], filtros = [];
  PLAN.tomas.forEach((tm) => entradas.push("-framerate", String(FPS), "-i", path.join(DIR, "cuadros-salida", tm.nombre, "%05d.png")));
  let previo = "0:v";
  PLAN.tomas.forEach((tm, i) => {
    if (i === 0) return;
    const sal = `x${i}`;
    filtros.push(`[${previo}][${i}:v]xfade=transition=fade:duration=${T}:offset=${(tm.cuadro0 / FPS).toFixed(4)}[${sal}]`);
    previo = sal;
  });
  filtros.push(`[${previo}]fps=${FPS},format=rgb24[v]`);
  ffmpeg([...entradas, "-filter_complex", filtros.join(";"), "-map", "[v]", "-c:v", "libx264rgb", "-preset", "ultrafast", "-qp", "0", "-an", MAESTRO]);
}
function codificar() {
  const color = ["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=lanczos,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
  const mp4 = path.join(ENTREGA, `${NOMBRE}.mp4`), webm = path.join(ENTREGA, `${NOMBRE}.webm`);
  // GOP largo (10 s): en contenido de pantalla cada cuadro clave pesa, y el corte de escena pone los suyos.
  ffmpeg(["-i", MAESTRO, ...color, "-c:v", "libx264", "-preset", "veryslow", "-crf", String(CFG.video.crf_mp4), "-profile:v", "high", "-level", "4.1",
    "-x264-params", `keyint=${FPS * 10}:min-keyint=${FPS}`, "-r", String(FPS), "-an", "-movflags", "+faststart", mp4]);
  ffmpeg(["-i", MAESTRO, ...color, "-c:v", "libvpx-vp9", "-crf", String(CFG.video.crf_webm), "-b:v", "0", "-row-mt", "1", "-deadline", "good", "-cpu-used", "3",
    "-tune-content", "screen", "-g", String(FPS * 10), "-r", String(FPS), "-an", webm]);
  console.log(`   mp4 ${(pesoKB(mp4) / 1024).toFixed(2)} MB · webm ${(pesoKB(webm) / 1024).toFixed(2)} MB`);
}
function poster(total) {
  const t = String(Math.min(CFG.video.poster_segundo, Math.max(0, total - 0.5)));
  const grande = path.join(ENTREGA, `${NOMBRE}-1080.jpg`), chico = path.join(ENTREGA, `${NOMBRE}.jpg`);
  ffmpeg(["-ss", t, "-i", MAESTRO, "-frames:v", "1", "-q:v", "3", "-pix_fmt", "yuvj420p", grande]);
  for (const q of [2, 3, 4, 5, 6, 8, 10, 12]) {   // la mejor calidad que entre en 150 kB
    ffmpeg(["-ss", t, "-i", MAESTRO, "-frames:v", "1", "-vf", "scale=1280:720:flags=lanczos", "-q:v", String(q), "-pix_fmt", "yuvj420p", chico]);
    if (pesoKB(chico) <= 150) break;
  }
  console.log(`   póster ${pesoKB(chico).toFixed(0)} kB (1280×720) · ${pesoKB(grande).toFixed(0)} kB (1920×1080)`);
}

// ── Los textos ───────────────────────────────────────────────────────────────
function subtitulos({ escenas }) {
  const lineas = ["WEBVTT", ""];
  let n = 0;
  for (const e of escenas) for (const c of e.cues) lineas.push(String(++n), `${vtt(c.t0)} --> ${vtt(c.t1)}`, c.texto, "");
  fs.writeFileSync(path.join(ENTREGA, `${NOMBRE}.es.vtt`), lineas.join("\n"));
}
function guion({ escenas, total }) {
  const pps = CFG.video.palabras_por_segundo;
  const L = [];
  L.push("# RECABRA · cómo funciona — guion con tiempos", "");
  L.push(`Video de **${mmss(total)}** (${total.toFixed(1)} s), ${CFG.video.ancho}×${CFG.video.alto} a ${FPS} fps, **sin audio**: la locución se pone encima.`);
  L.push(`Los tiempos son del video final. «Disponible» es lo que dura la escena; «la frase» es lo que tarda leída a ritmo natural, estimada a ${String(pps).replace(".", ",")} palabras por segundo (no hay una voz medida: ajustar con la locución real).`, "");
  L.push("| # | Escena | Inicio | Fin | Disponible | La frase (estimada) | Sobra |", "|---|---|---|---|---|---|---|");
  for (const e of escenas) {
    const voz = leer(e.frase);
    L.push(`| ${e.n} | ${e.titulo || (e.n === 1 ? "Apertura" : "Cierre")} | ${mmss(e.inicio)} | ${mmss(e.fin)} | ${(e.fin - e.inicio).toFixed(1)} s | ${voz.toFixed(1)} s | ${(e.fin - e.inicio - voz).toFixed(1)} s |`);
  }
  L.push("", "Entre toma y toma hay un fundido de " + String(T).replace(".", ",") + " s que cae al EMPEZAR la toma siguiente: conviene que cada frase arranque unas décimas después del inicio de su escena.", "");
  for (const e of escenas) {
    L.push(`## ${e.n}. ${e.titulo ? e.titulo.replace(/^\d+ · /, "") : (e.n === 1 ? "Apertura" : "Cierre")} — ${mmss(e.inicio)} a ${mmss(e.fin)} (${(e.fin - e.inicio).toFixed(1)} s)`, "");
    L.push(`> «${e.frase}»`, "");
    if (e.titulo) L.push(`En pantalla: «${e.titulo}».`, "");
    L.push("Dónde cae cada parte de la frase (es también lo que marcan los subtítulos):", "");
    for (const c of e.cues) L.push(`- **${mmss(c.t0)} → ${mmss(c.t1)}** · «${c.texto}» · unos ${c.voz.toFixed(1)} s de voz`);
    if (e.momentos.length) {
      L.push("", "Lo que se ve, para calzar la voz:", "");
      for (const m of e.momentos) L.push(`- ${mmss(m.t)} · ${m.texto}`);
    }
    L.push("");
  }
  fs.writeFileSync(path.join(ENTREGA, "guion-con-tiempos.md"), L.join("\n"));
}

// ── La hoja de contacto: un cuadro cada 2 s, con su tiempo ───────────────────
async function hojaDeContacto({ escenas, total }) {
  const dir = path.join(TMP, "contacto");
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  ffmpeg(["-i", MAESTRO, "-vf", `select='not(mod(n\\,${FPS * 2}))',scale=640:360:flags=lanczos`, "-fps_mode", "vfr", "-q:v", "3", path.join(dir, "%03d.jpg")]);
  const cuadros = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort();
  const celdas = cuadros.map((f, i) => {
    const t = i * 2, e = escenas.find((x) => t >= x.inicio && t < x.fin) || escenas[escenas.length - 1];
    return `<figure><img src="${pathToFileURL(path.join(dir, f)).href}"><figcaption><b>${mmss(t)}</b> · escena ${e.n} · ${e.titulo ? "«" + e.titulo + "»" : (e.n === 1 ? "Apertura" : "Cierre")}</figcaption></figure>`;
  }).join("");
  const html = `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{width:2000px;padding:20px;background:#0F172A;font:600 17px -apple-system,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif;color:#fff}
    h1{font-size:24px;margin:0 0 16px}main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}figure{background:#1E293B;border-radius:8px;overflow:hidden}img{display:block;width:100%}
    figcaption{padding:7px 10px;font-weight:500;color:#CBD5E1}b{color:#FFD028;font-family:ui-monospace,Menlo,Consolas,monospace}</style>
    <h1>RECABRA · cómo funciona — un cuadro cada 2 s · ${mmss(total)} en total</h1><main>${celdas}</main>`;
  const pagina = path.join(dir, "hoja.html");
  fs.writeFileSync(pagina, html);
  const nav = await lanzar(["--allow-file-access-from-files"]);
  const page = await (await nav.newContext({ viewport: { width: 2000, height: 1200 }, deviceScaleFactor: 1 })).newPage();
  await page.goto(pathToFileURL(pagina).href);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(ENTREGA, "hoja-de-contacto.jpg"), type: "jpeg", quality: 82, fullPage: true });
  await nav.close();
}

(async () => {
  const t0 = Date.now();
  const tt = tiempos();
  if (!SIN_VIDEO) { maestro(); codificar(); poster(tt.total); }
  subtitulos(tt); guion(tt);
  await hojaDeContacto(tt);
  fs.copyFileSync(path.join(__dirname, "COMO-REGRABAR.md"), path.join(ENTREGA, "COMO-REGRABAR.md"));
  console.log(`✔ entregables en ${ENTREGA} · ${tt.total.toFixed(2)} s · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const e of tt.escenas) console.log(`   ${e.n}. ${(e.titulo || e.id).padEnd(28)} ${mmss(e.inicio)} → ${mmss(e.fin)}  (${(e.fin - e.inicio).toFixed(1)} s · frase ≈ ${leer(e.frase).toFixed(1)} s)`);
})().catch((e) => { console.error("✖", e.message || e); process.exit(1); });
