import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Info, Sparkles } from "lucide-react";
import type { VentasDelProveedor } from "../../api/avisosDeQuienMonta";
import { Def } from "./comunes";
import type { FilaParaOfrecer } from "./ofrecer";
import { fecha, pesos, plural } from "./ventas";

/**
 * «A quién ofrecerle espacio» (ronda 17, MAPA §19.3, dibujos 01, 10 a 13): la
 * tarjeta de la columna derecha del Panel de ventas y la propuesta de cada fila.
 * «Rinde más que su espacio» es una razón dentro de la tarjeta, sólo con el ERP
 * conectado (Siesa sólo se lee). Es interno: nunca lo ve un proveedor.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export function EtiquetaRinde() {
  return <span className="pv-ins of-rinde" data-rinde><Sparkles size={14} strokeWidth={1.75} aria-hidden /><span>Rinde más que su espacio</span></span>;
}

export function TarjetaAQuienOfrecer({ filas, erp, libres, libreAlMes, onPreparar, onVerEnVender, onConectarElErp }: {
  filas: FilaParaOfrecer[]; erp: boolean; libres: number; libreAlMes: number;
  onPreparar: (f: FilaParaOfrecer, boton: HTMLButtonElement) => void; onVerEnVender: () => void; onConectarElErp: () => void;
}) {
  return (
    <section className="pv-tarjeta" aria-labelledby="pv-ofrecer-tit" data-a-quien-ofrecer>
      <div className="pv-tarjeta-cab of-cab">
        <div className="crece">
          <h2 id="pv-ofrecer-tit">A quién ofrecerle espacio</h2>
          <p className="pv-chico pv-c2">{plural(libres, "espacio", "espacios")} con algo libre: {pesos(libreAlMes)} al mes, a tarifa.</p>
        </div>
        <Def titulo="A quién ofrecerle espacio">
          Para lo libre, con quién conviene hablar: quien ya está en ese mueble, quien lo tuvo, quien está al lado o quien renueva pronto.
          {erp ? " Con tu ERP, también a quién le rinde su espacio: vende más en la sede desde que lo tiene." : ""} Es interno: nunca lo ve un proveedor.
        </Def>
      </div>
      {filas.length === 0 ? (
        <div className="pv-tarjeta-cuerpo"><p className="pv-chico pv-c2">Por ahora nadie en particular: ofrécelo a tarifa desde Vender.</p></div>
      ) : (
        <ul className="of-lista">
          {filas.map((f) => (
            <li key={f.espacio} className="of-fila" data-ofrecer={f.espacio}>
              <div className="pv-pila-2">
                <div><b>{f.que}</b></div>
                {f.rinde && <EtiquetaRinde />}
                <p className="pv-chico">{f.por}</p>
                {f.rinde && <p className="pv-chico pv-c2">{f.rinde}</p>}
                <p className="pv-chico pv-c2">{f.alMes > 0 ? `${pesos(f.alMes)} al mes, a tarifa.` : "Sin tarifa de referencia: ponla en Configuración › Tarifas."}</p>
              </div>
              <div><button type="button" className="pv-btn pv-btn-chico" onClick={(e) => onPreparar(f, e.currentTarget)} data-preparar-propuesta>Preparar propuesta</button></div>
            </li>
          ))}
        </ul>
      )}
      <div className="pv-tarjeta-pie of-pie-col">
        {!erp && (
          <p className="pv-linea-estado" data-sin-erp>
            <Info {...IC} />
            <span className="crece">Con tu ERP conectado verías también a quién le rinde su espacio.</span>
            <button type="button" className="pv-enlace" onClick={onConectarElErp}>Conectar el ERP</button>
          </p>
        )}
        <button type="button" className="pv-enlace of-pie" onClick={onVerEnVender}>Ver {libres === 1 ? "el 1" : `los ${libres}`} en Vender</button>
      </div>
    </section>
  );
}

/** La propuesta (MAPA §3.4, ronda 17 dibujos 11 a 13): por qué a ese
 *  proveedor, sus ventas en la sede (con el ERP) y el espacio que se le puede
 *  ofrecer, con el precio de referencia y «Precio que fijas tú». */
