/* ============================================================================
   Derechos de una persona (auditoría pre-lanzamiento, P1-14) — el cajón de la
   consola de plataforma donde el operador atiende la consulta o la supresión
   de UNA persona: la busca por su correo (o el contacto de un proveedor por
   supermercado y número), baja todo lo que hay de ella o la anonimiza.

   Vive FUERA de `components/plataforma/` a propósito: esa carpeta es el área
   de análisis de la consola, y `scripts/probar-plataforma.mjs` vigila que
   ningún archivo de ahí nombre un correo ni un teléfono. Acá el correo ES el
   pedido —lo trae la persona, no se lee de la base de un cliente— y lo que
   devuelve el servidor se baja como archivo sin pintarse en pantalla. Habla
   sólo con `api/legal.ts`. La excepción está declarada en la política (§5.3 b
   y §7.1 e) y el procedimiento, con los plazos, en `docs/operacion.md` §11.
   ========================================================================== */

import { useEffect, useRef, useState } from "react";
import { describeError } from "../../api/client";
import {
  exportarTitular,
  listarConstancias,
  revisarSupresion,
  suprimirTitular,
  type ConstanciaDeTitular,
  type RevisionDeSupresion,
  type TitularPedido,
} from "../../api/legal";
import { diaEnColombia } from "../../utils/canon";

const SIN_DATO = "—";

/** El 409 del borrado: «revisa de nuevo», «una base no se pudo revisar»,
 *  «algo cambió» o «única dueña». En todos, no se borró nada. */
function rechazoDelBorrado(err: unknown): { codigo: string; mensaje: string } | null {
  const d = (err as { response?: { status?: number; data?: { detail?: unknown } } })?.response;
  const detalle = d?.data?.detail as { codigo?: string; mensaje?: string } | undefined;
  return d?.status === 409 && detalle?.codigo ? { codigo: detalle.codigo, mensaje: detalle.mensaje ?? "" } : null;
}

/** Cómo se le dice a cada tabla en la ventana de confirmación. */
const NOMBRE_DE_TABLA: Record<string, string> = {
  audit_log: "bitácora",
  correos_pendientes: "correos en cola",
  suppliers: "proveedores",
  usuarios: "cuenta",
  membresias: "accesos",
  invitaciones: "invitaciones",
  altas_en_espera: "altas en espera",
  export_attempts: "descargas",
  notification_contacts: "avisos",
};

