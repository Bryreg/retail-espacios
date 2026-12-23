import client from "./client";
import type { EstadoPorEspacio } from "../utils/estadoComercial";
import type { Space, Supplier, SpaceStatus } from "../types";

/**
 * Finds the Space whose `code` matches, or creates a new one on the fly.
 * Use this when persisting a contract from the 2D/3D editors.
 */
export const findOrCreateSpace = (payload: {
  code: string;
  name?: string;
  zone?: string;
  sede?: string;
  area_m2?: number;
}): Promise<Space> =>
  client.post<Space>("/spaces/find-or-create", payload).then((r) => r.data);

/** Lo que la BASE dice de cada espacio, por código completo.
 *
 *  Es la única verdad sobre lo comercial desde que el layout dejó de guardarlo.
 *  Lo que no viene en el mapa está libre: la base sólo tiene fila para lo que se
 *  vendió alguna vez.
 *
 *  **No se traga el error a propósito.** Si esto falla, el navegador no sabe qué
 *  está vendido, y el plano sin fusionar pinta TODO libre. Mentir así es peor
 *  que no actualizar: el que llama corta la sincronización entera y se queda con
 *  la copia que ya tenía. */
export const fetchEstadoComercial = (sede?: string): Promise<EstadoPorEspacio> =>
  client
    .get<EstadoPorEspacio>("/spaces/comercial", { params: sede ? { sede } : undefined })
    .then((r) => r.data);

/** El espacio por su código `SEDE-CODIGO`, o null si nunca se le guardó un
 *  contrato (sólo existe en `spaces` cuando alguno lo creó).
 *
 *  Sirve para llegar al id del contrato vigente, que el mapa comercial no
 *  trae: ahí está el estado, no las filas.
 *
 *  Con `si_existe=1` el servidor contesta `null` (200) en vez de 404: abrir el
 *  panel de un espacio que nunca se vendió es lo normal, no un error, y el 404
 *  ensuciaba la consola en cada clic. Leer no crea la fila. */
export const getSpaceByCode = (code: string): Promise<Space | null> =>
  client
    .get<Space | null>(`/spaces/by-code/${encodeURIComponent(code)}`, { params: { si_existe: 1 } })
    .then((r) => r.data ?? null)
    .catch(() => null);

export const updateSpaceStatus = (spaceId: number, status: SpaceStatus, notes?: string) =>
  client.patch<Space>(`/spaces/${spaceId}/status`, { status, notes }).then((r) => r.data);

/** La nota del panel del Plano («Nota del contrato» / «Nota del espacio»): el
 *  servidor la guarda donde la lee el mapa comercial —el contrato que manda, si
 *  no la reserva viva, si no el espacio— y dice dónde quedó. Sólo administración. */
export const guardarNotaDelEspacio = (spaceId: number, nota: string) =>
  client
    .put<{ donde: "contrato" | "reserva" | "espacio"; nota: string }>(`/spaces/${spaceId}/nota`, { nota })
    .then((r) => r.data);

/** Terminar (cancelar) un contrato. `motivo` va sólo a la bitácora: ningún
 *  correo lo lleva. Desde el 2026-12-23 avisa por correo al proveedor y a
 *  quien monta (decisión del dueño; `services/aviso_de_fin.py`). */
export const cancelLease = (spaceId: number, leaseId: number, motivo?: string) =>
  client.delete(`/spaces/${spaceId}/leases/${leaseId}`, motivo ? { params: { motivo } } : undefined);

/** Un correo de «Terminar contrato», como se le muestra a quien termina. */
export interface CorreoDeFin {
  para: string[];
  asunto: string;
  filas: [string, string][];
  pie: string;
}

/** `GET /spaces/{id}/leases/{id}/terminar`: a quién se le avisaría y qué. */
export interface AvisosAlTerminar {
  sede_de_ejemplo: boolean;
  correo_listo: boolean;
  /** El día en que termina (hoy, en Colombia), ISO. */
  termina: string;
  proveedor: string | null;
  proveedor_correo: string | null;
  /** «Retira la exhibición» o «Ya no tienes que armarla»; null: nada. */
  quien_monta: string | null;
  quien_monta_correos: string[];
  quien_monta_por_que_no: "sin_armado" | "sin_correos" | null;
  al_proveedor: CorreoDeFin | null;
  a_quien_monta: CorreoDeFin | null;
}

