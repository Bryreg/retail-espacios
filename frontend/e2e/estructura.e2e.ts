/**
 * La etapa 1 del rediseño, «la estructura» (dibujo aprobado el 18 dic 2026,
 * `features/usabilidad/prototipo/`), detrás del interruptor «Probar el diseño
 * nuevo» del menú de la cuenta.
 *
 *  A. Apagado (lo de siempre): la app es la de hoy —menú lateral, selector de
 *     sede, el Inicio de la sede— y `/hoy` lleva al Inicio.
 *  B. Encendido: «Tus sedes» con los números de la sede, que son los MISMOS
 *     que dice la sede por dentro (el canon del mes del Inicio, «Por vencer» y
 *     la pastilla de Pendientes). La sede se entra y se sale por «Tus sedes».
 *  C. Las direcciones de hoy siguen llevando a su pantalla, en su pestaña.
 *  D. Quien monta no ve plata y sólo tiene su app (ronda 20, decisión 9 A).
 *  E. axe: cero violaciones serias o críticas en «Tus sedes» y en la sede.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrar, gondola, isoDentroDe, plano, sedeUnica, sesionEnElNavegador, venderEntera } from "./sembrar";

/** Que Pendientes no se abra sola encima del Inicio. */
const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));

/** El interruptor, encendido antes de que cargue la app. */
const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
});

async function sinFallasDeAxe(page: Page, donde: string) {
  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const detalle = graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(detalle, `${donde}: violaciones serias o críticas de axe`).toEqual([]);
}

test("A: con el interruptor apagado la app es la de hoy, y se enciende desde el menú de la cuenta", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("EST");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await page.goto("/");

  await expect(page.locator(".menu-lateral")).toBeVisible();
  await expect(page.locator("select.sede-sel")).toHaveValue(sede);
  await expect(page.locator("[data-tus-sedes]")).toHaveCount(0);
  await expect(page.locator("[data-barra-nueva]")).toHaveCount(0);
  await expect(page.locator("[data-barra-de-la-sede]")).toHaveCount(0);
  // `/hoy` no existe con el interruptor apagado: va al Inicio, como cualquier
  // dirección desconocida.
  await page.goto("/hoy");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".menu-lateral")).toBeVisible();

  // Se enciende desde el menú de la cuenta y queda en este navegador.
  await page.locator(".cuenta-app > button").click();
  const fila = page.locator("[data-fila-diseno-nuevo]");
  await expect(fila).toHaveAttribute("aria-checked", "false");
  await fila.click();
  await expect(page.locator("[data-tus-sedes]")).toBeVisible();
  await expect(page.locator(".menu-lateral")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("recabra-diseno-nuevo"))).toBe("1");
  await page.reload();
  await expect(page.locator("[data-tus-sedes]")).toBeVisible();

  // Y se apaga igual: vuelve la app de siempre.
  await page.locator(".cuenta-app > button").click();
  await page.locator("[data-fila-diseno-nuevo]").click();
  await expect(page.locator(".menu-lateral")).toBeVisible();
  await expect(page.locator("[data-tus-sedes]")).toHaveCount(0);
});

