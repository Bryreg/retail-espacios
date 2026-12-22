/**
 * Escribe `src/diseno-generado.css`: lo que la app tiene escrito a mano fuera
 * de la escala del sistema de diseño (etapa 2 del rediseño, `tokens.md`), y
 * su valor en la escala, SÓLO con `html[data-diseno="nuevo"]`.
 *
 *   node scripts/generar-diseno.mjs           (escribe)
 *   node scripts/generar-diseno.mjs --revisar (falla si el archivo no está al día)
 *
 * Lee cada `.css` de `src/` (menos la portada, las páginas públicas y las dos
 * capas del diseño nuevo) y los `fontSize` de los `.tsx`:
 *
 *  · una regla con `font-size: Npx` fuera de las 7 medidas (12, 13, 14, 16, 20,
 *    24, 32) se repite con el prefijo y la medida de la escala más cercana
 *    (nunca menos de 12), dentro de su `@media` si estaba en una;
 *  · un `fontSize` en línea (`style={{ fontSize: 11.5 }}`) se alcanza por el
 *    atributo `style` (`[style*="font-size: 11.5px"]`), con `!important`
 *    porque el estilo en línea gana a cualquier regla;
 *  · una altura de botón escrita a mano (`height` en una regla de botón o en
 *    línea en un `<button>`) va a 32, 40 o 48;
 *  · lo que lleva sombra en una regla que no es una capa (diálogo, menú,
 *    desplegable, aviso) la pierde.
 *
 * Apagado el interruptor, nada de esto aplica.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const src = join(raiz, "src");
const SALIDA = join(src, "diseno-generado.css");
const PREFIJO = 'html[data-diseno="nuevo"]';

export const ESCALA = [12, 13, 14, 16, 20, 24, 32];
export const BOTONES = [32, 40, 48];

/** La medida de la escala para un tamaño escrito a mano. Empates hacia arriba
 *  salvo 15 (botones y campos son de 14) y 18/28 (hacia abajo, para no
 *  agrandar una tarjeta medida). */
export function aLaEscala(px) {
  if (px <= 12) return 12;
  if (px === 15) return 14;
  if (px === 18) return 16;
  if (px === 28) return 24;
  let mejor = ESCALA[0];
  for (const e of ESCALA) if (Math.abs(e - px) < Math.abs(mejor - px) || (Math.abs(e - px) === Math.abs(mejor - px) && e > mejor)) mejor = e;
  return mejor;
}

/** La altura de botón para una escrita a mano: ≤ 36 va a 32, ≤ 44 a 40, el
 *  resto a 48. */
export function aBoton(px) {
  if (px <= 36) return 32;
  if (px <= 44) return 40;
  return 48;
}

const NO_SE_LEEN = new Set(["diseno.css", "diseno-generado.css", "landing.css"]);
function archivos(dir, ext) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n === "Landing" || n === "publico" || n === "Estructura") continue;
      out.push(...archivos(p, ext));
    } else if (n.endsWith(ext) && !NO_SE_LEEN.has(n)) out.push(p);
  }
  return out.sort();
}

const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "");

/** Las reglas de un CSS, con los @media/@supports que las envuelven. Ignora
 *  @keyframes y @font-face. */
function reglas(css) {
  const out = [];
  const pila = [];
  let i = 0, inicio = 0;
  const t = sinComentarios(css);
  while (i < t.length) {
    const c = t[i];
    if (c === "{") {
      const prelude = t.slice(inicio, i).trim();
      if (prelude.startsWith("@")) {
        pila.push({ at: prelude, saltar: /^@(keyframes|-webkit-keyframes|font-face|page)/.test(prelude) });
        inicio = i + 1;
      } else {
        const fin = t.indexOf("}", i);
        const cuerpo = t.slice(i + 1, fin);
        if (!pila.some((p) => p.saltar)) out.push({ selector: prelude, cuerpo, ats: pila.map((p) => p.at) });
        i = fin;
        inicio = fin + 1;
      }
    } else if (c === "}") {
      pila.pop();
      inicio = i + 1;
    } else if (c === ";" && pila.length >= 0) {
      // Una sentencia suelta (@import): se descarta.
      const prelude = t.slice(inicio, i).trim();
      if (prelude.startsWith("@")) inicio = i + 1;
    }
    i++;
  }
  return out;
}

