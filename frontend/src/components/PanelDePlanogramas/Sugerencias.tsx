import { MoreHorizontal } from "lucide-react";
import type { SugerenciaDeReparto, SugerenciasDeReparto } from "../../api/avisosDeQuienMonta";
import { Def, Menu } from "../PanelDeVentas/comunes";
import { fecha } from "../PanelDeVentas/ventas";

/**
 * «Sugerencias de reparto» del Panel de planogramas (ronda 17, MAPA §19.4,
 * dibujos 14 a 16): fuera de las columnas, porque es opcional. Por cara: cuántos
 * productos cambian de tamaño y el que más, el periodo de ventas, «Revisar» y,
 * en «⋯», «Ahora no» (la esconde hasta el mes que viene; se deshace). Sin el ERP,
 * qué falta y «Conectar el ERP». Lo sugerido no se guarda: sólo se mira.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** «20 %», «14,4 %»: puntos básicos en %, con coma. */
export const pctDe = (pb: number) => `${String(Math.round(pb) / 100).replace(".", ",")} %`;

/** «3 de 4 productos cambian de tamaño. El que más, Jugo de naranja 1 L (ejemplo): de 20 % a 14,4 %.» */
export function fraseDeLaSugerencia(s: SugerenciaDeReparto): string {
  const n = s.cambian === 1 ? `1 de ${s.productos} productos cambia de tamaño` : `${s.cambian} de ${s.productos} productos cambian de tamaño`;
  return `${n}. El que más, ${s.mas.nombre}: de ${pctDe(s.mas.hoy_pb)} a ${pctDe(s.mas.sugerido_pb)}.`;
}

export const nombreDeLaSugerencia = (sede: string, codigo: string) =>
  (codigo.toUpperCase().startsWith(`${sede.toUpperCase()}-`) ? codigo.slice(sede.length + 1) : codigo).replace(/-([AB])$/i, "·$1");

export default function SugerenciasDeReparto({ sede, datos, onRevisar, onAhoraNo, onConectarElErp }: {
  sede: string;
  datos: SugerenciasDeReparto;
  onRevisar: (s: SugerenciaDeReparto) => void;
  onAhoraNo: (s: SugerenciaDeReparto) => void;
  onConectarElErp: () => void;
}) {
  const cab = (
    <div className="pv-tarjeta-cab">
      <h2 id="pp-sug-tit">Sugerencias de reparto</h2>
      <Def titulo="Sugerencias de reparto">
        Sale cuando las ventas de las últimas 13 semanas, según tu ERP, piden otro reparto en una cara con planograma: algún producto cambia 1 punto o más. Es opcional: no cuenta en las columnas. «Ahora no» la esconde hasta el mes que viene.
      </Def>
    </div>
  );
  if (!datos.erp_conectado) {
    return (
      <section className="pv-tarjeta" aria-labelledby="pp-sug-tit" data-sugerencias="sin-erp">
        {cab}
        <div className="pv-tarjeta-cuerpo pv-pila-2">
          <p className="pv-chico">Con tu ERP conectado, RECABRA te sugiere cuánto espacio darle a cada producto según lo que vende.</p>
          <div><button type="button" className="pv-btn pv-btn-chico" onClick={onConectarElErp}>Conectar el ERP</button></div>
        </div>
      </section>
    );
  }
  const dejada = datos.dejadas[0];
  return (
    <section className="pv-tarjeta" aria-labelledby="pp-sug-tit" data-sugerencias>
      {cab}
      {datos.sugerencias.length ? (
        <ul className="of-lista">
          {datos.sugerencias.map((s) => {
            const nombre = s.nombre || nombreDeLaSugerencia(sede, s.codigo_cara);
            return (
              <li key={s.planograma_id} className="of-fila pp-sug" data-sugerencia={s.codigo_cara}>
                <div className="pv-fila" style={{ alignItems: "flex-start", gap: 12 }}>
                  <div className="crece pv-pila-2">
                    <b>{nombre}</b>
                    <p className="pv-chico">{fraseDeLaSugerencia(s)}</p>
                    <p className="pv-rotulo pv-c2">Ventas del {fecha(s.desde)} al {fecha(s.hasta)}.</p>
                  </div>
                  <button type="button" className="pv-btn pv-btn-chico" onClick={() => onRevisar(s)} data-revisar-sugerencia>Revisar</button>
                  <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta={`Más acciones: ${nombre}`} dataMenu="sugerencia"
                    items={[{ texto: "Ahora no", data: "ahora-no", onClick: () => onAhoraNo(s) }]} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="pv-tarjeta-cuerpo">
          <p className="pv-chico pv-c2">
            Ninguna por revisar.{dejada ? ` La de ${dejada.nombre || nombreDeLaSugerencia(sede, dejada.codigo_cara)} vuelve el mes que viene si las ventas siguen igual.` : ""}
          </p>
        </div>
      )}
      <div className="pv-tarjeta-pie">
        <p className="pv-rotulo pv-c2">Los productos escritos a mano no tienen ventas del ERP: en la sugerencia quedan con lo que tienen hoy.</p>
      </div>
    </section>
  );
}
