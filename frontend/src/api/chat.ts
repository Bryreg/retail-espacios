import client from "./client";

// ─── El chat de servicio al cliente (2026-11-25) ────────────────────────────
//
// `backend/app/routers/chat.py`. Del supermercado, sólo el dueño
// (`/clientes/mi-chat…`); de la consola, la operadora (`/plataforma/mensajes…`).
// Con el chat apagado (`CHAT_DE_SERVICIO`) todo contesta 404, y la pantalla
// queda exactamente como antes: el botón «Ayuda» y la entrada «Mensajes» sólo
// aparecen si el servidor contesta.

export interface AdjuntoDeChat {
  id: number;
  nombre: string;
  tipo: string;
  tamano: number;
}

export interface MensajeDeChat {
  id: number;
  autor: "cliente" | "recabra";
  texto: string;
  creado_en: string;
  adjunto: AdjuntoDeChat | null;
  /** La cuenta de cobro a la que va asociado (el comprobante). */
  factura: { id: number; numero: string | null } | null;
  /** Del lado del supermercado: lo escribió esta misma persona. */
  propio?: boolean;
  /** Si el otro lado ya lo vio. */
  leido?: boolean | null;
}

export interface MiChat {
  horario: string;
  estado: "abierta" | "resuelta" | null;
  mensajes: MensajeDeChat[];
  sin_leer: number;
}

export const getMiChat = (): Promise<MiChat> => client.get<MiChat>("/clientes/mi-chat").then((r) => r.data);

export const getSinLeer = (): Promise<number> =>
  client.get<{ sin_leer: number }>("/clientes/mi-chat/sin-leer").then((r) => r.data.sin_leer);

function formulario(texto: string, archivo: File | null, facturaId?: number | null): FormData {
  const f = new FormData();
  f.append("texto", texto);
  if (facturaId) f.append("factura_id", String(facturaId));
  if (archivo) f.append("archivo", archivo, archivo.name);
  return f;
}

export const escribirMensaje = (texto: string, archivo: File | null, facturaId?: number | null): Promise<MensajeDeChat> =>
  client.post<MensajeDeChat>("/clientes/mi-chat/mensajes", formulario(texto, archivo, facturaId)).then((r) => r.data);

/** El adjunto, como `Blob` (con la sesión en la cabecera: nunca un token en
 *  la dirección). El servidor lo manda como descarga; acá se abre en un visor. */
export const bajarAdjunto = (id: number, consola = false): Promise<Blob> =>
  client
    .get(consola ? `/plataforma/mensajes/adjuntos/${id}` : `/clientes/mi-chat/adjuntos/${id}`, { responseType: "blob" })
    .then((r) => r.data as Blob);

// ─── La consola ─────────────────────────────────────────────────────────────

export interface ResumenDeMensajes {
  sin_leer: number;
  abiertas: number;
  horario: string;
}

export interface FilaDeBandeja {
  slug: string;
  nombre: string;
  estado: "abierta" | "resuelta";
  sin_leer: number;
  ultimo_en: string | null;
  ultimo_autor: "cliente" | "recabra";
  ultimo_texto: string;
  ultimo_con_adjunto: boolean;
}

export interface Bandeja {
  horario: string;
  sin_leer: number;
  abiertas: number;
  conversaciones: FilaDeBandeja[];
}

export interface ContextoDelCliente {
  plan: "gratis" | "pago";
  suscripcion: { valor_cop: number; unidad: string; cantidad: number; modo: string } | null;
  estado_cuenta: string;
  cuenta_pendiente: {
    id: number;
    numero: string | null;
    periodo: string;
    vence_el: string | null;
    total_cop: number;
    saldo_cop: number;
    en_disputa: boolean;
  } | null;
}

export interface ConversacionDeConsola {
  slug: string;
  nombre: string;
  horario: string;
  estado: "abierta" | "resuelta" | null;
  resuelta_en?: string | null;
  mensajes: MensajeDeChat[];
  contexto: ContextoDelCliente | null;
}

export const getResumenDeMensajes = (): Promise<ResumenDeMensajes> =>
  client.get<ResumenDeMensajes>("/plataforma/mensajes/resumen").then((r) => r.data);

export const getBandeja = (): Promise<Bandeja> => client.get<Bandeja>("/plataforma/mensajes").then((r) => r.data);

export const getConversacion = (slug: string): Promise<ConversacionDeConsola> =>
  client.get<ConversacionDeConsola>(`/plataforma/mensajes/${encodeURIComponent(slug)}`).then((r) => r.data);

export const responderMensaje = (slug: string, texto: string, archivo: File | null): Promise<MensajeDeChat> =>
  client
    .post<MensajeDeChat>(`/plataforma/mensajes/${encodeURIComponent(slug)}`, formulario(texto, archivo))
    .then((r) => r.data);

export const marcarResuelta = (slug: string): Promise<{ slug: string; estado: string }> =>
  client.post(`/plataforma/mensajes/${encodeURIComponent(slug)}/resuelto`).then((r) => r.data);
