/**
 * El cobro por sede en la pantalla (2026-11-27): lo que se puede probar sin
 * navegador.
 *
 * · El 402 `X-Plan: sede` se reconoce (y no se confunde con el del plan gratis
 *   ni con el del estado de cuenta), con las sedes que faltan.
 * · Las fechas escritas para el cliente, con el mes calendario y el día 15.
 * · La línea de Contratos y Planogramas por rol: el dueño con los dos precios
 *   y «Agregar esta sede»; el administrador a quién pedírselo, sin montos; el
 *   trabajador, sin montos ni botón.
 * · «Sedes de tu plan»: el estado de cada sede, la próxima cuenta, el caso
 *   $ 0 y la frase de los planogramas.
 * · Contratos y Planogramas preguntan la sede ANTES de mandar.
 */
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (p) => readFileSync(join(raiz, p), "utf8");
let hechas = 0;
const prueba = async (n, fn) => {
  try { await fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message.split("\n").join("\n         ")); process.exitCode = 1; }
};

const salida = join(aqui, ".cobro-por-sede-bundle.mjs");
const paquete = await build({
  stdin: { contents: `
    export * as P from "./src/api/porElPlan.ts";
    export * as F from "./src/utils/cobroPorSede.ts";
    export { LineaDeSedeSinPagarDe } from "./src/components/Plan/PlanEnPantalla.tsx";
    export { SedesDeTuPlanDe, CuentaPorSedes } from "./src/components/suscripcion/SedesDeTuPlan.tsx";
  `, resolveDir: raiz, loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
  loader: { ".css": "empty" }, define: { "import.meta.env": "{}" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "axios", "firebase", "firebase/*", "zustand", "zustand/*"],
});
writeFileSync(salida, paquete.outputFiles[0].text);
let M;
try { M = await import(pathToFileURL(salida).href); } finally { rmSync(salida, { force: true }); }
const { createElement: h } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/ ([.:,)])/g, "$1").trim();

console.log("cobro por sede · el 402 y las fechas");

await prueba("el 402 `X-Plan: sede` trae las sedes que faltan y no es el del plan gratis ni el de la cobranza", () => {
  const con = (status, headers) => ({ response: { status, headers } });
  assert.deepEqual(M.P.sedesFueraDelPlan(con(402, { "x-plan": "sede", "x-plan-sede": "SUR,NORTE%202" })), ["SUR", "NORTE 2"]);
  assert.equal(M.P.sedesFueraDelPlan(con(402, { "x-plan": "gratis" })), null);
  assert.equal(M.P.sedesFueraDelPlan(con(402, { "x-estado-cuenta": "solo_lectura" })), null);
  assert.equal(M.P.sedesFueraDelPlan(con(409, { "x-plan": "sede", "x-plan-sede": "SUR" })), null);
  assert.equal(M.P.esPorElPlan(con(402, { "x-plan": "sede" })), false, "el diálogo del plan gratis no se abre por una sede");
});

await prueba("las fechas van escritas, con el mes calendario y el día 15", () => {
  assert.equal(M.F.fechaLarga("2026-12-20"), "20 de diciembre");
  assert.equal(M.F.reglaDelMes("2026-12-20"), "Hasta el 15 de diciembre se paga el mes completo; desde el 16, la mitad.");
  assert.equal(M.F.hoyPagas("2026-12-20", "2026-12-31", "NORTE", true),
    "Hoy es 20 de diciembre: ya pasó la mitad del mes, así que pagas la mitad y NORTE queda en tu plan hasta el 31 de diciembre.");
  assert.equal(M.F.hoyPagas("2026-12-15", "2026-12-31", "NORTE", false),
    "Hoy es 15 de diciembre: pagas el mes completo y NORTE queda en tu plan hasta el 31 de diciembre.");
  assert.equal(M.F.primeroDelMesSiguiente("2026-12-31"), "2027-01-01");
  assert.equal(M.F.fechaLarga(M.F.primeroDelMesSiguiente("2026-11-30")), "1 de diciembre");
  assert.equal(M.F.usoEnPalabras({ contratos: 2, reservas: 1, planogramas: 0 }), "2 contratos y 1 reserva");
  assert.equal(M.F.usoEnPalabras(null), "sin contratos, reservas ni planogramas");
});

console.log("cobro por sede · quién ve qué");

