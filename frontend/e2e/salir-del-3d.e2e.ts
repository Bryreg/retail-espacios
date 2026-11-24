/**
 * Después de pedir el 3D desde otra pantalla («Distribuir la cara», «Ver la
 * exhibición en 3D») se puede volver a navegar con el menú (2026-11-24).
 *
 * El pedido de 3D queda en el store para que el editor encuadre. El armazón lo
 * atendía cada vez que cambiaba de pantalla, así que, con un pedido atendido,
 * ir al Inicio devolvía al 3D y no había forma de salir sin recargar. Lo
 * reportó el dueño en producción: editó un contrato por porcentaje, fue a
 * distribuir, salió, y al tocar «Inicio» quedó atrapado en el 3D.
 */
import { expect, test } from "@playwright/test";
import {
  conSesion, entrar, gondolaPorParticipacion, plano, sedeUnica, sesionEnElNavegador,
} from "./sembrar";

test("después de «Distribuir la cara», el menú lleva a donde se pide y no devuelve al 3D", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("S3D");
  await plano(request, admin, sede, [gondolaPorParticipacion(sede, "GON-01", 4)]);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/contratos");
  await page.getByRole("button", { name: /^GON-01·A/ }).first().click();
  await page.locator(".vp.contrato").getByRole("button", { name: "25 %", exact: true }).click();
  await page.getByLabel(/^Precio (total|al mes) de GON-01·A/).fill("600000");
  await page.getByLabel("Proveedor").fill("Salir Del Tresd");
  await page.getByRole("button", { name: "Guardar contrato" }).click();

  const terminar = page.locator("[data-terminar-la-venta]");
  await terminar.getByRole("button", { name: "Distribuir la cara" }).click();
  const distribuir = page.locator('[data-distribucion][aria-label="Distribuir la cara"]');
  await expect(distribuir).toBeVisible();
  await expect(distribuir.getByText("25 % de la cara")).toBeVisible();
  await page.locator("[data-listo]").click();
  await expect(page).toHaveURL(/\/contratos$/);

  // Cada pantalla del menú se queda donde se pidió.
  const menu = page.locator("nav.menu-lateral");
  for (const [nombre, ruta] of [["Inicio", /\/$/], ["Indicadores", /\/indicadores$/], ["Montajes", /\/montajes$/], ["Inicio", /\/$/]] as const) {
    await menu.getByRole("link", { name: nombre, exact: true }).click();
    await expect(page).toHaveURL(ruta);
    // Un momento después sigue ahí: el pedido viejo de 3D no vuelve a correr.
    await page.waitForTimeout(700);
    await expect(page).toHaveURL(ruta);
  }
  expect(conSesion(admin)).toBeTruthy();
});