export const avisosAlTerminar = (spaceId: number, leaseId: number): Promise<AvisosAlTerminar> =>
  client.get<AvisosAlTerminar>(`/spaces/${spaceId}/leases/${leaseId}/terminar`).then((r) => r.data);

export const getSuppliers = () =>
  client.get<Supplier[]>("/suppliers/").then((r) => r.data);

/** Un contrato del historial de un espacio (`GET /spaces/by-code/{code}/historial`). */
export interface ContratoDelHistorial {
  lease_id: number;
  /** El código del espacio o de la parte (`CENTRO-GON-03-PC1`). */
  espacio: string;
  /** «reemplazado»: «Editar contrato» lo cerró y lo reemplazó por otro. */
  estado: "vigente" | "proximo" | "terminado" | "cancelado" | "reemplazado";
  proveedor: string | null;
  marca: string | null;
  desde: string | null;
  hasta: string | null;
  /** Sólo para administración. */
  valor_total?: number;
  valor_al_mes?: number | null;
}

/** Todos los contratos de un espacio y de sus partes —vivos, futuros,
 *  terminados y cancelados—, del más nuevo al más viejo (rediseño UX, etapa 0:
 *  la línea de tiempo de la ficha y «libre desde»). Lee, no crea. */
export const getHistorialDelEspacio = (code: string): Promise<ContratoDelHistorial[]> =>
  client
    .get<ContratoDelHistorial[]>(`/spaces/by-code/${encodeURIComponent(code)}/historial`, { params: { partes: true } })
    .then((r) => r.data);

/** Los estados de un contrato que ya no está vivo (Indicadores › Historial). */
export type EstadoCerrado = "terminado" | "cancelado" | "reemplazado";

/** Un contrato del historial de la sede (`GET /spaces/historial`). */
export interface ContratoCerrado {
  lease_id: number;
  espacio: string;
  estado: EstadoCerrado;
  proveedor: string | null;
  marca: string | null;
  desde: string | null;
  hasta: string | null;
  /** De lo cancelado: desde qué día ya no corre (la fecha efectiva de la baja). */
  cancelado_desde: string | null;
  /** Sólo para administración. */
  valor_total?: number;
  valor_al_mes?: number | null;
}

export interface HistorialDeLaSede {
  sede: string;
  total: number;
  /** Cuántos hay de cada estado con los demás filtros puestos (los chips). */
  cuentas: Record<EstadoCerrado, number>;
  filas: ContratoCerrado[];
}

export interface FiltrosDelHistorial {
  proveedor?: string;
  espacio?: string;
  /** Esa cara y sus partes, sin la B si es la A («Ver todos» de la ficha). */
  cara?: string;
  desde?: string;
  hasta?: string;
  estado?: EstadoCerrado;
}

/** Los contratos de la sede que ya no están vivos —terminados, cancelados y
 *  reemplazados al editarlos—, del que terminó más tarde al más viejo
 *  (Indicadores › Historial, 2026-11-13). La plata, sólo a administración. */
export const getHistorialDeLaSede = (sede: string, filtros: FiltrosDelHistorial): Promise<HistorialDeLaSede> => {
  const params: Record<string, string> = { sede };
  for (const [k, v] of Object.entries(filtros)) if (typeof v === "string" && v.trim()) params[k] = v.trim();
  return client.get<HistorialDeLaSede>("/spaces/historial", { params }).then((r) => r.data);
};

/** Un contrato o una reserva viva en la línea de la sede (`GET /spaces/linea`):
 *  sólo fechas, nunca proveedor ni plata (la línea vive en Contratos, que la
 *  mira el proveedor). */
export interface FilaDeLaLinea {
  espacio: string;
  tipo: "contrato" | "reserva";
  id: number;
  desde: string;
  hasta: string;
  /** Sólo en las reservas: hasta cuándo se sostiene. */
  caduca?: string;
}

export const getLineaDeLaSede = (sede: string): Promise<{ desde: string; hasta: string; filas: FilaDeLaLinea[] }> =>
  client.get(`/spaces/linea`, { params: { sede } }).then((r) => r.data);
