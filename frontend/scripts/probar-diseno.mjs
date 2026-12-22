/**
 * Pruebas de la etapa 2 del rediseño: el sistema de diseño (`tokens.md`) en
 * toda la app, detrás de «Probar el diseño nuevo».
 *   npm run probar:diseno
 *
 *  · Apagado no aplica nada: cada regla de `diseno.css` y `diseno-generado.css`
 *    cuelga de `html[data-diseno="nuevo"]`, y la marca la pone sólo el armazón
 *    (nunca la portada, el enlace de montaje ni la guía).
 *  · `diseno-generado.css` está al día con el CSS y los `.tsx` de la app.
 *  · La escala: 7 medidas de letra, 3 alturas de botón, ninguna letra menor
 *    de 12, y lo que se lleva a la escala va a la más cercana.
 *  · Sin ámbar, oro ni ocre en lo que pone el diseño nuevo, y los cuatro
 *    estados de `tokens.md`.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { aBoton, aLaEscala, generar, naranjaDe, ESCALA, BOTONES } from "./generar-diseno.mjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (...p) => readFileSync(join(raiz, ...p), "utf8");
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "");

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

/** Los selectores de un CSS (sin los @media/@supports, que no son reglas). */
function selectores(css) {
  const out = [];
  const t = sinComentarios(css);
  const re = /([^{}]+)\{/g;
  let m;
  while ((m = re.exec(t))) {
    const s = m[1].trim();
    if (s.startsWith("@")) continue;
    let nivel = 0, desde = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "(") nivel++;
      else if (s[i] === ")") nivel--;
      else if (s[i] === "," && nivel === 0) { out.push(s.slice(desde, i).trim()); desde = i + 1; }
    }
    out.push(s.slice(desde).trim());
  }
  return out;
}

console.log("\ndiseño · apagado no aplica nada");

prueba("cada regla de las dos capas cuelga de html[data-diseno=\"nuevo\"]", () => {
  for (const f of ["diseno.css", "diseno-generado.css"]) {
    const sueltos = selectores(leer("src", f)).filter((s) => !s.startsWith('html[data-diseno="nuevo"]'));
    assert.deepEqual(sueltos, [], `${f}: reglas que aplicarían con el interruptor apagado`);
  }
});

prueba("la marca la pone sólo el armazón, al dibujar, y la quita al salir; encender o apagar recarga", () => {
  const d = sinComentarios(leer("src", "pages", "Dashboard.tsx"));
  assert.match(d, /if \(nuevo\) document\.documentElement\.dataset\.diseno = "nuevo";\s*else delete document\.documentElement\.dataset\.diseno;/);
  assert.match(d, /useEffect\(\(\) => \(\) => \{ delete document\.documentElement\.dataset\.diseno; \}, \[\]\);/);
  assert.match(d, /ponerDisenoNuevo\(!disenoNuevo\);[\s\S]{0,300}window\.location\.reload\(\);/);
  assert.match(d, /import "\.\.\/diseno\.css";\s*import "\.\.\/diseno-generado\.css";/);
  // Nadie más pone la marca: ni la portada, ni el enlace de montaje, ni la guía.
  for (const f of [["App.tsx"], ["pages", "Montaje.tsx"], ["pages", "GuiaDeMontaje.tsx"], ["pages", "Landing", "Landing.tsx"]]) {
    assert.doesNotMatch(leer("src", ...f), /dataset\.diseno|data-diseno/, `${f.join("/")} toca la marca`);
  }
  // Lo que pinta con hex pregunta por la marca, no por el interruptor.
  assert.match(leer("src", "disenoActivo.ts"), /document\.documentElement\.dataset\.diseno === "nuevo"/);
});

prueba("diseno-generado.css está al día (si falla: node scripts/generar-diseno.mjs)", () => {
  assert.equal(leer("src", "diseno-generado.css"), generar());
});

console.log("\ndiseño · la escala");

