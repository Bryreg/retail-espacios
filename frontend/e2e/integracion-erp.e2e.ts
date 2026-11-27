/**
 * La integración con el ERP del supermercado (2026-11-26), de punta a punta.
 *
 * Va contra el quinto servidor (`servidor.mjs` con `E2E_ERP=1`): las cuentas
 * de `app_e2e.py` con `INTEGRACION_ERP=1`. Lo que fija:
 *
 * - el dueño genera la llave en Ajustes › Cuenta › Integraciones (se muestra
 *   una vez) y pone el NIT de un proveedor en Ajustes › Comercial;
 * - con la llave, por HTTP (como lo haría el ERP o Postman), se cargan los
 *   productos y las ventas;
 * - el producto se elige del catálogo en el planograma («lo puso tu ERP»);
 * - el corte de ventas sale propuesto «Según tu ERP», con los días que faltan,
 *   y lo guarda una persona;
 * - el ERP recoge los cobros y contesta; Indicadores › Contratos lo muestra
 *   («Registrado», «Tu ERP lo rechazó» con «Volver a ofrecer», «Falta el NIT»);
 * - un trabajador no ve nada de dinero;
 * - axe sin violaciones graves en lo nuevo.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  URL_ERP, cabecera, entrarConCuenta, fundar, hoyEnColombia, invitar, plano, sesionDeCuenta, slugUnico,
  type Mueble, type SesionDeCuenta,
} from "./sembrar";

test.use({ baseURL: URL_ERP });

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

/** El primer y el último día de un mes, a `n` meses de hoy (Colombia). */
function mes(n: number): { desde: string; hasta: string; periodo: string } {
  const [y, m] = hoyEnColombia().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return { desde: iso(d), hasta: iso(fin), periodo: iso(d).slice(0, 7) };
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

test("integración con el ERP: llave, productos y ventas por HTTP, planograma, corte propuesto y cobros", async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  const slug = slugUnico("erp");
  const sede = "TIENDA";
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  await plano(request, duenia, sede, [
    { id: `f-${sede}-INT-01`, code: "INT-01", sede, type: "metro", label: "INT-01", rentable: false,
      cx: 9, cz: 3, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8" },
    punta(sede, "PUN-01", 2), punta(sede, "PUN-02", 4), punta(sede, "PUN-03", 6),
  ]);
  const este = mes(0);
  const antes = mes(-1);
  const despues = mes(2);
  await vender(request, duenia, sede, "PUN-01", "Lácteos del Valle", este.desde, despues.hasta, 900_000);
  await vender(request, duenia, sede, "PUN-02", "Lácteos del Valle", antes.desde, despues.hasta, 0,
    { modo: "ventas", porcentaje: 8, corte: "mensual" });
  await vender(request, duenia, sede, "PUN-03", "Galletas del Norte", este.desde, despues.hasta, 600_000);
  await invitar(request, duenia, `tito@${slug}.example`, "worker");
  const trabajador = await entrarConCuenta(request, `tito@${slug}.example`, slug);

  // ── 1. El dueño genera la llave (se muestra una sola vez) ─────────────────
  await sesionDeCuenta(page, duenia, sede);
  await page.goto("/");
  await page.getByRole("button", { name: "Cuenta y suscripción" }).first().click();
  const tarjeta = page.locator("[data-integraciones]");
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta.locator("[data-estado-conexion]")).toHaveText("Sin conectar");
  await expect(tarjeta.locator("[data-direccion-api]")).toContainText("/api/integracion/v1");
  await tarjeta.getByLabel("Nombre de la llave").fill("Pruebas en Postman");
  await tarjeta.getByRole("button", { name: "Generar una llave" }).click();
  const nueva = tarjeta.locator("[data-llave-nueva]");
  await expect(nueva).toContainText("no se vuelve a mostrar");
  const llave = (await nueva.locator("[data-la-llave]").innerText()).trim();
  expect(llave).toMatch(/^rcb_/);
  await expect(tarjeta.locator('[data-llave="Pruebas en Postman"]')).toContainText("sin usar todavía");
  await expect(tarjeta.locator('[data-llave="Pruebas en Postman"]')).not.toContainText(llave);
  await sinViolacionesGraves(page, "[data-integraciones]", "la tarjeta de Integraciones");

  // ── 2. Con la llave, por HTTP: lo que haría el ERP (o Postman) ────────────
  const erp = { Authorization: `Bearer ${llave}` };
  const estado = await request.get("/api/integracion/v1/estado", { headers: erp });
  expect(estado.status()).toBe(200);
  expect((await estado.json()).supermercado).toBe(`Mercado ${slug}`);
  const productos = await request.put("/api/integracion/v1/productos", { headers: erp, data: { productos: [
    { id_externo: "0012345", nombre: "Yogur griego natural 150 g", codigo_barras: "7700000000017", categoria: "Lácteos", nit_proveedor: "900.000.001-1" },
    { id_externo: "0012346", nombre: "Yogur griego con miel 4 × 100 g", categoria: "Lácteos", nit_proveedor: "900.000.001-1" },
    { id_externo: "0020001", nombre: "Galletas de avena 300 g", categoria: "Galletería" },
    { nombre: "Sin ID" },
  ] } });
  expect(productos.status()).toBe(200);
  expect((await productos.json()).rechazados).toEqual([expect.objectContaining({ renglon: 4 })]);
  const dias = Array.from({ length: 10 }, (_, i) => `${antes.periodo}-${String(i + 1).padStart(2, "0")}`);
  const ventas = await request.put("/api/integracion/v1/ventas", { headers: erp, data: {
    ventas: dias.map((fecha) => ({ fecha, sede, nit_proveedor: "900.000.001-1", valor_cop: 451_230 })),
  } });
  expect(ventas.status(), await ventas.text()).toBe(200);
  expect((await ventas.json()).creados).toBe(10);

  // ── 3. El NIT del proveedor, en Ajustes › Comercial ───────────────────────
  await page.goto("/");
  await page.getByRole("button", { name: "Cuenta y suscripción" }).first().click();
  await expect(page.locator("[data-integraciones] [data-estado-conexion]")).toHaveText(/Conectado/);
  await expect(page.locator('[data-integraciones] [data-fila="productos"]')).toContainText("3 productos");
  await page.locator(".ajustes-menu").getByRole("button", { name: /Comercial/ }).click();
  const nit = page.locator('[data-proveedor-nit="Lácteos del Valle"]');
  await expect(nit).toContainText("Falta el NIT");
  await nit.getByLabel("NIT de Lácteos del Valle").fill("900.000.001-1");
  await nit.getByRole("button", { name: "Guardar" }).click();
  await expect(nit).toContainText("NIT 900.000.001-1");
  await sinViolacionesGraves(page, '[data-bloque-ajustes="proveedores-nit"]', "el NIT de los proveedores");

  // ── 4. El producto del ERP en el planograma ───────────────────────────────
  await page.goto("/plano/caras");
  await page.locator("[data-cara-de-la-lista='INT-01'] [data-abrir-cara]").click();
  await page.locator("[data-agregar-destino]").click();
  const form = page.locator("[data-formulario-de-destino]");
  await form.getByRole("radio", { name: "Producto o grupo" }).click();
  await form.getByLabel(/Producto/).fill("yogur");
  const resultados = form.locator("[data-resultados-del-erp]");
  await expect(resultados.locator("[data-producto]")).toHaveCount(2);
  await expect(resultados).toContainText("2 de 3 productos de tu ERP");
  await expect(resultados.getByRole("button", { name: "Escríbelo a mano" })).toBeVisible();
  await sinViolacionesGraves(page, "[data-formulario-de-destino]", "el buscador del planograma");
  await resultados.locator('[data-producto="0012345"]').click();
  await expect(form.locator('[data-producto-del-erp="0012345"]')).toContainText("Yogur griego natural 150 g");
  await expect(form.locator("[data-lo-puso-tu-erp]")).toHaveValue("0012345");
  await form.getByLabel("Cuánto de la cara").fill("15");
  const creado = page.waitForResponse((r) => r.url().includes("/api/planogramas/destinos") && r.request().method() === "POST");
  await form.locator("[data-agregar-a-la-cara]").click();
  const destino = await (await creado).json();
  expect([destino.nombre, destino.codigo_externo, destino.tipo]).toEqual(["Yogur griego natural 150 g", "0012345", "producto"]);

  // ── 5. El corte de ventas, propuesto «Según tu ERP» ───────────────────────
  await page.goto("/");
  await page.locator(".btn-pendientes").click();
  const corte = page.locator("[data-ventas-por-cargar] [data-corte]").first();
  await expect(corte).toBeVisible();
  await expect(corte.locator("[data-segun-tu-erp]")).toHaveText("Según tu ERP");
  await expect(corte.getByLabel(/Lo vendido en/)).toHaveValue("4.512.300");
  await expect(corte.locator("[data-monto-previo]")).toHaveText("→ $ 360.984");
  await expect(corte.locator("[data-nota-del-erp]")).toContainText("Ventas del período según tu ERP");
  await expect(corte.locator("[data-faltan-dias]")).toContainText("Hay ventas de 10 de los");
  await sinViolacionesGraves(page, "[data-ventas-por-cargar]", "el corte propuesto");
  // Nada se carga solo: lo guarda una persona.
  const pendientes = await (await request.get("/api/cobros/pendientes", { headers: cabecera(duenia) })).json();
  expect(pendientes).toHaveLength(1);
  await corte.getByRole("button", { name: "Guardar" }).click();
  await expect(corte).toContainText("→ $ 360.984");

  // ── 6. El ERP recoge los cobros y contesta ────────────────────────────────
  const delMes = await (await request.get(`/api/integracion/v1/cobros?periodo=${este.periodo}`, { headers: erp })).json();
  expect(delMes.cobros.map((c: { contrato: string }) => c.contrato)).toEqual([`${sede}-PUN-01`]);
  expect(delMes.sin_nit).toBe(1);
  const fijo = delMes.cobros[0];
  expect((await request.post(`/api/integracion/v1/cobros/${fijo.id}/resultado`, { headers: erp,
    data: { estado: "registrado", documento: "FV-000123" } })).status()).toBe(200);
  const delAnterior = await (await request.get(`/api/integracion/v1/cobros?periodo=${antes.periodo}`, { headers: erp })).json();
  const porVentas = delAnterior.cobros.find((c: { contrato: string }) => c.contrato === `${sede}-PUN-02`);
  expect(porVentas.valor).toBe(360_984);
  expect((await request.post(`/api/integracion/v1/cobros/${porVentas.id}/resultado`, { headers: erp,
    data: { estado: "rechazado", motivo: "El proveedor no existe en el ERP" } })).status()).toBe(200);

  // ── 7. Indicadores › Contratos lo muestra ─────────────────────────────────
  await page.goto("/indicadores");
  await page.getByRole("tab", { name: "Contratos" }).click();
  await expect(page.locator("th", { hasText: "Cobro en tu ERP" })).toBeVisible();
  const celda = (code: string) => page.locator(`tr:has(td:text-is("${code}")) [data-celda-cobro-erp]`);
  await expect(celda("PUN-01")).toContainText("Registrado · documento N.º FV-000123");
  await expect(celda("PUN-02")).toContainText("Tu ERP lo rechazó: El proveedor no existe en el ERP");
  await expect(celda("PUN-03")).toContainText("Falta el NIT del proveedor");
  await sinViolacionesGraves(page, "table:has([data-celda-cobro-erp])", "la columna de Contratos");
  await celda("PUN-02").getByRole("button", { name: "Volver a ofrecer" }).click();
  await expect(celda("PUN-02")).toContainText("Pendiente · tu ERP todavía no lo recoge");
  const otraVez = await (await request.get(`/api/integracion/v1/cobros?periodo=${antes.periodo}&estado=pendiente`, { headers: erp })).json();
  expect(otraVez.cobros.map((c: { id: string }) => c.id)).toContain(porVentas.id);
  // «Falta el NIT del proveedor» lleva a ponerlo.
  await celda("PUN-03").getByRole("button", { name: "Falta el NIT del proveedor" }).click();
  await expect(page.locator('[data-proveedor-nit="Galletas del Norte"] input')).toBeFocused();

  // ── 8. Un trabajador no ve nada de dinero ─────────────────────────────────
  const ctx = await browser.newContext({ baseURL: URL_ERP, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } });
  const suya = await ctx.newPage();
  await sesionDeCuenta(suya, trabajador, sede);
  await suya.goto("/");
  await suya.waitForLoadState("networkidle");
  const texto = await suya.locator("body").innerText();
  expect(texto).not.toContain("Cobro en tu ERP");
  expect(texto).not.toMatch(/\$\s?\d/);
  for (const ruta of ["/api/integracion/app/cobros", "/api/integracion/app/proveedores", "/api/integracion/app/tarjeta"]) {
    expect((await request.get(ruta, { headers: cabecera(trabajador) })).status(), ruta).toBe(403);
  }
  await ctx.close();
});
