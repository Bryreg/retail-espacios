/**
 * Las acciones de las tarjetas del Panel de ventas (etapa 5 C del rediseño;
 * dibujo aprobado: ronda 15, dibujos 09 y 11; ronda 16, dibujo 11 y la tabla
 * de «Deshacer»; MAPA §3.1 a §3.3). Detrás de «Probar el diseño nuevo» y sólo
 * para quien administra.
 *
 *  A. Apagado, nada cambia: `/ventas/panel/firmar/…` lleva al Inicio de siempre.
 *  B. El «⋯» de cada tarjeta con lo del dibujo; «Darle 7 días más», «Soltarlo
 *     ya» y «Cancelar el apartado…» se deshacen (y «Hecho hoy» lo dice); firmar
 *     el apartado de dos muebles juntos (no se deshace); «Volver a mandarlo a
 *     armar» avisa y no se deshace; «Anotar las ventas» se deshace; «Terminar el
 *     contrato…» y «Reenviar el contrato» abren su diálogo sobre el panel;
 *     «Ofrecérsela a otro» abre Vender sin proveedor; «Editar el contrato» de
 *     uno trae «¿Otro mueble?»; el de varios abre el contrato entero (2026-12-31).
 *  C. A 390: la tarjeta con su menú no se desborda, y los diálogos dejan a mano
 *     sus botones (1440×900, 1280×720 y 390).
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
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
async function reporte(api: APIRequestContext, s: Sesion, sede: string, codigo: string, estado: "montado" | "no_montado") {
  const r = await api.post("/api/mounts/", { headers: conSesion(s), multipart: {
    space_code: codigo, estado, sede, ...(estado === "no_montado" ? { motivo: "sin_material" } : {}),
    foto: { name: "foto.jpg", mimeType: "image/jpeg", buffer: FOTO } } });
  expect(r.status(), await r.text()).toBe(201);
}

/** Los proveedores son del supermercado: fuera de las capturas llevan el nombre de la sede. */
const P = (nombre: string, sede: string) => (CAPTURAS ? `${nombre} (ejemplo)` : `${nombre} ${sede} (ejemplo)`);

/** Lo del dibujo: una foto por revisar, un apartado de dos muebles, uno que
 *  vence en 30 días, uno que no se pudo armar, uno por % de las ventas con el
 *  corte de noviembre sin anotar y una venta de dos muebles a un proveedor. */
async function asegurarLibreta(api: APIRequestContext, admin: Sesion, sede: string) {
  await libretaDeLaSede(api, admin, sede, { admin: [`${sede.toLowerCase()}@supermercado.ejemplo`], mercaderista: ["marta@supermercado.ejemplo"] });
}

