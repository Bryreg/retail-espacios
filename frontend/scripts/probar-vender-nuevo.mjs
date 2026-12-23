/**
 * El Vender nuevo (etapa 3 del rediseño: el dibujo de la ronda 14).
 *   npm run probar:vender-nuevo
 *
 * Lo que tiene que valer siempre, sin abrir el navegador (eso lo hace
 * `e2e/vender-nuevo.e2e.ts`):
 *
 *  1. **Apagado, Vender es el de hoy.** El Vender nuevo se monta sólo con
 *     «Probar el diseño nuevo» y sólo para quien administra; la hoja de hoy
 *     sigue en su lugar, con el mismo plano.
 *  2. **El mismo motor.** Cada pedido corre en `useContrato` (precios, partes,
 *     porcentajes, la revisión del servidor y el guardado) y cada línea se
 *     edita con la `Fila` de hoy: no hay un segundo camino a la base.
 *  3. **Varios proveedores sin tocar el servidor.** La venta se parte en
 *     pedidos de `POST /contratos/vender` (proveedor, marca, correo y
 *     fechas); antes de firmar se revisan TODOS (`?validar=1`) y se guardan
 *     uno tras otro; si uno falla, lo guardado se queda y se dice.
 *  4. **El proveedor no ve a los demás.** Presentar esconde lo interno; el 3D
 *     de cada proveedor lleva sólo sus muebles.
 *  5. **El sistema de diseño.** Letra, botones y colores de `tokens.md`.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (...p) => readFileSync(join(raiz, ...p), "utf8");
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");

async function cargar(entrada) {
  const salida = join(mkdtempSync(join(tmpdir(), "vn-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const A = await cargar("components/VenderNuevo/agrupar.ts");
const L = await cargar("components/VenderNuevo/libera.ts");

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message.split("\n")[0].slice(0, 300)); process.exitCode = 1; }
};

const mueble = (id, face = "A") => ({ fixture: { id, code: id }, face });
const comun = { proveedor: "Bebidas del Norte (ejemplo)", marca: "", correo: "compras@ejemplo.co", desde: "2026-12-22", hasta: "2027-01-21" };

console.log("\nvender nuevo · los pedidos");

prueba("un proveedor y las mismas fechas: UN pedido, como hoy", () => {
  const g = A.agrupar([mueble("g1"), mueble("g2", "B"), mueble("p1")], comun, {});
  assert.equal(g.length, 1);
  assert.equal(g[0].comun, true);
  assert.equal(g[0].espacios.length, 3);
  assert.equal(g[0].correo, "compras@ejemplo.co");
});

prueba("otro proveedor, otra marca u otras fechas: otro pedido, y el común va primero", () => {
  const g = A.agrupar([mueble("g1"), mueble("p1"), mueble("p2"), mueble("g2")], comun, {
    "p1-A": { proveedor: "Galletas La Abuela (ejemplo)" },
    "p2-A": { hasta: "2027-03-15" },
    "g1-A": { marca: "Agua Clara (ejemplo)" },
  });
  assert.equal(g.length, 4);
  assert.equal(g[0].comun, true);
  assert.deepEqual(g[0].espacios.map((e) => e.fixture.id), ["g2"]);
  const otro = g.find((x) => x.proveedor.startsWith("Galletas"));
  assert.equal(otro.correo, "", "el correo del proveedor común no viaja a otro proveedor");
  assert.equal(g.find((x) => x.hasta === "2027-03-15").proveedor, comun.proveedor);
});

prueba("el mismo proveedor escrito distinto (mayúsculas, espacios) es el mismo pedido", () => {
  const g = A.agrupar([mueble("g1"), mueble("p1")], comun, { "p1-A": { proveedor: "  bebidas  del norte (EJEMPLO) " } });
  assert.equal(g.length, 1);
});

prueba("el correo de otro proveedor sale de lo que se escribió para él", () => {
  const g = A.agrupar([mueble("g1"), mueble("p1")], comun, { "p1-A": { proveedor: "Galletas (ejemplo)" } }, { "galletas (ejemplo)": "ventas@galletas.co" });
  assert.equal(g.find((x) => !x.comun).correo, "ventas@galletas.co");
});

prueba("las partes de una cara van con su cara (lo propio es de la cara)", () => {
  const g = A.agrupar([{ ...mueble("n1"), parte: "PU1" }, { ...mueble("n1"), parte: "PU2" }, mueble("g1")], comun, { "n1-A": { proveedor: "Lácteos (ejemplo)" } });
  assert.equal(g.length, 2);
  assert.equal(g.find((x) => !x.comun).espacios.length, 2);
});

prueba("«Vendes N muebles en un contrato, a M proveedores» (el dibujo; etapa 4: una venta)", () => {
  assert.equal(A.fraseDeLaVenta(4, 2), "Vendes 4 muebles en un contrato, a 2 proveedores.");
  assert.equal(A.fraseDeLaVenta(2, 1), "Vendes 2 muebles en un contrato.");
  assert.equal(A.fraseDeLaVenta(3, 1, true), "Apartas 3 muebles en un contrato.");
  const g = A.agrupar([mueble("g1"), mueble("g1", "B"), mueble("p1")], comun, { "p1-A": { proveedor: "Otro (ejemplo)" } });
  assert.deepEqual(A.cuentaDeLaVenta(g), { muebles: 3, proveedores: 2 });
});

prueba("etapa 4: «Firmar» manda TODA la venta en una llamada (`POST /ventas`), todo o nada", () => {
  assert.equal(A.textoDelCorte, undefined, "sigue el texto de la venta partida a la mitad");
  const vn = sinComentarios(leer("src", "components", "VenderNuevo", "VenderNuevo.tsx"));
  assert.match(vn, /await guardarVenta\(\{/, "«Firmar» no usa la venta de una sola llamada");
  assert.doesNotMatch(vn, /\.c\.guardar\(tipo\)/, "«Firmar» guarda pedido tras pedido otra vez");
  assert.doesNotMatch(vn, /validarAhora/, "«Firmar» vuelve a revisar pedido por pedido");
  assert.doesNotMatch(sinComentarios(leer("src", "components", "VenderNuevo", "PasosDelContrato.tsx")), /partido|data-venta-partida/);
});

console.log("\nvender nuevo · cuándo se libera");

prueba("el día después del último tomado, con la misma cuenta del plano", () => {
  const hasta = new Date(2027, 0, 21);
  assert.equal(L.diaEnQueSeLibera({ status: "occupied", startDate: "2026-12-01", endDate: "2027-03-31" }, hasta), "2027-04-01");
  // Dos contratos seguidos: se libera al terminar el segundo.
  assert.equal(L.diaEnQueSeLibera({ status: "occupied", startDate: "2026-12-01", endDate: "2027-02-28",
    tambien: [{ status: "occupied", startDate: "2027-03-01", endDate: "2027-05-15" }] }, hasta), "2027-05-16");
});

console.log("\nvender nuevo · apagado, Vender es el de hoy");

const dv = sinComentarios(leer("src", "pages", "DashboardView.tsx"));

prueba("el Vender nuevo se monta sólo con el interruptor y para quien administra", () => {
  assert.match(dv, /const venderNuevo = disenoNuevo && modoEfectivo === "vender" && !inicio && isAdmin;/);
  assert.ok(/\) : venderNuevo && mapRange \? \(\s*<Suspense fallback=\{<Bajando que="Vender" \/>\}>\s*<VenderNuevo datos=\{datosDeVenderNuevo\(mapRange\)\} \/>/.test(dv), "el Vender nuevo no está detrás del interruptor");
  // La hoja de hoy sigue, después, con su ficha de siempre.
  assert.match(dv, /\) : modoEfectivo === "vender" \? \(\s*<div className="vender-hoja">/);
  assert.match(dv, /<ModoVender\s/);
  // La barra de la pantalla de hoy se esconde sólo en el Vender nuevo.
  assert.match(dv, /\{!\(inicio && fixtures\.length > 0\) && !venderNuevo && \(<>/);
  // Bajado aparte: apagado no se baja nada del Vender nuevo.
  assert.match(dv, /const VenderNuevo = lazy\(\(\) => import\("\.\.\/components\/VenderNuevo\/VenderNuevo"\)\);/);
});

prueba("el mismo plano en la hoja de hoy y en el Vender nuevo", () => {
  assert.equal((dv.match(/<IsoMap\s/g) ?? []).length >= 1, true);
  assert.match(dv, /: isoDeVender\}/);
  // El Vender nuevo le agrega al MISMO elemento sus rótulos y formas; la hoja
  // de hoy no los recibe.
  assert.match(dv, /plano: \(\{ presentar, sinRotulos \}[^)]*\) => isoDeVender && cloneElement\(isoDeVender, \{/);
  const hoja = dv.slice(dv.indexOf("const panelPlano = mapRange && ("), dv.indexOf("const escaleraDe ="));
  assert.doesNotMatch(hoja, /rotuloDeVenta|puntosDe|reservada=/);
  const iso = dv.slice(dv.indexOf("const isoDeVender = mapRange && ("), dv.indexOf("const panelPlano = mapRange && ("));
  assert.doesNotMatch(iso, /rotuloDeVenta|puntosDe|reservada=/);
});

console.log("\nvender nuevo · el mismo motor");

const vn = sinComentarios(leer("src", "components", "VenderNuevo", "VenderNuevo.tsx"));
const mo = sinComentarios(leer("src", "components", "VenderNuevo", "motores.tsx"));
const pc = sinComentarios(leer("src", "components", "VenderNuevo", "PasosDelContrato.tsx"));
const p1 = sinComentarios(leer("src", "components", "VenderNuevo", "PasoQueYCuando.tsx"));
const todo = [vn, mo, pc, p1, sinComentarios(leer("src", "components", "VenderNuevo", "util.ts"))].join("\n");

prueba("cada pedido corre en `useContrato` y cada línea se edita con la `Fila` de hoy", () => {
  assert.match(mo, /const c = useContrato\(\{/);
  assert.match(pc, /<Fila l=\{l\} c=\{m\.c\}/);
  // Ningún camino propio a la base: ni vender, ni la planilla, ni un `fetch`.
  assert.doesNotMatch(todo, /guardarContrato|bulkLeases|vender-varios|fetch\(|client\.(post|put)/);
});

prueba("firmar: TODA la venta en una llamada; si algo no entra, cada motor marca lo suyo y no se firma nada", () => {
  const f = vn.slice(vn.indexOf("const firmar = async"), vn.indexOf("const terminar ="));
  const antes = f.indexOf("antesDeGuardar()");
  const guarda = f.indexOf("await guardarVenta(");
  assert.ok(antes > 0 && guarda > antes, "se guarda antes de mirar el plan");
  assert.match(f, /pedidos: partes\.map\(\(x\) => pedidoDeLaVenta\(x\.parte\.pedido\)\)/);
  assert.match(f, /x\.m\.c\.alRechazoEnLaVenta\(filas\.filter\(\(f\) => \(f\.pedido \?\? 0\) === k\), x\.parte\)/);
  assert.match(f, /texto: `No se firmó nada\./);
  // Lo guardado sale de «Tu venta» (todo: o se guardó todo o nada).
  assert.match(f, /for \(const \{ m \} of partes\) \{\s*for \(const e of m\.grupo\.espacios\) k\.onQuitar/);
  const c = sinComentarios(leer("src", "components", "Contrato", "Contrato.tsx"));
  assert.match(c, /const paraLaVenta = \(tipo: "contrato" \| "reserva"\) => \(\{ \.\.\.armarPedido\(tipo, false\), firma: firmaValidacion \}\);/);
  assert.match(c, /const tipo = como === "reserva" \|\| como === "contrato" \? como : reservando \? "reserva" : "contrato";/);
});

prueba("el apartado: 7 días, a la vista y editable, nunca más allá del contrato", () => {
  assert.match(pc, /const siete = sumarDias\(hoy, 7\);\s*estado\.setCaduca\(siete > hastaMin \? hastaMin : siete\);/);
  assert.match(pc, /<CampoFecha chica etiqueta="Apartado hasta" valor=\{apartando\} min=\{hoy\} max=\{hastaMin\}/);
});

prueba("sin «Deshacer» en esta etapa", () => {
  assert.doesNotMatch(todo, /Deshacer|deshacer/);
});

console.log("\nvender nuevo · el proveedor no ve a los demás");

prueba("presentar esconde lo interno y deja solo lo libre", () => {
  assert.match(vn, /if \(on\) \{ soloAntes\.current = datos\.soloLibre; datos\.setSoloLibre\(true\); \}/);
  assert.match(vn, /if \(presentando\) html\.dataset\.presentando = "1"; else delete html\.dataset\.presentando;/);
  const css = leer("src", "components", "VenderNuevo", "vender-nuevo.css");
  for (const s of [".dn-centro", ".dn-der", ".dn-pestanas-fila", ".chat-ayuda", ".plan-en-contratos", "[data-sede-sin-pagar]"]) {
    assert.ok(css.includes(`html[data-presentando] ${s}`), `presentar no esconde ${s}`);
  }
  // Presentando no hay «Vendidos o apartados» ni la ficha del espacio.
  assert.match(p1, /\{!presentar && \(\s*<details className="vn-plegado">/);
  assert.match(p1, /const ultimaChoca = ultima && !presentar \? choqueDe\(ultima\.l\) : null;/);
});

prueba("el 3D de cada proveedor lleva sólo sus muebles", () => {
  assert.match(pc, /const abrirDe = \(ms: Motor\[\]\) => \{\s*const caras = ms\.flatMap\(\(m\) => carasDelVisorDe\(m\.c\.lineas, nombresPropios\)\);/);
  assert.match(vn, /const lista = m \? \[m\] :/);
});

prueba("lo que el proveedor ve no compara con la tarifa ni nombra plata interna", () => {
  const visible = todo.replace(/^import .*$/gm, "");
  assert.ok(!/bajo (la )?tarifa|bajo la referencia|% (bajo|sobre)|canon/i.test(visible), "Vender compara con la tarifa o nombra el canon");
});

console.log("\nvender nuevo · las fechas en español");

const F = await cargar("components/VenderNuevo/fechas.ts");
prueba("«29 dic 2026» y no el formato del navegador; lo que se guarda sigue en ISO", () => {
  const todoVN = [vn, pc, p1].join("\n");
  assert.doesNotMatch(todoVN, /<input[^>]*type="date"/, "queda una casilla de fecha del navegador a la vista");
  const cf = sinComentarios(leer("src", "components", "VenderNuevo", "CampoFecha.tsx"));
  assert.match(cf, /type="date" tabIndex=\{-1\} aria-hidden="true"/, "el selector del navegador queda escondido");
  if (F) {
    assert.equal(F.fechaEnTexto("2026-12-29"), "29 dic 2026");
    for (const t of ["29 dic 2026", "29 de diciembre de 2026", "29/12/2026", "2026-12-29", "29 Dic. 2026"]) assert.equal(F.fechaDeTexto(t), "2026-12-29", t);
    assert.equal(F.fechaDeTexto("31 feb 2027"), null);
    assert.equal(F.fechaDeTexto("12/29/2026"), null, "el orden de EE. UU. no se acepta");
  }
});

console.log("\nvender nuevo · el sistema de diseño");

prueba("letra 12·13·14·16·20·24·32, botones 32·40·48, radio 8 y sin sombras ni ámbar", () => {
  const css = leer("src", "components", "VenderNuevo", "vender-nuevo.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok([12, 13, 14, 16, 20, 24, 32].includes(+m[1]), `letra ${m[1]}`);
  // El alto de los botones, las pastillas y los segmentos: 32, 40 o 48.
  for (const m of css.matchAll(/([^{}]*)\{([^}]*)\}/g)) {
    if (!/\.vn-(btn|chip|seg|conmutador|codigo)\b/.test(m[1])) continue;
    for (const h of m[2].matchAll(/min-height:\s*(\d+)px/g)) assert.ok([32, 40, 48].includes(+h[1]), `alto ${h[1]} en ${m[1].trim()}`);
  }
  assert.doesNotMatch(css, /box-shadow:\s*0 \d/);
  for (const prohibido of [/#F5A524/i, /#CE8A0A/i, /#F08519/i, /amber|gold|ocre/i]) assert.doesNotMatch(css, prohibido);
});

prueba("Ctrl Enter es el botón principal de cada paso; firmar no tiene atajo", () => {
  assert.match(vn, /document\.querySelector<HTMLButtonElement>\("\[data-vn-siguiente\]"\)/);
  assert.doesNotMatch(pc.slice(pc.indexOf("data-firmar"), pc.indexOf("data-firmar") + 200), /data-vn-siguiente|aria-keyshortcuts/);
});

console.log(`\n${hechas} pruebas pasaron${process.exitCode ? " — HAY FALLAS" : ""}\n`);
