/**
 * La ronda 20 del rediseño (MAPA §22; decisiones del dueño del 1 ene 2027),
 * detrás de «Probar el diseño nuevo». Una sola sede.
 *
 *  A. Diseñar el plano: sólo el último aviso trae «Deshacer» (2 A) y
 *     «Eliminar y terminar el contrato» en un paso (1 B): termina el contrato
 *     y quita el mueble; desmarcar «Se vende» de uno vendido pregunta lo mismo.
 *  B. «Editar este mueble» abre el contrato entero con ese mueble abierto (4 A).
 *  C. Quien monta, a 390: sólo la barra de su app y sin «$» (9 A); la tarea de
 *     un espacio vendido con la ruta desde la entrada (11 A); «Tomar la foto»,
 *     «¿Quedó como el dibujo?» y «Mandar la foto» queda como «Lo monté» (10 A).
 *  D. «Nuevo planograma» con el plano isométrico (11).
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «NORTE», datos «(ejemplo)»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import {
  URL_ERP, conSesion, entrarConCuenta, fundar, invitar, isoDentroDe, libretaDeLaSede, plano, sesionDeCuenta, slugUnico, venderEntera,
  type Mueble, type SesionDeCuenta,
} from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
/** Un supermercado propio (el quinto servidor), una sola sede: en las capturas
 *  sale «Supermercado Ejemplo (ejemplo)». */
const SEDE = "NORTE";
test.use({ baseURL: URL_ERP, deviceScaleFactor: CAPTURAS ? 2 : 1 });
test.describe.configure({ mode: "serial" });

/** Una foto esquemática de la punta armada: franjas de color y entrepaños. */
function fotoDeArmado(): Buffer {
  const W = 160, H = 120;
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(t));
    return Buffer.concat([l, t, c]);
  };
  const filas: Buffer[] = [];
  for (let y = 0; y < H; y++) {
    const f = Buffer.alloc(1 + W * 3);
    for (let x = 0; x < W; x++) f.set(y % 30 >= 27 ? [55, 65, 81] : x < 80 ? [109, 40, 217] : [8, 145, 178], 1 + x * 3);
    filas.push(f);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(Buffer.concat(filas))), trozo("IEND", Buffer.alloc(0))]);
}
const FOTO = fotoDeArmado();

const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()));
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});
const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();

const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, extra: Record<string, unknown> = {}): Mueble =>
  ({ id: `f-${SEDE}-${code}`, code, sede: SEDE, type, label, cx, cz, rotY: 0, w, d, h: 1.8, color: "#818cf8", ...extra });
const sala = (): Mueble[] => [
  m("GON-01", "gondola", "Góndola", 4, 6, 0.9, 4.4, { gondolaType: "double", llevaPlanograma: true }),
  m("GON-02", "gondola", "Góndola", 8, 6, 0.9, 4.4, { gondolaType: "double" }),
  m("GON-03", "gondola", "Góndola", 12, 6, 0.9, 4.4, { gondolaType: "double", llevaPlanograma: true }),
  m("PUN-01", "punta", "Punta de góndola", 4, 3.2, 0.9, 0.6),
  m("PUN-02", "punta", "Punta de góndola", 8, 3.2, 0.9, 0.6),
  m("CAJ-01", "checkout", "Caja", 5, 11, 1.5, 0.8, { rentable: false }),
  m("CAJ-02", "checkout", "Caja", 8, 11, 1.5, 0.8, { rentable: false }),
];

/** La página entera (las pantallas ruedan por dentro): se agranda la ventana. */
async function capturar(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  const alto = await page.evaluate(() => {
    let extra = 0;
    document.querySelectorAll<HTMLElement>("*").forEach((el) => {
      const o = getComputedStyle(el).overflowY;
      if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) extra = Math.max(extra, el.scrollHeight - el.clientHeight);
    });
    return Math.ceil(Math.max(document.documentElement.scrollHeight, innerHeight + extra));
  });
  await page.setViewportSize({ width: v.width, height: Math.min(Math.max(v.height, alto), 4000) });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  await page.setViewportSize(v);
}

