/**
 * Pruebas del Panel de ventas (etapa 5 A del rediseño; dibujo aprobado en las
 * rondas 9 a 16, MAPA §3.1 y §18): la regla, sin navegador.
 *   npm run probar:paneles
 *
 *  · Cada mueble vendido cae en UNA columna, con su frase y su botón, y lo más
 *    urgente manda («y N más»).
 *  · Un armado con 14 días o más sube a «Te toca a ti» con «Recordarle»; ya
 *    recordado hoy, «Ver el armado».
 *  · Un contrato es una venta × un proveedor; uno de antes es una venta de uno.
 *  · La frase del panel, los chips, «Vigentes hoy» y lo que no se suma.
 *  · La cuenta única: «Tus sedes» y la insignia cuentan lo de la columna.
 *  · «Hecho hoy»: «Deshacer» sólo en lo que no avisa; lo que avisa o borra, «No
 *    se deshace»; pasados 10 minutos, «Ya no se puede deshacer»; con quién.
 *  · Plata completa y fechas «16 dic 2026»; el CSV con las columnas de la planilla.
 *  · Todo cuelga del interruptor: el panel sólo se monta con el diseño nuevo y
 *    para quien administra; apagado, `/ventas/panel` no es de nadie.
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
  const salida = join(mkdtempSync(join(tmpdir(), "pan-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const V = await cargar("components/PanelDeVentas/ventas.ts");
const H = await cargar("components/PanelDeVentas/hechoHoy.ts");
const E = await cargar("estructura.ts");
const F = await cargar("components/PanelDeVentas/ficha.ts");
const R = await cargar("utils/resumenDeSede.ts");
const C = await cargar("components/PanelDeVentas/corregir.ts");
const G = await cargar("components/PanelDeVentas/paginas.ts");

const prueba = (n, fn) => {
  try { fn(); console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

const HOY = "2026-12-16";
let k = 0;
const linea = (o = {}) => ({
  clave: `k${++k}`, leaseId: k, reservaId: null, ventaId: null, fixtureId: `f${k}`, cara: "A",
  nombre: `PUN-0${k}`, codigoCompleto: `EJEMPLO-PUN-0${k}`, tipo: "Punta de góndola", proveedor: "Snacks (ejemplo)", marca: "",
  desde: "2026-06-01", hasta: "2027-03-31", apartado: false, caduca: null, alMes: 600_000, porVentas: false, pct: null,
  esParticipacion: false, tarifa: null, bajoTarifa: false, armado: { estado: "sin" }, sinUbicar: false, corte: null,
  siguienteFirmado: false, recordadoHoy: false, ...o,
});

console.log("\npaneles · cada mueble en una sola columna");

prueba("la columna, la frase y el botón de cada caso del dibujo", () => {
  const casos = [
    [linea({ armado: { estado: "foto", montajeId: 1 } }), "tu", "Revisar la foto", "revisar-foto"],
    [linea({ apartado: true, reservaId: 9, leaseId: null, caduca: "2026-12-17", desde: "2026-12-20" }), "tu", "Firmarlo antes del 18 dic 2026", "firmar"],
    [linea({ hasta: "2026-12-19" }), "tu", "Vence el 19 dic 2026: renovar u ofrecer", "renovar"],
    [linea({ armado: { estado: "dibujo" } }), "tu", "Subir el dibujo del armado", "subir-dibujo"],
    [linea({ armado: { estado: "nosepudo", motivo: "Sin material" } }), "tu", "No se pudo armar: sin material", "resolver"],
    [linea({ sinUbicar: true, esParticipacion: true, pct: 30 }), "tu", "Falta ubicarla en la cara", "ubicar"],
    [linea({ corte: { mes: "noviembre", aviso: "corte:1|2026-11-01" } }), "tu", "Anotar las ventas de noviembre", "anotar"],
    [linea({ armado: { estado: "armar", desde: "2026-12-10" } }), "otros", "Lo arma Marta (ejemplo)", "recordar"],
    [linea({ armado: { estado: "otra", desde: "2026-12-14" } }), "otros", "Marta (ejemplo) manda otra foto", "recordar"],
    [linea({ desde: "2027-01-10", hasta: "2027-06-30" }), "otros", "Empieza el 10 ene 2027", null],
    [linea({ hasta: "2027-04-30" }), "bien", "Vence el 30 abr 2027", null],
    [linea({ desde: "2026-06-01", hasta: "2026-11-30" }), "fin", "Terminó el 30 nov 2026", null],
  ];
  for (const [l, g, f, a] of casos) {
    const t = V.tarjetaDe(l, HOY, "Marta (ejemplo)");
    assert.ok(t, `${f}: no salió`);
    assert.equal(t.grupo, g, f);
    assert.equal(t.frase, f);
    assert.equal(t.accion, a, f);
  }
  // Lo que ya no cuenta: un apartado que caducó y lo vencido hace más de un mes.
  assert.equal(V.tarjetaDe(linea({ apartado: true, caduca: "2026-12-15" }), HOY, "x"), null);
  assert.equal(V.tarjetaDe(linea({ hasta: "2026-11-01" }), HOY, "x"), null);
  // Ya renovado (el siguiente firmado): no se ofrece «Renovar».
  assert.equal(V.tarjetaDe(linea({ hasta: "2026-12-19", siguienteFirmado: true }), HOY, "x").grupo, "bien");
});

prueba("ronda 16: con 14 días o más sin armar sube a «Te toca a ti»; recordado hoy, «Ver el armado»", () => {
  const de13 = V.tarjetaDe(linea({ armado: { estado: "armar", desde: "2026-12-03" } }), HOY, "Marta (ejemplo)");
  assert.equal(de13.grupo, "otros");
  const de15 = V.tarjetaDe(linea({ armado: { estado: "armar", desde: "2026-12-01" } }), HOY, "Marta (ejemplo)");
  assert.equal(de15.grupo, "tu");
  assert.equal(de15.frase, "Lleva 15 días sin armar");
  assert.equal(de15.accion, "recordar");
  const ya = V.tarjetaDe(linea({ armado: { estado: "armar", desde: "2026-12-01" }, recordadoHoy: true }), HOY, "Marta (ejemplo)");
  assert.equal(ya.frase, "Lleva 15 días sin armar · le recordaste hoy");
  assert.equal(ya.accion, "ver-armado");
  const otra = V.tarjetaDe(linea({ armado: { estado: "otra", desde: "2026-12-01" } }), HOY, "x");
  assert.equal(otra.frase, "Lleva 15 días sin mandar otra foto");
  assert.equal(V.DIAS_DE_ATRASO, 14);
});

prueba("lo tuyo manda sobre lo de otros, y lo demás es «y N más»", () => {
  const t = V.tarjetaDe(linea({ armado: { estado: "armar", desde: "2026-12-10" }, corte: { mes: "noviembre", aviso: "c" }, hasta: "2026-12-30" }), HOY, "x");
  assert.equal(t.grupo, "tu");
  assert.equal(t.accion, "anotar");
  assert.equal(t.mas, 1, "anotar y renovar: uno más");
});

console.log("\npaneles · la cuenta, la frase y la tabla");

const ejemplo = () => {
  k = 0;
  return [
    linea({ armado: { estado: "foto", montajeId: 1 } }),
    linea({ armado: { estado: "armar", desde: "2026-12-01" } }),
    linea({ apartado: true, reservaId: 50, leaseId: null, caduca: "2026-12-17", desde: "2026-12-20", alMes: 600_000 }),
    linea({ hasta: "2026-12-19", ventaId: 7 }),
    linea({ hasta: "2026-12-29", ventaId: 7 }),
    linea({ armado: { estado: "otra", desde: "2026-12-14" } }),
    linea({ desde: "2027-01-10", hasta: "2027-06-30" }),
    linea({ hasta: "2027-03-31", alMes: 540_000, bajoTarifa: true }),
    linea({ hasta: "2027-04-30", ventaId: 8, proveedor: "Aseo (ejemplo)" }),
    linea({ hasta: "2027-07-04", ventaId: 8, proveedor: "Galletas (ejemplo)", esParticipacion: true, pct: 40, alMes: 180_000 }),
    linea({ desde: "2026-06-01", hasta: "2026-11-30" }),
  ];
};

prueba("la frase del panel cuenta muebles y contratos (venta × proveedor)", () => {
  const ls = ejemplo();
  const t = V.tablero(ls, HOY, "Marta (ejemplo)");
  assert.equal(t.total, 11);
  assert.deepEqual([t.tu.length, t.otros.length, t.bien.length, t.fin.length], [5, 2, 3, 1]);
  // La venta 7 (un proveedor, 2 muebles) es un contrato; la 8 (dos proveedores) son dos.
  const contratos = V.agrupar(ls).length;
  assert.equal(contratos, 10);
  assert.equal(V.fraseDelPanel(t, contratos), "11 muebles vendidos en 10 contratos: 5 te tocan a ti, 2 esperan a otros, 3 van bien y 1 ya terminó.");
  // El orden de «Te toca a ti»: la foto, el armado atrasado, el apartado, lo que vence.
  assert.deepEqual(t.tu.map((x) => x.accion), ["revisar-foto", "recordar", "firmar", "renovar", "renovar"]);
});

prueba("la cuenta única: «Tus sedes» y la insignia cuentan la columna «Te toca a ti»", () => {
  const ls = ejemplo();
  assert.equal(V.cuentaDelPanel(ls, HOY), V.tablero(ls, HOY, "x").tu.length);
  const toca = R.teTocaATi([{ seccion: "planograma_por_revisar", clave: "p1", grupo: "hoy" }, { seccion: "vencidos", clave: "v1", grupo: "hoy" }],
    { n: 5, primeros: [{ clave: "a", nombre: "GON-02·A", frase: "Revisar la foto" }] });
  assert.equal(toca.ventas, 5, "ventas: los muebles del panel, no los avisos");
  assert.equal(toca.planogramas, 1);
  assert.equal(toca.total, 6);
  assert.equal(toca.delPanel.length, 1);
  assert.equal(toca.primeros.length, 1, "después, lo de planogramas");
  // Sin el panel (quien monta), la cuenta de siempre.
  assert.equal(R.teTocaATi([{ seccion: "vencidos", clave: "v1", grupo: "hoy" }]).ventas, 1);
});

prueba("los chips de la tabla cuentan muebles: vence en 7/30/90, por armar, bajo la tarifa y por % de la cara", () => {
  const ts = (() => { const t = V.tablero(ejemplo(), HOY, "x"); return [...t.tu, ...t.otros, ...t.bien, ...t.fin]; })();
  const n = (vista) => V.filasDeLaTabla(ts, HOY, { vista, busca: "", grupo: "", orden: "vence" }).length;
  assert.equal(n(""), 11);
  assert.equal(n("v7"), 1);
  assert.equal(n("v30"), 2);
  assert.equal(n("v90"), 2);
  assert.equal(n("armar"), 2);
  assert.equal(n("bajo"), 1);
  assert.equal(n("pct"), 1);
  assert.deepEqual(V.VISTAS.map((v) => v.texto), ["Todos", "Vence en 7 días", "Vence en 30 días", "Vence en 90 días", "Por armar", "Bajo la tarifa", "Por % de la cara"]);
  assert.equal(V.filasDeLaTabla(ts, HOY, { vista: "", busca: "galletas", grupo: "", orden: "vence" }).length, 1);
  assert.equal(V.filasDeLaTabla(ts, HOY, { vista: "", busca: "", grupo: "otros", orden: "vence" }).length, 2);
  const porMes = V.filasDeLaTabla(ts, HOY, { vista: "", busca: "", grupo: "", orden: "-mes" });
  assert.ok(porMes[0].linea.alMes >= porMes[porMes.length - 1].linea.alMes);
});

prueba("«Vigentes hoy» suma lo que corre hoy; lo apartado, lo que empieza y lo vencido no se suman", () => {
  const t = V.tablero(ejemplo(), HOY, "x");
  const ts = [...t.tu, ...t.otros, ...t.bien, ...t.fin];
  const v = V.vigentesHoy(ts, HOY);
  assert.equal(v.vigentes.length, 8);
  assert.equal(v.aparte.length, 3);
  assert.equal(v.suma, 6 * 600_000 + 540_000 + 180_000);
  const texto = V.textoDeLoQueNoSeSuma(v.aparte, HOY);
  assert.match(texto, /apartada sin firmar \(\$ 600\.000\)/);
  assert.match(texto, /que empieza el 10 ene 2027/);
  assert.match(texto, /vencida el 30 nov 2026/);
});

prueba("plata completa y fechas cortas: «$ 1.800.000», «16 dic 2026»", () => {
  assert.equal(V.pesos(1_800_000), "$ 1.800.000");
  assert.equal(V.pesos(0), "$ 0");
  assert.equal(V.fecha("2026-12-16"), "16 dic 2026");
  assert.equal(V.venceTexto(linea({ hasta: "2026-12-19" }), HOY).principal, "en 3 días");
  assert.equal(V.venceTexto(linea({ hasta: "2026-12-19" }), HOY).urgente, true);
  assert.equal(V.venceTexto(linea({ desde: "2027-01-10" }), HOY).principal, "empieza en 25 días");
});

prueba("«Exportar CSV» sale con las columnas de «Cargar de una planilla», sin apartados", () => {
  const csv = V.csvDeLasLineas(ejemplo(), "EJEMPLO");
  const [cab, ...filas] = csv.trim().split("\r\n");
  assert.equal(cab, "Espacio;Sede;Proveedor;Correo;Marca;Valor al mes;Desde;Hasta;Nota");
  assert.equal(filas.length, 10);
  assert.match(filas[0], /^PUN-01;EJEMPLO;Snacks \(ejemplo\);;;600000;01\/06\/2026;31\/03\/2027;$/);
  assert.ok(filas.some((f) => f.endsWith(";40 % de la cara")));
  // La planilla lo lee: sus encabezados son los que reconoce.
  const planilla = leer("src", "utils", "planilla.ts");
  for (const c of ["valor al mes"]) assert.ok(planilla.includes(`"${c}"`), c);
});

console.log("\npaneles · «Hecho hoy»");

prueba("«Deshacer» sólo en lo que no avisa y lo hiciste tú; lo que avisa o borra, «No se deshace»; pasado 10 minutos, «Ya no»", () => {
  const ahora = Date.parse("2026-12-16T15:00:00Z");
  const l = (accion, minutos, o = {}) => ({ id: 1, at: new Date(ahora - minutos * 60_000).toISOString(), accion, titulo: accion, tuyo: true, ...o });
  assert.equal(H.estadoDeLoHecho(l("montaje.verificado", 2, { detalle: "EJEMPLO-PUN-08 · coincide" }), ahora), "deshacer");
  assert.equal(H.estadoDeLoHecho(l("montaje.subido", 2, { detalle: "EJEMPLO-NEV-01 · aprobada" }), ahora), "deshacer");
  assert.equal(H.estadoDeLoHecho(l("montaje.verificado", 12, { detalle: "EJEMPLO-PUN-08 · coincide" }), ahora), "ya-no");
  assert.equal(H.estadoDeLoHecho(l("montaje.verificado", 2, { detalle: "EJEMPLO-PUN-08 · no coincide" }), ahora), "no-se-deshace");
  for (const a of ["montaje.recordado", "contrato.baja", "contrato.editado", "archivo.baja", "planometria.baja", "distribucion.confirmada", "planograma.publicado"]) {
    assert.equal(H.estadoDeLoHecho(l(a, 1), ahora), "no-se-deshace", a);
  }
  // Una venta firmada no trae nada (ronda 15); lo de otra persona no se deshace desde acá.
  assert.equal(H.estadoDeLoHecho(l("venta.alta", 1), ahora), "nada");
  assert.equal(H.estadoDeLoHecho(l("montaje.verificado", 2, { detalle: "X · coincide", tuyo: false, quien: "Andrés (ejemplo)" }), ahora), "nada");
});

prueba("lo que ya se deshizo no vuelve a ofrecer «Deshacer»", () => {
  const ls = [
    { id: 1, at: "2026-12-16T13:00:00Z", accion: "montaje.verificado", entidad_id: "EJEMPLO-GON-02", detalle: "x · coincide", titulo: "" },
    { id: 2, at: "2026-12-16T13:02:00Z", accion: "montaje.verificacion_deshecha", entidad_id: "EJEMPLO-GON-02", titulo: "" },
    { id: 3, at: "2026-12-16T13:03:00Z", accion: "montaje.verificado", entidad_id: "EJEMPLO-GON-02", detalle: "x · coincide", titulo: "" },
  ];
  assert.deepEqual([...H.yaDeshechas(ls)], [1]);
});

prueba("con quién lo hizo: lo tuyo dice «Tú · hora»; lo de otra persona empieza por su nombre", () => {
  const mio = { id: 1, at: "2026-12-16T13:05:00Z", accion: "montaje.verificado", titulo: "Montaje de contrato verificado", detalle: "EJEMPLO-PUN-08 · coincide · yo@ejemplo.co", texto: "PUN-08 · coincide · yo@ejemplo.co", tuyo: true, quien: "Dueña (ejemplo)" };
  assert.equal(H.fraseDeLoHecho(mio), "Aprobaste la foto de PUN-08");
  assert.equal(H.cuandoYQuien(mio), "Tú · 8:05 a. m.");
  const otro = { ...mio, tuyo: false, quien: "Andrés (ejemplo)", accion: "contrato.editado", titulo: "Contrato editado", texto: "GON-01·B · Aseo (ejemplo) · andres@ejemplo.co" };
  assert.equal(H.fraseDeLoHecho(otro), "Andrés (ejemplo): contrato editado: GON-01·B · Aseo (ejemplo)");
  assert.equal(H.cuandoYQuien(otro), "8:05 a. m.");
  assert.equal(H.fraseDeLoHecho({ ...mio, accion: "montaje.recordado", tuyo: false, quien: "Andrés (ejemplo)" }), "Andrés (ejemplo) le recordó a quien monta el armado de PUN-08");
  // Sin ingresos ni descargas; la más nueva arriba.
  const ls = H.lineasDeHechoHoy([{ ...mio, id: 1 }, { ...mio, id: 2, accion: "login.ok" }, { ...mio, id: 3, at: "2026-12-16T14:00:00Z" }, { ...mio, id: 4, accion: "copia.descarga" }]);
  assert.deepEqual(ls.map((x) => x.id), [3, 1]);
  assert.equal(H.inicioDelDia(Date.parse("2026-12-16T15:00:00Z")), "2026-12-16T05:00:00Z");
  assert.equal(H.inicioDelDia(Date.parse("2026-12-17T03:00:00Z")), "2026-12-16T05:00:00Z", "a las 10 p. m. de Colombia sigue siendo el 16");
});

console.log("\npaneles · detrás del interruptor");

prueba("apagado, /ventas/panel no es de nadie; encendido es el Inicio, y para quien administra es adonde lleva «inicio»", () => {
  assert.equal(E.moduloDeRutaCon("/ventas/panel", false), null);
  assert.equal(E.esPanelDeVentas("/ventas/panel", false), false);
  assert.equal(E.moduloDeRutaCon("/ventas/panel", true), "inicio");
  assert.equal(E.esPanelDeVentas("/ventas/panel/", true), true);
  assert.equal(E.rutaDeCon("inicio", true, true), "/ventas/panel");
  assert.equal(E.rutaDeCon("inicio", true, false), "/hoy");
  assert.equal(E.rutaDeCon("inicio", false, true), "/");
  assert.deepEqual(E.vistasDe("panel-ventas", true).map((v) => v.texto), ["Panel", "Indicadores"]);
  assert.deepEqual(E.vistasDe("panel-ventas", false).map((v) => v.texto), ["Hoy", "Indicadores"]);
});

prueba("«Hecho hoy» (ronda 18): cerrado, las 5 últimas y «Ver todo (N)»; abierto, todo y «Ver menos»; con 5 o menos, sin pie", () => {
  const nueve = Array.from({ length: 9 }, (_, i) => ({ id: 9 - i }));
  const c = H.hechoALaVista(nueve, false);
  assert.deepEqual(c.filas.map((x) => x.id), [9, 8, 7, 6, 5]);
  assert.deepEqual(c.pie, { texto: "Las 5 últimas de 9.", enlace: "Ver todo (9)" });
  const a = H.hechoALaVista(nueve, true);
  assert.equal(a.filas.length, 9);
  assert.deepEqual(a.pie, { texto: "Todo lo de hoy: 9 acciones.", enlace: "Ver menos" });
  for (const n of [0, 1, 5]) {
    const x = H.hechoALaVista(nueve.slice(0, n), false);
    assert.equal(x.filas.length, n);
    assert.equal(x.pie, null);
    assert.equal(H.hechoALaVista(nueve.slice(0, n), true).pie, null);
  }
  assert.equal(H.hechoALaVista(nueve.slice(0, 6), false).pie.enlace, "Ver todo (6)");
});

console.log("\npaneles · la ficha del contrato (etapa 5 B)");

const venta3 = () => {
  const a = linea({ nombre: "GON-01·A", proveedor: "Bebidas del Norte (ejemplo)", armado: { estado: "aprobado" } });
  const b = linea({ nombre: "PUN-06", proveedor: "Bebidas del Norte (ejemplo)", armado: { estado: "foto" } });
  const c = linea({ nombre: "PUN-04", proveedor: "Dulces (ejemplo)", armado: { estado: "nosepudo" } });
  const srv = [a, b, c].map((l, i) => ({ clave: `c${l.leaseId}`, lease_id: l.leaseId, reserva_id: null, proveedor_id: i < 2 ? 1 : 2,
    proveedor: l.proveedor, correo_proveedor: null, vigente: true }));
  return { a, b, c, srv };
};

prueba("la ficha: un contrato por proveedor, con las MISMAS líneas del panel; lo que ya no cuenta no sale", () => {
  const { a, b, c, srv } = venta3();
  const viejo = linea({ desde: "2025-01-01", hasta: "2025-06-30" });
  const cs = F.armarLaFicha([...srv, { clave: `c${viejo.leaseId}`, lease_id: viejo.leaseId, reserva_id: null, proveedor_id: 2, proveedor: "Dulces (ejemplo)", correo_proveedor: null, vigente: false }], [a, b, c, viejo], HOY);
  assert.deepEqual(cs.map((x) => [x.proveedor, x.muebles.map((m) => m.linea.nombre)]), [["Bebidas del Norte (ejemplo)", ["GON-01·A", "PUN-06"]], ["Dulces (ejemplo)", ["PUN-04"]]]);
  assert.equal(F.tituloDeLaFicha(cs), "GON-01·A, PUN-06 y PUN-04");
  assert.equal(F.estadoDeLaVenta(cs), "Vendido");
  assert.deepEqual(F.muebles(cs).map((m) => F.estadoDelMueble(m)), ["Aprobado", "Foto por revisar", "No se pudo armar"]);
  assert.deepEqual(F.armarLaFicha(srv, [], HOY), [], "sin líneas del panel, «Este contrato ya no está»");
});

prueba("«Terminar contrato»: el menú y «Qué se termina» del dibujo (ronda 15, 01 a 04)", () => {
  const { a, b, c, srv } = venta3();
  const cs = F.armarLaFicha(srv, [a, b, c], HOY);
  assert.deepEqual(F.menuDeTerminar(cs).map((x) => x.texto), [
    "Solo la GON-01·A…", "Solo la PUN-06…", "Solo la PUN-04…", "El contrato con Bebidas del Norte (ejemplo): 2 muebles…", "Toda la venta: 3 muebles…",
  ]);
  const ops = F.opcionesParaTerminar(cs, cs[0].muebles[0]);
  assert.deepEqual(ops.map((o) => o.texto), ["Solo la GON-01·A", "El contrato con Bebidas del Norte (ejemplo): 2 muebles", "Toda la venta: 3 muebles de 2 proveedores"]);
  assert.deepEqual(ops.map((o) => o.claves.length), [1, 2, 3]);
  // Desde Dulces (un solo mueble): no hay «El contrato con Dulces».
  assert.deepEqual(F.opcionesParaTerminar(cs, cs[1].muebles[0]).map((o) => o.alcance), ["linea", "venta"]);
  assert.equal(F.tituloDeTerminar("venta", cs[0].muebles[0], "Bebidas"), "¿Terminar toda la venta?");
  assert.equal(F.fraseDeTerminado("venta", 3, cs[0].muebles[0], "x"), "Terminaste toda la venta: 3 muebles quedaron libres.");
  // Un solo mueble: un botón, sin menú; lo vencido o apartado no se termina.
  const solo = F.armarLaFicha([srv[2]], [c], HOY);
  assert.deepEqual(F.menuDeTerminar(solo).map((x) => x.texto), ["Terminar contrato"]);
  const ap = linea({ apartado: true, leaseId: null, reservaId: 7, caduca: "2026-12-20" });
  const conAp = F.armarLaFicha([{ clave: "r7", lease_id: null, reserva_id: 7, proveedor_id: 3, proveedor: "x", correo_proveedor: null, vigente: true }], [ap], HOY);
  assert.deepEqual(F.menuDeTerminar(conAp), []);
  assert.equal(F.estadoDeLaVenta(conAp), "Apartado");
});

prueba("a quién se avisó, en palabras; la sede de ejemplo no manda nada", () => {
  const base = { sede_de_ejemplo: false, correo_listo: true, proveedores: [{ proveedor: "Bebidas", al_proveedor: {} }, { proveedor: "Dulces", al_proveedor: {} }], quien_monta: { a_quien_monta: {} } };
  assert.equal(F.quienesAvisados(base, "jorge@x.co"), "Les avisamos por correo a Bebidas, Dulces y jorge@x.co.");
  assert.equal(F.quienesAvisados({ ...base, sede_de_ejemplo: true }, "q"), "En la sede de ejemplo no salió ningún correo.");
  assert.equal(F.pestanaDe("?tab=correos"), "correos");
  assert.equal(F.pestanaDe("?tab=nada"), "muebles");
});

prueba("«Hecho hoy»: terminar varios es UNA fila («No se deshace»); sus bajas no salen aparte; «Reenviar» no se deshace", () => {
  const at = "2026-12-16T15:00:00Z";
  const ls = [
    { id: 3, at, accion: "venta.terminada", titulo: "x", tuyo: true, detalle: "CENTRO-GON-01-A, CENTRO-PUN-06, CENTRO-PUN-04 · toda la venta · 3 muebles · avisados: Bebidas del Norte (ejemplo), Dulces (ejemplo), quien monta" },
    { id: 2, at, accion: "contrato.baja", titulo: "x", detalle: "CENTRO-PUN-06 · — · motivo: El proveedor desistió" },
    { id: 1, at, accion: "contrato.baja", titulo: "x", detalle: "CENTRO-GON-01-A · —" },
    { id: 4, at, accion: "venta.reenviada", titulo: "x", tuyo: false, quien: "Andrés (ejemplo)", detalle: "CENTRO-PUN-04 · Dulces (ejemplo)" },
  ];
  const h = H.lineasDeHechoHoy(ls);
  assert.deepEqual(h.map((l) => l.accion), ["venta.reenviada", "venta.terminada"]);
  assert.equal(H.fraseDeLoHecho(ls[0]), "Terminaste toda la venta: 3 muebles quedaron libres. Les avisamos por correo a Bebidas del Norte (ejemplo), Dulces (ejemplo) y quien monta.");
  assert.equal(H.fraseDeLoHecho(ls[3]), "Andrés (ejemplo) reenvió el contrato de CENTRO-PUN-04 a Dulces (ejemplo)");
  const ahora = Date.parse(at) + 60_000;
  assert.equal(H.estadoDeLoHecho(ls[0], ahora), "no-se-deshace");
  assert.equal(H.estadoDeLoHecho(ls[3], ahora), "no-se-deshace");
  const uno = { ...ls[0], detalle: "CENTRO-PUN-04 · el contrato con Dulces (ejemplo) · 1 mueble · sede de ejemplo: sin correo" };
  assert.equal(H.fraseDeLoHecho(uno), "Terminaste el contrato con Dulces (ejemplo): quedó libre. En la sede de ejemplo no salió ningún correo.");
});

prueba("editar el contrato entero (2026-12-31): UNA fila en «Hecho hoy», «No se deshace», y lo que no se edita junto lo dice", () => {
  const at = "2026-12-16T15:00:00Z";
  const ls = [
    { id: 5, at, accion: "venta.editada", titulo: "x", tuyo: true, detalle: "CENTRO-GON-01-A, CENTRO-PUN-06 · el contrato con Bebidas del Norte (ejemplo) · 2 muebles · avisados: comercial, Bebidas del Norte (ejemplo), quien monta" },
    { id: 4, at, accion: "contrato.editado", titulo: "x", detalle: "CENTRO-GON-01-A · Fechas: 1 abr 2026 → 31 mar 2027 → 1 abr 2026 → 30 jun 2027" },
    { id: 3, at, accion: "contrato.editado", titulo: "x", detalle: "CENTRO-PUN-06 · Cobro: …" },
    { id: 2, at, accion: "contrato.editado", titulo: "x", detalle: "CENTRO-PUN-09 · Marca: — → Agua" },
  ];
  const h = H.lineasDeHechoHoy(ls);
  assert.deepEqual(h.map((l) => l.id), [5, 2], "las ediciones de ese contrato no salen aparte; otra edición sí");
  assert.equal(H.fraseDeLoHecho(ls[0]), "Editaste el contrato con Bebidas del Norte (ejemplo): 2 muebles. Les avisamos por correo a comercial, Bebidas del Norte (ejemplo) y quien monta.");
  assert.equal(H.estadoDeLoHecho(ls[0], Date.parse(at) + 60_000), "no-se-deshace");
  const otro = { ...ls[0], tuyo: false, quien: "Andrés (ejemplo)", detalle: ls[0].detalle.replace(/avisados: .*/, "sede de ejemplo: sin correo") };
  assert.equal(H.fraseDeLoHecho(otro), "Andrés (ejemplo) editó el contrato con Bebidas del Norte (ejemplo): 2 muebles. En la sede de ejemplo no salió ningún correo.");
  const l = (o) => ({ fixtureId: "f1", cara: "A", porVentas: false, ...o });
  assert.equal(V.motivoSinEditarEntero([l({}), l({ fixtureId: "f2" })]), null);
  assert.match(V.motivoSinEditarEntero([l({}), l({})]), /misma cara/);
  assert.match(V.motivoSinEditarEntero([l({}), l({ fixtureId: "f2", porVentas: true })]), /se cobran distinto/);
  assert.match(V.motivoSinEditarEntero([l({}), l({ fixtureId: null })]), /ya no está en el plano/);
});

