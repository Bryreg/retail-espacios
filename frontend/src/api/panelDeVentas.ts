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
