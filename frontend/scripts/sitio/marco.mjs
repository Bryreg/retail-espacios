/**
 * El armazón de las páginas públicas: el `<head>` de TODAS (la portada, las de
 * contenido, el cascarón de la app y la de «no existe») y el cuerpo de las de
 * contenido —la barra, las migas, el artículo y el pie—.
 *
 * Las páginas de contenido no cargan React ni el paquete de la app: son este
 * HTML, una hoja de estilos (`assets/publico-*.css`) y el script de arranque.
 * El pie y la marca NO se escriben acá: se recortan de la portada ya dibujada
 * (`generar.mjs`), así hay un solo pie que mantener.
 */
import { escapar } from "./md.mjs";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

/** «2026-11-23» → «23 de noviembre de 2026». */
export function fechaLarga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

export const IMAGEN_OG = {
  ruta: "/og-recabra.png",
  ancho: 1200,
  alto: 630,
  alt: "Plano isométrico de un supermercado de ejemplo, con los muebles pintados según estén libres, disponibles en parte o tomados.",
};

/**
 * El `<head>` de una página.
 *
 * @param {object} o
 * @param {object} o.c            la configuración del sitio
 * @param {string} o.titulo
 * @param {string} o.descripcion
 * @param {string|null} o.ruta    la dirección canónica («/», «/glosario»); `null`: sin canonical ni `og:url`
 * @param {"website"|"article"} [o.tipo]
 * @param {boolean} [o.indexar]   `false`: `noindex`
 * @param {string} o.recursos     las etiquetas de estilos y scripts de esa página
 * @param {string} [o.jsonLd]     el `<script type="application/ld+json">` ya armado
 * @param {string} [o.extra]
 */
export function cabeza(o) {
  const { c } = o;
  const url = o.ruta ? c.sitio + o.ruta : "";
  const lineas = [
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `<title>${escapar(o.titulo)}</title>`,
    `<meta name="description" content="${escapar(o.descripcion)}" />`,
    o.indexar === false
      ? '<meta name="robots" content="noindex, follow" />'
      : '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />',
  ];
  if (url) lineas.push(`<link rel="canonical" href="${url}" />`);
  lineas.push(
    '<meta property="og:site_name" content="RECABRA" />',
    `<meta property="og:title" content="${escapar(o.ogTitulo || o.titulo)}" />`,
    `<meta property="og:description" content="${escapar(o.ogDescripcion || o.descripcion)}" />`,
    `<meta property="og:type" content="${o.tipo || "website"}" />`,
  );
  if (url) lineas.push(`<meta property="og:url" content="${url}" />`);
  lineas.push(
    '<meta property="og:locale" content="es_CO" />',
    `<meta property="og:image" content="${c.sitio}${IMAGEN_OG.ruta}" />`,
    '<meta property="og:image:type" content="image/png" />',
    `<meta property="og:image:width" content="${IMAGEN_OG.ancho}" />`,
    `<meta property="og:image:height" content="${IMAGEN_OG.alto}" />`,
    `<meta property="og:image:alt" content="${escapar(IMAGEN_OG.alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:image" content="${c.sitio}${IMAGEN_OG.ruta}" />`,
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '<meta name="theme-color" content="#04070a" />',
  );
  if (o.markdown) lineas.push(`<link rel="alternate" type="text/markdown" href="${o.markdown}" title="Esta página en Markdown" />`);
  if (o.verificar) {
    if (c.google) lineas.push(`<meta name="google-site-verification" content="${escapar(c.google)}" />`);
    if (c.bing) lineas.push(`<meta name="msvalidate.01" content="${escapar(c.bing)}" />`);
  }
  if (o.recursos) lineas.push(o.recursos);
  if (o.extra) lineas.push(o.extra);
  if (o.jsonLd) lineas.push(o.jsonLd);
  return lineas.map((l) => "    " + l).join("\n");
}

/** Los iconos que usan las páginas de contenido (el pliego entero vive en `Landing.tsx`). */
const ICONOS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<symbol id="lp-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></symbol>
<symbol id="lp-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></symbol>
<symbol id="lp-i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></symbol>
</defs></svg>`;

/** La navegación de arriba. Lo que se muestra es corto; el destino es el de siempre. */
export const NAVEGACION = [
  { ruta: "/que-es-recabra", rotulo: "Qué es" },
  { ruta: "/como-funciona", rotulo: "Cómo funciona" },
  { ruta: "/guia/espacios-de-exhibicion-en-supermercados", rotulo: "Guía" },
  { ruta: "/glosario", rotulo: "Glosario" },
  { ruta: "/preguntas-frecuentes", rotulo: "Preguntas" },
  { ruta: "/precios", rotulo: "Planes" },
];

function barra(marca, actual) {
  return `<header class="rail">
  <div class="wrap">
    <div class="rail__in">
      <a class="mark" href="/" aria-label="RECABRA, inicio">${marca}</a>
      <nav class="rail__nav" aria-label="Páginas">
        ${NAVEGACION.map((n) => `<a href="${n.ruta}"${n.ruta === actual ? ' aria-current="page"' : ""}>${n.rotulo}</a>`).join("\n        ")}
      </nav>
      <div class="rail__acts">
        <button class="iconbtn" type="button" data-cambiar-tema aria-label="Cambiar a modo claro" title="Claro / oscuro">
          <svg width="18" height="18" aria-hidden="true" data-icono="sol"><use href="#lp-i-sun"/></svg>
          <svg width="18" height="18" aria-hidden="true" data-icono="luna"><use href="#lp-i-moon"/></svg>
        </button>
        <a class="btn btn--primary btn--sm" href="/login#registro">Crear mi cuenta</a>
        <details class="rail__menu" data-menu>
          <summary><span class="rail__menu-abrir">Menú</span><span class="rail__menu-cerrar">Cerrar</span></summary>
          <div class="rail__hoja">
            <nav aria-label="Páginas">
              ${NAVEGACION.map((n) => `<a href="${n.ruta}"${n.ruta === actual ? ' aria-current="page"' : ""}>${n.rotulo}</a>`).join("\n              ")}
            </nav>
            <div class="rail__hoja-pie">
              <a class="btn btn--ghost" href="/login">Ya tengo cuenta</a>
              <button class="btn btn--ghost" type="button" data-cambiar-tema aria-label="Cambiar a modo claro">
                <span data-icono="sol"><svg width="16" height="16" aria-hidden="true"><use href="#lp-i-sun"/></svg>Modo claro</span>
                <span data-icono="luna"><svg width="16" height="16" aria-hidden="true"><use href="#lp-i-moon"/></svg>Modo oscuro</span>
              </button>
            </div>
          </div>
        </details>
      </div>
    </div>
  </div>
