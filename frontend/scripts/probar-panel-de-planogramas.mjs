/**
 * Pruebas del Panel de planogramas (etapa 5 E del rediseño; dibujo aprobado,
 * MAPA §5.1 y §5.2, ronda 16 dibujos 05, 06 y 16, ronda 18): la regla, sin
 * navegador.
 *   npm run probar:panel-de-planogramas
 *
 *  · Cada cara que lleva planograma cae en UNA columna, con su frase y su
 *    botón; lo que te toca a ti manda (foto, no se pudo, borrador, crear).
 *  · Un armado (o una corrección) de 14 días o más sube a «Te toca a ti» con
 *    «Recordarle»; ya recordado hoy, «Ver el armado».
 *  · La frase que suma, la tabla (orden, búsqueda, filtro) y el CSV.
 *  · La cuenta única: «Tus sedes» y la insignia cuentan la columna.
 *  · «Hecho hoy»: cada panel lo suyo; «Armado bien» y lo de «Datos por
 *    corregir» se deshacen; «Hay que corregir», «Recordarle» y «Volver a
 *    mandarlo a armar» no; lo deshecho no vuelve a ofrecer «Deshacer».
 *  · Todo cuelga del interruptor: apagado, `/planogramas/panel` no es de nadie.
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

async function cargar(entrada) {
  const salida = join(mkdtempSync(join(tmpdir(), "ppl-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const P = await cargar("components/PanelDePlanogramas/planogramas.ts");
const H = await cargar("components/PanelDeVentas/hechoHoy.ts");
const E = await cargar("estructura.ts");
const R = await cargar("utils/resumenDeSede.ts");

const prueba = (n, fn) => {
  try { fn(); console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

const HOY = "2026-12-16";
const cara = (codigo, etapa, o = {}) => ({
  fixture_id: `f-${codigo}`, cara: o.cara ?? "A", caras: o.caras ?? 1, codigo, codigo_cara: `EJEMPLO-${codigo}${o.cara === "B" ? "-B" : ""}`,
  tipo: o.tipo ?? null, tipo_de_mueble: "gondola", comercializable: false, etapa, montaje: null,
  version: etapa === "sin" || etapa === "borrador" ? null : { id: 1, numero: o.numero ?? 1, rige_desde: o.rige ?? "2026-12-12", estado: etapa === "publicado" ? "programada" : "vigente" },
  programada: etapa === "publicado" ? { id: 2, numero: 1, rige_desde: o.rige ?? "2027-01-05" } : null,
  borrador: etapa === "borrador", borrador_en: null, productos: o.productos ?? (etapa === "sin" ? 0 : 3), destinos: o.destinos ?? [],
  desde: o.desde ?? (etapa === "sin" ? null : "2026-12-12"), espera_desde: o.espera ?? null,
  aviso: o.aviso ?? null, revision: null, fotos: [], nombre: o.caras === 2 ? `${codigo}·${o.cara ?? "A"}` : codigo, recordadoHoy: !!o.recordado,
});
/** La sede EJEMPLO del dibujo (`png/14-panel-planogramas.png`). */
const ejemplo = () => [
  cara("GON-09", "revisar", { caras: 2, cara: "B" }),
  cara("GON-10", "borrador", { desde: "2026-12-10" }),
  cara("NEV-03", "sin"),
  cara("GON-11", "sin", { caras: 2, cara: "A" }),
  cara("GON-11", "sin", { caras: 2, cara: "B" }),
  cara("GON-09", "armar", { caras: 2, cara: "A", espera: "2026-12-15", destinos: ["Galletas (ejemplo)"] }),
  cara("ISL-01", "publicado", { rige: "2027-01-05" }),
  cara("NEV-02", "bien", { numero: 3 }),
];

