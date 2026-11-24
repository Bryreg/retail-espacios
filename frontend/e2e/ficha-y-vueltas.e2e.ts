/**
 * Tercera tanda de la organización por rol (2026-11-24):
 *
 *  A. «Reservado» va en azul en la clave del Inicio, y «Editar contrato»
 *     abierto desde el Inicio vuelve al Inicio («Volver al Inicio»).
 *  B. «No coincide con la tienda» en la ficha: un espacio libre se saca de
 *     venta ahí mismo; uno montado abre «Verificar montaje» con «No coincide».
 *  C. Publicar el planograma ofrece enviar la guía en la misma ventana; sin
 *     correo para mandarla, publica y lo dice.
 *  D. En el enlace de montaje, la planometría en grande se cierra con un
 *     toque afuera de la imagen.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  comercial, conSesion, enlaceDeMontaje, entrar, gondola, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera, type Sesion,
} from "./sembrar";

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

const JPEG_MINIMO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

async function reservar(api: APIRequestContext, s: Sesion, sede: string, espacio: string) {
  const r = await api.post("/api/contratos/vender", {
    headers: conSesion(s),
    data: {
      sede, proveedor: "Lácteos Andinos", correo: "compras@ejemplo.co", marca: "Lácteos Andinos", tipo: "reserva", caduca: isoDentroDe(3),
      desde: isoDentroDe(0), hasta: isoDentroDe(60),
      lineas: [{ espacio, valor: 900_000, modo_precio: "total", valor_tecleado: 900_000 }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
}

/** Toca la tapa de la cara A de un mueble del plano del Inicio. */
async function tocarCaraA(page: Page, codigo: string) {
  const tapa = page.locator(`[data-plano-del-inicio] .lienzo g.pz[data-codigo='${codigo}'] polygon[data-cara='A']`).first();
  await expect(tapa).toBeAttached();
  await tapa.dispatchEvent("click");
  const ficha = page.locator("[data-plano-del-inicio] [data-ficha-al-lado]");
  await expect(ficha.locator("[data-ficha-titulo]")).toHaveText(`${codigo}·A`);
  return ficha;
}

test("A: «Reservado» en azul, y editar un contrato desde el Inicio vuelve al Inicio", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("TTA");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Bebidas del Sur", valor: 900_000 });
  await reservar(request, admin, sede, `${sede}-GON-02`);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  // La clave: «Reservado» con su palabra y el azul de `--reservado`; lo vendido
  // en parte sigue en ámbar.
  const clave = page.locator("[data-plano-del-inicio] .clave");
  const muestra = (texto: RegExp) => clave.locator("span").filter({ hasText: texto }).first().locator("i");
  await expect(clave.locator("span").filter({ hasText: /^Reservado/ })).toContainText("1");
  await expect.poll(() => muestra(/^Reservado/).evaluate((i) => getComputedStyle(i).backgroundColor)).toBe("rgb(21, 112, 239)");
  await expect.poll(() => muestra(/^Vendido en parte/).evaluate((i) => getComputedStyle(i).backgroundColor)).not.toBe("rgb(21, 112, 239)");

  // Editar desde la ficha del Inicio: Contratos, y al guardar, «Volver al Inicio».
  const ficha = await tocarCaraA(page, "GON-01");
  await ficha.locator("[data-editar-contrato]").first().click();
  const marca = page.locator("input[aria-label='Marca']");
  await expect(marca).toBeVisible();
  await marca.fill("Bebidas frías");
  await page.getByRole("button", { name: "Guardar cambios y reenviar" }).click();
  await expect(page.locator("[data-confirmar-edicion]")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y reenviar" }).click();
  const volver = page.locator("[data-volver-a-supervisar]");
  await expect(volver).toHaveText(/Volver al Inicio/);
  await volver.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-plano-del-inicio] [data-ficha-al-lado] [data-ficha-titulo]")).toHaveText("GON-01·A");
});

