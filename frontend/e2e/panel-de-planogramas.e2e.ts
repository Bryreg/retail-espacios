/**
 * El Panel de planogramas (etapa 5 E del rediseño; dibujo aprobado: MAPA §5.1
 * y §5.2, ronda 16 dibujos 05, 06 y 16, ronda 18). Detrás de «Probar el diseño
 * nuevo» y sólo para quien administra.
 *
 *  A. Apagado, nada cambia: `/planogramas/panel` lleva al Inicio y Montajes es
 *     la pantalla de siempre.
 *  B. Encendido: las tres columnas (una cara en una sola), la frase, la
 *     insignia de la pestaña = «Te toca a ti», la tabla, «Revisar el armado»
 *     con la guía y la foto; «Armado bien» se deshace (y «Hecho hoy» lo dice);
 *     «Hay que corregir» y «Recordarle» avisan y no se deshacen; «Volver a
 *     mandarlo a armar»; el «⋯» y su «Historial»; «Panel | Montajes».
 *  C. «Datos por corregir» sin el ERP: el planograma de una cara que ya no está
 *     (se retira y se deshace) y la línea «Sin el ERP conectado…».
 *  D. Quien monta va a Montajes; a 390 nada se desborda y el diálogo deja a
 *     mano su botón.
 *  E. Con el ERP conectado: «Producto que el ERP ya no trae», «Quitarlo del
 *     borrador» y «Dejarlo», cada uno con su «Deshacer».
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import {
  URL_ERP, cabecera, conSesion, entrar, fundar, libretaDeLaSede, plano, sedeUnica, sesionDeCuenta, sesionEnElNavegador, slugUnico,
  type Mueble, type Sesion,
} from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
/** Un dibujo esquemático de la cara armada (un PNG de verdad, con sus franjas de
 *  colores y sus entrepaños): nada que parezca la foto de una tienda. */
function pngDeArmado(): Buffer {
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
const FOTO = pngDeArmado();

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

/** La sala del dibujo: muebles que no se venden (llevan planograma) y una punta que se vende. */
function sala(sede: string): Mueble[] {
  const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, h: number, extra: Record<string, unknown> = {}): Mueble =>
    ({ id: `f-${sede}-${code}`, code, sede, type, label, cx, cz, rotY: 0, w, d, h, color: "#818cf8", rentable: false, ...extra });
  return [
    m("GON-09", "gondola", "Góndola de la casa", 6, 3, 7.2, 1.6, 1.8, { gondolaType: "double" }),
    m("GON-10", "gondola", "Góndola mural", 6, 8, 7.2, 0.6, 1.8, { gondolaType: "wall" }),
    m("GON-11", "gondola", "Góndola de la casa", 16, 3, 7.2, 1.6, 1.8, { gondolaType: "double" }),
    m("NEV-02", "nevera_puertas", "Nevera de puertas", 16, 8, 3.2, 1.0, 2.1),
    m("NEV-03", "nevera_puertas", "Nevera de puertas", 21, 8, 3.2, 1.0, 2.1),
    m("ISL-01", "punta", "Isla de temporada", 24, 3, 1.6, 1.0, 1.8),
    { ...m("PUN-01", "punta", "Punta de góndola", 28, 3, 1.6, 1.0, 1.8), rentable: true },
  ];
}

