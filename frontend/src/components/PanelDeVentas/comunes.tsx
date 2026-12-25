import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Info, X } from "lucide-react";
import "./panel-de-ventas.css";
import "./ficha-del-contrato.css";

/**
 * Lo que comparten la ficha del contrato (5 B) y las acciones de las tarjetas
 * del Panel de ventas (5 C): la «i», el menú de botón y el diálogo centrado.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export function Def({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <span className="pv-def">
      <button type="button" aria-label={`Qué es «${titulo}»`}><Info {...IC} /></button>
      <span className="pv-globo" role="tooltip">{children}</span>
    </span>
  );
}

/** Un menú de botón («Editar ⌄», «Terminar contrato ⌄», «⋯»). Esc lo cierra. */
export function Menu({ texto, icono, items, etiqueta, soloIcono, dataMenu }: {
  texto: string; icono: ReactNode; etiqueta?: string; soloIcono?: boolean; dataMenu?: string;
  items: { texto: string; onClick?: () => void; deshabilitado?: string; peligro?: boolean; data?: string }[];
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    // La lista entera a la vista (en el celular, el «⋯» de una tarjeta queda abajo).
    ref.current?.querySelector(".fc-menu-lista")?.scrollIntoView({ block: "nearest" });
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setAbierto(false); ref.current?.querySelector<HTMLButtonElement>("button")?.focus(); } };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("mousedown", fuera); window.removeEventListener("keydown", esc, true); };
  }, [abierto]);
  return (
    <div className="fc-menu" ref={ref} data-menu={dataMenu}>
      <button type="button" className={`pv-btn pv-btn-chico${soloIcono ? " pv-btn-fantasma fc-solo-icono" : ""}`} aria-haspopup="menu" aria-expanded={abierto}
        aria-label={etiqueta} onClick={() => setAbierto((x) => !x)}>
        {icono}{!soloIcono && <>{texto}<ChevronDown {...IC} /></>}
      </button>
      {abierto && (
        <ul className="fc-menu-lista" role="menu">
          {items.map((it) => (
            <li key={it.texto} role="none">
              <button type="button" role="menuitem" className={`fc-menu-op${it.peligro ? " fc-peligro" : ""}`} data-op={it.data}
                aria-disabled={it.deshabilitado ? true : undefined} title={it.deshabilitado}
                onClick={() => {
                  if (it.deshabilitado) return;
                  setAbierto(false);
                  // El foco vuelve al botón del menú: el diálogo que se abra lo devuelve ahí al cerrarse.
                  ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
                  it.onClick?.();
                }}>
                {it.texto}
                {it.deshabilitado && <span className="pv-rotulo pv-c2 fc-por-que">{it.deshabilitado}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Un diálogo centrado, con Esc y el foco adentro. */
export function Dialogo({ titulo, onCerrar, pie, children, data }: { titulo: string; onCerrar: () => void; pie: ReactNode; children: ReactNode; data?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, select, button:not([aria-label='Cerrar'])")?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCerrar(); } };
    window.addEventListener("keydown", k, true);
    return () => { window.removeEventListener("keydown", k, true); antes?.focus?.(); };
  }, [onCerrar]);
  return (
    <div className="pv-velo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="pv-dialogo fc-dialogo" role="dialog" aria-modal="true" aria-labelledby="fc-dlg-tit" ref={ref} data-dialogo={data}>
        <div className="pv-dialogo-cab">
          <h2 id="fc-dlg-tit" className="crece">{titulo}</h2>
          <button type="button" className="pv-btn pv-btn-chico pv-btn-fantasma" aria-label="Cerrar" onClick={onCerrar}><X {...IC} /></button>
        </div>
        <div className="pv-dialogo-cuerpo">{children}</div>
        <div className="pv-dialogo-pie">{pie}</div>
      </div>
    </div>
  );
}

