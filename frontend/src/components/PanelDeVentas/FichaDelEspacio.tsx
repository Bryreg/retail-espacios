import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CircleCheck, MapPin, Plus, Repeat } from "lucide-react";
import { getHistorialDelEspacio, getSpaceByCode, type ContratoDelHistorial } from "../../api/spaces";
import { bitacoraDe } from "../../api/fichaDelContrato";
import { esDeLaCara } from "../../utils/lineaDeTiempo";
import { ArchivosDeEspacios } from "./FichaDelContrato";
import { contratosDelEspacio, ejeDeLaLinea, motivosDeLaBitacora, type ApartadoDelEspacio } from "./paginas";
import { fecha, pesos, plural } from "./ventas";
import "./panel-de-ventas.css";
import "./ficha-del-contrato.css";
import "./paginas-del-panel.css";

/**
 * La ficha del espacio (etapa 5 D; MAPA §2.5, ronda 12): una página de Vender,
 * `/vender/espacio/SEDE-PUN-03`. Se llega desde «Ver en el plano» de la ficha
 * del contrato y desde el historial de contratos. «← Vender» o Esc vuelven a
 * Vender.
 *
 * Su línea de tiempo, sus contratos (vivos y viejos, de `GET
 * /spaces/by-code/{code}/historial`) y sus archivos (los mismos de la pestaña
 * «Archivos» de la ficha del contrato).
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface DatosDeLaFichaDelEspacio {
  /** El código completo (`EJEMPLO-PUN-03`). */
  codigo: string;
  /** Como se lee («PUN-03», «GON-02·A»). */
  nombre: string;
  tipo: string;
  hoy: string;
  /** La tarifa al mes de ese espacio, o null si no tiene. */
  tarifa: number | null;
  /** Un apartado vivo de ese espacio (las reservas no son contratos). */
  apartado: ApartadoDelEspacio | null;
  /** ¿Está en el plano? Sin mueble no se vende ni se ve en el plano. */
  enElPlano: boolean;
  acciones: {
    volver: () => void;
    vender: () => void;
    renovar: () => void;
    verEnElPlano: () => void;
    abrirFicha: (clave: string) => void;
  };
}

