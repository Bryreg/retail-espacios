/**
 * Planogramas con todas sus herramientas y la app de quien monta (etapa F9 del
 * rediseño; MAPA §4 y §7, dibujos 13, 17, 18, I-8 y ronda 17 dibujos 09 y 17).
 * Detrás de «Probar el diseño nuevo».
 *
 *  A. Apagado nada cambia: `/planogramas` y `/monta` llevan al Inicio.
 *  B. Quien administra: la lista y la cara, «Ubicar en la cara» con su
 *     «Deshacer», «Publicar» (no se deshace), «Historial», «Retirar» con su
 *     «Deshacer», «Sugerir el reparto» apagado sin el ERP, y «Nuevo
 *     planograma» → «Agregar productos» (escrito a mano).
 *  C. Quien monta, en el celular: «Hoy armas N cosas», la tarea del
 *     planograma con la foto, «Enviadas» con «Tus avisos», «No se pudo»,
 *     «Avisar» y «Vender lo hace quien administra». Sin plata.
 *  D. Con el ERP conectado (en el mismo recorrido, otra cara): «De las ventas»,
 *     «Sugerir el reparto según ventas» y «Pasar al borrador» con su «Deshacer».
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO» del «Supermercado
 * Ejemplo (ejemplo)»). B, C y D corren en el quinto servidor, en un supermercado
 * propio; A no dibuja plano.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import {
  URL_ERP, cabecera, conSesion, entrar, entrarConCuenta, fundar, invitar, isoDentroDe, libretaDeLaSede, plano, sesionDeCuenta,
  sesionEnElNavegador, slugUnico, venderEntera, type Mueble, type Sesion,
} from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";

/** Un dibujo esquemático de la cara armada: franjas de color y entrepaños. */
function pngDeArmado(): Buffer {
  const W = 120, H = 80;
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
    for (let x = 0; x < W; x++) f.set(y % 20 >= 18 ? [55, 65, 81] : x < 60 ? [109, 40, 217] : [8, 145, 178], 1 + x * 3);
    filas.push(f);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(Buffer.concat(filas))), trozo("IEND", Buffer.alloc(0))]);
}
const FOTO = pngDeArmado();

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

function sala(sede: string): Mueble[] {
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY: 0, w, d, h, color: "#818cf8", rentable: false, ...extra });
  return [
    m("GON-09", "gondola", "Góndola de la casa", 6, 3, 7.2, 1.6, 1.8, { gondolaType: "double" }),
    m("GON-10", "gondola", "Góndola mural", 6, 8, 7.2, 0.6, 1.8, { gondolaType: "wall" }),
    m("NEV-02", "nevera_puertas", "Nevera de puertas", 16, 8, 3.2, 1.0, 2.1),
    m("NEV-03", "nevera_puertas", "Nevera de puertas", 21, 8, 3.2, 1.0, 2.1),
    { ...m("PUN-01", "punta", "Punta de góndola", 28, 3, 1.6, 1.0, 1.8), rentable: true },
  ];
}

/** Los productos y las caras publicadas (franjas verticales con el % que dibujan). */
async function sembrar(api: APIRequestContext, s: Sesion, sede: string, productos: { nombre: string; color: string; codigo?: string }[],
  caras: { code: string; cara: "A" | "B"; con: string[] }[]) {
  const h = { headers: conSesion(s) };
  const ids: Record<string, number> = {};
  for (const p of productos) {
    const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: p.nombre, tipo: p.codigo ? "producto" : "categoria", color: p.color, en_la_sede: true, ...(p.codigo ? { codigo_externo: p.codigo } : {}) } });
    expect(d.status(), await d.text()).toBe(201);
    ids[p.nombre] = (await d.json()).id;
  }
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const versiones: Record<string, number> = {};
  for (const c of caras) {
    const base = { sede, fixture_id: `f-${sede}-${c.code}`, cara: c.cara };
    const cara = await (await api.get("/api/planogramas/cara", { ...h, params: base })).json();
    const ancho = 1 / c.con.length;
    let piezas = c.con.map((n, i) => ({ destino_id: ids[n], pb: Math.floor(10000 / c.con.length) - 100, vertices: [[i * ancho, 0], [(i + 1) * ancho, 0], [(i + 1) * ancho, 1], [i * ancho, 1]] }));
    let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: cara.planograma.version, piezas } });
    expect(r.status(), await r.text()).toBe(200);
    const dib = (await r.json()).revision.dibujado as Record<string, number>;
    piezas = piezas.map((p) => ({ ...p, pb: dib[String(p.destino_id)] }));
    r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: cara.planograma.version + 1, piezas } });
    expect(r.status(), await r.text()).toBe(200);
    const p = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: (await r.json()).planograma.version, rige_desde: hoy } });
    expect(p.status(), await p.text()).toBe(200);
    versiones[`${c.code}-${c.cara}`] = (await p.json()).planograma.vigente.id;
  }
  return versiones;
}

