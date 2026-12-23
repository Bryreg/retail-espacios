/**
 * El Vender nuevo (etapa 3 del rediseño: el dibujo de la ronda 14), detrás de
 * «Probar el diseño nuevo». Recorre la venta de punta a punta contra el
 * servidor de verdad y mira la base:
 *  · un mueble; tres muebles a un proveedor; dos proveedores (dos pedidos);
 *  · fechas propias en una fila; apartar (7 días, editable); % de las ventas;
 *  · una puerta de una nevera; un porcentaje de una cara;
 *  · editar y renovar desde la ficha;
 *  · lo que choca (nada se firma) y lo que falla a la mitad (lo firmado se
 *    queda y se dice);
 *  · presentar esconde lo interno; la venta entera con el teclado; axe;
 *  · «Tu venta» nunca más alta que la columna del plano, y nada se desborda.
 * Apagado, Contratos es el de hoy (la ficha de siempre).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  comercial, entrar, gondola, gondolaPorParticipacion, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera,
  conSesion, type Sesion,
} from "./sembrar";

const nevera = (sede: string, cx: number) => ({
  id: `f-${sede}-NEV-01`, code: "NEV-01", sede, type: "nevera_puertas", label: "Nevera NEV-01",
  cx, cz: 3, rotY: 0, w: 2.07, d: 0.7, h: 2.1, color: "#1e293b", partes: { puertas: 3, division: "puertas" },
});
const punta = (sede: string, code: string, cx: number) => ({
  id: `f-${sede}-${code}`, code, sede, type: "punta", label: `Punta ${code}`, cx, cz: 6, rotY: 0, w: 0.9, d: 0.4, h: 1.8, color: "#818cf8",
});

async function preparar(page: Page, request: APIRequestContext, prefijo: string, muebles?: (sede: string) => unknown[]) {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica(prefijo);
  await plano(request, admin, sede, (muebles?.(sede) ?? [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7), punta(sede, "PUN-01", 11)]) as never);
  await sesionEnElNavegador(page, admin, sede);
  await page.addInitScript(() => {
    localStorage.setItem("recabra-diseno-nuevo", "1");
    localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()));
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  return { admin, sede };
}

/** Elegir códigos en el paso 1: el tipo y sus casillas. */
async function elegir(page: Page, tipo: RegExp, codigos: string[]) {
  await page.locator(".vn-plano-herr").getByRole("button", { name: tipo }).click();
  for (const c of codigos) await page.locator(".vn-codigo", { hasText: c }).click();
}
const continuar = (page: Page) => page.locator("[data-vn-siguiente]").click();
const proveedor = (page: Page) => page.locator(".vn-comun").getByLabel("Proveedor", { exact: true });
/** Sin tarifas cargadas, el precio al mes se escribe (el campo viene abierto). */
const precio = (page: Page, n: string) => page.getByLabel("Precio al mes", { exact: true }).fill(n);

async function axe(page: Page, donde: string) {
  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), `${donde}: axe`).toEqual([]);
}

async function contratos(request: APIRequestContext, admin: Sesion, sede: string) {
  const c = await comercial(request, admin);
  return Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith(`${sede}-`)));
}

test("un mueble: los cuatro pasos y «Venta lista», y la base lo tiene", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN1");
  await page.goto("/contratos");
  await expect(page.locator("[data-vender-nuevo]")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Vender un espacio" })).toBeVisible();
  await elegir(page, /^Góndola/, ["GON-01·A"]);
  await expect(page.locator(".vn-tu-venta")).toContainText("GON-01·A");
  await axe(page, "paso 1");
  await continuar(page);
  await expect(page.getByRole("heading", { level: 1, name: "Para quién y a qué precio" })).toBeVisible();
  await proveedor(page).fill("Bebidas del Norte (ejemplo)");
  await precio(page, "900000");
  await axe(page, "paso 2");
  await continuar(page);
  await expect(page.getByRole("heading", { level: 1, name: "Mostrárselo al proveedor" })).toBeVisible();
  await axe(page, "paso 3");
  await continuar(page);
  await expect(page.getByRole("heading", { level: 1, name: "Cerrar la venta" })).toBeVisible();
  await expect(page.locator(".vn-frase")).toContainText("Le vendes GON-01·A a Bebidas del Norte (ejemplo)");
  await axe(page, "paso 4");
  await page.locator("[data-firmar]").click();
  await expect(page.getByRole("heading", { level: 1, name: "Venta lista" })).toBeVisible();
  await expect(page.locator("[data-guardado]")).toContainText("Listo: vendiste GON-01·A");
  await expect(page.locator("[data-que-sigue]")).toBeVisible();
  await axe(page, "venta lista");
  await expect.poll(async () => (await contratos(request, admin, sede))[`${sede}-GON-01`]?.supplierName).toBe("Bebidas del Norte (ejemplo)");
});

