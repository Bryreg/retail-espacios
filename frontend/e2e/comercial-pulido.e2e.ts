/**
 * El pulido de las pantallas comerciales (2026-11-22): un solo canon del mes,
 * las fechas del contrato y del plano juntas, Montajes que hace lo que dice,
 * cancelar que lo dice y la bandeja que no deja escapar el foco.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { entrar, gondola, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera } from "./sembrar";

/** La bandeja de Pendientes se abre sola la primera vez del día: acá no. */
const sinBandejaSola = (page: Page) => page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia",
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

test("el «Canon del mes» del Inicio es la suma al mes de «Vigentes hoy»", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("CAM");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  // Dos contratos que corren hoy, de largos distintos (el «al mes» de cada uno).
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos", valor: 1_800_000, desde: isoDentroDe(-10), hasta: isoDentroDe(80) });
  await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Galletas", valor: 900_000, desde: isoDentroDe(-3), hasta: isoDentroDe(27) });
  await sinBandejaSola(page);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/");
  const canon = page.locator('[data-cifra-inicio="Canon del mes"] .valor');
  await expect(canon).toHaveText(/^\$ [\d.]+$/);
  await page.waitForLoadState("networkidle");
  const delInicio = (await canon.innerText()).trim();
  // «Ver de dónde sale» abre Vigentes hoy: su suma al pie dice lo mismo.
  await page.locator('[data-cifra-inicio="Canon del mes"]').getByRole("button", { name: "Ver de dónde sale" }).click();
  const pie = page.locator("[data-suma-tabla]");
  await expect(pie).toContainText("Suma al mes");
  await expect(pie).toContainText(delInicio);
});

test("Contratos: las fechas del contrato mueven «¿Para qué fechas?» (el plano)", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("FEC");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/contratos");
  await page.getByRole("button", { name: /^GON-01·A/ }).first().click();
  const desde = isoDentroDe(20), hasta = isoDentroDe(140);
  // Las del contrato (las últimas en la pantalla: la barra va arriba).
  await page.getByLabel("Desde").last().fill(desde);
  await page.getByLabel("Hasta").last().fill(hasta);
  // La barra de arriba (las primeras) sigue al contrato.
  await expect(page.getByLabel("Desde").first()).toHaveValue(desde);
  await expect(page.getByLabel("Hasta").first()).toHaveValue(hasta);
});

test("Montajes › «Adjuntar planometría» abre la ficha con la planometría de ese contrato y la vuelta", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PLM");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Snacks", valor: 800_000 });
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/montajes");
  await page.getByRole("button", { name: "Adjuntar planometría" }).first().click();
  await expect(page).toHaveURL(/\/indicadores/);
  await expect(page.locator("[data-planometria-pedida]").first()).toBeVisible();
  // Sin pasar por Pendientes: la bandeja no se abrió.
  await expect(page.locator(".cajon", { hasText: "para revisar en" })).toHaveCount(0);
  await page.locator("[data-volver-montaje]").getByRole("button", { name: /Volver a Montajes/ }).click();
  await expect(page).toHaveURL(/\/montajes/);
});

test("cancelar un contrato dice qué se canceló, arriba de Indicadores", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("CAV");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Bebidas del Sur", valor: 900_000 });
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/indicadores");
  await page.getByRole("button", { name: "Ver ficha" }).first().click();
  await page.getByRole("button", { name: "Cancelar el contrato" }).click();
  await page.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(page.locator("[data-aviso-de-cancelacion]")).toContainText("Se canceló el contrato de Bebidas del Sur en GON-01·A.");
});

test("la bandeja de Pendientes no deja escapar el foco con Tab", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("FOC");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Café", valor: 500_000, hasta: isoDentroDe(10) });
  await sinBandejaSola(page);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/");
  await page.getByRole("button", { name: /^Pendientes/ }).first().click();
  const cajon = page.locator('[data-cajon][role="dialog"]').last();
  await expect(cajon).toBeVisible();
  // El cajón toma el foco en un efecto, un instante después de pintarse: Tab
  // antes de eso todavía sale del botón que lo abrió (nadie teclea tan rápido).
  await expect.poll(() => cajon.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await cajon.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await cajon.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
});
