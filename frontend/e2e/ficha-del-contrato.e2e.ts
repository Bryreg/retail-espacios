/**
 * La ficha del contrato (etapa 5 B del rediseño; dibujo aprobado, MAPA §3.2;
 * ronda 15, dibujos 01 a 08; ronda 16, dibujos 15 y 17 a 19) y «Hecho hoy»
 * con las 5 últimas (ronda 18, MAPA §20). Detrás de «Probar el diseño nuevo»
 * y sólo para quien administra.
 *
 *  A. Apagado, nada cambia: `/ventas/panel/contrato/…` lleva al Inicio de siempre.
 *  B. El nombre de una fila del panel abre la ficha de la venta: el título, «2
 *     contratos, uno por proveedor», el resumen, las cinco pestañas. «Terminar
 *     contrato» trae «Solo la …», «El contrato con …» y «Toda la venta», y el
 *     diálogo dice a quién se avisa (el proveedor, sólo lo suyo; quien monta,
 *     sin precios). «Correos»: qué salió, a quién y cuándo, y «Ver el correo».
 *     «Reenviar» avisa y no se deshace. Esc vuelve al panel, con el foco donde
 *     se vino. Terminar toda la venta: el aviso sin «Deshacer» y UNA fila en
 *     «Hecho hoy» con «No se deshace».
 *  C. «Hecho hoy»: las 5 últimas y «Ver todo (N)»; «Ver menos»; el foco se queda
 *     en el enlace y la página no salta.
 *  D. Quien monta no entra a la ficha. Nada se desborda a 390.
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «CENTRO»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { conSesion, entrar, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, type Mueble, type Sesion, libretaDeLaSede } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
const FOTO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
const IMG = { name: "plano.jpg", mimeType: "image/jpeg", buffer: FOTO };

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

const entera = (espacio: string, valor: number) => ({ espacio, valor, modo_precio: "total", valor_tecleado: valor });

async function planometria(api: APIRequestContext, s: Sesion, leaseId: number) {
  const r = await api.post(`/api/leases/${leaseId}/planometria`, { headers: conSesion(s), multipart: { file: IMG } });
  expect(r.status(), await r.text()).toBe(201);
}
async function montado(api: APIRequestContext, s: Sesion, sede: string, codigo: string) {
  const r = await api.post("/api/mounts/", { headers: conSesion(s), multipart: { space_code: codigo, estado: "montado", sede, foto: { name: "foto.jpg", mimeType: "image/jpeg", buffer: FOTO } } });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).id as number;
}

/** Los proveedores de la prueba. Los proveedores y la libreta de avisos son del
 *  supermercado, no de la sede: fuera de las capturas llevan el nombre de la
 *  sede, para no pisar los de otro recorrido que corre al mismo tiempo. */
const BEB = (sede: string) => CAPTURAS ? "Bebidas del Norte (ejemplo)" : `Bebidas ${sede} (ejemplo)`;
const DUL = (sede: string) => CAPTURAS ? "Dulces (ejemplo)" : `Dulces ${sede} (ejemplo)`;

/** La venta del dibujo: tres muebles a dos proveedores, cada uno con su armado. */
async function sembrar(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  const worker = await entrar(api, "worker");
  await plano(api, admin, sede, sala(sede));
  // La libreta se completa con esta sede (sin borrar la de los demás recorridos).
  await libretaDeLaSede(api, admin, sede, { admin: [`${sede.toLowerCase()}@supermercado.ejemplo`], mercaderista: ["jorge@supermercado.ejemplo"] });
  const c = (d: number) => isoDentroDe(d);
  const r = await api.post("/api/ventas", { headers: conSesion(admin), data: {
    sede, tipo: "contrato", pedidos: [
      { proveedor: BEB(sede), correo: "trade@bebidasdelnorte.ejemplo", marca: null, desde: c(-259), hasta: c(105),
        lineas: [entera(`${sede}-GON-02`, 5_400_000), entera(`${sede}-PUN-06`, 7_200_000)] },
      { proveedor: DUL(sede), correo: "ventas@dulces.ejemplo", marca: null, desde: c(-4), hasta: c(166),
        lineas: [entera(`${sede}-PUN-04`, 3_400_000)] },
    ] } });
  expect(r.status(), await r.text()).toBe(200);
  const venta = await r.json();
  const [gon, pun6] = venta.pedidos[0].contratos.map((x: { lease_id: number }) => x.lease_id);
  const [pun4] = venta.pedidos[1].contratos.map((x: { lease_id: number }) => x.lease_id);
  for (const id of [gon, pun6, pun4]) await planometria(api, admin, id);
  const m = await montado(api, worker, sede, `${sede}-GON-02`);
  const v = await api.post(`/api/mounts/${m}/verificar`, { headers: conSesion(admin), data: { resultado: "coincide" } });
  expect(v.status(), await v.text()).toBe(200);
  await montado(api, worker, sede, `${sede}-PUN-06`);
  return { admin, worker, gon, pun6, pun4 };
}

