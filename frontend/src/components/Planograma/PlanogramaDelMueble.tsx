import { useEffect, useState } from "react";
import { LayoutGrid, Send, Shapes } from "lucide-react";
import { describeError } from "../../api/client";
import { leerCaras, type CaraDeLaSede } from "../../api/planogramas";
import type { CaraDelMontaje } from "../../api/supervision";
import { usePlanograma } from "../../store/planogramaStore";
import { botonDeLaCara, comoEstaLaCara, TEXTO_DEL_MONTAJE_DE_LA_CARA } from "../../utils/planograma";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** El rótulo chico de la ficha («Observación», «Periodo»). */
const ROTULO: React.CSSProperties = {
  fontSize: "var(--t-3xs)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)",
};

/**
 * El planograma de un mueble que no se vende, en su ficha (organización por
 * rol, 2026-11-24; pedido del dueño: «poder abrir los muebles que no se
 * negocian y revisar si el mueble tiene planometría y si está acorde»).
 *
 * Por cara, lo mismo que dice su fila en Plano › Caras —de la misma lectura
 * (`GET /planogramas/caras`) y con las mismas funciones (`comoEstaLaCara`,
 * `botonDeLaCara`, `TEXTO_DEL_MONTAJE_DE_LA_CARA`)—: si tiene un planograma
 * publicado (su versión y desde cuándo rige), si la guía salió, cómo va el
 * montaje, y el botón de esa fila, que abre la cara igual que en Caras.
 *
 * «La guía salió» se lee como la lee Pendientes: un planograma que rige, sin
 * montar y sin aviso de quien monta es «Guía de montaje sin enviar» (el envío
 * en sí queda en la bitácora, no en una columna). Su botón «Enviar guía» abre
 * la misma ventana de Pendientes (`onMandarGuia`).
 */
export default function PlanogramaDelMueble({ fixtureId, sede, montajes, onMandarGuia }: {
  fixtureId: string;
  sede: string;
  /** Los montajes de planogramas de la sede (`/planogramas/supervision`,
   *  `todas`), que la pantalla ya bajó. */
  montajes: readonly CaraDelMontaje[];
  /** «Enviar guía»: la ventana de la guía para mandarla. */
  onMandarGuia?: (versionId: number) => void;
}) {
  const abierta = usePlanograma((s) => s.abierta);
  const [caras, setCaras] = useState<CaraDeLaSede[] | null>(null);
  const [puede, setPuede] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Al abrir la ficha y al salir de la cara (como Caras): el estado al día.
  useEffect(() => {
    if (abierta !== null || !sede) return;
    let vivo = true;
    setError(null);
    leerCaras(sede)
      .then((r) => { if (vivo) { setCaras(r.caras.filter((c) => c.fixture_id === fixtureId).sort((a, b) => a.cara.localeCompare(b.cara))); setPuede(r.puede_planificar); } })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer el planograma de este mueble.")); });
    return () => { vivo = false; };
  }, [sede, fixtureId, abierta]);

  if (error) return <p role="alert" style={{ margin: 0, fontSize: "var(--t-xs)", color: "var(--ocupado-txt)" }}>{error}</p>;
  if (caras === null) return <p style={{ margin: 0, fontSize: "var(--t-xs)", color: "var(--ink-3)" }}>Leyendo el planograma…</p>;
  if (caras.length === 0) return null;

  return (
    <div data-planograma-de-la-ficha style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={ROTULO}>Planograma</div>
      {caras.map((c) => {
        const como = comoEstaLaCara(c);
        const boton = botonDeLaCara(c, como, puede);
        const v = c.vigente;
        const fila = v ? montajes.find((m) => m.version_id === v.id) : undefined;
        const sinEnviar = !!fila && fila.estado === "sin_montar" && !fila.aviso;
        return (
          <div key={c.cara} data-planograma-cara={c.codigo} data-estado={como.estado}
            style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", borderRadius: "var(--r-lg)", border: "1px solid var(--line)" }}>
            {c.caras === 2 && <b className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--ink-1)" }}>Cara {c.cara}</b>}
            <div className="fila-dist">
              <span className="rotulo">Planograma</span>
              <span style={{ fontSize: "var(--t-xs)", color: "var(--ink-1)", fontWeight: 600 }}>{como.titulo}</span>
            </div>
            {v && (
              <div className="fila-dist" data-guia={sinEnviar ? "sin_enviar" : "enviada"}>
                <span className="rotulo">Guía</span>
                <span style={{ fontSize: "var(--t-xs)", color: "var(--ink-2)" }}>
                  {sinEnviar ? "Sin enviar: quien monta no tiene la guía" : "Enviada"}
                </span>
                {sinEnviar && puede && onMandarGuia && (
                  <button type="button" className="btn-s" style={{ marginLeft: "auto" }} onClick={() => onMandarGuia(v.id)}>
                    <Send {...ICONO} /> Enviar guía
                  </button>
                )}
              </div>
            )}
            <div className="fila-dist">
              <span className="rotulo">Montaje</span>
              <span style={{ fontSize: "var(--t-xs)", color: "var(--ink-2)" }}>
                {c.montaje ? TEXTO_DEL_MONTAJE_DE_LA_CARA[c.montaje] : "—"}
              </span>
            </div>
            {/* «el equipo tiene su guía» no se dice si la guía no salió. */}
            {!(como.estado === "lista" && sinEnviar) && (
              <p style={{ margin: 0, fontSize: "var(--t-xs)", color: "var(--ink-3)", lineHeight: 1.45 }}>{como.texto}</p>
            )}
            {boton && (
              <button type="button" className="btn-s" style={{ alignSelf: "flex-start" }} data-abrir-cara={c.codigo}
                onClick={() => void usePlanograma.getState().abrir({ sede, fixtureId: c.fixture_id, cara: c.cara })}>
                {como.tono === "falta" ? <Shapes {...ICONO} /> : <LayoutGrid {...ICONO} />}
                {boton}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