/** Las caras del dibujo con su estado; devuelve la versión de cada una. */
async function sembrar(api: APIRequestContext, sede: string, conLibreta = true, s?: Sesion) {
  const admin = s ?? await entrar(api, "admin");
  const h = { headers: conSesion(admin) };
  await plano(api, admin, sede, sala(sede));
  if (conLibreta) await libretaDeLaSede(api, admin, sede, { mercaderista: ["marta@supermercado.ejemplo"] });
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  const destinos: Record<string, number> = {};
  for (const [nombre, color] of [["Lácteos (ejemplo)", "d1"], ["Galletas (ejemplo)", "d2"], ["Snacks (ejemplo)", "d3"], ["Bebidas (ejemplo)", "d4"]] as const) {
    const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre, tipo: "categoria", color, en_la_sede: true } });
    expect(d.status(), await d.text()).toBe(201);
    destinos[nombre] = (await d.json()).id;
  }
  /** El borrador con franjas verticales: el % de cada una es lo que dibuja (lo dice el servidor). */
  const borrador = async (code: string, cara: "A" | "B", nombres: string[]) => {
    const base = { sede, fixture_id: `f-${sede}-${code}`, cara };
    const c = await (await api.get("/api/planogramas/cara", { ...h, params: base })).json();
    const ancho = 1 / nombres.length;
    let piezas = nombres.map((n, i) => ({ destino_id: destinos[n], pb: Math.floor(10000 / nombres.length) - 100, vertices: [[i * ancho, 0], [(i + 1) * ancho, 0], [(i + 1) * ancho, 1], [i * ancho, 1]] }));
    let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: c.planograma.version, piezas } });
    expect(r.status(), await r.text()).toBe(200);
    const dib = (await r.json()).revision.dibujado as Record<string, number>;
    piezas = piezas.map((p) => ({ ...p, pb: dib[String(p.destino_id)] }));
    r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: c.planograma.version + 1, piezas } });
    expect(r.status(), await r.text()).toBe(200);
    return { base, version: (await r.json()).planograma.version as number };
  };
  const publicar = async (code: string, cara: "A" | "B", nombres: string[], rige = hoy) => {
    const { base, version } = await borrador(code, cara, nombres);
    const p = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version, rige_desde: rige } });
    expect(p.status(), await p.text()).toBe(200);
    const pl = (await p.json()).planograma;
    return (pl.vigente ?? pl.programadas[0]).id as number;
  };
  const token = async (version: number) => {
    const e = await api.post("/api/planogramas/guia/enlace", { ...h, data: { version_id: version } });
    expect(e.status(), await e.text()).toBe(200);
    return new URL((await e.json()).url).searchParams.get("t")!;
  };
  const avisar = async (version: number, e: Record<string, unknown>, conFoto: boolean) => {
    const t = { Authorization: `Bearer ${await token(version)}` };
    if (conFoto) {
      const f = await api.post("/api/guia/foto", { headers: t, multipart: { foto: { name: "armado.png", mimeType: "image/png", buffer: FOTO } } });
      expect([200, 201], await f.text()).toContain(f.status());
    }
    const a = await api.post("/api/guia/aviso", { headers: t, data: e });
    expect([200, 201], await a.text()).toContain(a.status());
  };
  // Borrador con productos (GON-10), y uno que todavía no rige (ISL-01).
  await borrador("GON-10", "A", ["Lácteos (ejemplo)", "Galletas (ejemplo)", "Snacks (ejemplo)"]);
  const manana = new Date(Date.parse(`${hoy}T12:00:00Z`) + 8 * 86_400_000).toISOString().slice(0, 10);
  const isl = await publicar("ISL-01", "A", ["Bebidas (ejemplo)", "Snacks (ejemplo)"], manana);
  // Lo arma quien monta (GON-09·A), llegó la foto (GON-09·B), armado bien (NEV-02).
  const g9a = await publicar("GON-09", "A", ["Lácteos (ejemplo)", "Galletas (ejemplo)", "Snacks (ejemplo)", "Bebidas (ejemplo)"]);
  const g9b = await publicar("GON-09", "B", ["Galletas (ejemplo)", "Snacks (ejemplo)", "Bebidas (ejemplo)"]);
  await avisar(g9b, { estado: "montada" }, true);
  const nev2 = await publicar("NEV-02", "A", ["Lácteos (ejemplo)", "Bebidas (ejemplo)", "Galletas (ejemplo)"]);
  await avisar(nev2, { estado: "montada" }, true);
  const r = await api.post("/api/planogramas/supervision/revisar", { ...h, data: { version_id: nev2, resultado: "coincide" } });
  expect(r.status(), await r.text()).toBe(200);
  return { admin, hoy, isl, g9a, g9b, nev2, avisar, publicar };
}