prueba("cada cara en una sola columna, como el dibujo: 5 te tocan a ti, 2 esperan a otros y 1 va bien", () => {
  const t = P.tableroDePlanogramas(ejemplo(), HOY, "Marta (ejemplo)");
  assert.equal(t.total, 8);
  assert.deepEqual([t.tu.length, t.otros.length, t.bien.length], [5, 2, 1]);
  assert.equal(P.fraseDelPanelDePlanogramas(t, "EJEMPLO"), "En EJEMPLO, 8 caras llevan planograma: 5 te tocan a ti, 2 esperan a otros y 1 va bien.");
  // El orden de «Te toca a ti»: la foto, el borrador viejo, las que no tienen planograma.
  assert.deepEqual(t.tu.map((x) => [x.cara.nombre, x.accion]), [
    ["GON-09·B", "revisar-foto"], ["GON-10", "abrir-borrador"], ["GON-11·A", "crear"], ["GON-11·B", "crear"], ["NEV-03", "crear"],
  ]);
  assert.equal(t.tu[1].frase, "Publicarlo con una fecha");
  assert.equal(t.tu[2].frase, "Todavía no tiene planograma");
  assert.deepEqual(t.otros.map((x) => x.frase), ["Lo arma Marta (ejemplo)", "Empieza a regir el 5 ene 2027"]);
  assert.equal(t.otros[0].accion, "recordar");
  assert.equal(t.bien[0].frase, "Armado igual a la guía");
  const una = P.fraseDelPanelDePlanogramas(P.tableroDePlanogramas([cara("NEV-02", "bien")], HOY, "x"), "SUR");
  assert.equal(una, "En SUR, 1 cara lleva planograma: 0 te tocan a ti, 0 esperan a otros y 1 va bien.");
});

prueba("el botón de cada etapa: publicar, agregar productos, abrir el borrador viejo, resolver, crear", () => {
  const de = (c) => P.tarjetaDeLaCara(c, HOY, "Marta (ejemplo)");
  assert.equal(de(cara("A", "borrador", { desde: HOY })).accion, "publicar");
  assert.deepEqual([de(cara("A", "borrador", { desde: HOY, productos: 0 })).accion, de(cara("A", "borrador", { desde: HOY, productos: 0 })).frase], ["agregar", "Agregar sus productos"]);
  assert.equal(de(cara("A", "borrador", { desde: "2026-12-13" })).accion, "abrir-borrador", "3 días o más");
  const ns = de(cara("A", "nosepudo", { aviso: { motivo_legible: "No llegó el producto" } }));
  assert.deepEqual([ns.grupo, ns.frase, ns.accion], ["tu", "No se pudo armar: no llegó el producto", "resolver"]);
  const corr = de(cara("A", "corregir", { espera: "2026-12-14" }));
  assert.deepEqual([corr.grupo, corr.frase, corr.accion], ["otros", "Marta (ejemplo) lo corrige y manda otra foto", "recordar"]);
});

prueba("un armado de 14 días o más sube a «Te toca a ti» con «Recordarle»; ya recordado hoy, «Ver el armado»", () => {
  const de = (c) => P.tarjetaDeLaCara(c, HOY, "Marta (ejemplo)");
  const viejo = de(cara("A", "armar", { espera: "2026-12-01" }));
  assert.deepEqual([viejo.grupo, viejo.frase, viejo.accion], ["tu", "Lleva 15 días sin armar", "recordar"]);
  const recordado = de(cara("A", "armar", { espera: "2026-12-01", recordado: true }));
  assert.deepEqual([recordado.grupo, recordado.frase, recordado.accion], ["tu", "Lleva 15 días sin armar · le recordaste hoy", "ver-armado"]);
  assert.equal(de(cara("A", "corregir", { espera: "2026-12-02" })).frase, "Lleva 14 días sin corregir");
  // Menos de 14 días: espera a otros; recordado hoy, sin botón.
  assert.equal(de(cara("A", "armar", { espera: "2026-12-03" })).grupo, "otros");
  assert.equal(de(cara("A", "armar", { espera: "2026-12-10", recordado: true })).accion, null);
});

