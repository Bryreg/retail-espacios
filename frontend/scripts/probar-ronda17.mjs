/**
 * Pruebas de la ronda 17 del rediseño (MAPA §19; decisiones del dueño del 30
 * dic 2026), sin navegador.
 *   npm run probar:ronda17
 *
 *  · «A quién ofrecerle espacio»: la regla de la Ficha de negociación (quien ya
 *    está, quien lo tuvo, quien está al lado, quien renueva), «Rinde más que su
 *    espacio» sólo con el ERP, el aviso de quien monta como razón, el orden.
 *  · «Hecho hoy»: «Descartar», «Sacarla de venta» y «Ahora no» se deshacen 10
 *    minutos; lo deshecho no vuelve a ofrecer «Deshacer».
 *  · «Datos por corregir»: el caso C-8 «El plano no coincide con la tienda» va
 *    arriba, con «Abrir Diseñar el plano» y «Descartar».
 *  · «Sugerencias de reparto»: la frase y el %.
 *  · Quien monta nunca ve plata: lo suyo no nombra precios.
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
  const salida = join(mkdtempSync(join(tmpdir(), "r17-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
    external: ["react", "react/*", "lucide-react", "axios", "zustand", "react-router-dom"],
    loader: { ".css": "empty" },
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const O = await cargar("components/PanelDeVentas/ofrecer.ts");
const H = await cargar("components/PanelDeVentas/hechoHoy.ts");
const C = await cargar("components/PanelDeVentas/corregir.ts");
const F = await cargar("components/Montaje/fechaDelAviso.ts");

const prueba = (n, fn) => {
  try { fn(); console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

const espacio = (x) => ({ fixtureId: "f", cara: "A", estado: "libre", libreAlMes: 600_000, pctLibre: null, partesLibres: null,
  clientes: [], vecinos: [], libreDesde: null, tuvo: null, ...x });
const contexto = {
  sede: "EJEMPLO",
  renuevan: [{ proveedor: "Dulces (ejemplo)", codigo: "PUN-05", fecha: "2026-12-19", alMes: 600_000 }],
  pctDe: (codigo, p) => (codigo === "GON-01·A" && p === "Galletas (ejemplo)" ? 40 : codigo === "GON-01·A" && p === "Snacks (ejemplo)" ? 30 : null),
  hastaDe: () => "2027-07-04",
  pagaAlMes: { "Galletas (ejemplo)": 180_000, "Dulces (ejemplo)": 600_000 },
  canon: 4_907_000,
};
const PUN06 = espacio({ espacio: "EJEMPLO-PUN-06", codigo: "PUN-06", libreDesde: "2026-11-30",
  tuvo: { proveedor: "Dulces (ejemplo)", desde: "2026-06-01", hasta: "2026-11-30", alMes: 600_000 } });
const GON01 = espacio({ espacio: "EJEMPLO-GON-01", codigo: "GON-01·A", estado: "parcial", libreAlMes: 135_000, pctLibre: 30,
  clientes: ["Galletas (ejemplo)", "Snacks (ejemplo)"] });
const NEV01 = espacio({ espacio: "EJEMPLO-NEV-01", codigo: "NEV-01", estado: "parcial", libreAlMes: 350_000, pctLibre: 50, clientes: [] ,
  vecinos: [{ proveedor: "Lácteos (ejemplo)", codigo: "NEV-01·B" }] });
const ventasConRinde = {
  "Galletas (ejemplo)": { con_nit: true, rinde: true, sube_pct: 25, desde: "2026-07-05",
    con: { desde: "2026-07-05", hasta: "2026-12-13", por_dia: 225_000 }, antes: { desde: "2026-01-24", hasta: "2026-07-04", por_dia: 180_000 }, anio_anterior: null },
};

prueba("A quién ofrecerle: quien lo tuvo, quien ya está y quien está al lado (la regla de la Ficha de negociación)", () => {
  const f = O.aQuienOfrecer([PUN06, GON01, NEV01], contexto, [], null);
  const p = f.find((x) => x.espacio === "EJEMPLO-PUN-06");
  assert.equal(p.proveedor, "Dulces (ejemplo)");
  assert.equal(p.que, "PUN-06, libre desde el 30 nov 2026");
  assert.equal(p.por, "Ofrécesela a Dulces (ejemplo): la tuvo hasta el 30 nov 2026 y renueva PUN-05 el 19 dic 2026.");
  const g = f.find((x) => x.espacio === "EJEMPLO-GON-01");
  assert.equal(g.que, "El 30 % libre de GON-01·A");
  assert.equal(g.por, "Ya están Galletas (ejemplo), con el 40 %, y Snacks (ejemplo), con el 30 %: ofrécelo a uno de los dos.");
  assert.equal(g.rinde, null, "sin el ERP no sale «Rinde más que su espacio»");
  const n = f.find((x) => x.espacio === "EJEMPLO-NEV-01");
  assert.equal(n.por, "Ofrécesela a Lácteos (ejemplo), que ya está en NEV-01·B.");
  assert.ok(p.razones.some((r) => /12 % de lo que cobra la sede/.test(r)));
});

prueba("con el ERP: «Rinde más que su espacio» y el que rinde va primero", () => {
  const f = O.aQuienOfrecer([PUN06, GON01, NEV01], contexto, [], ventasConRinde);
  const g = f.find((x) => x.espacio === "EJEMPLO-GON-01");
  assert.equal(g.proveedor, "Galletas (ejemplo)");
  assert.equal(g.por, "Ofrécele el 30 % a Galletas (ejemplo), que ya tiene el 40 %.");
  assert.equal(g.rinde, "Desde que tiene su espacio vende 25 % más al día en la sede: $ 180.000 → $ 225.000, según tu ERP.");
  assert.equal(g.ya, 40);
  assert.equal(f[0].espacio, "EJEMPLO-GON-01", "lo que rinde va antes que lo demás");
  assert.ok(!/ocupa/i.test(JSON.stringify(f)), "nunca compara lo que ocupa con lo que vende");
});

prueba("el aviso de quien monta es una razón, y va primero", () => {
  const f = O.aQuienOfrecer([GON01, PUN06], contexto, [{ espacio: "EJEMPLO-PUN-06", proveedor: "Dulces (ejemplo)", autor: "Marta (ejemplo)", cuando: "hoy" }], null);
  assert.equal(f[0].espacio, "EJEMPLO-PUN-06");
  assert.match(f[0].por, /Marta \(ejemplo\) avisó hoy que la quiere\.$/);
  assert.equal(f[0].reco.alMes, 1_200_000, "con la renovación de la 5: $ 1.200.000 al mes");
});

prueba("«Hecho hoy»: descartar, sacar de venta y «Ahora no» se deshacen 10 minutos y lo deshecho ya no", () => {
  const ahora = Date.parse("2026-12-16T15:00:00Z");
  const l = (id, accion, min, detalle, entidad_id = "EJEMPLO-GON-04-B") => ({ id, accion, titulo: "", entidad: "aviso_de_quien_monta", entidad_id, detalle,
    at: new Date(ahora - min * 60_000).toISOString(), tuyo: true });
  const d = l(1, "aviso_de_quien_monta.descartado", 2, "EJEMPLO-PUN-06 · aviso 1 · Un proveedor quiere un espacio · Marta (ejemplo)", "EJEMPLO-PUN-06");
  const s = l(2, "aviso_de_quien_monta.sacado_de_venta", 1, "EJEMPLO-GON-04-B · aviso 3 · Algo pasa en un espacio libre · Marta (ejemplo) · free → maintenance");
  const viejo = l(3, "aviso_de_quien_monta.descartado", 30, "EJEMPLO-GON-03-B · aviso 2 · x · y", "EJEMPLO-GON-03-B");
  const p = { ...l(4, "planograma.sugerencia_pospuesta", 1, "EJEMPLO-GON-09-A · 2026-12"), entidad: "planograma", entidad_id: "EJEMPLO-GON-09-A" };
  assert.equal(H.estadoDeLoHecho(d, ahora), "deshacer");
  assert.equal(H.estadoDeLoHecho(s, ahora), "deshacer");
  assert.equal(H.estadoDeLoHecho(p, ahora), "deshacer");
  assert.equal(H.estadoDeLoHecho(viejo, ahora), "ya-no");
  assert.equal(H.fraseDeLoHecho(d), "Descartaste el aviso de Marta (ejemplo) sobre PUN-06");
  assert.equal(H.fraseDeLoHecho(s), "Sacaste de venta GON-04·B: no se ofrece en Vender hasta que la devuelvas");
  assert.equal(H.fraseDeLoHecho(p), "Dejaste para el mes que viene la sugerencia de reparto de EJEMPLO-GON-09-A");
  assert.equal(H.avisoDe(s), 3);
  const deshecho = l(5, "aviso_de_quien_monta.deshecho", 0, "EJEMPLO-GON-04-B · aviso 3 · Algo pasa · Marta · maintenance → free");
  assert.equal(H.estadoDeLoHecho(deshecho, ahora), "nada");
  assert.deepEqual([...H.yaDeshechas([d, s, deshecho])], [2], "deshace el del aviso 3, no el del aviso 1");
  assert.equal(H.fraseDeLoHecho(deshecho), "Volviste a poner en venta GON-04·B");
  assert.equal(H.esDePlanogramas("planograma.sugerencia_pospuesta"), true);
  assert.equal(H.esDePlanogramas("aviso_de_quien_monta.descartado"), false);
});

prueba("«Datos por corregir»: «El plano no coincide con la tienda» (C-8) va arriba, con sus dos botones", () => {
  const vacia = { sede: "EJEMPLO", hoy: "2026-12-16", sinMueble: [{ espacio: "EJEMPLO-X", codigo: "X", proveedor: "p", hasta: "" }], soloEnElPlano: [], precioSinForma: [],
    sinTermino: [], ocupadoSinContrato: [], reservadoAMano: [], participacionSinMueble: [], conProblemas: [], paraRevisar: [], montajesViejos: [], quienMonta: [],
    planoNoCoincide: [{ id: 7, codigo: "PUN-06", que: "Hay un mueble que el plano no tiene", autor: "Marta (ejemplo)", cuando: "hoy", nota: "Junto a la PUN-06 hay una nevera que el plano no tiene." }] };
  const casos = C.casosDeVentas(vacia);
  assert.equal(casos[0].tipo, "El plano no coincide con la tienda");
  assert.equal(casos[0].linea, "Marta (ejemplo) avisó hoy: «Junto a la PUN-06 hay una nevera que el plano no tiene.» (cerca de PUN-06).");
  assert.deepEqual(casos[0].botones.map((b) => b.texto), ["Abrir Diseñar el plano", "Descartar"]);
  assert.equal(casos[1].tipo, "Contrato sin mueble en el plano");
  assert.equal(C.casosDeVentas({ ...vacia, planoNoCoincide: [] })[0].tipo, "Contrato sin mueble en el plano");
});

prueba("la fecha del aviso: «hoy, 8:40 a. m.» o «el 11 dic 2026, …»", () => {
  const ahora = Date.parse("2026-12-16T20:00:00Z");
  assert.match(F.fechaCorta("2026-12-16T13:40:00Z", ahora), /^hoy, 8:40/);
  assert.match(F.fechaCorta("2026-12-11T20:20:00Z", ahora), /^el 11 dic 2026, 3:20/);
});

prueba("quien monta nunca ve plata: «Avisar» y «Tus avisos» no nombran precios ni tarifas", () => {
  const t = leer("src", "components", "Montaje", "AvisarALaAdministracion.tsx");
  assert.ok(!/pesos\(|tarifa|\$ /.test(t), "la pantalla de quien monta no lleva plata");
  assert.ok(!/fetch.*contratos|getLeases/.test(t));
});

prueba("sin dependencias nuevas, sin ámbar ni dorado en lo nuevo", () => {
  const css = leer("src", "components", "Montaje", "avisar.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/amber|ambar|ámbar|gold|dorad|ocre|#f59e0b|#d97706|#fbbf24/i.test(css));
});
