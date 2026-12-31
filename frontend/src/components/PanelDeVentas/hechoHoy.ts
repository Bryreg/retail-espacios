/**
 * «Hecho hoy» del Panel de ventas (ronda 16, decisión del dueño del 23 dic
 * 2026): lo que hizo hoy la administración de la sede, con quién lo hizo.
 *
 * · Lo que manda un correo o borra un archivo dice «No se deshace».
 * · Lo que no le avisa a nadie se deshace durante 10 minutos; pasado eso, «Ya
 *   no se puede deshacer». El botón «Deshacer» está en lo que el panel hace
 *   sin avisar: «Aprobar» y «Subir la foto tú» (5 A); darle días, soltar o
 *   cancelar un apartado y anotar las ventas (5 C).
 * · Una venta firmada no trae nada: se termina el contrato (ronda 15).
 *
 * Puro, sin React: lo corre `scripts/probar-paneles.mjs`.
 */

export interface LineaDeLaBitacora {
  id: number;
  at: string;
  accion: string;
  titulo: string;
  entidad?: string | null;
  entidad_id?: string | null;
  detalle?: string | null;
  texto?: string | null;
  quien?: string | null;
  tuyo?: boolean;
}

/** Lo que no le avisa a nadie se deshace durante estos minutos. */
export const MINUTOS_PARA_DESHACER = 10;

/** Lo que avisa por correo o borra: «No se deshace» (MAPA §18, la tabla). */
const AVISA_O_BORRA = new Set([
  "contrato.baja", "contrato.editado", "contrato.reemplazado", "montaje.recordado",
  "archivo.baja", "planometria.baja", "arte.baja", "archivo.vencido",
  "distribucion.confirmada", "planograma.publicado", "guia.enviada", "guia.aviso",
  "reserva.baja",
  // La ficha del contrato (etapa 5 B): terminar varios y «Reenviar» avisan.
  "venta.terminada", "venta.reenviada",
  // Editar el contrato entero de un proveedor (2026-12-31): reenvía.
  "venta.editada",
  // Etapa 5 C: «Volver a mandarlo a armar» le escribe a quien monta.
  "montaje.rearmado",
  // Etapa 5 E (planogramas): «Recordarle» y «Volver a mandarlo a armar» le
  // mandan la guía a quien monta.
  "planograma.recordado", "planograma.rearmado",
  // Ronda 19: «Dejarla libre» borra la marca «Ocupado» vieja del plano; volver
  // a ponerla sería escribirla otra vez en el plano.
  "espacio.marca_borrada",
]);

/** Una venta firmada (o apartada): no trae «Deshacer» ni la frase. */
const ES_UNA_VENTA = new Set([
  "contrato.alta", "venta.alta", "participacion.contrato", "participacion.reserva", "participacion.confirmada",
  "participacion.renovada", "reserva_espacio.alta", "reserva_espacio.confirmada",
]);

/** Lo que no es trabajo de la sede: los ingresos y las descargas. */
const NO_VA = (accion: string) => accion.startsWith("login.") || accion.endsWith(".descarga") || accion.startsWith("titular.");

/** Lo que el panel sabe deshacer: lo que no le avisa a nadie (5 A: aprobar y
 *  subir la foto; 5 C: los apartados y anotar las ventas). */
const CON_DESHACER = new Set([
  "montaje.verificado", "montaje.subido",
  "reserva_espacio.prorrogada", "reserva_espacio.soltada", "reserva_espacio.baja", "cobro.corte",
  // Etapa 5 D, «Datos por corregir»: pasarlo a la base, dejarla libre o
  // liberarla, «¿al mes o el total?», ponerle su % (o la cara entera).
  "contrato.importado", "espacio.estado", "contrato.precio_corregido", "participacion.termino_puesto",
  // Etapa 5 E: «Armado bien» (la revisión que dice «coincide») y lo de «Datos por corregir».
  "planograma.revision", "planograma.producto_quitado", "planograma.producto_dejado", "planograma.retirado_sin_cara",
  // Ronda 17: «Descartar» y «Sacarla de venta» de un aviso de quien monta, y
  // «Ahora no» de una sugerencia de reparto. Ninguna avisa.
  "aviso_de_quien_monta.descartado", "aviso_de_quien_monta.sacado_de_venta", "planograma.sugerencia_pospuesta",
]);
/** Lo que deshace otra cosa: no trae nada. */
const DESHACE = new Set([
  "reserva_espacio.deshecha", "cobro.corte_deshecho", "espacio.estado_deshecho", "participacion.termino_deshecho",
  "planograma.producto_quitado_deshecho", "planograma.producto_dejado_deshecho", "planograma.retiro_deshecho",
  "aviso_de_quien_monta.deshecho",
]);