prueba("la cuenta única: la insignia y «Tus sedes» cuentan la columna «Te toca a ti» (caras, no avisos)", () => {
  const cs = ejemplo();
  assert.equal(P.cuentaDelPanelDePlanogramas(cs, HOY), 5);
  const toca = R.teTocaATi([{ seccion: "planograma_por_revisar", clave: "p1", grupo: "hoy" }, { seccion: "vencidos", clave: "v1", grupo: "hoy" }],
    { n: 2, primeros: [{ clave: "a", nombre: "GON-02·A", frase: "Revisar la foto" }] },
    { n: 5, primeros: [{ clave: "EJEMPLO-GON-09-B", nombre: "GON-09·B", frase: "Revisar la foto" }, { clave: "x", nombre: "GON-10", frase: "Publicarlo con una fecha" }] });
  assert.equal(toca.ventas, 2);
  assert.equal(toca.planogramas, 5, "planogramas: las caras del panel, no los avisos");
  assert.equal(toca.total, 7);
  assert.deepEqual(toca.delPanel.map((x) => [x.nombre, x.en ?? "ventas"]), [["GON-02·A", "ventas"], ["GON-09·B", "planogramas"], ["GON-10", "planogramas"]]);
  assert.equal(toca.primeros.length, 0);
  // Sin la cuenta del panel de planogramas (todavía leyendo), sus avisos.
  assert.equal(R.teTocaATi([{ seccion: "planograma_por_revisar", clave: "p1", grupo: "hoy" }], { n: 1, primeros: [] }).planogramas, 1);
});

prueba("la tabla: primero las que tienen planograma por etapa, al final las que no; busca por producto; filtra por columna", () => {
  const t = P.tableroDePlanogramas(ejemplo(), HOY, "x");
  const f = (o) => P.filasDeLaTablaDePlanogramas(t, { grupo: "", busca: "", orden: "etapa", ...o });
  const todo = f({});
  assert.deepEqual(todo.con.map((x) => x.cara.etapa), ["borrador", "publicado", "armar", "revisar", "bien"]);
  assert.deepEqual(todo.sin.map((x) => x.cara.nombre), ["GON-11·A", "GON-11·B", "NEV-03"]);
  assert.deepEqual(f({ orden: "-etapa" }).con.map((x) => x.cara.etapa), ["bien", "revisar", "armar", "publicado", "borrador"]);
  assert.deepEqual(f({ busca: "galletas" }).con.map((x) => x.cara.nombre), ["GON-09·A"]);
  const otros = f({ grupo: "otros" });
  assert.equal(otros.con.length, 2);
  assert.equal(otros.sin.length, 0);
  assert.equal(P.desdeDeLaFila(cara("ISL-01", "publicado", { rige: "2027-01-05" })), "rige el 5 ene 2027");
  assert.equal(P.desdeDeLaFila(cara("NEV-03", "sin")), "—");
  assert.equal(P.productosDeLaFila(cara("NEV-03", "sin")), "Ninguno todavía");
  assert.equal(P.productosDeLaFila(cara("NEV-02", "bien")), "3 productos");
  assert.equal(P.codigoDeLaFila(cara("GON-09", "revisar", { caras: 2, cara: "B" })), "GON-09-B, versión 1");
  assert.equal(P.codigoDeLaFila(cara("GON-11", "sin", { caras: 2, cara: "A" })), "GON-11-A, sin planograma");
});

prueba("el «⋯» del dibujo, sin «Sugerir el reparto» (ronda 17, fuera de la etapa 5)", () => {
  const t = P.tableroDePlanogramas(ejemplo(), HOY, "x");
  const de = (n) => [...t.tu, ...t.otros, ...t.bien].find((x) => x.cara.nombre === n);
  assert.deepEqual(P.menuDeLaCara(de("NEV-02")).map((x) => x.texto), ["Abrir el planograma", "Ver el armado", "Historial"]);
  assert.deepEqual(P.menuDeLaCara(de("NEV-03")).map((x) => x.texto), ["Crear el planograma", "Ver dónde queda"]);
  const ns = P.tarjetaDeLaCara(cara("A", "nosepudo"), HOY, "x");
  assert.deepEqual(P.menuDeLaCara(ns).map((x) => x.texto), ["Abrir el planograma", "Ver el armado", "Historial", "Resolver"]);
  assert.deepEqual(P.menuDeLaCara(de("ISL-01")).map((x) => x.texto), ["Abrir el planograma", "Historial"]);
});

prueba("«Revisar el armado»: la elegida, o la primera con foto, o la primera que no se pudo, que hay que corregir o por armar", () => {
  const cs = ejemplo();
  assert.equal(P.elegidaEnElArmado(cs, null).nombre, "GON-09·B");
  assert.equal(P.elegidaEnElArmado(cs, "EJEMPLO-NEV-02").nombre, "NEV-02");
  assert.equal(P.elegidaEnElArmado(cs.filter((c) => c.etapa !== "revisar"), null).nombre, "GON-09·A");
  assert.deepEqual(P.porRevisarEnElArmado(cs).map((c) => c.nombre), ["GON-09·B", "GON-09·A", "NEV-02"]);
  assert.equal(P.NOMBRE_DE_LA_ETAPA.armar, "Por armar en la tienda");
  assert.equal(P.NOMBRE_DE_LA_ETAPA.revisar, "Foto por revisar");
});

