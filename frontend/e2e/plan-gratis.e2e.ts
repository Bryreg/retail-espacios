/**
 * El plan gratis que pasa a pago al querer hacer contratos (2026-11-23), de
 * punta a punta por la pantalla y con lo que queda en la BASE.
 *
 * Un supermercado que se funda por el alta nace en plan gratis, con una sede de
 * ejemplo. Arma un contrato y ve el total; al guardar se abre «Activar el
 * plan» —sin perder lo armado—; el dueño pide la activación; la operadora la ve
 * en su consola y activa el plan; el mismo contrato, ahora sí, se guarda. Y
 * quién ve qué: el dueño, cómo se paga; un administrador, a quién pedírselo; el
 * trabajador, nunca plata.
 *
 * Va contra el servidor de las cuentas (`servidor.mjs` con `E2E_ALTAS=1`): el
 * alta y el ingreso de verdad, con un verificador de identidad de prueba.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  OPERADORA, TRANSFERENCIA, URL_ALTAS, cabecera, entrarConCuenta, fundar, hoyEnColombia, invitar, plano,
  sesionDeCuenta, slugUnico, type Mueble, type SesionDeCuenta,
} from "./sembrar";

test.use({ baseURL: URL_ALTAS });

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** «23 nov 2026», como lo dice la pantalla. */
const hoyCorto = () => {
  const [a, m, d] = hoyEnColombia().split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${a}`;
};

const punta = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: "Punta de góndola",
  cx, cz: 3, rotY: 0, w: 1.6, d: 1.0, h: 1.8, color: "#818cf8",
});

async function graves(page: Page, zona: string) {
  const r = await new AxeBuilder({ page }).include(zona).analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`);
}

/** Arma un contrato de la punta en Contratos, sin guardarlo. Con `precio`,
 *  lo escribe (sin tarifa de referencia el precio va en «Total»); sin él,
 *  queda el de la tarifa de la sede, que ya viene puesto. */
async function armarContrato(page: Page, espacio: string, proveedor: string, precio?: string) {
  await page.goto("/contratos");
  await page.getByRole("button", { name: new RegExp(`^${espacio}`) }).first().click();
  if (precio) await page.getByLabel(`Precio total de ${espacio}`).fill(precio);
  await page.getByLabel("Proveedor").fill(proveedor);
}

