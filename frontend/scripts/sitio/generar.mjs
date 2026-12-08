/**
 * El sitio público, servido como HTML de verdad.
 *
 * Hasta el 2026-11-23 la portada era `<div id="root"></div>` y la dibujaba el
 * navegador. Google ejecuta JavaScript; la mayoría de los rastreadores de los
 * asistentes de IA (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot…) no: veían
 * una página en blanco. Este paso corre al final del build (`vite.config.ts`,
 * el plugin `sitio-publico`; a mano: `node scripts/sitio/generar.mjs`) y deja
 * en `dist/`:
 *
 *   index.html                  la PORTADA ya dibujada (React en el servidor);
 *                               el navegador la hidrata (`src/main.tsx`)
 *   publico/app.html            el cascarón de la aplicación, vacío, para las
 *                               rutas de adentro
 *   publico/<pagina>.html       cada página de contenido (`src/publico/contenido/`),
 *                               sin React ni el paquete de la app
 *   publico/<pagina>.md         la misma página en Markdown (`/<ruta>.md`)
 *   publico/404.html            la página de «no existe»
 *   publico/rutas.json          el mapa que lee el servidor (`app/sitio_publico.py`)
 *   robots.txt · sitemap.xml · llms.txt · llms-full.txt
 *   assets/publico-<hash>.css · assets/arranque-<hash>.js
 *
 * No usa navegador: `react-dom/server` y el esbuild que ya trae Vite. Corre
 * igual en el Docker de Render y en CI.
 *
 * Todo lo que lleva la dirección del sitio sale de `SITIO_URL` (`config.mjs`).
 */
import { build, transform } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ARCHIVOS_DEL_VIDEO, configDelSitio, paraElNavegador } from "./config.mjs";
import * as E from "./estructurados.mjs";
import { cabeza, documento, fechaLarga, NAVEGACION } from "./marco.mjs";
import { escapar, partirCabecera, renderizar } from "./md.mjs";
import { CERRADAS_EN_ROBOTS, CONTENIDOS, DE_LA_APP_QUE_SE_INDEXAN, RUTAS_DE_LA_APP } from "./rutas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "..", "..");

/** Cuándo se tocó por última vez el TEXTO de la portada. Va al sitemap: se
 *  cambia a mano con el copy, no con cada build (un `lastmod` que cambia solo
 *  le enseña a los buscadores a no creerle). */
export const PORTADA_ACTUALIZADA = "2026-12-02";

export const PORTADA = {
  ruta: "/",
  titulo: "RECABRA — Alquiler de espacios y planogramas de supermercado",
  descripcion: "Todo lo que se exhibe en tu supermercado, en un solo plano: los espacios que alquilas a proveedores y los planogramas de las góndolas de la casa, sede por sede.",
  ogDescripcion: "Dibuja el plano de cada sede, alquila tus espacios a proveedores y planifica las góndolas de la casa. Contratos, vencimientos, montaje con foto y planogramas.",
  actualizada: PORTADA_ACTUALIZADA,
};

const hash8 = (texto) => createHash("sha256").update(texto).digest("hex").slice(0, 8);

/* ── los rastreadores ────────────────────────────────────────────────────────
   Dos familias, y la diferencia importa:
   · los que BUSCAN o RESPONDEN una pregunta de una persona y citan la fuente
     (es justo donde RECABRA quiere aparecer): siempre permitidos;
   · los que juntan texto para ENTRENAR modelos: decisión del dueño
     (`ROBOTS_IA_ENTRENAMIENTO`). Por defecto, permitidos: lo público es
     material comercial sin datos de nadie, y un modelo que leyó la página puede
     nombrar a RECABRA aunque no busque. Cerrar `Google-Extended` además saca el
     sitio de las respuestas de Gemini. */
export const BOTS_DE_BUSQUEDA_IA = [
  "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot",
  "Perplexity-User", "DuckAssistBot", "MistralAI-User", "meta-externalfetcher", "Applebot",
];
export const BOTS_DE_ENTRENAMIENTO = [
  "GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot",
  "meta-externalagent", "Bytespider", "cohere-ai", "Amazonbot",
];