const BASE = { aplica: true, plan: "pago", hoy: "2026-12-20", periodo: "2026-12", fin_de_mes: "2026-12-31", dia_de_la_mitad: 15,
  sede_de_ejemplo: null };
const SEDES = [{ sede: "CENTRO", en_plan: true, dibujada: true }, { sede: "NORTE", en_plan: false, dibujada: true }];
const DUENO = { ...BASE, sedes: SEDES, en_linea: true,
  agregar: { mitad: true, transferencia_mes_cop: 490000, en_linea_mes_cop: 507000, transferencia_cop: 245000, en_linea_cop: 253500, cotizar: false, cotizar_mas_de_sedes: 10 },
  proxima: { periodo: "2027-01", sedes_en_uso: ["CENTRO"], cuenta: { sedes: 1, descuento_pct: 0, valor_sede_transferencia_cop: 490000, valor_sede_en_linea_cop: 507000, total_cop: 507000, descuento_transferencia_cop: 17000, total_transferencia_cop: 490000, cotizar: false } },
  pendientes: [] };
const ADMIN = { ...BASE, sedes: SEDES, duenos: ["dueno@ejemplo.example"] };
const TRABAJADOR = { ...BASE, sedes: SEDES };
const linea = (sedes, sede, esAdmin, que = "contrato") => texto(renderToStaticMarkup(h(M.LineaDeSedeSinPagarDe, { sedes, sede, que, esAdmin })));

await prueba("Contratos: el dueño ve los dos precios, cuándo se paga la mitad y «Agregar esta sede»", () => {
  assert.equal(linea(DUENO, "NORTE", true),
    "NORTE no está en tu plan Puedes armar el contrato y ver el total; para guardarlo, agrega la sede a tu plan: $ 507.000 al mes en línea o $ 490.000 por transferencia (desde el 16 de diciembre, este mes se paga la mitad). Agregar esta sede");
  assert.equal(linea(DUENO, "CENTRO", true), "", "una sede del plan no dice nada");
});

await prueba("el administrador: a quién pedírselo, sin montos ni botón; el trabajador, ni eso", () => {
  const a = linea(ADMIN, "NORTE", true);
  assert.equal(a, "NORTE no está en el plan Puedes armar el contrato y ver el total; para guardarlo, el dueño del supermercado tiene que agregar la sede al plan (dueno@ejemplo.example).");
  const t = linea(TRABAJADOR, "NORTE", false, "planograma");
  assert.equal(t, "NORTE no está en el plan Puedes armar el planograma y ver cómo queda; para guardarlo, la sede tiene que estar en el plan: pídeselo a quien administra.");
  for (const x of [a, t]) assert.ok(!/\$/.test(x), "un monto a quien no es dueño");
});

await prueba("con la regla apagada o en gratis, ninguna línea; en la sede de ejemplo, que es para practicar (sin plata)", () => {
  assert.equal(linea({ aplica: false }, "NORTE", true), "");
  assert.equal(linea({ ...DUENO, plan: "gratis" }, "NORTE", true), "");
  const ej = linea({ ...DUENO, sede_de_ejemplo: "NORTE" }, "NORTE", true);
  assert.match(ej, /^Sede de ejemplo Puedes armar el contrato y ver el total, pero en la sede de ejemplo no se guarda: es para practicar\. Para trabajar de verdad, usa una sede propia/);
  assert.ok(!/\$|Agregar/.test(ej), "la sede de ejemplo no se paga ni se agrega");
});

console.log("cobro por sede · «Sedes de tu plan» y la cuenta");

const bloque = (datos) => texto(renderToStaticMarkup(h(M.SedesDeTuPlanDe, { datos, onAgregar: () => {} })));

