/**
 * COMPOSITOR: de la línea de tiempo del grabador a los cuadros del video.
 *
 * Para cada toma calcula, cuadro por cuadro (30 fps), qué captura se ve, el
 * encuadre de la cámara, dónde está el cursor y qué marcas de clic hay; se lo
 * pasa a `componer.html` (Chromium a 1920×1080) y guarda el PNG. Los cuadros
 * quedan en `cuadros-salida/<toma>/00001.png`; `montar.cjs` los une con ffmpeg
 * (con un fundido entre tomas) y saca los entregables.
 *
 *   node componer.cjs                 todas las tomas
 *   node componer.cjs --solo plano-1  una toma
 */
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { lanzar, DIR } = require("./sesion.cjs");

const CFG = JSON.parse(fs.readFileSync(process.env.VIDEO_ESCENAS || path.join(__dirname, "escenas.json"), "utf8"));
const LINEA = JSON.parse(fs.readFileSync(path.join(DIR, "linea-de-tiempo.json"), "utf8"));
const SALIDA = path.join(DIR, "cuadros-salida");
const SOLO = (() => { const i = process.argv.indexOf("--solo"); return i > 0 ? process.argv[i + 1].split(",") : null; })();
const FPS = CFG.video.fps, W = CFG.video.ancho, H = CFG.video.alto, TRANS = CFG.video.transicion;

const suave = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2));
const suave2 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const url = (rel) => pathToFileURL(path.join(DIR, rel)).href;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** El plan del video entero: cada toma con su cuadro inicial y cuántos cuadros lleva. */
function plan() {
  const tomas = [];
  let t = 0;
  for (const esc of LINEA.escenas) {
    const inicioEscena = t;
    for (const toma of esc.tomas) { tomas.push({ escena: esc, toma, inicio: t, inicioEscena }); t += toma.duracion; }
  }
  tomas.forEach((x, i) => {
    x.cuadro0 = Math.round(x.inicio * FPS);
    const fin = i + 1 < tomas.length ? Math.round(tomas[i + 1].inicio * FPS) : Math.round(t * FPS);
    x.visibles = fin - x.cuadro0;
    // Menos la última, cada toma lleva de más los cuadros de la transición (quieta en su último estado).
    x.cuadros = x.visibles + (i + 1 < tomas.length ? Math.round(TRANS * FPS) : 0);
    x.ultimaDeLaEscena = i + 1 >= tomas.length || tomas[i + 1].escena !== x.escena;
  });
  return { tomas, total: t };
}

function pantallaDelCelular() {
  const c = CFG.captura.celular, m = CFG.captura.marco_celular, k = m.alto_pantalla / c.alto;
  return { x: r3(m.centro_x - (c.ancho * k) / 2), y: r3((H - m.alto_pantalla) / 2), w: r3(c.ancho * k), h: m.alto_pantalla };
}

