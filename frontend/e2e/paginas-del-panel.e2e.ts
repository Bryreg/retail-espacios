/**
 * Las páginas del Panel de ventas (etapa 5 D del rediseño; dibujo aprobado:
 * MAPA §2.5, §3.6 a §3.8 y la ronda 16, dibujos 01 a 04). Detrás de «Probar el
 * diseño nuevo» y sólo para quien administra.
 *
 *  A. Apagado, nada cambia: las direcciones nuevas llevan al Inicio de siempre.
 *  B. «Datos por corregir»: la pastilla abre la página con un caso por fila (la
 *     misma cuenta); «Liberarla» y «Es al mes» se deshacen; «Pedirle la
 *     foto» avisa y no se deshace; Esc vuelve al panel con el foco en la pastilla.
 *  C. «Cargar de una planilla»: los dos pasos y «Guardar N y avisar» vuelve al
 *     panel con el aviso, sin «Deshacer».
 *  D. «Terminados y cancelados»: el historial con sus chips, la búsqueda y el
 *     motivo; el espacio abre su ficha (una página de Vender) y «Ver en el
 *     plano» de la ficha del contrato también.
 *  E. A 390, «Datos por corregir» no se desborda y sus botones se leen.
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»). Los casos que la
 * API ya no deja crear (un contrato sin mueble, uno que sólo vive en el plano,
 * uno de participación sin término, uno marcado reservado a mano, los cargados
 * antes sin decir si son al mes) se siembran en la base del servidor de la
 * prueba (`servidor.mjs` deja dónde está; o `BD_DE_CAPTURA`).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conSesion, entrar, isoDentroDe, libretaDeLaSede, plano, sedeUnica, sesionEnElNavegador, venderParticipacion, type Mueble, type Sesion } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";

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
  const L: Mueble[] = [1, 2, 3, 4].map((i) => m(`GON-0${i}`, "gondola", "Góndola doble", 3 + 6.4 * i, 10.32, 7.2, 1.6, 1.8, v,
    i <= 2 ? { gondolaType: "double", partes: { division: "participacion" } } : { gondolaType: "double" }));
  [9.2, 15.6, 22.0, 28.4].forEach((x, i) => {
    L.push(m(`PUN-0${2 * i + 1}`, "punta", "Punta de góndola", x, 5.96, 1.6, 1.0, 1.8));
    L.push(m(`PUN-0${2 * i + 2}`, "punta", "Punta de góndola", x, 14.68, 1.6, 1.0, 1.8));
  });
  return L;
}

/** Los proveedores son del supermercado: fuera de las capturas llevan el nombre de la sede. */
const P = (nombre: string, sede: string) => (CAPTURAS ? `${nombre} (ejemplo)` : `${nombre} ${sede} (ejemplo)`);
const entera = (espacio: string, valor: number) => ({ espacio, valor, modo_precio: "total", valor_tecleado: valor });

async function sembrar(api: APIRequestContext, sede: string) {
  const admin = await entrar(api, "admin");
  await plano(api, admin, sede, sala(sede));
  await libretaDeLaSede(api, admin, sede, { admin: [`${sede.toLowerCase()}@supermercado.ejemplo`], mercaderista: ["marta@supermercado.ejemplo"] });
  const c = (d: number) => isoDentroDe(d);
  const venta = async (cuerpo: Record<string, unknown>) => {
    const r = await api.post("/api/ventas", { headers: conSesion(admin), data: { sede, ...cuerpo } });
    expect(r.status(), await r.text()).toBe(200);
    return r.json();
  };
  // «Montaje sin reporte»: arrancó hace 75 días y nadie mandó la foto (PUN-01).
  const viejo = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Snacks", sede), correo: "ventas@snacks.ejemplo", desde: c(-75), hasta: c(105), lineas: [entera(`${sede}-PUN-01`, 3_240_000)] }] });
  // Con su dibujo, a quien monta ya le llegó el armado: se le puede pedir la foto.
  const FOTO = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
  const pl = await api.post(`/api/leases/${viejo.pedidos[0].contratos[0].lease_id}/planometria`, { headers: conSesion(admin), multipart: { file: { name: "plano.jpg", mimeType: "image/jpeg", buffer: FOTO } } });
  expect(pl.status(), await pl.text()).toBe(201);
  // «Participación sin mueble»: el 30 % de GON-01·A (el plano deja de venderla así en `sembrarEnLaBase`).
  await venderParticipacion(api, admin, sede, `${sede}-GON-01`, { proveedor: P("Lácteos", sede), puntosBasicos: 3000, valor: 900_000, desde: c(-10), hasta: c(95) });
  // Para el historial: uno cancelado con su motivo (PUN-07) y la ficha del espacio de PUN-03.
  const cancelado = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Café", sede), correo: "ventas@cafe.ejemplo", desde: c(-30), hasta: c(150), lineas: [entera(`${sede}-PUN-07`, 3_600_000)] }] });
  const lid = cancelado.pedidos[0].contratos[0].lease_id;
  const t = await api.post(`/api/ventas/c${lid}/terminar`, { headers: conSesion(admin), data: { lineas: [`c${lid}`], motivo: "Se cargó mal", alcance: "linea" } });
  expect(t.status(), await t.text()).toBe(200);
  const vivo = await venta({ tipo: "contrato", pedidos: [{ proveedor: P("Aseo", sede), correo: "compras@aseo.ejemplo", desde: c(-170), hasta: c(13), lineas: [entera(`${sede}-PUN-03`, 3_600_000)] }] });
  return { admin, viejo: viejo.pedidos[0].contratos[0].lease_id as number, pun3: vivo.pedidos[0].contratos[0].lease_id as number };
}

