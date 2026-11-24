/**
 * Organización por rol (2026-11-24, pedido del dueño): cada persona tiene a
 * mano lo de su trabajo.
 *
 *  A. El Inicio de quien administra es el plano de su sede: las cifras, el
 *     plano con libre, reservado y vendido, la ficha al lado al tocar un
 *     mueble (sin nada elegido, «Pendientes de hoy»), «Cuándo se libera» y
 *     «Actividad reciente».
 *  B. La ficha de un espacio con contrato dice cómo va su montaje, con la foto,
 *     y su botón abre ahí mismo la ventana de Montajes.
 *  C. La ficha de un mueble que no se vende dice su planograma por cara, con
 *     el botón de Plano › Caras, que abre la cara ahí mismo.
 *  D. El menú de quien administra va por su trabajo; el dueño suma Equipo y
 *     Cuenta y suscripción; el trabajador sigue como antes.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  conSesion, entrar, gondola, plano, sedeUnica, sesionEnElNavegador, venderEntera, type Sesion,
} from "./sembrar";

/** Que Pendientes no se abra sola encima del Inicio. */
const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

/** Un JPEG mínimo que el servidor acepta. */
const JPEG_MINIMO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

/** Un mueble de la tienda (no se vende). */
const interno = (sede: string, code: string, cx: number) => ({
  id: `f-${sede}-${code}`, code, sede, type: "metro", label: code, rentable: false,
  cx, cz: 2, rotY: 0, w: 1, d: 1, h: 0.05, color: "#818cf8",
});

/** Publica un planograma de una pieza en la cara A, vigente desde hoy. */
async function publicarPlanograma(api: APIRequestContext, s: Sesion, sede: string, fixtureId: string) {
  const h = { headers: conSesion(s) };
  const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Lácteos", tipo: "categoria", color: "d1" } });
  expect(d.status(), await d.text()).toBe(201);
  const base = { sede, fixture_id: fixtureId, cara: "A" };
  const piezas = [{ destino_id: (await d.json()).id, pb: 4000, vertices: [[0, 0], [0.4, 0], [0.4, 1], [0, 1]] }];
  const b = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas } });
  expect(b.status(), await b.text()).toBe(200);
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const p = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 1, rige_desde: hoy } });
  expect(p.status(), await p.text()).toBe(200);
}

test("A y B: el Inicio de quien administra es el plano; la ficha va al lado y revisa el montaje ahí mismo", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ORA");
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

  // De arriba abajo: las cifras, el plano con «Pendientes de hoy» al lado,
  // «Cuándo se libera» y «Actividad reciente».
  const hoja = page.locator("[data-plano-del-inicio]");
  await expect(hoja).toBeVisible();
  await expect(page.locator('[data-cifra-inicio="Contratos activos"]')).toBeVisible();
  const clave = hoja.locator(".clave");
  for (const t of ["Libre", "Reservado", "Vendido", "Vendido en parte", "Resto de la sala"]) await expect(clave).toContainText(t);
  await expect(hoja.locator("[data-pendientes-de-hoy]")).toBeVisible();
  await expect(page.locator("[data-cuando-se-libera]")).toBeVisible();
  await expect(page.locator("[data-actividad]")).toBeVisible();

  // Tocar el mueble: su ficha al lado del plano, en el lugar de «Pendientes de hoy».
  // La tapa de la cara A (el rótulo no recibe el toque: un clic en su lugar
  // puede caer en la mitad de la B, que está al lado).
  const tapaA = hoja.locator(".lienzo g.pz[data-codigo='GON-01'] polygon[data-cara='A']").first();
  await expect(tapaA).toBeAttached();
  await tapaA.dispatchEvent("click");
  const ficha = hoja.locator("[data-ficha-al-lado]");
  await expect(ficha.locator("[data-ficha-titulo]")).toHaveText("GON-01·A");
  await expect(hoja.locator("[data-pendientes-de-hoy]")).toHaveCount(0);

  // B: el montaje, con las palabras de Montajes, la foto y su botón.
  const montaje = ficha.locator('[data-montaje-de-la-ficha="sin_verificar"]');
  await expect(montaje).toContainText("Montado, sin verificar");
  await expect(montaje.getByRole("img", { name: "Foto del montaje" })).toBeVisible();
  await montaje.getByRole("button", { name: "Verificar montaje" }).click();
  const registro = page.locator("[data-verificar-montaje]");
  await expect(registro).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await registro.getByRole("radio", { name: /Coincide/ }).click();
  await registro.getByRole("button", { name: "Guardar la verificación" }).click();
  await expect(registro.getByText("Quedó verificado: coincide.")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar" }).first().click();
  await expect(ficha.locator('[data-montaje-de-la-ficha="coincide"]')).toContainText("Verificado: coincide");

  // Volver: «Pendientes de hoy» otra vez al lado del plano.
  await ficha.locator("[data-volver-a-la-lista]").click();
  await expect(hoja.locator("[data-pendientes-de-hoy]")).toBeVisible();
});

