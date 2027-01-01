/**
 * El Panel de ventas (etapa 5 A del rediseño; dibujo aprobado en las rondas 9 a
 * 16, `features/usabilidad/prototipo/`, MAPA §3.1 y §18): la regla, sin React.
 *
 * **Se cuentan muebles vendidos** (MAPA, «Las cuentas de los paneles»): cada
 * línea de contrato vigente, por empezar, apartada o vencida en el último mes.
 * Cada una cae en UNA columna —«Te toca a ti», «Esperando a otros» o «Todo
 * bien»— o en la línea «Ya terminó». Las insignias de la pestaña y «Tus sedes»
 * cuentan «Te toca a ti» con esta misma cuenta (`cuentaDelPanel`).
 *
 * **Un contrato es una venta × un proveedor** (etapa 4 B): las líneas de una
 * venta de dos proveedores son dos contratos; un contrato de antes, sin venta,
 * es uno solo («venta de uno»).
 *
 * No se calcula nada de otra manera: lo que entra lo arma `DashboardView` con
 * las cuentas de siempre (los contratos de la sede, las reservas, el montaje,
 * lo que espera planometría o zona, los cortes). La prueba es
 * `scripts/probar-paneles.mjs`.
 */

export type Grupo = "tu" | "otros" | "bien" | "fin";

/** El armado de un mueble, como lo dice «Revisar el armado». */
export type EstadoDelArmado =
  | "sin"        // nada pendiente (o un contrato de antes, sin tarea de armado)
  | "dibujo"     // falta la foto o el dibujo de cómo debe quedar (la planometría)
  | "armar"      // se le mandó a quien monta y todavía no hay foto
  | "otra"       // se pidió otra foto
  | "foto"       // llegó la foto: por revisar
  | "nosepudo"   // quien monta avisó que no se pudo
  | "aprobado";

export type Accion =
  | "revisar-foto" | "firmar" | "renovar" | "subir-dibujo" | "resolver" | "ubicar" | "anotar" | "recordar" | "ver-armado";

/** Lo que dice el botón de cada acción (el dibujo, `botonDe`): el de la tarjeta
 *  del panel y el de «Tus sedes» (etapa 5 F) dicen lo mismo. */
export function textoDelBoton(a: Accion, quienMonta: string): string {
  const T: Record<Accion, string> = {
    "revisar-foto": "Revisar la foto", firmar: "Firmar contrato", renovar: "Renovar", "subir-dibujo": "Subir el dibujo",
    resolver: "Resolver", ubicar: "Ubicarla en la cara", anotar: "Anotar las ventas", recordar: `Recordarle a ${quienMonta}`,
    "ver-armado": "Ver el armado",
  };
  return T[a];
}

/** Un mueble vendido: una línea de contrato o un apartado. */
export interface LineaDelPanel {
  clave: string;
  leaseId: number | null;
  reservaId: number | null;
  /** La venta de la etapa 4 B, o null: un contrato de antes es una «venta de uno». */
  ventaId: number | null;
  fixtureId: string | null;
  cara: "A" | "B";
  /** Cómo se llama: el código del mueble con su cara y su parte («GON-01·A·PC2»). */
  nombre: string;
  /** El código completo (`SEDE-GON-01-PC2`): el de los reportes y los avisos. */
  codigoCompleto: string;
  /** El tipo de mueble («Punta de góndola»), para la tabla. */
  tipo: string;
  proveedor: string;
  marca: string;
  desde: string;
  hasta: string;
  apartado: boolean;
  /** El último día que se sostiene el apartado. */
  caduca: string | null;
  /** Lo que suma al mes: lo contratado; por % de las ventas, lo del último corte (o 0). */
  alMes: number;
  porVentas: boolean;
  /** Una participación: su % de la cara (o null si no se sabe). */
  pct: number | null;
  esParticipacion: boolean;
  tarifa: number | null;
  bajoTarifa: boolean;
  armado: {
    estado: EstadoDelArmado;
    /** Desde cuándo espera: el arranque (por armar) o el día en que se pidió otra foto. */
    desde?: string | null;
    montajeId?: number | null;
    motivo?: string | null;
    /** Cuándo llegó el reporte, como se lee («hoy a las 8:12 a. m.»). */
    en?: string | null;
    /** Quién lo reportó (su nombre o su correo). */
    por?: string | null;
    /** La foto del reporte. */
    fotoId?: number | null;
  };
  /** Una participación sin ubicar en la cara (su aviso de montaje espera la zona). */
  sinUbicar: boolean;
  /** El corte vencido sin anotar, con su mes («octubre») y su clave de aviso;
   *  su periodo y el % para «Anotar las ventas» (etapa 5 C). */
  corte: { mes: string; aviso: string; desde?: string; hasta?: string; porcentaje?: number } | null;
  siguienteFirmado: boolean;
  /** Ya se le recordó hoy a quien monta («Hecho hoy»). */
  recordadoHoy: boolean;
}

