/**
 * El cierre de la etapa 5 (5 F del rediseño; dibujo aprobado: MAPA §1.1 «Tus
 * sedes» y §1.2 el buscador; plan `etapa5-plan.md` › F). Detrás de «Probar el
 * diseño nuevo» y sólo para quien administra.
 *
 *  A. Apagado, nada cambia: el buscador no trae proveedores, contratos ni
 *     atajos; `/` es el Inicio de siempre. Quien monta, con el diseño nuevo,
 *     tampoco ve contratos en el buscador.
 *  B. «Tus sedes»: «Te toca a ti» cuenta muebles y caras (la medición
 *     completa) y dice lo mismo que las insignias y las columnas; los tres
 *     primeros llevan el botón de su tarjeta y el panel lo hace al entrar
 *     («Revisar la foto», «Recordarle a …», el de planogramas); «Ver cuáles» va a
 *     la tabla con «Vence en 30 días»; «Ver las N de planogramas».
 *  C. El buscador: sus atajos, un proveedor (sus contratos en la tabla), un
 *     contrato (su ficha) y «Buscar … en todas las sedes».
 *  D. A 390 nada se desborda.
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { conSesion, entrar, isoDentroDe, libretaDeLaSede, plano, sedeUnica, sesionEnElNavegador, type Mueble, type Sesion } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";

/** Un dibujo esquemático de estante (un PNG de verdad): nada que parezca una tienda. */
function pngDeEstante(): Buffer {
  const W = 240, H = 160;
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(t));
    return Buffer.concat([l, t, c]);
  };
  const colores = [[109, 40, 217], [8, 145, 178], [134, 25, 143]];
  const filas: Buffer[] = [];
  for (let y = 0; y < H; y++) {
    const f = Buffer.alloc(1 + W * 3);
    for (let x = 0; x < W; x++) {
      const estante = y % 40 >= 36 || y < 4 || y >= H - 4 || x < 4 || x >= W - 4;
      const [r, g, b] = estante ? [55, 65, 81] : colores[Math.min(2, Math.floor((x / W) * 3))].map((v) => (Math.floor(x / 12) % 2 ? Math.min(255, v + 50) : v));
      f.set([r, g, b], 1 + x * 3);
    }
    filas.push(f);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(Buffer.concat(filas))), trozo("IEND", Buffer.alloc(0))]);
}
const PNG = { name: "estante.png", mimeType: "image/png", buffer: pngDeEstante() };

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

/** La sala: lo que se vende (dos góndolas dobles, tres puntas y una nevera) y
 *  lo que lleva planograma (una góndola doble que no se vende). */
function sala(sede: string): Mueble[] {
  const v = Math.PI / 2;
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, rotY = 0, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY, w, d, h, color: "#818cf8", ...extra });
  return [
    m("GON-02", "gondola", "Góndola doble", 15.6, 10.32, 7.2, 1.6, 1.8, v, { gondolaType: "double" }),
    m("GON-03", "gondola", "Góndola doble", 22.0, 10.32, 7.2, 1.6, 1.8, v, { gondolaType: "double" }),
    m("PUN-03", "punta", "Punta de góndola", 22.0, 5.96, 1.6, 1.0, 1.8),
    m("PUN-04", "punta", "Punta de góndola", 15.6, 14.68, 1.6, 1.0, 1.8),
    m("PUN-05", "punta", "Punta de góndola", 15.6, 5.96, 1.6, 1.0, 1.8),
    m("NEV-01", "nevera_puertas", "Nevera de puertas", 30.5, 10.8, 10.4, 1.3, 2.1, v),
    m("GON-09", "gondola", "Góndola de la casa", 6, 10.32, 7.2, 1.6, 1.8, v, { gondolaType: "double", rentable: false }),
  ];
}

async function vender(api: APIRequestContext, s: Sesion, sede: string, cuerpo: Record<string, unknown>) {
  const r = await api.post("/api/contratos/vender", { headers: conSesion(s), data: { sede, correo: "compras@ejemplo.co", tipo: "contrato", ...cuerpo } });
  expect(r.status(), await r.text()).toBe(200);
  const j = await r.json();
  return (j.contratos?.[0]?.lease_id ?? j.reservas?.[0]?.reserva_id) as number;
}
const entera = (espacio: string, valor: number) => ({ espacio, valor, modo_precio: "total", valor_tecleado: valor });
async function planometria(api: APIRequestContext, s: Sesion, leaseId: number) {
  const r = await api.post(`/api/leases/${leaseId}/planometria`, { headers: conSesion(s), multipart: { file: PNG } });
  expect(r.status(), await r.text()).toBe(201);
}

