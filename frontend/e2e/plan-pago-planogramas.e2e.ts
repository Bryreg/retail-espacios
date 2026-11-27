/**
 * Los planogramas y la integración con el ERP son del plan pago (decisión del
 * dueño, 2026-11-26), de punta a punta por la pantalla y con lo que queda en
 * la BASE:
 *
 *  · en plan gratis se abre «Distribuir la cara», se agregan destinos y se ve
 *    cómo queda EN PANTALLA, sin un solo pedido de escritura; ni el
 *    autoguardado manda nada ni llueve el diálogo; «Publicar» y «Salir» →
 *    «Activar el plan» abren el diálogo sin perder lo armado;
 *  · un planograma que ya existía (un cliente que bajó a gratis) se ve, con su
 *    versión vigente, y su guía se sigue leyendo;
 *  · la tarjeta «Integraciones» en gratis lo explica, lleva a «Activar el
 *    plan», deja revocar las llaves de antes, y la API contesta 402 salvo
 *    `GET /estado`.
 *
 * Contra el servidor de las cuentas (`E2E_ALTAS=1`) y el de la integración
 * encendida (`E2E_ERP=1`), con un alta y un ingreso de verdad.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  OPERADORA, URL_ALTAS, URL_ERP, cabecera, entrarConCuenta, fundar, hoyEnColombia, plano, sesionDeCuenta, slugUnico,
  type Mueble, type SesionDeCuenta,
} from "./sembrar";

const INTERNO = (sede: string): Mueble => ({
  id: `f-${sede}-INT-01`, code: "INT-01", sede, type: "metro", label: "INT-01", rentable: false,
  cx: 3, cz: 3, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8",
});

async function graves(page: Page, zona: string) {
  const r = await new AxeBuilder({ page }).include(zona).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
}

/** La operadora cambia el plan del cliente (bajar a gratis, o pasar a pago sin cobro). */
async function cambiarPlan(api: APIRequestContext, slug: string, plan: "gratis" | "pago") {
  const op = await entrarConCuenta(api, OPERADORA);
  const r = await api.put(`/api/plataforma/clientes/${slug}/plan`, {
    headers: cabecera(op), data: { plan, motivo: plan === "gratis" ? "Prueba: bajó a gratis" : "Prueba: pasa a pago" },
  });
  expect(r.status(), await r.text()).toBe(200);
}

/** Lo que escribe un planograma, anotado: en gratis no tiene que salir nada. */
function escrituras(page: Page): string[] {
  const vistas: string[] = [];
  page.on("request", (q) => {
    if (q.method() !== "GET" && /\/api\/planogramas\/(borrador|publicar|destinos|ajustes)/.test(q.url())) vistas.push(`${q.method()} ${q.url()}`);
  });
  return vistas;
}

async function abrirLaCara(page: Page) {
  await page.goto("/plano/caras");
  await page.locator("[data-cara-de-la-lista='INT-01'] [data-abrir-cara]").first().click();
  await expect(page.locator("[data-planificar-cara]")).toBeVisible();
}

