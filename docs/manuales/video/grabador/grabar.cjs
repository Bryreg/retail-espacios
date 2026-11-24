/**
 * GRABADOR del video de RECABRA.
 *
 * Recorre la app REAL (la copia local, sobre la sede de ejemplo de un
 * supermercado recién fundado: `levantar.sh`) con Playwright y, en vez de
 * filmar la pantalla en tiempo real, saca una captura nítida de cada estado
 * (PNG a `deviceScaleFactor` alto) y anota en una línea de tiempo CUÁNDO se ve
 * cada captura, por dónde va el cursor, dónde hace clic y adónde mira la
 * cámara. El montaje (`componer.cjs` + ffmpeg) convierte eso en cuadros a 30 fps.
 *
 * Por qué así y no un screencast: el video de Playwright es borroso, y un
 * screencast depende de la velocidad de la máquina (el 3D por software va a
 * 1 cuadro por segundo). Cuadro a cuadro, cada paso de un arrastre, de una
 * órbita o de una tecla es una captura completa: el movimiento sale parejo y
 * la letra, nítida hasta con 2× de acercamiento.
 *
 * TODO lo que cambia entre una grabación y otra (rutas, selectores, textos que
 * se escriben, tiempos, acercamientos) está en `escenas.json`. Acá sólo viven
 * las primitivas: ir, clic, mover, escribir, arrastrar, rueda, desplazar,
 * archivo, camara, pausa, preparar, fuera_de_camara, rotulo.
 *
 *   node grabar.cjs               graba todas las escenas
 *   node grabar.cjs --solo plano  regraba una escena (las demás quedan como estaban);
 *                                 también una toma: --solo montaje-2. OJO: las escenas
 *                                 cambian los datos (venden, montan, publican): regrabar una
 *                                 suelta sólo sirve si lo que necesita sigue como lo espera.
 *   VIDEO_ESCALA=1 node grabar.cjs   borrador rápido (capturas chicas)
 */
const fs = require("node:fs");
const path = require("node:path");
const { lanzar, abrir, enlaceDeMontaje, api, sesionFundada, BASE, DIR, TMP } = require("./sesion.cjs");
const { pathToFileURL } = require("node:url");

const ESCENAS = process.env.VIDEO_ESCENAS || path.join(__dirname, "escenas.json");
const CFG = JSON.parse(fs.readFileSync(ESCENAS, "utf8"));
const CUADROS = path.join(DIR, "cuadros");
const LINEA = path.join(DIR, "linea-de-tiempo.json");
const ESCALA = Number(process.env.VIDEO_ESCALA || 0);
const SOLO = (() => { const i = process.argv.indexOf("--solo"); return i > 0 ? process.argv[i + 1].split(",") : null; })();
const W = CFG.video.ancho, H = CFG.video.alto;
const PROHIBIDO = (CFG.prohibido || []).map((p) => new RegExp(p, "i"));

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const suave = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
function azar(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Dónde cae el lienzo (la ventana capturada) en el escenario de 1920×1080. */
function geometria(lienzo) {
  if (lienzo === "celular") {
    const c = CFG.captura.celular, m = CFG.captura.marco_celular;
    const k = m.alto_pantalla / c.alto;
    return { k, ox: m.centro_x - (c.ancho * k) / 2, oy: (H - m.alto_pantalla) / 2, ancho: c.ancho, alto: c.alto };
  }
  const e = CFG.captura.escritorio;
  return { k: W / e.ancho, ox: 0, oy: 0, ancho: e.ancho, alto: e.alto };
}

const vars = { sede: CFG.datos.sede, supermercado: CFG.datos.supermercado, base: BASE };
for (const [k, v] of Object.entries(CFG.datos.textos || {})) vars[k] = v;
function conVars(x) {
  if (typeof x === "string") return x.replace(/\$\{(\w+)\}/g, (_, k) => { if (!(k in vars)) throw new Error(`Falta la variable \${${k}}`); return String(vars[k]); });
  if (Array.isArray(x)) return x.map(conVars);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, conVars(v)]));
  return x;
}

