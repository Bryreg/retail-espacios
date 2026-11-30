import client from "./client";

// ─── La integración con el ERP del supermercado (2026-11-26) ────────────────
//
// `backend/app/routers/integracion.py`, las rutas de la APP (con la sesión):
// la tarjeta de Ajustes y las llaves (sólo el dueño), el buscador de productos
// del planograma, el corte propuesto, la columna de Contratos y el NIT de los
// proveedores (administración). La API que llama el ERP (`/integracion/v1`) no
// la usa la pantalla. Con la integración apagada (`INTEGRACION_ERP`) todo
// contesta 404 y la pantalla queda exactamente como antes.

export interface Disponible {
  /** Cuántos productos activos mandó el ERP (0: el planograma queda como antes). */
  catalogo: number;
  /** Si el dueño ya generó alguna llave (sin eso, Contratos no cambia). */
  llaves: boolean;
  /** El conector Siesa (2026-11-30): sólo con su interruptor encendido y para
   *  quien administra. Sin esto, nada de Siesa se dibuja. */
  siesa?: { conectado: boolean };
}

export interface LlavePublica {
  id: number;
  nombre: string;
  /** `rcb_AbCdEf…wXyZ`: para reconocerla, nunca la llave entera. */
  pista: string;
  creada_en: string | null;
  ultimo_uso_en: string | null;
}

export interface LoRecibido {
  productos: { activos: number; total: number; ultimo_recibido_en: string | null };
  ventas: { ultimo_recibido_en: string | null; ultima_fecha: string | null };
  cobros_del_mes: { periodo: string; registrados: number; rechazados: number };
}

export interface Tarjeta {
  api: string;
  /** El plan del supermercado (2026-11-26): en gratis no se genera una llave. */
  plan?: "gratis" | "pago";
  tope: number;
  llaves: LlavePublica[];
  recibido: LoRecibido;
}

export interface ProductoDelErp {
  id_externo: string;
  nombre: string;
  codigo_barras: string | null;
  categoria: string | null;
  nit_proveedor: string | null;
  activo: boolean;
}

export interface PropuestaDeVentas {
  valor: number;
  dias_con_ventas: number;
  dias_del_periodo: number;
  dias_sin_ventas: string[];
  recibidas_en: string | null;
}

export interface VentasDelPeriodo {
  propuesta: PropuestaDeVentas | null;
  motivo: "sin_nit" | "sin_sede" | "sin_ventas" | "nit_no_existe" | "sede_sin_emparejar" | "compras_sin_leer"
    | "sin_lectura" | null;
  supplier_id?: number;
  /** «siesa»: la cuenta salió de lo leído de Siesa (conector, 2026-11-30). */
  fuente?: "siesa";
  sede?: string | null;
  explicacion?: { titulo: string; que_hacer: string } | null;
}

export type EstadoDeCobro = "pendiente" | "registrado" | "rechazado";

export interface CobroEnElErp {
  id: string;
  lease_id: number;
  periodo: string;
  valor: number;
  tipo: "fijo" | "ventas";
  estado: EstadoDeCobro;
  documento: string | null;
  motivo: string | null;
  revisar: boolean;
  falta_nit: boolean;
  supplier_id: number;
  proveedor: string | null;
}

export interface ProveedorConNit {
  id: number;
  nombre: string;
  nit: string | null;
}

export const getDisponible = (): Promise<Disponible> =>
  client.get<Disponible>("/integracion/app/disponible").then((r) => r.data);

export const getTarjeta = (): Promise<Tarjeta> => client.get<Tarjeta>("/integracion/app/tarjeta").then((r) => r.data);

export const generarLlave = (nombre: string): Promise<LlavePublica & { llave: string }> =>
  client.post<LlavePublica & { llave: string }>("/integracion/app/llaves", { nombre }).then((r) => r.data);

export const revocarLlave = (id: number): Promise<{ id: number; revocada: boolean }> =>
  client.delete(`/integracion/app/llaves/${id}`).then((r) => r.data);

/** La colección de Postman, como `Blob` (con la sesión en la cabecera). */
export const bajarColeccion = (): Promise<Blob> =>
  client.get("/integracion/app/coleccion", { responseType: "blob" }).then((r) => r.data as Blob);

export const buscarProductos = (buscar: string): Promise<{ total: number; productos: ProductoDelErp[] }> =>
  client.get("/integracion/app/productos", { params: { buscar } }).then((r) => r.data);

export const productoPorId = (id: string): Promise<ProductoDelErp | null> =>
  client.get<{ productos: ProductoDelErp[] }>("/integracion/app/productos", { params: { id } })
    .then((r) => r.data.productos[0] ?? null);

export const ventasDelPeriodo = (leaseId: number, desde: string, hasta: string): Promise<VentasDelPeriodo> =>
  client.get<VentasDelPeriodo>("/integracion/app/ventas-del-periodo", { params: { lease_id: leaseId, desde, hasta } })
    .then((r) => r.data);

export const cobrosEnElErp = (sede: string): Promise<CobroEnElErp[]> =>
  client.get<{ cobros: CobroEnElErp[] }>("/integracion/app/cobros", { params: { sede } }).then((r) => r.data.cobros);

export const volverAOfrecer = (id: string): Promise<{ id: string; estado: EstadoDeCobro }> =>
  client.post(`/integracion/app/cobros/${encodeURIComponent(id)}/volver-a-ofrecer`).then((r) => r.data);

export const proveedoresConNit = (): Promise<ProveedorConNit[]> =>
  client.get<{ proveedores: ProveedorConNit[] }>("/integracion/app/proveedores").then((r) => r.data.proveedores);

export const ponerNit = (id: number, nit: string): Promise<ProveedorConNit> =>
  client.put<ProveedorConNit>(`/integracion/app/proveedores/${id}/nit`, { nit }).then((r) => r.data);

// ─── Para leer ──────────────────────────────────────────────────────────────

const ZONA = "America/Bogota";
const DIA = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA });
const HORA = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA });
const CORTO = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: ZONA });

/** «hoy, 6:00 a. m.», «ayer, 9:15 p. m.» o «16 nov, 6:00 a. m.»: el día y la
 *  hora de Colombia, no los del navegador. */
export function cuando(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + "Z");
  if (Number.isNaN(t.getTime())) return "—";
  const dia = DIA.format(t);
  const hoy = DIA.format(new Date());
  const ayer = DIA.format(new Date(Date.now() - 86_400_000));
  const hora = HORA.format(t).replace(/\s+/g, " ");
  if (dia === hoy) return `hoy, ${hora}`;
  if (dia === ayer) return `ayer, ${hora}`;
  return `${CORTO.format(t).replace(".", "")}, ${hora}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «2026-11» → «nov»; «2026-11-16» → «16 nov». */
export function mesCorto(periodo: string): string {
  const [, m] = periodo.split("-");
  return MESES[Number(m) - 1] ?? periodo;
}

export function diaCorto(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MESES[Number(m) - 1] ?? ""}`.trim();
}

/** «1.248» con el punto de los miles. */
export const miles = (n: number) => n.toLocaleString("es-CO");
