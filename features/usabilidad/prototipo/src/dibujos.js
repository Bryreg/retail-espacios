/* =====================================================================
   5. DIBUJOS: plano isométrico (Vender), plano de arriba (Diseñar y
   quien monta), estante, cara de planograma, mueble en 3D, visor.
   Los colores salen de clases de app.css: aquí no hay ningún hex.
   ===================================================================== */
const ic = (n, t = 16, extra = '') => `<svg class="ic" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONOS[n]}</svg>`;
/* La forma de cada estado, igual en el plano, la leyenda y las insignias */
function formaEstado(e, x = 0, y = 0, r = 5) {
  if (e === 'libre') return `<circle class="ic-libre" cx="${x}" cy="${y}" r="${r}"/>`;
  if (e === 'unaparte') return `<path class="ic-una" d="M${x} ${y - r}L${x + r} ${y + r * 0.8}L${x - r} ${y + r * 0.8}Z"/>`;
  if (e === 'vendido') return `<rect class="ic-vendido" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1"/>`;
  if (e === 'apartado') return `<circle class="ic-apartado" cx="${x}" cy="${y}" r="${r - 0.8}"/>`;
  if (e === 'enparte') return `<circle class="ic-parte-b" cx="${x}" cy="${y}" r="${r - 0.6}"/><path class="ic-parte-a" d="M${x} ${y - r + 0.6}A${r - 0.6} ${r - 0.6} 0 0 0 ${x} ${y + r - 0.6}Z"/>`;
  if (e === 'elegido') return `<circle class="marca-ok" cx="${x}" cy="${y}" r="${r}"/>`;
  if (e === 'sinplan') return `<rect class="ic-sinplan" x="${x - r + 0.8}" y="${y - r + 0.8}" width="${2 * r - 1.6}" height="${2 * r - 1.6}" rx="1"/>`;
  if (e === 'conplan') return `<rect class="ic-conplan" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1"/><path class="ic-conplan-l" d="M${x - r + 2} ${y - 1.5}H${x + r - 2}M${x - r + 2} ${y + 1.5}H${x + r - 2}"/>`;
  return '';
}
const insignia = (e, txt) => `<span class="ins ins-${e === 'enparte' ? 'parte' : e}" title="${esc(DEF_EST[e] || '')}"><svg viewBox="0 0 12 12" aria-hidden="true">${formaEstado(e, 6, 6, 5)}</svg>${txt || NOMBRE_EST[e]}</span>`;
const DEFS = `<defs>
 <pattern id="tramaVendido" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="trama-vendido-fondo" width="6" height="6"/><rect class="trama-vendido-raya" width="1.5" height="6"/></pattern>
 <pattern id="tramaUnaParte" width="7" height="7" patternUnits="userSpaceOnUse"><rect class="trama-una-fondo" width="7" height="7"/><circle class="trama-una-punto" cx="3.5" cy="3.5" r="1.6"/></pattern>
 <marker id="flecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="orto-flecha" d="M0 0L10 5L0 10z"/></marker></defs>`;

