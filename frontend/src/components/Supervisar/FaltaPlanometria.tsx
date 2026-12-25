import { useCallback, useEffect, useState } from "react";
import { ChevronRight, FileUp } from "lucide-react";
import { montajesPendientes, type MontajePendiente } from "../../api/montajesPendientes";
import type { AvisoDeMontaje } from "../../api/planograms";
import Planometria from "../Contrato/Planometria";
import { fechaEnCurso } from "../../utils/propuesta";
import { useCodigoVisible } from "./CobrosYReservas";
import { EncabezadoDeSeccion, Mira } from "./piezas";
import { DIAS_PARA_HOY } from "./paraRevisar";
import { esFallaDeLectura } from "../../utils/sinLeer";

/**
 * «Falta planometría» (decisión del dueño, Supervisar PR 2): los contratos con
 * montaje por delante cuyo correo de montaje espera la planometría —se carga
 * sólo en Supervisar, en la ficha del espacio, nunca en Vender—. Desde el
 * 2026-10-29 sólo la esperan las ventas enteras o por partes, y les sirve
 * también un planograma publicado de la cara; un porcentaje ya no sale acá:
 * su plano es la zona confirmada («Distribuir esta cara»). Sale de
 * `GET /api/montajes/pendientes?sede=` (las filas con `falta_planometria`).
 * Con 7 días o menos para empezar va en «Hoy»; con más margen, en «30 días».
 * «Cargar planometría» abre la carga EN la fila (reorganización del flujo,
 * 2026-11-24), con el componente de la ficha (`Planometria`) y el contrato de
 * la fila; antes abría la ficha del espacio en Indicadores. Al cargarla, la
 * fila sale de la lista y quien la monta dice arriba qué pasó con el aviso.
 *
 * SÓLO ADMINISTRACIÓN y SÓLO SUPERVISAR: lleva el proveedor. Quien lo monta lo
 * pone adentro de `isAdmin &&`, el hook no pide nada si no está `activo`, y
 * Vender no llega a este módulo ni a `api/montajesPendientes` (`probar-vender`).
 * Si el servidor todavía no tiene la ruta (404), la lista queda vacía y no se
 * dice nada: es un aviso de más. Cualquier otra falla se dice (`sinLeer`,
 * auditoría P2-15): una lista vacía por la red caída no es «nada pendiente».
 */

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Los contratos de la sede a los que les falta la planometría. */
export function useFaltaPlanometria({ sede, activo }: { sede: string; activo: boolean }) {
  const [filas, setFilas] = useState<MontajePendiente[]>([]);
  const [sinLeer, setSinLeer] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  /** De qué sede ya llegó la primera respuesta (el Panel de ventas espera a tenerla). */
  const [leidaDe, setLeidaDe] = useState<string | null>(null);
  useEffect(() => {
    if (!activo || !sede) { setFilas([]); setSinLeer(false); return; }
    let vivo = true;
    montajesPendientes(sede)
      .then((r) => { if (vivo) { setFilas((Array.isArray(r) ? r : []).filter((x) => x.falta_planometria)); setSinLeer(false); setLeidaDe(sede); } })
      .catch((e) => { if (vivo) { setFilas([]); setSinLeer(esFallaDeLectura(e)); setLeidaDe(sede); } });
    return () => { vivo = false; };
  }, [sede, activo, vuelta]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return { filas, recargar, sinLeer, leido: !activo || leidaDe === sede };
}

/** «hoy», «6d», «corre»: cuánto falta para que empiece. */
function cuantoFalta(dias: number): string {
  if (dias < 0) return "corre";
  if (dias === 0) return "hoy";
  return `${dias}d`;
}

export function FaltaPlanometria({ sede, filas, titulo, abierta, onCargar, onCargada }: {
  sede: string;
  filas: readonly MontajePendiente[];
  titulo: string;
  /** El contrato (`lease_id`) cuya carga está abierta en su fila. */
  abierta: number | null;
  /** «Cargar planometría»: abrir (o cerrar) la carga de esa fila. */
  onCargar: (fila: MontajePendiente) => void;
  /** Se cargó: la fila, su código como se lee (`GON-02·A`) y lo que pasó con
   *  el aviso de montaje. */
  onCargada: (fila: MontajePendiente, codigoVisible: string, aviso: AvisoDeMontaje | null) => void;
}) {
  const visible = useCodigoVisible(sede);
  if (filas.length === 0) return null;
  return (
    <div data-falta-planometria>
      <EncabezadoDeSeccion titulo={titulo} valor={filas.length} />
      {filas.map((f) => (
        <div key={f.lease_id}>
        <div className="fila-r" data-aviso={`pl:${f.lease_id}`}>
          <span className={`pill mono ${f.dias_para_empezar <= DIAS_PARA_HOY ? "ocupado" : "entra"}`}>
            {cuantoFalta(f.dias_para_empezar)}
          </span>
          <div className="dat">
            <b className="mono">{visible(f.espacio)}</b>
            <span>
              {f.proveedor ?? "—"}
              {f.dias_para_empezar > 0 ? ` · empieza el ${fechaEnCurso(f.desde)}` : " · ya corre"}
              {f.falta_distribucion ? " · y falta distribuir" : ""}
            </span>
          </div>
          <button type="button" className="btn-s" onClick={() => onCargar(f)} aria-expanded={abierta === f.lease_id}
            title="Sube el archivo aquí mismo, o publica el planograma de la cara: con cualquiera de los dos sale el aviso de montaje.">
            <FileUp {...ICONO} /> Cargar planometría
          </button>
          <ChevronRight {...ICONO} className="ir" />
          <Mira />
        </div>
        {/* La carga, en la fila: la caja de lo que se abre en esta lista
            (como «Contrato sin mueble») con el campo de la ficha adentro. */}
        {abierta === f.lease_id && (
          <div
            data-cargar-en-la-fila
            style={{
              margin: "2px 6px 8px", padding: "9px 10px",
              borderRadius: "var(--r-lg)", background: "var(--surface-2)",
              border: "1px solid var(--line)",
            }}
          >
            <Planometria
              spaceCode={f.espacio}
              leaseId={f.lease_id}
              isAdmin
              onCargada={(aviso) => onCargada(f, visible(f.espacio), aviso)}
            />
          </div>
        )}
        </div>
      ))}
    </div>
  );
}
