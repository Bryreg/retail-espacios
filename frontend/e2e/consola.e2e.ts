/**
 * La consola de RECABRA por tareas (2026-11-24), de punta a punta.
 *
 *   A · «Hoy» es la entrada: el pedido de activación está ahí y se resuelve ahí.
 *   B · La ficha de un cliente: se busca en la barra y se abre en un paso; tiene
 *       lo que se le contesta a quien llama, y «← Volver» lleva a donde se estaba.
 *   C · El menú por el trabajo: Clientes, Sistema, Ajustes (sólo lectura, sin
 *       secretos) e Informe de cartera.
 *   D · Quien no opera la plataforma no ve la consola.
 *   E · La asesoría (2026-11-25): la pestaña con la cola y la sesión de cada
 *       cliente; en la ficha, «Para asesorarlo» sin abrir su base, y «Leer sus
 *       hallazgos» deja la línea «detalle» en SU reporte (la misma de la
 *       sesión); el botón nuevo abre la sesión.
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
  expect(secciones).toEqual(["h-fallas", "h-activar", "h-pagos", "h-llamar", "h-datos", "h-altas", "h-sin-uso"]);
  // «A quién llamar» no lee las cifras de todos al entrar: lo pide un botón.
  await expect(page.locator("[data-hoy='h-llamar'] [data-armar-llamadas]")).toBeVisible();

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
  // Las cuatro preguntas son estados: la palabra, su forma y su tono (2026-11-25).
  const contratos = ficha.locator("[data-ficha-resumen] [data-pregunta='contratos']");
  await expect(contratos).toContainText("¿Puede hacer contratos?");
  await expect(contratos).toHaveAttribute("data-tono", "bien");
  await expect(contratos.locator(".plat-estado b")).toHaveText("Sí");
  await expect(ficha.locator("[data-ficha-resumen] [data-pregunta]")).toHaveCount(4);
  await expect(ficha.locator("[data-ficha-resumen] [data-pregunta='entrar']")).toContainText("Tienen acceso 1 dueño");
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
  // Disco, servicio y bases como medidor y estados, con su palabra (2026-11-25).
  await expect(page.locator("[data-sistema='disco'] svg[role='img']")).toBeVisible();
  await expect(page.locator("[data-sistema='bases'] .plat-estado b")).toHaveText("Todas responden");
  expect(await graves(page, "[data-consola-sistema]")).toEqual([]);

  // Cobros y planes: cuánto se debe y con cuánto atraso, arriba de todo.
  await page.locator("[data-menu='cobros']").click();
  await expect(page.locator("[data-cobros-vistazo] [data-cobros-antiguedad] .plat-frase")).toBeVisible();
  await expect(page.locator("[data-cobros-vistazo] [data-cobros-planes] svg[role='img']")).toBeVisible();
  expect(await graves(page, "[data-cobros-vistazo]")).toEqual([]);

  await page.locator("[data-menu='ajustes']").click();
  const ajustes = page.locator("[data-consola-ajustes]");
  await expect(ajustes.locator("[data-ajuste='ALTAS_POR_DIA']")).toBeVisible();
  await expect(ajustes.locator("[data-ajuste='COBRANZA_AUTOMATICA']")).toContainText("apagado");
  await expect(ajustes.locator("[data-ajuste='JWT_SECRET']")).toHaveCount(0);
  // Sólo lectura: ni un campo que escriba.
  await expect(ajustes.locator("input, select, textarea")).toHaveCount(0);
  expect(await graves(page, "[data-consola-ajustes]")).toEqual([]);

  await page.locator("[data-menu='informe']").click();
  await expect(page.getByRole("heading", { level: 1, name: "¿Cómo va el negocio?" })).toBeVisible();
  await expect(page.locator("#c-titular")).toBeVisible();
  await expect(page.getByLabel("Periodo")).toBeVisible();
});

test("E · la asesoría: la pestaña, «Para asesorarlo» en la ficha y la sesión desde su botón", async ({ page, request }) => {
  const op = await entrarConCuenta(request, OPERADORA);
  const accionesDetalle = async () => {
    const r = await request.get(`/api/plataforma/clientes/${slug}/reporte?meses=1`, { headers: cabecera(op) });
    expect(r.ok()).toBeTruthy();
    const cuerpo = await r.json();
    return (cuerpo.accesos.lineas as Array<{ accion: string }>).filter((l) => l.accion === "detalle").length;
  };
  await sesionDeCuenta(page, op);

  // La pestaña: la cola (con su amarillo en la llamada #1) y la sesión de cada cliente.
  await page.goto("/plataforma?ver=asesoria");
  await expect(page.locator("[data-menu='asesoria']")).toHaveAttribute("aria-current", "page");
  const asesoria = page.locator("[data-consola-asesoria]");
  await expect(asesoria.locator("#a-cola .plat-fila-cli").first()).toBeVisible({ timeout: 30_000 });
  await expect(asesoria.locator("#a-cola .btn-principal")).toHaveCount(1);
  await expect(asesoria.locator("[data-sesion-de]").first()).toBeVisible();
  const busca = asesoria.getByLabel("Buscar un cliente");
  if (await busca.count()) await busca.fill(slug);
  const fila = asesoria.locator(`[data-sesion-de="${slug}"]`);
  await expect(fila.getByRole("button", { name: "Sesión" })).toBeVisible();
  await expect(fila.getByRole("button", { name: "Informe" })).toBeVisible();
  expect(await graves(page, "[data-consola-asesoria]")).toEqual([]);

  // La ficha: «Para asesorarlo» se dibuja sin abrir su base.
  const antes = await accionesDetalle();
  await fila.locator(`[data-abrir-ficha="${slug}"]`).click();
  const bloque = page.locator(`[data-ficha-cliente="${slug}"] [data-para-asesorarlo]`);
  await expect(bloque.locator("[data-asesorarlo='donde']")).toBeVisible();
  await expect(bloque.locator("[data-asesorarlo='cola']")).toContainText("Puesto");
  await expect(bloque.locator("[data-asesorarlo='ultima']")).toBeVisible();
  expect(await accionesDetalle()).toBe(antes);
  expect(await graves(page, "[data-para-asesorarlo]")).toEqual([]);

  // «Leer sus hallazgos» abre su base por el endpoint de la sesión y deja «detalle».
  await bloque.getByRole("button", { name: "Leer sus hallazgos" }).click();
  await expect(bloque.locator("[data-hallazgos]")).toBeVisible();
  await expect(bloque.locator("[data-hallazgos]")).toContainText("Lo que vence:");
  // Lo que deja de ganar: la cifra y su desglose, con la línea de cómo se calcula.
  await expect(bloque.locator("[data-hallazgos] [data-deja-de-ganar]")).toContainText("Lo que deja de ganar al mes");
  await expect(bloque.locator("[data-hallazgos] [data-deja-de-ganar]")).toContainText("Cómo se calcula");
  // Cómo opera su tienda (2026-11-25): con el mismo botón, en conteos y sin un correo.
  const resumen = bloque.locator("[data-operacion-resumen]");
  await expect(resumen.locator("[data-lectura='montajes']")).toContainText("Montajes:");
  await expect(resumen.locator("[data-lectura='equipo']")).toContainText("Su equipo:");
  await expect(resumen).not.toContainText("@");
  expect(await graves(page, "[data-para-asesorarlo]")).toEqual([]);
  expect(await accionesDetalle()).toBe(antes + 1);

  // El botón nuevo abre la sesión de asesoría de ESE cliente.
  await bloque.locator(`[data-abrir-sesion="${slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/plataforma/clientes/${slug}\\?periodo=`));
  await expect(page.locator("#s-cap1")).toBeVisible();
  await page.getByRole("button", { name: "Asesoría" }).click();
  await expect(page.locator("[data-consola-asesoria]")).toBeVisible();

  // El registro de RECABRA (2026-11-25): lo ve el operador, en el reporte en
  // modo operador; el dueño, no.
  await page.goto(`/plataforma/reporte/${slug}`);
  const registro = page.locator("[data-registro-recabra]");
  await expect(registro).toBeVisible();
  await expect(registro.locator("[data-por-operador]")).toContainText("acceso");
  await expect(registro).toContainText("Vio el detalle de tus espacios y contratos");
  expect(await graves(page, "[data-registro-recabra]")).toEqual([]);
  const delDueno = await request.get("/api/clientes/mi-reporte-plataforma?meses=1", { headers: cabecera(duenia) });
  expect(delDueno.ok()).toBeTruthy();
  expect(Object.keys(await delDueno.json())).not.toContain("accesos");
});

test("D · quien no opera la plataforma no ve la consola", async ({ page, request }) => {
  for (const ruta of ["/api/plataforma/pendientes", "/api/plataforma/ajustes", `/api/plataforma/clientes/${slug}/ficha`,
    `/api/plataforma/clientes/${slug}/operacion`, `/api/plataforma/clientes/${slug}/reporte`])
    expect((await request.get(ruta, { headers: cabecera(duenia) })).status()).toBe(403);
  await sesionDeCuenta(page, duenia);
  await page.goto("/plataforma");
  await expect(page).not.toHaveURL(/\/plataforma/);
  await expect(page.locator("[data-consola-hoy]")).toHaveCount(0);
});
