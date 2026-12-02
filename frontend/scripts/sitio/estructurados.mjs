/**
 * Los datos estructurados (JSON-LD, schema.org) del sitio público.
 *
 * Una sola `@graph` por página, con `@id` estables para que la organización, el
 * sitio y el producto se nombren UNA vez y el resto los referencie. Reglas:
 *
 *  · **Nada inventado.** Sin reseñas, sin puntajes, sin clientes. La oferta
 *    gratis va siempre (precio 0); la paga, sólo si el build conoce el valor
 *    (`PLAN_PRECIO_COP`). El `VideoObject`, sólo si están los archivos y la
 *    fecha (`Landing/video.ts`).
 *  · El texto que se cita (respuestas del FAQ, pasos, definiciones) es el MISMO
 *    de la página: sale de los bloques del markdown, no se escribe dos veces.
 */

const CONTEXTO = "https://schema.org";

export function idsDe(sitio) {
  return {
    org: `${sitio}/#organizacion`,
    web: `${sitio}/#sitio`,
    app: `${sitio}/#recabra`,
    video: `${sitio}/#video`,
  };
}

export function organizacion(c) {
  const ids = idsDe(c.sitio);
  const o = {
    "@type": "Organization",
    "@id": ids.org,
    name: "RECABRA",
    url: `${c.sitio}/`,
    logo: { "@type": "ImageObject", url: `${c.sitio}/icono-512.png`, width: 512, height: 512 },
    description: "RECABRA es el sistema con el que un supermercado administra el alquiler de sus espacios de exhibición a los proveedores y los planogramas de sus góndolas propias.",
  };
  if (c.razonSocial) o.legalName = c.razonSocial;
  if (c.correoContacto) o.email = c.correoContacto;
  if (c.ciudad) o.address = { "@type": "PostalAddress", addressLocality: c.ciudad, addressCountry: "CO" };
  return o;
}

export function sitioWeb(c) {
  const ids = idsDe(c.sitio);
  return {
    "@type": "WebSite",
    "@id": ids.web,
    url: `${c.sitio}/`,
    name: "RECABRA",
    description: "Alquiler de espacios de exhibición y planogramas para supermercados",
    inLanguage: "es-CO",
    publisher: { "@id": ids.org },
  };
}

/** Para qué es el plan pago (2026-11-26): la integración, sólo encendida. */
const paraQueEsElPago = (c) =>
  `Para registrar contratos y reservas y armar planogramas${c.integracion ? ", con la integración con el ERP" : ""}. `;

/** Las ofertas: la gratis siempre; la paga, sólo con el valor configurado. */
export function ofertas(c) {
  const lista = [{
    "@type": "Offer",
    name: "Plan gratis",
    price: "0",
    priceCurrency: "COP",
    description: "Para dibujar el plano y conocer el sistema: plano de cada sede, muebles, tarifas, equipo y una sede de ejemplo.",
    url: `${c.sitio}/precios`,
    availability: "https://schema.org/InStock",
  }];
  if (c.precio && c.precioEnLinea) {
    // Con el pago en línea (2026-11-25): el precio de lista es el de pagar en
    // línea; por transferencia, con descuento.
    lista.push({
      "@type": "Offer",
      name: "Plan pago",
      price: String(c.precioEnLinea),
      priceCurrency: "COP",
      description: (paraQueEsElPago(c) + (c.precioUnidad ? `Valor ${c.precioUnidad}. ` : "") +
        `Se paga en línea (tarjeta, PSE o Bancolombia) o por transferencia bancaria, con descuento: ${c.precioTexto}.`).trim(),
      url: `${c.sitio}/precios`,
      availability: "https://schema.org/InStock",
    });
  } else if (c.precio) {
    lista.push({
      "@type": "Offer",
      name: "Plan pago",
      price: String(c.precio),
      priceCurrency: "COP",
      description: (paraQueEsElPago(c) + (c.precioUnidad ? `Valor ${c.precioUnidad}. ` : "") +
        "Se paga por transferencia bancaria contra cuenta de cobro.").trim(),
      url: `${c.sitio}/precios`,
      availability: "https://schema.org/InStock",
    });
  }
  return lista;
}

