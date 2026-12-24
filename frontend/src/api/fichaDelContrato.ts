import client from "./client";
import type { LineaDeHechoHoy } from "./panelDeVentas";

/**
 * La ficha del contrato (etapa 5 B del rediseño; MAPA §3.2). Todo es de
 * administración (`backend/tests/test_ventas_ficha.py`). `clave` es cualquier
 * línea de la venta: `c12` un contrato, `r7` un apartado.
 */

export interface LineaDeLaFicha {
  clave: string;
  lease_id: number | null;
  reserva_id: number | null;
  espacio: string | null;
  space_id: number | null;
  codigo: string;
  nombre: string;
  proveedor_id: number;
  proveedor: string | null;
  correo_proveedor: string | null;
  marca: string | null;
  desde: string;
  hasta: string;
  vigente: boolean;
  caduca?: string;
}

export interface FichaDeLaVenta {
  clave: string;
  venta_id: number | null;
  sede: string;
  sede_de_ejemplo: boolean;
  lineas: LineaDeLaFicha[];
}

export const fichaDeLaVenta = (clave: string): Promise<FichaDeLaVenta> =>
  client.get<FichaDeLaVenta>(`/ventas/${clave}`).then((r) => r.data);

/** Un correo armado ahora, con los datos de hoy (no se guardan copias). */
export interface VistaDelCorreo {
  para: string[];
  asunto: string;
  filas: [string, string][];
  pie: string;
  sin_precios?: boolean;
}

export interface FilaDeCorreos {
  tipo: "proveedor" | "comercial" | "montaje" | "cambio" | "recordar" | "fin";
  que: string;
  nota: string;
  a_quien: string;
  direccion: string[];
  cuando: string | null;
  salio: boolean;
  correo: VistaDelCorreo | null;
  sin_vista?: string;
}

export interface CorreosDeLaVenta {
  sede: string;
  sede_de_ejemplo: boolean;
  correo_listo: boolean;
  contratos: { proveedor_id: number; proveedor: string; leases: number[]; filas: FilaDeCorreos[] }[];
}

export const correosDeLaVenta = (clave: string): Promise<CorreosDeLaVenta> =>
  client.get<CorreosDeLaVenta>(`/ventas/${clave}/correos`).then((r) => r.data);

/** Lo que saldría al terminar esos muebles (lo mismo que sale al confirmar). */
export interface AvisosAlTerminarVarios {
  sede_de_ejemplo: boolean;
  correo_listo: boolean;
  termina: string;
  proveedores: { proveedor: string | null; proveedor_correo: string | null; espacios: string[]; al_proveedor: VistaDelCorreo | null }[];
  quien_monta: {
    correos: string[]; retira: string[]; no_armar: string[]; nada: string[];
    por_que_no: "sin_correos" | "sin_armado" | null; a_quien_monta: VistaDelCorreo | null;
  } | null;
}

export const avisosAlTerminarVarios = (clave: string, lineas: string[]): Promise<AvisosAlTerminarVarios> =>
  client.get<AvisosAlTerminarVarios>(`/ventas/${clave}/terminar`, { params: { lineas: lineas.join(",") } }).then((r) => r.data);

export type Alcance = "linea" | "contrato" | "venta";

export const terminarVarios = (clave: string, lineas: string[], motivo: string, alcance: Alcance) =>
  client.post<{ terminados: number[]; avisos: AvisosAlTerminarVarios; enviado_a: string[] }>(
    `/ventas/${clave}/terminar`, { lineas, motivo, alcance }).then((r) => r.data);

export const reenviarElContrato = (clave: string, proveedorId: number) =>
  client.post<{ avisos: { smtp_listo: boolean; comercial: string[]; montaje: string[]; proveedor: string[]; sede_de_ejemplo?: boolean } }>(
    `/ventas/${clave}/reenviar`, { proveedor_id: proveedorId }).then((r) => r.data);

/** «Historial»: lo anotado sobre esas cosas (`GET /bitacora/?entidad=&ids=`). */
export const bitacoraDe = (entidad: string, ids: (string | number)[]): Promise<LineaDeHechoHoy[]> =>
  ids.length
    ? client.get<LineaDeHechoHoy[]>("/bitacora/", { params: { entidad, ids: ids.join(","), limite: 200 } }).then((r) => r.data)
    : Promise.resolve([]);
