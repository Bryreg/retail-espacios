/* ============================================================================
   RECABRA · Plataforma — el cajón «Planes» de «Lo operativo» (2026-11-23)

   El plan de cada supermercado (gratis o pago) y las solicitudes de activación
   que mandan los dueños desde la app. «Activar plan» es lo que hace la
   operadora cuando ve entrar la transferencia: registra la suscripción (si el
   cliente no la tiene) y lo pasa a pago EN UN PASO; el sistema le escribe al
   dueño. «Bajar a gratis» no toca los contratos que ya existen: se siguen
   viendo y siguen corriendo; lo que se frena es hacer nuevos.

   Se pide recién al abrir el cajón, como la cartera de cobros: cada lectura
   deja una línea en el reporte de transparencia de todos los clientes.
   ========================================================================== */

import { useCallback, useEffect, useState } from "react";
import { describeError } from "../../api/client";
import {
  activarPlan, cambiarPlan, descartarSolicitud, getPlanes,
  type PlanDeConsola, type PlanesDeConsola, type UnidadCobro,
} from "../../api/plataforma";
import { diaEnColombia } from "../../utils/canon";
import { SIN_DATO, pesosEscritos, plata, plural } from "./formato";

export function usePlanes(activa: boolean, recarga: number) {
  const [planes, setPlanes] = useState<PlanesDeConsola | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    getPlanes()
      .then((p) => { if (vivo) { setPlanes(p); setError(null); } })
      .catch((err) => { if (vivo) setError(describeError(err, "No se pudieron leer los planes.")); });
    return () => { vivo = false; };
  }, [activa, recarga, vuelta]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return { planes, error, recargar };
}

const PLAN_TXT = (c: PlanDeConsola): string =>
  c.plan === "gratis" ? "Gratis" : c.sin_fila ? "Completo (de antes)" : "Pago";

