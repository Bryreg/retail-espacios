import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CircleCheck, Download, Search } from "lucide-react";
import { getHistorialDeLaSede, type ContratoCerrado } from "../../api/spaces";
import { bitacoraDe } from "../../api/fichaDelContrato";
import { bajarExcel, filasDelExcel } from "../Indicadores/Historial";
import { CHIPS_DEL_HISTORIAL, comoTermino, cuentasDelHistorial, filtrarElHistorial, motivosDeLaBitacora, type FiltroDelHistorial } from "./paginas";
import { fecha, pesos, plural } from "./ventas";
import "./panel-de-ventas.css";
import "./paginas-del-panel.css";

/**
 * Historial de contratos (etapa 5 D; MAPA §3.8, ronda 12): «Terminados y
 * cancelados» de la tabla del Panel de ventas abre esta página. Lo de la sede
 * que ya no está vivo —lo que terminó, lo cancelado y lo reemplazado al
 * editarlo—, sin límite de fecha (`GET /spaces/historial`, el de Indicadores ›
 * Historial). El espacio abre su ficha (§2.5). «← Panel de ventas» o Esc
 * vuelven al panel.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface DatosDelHistorial {
  sede: string;
  /** El código como se lee y el tipo de un espacio (código completo). */
  nombreDe: (espacio: string) => { codigo: string; tipo: string };
  /** ¿Está en el plano? Si no, su código no abre nada. */
  puedeAbrir: (espacio: string) => boolean;
  acciones: { volver: () => void; abrirEspacio: (espacio: string) => void };
}

export default function HistorialDeContratos({ datos }: { datos: DatosDelHistorial }) {
  const { sede, nombreDe, acciones } = datos;
  const [filas, setFilas] = useState<ContratoCerrado[] | null>(null);
  const [motivos, setMotivos] = useState<Map<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroDelHistorial>("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    let vivo = true;
    getHistorialDeLaSede(sede, {}).then(async (r) => {
      const b = await bitacoraDe("contrato", r.filas.filter((f) => f.estado === "cancelado").map((f) => f.lease_id)).catch(() => []);
      if (vivo) { setFilas(r.filas); setMotivos(motivosDeLaBitacora(b)); }
    }).catch(() => { if (vivo) setError("No se pudo leer el historial. Prueba de nuevo en un momento."); });
    return () => { vivo = false; };
  }, [sede]);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".pv-velo")) acciones.volver(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [acciones]);

  const vistas = useMemo(() => (filas ? filtrarElHistorial(filas, filtro, busca, nombreDe) : []), [filas, filtro, busca, nombreDe]);
  const cuentas = useMemo(() => cuentasDelHistorial(filas ?? []), [filas]);
  const [avisos, setAvisos] = useState<{ id: number; texto: string }[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 8_000);
  }, []);
  const bajar = async () => {
    if (!vistas.length) return;
    const nombre = `historial-${sede.toLowerCase()}.xlsx`;
    try { await bajarExcel(nombre, filasDelExcel(vistas, true, sede)); avisar(`Se descargó ${nombre} con ${plural(vistas.length, "contrato", "contratos")}.`); }
    catch { avisar("No se pudo armar el Excel. Prueba de nuevo."); }
  };
  const quitar = () => { setFiltro(""); setBusca(""); };

  return (
    <div className="pv pd" data-historial-de-contratos>
      <div className="pd-cab">
        <div>
          <button type="button" className="pv-enlace pd-volver" onClick={acciones.volver} data-volver-al-panel><ArrowLeft {...IC} /> Panel de ventas</button>
          <h1 tabIndex={-1} ref={titulo}>Historial de contratos</h1>
          <p className="pd-sub">Terminados, cancelados y reemplazados en {sede}, sin límite de fecha.</p>
        </div>
        <button type="button" className="pv-btn" onClick={() => void bajar()} disabled={!vistas.length} data-bajar-excel><Download {...IC} /> Bajar en Excel</button>
      </div>

      <section className="pv-tarjeta" aria-labelledby="pd-hi-tit">
        <div className="pv-tarjeta-cab"><h2 id="pd-hi-tit" aria-live="polite">{filas ? plural(vistas.length, "contrato", "contratos") : "Cargando contratos…"}</h2></div>
        <div className="pv-tabla-herr">
          <label className="pv-buscar"><Search {...IC} /><span className="sr-only">Buscar espacio, proveedor o código</span>
            <input type="search" placeholder="Buscar espacio, proveedor o código…" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" />
          </label>
          <div className="pv-chips" role="group" aria-label="Cómo terminó">
            {CHIPS_DEL_HISTORIAL.map(([v, t]) => (
              <button key={t} type="button" className="pv-chip" aria-pressed={filtro === v} onClick={() => setFiltro(v)} data-chip={v || "todos"}>
                {t} <span className="n">{cuentas[v]}</span>
              </button>
            ))}
          </div>
        </div>
        {error ? <p className="pv-vacio" role="alert">{error}</p> : !filas ? <p className="pv-vacio" role="status">Cargando contratos…</p> : vistas.length ? (
          <div className="pv-tabla-env">
            <table className="pv-tabla">
              <caption className="sr-only">Historial de contratos de {sede}</caption>
              <thead><tr><th scope="col">Espacio</th><th scope="col">Proveedor</th><th scope="col">Fechas</th><th scope="col" className="num">Al mes</th><th scope="col">Cómo terminó</th></tr></thead>
              <tbody>
                {vistas.map((f) => {
                  const nm = nombreDe(f.espacio);
                  const motivo = f.estado === "cancelado" ? motivos.get(f.lease_id) : f.estado === "reemplazado" ? "Se editó y lo reemplazó otro contrato" : null;
                  return (
                    <tr key={f.lease_id} data-historial-fila={f.lease_id}>
                      <td>{datos.puedeAbrir(f.espacio)
                        ? <button type="button" className="pv-nombre" onClick={() => acciones.abrirEspacio(f.espacio)}>{nm.codigo}</button>
                        : <span className="pv-medio" title="Ese espacio ya no está en el plano">{nm.codigo}</span>}
                        {nm.tipo && <div className="pv-cod">{nm.tipo}</div>}</td>
                      <td>{f.proveedor ?? "Sin proveedor"}</td>
                      <td className="pv-chico">{fecha(f.desde)} – {fecha(f.hasta)}</td>
                      <td className="num pv-num">{typeof f.valor_al_mes === "number" ? pesos(f.valor_al_mes) : "—"}</td>
                      <td><span className={`pd-punto ${f.estado === "terminado" ? "hueco" : f.estado === "cancelado" ? "mal" : "tinta"} pv-chico`}>{comoTermino(f)}</span>
                        {motivo && <div className="pv-rotulo pv-c2">{motivo}</div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="pv-vacio" data-ninguno-coincide>
            <b>Ningún contrato coincide</b><span>Prueba con otro nombre o quita el filtro.</span>
            <button type="button" className="pv-btn pv-btn-chico" onClick={quitar}>Quitar los filtros</button>
          </div>
        )}
      </section>

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => <div key={a.id} className="pv-aviso" role="status"><CircleCheck {...IC} /><span className="crece">{a.texto}</span></div>)}
      </div>
    </div>
  );
}
