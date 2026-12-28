import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, CircleCheck, RotateCcw } from "lucide-react";
import { Def } from "./comunes";
import { subtituloDeCorregir, type BotonDelCaso, type CasoPorCorregir } from "./corregir";
import "./panel-de-ventas.css";
import "./paginas-del-panel.css";

/**
 * «Datos por corregir» (etapa 5 D; MAPA §3.7 y §5.2, ronda 16, dibujos 01 a
 * 06): una página dentro de un panel con un caso por fila —qué pasa y los
 * botones que lo resuelven—. **Genérica**: sólo dibuja. Qué casos hay y qué
 * hace cada botón lo dice quien la usa (`CorregirVentas.tsx` en el Panel de
 * ventas; el Panel de planogramas, en la 5E, con los suyos).
 *
 * «← Panel de …» o Esc vuelven al panel (si no hay un diálogo abierto encima).
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface AvisoDeLaPagina { id: number; texto: string; deshacer?: () => Promise<void> }

export default function DatosPorCorregir({
  sede, panel, casos, cargando, ocupado, onBoton, onVolver, avisos, onDeshacer, children,
}: {
  sede: string;
  /** «Panel de ventas» o «Panel de planogramas»: a dónde vuelve. */
  panel: string;
  casos: CasoPorCorregir[];
  /** Todavía no llegó todo lo que decide los casos: no se dibuja la lista (nada salta). */
  cargando: boolean;
  /** La acción que corre ahora (`clave|accion`): su botón espera. */
  ocupado: string | null;
  onBoton: (caso: CasoPorCorregir, boton: BotonDelCaso) => void;
  onVolver: () => void;
  avisos: AvisoDeLaPagina[];
  onDeshacer: (a: AvisoDeLaPagina) => void;
  /** Los diálogos de quien la usa. */
  children?: ReactNode;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(".pv-velo")) return;
      onVolver();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onVolver]);

  return (
    <div className="pv pd" data-datos-por-corregir>
      <div className="pd-cab">
        <div>
          <button type="button" className="pv-enlace pd-volver" onClick={onVolver} data-volver-al-panel><ArrowLeft {...IC} /> {panel}</button>
          <h1 tabIndex={-1} ref={titulo}>Datos por corregir</h1>
          <p className="pd-sub" data-sub-corregir aria-busy={cargando || undefined}>
            {cargando ? "Buscando lo que no cuadra…" : subtituloDeCorregir(casos.length, sede)}
            <Def titulo="Datos por corregir">Son datos que no cuadran entre la base, el plano y lo cargado antes. No son un mueble vendido: no cuentan en las columnas del panel.</Def>
          </p>
        </div>
      </div>

      <section className="pv-tarjeta" aria-label="Casos">
        {cargando ? (
          <p className="pv-vacio" role="status">Buscando lo que no cuadra…</p>
        ) : casos.length ? (
          <ul className="pd-casos">
            {casos.map((c) => (
              <li key={c.clave} data-caso={c.clave} data-tipo={c.tipo}>
                <div className="crece">
                  <h2>{c.tipo}</h2>
                  <p className="pv-chico pv-c2">{c.linea}</p>
                </div>
                <div className="pd-botones">
                  {c.botones.map((b) => {
                    const espera = ocupado === `${c.clave}|${b.accion}`;
                    return (
                      <button key={b.accion + b.texto} type="button" data-accion={b.accion}
                        className={`pv-btn pv-btn-chico${b.pri ? " pv-btn-pri" : ""}`}
                        aria-disabled={b.deshabilitado || ocupado ? true : undefined} title={b.deshabilitado}
                        aria-haspopup={b.dialogo ? "dialog" : undefined} aria-busy={espera || undefined}
                        onClick={() => { if (!b.deshabilitado && !ocupado) onBoton(c, b); }}>
                        {b.texto}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="pv-vacio" data-nada-por-corregir>
            <CircleCheck size={24} strokeWidth={1.75} aria-hidden />
            <b>Nada por corregir</b>
            <span>Lo que resolviste queda en «Hecho hoy» del panel, con «Deshacer».</span>
            <button type="button" className="pv-btn pv-btn-pri" onClick={onVolver}>Volver al {panel}</button>
          </div>
        )}
      </section>

      {children}

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className="pv-aviso" role="status">
            <CircleCheck {...IC} /><span className="crece">{a.texto}</span>
            {a.deshacer && <button type="button" className="pv-btn" onClick={() => onDeshacer(a)}><RotateCcw {...IC} /> Deshacer</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