/** Con 14 días o más sin armado, sube a «Te toca a ti» (ronda 16, decisión del dueño). */
export const DIAS_DE_ATRASO = 14;
/** «Ya terminó»: lo vencido en el último mes. */
export const DIAS_YA_TERMINO = 30;
/** El tablero muestra hasta 4 por columna (3 en «Todo bien»). */
export const EN_LA_COLUMNA = { tu: 4, otros: 4, bien: 3 } as const;
/** La tabla, de a 6 contratos. */
export const POR_PAGINA = 6;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «16 dic 2026». */
export function fecha(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1]} ${m[1]}` : (iso ?? "");
}

/** Plata completa, sin abreviar: «$ 1.800.000». */
export function pesos(n: number): string {
  return "$ " + Math.round(n).toLocaleString("es-CO");
}

function aDia(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Días de `a` a `b` (b − a). */
export function dias(a: string, b: string): number {
  return Math.round(aDia(b) - aDia(a));
}

export function masDias(iso: string, n: number): string {
  return new Date((aDia(iso) + n) * 86_400_000).toISOString().slice(0, 10);
}

/** «en 3 días», «hoy», «mañana». */
export function enDias(n: number): string {
  return n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`;
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** La etapa de una línea (la de la tabla «Qué pasa» y el orden). */
export type Etapa = "apartado" | "firmado" | "armar" | "foto" | "vigente" | "porvencer" | "vencido";
export const ETAPAS: readonly Etapa[] = ["apartado", "firmado", "armar", "foto", "vigente", "porvencer", "vencido"];
/** El nombre de cada etapa (spec §3.6; el dibujo, `ETAPAS_V`): lo que dice el
 *  buscador de cada contrato («vigente, hasta el 31 jul 2027»). */
export const NOMBRE_DE_LA_ETAPA: Record<Etapa, string> = {
  apartado: "Apartado", firmado: "Firmado", armar: "Por armar", foto: "Foto por revisar", vigente: "Vigente", porvencer: "Por vencer", vencido: "Vencido o renovado",
};

/** La etapa, o null si la línea ya no cuenta (un apartado que caducó, lo vencido hace más de un mes). */
export function etapaDe(l: LineaDelPanel, hoy: string): Etapa | null {
  if (l.apartado) return l.caduca && l.caduca >= hoy ? "apartado" : null;
  if (l.hasta < hoy) return dias(l.hasta, hoy) <= DIAS_YA_TERMINO ? "vencido" : null;
  if (l.desde > hoy) return "firmado";
  if (["armar", "otra", "dibujo", "nosepudo"].includes(l.armado.estado)) return "armar";
  if (l.armado.estado === "foto") return "foto";
  return !l.siguienteFirmado && dias(hoy, l.hasta) <= 30 ? "porvencer" : "vigente";
}

/** Lo que una línea tiene para hacer, de lo más urgente a lo menos: el primero
 *  decide su columna, su frase y su botón; los demás son «y N más». */
