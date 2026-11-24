/**
 * Reorganización del flujo (2026-11-24, decisión del dueño): la tarea se
 * termina donde empieza, sin pasar por otra pantalla. Nada cambia de aspecto;
 * lo que cambia es DÓNDE se abre cada ventana y a dónde se vuelve.
 *
 *  1. «Contrato guardado» deja adjuntar la planometría de lo recién guardado
 *     (el campo de la ficha, con su mensaje del aviso de montaje) y, en un
 *     porcentaje de cara, «Distribuir la cara», que vuelve a Contratos.
 *  2. Pendientes resuelve en el sitio: «Cargar planometría» abre la carga en
 *     la fila; «Registrar montaje» y «Resolver» abren la ventana de Montajes
 *     encima; al resolver, la fila sale y la bandeja sigue abierta. «Distribuir»
 *     (que necesita el 3D) vuelve a la bandeja al terminar.
 *  3. El Inicio de quien trabaja en la tienda le lista sus montajes con el
 *     botón de Montajes, que abre ahí mismo esa ventana. Sin plata.
 */
import { expect, test, type Page } from "@playwright/test";
import {
  comercial, conSesion, entrar, gondola, gondolaPorParticipacion, isoDentroDe, plano, sedeUnica, sesionEnElNavegador,
  venderEntera, venderParticipacion,
} from "./sembrar";

/** Que Pendientes no se abra sola encima del Inicio. */
const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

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

/** «Lo monté», con su foto, y «Confirmar». */
async function registrarMontado(page: Page) {
  await page.getByRole("button", { name: "Lo monté" }).click();
  await page.locator('[data-formulario-montaje] input[type="file"]').first().setInputFiles({
    name: "montaje.jpg", mimeType: "image/jpeg", buffer: await foto(page),
  });
  const quien = page.getByPlaceholder("Quién reporta");
  if (await quien.count()) await quien.fill("Persona de prueba");
  await page.getByRole("button", { name: "Confirmar" }).click();
}

test("«Contrato guardado»: la planometría se adjunta ahí mismo y dice qué pasó con el aviso de montaje", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RCG");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/contratos");
  await page.getByRole("button", { name: /^GON-01·A/ }).first().click();
  await page.getByLabel("Precio total de GON-01·A").fill("1500000");
  await page.getByLabel("Proveedor").fill("Galletas del Norte");
  await page.getByRole("button", { name: "Guardar contrato" }).click();

  const guardado = page.locator('[data-guardado="contrato"]');
  await expect(guardado).toContainText("Contrato guardado");
  // Lo que falta se termina acá: la nota que mandaba a Indicadores no está.
  const terminar = page.locator("[data-terminar-la-venta]");
  await expect(terminar).toContainText("GON-01·A · adjunta la planometría y sale el aviso de montaje.");
  await expect(page.locator("[data-planometria-en-supervisar]")).toHaveCount(0);
  const pasos = page.locator("[data-que-pasa-ahora]");
  await expect(pasos).toContainText("Aviso de montaje Sale a quien monta cuando el espacio tenga su planometría: se adjunta arriba.");
  // «Ver la ficha» sigue.
  await expect(page.getByRole("button", { name: "Ver la ficha" })).toBeVisible();

  await terminar.locator('input[type="file"]').setInputFiles({ name: "planometria.png", mimeType: "image/png", buffer: PNG });
  // El mismo mensaje de la ficha (sin correo en la prueba, no se avisó a nadie y lo dice).
  await expect(terminar.locator("[data-aviso-de-montaje]")).toHaveText("No se avisó a nadie: el correo no está configurado en el servidor.");
  await expect(terminar.getByAltText("Cómo debe quedar la exhibición")).toBeVisible();
  await expect(pasos).toContainText("Aviso de montaje No se avisó a nadie: el correo no está configurado en el servidor.");
  await expect(pasos).not.toContainText("se adjunta arriba");
  // Sin salir de Contratos, y con el contrato guardado a la vista.
  await expect(page).toHaveURL(/\/contratos$/);
  await expect(guardado).toBeVisible();

  // Quedó colgada del contrato recién guardado, y ya no le falta.
  const leaseId = (await comercial(request, admin))[`${sede}-GON-01`]?.leaseId;
  const r = await request.get(`/api/leases/${leaseId}/planometria`, { headers: conSesion(admin) });
  expect((await r.json())?.filename).toBe("planometria.png");
  const pendientes: { lease_id: number }[] = await (await request.get("/api/montajes/pendientes", { headers: conSesion(admin), params: { sede } })).json();
  expect(pendientes.filter((x) => x.lease_id === leaseId)).toEqual([]);
});