prueba("la ficha del contrato: sólo con el diseño nuevo; la dirección dice la línea (`c12`, `r7`)", () => {
  assert.equal(E.fichaDeLaRuta("/ventas/panel/contrato/c12"), "c12");
  assert.equal(E.fichaDeLaRuta("/ventas/panel/contrato/R7/"), "r7");
  assert.equal(E.fichaDeLaRuta("/ventas/panel/contrato/x"), null);
  assert.equal(E.fichaDelContratoCon("/ventas/panel/contrato/c12", false), null);
  assert.equal(E.moduloDeRutaCon("/ventas/panel/contrato/c12", false), null);
  assert.equal(E.moduloDeRutaCon("/ventas/panel/contrato/c12", true), "inicio");
  assert.equal(E.esPanelDeVentas("/ventas/panel/contrato/c12", true), true);
  assert.equal(E.rutaDeLaFicha("c12"), "/ventas/panel/contrato/c12");
  const css = leer("src", "components", "PanelDeVentas", "ficha-del-contrato.css");
  assert.ok(!/#(?:f59e0b|fbbf24|d97706|b45309|eab308|ca8a04|facc15|fcd34d|fde68a|fef3c7|ffbf00|ffc107|daa520|cc7722)/i.test(css), "ámbar u ocre");
  assert.ok(!/font-size:\s*\d/.test(css), "las medidas de letra salen de los tokens");
  assert.ok(!/fontSize/.test(leer("src", "components", "PanelDeVentas", "FichaDelContrato.tsx")), "sin letras en línea");
});

prueba("el panel se monta sólo con el diseño nuevo, en el Inicio y para quien administra; la plata no llega a quien monta", () => {
  const dv = leer("src", "pages", "DashboardView.tsx");
  assert.match(dv, /inicio && panel && isAdmin && lineasDelPanel \? \(/);
  assert.match(dv, /if \(!isAdmin\) return \{ lineasDelPanel: null/);
  assert.match(dv, /panel: disenoNuevo && isAdmin \? panelDeLaSede : null/);
  const d = leer("src", "pages", "Dashboard.tsx");
  assert.match(d, /const panelDeVentas = isAdmin && esPanelDeVentas\(location\.pathname, nuevo\)/);
  const rutas = leer("scripts", "sitio", "rutas.mjs");
  assert.match(rutas, /"ventas",/);
  assert.match(rutas, /"\/ventas",/);
});

prueba("el panel no trae ámbar, oro ni ocre, ni letra fuera de la escala, y cuelga de la raíz del diseño nuevo", () => {
  const css = leer("src", "components", "PanelDeVentas", "panel-de-ventas.css");
  assert.ok(!/#(?:f59e0b|fbbf24|d97706|b45309|eab308|ca8a04|facc15|fcd34d|fde68a|fef3c7|ffbf00|ffc107|daa520|cc7722)/i.test(css), "ámbar u ocre");
  assert.ok(!/font-size:\s*\d/.test(css), "las medidas de letra salen de los tokens");
  const tsx = leer("src", "components", "PanelDeVentas", "PanelDeVentas.tsx");
  assert.ok(!/fontSize/.test(tsx), "sin letras en línea");
});

console.log("\npaneles · las acciones de las tarjetas (etapa 5 C)");

prueba("el «⋯» de cada tarjeta trae lo del dibujo, en su orden (ronda 15, dibujo 09; MAPA §3.1)", () => {
  const t = (o) => V.tarjetaDe(linea(o), HOY, "marta@ejemplo");
  const textos = (x, sinAQuien = null) => V.menuDeLaTarjeta(x, HOY, "marta@ejemplo", sinAQuien).map((i) => i.texto);
  // Foto por revisar: como el dibujo 09.
  assert.deepEqual(textos(t({ armado: { estado: "foto", montajeId: 1 } })),
    ["Ver la ficha", "Ver el armado", "Editar el contrato", "Reenviar el contrato", "Terminar el contrato…"]);
  // Un apartado: «Darle 7 días más», «Soltarlo ya» y «Cancelar el apartado…» (I-5).
  assert.deepEqual(textos(t({ apartado: true, reservaId: 9, leaseId: null, caduca: "2026-12-17", desde: "2026-12-20" })),
    ["Ver la ficha", "Darle 7 días más", "Soltarlo ya", "Cancelar el apartado…"]);
  // Vence en 30 días: «Renovar» y «Ofrecérsela a otro».
  assert.deepEqual(textos(t({ hasta: "2026-12-29" })),
    ["Ver la ficha", "Renovar", "Ofrecérsela a otro", "Editar el contrato", "Reenviar el contrato", "Terminar el contrato…"]);
  // Lo arma quien monta: «Recordarle a …»; sin a quién avisar, apagado y dice por qué.
  const armar = t({ armado: { estado: "armar", desde: "2026-12-10" } });
  assert.ok(textos(armar).includes("Recordarle a marta@ejemplo"));
  const ap = V.menuDeLaTarjeta(armar, HOY, "quien monta", "Nadie recibe los avisos de montaje de EJEMPLO: elige quién los recibe en Configuración › Equipo.").find((i) => i.id === "recordar");
  assert.match(ap.deshabilitado, /Configuración › Equipo/);
  // Ya recordado hoy: no vuelve a ofrecerlo.
  assert.ok(!textos(t({ armado: { estado: "armar", desde: "2026-12-01" }, recordadoHoy: true })).some((x) => x.startsWith("Recordarle")));
  // Por % de las ventas con el corte sin anotar; una participación.
  const pv = textos(t({ porVentas: true, corte: { mes: "noviembre", aviso: "corte:1|2026-11-01", desde: "2026-11-01", hasta: "2026-11-30", porcentaje: 6 } }));
  assert.ok(pv.includes("Anotar las ventas") && pv.includes("Ver los cortes"));
  assert.ok(textos(t({ esParticipacion: true, pct: 40 })).includes("Dónde va en la cara"));
  // Lo terminado: sólo la ficha.
  assert.deepEqual(textos(t({ desde: "2026-06-01", hasta: "2026-11-30" })), ["Ver la ficha"]);
  // Lo peligroso, en rojo.
  assert.equal(V.menuDeLaTarjeta(armar, HOY, "x", null).at(-1).peligro, true);
});

prueba("«Hecho hoy» (5 C): los apartados y anotar las ventas se deshacen 10 minutos; volver a mandar el armado, no", () => {
  const at = "2026-12-16T15:00:00Z";
  const ahora = Date.parse(at) + 60_000;
  const yo = (o) => ({ id: ++k, at, titulo: "x", tuyo: true, entidad: "reserva", entidad_id: "7", ...o });
  const dias = yo({ accion: "reserva_espacio.prorrogada", detalle: "EJEMPLO-PUN-04 · Café (ejemplo) · 2026-12-17→2026-12-24" });
  const soltada = yo({ accion: "reserva_espacio.soltada", detalle: "EJEMPLO-PUN-04 · Café (ejemplo) · 2026-12-24→2026-12-15" });
  const baja = yo({ accion: "reserva_espacio.baja", detalle: "EJEMPLO-PUN-04 · Café (ejemplo) · motivo: El proveedor desistió" });
  const corte = yo({ accion: "cobro.corte", entidad: "contrato", entidad_id: "12", detalle: "EJEMPLO-PUN-08 · 2026-11-01→2026-11-30 · $ 552.000" });
  const rearmado = yo({ accion: "montaje.rearmado", entidad: "contrato", entidad_id: "12", detalle: "EJEMPLO-PUN-02 · a quien monta" });
  assert.equal(H.fraseDeLoHecho(dias), "Le diste 7 días más al apartado de EJEMPLO-PUN-04: se suelta el 25 dic 2026");
  assert.equal(H.fraseDeLoHecho(soltada), "Soltaste el apartado de EJEMPLO-PUN-04: quedó libre");
  assert.equal(H.fraseDeLoHecho(baja), "Cancelaste el apartado de EJEMPLO-PUN-04: quedó libre");
  assert.equal(H.fraseDeLoHecho(corte), "Anotaste las ventas de noviembre de EJEMPLO-PUN-08: se cobran $ 552.000");
  assert.equal(H.fraseDeLoHecho({ ...rearmado, tuyo: false, quien: "Andrés (ejemplo)" }), "Andrés (ejemplo) le volvió a mandar a quien monta el armado de EJEMPLO-PUN-02");
  for (const l of [dias, soltada, baja, corte]) assert.equal(H.estadoDeLoHecho(l, ahora), "deshacer", l.accion);
  assert.equal(H.estadoDeLoHecho(rearmado, ahora), "no-se-deshace");
  assert.equal(H.estadoDeLoHecho(dias, ahora + 11 * 60_000), "ya-no");
  // Lo de otra persona no se deshace desde acá (sólo lo tuyo).
  assert.equal(H.estadoDeLoHecho({ ...dias, tuyo: false }, ahora), "nada");
  // Deshecho: no lo vuelve a ofrecer; el deshacer mismo no trae nada.
  const des = yo({ accion: "reserva_espacio.deshecha", at: "2026-12-16T15:02:00Z", detalle: "EJEMPLO-PUN-04 · Café (ejemplo) · 2026-12-15→2026-12-24 · soltado" });
  assert.ok(H.yaDeshechas([dias, soltada, des]).has(soltada.id));
  assert.ok(!H.yaDeshechas([dias, soltada, des]).has(dias.id));
  assert.equal(H.estadoDeLoHecho(des, ahora), "nada");
  const cdes = yo({ accion: "cobro.corte_deshecho", entidad: "contrato", entidad_id: "12", at: "2026-12-16T15:03:00Z", detalle: "EJEMPLO-PUN-08 · 2026-11-01→2026-11-30 · $ 552.000" });
  assert.ok(H.yaDeshechas([corte, cdes]).has(corte.id));
});

prueba("«Firmar contrato» de un apartado: `/ventas/panel/firmar/r7`, sólo con el diseño nuevo; «Ver los cortes» abre la pestaña", () => {
  assert.equal(E.fichaDeLaRuta("/ventas/panel/firmar/r7"), "firmar-r7");
  assert.equal(E.fichaDeLaRuta("/ventas/panel/firmar/c7"), null);
  assert.equal(E.rutaDeLaFicha("firmar-r7"), "/ventas/panel/firmar/r7");
  assert.equal(E.rutaDeLaFicha("c12?tab=cobro"), "/ventas/panel/contrato/c12?tab=cobro");
  assert.equal(E.fichaDelContratoCon("/ventas/panel/firmar/r7", false), null);
  assert.equal(E.moduloDeRutaCon("/ventas/panel/firmar/r7", false), null);
  assert.equal(E.esPanelDeVentas("/ventas/panel/firmar/r7", true), true);
});

prueba("los diálogos y la página de firmar no traen ámbar ni letras en línea; «Deshacer» sólo donde no se avisa", () => {
  for (const f of ["dialogos.tsx", "FirmarElApartado.tsx", "comunes.tsx"]) {
    const t = leer("src", "components", "PanelDeVentas", f);
    assert.ok(!/fontSize/.test(t), `${f}: sin letras en línea`);
    assert.ok(!/#(?:f59e0b|fbbf24|d97706|b45309|eab308|ca8a04|facc15)/i.test(t), `${f}: ámbar`);
  }
  const d = leer("src", "components", "PanelDeVentas", "dialogos.tsx");
  assert.match(d, /Al proveedor no le llega ningún correo\. Puedes deshacerlo durante 10 minutos\./);
  assert.match(d, /al proveedor no le llega ningún correo: el aviso sale al firmar\./);
  assert.match(d, /Solo sus ventas: nunca las de otro proveedor\./);
  const p = leer("src", "components", "PanelDeVentas", "PanelDeVentas.tsx");
  assert.match(p, /data-volver-a-mandarlo>Volver a mandarlo a armar</);
  assert.ok(!/volverAMandarloAArmar\([^)]*\)[^;]*deshacer/.test(p), "volver a mandar el armado no trae «Deshacer»");
});

console.log("\npaneles · las páginas del panel (etapa 5 D)");

const ENTRADA = {
  sede: "EJEMPLO", hoy: HOY, quienMonta: ["marta@supermercado.ejemplo"],
  sinMueble: [{ espacio: "EJEMPLO-GON-05", codigo: "GON-05·A", proveedor: "Aseo (ejemplo)", hasta: "2027-06-30" }],
  soloEnElPlano: [{ espacio: "EJEMPLO-NEV-04", codigo: "NEV-04", proveedor: "Lácteos (ejemplo)", desde: "2026-02-01", hasta: "2027-01-31" }],
  precioSinForma: [{ leaseId: 21, valor: 1_800_000 }, { leaseId: 22, valor: 1_800_000 }],
  sinTermino: [{ espacio: "EJEMPLO-GON-02-B-PC3", codigo: "GON-02·B·PC3", leaseId: 31, proveedor: "Snacks (ejemplo)", desde: "2026-10-01", hasta: "2027-03-31", cara: "GON-02·B" }],
  ocupadoSinContrato: [{ espacio: "EJEMPLO-GON-03-B", codigo: "GON-03·B", sede: "EJEMPLO" }],
  reservadoAMano: [{ espacio: "EJEMPLO-GON-04-B", codigo: "GON-04·B" }],
  participacionSinMueble: [{ clave: "sinmueble|EJEMPLO-NEV-03", codigo: "NEV-03", enElPlano: true, vivas: 1, hasta: "2027-03-31", proveedores: ["Lácteos (ejemplo)"], leaseIds: [41], fixtureId: "f-nev3" }],
  conProblemas: [{ clave: "EJEMPLO-GON-01|err", codigo: "GON-01 · A", problemas: 1, fixtureId: "f-gon1", cara: "A" }],
  paraRevisar: [{ clave: "EJEMPLO-NEV-01|rev", codigo: "NEV-01", fixtureId: "f-nev1", cara: "A" }],
  montajesViejos: [{ espacio: "EJEMPLO-PUN-01", codigo: "PUN-01", proveedor: "Snacks (ejemplo)", desde: "2026-10-01", leaseId: 51 }],
};

prueba("«Datos por corregir»: los 10 casos del dibujo, en su orden, cada uno con su línea y sus botones", () => {
  const casos = C.casosDeVentas(ENTRADA);
  assert.deepEqual(casos.map((c) => c.tipo), [
    "Contrato sin mueble en el plano", "Contrato que solo vive en el plano", "Contratos cargados antes: ¿el valor es al mes o el total?",
    "Contrato de participación sin término", "Ocupado sin contrato", "Marcado reservado a mano", "Participación sin mueble",
    "Distribución con problemas", "Distribución para revisar", "Montaje sin reporte",
  ]);
  assert.equal(C.subtituloDeCorregir(casos.length, "EJEMPLO"), "10 casos en EJEMPLO");
  assert.equal(C.subtituloDeCorregir(0, "EJEMPLO"), "Ningún caso en EJEMPLO");
  const b = (i) => casos[i].botones.map((x) => x.texto);
  assert.deepEqual(b(0), ["Ubicarlo en el plano", "Cancelar el contrato de la base"]);
  assert.deepEqual(b(1), ["Pasarlo a la base"]);
  assert.deepEqual(b(2), ["Es al mes", "Es el total"]);
  assert.deepEqual(b(3), ["Ponerle su %…", "Es la cara entera"]);
  assert.deepEqual(b(4), ["Registrar su contrato", "Dejarla libre"]);
  assert.deepEqual(b(5), ["Apartarla de verdad", "Liberarla"]);
  assert.deepEqual(b(6), ["Volver a venderla por partes", "Terminar lo que queda…"]);
  assert.deepEqual(b(7), ["Arreglarla en la cara"]);
  // Ronda 19: sin «Sigue bien así»; «Subir la foto tú» en lugar de «Ya estaba armada».
  assert.deepEqual(b(8), ["Revisar la cara"]);
  assert.deepEqual(b(9), ["Subir la foto tú", "Pedirle la foto a marta@supermercado.ejemplo"]);
  assert.equal(casos[0].linea, "GON-05·A, Aseo (ejemplo), hasta el 30 jun 2027: la base lo tiene y ningún plano lo dibuja.");
  assert.equal(casos[1].linea, "NEV-04, Lácteos (ejemplo), del 1 feb 2026 al 31 ene 2027: el plano lo dibuja y la base no lo tiene.");
  assert.equal(casos[2].linea, "2 contratos de la planilla vieja dicen «$ 1.800.000» sin decir si es al mes o por todo el periodo.");
  assert.match(casos[3].linea, /^GON-02·B·PC3, Snacks \(ejemplo\), del 1 oct 2026 al 31 mar 2027: no dice qué % de la cara le toca, así que cuenta como la cara entera hasta que se aclare\. Por eso la GON-02·B se ve tomada\.$/);
  assert.equal(casos[4].linea, "GON-03·B: el plano la muestra ocupada y no tiene contrato ni apartado.");
  assert.equal(casos[5].linea, "GON-04·B: alguien la marcó «reservada» a mano, sin proveedor ni fecha. Así no se suelta nunca.");
  assert.equal(casos[6].linea, "NEV-03: en Diseñar el plano ya no se vende por partes y tiene 1 participación viva de Lácteos (ejemplo) hasta el 31 mar 2027.");
  assert.equal(casos[9].linea, "PUN-01, Snacks (ejemplo): arrancó el 1 oct 2026 y nadie mandó nunca la foto del armado.");
  // Lo que avisa pregunta antes (diálogo); lo que no está, dice por qué.
  assert.ok(casos[0].botones[1].dialogo && casos[3].botones[0].dialogo && casos[6].botones[1].dialogo);
  // Ronda 19: «Dejarla libre» y «Subir la foto tú» están; «Subir la foto tú» abre su diálogo.
  assert.ok(!casos[4].botones[1].deshabilitado && !casos[9].botones[0].deshabilitado && casos[9].botones[0].dialogo && casos[9].botones[0].pri);
  // Sin el plano que la marca, «Dejarla libre» no tiene qué borrar: apagado, con su porqué.
  const sinPlano = C.casosDeVentas({ ...ENTRADA, ocupadoSinContrato: [{ espacio: "EJEMPLO-GON-03-B", codigo: "GON-03·B" }] });
  assert.match(sinPlano[4].botones[1].deshabilitado, /recarga la página/);
  // Sin nadie en la libreta, «Pedirle la foto» queda apagado y dice dónde se arregla.
  const sin = C.casosDeVentas({ ...ENTRADA, quienMonta: [] });
  assert.match(sin[9].botones[1].deshabilitado, /Nadie recibe los avisos de montaje de EJEMPLO: elige quién los recibe en Configuración › Equipo\./);
  assert.equal(sin[9].botones[1].texto, "Pedirle la foto a quien monta");
  // Lo que el plano no deja pasar dice por qué y se corrige en el plano.
  const inc = C.casosDeVentas({ ...ENTRADA, soloEnElPlano: [{ ...ENTRADA.soloEnElPlano[0], motivo: "sin proveedor" }] });
  assert.deepEqual(inc[1].botones.map((x) => x.texto), ["Corregirlo en el plano"]);
  assert.match(inc[1].linea, /No se puede pasar: sin proveedor\.$/);
  // Sin nada: ningún caso.
  assert.equal(C.casosDeVentas({ ...ENTRADA, sinMueble: [], soloEnElPlano: [], precioSinForma: [], sinTermino: [], ocupadoSinContrato: [], reservadoAMano: [], participacionSinMueble: [], conProblemas: [], paraRevisar: [], montajesViejos: [] }).length, 0);
});

prueba("«Ponerle su %»: el % se lee con coma o punto, de 0,01 a 100", () => {
  assert.equal(C.puntosDelPct("30"), 3000);
  assert.equal(C.puntosDelPct("12,5"), 1250);
  assert.equal(C.puntosDelPct("12.5 %"), 1250);
  assert.equal(C.puntosDelPct("100"), 10000);
  for (const mal of ["0", "101", "", "abc", "1,234"]) assert.equal(C.puntosDelPct(mal), null, mal);
});

prueba("las direcciones de las páginas: `/ventas/panel/planilla|corregir|historial` y `/vender/espacio/…`, sólo con el diseño nuevo", () => {
  for (const p of ["planilla", "corregir", "historial"]) {
    assert.equal(E.paginaDeLaRuta(`/ventas/panel/${p}`), p);
    assert.equal(E.RUTA_DE_LA_PAGINA[p], `/ventas/panel/${p}`);
    assert.equal(E.moduloDeRutaCon(`/ventas/panel/${p}`, true), "inicio");
    assert.equal(E.moduloDeRutaCon(`/ventas/panel/${p}`, false), null, "apagado no es de nadie: va al Inicio");
    assert.equal(E.esPanelDeVentas(`/ventas/panel/${p}`, true), true);
    assert.equal(E.esPanelDeVentas(`/ventas/panel/${p}`, false), false);
  }
  assert.equal(E.paginaDeLaRuta("/ventas/panel/otra"), null);
  assert.equal(E.espacioDeLaRuta("/vender/espacio/EJEMPLO-PUN-03"), "EJEMPLO-PUN-03");
  assert.equal(E.espacioDeLaRuta(E.rutaDeLaFichaDelEspacio("ejemplo-gon-02-b")), "EJEMPLO-GON-02-B");
  assert.equal(E.moduloDeRutaCon("/vender/espacio/EJEMPLO-PUN-03", true), "contratos", "la pestaña marcada es «Vender»");
  assert.equal(E.moduloDeRutaCon("/vender/espacio/EJEMPLO-PUN-03", false), null);
});

prueba("el historial: los chips cuentan todo, la búsqueda no distingue tildes, «Cómo terminó» y el motivo de la bitácora", () => {
  const filas = [
    { lease_id: 1, espacio: "EJEMPLO-NEV-01", estado: "terminado", proveedor: "Lácteos (ejemplo)", marca: null, desde: "2025-06-01", hasta: "2026-05-31", cancelado_desde: null },
    { lease_id: 2, espacio: "EJEMPLO-PUN-07", estado: "cancelado", proveedor: "Dulces (ejemplo)", marca: null, desde: "2026-02-01", hasta: "2026-07-31", cancelado_desde: "2026-02-20" },
    { lease_id: 3, espacio: "EJEMPLO-GON-04", estado: "reemplazado", proveedor: "Café (ejemplo)", marca: null, desde: "2025-08-01", hasta: "2026-07-31", cancelado_desde: "2026-03-01" },
  ];
  const nombre = (e) => ({ codigo: e.replace("EJEMPLO-", ""), tipo: e.includes("NEV") ? "Nevera" : "Punta de góndola" });
  assert.deepEqual(G.cuentasDelHistorial(filas), { "": 3, terminado: 1, cancelado: 1, reemplazado: 1 });
  assert.deepEqual(G.filtrarElHistorial(filas, "", "lacteos", nombre).map((f) => f.lease_id), [1]);
  assert.deepEqual(G.filtrarElHistorial(filas, "cancelado", "", nombre).map((f) => f.lease_id), [2]);
  assert.deepEqual(G.filtrarElHistorial(filas, "", "nevera", nombre).map((f) => f.lease_id), [1]);
  assert.equal(G.comoTermino(filas[0]), "Terminó el 31 may 2026");
  assert.equal(G.comoTermino(filas[1]), "Cancelado el 20 feb 2026");
  assert.equal(G.comoTermino(filas[2]), "Reemplazado el 1 mar 2026");
  const m = G.motivosDeLaBitacora([{ accion: "contrato.baja", entidad_id: "2", detalle: "EJEMPLO-PUN-07 · — · motivo: Se cargó mal · ana@supermercado.ejemplo" }]);
  assert.equal(m.get(2), "Se cargó mal");
});

prueba("la ficha del espacio: sus contratos (con el apartado) y el eje de jul 2025 a dic 2027", () => {
  const h = [
    { lease_id: 7, espacio: "EJEMPLO-PUN-03", estado: "vigente", proveedor: "Aseo (ejemplo)", marca: null, desde: "2026-07-01", hasta: "2026-12-29", valor_al_mes: 600_000 },
    { lease_id: 5, espacio: "EJEMPLO-PUN-03", estado: "cancelado", proveedor: "Dulces (ejemplo)", marca: null, desde: "2026-02-01", hasta: "2026-06-30", valor_al_mes: 600_000 },
  ];
  const f = G.contratosDelEspacio(h, "EJEMPLO-PUN-03", HOY, null, new Map([[5, "Se cargó mal"]]));
  assert.deepEqual(f.map((x) => [x.texto, x.ficha, x.barra]), [["Vigente", "c7", "Vendido"], ["Cancelado", null, "Cancelado"]]);
  assert.equal(f[1].motivo, "Se cargó mal");
  const ap = G.contratosDelEspacio([], "EJEMPLO-PUN-04", HOY, { desde: "2026-12-20", hasta: "2027-03-31", caduca: "2026-12-17", proveedor: "Café (ejemplo)" });
  assert.deepEqual(ap.map((x) => [x.texto, x.clase]), [["Apartado hasta el 17 dic 2026", "apartado"]]);
  const eje = G.ejeDeLaLinea(HOY);
  assert.equal(eje.desde, "2025-07-01");
  assert.equal(eje.hasta, "2027-12-31");
  assert.deepEqual(eje.rayas, ["2026-01-01", "2026-07-01", "2027-01-01", "2027-07-01"]);
  assert.ok(eje.x(HOY) > 50 && eje.x(HOY) < 60);
});

prueba("la planilla: el resumen de la revisión y el aviso al guardar (avisa: no se deshace)", () => {
  assert.equal(G.resumenDeLaRevision([{ estado: "ok" }, { estado: "ok" }, { estado: "ok" }, { estado: "aviso" }, { estado: "error" }]),
    "5 filas. 3 listas, 1 con aviso y 1 no entra.");
  assert.equal(G.avisoDeLaPlanilla(3, { smtp_listo: true, comercial: [], montaje: ["m@x"], proveedor: ["p@x"] }),
    "Guardaste 3 contratos de la planilla. Les avisamos por correo a los proveedores y a quien monta.");
  assert.equal(G.avisoDeLaPlanilla(1, { smtp_listo: true, comercial: [], montaje: [], proveedor: [], sede_de_ejemplo: true }),
    "Guardaste 1 contrato de la planilla. En la sede de ejemplo no sale ningún correo.");
});

prueba("«Hecho hoy» de lo de «Datos por corregir»: lo que no avisa se deshace; lo deshecho no se vuelve a ofrecer", () => {
  const ahora = Date.parse("2026-12-16T15:05:00Z");
  const yo = (o) => ({ id: ++k, at: "2026-12-16T15:00:00Z", titulo: "x", tuyo: true, quien: "Tú", ...o });
  const pasar = yo({ accion: "contrato.importado", entidad: "espacio", entidad_id: "EJEMPLO-NEV-04", detalle: "1 contrato importado del JSON del layout: EJEMPLO-NEV-04" });
  const libre = yo({ accion: "espacio.estado", entidad: "espacio", entidad_id: "EJEMPLO-GON-03-B", detalle: "occupied → free" });
  const pct = yo({ accion: "participacion.termino_puesto", entidad: "contrato", entidad_id: "31", detalle: "EJEMPLO-GON-02-B-PC3 · 30 %" });
  const precio = yo({ accion: "contrato.precio_corregido", entidad: "contrato", entidad_id: "21", detalle: "EJEMPLO-PUN-02 · Valor de antes 1.800.000 leído al mes × 6.00 meses = total 10.800.000" });
  for (const l of [pasar, libre, pct, precio]) assert.equal(H.estadoDeLoHecho(l, ahora), "deshacer", l.accion);
  assert.equal(H.fraseDeLoHecho(pasar), "Pasaste a la base el contrato de NEV-04");
  assert.equal(H.fraseDeLoHecho(libre), "Dejaste libre GON-03·B");
  assert.equal(H.fraseDeLoHecho({ ...libre, tuyo: false, quien: "Andrés (ejemplo)" }), "Andrés (ejemplo) dejó libre GON-03·B");
  // La tarjeta de antes (todo de una vez, sin espacio): no se deshace.
  assert.equal(H.estadoDeLoHecho({ ...pasar, entidad: null, entidad_id: null }, ahora), "no-se-deshace");
  const des = yo({ accion: "espacio.estado_deshecho", entidad: "espacio", entidad_id: "EJEMPLO-GON-03-B", at: "2026-12-16T15:01:00Z", detalle: "free → occupied" });
  assert.ok(H.yaDeshechas([libre, des]).has(libre.id));
  assert.equal(H.estadoDeLoHecho(des, ahora), "nada");
  const pdes = yo({ accion: "contrato.precio_corregido", entidad: "contrato", entidad_id: "21", at: "2026-12-16T15:02:00Z", detalle: "EJEMPLO-PUN-02 · Deshecho: vuelve a 1.800.000, sin forma" });
  assert.ok(H.yaDeshechas([precio, pdes]).has(precio.id));
  assert.equal(H.estadoDeLoHecho(pdes, ahora), "nada");
});

prueba("las páginas no traen ámbar ni letras en línea, y lo que avisa no trae «Deshacer»", () => {
  for (const f of ["DatosPorCorregir.tsx", "CorregirVentas.tsx", "PlanillaDelPanel.tsx", "HistorialDeContratos.tsx", "FichaDelEspacio.tsx", "paginas-del-panel.css"]) {
    const t = leer("src", "components", "PanelDeVentas", f);
    assert.ok(!/fontSize/.test(t), `${f}: sin letras en línea`);
    assert.ok(!/#(?:f59e0b|fbbf24|d97706|b45309|eab308|ca8a04|facc15)/i.test(t), `${f}: ámbar`);
  }
  const c = leer("src", "components", "PanelDeVentas", "CorregirVentas.tsx");
  assert.ok(!/recordarElArmado\([^)]*\)[^;]*\n[^\n]*listo\(/.test(c), "pedirle la foto avisa: sin «Deshacer»");
  assert.match(c, /No se deshace\. Si fue un error, vuelve a venderla desde Vender\./);
  const p = leer("src", "components", "PanelDeVentas", "PlanillaDelPanel.tsx");
  assert.ok(!/deshacer/i.test(p.replace(/no se deshace/gi, "")), "guardar la planilla avisa: sin «Deshacer»");
});

console.log("\npaneles · las decisiones de la ronda 19");

const T = await cargar("types/fixtures.ts");
const CP = await cargar("utils/convertirPlano.ts");

prueba("«Dejarla libre» borra la marca vieja: «No se deshace» en «Hecho hoy», con su frase", () => {
  const ahora = Date.parse("2026-12-16T15:05:00Z");
  const l = { id: 900, at: "2026-12-16T15:00:00Z", titulo: "x", tuyo: true, quien: "Tú", accion: "espacio.marca_borrada",
    entidad: "espacio", entidad_id: "EJEMPLO-GON-03-B", detalle: "EJEMPLO-GON-03-B · la marca «Ocupado» a mano del plano de EJEMPLO" };
  assert.equal(H.estadoDeLoHecho(l, ahora), "no-se-deshace");
  assert.equal(H.fraseDeLoHecho(l), "Dejaste libre GON-03·B: se borró la marca «Ocupado» vieja del plano");
  assert.equal(H.fraseDeLoHecho({ ...l, tuyo: false, quien: "Andrés (ejemplo)" }), "Andrés (ejemplo) dejó libre GON-03·B: se borró la marca «Ocupado» vieja del plano");
  const c = leer("src", "components", "PanelDeVentas", "CorregirVentas.tsx");
  assert.match(c, /listo\(`Dejaste libre \$\{codigo\}: se borró la marca «Ocupado» vieja del plano\. No se deshace\.`\);/, "sin «Deshacer»");
  assert.match(c, /onListo\(aprobada \?[^;]*\(\) => deshacerLaSubida\(m\.id\)\)/s, "«Subir la foto tú» se deshace");
  assert.ok(!/texto: "(Sigue bien así|Ya estaba armada)"/.test(leer("src", "components", "PanelDeVentas", "corregir.ts")));
});

prueba("«Lleva planograma»: sin marca, lo que no se vende; con la marca, la marca; el plano la conserva", () => {
  assert.equal(T.llevaPlanograma({ type: "gondola" }), false);
  assert.equal(T.llevaPlanograma({ type: "gondola", rentable: false }), true);
  assert.equal(T.llevaPlanograma({ type: "gondola", rentable: false, llevaPlanograma: false }), false);
  assert.equal(T.llevaPlanograma({ type: "gondola", llevaPlanograma: true }), true);
  const cat = { tipos: [{ type: "gondola_doble", label: "Góndola doble" }], altos: {}, colores: {} };
  const base = { id: "f1", code: "GON-12", type: "gondola", gondolaType: "double", label: "x", cx: 2, cz: 2, w: 4, d: 1, h: 1.5, rotY: 0, color: "#fff",
    status: "free", supplierName: "", brandCategory: "", negotiatedValue: 0, startDate: "", endDate: "", observation: "", sede: "EJEMPLO", rentable: false };
  // Sin marca: el 2D no la inventa.
  const [sin] = CP.storeToItems([base], cat);
  assert.ok(!("llevaPlanograma" in sin));
  assert.ok(!("llevaPlanograma" in CP.itemsToStore([sin], [base], cat)[0]));
  // Desmarcado en el 2D: se guarda el false; vuelto a marcar, el true.
  const [vuelta] = CP.itemsToStore([{ ...sin, llevaPlanograma: false }], [base], cat);
  assert.equal(vuelta.llevaPlanograma, false);
  assert.equal(CP.storeToItems([vuelta], cat)[0].llevaPlanograma, false);
  assert.equal(CP.itemsToStore([{ ...sin, llevaPlanograma: true }], [vuelta], cat)[0].llevaPlanograma, true);
  const f = leer("src", "components", "FloorPlan2D", "FloorPlan2D.tsx");
  assert.match(f, /CON_FORMA && isAdmin && muebleDelStore && tieneSuperficie\(muebleDelStore\.type\) && \(\s*<FilaDelPanel k="Lleva planograma"/);
  assert.match(f, /Ni se vende ni lleva planograma: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas\./);
});
