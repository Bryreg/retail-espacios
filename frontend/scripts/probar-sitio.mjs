/**
 * Pruebas del SITIO PÚBLICO servido como HTML (`scripts/sitio/`).
 *   npm run probar:sitio
 *
 * Lo que tiene que valer para que Google y los asistentes de IA (que en su
 * mayoría NO ejecutan JavaScript) encuentren, lean y citen la página:
 *
 *  1. **El contenido está en el HTML.** La portada y cada página de contenido
 *     llegan dibujadas: su `<h1>`, su texto y sus enlaces, sin ejecutar nada.
 *  2. **Cada página es una.** Título, descripción y canonical propios y
 *     distintos; `lang="es-CO"`; Open Graph.
 *  3. **Datos estructurados válidos** (JSON-LD): se parsean, traen lo que cada
 *     tipo exige y no inventan nada — sin precio configurado no hay oferta
 *     paga; sin video no hay `VideoObject`.
 *  4. **Rastreo coherente.** El sitemap, `llms.txt`, `robots.txt` y el mapa del
 *     servidor nombran las mismas páginas, y todas existen.
 *  5. **Una sola variable para la dirección** (`SITIO_URL`): cambiarla cambia
 *     TODO lo que la nombra.
 *  6. **Español neutro** en todo lo público, sin `[COMPLETAR]` salvo los
 *     legales del pie.
 *  7. **La CSP de siempre:** ni un script en línea que se ejecute, ni un
 *     recurso de afuera.
 *
 * Corre SIN build: genera el sitio en una carpeta temporal, sobre una
 * plantilla mínima, con el mismo código que usa `vite build`. Si además hay un
 * `dist/` construido, le pasa las mismas comprobaciones a ése.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { configDelSitio, precioEntero, sitioNormalizado, SITIO_URL_POR_DEFECTO } from "./sitio/config.mjs";
import * as E from "./sitio/estructurados.mjs";
import { BOTS_DE_BUSQUEDA_IA, BOTS_DE_ENTRENAMIENTO, generarSitio, portadaEnMarkdown, segundosDe } from "./sitio/generar.mjs";
import { ancla, enLinea, partirCabecera, plano, renderizar } from "./sitio/md.mjs";
import { CERRADAS_EN_ROBOTS, CONTENIDOS, RUTAS_DE_LA_APP } from "./sitio/rutas.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");

let hechas = 0;
const pendientes = [];
const prueba = (n, fn) => {
  pendientes.push(async () => {
    try { await fn(); hechas++; console.log("  ok   " + n); }
    catch (e) { console.error("  FALLA " + n + "\n         " + (e.message || e).split("\n").join("\n         ")); process.exitCode = 1; }
  });
};
const titulo = (t) => pendientes.push(async () => console.log("\n" + t));

const PLANTILLA = `<!doctype html>
<html lang="es-CO">
  <head>
    <meta charset="UTF-8" />
    <title>plantilla</title>
    <script type="module" crossorigin src="/assets/index-PRUEBA.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/vendor-PRUEBA.js">
    <link rel="stylesheet" crossorigin href="/assets/index-PRUEBA.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

const temporales = [];
/** Genera el sitio en una carpeta nueva. `publica`: de dónde sale si hay video. */
async function generar(env = {}, extra = {}) {
  const carpeta = mkdtempSync(join(tmpdir(), "recabra-probar-sitio-"));
  temporales.push(carpeta);
  const dist = join(carpeta, "dist");
  mkdirSync(join(dist, "assets"), { recursive: true });
  writeFileSync(join(dist, "index.html"), PLANTILLA);
  const avisos = [];
  const publica = extra.publica || join(carpeta, "public-vacia");
  const r = await generarSitio({ raiz, dist, env, publica, registro: (l) => avisos.push(l), ...extra });
  const leer = (rel) => readFileSync(join(dist, rel), "utf8");
  return { ...r, dist, leer, avisos, existe: (rel) => existsSync(join(dist, rel)) };
}

const VOSEO = /\b(vos|tocá|elegí|dibujás|marcás|vendés|podés|tenés|querés|sabés|usá|mirá|hacé|pasá|deslizá|pellizcá|arrastrá|escribí|andá|fijate|avisale|recabrá|empezá|sumá|probalo|abrí|entrá|cargá|revisá|comenzá)\b/gi;
const USTED = /\b(usted|ustedes|recabre|empiece|comience|escríbanos|puede probarlo|tendrá dentro)\b/gi;
const REGIONAL = /\b(plata|acá|recién|al toque)\b/gi;

const sinEtiquetas = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
const metas = (html) => ({
  titulo: (/<title>([^<]*)<\/title>/.exec(html) || [])[1],
  descripcion: (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1],
  canonical: (/<link rel="canonical" href="([^"]*)"/.exec(html) || [])[1],
  robots: (/<meta name="robots" content="([^"]*)"/.exec(html) || [])[1],
  ogUrl: (/<meta property="og:url" content="([^"]*)"/.exec(html) || [])[1],
  ogTitulo: (/<meta property="og:title" content="([^"]*)"/.exec(html) || [])[1],
  ogImagen: (/<meta property="og:image" content="([^"]*)"/.exec(html) || [])[1],
});
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const tipos = (doc) => (doc["@graph"] || []).map((n) => n["@type"]);
const nodo = (doc, tipo) => (doc["@graph"] || []).find((n) => n["@type"] === tipo);