export function robotsTxt(c) {
  const cerradas = CERRADAS_EN_ROBOTS.map((r) => `Disallow: ${r}`).join("\n");
  const grupo = (bots, cuerpo) => bots.map((b) => `User-agent: ${b}`).join("\n") + "\n" + cuerpo;
  return [
    "# RECABRA — robots.txt",
    "# Se genera en el build (frontend/scripts/sitio/generar.mjs). No editar a mano.",
    "#",
    "# Lo público se puede leer. La aplicación (lo que está detrás del ingreso) y la",
    "# API no: no tienen nada para un buscador.",
    "",
    "User-agent: *",
    "Allow: /",
    cerradas,
    "",
    "# Buscadores y asistentes de IA que responden citando la fuente: permitidos.",
    grupo(BOTS_DE_BUSQUEDA_IA, "Allow: /\n" + cerradas),
    "",
    c.entrenamientoIA === "bloquear"
      ? "# Rastreadores que juntan texto para entrenar modelos: cerrados (ROBOTS_IA_ENTRENAMIENTO=bloquear)."
      : "# Rastreadores que juntan texto para entrenar modelos: permitidos (ROBOTS_IA_ENTRENAMIENTO=permitir).",
    grupo(BOTS_DE_ENTRENAMIENTO, c.entrenamientoIA === "bloquear" ? "Disallow: /" : "Allow: /\n" + cerradas),
    "",
    `Sitemap: ${c.sitio}/sitemap.xml`,
    "",
  ].join("\n");
}

/** Los segundos de una duración ISO 8601 («PT2M10S» → 130). */
export function segundosDe(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || "");
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

export function sitemapXml(c, entradas, videoObj) {
  const xml = (t) => escapar(t).replace(/'/g, "&apos;");
  const conVideo = !!videoObj;
  const bloqueVideo = () => {
    if (!videoObj) return "";
    const seg = segundosDe(videoObj.duration);
    return [
      "    <video:video>",
      `      <video:thumbnail_loc>${xml(videoObj.thumbnailUrl[0])}</video:thumbnail_loc>`,
      `      <video:title>${xml(videoObj.name)}</video:title>`,
      `      <video:description>${xml(videoObj.description)}</video:description>`,
      `      <video:content_loc>${xml(videoObj.contentUrl)}</video:content_loc>`,
      seg ? `      <video:duration>${seg}</video:duration>` : "",
      `      <video:publication_date>${xml(videoObj.uploadDate)}</video:publication_date>`,
      "    </video:video>",
    ].filter(Boolean).join("\n") + "\n";
  };
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${conVideo ? ' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"' : ""}>`,
    ...entradas.map((e) =>
      "  <url>\n" +
      `    <loc>${xml(c.sitio + e.ruta)}</loc>\n` +
      (e.actualizada ? `    <lastmod>${e.actualizada}</lastmod>\n` : "") +
      (e.conVideo ? bloqueVideo() : "") +
      "  </url>"),
    "</urlset>",
    "",
  ].join("\n");
}

/* ── la portada en Markdown ──────────────────────────────────────────────────
   Para `llms-full.txt` y `/index.md`. Se saca del HTML ya dibujado, por la
   clase de cada elemento: títulos, bajadas, cuerpos y los seis casos del hero;
   los dibujos de los servicios y sus cifras de ejemplo (que son decoración)
   quedan afuera. */
const sinEtiquetas = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

export function portadaEnMarkdown(html) {
  const cuerpo = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  const salida = [];
  const patron = /<(h1|h2|h3|p|span)((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g;
  let m;
  let rotulo = "";
  while ((m = patron.exec(cuerpo))) {
    const [, etiqueta, atributos, adentro] = m;
    const clase = (/class="([^"]*)"/.exec(atributos) || [])[1] || "";
    const tiene = (c) => clase.split(/\s+/).includes(c);
    /* El rótulo «Con RECABRA» va pegado al texto en el HTML (lo separa el CSS):
       acá se le pone la puntuación que falta. La marca «A pedido» va entre
       paréntesis, al lado de su título. */
    const texto = sinEtiquetas(adentro.replace(/^<span>(Con RECABRA)<\/span>/, "$1: "));
    if (!texto) continue;
    if (etiqueta === "h1") salida.push(`# ${texto}`);
    else if (etiqueta === "h2") salida.push(`## ${texto}`);
    else if (etiqueta === "h3") salida.push(`### ${texto}`);
    else if (etiqueta === "span" && tiene("con__rot")) rotulo = texto + ": ";
    else if (etiqueta === "span" && tiene("ped") && salida.length) salida[salida.length - 1] += ` (${texto})`;
    else if (etiqueta === "p" && ["lead", "body", "frase", "caso__hace", "estado__t", "precio__tag"].some(tiene)) {
      salida.push(rotulo + texto);
      rotulo = "";
    }
  }
  return salida.join("\n\n").replace(/(\n- \*\*[^\n]*)\n\n(?=- \*\*)/g, "$1\n") + "\n";
}

