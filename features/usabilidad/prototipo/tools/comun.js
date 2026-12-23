// Lo común de las revisiones: abrir el prototipo, medir la pantalla y correr axe.
// (Reescrito el 23 dic 2026, después de perder el disco: hace lo esencial del medidor de antes.)
// Necesita playwright (NODE_PATH) y axe-core (AXE=ruta a axe.min.js).
const { chromium } = require('playwright');
const path = require('path');
const DIR = path.resolve(__dirname, '..');
const ARCHIVO = process.env.ARCHIVO || 'recabra-prototipo.html';
const URL = 'file://' + path.resolve(DIR, ARCHIVO);
const AXE = process.env.AXE || '/tmp/claude-0/s/901254419893/scratchpad/node_modules/axe-core/axe.min.js';

async function abrir() {
  try { return await chromium.launch(); } catch (e) { return chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); }
}
async function pagina(b, w = 1440, h = 900, movil = false) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: movil, hasTouch: movil, locale: 'es-CO' });
  await ctx.route(/^https?:\/\//, r => r.abort());
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') pg.errores.push('consola: ' + m.text()); });
  return pg;
}
async function ir(pg, hash) { await pg.goto('about:blank'); await pg.goto(URL + hash); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(450); }
async function axe(pg) {
  await pg.addScriptTag({ path: AXE });
  const r = await pg.evaluate(async () => (await axe.run({ exclude: [['#proto']] }, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })).violations.filter(v => ['serious', 'critical'].includes(v.impact) && !v.tags.includes('experimental')).map(v => v.id + ' (' + v.nodes.length + ')'));
  return r;
}
// Letra, botones, contraste, ámbar y desborde
async function medir(pg) {
  return pg.evaluate(() => {
    const fuera = el => el.closest('#proto') || el.closest('details:not([open]) > :not(summary)');
    const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0; };
    const parse = c => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
    const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
    const fondo = el => { const capas = []; let e = el, img = false; while (e && e.nodeType === 1) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') img = true; const c = parse(cs.backgroundColor); if (c && c.a > 0) { capas.push(c); if (c.a >= 1) break; } e = e.parentElement; } let bg = { r: 255, g: 255, b: 255, a: 1 }; for (let i = capas.length - 1; i >= 0; i--) bg = blend(capas[i], bg); return { bg, img }; };
    const hsl = ({ r, g, b }) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return { h: 0, s: 0, l }; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s, l }; };
    const ambar = c => { if (!c || c.a === 0) return false; const x = hsl(c); return x.h >= 32 && x.h <= 58 && x.s > 0.35 && x.l > 0.2 && x.l < 0.92; };
    const tam = new Set(), fallan = [], ambares = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), vistos = new Set();
    while (w.nextNode()) { const n = w.currentNode; if (!n.textContent.trim()) continue; const el = n.parentElement; if (!el || vistos.has(el) || fuera(el) || !vis(el) || el.closest('svg')) continue; vistos.add(el);
      const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize); tam.add(fs);
      const fg = parse(cs.color), { bg, img } = fondo(el);
      if (fg && !img) { const c = blend(fg, bg), r = ratio(c, bg), grande = fs >= 24 || (fs >= 18.66 && +cs.fontWeight >= 700); if (r < (grande ? 3 : 4.5)) fallan.push(n.textContent.trim().slice(0, 30) + ' ' + r.toFixed(2)); } }
    document.querySelectorAll('body *').forEach(el => { if (fuera(el) || !vis(el) || el.closest('[class^="logo"], [class*=" logo"]') || /(^| )logo/.test(el.className.baseVal ?? el.className)) return; const cs = getComputedStyle(el); // el logo es la marca del dueño
      for (const k of ['color', 'backgroundColor', 'borderTopColor', 'fill', 'stroke']) { if (k === 'borderTopColor' && parseFloat(cs.borderTopWidth) === 0) continue; if (ambar(parse(cs[k]))) { ambares.push((el.tagName + '.' + String(el.className.baseVal ?? el.className).split(' ')[0]) + ' ' + k); break; } } });
    const botones = new Set();
    document.querySelectorAll('.btn').forEach(e => { if (fuera(e) || !vis(e)) return; botones.add(Math.round(e.getBoundingClientRect().height)); });
    return { tamanos: [...tam].sort((a, b) => a - b), botones: [...botones].sort((a, b) => a - b), contraste: fallan, ambar: [...new Set(ambares)], desborde: document.documentElement.scrollWidth - innerWidth };
  });
}
module.exports = { abrir, pagina, ir, axe, medir, DIR, URL };
