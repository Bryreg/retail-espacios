/**
 * Pruebas de src/utils/convertirPlano.ts — del store a cada editor y de vuelta,
 * sin perder nada.
 *   npm run probar:plano
 *
 * Las dos vueltas al store armaban el mueble desde cero con una lista fija de
 * campos, y lo que no estaba en la lista se borraba la primera vez que alguien
 * movía el mueble: mover una góndola en el plano 2D borraba la vista 3D que se
 * había guardado para mostrársela al proveedor, y el 3D perdía el montaje de la
 * cara A. Cualquier campo nuevo del mueble —la ficha de la que nació, sus
 * puertas o tramos— habría corrido la misma suerte.
 *
 * Lo que fijan estas pruebas:
 *
 *  · Lo que el editor no conoce SOBREVIVE a la vuelta, en el 2D y en el 3D.
 *  · Lo que el editor sabe MANDA, también cuando vale `undefined`.
 *  · Todo lo demás sale IGUAL que antes. Para eso se compara contra `ANTES`,
 *    las cuatro funciones tal como estaban en `main` (3498561) adentro de
 *    `FloorPlan2D.tsx` y `StoreEditor3D.tsx`, con el catálogo pasado por
 *    parámetro: la salida nueva tiene que ser la vieja más las claves que la
 *    vieja tiraba, y ninguna otra diferencia.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const aqui = dirname(fileURLToPath(import.meta.url));
const salida = join(mkdtempSync(join(tmpdir(), "plano-")), "p.mjs");
const { outputFiles } = await build({
  entryPoints: [join(aqui, "..", "src", "utils", "convertirPlano.ts")],
  bundle: true, format: "esm", write: false, platform: "neutral",
});
writeFileSync(salida, outputFiles[0].text);
const P = await import(pathToFileURL(salida).href);

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

// ─── El catálogo de juguete ──────────────────────────────────────────────────
// A la conversión no le importan los valores, sólo de dónde los saca.

const CAT2D = {
  tipos: [
    { type: "gondola_doble", label: "Góndola doble" },
    { type: "gondola_mural", label: "Góndola mural" },
    { type: "punta", label: "Punta de góndola" },
    { type: "checkout", label: "Checkout / Caja" },
    { type: "nevera_refrescos", label: "Nevera de bebidas" },
  ],
  altos: { gondola_doble: 1.8, gondola_mural: 1.9, punta: 1.8, checkout: 0.9, exhibicion: 1.5 },
  colores: { gondola_doble: "#6366f1", gondola_mural: "#818cf8", punta: "#7c3aed" },
};

const CAT3D = {
  defs: [
    { type: "gondola", gondolaType: "double", label: "Góndola doble", color: "#6366f1" },
    { type: "gondola", gondolaType: "wall", label: "Góndola mural", color: "#818cf8" },
    { type: "punta", label: "Punta de góndola", color: "#7c3aed" },
    { type: "nevera_refrescos", label: "Nevera de bebidas", color: "#1e293b" },
  ],
  slotsPorDefecto: ({ type, code }) =>
    type === "gondola" || type === "punta" ? [{ id: `${code}-S01`, x: 0, y: 0, w: 1, h: 1, status: "free" }] : [],
};

// ─── ANTES: las cuatro funciones como estaban en main ────────────────────────
// Copiadas de `FloorPlan2D.tsx` (storeToItems, itemsToStore) y de
// `StoreEditor3D.tsx` (storeToFixtures, fixturesToStore) en 3498561, sin los
// tipos y con el catálogo por parámetro. Son la referencia de «lo demás sale
// igual»: no se tocan salvo que se quiera cambiar ese comportamiento a
// propósito.

const isRotated90 = (rotY) => {
  const r = ((rotY % Math.PI) + Math.PI) % Math.PI;
  return Math.abs(r - Math.PI / 2) < 0.15;
};

const ANTES = {
  storeToItems(fixtures, cat) {
    return fixtures.map((f) => {
      let type2D;
      if (f.type === "gondola") type2D = f.gondolaType === "wall" ? "gondola_mural" : "gondola_doble";
      else type2D = f.type;
      const catDef = cat.tipos.find((c) => c.type === type2D);
      const rot90 = isRotated90(f.rotY ?? 0);
      const w2d = rot90 ? f.d : f.w;
      const h2d = rot90 ? f.w : f.d;
      return {
        id: f.id, type: type2D, code: f.code, label: catDef?.label ?? f.label,
        x: f.cx - w2d / 2, y: f.cz - h2d / 2, w: w2d, h: h2d, rotY: f.rotY ?? 0,
        status: f.status, supplierName: f.supplierName, brandCategory: f.brandCategory,
        negotiatedValue: f.negotiatedValue ?? 0, startDate: f.startDate, endDate: f.endDate,
        observation: f.observation, sede: f.sede, nomenclatura: f.nomenclatura,
        nombreAnterior: f.nombreAnterior, faceB: f.faceB, rentable: f.rentable,
      };
    });
  },
  itemsToStore(items, existingStore, cat) {
    const existingMap = new Map(existingStore.map((f) => [f.id, f]));
    return items.map((item) => {
      let type, gondolaType;
      if (item.type === "gondola_doble") { type = "gondola"; gondolaType = "double"; }
      else if (item.type === "gondola_mural") { type = "gondola"; gondolaType = "wall"; }
      else type = item.type;
      const existing = existingMap.get(item.id);
      const rotY = item.rotY ?? existing?.rotY ?? 0;
      const rot90 = isRotated90(rotY);
      const storeW = rot90 ? item.h : item.w;
      const storeD = rot90 ? item.w : item.h;
      return {
        h: existing?.h ?? cat.altos[item.type] ?? 1.8,
        color: existing?.color ?? cat.colores[item.type] ?? "#6366f1",
        slots: existing?.slots, rotY, id: item.id, code: item.code, type, gondolaType,
        label: item.label, cx: item.x + item.w / 2, cz: item.y + item.h / 2, w: storeW, d: storeD,
        status: item.status, sede: item.sede, supplierName: item.supplierName,
        brandCategory: item.brandCategory, negotiatedValue: item.negotiatedValue,
        startDate: item.startDate, endDate: item.endDate, observation: item.observation,
        nomenclatura: item.nomenclatura, nombreAnterior: item.nombreAnterior,
        faceB: item.faceB, rentable: item.rentable,
      };
    });
  },
  storeToFixtures(unifiedList, cat) {
    return unifiedList.filter((f) => f.type !== "exhibicion").map((f) => {
      const type = f.type;
      const def = cat.defs.find((d) => d.type === type && (!f.gondolaType || d.gondolaType === f.gondolaType));
      return {
        id: f.id, code: f.code, type, gondolaType: f.gondolaType,
        slots: f.slots ?? cat.slotsPorDefecto({ type, w: f.w, h: f.h, code: f.code }),
        x: f.cx, z: f.cz, rotY: f.rotY, w: f.w, d: f.d, h: f.h,
        label: f.label || def?.label || type, color: f.color || def?.color || "#6366f1",
        supplierName: f.supplierName, brandCategory: f.brandCategory, status: f.status,
        negotiatedValue: f.negotiatedValue, startDate: f.startDate, endDate: f.endDate,
        observation: f.observation, rentable: f.rentable,
      };
    });
  },
  fixturesToStore(fixtures, sede, existingStore) {
    const exhibicion = existingStore.filter((f) => f.type === "exhibicion");
    const existingMap = new Map(existingStore.map((f) => [f.id, f]));
    const updated = fixtures.map((f) => {
      const existing = existingMap.get(f.id);
      return {
        id: f.id, code: f.code, type: f.type, gondolaType: f.gondolaType, label: f.label,
        cx: f.x, cz: f.z, rotY: f.rotY, w: f.w, d: f.d, h: f.h, color: f.color, status: f.status,
        sede, supplierName: f.supplierName, brandCategory: f.brandCategory,
        negotiatedValue: f.negotiatedValue, startDate: f.startDate, endDate: f.endDate,
        observation: f.observation, slots: f.slots, rentable: f.rentable,
        nomenclatura: existing?.nomenclatura, nombreAnterior: existing?.nombreAnterior,
        faceB: existing?.faceB, vista3D: existing?.vista3D,
      };
    });
    return [...exhibicion, ...updated];
  },
};

// ─── Un plano con de todo ────────────────────────────────────────────────────

const libre = { status: "free", supplierName: "", brandCategory: "", negotiatedValue: 0, startDate: "", endDate: "", observation: "" };
const VISTA = { A: { pos: [1, 1.6, 4], target: [1, 1, 0] }, B: { pos: [1, 1.6, -4], target: [1, 1, 0] } };
/** Lo que ningún editor modela hoy: tiene que volver tal cual. */
const AJENO = {
  vista3D: VISTA,
  mountedAt: "2026-09-02T15:00:00Z",
  mountedBy: "Yenny",
  claveDelFuturo: { partes: { puertas: 3 }, modelo: "base:nevera-3p" },
};
const AJENAS = Object.keys(AJENO);