export function aplicacion(c) {
  const ids = idsDe(c.sitio);
  return {
    "@type": "SoftwareApplication",
    "@id": ids.app,
    name: "RECABRA",
    url: `${c.sitio}/`,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Alquiler de espacios de exhibición y planogramas en supermercados",
    operatingSystem: "Web",
    inLanguage: "es",
    description: "Sistema en línea para que un supermercado dibuje el plano de cada sede, alquile sus espacios de exhibición a proveedores, controle contratos, vencimientos y montajes con foto, y planifique con planogramas lo que no se alquila.",
    featureList: [
      "Plano de cada sede en 2D y 3D",
      "Contratos por mueble entero, por entrepaños o por porcentaje de una cara",
      "Cobro a precio fijo mensual o por porcentaje de las ventas",
      "Reservas con fecha de caducidad",
      "Tarifa de referencia por tipo de mueble y por sede",
      "Avisos por correo y recordatorios de vencimiento",
      "Montaje confirmado con foto desde un enlace sin contraseña",
      "Planogramas con guía de montaje para lo que no se alquila",
      "Conexión con Siesa (sólo lectura) o con el ERP por API, para proponer el corte de los contratos por porcentaje de las ventas; se activa a pedido",
      ...(c.chat ? ["Chat de ayuda dentro de la aplicación para el dueño de la cuenta"] : []),
      "Indicadores de ocupación e ingreso, mapa de oportunidades e historial",
    ],
    image: `${c.sitio}/og-recabra.png`,
    publisher: { "@id": ids.org },
    offers: ofertas(c),
  };
}

/** `conApp`: la página lleva el nodo del producto y lo nombra como su tema. */
export function pagina(c, p, conApp = false) {
  const ids = idsDe(c.sitio);
  const url = c.sitio + (p.ruta === "/" ? "/" : p.ruta);
  const w = {
    "@type": "WebPage",
    "@id": `${url}#pagina`,
    url,
    name: p.titulo,
    description: p.descripcion,
    inLanguage: "es-CO",
    isPartOf: { "@id": ids.web },
  };
  if (conApp) w.about = { "@id": ids.app };
  if (p.actualizada) w.dateModified = p.actualizada;
  return w;
}

export function migas(c, p) {
  const url = c.sitio + p.ruta;
  const items = [{ nombre: "Inicio", url: `${c.sitio}/` }];
  if (p.ruta.startsWith("/guia/")) items.push({ nombre: "Guías", url: `${c.sitio}/#guias` });
  items.push({ nombre: p.miga || p.h1, url });
  return {
    "@type": "BreadcrumbList",
    "@id": `${url}#migas`,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem", position: i + 1, name: it.nombre, item: it.url,
    })),
  };
}

/** Las preguntas: cada `###` y los párrafos y listas que siguen, hasta el próximo título. */
export function preguntasDe(bloques) {
  const lista = [];
  let actual = null;
  for (const b of bloques) {
    if (b.tipo === "titulo") {
      actual = null;
      if (b.nivel === 3 && /\?\s*$/.test(b.texto)) { actual = { pregunta: b.texto, partes: [] }; lista.push(actual); }
      continue;
    }
    if (!actual) continue;
    if (b.tipo === "parrafo" || b.tipo === "cita") actual.partes.push(b.texto);
    if (b.tipo === "lista" || b.tipo === "pasos") actual.partes.push(b.items.join("; ") + ".");
  }
  return lista.filter((q) => q.partes.length).map((q) => ({ pregunta: q.pregunta, respuesta: q.partes.join(" ") }));
}

export function faq(c, p, bloques) {
  const url = c.sitio + p.ruta;
  const preguntas = preguntasDe(bloques);
  if (!preguntas.length) return null;
  return {
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    url,
    name: p.titulo,
    inLanguage: "es-CO",
    isPartOf: { "@id": idsDe(c.sitio).web },
    mainEntity: preguntas.map((q) => ({
      "@type": "Question",
      name: q.pregunta,
      acceptedAnswer: { "@type": "Answer", text: q.respuesta },
    })),
  };
}

