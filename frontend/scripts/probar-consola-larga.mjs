/**
 * La consola de la plataforma con MUCHOS clientes (2026-11-23).
 *
 *   node scripts/probar-consola-larga.mjs
 *
 * Con el alta abierta van a ser cientos. Las listas que nombran a cada cliente
 * (la cola de llamadas, los estados de cuenta) se ven de a 25 con «Ver más» y
 * un buscador; y **con 25 o menos la pantalla es la de siempre**: ni buscador
 * ni pie. De COMPORTAMIENTO: se dibujan los componentes de verdad con
 * `react-dom/server` y se cuenta lo que sale.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, rmSync } from "node:fs";

const aqui = dirname(fileURLToPath(import.meta.url));
const src = join(aqui, "..", "src");
const salida = join(aqui, ".consola-larga-bundle.mjs");
const entrada = `
  export * as Cola from ${JSON.stringify(join(src, "components", "plataforma", "cartera-cola.tsx"))};
  export * as Operativo from ${JSON.stringify(join(src, "components", "plataforma", "cartera-operativo.tsx"))};
`;
const { outputFiles } = await build({
  stdin: { contents: entrada, resolveDir: src, loader: "ts" },
  bundle: true, format: "esm", write: false, platform: "node", jsx: "automatic",
  loader: { ".css": "empty" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "axios", "firebase", "firebase/*"],
  define: { "import.meta.env": "{}" },
});
writeFileSync(salida, outputFiles[0].text);
let fallas = 0;
const probar = (nombre, f) => {
  try { f(); console.log(`  ok   ${nombre}`); }
  catch (e) { fallas++; console.log(`  FALLA ${nombre}\n         ${e.message}`); }
};
try {
  const M = await import(pathToFileURL(salida).href);
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const cuantas = (html, re) => (html.match(re) ?? []).length;

  const fila = (i) => ({
    slug: `super${String(i).padStart(3, "0")}`, nombre: `Supermercado ${i}`,
    cliente: { slug: `super${i}`, nombre: `Supermercado ${i}`, estado_cuenta: "activo", error: null, metricas: null },
    adopcion: null, senal: "al_dia", palabra: "al día", enfasis: "suave", rango: 9, razon: "sin novedad",
    plata: { texto: "—", sub: "" }, accion: "sesion",
  });
  const cola = (n) => renderToStaticMarkup(h(M.Cola.ColaLlamadas, {
    filas: Array.from({ length: n }, (_, i) => fila(i + 1)), orden: "riesgo",
    onOrden() {}, onAbrirSesion() {}, onRevisarConexion() {},
  }));

  console.log("\n[1] la cola de llamadas");
  probar("con 5 clientes es la de siempre: 5 filas, sin buscador ni «Ver más»", () => {
    const html = cola(5);
    assert.equal(cuantas(html, /class="plat-fila-cli/g), 5);
    assert.ok(!html.includes('type="search"') && !html.includes("Ver "));
  });
  probar("con 25 justos tampoco aparece nada nuevo", () => {
    const html = cola(25);
    assert.equal(cuantas(html, /class="plat-fila-cli/g), 25);
    assert.ok(!html.includes('type="search"'));
  });
  probar("con 300 se ven las primeras 25, el buscador y «Ver 25 más»", () => {
    const html = cola(300);
    assert.equal(cuantas(html, /class="plat-fila-cli/g), 25);
    assert.ok(html.includes('type="search"'), "falta el buscador");
    assert.ok(html.includes("Se ven 25 de 300."), "falta decir cuántas se ven");
    assert.ok(html.includes("Ver 25 más"), "falta «Ver 25 más»");
    assert.ok(html.includes("300 clientes"));
  });
  probar("el amarillo sigue siendo uno solo: el de la llamada número 1", () => {
    assert.equal(cuantas(cola(300), /btn-principal/g), 1);
  });

  const cliente = (i, extra = {}) => ({
    slug: `super${String(i).padStart(3, "0")}`, nombre: `Supermercado ${i}`, activo: true, base_principal: i === 1,
    estado: "activo", motivo: null, cambiado_en: null, cambiado_por: null,
    alta: "2026-06-01", ultimo_ingreso: "2026-11-20", dias_sin_ingreso: 3, sin_uso: false, archivar_desde: null,
    ...extra,
  });
  const estados = (clientes, abierto = null) => renderToStaticMarkup(h(M.Operativo.TablaEstados, {
    clientes, modos: null, error: null, abierto, onAbrir() {}, onGuardado() {}, onBorrado() {},
    onCicloCambiado() {}, enlaceReporte() {},
  }));

  console.log("\n[2] los estados de cuenta");
  probar("con 3 clientes: 3 filas, la columna «Último ingreso» con fecha corta y sin filtros", () => {
    const html = estados([1, 2, 3].map((i) => cliente(i)));
    assert.equal(cuantas(html, /id="plat-estado-/g), 3);
    assert.ok(html.includes("Último ingreso") && html.includes("20 nov 2026"));
    assert.ok(!html.includes('type="search"') && !html.includes("sin uso"));
  });
  probar("una cuenta sin uso lo dice con sus días, y la avisada dice cuándo se archiva", () => {
    const html = estados([
      cliente(1),
      cliente(2, { ultimo_ingreso: "2026-07-01", dias_sin_ingreso: 145, sin_uso: true, archivar_desde: "2026-12-23" }),
      cliente(3, { ultimo_ingreso: null, dias_sin_ingreso: 200, sin_uso: true }),
    ]);
    assert.ok(html.includes("sin uso") && html.includes("145 días"));
    assert.ok(html.includes("Nadie entró todavía"));
    assert.ok(html.includes("Avisado: se archiva el 23 dic 2026"));
    assert.ok(html.includes("sin uso (2)"), "falta el filtro de las que están sin uso");
  });
  probar("con 300 se ven 25 y la fila abierta desde la cola se ve aunque sea la 280", () => {
    const todos = Array.from({ length: 300 }, (_, i) => cliente(i + 1));
    const html = estados(todos, "super280");
    assert.equal(cuantas(html, /id="plat-estado-/g), 26);
    assert.ok(html.includes('id="plat-estado-super280"'));
    assert.ok(html.includes("Se ven 25 de 300.") && html.includes("Ver 25 más"));
  });

  console.log("\n[3] capacidad y altas en espera");
  probar("dice las conexiones y los motores contra sus topes, y lista a quien espera", () => {
    const html = renderToStaticMarkup(h(M.Operativo.PanelCapacidad, { error: null, salud: {
      clientes_degradados: [], correos_pendientes: 0,
      motores: { abiertos: 12, tope_motores: 60, conexiones: 14, tope_conexiones: 30 },
      altas_en_espera: [{ email: "ana@tienda.co", nombre: "La Esperanza", slug: "esperanza", creado_en: "2026-11-23T15:00:00+00:00" }],
    } }));
    assert.ok(html.includes("<b>14</b> de 30 conexiones") && html.includes("<b>12</b> de 60 supermercados"));
    assert.ok(html.includes("La Esperanza") && html.includes("ana@tienda.co") && html.includes("23 nov 2026"));
  });
  probar("sin nadie en espera lo dice, y no dibuja una tabla vacía", () => {
    const html = renderToStaticMarkup(h(M.Operativo.PanelCapacidad, { error: null, salud: {
      clientes_degradados: ["roto"], correos_pendientes: 0,
      motores: { abiertos: 0, tope_motores: 60, conexiones: 0, tope_conexiones: 0 }, altas_en_espera: [],
    } }));
    assert.ok(html.includes("Nadie quedó en lista de espera.") && !html.includes("<table"));
    assert.ok(html.includes("Con la base sin responder: roto."));
    assert.ok(html.includes("<b>0</b> conexiones"), "sin tope no se inventa un «de 0»");
  });
} finally {
  rmSync(salida, { force: true });
}
console.log(fallas ? `\nconsola larga: ${fallas} falla(s)` : "\nconsola larga: sin fallas");
process.exit(fallas ? 1 : 0);
