/**
 * Montajes en una sola lista (rediseño UX 2026-10, etapa 7): el estado PRECISO
 * de cada montaje —de un contrato o de un planograma— y el filtro al que va.
 *
 * Funciones puras (las prueba `probar-montajes`): la pantalla las llama con lo
 * que ya bajó —los reportes de `/mounts/`, los avisos que esperan de
 * `/montajes/pendientes` y las caras de `/planogramas/supervision?todas=1`—.
 */

/** Lo que se lee en la fila. */
export type EstadoDeMontaje =
  | "falta_planometria"   // contrato sin reporte cuyo aviso espera la planometría
  | "falta_zona"          // … o, en un porcentaje, la zona confirmada
  | "aviso_enviado"       // contrato sin reporte, con el aviso ya mandado
  | "sin_montar"          // sin reporte (y sin saber del aviso, o un planograma)
  | "sin_verificar"       // se reportó montado y nadie lo comparó todavía
  | "no_realizado"        // se reportó que no se pudo
  | "coincide"
  | "no_coincide";

/** Los filtros de arriba de la lista. «Hay que corregir» (2026-11-22): un
 *  «no coincide» estaba adentro de «Verificado» y no contaba en nada; es algo
 *  por resolver, como un «no se pudo». «Más adelante»: lo sin montar que
 *  empieza en más de 7 días. */
export type FiltroDeMontajes = "todos" | "sin_montar" | "corregir" | "sin_verificar" | "no_realizado" | "verificado" | "mas_adelante";

export const FILTROS_DE_MONTAJES: readonly { id: FiltroDeMontajes; texto: string }[] = [
  { id: "todos", texto: "Todos" },
  { id: "sin_montar", texto: "Sin montar" },
  { id: "corregir", texto: "Hay que corregir" },
  { id: "no_realizado", texto: "No se pudo" },
  { id: "sin_verificar", texto: "Montado, sin verificar" },
  { id: "verificado", texto: "Verificado" },
  { id: "mas_adelante", texto: "Más adelante" },
];

/**
 * LA regla de qué montaje cuenta (2026-11-22). Una sola, para el Inicio
 * («Montajes por resolver»), los filtros de Montajes, el mapa de Indicadores
 * («Caras con montaje pendiente») y el chip «Sin montar» de Indicadores ›
 * Contratos:
 *
 * · **Sin montar**: un contrato o un planograma sin reporte que ya corre o
 *   empieza en {@link DIAS_ANTES_DE_EMPEZAR} días o menos (los días en que
 *   Pendientes ya avisa «empieza en 7 días o menos»). Incluye lo que espera la
 *   planometría o la zona, lo que tiene el aviso mandado y el planograma cuya
 *   guía nadie mandó («guía sin enviar»).
 * · **Más adelante**: lo mismo, pero empieza después: hay que montarlo, todavía
 *   no está pendiente y no se cuenta en ningún lado como «sin montar».
 * · **Montado, sin verificar**: se reportó montado y nadie lo comparó.
 * · **No se pudo**: se reportó que no se pudo montar.
 * · **Hay que corregir**: alguien lo comparó y no coincide.
 * · **Verificado**: alguien lo comparó y coincide.
 *
 * «Por resolver» es Sin montar + No se pudo + Hay que corregir
 * (`montajeAResolver`).
 */
export const DIAS_ANTES_DE_EMPEZAR = 7;

/** El «hoy» de esa regla: el día de Colombia (UTC−5 fijo), la misma cuenta de
 *  `hoyEnColombia` de `utils/canon.ts` (acá no se importa: Montajes no toca
 *  ningún módulo de plata, lo vigila `probar-lista-montajes`). */
export function diaDeHoy(ahora: number = Date.now()): string {
  return new Date(ahora - 5 * 3_600_000).toISOString().slice(0, 10);
}

function numeroDeDia(iso: string): number {
  return Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000);
}

/** ¿Ya le toca montarlo? Ya empezó o empieza en 7 días o menos. Fechas ISO
 *  (`hoy`, el día de Colombia). Sin fecha de inicio, sí. */
export function leTocaMontar(desde: string | null | undefined, hoy: string): boolean {
  if (!desde || !/^\d{4}-\d{2}-\d{2}/.test(desde) || !/^\d{4}-\d{2}-\d{2}/.test(hoy)) return true;
  return numeroDeDia(desde) - numeroDeDia(hoy) <= DIAS_ANTES_DE_EMPEZAR;
}