async function sembrar(api: APIRequestContext, sede: string, conLibreta = true) {
  const admin = await entrar(api, "admin");
  const worker = await entrar(api, "worker");
  await plano(api, admin, sede, sala(sede));
  if (conLibreta) await asegurarLibreta(api, admin, sede);
  const c = (d: number) => isoDentroDe(d);
  const venta = async (cuerpo: Record<string, unknown>) => {
    const r = await api.post("/api/ventas", { headers: conSesion(admin), data: { sede, ...cuerpo } });
    expect(r.status(), await r.text()).toBe(200);
    return r.json();
  };
  // La foto por revisar (GON-02·A, Café) y lo que no se pudo armar (PUN-02, Aseo).
  const foto = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Café", sede), correo: "ventas@cafe.ejemplo", desde: c(-30), hasta: c(150), lineas: [entera(`${sede}-GON-02`, 3_600_000)] }] });
  const gon2 = foto.pedidos[0].contratos[0].lease_id;
  const ns = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Aseo", sede), correo: "compras@aseo.ejemplo", desde: c(-20), hasta: c(120), lineas: [entera(`${sede}-PUN-02`, 2_400_000)] }] });
  const pun2 = ns.pedidos[0].contratos[0].lease_id;
  // Vence en 13 días (PUN-03, Aseo).
  const vence = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Aseo", sede), correo: "compras@aseo.ejemplo", desde: c(-170), hasta: c(13), lineas: [entera(`${sede}-PUN-03`, 3_600_000)] }] });
  const pun3 = vence.pedidos[0].contratos[0].lease_id;
  // Dos muebles a Bebidas: el contrato entero no se edita todavía.
  const dos = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Bebidas del Norte", sede), correo: "trade@bebidas.ejemplo", desde: c(-60), hasta: c(200), lineas: [entera(`${sede}-GON-01`, 2_700_000), entera(`${sede}-PUN-06`, 3_600_000)] }] });
  const [gon1, pun6] = dos.pedidos[0].contratos.map((x: { lease_id: number }) => x.lease_id);
  for (const id of [gon2, pun2, pun3, gon1, pun6]) await planometria(api, admin, id);
  await reporte(api, worker, sede, `${sede}-GON-02`, "montado");
  await reporte(api, worker, sede, `${sede}-PUN-02`, "no_montado");
  for (const cod of ["PUN-03", "GON-01", "PUN-06"]) await reporte(api, worker, sede, `${sede}-${cod}`, "montado");
  // Por % de las ventas, desde el 1 del mes pasado: el corte de ese mes está por anotar.
  const hoy = c(0);
  const mesPasado = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10);
  const pv = await api.post("/api/contratos/vender", { headers: conSesion(admin), data: {
    sede, proveedor: P("Galletas", sede), correo: "ventas@galletas.ejemplo", desde: mesPasado, hasta: c(120), tipo: "contrato",
    cobro: { modo: "ventas", porcentaje: 6, corte: "mensual" }, lineas: [{ espacio: `${sede}-PUN-08`, valor: 0 }] } });
  expect(pv.status(), await pv.text()).toBe(200);
  const pun8 = (await pv.json()).contratos[0].lease_id;
  await planometria(api, admin, pun8);
  await reporte(api, worker, sede, `${sede}-PUN-08`, "montado");
  // Aprobados: todo salvo la foto de GON-02, que queda por revisar.
  const aprobar = ["PUN-03", "GON-01", "PUN-06", "PUN-08"].map((x) => `${sede}-${x}`);
  for (const m of (await (await api.get("/api/mounts/", { headers: conSesion(admin) })).json()) as { id: number; space_code: string; estado: string }[]) {
    if (m.estado === "montado" && aprobar.includes(m.space_code)) {
      const v = await api.post(`/api/mounts/${m.id}/verificar`, { headers: conSesion(admin), data: { resultado: "coincide" } });
      expect(v.status(), await v.text()).toBe(200);
    }
  }
  // El apartado de dos muebles (GON-03·A y PUN-05, Café), caduca en 2 días.
  const ap = await venta({ tipo: "reserva", caduca: c(2), pedidos: [{ proveedor: P("Café", sede), correo: "ventas@cafe.ejemplo", desde: c(1), hasta: c(90), lineas: [entera(`${sede}-GON-03`, 1_350_000), entera(`${sede}-PUN-05`, 1_800_000)] }] });
  const reservas = ap.pedidos[0].reservas.map((x: { reserva_id: number }) => x.reserva_id);
  return { admin, worker, gon2, pun2, pun3, gon1, pun6, pun8, reservas };
}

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
async function capturarDialogo(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
}

const tarjeta = (page: Page, texto: string) => page.locator("[data-tablero] [data-tarjeta]", { hasText: texto });
async function abrirMenu(page: Page, texto: string) {
  const t = tarjeta(page, texto).first();
  await t.locator('[data-menu="tarjeta"] > button').click();
  return t.locator('[data-menu="tarjeta"] [role="menuitem"]');
}
const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();
/** El panel ya leyó todo lo que decide la columna de cada mueble (la frase deja de decir «Contando…»). */
async function panelListo(page: Page) {
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/muebles vendidos/);
}
/** «Te toca a ti» muestra 4: «Ver todos» abre el resto. */
async function verTodos(page: Page) {
  await panelListo(page);
  const b = page.locator('[data-columna="tu"]').getByRole("button", { name: /^Ver todos/ });
  if (await b.count()) await b.click();
}

