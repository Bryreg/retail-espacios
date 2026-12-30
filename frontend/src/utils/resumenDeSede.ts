/**
 * El resumen de una sede para «Tus sedes» (etapa 1 del rediseño).
 *
 * No inventa ninguna cuenta: cada número sale de la MISMA pantalla comercial
 * que ya los dice adentro de la sede (`DashboardView`), montada sin dibujar
 * para esa sede (`soloLaCuenta` + `sedeFija`). Así lo que dice la fila de una
 * sede es lo mismo que dicen, ese mismo día, la clave del plano de
 * Indicadores, el canon del mes del Inicio, «Por vencer» y la insignia de
 * Pendientes. Esto es la parte pura: cómo se cuentan los estados de las caras,
 * en qué orden van los avisos y adónde lleva cada uno. La corre
 * `scripts/probar-estructura.mjs`.
 */
import { GRUPOS, grupoDelAviso, tituloDeSeccion, type Aviso, type GrupoDeRevision } from "../components/Supervisar/paraRevisar";

/** Los cuatro estados del Inicio (spec U3): Libre · Vendido · Apartado ·
 *  Vendido en parte. */
export type EstadoDeCara = "libre" | "vendido" | "apartado" | "parte";

export const ESTADOS_DEL_INICIO: readonly { id: EstadoDeCara; texto: string }[] = [
  { id: "libre", texto: "Libre" },
  { id: "vendido", texto: "Vendido" },
  { id: "apartado", texto: "Apartado" },
  { id: "parte", texto: "Vendido en parte" },
];

/** Una cara comercial HOY, como la mira Supervisar: su disponibilidad
 *  (`comoLaVeSupervisar`) y si la toma una reserva (`tomadaPorReserva`). */
export interface CaraDeHoy {
  dispo: "libre" | "parcial" | "tomado";
  reservada: boolean;
}

/**
 * El estado de una cara para el Inicio. Es la regla de la clave del plano de
 * Indicadores (`MapLegend` en Supervisar): lo tomado por una reserva se ve
 * «Apartado» salvo que esté vendido en parte (ahí manda el naranja, se puede
 * vender lo que queda: `seVeReservada`); lo demás, libre, en parte o vendido
 * (que incluye lo fuera de venta por mantenimiento, como la clave).
 */
export function estadoDeLaCara(c: CaraDeHoy): EstadoDeCara {
  if (c.dispo === "parcial") return "parte";
  if (c.reservada) return "apartado";
  return c.dispo === "libre" ? "libre" : "vendido";
}

export interface ConteoDeEstados {
  total: number;
  libre: number;
  vendido: number;
  apartado: number;
  parte: number;
  /** Por cara (`${fixtureId}-${A|B}`): lo que pinta la miniatura. */
  porCara: Record<string, EstadoDeCara>;
}

export function contarEstados(caras: Iterable<readonly [string, CaraDeHoy]>): ConteoDeEstados {
  const c: ConteoDeEstados = { total: 0, libre: 0, vendido: 0, apartado: 0, parte: 0, porCara: {} };
  for (const [clave, cara] of caras) {
    const e = estadoDeLaCara(cara);
    c[e]++;
    c.total++;
    c.porCara[clave] = e;
  }
  return c;
}

/** Un aviso de Pendientes, para la fila de la sede: con su grupo y el código
 *  como se lee. */
export interface AvisoDeLaSede extends Aviso {
  grupo: GrupoDeRevision;
}

/** Lo que una sede le cuenta a «Tus sedes». `canonAlMes` es `null` para quien
 *  no administra: la pantalla comercial ni lo calcula (`canonDelMes`). */
export interface CuentaDeSede {
  sede: string;
  estados: ConteoDeEstados;
  canonAlMes: number | null;
  /** Los que vencen en los próximos 30 días (`kpis.expiring`, «Por vencer»). */
  vencen30: number;
  /** Todo lo de Pendientes de esa sede, en el orden de la bandeja. */
  avisos: AvisoDeLaSede[];
  /** Con el Panel de ventas (etapa 5 A, quien administra): «Te toca a ti» de
   *  ventas cuenta lo mismo que la columna del panel —muebles, no avisos— y
   *  dice sus tres primeros. Sin él (quien monta), la cuenta de Pendientes. */
  panel?: PanelDeLaSede | null;
  /** Con el Panel de planogramas (etapa 5 E, quien administra): «Te toca a ti»
   *  de planogramas cuenta caras, como la columna del panel. */
  panelDePlanogramas?: PanelDeLaSede | null;
}

/** Lo que el Panel de ventas de una sede le cuenta a «Tus sedes» y a la insignia. */
export interface PanelDeLaSede {
  /** Los muebles de «Te toca a ti» (`components/PanelDeVentas/ventas.ts › tablero`). */
  n: number;
  /** Los tres primeros, con el botón de su tarjeta (etapa 5 F): `accion` es la
   *  del panel (`Accion` de ventas o `AccionDeLaCara` de planogramas); lo que
   *  dice el botón sale de `textoDelBoton` / `textoDelBotonDeLaCara`. */
  primeros: { clave: string; nombre: string; frase: string; accion?: string | null }[];
}

const ORDEN_DEL_GRUPO: Record<GrupoDeRevision, number> = Object.fromEntries(GRUPOS.map((g, i) => [g.id, i])) as Record<GrupoDeRevision, number>;

/** Los avisos con su grupo, de lo más urgente a lo que es para corregir
 *  (Hoy, 30 días, Corregir), y en cada grupo en el orden de la bandeja. */