/** El filtro de una FILA: el de su estado, salvo lo que está sin montar y
 *  empieza más adelante (`leTocaMontar`). */
export function filtroDeLaFila(estado: EstadoDeMontaje, desde: string | null | undefined, hoy: string): Exclude<FiltroDeMontajes, "todos"> {
  const f = filtroDe(estado);
  return f === "sin_montar" && !leTocaMontar(desde, hoy) ? "mas_adelante" : f;
}

/** Cuántas filas hay en cada filtro, con la regla de arriba. */
export function cuentaDeLasFilas(filas: readonly { estado: EstadoDeMontaje; desde?: string | null }[], hoy: string): Record<FiltroDeMontajes, number> {
  const c: Record<FiltroDeMontajes, number> = { todos: filas.length, sin_montar: 0, corregir: 0, sin_verificar: 0, no_realizado: 0, verificado: 0, mas_adelante: 0 };
  for (const f of filas) c[filtroDeLaFila(f.estado, f.desde, hoy)]++;
  return c;
}


/** Lo que dice la fila. «No se pudo» es la palabra de la tabla de Contratos y
 *  del planograma (decía «No realizado» acá y «No se pudo» allá). */
export const TEXTO_DEL_ESTADO: Record<EstadoDeMontaje, string> = {
  falta_planometria: "Sin montar · falta planometría",
  falta_zona: "Sin montar · falta la zona",
  aviso_enviado: "Sin montar · aviso enviado",
  sin_montar: "Sin montar",
  sin_verificar: "Montado, sin verificar",
  no_realizado: "No se pudo",
  coincide: "Verificado: coincide",
  no_coincide: "No coincide: hay que corregir",
};

/** El filtro al que va cada estado. */
export function filtroDe(e: EstadoDeMontaje): Exclude<FiltroDeMontajes, "todos"> {
  switch (e) {
    case "falta_planometria": case "falta_zona": case "aviso_enviado": case "sin_montar": return "sin_montar";
    case "sin_verificar": return "sin_verificar";
    case "no_realizado": return "no_realizado";
    case "no_coincide": return "corregir";
    case "coincide": return "verificado";
  }
}

/** ¿Hay que hacer algo con este montaje? Lo que no se montó, lo que no se pudo
 *  y lo que se montó y no coincide con lo pedido. (La cuenta de «por resolver»
 *  del Inicio, `montajesPorResolver`, además mira si ya empezó.) */
export function montajeAResolver(e: EstadoDeMontaje): boolean {
  const f = filtroDe(e);
  return f === "sin_montar" || f === "no_realizado" || f === "corregir";
}

/** El montaje de un contrato como punto y palabra, para la tabla de
 *  Contratos, la ficha y las participaciones de una cara: «Montado», «No
 *  coincide» (se montó y quien verificó dijo que no es lo pedido: antes decía
 *  «Montado» en verde), «No se pudo» o «Sin montar». `color` es una variable
 *  del tema. */
export function chipDelMontaje(reporte: ReporteParaElEstado | undefined | null): { color: string; texto: string } {
  if (!reporte) return { color: "var(--ink-4)", texto: "Sin montar" };
  if (reporte.estado === "no_montado") return { color: "var(--ocupado)", texto: "No se pudo" };
  if (reporte.verificacion?.resultado === "no_coincide") return { color: "var(--warning)", texto: "No coincide" };
  return { color: "var(--libre)", texto: "Montado" };
}

/** El último reporte de un contrato, con lo que importa acá. */
export interface ReporteParaElEstado {
  estado: "montado" | "no_montado";
  verificacion?: { resultado: "coincide" | "no_coincide" } | null;
}

/** El estado de un contrato. `aviso`: lo que dice `/montajes/pendientes` de
 *  ese contrato —`null` si su aviso ya salió— o `undefined` si no se sabe
 *  (quien no administra no lee esa lista: su fila dice sólo «Sin montar»). */
export function estadoDelContrato(
  reporte: ReporteParaElEstado | undefined | null,
  aviso: { falta_planometria: boolean; falta_distribucion: boolean } | null | undefined,
): EstadoDeMontaje {
  if (reporte) {
    if (reporte.estado === "no_montado") return "no_realizado";
    const v = reporte.verificacion?.resultado;
    return v === "coincide" ? "coincide" : v === "no_coincide" ? "no_coincide" : "sin_verificar";
  }
  if (aviso === undefined) return "sin_montar";
  if (aviso === null) return "aviso_enviado";
  if (aviso.falta_planometria) return "falta_planometria";
  if (aviso.falta_distribucion) return "falta_zona";
  // Ya tiene todo y el aviso está por salir: todavía no salió.
  return "sin_montar";
}

