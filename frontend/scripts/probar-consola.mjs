/**
 * La consola de RECABRA por tareas (2026-11-24).
 *
 *   node scripts/probar-consola.mjs
 *
 * De COMPORTAMIENTO: se dibujan «Hoy» y «Ajustes» de verdad con
 * `react-dom/server` y se mira lo que sale; y del código, lo que hace que la
 * consola siga sirviendo y no mienta:
 *   1 · «Hoy» pone las secciones en el orden en que se atienden, cuenta lo
 *       pendiente, dice «nada» cuando no hay y resuelve con las tablas de
 *       siempre (no copia formularios);
 *   2 · «Ajustes» dice el valor vigente, el precio en pesos completos y de una
 *       clave sólo si está puesta; no tiene un campo que escriba;
 *   3 · el menú tiene un nombre por cosa y la dirección guarda dónde se está;
 *       las lecturas que barren a todos se piden recién en su pestaña.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, writeFileSync, rmSync } from "node:fs";

const aqui = dirname(fileURLToPath(import.meta.url));
const src = join(aqui, "..", "src");
const salida = join(aqui, ".consola-bundle.mjs");
const entrada = `
  export * as Hoy from ${JSON.stringify(join(src, "components", "plataforma", "consola-hoy.tsx"))};
  export * as Sistema from ${JSON.stringify(join(src, "components", "plataforma", "consola-sistema.tsx"))};
`;
const { outputFiles } = await build({
  stdin: { contents: entrada, resolveDir: src, loader: "ts" },
  bundle: true, format: "esm", write: false, platform: "node", jsx: "automatic",
  loader: { ".css": "empty" },
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "axios", "firebase", "firebase/*"],
  define: { "import.meta.env": "{}" },
});
writeFileSync(salida, outputFiles[0].text);
let fallas = 0;
const probar = (nombre, f) => {
  try { f(); console.log(`  ok   ${nombre}`); }
  catch (e) { fallas++; console.log(`  FALLA ${nombre}\n         ${e.message}`); }
};
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const leer = (p) => sinComentarios(readFileSync(join(src, p), "utf8"));

try {
  const M = await import(pathToFileURL(salida).href);
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");

  const cliente = (slug, extra = {}) => ({
    slug, nombre: `Mercado ${slug}`, activo: true, base_principal: false, en_base_principal: false,
    estado: "activo", motivo: null, cambiado_en: null, cambiado_por: null,
    alta: "2026-10-01", ultimo_ingreso: "2026-11-20", dias_sin_ingreso: 4, sin_uso: false, archivar_desde: null, ...extra,
  });
  const salud = (extra = {}) => ({
    clientes_degradados: [], correos_pendientes: 0,
    motores: { abiertos: 1, tope_motores: 300, conexiones: 1, tope_conexiones: 30 },
    altas_en_espera: [], clientes_con_correos_pendientes: [],
    base: { mb: 12.5, cuota_mb: 1024, uso: 0.012, alerta: false },
    ultimo_mantenimiento: { origen: "cron", terminado: "2026-11-24T12:00:00+00:00", segundos: 1.5, clientes: 3, con_falla: 0,
      correos_enviados: 0, correos_fallidos: 0, correos_pendientes: 0 },
    ...extra,
  });
  const factura = { id: 9, numero: "CC-9", cufe: null, periodo: "2026-10", emitida_el: "2026-10-01", vence_el: "2026-11-01",
    subtotal_cop: 1800000, iva_cop: 0, total_cop: 1800000, retenciones_estimadas_cop: 0, neto_esperado_cop: 1800000,
    estado: "emitida", en_disputa: false, motivo_disputa: null, motivo_anulacion: null, pagada_el: null, abonado_cop: 0,
    saldo_cop: 1800000, vencida: true, dias_atraso: 23, pagos: [] };
  const pendientes = (extra = {}) => ({
    hoy: "2026-11-24", cobranza_automatica: false, precio: { valor_cop: 1800000, unidad: "supermercado_mes" }, dias_por_vencer: 5,
    solicitudes: [{ id: 1, cliente_slug: "colina", cliente_nombre: "Mercado colina", email: "rosa@colina.example", estado: "pendiente",
      creada_en: "2026-11-24T10:00:00+00:00", atendida_en: null, atendida_por: null }],
    planes: [{ slug: "colina", nombre: "Mercado colina", activo: true, plan: "gratis", sin_fila: false, cambiado_en: null,
      cambiado_por: null, solicitud_pendiente: true, tiene_suscripcion: false, base_principal: false }],
    cobros: [{ slug: "almendros", nombre: "Mercado almendros", activo: true, base_principal: false, estado: "activo", cambiado_por: null,
      exento: false, suscripcion: { id: 1, modo: "manual", valor_cop: 1800000, unidad: "supermercado_mes", cantidad: 1, periodicidad_meses: 1,
        plazo_pago_dias: 10, dia_solo_lectura: 30, prorroga_hasta: null, contrato_ref: null, razon_social: null, nit: null,
        correo_facturacion: null, municipio: null, retefuente_pct: 0, reteica_pct: 0, reteiva_pct: 0, actualizado_por: "x", actualizado_en: "x" },
      estado_correspondiente: "gracia", dias_atraso: 23, saldo_pendiente_cop: 1800000, proxima_factura: factura, ultimo_pago: null, facturas: [factura] }],
    ...extra,
  });
  const hoy = (p) => renderToStaticMarkup(h(M.Hoy.Hoy, {
    pendientes: pendientes(), pendientesError: null, salud: salud(), saludError: null,
    clientes: [cliente("colina"), cliente("almendros"), cliente("rioclaro", { sin_uso: true, dias_sin_ingreso: 40, ultimo_ingreso: "2026-10-15" })],
    supresiones: [{ id: 3, cliente_slug: "esquina", usuario_id: 1, email: "nora@esquina.example", motivo: "Cerramos.", estado: "pendiente",
      creado_en: "2026-11-23T10:00:00+00:00", atendido_en: null, atendido_por: null, nota: null }],
    supresionesError: null, setSupresiones() {}, onRecargar() {}, onEstadoMovido() {}, onFicha() {}, irA() {},
    ...p,
  }));

  console.log("\n[1] «Hoy»");
  probar("las seis secciones, en el orden en que se atienden", () => {
    const html = hoy({});
    const orden = [...html.matchAll(/data-hoy="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(orden, ["h-fallas", "h-activar", "h-pagos", "h-datos", "h-altas", "h-sin-uso"]);
  });
  probar("cada cosa con su botón de siempre: Activar plan, Cuentas de cobro, Atender", () => {
    const html = hoy({});
    assert.ok(html.includes('data-solicitud="colina"') && html.includes("Activar plan") && html.includes("Cerrar sin activar"));
    assert.ok(html.includes("Cuentas de cobro (1)") && html.includes("23 días"));
    assert.ok(html.includes("Atender") && html.includes("nora@esquina.example"));
    assert.ok(html.includes('data-sin-uso="rioclaro"') && html.includes("40 días"));
    assert.ok(!html.includes("Correr cobranza"), "la escalera de todos no va en un pedazo de la cartera");
  });
  probar("cuenta lo pendiente, y lo que falla lo dice con el nombre del cliente", () => {
    const s = salud({ clientes_degradados: ["almendros"], clientes_con_correos_pendientes: ["colina"] });
    assert.equal(M.Hoy.cuantasPendientes(pendientes(), s, [{ estado: "pendiente" }]), 5);
    const html = hoy({ salud: s });
    assert.ok(html.includes("Pendiente</b> 5 cosas"));
    assert.ok(html.includes('data-abrir-ficha="almendros"') && html.includes("no responde"));
    assert.ok(html.includes("tiene correos que no salieron"));
  });
  probar("sin nada pendiente lo dice, y no dibuja tablas vacías", () => {
    const html = hoy({ pendientes: pendientes({ solicitudes: [], planes: [], cobros: [] }), supresiones: [], clientes: [cliente("a")] });
    assert.ok(html.includes("Pendiente</b> nada"));
    assert.ok(html.includes("Nadie está esperando la activación.") && html.includes("Nadie debe"));
    assert.ok(html.includes("Nada falla") && html.includes("Nadie quedó en lista de espera."));
    assert.ok(!html.includes("<table"));
  });
  probar("«Hoy» reusa las tablas de la consola: no llama a la API que escribe", () => {
    const s = leer("components/plataforma/consola-hoy.tsx") + leer("components/plataforma/consola-ficha.tsx") + leer("components/plataforma/consola-sistema.tsx");
    assert.ok(!/\b(activarPlan|registrarPago|patchEstadoCliente|atenderSupresion|cambiarPlan|emitirFactura|client\.(post|put|patch|delete))\b/.test(s));
  });

  console.log("\n[2] «Ajustes»");
  const ajustes = {
    donde: "Render › el servicio › Environment",
    ajustes: [
      { grupo: "Plan y precio", variable: "PLAN_PRECIO_COP", valor: "1800000", por_defecto: "sin precio", que: "Precio.", secreto: false },
      { grupo: "Correo y seguridad", variable: "EMAIL_API_KEY", valor: "configurada", por_defecto: null, que: "La clave.", secreto: true },
    ],
  };
  probar("el valor vigente, el precio en pesos completos y la clave sólo «configurada»", () => {
    const html = renderToStaticMarkup(h(M.Sistema.PanelAjustes, { ajustes, error: null }));
    assert.ok(html.includes("$ 1.800.000 al mes") || html.includes("$ 1.800.000 al mes"));
    assert.ok(html.includes('data-ajuste="EMAIL_API_KEY"') && html.includes("configurada"));
    assert.ok(html.includes("Render › el servicio › Environment"));
    assert.ok(!/<(input|select|textarea)\b/.test(html), "Ajustes es sólo lectura");
  });

  console.log("\n[3] el menú y las lecturas");
  const pagina = leer("pages/Plataforma.tsx");
  probar("un nombre por cosa, en el orden del trabajo", () => {
    const titulos = [...pagina.matchAll(/\{ ver: "([a-z]+)", titulo: "([^"]+)"/g)].map((m) => m[2]);
    assert.deepEqual(titulos, ["Hoy", "Clientes", "Cobros y planes", "Datos personales", "Sistema", "Ajustes", "Informe de cartera"]);
    assert.equal(new Set(titulos).size, titulos.length);
  });
  probar("dónde se está viaja en la dirección (Atrás vuelve) y la ficha tiene «Volver»", () => {
    assert.ok(/useSearchParams/.test(pagina) && /setParams\(\{ ver: "clientes", cliente: slug, desde: ver \}\)/.test(pagina));
    assert.ok(/data-volver/.test(leer("components/plataforma/consola-ficha.tsx")));
  });
  probar("cobros, planes, métricas y ajustes se piden recién en su pestaña", () => {
    assert.ok(/useCartera\(op && cobrosPedidos,/.test(pagina) && /usePlanes\(op && cobrosPedidos,/.test(pagina));
    assert.ok(/if \(ver === "cobros"\) setCobrosPedidos\(true\)/.test(pagina));
    assert.ok(/if \(!op \|\| !informePedido\) return;/.test(pagina) && /if \(ver === "informe"\) setInformePedido\(true\)/.test(pagina));
    assert.ok(/if \(!op \|\| ver !== "ajustes" \|\| ajustes\) return;/.test(pagina));
    assert.ok(/if \(!op \|\| !pendientesPedidos\) return;/.test(pagina));
  });
} finally {
  rmSync(salida, { force: true });
}
console.log(fallas ? `\nconsola: ${fallas} falla(s)` : "\nconsola: sin fallas");
process.exit(fallas ? 1 : 0);
