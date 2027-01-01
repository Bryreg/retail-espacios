/**
 * El Panel de ventas (etapa 5 A del rediseño; dibujo aprobado en las rondas 9
 * a 16, MAPA §3.1 y §18), detrás de «Probar el diseño nuevo» y sólo para quien
 * administra.
 *
 *  A. Apagado, nada cambia: `/hoy` y `/ventas/panel` llevan al Inicio de siempre.
 *  B. Encendido: `/hoy` lleva al panel; las tres columnas y «Ya terminó»
 *     cuentan muebles; la insignia de la pestaña y «Tus sedes» dicen lo mismo
 *     que «Te toca a ti»; «Vigentes hoy» suma lo mismo que «Valor contratado».
 *  C. «Revisar el armado»: Aprobar (con «Deshacer»), «Recordarle» (no se
 *     deshace) y «Subir la foto tú»; «Hecho hoy» dice quién lo hizo.
 *  D. Sin nadie que reciba los avisos de montaje, «Recordarle» queda apagado y
 *     dice dónde se arregla.
 *  E. La tabla: el chip «Por % de la cara», buscar, «Exportar CSV» con el
 *     formato de la planilla.
 *  F. Quien monta no ve el panel. Nada se desborda a 1440 ni a 390.
 *
 * Con `CAPTURAS=<carpeta>`, deja las capturas del panel a 1440 y a 390.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { conSesion, entrar, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, type Mueble, type Sesion, libretaDeLaSede } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
const FOTO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

/** Para las capturas: un dibujo esquemático de estante (el de la sede de ejemplo). */
const IMG_PLANO = process.env.IMG_PLANO ? { name: "plano.png", mimeType: "image/png", buffer: readFileSync(process.env.IMG_PLANO) } : { name: "plano.jpg", mimeType: "image/jpeg", buffer: FOTO };
const IMG_FOTO = process.env.IMG_FOTO ? { name: "foto.png", mimeType: "image/png", buffer: readFileSync(process.env.IMG_FOTO) } : { name: "foto.jpg", mimeType: "image/jpeg", buffer: FOTO };

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

/** La sala de la sede de ejemplo: cuatro góndolas dobles con sus puntas y una nevera. */
function sala(sede: string): Mueble[] {
  const v = Math.PI / 2;
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, rotY = 0, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY, w, d, h, color: "#818cf8", ...extra });
  const doble = { gondolaType: "double" };
  const L: Mueble[] = [
    m("GON-01", "gondola", "Góndola doble", 9.2, 10.32, 7.2, 1.6, 1.8, v, { ...doble, partes: { division: "participacion" } }),
    m("GON-02", "gondola", "Góndola doble", 15.6, 10.32, 7.2, 1.6, 1.8, v, doble),
    m("GON-03", "gondola", "Góndola doble", 22.0, 10.32, 7.2, 1.6, 1.8, v, doble),
    m("GON-04", "gondola", "Góndola doble", 28.4, 10.32, 7.2, 1.6, 1.8, v, doble),
  ];
  [9.2, 15.6, 22.0, 28.4].forEach((x, i) => {
    L.push(m(`PUN-0${2 * i + 1}`, "punta", "Punta de góndola", x, 5.96, 1.6, 1.0, 1.8));
    L.push(m(`PUN-0${2 * i + 2}`, "punta", "Punta de góndola", x, 14.68, 1.6, 1.0, 1.8));
  });
  L.push(m("NEV-01", "nevera_puertas", "Nevera de puertas", 37.5, 10.8, 10.4, 1.3, 2.1, v));
  return L;
}

async function vender(api: APIRequestContext, s: Sesion, sede: string, cuerpo: Record<string, unknown>) {
  const r = await api.post("/api/contratos/vender", { headers: conSesion(s), data: { sede, correo: "compras@ejemplo.co", tipo: "contrato", ...cuerpo } });
  expect(r.status(), await r.text()).toBe(200);
  const j = await r.json();
  return (j.contratos?.[0]?.lease_id ?? j.participaciones?.[0]?.lease_id ?? j.reservas?.[0]?.reserva_id) as number;
}
const entera = (espacio: string, valor: number) => ({ espacio, valor, modo_precio: "total", valor_tecleado: valor });

