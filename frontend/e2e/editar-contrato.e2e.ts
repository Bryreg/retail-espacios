/**
 * Editar el contrato ENTERO de un proveedor con varios muebles (decisión del
 * dueño del 25 dic 2026; dibujo aprobado: MAPA §2.2 «Modo editar», §3.2 y la
 * ronda 16, dibujo 11). Detrás de «Probar el diseño nuevo» y sólo para quien
 * administra. El servidor: `POST /api/ventas/{clave}/editar`, todo o nada.
 *
 *  A. Apagado, nada cambia: la ficha no existe y Vender es el de siempre.
 *  B. Desde la ficha, «Editar» › «El contrato con …»: el Vender en modo editar
 *     con los dos muebles (lo propio en negrita), «¿Otro mueble?» y «Volver a la
 *     ficha»; se cambia lo común y un mueble; «Siguiente: revisar y avisar» dice
 *     qué cambia (antes → ahora) y a quién se le envía; «Guardar y reenviar»
 *     guarda los dos de una vez y vuelve a la ficha con el aviso, sin
 *     «Deshacer»; «Hecho hoy» trae UNA fila con «No se deshace».
 *  C. A 390: nada se desborda y los botones de abajo quedan a mano.
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «CENTRO», datos «(ejemplo)»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { conSesion, entrar, libretaDeLaSede, plano, sedeUnica, sesionEnElNavegador, type Mueble, type Sesion } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
const FOTO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

function sala(sede: string): Mueble[] {
  const v = Math.PI / 2;
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, rotY = 0, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY, w, d, h, color: "#818cf8", ...extra });
  const L: Mueble[] = [1, 2, 3, 4].map((i) => m(`GON-0${i}`, "gondola", "Góndola doble", 3 + 6.4 * i, 10.32, 7.2, 1.6, 1.8, v, { gondolaType: "double" }));
  [9.2, 15.6, 22.0, 28.4].forEach((x, i) => {
    L.push(m(`PUN-0${2 * i + 1}`, "punta", "Punta de góndola", x, 5.96, 1.6, 1.0, 1.8));
    L.push(m(`PUN-0${2 * i + 2}`, "punta", "Punta de góndola", x, 14.68, 1.6, 1.0, 1.8));
  });
  return L;
}

/** Meses enteros, como en el dibujo («1 abr 2026 – 31 mar 2027, 12 meses»):
 *  desde el primer día del mes `inicio` (relativo al de hoy), `n` meses. */
function meses(inicio: number, n: number): { desde: string; hasta: string } {
  const hoy = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()) + "T12:00:00Z");
  const a = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + inicio, 1));
  const b = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + n, 0));
  return { desde: a.toISOString().slice(0, 10), hasta: b.toISOString().slice(0, 10) };
}
const alMes = (espacio: string, mes: number, n: number) => ({ espacio, valor: mes * n, modo_precio: "mensual", valor_tecleado: mes });

const BEB = (sede: string) => (CAPTURAS ? "Bebidas del Norte (ejemplo)" : `Bebidas ${sede} (ejemplo)`);
const DUL = (sede: string) => (CAPTURAS ? "Dulces (ejemplo)" : `Dulces ${sede} (ejemplo)`);

async function planometria(api: APIRequestContext, s: Sesion, leaseId: number) {
  const r = await api.post(`/api/leases/${leaseId}/planometria`, { headers: conSesion(s), multipart: { file: { name: "plano.jpg", mimeType: "image/jpeg", buffer: FOTO } } });
  expect(r.status(), await r.text()).toBe(201);
}

/** La venta del dibujo: GON-01·A y PUN-06 de Bebidas (cada uno con sus fechas)
 *  y PUN-04 de Dulces, en UNA venta. */
