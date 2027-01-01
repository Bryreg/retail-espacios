/**
 * Pruebas de la ronda 20 del rediseño (MAPA §22; decisiones del dueño del 1 ene
 * 2027), sin navegador.
 *   npm run probar:ronda20
 *
 *  · 2 A: sólo el último aviso que se deshace trae «Deshacer».
 *  · 3 A: copiar EJEMPLO dice la ficha física entera, también «por participación».
 *  · 5 A: las dos reglas fijas, como las dice la frase, y su porqué.
 *  · 7 A: «Del ERP» cruza el catálogo con la sede: en la cara, de la sede o nuevo.
 *  · 11 A: la entrada (junto a las cajas), la ruta por los pasillos sin pisar
 *    muebles, con su flecha al frente del lado pedido, y la frase.
 *  · Lo nuevo no trae ámbar, «$» para quien monta ni voseo.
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
  const salida = join(mkdtempSync(join(tmpdir(), "r20-")), "m.mjs");
  const { outputFiles } = await build({
    entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral",
    external: ["react", "react/*", "lucide-react", "axios", "zustand", "react-router-dom"],
    loader: { ".css": "empty" },
  });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}
const A = await cargar("components/FloorPlan2D/avisosDelDiseno.ts");
const C = await cargar("components/FloorPlan2D/copiarEjemplo.ts");
const R = await cargar("components/Planogramas/reparto.ts");
const K = await cargar("components/Planogramas/catalogoDelErp.ts");
const E = await cargar("utils/rutaDesdeLaEntrada.ts");

const prueba = (n, fn) => {
  try { fn(); console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};

// ── 2 A ──
prueba("2 A: sólo el último que se deshace trae «Deshacer»", () => {
  const avisos = [{ id: 1, texto: "Duplicaste PUN-01.", deshacer: true }, { id: 2, texto: "Rotaste GON-02.", deshacer: true },
    { id: 3, texto: "No se puede mover más hacia ahí." }];
  assert.equal(A.ultimoQueSeDeshace(avisos), 2);
  assert.equal(A.ultimoQueSeDeshace(avisos.slice(0, 1)), 1);
  assert.equal(A.ultimoQueSeDeshace([{ id: 9, texto: "Guardaste el plano." }]), null);
  const d = leer("src", "components", "FloorPlan2D", "DisenarElPlano.tsx");
  assert.match(d, /a\.id === conBoton &&/);
  assert.match(d, /Se deshace con «Deshacer», arriba, o con Ctrl Z\./);
});

// ── 3 A ──
const mueble = (x) => ({ id: "f", code: "GON-01", type: "gondola", gondolaType: "double", label: "", cx: 3, cz: 3, rotY: 0, w: 4.4, d: 0.9, h: 1.5,
  color: "#123456", status: "free", sede: "NORTE", supplierName: "", brandCategory: "", negotiatedValue: 0, startDate: "", endDate: "", observation: "", ...x });
prueba("3 A: la ficha física entera, por participación como en EJEMPLO", () => {
  const f = mueble({ entrepanos: 5, partes: { division: "participacion" } });
  assert.deepEqual(C.loQueLlegoDeEjemplo(f), { alto: "150 cm", entrepanos: 5, como: "Por participación (%)" });
  assert.equal(C.comoSeVendeElMueble(mueble({})), "Entera");
  assert.equal(C.loQueLlegoDeEjemplo(mueble({ h: 1.605 })).alto, "160,5 cm");
  // La copia le pasa a cada mueble su ficha (alto, color, entrepaños, módulo y partes) y nada comercial.
  const fp = leer("src", "components", "FloorPlan2D", "FloorPlan2D.tsx");
  assert.match(fp, /nace: \{ h: de\[n\]\.h, color: de\[n\]\.color, \.\.\.fichaDe\(de\[n\]\) \}/);
  assert.match(fp, /const limpio = \{ status: "free" as const, supplierName: "", brandCategory: "", negotiatedValue: 0, startDate: "", endDate: "", observation: "" \}/);
  assert.match(fp, /con sus medidas y cómo se vende cada uno, sin sus contratos/);
});

// ── 5 A ──
prueba("5 A: la frase de las dos reglas fijas y su porqué", () => {
  assert.equal(R.REGLAS_FIJAS, "Nadie baja de 1 frente (el 5 % de la cara). Un producto con menos de 13 semanas de ventas se queda con lo que tiene hoy.");
  assert.equal(R.PB_POR_FRENTE, 500);
  const p = { destino_id: 1, nombre: "Té frío 500 ml (ejemplo)", con_erp: true, hoy_pb: 2000, sugerido_pb: 2000, ventas_pb: 4000, regla: "nuevo" };
  assert.equal(R.porqueDe(p), "Tiene menos de 13 semanas de ventas: se queda con lo que tiene hoy.");
  assert.equal(R.porqueDe({ ...p, regla: "minimo", sugerido_pb: 500, ventas_pb: 10 }), "Vende el 0,1 % de lo de la cara: queda con 1 frente, el mínimo.");
  assert.match(R.SE_MIDE_ASI, /Las «Sugerencias de reparto» del Panel de planogramas miden igual\./);
  const py = readFileSync(join(raiz, "..", "backend", "app", "services", "ofrecer.py"), "utf8");
  assert.match(py, /PB_UN_FRENTE = 500/);
});

// ── 7 A ──
prueba("7 A: «Del ERP» cruza el catálogo con la sede", () => {
  const cat = [{ id_externo: "100231", nombre: "Agua sin gas 600 ml (ejemplo)" }, { id_externo: "100245", nombre: "Agua con gas 600 ml (ejemplo)" },
    { id_externo: "100310", nombre: "Agua saborizada 500 ml (ejemplo)" }];
  const bib = [{ id: 7, nombre: "Agua sin gas 600 ml (ejemplo)", codigo_externo: "100231" }, { id: 8, nombre: "Agua con gas 600 ml (ejemplo)", codigo_externo: " 100245 " }];
  const f = K.filasDelCatalogo(cat, bib, new Set([7]));
  assert.deepEqual(f.map((x) => [x.producto.id_externo, x.deLaSede?.id ?? null, x.enLaCara]), [["100231", 7, true], ["100245", 8, false], ["100310", null, false]]);
  const d = leer("src", "components", "Planogramas", "dialogos.tsx");
  assert.match(d, /Buscar en el catálogo de tu ERP/);
  assert.match(d, /Nuevo en esta sede/);
  assert.match(d, /Salen los productos que tu ERP le mandó a RECABRA, también los que todavía no se venden en \$\{sede\}\. ¿No está\? Escríbelo a mano\./);
});

// ── 11 A ──
const caja = (code, cx, cz, w, d, type = "gondola", extra = {}) => mueble({ id: `f-${code}`, code, type, cx, cz, w, d, h: 1.8, ...extra });
const tienda = [
  caja("GON-09", 8, 2, 8, 1.6, "gondola", { gondolaType: "double" }),
  caja("GON-01", 3, 7, 1.2, 5), caja("GON-02", 7, 7, 1.2, 5), caja("GON-03", 11, 7, 1.2, 5),
  caja("CAJ-01", 4, 12, 1.5, 0.8, "checkout"), caja("CAJ-02", 7, 12, 1.5, 0.8, "checkout"),
];
const dentro = ([x, z], f, aire = 0) => {
  const w = f.w, d = f.d;
  return x > f.cx - w / 2 - aire && x < f.cx + w / 2 + aire && z > f.cz - d / 2 - aire && z < f.cz + d / 2 + aire;
};
prueba("11 A: la entrada se toma junto a las cajas; sin cajas, abajo a la izquierda", () => {
  const [x, z] = E.entradaDelPlano(tienda);
  assert.ok(z > 12.4 && Math.abs(x - 5.5) < 0.01, `entrada en ${x},${z}`);
  const sin = tienda.filter((f) => f.type !== "checkout");
  const [x2, z2] = E.entradaDelPlano(sin);
  assert.ok(Math.abs(z2 - 10.5) < 0.01 && x2 < 3, `sin cajas, ${x2},${z2}`);
  assert.equal(E.caraDeLaTarea("GON-09·A"), "A");
  assert.equal(E.caraDeLaTarea("GON-09 · cara B"), "B");
  assert.equal(E.caraDeLaTarea("GON-09-B"), "B");
  assert.equal(E.caraDeLaTarea("PUN-01"), null);
});
prueba("11 A: la ruta va por los pasillos, sin pisar muebles, hasta el lado pedido", () => {
  for (const cara of ["A", "B"]) {
    const r = E.rutaDesdeLaEntrada(tienda, "GON-09", cara);
    assert.ok(r, "hay ruta");
    assert.deepEqual(r.puntos[0], r.entrada);
    // Ningún tramo cruza un mueble (se revisa cada 10 cm).
    for (let i = 1; i < r.puntos.length; i++) {
      const [a, b] = [r.puntos[i - 1], r.puntos[i]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
      for (let k = 0; k <= n; k++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        for (const f of tienda) assert.ok(!dentro(p, f), `el tramo ${i} pisa ${f.code} en ${p}`);
      }
    }
    const fin = r.puntos[r.puntos.length - 1];
    // La A de una doble a lo ancho es la de −z; la B, la de +z.
    assert.ok(cara === "A" ? fin[1] < 2 - 0.8 : fin[1] > 2 + 0.8, `llega del lado ${cara}: ${fin}`);
    assert.match(r.frase, new RegExp(`^Entra y sigue derecho (unos \\d+|1) m.*: GON-09, lado ${cara}, queda (a tu (derecha|izquierda)|al frente)\\.$`));
    assert.ok(!/\$|vos |tenés|podés/.test(r.frase));
  }
  assert.equal(E.rutaDesdeLaEntrada(tienda, "NO-EXISTE"), null);
});

// ── Lo nuevo ──
prueba("lo nuevo no trae ámbar, «$» para quien monta ni voseo", () => {
  const css = [leer("src", "components", "Planogramas", "planogramas.css"), leer("src", "components", "QuienMonta", "quien-monta.css"),
    leer("src", "components", "Estructura", "estructura.css")].join("\n").split("\n")
    .filter((l) => /pg-iso|qm-foto-tomada|qm-pila|qm-barra|qm-sede/.test(l)).join("\n");
  assert.ok(css.length > 200, "están las reglas nuevas");
  assert.ok(!/amber|ambar|ámbar|gold|ocre|#f59e0b|#fbbf24|#d97706/i.test(css));
  const app = leer("src", "components", "QuienMonta", "AppDeQuienMonta.tsx");
  assert.ok(!/"\$ |\$ \d|pesos\(|plata\(|negotiatedValue|canon/.test(app), "quien monta no ve plata");
  assert.match(app, /¿Quedó como el dibujo\?/);
  assert.match(app, /Queda como «Lo monté», con tu foto\. Sin señal, se guarda en el teléfono y se manda sola\./);
  const todo = [app, leer("src", "components", "FloorPlan2D", "DisenarElPlano.tsx"), leer("src", "utils", "rutaDesdeLaEntrada.ts")].join("\n");
  assert.ok(!/\b(tenés|podés|querés|sabés|elegí|tocá|mirá)\b/.test(todo), "sin voseo");
  const d = leer("src", "components", "FloorPlan2D", "DisenarElPlano.tsx");
  assert.match(d, /No se deshace\. Si fue un error, vuelve a ponerla en el plano y a venderla desde Vender\./);
  assert.match(d, /«Tu contrato terminó», solo su espacio, sin precios\./);
});
