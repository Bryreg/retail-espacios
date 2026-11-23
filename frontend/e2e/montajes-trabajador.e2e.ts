/**
 * Montajes con la cuenta del TRABAJADOR (recorrido de los manuales,
 * 2026-11-20): lo que se encontró al hacer el manual de ese rol.
 *
 * · Los montajes de planogramas de la sede se ven en la lista (antes le
 *   llegaban vacíos), y se miran con «Ver la guía»: revisarlos es de quien
 *   publica.
 * · Sin conexión, el formulario dice «en este equipo» y la barra de arriba
 *   dice «Sin conexión» sin tocarla; al volver, el reporte sale solo y la
 *   lista dice «Listo: … quedó reportado como montado.».
 * · Un reporte que quedó guardado en el equipo se ve en su fila («Reporte sin
 *   mandar en este equipo»), que abre el formulario para mandarlo.
 * · La pastilla roja de «Pendientes» es la misma en Montajes que en el Inicio,
 *   también entrando directo a `/montajes`.
 * · «Montajes por resolver» del Inicio cuenta lo que lista Montajes, también
 *   los planogramas que el trabajador sólo mira.
 * · La ayuda «?» no le define «Canon» ni le nombra lo que sólo ve
 *   administración (las cifras del mes, «Quién paga»), y un «no realizado» le
 *   dice que avise a quien administra (reclamarle al proveedor es de
 *   administración).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { conSesion, entrar, gondola, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera, type Sesion } from "./sembrar";

/** Un mueble interno (no se vende): su planograma lo publica administración. */
const interno = (sede: string, code: string, cx: number) => ({
  id: `f-${sede}-${code}`, code, sede, type: "metro", label: code, rentable: false,
  cx, cz: 2, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8",
});

/** Publica un planograma de una pieza en la cara A, vigente desde hoy. */
async function publicarPlanograma(api: APIRequestContext, s: Sesion, sede: string, fixtureId: string): Promise<number> {
  const h = { headers: conSesion(s) };
  const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Lácteos", tipo: "categoria", color: "d1" } });
  expect(d.status(), await d.text()).toBe(201);
  const base = { sede, fixture_id: fixtureId, cara: "A" };
  const piezas = [{ destino_id: (await d.json()).id, pb: 4000, vertices: [[0, 0], [0.4, 0], [0.4, 1], [0, 1]] }];
  const b = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas } });
  expect(b.status(), await b.text()).toBe(200);
  // El «hoy» del servidor (puede no ser el de esta máquina): ni antes se
  // puede, ni después entraría en la lista hasta que rija.
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const p = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 1, rige_desde: hoy } });
  expect(p.status(), await p.text()).toBe(200);
  return (await p.json()).planograma.vigente.id;
}

/** Una foto de verdad (un JPEG que el navegador pueda decodificar). */
async function foto(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 48;
    const g = c.getContext("2d")!;
    g.fillStyle = "#2f855a"; g.fillRect(0, 0, 64, 48);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  });
  return Buffer.from(b64, "base64");
}

test("el trabajador ve los montajes de planogramas y abre la guía, sin revisarlos", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PGT");
  await plano(request, admin, sede, [interno(sede, "INT-01", 2), gondola(sede, "GON-01", 6)]);
  await publicarPlanograma(request, admin, sede, `f-${sede}-INT-01`);
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  const fila = page.locator('[data-montaje="planograma"]');
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText("INT-01 · cara A");
  await expect(fila).toContainText("Sin montar");
  // Revisar pide poder publicar esa cara: el trabajador sólo mira la guía.
  await expect(fila.getByRole("button", { name: "Ver la guía y revisar" })).toHaveCount(0);
  await fila.getByRole("button", { name: "Ver la guía" }).click();
  const guia = page.getByRole("dialog", { name: /Guía de montaje de INT-01 · cara A/ });
  await expect(guia).toBeVisible();
  await expect(guia.getByText("Lácteos").first()).toBeVisible();
  await expect(guia.getByRole("button", { name: /Mandarla a quien corresponde/ })).toHaveCount(0);
  await expect(guia.getByRole("button", { name: /Copiar el enlace/ })).toHaveCount(0);
  await guia.getByRole("button", { name: "Cerrar" }).click();
  await expect(guia).toHaveCount(0);
});

