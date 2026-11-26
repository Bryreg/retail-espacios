import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, RotateCcw } from "lucide-react";
import { describeError } from "../../api/client";
import { cobrosEnElErp, mesCorto, volverAOfrecer, type CobroEnElErp } from "../../api/integracion";
import { money } from "../Contrato/Contrato";
import { useArmazon } from "../../store/armazonStore";
import { useDisponible, useIntegracion } from "../../store/integracionStore";
import "./integracion.css";

/**
 * La columna «Cobro en tu ERP» de Indicadores › Contratos (integración con el
 * ERP, 2026-11-26, dibujo 8). Por contrato, el cobro más reciente que se le
 * ofrece al ERP: el del mes en curso o, en uno por % de las ventas, el del
 * último corte cargado.
 *
 * Sólo con la integración encendida, con al menos una llave generada y para
 * quien ve plata (`activo`: quien llama pasa `isAdmin`; el trabajador no la ve
 * y el servidor le contesta 403). No hay «Enviar»: el ERP recoge y contesta.
 */
export function useCobrosDelErp(sede: string, isAdmin: boolean) {
  const disponible = useDisponible();
  const activo = isAdmin && !!disponible && disponible.llaves && !!sede;
  const [cobros, setCobros] = useState<CobroEnElErp[]>([]);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) { setCobros([]); return; }
    let vivo = true;
    cobrosEnElErp(sede)
      .then((c) => { if (vivo) setCobros(Array.isArray(c) ? c : []); })
      .catch(() => { if (vivo) setCobros([]); });
    return () => { vivo = false; };
  }, [activo, sede, vuelta]);
  const porContrato = useMemo(() => new Map(cobros.map((c) => [c.lease_id, c])), [cobros]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return { activo, porContrato, recargar };
}

const deTexto = (c: CobroEnElErp): string => {
  const cuando = `${mesCorto(c.periodo)} · ${money(c.valor)}`;
  if (c.falta_nit) return `Falta el NIT del proveedor (${cuando})`;
  if (c.estado === "registrado") {
    return `Registrado · documento N.º ${c.documento ?? "—"} (${cuando})${c.revisar ? ": el valor cambió después de registrarlo, revísalo en tu ERP" : ""}`;
  }
  if (c.estado === "rechazado") return `Tu ERP lo rechazó: ${c.motivo ?? "sin motivo"} (${cuando})`;
  return `Pendiente · tu ERP todavía no lo recoge (${cuando})`;
};

export function CeldaDeCobro({ cobro, onCambio }: { cobro: CobroEnElErp | undefined; onCambio: () => void }) {
  const [haciendo, setHaciendo] = useState(false);
  if (!cobro) return <span style={{ color: "var(--ink-vacio)" }}>—</span>;
  const titulo = deTexto(cobro);
  const parar = (e: React.MouseEvent) => e.stopPropagation();

  if (cobro.falta_nit) {
    return (
      <span className="int-cobro mal" title={titulo} data-cobro-erp="falta-nit">
        <AlertCircle size={14} aria-hidden />
        <button type="button" className="int-enlace" style={{ border: 0, height: "auto", padding: 0, color: "inherit" }}
          onClick={(e) => {
            parar(e);
            useIntegracion.getState().enfocarProveedor(cobro.supplier_id);
            useArmazon.getState().abrirAjustes("comercial");
          }}>Falta el NIT del proveedor</button>
      </span>
    );
  }
  if (cobro.estado === "registrado") {
    return (
      <span className={`int-cobro ${cobro.revisar ? "mal" : "ok"}`} title={titulo} data-cobro-erp="registrado">
        {cobro.revisar ? <AlertCircle size={14} aria-hidden /> : <Check size={14} aria-hidden />}
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
          Registrado · documento N.º {cobro.documento}{cobro.revisar ? " · el valor cambió: revísalo" : ""}
        </span>
      </span>
    );
  }
  if (cobro.estado === "rechazado") {
    return (
      <span className="int-cobro mal" title={titulo} data-cobro-erp="rechazado">
        <AlertCircle size={14} aria-hidden />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>Tu ERP lo rechazó: {cobro.motivo}</span>
        <button type="button" disabled={haciendo} onClick={async (e) => {
          parar(e);
          setHaciendo(true);
          try {
            await volverAOfrecer(cobro.id);
            onCambio();
          } catch (err) {
            alert(describeError(err, "No se pudo volver a ofrecer el cobro."));
          } finally {
            setHaciendo(false);
          }
        }} data-volver-a-ofrecer={cobro.id}>
          <RotateCcw size={11} aria-hidden style={{ verticalAlign: -1, marginRight: 3 }} />
          {haciendo ? "…" : "Volver a ofrecer"}
        </button>
      </span>
    );
  }
  return (
    <span className="int-cobro espera" title={titulo} data-cobro-erp="pendiente">
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>Pendiente · tu ERP todavía no lo recoge</span>
    </span>
  );
}