/** Lo de cada panel (etapa 5 E): el de planogramas muestra lo de sus planogramas,
 *  sus guías y sus destinos; el de ventas, lo demás. */
export type DeQuePanel = "ventas" | "planogramas";
export const esDePlanogramas = (accion: string) => accion.startsWith("planograma.") || accion.startsWith("guia.") || accion.startsWith("destino.");

export type EstadoDeLoHecho = "deshacer" | "no-se-deshace" | "ya-no" | "nada";

/** ¿Dice «coincide»? («montaje.verificado» de «Aprobar»; «no coincide» es «Pedir otra foto»). */
const aprobo = (l: Pick<LineaDeLaBitacora, "detalle">) => /·\s*coincide\b/.test(l.detalle ?? "") && !/no coincide/.test(l.detalle ?? "");

export function estadoDeLoHecho(l: LineaDeLaBitacora, ahora: number): EstadoDeLoHecho {
  if (ES_UNA_VENTA.has(l.accion) || l.accion.endsWith("_deshecha") || DESHACE.has(l.accion)) return "nada";
  if (AVISA_O_BORRA.has(l.accion)) return "no-se-deshace";
  // Lo que pasó del plano a la base de una vez (la tarjeta de antes, sin espacio): no se deshace.
  if (l.accion === "contrato.importado" && l.entidad !== "espacio") return "no-se-deshace";
  if (l.accion === "contrato.precio_corregido" && /Deshecho:/.test(l.detalle ?? "")) return "nada";
  if (l.accion === "montaje.verificado" && !aprobo(l)) return "no-se-deshace";
  // «Hay que corregir» le manda la guía de nuevo a quien monta: no se deshace.
  if (l.accion === "planograma.revision" && /no coincide|corregir/i.test(l.detalle ?? "")) return "no-se-deshace";
  const minutos = (ahora - Date.parse(l.at)) / 60_000;
  if (minutos > MINUTOS_PARA_DESHACER) return "ya-no";
  return l.tuyo && CON_DESHACER.has(l.accion) ? "deshacer" : "nada";
}

/** Lo que ya se deshizo (hay un «…_deshecha» después, del mismo espacio): no
 *  vuelve a ofrecer «Deshacer». */