/** Los pasos: cada `## Paso N · …` con el texto que sigue. */
export function pasosDe(bloques) {
  const lista = [];
  let actual = null;
  for (const b of bloques) {
    if (b.tipo === "titulo") {
      const m = b.nivel === 2 && /^Paso\s+\d+\s*[·:.-]\s*(.+)$/.exec(b.texto);
      actual = m ? { nombre: m[1], id: b.id, partes: [] } : null;
      if (actual) lista.push(actual);
      continue;
    }
    if (!actual) continue;
    if (b.tipo === "parrafo") actual.partes.push(b.texto);
    if (b.tipo === "lista" || b.tipo === "pasos") actual.partes.push(b.items.join(" "));
  }
  return lista.filter((s) => s.partes.length);
}

export function comoSeHace(c, p, bloques) {
  const url = c.sitio + p.ruta;
  const pasos = pasosDe(bloques);
  if (pasos.length < 2) return null;
  return {
    "@type": "HowTo",
    "@id": `${url}#pasos`,
    name: p.pasos_titulo || p.titulo,
    description: p.descripcion,
    inLanguage: "es-CO",
    tool: [{ "@type": "HowToTool", name: "RECABRA" }],
    step: pasos.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.nombre,
      text: s.partes.join(" "),
      url: `${url}#${s.id}`,
    })),
  };
}

/** Los términos del glosario: cada `###` con su primer párrafo. */
export function terminosDe(bloques) {
  const lista = [];
  let actual = null;
  for (const b of bloques) {
    if (b.tipo === "titulo") {
      actual = b.nivel === 3 ? { nombre: b.texto, id: b.id, partes: [] } : null;
      if (actual) lista.push(actual);
      continue;
    }
    if (actual && b.tipo === "parrafo") actual.partes.push(b.texto);
  }
  return lista.filter((t) => t.partes.length);
}

export function glosario(c, p, bloques) {
  const url = c.sitio + p.ruta;
  const terminos = terminosDe(bloques);
  if (!terminos.length) return null;
  return {
    "@type": "DefinedTermSet",
    "@id": `${url}#glosario`,
    name: p.titulo,
    url,
    inLanguage: "es-CO",
    hasDefinedTerm: terminos.map((t) => ({
      "@type": "DefinedTerm",
      "@id": `${url}#${t.id}`,
      name: t.nombre,
      description: t.partes.join(" "),
      url: `${url}#${t.id}`,
      inDefinedTermSet: { "@id": `${url}#glosario` },
    })),
  };
}

export function articulo(c, p) {
  const ids = idsDe(c.sitio);
  const url = c.sitio + p.ruta;
  return {
    "@type": "Article",
    "@id": `${url}#articulo`,
    headline: p.h1,
    description: p.descripcion,
    inLanguage: "es-CO",
    mainEntityOfPage: { "@id": `${url}#pagina` },
    author: { "@id": ids.org },
    publisher: { "@id": ids.org },
    image: `${c.sitio}/og-recabra.png`,
    datePublished: p.publicada || p.actualizada,
    dateModified: p.actualizada,
  };
}

/** El `VideoObject`. `null` si faltan los archivos o la fecha (ver `video.ts`). */
export function video(c, v, rutas) {
  if (!c.hayVideo || !v || !/^\d{4}-\d{2}-\d{2}$/.test(v.fecha || "")) return null;
  const o = {
    "@type": "VideoObject",
    "@id": idsDe(c.sitio).video,
    name: v.titulo,
    description: v.descripcion,
    thumbnailUrl: [c.sitio + rutas.poster],
    contentUrl: c.sitio + rutas.mp4,
    uploadDate: v.fecha,
    inLanguage: "es",
    publisher: { "@id": idsDe(c.sitio).org },
  };
  if (/^PT(\d+H)?(\d+M)?(\d+S)?$/.test(v.duracion || "") && v.duracion !== "PT") o.duration = v.duracion;
  if (v.transcripcion && v.transcripcion.length) o.transcript = v.transcripcion.join(" ");
  return o;
}

export function grafo(nodos) {
  return { "@context": CONTEXTO, "@graph": nodos.filter(Boolean) };
}

