import { AlertCircle, RefreshCw } from "lucide-react";
import { cuando, diaCorto, type VentasDelPeriodo } from "../../api/integracion";
import type { PropuestaDeSiesa } from "../../api/siesa";
import { money } from "../Contrato/Contrato";
import { useArmazon } from "../../store/armazonStore";
import { useIntegracion } from "../../store/integracionStore";
import { irAlBloque } from "../../store/siesaStore";
import "./integracion.css";
import "./siesa.css";

const ICONO = { size: 14, strokeWidth: 1.75, "aria-hidden": true } as const;

/**
 * La nota del corte «Según Siesa» (conector Siesa, 2026-11-30, dibujo 6): de
 * dónde sale el número, la cuenta escrita (venta bruta − descuentos −
 * devoluciones = base sin impuestos; × % = a cobrar), los días con datos y los
 * productos compartidos que quedaron fuera. Nada se carga solo: lo guarda la
 * persona.
 */
export function NotaDeSiesa({ propuesta, proveedor, sede, desde, hasta, pct, aCobrar, cambiada }: {
  propuesta: PropuestaDeSiesa; proveedor: string | null; sede: string; desde: string; hasta: string;
  pct: string; aCobrar: number; cambiada: boolean;
}) {
  const abrir = useArmazon((s) => s.abrirAjustes);
  const quien = proveedor ?? "el proveedor";
  const faltan = propuesta.dias_del_periodo - propuesta.dias_con_datos;
  const cuales = propuesta.dias_sin_datos.slice(0, 4).map(diaCorto).join(", ");
  const fuera = propuesta.compartidos_fuera;
  return (
    <div style={{ display: "flex", gap: 8, fontSize: "var(--t-2xs)", color: "var(--ink-3)", lineHeight: 1.5 }} data-sz-nota-siesa>
      <RefreshCw {...ICONO} style={{ flexShrink: 0, marginTop: 1 }} />
      <span style={{ flex: 1 }}>
        <b style={{ color: "var(--ink-2)", fontWeight: 600 }}>Ventas del período según Siesa · leídas {cuando(propuesta.recibidas_en)}</b><br />
        Lo que vendió {quien} en {sede} (centro de operación {propuesta.id_co}{propuesta.centro ? ` · ${propuesta.centro}` : ""}) del {diaCorto(desde)} al {diaCorto(hasta)}, sin impuestos. Días con datos: {propuesta.dias_con_datos} de {propuesta.dias_del_periodo}.
        <span className="sz-cuenta" data-sz-cuenta>
          <span>Venta bruta</span><span>{money(propuesta.venta_bruta)}</span>
          <span>− Descuentos</span><span>{money(propuesta.descuentos)}</span>
          <span>− Devoluciones</span><span>{money(propuesta.devoluciones)}</span>
          <span className="tot">= Base sin impuestos</span><span className="tot">{money(propuesta.valor)}</span>
          <span>× {pct} = a cobrar</span><span style={{ color: "var(--ink-1)", fontWeight: 700 }}>{money(aCobrar)}</span>
        </span>
        {faltan > 0 && (
          <span style={{ display: "block", color: "var(--ocupado-txt)", marginBottom: 2 }} data-faltan-dias>
            Siesa todavía no tiene leídos {faltan} {faltan === 1 ? "día" : "días"} del período ({cuales}{faltan > 4 ? ` y ${faltan - 4} más` : ""}): la base de arriba no los incluye.
          </span>
        )}
        {fuera.cantidad > 0 && (
          <span className="sz-fuera" data-sz-fuera><AlertCircle {...ICONO} style={{ flexShrink: 0, marginTop: 2 }} /><span>
            {fuera.cantidad} {fuera.cantidad === 1 ? "producto compartido quedó fuera" : "productos compartidos quedaron fuera"} ({money(fuera.valor)}):{" "}
            <button type="button" className="int-enlace" style={{ color: "inherit" }}
              onClick={() => irAlBloque(() => abrir("comercial"), "compartidos")}>revísalos</button>.
            <span style={{ display: "block", fontWeight: 400, color: "var(--ink-3)" }}>Si decides que son de {quien} antes de guardar, la base sube a {money(propuesta.base_si_cuentan)}.</span>
          </span></span>
        )}
        {cambiada ? `Siesa dice ${money(propuesta.valor)} y lo cambiaste.` : "Si no cuadra, cámbialo antes de guardar."} Nada se carga solo: lo guardas tú.
      </span>
    </div>
  );
}

/** Por qué Siesa no propone el valor de este corte (y adónde ir a arreglarlo). */
export function SinPropuestaDeSiesa({ r, proveedor, sede }: { r: VentasDelPeriodo; proveedor: string | null; sede: string }) {
  const abrir = useArmazon((s) => s.abrirAjustes);
  const enfocar = useIntegracion((s) => s.enfocarProveedor);
  const quien = proveedor ?? "este proveedor";
  const alNit = () => { if (r.supplier_id) enfocar(r.supplier_id); abrir("comercial"); };
  const estilo: React.CSSProperties = { margin: 0, fontSize: "var(--t-2xs)", color: "var(--ink-3)", lineHeight: 1.4 };
  switch (r.motivo) {
    case "sin_nit":
      return <p style={estilo} data-sz-sin-propuesta="sin_nit">Falta el NIT de {quien}: sin él, RECABRA no sabe cuáles ventas de Siesa son suyas.{" "}
        <button type="button" className="int-enlace" onClick={alNit}>Ponerlo</button></p>;
    case "nit_no_existe":
      return <p style={estilo} data-sz-sin-propuesta="nit_no_existe">El NIT de {quien} no existe en los proveedores de Siesa: revísalo.{" "}
        <button type="button" className="int-enlace" onClick={alNit}>Corregirlo</button></p>;
    case "sede_sin_emparejar":
      return <p style={estilo} data-sz-sin-propuesta="sede_sin_emparejar">{sede} no tiene centro de operación de Siesa: sus ventas no se leen y este corte se carga a mano.{" "}
        <button type="button" className="int-enlace" onClick={() => irAlBloque(() => abrir("sede"), "sedes")}>Emparejar</button></p>;
    case "compras_sin_leer":
      return <p style={{ ...estilo, color: "var(--ocupado-txt)" }} data-sz-sin-propuesta="compras_sin_leer">
        Siesa no propone este corte: {r.explicacion?.titulo ?? "la consulta de compras todavía no se leyó completa."} Sin ella RECABRA no sabe qué productos son de un solo proveedor, y nunca le suma a {quien} lo que pudo vender otro.</p>;
    case "sin_lectura":
      return <p style={estilo} data-sz-sin-propuesta="sin_lectura">Siesa todavía no tiene leído ningún día de este período: escribe lo vendido a mano o espera la lectura de esta noche.</p>;
    default:
      return null;
  }
}