class Toma {
  constructor(page, lienzo, carpeta, opciones = {}) {
    this.page = page; this.lienzo = lienzo; this.carpeta = carpeta; this.g = geometria(lienzo);
    this.t = 0; this.n = 0;
    this.cuadros = []; this.cursor = []; this.clics = []; this.camara = []; this.momentos = []; this.marcas = {}; this.rotulos = [];
    const ci = opciones.cursor_inicial || (lienzo === "celular" ? [this.g.ancho / 2, this.g.alto * 0.62] : [this.g.ancho * 0.52, this.g.alto * 0.56]);
    this.pos = { x: ci[0], y: ci[1] };            // en px del lienzo
    this.cam = { x: 0, y: 0, w: W, h: H };        // en px del escenario
    this.camInicial = { ...this.cam };
    this.rnd = azar(1234 + carpeta.length * 77);
    fs.rmSync(carpeta, { recursive: true, force: true });
    fs.mkdirSync(carpeta, { recursive: true });
  }
  aEscenario(p) { return { x: this.g.ox + p.x * this.g.k, y: this.g.oy + p.y * this.g.k }; }

  /** Guarda la pantalla tal como está y la pone en la línea de tiempo en `this.t`. */
  async foto(fundido = 0.12, { revisar = true } = {}) {
    const archivo = path.join(this.carpeta, `${String(++this.n).padStart(4, "0")}.png`);
    await this.page.screenshot({ path: archivo, type: "png", caret: "initial", animations: "disabled" });
    if (revisar && PROHIBIDO.length) {
      const texto = await this.page.evaluate(() => document.body.innerText + " " + [...document.querySelectorAll("input,textarea")].map((i) => i.value + " " + i.placeholder).join(" ") + " " + [...document.querySelectorAll("svg text")].map((t) => t.textContent).join(" "));
      for (const re of PROHIBIDO) if (re.test(texto)) throw new Error(`En pantalla aparece un texto prohibido (${re}) — captura ${archivo}`);
    }
    // Dos capturas en el mismo instante: vale la última.
    const ult = this.cuadros[this.cuadros.length - 1];
    if (ult && Math.abs(ult.t - this.t) < 1e-6) this.cuadros.pop();
    this.cuadros.push({ t: +this.t.toFixed(4), archivo: path.relative(DIR, archivo), fundido });
  }

  localizador(obj) {
    const p = this.page;
    let loc;
    if (typeof obj === "string") loc = p.locator(obj);
    else if (obj.rol) loc = p.getByRole(obj.rol, { name: obj.regex ? new RegExp(obj.regex) : obj.nombre, exact: obj.exacto !== false });
    else if (obj.texto) loc = p.getByText(obj.regex ? new RegExp(obj.texto) : obj.texto, { exact: obj.exacto !== false });
    else if (obj.placeholder) loc = p.getByPlaceholder(new RegExp(obj.placeholder));
    else if (obj.etiqueta) loc = p.getByLabel(obj.etiqueta);
    else if (obj.titulo) loc = p.getByTitle(new RegExp(obj.titulo));
    else if (obj.sel) loc = p.locator(obj.sel);
    else throw new Error("No sé ubicar: " + JSON.stringify(obj));
    if (obj.con_texto) loc = loc.filter({ hasText: obj.con_texto });
    return obj.n != null ? loc.nth(obj.n) : (obj.ultimo ? loc.last() : loc.first());
  }
  /** La caja de un objetivo, en px del lienzo. */
  async caja(obj) {
    if (obj && typeof obj === "object" && obj.x != null && !obj.sel && !obj.rol && !obj.texto) return { x: obj.x, y: obj.y, width: 0, height: 0 };
    const loc = this.localizador(obj);
    await loc.waitFor({ state: "visible", timeout: 20_000 });
    let b = await loc.boundingBox();
    const fuera = !b || b.y < 0 || b.y + b.height > this.g.alto || b.x < 0 || b.x + b.width > this.g.ancho;
    if (fuera && !(obj && obj.sin_traer)) { await loc.scrollIntoViewIfNeeded(); await esperar(300); b = await loc.boundingBox(); }
    if (!b) throw new Error("No se ve: " + JSON.stringify(obj));
    return b;
  }
  async punto(obj) {
    const b = await this.caja(obj);
    const fx = obj && obj.fx != null ? obj.fx : 0.5, fy = obj && obj.fy != null ? obj.fy : 0.5;
    return { x: b.x + b.width * fx + ((obj && obj.dx) || 0), y: b.y + b.height * fy + ((obj && obj.dy) || 0) };
  }