/** El selector, colgado del diseño nuevo. `html…` y `:root` reciben el
 *  atributo en el mismo `html`. */
function conPrefijo(selector) {
  return selector.split(/,(?![^()]*\))/).map((s) => {
    const x = s.trim();
    if (/^:root\b/.test(x)) return x.replace(/^:root/, PREFIJO);
    if (/^html\b/.test(x)) return x.replace(/^html/, PREFIJO);
    return `${PREFIJO} ${x}`;
  }).join(",\n");
}

const ES_BOTON = /(button|\bbtn|boton|-btn\b|\.btn-|\.sec\b|chip|accion|atajo|filtro|\.pieza|-pin\b|pestana|\.seg\b|-seg\b|toggle|opcion|\.ir\b|-ir\b|cerrar)/i;
const ES_CAPA = /(modal|dialog|dialogo|menu|desplegable|popover|tooltip|globo|aviso|toast|capa|cajon|buscador|ayuda|flotante|cartel|tip\b|hint|ajustes|chat|visor|ventana|hoja|lista-opciones|sugerencias)/i;

/** ¿Es una sombra de ELEVACIÓN (lo que el sistema quita en lo apoyado)? Un
 *  anillo (`0 0 0 2px …`), una sombra interior o un token ya resuelto no. */
function esElevacion(valor) {
  const v = valor.trim();
  if (/^none|inset|var\(/.test(v)) return false;
  return v.split(/,(?![^()]*\))/).some((capa) => {
    const n = capa.trim().match(/-?[0-9.]+px|\b0\b/g) ?? [];
    const [x, y, blur] = n.map((z) => parseFloat(z));
    return (blur ?? 0) > 2 || Math.abs(y ?? 0) > 1 || Math.abs(x ?? 0) > 1;
  });
}

/** Un ámbar, oro u ocre (tono 36°–56°, saturado) y su reemplazo en la
 *  familia de «vendido en parte» de `tokens.md`, según qué tan claro es: el
 *  texto (#9A4A0F), el relleno (#DD6B20), el borde (#F0BC98) o el tinte
 *  (#FCEFE6). `null` si no es ámbar. */
export function naranjaDe(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return null;
  const sat = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 36 || h > 56 || sat <= 0.4 || l <= 0.15 || l >= 0.95) return null;
  if (l < 0.35) return "#9A4A0F";
  if (l < 0.62) return "#DD6B20";
  if (l < 0.82) return "#F0BC98";
  return "#FCEFE6";
}

