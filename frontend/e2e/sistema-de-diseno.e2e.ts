/**
 * La etapa 2 del rediseño: el sistema de diseño de `tokens.md` en toda la app,
 * detrás de «Probar el diseño nuevo» (`src/diseno.css`, `src/diseno-generado.css`).
 *
 * Con el interruptor encendido, en las pantallas principales de cada pestaña:
 *  · la letra va en las 7 medidas (12, 13, 14, 16, 20, 24, 32), ninguna menor
 *    de 12;
 *  · los botones miden 32, 40 o 48;
 *  · ningún color ámbar, oro ni ocre (salvo el logo);
 *  · axe sin fallas serias ni críticas (el contraste de 4,5:1 va adentro);
 *  · nada se desborda de 1024 a 1920 ni a 390.
 * Apagado, nada de esto aplica: la raíz no lleva la marca y la letra es la de
 * siempre (la comparación de capturas está en `docs/ESTADO.md`).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { entrar, gondola, plano, sedeUnica, sesionEnElNavegador, venderEntera, isoDentroDe, conSesion } from "./sembrar";

const ESCALA = [12, 13, 14, 16, 20, 24, 32];
const BOTONES = [32, 40, 48];

const sinPendientesDelDia = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())));
const conDisenoNuevo = (page: Page) => page.addInitScript(() => localStorage.setItem("recabra-diseno-nuevo", "1"));

/** Lo que se mide en la pantalla a la vista. */
function medir(page: Page) {
  return page.evaluate(([escala, botones]) => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && r.bottom > 0 && r.right > 0
        && r.top < innerHeight * 3;
    };
    const nombre = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") || "").split(" ")[0]} «${(el.textContent || "").trim().slice(0, 30)}»`;
    const letra: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      if (el.closest("svg") || !visible(el)) continue;
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent || "").trim())) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (!escala.includes(fs)) letra.push(`${fs}px ${nombre(el)}`);
    }
    const boton: string[] = [];
    for (const b of Array.from(document.querySelectorAll("button, a.btn-principal"))) {
      if (b.closest("svg") || !visible(b)) continue;
      const cs = getComputedStyle(b);
      const borde = cs.borderTopStyle !== "none" && cs.borderTopWidth !== "0px" && !/rgba\(0, 0, 0, 0\)/.test(cs.borderTopColor);
      const fondo = !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      if (!borde && !fondo) continue;
      const h = Math.round(b.getBoundingClientRect().height);
      // Lo que mide más de 56 es una tarjeta que se toca, no un botón.
      if (h <= 56 && !botones.includes(h)) boton.push(`${h}px ${nombre(b)}`);
    }
    const ambar: string[] = [];
    const hsl = (c: string) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a] = m[1].split(",").map((x) => parseFloat(x));
      if (a === 0) return null;
      const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
      if (!d) return null;
      const s = d / (1 - Math.abs(2 * l - 1));
      let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
      h = (h * 60 + 360) % 360;
      return { h, s, l };
    };
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      if (!visible(el) || el.closest(".logo-recabra, canvas")) continue;
      const cs = getComputedStyle(el) as unknown as Record<string, string>;
      for (const p of ["color", "backgroundColor", "borderTopColor", "fill", "stroke"]) {
        const x = hsl(cs[p] || "");
        if (x && x.h >= 36 && x.h <= 56 && x.s > 0.4 && x.l > 0.2 && x.l < 0.85) ambar.push(`${p} ${cs[p]} ${nombre(el)}`);
      }
    }
    return { letra: letra.slice(0, 12), boton: boton.slice(0, 12), ambar: ambar.slice(0, 12) };
  }, [ESCALA, BOTONES] as const);
}

async function sinFallasDeAxe(page: Page, donde: string) {
  const r = await new AxeBuilder({ page }).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), `${donde}: axe`).toEqual([]);
}

async function sembrar(page: Page, request: APIRequestContext) {
  const admin = await entrar(request, "admin");
  const sede = sedeUnica("SDD");
  const nevera = {
    id: `f-${sede}-NEV-01`, code: "NEV-01", sede, type: "nevera_puertas", label: "Nevera NEV-01",
    cx: 12, cz: 3, rotY: 0, w: 2.07, d: 0.7, h: 2.1, color: "#1e293b", partes: { puertas: 3, division: "puertas" },
  };
  await plano(request, admin, sede, [gondola(sede, "GON-01", 3), gondola(sede, "GON-02", 7), nevera]);
  await venderEntera(request, admin, sede, `${sede}-GON-01`, { proveedor: "Bebidas del Norte (ejemplo)", valor: 1_200_000 });
  await venderEntera(request, admin, sede, `${sede}-NEV-01-PU1`, { proveedor: "Lácteos Andinos (ejemplo)", valor: 600_000 });
  const r = await request.post("/api/contratos/vender", {
    headers: conSesion(admin),
    data: {
      sede, proveedor: "Galletas La Abuela (ejemplo)", correo: "compras@ejemplo.co", marca: "Galletas (ejemplo)", tipo: "reserva", caduca: isoDentroDe(3),
      desde: isoDentroDe(0), hasta: isoDentroDe(60), lineas: [{ espacio: `${sede}-GON-02`, valor: 900_000, modo_precio: "total", valor_tecleado: 900_000 }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
  await sesionEnElNavegador(page, admin, sede);
  await sinPendientesDelDia(page);
  return sede;
}

const PANTALLAS = ["/", "/hoy", "/indicadores", "/contratos", "/plano/caras", "/montajes", "/plano", "/plano/muebles", "/planes"];

test("con el interruptor encendido: letra, botones, colores y axe del sistema de diseño en cada pestaña", async ({ page, request }) => {
  test.setTimeout(240_000);
  await sembrar(page, request);
  await conDisenoNuevo(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const ruta of [...PANTALLAS, "ajustes"]) {
    if (ruta === "ajustes") {
      await page.goto("/hoy");
      await page.locator("[data-configuracion]").click();
      await expect(page.locator(".ajustes")).toBeVisible();
    } else {
      await page.goto(ruta);
    }
    await expect(page.locator("html")).toHaveAttribute("data-diseno", "nuevo");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    const m = await medir(page);
    expect(m.letra, `${ruta}: letra fuera de las 7 medidas`).toEqual([]);
    expect(m.boton, `${ruta}: botón fuera de 32, 40 y 48`).toEqual([]);
    expect(m.ambar, `${ruta}: ámbar, oro u ocre`).toEqual([]);
    await sinFallasDeAxe(page, ruta);
  }
});

test("con el interruptor encendido nada se desborda de 1024 a 1920 ni a 390", async ({ page, request }) => {
  test.setTimeout(240_000);
  await sembrar(page, request);
  await conDisenoNuevo(page);
  for (const [w, h] of [[1024, 768], [1920, 1080], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const ruta of PANTALLAS) {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      const fuera = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(fuera, `${ruta} a ${w}: se desborda ${fuera}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("con el interruptor apagado el sistema de diseño no aplica", async ({ page, request }) => {
  await sembrar(page, request);
  await page.goto("/indicadores");
  await expect(page.locator(".menu-lateral")).toBeVisible();
  expect(await page.locator("html").getAttribute("data-diseno")).toBeNull();
  const letra = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(letra).not.toContain("IBM Plex Sans");
  // Y la portada tampoco, aunque el interruptor esté encendido en este navegador.
  await conDisenoNuevo(page);
  await page.evaluate(() => localStorage.removeItem("retail-auth-v1"));
  await page.goto("/politica-datos");
  expect(await page.locator("html").getAttribute("data-diseno")).toBeNull();
});
