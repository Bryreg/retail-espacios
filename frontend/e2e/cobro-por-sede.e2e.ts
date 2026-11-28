/**
 * El cobro por sede (2026-11-27), de punta a punta, contra el SEXTO servidor
 * (`servidor.mjs` con `E2E_SEDES=1`: `COBRO_POR_SEDE=1`, los dos precios y
 * Wompi simulado). Los demás recorridos siguen con la regla apagada.
 *
 * Lo que fija:
 * · el dueño arma un contrato en una sede que no está en el plan: la línea
 *   dice los dos precios; «Guardar contrato» abre «Agregar la sede … a tu
 *   plan» con el día de hoy escrito; nada se guarda;
 * · «Pagar en línea» abre el pago en OTRA pestaña; con el evento firmado la
 *   sede queda en el plan, el diálogo lo dice y lo armado sigue: se guarda;
 * · «Sedes de tu plan» en Ajustes › Cuenta;
 * · el administrador ve a quién pedírselo y el trabajador nada de plata;
 * · la consola: «Sedes del plan» del cliente, «Contar ahora» y la cuenta
 *   propuesta con su detalle;
 * · axe sin violaciones graves en lo nuevo.
 */
import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  OPERADORA, SECRETO_DE_EVENTOS_E2E, SLUG_SEDES, URL_SEDES, cabecera, entrarConCuenta, fundar, hoyEnColombia, invitar,
  plano, sesionDeCuenta, slugUnico, venderEntera, type Mueble, type SesionDeCuenta,
} from "./sembrar";

test.use({ baseURL: URL_SEDES });

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const punta = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: "Punta de góndola",
  cx, cz: 3, rotY: 0, w: 1.6, d: 1.0, h: 1.8, color: "#818cf8",
});

async function graves(page: Page, zona: string) {
  const r = await new AxeBuilder({ page }).include(zona).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
}

function evento(referencia: string, centavos: number, transaccion: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const tx = { id: transaccion, amount_in_cents: centavos, reference: referencia, currency: "COP",
    payment_method_type: "CARD", status: "APPROVED" };
  const checksum = createHash("sha256").update(`${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${SECRETO_DE_EVENTOS_E2E}`).digest("hex");
  return { event: "transaction.updated", data: { transaction: tx }, environment: "test",
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum }, timestamp };
}

async function armarContrato(page: Page, espacio: string, proveedor: string, precio: string) {
  await page.goto("/contratos");
  await page.getByRole("button", { name: new RegExp(`^${espacio}`) }).first().click();
  await page.getByLabel(`Precio total de ${espacio}`).fill(precio);
  await page.getByLabel("Proveedor").fill(proveedor);
}