const plano = () => [
  { id: "g1", code: "GON-01", type: "gondola", gondolaType: "double", label: "Góndola doble",
    cx: 4, cz: 2, rotY: Math.PI / 2, w: 3.6, d: 0.9, h: 1.8, color: "#6366f1", sede: "NAVE",
    ...libre, status: "occupied", supplierName: "Alpina", negotiatedValue: 900_000,
    slots: [{ id: "GON-01-S01", x: 0, y: 0, w: 0.5, h: 0.25, status: "free" }],
    faceB: { ...libre, mountedAt: "2026-09-03T10:00:00Z" },
    nomenclatura: "G-1", nombreAnterior: "GON-09", ...AJENO },
  // Una góndola vieja: sin `gondolaType`, con rótulo propio.
  { id: "g2", code: "GON-02", type: "gondola", label: "Mi góndola", cx: 8, cz: 2, rotY: 0,
    w: 2.4, d: 0.9, h: 2.0, color: "#123456", sede: "NAVE", ...libre, ...AJENO },
  { id: "g3", code: "GON-03", type: "gondola", gondolaType: "wall", label: "Góndola mural",
    cx: 1, cz: 9, rotY: Math.PI, w: 2, d: 0.4, h: 1.9, color: "#818cf8", sede: "NAVE", ...libre },
  { id: "p1", code: "PUN-01", type: "punta", label: "", cx: 6, cz: 5, rotY: 3 * Math.PI / 2,
    w: 0.9, d: 0.4, h: 1.8, color: "", sede: "NAVE", ...libre, rentable: false, mountedAt: "2026-09-04T00:00:00Z" },
  // El mercaderista: el servidor no le manda la plata.
  { id: "n1", code: "BEB-01", type: "nevera_refrescos", label: "Nevera de bebidas", cx: 12, cz: 1,
    rotY: 0, w: 1.2, d: 0.75, h: 1.8, color: "#1e293b", sede: "NAVE",
    status: "free", supplierName: "", brandCategory: "", startDate: "", endDate: "", observation: "",
    ...AJENO },
  { id: "c1", code: "CAJ-01", type: "checkout", label: "Checkout / Caja", cx: 2, cz: 14, rotY: 0,
    w: 1.8, d: 0.7, h: 0.9, color: "#8b5cf6", sede: "NAVE", ...libre, rentable: false },
  // Legado del 2D: el 3D no la dibuja y no la puede perder.
  { id: "x1", code: "EXH-01", type: "exhibicion", label: "Exhibición", cx: 15, cz: 15, rotY: 0,
    w: 1, d: 1, h: 1.5, color: "#ec4899", sede: "NAVE", ...libre, ...AJENO },
];

const copia = (x) => structuredClone(x);
const sinIndefinidos = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** La vuelta nueva tiene que ser la vieja MÁS lo que la vieja tiraba del guardado. */
const esLaViejaMasLoAjeno = (nueva, vieja, guardado, donde) => {
  const tiradas = guardado
    ? Object.fromEntries(Object.entries(guardado).filter(([k, v]) => !(k in vieja) && v !== undefined))
    : {};
  assert.deepEqual(sinIndefinidos(nueva), { ...tiradas, ...sinIndefinidos(vieja) }, donde);
};

/**
 * Lo que hace la gente en el 2D: mover, girar, un mueble nuevo, volver a
 * habilitar uno y deshabilitar otro, y —para que ningún campo que el 2D
 * escribe pueda perderse sin que se note— cambiar TODOS los demás que sabe.
 *
 * La comparación «lo de antes, más lo que se tiraba» sólo ve un campo que la
 * vuelta dejó de escribir si el editor le puso un valor DISTINTO del guardado:
 * si no, lo guardado asoma por debajo con el mismo valor y la prueba pasa. Así
 * se pudo borrar `rentable` de la vuelta sin que nada fallara, y una punta que
 * la dueña volvía a habilitar regresaba «No comercializable» al guardar.
 */
const editar2D = (items) => {
  const out = copia(items);
  const g1 = out.find((i) => i.id === "g1"); g1.x += 1.5; g1.y -= 0.25;
  Object.assign(g1, {
    code: "GON-11", label: "Góndola del pasillo", status: "reserved", supplierName: "Colanta",
    brandCategory: "Lácteos", negotiatedValue: 1_000_000, startDate: "2026-10-01",
    endDate: "2026-12-31", observation: "cara A editada",
    faceB: { ...g1.faceB, observation: "cara B editada" },
  });
  const n1 = out.find((i) => i.id === "n1"); n1.rotY += Math.PI / 2; [n1.w, n1.h] = [n1.h, n1.w];
  // Deshabilitar y volver a habilitar, como el panel del 2D: `rentable ? undefined : false`.
  n1.rentable = false;
  out.find((i) => i.id === "p1").rentable = undefined;
  out.push({ id: "punta-nueva", type: "punta", code: "PUN-02", label: "Punta de góndola", x: 3, y: 3,
    w: 0.9, h: 0.4, rotY: 0, ...libre, sede: "NAVE" });
  return out;
};

/** Lo mismo en el 3D, con todo lo que el 3D escribe: medidas, rótulo, color,
 *  tipo de góndola, repisas y la bandera, que el panel pone en `true`. */
