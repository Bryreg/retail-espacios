/**
 * Markdown → HTML para las páginas de contenido del sitio público
 * (`src/publico/contenido/*.md`). Un subconjunto, a propósito: lo que esas
 * páginas usan y nada más —títulos, párrafos, listas, tablas, citas, negrita,
 * cursiva, `código` y enlaces—. Sin HTML embebido: lo que venga con `<` sale
 * escapado, así una página de contenido no puede colar un `<script>`.
 *
 * El proyecto no tiene una librería de markdown (ver `src/legal/markdownLite`,
 * que hace lo propio para la política, en React). Esta es de Node, corre en el
 * build y devuelve además los BLOQUES, que es de donde salen los datos
 * estructurados (las preguntas del FAQ, los pasos, los términos del glosario).
 */

export const escapar = (t) => String(t)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** «Qué es RECABRA» → «que-es-recabra». */
export function ancla(texto) {
  return String(texto)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** El texto sin marcas: lo que se cita en un `acceptedAnswer` o en una descripción. */
export function plano(texto) {
  return String(texto)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[\s(«¿¡])\*([^*\s](?:[^*]*?[^*\s])?)\*/g, "$1$2")
    .replace(/\s+/g, " ").trim();
}

/** Las marcas de adentro de un renglón. Escapa primero; después arma las etiquetas. */
export function enLinea(texto) {
  let t = escapar(texto);
  const codigos = [];
  t = t.replace(/`([^`]+)`/g, (_, c) => { codigos.push(c); return `\u0000${codigos.length - 1}\u0000`; });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, rotulo, url) => {
    const segura = /^(\/|#|mailto:|https?:\/\/)/.test(url) ? url : "#";
    const externa = /^https?:\/\//.test(segura);
    return `<a href="${segura}"${externa ? ' rel="noopener"' : ""}>${rotulo}</a>`;
  });
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[\s(«¿¡>])\*([^*\s](?:[^*]*?[^*\s])?)\*/g, "$1<em>$2</em>");
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codigos[Number(i)]}</code>`);
  return t;
}

const celdas = (renglon) => renglon.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/**
 * @returns {{ html: string, bloques: Array<{tipo:string, nivel?:number, texto?:string, id?:string, items?:string[], filas?:string[][], cabeza?:string[]}> }}
 */
export function renderizar(md) {
  const renglones = String(md).replace(/\r\n?/g, "\n").split("\n");
  const html = [];
  const bloques = [];
  const usados = new Map();
  let i = 0;

  const idUnico = (texto) => {
    const base = ancla(texto) || "seccion";
    const n = usados.get(base) || 0;
    usados.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  };

  while (i < renglones.length) {
    const r = renglones[i];
    if (!r.trim()) { i++; continue; }

    // Un marcador propio, solo en su renglón: `{{VIDEO}}`. Lo resuelve quien llama.
    const marca = /^\{\{([A-Z_]+)\}\}$/.exec(r.trim());
    if (marca) {
      html.push(`<!--${marca[1]}-->`);
      bloques.push({ tipo: "marca", texto: marca[1] });
      i++; continue;
    }

    const titulo = /^(#{2,4})\s+(.*)$/.exec(r);
    if (titulo) {
      const nivel = titulo[1].length;
      const texto = titulo[2].trim();
      const id = idUnico(plano(texto));
      html.push(`<h${nivel} id="${id}">${enLinea(texto)}</h${nivel}>`);
      bloques.push({ tipo: "titulo", nivel, texto: plano(texto), id });
      i++; continue;
    }

    if (/^---+$/.test(r.trim())) { html.push("<hr>"); i++; continue; }

    if (/^\|/.test(r) && i + 1 < renglones.length && /^\|?\s*:?-{2,}/.test(renglones[i + 1])) {
      const cabeza = celdas(r);
      i += 2;
      const filas = [];
      while (i < renglones.length && /^\|/.test(renglones[i])) { filas.push(celdas(renglones[i])); i++; }
      html.push(
        // Con `tabindex` y `role`: en el celular la tabla se corre de lado, y
        // quien navega con teclado tiene que poder enfocarla para correrla.
        `<div class="doc__tabla" tabindex="0" role="region" aria-label="Tabla: ${cabeza.map(plano).join(", ").replace(/"/g, "&quot;")}"><table><thead><tr>` +
        cabeza.map((c) => `<th scope="col">${enLinea(c)}</th>`).join("") +
        "</tr></thead><tbody>" +
        filas.map((f) => "<tr>" + f.map((c) => `<td>${enLinea(c)}</td>`).join("") + "</tr>").join("") +
        "</tbody></table></div>",
      );
      bloques.push({ tipo: "tabla", cabeza: cabeza.map(plano), filas: filas.map((f) => f.map(plano)) });
      continue;
    }

    const esLista = (x) => /^(\s*)([-*]|\d+\.)\s+/.test(x);
    if (esLista(r)) {
      const ordenada = /^\s*\d+\./.test(r);
      const items = [];
      while (i < renglones.length && (esLista(renglones[i]) || /^\s{2,}\S/.test(renglones[i]))) {
        if (esLista(renglones[i])) items.push(renglones[i].replace(/^(\s*)([-*]|\d+\.)\s+/, ""));
        else items[items.length - 1] += " " + renglones[i].trim();
        i++;
      }
      const etiqueta = ordenada ? "ol" : "ul";
      html.push(`<${etiqueta}>` + items.map((x) => `<li>${enLinea(x)}</li>`).join("") + `</${etiqueta}>`);
      bloques.push({ tipo: ordenada ? "pasos" : "lista", items: items.map(plano) });
      continue;
    }

    if (/^>\s?/.test(r)) {
      const partes = [];
      while (i < renglones.length && /^>\s?/.test(renglones[i])) { partes.push(renglones[i].replace(/^>\s?/, "")); i++; }
      const texto = partes.join(" ");
      html.push(`<blockquote><p>${enLinea(texto)}</p></blockquote>`);
      bloques.push({ tipo: "cita", texto: plano(texto) });
      continue;
    }

    const parrafo = [r.trim()];
    i++;
    while (i < renglones.length && renglones[i].trim() && !/^(#{2,4}\s|\||>\s?|---+$)/.test(renglones[i]) && !esLista(renglones[i])
      && !/^\{\{[A-Z_]+\}\}$/.test(renglones[i].trim())) {
      parrafo.push(renglones[i].trim());
      i++;
    }
    const texto = parrafo.join(" ");
    html.push(`<p>${enLinea(texto)}</p>`);
    bloques.push({ tipo: "parrafo", texto: plano(texto) });
  }
  return { html: html.join("\n"), bloques };
}

/** La cabecera `--- clave: valor ---` de cada archivo y el cuerpo. */
export function partirCabecera(fuente) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(String(fuente).replace(/\r\n?/g, "\n"));
  if (!m) return { datos: {}, cuerpo: String(fuente) };
  const datos = {};
  m[1].split("\n").forEach((r) => {
    const k = /^([a-z0-9_]+):\s*(.*)$/.exec(r.trim());
    if (k) datos[k[1]] = k[2].trim();
  });
  return { datos, cuerpo: fuente.replace(/\r\n?/g, "\n").slice(m[0].length) };
}
