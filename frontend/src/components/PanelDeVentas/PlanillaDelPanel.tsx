import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Upload } from "lucide-react";
import { confirmarLote, validarLote, type FilaRevisada, type Revision } from "../../api/bulkLeases";
import { describeError } from "../../api/client";
import { leerPlanilla, type FilaPlanilla } from "../../utils/planilla";
import { Def } from "./comunes";
import { fecha, pesos } from "./ventas";
import { avisoDeLaPlanilla, resumenDeLaRevision } from "./paginas";
import "./panel-de-ventas.css";
import "./paginas-del-panel.css";

/**
 * «Cargar contratos de una planilla» (etapa 5 D; MAPA §3.6, imprescindible
 * I-10): una página del Panel de ventas en dos pasos. Lee, revisa y guarda con
 * lo de siempre (`utils/planilla.ts`, `POST /leases/bulk/validar` y
 * `/confirmar`, lo mismo que el cajón de hoy): sólo cambia la forma.
 *
 * Guardar avisa por correo a cada proveedor y a quien monta: **no se deshace**
 * (decisión 1 del dueño; ronda 16, la tabla). Vuelve al panel con el aviso.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface DatosDeLaPlanilla {
  sede: string;
  acciones: {
    /** Vuelve al panel; con `aviso`, lo que se guardó. */
    volver: (aviso?: string) => void;
    /** Se guardaron contratos: se relee lo comercial. */
    guardado: (creados: FilaRevisada[]) => void;
  };
}

