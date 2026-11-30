import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check } from "lucide-react";
import { describeError } from "../../api/client";
import { emparejarSede, sedesYCentros, type SedesYCentros } from "../../api/siesa";
import { useDisponible } from "../../store/integracionStore";
import { useSiesa } from "../../store/siesaStore";
import "./siesa.css";

/** El emparejamiento de las sedes con los centros de operación de Siesa
 *  (conector Siesa, 2026-11-30, dibujo 4), para Ajustes › Sede y plano ›
 *  Sedes. Sólo con Siesa conectado y para quien administra; si no, `null` y
 *  la lista de sedes es la de antes. */
export function useCentrosDeSiesa() {
  const disponible = useDisponible();
  const activo = !!disponible && !!disponible.siesa?.conectado;
  const [datos, setDatos] = useState<SedesYCentros | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) { setDatos(null); return; }
    let vivo = true;
    sedesYCentros().then((d) => { if (vivo) setDatos(d); }).catch(() => { if (vivo) setDatos(null); });
    return () => { vivo = false; };
  }, [activo, vuelta]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return activo && datos ? { datos, recargar } : null;
}

export function NotaDeSedesConSiesa() {
  return (
    <p className="aj-nota" data-sz-sedes-top>Conectado con Siesa: a la derecha de cada sede, su <b>centro de operación</b> (en Siesa la sede se llama así y tiene un código de hasta 3 caracteres).</p>
  );
}

export function SelectorDeCentro({ sede, datos, onCambio }: {
  sede: string; datos: SedesYCentros; onCambio: () => void;
}) {
  const recargarEstado = useSiesa((s) => s.cargar);
  const fila = datos.sedes.find((s) => s.sede === sede);
  const [error, setError] = useState<string | null>(null);
  if (!fila) return null;
  const valor = fila.id_co ?? "";
  async function elegir(co: string) {
    setError(null);
    try {
      await emparejarSede(sede, co || null);
      onCambio();
      void recargarEstado();
    } catch (e) {
      setError(describeError(e, "No se pudo emparejar la sede."));
    }
  }
  const id = `co-${sede}`;
  return (
    <span className="sz-co" data-sz-co={valor ? valor : "vacio"}>
      <label htmlFor={id} className="sr-only">Centro de operación de Siesa de {sede}</label>
      <select id={id} className={`sz-select${valor ? "" : " vacio"}`} value={valor} onChange={(e) => void elegir(e.target.value)}>
        <option value="">Elige el centro de operación</option>
        {datos.centros.map((c) => (
          <option key={c.id_co} value={c.id_co} disabled={!!c.de && c.de !== sede}>
            {c.id_co} · {c.descripcion ?? ""}{c.de && c.de !== sede ? ` — ya es de ${c.de}` : ""}{!c.activo ? " (inactivo)" : ""}
          </option>
        ))}
      </select>
      {error ? <small className="mal" role="alert">{error}</small>
        : valor ? <small className="ok"><Check size={12} aria-hidden style={{ verticalAlign: -2 }} /> sus ventas se leen de Siesa</small>
        : <small className="mal">Sin emparejar: sus ventas no se leen de Siesa</small>}
    </span>
  );
}

export function NotaDeSedesSinEmparejar({ datos }: { datos: SedesYCentros }) {
  const sin = datos.sedes.filter((s) => !s.id_co).map((s) => s.sede);
  if (sin.length === 0) return null;
  const nombres = sin.length === 1 ? sin[0] : `${sin.slice(0, -1).join(", ")} y ${sin[sin.length - 1]}`;
  return (
    <div className="sz-resultado mal" style={{ margin: "4px 0 12px" }} data-sz-sedes-nota>
      <AlertCircle size={14} aria-hidden style={{ flexShrink: 0 }} />
      <div>
        <b style={{ fontSize: "var(--t-xs)" }}>{nombres} {sin.length === 1 ? "no tiene" : "no tienen"} centro de operación de Siesa.</b>
        <p>Mientras no {sin.length === 1 ? "la emparejes" : "las emparejes"}, RECABRA no lee sus ventas: sus contratos por % de las ventas se cargan a mano, como hoy. Los productos sí (son de toda la compañía).</p>
      </div>
    </div>
  );
}
