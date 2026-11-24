/**
 * Cuarta tanda de la organización por rol (2026-11-24): «Reservado» en azul
 * también en el Plano de la sede.
 *
 * Un espacio con una reserva viva hecha en Contratos se ve «Reservado», en el
 * azul de `--reservado`, en el plano 2D (el mueble y su ficha), en la clave
 * del 3D y en el Inicio: la misma regla (`estadoEnElPlano`, `reservaViva`)
 * dice lo mismo del mismo espacio. Lo vendido en parte sigue en ámbar, con su
 * propia entrada en la clave.
 */
import { expect, test, type APIRequestContext } from "@playwright/test";
import {
  conSesion, entrar, gondola, gondolaPorParticipacion, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera,
  venderParticipacion, type Sesion,
} from "./sembrar";

const AZUL = "rgb(21, 112, 239)";        // --reservado (tema claro)
const AZUL_TXT = "rgb(19, 102, 214)";    // --reservado-txt (tema claro): la palabra de la pastilla
const AZUL_3D = "rgb(127, 174, 255)";    // --reservado del tema oscuro, el del 3D
const AMBAR = "rgb(206, 138, 10)";       // --entra (tema claro)
const AMBAR_3D = "rgb(245, 165, 36)";    // --entra del tema oscuro

async function reservar(api: APIRequestContext, s: Sesion, sede: string, espacio: string) {
  const r = await api.post("/api/contratos/vender", {
    headers: conSesion(s),
    data: {
      sede, proveedor: "Proveedor de prueba", correo: "compras@ejemplo.co", marca: "Marca de prueba", tipo: "reserva", caduca: isoDentroDe(3),
      desde: isoDentroDe(0), hasta: isoDentroDe(60),
      lineas: [{ espacio, valor: 900_000, modo_precio: "total", valor_tecleado: 900_000 }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
}

const sinPendientesDelDia = (page: import("@playwright/test").Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

test("una reserva hecha en Contratos se ve «Reservado» (azul) en el Plano de la sede y en el Inicio; lo vendido en parte, en ámbar", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PRA");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7), gondolaPorParticipacion(sede, "GON-03", 11)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Proveedor uno", valor: 900_000 });
  await reservar(request, admin, sede, `${sede}-GON-02`);
  await venderParticipacion(request, admin, sede, `${sede}-GON-03`, { proveedor: "Proveedor dos", puntosBasicos: 2_500, valor: 300_000 });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);

  // ── 2D: el mueble reservado en azul, el vendido en parte en ámbar ──────────
  await page.goto("/plano");
  const mueble = (codigo: string) => page.locator(`svg rect[data-codigo='${codigo}']`);
  await expect(mueble("GON-02")).toBeVisible();
  await expect(mueble("GON-02")).toHaveAttribute("data-estado-a", "reserved");
  await expect.poll(() => mueble("GON-02").evaluate((r) => getComputedStyle(r).stroke)).toBe(AZUL);
  await expect(mueble("GON-03")).toHaveAttribute("data-estado-a", "partial");
  await expect.poll(() => mueble("GON-03").evaluate((r) => getComputedStyle(r).stroke)).toBe(AMBAR);
  await expect(mueble("GON-01")).toHaveAttribute("data-estado-a", "occupied");
  // La clave del 2D (los filtros) lo dice con palabras.
  const filtros = page.locator("[data-filtros-2d]");
  await expect(filtros.locator("[data-filtro='reserved']")).toContainText("Reservados 1");
  await expect(filtros.locator("[data-filtro='partial']")).toContainText("Vendido en parte 1");
  // La ficha del mueble reservado dice «Reservado», en el mismo azul.
  // (La mitad de abajo es la cara A: sin girar, la franja del frente va al sur.)
  const caja = await mueble("GON-02").boundingBox();
  expect(caja).not.toBeNull();
  await mueble("GON-02").click({ position: { x: caja!.width / 2, y: caja!.height - 4 } });
  const estado = page.locator("[data-estado-del-mueble]");
  await expect(estado).toHaveText("Reservado");
  await expect.poll(() => estado.evaluate((e) => getComputedStyle(e).color)).toBe(AZUL_TXT);

  // ── 3D: la clave dice «Reservado» y «Vendido en parte», cada uno con su color ─
  await page.goto("/plano/3d");
  const clave3d = page.locator("[data-leyenda-3d]");
  await expect(clave3d).toBeVisible();
  const muestra3d = (estadoClave: string) => clave3d.locator(`li[data-estado='${estadoClave}'] span`).first();
  await expect(clave3d.locator("li[data-estado='reserved']")).toHaveText("Reservado");
  await expect(clave3d.locator("li[data-estado='partial']")).toHaveText("Vendido en parte");
  await expect(clave3d).not.toContainText("Reservado o vendido en parte");
  await expect.poll(() => muestra3d("reserved").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(AZUL_3D);
  await expect.poll(() => muestra3d("partial").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(AMBAR_3D);

  // ── El Inicio dice lo mismo del mismo espacio ──────────────────────────────
  await page.goto("/");
  const tapa = page.locator(`[data-plano-del-inicio] .lienzo g.pz[data-codigo='GON-02'] polygon[data-cara='A']`).first();
  await expect(tapa).toBeAttached();
  await expect.poll(() => tapa.getAttribute("fill").then((f) => (f ?? "").toUpperCase())).toBe("#1570EF");
  await tapa.dispatchEvent("click");
  const ficha = page.locator("[data-plano-del-inicio] [data-ficha-al-lado]");
  await expect(ficha.locator("[data-ficha-titulo]")).toHaveText("GON-02·A");
  await expect(ficha).toContainText("Reservado");
});