export default function PlanillaDelPanel({ datos }: { datos: DatosDeLaPlanilla }) {
  const { sede, acciones } = datos;
  const [paso, setPaso] = useState<1 | 2>(1);
  const [archivo, setArchivo] = useState("");
  const [filas, setFilas] = useState<FilaPlanilla[]>([]);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [encima, setEncima] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, [paso]);
  const volver = useCallback(() => { if (!ocupado) acciones.volver(); }, [acciones, ocupado]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".pv-velo")) volver(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [volver]);

  const tomar = async (f: File | null) => {
    if (!f || ocupado) return;
    setError(""); setOcupado(true);
    try {
      const leido = await leerPlanilla(f);
      if (leido.faltan.length) { setError(`Faltan columnas obligatorias: ${leido.faltan.join(", ")}.`); return; }
      if (!leido.filas.length) { setError("No encontré ninguna fila con datos debajo de los encabezados."); return; }
      const rev = await validarLote(sede, leido.filas);
      setArchivo(f.name); setFilas(leido.filas); setRevision(rev); setPaso(2);
    } catch (e) {
      setError(e instanceof Error && !("response" in e) ? e.message : describeError(e, "No se pudo leer la planilla."));
    } finally {
      setOcupado(false);
      if (input.current) input.current.value = "";
    }
  };
  const entran = useMemo(() => (revision ? revision.filas.filter((x) => x.estado !== "error") : []), [revision]);
  const guardar = async () => {
    if (!revision || !entran.length || ocupado) return;
    setOcupado(true); setError("");
    try {
      const porFila = new Map(filas.map((f) => [f.fila, f]));
      const lote = entran.map((r) => porFila.get(r.fila)).filter((x): x is FilaPlanilla => !!x);
      const res = await confirmarLote(sede, lote);
      const hechas = res.filas.filter((f) => f.estado !== "error");
      acciones.guardado(hechas);
      acciones.volver(avisoDeLaPlanilla(res.creados, res.avisos ?? null));
    } catch (e) {
      setError(describeError(e, "No se pudieron guardar los contratos."));
      setOcupado(false);
    }
  };

  return (
    <div className="pv pd" data-planilla-del-panel={paso}>
      <div className="pd-cab">
        <div>
          <button type="button" className="pv-enlace pd-volver" onClick={volver} data-volver-al-panel><ArrowLeft {...IC} /> Panel de ventas</button>
          <h1 tabIndex={-1} ref={titulo}>Cargar contratos de una planilla</h1>
          <p className="pd-sub">{sede}</p>
        </div>
      </div>
      <section className="pv-tarjeta" aria-label="La planilla">
        <div className="pv-tarjeta-cab">
          <ol className="pd-pasos" aria-label="Pasos">
            {paso === 1
              ? <><li aria-current="step"><i>1</i>Elegir la planilla</li><li><i>2</i>Revisar y guardar</li></>
              : <><li className="pd-hecho"><i><Check size={12} strokeWidth={2} aria-hidden /></i>Elegir la planilla</li><li aria-current="step"><i>2</i>Revisar y guardar</li></>}
          </ol>
        </div>
        <div className="pv-tarjeta-cuerpo pv-pila">
          {paso === 1 ? (
            <>
              <p className="pv-chico">Columnas: <b>Espacio</b>, Sede, <b>Proveedor</b>, Correo, Marca, <b>Valor al mes</b>, <b>Desde</b>, <b>Hasta</b> y Nota.{" "}
                <Def titulo="Formato de la planilla">Las fechas se leen día primero: 15/09/2026 es el 15 de septiembre. Es el mismo formato que «Exportar CSV»: lo que bajas, lo puedes volver a subir. Las partes y los porcentajes se venden en Vender, uno por uno.</Def></p>
              <div className={`pd-soltar${encima ? " encima" : ""}`} data-soltar-planilla
                onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)}
                onDrop={(e) => { e.preventDefault(); setEncima(false); void tomar(e.dataTransfer.files?.[0] ?? null); }}
                onClick={() => input.current?.click()}>
                <Upload size={20} strokeWidth={1.75} aria-hidden />
                <span>{ocupado ? "Leyendo…" : "Arrastra el archivo, Excel o CSV, o toca para elegirlo"}</span>
                <button type="button" className="pv-btn pv-btn-chico" disabled={ocupado} onClick={(e) => { e.stopPropagation(); input.current?.click(); }}>Elegir la planilla</button>
                <input ref={input} type="file" className="sr-only" tabIndex={-1} data-archivo-planilla
                  accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => void tomar(e.target.files?.[0] ?? null)} />
              </div>
            </>
          ) : revision && (
            <>
              <p className="pv-chico" data-resumen-planilla><b>{archivo}</b>: {resumenDeLaRevision(revision.filas)}</p>
              <div className="pv-tabla-env" tabIndex={0} role="region" aria-label="Filas de la planilla">
                <table className="pv-tabla pv-chico">
                  <caption className="sr-only">Filas de la planilla</caption>
                  <thead><tr><th scope="col">Espacio</th><th scope="col">Proveedor</th><th scope="col">Fechas</th><th scope="col" className="num">Al mes</th><th scope="col">Qué pasa</th></tr></thead>
                  <tbody>
                    {revision.filas.map((x) => (
                      <tr key={x.fila} data-fila-planilla={x.estado}>
                        <td className="pv-medio">{codigoDeLaFila(x, filas, sede)}</td>
                        <td>{x.proveedor ?? filas.find((f) => f.fila === x.fila)?.proveedor ?? "—"}</td>
                        <td>{x.desde ? fecha(x.desde) : "—"} – {x.hasta ? fecha(x.hasta) : "—"}</td>
                        <td className="num pv-num">{typeof x.valor_mes === "number" ? pesos(x.valor_mes) : "—"}</td>
                        <td>
                          <span className={`pd-punto ${x.estado === "ok" ? "ok" : x.estado === "aviso" ? "hueco" : "mal"}`}>{x.estado === "ok" ? "Lista" : x.estado === "aviso" ? "Con aviso" : "No entra"}</span>
                          {x.estado !== "ok" && x.mensajes.length > 0 && <div className="pv-rotulo pv-c2">{x.mensajes.join(" ")}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {error && <p className="pv-error" role="alert">{error}</p>}
        </div>
        <div className="pd-pie">
          {paso === 1 ? (
            <button type="button" className="pv-btn pv-btn-fantasma" onClick={volver}>Cancelar</button>
          ) : (
            <>
              <button type="button" className="pv-btn" disabled={ocupado} onClick={() => { setPaso(1); setRevision(null); setError(""); }}><ArrowLeft {...IC} /> Atrás</button>
              <span className="pv-empuja" />
              <button type="button" className="pv-btn pv-btn-pri" data-guardar-planilla disabled={ocupado || !entran.length}
                title={entran.length ? undefined : "Ninguna fila entra."} onClick={() => void guardar()}>
                {ocupado ? "Guardando…" : `Guardar ${entran.length} y avisar`}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** El espacio de la fila: lo que entendió el servidor, sin la sede; si no, lo que decía la planilla. */
function codigoDeLaFila(x: FilaRevisada, filas: FilaPlanilla[], sede: string): string {
  const c = (x.codigo ?? "").toUpperCase();
  const pre = `${(x.sede || sede).toUpperCase()}-`;
  if (c) return c.startsWith(pre) ? c.slice(pre.length) : c;
  const f = filas.find((y) => y.fila === x.fila) as (FilaPlanilla & { codigo?: string; espacio?: string }) | undefined;
  return (f?.codigo ?? f?.espacio ?? "—").toString();
}