await prueba("cada sede con su estado, la próxima cuenta y la frase de los planogramas", () => {
  const t = bloque({ ...DUENO, sedes: [
    { sede: "CENTRO", en_plan: true, dibujada: true, en_uso: { contratos: 2, reservas: 0, planogramas: 0 }, origen: "cuenta" },
    { sede: "NORTE", en_plan: true, dibujada: true, en_uso: null, origen: "agregada", mitad: true, desde: "2026-12-16" },
    { sede: "SUR", en_plan: false, dibujada: true },
  ] });
  assert.match(t, /Este mes \(diciembre\): una sede que agregas hasta el 15 de diciembre paga el mes completo; desde el 16, la mitad\./);
  assert.match(t, /CENTRO En tu plan en la cuenta de diciembre · en tu plan hasta el 31 de diciembre · en uso: 2 contratos/);
  assert.match(t, /NORTE Sin uso agregada el 16 de diciembre, con el 50 %/);
  assert.match(t, /SUR Sin pagar dibujada; no puede guardar contratos, reservas ni planogramas Agregar/);
  assert.match(t, /Tu próxima cuenta de cobro · enero 1 sede en uso × \$ 490\.000 \$ 490\.000/);
  assert.match(t, /en línea, 1 × \$ 507\.000 = \$ 507\.000/);
  assert.match(t, /NORTE, SUR no se cobran: no están en uso/);
  assert.match(t, /un planograma publicado sigue en uso todos los meses, aunque nadie lo toque, y se cobra/);
});

await prueba("sin ninguna sede en uso, la próxima cuenta sale en $ 0 y el plan sigue activo", () => {
  const t = bloque({ ...DUENO, proxima: { periodo: "2027-01", sedes_en_uso: [], cuenta: { ...DUENO.proxima.cuenta, sedes: 0, total_cop: 0, total_transferencia_cop: 0, descuento_transferencia_cop: 0 } } });
  assert.match(t, /Ninguna sede en uso: si el 1 de enero sigue así, tu próxima cuenta sale en \$ 0/);
  assert.match(t, /Tu plan sigue activo\./);
});

await prueba("la cuenta de cobro del dueño, un renglón por sede en uso y lo ya pagado aparte", () => {
  const t = texto(renderToStaticMarkup(h(M.CuentaPorSedes, { cuenta: {
    periodo: "2027-01", sedes_en_uso: 2, valor_sede_en_linea_cop: 507000, valor_sede_transferencia_cop: 490000, descuento_pct: 0,
    total_cop: 1014000, descuento_transferencia_cop: 34000,
    detalle: [{ sede: "CENTRO", contratos: 2, reservas: 0, planogramas: 0 }, { sede: "NORTE", contratos: 1, reservas: 0, planogramas: 0 }],
    ya_pagado: [{ sede: "NORTE", periodo: "2026-12", mitad: true, monto_cop: 253500, medio: "en_linea", numero_cuenta: "CC-0103", desde: "2026-12-16" }],
  } })));
  assert.match(t, /CENTRO · en uso \(2 contratos\) \$ 507\.000 NORTE · en uso \(1 contrato\) \$ 507\.000/);
  assert.match(t, /Total · 2 sedes en uso × \$ 507\.000 \$ 1\.014\.000/);
  assert.match(t, /descuento 2 × \$ 17\.000 − \$ 34\.000 Por transferencia pagas \$ 980\.000/);
  assert.match(t, /Ya pagado, no entra en esta cuenta: NORTE agregada el 16 de diciembre con el 50 % \(CC-0103, en línea\) \$ 253\.500/);
});

console.log("cobro por sede · se pregunta antes de mandar");

await prueba("Contratos y Planogramas preguntan la sede ANTES de mandar, y el autoguardado no llama al diálogo", () => {
  const c = leer("src/components/Contrato/Contrato.tsx");
  const g = c.slice(c.indexOf("async function guardar()"));
  assert.ok(g.indexOf("sedeSinPagar(") > 0 && g.indexOf("sedeSinPagar(") < g.indexOf('setEstado("guardando")'), "Contratos manda sin preguntar la sede");
  const st = leer("src/store/planogramaStore.ts");
  assert.match(st, /if \(automatico && enSedeSinPagar\(s\.abierta\.sede\)\) return false;/);
  assert.ok((st.match(/await sedeSinPagar\(s\.abierta\.sede\)/g) || []).length === 2, "guardar y publicar preguntan la sede");
  const ag = leer("src/components/Plan/AgregarSede.tsx");
  assert.match(ag, /window\.open\("", "_blank"\)/, "pagar en línea tiene que abrir otra pestaña: si no, lo armado se pierde");
  const sinComentarios = (x) => x.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  assert.ok(!/localStorage|sessionStorage/.test(sinComentarios(ag + leer("src/api/sedesDelPlan.ts"))), "las sedes del plan no se guardan en el navegador");
});

console.log(`\n${hechas} pruebas del cobro por sede${process.exitCode ? ", hay fallas" : " pasaron"}.`);
