/**
 * El chat de servicio al cliente con adjuntos (2026-11-25), de punta a punta.
 *
 * Va contra el cuarto servidor (`servidor.mjs` con `E2E_CHAT=1`): las cuentas
 * de `app_e2e.py` con `CHAT_DE_SERVICIO=1`. Lo que fija:
 *
 * - el dueño ve «Ayuda» abajo a la derecha (y el «?» de la guía sigue arriba);
 * - desde Suscripción › «Enviar el comprobante por el chat» el panel se abre
 *   con el mensaje asociado a la cuenta de cobro pendiente, y manda el
 *   comprobante en PDF;
 * - la operadora lo ve en Consola › Mensajes con el punto de «sin leer», la
 *   franja del cliente, «Ver» el adjunto, «Registrar el pago» (el formulario
 *   de siempre), responde y lo marca resuelto;
 * - el dueño ve el punto en «Ayuda» y la respuesta;
 * - un administrador no ve «Ayuda» (y el servidor le contesta 403).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { OPERADORA, URL_CHAT, cabecera, entrarConCuenta, fundar, invitar, plano, sesionDeCuenta, slugUnico, type Mueble } from "./sembrar";

test.use({ baseURL: URL_CHAT });

/** Cero violaciones serias o críticas de axe en lo nuevo (como `accesibilidad.e2e.ts`).
 *  Sólo adentro de `dentro`: lo de atrás (Ajustes) lo mide su propio recorrido. */
async function sinViolacionesGraves(page: Page, dentro: string, donde: string) {
  const r = await new AxeBuilder({ page }).include(dentro).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const detalle = graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(detalle, `${donde}: violaciones serias o críticas de axe`).toEqual([]);
}

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "latin1");

const punta = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: "Punta de góndola",
  cx, cz: 3, rotY: 0, w: 1.6, d: 1.0, h: 1.8, color: "#818cf8",
});