prueba("7 medidas de letra y 3 alturas de botón; nada menor de 12", () => {
  assert.deepEqual(ESCALA, [12, 13, 14, 16, 20, 24, 32]);
  assert.deepEqual(BOTONES, [32, 40, 48]);
  for (let px = 8; px <= 34; px += 0.25) {
    const e = aLaEscala(px);
    assert.ok(ESCALA.includes(e), `${px} → ${e}`);
    assert.ok(e >= 12);
  }
  assert.deepEqual([9, 11.5, 12.5, 13.5, 15, 17.5, 18, 21, 22, 26, 28, 30].map(aLaEscala), [12, 12, 13, 14, 14, 16, 16, 20, 24, 24, 24, 32]);
  assert.deepEqual([24, 28, 30, 34, 36, 38, 42, 46, 52].map(aBoton), [32, 32, 32, 32, 32, 40, 40, 48, 48]);
});

prueba("los tokens de la app toman las medidas del sistema", () => {
  const c = leer("src", "diseno.css");
  const bloque = /html\[data-diseno="nuevo"\] \{([\s\S]*?)\n\}/.exec(c)[1];
  const t = Object.fromEntries([...bloque.matchAll(/--(t-[a-z0-9]+|lbl-px):\s*([0-9.]+)px/g)].map((m) => [m[1], Number(m[2])]));
  for (const [k, v] of Object.entries(t)) assert.ok(ESCALA.includes(v), `--${k}: ${v}px fuera de la escala`);
  for (const k of ["t-3xs", "t-2xs", "t-xs", "t-sm", "t-base", "t-md", "t-lg", "t-xl", "lbl-px"]) assert.ok(k in t, `falta --${k}`);
  assert.match(bloque, /--f-text: var\(--dn-plex\);/);
  assert.match(bloque, /--shadow-sm: none;/);
});

console.log("\ndiseño · los colores");

prueba("los cuatro estados de tokens.md, y el naranja en lugar del ámbar", () => {
  const c = leer("src", "diseno.css");
  for (const [n, rgb] of [["libre", "4 120 87"], ["ocupado", "180 35 24"], ["entra", "221 107 32"], ["entra-txt", "154 74 15"], ["reservado", "29 111 216"]]) {
    assert.match(c, new RegExp(`--${n}-rgb: ${rgb};`), `--${n}`);
  }
  const v = sinComentarios(leer("src", "pages", "DashboardView.tsx"));
  assert.match(v, /const RANGE_TOP_DISENO: Record<RangeAvailability, string> = \{\s*libre: "#047857",\s*parcial: "#DD6B20",\s*tomado: "#B42318",/);
});

prueba("un ámbar, oro u ocre se lleva a la familia de «vendido en parte»; lo demás no se toca", () => {
  assert.equal(naranjaDe("#CE8A0A"), "#DD6B20");
  assert.equal(naranjaDe("#8A5A06"), "#9A4A0F");
  assert.equal(naranjaDe("#ECD3A2"), "#F0BC98");
  assert.equal(naranjaDe("#F9F1E2"), "#FCEFE6");
  for (const x of ["#047857", "#B42318", "#1D6FD8", "#DD6B20", "#0F172A", "#FFFFFF"]) assert.equal(naranjaDe(x), null, x);
});

prueba("lo que pone el diseño nuevo no trae ámbar, oro ni ocre", () => {
  for (const f of ["diseno.css", "diseno-generado.css"]) {
    const t = sinComentarios(leer("src", f));
    const ambar = [...t.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0]).filter((h) => naranjaDe(h));
    assert.deepEqual(ambar, [], `${f}: ${ambar.join(", ")}`);
  }
});

prueba("cada estado con su forma: trama, guiones y relleno a medias en los dos planos y en la clave", () => {
  const v = leer("src", "pages", "DashboardView.tsx");
  assert.match(v, /data-forma="vendido"/);
  assert.match(v, /data-forma="apartado"/);
  assert.match(v, /data-forma="parte"/);
  assert.match(v, /data-forma=\{formaDelColor\(o\.c\) \?\? undefined\}/);
  const p = leer("src", "components", "FloorPlan2D", "FloorPlan2D.tsx");
  for (const f of ["vendido", "apartado", "parte"]) assert.match(p, new RegExp(`data-forma="${f}"`));
});

console.log(`\n${hechas} pruebas pasaron${process.exitCode ? " — HAY FALLAS" : ""}\n`);