async function sembrar(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  await plano(api, admin, sede, sala(sede));
  await libretaDeLaSede(api, admin, sede, { admin: [`${sede.toLowerCase()}@supermercado.ejemplo`], mercaderista: ["marta@supermercado.ejemplo"] });
  const g = meses(-8, 12), p = meses(0, 5), d = meses(0, 6);
  const r = await api.post("/api/ventas", { headers: conSesion(admin), data: {
    sede, tipo: "contrato", pedidos: [
      { proveedor: BEB(sede), correo: "trade@bebidasdelnorte.ejemplo", marca: null, ...g, lineas: [alMes(`${sede}-GON-01`, 450_000, 12)] },
      { proveedor: BEB(sede), correo: "trade@bebidasdelnorte.ejemplo", marca: null, ...p, lineas: [alMes(`${sede}-PUN-06`, 600_000, 5)] },
      { proveedor: DUL(sede), correo: "ventas@dulces.ejemplo", marca: null, ...d, lineas: [alMes(`${sede}-PUN-04`, 300_000, 6)] },
    ] } });
  expect(r.status(), await r.text()).toBe(200);
  const venta = await r.json();
  const [gon] = venta.pedidos[0].contratos.map((x: { lease_id: number }) => x.lease_id);
  const [pun6] = venta.pedidos[1].contratos.map((x: { lease_id: number }) => x.lease_id);
  const [pun4] = venta.pedidos[2].contratos.map((x: { lease_id: number }) => x.lease_id);
  for (const id of [gon, pun6, pun4]) await planometria(api, admin, id);
  return { admin, gon, pun6, pun4, g, p };
}

/** UNA sede para los tres recorridos (la lista de sedes del servidor admite
 *  hasta 100: no se suman sedes de más). Con `CAPTURAS`, la fija de cada captura. */
const sembradas = new Map<string, Awaited<ReturnType<typeof sembrar>>>();
let sedeDeLaCorrida = "";
async function laSede(api: APIRequestContext, fija: string) {
  const sede = CAPTURAS ? fija : (sedeDeLaCorrida ||= sedeUnica("ED"));
  if (!sembradas.has(sede)) sembradas.set(sede, await sembrar(api, sede));
  return { sede, s: { ...sembradas.get(sede)!, admin: await entrar(api, "admin") } };
}

async function contrato(api: APIRequestContext, s: Sesion, leaseId: number) {
  const r = await api.get(`/api/contratos/${leaseId}/edicion`, { headers: conSesion(s) });
  expect(r.status(), await r.text()).toBe(200);
  return r.json() as Promise<{ hasta: string; marca: string | null; proveedor: string; valor: number }>;
}

async function capturar(page: Page, nombre: string, completa = true) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  if (completa) {
    // El Vender es una hoja que rueda por dentro: se suma lo que esconde su área.
    const alto = await page.evaluate(() => {
      let extra = 0;
      document.querySelectorAll<HTMLElement>("*").forEach((el) => {
        const o = getComputedStyle(el).overflowY;
        if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) extra = Math.max(extra, el.scrollHeight - el.clientHeight);
      });
      return Math.ceil(Math.max(document.documentElement.scrollHeight, innerHeight + extra));
    });
    await page.setViewportSize({ width: v.width, height: Math.max(v.height, alto) });
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}

async function abrirLaEdicion(page: Page, gon: number, sede: string) {
  await page.goto(`/ventas/panel/contrato/c${gon}`);
  const ficha = page.locator("[data-ficha-del-contrato]");
  await expect(ficha.locator(".fc-bloque-tit")).toHaveText([`Contrato con ${BEB(sede)}`, `Contrato con ${DUL(sede)}`]);
  await ficha.locator('[data-menu="editar"] > button').click();
  const item = ficha.locator('[data-menu="editar"] [role="menuitem"]', { hasText: BEB(sede) });
  await expect(item).not.toHaveAttribute("aria-disabled", "true");
  await item.click();
  await expect(page.getByRole("heading", { level: 1, name: `Editar el contrato con ${BEB(sede)}` })).toBeVisible();
}

test("A: con el interruptor apagado, la ficha no existe y no hay edición entera", async ({ page, request }) => {
  const { sede, s: { admin, gon } } = await laSede(request, "CENTRO");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto(`/ventas/panel/contrato/c${gon}`);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-ficha-del-contrato]")).toHaveCount(0);
  await expect(page.locator("[data-vender-nuevo]")).toHaveCount(0);
});