test("B y C: «Tus sedes» dice lo mismo que la sede por dentro, y las direcciones de hoy van a su pestaña", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ESB");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  // Uno que corre y vence en 20 días, otro que corre más tiempo.
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Bebidas del Norte (ejemplo)", valor: 1_200_000, desde: isoDentroDe(-10), hasta: isoDentroDe(20) });
  await venderEntera(request, admin, sede, `${sede}-GON-02-B`, { proveedor: "Galletas La Abuela (ejemplo)", valor: 900_000, desde: isoDentroDe(-5), hasta: isoDentroDe(85) });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.goto("/");

  const fila = page.locator(`[data-sede-fila="${sede}"]`);
  await fila.scrollIntoViewIfNeeded();
  // 4 caras: 2 vendidas y 2 libres hoy.
  await expect(fila.locator("[data-total-sede]")).toHaveText("4 espacios se venden, hoy");
  await expect(fila.locator('[data-estado-sede="libre"] b')).toHaveText("2");
  await expect(fila.locator('[data-estado-sede="vendido"] b')).toHaveText("2");
  await expect(fila.locator('[data-estado-sede="apartado"] b')).toHaveText("0");
  await expect(fila.locator('[data-estado-sede="parte"] b')).toHaveText("0");
  await expect(fila.locator("[data-vencen-sede] b")).toHaveText("1");
  await expect(fila.locator("[data-vencen-sede]")).toContainText("vence en los próximos 30 días");
  const contratado = (await fila.locator("[data-contratado-sede] .dn-prota").innerText()).trim();
  expect(contratado).toMatch(/^\$ \d{1,3}(\.\d{3})+$/);
  // Con todo leído (los montajes, las reservas…), la cuenta de Pendientes.
  await page.waitForLoadState("networkidle");
  const teToca = Number(await fila.locator("[data-te-toca-total]").innerText());
  // La miniatura pinta las cuatro caras.
  await expect(fila.locator("[data-miniatura] [data-estado]")).toHaveCount(4);
  await expect(fila.locator('[data-miniatura] [data-estado="vendido"]')).toHaveCount(2);
  await sinFallasDeAxe(page, "Tus sedes");

  // Entrar: con algo de ventas que le toca, al Panel de ventas, con su barra y
  // sus cinco pestañas. Desde la etapa 5 A, para quien administra es el panel
  // nuevo (`/ventas/panel`), que reemplaza al Inicio de antes (`/hoy`).
  await fila.locator(`[data-entrar="${sede}"]`).click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  const barra = page.locator("[data-barra-de-la-sede]");
  await expect(barra.locator("[data-sede-de-la-barra]")).toHaveText(sede);
  await expect(barra).toContainText(/Hoy, \d{1,2} [a-z]{3} \d{4}/);
  await expect(barra.locator("[data-pestana]")).toHaveText(["Vender", "Panel de ventas", "Planogramas", "Panel de planogramas", "Diseñar el plano"].map((t) => new RegExp(`^${t}`)));
  await expect(barra.locator('[data-pestana="panel-ventas"]')).toHaveAttribute("aria-current", "page");
  // Los mismos números por dentro (etapa 5 A, el Panel de ventas): «Valor
  // contratado», lo que vence en 30 días y «Te toca a ti», que es lo que
  // cuentan la fila de «Tus sedes» y la insignia de la pestaña (muebles, no
  // avisos de Pendientes).
  await expect(page.locator("[data-valor-al-mes]")).toHaveText(contratado);
  await expect(page.locator("[data-tabla-contratos]")).toContainText("1 mueble vence en los próximos 30 días");
  await expect(page.locator('[data-col="tu"] b')).toHaveText(String(teToca));
  await expect(barra.locator('[data-insignia="panel-ventas"]')).toHaveText(String(teToca));
  await sinFallasDeAxe(page, "la sede, Panel de ventas");

  // C. Las direcciones de hoy, en su pestaña.
  const casos: [string, string, string | null][] = [
    ["/contratos", "vender", null],
    ["/indicadores", "panel-ventas", "indicadores"],
    ["/plano/caras", "planogramas", null],
    ["/montajes", "panel-planogramas", null],
    ["/plano", "disenar", "plano"],
    ["/plano/muebles", "disenar", "muebles"],
  ];
  for (const [ruta, pestana, vista] of casos) {
    await page.goto(ruta);
    await expect(page.locator(`[data-barra-de-la-sede] [data-pestana="${pestana}"]`), ruta).toHaveAttribute("aria-current", "page");
    if (vista) await expect(page.locator(`[data-vistas-de-la-pestana] [data-vista="${vista}"]`), ruta).toHaveAttribute("aria-pressed", "true");
  }
  // Lo desconocido de la app va a «Tus sedes» (lo que no es de la app ni lo
  // sirve el servidor: 404).
  await page.goto("/plano/no-existe");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-tus-sedes]")).toBeVisible();

  // Cambiar de sede es volver a «Tus sedes»: la que se abrió queda marcada y
  // con el foco. El logo también lleva ahí.
  await page.goto("/contratos");
  await page.locator("[data-volver-sedes]").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(fila.locator("[data-ultima-sede]")).toHaveText("La última que abriste");
  await expect(fila.locator(`[data-entrar="${sede}"]`)).toBeFocused();
  await page.goto("/indicadores");
  await page.locator("[data-logo-a-tus-sedes]").click();
  await expect(page.locator("[data-tus-sedes]")).toBeVisible();

  // «Ver cuáles» (etapa 5 F, como el dibujo): la tabla del Panel de ventas con
  // «Vence en 30 días» (antes, Indicadores › Plano).
  await fila.locator("[data-ver-cuales]").click();
  await expect(page).toHaveURL(/\/ventas\/panel$/);
  await expect(page.locator('[data-chip="v30"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-fila-contrato]")).toHaveCount(1);
  await expect(page.locator("[data-fila-contrato]")).toContainText("GON-01");

  // Ctrl K sigue abriendo el buscador.
  await page.keyboard.press("Control+k");
  await expect(page.locator("[data-buscador]")).toBeVisible();
});

