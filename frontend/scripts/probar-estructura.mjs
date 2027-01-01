/**
 * Pruebas de la etapa 1 del rediseño, «la estructura» (`src/estructura.ts`,
 * `src/utils/resumenDeSede.ts`, `src/components/Estructura/`).
 *   npm run probar:estructura
 *
 *  · El interruptor «Probar el diseño nuevo» apagado deja la app igual: las
 *    mismas direcciones dan los mismos módulos y el armazón de siempre se dibuja.
 *  · Encendido, las direcciones de hoy siguen llevando a su pantalla, ahora en
 *    su pestaña; `/` es «Tus sedes» y `/hoy` el Inicio de antes.
 *  · Ninguna entrada del menú de hoy queda sin camino.
 *  · Los números de «Tus sedes» salen de las cuentas de la pantalla comercial
 *    (no hay una cuenta propia) y a quien monta no se le muestra plata.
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
  const salida = join(mkdtempSync(join(tmpdir(), "est-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const M = await cargar("modulos.ts");
const E = await cargar("estructura.ts");
const R = await cargar("utils/resumenDeSede.ts");

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

/** Las direcciones de hoy (las de los módulos, con barra final y alguna de más). */
const RUTAS_DE_HOY = [
  ...Object.values(M.RUTA_DE), "/index.html", "/contratos/", "/plano/3d/", "/plano/muebles/nuevo", "/plano/muebles/cli%3Agondola",
  "/hoy", "/hoy/", "/no-existe", "/sedes", "/plano/otra",
];

console.log("\nestructura · el interruptor apagado deja la app igual");

prueba("apagado, cada dirección da el mismo módulo que hoy (y /hoy no es de nadie: va al Inicio)", () => {
  for (const r of RUTAS_DE_HOY) {
    const hoy = M.moduloDeRuta(r);
    assert.equal(E.moduloDeRutaCon(r, false), hoy, `${r}: cambió el módulo con el interruptor apagado`);
    assert.equal(E.esTusSedes(r, false), false, `${r}: «Tus sedes» con el interruptor apagado`);
  }
  assert.equal(E.moduloDeRutaCon("/hoy", false), null);
  for (const m of Object.keys(M.RUTA_DE)) assert.equal(E.rutaDeCon(m, false), M.RUTA_DE[m], `${m}: cambió su dirección`);
});

prueba("apagado por defecto, guardado en este navegador y sólo si dice «1»", () => {
  const t = sinComentarios(leer("src", "store", "disenoNuevo.ts"));
  assert.match(t, /localStorage\.getItem\(LLAVE_DISENO_NUEVO\) === "1"/);
  assert.match(t, /catch \{ return false; \}/, "sin almacenamiento tiene que quedar apagado");
  assert.equal(E.LLAVE_DISENO_NUEVO, "recabra-diseno-nuevo");
});