test("un supermercado nuevo: sede de ejemplo → arma un contrato → «Activar el plan» → solicitud → la consola activa → guarda", async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  const slug = slugUnico("pg");
  const correo = `ana@${slug}.example`;
  const duenia = await fundar(request, slug, `Mercado ${slug}`, correo);
  // Su primera sede propia, dibujada en plan gratis (el plano es gratis).
  await plano(request, duenia, "TIENDA", [punta("TIENDA", "PUN-01", 3), punta("TIENDA", "PUN-02", 7)]);
  await sesionDeCuenta(page, duenia, "EJEMPLO");

  // ── 1. El Inicio dice dónde está: plan gratis y sede de ejemplo ──────────
  await page.goto("/");
  await expect(page.locator("[data-franja-ejemplo]")).toContainText("Esta sede es de ejemplo");
  await expect(page.locator("[data-franja-ejemplo]")).toContainText("No manda correos");
  await expect(page.locator("[data-plan-en-el-inicio]")).toContainText("Plan gratis");
  await expect(page.locator("[data-rol-y-plan]")).toHaveText("Dueño · Plan gratis");
  // La sede de ejemplo trae contratos: las cifras del Inicio no están en cero.
  await expect(page.locator('[data-cifra-inicio="Contratos activos"]')).toContainText(/Contratos activos\s*[1-9]/);
  await expect(page.locator('[data-cifra-inicio="Por vencer (30 días)"]')).toContainText(/Por vencer \(30 días\)\s*2/);
  expect(await graves(page, "[data-franja-ejemplo]")).toEqual([]);
  expect(await graves(page, "[data-plan-en-el-inicio]")).toEqual([]);

  // ── 2. En su sede, arma un contrato y ve el total ───────────────────────
  await page.getByLabel("Sede", { exact: true }).selectOption("TIENDA");
  await expect(page.locator("[data-franja-ejemplo]")).toHaveCount(0);
  await armarContrato(page, "PUN-01", "Proveedor Propio", "1800000");
  await expect(page.locator(".pie-contrato")).toContainText("1.800.000");

  // ── 2b. Mientras arma el contrato, la pantalla ya le dice que guardarlo es
  //        del plan pago, y lo lleva a «Planes y precio» sin perder lo armado ──
  const enContratos = page.locator("[data-plan-en-contratos]");
  await expect(enContratos).toContainText("Para guardarlo hace falta el plan pago");
  expect(await enContratos.innerText()).not.toMatch(/\$\s?\d/);     // el precio no está configurado
  expect(await graves(page, "[data-plan-en-contratos]")).toEqual([]);
  await enContratos.getByRole("button", { name: "Ver planes y precio" }).click();
  await expect(page).toHaveURL(/\/planes$/);
  const modulo = page.locator("[data-planes-y-precio]");
  await expect(modulo.getByRole("heading", { level: 1, name: "Planes y precio" })).toBeVisible();
  await expect(modulo).toHaveAttribute("data-rol", "duenio");
  await expect(modulo.locator("[data-mi-plan]")).toHaveText("Tu plan: Plan gratis");
  await expect(modulo.getByRole("heading", { name: "Plan gratis" })).toBeVisible();
  await expect(modulo.getByRole("heading", { name: "Plan pago" })).toBeVisible();
  await expect(modulo).toContainText("Hacer contratos y reservas con tus proveedores");
  await expect(modulo.locator("[data-precio]")).toHaveAttribute("data-precio", "no");
  expect(await modulo.innerText()).not.toMatch(/\$\s?\d/);          // no se inventa un número
  await expect(modulo).toContainText("aparecen aquí al pedir la activación");
  await expect(modulo.getByRole("button", { name: "Pedir la activación" })).toBeVisible();
  await expect(page.locator('.menu-lateral [data-modulo="planes"]')).toHaveAttribute("aria-current", "page");
  expect(await graves(page, "[data-planes-y-precio]")).toEqual([]);
  // Recargada en frío sigue siendo el módulo (el servidor la reconoce como de la app).
  await page.reload();
  await expect(page.locator("[data-planes-y-precio]").getByRole("heading", { level: 1 })).toBeVisible();
  // Y el contrato sigue como lo dejó (el tablero no se volvió a montar al ir y venir).
  await page.goBack();
  await armarContrato(page, "PUN-01", "Proveedor Propio", "1800000");

  // ── 3. «Guardar contrato» abre «Activar el plan»; nada se guarda ────────
  await page.getByRole("button", { name: "Guardar contrato" }).click();
  const dialogo = page.locator("[data-activar-plan]");
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toHaveAttribute("data-rol", "duenio");
  await expect(dialogo.getByRole("heading", { name: "Activar el plan" })).toBeVisible();
  await expect(dialogo).toContainText("Lo que armaste sigue en pantalla");
  await expect(dialogo).toContainText("Hacer contratos y reservas con tus proveedores");
  // El precio no está configurado: no se inventa un número.
  await expect(dialogo.locator("[data-precio]")).toHaveAttribute("data-precio", "no");
  await expect(dialogo.locator("[data-precio]")).toContainText("RECABRA te escribe con el valor");
  expect(await dialogo.locator("[data-plata]").innerText()).not.toMatch(/\$\s?\d/);
  // Cómo se paga; los datos para transferir, recién al pedir la activación.
  await expect(dialogo).toContainText("Por transferencia");
  await expect(dialogo).toContainText("aparecen aquí al pedir la activación");
  await expect(dialogo.locator("[data-transferencia]")).toHaveCount(0);
  expect(await graves(page, "[data-activar-plan]")).toEqual([]);
  const comercial = async () => (await request.get("/api/spaces/comercial", { headers: cabecera(duenia) })).json();
  expect((await comercial())["TIENDA-PUN-01"]).toBeUndefined();

  // ── 4. «Pedir la activación»: queda dicho, y sin duplicar ───────────────
  await dialogo.getByRole("button", { name: "Pedir la activación" }).click();
  await expect(dialogo.locator("[data-solicitud-enviada]")).toContainText(`Solicitud enviada el ${hoyCorto()}`);
  await expect(dialogo.getByRole("button", { name: "Pedir la activación" })).toHaveCount(0);
  await expect(dialogo.locator("[data-transferencia]")).toHaveText(TRANSFERENCIA);
  expect(await graves(page, "[data-activar-plan]")).toEqual([]);
  // Escape cierra, y lo armado sigue ahí.
  await page.keyboard.press("Escape");
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByLabel("Proveedor")).toHaveValue("Proveedor Propio");
  await expect(page.getByLabel("Precio total de PUN-01")).toHaveValue(/1[.\s]?800[.\s]?000/);
  await expect(page.locator(".pie-contrato")).toContainText("1.800.000");
  // Otra vez «Guardar»: la misma solicitud, sin botón para pedirla de nuevo.
  await page.getByRole("button", { name: "Guardar contrato" }).click();
  await expect(dialogo.locator("[data-solicitud-enviada]")).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Pedir la activación" })).toHaveCount(0);
  await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(dialogo).toHaveCount(0);

  // ── 5. La operadora la ve en su consola y activa el plan ────────────────
  const operadora = await entrarConCuenta(request, OPERADORA);
  expect(operadora.plataforma).toBe(true);
  const consola = await (await browser.newContext({ baseURL: URL_ALTAS, locale: "es-CO", timezoneId: "America/Bogota" })).newPage();
  await sesionDeCuenta(consola, operadora);
  // La entrada de la consola es «Hoy»: el pedido está ahí y se resuelve ahí.
  await consola.goto("/plataforma");
  const hoy = consola.locator("[data-hoy='h-activar']");
  const pedido = hoy.locator(`[data-solicitud="${slug}"]`);
  await expect(pedido).toContainText(correo);
  await pedido.getByRole("button", { name: "Activar plan" }).click();
  const editor = pedido.locator(`[data-activar-plan-consola="${slug}"]`);
  await editor.getByLabel("Referencia del pago").fill("TRF-E2E-0001");
  await editor.getByLabel("Valor al mes (pesos)").fill("1800000");
  await editor.getByRole("button", { name: "Activar plan" }).click();
  await expect(hoy.locator(`[data-solicitud="${slug}"]`)).toHaveCount(0);
  // En «Cobros y planes» ya figura en pago.
  await consola.locator("[data-menu='cobros']").click();
  const cajon = consola.locator("[data-cajon-planes]");
  await expect(cajon.locator(`[data-plan-de="${slug}"] [data-plan]`)).toHaveAttribute("data-plan", "pago");
  await consola.context().close();

  // ── 6. El mismo contrato, ahora sí, se guarda ───────────────────────────
  await page.getByRole("button", { name: "Guardar contrato" }).click();
  await expect(page.locator("[data-que-pasa-ahora]")).toBeVisible();
  await expect(dialogo).toHaveCount(0);
  await expect.poll(async () => (await comercial())["TIENDA-PUN-01"]?.supplierName).toBe("Proveedor Propio");
  expect((await comercial())["TIENDA-PUN-01"]?.negotiatedValue).toBe(1_800_000);
  await expect(page.locator("[data-rol-y-plan]")).toHaveText("Dueño");

  // ── 7. Con el plan activo se ofrece borrar la sede de ejemplo ───────────
  await page.goto("/");
  await page.getByLabel("Sede", { exact: true }).selectOption("EJEMPLO");
  const franja = page.locator("[data-franja-ejemplo]");
  await expect(franja).toContainText("Tu plan ya está activo");
  await franja.getByRole("button", { name: "Borrar la sede de ejemplo" }).click();
  await expect(franja).toContainText("No se puede deshacer");
  await franja.getByRole("button", { name: "Sí, borrarla" }).click();
  await expect(franja).toHaveCount(0);
  await expect(page.getByLabel("Sede", { exact: true })).toHaveValue("TIENDA");
  await expect.poll(async () => {
    const planos = await (await request.get("/api/layout/", { headers: cabecera(duenia) })).json();
    return planos.map((p: { sede: string }) => p.sede);
  }).toEqual(["TIENDA"]);
  // Lo propio sigue: su contrato, y ni un proveedor de ejemplo.
  expect(Object.keys(await comercial())).toEqual(["TIENDA-PUN-01"]);
  const proveedores = await (await request.get("/api/suppliers/", { headers: cabecera(duenia) })).json();
  expect(proveedores.map((p: { name: string }) => p.name)).toEqual(["Proveedor Propio"]);
});

