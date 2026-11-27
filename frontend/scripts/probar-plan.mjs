/**
 * El plan gratis que pasa a pago al querer hacer contratos (2026-11-23)
 *   npm run probar:plan
 *
 * ── Por qué existe este archivo ──────────────────────────────────────────────
 *
 * Un supermercado que se funda por el autoservicio nace en plan gratis: el
 * plano, los muebles y conocer el sistema; contratos, reservas, planogramas y
 * la integración con el ERP son del plan pago (2026-11-26). La autoridad es el servidor (`backend/app/plan.py`:
 * 402 con `X-Plan: gratis`; lo prueban `tests/test_compuerta_del_plan.py` y
 * `tests/test_plan_gratis.py`). Acá va lo que tiene que cumplir la PANTALLA:
 *
 *   · el 402 del plan se reconoce por SU cabecera y no por la de la cobranza, y
 *     abre «Activar el plan» desde cualquier pantalla, sólo a quien administra;
 *   · Contratos pregunta el plan ANTES de mandar nada y de tocar el plano, así
 *     lo que se armó no se pierde;
 *   · quién ve qué lo decide el servidor: la pantalla no esconde nada con un
 *     `if` de rol, sólo dibuja lo que llega; ningún monto escrito a mano;
 *   · el plan no se guarda en el navegador (lleva precio y datos para pagar);
 *   · un solo amarillo por archivo y `var(--signal)` sólo en `.btn-principal`;
 *   · el diálogo es un diálogo de verdad y baja recién cuando se abre;
 *   · el pago en línea con Wompi (2026-11-25) en sus dos modos: apagado (el
 *     servidor no manda `como_se_paga.en_linea`), todo como antes —un precio,
 *     sólo transferencia, «No se usa pasarela»—; encendido, los dos precios y
 *     las dos formas de pagar, con los textos que aprobó el dueño.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (p) => readFileSync(join(raiz, p), "utf8");
const leerPy = (p) => readFileSync(join(raiz, "../backend/app", p), "utf8");
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

let hechas = 0;
const prueba = async (n, fn) => {
  try { await fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message.split("\n").join("\n         ")); process.exitCode = 1; }
};

const r = await build({
  stdin: { contents: 'export * as P from "./src/api/porElPlan.ts";', resolveDir: raiz, loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent",
});
const { P } = await import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));

const ARCHIVOS = [
  "src/components/Plan/ActivarElPlan.tsx", "src/components/Plan/PlanEnPantalla.tsx", "src/components/Plan/usePlan.ts",
  "src/store/planStore.ts", "src/api/plan.ts", "src/api/porElPlan.ts", "src/components/plataforma/cartera-planes.tsx",
  "src/pages/PlanesYPrecio.tsx", "src/components/Plan/FormasDePago.tsx", "src/pages/PagoEnLineaVuelta.tsx",
];
/** Las dos formas de pagar tienen un botón principal cada una (lo aprobó el
 *  dueño en el dibujo del 2026-11-25): «Pagar en línea» y «Pedir la activación». */
const DOS_PRINCIPALES = new Set(["src/components/Plan/FormasDePago.tsx"]);

console.log("plan · el 402 del plan gratis");

await prueba("se reconoce por `X-Plan: gratis`, no por el 402 a secas ni por la cabecera de la cobranza", () => {
  const con = (status, headers) => ({ response: { status, headers } });
  assert.equal(P.esPorElPlan(con(402, { "x-plan": "gratis" })), true);
  assert.equal(P.esPorElPlan(con(402, { "x-plan": " GRATIS " })), true);
  assert.equal(P.esPorElPlan(con(402, { "x-estado-cuenta": "solo_lectura" })), false, "ése es el corte de la cobranza");
  assert.equal(P.esPorElPlan(con(402, {})), false);
  assert.equal(P.esPorElPlan(con(402, { "x-plan": "pago" })), false);
  assert.equal(P.esPorElPlan(con(409, { "x-plan": "gratis" })), false);
  assert.equal(P.esPorElPlan(con(403, { "x-plan": "gratis" })), false);
  for (const raro of [null, undefined, {}, new Error("red"), { response: null }]) assert.equal(P.esPorElPlan(raro), false);
  // La misma cabecera y el mismo valor que escribe el servidor.
  const py = leerPy("plan.py");
  assert.match(py, /CABECERA_PLAN = "X-Plan"/);
  assert.match(py, /PLAN_GRATIS = "gratis"/);
  assert.match(py, /status_code=402/);
});

