/**
 * La ronda 17 del rediseño (MAPA §19; decisiones del dueño del 30 dic 2026).
 * Detrás de «Probar el diseño nuevo».
 *
 *  A. Apagado, nada cambia: Montajes no trae «Avisar» y el panel no existe.
 *  B. Quien monta avisa desde Montajes (las tres clases, con la foto), ve
 *     «Aviso enviado» y «Tus avisos» (sin plata). A 390, nada se desborda.
 *  C. Quien administra: la pastilla «N avisos de quien monta · Ver» y el
 *     diálogo; «Descartar» y «Sacarla de venta» se deshacen (aviso y «Hecho
 *     hoy»); lo sacado de venta baja los libres; «Venderla» abre Vender con el
 *     espacio y el proveedor; el caso C-8 en «Datos por corregir». Quien monta ve
 *     qué pasó. «A quién ofrecerle espacio» sin el ERP y su propuesta.
 *  D. Con el ERP (el quinto servidor): «Rinde más que su espacio» en la tarjeta
 *     y en la propuesta, y «Sugerencias de reparto» con «Ahora no» y su
 *     «Deshacer».
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import {
  URL_ERP, cabecera, conSesion, entrar, fundar, isoDentroDe, libretaDeLaSede, plano, sedeUnica, sesionDeCuenta, sesionEnElNavegador, slugUnico,
  type Mueble, type Sesion,
} from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
/** Un dibujo esquemático de un estante (un PNG de verdad): nada que parezca la foto de una tienda. */
function pngDeEstante(): Buffer {
  const W = 240, H = 160;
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
    for (let x = 0; x < W; x++) {
      const estante = y % 40 >= 36 || y < 4 || y >= H - 4 || x < 4 || x >= W - 4;
      const roto = y < 40 && x > 60 && x < 180;
      const [r, g, b] = estante ? [55, 65, 81] : roto ? [229, 231, 235] : (Math.floor(x / 20) % 2 ? [99, 102, 241] : [129, 140, 248]);
      f.set([r, g, b], 1 + x * 3);
    }
    filas.push(f);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(Buffer.concat(filas))), trozo("IEND", Buffer.alloc(0))]);
}
const ESTANTE = pngDeEstante();

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

function sala(sede: string, conPlanograma = false): Mueble[] {
  const v = Math.PI / 2;
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, rotY = 0, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY, w, d, h, color: "#818cf8", ...extra });
  const doble = { gondolaType: "double" };
  const L: Mueble[] = [
    m("GON-01", "gondola", "Góndola doble", 9.2, 10.32, 7.2, 1.6, 1.8, v, { ...doble, partes: { division: "participacion" } }),
    m("GON-03", "gondola", "Góndola doble", 22.0, 10.32, 7.2, 1.6, 1.8, v, doble),
    m("GON-04", "gondola", "Góndola doble", 28.4, 10.32, 7.2, 1.6, 1.8, v, doble),
    m("PUN-05", "punta", "Punta de góndola", 9.2, 5.96, 1.6, 1.0, 1.8),
    m("PUN-06", "punta", "Punta de góndola", 9.2, 14.68, 1.6, 1.0, 1.8),
    m("NEV-01", "nevera_puertas", "Nevera de puertas", 37.5, 10.8, 10.4, 1.3, 2.1, v),
  ];
  if (conPlanograma) L.push(m("GON-09", "gondola", "Góndola de la casa", 44, 10.32, 7.2, 1.6, 1.8, v, { ...doble, rentable: false }));
  return L;
}

async function vender(api: APIRequestContext, s: Sesion, sede: string, cuerpo: Record<string, unknown>) {
  const r = await api.post("/api/contratos/vender", { headers: conSesion(s), data: { sede, correo: "compras@ejemplo.co", tipo: "contrato", ...cuerpo } });
  expect(r.status(), await r.text()).toBe(200);
  const j = await r.json();
  return (j.contratos?.[0]?.lease_id ?? j.participaciones?.[0]?.lease_id) as number;
}
const entera = (espacio: string, valor: number) => ({ espacio, valor, modo_precio: "total", valor_tecleado: valor });
const pct = (cara: string, pb: number, valor: number) => ({ participacion: { cara, puntos_basicos: pb, renueva: null }, valor, modo_precio: "total", valor_tecleado: valor });

