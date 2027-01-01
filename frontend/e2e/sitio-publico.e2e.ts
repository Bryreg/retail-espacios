/**
 * El sitio público servido como HTML (2026-11-23).
 *
 * La portada y las páginas de contenido llegan dibujadas en el HTML, para los
 * buscadores y los asistentes de IA que no ejecutan JavaScript. Lo que se
 * recorre acá, contra el servidor de verdad sirviendo el `dist`:
 *
 *  · sin JavaScript se lee todo: el titular, las secciones, cada página;
 *  · con JavaScript la portada se HIDRATA (sin errores) y sigue viva: el
 *    ingreso, el tema, el plano;
 *  · quien tiene sesión entra a `/` y ve la aplicación, **sin un parpadeo de
 *    la portada**; lo mismo quien llega por un enlace de montaje;
 *  · la invitación (`/login?invitacion=…`) sigue llegando al ingreso;
 *  · una dirección que no existe contesta 404 con una página útil, y las de la
 *    aplicación siguen contestando la aplicación;
 *  · las páginas de contenido no cargan el paquete de la app, y son accesibles
 *    (axe: cero violaciones serias o críticas, en claro y en oscuro).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { URL_CHAT, enlaceDeMontaje, entrar, fundar, gondola, plano, sedeUnica, sesionDeCuenta, slugUnico, venderEntera } from "./sembrar";

const PAGINAS = [
  { ruta: "/que-es-recabra", h1: "Qué es RECABRA" },
  { ruta: "/como-funciona", h1: "Cómo funciona RECABRA" },
  { ruta: "/guia/espacios-de-exhibicion-en-supermercados", h1: "Guía para alquilar espacios de exhibición en un supermercado" },
  { ruta: "/glosario", h1: "Glosario del alquiler de espacios en supermercados" },
  { ruta: "/preguntas-frecuentes", h1: "Preguntas frecuentes" },
  { ruta: "/precios", h1: "Planes y precio" },
];

/** Junta los errores de consola y de página: una hidratación que no coincide
 *  sale por ahí (React 18 la avisa como error recuperable). */
function escucharErrores(page: Page): string[] {
  const errores: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errores.push(m.text()); });
  page.on("pageerror", (e) => errores.push(String(e)));
  return errores;
}

/**
 * Anota, desde ANTES de que corra nada de la página, si la portada servida se
 * llegó a ver. Se muestrea en cada cuadro (`requestAnimationFrame`), que es lo
 * que vería una persona: el navegador no dibuja ni corre cuadros mientras
 * espera la hoja de estilos, así que lo que hay antes de eso no se ve.
 */
async function vigilarLaPortada(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __portadaVista: boolean; __cuadros: number };
    w.__portadaVista = false;
    w.__cuadros = 0;
    const mirar = () => {
      w.__cuadros++;
      const lp = document.querySelector("#root > .lp") as HTMLElement | null;
      // La hoja de ingreso que la app monta adentro de la portada no cuenta.
      if (lp && getComputedStyle(lp).display !== "none" && lp.getBoundingClientRect().height > 0) w.__portadaVista = true;
      requestAnimationFrame(mirar);
    };
    requestAnimationFrame(mirar);
  });
}

const portadaVista = (page: Page) => page.evaluate(() => (window as unknown as { __portadaVista: boolean }).__portadaVista);

