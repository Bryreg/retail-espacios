/**
 * El reporte de montaje guardado en el teléfono (2026-10-28).
 *
 * Quien monta reporta desde el piso del supermercado, donde la señal va y
 * viene. Si el envío falla por la red, el reporte —con su foto— queda guardado
 * acá hasta que llega al servidor: se manda solo cuando vuelve la señal, y si
 * la página se cierra o se recarga, el formulario lo ofrece para mandarlo.
 *
 * IndexedDB y no `localStorage`: la foto es un archivo (cientos de KB) y
 * `localStorage` sólo guarda texto, con un tope de pocos MB. Sin IndexedDB
 * (navegación privada en algunos teléfonos) todo esto no hace nada y el
 * formulario sigue como antes: el reporte sigue en pantalla mientras no se
 * cierre.
 */
import type { MountMotivo } from "../api/mounts";
import { diaEnColombia, horaEnColombia, hoyEnColombia } from "./canon";
import { diaCorto } from "./supervision";

export interface BorradorDeMontaje {
  estado: "montado" | "no_montado";
  motivo?: MountMotivo;
  nota?: string;
  /** El nombre que escribió quien monta (por el enlace del correo). */
  quien?: string;
  foto: Blob | null;
  fotoNombre?: string;
  /** Cuándo se guardó (ISO). */
  guardado: string;
}

const BASE = "recabra-montaje";
const ALMACEN = "borradores";

function abrirBase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      const pedido = indexedDB.open(BASE, 1);
      pedido.onupgradeneeded = () => { pedido.result.createObjectStore(ALMACEN); };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => resolve(null);
      pedido.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function conAlmacen<T>(modo: IDBTransactionMode, hacer: (a: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await abrirBase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ALMACEN, modo);
      const pedido = hacer(tx.objectStore(ALMACEN));
      tx.oncomplete = () => { db.close(); resolve(pedido.result ?? null); };
      tx.onerror = () => { db.close(); resolve(null); };
      tx.onabort = () => { db.close(); resolve(null); };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/** La clave del reporte guardado: el espacio y el inicio de su contrato (el
 *  reporte de un contrato no vale para el siguiente sobre el mismo espacio).
 *  La usan el formulario y la pantalla del enlace, que lo busca al abrir. */
export function claveDeBorrador(item: { code: string; desde: string }): string {
  return `${item.code}|${item.desde}`;
}

/** Se avisa en la ventana cada vez que se guarda o se borra un reporte: la
 *  lista de Montajes marca las filas con uno sin mandar y lo saca al mandarlo
 *  o descartarlo. */
export const CAMBIARON_LOS_BORRADORES = "recabra-borradores-de-montaje";

function avisarQueCambiaron(): void {
  try { window.dispatchEvent(new Event(CAMBIARON_LOS_BORRADORES)); } catch { /* sin ventana */ }
}

/** Guarda el reporte. Devuelve si quedó guardado (sin IndexedDB, no). */
export async function guardarBorrador(clave: string, b: BorradorDeMontaje): Promise<boolean> {
  const r = await conAlmacen("readwrite", (a) => a.put(b, clave));
  avisarQueCambiaron();
  return r !== null;
}

/** Las claves (`claveDeBorrador`) de todos los reportes guardados en este
 *  equipo. Sin IndexedDB, ninguna. */
export async function clavesDeBorradores(): Promise<Set<string>> {
  const r = await conAlmacen<IDBValidKey[]>("readonly", (a) => a.getAllKeys());
  return new Set((r ?? []).filter((k): k is string => typeof k === "string"));
}

export async function leerBorrador(clave: string): Promise<BorradorDeMontaje | null> {
  const r = await conAlmacen<BorradorDeMontaje | undefined>("readonly", (a) => a.get(clave));
  return r && typeof r === "object" && (r.estado === "montado" || r.estado === "no_montado") ? r : null;
}

export async function borrarBorrador(clave: string): Promise<void> {
  await conAlmacen("readwrite", (a) => a.delete(clave));
  avisarQueCambiaron();
}

/** Un error de red (no llegó respuesta del servidor), a diferencia de un
 *  «no» del servidor (403, 409, 422), que guardarlo no arregla. */
export function esErrorDeRed(e: unknown): boolean {
  const x = e as { response?: unknown; code?: string; message?: string } | null;
  if (!x || x.response) return false;
  return x.code === "ERR_NETWORK" || x.code === "ECONNABORTED" || x.code === "ETIMEDOUT"
    || /network|timeout|internet|failed to fetch/i.test(x.message ?? "");
}

/** «hoy a las 5:12 p. m.»; si no, «el 27 oct a las 5:12 p. m.». El día y la
 *  hora de Colombia (`horaEnColombia`), la misma forma que la guía. */
export function cuandoSeGuardo(iso: string): string {
  const hora = horaEnColombia(iso);
  const dia = diaEnColombia(iso);
  return dia === hoyEnColombia() ? `hoy a las ${hora}` : `el ${diaCorto(dia)} a las ${hora}`;
}
