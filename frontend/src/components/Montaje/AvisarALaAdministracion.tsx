import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Camera, Check, ChevronRight, MapPin, Send, TriangleAlert, User } from "lucide-react";
import { describeError } from "../../api/client";
import {
  QUE_EN_EL_ESPACIO, QUE_EN_EL_PLANO, TIPO_DEL_AVISO, mandarElAviso, misAvisos,
  type AvisoMio, type QueEnElEspacio, type QueEnElPlano, type TipoDeAviso,
} from "../../api/avisosDeQuienMonta";
import { fechaCorta } from "./fechaDelAviso";
import "../PanelDeVentas/panel-de-ventas.css";
import "./avisar.css";

/**
 * «Avisar» de quien monta (ronda 17, MAPA §19.2 y dibujos 05 a 09): lo que vio
 * en la tienda y no es de una tarea suya. Tres clases, ninguna con plata:
 * «Un proveedor quiere un espacio», «Algo pasa en un espacio libre» y «El plano
 * no coincide con la tienda». Le llega a quien administra SÓLO en su panel (sin
 * correo). «Tus avisos» dice qué hizo quien administra con cada uno.
 *
 * Sólo con «Probar el diseño nuevo»: se abre desde Montajes.
 */

const IC = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface EspacioParaAvisar {
  /** El código completo, `SEDE-GON-03-B`. */
  codigo: string;
  /** Como se lee: «GON-03·B». */
  nombre: string;
  /** Se vende (para «quiere» y «puesto»). */
  seVende: boolean;
}

type Vista = { v: "elegir" } | { v: TipoDeAviso } | { v: "enviado"; tipo: TipoDeAviso } | { v: "mios" };

export default function AvisarALaAdministracion({ sede, espacios, inicial = "elegir", onVolverAHoy, enLaApp = false }: {
  sede: string;
  espacios: EspacioParaAvisar[];
  inicial?: "elegir" | "mios";
  onVolverAHoy: () => void;
  /** En la app de quien monta (etapa F9, MAPA §7.5): «Volver a Hoy» y «No se pudo». */
  enLaApp?: boolean;
}) {
  const [vista, setVista] = useState<Vista>({ v: inicial });
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, [vista]);
  const vendibles = useMemo(() => espacios.filter((e) => e.seVende), [espacios]);

  return (
    <div className="pv av-monta" data-avisar>
      {vista.v === "elegir" && (
        <>
          <div>
            <h2 tabIndex={-1} ref={titulo}>¿Qué quieres avisar?</h2>
            <p className="pv-c2">Le llega a quien administra. Tú avisas; lo demás lo decide quien administra.</p>
          </div>
          <nav className="av-opciones" aria-label="Qué quieres avisar">
            <Opcion icono={<User {...IC} />} titulo={TIPO_DEL_AVISO.quiere} texto="Te pidió un espacio, o lo dijo su mercaderista." onClick={() => setVista({ v: "quiere" })} />
            <Opcion icono={<TriangleAlert {...IC} />} titulo={TIPO_DEL_AVISO.puesto} texto="Tiene producto de alguien, está dañado o lo usa la tienda." onClick={() => setVista({ v: "puesto" })} />
            <Opcion icono={<MapPin {...IC} />} titulo={TIPO_DEL_AVISO.plano} texto="Falta un mueble, sobra uno o el código no es el del plano." onClick={() => setVista({ v: "plano" })} />
          </nav>
          <p className="pv-chico pv-c2">{enLaApp
            ? "¿Es de algo que te tocaba armar? Ábrelo en «Hoy» y toca «No se pudo»."
            : "¿Es de algo que te tocaba armar? Ábrelo en «Montajes» y toca «Registrar montaje» → «No pude»."}</p>
          <button type="button" className="pv-enlace" onClick={() => setVista({ v: "mios" })} data-ver-mis-avisos>Ver mis avisos</button>
        </>
      )}
      {(vista.v === "quiere" || vista.v === "puesto" || vista.v === "plano") && (
        <Formulario key={vista.v} tipo={vista.v} sede={sede} espacios={vista.v === "plano" ? espacios : vendibles} titulo={titulo}
          onOtro={() => setVista({ v: "elegir" })} onEnviado={() => setVista({ v: "enviado", tipo: vista.v as TipoDeAviso })} />
      )}
      {vista.v === "enviado" && (
        <div className="av-enviado" data-aviso-enviado>
          <span className="av-listo" aria-hidden="true"><Check size={24} strokeWidth={2} /></span>
          <h2 tabIndex={-1} ref={titulo}>Aviso enviado</h2>
          <p className="pv-c2">
            {vista.tipo === "plano"
              ? "Le llegó a quien administra, en «Datos por corregir» de su Panel de ventas. Si hay que cambiar el plano, lo cambia ahí."
              : "Le llegó a quien administra, en su Panel de ventas. En «Tus avisos» ves qué pasó con tu aviso."}
          </p>
          <button type="button" className="pv-btn pv-btn-pri av-ancho" onClick={onVolverAHoy}>{enLaApp ? "Volver a Hoy" : "Volver a Montajes"}</button>
          <button type="button" className="pv-btn av-ancho" onClick={() => setVista({ v: "mios" })}>Ver mis avisos</button>
        </div>
      )}
      {vista.v === "mios" && <TusAvisos sede={sede} titulo={titulo} onOtro={() => setVista({ v: "elegir" })} />}
    </div>
  );
}

