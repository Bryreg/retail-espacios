// @ts-nocheck
// Los planos de cerca del video (dibujo aprobado: scratchpad/video/dibujo-v3/storyboard.html).
// Cada función devuelve el SVG (en texto) de un cuadro. Horizontal: se dibuja en 1600×900 y se
// escala ×1,2; vertical: 1080×1920, con las piezas reacomodadas.
import { F, MO, producto, estanteFrente, isoF, P, persona } from "./dibujo-base";

// ── tiempo ──
const cl01 = (x) => Math.max(0, Math.min(1, x));
export const lin = (f, a, b) => cl01((f - a) / (b - a));
const eo = (t) => 1 - Math.pow(1 - t, 3);
const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t, s = 1.7) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2));
const L = (a, b, t) => a + (b - a) * t;
const n2 = (x) => x.toFixed(2);

// El único movimiento de texto: la línea sube desde detrás de su borde.
let idc = 0;
function sube(txt, x, y, size, f, t0, { color = "#EDF3F2", peso = 800, ancho = 1400, mono = false, sale = 1e9 } = {}) {
  const u = eo(lin(f, t0, t0 + 16)), s = lin(f, sale - 8, sale);
  if (u <= 0 || s >= 1) return "";
  const id = `sb${idc++}`;
  const dy = L(size * 1.15, 0, u) + s * size * 1.15;
  return `<clipPath id="${id}"><rect x="${x - 20}" y="${y - size * 1.05}" width="${ancho}" height="${size * 1.35}"/></clipPath>
    <g clip-path="url(#${id})"><text x="${x}" y="${n2(y + dy)}" font-family="${mono ? MO : F}" font-size="${size}" font-weight="${peso}" ${mono ? `letter-spacing="${size * 0.2}"` : `letter-spacing="${-size * 0.03}"`} fill="${color}">${txt}</text></g>`;
}
const envuelve = (V, h, v) => (V ? v : `<g transform="scale(1.2)">${h}</g>`);

// ───────────────── 2a · la punta vacía ─────────────────
export function cercaVacia(f, a, d, V) {
  // a = cuadro en que arranca la frase; d = cuánto dura
  idc = 0;
  const p = (x) => a + d * x;
  const punta = (sx, sy) => {
    let s = estanteFrente(sx, sy, 420, 680, 4, (i, x, y, w, h) => {
      let r = `<rect x="${x + 12}" y="${y + h - 36}" width="70" height="20" rx="3" fill="#1E2A33"/>`;
      for (let k = 0; k < 7; k++) {
        const cx = x + 60 + k * 52 + (i % 2) * 20 + Math.sin(f / 18 + k * 1.7 + i) * 7;
        const cy = y + 14 + ((k * 37 + i * 13 + 900 - f * 0.55) % 80);
        r += `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${1.6 + (k % 3)}" fill="#C9D3D6" opacity="${0.18 + 0.12 * Math.sin(f / 9 + k)}"/>`;
      }
      return r;
    }, { cabecera: "PUN-03 · LIBRE", colorCab: "#3A1E1E", textoCab: "#F4544E" });
    const tela = eo(lin(f, p(0.15), p(0.55)));
    s += `<path d="M ${sx + 10} ${sy + 62} Q ${sx + 60} ${sy + 90} ${sx + 40} ${sy + 140} M ${sx + 10} ${sy + 62} L ${sx + 100} ${sy + 70} M ${sx + 22} ${sy + 92} Q ${sx + 50} ${sy + 82} ${sx + 70} ${sy + 68}" stroke="#C9D3D6" stroke-width="1.5" fill="none" opacity=".4" stroke-dasharray="320" stroke-dashoffset="${n2(320 * (1 - tela))}"/>`;
    return s;
  };
  const dias = Math.round(L(1, 21, eo(lin(f, p(0.25), p(0.8)))));
  const cal = (x, y, k = 1) => {
    const u = back(lin(f, p(0.1), p(0.3)));
    if (u <= 0) return "";
    const hoja = lin(f, p(0.25), p(0.8)) < 1 && lin(f, p(0.25), p(0.8)) > 0 ? (f % 3) / 3 : 0;
    return `<g transform="translate(${x + 95 * k},${y + 105 * k}) scale(${n2(u * k)}) translate(-95,-105)">
      <rect width="190" height="210" rx="14" fill="#F2F5F3"/><rect width="190" height="52" rx="14" fill="#F4544E"/><rect y="38" width="190" height="14" fill="#F4544E"/>
      <text x="95" y="36" text-anchor="middle" font-family="${F}" font-size="22" font-weight="800" fill="#fff">VACÍA HACE</text>
      <text x="95" y="150" text-anchor="middle" font-family="${F}" font-size="96" font-weight="900" fill="#16212A">${dias}</text>
      <text x="95" y="190" text-anchor="middle" font-family="${F}" font-size="22" font-weight="700" fill="#4A5C68">días</text>
      <path d="M ${150 - hoja * 30} 52 L 190 52 L 190 ${92 + hoja * 30} Z" fill="#C9D3D6"/></g>`;
  };
  const plata = (x, y, k = 1) => {
    const u = back(lin(f, p(0.6), p(0.78)), 2);
    return `<g transform="translate(${x},${y}) scale(${k})">${sube("ESTE MES ENTRÓ", 0, 0, 18, f, p(0.5), { mono: true, color: "#9DAEB6", peso: 400 })}
      <text y="${n2(80 - (1 - u) * 60)}" font-family="${F}" font-size="84" font-weight="900" fill="#F4544E" opacity="${n2(lin(f, p(0.6), p(0.66)))}">$ 0</text></g>`;
  };
  return envuelve(V, punta(470, 110) + cal(1010, 190) + plata(1010, 470), punta(330, 170) + cal(190, 1000, 1.05) + plata(520, 1060, 1.25));
}