test("el Inicio del trabajador cuenta los mismos montajes que lista Montajes, con los planogramas", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PGI");
  await plano(request, admin, sede, [interno(sede, "INT-01", 2), gondola(sede, "GON-01", 6)]);
  // Un planograma que rige desde hoy (lo publica administración) y un contrato
  // que empezó hace 5 días: los dos sin montar.
  await publicarPlanograma(request, admin, sede, `f-${sede}-INT-01`);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  await expect(page.locator('[data-montaje="planograma"]')).toHaveCount(1);
  await expect(page.locator('[data-montaje="contrato"]')).toHaveCount(1);
  await expect(page.locator('[data-filtro="sin_montar"] .mono')).toHaveText("2");
  await expect(page.locator('[data-filtro="no_realizado"] .mono')).toHaveText("0");

  // Antes el Inicio pedía sólo lo que el trabajador revisa y decía 1.
  await page.goto("/");
  const tarjeta = page.locator('[data-cifra-inicio="Montajes por resolver"]');
  await expect(tarjeta.locator(".valor")).toHaveText("2");
  await expect(tarjeta).toContainText("2 sin montar");
  // «Para revisar» sigue siendo de quien publica: el planograma no le llega
  // como tarea de revisión.
  await expect(page.locator('[data-aviso^="pg:"]')).toHaveCount(0);
});

test("sin conexión: «en este equipo», la barra lo dice sola y al volver sale el «Listo»", async ({ page, context, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("SCX");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  const barra = page.locator(".sync-status");
  await expect(barra).toHaveAccessibleName(/^Sincronizado\./);
  await page.getByRole("button", { name: "Registrar montaje" }).first().click();
  await page.getByRole("button", { name: "Lo monté" }).click();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "montaje.jpg", mimeType: "image/jpeg", buffer: await foto(page) });

  await context.setOffline(true);
  // La barra no espera a que algo falle: el navegador avisó que no hay red.
  await expect(barra).toHaveAccessibleName(/^Sin conexión\./);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Sin conexión: tu reporte quedó guardado en este equipo.")).toBeVisible();
  await expect(page.getByText(/^Guardado en este equipo /)).toBeVisible();
  await expect(page.getByText(/teléfono/)).toHaveCount(0);

  // Vuelve la red: el reporte sale solo y la lista confirma con el código.
  await context.setOffline(false);
  await expect(page.getByRole("status").filter({ hasText: "Listo:" })).toHaveText(/Listo: GON-01·A quedó reportado como montado\./);
  await expect(page.locator('[data-montaje="contrato"]').first()).toHaveAttribute("data-estado", "sin_verificar");
  await expect(barra).not.toHaveAccessibleName(/^Sin conexión/);
  await expect.poll(async () => {
    const r = await request.get("/api/mounts/", { headers: conSesion(admin) });
    const filas: { space_code: string; estado: string }[] = await r.json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }).toBe("montado");
});

