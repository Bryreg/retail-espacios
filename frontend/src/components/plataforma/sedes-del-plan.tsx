import { useCallback, useEffect, useState } from "react";
import { describeError } from "../../api/client";
import {
  agregarSedeAMano,
  anotarNumeroDeSede,
  cambiarCobroPorSede,
  contarSedesAhora,
  descartarCuentaPropuesta,
  descartarSolicitudDeSede,
  emitirCuentaPropuesta,
  getSedesDelPlanDeConsola,
  type CuentaPropuestaDeConsola,
  type SedesDelPlanDeConsola,
} from "../../api/plataforma";
import { fechaCorta, pesosEscritos, plata, plural, SIN_DATO } from "./formato";

/**
 * Consola › Cobros › «Sedes del plan» de un cliente (el cobro por sede,
 * 2026-11-27; dibujo 6, con el mes calendario). Abrirla LEE la base del
 * cliente —sus sedes dibujadas y lo que tiene en uso— y queda en su reporte de
 * transparencia (`sedes_del_plan`). Muestra:
 *
 * · si a este cliente se le cobra por sede, por qué y cómo se cambia;
 * · cada sede: en el plan este mes, cómo entró (con su 50 % si se agregó
 *   después del día 15), en uso, dibujada;
 * · la cuenta PROPUESTA del mes (la arma RECABRA al empezar el mes) con su
 *   detalle por sede, para emitirla afuera y registrarla aquí, o descartarla;
 * · lo que pidió el dueño (agregar una sede, una cotización) y «Agregar» al
 *   ver la transferencia.
 */
const ORIGEN_TXT: Record<string, string> = {
  al_encender: "en uso al encender la regla",
  cuenta: "por la cuenta del mes",
  activacion: "al activar",
  agregada: "agregada",
  operadora: "agregada en la consola",
};

function uso(u: { contratos: number; reservas: number; planogramas: number } | null): string {
  if (!u) return "no";
  const partes = [
    u.contratos ? plural(u.contratos, "contrato", "contratos") : "",
    u.reservas ? plural(u.reservas, "reserva", "reservas") : "",
    u.planogramas ? plural(u.planogramas, "planograma", "planogramas") : "",
  ].filter(Boolean);
  return `sí · ${partes.join(", ")}`;
}