const editar3D = (fixtures) => {
  const out = copia(fixtures);
  const g2 = out.find((f) => f.id === "g2"); g2.x += 2; g2.z += 0.5;
  const p1 = out.find((f) => f.id === "p1"); p1.rotY = 0; p1.rentable = true;
  Object.assign(out.find((f) => f.id === "n1"), { h: 2.0, w: 1.5, d: 0.8, label: "Nevera de la entrada", color: "#334155" });
  out.find((f) => f.id === "g3").gondolaType = "double";
  const g1 = out.find((f) => f.id === "g1");
  Object.assign(g1, {
    code: "GON-11", status: "reserved", supplierName: "Colanta", brandCategory: "Lácteos",
    negotiatedValue: 1_000_000, startDate: "2026-10-01", endDate: "2026-12-31", observation: "editada",
    slots: g1.slots.map((s) => ({ ...s, status: "occupied", supplierName: "Alpina" })),
  });
  out.find((f) => f.id === "c1").rentable = undefined;
  out.push({ id: "gondola-nueva", code: "GON-04", type: "gondola", gondolaType: "double",
    slots: [], x: 10, z: 10, rotY: 0, w: 0.9, d: 0.9, h: 1.8, label: "Góndola doble",
    color: "#6366f1", ...libre });
  return out;
};

console.log("\nEl plano 2D\n");

prueba("del store al 2D sale IGUAL que antes (incluido el rótulo del catálogo)", () => {
  const g = plano();
  assert.deepEqual(P.storeToItems(g, CAT2D), ANTES.storeToItems(copia(g), CAT2D));
  // El 2D reescribe el rótulo con el de su catálogo: así era y así sigue.
  assert.equal(P.storeToItems(g, CAT2D).find((i) => i.id === "g2").label, "Góndola doble");
});

prueba("MOVER UNA GÓNDOLA EN EL 2D NO BORRA LA VISTA 3D, el montaje ni lo desconocido", () => {
  const g = plano();
  const vuelta = P.itemsToStore(editar2D(P.storeToItems(g, CAT2D)), g, CAT2D);
  for (const id of ["g1", "g2", "n1"]) {
    const f = vuelta.find((x) => x.id === id);
    for (const k of AJENAS) assert.deepEqual(f[k], AJENO[k], `${id} perdió «${k}»`);
  }
  assert.equal(vuelta.find((x) => x.id === "p1").mountedAt, "2026-09-04T00:00:00Z", "la punta perdió su montaje");
  // Y lo movido, se movió.
  const g1 = vuelta.find((x) => x.id === "g1");
  assert.equal(g1.cx, g[0].cx + 1.5, "la góndola no quedó donde se la dejó");
  assert.equal(g1.cz, g[0].cz - 0.25, "la góndola no quedó donde se la dejó");
});

prueba("de vuelta al store: lo de antes, más lo que antes se tiraba, y nada más", () => {
  const g = plano();
  const items = editar2D(P.storeToItems(g, CAT2D));
  const nueva = P.itemsToStore(copia(items), g, CAT2D);
  const vieja = ANTES.itemsToStore(copia(items), copia(g), CAT2D);
  assert.equal(nueva.length, vieja.length);
  nueva.forEach((f, k) => esLaViejaMasLoAjeno(f, vieja[k], g.find((x) => x.id === f.id), f.id));
});

prueba("lo que el 2D sabe MANDA aunque valga undefined: no asoma lo guardado por debajo", () => {
  const g = plano();
  const items = P.storeToItems(g, CAT2D);
  const g1 = items.find((i) => i.id === "g1");
  // De doble a mural: la cara B se va, y el nombre viejo también.
  g1.type = "gondola_mural"; g1.faceB = undefined; g1.nomenclatura = undefined;
  const f = P.itemsToStore(items, g, CAT2D).find((x) => x.id === "g1");
  assert.equal(f.gondolaType, "wall");
  assert.equal(f.faceB, undefined, "volvió la cara B del guardado");
  assert.equal(f.nomenclatura, undefined, "volvió el nombre viejo del guardado");
  assert.deepEqual(f.vista3D, VISTA, "lo que el 2D no conoce igual se queda");
});

prueba("VOLVER A HABILITAR UN MUEBLE EN EL 2D no deja asomar el «No comercializable» guardado", () => {
  // El panel del 2D lo habilita con `rentable: undefined` (ausente es
  // comercializable). Si la vuelta no escribe la bandera, el `false` guardado
  // asoma por debajo y el mueble vuelve a «No comercializable» al guardar.
  const g = plano();
  const items = P.storeToItems(g, CAT2D);
  items.find((i) => i.id === "p1").rentable = undefined;
  items.find((i) => i.id === "n1").rentable = false;
  const vuelta = P.itemsToStore(items, g, CAT2D);
  assert.equal(vuelta.find((x) => x.id === "p1").rentable, undefined, "la punta habilitada volvió a no comercializable");
  assert.equal(vuelta.find((x) => x.id === "n1").rentable, false, "la nevera deshabilitada quedó comercializable");
});

prueba("un mueble nuevo nace con el alto y el color del catálogo, sin nada ajeno", () => {
  const g = plano();
  const nuevo = P.itemsToStore(editar2D(P.storeToItems(g, CAT2D)), g, CAT2D).find((x) => x.id === "punta-nueva");
  assert.equal(nuevo.h, 1.8);
  assert.equal(nuevo.color, "#7c3aed");
  for (const k of AJENAS) assert.equal(nuevo[k], undefined, `el mueble nuevo trae «${k}» de otro`);
});

console.log("\nEl editor 3D\n");

prueba("del store al 3D sale IGUAL que antes", () => {
  const g = plano();
  assert.deepEqual(P.storeToFixtures(g, CAT3D), ANTES.storeToFixtures(copia(g), CAT3D));
});

prueba("MOVER EN EL 3D NO BORRA EL MONTAJE DE LA CARA A ni lo desconocido", () => {
  const g = plano();
  const vuelta = P.fixturesToStore(editar3D(P.storeToFixtures(g, CAT3D)), "NAVE", g);
  for (const id of ["g1", "g2", "n1", "x1"]) {
    const f = vuelta.find((x) => x.id === id);
    for (const k of AJENAS) assert.deepEqual(f[k], AJENO[k], `${id} perdió «${k}»`);
  }
  assert.equal(vuelta.find((x) => x.id === "p1").mountedAt, "2026-09-04T00:00:00Z", "la punta perdió su montaje");
  assert.equal(vuelta.find((x) => x.id === "g2").cx, g[1].cx + 2, "la góndola no quedó donde se la dejó");
});

prueba("de vuelta al store: lo de antes, más lo que antes se tiraba, y nada más", () => {
  const g = plano();
  const placed = editar3D(P.storeToFixtures(g, CAT3D));
  const nueva = P.fixturesToStore(copia(placed), "NAVE", g);
  const vieja = ANTES.fixturesToStore(copia(placed), "NAVE", copia(g));
  assert.equal(nueva.length, vieja.length);
  nueva.forEach((f, k) => esLaViejaMasLoAjeno(f, vieja[k], g.find((x) => x.id === f.id), f.id));
  // La exhibición, que el 3D no dibuja, vuelve primera y entera.
  assert.equal(nueva[0], g.find((x) => x.id === "x1"));
});