test("A: con el interruptor apagado, la dirección de firmar lleva al Inicio de siempre", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ACA");
  await plano(request, admin, sede, sala(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/ventas/panel/firmar/r1");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-inicio]")).toBeVisible();
  await expect(page.locator("[data-firmar-el-apartado]")).toHaveCount(0);
  await expect(page.locator('[data-menu="tarjeta"]')).toHaveCount(0);
});

test("B: el «⋯» de las tarjetas y lo que hace cada opción", async ({ page, request }) => {
  test.setTimeout(300_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("AC");
  const s = await sembrar(request, sede);
  loSembradoFueAyer(sede);
  const admin = await entrar(request, "admin");
  await asegurarLibreta(request, admin, sede); // por si otro recorrido la pisó mientras se sembraba
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();
  await panelListo(page);
  await expect(tarjeta(page, "GON-02")).toHaveCount(1);
  await verTodos(page);
  await expect(tarjeta(page, "PUN-08")).toHaveCount(1);

  // El «⋯» de la foto por revisar, como el dibujo 09.
  let items = await abrirMenu(page, "GON-02");
  await expect(items).toHaveText(["Ver la ficha", "Ver el armado", "Editar el contrato", "Reenviar el contrato", "Terminar el contrato…"]);
  await capturar(page, "app-1440-09-panel-tarjeta-menu-terminar-el-contrato", true);
  // «Terminar el contrato…» abre el diálogo de siempre, sobre el panel.
  await items.filter({ hasText: "Terminar el contrato…" }).click();
  const fin = page.locator('[data-dialogo="terminar"]');
  await expect(fin.locator("h2")).toHaveText("¿Terminar el contrato de la GON-02·A?");
  await expect(fin).toContainText("No se deshace.");
  await fin.getByRole("button", { name: "Dejarlo así" }).click();
  await expect(fin).toHaveCount(0);
  await expect(tarjeta(page, "GON-02").locator('[data-menu="tarjeta"] > button')).toBeFocused();
  // «Reenviar el contrato»: el diálogo de la ficha; avisa, no se deshace.
  items = await abrirMenu(page, "GON-02");
  await items.filter({ hasText: "Reenviar el contrato" }).click();
  const re = page.locator('[data-dialogo="reenviar"]');
  await expect(re.locator("h2")).toHaveText(`¿Reenviar el contrato con ${P("Café", sede)}?`);
  await re.getByRole("button", { name: "Reenviar" }).click();
  await expect(ultimoAviso(page)).toContainText(`Reenviaste el contrato con ${P("Café", sede)}.`);
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);

  // El apartado: «Darle 7 días más», «Soltarlo ya» y «Cancelar el apartado…» se deshacen.
  items = await abrirMenu(page, "GON-03");
  await expect(items).toHaveText(["Ver la ficha", "Darle 7 días más", "Soltarlo ya", "Cancelar el apartado…"]);
  await capturar(page, "app-1440-I5-menu-darle-7-dias", false);
  await items.filter({ hasText: "Darle 7 días más" }).click();
  await expect(ultimoAviso(page)).toContainText("Le diste 7 días más al apartado de la GON-03·A: se suelta el");
  const hecho = page.locator("[data-hecho-hoy]");
  await expect(hecho.locator('[data-hecho="reserva_espacio.prorrogada"]').first()).toContainText("Le diste 7 días más al apartado de");
  await expect(hecho.locator('[data-hecho="reserva_espacio.prorrogada"]').first().locator("[data-deshacer]")).toBeVisible();
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");
  await expect(hecho.locator('[data-hecho="reserva_espacio.prorrogada"] [data-deshacer]')).toHaveCount(0);

  items = await abrirMenu(page, "GON-03");
  await items.filter({ hasText: "Soltarlo ya" }).click();
  const soltar = page.locator('[data-dialogo="soltar"]');
  await expect(soltar.locator("h2")).toHaveText("¿Soltar el apartado de la GON-03·A?");
  await expect(soltar).toContainText("Al proveedor no le llega ningún correo. Puedes deshacerlo durante 10 minutos.");
  await capturarDialogo(page, "app-1440-soltar-el-apartado");
  await soltar.getByRole("button", { name: "Soltarlo" }).click();
  await expect(ultimoAviso(page)).toContainText("Soltaste el apartado de la GON-03·A: quedó libre.");
  await expect(tarjeta(page, "GON-03")).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(tarjeta(page, "GON-03")).toHaveCount(1);

  items = await abrirMenu(page, "GON-03");
  await items.filter({ hasText: "Cancelar el apartado…" }).click();
  const can = page.locator('[data-dialogo="cancelar-apartado"]');
  await expect(can.locator("h2")).toHaveText("¿Cancelar el apartado de la GON-03·A?");
  await expect(can).toContainText("al proveedor no le llega ningún correo: el aviso sale al firmar.");
  await can.locator("[data-motivo-del-apartado]").selectOption("La tienda necesita el espacio");
  await capturarDialogo(page, "app-1440-cancelar-el-apartado");
  await can.getByRole("button", { name: "Sí, cancelar" }).click();
  await expect(ultimoAviso(page)).toContainText("Cancelaste la GON-03·A: quedó libre.");
  await expect(tarjeta(page, "GON-03")).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(tarjeta(page, "GON-03")).toHaveCount(1);

  // «Firmar contrato» del apartado: los dos muebles juntos (ronda 15, dibujo 11).
  await tarjeta(page, "GON-03").getByRole("button", { name: "Firmar contrato" }).click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/firmar/r${s.reservas[0]}$`));
  const fir = page.locator("[data-firmar-el-apartado]");
  await expect(fir.locator("h1")).toHaveText("Cerrar la venta");
  await expect(fir.locator("[data-se-firman-juntos]")).toContainText("Se firman juntos los 2 muebles del apartado:");
  await expect(fir.locator("[data-se-firman-juntos]")).toContainText("la GON-03·A y la PUN-05");
  await expect(fir.locator("[data-mueble-del-apartado]")).toHaveCount(2);
  await expect(fir.locator(".vn-grupo-cab")).toContainText(`${P("Café", sede)} firma 2 muebles`);
  await expect(fir).toContainText("Si no se firma, se libera solo el");
  await capturar(page, "app-1440-11-firmar-un-apartado-de-varios-muebles", true);
  // «Atrás» vuelve al panel sin firmar nada.
  await fir.getByRole("button", { name: "Atrás" }).click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(tarjeta(page, "GON-03")).toHaveCount(1);
  await tarjeta(page, "GON-03").getByRole("button", { name: "Firmar contrato" }).click();
  await fir.locator("[data-firmar-el-apartado-ok]").click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(ultimoAviso(page)).toContainText(`Firmaste el contrato con ${P("Café", sede)}: 2 muebles.`);
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(page.locator("[data-tablero] [data-tarjeta]", { hasText: "Firmarlo antes" })).toHaveCount(0);

  // «Resolver»: «Volver a mandarlo a armar» avisa y no se deshace.
  await tarjeta(page, "PUN-02").getByRole("button", { name: "Resolver" }).click();
  const armado = page.locator("[data-revisar-el-armado]");
  await expect(armado).toContainText("No se pudo armar");
  await expect(armado.locator("[data-terminar-desde-el-armado]")).toBeVisible();
  if (CAPTURAS) await armado.screenshot({ path: `${CAPTURAS}/app-1440-resolver-volver-a-mandarlo.png` });
  await armado.locator("[data-volver-a-mandarlo]").click();
  await expect(ultimoAviso(page)).toContainText("Le volviste a mandar a marta@supermercado.ejemplo el armado de PUN-02.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(hecho.locator('[data-hecho="montaje.rearmado"]').first().locator("[data-no-se-deshace]")).toBeVisible();
  // El atraso se cuenta desde hoy: arrancó hace 20 días, pero espera a quien monta, no te toca a ti.
  await expect(page.locator('[data-columna="otros"] [data-tarjeta]', { hasText: "PUN-02" })).toContainText("Lo arma marta@supermercado.ejemplo");

  // «Anotar las ventas» (§3.2b): se deshace.
  await tarjeta(page, "PUN-08").getByRole("button", { name: "Anotar las ventas" }).click();
  const an = page.locator('[data-dialogo="anotar-las-ventas"]');
  await expect(an.locator("h2")).toContainText("Las ventas de ");
  await expect(an.locator("h2")).toContainText("en la PUN-08");
  await expect(an).toContainText("Solo sus ventas: nunca las de otro proveedor.");
  await an.locator("[data-lo-vendido]").fill("9200000");
  await expect(an.locator("[data-se-cobra]")).toHaveText("Se cobra el 6 %: $ 552.000");
  await capturarDialogo(page, "app-1440-anotar-las-ventas");
  await an.locator("[data-guardar-el-corte]").click();
  await expect(ultimoAviso(page)).toContainText(`de ${P("Galletas", sede)}: se cobran $ 552.000.`);
  await expect(tarjeta(page, "PUN-08").getByRole("button", { name: "Anotar las ventas" })).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(tarjeta(page, "PUN-08").getByRole("button", { name: "Anotar las ventas" })).toBeVisible();
  await capturar(page, "app-1440-hecho-hoy-con-deshacer", true);

  // «Editar el contrato» de un contrato de varios muebles (2026-12-31): el
  // contrato entero, en el Vender en modo editar (lo prueba `editar-contrato`).
  items = await abrirMenu(page, "GON-01");
  const editarVarios = items.filter({ hasText: "Editar el contrato" });
  await expect(editarVarios).not.toHaveAttribute("aria-disabled", "true");
  await editarVarios.click();
  await expect(page.locator("[data-vender-nuevo] h1")).toHaveText(`Editar el contrato con ${P("Bebidas del Norte", sede)}`);
  await page.locator("[data-salir-de-la-edicion]").click();
  await expect(page.locator("[data-ficha-del-contrato]")).toBeVisible();
  await page.goto("/ventas/panel");
  await verTodos(page);

  // «Ofrecérsela a otro»: Vender con el mismo espacio, sin proveedor.
  items = await abrirMenu(page, "PUN-03");
  await expect(items).toContainText(["Renovar", "Ofrecérsela a otro"]);
  await items.filter({ hasText: "Ofrecérsela a otro" }).click();
  await expect(page.locator("[data-vender-nuevo]")).toBeVisible();
  await expect(page.locator("[data-vender-nuevo]")).toContainText("PUN-03");
  await expect(page.getByLabel("Proveedor", { exact: true })).toHaveValue("");

  // «Editar el contrato» de uno: el Vender en modo editar, con «¿Otro mueble?» (ronda 16, dibujo 11).
  await page.goto("/ventas/panel");
  await verTodos(page);
  items = await abrirMenu(page, "PUN-03");
  await items.filter({ hasText: "Editar el contrato" }).click();
  const otro = page.locator("[data-otro-mueble]");
  await expect(otro).toContainText("¿Otro mueble? A un contrato firmado no se le agregan muebles: véndelo aparte desde Vender y queda en su propio contrato, con su correo.");
  await expect(otro.getByRole("button", { name: "Vender otro espacio" })).toBeVisible();
  await capturar(page, "app-1440-r16-11-editar-otro-mueble-se-vende-aparte", false);
  // «Volver a la ficha» (ronda 16, dibujo 11): vuelve a la ficha de ese contrato.
  await expect(page.locator("[data-salir-de-la-edicion]")).toHaveText("Volver a la ficha");
  await page.locator("[data-salir-de-la-edicion]").click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${s.pun3}$`));
  await expect(page.locator("[data-ficha-del-contrato] h1")).toHaveText("PUN-03");
});

