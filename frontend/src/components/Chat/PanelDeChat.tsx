import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import Cajon from "../Armazon/Cajon";
import { escribirMensaje, getMiChat, type AdjuntoDeChat, type MiChat } from "../../api/chat";
import { describeError } from "../../api/client";
import { useChatStore } from "../../store/chatStore";
import Hilo, { CuentaAsociada, VisorDeAdjunto } from "./Hilo";
import Redactar from "./Redactar";

/** Cada cuánto vuelve a preguntar el panel abierto. Sin WebSocket: alcanza. */
export const CONSULTA_PANEL_MS = 15_000;
const HORARIO = "Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m.";

/**
 * El panel del chat de servicio al cliente (2026-11-25, dibujo aprobado): un
 * cajón a la derecha con «Servicio al cliente de RECABRA», el horario, los
 * mensajes y abajo «Escribe tu mensaje», el clip y «Enviar». Sólo el dueño
 * llega acá (lo decide el servidor: `chatStore.disponible`).
 *
 * Abierto desde Suscripción › «Enviar el comprobante por el chat», el mensaje
 * queda asociado a la cuenta de cobro pendiente: su número se ve arriba del
 * texto y viaja con el mensaje.
 */
export default function PanelDeChat() {
  const cerrar = useChatStore((s) => s.cerrar);
  const cuenta = useChatStore((s) => s.cuenta);
  const soltarCuenta = useChatStore((s) => s.soltarCuenta);
  const setSinLeer = useChatStore((s) => s.setSinLeer);
  const [datos, setDatos] = useState<MiChat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<AdjuntoDeChat | null>(null);

  const leer = useCallback(async () => {
    try {
      const d = await getMiChat();
      setDatos(d);
      setError(null);
      setSinLeer(0);
    } catch (err) {
      setError(describeError(err, "No se pudieron leer los mensajes. Prueba de nuevo en un rato."));
    }
  }, [setSinLeer]);

  useEffect(() => {
    void leer();
    const reloj = window.setInterval(() => { if (document.visibilityState === "visible") void leer(); }, CONSULTA_PANEL_MS);
    return () => window.clearInterval(reloj);
  }, [leer]);

  const enviar = async (texto: string, archivo: File | null) => {
    await escribirMensaje(texto, archivo, cuenta?.id ?? null);
    soltarCuenta();
    await leer();
  };

  return (
    <Cajon titulo="Servicio al cliente de RECABRA" sub={datos?.horario ?? HORARIO} onCerrar={cerrar}
      etiqueta="Servicio al cliente de RECABRA" ancho={440} capa={20}>
      <div className="chat" data-panel-chat>
        {error && !datos ? (
          <div className="chat-lista"><p className="chat-vacio" role="alert">{error}</p></div>
        ) : !datos ? (
          <div className="chat-lista"><p className="chat-vacio" role="status">Abriendo los mensajes…</p></div>
        ) : (
          <Hilo
            mensajes={datos.mensajes}
            lado="cliente"
            nombreDelOtro="RECABRA"
            vacio="Escríbenos lo que necesites. Si vas a mandar el comprobante de una transferencia, adjúntalo con el clip."
            onVer={setViendo}
          />
        )}
        {/* La política (2.8, desde la 2026-11-v6) dice que RECABRA le pide al
            usuario no enviar esto por el chat: este aviso es lo que la hace
            cierta (`test_la_politica_no_promete_un_aviso_que_el_chat_no_muestra`). */}
        <p className="chat-cuidado" data-aviso-de-cuidado>
          No envíes contraseñas, claves ni los datos completos de una tarjeta: RECABRA no los pide por este chat.
        </p>
        <Redactar
          placeholder="Escribe tu mensaje"
          etiqueta="Tu mensaje para RECABRA"
          claseEnviar="btn-principal"
          onEnviar={enviar}
          arriba={cuenta ? (
            <div className="chat-asociada" data-va-con-cuenta>
              Va con el comprobante de la <CuentaAsociada numero={cuenta.numero} />
              <button type="button" className="chat-quitar" onClick={soltarCuenta} aria-label="No asociar a la cuenta de cobro">
                <X size={14} aria-hidden />
              </button>
            </div>
          ) : undefined}
        />
      </div>
      {viendo && <VisorDeAdjunto adjunto={viendo} onCerrar={() => setViendo(null)} />}
    </Cajon>
  );
}