let admin: SesionDeCuenta;
let slug = "";
let correoDeQuienMonta = "";
let contratoPun02 = 0;
test.beforeAll(async ({ playwright }) => {
  const api: APIRequestContext = await playwright.request.newContext({ baseURL: URL_ERP });
  slug = slugUnico("r20");
  admin = await fundar(api, slug, CAPTURAS ? "Supermercado Ejemplo (ejemplo)" : `Mercado ${slug}`, `ana@${slug}.example`);
  correoDeQuienMonta = `marta@${slug}.example`;
  await invitar(api, admin, correoDeQuienMonta, "worker");
  await plano(api, admin, SEDE, sala());
  await libretaDeLaSede(api, admin, SEDE, { mercaderista: [correoDeQuienMonta] });
  await venderEntera(api, admin, SEDE, `${SEDE}-PUN-01`, { proveedor: "Snacks (ejemplo)", valor: 1_800_000 });
  // Un contrato de dos muebles con Café (ejemplo), que se cobran igual.
  const r = await api.post("/api/ventas", { headers: conSesion(admin), data: {
    sede: SEDE, tipo: "contrato", pedidos: [{ proveedor: "Café (ejemplo)", correo: "compras@cafe.ejemplo", marca: null, desde: isoDentroDe(-5), hasta: isoDentroDe(120),
      lineas: [{ espacio: `${SEDE}-GON-02`, valor: 900_000, modo_precio: "total", valor_tecleado: 900_000 },
        { espacio: `${SEDE}-PUN-02`, valor: 600_000, modo_precio: "total", valor_tecleado: 600_000 }] }] } });
  expect(r.status(), await r.text()).toBe(200);
  contratoPun02 = (await r.json()).pedidos[0].contratos.find((c: { espacio: string }) => c.espacio.endsWith("PUN-02")).lease_id;
  await api.dispose();
});