/** JSON para ir adentro de un `<script>`: `<` escapado, que es lo único que podría cerrarlo. */
export function comoScript(datos) {
  return '<script type="application/ld+json">' + JSON.stringify(datos).replace(/</g, "\\u003c") + "</script>";
}

/* ── validación por estructura ───────────────────────────────────────────────
   No hay red en el build ni en CI para preguntarle al validador de Google, así
   que se comprueba lo que ese validador exige: las propiedades obligatorias de
   cada tipo, las URL absolutas, y que toda referencia `@id` exista en el grafo. */

const OBLIGATORIAS = {
  Organization: ["name", "url"],
  WebSite: ["name", "url"],
  WebPage: ["name", "url"],
  SoftwareApplication: ["name", "applicationCategory", "operatingSystem", "offers"],
  Offer: ["price", "priceCurrency"],
  FAQPage: ["mainEntity"],
  Question: ["name", "acceptedAnswer"],
  Answer: ["text"],
  BreadcrumbList: ["itemListElement"],
  ListItem: ["position", "name", "item"],
  HowTo: ["name", "step"],
  HowToStep: ["name", "text"],
  DefinedTermSet: ["name", "hasDefinedTerm"],
  DefinedTerm: ["name", "description"],
  Article: ["headline", "author", "publisher", "datePublished", "dateModified"],
  VideoObject: ["name", "description", "thumbnailUrl", "uploadDate"],
  ImageObject: ["url"],
};

const CAMPOS_URL = new Set(["url", "item", "contentUrl", "image", "logo", "thumbnailUrl"]);

/** @returns {string[]} los problemas; vacío si está bien. */
export function validar(doc, sitio) {
  const problemas = [];
  if (!doc || doc["@context"] !== CONTEXTO) problemas.push("falta @context https://schema.org");
  const nodos = Array.isArray(doc?.["@graph"]) ? doc["@graph"] : [];
  if (!nodos.length) problemas.push("@graph vacío");
  const ids = new Set();
  const referencias = [];

  const recorrer = (n, donde) => {
    if (Array.isArray(n)) { n.forEach((x, i) => recorrer(x, `${donde}[${i}]`)); return; }
    if (!n || typeof n !== "object") return;
    const claves = Object.keys(n);
    if (claves.length === 1 && claves[0] === "@id") { referencias.push([n["@id"], donde]); return; }
    if (n["@id"]) {
      if (ids.has(n["@id"])) problemas.push(`@id repetido: ${n["@id"]}`);
      ids.add(n["@id"]);
    }
    const tipo = n["@type"];
    if (!tipo) problemas.push(`${donde}: nodo sin @type`);
    for (const campo of OBLIGATORIAS[tipo] || []) {
      const v = n[campo];
      if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) {
        problemas.push(`${donde} (${tipo}): falta «${campo}»`);
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (k.startsWith("@")) continue;
      if (CAMPOS_URL.has(k)) {
        for (const u of (Array.isArray(v) ? v : [v])) {
          if (typeof u === "string" && !/^https?:\/\/[^\s]+$/.test(u)) problemas.push(`${donde}.${k}: no es una URL absoluta: ${u}`);
          if (typeof u === "string" && sitio && /^https?:/.test(u) && !u.startsWith(sitio)) problemas.push(`${donde}.${k}: apunta fuera del sitio: ${u}`);
        }
      }
      if (typeof v === "string" && !v.trim()) problemas.push(`${donde}.${k}: vacío`);
      if (v && typeof v === "object") recorrer(v, `${donde}.${k}`);
    }
    if (tipo === "Offer" && !/^\d+$/.test(String(n.price))) problemas.push(`${donde}: price no es un número entero: ${n.price}`);
    if (tipo === "ListItem" && typeof n.position !== "number") problemas.push(`${donde}: position no es número`);
  };
  nodos.forEach((n, i) => recorrer(n, `@graph[${i}]`));
  for (const [id, donde] of referencias) {
    if (!ids.has(id)) problemas.push(`${donde}: referencia a un @id que no está en la página: ${id}`);
  }
  return problemas;
}