prueba("el CSV: Cara, Código, Versión, Etapa, Productos", () => {
  const csv = P.csvDeLasCaras([cara("NEV-02", "bien", { numero: 3, destinos: ["Lácteos (ejemplo)", "Bebidas (ejemplo)"], tipo: "Nevera de puertas" })]);
  assert.equal(csv, "Cara,Código,Versión,Etapa,Productos\nNEV-02 · Nevera de puertas,EJEMPLO-NEV-02,3,Armado bien,Lácteos (ejemplo) / Bebidas (ejemplo)");
});

prueba("«Hecho hoy»: cada panel lo suyo; «Armado bien» y lo de «Datos por corregir» se deshacen; lo que avisa, no", () => {
  const ahora = Date.parse("2026-12-16T15:00:00Z");
  const l = (accion, minutos, o = {}) => ({ id: o.id ?? 1, at: new Date(ahora - minutos * 60_000).toISOString(), accion, titulo: accion, tuyo: true, ...o });
  const bien = l("planograma.revision", 2, { detalle: "EJEMPLO-NEV-02 · Versión 1: coincide", texto: "NEV-02 · Versión 1: coincide" });
  assert.equal(H.estadoDeLoHecho(bien, ahora), "deshacer");
  assert.equal(H.fraseDeLoHecho(bien), "Marcaste bien armado el planograma de NEV-02");
  assert.equal(H.fraseDeLoHecho({ ...bien, tuyo: false, quien: "Andrés (ejemplo)" }), "Andrés (ejemplo) marcó bien armado el planograma de NEV-02");
  assert.equal(H.estadoDeLoHecho({ ...bien, at: new Date(ahora - 11 * 60_000).toISOString() }, ahora), "ya-no");
  const corregir = l("planograma.revision", 1, { detalle: "EJEMPLO-GON-09-B · Versión 1: no coincide · guía reenviada", texto: "GON-09·B · Versión 1: no coincide · guía reenviada" });
  assert.equal(H.estadoDeLoHecho(corregir, ahora), "no-se-deshace");
  assert.equal(H.fraseDeLoHecho(corregir), "Le pediste a quien monta corregir GON-09·B: le llegó la guía de nuevo");
  for (const a of ["planograma.recordado", "planograma.rearmado", "planograma.publicado", "guia.enviada"]) {
    assert.equal(H.estadoDeLoHecho(l(a, 1), ahora), "no-se-deshace", a);
  }
  for (const a of ["planograma.producto_quitado", "planograma.producto_dejado", "planograma.retirado_sin_cara"]) {
    assert.equal(H.estadoDeLoHecho(l(a, 1), ahora), "deshacer", a);
  }
  for (const a of ["planograma.revision_deshecha", "planograma.producto_quitado_deshecho", "planograma.retiro_deshecho"]) {
    assert.equal(H.estadoDeLoHecho(l(a, 1), ahora), "nada", a);
  }
  // Lo deshecho no vuelve a ofrecer «Deshacer» (la revisión de siempre nombra la cara de otra manera en entidad_id).
  const des = l("planograma.revision_deshecha", 0, { id: 2, entidad_id: "EJEMPLO-NEV-02", detalle: "EJEMPLO-NEV-02 · versión 1" });
  assert.ok(H.yaDeshechas([{ ...bien, entidad_id: "NEV-02 · cara A" }, des]).has(bien.id));
  const quitado = l("planograma.producto_quitado", 3, { id: 3, detalle: "EJEMPLO-GON-09 · T-500 · Té frío 500 ml (ejemplo) · 30 %", texto: "GON-09·A · T-500 · Té frío 500 ml (ejemplo) · 30 %" });
  assert.equal(H.fraseDeLoHecho(quitado), "Quitaste «Té frío 500 ml (ejemplo)» del borrador de GON-09·A");
  const otro = l("planograma.producto_quitado_deshecho", 1, { id: 4, detalle: "EJEMPLO-GON-09 · OTRO · Otro (ejemplo)" });
  assert.ok(!H.yaDeshechas([quitado, otro]).has(quitado.id), "otro producto no deshace éste");
  // Cada panel lo suyo.
  const venta = l("montaje.verificado", 1, { id: 9, detalle: "EJEMPLO-PUN-08 · coincide" });
  assert.deepEqual(H.lineasDeHechoHoy([bien, venta], "planogramas").map((x) => x.id), [bien.id]);
  assert.deepEqual(H.lineasDeHechoHoy([bien, venta]).map((x) => x.id), [venta.id]);
  // Ronda 18: de a 5, igual que en ventas.
  const nueve = Array.from({ length: 9 }, (_, i) => l("planograma.recordado", i, { id: 20 + i }));
  assert.equal(H.hechoALaVista(nueve, false).pie.enlace, "Ver todo (9)");
});