async function planometria(api: APIRequestContext, s: Sesion, leaseId: number) {
  const r = await api.post(`/api/leases/${leaseId}/planometria`, { headers: conSesion(s), multipart: { file: IMG_PLANO } });
  expect(r.status(), await r.text()).toBe(201);
}
async function montado(api: APIRequestContext, s: Sesion, sede: string, codigo: string) {
  const r = await api.post("/api/mounts/", { headers: conSesion(s), multipart: { space_code: codigo, estado: "montado", sede, foto: IMG_FOTO } });
  expect(r.status(), await r.text()).toBe(201);
  return (await r.json()).id as number;
}
/** Sólo la libreta de ESTA sede, sin borrar la de los recorridos que corren a la vez (`sembrar.ts`). */
async function contactos(api: APIRequestContext, s: Sesion, sede: string, mercaderista: string[]) {
  await libretaDeLaSede(api, s, sede, { admin: [], mercaderista }, ["gerencia@ejemplo.co"]);
}

/**
 * La sede como en el dibujo (EJEMPLO, ronda 16): una foto por revisar, un
 * armado de 15 días, un apartado, dos por vencer, otra foto pedida, uno que
 * empieza, uno por % de la cara sin ubicar, una venta de dos muebles sin
 * dibujo, uno por % de las ventas, lo que va bien y uno que ya terminó.
 */