test("tres muebles a dos proveedores, uno con fechas propias: un pedido por cada uno, y nada más", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN2");
  const pedidos: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST" && /\/api\/contratos\/vender$/.test(r.url())) pedidos.push(r.postData() ?? ""); });
  await page.goto("/contratos");
  await elegir(page, /^Góndola/, ["GON-01·A", "GON-02·A"]);
  await elegir(page, /^Punta/, ["PUN-01"]);
  await expect(page.locator("[data-vn-siguiente]")).toHaveText("Continuar (3)");
  await continuar(page);
  await proveedor(page).fill("Bebidas del Norte (ejemplo)");
  await precio(page, "1500000");
  // El lápiz de PUN-01: otro proveedor, otra marca y otro «hasta».
  await page.getByRole("button", { name: "Cambiar PUN-01" }).click();
  const ed = page.locator(".vn-fm-editor");
  await ed.getByLabel("Proveedor", { exact: true }).fill("Galletas La Abuela (ejemplo)");
  await ed.getByLabel("Marca (opcional)").fill("Avena Real (ejemplo)");
  const hasta = isoDentroDe(45);
  await ed.getByRole("textbox", { name: "Hasta" }).fill(hasta);
  await ed.getByRole("button", { name: "Listo" }).click();
  await expect(page.locator(".vn-fm-lista")).toContainText("Galletas La Abuela (ejemplo)");
  await continuar(page);
  await page.getByRole("button", { name: "Siguiente: cerrar la venta" }).click();
  await expect(page.locator(".vn-frase")).toContainText("Vendes 3 muebles a 2 proveedores.");
  await expect(page.locator(".vn-firma")).toContainText("Bebidas del Norte (ejemplo) firma 2 muebles");
  await expect(page.locator(".vn-firma")).toContainText("Galletas La Abuela (ejemplo) firma 1 mueble");
  await page.locator("[data-firmar]").click();
  await expect(page.locator("[data-guardado]")).toContainText("Listo: vendiste");
  // Dos pedidos de hoy, sin un camino nuevo al servidor.
  expect(pedidos.length).toBe(2);
  const c = await contratos(request, admin, sede);
  expect(c[`${sede}-GON-01`]?.supplierName).toBe("Bebidas del Norte (ejemplo)");
  expect(c[`${sede}-GON-02`]?.supplierName).toBe("Bebidas del Norte (ejemplo)");
  expect(c[`${sede}-PUN-01`]?.supplierName).toBe("Galletas La Abuela (ejemplo)");
  expect(c[`${sede}-PUN-01`]?.endDate).toBe(hasta);
});

test("apartar sin firmar: 7 días a la vista, se puede cambiar, y queda una reserva", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN3");
  await page.goto("/contratos");
  await elegir(page, /^Góndola/, ["GON-02·B"]);
  await continuar(page);
  await proveedor(page).fill("Café de Origen (ejemplo)");
  await precio(page, "450000");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();
  const caduca = page.getByRole("textbox", { name: "Apartado hasta" });
  // En español («29 dic 2026»), no en el formato del navegador.
  const enTexto = (iso: string) => { const [a, m, d] = iso.split("-").map(Number); return `${d} ${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][m - 1]} ${a}`; };
  await expect(caduca).toHaveValue(enTexto(isoDentroDe(7)));
  await caduca.fill(enTexto(isoDentroDe(5)));
  await caduca.press("Tab");
  await expect(caduca).toHaveValue(enTexto(isoDentroDe(5)));
  await page.locator("[data-apartar]").click();
  await expect(page.locator("[data-guardado]")).toContainText("Listo: apartaste GON-02·B");
  await expect(page.locator("[data-reserva-sin-avisos]")).toBeVisible();
  const r = await request.get(`/api/reservas?sede=${encodeURIComponent(sede)}`, { headers: conSesion(admin) });
  expect(r.status()).toBe(200);
  expect(JSON.stringify(await r.json())).toContain(isoDentroDe(5));
});