  /** El cursor va de donde está a `p` en `dur` segundos (o lo que pida la distancia). */
  async moverA(p, dur, curva = "suave") {
    const dist = Math.hypot(p.x - this.pos.x, p.y - this.pos.y) * this.g.k;
    const d = dur != null ? dur : clamp(0.32 + dist / 1900, 0.38, 0.95);
    if (dist > 0.5) {
      const a = this.aEscenario(this.pos), b = this.aEscenario(p);
      this.cursor.push({ t0: +this.t.toFixed(4), t1: +(this.t + d).toFixed(4), x0: a.x, y0: a.y, x1: b.x, y1: b.y, curva });
      this.t += d;
    }
    this.pos = { ...p };
    if (this.lienzo !== "celular") await this.page.mouse.move(p.x, p.y, { steps: 3 });
  }

  // ── Las primitivas ────────────────────────────────────────────────────────
  async pausa(s, o = {}) {
    if (!this.cuadros.length || s.foto) await this.foto(s.fundido ?? 0.2);
    this.anotar(o);
    this.t += typeof s === "number" ? s : (s.seg ?? 0);
  }
  async mover(o) {
    const p = await this.punto(o.mover);
    if (o.pasos) {
      // Con capturas en el camino: lo que sigue al mouse (el mueble a colocar) se ve moverse.
      const a = { ...this.pos }, dur = o.dur ?? 0.9;
      let previo = a;
      for (let i = 1; i <= o.pasos; i++) {
        const u = suave(i / o.pasos);
        const q = { x: a.x + (p.x - a.x) * u, y: a.y + (p.y - a.y) * u };
        await this.page.mouse.move(q.x, q.y);
        await esperar(o.espera_paso ?? 60);
        const e0 = this.aEscenario(previo), e1 = this.aEscenario(q);
        this.cursor.push({ t0: +this.t.toFixed(4), t1: +(this.t + dur / o.pasos).toFixed(4), x0: e0.x, y0: e0.y, x1: e1.x, y1: e1.y, curva: "lineal" });
        this.t += dur / o.pasos;
        await this.foto(0, { revisar: false });
        previo = q;
      }
      this.pos = { ...p };
      this.t += o.despues ?? 0;
      return;
    }
    await this.moverA(p, o.dur);
    await esperar(o.espera ?? 150);
    if (this.lienzo !== "celular") await this.foto(0.08, { revisar: false });   // el estado «con el mouse encima»
    this.anotar(o);
    this.t += o.despues ?? 0;
  }
  async clic(o) {
    const p = await this.punto(o.clic);
    await this.moverA(p, o.dur);
    if (this.lienzo !== "celular") { await esperar(140); await this.foto(0.08, { revisar: false }); }
    else if (!this.cuadros.length) await this.foto(0);
    this.t += 0.14;
    const e = this.aEscenario(p);
    this.clics.push({ t: +this.t.toFixed(4), x: e.x, y: e.y });
    if (this.lienzo === "celular") await this.page.touchscreen.tap(p.x, p.y); else await this.page.mouse.click(p.x, p.y);
    if (o.sin_resultado) {            // la toma termina en el clic: lo que pasa después se ve en la toma siguiente
      if (o.hasta) await this.localizador(o.hasta).waitFor({ state: "visible", timeout: 25_000 });
      await esperar(o.espera ?? 700);
      this.anotar(o); this.t += o.despues ?? 0.3;
      return;
    }
    if (o.hasta) await this.localizador(o.hasta).waitFor({ state: "visible", timeout: 25_000 });
    if (o.hasta_red) await this.page.waitForLoadState("networkidle").catch(() => {});
    await esperar(o.espera ?? 700);
    if (o.antes_de_la_foto) await fueraDeCamara(this, o.antes_de_la_foto);   // acomodar la pantalla antes de que se vea el resultado
    this.t += o.reaccion ?? 0.1;
    await this.foto(o.fundido ?? 0.16);
    this.anotar(o);
    this.t += o.despues ?? 0.45;
  }
  /** `momento`: una nota para el guion con tiempos. `marca`: un nombre al que se
   *  ancla una parte de la frase (los subtítulos) — ver `partes` en escenas.json. */
  anotar(o) {
    if (o.momento) this.momentos.push({ t: +this.t.toFixed(3), texto: o.momento });
    if (o.marca) this.marcas[o.marca] = +this.t.toFixed(3);
  }
  async escribir(o) {
    const cps = o.cps ?? 13;
    for (const ch of o.escribir) {
      await this.page.keyboard.type(ch);
      await esperar(o.espera_tecla ?? 70);
      this.t += (1 / cps) * (0.7 + 0.6 * this.rnd()) * (ch === " " ? 1.35 : 1);
      await this.foto(0, { revisar: false });
    }
    if (o.espera) { await esperar(o.espera); this.t += 0.12; await this.foto(0.12); }
    this.anotar(o);
    this.t += o.despues ?? 0.35;
  }
  async tecla(o) {
    await this.page.keyboard.press(o.tecla);
    await esperar(o.espera ?? 400);
    this.t += 0.1; await this.foto(o.fundido ?? 0.12); this.anotar(o); this.t += o.despues ?? 0.25;
  }
  async arrastrar(o) {
    const a = await this.punto(o.arrastrar.de);
    await this.moverA(a, o.dur_ir);
    await esperar(120); await this.foto(0.08, { revisar: false });
    const b = o.arrastrar.a ? await this.punto(o.arrastrar.a) : { x: a.x + (o.arrastrar.dx || 0), y: a.y + (o.arrastrar.dy || 0) };
    const pasos = o.pasos ?? Math.max(8, Math.round((o.dur ?? 1.2) * CFG.video.fps));
    const dur = o.dur ?? 1.2;
    this.t += 0.12;
    await this.page.mouse.down();
    let previo = a;
    for (let i = 1; i <= pasos; i++) {
      const u = (o.lineal ? i / pasos : suave(i / pasos));
      const p = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
      await this.page.mouse.move(p.x, p.y);
      await esperar(o.espera_paso ?? 60);
      const e0 = this.aEscenario(previo), e1 = this.aEscenario(p);
      this.cursor.push({ t0: +this.t.toFixed(4), t1: +(this.t + dur / pasos).toFixed(4), x0: e0.x, y0: e0.y, x1: e1.x, y1: e1.y, curva: "lineal" });
      this.t += dur / pasos;
      await this.foto(0, { revisar: false });
      previo = p;
    }
    this.pos = { ...b };
    this.t += o.antes_de_soltar ?? 0;
    await this.page.mouse.up();
    await esperar(o.espera ?? 500);
    this.t += 0.1; await this.foto(0.12);
    this.anotar(o);
    this.t += o.despues ?? 0.4;
  }
  async rueda(o) {
    const p = await this.punto(o.rueda.en);
    await this.moverA(p, o.dur_ir);
    const veces = o.rueda.veces ?? 12, dur = o.dur ?? 1.0;
    for (let i = 0; i < veces; i++) {
      await this.page.mouse.wheel(0, o.rueda.dy);
      await esperar(o.espera_paso ?? 220);
      this.t += dur / veces;
      await this.foto(0, { revisar: false });
    }
    await esperar(o.espera ?? 400);
    this.t += 0.08; await this.foto(0.1);
    this.t += o.despues ?? 0.3;
  }
  /** Desplaza la página (o un contenedor) con suavidad. En el celular el dedo acompaña. */
  async desplazar(o) {
    const d = o.desplazar;
    const dur = o.dur ?? 0.9, pasos = o.pasos ?? Math.round(dur * CFG.video.fps);
    const leer = () => this.page.evaluate((sel) => { const el = sel ? document.querySelector(sel) : document.scrollingElement; return el.scrollTop; }, d.contenedor || null);
    const poner = (y) => this.page.evaluate(([sel, y]) => { const el = sel ? document.querySelector(sel) : document.scrollingElement; el.scrollTop = y; }, [d.contenedor || null, y]);
    const y0 = await leer();
    let y1;
    if (d.hasta != null) y1 = d.hasta;
    else if (d.por != null) y1 = y0 + d.por;
    else {
      const b = await this.localizador(d.a).boundingBox();
      y1 = y0 + b.y - (d.margen_arriba ?? 90);
      if (d.al_pie) y1 = y0 + b.y + b.height - this.g.alto + (d.margen_abajo ?? 24);
    }
    const tope = await this.page.evaluate((sel) => { const el = sel ? document.querySelector(sel) : document.scrollingElement; return el.scrollHeight - el.clientHeight; }, d.contenedor || null);
    y1 = clamp(y1, 0, tope);
    if (Math.abs(y1 - y0) < 2) { this.anotar(o); return; }
    if (!this.cuadros.length) await this.foto(0);
    if (this.lienzo === "celular") {
      // El dedo: baja al punto de apoyo y arrastra hacia arriba (o abajo).
      const sube = y1 > y0, x = this.g.ancho * 0.56;
      const ya = this.g.alto * (sube ? 0.68 : 0.36), yb = this.g.alto * (sube ? 0.36 : 0.68);
      await this.moverA({ x, y: ya }, 0.35);
      const e0 = this.aEscenario({ x, y: ya }), e1 = this.aEscenario({ x, y: yb });
      this.cursor.push({ t0: +this.t.toFixed(4), t1: +(this.t + dur).toFixed(4), x0: e0.x, y0: e0.y, x1: e1.x, y1: e1.y, curva: "suave", apretado: true });
      this.pos = { x, y: yb };
    }
    for (let i = 1; i <= pasos; i++) {
      await poner(y0 + (y1 - y0) * suave(i / pasos));
      await esperar(o.espera_paso ?? 45);
      this.t += dur / pasos;
      await this.foto(0, { revisar: false });
    }
    await esperar(200);
    this.t += 0.05; await this.foto(0.08);
    this.anotar(o);
    this.t += o.despues ?? 0.3;
  }
  async archivo(o) {
    if (o.archivo.toque) {   // el toque sobre «Tomar foto» (no se abre el selector de archivos del sistema)
      const p = await this.punto(o.archivo.toque);
      await this.moverA(p, o.dur);
      if (!this.cuadros.length) await this.foto(0);
      this.t += 0.14;
      const e = this.aEscenario(p);
      this.clics.push({ t: +this.t.toFixed(4), x: e.x, y: e.y });
    }
    await this.page.locator(o.archivo.sel || 'input[type="file"]').first().setInputFiles(o.archivo.ruta);
    await esperar(o.espera ?? 1000);
    this.t += o.reaccion ?? 0.25; await this.foto(o.fundido ?? 0.2);
    this.anotar(o);
    this.t += o.despues ?? 0.5;
  }
  /**
   * Adónde mira la cámara. `junto: true` = no gasta tiempo: se mueve mientras pasa lo que sigue.
   *   "todo"                          la pantalla entera
   *   { rect: [x, y, ancho, alto] }   una zona, en px de la ventana capturada
   *   { rect_escenario: [...] }       una zona, en px del escenario de 1920×1080 (para el celular)
   *   { sel: … | [ … ] }              lo que ocupan uno o varios elementos (+ `margen`, 60 por defecto)
   * y además: `zoom` (acercamiento fijo, centrado en la zona), `zoom_max` (tope, 2 por defecto),
   * `dx`/`dy` (corrimiento, en px del escenario) y `borde_inferior` / `borde_superior` (el cuadro
   * termina/empieza a tantos px de la ventana del borde de la zona: para dejar algo fuera de cuadro).
   */
  async camaraA(o) {
    const c = o.camara, k = this.g.k;
    let z;                                                   // la zona, en px del escenario
    if (c === "todo") z = { x: 0, y: 0, w: W, h: H };
    else if (c.rect_escenario) z = { x: c.rect_escenario[0], y: c.rect_escenario[1], w: c.rect_escenario[2], h: c.rect_escenario[3] };
    else if (c.rect) { const a = this.aEscenario({ x: c.rect[0], y: c.rect[1] }); z = { x: a.x, y: a.y, w: c.rect[2] * k, h: c.rect[3] * k }; }
    else {
      const cajas = [];
      for (const s of (Array.isArray(c.sel) ? c.sel : [c.sel])) cajas.push(await this.caja(typeof s === "string" ? { sel: s, sin_traer: true } : { ...s, sin_traer: true }));
      const x0 = Math.min(...cajas.map((b) => b.x)), y0 = Math.min(...cajas.map((b) => b.y));
      const x1 = Math.max(...cajas.map((b) => b.x + b.width)), y1 = Math.max(...cajas.map((b) => b.y + b.height));
      const a = this.aEscenario({ x: x0, y: y0 }), b = this.aEscenario({ x: x1, y: y1 });
      z = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    }
    // El cuadro: a 16:9, con tope de acercamiento, y sin salirse del escenario.
    let w;
    if (c === "todo") w = W;
    else if (c.zoom) w = W / c.zoom;
    else { const m = c.margen ?? (c.sel ? 60 : 0); w = Math.max(z.w + 2 * m, (z.h + 2 * m) * (W / H)); }   // un `rect` va tal cual; a un elemento se le da aire
    w = clamp(w, W / Math.max(c.zoom_max ?? 2, c.zoom ?? 0), W);
    const h = w * (H / W);
    let x = z.x + z.w / 2 - w / 2 + ((c && c.dx) || 0), y = z.y + z.h / 2 - h / 2 + ((c && c.dy) || 0);
    if (c.borde_inferior != null) y = z.y + z.h + c.borde_inferior * k - h;
    if (c.borde_superior != null) y = z.y - c.borde_superior * k;
    x = clamp(x, 0, W - w); y = clamp(y, 0, H - h);
    const dur = o.dur ?? 0.8;
    const destino = { x: +x.toFixed(2), y: +y.toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2) };
    if (!this.cuadros.length && !this.camara.length && (o.de_entrada || dur === 0)) { this.camInicial = destino; this.cam = destino; return; }
    this.camara.push({ t0: +this.t.toFixed(4), t1: +(this.t + dur).toFixed(4), ...destino });
    this.cam = destino;
    if (!o.junto) this.t += dur;
  }
}

