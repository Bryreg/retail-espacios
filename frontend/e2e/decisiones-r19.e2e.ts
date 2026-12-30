/**
 * Las cinco decisiones del dueño de la ronda 19 (30 dic 2026; dibujo aprobado:
 * MAPA §21, `png/ronda19/`, la opción recomendada en las cinco). Detrás de
 * «Probar el diseño nuevo» y sólo para quien administra.
 *
 *  A. Apagado, Diseñar el plano no trae la marca «Lleva planograma».
 *  B. Panel de ventas › Datos por corregir:
 *     · «Montaje sin reporte» → «Subir la foto tú» (el de «Revisar el armado»):
 *       la foto queda aprobada, el caso se va y «Deshacer» lo devuelve.
 *     · «Ocupado sin contrato» → «Dejarla libre»: si otra persona guardó el
 *       plano en el medio, lo dice y no cambia nada; después borra la marca
 *       vieja del plano, sin «Deshacer» («No se deshace» en «Hecho hoy»).
 *  C. Panel de planogramas: lo desmarcado no sale; un mueble desmarcado con su
 *     planograma publicado sale en «Datos por corregir» con «Retirar el
 *     planograma» y «Volver a marcarla», que abre el mueble en Diseñar el
 *     plano; vuelto a marcar, el caso se va.
 *  D. A 390, «Datos por corregir» y el diálogo de la foto no se desbordan.
 *
 * («Distribución para revisar» sin «Sigue bien así» lo cuida `probar-paneles`.)
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cabecera, conSesion, entrar, isoDentroDe, libretaDeLaSede, plano, sedeUnica, sesionEnElNavegador,
  type Mueble, type Sesion,
} from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
const FOTO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});
const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();
const P = (nombre: string, sede: string) => (CAPTURAS ? `${nombre} (ejemplo)` : `${nombre} ${sede} (ejemplo)`);

const m = (sede: string, code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, extra: Record<string, unknown> = {}): Mueble =>
  ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY: 0, w, d, h: 1.8, color: "#818cf8", ...extra });

/** La sala de ventas: puntas que se venden. */
const salaDeVentas = (sede: string): Mueble[] =>
  [1, 2, 3, 4].map((i) => m(sede, `PUN-0${i}`, "punta", "Punta de góndola", 4 + 4 * i, 4, 1.6, 1.0));

/** La sala de planogramas: muebles de la tienda (no se venden). GON-12 y GON-13
 *  sin la marca «Lleva planograma» (ronda 19: «para ubicarte»). */
const salaDePlanogramas = (sede: string, nev6 = true): Mueble[] => [
  m(sede, "GON-09", "gondola", "Góndola de la casa", 6, 3, 7.2, 1.6, { gondolaType: "double", rentable: false }),
  m(sede, "GON-12", "gondola", "Góndola de la casa", 6, 9, 4.4, 0.9, { gondolaType: "wall", rentable: false, llevaPlanograma: false }),
  m(sede, "GON-13", "gondola", "Góndola de la casa", 14, 9, 4.4, 0.9, { gondolaType: "wall", rentable: false, llevaPlanograma: false }),
  m(sede, "NEV-06", "nevera_puertas", "Nevera de puertas", 18, 3, 3.2, 1.0, { rentable: false, ...(nev6 ? {} : { llevaPlanograma: false }) }),
];

const DONDE_BUSCAR = process.env.BD_DE_CAPTURA || join(process.env.E2E_TMP || tmpdir(), "recabra-e2e-*", "recabra.db");

/** En la base del servidor de la prueba (la API ya no deja escribirlo): un
 *  «Ocupado» puesto a mano en el plano viejo (PUN-09), o mover la revisión del
 *  plano como si otra persona lo hubiera guardado (`otro`). */