/** Para las capturas: lo sembrado se hizo AYER (como en el dibujo). */
function loSembradoFueAyer(sede: string) {
  const bd = process.env.BD_DE_CAPTURA;
  if (!bd) return;
  execFileSync(process.env.E2E_PYTHON || "python3", ["-c", `
import sqlite3, sys
from datetime import datetime, timedelta
c = sqlite3.connect(sys.argv[1]); s = sys.argv[2] + "-"
for i, at, e, d in c.execute("select id, at, entidad_id, detalle from audit_log").fetchall():
    if s in (e or "") + " " + (d or ""):
        c.execute("update audit_log set at = ? where id = ?", (str(datetime.fromisoformat(at) - timedelta(days=1)), i))
c.commit()
`, bd, sede]);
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
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}

/** Con `CAPTURAS`: un diálogo entero, con sus botones (la ventana, alta como la del dibujo). */
async function capturarDialogo(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  await page.setViewportSize({ width: v.width, height: 1240 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  await page.setViewportSize(v);
}

test("A: con el interruptor apagado, la dirección de la ficha lleva al Inicio de siempre", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("FCA");
  await plano(request, admin, sede, sala(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/ventas/panel/contrato/c1");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-inicio]")).toBeVisible();
  await expect(page.locator("[data-ficha-del-contrato]")).toHaveCount(0);
});

test("B: la ficha de la venta, «Terminar contrato» de varios, «Correos» y «Reenviar»", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "CENTRO" : sedeUnica("FC");
  const { gon, pun4 } = await sembrar(request, sede);
  loSembradoFueAyer(sede);
  const admin = await entrar(request, "admin");
  // Por si otro recorrido la pisó mientras se sembraba.
  await libretaDeLaSede(request, admin, sede, { admin: [`${sede.toLowerCase()}@supermercado.ejemplo`], mercaderista: ["jorge@supermercado.ejemplo"] });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();

  // El nombre de la fila del contrato abre la ficha de la venta.
  const nombre = page.locator("[data-fila-contrato]", { hasText: "GON-02" }).locator(".pv-nombre");
  await nombre.click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${gon}$`));
  const ficha = page.locator("[data-ficha-del-contrato]");
  await expect(ficha.locator("h1")).toHaveText("GON-02·A, PUN-06 y PUN-04");
  await expect(ficha).toContainText("2 contratos, uno por proveedor");
  await expect(ficha.locator(".fc-resumen")).toContainText("3 muebles");
  await expect(ficha.locator(".fc-resumen")).toContainText(`${BEB(sede)} y ${DUL(sede)}`);
  await expect(ficha.locator(".fc-pestana")).toHaveText(["Muebles y fechas", "Cobro", "Correos", "Archivos", "Historial"]);
  await expect(ficha.locator(".fc-bloque-tit")).toHaveText([`Contrato con ${BEB(sede)}`, `Contrato con ${DUL(sede)}`]);
  await expect(page.locator("[data-panel-de-ventas]")).toBeHidden();

  // «Terminar contrato»: el menú del dibujo 01.
  await ficha.locator('[data-menu="terminar"] > button').click();
  await expect(ficha.locator('[data-menu="terminar"] [role="menuitem"]')).toHaveText([
    "Solo la GON-02·A…", "Solo la PUN-06…", "Solo la PUN-04…", `El contrato con ${BEB(sede)}: 2 muebles…`, "Toda la venta: 3 muebles…",
  ]);
  await capturar(page, "app-1440-01-ficha-boton-terminar", false);
  await ficha.locator('[data-menu="terminar"] [role="menuitem"]', { hasText: `El contrato con ${BEB(sede)}` }).click();
  const dlg = page.locator('[data-dialogo="terminar"]');
  await expect(dlg.locator("h2")).toHaveText(`¿Terminar el contrato con ${BEB(sede)}?`);
  await expect(dlg.locator('input[type="radio"]')).toHaveCount(3);
  await expect(dlg.locator("[data-aviso-proveedor]")).toHaveCount(1);
  await expect(dlg.locator("[data-aviso-proveedor]")).toContainText("trade@bebidasdelnorte.ejemplo");
  await expect(dlg.locator("[data-aviso-quien-monta]")).toContainText("«Retira la exhibición» de la GON-02·A");
  await expect(dlg).toContainText("No se deshace.");
  await capturarDialogo(page, "app-1440-03-terminar-el-contrato-de-un-proveedor");
  await dlg.getByLabel("Toda la venta: 3 muebles de 2 proveedores").check();
  await expect(dlg.locator("h2")).toHaveText("¿Terminar toda la venta?");
  await expect(dlg.locator("[data-aviso-proveedor]")).toHaveCount(2);
  await expect(dlg.getByRole("button", { name: "Sí, terminar toda la venta" })).toBeVisible();
  // El correo del proveedor: sólo lo suyo, sin el motivo y sin plata.
  await dlg.locator("[data-aviso-proveedor]").first().locator("summary").click();
  const correo = dlg.locator("[data-aviso-proveedor]").first().locator("[data-correo]");
  await expect(correo).toContainText("Tu contrato terminó");
  await expect(correo).not.toContainText(DUL(sede));
  await expect(correo).not.toContainText("$");
  await expect(correo).not.toContainText("desistió");
  await dlg.locator("[data-aviso-proveedor]").first().locator("summary").click();
  await capturarDialogo(page, "app-1440-04-terminar-toda-la-venta");
  await dlg.getByRole("button", { name: "Dejarlo así" }).click();
  await expect(dlg).toHaveCount(0);

  // «Correos» (ronda 16): qué salió, a quién y cuándo.
  await ficha.locator('[data-pestana="correos"]').click();
  await expect(page).toHaveURL(/tab=correos/);
  const bebidas = ficha.locator(`[data-correos-de="${BEB(sede)}"]`);
  await expect(bebidas.locator("[data-fila-correo]").first()).toContainText("Contrato nuevo");
  await expect(bebidas).toContainText("Resumen de la venta");
  await expect(bebidas.locator('[data-fila-correo="montaje"]')).toHaveCount(2);
  await expect(ficha.locator(`[data-correos-de="${DUL(sede)}"]`)).not.toContainText("Resumen de la venta");
  await capturar(page, "app-1440-17-ficha-correos", true);
  await bebidas.getByRole("button", { name: "Ver el correo «Contrato nuevo»" }).click();
  const ver = page.locator('[data-dialogo="ver-correo"]');
  await expect(ver).toContainText("Armado ahora, con los datos de hoy. RECABRA no guarda una copia del que salió.");
  await expect(ver).toContainText("trade@bebidasdelnorte.ejemplo");
  await expect(ver).not.toContainText("PUN-04");
  await capturar(page, "app-1440-18-ficha-correos-ver-el-del-proveedor", false);
  await page.keyboard.press("Escape");
  await expect(ver).toHaveCount(0);
  await expect(page).toHaveURL(/contrato\/c\d+/);
  await bebidas.locator('[data-fila-correo="montaje"]').first().getByRole("button").click();
  await expect(ver).toContainText("Sin precios");
  await expect(ver).not.toContainText("$");
  await capturar(page, "app-1440-19-ficha-correos-ver-el-de-quien-monta", false);
  await ver.getByRole("button", { name: "Cerrar" }).last().click();

  // «Reenviar»: el contrato con Dulces; avisa, no se deshace.
  await ficha.locator('[data-menu="reenviar"] > button').click();
  await ficha.locator('[data-menu="reenviar"] [role="menuitem"]', { hasText: DUL(sede) }).click();
  const re = page.locator('[data-dialogo="reenviar"]');
  await expect(re.locator("h2")).toHaveText(`¿Reenviar el contrato con ${DUL(sede)}?`);
  await re.getByRole("button", { name: "Reenviar" }).click();
  await expect(page.locator(".pv-aviso").last()).toContainText(`Reenviaste el contrato con ${DUL(sede)}.`);
  await expect(page.locator(".pv-aviso").last().getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(ficha.locator(`[data-correos-de="${DUL(sede)}"]`)).toContainText("Contrato reenviado");

  // Las otras pestañas.
  await ficha.locator('[data-pestana="cobro"]').click();
  await expect(ficha.locator("[data-cuerpo='cobro']")).toContainText("Cómo se cobra");
  await ficha.locator('[data-pestana="archivos"]').click();
  await expect(ficha.locator("[data-archivos]")).toContainText("Subir un archivo");
  await ficha.locator('[data-pestana="historial"]').click();
  await expect(ficha.locator("[data-historial]")).toContainText("Contrato reenviado al proveedor");
  await ficha.locator('[data-pestana="muebles"]').click();
  await capturar(page, "app-1440-ficha-muebles-y-fechas", true);

  // Esc vuelve al panel, con el foco en el nombre de donde se vino.
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();
  await expect(nombre).toBeFocused();

  // Terminar toda la venta: sin «Deshacer», y UNA fila en «Hecho hoy».
  await nombre.click();
  await ficha.locator('[data-menu="terminar"] > button').click();
  await ficha.locator('[data-menu="terminar"] [role="menuitem"]', { hasText: "Toda la venta" }).click();
  await expect(dlg.locator("h2")).toHaveText("¿Terminar toda la venta?");
  await dlg.getByRole("button", { name: "Sí, terminar toda la venta" }).click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  const aviso = page.locator(".pv-aviso", { hasText: "Terminaste toda la venta: 3 muebles quedaron libres." });
  await expect(aviso).toBeVisible();
  await expect(aviso.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  const hecho = page.locator("[data-hecho-hoy]");
  await expect(hecho.locator('[data-hecho="venta.terminada"]')).toContainText("Terminaste toda la venta: 3 muebles quedaron libres.");
  await expect(hecho.locator('[data-hecho="venta.terminada"]')).toContainText("No se deshace");
  await expect(hecho.locator('[data-hecho="contrato.baja"]')).toHaveCount(0);
  await capturar(page, "app-1440-08-terminado-aviso-y-hecho-hoy", true);
  // La ficha de lo terminado ya no está.
  await page.goto(`/ventas/panel/contrato/c${pun4}`);
  await expect(page.locator("[data-ficha-del-contrato] h1")).toHaveText("Este contrato ya no está");
});

test("E: el diálogo de terminar siempre deja a mano sus botones (1440×900, 1280×720 y 390)", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = sedeUnica("FCE");
  const { gon } = await sembrar(request, sede);
  const admin = await entrar(request, "admin");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  for (const [w, h] of [[1440, 900], [1280, 720], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/ventas/panel/contrato/c${gon}`);
    const ficha = page.locator("[data-ficha-del-contrato]");
    await ficha.locator('[data-menu="terminar"] > button').click();
    await ficha.locator('[data-menu="terminar"] [role="menuitem"]', { hasText: "Toda la venta" }).click();
    const dlg = page.locator('[data-dialogo="terminar"]');
    await expect(dlg.locator("[data-aviso-proveedor]")).toHaveCount(2);
    // Con un correo abierto, el diálogo es todavía más alto: los botones siguen a la vista.
    await dlg.locator("[data-aviso-proveedor]").first().locator("summary").click();
    for (const b of ["Sí, terminar toda la venta", "Dejarlo así"]) {
      await expect(dlg.getByRole("button", { name: b }), `${b} a ${w}×${h}`).toBeInViewport({ ratio: 1 });
    }
    // Y se llega con el teclado.
    const si = dlg.getByRole("button", { name: "Sí, terminar toda la venta" });
    for (let i = 0; i < 30 && !(await si.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(si).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
  }
});