export function SedesDelPlan({ slug, onCambio }: { slug: string; onCambio: () => void }) {
  const [datos, setDatos] = useState<SedesDelPlanDeConsola | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => { setVuelta((n) => n + 1); onCambio(); }, [onCambio]);

  useEffect(() => {
    let vivo = true;
    getSedesDelPlanDeConsola(slug)
      .then((d) => { if (vivo) { setDatos(d); setError(null); } })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudieron leer las sedes del plan.")); });
    return () => { vivo = false; };
  }, [slug, vuelta]);

  const hacer = async (que: () => Promise<unknown>, listo: string) => {
    setAviso(null);
    try {
      await que();
      setAviso(listo);
      recargar();
    } catch (e) {
      setAviso(describeError(e, "No se pudo."));
    }
  };

  if (error) return <div className="plat-aviso">{error}</div>;
  if (!datos) return <p className="plat-nota">Leyendo las sedes del plan (se lee la base del cliente)…</p>;
  const prop = datos.propuestas.find((p) => p.periodo === datos.periodo && p.estado !== "descartada") ?? null;
  const cuenta = datos.proxima.cuenta;
  return (
    <div className="plat-editor sp-cons" data-sedes-del-plan={slug}>
      <ReglaDelCliente datos={datos} onHecho={(t) => { setAviso(t); recargar(); }} />
      {datos.sin_contar && (
        <div className="calc" role="status" data-sin-contar-panel>
          <b>{datos.sin_contar.texto}</b>
          {datos.sin_contar.error ? ` Error: ${datos.sin_contar.error}.` : ""} Se reintenta en cada vuelta de
          mantenimiento{datos.sin_contar.avisado ? "; ya salió el correo a quienes operan" : ""}.
        </div>
      )}
      {datos.aplica && (
        <>
          <div className="cab">
            <div><span>En el plan este mes</span><b>{datos.en_el_plan}</b></div>
            <div><span>En uso (contratos, reservas o planogramas)</span><b>{datos.en_uso}</b></div>
            <div><span>Dibujadas</span><b>{datos.dibujadas}</b></div>
            <div><span>Período</span><b>mes calendario · mitad: día {datos.dia_de_la_mitad}</b></div>
          </div>
          <table>
            <thead><tr><th>Sede</th><th>En el plan</th><th>Cómo entró</th><th>En uso</th><th /></tr></thead>
            <tbody>
              {datos.sedes.map((s) => {
                const f = s.filas.find((x) => x.periodo === datos.periodo) ?? null;
                return (
                  <tr key={s.sede} data-sede-consola={s.sede}>
                    <td className="cod">{s.sede}</td>
                    <td>{s.en_plan ? `sí · desde ${fechaCorta(f?.desde ?? datos.hoy)}` : s.dibujada ? "no · dibujada, sin pagar" : "no"}</td>
                    <td>
                      {s.filas.length ? s.filas.map((x) => (
                        <div key={x.id}>
                          <span className="mut">{x.periodo}: </span>
                          {ORIGEN_TXT[x.origen] ?? x.origen}
                          {x.mitad && <> · <b>50 %</b></>}
                          {x.monto_cop ? ` · ${plata(x.monto_cop)}` : ""}
                          {x.medio ? ` ${x.medio === "en_linea" ? "en línea" : "transferencia"}` : ""}
                          {x.numero_cuenta ? ` · ${x.numero_cuenta}` : ""}
                          {x.en_papelera ? " · en la papelera" : ""}
                          {x.monto_cop && !x.numero_cuenta && (x.origen === "agregada" || x.origen === "operadora") && (
                            <NumeroDeCuenta id={x.id} onHecho={() => { setAviso(`Número anotado para ${s.sede}.`); recargar(); }} />
                          )}
                        </div>
                      )) : SIN_DATO}
                    </td>
                    <td>{uso(s.en_uso)}</td>
                    <td>
                      {!s.en_plan && s.dibujada && (
                        <AgregarAMano slug={slug} sede={s.sede}
                          sugerido={datos.solicitudes.find((x) => x.sede === s.sede)?.monto_cop ?? null}
                          onHecho={() => { setAviso(`${s.sede} quedó en el plan de este mes.`); recargar(); }} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {datos.solicitudes.length > 0 && (
            <div className="calc" data-solicitudes-de-sede>
              <b>Pedidos del dueño</b>
              {datos.solicitudes.map((x) => (
                <div key={x.id}>
                  {x.sede} · {x.medio === "cotizacion" ? "cotización" : x.medio === "en_linea" ? "en línea (esperando a Wompi)" : "transferencia"}
                  {x.monto_cop ? ` · ${plata(x.monto_cop)}${x.mitad ? " (50 %)" : ""}` : ""}
                  {x.es_activacion ? " · al activar" : ""} · {x.pedida_el ? fechaCorta(x.pedida_el) : ""} · {x.email ?? ""}{" "}
                  <button type="button" className="plat-btn mini" onClick={() => { void hacer(() => descartarSolicitudDeSede(x.id), "Pedido cerrado."); }}>
                    Cerrar sin agregar
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="calc" data-cuenta-propuesta>
            {prop ? (
              <Propuesta prop={prop} onHecho={(t) => { setAviso(t); recargar(); }} />
            ) : (
              <>
                <b>Cuenta de este mes</b> · todavía no se contó.{" "}
                <button type="button" className="plat-btn mini" onClick={() => { void hacer(() => contarSedesAhora(slug), "Cuenta propuesta armada."); }} data-contar-ahora>
                  Contar ahora
                </button>
                <div className="mut">
                  RECABRA la arma sola al empezar el mes, con las sedes en uso ese día. El primer mes de la regla no se
                  cuenta (no se cobra hacia atrás).
                </div>
              </>
            )}
            {cuenta && (
              <div className="mut" style={{ marginTop: 6 }}>
                Si se contara hoy: {plural(cuenta.sedes, "sede en uso", "sedes en uso")}
                {cuenta.sedes > 0 && !cuenta.cotizar
                  ? ` × ${plata(cuenta.valor_sede_en_linea_cop ?? cuenta.valor_sede_transferencia_cop)} = ${plata(cuenta.total_cop)}`
                    + (cuenta.descuento_transferencia_cop ? ` · por transferencia ${plata(cuenta.total_transferencia_cop)}` : "")
                    + (cuenta.descuento_pct ? ` · con el ${cuenta.descuento_pct} %` : "")
                  : cuenta.cotizar ? " · se cotiza" : ` · ${plata(0)}`}
                . Una sede en el plan sin uso ese día no se cobra; si ninguna está en uso, la cuenta sale en {plata(0)}.
              </div>
            )}
          </div>
        </>
      )}
      {aviso && <p className="plat-nota" role="status">{aviso}</p>}
    </div>
  );
}

function ReglaDelCliente({ datos, onHecho }: { datos: SedesDelPlanDeConsola; onHecho: (t: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const a = !datos.aplica;
  const guardar = async () => {
    if (!motivo.trim()) { setError("Escribe el motivo."); return; }
    try {
      await cambiarCobroPorSede(datos.slug, a, motivo.trim());
      setAbierto(false);
      onHecho(a ? "Ahora se le cobra por sede." : "Ya no se le cobra por sede: sigue con su suscripción como hoy.");
    } catch (e) {
      setError(describeError(e, "No se pudo cambiar."));
    }
  };
  return (
    <div className="calc" data-regla-por-sede={datos.aplica ? "si" : "no"}>
      <b>{datos.aplica ? "Se cobra por sede" : "No se cobra por sede"}</b>
      {datos.regla?.motivo ? ` · ${datos.regla.motivo}` : ""}
      {datos.regla ? <span className="mut"> ({datos.regla.origen === "operadora" ? datos.regla.cambiado_por : "lo decidió RECABRA al encender"})</span> : null}{" "}
      <button type="button" className="plat-btn mini" onClick={() => setAbierto((x) => !x)} data-cambiar-regla>
        {datos.aplica ? "Dejar de cobrarle por sede" : "Cobrarle por sede"}
      </button>
      {!datos.aplica && (
        <div className="mut">
          Sigue exactamente como hoy: la cantidad y el precio de su suscripción los escribe la operadora.
        </div>
      )}
      {abierto && (
        <div className="linea" style={{ marginTop: 6 }}>
          <label className="campo"><span>Motivo</span>
            <input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          <button type="button" className="plat-btn mini fuerte" onClick={() => { void guardar(); }}>Guardar</button>
          {error && <span className="error" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}

function Propuesta({ prop, onHecho }: { prop: CuentaPropuestaDeConsola; onHecho: (t: string) => void }) {
  const [numero, setNumero] = useState("");
  const [vence, setVence] = useState("");
  const [error, setError] = useState<string | null>(null);
  const unidad = prop.valor_sede_en_linea_cop ?? prop.valor_sede_transferencia_cop;
  const emitir = async () => {
    if (!numero.trim()) { setError("Escribe el número de la cuenta de cobro que emitiste."); return; }
    try {
      await emitirCuentaPropuesta(prop.id, { numero: numero.trim(), vence_el: vence || null });
      onHecho(`Cuenta ${numero.trim()} registrada en Cobros.`);
    } catch (e) {
      setError(describeError(e, "No se pudo registrar."));
    }
  };
  return (
    <div data-propuesta={prop.estado}>
      <b>Cuenta {prop.estado === "propuesta" ? "propuesta" : prop.estado === "emitida" ? "emitida" : "sin cobro"} · {prop.periodo}</b>
      {" "}· contada el {fechaCorta(prop.contada_el ?? "")} con las sedes en uso ese día
      <div>
        {prop.sedes_en_uso === 0
          ? <>Ninguna sede en uso: la cuenta sale en <b>{plata(0)}</b> (no hay nada que emitir).</>
          : prop.cotizar
            ? <>{plural(prop.sedes_en_uso, "sede en uso", "sedes en uso")}: el valor se cotiza.</>
            : <>
                {prop.detalle.map((d) => d.sede).join(", ")}: {plural(prop.sedes_en_uso, "sede en uso", "sedes en uso")} × {plata(unidad)} = <b>{plata(prop.total_cop)}</b>
                {prop.descuento_pct > 0 && ` (con el ${prop.descuento_pct} % por cantidad)`}
                {prop.descuento_transferencia_cop > 0 && <> · descuento por transferencia {plata(prop.descuento_transferencia_cop)} → <b>{plata(prop.total_cop - prop.descuento_transferencia_cop)}</b> por transferencia</>}
              </>}
      </div>
      {prop.estado === "propuesta" && (
        <div className="linea" style={{ marginTop: 6 }}>
          <label className="campo corto"><span>Número</span><input type="text" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="CC-0104" /></label>
          <label className="campo corto"><span>Vence</span><input type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
          <button type="button" className="plat-btn mini fuerte" onClick={() => { void emitir(); }} data-emitir-propuesta>Registrar la cuenta emitida</button>
          <button type="button" className="plat-btn mini" onClick={() => {
            void descartarCuentaPropuesta(prop.id).then(() => onHecho("Propuesta descartada: sus sedes salieron del plan del mes.")).catch((e) => setError(describeError(e, "No se pudo.")));
          }}>Descartar</button>
          {error && <span className="error" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}

function AgregarAMano({ slug, sede, sugerido, onHecho }: { slug: string; sede: string; sugerido: number | null; onHecho: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [referencia, setReferencia] = useState("");
  const [monto, setMonto] = useState(sugerido ? String(sugerido) : "");
  const [error, setError] = useState<string | null>(null);
  if (!abierto) {
    return <button type="button" className="plat-btn mini" onClick={() => setAbierto(true)} data-agregar-a-mano={sede}>Agregar</button>;
  }
  const guardar = async () => {
    if (!referencia.trim()) { setError("La referencia de la transferencia."); return; }
    try {
      const pesos = pesosEscritos(monto);
      await agregarSedeAMano(slug, { sede, referencia: referencia.trim(), monto_cop: pesos ? Math.round(pesos) : null });
      onHecho();
    } catch (e) {
      setError(describeError(e, "No se pudo agregar."));
    }
  };
  return (
    <div className="linea">
      <label className="campo corto"><span>Referencia</span><input type="text" value={referencia} onChange={(e) => setReferencia(e.target.value)} /></label>
      <label className="campo corto"><span>Pesos</span><input type="text" inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} /></label>
      <button type="button" className="plat-btn mini fuerte" onClick={() => { void guardar(); }}>Agregar</button>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  );
}

function NumeroDeCuenta({ id, onHecho }: { id: number; onHecho: () => void }) {
  const [numero, setNumero] = useState("");
  return (
    <span className="linea" style={{ display: "inline-flex", gap: 4, marginLeft: 6 }}>
      <input type="text" aria-label="Número de la cuenta de cobro" placeholder="Nº de la cuenta" value={numero}
        onChange={(e) => setNumero(e.target.value)} style={{ width: 110 }} />
      <button type="button" className="plat-btn mini" disabled={!numero.trim()}
        onClick={() => { void anotarNumeroDeSede(id, numero.trim()).then(onHecho); }}>Anotar</button>
    </span>
  );
}
