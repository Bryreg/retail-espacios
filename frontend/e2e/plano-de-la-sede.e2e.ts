/**
 * Quinta tanda de la organización por rol (2026-11-24): lo que quedó pendiente
 * en el Plano de la sede después de «Reservado» en azul.
 *
 *  · Una cara con una PARTE vendida (la puerta 2 de una nevera) se pinta
 *    «Vendido en parte», en ámbar, en el 2D —como en el Inicio—, y el punto
 *    rojo de la puerta vendida se queda.
 *  · Los filtros de estado del 2D llevan la muestra de color de la clave del
 *    Inicio; los que no son un color del plano, no.
 *  · El panel del 3D de un espacio reservado dice «Reservado» en azul (la
 *    pastilla y el borde), no «Ocupado» en rojo.
 */
import { expect, test, type APIRequestContext } from "@playwright/test";
import {
  conSesion, entrar, gondola, gondolaPorParticipacion, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera,
  venderParticipacion, type Mueble, type Sesion,
} from "./sembrar";

const AZUL = "rgb(21, 112, 239)";        // --reservado (tema claro)
const AMBAR = "rgb(206, 138, 10)";       // --entra (tema claro)
const ROJO = "rgb(216, 52, 46)";         // --ocupado (tema claro)
const VERDE = "rgb(0, 128, 90)";         // --libre (tema claro)
const AZUL_3D = "#7FAEFF";               // el borde del panel del 3D (`STATUS_COLORS.reserved`)

/** Una nevera de tres puertas que se vende por puertas. */
const nevera = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "nevera_puertas", label: `Nevera ${code}`,
  cx, cz: 3, rotY: 0, w: 2.07, d: 0.7, h: 2.1, color: "#1e293b", partes: { puertas: 3, division: "puertas" },
});

async function reservar(api: APIRequestContext, s: Sesion, sede: string, espacio: string) {
  const r = await api.post("/api/contratos/vender", {
    headers: conSesion(s),
    data: {
      sede, proveedor: "Proveedor de la sede, reserva", correo: "compras@ejemplo.co", marca: "Marca de la sede", tipo: "reserva", caduca: isoDentroDe(3),
      desde: isoDentroDe(0), hasta: isoDentroDe(60),
      lineas: [{ espacio, valor: 900_000, modo_precio: "total", valor_tecleado: 900_000 }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
}

const sinPendientesDelDia = (page: import("@playwright/test").Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

test("el Plano de la sede: la puerta vendida pinta la cara en ámbar, los filtros llevan su color y el panel del 3D dice «Reservado» en azul", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("PLS");
  await plano(request, admin, sede, [
    gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7), gondolaPorParticipacion(sede, "GON-03", 11), nevera(sede, "NEV-01", 15),
  ]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Proveedor de la sede, uno", valor: 900_000 });
  await reservar(request, admin, sede, `${sede}-GON-02`);
  await venderParticipacion(request, admin, sede, `${sede}-GON-03`, { proveedor: "Proveedor de la sede, dos", puntosBasicos: 2_500, valor: 300_000 });
  await venderEntera(request, admin, sede, `${sede}-NEV-01-PU2`, { proveedor: "Proveedor de la sede, tres", valor: 400_000 });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);

  // ── 2D: la nevera con la puerta 2 vendida, en ámbar, con su punto rojo ─────
  await page.goto("/plano");
  const mueble = (codigo: string) => page.locator(`svg rect[data-codigo='${codigo}']`);
  await expect(mueble("NEV-01")).toBeVisible();
  await expect(mueble("NEV-01")).toHaveAttribute("data-estado-a", "partial");
  await expect.poll(() => mueble("NEV-01").evaluate((r) => getComputedStyle(r).stroke)).toBe(AMBAR);
  const punto = page.locator(`[data-partes-en-planta='f-${sede}-NEV-01'] circle`);
  await expect(punto).toHaveCount(1);
  await expect.poll(() => punto.evaluate((c) => getComputedStyle(c).fill)).toBe(ROJO);
  // El Inicio la cuenta igual: el filtro «Vendido en parte» la trae con la de participación.
  const filtros = page.locator("[data-filtros-2d]");
  await expect(filtros.locator("[data-filtro='partial']")).toContainText("Vendido en parte 2");

  // ── Los filtros: la muestra del color de cada estado, y la palabra ─────────
  const muestra = (valor: string) => filtros.locator(`[data-filtro='${valor}'] .p2-muestra`);
  for (const [valor, color] of [["free", VERDE], ["occupied", ROJO], ["partial", AMBAR], ["reserved", AZUL]] as const) {
    await expect(muestra(valor)).toBeVisible();
    await expect.poll(() => muestra(valor).evaluate((e) => getComputedStyle(e).backgroundColor), { message: valor }).toBe(color);
  }
  for (const valor of ["all", "expiring", "expired"]) await expect(muestra(valor)).toHaveCount(0);
  await expect(filtros.locator("[data-filtro='reserved']")).toContainText("Reservados 1");

  // ── 3D: el panel del espacio reservado dice «Reservado», en azul ───────────
  const caja = await mueble("GON-02").boundingBox();
  expect(caja).not.toBeNull();
  // La mitad de abajo es la cara A: sin girar, la franja del frente va al sur.
  await mueble("GON-02").click({ position: { x: caja!.width / 2, y: caja!.height - 4 } });
  await expect(page.locator("[data-estado-del-mueble]")).toHaveText("Reservado");
  const abrir3d = page.locator("[data-abrir-en-3d]").first();
  await expect(abrir3d).toBeVisible();
  await abrir3d.click();
  const pastilla = page.locator("[data-estado-del-panel]");
  await expect(pastilla).toBeVisible();
  await expect(pastilla).toHaveText("Reservado");
  await expect.poll(() => pastilla.evaluate((e) => getComputedStyle(e).color)).toBe(AZUL);
  await expect(page.locator("[data-borde-del-panel]")).toHaveAttribute("data-borde-del-panel", AZUL_3D);
  await expect(page.locator("[data-contratado]")).toBeVisible();
});
