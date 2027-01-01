/**
 * Pruebas del cierre de la etapa 5 (5 F del rediseño; dibujo aprobado, MAPA
 * §1.1 «Tus sedes» y §1.2 el buscador; plan `etapa5-plan.md` › F), sin navegador.
 *   npm run probar:cierre
 *
 *  · La medición completa: «Tus sedes» cuenta muebles en ventas y caras en
 *    planogramas (las columnas de los dos paneles), y sus tres primeros van como
 *    el dibujo: dos de ventas, uno de planogramas y lo que siga.
 *  · Los botones de «Tus sedes» dicen lo mismo que el de su tarjeta en el panel
 *    y el panel hace lo mismo, sólo si la tarjeta sigue pidiendo eso.
 *  · El buscador lleva a la ficha: proveedores y contratos, sólo con el diseño
 *    nuevo y para quien administra; nada de un supermercado en el de otro.
 *  · `DONDE_QUEDO` dice dónde quedó cada entrada con los dos paneles.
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
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

async function cargar(entrada) {
  const salida = join(mkdtempSync(join(tmpdir(), "cie-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const R = await cargar("utils/resumenDeSede.ts");
const V = await cargar("components/PanelDeVentas/ventas.ts");
const P = await cargar("components/PanelDePlanogramas/planogramas.ts");
const E = await cargar("estructura.ts");

const prueba = (n, fn) => {
  try { fn(); console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

const ventas = { n: 7, primeros: [
  { clave: "k1", nombre: "GON-02·A", frase: "Revisar la foto", accion: "revisar-foto" },
  { clave: "k2", nombre: "NEV-01, el 50 %", frase: "Lleva 15 días sin armar", accion: "recordar" },
  { clave: "k3", nombre: "PUN-04", frase: "Firmarlo antes del 18 dic 2026", accion: "firmar" },
] };
const caras = { n: 5, primeros: [
  { clave: "EJEMPLO-GON-09-B", nombre: "GON-09·B", frase: "Revisar la foto", accion: "revisar-foto" },
  { clave: "EJEMPLO-GON-10-A", nombre: "GON-10", frase: "Publicarlo con una fecha", accion: "publicar" },
] };

prueba("la medición completa: «Te toca a ti» cuenta muebles y caras, y lo dice", () => {
  const t = R.teTocaATi([{ seccion: "vencidos", clave: "v1", grupo: "hoy" }], ventas, caras);
  assert.equal(t.ventas, 7);
  assert.equal(t.planogramas, 5);
  assert.equal(t.total, 12);
  assert.equal(t.porPanel, true);
  assert.equal(R.subtituloDeTeToca(t), "7 muebles en ventas, 5 caras en planogramas");
  assert.equal(R.subtituloDeTeToca({ ventas: 1, planogramas: 1, porPanel: true }), "1 mueble en ventas, 1 cara en planogramas");
  assert.equal(R.subtituloDeTeToca({ ventas: 6, planogramas: 0, porPanel: true }), "6 muebles en ventas, 0 caras en planogramas");
  assert.equal(R.verLosDe(7, "ventas", true), "Ver los 7 de ventas");
  assert.equal(R.verLosDe(5, "planogramas", true), "Ver las 5 de planogramas");
  assert.equal(R.verLosDe(1, "planogramas", true), "Ver la de planogramas");
  // Quien monta sigue con los avisos de Pendientes: no son muebles ni caras.
  const q = R.teTocaATi([{ seccion: "vencidos", clave: "v1", grupo: "hoy" }, { seccion: "planograma_por_revisar", clave: "p1", grupo: "hoy" }]);
  assert.equal(q.porPanel, false);
  assert.equal(R.subtituloDeTeToca(q), "1 en ventas, 1 en planogramas");
  assert.equal(R.verLosDe(2, "planogramas", false), "Ver los 2 de planogramas");
});

prueba("los tres primeros, como el dibujo: dos de ventas, uno de planogramas y lo que siga", () => {
  const t = R.teTocaATi([], ventas, caras);
  assert.deepEqual(t.delPanel.map((x) => [x.nombre, x.en ?? "ventas"]), [["GON-02·A", "ventas"], ["NEV-01, el 50 %", "ventas"], ["GON-09·B", "planogramas"]]);
  // Sin nada de planogramas, los tres de ventas; sin nada de ventas, los de planogramas.
  assert.deepEqual(R.teTocaATi([], ventas, { n: 0, primeros: [] }).delPanel.map((x) => x.nombre), ["GON-02·A", "NEV-01, el 50 %", "PUN-04"]);
  assert.deepEqual(R.teTocaATi([], { n: 0, primeros: [] }, caras).delPanel.map((x) => x.nombre), ["GON-09·B", "GON-10"]);
  // Con un solo mueble en ventas, el que sigue es de planogramas.
  assert.deepEqual(R.teTocaATi([], { n: 1, primeros: ventas.primeros.slice(0, 1) }, caras).delPanel.map((x) => x.nombre), ["GON-02·A", "GON-09·B", "GON-10"]);
});

prueba("los botones dicen lo mismo en el panel y en «Tus sedes»", () => {
  const v = { "revisar-foto": "Revisar la foto", firmar: "Firmar contrato", renovar: "Renovar", "subir-dibujo": "Subir el dibujo", resolver: "Resolver",
    ubicar: "Ubicarla en la cara", anotar: "Anotar las ventas", recordar: "Recordarle a marta@ejemplo.co", "ver-armado": "Ver el armado" };
  for (const [a, t] of Object.entries(v)) assert.equal(V.textoDelBoton(a, "marta@ejemplo.co"), t);
  const p = { "revisar-foto": "Revisar la foto", resolver: "Resolver", recordar: "Recordarle a quien monta", "ver-armado": "Ver el armado",
    "abrir-borrador": "Abrir el borrador", publicar: "Publicarlo", agregar: "Agregar productos", crear: "Crear" };
  for (const [a, t] of Object.entries(p)) assert.equal(P.textoDelBotonDeLaCara(a, "quien monta"), t);
  // Los dos paneles y «Tus sedes» usan las mismas funciones.
  assert.match(leer("src", "components", "PanelDeVentas", "PanelDeVentas.tsx"), /textoDelBoton\(a, quienMonta\)/);
  assert.match(leer("src", "components", "PanelDePlanogramas", "PanelDePlanogramas.tsx"), /textoDelBotonDeLaCara\(a, quienMonta\)/);
  const ts = sinComentarios(leer("src", "components", "Estructura", "TusSedes.tsx"));
  assert.match(ts, /textoDelBotonDeLaCara\(x\.accion as AccionDeLaCara, monta\)/);
  assert.match(ts, /textoDelBoton\(x\.accion as Accion, monta\)/);
  // La frase no repite el botón («En ventas», no «En ventas: revisar la foto»).
  assert.match(ts, /x\.frase === boton \? "" :/);
  // Al tocarlo, se entra a la sede y el panel lo hace.
  assert.match(ts, /pedirAlPanel\(\{ panel: enPlanogramas \? "planogramas" : "ventas", sede, tipo: "accion"/);
});

prueba("el panel hace lo pedido sólo si la tarjeta sigue pidiendo lo mismo, y cuando ya tiene todo", () => {
  const pv = sinComentarios(leer("src", "components", "PanelDeVentas", "PanelDeVentas.tsx"));
  assert.match(pv, /if \(datos\.cargando \|\| hecho === null\) return;/);
  assert.match(pv, /if \(t && t\.accion === p\.accion\) hacer\(t\.accion, t\.linea\);/);
  const pp = sinComentarios(leer("src", "components", "PanelDePlanogramas", "PanelDePlanogramas.tsx"));
  assert.match(pp, /!listo\) return;/);
  assert.match(pp, /if \(t && t\.accion === p\.accion\) hacer\(t\.accion, t\.cara\);/);
  // «Ver cuáles» va a la tabla del panel con «Vence en 30 días» (el dibujo), no a Indicadores.
  const ts = sinComentarios(leer("src", "components", "Estructura", "TusSedes.tsx"));
  assert.match(ts, /tipo: "tabla", vista: "v30"/);
});

prueba("la cuenta de «Tus sedes» lee lo mismo que el panel: lo vuelto a mandar y lo recordado hoy", () => {
  const dv = sinComentarios(leer("src", "pages", "DashboardView.tsx"));
  assert.match(dv, /const cuentaConElPanel = !!sedeFija && !!alContar && disenoNuevo && isAdmin;/);
  assert.match(dv, /if \(!\(panel && !soloLaCuenta\) && !cuentaConElPanel\) return;\s*if \(!isAdmin\) return;\s*let vivo = true;\s*rearmadosDeLaSede/);
  assert.match(dv, /l\.accion === "montaje\.recordado"/);
  const cu = sinComentarios(leer("src", "components", "PanelDePlanogramas", "cuenta.ts"));
  assert.match(cu, /l\.accion === "planograma\.recordado"/);
  assert.match(cu, /accion: x\.accion/);
});

prueba("el buscador: proveedores y contratos (a la ficha), sólo con el diseño nuevo y para quien administra", () => {
  const b = sinComentarios(leer("src", "components", "Armazon", "Buscador.tsx"));
  assert.match(b, /const conPanel = nuevo && esAdmin;/);
  assert.match(b, /const enSedes = esTusSedes\(useLocation\(\)\.pathname, nuevo\) && conPanel;/);
  assert.match(b, /!conPanel \? \[\] :/, "sin el diseño nuevo, ni proveedores ni contratos");
  assert.match(b, /if \(!conPanel \|\| enSedes \|\| !sedeActual\) return \[\];/, "sin el diseño nuevo, el buscador vacío no trae atajos");
  assert.match(b, /irEn\(r\.c\.sede, rutaDeLaFicha\(r\.c\.clave\)\)/, "un contrato abre su ficha");
  assert.equal(E.rutaDeLaFicha("c12"), "/ventas/panel/contrato/c12");
  // Lo de un supermercado nunca sale en el de otro: la llave lleva el cliente y sólo se leen sus sedes.
  const st = sinComentarios(leer("src", "store", "armazonStore.ts"));
  assert.match(st, /llaveDeContratos = \(cliente: string \| null, sede: string\) => `\$\{cliente \?\? "-"\}\|\$\{sede\.trim\(\)\.toUpperCase\(\)\}`/);
  assert.match(b, /dondeBusca\.flatMap\(\(sd\) => \(indice\[llaveDeContratos\(cliente, sd\)\]/);
  // Cada contrato dice su etapa con el nombre del dibujo.
  for (const e of V.ETAPAS) assert.ok(V.NOMBRE_DE_LA_ETAPA[e], e);
  assert.equal(V.NOMBRE_DE_LA_ETAPA.porvencer, "Por vencer");
});

prueba("`DONDE_QUEDO` dice dónde quedó cada entrada con los dos paneles (y lo de quien monta)", () => {
  const d = Object.fromEntries(E.DONDE_QUEDO.map((x) => [x.entrada, x]));
  assert.match(d.Inicio.donde, /Panel de ventas$/);
  assert.equal(d.Inicio.quienMonta, "Su app, Hoy (`/monta`)"); // ronda 20, decisión 9 A
  assert.match(d.Contratos.donde, /ficha del contrato/);
  assert.match(d.Montajes.donde, /Revisar el armado/);
  assert.match(d.Montajes.donde, /Panel de planogramas › Montajes/);
  assert.match(d.Pendientes.donde, /Te toca a ti/);
  assert.match(d.Pendientes.donde, /Datos por corregir/);
  assert.match(d["Buscar (Ctrl K), Más, Ayuda y el estado del guardado"].donde, /contrato abre su ficha/);
  for (const x of E.DONDE_QUEDO) assert.ok(!/\bHoy\b/.test(x.donde), `${x.entrada}: «Hoy» ya no es de quien administra`);
});