/** Las tarifas de ESTA sede (`by_sede`), las de la sede de ejemplo: las demás pruebas siguen sin tarifa. */
async function tarifas(api: APIRequestContext, s: Sesion, sede: string) {
  const actual = await (await api.get("/api/layout/rates", { headers: conSesion(s) })).json();
  const r = await api.put("/api/layout/rates", { headers: conSesion(s), data: {
    default: actual.default ?? {}, by_sede: { ...(actual.by_sede ?? {}), [sede]: { gondola: 450_000, punta: 600_000, nevera_puertas: 1_400_000 } } } });
  expect(r.status(), await r.text()).toBe(200);
}

/** Lo comercial: Galletas y Snacks en GON-01 (40 % y 30 %), Dulces en PUN-05
 *  (vence pronto) y la PUN-06 que tuvo hasta hace 23 días, Aseo en GON-03·A. */
async function sembrarVentas(api: APIRequestContext, s: Sesion, sede: string) {
  await plano(api, s, sede, sala(sede));
  await tarifas(api, s, sede);
  const c = isoDentroDe;
  await vender(api, s, sede, { proveedor: "Galletas (ejemplo)", marca: "Galletas (ejemplo)", desde: c(-60), hasta: c(180), lineas: [pct(`${sede}-GON-01`, 4000, 720_000)] });
  await vender(api, s, sede, { proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(-30), hasta: c(118), lineas: [pct(`${sede}-GON-01`, 3000, 540_000)] });
  await vender(api, s, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-180), hasta: c(3), lineas: [entera(`${sede}-PUN-05`, 3_600_000)] });
  await vender(api, s, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-200), hasta: c(-23), lineas: [entera(`${sede}-PUN-06`, 3_600_000)] });
  await vender(api, s, sede, { proveedor: "Aseo (ejemplo)", marca: "Aseo (ejemplo)", desde: c(-40), hasta: c(128), lineas: [entera(`${sede}-GON-03`, 2_700_000)] });
}

async function avisar(api: APIRequestContext, s: Sesion, sede: string, campos: Record<string, string>, foto = false) {
  const r = await api.post("/api/avisos-de-quien-monta", { headers: conSesion(s), multipart: { sede, ...campos, ...(foto ? { foto: { name: "aviso.png", mimeType: "image/png", buffer: ESTANTE } } : {}) } });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).id as number;
}

async function capturar(page: Page, nombre: string, completa = true) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  if (completa) {
    const alto = await page.evaluate(() => {
      const a = document.querySelector("[data-area-del-panel]") as HTMLElement | null;
      return a ? Math.ceil(a.getBoundingClientRect().top + a.scrollHeight + 8) : document.documentElement.scrollHeight;
    });
    await page.setViewportSize({ width: v.width, height: Math.max(v.height, alto) });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}

const sinDesborde = (page: Page, raiz: string) => page.evaluate((sel) => {
  const r = document.querySelector(sel) as HTMLElement | null;
  if (!r) return ["no está"];
  const L: string[] = [];
  if (r.scrollWidth > r.clientWidth + 1) L.push(`${sel}: ${r.scrollWidth} > ${r.clientWidth}`);
  if (document.documentElement.scrollWidth > window.innerWidth + 1) L.push(`página: ${document.documentElement.scrollWidth}`);
  return L;
}, raiz);

async function alPanel(page: Page) {
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();
  await expect(page.locator("[data-frase-del-panel]")).toContainText("muebles vendidos en");
}

test("A: con el interruptor apagado, Montajes no trae «Avisar» y no hay panel", async ({ page, request }) => {
  // Sin plano: el servidor de los recorridos junta los planos de todos y la
  // lista de sedes admite hasta 100 (`schemas/layout.py`).
  const sede = sedeUnica("RA");
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);
  await sinPendientesDelDia(page);
  await page.goto("/montajes");
  await expect(page.locator("[data-montajes]")).toBeVisible();
  await expect(page.locator("[data-abrir-avisar]")).toHaveCount(0);
  await expect(page.locator("[data-avisar]")).toHaveCount(0);
});