/* ── empaquetar la portada para dibujarla en Node ────────────────────────── */

async function dibujarLaPortada(raiz, publico, moduloDelVideo) {
  const sinCssNiTres = {
    name: "sin-css-ni-tres",
    setup(b) {
      b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: "vacio" }));
      // Sólo para las pruebas: los datos del video de mentira (`probar-sitio.mjs`).
      if (moduloDelVideo) b.onResolve({ filter: /[\\/]video$/ }, () => ({ path: moduloDelVideo }));
      b.onLoad({ filter: /.*/, namespace: "vacio" }, () => ({
        contents: "export default function Vacio(){ return null; }", loader: "js",
      }));
    },
  };
  const landing = join(raiz, "src", "pages", "Landing");
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import { renderToString, renderToStaticMarkup } from "react-dom/server";
        import { createElement } from "react";
        import Landing from ${JSON.stringify(join(landing, "Landing"))};
        import SeccionVideo from ${JSON.stringify(join(landing, "SeccionVideo"))};
        import { VIDEO, RUTAS_DEL_VIDEO } from ${JSON.stringify(join(landing, "video"))};
        export const portada = renderToString(createElement(Landing));
        export const video = renderToStaticMarkup(createElement(SeccionVideo, { id: "video" }));
        export { VIDEO, RUTAS_DEL_VIDEO };
      `,
      resolveDir: raiz,
      loader: "tsx",
    },
    bundle: true, format: "esm", platform: "node", write: false, jsx: "automatic",
    plugins: [sinCssNiTres], logLevel: "silent",
    define: {
      "process.env.NODE_ENV": '"production"',
      __RECABRA_PUBLICO__: JSON.stringify(publico),
    },
    banner: {
      js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
    },
  });
  const carpeta = mkdtempSync(join(tmpdir(), "recabra-sitio-"));
  const archivo = join(carpeta, "portada.mjs");
  writeFileSync(archivo, outputFiles[0].text);
  try {
    return await import(pathToFileURL(archivo).href);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
}

/** Las etiquetas de estilos y scripts que Vite dejó en su `index.html`. */
export function recursosDeVite(plantilla) {
  const cabezaHtml = plantilla.slice(0, plantilla.indexOf("</head>"));
  const etiquetas = [
    ...cabezaHtml.matchAll(/<link\s[^>]*rel="(?:modulepreload|stylesheet)"[^>]*>/g),
    ...cabezaHtml.matchAll(/<script\s[^>]*type="module"[^>]*><\/script>/g),
  ].sort((a, b) => a.index - b.index).map((m) => m[0]);
  // En desarrollo (`vite dev`) el script va en el <body>; en el build, arriba.
  const delCuerpo = [...plantilla.slice(plantilla.indexOf("</head>")).matchAll(/<script\s[^>]*type="module"[^>]*><\/script>/g)].map((m) => m[0]);
  return [...etiquetas, ...delCuerpo];
}

/**
 * Genera el sitio público dentro de `dist`.
 *
 * @param {object} [o]
 * @param {string} [o.raiz]       `frontend/`
 * @param {string} [o.dist]       por defecto `<raiz>/dist`
 * @param {Record<string,string|undefined>} [o.env]
 * @param {string} [o.publica]    la carpeta de donde sale si hay video (por defecto `<raiz>/public`)
 * @param {string} [o.moduloDelVideo]  sólo pruebas: otro `video.ts` en lugar del de la portada
 * @param {(l: string) => void} [o.registro]
 */
export async function generarSitio(o = {}) {
  const raiz = o.raiz || RAIZ;
  const dist = o.dist || join(raiz, "dist");
  const registro = o.registro || ((l) => console.log(l));
  const c = configDelSitio(o.env || process.env, o.publica || join(raiz, "public"));
  const publico = paraElNavegador(c);
  const escribir = (rel, contenido) => {
    const destino = join(dist, rel);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, contenido);
  };

  /* 1 · la plantilla: lo que Vite construyó. Si este paso ya corrió, la
     portada está dibujada en `index.html` y el cascarón limpio quedó en
     `publico/app.html`: se parte de ése. */
  const cascaronPrevio = join(dist, "publico", "app.html");
  const plantilla = readFileSync(existsSync(cascaronPrevio) ? cascaronPrevio : join(dist, "index.html"), "utf8");
  if (!/<div id="root">\s*<\/div>/.test(plantilla)) {
    throw new Error("sitio público: la plantilla no trae `<div id=\"root\"></div>` vacío; ¿corrió `vite build`?");
  }
  const vite = recursosDeVite(plantilla);
  if (!vite.some((t) => t.startsWith("<script"))) {
    throw new Error("sitio público: la plantilla no trae el script de la aplicación");
  }

  /* 2 · la portada, dibujada */
  const ssr = await dibujarLaPortada(raiz, publico, o.moduloDelVideo);
  /* El logo: el símbolo y el nombre, los dos `<svg>` seguidos (`Marca`, `Landing.tsx`). */
  const marca = (/<svg class="mark__glyph"[\s\S]*?<\/svg>\s*<svg class="mark__letras"[\s\S]*?<\/svg>/.exec(ssr.portada) || [""])[0];
  const pieCrudo = (/<footer class="pie">[\s\S]*?<\/footer>/.exec(ssr.portada) || [""])[0];
  if (!marca || !pieCrudo) throw new Error("sitio público: la portada dibujada no trae la marca o el pie");
  /* El pie de las páginas de contenido es el de la portada: las anclas pasan
     a ser de la portada (`/#que-hace`) y el año es el del build. */
  const pie = pieCrudo
    .replace(/(<a\b[^>]*\shref=")#/g, "$1/#")
    .replace(/© (?:<!-- -->)?\d{4}(?:<!-- -->)?/, `© ${new Date().getFullYear()}`)
    .replace(/<!-- -->/g, "");

  /* 3 · estilos y arranque propios de lo público */
  const css = await build({
    entryPoints: [join(raiz, "src", "publico", "publico.css")],
    bundle: true, minify: true, write: false, logLevel: "silent",
    target: ["chrome90", "firefox90", "safari14", "edge90"],
  });
  const cssTexto = css.outputFiles[0].text;
  const cssRuta = `assets/publico-${hash8(cssTexto)}.css`;
  escribir(cssRuta, cssTexto);
  const arranque = (await transform(readFileSync(join(raiz, "scripts", "sitio", "arranque.js"), "utf8"), { minify: true, target: "es5" })).code;
  const arranqueRuta = `assets/arranque-${hash8(arranque)}.js`;
  escribir(arranqueRuta, arranque);
  const scriptDeArranque = `<script src="/${arranqueRuta}"></script>`;

  /* 4 · el video (si está entregado) */
  const videoObj = E.video(c, ssr.VIDEO, ssr.RUTAS_DEL_VIDEO);
  if (c.hayVideo && !videoObj) {
    registro("  aviso: los archivos del video están, pero falta `fecha` en Landing/video.ts: no se publica el VideoObject");
  }
  // Un video con voz no se publica mudo para quien no oye: tiene que llegar con
  // subtítulos (`.vtt`) o con la transcripción escrita en Landing/video.ts.
  if (c.hayVideo && !c.video.vtt && !ssr.VIDEO.transcripcion.length) {
    throw new Error("El video está, pero no tiene subtítulos (.vtt) ni transcripción (Landing/video.ts): no se publica así.");
  }
  if (c.hayVideo && !ssr.VIDEO.transcripcion.length) {
    registro("  aviso: el video no tiene transcripción (Landing/video.ts)");
  }

  /* 5 · las páginas de contenido */
  const frasePlanPago = c.precioEnLinea
    // Con el pago en línea (2026-11-25): los dos precios, como descuento por
    // transferencia y nunca como recargo.
    ? `El plan pago cuesta ${c.precioEnLineaTexto} ${c.precioUnidad} pagando en línea, con tarjeta, PSE o Bancolombia, ` +
      `o ${c.precioTexto} ${c.precioUnidad} por transferencia, con descuento.${c.precioDetalle ? " " + c.precioDetalle : ""}`
    : c.precio
      ? `El plan pago cuesta ${c.precioTexto}${c.precioUnidad ? " " + c.precioUnidad : ""}.${c.precioDetalle ? " " + c.precioDetalle : ""}`
      : "El valor del plan pago se informa al pedir la activación.";
  /* `{{EN_LINEA|con el pago en línea|sin él}}`: lo que cambia de una página
     cuando el pago en línea está encendido. Apagado, el texto de siempre. */
  /* `{{INTEGRACION|con la API de integración|sin ella}}` (2026-11-26): la
     integración con el ERP se nombra sólo con `INTEGRACION_ERP` encendido en
     el build; apagada no existe y la página no la promete. */
  /* `{{CHAT|con el chat de ayuda|sin él}}` (2026-12-01): el chat de ayuda
     dentro de la app se anuncia sólo con `CHAT_DE_SERVICIO` encendido en el
     build; apagado, no existe y la página no lo promete. */
  const segunElPago = (texto) =>
    texto.replace(/\{\{EN_LINEA\|([^|}]*)\|([^}]*)\}\}/g, (_, con, sin) => (c.precioEnLinea ? con : sin))
      .replace(/\{\{INTEGRACION\|([^|}]*)\|([^}]*)\}\}/g, (_, con, sin) => (c.integracion ? con : sin))
      .replace(/\{\{CHAT\|([^|}]*)\|([^}]*)\}\}/g, (_, con, sin) => (c.chat ? con : sin));
  const fraseContacto = c.correoContacto
    ? `Para cadenas con varias sedes, o para cualquier duda sobre el pago, el correo es [${c.correoContacto}](mailto:${c.correoContacto}).`
    : "";
  const paginas = CONTENIDOS.map((archivo) => {
    const fuente = readFileSync(join(raiz, "src", "publico", "contenido", archivo), "utf8");
    const partes = partirCabecera(fuente);
    const cuerpo = partes.cuerpo;
    const datos = Object.fromEntries(Object.entries(partes.datos).map(([k, v]) => [k, typeof v === "string" ? segunElPago(v) : v]));
    for (const k of ["ruta", "titulo", "h1", "descripcion", "actualizada", "tipo"]) {
      if (!datos[k]) throw new Error(`sitio público: a ${archivo} le falta «${k}» en la cabecera`);
    }
    const md = segunElPago(cuerpo)
      .replace(/\{\{PLAN_PAGO_FRASE\}\}/g, frasePlanPago)
      .replace(/ ?\{\{CONTACTO_FRASE\}\}/g, fraseContacto ? " " + fraseContacto : "")
      .replace(/^\{\{VIDEO\}\}\n\n?/m, c.hayVideo ? "{{VIDEO}}\n\n" : "");
    if (/\{\{(?!VIDEO\}\})/.test(md)) throw new Error(`sitio público: ${archivo} tiene un marcador sin resolver`);
    return { ...datos, archivo, md, ...renderizar(md) };
  });
  const rutasVistas = new Set();
  for (const p of paginas) {
    if (!/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(p.ruta)) throw new Error(`sitio público: ruta inválida «${p.ruta}»`);
    if (rutasVistas.has(p.ruta)) throw new Error(`sitio público: ruta repetida «${p.ruta}»`);
    if (RUTAS_DE_LA_APP.includes(p.ruta.split("/")[1])) throw new Error(`sitio público: «${p.ruta}» choca con una ruta de la aplicación`);
    rutasVistas.add(p.ruta);
  }

  const base = [E.organizacion(c), E.sitioWeb(c)];
  const recursosDeContenido = `${scriptDeArranque}\n    <link rel="stylesheet" href="/${cssRuta}" />`;
  const estructurados = {};
  const publicas = {};
  const textos = {};

  for (const p of paginas) {
    const conApp = p.tipo === "precios" || p.ruta === "/que-es-recabra";
    const conVideo = p.ruta === "/como-funciona" && !!videoObj;
    const nodos = [
      ...base,
      conApp ? E.aplicacion(c) : null,
      E.pagina(c, p, conApp),
      E.migas(c, p),
      p.tipo === "faq" || p.tipo === "precios" ? E.faq(c, p, p.bloques) : null,
      p.tipo === "pasos" ? E.comoSeHace(c, p, p.bloques) : null,
      p.tipo === "glosario" ? E.glosario(c, p, p.bloques) : null,
      p.tipo === "articulo" || p.tipo === "pasos" ? E.articulo(c, p) : null,
      conVideo ? videoObj : null,
    ];
    const grafo = E.grafo(nodos);
    estructurados[p.ruta] = grafo;
    const slug = p.ruta.slice(1).replace(/\//g, "--");
    const html = documento({
      cabeza: cabeza({
        c, titulo: p.titulo, descripcion: p.descripcion, ruta: p.ruta,
        tipo: p.tipo === "articulo" || p.tipo === "pasos" ? "article" : "website",
        recursos: recursosDeContenido, jsonLd: E.comoScript(grafo), markdown: `${p.ruta}.md`,
      }),
      p,
      html: p.html.replace("<!--VIDEO-->", c.hayVideo ? ssr.video : ""),
      titulos: p.bloques.filter((b) => b.tipo === "titulo" && b.nivel === 2),
      paginas, marca, pie,
    });
    escribir(`publico/${slug}.html`, html);
    publicas[p.ruta] = `publico/${slug}.html`;
    const enMd = `# ${p.h1}\n\n> ${p.descripcion}\n\nDirección: ${c.sitio}${p.ruta} · Actualizada el ${fechaLarga(p.actualizada)}\n\n` +
      p.md.replace(/^\{\{VIDEO\}\}\n\n?/m, "").replace(/\]\(\/(?!\/)/g, `](${c.sitio}/`).trim() + "\n";
    escribir(`publico/${slug}.md`, enMd);
    textos[`${p.ruta}.md`] = `publico/${slug}.md`;
    p.enMd = enMd;
  }

  /* 6 · la portada */
  const grafoPortada = E.grafo([...base, E.aplicacion(c), E.pagina(c, PORTADA, true), videoObj]);
  estructurados["/"] = grafoPortada;
  /* Sin JavaScript el plano no se dibuja: se quita su caja vacía y los seis
     casos quedan como lista, que es lo que cuentan. */
  const sinScript = `<noscript><style>.lp .tienda{height:auto!important}.lp .tienda .stage{display:none!important}.lp .casos{position:static!important;display:grid!important;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}.lp .caso{position:static!important;width:auto!important}</style></noscript>`;
  const portadaHtml = `<!doctype html>
<html lang="es-CO" class="lp-activa" data-lp-tema="oscuro" data-pagina="portada">
  <head>
${cabeza({
    c, titulo: PORTADA.titulo, descripcion: PORTADA.descripcion, ogDescripcion: PORTADA.ogDescripcion,
    ruta: "/", verificar: true, markdown: "/index.md",
    recursos: [scriptDeArranque, ...vite].join("\n    "),
    extra: sinScript, jsonLd: E.comoScript(grafoPortada),
  })}
  </head>
  <body>
    <div id="root">${ssr.portada}</div>
  </body>
</html>
`;
  const portadaMd = `# RECABRA\n\n> ${PORTADA.descripcion}\n\nDirección: ${c.sitio}/ · Actualizada el ${fechaLarga(PORTADA.actualizada)}\n\n` +
    portadaEnMarkdown(ssr.portada).replace(/^# .*\n\n/, "") ;
  escribir("publico/index.md", portadaMd);
  textos["/index.md"] = "publico/index.md";

  /* 7 · el cascarón de la aplicación: lo de siempre, vacío y sin la portada */
  const cascaron = `<!doctype html>
<html lang="es">
  <head>
${cabeza({
    c, titulo: "RECABRA", ruta: null,
    descripcion: "RECABRA lleva el alquiler de los espacios de exhibición de un supermercado, sede por sede.",
    recursos: vite.join("\n    "),
  }).replace(/\n\s*<meta name="robots"[^>]*>/, "")}
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

  /* 8 · «no existe» */
  const noExiste = documento({
    cabeza: cabeza({
      c, titulo: "Esta página no existe — RECABRA", ruta: null, indexar: false,
      descripcion: "La dirección que se abrió no corresponde a ninguna página de RECABRA.",
      recursos: recursosDeContenido,
    }),
    p: { ruta: "/404", h1: "Esta página no existe", miga: "No existe", clase: "doc--404" },
    html: [
      '<p>La dirección que abriste no corresponde a ninguna página de RECABRA. Puede que el enlace esté incompleto o que la página haya cambiado de lugar.</p>',
      '<p>Estas son las páginas que sí existen:</p>',
      "<ul>",
      '<li><a href="/">Inicio</a>: qué es RECABRA, en una página.</li>',
      ...paginas.map((p) => `<li><a href="${p.ruta}">${escapar(p.miga || p.h1)}</a>: ${escapar(p.descripcion)}</li>`),
      "</ul>",
      '<p>Si ya tienes una cuenta, <a href="/login">entra desde aquí</a>.</p>',
    ].join("\n"),
    titulos: [], paginas: [], marca, pie, sinLlamada: true,
  });

  /* 9 · validar antes de escribir nada que se sirva */
  const problemas = [];
  for (const [ruta, g] of Object.entries(estructurados)) {
    E.validar(g, c.sitio).forEach((x) => problemas.push(`${ruta}: ${x}`));
  }
  if (problemas.length) throw new Error("sitio público: datos estructurados inválidos\n  " + problemas.join("\n  "));

  escribir("publico/app.html", cascaron);
  escribir("publico/404.html", noExiste);
  escribir("index.html", portadaHtml);

  /* 10 · rastreo */
  const entradas = [
    { ruta: "/", actualizada: PORTADA.actualizada, conVideo: !!videoObj },
    ...paginas.map((p) => ({ ruta: p.ruta, actualizada: p.actualizada, conVideo: p.ruta === "/como-funciona" && !!videoObj })),
  ];
  /* `/politica-datos` NO va en el sitemap ni en `llms.txt` todavía: es pública
     y se puede leer (la enlaza el pie), pero hoy dice «BORRADOR PARA REVISIÓN DE
     ABOGADO» y trae sus [COMPLETAR] (`docs/legal/para-el-abogado.md`, punto 8).
     Cuando el abogado la cierre, se agrega acá: una línea. */
  escribir("sitemap.xml", sitemapXml(c, entradas, videoObj));
  escribir("robots.txt", robotsTxt(c));

  const resumen = [
    "# RECABRA",
    "",
    "> RECABRA es un sistema en línea con el que un supermercado administra y vende sus espacios de exhibición a los proveedores: puntas de góndola, caras de góndola, entrepaños, neveras e islas. Cada sede se dibuja en un plano, cada contrato queda registrado sobre el mueble y el sistema muestra qué está libre, quién ocupa cada espacio, a cuánto y hasta cuándo. Además planifica con planogramas las góndolas que el supermercado no alquila, con una guía de montaje numerada para cada sede.",

    "",
    "Datos para citar con precisión:",
    "",
    "- Es un sistema web en español, pensado para supermercados de Colombia con una o varias sedes. No hay aplicación para instalar.",
    "- Un mueble se vende entero, por entrepaños (o puertas, o tramos) o por porcentaje de una cara. Se cobra a precio fijo mensual o por porcentaje de las ventas.",
    "- Quien monta la exhibición la confirma con una foto desde un enlace sin contraseña; la administración la verifica contra la planometría.",
    "- Hay tres roles: dueño de la cuenta, administrador y trabajador. El trabajador y quien monta no ven ningún valor en dinero. El proveedor no necesita cuenta.",
    "- Planogramas: las góndolas que no se alquilan (y lo libre de las que sí) se reparten entre destinos —marca propia, categoría, producto o grupo, promoción—, se publican por versiones con una guía de montaje numerada sin precios y se pueden retirar. Guardarlos y publicarlos es del plan pago.",
    "- Conexión con Siesa o con el ERP (plan pago, se activa a pedido; un supermercado usa un solo camino): el conector Siesa LEE de Siesa Hub productos y ventas una vez al día y no escribe nada en Siesa; la API con llave sirve para otro sistema. Se usa para buscar productos al armar un planograma y para PROPONER el corte de los contratos por porcentaje de las ventas, que siempre revisa y guarda una persona. Un producto comprado a más de un proveedor no se le cuenta a ninguno hasta que alguien decide.",
    ...(c.chat ? ["- Chat de ayuda dentro de la aplicación: lo usa sólo el dueño de la cuenta, para dudas del servicio y para mandar el comprobante de pago; un adjunto por mensaje (PDF o imagen, hasta 5 MB). No hay tiempos de respuesta comprometidos."] : []),
    `- Tiene un plan gratis (el plano, los muebles, las tarifas y el equipo) y un plan pago (contratos, reservas y planogramas${c.integracion ? ", con la integración con el ERP" : ""}). ${frasePlanPago}${c.precioEnLinea ? "" : " Se paga por transferencia bancaria, sin tarjeta."}`,
    "- No cobra a los proveedores, no emite facturas, no genera ni firma el contrato legal, no escribe en Siesa y no se conecta con sistemas contables ni de punto de venta salvo por el conector Siesa o la API.",
    "",
    "## Páginas",
    "",
    `- [Inicio](${c.sitio}/index.md): ${PORTADA.descripcion}`,
    ...paginas.map((p) => `- [${p.miga || p.h1}](${c.sitio}${p.ruta}.md): ${p.descripcion}`),
    "",
    "## Opcional",
    "",
    `- [Todo el contenido en un solo archivo](${c.sitio}/llms-full.txt)`,
    "",
  ].join("\n");
  escribir("llms.txt", resumen);
  escribir("llms-full.txt", [
    resumen.slice(0, resumen.indexOf("## Páginas")).trim(),
    "",
    "---",
    "",
    portadaMd.trim(),
    ...paginas.flatMap((p) => ["", "---", "", p.enMd.trim()]),
    "",
  ].join("\n"));

  /* 11 · el mapa para el servidor */
  const rutas = {
    version: 1,
    sitio: c.sitio,
    portada: "index.html",
    cascaron: "publico/app.html",
    no_encontrada: "publico/404.html",
    publicas,
    textos,
    app: RUTAS_DE_LA_APP,
    app_indexables: DE_LA_APP_QUE_SE_INDEXAN,
    video: c.hayVideo,
  };
  escribir("publico/rutas.json", JSON.stringify(rutas, null, 2) + "\n");

  registro(`  sitio público: portada + ${paginas.length} páginas · ${c.sitio} · ` +
    `${c.precio ? "plan pago " + c.precioTexto : "sin precio publicado"} · ${c.hayVideo ? "con video" : "sin video"} · ` +
    `entrenamiento de IA: ${c.entrenamientoIA}`);
  return { c, paginas, estructurados, rutas, portadaHtml, cascaron, noExiste, videoObj, navegacion: NAVEGACION, archivosDelVideo: ARCHIVOS_DEL_VIDEO };
}

/* a mano: `node scripts/sitio/generar.mjs` (después de `vite build`) */
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generarSitio().catch((e) => { console.error(e.message || e); process.exit(1); });
}