test("D: quien monta, sólo con su app: sin «Tus sedes», sin paneles y sin plata", async ({ page, request }) => {
  // Ronda 20, decisión 9 A (1 ene 2027): con el diseño nuevo quien monta tiene
  // sólo la barra de su app (el logo, la sede y su inicial con «Salir») y abajo
  // Hoy · Enviadas · Avisar. Antes veía «Tus sedes» y los dos paneles.
  const admin = await entrar(request, "admin");
  const worker = await entrar(request, "worker");
  const sede = sedeUnica("ESD");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Aseo Total (ejemplo)", valor: 1_800_000 });
  await sesionEnElNavegador(page, worker, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/monta$/);
  await expect(page.locator("[data-barra-de-quien-monta]")).toBeVisible();
  await expect(page.locator("[data-barra-nueva]")).toHaveCount(0);
  await expect(page.locator("[data-tus-sedes]")).toHaveCount(0);
  await expect(page.locator("[data-barra-de-la-sede]")).toHaveCount(0);
  await expect(page.locator("[data-configuracion]")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("$");

  // Hoy e Indicadores de antes, y Vender: «Vender lo hace quien administra».
  for (const ruta of ["/hoy", "/indicadores", "/contratos", "/ventas/panel"]) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/monta\/no$/);
    await expect(page.locator("[data-vender-lo-hace]")).toContainText("Vender lo hace quien administra");
    await expect(page.locator("body")).not.toContainText("$");
  }
  // Sin buscador: Ctrl K no abre nada.
  await page.keyboard.press("Control+k");
  await expect(page.locator("[data-buscador]")).toHaveCount(0);
  await sinFallasDeAxe(page, "La app de quien monta");
});

test("E: nada se desborda de 1024 a 1920 ni a 390, y axe sin fallas también en oscuro", async ({ page, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("ESE");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7)]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Café de Origen (ejemplo)", valor: 1_350_000 });
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  await conDisenoNuevo(page);
  const desborde = () => page.evaluate(() => {
    const fuera: string[] = [];
    const ancho = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > ancho + 1) fuera.push(`página ${document.documentElement.scrollWidth} > ${ancho}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-tus-sedes], [data-barra-nueva], [data-barra-de-la-sede], [data-sede-fila]"))) {
      if (el.scrollWidth > el.clientWidth + 1) fuera.push(`${el.getAttribute("data-sede-fila") ?? el.className}: ${el.scrollWidth} > ${el.clientWidth}`);
      const r = el.getBoundingClientRect();
      if (r.right > ancho + 1) fuera.push(`${el.className} se sale: ${Math.round(r.right)} > ${ancho}`);
    }
    return fuera;
  });
  for (const [w, h] of [[1024, 768], [1440, 900], [1920, 1080], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await page.locator(`[data-sede-fila="${sede}"]`).scrollIntoViewIfNeeded();
    await expect(page.locator(`[data-sede-fila="${sede}"] [data-total-sede]`)).toBeVisible();
    expect(await desborde(), `Tus sedes a ${w}`).toEqual([]);
    await page.goto("/contratos");
    await expect(page.locator("[data-barra-de-la-sede]")).toBeVisible();
    expect(await desborde(), `la barra de la sede a ${w}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("recabra-tema", "oscuro"));
  await page.goto("/");
  await page.locator(`[data-sede-fila="${sede}"]`).scrollIntoViewIfNeeded();
  await expect(page.locator(`[data-sede-fila="${sede}"] [data-total-sede]`)).toBeVisible();
  await sinFallasDeAxe(page, "Tus sedes (oscuro)");
  await page.goto("/plano");
  await expect(page.locator("[data-barra-de-la-sede]")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await sinFallasDeAxe(page, "la sede, Diseñar el plano (oscuro)");
});