test("A: Diseñar el plano: sólo el último aviso deshace, y «Eliminar y terminar el contrato»", async ({ page, request }) => {
  test.setTimeout(150_000);
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto("/plano");
  await expect(page.getByRole("heading", { name: "Diseñar el plano" })).toBeVisible();

  // ── 2 A: duplicar y rotar; sólo el último trae «Deshacer» ──
  await page.locator("svg rect[data-codigo='GON-03']").click();
  await page.locator("[data-duplicar]").click();
  await expect(ultimoAviso(page)).toContainText("Duplicaste GON-03.");
  await page.locator("[data-rotar]").click();
  await expect(ultimoAviso(page)).toContainText(/Rotaste GON-0\d\./);
  const avisos = page.locator(".pv-aviso");
  await expect(avisos).toHaveCount(2);
  await expect(avisos.nth(0).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(avisos.nth(1).getByRole("button", { name: "Deshacer" })).toHaveCount(1);
  await capturar(page, "app-2-A-solo-el-ultimo-aviso-deshace");
  // Un paso atrás: se va «Rotaste» y el de antes pasa a ser el último, con su botón.
  await avisos.nth(1).getByRole("button", { name: "Deshacer" }).click();
  await expect(avisos).toHaveCount(1);
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(1);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator("svg rect[data-codigo='GON-04']")).toHaveCount(0);

  // ── 1 B: desmarcar «Se vende» de uno vendido pregunta lo mismo (y se cancela) ──
  await page.locator("svg rect[data-codigo='PUN-02']").click();
  const vende = page.locator('[data-panel-del-mueble="PUN-02"] [data-casilla="vende"] input');
  await expect(vende).toBeChecked();
  await vende.click();
  const dejar = page.locator('[data-dialogo="eliminar-y-terminar"]');
  await expect(dejar).toContainText("¿Dejar de vender PUN-02 y terminar su contrato?");
  await expect(dejar).toContainText("PUN-02 sale de Vender espacios; sigue en el plano.");
  await dejar.getByRole("button", { name: "Cancelar" }).click();
  await expect(dejar).toHaveCount(0);
  await expect(vende).toBeChecked();

  // ── 1 B: eliminar PUN-01 termina su contrato y lo quita del plano ──
  await page.locator("svg rect[data-codigo='PUN-01']").click();
  await page.locator("[data-eliminar-mueble]").click();
  const dlg = page.locator('[data-dialogo="eliminar-y-terminar"]');
  await expect(dlg).toContainText("¿Eliminar PUN-01 y terminar su contrato?");
  await expect(dlg).toContainText("Tiene contrato con Snacks (ejemplo) hasta el");
  await expect(dlg).toContainText(/Termina hoy, \d{1,2} [a-z]{3} \d{4}, el contrato con Snacks \(ejemplo\)\./);
  await expect(dlg).toContainText("Se quita PUN-01 del plano y de Vender espacios.");
  await expect(dlg).toContainText("A quién le avisamos por correo");
  await expect(dlg).toContainText("Snacks (ejemplo): «Tu contrato terminó», solo su espacio, sin precios.");
  await expect(dlg).toContainText("No se deshace. Si fue un error, vuelve a ponerla en el plano y a venderla desde Vender.");
  await expect(dlg).not.toContainText("$");
  await capturar(page, "app-1-B-eliminar-y-terminar-el-contrato");
  await dlg.locator("[data-eliminar-y-terminar-ok]").click();
  await expect(ultimoAviso(page)).toContainText("Terminaste el contrato con Snacks (ejemplo) y quitaste PUN-01 del plano.", { timeout: 30_000 });
  await expect(ultimoAviso(page)).toContainText("No se deshace.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(page.locator("svg rect[data-codigo='PUN-01']")).toHaveCount(0);
  // En la base: el contrato terminado y el plano guardado sin PUN-01.
  const h = { headers: conSesion(admin) };
  const espacio = await (await request.get(`/api/spaces/by-code/${SEDE}-PUN-01`, { ...h, params: { si_existe: 1 } })).json();
  expect(espacio.active_lease ?? null).toBeNull();
  expect(espacio.upcoming_lease ?? null).toBeNull();
  const layout = await (await request.get(`/api/layout/${SEDE}`, h)).json();
  expect(layout.fixtures.map((f: { code: string }) => f.code)).not.toContain("PUN-01");
});

test("B: «Editar este mueble» abre el contrato entero con ese mueble abierto", async ({ page }) => {
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto(`/ventas/panel/contrato/c${contratoPun02}`);
  const ficha = page.locator("[data-ficha-del-contrato]");
  const fila = ficha.locator("li[data-mueble]", { hasText: "PUN-02" });
  await fila.locator('[data-menu="fila"] > button').click();
  await fila.locator('[role="menuitem"]', { hasText: "Editar este mueble" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Editar el contrato con Café (ejemplo)" })).toBeVisible();
  const abierta = page.locator("li.vn-fm.abierta");
  await expect(abierta).toHaveCount(1);
  await expect(abierta).toContainText("PUN-02");
  await expect(page.locator("li.vn-fm")).toHaveCount(2);
  await capturar(page, "app-4-A-contrato-entero-con-el-mueble-abierto");
});

test("C: quien monta a 390: su barra, sin plata; la ruta desde la entrada y la foto de un toque", async ({ browser, request }) => {
  test.setTimeout(150_000);
  const worker = await entrarConCuenta(request, correoDeQuienMonta, slug);
  const tel = await browser.newContext({ baseURL: URL_ERP, viewport: { width: 390, height: 844 }, locale: "es-CO", timezoneId: "America/Bogota", isMobile: true, hasTouch: true,
    deviceScaleFactor: CAPTURAS ? 2 : 1 });
  const p = await tel.newPage();
  await sesionDeCuenta(p, worker, SEDE);
  await conDisenoNuevo(p);

  // ── 9 A ──
  await p.goto("/");
  await expect(p).toHaveURL(/\/monta$/);
  const barra = p.locator("[data-barra-de-quien-monta]");
  await expect(barra).toBeVisible();
  await expect(barra.locator("[data-sede-de-quien-monta]")).toContainText(SEDE);
  await expect(p.locator("[data-barra-nueva]")).toHaveCount(0);
  await expect(p.locator("[data-barra-de-la-sede]")).toHaveCount(0);
  await expect(p.locator("[data-abrir-buscador]")).toHaveCount(0);
  const app = p.locator("[data-app-de-quien-monta]");
  await expect(app.locator('[data-tarea="contrato"]').first()).toBeVisible();
  await expect(p.locator("body")).not.toContainText("$");
  await capturar(p, "app-9-A-solo-la-barra-de-su-app-390");
  // La inicial abre «Salir» (y el interruptor de la prueba).
  await barra.locator("[data-inicial-de-quien-monta]").click();
  await expect(barra.getByRole("menuitem", { name: "Salir" })).toBeVisible();
  await expect(barra.locator("[data-fila-diseno-nuevo]")).toBeVisible();
  await p.keyboard.press("Escape");
  for (const ruta of ["/hoy", "/indicadores", "/ventas/panel"]) {
    await p.goto(ruta);
    await expect(p).toHaveURL(/\/monta\/no$/);
    await expect(app.locator("[data-vender-lo-hace]")).toContainText("Vender lo hace quien administra");
    await expect(p.locator("body")).not.toContainText("$");
  }

  // ── 11 A: la tarea de un espacio vendido, con la ruta desde la entrada ──
  await p.goto("/monta");
  const tarea = app.locator('[data-tarea="contrato"]', { hasText: "PUN-02" });
  await tarea.locator(".qm-titulo").click();
  await expect(p).toHaveURL(/\/monta\/c-/);
  const donde = app.locator("[data-donde-queda]");
  await expect(donde.locator("[data-ruta-desde-la-entrada]")).toBeVisible();
  await expect(donde.locator("[data-frase-de-la-ruta]")).toContainText(/^Entra y sigue derecho (unos \d+|1) m.*PUN-02 queda (a tu (derecha|izquierda)|al frente)\.$/);
  await expect(p.locator("body")).not.toContainText("$");
  await capturar(p, "app-11-A-tarea-ruta-desde-la-entrada-390");

  // ── 10 A: «Tomar la foto» → la cámara → «¿Quedó como el dibujo?» → «Mandar la foto» ──
  const [camara] = await Promise.all([p.waitForEvent("filechooser"), app.locator("[data-tomar-la-foto]").click()]);
  await camara.setFiles({ name: "armado.png", mimeType: "image/png", buffer: FOTO });
  const confirmar = app.locator("[data-quedo-como-el-dibujo]");
  await expect(confirmar.getByRole("heading", { name: "¿Quedó como el dibujo?" })).toBeVisible();
  await expect(confirmar).toContainText("Queda como «Lo monté», con tu foto. Sin señal, se guarda en el teléfono y se manda sola.");
  await expect(confirmar.locator("[data-tomar-otra]")).toBeVisible();
  await capturar(p, "app-10-A-camara-y-confirmar-390");
  await confirmar.locator("[data-mandar-la-foto]").click();
  await expect(app.locator("[data-foto-enviada]")).toContainText("Foto enviada");
  const mounts = await (await request.get("/api/mounts/", { headers: conSesion(worker), params: { sede: SEDE } })).json();
  expect(mounts.some((x: { space_code: string; estado: string }) => x.space_code === `${SEDE}-PUN-02` && x.estado === "montado")).toBe(true);
  await tel.close();
});

test("D: «Nuevo planograma» con el plano isométrico", async ({ page }) => {
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto("/planogramas/nuevo");
  await expect(page.locator("[data-plano-isometrico]")).toBeVisible();
  const tipo = page.locator("[data-tipo]").first();
  if (await tipo.count()) {
    await tipo.click();
    await expect(page.locator("[data-rotulo-de-cara]").first()).toBeVisible();
    await expect(page.locator(".pg-plano-pie")).toContainText(/^Iluminado: .*Toca una cara sin planograma para elegirla\.$/);
  }
  await capturar(page, "app-11-nuevo-planograma-isometrico");
});