// ── Lo que se prepara fuera de cámara ────────────────────────────────────────
const preparar = {
  /** El enlace de montaje (el del correo) del contrato vivo de un espacio. Antes le
   *  adjunta la planometría por la API, como hace quien administra desde la ficha. */
  async enlaceDeMontaje(o, ctx) {
    const sede = CFG.datos.sede;
    const comercial = await api(ctx.sesion.token, "GET", "/api/spaces/comercial");
    const fila = comercial[`${sede}-${o.espacio}`];
    if (!fila || !fila.leaseId) throw new Error(`No hay contrato vivo en ${o.espacio}`);
    if (o.planometria) {
      const f = new FormData();
      f.append("subido_por", o.subido_por || "Administración");
      f.append("file", new Blob([fs.readFileSync(o.planometria)], { type: "image/jpeg" }), "planometria.jpg");
      const r = await fetch(`${BASE}/api/leases/${fila.leaseId}/planometria`, { method: "POST", headers: { authorization: "Bearer " + ctx.sesion.token }, body: f });
      if (!r.ok) throw new Error("planometría: " + r.status + " " + (await r.text()).slice(0, 200));
    }
    vars[o.guardar_en || "enlace_montaje"] = enlaceDeMontaje(`${sede}-${o.espacio}`, fila.leaseId, ctx.sesion.cliente);
  },
  /** El enlace sin contraseña de la guía de montaje de la versión vigente de una cara
   *  («Copiar el enlace» de la guía: `POST /api/planogramas/guia/enlace`). */
  async enlaceDeLaGuia(o, ctx) {
    const q = new URLSearchParams({ sede: CFG.datos.sede, fixture_id: o.mueble, cara: o.cara || "A" });
    const cara = await api(ctx.sesion.token, "GET", `/api/planogramas/cara?${q}`);
    const vigente = cara.planograma && cara.planograma.vigente;
    if (!vigente) throw new Error(`La cara ${o.cara || "A"} de ${o.mueble} no tiene versión publicada`);
    const { url } = await api(ctx.sesion.token, "POST", "/api/planogramas/guia/enlace", { version_id: vigente.id });
    vars[o.guardar_en || "enlace_guia"] = url.replace(/^https?:\/\/[^/]+/, "");
  },
};