export interface Cosa { grupo: Grupo; frase: string; accion: Accion | null }

/** Cuántos días lleva esperando el armado (o 0 si no espera). */
export function atraso(l: LineaDelPanel, hoy: string): number {
  if (l.apartado || l.desde > hoy || l.hasta < hoy) return 0;
  if (l.armado.estado !== "armar" && l.armado.estado !== "otra") return 0;
  return Math.max(0, dias(l.armado.desde ?? l.desde, hoy));
}

export function cosasDe(l: LineaDelPanel, hoy: string, quienMonta: string): Cosa[] {
  const e = etapaDe(l, hoy);
  if (e === null) return [];
  if (e === "apartado") return [{ grupo: "tu", frase: `Firmarlo antes del ${fecha(masDias(l.caduca!, 1))}`, accion: "firmar" }];
  if (e === "vencido") return [{ grupo: "fin", frase: `Terminó el ${fecha(l.hasta)}`, accion: null }];
  const cosas: Cosa[] = [];
  // Lo que es de quien administra antes de que alguien pueda armar: el dibujo
  // y la zona. Un mueble recién vendido, sin dibujo, ya te toca (MAPA §3.1).
  if (l.armado.estado === "dibujo") cosas.push({ grupo: "tu", frase: "Subir el dibujo del armado", accion: "subir-dibujo" });
  if (l.sinUbicar) cosas.push({ grupo: "tu", frase: "Falta ubicarla en la cara", accion: "ubicar" });
  if (e === "firmado") {
    cosas.push({ grupo: "otros", frase: `Empieza el ${fecha(l.desde)}`, accion: null });
    return cosas;
  }
  const n = atraso(l, hoy);
  if (l.armado.estado === "nosepudo") {
    cosas.push({ grupo: "tu", frase: `No se pudo armar${l.armado.motivo ? `: ${l.armado.motivo.charAt(0).toLowerCase()}${l.armado.motivo.slice(1)}` : ""}`, accion: "resolver" });
  } else if (l.armado.estado === "armar" || l.armado.estado === "otra") {
    const pedida = l.armado.estado === "otra";
    if (n >= DIAS_DE_ATRASO) {
      cosas.push({
        grupo: "tu",
        frase: `${pedida ? `Lleva ${n} días sin mandar otra foto` : `Lleva ${n} días sin armar`}${l.recordadoHoy ? " · le recordaste hoy" : ""}`,
        accion: l.recordadoHoy ? "ver-armado" : "recordar",
      });
    } else {
      cosas.push({ grupo: "otros", frase: pedida ? `${quienMonta} manda otra foto` : `Lo arma ${quienMonta}`, accion: l.recordadoHoy ? null : "recordar" });
    }
  } else if (l.armado.estado === "foto") {
    cosas.push({ grupo: "tu", frase: "Revisar la foto", accion: "revisar-foto" });
  }
  if (l.corte) cosas.push({ grupo: "tu", frase: `Anotar las ventas de ${l.corte.mes}`, accion: "anotar" });
  // Lo que vence en 30 días se renueva aunque todavía se esté armando.
  if (!l.siguienteFirmado && dias(hoy, l.hasta) <= 30) cosas.push({ grupo: "tu", frase: `Vence el ${fecha(l.hasta)}: renovar u ofrecer`, accion: "renovar" });
  if (cosas.length === 0) cosas.push({ grupo: "bien", frase: `Vence el ${fecha(l.hasta)}`, accion: null });
  return cosas;
}

/** Una tarjeta del tablero: la línea, su columna, su frase, su botón y «y N más». */
export interface Tarjeta {
  linea: LineaDelPanel;
  grupo: Grupo;
  frase: string;
  accion: Accion | null;
  mas: number;
  etapa: Etapa;
}

