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
 *  por resolver, como un «no se pudo». */
export type FiltroDeMontajes = "todos" | "sin_montar" | "corregir" | "sin_verificar" | "no_realizado" | "verificado";

export const FILTROS_DE_MONTAJES: readonly { id: FiltroDeMontajes; texto: string }[] = [
  { id: "todos", texto: "Todos" },
  { id: "sin_montar", texto: "Sin montar" },
  { id: "corregir", texto: "Hay que corregir" },
  { id: "no_realizado", texto: "No se pudo" },
  { id: "sin_verificar", texto: "Montado, sin verificar" },
  { id: "verificado", texto: "Verificado" },
];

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

/** Cuántas filas hay en cada filtro (para la cuenta de cada botón). */
export function cuentaPorFiltro(estados: readonly EstadoDeMontaje[]): Record<FiltroDeMontajes, number> {
  const c: Record<FiltroDeMontajes, number> = { todos: estados.length, sin_montar: 0, corregir: 0, sin_verificar: 0, no_realizado: 0, verificado: 0 };
  for (const e of estados) c[filtroDe(e)]++;
  return c;
}

/** Qué hacer con un montaje no realizado, según el motivo (`MountMotivo`).
 *  Reclamarle al proveedor es de administración: quien trabaja en la tienda
 *  avisa (`esAdmin` falso), como en el resto de sus pantallas. */
export function queHacerSegunElMotivo(motivo: string | null | undefined, esAdmin = true): string {
  switch (motivo) {
    case "sin_material": return esAdmin
      ? "Reclamale el material al proveedor y, cuando llegue, registrá el montaje de nuevo."
      : "Avisale a quien administra la sede que falta el material del proveedor y, cuando llegue, registrá el montaje de nuevo.";
    case "sin_producto": return esAdmin
      ? "Reclamale el producto al proveedor y, cuando llegue, registrá el montaje de nuevo."
      : "Avisale a quien administra la sede que falta el producto del proveedor y, cuando llegue, registrá el montaje de nuevo.";
    case "espacio_ocupado": return "Liberá el espacio (sacá lo que lo ocupa o revisá si hay otro contrato encima) y registrá el montaje de nuevo.";
    default: return "Leé la nota de quien registró, resolvelo y registrá el montaje de nuevo.";
  }
}