async function sembrar(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  const worker = await entrar(api, "worker");
  await plano(api, admin, sede, sala(sede));
  await contactos(api, admin, sede, ["marta@ejemplo.co"]);
  const c = (n: number) => isoDentroDe(n);
  // Foto por revisar: Café, desde hace 22 días, con su dibujo y la foto de hoy.
  const cafe = await vender(api, admin, sede, { proveedor: "Café (ejemplo)", marca: "Café (ejemplo)", desde: c(-22), hasta: c(174), lineas: [entera(`${sede}-GON-02`, 700_000)] });
  await planometria(api, admin, cafe);
  await montado(api, worker, sede, `${sede}-GON-02`);
  // El armado de 15 días: Lácteos, con su dibujo, y nadie lo armó.
  const lacteos = await vender(api, admin, sede, { proveedor: "Lácteos (ejemplo)", marca: "Lácteos (ejemplo)", desde: c(-15), hasta: c(159), lineas: [entera(`${sede}-NEV-01`, 350_000)] });
  await planometria(api, admin, lacteos);
  // Un apartado de Dulces que caduca en 2 días.
  await vender(api, admin, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", tipo: "reserva", caduca: c(2), desde: c(5), hasta: c(125), lineas: [entera(`${sede}-PUN-04`, 600_000)] });
  // Dos por vencer (con su dibujo, como todo lo que no dice lo contrario).
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-180), hasta: c(3), lineas: [entera(`${sede}-PUN-05`, 600_000)] }));
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Aseo (ejemplo)", marca: "Aseo (ejemplo)", desde: c(-100), hasta: c(13), lineas: [entera(`${sede}-PUN-03`, 600_000)] }));
  // Otra foto pedida hace 2 días: Snacks.
  const snacks = await vender(api, admin, sede, { proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(-10), hasta: c(100), lineas: [entera(`${sede}-PUN-02`, 600_000)] });
  await planometria(api, admin, snacks);
  const m = await montado(api, worker, sede, `${sede}-PUN-02`);
  const v = await api.post(`/api/mounts/${m}/verificar`, { headers: conSesion(admin), data: { resultado: "no_coincide", nota: "Falta el cartel de arriba" } });
  expect(v.status(), await v.text()).toBe(200);
  // Uno que empieza en 18 días.
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(18), hasta: c(200), lineas: [entera(`${sede}-PUN-07`, 600_000)] }));
  // Lo que va bien (contratos de hace más de un mes, ya armados).
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(-60), hasta: c(98), lineas: [entera(`${sede}-PUN-01`, 540_000)] }));
  await planometria(api, admin, await vender(api, admin, sede, { proveedor: "Aseo (ejemplo)", marca: "Aseo (ejemplo)", desde: c(-40), hasta: c(128), lineas: [entera(`${sede}-GON-03-B`, 450_000)] }));
  // Por % de la cara: Snacks, el 30 %, con su dibujo y sin ubicar.
  await planometria(api, admin, await vender(api, admin, sede, {
    proveedor: "Snacks (ejemplo)", marca: "Snacks (ejemplo)", desde: c(-30), hasta: c(118),
    lineas: [{ participacion: { cara: `${sede}-GON-01`, puntos_basicos: 3000, renueva: null }, valor: 135_000, modo_precio: "total", valor_tecleado: 135_000 }],
  }));
  // Una venta de dos muebles (etapa 4 B), sin dibujo todavía: Galletas.
  const r = await api.post("/api/ventas", { headers: conSesion(admin), data: {
    sede, tipo: "contrato", pedidos: [{ proveedor: "Galletas (ejemplo)", correo: "compras@galletas.ejemplo", marca: "Galletas (ejemplo)", desde: c(-3), hasta: c(180),
      lineas: [entera(`${sede}-GON-04`, 500_000), entera(`${sede}-GON-04-B`, 500_000)] }],
  } });
  expect(r.status(), await r.text()).toBe(200);
  // Uno que ya terminó hace 23 días.
  await vender(api, admin, sede, { proveedor: "Dulces (ejemplo)", marca: "Dulces (ejemplo)", desde: c(-200), hasta: c(-23), lineas: [entera(`${sede}-PUN-06`, 600_000)] });
  // Por % de las ventas, con un corte anotado.
  const bebidas = await vender(api, admin, sede, {
    proveedor: "Bebidas del Norte (ejemplo)", marca: "Bebidas del Norte (ejemplo)", desde: c(-80), hasta: c(100),
    cobro: { modo: "ventas", porcentaje: 6, corte: "mensual" }, lineas: [{ espacio: `${sede}-PUN-08`, valor: 0 }],
  });
  await planometria(api, admin, bebidas);
  const pend = await (await api.get("/api/cobros/pendientes", { headers: conSesion(admin), params: { sede } })).json();
  const uno = pend.find((x: { lease_id: number }) => x.lease_id === bebidas);
  if (uno) {
    const k = await api.post(`/api/cobros/${bebidas}/cortes`, { headers: conSesion(admin), data: { periodo_desde: uno.periodo_desde, periodo_hasta: uno.periodo_hasta, ventas: 9_200_000 } });
    expect(k.status(), await k.text()).toBe(201);
  }
  return { admin, worker, lacteos };
}

/** Para las capturas (`BD_DE_CAPTURA`, la base SQLite del servidor de la prueba):
 *  lo sembrado se vendió AYER, como en el dibujo, así «Hecho hoy» muestra sólo
 *  lo que se hizo hoy. Corre la bitácora de las altas de esa sede un día atrás. */
function lasAltasFueronAyer(sede: string) {
  const bd = process.env.BD_DE_CAPTURA;
  if (!bd) return;
  execFileSync(process.env.E2E_PYTHON || "python3", ["-c", `
import sqlite3, sys
from datetime import datetime, timedelta
c = sqlite3.connect(sys.argv[1]); s = sys.argv[2] + "-"
altas = ("contrato.alta", "venta.alta", "reserva_espacio.alta", "participacion.contrato", "planometria.alta", "cobro.corte")
for i, at, e, d in c.execute("select id, at, entidad_id, detalle from audit_log where accion in (%s)" % ",".join("?" * len(altas)), altas).fetchall():
    if s in (e or "") + " " + (d or ""):
        c.execute("update audit_log set at = ? where id = ?", (str(datetime.fromisoformat(at) - timedelta(days=1)), i))
c.commit()
`, bd, sede]);
}