test("% de las ventas con su corte, debajo del %", async ({ page, request }) => {
  const { sede } = await preparar(page, request, "VN4");
  const cuerpos: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST" && /\/api\/contratos\/vender$/.test(r.url())) cuerpos.push(r.postData() ?? ""); });
  await page.goto("/contratos");
  await elegir(page, /^Punta/, ["PUN-01"]);
  await continuar(page);
  await proveedor(page).fill("Lácteos Andinos (ejemplo)");
  await page.getByRole("radio", { name: "% de ventas" }).click();
  await page.getByLabel("% de sus ventas").fill("8");
  await page.getByRole("button", { name: "Al final" }).click();
  await expect(page.locator(".vn-corte")).toContainText("Se calcula al final");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();
  await expect(page.locator(".vn-frase")).toContainText("el 8 % de sus ventas");
  await page.locator("[data-firmar]").click();
  await expect(page.locator("[data-guardado]")).toBeVisible();
  const cuerpo = JSON.parse(cuerpos[0]);
  expect(cuerpo.sede).toBe(sede);
  expect(cuerpo.cobro).toEqual({ modo: "ventas", porcentaje: 8, corte: "al_final" });
});

test("una puerta de la nevera y un porcentaje de una cara: con la pieza de hoy", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN5", (s) => [nevera(s, 3), gondolaPorParticipacion(s, "GON-01", 8)]);
  await venderEntera(request, admin, sede, `${sede}-NEV-01-PU1`, { proveedor: "Lácteos Andinos (ejemplo)", valor: 600_000 });
  await page.goto("/contratos");
  // La nevera, vendida en parte: «Vender lo libre» la trae por puertas.
  await page.getByText(/Vendidos o apartados en tus fechas/).click();
  await page.locator(".vn-plegado-cuerpo .vn-fila", { hasText: "NEV-01" }).getByRole("button", { name: "Vender lo libre" }).click();
  await expect(page.locator(".vn-tu-venta")).toContainText("NEV-01");
  await continuar(page);
  await proveedor(page).fill("Bebidas del Norte (ejemplo)");
  await page.getByRole("button", { name: /Vender PU2|PU2/ }).first().click();
  await precio(page, "400000");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();
  await page.locator("[data-firmar]").click();
  await expect(page.locator("[data-guardado]")).toBeVisible();
  await expect.poll(async () => (await contratos(request, admin, sede))[`${sede}-NEV-01-PU2`]?.supplierName).toBe("Bebidas del Norte (ejemplo)");

  // El porcentaje: la línea de % de hoy, en «Cómo se vende y su precio».
  await page.getByRole("button", { name: "Vender otro espacio" }).click();
  await elegir(page, /^Góndola/, ["GON-01·A"]);
  await continuar(page);
  await proveedor(page).fill("Galletas La Abuela (ejemplo)");
  await page.locator(".vn-fila-de-hoy").getByRole("button", { name: /^25\s?%$/ }).click();
  await precio(page, "300000");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();
  await page.locator("[data-firmar]").click();
  await expect(page.locator("[data-guardado]")).toContainText("25");
});