test("«Contrato guardado» de un porcentaje: «Distribuir la cara» abre la distribución y vuelve a Contratos con lo que pasó", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RCP");
  await plano(request, admin, sede, [gondolaPorParticipacion(sede, "GON-01", 4)]);
  await sesionEnElNavegador(page, admin, sede);

  await page.goto("/contratos");
  await page.getByRole("button", { name: /^GON-01·A/ }).first().click();
  await page.locator(".vp.contrato").getByRole("button", { name: "25 %", exact: true }).click();
  await page.getByLabel(/^Precio (total|al mes) de GON-01·A/).fill("600000");
  await page.getByLabel("Proveedor").fill("Snacks Ricos");
  await page.getByRole("button", { name: "Guardar contrato" }).click();

  const guardado = page.locator('[data-guardado="contrato"]');
  await expect(guardado).toContainText("GON-01·A · 25 %");
  const terminar = page.locator("[data-terminar-la-venta]");
  await expect(terminar).toContainText("GON-01·A · 25 % · falta ubicarlo en la cara para que salga el aviso de montaje.");
  // Un porcentaje no pide archivo: su plano es su lugar en la cara.
  await expect(terminar.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.locator("[data-que-pasa-ahora]")).toContainText("Sale a quien monta cuando el porcentaje esté ubicado en la cara: «Distribuir la cara», arriba.");

  await terminar.getByRole("button", { name: "Distribuir la cara" }).click();
  const distribuir = page.locator('[data-distribucion][aria-label="Distribuir la cara"]');
  await expect(distribuir).toBeVisible();
  await expect(distribuir.getByText("25 % de la cara")).toBeVisible();
  await page.locator("[data-listo]").click();

  // De vuelta en Contratos, con «Contrato guardado» como estaba y lo que pasó.
  await expect(page).toHaveURL(/\/contratos$/);
  await expect(guardado).toContainText("GON-01·A · 25 %");
  await expect(page.locator('[data-terminar="distribuida"]')).toContainText(/Listo: GON-01 · cara A quedó distribuida\./);
  await expect(terminar.getByRole("button", { name: "Distribuir la cara" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Armar otro contrato" })).toBeVisible();
  await expect.poll(async () => {
    const cara = await (await request.get("/api/participaciones/cara", { headers: conSesion(admin), params: { sede, espacio: `${sede}-GON-01` } })).json();
    return `${cara.distribucion?.estado} ${cara.participaciones?.[0]?.dibujado_pb}`;
  }).toBe("confirmada 2500");
});

test("Pendientes: «Cargar planometría» abre la carga en la fila; al cargarla la fila sale y la bandeja sigue abierta", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RPP");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Snacks", valor: 800_000 });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  // Desde el Inicio, «Adjuntar» abre la bandeja con la carga de ESA fila ya abierta.
  await page.locator("[data-pendientes-de-hoy]").getByRole("button", { name: "Adjuntar" }).click();
  const bandeja = page.getByRole("dialog", { name: "Pendientes" });
  const fila = bandeja.locator('[data-aviso^="pl:"]');
  await expect(fila).toContainText("GON-01·A");
  const carga = bandeja.locator("[data-cargar-en-la-fila]");
  await expect(carga).toBeVisible();
  // El botón de la fila la cierra y la vuelve a abrir, sin ir a ningún lado.
  await fila.getByRole("button", { name: "Cargar planometría" }).click();
  await expect(carga).toHaveCount(0);
  await fila.getByRole("button", { name: "Cargar planometría" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-ficha-titulo]")).toHaveCount(0);

  await carga.locator('input[type="file"]').setInputFiles({ name: "planometria.png", mimeType: "image/png", buffer: PNG });
  await expect(bandeja.locator("[data-aviso-de-supervision]"))
    .toContainText("Listo: GON-01·A ya tiene su planometría. No se avisó a nadie: el correo no está configurado en el servidor.");
  await expect(fila).toHaveCount(0);
  await expect(bandeja).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("Pendientes: «Registrar montaje» abre el formulario de Montajes encima; al registrar, la fila sale y la bandeja sigue abierta", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RPM");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  // Arrancó hace más de 30 días y nadie reportó el montaje.
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000, desde: isoDentroDe(-45), hasta: isoDentroDe(60) });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.locator(".btn-pendientes").click();
  const bandeja = page.getByRole("dialog", { name: "Pendientes" });
  await bandeja.getByRole("button", { name: /^Corregir/ }).click();
  const fila = bandeja.locator('[data-aviso^="mv-"]');
  await expect(fila).toContainText("GON-01");
  // El verbo de Montajes, y ya no «Ir a Montajes».
  await expect(fila.getByRole("button", { name: "Ir a Montajes" })).toHaveCount(0);
  await fila.getByRole("button", { name: "Registrar montaje" }).click();

  const formulario = page.getByRole("dialog", { name: "Registrar el montaje de GON-01·A" });
  await expect(formulario.locator("[data-formulario-montaje]")).toBeVisible();
  await expect(formulario).toContainText("Aseo Total");
  await expect(page).toHaveURL(/\/$/);
  await registrarMontado(page);

  await expect(formulario).toHaveCount(0);
  await expect(bandeja).toBeVisible();
  await expect(bandeja.locator("[data-aviso-de-supervision]")).toContainText("Listo: GON-01·A quedó reportado como montado.");
  await expect(bandeja.locator('[data-aviso^="mv-"]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => {
    const filas: { space_code: string; estado: string }[] = await (await request.get("/api/mounts/", { headers: conSesion(admin) })).json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }, { timeout: 20_000 }).toBe("montado");
});

