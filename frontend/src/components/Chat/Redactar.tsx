import { useRef, useState, type ReactNode } from "react";
import { Paperclip, Send, X } from "lucide-react";
import { describeError } from "../../api/client";
import { tamano } from "./Hilo";

/** Lo que se acepta: lo mismo que el servidor (que igual lo comprueba por el
 *  contenido del archivo, no por esto). */
export const TIPOS_ACEPTADOS = "application/pdf,image/jpeg,image/png,image/webp";
const TIPOS = new Set(TIPOS_ACEPTADOS.split(","));
export const TOPE_ADJUNTO = 5 * 1024 * 1024;

/**
 * Escribir un mensaje: el texto, el clip con «PDF o imagen, hasta 5 MB» y
 * «Enviar». Un adjunto por mensaje. Ctrl+Enter (o ⌘+Enter) también envía.
 */
export default function Redactar({ placeholder, etiqueta, onEnviar, arriba, junto, claseEnviar }: {
  placeholder: string;
  /** El nombre del campo para un lector de pantalla. */
  etiqueta: string;
  onEnviar: (texto: string, archivo: File | null) => Promise<void>;
  /** Lo que va arriba del texto (la cuenta de cobro asociada). */
  arriba?: ReactNode;
  /** Lo que va junto a «Enviar» (la consola: «Marcar resuelto»). */
  junto?: ReactNode;
  claseEnviar: string;
}) {
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  const elegir = (f: File | null) => {
    setError(null);
    if (!f) return;
    if (!TIPOS.has(f.type)) { setError("Sólo se pueden adjuntar archivos PDF o imágenes JPG, PNG o WEBP."); return; }
    if (f.size > TOPE_ADJUNTO) { setError("El archivo pesa más de 5 MB."); return; }
    setArchivo(f);
  };

  const enviar = async () => {
    if (enviando) return;
    if (!texto.trim() && !archivo) { setError("Escribe un mensaje o adjunta un archivo."); return; }
    setEnviando(true);
    setError(null);
    try {
      await onEnviar(texto.trim(), archivo);
      setTexto("");
      setArchivo(null);
      if (entrada.current) entrada.current.value = "";
    } catch (err) {
      setError(describeError(err, "No se pudo enviar el mensaje. Prueba de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="chat-redactar" data-redactar>
      {arriba}
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={placeholder}
        aria-label={etiqueta}
        maxLength={4000}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(); } }}
      />
      {error && <p className="chat-error" role="alert">{error}</p>}
      <div className="chat-fila">
        <input ref={entrada} type="file" accept={TIPOS_ACEPTADOS} hidden aria-hidden tabIndex={-1}
          onChange={(e) => elegir(e.target.files?.[0] ?? null)} data-elegir-adjunto />
        <button type="button" className="chat-clip" onClick={() => entrada.current?.click()}
          aria-label="Adjuntar un PDF o una imagen" title="Adjuntar un PDF o una imagen, hasta 5 MB">
          <Paperclip size={16} strokeWidth={1.75} aria-hidden />
        </button>
        {archivo ? (
          <span className="chat-elegido" data-adjunto-elegido>
            <span>{archivo.name} · {tamano(archivo.size)}</span>
            <button type="button" className="chat-quitar" onClick={() => { setArchivo(null); if (entrada.current) entrada.current.value = ""; }}
              aria-label="Quitar el adjunto"><X size={14} aria-hidden /></button>
          </span>
        ) : (
          <span className="chat-ayudita">PDF o imagen, hasta 5 MB</span>
        )}
        {junto}
        <button type="button" className={`chat-enviar ${claseEnviar}`} onClick={() => void enviar()} disabled={enviando}>
          <Send size={14} strokeWidth={1.9} aria-hidden /> {enviando ? "Enviando…" : "Enviar"}
        </button>
      </div>
    </div>
  );
}