function enLaBase(sede: string, que: "marca" | "otro") {
  execFileSync(process.env.E2E_PYTHON || "python3", ["-c", `
import glob, json, os, sqlite3, sys
from datetime import datetime, timedelta, timezone
s = sys.argv[2]
def tiene(bd):
    try:
        return sqlite3.connect(bd, timeout=30).execute("select 1 from layout_snapshots where sede = ?", (s,)).fetchone() is not None
    except sqlite3.Error:
        return False
bds = [b for b in sorted(glob.glob(sys.argv[1]), key=os.path.getmtime, reverse=True) if tiene(b)]
if not bds: sys.exit("No se encontró la base del servidor con el plano de " + s)
c = sqlite3.connect(bds[0], timeout=30)
snap = c.execute("select id, fixtures_json from layout_snapshots where sede = ?", (s,)).fetchone()
if sys.argv[3] == "marca":
    fx = json.loads(snap[1])
    fx.append({"sede": s, "rotY": 0, "w": 1.6, "d": 1.0, "h": 1.8, "color": "#818cf8", "id": "f-" + s + "-PUN-09", "code": "PUN-09",
               "type": "punta", "label": "Punta de góndola", "cx": 24, "cz": 9, "status": "occupied"})
    c.execute("update layout_snapshots set fixtures_json = ? where id = ?", (json.dumps(fx), snap[0]))
else:
    c.execute("update layout_snapshots set updated_at = ? where id = ?", (str(datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(seconds=1)), snap[0]))
c.commit()
`, DONDE_BUSCAR, sede, que]);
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

async function entrarConDiseno(page: Page, admin: Sesion, sede: string) {
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function sembrarVentas(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  await plano(api, admin, sede, salaDeVentas(sede));
  await libretaDeLaSede(api, admin, sede, { mercaderista: ["marta@supermercado.ejemplo"] });
  // «Montaje sin reporte»: arrancó hace 75 días y nadie mandó la foto (PUN-01).
  const r = await api.post("/api/ventas", { headers: conSesion(admin), data: { sede, tipo: "contrato", pedidos: [{
    proveedor: P("Snacks", sede), correo: "ventas@snacks.ejemplo", desde: isoDentroDe(-75), hasta: isoDentroDe(105),
    lineas: [{ espacio: `${sede}-PUN-01`, valor: 3_240_000, modo_precio: "total", valor_tecleado: 3_240_000 }] }] } });
  expect(r.status(), await r.text()).toBe(200);
  enLaBase(sede, "marca");
  return admin;
}

async function abrirCorregirVentas(page: Page, admin: Sesion, sede: string) {
  await entrarConDiseno(page, admin, sede);
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/muebles? vendidos? en/);
  await page.locator('[data-pastilla="corregir"] button').click();
  await expect(page).toHaveURL(/\/ventas\/panel\/corregir$/);
  await expect(page.locator("[data-sub-corregir]")).toHaveText(/casos? en /);
}

const caso = (page: Page, tipo: string) => page.locator(`[data-caso][data-tipo="${tipo}"]`);

test("A: con el interruptor apagado, Diseñar el plano no trae «Lleva planograma»", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("RNA");
  await plano(request, admin, sede, salaDePlanogramas(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/plano");
  const nev = page.locator(`svg rect[data-codigo='NEV-06']`);
  await expect(nev).toBeVisible();
  await nev.click();
  await expect(page.locator('[data-campo="destino"]')).toBeVisible();
  await expect(page.locator('[data-campo="lleva-planograma"]')).toHaveCount(0);
});

test("B: «Subir la foto tú» cierra el montaje sin reporte y se deshace; «Dejarla libre» respeta el 409 y no se deshace", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("RNB");
  const admin = await sembrarVentas(request, sede);
  await abrirCorregirVentas(page, admin, sede);
  await capturar(page, "app-1440-r19-00-datos-por-corregir");

  // «Montaje sin reporte»: «Subir la foto tú» (principal) y «Pedirle la foto a …».
  const viejo = caso(page, "Montaje sin reporte").filter({ hasText: "PUN-01," });
  await expect(viejo).toContainText(/^Montaje sin reportePUN-01, Snacks .*: arrancó el .* y nadie mandó nunca la foto del armado\./);
  const subir = viejo.getByRole("button", { name: "Subir la foto tú" });
  await expect(subir).toHaveClass(/pv-btn-pri/);
  await expect(subir).not.toHaveAttribute("aria-disabled", "true");
  await expect(viejo.getByRole("button", { name: "Ya estaba armada" })).toHaveCount(0);
  await expect(viejo.getByRole("button", { name: "Pedirle la foto a marta@supermercado.ejemplo" })).toBeVisible();
  await capturar(page, "app-1440-r19-1-subir-la-foto-tu");
  await subir.click();
  const dlg = page.locator('[data-dialogo="subir-la-foto-del-caso"]');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole("heading")).toHaveText("Subir la foto del armado de PUN-01");
  await expect(dlg).toContainText("Queda como la foto del armado de este contrato; a marta@supermercado.ejemplo no le llega ningún correo.");
  await expect(dlg.getByRole("button", { name: "Elegir la foto" })).toBeFocused();
  await expect(dlg.locator("[data-ya-la-mire]")).toBeChecked();
  await expect(dlg).toContainText("Ya la miré: está bien armada. Se aprueba y el caso se va de Datos por corregir.");
  await expect(dlg).toContainText("Se deshace durante 10 minutos, en el aviso de abajo y en «Hecho hoy».");
  // Sin foto no sube: la foto es la prueba.
  await dlg.locator("[data-subir-la-foto]").click();
  await expect(dlg.getByRole("alert")).toHaveText("Elige la foto primero.");
  await dlg.locator("[data-foto-de-la-oficina]").setInputFiles({ name: "foto-pun-01-ejemplo.jpg", mimeType: "image/jpeg", buffer: FOTO });
  await expect(dlg).toContainText("foto-pun-01-ejemplo.jpg");
  await capturar(page, "app-1440-r19-1-dialogo-subir-la-foto-tu", false);
  await dlg.locator("[data-subir-la-foto]").click();
  await expect(dlg).toHaveCount(0);
  await expect(ultimoAviso(page)).toContainText("Subiste la foto del armado de PUN-01: quedó aprobada.");
  await expect(viejo).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");
  await expect(viejo).toHaveCount(1);

  // «Ocupado sin contrato» (el «Ocupado» a mano del plano viejo): «Registrar su contrato» y «Dejarla libre».
  const ocupado = caso(page, "Ocupado sin contrato").filter({ hasText: /^Ocupado sin contratoPUN-09:/ });
  await expect(ocupado).toContainText("PUN-09: el plano la muestra ocupada y no tiene contrato ni apartado.");
  await expect(ocupado.getByRole("button", { name: "Registrar su contrato" })).toBeVisible();
  const libre = ocupado.getByRole("button", { name: "Dejarla libre" });
  await expect(libre).not.toHaveAttribute("aria-disabled", "true");
  // Ya no sale como «Contrato que solo vive en el plano».
  await expect(caso(page, "Contrato que solo vive en el plano").filter({ hasText: "PUN-09" })).toHaveCount(0);
  await capturar(page, "app-1440-r19-2-dejarla-libre");
  // Otra persona guardó el plano en el medio: lo dice y no cambia nada.
  enLaBase(sede, "otro");
  await libre.click();
  await expect(ultimoAviso(page)).toContainText(`Otra persona guardó el plano de ${sede} mientras lo mirabas. No se cambió nada`);
  await expect(ocupado).toHaveCount(1);
  // Ahora sí: borra la marca vieja; no se deshace.
  await expect(async () => {
    await libre.click();
    await expect(ultimoAviso(page)).toContainText("Dejaste libre PUN-09: se borró la marca «Ocupado» vieja del plano. No se deshace.", { timeout: 3000 });
  }).toPass({ timeout: 40_000 });
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(ocupado).toHaveCount(0);
  const previo = await (await request.get("/api/layout/importacion/previo", { headers: cabecera(admin) })).json();
  expect(previo.incompletos.filter((x: { espacio: string }) => x.espacio === `${sede}-PUN-09`)).toEqual([]);

  // «Hecho hoy» del panel: «Dejarla libre» dice «No se deshace».
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  const hecho = page.locator("[data-hecho-hoy]");
  const verTodo = hecho.getByRole("button", { name: /^Ver todo/ });
  if (await verTodo.count()) await verTodo.click();
  const marca = hecho.locator('[data-hecho="espacio.marca_borrada"]').first();
  await expect(marca).toContainText("Dejaste libre PUN-09: se borró la marca «Ocupado» vieja del plano");
  await expect(marca.locator("[data-no-se-deshace]")).toHaveText("No se deshace");
});