export function generar() {
  const bloques = [];
  const usados = new Map();
  for (const p of archivos(src, ".css")) {
    const nombre = relative(src, p);
    const lineas = [];
    for (const r of reglas(readFileSync(p, "utf8"))) {
      const decl = [];
      const fs = /(?:^|;)\s*font-size:\s*([0-9.]+)px\s*(!important)?/.exec(r.cuerpo);
      if (fs) {
        const px = Number(fs[1]);
        const nuevo = aLaEscala(px);
        if (nuevo !== px) decl.push(`font-size: ${nuevo}px`);
      }
      if (ES_BOTON.test(r.selector)) {
        const h = /(?:^|;)\s*(min-)?height:\s*([0-9.]+)px/.exec(r.cuerpo);
        if (h) {
          const px = Number(h[2]);
          if (px >= 24 && px <= 56 && !BOTONES.includes(px)) decl.push(`${h[1] ?? ""}height: ${aBoton(px)}px`);
        }
      }
      const sombra = /(?:^|;)\s*box-shadow:\s*([^;]+)/.exec(r.cuerpo);
      if (sombra && esElevacion(sombra[1]) && !ES_CAPA.test(r.selector) && !/:focus|\[aria-(pressed|current|selected)|:checked|\.activ|\[data-sel/.test(r.selector)) {
        decl.push("box-shadow: none");
      }
      // Sin mayúsculas espaciadas (tokens.md): el rótulo en minúscula, sin
      // tracking. El texto es el mismo; cambia cómo se dibuja.
      if (/(?:^|;)\s*text-transform:\s*uppercase/.test(r.cuerpo)) decl.push("text-transform: none", "letter-spacing: normal");
      // Un enlace de acción (tokens.md) va subrayado: lo que se escribía en
      // azul para decir «se toca» ahora es tinta, y lo dice la raya.
      if (/(?:^|;)\s*color:\s*var\(--signal-ink\)/.test(r.cuerpo) && /cursor:\s*pointer/.test(r.cuerpo)
        && !/text-decoration:\s*underline/.test(r.cuerpo)) decl.push("text-decoration: underline", "text-underline-offset: 3px");
      if (!/tema\.css$/.test(p)) {
        for (const m of r.cuerpo.matchAll(/(?:^|;)\s*([a-z-]+)\s*:\s*([^;]*#[0-9a-fA-F]{6}[^;]*)/g)) {
          const sinAmbar = m[2].replace(/#[0-9a-fA-F]{6}\b/g, (hex) => naranjaDe(hex) ?? hex);
          if (sinAmbar !== m[2]) decl.push(`${m[1]}: ${sinAmbar.trim()}`);
        }
      }
      if (!decl.length) continue;
      let regla = `${conPrefijo(r.selector)} { ${decl.join("; ")}; }`;
      for (const at of [...r.ats].reverse()) regla = `${at} {\n${regla}\n}`;
      lineas.push(regla);
    }
    if (lineas.length) bloques.push(`/* ${nombre} */\n${lineas.join("\n")}`);
  }

  // Lo escrito en línea en los .tsx.
  for (const p of archivos(src, ".tsx")) {
    const t = readFileSync(p, "utf8");
    for (const m of t.matchAll(/fontSize:\s*([0-9.]+)\b/g)) usados.set(Number(m[1]), true);
  }
  const enLinea = [...usados.keys()].filter((px) => aLaEscala(px) !== px).sort((a, b) => a - b);
  bloques.push(`/* Lo escrito en línea (fontSize en los .tsx) */\n${enLinea.map((px) =>
    `${PREFIJO} [style*="font-size: ${px}px"] { font-size: ${aLaEscala(px)}px !important; }`).join("\n")}`);
  bloques.push(`/* Las mayúsculas espaciadas escritas en línea */\n${PREFIJO} [style*="text-transform: uppercase"] { text-transform: none !important; letter-spacing: normal !important; }`);
  bloques.push(`/* Los enlaces escritos en línea con el color de la señal */\n${PREFIJO} :is(a, button)[style*="color: var(--signal-ink)"] { text-decoration: underline; text-underline-offset: 3px; }`);
  const alturas = [];
  for (const p of archivos(src, ".tsx")) {
    const t = readFileSync(p, "utf8");
    for (const m of t.matchAll(/\bheight:\s*([0-9.]+)\b/g)) alturas.push(Number(m[1]));
  }
  const deBoton = [...new Set(alturas)].filter((px) => px >= 24 && px <= 56 && !BOTONES.includes(px)).sort((a, b) => a - b);
  bloques.push(`/* Las alturas escritas en línea en un botón */\n${deBoton.map((px) =>
    `${PREFIJO} button[style^="height: ${px}px"], ${PREFIJO} button[style*="; height: ${px}px"] { height: ${aBoton(px)}px !important; }`).join("\n")}`);

  return `/* =========================================================================
   LO ESCRIBE scripts/generar-diseno.mjs — no se edita a mano.
   Sólo con ${PREFIJO} (etapa 2 del rediseño): lo escrito a mano fuera de la
   escala de tokens.md, llevado a la escala. Ver la cabecera del script.
   ========================================================================= */

${bloques.join("\n\n")}
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const texto = generar();
  if (process.argv.includes("--revisar")) {
    const hoy = readFileSync(SALIDA, "utf8");
    if (hoy !== texto) {
      console.error("src/diseno-generado.css no está al día: corre `node scripts/generar-diseno.mjs`.");
      process.exit(1);
    }
    console.log("src/diseno-generado.css al día.");
  } else {
    writeFileSync(SALIDA, texto);
    console.log(`escrito ${relative(raiz, SALIDA)} (${texto.split("\n").length} líneas)`);
  }
}
