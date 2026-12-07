/**
 * Borrar los datos de una persona con confirmación estricta (dibujo aprobado
 * por el dueño el 2026-12-07), de punta a punta por la consola de la
 * plataforma y con lo que queda en la BASE.
 *
 *  1. «Revisar qué se borraría» no borra nada: abre la ventana con lo que se
 *     tocaría.
 *  2. El botón rojo no se enciende hasta escribir el correo de la persona;
 *     Enter no borra.
 *  3. Si es la única dueña, además hay que marcar la casilla.
 *
 * Va contra el servidor de las cuentas (`servidor.mjs` con `E2E_ALTAS=1`).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  OPERADORA, URL_ALTAS, cabecera, entrarConCuenta, fundar, invitar, sesionDeCuenta, slugUnico, type SesionDeCuenta,
} from "./sembrar";

test.use({ baseURL: URL_ALTAS });

/** ¿Aparece todavía la persona en ese supermercado? Lo dice el export de la consola. */
async function apareceEn(api: APIRequestContext, op: SesionDeCuenta, correo: string, slug: string) {
  const r = await api.post("/api/plataforma/titulares/exportar", { headers: cabecera(op), data: { correo } });
  expect(r.status(), await r.text()).toBe(200);
  return slug in (await r.json()).supermercados;
}

async function abrirTitulares(page: Page) {
  await page.goto("/plataforma");
  await page.locator("summary", { hasText: "Derechos de una persona" }).click();
}

async function revisar(page: Page, correo: string, referencia: string) {
  await page.getByLabel("Correo o teléfono de la persona").fill(correo);
  await page.getByLabel("Referencia de la solicitud").fill(referencia);
  await page.getByRole("button", { name: "Revisar qué se borraría" }).click();
  const ventana = page.getByRole("alertdialog");
  await expect(ventana).toBeVisible();
  return ventana;
}

test("borrar a una persona: revisar no borra, el botón pide el correo escrito y la única dueña pide la casilla", async ({ page, request }) => {
  const slug = slugUnico("tit");
  const duena = await fundar(request, slug, "Titulares S.A.", `duena@${slug}.example`);
  const ana = `ana@${slug}.example`;
  await invitar(request, duena, ana, "admin");
  const s = await entrarConCuenta(request, ana, slug);
  const prov = await request.post("/api/suppliers/", {
    headers: cabecera(s), data: { name: "Lácteos del Valle", notes: `Avisar a ${ana}` },
  });
  expect(prov.status(), await prov.text()).toBe(201);

  const operadora = await entrarConCuenta(request, OPERADORA);
  expect(operadora.plataforma).toBe(true);
  await sesionDeCuenta(page, operadora);
  await abrirTitulares(page);

  // ── 1. Revisar no borra nada ────────────────────────────────────────────
  const ventana = await revisar(page, ana, "Radicado E2E-1");
  await expect(ventana).toContainText("Borrar para siempre a esta persona");
  await expect(ventana).toContainText(`${slug}:`);
  await expect(ventana).toContainText(`deja de entrar a ${slug}`);
  expect(await apareceEn(request, operadora, ana, slug)).toBe(true);

  const graves = (await new AxeBuilder({ page }).include(".plat-confirmar").analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);
  expect(graves).toEqual([]);
  if (process.env.CAPTURA_TITULARES) await ventana.screenshot({ path: `${process.env.CAPTURA_TITULARES}/ventana.png` });

  // ── 2. El botón rojo espera el correo escrito; Enter no borra ───────────
  const borrar = ventana.getByRole("button", { name: /^Borrar \d+ datos? para siempre$/ });
  await expect(borrar).toBeDisabled();
  const campo = ventana.getByLabel("Para confirmar, escribe el correo de la persona:");
  await campo.fill("ana@otro.example");
  await expect(borrar).toBeDisabled();
  await campo.fill(ana.toUpperCase());
  await expect(borrar).toBeEnabled();
  await campo.press("Enter");
  await expect(ventana).toBeVisible();
  expect(await apareceEn(request, operadora, ana, slug)).toBe(true);

  // Cancelar tampoco borra.
  await ventana.getByRole("button", { name: "Cancelar" }).click();
  await expect(ventana).toHaveCount(0);
  expect(await apareceEn(request, operadora, ana, slug)).toBe(true);

  // Ahora sí.
  const otra = await revisar(page, ana, "Radicado E2E-1");
  await otra.getByLabel(/Para confirmar/).fill(ana);
  await otra.getByRole("button", { name: /^Borrar \d+ datos? para siempre$/ }).click();
  await expect(otra).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Listo. Constancia");
  expect(await apareceEn(request, operadora, ana, slug)).toBe(false);

  // ── 3. La única dueña: además, la casilla ───────────────────────────────
  const correoDuena = `duena@${slug}.example`;
  const ultima = await revisar(page, correoDuena, "Radicado E2E-2");
  await expect(ultima).toContainText(`Es la única dueña de ${slug}`);
  await ultima.getByLabel(/Para confirmar/).fill(correoDuena);
  const boton = ultima.getByRole("button", { name: /^Borrar \d+ datos? para siempre$/ });
  await expect(boton).toBeDisabled();
  await ultima.getByLabel(/queda sin dueña/).check();
  await expect(boton).toBeEnabled();
  await ultima.getByRole("button", { name: "Cancelar" }).click();
  expect(await apareceEn(request, operadora, correoDuena, slug)).toBe(true);
});