prueba("VOLVER A HABILITAR UN MUEBLE EN EL 3D no deja asomar el «No comercializable» guardado", () => {
  // El panel del 3D escribe la bandera tal cual (`u({ rentable: value })`).
  const g = plano();
  const placed = P.storeToFixtures(g, CAT3D);
  placed.find((f) => f.id === "p1").rentable = true;
  placed.find((f) => f.id === "n1").rentable = false;
  const vuelta = P.fixturesToStore(placed, "NAVE", g);
  assert.equal(vuelta.find((x) => x.id === "p1").rentable, true, "la punta habilitada volvió a no comercializable");
  assert.equal(vuelta.find((x) => x.id === "n1").rentable, false, "la nevera deshabilitada quedó comercializable");
});

prueba("un mueble nuevo del 3D no hereda nada de otro", () => {
  const g = plano();
  const nuevo = P.fixturesToStore(editar3D(P.storeToFixtures(g, CAT3D)), "NAVE", g)
    .find((x) => x.id === "gondola-nueva");
  for (const k of [...AJENAS, "faceB", "nomenclatura", "nombreAnterior"]) {
    assert.equal(nuevo[k], undefined, `el mueble nuevo trae «${k}» de otro`);
  }
  assert.equal(nuevo.sede, "NAVE");
});

console.log("\nLa ficha del modelo\n");

const FICHA = { modelo: "base:gondola-central-200-m100", entrepanos: 4, modulo: 1 };

prueba("la ficha la escribe sólo el mueble que NACE: ningún editor la reescribe", () => {
  // Un mueble guardado con su ficha: la vuelta de cada editor la deja como
  // estaba aunque lo que traiga el editor diga otra cosa.
  const g = plano().map((f) => (f.id === "g2" ? { ...f, ...FICHA } : f));
  const placed = P.storeToFixtures(g, CAT3D);
  const g2 = placed.find((f) => f.id === "g2");
  assert.deepEqual([g2.modelo, g2.entrepanos, g2.modulo], [FICHA.modelo, 4, 1], "el 3D no recibe la ficha para dibujarla");
  Object.assign(g2, { modelo: "base:otro", entrepanos: 2, modulo: 1.25, x: g2.x + 1 });
  const v3 = P.fixturesToStore(placed, "NAVE", g).find((f) => f.id === "g2");
  assert.deepEqual([v3.modelo, v3.entrepanos, v3.modulo], [FICHA.modelo, 4, 1], "el 3D reescribió la ficha de un mueble guardado");
  assert.equal(v3.cx, g[1].cx + 1, "lo que el 3D sí sabe no se escribió");
  const items = P.storeToItems(g, CAT2D);
  const i2 = items.find((i) => i.id === "g2");
  assert.deepEqual(i2.nace, { h: 2.0, color: "#123456", ...FICHA }, "el 2D no trae la ficha del mueble (el panel la nombra)");
  i2.nace = { ...i2.nace, modelo: "base:otro", h: 1.5 };
  const v2 = P.itemsToStore(items, g, CAT2D).find((f) => f.id === "g2");
  assert.deepEqual([v2.modelo, v2.h, v2.entrepanos], [FICHA.modelo, 2.0, 4], "el 2D reescribió la ficha de un mueble guardado");
  assert.ok(!("nace" in v2), "`nace` llegó al plano");
  // Los muebles sin ficha no la ganan en ninguna vuelta.
  for (const f of P.itemsToStore(items, g, CAT2D).concat(P.fixturesToStore(placed, "NAVE", g))) {
    if (f.id === "g2") continue;
    for (const k of ["modelo", "entrepanos", "modulo", "partes", "nace"]) assert.ok(!(k in f), `${f.id} ganó \`${k}\``);
  }
});

prueba("un mueble NUEVO nace con la ficha que trae del editor", () => {
  const g = plano();
  // El 3D: el que se colocó desde un modelo trae la ficha en el PlacedFixture.
  const placed = editar3D(P.storeToFixtures(g, CAT3D));
  Object.assign(placed.find((f) => f.id === "gondola-nueva"), FICHA, { partes: { puertas: 2 } });
  const n3 = P.fixturesToStore(placed, "NAVE", g).find((f) => f.id === "gondola-nueva");
  assert.deepEqual([n3.modelo, n3.entrepanos, n3.modulo, n3.partes], [FICHA.modelo, 4, 1, { puertas: 2 }]);
  // El 2D: el que se colocó desde un modelo trae `nace`.
  const items = editar2D(P.storeToItems(g, CAT2D));
  items.find((i) => i.id === "punta-nueva").nace = { h: 2.0, color: "#abcdef", modelo: "base:punta-070-200" };
  const n2 = P.itemsToStore(items, g, CAT2D).find((f) => f.id === "punta-nueva");
  assert.deepEqual([n2.modelo, n2.h, n2.color], ["base:punta-070-200", 2.0, "#abcdef"], "el 2D no estampó la ficha");
  assert.ok(!("nace" in n2), "`nace` llegó al plano");
});

prueba("un null de la ficha (borrada a propósito en el panel) viaja hasta el guardado y al editor no le llega", () => {
  // El panel vació «Entrepaños»: en el store queda `entrepanos: null` hasta
  // el próximo guardado, que se lo dice así al servidor (ausente, el servidor
  // la rellenaría con la guardada y el cambio no se guardaría nunca).
  const g = plano().map((f) => (f.id === "g2" ? { ...f, ...FICHA, entrepanos: null, partes: null } : f));
  // Al editor no le llega: `null` es no tenerla (un null dibujado sería UN
  // entrepaño).
  const g2 = P.storeToFixtures(g, CAT3D).find((f) => f.id === "g2");
  assert.ok(!("entrepanos" in g2) && !("partes" in g2), "al 3D le llegó un null de la ficha");
  assert.deepEqual([g2.modelo, g2.modulo], [FICHA.modelo, 1]);
  assert.deepEqual(P.fichaDe({ modelo: null, entrepanos: null, modulo: null, partes: null }), {});
  // La vuelta de los dos editores lo conserva (es del guardado).
  const v3 = P.fixturesToStore(P.storeToFixtures(g, CAT3D), "NAVE", g).find((f) => f.id === "g2");
  const v2 = P.itemsToStore(P.storeToItems(g, CAT2D), g, CAT2D).find((f) => f.id === "g2");
  for (const [donde, v] of [["3D", v3], ["2D", v2]]) {
    assert.ok("entrepanos" in v && v.entrepanos === null, `la vuelta del ${donde} perdió el null: el borrado no se guardaría`);
    assert.ok("partes" in v && v.partes === null, `la vuelta del ${donde} perdió el null de \`partes\``);
  }
  // Un mueble con el modelo borrado no trae `nace` al 2D.
  const sinModelo = plano().map((f) => (f.id === "g2" ? { ...f, modelo: null } : f));
  assert.ok(!("nace" in P.storeToItems(sinModelo, CAT2D).find((i) => i.id === "g2")));
  // Y las claves de la ficha son las cuatro que el servidor cuida.
  assert.deepEqual([...P.CLAVES_DE_FICHA].sort(), ["entrepanos", "modelo", "modulo", "partes"]);
});

console.log("\nDe un editor al otro\n");

