/**
 * Diseñar el plano, los muebles a medida y la primera vez (spec › sección 7,
 * punto 6; F3 y F4; MAPA §6.1, §6.2, §6.5 y §6.6; ronda 19). Detrás de «Probar
 * el diseño nuevo» y sólo para quien administra. Una sola sede.
 *
 *  A. Apagado, el 2D de siempre (sin la cabecera ni la leyenda nuevas).
 *  B. La sede vacía: la guía con «Estás aquí», «Primera vez aquí» (se cierra),
 *     sin la fecha en la barra, y «Dibujar el primer mueble» abre el lienzo.
 *  C. Con muebles: el catálogo (5 + «Ver los demás»), la leyenda, el borde por
 *     uso, «Para qué sirve» con «Deshacer», Mover 10 cm, «ponlo en el
 *     centro», Eliminar con su diálogo y Guardar el plano (se guarda la marca).
 *  D. Crear un mueble a medida → queda en el plano, elegido; «Tus muebles a
 *     medida» y su ficha técnica.
 *  E. A 390 nada se desborda.
 *
 * Con `CAPTURAS=<carpeta>` deja las capturas (sede «EJEMPLO»).
 */
import { expect, test, type Page } from "@playwright/test";
import { URL_SIESA, fundar, plano, sesionDeCuenta, slugUnico, type Mueble, type SesionDeCuenta } from "./sembrar";

const CAPTURAS = process.env.CAPTURAS || "";
/** Un supermercado propio (en el del conector Siesa, que siembra su sede de
 *  ejemplo): sus muebles a medida no se mezclan con los de otro recorrido, y en
 *  las capturas sale «Supermercado Ejemplo (ejemplo)». Una sola sede, NORTE. */
const SEDE = "NORTE";
test.use({ baseURL: URL_SIESA });
let admin: SesionDeCuenta;
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: URL_SIESA });
  const slug = slugUnico("dis");
  admin = await fundar(api, slug, CAPTURAS ? "Supermercado Ejemplo (ejemplo)" : `Mercado ${slug}`, `ana@${slug}.example`);
  await api.dispose();
});

const conDisenoNuevo = (page: Page) => page.addInitScript(() => {
  if (sessionStorage.getItem("e2e-diseno")) return;
  sessionStorage.setItem("e2e-diseno", "1");
  localStorage.setItem("recabra-diseno-nuevo", "1");
  localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()));
});
const ultimoAviso = (page: Page) => page.locator(".pv-aviso").last();

const m = (code: string, type: string, label: string, cx: number, cz: number, w: number, d: number, extra: Record<string, unknown> = {}): Mueble =>
  ({ id: `f-${SEDE}-${code}`, code, sede: SEDE, type, label, cx, cz, rotY: 0, w, d, h: 1.8, color: "#818cf8", ...extra });

const sala = (): Mueble[] => [
  m("GON-01", "gondola", "Góndola", 4, 5, 0.9, 4.4, { gondolaType: "double" }),
  m("GON-02", "gondola", "Góndola", 7, 5, 0.9, 4.4, { gondolaType: "double" }),
  m("PUN-01", "punta", "Punta de góndola", 4, 2.2, 0.9, 0.6),
  m("NEV-01", "nevera_puertas", "Nevera de puertas", 11, 5, 0.65, 3, { rentable: false }),
  m("GON-10", "gondola", "Góndola", 1, 5, 0.42, 4.6, { gondolaType: "wall", rentable: false, llevaPlanograma: true }),
  m("GON-12", "gondola", "Góndola", 7, 9, 4.4, 0.9, { gondolaType: "wall", rentable: false, llevaPlanograma: false }),
];

/** La captura de la página entera: la pantalla rueda por dentro (`.dp`, `.mm`),
 *  así que se agranda la ventana hasta su alto y se vuelve. */
async function capturar(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  const v = page.viewportSize()!;
  const alto = await page.evaluate(() => {
    const a = document.querySelector(".dp, .mm") as HTMLElement | null;
    return a ? Math.ceil(a.getBoundingClientRect().top + a.scrollHeight + 8) : document.documentElement.scrollHeight;
  });
  await page.setViewportSize({ width: v.width, height: Math.max(v.height, alto) });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
  await page.setViewportSize(v);
}

test.describe.configure({ mode: "serial" });