test("C: «Lleva planograma»: lo desmarcado no sale y «Volver a marcarla» abre el mueble en Diseñar el plano", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("RNC");
  const admin = await entrar(request, "admin");
  const h = { headers: cabecera(admin) };
  await plano(request, admin, sede, salaDePlanogramas(sede));
  // NEV-06 con su planograma publicado; después se le quita la marca.
  const d = await request.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Lácteos (ejemplo)", tipo: "categoria", color: "d1" } });
  expect(d.status(), await d.text()).toBe(201);
  const did = (await d.json()).id;
  const base = { sede, fixture_id: `f-${sede}-NEV-06`, cara: "A" };
  const v = [[0, 0], [1, 0], [1, 1], [0, 1]];
  let r = await request.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas: [{ destino_id: did, pb: 100, vertices: v }] } });
  const pb = (await r.json()).revision.dibujado[String(did)];
  r = await request.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 1, piezas: [{ destino_id: did, pb, vertices: v }] } });
  expect(r.status(), await r.text()).toBe(200);
  const { hoy } = await (await request.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  r = await request.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 2, rige_desde: hoy } });
  expect(r.status(), await r.text()).toBe(200);
  await plano(request, admin, sede, salaDePlanogramas(sede, false));

  await entrarConDiseno(page, admin, sede);
  await page.goto("/planogramas/panel");
  const panel = page.locator("[data-panel-de-planogramas]");
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/caras? llevan? planograma/);
  // Las Góndolas 12 y 13, sin marcar, no salen; NEV-06 sí (tiene planograma).
  await expect(panel).toContainText("NEV-06");
  await expect(panel).toContainText("GON-09");
  await expect(panel).not.toContainText("GON-12");
  await expect(panel).not.toContainText("GON-13");
  await capturar(page, "app-1440-r19-4-panel-solo-lo-marcado");

  const pastilla = page.locator('[data-pastilla="corregir"]');
  await expect(pastilla).toContainText("1 dato por corregir");
  await pastilla.getByRole("button").click();
  await expect(page).toHaveURL(/\/planogramas\/panel\/corregir$/);
  const pagina = page.locator('[data-datos-por-corregir="planogramas"]');
  const c = pagina.locator('[data-caso="cara_sin_planograma"]');
  await expect(c).toContainText("Planograma de una cara que ya no lleva planograma");
  await expect(c).toContainText("NEV-06, Nevera de puertas: se desmarcó «Lleva planograma» en Diseñar el plano y su planograma sigue publicado.");
  await expect(c.locator("[data-retirar]")).toHaveText("Retirar el planograma");
  await expect(c.locator("[data-a-disenar]")).toHaveCount(0);
  await expect(c.locator("[data-volver-a-marcarla]")).toHaveText("Volver a marcarla");
  await capturar(page, "app-1440-r19-5-volver-a-marcarla", false);
  // «Retirar el planograma» se deshace, como siempre.
  await c.locator("[data-retirar]").click();
  await expect(ultimoAviso(page)).toContainText("Retiraste el planograma de NEV-06: ya no rige.");
  await expect(pagina).toContainText("Nada por corregir");
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(c).toBeVisible();

  // «Volver a marcarla»: Diseñar el plano, con NEV-06 elegido y su marca a mano.
  await c.locator("[data-volver-a-marcarla]").click();
  await expect(page).toHaveURL(/\/plano$/);
  const marca = page.locator("[data-lleva-planograma]");
  await expect(marca).toBeVisible();
  await expect(page.locator("[data-codigo-del-mueble]")).toContainText("NEV-06");
  await expect(marca).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("[data-ni-se-vende-ni-lleva]")).toHaveText("Ni se vende ni lleva planograma: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas.");
  await page.locator('[data-campo="lleva-planograma"]').scrollIntoViewIfNeeded();
  await capturar(page, "app-1440-r19-4-disenar-el-plano-lleva-planograma", false);
  await marca.click();
  await expect(marca).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("[data-ni-se-vende-ni-lleva]")).toHaveCount(0);
  // Se guarda en el plano (la base no cambia).
  await expect.poll(async () => {
    const l = await (await request.get(`/api/layout/${sede}`, h)).json();
    return l.fixtures.find((f: { code: string }) => f.code === "NEV-06")?.llevaPlanograma;
  }, { timeout: 30_000 }).toBe(true);
  await page.goto("/planogramas/panel/corregir");
  await expect(page.locator('[data-datos-por-corregir="planogramas"]')).toContainText("Nada por corregir");
});

test("D: a 390, «Datos por corregir» y el diálogo de la foto no se desbordan", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("RND");
  const admin = await sembrarVentas(request, sede);
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirCorregirVentas(page, admin, sede);
  const ancho = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await ancho()).toBeLessThanOrEqual(390);
  await capturar(page, "app-390-r19-datos-por-corregir");
  const viejo = caso(page, "Montaje sin reporte").filter({ hasText: "PUN-01," });
  await viejo.getByRole("button", { name: "Subir la foto tú" }).click();
  const dlg = page.locator('[data-dialogo="subir-la-foto-del-caso"]');
  await expect(dlg).toBeVisible();
  // El botón de abajo queda a mano, dentro de la pantalla.
  const b = await dlg.locator("[data-subir-la-foto]").boundingBox();
  expect(b).not.toBeNull();
  expect(b!.x + b!.width).toBeLessThanOrEqual(390);
  expect(b!.y + b!.height).toBeLessThanOrEqual(844);
  expect(await ancho()).toBeLessThanOrEqual(390);
  await capturar(page, "app-390-r19-dialogo-subir-la-foto-tu", false);
});
