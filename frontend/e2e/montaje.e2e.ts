/**
 * Montar por el enlace del correo (auditoría P1-19): quien monta no tiene
 * cuenta; abre el enlace firmado, ve SU espacio (sin plata), saca la foto y
 * confirma. El reporte queda en la base y la administración lo ve en Montajes.
 */
import { expect, test } from "@playwright/test";
import { conSesion, enlaceDeMontaje, entrar, gondola, plano, sedeUnica, sesionEnElNavegador, venderEntera } from "./sembrar";

test("montar por enlace: con foto, sin sesión y sin plata a la vista", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("MON");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 1_234_567 });
  const leaseId: number = venta.contratos[0].lease_id;

  // Un navegador limpio, sin sesión: como el teléfono de quien monta.
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO" });
  const page = await contexto.newPage();
  await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, leaseId));

  // El token sale de la barra de direcciones apenas se lee.
  await expect(page).toHaveURL(/montaje=1/);
  expect(page.url()).not.toContain("t=");
  await expect(page.getByText("Lácteos del Valle").first()).toBeVisible();
  // Nunca la plata del contrato.
  const texto = await page.locator("body").innerText();
  expect(texto).not.toMatch(/1[.\s]?234[.\s]?567|\$\s?\d/);

  await page.getByRole("button", { name: "Lo monté" }).click();
  // La foto es obligatoria: sin ella, lo dice.
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText(/Falta la foto/)).toBeVisible();

  // Una foto de verdad (un JPEG que el navegador pueda decodificar).
  const jpeg = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const g = c.getContext("2d")!;
    g.fillStyle = "#2f855a"; g.fillRect(0, 0, 64, 48);
    g.fillStyle = "#f6e05e"; g.fillRect(8, 8, 24, 24);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "montaje.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64"),
  });
  await page.getByPlaceholder("Quién reporta").fill("Mercaderista de prueba");
  await page.getByRole("button", { name: "Confirmar" }).click();

  // La base tiene el reporte, con su contrato.
  await expect.poll(async () => {
    const r = await request.get("/api/mounts/", { headers: conSesion(admin) });
    const filas: { space_code: string; estado: string }[] = await r.json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }, { timeout: 20_000 }).toBe("montado");
  await contexto.close();
});

test("registrar montaje desde Montajes (con cuenta): abre el formulario y guarda", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("REG");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  // Antes (2026-11-20) esto rompía la pantalla: un hook después del `return`
  // del formulario («Montajes no se pudo mostrar»).
  await page.getByRole("button", { name: "Registrar montaje" }).first().click();
  await expect(page.getByText("Montajes no se pudo mostrar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lo monté" })).toBeVisible();

  const jpeg = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const g = c.getContext("2d")!;
    g.fillStyle = "#2f855a"; g.fillRect(0, 0, 64, 48);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  await page.getByRole("button", { name: "Lo monté" }).click();
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "montaje.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64"),
  });
  await page.getByPlaceholder("Quién reporta").fill("Trabajador de prueba");
  await page.getByRole("button", { name: "Confirmar" }).click();
  // De vuelta en la lista, el «Listo» con el espacio (antes, ninguna señal).
  await expect(page.getByRole("status").filter({ hasText: "Listo:" })).toHaveText(/Listo: GON-01·A quedó reportado como montado\./);
  await expect.poll(async () => {
    const r = await request.get("/api/mounts/", { headers: conSesion(admin) });
    const filas: { space_code: string; estado: string }[] = await r.json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }, { timeout: 20_000 }).toBe("montado");
});

test("por enlace: una corrección que quedó sin mandar se ofrece apenas se vuelve a abrir", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("COR");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 900_000 });
  const enlace = enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, venta.contratos[0].lease_id);
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO" });

  // Primero, «No pude»: el reporte llega.
  let page = await contexto.newPage();
  await page.goto(enlace);
  await page.getByRole("button", { name: "No pude" }).click();
  await page.getByRole("button", { name: /No llegó el producto/ }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Listo, quedó reportado")).toBeVisible();
  await page.close();

  // Se corrige a «Lo monté» sin conexión y se cierra la página.
  page = await contexto.newPage();
  await page.goto(enlace);
  await expect(page.getByText("Este espacio ya se reportó como no montado")).toBeVisible();
  await page.getByRole("button", { name: "Corregir el reporte" }).click();
  await page.getByRole("button", { name: "Lo monté" }).click();
  const jpeg = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const g = c.getContext("2d")!;
    g.fillStyle = "#2f855a"; g.fillRect(0, 0, 64, 48);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "montaje.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64"),
  });
  await contexto.setOffline(true);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Sin conexión: tu reporte quedó guardado en este equipo.")).toBeVisible();
  await page.close();
  await contexto.setOffline(false);

  // Al volver a abrir el enlace, lo guardado va primero, sin tocar nada
  // (antes: el reporte viejo, y lo guardado sólo tras «Corregir el reporte»).
  page = await contexto.newPage();
  await page.goto(enlace);
  const guardado = page.locator("[data-reporte-guardado]");
  await expect(guardado).toBeVisible();
  await expect(guardado).toContainText("Tienes un reporte sin mandar");
  await expect(guardado).toContainText("«Lo monté» · con foto");
  await expect(page.getByText("Este espacio ya se reportó como no montado")).toHaveCount(0);

  // «Descartar» vuelve al reporte que sí llegó y borra lo guardado. (Sin
  // atarse a cuál: si la red se cortó con la respuesta en camino, el servidor
  // puede tenerlo.)
  await guardado.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByText(/^Este espacio ya se reportó como (no )?montado$/)).toBeVisible();
  await page.getByRole("button", { name: "Corregir el reporte" }).click();
  await expect(page.locator("[data-reporte-guardado]")).toHaveCount(0);
  await page.close();

  // Otra vez sin conexión y otra vez al abrir: «Mandar ahora» lo manda.
  page = await contexto.newPage();
  await page.goto(enlace);
  await page.getByRole("button", { name: "Corregir el reporte" }).click();
  await page.getByRole("button", { name: "Lo monté" }).click();
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "montaje.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64"),
  });
  await contexto.setOffline(true);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Sin conexión: tu reporte quedó guardado en este equipo.")).toBeVisible();
  await page.close();
  await contexto.setOffline(false);
  page = await contexto.newPage();
  await page.goto(enlace);
  await page.locator("[data-reporte-guardado]").getByRole("button", { name: "Mandar ahora" }).click();
  await expect(page.getByText("Listo, quedó reportado")).toBeVisible();
  await expect.poll(async () => {
    const r = await request.get("/api/mounts/", { headers: conSesion(admin) });
    const filas: { space_code: string; estado: string }[] = await r.json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }, { timeout: 20_000 }).toBe("montado");
  await contexto.close();
});