prueba("2D → store → 3D → store → 2D → store: lo desconocido llega entero al final", () => {
  const g = plano();
  const tras2D = P.itemsToStore(editar2D(P.storeToItems(g, CAT2D)), g, CAT2D);
  const tras3D = P.fixturesToStore(editar3D(P.storeToFixtures(tras2D, CAT3D)), "NAVE", tras2D);
  const final = P.itemsToStore(P.storeToItems(tras3D, CAT2D), tras3D, CAT2D);
  for (const id of ["g1", "g2", "n1", "x1"]) {
    const f = final.find((x) => x.id === id);
    for (const k of AJENAS) assert.deepEqual(f[k], AJENO[k], `${id} perdió «${k}» en el camino`);
  }
  const g1 = final.find((x) => x.id === "g1");
  assert.equal(g1.faceB.mountedAt, "2026-09-03T10:00:00Z", "la cara B perdió su montaje");
  assert.equal(g1.nombreAnterior, "GON-09");
});

// ─── El Plano del rediseño (PR 3) ────────────────────────────────────────────
// Los dibujos aprobados: `docs/maquetas/rediseno-2026-10/plano.html` y
// `panel-plano.html` (el panel B). Estas guardas cuidan lo que se decidió:
// nada de lo que hacía el editor 2D se fue —cada sección del panel de antes
// está en una pestaña—, sin emoji, sin «Reservado» a mano, la sede de sólo
// lectura y una sola vez, el panel en los tokens del tema y abriendo en Venta.

console.log("\nEl Plano del rediseño (PR 3)\n");

const { readFileSync } = await import("node:fs");
const raizFe = join(aqui, "..");
const fuenteDe = (rel) => readFileSync(join(raizFe, "src", ...rel.split("/")), "utf8");
const sinComentPR3 = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const fp2d = sinComentPR3(fuenteDe("components/FloorPlan2D/FloorPlan2D.tsx"));
const tramo = (txt, a, b) => {
  const i = txt.indexOf(a);
  assert.ok(i >= 0, `no está \`${a}\``);
  const j = b ? txt.indexOf(b, i + a.length) : -1;
  assert.ok(!b || j > i, `no está \`${b}\` después de \`${a}\``);
  return txt.slice(i, b ? j : undefined);
};
const panelB = tramo(fp2d, "function AssignmentPanel(", "function FilaDelPanel(");
const pestanaDe = (k) => tramo(panelB, `{pestana === "${k}" && (`, k === "documentos" ? "data-codigo-completo" : "{pestana === ");
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

prueba("sin emoji en el plano 2D: ni en el catálogo, ni en el panel, ni en el lienzo", () => {
  const malos = fp2d.split("\n").map((l, n) => [n + 1, l]).filter(([, l]) => EMOJI.test(l));
  assert.deepEqual(malos, [], "quedan emoji en FloorPlan2D.tsx (fuera de los comentarios)");
  assert.doesNotMatch(fp2d, /\bdef\.emoji\b|catDef\??\.emoji/, "el plano vuelve a dibujar el `emoji` del catálogo");
  // Un ícono por tipo, en UN lugar: cada tipo que la biblioteca coloca tiene el suyo.
  const iconos = sinComentPR3(fuenteDe("components/FloorPlan2D/iconos.ts"));
  const tabla = tramo(iconos, "export const ICONO_DEL_TIPO", "};");
  const cat = JSON.parse(fuenteDe("catalogo/muebles.json"));
  for (const tipo of cat.orden.plano2D) assert.match(tabla, new RegExp(`\\b${tipo}: [A-Z]\\w+,`), `«${tipo}» no tiene ícono en el catálogo del 2D`);
  assert.match(iconos, /export const ICONO = \{ size: 16, strokeWidth: 1\.75, "aria-hidden": true \} as const;/, "los íconos no son de 16 con trazo 1,75");
  assert.ok(!EMOJI.test(iconos.replace(/\/\/[^\n]*/g, "")), "iconos.ts tiene emoji");
  assert.match(fp2d, /const IconoTipo = iconoDelTipo\(def\.type\);/, "la biblioteca no dibuja el ícono de cada tipo");
  assert.match(fp2d, /const IconoFamilia = iconoDeFamilia\(cat, defs\[0\]\?\.type\);/, "las familias no llevan su ícono");
  assert.match(panelB, /const IconoDelTipo = iconoDelTipo\(item\.type\);/, "el panel no lleva el ícono del tipo");
});