test("cobro por sede: pagar una sede sin perder lo armado, quién ve qué, «Sedes de tu plan» y la consola", async ({ page, request, browser }, info) => {
  test.setTimeout(240_000);
  // El reintento usa el otro código de `WOMPI_PRUEBAS_PARA` (el primero ya existe).
  const slug = info.retry ? `${SLUG_SEDES}2` : SLUG_SEDES;
  const duenia = await fundar(request, slug, `Supermercado La Despensa ${slug}`, `dueno@${slug}.example`);
  await plano(request, duenia, "NORTE", [punta("NORTE", "PUN-01", 3)]);
  await plano(request, duenia, "SUR", [punta("SUR", "PUN-01", 3)]);
  // La operadora activa el plan con NORTE (la sede desde la que se activa).
  const operadora = await entrarConCuenta(request, OPERADORA);
  const act = await request.post(`/api/plataforma/clientes/${slug}/plan/activar`, { headers: cabecera(operadora), data: {
    referencia_pago: "TRF-E2E-1", sede: "NORTE",
    suscripcion: { modo: "manual", valor_cop: 490000, unidad: "sede_mes", cantidad: 1 } } });
  expect(act.status(), await act.text()).toBe(200);
  await venderEntera(request, duenia, "NORTE", "NORTE-PUN-01", { proveedor: "Lácteos del Norte", valor: 900000 });
  const comercial = async () => (await request.get("/api/spaces/comercial", { headers: cabecera(duenia) })).json();

  // Lo que dice la pantalla, con el día de hoy (el mes calendario y el 15).
  const [, mes, dia] = hoyEnColombia().split("-").map(Number);
  const mitad = dia > 15;
  const enLinea = mitad ? "$ 253.500" : "$ 507.000";
  const transf = mitad ? "$ 245.000" : "$ 490.000";

  // ── 1. El dueño en SUR: la línea y «Agregar la sede SUR a tu plan» ─────
  await sesionDeCuenta(page, duenia, "SUR");
  let checkout = "";
  await page.context().route("https://checkout.wompi.co/**", async (ruta) => {
    checkout = ruta.request().url();
    await ruta.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><html lang=\"es\"><title>Wompi de prueba</title><p>Wompi de prueba</p></html>" });
  });
  await armarContrato(page, "PUN-01", "Lácteos del Valle", "1800000");
  const linea = page.locator('[data-sede-sin-pagar="SUR"]');
  await expect(linea).toContainText("SUR no está en tu plan");
  await expect(linea).toContainText("$ 507.000 al mes en línea o $ 490.000 por transferencia");
  expect(await graves(page, '[data-sede-sin-pagar="SUR"]')).toEqual([]);
  await expect(page.getByLabel("Sede", { exact: true }).locator("xpath=..").locator("[data-rotulo-sin-pagar]")).toHaveText("Sin pagar");

  await page.getByRole("button", { name: "Guardar contrato" }).click();
  const dialogo = page.locator('[data-agregar-sede="SUR"]');
  await expect(dialogo.locator("h2")).toHaveText("Agregar la sede SUR a tu plan");
  await expect(dialogo).toContainText(`Hasta el 15 de ${MESES[mes - 1]} se paga el mes completo; desde el 16, la mitad.`);
  await expect(dialogo).toContainText(`Hoy es ${dia} de ${MESES[mes - 1]}`);
  await expect(dialogo.locator('[data-forma="en_linea"]')).toContainText(`${enLinea} por SUR, este mes`);
  await expect(dialogo.locator('[data-forma="transferencia"]')).toContainText(`${transf} por SUR, este mes`);
  expect(await graves(page, '[data-agregar-sede="SUR"]')).toEqual([]);
  expect((await comercial())["SUR-PUN-01"]).toBeUndefined();

  // ── 2. «Pagar en línea»: otra pestaña; el evento; la sede queda ─────────
  const [pestana] = await Promise.all([
    page.context().waitForEvent("page"),
    dialogo.getByRole("button", { name: "Pagar en línea" }).click(),
  ]);
  await expect.poll(() => checkout).toContain("checkout.wompi.co");
  const q = new URL(checkout).searchParams;
  expect(q.get("amount-in-cents")).toBe(String(Number(enLinea.replace(/\D/g, "")) * 100));
  await expect(dialogo.locator("[data-esperando-pago]")).toBeVisible();
  const r = await request.post("/api/pagos/wompi/eventos", { data: evento(q.get("reference") ?? "", Number(q.get("amount-in-cents")), "tx-e2e-sede-1") });
  expect(r.status()).toBe(200);
  await pestana.close();
  await expect(dialogo.locator("[data-sede-en-el-plan]")).toBeVisible({ timeout: 20_000 });
  await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(dialogo).toHaveCount(0);
  // Lo armado sigue ahí, y ahora se guarda.
  await expect(page.getByLabel("Proveedor")).toHaveValue("Lácteos del Valle");
  await page.getByRole("button", { name: "Guardar contrato" }).click();
  await expect(page.locator("[data-que-pasa-ahora]")).toBeVisible();
  await expect.poll(async () => (await comercial())["SUR-PUN-01"]?.supplierName).toBe("Lácteos del Valle");

  // ── 3. «Sedes de tu plan» ────────────────────────────────────────────────
  await plano(request, duenia, "ESTE", [punta("ESTE", "PUN-01", 3)]);
  await page.goto("/");
  await page.locator(".menu-lateral [data-entrada=cuenta]").click();
  const bloque = page.locator("[data-sedes-de-tu-plan]");
  await expect(bloque.locator('[data-sede-del-plan="NORTE"]')).toContainText("En tu plan");
  await expect(bloque.locator('[data-sede-del-plan="SUR"]')).toContainText(mitad ? "con el 50 %" : "agregada el");
  await expect(bloque.locator('[data-sede-del-plan="ESTE"]')).toContainText("Sin pagar");
  await expect(bloque.locator("[data-proxima-cuenta]")).toContainText("2 sedes en uso × $ 490.000");
  await expect(bloque.locator("[data-planogramas-se-cobran]")).toContainText("planograma publicado");
  expect(await graves(page, "[data-sedes-de-tu-plan]")).toEqual([]);

  // ── 4. El administrador y el trabajador en ESTE: sin montos ─────────────
  await invitar(request, duenia, `beto@${slug}.example`, "admin");
  await invitar(request, duenia, `tito@${slug}.example`, "worker");
  const beto: SesionDeCuenta = await entrarConCuenta(request, `beto@${slug}.example`, slug);
  const tito: SesionDeCuenta = await entrarConCuenta(request, `tito@${slug}.example`, slug);
  const admin = await (await browser.newContext({ baseURL: URL_SEDES, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } })).newPage();
  await sesionDeCuenta(admin, beto, "ESTE");
  await admin.goto("/");
  const inicioAdmin = admin.locator('[data-sede-sin-pagar-inicio="ESTE"]');
  await expect(inicioAdmin).toContainText(`el dueño del supermercado tiene que agregarla al plan`);
  await expect(inicioAdmin).not.toContainText("$");
  await armarContrato(admin, "PUN-01", "Otro Proveedor", "500000");
  await admin.getByRole("button", { name: "Guardar contrato" }).click();
  const dAdmin = admin.locator('[data-agregar-sede="ESTE"]');
  await expect(dAdmin.locator("h2")).toHaveText("ESTE no está en el plan");
  await expect(dAdmin.locator("[data-pedirselo]")).toContainText("el dueño del supermercado");
  await expect(dAdmin).not.toContainText("$");
  await expect(dAdmin.getByRole("button", { name: "Pagar en línea" })).toHaveCount(0);
  expect(await graves(admin, '[data-agregar-sede="ESTE"]')).toEqual([]);
  await admin.context().close();

  const trab = await (await browser.newContext({ baseURL: URL_SEDES, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } })).newPage();
  await sesionDeCuenta(trab, tito, "ESTE");
  await trab.goto("/");
  const inicioTrab = trab.locator('[data-sede-sin-pagar-inicio="ESTE"]');
  await expect(inicioTrab).toContainText("pídeselo a quien administra");
  await expect(inicioTrab).not.toContainText("$");
  await expect(inicioTrab.getByRole("button")).toHaveCount(0);
  const suyo = await (await request.get("/api/clientes/mi-plan/sedes", { headers: cabecera(tito) })).json();
  expect(JSON.stringify(suyo)).not.toMatch(/_cop|agregar|proxima/);
  expect(await graves(trab, '[data-sede-sin-pagar-inicio="ESTE"]')).toEqual([]);
  await trab.context().close();

  // ── 5. La consola: «Sedes del plan» y la cuenta propuesta ───────────────
  const consola = await (await browser.newContext({ baseURL: URL_SEDES, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } })).newPage();
  await sesionDeCuenta(consola, operadora);
  await consola.goto("/plataforma");
  await consola.locator("summary", { hasText: "Cobros" }).click();
  await consola.locator(`[data-abrir-sedes="${slug}"]`).click();
  const panel = consola.locator(`[data-sedes-del-plan="${slug}"]`);
  await expect(panel.locator('[data-sede-consola="SUR"]')).toContainText(mitad ? "50 %" : "agregada");
  await expect(panel.locator('[data-sede-consola="ESTE"]')).toContainText("no · dibujada, sin pagar");
  // (De prueba: el cliente figura como que entró a la regla el mes pasado, así
  // la cuenta de este mes se puede contar sin esperar un mes.)
  expect((await request.post(`/api/e2e/cobro-por-sede/${slug}/mes-anterior`)).status()).toBe(200);
  await consola.locator(`[data-abrir-sedes="${slug}"]`).click();
  await consola.locator(`[data-abrir-sedes="${slug}"]`).click();
  await panel.getByRole("button", { name: "Contar ahora" }).click();
  const prop = panel.locator("[data-cuenta-propuesta]");
  await expect(prop).toContainText("Cuenta propuesta");
  await expect(prop).toContainText("NORTE, SUR: 2 sedes en uso × $ 507.000 = $ 1.014.000");
  await expect(prop).toContainText("$ 980.000 por transferencia");
  expect(await graves(consola, `[data-sedes-del-plan="${slug}"]`)).toEqual([]);
  // Y el cliente lo ve en su reporte de transparencia.
  const rep = await (await request.get("/api/clientes/mi-reporte-plataforma", { headers: cabecera(duenia) })).json();
  expect(rep.accesos.lineas.map((l: { accion: string }) => l.accion)).toEqual(expect.arrayContaining(["sedes_contadas", "sedes_del_plan"]));
  await consola.context().close();
});