/** NEV-05: su planograma se publica y después el mueble sale del plano (la cara «ya no lleva planograma»). */
async function unaCaraQueYaNoEsta(api: APIRequestContext, admin: Sesion, sede: string) {
  const conNev5 = [...sala(sede), { ...sala(sede)[3], id: `f-${sede}-NEV-05`, code: "NEV-05", cx: 30 }];
  await plano(api, admin, sede, conNev5);
  const h = { headers: cabecera(admin) };
  const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Lácteos (ejemplo)", tipo: "categoria", color: "d1" } });
  expect(d.status(), await d.text()).toBe(201);
  const did = (await d.json()).id;
  const base = { sede, fixture_id: `f-${sede}-NEV-05`, cara: "A" };
  const v = [[0, 0], [1, 0], [1, 1], [0, 1]];
  let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas: [{ destino_id: did, pb: 100, vertices: v }] } });
  const pb = (await r.json()).revision.dibujado[String(did)];
  r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 1, piezas: [{ destino_id: did, pb, vertices: v }] } });
  expect(r.status(), await r.text()).toBe(200);
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  r = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 2, rige_desde: hoy } });
  expect(r.status(), await r.text()).toBe(200);
  await plano(api, admin, sede, sala(sede));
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
# El borrador de la mural lleva días (el dibujo: «Abrir el borrador»).
for i, b in c.execute("select id, borrador_en from planogramas where sede = ? and borrador_en is not null", (sys.argv[2],)).fetchall():
    c.execute("update planogramas set borrador_en = ? where id = ?", (str(datetime.fromisoformat(b) - timedelta(days=4)), i))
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
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  if (completa) await page.setViewportSize(v);
}

const tarjeta = (page: Page, texto: string) => page.locator("[data-tablero] [data-tarjeta]", { hasText: texto });
const columna = (page: Page, g: "tu" | "otros" | "bien") => page.locator(`[data-columna="${g}"]`);
const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();
async function panelListo(page: Page) {
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(/caras? llevan? planograma/);
}
async function abrirElPanel(page: Page, admin: Sesion, sede: string) {
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/planogramas/panel");
  await expect(page.locator("[data-panel-de-planogramas]")).toBeVisible();
  await panelListo(page);
}

test("A: con el interruptor apagado, `/planogramas/panel` lleva al Inicio y Montajes es el de siempre", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PPA");
  await plano(request, admin, sede, sala(sede));
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/planogramas/panel");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-inicio]")).toBeVisible();
  await expect(page.locator("[data-panel-de-planogramas]")).toHaveCount(0);
  await page.goto("/montajes");
  await expect(page.locator("[data-panel-de-planogramas]")).toHaveCount(0);
  await expect(page.locator("[data-barra-de-la-sede]")).toHaveCount(0);
});