/** Dónde buscar la base del servidor de la prueba (`servidor.mjs` la crea en
 *  `E2E_TMP` o en la carpeta temporal, `recabra-e2e-*`): la que tiene el plano de
 *  la sede, que es única. Con `BD_DE_CAPTURA`, ésa. */
const DONDE_BUSCAR = process.env.BD_DE_CAPTURA || join(process.env.E2E_TMP || tmpdir(), "recabra-e2e-*", "recabra.db");

/** Lo que la API ya no deja crear, directo en la base del servidor (como los
 *  planos y contratos de antes): un contrato sin mueble (GON-05·A), uno de
 *  participación sin término (GON-02·B·PC3), uno marcado reservado a mano
 *  (GON-04·B), dos cargados antes sin decir si son al mes (PUN-02 y PUN-04),
 *  uno que sólo vive en el plano (NEV-04) y uno «Ocupado» a mano en el plano
 *  (PUN-09). */
function sembrarEnLaBase(sede: string) {
  execFileSync(process.env.E2E_PYTHON || "python3", ["-c", `
import glob, json, os, sqlite3, sys
from datetime import date, timedelta
s = sys.argv[2]; hoy = date.fromisoformat(sys.argv[3]); sufijo = sys.argv[4]
def tiene(bd):
    try:
        return sqlite3.connect(bd, timeout=30).execute("select 1 from layout_snapshots where sede = ?", (s,)).fetchone() is not None
    except sqlite3.Error:
        return False
bds = [b for b in sorted(glob.glob(sys.argv[1]), key=os.path.getmtime, reverse=True) if tiene(b)]
if not bds: sys.exit("No se encontró la base del servidor con el plano de " + s)
c = sqlite3.connect(bds[0], timeout=30)
def prov(n):
    n = n + sufijo
    r = c.execute("select id from suppliers where name = ?", (n,)).fetchone()
    if r: return r[0]
    return c.execute("insert into suppliers (name) values (?)", (n,)).lastrowid
def espacio(code, status="free"):
    r = c.execute("select id from spaces where code = ?", (code,)).fetchone()
    if r:
        c.execute("update spaces set status = ? where id = ?", (status, r[0])); return r[0]
    return c.execute("insert into spaces (code, svg_id, name, zone, sede, area_m2, status) values (?, ?, ?, 'x', ?, 0, ?)", (code, code, code.split(s + "-")[-1], s, status)).lastrowid
def contrato(code, p, d, h, v=1, forma=True):
    lid = c.execute("insert into space_leases (space_id, supplier_id, start_date, end_date, monthly_rent, is_active) values (?, ?, ?, ?, ?, 1)", (espacio(code), prov(p), str(d), str(h), v)).lastrowid
    if forma:
        c.execute("insert into condiciones_de_contrato (lease_id, modo_precio, creado_en) values (?, 'total', datetime('now'))", (lid,))
contrato(s + "-GON-05", "Aseo (ejemplo)", hoy - timedelta(days=60), date(2027, 6, 30), 2_000_000)
contrato(s + "-GON-02-B-PC3", "Snacks (ejemplo)", hoy - timedelta(days=76), date(2027, 3, 31), 1)
espacio(s + "-GON-04-B", "reserved")
for cod in ("PUN-02", "PUN-04"):
    contrato(s + "-" + cod, "Dulces (ejemplo)", hoy - timedelta(days=40), hoy + timedelta(days=140), 1_800_000, forma=False)
snap = c.execute("select id, fixtures_json from layout_snapshots where sede = ?", (s,)).fetchone()
fx = json.loads(snap[1])
base = {"sede": s, "rotY": 0, "w": 1.6, "d": 1.0, "h": 1.8, "color": "#818cf8"}
fx.append({**base, "id": "f-" + s + "-NEV-04", "code": "NEV-04", "type": "punta", "label": "Punta de góndola", "cx": 34.8, "cz": 5.96,
           "status": "occupied", "supplierName": "Lácteos (ejemplo)" + sufijo, "brandCategory": "Lácteos", "negotiatedValue": 900000,
           "startDate": "2026-02-01", "endDate": "2027-01-31"})
for f in fx:
    if f.get("code") == "GON-01": f.pop("partes", None)
fx.append({**base, "id": "f-" + s + "-PUN-09", "code": "PUN-09", "type": "punta", "label": "Punta de góndola", "cx": 34.8, "cz": 14.68, "status": "occupied"})
c.execute("update layout_snapshots set fixtures_json = ? where id = ?", (json.dumps(fx), snap[0]))
c.commit()
`, DONDE_BUSCAR, sede, isoDentroDe(0), CAPTURAS ? "" : ` ${sede}`]);
}