export default function FichaDelEspacio({ datos }: { datos: DatosDeLaFichaDelEspacio }) {
  const { codigo, hoy, acciones } = datos;
  const [historial, setHistorial] = useState<ContratoDelHistorial[] | null>(null);
  const [motivos, setMotivos] = useState<Map<number, string>>(new Map());
  const [spaceId, setSpaceId] = useState<number | null | undefined>(undefined);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    setHistorial(null); setError(false);
    Promise.all([getHistorialDelEspacio(codigo), getSpaceByCode(codigo)])
      .then(async ([h, s]) => {
        const propios = h.filter((x) => esDeLaCara(x.espacio, codigo));
        const cancelados = propios.filter((x) => x.estado === "cancelado").map((x) => x.lease_id);
        const b = await bitacoraDe("contrato", cancelados).catch(() => []);
        if (!vivo) return;
        setHistorial(propios); setSpaceId(s?.id ?? null); setMotivos(motivosDeLaBitacora(b));
      })
      .catch(() => { if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [codigo]);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (historial) titulo.current?.focus(); }, [historial]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(".pv-velo")) return;
      acciones.volver();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [acciones]);

  const filas = useMemo(() => (historial ? contratosDelEspacio(historial, codigo, hoy, datos.apartado, motivos) : []), [historial, codigo, hoy, datos.apartado, motivos]);
  const eje = useMemo(() => ejeDeLaLinea(hoy), [hoy]);
  const [avisos, setAvisos] = useState<{ id: number; texto: string }[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 8_000);
  }, []);

  const volver = (
    <button type="button" className="pv-enlace pd-volver" onClick={acciones.volver} data-volver-a-vender><ArrowLeft {...IC} /> Vender</button>
  );
  if (error) {
    return <div className="pv pd" data-ficha-del-espacio={codigo}>{volver}<h1 className="fc-titulo">No se pudo abrir el espacio</h1><p className="pv-c2">Prueba de nuevo en un momento.</p></div>;
  }
  if (!historial) return <div className="pv pd" data-ficha-del-espacio={codigo}>{volver}<p className="pv-c2" role="status">Abriendo el espacio…</p></div>;

  const vigente = filas.find((f) => f.propio && f.estado === "vigente");
  const enParte = !vigente && filas.some((f) => !f.propio && f.estado === "vigente");
  const insignia = vigente ? "vendido" : datos.apartado ? "apartado" : "libre";
  const textoInsignia = vigente ? "Vendido" : datos.apartado ? "Apartado" : enParte ? "Vendido en parte" : "Libre";
  const libera = vigente?.hasta ? `Se libera el ${fecha(masUnDia(vigente.hasta))}` : datos.apartado ? `Apartado hasta el ${fecha(datos.apartado.caduca)}` : null;
  const venceEn = vigente?.hasta ? (Date.parse(vigente.hasta) - Date.parse(hoy)) / 86_400_000 : null;
  const puedeVender = datos.enElPlano && !vigente && !datos.apartado && !filas.some((f) => f.propio && f.estado === "proximo");
  const puedeRenovar = datos.enElPlano && venceEn !== null && venceEn <= 30;

  return (
    <div className="pv pd" data-ficha-del-espacio={codigo}>
      <div className="pd-ficha-cab">
        <div>
          {volver}
          <h1 className="fc-titulo" tabIndex={-1} ref={titulo}>{datos.nombre}</h1>
          <div className="pv-fila fc-sub">
            <span className="pv-cod">{datos.tipo}</span>
            <span className={`fc-ins fc-ins-${insignia}`} data-estado-del-espacio><i aria-hidden="true" />{textoInsignia}</span>
            {libera && <span className="pv-chico pv-c2">{libera}</span>}
          </div>
        </div>
        <div className="fc-barra">
          {puedeVender && <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" onClick={acciones.vender} data-accion="vender"><Plus {...IC} /> Vender</button>}
          {puedeRenovar && <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" onClick={acciones.renovar} data-accion="renovar"><Repeat {...IC} /> Renovar</button>}
          <button type="button" className="pv-btn pv-btn-chico" onClick={acciones.verEnElPlano} disabled={!datos.enElPlano} title={datos.enElPlano ? undefined : "Ese espacio no está en el plano."} data-accion="ver-en-el-plano"><MapPin {...IC} /> Ver en el plano</button>
        </div>
      </div>

      <div className="pv-tarjeta">
        <dl className="pd-resumen">
          <div><dt>Tipo</dt><dd>{datos.tipo || "—"}</dd></div>
          <div><dt>Código</dt><dd>{datos.nombre}</dd></div>
          <div><dt>Tarifa</dt><dd>{datos.tarifa ? `${pesos(datos.tarifa)} al mes` : "Sin tarifa"}</dd></div>
          <div><dt>Contratos</dt><dd>{plural(filas.filter((f) => f.tipo === "contrato").length, "en total", "en total")}</dd></div>
        </dl>
        <section className="pd-bloque" aria-labelledby="pd-lt">
          <h2 id="pd-lt">Línea de tiempo</h2>
          <div className="pd-pista" role="img" aria-label={filas.length ? filas.map((f) => `${f.barra}: del ${fecha(f.desde)} al ${fecha(f.hastaBarra)}`).join("; ") : "Sin contratos en estas fechas"}>
            {eje.rayas.map((r) => <i key={r} className="raya" style={{ left: `${eje.x(r)}%` }} />)}
            {filas.filter((f) => f.desde && f.hastaBarra && f.hastaBarra >= eje.desde && f.desde <= eje.hasta).map((f) => (
              <span key={f.clave} className={`pd-barra ${f.clase}`} style={{ left: `${eje.x(f.desde)}%`, width: `${Math.max(0.8, eje.x(f.hastaBarra) - eje.x(f.desde))}%` }}
                title={`${f.barra}: del ${fecha(f.desde)} al ${fecha(f.hastaBarra)}`}><span>{f.barra}</span></span>
            ))}
            <b className="hoy" style={{ left: `${eje.x(hoy)}%` }} />
          </div>
          <div className="pd-eje" aria-hidden="true">
            {eje.rayas.filter((r) => Math.abs(eje.x(r) - eje.x(hoy)) > 6).map((r) => <span key={r} style={{ left: `${eje.x(r)}%` }}>{eje.mes(r)}</span>)}
            <span className="pd-eje-hoy" style={{ left: `${eje.x(hoy)}%` }}>hoy</span>
          </div>
        </section>
        <section className="pd-bloque" aria-labelledby="pd-ce">
          <h2 id="pd-ce">Contratos de este espacio</h2>
          {filas.length === 0 ? <p className="pv-chico pv-c2">Este espacio todavía no tuvo contratos.</p> : (
            <ul className="pd-lineas" data-contratos-del-espacio>
              {filas.map((f) => (
                <li key={f.clave} data-contrato={f.clave}>
                  <div className="crece"><b className="pv-medio">{f.proveedor}</b>
                    <div className="pv-chico pv-c2">{fecha(f.desde)} – {fecha(f.hasta)}{f.parte ? ` · ${f.parte}` : ""}{f.motivo ? ` · ${f.motivo}` : ""}</div></div>
                  <span className="pv-num pv-medio">{f.alMes !== null ? pesos(f.alMes) : ""}</span>
                  <span className="pv-chico">{f.texto}</span>
                  {f.ficha && <button type="button" className="pv-enlace" onClick={() => acciones.abrirFicha(f.ficha!)} data-ver-la-ficha>Ver la ficha</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="pd-bloque" aria-labelledby="pd-ar">
          <h2 id="pd-ar">Archivos</h2>
          {spaceId === undefined ? <p className="pv-chico pv-c2" role="status">Leyendo los archivos…</p>
            : spaceId === null ? <p className="pv-chico pv-c2">Todavía no hay archivos: este espacio nunca tuvo un contrato.</p>
            : <ArchivosDeEspacios espacios={[{ spaceId, nombre: datos.nombre }]} avisar={avisar} vacio="Todavía no hay archivos de este espacio." />}
        </section>
      </div>

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => <div key={a.id} className="pv-aviso" role="status"><CircleCheck {...IC} /><span className="crece">{a.texto}</span></div>)}
      </div>
    </div>
  );
}

function masUnDia(iso: string): string {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
