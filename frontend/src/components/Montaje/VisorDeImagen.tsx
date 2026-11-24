import { useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";

/**
 * «Tocá para verla en grande» (2026-11-22): la planometría en un visor DENTRO
 * de la página, con acercar y alejar y un «Cerrar» grande. Antes abría la
 * imagen pelada en otra pestaña: en el celular no había cómo volver más que
 * con las pestañas del navegador, y el enlace del correo quedaba atrás.
 *
 * Acercar agranda la imagen dentro de un recuadro con su propio desplazamiento
 * (se arrastra con el dedo); tocar dos veces la imagen alterna entre entera y
 * acercada. Escape, «Cerrar» o un toque afuera de la imagen vuelven al
 * formulario donde estaba.
 */
const PASOS = [1, 1.75, 2.5, 4] as const;

export default function VisorDeImagen({ url, titulo, onCerrar }: { url: string; titulo: string; onCerrar: () => void }) {
  const [paso, setPaso] = useState(0);
  const cerrar = useRef<HTMLButtonElement>(null);
  const marco = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", tecla);
    // Sin el desplazamiento de la página de atrás mientras está abierto.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = overflow;
      antes?.focus?.();
    };
  }, [onCerrar]);

  const zoom = PASOS[paso];
  /** Acercar o alejar manteniendo el centro de lo que se mira. */
  const ir = (nuevo: number) => {
    const m = marco.current;
    const n = Math.max(0, Math.min(PASOS.length - 1, nuevo));
    if (!m || n === paso) { setPaso(n); return; }
    const f = PASOS[n] / PASOS[paso];
    const cx = m.scrollLeft + m.clientWidth / 2, cy = m.scrollTop + m.clientHeight / 2;
    setPaso(n);
    requestAnimationFrame(() => {
      m.scrollLeft = cx * f - m.clientWidth / 2;
      m.scrollTop = cy * f - m.clientHeight / 2;
    });
  };

  const boton: React.CSSProperties = {
    minWidth: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
    padding: "0 12px", borderRadius: 12, border: "1px solid rgba(255,255,255,.28)", background: "rgba(255,255,255,.1)",
    color: "#fff", font: "inherit", fontSize: 14.5, fontWeight: 600, cursor: "pointer",
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} data-visor-de-imagen
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(8,10,12,.94)", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", paddingTop: "max(10px, env(safe-area-inset-top))" }}>
        <b style={{ color: "#fff", fontSize: 15, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{titulo}</b>
        <button type="button" style={boton} onClick={() => ir(paso - 1)} disabled={paso === 0} aria-label="Alejar"><ZoomOut size={18} aria-hidden /></button>
        <button type="button" style={boton} onClick={() => ir(paso + 1)} disabled={paso === PASOS.length - 1} aria-label="Acercar"><ZoomIn size={18} aria-hidden /></button>
        <button ref={cerrar} type="button" style={boton} onClick={onCerrar}><X size={18} aria-hidden /> Cerrar</button>
      </div>
      {/* Un toque en lo oscuro, afuera de la imagen, la cierra (2026-11-24):
          en el celular es lo primero que se intenta. Sobre la imagen no: ahí
          se toca para acercar y se arrastra. */}
      <div ref={marco} data-visor-fondo onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
        style={{ flex: 1, minHeight: 0, overflow: "auto", touchAction: "pan-x pan-y pinch-zoom", display: "grid", placeItems: zoom === 1 ? "center" : "start" }}>
        <img src={url} alt={titulo} draggable={false} onDoubleClick={() => ir(paso === 0 ? 2 : 0)}
          style={zoom === 1
            ? { maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }
            : { width: `${zoom * 100}%`, maxWidth: "none", height: "auto", display: "block" }} />
      </div>
      <p style={{ margin: 0, padding: "8px 12px calc(10px + env(safe-area-inset-bottom))", color: "rgba(255,255,255,.75)", fontSize: 12.5, textAlign: "center" }}>
        Toca dos veces para acercar · arrastra para moverte · toca afuera o «Cerrar» para volver
      </p>
    </div>
  );
}