async function capturar(page: Page, nombre: string, completa = true) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  if (completa) {
    const alto = await page.evaluate(() => {
      const a = (document.querySelector("[data-area-del-panel]") || document.querySelector("[data-area-de-la-ficha-del-espacio]")) as HTMLElement | null;
      return a ? Math.ceil(a.getBoundingClientRect().top + a.scrollHeight + 8) : document.documentElement.scrollHeight;
    });
    await page.setViewportSize({ width: v.width, height: Math.max(v.height, alto) });
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}

const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();
const caso = (page: Page, tipo: string) => page.locator(`[data-caso][data-tipo="${tipo}"]`);
async function abrirElPanel(page: Page, admin: Sesion, sede: string) {
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ventas/panel");
  await expect(page.locator("[data-panel-de-ventas]")).toBeVisible();
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/muebles vendidos/);
}

test("A: con el interruptor apagado, las direcciones nuevas llevan al Inicio de siempre", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PDA");
  await plano(request, admin, sede, sala(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  for (const ruta of ["/ventas/panel/corregir", "/ventas/panel/planilla", "/ventas/panel/historial", `/vender/espacio/${sede}-PUN-01`]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-inicio]")).toBeVisible();
    await expect(page.locator("[data-datos-por-corregir], [data-planilla-del-panel], [data-historial-de-contratos], [data-ficha-del-espacio]")).toHaveCount(0);
  }
});