prueba("las direcciones: `/planogramas/panel` y su «Datos por corregir», sólo con el diseño nuevo; «Panel | Montajes»", () => {
  assert.equal(E.moduloDeRutaCon("/planogramas/panel", true), "montajes");
  assert.equal(E.moduloDeRutaCon("/planogramas/panel/corregir", true), "montajes");
  assert.equal(E.moduloDeRutaCon("/planogramas/panel", false), null, "apagado no es de nadie");
  assert.equal(E.moduloDeRutaCon("/montajes", true), "montajes");
  assert.equal(E.paginaDePlanogramas("/planogramas/panel/"), "panel");
  assert.equal(E.paginaDePlanogramas("/planogramas/panel/corregir"), "corregir");
  assert.equal(E.paginaDePlanogramas("/planogramas/otra"), null);
  assert.equal(E.esPanelDePlanogramas("/planogramas/panel", false), false);
  const v = E.vistasDe("panel-planogramas", true);
  assert.deepEqual(v.map((x) => [x.texto, x.ruta]), [["Panel", "/planogramas/panel"], ["Montajes", "/montajes"]]);
  assert.equal(E.vistasDe("panel-planogramas", false), undefined, "quien monta sigue sólo con Montajes");
  const rutas = leer("scripts", "sitio", "rutas.mjs");
  assert.match(rutas, /"planogramas",/);
  assert.match(rutas, /"\/planogramas",/);
});

prueba("las piezas nuevas no traen ámbar ni letras en línea; lo que avisa no trae «Deshacer»", () => {
  for (const f of ["PanelDePlanogramas.tsx", "DatosPorCorregir.tsx", "panel-de-planogramas.css"]) {
    const t = leer("src", "components", "PanelDePlanogramas", f);
    assert.ok(!/fontSize/.test(t), `${f}: sin letras en línea`);
    assert.ok(!/#(?:f59e0b|fbbf24|d97706|b45309|eab308|ca8a04|facc15|f97316)/i.test(t), `${f}: ámbar`);
  }
  const p = leer("src", "components", "PanelDePlanogramas", "PanelDePlanogramas.tsx");
  assert.match(p, /data-volver-a-mandarlo>Volver a mandarlo a armar</);
  assert.ok(!/volverAMandarlaAArmar\([^)]*\)[^;]*deshacer/i.test(p), "volver a mandarlo no trae «Deshacer»");
  assert.ok(!/recordarLaGuia\([^)]*\)[^;]*deshacer/i.test(p), "recordarle no trae «Deshacer»");
  assert.match(p, /onHecho\(`Marcaste bien armado el planograma de \$\{c\.nombre\}\.`, \(\) => deshacerArmadoBien/);
});

prueba("ronda 19: «se desmarcó «Lleva planograma»» trae «Retirar el planograma» y «Volver a marcarla»", () => {
  const d = leer("src", "components", "PanelDePlanogramas", "DatosPorCorregir.tsx");
  assert.match(d, /desmarcada: "se desmarcó «Lleva planograma» en Diseñar el plano"/);
  assert.match(d, /navigate\("\/plano", \{ state: \{ elegir: c\.fixture_id \} \}\)\} data-volver-a-marcarla>Volver a marcarla</);
  const s = leer("..", "backend", "app", "services", "panel_de_planogramas.py");
  assert.match(s, /if not lleva_planograma\(f\) and not \(borrador/);
});