test.describe("en plan gratis", () => {
  test.use({ baseURL: URL_ALTAS });

  test("el planograma se arma en pantalla; guardar o publicar abre «Activar el plan» y no se pierde lo armado", async ({ page, request }) => {
    test.setTimeout(150_000);
    const slug = slugUnico("pl");
    const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
    await plano(request, duenia, "TIENDA", [INTERNO("TIENDA")]);
    await sesionDeCuenta(page, duenia, "TIENDA");
    const vistas = escrituras(page);

    // ── 1. La cara se abre, con la línea del plan arriba ──────────────────
    await abrirLaCara(page);
    const linea = page.locator("[data-plan-en-planogramas]");
    await expect(linea).toContainText("Puedes armar el planograma y ver cómo queda. Guardar el planograma es del plan pago");
    await expect(linea.getByRole("button", { name: "Activar el plan" })).toBeVisible();
    expect(await graves(page, "[data-plan-en-planogramas]")).toEqual([]);

    // ── 2. Agrega un destino y lo ubica: todo en pantalla ─────────────────
    await page.locator("[data-agregar-destino]").click();
    const form = page.locator("[data-formulario-de-destino]");
    await form.getByLabel("Nombre").fill("Marca propia");
    await form.getByLabel("Cuánto de la cara").fill("40");
    await form.locator("[data-agregar-a-la-cara]").click();
    await expect(form).toHaveCount(0);
    const pieza = page.locator("[data-destino-de-la-lista]").filter({ hasText: "Marca propia" });
    await expect(pieza).toHaveAttribute("data-estado", "sin_ubicar");
    await page.locator("[data-acomodar]").click();
    await expect(pieza).toHaveAttribute("data-estado", "ubicada");
    await expect(page.locator("[data-se-guarda]")).toHaveText("en pantalla: guardarlo es del plan pago");
    expect(vistas).toEqual([]);

    // ── 3. «Publicar» abre «Activar el plan»; nada sale ───────────────────
    await page.locator("[data-publicar]").click();
    const dialogo = page.locator("[data-activar-plan]");
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText("planogramas");
    await expect(dialogo).toContainText("Lo que armaste sigue en pantalla");
    expect(await graves(page, "[data-activar-plan]")).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialogo).toHaveCount(0);
    await expect(pieza).toHaveAttribute("data-estado", "ubicada");

    // ── 4. Quieta más que el autoguardado (20 s): ni un pedido, ni el diálogo ─
    await page.waitForTimeout(22_000);
    expect(vistas).toEqual([]);
    await expect(dialogo).toHaveCount(0);

    // ── 5. «Salir» pregunta; «Activar el plan» abre el diálogo y se queda ─
    await page.locator("[data-salir]").click();
    const pregunta = page.getByRole("dialog", { name: "¿Salir de esta cara?" });
    await expect(pregunta).toContainText("guardar el planograma es del plan pago");
    await pregunta.getByRole("button", { name: "Activar el plan" }).click();
    await expect(dialogo).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-planificar-cara]")).toBeVisible();
    await expect(pieza).toHaveAttribute("data-estado", "ubicada");
    expect(vistas).toEqual([]);

    // En la base no quedó nada: ni destino ni borrador.
    const cara = await (await request.get("/api/planogramas/cara", {
      headers: cabecera(duenia), params: { sede: "TIENDA", fixture_id: "f-TIENDA-INT-01", cara: "A" },
    })).json();
    expect(cara.planograma.version).toBe(0);
    expect(await (await request.get("/api/planogramas/destinos", { headers: cabecera(duenia), params: { sede: "TIENDA" } })).json()).toEqual([]);

    // ── 6. Ya con el plan activo, el mismo «Publicar» sube el destino y el borrador ─
    // (La pantalla todavía cree que es gratis: vuelve a preguntar y sigue.)
    await cambiarPlan(request, slug, "pago");
    await page.locator("[data-publicar]").click();
    const publicar = page.locator("[data-publicar-version]");
    await expect(publicar).toBeVisible();
    await expect(dialogo).toHaveCount(0);
    await publicar.locator("[data-confirmar-publicar]").click();
    await expect(page.locator("[data-exito]")).toContainText("la versión 1 quedó publicada");
    const publicada = await (await request.get("/api/planogramas/cara", {
      headers: cabecera(duenia), params: { sede: "TIENDA", fixture_id: "f-TIENDA-INT-01", cara: "A" },
    })).json();
    expect(publicada.planograma.vigente.numero).toBe(1);
    expect(publicada.planograma.vigente.piezas.map((x: { destino: { nombre: string } }) => x.destino.nombre)).toEqual(["Marca propia"]);
  });

  test("un planograma que ya existía se ve al bajar a gratis, con su guía; el trabajador no ve plata", async ({ page, request }) => {
    test.setTimeout(120_000);
    const slug = slugUnico("pv");
    const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
    await plano(request, duenia, "TIENDA", [INTERNO("TIENDA")]);
    await cambiarPlan(request, slug, "pago");
    const h = { headers: cabecera(duenia) };
    const destino = await (await request.post("/api/planogramas/destinos", {
      ...h, data: { sede: "TIENDA", nombre: "Lácteos", tipo: "categoria", color: "d1" } })).json();
    const caraIn = { sede: "TIENDA", fixture_id: "f-TIENDA-INT-01", cara: "A" };
    const b = await request.put("/api/planogramas/borrador", { ...h, data: { ...caraIn, version: 0,
      piezas: [{ destino_id: destino.id, pb: 5000, vertices: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]] }] } });
    expect(b.status(), await b.text()).toBe(200);
    const p = await request.post("/api/planogramas/publicar", { ...h, data: { ...caraIn, version: 1, rige_desde: hoyEnColombia() } });
    expect(p.status(), await p.text()).toBe(200);
    const versionId = (await p.json()).planograma.vigente.id;
    await cambiarPlan(request, slug, "gratis");

    // Se ve: la versión vigente y su pieza, con la línea del plan.
    await sesionDeCuenta(page, duenia, "TIENDA");
    await abrirLaCara(page);
    await expect(page.locator("[data-estado-del-planograma]")).toContainText("Versión 1 · vigente");
    await expect(page.locator("[data-destino-de-la-lista]").filter({ hasText: "Lácteos" })).toHaveAttribute("data-estado", "ubicada");
    await expect(page.locator("[data-plan-en-planogramas]")).toBeVisible();
    // Y su guía se sigue leyendo (sesión y enlace sin contraseña).
    expect((await request.get("/api/guia", { ...h, params: { version: versionId } })).status()).toBe(200);
    const enlace = await request.post("/api/planogramas/guia/enlace", { ...h, data: { version_id: versionId } });
    expect(enlace.status()).toBe(200);
    // Guardar, no.
    const r = await request.put("/api/planogramas/borrador", { ...h, data: { ...caraIn, version: 1, piezas: [] } });
    expect(r.status()).toBe(402);
    expect(r.headers()["x-plan"]).toBe("gratis");

    // El trabajador: el mismo 402, sin un monto.
    const { invitar } = await import("./sembrar");
    await invitar(request, duenia, `tito@${slug}.example`, "worker");
    const tito: SesionDeCuenta = await entrarConCuenta(request, `tito@${slug}.example`, slug);
    const suyo = await request.put("/api/planogramas/borrador", { headers: cabecera(tito), data: { ...caraIn, version: 1, piezas: [] } });
    expect(suyo.status()).toBe(402);
    expect(await suyo.text()).not.toMatch(/\$\s?\d/);
    expect(await (await request.get("/api/clientes/mi-plan", { headers: cabecera(tito) })).json())
      .toEqual({ plan: "gratis", duena: false, sede_de_ejemplo: "EJEMPLO" });
  });
});