prueba("apagado, el armazón de siempre: menú lateral, barra de arriba y barra de abajo; nada nuevo se dibuja", () => {
  const d = sinComentarios(leer("src", "pages", "Dashboard.tsx"));
  assert.match(d, /\{!nuevo && <MenuLateral /);
  // Con el diseño nuevo, quien monta tiene sólo la barra de su app (ronda 20, 9 A).
  assert.match(d, /\{nuevo && !isAdmin \? \(\s*<BarraDeQuienMonta [\s\S]*?\) : nuevo \? \(\s*<BarraNueva [\s\S]*?\) : <Topbar/);
  assert.match(d, /\{!nuevo && <BarraDeAbajo actual=\{efectivo\} esAdmin=\{isAdmin\} \/>\}/);
  // La app de quien monta (etapa F9) no lleva la barra de la sede: `!appMonta`.
  assert.match(d, /\{nuevo && !enSedes && !appMonta && pestanaDe\(efectivo\) && \(\s*<BarraDeLaSede /);
  assert.match(d, /\{enSedes \? \(\s*<TusSedes /, "«Tus sedes» se dibuja sin mirar el interruptor");
  assert.match(d, /className=\{nuevo \? "armazon dn-armazon dn-raiz" : "armazon"\}/);
  // El interruptor está en el menú de la cuenta.
  assert.match(d, /role="menuitemcheckbox" aria-checked=\{disenoNuevo\}[\s\S]{0,600}Probar el diseño nuevo/);
});

console.log("\nestructura · encendido: Tus sedes, la sede y sus cinco pestañas");

prueba("encendido, / es «Tus sedes», /hoy el Inicio de antes, y las direcciones de hoy siguen en su pantalla", () => {
  assert.equal(E.esTusSedes("/", true), true);
  assert.equal(E.esTusSedes("/index.html", true), true);
  assert.equal(E.esTusSedes("/hoy", true), false);
  assert.equal(E.moduloDeRutaCon("/hoy", true), "inicio");
  assert.equal(E.rutaDeCon("inicio", true), "/hoy");
  for (const r of RUTAS_DE_HOY.filter((x) => !x.startsWith("/hoy"))) {
    assert.equal(E.moduloDeRutaCon(r, true), M.moduloDeRuta(r), `${r}: con el diseño nuevo lleva a otra pantalla`);
  }
  for (const m of Object.keys(M.RUTA_DE)) if (m !== "inicio") assert.equal(E.rutaDeCon(m, true), M.RUTA_DE[m]);
});

prueba("cinco pestañas en tres grupos, en el orden del dibujo", () => {
  assert.deepEqual(E.PESTANAS.map((p) => [p.texto, p.grupo]), [
    ["Vender", 1], ["Panel de ventas", 1], ["Planogramas", 2], ["Panel de planogramas", 2], ["Diseñar el plano", 3],
  ]);
  assert.deepEqual(E.pestanasPara(true).map((p) => p.id), ["vender", "panel-ventas", "planogramas", "panel-planogramas", "disenar"]);
});

prueba("cada pantalla de hoy cae en una pestaña (salvo Planes y precio, que es de la cuenta)", () => {
  const esperado = {
    inicio: "panel-ventas", contratos: "vender", indicadores: "panel-ventas", montajes: "panel-planogramas",
    plano: "disenar", plano3d: "disenar", muebles: "disenar", caras: "planogramas", planes: null,
  };
  for (const m of Object.keys(M.RUTA_DE)) assert.equal(E.pestanaDe(m), esperado[m], `${m} quedó en ${E.pestanaDe(m)}`);
  // Las vistas de adentro de una pestaña son de esa pestaña.
  for (const [p, vs] of Object.entries(E.VISTAS_DE)) for (const v of vs) assert.equal(E.pestanaDe(v.modulo), p);
});

prueba("quien monta ve lo mismo que hoy: el Panel de ventas (Inicio e Indicadores) y el de planogramas (Montajes)", () => {
  assert.deepEqual(E.pestanasPara(false).map((p) => p.id), ["panel-ventas", "panel-planogramas"]);
  for (const p of E.pestanasPara(false)) for (const m of p.modulos) assert.ok(M.puedeAbrir(m, false), `${m} no es de quien monta`);
});

prueba("ninguna entrada del menú de hoy queda sin camino", () => {
  const menu = sinComentarios(leer("src", "components", "Armazon", "MenuDeModulos.tsx"));
  const largos = [...menu.matchAll(/largo: "([^"]+)"/g)].map((x) => x[1]);
  const botones = [...menu.matchAll(/largo="([^"]+)"/g)].map((x) => x[1]);
  const entradas = new Set([...largos, ...botones, "Planes y precio", "Ajustes"]);
  const anotadas = new Set(E.DONDE_QUEDO.map((d) => d.entrada));
  for (const e of entradas) assert.ok(anotadas.has(e), `«${e}» no dice adónde quedó`);
  for (const m of Object.keys(M.RUTA_DE)) assert.ok(E.DONDE_QUEDO.some((d) => d.modulo === m), `el módulo ${m} no dice adónde quedó`);
});

prueba("/hoy es una dirección de la app: recargarla no da 404", () => {
  const rutas = leer("scripts", "sitio", "rutas.mjs");
  assert.match(rutas, /RUTAS_DE_LA_APP = \[[\s\S]*?"hoy",[\s\S]*?\]/);
  assert.match(rutas, /CERRADAS_EN_ROBOTS = \[[\s\S]*?"\/hoy",[\s\S]*?\]/);
});

prueba("los enlaces del correo (montaje y guía) no pasan por el armazón nuevo", () => {
  // Sin quitar comentarios: `path="/*"` se leería como el comienzo de uno.
  const app = leer("src", "App.tsx");
  assert.match(app, /if \(TOKEN_GUIA\) return <Pantalla><GuiaDeMontaje \/><\/Pantalla>;\s*if \(TOKEN_MONTAJE\) return <Pantalla><Montaje \/><\/Pantalla>;/);
  assert.doesNotMatch(app, /disenoNuevo|from "\.\/estructura"/, "App.tsx no tiene por qué saber del diseño nuevo");
});

console.log("\nestructura · Tus sedes: los números salen de los datos");

const cara = (dispo, reservada = false) => ({ dispo, reservada });

prueba("el estado de cada cara es la regla de la clave del plano de Indicadores", () => {
  assert.equal(R.estadoDeLaCara(cara("libre")), "libre");
  assert.equal(R.estadoDeLaCara(cara("tomado")), "vendido");
  assert.equal(R.estadoDeLaCara(cara("libre", true)), "apartado");
  assert.equal(R.estadoDeLaCara(cara("tomado", true)), "apartado");
  // Vendido en parte manda sobre la reserva (se puede vender lo que queda).
  assert.equal(R.estadoDeLaCara(cara("parcial", true)), "parte");
  assert.equal(R.estadoDeLaCara(cara("parcial")), "parte");
});

prueba("la cuenta de los cuatro estados suma el total, y cada cara dice el suyo (lo que pinta la miniatura)", () => {
  const c = R.contarEstados([
    ["f1-A", cara("libre")], ["f1-B", cara("tomado")], ["f2-A", cara("libre", true)],
    ["f3-A", cara("parcial")], ["f4-A", cara("libre")], ["f4-B", cara("tomado", true)],
  ]);
  assert.deepEqual([c.total, c.libre, c.vendido, c.apartado, c.parte], [6, 2, 1, 2, 1]);
  assert.equal(c.libre + c.vendido + c.apartado + c.parte, c.total);
  assert.equal(c.porCara["f2-A"], "apartado");
  assert.equal(c.porCara["f3-A"], "parte");
  const t = R.tramosDeLaBarra(c);
  assert.deepEqual(t.map((x) => x.id), ["libre", "vendido", "apartado", "parte"]);
  assert.ok(Math.abs(t.reduce((s, x) => s + x.pct, 0) - 100) < 1e-9);
  assert.deepEqual(R.tramosDeLaBarra(R.contarEstados([])).map((x) => x.pct), [0, 0, 0, 0]);
});

prueba("«Te toca a ti»: los avisos de Pendientes, de lo de hoy a lo que es para corregir; los de planogramas aparte", () => {
  const avisos = R.ordenarAvisos([
    { seccion: "bajo_tarifa", clave: "bt-1" },
    { seccion: "por_vencer", clave: "pv-1" },
    { seccion: "vencidos", clave: "v-1" },
    { seccion: "planograma_por_revisar", clave: "pp-1" },
    { seccion: "reservas", clave: "r-1", dias: 0 },
    { seccion: "reservas", clave: "r-2", dias: 3 },
  ]);
  assert.deepEqual(avisos.map((a) => a.clave), ["v-1", "pp-1", "r-1", "pv-1", "r-2", "bt-1"]);
  assert.deepEqual(avisos.map((a) => a.grupo), ["hoy", "hoy", "hoy", "dias30", "dias30", "corregir"]);
  const t = R.teTocaATi(avisos);
  assert.deepEqual([t.total, t.ventas, t.planogramas], [6, 5, 1]);
  assert.deepEqual(t.primeros.map((a) => a.clave), ["v-1", "pp-1", "r-1"]);
  assert.equal(R.queDiceElAviso(avisos[3]), "En ventas: por vencer en 30 días");
  assert.equal(R.queDiceElAviso(avisos[1]), "En planogramas: planograma montado por revisar");
});

prueba("la cuenta es la de la pantalla comercial (no hay otra): canon del mes, «Por vencer», la clave y Pendientes", () => {
  const v = sinComentarios(leer("src", "pages", "DashboardView.tsx"));
  const tramo = v.slice(v.indexOf("const cuentaDeLaSede = useMemo"), v.indexOf("if (cuentaDeLaSede) alContar?.(cuentaDeLaSede);"));
  assert.ok(tramo.length > 100, "no está la cuenta de la sede");
  assert.match(tramo, /filasSupervisar\.get\(clave\)\?\.dispo/);
  assert.match(tramo, /reservada: reservadaEnElPlano\(f, face\)/);
  assert.match(tramo, /canonAlMes: isAdmin \? canonDelMes : null/);
  assert.match(tramo, /vencen30: kpis\.expiring\.length/);
  assert.match(tramo, /avisos: ordenarAvisos\(conCodigo\)/);
  // La copia de otra sede no manda la pastilla ni toma lo que es de la pantalla a la vista.
  assert.match(v, /const mandaLaCuenta = modoEfectivo === "supervisar" && !sedeFija;/);
  assert.match(v, /if \(!pedidoFicha \|\| sedeFija\) return;/);
  assert.match(v, /useFixtureStore\(\(s\) => \(sedeFija \? s\.fixturesBySede\[sedeFija\] \?\? SIN_MUEBLES : selectFixtures\(s\)\)\)/);
  const c = sinComentarios(leer("src", "components", "Estructura", "CuentaDeLaSede.tsx"));
  assert.match(c, /<DashboardView soloLaCuenta sedeFija=\{sede\} alContar=\{alContar\} modo="supervisar"/);
});

prueba("a quien monta no se le muestra plata: ni el contratado al mes, ni montos", () => {
  const cuenta = { sede: "X", estados: R.contarEstados([]), canonAlMes: 1_800_000, vencen30: 2, avisos: [] };
  assert.equal(R.cuentaParaMostrar(cuenta, false).canonAlMes, null);
  assert.equal(R.cuentaParaMostrar(cuenta, true).canonAlMes, 1_800_000);
  const t = sinComentarios(leer("src", "components", "Estructura", "TusSedes.tsx"));
  assert.match(t, /cuentaParaMostrar\(cuentas\[s\], esAdmin\)/);
  assert.match(t, /\{esAdmin && cuenta!\.canonAlMes !== null && \(/, "el contratado se dibuja sin mirar el rol");
  assert.equal((t.match(/pesosCompletos\(/g) ?? []).length, 1, "otra cifra de plata en «Tus sedes»");
  // La miniatura no lleva nombres ni plata: sólo la forma y el estado.
  const mini = sinComentarios(leer("src", "components", "Estructura", "MiniaturaDeSede.tsx"));
  assert.doesNotMatch(mini, /supplierName|negotiatedValue|<text/);
});

prueba("la plata se escribe entera y la fecha como «16 dic 2026»", () => {
  assert.equal(R.pesosCompletos(1_800_000), "$ 1.800.000");
  assert.equal(R.pesosCompletos(4955000.4), "$ 4.955.000");
  const b = sinComentarios(leer("src", "components", "Estructura", "BarraDeLaSede.tsx"));
  assert.match(b, /Hoy, \{fechaCorta\(hoyEnColombia\(\)\)\}/);
});

prueba("cambiar de sede es volver a «Tus sedes»: la barra de la sede no tiene selector", () => {
  const b = sinComentarios(leer("src", "components", "Estructura", "BarraDeLaSede.tsx"));
  assert.doesNotMatch(b, /<select|setSede/);
  assert.match(b, /<Link to="\/" className="dn-btn dn-btn-fantasma dn-btn-chico dn-volver" data-volver-sedes>/);
  const d = sinComentarios(leer("src", "pages", "Dashboard.tsx"));
  assert.match(d, /<Link to="\/" className="dn-logo" aria-label="RECABRA: ir a tus sedes"/);
  // Entrar a otra sede con un contrato a medio cargar pregunta, como el selector.
  assert.match(d, /if \(useArmazon\.getState\(\)\.borradorDeVenta && s !== useFixtureStore\.getState\(\)\.sede\) \{/);
});

prueba("sin ámbar, oro ni ocre en lo nuevo, y los colores de estado de tokens.md", () => {
  const css = leer("src", "components", "Estructura", "estructura.css");
  for (const hex of ["#047857", "#B42318", "#DD6B20", "#9A4A0F", "#1D6FD8", "#175CD3", "#0F172A", "#546072", "#606A7E", "#7D8696"]) {
    assert.ok(css.includes(hex), `falta ${hex}`);
  }
  for (const prohibido of [/#F5A524/i, /#CE8A0A/i, /#F08519/i, /amber|ámbar|gold|ocre/i]) {
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), prohibido);
  }
});

console.log(`\n${hechas} pruebas pasaron${process.exitCode ? " — HAY FALLAS" : ""}\n`);