/* Medir texto con la letra real, para que los rótulos no se pisen */
const _ctx = document.createElement('canvas').getContext('2d');
function anchoTxt(t, peso = 600, tam = 12) { _ctx.font = `${peso} ${tam}px "IBM Plex Sans", system-ui, sans-serif`; return _ctx.measureText(t).width; }
const cruza = (a, b, m = 4) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
function piezasDe(m) {
  if (m.lados && !m.horiz) return [[m.id + '-A', m.x, m.y, m.w / 2, m.h], [m.id + '-B', m.x + m.w / 2, m.y, m.w / 2, m.h]];
  if (m.lados && m.horiz) return [[m.id + '-B', m.x, m.y, m.w, m.h / 2], [m.id + '-A', m.x, m.y + m.h / 2, m.w, m.h / 2]];
  return [[m.id, m.x, m.y, m.w, m.h]];
}
/* Ubica rótulos sin que se pisen: prueba lugares alrededor de cada ancla */
function ubicarRotulos(items, lim, obst) {
  const puestos = [];
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  items.forEach(it => {
    let mejor = null, mejorP = Infinity;
    (it.cands || []).forEach(([cx, cy], i) => { if (mejor && mejorP < 1) return;
      const b = { x: cx - it.w / 2, y: cy - it.h / 2, w: it.w, h: it.h };
      if (b.x < lim.x || b.y < lim.y || b.x + b.w > lim.x + lim.w || b.y + b.h > lim.y + lim.h) return;
      if (puestos.some(p => cruza(p, b))) return;
      const tapa = obst.filter(o => o.k !== it.k).reduce((a, o) => a + area(o, b), 0), pena = i * 6 + tapa * 0.02;
      if (pena < mejorP) { mejorP = pena; mejor = b; } });
    if (mejor) { it.b = mejor; puestos.push(mejor); return; }
    for (const r of [0, 30, 52, 76, 104, 136, 170]) for (const [dx, dy] of (r ? dirs : [[0, 0]])) {
      const cx = it.ax + dx * (r + (dx ? it.w / 2 : 0)), cy = it.ay + dy * (r + (dy ? it.h / 2 : 0));
      const b = { x: cx - it.w / 2, y: cy - it.h / 2, w: it.w, h: it.h };
      if (b.x < lim.x || b.y < lim.y || b.x + b.w > lim.x + lim.w || b.y + b.h > lim.y + lim.h) continue;
      if (puestos.some(p => cruza(p, b))) continue;
      const tapa = obst.filter(o => o.k !== it.k).reduce((a, o) => a + area(o, b), 0);
      const pena = r * 1.2 + tapa * 0.06;
      if (pena < mejorP) { mejorP = pena; mejor = b; }
    }
    if (!mejor) { const b = { x: it.ax - it.w / 2, y: it.ay - it.h / 2, w: it.w, h: it.h }; mejor = b; }
    it.b = mejor; puestos.push(mejor);
  });
  return items;
}

/* ── El plano isométrico ────────────────────────────────────────────────
   o: ancho, est(k), sel(k), marcas{k:n}, apagar(k), realce(k), rot2(k),
      accion: 'pick' | 'ir', href(k), etiqueta(k)  */