test("B: las columnas, la tabla, «Revisar el armado» y lo que hace cada botón", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PP");
  const s = await sembrar(request, sede);
  loSembradoFueAyer(sede);
  await abrirElPanel(page, s.admin, sede);

  // La frase y las columnas: 8 caras, cada una en una sola columna.
  await expect(page.locator("[data-frase-del-panel]")).toHaveText(`En ${sede}, 8 caras llevan planograma: 5 te tocan a ti, 2 esperan a otros y 1 va bien.`);
  await expect(columna(page, "tu").locator("[data-col]")).toContainText("5 caras");
  await expect(columna(page, "otros").locator("[data-col]")).toContainText("2 caras");
  await expect(columna(page, "bien").locator("[data-col]")).toContainText("1 cara");
  // La insignia de la pestaña cuenta lo mismo que «Te toca a ti».
  await expect(page.locator('[data-insignia="panel-planogramas"]')).toHaveText("5");
  // «Te toca a ti»: la foto arriba, después el borrador y las que no tienen planograma.
  const tu = columna(page, "tu").locator("[data-tarjeta]");
  await expect(tu.nth(0)).toContainText("GON-09·B");
  await expect(tu.nth(0).locator('[data-accion="revisar-foto"]')).toHaveText("Revisar la foto");
  await expect(tu.nth(1)).toContainText("GON-10");
  await expect(tu.nth(1)).toContainText("Publicarlo con una fecha");
  // Con las capturas, el borrador lleva 4 días: «Abrir el borrador», como el dibujo.
  if (process.env.BD_DE_CAPTURA) await expect(tu.nth(1).locator('[data-accion="abrir-borrador"]')).toHaveText("Abrir el borrador");
  else await expect(tu.nth(1).locator('[data-accion="publicar"]')).toHaveText("Publicarlo");
  for (const c of ["GON-11·A", "GON-11·B", "NEV-03"]) {
    await expect(tarjeta(page, c)).toContainText("Todavía no tiene planograma");
    await expect(tarjeta(page, c).locator('[data-accion="crear"]')).toHaveText("Crear");
  }
  await expect(tarjeta(page, "GON-09·A")).toContainText("Lo arma marta@supermercado.ejemplo");
  await expect(tarjeta(page, "GON-09·A").locator('[data-accion="recordar"]')).toHaveText("Recordarle a marta@supermercado.ejemplo");
  await expect(tarjeta(page, "ISL-01")).toContainText(/Empieza a regir el \d{1,2} [a-z]{3} \d{4}/);
  await expect(tarjeta(page, "NEV-02")).toContainText("Armado igual a la guía");
  // Sin datos por corregir, no hay pastilla. Sin plata en todo el panel.
  await expect(page.locator('[data-pastilla="corregir"]')).toHaveCount(0);
  await expect(page.locator("[data-panel-de-planogramas]")).not.toContainText("$");

  // La tabla: 5 con planograma y 3 sin, cada fila con su etapa.
  const tabla = page.locator("[data-tabla-planogramas]");
  await expect(tabla).toContainText("8 caras: 5 con planograma y 3 sin planograma todavía.");
  await expect(tabla.locator("tbody tr")).toHaveCount(8);
  await expect(tabla.locator("tbody tr").nth(0)).toContainText("Publicarlo con una fecha");
  await expect(tabla.locator("tbody tr").nth(7)).toContainText("Crear su planograma");
  await tabla.locator("[data-buscar-caras]").fill("Galletas");
  await expect(tabla.locator("tbody tr")).toHaveCount(4);
  await tabla.locator("[data-buscar-caras]").fill("");
  await columna(page, "otros").getByRole("button", { name: "Ver en la lista" }).click();
  await expect(tabla.locator("tbody tr")).toHaveCount(2);
  await tabla.getByRole("button", { name: "Quitar el filtro" }).click();
  await expect(tabla.locator("tbody tr")).toHaveCount(8);

  // «Revisar el armado»: la guía contra la foto de quien monta.
  const armado = page.locator("[data-revisar-el-armado]");
  await expect(armado).toHaveAttribute("data-revisar-el-armado", `${sede}-GON-09-B`);
  await expect(armado).toContainText("Foto por revisar");
  await expect(armado.locator("[data-la-guia] svg")).toBeVisible();
  await expect(armado.locator("[data-la-foto] img")).toBeVisible();
  await expect(armado.locator("[data-motivo-de-corregir] option")).toHaveText(["Productos fuera de lugar", "Falta un producto", "La foto no se ve bien"]);
  await capturar(page, "app-1440-14-panel-planogramas");

  // «Armado bien»: se deshace (el aviso y «Hecho hoy»).
  await armado.locator("[data-armado-bien]").click();
  await expect(ultimoAviso(page)).toContainText("Marcaste bien armado el planograma de GON-09·B.");
  await expect(tarjeta(page, "GON-09·B")).toHaveAttribute("data-grupo", "bien");
  await expect(page.locator('[data-insignia="panel-planogramas"]')).toHaveText("4");
  const hecho = page.locator("[data-hecho-hoy]");
  const bien = hecho.locator('[data-hecho="planograma.revision"]').first();
  await expect(bien).toContainText("Marcaste bien armado el planograma de GON-09·B");
  await expect(bien).toContainText("Tú ·");
  await bien.locator("[data-deshacer]").click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");
  await expect(tarjeta(page, "GON-09·B")).toHaveAttribute("data-grupo", "tu");
  await expect(hecho.locator('[data-hecho="planograma.revision_deshecha"]')).toContainText("Deshiciste «Armado bien» de GON-09·B");
  await expect(hecho.locator('[data-hecho="planograma.revision"]').first().locator("[data-deshacer]")).toHaveCount(0);

  // «Hay que corregir»: le llega la guía de nuevo a quien monta; no se deshace (ronda 16, dibujo 16).
  if (CAPTURAS) await expect(page.locator(".pv-aviso")).toHaveCount(0, { timeout: 20_000 }); // un aviso a la vez, como el dibujo
  await armado.locator("[data-motivo-de-corregir]").selectOption("Productos fuera de lugar");
  await armado.locator("[data-hay-que-corregir]").click();
  await expect(ultimoAviso(page)).toContainText("Le pediste a marta@supermercado.ejemplo que corrija el armado.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(tarjeta(page, "GON-09·B")).toContainText("marta@supermercado.ejemplo lo corrige y manda otra foto");
  await expect(tarjeta(page, "GON-09·B")).toHaveAttribute("data-grupo", "otros");
  const corregir = hecho.locator('[data-hecho="planograma.revision"]').first();
  // Sin correo configurado (los recorridos), la guía no salió: la frase no dice que le llegó.
  await expect(corregir).toContainText("Le pediste a quien monta corregir GON-09·B");
  await expect(corregir.locator("[data-no-se-deshace]")).toHaveText("No se deshace");
  await capturar(page, "app-1440-r16-16-hay-que-corregir-no-se-deshace");

  // «Recordarle a …»: avisa, no se deshace; queda «le recordaste hoy» (sin el botón).
  await tarjeta(page, "GON-09·A").locator('[data-accion="recordar"]').click();
  await expect(ultimoAviso(page)).toContainText("Le recordaste a marta@supermercado.ejemplo la guía de GON-09·A.");
  await expect(ultimoAviso(page).getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  await expect(tarjeta(page, "GON-09·A").locator('[data-accion="recordar"]')).toHaveCount(0);
  await expect(hecho.locator('[data-hecho="planograma.recordado"]')).toContainText("Le recordaste a quien monta la guía de GON-09·A");

  // El «⋯»: lo del dibujo; «Historial» abre las versiones.
  await tarjeta(page, "NEV-02").locator('[data-menu="tarjeta"] > button').click();
  await expect(tarjeta(page, "NEV-02").locator('[role="menuitem"]')).toHaveText(["Abrir el planograma", "Ver el armado", "Historial"]);
  await tarjeta(page, "NEV-02").locator('[role="menuitem"]', { hasText: "Historial" }).click();
  const dlg = page.getByRole("dialog", { name: "Historial de NEV-02" });
  await expect(dlg).toContainText("Versión 1, la de hoy");
  await expect(dlg).toContainText("Armado bien.");
  await dlg.getByRole("button", { name: "Cerrar" }).last().click();
  await expect(dlg).toHaveCount(0);
  await tarjeta(page, "NEV-03").locator('[data-menu="tarjeta"] > button').click();
  await expect(tarjeta(page, "NEV-03").locator('[role="menuitem"]')).toHaveText(["Crear el planograma", "Ver dónde queda"]);
  await page.keyboard.press("Escape");

  // «No se pudo armar»: «Resolver» lleva a «Revisar el armado», con «Volver a mandarlo a armar».
  await s.avisar(s.g9a, { estado: "no_se_pudo", motivo: "sin_producto" }, false);
  await page.reload();
  await panelListo(page);
  await expect(tarjeta(page, "GON-09·A")).toContainText("No se pudo armar: no llegó el producto");
  await tarjeta(page, "GON-09·A").locator('[data-accion="resolver"]').click();
  await expect(armado).toHaveAttribute("data-revisar-el-armado", `${sede}-GON-09`);
  await expect(armado).toContainText("No se pudo armar: no llegó el producto");
  await armado.locator("[data-volver-a-mandarlo]").click();
  await expect(ultimoAviso(page)).toContainText("Le volviste a mandar a marta@supermercado.ejemplo la guía de GON-09·A.");
  await expect(tarjeta(page, "GON-09·A")).toHaveAttribute("data-grupo", "otros");
  await expect(hecho.locator('[data-hecho="planograma.rearmado"] [data-no-se-deshace]')).toHaveText("No se deshace");

  // «Crear» lleva a «Nuevo planograma» con esa cara elegida (etapa F9, MAPA §4.4).
  await tarjeta(page, "NEV-03").locator('[data-accion="crear"]').click();
  await expect(page).toHaveURL(/\/planogramas\/nuevo\?/);
  await expect(page.locator("[data-nuevo-planograma]")).toContainText("Elegida: NEV-03");
  await page.locator('[data-pestana="panel-planogramas"]').click();
  await expect(page.locator("[data-panel-de-planogramas]")).toBeVisible();

  // «Panel | Montajes»: la lista de hoy sigue a mano.
  await page.locator('[data-vistas-de-la-pestana] button', { hasText: "Montajes" }).click();
  await expect(page).toHaveURL(/\/montajes$/);
  await expect(page.locator("[data-panel-de-planogramas]")).toHaveCount(0);
  await expect(page.locator('[data-vistas-de-la-pestana] button', { hasText: "Montajes" })).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-pestana="panel-planogramas"]').click();
  await expect(page).toHaveURL(/\/planogramas\/panel$/);
});