test("quién ve qué: un administrador ve a quién pedírselo y el trabajador nunca ve plata", async ({ page, request, browser }) => {
  test.setTimeout(120_000);
  const slug = slugUnico("pq");
  const correoDuenia = `ana@${slug}.example`;
  const duenia = await fundar(request, slug, `Mercado ${slug}`, correoDuenia);
  await invitar(request, duenia, `beto@${slug}.example`, "admin");
  await invitar(request, duenia, `tito@${slug}.example`, "worker");
  const beto: SesionDeCuenta = await entrarConCuenta(request, `beto@${slug}.example`, slug);
  const tito: SesionDeCuenta = await entrarConCuenta(request, `tito@${slug}.example`, slug);
  expect([beto.rol_cliente, tito.rol_cliente]).toEqual(["admin", "worker"]);

  // ── El administrador (no dueño): hay que activar, y a quién pedírselo ───
  await sesionDeCuenta(page, beto, "EJEMPLO");
  await armarContrato(page, "PUN-07", "Proveedor Propio");
  await page.getByRole("button", { name: "Guardar contrato" }).click();
  const dialogo = page.locator("[data-activar-plan]");
  await expect(dialogo).toHaveAttribute("data-rol", "admin");
  await expect(dialogo.locator("[data-pedirselo]")).toContainText("el dueño del supermercado");
  await expect(dialogo.locator("[data-pedirselo]")).toContainText(correoDuenia);
  await expect(dialogo.locator("[data-plata]")).toHaveCount(0);
  await expect(dialogo.getByRole("button", { name: "Pedir la activación" })).toHaveCount(0);
  const texto = await dialogo.innerText();
  expect(texto).not.toMatch(/\$|transferencia|Banco/i);
  expect(await graves(page, "[data-activar-plan]")).toEqual([]);
  await dialogo.getByRole("button", { name: "Cerrar", exact: true }).last().click();
  await expect(page.getByLabel("Proveedor")).toHaveValue("Proveedor Propio");
  // El módulo «Planes y precio»: los planes y a quién pedírselo, sin un monto.
  await page.locator("[data-plan-en-contratos]").getByRole("button", { name: "Ver planes y precio" }).click();
  const modulo = page.locator("[data-planes-y-precio]");
  await expect(modulo).toHaveAttribute("data-rol", "admin");
  await expect(modulo.locator("[data-pedirselo]")).toContainText(correoDuenia);
  await expect(modulo.getByRole("button", { name: "Pedir la activación" })).toHaveCount(0);
  expect(await modulo.innerText()).not.toMatch(/\$|transferencia|Banco/i);
  expect(await graves(page, "[data-planes-y-precio]")).toEqual([]);
  // Lo que le contesta el servidor tampoco lleva plata.
  const suPlan = await (await request.get("/api/clientes/mi-plan", { headers: cabecera(beto) })).json();
  expect(Object.keys(suPlan).sort()).toEqual(["duena", "duenos", "incluye_gratis", "incluye_pago", "plan", "sede_de_ejemplo", "solicitud"]);

  // ── El trabajador: sabe que es la sede de ejemplo, y nada más ───────────
  const suPagina = await (await browser.newContext({ baseURL: URL_ALTAS, locale: "es-CO", timezoneId: "America/Bogota" })).newPage();
  await sesionDeCuenta(suPagina, tito, "EJEMPLO");
  await suPagina.goto("/");
  await expect(suPagina.locator("[data-rol-y-plan]")).toHaveText("Trabajador · Plan gratis");
  await expect(suPagina.locator("[data-franja-ejemplo]")).toContainText("Esta sede es de ejemplo");
  await expect(suPagina.locator("[data-franja-ejemplo]").getByRole("button")).toHaveCount(0);
  await expect(suPagina.locator("[data-plan-en-el-inicio]")).toHaveCount(0);
  await suPagina.locator("[data-rol-y-plan]").click();
  await expect(suPagina.locator("[data-plan-en-la-cuenta]")).toContainText("Plan gratis");
  await expect(suPagina.getByText("Activar el plan")).toHaveCount(0);
  expect(await suPagina.locator("body").innerText()).not.toMatch(/\$\s?\d/);
  // «Planes y precio» no es para quien no administra: ni en el menú, ni en la
  // cuenta, ni escribiendo la dirección (vuelve al Inicio).
  await expect(suPagina.locator('[data-modulo="planes"]')).toHaveCount(0);
  await expect(suPagina.locator("[data-fila-planes]")).toHaveCount(0);
  await suPagina.goto("/planes");
  await expect(suPagina.locator("[data-planes-y-precio]")).toHaveCount(0);
  await expect(suPagina.getByRole("heading", { level: 1, name: /^Hola/ })).toBeVisible();
  expect(await (await request.get("/api/clientes/mi-plan", { headers: cabecera(tito) })).json())
    .toEqual({ plan: "gratis", duena: false, sede_de_ejemplo: "EJEMPLO" });
  await suPagina.context().close();
});

