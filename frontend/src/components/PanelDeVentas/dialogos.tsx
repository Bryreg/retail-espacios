import { useEffect, useState } from "react";
import { AlertTriangle, Info, Trash2 } from "lucide-react";
import { describeError } from "../../api/client";
import { cargarCorte } from "../../api/cobros";
import { ventasDelPeriodo } from "../../api/integracion";
import { cancelarElApartado, deshacerElApartado, deshacerElCorte, soltarElApartado } from "../../api/panelDeVentas";
import { useDisponible } from "../../store/integracionStore";
import { Dialogo } from "./comunes";
import { fecha, pesos, type LineaDelPanel } from "./ventas";

/**
 * Los diálogos de las acciones de las tarjetas (etapa 5 C; MAPA §3.1, §3.2 y
 * §3.2b; la tabla de la ronda 16): lo que no le avisa a nadie se deshace
 * durante 10 minutos. Los usan el Panel de ventas y la ficha del contrato.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Lo que se hizo y cómo deshacerlo (el aviso de abajo lo ofrece). */
export type AlListo = (texto: string, deshacer?: () => Promise<void>) => void;

/** «¿Soltar el apartado de la …?» (MAPA §3.1, I-5). */
export function SoltarDialogo({ l, onCerrar, onListo }: { l: LineaDelPanel; onCerrar: () => void; onListo: AlListo }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const soltar = async () => {
    if (enviando || l.reservaId === null) return;
    setEnviando(true); setError("");
    try {
      await soltarElApartado(l.reservaId);
      const id = l.reservaId;
      onListo(`Soltaste el apartado de la ${l.nombre}: quedó libre.`, async () => { await deshacerElApartado(id); });
    } catch (e) {
      setError(describeError(e, "No se pudo soltar el apartado."));
      setEnviando(false);
    }
  };
  return (
    <Dialogo titulo={`¿Soltar el apartado de la ${l.nombre}?`} onCerrar={onCerrar} data="soltar"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar} disabled={enviando}>Dejarlo así</button>
        <button type="button" className="pv-btn fc-btn-peligro" onClick={soltar} disabled={enviando} data-si-soltar>{enviando ? "Soltando…" : "Soltarlo"}</button>
      </>}>
      <p>El espacio queda libre hoy en Vender y el apartado sale del panel. Al proveedor no le llega ningún correo. Puedes deshacerlo durante 10 minutos.</p>
      {error && <p role="alert" className="pv-error">{error}</p>}
    </Dialogo>
  );
}

const MOTIVOS_DEL_APARTADO = ["El proveedor desistió", "La tienda necesita el espacio", "Otro motivo"] as const;

