/**
 * El canon del mes: la gemela del navegador contra los casos del servidor.
 *   npm run probar:canon
 *
 * Inicio y «Todas las sedes» decían dos cifras de la misma sede (auditoría
 * P1-16): una sumaba el valor al mes completo de lo vigente hoy y la otra
 * prorrateaba por días. Queda UNA definición, `utils/canon.ts` y
 * `backend/app/services/canon.py`, y las dos corren `scripts/casos/canon.json`
 * (allá, `tests/test_canon.py`). Además se afirma que Inicio usa ESTA cuenta y
 * no vuelve a sumar «al mes» por su lado, y que no usa la fecha del navegador.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (...p) => readFileSync(join(raiz, ...p), "utf8");

let hechas = 0;
function prueba(nombre, fn) {
  fn();
  hechas += 1;
  console.log(`  ✓ ${nombre}`);
}

const { build } = await import("esbuild");
const r = await build({
  entryPoints: [join(raiz, "src", "utils", "canon.ts")], bundle: true, write: false, format: "esm",
  platform: "neutral", logLevel: "silent",
});
const C = await import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));
const casos = JSON.parse(leer("scripts", "casos", "canon.json")).casos;

prueba(`el canon del mes da lo mismo que el servidor (${casos.length} casos de casos/canon.json)`, () => {
  assert.ok(casos.length >= 10, "casos/canon.json tiene muy pocos casos");
  const mal = casos.filter((c) => C.canonDelMes(c.contratos, c.cortes, c.mes) !== c.canon)
    .map((c) => `${c.mes}: ${C.canonDelMes(c.contratos, c.cortes, c.mes)} (se esperaba ${c.canon}; ${c.por})`);
  assert.deepEqual(mal, [], `\n         ${mal.join("\n         ")}`);
});

prueba("siempre pesos enteros", () => {
  for (const c of casos) assert.ok(Number.isInteger(C.canonDelMes(c.contratos, c.cortes, c.mes)), c.por);
});

prueba("«hoy» es el de Colombia: a las 8 p. m. del 31 en Bogotá sigue siendo el 31", () => {
  // 2026-11-01 01:00 UTC = 2026-10-31 20:00 en Bogotá.
  assert.equal(C.hoyEnColombia(Date.UTC(2026, 10, 1, 1, 0)), "2026-10-31");
  assert.equal(C.hoyEnColombia(Date.UTC(2026, 10, 1, 5, 0)), "2026-11-01");
});

prueba("un instante se muestra con el día de Colombia; una fecha pura queda como vino", () => {
  // 21:30 del 20 de noviembre en Bogotá = 02:30 del 21 en UTC.
  assert.equal(C.diaEnColombia("2026-11-21T02:30:00Z"), "2026-11-20");
  assert.equal(C.diaEnColombia("2026-11-21T02:30:00+00:00"), "2026-11-20");
  assert.equal(C.diaEnColombia("2026-11-21T02:30:00.123456+00:00"), "2026-11-20");
  // SQLite devuelve el instante sin zona: es UTC, no la hora del navegador.
  assert.equal(C.diaEnColombia("2026-11-21T02:30:00"), "2026-11-20");
  assert.equal(C.diaEnColombia("2026-11-21T02:30:00.5"), "2026-11-20");
  assert.equal(C.diaEnColombia("2026-11-20T21:30:00-05:00"), "2026-11-20");
  assert.equal(C.diaEnColombia("2026-11-21T05:00:00Z"), "2026-11-21");
  assert.equal(C.diaEnColombia("2026-11-21"), "2026-11-21");
  assert.equal(C.diaEnColombia("cualquier cosa"), "cualquier ");
});

prueba("Suscripción › «Cambios de estado» usa el día de Colombia, no los diez primeros caracteres", () => {
  const pantalla = leer("src", "components", "suscripcion", "MiSuscripcion.tsx");
  const i = pantalla.indexOf("function fecha(");
  assert.ok(i > 0, "no se encontró fecha() en MiSuscripcion.tsx");
  const cuerpo = pantalla.slice(i, pantalla.indexOf("\n}", i));
  assert.match(cuerpo, /diaEnColombia\(/, "fecha() no pasa el instante al día de Colombia");
  assert.doesNotMatch(cuerpo, /slice\(0,\s*10\)/, "fecha() vuelve a cortar el ISO (da el día UTC)");
  assert.match(pantalla, /fecha\(c\.en\)/, "los cambios de estado no usan fecha()");
});

prueba("El «Canon del mes» del Inicio es el valor AL MES de lo vigente hoy, la suma de «Vigentes hoy» (decisión del dueño, 2026-11-22)", () => {
  const tablero = leer("src", "pages", "DashboardView.tsx");
  const i = tablero.indexOf("const canonDelMes = useMemo(");
  assert.ok(i > 0, "no se encontró el canon del mes de Inicio");
  const cuerpo = tablero.slice(i, tablero.indexOf("}, [", i));
  // Lo vigente al mes, más lo cargado de lo que se cobra por % de las ventas:
  // lo mismo que suma la tabla de Indicadores › Contratos › Vigentes hoy.
  assert.match(cuerpo, /kpis\.vigentes/, "no suma los contratos vigentes hoy");
  assert.match(cuerpo, /enLaUnidad\(x\.negotiatedValue, x\.startDate, x\.endDate, "mes"\)/, "no suma el valor al mes de cada contrato");
  assert.match(cuerpo, /cortesSinCargar\.cobros/, "deja afuera lo que se cobra por % de las ventas");
  assert.doesNotMatch(cuerpo, /calcularCanonDelMes\(/, "vuelve a prorratear por días (eso es la curva de 12 meses)");
  assert.match(cuerpo, /hoyEnColombia\(\)/, "no usa el día de Colombia");
  assert.doesNotMatch(cuerpo, /new Date\(\)/, "usa la fecha del navegador");
  // «Quién paga» (y su %) sale del mismo total y del mismo día.
  const p = tablero.indexOf("const plata = useMemo(");
  const plata = tablero.slice(p, tablero.indexOf("}, [", p));
  assert.match(plata, /const hoyIso = hoyEnColombia\(\);/, "«Quién paga» mira otro día que el Inicio");
  assert.match(plata, /for \(const x of kpis\.vigentes\) canon \+= en\(x\);/, "«Quién paga» suma otra cosa");
  // El Mapa: el % del cliente principal contra el mismo canon.
  assert.match(tablero, /pct: isAdmin && canonDelMes \? Math\.round\(\(\(tableroB\.principal\.alMes \?\? 0\) \/ canonDelMes\) \* 100\)/);
});

console.log(`\n${hechas} pruebas del canon del mes`);
