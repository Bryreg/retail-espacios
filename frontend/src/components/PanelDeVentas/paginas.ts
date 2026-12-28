/**
 * Lo que calculan las páginas del Panel de ventas (etapa 5 D): el historial de
 * contratos (MAPA §3.8), la ficha del espacio (§2.5) y la planilla (§3.6).
 * Puro, sin React: lo corre `scripts/probar-paneles.mjs`.
 */
import type { ContratoCerrado, ContratoDelHistorial, EstadoCerrado } from "../../api/spaces";
import type { AvisosContrato } from "../../types";
import { fecha, plural } from "./ventas";

/** El motivo de cada contrato cancelado, de su `contrato.baja` en la bitácora
 *  («SEDE-PUN-07 · marca · motivo: Se cargó mal»). Por id de contrato. */
export function motivosDeLaBitacora(ls: readonly { accion: string; entidad_id?: string | null; detalle?: string | null }[]): Map<number, string> {
  const m = new Map<number, string>();
  for (const l of ls) {
    if (l.accion !== "contrato.baja") continue;
    const id = Number(l.entidad_id);
    const motivo = /·\s*motivo:\s*(.+?)(?:\s·\s[^\s·@]+@[^\s·@]+\.[^\s·@]+)?\s*$/.exec(l.detalle ?? "")?.[1]?.trim();
    if (Number.isFinite(id) && motivo && !m.has(id)) m.set(id, motivo);
  }
  return m;
}

// ── Historial de contratos ──────────────────────────────────────────────────

export type FiltroDelHistorial = "" | EstadoCerrado;
export const CHIPS_DEL_HISTORIAL: readonly [FiltroDelHistorial, string][] = [
  ["", "Todos"], ["terminado", "Terminados"], ["cancelado", "Cancelados"], ["reemplazado", "Reemplazados"],
];

const sinTilde = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Las filas que se ven: por cómo terminó y por lo que se busca (espacio,
 *  proveedor o código; sin tildes ni mayúsculas). `nombreDe` da el código como
 *  se lee y el tipo. */
export function filtrarElHistorial<T extends Pick<ContratoCerrado, "espacio" | "estado" | "proveedor" | "marca">>(
  filas: readonly T[], filtro: FiltroDelHistorial, busca: string, nombreDe: (espacio: string) => { codigo: string; tipo: string },
): T[] {
  const q = sinTilde(busca.trim());
  return filas.filter((f) => {
    if (filtro && f.estado !== filtro) return false;
    if (!q) return true;
    const n = nombreDe(f.espacio);
    return sinTilde(`${n.codigo} ${n.tipo} ${f.espacio} ${f.proveedor ?? ""} ${f.marca ?? ""}`).includes(q);
  });
}

/** Cuántos hay en cada chip (con todo, sin la búsqueda: el dibujo). */
export function cuentasDelHistorial(filas: readonly Pick<ContratoCerrado, "estado">[]): Record<FiltroDelHistorial, number> {
  const c: Record<FiltroDelHistorial, number> = { "": filas.length, terminado: 0, cancelado: 0, reemplazado: 0 };
  for (const f of filas) c[f.estado] += 1;
  return c;
}

/** «Cómo terminó»: «Terminó el 31 may 2026», «Cancelado el 20 feb 2026» o
 *  «Reemplazado el …» (el día de la baja: desde cuándo ya no corre). */
export function comoTermino(f: Pick<ContratoCerrado, "estado" | "hasta" | "cancelado_desde">): string {
  if (f.estado === "terminado") return `Terminó el ${fecha(f.hasta)}`;
  const el = f.cancelado_desde ?? f.hasta;
  return `${f.estado === "cancelado" ? "Cancelado" : "Reemplazado"} el ${fecha(el)}`;
}

// ── La ficha del espacio ────────────────────────────────────────────────────

export interface ApartadoDelEspacio { desde: string; hasta: string; caduca: string; proveedor: string }

export interface FilaDelEspacio {
  clave: string;
  tipo: "contrato" | "apartado";
  /** Es de la cara misma (no de una de sus partes). */
  propio: boolean;
  estado: ContratoDelHistorial["estado"] | "apartado";
  proveedor: string;
  desde: string;
  hasta: string;
  /** Hasta dónde va la barra: lo cancelado, hasta el día antes de la baja. */
  hastaBarra: string;
  alMes: number | null;
  /** «Vigente», «Empieza el …», «Terminó el …», «Cancelado el …», «Apartado». */
  texto: string;
  /** Lo que dice la barra: «Vendido», «Apartado», «Terminó», «Cancelado». */
  barra: string;
  clase: "vendido" | "apartado" | "viejo";
  /** La parte, si es de una parte de la cara («PU2»). */
  parte: string | null;
  motivo: string | null;
  /** La ficha del contrato, si está vivo (`c12`). */
  ficha: string | null;
}

/** Los contratos de un espacio (vivos y viejos, los de sus partes también) y
 *  su apartado vivo, del más nuevo al más viejo. */