/** Las comprobaciones que valen para cualquier `dist` generado. */
function revisarSitio(s, rotulo, sitio) {
  const mapa = JSON.parse(s.leer("publico/rutas.json"));
  const rutas = ["/", ...Object.keys(mapa.publicas)];
  const html = (ruta) => s.leer(ruta === "/" ? "index.html" : mapa.publicas[ruta]);

  prueba(`${rotulo}: la portada y ${rutas.length - 1} páginas, cada una con su contenido en el HTML`, () => {
    assert.ok(rutas.length >= 6, "faltan páginas públicas");
    for (const ruta of rutas) {
      const h = html(ruta);
      assert.match(h, /^<!doctype html>\n<html lang="es-CO"/, `${ruta}: no declara lang="es-CO"`);
      assert.equal((h.match(/<h1[\s>]/g) || []).length, 1, `${ruta}: tiene que haber exactamente un <h1>`);
      const texto = sinEtiquetas(h).replace(/\s+/g, " ");
      assert.ok(texto.length > 1500, `${ruta}: trae muy poco texto (${texto.length} caracteres): ¿llegó dibujada?`);
      assert.ok(/<main[\s>]/.test(h) && /<footer[\s>]/.test(h), `${ruta}: sin <main> o sin pie`);
    }
    // Una frase de cada fuente, tal como quedó en el HTML (sin ejecutar nada).
    assert.ok(sinEtiquetas(html("/")).includes("Todo lo que se exhibe en tu supermercado, en un solo plano."));
    assert.ok(sinEtiquetas(html("/que-es-recabra")).includes("RECABRA es un sistema en línea con el que administras y vendes"));
    assert.ok(sinEtiquetas(html("/como-funciona")).includes("Paso 6 · Montaje con foto y verificación"));
    assert.ok(sinEtiquetas(html("/guia/espacios-de-exhibicion-en-supermercados")).includes("Tres formas de vender un espacio"));
    assert.ok(sinEtiquetas(html("/glosario")).includes("Planometría"));
    assert.ok(sinEtiquetas(html("/preguntas-frecuentes")).includes("¿El proveedor necesita una cuenta?"));
    assert.ok(sinEtiquetas(html("/precios")).includes("Qué incluye el plan gratis"));
  });

  prueba(`${rotulo}: título, descripción y canonical propios y distintos`, () => {
    const vistos = { titulo: new Set(), descripcion: new Set(), canonical: new Set() };
    for (const ruta of rutas) {
      const m = metas(html(ruta));
      assert.ok(m.titulo && m.titulo.length >= 15 && m.titulo.length <= 80, `${ruta}: título fuera de medida: ${m.titulo}`);
      assert.ok(m.descripcion && m.descripcion.length >= 70 && m.descripcion.length <= 200, `${ruta}: descripción fuera de medida (${(m.descripcion || "").length})`);
      assert.equal(m.canonical, sitio + ruta, `${ruta}: canonical`);
      assert.equal(m.ogUrl, sitio + ruta, `${ruta}: og:url`);
      assert.equal(m.ogImagen, sitio + "/og-recabra.png", `${ruta}: og:image`);
      assert.ok(m.ogTitulo, `${ruta}: sin og:title`);
      assert.match(m.robots, /^index, follow/, `${ruta}: robots`);
      for (const k of Object.keys(vistos)) {
        assert.ok(!vistos[k].has(m[k]), `${ruta}: ${k} repetido: ${m[k]}`);
        vistos[k].add(m[k]);
      }
    }
  });

  prueba(`${rotulo}: los datos estructurados se parsean, son válidos y traen lo que cada página necesita`, () => {
    const esperados = {
      "/": ["Organization", "WebSite", "SoftwareApplication", "WebPage"],
      "/que-es-recabra": ["SoftwareApplication", "BreadcrumbList", "Article"],
      "/como-funciona": ["HowTo", "BreadcrumbList", "Article"],
      "/guia/espacios-de-exhibicion-en-supermercados": ["Article", "BreadcrumbList"],
      "/glosario": ["DefinedTermSet", "BreadcrumbList"],
      "/preguntas-frecuentes": ["FAQPage", "BreadcrumbList"],
      "/precios": ["SoftwareApplication", "FAQPage", "BreadcrumbList"],
    };
    for (const ruta of rutas) {
      const docs = jsonLd(html(ruta));
      assert.equal(docs.length, 1, `${ruta}: un solo bloque JSON-LD`);
      const problemas = E.validar(docs[0], sitio);
      assert.deepEqual(problemas, [], `${ruta}: ${problemas.join(" · ")}`);
      const t = tipos(docs[0]);
      for (const tipo of ["Organization", "WebSite", "WebPage", ...(esperados[ruta] || [])]) {
        assert.ok(t.includes(tipo), `${ruta}: falta ${tipo} (trae ${t.join(", ")})`);
      }
      assert.ok(!JSON.stringify(docs[0]).includes("aggregateRating") && !JSON.stringify(docs[0]).includes('"review"'),
        `${ruta}: hay una reseña o un puntaje, y no hay ninguno que citar`);
    }
    // Lo citable sale del texto de la página, no se escribe dos veces.
    const faq = nodo(jsonLd(html("/preguntas-frecuentes"))[0], "FAQPage");
    assert.ok(faq.mainEntity.length >= 20, `el FAQ trae ${faq.mainEntity.length} preguntas`);
    const cuerpoFaq = sinEtiquetas(html("/preguntas-frecuentes")).replace(/\s+/g, " ");
    for (const q of faq.mainEntity) {
      assert.ok(cuerpoFaq.includes(q.name), `la pregunta «${q.name}» está en el JSON-LD y no en la página`);
      assert.ok(q.acceptedAnswer.text.length > 40, `respuesta muy corta: ${q.name}`);
      assert.ok(cuerpoFaq.includes(q.acceptedAnswer.text.slice(0, 60)), `la respuesta de «${q.name}» no es la de la página`);
    }
    const como = nodo(jsonLd(html("/como-funciona"))[0], "HowTo");
    assert.equal(como.step.length, 7, "son siete pasos");
    como.step.forEach((p, i) => assert.equal(p.position, i + 1));
    const glos = nodo(jsonLd(html("/glosario"))[0], "DefinedTermSet");
    assert.ok(glos.hasDefinedTerm.length >= 30, `el glosario trae ${glos.hasDefinedTerm.length} términos`);
    for (const t of glos.hasDefinedTerm) assert.ok(html("/glosario").includes(`id="${t.url.split("#")[1]}"`), `el término ${t.name} no tiene su ancla`);
    const migas = nodo(jsonLd(html("/guia/espacios-de-exhibicion-en-supermercados"))[0], "BreadcrumbList");
    assert.deepEqual(migas.itemListElement.map((x) => x.name), ["Inicio", "Guías", "Guía: espacios de exhibición"]);
  });

  prueba(`${rotulo}: ni un script en línea que se ejecute, ni un recurso de afuera (la CSP de siempre)`, () => {
    for (const archivo of ["index.html", "publico/app.html", "publico/404.html", ...Object.values(mapa.publicas)]) {
      const h = s.leer(archivo);
      const enLinea_ = [...h.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].filter((m) => !m[1].includes("application/ld+json"));
      assert.equal(enLinea_.length, 0, `${archivo}: <script> en línea (la CSP lo bloquea)`);
      assert.ok(!/\son(click|load|error|change|submit)\s*=/.test(h), `${archivo}: manejador de evento en línea`);
      for (const m of h.matchAll(/<(?:script|img|iframe|source|video|audio|track|embed|object)[^>]*\s(?:src|data)="(https?:)?\/\/[^"]*"/g)) {
        assert.fail(`${archivo}: recurso externo: ${m[0].slice(0, 90)}`);
      }
      for (const m of h.matchAll(/<link[^>]*rel="(?:stylesheet|preload|modulepreload|icon)"[^>]*href="(https?:)?\/\/[^"]*"/g)) {
        assert.fail(`${archivo}: hoja o precarga externa: ${m[0].slice(0, 90)}`);
      }
      assert.ok(!/fonts\.googleapis|googletagmanager|google-analytics|gtag\(|facebook\.net|hotjar|clarity\.ms/.test(h),
        `${archivo}: un script de terceros (la política de datos no lo contempla)`);
    }
  });

  prueba(`${rotulo}: la portada llega dibujada y lista para hidratar; el cascarón de la app, vacío`, () => {
    const p = s.leer("index.html");
    assert.match(p, /<html lang="es-CO" class="lp-activa" data-lp-tema="oscuro" data-pagina="portada">/);
    assert.match(p, /<div id="root"><div class="lp"/, "la raíz no trae la portada dibujada");
    assert.match(p, /<section class="hero" id="top"><div class="wrap"><p class="eti">[^<]*<\/p><h1>Todo lo que se exhibe/, "el titular tiene que llegar visible, sin esperar al script");
    const arranque = p.indexOf("/assets/arranque-");
    assert.ok(arranque > 0 && arranque < p.indexOf('rel="stylesheet"'), "el arranque va antes que los estilos, en el <head>");
    assert.ok(/<script src="\/assets\/arranque-[0-9a-f]{8}\.js"><\/script>/.test(p), "el arranque no es un script propio con hash");
    assert.ok(p.includes('<script type="module" crossorigin src="/assets/index-') , "la portada perdió el script de la aplicación");
    assert.ok(p.includes("<noscript><style>.lp .tienda{height:auto!important}.lp .tienda .stage{display:none!important}"), "sin JavaScript quedaría la caja vacía del plano");
    assert.ok(s.existe((/\/(assets\/arranque-[0-9a-f]{8}\.js)/.exec(p))[1]));

    const c = s.leer("publico/app.html");
    assert.match(c, /<div id="root"><\/div>/, "el cascarón de la app tiene que llegar vacío");
    assert.ok(!c.includes("Todo lo que se exhibe"), "el cascarón trae la portada");
    assert.ok(!c.includes('rel="canonical"') && !c.includes("application/ld+json") && !c.includes("og:url"));
    assert.ok(!c.includes("arranque-"), "el cascarón no necesita el arranque de la portada");
    assert.ok(c.includes('<script type="module" crossorigin src="/assets/index-'));
    assert.ok(!/<meta name="robots"/.test(c), "el `noindex` de la app lo pone el servidor, ruta por ruta");
  });

  prueba(`${rotulo}: las páginas de contenido no cargan la aplicación`, () => {
    for (const [ruta, archivo] of Object.entries(mapa.publicas)) {
      const h = s.leer(archivo);
      assert.ok(!h.includes('type="module"'), `${ruta} carga el paquete de la app`);
      assert.ok(!h.includes("/assets/index-"), `${ruta} carga los estilos o el script de la app`);
      const css = /<link rel="stylesheet" href="\/(assets\/publico-[0-9a-f]{8}\.css)"/.exec(h);
      assert.ok(css && s.existe(css[1]), `${ruta}: sin su hoja de estilos`);
      assert.match(h, /data-pagina="contenido"/);
      assert.ok(h.includes('data-cambiar-tema'), `${ruta}: sin botón de tema`);
      assert.ok(h.includes('href="/login#registro"'), `${ruta}: sin llamada a crear la cuenta`);
      assert.ok(h.includes('aria-label="Ruta de navegación"'), `${ruta}: sin migas`);
    }
    const css = s.leer((/\/(assets\/publico-[0-9a-f]{8}\.css)/.exec(s.leer(Object.values(mapa.publicas)[0])))[1]);
    assert.ok(css.length < 80_000, `la hoja de lo público pesa ${css.length} bytes`);
    assert.ok(!/@import/.test(css) && !/url\(\s*["']?https?:/.test(css), "la hoja baja algo de afuera");
  });

  prueba(`${rotulo}: ningún enlace interno roto`, () => {
    const anclasDeLaPortada = new Set([...s.leer("index.html").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    const raizDeDist = new Set(["robots.txt", "sitemap.xml", "llms.txt", "llms-full.txt", "favicon.svg", "og-recabra.png", "apple-touch-icon.png", "icono-512.png"]);
    for (const archivo of ["index.html", "publico/404.html", ...Object.values(mapa.publicas)]) {
      const h = s.leer(archivo);
      const propias = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const m of h.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
        const destino = m[1];
        if (destino.startsWith("mailto:")) continue;
        assert.ok(!/^https?:/.test(destino), `${archivo}: enlace absoluto ${destino} (los internos van relativos)`);
        if (destino.startsWith("#")) {
          assert.ok(propias.has(destino.slice(1)), `${archivo}: el ancla ${destino} no existe en la página`);
          continue;
        }
        const [ruta, fragmento] = destino.split("#");
        const primero = ruta.split("/")[1] || "";
        const existe = ruta === "/" || ruta in mapa.publicas || ruta in mapa.textos || mapa.app.includes(primero)
          || raizDeDist.has(ruta.slice(1)) || ruta.startsWith("/video/");
        assert.ok(existe, `${archivo}: enlace roto a ${destino}`);
        if (ruta === "/" && fragmento) assert.ok(anclasDeLaPortada.has(fragmento), `${archivo}: /#${fragmento} no existe en la portada`);
      }
    }
  });

  prueba(`${rotulo}: el sitemap, llms.txt, robots.txt y el mapa del servidor nombran lo mismo`, () => {
    const sitemap = s.leer("sitemap.xml");
    assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.deepEqual(locs, rutas.map((r) => sitio + r), "el sitemap y las rutas públicas no coinciden");
    // La política sigue siendo un borrador con [COMPLETAR]: se puede leer, pero no se anuncia.
    assert.ok(!sitemap.includes("politica-datos") && !s.leer("llms.txt").includes("politica-datos"));
    assert.equal((sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length, rutas.length, "cada página pública lleva su lastmod");
    assert.equal((sitemap.match(/<url>/g) || []).length, (sitemap.match(/<\/url>/g) || []).length);

    assert.deepEqual([...mapa.app].sort(), [...RUTAS_DE_LA_APP].sort(), "el mapa y RUTAS_DE_LA_APP no coinciden");
    assert.equal(mapa.sitio, sitio);
    for (const rel of [mapa.portada, mapa.cascaron, mapa.no_encontrada, ...Object.values(mapa.publicas), ...Object.values(mapa.textos)]) {
      assert.ok(s.existe(rel), `el mapa nombra ${rel}, que no existe`);
    }
    for (const ruta of Object.keys(mapa.publicas)) {
      assert.ok(!RUTAS_DE_LA_APP.includes(ruta.split("/")[1]), `${ruta} choca con una ruta de la app`);
      assert.ok(`${ruta}.md` in mapa.textos, `${ruta}: falta su versión en Markdown`);
    }

    const robots = s.leer("robots.txt");
    assert.ok(robots.includes(`Sitemap: ${sitio}/sitemap.xml`));
    assert.match(robots, /User-agent: \*\nAllow: \/\n/);
    for (const r of CERRADAS_EN_ROBOTS) assert.ok(robots.includes(`Disallow: ${r}`), `robots no cierra ${r}`);
    assert.ok(!/Disallow: \/login/.test(robots), "/login tiene que poder leerse para que valga su noindex");
    for (const ruta of rutas) assert.ok(!CERRADAS_EN_ROBOTS.some((c) => ruta.startsWith(c)), `robots cierra una página pública: ${ruta}`);
    for (const b of [...BOTS_DE_BUSQUEDA_IA, ...BOTS_DE_ENTRENAMIENTO]) assert.ok(robots.includes(`User-agent: ${b}\n`), `robots no nombra a ${b}`);
    for (const b of ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot"]) assert.ok(BOTS_DE_BUSQUEDA_IA.includes(b));
    for (const b of ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"]) assert.ok(BOTS_DE_ENTRENAMIENTO.includes(b));
    // El grupo de los que buscan y responden: permitidos, sea cual sea la decisión sobre el entrenamiento.
    const grupoBusqueda = robots.slice(robots.indexOf("User-agent: OAI-SearchBot"), robots.indexOf("User-agent: GPTBot"));
    assert.match(grupoBusqueda, /\nAllow: \/\n/);
    assert.ok(!/\nDisallow: \/\n/.test(grupoBusqueda), "los buscadores de IA quedaron cerrados");

    const llms = s.leer("llms.txt");
    assert.match(llms, /^# RECABRA\n\n> RECABRA es un sistema en línea/, "llms.txt: título y resumen (llmstxt.org)");
    assert.ok(llms.includes("\n## Páginas\n") && llms.includes("\n## Opcional\n"));
    const enlaces = [...llms.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)(?:: (.+))?$/gm)];
    const deMarkdown = enlaces.map((m) => m[2]).filter((u) => u.endsWith(".md"));
    assert.deepEqual(deMarkdown.sort(), Object.keys(mapa.textos).map((t) => sitio + t).sort(), "llms.txt y las versiones en Markdown no coinciden");
    for (const m of enlaces) assert.ok(m[2].startsWith(sitio + "/"), `llms.txt enlaza fuera del sitio: ${m[2]}`);

    const completo = s.leer("llms-full.txt");
    for (const ruta of Object.keys(mapa.publicas)) {
      const md = s.leer(mapa.textos[`${ruta}.md`]);
      const h1 = /^# (.+)$/m.exec(md)[1];
      assert.ok(completo.includes(`# ${h1}\n`), `llms-full.txt no trae «${h1}»`);
      assert.ok(md.includes(`Dirección: ${sitio}${ruta}`), `${ruta}.md no dice su dirección`);
      assert.ok(!/\]\(\/[a-z]/.test(md), `${ruta}.md tiene enlaces relativos: fuera del sitio no llevan a nada`);
    }
    assert.ok(completo.includes("Lo que alquilas a proveedores y lo que surtes tú") && completo.includes("## Con qué lo resuelve"), "llms-full.txt no trae la portada");
    assert.ok(completo.includes("Vende cada espacio"));
  });

  prueba(`${rotulo}: español neutro en todo lo público, y sin [COMPLETAR] fuera del pie legal`, () => {
    const textos = [
      ["index.html", sinEtiquetas(s.leer("index.html"))],
      ["publico/404.html", sinEtiquetas(s.leer("publico/404.html"))],
      ...Object.values(mapa.publicas).map((a) => [a, sinEtiquetas(s.leer(a))]),
      ...Object.values(mapa.textos).map((a) => [a, s.leer(a)]),
      ["llms.txt", s.leer("llms.txt")], ["llms-full.txt", s.leer("llms-full.txt")],
    ];
    for (const [archivo, texto] of textos) {
      for (const [que, patron] of [["voseo", VOSEO], ["«usted»", USTED], ["un regionalismo", REGIONAL]]) {
        const m = texto.match(patron);
        assert.equal(m, null, `${archivo}: ${que}: ${(m || []).join(", ")}`);
      }
    }
    // Los metadatos y los datos estructurados también son texto público.
    for (const ruta of rutas) {
      const h = html(ruta);
      const m = metas(h);
      const cabeza = [m.titulo, m.descripcion, (/og:description" content="([^"]*)"/.exec(h) || [])[1], JSON.stringify(jsonLd(h))].join(" ");
      assert.equal(cabeza.match(VOSEO), null, `${ruta}: voseo en los metadatos`);
      assert.equal(cabeza.match(USTED), null, `${ruta}: «usted» en los metadatos`);
    }
    for (const archivo of [...Object.values(mapa.publicas), ...Object.values(mapa.textos), "llms.txt", "llms-full.txt", "publico/404.html"]) {
      const cuerpo = s.leer(archivo).split('<footer class="pie">')[0];
      assert.ok(!cuerpo.includes("[COMPLETAR"), `${archivo}: un [COMPLETAR] a la vista fuera del pie legal`);
      assert.ok(!cuerpo.includes("{{"), `${archivo}: un marcador sin resolver`);
    }
  });

  prueba(`${rotulo}: la página de «no existe» sirve para algo y no se indexa`, () => {
    const h = s.leer("publico/404.html");
    assert.match(metas(h).robots, /noindex/);
    assert.ok(!h.includes('rel="canonical"'));
    assert.ok(h.includes("Esta página no existe"));
    for (const ruta of Object.keys(mapa.publicas)) assert.ok(h.includes(`href="${ruta}"`), `el 404 no enlaza ${ruta}`);
    assert.ok(h.includes('href="/"') && h.includes('href="/login"'));
  });

  return { mapa, html, rutas };
}

/* ══════════════════════════════════════════════════════════════════════════ */

titulo("sitio · piezas");

prueba("la configuración: valores por defecto prudentes y nada inventado", () => {
  const c = configDelSitio({}, "");
  assert.equal(c.sitio, SITIO_URL_POR_DEFECTO);
  assert.equal(c.precio, null);
  assert.equal(c.precioTexto, "");
  assert.equal(c.hayVideo, false);
  assert.equal(c.entrenamientoIA, "permitir");
  assert.equal(sitioNormalizado("https://www.recabra.example/"), "https://www.recabra.example");
  assert.equal(sitioNormalizado("recabra.example"), SITIO_URL_POR_DEFECTO, "sin https:// no es una dirección");
  assert.equal(sitioNormalizado("https://x.example/ruta"), SITIO_URL_POR_DEFECTO, "con ruta no es la dirección del sitio");
  assert.equal(precioEntero("250000"), 250000);
  assert.equal(precioEntero("$ 250.000"), 250000);
  for (const malo of ["", "gratis", "0", "250", "250.000,50", "1,5 M", "-250000"]) assert.equal(precioEntero(malo), null, malo);
  const con = configDelSitio({ PLAN_PRECIO_COP: "1800000", PLAN_PRECIO_UNIDAD: "sede_mes", ROBOTS_IA_ENTRENAMIENTO: "bloquear" }, "");
  assert.equal(con.precioTexto, "$ 1.800.000", "los montos van completos");
  assert.equal(con.precioUnidad, "al mes por sede");
  assert.equal(configDelSitio({ PLAN_PRECIO_COP: "1800000" }, "").precioUnidad, "al mes por supermercado", "la unidad por defecto, la de la app");
  assert.equal(configDelSitio({ PLAN_PRECIO_COP: "1800000", PLAN_PRECIO_UNIDAD: "cualquiera" }, "").precioUnidad, "al mes por supermercado");
  assert.equal(configDelSitio({ PRECIO_PLAN_PAGO: "1800000" }, "").precio, null, "el precio sale sólo de PLAN_PRECIO_COP, la variable de la app");
  assert.equal(con.entrenamientoIA, "bloquear");
  assert.equal(configDelSitio({ PLAN_PRECIO_UNIDAD: "sede_mes" }, "").precioUnidad, "", "sin precio no hay unidad que mostrar");
  // El descuento por cantidad de sedes (decisión del dueño, 2026-11-23): las
  // mismas tres variables de la app, y sólo cobrando por sede.
  const porSede = { PLAN_PRECIO_COP: "490000", PLAN_PRECIO_UNIDAD: "sede_mes", PLAN_DESCUENTO_DESDE_SEDE: "6", PLAN_DESCUENTO_PCT: "20", PLAN_COTIZAR_MAS_DE_SEDES: "10" };
  assert.equal(configDelSitio(porSede, "").precioDetalle,
    "Con 6 sedes o más, cada sede cuesta $ 392.000 al mes (20 % menos). Con más de 10 sedes, el valor se cotiza.");
  assert.equal(configDelSitio({ ...porSede, PLAN_PRECIO_UNIDAD: "supermercado_mes" }, "").precioDetalle, "", "por supermercado no hay descuento por sede");
  assert.equal(configDelSitio({ ...porSede, PLAN_DESCUENTO_PCT: "120" }, "").precioDetalle, "Con más de 10 sedes, el valor se cotiza.", "un porcentaje imposible no se publica");
  assert.equal(configDelSitio({ ...porSede, PLAN_PRECIO_COP: "" }, "").precioDetalle, "", "sin precio no hay descuento que mostrar");
});

prueba("el markdown: lo que las páginas usan, y nada de HTML colado", () => {
  assert.equal(ancla("¿Qué es RECABRA?"), "que-es-recabra");
  assert.equal(enLinea("a **b** *c* `d` [e](/f)"), 'a <strong>b</strong> <em>c</em> <code>d</code> <a href="/f">e</a>');
  assert.equal(enLinea("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(enLinea("[x](javascript:alert(1))"), '<a href="#">x</a>)', "un enlace que no es del sitio ni http(s) no se arma");
  assert.equal(plano("a **b** `c` [d](/e)"), "a b c d");
  const r = renderizar("Uno.\n\n## Título\n\n- a\n- b\n\n1. x\n2. y\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> cita\n\n### ¿Pregunta?\n\nRespuesta **corta**.\n\n## Título\n");
  assert.ok(r.html.includes('<h2 id="titulo">Título</h2>') && r.html.includes('<h2 id="titulo-2">Título</h2>'), "los id no se repiten");
  assert.ok(r.html.includes("<ul><li>a</li><li>b</li></ul>") && r.html.includes("<ol><li>x</li><li>y</li></ol>"));
  assert.ok(r.html.includes('<th scope="col">A</th>') && r.html.includes("<td>1</td>"));
  assert.ok(r.html.includes("<blockquote><p>cita</p></blockquote>"));
  assert.deepEqual(E.preguntasDe(r.bloques), [{ pregunta: "¿Pregunta?", respuesta: "Respuesta corta." }]);
  const c = partirCabecera("---\nruta: /x\nh1: Hola\n---\n\nCuerpo");
  assert.deepEqual(c.datos, { ruta: "/x", h1: "Hola" });
  assert.equal(c.cuerpo.trim(), "Cuerpo");
});

prueba("el validador de datos estructurados ve lo que tiene que ver", () => {
  const c = configDelSitio({}, "");
  const bueno = E.grafo([E.organizacion(c), E.sitioWeb(c), E.aplicacion(c), E.pagina(c, { ruta: "/", titulo: "t", descripcion: "d" }, true)]);
  assert.deepEqual(E.validar(bueno, c.sitio), []);
  const sinOferta = JSON.parse(JSON.stringify(bueno)); delete sinOferta["@graph"][2].offers;
  assert.ok(E.validar(sinOferta, c.sitio).some((p) => p.includes("offers")));
  const colgado = E.grafo([E.pagina(c, { ruta: "/", titulo: "t", descripcion: "d" }, true)]);
  assert.ok(E.validar(colgado, c.sitio).some((p) => p.includes("referencia")), "una referencia a un @id que no está en la página");
  const afuera = JSON.parse(JSON.stringify(bueno)); afuera["@graph"][0].url = "https://otro.example/";
  assert.ok(E.validar(afuera, c.sitio).some((p) => p.includes("fuera del sitio")));
  assert.equal(segundosDe("PT2M10S"), 130);
  assert.equal(segundosDe("dos minutos"), 0);
});

prueba("toda ruta de la aplicación está en la lista que el servidor no contesta con 404", () => {
  const modulos = readFileSync(join(raiz, "src", "modulos.ts"), "utf8");
  const app = readFileSync(join(raiz, "src", "App.tsx"), "utf8");
  const bloque = /RUTA_DE[^=]*=\s*\{([\s\S]*?)\};/.exec(modulos)[1];
  const usadas = new Set(["login"]);
  for (const m of bloque.matchAll(/"(\/[a-z0-9/-]*)"/g)) if (m[1] !== "/") usadas.add(m[1].split("/")[1]);
  for (const m of app.matchAll(/path="(\/[a-zA-Z0-9/:*-]*)"/g)) { const p = m[1].split("/")[1]; if (p && p !== "*") usadas.add(p); }
  for (const m of app.matchAll(/pathname === "(\/[a-z0-9-]+)"/g)) usadas.add(m[1].slice(1));
  assert.ok(usadas.size >= 8, "no se encontraron las rutas: cambió la forma de modulos.ts o de App.tsx");
  const faltan = [...usadas].filter((u) => !RUTAS_DE_LA_APP.includes(u));
  assert.deepEqual(faltan, [], `rutas de la app que recibirían un 404: ${faltan.join(", ")} (agregalas en scripts/sitio/rutas.mjs)`);
  assert.equal(CONTENIDOS.length, 6);
});

prueba("la aplicación hidrata la portada sólo cuando es lo que va a mostrar", () => {
  const main = readFileSync(join(raiz, "src", "main.tsx"), "utf8");
  const app = readFileSync(join(raiz, "src", "App.tsx"), "utf8");
  assert.match(main, /if \(portadaServida && muestraLaPortada\(\)\) \{[\s\S]*?hydrateRoot\(raiz, arbol\)/);
  assert.match(main, /raiz\.textContent = ""/, "si no le toca, la portada servida se descarta antes de montar la app");
  const guarda = /export function muestraLaPortada\(\): boolean \{([\s\S]*?)\n\}/.exec(app)[1];
  for (const pieza of ["TOKEN_GUIA", "TOKEN_MONTAJE", "useAuthStore.getState().token", '"montar"', "/politica-datos", "/terminos"]) {
    assert.ok(guarda.includes(pieza), `muestraLaPortada() dejó de mirar ${pieza}: hidrataría la portada encima de otra pantalla`);
  }
  // El arranque esconde la portada servida con las mismas condiciones, antes del primer pintado.
  const arranque = readFileSync(join(aqui, "sitio", "arranque.js"), "utf8");
  assert.ok(arranque.includes('"retail-auth-v1"') && /\(t\|montar\|montaje\|guia\)=/.test(arranque) && arranque.includes("sin-portada"));
  assert.ok(readFileSync(join(raiz, "src", "index.css"), "utf8").includes("html.sin-portada #root > .lp { display: none; }"));
  assert.ok(!/\b(const|let|=>|`)/.test(arranque.replace(/\/\*[\s\S]*?\*\//g, "")), "el arranque es ES5: no pasa por ningún empaquetador");
});

/* ── sin ninguna variable: lo que sale por defecto ───────────────────────── */

titulo("sitio · por defecto (sin ninguna variable del build)");
const base = await generar({});
const B = revisarSitio(base, "por defecto", SITIO_URL_POR_DEFECTO);

prueba("por defecto: plan gratis publicado, ningún precio inventado, ningún video", () => {
  const app = nodo(jsonLd(B.html("/"))[0], "SoftwareApplication");
  assert.equal(app.offers.length, 1, "sin PLAN_PRECIO_COP sólo se publica la oferta gratis");
  assert.equal(app.offers[0].price, "0");
  assert.equal(app.offers[0].priceCurrency, "COP");
  for (const ruta of B.rutas) {
    const h = B.html(ruta);
    assert.ok(!h.includes("<video"), `${ruta}: <video> sin archivos`);
    assert.ok(!JSON.stringify(jsonLd(h)).includes("VideoObject"), `${ruta}: VideoObject sin video`);
  }
  assert.ok(!base.leer("sitemap.xml").includes("video:"), "el sitemap nombra un video que no está");
  assert.ok(sinEtiquetas(B.html("/")).includes("El valor se informa al pedir la activación"));
  assert.ok(sinEtiquetas(B.html("/precios")).includes("El valor del plan pago se informa al pedir la activación."));
  assert.ok(base.leer("llms.txt").includes("El valor del plan pago se informa al pedir la activación."));
  assert.ok(!base.leer("index.html").includes("google-site-verification") && !base.leer("index.html").includes("msvalidate"));
  assert.match(base.leer("robots.txt"), /entrenar modelos: permitidos[\s\S]*User-agent: GPTBot[\s\S]*\nAllow: \/\n/);
  assert.deepEqual(base.avisos.filter((a) => a.includes("aviso")), []);
});

prueba("lo que incluye cada plan (2026-11-26): los planogramas son del pago y, apagada, no se dice que el plan trae la integración", () => {
  for (const ruta of B.rutas) {
    const t = sinEtiquetas(B.html(ruta));
    assert.ok(!/todo menos (los )?contratos/i.test(t), `${ruta}: dice que el gratis es «todo menos contratos»`);
    assert.ok(!/integraci[oó]n con el ERP/i.test(t), `${ruta}: nombra la integración con el ERP apagada`);
    assert.ok(!t.includes("{{"), `${ruta}: quedó una marca sin reemplazar`);
  }
  const precios = sinEtiquetas(B.html("/precios")).replace(/\s+/g, " ");
  assert.ok(precios.includes("El plan pago hace falta para registrar contratos y reservas y para armar planogramas."), "precios: el plan pago");
  assert.ok(!/Qué incluye el plan gratis[\s\S]*planograma[\s\S]*Cuándo hace falta el plan pago/.test(precios), "precios: los planogramas siguen en el gratis");
  // La conexión con Siesa o con el ERP se anuncia siempre (2026-12-01, decisión
  // del dueño), pero como algo que se activa a pedido: el conector Siesa está
  // apagado y sin probar con datos reales.
  const faq = sinEtiquetas(B.html("/preguntas-frecuentes")).replace(/\s+/g, " ");
  assert.ok(faq.includes("Sí, con el plan pago y sin costo aparte. Se activa a pedido"), "faq: la conexión, a pedido");
  assert.ok(faq.includes("sólo lee, no escribe nada en Siesa"), "faq: sólo lee");
  assert.ok(!base.leer("llms.txt").includes("todo menos"), "llms.txt");
  const app = nodo(jsonLd(B.html("/"))[0], "SoftwareApplication");
  assert.ok(!app.offers[0].description.includes("Todo menos"));
});

prueba("con la integración encendida en el build, las páginas dicen que el plan pago la trae", async () => {
  const con = await generar({ INTEGRACION_ERP: "1", PLAN_PRECIO_COP: "250000" });
  const mapa = JSON.parse(con.leer("publico/rutas.json"));
  const pagina = (ruta) => sinEtiquetas(con.leer(mapa.publicas[ruta])).replace(/\s+/g, " ");
  const precios = pagina("/precios");
  assert.ok(precios.includes("y trae la integración con el ERP sin costo aparte"), "precios: la frase de arriba");
  assert.ok(precios.includes("Conectar RECABRA con Siesa o con el ERP de tu supermercado, sin costo aparte. Se activa a pedido; la API para otro sistema la conecta el dueño de la cuenta desde Ajustes."), "precios: la lista");
  const faq = pagina("/preguntas-frecuentes");
  assert.ok(faq.includes("Sí, con el plan pago y sin costo aparte."));
  assert.ok(!faq.includes("No tiene integraciones"));
  assert.ok(con.leer("llms.txt").includes("con la integración con el ERP"));
  const app = nodo(jsonLd(con.leer("index.html"))[0], "SoftwareApplication");
  assert.ok(app.offers[1].description.startsWith("Para registrar contratos y reservas y armar planogramas, con la integración con el ERP."));
});

/* El chat de ayuda (2026-12-01): se anuncia sólo con `CHAT_DE_SERVICIO`
   encendido en el build, la misma variable que lo enciende en la app. Apagado
   no existe, y una página que lo anuncia mentiría. */
prueba("el chat de ayuda: apagado no se nombra; encendido, la portada y las páginas lo anuncian", async () => {
  for (const ruta of B.rutas) {
    assert.ok(!/chat de ayuda|botón «Ayuda»/i.test(sinEtiquetas(B.html(ruta))), `${ruta}: anuncia el chat apagado`);
  }
  assert.ok(!/chat/i.test(base.leer("llms.txt")), "llms.txt anuncia el chat apagado");
  const con = await generar({ CHAT_DE_SERVICIO: "1" });
  const mapa = JSON.parse(con.leer("publico/rutas.json"));
  const pagina = (ruta) => sinEtiquetas(con.leer(mapa.publicas[ruta])).replace(/\s+/g, " ");
  const portada = sinEtiquetas(con.leer("index.html")).replace(/\s+/g, " ");
  assert.ok(portada.includes("Chat de ayuda dentro de la app"), "portada: la tarjeta");
  assert.ok(portada.includes("Un archivo por mensaje: un PDF o una imagen de hasta 5 MB."), "portada: el adjunto");
  assert.ok(portada.includes("Si eres el dueño de la cuenta"), "portada: sólo el dueño");
  assert.ok(!/en tiempo real|respuesta inmediata|en menos de \d|24\/7/i.test(portada), "portada: promete tiempos");
  assert.ok(pagina("/preguntas-frecuentes").includes("¿Cómo le escribo a RECABRA si tengo una duda?"), "faq");
  assert.ok(pagina("/glosario").includes("Chat de ayuda"), "glosario");
  assert.ok(con.leer("llms.txt").includes("Chat de ayuda dentro de la aplicación"), "llms.txt");
  const app = nodo(jsonLd(con.leer("index.html"))[0], "SoftwareApplication");
  assert.ok(app.featureList.some((f) => f.startsWith("Chat de ayuda")), "featureList");
  for (const ruta of Object.keys(mapa.publicas)) assert.ok(!con.leer(mapa.publicas[ruta]).includes("{{"), `${ruta}: marca sin reemplazar`);
});

prueba("por defecto: el pie legal conserva los [COMPLETAR] del abogado, y nada más los tiene", () => {
  const pie = base.leer("index.html").split('<footer class="pie">')[1];
  for (const k of ["razón social", "NIT", "ciudad, Colombia", "correo de protección de datos"]) assert.ok(pie.includes(`[COMPLETAR: ${k}]`), k);
  assert.ok(!base.leer("index.html").split('<footer class="pie">')[0].includes("[COMPLETAR"));
});

prueba("generar dos veces da lo mismo (el segundo parte del cascarón, no de la portada ya dibujada)", async () => {
  const antes = base.leer("index.html");
  const cascaron = base.leer("publico/app.html");
  await generarSitio({ raiz, dist: base.dist, env: {}, publica: join(base.dist, "..", "public-vacia"), registro: () => {} });
  assert.equal(base.leer("index.html"), antes);
  assert.equal(base.leer("publico/app.html"), cascaron);
});

prueba("la portada en Markdown trae los títulos y los cuerpos, sin las maquetas", () => {
  const md = portadaEnMarkdown(base.leer("index.html"));
  assert.match(md, /^# Todo lo que se exhibe en tu supermercado, en un solo plano\./);
  for (const t of ["## Lo que pasa cuando los espacios se llevan de memoria", "### Contratos que se vencen solos",
    "## Con qué lo resuelve", "### Vende cada espacio", "### Planifica lo que no alquilas",
    "### Cobra por ventas con los datos de tu sistema (A pedido)", "## Empiezas gratis. Pagas cuando vas a vender.",
    "## Empieza por una sede"]) assert.ok(md.includes(t), t);
  // Los seis casos del hero y lo que RECABRA hace con cada dolor, con su puntuación.
  assert.ok(md.includes("Se vendió por debajo de la tarifa y nadie lo notó.\n\nCon RECABRA: Deja a la vista la diferencia con tu tarifa."));
  assert.ok(md.includes("Con RECABRA: Avisos antes de vencer y «Renovar» con los mismos datos."));
  // Los dibujos de los servicios son decoración: sus cifras de ejemplo no van.
  assert.ok(!md.includes("Bebidas Zafiro") && !md.includes("$ 3.900.000") && !md.includes("<"), "se colaron los dibujos o una etiqueta");
});

/* ── con todas las variables: el dominio propio, el precio, la verificación ─ */

titulo("sitio · con las variables puestas");
const SITIO = "https://www.recabra.example";
const con = await generar({
  SITIO_URL: SITIO + "/",
  PLAN_PRECIO_COP: "250000",
  PLAN_PRECIO_UNIDAD: "supermercado_mes",
  SITIO_CORREO_CONTACTO: "hola@recabra.example",
  SITIO_RAZON_SOCIAL: "Empresa de Prueba S.A.S.",
  SITIO_NIT: "900.000.000-0",
  SITIO_CIUDAD: "Ciudad de Prueba, Colombia",
  SITIO_CORREO_DATOS: "datos@recabra.example",
  GOOGLE_SITE_VERIFICATION: "token-de-google",
  BING_SITE_VERIFICATION: "TOKENDEBING",
  ROBOTS_IA_ENTRENAMIENTO: "bloquear",
});
const C = revisarSitio(con, "con variables", SITIO);

prueba("SITIO_URL es la única variable de la dirección: no queda ni un rastro de la de antes", () => {
  const archivos = ["index.html", "publico/app.html", "publico/404.html", "sitemap.xml", "robots.txt", "llms.txt", "llms-full.txt",
    "publico/rutas.json", ...Object.values(C.mapa.publicas), ...Object.values(C.mapa.textos)];
  for (const a of archivos) assert.ok(!con.leer(a).includes("retail-espacios.onrender.com"), `${a} nombra la dirección vieja`);
  assert.ok(con.leer("index.html").includes(`<link rel="canonical" href="${SITIO}/"`));
});

prueba("el precio sale de la variable, completo, y recién entonces se publica la oferta paga", () => {
  const portada = sinEtiquetas(con.leer("index.html")).replace(/\s+/g, " ");
  assert.ok(portada.includes("$ 250.000") && portada.includes("al mes por supermercado"));
  assert.ok(!portada.includes("El valor se informa al pedir la activación"));
  assert.ok(sinEtiquetas(C.html("/precios")).includes("El plan pago cuesta $ 250.000 al mes por supermercado."));
  assert.ok(sinEtiquetas(C.html("/preguntas-frecuentes")).includes("El plan pago cuesta $ 250.000 al mes por supermercado."));
  assert.ok(con.leer("llms.txt").includes("$ 250.000"));
  for (const ruta of ["/", "/precios", "/que-es-recabra"]) {
    const app = nodo(jsonLd(C.html(ruta))[0], "SoftwareApplication");
    assert.deepEqual(app.offers.map((o) => [o.name, o.price, o.priceCurrency]), [["Plan gratis", "0", "COP"], ["Plan pago", "250000", "COP"]]);
  }
  assert.ok(!/250 ?mil|0[.,]25 ?M|250K/i.test(con.leer("llms-full.txt")), "los montos van completos");
});

prueba("el contacto y el pie legal salen de las variables: no queda un [COMPLETAR]", () => {
  const p = con.leer("index.html");
  assert.ok(!p.includes("[COMPLETAR"), "quedó un [COMPLETAR] con todas las variables puestas");
  for (const t of ["Empresa de Prueba S.A.S.", "900.000.000-0", "Ciudad de Prueba, Colombia", 'href="mailto:datos@recabra.example"', 'href="mailto:hola@recabra.example"']) assert.ok(p.includes(t), t);
  assert.ok(C.html("/glosario").includes("Empresa de Prueba S.A.S."), "el pie de las páginas de contenido es el de la portada");
  const org = nodo(jsonLd(p)[0], "Organization");
  assert.equal(org.legalName, "Empresa de Prueba S.A.S.");
  assert.equal(org.email, "hola@recabra.example");
});

prueba("la verificación de Google y de Bing va sólo en la portada", () => {
  const p = con.leer("index.html");
  assert.ok(p.includes('<meta name="google-site-verification" content="token-de-google" />'));
  assert.ok(p.includes('<meta name="msvalidate.01" content="TOKENDEBING" />'));
  for (const a of ["publico/app.html", ...Object.values(C.mapa.publicas)]) assert.ok(!con.leer(a).includes("site-verification"), a);
});

prueba("ROBOTS_IA_ENTRENAMIENTO=bloquear cierra a los que entrenan y deja a los que buscan", () => {
  const robots = con.leer("robots.txt");
  const entrenamiento = robots.slice(robots.indexOf("User-agent: GPTBot"));
  assert.match(entrenamiento, /User-agent: ClaudeBot\n[\s\S]*?\nDisallow: \/\n/);
  assert.ok(!/\nAllow: \/\n/.test(entrenamiento.slice(0, entrenamiento.indexOf("Sitemap:"))));
  const busqueda = robots.slice(robots.indexOf("User-agent: OAI-SearchBot"), robots.indexOf("User-agent: GPTBot"));
  assert.match(busqueda, /\nAllow: \/\n/);
});

/* ── el pago en línea con Wompi (2026-11-25), en los dos modos ──────────── */

titulo("sitio · el pago en línea (Wompi)");
const POR_SEDE = { PLAN_PRECIO_COP: "490000", PLAN_PRECIO_UNIDAD: "sede_mes", PLAN_DESCUENTO_DESDE_SEDE: "6", PLAN_DESCUENTO_PCT: "20", PLAN_COTIZAR_MAS_DE_SEDES: "10" };
const EN_LINEA = { ...POR_SEDE, PLAN_PRECIO_EN_LINEA_COP: "507000", WOMPI_PUBLIC_KEY: "pub_prod_LLAVEDEPRODUCCION" };

prueba("la configuración: el pago en línea sólo con el precio en línea y una llave pública", () => {
  assert.equal(configDelSitio(EN_LINEA, "").precioEnLinea, 507000);
  assert.equal(configDelSitio({ ...EN_LINEA, WOMPI_PUBLIC_KEY: "" }, "").precioEnLinea, null, "sin llave, apagado");
  assert.equal(configDelSitio({ ...EN_LINEA, WOMPI_PUBLIC_KEY: "pub_test_LLAVE" }, "").precioEnLinea, null,
    "con llaves de PRUEBA la página pública sigue como siempre");
  assert.equal(configDelSitio({ ...EN_LINEA, WOMPI_PUBLIC_KEY: "prv_prod_X" }, "").precioEnLinea, null, "una llave privada no es la pública");
  assert.equal(configDelSitio({ ...EN_LINEA, PLAN_PRECIO_EN_LINEA_COP: "" }, "").precioEnLinea, null);
  assert.equal(configDelSitio({ ...EN_LINEA, PLAN_PRECIO_EN_LINEA_COP: "480000" }, "").precioEnLinea, null, "menor que el de transferencia: no");
  assert.equal(configDelSitio({ ...EN_LINEA, PLAN_PRECIO_COP: "" }, "").precioEnLinea, null);
  assert.equal(configDelSitio(EN_LINEA, "").precioDetalle,
    "Con 6 sedes o más, 20 % menos en las dos formas de pago: cada sede cuesta $ 405.600 en línea o $ 392.000 por transferencia. Con más de 10 sedes, el valor se cotiza.");
  assert.equal(configDelSitio(POR_SEDE, "").precioDetalle,
    "Con 6 sedes o más, cada sede cuesta $ 392.000 al mes (20 % menos). Con más de 10 sedes, el valor se cotiza.", "apagado, la frase de siempre");
});

const sinWompi = await generar({ ...EN_LINEA, WOMPI_PUBLIC_KEY: "pub_test_LLAVEDEPRUEBA" });
const W0 = revisarSitio(sinWompi, "apagado", SITIO_URL_POR_DEFECTO);
const conWompi = await generar(EN_LINEA);
const W1 = revisarSitio(conWompi, "con el pago en línea", SITIO_URL_POR_DEFECTO);
const llano = (h) => sinEtiquetas(h).replace(/\s+/g, " ");

prueba("apagado (con llaves de PRUEBA): un precio, sólo transferencia y «sin pasarela», como siempre", () => {
  const portada = llano(sinWompi.leer("index.html"));
  assert.ok(portada.includes("No se usa pasarela de pagos y no te pedimos datos de tarjeta."));
  assert.ok(!/en línea|Wompi|507\.000/.test(portada));
  const precios = llano(W0.html("/precios"));
  assert.ok(precios.includes("Pagas por transferencia bancaria contra cuenta de cobro. No se usa pasarela de pagos ni te pedimos datos de tarjeta."));
  assert.ok(precios.includes("El plan pago cuesta $ 490.000 al mes por sede."));
  assert.ok(!/Wompi|en línea/.test(precios));
  assert.equal(metas(W0.html("/precios")).descripcion.endsWith("Pagas por transferencia, sin tarjeta."), true);
  assert.ok(llano(W0.html("/preguntas-frecuentes")).includes("RECABRA no usa pasarela de pagos y no te pide datos de tarjeta."));
  assert.ok(llano(W0.html("/que-es-recabra")).includes("No les cobra a los proveedores ni usa pasarela de pagos"));
  const app = nodo(jsonLd(sinWompi.leer("index.html"))[0], "SoftwareApplication");
  assert.equal(app.offers[1].price, "490000");
});

prueba("encendido: los dos precios en la portada y en las páginas, y ninguna dice «sin pasarela»", () => {
  const portada = llano(conWompi.leer("index.html"));
  assert.ok(portada.includes("$ 507.000") && portada.includes("O $ 490.000 por transferencia, con descuento."), "la portada no dice los dos precios");
  assert.ok(portada.includes("Los datos de la tarjeta los escribes en Wompi: RECABRA no los recibe ni los guarda."));
  for (const ruta of ["/", "/precios", "/preguntas-frecuentes", "/que-es-recabra"]) {
    const t = llano(ruta === "/" ? conWompi.leer("index.html") : W1.html(ruta));
    assert.ok(!/pasarela|recargo/i.test(t), `${ruta} todavía dice «pasarela» o habla de recargo`);
  }
  const precios = llano(W1.html("/precios"));
  assert.ok(precios.includes("El plan pago cuesta $ 507.000 al mes por sede pagando en línea, con tarjeta, PSE o Bancolombia, o $ 490.000 al mes por sede por transferencia, con descuento."));
  assert.ok(precios.includes("cada sede cuesta $ 405.600 en línea o $ 392.000 por transferencia"));
  assert.ok(precios.includes("Los datos de la tarjeta los escribes en Wompi, no en RECABRA"));
  assert.equal(metas(W1.html("/precios")).descripcion.endsWith("Pagas en línea o por transferencia, con descuento."), true);
  assert.ok(llano(W1.html("/preguntas-frecuentes")).includes("En línea, con tarjeta, PSE o Bancolombia, por medio de Wompi"));
  assert.ok(conWompi.leer("llms.txt").includes("$ 507.000"));
  const app = nodo(jsonLd(conWompi.leer("index.html"))[0], "SoftwareApplication");
  assert.deepEqual(app.offers.map((o) => [o.name, o.price]), [["Plan gratis", "0"], ["Plan pago", "507000"]]);
  assert.ok(!conWompi.leer("index.html").includes("pub_prod_"), "la llave no tiene por qué ir en la página");
});

/* ── el video ────────────────────────────────────────────────────────────── */

titulo("sitio · el video");

function carpetaConVideo(archivos) {
  const carpeta = mkdtempSync(join(tmpdir(), "recabra-probar-video-"));
  temporales.push(carpeta);
  mkdirSync(join(carpeta, "video"), { recursive: true });
  for (const a of archivos) writeFileSync(join(carpeta, "video", a), "contenido de prueba");
  return carpeta;
}
const TODOS = ["recabra-como-funciona.mp4", "recabra-como-funciona.webm", "recabra-como-funciona.jpg", "recabra-como-funciona.es.vtt"];
const videoDePrueba = join(mkdtempSync(join(tmpdir(), "recabra-probar-datos-")), "video.ts");
temporales.push(dirname(videoDePrueba));
writeFileSync(videoDePrueba, `
export const VIDEO = {
  titulo: "Cómo funciona RECABRA",
  descripcion: "Recorrido de prueba por el plano, el contrato y el montaje.",
  duracion: "PT2M10S", fecha: "2026-12-01",
  transcripcion: ["Primero se dibuja el plano de la sede.", "Después se registra el contrato sobre el mueble."],
  ancho: 1280, alto: 720,
};
export const RUTAS_DEL_VIDEO = {
  mp4: "/video/recabra-como-funciona.mp4", webm: "/video/recabra-como-funciona.webm",
  poster: "/video/recabra-como-funciona.jpg", vtt: "/video/recabra-como-funciona.es.vtt",
  posterCelular: "/video/recabra-como-funciona-celular.jpg",
};
`);

// Un `video.ts` sin completar (sin fecha ni transcripción), como estaba antes de
// que llegara el video: las pruebas de lo que falta no dependen del de verdad.
const videoSinCompletar = join(dirname(videoDePrueba), "video-sin-completar.ts");
writeFileSync(videoSinCompletar, `
export const VIDEO = { titulo: "Cómo funciona RECABRA", descripcion: "Recorrido de prueba.", duracion: "", fecha: "", transcripcion: [], ancho: 1280, alto: 720 };
export const RUTAS_DEL_VIDEO = {
  mp4: "/video/recabra-como-funciona.mp4", webm: "/video/recabra-como-funciona.webm",
  poster: "/video/recabra-como-funciona.jpg", vtt: "/video/recabra-como-funciona.es.vtt",
  posterCelular: "/video/recabra-como-funciona-celular.jpg",
};
`);

const conVideo = await generar({}, { publica: carpetaConVideo(TODOS), moduloDelVideo: videoDePrueba });
prueba("con los archivos y los datos: la sección, la transcripción, el VideoObject y el sitemap", () => {
  for (const archivo of ["index.html", "publico/como-funciona.html"]) {
    const h = conVideo.leer(archivo);
    const v = /<video[^>]*>[\s\S]*?<\/video>/.exec(h);
    assert.ok(v, `${archivo}: sin <video>`);
    assert.match(v[0], /<video controls="" playsinline="" preload="none" poster="\/video\/recabra-como-funciona\.jpg" width="1280" height="720"/i);
    assert.ok(!/autoplay/i.test(v[0]), "sin autoplay");
    assert.ok(v[0].indexOf('type="video/webm"') < v[0].indexOf('type="video/mp4"'), "el webm se ofrece primero");
    assert.match(v[0], /<track kind="captions" src="\/video\/recabra-como-funciona\.es\.vtt" srcLang="es" label="Español" default=""/i);
    assert.ok(h.includes("<details") && h.includes("Transcripción del video"));
    assert.ok(h.includes("Primero se dibuja el plano de la sede.") && h.includes("Después se registra el contrato sobre el mueble."),
      `${archivo}: la transcripción no está entera en el HTML`);
    const obj = nodo(jsonLd(h)[0], "VideoObject");
    assert.ok(obj, `${archivo}: sin VideoObject`);
    assert.equal(obj.name, "Cómo funciona RECABRA");
    assert.equal(obj.contentUrl, SITIO_URL_POR_DEFECTO + "/video/recabra-como-funciona.mp4");
    assert.deepEqual(obj.thumbnailUrl, [SITIO_URL_POR_DEFECTO + "/video/recabra-como-funciona.jpg"]);
    assert.equal(obj.uploadDate, "2026-12-01");
    assert.equal(obj.duration, "PT2M10S");
    assert.equal(obj.transcript, "Primero se dibuja el plano de la sede. Después se registra el contrato sobre el mueble.");
    assert.deepEqual(E.validar(jsonLd(h)[0], SITIO_URL_POR_DEFECTO), []);
  }
  assert.ok(conVideo.leer("index.html").includes("Qué resuelve RECABRA, en un minuto"));
  const sitemap = conVideo.leer("sitemap.xml");
  assert.ok(sitemap.includes('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"'));
  assert.equal((sitemap.match(/<video:video>/g) || []).length, 2, "la portada y /como-funciona");
  assert.ok(sitemap.includes("<video:duration>130</video:duration>") && sitemap.includes("<video:publication_date>2026-12-01</video:publication_date>"));
  assert.equal(JSON.parse(conVideo.leer("publico/rutas.json")).video, true);
  // Las demás páginas no lo llevan.
  assert.ok(!conVideo.leer("publico/glosario.html").includes("<video"));
});

const soloMp4 = await generar({}, { publica: carpetaConVideo(["recabra-como-funciona.mp4", "recabra-como-funciona.jpg"]), moduloDelVideo: videoDePrueba });
prueba("sólo con el .mp4 y el póster: se publica, sin webm ni subtítulos", () => {
  const v = /<video[^>]*>[\s\S]*?<\/video>/.exec(soloMp4.leer("index.html"))[0];
  assert.ok(v.includes('type="video/mp4"') && !v.includes("video/webm") && !v.includes("<track"));
});

prueba("el póster del celular (sin letras) sólo se anuncia si su archivo está (dibujo 2026-12-09)", () => {
  for (const a of ["index.html", "publico/como-funciona.html"]) {
    const v = /<video[^>]*>/.exec(conVideo.leer(a))[0];
    assert.ok(!v.includes("data-poster-celular"), `${a}: anuncia un póster de celular que no está`);
  }
});
const conPosterCelular = await generar({}, { publica: carpetaConVideo([...TODOS, "recabra-como-funciona-celular.jpg"]), moduloDelVideo: videoDePrueba });
prueba("con el póster del celular: el <video> lo anuncia y el póster de siempre sigue siendo el del HTML", () => {
  for (const a of ["index.html", "publico/como-funciona.html"]) {
    const v = /<video[^>]*>/.exec(conPosterCelular.leer(a))[0];
    assert.match(v, /poster="\/video\/recabra-como-funciona\.jpg"/);
    assert.match(v, /data-poster-celular="\/video\/recabra-como-funciona-celular\.jpg"/);
  }
  assert.deepEqual(nodo(jsonLd(conPosterCelular.leer("index.html"))[0], "VideoObject").thumbnailUrl,
    [SITIO_URL_POR_DEFECTO + "/video/recabra-como-funciona.jpg"], "a los buscadores va el póster de siempre");
});

for (const [caso, archivos] of [["sin el .mp4", TODOS.filter((a) => !a.endsWith(".mp4"))], ["sin el póster", TODOS.filter((a) => !a.endsWith(".jpg"))], ["sin nada", []]]) {
  const s = await generar({}, { publica: carpetaConVideo(archivos), moduloDelVideo: videoDePrueba });
  prueba(`${caso}: ni la sección, ni el VideoObject, ni el sitemap (el PR se puede publicar antes del video)`, () => {
    for (const a of ["index.html", "publico/como-funciona.html"]) {
      const h = s.leer(a);
      assert.ok(!h.includes("<video") && !h.includes("Transcripción del video"), `${a}: se dibujó el video`);
      assert.ok(!JSON.stringify(jsonLd(h)).includes("VideoObject"), `${a}: VideoObject sin video`);
      assert.ok(!h.includes("<!--VIDEO-->") && !h.includes("{{VIDEO}}"), `${a}: quedó el marcador`);
    }
    assert.ok(!s.leer("index.html").includes("Qué resuelve RECABRA, en un minuto"));
    assert.ok(!s.leer("sitemap.xml").includes("video:"));
    assert.ok(!s.leer("llms-full.txt").includes("{{VIDEO}}"));
    assert.equal(JSON.parse(s.leer("publico/rutas.json")).video, false);
  });
}

const sinFecha = await generar({}, { publica: carpetaConVideo(TODOS), moduloDelVideo: videoSinCompletar });
prueba("con los archivos pero sin completar `video.ts`: la sección sí, el VideoObject no, y el build avisa", () => {
  const h = sinFecha.leer("index.html");
  assert.ok(h.includes("<video"), "con los archivos, la sección se dibuja");
  assert.ok(!JSON.stringify(jsonLd(h)).includes("VideoObject"), "sin fecha no hay uploadDate, que Google exige");
  assert.ok(!sinFecha.leer("sitemap.xml").includes("video:"));
  assert.ok(sinFecha.avisos.some((a) => a.includes("fecha")), "el build tiene que avisar que falta la fecha");
  assert.ok(sinFecha.avisos.some((a) => a.includes("transcripción")), "y que falta la transcripción");
});

prueba("las páginas de contenido tienen el menú del celular, con la página actual marcada (dibujo 2026-12-08)", () => {
  const h = base.leer("publico/glosario.html");
  const menu = /<details class="rail__menu" data-menu>[\s\S]*?<\/details>/.exec(h);
  assert.ok(menu, "falta el menú del celular");
  for (const t of ['href="/como-funciona"', 'href="/precios"', "Ya tengo cuenta", "data-cambiar-tema"])
    assert.ok(menu[0].includes(t), `el menú no trae ${t}`);
  assert.match(menu[0], /<a href="\/glosario" aria-current="page">/);
});

let mudo = null;
try { await generar({}, { publica: carpetaConVideo(["recabra-como-funciona.mp4", "recabra-como-funciona.jpg"]), moduloDelVideo: videoSinCompletar }); }
catch (e) { mudo = e; }
prueba("el video sin subtítulos ni transcripción: el build se niega a publicarlo", () => {
  assert.ok(mudo && /subtítulos/.test(mudo.message), "un video con voz no se publica sin texto para quien no oye");
});

/* ── el dist construido, si está ─────────────────────────────────────────── */

const distReal = join(raiz, "dist");
if (existsSync(join(distReal, "publico", "rutas.json"))) {
  titulo("sitio · el dist construido");
  const sitioReal = JSON.parse(readFileSync(join(distReal, "publico", "rutas.json"), "utf8")).sitio;
  const real = { dist: distReal, leer: (rel) => readFileSync(join(distReal, rel), "utf8"), existe: (rel) => existsSync(join(distReal, rel)) };
  revisarSitio(real, "dist", sitioReal);
  prueba("dist: los scripts y estilos que el HTML nombra existen", () => {
    for (const archivo of ["index.html", "publico/app.html"]) {
      for (const m of real.leer(archivo).matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)) assert.ok(real.existe(m[1]), `${archivo} nombra ${m[1]}, que no está`);
    }
    for (const a of ["favicon.svg", "og-recabra.png", "apple-touch-icon.png", "icono-512.png"]) assert.ok(real.existe(a), `falta ${a} en dist`);
  });
} else {
  pendientes.push(async () => console.log("\n(sin dist construido: se probó sólo el sitio generado en la carpeta temporal)"));
}

for (const p of pendientes) await p();
for (const t of temporales) rmSync(t, { recursive: true, force: true });
console.log(`\n${hechas} pruebas del sitio público`);
