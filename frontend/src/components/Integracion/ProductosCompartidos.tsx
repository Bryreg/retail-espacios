import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check } from "lucide-react";
import { describeError } from "../../api/client";
import { decidirCompartido, leerCompartidos, type Compartido, type Compartidos } from "../../api/siesa";
import { money } from "../Contrato/Contrato";
import { esFallaDeLectura } from "../../utils/sinLeer";
import { AvisoSinLeer } from "../AvisoSinLeer";
import { useSiesa } from "../../store/siesaStore";
import "./integracion.css";
import "./siesa.css";

const DE_A = 25;

/**
 * Ajustes › Comercial › «Productos compartidos» (conector Siesa, 2026-11-30,
 * dibujo 5). Los productos que se le compraron a más de un proveedor en los
 * últimos 12 meses quedan FUERA de todo contrato por % hasta que el dueño o el
 * administrador decida, producto por producto, «Cuenta para <proveedor>» o «No
 * cuenta» (queda en la bitácora). Sólo con Siesa conectado.
 */
export default function ProductosCompartidos({ titulo }: { titulo: React.CSSProperties }) {
  const [datos, setDatos] = useState<Compartidos | null>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [pestana, setPestana] = useState<"por_revisar" | "decididos">("por_revisar");
  const [cuantos, setCuantos] = useState(DE_A);
  const [aviso, setAviso] = useState<string | null>(null);
  const recargarEstado = useSiesa((s) => s.cargar);
  const estado = useSiesa((s) => s.estado);
  const leer = useCallback(() => {
    leerCompartidos()
      .then((d) => { setDatos(d); setSinLeer(false); })
      .catch((e) => { setDatos({ mes: "", por_revisar: [], decididos: [] }); setSinLeer(esFallaDeLectura(e)); });
  }, []);
  useEffect(() => { leer(); }, [leer]);
  if (!datos) return null;

  async function decidir(p: Compartido, decision: "cuenta" | "no_cuenta", nit?: string) {
    setAviso(null);
    try {
      await decidirCompartido(p.id, decision, nit);
      const quien = p.opciones.find((o) => o.nit === nit)?.nombre;
      setAviso(decision === "cuenta" ? `«${p.nombre}» cuenta para ${quien}.` : `«${p.nombre}» no cuenta para ningún contrato por %.`);
      leer();
      void recargarEstado();
    } catch (e) {
      setAviso(describeError(e, "No se pudo guardar la decisión."));
    }
  }

  const lista = pestana === "por_revisar" ? datos.por_revisar : datos.decididos;
  const comprasMal = estado && estado.lectura && !estado.lectura.compras_ok;
  return (
    <div className="aj-bloque" data-bloque-ajustes="compartidos">
      <div style={titulo}>Productos compartidos · {datos.por_revisar.length} por revisar</div>
      <p className="aj-nota" style={{ maxWidth: 900 }}>Estos productos se le compraron a más de un proveedor en los últimos 12 meses: RECABRA no sabe de cuál es cada venta,
        así que quedan <b>fuera de todo contrato por % de las ventas</b> hasta que decidas de quién son. Así nunca se le cobra a un proveedor lo que vendió otro.</p>
      {comprasMal && (
        <p className="aj-nota" style={{ color: "var(--ocupado-txt)" }} role="alert" data-sz-compras-mal>
          <AlertCircle size={13} aria-hidden style={{ verticalAlign: -2 }} />{" "}
          {estado.lectura?.compras_error?.titulo ?? "La consulta de compras todavía no se leyó completa."} Sin ella RECABRA no
          sabe qué productos son de un solo proveedor: mientras tanto no propone cortes.
        </p>
      )}
      {sinLeer && <AvisoSinLeer que={["los productos compartidos"]} onReintentar={leer} />}
      <div className="sz-tabs">
        <button type="button" className="int-chip" aria-pressed={pestana === "por_revisar"} onClick={() => { setPestana("por_revisar"); setCuantos(DE_A); }}>
          Por revisar {datos.por_revisar.length}</button>
        <button type="button" className="int-chip" aria-pressed={pestana === "decididos"} onClick={() => { setPestana("decididos"); setCuantos(DE_A); }}>
          Decididos {datos.decididos.length}</button>
      </div>
      {lista.length === 0 ? (
        <p className="aj-nota">{pestana === "por_revisar" ? "Ninguno por revisar." : "Todavía no has decidido ninguno."}</p>
      ) : (
        <div style={{ overflowX: "auto", maxWidth: 980 }}>
          <table className="sz-tabla" data-sz-compartidos={pestana}>
            <thead><tr><th scope="col">Producto</th><th scope="col">ID en Siesa</th><th scope="col">Se le compró a</th>
              <th scope="col" className="n">Vendió en {datos.mes}</th>
              <th scope="col" style={{ textAlign: "right" }}>¿Cuenta para un contrato por %?</th></tr></thead>
            <tbody>
              {lista.slice(0, cuantos).map((p) => (
                <tr key={p.id} data-compartido={p.id}>
                  <td>{p.nombre}</td>
                  <td className="mono">{p.id}</td>
                  <td>{p.habitual.nombre}<span className="sz-hab">habitual</span>
                    {p.otros.length > 0 && <small>y {p.otros.map((o) => o.nombre).join(", ")}</small>}</td>
                  <td className="n">{money(p.vendio_el_mes_pasado)}</td>
                  <td><Decidir p={p} onDecidir={(d, nit) => void decidir(p, d, nit)} /></td>
                </tr>
              ))}
              {lista.length > cuantos && (
                <tr><td colSpan={5} style={{ color: "var(--ink-3)" }}>
                  … y {lista.length - cuantos} más.{" "}
                  <button type="button" className="int-enlace" onClick={() => setCuantos((n) => n + DE_A)}>Ver más</button>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {aviso && <p className="aj-ok" role="status" style={{ margin: "8px 0 0", color: "var(--ink-2)" }}>{aviso}</p>}
      <p className="aj-nota" style={{ marginTop: 10, maxWidth: 900 }}>Lo que decidas vale para los cortes que todavía no se han guardado; un corte ya guardado no cambia.
        Si a un producto se le vuelve a comprar a otro proveedor, vuelve a esta lista.</p>
    </div>
  );
}

function Decidir({ p, onDecidir }: { p: Compartido; onDecidir: (d: "cuenta" | "no_cuenta", nit?: string) => void }) {
  const decidido = p.estado !== "por_revisar";
  return (
    <div className="sz-decide">
      {decidido && (
        <span className="sz-decidido" data-decidido={p.estado}>
          <Check size={14} aria-hidden /> {p.estado === "cuenta" ? `Cuenta para ${p.cuenta_para?.nombre ?? ""}` : "No cuenta"}
        </span>
      )}
      <label className="sr-only" htmlFor={`cuenta-${p.id}`}>Para quién cuenta {p.nombre}</label>
      <select id={`cuenta-${p.id}`} className="sz-select" style={{ minWidth: 0, height: 30, fontSize: "var(--t-xs)" }}
        value="" onChange={(e) => { if (e.target.value) onDecidir("cuenta", e.target.value); }}>
        <option value="">{decidido ? "Cambiar…" : "Cuenta para…"}</option>
        {p.opciones.map((o) => <option key={o.nit} value={o.nit}>{o.nombre}</option>)}
      </select>
      {p.estado !== "no_cuenta" && (
        <button type="button" className="aj-btn" onClick={() => onDecidir("no_cuenta")}>No cuenta</button>
      )}
    </div>
  );
}