export function contratosDelEspacio(
  h: readonly ContratoDelHistorial[], codigo: string, hoy: string, apartado: ApartadoDelEspacio | null, motivos: Map<number, string> = new Map(),
): FilaDelEspacio[] {
  const c = codigo.toUpperCase();
  const fuera: FilaDelEspacio[] = h.map((x) => {
    const propio = x.espacio.toUpperCase() === c;
    const parte = propio ? null : x.espacio.toUpperCase().slice(c.length + 1) || null;
    const vivo = x.estado === "vigente" || x.estado === "proximo";
    const cancelado = x.estado === "cancelado" || x.estado === "reemplazado";
    const texto = x.estado === "vigente" ? "Vigente" : x.estado === "proximo" ? `Empieza el ${fecha(x.desde)}`
      : x.estado === "terminado" ? `Terminó el ${fecha(x.hasta)}` : `${x.estado === "cancelado" ? "Cancelado" : "Reemplazado"}`;
    return {
      clave: `c${x.lease_id}`, tipo: "contrato", propio, estado: x.estado, proveedor: x.proveedor ?? "Sin proveedor",
      desde: x.desde ?? "", hasta: x.hasta ?? "", hastaBarra: x.hasta ?? "",
      alMes: typeof x.valor_al_mes === "number" ? x.valor_al_mes : null,
      texto, barra: vivo ? "Vendido" : cancelado ? "Cancelado" : "Terminó", clase: vivo ? "vendido" : "viejo",
      parte, motivo: motivos.get(x.lease_id) ?? null, ficha: vivo ? `c${x.lease_id}` : null,
    };
  });
  if (apartado) {
    fuera.unshift({
      clave: "apartado", tipo: "apartado", propio: true, estado: "apartado", proveedor: apartado.proveedor || "Sin proveedor",
      desde: apartado.desde, hasta: apartado.hasta, hastaBarra: apartado.caduca < apartado.hasta ? apartado.caduca : apartado.hasta,
      alMes: null, texto: `Apartado hasta el ${fecha(apartado.caduca)}`, barra: "Apartado", clase: "apartado",
      parte: null, motivo: null, ficha: null,
    });
  }
  void hoy;
  return fuera.sort((a, b) => (b.desde || "").localeCompare(a.desde || ""));
}

/** El eje de la línea de tiempo del espacio: de 17 meses antes a 12 meses
 *  después de hoy (jul 2025 a dic 2027 el 16 dic 2026, como el dibujo), con
 *  una raya cada 6 meses (enero y julio). */
export function ejeDeLaLinea(hoy: string): { desde: string; hasta: string; rayas: string[]; x: (iso: string) => number; mes: (iso: string) => string } {
  const [a, m] = hoy.split("-").map(Number);
  const iso = (y: number, mm: number) => {
    const t = new Date(Date.UTC(y, mm - 1, 1));
    return t.toISOString().slice(0, 10);
  };
  const desde = iso(a, m - 17);
  const fin = new Date(Date.UTC(a, m + 12, 0)).toISOString().slice(0, 10);
  const t0 = Date.parse(desde), t1 = Date.parse(fin);
  const x = (d: string) => Math.max(0, Math.min(100, ((Date.parse(d < desde ? desde : d > fin ? fin : d) - t0) / (t1 - t0)) * 100));
  const rayas: string[] = [];
  for (let k = 0; k < 40; k++) {
    const r = iso(a - 2 + Math.floor(k / 2), (k % 2) * 6 + 1);
    if (r > desde && r < fin) rayas.push(r);
  }
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const mes = (d: string) => `${MESES[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  return { desde, hasta: fin, rayas, x, mes };
}

// ── La planilla ─────────────────────────────────────────────────────────────

/** «5 filas. 3 listas, 1 con aviso y 1 no entra.» */
export function resumenDeLaRevision(filas: readonly { estado: "ok" | "aviso" | "error" }[]): string {
  const n = (e: string) => filas.filter((x) => x.estado === e).length;
  const partes = [`${n("ok")} ${n("ok") === 1 ? "lista" : "listas"}`, `${n("aviso")} con aviso`, `${n("error")} ${n("error") === 1 ? "no entra" : "no entran"}`];
  return `${plural(filas.length, "fila", "filas")}. ${partes[0]}, ${partes[1]} y ${partes[2]}.`;
}

/** El aviso al volver al panel: cuántos se guardaron y a quién se le avisó (avisa: no se deshace). */
export function avisoDeLaPlanilla(creados: number, avisos: AvisosContrato | null): string {
  const base = `Guardaste ${plural(creados, "contrato", "contratos")} de la planilla.`;
  if (!avisos) return base;
  if (avisos.sede_de_ejemplo) return `${base} En la sede de ejemplo no sale ningún correo.`;
  if (!avisos.smtp_listo) return `${base} No salió ningún correo: el correo no está configurado.`;
  const a = [avisos.proveedor.length ? "a los proveedores" : null, avisos.montaje.length ? "a quien monta" : null].filter(Boolean);
  return a.length ? `${base} Les avisamos por correo ${a.join(" y ")}.` : base;
}