test("la fila dice que hay un reporte sin mandar en este equipo, y deja de decirlo al mandarlo", async ({ page, context, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("SMA");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Café Montaña", valor: 900_000 });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  const fila = page.locator('[data-montaje="contrato"]', { hasText: "Aseo Total" });
  const otra = page.locator('[data-montaje="contrato"]', { hasText: "Café Montaña" });
  await expect(fila).toBeVisible();
  await expect(fila).not.toContainText("Reporte sin mandar en este equipo");
  await fila.getByRole("button", { name: "Registrar montaje" }).click();
  await page.getByRole("button", { name: "Lo monté" }).click();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "montaje.jpg", mimeType: "image/jpeg", buffer: await foto(page) });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Sin conexión: tu reporte quedó guardado en este equipo.")).toBeVisible();

  // De vuelta en la lista (antes: la fila no decía nada hasta abrir el formulario).
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(fila).toHaveAttribute("data-sin-mandar", "true");
  await expect(fila.getByText("Reporte sin mandar en este equipo")).toBeVisible();
  await expect(otra).not.toHaveAttribute("data-sin-mandar", /.*/);
  // También después de recargar: lo guardado está en el equipo, no en la pantalla.
  await context.setOffline(false);
  await page.reload();
  await expect(fila.getByText("Reporte sin mandar en este equipo")).toBeVisible();

  // La fila abre el formulario con lo guardado arriba; al mandarlo, la marca se va.
  await fila.getByRole("button", { name: "Mandar el reporte" }).click();
  await page.locator("[data-reporte-guardado]").getByRole("button", { name: "Mandar ahora" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listo:" })).toHaveText(/Listo: GON-01·A quedó reportado como montado\./);
  await expect(fila).toHaveAttribute("data-estado", "sin_verificar");
  await expect(fila).not.toHaveAttribute("data-sin-mandar", /.*/);
  await expect(page.getByText("Reporte sin mandar en este equipo")).toHaveCount(0);
});

test("«No pude» desde Montajes: la lista confirma que quedó el motivo", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("NOP");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  await page.goto("/montajes");
  await page.getByRole("button", { name: "Registrar montaje" }).first().click();
  await page.getByRole("button", { name: "No pude" }).click();
  await page.getByRole("button", { name: /No llegó el producto/ }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listo:" }))
    .toHaveText(/Listo: GON-01·A quedó reportado como no montado, con el motivo\./);
  await expect(page.locator('[data-montaje="contrato"]').first()).toHaveAttribute("data-estado", "no_realizado");
});

test("al trabajador: la ayuda del Inicio sin «Canon» y el «no realizado» le dice que avise", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("AYU");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const r = await request.post("/api/montaje/reportar", {
    headers: conSesion(admin),
    multipart: { estado: "no_montado", space_code: `${sede}-GON-01`, motivo: "sin_material", reportado_por: "Prueba" },
  });
  expect(r.status(), await r.text()).toBe(201);
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  // La ayuda «?» del Inicio no le define plata.
  await page.goto("/");
  await page.locator("[data-abrir-ayuda]").click();
  const ayuda = page.locator('[data-ayuda="inicio"]');
  await expect(ayuda).toBeVisible();
  await expect(ayuda.locator("dt", { hasText: "Ocupación" })).toBeVisible();
  await expect(ayuda).not.toContainText("Canon");
  await expect(ayuda).not.toContainText("Lo que paga el proveedor");
  // Ni lo que sólo ve administración (antes: «…y, para administración, las cifras del mes.»).
  await expect(ayuda.locator(".ayuda-que")).toHaveText("Lo de hoy en la sede: lo que vence, lo que se monta y las reservas que caducan.");
  await page.keyboard.press("Escape");

  // La de Indicadores nombra sólo sus pestañas: ni «quién paga» ni, con una
  // sola sede, «todas las sedes» (antes las nombraba siempre).
  await page.goto("/indicadores");
  const pestanas = page.getByRole("tablist", { name: "Indicadores" });
  await expect(pestanas.getByRole("tab", { name: "Historial" })).toBeVisible();
  await expect(pestanas.getByRole("tab", { name: "Quién paga" })).toHaveCount(0);
  const variasSedes = (await pestanas.getByRole("tab", { name: "Todas las sedes" }).count()) > 0;
  await page.locator("[data-abrir-ayuda]").click();
  const deIndicadores = page.locator('[data-ayuda="indicadores"]');
  await expect(deIndicadores.locator(".ayuda-pasos")).toContainText(
    `Las otras pestañas abren el plano, los contratos, el historial, ${variasSedes ? "todas las sedes " : ""}y el diccionario.`);
  // Ni «Resumen» (esa pestaña ya no existe) ni «cada tabla en CSV» (el historial es Excel).
  await expect(deIndicadores).not.toContainText("Resumen");
  await expect(deIndicadores.locator(".ayuda-pasos")).toContainText("Contratos se baja en CSV; el historial, en Excel.");
  await expect(deIndicadores).not.toContainText(/quién paga|canon/i);
  await page.keyboard.press("Escape");

  // «Ver registro» de un no realizado: reclamar es de administración.
  await page.goto("/montajes");
  await page.locator('[data-montaje="contrato"]').getByRole("button", { name: "Ver registro" }).click();
  const resolver = page.locator("[data-resolver-montaje]");
  await expect(resolver).toContainText("Avísale a quien administra la sede que falta el material del proveedor");
  await expect(resolver).not.toContainText("Reclámale");
});