function detalle(tablas: Record<string, number>): string {
  return Object.entries(tablas)
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${NOMBRE_DE_TABLA[t] ?? t.replace(/_/g, " ")} ${n}`)
    .join(", ");
}

const suma = (t: Record<string, number>) => Object.values(t).reduce((a, b) => a + b, 0);

/** La ventana de la confirmación estricta (dibujo aprobado 2026-12-07): dice
 *  qué se borraría, pide escribir lo que identifica la solicitud y, si es la
 *  única dueña, marcar la casilla. Enter no borra: no hay formulario. Si una
 *  base no se pudo revisar, el botón rojo no se enciende. */
function ConfirmarBorrado({ revision, pedido, identificador, onCerrar, onRevisarDeNuevo, onBorrado }: {
  revision: RevisionDeSupresion;
  pedido: TitularPedido;
  identificador: string;
  onCerrar: () => void;
  onRevisarDeNuevo: () => void;
  onBorrado: (texto: string) => void;
}) {
  const [escrito, setEscrito] = useState("");
  const [sinDuena, setSinDuena] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => { caja.current?.querySelector<HTMLElement>("input, button")?.focus(); }, []);

  const bloqueada = revision.clave === null;
  const coincide = (() => {
    const a = escrito.trim(), b = identificador.trim();
    if (!a) return false;
    if (pedido.proveedor_id !== undefined) return a === b;
    if (pedido.correo) return a.toLowerCase() === b.toLowerCase();
    const d = (x: string) => x.replace(/\D/g, "");
    return d(a).length >= 7 && d(a) === d(b);
  })();
  const unica = revision.unica_duena;
  const listo = !bloqueada && !rechazo && coincide && (unica.length === 0 || sinDuena) && !busy;

  const borrar = async () => {
    if (!listo || !revision.clave) return;
    setBusy(true);
    try {
      const r = await suprimirTitular({
        ...pedido, clave: revision.clave, confirmacion: escrito, aunque_sea_la_unica_duena: unica.length > 0 && sinDuena,
      });
      const donde = Object.keys(r.supermercados);
      onBorrado(
        `Listo. Constancia #${r.constancia}. ` +
          (donde.length ? `Anonimizada en ${donde.join(", ")}. ` : "No aparecía en ningún supermercado. ") +
          (r.no_revisados.length ? `No se pudieron revisar: ${r.no_revisados.join(", ")} (vuelve a intentarlo). ` : "") +
          "Falta borrar la cuenta en Firebase, a mano.",
      );
    } catch (err) {
      const r = rechazoDelBorrado(err);
      setRechazo(r ? r.mensaje : describeError(err, "No se pudo borrar. No se borró nada."));
      setBusy(false);
    }
  };

  const supers = Object.entries(revision.supermercados);
  return (
    <div className="plat-velo" role="presentation"
      onKeyDown={(e) => { if (e.key === "Escape" && !busy) { e.stopPropagation(); onCerrar(); } }}>
      <div ref={caja} className={"plat-confirmar" + (bloqueada || rechazo ? " gris" : "")}
        role="alertdialog" aria-modal="true" aria-labelledby="titular-borrar-titulo">
        {bloqueada ? (
          <>
            <h3 id="titular-borrar-titulo">No se puede borrar todavía</h3>
            <p className="aviso-rojo">
              No se pudo revisar la base de <b>{revision.no_revisados.join(", ")}</b>. Para no dejar el borrado a
              medias, <b>no se borró nada</b>. Vuelve a revisar en unos minutos.
            </p>
            <div className="botones">
              <button type="button" className="plat-btn mini" onClick={onCerrar}>Cerrar</button>
              <button type="button" className="plat-btn mini" onClick={onRevisarDeNuevo}>Revisar de nuevo</button>
              <button type="button" className="plat-btn mini borrar" disabled>Borrar para siempre</button>
            </div>
          </>
        ) : rechazo ? (
          <>
            <h3 id="titular-borrar-titulo">No se borró nada</h3>
            <p className="aviso-rojo" role="alert">{rechazo}</p>
            <div className="botones">
              <button type="button" className="plat-btn mini" onClick={onCerrar}>Cerrar</button>
              <button type="button" className="plat-btn mini" onClick={onRevisarDeNuevo}>Revisar de nuevo</button>
            </div>
          </>
        ) : (
          <>
            <h3 id="titular-borrar-titulo" className="rojo">Borrar para siempre a esta persona</h3>
            <div className="resumen">
              <b>{identificador}{pedido.referencia ? ` · ${pedido.referencia}` : ""}</b>
              {revision.total === 0 ? (
                <p>No aparece en ninguna base: no hay nada que borrar.</p>
              ) : (
                <>
                  <p>Se reemplaza por «titular-suprimido-…» en:</p>
                  <ul>
                    {supers.map(([slug, tablas]) => (
                      <li key={slug}>{slug}: {suma(tablas)} {suma(tablas) === 1 ? "lugar" : "lugares"} ({detalle(tablas)})</li>
                    ))}
                    {suma(revision.registro) > 0 && <li>Registro de la plataforma: {detalle(revision.registro)}</li>}
                    {revision.membresias_apagadas.length > 0 && (
                      <li>Su cuenta: deja de entrar a {revision.membresias_apagadas.join(", ")}</li>
                    )}
                  </ul>
                </>
              )}
              <p className="queda">Quedan, sin ella: contratos, bitácora, facturación.</p>
            </div>
            {unica.length > 0 && (
              <div className="aviso-amarillo">
                Es la única dueña de <b>{unica.join(", ")}</b>: nadie queda a cargo.
                <label>
                  <input type="checkbox" checked={sinDuena} onChange={(e) => setSinDuena(e.target.checked)} />
                  {" "}Entiendo que {unica.join(", ")} {unica.length === 1 ? "queda" : "quedan"} sin dueña
                </label>
              </div>
            )}
            <label className="rotulo" htmlFor="titular-borrar-escrito">Para confirmar, escribe {revision.confirmar_con}:</label>
            <input id="titular-borrar-escrito" type="text" value={escrito} autoComplete="off" spellCheck={false}
              className={coincide ? "coincide" : undefined}
              onChange={(e) => setEscrito(e.target.value)} />
            <div className="botones">
              <button type="button" className="plat-btn mini" onClick={onCerrar} disabled={busy}>Cancelar</button>
              <button type="button" className="plat-btn mini borrar" onClick={() => void borrar()} disabled={!listo}>
                {busy ? "Borrando…" : `Borrar ${revision.total} ${revision.total === 1 ? "dato" : "datos"} para siempre`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Atender la consulta o la supresión de UNA persona: buscarla por su correo
 *  (o el contacto de un proveedor por supermercado y número), bajar todo lo que
 *  hay de ella o anonimizarla. El procedimiento y los plazos (10 y 15 días
 *  hábiles) están en `docs/operacion.md` §11. */
export function PanelTitulares() {
  const [correo, setCorreo] = useState("");
  const [cliente, setCliente] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [referencia, setReferencia] = useState("");
  const [busy, setBusy] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [constancias, setConstancias] = useState<ConstanciaDeTitular[] | null>(null);

  // Las constancias se leen a pedido: leerlas deja una línea en la bitácora de
  // la plataforma, y abrir la consola no es mirarlas.
  const leer = () => {
    listarConstancias().then(setConstancias).catch(() => setConstancias([]));
  };
  const releer = () => { if (constancias !== null) leer(); };

  const pedido = (): TitularPedido | null => {
    const p: TitularPedido = { referencia: referencia.trim() || undefined };
    if (cliente.trim()) p.cliente = cliente.trim().toLowerCase();
    if (proveedor.trim()) {
      const n = Number(proveedor.trim());
      if (!Number.isInteger(n) || n <= 0 || !p.cliente) {
        setMensaje("Para el contacto de un proveedor: el código del supermercado y el número del proveedor.");
        return null;
      }
      p.proveedor_id = n;
    } else if (correo.includes("@")) {
      p.correo = correo.trim();
    } else if (correo.replace(/\D/g, "").length >= 7) {
      p.telefono = correo.trim();
    } else {
      setMensaje("Escribe el correo o el teléfono de la persona, o el supermercado y el número del proveedor.");
      return null;
    }
    return p;
  };

  const exportar = async () => {
    const p = pedido();
    if (!p || busy) return;
    setBusy(true);
    setMensaje(null);
    try {
      const n = await exportarTitular(p);
      setMensaje(`Bajó el archivo. Constancia #${n}.`);
      releer();
    } catch (err) {
      setMensaje(describeError(err, "No se pudo exportar."));
    } finally {
      setBusy(false);
    }
  };

  // La revisión: lo que se borraría, sin borrar nada. Abre la ventana de la
  // confirmación; borrar de verdad pasa sólo ahí.
  const [revision, setRevision] = useState<{ datos: RevisionDeSupresion; pedido: TitularPedido; id: string; vez: number } | null>(null);

  const revisar = async () => {
    const p = pedido();
    if (!p || busy) return;
    if (!p.referencia) {
      setMensaje("Para suprimir, escribe la referencia de la solicitud (el radicado o la fecha del correo).");
      return;
    }
    setBusy(true);
    setMensaje(null);
    setRevision(null);
    try {
      const datos = await revisarSupresion(p);
      const id = p.proveedor_id !== undefined ? String(p.proveedor_id) : (p.correo ?? p.telefono ?? "");
      setRevision({ datos, pedido: p, id, vez: Date.now() });
    } catch (err) {
      setMensaje(describeError(err, "No se pudo revisar."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="plat-editor">
        <div className="linea">
          <input type="text" value={correo} onChange={(e) => setCorreo(e.target.value)}
            placeholder="Correo o teléfono de la persona" aria-label="Correo o teléfono de la persona" />
        </div>
        <div className="linea">
          <input type="text" value={cliente} onChange={(e) => setCliente(e.target.value)}
            placeholder="Supermercado (código, opcional: limita la búsqueda)" aria-label="Código del supermercado" />
          <input type="text" inputMode="numeric" value={proveedor} onChange={(e) => setProveedor(e.target.value)}
            placeholder="N.º de proveedor (contacto de un proveedor)" aria-label="Número del proveedor" />
        </div>
        <div className="linea">
          <input type="text" value={referencia} onChange={(e) => setReferencia(e.target.value)}
            placeholder="Referencia de la solicitud (obligatoria para suprimir)" aria-label="Referencia de la solicitud" />
        </div>
        <div className="linea">
          <button type="button" className="plat-btn mini fuerte" onClick={exportar} disabled={busy}>
            {busy ? "Buscando…" : "Exportar sus datos"}
          </button>
          <button type="button" className="plat-btn mini" onClick={() => void revisar()} disabled={busy}>
            Revisar qué se borraría
          </button>
          {constancias === null && (
            <button type="button" className="plat-btn mini" onClick={leer}>Ver las constancias</button>
          )}
          {mensaje && <span className="error" role="status">{mensaje}</span>}
        </div>
      </div>
      {revision && (
        <ConfirmarBorrado
          key={revision.vez}
          revision={revision.datos}
          pedido={revision.pedido}
          identificador={revision.id}
          onCerrar={() => setRevision(null)}
          onRevisarDeNuevo={() => void revisar()}
          onBorrado={(texto) => {
            setRevision(null);
            setMensaje(texto);
            setCorreo("");
            releer();
          }}
        />
      )}
      {constancias && constancias.length === 0 && <p className="plat-nota">Todavía no se atendió a nadie.</p>}
      {constancias && constancias.length > 0 && (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Qué</th>
                <th>Persona (huella)</th>
                <th>Referencia</th>
                <th>Atendió</th>
              </tr>
            </thead>
            <tbody>
              {constancias.map((c) => (
                <tr key={c.id}>
                  <td className="cod">{c.id}</td>
                  <td>{c.tipo === "supresion" ? "Supresión" : "Consulta"}{c.sujeto === "contacto" ? " · contacto" : ""}</td>
                  <td className="cod">{c.huella}</td>
                  <td>{c.referencia ?? SIN_DATO}</td>
                  <td className="mut">
                    {c.atendido_por}
                    {c.atendido_en ? ` · ${diaEnColombia(c.atendido_en)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

