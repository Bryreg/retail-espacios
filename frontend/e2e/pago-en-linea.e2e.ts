/**
 * «Pagar en línea» con Wompi (2026-11-25), de punta a punta, con Wompi SIMULADO.
 *
 * Va contra el tercer servidor (`servidor.mjs` con `E2E_WOMPI=1`): las cuentas
 * de `app_e2e.py`, los dos precios y unas llaves de Wompi ficticias de prueba.
 * Nada sale a la red: el recorrido intercepta el checkout de Wompi, lee la
 * dirección firmada que armó el servidor y manda él mismo el evento
 * `transaction.updated`, firmado como lo firma Wompi (SHA-256 de las
 * propiedades + `timestamp` + el secreto de eventos).
 *
 * Lo que fija: el dueño ve las dos formas de pagar con los textos aprobados;
 * «Pagar en línea» va al checkout de Wompi con el monto y la firma; la vuelta
 * sólo dice que se está confirmando (no cree la dirección); cuando llega el
 * evento firmado, el plan queda activo y la pantalla lo dice; un evento con la
 * firma mal no hace nada.
 */
import { createHash } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { SECRETO_DE_EVENTOS_E2E, SLUG_WOMPI, URL_WOMPI, cabecera, fundar, plano, sesionDeCuenta, slugUnico, type Mueble } from "./sembrar";

test.use({ baseURL: URL_WOMPI });

const punta = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: "Punta de góndola",
  cx, cz: 3, rotY: 0, w: 1.6, d: 1.0, h: 1.8, color: "#818cf8",
});

/** El evento de Wompi, firmado con el secreto de eventos (o con otro). */
function evento(referencia: string, centavos: number, transaccion: string, secreto = SECRETO_DE_EVENTOS_E2E) {
  const timestamp = Math.floor(Date.now() / 1000);
  const tx = {
    id: transaccion, amount_in_cents: centavos, reference: referencia, customer_email: "pagador@prueba.example",
    currency: "COP", payment_method_type: "CARD", redirect_url: "", status: "APPROVED",
    shipping_address: null, payment_link_id: null, payment_source_id: null,
  };
  const checksum = createHash("sha256").update(`${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${secreto}`).digest("hex").toUpperCase();
  return {
    event: "transaction.updated", data: { transaction: tx }, environment: "test",
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum },
    timestamp, sent_at: new Date().toISOString(),
  };
}

async function mandarEvento(api: APIRequestContext, cuerpo: object) {
  return api.post("/api/pagos/wompi/eventos", { data: cuerpo });
}

test("«Pagar en línea»: las dos formas, el checkout firmado, la vuelta que pregunta y el plan activo con el evento", async ({ page, request }) => {
  test.setTimeout(120_000);
  // Con llaves de PRUEBA el pago en línea es sólo de `WOMPI_PRUEBAS_PARA`: otro
  // supermercado no lo ve (como apagado) ni puede abrir un pago.
  const otro = slugUnico("wx");
  const ajeno = await fundar(request, otro, `Mercado ${otro}`, `beto@${otro}.example`);
  const suPlan = await (await request.get("/api/clientes/mi-plan", { headers: cabecera(ajeno) })).json();
  expect(suPlan.como_se_paga.en_linea).toBeUndefined();
  expect((await request.post("/api/clientes/mi-plan/pago-en-linea", { headers: cabecera(ajeno) })).status()).toBe(404);

  const slug = SLUG_WOMPI;
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  await plano(request, duenia, "TIENDA", [punta("TIENDA", "PUN-01", 3)]);
  await sesionDeCuenta(page, duenia, "TIENDA");

  // Wompi, simulado: la página de pago no existe acá; se guarda la dirección.
  let checkout = "";
  await page.route("https://checkout.wompi.co/**", async (ruta) => {
    checkout = ruta.request().url();
    await ruta.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Wompi de prueba</title><p>Wompi de prueba</p>" });
  });

  // ── 1. «Activar el plan»: las dos formas de pagar ─────────────────────────
  await page.goto("/");
  await page.locator("[data-activar-desde-inicio]").click();
  const dialogo = page.locator("[data-activar-plan]");
  const enLinea = dialogo.locator('[data-forma="en_linea"]');
  const transferencia = dialogo.locator('[data-forma="transferencia"]');
  await expect(enLinea).toContainText("$ 507.000 por sede al mes");
  await expect(enLinea).toContainText("Tarjeta, PSE o Bancolombia. Tu plan se activa al instante.");
  await expect(transferencia).toContainText("$ 490.000 por sede al mes");
  await expect(transferencia).toContainText("Ahorras $ 17.000 por sede. RECABRA activa tu plan cuando ve el pago en el banco.");
  await expect(dialogo).toContainText(
    "Con 6 sedes o más, 20 % menos en las dos formas de pago: cada sede cuesta $ 405.600 en línea o $ 392.000 por transferencia. Con más de 10 sedes, el valor se cotiza.",
  );
  await expect(dialogo).not.toContainText("No se usa pasarela");

  // ── 2. «Pagar en línea» lleva al checkout de Wompi, con el monto y la firma ─
  await enLinea.getByRole("button", { name: "Pagar en línea" }).click();
  await expect(page).toHaveTitle("Wompi de prueba");
  const q = new URL(checkout).searchParams;
  expect(q.get("public-key")).toMatch(/^pub_test_/);
  expect(q.get("currency")).toBe("COP");
  expect(q.get("amount-in-cents")).toBe("50700000");
  const referencia = q.get("reference") ?? "";
  expect(referencia).toMatch(/^RCB-[0-9A-F]{24}$/);
  expect(q.get("signature:integrity")).toMatch(/^[0-9a-f]{64}$/);
  const vuelta = q.get("redirect-url") ?? "";
  expect(vuelta).toContain(`/pago-en-linea?ref=${referencia}`);

  // ── 3. La vuelta (con un `id` que Wompi agrega): sólo «estamos confirmando» ─
  await page.goto(`${vuelta}&id=0000-inventado`);
  await expect(page.locator('[data-pago-estado="pendiente"]')).toContainText("Estamos confirmando tu pago");

  // Un evento con la firma mal no hace nada.
  const falso = await mandarEvento(request, evento(referencia, 50_700_000, "tx-falsa", "otro-secreto"));
  expect(falso.status()).toBe(401);
  await page.waitForTimeout(3_000);
  await expect(page.locator('[data-pago-estado="pendiente"]')).toBeVisible();

  // ── 4. Llega el evento firmado: la pantalla lo confirma sola ─────────────
  const bueno = await mandarEvento(request, evento(referencia, 50_700_000, `tx-${slug}`));
  expect(bueno.status(), await bueno.text()).toBe(200);
  await expect(page.locator('[data-pago-estado="confirmado"]')).toContainText("Pago confirmado");
  await expect(page.locator('[data-pago-estado="confirmado"]')).toContainText("Tu plan quedó activo");
  // Repetido, no hace nada.
  const otraVez = await mandarEvento(request, evento(referencia, 50_700_000, `tx-${slug}`));
  expect((await otraVez.json()).repetido).toBe(true);

  // ── 5. El plan quedó activo de verdad ─────────────────────────────────────
  const plan = await (await request.get("/api/clientes/mi-plan", { headers: cabecera(duenia) })).json();
  expect(plan.plan).toBe("pago");
  await page.locator("[data-volver]").click();
  await expect(page.locator("[data-plan-en-el-inicio]")).toHaveCount(0);
});