test("B y C: quien monta avisa y quien administra resuelve en su panel", async ({ page, request, browser }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("RB");
  const admin = await entrar(request, "admin");
  await sembrarVentas(request, admin, sede);
  await libretaDeLaSede(request, admin, sede, { admin: [], mercaderista: ["marta@ejemplo.co"] });
  const worker = await entrar(request, "worker");

  // ── B. Quien monta, en su teléfono ──
  const tel = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", timezoneId: "America/Bogota", isMobile: true, hasTouch: true });
  const p = await tel.newPage();
  await sesionEnElNavegador(p, worker, sede);
  await sinPendientesDelDia(p);
  await conDisenoNuevo(p);
  await p.goto("/montajes");
  await p.locator("[data-abrir-avisar]").click();
  const av = p.locator("[data-avisar]");
  await expect(av.getByRole("heading", { name: "¿Qué quieres avisar?" })).toBeVisible();
  await expect(av.locator(".av-opcion")).toHaveText([/Un proveedor quiere un espacio/, /Algo pasa en un espacio libre/, /El plano no coincide con la tienda/]);
  expect(await sinDesborde(p, "[data-avisar]")).toEqual([]);
  await capturar(p, "app-390-05-que-quieres-avisar", false);

  // «Un proveedor quiere un espacio».
  await av.locator(".av-opcion").nth(0).click();
  const f1 = p.locator('[data-formulario-aviso="quiere"]');
  await f1.locator('select[name="espacio"]').selectOption(`${sede}-PUN-06`);
  await f1.locator('input[name="proveedor"]').fill("Dulces (ejemplo)");
  await f1.locator('textarea[name="nota"]').fill("Me lo dijo su mercaderista: la quiere para enero.");
  await capturar(p, "app-390-07-un-proveedor-quiere", false);
  await f1.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(p.locator("[data-aviso-enviado]")).toContainText("Le llegó a quien administra, en su Panel de ventas.");
  await capturar(p, "app-390-08-aviso-enviado", false);
  // «Algo pasa en un espacio libre», con la foto.
  await p.locator("[data-abrir-avisar]").click();
  await av.locator(".av-opcion").nth(1).click();
  const f2 = p.locator('[data-formulario-aviso="puesto"]');
  await f2.locator('select[name="espacio"]').selectOption(`${sede}-GON-04-B`);
  await f2.getByText("Está dañado o no se puede usar").click();
  await f2.locator('textarea[name="nota"]').fill("El entrepaño de arriba está partido.");
  await f2.locator("[data-foto-del-aviso]").setInputFiles({ name: "aviso.png", mimeType: "image/png", buffer: ESTANTE });
  await expect(f2).toContainText("Foto tomada");
  await capturar(p, "app-390-06-algo-pasa", false);
  await f2.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(p.locator("[data-aviso-enviado]")).toBeVisible();
  // «El plano no coincide con la tienda».
  await p.locator("[data-abrir-avisar]").click();
  await av.locator(".av-opcion").nth(2).click();
  const f3 = p.locator('[data-formulario-aviso="plano"]');
  await f3.locator('select[name="espacio"]').selectOption(`${sede}-PUN-06`);
  await f3.locator('textarea[name="nota"]').fill("Junto a la PUN-06 hay una nevera que el plano no tiene.");
  await f3.getByRole("button", { name: "Enviar el aviso" }).click();
  await expect(p.locator("[data-aviso-enviado]")).toContainText("«Datos por corregir»");
  // «Tus avisos», sin plata.
  await p.getByRole("button", { name: "Ver mis avisos" }).click();
  const mios = p.locator("[data-tus-avisos] [data-mi-aviso]");
  await expect(mios).toHaveCount(3);
  await expect(mios.first()).toContainText("Por ver");
  await expect(p.locator("body")).not.toContainText("$");
  // Uno más, por la API: producto de un proveedor en GON-03·B.
  await avisar(request, worker, sede, { tipo: "puesto", que: "producto", espacio: `${sede}-GON-03-B`, proveedor: "Aseo (ejemplo)", nota: "Hay detergentes en los dos entrepaños de abajo." }, true);

  // ── C. Quien administra ──
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await alPanel(page);
  const pastilla = page.locator('[data-pastilla="avisos"] button.pv-pastilla');
  await expect(pastilla).toHaveText(/3\s*avisos de quien monta\s*Ver/);
  const libres = page.locator('[data-pastilla="libres"] button.pv-pastilla');
  const nLibres = Number((await libres.locator("b").textContent()) ?? "0");
  // El caso C-8 sube «datos por corregir» y no cuenta en las columnas.
  await expect(page.locator('[data-pastilla="corregir"] button.pv-pastilla')).toContainText("dato");
  // «A quién ofrecerle espacio», sin el ERP.
  const ofrecer = page.locator("[data-a-quien-ofrecer]");
  await expect(ofrecer).toContainText("A quién ofrecerle espacio");
  await expect(ofrecer.locator('[data-ofrecer]').first()).toBeVisible();
  await expect(ofrecer.locator(`[data-ofrecer="${sede}-PUN-06"]`)).toContainText("Ofrécesela a Dulces (ejemplo): la tuvo hasta el");
  await expect(ofrecer.locator(`[data-ofrecer="${sede}-PUN-06"]`)).toContainText("avisó hoy que la quiere.");
  await expect(ofrecer.locator("[data-sin-erp]")).toContainText("Con tu ERP conectado verías también a quién le rinde su espacio.");
  await expect(ofrecer.locator("[data-rinde]")).toHaveCount(0);
  await capturar(page, "app-1440-01-panel-de-ventas");

  // El diálogo.
  await pastilla.click();
  const dlg = page.getByRole("dialog", { name: "Avisos de quien monta (3)" });
  await expect(dlg).toBeVisible();
  const tarjetas = dlg.locator("[data-aviso-de-quien-monta]");
  await expect(tarjetas).toHaveCount(3);
  await expect(tarjetas.nth(0)).toContainText("Dulces (ejemplo) quiere PUN-06");
  await expect(tarjetas.nth(0)).toContainText("Está libre desde el");
  await expect(tarjetas.nth(0)).toContainText("al mes.");
  await expect(tarjetas.nth(0).getByRole("button")).toHaveText(["Venderla", "Ver en el plano", "Descartar"]);
  await expect(tarjetas.nth(1)).toContainText("GON-04·B está dañado");
  await expect(tarjetas.nth(1).getByRole("button")).toHaveText(["Sacarla de venta", "Descartar"]);
  await expect(tarjetas.nth(1).locator("img")).toBeVisible();
  await expect(tarjetas.nth(2)).toContainText("Hay producto de Aseo (ejemplo) en GON-03·B");
  await expect(tarjetas.nth(2).getByRole("button")).toHaveText(["Registrar su contrato", "Descartar"]);
  await expect(dlg).toContainText("«Descartar» y «Sacarla de venta» se deshacen durante 10 minutos");
  await capturar(page, "app-1440-02-avisos-de-quien-monta", false);

  // «Descartar»: se deshace (el aviso de abajo y «Hecho hoy»).
  await tarjetas.nth(0).locator("[data-descartar]").click();
  await expect(dlg).toHaveCount(0);
  const ultimo = page.locator(".pv-aviso").last();
  await expect(ultimo).toContainText(`Descartaste el aviso de quien monta sobre PUN-06.`);
  await expect(pastilla).toHaveText(/2\s*avisos de quien monta/);
  const hecho = page.locator("[data-hecho-hoy]");
  await expect(hecho.locator('[data-hecho="aviso_de_quien_monta.descartado"]')).toContainText("Descartaste el aviso de quien monta sobre PUN-06");
  await capturar(page, "app-1440-03-descartar-se-deshace");
  await ultimo.getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Listo: se deshizo.");
  await expect(pastilla).toHaveText(/3\s*avisos de quien monta/);
  await expect(hecho.locator('[data-hecho="aviso_de_quien_monta.descartado"] [data-deshacer]')).toHaveCount(0);

  // «Sacarla de venta»: baja los libres; se deshace desde «Hecho hoy».
  await pastilla.click();
  await page.getByRole("dialog").locator('[data-aviso-de-quien-monta]', { hasText: "dañado" }).locator("[data-sacar-de-venta]").click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Sacaste de venta GON-04·B: no se ofrece en Vender hasta que lo devuelvas.");
  await expect(libres.locator("b")).toHaveText(String(nLibres - 1));
  await expect(pastilla).toHaveText(/2\s*avisos de quien monta/);
  await capturar(page, "app-1440-04-sacarla-de-venta");
  const sacada = hecho.locator('[data-hecho="aviso_de_quien_monta.sacado_de_venta"]');
  await expect(sacada).toContainText("Sacaste de venta GON-04·B");
  await sacada.locator("[data-deshacer]").click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Listo: se deshizo.");
  await expect(libres.locator("b")).toHaveText(String(nLibres));
  await expect(pastilla).toHaveText(/3\s*avisos de quien monta/);
  // Esc cierra el diálogo y el foco vuelve a la pastilla.
  await pastilla.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(pastilla).toBeFocused();

  // «A quién ofrecerle espacio» → la propuesta, sin el ERP.
  await ofrecer.locator(`[data-ofrecer="${sede}-PUN-06"] [data-preparar-propuesta]`).click();
  const prop = page.locator('[data-propuesta="Dulces (ejemplo)"]');
  await expect(prop.getByRole("heading", { name: "Propuesta para Dulces (ejemplo)" })).toBeVisible();
  await expect(prop).toContainText("Tuvo PUN-06 del");
  await expect(prop).toContainText("Con tu ERP conectado verías aquí si le rinde su espacio");
  await expect(prop).toContainText("Precio que fijas tú, al mes");
  await expect(prop.getByRole("button", { name: "Venderle PUN-06" })).toBeVisible();
  await capturar(page, "app-1440-13-propuesta-sin-erp", false);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();

  // C-8 en «Datos por corregir»: arriba, con «Abrir Diseñar el plano» y «Descartar» (se deshace).
  await page.locator('[data-pastilla="corregir"] button.pv-pastilla').click();
  const caso = page.locator("[data-caso]", { hasText: "El plano no coincide con la tienda" }).first();
  await expect(caso).toBeVisible();
  await expect(caso).toContainText("avisó hoy: «Junto a la PUN-06 hay una nevera que el plano no tiene.» (cerca de PUN-06).");
  await expect(caso.getByRole("button")).toHaveText(["Abrir Diseñar el plano", "Descartar"]);
  await capturar(page, "app-1440-c8-datos-por-corregir", false);
  await caso.getByRole("button", { name: "Descartar" }).click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Descartaste el aviso de quien monta sobre PUN-06.");
  await expect(page.locator("[data-caso]", { hasText: "El plano no coincide con la tienda" })).toHaveCount(0);
  await page.locator(".pv-aviso").last().getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator("[data-caso]", { hasText: "El plano no coincide con la tienda" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();

  // Quien monta ve qué pasó: descartado y por ver; nunca un precio.
  await page.locator('[data-pastilla="avisos"] button.pv-pastilla').click();
  await page.getByRole("dialog").locator('[data-aviso-de-quien-monta]', { hasText: "dañado" }).locator("[data-descartar]").click();
  // Con el diseño nuevo «Tus avisos» vive en «Enviadas» de su app (etapa F9, MAPA §7.4).
  await p.goto("/montajes");
  await expect(p).toHaveURL(/\/monta$/);
  await p.locator("[data-seccion-enviadas]").click();
  await expect(p.locator('[data-mi-aviso="descartado"]')).toContainText("Lo vio quien administra");
  await expect(p.locator("body")).not.toContainText("$");
  await capturar(p, "app-390-09-tus-avisos");
  expect(await sinDesborde(p, "[data-app-de-quien-monta]")).toEqual([]);

  // «Venderla»: Vender con el espacio y el proveedor del aviso.
  await page.locator('[data-pastilla="avisos"] button.pv-pastilla').click();
  await page.getByRole("dialog").locator('[data-aviso-de-quien-monta]', { hasText: "quiere" }).getByRole("button", { name: "Venderla" }).click();
  await expect(page).toHaveURL(/\/contratos|\/vender/);
  await expect(page.locator("body")).toContainText("PUN-06");

  // Quien monta no lee lo de administración.
  const r = await request.get("/api/avisos-de-quien-monta", { headers: conSesion(worker), params: { sede } });
  expect(r.status()).toBe(403);
  await tel.close();
  // La sede sale del servidor de los recorridos (va a la papelera): la lista de
  // sedes admite hasta 100 y la app junta los planos de todos.
  if (!CAPTURAS) expect((await request.delete(`/api/layout/${sede}`, { headers: conSesion(admin) })).status()).toBe(204);
});

test("D: con el ERP conectado, «Rinde más que su espacio» y «Sugerencias de reparto»", async ({ browser }) => {
  test.setTimeout(240_000);
  const contexto = await browser.newContext({ baseURL: URL_ERP, viewport: { width: 1440, height: 900 }, locale: "es-CO", timezoneId: "America/Bogota" });
  const page = await contexto.newPage();
  const api = contexto.request;
  const slug = slugUnico("r17");
  const sede = CAPTURAS ? "EJEMPLO" : "TIENDA";
  const duenia = await fundar(api, slug, CAPTURAS ? "Supermercado Ejemplo Centro (ejemplo)" : `Mercado ${slug}`, `ana@${slug}.example`);
  const h = { headers: cabecera(duenia) };
  await plano(api, duenia, sede, sala(sede, true));
  await tarifas(api, duenia, sede);
  const c = isoDentroDe;
  await vender(api, duenia, sede, { proveedor: "Galletas (ejemplo)", marca: "Galletas (ejemplo)", desde: c(-60), hasta: c(180), lineas: [pct(`${sede}-GON-01`, 4000, 720_000)] });
  await vender(api, duenia, sede, { proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(-30), hasta: c(118), lineas: [pct(`${sede}-GON-01`, 3000, 540_000)] });
  await vender(api, duenia, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-200), hasta: c(-23), lineas: [entera(`${sede}-PUN-06`, 3_600_000)] });
  // El NIT de Galletas y sus ventas: más desde que tiene su espacio.
  const provs = (await (await api.get("/api/integracion/app/proveedores", h)).json()).proveedores as { id: number; nombre: string }[];
  const gal = provs.find((x) => x.nombre === "Galletas (ejemplo)")!;
  const n = await api.put(`/api/integracion/app/proveedores/${gal.id}/nit`, { ...h, data: { nit: "900123456" } });
  expect(n.status(), await n.text()).toBe(200);
  const l = await api.post("/api/integracion/app/llaves", { ...h, data: { nombre: "ERP (ejemplo)" } });
  expect(l.status(), await l.text()).toBe(200);
  const erp = { Authorization: `Bearer ${(await l.json()).llave}` };
  const ventas: Record<string, unknown>[] = [];
  for (let i = 1; i <= 110; i++) {
    const fecha = c(-i);
    ventas.push({ sede, fecha, nit_proveedor: "900123456", valor_cop: i <= 60 ? 225_000 : 180_000 });
    ventas.push({ sede, fecha, nit_proveedor: "800111222", id_producto: "J-1", valor_cop: 1_000 });
    ventas.push({ sede, fecha, nit_proveedor: "800111222", id_producto: "A-600", valor_cop: 3_000 });
  }
  const v = await api.put("/api/integracion/v1/ventas", { headers: erp, data: { ventas } });
  expect(v.status(), await v.text()).toBe(200);
  // Un planograma que rige en GON-09·A con dos productos del ERP y uno escrito a mano.
  const destino = async (nombre: string, codigo: string | null, color: string) => {
    const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre, tipo: codigo ? "producto" : "categoria", color, ...(codigo ? { codigo_externo: codigo } : {}) } });
    expect(d.status(), await d.text()).toBe(201);
    return (await d.json()).id as number;
  };
  const jugo = await destino("Jugo de naranja 1 L (ejemplo)", "J-1", "d1");
  const agua = await destino("Agua sin gas 600 ml (ejemplo)", "A-600", "d2");
  const mano = await destino("Marca propia (ejemplo)", null, "d3");
  const base = { sede, fixture_id: `f-${sede}-GON-09`, cara: "A" };
  const franja = (a: number, b: number) => [[a, 0], [b, 0], [b, 1], [a, 1]];
  let piezas = [{ destino_id: jugo, pb: 3900, vertices: franja(0, 0.4) }, { destino_id: agua, pb: 3900, vertices: franja(0.4, 0.8) }, { destino_id: mano, pb: 1900, vertices: franja(0.8, 1) }];
  let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas } });
  expect(r.status(), await r.text()).toBe(200);
  const dib = (await r.json()).revision.dibujado as Record<string, number>;
  piezas = piezas.map((x) => ({ ...x, pb: dib[String(x.destino_id)] }));
  r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 1, piezas } });
  expect(r.status(), await r.text()).toBe(200);
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  r = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 2, rige_desde: hoy } });
  expect(r.status(), await r.text()).toBe(200);

  await sesionDeCuenta(page, duenia, sede);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await alPanel(page);
  const ofrecer = page.locator("[data-a-quien-ofrecer]");
  const fila = ofrecer.locator(`[data-ofrecer="${sede}-GON-01"]`);
  await expect(fila.locator("[data-rinde]")).toHaveText("Rinde más que su espacio");
  await expect(fila).toContainText("Ofrécele el 30 % a Galletas (ejemplo), que ya tiene el 40 %.");
  await expect(fila).toContainText("Desde que tiene su espacio vende 25 % más al día en la sede: $ 180.000 → $ 225.000, según tu ERP.");
  await expect(ofrecer.locator("[data-sin-erp]")).toHaveCount(0);
  await capturar(page, "app-1440-01-panel-de-ventas-con-erp");
  await fila.locator("[data-preparar-propuesta]").click();
  const prop = page.locator('[data-propuesta="Galletas (ejemplo)"]');
  await expect(prop.locator(".of-barras li")).toHaveCount(2);
  await expect(prop).toContainText("Con el espacio");
  await expect(prop).toContainText("Vende 25 % más al día desde que tiene su espacio.");
  await expect(prop).toContainText("Quedaría con el 70 % de la cara.");
  await expect(prop.getByRole("button", { name: "Venderle el 30 %" })).toBeVisible();
  await expect(prop).not.toContainText(/Ocupa \d+ %|Vende \d+ % de la cara|metro de anaquel/);
  await capturar(page, "app-1440-11-propuesta-rinde-mas", false);
  // La de Dulces, sin NIT.
  await page.keyboard.press("Escape");
  await ofrecer.locator(`[data-ofrecer="${sede}-PUN-06"] [data-preparar-propuesta]`).click();
  await expect(page.locator('[data-propuesta="Dulces (ejemplo)"]')).toContainText(/todavía no tiene un contrato que corra|Le falta su NIT/);
  await capturar(page, "app-1440-12-propuesta-dulces", false);

  // «Sugerencias de reparto».
  await page.goto("/planogramas/panel");
  await expect(page.locator("[data-panel-de-planogramas]")).toBeVisible();
  const sug = page.locator("[data-sugerencias]");
  const una = sug.locator(`[data-sugerencia="${sede}-GON-09"]`);
  await expect(una).toContainText(/2 de 3 productos cambian de tamaño\. El que más, (Jugo de naranja 1 L|Agua sin gas 600 ml) \(ejemplo\): de/);
  await expect(una).toContainText(/Ventas del \d{1,2} [a-z]{3} \d{4} al \d{1,2} [a-z]{3} \d{4}\./);
  await expect(sug).toContainText("Los productos escritos a mano no tienen ventas del ERP");
  await capturar(page, "app-1440-14-sugerencias-de-reparto");
  await una.locator('[data-menu="sugerencia"] > button').click();
  await una.getByRole("menuitem", { name: "Ahora no" }).click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Dejaste para el mes que viene la sugerencia de reparto de GON-09·A");
  await expect(sug).toContainText("Ninguna por revisar. La de GON-09·A vuelve el mes que viene si las ventas siguen igual.");
  await expect(page.locator('[data-hecho="planograma.sugerencia_pospuesta"]')).toContainText("Dejaste para el mes que viene");
  await capturar(page, "app-1440-15-ahora-no-se-deshace");
  await page.locator(".pv-aviso").last().getByRole("button", { name: "Deshacer" }).click();
  await expect(sug.locator(`[data-sugerencia="${sede}-GON-09"]`)).toBeVisible();
  await contexto.close();
});
