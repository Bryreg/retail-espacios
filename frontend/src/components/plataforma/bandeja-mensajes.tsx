import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Paperclip, Receipt } from "lucide-react";
import {
  getBandeja,
  getConversacion,
  marcarResuelta,
  responderMensaje,
  type AdjuntoDeChat,
  type Bandeja,
  type ConversacionDeConsola,
  type MensajeDeChat,
} from "../../api/chat";
import { describeError } from "../../api/client";
import { getCobros, type CarteraCobros } from "../../api/plataforma";
import Hilo, { VisorDeAdjunto, haceCuanto } from "../Chat/Hilo";
import Redactar from "../Chat/Redactar";
import { EditorPago } from "./cartera-cobros";
import { ESTADO_CUENTA_TXT, SIN_DATO, fechaCorta, plata } from "./formato";
import "../Chat/chat.css";

/** Cada cuánto se vuelve a mirar la conversación abierta y la lista. */
const CONSULTA_CONVERSACION_MS = 15_000;
const CONSULTA_LISTA_MS = 30_000;

/**
 * La bandeja de «Mensajes» de la consola (chat de servicio al cliente,
 * 2026-11-25, dibujo aprobado): a la izquierda los supermercados que
 * escribieron, con un punto si hay algo sin leer; a la derecha la conversación,
 * con una franja de lo que la consola ya sabe del cliente (plan, estado de
 * cuenta, cuenta de cobro pendiente), «Ver» el adjunto, «Registrar el pago»
 * —que abre el MISMO formulario de la cartera de cobros para esa cuenta de
 * cobro—, responder (con adjunto opcional) y «Marcar resuelto».
 *
 * Cada lectura de la conversación de un cliente deja constancia en el
 * servidor (`mensajes_cliente`), como las demás consultas de la consola.
 */
export default function BandejaDeMensajes({ onCambio }: { onCambio?: () => void }) {
  const [bandeja, setBandeja] = useState<Bandeja | null>(null);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);

  const leerLista = useCallback(async () => {
    try {
      const b = await getBandeja();
      setBandeja(b);
      setErrorLista(null);
      setElegido((e) => e ?? b.conversaciones[0]?.slug ?? null);
    } catch (err) {
      setErrorLista(describeError(err, "No se pudo leer la bandeja."));
    }
  }, []);

  useEffect(() => {
    void leerLista();
    const reloj = window.setInterval(() => { if (document.visibilityState === "visible") void leerLista(); }, CONSULTA_LISTA_MS);
    return () => window.clearInterval(reloj);
  }, [leerLista]);

  const alCambiar = useCallback(() => { void leerLista(); onCambio?.(); }, [leerLista, onCambio]);

  return (
    <section data-bandeja-mensajes>
      <div className="plat-tapa">
        <div className="rotulo">Bandeja · Servicio al cliente</div>
        <h1>¿Quién escribió y qué necesita?</h1>
        <div className="cred">
          <span><b>Sin leer</b> {bandeja ? bandeja.sin_leer : SIN_DATO}</span>
          <span><b>Abiertos</b> {bandeja ? bandeja.abiertas : SIN_DATO}</span>
          <span><b>Horario</b> lunes a viernes, 8:00 a. m. a 5:00 p. m.</span>
        </div>
      </div>
      {errorLista && <div className="plat-aviso" role="alert">{errorLista}</div>}
      <div className="bandeja">
        <nav className="bandeja-lista" aria-label="Supermercados que escribieron">
          <h4>Supermercados</h4>
          {bandeja && bandeja.conversaciones.length === 0 && (
            <p className="plat-nota" style={{ padding: "0 var(--s3)" }}>Todavía no escribió ningún supermercado.</p>
          )}
          {bandeja?.conversaciones.map((c) => (
            <button key={c.slug} type="button" className={`bandeja-fila${c.slug === elegido ? " on" : ""}`}
              onClick={() => setElegido(c.slug)} aria-current={c.slug === elegido ? "true" : undefined}
              data-conversacion={c.slug} data-sin-leer={c.sin_leer > 0 ? "" : undefined}>
              <span className="punto" aria-hidden>{c.sin_leer > 0 ? "●" : ""}</span>
              <span className="cuerpo">
                <span className="arriba">
                  <b>{c.nombre}</b>
                  <span className="cuando">{haceCuanto(c.ultimo_en)}</span>
                </span>
                <span className="vista">
                  {c.ultimo_con_adjunto && <Paperclip size={11} aria-label="Con adjunto" />}
                  {c.ultimo_autor === "recabra" ? "Tú: " : ""}{c.ultimo_texto || (c.ultimo_con_adjunto ? "Adjunto" : "")}
                </span>
                {c.sin_leer > 0 && <span className="sr-only">Sin leer</span>}
                {c.estado === "resuelta" && <span className="resuelta">Resuelta</span>}
              </span>
            </button>
          ))}
        </nav>
        {elegido ? <Conversacion key={elegido} slug={elegido} onCambio={alCambiar} />
          : <div className="bandeja-conv"><p className="plat-nota" style={{ padding: "var(--s5)" }}>Elige un supermercado.</p></div>}
      </div>
    </section>
  );
}