test("C: «Hecho hoy» muestra las 5 últimas y «Ver todo (N)»; el foco se queda y la página no salta", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("FCH");
  const admin = await entrar(request, "admin");
  await plano(request, admin, sede, sala(sede));
  // Siete contratos hoy: siete filas en «Hecho hoy».
  for (const k of ["PUN-01", "PUN-02", "PUN-03", "PUN-05", "PUN-07", "PUN-08", "GON-03"]) {
    const r = await request.post("/api/contratos/vender", { headers: conSesion(admin), data: {
      sede, proveedor: CAPTURAS ? "Snacks (ejemplo)" : `Snacks ${sede} (ejemplo)`, correo: "compras@snacks.ejemplo", tipo: "contrato", desde: isoDentroDe(-10), hasta: isoDentroDe(120),
      lineas: [entera(`${sede}-${k}`, 2_400_000)] } });
    expect(r.status(), await r.text()).toBe(200);
  }
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.goto("/ventas/panel");
  const hecho = page.locator("[data-hecho-hoy]");
  await expect(hecho.locator(".pv-hecho li")).toHaveCount(5);
  await expect(hecho.locator("[data-hecho-pie]")).toContainText("Las 5 últimas de 7.");
  await capturar(page, "app-1440-hecho-hoy-cerrado", true);
  const mas = hecho.locator("#pv-hecho-mas");
  await expect(mas).toHaveText("Ver todo (7)");
  await page.waitForLoadState("networkidle");
  await mas.scrollIntoViewIfNeeded();
  const antes = await page.evaluate(() => (document.querySelector("[data-area-del-panel]") as HTMLElement).scrollTop);
  await mas.click();
  await expect(hecho.locator(".pv-hecho li")).toHaveCount(7);
  await expect(hecho.locator("[data-hecho-pie]")).toContainText("Todo lo de hoy: 7 acciones.");
  await expect(mas).toHaveText("Ver menos");
  await expect(mas).toBeFocused();
  expect(await page.evaluate(() => (document.querySelector("[data-area-del-panel]") as HTMLElement).scrollTop)).toBe(antes);
  await capturar(page, "app-1440-hecho-hoy-abierto", true);
  await mas.focus();
  await mas.click();
  await expect(hecho.locator(".pv-hecho li")).toHaveCount(5);
  await expect(mas).toHaveText("Ver todo (7)");
  await expect(mas).toBeFocused();
});