test("lo que choca no se firma; lo que falla a la mitad dice qué quedó firmado y sigue en «Tu venta»", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN6");
  await page.goto("/contratos");
  await elegir(page, /^Góndola/, ["GON-01·A", "GON-02·A"]);
  await continuar(page);
  await proveedor(page).fill("Bebidas del Norte (ejemplo)");
  await page.getByRole("button", { name: "Cambiar GON-02·A" }).click();
  await page.locator(".vn-fm-editor").getByLabel("Proveedor", { exact: true }).fill("Aseo Total (ejemplo)");
  await page.locator(".vn-fm-editor").getByRole("button", { name: "Listo" }).click();
  await precio(page, "900000");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();

  // Otra persona vende GON-02·A mientras tanto: la revisión lo encuentra y
  // no se firma nada.
  await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Otro (ejemplo)", valor: 500_000, desde: isoDentroDe(0) });
  await page.locator("[data-firmar]").click();
  await expect(page.locator(".vn-alerta-error").first()).toBeVisible();
  expect((await contratos(request, admin, sede))[`${sede}-GON-01`]?.status ?? "libre").not.toBe("occupied");

  // Sin el choque, el segundo pedido falla a la mitad (el servidor dice 409).
  await page.getByRole("button", { name: "Atrás" }).click();
  await page.getByRole("button", { name: "Atrás" }).click();
  await page.getByRole("button", { name: "Cambiar GON-02·A" }).click();
  await page.locator(".vn-fm-editor").getByRole("button", { name: "Igual que los demás" }).click();
  await page.getByRole("button", { name: /^Qué y cuándo/ }).click();
  await page.locator(".vn-tu-venta").getByRole("button", { name: "Quitar GON-02·A de tu venta" }).click();
  await elegir(page, /^Punta/, ["PUN-01"]);
  await continuar(page);
  await page.getByRole("button", { name: "Cambiar PUN-01" }).click();
  await page.locator(".vn-fm-editor").getByLabel("Proveedor", { exact: true }).fill("Aseo Total (ejemplo)");
  await page.locator(".vn-fm-editor").getByRole("button", { name: "Listo" }).click();
  await precio(page, "900000");
  await page.getByRole("button", { name: "Cerrar sin mostrar" }).click();
  let guardados = 0;
  await page.route("**/api/contratos/vender", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    guardados++;
    if (guardados === 2) {
      return route.fulfill({ status: 409, contentType: "application/json",
        body: JSON.stringify({ detail: { code: "contrato_invalido", message: "PUN-01 ya está vendido en esas fechas.", filas: [{ indice: 0, code: "ocupado", mensaje: "PUN-01 ya está vendido en esas fechas." }] } }) });
    }
    return route.continue();
  });
  await page.locator("[data-firmar]").click();
  await expect(page.locator("[data-venta-partida]")).toContainText("Quedaron firmados: GON-01·A.");
  await expect(page.locator("[data-venta-partida]")).toContainText("No se firmaron: PUN-01");
  await expect(page.locator(".vn-mini")).toContainText("PUN-01");
  await expect.poll(async () => (await contratos(request, admin, sede))[`${sede}-GON-01`]?.supplierName).toBe("Bebidas del Norte (ejemplo)");
  expect((await contratos(request, admin, sede))[`${sede}-PUN-01`]?.status ?? "libre").not.toBe("occupied");
});

test("presentar al proveedor esconde lo interno; Esc vuelve", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN7");
  await venderEntera(request, admin, sede, `${sede}-GON-02`, { proveedor: "Competencia Secreta (ejemplo)", valor: 900_000 });
  await page.goto("/contratos");
  await expect(page.locator(".dn-pestanas-fila")).toBeVisible();
  await page.getByRole("button", { name: "Presentar al proveedor" }).click();
  await expect(page.locator(".vn-presentando-nota")).toContainText("Estás presentando");
  for (const s of [".dn-pestanas-fila", ".dn-centro", ".dn-der", ".chat-ayuda"]) await expect(page.locator(s)).toBeHidden();
  await expect(page.getByText(/Vendidos o apartados/)).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Competencia Secreta");
  await expect(page.getByRole("switch", { name: "Solo lo libre" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".vn-presentando-nota")).toHaveCount(0);
  await expect(page.locator(".dn-pestanas-fila")).toBeVisible();
});

