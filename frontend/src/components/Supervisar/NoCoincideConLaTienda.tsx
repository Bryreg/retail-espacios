import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { BOTON, Dialogo } from "../Distribucion/LeyendaDeParticipaciones";
import { TEXTO_NO_COINCIDE, type OpcionNoCoincide } from "../../utils/noCoincide";

/**
 * La ventana de «No coincide con la tienda» de la ficha (2026-11-24): lo que
 * se puede ver en la tienda, según el estado del espacio, y el botón del
 * camino que ya existe para cada cosa (`utils/noCoincide.ts`). La ventana y
 * los botones son los de los diálogos de siempre (`Dialogo`, `BOTON`).
 *
 * `onElegir` hace lo suyo: si abre otra ventana (Contratos, el montaje) la
 * pantalla cierra ésta; si lo hace acá mismo (sacar de venta) devuelve lo que
 * pasó y la ventana lo dice.
 */
export default function NoCoincideConLaTienda({ codigo, opciones, onElegir, onCerrar }: {
  /** «PUN-03 · cara A», como lo dice la ficha. */
  codigo: string;
  opciones: OpcionNoCoincide[];
  onElegir: (o: OpcionNoCoincide) => Promise<string | void> | void;
  onCerrar: () => void;
}) {
  const [haciendo, setHaciendo] = useState<OpcionNoCoincide | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function elegir(o: OpcionNoCoincide) {
    if (haciendo) return;
    setError(null);
    setHaciendo(o);
    try {
      const r = await onElegir(o);
      if (typeof r === "string") setHecho(r);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo hacer. Prueba de nuevo.");
    } finally {
      setHaciendo(null);
    }
  }

  return (
    <Dialogo titulo={`No coincide con la tienda · ${codigo}`} onCerrar={onCerrar} ancho="max-w-md">
      <div className="flex flex-col gap-3 text-sm" data-no-coincide>
        {hecho ? (
          <>
            <p role="status" className="flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs"
              style={{ background: "rgb(var(--libre-suave-rgb))", borderColor: "rgb(var(--libre-borde-rgb))" }}>
              <CircleCheck size={16} strokeWidth={1.75} aria-hidden style={{ color: "rgb(var(--libre-txt-rgb))", flex: "none" }} />{hecho}
            </p>
            <div data-pie-del-dialogo className="flex justify-end">
              <button type="button" className={BOTON} onClick={onCerrar}>Cerrar</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-ink-2">¿Qué ves en la tienda?</p>
            <ul className="flex flex-col gap-2">
              {opciones.map((o) => {
                const t = TEXTO_NO_COINCIDE[o];
                return (
                  <li key={o} className="flex flex-col gap-2 rounded-xl border border-line px-3 py-2.5" data-opcion-no-coincide={o}>
                    <div>
                      <p className="text-sm font-semibold">{t.pregunta}</p>
                      <p className="mt-0.5 text-xs text-ink-2">{t.que}</p>
                    </div>
                    <button type="button" className={`${BOTON} self-start`} disabled={!!haciendo} onClick={() => void elegir(o)}>
                      {haciendo === o ? "Un momento…" : t.boton}
                    </button>
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="text-xs" style={{ color: "rgb(var(--ocupado-txt-rgb))" }}>{error}</p>}
            <div data-pie-del-dialogo className="flex justify-end">
              <button type="button" className={BOTON} onClick={onCerrar}>Volver</button>
            </div>
          </>
        )}
      </div>
    </Dialogo>
  );
}