export function tarjetaDe(l: LineaDelPanel, hoy: string, quienMonta: string): Tarjeta | null {
  const cosas = cosasDe(l, hoy, quienMonta);
  const etapa = etapaDe(l, hoy);
  if (!cosas.length || !etapa) return null;
  // Lo de «Esperando a otros» (el armado de quien monta) no tapa lo que te
  // toca: con algo tuyo, la tarjeta va en tu columna (como `cuentaV`).
  const primera = cosas.find((c) => c.grupo === "tu") ?? cosas[0];
  const mas = cosas.filter((c) => c !== primera && c.grupo === "tu").length;
  return { linea: l, grupo: primera.grupo, frase: primera.frase, accion: primera.accion, mas, etapa };
}

/** El orden de «Te toca a ti»: lo que más apura arriba (el dibujo: foto, el
 *  armado atrasado, el apartado, lo que vence). */
const URGENCIA: Record<Accion, number> = {
  "revisar-foto": 0, recordar: 1, "ver-armado": 1, resolver: 2, firmar: 3, "subir-dibujo": 4, renovar: 5, ubicar: 6, anotar: 7,
};

export interface Tablero {
  tu: Tarjeta[];
  otros: Tarjeta[];
  bien: Tarjeta[];
  fin: Tarjeta[];
  total: number;
}

export function tablero(lineas: readonly LineaDelPanel[], hoy: string, quienMonta: string): Tablero {
  const ts = lineas.map((l) => tarjetaDe(l, hoy, quienMonta)).filter((t): t is Tarjeta => t !== null);
  const de = (g: Grupo) => ts.filter((t) => t.grupo === g);
  const fechaDeAccion = (t: Tarjeta) => (t.accion === "firmar" ? t.linea.caduca ?? "" : t.accion === "renovar" ? t.linea.hasta : t.linea.desde);
  return {
    tu: de("tu").sort((a, b) => URGENCIA[a.accion!] - URGENCIA[b.accion!] || fechaDeAccion(a).localeCompare(fechaDeAccion(b)) || a.linea.nombre.localeCompare(b.linea.nombre, "es")),
    otros: de("otros").sort((a, b) => a.linea.desde.localeCompare(b.linea.desde) || a.linea.nombre.localeCompare(b.linea.nombre, "es")),
    bien: de("bien").sort((a, b) => a.linea.hasta.localeCompare(b.linea.hasta) || a.linea.nombre.localeCompare(b.linea.nombre, "es")),
    fin: de("fin").sort((a, b) => b.linea.hasta.localeCompare(a.linea.hasta)),
    total: ts.length,
  };
}

/** La clave de su contrato: la venta × el proveedor; sin venta, la línea sola. */
export function claveDeContrato(l: Pick<LineaDelPanel, "ventaId" | "proveedor" | "leaseId" | "reservaId" | "clave">): string {
  if (l.ventaId !== null) return `v${l.ventaId}|${l.proveedor.trim().toLowerCase()}`;
  return l.leaseId !== null ? `l${l.leaseId}` : l.reservaId !== null ? `r${l.reservaId}` : `k${l.clave}`;
}

/** Las líneas agrupadas por contrato, en el orden en que llegan. */
export function agrupar<T extends Pick<LineaDelPanel, "ventaId" | "proveedor" | "leaseId" | "reservaId" | "clave">>(ls: readonly T[]): T[][] {
  const m = new Map<string, T[]>();
  for (const l of ls) {
    const k = claveDeContrato(l);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(l);
  }
  return [...m.values()];
}

/** La frase que suma, en una línea: «14 muebles vendidos en 12 contratos: 6 te
 *  tocan a ti, 3 esperan a otros, 4 van bien y 1 ya terminó». */
export function fraseDelPanel(t: Tablero, contratos: number): string {
  const partes = [
    `${t.tu.length} ${t.tu.length === 1 ? "te toca a ti" : "te tocan a ti"}`,
    `${t.otros.length} ${t.otros.length === 1 ? "espera a otros" : "esperan a otros"}`,
    `${t.bien.length} ${t.bien.length === 1 ? "va bien" : "van bien"}`,
  ];
  if (t.fin.length) partes.push(`${t.fin.length} ${t.fin.length === 1 ? "ya terminó" : "ya terminaron"}`);
  return `${plural(t.total, "mueble vendido", "muebles vendidos")} en ${plural(contratos, "contrato", "contratos")}: ${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}.`;
}

