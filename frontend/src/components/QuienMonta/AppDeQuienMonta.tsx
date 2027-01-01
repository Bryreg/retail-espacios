import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, Check, ChevronRight, House, Send, TriangleAlert, WifiOff } from "lucide-react";
import { describeError } from "../../api/client";
import { avisarMontaje, leerGuia, subirFoto, type Guia, type MotivoDeNoMontaje } from "../../api/guia";
import { planometriaDelEspacio, planometriaUrl } from "../../api/planograms";
import type { UnifiedFixture } from "../../types/fixtures";
import { RUTA_MONTA, type PaginaDeQuienMonta } from "../../estructura";
import { MOTIVOS_DE_NO_MONTAJE } from "../../utils/supervision";
import { destinosDeLaGuia } from "../../utils/guia";
import { CaraDeLaGuia, repisasDeLaGuia } from "../Guia/HojaDeGuia";
import MiniMapa, { describirUbicacion } from "../MiniMapa/MiniMapa";
import AvisarALaAdministracion, { TusAvisos, type EspacioParaAvisar } from "../Montaje/AvisarALaAdministracion";
import { textoDeFrentes } from "../Planogramas/reparto";
import { rutaDesdeLaEntrada } from "../../utils/rutaDesdeLaEntrada";
import "../PanelDeVentas/panel-de-ventas.css";
import "../Montaje/avisar.css";
import "../Planogramas/planogramas.css";
import "./quien-monta.css";

/**
 * La app de quien monta (etapa F9 del rediseño; MAPA §7, dibujos 17, I-8,
 * C-12 y ronda 17 dibujo 09). Con «Probar el diseño nuevo», en el celular:
 * abajo «Hoy (N) · Enviadas (N) · Avisar». **Nunca ve plata**: ni precios, ni
 * tarifas, ni contratos (lo que llega es lo mismo que ya veía en Montajes).
 *
 *   · Hoy: una tarjeta por tarea de los dos caminos («Espacio vendido» y
 *     «Planograma»), con quién o la versión, la nota si piden otra foto o hay
 *     que corregir, «Dónde» y «Así debe quedar», y «Tomar la foto».
 *   · Una tarea: «Dónde queda» con el plano, «Cómo debe quedar», «Tomar la
 *     foto» y «No se pudo». La de un espacio vendido es el formulario de
 *     montaje de siempre (con la foto, el plano y «No pude»).
 *   · Enviadas: lo que espera que quien administra lo revise, con la hora, y
 *     «Tus avisos» (ronda 17).
 *   · Avisar: los tres avisos de la ronda 17.
 *   · «Vender lo hace quien administra» (§7.7): cualquier dirección de
 *     administración.
 */

const IC = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Una tarea o una foto enviada, armada por Montajes con lo que ya lee. */
export interface TareaDeQuienMonta {
  /** «c-SEDE-PUN-01» o «p-12» (la versión del planograma). */
  id: string;
  clase: "contrato" | "planograma";
  /** «PUN-01», «GON-12 · cara A». */
  codigo: string;
  /** El mueble en el plano (para «Dónde»). */
  fixtureCode: string | null;
  /** El proveedor (espacio vendido) o «Versión N» (planograma). */
  quien: string;
  parte?: string;
  /** «Piden otra foto: …» o «Hay que corregir: …». */
  nota: string | null;
  versionId?: number;
  /** Para «Enviadas»: cuándo se mandó. */
  enviadaEn?: string | null;
  /** Guardada en este teléfono, sin mandar (sin señal). */
  sinMandar?: boolean;
}

const HORA = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Bogota" });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaLarga = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return y && m && d ? `${d} ${MESES[m - 1]} ${y}` : iso; };
function cuandoSeEnvio(iso: string | null | undefined, hoy: string): string {
  if (!iso) return "Enviada";
  const t = new Date(iso);
  const hora = Number.isNaN(t.getTime()) ? "" : HORA.format(t).replace(/\s?([ap])\.?\s?m\.?/i, " $1. m.");
  return iso.slice(0, 10) === hoy ? `Enviada hoy a las ${hora}` : `Enviada el ${fechaLarga(iso)}${hora ? `, ${hora}` : ""}`;
}