/** Los dibujos de ejemplo que se suben a la app (recursos/punta.html → JPG). */
async function dibujos(nav) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const [nombre, d] of Object.entries(CFG.datos.dibujos || {})) {
    if (nombre.startsWith("_")) continue;
    const q = new URLSearchParams(d.parametros || {});
    await page.goto(pathToFileURL(path.join(__dirname, "recursos", d.pagina)).href + "?" + q);
    await esperar(200);
    const archivo = path.join(TMP, `${nombre}.jpg`);
    await page.screenshot({ path: archivo, type: "jpeg", quality: 88 });
    vars[nombre] = archivo;
  }
  await ctx.close();
}

/** Algo que se hace sin que se vea (acomodar la pantalla, dejar datos listos). */
async function fueraDeCamara(toma, lista) {
  for (const f of (Array.isArray(lista) ? lista : [lista])) {
    if (f.clic) await toma.localizador(f.clic).click();
    if (f.rellenar) await toma.localizador(f.rellenar.en).fill(String(f.rellenar.texto));
    if (f.tecla) await toma.page.keyboard.press(f.tecla);
    if (f.mouse) await toma.page.mouse.move(f.mouse[0], f.mouse[1]);
    if (f.desplazar != null) await toma.page.evaluate(([sel, y]) => { const el = sel ? document.querySelector(sel) : document.scrollingElement; el.scrollTop = y; }, [f.contenedor || null, f.desplazar]);
    if (f.hasta) await toma.localizador(f.hasta).waitFor({ state: "visible", timeout: 25_000 });
    if (f.hasta_que_no) await toma.localizador(f.hasta_que_no).waitFor({ state: "hidden", timeout: 25_000 });
    await esperar(f.espera ?? 350);
  }
}

