// @ts-nocheck
// Piezas del dibujo aprobado (scratchpad/video/dibujo-v3), en texto SVG.

const F = "Inter, system-ui, sans-serif", MO = "ui-monospace, Menlo, monospace";
const fondo = (tono = "am") => {
  const c = tono === "rojo" ? "rgba(244,84,78,.16)" : "rgba(255,208,40,.08)";
  return `<defs><radialGradient id="r${tono}" cx="70%" cy="0%" r="70%"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>
  <filter id="halo" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <radialGradient id="luz" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="rgba(255,208,40,.28)"/><stop offset="1" stop-color="rgba(255,208,40,0)"/></radialGradient></defs>
  <rect width="1600" height="900" fill="#04070A"/><rect width="1600" height="900" fill="url(#r${tono})"/>
  <text x="1560" y="40" text-anchor="end" font-family="${MO}" font-size="16" letter-spacing="3" fill="#5E7079">EJEMPLO</text>`;
};
const sub = (t) => `<rect x="300" y="806" width="1000" height="58" rx="12" fill="rgba(4,7,10,.82)"/>
  <text x="800" y="845" text-anchor="middle" font-family="${F}" font-size="30" font-weight="600" fill="#EDF3F2">${t}</text>`;
function producto(x, y, w, h, c, tipo = 0) {
  if (tipo === 1) { const cx = x + w / 2;
    return `<rect x="${cx - w * .17}" y="${y}" width="${w * .34}" height="${h * .2}" rx="3" fill="${c}" style="filter:brightness(.8)"/>
      <rect x="${x + w * .1}" y="${y + h * .18}" width="${w * .8}" height="${h * .82}" rx="${w * .2}" fill="${c}"/>
      <rect x="${x + w * .1}" y="${y + h * .45}" width="${w * .8}" height="${h * .22}" fill="#fff" opacity=".85"/>`; }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${c}"/><rect x="${x}" y="${y}" width="${w}" height="${h * .22}" rx="4" fill="#000" opacity=".18"/>
    <circle cx="${x + w / 2}" cy="${y + h * .55}" r="${Math.min(w, h) * .2}" fill="#fff" opacity=".85"/>`;
}
function estanteFrente(x, y, w, h, n, contenido, { cabecera = "", colorCab = "#26333D", textoCab = "#9DAEB6" } = {}) {
  const cab = 56, base = 30, filaH = (h - cab - base) / n;
  let s = `<rect x="${x - 14}" y="${y}" width="${w + 28}" height="${h}" rx="8" fill="#1B262E"/><rect x="${x}" y="${y + cab}" width="${w}" height="${h - cab - base}" fill="#0E151B"/>
    <rect x="${x - 14}" y="${y}" width="${w + 28}" height="${cab}" rx="8" fill="${colorCab}"/>
    <text x="${x + w / 2}" y="${y + 37}" text-anchor="middle" font-family="${F}" font-size="24" font-weight="800" letter-spacing="2" fill="${textoCab}">${cabecera}</text>`;
  for (let i = 0; i < n; i++) { const fy = y + cab + i * filaH; s += contenido(i, x, fy, w, filaH) + `<rect x="${x - 6}" y="${fy + filaH - 12}" width="${w + 12}" height="12" fill="#3A4A55"/>`; }
  return s;
}
const isoF = (ox, oy, tw, th, tz) => (x, y, z) => [ox + (x - y) * tw, oy + (x + y) * th - z * tz];
const P = (a) => a.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
function caja(iso, x, y, l, a, h, col, op = 1) {
  const top = [iso(x, y, h), iso(x + l, y, h), iso(x + l, y + a, h), iso(x, y + a, h)];
  const izq = [iso(x, y + a, 0), iso(x + l, y + a, 0), iso(x + l, y + a, h), iso(x, y + a, h)];
  const der = [iso(x + l, y, 0), iso(x + l, y + a, 0), iso(x + l, y + a, h), iso(x + l, y, h)];
  return `<g opacity="${op}"><polygon points="${P(der)}" fill="${col}" style="filter:brightness(.62)"/><polygon points="${P(izq)}" fill="${col}" style="filter:brightness(.82)"/><polygon points="${P(top)}" fill="${col}"/></g>`;
}
function caraIzq(iso, x, y, l, a, h, W, H) {
  const o = iso(x, y + a, h), u = iso(x + l, y + a, h), v = iso(x, y + a, 0);
  return `matrix(${(u[0] - o[0]) / W},${(u[1] - o[1]) / W},${(v[0] - o[0]) / H},${(v[1] - o[1]) / H},${o[0]},${o[1]})`;
}
const C = { libre: "#00BE86", parte: "#F5A524", tomado: "#F4544E", casa: "#4A5C68" };
function tiendaMini(iso, foco, focoColor) {
  const M = [["GON-01", 1, 1, 6, 1, 1.4, "casa"], ["GON-04", 1, 3.4, 6, 1, 1.4, "parte"], ["PUN-01", 7.4, 1, 1, 1, 1.4, "tomado"], ["PUN-03", 7.4, 3.4, 1, 1, 1.4, "libre"],
    ["GON-06", 1, 5.8, 6, 1, 1.4, "tomado"], ["EXP-02", 1, 8.2, 2.4, 1.4, .9, "libre"], ["BEB-01", 9.6, 1, 1.2, 6, 2.2, "tomado"], ["CAJ", 4.6, 8.2, 4, 1, .7, "casa"]];
  let s = `<polygon points="${P([iso(0, 0, 0), iso(12, 0, 0), iso(12, 10.5, 0), iso(0, 10.5, 0)])}" fill="#101820" stroke="rgba(255,255,255,.12)"/>`;
  for (const [id, x, y, l, a, h, c] of [...M].sort((p, q) => p[1] + p[2] - q[1] - q[2])) s += caja(iso, x, y, l, a, h, id === foco ? focoColor : C[c], id === foco ? 1 : .35);
  return s;
}

// ================= PERSONAS =================
// Coordenadas locales mirando a la derecha; el origen es la cadera.
const GENTE = {
  vendedora: { piel: "#C68B65", sombra: "#A56E4C", pelo: "#20150F", peinado: "mono", saco: "#22304D", sacoS: "#18233A", camisa: "#EDF3F2", pantalon: "#151C2B", zapato: "#0B0F14", carne: true },
  proveedor: { piel: "#E6B994", sombra: "#C7946D", pelo: "#5A3B22", peinado: "corto", barba: true, saco: "#3A8FD0", sacoS: "#2C72A8", manga: "corta", pantalon: "#7D6B4E", zapato: "#3B2A1C" },
  compradora: { piel: "#8D5B3E", sombra: "#6E4430", pelo: "#171010", peinado: "rizos", saco: "#2FA57A", sacoS: "#22825F", pantalon: "#2B3A52", zapato: "#151C2B", cesta: true },
};
const BRAZOS = {
  mesa: { del: [[12, -172], [40, -95], [128, -84]], atras: [[-8, -172], [0, -98], [82, -86]] },
  mano: { del: [[14, -172], [46, -98], [112, -84]], atras: [[-10, -172], [-22, -22]] },
  tomar: { del: [[14, -172], [84, -156], [158, -168]], atras: [[-10, -172], [-26, -26]] },
};
const linea = (pts, w, col, extra = "") => `<path d="M ${pts.map((p) => p.join(" ")).join(" L ")}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

// k(clave, colorNormal) decide el color según el estilo; det = dibujar detalles de la cara
function figura(g, { pose = "sentada", brazo = "mesa", puntos = null, lleva = false }, k, det) {
  const b = puntos || BRAZOS[brazo];
  let s = "";
  // piernas
  if (pose === "sentada") {
    s += linea([[-22, 4], [116, 10], [124, 168]], 40, k("pantalonS", g.pantalon, .8));
    s += `<ellipse cx="146" cy="180" rx="30" ry="11" fill="${k("zapato", g.zapato)}"/>`;
    s += linea([[-8, 4], [132, 14], [140, 168]], 44, k("pantalon", g.pantalon));
    s += `<ellipse cx="164" cy="182" rx="32" ry="12" fill="${k("zapato", g.zapato)}"/>`;
  } else {
    s += linea([[-14, 6], [-22, 230]], 40, k("pantalonS", g.pantalon, .8));
    s += `<ellipse cx="-8" cy="242" rx="30" ry="11" fill="${k("zapato", g.zapato)}"/>`;
    s += linea([[10, 6], [24, 230]], 42, k("pantalon", g.pantalon));
    s += `<ellipse cx="40" cy="242" rx="31" ry="12" fill="${k("zapato", g.zapato)}"/>`;
  }
  // brazo de atrás
  s += linea(b.atras, 28, k("sacoS", g.sacoS));
  const ha = b.atras[b.atras.length - 1];
  s += `<circle cx="${ha[0]}" cy="${ha[1]}" r="12" fill="${k("sombra", g.sombra)}"/>`;
  if (g.cesta && pose === "pie") s += `<path d="M ${ha[0] - 40} ${ha[1] + 4} Q ${ha[0]} ${ha[1] - 50} ${ha[0] + 40} ${ha[1] + 4}" stroke="${k("cesta", "#B83A30")}" stroke-width="6" fill="none"/>
      <path d="M ${ha[0] - 46} ${ha[1] + 4} L ${ha[0] + 46} ${ha[1] + 4} L ${ha[0] + 36} ${ha[1] + 58} L ${ha[0] - 36} ${ha[1] + 58} Z" fill="${k("cesta", "#E8574A")}"/>
      ${det ? `<path d="M ${ha[0] - 30} ${ha[1] + 22} L ${ha[0] + 30} ${ha[1] + 22} M ${ha[0] - 26} ${ha[1] + 40} L ${ha[0] + 26} ${ha[1] + 40}" stroke="#B83A30" stroke-width="3"/>` : ""}`;
  // torso
  s += `<path d="M -46 14 C -56 -70 -52 -152 -26 -188 Q 4 -202 32 -188 C 56 -150 58 -70 48 14 Z" fill="${k("saco", g.saco)}"/>`;
  if (det) {
    if (g.camisa) s += `<path d="M -4 -194 L 14 -146 L 30 -190 Z" fill="${g.camisa}"/><path d="M -4 -194 L 12 -132 L 4 -110" stroke="${g.sacoS}" stroke-width="3" fill="none"/>`;
    else s += `<path d="M -6 -194 Q 12 -176 30 -192" stroke="${g.sacoS}" stroke-width="5" fill="none"/>`;
    s += `<path d="M -40 6 L 44 6" stroke="${g.sacoS}" stroke-width="4"/>`;
    if (g.carne) s += `<path d="M 4 -192 L 20 -122" stroke="#FFD028" stroke-width="4"/><rect x="10" y="-124" width="22" height="28" rx="3" fill="#F2F5F3"/><rect x="10" y="-124" width="22" height="8" rx="3" fill="#FFD028"/>`;
  }
  // cuello y cabeza
  s += `<rect x="-6" y="-224" width="22" height="36" fill="${k("sombra", g.sombra)}"/>`;
  const cx = 8, cy = -258;
  if (g.peinado === "rizos") for (const [dx, dy, r] of [[-30, -6, 18], [-22, -30, 19], [-2, -42, 19], [22, -40, 17], [38, -28, 14], [-36, 16, 16], [-30, 34, 14]]) s += `<circle cx="${cx + dx}" cy="${cy + dy}" r="${r}" fill="${k("pelo", g.pelo)}"/>`;
  if (g.peinado === "mono") s += `<circle cx="${cx - 34}" cy="${cy - 32}" r="17" fill="${k("pelo", g.pelo)}"/>`;
  s += `<ellipse cx="${cx}" cy="${cy}" rx="35" ry="40" fill="${k("piel", g.piel)}"/>
    <path d="M ${cx + 30} ${cy - 10} L ${cx + 45} ${cy + 8} L ${cx + 31} ${cy + 12} Z" fill="${k("piel", g.piel)}"/>
    <path d="M ${cx + 8} ${cy + 30} Q ${cx + 22} ${cy + 44} ${cx + 32} ${cy + 26}" fill="${k("piel", g.piel)}"/>`;
  if (g.barba) s += `<path d="M ${cx - 14} ${cy + 4} C ${cx - 12} ${cy + 40} ${cx + 18} ${cy + 50} ${cx + 34} ${cy + 26} L ${cx + 33} ${cy + 18} C ${cx + 22} ${cy + 26} ${cx + 8} ${cy + 22} ${cx + 2} ${cy + 10} Z" fill="${k("pelo", g.pelo)}"/>`;
  if (g.peinado === "mono") s += `<path d="M ${cx - 36} ${cy + 12} C ${cx - 44} ${cy - 38} ${cx + 6} ${cy - 58} ${cx + 38} ${cy - 18} C ${cx + 24} ${cy - 26} ${cx + 10} ${cy - 22} ${cx + 2} ${cy - 12} C ${cx - 6} ${cy - 2} ${cx - 12} ${cy + 6} ${cx - 16} ${cy + 18} C ${cx - 24} ${cy + 28} ${cx - 32} ${cy + 24} ${cx - 36} ${cy + 12} Z" fill="${k("pelo", g.pelo)}"/>`;
  if (g.peinado === "corto") s += `<path d="M ${cx - 36} ${cy + 6} C ${cx - 42} ${cy - 42} ${cx + 10} ${cy - 58} ${cx + 38} ${cy - 22} L ${cx + 36} ${cy - 16} C ${cx + 22} ${cy - 24} ${cx + 8} ${cy - 22} ${cx + 2} ${cy - 10} C ${cx - 4} ${cy} ${cx - 10} ${cy + 6} ${cx - 16} ${cy + 12} C ${cx - 24} ${cy + 20} ${cx - 32} ${cy + 18} ${cx - 36} ${cy + 6} Z" fill="${k("pelo", g.pelo)}"/>`;
  if (g.peinado === "rizos") s += `<path d="M ${cx - 34} ${cy + 4} C ${cx - 40} ${cy - 40} ${cx + 10} ${cy - 56} ${cx + 36} ${cy - 22} C ${cx + 20} ${cy - 22} ${cx + 4} ${cy - 18} ${cx - 4} ${cy - 4} C ${cx - 10} ${cy + 6} ${cx - 16} ${cy + 14} ${cx - 22} ${cy + 18} Z" fill="${k("pelo", g.pelo)}"/>`;
  s += `<ellipse cx="${cx - 6}" cy="${cy + 4}" rx="7" ry="10" fill="${k("sombra", g.sombra)}"/>`;
  if (det) s += `<ellipse cx="${cx + 22}" cy="${cy - 4}" rx="3.4" ry="4.4" fill="#17110D"/>
    <path d="M ${cx + 14} ${cy - 16} Q ${cx + 22} ${cy - 21} ${cx + 31} ${cy - 16}" stroke="${g.pelo}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M ${cx + 22} ${cy + 22} Q ${cx + 28} ${cy + 26} ${cx + 34} ${cy + 20}" stroke="${g.barba ? "#E9C3A3" : "#7A3E2E"}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <circle cx="${cx + 14}" cy="${cy + 12}" r="7" fill="#E0705A" opacity=".18"/>`;
  // brazo de adelante
  const [h0, h1, h2] = b.del;
  if (g.manga === "corta") { s += linea([h0, [(h0[0] + h1[0]) / 2, (h0[1] + h1[1]) / 2]], 32, k("saco", g.saco)) + linea([[(h0[0] + h1[0]) / 2, (h0[1] + h1[1]) / 2], h1, h2], 24, k("piel", g.piel)); }
  else s += linea([h0, h1, h2], 30, k("saco", g.saco)) + (det ? `<circle cx="${h2[0] - 8}" cy="${h2[1]}" r="16" fill="${g.sacoS}"/>` : "");
  if (lleva) s += `<rect x="${h2[0] - 4}" y="${h2[1] - 40}" width="44" height="64" rx="4" fill="${k("prod", "#D9772F")}"/>${det ? `<circle cx="${h2[0] + 18}" cy="${h2[1] - 4}" r="9" fill="#fff" opacity=".85"/>` : ""}`;
  s += `<ellipse cx="${h2[0] + 4}" cy="${h2[1]}" rx="15" ry="12" fill="${k("piel", g.piel)}"/>`;
  return s;
}
function silla(k) {
  return `<rect x="-90" y="-150" width="18" height="168" rx="6" fill="${k("silla", "#2A3740")}"/><rect x="-90" y="14" width="146" height="14" rx="5" fill="${k("silla", "#2A3740")}"/>
    ${linea([[-80, 28], [-84, 186]], 8, k("silla", "#2A3740"))}${linea([[46, 28], [50, 186]], 8, k("silla", "#2A3740"))}`;
}
// Pone una figura en el mundo, con o sin contraluz
function persona(estilo, quien, x, y, { mira = 1, pose = "sentada", brazo = "mesa", conSilla = false, puntos = null, lleva = false, rot = 0 } = {}) {
  const g = GENTE[quien], tr = `translate(${x},${y}) scale(${mira},1)`;
  const dib = (k, det) => (conSilla ? silla(k) : "") + `<g transform="rotate(${rot})">` + figura(g, { pose, brazo, puntos, lleva }, k, det) + `</g>`;
  if (estilo === "A") {
    const k = (clave, col, luz) => (luz ? `color-mix(in srgb, ${col} ${luz * 100}%, black)` : col);
    return `<g transform="${tr}">${dib(k, true)}</g>`;
  }
  const rim = () => "#FFD028";
  const osc = (clave) => (clave === "prod" ? "#D9772F" : clave === "cesta" ? "#7A2620" : clave === "silla" ? "#0E151B" : "#131C23");
  return `<g transform="${tr}"><g transform="translate(5,-3)" filter="url(#halo)" opacity=".95">${dib(rim, false)}</g><g transform="translate(3,-2)">${dib(rim, false)}</g>${dib(osc, false)}</g>`;
}


export { F, MO, producto, estanteFrente, isoF, P, caja, GENTE, BRAZOS, figura, persona, linea };