export function yaDeshechas(ls: readonly LineaDeLaBitacora[]): Set<number> {
  const DE: Record<string, string[]> = {
    "montaje.verificacion_deshecha": ["montaje.verificado"], "montaje.subida_deshecha": ["montaje.subido"],
    // Etapa 5 C: lo último que se le hizo a ese apartado, o ese corte.
    "reserva_espacio.deshecha": ["reserva_espacio.prorrogada", "reserva_espacio.soltada", "reserva_espacio.baja"],
    "cobro.corte_deshecho": ["cobro.corte"],
    // Etapa 5 E: «Armado bien» y lo de «Datos por corregir».
    "planograma.revision_deshecha": ["planograma.revision"],
    "planograma.producto_quitado_deshecho": ["planograma.producto_quitado"],
    "planograma.producto_dejado_deshecho": ["planograma.producto_dejado"],
    "planograma.retiro_deshecho": ["planograma.retirado_sin_cara"],
    // Etapa 5 D.
    "contrato.importacion_deshecha": ["contrato.importado"], "espacio.estado_deshecho": ["espacio.estado"],
    "participacion.termino_deshecho": ["participacion.termino_puesto"],
    // Ronda 17.
    "aviso_de_quien_monta.deshecho": ["aviso_de_quien_monta.descartado", "aviso_de_quien_monta.sacado_de_venta"],
    "planograma.sugerencia_pospuesta_deshecha": ["planograma.sugerencia_pospuesta"],
  };
  const periodo = (l: LineaDeLaBitacora) => /\d{4}-\d{2}-\d{2}→/.exec(l.detalle ?? "")?.[0] ?? "";
  // Lo de planogramas se reconoce por el detalle: la cara (su código completo)
  // y, si es un producto, su código del ERP. (La revisión de siempre anota la
  // cara con otro nombre en `entidad_id`.)
  const de_ = (l: LineaDeLaBitacora) => (l.accion.startsWith("aviso_de_quien_monta.") ? avisoDe(l)
    : l.accion.startsWith("planograma.")
    ? sinElCorreo(l.detalle).split(" · ").slice(0, l.accion.includes("producto") ? 2 : 1).join(" · ").toUpperCase()
    : l.entidad_id);
  const fuera = new Set<number>();
  for (const d of ls) {
    const de = d.accion === "contrato.precio_corregido" && /Deshecho:/.test(d.detalle ?? "") ? ["contrato.precio_corregido"] : DE[d.accion];
    if (!de) continue;
    const antes = ls.filter((l) => de.includes(l.accion) && de_(l) === de_(d) && l.at <= d.at && !fuera.has(l.id) && l.id !== d.id
      && !/Deshecho:/.test(l.detalle ?? "")
      && (d.accion !== "cobro.corte_deshecho" || periodo(l) === periodo(d)))
      .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)[0];
    if (antes) fuera.add(antes.id);
  }
  return fuera;
}

/** El número del aviso de quien monta de la línea (ronda 17: «… · aviso 3 · …»), o null. */
export function avisoDe(l: Pick<LineaDeLaBitacora, "detalle">): number | null {
  const m = /·\s*aviso (\d+)\b/.exec(l.detalle ?? "");
  return m ? Number(m[1]) : null;
}

/** El código del espacio de la línea, como se lee («PUN-08»): del texto, sin el correo. */
export function sinElCorreo(t: string | null | undefined): string {
  return (t ?? "").replace(/\s·\s[^\s·@]+@[^\s·@]+\.[^\s·@]+\s*$/, "").trim();
}

/** «SEDE-GON-05-B» → «GON-05-B»: el código sin la sede (la primera palabra). */
const codigoCorto = (c: string | null | undefined) => (c ?? "").replace(/^[^-]+-(?=[A-Z]{3}-)/, "").replace(/-B$/, "·B");

/** El primer pedazo del texto: el espacio. */
const espacioDe = (l: LineaDeLaBitacora) => sinElCorreo(l.texto ?? l.detalle).split(" · ")[0];
/** Un pedazo del detalle («cara · código del ERP · producto · …»). */
const parteDe = (l: LineaDeLaBitacora, i: number) => sinElCorreo(l.detalle).split(" · ")[i] ?? "";

/** Lo que se lee: con lo tuyo, «Aprobaste la foto de PUN-08»; con lo de otra
 *  persona, empieza por su nombre («Andrés aprobó…»). Lo demás, su título y su
 *  detalle, como en la bitácora. */
