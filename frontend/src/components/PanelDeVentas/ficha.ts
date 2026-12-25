/**
 * La ficha del contrato (etapa 5 B del rediseño; dibujo aprobado, MAPA §3.2,
 * ronda 15 dibujos 01 a 08 y ronda 16 dibujos 17 a 19): la regla, sin React.
 *
 * Es la ficha de **una venta**: un contrato por proveedor («2 contratos, uno
 * por proveedor»). Lo que se ve de cada mueble —lo que suma al mes, su armado,
 * en qué va— es la MISMA línea del Panel de ventas (`ventas.ts`): la ficha no
 * cuenta nada de otra manera. Del servidor (`GET /api/ventas/{clave}`) sale
 * sólo qué líneas son de la venta y el correo de cada proveedor.
 *
 * Como en el panel, sale lo que cuenta: vigente, por empezar, apartado o
 * vencido en el último mes. Lo terminado se lee en «Historial».
 *
 * Puro: lo corre `scripts/probar-paneles.mjs`.
 */
import { etapaDe, fecha, plural, type Etapa, type LineaDelPanel } from "./ventas";

/** Lo que el servidor dice de cada línea de la venta (sin plata). */
export interface LineaDelServidor {
  clave: string;
  lease_id: number | null;
  reserva_id: number | null;
  proveedor_id: number;
  proveedor: string | null;
  correo_proveedor: string | null;
  vigente: boolean;
}

export interface MuebleDeLaFicha {
  clave: string;
  linea: LineaDelPanel;
  etapa: Etapa;
}

export interface ContratoDeLaFicha {
  proveedorId: number;
  proveedor: string;
  correo: string | null;
  muebles: MuebleDeLaFicha[];
}

/** Los contratos de la venta (uno por proveedor), con sus muebles vivos. */
export function armarLaFicha(lineas: readonly LineaDelServidor[], panel: readonly LineaDelPanel[], hoy: string): ContratoDeLaFicha[] {
  const fuera: ContratoDeLaFicha[] = [];
  for (const x of lineas) {
    const l = panel.find((p) => (x.lease_id !== null && p.leaseId === x.lease_id) || (x.reserva_id !== null && p.reservaId === x.reserva_id));
    if (!l) continue;
    const etapa = etapaDe(l, hoy);
    if (!etapa) continue;
    let c = fuera.find((y) => y.proveedorId === x.proveedor_id);
    if (!c) {
      c = { proveedorId: x.proveedor_id, proveedor: x.proveedor ?? l.proveedor, correo: x.correo_proveedor, muebles: [] };
      fuera.push(c);
    }
    c.muebles.push({ clave: x.clave, linea: l, etapa });
  }
  return fuera;
}