test("«Pendientes» lleva el mismo número en Montajes que en el Inicio, entrando directo", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PEN");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  // Vence en 10 días: «Por vencer», que el trabajador también ve (sin plata).
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Café Montaña", valor: 500_000, hasta: isoDentroDe(10) });
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);

  const cuenta = page.locator(".btn-pendientes .cuenta");
  await page.goto("/");
  await expect(cuenta).toHaveText(/^\d+$/);
  const enElInicio = (await cuenta.innerText()).trim();
  expect(Number(enElInicio)).toBeGreaterThan(0);
  // Directo a Montajes (una recarga, el enlace guardado): antes, sin número.
  await page.goto("/montajes");
  await expect(page.locator("[data-montajes]")).toBeVisible();
  await expect(cuenta).toHaveText(enElInicio);
  await page.reload();
  await expect(cuenta).toHaveText(enElInicio);
});

/** Un JPEG mínimo que el servidor acepta (`montaje.e2e.ts` arma uno de verdad). */
const JPEG_MINIMO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

test("un «no coincide» va a «Hay que corregir»: no se esconde en «Verificado» y la tabla lo dice", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("NCO");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const r = await request.post("/api/mounts/", {
    headers: conSesion(admin),
    multipart: { space_code: `${sede}-GON-01`, estado: "montado", sede, foto: { name: "m.jpg", mimeType: "image/jpeg", buffer: JPEG_MINIMO } },
  });
  expect(r.status(), await r.text()).toBe(201);
  const v = await request.post(`/api/mounts/${(await r.json()).id}/verificar`, { headers: conSesion(admin), data: { resultado: "no_coincide", nota: "Falta el cabezote" } });
  expect(v.status(), await v.text()).toBe(200);

  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);
  await page.goto("/montajes");
  await expect(page.locator('[data-filtro="corregir"] .mono')).toHaveText("1");
  await expect(page.locator('[data-filtro="verificado"] .mono')).toHaveText("0");
  await expect(page.locator(".mj-sub")).toContainText("1 para corregir");
  const fila = page.locator('[data-montaje="contrato"]');
  await expect(fila).toContainText("No coincide: hay que corregir");
  await fila.getByRole("button", { name: "Ver qué corregir" }).click();
  await expect(page.locator("[data-corregir-montaje]")).toContainText("Falta el cabezote");
  await expect(page.getByRole("button", { name: "Registrar de nuevo" })).toBeVisible();

  // Indicadores › Contratos: «No coincide», no «Montado» en verde.
  await page.goto("/indicadores");
  await page.getByRole("tab", { name: /Contratos/ }).click();
  await expect(page.getByRole("row", { name: /GON-01/ }).first()).toContainText("No coincide");
});

test("la guía por enlace: después de avisar queda hecho, con «Corregir el aviso»", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("GAV");
  await plano(request, admin, sede, [interno(sede, "INT-01", 2)]);
  const version = await publicarPlanograma(request, admin, sede, `f-${sede}-INT-01`);
  const e = await request.post("/api/planogramas/guia/enlace", { headers: conSesion(admin), data: { version_id: version } });
  expect(e.status(), await e.text()).toBe(200);
  const url = new URL((await e.json()).url);
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", isMobile: true, hasTouch: true });
  const page = await contexto.newPage();
  await page.goto(`${url.pathname}${url.search}`);
  await expect(page.locator("[data-hoja-de-guia]")).toBeVisible();
  // La casilla de cada número, para el pulgar.
  const casilla = page.getByRole("checkbox", { name: "Listo" }).first();
  const caja = await casilla.boundingBox();
  expect(Math.min(caja!.width, caja!.height)).toBeGreaterThanOrEqual(44);
  await page.locator("[data-avisar]").click();
  const hecho = page.locator("[data-ya-avisaste]");
  await expect(hecho).toContainText("Ya avisaste que quedó montada");
  await expect(hecho).toContainText(/hoy \d{1,2}:\d{2} [ap]\. m\./);
  // Antes el botón seguía y cada toque mandaba otro aviso.
  await expect(page.locator("[data-avisar]")).toHaveCount(0);
  await page.locator("[data-corregir-aviso]").click();
  await expect(page.locator("[data-avisar]")).toBeVisible();
  await contexto.close();
});