function Opcion({ icono, titulo, texto, onClick }: { icono: ReactNode; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button type="button" className="av-opcion" onClick={onClick} data-opcion={titulo}>
      <span className="av-opcion-ic">{icono}</span>
      <span className="crece"><span className="pv-semi av-opcion-tit">{titulo}</span><span className="pv-chico pv-c2">{texto}</span></span>
      <ChevronRight {...IC} />
    </button>
  );
}

function Formulario({ tipo, sede, espacios, titulo, onOtro, onEnviado }: {
  tipo: TipoDeAviso; sede: string; espacios: EspacioParaAvisar[];
  titulo: React.RefObject<HTMLHeadingElement>; onOtro: () => void; onEnviado: () => void;
}) {
  const [espacio, setEspacio] = useState(espacios[0]?.codigo ?? "");
  const [que, setQue] = useState<string>(tipo === "puesto" ? "producto" : tipo === "plano" ? "falta" : "");
  const [proveedor, setProveedor] = useState("");
  const [nota, setNota] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  const subtitulo = tipo === "quiere" ? "Tú avisas; vender lo hace quien administra."
    : tipo === "puesto" ? "Tú avisas; quien administra decide qué hacer." : "Tú avisas; el plano lo cambia quien administra.";
  const opciones: [string, string][] = tipo === "puesto" ? Object.entries(QUE_EN_EL_ESPACIO) as [QueEnElEspacio, string][]
    : tipo === "plano" ? Object.entries(QUE_EN_EL_PLANO) as [QueEnElPlano, string][] : [];
  const falta = !espacio ? "Elige el espacio." : tipo === "quiere" && !proveedor.trim() ? "Escribe quién lo quiere." : "";

  const enviar = async () => {
    if (falta) { setError(falta); return; }
    setEnviando(true);
    setError("");
    try {
      await mandarElAviso({ sede, tipo, espacio, que: que || null, proveedor: proveedor.trim() || null, nota: nota.trim() || null, foto });
      onEnviado();
    } catch (e) {
      setError(describeError(e, "No se pudo mandar el aviso. Busca señal y vuelve a intentarlo: lo que escribiste sigue aquí."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="av-form" onSubmit={(e) => { e.preventDefault(); void enviar(); }} data-formulario-aviso={tipo}>
      <button type="button" className="pv-enlace av-otro" onClick={onOtro}><ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Otro aviso</button>
      <div>
        <h2 tabIndex={-1} ref={titulo}>{TIPO_DEL_AVISO[tipo]}</h2>
        <p className="pv-c2">{subtitulo}</p>
      </div>
      {tipo === "plano" && <Opciones nombre="que" leyenda="¿Qué pasa?" opciones={opciones} valor={que} onCambio={setQue} />}
      <label className="av-campo">
        <span>{tipo === "plano" ? "¿Cerca de qué?" : "¿Qué espacio?"}</span>
        <select className="av-entrada" value={espacio} onChange={(e) => setEspacio(e.target.value)} name="espacio">
          {espacios.map((e) => <option key={e.codigo} value={e.codigo}>{e.nombre}</option>)}
        </select>
      </label>
      {tipo === "puesto" && <Opciones nombre="que" leyenda="¿Qué pasa?" opciones={opciones} valor={que} onCambio={setQue} />}
      {tipo === "quiere" && (
        <label className="av-campo">
          <span>¿Quién lo quiere?</span>
          <input className="av-entrada" value={proveedor} onChange={(e) => setProveedor(e.target.value)} name="proveedor" autoComplete="off" maxLength={120} />
        </label>
      )}
      {tipo === "puesto" && que === "producto" && (
        <label className="av-campo">
          <span>¿De quién es el producto? (opcional)</span>
          <input className="av-entrada" value={proveedor} onChange={(e) => setProveedor(e.target.value)} name="proveedor" autoComplete="off" maxLength={120} />
        </label>
      )}
      <label className="av-campo">
        <span>Nota (opcional)</span>
        <textarea className="av-entrada" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} name="nota" maxLength={500} />
      </label>
      {tipo !== "quiere" && (
        <div className="av-foto">
          <Camera {...IC} />
          <div className="crece">
            <b className="pv-medio">{foto ? "Foto tomada" : "Tomar una foto (opcional)"}</b>
            <div className="pv-chico pv-c2">Ayuda a quien administra a decidir.</div>
          </div>
          <button type="button" className="pv-btn pv-btn-chico" onClick={() => archivo.current?.click()}>{foto ? "Otra" : "Tomar la foto"}</button>
          <input ref={archivo} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setFoto(e.target.files?.[0] ?? null)} data-foto-del-aviso />
        </div>
      )}
      {error && <p className="pv-chico av-error" role="alert">{error}</p>}
      <button type="submit" className="pv-btn pv-btn-pri av-ancho av-grande" disabled={enviando}>
        <Send size={18} strokeWidth={1.75} aria-hidden /> {enviando ? "Enviando…" : "Enviar el aviso"}
      </button>
    </form>
  );
}

function Opciones({ nombre, leyenda, opciones, valor, onCambio }: {
  nombre: string; leyenda: string; opciones: [string, string][]; valor: string; onCambio: (v: string) => void;
}) {
  return (
    <fieldset className="av-radios">
      <legend className="av-leyenda">{leyenda}</legend>
      {opciones.map(([k, t]) => (
        <label key={k} className="av-radio" data-marcada={valor === k || undefined}>
          <input type="radio" name={nombre} value={k} checked={valor === k} onChange={() => onCambio(k)} />
          <span>{t}</span>
        </label>
      ))}
    </fieldset>
  );
}

const QUE_DEL_MIO = (a: AvisoMio) => (a.tipo === "quiere" ? TIPO_DEL_AVISO.quiere
  : a.tipo === "puesto" ? QUE_EN_EL_ESPACIO[a.que as QueEnElEspacio] ?? TIPO_DEL_AVISO.puesto
  : QUE_EN_EL_PLANO[a.que as QueEnElPlano] ?? TIPO_DEL_AVISO.plano);

/** El título de un aviso, como lo escribió quien monta. */
export function tituloDelAviso(a: { tipo: TipoDeAviso; que: string | null; proveedor: string | null }, espacio: string): string {
  if (a.tipo === "quiere") return `${a.proveedor || "Un proveedor"} quiere ${espacio}`;
  if (a.tipo === "plano") return `${QUE_EN_EL_PLANO[a.que as QueEnElPlano] ?? "El plano no coincide"}, cerca de ${espacio}`;
  if (a.que === "producto") return `Hay producto${a.proveedor ? ` de ${a.proveedor}` : ""} en ${espacio}`;
  if (a.que === "danado") return `${espacio} está dañado`;
  return `La tienda está usando ${espacio}`;
}

export function TusAvisos({ sede, titulo, onOtro }: { sede: string; titulo?: React.RefObject<HTMLHeadingElement>; onOtro?: () => void }) {
  const [avisos, setAvisos] = useState<AvisoMio[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    misAvisos(sede).then((a) => { if (vivo) setAvisos(a); }).catch(() => { if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [sede]);
  const corto = (codigo: string) => (codigo.startsWith(`${sede}-`) ? codigo.slice(sede.length + 1) : codigo).replace(/-([AB])$/, "·$1");
  return (
    <section className="av-mios" aria-labelledby="av-mios-tit" data-tus-avisos>
      {onOtro && <button type="button" className="pv-enlace av-otro" onClick={onOtro}><ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Avisar</button>}
      <div>
        <h2 id="av-mios-tit" tabIndex={-1} ref={titulo}>Tus avisos</h2>
        <p className="pv-chico pv-c2">Los de los últimos 30 días y qué hizo quien administra.</p>
      </div>
      {error ? <p className="pv-chico av-error" role="alert">No se pudieron leer tus avisos. Busca señal y vuelve a entrar.</p>
        : avisos === null ? <p className="pv-chico pv-c2">Cargando…</p>
        : avisos.length === 0 ? <p className="pv-chico pv-c2">Ningún aviso. Lo que avises desde «Avisar» queda aquí.</p>
        : (
          <ul className="av-lista">
            {avisos.map((a) => (
              <li key={a.id} className="av-tarea" data-mi-aviso={a.estado}>
                <span className="av-fila">
                  <span className="av-ins">{QUE_DEL_MIO(a)}</span>
                  <span className={`av-punto${a.estado === "por_ver" ? " hueco" : ""} pv-chico`}>{a.que_hizo}</span>
                </span>
                <b>{tituloDelAviso(a, corto(a.espacio))}</b>
                <span className="pv-chico pv-c2">Enviado {fechaCorta(a.creado_en)}</span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