test("B: «No coincide con la tienda» saca de venta un espacio libre y abre «No coincide» en uno montado", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("TTB");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const r = await request.post("/api/mounts/", {
    headers: conSesion(admin),
    multipart: { space_code: `${sede}-GON-01`, estado: "montado", sede, foto: { name: "m.jpg", mimeType: "image/jpeg", buffer: JPEG_MINIMO } },
  });
  expect(r.status(), await r.text()).toBe(201);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  // Libre en el sistema: venderlo o sacarlo de venta.
  let ficha = await tocarCaraA(page, "GON-02");
  await ficha.locator("[data-no-coincide-con-la-tienda]").click();
  let ventana = page.locator("[data-no-coincide]");
  await expect(ventana.locator("[data-opcion-no-coincide]")).toHaveCount(2);
  await expect(ventana.locator('[data-opcion-no-coincide="registrar_contrato"]')).toBeVisible();
  await ventana.getByRole("button", { name: "Sacarlo de venta" }).click();
  await expect(ventana.getByRole("status")).toContainText("quedó fuera de venta");
  await expect.poll(async () => (await comercial(request, admin))[`${sede}-GON-02`]?.status).toBe("maintenance");
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(ventana).toHaveCount(0);

  // Vendido y reportado montado: «Marcar que no coincide» abre el registro con «No coincide».
  await page.locator("[data-plano-del-inicio] [data-ficha-al-lado] [data-volver-a-la-lista]").click();
  ficha = await tocarCaraA(page, "GON-01");
  await expect(ficha.locator('[data-montaje-de-la-ficha="sin_verificar"]')).toBeVisible();
  await ficha.locator("[data-no-coincide-con-la-tienda]").click();
  ventana = page.locator("[data-no-coincide]");
  await expect(ventana.locator("[data-opcion-no-coincide]")).toHaveCount(2);
  await ventana.getByRole("button", { name: "Marcar que no coincide" }).click();
  const registro = page.locator("[data-verificar-montaje]");
  await expect(registro).toBeVisible();
  await expect(registro.getByRole("radio", { name: /No coincide/ })).toHaveAttribute("aria-checked", "true");
  await expect(registro.getByLabel("Qué hay que corregir")).toBeVisible();
});

test("C: publicar el planograma ofrece enviar la guía ahí mismo; sin correo, publica y lo dice", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("TTC");
  await plano(request, admin, sede, [{
    id: `f-${sede}-INT-01`, code: "INT-01", sede, type: "metro", label: "INT-01", rentable: false,
    cx: 2, cz: 2, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8",
  }]);
  const h = { headers: conSesion(admin) };
  const d = await request.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Lácteos", tipo: "categoria", color: "d1" } });
  expect(d.status(), await d.text()).toBe(201);
  const destino = (await d.json()).id;
  const base = { sede, fixture_id: `f-${sede}-INT-01`, cara: "A" };
  const pieza = (x: number) => [{ destino_id: destino, pb: x * 100, vertices: [[0, 0], [x / 100, 0], [x / 100, 1], [0, 1]] }];
  expect((await request.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas: pieza(40) } })).status()).toBe(200);
  const { hoy } = await (await request.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const p = await request.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 1, rige_desde: hoy } });
  expect(p.status(), await p.text()).toBe(200);
  const version = (await p.json()).planograma.version;
  const b = await request.put("/api/planogramas/borrador", { ...h, data: { ...base, version, piezas: pieza(50) } });
  expect(b.status(), await b.text()).toBe(200);

  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/plano/caras");
  const abrir = page.locator("[data-cara-de-la-lista='INT-01'] [data-abrir-cara]");
  await expect(abrir).toBeVisible();
  await abrir.click();
  const publicar = page.locator("[data-planificar-cara] [data-publicar]");
  await expect(publicar).toBeEnabled();
  await publicar.click();
  const ventana = page.locator("[data-publicar-version]");
  await expect(ventana.locator("[data-enviar-al-publicar]")).toContainText("Enviar la guía a quien corresponde");
  // La prueba no tiene correo configurado: no se marca, y el botón publica solo.
  await expect(ventana.getByText("El correo de RECABRA no está configurado")).toBeVisible();
  await expect(ventana.locator("[data-mandar-al-publicar]")).not.toBeChecked();
  await expect(ventana.locator("[data-confirmar-publicar]")).toHaveText(/Publicar versión 2/);
  await ventana.locator("[data-confirmar-publicar]").click();
  const exito = page.locator("[data-planificar-cara] [data-exito]");
  await expect(exito).toContainText("la versión 2 quedó publicada");
  await expect(exito.getByRole("button", { name: "Ver e imprimir la guía" })).toBeVisible();
  await expect(exito.getByRole("button", { name: "Mandarla a quien corresponde" })).toBeVisible();
});

test("D: en el enlace de montaje, la planometría en grande se cierra con un toque afuera", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("TTD");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total", valor: 900_000 });
  const sub = await request.post(`/api/leases/${venta.contratos[0].lease_id}/planometria`, {
    headers: conSesion(admin),
    multipart: { file: { name: "planometria.jpg", mimeType: "image/jpeg", buffer: JPEG_MINIMO } },
  });
  expect(sub.status(), await sub.text()).toBe(201);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, venta.contratos[0].lease_id));
  const ver = page.locator("[data-ver-en-grande]");
  await expect(ver).toBeVisible();
  await ver.click();
  const visor = page.locator("[data-visor-de-imagen]");
  await expect(visor.locator("img")).toBeVisible();
  await expect(page).toHaveURL(/montar=/);
  // Un toque en lo oscuro (la esquina, lejos de la imagen) vuelve al formulario.
  await visor.locator("[data-visor-fondo]").click({ position: { x: 8, y: 8 } });
  await expect(visor).toHaveCount(0);
  await expect(ver).toBeVisible();
  // «Cerrar» también.
  await ver.click();
  await expect(visor).toBeVisible();
  await visor.getByRole("button", { name: "Cerrar" }).click();
  await expect(visor).toHaveCount(0);
});