test("C: «Datos por corregir» sin el ERP: la cara que ya no está, «Retirar el planograma» y su «Deshacer»", async ({ page, request }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PPC");
  const admin = await entrar(request, "admin");
  await unaCaraQueYaNoEsta(request, admin, sede);

  await abrirElPanel(page, admin, sede);
  const pastilla = page.locator('[data-pastilla="corregir"]');
  await expect(pastilla).toContainText("1 dato por corregir");
  await pastilla.getByRole("button").click();
  await expect(page).toHaveURL(/\/planogramas\/panel\/corregir$/);
  const pagina = page.locator('[data-datos-por-corregir="planogramas"]');
  await expect(pagina.getByRole("heading", { name: "Datos por corregir" })).toBeVisible();
  await expect(pagina).toContainText(`1 caso en ${sede}`);
  const caso = pagina.locator('[data-caso="cara_sin_planograma"]');
  await expect(caso).toContainText("Planograma de una cara que ya no lleva planograma");
  await expect(caso).toContainText("NEV-05: se borró en Diseñar el plano y su planograma sigue publicado.");
  // Sin el ERP conectado, el caso del ERP no sale: una línea lo dice.
  await expect(pagina.locator('[data-caso="producto_del_erp"]')).toHaveCount(0);
  await expect(pagina.locator("[data-sin-erp]")).toContainText("Sin el ERP conectado no se revisa si dejó de traer un producto de un planograma.");
  await expect(pagina.locator("[data-sin-erp]").getByRole("button", { name: "Conectar el ERP" })).toBeVisible();
  await capturar(page, "app-1440-r16-06-datos-por-corregir-sin-el-erp", false);

  await caso.locator("[data-retirar]").click();
  await expect(ultimoAviso(page)).toContainText("Retiraste el planograma de NEV-05: ya no rige.");
  await expect(pagina).toContainText("Nada por corregir");
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(caso).toBeVisible();
  // Otra vez, y se deshace desde «Hecho hoy» del panel.
  await caso.locator("[data-retirar]").click();
  await expect(pagina).toContainText("Nada por corregir");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/planogramas\/panel$/);
  await panelListo(page);
  const retirado = page.locator('[data-hecho-hoy] [data-hecho="planograma.retirado_sin_cara"]').first();
  await expect(retirado).toContainText("Retiraste el planograma de NEV-05: ya no rige");
  await retirado.locator("[data-deshacer]").click();
  await expect(ultimoAviso(page)).toContainText("Listo: se deshizo.");
  await expect(page.locator('[data-pastilla="corregir"]')).toContainText("1 dato por corregir");
});