/** Las vistas guardadas de la tabla (los chips), en el orden del dibujo. */
export type Vista = "" | "v7" | "v30" | "v90" | "armar" | "bajo" | "pct";
export const VISTAS: readonly { id: Vista; texto: string }[] = [
  { id: "", texto: "Todos" },
  { id: "v7", texto: "Vence en 7 días" },
  { id: "v30", texto: "Vence en 30 días" },
  { id: "v90", texto: "Vence en 90 días" },
  { id: "armar", texto: "Por armar" },
  { id: "bajo", texto: "Bajo la tarifa" },
  { id: "pct", texto: "Por % de la cara" },
];

export type Orden = "vence" | "-vence" | "espacio" | "-espacio" | "proveedor" | "-proveedor" | "mes" | "-mes" | "etapa" | "-etapa";

export interface FiltroDeTabla { vista: Vista; busca: string; grupo: Grupo | ""; orden: Orden }

/** Las tarjetas (una por mueble) de lo que muestra la tabla con ese filtro. */
export function filasDeLaTabla(ts: readonly Tarjeta[], hoy: string, f: FiltroDeTabla): Tarjeta[] {
  const vence = (t: Tarjeta, n: number) => {
    const l = t.linea;
    return !l.apartado && l.desde <= hoy && l.hasta >= hoy && dias(hoy, l.hasta) <= n;
  };
  let L = [...ts];
  if (f.vista === "v7") L = L.filter((t) => vence(t, 7));
  if (f.vista === "v30") L = L.filter((t) => vence(t, 30));
  if (f.vista === "v90") L = L.filter((t) => vence(t, 90));
  if (f.vista === "armar") L = L.filter((t) => t.etapa === "armar");
  if (f.vista === "bajo") L = L.filter((t) => t.linea.bajoTarifa && !t.linea.apartado && t.linea.hasta >= hoy);
  if (f.vista === "pct") L = L.filter((t) => t.linea.esParticipacion);
  const q = f.busca.trim().toLowerCase();
  if (q) L = L.filter((t) => `${t.linea.nombre} ${t.linea.codigoCompleto} ${t.linea.tipo} ${t.linea.proveedor}`.toLowerCase().includes(q));
  if (f.grupo) L = L.filter((t) => t.grupo === f.grupo);
  const campo = f.orden.replace("-", "") as "vence" | "espacio" | "proveedor" | "mes" | "etapa";
  const sig = f.orden.startsWith("-") ? -1 : 1;
  const val = (t: Tarjeta): string | number =>
    campo === "espacio" ? t.linea.nombre : campo === "proveedor" ? t.linea.proveedor : campo === "mes" ? t.linea.alMes
      : campo === "etapa" ? ETAPAS.indexOf(t.etapa) : (t.linea.apartado ? t.linea.caduca ?? t.linea.hasta : t.linea.hasta);
  L.sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
    return c * sig || a.linea.nombre.localeCompare(b.linea.nombre, "es");
  });
  return L;
}

/** «Vigentes hoy» de la tabla: lo que corre hoy se suma; lo apartado, lo que
 *  empieza después y lo vencido va aparte («· N no se suman»). Suma lo mismo
 *  que «Valor contratado» con la vista «Todos». */
export function vigentesHoy(ts: readonly Tarjeta[], hoy: string): { vigentes: Tarjeta[]; contratos: number; suma: number; aparte: Tarjeta[] } {
  const vigentes = ts.filter((t) => !t.linea.apartado && t.linea.desde <= hoy && t.linea.hasta >= hoy);
  return {
    vigentes,
    contratos: agrupar(vigentes.map((t) => t.linea)).length,
    suma: vigentes.reduce((a, t) => a + t.linea.alMes, 0),
    aparte: ts.filter((t) => !vigentes.includes(t)),
  };
}