// ───────────────── 2b · el producto que nadie quitó ─────────────────
export function cercaVencido(f, a, d, V) {
  idc = 0;
  const p = (x) => a + d * x;
  const toma = eio(lin(f, p(0.28), p(0.42)));
  const tomado = toma > 0.92;
  const repisa = (sx, sy) => estanteFrente(sx, sy, 460, 680, 4, (i, x, y, w, h) => {
    let r = ""; const n = 5, pw = (w - 40) / n;
    for (let kk = 0; kk < n; kk++) {
      const falta = (i === 1 && kk === 3) || (i === 2 && kk === 1) || (i === 1 && kk === 4 && tomado);
      if (!falta) r += producto(x + 20 + kk * pw + 6, y + 18, pw - 12, h - 44, i % 2 ? "#B5502E" : "#D9772F", i === 3 ? 1 : 0);
    }
    return r;
  }, { cabecera: "MARCA EJEMPLO", colorCab: "#D9772F", textoCab: "#fff" });
  const compradora = (x, y) => {
    const entra = eo(lin(f, p(0), p(0.24)));
    const quieto = [[14, -172], [22, -95], [28, -22]];
    const pts = quieto.map((q, j) => [L(q[0], [14, 84, 158][j], toma), L(q[1], [-172, -156, -168][j], toma)]);
    // de vuelta con el producto: el brazo baja un poco
    const baja = eio(lin(f, p(0.48), p(0.62)));
    const pts2 = pts.map((q, j) => (j === 0 ? q : [L(q[0], [14, 60, 100][j], baja), L(q[1], [-172, -120, -120][j], baja)]));
    return persona("A", "compradora", n2(x + (1 - entra) * 260), y, { mira: -1, pose: "pie", puntos: { del: pts2, atras: [[-10, -172], [-26, -26]] }, lleva: tomado });
  };
  const ficha = (x, y, k = 1) => {
    const e = eo(lin(f, p(0.08), p(0.22)));
    if (e <= 0) return "";
    const sello = lin(f, p(0.48), p(0.56));
    const dias = Math.round(L(0, 34, eo(lin(f, p(0.5), p(0.76)))));
    return `<g transform="translate(${n2(x + (1 - e) * 60)},${y}) scale(${k})" opacity="${n2(e)}">
      <rect width="500" height="300" rx="20" fill="#0B1116" stroke="rgba(255,255,255,.14)"/>
      <text x="32" y="56" font-family="${MO}" font-size="20" letter-spacing="3" fill="#9DAEB6">CONTRATO · PUN-02</text>
      <text x="32" y="112" font-family="${F}" font-size="34" font-weight="800" fill="#EDF3F2">Proveedor (ejemplo)</text>
      <text x="32" y="160" font-family="${F}" font-size="26" fill="#9DAEB6">Venció el 15 de octubre</text>
      <text x="32" y="250" font-family="${F}" font-size="25" fill="#EDF3F2" opacity="${n2(lin(f, p(0.5), p(0.55)))}">Lleva <tspan font-weight="900" font-size="40" fill="#F4544E">${dias}</tspan> días sin contrato</text>
      ${sello > 0 ? `<g transform="translate(400,42) rotate(-10) scale(${n2(L(1.8, 1, eo(sello)))})" opacity="${n2(Math.min(1, sello * 3))}"><rect x="-111" y="-38" width="222" height="64" rx="8" fill="#0B1116" stroke="#F4544E" stroke-width="5"/>
      <text x="0" y="10" text-anchor="middle" font-family="${F}" font-size="38" font-weight="900" letter-spacing="3" fill="#F4544E">VENCIDO</text></g>` : ""}</g>`;
  };
  return envuelve(V,
    repisa(190, 110) + compradora(860, 540) + ficha(1010, 160) + sube("Nadie se enteró.", 1010, 560, 58, f, p(0.8)),
    repisa(300, 140) + compradora(960, 570) + ficha(165, 920, 1.5) + sube("Nadie se enteró.", 165, 1530, 84, f, p(0.8), { ancho: 900 }));
}

