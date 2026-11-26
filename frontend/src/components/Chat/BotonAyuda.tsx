import { lazy, Suspense, useEffect } from "react";
import { MessageCircle } from "lucide-react";
import { getSinLeer } from "../../api/chat";
import { useAuthStore } from "../../store/authStore";
import { useChatStore } from "../../store/chatStore";
import "./chat.css";

const PanelDeChat = lazy(() => import("./PanelDeChat"));

/** Cada cuánto pregunta el botón si RECABRA respondió (y al volver a la pestaña). */
export const CONSULTA_SIN_LEER_MS = 2 * 60_000;

function estadoDe(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

/**
 * El botón «Ayuda» fijo abajo a la derecha (2026-11-25, dibujo aprobado): abre
 * el chat de servicio al cliente de RECABRA. Convive con el «?» de la guía de
 * cada pantalla, que sigue arriba.
 *
 * Sólo para el DUEÑO y sólo con el chat encendido: lo decide el servidor. Un
 * 404 (chat apagado) o un 403 (administrador, trabajador) lo esconden y dejan
 * de preguntar. Con un punto cuando hay respuestas sin leer: pregunta cada
 * `CONSULTA_SIN_LEER_MS` y al volver a la pestaña. Sin WebSocket.
 *
 * `enBloqueo`: dibujado sobre la pantalla de cuenta suspendida, donde no hay
 * barra de abajo en el teléfono.
 */
export default function BotonAyuda({ enBloqueo = false }: { enBloqueo?: boolean }) {
  const token = useAuthStore((s) => s.token);
  const rol = useAuthStore((s) => s.rolCliente);
  const plataforma = useAuthStore((s) => s.plataforma);
  const disponible = useChatStore((s) => s.disponible);
  const sinLeer = useChatStore((s) => s.sinLeer);
  const abierto = useChatStore((s) => s.abierto);
  const abrir = useChatStore((s) => s.abrir);

  useEffect(() => {
    const chat = useChatStore.getState();
    // Un administrador o un trabajador ni pregunta. Una sesión vieja sin el
    // rol guardado pregunta: el servidor contesta 403 si no es el dueño.
    if (!token || plataforma || rol === "admin" || rol === "worker") {
      chat.setDisponible(false);
      return;
    }
    let vivo = true;
    let reloj: number | undefined;
    const mirar = async () => {
      try {
        const n = await getSinLeer();
        if (!vivo) return;
        useChatStore.getState().setDisponible(true);
        useChatStore.getState().setSinLeer(n);
      } catch (err) {
        if (!vivo) return;
        const s = estadoDe(err);
        if (s === 404 || s === 403 || s === 401) {
          useChatStore.getState().setDisponible(false);
          vivo = false;
          if (reloj) window.clearInterval(reloj);
        }
      }
    };
    void mirar();
    reloj = window.setInterval(() => void mirar(), CONSULTA_SIN_LEER_MS);
    const alVolver = () => { if (document.visibilityState === "visible" && vivo) void mirar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [token, rol, plataforma]);

  if (!disponible) return null;
  return (
    <>
      <button
        type="button"
        className="chat-ayuda"
        onClick={() => abrir()}
        aria-label={sinLeer > 0 ? "Ayuda: tienes respuestas de RECABRA sin leer" : "Ayuda: escribir a servicio al cliente de RECABRA"}
        title="Servicio al cliente de RECABRA"
        data-chat-ayuda
        data-sin-leer={sinLeer > 0 ? "" : undefined}
        data-en-bloqueo={enBloqueo ? "" : undefined}
      >
        <MessageCircle size={16} strokeWidth={1.9} aria-hidden /> Ayuda
        {sinLeer > 0 && <span className="chat-punto" aria-hidden />}
      </button>
      {abierto && (
        <Suspense fallback={null}>
          <PanelDeChat />
        </Suspense>
      )}
    </>
  );
}