export const listaY = (a: readonly string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} y ${a[a.length - 1]}` : a[0] ?? "");

/** Cómo se nombra un mueble en la ficha: su código, y su parte de la cara. */
export const nombreDelMueble = (l: LineaDelPanel) => `${l.nombre}${l.esParticipacion && l.pct !== null ? `, el ${l.pct} %` : ""}`;

export function muebles(cs: readonly ContratoDeLaFicha[]): MuebleDeLaFicha[] {
  return cs.flatMap((c) => c.muebles);
}

/** El título: los muebles de la venta («GON-01·A, PUN-04 y PUN-06»). */
export function tituloDeLaFicha(cs: readonly ContratoDeLaFicha[]): string {
  return listaY(muebles(cs).map((m) => nombreDelMueble(m.linea)));
}

/** La insignia: «Apartado», «En parte» (alguna participación) o «Vendido». */
export function estadoDeLaVenta(cs: readonly ContratoDeLaFicha[]): "Apartado" | "En parte" | "Vendido" {
  const ms = muebles(cs);
  if (ms.length && ms.every((m) => m.linea.apartado)) return "Apartado";
  return ms.some((m) => m.linea.esParticipacion) ? "En parte" : "Vendido";
}

/** En qué va un mueble (la columna de «Muebles y fechas»). */
export function estadoDelMueble(m: MuebleDeLaFicha): string {
  const a = m.linea.armado.estado;
  const ARMADO: Partial<Record<typeof a, string>> = {
    foto: "Foto por revisar", armar: "Por armar", otra: "Otra foto pedida", dibujo: "Falta el dibujo",
    nosepudo: "No se pudo armar", aprobado: "Aprobado",
  };
  if (m.etapa === "apartado") return `Apartado hasta el ${fecha(m.linea.caduca)}`;
  if (m.etapa === "vencido") return `Terminó el ${fecha(m.linea.hasta)}`;
  if (m.etapa === "firmado") return `Empieza el ${fecha(m.linea.desde)}`;
  return ARMADO[a] ?? (m.etapa === "porvencer" ? `Vence el ${fecha(m.linea.hasta)}` : "Vigente");
}

/** Se termina un contrato vivo: ni un apartado (se cancela) ni lo ya vencido. */
export const seTermina = (m: MuebleDeLaFicha) => m.linea.leaseId !== null && !m.linea.apartado && m.etapa !== "vencido";

export type Alcance = "linea" | "contrato" | "venta";

export interface OpcionDeTerminar {
  alcance: Alcance;
  texto: string;
  /** Las claves (`c12`) de lo que se termina. */
  claves: string[];
}

/**
 * «Qué se termina» (ronda 15, dibujos 02 a 04), desde un mueble: «Solo la …»
 * (si la venta tiene más de uno), «El contrato con …: N muebles» (si ese
 * proveedor tiene más de uno) y «Toda la venta: N muebles de M proveedores»
 * (si hay más de un proveedor).
 */
export function opcionesParaTerminar(cs: readonly ContratoDeLaFicha[], desde: MuebleDeLaFicha): OpcionDeTerminar[] {
  const vivos = cs.map((c) => ({ ...c, muebles: c.muebles.filter(seTermina) })).filter((c) => c.muebles.length);
  const todos = muebles(vivos);
  const suyo = vivos.find((c) => c.muebles.some((m) => m.clave === desde.clave));
  const L: OpcionDeTerminar[] = [];
  L.push({ alcance: "linea", texto: `Solo la ${nombreDelMueble(desde.linea)}`, claves: [desde.clave] });
  if (suyo && suyo.muebles.length > 1) {
    L.push({ alcance: "contrato", texto: `El contrato con ${suyo.proveedor}: ${plural(suyo.muebles.length, "mueble", "muebles")}`, claves: suyo.muebles.map((m) => m.clave) });
  }
  if (vivos.length > 1) {
    L.push({ alcance: "venta", texto: `Toda la venta: ${plural(todos.length, "mueble", "muebles")} de ${plural(vivos.length, "proveedor", "proveedores")}`, claves: todos.map((m) => m.clave) });
  }
  return L;
}

/** El botón de la barra: con un mueble, un botón; con varios, un menú. */
export function menuDeTerminar(cs: readonly ContratoDeLaFicha[]): { texto: string; desde: MuebleDeLaFicha; alcance: Alcance }[] {
  const vivos = cs.map((c) => ({ ...c, muebles: c.muebles.filter(seTermina) })).filter((c) => c.muebles.length);
  const todos = muebles(vivos);
  if (todos.length <= 1) return todos.map((m) => ({ texto: "Terminar contrato", desde: m, alcance: "linea" as const }));
  const L = todos.map((m) => ({ texto: `Solo la ${nombreDelMueble(m.linea)}…`, desde: m, alcance: "linea" as Alcance }));
  for (const c of vivos) {
    if (c.muebles.length > 1) L.push({ texto: `El contrato con ${c.proveedor}: ${plural(c.muebles.length, "mueble", "muebles")}…`, desde: c.muebles[0], alcance: "contrato" });
  }
  if (vivos.length > 1) L.push({ texto: `Toda la venta: ${plural(todos.length, "mueble", "muebles")}…`, desde: todos[0], alcance: "venta" });
  return L;
}

export function tituloDeTerminar(al: Alcance, desde: MuebleDeLaFicha, proveedor: string): string {
  return al === "venta" ? "¿Terminar toda la venta?" : al === "contrato" ? `¿Terminar el contrato con ${proveedor}?`
    : `¿Terminar el contrato de la ${nombreDelMueble(desde.linea)}?`;
}

/** A quién se le avisó, en palabras (el aviso de abajo y «Hecho hoy»). */
export function quienesAvisados(a: {
  sede_de_ejemplo: boolean; correo_listo: boolean;
  proveedores: { proveedor: string | null; al_proveedor: unknown }[];
  quien_monta: { a_quien_monta: unknown } | null;
}, quienMonta: string): string {
  if (a.sede_de_ejemplo) return "En la sede de ejemplo no salió ningún correo.";
  if (!a.correo_listo) return "No salió ningún correo: el envío no está configurado.";
  const q = a.proveedores.filter((p) => p.al_proveedor).map((p) => p.proveedor ?? "el proveedor");
  if (a.quien_monta?.a_quien_monta) q.push(quienMonta);
  return q.length ? `Les avisamos por correo a ${listaY(q)}.` : "No salió ningún correo.";
}

/** «Terminaste toda la venta: 3 muebles quedaron libres.» */
export function fraseDeTerminado(al: Alcance, n: number, desde: MuebleDeLaFicha, proveedor: string): string {
  const libres = plural(n, "mueble quedó libre", "muebles quedaron libres");
  return al === "venta" ? `Terminaste toda la venta: ${libres}.` : al === "contrato" ? `Terminaste el contrato con ${proveedor}: ${libres}.`
    : `Terminaste el contrato de la ${nombreDelMueble(desde.linea)}: quedó libre.`;
}

/** «Hasta cuándo» del resumen: el último día, y «(el último)» si son distintos. */
export function hastaCuando(cs: readonly ContratoDeLaFicha[]): { hasta: string; distintas: boolean; apartado: string | null } {
  const ms = muebles(cs);
  if (ms.length && ms.every((m) => m.linea.apartado)) return { hasta: "", distintas: false, apartado: ms.map((m) => m.linea.caduca ?? "").sort()[0] };
  const h = ms.map((m) => m.linea.hasta).sort();
  return { hasta: h[h.length - 1] ?? "", distintas: new Set(h).size > 1, apartado: null };
}

/** La pestaña pedida en la dirección (`?tab=`), o la primera. */
export type Pestana = "muebles" | "cobro" | "correos" | "archivos" | "historial";
export const PESTANAS_DE_LA_FICHA: readonly [Pestana, string][] = [
  ["muebles", "Muebles y fechas"], ["cobro", "Cobro"], ["correos", "Correos"], ["archivos", "Archivos"], ["historial", "Historial"],
];
export function pestanaDe(search: string): Pestana {
  const t = new URLSearchParams(search).get("tab");
  return (PESTANAS_DE_LA_FICHA.find(([k]) => k === t)?.[0]) ?? "muebles";
}