/** Una planograma publicado en la cara B de GON-09 con la foto de quien monta: «Revisar la foto». */
async function planogramaConFoto(api: APIRequestContext, admin: Sesion, sede: string) {
  const h = { headers: conSesion(admin) };
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const ids: number[] = [];
  for (const [nombre, color] of [["Galletas (ejemplo)", "d2"], ["Snacks (ejemplo)", "d3"]] as const) {
    const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre, tipo: "categoria", color, en_la_sede: true } });
    expect(d.status(), await d.text()).toBe(201);
    ids.push((await d.json()).id);
  }
  const base = { sede, fixture_id: `f-${sede}-GON-09`, cara: "B" };
  const c = await (await api.get("/api/planogramas/cara", { ...h, params: base })).json();
  let piezas = ids.map((id, i) => ({ destino_id: id, pb: 4900, vertices: [[i * 0.5, 0], [(i + 1) * 0.5, 0], [(i + 1) * 0.5, 1], [i * 0.5, 1]] }));
  let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: c.planograma.version, piezas } });
  expect(r.status(), await r.text()).toBe(200);
  const dib = (await r.json()).revision.dibujado as Record<string, number>;
  piezas = piezas.map((p) => ({ ...p, pb: dib[String(p.destino_id)] }));
  r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: c.planograma.version + 1, piezas } });
  expect(r.status(), await r.text()).toBe(200);
  const p = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: (await r.json()).planograma.version, rige_desde: hoy } });
  expect(p.status(), await p.text()).toBe(200);
  const pl = (await p.json()).planograma;
  const version = (pl.vigente ?? pl.programadas[0]).id as number;
  const e = await api.post("/api/planogramas/guia/enlace", { ...h, data: { version_id: version } });
  expect(e.status(), await e.text()).toBe(200);
  const t = { Authorization: `Bearer ${new URL((await e.json()).url).searchParams.get("t")}` };
  const f = await api.post("/api/guia/foto", { headers: t, multipart: { foto: PNG } });
  expect([200, 201], await f.text()).toContain(f.status());
  const a = await api.post("/api/guia/aviso", { headers: t, data: { estado: "montada" } });
  expect([200, 201], await a.text()).toContain(a.status());
}

/**
 * La sede del dibujo: la foto de GON-02 por revisar, un armado de 15 días en
 * NEV-01 (Lácteos), un apartado (PUN-04), dos que vencen en 30 días (PUN-05 y
 * PUN-03), y en planogramas la foto de GON-09·B y la cara A sin planograma.
 */
async function sembrar(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  const worker = await entrar(api, "worker");
  await plano(api, admin, sede, sala(sede));
  await libretaDeLaSede(api, admin, sede, { admin: [], mercaderista: ["marta@ejemplo.co"] }, ["gerencia@ejemplo.co"]);
  const c = (n: number) => isoDentroDe(n);
  const cafe = await vender(api, admin, sede, { proveedor: "Café (ejemplo)", marca: "Café (ejemplo)", desde: c(-22), hasta: c(174), lineas: [entera(`${sede}-GON-02`, 700_000)] });
  await planometria(api, admin, cafe);
  const m = await api.post("/api/mounts/", { headers: conSesion(worker), multipart: { space_code: `${sede}-GON-02`, estado: "montado", sede, foto: PNG } });
  expect(m.status(), await m.text()).toBe(201);
  const lacteos = await vender(api, admin, sede, { proveedor: "Lácteos (ejemplo)", marca: "Lácteos (ejemplo)", desde: c(-15), hasta: c(159), lineas: [entera(`${sede}-NEV-01`, 350_000)] });
  await planometria(api, admin, lacteos);
  await vender(api, admin, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", tipo: "reserva", caduca: c(2), desde: c(5), hasta: c(125), lineas: [entera(`${sede}-PUN-04`, 600_000)] });
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-180), hasta: c(3), lineas: [entera(`${sede}-PUN-05`, 600_000)] }));
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Aseo (ejemplo)", marca: "Aseo (ejemplo)", desde: c(-100), hasta: c(13), lineas: [entera(`${sede}-PUN-03`, 600_000)] }));
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Aseo (ejemplo)", marca: "Aseo (ejemplo)", desde: c(-40), hasta: c(128), lineas: [entera(`${sede}-GON-03-B`, 450_000)] }));
  await planogramaConFoto(api, admin, sede);
  return { admin, worker, lacteos };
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

