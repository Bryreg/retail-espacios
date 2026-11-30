import client from "./client";

// ─── El conector Siesa (2026-11-30) ─────────────────────────────────────────
//
// `backend/app/routers/siesa.py`: RECABRA LEE de Siesa Hub con las credenciales
// que escribe el dueño. Todo bajo `/integracion/app/siesa`; apagado
// (`CONECTOR_SIESA`), 404 y la pantalla queda como antes. Las credenciales
// nunca vuelven: sólo sus últimos 4 caracteres.

export type Ambiente = "pruebas" | "produccion";

export interface ExplicacionDeSiesa {
  tipo: string;
  consulta: string | null;
  titulo: string;
  detalle: string;
  que_hacer: string;
}

export interface ConexionPublica {
  ambiente: Ambiente;
  razon_social: string | null;
  conectada_en: string | null;
  cambiada_en: string | null;
  /** Sólo para el dueño. */
  id_compania?: string;
  client_id?: string;
  conni_key?: string;
  conni_token?: string;
}

export interface EstadoSiesa {
  conectado: boolean;
  conexion: ConexionPublica | null;
  produccion_disponible: boolean;
  consultas: { consulta: string; nombre: string }[];
  llave_lista?: boolean;
  llaves_vivas?: number;
  /** Para el administrador: el correo del dueño de la cuenta. */
  duenio?: string | null;
  lectura?: {
    terminada_en: string | null;
    empezada_en: string | null;
    a_medias: boolean;
    leyendo: boolean;
    error: ExplicacionDeSiesa | null;
    error_en: string | null;
    compras_ok: boolean;
    compras_error: ExplicacionDeSiesa | null;
  };
  productos?: { leidos: number; ultimo: string | null };
  ventas?: { hasta: string | null };
  sedes?: { total: number; emparejadas: number; sin_emparejar: string[] };
  compartidos?: { por_revisar: number; decididos: number };
}

export interface Credenciales {
  id_compania: string;
  client_id: string;
  conni_key: string;
  conni_token: string;
  ambiente: Ambiente;
}

export interface Prueba {
  ok: boolean;
  ambiente: Ambiente;
  razon_social: string | null;
  centros: number | null;
  consultas: { consulta: string; nombre: string; ok: boolean; error?: ExplicacionDeSiesa }[];
  error: ExplicacionDeSiesa | null;
  /** Desde cuándo leerá las ventas la primera vez (con la prueba buena). */
  desde?: string;
}

export interface SedesYCentros {
  sedes: { sede: string; id_co: string | null; descripcion: string | null }[];
  centros: { id_co: string; descripcion: string | null; activo: boolean; de: string | null }[];
}

export interface ProveedorDeSiesa { nit: string; nombre: string }

export interface Compartido {
  id: string;
  nombre: string;
  estado: "por_revisar" | "cuenta" | "no_cuenta";
  habitual: ProveedorDeSiesa;
  otros: ProveedorDeSiesa[];
  opciones: ProveedorDeSiesa[];
  vendio_el_mes_pasado: number;
  cuenta_para: ProveedorDeSiesa | null;
  decidido_en: string | null;
}

export interface Compartidos { mes: string; por_revisar: Compartido[]; decididos: Compartido[] }

export interface ContratoEnSiesa {
  lease_id: number;
  estado: "ok" | "sin_nit" | "nit_no_existe" | "sede_sin_emparejar" | "sin_lectura";
  hasta: string | null;
  supplier_id: number | null;
  nit: string | null;
  sede: string | null;
}

export interface PropuestaDeSiesa {
  valor: number;
  venta_bruta: number;
  descuentos: number;
  devoluciones: number;
  dias_con_datos: number;
  dias_del_periodo: number;
  dias_sin_datos: string[];
  recibidas_en: string | null;
  id_co: string;
  centro: string | null;
  compartidos_fuera: { cantidad: number; valor: number };
  base_si_cuentan: number;
}

export const estadoSiesa = (): Promise<EstadoSiesa> =>
  client.get<EstadoSiesa>("/integracion/app/siesa").then((r) => r.data);

export const probarSiesa = (c: Credenciales): Promise<Prueba> =>
  client.post<Prueba>("/integracion/app/siesa/probar", c).then((r) => r.data);

export const conectarSiesa = (c: Credenciales & { revocar_llaves?: boolean }) =>
  client.post<{ conexion: ConexionPublica; nueva: boolean; llaves_revocadas: number }>("/integracion/app/siesa/conectar", c)
    .then((r) => r.data);

export const desconectarSiesa = () => client.delete("/integracion/app/siesa").then((r) => r.data);

export const leerAhora = (): Promise<{ empezo: boolean }> =>
  client.post<{ empezo: boolean }>("/integracion/app/siesa/leer").then((r) => r.data);

export const sedesYCentros = (): Promise<SedesYCentros> =>
  client.get<SedesYCentros>("/integracion/app/siesa/sedes").then((r) => r.data);

export const emparejarSede = (sede: string, idCo: string | null) =>
  client.put(`/integracion/app/siesa/sedes/${encodeURIComponent(sede)}`, { id_co: idCo }).then((r) => r.data);

export const leerCompartidos = (): Promise<Compartidos> =>
  client.get<Compartidos>("/integracion/app/siesa/compartidos").then((r) => r.data);

export const decidirCompartido = (id: string, decision: "cuenta" | "no_cuenta", nit?: string) =>
  client.put(`/integracion/app/siesa/compartidos/${encodeURIComponent(id)}`, { decision, nit }).then((r) => r.data);

export const contratosEnSiesa = (sede: string): Promise<ContratoEnSiesa[]> =>
  client.get<{ contratos: ContratoEnSiesa[] }>("/integracion/app/siesa/contratos", { params: { sede } })
    .then((r) => r.data.contratos);

/** El detalle de un 422 de «Conectar» (la prueba que falló), si viene. */
export function pruebaDelError(e: unknown): Prueba | null {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (d && typeof d === "object" && "prueba" in d) return (d as { prueba: Prueba }).prueba;
  return null;
}