function planoIso(o) {
  const W = SD.W, H = SD.H, C = 0.866, pad = o.mini ? 6 : 16, labelArriba = o.mini ? 6 : 48;
  const s = Math.max(o.mini ? 4 : 24, Math.min(54, (o.ancho - pad * 2) / ((W + H) * C)));
  const ZISO = 0.55, zMax = 2.0 * ZISO, top = zMax * s + labelArriba;
  const P = (x, y, z) => [(y - (W - x)) * C * s + W * C * s + pad, (y + (W - x)) * 0.5 * s - z * s + top];
  const pts = L => L.map(p => P(...p).map(v => v.toFixed(1)).join(',')).join(' ');
  const vw = Math.round((W + H) * C * s + pad * 2), vh = Math.round((W + H) * 0.5 * s + top + pad + 8);
  let g = `<svg width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}" role="group" aria-label="Plano de ${esc(SD.n)}: los muebles que se venden">${DEFS}`;
  g += `<polygon class="iso-piso" points="${pts([[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0]])}"/>`;
  const [ex, ey] = P(0.95, H, 0), [cx, cy] = P(9, H, 0);
  if (!o.sinRotulos) g += `<text class="iso-txt-piso" x="${ex}" y="${ey + 20}" text-anchor="middle">Entrada</text><text class="iso-txt-piso" x="${cx + 12}" y="${cy + 20}" text-anchor="start">Cajas</text>`;
  const muebles = SD.muebles.filter(m => o.uso === 'planograma' ? (m.uso === 'planograma' || m.plan2) : m.uso === 'venta').sort((a, b) => ((a.y + a.h / 2) + (W - a.x - a.w / 2)) - ((b.y + b.h / 2) + (W - b.x - b.w / 2)));
  const cuerpos = {}, anclas = [], obst = [];
  muebles.forEach(m => piezasDe(m).forEach(([k, px, py, pw, ph]) => {
    const e = o.est(k), ap = o.apagar && o.apagar(k), cls = `pz pz-${e === 'enparte' ? 'parte' : e}${ap ? ' pz-apagado' : ''}${o.realce && o.realce(k) ? ' pz-realce' : ''}`;
    const z = m.z * ZISO; let b = '';
    if (Math.abs(px - m.x) < 1e-6) b += `<polygon class="lado" points="${pts([[px, py, 0], [px, py + ph, 0], [px, py + ph, z], [px, py, z]])}"/>`;
    if (Math.abs(py + ph - (m.y + m.h)) < 1e-6) b += `<polygon class="lado" points="${pts([[px, py + ph, 0], [px + pw, py + ph, 0], [px + pw, py + ph, z], [px, py + ph, z]])}"/>`;
    b += `<polygon class="tapa" points="${pts([[px, py, z], [px + pw, py, z], [px + pw, py + ph, z], [px, py + ph, z]])}"/>`;
    if (e === 'enparte') { const st = estado(k); const t = 1 - st.libre / 100, larga = ph >= pw;
      const q = larga ? [[px, py, z], [px + pw, py, z], [px + pw, py + ph * t, z], [px, py + ph * t, z]] : [[px, py, z], [px + pw * t, py, z], [px + pw * t, py + ph, z], [px, py + ph, z]];
      b += `<polygon class="relleno" points="${pts(q)}"/>`; }
    const [ax, ay] = P(px + pw / 2, py + ph / 2, z);
    const corners = [[px, py, z], [px + pw, py, z], [px + pw, py + ph, z], [px, py + ph, z], [px, py + ph, 0], [px + pw, py + ph, 0], [px, py, 0]].map(q => P(...q));
    const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
    obst.push({ k, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
    cuerpos[k] = { cls, b, ax, ay, e, ap };
    if (!ap && !o.sinRotulos) {
      const t1 = E(k).corto, t2 = o.rot2 ? o.rot2(k) : estadoCorto(k), nro = o.marcas && o.marcas[k];
      const w = Math.ceil(Math.max(anchoTxt(t1, 600), anchoTxt(t2, 500) + 16)) + 12 + (nro ? 26 : 0);
      const nx = m.lados && !m.horiz ? (k.endsWith('-A') ? -1 : 1) : 0, ny = m.lados && !m.horiz ? 0 : m.lados && m.horiz ? (k.endsWith('-A') ? 1 : -1) : (m.tipo === 'punta' ? (m.y < H / 2 ? -1 : 1) : 0);
      const nx2 = m.tipo === 'nevera' && !m.lados ? -1 : nx;
      const cands = [];
      for (const d of [0.6, 0.95, 1.3, 1.7]) for (const tt of (ph > pw * 2 ? (k.endsWith('-A') ? [0.22, 0.4, 0.08, 0.58] : k.endsWith('-B') ? [0.78, 0.6, 0.92, 0.42] : [0.5, 0.3, 0.7]) : [0.5])) {
        const wx = px + pw / 2 + nx2 * (pw / 2 + d), wy = (ph > pw * 2 ? py + ph * tt : py + ph / 2) + ny * (ph / 2 + d);
        const [sx, sy] = P(wx, wy, z); cands.push([sx, sy]); }
      anclas.push({ k, ax, ay, w, h: 36, t1, t2, nro, e: e, cands });
    }
  }));
  const prio = k => (o.sel && o.sel(k) ? 0 : o.marcas && o.marcas[k] ? 1 : 2);
  anclas.sort((a, b) => prio(a.k) - prio(b.k) || a.ay - b.ay);
  ubicarRotulos(anclas, { x: 2, y: 2, w: vw - 4, h: vh - 4 }, obst);
  const rot = {}; anclas.forEach(a => rot[a.k] = a);
  // Primero los cuerpos (en orden de profundidad), después los rótulos encima
  let capaRot = '';
  Object.entries(cuerpos).forEach(([k, c]) => {
    const r = rot[k], sel = o.sel && o.sel(k), est = o.est(k);
    const lbl = `${E(k).n}, ${o.nomEst ? o.nomEst(k) : NOMBRE_EST[est === 'elegido' ? estado(k).e : est] || ''}${r ? '. ' + r.t2 : ''}${sel ? '. Elegido' : ''}`;
    const attrs = o.accion ? `role="button" tabindex="0" aria-label="${esc(lbl)}" data-${o.accion}="${k}"` : `aria-hidden="true"`;
    let lab = '';
    if (r) {
      const { x, y, w, h } = r.b; const dentro = r.ax >= x && r.ax <= x + w && r.ay >= y && r.ay <= y + h;
      if (!dentro) { const qx = Math.max(x, Math.min(r.ax, x + w)), qy = Math.max(y, Math.min(r.ay, y + h)); lab += `<line class="guia-linea" x1="${r.ax.toFixed(1)}" y1="${r.ay.toFixed(1)}" x2="${qx.toFixed(1)}" y2="${qy.toFixed(1)}"/>`; }
      lab += `<rect class="rot-caja" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w}" height="${h}" rx="6"/>`;
      let tx = x + 6;
      if (r.nro) { lab += `<circle class="rot-nro" cx="${tx + 10}" cy="${y + h / 2}" r="10"/><text class="rot-nro-t" x="${tx + 10}" y="${y + h / 2 + 4}" text-anchor="middle">${r.nro}</text>`; tx += 26; }
      const e2 = est === 'elegido' ? 'elegido' : est;
      lab += `<text class="rot-t1" x="${tx}" y="${y + 15}">${esc(r.t1)}</text>`;
      lab += `<g transform="translate(${tx + 5} ${y + 26})">${formaEstado(e2 === 'elegido' ? 'elegido' : e2, 0, 0, 5)}${e2 === 'elegido' ? '<path class="marca-ok-t" d="M-2.5 0 L-0.5 2 L3 -2"/>' : ''}</g>`;
      lab += `<text class="rot-t2 rot-${e2 === 'enparte' ? 'parte' : e2}" x="${tx + 16}" y="${y + 30}">${esc(r.t2)}</text>`;
    }
    if (sel) lab += `<g transform="translate(${c.ax} ${c.ay})"><circle class="marca-ok" r="11"/><path class="marca-ok-t" d="M-5 0 L-1.5 3.5 L5 -3.5"/></g>`;
    capaRot += `<g class="${c.cls}" ${attrs}><title>${esc(lbl)}</title>${c.b}${lab}</g>`;
  });
  let y0 = Math.min(...obst.map(o => o.y), ...anclas.map(a => a.b.y), P(W, 0, 0)[1]) - (o.mini ? 4 : 8), y1 = Math.max(...obst.map(o => o.y + o.h), ...anclas.map(a => a.b.y + a.b.h), P(0, H, 0)[1] + (o.mini ? 0 : 28)) + (o.mini ? 4 : 8);
  g = g.replace(`height="${vh}" viewBox="0 0 ${vw} ${vh}"`, `height="${Math.round(y1 - y0)}" viewBox="0 ${Math.round(y0)} ${vw} ${Math.round(y1 - y0)}"`);
  return g + capaRot + '</svg>';
}

/* ── El plano de arriba ─────────────────────────────────────────────────
   o: ancho, filtro(m), cls(k|m), sel(id), accion, etiquetas(bool), camino, porMueble */
function planoOrto(o) {
  const W = SD.W, H = SD.H, pad = 16;
  const s = Math.max(o.min || 18, Math.min(o.max || 64, (o.ancho - pad * 2) / W));
  const pw = W * s, ph = H * s, vw = Math.round(pw + pad * 2), vh = Math.round(ph + pad * 2 + 20);
  let g = `<svg width="${vw}" height="${vh}" viewBox="${-pad} ${-pad} ${vw} ${vh}" ${o.accion ? `role="group" aria-label="Plano de arriba de ${esc(SD.n)}"` : 'aria-hidden="true"'}>${DEFS}`;
  g += `<rect class="orto-piso" x="0" y="0" width="${pw}" height="${ph}" rx="4"/>`;
  if (o.rejilla) { for (let x = 1; x < W; x++) g += `<line class="orto-rejilla" x1="${x * s}" y1="0" x2="${x * s}" y2="${ph}"/>`; for (let y = 1; y < H; y++) g += `<line class="orto-rejilla" x1="0" y1="${y * s}" x2="${pw}" y2="${y * s}"/>`; }
  g += `<line class="orto-puerta" x1="${0.2 * s}" y1="${ph}" x2="${1.7 * s}" y2="${ph}"/><text class="iso-txt-piso" x="${0.95 * s}" y="${ph + 16}" text-anchor="middle">Entrada</text>`;
  const ms = SD.muebles.filter(o.filtro || (() => true));
  const items = [], obst = [];
  let cuerpos = '';
  ms.forEach(m => {
    const id = m.id, sel = o.sel && o.sel(id), cl = o.cls ? o.cls(m) : '';
    let r = '';
    if (o.porMueble) r = `<rect class="orto-mueble ${m.uso === 'planograma' ? 'plan' : ''} ${sel ? 'sel' : ''} ${cl}" x="${m.x * s}" y="${m.y * s}" width="${m.w * s}" height="${m.h * s}" rx="2"/>`;
    else piezasDe(m).forEach(([k, x, y, w, h]) => { r += `<rect class="orto-mueble ${o.cls ? o.cls(k) : ''}" x="${x * s}" y="${y * s}" width="${w * s}" height="${h * s}" rx="2"/>`; });
    obst.push({ k: id, x: m.x * s, y: m.y * s, w: m.w * s, h: m.h * s });
    const lblTxt = m.corto || m.n;
    const ver = o.etiquetas === true || (typeof o.etiquetas === 'function' && o.etiquetas(m));
    if (ver) items.push({ k: id, ax: (m.x + m.w / 2) * s, ay: (m.y + m.h / 2) * s, w: Math.ceil(anchoTxt(lblTxt)) + 12, h: 20, t: lblTxt });
    const lbl = `${m.n}${m.uso === 'venta' ? ', se vende' : ', lleva planograma'}${sel ? ', elegido' : ''}`;
    const attrs = o.accion && (!o.accionSi || o.accionSi(m)) ? `role="button" tabindex="0" class="orto-g" aria-label="${esc(lbl)}" aria-pressed="${sel ? 'true' : 'false'}" data-${o.accion}="${id}"` : '';
    const hit = attrs && o.hit ? (() => { const cx = (m.x + m.w / 2) * s, cy = (m.y + m.h / 2) * s, hw = Math.max(m.w * s, o.hit), hh = Math.max(m.h * s, o.hit); return `<rect class="orto-hit" x="${cx - hw / 2}" y="${cy - hh / 2}" width="${hw}" height="${hh}"/>`; })() : '';
    cuerpos += `<g ${attrs} data-id="${id}"><title>${esc(lbl)}</title>${hit}${r}<g data-rot="${id}"></g></g>`;
  });
  ubicarRotulos(items, { x: -pad + 2, y: -pad + 2, w: vw - 4, h: vh - 24 }, []);
  items.forEach(it => { const { x, y, w, h } = it.b;
    cuerpos = cuerpos.replace(`<g data-rot="${it.k}"></g>`, `<rect class="orto-rot-caja" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" opacity="0.92"/><text class="orto-rot" x="${x + w / 2}" y="${y + 14}" text-anchor="middle">${esc(it.t)}</text>`); });
  g += cuerpos;
  if (o.camino) g += `<polyline class="orto-camino" points="${o.camino.map(p => p[0] * s + ',' + p[1] * s).join(' ')}" marker-end="url(#flecha)"/>`;
  return g + '</svg>';
}

/* ── El estante: cómo debe quedar y la foto ─────────────────────────── */
function estante(color, foto, falta, nombre) {
  const c = 'pc-' + (color ?? 2);
  let g = `<svg class="estante" viewBox="0 0 300 200" role="img" aria-label="${esc(foto ? 'Foto del armado, ' + foto : 'Dibujo de cómo debe quedar: ' + (nombre || ''))}">`;
  g += foto ? `<rect class="est-foto" width="300" height="200"/><g transform="translate(18 8) skewX(-4) rotate(1.2)">` : `<rect class="trama-una-fondo" width="300" height="200"/><g transform="translate(20 10)">`;
  g += `<rect class="est-marco" x="0" y="0" width="260" height="180"/>`;
  if (!falta) g += `<rect class="${c}" x="40" y="6" width="180" height="22"/>`;
  else g += `<rect class="est-falta" x="40" y="6" width="180" height="22"/>`;
  for (let r = 0; r < 4; r++) { const y = 34 + r * 36; g += `<line class="est-repisa" x1="0" y1="${y + 32}" x2="260" y2="${y + 32}"/>`;
    for (let i = 0; i < 9; i++) { const j = foto ? (i * 7 + r * 3) % 5 - 2 : 0; g += `<rect class="${c}" x="${8 + i * 28 + j}" y="${y + 4 + Math.abs(j)}" width="22" height="${26 - Math.abs(j)}" rx="2" opacity="${(i + r) % 3 ? 1 : 0.8}"/>`; } }
  g += '</g>';

  return g + '</svg>';
}

/* ── La cara del planograma: alzado con entrepaños y frentes ─────────── */
const FRENTES_POR_ENTREPANO = 20, ENTREPANOS = 5;
function frentes(p) { return Math.max(1, Math.round(p / 100 * FRENTES_POR_ENTREPANO)); }
function caraPlan(prods, o = {}) {
  const ps = prods.filter(p => p.pct > 0), chica = o.chica, filas = chica ? 3 : ENTREPANOS;
  const color = (p, i) => p.res ? 'pc-res' : 'pc-' + (i % 4);
  let orden = ps.map((p, i) => [p, i]);
  if (o.desorden) orden = orden.slice().reverse();
  const fila = () => `<div class="cara-fila">${orden.map(([p, i]) => `<div class="bloque ${color(p, i)}" style="width:${p.pct}%">${p.res ? '' : '<i></i>'.repeat(Math.min(chica ? 4 : 8, frentes(p.pct)))}</div>`).join('')}</div>`;
  const rot = o.sinRot ? '' : `<div class="cara-rotulos">${orden.map(([p, i]) => `<div class="${color(p, i)}" style="width:${p.pct}%" title="${esc(p.p)}"><span class="fila">${chica ? `<span class="nro-txt">${p.res ? '+' : i + 1}</span>` : ''}<span class="nro-prod">${p.res ? '+' : i + 1}</span>${!chica && p.pct >= 10 ? `<b>${esc(sinEj(p.p))}</b>` : ''}</span>${chica ? '' : `<span>${pct(p.pct)}${p.res ? '' : ', ' + frentes(p.pct) + ' frentes'}</span>`}</div>`).join('')}</div>`;
  return `<div class="cara ${chica ? 'chica' : ''}" role="img" aria-label="${esc((o.foto ? 'Foto de la cara: ' : 'Guía de la cara: ') + orden.map(([p, i]) => `${p.res ? 'reserva' : i + 1 + ', ' + sinEj(p.p)} ${pct(p.pct)}`).join('; '))}">${rot}<div class="cara-filas">${Array.from({ length: filas }, fila).join('')}</div></div>`;
}

/* ── El mueble a medida en 3D, en vivo ──────────────────────────────── */
function mueble3D(m) {
  const { ancho, fondo, alto, entrepanos } = m, s = Math.min(1.6, 280 / Math.max(alto, ancho * 0.9 + fondo * 0.6));
  const C = 0.866, ox = 60, oy = 40 + alto * s;
  const P = (x, y, z) => [ox + (x * C - y * C * 0.55) * s, oy + (x * 0.5 + y * 0.32) * s * 0.9 - z * s];
  const pts = L => L.map(p => P(...p).map(v => v.toFixed(1)).join(',')).join(' ');
  const W = ancho, D = fondo, Hh = alto;
  const vbw = Math.round(ox + W * C * s + 80), vbh = Math.round(oy + W * 0.5 * s + 60);
  let g = `<svg viewBox="0 0 ${vbw} ${vbh}" width="${vbw}" height="${vbh}" class="m3" role="img" aria-label="Así se va a ver: ${ancho} × ${fondo} × ${alto} cm, ${entrepanos} entrepaños">`;
  g += `<polygon class="m3-fondo" points="${pts([[0, 0, 0], [W, 0, 0], [W, 0, Hh], [0, 0, Hh]])}"/>`;
  g += `<polygon class="m3-base" points="${pts([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]])}"/><polygon class="m3-base" points="${pts([[0, D, 0], [W, D, 0], [W, D, 10], [0, D, 10]])}"/>`;
  for (let i = 1; i <= entrepanos; i++) { const z = 10 + (Hh - 20) * i / (entrepanos + 0.4); const d = D * (i === 1 ? 1 : 0.85);
    g += `<polygon class="m3-repisa-t" points="${pts([[0, 0, z], [W, 0, z], [W, d, z], [0, d, z]])}"/><polygon class="m3-repisa-f" points="${pts([[0, d, z], [W, d, z], [W, d, z - 3], [0, d, z - 3]])}"/>`; }
  g += `<polygon class="m3-parante" points="${pts([[0, 0, 0], [0, 4, 0], [0, 4, Hh], [0, 0, Hh]])}"/><polygon class="m3-parante" points="${pts([[W, 0, 0], [W, 4, 0], [W, 4, Hh], [W, 0, Hh]])}"/>`;
  const [a1, a2] = [P(0, D + 18, 0), P(W, D + 18, 0)];
  g += `<line class="m3-cota" x1="${a1[0]}" y1="${a1[1]}" x2="${a2[0]}" y2="${a2[1]}"/><text class="m3-cota-t" x="${(a1[0] + a2[0]) / 2}" y="${(a1[1] + a2[1]) / 2 + 18}" text-anchor="middle">${ancho} cm</text>`;
  const [h1, h2] = [P(W + 14, 0, 0), P(W + 14, 0, Hh)];
  g += `<line class="m3-cota" x1="${h1[0]}" y1="${h1[1]}" x2="${h2[0]}" y2="${h2[1]}"/><text class="m3-cota-t" x="${h1[0] + 8}" y="${(h1[1] + h2[1]) / 2}">${alto} cm</text>`;
  return g + '</svg>';
}
/* La planta de cada mueble del catálogo, a escala, 32 × 32 */
const PLANTA = {
  'Góndola doble': '<rect x="11" y="3" width="10" height="26" rx="1"/><path d="M16 3v26"/>', 'Punta de góndola': '<rect x="8" y="11" width="16" height="10" rx="1"/>',
  'Nevera de puertas': '<rect x="4" y="10" width="24" height="12" rx="1"/><path d="M10 10v12M16 10v12M22 10v12"/>', 'Góndola mural': '<rect x="4" y="12" width="24" height="7" rx="1"/>',
  'Exhibidor de piso': '<rect x="9" y="9" width="14" height="14" rx="2"/>', 'Robatope': '<rect x="10" y="12" width="12" height="8" rx="4"/>', 'Ristra': '<path d="M16 4v24"/><rect x="13" y="8" width="6" height="4"/><rect x="13" y="15" width="6" height="4"/>',
  'Exhibidor en cruz': '<path d="M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z"/>', 'Impulsador de marca': '<rect x="10" y="8" width="12" height="16" rx="6"/>', 'Puesto de impulso': '<rect x="6" y="11" width="20" height="10" rx="1"/>',
  'Vitrina': '<rect x="5" y="9" width="22" height="14" rx="1"/><path d="M5 13h22"/>', 'Isla': '<rect x="5" y="10" width="22" height="12" rx="3"/>', 'Canasta de caja': '<rect x="11" y="11" width="10" height="10" rx="1"/>', 'Congelador horizontal': '<rect x="4" y="9" width="24" height="14" rx="1"/><path d="M16 9v14"/>',
};
const planta = n => `<span class="cat-planta" aria-hidden="true"><svg width="32" height="32" viewBox="0 0 32 32">${PLANTA[n] || '<rect x="8" y="8" width="16" height="16"/>'}</svg></span>`;

/* ── El visor 3D: la foto de la tienda o el isométrico limpio ───────── */
const POLI = (() => {
  const col = [{ t: [[252, 358], [312, 362]], b: [[250, 582], [182, 578]], pt: [[250, 335], [305, 358]], pb: [[150, 578], [245, 635]] }, { t: [[452, 358], [503, 360]], b: [[478, 578], [420, 578]], pt: [[450, 335], [505, 358]], pb: [[395, 580], [475, 635]] },
    { t: [[652, 360], [705, 360]], b: [[705, 585], [650, 585]], pt: [[652, 335], [705, 358]], pb: [[640, 582], [705, 635]] }, { t: [[855, 360], [905, 360]], b: [[930, 575], [870, 575]], pt: [[855, 335], [908, 358]], pb: [[875, 578], [945, 635]] }];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = {};
  col.forEach((c, i) => { const [TL, TR] = c.t, [BR, BL] = c.b, TM = mid(TL, TR), BM = mid(BL, BR);
    R['GON-0' + (i + 1) + '-A'] = [TL, TM, BM, BL]; R['GON-0' + (i + 1) + '-B'] = [TM, TR, BR, BM];
    R['PUN-0' + (2 * i + 1)] = [c.pt[0], [c.pt[1][0], c.pt[0][1]], c.pt[1], [c.pt[0][0], c.pt[1][1]]]; R['PUN-0' + (2 * i + 2)] = [c.pb[0], [c.pb[1][0], c.pb[0][1]], c.pb[1], [c.pb[0][0], c.pb[1][1]]]; });
  R['NEV-01'] = [[1150, 322], [1195, 322], [1312, 625], [1230, 660], [1130, 365]];
  return R;
})();
function escena3D(ks, parte, toma, aspecto) {
  const z = toma === 'cerca' ? 2.2 : toma === 'frente' ? 1.45 : 1;
  if (!SD.foto3d) {
    const svg = planoIso({ ancho: 1100, est: x => ks.includes(x) ? 'elegido' : 'neutro', sinRotulos: true });
    return `<div style="position:absolute;inset:0;display:grid;place-items:center;transform:scale(${z})">${svg}</div>`;
  }
  let pts = [];
  const polys = ks.map(k => { let p = POLI[k]; if (!p) return []; if (parte && p.length === 4) { const t = parte / 100, m = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; p = [p[0], p[1], m(p[1], p[2]), m(p[0], p[3])]; } pts = pts.concat(p); return p; });
  if (!pts.length) pts = [[720, 450]];
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let vw = 1440 / z, vh = 900 / z;
  if (aspecto) { if (aspecto < vw / vh) vw = vh * aspecto; else vh = vw / aspecto; }
  const vx = Math.max(0, Math.min(1440 - vw, cx - vw / 2)), vy = Math.max(0, Math.min(900 - vh, cy - vh / 2));
  return `<svg viewBox="${vx.toFixed(0)} ${vy.toFixed(0)} ${vw.toFixed(0)} ${vh.toFixed(0)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Vista en 3D de la tienda con el espacio marcado"><image href="${IMGS.tienda3d}" width="1440" height="900"/>
    <rect class="visor-velo" width="1440" height="900"/>${polys.map(p => `<polygon class="visor-espacio" points="${p.map(q => q.join(',')).join(' ')}" stroke-width="${4 / z}"/>`).join('')}
</svg>`;
}
