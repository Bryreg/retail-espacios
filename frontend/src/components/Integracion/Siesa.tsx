import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import {
  AlertCircle, Check, CheckCircle2, Database, FlaskConical, Info, Lock, Plug, RefreshCw, XCircle,
} from "lucide-react";
import { describeError } from "../../api/client";
import { cuando, diaCorto, miles } from "../../api/integracion";
import {
  conectarSiesa, desconectarSiesa, leerAhora, probarSiesa, pruebaDelError,
  type Ambiente, type Credenciales, type EstadoSiesa, type ExplicacionDeSiesa, type Prueba,
} from "../../api/siesa";
import { useArmazon } from "../../store/armazonStore";
import { useAuthStore } from "../../store/authStore";
import { useIntegracion } from "../../store/integracionStore";
import { irAlBloque, useSiesa } from "../../store/siesaStore";
import "./integracion.css";
import "./siesa.css";

const TarjetaDeIntegraciones = lazy(() => import("./TarjetaDeIntegraciones"));

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
  "octubre", "noviembre", "diciembre"];

/** «1 de octubre». */
export function fechaLarga(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)} de ${MESES_LARGOS[Number(m) - 1] ?? ""}`;
}

/**
 * Ajustes › Cuenta › «Integraciones» con el conector Siesa encendido (dibujos
 * 1, 2a–2c y 3, aprobados por el dueño el 2026-11-30). Arriba se elige el
 * camino: «Siesa» (RECABRA lee de Siesa Hub con las credenciales que se
 * escriben aquí) u «Otro sistema (por API)» (la tarjeta de las llaves, sin
 * cambios). Un supermercado usa un solo camino: el servidor lo exige.
 *
 * Sólo el DUEÑO. Con el conector apagado, Ajustes dibuja la tarjeta de antes y
 * nada de esto.
 */
export default function IntegracionesDelDuenio({ titulo }: { titulo: React.CSSProperties }) {
  const estado = useSiesa((s) => s.estado);
  const cargar = useSiesa((s) => s.cargar);
  const [camino, setCamino] = useState<"siesa" | "api" | null>(null);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => {
    if (estado && camino === null) setCamino(estado.conectado || !estado.llaves_vivas ? "siesa" : "api");
  }, [estado, camino]);

  if (estado === false) return <Suspense fallback={null}><TarjetaDeIntegraciones titulo={titulo} /></Suspense>;
  if (!estado || camino === null) return null;

  return (
    <div className="aj-bloque" data-bloque-ajustes="integraciones" data-integraciones-siesa>
      <div style={titulo}>Integraciones</div>
      <p className="aj-nota">Conecta RECABRA con el sistema de tu supermercado para no escribir dos veces lo mismo. Elige con cuál:</p>
      <div className="sz-camino" role="radiogroup" aria-label="Con qué sistema se conecta" data-sz-camino>
        <label className={camino === "siesa" ? "sel" : undefined}>
          <input type="radio" name="camino-de-integracion" checked={camino === "siesa"} onChange={() => setCamino("siesa")} />
          <span className="t"><b>Siesa</b><small>RECABRA lee de Siesa tus productos y tus ventas cada noche. Sólo escribes aquí las credenciales.</small></span>
          {estado.conectado
            ? <span className="int-chip ok"><Check size={13} aria-hidden /> Conectado</span>
            : <span className="int-chip">Conector listo</span>}
        </label>
        <label className={camino === "api" ? "sel" : undefined}>
          <input type="radio" name="camino-de-integracion" checked={camino === "api"} onChange={() => setCamino("api")} />
          <span className="t"><b>Otro sistema (por API)</b><small>Tu sistema le manda a RECABRA los productos y las ventas con una llave que generas aquí, y recoge los cobros.</small></span>
        </label>
      </div>
      {camino === "api" ? (
        estado.conectado ? (
          <div className="sz-linea-no" data-sz-otro-camino>
            <Info size={14} aria-hidden />
            <span>Tu supermercado está conectado con Siesa. Un supermercado se conecta por un solo camino: para usar otro
              sistema por API, primero desconecta Siesa. Lo que RECABRA ya leyó de Siesa se queda.</span>
          </div>
        ) : (
          <Suspense fallback={null}><TarjetaDeIntegraciones titulo={titulo} incrustada /></Suspense>
        )
      ) : estado.conectado ? (
        <SiesaConectada estado={estado} duenio onCambio={() => void cargar()} />
      ) : (
        <FormularioDeSiesa estado={estado} onConectada={() => void cargar()} />
      )}
    </div>
  );
}

function CabeceraDeSiesa({ chip, nota }: { chip: React.ReactNode; nota?: React.ReactNode }) {
  return (
    <div className="int-cab">
      <span className="int-ico" aria-hidden><Database size={16} strokeWidth={1.75} /></span>
      <div className="int-cab-txt"><b>Siesa</b><span>Siesa Enterprise, por Siesa Hub · RECABRA sólo lee: productos y ventas</span></div>
      <div className="int-cab-der">{chip}{nota ? <small>{nota}</small> : null}</div>
    </div>
  );
}

/** Una explicación de Siesa con palabras de persona: qué pasó y qué hacer. El
 *  nombre de la consulta, en letra de código. */
export function ResultadoMalo({ e, detalle, dato }: { e: ExplicacionDeSiesa; detalle?: string; dato?: string }) {
  const partes = e.consulta ? e.que_hacer.split(e.consulta) : [e.que_hacer];
  return (
    <div className="sz-resultado mal" role="alert" data-sz-prueba={dato ?? e.tipo}>
      <XCircle size={16} aria-hidden style={{ flexShrink: 0 }} />
      <div>
        <b>{e.titulo}</b>
        <p>{detalle ?? e.detalle}</p>
        <p className="que"><b style={{ display: "inline", fontSize: "inherit" }}>Qué hacer:</b>{" "}
          {partes.map((p, i) => (
            <span key={i}>{p}{i < partes.length - 1 && <code className="int-mono" style={{ padding: "0 5px" }}>{e.consulta}</code>}</span>
          ))}
        </p>
      </div>
    </div>
  );
}

function detalleDePermiso(p: Prueba): string | undefined {
  if (!p.error || p.error.tipo !== "permiso") return undefined;
  const bien = p.consultas.filter((c) => c.ok).length;
  return bien > 0 ? "Las demás consultas sí se leyeron; ésa no." : undefined;
}

function FormularioDeSiesa({ estado, onConectada, cambiando, onCancelar }: {
  estado: EstadoSiesa; onConectada: () => void; cambiando?: boolean; onCancelar?: () => void;
}) {
  const recargarDisponible = useIntegracion((s) => s.cargar);
  const token = useAuthStore((s) => s.token);
  const [c, setC] = useState<Credenciales>({
    id_compania: estado.conexion?.id_compania ?? "", client_id: "", conni_key: "", conni_token: "",
    ambiente: estado.conexion?.ambiente ?? "pruebas",
  });
  const [prueba, setPrueba] = useState<Prueba | null>(null);
  const [haciendo, setHaciendo] = useState<"probar" | "conectar" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cambiar = (k: keyof Credenciales, v: string) => { setC((x) => ({ ...x, [k]: v })); setPrueba(null); setAviso(null); };
  const llaves = estado.llaves_vivas ?? 0;
  const vacias = !c.id_compania.trim() || (!cambiando && (!c.client_id.trim() || !c.conni_key.trim() || !c.conni_token.trim()));

  async function probar() {
    if (haciendo || vacias) { if (vacias) setAviso("Escribe las cuatro credenciales para probar."); return; }
    setHaciendo("probar");
    setAviso(null);
    try {
      setPrueba(await probarSiesa(c));
    } catch (e) {
      setAviso(describeError(e, "No se pudo probar la conexión: prueba de nuevo en un rato."));
    } finally {
      setHaciendo(null);
    }
  }

  async function conectar() {
    if (haciendo || vacias) { if (vacias) setAviso("Escribe las cuatro credenciales para conectar."); return; }
    if (llaves > 0 && !confirm(`Tu supermercado tiene ${llaves} ${llaves === 1 ? "llave" : "llaves"} de la API para otro sistema. `
      + "Un supermercado se conecta por un solo camino: al conectar Siesa se revocan y ese sistema deja de mandar datos. "
      + "Lo que ya mandó se queda. ¿Conectar Siesa?")) return;
    setHaciendo("conectar");
    setAviso(null);
    try {
      await conectarSiesa({ ...c, revocar_llaves: llaves > 0 });
      recargarDisponible(token, true);
      onConectada();
    } catch (e) {
      const p = pruebaDelError(e);
      if (p) setPrueba(p);
      else setAviso(describeError(e, "No se pudo conectar: prueba de nuevo en un rato."));
    } finally {
      setHaciendo(null);
    }
  }

  const ambienteTexto = (a: Ambiente) => (a === "produccion" ? "ambiente de producción" : "ambiente de pruebas");
  return (
    <div className="int-caja" data-sz-siesa={cambiando ? "cambiar" : "formulario"}>
      <CabeceraDeSiesa chip={<span className="int-chip">{cambiando ? "Cambiar credenciales" : "Sin conectar"}</span>} />
      <p className="aj-nota" style={{ margin: 0 }}>Cada noche RECABRA lee de Siesa tus productos y las ventas del día anterior por sede, y los deja listos
        para el planograma y para el corte de los contratos por % de las ventas. No escribe nada en Siesa.</p>
      {estado.llave_lista === false && (
        <div className="sz-resultado mal" role="alert" data-sz-sin-llave>
          <AlertCircle size={16} aria-hidden style={{ flexShrink: 0 }} />
          <div><b>RECABRA todavía no puede guardar credenciales de Siesa.</b>
            <p>Falta la llave de cifrado del servidor: sin ella las credenciales no se guardan. Puedes probar la conexión,
              pero para conectar escríbele a RECABRA por el chat de ayuda.</p></div>
        </div>
      )}
      <form className="sz-form" onSubmit={(e) => { e.preventDefault(); void probar(); }} autoComplete="off">
        <label>Id de la compañía
          <input className="aj-campo" value={c.id_compania} placeholder="900123456" inputMode="numeric"
            onChange={(e) => cambiar("id_compania", e.target.value)} />
          <small>En Siesa Hub › Administración › Compañías.</small></label>
        <label>client_id
          <input className="aj-campo" type="password" value={c.client_id} autoComplete="new-password"
            placeholder={cambiando ? `Deja vacío para no cambiarlo (${estado.conexion?.client_id ?? ""})` : "El identificador de tu compañía ante Siesa"}
            onChange={(e) => cambiar("client_id", e.target.value)} />
          <small>Te lo da Siesa junto con el acceso a Siesa Hub.</small></label>
        <label>ConniKey
          <input className="aj-campo" type="password" value={c.conni_key} autoComplete="new-password"
            placeholder={cambiando ? `Deja vacío para no cambiarla (${estado.conexion?.conni_key ?? ""})` : "Del botón «Token» del usuario"}
            onChange={(e) => cambiar("conni_key", e.target.value)} /></label>
        <label>ConniToken
          <input className="aj-campo" type="password" value={c.conni_token} autoComplete="new-password"
            placeholder={cambiando ? `Deja vacío para no cambiarla (${estado.conexion?.conni_token ?? ""})` : "Del botón «Token» del usuario"}
            onChange={(e) => cambiar("conni_token", e.target.value)} /></label>
        <div className="sz-ambiente" role="radiogroup" aria-label="Ambiente de Siesa"><b>Ambiente de Siesa</b>
          <label><input type="radio" name="ambiente-siesa" checked={c.ambiente === "pruebas"} onChange={() => cambiar("ambiente", "pruebas")} /> Pruebas</label>
          <label><input type="radio" name="ambiente-siesa" checked={c.ambiente === "produccion"} onChange={() => cambiar("ambiente", "produccion")} /> Producción</label>
          <span style={{ color: "var(--ink-3)" }}>
            {c.ambiente === "produccion" && !estado.produccion_disponible
              ? "El ambiente de producción todavía no está disponible en RECABRA: empieza por pruebas."
              : "Empieza por pruebas; cuando todo cuadre, cámbialo a producción."}
          </span>
        </div>
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
      <div className="sz-ayuda">
        <b>¿Dónde las saco?</b>
        <ol>
          <li>En Siesa Hub entra a <b>Administración › Usuarios</b> y elige el usuario que usará RECABRA (mejor uno sólo para esto).</li>
          <li>Pulsa <b>«Token»</b> en ese usuario: ahí salen su ConniKey y su ConniToken.</li>
          <li>En <b>Administración › Permisos servicios</b>, dale a ese usuario permiso a estas consultas (sólo de lectura; ningún conector):
            <div className="sz-chips">{estado.consultas.map((q) => <code key={q.consulta}>{q.consulta}</code>)}</div></li>
        </ol>
      </div>
      {prueba && (prueba.ok ? (
        <div className="sz-resultado bien" role="status" data-sz-prueba="bien">
          <CheckCircle2 size={16} aria-hidden style={{ flexShrink: 0 }} />
          <div>
            <b>Conecta con Siesa · {prueba.razon_social ?? `compañía ${c.id_compania}`} · {ambienteTexto(prueba.ambiente)}</b>
            <p>Se pudieron leer los centros de operación{prueba.centros != null ? ` (${prueba.centros})` : ""}, los productos y las ventas de ayer. Los permisos están completos.</p>
            <p className="que">Ya puedes pulsar «Conectar».{prueba.desde ? ` La primera lectura trae los productos y las ventas desde el ${fechaLarga(prueba.desde)}.` : ""}</p>
          </div>
        </div>
      ) : prueba.error ? <ResultadoMalo e={prueba.error} detalle={detalleDePermiso(prueba)} /> : null)}
      {aviso && <p className="aj-error" role="alert" style={{ margin: 0 }}>{aviso}</p>}
      {llaves > 0 && !cambiando && (
        <p className="aj-nota" style={{ margin: 0, color: "var(--ocupado-txt)" }} data-sz-llaves-vivas>
          Tienes {llaves} {llaves === 1 ? "llave" : "llaves"} de la API para otro sistema. Al conectar Siesa se revocan y ese
          sistema deja de mandar datos; lo que ya mandó se queda.
        </p>
      )}
      <p className="sz-solo"><Lock size={14} aria-hidden /> RECABRA guarda las credenciales cifradas y no las vuelve a mostrar, sólo sus últimos caracteres. Sólo tú, como dueño, conectas y desconectas.</p>
      <div className="int-pie" style={{ justifyContent: "flex-start" }}>
        <button type="button" className="aj-btn" onClick={() => void probar()} disabled={haciendo !== null}>
          <FlaskConical size={14} aria-hidden /> {haciendo === "probar" ? "Probando…" : "Probar la conexión"}
        </button>
        <button type="button" className="aj-btn principal" onClick={() => void conectar()} disabled={haciendo !== null || estado.llave_lista === false}>
          <Plug size={14} aria-hidden /> {haciendo === "conectar" ? "Conectando…" : cambiando ? "Guardar las credenciales" : "Conectar"}
        </button>
        {cambiando && <button type="button" className="aj-btn" onClick={onCancelar}>Cancelar</button>}
      </div>
    </div>
  );
}

/** Las filas del estado (dibujos 3 y 8): lo mismo para el dueño y el
 *  administrador, salvo quién cambia el ambiente. */
function FilasDeEstado({ estado, duenio }: { estado: EstadoSiesa; duenio: boolean }) {
  const abrir = useArmazon((s) => s.abrirAjustes);
  const c = estado.conexion!;
  const sedes = estado.sedes;
  const compart = estado.compartidos;
  const lectura = estado.lectura;
  const sinEmparejar = sedes?.sin_emparejar ?? [];
  return (
    <div className="int-filas" data-sz-estado>
      <div className="int-fila"><div><b>Ambiente</b><span>{c.razon_social ? `${c.razon_social} en Siesa` : "Tu compañía en Siesa"}</span></div>
        <div className="der"><b>{c.ambiente === "produccion" ? "Producción" : "Pruebas"}</b>
          <span>{c.ambiente === "produccion" ? "" : duenio ? "cámbialo a producción con «Cambiar credenciales»" : "lo cambia el dueño"}</span></div></div>
      <div className="int-fila"><div><b>Productos</b><span>Para buscar el producto de Siesa al planificar una cara.</span></div>
        <div className="der"><b>{estado.productos?.leidos ? `${miles(estado.productos.leidos)} productos leídos` : "Todavía ninguno"}</b>
          <span>{estado.productos?.ultimo ? cuando(estado.productos.ultimo) : "llegan con la primera lectura"}</span></div></div>
      <div className="int-fila"><div><b>Ventas</b><span>Sin impuestos, para los contratos por %.</span></div>
        <div className="der"><b>{estado.ventas?.hasta ? `Ventas hasta el ${diaCorto(estado.ventas.hasta)}.` : "Todavía ninguna"}</b>
          <span>se leen cada noche las del día anterior</span></div></div>
      <div className="int-fila" data-sz-fila="sedes"><div><b>Sedes</b><span>Cada sede, con su centro de operación de Siesa.</span></div>
        <div className="der"><b>{sedes ? `${sedes.emparejadas} de ${sedes.total} emparejadas` : "—"}</b>
          {sinEmparejar.length > 0 && (
            <span className="alerta">{y(sinEmparejar)} sin emparejar: sus ventas no se leen ·{" "}
              <button type="button" className="int-enlace" onClick={() => irAlBloque(() => abrir("sede"), "sedes")}>Emparejar</button></span>
          )}</div></div>
      <div className="int-fila" data-sz-fila="compartidos"><div><b>Productos compartidos</b><span>Comprados a más de un proveedor: fuera de los contratos por % hasta que alguien decida.</span></div>
        <div className="der"><b>{compart && compart.por_revisar > 0 ? `${miles(compart.por_revisar)} por revisar` : "Ninguno por revisar"}</b>
          {lectura && !lectura.compras_ok ? (
            <span className="alerta">{lectura.compras_error ? lectura.compras_error.titulo : "La consulta de compras todavía no se leyó completa."} Mientras tanto no se proponen cortes.</span>
          ) : compart && (compart.por_revisar > 0 || compart.decididos > 0) ? (
            <span className={compart.por_revisar > 0 ? "alerta" : undefined}>
              <button type="button" className="int-enlace" onClick={() => irAlBloque(() => abrir("comercial"), "compartidos")}>
                {compart.por_revisar > 0 ? "Revisarlos" : `Ver los ${compart.decididos} decididos`}</button></span>
          ) : null}
        </div></div>
      {duenio && (
        <div className="int-fila" data-sz-fila="credenciales"><div><b>Credenciales</b><span>Cifradas: no se vuelven a mostrar, sólo sus últimos caracteres.</span></div>
          <div className="der"><b className="sz-oculta">Compañía {c.id_compania} · client_id {c.client_id}</b>
            <span className="sz-oculta">ConniKey {c.conni_key} · ConniToken {c.conni_token}</span></div></div>
      )}
    </div>
  );
}

function y(lista: string[]): string {
  return lista.length <= 1 ? lista.join("") : `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`;
}

function NotaDeLectura({ estado }: { estado: EstadoSiesa }) {
  const l = estado.lectura;
  if (!l) return null;
  if (l.leyendo) return <>leyendo ahora…</>;
  if (l.terminada_en) return <>última lectura {cuando(l.terminada_en)}</>;
  return <>todavía sin leer</>;
}

/** Siesa ya conectada: el estado, «Leer ahora» y, para el dueño, cambiar las
 *  credenciales y desconectar (dibujo 3). El administrador ve lo mismo sin
 *  credenciales ni botones de conexión (dibujo 8). */
export function SiesaConectada({ estado, duenio, onCambio }: { estado: EstadoSiesa; duenio: boolean; onCambio: () => void }) {
  const recargarDisponible = useIntegracion((s) => s.cargar);
  const token = useAuthStore((s) => s.token);
  const [cambiando, setCambiando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const l = estado.lectura;

  // Mientras lee (en el servidor, sin bloquear), se vuelve a mirar cada 3 s.
  useEffect(() => {
    if (!l?.leyendo && !leyendo) return;
    const t = window.setInterval(() => onCambio(), 3000);
    return () => window.clearInterval(t);
  }, [l?.leyendo, leyendo, onCambio]);
  useEffect(() => { if (leyendo && l && !l.leyendo) setLeyendo(false); }, [l, leyendo]);

  const leer = useCallback(async () => {
    setAviso(null);
    try {
      await leerAhora();
      setLeyendo(true);
      setAviso("Leyendo de Siesa: puedes seguir trabajando; esto se actualiza solo.");
      onCambio();
    } catch (e) {
      setAviso(describeError(e, "No se pudo empezar a leer: prueba de nuevo en un rato."));
    }
  }, [onCambio]);

  async function desconectar() {
    if (!confirm("¿Desconectar Siesa? Se borran las credenciales y RECABRA deja de leer. Lo que ya leyó se queda, pero "
      + "no se usa para los cortes mientras no vuelvas a conectar.")) return;
    try {
      await desconectarSiesa();
      recargarDisponible(token, true);
      onCambio();
    } catch (e) {
      setAviso(describeError(e, "No se pudo desconectar."));
    }
  }

  if (cambiando && duenio) {
    return <FormularioDeSiesa estado={estado} cambiando onCancelar={() => setCambiando(false)}
      onConectada={() => { setCambiando(false); onCambio(); }} />;
  }
  return (
    <div className="int-caja" data-sz-siesa={duenio ? "conectada" : "admin"} style={duenio ? undefined : { maxWidth: 820 }}>
      <CabeceraDeSiesa chip={<span className="int-chip ok"><Check size={13} aria-hidden /> Conectado</span>} nota={<NotaDeLectura estado={estado} />} />
      {l?.error && (
        <ResultadoMalo e={l.error} dato="lectura"
          detalle={`${l.error.detalle} RECABRA sigue con lo último que leyó${l.terminada_en ? ` (${cuando(l.terminada_en)})` : ""}.`} />
      )}
      {l && !l.error && l.a_medias && !l.leyendo && (
        <p className="aj-nota" style={{ margin: 0 }} data-sz-a-medias>La última lectura quedó a medias por el tope de tiempo: sigue sola en la próxima vuelta, o pulsa «Leer ahora».</p>
      )}
      <FilasDeEstado estado={estado} duenio={duenio} />
      <div className="sz-linea-no"><Info size={14} aria-hidden />
        {duenio
          ? "Registrar los cobros en Siesa: todavía no está disponible. Por ahora RECABRA sólo lee; el cobro se registra en Siesa como hoy."
          : "Registrar los cobros en Siesa: todavía no está disponible."}</div>
      {!duenio && (
        <p className="sz-solo" style={{ margin: 0 }}><Lock size={14} aria-hidden /> Conectar, cambiar las credenciales o desconectar es del dueño de la cuenta{estado.duenio ? ` (${estado.duenio})` : ""}. Las credenciales no se muestran aquí.</p>
      )}
      <div className="int-pie">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className={`aj-btn${duenio ? " principal" : ""}`} onClick={() => void leer()} disabled={!!l?.leyendo || leyendo}>
            <RefreshCw size={14} aria-hidden /> {l?.leyendo || leyendo ? "Leyendo…" : "Leer ahora"}
          </button>
          {duenio && (
            <button type="button" className="aj-btn" onClick={() => setCambiando(true)}><Lock size={14} aria-hidden /> Cambiar credenciales</button>
          )}
        </div>
        {duenio && <button type="button" className="aj-btn sz-peligro" onClick={() => void desconectar()}>Desconectar</button>}
      </div>
      {aviso && <p className="aj-ok" role="status" style={{ margin: 0, color: "var(--ink-2)" }}>{aviso}</p>}
    </div>
  );
}

/** Ajustes › Comercial › «Siesa», para el ADMINISTRADOR (dibujo 8): el estado
 *  sin credenciales ni botones de conexión. El dueño lo ve en Cuenta. */
export function SiesaParaElAdmin({ titulo }: { titulo: React.CSSProperties }) {
  const estado = useSiesa((s) => s.estado);
  const cargar = useSiesa((s) => s.cargar);
  useEffect(() => { void cargar(); }, [cargar]);
  if (!estado || !estado.conectado) return null;
  return (
    <div className="aj-bloque" data-bloque-ajustes="siesa">
      <div style={titulo}>Siesa</div>
      <p className="aj-nota">Tu supermercado está conectado con Siesa: RECABRA lee de ahí los productos y las ventas cada noche.</p>
      <SiesaConectada estado={estado} duenio={false} onCambio={() => void cargar()} />
    </div>
  );
}
