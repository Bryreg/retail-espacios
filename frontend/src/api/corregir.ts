import client from "./client";

/**
 * «Datos por corregir» del Panel de ventas (etapa 5 D; `backend/app/routers/corregir.py`).
 * Todo de administración. Nada manda correos: cada acción se deshace durante
 * 10 minutos.
 */

/** «Pasarlo a la base»: el contrato que el plano dibuja en ese espacio (código completo). */
export const pasarALaBase = (espacio: string) =>
  client.post<{ espacio: string; proveedor: string; desde: string; hasta: string }>(`/corregir/plano/${encodeURIComponent(espacio)}`).then((r) => r.data);

export const deshacerPasarALaBase = (espacio: string) =>
  client.post(`/corregir/plano/${encodeURIComponent(espacio)}/deshacer`).then((r) => r.data);

/** El «Deshacer» de «Dejarla libre» / «Liberarla» (`PATCH /spaces/{id}/status`). */
export const deshacerElEstado = (spaceId: number) =>
  client.post<{ espacio: string; estado: string }>(`/corregir/estado/${spaceId}/deshacer`).then((r) => r.data);

/** «Ponerle su %» (en centésimas: 3000 = 30 %) o «Es la cara entera» (10000). */
export const ponerleSuPct = (leaseId: number, puntosBasicos: number) =>
  client.post<{ lease_id: number; espacio: string; puntos_basicos: number }>(`/corregir/sin-termino/${leaseId}`, { puntos_basicos: puntosBasicos }).then((r) => r.data);

export const deshacerSuPct = (leaseId: number) =>
  client.post(`/corregir/sin-termino/${leaseId}/deshacer`).then((r) => r.data);

/** «Dejarla libre» del «Ocupado sin contrato» (ronda 19): vuelve a guardar el
 *  plano tal como está y se borra la marca «Ocupado» puesta a mano en ese
 *  espacio. `base`: la revisión del plano que tiene la pantalla (si otra
 *  persona guardó en el medio, 409 `layout_conflict` y no se cambia nada).
 *  Borra, no escribe: **no se deshace**. */
export const dejarlaLibre = (espacio: string, base: string | null) =>
  client.post<{ espacio: string; sede: string | null; ya_estaba: boolean; updated_at: string | null }>(
    `/corregir/dejarla-libre/${encodeURIComponent(espacio)}`, { base_updated_at: base }).then((r) => r.data);