/** Lo que dice la «i» de «no se suman»: cada uno con por qué. */
export function textoDeLoQueNoSeSuma(aparte: readonly Tarjeta[], hoy: string): string {
  const uno = (t: Tarjeta) => {
    const l = t.linea;
    if (l.apartado) return `${l.nombre} apartada sin firmar (${pesos(l.alMes)})`;
    if (l.desde > hoy) return `${l.nombre}, que empieza el ${fecha(l.desde)} (${pesos(l.alMes)})`;
    return `${l.nombre}, vencida el ${fecha(l.hasta)} (${pesos(l.alMes)})`;
  };
  const xs = aparte.map(uno);
  const lista = xs.length > 1 ? `${xs.slice(0, -1).join("; ")} y ${xs[xs.length - 1]}` : xs[0] ?? "";
  return `${lista}. No cuentan en el total: todavía no rigen o ya vencieron.`;
}

/** Lo que vence de un contrato en la tabla: «en 3 días», «empieza en 25 días», «venció», «se suelta mañana». */
export function venceTexto(l: LineaDelPanel, hoy: string): { principal: string; fecha: string; urgente: boolean } {
  if (l.apartado && l.caduca) {
    const n = dias(hoy, l.caduca);
    return { principal: `se suelta ${enDias(n)}`, fecha: fecha(l.caduca), urgente: n <= 3 };
  }
  if (l.desde > hoy) return { principal: `empieza ${enDias(dias(hoy, l.desde))}`, fecha: fecha(l.desde), urgente: false };
  if (l.hasta < hoy) return { principal: "venció", fecha: fecha(l.hasta), urgente: false };
  const n = dias(hoy, l.hasta);
  return { principal: enDias(n), fecha: fecha(l.hasta), urgente: n <= 7 };
}

/** «Te toca a ti» de ventas: lo que cuentan la insignia de la pestaña y «Tus sedes». */
export function cuentaDelPanel(lineas: readonly LineaDelPanel[], hoy: string): number {
  return tablero(lineas, hoy, "").tu.length;
}

// ─── «Exportar CSV»: el formato de la planilla ────────────────────────────────

/** Las columnas de «Cargar de una planilla» (MAPA §3.6): el CSV sale igual, para
 *  volver a cargarlo. Las fechas, día primero. */
export const COLUMNAS_DEL_CSV = ["Espacio", "Sede", "Proveedor", "Correo", "Marca", "Valor al mes", "Desde", "Hasta", "Nota"] as const;

