import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileText, Image as ImagenIcono, X } from "lucide-react";
import { bajarAdjunto, type AdjuntoDeChat, type MensajeDeChat } from "../../api/chat";
import { describeError } from "../../api/client";
import "./chat.css";

/**
 * La conversación, como la dibujan el panel del dueño y la bandeja de la
 * consola (2026-11-25): los mensajes de un lado a la derecha y los del otro a
 * la izquierda, con el día arriba, la hora abajo, la cuenta de cobro asociada
 * y la ficha del adjunto. Tocar la ficha abre el visor.
 *
 * `lado` dice desde dónde se mira: el dueño ve sus mensajes a la derecha
 * («Tú») y los de RECABRA a la izquierda; la operadora, al revés.
 */

const ZONA = "America/Bogota";
const HORA = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA });
const DIA_CLAVE = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA });
const DIA_LARGO = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: ZONA });

export function hora(iso: string): string {
  return HORA.format(new Date(iso)).replace(/ | /g, " ");
}

export function diaDe(iso: string): string {
  const d = new Date(iso);
  const clave = DIA_CLAVE.format(d);
  const hoy = DIA_CLAVE.format(new Date());
  const ayer = DIA_CLAVE.format(new Date(Date.now() - 86_400_000));
  if (clave === hoy) return "Hoy";
  if (clave === ayer) return "Ayer";
  return DIA_LARGO.format(d).replace(".", "");
}

/** «Hace 5 min», «hace 1 h», «ayer», o la fecha. */
export function haceCuanto(iso: string | null): string {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60 && diaDe(iso) === "Hoy") return `hace ${Math.floor(min / 60)} h`;
  const d = diaDe(iso);
  return d === "Ayer" ? "ayer" : d;
}

export function tamano(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function tipoCorto(tipo: string): string {
  return { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WEBP" }[tipo] ?? "Archivo";
}

/** La ficha del adjunto: icono, nombre y «PDF · 184 KB». */
export function FichaDeAdjunto({ adjunto, onVer }: { adjunto: AdjuntoDeChat; onVer?: () => void }) {
  const esPdf = adjunto.tipo === "application/pdf";
  const Icono = esPdf ? FileText : ImagenIcono;
  const cuerpo = (
    <>
      <span className={`icono${esPdf ? "" : " imagen"}`}><Icono size={16} strokeWidth={1.75} aria-hidden /></span>
      <span className="txt">
        <b>{adjunto.nombre}</b>
        <span>{tipoCorto(adjunto.tipo)} · {tamano(adjunto.tamano)}</span>
      </span>
    </>
  );
  if (!onVer) return <div className="chat-adjunto" data-adjunto={adjunto.id}>{cuerpo}</div>;
  return (
    <button type="button" className="chat-adjunto" onClick={onVer} data-adjunto={adjunto.id}
      aria-label={`Ver el adjunto ${adjunto.nombre}`}>
      {cuerpo}
    </button>
  );
}

/** El visor: la imagen o el PDF, bajados con la sesión (nunca un token en la
 *  dirección) y mostrados desde la memoria del navegador. «Descargar» guarda
 *  el mismo archivo. */
export function VisorDeAdjunto({ adjunto, consola = false, onCerrar }: {
  adjunto: AdjuntoDeChat;
  consola?: boolean;
  onCerrar: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    let creada: string | null = null;
    bajarAdjunto(adjunto.id, consola)
      .then((blob) => {
        if (!vivo) return;
        // El tipo es el que comprobó el servidor por el contenido.
        creada = URL.createObjectURL(new Blob([blob], { type: adjunto.tipo }));
        setUrl(creada);
      })
      .catch((err) => { if (vivo) setError(describeError(err, "No se pudo abrir el adjunto.")); });
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [adjunto.id, adjunto.tipo, consola]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onCerrar(); } };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [onCerrar]);
  return (
    <div className="chat-visor-capa" onClick={onCerrar}>
      <div className="chat-visor" role="dialog" aria-modal="true" aria-label={`Adjunto ${adjunto.nombre}`}
        onClick={(e) => e.stopPropagation()} data-visor-adjunto>
        <header>
          <b>{adjunto.nombre}</b>
          {url && <a href={url} download={adjunto.nombre}><Download size={14} aria-hidden /> Descargar</a>}
          <button type="button" onClick={onCerrar} aria-label="Cerrar el adjunto"><X size={14} aria-hidden /> Cerrar</button>
        </header>
        <div className="lienzo">
          {error ? <p role="alert">{error}</p>
            : !url ? <p role="status">Abriendo…</p>
            : adjunto.tipo === "application/pdf" ? <iframe src={url} title={adjunto.nombre} />
            : <img src={url} alt={adjunto.nombre} />}
        </div>
      </div>
    </div>
  );
}

/** La cuenta de cobro asociada a un mensaje. */
export function CuentaAsociada({ numero }: { numero: string | null }) {
  return (
    <span className="chat-cuenta" data-cuenta-asociada>
      Cuenta de cobro <span className="cod">{numero ?? "sin número"}</span>
    </span>
  );
}

export default function Hilo({ mensajes, lado, nombreDelOtro, vacio, onVer, extraDelAdjunto }: {
  mensajes: MensajeDeChat[];
  /** Desde dónde se mira: `cliente` (el dueño) o `recabra` (la operadora). */
  lado: "cliente" | "recabra";
  /** Cómo se llama el otro lado: «RECABRA» para el dueño; el supermercado para la operadora. */
  nombreDelOtro: string;
  vacio: string;
  onVer: (a: AdjuntoDeChat) => void;
  /** Botones junto a la ficha del adjunto (la consola: «Registrar el pago»). */
  extraDelAdjunto?: (m: MensajeDeChat) => ReactNode;
}) {
  const fin = useRef<HTMLDivElement>(null);
  const ultimo = mensajes.length ? mensajes[mensajes.length - 1].id : 0;
  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [ultimo]);
  if (mensajes.length === 0) return <div className="chat-lista"><p className="chat-vacio">{vacio}</p></div>;
  const ultimoMio = [...mensajes].reverse().find((m) => m.autor === lado)?.id;
  let diaAnterior = "";
  return (
    <div className="chat-lista" role="log" aria-label="Mensajes" data-hilo>
      {mensajes.map((m) => {
        const dia = diaDe(m.creado_en);
        const cambia = dia !== diaAnterior;
        diaAnterior = dia;
        const mio = m.autor === lado;
        const leido = mio && m.id === ultimoMio && m.leido != null ? (m.leido ? " · Visto" : " · Enviado") : "";
        return (
          <Fragment key={m.id}>
            {cambia && <div className="chat-dia">{dia}</div>}
            <div className={`chat-msg ${mio ? "propio" : "ajeno"}`} data-mensaje={m.id} data-autor={m.autor}>
              {!mio && <span className="chat-quien">{nombreDelOtro}</span>}
              {m.factura && <CuentaAsociada numero={m.factura.numero} />}
              {m.texto && <div className="chat-burbuja">{m.texto}</div>}
              {m.adjunto && (
                <div className="chat-fila">
                  <FichaDeAdjunto adjunto={m.adjunto} onVer={() => onVer(m.adjunto!)} />
                  {extraDelAdjunto?.(m)}
                </div>
              )}
              <span className="chat-meta">{mio && lado === "cliente" ? "Tú · " : ""}{hora(m.creado_en)}{leido}</span>
            </div>
          </Fragment>
        );
      })}
      <div ref={fin} />
    </div>
  );
}