test("sin JavaScript se lee todo: la portada y cada página de contenido", async ({ browser }) => {
  const contexto = await browser.newContext({ javaScriptEnabled: false, locale: "es-CO" });
  const page = await contexto.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todo lo que se exhibe en tu supermercado, en un solo plano.");
  // Nada espera a un script para verse: ni los títulos ni los seis casos de la tienda.
  for (const texto of ["Lo que pasa cuando los espacios se llevan de memoria", "Contratos que se vencen solos", "Con qué lo resuelve", "Vende cada espacio", "Planifica lo que no alquilas", "Cobra por ventas con los datos de tu sistema", "Empiezas gratis. Pagas cuando vas a vender.", "Empieza por una sede"]) {
    await expect(page.getByRole("heading", { name: texto }).first()).toBeVisible();
  }
  await expect(page.getByText("Plan gratis").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Crear mi cuenta" }).first()).toHaveAttribute("href", "/login#registro");
  // Sin script no hay plano, pero los seis casos se leen igual, en lista.
  await expect(page.locator(".caso")).toHaveCount(6);
  await expect(page.locator(".caso").nth(5)).toBeVisible();
  await expect(page.locator(".tienda .stage")).toBeHidden();

  for (const p of PAGINAS) {
    const r = await page.goto(p.ruta);
    expect(r?.status(), p.ruta).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
    await expect(page.locator("main p").first()).toBeVisible();
  }
  // De una página a otra por los enlaces, sin script.
  await page.goto("/glosario");
  await page.getByRole("navigation", { name: "Otras páginas" }).getByRole("link", { name: /Preguntas frecuentes/ }).click();
  await expect(page).toHaveURL(/\/preguntas-frecuentes$/);
  await expect(page.getByRole("heading", { name: "¿RECABRA es gratis?" })).toBeVisible();
  await contexto.close();
});

test("la portada se hidrata sin errores y sigue viva: ingreso, tema y plano", async ({ page }) => {
  const errores = escucharErrores(page);
  const pedidos: string[] = [];
  page.on("request", (r) => pedidos.push(new URL(r.url()).pathname));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todo lo que se exhibe en tu supermercado, en un solo plano.");
  // El plano lo dibuja el navegador: si los muebles tienen forma, React tomó la página.
  await expect.poll(() => page.locator(".stage__svg .pieza polygon").first().getAttribute("points")).toBeTruthy();
  // Los seis casos quedan colgados de su mueble: cada pin, dentro de la tienda.
  await expect(page.locator('.pin[data-listo="1"]')).toHaveCount(6);
  const tienda = (await page.locator(".tienda").boundingBox())!;
  for (const pin of await page.locator(".pin b").all()) {
    const c = (await pin.boundingBox())!;
    expect(c.x > tienda.x && c.x + c.width < tienda.x + tienda.width && c.y > tienda.y && c.y + c.height < tienda.y + tienda.height, "un pin quedó fuera de la tienda").toBe(true);
  }
  await expect(page.locator("html")).toHaveClass(/lp-activa/);
  await expect(page.locator("html")).not.toHaveClass(/sin-portada/);
  expect(pedidos.some((p) => p.startsWith("/api/")), "la portada no llama a la API").toBe(false);

  // El tema: cambia, se recuerda y, al recargar, no arranca en el otro.
  await page.getByRole("button", { name: "Cambiar a modo claro" }).click();
  await expect(page.locator(".lp")).toHaveAttribute("data-lp-tema", "claro");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-lp-tema", "claro");
  await expect(page.locator(".lp")).toHaveAttribute("data-lp-tema", "claro");
  await expect(page.getByRole("button", { name: "Cambiar a modo oscuro" })).toBeVisible();
  await page.getByRole("button", { name: "Cambiar a modo oscuro" }).click();
  await expect(page.locator(".lp")).toHaveAttribute("data-lp-tema", "oscuro");

  // El plano responde: un mueble abre su ficha, con el estado en palabras, y se cierra.
  await page.getByRole("button", { name: /^PUN-02, Punta de góndola/ }).focus();
  const ficha = page.getByRole("group", { name: "Ficha del mueble" });
  await expect(ficha).toContainText("PUN-02");
  await expect(ficha).toContainText("Disponible en parte");
  await expect(ficha).toContainText("Proveedor y valores de ejemplo");
  await ficha.getByRole("button", { name: "Cerrar" }).click();
  await expect(ficha).not.toContainText("PUN-02");

  // Con el cursor: pasar por un mueble abre su ficha y quitarlo la cierra (el
  // dueño, 2026-12-04: «cuando lo quito sigue ahí sin dejar ver bien el
  // plano»). La que se abre con un clic queda fija aunque el cursor se vaya.
  const mueble = page.locator('.stage__svg .pieza[data-llave="CENTRO/PUN-02"] .face').nth(2);
  const caja = (await page.locator(".stage__plan").boundingBox())!;
  await mueble.hover();
  await expect(ficha).toContainText("PUN-02");
  await page.mouse.move(caja.x + 6, caja.y + 6);
  await expect(ficha).not.toContainText("PUN-02");
  await mueble.click();
  await expect(ficha).toContainText("PUN-02");
  await page.mouse.move(caja.x + 6, caja.y + 6);
  await expect(ficha).toContainText("PUN-02");
  await page.keyboard.press("Escape");
  await expect(ficha).not.toContainText("PUN-02");
  // «Ver en 3D» se quitó ese mismo día: el plano tiene una sola vista.
  await expect(page.getByRole("button", { name: "Ver en 3D" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Centrar" })).toBeVisible();

  // El ingreso se abre en una ventana ENCIMA de la portada (lo arma la app, que
  // ya la tomó): la página queda atrás, quieta, y Escape la devuelve.
  await page.getByRole("link", { name: "Ya tengo cuenta" }).first().click();
  const ventana = page.getByRole("dialog", { name: "Ingresar a RECABRA" });
  await expect(ventana.getByText(/El ingreso no está configurado en este servidor/)).toBeVisible();
  await expect(page.locator(".lp > main")).toHaveAttribute("inert", "");
  await expect(page.locator(".lp .hero h1")).toHaveText("Todo lo que se exhibe en tu supermercado, en un solo plano.");
  await page.keyboard.press("Escape");
  await expect(ventana).toHaveCount(0);
  await expect(page.locator(".lp > main")).not.toHaveAttribute("inert", "");
  await expect(page.getByRole("link", { name: "Ya tengo cuenta" }).first()).toBeFocused();
  expect(errores, "errores de consola en la portada (¿la hidratación no coincide?)").toEqual([]);
});

// En un supermercado propio: el de los recorridos junta más de 100 sedes (una
// por recorrido) y la lista de sedes que la app guarda tiene ese tope, así que
// esta prueba dependía de cuántos recorridos corrieron antes que ella. En el
// servidor con el chat encendido, porque la app lo consulta con sesión.
test.describe("con sesión, en un supermercado propio", () => {
test.use({ baseURL: URL_CHAT });
test("con sesión, «/» muestra la aplicación sin un parpadeo de la portada", async ({ page, request }) => {
  const slug = slugUnico("spu");
  const admin = await fundar(request, slug, `Mercado ${slug}`, `ana@${slug}.example`);
  const sede = "NORTE";
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  await sesionDeCuenta(page, admin, sede);
  await vigilarLaPortada(page);
  const errores = escucharErrores(page);
  // Qué pedidos contestaron con error, para que la falla diga de quién es.
  const rechazos: string[] = [];
  page.on("response", (r) => { if (r.status() >= 400) rechazos.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  // Los guardados del plano en vuelo. Al abrir el plano la app lo guarda (el 2D
  // estampa el rótulo de cada mueble); recargar la página con ese guardado a
  // medio camino hace que el siguiente salga con la revisión vieja y conteste
  // 409, que es lo que hace cualquier recarga a mitad de un guardado. La
  // prueba espera a que termine antes de irse de cada pantalla.
  const esGuardadoDelPlano = (q: { url(): string; method(): string }) => /\/api\/layout\//.test(q.url()) && q.method() !== "GET";
  const enVuelo = new Set<unknown>();
  page.on("request", (q) => { if (esGuardadoDelPlano(q)) enVuelo.add(q); });
  page.on("requestfinished", (q) => { enVuelo.delete(q); });
  page.on("requestfailed", (q) => { enVuelo.delete(q); });
  // El HTML que llega SÍ trae la portada (el servidor no sabe quién tiene sesión)…
  const servido = await (await request.get("/")).text();
  expect(servido).toContain("Todo lo que se exhibe en tu supermercado, en un solo plano.");
  // …pero quien tiene sesión no la ve ni un cuadro.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /^Hola/ })).toBeVisible();
  expect(await portadaVista(page), "la portada pública se llegó a ver con la sesión abierta").toBe(false);
  expect(await page.evaluate(() => (window as unknown as { __cuadros: number }).__cuadros)).toBeGreaterThan(2);
  await expect(page.locator("html")).not.toHaveClass(/lp-activa|sin-portada/);
  await expect(page.getByText("Todo lo que se exhibe en tu supermercado, en un solo plano.")).toHaveCount(0);
  // Y las rutas de adentro siguen andando, recargadas en frío.
  for (const ruta of ["/contratos", "/indicadores", "/montajes", "/plano", "/plano/caras", "/planes"]) {
    const r = await page.goto(ruta);
    expect(r?.status(), ruta).toBe(200);
    await expect(page.locator("main")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(ruta + "$"));
    expect(await portadaVista(page), `${ruta}: se vio la portada`).toBe(false);
    if (ruta.startsWith("/plano")) await page.waitForRequest(esGuardadoDelPlano, { timeout: 2500 }).catch(() => undefined);
    await expect.poll(() => enVuelo.size, { message: `${ruta}: quedó un guardado del plano sin terminar` }).toBe(0);
  }
  // Un solo rechazo se admite: los recorridos comparten servidor y
  // supermercado, y si otro guarda los ajustes de las sedes en ese instante el
  // de acá contesta 409 y la app lo reintenta sola (`PUT /api/layout/settings`).
  const AJUSTES_A_LA_VEZ = "409 PUT /api/layout/settings";
  expect(rechazos.filter((r) => r !== AJUSTES_A_LA_VEZ), "pedidos rechazados con sesión").toEqual([]);
  const deLaConsola = errores.filter((e) => !/favicon/.test(e)
    && !(rechazos.includes(AJUSTES_A_LA_VEZ) && /status of 409 \(Conflict\)/.test(e)));
  expect(deLaConsola, "errores de consola con sesión").toEqual([]);
});
});

test("el enlace de montaje abre su pantalla, no la portada, también en el celular", async ({ browser, request }) => {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("SPM");
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3)]);
  const venta = await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Lácteos del Valle", valor: 1_200_000 });
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", isMobile: true, hasTouch: true });
  const page = await contexto.newPage();
  await vigilarLaPortada(page);
  await page.goto(enlaceDeMontaje(`${sede}-GON-01`, admin.cliente, venta.contratos[0].lease_id));
  await expect(page.getByRole("button", { name: "Lo monté" })).toBeVisible();
  expect(await portadaVista(page), "quien monta vio la portada antes de su pantalla").toBe(false);
  // Recargar (la dirección ya quedó en `?montaje=1`) vuelve a la misma pantalla.
  await page.reload();
  await expect(page.getByRole("button", { name: "Lo monté" })).toBeVisible();
  expect(await portadaVista(page)).toBe(false);
  await contexto.close();

  // Un enlace cortado por el correo (`?montar=` sin su token) lo dice; tampoco es la portada.
  const otra = await browser.newContext({ locale: "es-CO" });
  const p2 = await otra.newPage();
  await vigilarLaPortada(p2);
  await p2.goto(`/?montar=${sede}-GON-01`);
  await expect(p2.getByText(/enlace/i).first()).toBeVisible();
  await expect(p2.getByText("Todo lo que se exhibe en tu supermercado, en un solo plano.")).toHaveCount(0);
  expect(await portadaVista(p2)).toBe(false);
  await otra.close();
});

test("la invitación sigue llegando al ingreso; «/login» lo abre en la ventana sobre la portada y no se indexa", async ({ page, request }) => {
  const r = await request.get("/login?invitacion=TOKEN-DE-PRUEBA");
  expect(r.status()).toBe(200);
  expect(r.headers()["x-robots-tag"]).toBe("noindex");
  const html = await r.text();
  expect(html).toContain('<div id="root"></div>');
  expect(html).not.toContain("Todo lo que se exhibe en tu supermercado");

  // Lo que sirve el servidor no trae la portada (arriba); la dibuja la app, y
  // encima abre la ventana de ingreso sin que nadie toque nada (2026-12-03:
  // antes era un formulario suelto, sin el diseño de la página).
  await page.goto("/login?invitacion=TOKEN-DE-PRUEBA");
  const ventana = page.getByRole("dialog", { name: "Ingresar a RECABRA" });
  await expect(ventana).toBeVisible();
  await expect(page.locator(".lp > main")).toHaveAttribute("inert", "");
  // Para quien lee con lector de pantalla hay un solo título: el del ingreso.
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  // Una pantalla de adentro sin sesión, igual: la ventana, y la dirección intacta.
  await page.goto("/contratos");
  await expect(ventana).toBeVisible();
  await expect(page).toHaveURL(/\/contratos$/);
  // El registro de la portada también abre el ingreso, ya en modo registro.
  await page.goto("/login#registro");
  await expect(ventana).toBeVisible();
  // Cerrar la ventana deja la portada, en «/».
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(ventana).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todo lo que se exhibe en tu supermercado, en un solo plano.");
});

test("lo que no existe contesta 404 con una página útil; la aplicación y los archivos, lo suyo", async ({ page, request }) => {
  for (const ruta of ["/esta-pagina-no-existe", "/guia/otra-cosa", "/glosario/x", "/wp-admin", "/publico/app.html"]) {
    const r = await request.get(ruta);
    expect(r.status(), ruta).toBe(404);
    expect(r.headers()["x-robots-tag"], ruta).toBe("noindex");
  }
  const r = await page.goto("/esta-pagina-no-existe");
  expect(r?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Esta página no existe");
  await page.getByRole("main").getByRole("link", { name: "Cómo funciona" }).click();
  await expect(page).toHaveURL(/\/como-funciona$/);

  for (const ruta of ["/login", "/contratos", "/plano/3d", "/plataforma", "/politica-datos", "/terminos", "/reporte-plataforma", "/renumerar"]) {
    expect((await request.get(ruta)).status(), ruta).toBe(200);
  }
  expect((await request.get("/api/no-existe")).status()).toBe(404);
  expect((await request.get("/glosario/", { maxRedirects: 0 })).status()).toBe(301);
  expect((await request.head("/")).status()).toBe(200);

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap: ");
  expect(robots).toContain("User-agent: OAI-SearchBot");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const p of PAGINAS) expect(sitemap).toContain(`${p.ruta}</loc>`);
  expect((await request.get("/llms.txt")).headers()["content-type"]).toContain("text/plain");
  const md = await request.get("/que-es-recabra.md");
  expect(md.headers()["content-type"]).toContain("text/markdown");
  expect(await md.text()).toContain("# Qué es RECABRA");
});

test("las páginas de contenido no cargan la aplicación, guardan el tema y los archivos con hash se guardan un año", async ({ page, request }) => {
  const errores = escucharErrores(page);
  const pedidos: string[] = [];
  page.on("request", (r) => pedidos.push(new URL(r.url()).pathname));
  for (const p of PAGINAS) {
    await page.goto(p.ruta);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
  }
  expect(pedidos.filter((p) => /\/assets\/index-|\/api\//.test(p)), "una página de contenido cargó la app o llamó a la API").toEqual([]);
  const propios = [...new Set(pedidos.filter((p) => p.startsWith("/assets/")))];
  expect(propios.length, `cada página pide su hoja y el arranque: ${propios.join(", ")}`).toBe(2);
  for (const archivo of propios) {
    expect((await request.get(archivo)).headers()["cache-control"], archivo).toBe("public, max-age=31536000, immutable");
  }
  expect((await request.get("/glosario")).headers()["cache-control"]).toBe("no-cache");

  // El botón de tema anda sin React, se recuerda y vale también para la portada.
  await page.goto("/glosario");
  await page.getByRole("button", { name: "Cambiar a modo claro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-lp-tema", "claro");
  await page.goto("/precios");
  await expect(page.locator("html")).toHaveAttribute("data-lp-tema", "claro");
  await expect(page.getByRole("button", { name: "Cambiar a modo oscuro" })).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".lp")).toHaveAttribute("data-lp-tema", "claro");

  // De la portada a una guía y de vuelta a una sección de la portada.
  await page.getByRole("contentinfo").getByRole("link", { name: "Glosario" }).click();
  await expect(page).toHaveURL(/\/glosario$/);
  await page.getByRole("contentinfo").getByRole("link", { name: "Servicios" }).click();
  await expect(page).toHaveURL(/\/#servicios$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todo lo que se exhibe en tu supermercado, en un solo plano.");
  expect(errores, "errores de consola en las páginas de contenido").toEqual([]);
});

for (const tema of ["claro", "oscuro"] as const) {
  // La portada también: su tema NO sigue al del sistema (se elige con el botón
  // y queda en `recabra-tema-landing`), así que `accesibilidad.e2e.ts`, que
  // sólo emula el esquema de color, la medía siempre en oscuro. En claro tenía
  // letra de color de estado a 2,9:1; se corrigió el 2026-11-23.
  test(`axe · portada, páginas de contenido y «no existe» (${tema})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (tema === "claro") await page.addInitScript(() => localStorage.setItem("recabra-tema-landing", "claro"));
    for (const ruta of ["/", ...PAGINAS.map((p) => p.ruta), "/esta-pagina-no-existe"]) {
      await page.goto(ruta);
      await expect(page.locator("html")).toHaveAttribute("data-lp-tema", tema);
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const r = await new AxeBuilder({ page }).analyze();
      const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      const detalle = graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`);
      expect(detalle, `${ruta} (${tema}): violaciones serias o críticas de axe`).toEqual([]);
    }
  });
}

test("en el celular nada se sale de la pantalla", async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-CO", isMobile: true, hasTouch: true });
  const page = await contexto.newPage();
  for (const ruta of ["/", ...PAGINAS.map((p) => p.ruta), "/esta-pagina-no-existe"]) {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sobra, `${ruta} se desborda ${sobra}px a lo ancho en 390`).toBeLessThanOrEqual(1);
  }
  await contexto.close();
});