export default function AppDeQuienMonta({
  pagina, id, sede, hoy, tareas, enviadas, fixtures, paraAvisar, cargando, sinConexion, onMandarFotoDelEspacio, onNoSePudoDelEspacio, onRecargar,
  fotoEnviada = null, onFotoVista,
}: {
  /** Lo que dejó el formulario de montaje de un espacio vendido («Foto enviada»). */
  fotoEnviada?: { titulo: string; texto: string; guardada?: boolean } | null;
  onFotoVista?: () => void;
  pagina: PaginaDeQuienMonta;
  id: string | null;
  sede: string;
  hoy: string;
  tareas: TareaDeQuienMonta[];
  enviadas: TareaDeQuienMonta[];
  fixtures: UnifiedFixture[];
  paraAvisar: EspacioParaAvisar[];
  cargando: boolean;
  sinConexion: boolean;
  /** «Mandar la foto» de un espacio vendido (ronda 20, decisión 10 A): queda
   *  como «Lo monté» con su foto; sin señal, guardada en el teléfono. */
  onMandarFotoDelEspacio: (t: TareaDeQuienMonta, foto: File) => Promise<"enviada" | "guardada">;
  /** «No se pudo» de un espacio vendido: el formulario de montaje de siempre, con «No pude». */
  onNoSePudoDelEspacio: (t: TareaDeQuienMonta) => void;
  onRecargar: () => void;
}) {
  const navigate = useNavigate();
  const [vueltaAvisar, setVueltaAvisar] = useState(0);
  const [hecho, setHecho] = useState<null | { titulo: string; texto: string; guardada?: boolean }>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, [pagina, id, hecho]);
  useEffect(() => { setHecho(null); }, [pagina, id]);
  useEffect(() => { if (fotoEnviada) setHecho(fotoEnviada); }, [fotoEnviada]);
  const ir = (p: string) => navigate(p === "hoy" ? RUTA_MONTA : `${RUTA_MONTA}/${p}`);
  const tarea = id ? tareas.find((t) => t.id === id) ?? null : null;
  // «Tomar la foto» de un espacio vendido abre la cámara de una; con la foto,
  // «¿Quedó como el dibujo?» con «Mandar la foto» y «Tomar otra» (10 A).
  const camara = useRef<HTMLInputElement>(null);
  const camaraPara = useRef<TareaDeQuienMonta | null>(null);
  const [porMandar, setPorMandar] = useState<{ t: TareaDeQuienMonta; foto: File; url: string } | null>(null);
  const [mandando, setMandando] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  useEffect(() => () => { if (porMandar) URL.revokeObjectURL(porMandar.url); }, [porMandar]);
  useEffect(() => { setPorMandar(null); setErrorFoto(null); }, [pagina, id]);
  const abrirLaCamara = (t: TareaDeQuienMonta) => { camaraPara.current = t; camara.current?.click(); };
  const conLaFoto = (f: File) => {
    const t = camaraPara.current;
    if (!t) return;
    setErrorFoto(null);
    setPorMandar({ t, foto: f, url: URL.createObjectURL(f) });
  };
  const mandarLaFoto = async () => {
    if (!porMandar || mandando) return;
    setMandando(true);
    setErrorFoto(null);
    try {
      const r = await onMandarFotoDelEspacio(porMandar.t, porMandar.foto);
      setPorMandar(null);
      setHecho(r === "enviada"
        ? { titulo: "Foto enviada", texto: "Quien administra la revisa y, si falta algo, te dice qué." }
        : { titulo: "Foto guardada en el teléfono", texto: "No hay señal: se manda sola apenas vuelva. La ves en Enviadas, «Sin mandar».", guardada: true });
      onRecargar();
    } catch (e) {
      setErrorFoto(describeError(e, "No se pudo mandar la foto. Prueba de nuevo."));
    } finally {
      setMandando(false);
    }
  };

  let cuerpo: ReactNode;
  let seccion: "hoy" | "enviadas" | "avisar" | null = "hoy";
  if (porMandar && !hecho) {
    const t = porMandar.t;
    cuerpo = (
      <div className="qm-pila" data-quedo-como-el-dibujo>
        <button type="button" className="pv-enlace qm-volver" onClick={() => { setPorMandar(null); navigate(`${RUTA_MONTA}/${encodeURIComponent(t.id)}`); }}>
          <ArrowLeft size={16} aria-hidden />Volver a la tarea</button>
        <div>
          <span className="av-ins">Espacio vendido</span>
          <h1 tabIndex={-1} ref={titulo} className="qm-h1-tarea">¿Quedó como el dibujo?</h1>
          <p className="pv-c2">{t.codigo} · {t.quien}</p>
        </div>
        <figure className="qm-foto-tomada">
          <img src={porMandar.url} alt={`La foto que tomaste de ${t.codigo}`} />
          <figcaption className="pv-chico pv-c2">La foto que tomaste</figcaption>
        </figure>
        {errorFoto && <p className="pv-chico av-error" role="alert">{errorFoto}</p>}
        <button type="button" className="pv-btn pv-btn-pri qm-grande" disabled={mandando} onClick={() => void mandarLaFoto()} data-mandar-la-foto>
          <Send {...IC} />{mandando ? "Mandando…" : "Mandar la foto"}</button>
        <button type="button" className="pv-btn qm-grande" disabled={mandando} onClick={() => abrirLaCamara(t)} data-tomar-otra>
          <Camera {...IC} />Tomar otra</button>
        <p className="pv-chico pv-c2">Queda como «Lo monté», con tu foto. Sin señal, se guarda en el teléfono y se manda sola.</p>
      </div>
    );
  } else if (hecho) {
    cuerpo = (
      <div className="qm-listo" data-foto-enviada>
        <span className="av-listo" aria-hidden="true">{hecho.guardada ? <WifiOff size={24} /> : <Check size={24} strokeWidth={2} />}</span>
        <h1 tabIndex={-1} ref={titulo}>{hecho.titulo}</h1>
        <p className="pv-c2">{hecho.texto}</p>
        <button type="button" className="pv-btn pv-btn-pri qm-grande" onClick={() => { setHecho(null); onFotoVista?.(); ir("hoy"); }}>Volver a Hoy</button>
      </div>
    );
  } else if (pagina === "no") {
    seccion = null;
    cuerpo = (
      <div className="qm-listo" data-vender-lo-hace>
        <h1 tabIndex={-1} ref={titulo}>Vender lo hace quien administra</h1>
        <p className="pv-c2">Con tu cuenta ves qué armar hoy y dónde. Si un proveedor quiere un espacio, avísale a quien administra.</p>
        <button type="button" className="pv-btn pv-btn-pri qm-grande" onClick={() => ir("aviso")}>Avisar a quien administra</button>
        <button type="button" className="pv-btn qm-grande" onClick={() => ir("hoy")}>Volver a Hoy</button>
      </div>
    );
  } else if (pagina === "aviso") {
    seccion = "avisar";
    cuerpo = <AvisarALaAdministracion key={vueltaAvisar} sede={sede} espacios={paraAvisar} enLaApp onVolverAHoy={() => ir("hoy")} />;
  } else if (pagina === "enviadas") {
    seccion = "enviadas";
    const sinMandar = enviadas.filter((e) => e.sinMandar).length;
    cuerpo = (
      <>
        <div><h1 tabIndex={-1} ref={titulo}>Enviadas</h1><p className="pv-c2">Esperan que quien administra las revise.</p></div>
        {sinMandar > 0 && (
          <p className="qm-alerta" role="status"><WifiOff size={18} aria-hidden /><span><b>{sinMandar === 1 ? "1 foto sin mandar" : `${sinMandar} fotos sin mandar`}</b> Guardadas en el teléfono: se mandan al volver la señal.</span></p>
        )}
        {enviadas.length === 0 ? (
          <div className="qm-tarea qm-vacio"><Send {...IC} /><b>No hay fotos esperando</b></div>
        ) : (
          <ul className="qm-lista" aria-label="Fotos enviadas">
            {enviadas.map((e) => (
              <li key={e.id} className="qm-tarea" data-enviada={e.clase}>
                <span className="qm-fila"><span className="av-ins">{e.clase === "contrato" ? "Espacio vendido" : "Planograma"}</span>
                  {e.sinMandar && <span className="qm-punto pv-chico">Sin mandar</span>}</span>
                <b className="qm-nombre">{e.codigo}</b>
                <span className="pv-chico pv-c2">{e.sinMandar ? "Guardada en el teléfono" : cuandoSeEnvio(e.enviadaEn, hoy)}</span>
              </li>
            ))}
          </ul>
        )}
        <TusAvisos sede={sede} />
      </>
    );
  } else if (pagina === "tarea" && tarea && tarea.clase === "contrato") {
    cuerpo = <TareaDelEspacio t={tarea} fixtures={fixtures} titulo={titulo} onFoto={() => abrirLaCamara(tarea)} onNoSePudo={() => onNoSePudoDelEspacio(tarea)} />;
  } else if ((pagina === "tarea" || pagina === "no-se-pudo") && tarea && tarea.clase === "planograma") {
    cuerpo = pagina === "tarea"
      ? <TareaDelPlanograma t={tarea} fixtures={fixtures} titulo={titulo} onListo={(h) => { setHecho(h); onRecargar(); }} />
      : <NoSePudo t={tarea} titulo={titulo} onListo={(h) => { setHecho(h); onRecargar(); }} />;
  } else if ((pagina === "tarea" || pagina === "no-se-pudo") && !tarea && !cargando) {
    cuerpo = (
      <div className="qm-listo">
        <h1 tabIndex={-1} ref={titulo}>Esa tarea ya no está</h1>
        <p className="pv-c2">Ya se armó o la cambió quien administra.</p>
        <button type="button" className="pv-btn pv-btn-pri qm-grande" onClick={() => ir("hoy")}>Volver a Hoy</button>
      </div>
    );
  } else {
    cuerpo = (
      <>
        <div>
          <h1 tabIndex={-1} ref={titulo} data-hoy-armas>{cargando ? "Buscando lo de hoy…" : `Hoy armas ${tareas.length === 1 ? "1 cosa" : `${tareas.length} cosas`}`}</h1>
          <p className="pv-c2">{fechaLarga(hoy)}, en {sede}</p>
        </div>
        {sinConexion && (
          <p className="qm-alerta" role="status"><WifiOff size={18} aria-hidden /><span><b>Sin señal.</b> Puedes seguir: las fotos de los espacios vendidos se guardan en el teléfono y se mandan solas al volver la señal.</span></p>
        )}
        {!cargando && tareas.length === 0 ? (
          <div className="qm-tarea qm-vacio" data-nada-por-armar><Check {...IC} /><b>Nada por armar hoy</b><span className="pv-chico pv-c2">Cuando te llegue un armado, aparece aquí.</span></div>
        ) : (
          <ul className="qm-lista" aria-label="Lo de hoy">
            {tareas.map((t) => (
              <li key={t.id} className="qm-tarea" data-tarea={t.clase} data-tarea-id={t.id}>
                <span className="av-ins">{t.clase === "contrato" ? "Espacio vendido" : "Planograma"}</span>
                <button type="button" className="qm-titulo" onClick={() => abrir(t)}>{t.codigo}<ChevronRight {...IC} /></button>
                <p className="pv-chico pv-c2">{t.quien}{t.parte ? ` · ${t.parte}` : ""}{t.nota ? <>. <b className="qm-nota">{t.nota}</b></> : null}</p>
                <Donde t={t} fixtures={fixtures} />
                <button type="button" className="qm-prev" onClick={() => abrir(t)} aria-label={`Ver grande cómo debe quedar ${t.codigo}`}>
                  <AsiDebeQuedar t={t} chica />
                  <span className="pv-chico pv-c2">Así debe quedar. Tócalo para verlo grande.</span>
                </button>
                <button type="button" className="pv-btn pv-btn-pri qm-grande" onClick={() => (t.clase === "contrato" ? abrirLaCamara(t) : abrir(t))} data-tomar-la-foto>
                  <Camera {...IC} />Tomar la foto</button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  function abrir(t: TareaDeQuienMonta) {
    navigate(`${RUTA_MONTA}/${encodeURIComponent(t.id)}`);
  }
  // «No se pudo» de un espacio vendido: el formulario de siempre, con «No pude».
  useEffect(() => {
    if (!tarea || tarea.clase !== "contrato") return;
    if (pagina === "no-se-pudo") onNoSePudoDelEspacio(tarea);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagina, tarea?.id]);

  return (
    <div className="pv qm" data-app-de-quien-monta data-seccion={seccion ?? "no"}>
      <main className="qm-cuerpo">{cuerpo}</main>
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden data-foto-del-espacio
        onChange={(e) => { const f = e.target.files?.[0]; if (f) conLaFoto(f); e.target.value = ""; }} />
      <nav className="qm-nav" aria-label="Secciones">
        <button type="button" aria-current={seccion === "hoy" ? "page" : undefined} onClick={() => ir("hoy")} data-seccion-hoy>
          <House {...IC} /><span>Hoy{tareas.length ? ` (${tareas.length})` : ""}</span></button>
        <button type="button" aria-current={seccion === "enviadas" ? "page" : undefined} onClick={() => ir("enviadas")} data-seccion-enviadas>
          <Send {...IC} /><span>Enviadas{enviadas.length ? ` (${enviadas.length})` : ""}</span></button>
        <button type="button" aria-current={seccion === "avisar" ? "page" : undefined} data-abrir-avisar
          onClick={() => { setVueltaAvisar((v) => v + 1); setHecho(null); onFotoVista?.(); ir("aviso"); }}>
          <TriangleAlert {...IC} /><span>Avisar</span></button>
      </nav>
    </div>
  );
}

/** «Dónde:» en palabras (lo que dice el formulario de montaje). */
function Donde({ t, fixtures }: { t: TareaDeQuienMonta; fixtures: UnifiedFixture[] }) {
  const texto = t.fixtureCode ? describirUbicacion(fixtures, t.fixtureCode) : null;
  if (!texto) return null;
  return <p className="pv-chico"><b className="pv-semi">Dónde:</b> {texto}.</p>;
}

/** «Así debe quedar»: la planometría del espacio vendido o la guía del planograma. */
function AsiDebeQuedar({ t, chica = false }: { t: TareaDeQuienMonta; chica?: boolean }) {
  const [img, setImg] = useState<string | null | undefined>(undefined);
  const [guia, setGuia] = useState<Guia | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    if (t.clase === "contrato") {
      const code = t.id.replace(/^c-/, "");
      planometriaDelEspacio(code).then((p) => { if (vivo) setImg(p && (p.content_type ?? "").startsWith("image/") ? planometriaUrl(p.id) : null); })
        .catch(() => { if (vivo) setImg(null); });
    } else if (t.versionId !== undefined) {
      leerGuia(t.versionId).then((g) => { if (vivo) setGuia(g); }).catch(() => { if (vivo) setGuia(null); });
    }
    return () => { vivo = false; };
  }, [t.id, t.clase, t.versionId]);
  const cls = chica ? "qm-asi qm-asi-chica" : "qm-asi";
  if (t.clase === "contrato") {
    if (img === undefined) return <span className={cls} aria-hidden="true" />;
    return img ? <span className={cls}><img src={img} alt="" /></span> : <span className={`${cls} qm-asi-sin`}>Sin dibujo todavía</span>;
  }
  if (!guia) return <span className={cls} aria-hidden="true" />;
  const repisas = repisasDeLaGuia(guia);
  return <span className={cls}><CaraDeLaGuia guia={guia} destinos={destinosDeLaGuia(guia, repisas)} repisas={repisas} /></span>;
}

/** El lado de la cara que dice el código de la tarea («GON-09·A», «GON-09 · cara B», «GON-09-B»), o null. */
export function caraDeLaTarea(codigo: string): "A" | "B" | null {
  const m = /(?:·|-|\s)\s*(?:cara |lado )?([AB])$/i.exec(codigo.trim());
  return m ? (m[1].toUpperCase() as "A" | "B") : null;
}

/** «Dónde queda» (ronda 20, decisión 11 A; §7.2): el camino desde la entrada
 *  hasta el mueble, punteado y con su flecha, y la frase que lo dice. Sin ruta
 *  (el mueble no está en el plano, o no hay por dónde), el plano chico de
 *  siempre con «Dónde:». */
function DondeQueda({ t, fixtures }: { t: TareaDeQuienMonta; fixtures: UnifiedFixture[] }) {
  const ruta = useMemo(() => (t.fixtureCode ? rutaDesdeLaEntrada(fixtures, t.fixtureCode, caraDeLaTarea(t.codigo)) : null), [fixtures, t.fixtureCode, t.codigo]);
  const texto = t.fixtureCode ? describirUbicacion(fixtures, t.fixtureCode) : null;
  return (
    <section className="qm-seccion" data-donde-queda>
      <h2>Dónde queda</h2>
      {ruta ? <p className="pv-chico" data-frase-de-la-ruta>{ruta.frase}</p> : texto && <p className="pv-chico">{texto}.</p>}
      {t.fixtureCode && <div className="qm-mapa"><MiniMapa fixtures={fixtures} targetCode={t.fixtureCode} altoMax={260} ruta={ruta?.puntos} /></div>}
    </section>
  );
}

/** Una tarea de un espacio vendido (ronda 20, decisión 10 A; §7.2): dónde
 *  queda, cómo debe quedar, «Tomar la foto» (la cámara, después confirmar) y
 *  «No se pudo» (el formulario de siempre, con «No pude»). */
function TareaDelEspacio({ t, fixtures, titulo, onFoto, onNoSePudo }: {
  t: TareaDeQuienMonta; fixtures: UnifiedFixture[]; titulo: React.RefObject<HTMLHeadingElement>;
  onFoto: () => void; onNoSePudo: () => void;
}) {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" className="pv-enlace qm-volver" onClick={() => navigate(RUTA_MONTA)}><ArrowLeft size={16} aria-hidden />Volver a Hoy</button>
      <div>
        <span className="av-ins">Espacio vendido</span>
        <h1 tabIndex={-1} ref={titulo} className="qm-h1-tarea">{t.codigo}</h1>
        <p className="pv-c2">{t.quien}{t.parte ? ` · ${t.parte}` : ""}{t.nota ? <>. <b className="qm-nota">{t.nota}</b></> : null}</p>
      </div>
      <DondeQueda t={t} fixtures={fixtures} />
      <section className="qm-seccion" data-como-debe-quedar>
        <h2>Cómo debe quedar</h2>
        <AsiDebeQuedar t={t} />
      </section>
      <button type="button" className="pv-btn pv-btn-pri qm-grande" onClick={onFoto} data-tomar-la-foto>
        <Camera {...IC} />Tomar la foto</button>
      <button type="button" className="pv-btn qm-grande" onClick={onNoSePudo} data-no-se-pudo>No se pudo</button>
    </>
  );
}

/** Una tarea de planograma (§7.2): dónde queda, cómo debe quedar, la foto y «No se pudo». */
function TareaDelPlanograma({ t, fixtures, titulo, onListo }: {
  t: TareaDeQuienMonta; fixtures: UnifiedFixture[]; titulo: React.RefObject<HTMLHeadingElement>;
  onListo: (h: { titulo: string; texto: string }) => void;
}) {
  const navigate = useNavigate();
  const [guia, setGuia] = useState<Guia | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (t.versionId === undefined) return;
    let vivo = true;
    leerGuia(t.versionId).then((g) => { if (vivo) setGuia(g); }).catch(() => { if (vivo) setGuia(null); });
    return () => { vivo = false; };
  }, [t.versionId]);
  const repisas = useMemo(() => (guia ? repisasDeLaGuia(guia) : []), [guia]);
  const destinos = useMemo(() => (guia ? destinosDeLaGuia(guia, repisas) : []), [guia, repisas]);
  const mandar = async (f: File) => {
    if (t.versionId === undefined) return;
    setEnviando(true);
    setError(null);
    try {
      await subirFoto(f, t.versionId);
      await avisarMontaje({ estado: "montada" }, t.versionId);
      onListo({ titulo: "Foto enviada", texto: "Quien administra la revisa y, si falta algo, te dice qué." });
    } catch (e) {
      setError(describeError(e, "No se pudo mandar la foto. Busca señal y prueba de nuevo."));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <>
      <button type="button" className="pv-enlace qm-volver" onClick={() => navigate(RUTA_MONTA)}><ArrowLeft size={16} aria-hidden />Volver a Hoy</button>
      <div>
        <span className="av-ins">Planograma</span>
        <h1 tabIndex={-1} ref={titulo} className="qm-h1-tarea">{t.codigo}</h1>
        <p className="pv-c2">{t.quien}{t.nota ? <>. <b className="qm-nota">{t.nota}</b></> : null}</p>
      </div>
      <DondeQueda t={t} fixtures={fixtures} />
      <section className="qm-seccion" data-como-debe-quedar>
        <h2>Cómo debe quedar</h2>
        {guia === null ? <p className="pv-chico pv-c2">Buscando la guía…</p> : (
          <div className="qm-guia">
            <div className="qm-asi"><CaraDeLaGuia guia={guia} destinos={destinos} repisas={repisas} /></div>
            <ol className="qm-productos">
              {destinos.map((d) => (
                <li key={d.destino_id}><span className={`pg-nro pg-nro-${d.color}`}>{d.numero}</span>
                  <span>{d.nombre}, {textoDeFrentes(d.pb)} {textoDeFrentes(d.pb) === "1" ? "frente" : "frentes"} por entrepaño</span></li>
              ))}
            </ol>
          </div>
        )}
      </section>
      {error && <p className="pv-chico av-error" role="alert">{error}</p>}
      <input ref={archivo} type="file" accept="image/*" capture="environment" hidden data-foto-del-planograma
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void mandar(f); e.target.value = ""; }} />
      <button type="button" className="pv-btn pv-btn-pri qm-grande" disabled={enviando} onClick={() => archivo.current?.click()} data-tomar-la-foto>
        <Camera {...IC} />{enviando ? "Mandando…" : "Tomar la foto"}</button>
      <button type="button" className="pv-btn qm-grande" onClick={() => navigate(`${RUTA_MONTA}/${encodeURIComponent(t.id)}/no-se-pudo`)} data-no-se-pudo>No se pudo</button>
    </>
  );
}