/** El estado del escenario en el instante `t` de la toma. */
function estado(x, t) {
  const toma = x.toma;
  const tt = Math.min(t, toma.duracion);              // pasado el final, queda quieta
  const e = { tipo: toma.lienzo, a: null, b: null, mezcla: 1, cam: { x: 0, y: 0, w: W, h: H }, cursor: null, ondas: [], rotulo: null };

  // La captura vigente (y la anterior, mientras se funde).
  let i = -1;
  for (let k = 0; k < toma.cuadros.length; k++) { if (toma.cuadros[k].t <= tt + 1e-6) i = k; else break; }
  if (i < 0 && toma.cuadros.length) i = 0;
  if (i >= 0) {
    const c = toma.cuadros[i];
    e.a = url(c.archivo);
    if (i > 0 && c.fundido > 0 && tt - c.t < c.fundido) { e.b = url(toma.cuadros[i - 1].archivo); e.mezcla = r3(suave2((tt - c.t) / c.fundido)); }
  }

  if (toma.lienzo === "tarjeta") {
    e.tarjeta = { ...toma.tarjeta, fondo_ancho: CFG.captura.escritorio.ancho };
    e.t = r3(tt); e.dur = toma.duracion; e.url = CFG.video.url || "";
    if (toma.cuadros.length) e.a = url(toma.cuadros[toma.cuadros.length - 1].archivo);
    e.b = null;
    return e;
  }
  if (toma.lienzo === "celular") e.pantalla = pantallaDelCelular();

  // La cámara.
  let cam = { ...toma.cam_inicial };
  for (const m of toma.camara) {
    if (tt >= m.t1) cam = { x: m.x, y: m.y, w: m.w, h: m.h };
    else if (tt > m.t0) {
      const u = suave((tt - m.t0) / (m.t1 - m.t0));
      cam = { x: cam.x + (m.x - cam.x) * u, y: cam.y + (m.y - cam.y) * u, w: cam.w + (m.w - cam.w) * u, h: cam.h + (m.h - cam.h) * u };
      break;
    } else break;
  }
  e.cam = { x: r3(cam.x), y: r3(cam.y), w: r3(cam.w), h: r3(cam.h) };

  // El cursor.
  let pos = { ...toma.cursor_inicial }, activo = false, apretado = 0, ultimaActividad = -99, proxima = 99;
  for (const s of toma.cursor) {
    if (tt >= s.t1) { pos = { x: s.x1, y: s.y1 }; ultimaActividad = Math.max(ultimaActividad, s.t1); }
    else if (tt >= s.t0) {
      const u0 = (tt - s.t0) / (s.t1 - s.t0), u = s.curva === "lineal" ? u0 : suave2(u0);
      pos = { x: s.x0 + (s.x1 - s.x0) * u, y: s.y0 + (s.y1 - s.y0) * u };
      activo = true; if (s.apretado) apretado = 1;
      break;
    } else { proxima = Math.min(proxima, s.t0); break; }
  }
  for (const c of toma.clics) {
    const d = tt - c.t;
    if (d >= 0 && d < 0.55) e.ondas.push({ x: r3(c.x), y: r3(c.y), u: r3(d / 0.55) });
    if (d >= -0.04 && d < 0.2) apretado = Math.max(apretado, d < 0.06 ? 1 : 1 - (d - 0.06) / 0.14);
    if (d >= 0) ultimaActividad = Math.max(ultimaActividad, c.t + 0.3);
    else proxima = Math.min(proxima, c.t);
  }
  let alfa = 1;
  if (toma.lienzo === "celular" && !activo) {
    // El dedo sólo se ve cuando toca o desliza.
    const sale = clamp(1 - (tt - ultimaActividad - 0.3) / 0.3, 0, 1), entra = clamp(1 - (proxima - tt) / 0.2, 0, 1);
    alfa = Math.max(sale, entra);
  }
  e.cursor = { x: r3(pos.x), y: r3(pos.y), alfa: r3(alfa), apretado: r3(apretado) };

  // El rótulo del paso: entra al empezar la escena y se queda.
  if (x.escena.titulo) {
    const te = x.inicio - x.inicioEscena + t;
    e.rotulo = { texto: x.escena.titulo, alfa: r3(clamp((te - 0.25) / 0.4, 0, 1)) };
    if (e.rotulo.alfa > 0 && e.rotulo.alfa < 1) e.rotulo.alfa = r3(1 - Math.pow(1 - e.rotulo.alfa, 3));
    // Un paso puede esconderlo (un acercamiento donde taparía lo que se muestra) y volver a mostrarlo.
    for (const r of (toma.rotulos || [])) if (tt >= r.t) { const u = clamp((tt - r.t) / 0.3, 0, 1); e.rotulo.alfa = r3(e.rotulo.alfa * (r.ver ? u : 1 - u)); }
  }
  return e;
}

(async () => {
  const t0 = Date.now();
  const { tomas, total } = plan();
  fs.writeFileSync(path.join(DIR, "plan.json"), JSON.stringify({
    fps: FPS, transicion: TRANS, total,
    tomas: tomas.map((x) => ({ nombre: x.toma.nombre, escena: x.escena.id, inicio: x.inicio, cuadro0: x.cuadro0, visibles: x.visibles, cuadros: x.cuadros })),
  }, null, 1));
  const nav = await lanzar(["--allow-file-access-from-files"]);
  const ctx = await nav.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: "light" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("   ⚠", e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "componer.html")).href);
  await page.evaluate(() => window.listo);
  const cdp = await ctx.newCDPSession(page);

  for (const x of tomas) {
    const nombre = x.toma.nombre;
    if (SOLO && !SOLO.includes(nombre) && !SOLO.includes(x.escena.id)) continue;
    const dir = path.join(SALIDA, nombre);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    let previo = "", archivoPrevio = null, nuevos = 0;
    for (let f = 0; f < x.cuadros; f++) {
      const e = estado(x, f / FPS);
      const clave = JSON.stringify(e);
      const archivo = path.join(dir, `${String(f + 1).padStart(5, "0")}.png`);
      if (clave === previo && archivoPrevio) fs.linkSync(archivoPrevio, archivo);   // cuadro idéntico: no se vuelve a dibujar
      else {
        await page.evaluate((e) => window.pintar(e), e);
        const { data } = await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
        fs.writeFileSync(archivo, Buffer.from(data, "base64"));
        previo = clave; archivoPrevio = archivo; nuevos++;
      }
    }
    console.log(`   ${nombre}: ${x.cuadros} cuadros (${nuevos} dibujados) · empieza en ${x.inicio.toFixed(2)} s`);
  }
  await nav.close();
  console.log(`✔ cuadros en ${SALIDA} · video de ${total.toFixed(2)} s · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})().catch((e) => { console.error("✖", e); process.exit(1); });
