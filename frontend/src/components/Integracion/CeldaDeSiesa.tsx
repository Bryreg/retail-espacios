import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check } from "lucide-react";
import { diaCorto } from "../../api/integracion";
import { contratosEnSiesa, type ContratoEnSiesa } from "../../api/siesa";
import { useArmazon } from "../../store/armazonStore";
import { useDisponible, useIntegracion } from "../../store/integracionStore";
import { irAlBloque } from "../../store/siesaStore";
import "./integracion.css";
import "./siesa.css";

/**
 * La columna «Siesa · ventas del proveedor» de Indicadores › Contratos
 * (conector Siesa, 2026-11-30, dibujo 7). Por contrato por % de las ventas:
 * hasta qué día hay ventas leídas, o qué falta para leerlas («Falta el NIT del
 * proveedor», «Ese NIT no existe en Siesa»: los dos llevan a corregirlo). Uno
 * de valor fijo dice «— valor fijo». Sólo con Siesa conectado y para quien ve
 * plata.
 */
export function useContratosEnSiesa(sede: string, isAdmin: boolean) {
  const disponible = useDisponible(isAdmin);
  const activo = isAdmin && !!disponible && !!disponible.siesa?.conectado && !!sede;
  const [filas, setFilas] = useState<ContratoEnSiesa[]>([]);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) { setFilas([]); return; }
    let vivo = true;
    contratosEnSiesa(sede)
      .then((c) => { if (vivo) setFilas(Array.isArray(c) ? c : []); })
      .catch(() => { if (vivo) setFilas([]); });
    return () => { vivo = false; };
  }, [activo, sede, vuelta]);
  const porContrato = useMemo(() => new Map(filas.map((c) => [c.lease_id, c])), [filas]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return { activo, porContrato, recargar };
}

export function CeldaDeSiesa({ contrato, porVentas }: { contrato: ContratoEnSiesa | undefined; porVentas: boolean }) {
  const abrir = useArmazon((s) => s.abrirAjustes);
  const enfocar = useIntegracion((s) => s.enfocarProveedor);
  if (!porVentas) return <span className="sz-celda nada" data-sz-celda="fijo">— valor fijo</span>;
  if (!contrato) return <span className="sz-celda nada">—</span>;
  const parar = (e: React.MouseEvent) => e.stopPropagation();
  const alNit = (e: React.MouseEvent) => {
    parar(e);
    if (contrato.supplier_id) enfocar(contrato.supplier_id);
    abrir("comercial");
  };
  switch (contrato.estado) {
    case "ok":
      return <span className="sz-celda ok" data-sz-celda="ok"><Check size={14} aria-hidden /> Ventas hasta el {contrato.hasta ? diaCorto(contrato.hasta) : "—"}.</span>;
    case "sin_nit":
      return (
        <span className="sz-celda mal" title="Sin el NIT, RECABRA no sabe cuáles ventas son de este proveedor" data-sz-celda="sin_nit">
          <AlertCircle size={14} aria-hidden /><button type="button" className="int-enlace" onClick={alNit}>Falta el NIT del proveedor</button>
        </span>
      );
    case "nit_no_existe":
      return (
        <span className="sz-celda mal" title={`El NIT ${contrato.nit ?? ""} no está en los proveedores de Siesa`} data-sz-celda="nit_no_existe">
          <AlertCircle size={14} aria-hidden /><button type="button" className="int-enlace" onClick={alNit}>Ese NIT no existe en Siesa</button>
        </span>
      );
    case "sede_sin_emparejar":
      return (
        <span className="sz-celda mal" data-sz-celda="sede_sin_emparejar">
          <AlertCircle size={14} aria-hidden />
          <button type="button" className="int-enlace" onClick={(e) => { parar(e); irAlBloque(() => abrir("sede"), "sedes"); }}>
            La sede no tiene centro de operación</button>
        </span>
      );
    default:
      return <span className="sz-celda nada" data-sz-celda="sin_lectura">Todavía sin leer</span>;
  }
}