/** «No se pudo armar la …» (§7.9): el motivo y una nota; le llega a quien administra. */
function NoSePudo({ t, titulo, onListo }: { t: TareaDeQuienMonta; titulo: React.RefObject<HTMLHeadingElement>; onListo: (h: { titulo: string; texto: string }) => void }) {
  const navigate = useNavigate();
  const [motivo, setMotivo] = useState<MotivoDeNoMontaje | null>(null);
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const avisar = async () => {
    if (!motivo || t.versionId === undefined) return;
    setEnviando(true);
    setError(null);
    try {
      await avisarMontaje({ estado: "no_se_pudo", motivo, nota: nota.trim() || null }, t.versionId);
      onListo({ titulo: "Avisaste que no se pudo", texto: "Le llegó a quien administra, en su panel." });
    } catch (e) {
      setError(describeError(e, "No se pudo mandar el aviso. Prueba de nuevo."));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <form className="av-form" onSubmit={(e) => { e.preventDefault(); void avisar(); }} data-no-se-pudo-armar>
      <button type="button" className="pv-enlace qm-volver" onClick={() => navigate(`${RUTA_MONTA}/${encodeURIComponent(t.id)}`)}><ArrowLeft size={16} aria-hidden />Volver a la tarea</button>
      <h1 tabIndex={-1} ref={titulo}>No se pudo armar {t.codigo}</h1>
      <fieldset className="av-radios">
        <legend className="av-leyenda">¿Por qué?</legend>
        {MOTIVOS_DE_NO_MONTAJE.map((m) => (
          <label key={m.id} className="av-radio" data-marcada={motivo === m.id || undefined}>
            <input type="radio" name="motivo" checked={motivo === m.id} onChange={() => setMotivo(m.id)} />{m.texto}
          </label>
        ))}
      </fieldset>
      <label className="av-campo">Nota (opcional)
        <textarea className="av-entrada" rows={2} value={nota} maxLength={500} onChange={(e) => setNota(e.target.value)} placeholder="Lo que quieras que sepa quien administra…" name="nota" /></label>
      {error && <p className="pv-chico av-error" role="alert">{error}</p>}
      <button type="submit" className="pv-btn pv-btn-pri qm-grande" disabled={!motivo || enviando} title={motivo ? undefined : "Elige por qué."}>Avisar que no se pudo</button>
    </form>
  );
}