test("B: «Datos por corregir»: un caso por fila, lo que no avisa se deshace y Esc vuelve a la pastilla", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PDB");
  const s = await sembrar(request, sede);
  sembrarEnLaBase(sede);
  await abrirElPanel(page, s.admin, sede);
  const pastilla = page.locator('[data-pastilla="corregir"] button');
  await expect(pastilla).toBeVisible();
  const n = Number(await pastilla.locator("b").innerText());
  expect(n).toBeGreaterThanOrEqual(3);
  await pastilla.click();
  await expect(page).toHaveURL(/\/ventas\/panel\/corregir$/);
  await expect(page.locator("[data-datos-por-corregir]")).toBeVisible();
  await expect(page.locator("[data-sub-corregir]")).toHaveText(new RegExp(`^${n} casos en ${sede}`));
  await expect(page.locator("[data-caso]")).toHaveCount(n);
  await expect(page.getByRole("heading", { name: "Datos por corregir", level: 1 })).toBeFocused();
  // Lo que sólo vive en el plano sale de todas las sedes: otro recorrido que corre a la vez
  // (`decisiones-r19`) puede sumar o resolver uno suyo. Las cuentas que siguen, sólo de esta sede.
  // Sin `\b`: Playwright junta el título y la línea sin espacio («…planoNCO0QIG2-GON-01»),
  // así que el código de otra sede no siempre empieza en un borde de palabra.
  const deOtraSede = new RegExp(`(?<![A-Z0-9])(?!${sede}(?![0-9A-Za-z]))[A-Z]+0[0-9A-Z]{4}(?![0-9A-Za-z])`);
  const propios = page.locator("[data-caso]").filter({ hasNotText: deOtraSede });
  // Los casos de esta sede: otra copia del recorrido (un reintento) siembra los mismos códigos.
  const casoPropio = (tipo: string) => caso(page, tipo).filter({ hasNotText: deOtraSede });
  const p0 = await propios.count();
  await capturar(page, "app-1440-r16-01-datos-por-corregir");

  // Lo «Ocupado» a mano en el plano (PUN-09) es «Ocupado sin contrato» (ronda 19), con
  // «Dejarla libre» (lo recorre `decisiones-r19`), y no un contrato que pasar a la base.
  const residuo = casoPropio("Ocupado sin contrato").filter({ hasText: /^Ocupado sin contratoPUN-09:/ });
  await expect(residuo).toContainText("PUN-09: el plano la muestra ocupada y no tiene contrato ni apartado.");
  await expect(residuo.getByRole("button", { name: "Dejarla libre" })).not.toHaveAttribute("aria-disabled", "true");
  await expect(casoPropio("Contrato que solo vive en el plano").filter({ hasText: "PUN-09" })).toHaveCount(0);

  // «Marcado reservado a mano» → «Liberarla»: el caso sale; «Deshacer» lo devuelve.
  const aMano = casoPropio("Marcado reservado a mano");
  await expect(aMano).toContainText("GON-04·B: alguien la marcó «reservada» a mano, sin proveedor ni fecha. Así no se suelta nunca.");
  await aMano.getByRole("button", { name: "Liberarla" }).click();
  await expect(ultimoAviso(page)).toContainText("Liberaste GON-04·B.");
  await expect(aMano).toHaveCount(0);
  await expect(propios).toHaveCount(p0 - 1);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(aMano).toHaveCount(1);
  await expect(propios).toHaveCount(p0);

  // «¿Al mes o el total?» → «Es al mes»: se deshace.
  const precio = casoPropio("Contratos cargados antes: ¿el valor es al mes o el total?");
  await expect(precio).toContainText("2 contratos de la planilla vieja dicen «$ 1.800.000» sin decir si es al mes o por todo el periodo.");
  await precio.getByRole("button", { name: "Es al mes" }).click();
  await expect(ultimoAviso(page)).toContainText("Marcaste los 2 contratos como valor al mes.");
  await expect(precio).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(precio).toHaveCount(1);

  // «Contrato que solo vive en el plano» → «Pasarlo a la base»: se deshace.
  const soloPlano = casoPropio("Contrato que solo vive en el plano").filter({ hasText: "NEV-04" });
  await expect(soloPlano).toContainText("NEV-04, Lácteos (ejemplo)");
  await soloPlano.getByRole("button", { name: "Pasarlo a la base" }).click();
  await expect(ultimoAviso(page)).toContainText("Pasaste a la base el contrato de NEV-04.");
  await expect(soloPlano).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(soloPlano).toHaveCount(1);

  // «Contrato de participación sin término» → «Ponerle su %…» (el diálogo) y su «Deshacer».
  const st = casoPropio("Contrato de participación sin término");
  await expect(st).toContainText(/^Contrato de participación sin términoGON-02·B·PC3, Snacks \(ejemplo\).*: no dice qué % de la cara le toca, así que cuenta como la cara entera hasta que se aclare\. Por eso la GON-02·B se ve tomada\./);
  await st.getByRole("button", { name: "Ponerle su %…" }).click();
  const dlg = page.locator('[data-dialogo="ponerle-su-pct"]');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText("Su contrato no cambia: al proveedor no le llega ningún correo.");
  await dlg.locator("input").fill("30");
  await capturar(page, "app-1440-r16-02-ponerle-su-pct", false);
  await dlg.getByRole("button", { name: "Guardar el %" }).click();
  await expect(dlg).toHaveCount(0);
  await expect(ultimoAviso(page)).toContainText("Le pusiste el 30 % al contrato GON-02·B·PC3.");
  await expect(st).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(st).toHaveCount(1);

  // «Participación sin mueble» → «Terminar lo que queda…»: el diálogo del dibujo 03 (avisa, no se deshace).
  const sinPartes = casoPropio("Participación sin mueble");
  await expect(sinPartes).toContainText(/^Participación sin muebleGON-01·A: en Diseñar el plano ya no se vende por partes y tiene 1 participación viva de Lácteos .* hasta el /);
  await sinPartes.getByRole("button", { name: "Terminar lo que queda…" }).click();
  const fin = page.locator('[data-dialogo="terminar-lo-que-queda"]');
  await expect(fin).toBeVisible();
  await expect(fin).toContainText(/¿Terminar la participación de Lácteos .* en la GON-01·A\?/);
  await expect(fin).toContainText("«Tu contrato terminó», solo con lo suyo. Sin el motivo.");
  await expect(fin).toContainText("No se deshace. Si fue un error, vuelve a venderla desde Vender.");
  await capturar(page, "app-1440-r16-03-terminar-lo-que-queda", false);
  await fin.getByRole("button", { name: "Dejarlo así" }).click();
  await expect(fin).toHaveCount(0);

  // «Contrato sin mueble en el plano» → «Cancelar el contrato de la base»: el diálogo de
  // terminar de siempre, con a quién se avisa y «No se deshace».
  const sinMueble = casoPropio("Contrato sin mueble en el plano").filter({ hasText: "GON-05" });
  await sinMueble.getByRole("button", { name: "Cancelar el contrato de la base" }).click();
  await expect(page.locator(".pv-velo, [role=dialog]").last()).toContainText(/No se deshace/);
  await page.keyboard.press("Escape");

  // «Montaje sin reporte»: «Subir la foto tú» (ronda 19, lo recorre `decisiones-r19`);
  // «Pedirle la foto» avisa y no se deshace.
  const viejo = casoPropio("Montaje sin reporte").filter({ hasText: "PUN-01," });
  await expect(viejo).toContainText(/^Montaje sin reportePUN-01, Snacks .*: arrancó el .* y nadie mandó nunca la foto del armado\./);
  await expect(viejo.getByRole("button", { name: "Subir la foto tú" })).not.toHaveAttribute("aria-disabled", "true");
  await viejo.getByRole("button", { name: "Pedirle la foto a marta@supermercado.ejemplo" }).click();
  await expect(ultimoAviso(page)).toContainText("Le pediste a marta@supermercado.ejemplo la foto de PUN-01.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(viejo.getByRole("button", { name: /Pedirle la foto/ })).toHaveAttribute("aria-disabled", "true");

  // Esc vuelve al panel, con el foco en la pastilla.
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(pastilla).toBeFocused();
  // «Hecho hoy» lo dice: lo deshecho no vuelve a ofrecer «Deshacer»; pedirle la foto, «No se deshace».
  const hecho = page.locator("[data-hecho-hoy]");
  await hecho.getByRole("button", { name: /^Ver todo/ }).click();
  await expect(hecho).toContainText("Liberaste GON-04·B");
  await expect(hecho).toContainText("Deshiciste el cambio de GON-04·B");
  await expect(hecho).toContainText("Le recordaste a quien monta el armado de");
});