async function correrPasos(toma, pasos, ctx) {
  for (const crudo of pasos) {
    if (crudo._nota && Object.keys(crudo).length === 1) continue;
    const o = conVars(crudo);
    if (o.ir != null) {
      await toma.page.goto(o.ir);
      await toma.page.waitForLoadState("networkidle").catch(() => {});
      await esperar(o.espera ?? 1500);
      if (o.hasta) await toma.localizador(o.hasta).waitFor({ state: "visible", timeout: 30_000 });
    } else if (o.preparar) await preparar[o.preparar](o, ctx);
    else if (o.fuera_de_camara) { await fueraDeCamara(toma, o.fuera_de_camara); await esperar(o.espera ?? 300); }
    else if (o.pausa != null) await toma.pausa(o.pausa, o);
    else if (o.mover) await toma.mover(o);
    else if (o.clic) await toma.clic(o);
    else if (o.escribir != null) await toma.escribir(o);
    else if (o.tecla) await toma.tecla(o);
    else if (o.arrastrar) await toma.arrastrar(o);
    else if (o.rueda) await toma.rueda(o);
    else if (o.desplazar) await toma.desplazar(o);
    else if (o.archivo) await toma.archivo(o);
    else if (o.camara) await toma.camaraA(o);
    else if (o.rotulo != null) toma.rotulos.push({ t: +toma.t.toFixed(4), ver: !!o.rotulo });   // esconder (false) o volver a mostrar (true) el rótulo del paso
    else if (o.momento || o.marca) toma.anotar(o);
    else throw new Error("Paso desconocido: " + JSON.stringify(o));
  }
}