test("Pendientes: «Resolver» de lo que no se pudo montar abre su registro ahí mismo, y al cerrarlo vuelve la bandeja", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RPR");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const r = await request.post("/api/mounts/", {
    headers: conSesion(admin),
    multipart: { estado: "no_montado", space_code: `${sede}-GON-01`, motivo: "sin_material", reportado_por: "Prueba", nota: "No llegó el material" },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.locator(".btn-pendientes").click();
  const bandeja = page.getByRole("dialog", { name: "Pendientes" });
  const fila = bandeja.locator('[data-aviso^="nm-"]');
  await expect(fila).toContainText("GON-01");
  await fila.getByRole("button", { name: "Resolver" }).click();

  const registro = page.getByRole("dialog", { name: "Verificar el montaje" });
  await expect(registro).toContainText("No se pudo montar");
  await expect(registro.locator("[data-resolver-montaje]")).toContainText("Reclámale el material al proveedor");
  await expect(page).toHaveURL(/\/$/);
  // «Registrar de nuevo» abre el formulario, también acá.
  await registro.getByRole("button", { name: "Registrar de nuevo" }).click();
  const formulario = page.getByRole("dialog", { name: "Registrar el montaje de GON-01·A" });
  await expect(formulario.getByRole("button", { name: "Lo monté" })).toBeVisible();
  await formulario.getByRole("button", { name: "Volver" }).click();
  await expect(formulario).toHaveCount(0);
  await expect(bandeja).toBeVisible();
  await expect(fila).toBeVisible();
});

test("Pendientes: «Distribuir» sale al 3D y, al guardar la cara, vuelve a la bandeja (no a Indicadores)", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RPD");
  await plano(request, admin, sede, [gondolaPorParticipacion(sede, "GON-01", 4)]);
  // Empieza en 20 días: «Falta distribuir» va en «30 días», no en «Hoy».
  await venderParticipacion(request, admin, sede, `${sede}-GON-01`, {
    proveedor: "Snacks Ricos", puntosBasicos: 3000, valor: 800_000, desde: isoDentroDe(20), hasta: isoDentroDe(80),
  });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.locator(".btn-pendientes").click();
  const bandeja = page.getByRole("dialog", { name: "Pendientes" });
  await bandeja.getByRole("button", { name: /^30 días/ }).click();
  await bandeja.getByRole("button", { name: "Distribuir" }).click();
  await expect(page.locator('[data-distribucion][aria-label="Distribuir la cara"]')).toBeVisible();
  await page.locator("[data-listo]").click();

  // De vuelta en el Inicio, con la bandeja abierta en el grupo donde estaba.
  await expect(page).toHaveURL(/\/$/);
  await expect(bandeja).toBeVisible();
  await expect(bandeja.locator("[data-aviso-de-distribucion]")).toContainText("Listo: GON-01 · cara A quedó distribuida.");
  await expect(bandeja.getByRole("button", { name: /^30 días/ })).toHaveAttribute("aria-pressed", "true");
});

