/**
 * Una fecha en español, «29 dic 2026», y no en el formato del navegador
 * (`<input type="date">` la escribe como diga el sistema: «12/29/2026»).
 *
 * Es un campo de texto: se escribe («29 dic 2026», «29/12/2026» o
 * «2026-12-29»), las flechas arriba y abajo suben o bajan un día, y el botón
 * del calendario abre el selector del navegador. Lo que sale es siempre ISO
 * («2026-12-29»): no cambia lo que se guarda.
 */
import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";

import { fechaDeTexto, fechaEnTexto, masDias } from "./fechas";

export function CampoFecha({
  valor, onCambio, etiqueta, min, max, disabled, describedBy, chica,
}: {
  valor: string;
  onCambio: (iso: string) => void;
  /** El nombre del campo para el lector de pantalla (y para las pruebas). */
  etiqueta: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  describedBy?: string;
  /** En una línea de texto (el apartado de «Qué pasa al cerrar»). */
  chica?: boolean;
}) {
  const [texto, setTexto] = useState(fechaEnTexto(valor));
  const [mal, setMal] = useState<string | null>(null);
  const escribiendo = useRef(false);
  const nativo = useRef<HTMLInputElement>(null);
  const idError = useId();
  useEffect(() => { if (!escribiendo.current) { setTexto(fechaEnTexto(valor)); setMal(null); } }, [valor]);

  const fuera = (iso: string) => (min && iso < min ? `No puede ser antes del ${fechaEnTexto(min)}.`
    : max && iso > max ? `No puede ser después del ${fechaEnTexto(max)}.` : null);
  const aceptar = (iso: string) => {
    const f = fuera(iso);
    setMal(f);
    if (!f) onCambio(iso);
  };
  const descr = [describedBy, mal ? idError : null].filter(Boolean).join(" ") || undefined;

  return (
    <span className={`vn-fecha${chica ? " chica" : ""}`}>
      <input
        className="vn-entrada"
        type="text"
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        aria-label={etiqueta}
        aria-describedby={descr}
        aria-invalid={mal ? true : undefined}
        placeholder="29 dic 2026"
        value={texto}
        disabled={disabled}
        onFocus={() => { escribiendo.current = true; }}
        onChange={(e) => {
          setTexto(e.target.value);
          const iso = fechaDeTexto(e.target.value);
          if (iso) aceptar(iso); else setMal(e.target.value.trim() ? "Escribe la fecha así: 29 dic 2026." : null);
        }}
        onBlur={() => {
          escribiendo.current = false;
          const iso = fechaDeTexto(texto);
          // Lo que no se entendió vuelve a la fecha que vale.
          if (!iso || fuera(iso)) { setTexto(fechaEnTexto(valor)); setMal(null); } else setTexto(fechaEnTexto(iso));
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          const base = fechaDeTexto(texto) ?? valor;
          if (!base) return;
          e.preventDefault();
          const iso = masDias(base, e.key === "ArrowUp" ? 1 : -1);
          if (fuera(iso)) return;
          setTexto(fechaEnTexto(iso));
          aceptar(iso);
        }}
      />
      <button type="button" className="vn-fecha-cal" aria-label={`${etiqueta}: elegir en el calendario`} disabled={disabled}
        onClick={() => {
          const n = nativo.current;
          if (!n) return;
          try { n.showPicker(); } catch { n.focus(); }
        }}>
        <CalendarDays size={16} strokeWidth={1.75} aria-hidden />
      </button>
      {/* El selector del navegador, sin texto a la vista: sólo da la fecha. */}
      <input ref={nativo} className="vn-fecha-nativo" type="date" tabIndex={-1} aria-hidden="true" value={valor} min={min} max={max}
        onChange={(e) => { if (e.target.value) { setTexto(fechaEnTexto(e.target.value)); aceptar(e.target.value); } }} />
      {mal && <span className="vn-fecha-error" id={idError} role="alert">{mal}</span>}
    </span>
  );
}