test("D: quien monta no entra a la ficha; a 390 no se desborda", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "NORTE" : sedeUnica("FCD");
  const { worker, gon } = await sembrar(request, sede);
  loSembradoFueAyer(sede);
  const admin = await entrar(request, "admin");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/ventas/panel/contrato/c${gon}`);
  const ficha = page.locator("[data-ficha-del-contrato]");
  await expect(ficha.locator("h1")).toHaveText("GON-02·A, PUN-06 y PUN-04");
  await page.waitForLoadState("networkidle");
  const fuera = await page.evaluate(() => {
    const r = document.querySelector("[data-ficha-del-contrato]") as HTMLElement;
    if (r.scrollWidth <= r.clientWidth + 1) return [];
    // Lo que se sale: el primero de cada rama (para saber qué arreglar).
    const borde = r.getBoundingClientRect().right + 1;
    return Array.from(r.querySelectorAll<HTMLElement>("*"))
      .filter((el) => el.getBoundingClientRect().right > borde && !(el.parentElement && el.parentElement.getBoundingClientRect().right > borde))
      .filter((el) => !el.closest(".fc-pestanas, .pv-tabla-env"))
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}: ${Math.round(el.getBoundingClientRect().right)}`).slice(0, 5);
  });
  expect(fuera).toEqual([]);
  await capturar(page, "app-390-ficha", true);
  await ficha.locator('[data-pestana="correos"]').click();
  await expect(ficha.locator("[data-correos]").first()).toBeVisible();
  await capturar(page, "app-390-ficha-correos", true);

  const p2 = await page.context().newPage();
  await sesionEnElNavegador(p2, worker, sede);
  await conDisenoNuevo(p2);
  await sinPendientesDelDia(p2);
  await p2.goto(`/ventas/panel/contrato/c${gon}`);
  // Ronda 20, decisión 9 A: quien monta sólo tiene su app (antes, su Hoy).
  await expect(p2).toHaveURL(/\/monta\/no$/);
  await expect(p2.locator("[data-ficha-del-contrato]")).toHaveCount(0);
});
