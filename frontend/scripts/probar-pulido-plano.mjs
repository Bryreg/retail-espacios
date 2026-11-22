/**
 * Pulido para producción, frente B: Plano de la sede, 3D, Mis muebles,
 * Planogramas y Ajustes (2026-11-22).
 *   node scripts/probar-pulido-plano.mjs
 *
 *  · Las tarifas se escriben en pesos: «250.000» es doscientos cincuenta mil,
 *    nunca 250 (el punto no es decimal), y ningún campo de plata de Ajustes ni
 *    del plano es `type=number`.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (...p) => readFileSync(join(raiz, "src", ...p), "utf8");
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");

async function cargar(entrada) {
  const salida = join(mkdtempSync(join(tmpdir(), "pp-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
    external: ["react", "react-dom", "react-router-dom", "lucide-react", "zustand", "zustand/*", "axios"],
    loader: { ".css": "empty", ".json": "json" },
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}

let fallas = 0, n = 0;
async function prueba(nombre, fn) {
  n++;
  try { await fn(); console.log(`  ok   ${nombre}`); }
  catch (e) { fallas++; console.log(`  FALLA ${nombre}\n         ${e.message.split("\n").join("\n         ")}`); }
}

console.log("Pulido del plano, el 3D, los planogramas y Ajustes");

const P = await cargar("utils/pesosTecleados.ts");

await prueba("tarifas: «250.000», «$450.000», «450000» y «450,000» son miles de pesos", () => {
  const v = (t) => P.leerPesos(t).valor;
  assert.equal(v("250.000"), 250000);
  assert.equal(v("$450.000"), 450000);
  assert.equal(v("$ 450.000"), 450000);
  assert.equal(v("450000"), 450000);
  assert.equal(v("450,000"), 450000);
  assert.equal(v("1.800.000"), 1800000);
  assert.equal(v("1.800.000,50"), 1800000);
  assert.equal(v(""), 0);
  assert.equal(v("   "), 0);
});

await prueba("tarifas: el punto nunca es decimal («250.00», «4.5» no se entienden y no se guardan)", () => {
  for (const t of ["250.00", "4.5", "250.", "1.80.000", "abc", "450,000,50", "1.000,000"]) {
    const l = P.leerPesos(t);
    assert.equal(l.valor, null, t);
    assert.match(l.error, /en pesos/, t);
  }
  assert.equal(P.textoDePesos(450000), "450.000");
  assert.equal(P.textoDePesos(0), "");
});

await prueba("ningún campo de plata de Ajustes ni del plano es type=number", () => {
  const rates = sinComentarios(leer("components/RatesModal/RatesModal.tsx"));
  assert.doesNotMatch(rates, /type="number"/);
  assert.match(rates, /<CampoDePesos/);
  assert.doesNotMatch(rates, /estaciones/);
  const campo = sinComentarios(leer("components/CampoDePesos.tsx"));
  assert.match(campo, /leerPesos\(/);
  assert.match(campo, /inputMode="numeric"/);
});

const PG = await cargar("utils/planograma.ts");

await prueba("Caras: una cara vendida entera no está «sin repartir» ni sale en «Lo libre»", () => {
  const caras = [
    { codigo: "PUN-01", comercializable: true, estado: "sin_repartir", vendida_hasta: "2026-11-30" },
    { codigo: "PUN-03", comercializable: true, estado: "sin_repartir", vendida_hasta: null },
    { codigo: "GON-12", comercializable: false, estado: "sin_repartir", vendida_hasta: null },
    // Ya repartida antes de venderse: se sigue mostrando como está.
    { codigo: "PUN-09", comercializable: true, estado: "lista", vendida_hasta: "2026-12-31" },
  ];
  assert.deepEqual(PG.filtrarCaras(caras, "lo_libre").map((c) => c.codigo), ["PUN-03", "PUN-09"]);
  assert.deepEqual(PG.filtrarCaras(caras, "todas").map((c) => c.codigo), ["PUN-01", "PUN-03", "GON-12", "PUN-09"]);
  assert.equal(PG.contarCaras(caras).sinRepartir, 2);
  assert.equal(PG.sinLugarHoy(caras[0]), true);
  assert.equal(PG.sinLugarHoy(caras[3]), false);
});

await prueba("Caras y la ficha abren el MISMO editor para una cara por porcentaje", () => {
  const caras = sinComentarios(leer("pages/CarasDeLaSede.tsx"));
  assert.match(caras, /useAbrirEnDistribucion\(\)/);
  assert.match(caras, /c\.por_participacion && isAdmin \?/);
  assert.match(caras, /!vendida && \(puede/);
  const bloque = sinComentarios(leer("components/Planograma/BloqueDeLaCara.tsx"));
  assert.match(bloque, /resumen\?\.vendidas/);
  assert.match(bloque, /Vendida entera hasta el/);
});

console.log(`\n${n} pruebas · ${fallas ? `${fallas} FALLA(N)` : "pulido del plano"}`);
process.exit(fallas ? 1 : 0);