test("retirar el planograma publicado (deja la sede sin uso) y la sede de ejemplo no se paga ni guarda", async ({ page, request }) => {
  test.setTimeout(180_000);
  const slug = slugUnico("rt");
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  const muro: Mueble = { id: "f-NORTE-INT-01", code: "INT-01", sede: "NORTE", type: "metro", label: "INT-01",
    cx: 2, cz: 2, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8" };
  await plano(request, duenia, "NORTE", [{ ...muro, rentable: false } as Mueble]);
  const operadora = await entrarConCuenta(request, OPERADORA);
  expect((await request.post(`/api/plataforma/clientes/${slug}/plan/activar`, { headers: cabecera(operadora), data: {
    referencia_pago: "TRF-E2E-2", sede: "NORTE", suscripcion: { modo: "manual", valor_cop: 490000, unidad: "sede_mes", cantidad: 1 } } })).status()).toBe(200);
  // Un planograma publicado en NORTE (por la API, como lo deja «Publicar»).
  const d = await (await request.post("/api/planogramas/destinos", { headers: cabecera(duenia),
    data: { sede: "NORTE", nombre: "Lácteos", tipo: "categoria", color: "d1" } })).json();
  const base = { sede: "NORTE", fixture_id: "f-NORTE-INT-01", cara: "A" };
  expect((await request.put("/api/planogramas/borrador", { headers: cabecera(duenia), data: { ...base, version: 0,
    piezas: [{ destino_id: d.id, pb: 4000, vertices: [[0, 0], [0.4, 0], [0.4, 1], [0, 1]] }] } })).status()).toBe(200);
  expect((await request.post("/api/planogramas/publicar", { headers: cabecera(duenia),
    data: { ...base, version: 1, rige_desde: hoyEnColombia() } })).status()).toBe(200);
  const usoDeNorte = async () => ((await (await request.get("/api/clientes/mi-plan/sedes", { headers: cabecera(duenia) })).json())
    .sedes as { sede: string; en_uso?: { planogramas: number } | null }[]).find((x) => x.sede === "NORTE")?.en_uso ?? null;
  expect((await usoDeNorte())?.planogramas).toBe(1);

  // ── «Más» › «Retirar el planograma publicado» ───────────────────────────
  await sesionDeCuenta(page, duenia, "NORTE");
  await page.goto("/plano/caras");
  await page.locator("[data-cara-de-la-lista='INT-01'] [data-abrir-cara]").first().click();
  await expect(page.locator("[data-planificar-cara]")).toBeVisible();
  await page.locator("[data-mas]").click();
  await page.locator("[data-retirar-publicado]").click();
  const dialogo = page.getByRole("dialog", { name: "Retirar el planograma publicado" });
  await expect(dialogo).toContainText("«Sin planograma publicado»");
  await expect(dialogo).toContainText("La guía de montaje de esa versión deja de mostrarse a quien monta.");
  await expect(dialogo).toContainText("se puede volver a publicar");
  await expect(dialogo).toContainText("la sede deja de contarse en la próxima cuenta de cobro");
  expect(await graves(page, "[data-dialogo-retirar]")).toEqual([]);
  await dialogo.locator("[data-confirmar-retirar]").click();
  await expect(dialogo).toHaveCount(0);
  await expect(page.locator("[data-estado-del-planograma]")).not.toContainText("vigente");
  await expect.poll(usoDeNorte).toBeNull();

  // ── La sede de ejemplo: para practicar; no se agrega ni guarda ─────────
  const sedes = await (await request.get("/api/clientes/mi-plan/sedes", { headers: cabecera(duenia) })).json();
  const ejemplo: string = sedes.sede_de_ejemplo;
  expect(ejemplo).toBeTruthy();
  expect(sedes.sedes.map((x: { sede: string }) => x.sede)).not.toContain(ejemplo);
  expect((await request.post("/api/clientes/mi-plan/sedes/solicitud", { headers: cabecera(duenia), data: { sede: ejemplo } })).status()).toBe(409);
  const r = await request.post("/api/planogramas/destinos", { headers: cabecera(duenia), data: { sede: ejemplo, nombre: "X", tipo: "categoria", color: "d1" } });
  expect(r.status()).toBe(402);
  expect((await r.json()).detail).toContain("para practicar");
  const ej = await (await page.context().browser()!.newContext({ baseURL: URL_SEDES, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } })).newPage();
  await sesionDeCuenta(ej, duenia, ejemplo);
  await ej.goto("/contratos");
  const linea = ej.locator("[data-sede-de-ejemplo-sin-guardar]");
  await expect(linea).toContainText("es para practicar");
  await expect(linea).not.toContainText("$");
  expect(await graves(ej, "[data-sede-de-ejemplo-sin-guardar]")).toEqual([]);
  await ej.context().close();
});
