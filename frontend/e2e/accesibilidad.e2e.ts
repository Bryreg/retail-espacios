/**
 * Accesibilidad con axe-core (auditoría P2-21): CERO violaciones serias o
 * críticas en las pantallas principales, en claro y en oscuro. Las moderadas y
 * menores se anotan en el informe del recorrido, sin frenar (para verlas).
 *
 * Si una pantalla nueva o un cambio mete una seria (contraste, un control sin
 * nombre, interactivos anidados…), esto falla en el PR con el selector.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { enlaceDeMontaje, entrar, gondola, gondolaPorParticipacion, plano, sedeUnica, sesionEnElNavegador, venderEntera } from "./sembrar";

async function revisar(page: Page, donde: string) {
  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const leves = r.violations.filter((v) => !graves.includes(v));
  if (leves.length) {
    test.info().annotations.push({
      type: `axe leves · ${donde}`,
      description: leves.map((v) => `${v.impact} ${v.id} (${v.nodes.length})`).join(", "),
    });
  }
  const detalle = graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(detalle, `${donde}: violaciones serias o críticas de axe`).toEqual([]);
}

for (const tema of ["claro", "oscuro"] as const) {
  test(`axe · portada, política e ingreso (${tema})`, async ({ page }) => {
    // Sin movimiento: la portada anima la entrada de sus textos y botones (y el
    // plano de ejemplo), y axe medía el contraste a mitad de la animación, con
    // colores intermedios — fallaba a veces en claro, a veces en oscuro, siempre
    // en un elemento animado. Con `reducedMotion` la portada queda en su estado
    // final (respeta `prefers-reduced-motion`) y se mide lo que hay que cumplir.
    await page.emulateMedia({ colorScheme: tema === "oscuro" ? "dark" : "light", reducedMotion: "reduce" });
    for (const ruta of ["/", "/politica-datos", "/login"]) {
      await page.goto(ruta);
      await expect(page.locator("main").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await revisar(page, `${ruta} (${tema})`);
    }
  });

  test(`axe · pantallas de adentro (${tema})`, async ({ page, request }) => {
    const admin = await entrar(request, "admin");
    const sede = sedeUnica("AXE");
    await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7), gondolaPorParticipacion(sede, "GON-03", 11)]);
    await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 1_200_000 });
    await sesionEnElNavegador(page, admin, sede);
    // El tema del interior se elige en la app (no sigue al sistema).
    if (tema === "oscuro") await page.addInitScript(() => localStorage.setItem("recabra-tema", "oscuro"));
    // Que Pendientes no se abra sola encima del Inicio (se revisa aparte).
    await page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

    for (const ruta of ["/", "/contratos", "/indicadores", "/plano", "/plano/caras", "/montajes", "/planes"]) {
      await page.goto(ruta);
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await revisar(page, `${ruta} (${tema})`);
    }
    // Pendientes abierta, encima del Inicio.
    await page.goto("/");
    await page.getByRole("button", { name: /^Pendientes/ }).click();
    await expect(page.getByRole("dialog", { name: "Pendientes" })).toBeVisible();
    await revisar(page, `Pendientes (${tema})`);
  });
}

for (const tema of ["claro", "oscuro"] as const) {
  test(`axe · enlace de montaje en el celular (${tema})`, async ({ browser, request }) => {
    const admin = await entrar(request, "admin");
    const sede = sedeUnica("AXM");
    await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
    const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 1_200_000 });
    const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", isMobile: true, hasTouch: true });
    const page = await contexto.newPage();
    await page.emulateMedia({ colorScheme: tema === "oscuro" ? "dark" : "light", reducedMotion: "reduce" });
    if (tema === "oscuro") await page.addInitScript(() => localStorage.setItem("recabra-tema", "oscuro"));
    await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, venta.contratos[0].lease_id));
    await expect(page.getByRole("button", { name: "Lo monté" })).toBeVisible();
    await page.getByRole("button", { name: "Lo monté" }).click();
    await page.waitForLoadState("networkidle");
    await revisar(page, `enlace de montaje, «Lo monté» elegido (${tema})`);
    await page.getByRole("button", { name: "No pude" }).click();
    await revisar(page, `enlace de montaje, «No pude» elegido (${tema})`);
    await contexto.close();
  });
}