prueba("sin «Reservado» a mano (decisión 1): el panel ofrece Disponible y Mantenimiento, nada más", () => {
  assert.doesNotMatch(fp2d, /value="reserved"|<option value=/, "el plano ofrece un estado como opción de un select");
  assert.match(fp2d, /const ESTADOS_A_MANO = \["free", "maintenance"\] as const;/);
  assert.match(panelB, /async function cambiarEstado\(nuevo: "free" \| "maintenance"\)/, "el estado a mano acepta otra cosa");
  const estado = tramo(panelB, '<FilaDelPanel k="Estado" titulo="Estado del espacio"', "</FilaDelPanel>");
  assert.match(estado, /\{ESTADOS_A_MANO\.map\(\(s\) => \(/, "el estado no sale de la lista de lo que se marca a mano");
  assert.match(estado, /data-reservado-a-mano/, "uno marcado a mano de antes no dice qué hacer con él");
  // El Editor 3D (desde 2026-10-28, para mirar): no marca ningún estado a mano.
  const ed = sinComentPR3(fuenteDe("components/StoreEditor3D/StoreEditor3D.tsx"));
  assert.ok(!/<option value="maintenance">|<select value=\{fix\.status\}/.test(ed), "el panel del 3D volvió a ofrecer un estado a mano");
  // Y el servidor lo rechaza con la frase que lleva a Vender (`tests/test_panel_del_plano.py`).
  const srv = readFileSync(join(raizFe, "..", "backend", "app", "routers", "spaces.py"), "utf8");
  assert.match(srv, /RESERVA_SOLO_DESDE_VENDER = "Las reservas se hacen desde Contratos, con proveedor y fecha\."/);
  assert.match(srv, /if payload\.status == SpaceStatus\.reserved:\s*raise HTTPException\(status_code=409, detail=RESERVA_SOLO_DESDE_VENDER\)/);
});

prueba("la sede: de sólo lectura en el panel (con su candado), y una sola vez en la pantalla, arriba (decisión 2)", () => {
  assert.equal((panelB.match(/data-sede-del-plano/g) ?? []).length, 1);
  assert.match(panelB, /<span className="mono" data-sede-del-plano[^>]*>\{sede\}<\/span>\s*<Lock /);
  assert.doesNotMatch(panelB, /<select|setSede/, "el panel cambia la sede");
  // Arriba: la pieza de la sede con su menú «⋯». Con el armazón (rediseño UX
  // 2026-10) la sede se ELIGE en un solo lugar de toda la aplicación —la barra
  // de arriba, `SelectorDeSede` en `Dashboard.tsx`— y acá se dice cuál es.
  assert.equal((fp2d.match(/<select className="sede-sel"/g) ?? []).length, 0, "el plano vuelve a elegir la sede por su cuenta");
  assert.match(fp2d, /<span className="sede-nombre" data-sede-del-armazon>\{sede\}<\/span>/, "el plano no dice en qué sede está");
  const todos = ["pages/Dashboard.tsx", "pages/DashboardView.tsx", "components/FloorPlan2D/FloorPlan2D.tsx", "components/StoreEditor3D/StoreEditor3D.tsx"]
    .map((f) => sinComentPR3(fuenteDe(f)));
  assert.equal(todos.map((t) => (t.match(/className="sede-sel"/g) ?? []).length).reduce((a, b) => a + b, 0), 1, "la sede se elige en más de un lugar");
  // Con un contrato a medio cargar pregunta antes (2026-10-28): elegir otra
  // sede la mueve, o la mueve «Cambiar y descartarlo».
  assert.match(todos[0], /function SelectorDeSede\(\)[\s\S]{0,1400}<select className="sede-sel" value=\{sede\} aria-label="Sede"\s+onChange=\{\(e\) => \{ const v = e\.target\.value; if \(borrador && v !== sede\) setPedida\(v\); else setSede\(v\); \}\}>/,
    "el selector de la barra de arriba no mueve la sede del store");
  assert.match(todos[0], /onCambiar=\{\(\) => \{ setSede\(pedida\); setPedida\(null\); \}\}/, "«Cambiar y descartarlo» no mueve la sede");
  const pieza = tramo(fp2d, '<div className="pieza p2-sede" data-sede-pieza>', '<div className="p2-grupo">');
  assert.match(pieza, /<MapPin /);
  for (const que of ["Renombrar sede", "Agregar sede", "Eliminar sede"]) assert.ok(pieza.includes(que), `el menú de la sede no tiene «${que}»`);
  assert.match(pieza, /\{isAdmin && storeSedeList\.length > 1 && \(/, "«Eliminar sede» se ofrece a quien no administra o con una sola sede");
  assert.doesNotMatch(fp2d, /Sede:<\/span>|Vista previa|Editar plano/, "queda la barra de abajo (la sede repetida o «Vista previa»)");
  assert.match(fp2d, /aria-label="Modo del plano" data-modo-del-plano>[\s\S]{0,400}Editar[\s\S]{0,300}Mirar/, "falta «Editar | Mirar»");
});

prueba("el panel abre SIEMPRE en Venta, también al elegir otro mueble", () => {
  assert.match(panelB, /const \[pestana, setPestana\] = useState<PestanaDelPanel>\("venta"\);\s*useEffect\(\(\) => \{ setPestana\("venta"\); \}, \[item\.id\]\);/);
  assert.equal((panelB.match(/setPestana\(/g) ?? []).length, 4, "la pestaña cambia por otro lado que el clic y el cambio de mueble");
  // Documentos dice cuántos archivos hay.
  assert.match(panelB, /<FileText \{\.\.\.ICONO\} \/> Documentos \{rentable && <span className="n">\{docs\.files\.length\}<\/span>\}/);
});

prueba("las tres pestañas tienen cada sección del panel de antes (una por sección)", () => {
  const venta = pestanaDe("venta"), medidas = pestanaDe("medidas"), documentos = pestanaDe("documentos");
  const enca = tramo(panelB, '<div className="p2-ficha-h">', '<div className="p2-seg ancho" role="tablist"');
  const secciones = [
    // [la sección de antes, dónde quedó, lo que la prueba]
    ["Nombre (el código, con su lápiz)", enca, /onBlur=\{guardarNombre\}[\s\S]*title="Cambiar el código"/],
    ["Estado (la pastilla)", enca, /\{enParte \? "Vendido en parte" : <>\{rentable \? rotuloVisto : NON_RENTABLE_LABEL\}<\/>\}/],
    ["Sede (sólo lectura)", enca, /data-sede-del-plano/],
    ["Pasillo", enca, /\{pasillo !== undefined && /],
    ["El modelo de la ficha", enca, /\{nombreDeModelo\(modeloDelMueble\)\}/],
    ["Cara A · Cara B", panelB, /data-caras>[\s\S]*Cara \{f\}/],
    ["Destino del mueble", venta, /<FilaDelPanel k="Se vende" titulo="Destino del mueble"[\s\S]*onUpdate\(\{ rentable: !rentable \}\)/],
    ["Cómo se vende", venta, /<PartesDelMueble id=\{item\.id\}/],
    ["Estado del espacio", venta, /<FilaDelPanel k="Estado" titulo="Estado del espacio"/],
    ["Contratado (sin plata)", venta, /data-contratado>[\s\S]*Sin contrato activo\./],
    ["«Vender» con este espacio", panelB, /onClick=\{\(\) => onVender\(activeFace\)\}/],
    ["Abrir en Distribución («La cara», 2026-10-29)", venta, /onPorcentaje=\{isAdmin && esPc \? \(c\) => abrirEnDistribucion\(item\.id, c\) : undefined\}/],
    ["Dimensiones", medidas, /onUpdate\(\{ w: [\s\S]*onUpdate\(\{ h: /],
    ["Alto, entrepaños y módulo", medidas, /<GeometriaDelMueble id=\{item\.id\}/],
    ["Archivos y cara designada", documentos, /<FilesSection key=\{activeCode\} docs=\{docs\}/],
    ["Observación → Nota del contrato", documentos, /\{conContrato \? "Nota del contrato" : "Nota del espacio"\}/],
  ];
  for (const [que, donde, re] of secciones) assert.match(donde, re, `«${que}» no está donde dice el panel B`);
  // Lo contratado nunca dice plata: en el bloque entero de «Contratado», ni el
  // canon, ni un formateador de plata, ni la unidad, ni la reserva, ni «valor».
  const contratado = tramo(panelB, "data-contratado>", '{pestana === "medidas"');
  assert.doesNotMatch(contratado, /negotiatedValue|formatCOP|enLaUnidad|reservaHasta|valor/i, "«Contratado» vuelve a decir plata");
  assert.doesNotMatch(panelB, /negotiatedValue\.toLocaleString|\/ mes/, "«Contratado» vuelve a decir el canon");
  // El código completo y las acciones, al pie.
  const pie = tramo(panelB, '<div className="p2-pie-ficha">', "</div>\n    </div>\n  );");
  assert.match(pie, /\{activeCode\}/);
  assert.match(pie, /onClick=\{onDuplicate\}[\s\S]*onClick=\{onDelete\}/);
  // «Usar como foto de la cara en el 3D» es el `uso: "cara"` del upload, y la foto se ve en chiquito.
  const archivos = tramo(fp2d, "function FilesSection(", "function juntarSufijos(");
  assert.match(archivos, /uploadSpaceFile\(id, file, marcarComoCara \? "cara" : undefined\)/);
  assert.match(archivos, /Usar como foto de la cara en el 3D/);
  assert.match(archivos, /\? <img src=\{fileUrl\(f\.id\)\} alt="" \/>/);
  // La nota: 500, el contador, y que se guarda en la base (no en el layout, que la descarta).
  const docs = tramo(panelB, "data-nota-del-espacio", "</div>");
  assert.match(docs, /maxLength=\{LARGO_DE_LA_NOTA\}/);
  assert.match(docs, /\{nota\.length\}\/\{LARGO_DE_LA_NOTA\}/);
  assert.match(docs, /Es la misma nota del contrato que se escribe en Contratos\. Sin contrato, es la nota del espacio\. Sólo la ven los administradores\./);
  assert.match(panelB, /\{rentable && isAdmin && \(\s*<div className="p2-nota-c" data-nota-del-espacio>/, "la nota se le muestra al trabajador");
  assert.match(panelB, /const r = await guardarNotaDelEspacio\(id, nota\);/);
  assert.doesNotMatch(panelB, /observation: e\.target\.value|updateFace\(/, "la nota vuelve a escribirse en el layout (que la descarta)");
  assert.match(fp2d, /const LARGO_DE_LA_NOTA = 500;/);
});

prueba("los `--dark-*` no se usan en el plano 2D: el panel sigue el tema (el Editor 3D, oscuro siempre)", () => {
  assert.doesNotMatch(fp2d, /--dark-|\bdark-(?:ink|line|surface|bg)\b/, "FloorPlan2D lee el cajón oscuro");
  assert.doesNotMatch(sinComentPR3(fuenteDe("plano.css")), /--dark-/, "plano.css lee el cajón oscuro");
  // Los dos componentes compartidos con el 3D: en el plano, en el tema.
  assert.match(fp2d, /<PartesDelMueble [^>]*\benElTema\b/);
  assert.match(fp2d, /<GeometriaDelMueble [^>]*\benElTema\b/);
  for (const f of ["components/PartesDelMueble.tsx", "components/GeometriaDelMueble.tsx"]) {
    const c = sinComentPR3(fuenteDe(f));
    const tema = tramo(c, "tema: {", "},\n} as const;");
    assert.doesNotMatch(tema, /dark-/, `${f}: las clases del tema leen el cajón oscuro`);
    assert.match(c, /const cl = enElTema \? CLASES\.tema : CLASES\.oscuro;/, `${f}: no elige las clases por el tema`);
  }
  // El panel ya no es el cajón: `.p2-panel` en la superficie del tema.
  assert.match(fuenteDe("plano.css"), /\.plano2d \.p2-panel \{[^}]*background: var\(--surface\);/);
  assert.match(fuenteDe("index.css"), /@import "\.\/plano\.css";/);
});

prueba("el lienzo: los filtros con su cuenta (con «Vendido en parte» y «Reservados», decisión 3) y el pie con zoom, centrar, códigos y pantalla completa", () => {
  const chips = tramo(fp2d, "const STATUS_FILTER_CHIPS", "];");
  const etiquetas = [...chips.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(etiquetas, ["Todos", "Libres", "Ocupados", "Vendido en parte", "Reservados", "Por vencer", "Vencidos"]);
  assert.match(fp2d, /\{chip\.label\} <span className="mono">\{cuentaDeFiltro\[chip\.value\]\}<\/span>/, "los filtros no dicen cuántos hay");
  assert.match(fp2d, /if \(filter === "partial"\) return !!marcas\?\.parcial;/);
  assert.match(fp2d, /if \(filter === "reserved"\) return !!marcas\?\.reservado \|\| item\.status === "reserved" \|\| item\.faceB\?\.status === "reserved";/);
  const pie = tramo(fp2d, "data-pie-del-lienzo", "</span>\n          </div>");
  for (const t of ["Alejar", "Volver al 100 %", "Acercar", "Centrar en todo", "Mostrar los códigos", "Pantalla completa"]) {
    assert.ok(pie.includes(`aria-label="${t}"`), `el pie del lienzo no tiene «${t}»`);
  }
  // Las herramientas flotan sobre el plano (la mesa de trabajo, etapa 6), con
  // su nombre y su atajo en el globo; Eliminar en rojo.
  const herr = tramo(fp2d, 'role="toolbar" aria-label="Herramientas"', '<div className="p2-abajo">');
  for (const t of ["Seleccionar (Esc)", "Deshacer (Ctrl+Z)", "Rehacer (Ctrl+Y)", "Rotar (R)", "Duplicar (Ctrl+D)"]) assert.ok(herr.includes(`title="${t}"`), `falta «${t}»`);
  // El catálogo: la tira de tipos (tocar o arrastrar) y «Más» con el completo.
  assert.match(fp2d, /<nav className="p2-tira" aria-label="Muebles para colocar en el plano"/);
  assert.match(fp2d, /onDrop=\{\(e\) => \{[\s\S]{0,400}placeItem\(a\.type, pt\.x, pt\.y, undefined, undefined, a\.modelo\)/, "soltar en el plano no coloca");
  assert.match(fp2d, /data-catalogo-completo/);
  assert.match(herr, /className="p2-icobtn peligro" aria-label="Eliminar"/);
  // A la derecha: el guardado (punto y palabra), Revisar, Renumerar y Atajos.
  const der = tramo(fp2d, '<div className="der">', '<div className="p2-cuerpo');
  for (const t of ["<SyncButton />", 'aria-label="Revisar"', 'aria-label="Renumerar"', 'aria-label="Atajos de teclado"']) assert.ok(der.includes(t), `falta ${t}`);
  const sync = tramo(fp2d, "function SyncButton(", "function AtajosPanel(");
  for (const w of ['"Guardado"', '"Guardando…"', '"Sin conexión"']) assert.ok(sync.includes(w), `el guardado no dice ${w}`);
});

prueba("«Vender» desde el Plano: sólo quien administra, sólo lo que se vende, y el pedido lleva el mueble y la cara (nada de plata)", () => {
  // Las tres puertas: el botón, el cambio de pestaña y el armado en Vender.
  assert.match(panelB, /const botonVender = isAdmin && rentable && \(/, "el botón «Vender» se le muestra a quien no administra o a lo que no se vende");
  const dash = sinComentPR3(fuenteDe("pages/Dashboard.tsx"));
  // Con el armazón de módulos (rediseño UX 2026-10) «cambiar de pestaña» es ir a Contratos.
  assert.match(dash, /if \(pedidoVender && isAdmin\) ir\("contratos"\);/, "el pedido cambia de pestaña sin ser admin");
  const dv = sinComentPR3(fuenteDe("pages/DashboardView.tsx"));
  const armado = tramo(dv, "const pedidoVender = useFixtureStore((s) => s.pedidoVender);", "}, [pedidoVender, isAdmin]);");
  // `soloLaCuenta` (2026-11-20): la copia que sólo cuenta los Pendientes fuera
  // de lo comercial no se lo puede quedar; lo arma la de Contratos.
  assert.match(armado, /useEffect\(\(\) => \{\s*if \(soloLaCuenta \|\| !pedidoVender \|\| !isAdmin\) return;\s*useFixtureStore\.getState\(\)\.soltarPedidoVender\(\);/, "Vender arma el pedido sin ser admin, no lo suelta, o lo suelta la copia de la cuenta");
  assert.match(armado, /if \(f\) negociar\(f, pedidoVender\.cara\);/);
  // Un mueble por partes (una punta por entrepaños) entra con la lista de partes
  // abierta: entero chocaría con la parte vendida (409 al validar).
  const negociar = tramo(dv, "const negociar = (", "setModo(\"vender\");");
  assert.match(negociar, /const division = !parte && !semilla \? divisionDe\(f\) : null;/, "«Vender» no mira si el mueble se vende por partes");
  assert.match(negociar, /: division \? \{ id: f\.id, face, porPartes: division\.clase \} : \{ id: f\.id, face \}\]\);/,
    "un mueble por partes entra a Vender como cara entera");
  // El pedido: el id del mueble, la cara y el contador. Nada más (ni código, ni proveedor, ni plata), y no se persiste.
  const store = sinComentPR3(fuenteDe("store/fixtureStore.ts"));
  assert.match(store, /pedidoVender: \{ fixtureId: string; cara: "A" \| "B"; n: number \} \| null;/, "el pedido lleva algo más que {fixtureId, cara, n}");
  assert.match(store, /pedirVender: \(fixtureId: string, cara: "A" \| "B"\) => void;/);
  assert.match(store, /pedirVender: \(fixtureId, cara\) =>\s*set\(\(state\) => \(\{ pedidoVender: \{ fixtureId, cara, n: \(state\.pedidoVender\?\.n \?\? 0\) \+ 1 \} \}\)\),/);
  assert.doesNotMatch(tramo(store, "partialize: (state) => ({", "}),"), /pedidoVender/, "el pedido se persiste");
  assert.match(fp2d, /onVender=\{\(cara\) => pedirVender\(selectedItem\.id, cara\)\}/);
});

prueba("«Vender» desde el Plano abre el contrato CON el espacio: el reinicio por cambio de sede no corre al montar", () => {
  // La pantalla de sede se vuelve a montar al llegar del Plano, y el efecto de
  // `[sede]` corría DESPUÉS del que arma el pedido, en el mismo montaje:
  // `setEnContrato([])` dejaba Vender vacío. Ahora reinicia sólo si la sede
  // cambió de verdad (contra la última que vio).
  const dv = sinComentPR3(fuenteDe("pages/DashboardView.tsx"));
  const reinicio = tramo(dv, "const sedeDelContrato = useRef(sede);", "}, [sede]);");
  assert.match(reinicio, /^const sedeDelContrato = useRef\(sede\);\s*useEffect\(\(\) => \{\s*if \(sedeDelContrato\.current === sede\) return;\s*sedeDelContrato\.current = sede;\s*setSelected\(null\);\s*setCerrado\(null\);\s*setEnContrato\(\[\]\);/, "el reinicio de la sede vuelve a correr al montar");
  // Ningún otro efecto de `[sede]` vacía el contrato ni la selección.
  for (const m of dv.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[sede\]\);/g)) {
    if (m[1].includes("sedeDelContrato.current === sede")) continue;
    assert.doesNotMatch(m[1], /setEnContrato\(\[\]\)|setSelected\(null\)/, "otro efecto de [sede] vacía el contrato al montar");
  }
  // Las únicas formas de vaciarlo: cerrar, guardar, el cambio de sede y el
  // final de una venta del Vender nuevo (etapa 3: todo firmado, `alTerminar`).
  assert.match(tramo(dv, "alTerminar: () => {", "},"), /setEnContrato\(\[\]\)/, "el Vender nuevo ya no vacía el contrato al terminar la venta");
  assert.equal((dv.match(/setEnContrato\(\[\]\)/g) ?? []).length, 4, "apareció otro lugar que vacía el contrato");
});

prueba("el panel B y el lienzo: códigos ocultables, entrepaños en una cuenta, «Mirar» sin subir, la pista del dibujo", () => {
  // «Ocultar los códigos» apaga también los de adentro del mueble.
  assert.match(fp2d, /const codigoALaVista = showLabels \|\| \(filterActive && isFilterMatch\) \|\| !!rotulos\.choque \|\| editingCodeId === item\.id;\s*const showCode = rotulos\.adentro !== null && codigoALaVista;/);
  // La franja cuenta los entrepaños como se venden (con la base) cuando se venden por entrepaños.
  assert.match(panelB, /const entrepanosDeLaFranja = division\?\.clase === "entrepanos" \? division\.n : \(vista\?\.entrepanos \?\? 0\);/);
  assert.match(panelB, /\{vista && <span><b>\{entrepanosDeLaFranja\}<\/b>/);
  // La sede y su candado, juntos.
  assert.match(panelB, /<span className="p2-sede-candado">\s*<span className="mono" data-sede-del-plano[^>]*>\{sede\}<\/span>\s*<Lock /);
  assert.match(fuenteDe("plano.css"), /\.plano2d \.p2-sede-candado \{[^}]*white-space: nowrap;/);
  // En «Mirar», Documentos no sube ni marca la foto de la cara (como no elimina).
  const archivos = tramo(fp2d, "function FilesSection(", "function juntarSufijos(");
  assert.match(archivos, /\{isAdmin && editMode && \(\s*<div className="p2-subir">/, "«Subir archivo» se ofrece en Mirar");
  assert.match(archivos, /onDrop=\{isAdmin && editMode \?/, "soltar un archivo sube en Mirar");
  assert.equal((archivos.match(/isAdmin && editMode/g) ?? []).length, 4);
  // La pista del pie: la del dibujo, y baja de renglón en vez de cortarse.
  assert.ok(fp2d.includes('"Arrastra para mover · rueda para acercar · espacio + arrastre para desplazar"'));
  assert.doesNotMatch(fuenteDe("plano.css"), /\.p2-pista span \{[^}]*text-overflow: ellipsis/, "la pista se vuelve a cortar con «…»");
  // Abrir el panel de un espacio que nunca se vendió no da 404: `si_existe=1`.
  const api = sinComentPR3(fuenteDe("api/spaces.ts"));
  assert.match(api, /\.get<Space \| null>\(`\/spaces\/by-code\/\$\{encodeURIComponent\(code\)\}`, \{ params: \{ si_existe: 1 \} \}\)/);
});

prueba("la ficha del 2D dice «Reservado» (y su color) para una reserva provisional, no «Ocupado»", () => {
  const fuente = fuenteDe("components/FloorPlan2D/FloorPlan2D.tsx");
  // Cuarta tanda (2026-11-24): la reserva se lee con la regla del plano del
  // Inicio (`reservaViva`, `estadoEnElPlano`), la misma que pinta el mueble.
  assert.match(fuente, /const estadoVisto: EstadoPintado = estadoEnElPlano\(face\.status, todaVendida \? \{ dispo: "tomado" \} : dispoPc,\s*tomadaPorReserva\(face\.status, reservaViva\(estadoCrudo, sede, activeCode\)\)\);/);
  assert.match(fuente, /const esReserva = estadoVisto === "reserved";/);
  assert.match(fuente, /const rotuloVisto = esReserva \? STATUS_LABELS\.reserved/);
  // Su color: el azul de «Reservado» (2026-11-24), no el ámbar de lo vendido en parte.
  assert.match(fuente, /\(rentable \? STATUS_BADGE_STYLE\[estadoVisto\] : NON_RENTABLE_BADGE_STYLE\)/);
  assert.match(fuente, /reserved: {4}\{ background: "var\(--reservado-suave\)", color: "var\(--reservado-txt\)", border: "1px solid var\(--reservado-borde\)" \}/);
  assert.match(fuente, /partial: {5}\{ background: "var\(--entra-suave\)", {3}color: "var\(--entra-txt\)", {4}border: "1px solid var\(--entra-borde\)" \}/);
});

console.log(`\n${hechas} pruebas · el plano no pierde lo que no conoce\n`);