test("D: quien monta va a Montajes; a 390 el panel no se desborda y el diálogo deja su botón a mano", async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  const sede = CAPTURAS ? "EJEMPLO" : sedeUnica("PPD");
  const s = await sembrar(request, sede);
  loSembradoFueAyer(sede);
  const worker = await entrar(request, "worker");
  await sesionEnElNavegador(page, worker, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.goto("/planogramas/panel");
  // Con el diseño nuevo quien monta trabaja en su app (etapa F9, MAPA §7).
  await expect(page).toHaveURL(/\/monta$/);
  await expect(page.locator("[data-panel-de-planogramas]")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("$");
  const r = await request.get("/api/planogramas/panel", { headers: conSesion(worker), params: { sede } });
  expect(r.status()).toBe(403);

  const chico = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", timezoneId: "America/Bogota", isMobile: true, hasTouch: true });
  page = await chico.newPage();
  await abrirElPanel(page, s.admin, sede);
  // Nada se desborda (la tabla rueda por dentro), como en el Panel de ventas.
  const fuera = await page.evaluate(() => {
    const raiz = document.querySelector("[data-panel-de-planogramas]") as HTMLElement;
    const L: string[] = [];
    if (raiz.scrollWidth > raiz.clientWidth + 1) L.push(`panel ${raiz.scrollWidth} > ${raiz.clientWidth}`);
    for (const el of Array.from(raiz.querySelectorAll<HTMLElement>(".pv-tarjeta"))) {
      if (el.querySelector(".pv-tabla-env")) continue;
      if (el.scrollWidth > el.clientWidth + 1) L.push(`${el.getAttribute("aria-labelledby")}: ${el.scrollWidth} > ${el.clientWidth}`);
    }
    return L;
  });
  expect(fuera, "a 390").toEqual([]);
  await capturar(page, "app-390-panel-planogramas");
  await tarjeta(page, "NEV-02").locator('[data-menu="tarjeta"] > button').click();
  await tarjeta(page, "NEV-02").locator('[role="menuitem"]', { hasText: "Historial" }).click();
  const dlg = page.getByRole("dialog", { name: "Historial de NEV-02" });
  await expect(dlg).toBeVisible();
  const boton = dlg.locator(".pv-dialogo-pie button");
  await expect(boton).toBeInViewport();
  await capturar(page, "app-390-historial-de-la-cara", false);
  await chico.close();
});

test("E: con el ERP conectado, «Producto que el ERP ya no trae»: «Quitarlo del borrador» y «Dejarlo», con «Deshacer»", async ({ browser }) => {
  test.setTimeout(180_000);
  const contexto = await browser.newContext({ baseURL: URL_ERP, viewport: { width: 1440, height: 900 }, locale: "es-CO", timezoneId: "America/Bogota" });
  const page = await contexto.newPage();
  const api = contexto.request;
  const slug = slugUnico("ppe");
  const sede = CAPTURAS ? "EJEMPLO" : "TIENDA";
  const duenia = await fundar(api, slug, CAPTURAS ? "Mercado Ejemplo (ejemplo)" : `Mercado ${slug}`, `ana@${slug}.example`);
  if (CAPTURAS) await unaCaraQueYaNoEsta(api, duenia, sede);
  await plano(api, duenia, sede, sala(sede));
  const h = { headers: cabecera(duenia) };
  // La llave del ERP y el producto que manda; después lo da de baja.
  const l = await api.post("/api/integracion/app/llaves", { ...h, data: { nombre: "ERP (ejemplo)" } });
  expect(l.status(), await l.text()).toBe(200);
  const llave = (await l.json()).llave as string;
  const erp = { Authorization: `Bearer ${llave}` };
  const p = await api.put("/api/integracion/v1/productos", { headers: erp, data: { productos: [{ id_externo: "T-500", nombre: "Té frío 500 ml (ejemplo)" }] } });
  expect(p.status(), await p.text()).toBe(200);
  const d = await api.post("/api/planogramas/destinos", { ...h, data: { sede, nombre: "Té frío 500 ml (ejemplo)", tipo: "producto", color: "d2", codigo_externo: "T-500" } });
  expect(d.status(), await d.text()).toBe(201);
  const did = (await d.json()).id;
  const base = { sede, fixture_id: `f-${sede}-GON-09`, cara: "A" };
  const v = [[0, 0], [0.5, 0], [0.5, 1], [0, 1]];
  let r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 0, piezas: [{ destino_id: did, pb: 100, vertices: v }] } });
  const pb = (await r.json()).revision.dibujado[String(did)];
  r = await api.put("/api/planogramas/borrador", { ...h, data: { ...base, version: 1, piezas: [{ destino_id: did, pb, vertices: v }] } });
  const { hoy } = await (await api.get("/api/planogramas/supervision", { ...h, params: { sede } })).json();
  r = await api.post("/api/planogramas/publicar", { ...h, data: { ...base, version: 2, rige_desde: hoy } });
  expect(r.status(), await r.text()).toBe(200);
  const baja = await api.delete("/api/integracion/v1/productos/T-500", { headers: erp });
  expect(baja.status(), await baja.text()).toBe(200);

  await sesionDeCuenta(page, duenia, sede);
  await conDisenoNuevo(page);
  await page.goto("/planogramas/panel/corregir");
  const pagina = page.locator('[data-datos-por-corregir="planogramas"]');
  const caso = pagina.locator('[data-caso="producto_del_erp"]');
  await expect(caso).toContainText("Producto que el ERP ya no trae");
  await expect(caso).toContainText("«Té frío 500 ml (ejemplo)», en GON-09·A: el ERP dejó de mandarlo hoy.");
  await expect(pagina.locator("[data-sin-erp]")).toHaveCount(0);
  await capturar(page, "app-1440-r16-05-datos-por-corregir-con-el-erp", false);
  await caso.locator("[data-quitarlo]").click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Quitaste «Té frío 500 ml (ejemplo)» del borrador de GON-09·A.");
  await page.locator(".pv-aviso").last().getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator(".pv-aviso").last()).toContainText("Listo: se deshizo.");
  await caso.locator("[data-dejarlo]").click();
  await expect(caso).toHaveCount(0);
  await page.locator(".pv-aviso").filter({ hasText: "Dejaste" }).getByRole("button", { name: "Deshacer" }).click();
  await expect(caso).toBeVisible();
  await contexto.close();
});