/** «¿Cancelar el apartado de la …?» (MAPA §3.2a, el apartado). */
export function CancelarApartadoDialogo({ l, onCerrar, onListo }: { l: LineaDelPanel; onCerrar: () => void; onListo: AlListo }) {
  const [motivo, setMotivo] = useState<string>(MOTIVOS_DEL_APARTADO[0]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const cancelar = async () => {
    if (enviando || l.reservaId === null) return;
    setEnviando(true); setError("");
    try {
      await cancelarElApartado(l.reservaId, motivo);
      const id = l.reservaId;
      onListo(`Cancelaste la ${l.nombre}: quedó libre.`, async () => { await deshacerElApartado(id); });
    } catch (e) {
      setError(describeError(e, "No se pudo cancelar el apartado."));
      setEnviando(false);
    }
  };
  return (
    <Dialogo titulo={`¿Cancelar el apartado de la ${l.nombre}?`} onCerrar={onCerrar} data="cancelar-apartado"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar} disabled={enviando}>Dejarlo así</button>
        <button type="button" className="pv-btn fc-btn-peligro" onClick={cancelar} disabled={enviando} data-si-cancelar><Trash2 {...IC} /> {enviando ? "Cancelando…" : "Sí, cancelar"}</button>
      </>}>
      <label className="pv-campo">
        <span>Motivo (queda en la bitácora)</span>
        <select value={motivo} onChange={(e) => setMotivo(e.target.value)} data-motivo-del-apartado>
          {MOTIVOS_DEL_APARTADO.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <div className="pv-alerta pv-alerta-error"><AlertTriangle {...IC} /><p className="crece">El espacio queda libre hoy en Vender y el apartado sale del panel.</p></div>
      <p className="pv-chico"><b>Correos:</b> al proveedor no le llega ningún correo: el aviso sale al firmar.</p>
      <p className="pv-chico pv-c2">Puedes deshacerlo durante 10 minutos.</p>
      {error && <p role="alert" className="pv-error">{error}</p>}
    </Dialogo>
  );
}

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** «noviembre 2026». */
export const mesLargo = (iso: string) => `${MESES_LARGOS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** «Las ventas de [mes] en la [mueble]» (MAPA §3.2b, I-3): lo vendido por ese
 *  proveedor en ese mueble ese mes; nunca ventas de otro. Con el ERP conectado,
 *  «Según tu ERP: $ …» con «Ponerlo». «Guardar el corte» se deshace. */
export function AnotarLasVentasDialogo({ l, onCerrar, onListo }: {
  l: LineaDelPanel; onCerrar: () => void; onListo: (texto: string, monto: number, deshacer: () => Promise<void>) => void;
}) {
  const c = l.corte;
  const [cifras, setCifras] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const disponible = useDisponible();
  const [erp, setErp] = useState<number | null>(null);
  useEffect(() => {
    if (!disponible || !c?.desde || !c.hasta || l.leaseId === null) return;
    let vivo = true;
    ventasDelPeriodo(l.leaseId, c.desde, c.hasta).then((r) => { if (vivo && r.propuesta) setErp(r.propuesta.valor); }).catch(() => { /* se escribe a mano */ });
    return () => { vivo = false; };
  }, [disponible, c?.desde, c?.hasta, l.leaseId]);
  if (!c || !c.desde || !c.hasta || l.leaseId === null) return null;
  const pct = c.porcentaje ?? 0;
  const ventas = cifras === "" ? null : Number(cifras);
  const cobra = ventas === null ? null : Math.round((ventas * pct) / 100);
  const guardar = async () => {
    if (enviando) return;
    if (ventas === null) { setError("Escribe lo vendido, o pon el valor del ERP."); return; }
    setEnviando(true); setError("");
    try {
      const r = await cargarCorte(l.leaseId!, { periodo_desde: c.desde!, periodo_hasta: c.hasta!, ventas });
      const id = l.leaseId!, desde = c.desde!;
      onListo(`Anotaste las ventas de ${mesLargo(desde)} de ${l.proveedor}: se cobran ${pesos(r.monto)}.`, r.monto,
        async () => { await deshacerElCorte(id, desde); });
    } catch (e) {
      setError(describeError(e, "No se pudo guardar el corte."));
      setEnviando(false);
    }
  };
  return (
    <Dialogo titulo={`Las ventas de ${mesLargo(c.desde)} en la ${l.nombre}`} onCerrar={onCerrar} data="anotar-las-ventas"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <button type="button" className="pv-btn pv-btn-pri" onClick={guardar} disabled={enviando} data-guardar-el-corte>{enviando ? "Guardando…" : "Guardar el corte"}</button>
      </>}>
      <p className="pv-chico">Lo vendido por <b>{l.proveedor}</b> en este mueble, del {fecha(c.desde)} al {fecha(c.hasta)}. Solo sus ventas: nunca las de otro proveedor.</p>
      {erp !== null && (
        <div className="pv-alerta"><Info {...IC} /><div className="crece"><b>Según tu ERP: {pesos(erp)}</b> Llegó sola por la API. Revísala y ponla, o escribe otra.
          <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={() => setCifras(String(erp))} data-ponerlo>Ponerlo</button></div></div></div>
      )}
      <label className="pv-campo">
        <span>Lo vendido</span>
        <span className="fc-unidad">
          <input inputMode="numeric" autoComplete="off" placeholder="0" value={cifras === "" ? "" : Number(cifras).toLocaleString("es-CO")}
            onChange={(e) => setCifras(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))} data-lo-vendido />
          <span>$</span>
        </span>
      </label>
      <p className="pv-chico" aria-live="polite" data-se-cobra>Se cobra el {String(pct).replace(".", ",")} %: {cobra === null ? "—" : pesos(cobra)}</p>
      {error && <p role="alert" className="pv-error">{error}</p>}
    </Dialogo>
  );
}