/** ¿Lo toma una RESERVA y no un contrato? (`reservado` del mapa comercial,
 *  por el código completo). Una reserva no se monta ni se avisa hasta que se
 *  confirma (vender-api.md §8): `PUN-09` reservado salía «Sin montar · aviso
 *  enviado» en Montajes y contaba en «Sin montar» (2026-11-20). */
export function tomadoPorReserva(
  estado: Readonly<Record<string, { reservado?: boolean } | undefined>>, codigo: string,
): boolean {
  return !!estado[(codigo || "").trim().toUpperCase()]?.reservado;
}

/** El estado de un montaje de planograma (`services/supervision_planogramas.py`). */
export function estadoDelPlanograma(
  e: "sin_montar" | "por_revisar" | "no_se_pudo" | "no_coincide" | "coincide",
): EstadoDeMontaje {
  return e === "por_revisar" ? "sin_verificar" : e === "no_se_pudo" ? "no_realizado" : e;
}

/** Cuántas filas hay en cada filtro, sin mirar las fechas (todo lo sin
 *  reporte, en «Sin montar»). La pantalla usa `cuentaDeLasFilas`. */
export function cuentaPorFiltro(estados: readonly EstadoDeMontaje[]): Record<FiltroDeMontajes, number> {
  const c: Record<FiltroDeMontajes, number> = { todos: estados.length, sin_montar: 0, corregir: 0, sin_verificar: 0, no_realizado: 0, verificado: 0, mas_adelante: 0 };
  for (const e of estados) c[filtroDe(e)]++;
  return c;
}

/** Qué hacer con un montaje no realizado, según el motivo (`MountMotivo`).
 *  Reclamarle al proveedor es de administración: quien trabaja en la tienda
 *  avisa (`esAdmin` falso), como en el resto de sus pantallas. */
export function queHacerSegunElMotivo(motivo: string | null | undefined, esAdmin = true): string {
  switch (motivo) {
    case "sin_material": return esAdmin
      ? "Reclámale el material al proveedor y, cuando llegue, registra el montaje de nuevo."
      : "Avísale a quien administra la sede que falta el material del proveedor y, cuando llegue, registra el montaje de nuevo.";
    case "sin_producto": return esAdmin
      ? "Reclámale el producto al proveedor y, cuando llegue, registra el montaje de nuevo."
      : "Avísale a quien administra la sede que falta el producto del proveedor y, cuando llegue, registra el montaje de nuevo.";
    case "espacio_ocupado": return "Libera el espacio (saca lo que lo ocupa o revisa si hay otro contrato encima) y registra el montaje de nuevo.";
    default: return "Lee la nota de quien registró, resuélvelo y registra el montaje de nuevo.";
  }
}

/** El verbo del botón de un montaje de CONTRATO según su estado: el de la
 *  lista de Montajes, que es también el que llevan la fila de Pendientes y la
 *  del Inicio de quien trabaja en la tienda (reorganización del flujo,
 *  2026-11-24: la misma ventana, abierta ahí mismo). Verificar y resolver son
 *  de administración; el trabajador mira el registro. `probar-montajes` vigila
 *  que Montajes diga lo mismo. */
export function accionDelContrato(estado: EstadoDeMontaje, esAdmin: boolean): string {
  if (filtroDe(estado) === "sin_montar") return "Registrar montaje";
  if (estado === "sin_verificar") return esAdmin ? "Verificar montaje" : "Ver registro y foto";
  if (estado === "no_realizado") return esAdmin ? "Resolver" : "Ver registro";
  if (estado === "no_coincide") return "Ver qué corregir";
  return "Ver registro y foto";
}

/** Lo que se dice al volver de registrar un montaje: «Listo: PUN-02 quedó
 *  reportado como montado.» (la frase de Montajes). */
export function textoDelMontajeRegistrado(codigo: string, estado: "montado" | "no_montado"): string {
  return estado === "montado"
    ? `Listo: ${codigo} quedó reportado como montado.`
    : `Listo: ${codigo} quedó reportado como no montado, con el motivo.`;
}
