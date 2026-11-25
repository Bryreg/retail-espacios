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
 *       las lecturas que barren a todos se piden recién en su pestaña;
 *   4 · la asesoría (2026-11-25): «Hoy» dice a quién llamar con la cola de
 *       siempre y sin el amarillo; la pestaña «Asesoría» tiene la cola (con su
 *       amarillo) y la sesión e informe de cada cliente; la ficha muestra
 *       «Para asesorarlo» sin abrir la base del cliente, y lo que la abre va
 *       detrás de un botón y por el endpoint que deja «detalle».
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
  export * as Asesoria from ${JSON.stringify(join(src, "components", "plataforma", "consola-asesoria.tsx"))};
  export * as Datos from ${JSON.stringify(join(src, "components", "plataforma", "cartera-datos.ts"))};
  export * as SesionDatos from ${JSON.stringify(join(src, "components", "plataforma", "sesion-datos.ts"))};
  export * as Graficos from ${JSON.stringify(join(src, "components", "plataforma", "graficos.tsx"))};
  export * as Piezas from ${JSON.stringify(join(src, "components", "plataforma", "sesion-piezas.tsx"))};
  export * as Operacion from ${JSON.stringify(join(src, "components", "plataforma", "sesion-operacion.tsx"))};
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
  probar("las siete secciones, en el orden en que se atienden (lo que falla y lo que es dinero, antes de llamar)", () => {
    const html = hoy({});
    const orden = [...html.matchAll(/data-hoy="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(orden, ["h-fallas", "h-activar", "h-pagos", "h-llamar", "h-datos", "h-altas", "h-sin-uso"]);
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
  probar("sin las cifras leídas, «A quién llamar» no las pide solo: ofrece el botón y dice qué deja", () => {
    const html = hoy({});
    assert.ok(html.includes("data-armar-llamadas") && html.includes("Armar la lista de llamadas"));
    assert.ok(html.includes("registro de RECABRA de cada uno"), "dice que la línea queda en el registro de RECABRA");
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
    assert.deepEqual(titulos, ["Hoy", "Clientes", "Asesoría", "Cobros y planes", "Datos personales", "Sistema", "Ajustes", "Informe de cartera"]);
    assert.equal(new Set(titulos).size, titulos.length);
  });
  probar("dónde se está viaja en la dirección (Atrás vuelve) y la ficha tiene «Volver»", () => {
    assert.ok(/useSearchParams/.test(pagina) && /setParams\(\{ ver: "clientes", cliente: slug, desde: ver \}\)/.test(pagina));
    assert.ok(/data-volver/.test(leer("components/plataforma/consola-ficha.tsx")));
  });
  probar("cobros, planes, métricas y ajustes se piden recién en su pestaña", () => {
    assert.ok(/useCartera\(op && cobrosPedidos,/.test(pagina) && /usePlanes\(op && cobrosPedidos,/.test(pagina));
    assert.ok(/if \(ver === "cobros"\) setCobrosPedidos\(true\)/.test(pagina));
    // Las cifras (métricas y adopción): en Asesoría o el Informe, o con un botón.
    assert.ok(/if \(!op \|\| !cifrasPedidas\) return;/.test(pagina));
    assert.ok(/if \(ver === "informe" \|\| ver === "asesoria"\) setCifrasPedidas\(true\)/.test(pagina));
    assert.ok(!/ver === "hoy"[^\n]*setCifrasPedidas/.test(pagina), "«Hoy» no lee las cifras de todos al entrar");
    // La tendencia, sólo en el Informe.
    assert.ok(/if \(!op \|\| version === 0 \|\| !informePedido\) return;/.test(pagina) && /if \(ver === "informe"\) setInformePedido\(true\)/.test(pagina));
    assert.ok(/if \(!op \|\| ver !== "ajustes" \|\| ajustes\) return;/.test(pagina));
    assert.ok(/if \(!op \|\| !pendientesPedidos\) return;/.test(pagina));
  });

  console.log("\n[4] la asesoría");
  const met = (slug, m, extra = {}) => ({ slug, nombre: `Mercado ${slug}`, estado_cuenta: "activo", error: null, metricas: m ? {
    sedes_con_plano: 1, espacios_comercializables: 20, ocupacion_pct: 50, ingreso_contratado_mes: 4000000,
    canon_promedio_mensual: 400000, usuarios_con_cuenta: 2, ultimo_acceso: "2026-11-20T10:00:00Z", top_proveedores: [],
    spread_pct: null, tarifa_configurada: true, contratos_sin_tarifa: 0, ...m } : null, ...extra });
  const metricas = {
    periodo: { anio_mes: "2026-11", desde: "2026-11-01", hasta: "2026-11-30" }, generado_en: "2026-11-25T10:00:00Z", de_cache: false,
    consolidado: { clientes_total: 3, clientes_con_error: 0, sedes_con_plano: 3, espacios_comercializables: 60, ocupacion_pct: 50,
      ingreso_contratado_mes: 12000000, canon_promedio_mensual: 400000, top_proveedores: [], spread_pct: null, clientes_con_tarifa: 3 },
    clientes: [met("almendros", { spread_pct: -20 }), met("trebol", {}), met("acacias", {})],
  };
  const adopcion = { periodo: "2026-11", generado_en: "2026-11-25T10:00:00Z", cohortes: [], clientes: [
    { slug: "trebol", clasificacion: "fantasma", cohorte: "2026-05", dias_sin_acceso: 45, con_contratos_activos: true, cuentas_activas: 1 },
  ] };
  const cola = M.Datos.armarCola(metricas, adopcion, "riesgo");
  probar("«Hoy» lista las llamadas urgentes de la MISMA cola, con su motivo, sin amarillo", () => {
    const html = hoy({ cola, cifrasPedidas: true });
    const llamadas = [...html.matchAll(/data-llamar="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(llamadas, M.Datos.urgentes(cola).map((f) => f.slug));
    assert.deepEqual(llamadas, ["trebol", "almendros"]);
    assert.ok(html.includes("fantasma") && html.includes("cobra por debajo"));
    assert.ok(!html.includes("btn-principal"), "el amarillo es de la cola de Asesoría, no de Hoy");
    assert.ok(!html.includes("data-armar-llamadas"));
  });
  probar("«Asesoría» tiene la cola (un solo amarillo) y la sesión e informe de cada cliente activo", () => {
    const html = renderToStaticMarkup(h(M.Asesoria.Asesoria, {
      periodo: "2026-11", clientes: [cliente("almendros"), cliente("trebol"), cliente("acacias"), cliente("viejo", { activo: false })],
      cola, cifrasError: null, adopcionError: null, orden: "riesgo", setOrden() {}, abrirSesion() {}, abrirInforme() {}, onFicha() {},
    }));
    assert.equal((html.match(/btn-principal/g) ?? []).length, 1);
    assert.equal((html.match(/class="plat-fila-cli/g) ?? []).length, 3);
    const sesiones = [...html.matchAll(/data-sesion-de="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(sesiones, cola.map((f) => f.slug), "la lista sigue el orden de la cola");
    assert.ok(!sesiones.includes("viejo"), "un archivado no entra en el análisis");
    assert.ok((html.match(/>Sesión</g) ?? []).length === 3 && (html.match(/>Informe</g) ?? []).length === 3);
  });
  const fichaDe = (extra = {}) => ({
    cliente: cliente("almendros"), plan: { plan: "pago", fila: null, historial: [], solicitudes: [], precio: null },
    cobro: null, cobranza_automatica: false, hoy: "2026-11-25",
    personas: { duenos: 1, administradores: 0, trabajadores: 2, invitaciones_pendientes: 0 },
    base_responde: true, correos_sin_salir: false, supresiones: [],
    historia: { dias: 90, total: 2, lineas: [
      { fecha: "2026-11-20", operador: "operadora@recabra.example", accion: "detalle", periodo: "almendros:2026-11" },
      { fecha: "2026-11-19", operador: "operadora@recabra.example", accion: "ficha", periodo: "almendros:2026-11" },
    ] },
    ...extra,
  });
  const asesorarlo = (p) => renderToStaticMarkup(h(M.Asesoria.ParaAsesorarlo, {
    ficha: fichaDe(), periodo: "2026-11", metricasDelCliente: null, enLaCola: null, totalCola: 0,
    cifrasPedidas: false, onPedirCifras() {}, abrirSesion() {}, abrirInforme() {}, ...p,
  }));
  probar("«Para asesorarlo» sin cifras: lo del registro, la última sesión y los botones para leer más", () => {
    const html = asesorarlo({});
    assert.ok(html.includes("Leer sus cifras") && html.includes("Leer sus hallazgos"));
    assert.ok(html.includes("Se abrió el") && html.includes("operadora@recabra.example"));
    assert.ok(html.includes("Abrir la sesión de asesoría") && html.includes("Ver el informe para el cliente"));
    assert.ok(html.includes("«detalle»") && html.includes("registro de RECABRA"), "dice qué deja y dónde: el registro de RECABRA");
    assert.ok(!html.includes("data-hallazgos"), "los hallazgos no se pintan sin pedirlos");
  });
  probar("«Para asesorarlo» con cifras: dónde está, su puesto en la cola y lo que falta", () => {
    const fila = cola.find((f) => f.slug === "almendros");
    const html = asesorarlo({
      metricasDelCliente: met("almendros", { spread_pct: -20, tarifa_configurada: true, contratos_sin_tarifa: 2 }),
      enLaCola: { fila, puesto: cola.indexOf(fila) + 1 }, totalCola: cola.length, cifrasPedidas: true,
    });
    assert.ok(html.includes("50,0 %") && html.includes("$ 4.000.000"));
    assert.ok(html.includes(`Puesto ${cola.indexOf(fila) + 1} de 3`) && html.includes("cobra por debajo"));
    assert.ok(html.includes("2 contratos quedan sin tarifa aplicable"));
    assert.ok(!html.includes("Leer sus cifras"));
  });
  probar("la ficha no abre la base del cliente sin un clic: `/detalle` sólo dentro de «Leer sus hallazgos»", () => {
    const fuente = leer("components/plataforma/consola-asesoria.tsx");
    assert.equal([...fuente.matchAll(/getDetalleCliente\(/g)].length, 1, "una sola llamada a /detalle");
    const i = fuente.indexOf("const leerHallazgos");
    assert.ok(i > 0 && /getDetalleCliente\(c\.slug, periodo\)/.test(fuente.slice(i, i + 400)), "la llamada vive en el manejador del botón");
    assert.ok(!/useEffect/.test(fuente), "nada se pide solo al dibujarse");
    assert.ok(!/\b(getMetricasPlataforma|getAdopcion|getTendencia|client\.(get|post|put|patch|delete))\b/.test(fuente));
    assert.ok(!/\.explicacion\b/.test(fuente), "la explicación del backend no se imprime");
    assert.ok(!/getDetalleCliente/.test(leer("components/plataforma/consola-ficha.tsx") + leer("components/plataforma/consola-hoy.tsx")));
  });
  probar("el Informe de cartera ya no tiene la cola: la cola y su amarillo viven en Asesoría", () => {
    const informe = leer("components/plataforma/cartera-informe.tsx");
    assert.ok(!/ColaLlamadas|btn-principal|c-cola/.test(informe));
    assert.ok(/<ColaLlamadas/.test(leer("components/plataforma/consola-asesoria.tsx")));
  });

  console.log("\n[5] el dinero que deja de ganar, la dependencia en dinero y las formas de la consola (2026-11-25)");
  const { SesionDatos: SD, Graficos: G } = M;
  const contrato = (canon, dias, fin = "2026-12-31") => ({
    proveedor: "Lácteos", marca: null, canon_mensual: canon, inicio: "2026-01-01", fin, dias_para_vencer: dias, arranca_en_periodo: false,
  });
  const esp = (codigo, tipo, estado, c = null) => ({
    codigo, sede: "NAVE", codigo_corto: codigo.slice(5), cara: null, tipo, zona: null, area_m2: null, estado, contrato: c,
  });
  const detalle = {
    cliente: { slug: "x", nombre: "X", estado_cuenta: "activo" }, periodo: "2026-11", desde: "2026-11-01", hasta: "2026-11-30",
    generado_en: "", sedes_con_plano: 1, sedes: [], contratos_fuera_del_plano: 0, movimientos: [], benchmark_plataforma: {},
    espacios: [
      esp("NAVE-GON-01", "gondola", "libre"),
      esp("NAVE-PUN-01", "punta", "se_libera", contrato(1_500_000, 5, "2026-11-30")),
      esp("NAVE-GON-02", "gondola", "ocupado", contrato(600_000, 200)),
      esp("NAVE-GON-03", "gondola", "ocupado", contrato(600_000, 10)),
      esp("NAVE-GON-04", "gondola", "ocupado", contrato(1_200_000, 300)),
      esp("NAVE-PUN-02", "punta", "reservado"),
    ],
    resumen_por_tipo: [
      { tipo: "gondola", total: 4, ocupados: 3, libres: 1, canon_promedio: 800_000, canon_minimo: 600_000, canon_maximo: 1_200_000, tarifa_configurada: true },
      { tipo: "punta", total: 2, ocupados: 2, libres: 0, canon_promedio: 1_500_000, canon_minimo: 1_500_000, canon_maximo: 1_500_000, tarifa_configurada: true },
    ],
    proveedores: [
      { nombre: "Lácteos", espacios: 3, tipos: ["gondola"], sedes: ["NAVE"], canon_total: 3_000_000, canon_promedio: 1_000_000, participacion_pct: 75, desde: null, contratos_por_vencer_60d: 2 },
      { nombre: "Granos", espacios: 1, tipos: ["punta"], sedes: ["NAVE"], canon_total: 1_000_000, canon_promedio: 1_000_000, participacion_pct: 25, desde: null, contratos_por_vencer_60d: 0 },
    ],
    oportunidades: [
      { codigo: "NAVE-PUN-01", sede: "NAVE", tipo: "punta", estado: "se_libera", precio_sugerido: 1_500_000, origen_precio: "cliente", valor_estimado_mensual: 1_500_000, candidatos: [] },
      { codigo: "NAVE-GON-01", sede: "NAVE", tipo: "gondola", estado: "libre", precio_sugerido: 800_000, origen_precio: "cliente", valor_estimado_mensual: 800_000, candidatos: [] },
    ],
    recomendaciones: [],
  };
  probar("«lo que deja de ganar» es la suma exacta de su desglose y cuenta cada espacio una vez", () => {
    const der = SD.derivar(detalle);
    const r = SD.dejaDeGanar(detalle, der);
    const por = Object.fromEntries(r.partes.map((p) => [p.clave, p.monto]));
    // libres a su precio sugerido (el que se libera incluido); el reservado no.
    assert.equal(por["libres:punta"], 1_500_000);
    assert.equal(por["libres:gondola"], 800_000);
    // vence en 60 días sobre un espacio ocupado todo el periodo: GON-03 (el que se libera ya está en libres).
    assert.equal(por.vencen, 600_000);
    // bajo su promedio: GON-02 (800.000 − 600.000); GON-03 no, ya cuenta como «vence».
    assert.equal(por.bajo_promedio, 200_000);
    assert.equal(r.total, 3_100_000);
    assert.equal(r.total, r.partes.reduce((s, p) => s + p.monto, 0));
    assert.equal(der.reservados, 1);
    assert.equal(der.ocupacionPct, (5 / 6) * 100, "el reservado no está libre");
  });
  probar("la figura del dinero dice la cifra, el desglose y cómo se calcula; sin nada, lo dice con palabras", () => {
    const der = SD.derivar(detalle);
    const html = renderToStaticMarkup(h(M.Piezas.DejaDeGanarFigura, { calculo: SD.dejaDeGanar(detalle, der) }));
    assert.ok(html.includes("$ 3.100.000") && html.includes("Cómo se calcula") && html.includes("vence en 60 días sin renovar"));
    assert.ok(/<svg[^>]*role="img"[^>]*aria-label="Lo que deja de ganar al mes: \$ 3\.100\.000/.test(html), "el dibujo tiene su texto alternativo");
    assert.ok(html.includes("Ver la tabla"), "y su tabla equivalente");
    const vacio = renderToStaticMarkup(h(M.Piezas.DejaDeGanarFigura, { calculo: { total: 0, partes: [], sinPrecio: 0, fueraDelPlano: 0 } }));
    assert.ok(vacio.includes("No deja de ganar nada") && !vacio.includes("<svg"));
  });
  probar("lo que se debe, por antigüedad: cada cliente en su tramo, con su saldo; los exentos no entran", () => {
    const fila = (slug, dias, saldo, extra = {}) => ({
      slug, nombre: slug, activo: true, base_principal: false, estado: "activo", cambiado_por: null, exento: false,
      suscripcion: { modo: "manual" }, estado_correspondiente: null, dias_atraso: dias, saldo_pendiente_cop: saldo,
      proxima_factura: null, ultimo_pago: null, facturas: [], ...extra,
    });
    const t = M.Hoy.tramosDeAntiguedad([
      fila("a", null, null), fila("b", 3, 250_000), fila("c", 20, 100_000), fila("d", 90, 500_000), fila("e", 95, 200_000),
      fila("x", 40, 999, { exento: true }),
    ]);
    assert.deepEqual(t.map((x) => [x.t, x.n, x.monto]), [
      ["sin atraso", 1, null], ["1 a 15 días", 1, 250_000], ["16 a 30 días", 1, 100_000], ["31 a 60 días", 0, 0], ["más de 60 días", 2, 700_000],
    ]);
    const html = renderToStaticMarkup(h(G.BarrasAntiguedad, { tramos: t }));
    assert.ok(html.includes("2 clientes · $ 700.000") && /role="img"/.test(html));
  });
  probar("«Hoy» y Sistema dibujan sus cifras sin pedir nada nuevo", () => {
    const hoy = leer("components/plataforma/consola-hoy.tsx");
    const sis = leer("components/plataforma/consola-sistema.tsx");
    assert.ok(/<BarraPartes/.test(hoy) && /<MedidorChico/.test(hoy) && /<EstadoMarca/.test(hoy) && /<BarrasAntiguedad/.test(hoy));
    assert.ok(/<MedidorChico/.test(sis) && /<EstadoMarca/.test(sis));
    for (const f of [hoy, sis, leer("components/plataforma/consola-ficha.tsx")])
      assert.ok(!/\b(getMetricasPlataforma|getAdopcion|getTendencia|getDetalleCliente)\b/.test(f), "ninguna lectura nueva de las cifras de todos ni de la base de un cliente");
  });
  probar("la dependencia de proveedores se lee también en dinero, sin cambiar el umbral de contratos", () => {
    const con = renderToStaticMarkup(h(G.Enfasis, { proveedores: detalle.proveedores, lecturaDinero: true, tabla: true }));
    assert.ok(con.includes("75,0 % del dinero") && con.includes("su parte del dinero") && con.includes("Del dinero"));
    assert.ok(con.includes("umbral de concentración · 40 %"));
    const sin = renderToStaticMarkup(h(G.Enfasis, { proveedores: detalle.proveedores }));
    assert.ok(!sin.includes("del dinero"));
  });
  probar("las formas nuevas con cero datos no se ven rotas: lo dicen con palabras", () => {
    const r = (c, p) => renderToStaticMarkup(h(c, p));
    assert.ok(r(G.BarraPartes, { partes: [], vacio: "Nada que contar." }).includes("Nada que contar."));
    assert.ok(r(G.BarraPartes, { partes: [{ t: "a", v: 0 }], vacio: "Nada." }).includes("Nada."));
    assert.ok(r(G.MedidorChico, { valor: null, total: 1024, cifra: "x", sub: "Sin medición." }).includes("Sin medición."));
    assert.ok(r(G.BarrasAntiguedad, { tramos: [{ t: "sin atraso", n: 0, monto: 0 }], vacio: "Nadie debe." }).includes("Nadie debe."));
    assert.ok(!r(G.MarcaFila, { valor: null, max: 10, texto: "x" }).includes("<svg"));
    assert.ok(r(G.MarcaFila, { valor: 3, max: 10, texto: "30,0 %" }).includes("30,0 %"), "la barrita lleva su cifra al lado");
    const uno = r(G.BarraPartes, { partes: [{ t: "activos", v: 1 }], cifra: "1 cliente" });
    assert.ok(/role="img"/.test(uno) && uno.includes("1 · activos"), "con un solo dato, la barra entera y su palabra");
    for (const tono of ["bien", "mal", "atencion", "sin_dato"]) {
      const e = r(G.EstadoMarca, { tono, palabra: "Palabra" });
      assert.ok(e.includes("<b>Palabra</b>") && e.includes('aria-hidden="true"'), `el estado «${tono}» lleva su palabra`);
    }
  });

  console.log("\n[6] Las lecturas nuevas de la asesoría (2026-11-25)");
  const SD6 = M.SesionDatos;
  probar("un contrato que vence con el siguiente firmado no cuenta como «se va»; la ocupación contratada no suma lo reservado", () => {
    const renovado = JSON.parse(JSON.stringify(detalle));
    const gon03 = renovado.espacios.find((e) => e.codigo === "NAVE-GON-03");
    gon03.contrato.renovacion = { inicio: "2026-12-06", mismo_proveedor: true };
    const der = SD6.derivar(renovado);
    assert.equal(der.porVencer.find((x) => x.espacio.codigo === "NAVE-GON-03").renovado, true);
    const r = SD6.dejaDeGanar(renovado, der);
    assert.equal(r.partes.find((p) => p.clave === "vencen"), undefined, "ya no hay nada que «se va»");
    assert.equal(r.total, r.partes.reduce((s, p) => s + p.monto, 0));
    // 6 espacios: 3 ocupados + 1 que se libera con contrato; 1 reservado; 1 libre.
    assert.equal(der.ocupacionContratadaPct, (4 / 6) * 100, "la misma cuenta de la cartera y la cola");
    assert.equal(der.ocupacionPct, (5 / 6) * 100, "lo tomado, con el reservado");
  });
  const op = (extra = {}) => ({
    cliente: { slug: "x", nombre: "X" }, periodo: "2026-11", desde: "2026-11-01", hasta: "2026-11-30", hoy: "2026-11-25", generado_en: "",
    montajes: {
      contratos: 6, por_estado: { verificado: 2, no_coincide: 0, sin_verificar: 1, no_se_pudo: 1, sin_montar: 2, esperando_planometria: 0 },
      motivos_no_se_pudo: { sin_material: 1 },
      dias_hasta_montaje: { mediana: 2, contratos: 3, tramos: [{ tramo: "0", contratos: 1 }, { tramo: "1_3", contratos: 2 }, { tramo: "4_7", contratos: 0 }, { tramo: "mas_7", contratos: 0 }] },
      dias_hasta_verificacion: { mediana: 1, contratos: 2, tramos: [{ tramo: "0", contratos: 0 }, { tramo: "1_3", contratos: 2 }, { tramo: "4_7", contratos: 0 }, { tramo: "mas_7", contratos: 0 }] },
    },
    equipo: { dias: 30, roles: [
      { rol: "owner", personas: 1, entraron: 1, acciones: { ingresos: 2, contratos: 1 } },
      { rol: "worker", personas: 3, entraron: 1, acciones: { montajes: 4 } },
      { rol: "montaje", personas: null, entraron: null, acciones: { montajes: 1 } },
    ] },
    planogramas: { caras: 8, con_planograma: 3, sin_planograma: 5, guia: { coincide: 1, por_revisar: 0, no_coincide: 0, no_se_pudo: 1, sin_montar: 1, no_rige: 0 },
      por_sede: [{ sede: "NAVE", caras: 8, con_planograma: 3, sin_planograma: 5 }] },
    renovaciones: { renovadas: 2, sin_fecha_de_firma: 0, mediana_dias_antes: 22.5,
      tramos: [{ tramo: "despues", contratos: 0 }, { tramo: "0_15", contratos: 1 }, { tramo: "16_30", contratos: 0 }, { tramo: "31_60", contratos: 1 }, { tramo: "mas_60", contratos: 0 }],
      vencen_60d: { total: 2, renovados: 1, reasignados: 0, sin_siguiente: 1 } },
    salidas: { desde: "2025-12-01", hasta: "2026-11-30", renovados: 2, reasignados: 0, por_causa: {
      vencio_sin_renovar: { contratos: 1, canon_mensual: 500_000 }, cancelado: { contratos: 1, canon_mensual: 400_000 }, sede_borrada: { contratos: 0, canon_mensual: 0 } } },
    ...extra,
  });
  probar("la sesión dibuja las cinco preguntas, con sus números y sin nombres de personas", () => {
    const html = renderToStaticMarkup(h(M.Operacion.OperacionSesion, { op: op() }));
    for (const l of ["montajes", "equipo", "planogramas", "renovaciones", "salidas"]) assert.ok(html.includes(`data-lectura="${l}"`), l);
    assert.ok(html.includes("De 6 contratos que ya deben estar montados, 3 están montados (2 verificados) y faltan 3."));
    assert.ok(html.includes("falta material (1)"));
    assert.ok(html.includes("se monta a 2 días del inicio del contrato y se verifica a 1 día del montaje"));
    assert.ok(html.includes("De 8 caras de muebles que no se venden, 3 tienen planograma y 5 no."));
    assert.ok(html.includes("lo típico es firmar la siguiente 23 días antes de vencer"));
    assert.ok(html.includes("1 ya tiene la siguiente firmada y 1 no"));
    assert.ok(html.includes("2 contratos terminaron sin seguir, por $ 900.000 al mes"));
    assert.ok(html.includes("Enlace de montaje") && html.includes("sin cuenta"));
    assert.ok(!html.includes("@"), "ni un correo");
    assert.ok((html.match(/role="img"/g) ?? []).length >= 8, "cada lectura es un dibujo");
  });
  probar("con cero datos, cada lectura lo dice con palabras", () => {
    const cero = op({
      montajes: { contratos: 0, por_estado: { verificado: 0, no_coincide: 0, sin_verificar: 0, no_se_pudo: 0, sin_montar: 0, esperando_planometria: 0 },
        motivos_no_se_pudo: {}, dias_hasta_montaje: { mediana: null, contratos: 0, tramos: [{ tramo: "0", contratos: 0 }] },
        dias_hasta_verificacion: { mediana: null, contratos: 0, tramos: [{ tramo: "0", contratos: 0 }] } },
      equipo: { dias: 30, roles: [] },
      planogramas: { caras: 0, con_planograma: 0, sin_planograma: 0, guia: { coincide: 0, por_revisar: 0, no_coincide: 0, no_se_pudo: 0, sin_montar: 0, no_rige: 0 }, por_sede: [] },
      renovaciones: { renovadas: 0, sin_fecha_de_firma: 0, mediana_dias_antes: null, tramos: [{ tramo: "0_15", contratos: 0 }], vencen_60d: { total: 0, renovados: 0, reasignados: 0, sin_siguiente: 0 } },
      salidas: { desde: "", hasta: "", renovados: 0, reasignados: 0, por_causa: { vencio_sin_renovar: { contratos: 0, canon_mensual: 0 }, cancelado: { contratos: 0, canon_mensual: 0 }, sede_borrada: { contratos: 0, canon_mensual: 0 } } },
    });
    const html = renderToStaticMarkup(h(M.Operacion.OperacionSesion, { op: cero }));
    for (const frase of ["No tiene contratos que ya deban estar montados.", "no se puede decir cuánto tarda", "Nadie tiene acceso a su cuenta.",
      "no hay planogramas de la tienda que revisar", "No hay renovaciones anteriores que medir.", "no se le fue ningún contrato"]) {
      assert.ok(html.includes(frase), frase);
    }
  });
  probar("«Para asesorarlo» lee la operación con el MISMO botón: sin efectos y una sola llamada a cada lectura", () => {
    const fuente = leer("components/plataforma/consola-asesoria.tsx");
    assert.equal([...fuente.matchAll(/getOperacionCliente\(/g)].length, 1, "una sola llamada a /operacion");
    assert.ok(!/useEffect/.test(fuente), "nada se pide al dibujar");
    const dentro = fuente.slice(fuente.indexOf("const leerHallazgos"), fuente.indexOf("const leerHallazgos") + 700);
    assert.ok(dentro.includes("getOperacionCliente(") && dentro.includes("getDetalleCliente("), "las dos dentro del manejador del botón");
  });
  probar("BarrasConteo: con un dato, la barra y su cifra; en cero, un guion; todo en cero, palabras", () => {
    const r = (p) => renderToStaticMarkup(h(G.BarrasConteo, p));
    const uno = r({ filas: [{ t: "a", n: 1 }, { t: "b", n: 0 }], unidad: ["contrato", "contratos"] });
    assert.ok(uno.includes("1 contrato") && uno.includes("0 contratos") && /role="img"/.test(uno));
    assert.ok(r({ filas: [{ t: "a", n: 0 }], unidad: ["x", "xs"], vacio: "Nada." }).includes("Nada."));
    assert.ok(r({ filas: [{ t: "a", n: 2, extra: "$ 900.000 al mes" }], unidad: ["c", "cs"] }).includes("$ 900.000 al mes"));
  });
} finally {
  rmSync(salida, { force: true });
}
console.log(fallas ? `\nconsola: ${fallas} falla(s)` : "\nconsola: sin fallas");
process.exit(fallas ? 1 : 0);