async function capturar(page: Page, nombre: string, completa = true) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  if (completa) {
    const alto = await page.evaluate(() => {
      const a = (document.querySelector("[data-area-del-panel]") ?? document.querySelector("[data-area-de-quien-monta]")) as HTMLElement | null;
      return a ? Math.ceil(a.getBoundingClientRect().top + a.scrollHeight + 8) : document.documentElement.scrollHeight;
    });
    await page.setViewportSize({ width: v.width, height: Math.max(v.height, Math.min(alto, 4000)) });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}
const ultimoAviso = (page: Page) => page.locator("[data-aviso]").last();

test("A: apagado, «/planogramas» y «/monta» llevan al Inicio", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  await sesionEnElNavegador(page, admin);
  await sinPendientesDelDia(page);
  for (const ruta of ["/planogramas", "/planogramas/GON-09-A", "/monta"]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/$/);
  }
  await expect(page.locator("[data-planogramas]")).toHaveCount(0);
  await expect(page.locator("[data-app-de-quien-monta]")).toHaveCount(0);
});

test("B, C y D: Planogramas con sus herramientas, quien monta en su celular y el ERP", async ({ browser }) => {
  test.setTimeout(300_000);
  // En un supermercado propio (el quinto servidor): su nombre sale en la barra.
  const contexto = await browser.newContext({ baseURL: URL_ERP, viewport: { width: 1440, height: 900 }, locale: "es-CO", timezoneId: "America/Bogota" });
  const page = await contexto.newPage();
  const request = contexto.request;
  const slug = slugUnico("plb");
  const sede = CAPTURAS ? "EJEMPLO" : "TIENDA";
  const admin = await fundar(request, slug, CAPTURAS ? "Supermercado Ejemplo (ejemplo)" : `Mercado ${slug}`, `ana@${slug}.example`);
  const correoDeMarta = `marta@${slug}.example`;
  await invitar(request, admin, correoDeMarta, "worker");
  await plano(request, admin, sede, sala(sede));
  await libretaDeLaSede(request, admin, sede, { mercaderista: [correoDeMarta] });
  const versiones = await sembrar(request, admin, sede, [
    { nombre: "Gaseosa cola 1,5 L (ejemplo)", color: "d1" }, { nombre: "Agua sin gas 600 ml (ejemplo)", color: "d2" },
    { nombre: "Jugo de naranja 1 L (ejemplo)", color: "d3" }, { nombre: "Té frío 500 ml (ejemplo)", color: "d4" },
  ], [
    { code: "GON-09", cara: "A", con: ["Gaseosa cola 1,5 L (ejemplo)", "Agua sin gas 600 ml (ejemplo)", "Jugo de naranja 1 L (ejemplo)", "Té frío 500 ml (ejemplo)"] },
    { code: "GON-10", cara: "A", con: ["Agua sin gas 600 ml (ejemplo)", "Té frío 500 ml (ejemplo)"] },
  ]);
  await venderEntera(request, admin, sede, `${sede}-PUN-01`, { proveedor: "Lácteos (ejemplo)", valor: 1_200_000, desde: isoDentroDe(-1) });

  // ── B. Quien administra ──
  await sesionDeCuenta(page, admin, sede);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/planogramas");
  const raiz = page.locator("[data-planogramas]");
  await expect(raiz.locator("[data-la-cara]")).toBeVisible();
  await expect(raiz).toContainText("Solo los muebles que llevan planograma en");
  await expect(page.locator('[data-vistas-de-la-pestana] button', { hasText: "Caras" })).toBeVisible();
  await raiz.locator('[data-cara-de-la-lista="GON-09-A"]').click();
  await expect(page).toHaveURL(/\/planogramas\/GON-09-A$/);
  await expect(raiz.locator("[data-guia-numerada] tbody tr")).toHaveCount(4);
  await expect(raiz.locator("[data-version-de-la-cara]")).toContainText("versión 1, publicada el");
  // Sin el ERP, «Sugerir el reparto» queda apagado y dice qué falta.
  await expect(raiz.locator('[data-herramienta="sugerir"]')).toHaveAttribute("aria-disabled", "true");
  await expect(raiz.locator('[data-herramienta="sugerir"]')).toHaveAttribute("title", "Necesita las ventas de tu ERP: conéctalo en Configuración › Conexiones.");
  await expect(raiz).not.toContainText("$");
  await capturar(page, "app-1440-13-planogramas");

  // «Ubicar en la cara»: un frente más para el 1 va al borrador, y se deshace.
  await raiz.locator('[data-herramienta="ubicar"]').click();
  await expect(raiz.locator("[data-ayuda-ubicar]")).toContainText("Cada frente es el 5 % de la cara");
  const antes = await raiz.locator('[data-producto-de-la-guia="1"] td').nth(3).textContent();
  await raiz.locator('[data-frente-mas="1"]').click();
  await expect(page).toHaveURL(/\/planogramas\/GON-09-A\/borrador\?ubicar=1$/);
  await expect(ultimoAviso(page)).toContainText("Un frente más para Gaseosa cola 1,5 L (ejemplo)");
  await expect(raiz).toHaveAttribute("data-modo", "borrador");
  await expect(raiz.locator("[data-version-de-la-cara]")).toHaveText("borrador de la versión 2");
  await expect(raiz.locator('[data-producto-de-la-guia="1"] td').nth(3)).not.toHaveText(antes ?? "");
  await capturar(page, "app-1440-13b-ubicar-en-la-cara");
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");
  await raiz.locator('[data-frente-mas="1"]').click();
  await expect(ultimoAviso(page)).toContainText("Un frente más");
  // «Publicar»: le llega la guía a quien monta y no se deshace.
  await raiz.locator("[data-publicar]").click();
  await expect(ultimoAviso(page)).toContainText("Publicaste la versión 2: rige desde el");
  await expect(ultimoAviso(page)).toContainText("No se deshace");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/planogramas\/GON-09-A$/);
  // «Historial».
  await raiz.locator('[data-herramienta="historial"]').click();
  const hist = page.locator('[data-dialogo="historial-de-la-cara"]');
  await expect(hist.locator("[data-version]")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(hist).toHaveCount(0);
  // «Retirar el planograma publicado», con su «Deshacer».
  await raiz.locator('[data-menu="cara"] > button').click();
  await page.getByRole("menuitem", { name: "Retirar el planograma publicado…" }).click();
  const ret = page.locator('[data-dialogo="retirar-el-publicado"]');
  await expect(ret).toContainText("queda «Sin planograma publicado» (hoy rige la versión 2)");
  await ret.locator("[data-si-retirarlo]").click();
  await expect(ultimoAviso(page)).toContainText("Retiraste el planograma publicado de GON-09·A.");
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");

  // «Nuevo planograma»: el tipo, la cara, «Crear» y «Agregar productos» a mano.
  await raiz.locator("[data-nuevo-planograma]").click();
  const nuevo = page.locator("[data-nuevo-planograma]");
  await expect(nuevo.getByRole("heading", { name: "¿De qué tipo de mueble es la cara?" })).toBeVisible();
  await nuevo.locator('[data-tipo^="nevera_puertas"]').click();
  await nuevo.locator('[data-cara-sin-planograma="NEV-03"]').click();
  await expect(nuevo).toContainText("Elegida: NEV-03");
  await capturar(page, "app-1440-18-nuevo-planograma");
  await nuevo.locator("[data-crear-el-planograma]").click();
  await expect(page).toHaveURL(/\/planogramas\/NEV-03$/);
  await expect(ultimoAviso(page)).toContainText("Creaste el planograma de NEV-03, en borrador. Agrega sus productos.");
  await expect(raiz.locator("[data-cara-vacia]")).toContainText("Agrega los productos de esta cara");
  await raiz.locator("[data-agregar-vacio]").click();
  const agr = page.locator('[data-dialogo="agregar-productos"]');
  await agr.locator('[data-pestana="mano"]').click();
  await agr.locator('input[name="nombre"]').fill("Marca propia (ejemplo)");
  await capturar(page, "app-1440-4-1a-agregar-productos", false);
  await agr.locator("[data-agregar-a-la-cara]").click();
  await expect(ultimoAviso(page)).toContainText("Agregaste 1 producto: por ahora ocupa toda la cara.");
  await expect(raiz.locator("[data-guia-numerada] tbody tr")).toHaveCount(1);

  // ── C. Quien monta, en su celular ──
  const worker = await entrarConCuenta(request, correoDeMarta, slug);
  const tel = await browser.newContext({ baseURL: URL_ERP, viewport: { width: 390, height: 844 }, locale: "es-CO", timezoneId: "America/Bogota", isMobile: true, hasTouch: true });
  const p = await tel.newPage();
  await sesionDeCuenta(p, worker, sede);
  await conDisenoNuevo(p);
  await p.goto("/montajes");
  await expect(p).toHaveURL(/\/monta$/);
  const app = p.locator("[data-app-de-quien-monta]");
  await expect(app.locator("[data-hoy-armas]")).toHaveText(/^Hoy armas \d+ cosas?$/);
  await expect(app.locator('[data-tarea="planograma"]')).toHaveCount(2);
  await expect(app.locator('[data-tarea="contrato"]')).toHaveCount(1);
  await expect(app.locator('[data-tarea="contrato"]')).toContainText("Lácteos (ejemplo)");
  await expect(app.locator('[data-tarea="planograma"]').first()).toContainText("Así debe quedar. Tócalo para verlo grande.");
  await expect(app.locator("[data-seccion-hoy]")).toHaveAttribute("aria-current", "page");
  await expect(p.locator("body")).not.toContainText("$");
  await capturar(p, "app-390-17-hoy-armas");
  // La tarea de GON-10: dónde, cómo debe quedar y la foto.
  const v10 = versiones["GON-10-A"];
  await app.locator(`[data-tarea-id="p-${v10}"] [data-tomar-la-foto]`).click();
  await expect(p).toHaveURL(new RegExp(`/monta/p-${v10}$`));
  await expect(app.locator("[data-como-debe-quedar]")).toContainText("Agua sin gas 600 ml (ejemplo)");
  await expect(app.locator("[data-como-debe-quedar]")).toContainText("frentes por entrepaño");
  await capturar(p, "app-390-7-2-una-tarea");
  await app.locator("[data-foto-del-planograma]").setInputFiles({ name: "armado.png", mimeType: "image/png", buffer: FOTO });
  await expect(app.locator("[data-foto-enviada]")).toContainText("Foto enviada");
  await capturar(p, "app-390-7-3-foto-enviada", false);
  await app.getByRole("button", { name: "Volver a Hoy" }).click();
  await expect(app.locator('[data-tarea="planograma"]')).toHaveCount(1);
  // «Enviadas», con «Tus avisos».
  await app.locator("[data-seccion-enviadas]").click();
  await expect(p).toHaveURL(/\/monta\/enviadas$/);
  await expect(app.locator('[data-enviada="planograma"]')).toContainText("GON-10");
  await expect(app.locator('[data-enviada="planograma"]')).toContainText(/Enviada hoy a las/);
  await expect(app.locator("[data-tus-avisos]")).toBeVisible();
  await capturar(p, "app-390-7-4-enviadas");
  // «No se pudo» de la otra (GON-09·A, versión 2).
  await app.locator("[data-seccion-hoy]").click();
  await app.locator('[data-tarea="planograma"] [data-tomar-la-foto]').click();
  await app.locator("[data-no-se-pudo]").click();
  const nsp = app.locator("[data-no-se-pudo-armar]");
  await expect(nsp.getByRole("button", { name: "Avisar que no se pudo" })).toBeDisabled();
  await nsp.getByText("No llegó el producto").click();
  await capturar(p, "app-390-7-9-no-se-pudo", false);
  await nsp.getByRole("button", { name: "Avisar que no se pudo" }).click();
  await expect(app.locator("[data-foto-enviada]")).toContainText("Avisaste que no se pudo");
  // «Avisar» y «Vender lo hace quien administra».
  await app.locator("[data-abrir-avisar]").click();
  await expect(p.locator("[data-avisar]").getByRole("heading", { name: "¿Qué quieres avisar?" })).toBeVisible();
  await expect(p.locator("[data-avisar]")).toContainText("Ábrelo en «Hoy» y toca «No se pudo».");
  await p.goto("/contratos");
  await expect(p).toHaveURL(/\/monta\/no$/);
  await expect(app.locator("[data-vender-lo-hace]")).toContainText("Con tu cuenta ves qué armar hoy y dónde.");
  await capturar(p, "app-390-7-7-vender-lo-hace", false);
  await expect(p.locator("body")).not.toContainText("$");
  await tel.close();

  // ── D. Con el ERP conectado: «Sugerir el reparto según ventas» ──
  await sembrar(request, admin, sede, [
    { nombre: "Gaseosa sin azúcar 1,5 L (ejemplo)", color: "d1", codigo: "G-15" }, { nombre: "Agua con gas 600 ml (ejemplo)", color: "d2", codigo: "A-600" },
    { nombre: "Jugo de mango 1 L (ejemplo)", color: "d3", codigo: "J-1" }, { nombre: "Marca de la casa (ejemplo)", color: "d4" },
  ], [{ code: "GON-09", cara: "B", con: ["Gaseosa sin azúcar 1,5 L (ejemplo)", "Agua con gas 600 ml (ejemplo)", "Jugo de mango 1 L (ejemplo)", "Marca de la casa (ejemplo)"] }]);
  const h = { headers: cabecera(admin) };
  const l = await request.post("/api/integracion/app/llaves", { ...h, data: { nombre: "ERP (ejemplo)" } });
  expect(l.status(), await l.text()).toBe(200);
  const erp = { Authorization: `Bearer ${(await l.json()).llave}` };
  const ventas: Record<string, unknown>[] = [];
  for (let i = 1; i <= 91; i++) {
    const fecha = isoDentroDe(-i);
    ventas.push({ sede, fecha, nit_proveedor: "800111222", id_producto: "G-15", valor_cop: 5_000, unidades: 50 });
    ventas.push({ sede, fecha, nit_proveedor: "800111222", id_producto: "A-600", valor_cop: 2_000, unidades: 40 });
    ventas.push({ sede, fecha, nit_proveedor: "800111222", id_producto: "J-1", valor_cop: 3_000, unidades: 10 });
  }
  const v = await request.put("/api/integracion/v1/ventas", { headers: erp, data: { ventas } });
  expect(v.status(), await v.text()).toBe(200);

  await page.goto("/planogramas/GON-09-B");
  await expect(raiz.locator("[data-guia-numerada] tbody tr")).toHaveCount(4);
  // «De las ventas»: lo de cada producto con su código; lo escrito a mano, «—».
  await expect(raiz.locator("[data-guia-numerada] tbody tr").filter({ hasText: "Marca de la casa (ejemplo)" }).locator("td").nth(4)).toHaveText("—");
  await raiz.locator('[data-herramienta="sugerir"]').click();
  await expect(page).toHaveURL(/\/planogramas\/GON-09-B\/sugerir$/);
  const sug = page.locator("[data-sugerir-el-reparto]");
  await expect(sug.locator('[data-medir="mezcla"]')).toHaveAttribute("aria-checked", "true");
  await expect(sug.locator('[data-medir="margen"]')).toHaveAttribute("aria-disabled", "true");
  await expect(sug.locator("[data-periodo]")).toContainText(/Últimas 13 semanas: del \d{1,2} [a-z]{3} \d{4} al \d{1,2} [a-z]{3} \d{4}, 91 de 91 días con datos/);
  await expect(sug.locator("[data-tabla-sugerida] tbody tr")).toHaveCount(4);
  await expect(sug.locator('[data-sugerido="Marca de la casa (ejemplo)"]')).toContainText("Escrito a mano");
  await capturar(page, "app-1440-4-2-sugerir-el-reparto");
  await sug.locator('[data-medir="pesos"]').click();
  await expect(page).toHaveURL(/\/sugerir\?medir=pesos$/);
  await expect(sug.locator('[data-medir="pesos"]')).toHaveAttribute("aria-checked", "true");
  await sug.locator("[data-pasar-al-borrador]").click();
  await expect(page).toHaveURL(/\/planogramas\/GON-09-B\/borrador$/);
  await expect(page.locator("[data-aviso]").last()).toContainText("Pasaste la sugerencia al borrador de GON-09·B.");
  await expect(raiz).toHaveAttribute("data-modo", "borrador");
  await capturar(page, "app-1440-4-3-borrador-con-la-sugerencia");
  await page.locator("[data-aviso]").last().getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator("[data-aviso]").last()).toContainText("Listo: se deshizo.");
  await contexto.close();
});