// ───────────────── la punta en 3D, animable ─────────────────
const ARTE = { osc: "#3E1D0C", cafe: "#5A2A12", nar: "#C8662A", nar2: "#9C4A1C", crema: "#FFE2B8" };
const GRIS = { osc: "#1E2830", cafe: "#2C3942", nar: "#3A4A55", nar2: "#33414B", crema: "#4A5C68" };
export function punta3D(ox, oy, s, giro = 0, pinta = 1) {
  const base = isoF(ox, oy, 30 * s, 17 * s, 34 * s);
  const c = Math.cos(giro), sn = Math.sin(giro), CX = 1.2, CY = 0.55;
  const I = (x, y, z) => base(CX + (x - CX) * c - (y - CY) * sn, CY + (x - CX) * sn + (y - CY) * c, z);
  const box = (x, y, z0, l, a, h, col, { arriba = col, izq = null, der = null } = {}) => {
    const t = z0 + h;
    const top = [I(x, y, t), I(x + l, y, t), I(x + l, y + a, t), I(x, y + a, t)];
    const fi = [I(x, y + a, z0), I(x + l, y + a, z0), I(x + l, y + a, t), I(x, y + a, t)];
    const fd = [I(x + l, y, z0), I(x + l, y + a, z0), I(x + l, y + a, t), I(x + l, y, t)];
    return `<polygon points="${P(fd)}" fill="${der || col}" style="filter:brightness(.62)"/><polygon points="${P(fi)}" fill="${izq || col}" style="filter:brightness(.86)"/><polygon points="${P(top)}" fill="${arriba}"/>`;
  };
  const mat = (o, u, v, W, H) => `matrix(${(u[0] - o[0]) / W},${(u[1] - o[1]) / W},${(v[0] - o[0]) / H},${(v[1] - o[1]) / H},${o[0]},${o[1]})`;
  const mIzq = (x, y, z0, l, a, h, W, H) => mat(I(x, y + a, z0 + h), I(x + l, y + a, z0 + h), I(x, y + a, z0), W, H);
  const mDer = (x, y, z0, l, a, h, W, H) => mat(I(x + l, y + a, z0 + h), I(x + l, y, z0 + h), I(x + l, y + a, z0), W, H);
  const mPiso = (x, y, l, a, W, H) => mat(I(x, y, 0), I(x + l, y, 0), I(x, y + a, 0), W, H);
  let r = `<polygon points="${P([I(-5, -6, 0), I(5, -6, 0), I(5, 4, 0), I(-5, 4, 0)])}" fill="#121B22"/>`;
  for (let q = -5; q <= 5; q++) r += `<polyline points="${P([I(q, -6, 0), I(q, 4, 0)])}" stroke="rgba(255,255,255,.05)"/>`;
  for (let q = -6; q <= 4; q++) r += `<polyline points="${P([I(-5, q, 0), I(5, q, 0)])}" stroke="rgba(255,255,255,.05)"/>`;
  const MUD = ["#56687A", "#6B5A4C", "#4F6B5C", "#675D7E", "#7A6A3E", "#5C4E5E"];
  const gondola = (x, y, l, a, h) => {
    let g = box(x, y, 0, l, a, h, "#2C3942", { arriba: "#3A4A55" });
    const W = 100 * a, H = 260;
    g += `<g transform="${mDer(x, y, 0, l, a, h, W, H)}" style="filter:brightness(.75)">`;
    for (let fi = 0; fi < 4; fi++) {
      const fy = 14 + fi * 60;
      for (let q = 0, px = 6; px < W - 30; q++) { const w = 18 + ((q * 7 + fi * 5) % 3) * 6; g += `<rect x="${px}" y="${fy + 8}" width="${w}" height="44" rx="3" fill="${MUD[(q + fi * 2) % MUD.length]}"/>`; px += w + 5; }
      g += `<rect x="0" y="${fy + 52}" width="${W}" height="6" fill="#4A5C68"/>`;
    }
    g += `</g><g transform="${mIzq(x, y, 0, l, a, h, 100, 130)}"><rect width="100" height="130" fill="#26333D"/>${[0, 1, 2].map((q) => `<rect x="6" y="${16 + q * 38}" width="88" height="3" fill="#4A5C68"/>`).join("")}</g>`;
    return g;
  };
  r += gondola(-3.4, -6, 1.9, 6.4, 2.5) + gondola(0.15, -6, 2.1, 6.0, 2.5);
  r += `<polygon points="${P([I(-0.15, -0.1, 0), I(2.7, -0.1, 0), I(2.75, 1.5, 0), I(-0.1, 1.5, 0)])}" fill="#000" opacity=".4"/>`;
  const cuerpo = (A) => {
    let q = "";
    q += `<g transform="${mPiso(0.3, 1.55, 1.9, 1.0, 190, 100)}"><rect width="190" height="100" rx="14" fill="${A.nar}"/>
      ${A === ARTE ? `<circle cx="44" cy="50" r="28" fill="${A.crema}"/><path d="M 30 40 Q 44 62 58 40 Q 50 76 30 40" fill="${A.cafe}"/>
      <text x="84" y="46" font-family="${F}" font-size="21" font-weight="900" fill="${A.crema}">CAFÉ</text><text x="84" y="70" font-family="${F}" font-size="21" font-weight="900" fill="${A.crema}">ALTURA</text>` : ""}</g>`;
    const X = 0, Y = 0, LL = 2.4, AA = 1.15, Z = 3.05;
    q += box(X, Y, 0, LL, AA, 0.24, A.osc) + box(X, Y, 0.24, LL, 0.12, Z, A.cafe);
    if (A === ARTE) q += `<g transform="${mIzq(X, Y, 0.24, LL, 0.12, Z, 240, 305)}"><rect width="240" height="305" fill="${A.cafe}"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<circle cx="${20 + (k * 37) % 220}" cy="${30 + k * 40}" r="7" fill="${A.nar}" opacity=".35"/>`).join("")}</g>`;
    q += box(X, Y + 0.12, 0.24, 0.1, AA - 0.12, Z, A.cafe);
    [0.24, 0.94, 1.64, 2.34].forEach((z, n) => {
      q += box(X + 0.1, Y + 0.12, z, LL - 0.2, AA - 0.12, 0.07, "#D6DDE0", { izq: A.nar });
      for (let k = 0; k < 4; k++) {
        const px = X + 0.2 + k * 0.53, py = Y + 0.5, pz = z + 0.07, w = 0.42, dd = 0.5, h = n === 3 ? 0.42 : 0.55;
        q += box(px, py, pz, w, dd, h, (k + n) % 2 ? A.nar : A.nar2);
        if (A === ARTE) q += `<g transform="${mIzq(px, py, pz, w, dd, h, 42, 55)}"><rect width="42" height="9" fill="${A.cafe}"/><rect x="6" y="18" width="30" height="24" rx="3" fill="${A.crema}"/><circle cx="21" cy="30" r="6" fill="${A.cafe}"/></g>`;
      }
    });
    q += box(X + LL - 0.1, Y + 0.12, 0.24, 0.1, AA - 0.12, Z, A.cafe);
    if (A === ARTE) q += `<g transform="${mDer(X + LL - 0.1, Y + 0.12, 0.24, 0.1, AA - 0.12, Z, 103, 305)}"><rect width="103" height="305" fill="url(#gradArte)"/>
      <circle cx="52" cy="70" r="30" fill="${A.crema}"/><path d="M 36 58 Q 52 84 68 58 Q 58 100 36 58" fill="${A.cafe}"/>
      <text transform="translate(60,282) rotate(-90)" font-family="${F}" font-size="23" font-weight="900" fill="${A.crema}">CAFÉ ALTURA</text></g>`;
    const hz = 0.24 + Z, hy = Y + 0.55, ha = AA - 0.55;
    q += box(X - 0.05, hy, hz, LL + 0.1, ha, 0.78, A.cafe);
    if (A === ARTE) q += `<g transform="${mIzq(X - 0.05, hy, hz, LL + 0.1, ha, 0.78, 250, 78)}"><rect width="250" height="78" fill="${A.nar}"/><rect y="62" width="250" height="16" fill="${A.cafe}"/>
      <circle cx="38" cy="32" r="22" fill="${A.crema}"/><path d="M 27 24 Q 38 42 49 24 Q 42 54 27 24" fill="${A.cafe}"/>
      <text x="68" y="42" font-family="${F}" font-size="23" font-weight="900" letter-spacing=".5" fill="${A.crema}">CAFÉ ALTURA</text>
      <text x="226" y="74.5" text-anchor="end" font-family="${F}" font-size="10" font-weight="700" fill="${A.crema}">(ejemplo)</text></g>`;
    return q;
  };
  // el arte se pinta de abajo hacia arriba
  const abajo = I(2.2, 2.6, 0)[1], arriba = I(0, 0.55, 4.1)[1];
  const corte = L(abajo, arriba, pinta);
  const id = `pinta${Math.round(ox)}`;
  return `<defs><linearGradient id="gradArte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ARTE.nar}"/><stop offset="1" stop-color="${ARTE.osc}"/></linearGradient>
    <clipPath id="${id}"><rect x="${ox - 2000}" y="${n2(corte)}" width="4000" height="${n2(abajo - corte + 40)}"/></clipPath></defs>` +
    r + (pinta < 1 ? cuerpo(GRIS) : "") + (pinta > 0 ? `<g clip-path="url(#${id})">${cuerpo(ARTE)}</g>` : "") +
    (pinta > 0 && pinta < 1 ? `<rect x="${ox - 200}" y="${n2(corte - 2)}" width="400" height="4" fill="#FFD028" opacity=".8"/>` : "");
}

// ───────────────── 5b · el trato en la mesa ─────────────────
export function cercaMesa(f, a, d, V, corto) {
  idc = 0;
  const p = (x) => a + d * x;
  const giroPc = eio(lin(f, p(0.02), p(0.16)));
  const globo = back(lin(f, p(0.26), p(0.38)), 1.4);
  const pinta = eio(lin(f, p(0.4), p(0.62)));
  const giro3d = (-14 + 22 * lin(f, p(0.26), p(1.1))) * Math.PI / 180;
  const inclina = eio(lin(f, p(0.5), p(0.64)));
  // portátil que gira sobre su eje: de mirar a la vendedora a mirar al proveedor
  const cx = 795, k = Math.cos(Math.PI * giroPc);
  const X = (x) => n2(cx + (x - cx) * (Math.abs(k) < 0.12 ? 0.12 * Math.sign(k || 1) : k));
  const pc = `<polygon points="${X(700)},506 ${X(890)},506 ${X(890)},516 ${X(700)},516" fill="#9DAEB6"/>
    <polygon points="${X(704)},508 ${X(668)},372 ${X(680)},368 ${X(716)},506" fill="#5E7079"/>
    <path d="M ${X(712)} 500 L ${X(678)} 376" stroke="#FFD028" stroke-width="3" opacity="${n2(0.3 + 0.6 * giroPc)}"/>`;
  const mesa = `<rect x="250" y="516" width="1100" height="24" rx="8" fill="#3A4A55"/><rect x="560" y="540" width="20" height="246" fill="#26333D"/><rect x="1020" y="540" width="20" height="246" fill="#26333D"/>`;
  const gente = mesa + persona("A", "vendedora", 330, 600, { conSilla: true }) +
    persona("A", "proveedor", n2(1270 - inclina * 14), 600, { mira: -1, conSilla: true, rot: n2(6 * inclina) }) + pc;
  const vista = (bx, by, bw, bh, s, ox, oy, cola) => {
    if (globo <= 0) return "";
    const [tx, ty] = cola;
    const cid = `globo${bw}`;
    return `<g transform="translate(${tx},${ty}) scale(${n2(Math.max(0.001, globo))}) translate(${-tx},${-ty})">
      <defs><clipPath id="${cid}"><rect x="${bx + 2}" y="${by + 2}" width="${bw - 4}" height="${bh - 4}" rx="20"/></clipPath></defs>
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="22" fill="#0B1116"/>
      <g clip-path="url(#${cid})">${punta3D(ox, oy, s, giro3d, pinta)}</g>
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="22" fill="none" stroke="#FFD028" stroke-width="2.5"/>
      <path d="M ${tx - 20} ${by + bh - 1.5} L ${tx} ${ty} L ${tx + 18} ${by + bh - 1.5}" fill="#0B1116" stroke="#FFD028" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="${tx - 22}" y="${by + bh - 8}" width="42" height="7" fill="#0B1116"/>
      <rect x="${bx + 16}" y="${by + 14}" width="432" height="34" rx="8" fill="rgba(11,17,22,.85)"/>
      <text x="${bx + 30}" y="${by + 38}" font-family="${MO}" font-size="17" letter-spacing="3" fill="#FFD028">VISTA 3D · PUN-03 · CON SU ARTE</text></g>`;
  };
  const etiqueta = corto ? sube("1 · VENDE", 90, 90, 22, f, a - 6, { mono: true, color: "#FFD028", peso: 400 }) : "";
  return envuelve(V,
    etiqueta + gente + vista(480, 20, 640, 340, 1.35, 775, 243, [682, 380]),
    (corto ? sube("1 · VENDE", 80, 110, 26, f, a - 6, { mono: true, color: "#FFD028", peso: 400 }) : "") +
      `<g transform="translate(-123,659) scale(.83)">${gente}</g>` + vista(60, 150, 960, 650, 2.0, 503, 554, [431, 965]));
}

// ───────────────── 5c · el apretón de manos (la tienda la pone la película) ─────────────────
export function cercaApreton(f, a, d, V) {
  idc = 0;
  const p = (x) => a + d * x;
  const acerca = eio(lin(f, p(0.62), p(0.76)));
  const mano = eio(lin(f, p(0.68), p(0.8)));
  const reposo = [[14, -172], [22, -95], [28, -22]], dar = [[14, -172], [46, -98], [112, -84]];
  const brazo = reposo.map((q, j) => [L(q[0], dar[j][0], mano), L(q[1], dar[j][1], mano)]);
  const atras = [[-10, -172], [-22, -22]];
  const destello = lin(f, p(0.8), p(0.9));
  const gente = (ox, oy) => {
    let s = persona("A", "vendedora", n2(ox - 60 + 60 * acerca), oy, { pose: "pie", puntos: { del: brazo, atras } }) +
      persona("A", "proveedor", n2(ox + 300 - 60 * acerca), oy, { mira: -1, pose: "pie", puntos: { del: brazo, atras } });
    if (destello > 0 && destello < 1) s += [0, 1, 2, 3, 4].map((q) => {
      const an = -Math.PI / 2 + (q - 2) * 0.5, r0 = 44 + 30 * destello, r1 = r0 + 34 * (1 - destello);
      return `<line x1="${n2(ox + 120 + Math.cos(an) * r0)}" y1="${n2(oy - 90 + Math.sin(an) * r0)}" x2="${n2(ox + 120 + Math.cos(an) * r1)}" y2="${n2(oy - 90 + Math.sin(an) * r1)}" stroke="#FFD028" stroke-width="5" stroke-linecap="round" opacity="${n2(1 - destello)}"/>`;
    }).join("");
    return s;
  };
  const ficha = (x, y, k) => {
    const e = eo(lin(f, p(0.82), p(0.94)));
    if (e <= 0) return "";
    return `<g transform="translate(${n2(x)},${n2(y - (1 - e) * 30)}) scale(${k})" opacity="${n2(e)}"><rect width="580" height="160" rx="18" fill="#0B1116" stroke="rgba(255,255,255,.14)"/>
      <text x="28" y="46" font-family="${MO}" font-size="18" letter-spacing="3" fill="#9DAEB6">ESPACIO ADICIONAL</text>
      <text x="28" y="94" font-family="${F}" font-size="33" font-weight="800" fill="#EDF3F2">PUN-03 · Café Altura (ejemplo)</text>
      <text x="28" y="134" font-family="${F}" font-size="24" fill="#9DAEB6">enero a marzo · con tu tarifa</text></g>`;
  };
  return envuelve(V, gente(360, 540) + ficha(900, 60, 1), gente(380, 1350) + ficha(80, 110, 1.55));
}

// ───────────────── 7 · el planograma que baja a la góndola ─────────────────
const PAL = ["#E8574A", "#F2B43B", "#3FB57A", "#3A9BD9", "#8E6BD8", "#E07BB0", "#2FB5A8", "#F08A3C"];
const ORDEN = [[0, 0, 0, 1, 1, 2], [3, 3, 4, 4, 4, 5], [6, 6, 6, 7, 7, 1], [2, 2, 5, 5, 3, 3]];
export function cercaPlanograma(f, a, d, V, corto) {
  idc = 0;
  const p = (x) => a + d * x;
  const x0 = 560, y0 = 120, cw = 140, rh = 150;
  const llena0 = p(0.06), llena1 = p(0.56);
  const vuelo = (k) => { const t0 = llena0 + (k * (llena1 - llena0)) / 24; return lin(f, t0, t0 + 9); };
  const paso = eio(lin(f, p(0.58), p(0.68)));
  // bandeja de productos: dónde vive cada color (coordenadas del tablero, sin transformar)
  const bandejaPant = (c) => (V ? [100 + c * 112, 1180] : [90 + (c % 4) * 96, 360 + Math.floor(c / 4) * 120]);
  const bandeja = (c) => { const [x, y] = bandejaPant(c); return V ? [x + 440, y - 320] : [x, y]; };
  // el tablero
  let tab = `<rect x="${x0 - 30}" y="${y0 - 60}" width="${cw * 6 + 60}" height="${rh * 4 + 110}" rx="18" fill="#0B1116" stroke="rgba(255,255,255,.14)"/>
    <text x="${x0}" y="${y0 - 24}" font-family="${MO}" font-size="18" letter-spacing="3" fill="#9DAEB6">GON-01 · CARA A · VERSIÓN 1</text>`;
  let volando = "", cursor = null;
  for (let i = 0; i < 4; i++) for (let kk = 0; kk < 6; kk++) {
    const k = i * 6 + kk, x = x0 + kk * cw, y = y0 + i * rh, c = ORDEN[i][kk], u = vuelo(k);
    tab += `<rect x="${x + 6}" y="${y + 6}" width="${cw - 12}" height="${rh - 30}" rx="8" fill="${u > 0 && u < 1 ? "rgba(255,208,40,.12)" : "none"}" stroke="${u > 0 && u < 1 ? "#FFD028" : "rgba(255,255,255,.18)"}" stroke-dasharray="${u >= 1 ? "0" : "6 6"}"/>`;
    if (u >= 1) {
      tab += producto(x + 28, y + 24, cw - 56, rh - 66, PAL[c], c % 3 === 1 ? 1 : 0);
      const pop = back(lin(f, llena0 + (k * (llena1 - llena0)) / 24 + 9, llena0 + (k * (llena1 - llena0)) / 24 + 17), 2.2);
      tab += `<g transform="translate(${x + 22},${y + 22}) scale(${n2(pop)})"><circle r="15" fill="#FFD028"/><text y="6" text-anchor="middle" font-family="${F}" font-size="16" font-weight="900" fill="#04070A">${k + 1}</text></g>`;
    } else if (u > 0) {
      const [sx, sy] = bandeja(c), e = eo(u);
      const px = L(sx, x + 28, e), py = L(sy, y + 24, e) - Math.sin(Math.PI * e) * 70;
      volando += `<g transform="translate(${n2(px)},${n2(py)}) rotate(${n2((1 - e) * -8)})">${producto(0, 0, L(70, cw - 56, e), L(96, rh - 66, e), PAL[c], c % 3 === 1 ? 1 : 0)}</g>`;
      cursor = [px + L(70, cw - 56, e) * 0.7, py + L(96, rh - 66, e) * 0.8];
    }
  }
  for (let i = 0; i < 4; i++) tab += `<rect x="${x0 - 10}" y="${y0 + i * rh + rh - 22}" width="${cw * 6 + 20}" height="6" fill="#3A4A55"/>`;
  tab += volando;
  if (cursor && paso <= 0) tab += `<path d="M ${n2(cursor[0])} ${n2(cursor[1])} l 0 38 l 10 -10 l 8 18 l 7 -3 l -8 -18 l 14 0 z" fill="#fff" stroke="#04070A" stroke-width="2"/>`;
  const salen = 1 - paso;
  let bandejaSvg = "";
  for (let c = 0; c < 8; c++) { const [bx, by] = bandejaPant(c); bandejaSvg += producto(bx, by, 70, 96, PAL[c], c % 3 === 1 ? 1 : 0); }
  // la góndola de verdad, en el mismo orden
  const Lg = 380, Rg = 1380, Tg = 110, Bg = 700, sk = 40;
  const fila = (i) => Tg + 70 + i * ((Bg - Tg - 100) / 4);
  const g0 = p(0.66), g1 = p(0.86);
  let gon = "";
  if (paso > 0) {
    gon += `<polygon points="${Lg - 30},${Tg} ${Rg + 30},${Tg + sk} ${Rg + 30},${Bg + sk + 20} ${Lg - 30},${Bg + 20}" fill="#1B262E"/>
      <polygon points="${Lg},${Tg + 64} ${Rg},${Tg + 64 + sk} ${Rg},${Bg + sk - 10} ${Lg},${Bg - 10}" fill="#0E151B"/>
      <polygon points="${Lg - 30},${Tg} ${Rg + 30},${Tg + sk} ${Rg + 30},${Tg + 56 + sk} ${Lg - 30},${Tg + 56}" fill="#4A5C68"/>
      <text x="${(Lg + Rg) / 2}" y="${Tg + 42 + sk / 2}" text-anchor="middle" font-family="${F}" font-size="26" font-weight="800" letter-spacing="3" fill="#EDF3F2" transform="rotate(${n2(Math.atan(sk / (Rg - Lg)) * 57.3)} ${(Lg + Rg) / 2} ${Tg + 42 + sk / 2})">GON-01 · SEDE CENTRO</text>`;
    for (let i = 0; i < 4; i++) {
      const y = fila(i), h = (Bg - Tg - 100) / 4;
      for (let kk = 0; kk < 6; kk++) {
        const k = i * 6 + kk, t0 = g0 + (k * (g1 - g0)) / 24, u = eo(lin(f, t0, t0 + 8));
        const cwg = (Rg - Lg) / 6, x = Lg + kk * cwg + 10, dy = (sk * (kk * cwg + 10)) / (Rg - Lg);
        if (u > 0) {
          for (let q = 0; q < 3; q++) gon += `<g opacity="${n2(u)}" transform="translate(0,${n2((1 - u) * -24)})">${producto(x + (q * (cwg - 20)) / 3 + 2, y + dy + 14, (cwg - 20) / 3 - 4, h - 44, PAL[ORDEN[i][kk]], ORDEN[i][kk] % 3 === 1 ? 1 : 0)}</g>`;
          const pop = back(lin(f, t0 + 4, t0 + 12), 2.2);
          gon += `<g transform="translate(${n2(x + cwg / 2 - 6)},${n2(y + dy + h - 23)}) scale(${n2(pop)})"><rect x="-20" y="-11" width="40" height="22" rx="4" fill="#FFD028"/><text y="6" text-anchor="middle" font-family="${F}" font-size="15" font-weight="900" fill="#04070A">${k + 1}</text></g>`;
        }
      }
      gon += `<polygon points="${Lg - 8},${y + h - 12} ${Rg + 8},${y + h - 12 + sk} ${Rg + 8},${y + h + sk} ${Lg - 8},${y + h}" fill="#3A4A55"/>`;
    }
    gon = `<g opacity="${n2(paso)}" transform="translate(${n2((1 - paso) * 80)},0)">${gon}</g>`;
  }
  const sedes = (x, y, k, gap) => ["Centro", "Palmas", "Norte"].map((t, j) => {
    const u = back(lin(f, p(0.86 + j * 0.045), p(0.86 + j * 0.045) + 10), 1.8);
    if (u <= 0) return "";
    return `<g transform="translate(${x},${y + j * gap}) scale(${n2(k * u)})"><rect width="250" height="54" rx="27" fill="#0B1116" stroke="rgba(255,255,255,.16)"/>
      <circle cx="28" cy="27" r="15" fill="#00BE86"/><path d="M 21 27 l 5 6 l 10 -12" stroke="#04070A" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <text x="54" y="35" font-family="${F}" font-size="22" font-weight="700" fill="#EDF3F2">Sede ${t}</text></g>`;
  }).join("");
  // el tablero se encoge a la esquina cuando aparece la góndola
  const tabT = (t1, t2) => `translate(${n2(L(t1[0], t2[0], paso))},${n2(L(t1[1], t2[1], paso))}) scale(${n2(L(t1[2], t2[2], paso))})`;
  const igual = (x, y, size) => (paso > 0.5 ? `<text x="${x}" y="${y}" text-anchor="middle" font-family="${F}" font-size="${size}" font-weight="900" fill="#FFD028" opacity="${n2(lin(f, p(0.68), p(0.74)))}">= mismo orden</text>` : "");
  const titulo = (x, y, s1, s2) => `<g opacity="${n2(salen)}">${sube("3 · ORDENA", x, y, s1, f, a - 4, { mono: true, color: "#FFD028", peso: 400 })}${sube("Planograma de", x, y + s2 * 1.2, s2, f, p(0.02))}${sube("la góndola", x, y + s2 * 2.3, s2, f, p(0.02) + 6)}</g>`;
  if (!V) {
    return envuelve(false,
      titulo(90, 100, 18, 52) + `<g opacity="${n2(salen)}"><text x="90" y="330" font-family="${MO}" font-size="17" letter-spacing="3" fill="#9DAEB6">PRODUCTOS DE LA CASA</text>${bandejaSvg}</g>` +
      gon + `<g transform="${tabT([0, 0, 1], [-99, 132, 0.3])}">${tab}</g>` + igual(195, 430, 40) + sedes(70, 500, 1, 70), "");
  }
  return titulo(80, 140, 26, 76) +
    `<g opacity="${n2(salen)}">${bandejaSvg}</g>` +
    `<g transform="translate(-272,419) scale(.92)">${gon}</g>` +
    `<g transform="${tabT([-440, 320, 1], [-79, 152, 0.3])}">${tab}</g>` + igual(690, 300, 52) + sedes(80, 1210, 1.25, 84);
}