test("B: el contrato entero de un proveedor, de una vez: revisar, guardar y reenviar, y vuelve a la ficha", async ({ page, request }) => {
  test.setTimeout(240_000);
  const { sede, s: { admin, gon, pun6, pun4, g } } = await laSede(request, "CENTRO");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const ediciones: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/ventas\/c\d+\/editar$/.test(r.url())) ediciones.push(r.postData() ?? "");
  });

  await abrirLaEdicion(page, gon, sede);
  const vn = page.locator("[data-vender-nuevo]");
  // Paso 2 del dibujo: lo común arriba, una fila por mueble, lo propio en negrita.
  await expect(vn.locator(".vn-comun-tit")).toHaveText("Aplica a todos los muebles salvo los que cambies");
  await expect(vn.locator(".vn-comun").getByText("Proveedor común")).toBeVisible();
  await expect(vn.locator(".vn-comun").getByLabel("Proveedor", { exact: true })).toHaveValue(BEB(sede));
  await expect(vn.locator(".vn-fm-lista .vn-fm-cod")).toHaveText([/GON-01·A$/, /PUN-06$/]);
  await expect(vn.locator(".vn-fm-lista")).not.toContainText("PUN-04");
  await expect(vn.locator(".vn-fm-lista li").nth(1).locator(".vn-fm-fechas b")).toBeVisible();
  await expect(vn.locator(".vn-fm-ley")).toHaveText("En negrita, lo propio de cada uno");
  await expect(vn.locator("[data-otro-mueble]")).toContainText("¿Otro mueble? A un contrato firmado no se le agregan muebles");
  await expect(vn.locator("[data-salir-de-la-edicion]")).toHaveText("Volver a la ficha");
  await expect(vn.locator(".vn-total")).toContainText("Contrato completo");
  await expect(vn.locator(".vn-total")).toContainText("$ 1.050.000 al mes");
  await expect(vn.locator("[data-vn-siguiente]")).toHaveText("Siguiente: revisar y avisar");
  // Un contrato firmado no pierde un mueble ni cambia cómo se vende desde aquí.
  await expect(vn.getByRole("button", { name: /^Quitar/ })).toHaveCount(0);
  await capturar(page, "app-1440-editar-paso-2", false);

  // Lo común: el «Hasta» (lo toma GON-01·A, que sigue lo común).
  const nuevoHasta = `${Number(g.hasta.slice(0, 4)) + (g.hasta.slice(5, 7) === "12" ? 1 : 0)}-${g.hasta.slice(5, 7) === "12" ? "01" : String(Number(g.hasta.slice(5, 7)) + 1).padStart(2, "0")}-28`;
  await vn.getByRole("button", { name: "Cambiar las fechas comunes" }).click();
  await expect(vn.getByRole("textbox", { name: "Desde" })).toBeDisabled();
  await expect(vn.locator("[data-desde-bloqueado]")).toHaveText("Ya arrancó: el «Desde» no se mueve.");
  await vn.locator(".vn-comun").getByRole("textbox", { name: "Hasta" }).fill(nuevoHasta);
  // Un mueble: su marca, en el lápiz.
  await vn.getByRole("button", { name: "Cambiar PUN-06" }).click();
  const ed = vn.locator(".vn-fm-editor");
  await expect(ed.getByRole("button", { name: "Igual que los demás" })).toBeVisible();
  await ed.getByLabel("Marca (opcional)").fill("Agua Clara (ejemplo)");
  await capturar(page, "app-1440-editar-lapiz-de-un-mueble", true);
  await ed.getByRole("button", { name: "Listo" }).click();
  await expect(vn.locator(".vn-fm-lista li").nth(1)).toContainText("Agua Clara (ejemplo)");

  // «Siguiente: revisar y avisar»: qué cambia y a quién se le envía.
  await vn.locator("[data-vn-siguiente]").click();
  await expect(page.getByRole("heading", { level: 1, name: "Guardar y avisar" })).toBeVisible();
  const rev = vn.locator("[data-edicion-entera]");
  await expect(rev.locator(".vn-frase")).toHaveText(`Cambia el contrato con ${BEB(sede)}:`);
  // Las fechas de GON-01·A, su total (más meses, el mismo valor al mes) y la marca de PUN-06.
  await expect(rev.locator("[data-que-cambia] li")).toHaveCount(3);
  await expect(rev.locator("[data-que-cambia]")).toContainText("GON-01·A: fechas");
  await expect(rev.locator("[data-que-cambia]")).toContainText("($ 450.000 al mes)");
  await expect(rev.locator("[data-que-cambia]")).toContainText("PUN-06: marca sin marca → Agua Clara (ejemplo)");
  await expect(rev.locator("[data-aviso-correos]")).toContainText("Comercial: gerente y administrador de");
  await expect(rev.locator("[data-aviso-correos]")).toContainText("El proveedor: trade@bebidasdelnorte.ejemplo, solo su contrato, con el asunto «Tu contrato cambió».");
  await expect(rev.locator("[data-aviso-correos]")).toContainText("Montaje: marta@supermercado.ejemplo, sin precios");
  await expect(rev.locator("[data-aviso-correos]")).toContainText("sin precios");
  await expect(rev.locator("[data-no-se-deshace]")).toHaveText("Avisa por correo: no se deshace.");
  await expect(vn.getByRole("button", { name: "No guardar" })).toBeVisible();
  await expect(vn.getByRole("button", { name: "Atrás" })).toBeVisible();
  const guardar = vn.locator("[data-guardar-entero]");
  await expect(guardar).toHaveText("Guardar y reenviar");
  await expect(guardar).toBeEnabled();
  await capturar(page, "app-1440-editar-paso-4-guardar-y-avisar", false);

  await guardar.click();
  // Vuelve a la ficha, con el aviso y sin «Deshacer».
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${gon}$`));
  const aviso = page.locator(".pv-aviso").last();
  // Lo encolado, no lo supuesto: en los recorridos el envío no está configurado.
  await expect(aviso).toContainText(`Guardaste los cambios del contrato con ${BEB(sede)}: 2 muebles.`);
  await expect(aviso).toContainText(/Les avisamos por correo a|No salió ningún correo/);
  await expect(aviso.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await capturar(page, "app-1440-editar-vuelve-a-la-ficha", false);
  // UNA llamada con los dos muebles; la base tiene los dos cambios y nada del otro proveedor.
  expect(ediciones.length).toBe(1);
  expect(JSON.parse(ediciones[0]).ediciones.length).toBe(2);
  expect((await contrato(request, admin, gon)).hasta).toBe(nuevoHasta);
  expect((await contrato(request, admin, pun6)).marca).toBe("Agua Clara (ejemplo)");
  expect((await contrato(request, admin, pun4)).proveedor).toBe(DUL(sede));

  // «Hecho hoy» del panel: UNA fila, «No se deshace».
  await page.goto("/ventas/panel");
  const hecho = page.locator("[data-hecho-hoy]");
  const fila = hecho.locator("li", { hasText: `Editaste el contrato con ${BEB(sede)}: 2 muebles` });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText("No se deshace");
});

test("C: a 390 nada se desborda y los botones de abajo quedan a mano", async ({ page, request }) => {
  test.setTimeout(240_000);
  const { sede, s: { admin, gon } } = await laSede(request, "NORTE");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirLaEdicion(page, gon, sede);
  const ancho = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await ancho()).toBeLessThanOrEqual(390);
  await expect(page.locator("[data-vn-siguiente]")).toBeVisible();
  await capturar(page, "app-390-editar-paso-2", true);
  await page.locator("[data-vender-nuevo]").getByRole("button", { name: "Cambiar PUN-06" }).click();
  await page.locator(".vn-fm-editor").getByLabel("Marca (opcional)").fill("Agua Serena (ejemplo)");
  await page.locator(".vn-fm-editor").getByRole("button", { name: "Listo" }).click();
  await page.locator("[data-vn-siguiente]").click();
  await expect(page.getByRole("heading", { level: 1, name: "Guardar y avisar" })).toBeVisible();
  expect(await ancho()).toBeLessThanOrEqual(390);
  const guardar = page.locator("[data-guardar-entero]");
  await guardar.scrollIntoViewIfNeeded();
  await expect(guardar).toBeInViewport();
  await capturar(page, "app-390-editar-paso-4", true);
});
