/**
 * «Terminar contrato» (etapa 4, PR A; ronda 15 del dibujo): con «Probar el
 * diseño nuevo», la ficha del espacio dice «Terminar contrato» y su diálogo dice
 * a quién se le avisa por correo, el motivo (sólo bitácora) y «No se deshace».
 * Apagado, la confirmación de siempre (`contratos.e2e.ts` › cancelar).
 */
import { expect, test, type Page } from "@playwright/test";
import { comercial, conSesion, entrar, gondola, plano, sedeUnica, sesionEnElNavegador, venderEntera } from "./sembrar";

const FOTOS = process.env.E2E_FOTOS;

async function conDisenoNuevo(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("recabra-diseno-nuevo", "1");
    localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()));
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

test("diseño nuevo: «Terminar contrato» dice a quién se avisa, no se deshace y libera el espacio", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("TER");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Bebidas del Norte (ejemplo)", valor: 900_000 });
  await sesionEnElNavegador(page, admin, sede);
  await conDisenoNuevo(page);

  await page.goto("/indicadores");
  await page.getByRole("button", { name: "Ver ficha" }).first().click();
  await expect(page.getByRole("button", { name: "Cancelar el contrato" })).toHaveCount(0);
  await page.locator("[data-terminar-contrato-boton]").click();

  const dlg = page.getByRole("dialog", { name: /¿Terminar el contrato de/ });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText("A quién le avisamos por correo")).toBeVisible();
  // El proveedor: su correo y «Tu contrato terminó», sin el motivo ni precios.
  const prov = dlg.locator("[data-aviso-proveedor]");
  await expect(prov).toContainText("compras@ejemplo.co");
  await expect(prov).toContainText("Sin el motivo");
  await prov.getByText("Ver el correo").click();
  await expect(prov).toContainText("Tu contrato terminó");
  await expect(prov).not.toContainText("900.000");
  // Quien monta todavía no tenía el armado (falta la planometría): no le llega nada.
  await expect(dlg.locator("[data-aviso-quien-monta]")).toContainText("no le llega nada");
  await expect(dlg.locator("[data-no-se-deshace]")).toHaveText(/No se deshace/);
  await expect(dlg.getByRole("button", { name: /Deshacer/ })).toHaveCount(0);
  await dlg.locator("[data-motivo-de-fin]").selectOption("La tienda necesita el espacio");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/a-terminar-dialogo.png` });

  await dlg.locator("[data-si-terminar]").click();
  await expect.poll(async () => (await comercial(request, admin))[`${sede}-GON-01`]?.status ?? "libre").not.toBe("occupied");
  // El motivo quedó en la bitácora, no en un correo.
  const bit = await request.get("/api/bitacora/", { headers: conSesion(admin) });
  expect(bit.ok(), await bit.text()).toBe(true);
  expect(await bit.text()).toContain("motivo: La tienda necesita el espacio");
});

test("diseño nuevo: la ficha de un contrato por % de las ventas dice lo que suma en «Valor contratado» (sin corte, $ 0)", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("VCO");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const r = await request.post("/api/contratos/vender", {
    headers: conSesion(admin),
    data: {
      sede, proveedor: "Bebidas del Norte (ejemplo)", correo: "compras@ejemplo.co", marca: "Agua (ejemplo)", tipo: "contrato",
      desde: new Date(Date.now() - 5 * 86400_000).toISOString().slice(0, 10), hasta: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10),
      cobro: { modo: "ventas", porcentaje: 6, corte: "mensual" },
      lineas: [{ espacio: `${sede}-GON-01`, valor: 0 }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
  await sesionEnElNavegador(page, admin, sede);
  await conDisenoNuevo(page);

  await page.goto("/indicadores");
  await page.getByRole("button", { name: "Ver ficha" }).first().click();
  await expect(page.locator("[data-valor-contratado-cobro]")).toContainText("$ 0 · todavía sin corte");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/a-ficha-todavia-sin-corte.png` });
});