test("los otros caminos: confirmar una reserva en plan gratis también abre «Activar el plan», y no la toca", async ({ page, request }) => {
  // No es Contratos: es la ficha de un espacio. La pantalla no sabe nada del
  // plan; el servidor contesta 402 con `X-Plan: gratis` y el diálogo se abre
  // igual. Así entran todos los demás caminos (la planilla, renovar, una
  // participación, una repisa del 3D).
  const slug = slugUnico("pr");
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  await sesionDeCuenta(page, duenia, "EJEMPLO");
  const reservas = async () => (await request.get("/api/reservas?sede=EJEMPLO", { headers: cabecera(duenia) })).json();
  expect(await reservas()).toHaveLength(1);

  await page.goto("/indicadores");
  await page.getByRole("tab", { name: "Contratos" }).click();
  await page.getByRole("row").filter({ has: page.getByRole("cell", { name: "PUN-06", exact: true }) }).first().click();
  const reserva = page.locator("[data-reserva]");
  await expect(reserva).toBeVisible();
  await reserva.getByRole("button", { name: "Confirmar", exact: true }).click();
  await reserva.getByRole("button", { name: "Sí, confirmar", exact: true }).click();

  const dialogo = page.locator("[data-activar-plan]");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Pedir la activación" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialogo).toHaveCount(0);
  // La reserva sigue viva y sin contrato.
  const despues = await reservas();
  expect(despues).toHaveLength(1);
  const comercial = await (await request.get("/api/spaces/comercial", { headers: cabecera(duenia) })).json();
  expect(comercial["EJEMPLO-PUN-06"]?.leaseId ?? null).toBeNull();
});
