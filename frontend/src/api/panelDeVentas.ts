import client from "./client";
import type { LineaBitacora } from "./auth";
import type { MountConfirmation } from "./mounts";

/**
 * Lo que el Panel de ventas (etapa 5 A del rediseño) le pide al servidor. Todo
 * es de administración y nada cambia la base (`backend/tests/test_panel_de_ventas.py`).
 */

/** Una línea de una venta de la etapa 4 B: sólo ids. */
export interface LineaDeVentaIds {
  venta_id: number;
  lease_id: number | null;
  reserva_id: number | null;
  participacion_id: number | null;
}

/** `GET /api/ventas?sede=`: a qué venta pertenece cada contrato o reserva. */
export const ventasDeLaSede = (sede: string): Promise<LineaDeVentaIds[]> =>
  client.get<{ lineas: LineaDeVentaIds[] }>("/ventas", { params: { sede } }).then((r) => r.data.lineas);

/** «Hecho hoy»: la bitácora de la sede desde ese instante, con quién lo hizo. */
export interface LineaDeHechoHoy extends LineaBitacora {
  quien?: string | null;
  tuyo?: boolean;
}
export const hechoHoyDeLaSede = (sede: string, desde: string): Promise<LineaDeHechoHoy[]> =>
  client.get<LineaDeHechoHoy[]>("/bitacora/", { params: { sede, desde, limite: 100 } }).then((r) => r.data);

/** «Recordarle a …»: el armado otra vez, sólo a quien monta. Avisa: no se deshace. */
export const recordarElArmado = (leaseId: number): Promise<{ a: string[]; sede_de_ejemplo: boolean; smtp_listo: boolean; enviado_a: string[] }> =>
  client.post(`/montajes/${leaseId}/recordar`).then((r) => r.data);

/** «Subir la foto tú»: el reporte de «montado» desde la oficina; `aprobada`, ya verificado. */
export const subirLaFotoTu = (spaceCode: string, sede: string, foto: File, aprobada: boolean): Promise<MountConfirmation> => {
  const form = new FormData();
  form.append("space_code", spaceCode);
  form.append("sede", sede);
  form.append("aprobada", aprobada ? "true" : "false");
  form.append("foto", foto);
  return client.post<MountConfirmation>("/mounts/desde-la-oficina", form, { timeout: 90_000 }).then((r) => r.data);
};

/** «Deshacer» de «Subir la foto tú» (10 minutos). */
export const deshacerLaSubida = (montajeId: number): Promise<void> =>
  client.delete(`/mounts/${montajeId}`).then(() => undefined);

/** «Deshacer» de «Aprobar» (10 minutos). */
export const deshacerLaAprobacion = (montajeId: number): Promise<void> =>
  client.delete(`/mounts/${montajeId}/verificacion`).then(() => undefined);

// ─── Las acciones de las tarjetas (etapa 5 C) ──────────────────────────────────
// Lo que no avisa se deshace durante 10 minutos (decisión del dueño, 23 dic
// 2026); lo que manda un correo, no.

export interface ApartadoCambiado { id: number; espacio: string; caduca: string; estado: string; deshecho?: string }

/** «Darle 7 días más» a un apartado. Se deshace. */
export const darleMasDias = (reservaId: number, dias = 7): Promise<ApartadoCambiado> =>
  client.patch<ApartadoCambiado>(`/reservas/${reservaId}/caduca`, { dias }).then((r) => r.data);

/** «Soltarlo ya»: deja de sostenerse hoy. Al proveedor no le llega nada. Se deshace. */
export const soltarElApartado = (reservaId: number): Promise<ApartadoCambiado> =>
  client.post<ApartadoCambiado>(`/reservas/${reservaId}/soltar`).then((r) => r.data);

/** «Cancelar el apartado…», con el motivo (sólo a la bitácora). Se deshace. */
export const cancelarElApartado = (reservaId: number, motivo: string): Promise<void> =>
  client.delete(`/reservas/${reservaId}`, { params: { motivo } }).then(() => undefined);

/** «Deshacer» de lo último que se le hizo al apartado (10 minutos). */
export const deshacerElApartado = (reservaId: number): Promise<ApartadoCambiado> =>
  client.post<ApartadoCambiado>(`/reservas/${reservaId}/deshacer`).then((r) => r.data);

/** «Deshacer» de «Anotar las ventas» (10 minutos). */
export const deshacerElCorte = (leaseId: number, periodoDesde: string): Promise<void> =>
  client.delete(`/cobros/${leaseId}/cortes/${periodoDesde}`).then(() => undefined);

/** «Volver a mandarlo a armar»: el «no se pudo» queda archivado y a quien
 *  monta le llega el armado otra vez. Avisa: no se deshace. */
export const volverAMandarloAArmar = (leaseId: number): Promise<{ a: string[]; sede_de_ejemplo: boolean; smtp_listo: boolean; enviado_a: string[] }> =>
  client.post(`/montajes/${leaseId}/rearmar`).then((r) => r.data);

/** «Firmar contrato» de un apartado de varios muebles: se firman JUNTOS los
 *  del mismo proveedor (`POST /api/ventas/firmar`). Avisa: no se deshace. */
export const firmarElApartado = (reservaId: number): Promise<{ contratos: { lease_id: number; espacio?: string }[]; avisos: unknown }> =>
  client.post("/ventas/firmar", { reserva_id: reservaId }).then((r) => r.data);

/** Cuándo se volvió a mandar el armado de cada contrato de la sede (la
 *  bitácora, `montaje.rearmado`): el atraso se cuenta desde ahí (etapa 5 C). */
export const rearmadosDeLaSede = (sede: string): Promise<LineaDeHechoHoy[]> =>
  client.get<LineaDeHechoHoy[]>("/bitacora/", { params: { sede, accion: "montaje.rearmado", limite: 200 } }).then((r) => r.data);
