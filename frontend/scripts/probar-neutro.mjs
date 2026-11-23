/**
 * El interior de la app va en ESPAÑOL NEUTRO (decisión del dueño, 2026-11-23):
 * de «tú», sin voseo («Tocá», «podés», «avisale») y sin regionalismos («acá»,
 * «plata»). Hasta ese día el interior iba en voseo y sólo lo público en
 * neutro; el cambio pasó ~900 textos de una vez y esta prueba es la que evita
 * que vuelvan de a uno.
 *
 *   npm run probar:neutro
 *
 * Mira los TEXTOS de `src/` —cadenas, plantillas y texto JSX, leídos con el
 * compilador de TypeScript—, nunca los comentarios: el código se sigue
 * comentando como siempre. Las listas (qué palabras con tilde final son
 * legítimas, qué formas con pronombre pegado son voseo) están en
 * `casos/neutro.json`, que también corre el backend
 * (`tests/test_espanol_neutro.py`). Lo público (`src/publico/contenido`) lo
 * vigila `probar-sitio.mjs` sobre el HTML ya generado; la política
 * (`src/legal`) no es de esta prueba.
 */
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const src = join(aqui, "..", "src");
const R = JSON.parse(readFileSync(join(aqui, "casos", "neutro.json"), "utf8"));

const LETRA = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ";
const PALABRA = new RegExp(`(?<![${LETRA}_])[${LETRA}]+(?![${LETRA}_])`, "g");
const CON_TILDE = /[áéí](?:te|me|lo|la|los|las|le|les|nos|selo|sela|selos|selas)?$|[áéí]s$/;
const permitidas = new Set(R.permitidas);
const pegadas = new Set(R.pegadas);
const sueltas = new Set(R.sueltas);
const regionales = R.regionales.map((r) => [r, new RegExp(`(?<![${LETRA}_/.-])${r.replace(/ /g, "\\s+")}(?![${LETRA}_/-])`, "i")]);

/** Lo que un texto tiene de voseo o de regionalismo. Exportable a mano: es la
 *  misma regla que `tests/test_espanol_neutro.py`. */
export function faltas(texto) {
  const malas = [];
  for (const [w] of texto.matchAll(PALABRA)) {
    const p = w.toLowerCase();
    if (permitidas.has(p)) continue;
    if (sueltas.has(p) || pegadas.has(p) || CON_TILDE.test(p)) malas.push(w);
  }
  // Un regionalismo sólo cuenta en una frase: "plata" a secas es una clave.
  if (/\s/.test(texto)) for (const [r, patron] of regionales) if (patron.test(texto) && !malas.some((m) => m.toLowerCase() === r)) malas.push(r);
  return malas;
}

const archivos = [];
(function andar(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (!/[\\/](publico[\\/]contenido|legal)$/.test(p)) andar(p); }
    else if (/\.tsx?$/.test(n) && !n.endsWith(".d.ts")) archivos.push(p);
  }
})(src);

const K = ts.SyntaxKind;
const DE_TEXTO = new Set([K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail, K.JsxText]);
const hallazgos = [];
let textos = 0;
for (const ruta of archivos) {
  const codigo = readFileSync(ruta, "utf8");
  const sf = ts.createSourceFile(ruta, codigo, ts.ScriptTarget.Latest, true, ruta.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function ver(n) {
    if (DE_TEXTO.has(n.kind)) {
      textos++;
      const malas = faltas(n.getText(sf));
      if (malas.length) {
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
        hallazgos.push(`${relative(join(aqui, ".."), ruta)}:${line + 1}  ${[...new Set(malas)].join(", ")}`);
      }
    }
    ts.forEachChild(n, ver);
  })(sf);
}

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

console.log("español neutro · los textos del interior de la app");

prueba("la regla distingue el voseo de lo que sólo termina en tilde", () => {
  assert.deepEqual(faltas("Tocá el espacio y avisale a quien administra."), ["Tocá", "avisale"]);
  assert.deepEqual(faltas("Si querés, pedíselo a vos mismo."), ["querés", "pedíselo", "vos"]);
  assert.deepEqual(faltas("Toca el espacio y avísale a quien administra. Lo monté así; está más allá."), []);
  assert.deepEqual(faltas("Tu trabajo sigue acá y es plata que entra."), ["acá", "plata"]);
  assert.deepEqual(faltas("plata"), [], "una clave de una sola palabra no es un texto");
});

prueba(`ningún texto de src/ está en voseo ni usa regionalismos (${archivos.length} archivos)`, () => {
  assert.ok(textos > 20000, `se leyeron muy pocos textos (${textos}): la prueba no está mirando src/`);
  assert.deepEqual(hallazgos, [],
    "quedó voseo o un regionalismo. Si la palabra es legítima (un futuro, un pasado en primera persona, " +
    "un nombre propio), va en `permitidas` de scripts/casos/neutro.json:\n         " + hallazgos.join("\n         "));
});

console.log(`\n${hechas} pruebas de español neutro${process.exitCode ? ", hay fallas." : ""}`);