test("C: «Cargar de una planilla» es una página en dos pasos; guardar avisa y no se deshace", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PDC");
  const admin = await entrar(request, "admin");
  await plano(request, admin, sede, sala(sede));
  await libretaDeLaSede(request, admin, sede, { mercaderista: ["marta@supermercado.ejemplo"] });
  await abrirElPanel(page, admin, sede);
  await page.getByRole("button", { name: "Cargar de una planilla" }).click();
  await expect(page).toHaveURL(/\/ventas\/panel\/planilla$/);
  await expect(page.locator('[data-planilla-del-panel="1"]')).toBeVisible();
  await expect(page.getByText("Arrastra el archivo, Excel o CSV, o toca para elegirlo")).toBeVisible();
  await capturar(page, "app-1440-I10-planilla-paso-1");
  const csv = [
    "Espacio;Sede;Proveedor;Correo;Marca;Valor al mes;Desde;Hasta;Nota",
    `PUN-05;${sede};${P("Aseo", sede)};compras@aseo.ejemplo;Aseo;600000;01/01/2027;30/06/2027;`,
    `PUN-06;${sede};${P("Dulces", sede)};ventas@dulces.ejemplo;Dulces;600000;01/01/2027;30/06/2027;`,
    `GON-12;${sede};${P("Snacks", sede)};ventas@snacks.ejemplo;Snacks;450000;01/01/2027;30/06/2027;`,
  ].join("\n");
  await page.locator("[data-archivo-planilla]").setInputFiles({ name: "contratos-ejemplo.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.locator('[data-planilla-del-panel="2"]')).toBeVisible();
  await expect(page.locator("[data-resumen-planilla]")).toContainText("contratos-ejemplo.csv: 3 filas. 2 listas, 0 con aviso y 1 no entra.");
  await expect(page.locator('[data-fila-planilla="error"]')).toContainText("No entra");
  await capturar(page, "app-1440-I10-planilla-paso-2");
  await page.getByRole("button", { name: "Guardar 2 y avisar" }).click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(ultimoAviso(page)).toContainText("Guardaste 2 contratos de la planilla.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
});

test("D: el historial de contratos y la ficha del espacio, páginas del panel y de Vender", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PDD");
  const s = await sembrar(request, sede);
  await abrirElPanel(page, s.admin, sede);
  await page.getByRole("button", { name: "Terminados y cancelados" }).click();
  await expect(page).toHaveURL(/\/ventas\/panel\/historial$/);
  const h = page.locator("[data-historial-de-contratos]");
  await expect(h).toContainText(`Terminados, cancelados y reemplazados en ${sede}, sin límite de fecha.`);
  const fila = h.locator("tbody tr", { hasText: "PUN-07" });
  await expect(fila).toContainText(/Cancelado el /);
  await expect(fila).toContainText("Se cargó mal");
  await expect(h.locator('[data-chip="cancelado"] .n')).toHaveText("1");
  await capturar(page, "app-1440-C4-historial-de-contratos");
  await h.getByRole("searchbox").fill("no existe nada así");
  await expect(h.locator("[data-ninguno-coincide]")).toBeVisible();
  await h.getByRole("button", { name: "Quitar los filtros" }).click();
  // El espacio abre su ficha (una página de Vender).
  await fila.getByRole("button", { name: "PUN-07" }).click();
  await expect(page).toHaveURL(new RegExp(`/vender/espacio/${sede}-PUN-07$`));
  const f = page.locator("[data-ficha-del-espacio]");
  await expect(f.locator("h1")).toHaveText("PUN-07");
  await expect(f.locator("[data-contratos-del-espacio]")).toContainText("Cancelado");
  await expect(f.locator("[data-contratos-del-espacio]")).toContainText("Se cargó mal");
  await expect(f.locator('[data-accion="vender"]')).toBeVisible();
  // «← Vender» (o Esc) va a Vender.
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/contratos/);

  // «Ver en el plano» de la ficha del contrato abre la ficha del espacio.
  await page.goto(`/ventas/panel/contrato/c${s.pun3}`);
  await expect(page.locator("[data-ficha-del-contrato]")).toBeVisible();
  await page.getByRole("button", { name: "Más acciones de esta venta" }).click();
  await page.getByRole("menuitem", { name: "Ver en el plano" }).click();
  await expect(page).toHaveURL(new RegExp(`/vender/espacio/${sede}-PUN-03$`));
  await expect(f.locator("[data-estado-del-espacio]")).toHaveText("Vendido");
  await expect(f.getByRole("button", { name: "Renovar" })).toBeVisible();
  await expect(f.locator("[data-ver-la-ficha]")).toHaveCount(1);
  await capturar(page, "app-1440-C4-ficha-del-espacio");
  await f.locator("[data-ver-la-ficha]").click();
  await expect(page).toHaveURL(new RegExp(`/ventas/panel/contrato/c${s.pun3}$`));
});

test("E: a 390, «Datos por corregir» no se desborda y sus botones se leen", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PDE");
  const s = await sembrar(request, sede);
  sembrarEnLaBase(sede);
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirElPanel(page, s.admin, sede);
  await page.goto("/ventas/panel/corregir");
  await expect(page.locator("[data-caso]").first()).toBeVisible();
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(ancho).toBeLessThanOrEqual(390);
  for (const b of await page.locator("[data-caso] button").all()) {
    const caja = await b.boundingBox();
    expect(caja && caja.x >= 0 && caja.x + caja.width <= 390, await b.innerText()).toBeTruthy();
  }
  await capturar(page, "app-390-r16-01-datos-por-corregir");
});