test("A: apagado, Diseñar el plano es el 2D de siempre", async ({ page, request }) => {
  await plano(request, admin, SEDE, sala());
  await sesionDeCuenta(page, admin, SEDE);
  await page.goto("/plano");
  await expect(page.locator("svg rect[data-codigo='GON-01']")).toBeVisible();
  await expect(page.locator("[data-disenar-el-plano]")).toHaveCount(0);
  await expect(page.locator("[data-leyenda-del-diseno]")).toHaveCount(0);
});

test("B: la sede vacía, la guía y la primera vez", async ({ page, request }) => {
  await plano(request, admin, SEDE, []);
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto("/plano");
  const vacio = page.locator("[data-plano-vacio]");
  await expect(vacio).toContainText(`${SEDE} todavía no tiene plano`);
  await expect(page.locator("[data-dibujar-el-primero]")).toBeVisible();
  await expect(page.locator("[data-primera-vez-aqui]")).toContainText("Primera vez aquí");
  // En la sede vacía la barra no dice la fecha (H12) y la cabecera no trae Guardar.
  await expect(page.locator("[data-barra-de-la-sede] .dn-hoy")).toHaveCount(0);
  await expect(page.locator("[data-guardar-plano]")).toHaveCount(0);
  // La guía, con «Estás aquí» en el plano de esta sede.
  const guia = page.locator("[data-guia-de-la-sede]");
  await expect(guia).toContainText(`Estás aquí dibuja el plano de ${SEDE}`);
  await capturar(page, "app-1440-03-plano-vacio");
  await page.getByRole("button", { name: "Cerrar estos pasos" }).click();
  await expect(page.locator("[data-primera-vez-aqui]")).toHaveCount(0);
  // «Empezar copiando el plano de EJEMPLO»: sus muebles, sin nada comercial.
  // (Sólo si el supermercado tiene sede de ejemplo: el servidor de la prueba
  // puede fundarlo sin ella, y entonces el botón no sale.)
  const ejemplo = (await (await request.get("/api/clientes/mi-plan", { headers: { Authorization: `Bearer ${admin.token}` } })).json()).sede_de_ejemplo;
  if (ejemplo) {
    await expect(page.locator("[data-copiar-ejemplo]")).toHaveText(`Empezar copiando el plano de ${ejemplo}`);
    await page.locator("[data-copiar-ejemplo]").click();
    await expect(ultimoAviso(page)).toContainText(new RegExp(`Copiaste el plano de ${ejemplo}: \\d+ muebles, con sus medidas y cómo se vende cada uno, sin sus contratos\\.`));
    await expect(page.locator("svg rect[data-codigo]").first()).toBeVisible();
    await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
    await expect(page.locator("svg rect[data-codigo]")).toHaveCount(0);
  } else {
    await expect(page.locator("[data-copiar-ejemplo]")).toHaveCount(0);
    await page.locator("[data-dibujar-el-primero]").click();
  }
  await expect(page.locator("[data-catalogo-del-diseno]")).toBeVisible();
  await expect(page.locator("[data-toca-un-mueble]")).toBeVisible();
});