test.describe("la integración con el ERP en plan gratis", () => {
  test.use({ baseURL: URL_ERP });

  test("la tarjeta lo explica y lleva a «Activar el plan»; las llaves de antes se revocan y la API contesta 402 salvo /estado", async ({ page, request }) => {
    test.setTimeout(120_000);
    const slug = slugUnico("ig");
    const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);   // nace en pago (E2E_ERP)
    await plano(request, duenia, "TIENDA", [INTERNO("TIENDA")]);
    const generada = await request.post("/api/integracion/app/llaves", { headers: cabecera(duenia), data: { nombre: "ERP de pruebas" } });
    expect(generada.status()).toBe(200);
    const { llave } = await generada.json();
    await cambiarPlan(request, slug, "gratis");

    // La API, como la ve quien prueba en Postman.
    const erp = { Authorization: `Bearer ${llave}` };
    const estado = await request.get("/api/integracion/v1/estado", { headers: erp });
    expect(estado.status()).toBe(200);
    expect(await estado.json()).toMatchObject({ plan: "gratis", integracion_activa: false });
    const sedes = await request.get("/api/integracion/v1/sedes", { headers: erp });
    expect(sedes.status()).toBe(402);
    expect((await sedes.json()).detail).toMatch(/^La integración es del plan pago/);

    // La tarjeta.
    await sesionDeCuenta(page, duenia, "TIENDA");
    await page.goto("/");
    await page.getByRole("button", { name: "Cuenta y suscripción" }).first().click();
    const tarjeta = page.locator("[data-integraciones]");
    await expect(tarjeta.locator("[data-estado-conexion]")).toHaveText("Del plan pago");
    await expect(tarjeta.locator("[data-integracion-plan-gratis]")).toContainText("La integración con el ERP es del plan pago, sin costo aparte.");
    await expect(tarjeta.locator("[data-integracion-plan-gratis]")).toContainText("Tus llaves no se borraron");
    await expect(tarjeta.getByRole("button", { name: "Generar una llave" })).toHaveCount(0);
    await expect(tarjeta.locator('[data-llave="ERP de pruebas"]')).toBeVisible();
    expect(await graves(page, "[data-integraciones]")).toEqual([]);
    await tarjeta.locator("[data-activar-desde-integraciones]").click();
    const dialogo = page.locator("[data-activar-plan]");
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText("integración con el ERP");
    await page.keyboard.press("Escape");
    await expect(dialogo).toHaveCount(0);

    // Revocar sigue andando.
    page.once("dialog", (d) => void d.accept());
    await tarjeta.getByRole("button", { name: "Revocar la llave ERP de pruebas" }).click();
    await expect(tarjeta.locator('[data-llave="ERP de pruebas"]')).toHaveCount(0);
    expect((await request.get("/api/integracion/v1/estado", { headers: erp })).status()).toBe(401);
  });
});
