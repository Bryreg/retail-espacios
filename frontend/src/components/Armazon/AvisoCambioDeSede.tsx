import { useId } from "react";
import { useModalAbierto } from "../../tema";

/** «¿Cambiar de sede?» con un contrato a medio cargar (2026-10-28). Seguir
 *  en la sede es lo que se hace por defecto (Enter, Esc). */
export default function AvisoCambioDeSede({ actual, nueva, borrador, onSeguir, onCambiar }: {
  actual: string; nueva: string; borrador: string; onSeguir: () => void; onCambiar: () => void;
}) {
  useModalAbierto();
  const titulo = useId();
  return (
    <div className="aviso-sede-capa" data-capa-modal onMouseDown={onSeguir}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onSeguir(); } }}>
      <div className="aviso-sede" role="dialog" aria-modal="true" aria-labelledby={titulo} onMouseDown={(e) => e.stopPropagation()} data-aviso-sede>
        <h2 id={titulo}>¿Cambiar a {nueva}?</h2>
        <p>Tienes un contrato sin guardar en <b>{actual}</b> ({borrador}). Si cambias de sede, se pierde.</p>
        <div className="botones">
          <button type="button" className="sec" onClick={onCambiar}>Cambiar y descartarlo</button>
          <button type="button" className="btn-principal" onClick={onSeguir} autoFocus>Seguir en {actual}</button>
        </div>
      </div>
    </div>
  );
}