export function Propuesta({ fila: f, sede, erp, ventas, onVolver, onVender, onConectarElErp, onPonerSuNit }: {
  fila: FilaParaOfrecer; sede: string; erp: boolean; ventas: VentasDelProveedor | null;
  onVolver: () => void; onVender: (alMes: number) => void; onConectarElErp: () => void; onPonerSuNit: () => void;
}) {
  const [precio, setPrecio] = useState(() => f.alMes.toLocaleString("es-CO"));
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog]")) { e.preventDefault(); onVolver(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onVolver]);
  const valor = Number(precio.replace(/\D/g, "")) || 0;
  const conVentas = erp && ventas && ventas.con_nit && ventas.con?.por_dia && ventas.antes?.por_dia;
  const barras = conVentas ? [
    ...(ventas!.anio_anterior?.por_dia ? [{ t: "Año anterior", r: ventas!.anio_anterior, d: false }] : []),
    { t: "Antes del espacio", r: ventas!.antes!, d: false },
    { t: "Con el espacio", r: ventas!.con!, d: true },
  ] : [];
  const mx = Math.max(1, ...barras.map((b) => b.r.por_dia ?? 0));
  return (
    <div className="pv of-propuesta" data-propuesta={f.proveedor}>
      <button type="button" className="pv-enlace of-volver" onClick={onVolver}><ArrowLeft {...IC} /> Panel de ventas</button>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1 tabIndex={-1} ref={titulo}>Propuesta para {f.proveedor}</h1>
          <p>Interna: compara con otros proveedores y con lo que paga, así que no se le muestra.</p>
        </div>
      </header>
      <div className="of-rejilla">
        <section className="pv-tarjeta" aria-labelledby="of-por">
          <div className="pv-tarjeta-cab"><h2 id="of-por">Por qué a {f.proveedor}</h2></div>
          <div className="pv-tarjeta-cuerpo pv-pila">
            <ul className="of-puntos pv-chico">{f.razones.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="of-reco pv-chico"><b>Recomendación:</b> {f.reco.texto} <b>{pesos(f.reco.alMes)} al mes</b> a tarifa.</p>
            <div className="pv-pila-2" data-sus-ventas>
              <h3 className="pv-semi">Sus ventas en la sede</h3>
              {!erp ? (
                <p className="pv-linea-estado"><Info {...IC} /><span className="crece">Con tu ERP conectado verías aquí si le rinde su espacio: sus ventas en la sede antes y durante.</span>
                  <button type="button" className="pv-enlace" onClick={onConectarElErp}>Conectar el ERP</button></p>
              ) : !ventas ? (
                <p className="pv-chico pv-c2">{f.proveedor} todavía no tiene un contrato que corra en {sede}: no hay un antes y un durante que comparar.</p>
              ) : !ventas.con_nit ? (
                <div className="pv-alerta" data-sin-nit>
                  <Info {...IC} />
                  <div className="crece"><b>Tu ERP no trae ventas de {f.proveedor}</b> Le falta su NIT en RECABRA: sin él no se cruzan sus ventas.
                    <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={onPonerSuNit}>Poner su NIT</button></div>
                  </div>
                </div>
              ) : !conVentas ? (
                <p className="pv-chico pv-c2">Tu ERP todavía no trae ventas de {f.proveedor} de antes y de después de que tuviera su espacio (lleva desde el {fecha(ventas.desde)}).</p>
              ) : (
                <>
                  <ul className="of-barras">
                    {barras.map((b) => (
                      <li key={b.t} className={b.d ? "dest" : undefined}>
                        <div><div className="pv-chico pv-semi">{b.t}</div><div className="pv-rotulo pv-c2">del {fecha(b.r.desde)} al {fecha(b.r.hasta)}</div></div>
                        <div className="of-b"><i style={{ width: `${((b.r.por_dia ?? 0) / mx) * 100}%` }} /></div>
                        <b className="pv-num">{pesos(b.r.por_dia ?? 0)}</b>
                      </li>
                    ))}
                  </ul>
                  {ventas.rinde
                    ? <p className="pv-chico"><EtiquetaRinde /> Vende {ventas.sube_pct} % más al día desde que tiene su espacio.</p>
                    : <p className="pv-chico">Desde que tiene su espacio vende {(ventas.sube_pct ?? 0) < 0 ? `${Math.abs(ventas.sube_pct ?? 0)} % menos` : `${ventas.sube_pct ?? 0} % más`} al día en la sede, según tu ERP: no alcanza para decir que le rinde.</p>}
                  <p className="pv-rotulo pv-c2">Son sus ventas en toda la sede, según tu ERP, por día. El ERP no dice en qué mueble se vendió cada producto: por eso no se compara lo que ocupa con lo que vende en la cara. Las ventas son evidencia para negociar: nunca cambian el % contratado.</p>
                </>
              )}
            </div>
          </div>
        </section>
        <section className="pv-tarjeta" aria-labelledby="of-esp">
          <div className="pv-tarjeta-cab"><h2 id="of-esp">El espacio que se le puede ofrecer</h2></div>
          <div className="pv-tarjeta-cuerpo pv-pila">
            <div>
              <b>{f.que}</b>
              {f.ya !== null && f.pctLibre !== null && <p className="pv-chico pv-c2">Quedaría con el {f.ya + f.pctLibre} % de la cara.</p>}
            </div>
            {f.ya !== null && f.pctLibre !== null && (
              <div className="of-partes" role="img" aria-label={`${f.proveedor} ${f.ya} %, más ${f.pctLibre} % ofrecido`}>
                <div className="of-ya" style={{ width: `${f.ya}%` }}>{f.ya} %</div>
                <div className="of-oferta" style={{ width: `${f.pctLibre}%` }}>+ {f.pctLibre} %</div>
                {f.ya + f.pctLibre < 100 && <div className="of-otro" style={{ flex: 1 }}>otro</div>}
              </div>
            )}
            <div className="pv-pila-2">
              <h3 className="pv-semi">Precio de referencia</h3>
              <p className="pv-chico">{pesos(f.alMes)} al mes, a tarifa.</p>
              <ul className="of-chips" aria-label="A tarifa, según cuántos meses">
                {[3, 6, 12].map((m) => <li key={m} className="of-chip">{m} meses <b>{pesos(f.alMes * m)}</b></li>)}
              </ul>
            </div>
            <label className="av-campo">
              <span>Precio que fijas tú, al mes</span>
              <span className="of-unidad"><input className="av-entrada" inputMode="numeric" value={precio} onChange={(e) => setPrecio(e.target.value)} autoComplete="off" /><span>$</span></span>
              <span className="pv-rotulo pv-c2" style={{ fontWeight: 400 }}>La tarifa es tu precio de lista. RECABRA no sugiere precios.</span>
            </label>
            <div><button type="button" className="pv-btn pv-btn-pri" onClick={() => onVender(valor)} data-venderle>{f.pctLibre !== null ? `Venderle el ${f.pctLibre} %` : `Venderle ${f.codigo}`}</button></div>
          </div>
        </section>
      </div>
    </div>
  );
}