const palabras = (frase) => frase.trim().split(/\s+/).length;

(async () => {
  const t0 = Date.now();
  fs.mkdirSync(CUADROS, { recursive: true });
  const sesion = sesionFundada();
  const previa = fs.existsSync(LINEA) ? JSON.parse(fs.readFileSync(LINEA, "utf8")) : { escenas: [] };
  const nav = await lanzar(["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]);
  await dibujos(nav);
  const ventanas = {};
  async function ventana(lienzo) {
    const c = CFG.captura[lienzo];
    if (lienzo === "celular") {
      // Cada toma de celular es un teléfono «nuevo»: quien abre el enlace no tiene sesión.
      if (ventanas.celular) await ventanas.celular.contexto.close();
      ventanas.celular = await abrir(nav, null, { celular: { ancho: c.ancho, alto: c.alto }, escala: ESCALA || c.escala });
    } else if (!ventanas[lienzo]) {
      ventanas[lienzo] = await abrir(nav, sesion, { ancho: c.ancho, alto: c.alto, escala: ESCALA || c.escala, sede: CFG.datos.sede });
    }
    const v = ventanas[lienzo];
    if (!v.conAvisos) { v.conAvisos = true; v.page.on("pageerror", (e) => console.log("   ⚠ error de pantalla:", e.message.slice(0, 160))); }
    return v;
  }
  const ctx = { sesion };

  const salida = [];
  // Se guarda al terminar cada escena: si una falla, lo ya grabado sirve para `--solo`.
  const guardar = () => {
    const hechas = new Set(salida.map((e) => e.id));
    const resto = previa.escenas.filter((e) => !hechas.has(e.id) && CFG.escenas.some((c) => c.id === e.id));
    const todas = CFG.escenas.map((c) => salida.find((e) => e.id === c.id) || resto.find((e) => e.id === c.id)).filter(Boolean);
    fs.writeFileSync(LINEA, JSON.stringify({ grabado: new Date().toISOString(), escala: ESCALA || null, escenas: todas }, null, 1));
  };
  for (const esc of CFG.escenas) {
    const vozRef = +(esc.voz_ref ?? palabras(esc.frase) / CFG.video.palabras_por_segundo).toFixed(2);
    const vieja = previa.escenas.find((e) => e.id === esc.id);
    const pedida = (nombre) => !SOLO || SOLO.includes(esc.id) || SOLO.includes(nombre);
    if (SOLO && !esc.tomas.some((_, i) => pedida(`${esc.id}-${i + 1}`))) {
      if (vieja) salida.push({ ...vieja, titulo: esc.titulo ?? null, frase: esc.frase, partes: esc.partes || null, voz_ref: vozRef });
      continue;
    }
    console.log(`▶ ${esc.id}`);
    const tomas = [];
    for (let i = 0; i < esc.tomas.length; i++) {
      const def = esc.tomas[i];
      const nombre = `${esc.id}-${i + 1}`;
      if (!pedida(nombre)) {            // `--solo escena-2`: las otras tomas de la escena quedan como estaban
        const tv = vieja && vieja.tomas.find((t) => t.nombre === nombre);
        if (!tv) throw new Error(`No hay una grabación anterior de ${nombre}`);
        tomas.push({ ...tv, duracion: tv.duracion_propia ?? tv.duracion });
        continue;
      }
      const lienzo = def.lienzo || "escritorio";
      const real = lienzo === "tarjeta" ? "escritorio" : lienzo;
      const v = await ventana(real);
      const toma = new Toma(v.page, real, path.join(CUADROS, nombre), def);
      if (real === "escritorio") await v.page.mouse.move(toma.pos.x, toma.pos.y);
      await correrPasos(toma, def.pasos || [], ctx);
      let dur = toma.t + (def.cola ?? 0);
      if (lienzo === "tarjeta") dur = def.duracion;
      tomas.push({
        nombre, lienzo, duracion: +dur.toFixed(4), duracion_propia: +dur.toFixed(4), tarjeta: def.tarjeta || null,
        cam_inicial: toma.camInicial, cursor_inicial: toma.aEscenario(def.cursor_inicial ? { x: def.cursor_inicial[0], y: def.cursor_inicial[1] } : (lienzo === "celular" ? { x: toma.g.ancho / 2, y: toma.g.alto * 0.62 } : { x: toma.g.ancho * 0.52, y: toma.g.alto * 0.56 })),
        cuadros: toma.cuadros, cursor: toma.cursor, clics: toma.clics, camara: toma.camara, momentos: toma.momentos, marcas: toma.marcas, rotulos: toma.rotulos,
      });
      console.log(`   toma ${nombre}: ${dur.toFixed(2)} s · ${toma.cuadros.length} capturas`);
    }
    // La escena dura, como mínimo, lo que pide su frase (+15 %): lo que falte se queda quieto al final.
    const total = tomas.reduce((s, t) => s + t.duracion, 0);
    const minimo = Math.max(esc.duracion_min || 0, vozRef * CFG.video.holgura_de_la_frase);
    if (total < minimo) { tomas[tomas.length - 1].duracion = +(tomas[tomas.length - 1].duracion + (minimo - total)).toFixed(4); console.log(`   + ${(minimo - total).toFixed(2)} s quietos para llegar al mínimo de la frase`); }
    salida.push({ id: esc.id, titulo: esc.titulo ?? null, frase: esc.frase, partes: esc.partes || null, voz_ref: vozRef, tomas });
    console.log(`   escena ${esc.id}: ${Math.max(total, minimo).toFixed(2)} s (frase ≈ ${vozRef} s)`);
    guardar();
  }
  guardar();
  await nav.close();
  const total = salida.reduce((s, e) => s + e.tomas.reduce((x, t) => x + t.duracion, 0), 0);
  console.log(`✔ línea de tiempo: ${LINEA} · ${total.toFixed(1)} s · grabado en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})().catch((e) => { console.error("✖", e); process.exit(1); });