test("C: con muebles: catálogo, leyenda, para qué sirve, mover, poner, eliminar y guardar", async ({ page, request }) => {
  test.setTimeout(150_000);
  await plano(request, admin, SEDE, sala());
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto("/plano");
  await expect(page.getByRole("heading", { name: "Diseñar el plano" })).toBeVisible();
  await expect(page.locator("[data-disenar-el-plano] .pv-cab-txt p")).toHaveText(`Solo diseño: aquí acomodas el piso de ${SEDE}. No se vende nada.`);
  const cat = page.locator("[data-catalogo-del-diseno]");
  await expect(cat.locator("[data-poner]")).toHaveText(["Góndola doble", "Punta de góndola", "Nevera de puertas", "Góndola mural", "Exhibidor de piso"]);
  await expect(cat.locator("[data-ver-los-demas]")).toHaveText(/Ver los demás \(16\)/);
  await expect(page.locator("[data-leyenda-del-diseno] li")).toHaveText(["Se vende", "Lleva planograma", "Ni se vende ni lleva planograma"]);
  // El borde dice para qué sirve (sin colores de venta).
  await expect(page.locator("svg rect[data-codigo='GON-01']")).toHaveAttribute("data-uso", "vende");
  await expect(page.locator("svg rect[data-codigo='GON-10']")).toHaveAttribute("data-uso", "planograma");
  await expect(page.locator("svg rect[data-codigo='GON-12']")).toHaveAttribute("data-uso", "ni");
  await page.locator("[data-disenar-el-plano][data-encuadrada]").waitFor();
  await capturar(page, "app-1440-01-disenar-sin-elegir");

  // El mueble elegido (desde la lista, que también sirve con teclado).
  await page.locator("[data-lista-de-muebles]").click();
  await page.locator(".dp-lista li button", { hasText: "GON-10" }).click();
  const panel = page.locator('[data-panel-del-mueble="GON-10"]');
  await expect(panel).toContainText("Góndola mural");
  await expect(panel.locator("dt")).toHaveText(["Tipo", "Medidas", "Caras", "Dónde", "Posición"]);
  const vende = panel.locator('[data-casilla="vende"] input'), lleva = panel.locator('[data-casilla="planograma"] input');
  await expect(vende).not.toBeChecked();
  await expect(lleva).toBeChecked();
  await capturar(page, "app-1440-02-disenar-mueble-elegido");

  // Desmarcar las dos: se permite (ronda 19), con su frase y «Deshacer».
  await lleva.uncheck();
  await expect(ultimoAviso(page)).toContainText("GON-10 ya no lleva planograma: sale de Planogramas.");
  await expect(panel.locator("[data-ni-se-vende-ni-lleva]")).toBeVisible();
  await expect(page.locator("svg rect[data-codigo='GON-10']")).toHaveAttribute("data-uso", "ni");
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(lleva).toBeChecked();
  await expect(page.locator("svg rect[data-codigo='GON-10']")).toHaveAttribute("data-uso", "planograma");

  // Marcar «Se vende» deja «Lleva planograma» como se ve.
  await vende.check();
  await expect(lleva).toBeChecked();
  await expect(page.locator("svg rect[data-codigo='GON-10']")).toHaveAttribute("data-uso", "vende");

  // Mover 10 cm: la posición cambia 10 cm.
  const pos = panel.locator("dd").nth(4);
  const antes = await pos.textContent();
  await panel.getByRole("button", { name: "Abajo" }).click();
  await expect(pos).not.toHaveText(antes ?? "");

  // Guardar el plano: la marca queda en el plano (la base no cambia).
  await page.locator("[data-guardar-plano]").click();
  await expect(ultimoAviso(page)).toContainText(`Guardaste el plano de ${SEDE}.`);
  await expect.poll(async () => {
    const l = await (await request.get(`/api/layout/${SEDE}`, { headers: { Authorization: `Bearer ${admin.token}` } })).json();
    const f = l.fixtures.find((x: { code: string }) => x.code === "GON-10");
    return [f?.rentable ?? true, f?.llevaPlanograma];
  }, { timeout: 30_000 }).toEqual([true, true]);

  // Poner del catálogo: «ponlo en el centro», elegido y con su aviso.
  await cat.locator('[data-poner="punta"]').click();
  await expect(page.locator("[data-listo-para-poner]")).toContainText("Toca el plano donde va el punta de góndola, o ponlo en el centro.");
  await capturar(page, "app-1440-04-listo-para-poner");
  await page.locator("[data-poner-centro]").click();
  await expect(ultimoAviso(page)).toContainText(/Pusiste PUN-0\d\. Márcale para qué sirve\./);
  const puesta = (await ultimoAviso(page).textContent())!.match(/PUN-0\d/)![0];
  await expect(page.locator(`[data-panel-del-mueble="${puesta}"]`)).toBeVisible();

  // Eliminar: pregunta antes y se deshace.
  await page.locator("[data-eliminar-mueble]").click();
  const dlg = page.locator('[data-dialogo="eliminar-mueble"]');
  await expect(dlg).toContainText(`¿Eliminar ${puesta}?`);
  await expect(dlg).toContainText("Se quita del plano y de Vender espacios. Se deshace con «Deshacer», arriba, o con Ctrl Z.");
  await capturar(page, "app-1440-05-eliminar");
  await dlg.locator("[data-eliminar-ok]").click();
  await expect(ultimoAviso(page)).toContainText(`Eliminaste ${puesta}.`);
  await expect(page.locator(`svg rect[data-codigo='${puesta}']`)).toHaveCount(0);
  await ultimoAviso(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator(`svg rect[data-codigo='${puesta}']`)).toHaveCount(1);

  // Los atajos, con «?».
  await page.locator("[data-atajos-del-diseno]").click();
  await expect(page.locator('[data-dialogo="atajos-del-diseno"] kbd')).toHaveText(["Ctrl Z", "Ctrl Y", "Ctrl D", "R", "Flechas", "Mayús y flechas", "Supr", "?"]);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-dialogo="atajos-del-diseno"]')).toHaveCount(0);
});