export function fraseDeLoHecho(l: LineaDeLaBitacora): string {
  const tuyo = !!l.tuyo;
  // Sin cuenta detrás (la clave compartida de antes) no se sabe quién: administración.
  const quien = l.quien || "Administración";
  const e = espacioDe(l);
  const de = (yo: string, otro: string) => (tuyo ? yo : `${quien} ${otro}`);
  switch (l.accion) {
    case "montaje.verificado":
      return aprobo(l) ? de(`Aprobaste la foto de ${e}`, `aprobó la foto de ${e}`) : de(`Pediste otra foto de ${e}`, `pidió otra foto de ${e}`);
    case "montaje.recordado": return de(`Le recordaste a quien monta el armado de ${e}`, `le recordó a quien monta el armado de ${e}`);
    case "montaje.subido": return de(`Subiste la foto del armado de ${e}`, `subió la foto del armado de ${e}`);
    // Etapa 5 D: «Datos por corregir».
    case "contrato.importado":
      if (l.entidad === "espacio") return de(`Pasaste a la base el contrato de ${codigoCorto(l.entidad_id)}`, `pasó a la base el contrato de ${codigoCorto(l.entidad_id)}`);
      break;
    case "contrato.importacion_deshecha": return de(`Deshiciste el paso a la base de ${codigoCorto(l.entidad_id)}`, `deshizo el paso a la base de ${codigoCorto(l.entidad_id)}`);
    case "espacio.estado":
      if (/^reserved → free\b/.test(l.detalle ?? "")) return de(`Liberaste ${codigoCorto(l.entidad_id)}`, `liberó ${codigoCorto(l.entidad_id)}`);
      if (/→ free\b/.test(l.detalle ?? "")) return de(`Dejaste libre ${codigoCorto(l.entidad_id)}`, `dejó libre ${codigoCorto(l.entidad_id)}`);
      break;
    case "espacio.marca_borrada": return de(`Dejaste libre ${codigoCorto(l.entidad_id)}: se borró la marca «Ocupado» vieja del plano`, `dejó libre ${codigoCorto(l.entidad_id)}: se borró la marca «Ocupado» vieja del plano`);
    case "espacio.estado_deshecho": return de(`Deshiciste el cambio de ${codigoCorto(l.entidad_id)}`, `deshizo el cambio de ${codigoCorto(l.entidad_id)}`);
    case "participacion.termino_puesto": {
      const pct = /·\s*([\d,.]+ %)/.exec(sinElCorreo(l.texto ?? l.detalle))?.[1];
      return pct === "100 %" ? de(`Dejaste el contrato ${e} como la cara entera`, `dejó el contrato ${e} como la cara entera`)
        : de(`Le pusiste el ${pct ?? "%"} al contrato ${e}`, `le puso el ${pct ?? "%"} al contrato ${e}`);
    }
    case "participacion.termino_deshecho": return de(`Deshiciste el % del contrato ${e}`, `deshizo el % del contrato ${e}`);
    case "contrato.precio_corregido": {
      if (/Deshecho:/.test(l.detalle ?? "")) return de(`Deshiciste cómo se lee el valor de ${e}`, `deshizo cómo se lee el valor de ${e}`);
      const t = sinElCorreo(l.texto ?? l.detalle);
      const como = /leído al mes/.test(t) ? "valor al mes" : /como total/.test(t) ? "valor total" : null;
      if (como) return de(`Marcaste el contrato de ${e} como ${como}`, `marcó el contrato de ${e} como ${como}`);
      break;
    }
    case "montaje.subida_deshecha": return de(`Deshiciste la foto que subiste de ${e}`, `deshizo la foto que subió de ${e}`);
    case "montaje.verificacion_deshecha": return de(`Deshiciste la aprobación de la foto de ${e}`, `deshizo la aprobación de la foto de ${e}`);
    case "venta.terminada": return fraseDeTerminar(l, quien);
    case "venta.editada": return fraseDeEditar(l, quien);
    // Etapa 5 C: los apartados, el corte y volver a mandar el armado.
    case "reserva_espacio.prorrogada": {
      const f = fechasDe(l);
      const n = f ? Math.round((Date.parse(f[1]) - Date.parse(f[0])) / 86_400_000) : 7;
      const suelta = f ? ` se suelta el ${fechaCorta(new Date(Date.parse(f[1]) + 86_400_000).toISOString().slice(0, 10))}` : "";
      return de(`Le diste ${n} días más al apartado de ${e}:${suelta}`, `le dio ${n} días más al apartado de ${e}:${suelta}`).replace(/:$/, "");
    }
    case "reserva_espacio.soltada": return de(`Soltaste el apartado de ${e}: quedó libre`, `soltó el apartado de ${e}: quedó libre`);
    case "reserva_espacio.baja": return de(`Cancelaste el apartado de ${e}: quedó libre`, `canceló el apartado de ${e}: quedó libre`);
    case "reserva_espacio.deshecha": return de(`Deshiciste el cambio del apartado de ${e}`, `deshizo el cambio del apartado de ${e}`);
    case "cobro.corte": {
      const f = fechasDe(l);
      const mes = f ? mesDe(f[0]) : "un mes";
      const monto = /\$\s?[\d.]+/.exec(l.detalle ?? "")?.[0];
      return de(`Anotaste las ventas de ${mes} de ${e}${monto ? `: se cobran ${monto}` : ""}`, `anotó las ventas de ${mes} de ${e}${monto ? `: se cobran ${monto}` : ""}`);
    }
    case "cobro.corte_deshecho": {
      const f = fechasDe(l);
      return de(`Deshiciste las ventas de ${f ? mesDe(f[0]) : "un mes"} de ${e}`, `deshizo las ventas de ${f ? mesDe(f[0]) : "un mes"} de ${e}`);
    }
    case "montaje.rearmado": return de(`Le volviste a mandar a quien monta el armado de ${e}`, `le volvió a mandar a quien monta el armado de ${e}`);
    // Etapa 5 E: el Panel de planogramas.
    case "planograma.revision":
      if (/no coincide/.test(l.detalle ?? "")) {
        const llego = /guía reenviada/.test(l.detalle ?? "") ? ": le llegó la guía de nuevo" : "";
        return de(`Le pediste a quien monta corregir ${e}${llego}`, `le pidió a quien monta corregir ${e}${llego}`);
      }
      return de(`Marcaste bien armado el planograma de ${e}`, `marcó bien armado el planograma de ${e}`);
    case "planograma.revision_deshecha": return de(`Deshiciste «Armado bien» de ${e}`, `deshizo «Armado bien» de ${e}`);
    case "planograma.recordado": return de(`Le recordaste a quien monta la guía de ${e}`, `le recordó a quien monta la guía de ${e}`);
    case "planograma.rearmado": return de(`Le volviste a mandar a quien monta la guía de ${e}`, `le volvió a mandar a quien monta la guía de ${e}`);
    case "planograma.producto_quitado": return de(`Quitaste «${parteDe(l, 2)}» del borrador de ${e}`, `quitó «${parteDe(l, 2)}» del borrador de ${e}`);
    case "planograma.producto_quitado_deshecho": return de(`Volviste a poner «${parteDe(l, 2)}» en el borrador de ${e}`, `volvió a poner «${parteDe(l, 2)}» en el borrador de ${e}`);
    case "planograma.producto_dejado": return de(`Dejaste «${parteDe(l, 2)}» en el planograma de ${e}`, `dejó «${parteDe(l, 2)}» en el planograma de ${e}`);
    case "planograma.producto_dejado_deshecho": return de(`Deshiciste «Dejarlo» de «${parteDe(l, 2)}» en ${e}`, `deshizo «Dejarlo» de «${parteDe(l, 2)}» en ${e}`);
    case "planograma.retirado_sin_cara": return de(`Retiraste el planograma de ${e}: ya no rige`, `retiró el planograma de ${e}: ya no rige`);
    case "planograma.retiro_deshecho": return de(`Deshiciste el retiro del planograma de ${e}`, `deshizo el retiro del planograma de ${e}`);
    // Ronda 17: los avisos de quien monta y «Ahora no» de una sugerencia de reparto.
    case "aviso_de_quien_monta.descartado": {
      const autor = parteDe(l, 3) || "quien monta";
      return de(`Descartaste el aviso de ${autor} sobre ${codigoCorto(l.entidad_id)}`, `descartó el aviso de ${autor} sobre ${codigoCorto(l.entidad_id)}`);
    }
    case "aviso_de_quien_monta.sacado_de_venta":
      return de(`Sacaste de venta ${codigoCorto(l.entidad_id)}: no se ofrece en Vender hasta que la devuelvas`, `sacó de venta ${codigoCorto(l.entidad_id)}: no se ofrece en Vender hasta que la devuelvan`);
    case "aviso_de_quien_monta.deshecho":
      return /maintenance → free/.test(l.detalle ?? "")
        ? de(`Volviste a poner en venta ${codigoCorto(l.entidad_id)}`, `volvió a poner en venta ${codigoCorto(l.entidad_id)}`)
        : de(`Deshiciste «Descartar» del aviso sobre ${codigoCorto(l.entidad_id)}`, `deshizo «Descartar» del aviso sobre ${codigoCorto(l.entidad_id)}`);
    case "planograma.sugerencia_pospuesta":
      return de(`Dejaste para el mes que viene la sugerencia de reparto de ${e}`, `dejó para el mes que viene la sugerencia de reparto de ${e}`);
    case "planograma.sugerencia_pospuesta_deshecha":
      return de(`Deshiciste «Ahora no» de la sugerencia de reparto de ${e}`, `deshizo «Ahora no» de la sugerencia de reparto de ${e}`);
    case "venta.reenviada": {
      const [esp, prov] = sinElCorreo(l.texto ?? l.detalle).split(" · ");
      return de(`Reenviaste el contrato de ${esp} a ${prov ?? "su proveedor"}`, `reenvió el contrato de ${esp} a ${prov ?? "su proveedor"}`);
    }
  }
  const t = sinElCorreo(l.texto ?? l.detalle);
  const base = t ? `${l.titulo}: ${t}` : l.titulo;
  return tuyo ? base : `${quien}: ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
}

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** Las fechas «antes→después» del detalle. */
function fechasDe(l: LineaDeLaBitacora): [string, string] | null {
  const m = /(\d{4}-\d{2}-\d{2})→(\d{4}-\d{2}-\d{2})/.exec(l.detalle ?? "");
  return m ? [m[1], m[2]] : null;
}
const fechaCorta = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES_CORTOS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const mesDe = (iso: string) => MESES_LARGOS[Number(iso.slice(5, 7)) - 1];

/** «Terminaste toda la venta: 3 muebles quedaron libres. Les avisamos por
 *  correo a …» (ronda 15, dibujo 08), del detalle de `venta.terminada`:
 *  «códigos · alcance · N muebles · avisados: …». */
function fraseDeTerminar(l: LineaDeLaBitacora, quien: string): string {
  const [esp = "", alcance = "", n = "", avisados = ""] = sinElCorreo(l.texto ?? l.detalle).split(" · ");
  const cuantos = Number.parseInt(n, 10) || 1;
  const libres = cuantos === 1 ? "quedó libre" : `${cuantos} muebles quedaron libres`;
  const que = alcance === "toda la venta" ? `toda la venta: ${libres}` : alcance.startsWith("el contrato con ")
    ? `${alcance}: ${libres}` : `el contrato de ${esp}: ${libres}`;
  const a = avisados.startsWith("avisados: ") ? ` Les avisamos por correo a ${avisados.slice(10).replace(/, ([^,]*)$/, " y $1")}.`
    : avisados.startsWith("sede de ejemplo") ? " En la sede de ejemplo no salió ningún correo." : avisados ? " No salió ningún correo." : "";
  return l.tuyo ? `Terminaste ${que}.${a}` : `${quien} terminó ${que}.${a}`;
}

/** «Editaste el contrato con …: 2 muebles. Les avisamos por correo a …», del
 *  detalle de `venta.editada`: «códigos · el contrato con … · N muebles · avisados: …». */
function fraseDeEditar(l: LineaDeLaBitacora, quien: string): string {
  const [, alcance = "", n = "", avisados = ""] = sinElCorreo(l.texto ?? l.detalle).split(" · ");
  const cuantos = Number.parseInt(n, 10) || 1;
  const que = `${alcance || "un contrato"}: ${cuantos === 1 ? "1 mueble" : `${cuantos} muebles`}`;
  const a = avisados.startsWith("avisados: ") ? ` Les avisamos por correo a ${avisados.slice(10).replace(/, ([^,]*)$/, " y $1")}.`
    : avisados.startsWith("sede de ejemplo") ? " En la sede de ejemplo no salió ningún correo." : avisados ? " No salió ningún correo." : "";
  return l.tuyo ? `Editaste ${que}.${a}` : `${quien} editó ${que}.${a}`;
}

/** Terminar varios muebles de una venta anota su `venta.terminada` y una
 *  `contrato.baja` por mueble: «Hecho hoy» muestra una sola fila, como el
 *  dibujo. Las bajas de esa misma acción (mismos espacios, mismo momento) no
 *  salen aparte. */
export function sinLasBajasDeUnaVenta<T extends LineaDeLaBitacora>(ls: readonly T[]): T[] {
  // Lo mismo con editar el contrato entero (2026-12-31): `venta.editada` y un
  // `contrato.editado` por mueble, una sola fila.
  const de = { "contrato.baja": "venta.terminada", "contrato.editado": "venta.editada" } as Record<string, string>;
  const ventas = ls.filter((l) => l.accion === "venta.terminada" || l.accion === "venta.editada");
  if (!ventas.length) return [...ls];
  return ls.filter((l) => {
    const suya = de[l.accion];
    if (!suya) return true;
    const esp = (l.detalle ?? "").split(" · ")[0].trim();
    return !ventas.some((v) => v.accion === suya && Math.abs(Date.parse(v.at) - Date.parse(l.at)) < 10_000
      && (v.detalle ?? "").split(" · ")[0].split(",").map((x) => x.trim()).includes(esp));
  });
}

/** «8:05 a. m.», la hora de Colombia. */
export function horaDe(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(t);
}

/** El renglón de abajo: «Tú · 8:05 a. m.»; de otra persona, la hora sola (su nombre ya va en la frase). */
export function cuandoYQuien(l: LineaDeLaBitacora): string {
  return `${l.tuyo ? "Tú · " : ""}${horaDe(l.at)}`;
}

/** Las líneas de «Hecho hoy» de un panel: sin ingresos ni descargas, la más
 *  nueva arriba. Cada panel muestra lo suyo (etapa 5 E): el de planogramas, lo
 *  de sus planogramas; el de ventas, lo demás. */
export function lineasDeHechoHoy<T extends LineaDeLaBitacora>(ls: readonly T[], panel: DeQuePanel = "ventas"): T[] {
  return sinLasBajasDeUnaVenta(ls).filter((l) => !NO_VA(l.accion) && esDePlanogramas(l.accion) === (panel === "planogramas"))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
}

/** El inicio del día de hoy en Colombia, como instante ISO (para `desde`). */
export function inicioDelDia(ahora: number = Date.now()): string {
  const dia = new Date(ahora - 5 * 3_600_000).toISOString().slice(0, 10);
  return `${dia}T05:00:00Z`;
}

/** Cerrado, «Hecho hoy» muestra las últimas 5 (ronda 18, pedido del dueño). */
export const HECHO_VISIBLES = 5;

/**
 * Lo que se ve de «Hecho hoy» (ronda 18, MAPA §20): cerrado, las 5 últimas y
 * al pie «Las 5 últimas de 9.» con «Ver todo (9)»; abierto, todo lo de hoy,
 * «Todo lo de hoy: 9 acciones.» con «Ver menos». Con 5 o menos no hay pie.
 */
export function hechoALaVista<T>(ls: readonly T[], todo: boolean): { filas: T[]; pie: { texto: string; enlace: string } | null } {
  if (ls.length <= HECHO_VISIBLES) return { filas: [...ls], pie: null };
  if (todo) return { filas: [...ls], pie: { texto: `Todo lo de hoy: ${ls.length} ${ls.length === 1 ? "acción" : "acciones"}.`, enlace: "Ver menos" } };
  return { filas: ls.slice(0, HECHO_VISIBLES), pie: { texto: `Las ${HECHO_VISIBLES} últimas de ${ls.length}.`, enlace: `Ver todo (${ls.length})` } };
}