test("C: la ficha de un mueble de la tienda dice su planograma y abre la cara como en Caras", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ORC");
  await plano(request, admin, sede, [interno(sede, "INT-01", 2), gondola(sede, "GON-01", 6)]);
  await publicarPlanograma(request, admin, sede, `f-${sede}-INT-01`);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  const hoja = page.locator("[data-plano-del-inicio]");
  const resto = hoja.locator(".lienzo g.pz[data-est='resto']");
  await expect(resto).toHaveCount(1);
  // Lo que no se vende no lleva rótulo: se toca su prisma.
  await resto.dispatchEvent("click");
  const pl = hoja.locator("[data-ficha-al-lado] [data-planograma-de-la-ficha]");
  const cara = pl.locator('[data-planograma-cara="INT-01"]');
  await expect(cara).toContainText(/Lista · versión 1 desde el/);
  await expect(cara.locator('[data-guia="sin_enviar"]')).toContainText("Sin enviar");
  await expect(cara).toContainText("Sin montar");
  await cara.getByRole("button", { name: "Ver o cambiar el reparto" }).click();
  await expect(page.locator("[data-planificar-cara]")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("D: el menú de quien administra va por su trabajo; el trabajador, como antes", async ({ page, browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ORD");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  const menu = page.locator(".menu-lateral");
  await expect(menu.locator("[data-grupo-del-menu] .rotulo-grupo")).toHaveText(["Vender", "Montar", "Seguir", "Preparar"]);
  await expect(menu.locator("[data-grupo-del-menu] .largo")).toHaveText(["Inicio", "Contratos", "Montajes", "Planogramas", "Indicadores",
    "Plano de la sede", "Mis muebles", "Tarifas"]);
  // Quien no es el dueño no tiene Equipo ni Cuenta en el menú.
  await expect(menu.locator('[data-entrada="equipo"], [data-entrada="cuenta"]')).toHaveCount(0);
  // Tarifas abre la ventana de siempre.
  await menu.locator('[data-entrada="tarifas"]').click();
  const tarifas = page.getByText("Tarifas de referencia", { exact: true });
  await expect(tarifas).toBeVisible();
  await page.getByTitle("Cerrar", { exact: true }).click();
  await expect(tarifas).toHaveCount(0);
  // Planogramas es Plano › Caras; ahí el menú es el riel, con las de siempre.
  await menu.locator('[data-modulo="caras"]').click();
  await expect(page).toHaveURL(/\/plano\/caras$/);
  await expect(page.locator("[data-caras-de-la-sede]")).toBeVisible();
  await expect(menu.locator('[data-modulo="caras"]')).toBeHidden();
  await expect(menu.locator('[data-modulo="plano"]')).toHaveAttribute("aria-current", "page");

  const worker = await entrar(request, "worker");
  const suya = await (await browser.newContext({ locale: "es-CO", timezoneId: "America/Bogota" })).newPage();
  await sesionEnElNavegador(suya, worker, sede);
  await sinPendientesDelDia(suya);
  await suya.goto("/");
  const suMenu = suya.locator(".menu-lateral");
  await expect(suMenu.locator("[data-modulo]")).toHaveCount(3);
  await expect(suMenu.locator("[data-modulo]")).toHaveText(["Inicio", "Indicadores", "Montajes"].map((t) => new RegExp(`^${t}`)));
  await expect(suMenu.locator("[data-grupo-del-menu], [data-entrada]")).toHaveCount(0);
  // Su Inicio sigue siendo su lista: sin el plano de la sede.
  await expect(suya.locator("[data-pendientes-de-hoy]")).toBeVisible();
  await expect(suya.locator("[data-plano-del-inicio]")).toHaveCount(0);
});

test("D: el dueño suma Equipo y Cuenta y suscripción, que abren Ajustes en esa sección", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ORU");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  // La sesión de administración, con el rol de la cuenta de un dueño.
  await page.addInitScript(([ses, sedeElegida]) => {
    if (sessionStorage.getItem("e2e-sembrada")) return;
    sessionStorage.setItem("e2e-sembrada", "1");
    localStorage.setItem("retail-auth-v1", JSON.stringify({
      state: {
        token: ses.token, role: ses.role, cliente: ses.cliente, clienteNombre: ses.cliente_nombre,
        rolCliente: "owner", email: "dueno@ejemplo.example", nombre: null, avisoCuenta: null, pedirConsentimiento: false, plataforma: false,
      },
      version: 0,
    }));
    localStorage.setItem("retail-fixtures-v1", JSON.stringify({ state: { sede: sedeElegida, sedes: [sedeElegida], clienteCache: ses.cliente }, version: 0 }));
  }, [admin, sede] as const);
  await sinPendientesDelDia(page);
  await page.goto("/");
  const menu = page.locator(".menu-lateral");
  await expect(menu.locator('[data-grupo-del-menu="Vender"]')).toBeVisible();
  for (const tema of ["equipo", "cuenta"] as const) {
    await menu.locator(`[data-entrada="${tema}"]`).click();
    await expect(page.locator(`[data-tema="${tema}"]`)).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(page.locator(`[data-tema="${tema}"]`)).toHaveCount(0);
  }
});