test("D: crear un mueble a medida lo deja en el plano; «Tus muebles a medida» y su ficha", async ({ page, request }) => {
  test.setTimeout(150_000);
  await plano(request, admin, SEDE, sala());
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.goto("/plano");
  await page.locator("[data-crear-a-medida]").click();
  await expect(page).toHaveURL(/\/plano\/muebles\/nuevo$/);
  await expect(page.getByRole("heading", { name: "Crear un mueble a medida" })).toBeVisible();
  await expect(page.locator('[data-paso-pill="3"]')).toContainText("Nombre y para qué sirve");
  await capturar(page, "app-1440-06-crear-a-medida-paso-1");
  await page.locator("[data-siguiente]").click();
  await capturar(page, "app-1440-07-crear-a-medida-medidas");
  await page.locator("[data-siguiente]").click();
  const nombre = CAPTURAS ? "Isla de temporada (ejemplo)" : `Isla de temporada ${Date.now().toString(36).slice(-4)} (ejemplo)`;
  await page.locator("#mm-nombre").fill(nombre);
  const tienda = page.getByText("Las medí en la tienda");
  if (await tienda.count()) await tienda.first().click();
  const uso = page.locator("[data-para-que-sirve-a-medida]");
  await uso.getByLabel(/Lleva planograma/).check();
  await capturar(page, "app-1440-08-crear-a-medida-para-que-sirve");
  await page.locator("[data-guardar-ficha]").click();
  await expect(page).toHaveURL(/\/plano$/, { timeout: 20_000 });
  await expect(ultimoAviso(page)).toContainText(`${nombre} quedó en el centro del plano, elegido.`, { timeout: 20_000 });
  const panel = page.locator("[data-panel-del-mueble]");
  await expect(panel).toContainText("A medida");
  await expect(panel.locator('[data-casilla="vende"] input')).toBeChecked();
  await expect(panel.locator('[data-casilla="planograma"] input')).toBeChecked();
  await expect(page.locator("[data-catalogo-del-diseno] [data-poner-a-medida]", { hasText: nombre })).toBeVisible();

  await page.locator("[data-ver-todos-a-medida]").click();
  await expect(page.getByRole("heading", { name: "Tus muebles a medida" })).toBeVisible();
  const fila = page.locator("[data-tus-muebles-a-medida] .dp-medida", { hasText: nombre });
  await expect(fila).toContainText("cm");
  await capturar(page, "app-1440-09-tus-muebles-a-medida");
  await fila.locator(".dp-medida-nombre").click();
  const ficha = page.locator("[data-ficha-tecnica]");
  await expect(ficha.locator("dt")).toHaveText(["Parte de", "Medidas", "Por dentro", "Cómo se vende", "De dónde salen las medidas", "En los planos"]);
  await capturar(page, "app-1440-10-ficha-tecnica");
  // Retirarlo (para no dejarlo en el catálogo de los demás recorridos) y deshacer.
  await ficha.locator("[data-retirar]").click();
  await page.locator("[data-confirmar-retirar]").click();
  await expect(ultimoAviso(page)).toContainText("quedó retirado");
});

test("E: a 390, Diseñar el plano no se desborda", async ({ page, request }) => {
  await plano(request, admin, SEDE, sala());
  await sesionDeCuenta(page, admin, SEDE);
  await conDisenoNuevo(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/plano");
  await expect(page.locator("[data-catalogo-del-diseno]")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const fuera = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(fuera).toBeLessThanOrEqual(1);
  await page.locator("[data-lista-de-muebles]").click();
  await page.locator(".dp-lista li button", { hasText: "GON-01" }).click();
  await expect(page.locator('[data-panel-del-mueble="GON-01"]')).toBeVisible();
  const fuera2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(fuera2).toBeLessThanOrEqual(1);
  await capturar(page, "app-390-disenar-el-plano");
});