test("el Inicio del trabajador: cada montaje con su botón de Montajes, que abre el formulario ahí mismo; sin plata", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RIT");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 987_654 });
  await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Snacks", valor: 876_543 });
  // GON-02 no se pudo montar: su fila lleva «Ver registro», como en Montajes.
  const r = await request.post("/api/mounts/", {
    headers: conSesion(admin),
    multipart: { estado: "no_montado", space_code: `${sede}-GON-02`, motivo: "sin_material", reportado_por: "Prueba" },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  const panel = page.locator("[data-pendientes-de-hoy]");
  // Los mismos que cuenta «Montajes por resolver».
  await expect(page.locator('[data-cifra-inicio="Montajes por resolver"] .valor')).toHaveText("2");
  await expect(panel.locator(".ini-lista li")).toHaveCount(2);
  await expect(panel.getByRole("heading")).toHaveText("Pendientes de hoy · 2");
  const sinMontar = panel.locator(".ini-lista li").filter({ hasText: "GON-01·A" });
  await expect(sinMontar).toContainText("Sin montar");
  await expect(sinMontar).toContainText("Aseo Total");
  const noSePudo = panel.locator(".ini-lista li").filter({ hasText: "GON-02·A" });
  await expect(noSePudo).toContainText("No se pudo");
  // Ni un valor: quien trabaja en la tienda nunca ve plata.
  await expect(page.locator("[data-inicio]")).not.toContainText(/\$|987|876/);

  // «Ver registro» abre el registro encima del Inicio (no verifica: es de administración).
  await noSePudo.getByRole("button", { name: "Ver registro" }).click();
  const registro = page.getByRole("dialog", { name: "Verificar el montaje" });
  await expect(registro.locator("[data-resolver-montaje]")).toContainText("Avísale a quien administra la sede");
  await expect(registro.getByRole("button", { name: "Guardar la verificación" })).toHaveCount(0);
  await registro.getByRole("button", { name: "Cerrar" }).click();

  // «Registrar montaje» abre el formulario de Montajes sin salir del Inicio.
  await sinMontar.getByRole("button", { name: "Registrar montaje" }).click();
  await expect(page).toHaveURL(/\/$/);
  const formulario = page.locator("[data-formulario-montaje]");
  await expect(formulario).toContainText("Aseo Total");
  await expect(formulario).not.toContainText(/\$|987/);
  // «Volver» deja en el Inicio.
  await formulario.getByRole("button", { name: "Volver" }).click();
  await expect(panel).toBeVisible();
  await sinMontar.getByRole("button", { name: "Registrar montaje" }).click();
  await registrarMontado(page);

  // De vuelta en el Inicio: el «Listo», y el montaje ya no está en la lista.
  await expect(page.locator("[data-aviso-del-inicio]")).toContainText("Listo: GON-01·A quedó reportado como montado.");
  await expect(panel.locator(".ini-lista li")).toHaveCount(1);
  await expect(page.locator('[data-cifra-inicio="Montajes por resolver"] .valor')).toHaveText("1");
  await expect.poll(async () => {
    const filas: { space_code: string; estado: string }[] = await (await request.get("/api/mounts/", { headers: conSesion(admin) })).json();
    return filas.find((m) => m.space_code === `${sede}-GON-01`)?.estado ?? null;
  }, { timeout: 20_000 }).toBe("montado");
  // Montajes sigue existiendo igual.
  await page.goto("/montajes");
  await expect(page.locator("[data-lista-montajes]")).toBeVisible();
});