test("C: a 390 la tarjeta con su menú no se desborda; los diálogos dejan a mano sus botones", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "NORTE" : sedeUnica("ACC");
  // Sin libreta: este recorrido no le avisa a nadie (y así no la escribe a la vez que B).
  await sembrar(request, sede, false);
  loSembradoFueAyer(sede);
  const admin = await entrar(request, "admin");
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  // Con el servidor lento (como en el CI con varios recorridos a la vez): hasta
  // tener los reportes de montaje y los cortes, el tablero no dibuja tarjetas.
  // Si las dibujara, saltarían de columna al llegar los datos y el «⋯» abierto
  // se cerraría solo (PR 167, la primera corrida del CI).
  const lento = async (r: import("@playwright/test").Route) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); };
  await page.route(/\/api\/(mounts\/|cobros\/pendientes)/, lento);
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-frase-del-panel]")).toHaveText("Contando lo vendido…");
  await expect(page.locator("[data-tablero] [data-tarjeta]")).toHaveCount(0);
  await panelListo(page);
  await page.unroute(/\/api\/(mounts\/|cobros\/pendientes)/, lento);
  await expect(page.locator("[data-frase-del-panel]")).toContainText("6 te tocan a ti, 0 esperan a otros y 2 van bien.");
  await expect(tarjeta(page, "GON-02")).toHaveCount(1);
  await expect(tarjeta(page, "GON-02").getByRole("button", { name: "Revisar la foto" })).toBeVisible();
  await verTodos(page);
  const items = await abrirMenu(page, "GON-02");
  await expect(items).toHaveCount(5);
  for (const it of await items.all()) await expect(it).toBeInViewport({ ratio: 1 });
  const fuera = await page.evaluate(() => {
    const r = document.querySelector("[data-panel-de-ventas]") as HTMLElement;
    const borde = r.getBoundingClientRect().right + 1;
    return Array.from(r.querySelectorAll<HTMLElement>("[data-tablero] *"))
      .filter((el) => el.getBoundingClientRect().right > borde)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`).slice(0, 5);
  });
  expect(fuera).toEqual([]);
  await tarjeta(page, "GON-02").scrollIntoViewIfNeeded();
  await capturar(page, "app-390-tarjeta-con-su-menu", false);
  await page.keyboard.press("Escape");

  for (const [w, h] of [[1440, 900], [1280, 720], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [carta, opcion, data, botones] of [
      ["GON-03", "Cancelar el apartado…", "cancelar-apartado", ["Sí, cancelar", "Dejarlo así"]],
      ["GON-03", "Soltarlo ya", "soltar", ["Soltarlo", "Dejarlo así"]],
      ["PUN-08", "Anotar las ventas", "anotar-las-ventas", ["Guardar el corte", "Cancelar"]],
    ] as const) {
      const its = await abrirMenu(page, carta);
      await its.filter({ hasText: opcion }).click();
      const dlg = page.locator(`[data-dialogo="${data}"]`);
      for (const b of botones) await expect(dlg.getByRole("button", { name: b, exact: true }), `${b} a ${w}×${h}`).toBeInViewport({ ratio: 1 });
      if (w === 390 && data === "cancelar-apartado") await capturarDialogo(page, "app-390-cancelar-el-apartado");
      await page.keyboard.press("Escape");
      await expect(dlg).toHaveCount(0);
    }
  }
});