test("la venta entera con el teclado, con el foco a la vista", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN8");
  await page.goto("/contratos");
  const chip = page.locator(".vn-plano-herr").getByRole("button", { name: /^Punta/ });
  await chip.focus();
  await page.keyboard.press("Enter");
  await page.locator(".vn-codigo", { hasText: "PUN-01" }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".vn-tu-venta")).toContainText("PUN-01");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Para quién y a qué precio" })).toBeFocused();
  await proveedor(page).focus();
  await page.keyboard.type("Bebidas del Norte (ejemplo)");
  await page.getByLabel("Precio al mes", { exact: true }).focus();
  await page.keyboard.type("600000");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Cerrar la venta" })).toBeVisible();
  // Firmar no tiene atajo: se llega con Tab.
  let llegó = false;
  for (let i = 0; i < 60 && !llegó; i++) {
    await page.keyboard.press("Tab");
    llegó = await page.evaluate(() => document.activeElement?.hasAttribute("data-firmar") ?? false);
  }
  expect(llegó).toBe(true);
  const foco = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(foco).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-guardado]")).toBeVisible();
  await expect.poll(async () => (await contratos(request, admin, sede))[`${sede}-PUN-01`]?.status).toBe("occupied");
});

test("editar y renovar desde la ficha entran al paso 2 del Vender nuevo", async ({ page, request }) => {
  const { admin, sede } = await preparar(page, request, "VN9");
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle (ejemplo)", valor: 1_200_000, desde: isoDentroDe(-20), hasta: isoDentroDe(10) });
  await page.goto("/indicadores");
  await page.getByRole("button", { name: "Ver ficha" }).first().click();
  await page.getByRole("button", { name: "Editar contrato" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: /Editar el contrato con Lácteos del Valle/ })).toBeVisible();
  await page.locator(".vn-comun").getByLabel("Marca (opcional)").fill("Yogur (ejemplo)");
  await page.locator("[data-vn-siguiente]").click();
  await expect(page.locator("[data-que-cambia]")).toContainText("Marca");
  await page.locator("[data-guardar-edicion]").click();
  await page.locator("[data-confirmar-edicion]").getByRole("button", { name: "Guardar y reenviar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Venta lista" })).toBeVisible();

  // Renovar: el mismo mueble y el mismo proveedor, en el paso 2.
  await page.goto("/indicadores");
  await page.getByRole("button", { name: "Ver ficha" }).first().click();
  const renovar = page.getByRole("button", { name: /^Renovar con / }).first();
  await renovar.click();
  await expect(page.getByRole("heading", { level: 1, name: "Para quién y a qué precio" })).toBeVisible();
  await expect(proveedor(page)).toHaveValue("Lácteos del Valle (ejemplo)");
});

test("«Tu venta» no es más alta que la columna del plano, y nada se desborda", async ({ page, request }) => {
  await preparar(page, request, "VNA");
  for (const [w, h] of [[1440, 900], [1280, 800]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/contratos");
    await elegir(page, /^Góndola/, ["GON-01·A", "GON-01·B", "GON-02·A"]);
    const tu = await page.locator(".vn-tu-venta").boundingBox();
    const plano = await page.locator(".vn-plano").boundingBox();
    const abajo = await page.locator(".vn-abajo").boundingBox();
    expect(tu!.y + tu!.height, `${w}: «Tu venta» más larga que la columna del plano`).toBeLessThanOrEqual(abajo!.y + abajo!.height + 1);
    expect(tu!.height).toBeLessThanOrEqual(plano!.height + abajo!.height + 24);
  }
  for (const [w, h] of [[1024, 768], [1920, 1080], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/contratos");
    await elegir(page, /^Góndola/, ["GON-01·A"]);
    for (let paso = 1; paso <= 4; paso++) {
      const d = await page.evaluate(() => {
        const lista = [document.documentElement, ...Array.from(document.querySelectorAll("main, main *"))];
        return lista.filter((el) => {
          const cs = getComputedStyle(el);
          return el === document.documentElement ? el.scrollWidth > el.clientWidth + 1
            : /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && !el.closest(".vn-desliza, svg");
        }).map((el) => el.tagName + "." + (el.getAttribute("class") || "").split(" ")[0]);
      });
      expect(d, `${w}px, paso ${paso}: se desborda`).toEqual([]);
      if (paso === 1) await continuar(page);
      else if (paso < 4) await page.locator("[data-vn-siguiente]").click();
    }
  }
});

test("apagado, Contratos es el de hoy", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("VNO");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);
  await page.goto("/contratos");
  await expect(page.locator(".vender-hoja")).toBeVisible();
  await expect(page.locator("[data-vender-nuevo]")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-diseno", "nuevo");
});