async function abrir(page: Page, s: Sesion, sede: string, ruta = "/") {
  await sesionEnElNavegador(page, s, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(ruta);
}
const filaDe = (page: Page, sede: string) => page.locator(`[data-sede-fila="${sede}"]`);
/** «Te toca a ti» de la fila, ya contado (los dos paneles: muebles y caras). */
async function contado(page: Page, sede: string) {
  const f = filaDe(page, sede);
  await f.scrollIntoViewIfNeeded();
  await expect(f.locator("[data-te-toca-subtitulo]")).toHaveText(/^\d+ muebles? en ventas, \d+ caras? en planogramas$/, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  return f;
}

test("A: apagado, el buscador es el de siempre; quien monta no ve contratos", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const worker = await entrar(request, "worker");
  const sede = sedeUnica("CIA");
  await plano(request, admin, sede, sala(sede));
  await vender(request, admin, sede, { proveedor: "Lácteos (ejemplo)", marca: "Lácteos (ejemplo)", desde: isoDentroDe(-5), hasta: isoDentroDe(60), lineas: [entera(`${sede}-NEV-01`, 350_000)] });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");
  await expect(page.locator("[data-inicio]")).toBeVisible();
  await expect(page.locator("[data-tus-sedes]")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const b = page.locator("[data-buscador]");
  await expect(b).toBeVisible();
  await expect(b.locator('[data-resultado="atajo"]')).toHaveCount(0);
  await b.locator("input").fill("Lácteos");
  await expect(b.locator('[data-resultado="accion"], [data-resultado="espacio"], [data-resultado="termino"], .buscador-nada').first()).toBeVisible();
  await expect(b.locator('[data-resultado="contrato"], [data-resultado="proveedor"], [data-resultado="atajo"]')).toHaveCount(0);
  await b.locator("input").fill("NEV");
  await expect(b.locator('[data-resultado="espacio"]').first()).toBeVisible();
  await expect(b.locator('[data-resultado="contrato"]')).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Quien monta, con el diseño nuevo, queda sólo con su app (ronda 20,
  // decisión 9 A): sin «Tus sedes» y sin buscador, así que tampoco contratos
  // ni proveedores.
  const p2 = await page.context().newPage();
  await abrir(p2, worker, sede);
  await expect(p2).toHaveURL(/\/monta(\?|$)/);
  await expect(p2.locator("[data-barra-de-quien-monta]")).toBeVisible();
  await expect(p2.locator("[data-tus-sedes]")).toHaveCount(0);
  await p2.keyboard.press("Control+k");
  await p2.waitForTimeout(500);
  await expect(p2.locator("[data-buscador]")).toHaveCount(0);
  await expect(p2.getByText("Lácteos (ejemplo)", { exact: false }).filter({ hasText: "$" })).toHaveCount(0);
  await p2.close();
});

test("B: «Tus sedes» cuenta muebles y caras, y sus botones hacen lo de su tarjeta", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("CIB");
  const { admin } = await sembrar(request, sede);
  await abrir(page, admin, sede);
  let fila = await contado(page, sede);

  // La medición completa: 5 muebles en ventas (la foto, el armado de 15 días, el
  // apartado y los dos que vencen) y 2 caras en planogramas (la foto y la que
  // no tiene planograma).
  await expect(fila.locator("[data-te-toca-subtitulo]")).toHaveText("5 muebles en ventas, 2 caras en planogramas");
  await expect(fila.locator("[data-te-toca-total]")).toHaveText("7");
  // Los tres primeros, como el dibujo: dos de ventas y uno de planogramas, cada uno con su botón.
  const li = fila.locator("[data-toca-clave]");
  await expect(li).toHaveCount(3);
  await expect(li.nth(0)).toContainText("GON-02");
  await expect(li.nth(0).locator(".dn-toca-donde")).toHaveText("En ventas");
  await expect(li.nth(0).locator("a.dn-btn")).toHaveText("Revisar la foto");
  await expect(li.nth(0).locator("a.dn-btn")).toHaveClass(/dn-btn-pri/);
  await expect(li.nth(1)).toContainText("NEV-01");
  await expect(li.nth(1).locator(".dn-toca-donde")).toHaveText("En ventas: lleva 15 días sin armar");
  await expect(li.nth(1).locator("a.dn-btn")).toHaveText("Recordarle a marta@ejemplo.co");
  await expect(li.nth(2)).toContainText("GON-09·B");
  await expect(li.nth(2).locator(".dn-toca-donde")).toHaveText("En planogramas");
  await expect(li.nth(2).locator("a.dn-btn")).toHaveText("Revisar la foto");
  await expect(fila.locator("[data-ver-ventas]")).toHaveText("Ver los 5 de ventas");
  await expect(fila.locator("[data-ver-planogramas]")).toHaveText("Ver las 2 de planogramas");
  await capturar(page, "app-1440-tus-sedes", false);

  // «Revisar la foto» de ventas: el Panel de ventas con esa foto en «Revisar el armado».
  await li.nth(0).locator("a.dn-btn").click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  const armado = page.locator("[data-revisar-el-armado]");
  await expect(armado).toContainText("GON-02");
  await expect(armado).toContainText("Foto por revisar");
  // Las insignias y las columnas cuentan lo mismo que «Tus sedes».
  const barra = page.locator("[data-barra-de-la-sede]");
  await expect(barra.locator('[data-insignia="panel-ventas"]')).toHaveText("5");
  await expect(barra.locator('[data-insignia="panel-planogramas"]')).toHaveText("2");
  await expect(page.locator('[data-col="tu"] b')).toHaveText("5");

  // «Recordarle a …»: el panel le recuerda a quien monta (avisa, no se deshace).
  await page.goto("/");
  fila = await contado(page, sede);
  await fila.locator("[data-toca-clave]").nth(1).locator("a.dn-btn").click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(page.locator(".pv-aviso", { hasText: "Le recordaste a marta@ejemplo.co el armado de NEV-01." })).toBeVisible();
  const nevera = page.locator('[data-columna="tu"] [data-tarjeta]', { hasText: "NEV-01" });
  await expect(nevera).toContainText("le recordaste hoy");
  await expect(nevera.locator('[data-accion="ver-armado"]')).toHaveText("Ver el armado");
  // De vuelta en «Tus sedes», la tarjeta dice lo mismo que el panel.
  await page.goto("/");
  fila = await contado(page, sede);
  await expect(fila.locator("[data-toca-clave]").nth(1).locator(".dn-toca-donde")).toHaveText("En ventas: lleva 15 días sin armar · le recordaste hoy");
  await expect(fila.locator("[data-toca-clave]").nth(1).locator("a.dn-btn")).toHaveText("Ver el armado");

  // El de planogramas: el Panel de planogramas, con esa cara en «Revisar el armado».
  await fila.locator("[data-toca-clave]").nth(2).locator("a.dn-btn").click();
  await expect(page).toHaveURL(/\/planogramas\/panel$/);
  await expect(page.locator("[data-revisar-el-armado]")).toHaveAttribute("data-revisar-el-armado", `${sede}-GON-09-B`);
  await expect(page.locator('[data-col="tu"] b')).toHaveText("2");

  // «Ver cuáles»: la tabla del Panel de ventas con «Vence en 30 días».
  await page.goto("/");
  fila = await contado(page, sede);
  await fila.locator("[data-ver-cuales]").click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(page.locator('[data-chip="v30"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-chip="v30"]')).toBeFocused();
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(2);
  await expect(page.locator("[data-tabla-contratos]")).toContainText("PUN-05");
  await expect(page.locator("[data-tabla-contratos]")).toContainText("PUN-03");
  await capturar(page, "app-1440-ver-cuales");

  // «Ver las 2 de planogramas»: el Panel de planogramas.
  await page.goto("/");
  fila = await contado(page, sede);
  await fila.locator("[data-ver-planogramas]").click();
  await expect(page).toHaveURL(/\/planogramas\/panel$/);
});

test("C: el buscador lleva a la ficha, a los contratos de un proveedor y a sus atajos", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("CIC");
  const { admin, lacteos } = await sembrar(request, sede);
  // Otra sede, para «Buscar … en todas las sedes».
  const otra = CAPTURAS ? "CENTRO" : sedeUnica("CIX");
  await plano(request, admin, otra, sala(otra).slice(0, 3));
  await abrir(page, admin, sede, "/ventas/panel");
  await expect(page.locator("[data-frase-del-panel]")).toContainText("muebles vendidos en");
  await page.waitForLoadState("networkidle");
  const b = page.locator("[data-buscador]");

  // Vacío: los atajos de «Para empezar».
  await page.keyboard.press("Control+k");
  await expect(b.locator('[data-resultado="atajo"]')).toHaveCount(4);
  await expect(b.locator('[data-resultado="atajo"] b')).toHaveText(["Vender un espacio", "Lo que vence en los próximos 7 días", "Fotos por revisar", "Diseñar el plano"]);
  await expect(b.locator('[data-atajo="v7"] small')).toHaveText(`${sede}, Panel de ventas`);
  await capturar(page, "app-1440-buscador-vacio", false);
  await b.locator('[data-atajo="v7"]').click();
  await expect(b).toHaveCount(0);
  await expect(page.locator('[data-chip="v7"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(1);
  await expect(page.locator("[data-tabla-contratos]")).toContainText("PUN-05");

  // Un contrato: su ficha. Un proveedor: sus contratos en la tabla.
  await page.keyboard.press("Control+k");
  await b.locator("input").fill("lácteos");
  await expect(b.locator('[data-resultado="proveedor"]')).toHaveCount(1);
  await expect(b.locator('[data-resultado="proveedor"]')).toContainText("Lácteos (ejemplo)Sus contratos en el Panel de ventas");
  const contrato = b.locator(`[data-contrato="c${lacteos}"]`);
  await expect(contrato.locator("b")).toHaveText("Lácteos (ejemplo) en la NEV-01");
  await expect(contrato.locator("small")).toHaveText(new RegExp(`^${sede}, por armar, hasta el \\d{1,2} [a-z]{3} \\d{4}$`));
  await expect(b.locator("[data-atajo=\"todas\"]")).toContainText("Buscar «lácteos» en todas las sedes");
  await capturar(page, "app-1440-buscador-lacteos", false);
  await contrato.click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${lacteos}$`));
  await expect(page.locator(`[data-ficha-del-contrato="c${lacteos}"]`)).toContainText("NEV-01");

  await page.keyboard.press("Control+k");
  await b.locator("input").fill("Dulces");
  await b.locator('[data-resultado="proveedor"]').click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(page.locator("[data-buscar-contratos]")).toHaveValue("Dulces (ejemplo)");
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(2);

  // «Fotos por revisar»: «Revisar el armado» con la foto.
  await page.keyboard.press("Control+k");
  await b.locator('[data-atajo="fotos"]').click();
  await expect(page.locator("[data-revisar-el-armado]")).toContainText("GON-02");
  await expect(page.locator("[data-revisar-el-armado]")).toBeFocused();

  // «Buscar … en todas las sedes»: «Tus sedes», con el buscador abierto y lo escrito.
  await page.keyboard.press("Control+k");
  await b.locator("input").fill("Lácteos");
  await b.locator('[data-atajo="todas"]').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(b.locator("input")).toHaveValue("Lácteos");
  await expect(b.locator('[data-atajo="todas"]')).toHaveCount(0);
  await expect(b.locator(`[data-contrato="c${lacteos}"]`)).toBeVisible();
  await b.locator(`[data-contrato="c${lacteos}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${lacteos}$`));
});

test("D: a 390, «Tus sedes» y el buscador no se desbordan", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("CID");
  const { admin } = await sembrar(request, sede);
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page, admin, sede);
  const fila = await contado(page, sede);
  await expect(fila.locator("[data-toca-clave]")).toHaveCount(3);
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(desborde).toBeLessThanOrEqual(0);
  if (CAPTURAS) {
    // «Tus sedes» rueda por dentro: la ventana se estira a lo alto de la página.
    const alto = await page.evaluate(() => {
      const t = document.querySelector("[data-tus-sedes]") as HTMLElement;
      return Math.ceil(t.getBoundingClientRect().top + t.scrollHeight + 8);
    });
    await page.setViewportSize({ width: 390, height: Math.max(844, alto) });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURAS}/app-390-tus-sedes.png` });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.keyboard.press("Control+k");
  await page.locator("[data-buscador] input").fill("Dulces");
  await expect(page.locator('[data-buscador] [data-resultado="contrato"]').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