test("por enlace: «Corregir lo que acabo de reportar» tiene «Volver» al reporte recién mandado", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("VOL");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 900_000 });
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO" });
  const page = await contexto.newPage();
  // Un espacio sin reportar: al abrir, el formulario sin «Volver» (no hay a dónde).
  await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, venta.contratos[0].lease_id));
  await expect(page.getByRole("button", { name: "No pude" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Volver" })).toHaveCount(0);

  await page.getByRole("button", { name: "No pude" }).click();
  await page.getByRole("button", { name: /No llegó el producto/ }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Listo, quedó reportado")).toBeVisible();

  // Antes (#123) el formulario de la corrección salía sin «Volver»: el reporte
  // recién mandado se borraba y el de la carga de la página estaba vacío.
  await page.getByRole("button", { name: "Corregir lo que acabo de reportar" }).click();
  await expect(page.getByRole("button", { name: "Lo monté" })).toBeVisible();
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(page.getByText("Listo, quedó reportado")).toBeVisible();
  await expect(page.getByRole("button", { name: "Corregir lo que acabo de reportar" })).toBeVisible();
  await contexto.close();
});

test("admin: la fila de Montajes marca el reporte sin mandar y la marca se va al descartarlo", async ({ page, context, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("SMD");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  await sesionEnElNavegador(page, admin, sede);
  await page.goto("/montajes");
  // Con su planometría: sin ella, administración lee «Adjuntar planometría».
  const jpeg = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    c.getContext("2d")!.fillRect(0, 0, 64, 48);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  const sub = await request.post(`/api/leases/${venta.contratos[0].lease_id}/planometria`, {
    headers: conSesion(admin),
    multipart: { file: { name: "planometria.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") } },
  });
  expect(sub.status(), await sub.text()).toBe(201);
  await page.reload();
  await page.waitForLoadState("networkidle");

  const fila = page.locator('[data-montaje="contrato"]', { hasText: "Aseo Total" });
  await fila.getByRole("button", { name: "Registrar montaje" }).click();
  await page.getByRole("button", { name: "No pude" }).click();
  await page.getByRole("button", { name: /No llegó el producto/ }).click();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Sin conexión: tu reporte quedó guardado en este equipo.")).toBeVisible();
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(fila.getByText("Reporte sin mandar en este equipo")).toBeVisible();
  await context.setOffline(false);

  await fila.getByRole("button", { name: "Mandar el reporte" }).click();
  await page.locator("[data-reporte-guardado]").getByRole("button", { name: "Descartar" }).click();
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(fila).toBeVisible();
  await expect(fila).not.toHaveAttribute("data-sin-mandar", /.*/);
  await expect(page.getByText("Reporte sin mandar en este equipo")).toHaveCount(0);
  await expect(fila.getByRole("button", { name: "Registrar montaje" })).toBeVisible();
});

test("por enlace: un contrato cancelado no deja pegado su aviso en los enlaces que se abren después", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("CAC");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Aseo Total", valor: 900_000 });
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO" });
  const page = await contexto.newPage();

  // Un enlace con un contrato que ya no es de ese espacio: 410.
  await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, 999_999));
  await expect(page.getByText("Este contrato se canceló")).toBeVisible();

  // Antes (2026-11-22) Chrome guardaba ese 410 para siempre, con la misma URL
  // para todos los tokens, y cada enlace válido decía «se canceló».
  await page.goto(enlaceDeMontaje(`${sede}-GON-02`, admin.cliente, venta.contratos[0].lease_id));
  await expect(page.getByText("Aseo Total").first()).toBeVisible();
  await expect(page.getByText("Este contrato se canceló")).toHaveCount(0);
  const otra = await contexto.newPage();
  await otra.goto(enlaceDeMontaje(`${sede}-GON-02`, admin.cliente, venta.contratos[0].lease_id));
  await expect(otra.getByText("Aseo Total").first()).toBeVisible();
  await contexto.close();
});
