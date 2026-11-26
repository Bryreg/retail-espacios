import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useModalAbierto } from "../../tema";
// Sus estilos: el cajón también se abre fuera del armazón (el chat de
// servicio sobre la pantalla de cuenta suspendida, 2026-11-25).
import "../../armazon.css";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/**
 * Un cajón que se abre encima de la pantalla en uso (rediseño UX 2026-10): la
 * bandeja de Pendientes y la ficha del espacio. A la derecha desde 640 px, y
 * en el teléfono una hoja que sube desde abajo (`armazon.css`).
 *
 * Mientras está abierto ÉL es la pantalla: el botón principal de lo que quedó
 * atrás se apaga (`useModalAbierto`, la regla de un solo botón principal) y
 * Esc lo cierra. Tocar afuera también: la pantalla de atrás sigue ahí.
 */
/** Lo que se alcanza con Tab adentro del cajón. */
const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Cajon({ titulo, sub, onCerrar, children, ancho = 460, sinCabecera = false, capa = 0, etiqueta, oculto = false }: {
  titulo?: ReactNode;
  sub?: ReactNode;
  onCerrar: () => void;
  children: ReactNode;
  /** El ancho en la pantalla grande. */
  ancho?: number;
  /** Lo que se mete adentro ya trae su cabecera (la ficha del espacio). */
  sinCabecera?: boolean;
  /** Un cajón encima de otro (la ficha abierta desde Pendientes). */
  capa?: number;
  /** El nombre del cajón para un lector de pantalla. */
  etiqueta: string;
  /** Escondido sin cerrarse: lo que se abrió desde él (la guía de un
   *  planograma desde Pendientes) va solo, sin tres capas encima, y al
   *  cerrarlo el cajón vuelve como estaba (2026-11-22). */
  oculto?: boolean;
}) {
  useModalAbierto();
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // Sólo el de más arriba atiende el teclado (uno escondido no está en
      // la cuenta: no lleva `data-cajon`).
      const todos = document.querySelectorAll("[data-cajon]");
      if (todos[todos.length - 1] !== caja.current) return;
      if (e.key === "Escape") { cerrar.current(); return; }
      // El foco no se escapa a la pantalla de atrás (2026-11-22): Tab desde el
      // último vuelve al primero, y Mayús+Tab desde el primero, al último.
      if (e.key !== "Tab" || !caja.current) return;
      const enfocables = [...caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)]
        .filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (enfocables.length === 0) { e.preventDefault(); caja.current.focus(); return; }
      const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1];
      const activo = document.activeElement;
      const adentro = activo instanceof Node && caja.current.contains(activo);
      if (!adentro || (e.shiftKey && (activo === primero || activo === caja.current))) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primero).focus();
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  // El foco entra al cajón al abrirlo: con teclado se sigue desde ahí. Al
  // cerrarlo vuelve a lo que lo abrió, si sigue en la pantalla.
  useEffect(() => {
    const antes = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    caja.current?.focus();
    return () => { if (antes && antes.isConnected) antes.focus(); };
  }, []);
  return (
    <div className="cajon-fondo" data-capa-modal style={{ zIndex: 120 + capa * 2 }} onClick={onCerrar} hidden={oculto}>
      <div
        ref={caja}
        className="cajon"
        data-cajon={oculto ? undefined : ""}
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        tabIndex={-1}
        style={{ ["--cajon-ancho" as string]: `${ancho}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        {!sinCabecera && (
          <header className="cajon-cab">
            <div className="tit">
              <h2>{titulo}</h2>
              {sub && <p>{sub}</p>}
            </div>
            <button type="button" className="cajon-x" onClick={onCerrar} aria-label="Cerrar" title="Cerrar (Esc)">
              <X {...ICONO} />
            </button>
          </header>
        )}
        <div className="cajon-cuerpo">{children}</div>
      </div>
    </div>
  );
}
