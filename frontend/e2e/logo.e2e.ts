/**
 * El logo de RECABRA (2026-12-01): los bloques en el hexágono y el nombre, en
 * vez de la palabra «RECABRA» escrita. Está en la página pública (la portada y
 * las páginas de contenido, que lo recortan de la portada), en la pantalla de
 * ingreso y en el menú de la app; donde no entra el nombre va sólo el símbolo.
 */
import { expect, test } from "@playwright/test";
import { entrar, gondola, plano, sedeUnica, sesionEnElNavegador } from "./sembrar";

test("la página pública lleva el logo en la barra, en la portada y en las páginas de contenido", async ({ page }) => {
  for (const ruta of ["/", "/precios"]) {
    await page.goto(ruta);
    const marca = page.locator("header.rail a.mark");
    await expect(marca).toHaveAttribute("aria-label", "RECABRA, inicio");
    await expect(marca.locator("svg.mark__glyph")).toBeVisible();
    await expect(marca.locator("svg.mark__letras")).toBeVisible();
    // El símbolo trae los tres bloques y el contorno; el nombre, sus siete letras y el triángulo.
    await expect(marca.locator("svg.mark__glyph path")).toHaveCount(4);
    await expect(marca.locator("svg.mark__letras path")).toHaveCount(8);
  }
});

test("la pantalla de ingreso tiene el logo como título", async ({ page }) => {
  await page.goto("/login");
  const titulo = page.getByRole("heading", { level: 1 });
  await expect(titulo.getByRole("img", { name: "RECABRA" })).toBeVisible();
});

test("el menú de la app lleva el logo; en el riel angosto y en el teléfono, sólo el símbolo", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("LGO");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);
  await page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const enElMenu = page.locator(".menu-lateral .marca");
  await expect(enElMenu).toHaveAttribute("aria-label", "RECABRA");
  await expect(enElMenu.locator(".logo-simbolo")).toBeVisible();
  await expect(enElMenu.locator(".logo-letras")).toBeVisible();

  await page.setViewportSize({ width: 900, height: 700 });
  await expect(enElMenu.locator(".logo-simbolo")).toBeVisible();
  await expect(enElMenu.locator(".logo-letras")).toBeHidden();

  await page.setViewportSize({ width: 390, height: 780 });
  const enElTelefono = page.locator(".barra-app .marca-movil");
  await expect(enElTelefono.locator(".logo-simbolo")).toBeVisible();
  await expect(enElTelefono.locator(".logo-letras")).toBeHidden();
  // Nada se sale de la pantalla por el logo.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