const diaPrimero = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
const celda = (v: string | number) => {
  const t = String(v ?? "");
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** El CSV de las líneas (con `;`, como lo abre Excel en español). Sin apartados:
 *  la planilla carga contratos. */
export function csvDeLasLineas(ls: readonly LineaDelPanel[], sede: string): string {
  const pre = `${sede.trim().toUpperCase()}-`;
  const corto = (c: string) => (c.toUpperCase().startsWith(pre) ? c.slice(pre.length) : c);
  const filas = ls.filter((l) => !l.apartado).map((l) => [
    corto(l.codigoCompleto), sede, l.proveedor, "", l.marca, l.porVentas ? "" : Math.round(l.alMes), diaPrimero(l.desde), diaPrimero(l.hasta),
    l.porVentas ? "Por % de las ventas" : l.esParticipacion && l.pct !== null ? `${l.pct} % de la cara` : "",
  ]);
  return [COLUMNAS_DEL_CSV.join(";"), ...filas.map((f) => f.map(celda).join(";"))].join("\r\n") + "\r\n";
}

// ─── El menú «⋯» de cada tarjeta (etapa 5 C; MAPA §3.1, ronda 15 dibujo 09) ──

/** Editar el contrato entero de un proveedor con varios muebles (2026-12-31):
 *  lo que el dibujo no muestra editar junto queda apagado y dice por qué. Con
 *  `null`, se puede. `lineas`: los muebles firmados de ese contrato. */
export function motivoSinEditarEntero(lineas: readonly LineaDelPanel[]): string | null {
  if (lineas.some((l) => !l.fixtureId)) return "Uno de sus muebles ya no está en el plano: edita cada mueble desde su «⋯» en la ficha.";
  const caras = new Set(lineas.map((l) => `${l.fixtureId}-${l.cara}`));
  if (caras.size < lineas.length) return "Dos de sus muebles están en la misma cara: edita cada mueble desde su «⋯» en la ficha.";
  if (new Set(lineas.map((l) => l.porVentas)).size > 1) {
    return "Sus muebles se cobran distinto (fijo y por % de las ventas): edita cada mueble desde su «⋯» en la ficha.";
  }
  return null;
}

export type OpcionDelMenu =
  | "ficha" | "dias" | "soltar" | "renovar" | "ofrecer" | "armado" | "recordar" | "anotar" | "cortes" | "cara"
  | "editar" | "reenviar" | "terminar" | "cancelar";

export interface ItemDelMenu { id: OpcionDelMenu; texto: string; peligro?: boolean; deshabilitado?: string }

/** ¿Vence en 30 días y no tiene el siguiente firmado? (lo de «Renovar»). */
export function porRenovar(l: LineaDelPanel, hoy: string): boolean {
  return !l.apartado && l.desde <= hoy && l.hasta >= hoy && !l.siguienteFirmado && dias(hoy, l.hasta) <= 30;
}

/**
 * Lo que trae el «⋯» de una tarjeta, en el orden del dibujo: «Ver la ficha»;
 * según el caso, «Darle 7 días más» y «Soltarlo ya» (apartado), «Renovar» y
 * «Ofrecérsela a otro» (vence en 30 días), «Ver el armado», «Recordarle a …»,
 * «Anotar las ventas», «Ver los cortes», «Dónde va en la cara»; y «Editar el
 * contrato», «Reenviar el contrato» y «Terminar el contrato…» (en un apartado,
 * «Cancelar el apartado…»).
 */
export function menuDeLaTarjeta(t: Tarjeta, hoy: string, quienMonta: string, sinAQuien: string | null): ItemDelMenu[] {
  const l = t.linea, e = t.etapa, a = l.armado.estado;
  const L: ItemDelMenu[] = [{ id: "ficha", texto: "Ver la ficha" }];
  if (e === "apartado") L.push({ id: "dias", texto: "Darle 7 días más" }, { id: "soltar", texto: "Soltarlo ya" });
  if (porRenovar(l, hoy)) L.push({ id: "renovar", texto: "Renovar" }, { id: "ofrecer", texto: "Ofrecérsela a otro" });
  if (e !== "vencido" && e !== "apartado" && ["armar", "otra", "dibujo", "nosepudo", "foto"].includes(a)) L.push({ id: "armado", texto: "Ver el armado" });
  if (e !== "vencido" && (a === "armar" || a === "otra") && !l.recordadoHoy && l.leaseId !== null) {
    L.push({ id: "recordar", texto: `Recordarle a ${quienMonta}`, deshabilitado: sinAQuien ?? undefined });
  }
  if (l.corte && e !== "vencido") L.push({ id: "anotar", texto: "Anotar las ventas" });
  if (l.porVentas && l.leaseId !== null) L.push({ id: "cortes", texto: "Ver los cortes" });
  if (l.esParticipacion && l.fixtureId) L.push({ id: "cara", texto: "Dónde va en la cara" });
  if (e !== "vencido" && e !== "apartado" && l.leaseId !== null) L.push({ id: "editar", texto: "Editar el contrato" }, { id: "reenviar", texto: "Reenviar el contrato" });
  if (e === "apartado") L.push({ id: "cancelar", texto: "Cancelar el apartado…", peligro: true });
  else if (e !== "vencido" && l.leaseId !== null) L.push({ id: "terminar", texto: "Terminar el contrato…", peligro: true });
  return L;
}