export function ordenarAvisos(avisos: readonly Aviso[]): AvisoDeLaSede[] {
  return avisos
    .map((a, i) => ({ a: { ...a, grupo: grupoDelAviso(a.seccion, a.dias) }, i }))
    .sort((x, y) => ORDEN_DEL_GRUPO[x.a.grupo] - ORDEN_DEL_GRUPO[y.a.grupo] || x.i - y.i)
    .map((x) => x.a);
}

/** Los avisos de planogramas (fase 4 de la distribución) se resuelven en
 *  Montajes, que en el diseño nuevo es el Panel de planogramas. */
export function esDePlanogramas(a: Pick<Aviso, "seccion">): boolean {
  return a.seccion.startsWith("planograma_");
}

/** «Te toca a ti» de una sede: cuántos en ventas y cuántos en planogramas, y
 *  los tres primeros. La suma es la insignia de Pendientes de esa sede. Con
 *  los paneles (etapa 5 A y 5 E, quien administra), cada parte cuenta lo de la
 *  columna de su panel: muebles en ventas, caras en planogramas; y los tres
 *  primeros van como el dibujo (MAPA §1.1, `atencionSede`): los dos primeros de
 *  ventas, el primero de planogramas y, si falta, lo que sigue de cada uno. */
export function teTocaATi(avisos: readonly AvisoDeLaSede[], panel?: PanelDeLaSede | null, panelDePlanogramas?: PanelDeLaSede | null): {
  ventas: number; planogramas: number; total: number; primeros: AvisoDeLaSede[];
  /** Con el Panel de ventas: sus primeros de «Te toca a ti» (y, con el de
   *  planogramas, también los de ese panel, marcados `en`). */
  delPanel: (PanelDeLaSede["primeros"][number] & { en?: "planogramas" })[];
  /** Con los dos paneles: cuentan muebles y caras (la medición completa, 5 F). */
  porPanel: boolean;
} {
  const avisosDePlanogramas = avisos.filter(esDePlanogramas);
  if (!panel) return { ventas: avisos.length - avisosDePlanogramas.length, planogramas: avisosDePlanogramas.length, total: avisos.length, primeros: avisos.slice(0, 3), delPanel: [], porPanel: false };
  if (panelDePlanogramas) {
    // Etapa 5 E: planogramas cuenta las caras de su columna.
    const v = panel.primeros.slice(0, 3), p = panelDePlanogramas.primeros.slice(0, 3).map((x) => ({ ...x, en: "planogramas" as const }));
    const delPanel = [...v.slice(0, 2), ...p.slice(0, 1), ...v.slice(2), ...p.slice(1)].slice(0, 3);
    return { ventas: panel.n, planogramas: panelDePlanogramas.n, total: panel.n + panelDePlanogramas.n, primeros: [], delPanel, porPanel: true };
  }
  // Sin la cuenta del panel de planogramas todavía, sus avisos de Pendientes.
  const delPanel: (PanelDeLaSede["primeros"][number] & { en?: "planogramas" })[] = panel.primeros.slice(0, 3);
  return {
    ventas: panel.n, planogramas: avisosDePlanogramas.length, total: panel.n + avisosDePlanogramas.length,
    primeros: avisosDePlanogramas.slice(0, 3 - delPanel.length), delPanel, porPanel: false,
  };
}

/** El subtítulo de «Te toca a ti» en «Tus sedes»: con los dos paneles, «7
 *  muebles en ventas, 5 caras en planogramas» (el dibujo); con los avisos de
 *  Pendientes (quien monta), «N en ventas, N en planogramas». */
export function subtituloDeTeToca(t: { ventas: number; planogramas: number; porPanel: boolean }): string {
  if (!t.porPanel) return `${t.ventas} en ventas, ${t.planogramas} en planogramas`;
  return `${t.ventas} ${t.ventas === 1 ? "mueble" : "muebles"} en ventas, ${t.planogramas} ${t.planogramas === 1 ? "cara" : "caras"} en planogramas`;
}

/** «Ver los 7 de ventas» · «Ver las 5 de planogramas» (caras: femenino). */
export function verLosDe(n: number, en: "ventas" | "planogramas", porPanel: boolean): string {
  if (en === "ventas") return n === 1 ? "Ver el de ventas" : `Ver los ${n} de ventas`;
  if (!porPanel) return n === 1 ? "Ver el de planogramas" : `Ver los ${n} de planogramas`;
  return n === 1 ? "Ver la de planogramas" : `Ver las ${n} de planogramas`;
}

/** Qué dice un aviso: la sección, en minúscula después del panel
 *  («En ventas: por vencer en 30 días»). */
export function queDiceElAviso(a: AvisoDeLaSede): string {
  const t = tituloDeSeccion(a.seccion, a.grupo);
  return `En ${esDePlanogramas(a) ? "planogramas" : "ventas"}: ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

/** Plata completa, sin abreviar (spec U14): «$ 1.800.000». */
export function pesosCompletos(n: number): string {
  return "$ " + Math.round(n).toLocaleString("es-CO");
}

/**
 * Lo que la fila de una sede muestra según quién mira. Quien trabaja en la
 * tienda nunca ve plata (spec, sección 1): aunque llegara un monto, acá se
 * descarta. Es la segunda puerta; la primera es el servidor, que se la redacta.
 */
export function cuentaParaMostrar(c: CuentaDeSede, esAdmin: boolean): CuentaDeSede {
  return esAdmin ? c : { ...c, canonAlMes: null };
}

/** El ancho de cada tramo de la barra apilada, en %, en el orden del Inicio. */
export function tramosDeLaBarra(e: ConteoDeEstados): { id: EstadoDeCara; n: number; pct: number }[] {
  return ESTADOS_DEL_INICIO.map(({ id }) => ({ id, n: e[id], pct: e.total ? (e[id] / e.total) * 100 : 0 }));
}
