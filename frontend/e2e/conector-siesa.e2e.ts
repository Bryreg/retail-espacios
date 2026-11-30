/**
 * El conector Siesa (2026-11-30), de punta a punta, contra un Siesa Hub
 * SIMULADO (`backend/tests/siesa_simulado.py`, servido por `app_e2e.py`):
 * nunca se llama a Siesa de verdad.
 *
 * Va contra el séptimo servidor (`servidor.mjs` con `E2E_SIESA=1`). Lo que fija:
 *
 * - el dueño elige «Siesa», escribe las credenciales, prueba la conexión (una
 *   consulta sin permiso se dice con palabras de persona) y conecta;
 * - empareja las sedes con los centros de operación (la que queda sin
 *   emparejar lo dice) y lee;
 * - decide un producto compartido;
 * - el corte sale «Según Siesa» con la cuenta escrita y los compartidos fuera;
 * - Contratos dice «Ventas hasta…», «Falta el NIT del proveedor», «Ese NIT no
 *   existe en Siesa» y «— valor fijo»;
 * - el administrador ve el estado sin credenciales; el trabajador, nada;
 * - el Siesa simulado sólo recibió GET a la consulta de lectura;
 * - axe sin violaciones graves en lo nuevo.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { CREDENCIALES_SIESA_E2E } from "./constantes.mjs";
import {
  URL_SIESA, cabecera, entrarConCuenta, fundar, hoyEnColombia, invitar, plano, sesionDeCuenta, slugUnico,
  type Mueble, type SesionDeCuenta,
} from "./sembrar";

test.use({ baseURL: URL_SIESA });

async function sinViolacionesGraves(page: Page, dentro: string, donde: string) {
  const r = await new AxeBuilder({ page }).include(dentro).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const detalle = graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(detalle, `${donde}: violaciones serias o críticas de axe`).toEqual([]);
}

const punta = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: "Punta de góndola",
  cx, cz: 3, rotY: 0, w: 1.6, d: 1.0, h: 1.8, color: "#818cf8",
});

function mes(n: number): { desde: string; hasta: string } {
  const [y, m] = hoyEnColombia().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return { desde: iso(d), hasta: iso(fin) };
}

async function vender(api: APIRequestContext, s: SesionDeCuenta, sede: string, espacio: string, proveedor: string,
  desde: string, hasta: string, valor: number, cobro?: object) {
  const r = await api.post("/api/contratos/vender", {
    headers: cabecera(s),
    data: {
      sede, proveedor, correo: "compras@ejemplo.example", marca: proveedor, tipo: "contrato", desde, hasta,
      lineas: [{ espacio, valor, modo_precio: "total", valor_tecleado: valor }], ...(cobro ? { cobro } : {}),
    },
  });
  expect(r.status(), await r.text()).toBe(200);
}

async function ponerNit(api: APIRequestContext, s: SesionDeCuenta, nombre: string, nit: string) {
  const provs = (await (await api.get("/api/integracion/app/proveedores", { headers: cabecera(s) })).json()).proveedores;
  const p = provs.find((x: { nombre: string }) => x.nombre === nombre);
  expect((await api.put(`/api/integracion/app/proveedores/${p.id}/nit`, { headers: cabecera(s), data: { nit } })).status()).toBe(200);
}

async function abrirAjustes(page: Page, tema: RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: "Ajustes" }).first().click();
  await page.locator(".ajustes-menu").getByRole("button", { name: tema }).click();
}

test("conector Siesa: conectar, probar, emparejar, leer, decidir un compartido, el corte y Contratos", async ({ page, request, browser }) => {
  test.setTimeout(240_000);
  const slug = slugUnico("siesa");
  const duenia = await fundar(request, slug, `La Ceiba ${slug}`, `dueno@${slug}.example`);
  await plano(request, duenia, "CENTRO", [punta("CENTRO", "PUN-01", 2), punta("CENTRO", "PUN-02", 4),
    punta("CENTRO", "PUN-03", 6), punta("CENTRO", "PUN-04", 8)]);
  await plano(request, duenia, "NORTE", [punta("NORTE", "PUN-01", 2)]);
  await plano(request, duenia, "ESTADIO", [punta("ESTADIO", "PUN-01", 2)]);
  const antes = mes(-1);
  const despues = mes(3);
  await vender(request, duenia, "CENTRO", "PUN-01", "Bebidas La Fuente", mes(0).desde, despues.hasta, 487_500);
  await vender(request, duenia, "CENTRO", "PUN-02", "Lácteos del Valle", antes.desde, despues.hasta, 0,
    { modo: "ventas", porcentaje: 8, corte: "mensual" });
  await vender(request, duenia, "CENTRO", "PUN-03", "Galletas del Norte", antes.desde, despues.hasta, 0,
    { modo: "ventas", porcentaje: 6, corte: "mensual" });
  await vender(request, duenia, "CENTRO", "PUN-04", "Panadería San Roque", antes.desde, despues.hasta, 0,
    { modo: "ventas", porcentaje: 5, corte: "mensual" });
  await ponerNit(request, duenia, "Lácteos del Valle", "900.000.001-1");
  await ponerNit(request, duenia, "Panadería San Roque", "900.000.009-9");
  await invitar(request, duenia, `beto@${slug}.example`, "admin");
  await invitar(request, duenia, `tito@${slug}.example`, "worker");
  const admin = await entrarConCuenta(request, `beto@${slug}.example`, slug);
  const trabajador = await entrarConCuenta(request, `tito@${slug}.example`, slug);

  // ── 1. El dueño: el camino, el formulario y «Probar la conexión» ──────────
  await sesionDeCuenta(page, duenia, "CENTRO");
  await abrirAjustes(page, /Cuenta/);
  const bloque = page.locator("[data-integraciones-siesa]");
  await expect(bloque.locator("[data-sz-camino]")).toBeVisible();
  await expect(bloque.getByRole("radio", { name: /Siesa/ })).toBeChecked();
  const form = bloque.locator('[data-sz-siesa="formulario"]');
  await expect(form).toContainText("Sin conectar");
  await expect(form.locator(".sz-chips code")).toHaveCount(6);
  await form.getByLabel("Id de la compañía").fill(CREDENCIALES_SIESA_E2E.id_compania);
  await form.getByLabel("client_id").fill(CREDENCIALES_SIESA_E2E.client_id);
  await form.getByLabel("ConniKey").fill(CREDENCIALES_SIESA_E2E.conni_key);
  await form.getByLabel("ConniToken").fill(CREDENCIALES_SIESA_E2E.conni_token);
  // Una consulta sin permiso: se dice cuál y qué hacer.
  await request.post("/api/e2e/siesa/falla", { data: { consulta: "enterprise_vts_acum_ventas_fecha_v1", tipo: "permiso" } });
  await form.getByRole("button", { name: "Probar la conexión" }).click();
  await expect(form.locator('[data-sz-prueba="permiso"]')).toContainText("El usuario de Siesa no tiene permiso para la consulta de ventas.");
  await expect(form.locator('[data-sz-prueba="permiso"]')).toContainText("Permisos servicios");
  await sinViolacionesGraves(page, "[data-integraciones-siesa]", "el formulario de Siesa con un error");
  await request.post("/api/e2e/siesa/falla", { data: { consulta: "enterprise_vts_acum_ventas_fecha_v1", tipo: null } });
  await form.getByRole("button", { name: "Probar la conexión" }).click();
  await expect(form.locator('[data-sz-prueba="bien"]')).toContainText("Conecta con Siesa · Supermercado La Ceiba S.A.S. · ambiente de pruebas");
  await expect(form.locator('[data-sz-prueba="bien"]')).toContainText("centros de operación (5)");
  await sinViolacionesGraves(page, "[data-integraciones-siesa]", "el formulario de Siesa");

  // ── 2. Conectar: la primera lectura empieza sola ──────────────────────────
  await form.getByRole("button", { name: "Conectar" }).click();
  const conectada = bloque.locator('[data-sz-siesa="conectada"]');
  await expect(conectada).toBeVisible();
  await expect(conectada.locator('[data-sz-fila="credenciales"]')).toContainText("ConniKey ••••7Q2c");
  await expect(conectada).not.toContainText(CREDENCIALES_SIESA_E2E.conni_key);
  await expect(conectada).toContainText("10 productos leídos", { timeout: 60_000 });
  await expect(conectada).toContainText("última lectura", { timeout: 60_000 });
  await expect(conectada).toContainText("Registrar los cobros en Siesa: todavía no está disponible");

  // ── 3. Emparejar las sedes ────────────────────────────────────────────────
  await page.locator(".ajustes-menu").getByRole("button", { name: /Sede y plano/ }).click();
  const sedes = page.locator('[data-bloque-ajustes="sedes"]');
  await expect(sedes.locator("[data-sz-sedes-top]")).toBeVisible();
  await sedes.getByLabel("Centro de operación de Siesa de CENTRO").selectOption("001");
  await expect(sedes.locator('[data-sede="CENTRO"]')).toContainText("sus ventas se leen de Siesa");
  await sedes.getByLabel("Centro de operación de Siesa de NORTE").selectOption("002");
  await expect(sedes.locator('[data-sede="NORTE"]')).toContainText("sus ventas se leen de Siesa");
  const opcion = sedes.getByLabel("Centro de operación de Siesa de ESTADIO").locator('option[value="001"]');
  await expect(opcion).toBeDisabled();
  await expect(opcion).toContainText("ya es de CENTRO");
  await expect(sedes.locator("[data-sz-sedes-nota]")).toContainText("ESTADIO no tiene centro de operación de Siesa.");
  await sinViolacionesGraves(page, '[data-bloque-ajustes="sedes"]', "las sedes con su centro de operación");

  // ── 4. Leer ahora ─────────────────────────────────────────────────────────
  await page.locator(".ajustes-menu").getByRole("button", { name: /Cuenta/ }).click();
  await conectada.getByRole("button", { name: "Leer ahora" }).click();
  await expect(conectada.locator('[data-sz-fila="sedes"]')).toContainText("2 de 3 emparejadas");
  await expect(conectada.locator('[data-sz-fila="sedes"]')).toContainText("ESTADIO sin emparejar");
  await expect(conectada).toContainText("Ventas hasta el", { timeout: 60_000 });
  await expect(conectada).toContainText("última lectura", { timeout: 60_000 });
  await sinViolacionesGraves(page, "[data-integraciones-siesa]", "Siesa conectada");

  // ── 5. Un producto compartido ─────────────────────────────────────────────
  await page.locator(".ajustes-menu").getByRole("button", { name: /Comercial/ }).click();
  const compartidos = page.locator('[data-bloque-ajustes="compartidos"]');
  await expect(compartidos).toContainText("Productos compartidos · 4 por revisar");
  const leche = compartidos.locator('[data-compartido="1001234"]');
  await expect(leche).toContainText("LECHE ENTERA 1 L BOLSA");
  await expect(leche).toContainText("Lácteos del Valle");
  await sinViolacionesGraves(page, '[data-bloque-ajustes="compartidos"]', "los productos compartidos");
  await leche.getByLabel("Para quién cuenta LECHE ENTERA 1 L BOLSA").selectOption({ label: "Lácteos del Valle" });
  await expect(compartidos).toContainText("Productos compartidos · 3 por revisar");
  await expect(compartidos).toContainText("cuenta para Lácteos del Valle");

  // ── 6. El corte «Según Siesa», con la cuenta escrita ──────────────────────
  await page.goto("/");
  await page.locator(".btn-pendientes").click();
  const corte = page.locator('[data-ventas-por-cargar] [data-corte]', { hasText: "Lácteos del Valle" }).first();
  await expect(corte.locator("[data-segun-tu-erp]")).toHaveText("Según Siesa");
  const nota = corte.locator("[data-sz-nota-siesa]");
  await expect(nota).toContainText("Ventas del período según Siesa");
  await expect(nota).toContainText("centro de operación 001 · Principal");
  await expect(nota.locator("[data-sz-cuenta]")).toContainText("Venta bruta");
  await expect(nota.locator("[data-sz-cuenta]")).toContainText("= Base sin impuestos");
  await expect(nota.locator("[data-sz-cuenta]")).toContainText("× 8 % = a cobrar");
  await expect(nota.locator("[data-sz-fuera]")).toContainText("2 productos compartidos quedaron fuera");
  await expect(nota).toContainText("Nada se carga solo: lo guardas tú.");
  await sinViolacionesGraves(page, "[data-ventas-por-cargar]", "el corte según Siesa");
  expect((await (await request.get("/api/cobros/pendientes", { headers: cabecera(duenia) })).json()).length).toBeGreaterThan(0);
  const otro = page.locator('[data-ventas-por-cargar] [data-corte]', { hasText: "Galletas del Norte" }).first();
  await expect(otro.locator('[data-sz-sin-propuesta="sin_nit"]')).toContainText("Falta el NIT de Galletas del Norte");

  // ── 7. Indicadores › Contratos ────────────────────────────────────────────
  await page.goto("/indicadores");
  await page.getByRole("tab", { name: "Contratos" }).click();
  await expect(page.locator("th", { hasText: "Siesa · ventas del proveedor" })).toBeVisible();
  const celda = (code: string) => page.locator(`tr:has(td:text-is("${code}")) [data-celda-siesa]`);
  await expect(celda("PUN-02")).toContainText("Ventas hasta el");
  await expect(celda("PUN-03")).toContainText("Falta el NIT del proveedor");
  await expect(celda("PUN-04")).toContainText("Ese NIT no existe en Siesa");
  await expect(celda("PUN-01")).toContainText("— valor fijo");
  await sinViolacionesGraves(page, "table:has([data-celda-siesa])", "la columna de Siesa en Contratos");

  // ── 8. El administrador: el estado, sin credenciales ──────────────────────
  const ctxA = await browser.newContext({ baseURL: URL_SIESA, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } });
  const suya = await ctxA.newPage();
  await sesionDeCuenta(suya, admin, "CENTRO");
  await abrirAjustes(suya, /Comercial/);
  const paraAdmin = suya.locator('[data-bloque-ajustes="siesa"]');
  await expect(paraAdmin).toContainText("Tu supermercado está conectado con Siesa");
  await expect(paraAdmin).toContainText(`dueno@${slug}.example`);
  await expect(paraAdmin).not.toContainText("ConniKey");
  await expect(paraAdmin.getByRole("button", { name: "Desconectar" })).toHaveCount(0);
  await expect(paraAdmin.getByRole("button", { name: "Cambiar credenciales" })).toHaveCount(0);
  await sinViolacionesGraves(suya, '[data-bloque-ajustes="siesa"]', "Siesa para el administrador");
  expect((await request.post("/api/integracion/app/siesa/conectar", { headers: cabecera(admin),
    data: { ...CREDENCIALES_SIESA_E2E, ambiente: "pruebas" } })).status()).toBe(403);
  await ctxA.close();

  // ── 9. El trabajador: nada ────────────────────────────────────────────────
  const ctxT = await browser.newContext({ baseURL: URL_SIESA, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } });
  const deTito = await ctxT.newPage();
  await sesionDeCuenta(deTito, trabajador, "CENTRO");
  await deTito.goto("/");
  await deTito.waitForLoadState("networkidle");
  const texto = await deTito.locator("body").innerText();
  expect(texto).not.toContain("Siesa");
  expect(texto).not.toMatch(/\$\s?\d/);
  for (const ruta of ["/api/integracion/app/siesa", "/api/integracion/app/siesa/compartidos", "/api/integracion/app/siesa/sedes"]) {
    expect((await request.get(ruta, { headers: cabecera(trabajador) })).status(), ruta).toBe(403);
  }
  await ctxT.close();

  // ── 10. El Siesa simulado sólo recibió GET a la consulta de lectura ───────
  const vistos = await (await request.post("/api/e2e/siesa/pedidos")).json();
  expect(vistos.metodos).toEqual(["GET"]);
  expect(vistos.rutas).toEqual(["/siesahub/siesa/estandar/consulta/v3"]);
});