/** «Activar plan»: la referencia del pago y, si falta, la suscripción. */
function EditorActivar({ fila, precio, onHecho, onCancelar }: {
  fila: PlanDeConsola;
  precio: PlanesDeConsola["precio"];
  /** `conSuscripcion`: se registró una suscripción nueva en el mismo paso. */
  onHecho: (conSuscripcion: boolean) => void;
  onCancelar: () => void;
}) {
  const [referencia, setReferencia] = useState("");
  const [valor, setValor] = useState(precio ? String(precio.valor_cop) : "");
  const [unidad, setUnidad] = useState<UnidadCobro>(precio?.unidad ?? "supermercado_mes");
  const [cantidad, setCantidad] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conSuscripcion = !fila.tiene_suscripcion;
  const pesos = pesosEscritos(valor);

  const guardar = async () => {
    if (busy) return;
    if (!referencia.trim()) { setError("Escribe la referencia del pago (la de la transferencia)."); return; }
    if (conSuscripcion && (pesos === null || pesos <= 0)) { setError("Escribe el valor pactado al mes, en pesos."); return; }
    setBusy(true);
    setError(null);
    try {
      await activarPlan(fila.slug, {
        referencia_pago: referencia.trim(),
        suscripcion: conSuscripcion
          ? { modo: "manual", valor_cop: Math.round(pesos ?? 0), unidad, cantidad: Math.max(1, Math.round(Number(cantidad) || 1)) }
          : null,
      });
      onHecho(conSuscripcion);
    } catch (err) {
      setError(describeError(err, "No se pudo activar el plan."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="plat-editor" data-activar-plan-consola={fila.slug}>
      <div className="linea">
        <label className="campo">
          <span>Referencia del pago</span>
          <input type="text" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="La de la transferencia" />
        </label>
        {conSuscripcion && (
          <>
            <label className="campo corto">
              <span>Valor al mes (pesos)</span>
              <input type="text" inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)} />
            </label>
            <label className="campo corto">
              <span>Se cobra</span>
              <select value={unidad} onChange={(e) => setUnidad(e.target.value as UnidadCobro)}>
                <option value="supermercado_mes">por supermercado</option>
                <option value="sede_mes">por sede</option>
              </select>
            </label>
            {unidad === "sede_mes" && (
              <label className="campo corto">
                <span>Sedes</span>
                <input type="text" inputMode="numeric" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
              </label>
            )}
          </>
        )}
      </div>
      <p className="plat-nota" style={{ margin: "var(--s2) 0" }}>
        {conSuscripcion
          ? <>Registra la suscripción (manual{pesos ? `, ${plata(Math.round(pesos))} al mes` : ""}) y pasa el cliente a pago. Los datos de facturación y las retenciones se completan en el cajón Cobros.</>
          : "Ya tiene suscripción: sólo se pasa a pago."}{" "}
        Al dueño le llega un correo: «Su plan de RECABRA está activo».
      </p>
      <div className="linea">
        <button type="button" className="plat-btn mini fuerte" onClick={guardar} disabled={busy}>
          {busy ? "Activando…" : "Activar plan"}
        </button>
        <button type="button" className="plat-btn mini" onClick={onCancelar} disabled={busy}>Cancelar</button>
        {error && <span className="error" role="alert">{error}</span>}
      </div>
    </div>
  );
}

/** «Bajar a gratis» o «Pasar a pago» a mano, con motivo (sin pago ni correo). */
function EditorCambiar({ fila, a, onHecho, onCancelar }: {
  fila: PlanDeConsola; a: "gratis" | "pago"; onHecho: () => void; onCancelar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guardar = async () => {
    if (busy) return;
    if (!motivo.trim()) { setError("Escribe el motivo: queda en el historial."); return; }
    setBusy(true);
    setError(null);
    try {
      await cambiarPlan(fila.slug, a, motivo.trim());
      onHecho();
    } catch (err) {
      setError(describeError(err, "No se pudo cambiar el plan."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="plat-editor" data-cambiar-plan-consola={fila.slug}>
      <div className="linea">
        <label className="campo">
          <span>Motivo</span>
          <input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
      </div>
      <p className="plat-nota" style={{ margin: "var(--s2) 0" }}>
        {a === "gratis"
          ? "En plan gratis los contratos que ya tiene se siguen viendo y siguen corriendo; no puede hacer nuevos. No es «sólo lectura»: el plano y lo demás siguen andando."
          : "Pasa a pago sin registrar un pago ni avisar por correo (una cortesía, deshacer un error). Para un pago, «Activar plan»."}
      </p>
      <div className="linea">
        <button type="button" className="plat-btn mini fuerte" onClick={guardar} disabled={busy}>
          {busy ? "Guardando…" : a === "gratis" ? "Bajar a gratis" : "Pasar a pago"}
        </button>
        <button type="button" className="plat-btn mini" onClick={onCancelar} disabled={busy}>Cancelar</button>
        {error && <span className="error" role="alert">{error}</span>}
      </div>
    </div>
  );
}

export function TablaPlanes({ planes, error, onCambio, onSuscripcion, soloSolicitudes = false, deUnCliente = false }: {
  planes: PlanesDeConsola | null;
  error: string | null;
  onCambio: () => void;
  /** «Activar plan» registró una suscripción: la cartera de cobros cambió. */
  onSuscripcion: () => void;
  /** Sólo las solicitudes de activación, sin la tabla del plan de cada
   *  cliente («Hoy» de la consola, 2026-11-24). */
  soloSolicitudes?: boolean;
  /** La tabla de UN cliente (su ficha, 2026-11-24): las solicitudes sólo si
   *  hay una pendiente, y sin el título «El plan de cada cliente». */
  deUnCliente?: boolean;
}) {
  // `desde`: la fila donde se tocó «Activar plan». El formulario se abre ahí
  // mismo —en la solicitud o en la fila del plan—, no en la otra tabla.
  const [abierto, setAbierto] = useState<{ slug: string; que: "activar" | "gratis" | "pago"; desde?: "solicitud" } | null>(null);
  const [descartando, setDescartando] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (error) return <div className="plat-aviso">{error}</div>;
  if (planes === null) return <p className="plat-nota">Cargando los planes…</p>;

  const pendientes = planes.solicitudes.filter((s) => s.estado === "pendiente");
  const hecho = (conSuscripcion = false) => {
    setAbierto(null);
    onCambio();
    if (conSuscripcion) onSuscripcion();
  };
  const descartar = async (id: number) => {
    setDescartando(id);
    setAviso(null);
    try {
      await descartarSolicitud(id);
      onCambio();
    } catch (err) {
      setAviso(describeError(err, "No se pudo cerrar la solicitud."));
    } finally {
      setDescartando(null);
    }
  };

  return (
    <div data-planes-consola>
      {!(deUnCliente && pendientes.length === 0) && (<>
      <h4 style={{ margin: "0 0 var(--s2)", fontSize: "var(--t-sm)", fontWeight: 700 }}>
        Solicitudes de activación · {plural(pendientes.length, "pendiente", "pendientes")}
      </h4>
      {aviso && <div className="plat-aviso" role="alert">{aviso}</div>}
      {pendientes.length === 0 ? (
        <p className="plat-nota">Nadie está esperando la activación.</p>
      ) : (
        <div className="tabla-scroll">
          <table>
            <thead><tr><th>Cliente</th><th>Quién la pidió</th><th>Cuándo</th><th /></tr></thead>
            <tbody>
              {pendientes.map((s) => {
                const fila = planes.clientes.find((c) => c.slug === s.cliente_slug);
                const aqui = abierto?.slug === s.cliente_slug && abierto.que === "activar" && abierto.desde === "solicitud";
                return (
                <tr key={s.id} data-solicitud={s.cliente_slug}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{s.cliente_nombre ?? s.cliente_slug}</div><span className="cod">{s.cliente_slug}</span>
                    {aqui && fila && (
                      <EditorActivar fila={fila} precio={planes.precio} onHecho={hecho} onCancelar={() => setAbierto(null)} />
                    )}
                  </td>
                  <td className="cod">{s.email}</td>
                  <td className="cod">{s.creada_en ? diaEnColombia(s.creada_en) : SIN_DATO}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button type="button" className="plat-btn mini" aria-expanded={aqui}
                      onClick={() => setAbierto(aqui ? null : { slug: s.cliente_slug, que: "activar", desde: "solicitud" })}>Activar plan</button>{" "}
                    <button type="button" className="plat-btn mini" disabled={descartando === s.id}
                      onClick={() => { void descartar(s.id); }}>{descartando === s.id ? "Cerrando…" : "Cerrar sin activar"}</button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      </>)}
      {!soloSolicitudes && (<>
      {!deUnCliente && <h4 style={{ margin: "var(--s3) 0 var(--s2)", fontSize: "var(--t-sm)", fontWeight: 700 }}>El plan de cada cliente</h4>}
      <div className="tabla-scroll">
        <table>
          <thead><tr><th>Cliente</th><th>Plan</th><th>Último cambio</th><th /></tr></thead>
          <tbody>
            {planes.clientes.map((c) => (
              <tr key={c.slug} data-plan-de={c.slug}>
                <td>
                  <div style={{ fontWeight: 600 }}>{c.nombre}</div>
                  <span className="cod">{c.slug}</span>
                  {!c.activo && <span className="mut"> · archivado</span>}
                  {abierto?.slug === c.slug && abierto.que === "activar" && abierto.desde !== "solicitud" && (
                    <EditorActivar fila={c} precio={planes.precio} onHecho={hecho} onCancelar={() => setAbierto(null)} />
                  )}
                  {abierto?.slug === c.slug && abierto.que !== "activar" && (
                    <EditorCambiar fila={c} a={abierto.que} onHecho={() => hecho()} onCancelar={() => setAbierto(null)} />
                  )}
                </td>
                <td data-plan={c.plan}>
                  {PLAN_TXT(c)}
                  {c.solicitud_pendiente && <span className="mut"> · pidió activar</span>}
                </td>
                <td className="cod">
                  {c.cambiado_en ? `${diaEnColombia(c.cambiado_en)} · ${c.cambiado_por ?? SIN_DATO}` : SIN_DATO}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {c.plan === "gratis" ? (
                    <>
                      <button type="button" className="plat-btn mini"
                        onClick={() => setAbierto(abierto?.slug === c.slug && abierto.que === "activar" ? null : { slug: c.slug, que: "activar" })}>
                        Activar plan
                      </button>{" "}
                      <button type="button" className="plat-btn mini"
                        onClick={() => setAbierto(abierto?.slug === c.slug && abierto.que === "pago" ? null : { slug: c.slug, que: "pago" })}>
                        Pasar a pago sin pago
                      </button>
                    </>
                  ) : c.base_principal ? (
                    <span className="mut">siempre completo</span>
                  ) : (
                    <button type="button" className="plat-btn mini"
                      onClick={() => setAbierto(abierto?.slug === c.slug && abierto.que === "gratis" ? null : { slug: c.slug, que: "gratis" })}>
                      Bajar a gratis
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>)}
    </div>
  );
}