</header>`;
}

function indice(titulos) {
  if (titulos.length < 4) return "";
  return `<nav class="doc__indice" aria-label="En esta página">
  <h2>En esta página</h2>
  <ol>${titulos.map((t) => `<li><a href="#${t.id}">${escapar(t.texto)}</a></li>`).join("")}</ol>
</nav>`;
}

/** El índice va DESPUÉS del primer párrafo: lo primero que se lee (y lo que
 *  cita un asistente) es la respuesta directa, no una lista de enlaces. */
function conIndice(html, titulos) {
  const bloque = indice(titulos);
  if (!bloque) return html;
  let corte = html.indexOf("</p>");
  if (corte < 0) return bloque + "\n" + html;
  corte += 4;
  // Si lo que sigue es el video, el índice va después del video.
  const resto = html.slice(corte);
  if (/^\s*<figure class="video"/.test(resto)) corte += resto.indexOf("</figure>") + "</figure>".length;
  return html.slice(0, corte) + "\n" + bloque + html.slice(corte);
}

function otras(paginas, actual) {
  const lista = paginas.filter((p) => p.ruta !== actual);
  if (!lista.length) return "";
  return `<nav class="doc__mas" aria-label="Otras páginas">
  <h2>Sigue leyendo</h2>
  <ul class="guias__lista">
    ${lista.map((p) => `<li><a class="guia" href="${p.ruta}"><b>${escapar(p.miga || p.h1)}</b><span>${escapar(p.descripcion)}</span></a></li>`).join("\n    ")}
  </ul>
</nav>`;
}

const LLAMADA = `<aside class="doc__cta" aria-label="Empezar">
  <h2 class="h3">Empieza por una sede</h2>
  <p class="body">Con el plan gratis dibujas el plano y los muebles y conoces el sistema. Te registras con Google o con correo.</p>
  <div class="cta-row">
    <a class="btn btn--primary" href="/login#registro">Crear mi cuenta</a>
    <a class="btn btn--ghost" href="/login">Ya tengo cuenta</a>
  </div>
</aside>`;

/**
 * El documento entero de una página de contenido.
 *
 * @param {object} o
 * @param {string} o.cabeza   el `<head>` ya armado (`cabeza()`)
 * @param {object} o.p        los datos de la página
 * @param {string} o.html     el cuerpo, ya renderizado
 * @param {Array} o.titulos   los `##` de la página, para el índice
 * @param {Array} o.paginas   todas las páginas de contenido
 * @param {string} o.marca    los dos `<svg>` del logo (el símbolo y el nombre)
 * @param {string} o.pie      el `<footer>` recortado de la portada
 */
export function documento(o) {
  const { p } = o;
  const migas = [`<li><a href="/">Inicio</a></li>`];
  if (p.ruta.startsWith("/guia/")) migas.push(`<li><a href="/#guias">Guías</a></li>`);
  migas.push(`<li aria-current="page">${escapar(p.miga || p.h1)}</li>`);
  return `<!doctype html>
<html lang="es-CO" class="lp-activa" data-lp-tema="oscuro" data-pagina="contenido">
  <head>
${o.cabeza}
  </head>
  <body>
<div class="lp doc-pagina" data-lp-tema="oscuro">
${ICONOS}
<a href="#contenido" class="skip">Ir al contenido</a>
<div class="deco" aria-hidden="true"><div class="deco__veil"></div><div class="deco__grid"></div></div>
${barra(o.marca, p.ruta)}
<main id="contenido" class="wrap doc${p.clase ? " " + p.clase : ""}">
  <nav class="doc__migas" aria-label="Ruta de navegación"><ol>${migas.join("")}</ol></nav>
  <article>
    <h1>${escapar(p.h1)}</h1>
    ${p.actualizada ? `<p class="doc__fecha">Actualizada el <time datetime="${p.actualizada}">${fechaLarga(p.actualizada)}</time></p>` : ""}
    <div class="doc__cuerpo">
${conIndice(o.html, o.titulos)}
    </div>
  </article>
  ${o.sinLlamada ? "" : LLAMADA}
  ${otras(o.paginas, p.ruta)}
</main>
${o.pie}
</div>
  </body>
</html>
`;
}