test("chat: el dueño manda el comprobante, la operadora responde y lo resuelve, y el dueño ve la respuesta", async ({ page, request, browser }) => {
  test.setTimeout(150_000);
  const slug = slugUnico("ch");
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  await plano(request, duenia, "TIENDA", [punta("TIENDA", "PUN-01", 3)]);

  // La operadora le registra una suscripción y una cuenta de cobro pendiente.
  const operadora = await entrarConCuenta(request, OPERADORA);
  const numero = `CC-${slug.slice(-4).toUpperCase()}`;
  const sus = await request.put(`/api/plataforma/clientes/${slug}/suscripcion`, {
    headers: cabecera(operadora),
    data: { modo: "manual", valor_cop: 490000, unidad: "sede_mes", cantidad: 1, razon_social: "Mercado de Prueba S.A.S.", nit: "900000000-0" },
  });
  expect(sus.status(), await sus.text()).toBe(200);
  const fac = await request.post(`/api/plataforma/clientes/${slug}/facturas`, {
    headers: cabecera(operadora), data: { periodo: "2026-11", numero },
  });
  expect(fac.status(), await fac.text()).toBe(200);

  // ── 1. El dueño: «Ayuda» abajo a la derecha, y el «?» de la guía arriba ───
  await sesionDeCuenta(page, duenia, "TIENDA");
  await page.goto("/");
  const ayuda = page.locator("[data-chat-ayuda]");
  await expect(ayuda).toBeVisible();
  await expect(ayuda).toHaveText(/Ayuda/);
  await expect(page.locator("[data-abrir-ayuda]")).toBeVisible();
  const caja = await ayuda.boundingBox();
  expect(caja && caja.x + caja.width > 1440 - 60 && caja.y + caja.height > 900 - 60).toBe(true);

  // ── 2. Suscripción › «Enviar el comprobante por el chat» ──────────────────
  await page.getByRole("button", { name: "Cuenta y suscripción" }).first().click();
  const comprobante = page.locator("[data-comprobante-por-chat]");
  await expect(comprobante).toContainText("Abre el chat de Ayuda para que adjuntes el comprobante: PDF o imagen, hasta 5 MB.");
  await comprobante.getByRole("button", { name: "Enviar el comprobante por el chat" }).click();
  const dialogo = page.getByRole("dialog", { name: "Servicio al cliente de RECABRA" });
  // La política (2.8) dice que RECABRA le pide al usuario no enviar esto por el chat.
  await expect(dialogo.locator("[data-aviso-de-cuidado]")).toContainText("No envíes contraseñas, claves ni los datos completos de una tarjeta");
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText("Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m.");
  await expect(dialogo.locator("[data-va-con-cuenta]")).toContainText(numero);
  await expect(dialogo).toContainText("PDF o imagen, hasta 5 MB");
  await dialogo.getByLabel("Tu mensaje para RECABRA").fill("Listo, ya transferí. Aquí va el comprobante.");
  await dialogo.locator("[data-elegir-adjunto]").setInputFiles({ name: "comprobante.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(dialogo.locator("[data-adjunto-elegido]")).toContainText("comprobante.pdf");
  await dialogo.getByRole("button", { name: "Enviar" }).click();
  const mio = dialogo.locator('[data-autor="cliente"]').last();
  await expect(mio).toContainText("Listo, ya transferí");
  await expect(mio.locator("[data-adjunto]")).toContainText("comprobante.pdf");
  await expect(mio.locator("[data-adjunto]")).toContainText("PDF");
  await expect(mio.locator("[data-cuenta-asociada]")).toContainText(numero);
  await expect(dialogo.locator("[data-va-con-cuenta]")).toHaveCount(0);
  await sinViolacionesGraves(page, '[aria-label="Servicio al cliente de RECABRA"]', "el panel del chat");
  await dialogo.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(dialogo).toHaveCount(0);

  // ── 3. La operadora, en Consola › Mensajes ───────────────────────────────
  const consola = await (await browser.newContext({ baseURL: URL_CHAT, locale: "es-CO", timezoneId: "America/Bogota", viewport: { width: 1440, height: 900 } })).newPage();
  await sesionDeCuenta(consola, operadora);
  await consola.goto("/plataforma");
  const entrada = consola.locator("[data-entrada-mensajes]");
  await expect(entrada).toContainText("sin leer");
  await entrada.click();
  await expect(consola.getByRole("heading", { name: "¿Quién escribió y qué necesita?" })).toBeVisible();
  const fila = consola.locator(`[data-conversacion="${slug}"]`);
  await expect(fila).toBeVisible();
  await fila.click();
  const abierta = consola.locator(`[data-conversacion-abierta="${slug}"]`);
  await expect(abierta.locator("[data-contexto]")).toContainText(numero);
  await expect(abierta.locator("[data-contexto]")).toContainText("$ 490.000");
  const suyo = abierta.locator('[data-autor="cliente"]').last();
  await expect(suyo).toContainText("Listo, ya transferí");
  await expect(suyo.locator("[data-cuenta-asociada]")).toContainText(numero);
  await expect(fila).not.toHaveAttribute("data-sin-leer", "");

  // «Ver» abre el visor con el archivo (bajado con la sesión).
  await suyo.getByRole("button", { name: "Ver", exact: true }).click();
  const visor = consola.locator("[data-visor-adjunto]");
  await expect(visor).toBeVisible();
  await expect(visor.locator("iframe")).toBeVisible();
  await visor.getByRole("button", { name: "Cerrar el adjunto" }).click();
  await expect(visor).toHaveCount(0);

  // «Registrar el pago» abre el formulario de siempre para esa cuenta de cobro.
  await suyo.locator("[data-registrar-pago]").click();
  const pago = abierta.locator("[data-registrar-pago-de]");
  await expect(pago).toContainText(numero);
  await expect(pago.getByLabel("Referencia del banco o del recibo")).toBeVisible();
  await expect(pago.getByRole("button", { name: "Registrar pago" })).toBeVisible();
  await pago.getByRole("button", { name: "Cancelar" }).click();
  await expect(pago).toHaveCount(0);

  // Responde y lo marca resuelto.
  await abierta.getByLabel(`Respuesta para Mercado ${slug}`).fill("Recibido, ya quedó registrado. ¡Gracias!");
  await abierta.getByRole("button", { name: "Enviar" }).click();
  await expect(abierta.locator('[data-autor="recabra"]').last()).toContainText("Recibido, ya quedó registrado");
  await abierta.getByRole("button", { name: "Marcar resuelto" }).click();
  await expect(abierta.locator(".bandeja-cab")).toContainText("resuelta");
  await sinViolacionesGraves(consola, "[data-bandeja-mensajes]", "la bandeja de Mensajes");
  await consola.context().close();

  // ── 4. El dueño ve el punto de «sin leer» y la respuesta ──────────────────
  await page.reload();
  await expect(ayuda).toHaveAttribute("data-sin-leer", "");
  await ayuda.click();
  await expect(dialogo.locator('[data-autor="recabra"]').last()).toContainText("Recibido, ya quedó registrado");
  await expect(dialogo.locator('[data-autor="recabra"]').last()).toContainText("RECABRA");
  await expect(dialogo).not.toContainText(OPERADORA);
  await page.keyboard.press("Escape");
  await expect(ayuda).not.toHaveAttribute("data-sin-leer", "");
});

test("un administrador no ve «Ayuda» ni puede usar el chat", async ({ page, request }) => {
  const slug = slugUnico("ca");
  const duenia = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  await plano(request, duenia, "TIENDA", [punta("TIENDA", "PUN-01", 3)]);
  await invitar(request, duenia, `beto@${slug}.example`, "admin");
  const beto = await entrarConCuenta(request, `beto@${slug}.example`, slug);
  expect(beto.rol_cliente).toBe("admin");
  expect((await request.get("/api/clientes/mi-chat", { headers: cabecera(beto) })).status()).toBe(403);
  expect((await request.post("/api/clientes/mi-chat/mensajes", { headers: cabecera(beto), multipart: { texto: "hola" } })).status()).toBe(403);

  await sesionDeCuenta(page, beto, "TIENDA");
  await page.goto("/");
  await expect(page.locator("main")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-abrir-ayuda]")).toBeVisible();
  await expect(page.locator("[data-chat-ayuda]")).toHaveCount(0);
});