function Conversacion({ slug, onCambio }: { slug: string; onCambio: () => void }) {
  const [datos, setDatos] = useState<ConversacionDeConsola | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<AdjuntoDeChat | null>(null);
  const [pagando, setPagando] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [resolviendo, setResolviendo] = useState(false);

  const leer = useCallback(async () => {
    try {
      setDatos(await getConversacion(slug));
      setError(null);
    } catch (err) {
      setError(describeError(err, "No se pudo leer la conversación."));
    }
  }, [slug]);

  useEffect(() => {
    void leer().then(onCambio);
    const reloj = window.setInterval(() => { if (document.visibilityState === "visible") void leer(); }, CONSULTA_CONVERSACION_MS);
    return () => window.clearInterval(reloj);
    // `onCambio` refresca la lista (el punto de sin leer) una vez al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leer]);

  if (error && !datos) return <div className="bandeja-conv"><div className="plat-aviso" role="alert">{error}</div></div>;
  if (!datos) return <div className="bandeja-conv"><p className="plat-nota" style={{ padding: "var(--s5)" }}>Abriendo la conversación…</p></div>;

  const ctx = datos.contexto;
  const pendiente = ctx?.cuenta_pendiente ?? null;
  /** La cuenta de cobro que el pago registraría: la asociada al mensaje si
   *  sigue pendiente; si no, la pendiente del cliente. */
  const cuentaDelMensaje = (m: MensajeDeChat): number | null =>
    m.factura?.id ?? pendiente?.id ?? null;

  const resolver = async () => {
    setResolviendo(true);
    try {
      await marcarResuelta(slug);
      setAviso("Quedó resuelta. Si el supermercado vuelve a escribir, se reabre sola.");
      await leer();
      onCambio();
    } catch (err) {
      setAviso(describeError(err, "No se pudo marcar como resuelta."));
    } finally {
      setResolviendo(false);
    }
  };

  return (
    <div className="bandeja-conv" data-conversacion-abierta={slug}>
      <header className="bandeja-cab">
        <b>{datos.nombre}</b> <span className="cod">{datos.slug}</span>
        {datos.estado === "resuelta" && <span className="plat-chip plat-chip--suave">resuelta</span>}
      </header>
      {ctx && (
        <dl className="bandeja-contexto" data-contexto>
          <div>
            <dt>Plan</dt>
            <dd>
              {ctx.plan === "gratis" ? "Gratis" : "Pago"}
              {ctx.suscripcion && ` · ${plata(ctx.suscripcion.valor_cop)} ${ctx.suscripcion.unidad === "sede_mes" ? "por sede al mes" : "al mes"}`}
            </dd>
          </div>
          <div>
            <dt>Estado de cuenta</dt>
            <dd>● {ESTADO_CUENTA_TXT[ctx.estado_cuenta as keyof typeof ESTADO_CUENTA_TXT] ?? ctx.estado_cuenta}</dd>
          </div>
          <div>
            <dt>Cuenta de cobro pendiente</dt>
            <dd>
              {pendiente ? (
                <><span className="cod">{pendiente.numero ?? "sin número"}</span>
                  {pendiente.vence_el && ` · vence ${fechaCorta(pendiente.vence_el)}`} · falta {plata(pendiente.saldo_cop)}
                  {pendiente.en_disputa && " · en disputa"}</>
              ) : "Ninguna"}
            </dd>
          </div>
        </dl>
      )}
      <div className="chat bandeja-chat">
        <Hilo
          mensajes={datos.mensajes}
          lado="recabra"
          nombreDelOtro={datos.nombre}
          vacio="Este supermercado todavía no escribió."
          onVer={setViendo}
          extraDelAdjunto={(m) => (
            <>
              <button type="button" className="plat-btn mini" onClick={() => setViendo(m.adjunto)}>Ver</button>
              {m.autor === "cliente" && cuentaDelMensaje(m) !== null && (
                <button type="button" className="plat-btn mini fuerte" onClick={() => setPagando(cuentaDelMensaje(m))}
                  data-registrar-pago>
                  <Receipt size={12} aria-hidden /> Registrar el pago
                </button>
              )}
            </>
          )}
        />
        {pagando !== null && (
          <RegistrarElPago slug={slug} facturaId={pagando} onCerrar={() => setPagando(null)}
            onHecho={(texto) => { setPagando(null); setAviso(texto); void leer(); }} />
        )}
        {aviso && <p className="plat-nota bandeja-aviso" role="status">{aviso}</p>}
        {/* Mientras se registra el pago, el formulario ocupa el lugar de la respuesta. */}
        {pagando === null && <Redactar
          placeholder="Escribe la respuesta"
          etiqueta={`Respuesta para ${datos.nombre}`}
          claseEnviar="plat-btn fuerte"
          onEnviar={async (texto, archivo) => {
            await responderMensaje(slug, texto, archivo);
            setAviso(null);
            await leer();
            onCambio();
          }}
          junto={datos.estado === "abierta" ? (
            <button type="button" className="plat-btn mini" onClick={() => void resolver()} disabled={resolviendo}>
              <Check size={12} aria-hidden /> Marcar resuelto
            </button>
          ) : undefined}
        />}
      </div>
      {viendo && <VisorDeAdjunto adjunto={viendo} consola onCerrar={() => setViendo(null)} />}
    </div>
  );
}

/** «Registrar el pago»: el formulario de SIEMPRE (`EditorPago`, el de la
 *  cartera de cobros), para esa cuenta de cobro. La cartera se pide recién
 *  acá (cada lectura deja su línea en el reporte de transparencia). */
function RegistrarElPago({ slug, facturaId, onCerrar, onHecho }: {
  slug: string;
  facturaId: number;
  onCerrar: () => void;
  onHecho: (aviso: string) => void;
}) {
  const [cartera, setCartera] = useState<CarteraCobros | null>(null);
  const [error, setError] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const listo = cartera !== null;
  useEffect(() => { if (listo) caja.current?.scrollIntoView({ block: "nearest" }); }, [listo]);
  useEffect(() => {
    let vivo = true;
    getCobros()
      .then((c) => { if (vivo) setCartera(c); })
      .catch((err) => { if (vivo) setError(describeError(err, "No se pudo leer la cartera de cobros.")); });
    return () => { vivo = false; };
  }, []);
  if (error) return <div className="plat-aviso" role="alert">{error}</div>;
  if (!cartera) return <p className="plat-nota bandeja-aviso">Abriendo el formulario del pago…</p>;
  const fila = cartera.clientes.find((c) => c.slug === slug);
  const factura = fila?.facturas.find((f) => f.id === facturaId);
  if (!fila || !factura || factura.estado !== "emitida") {
    return (
      <p className="plat-nota bandeja-aviso">
        Esa cuenta de cobro ya no tiene nada que pagar.{" "}
        <button type="button" className="plat-btn mini" onClick={onCerrar}>Cerrar</button>
      </p>
    );
  }
  const escalera = cartera.cobranza_automatica && fila.suscripcion?.modo === "automatico" && !fila.base_principal;
  return (
    <div className="bandeja-pago" ref={caja} data-registrar-pago-de={factura.numero ?? factura.id}>
      <p className="plat-nota" style={{ margin: "0 0 var(--s2)" }}>
        Registrar el pago de <span className="cod">{factura.numero ?? "la cuenta de cobro"}</span> de {fila.nombre}
      </p>
      <EditorPago
        fila={fila}
        factura={factura}
        hoy={cartera.hoy}
        escalera={escalera}
        onCancelar={onCerrar}
        onHecho={(r) => onHecho(
          `Pago registrado: ${r.factura.numero ?? "la cuenta de cobro"} ${r.factura.estado === "pagada" ? "quedó pagada" : "sigue con saldo"}.`,
        )}
      />
    </div>
  );
}
