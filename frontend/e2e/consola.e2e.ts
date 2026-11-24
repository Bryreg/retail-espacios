/**
 * La consola de RECABRA por tareas (2026-11-24), de punta a punta.
 *
 *   A · «Hoy» es la entrada: el pedido de activación está ahí y se resuelve ahí.
 *   B · La ficha de un cliente: se busca en la barra y se abre en un paso; tiene
 *       lo que se le contesta a quien llama, y «← Volver» lleva a donde se estaba.
 *   C · El menú por el trabajo: Clientes, Sistema, Ajustes (sólo lectura, sin
 *       secretos) e Informe de cartera.
 *   D · Quien no opera la plataforma no ve la consola.
 *
 * Va contra el servidor de las cuentas (`servidor.mjs` con `E2E_ALTAS=1`). Funda UN
 * supermercado para los cuatro (en serie): ese servidor tiene el tope de altas
 * del día (`ALTAS_POR_DIA`, 10) y lo comparten todos los recorridos con cuentas.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { OPERADORA, URL_ALTAS, cabecera, entrarConCuenta, fundar, sesionDeCuenta, slugUnico, type SesionDeCuenta } from "./sembrar";

test.use({ baseURL: URL_ALTAS });
test.describe.configure({ mode: "serial" });

const slug = slugUnico("cs");
let duenia: SesionDeCuenta;
test.beforeAll(async ({ request }) => {
  duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
});

async function graves(page: Page, zona: string) {
  const r = await new AxeBuilder({ page }).include(zona).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
}

test("A · «Hoy» muestra el pedido de activación y se activa ahí mismo", async ({ page, request }) => {
  const r = await request.post("/api/clientes/mi-plan/solicitud", { headers: cabecera(duenia), data: {} });
  expect(r.ok()).toBeTruthy();

  const op = await entrarConCuenta(request, OPERADORA);
  await sesionDeCuenta(page, op);
  await page.goto("/plataforma");
  await expect(page.getByRole("heading", { level: 1, name: "¿Qué pide atención hoy?" })).toBeVisible();
  await expect(page.locator("[data-menu='hoy']")).toHaveAttribute("aria-current", "page");
  // El orden en que se atiende.
  const secciones = await page.locator("[data-consola-hoy] [data-hoy]").evaluateAll((ns) => ns.map((n) => n.getAttribute("data-hoy")));
  expect(secciones).toEqual(["h-fallas", "h-activar", "h-pagos", "h-datos", "h-altas", "h-sin-uso"]);

  const pedido = page.locator(`[data-hoy='h-activar'] [data-solicitud="${slug}"]`);
  await expect(pedido).toContainText(`ana@${slug}.example`);
  expect(await graves(page, "[data-consola-hoy]")).toEqual([]);
  await pedido.getByRole("button", { name: "Activar plan" }).click();
  const editor = pedido.locator(`[data-activar-plan-consola="${slug}"]`);
  await expect(editor).toBeVisible();
  await editor.getByLabel("Referencia del pago").fill("TRF-CONSOLA-1");
  await editor.getByLabel("Valor al mes (pesos)").fill("1800000");
  await editor.getByRole("button", { name: "Activar plan" }).click();
  await expect(page.locator(`[data-hoy='h-activar'] [data-solicitud="${slug}"]`)).toHaveCount(0);
  const plan = await (await request.get("/api/clientes/mi-plan", { headers: cabecera(duenia) })).json();
  expect(plan.plan).toBe("pago");
});

test("B · la ficha: buscar en la barra, todo junto, y volver a donde se estaba", async ({ page, request }) => {
  const op = await entrarConCuenta(request, OPERADORA);
  await sesionDeCuenta(page, op);
  await page.goto("/plataforma");
  await expect(page.locator("[data-consola-hoy]")).toBeVisible();

  // Un paso: el código en la barra.
  await page.getByLabel("Cliente", { exact: true }).fill(slug);
  await page.getByLabel("Cliente", { exact: true }).press("Enter");
  const ficha = page.locator(`[data-ficha-cliente="${slug}"]`);
  await expect(ficha.getByRole("heading", { level: 1, name: `Mercado ${slug}` })).toBeVisible();
  // Activado en A: ya puede hacer contratos, y su plan lo dice.
  await expect(ficha.locator("[data-ficha-resumen]")).toContainText("¿Puede hacer contratos? Sí.");
  await expect(ficha.locator("[data-ficha-resumen]")).toContainText("Tienen acceso 1 dueño");
  await expect(ficha.locator(`#f-cuenta [id="plat-estado-${slug}"]`)).toBeVisible();
  await expect(ficha.locator(`#f-plan [data-plan-de="${slug}"] [data-plan]`)).toHaveAttribute("data-plan", "pago");
  await expect(ficha.locator("#f-plan")).toContainText("TRF-CONSOLA-1");
  // De la gente del supermercado, cuántos: su correo sale sólo en la solicitud
  // que él mismo mandó (ya cerrada), no en la ficha.
  await expect(ficha.locator("#f-cuenta")).not.toContainText(`ana@${slug}.example`);
  expect(await graves(page, "[data-ficha-cliente]")).toEqual([]);

  await ficha.locator("[data-volver]").click();
  await expect(page.locator("[data-consola-hoy]")).toBeVisible();
  // «Atrás» del navegador vuelve a la ficha.
  await page.goBack();
  await expect(ficha).toBeVisible();

  // Desde Clientes, tocar el nombre abre la ficha y «Volver» regresa a Clientes.
  await page.locator("[data-menu='clientes']").click();
  await expect(page.locator("[data-consola-clientes]")).toBeVisible();
  // (Con muchos clientes, lo que se busca en la barra y coincide con varios
  // llega a Clientes ya filtrado.)
  await page.goto(`/plataforma?ver=clientes&buscar=${slug}`);
  await page.locator(`[data-consola-clientes] [data-abrir-ficha="${slug}"]`).click();
  await expect(ficha.locator("[data-volver]")).toHaveText("← Volver a Clientes");
  await ficha.locator("[data-volver]").click();
  await expect(page.locator("[data-consola-clientes]")).toBeVisible();
});

test("C · el menú por el trabajo: Sistema, Ajustes sin secretos e Informe", async ({ page, request }) => {
  const op = await entrarConCuenta(request, OPERADORA);
  await sesionDeCuenta(page, op);
  await page.goto("/plataforma?ver=sistema");
  await expect(page.locator("[data-consola-sistema] #s-disponible")).toBeVisible();
  await expect(page.locator("[data-consola-sistema]")).toContainText("Respaldo nocturno");

  await page.locator("[data-menu='ajustes']").click();
  const ajustes = page.locator("[data-consola-ajustes]");
  await expect(ajustes.locator("[data-ajuste='ALTAS_POR_DIA']")).toBeVisible();
  await expect(ajustes.locator("[data-ajuste='COBRANZA_AUTOMATICA']")).toContainText("apagado");
  await expect(ajustes.locator("[data-ajuste='JWT_SECRET']")).toHaveCount(0);
  // Sólo lectura: ni un campo que escriba.
  await expect(ajustes.locator("input, select, textarea")).toHaveCount(0);
  expect(await graves(page, "[data-consola-ajustes]")).toEqual([]);

  await page.locator("[data-menu='informe']").click();
  await expect(page.getByRole("heading", { level: 1, name: "¿Cómo va el negocio y a quién llamo primero?" })).toBeVisible();
  await expect(page.locator("#c-titular")).toBeVisible();
  await expect(page.getByLabel("Periodo")).toBeVisible();
});

test("D · quien no opera la plataforma no ve la consola", async ({ page, request }) => {
  for (const ruta of ["/api/plataforma/pendientes", "/api/plataforma/ajustes", `/api/plataforma/clientes/${slug}/ficha`])
    expect((await request.get(ruta, { headers: cabecera(duenia) })).status()).toBe(403);
  await sesionDeCuenta(page, duenia);
  await page.goto("/plataforma");
  await expect(page).not.toHaveURL(/\/plataforma/);
  await expect(page.locator("[data-consola-hoy]")).toHaveCount(0);
});