/** Con `CAPTURAS`: la pantalla entera, con el panel sin rodar por dentro (la
 *  ventana se estira al alto del panel, como la hoja completa del dibujo). */
async function capturar(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  const alto = await page.evaluate(() => {
    const a = document.querySelector("[data-area-del-panel]") as HTMLElement | null;
    return a ? Math.ceil(a.getBoundingClientRect().top + a.scrollHeight + 8) : document.documentElement.scrollHeight;
  });
  await page.setViewportSize({ width: v.width, height: Math.max(v.height, alto) });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  await page.setViewportSize(v);
}

const n = async (page: Page, col: string) => Number(await page.locator(`[data-col="${col}"] b`).innerText());

test("A: con el interruptor apagado, /hoy y /ventas/panel llevan al Inicio de siempre", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PVA");
  await plano(request, admin, sede, sala(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  for (const ruta of ["/hoy", "/ventas/panel"]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(".menu-lateral")).toBeVisible();
    await expect(page.locator("[data-inicio]")).toBeVisible();
    await expect(page.locator("[data-panel-de-ventas]")).toHaveCount(0);
  }
});

test("B a E: el panel cuenta muebles, sus botones hacen lo suyo y «Hecho hoy» dice quién", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PV");
  const { admin } = await sembrar(request, sede);
  lasAltasFueronAyer(sede);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });

  // B. /hoy lleva al panel.
  await page.goto("/hoy");
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  const panel = page.locator("[data-panel-de-ventas]");
  await expect(panel).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-frase-del-panel]")).toContainText("muebles vendidos en");
  // Cada mueble en una columna: 9 te tocan (la foto, el armado de 15 días, el
  // apartado, dos por vencer, la parte sin ubicar, los dos sin dibujo y las
  // ventas por anotar), 2 esperan, 2 van bien y 1 ya terminó.
  await expect.poll(() => n(page, "tu")).toBe(9);
  expect(await n(page, "otros")).toBe(2);
  expect(await n(page, "bien")).toBe(2);
  await expect(page.locator("[data-fin]")).toHaveAttribute("data-fin", "1");
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/^14 muebles vendidos en 13 contratos: 9 te tocan a ti, 2 esperan a otros, 2 van bien y 1 ya terminó\.$/);
  // La insignia de la pestaña cuenta lo mismo que «Te toca a ti».
  await expect(page.locator('[data-barra-de-la-sede] [data-insignia="panel-ventas"]')).toHaveText("9");
  await expect(page.locator('[data-vistas-de-la-pestana] [data-vista="inicio"]')).toHaveText("Panel");
  // El armado de 15 días está en «Te toca a ti», con «Recordarle a …».
  const nevera = page.locator(`[data-columna="tu"] [data-tarjeta]`, { hasText: "NEV-01" });
  await expect(nevera).toContainText("Lleva 15 días sin armar");
  await expect(nevera.locator('[data-accion="recordar"]')).toHaveText("Recordarle a marta@ejemplo.co");
  // «Vigentes hoy» suma lo mismo que «Valor contratado».
  const valor = (await page.locator("[data-valor-al-mes]").innerText()).trim();
  expect(valor).toMatch(/^\$ \d{1,3}(\.\d{3})+$/);
  await expect(page.locator("[data-suma-vigentes]")).toHaveText(valor);
  await expect(page.locator("[data-por-ventas]")).toContainText("Lo del último corte");
  // La tabla: de a 6 contratos, la raya de fechas y «2 muebles» en un contrato.
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(6);
  await expect(page.locator("[data-tabla-contratos]")).not.toContainText("NaN");
  await capturar(page, `app-1440-panel`);

  // E. El chip «Por % de la cara».
  await page.locator('[data-chip="pct"]').click();
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(1);
  await expect(page.locator("[data-fila-contrato]")).toContainText("el 30 %");
  await capturar(page, `app-1440-por-pct-de-la-cara`);
  await page.locator('[data-chip="todos"]').click();
  await page.locator("[data-buscar-contratos]").fill("Galletas");
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(1);
  await expect(page.locator("[data-fila-contrato]")).toContainText("2 muebles");
  await page.locator("[data-buscar-contratos]").fill("");
  // «Exportar CSV»: el formato de «Cargar de una planilla».
  const [bajada] = await Promise.all([page.waitForEvent("download"), page.locator("[data-exportar-csv]").click()]);
  const csv = readFileSync(await bajada.path(), "utf8").replace(/^\ufeff/, "");
  expect(csv.split("\r\n")[0]).toBe("Espacio;Sede;Proveedor;Correo;Marca;Valor al mes;Desde;Hasta;Nota");
  expect(csv).toContain(`PUN-05;${sede};Dulces (ejemplo)`);
  expect(csv).not.toContain("PUN-04"); // un apartado no es un contrato de la planilla

  // C. «Revisar el armado»: la foto de GON-02, aprobada y deshecha.
  const armado = page.locator("[data-revisar-el-armado]");
  await expect(armado).toContainText("Foto por revisar");
  await expect(armado).toContainText("GON-02");
  await armado.locator("[data-aprobar]").click();
  const aviso = page.locator(".pv-aviso", { hasText: "Foto aprobada" });
  await expect(aviso).toBeVisible();
  await expect(page.locator("[data-hecho-hoy]")).toContainText("Aprobaste la foto de GON-02");
  await expect.poll(() => n(page, "tu")).toBe(8);
  await aviso.getByRole("button", { name: "Deshacer" }).click();
  await expect.poll(() => n(page, "tu")).toBe(9);
  await expect(page.locator("[data-hecho-hoy]")).toContainText("Deshiciste la aprobación");
  await expect(page.locator('[data-hecho-hoy] [data-hecho="montaje.verificado"]').getByRole("button", { name: "Deshacer" })).toHaveCount(0);

  // «Recordarle»: avisa, no se deshace; la tarjeta dice «le recordaste hoy».
  await nevera.locator('[data-accion="recordar"]').click();
  await expect(page.locator(".pv-aviso", { hasText: "Le recordaste a marta@ejemplo.co" })).toBeVisible();
  const recordado = page.locator('[data-hecho-hoy] [data-hecho="montaje.recordado"]');
  await expect(recordado).toContainText("Le recordaste a quien monta el armado de NEV-01");
  await expect(recordado).toContainText("No se deshace");
  await expect(recordado.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(nevera).toContainText("le recordaste hoy");
  await expect(nevera.locator('[data-accion="ver-armado"]')).toHaveText("Ver el armado");

  // «Subir la foto tú» de la nevera: aprobada, el contrato pasa a Vigente.
  await nevera.locator('[data-accion="ver-armado"]').click();
  await expect(armado).toContainText("lleva 15 días");
  await expect(armado.locator(".pv-alerta-error")).toBeVisible();
  await capturar(page, `app-1440-armado-15-dias`);
  await armado.locator("[data-subir-la-foto-tu]").click();
  const dlg = page.getByRole("dialog", { name: /Subir la foto del armado de NEV-01/ });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator("[data-ya-la-compare]")).toBeChecked();
  await dlg.locator("[data-foto-de-la-oficina]").setInputFiles({ name: "foto-nev-01 (ejemplo).jpg", mimeType: "image/jpeg", buffer: FOTO });
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/app-1440-subir-la-foto-tu.png` });
  await dlg.locator("[data-subir-la-foto]").click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator("[data-hecho-hoy]")).toContainText("Subiste la foto del armado de NEV-01");
  await expect.poll(() => n(page, "tu")).toBe(8);
  await capturar(page, `app-1440-hecho-hoy`);

  // Etapa 5 C: «Firmar contrato» ya no abre Pendientes: abre «Cerrar la venta» con los muebles del
  // apartado (ronda 15, dibujo 11; lo recorre `acciones-de-las-tarjetas.e2e.ts`).
  await page.locator(`[data-columna="tu"] [data-accion="firmar"]`).first().click();
  await expect(page).toHaveURL(/\/ventas\/panel\/firmar\/r\d+$/);
  await expect(page.locator("[data-firmar-el-apartado] h1")).toHaveText("Cerrar la venta");
});

test("D: sin nadie que reciba los avisos de montaje, «Recordarle» queda apagado y dice dónde se arregla", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "CENTRO" : sedeUnica("PVD");
  const { admin } = await sembrar(request, sede);
  lasAltasFueronAyer(sede);
  await contactos(request, admin, sede, []);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ventas/panel");
  const nevera = page.locator(`[data-columna="tu"] [data-tarjeta]`, { hasText: "NEV-01" });
  const b = nevera.locator('[data-accion="recordar"]');
  await expect(b).toHaveAttribute("aria-disabled", "true");
  // Apagado a la vista, pero se puede tocar: dice por qué y dónde se arregla.
  await b.click({ force: true });
  await expect(page.locator(".pv-aviso", { hasText: `Nadie recibe los avisos de montaje de ${sede}: elige quién los recibe en Configuración › Equipo.` })).toBeVisible();
  // En «Revisar el armado», una línea con «Elegir quién los recibe».
  await page.locator("[data-revisar-el-armado] .pv-chip-armado", { hasText: "NEV-01" }).click();
  await expect(page.locator("[data-revisar-el-armado]")).toContainText("«Recordarle» no le llegaría a nadie");
  await expect(page.locator("[data-revisar-el-armado]").getByRole("button", { name: "Elegir quién los recibe" })).toBeVisible();
  await capturar(page, `app-1440-recordarle-sin-a-quien`);
});

test("F: quien monta no ve el panel; nada se desborda a 1440 ni a 390", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "NORTE" : sedeUnica("PVF");
  const { admin, worker } = await sembrar(request, sede);
  lasAltasFueronAyer(sede);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const ancho of [1440, 390]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto("/ventas/panel");
    await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const fuera = await page.evaluate(() => {
      const raiz = document.querySelector("[data-panel-de-ventas]") as HTMLElement;
      const L: string[] = [];
      if (raiz.scrollWidth > raiz.clientWidth + 1) L.push(`panel ${raiz.scrollWidth} > ${raiz.clientWidth}`);
      for (const el of Array.from(raiz.querySelectorAll<HTMLElement>(".pv-tarjeta"))) {
        if (el.querySelector(".pv-tabla-env") && el.contains(el.querySelector(".pv-tabla-env"))) continue; // la tabla rueda por dentro
        if (el.scrollWidth > el.clientWidth + 1) L.push(`${el.getAttribute("aria-labelledby")}: ${el.scrollWidth} > ${el.clientWidth}`);
      }
      return L;
    });
    expect(fuera, `a ${ancho}`).toEqual([]);
    await capturar(page, `app-${ancho}-panel-completo`);
  }
  // Quien monta: /ventas/panel lo lleva a «Vender lo hace quien administra»,
  // sin plata (ronda 20, decisión 9 A: sólo con su app; antes, su Hoy).
  const p2 = await page.context().newPage();
  await sesionEnElNavegador(p2, worker, sede);
  await conDisenoNuevo(p2);
  await sinPendientesDelDia(p2);
  await p2.goto("/ventas/panel");
  await expect(p2).toHaveURL(/\/monta\/no$/);
  await expect(p2.locator("[data-panel-de-ventas]")).toHaveCount(0);
  await expect(p2.locator("[data-vender-lo-hace]")).toBeVisible();
  await expect(p2.locator("body")).not.toContainText("$");
});