await prueba("el interceptor abre «Activar el plan» sólo a quien administra, y no lo confunde con el estado de cuenta", () => {
  const c = sinComentarios(leer("src/api/client.ts"));
  assert.match(c, /else if \(esPorElPlan\(err\)\) \{\s*if \(useAuthStore\.getState\(\)\.role === "admin"\) usePlanStore\.getState\(\)\.abrir\(\);\s*\} else \{\s*const estado = estadoDelCorte\(err\);/,
    "el 402 del plan tiene que mirarse ANTES que el del estado de cuenta, y abrir sólo para administración");
  assert.ok(!/marcarEstadoCuenta[^;]*plan/i.test(c), "el plan no se anota como estado de cuenta");
});

console.log("\nplan · Contratos");

await prueba("«Guardar contrato» y «Reservar» preguntan el plan antes de mandar nada y de tocar el plano", () => {
  const c = sinComentarios(leer("src/components/Contrato/Contrato.tsx"));
  const guardar = c.slice(c.indexOf("async function guardar()"));
  const iPlan = guardar.indexOf("await sigueGratis()");
  assert.ok(iPlan > 0, "guardar() no pregunta el plan");
  for (const [despues, que] of [['setEstado("guardando")', "el estado «guardando»"], ["planoPendiente.escribir()", "escribir el plano"],
    ["guardarContrato(lo)", "mandar el contrato"], ["setRechazo(null)", "borrar el rechazo anterior"]]) {
    assert.ok(guardar.indexOf(despues) > iPlan, `${que} va después de preguntar el plan`);
  }
  assert.match(guardar, /if \(await sigueGratis\(\)\) \{\s*abrirActivarElPlan\(\);\s*return;\s*\}/, "en plan gratis se abre el diálogo y NO se sigue");
  // Lo armado no se toca: entre la pregunta y el `return` no hay un solo `set…(`.
  const tramo = guardar.slice(iPlan, guardar.indexOf("return;", iPlan));
  assert.ok(!/\bset[A-Z]\w*\(/.test(tramo), "abrir «Activar el plan» no puede vaciar nada del contrato");
});

await prueba("si el plan ya está activo (o no se puede preguntar), se manda el pedido: decide el servidor", () => {
  const u = sinComentarios(leer("src/components/Plan/usePlan.ts"));
  const f = u.slice(u.indexOf("export async function sigueGratis"), u.indexOf("export function abrirActivarElPlan"));
  assert.match(f, /if \(antes && antes\.plan !== "gratis"\) return false;/, "con el plan activo no se vuelve a preguntar");
  assert.match(f, /const ahora = await leerPlan\(\);\s*return ahora\?\.plan === "gratis";/, "se relee: la operadora pudo activarlo");
  assert.match(u, /catch \{\s*return null;\s*\}/, "sin red, `leerPlan` devuelve null (y `sigueGratis`, false)");
});

console.log("\nplan · quién ve qué");

await prueba("la pantalla dibuja lo que manda el servidor: el precio y cómo se paga sólo si llegaron", () => {
  const d = sinComentarios(leer("src/components/Plan/ActivarElPlan.tsx"));
  assert.match(d, /\{plan\?\.duena && pago && !enLinea && \(\s*<dl className="plan-datos" data-plata>/, "la plata se dibuja sin que el servidor la haya mandado");
  // Con el pago en línea: las dos formas, sólo si el servidor mandó `en_linea` (sólo al dueño).
  assert.match(d, /const enLinea = !!\(plan\?\.duena && pago\?\.en_linea && plan\.precio\);/, "las dos formas de pagar se dibujan sin que el servidor las mande");
  assert.match(d, /\{enLinea && plan && \(\s*<FormasDePago/, "con el pago en línea no se dibujan las dos formas");
  assert.match(d, /plan\.precio\s*\? <>\s*<span className="cifra">\{pesos\(plan\.precio\.valor_cop\)\}<\/span>/, "el precio no sale de `plan.precio`");
  assert.match(d, /: "Todavía no está publicado\. Al pedir la activación, RECABRA te escribe con el valor antes de cobrarte nada\."/, "sin precio no se dice que RECABRA escribe con el valor");
  assert.match(d, /\{plan && !plan\.duena && \(\s*<p data-pedirselo>/, "al administrador no se le dice a quién pedírselo");
  assert.match(d, /\{!activo && plan\?\.duena && !pedida && !enLinea && \(\s*<button type="button" className="btn-principal"/, "«Pedir la activación» es sólo del dueño y sólo si no se pidió");
  // El servidor es quien recorta por rol.
  const py = leerPy("services/plan.py");
  assert.match(py, /if not es_admin or plan != PLAN_GRATIS:\s*return cuerpo/, "al trabajador le llega algo más que el plan");
  assert.match(py, /if not es_duena:\s*cuerpo\["duenos"\] = [^\n]+\s*return cuerpo/, "a un administrador le llega el precio o cómo se paga");
});

await prueba("ningún monto escrito a mano, y ningún `$` fuera de `pesos()` / `plata()`", () => {
  for (const a of ARCHIVOS) {
    const t = sinComentarios(leer(a));
    assert.ok(!/\$\s?\d/.test(t), `${a} tiene un monto escrito`);
    assert.ok(!/\b\d{1,3}\.\d{3}\.\d{3}\b/.test(t), `${a} tiene una cifra en pesos escrita`);
  }
});

await prueba("el plan no se guarda en el navegador", () => {
  const s = sinComentarios(leer("src/store/planStore.ts"));
  assert.ok(!/persist|localStorage|sessionStorage/.test(s), "el store del plan se persiste");
  for (const a of ARCHIVOS) assert.ok(!/localStorage|sessionStorage/.test(sinComentarios(leer(a))), `${a} escribe en el navegador`);
  const u = sinComentarios(leer("src/components/Plan/usePlan.ts"));
  assert.match(u, /if \(useAuthStore\.getState\(\)\.token === token\) usePlanStore\.getState\(\)\.setPlan\(plan, token\);/, "el plan de una sesión no puede quedar en otra");
});

await prueba("al trabajador no se le abre el diálogo ni se le ofrece activar o borrar", () => {
  const dash = sinComentarios(leer("src/pages/Dashboard.tsx"));
  assert.match(dash, /\{planAbierto && isAdmin && \(\s*<Suspense fallback=\{null\}>\s*<ActivarElPlan/, "el diálogo se monta sin isAdmin");
  const p = sinComentarios(leer("src/components/Plan/PlanEnPantalla.tsx"));
  assert.match(p, /if \(!esAdmin \|\| plan\?\.plan !== "gratis"\) return null;/, "el renglón del Inicio se le muestra al trabajador");
  assert.match(p, /\{esAdmin && \(\s*<button type="button" role="menuitem"/, "«Activar el plan» del menú de la cuenta se le muestra al trabajador");
  assert.match(p, /\{esAdmin && \(\s*<button type="button" onClick=\{\(\) => setPreguntando\(true\)\} data-borrar-ejemplo>/, "«Borrar la sede de ejemplo» se le muestra al trabajador");
});

console.log("\nplan · la pantalla");

await prueba("un solo amarillo por archivo, y el color de señal sólo en `.btn-principal`", () => {
  for (const a of [...ARCHIVOS, "src/plan.css"]) {
    const t = sinComentarios(leer(a));
    assert.ok((t.match(/btn-principal/g) ?? []).length <= (DOS_PRINCIPALES.has(a) ? 2 : 1) || a === "src/plan.css", `${a} tiene más de un btn-principal`);
    assert.ok(!/var\(--signal/.test(t), `${a} usa var(--signal) fuera de btn-principal`);
    assert.ok(!/#fff\b|#ffffff\b/i.test(t), `${a} escribe blanco a mano (va --accent-ink)`);
  }
  assert.equal((sinComentarios(leer("src/components/Plan/PlanEnPantalla.tsx")).match(/btn-principal/g) ?? []).length, 0, "el rótulo del plan no lleva amarillo");
  const css = leer("src/plan.css");
  assert.match(css, /\.franja-ejemplo \.marca \{[^}]*background: var\(--accent\); color: var\(--accent-ink\);/, "sobre el acento va --accent-ink");
});

await prueba("«Activar el plan» es un diálogo de verdad y baja recién cuando se abre", () => {
  const d = sinComentarios(leer("src/components/Plan/ActivarElPlan.tsx"));
  for (const [re, que] of [[/role="dialog"/, "role=dialog"], [/aria-modal="true"/, "aria-modal"], [/aria-labelledby=\{titulo\}/, "título"],
    [/useModalAbierto\(\)/, "se lleva el amarillo"], [/data-capa-modal/, "capa modal"], [/setAttribute\("inert", ""\)/, "inert"],
    [/window\.addEventListener\("keydown", tecla, true\)/, "Escape en la ventana (el foco puede caer al body)"], [/e\.key !== "Escape"/, "Escape"], [/createPortal\(/, "portal"], [/antes\.focus\(\)/, "devuelve el foco"]]) {
    assert.match(d, re, `falta: ${que}`);
  }
  const dash = sinComentarios(leer("src/pages/Dashboard.tsx"));
  assert.match(dash, /const ActivarElPlan = lazy\(\(\) => import\("\.\.\/components\/Plan\/ActivarElPlan"\)\);/, "el diálogo entra al pedazo de entrada");
  assert.ok(!/import ActivarElPlan from/.test(dash));
  // La pantalla de atrás no se desmonta: el diálogo va al final del tablero.
  assert.ok(dash.indexOf("<ActivarElPlan") > dash.indexOf("<main"), "el diálogo se dibuja antes que las pantallas");
});

await prueba("la sede de ejemplo se borra por el camino del store, que la suelta de este navegador", () => {
  const p = sinComentarios(leer("src/components/Plan/PlanEnPantalla.tsx"));
  assert.match(p, /const r = await estado\.removeSede\(sede\);/, "borrarla sin `removeSede` deja la copia local, que el navegador vuelve a subir");
  const py = leerPy("routers/layout.py");
  assert.match(py, /if sede_de_ejemplo\.es_de_ejemplo\(db, sede\):\s*hecho = sede_de_ejemplo\.borrar\(db\)/, "`DELETE /layout/{sede}` no borra de verdad la sede de ejemplo");
  assert.match(py, /sede_de_ejemplo\.es_resto_del_ejemplo\(db, sede, fixtures\)/, "otra pestaña puede resucitar la sede de ejemplo");
});

await prueba("los textos: voseo, fechas cortas, y lo que la portada puede decir del plan gratis sale del servidor", () => {
  const d = sinComentarios(leer("src/components/Plan/ActivarElPlan.tsx"));
  assert.match(d, /Solicitud enviada el \{fechaCorta\(pedida\.enviada_el\)\}/);
  assert.ok(!/\busted\b|\bsu plan\b/i.test(d), "la pantalla va en voseo (los correos de cobro, en usted)");
  const py = leerPy("services/plan.py");
  assert.match(py, /asunto = "Su plan de RECABRA está activo"/, "el correo de cobro va en usted");
  for (const frase of ["Dibujar el plano de tus sedes y sus muebles", "Invitar a tu equipo", "Hacer contratos y reservas con tus proveedores"]) {
    assert.ok(py.includes(frase), `falta en lo que incluye cada plan: ${frase}`);
  }
});

console.log("plan · el módulo «Planes y precio» y el precio en Contratos (dibujados de verdad)");

// Lo que se ve, dibujado con `react-dom/server` a partir del plan tal como lo
// manda `GET /clientes/mi-plan` (las dos vistas no leen nada: reciben el plan).
// Dentro del proyecto (no en /tmp): react queda externo y node lo busca
// subiendo desde la carpeta del archivo.
const { writeFileSync, rmSync } = await import("node:fs");
const { pathToFileURL } = await import("node:url");
const salidaPlanes = join(aqui, ".planes-bundle.mjs");
const paquete = await build({
  stdin: { contents: `
    export { VistaDePlanes } from "./src/pages/PlanesYPrecio.tsx";
    export { LineaDelPlanEnContratos, LineaDelPlanEnPlanogramas } from "./src/components/Plan/PlanEnPantalla.tsx";
    export { FormasDePago } from "./src/components/Plan/FormasDePago.tsx";
    export { RUTA_DE, NOMBRE_DE, moduloDeRuta, puedeAbrir } from "./src/modulos.ts";
  `, resolveDir: raiz, loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
  loader: { ".css": "empty" }, define: { "import.meta.env": "{}" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "axios", "firebase", "firebase/*"],
});
writeFileSync(salidaPlanes, paquete.outputFiles[0].text);
let PL;
try { PL = await import(pathToFileURL(salidaPlanes).href); } finally { rmSync(salidaPlanes, { force: true }); }
const { createElement: h } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/ ([.:,])/g, "$1").trim();
const nada = () => {};
const pagina = (plan, mas = {}) => texto(renderToStaticMarkup(h(PL.VistaDePlanes, {
  plan, leyendo: false, pidiendo: false, error: "", onPedir: nada, onReintentar: nada, onVerSuscripcion: nada, ...mas,
})));
const linea = (plan, esAdmin = true) => texto(renderToStaticMarkup(h(PL.LineaDelPlanEnContratos, { plan, esAdmin, onVerPlanes: nada })));
const INCLUYE = { incluye_gratis: ["Dibujar el plano de cada sede"], incluye_pago: ["Contratos y reservas"] };
const PRECIO = { valor_cop: 490000, unidad: "sede_mes", descuento: { desde_sede: 6, pct: 20, valor_cop: 392000 }, cotizar_mas_de_sedes: 10 };
const PAGO = { medio: "transferencia", instrucciones: null, instrucciones_al_pedir: true };
const DUENIO = { plan: "gratis", duena: true, sede_de_ejemplo: null, solicitud: null, ...INCLUYE, precio: PRECIO, como_se_paga: PAGO };
const ADMIN = { plan: "gratis", duena: false, sede_de_ejemplo: null, solicitud: null, ...INCLUYE, duenos: ["Ana Dueña"] };

await prueba("«Planes y precio» es un módulo con dirección propia, sólo de administración, y no pisa `/precios` del sitio", () => {
  assert.equal(PL.RUTA_DE.planes, "/planes");
  assert.equal(PL.moduloDeRuta("/planes"), "planes");
  assert.equal(PL.moduloDeRuta("/precios"), null, "`/precios` es la página pública, no un módulo");
  assert.equal(PL.NOMBRE_DE.planes, "Planes y precio");
  assert.equal(PL.puedeAbrir("planes", true), true);
  assert.equal(PL.puedeAbrir("planes", false), false, "quien no administra no entra");
  const menu = leer("src/components/Armazon/MenuDeModulos.tsx");
  assert.match(menu, /<Link to=\{RUTA_DE\.planes\}[\s\S]{0,400}Planes y precio/, "no está en el menú lateral");
  assert.match(leer("src/pages/Dashboard.tsx"), /data-fila-planes[\s\S]{0,200}Planes y precio/, "no está en el menú de la cuenta (el camino en el teléfono)");
  assert.match(leer("src/pages/Dashboard.tsx"), /const PlanesYPrecio = lazy\(\(\) => import\("\.\/PlanesYPrecio"\)\)/, "el módulo no baja aparte");
  assert.ok(leer("scripts/sitio/rutas.mjs").includes('"planes"'), "el servidor no la reconoce como dirección de la app: recargarla daría 404");
});

await prueba("al dueño, en plan gratis: los dos planes, el precio que mandó el servidor, el descuento y «Pedir la activación»", () => {
  const t = pagina(DUENIO);
  assert.match(t, /Planes y precio/);
  assert.match(t, /Tu plan: Plan gratis/);
  assert.match(t, /Plan gratis Sin costo/);
  assert.match(t, /Plan pago \$ 490\.000 al mes por sede/);
  assert.match(t, /Con 6 sedes o más, cada sede cuesta \$ 392\.000 al mes \(20 % menos\)\. Con más de 10 sedes, el valor se cotiza\./);
  assert.match(t, /Dibujar el plano de cada sede/);
  assert.match(t, /Contratos y reservas/);
  assert.match(t, /Los datos para transferir aparecen aquí al pedir la activación\./);
  assert.match(t, /Pedir la activación/);
  // Sin precio configurado no se inventa un número.
  const sin = pagina({ ...DUENIO, precio: null });
  assert.doesNotMatch(sin, /\$/);
  assert.match(sin, /El valor todavía no está publicado/);
  // Con la solicitud enviada: lo dice, muestra los datos y ya no ofrece pedirla.
  const pedida = pagina({ ...DUENIO, solicitud: { enviada_en: "2026-11-23T15:00:00Z", enviada_el: "2026-11-23" },
    como_se_paga: { ...PAGO, instrucciones: "Banco de Ejemplo · 000-111" } });
  assert.match(pedida, /Solicitud enviada el 23 nov 2026\./);
  assert.match(pedida, /Banco de Ejemplo · 000-111/);
  assert.doesNotMatch(pedida, /Pedir la activación/);
});

await prueba("a un administrador que no es dueño: los planes y a quién pedírselo, sin un monto ni datos para pagar", () => {
  const t = pagina(ADMIN);
  assert.match(t, /El precio y la activación los ve el dueño del supermercado \(Ana Dueña\)\./);
  assert.doesNotMatch(t, /\$|transfer|Pedir la activación/i);
  assert.match(t, /Contratos y reservas/);
});

await prueba("con el plan activo no hay precio de lista: dice que está activo y lleva a la suscripción", () => {
  const t = pagina({ plan: "pago", duena: true, sede_de_ejemplo: null });
  assert.match(t, /Tu plan: Plan pago, activo/);
  assert.match(t, /Ver suscripción y facturación/);
  assert.doesNotMatch(t, /\$|Pedir la activación|Sin costo/);
});

await prueba("sin poder leer el plan no se dibuja un plan inventado", () => {
  const t = pagina(null, { leyendo: true });
  assert.match(t, /Leyendo tu plan/);
  assert.doesNotMatch(t, /Plan gratis|Plan pago|\$/);
  // Y si la lectura falló, lo dice y ofrece reintentar: no queda «leyendo» para siempre.
  const fallo = pagina(null);
  assert.match(fallo, /No se pudo leer tu plan\./);
  assert.match(fallo, /Reintentar/);
  assert.doesNotMatch(fallo, /Plan gratis|Plan pago|\$/);
});

await prueba("en Contratos el precio aparece otra vez mientras se arma el contrato: al dueño con el monto, al administrador sin él", () => {
  assert.equal(linea(DUENIO), "Plan gratis Puedes armar el contrato y ver el total. Para guardarlo hace falta el plan pago: $ 490.000 al mes por sede. Ver planes y precio");
  assert.equal(linea(ADMIN), "Plan gratis Puedes armar el contrato y ver el total. Para guardarlo hace falta el plan pago. Ver planes y precio");
  assert.equal(linea({ ...DUENIO, precio: null }), linea(ADMIN), "sin precio configurado no se inventa un número");
  assert.equal(linea(DUENIO, false), "", "al trabajador no se le dibuja");
  assert.equal(linea({ plan: "pago", duena: true, sede_de_ejemplo: null }), "", "con el plan activo no dice nada");
  assert.equal(linea(null), "", "sin haber leído el plan no dice nada");
  const tablero = leer("src/pages/Dashboard.tsx");
  assert.match(tablero, /\{efectivo === "contratos" && <PlanEnContratos esAdmin=\{isAdmin\} onVerPlanes=\{\(\) => ir\("planes"\)\} \/>\}\s*\{\/\*[^*]*\*\/\}\s*<main/, "la línea no está montada en Contratos, antes del área (adentro le robaría alto a la pantalla)");
  assert.match(tablero, /onVerPlanes=\{efectivo === "planes" \? undefined : \(\) => \{ usePlanStore\.getState\(\)\.cerrar\(\); ir\("planes"\); \}\}/, "«Activar el plan» no lleva al módulo");
});

console.log("plan · el pago en línea con Wompi (2026-11-25), encendido");

// Lo que manda el servidor con las cuatro variables cargadas (sólo al dueño).
const EN_LINEA = { valor_cop: 507000, unidad: "sede_mes", ahorro_cop: 17000, sedes: 1, total_cop: 507000,
  descuento: { desde_sede: 6, pct: 20, valor_cop: 405600 } };
const DUENIO_EN_LINEA = { ...DUENIO, como_se_paga: { ...PAGO, en_linea: EN_LINEA } };
const formas = (plan, mas = {}) => texto(renderToStaticMarkup(h(PL.FormasDePago, {
  plan, pidiendo: false, pagando: false, onPedir: nada, onPagar: nada, ...mas,
})));

await prueba("apagado (sin `en_linea`), todo como antes: un precio, sólo transferencia y «No se usa pasarela»", () => {
  assert.equal(formas(DUENIO), "", "las dos formas se dibujan sin el pago en línea");
  const t = pagina(DUENIO);
  assert.match(t, /No se usa pasarela ni se piden datos de tarjeta\./);
  assert.doesNotMatch(t, /en línea|Wompi|507/);
  const d = sinComentarios(leer("src/components/Plan/ActivarElPlan.tsx"));
  assert.match(d, /Por transferencia\. Cuando llega el pago, RECABRA activa tu plan y te avisa por correo\. No se usa\s+pasarela ni se piden datos de tarjeta\./);
});

await prueba("encendido: las dos tarjetas con los textos aprobados, palabra por palabra", () => {
  const t = formas(DUENIO_EN_LINEA);
  assert.match(t, /^Pagar en línea \$ 507\.000 por sede al mes Tarjeta, PSE o Bancolombia\. Tu plan se activa al instante\. Pagar en línea /);
  assert.match(t, /Pagar por transferencia \$ 490\.000 por sede al mes Ahorras \$ 17\.000 por sede\. RECABRA activa tu plan cuando ve el pago en el banco\. Pedir la activación/);
  assert.match(t, /Con 6 sedes o más, 20 % menos en las dos formas de pago: cada sede cuesta \$ 405\.600 en línea o \$ 392\.000 por transferencia\. Con más de 10 sedes, el valor se cotiza\.$/);
  assert.doesNotMatch(t, /recargo|pasarela/i);
  // Después de pedir la activación: los datos para transferir en la tarjeta, y en línea se sigue pudiendo pagar.
  const pedida = formas({ ...DUENIO_EN_LINEA, solicitud: { enviada_en: "2026-11-25T15:00:00Z", enviada_el: "2026-11-25" },
    como_se_paga: { ...PAGO, instrucciones: "Banco de ejemplo · 000-000000-00", en_linea: EN_LINEA } });
  assert.match(pedida, /Banco de ejemplo · 000-000000-00/);
  assert.match(pedida, /Pagar en línea/);
  assert.doesNotMatch(pedida, /Pedir la activación/);
  // Con más sedes de las que se cotizan, no hay botón de pago en línea.
  const cotiza = formas({ ...DUENIO_EN_LINEA, como_se_paga: { ...PAGO, en_linea: { ...EN_LINEA, sedes: 12, total_cop: null } } });
  assert.match(cotiza, /Con tus 12 sedes, el valor se cotiza: pide la activación\./);
  assert.doesNotMatch(cotiza, /Abriendo Wompi|Pagar en línea Pagar/);
  // Con varias sedes, el total que se paga en línea.
  assert.match(formas({ ...DUENIO_EN_LINEA, como_se_paga: { ...PAGO, en_linea: { ...EN_LINEA, sedes: 3, total_cop: 1521000 } } }),
    /Por tus 3 sedes: \$ 1\.521\.000 al mes\./);
});

await prueba("encendido: «Planes y precio» con los dos precios y sin «sin pasarela»; el administrador, sin plata", () => {
  const t = pagina(DUENIO_EN_LINEA);
  assert.match(t, /Plan pago \$ 507\.000 por sede al mes en línea O \$ 490\.000 por sede al mes por transferencia, con descuento\./);
  assert.match(t, /Ahorras \$ 17\.000 por sede\./);
  assert.doesNotMatch(t, /No se usa pasarela/);
  assert.equal((t.match(/Con 6 sedes o más/g) ?? []).length, 1, "el descuento por sedes se dice una sola vez");
  const admin = pagina(ADMIN);
  assert.doesNotMatch(admin, /\$|en línea|transfer/i);
});

await prueba("encendido: en Contratos los dos precios; al administrador, ninguno", () => {
  assert.equal(linea(DUENIO_EN_LINEA), "Plan gratis Puedes armar el contrato y ver el total. Para guardarlo hace falta el plan pago: $ 507.000 por sede al mes en línea o $ 490.000 por transferencia. Ver planes y precio");
  assert.equal(linea(ADMIN), "Plan gratis Puedes armar el contrato y ver el total. Para guardarlo hace falta el plan pago. Ver planes y precio");
});

await prueba("«Pagar en línea» va al checkout de Wompi y la vuelta no se cree: le pregunta al servidor", () => {
  // Sin quitar comentarios: la expresión de la dirección lleva «//».
  const u = leer("src/components/Plan/usePlan.ts");
  assert.ok(u.includes("^https:\\/\\/checkout\\.wompi\\.co\\/") && /\.test\(url\)\) throw new Error/.test(u), "se navega a una dirección que no es la de Wompi");
  const v = sinComentarios(leer("src/pages/PagoEnLineaVuelta.tsx"));
  assert.match(v, /getPagoEnLinea\(referencia\)/, "la vuelta no le pregunta al servidor");
  assert.doesNotMatch(v, /searchParams\.get\("id"\)|get\("status"\)|\.get\("id"\)/, "la vuelta lee el id o el estado de la dirección");
  assert.match(v, /Estamos confirmando tu pago/);
  assert.ok(leer("scripts/sitio/rutas.mjs").includes('"pago-en-linea"'), "recargar la vuelta daría 404");
});

console.log("\nplan · los planogramas y la integración con el ERP (2026-11-26)");

const lineaPl = (plan, esAdmin = true) => texto(renderToStaticMarkup(h(PL.LineaDelPlanEnPlanogramas, { plan, esAdmin, onActivar: nada })));

await prueba("en «Distribuir la cara» la línea dice que guardar es del plan pago: el precio al dueño, a quién pedírselo al resto", () => {
  assert.equal(lineaPl(DUENIO), "Plan gratis Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago: $ 490.000 al mes por sede. Activar el plan");
  assert.equal(lineaPl(DUENIO_EN_LINEA), "Plan gratis Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago: $ 507.000 por sede al mes en línea o $ 490.000 por transferencia. Activar el plan");
  assert.equal(lineaPl({ ...DUENIO, precio: null }), "Plan gratis Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago. Activar el plan", "sin precio no se inventa un número");
  assert.equal(lineaPl(ADMIN), "Plan gratis Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago: lo activa el dueño del supermercado (Ana Dueña). Activar el plan");
  // El trabajador del equipo que planifica: sin un monto ni un botón, aunque llegara uno.
  const trabajador = lineaPl({ ...DUENIO, duena: false }, false);
  assert.equal(trabajador, "Plan gratis Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago: pídeselo a quien administra.");
  assert.doesNotMatch(lineaPl(DUENIO, false), /\$|Activar/, "al trabajador nunca un precio");
  assert.equal(lineaPl({ plan: "pago", duena: true, sede_de_ejemplo: null }), "", "con el plan activo no dice nada");
  assert.equal(lineaPl(null), "");
});

await prueba("el planograma en gratis no se guarda solo y pregunta el plan ANTES de mandar (como Contratos)", () => {
  const st = sinComentarios(leer("src/store/planogramaStore.ts"));
  const armar = st.slice(st.indexOf("const armarAutoguardado"), st.indexOf("const cuerpo = ()"));
  assert.match(armar, /if \(enPlanGratis\(\)\) return;\s*reloj = setTimeout/, "en gratis se arma el autoguardado (llovería «Activar el plan»)");
  const g = st.slice(st.indexOf("guardarBorrador: async"), st.indexOf("publicar: async"));
  const iPlan = g.indexOf("await sigueGratis()");
  assert.ok(iPlan > 0 && iPlan < g.indexOf("API.guardarBorrador(") && iPlan < g.indexOf('estado: "guardando"'), "guardar no pregunta el plan antes de mandar");
  assert.match(g, /if \(automatico && enPlanGratis\(\)\) return false;/, "el autoguardado en gratis manda igual");
  assert.match(g, /if \(!automatico\) avisarDelPlan\(\);/, "el autoguardado abriría el diálogo");
  // Lo armado no se toca: entre la pregunta y el `return false` sólo cambia el estado del guardado.
  const tramo = g.slice(iPlan, g.indexOf("return false;", iPlan));
  assert.ok(!/piezas:|datos:|atras:|nuevos:/.test(tramo), "preguntar el plan vacía lo armado");
  const pub = st.slice(st.indexOf("publicar: async"), st.indexOf("descartarBorrador: async"));
  assert.ok(pub.indexOf("await sigueGratis()") > 0 && pub.indexOf("await sigueGratis()") < pub.indexOf("API.publicar("), "publicar no pregunta el plan");
  assert.match(st, /export function avisarDelPlan\(\): void \{\s*if \(useAuthStore\.getState\(\)\.role === "admin"\) usePlanStore\.getState\(\)\.abrir\(\);/, "al trabajador se le abriría el diálogo");
  // Los destinos nuevos viven en pantalla y suben al guardar, ya con el plan activo.
  assert.match(st, /export const ID_EN_PANTALLA = 2_000_000_000;/);
  assert.ok(g.indexOf("await subirLosDeEnPantalla()") > iPlan && g.indexOf("await subirLosDeEnPantalla()") < g.indexOf("API.guardarBorrador("), "los destinos en pantalla no se suben antes del borrador");
  const f = sinComentarios(leer("src/components/Planograma/FormularioDeDestino.tsx"));
  assert.match(f, /!base \? \(enPantalla \? destinoEnPantalla\(\{ sede, \.\.\.campos \}\) : await API\.crearDestino/, "en gratis el destino nuevo va al servidor");
  const pc = sinComentarios(leer("src/components/Planograma/PlanificarCara.tsx"));
  assert.match(pc, /enPantalla=\{gratis\}/);
  assert.match(pc, /onClick=\{async \(\) => \{ if \(await sigueGratis\(\)\) \{ avisarDelPlan\(\); return; \} setPublicando\(true\); \}\}/, "«Publicar» en gratis abre el formulario de publicar");
  assert.match(pc, /<LineaDelPlanEnPlanogramas plan=\{plan\} esAdmin=\{esAdmin\} onActivar=\{avisarDelPlan\} \/>/);
});

await prueba("la tarjeta «Integraciones» en gratis lo explica y lleva a «Activar el plan», sin ofrecer generar; revocar sigue", () => {
  const t = sinComentarios(leer("src/components/Integracion/TarjetaDeIntegraciones.tsx"));
  assert.match(t, /const gratis = t\.plan === "gratis";/);
  assert.match(t, /\{gratis \? \(\s*<button type="button" className="aj-btn principal" onClick=\{abrirActivarElPlan\}/, "en gratis no lleva a «Activar el plan»");
  assert.ok(t.indexOf("gratis ? (") < t.indexOf('className="int-generar"'), "en gratis se ofrece generar una llave");
  assert.match(t, /La integración con el ERP es del plan pago, sin costo aparte\./);
  assert.ok(!/\{!gratis && t\.llaves\.length > 0/.test(t), "las llaves de antes se esconden en gratis (hay que poder revocarlas)");
  const py = leerPy("routers/integracion.py");
  assert.match(py, /exigir_plan_pago\(cliente, INTEGRACION_ES_DEL_PLAN_PAGO\)/, "generar una llave no lleva la compuerta");
  assert.match(py, /"plan": plan_de\(cliente\.slug\)/, "la tarjeta no dice el plan");
});

await prueba("lo que incluye cada plan dice la verdad nueva, en el servidor y en la pantalla", () => {
  const py = leerPy("services/plan.py");
  const gratis = py.slice(py.indexOf("INCLUYE_GRATIS = ("), py.indexOf("INCLUYE_PAGO = ("));
  assert.ok(!/planograma/i.test(gratis), "los planogramas siguen en el plan gratis");
  assert.match(py, /"Armar y publicar planogramas, con su guía de montaje"/);
  assert.match(py, /\+ \(\[INCLUYE_PAGO_INTEGRACION\] if integracion_erp\.encendido\(\) else \[\]\)/, "la integración se promete apagada");
  for (const a of ["src/components/Plan/PlanEnPantalla.tsx", "src/components/Plan/ActivarElPlan.tsx", "src/pages/PlanesYPrecio.tsx", "src/pages/Landing/Landing.tsx", "src/acciones.ts", "src/pages/Plataforma.tsx"]) {
    const t = sinComentarios(leer(a));
    assert.ok(!/todo menos (los )?contratos/i.test(t), `${a}: «todo menos contratos»`);
    assert.ok(!/y armar planogramas\. "/.test(t), `${a}: los planogramas en lo gratis`);
  }
  const ini = sinComentarios(leer("src/components/Plan/PlanEnPantalla.tsx"));
  assert.match(ini, /Los contratos, las reservas y los planogramas se guardan con el plan activo\./);
});

console.log(`\n${hechas} pruebas del plan pasaron${process.exitCode ? ", hay fallas" : ""}.`);
