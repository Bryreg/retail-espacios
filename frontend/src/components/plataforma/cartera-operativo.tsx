/* ============================================================================
   RECABRA · Plataforma — lo operativo (capítulo 1.6 de la cartera)

   Estados de cuenta y solicitudes de supresión **existen y tienen su lugar,
   pero no son análisis: son operaciones** (guion §1.5). Por eso viven en un
   cajón plegado al final del documento, con su conteo en el resumen, y lo
   único que sube a la historia es el chip de estado en la fila del cliente.

   Es la MISMA funcionalidad de la consola anterior, mudada sin cambiarle una
   regla de comportamiento:

     · cambiar el estado de cuenta con **motivo obligatorio** (también al
       reactivar) y **confirmación** antes del PATCH;
     · atender una supresión con **nota obligatoria** y confirmación, con el
       aviso de que acá no se borra nada;
     · el enlace al **reporte de transparencia** de cada cliente, que se
       enlaza y no se rediseña.

   Y desde el 2026-09-23, el ciclo de vida de cada cliente —pedido del dueño
   de la plataforma, que tenía cinco clientes y trabaja en uno—: **renombrar**
   (sólo el nombre visible; el código no cambia), **archivar** / **reactivar**
   (reversible, con motivo) y **borrar** (irreversible: sólo un cliente ya
   archivado, nunca el de la base principal, escribiendo su código). Cada
   paso pide confirmación con lo que va a pasar dicho en palabras.

   «Pasar a la base principal» —los datos de un cliente reemplazan a los del
   principal— estuvo acá del 2026-09-23 al 2026-10-02: sirvió UNA vez, para que
   el supermercado real, que vivía como `pepito`, quedara como Galerías. Hecha
   la mudanza, el botón sólo servía para pisar por error los datos reales de
   Galerías, así que salió; el código queda en `backend/app/services/traspaso.py`,
   sin botón ni ruta.

   Desde C1 (2026-10-13) la tabla de estados dice también el MODO de cobro de
   cada cliente —exento, manual o automático—, que sale de la cartera de
   cobros (`cartera-cobros.tsx`). «Por» puede decir `sistema:cobranza`: es el
   estado que el sistema levantó tras un pago que la operadora registró.

   El botón de confirmar va en TINTA, no en amarillo: el único amarillo de
   esta pantalla es la llamada #1 de la cola, y un cajón plegado no compite
   con ella.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from "react";
import { describeError } from "../../api/client";
import {
  ESTADOS_CUENTA,
  archivarCliente,
  borrarCliente,
  mudarClienteABasePropia,
  getSaludPlataforma,
  patchEstadoCliente,
  reactivarCliente,
  renombrarCliente,
  type ClientePlataforma,
  type EstadoCuenta,
  type SaludPlataforma,
} from "../../api/plataforma";
import {
  atenderSupresion,
  getSolicitudesSupresion,
  type SolicitudSupresion,
} from "../../api/derechos";
import { ESTADO_CUENTA_TXT, SIN_DATO, plural } from "./formato";
import { useListaLarga } from "./lista-larga";
import { diaEnColombia } from "../../utils/canon";
import { fechaCorta } from "../../utils/propuesta";

const etiquetaSupresion = (e: SolicitudSupresion["estado"]): string =>
  e === "pendiente" ? "pendiente" : e === "atendida" ? "atendida" : "rechazada";

// ─── Estado de cuenta ──────────────────────────────────────────────────────

function EditorEstado({
  fila,
  onGuardado,
  onCancelar,
}: {
  fila: ClientePlataforma;
  onGuardado: (patch: Pick<ClientePlataforma, "estado" | "motivo" | "cambiado_en" | "cambiado_por">) => void;
  onCancelar: () => void;
}) {
  const [estado, setEstado] = useState<EstadoCuenta>(fila.estado);
  const [motivo, setMotivo] = useState(fila.motivo ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    if (!motivo.trim()) {
      setError("El motivo es obligatorio.");
      return;
    }
    const seguro = confirm(
      `¿Cambiar "${fila.nombre}" (${fila.slug}) a "${ESTADO_CUENTA_TXT[estado] ?? estado}"?\n\nMotivo: ${motivo.trim()}`
    );
    if (!seguro) return;
    setBusy(true);
    setError(null);
    try {
      const r = await patchEstadoCliente(fila.slug, { estado, motivo: motivo.trim() });
      onGuardado({ estado: r.estado, motivo: r.motivo, cambiado_en: r.cambiado_en, cambiado_por: r.cambiado_por });
    } catch (err) {
      setError(describeError(err, "No se pudo cambiar el estado."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="plat-editor">
      <div className="linea">
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoCuenta)}
          aria-label={`Nuevo estado de cuenta de ${fila.nombre}`}
        >
          {ESTADOS_CUENTA.map((e) => (
            <option key={e} value={e}>
              {ESTADO_CUENTA_TXT[e] ?? e}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Motivo (obligatorio, también al reactivar)"
          aria-label={`Motivo del cambio de estado de ${fila.nombre}`}
        />
      </div>
      <p className="plat-nota" style={{ margin: "0 0 var(--s2)" }}>
        El motivo lo lee la dueña del supermercado en su suscripción: sin montos ni datos de la deuda que no
        quieras que vea quien esté al lado de ella.
      </p>
      <div className="linea">
        <button type="button" className="plat-btn mini fuerte" onClick={guardar} disabled={busy}>
          {busy ? "Guardando…" : "Confirmar"}
        </button>
        <button type="button" className="plat-btn mini" onClick={onCancelar} disabled={busy}>
          Cancelar
        </button>
        {error && <span className="error">{error}</span>}
      </div>
    </div>
  );
}

// ─── El ciclo de vida: renombrar, archivar, reactivar, borrar ──────────────

type AccionCiclo = "renombrar" | "archivar" | "reactivar" | "borrar" | "mudar";

/** Lo que cada acción le cuenta a quien está por confirmarla. */
function confirmacionDe(
  accion: AccionCiclo,
  fila: ClientePlataforma,
  valor: string,
): string {
  const quien = `«${fila.nombre}» (${fila.slug})`;
  if (accion === "renombrar") {
    return `¿Renombrar ${quien} a «${valor}»?\n\nEl código no cambia: nadie pierde la sesión.`;
  }
  if (accion === "archivar") {
    return (
      `¿Archivar ${quien}?\n\nNadie va a poder entrar, deja de aparecer en el ingreso y en el ` +
      `análisis de la consola, y sus datos quedan intactos. Se puede reactivar.\n\nMotivo: ${valor}`
    );
  }
  if (accion === "reactivar") {
    return `¿Reactivar ${quien}?\n\nSus usuarios vuelven a poder entrar.\n\nMotivo: ${valor}`;
  }
  if (accion === "mudar") {
    return (
      `¿Pasar ${quien} a una base propia?\n\nSus datos se copian a una base aparte de la del registro. ` +
      `Mientras se copia nadie puede entrar a ese supermercado (puede tardar unos minutos) y los que ` +
      `estaban adentro vuelven a entrar con su cuenta. No se borra nada: la base principal queda como ` +
      `estaba, de respaldo.\n\nNo lo hagas durante un despliegue.`
    );
  }
  return (
    `¿Borrar ${quien} PARA SIEMPRE?\n\nSe elimina su base —sedes, planos, contratos, proveedores— ` +
    `y sus usuarios pierden el acceso. No hay forma de deshacerlo.`
  );
}

function EditorCiclo({
  fila,
  accion,
  onHecho,
  onCancelar,
}: {
  fila: ClientePlataforma;
  accion: AccionCiclo;
  /** El cambio a mezclar en la fila, o `null` si la fila se borró. */
  onHecho: (patch: Partial<ClientePlataforma> | null) => void;
  onCancelar: () => void;
}) {
  const [texto, setTexto] = useState(accion === "renombrar" ? fila.nombre : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valor = accion === "renombrar" ? texto.replace(/\s+/g, " ").trim() : texto.trim();
  // Borrar se confirma escribiendo el código de ESTE cliente.
  const codigoOk = accion === "borrar" || accion === "mudar" ? valor.toLowerCase() === fila.slug : true;

  const guardar = async () => {
    if (!valor) {
      setError(accion === "renombrar" ? "El nombre no puede quedar vacío." : "El motivo es obligatorio.");
      return;
    }
    if (!codigoOk) {
      setError(`Escribe el código exacto: ${fila.slug}`);
      return;
    }
    if (!confirm(confirmacionDe(accion, fila, valor))) return;
    setBusy(true);
    setError(null);
    try {
      if (accion === "renombrar") onHecho({ nombre: (await renombrarCliente(fila.slug, valor)).nombre });
      else if (accion === "archivar") onHecho({ activo: (await archivarCliente(fila.slug, valor)).activo });
      else if (accion === "reactivar") onHecho({ activo: (await reactivarCliente(fila.slug, valor)).activo });
      else if (accion === "mudar") {
        await mudarClienteABasePropia(fila.slug, valor);
        onHecho({ en_base_principal: false, activo: true });
      } else {
        await borrarCliente(fila.slug, valor);
        onHecho(null);
      }
    } catch (err) {
      setError(describeError(err, "No se pudo completar."));
    } finally {
      setBusy(false);
    }
  };

  const placeholder =
    accion === "renombrar" ? "Nombre visible del cliente"
    : accion === "borrar" || accion === "mudar" ? `Escribe ${fila.slug} para confirmar`
    : "Motivo (obligatorio)";
  const boton =
    accion === "renombrar" ? "Guardar nombre"
    : accion === "archivar" ? "Confirmar archivo"
    : accion === "reactivar" ? "Confirmar reactivación"
    : accion === "mudar" ? (busy ? "Copiando…" : "Pasar a base propia")
    : "Borrar para siempre";

  return (
    <div className="plat-editor">
      {accion === "renombrar" && (
        <p className="plat-nota" style={{ margin: "0 0 var(--s2)" }}>
          Cambia sólo el nombre que se ve. El código <span className="cod">{fila.slug}</span> no cambia.
        </p>
      )}
      {accion === "archivar" && (
        <p className="plat-nota" style={{ margin: "0 0 var(--s2)" }}>
          Nadie entra, sale del ingreso y del análisis, y los datos quedan intactos. Se deshace con «Reactivar».
        </p>
      )}
      {accion === "mudar" && (
        <p className="plat-nota" style={{ margin: "0 0 var(--s2)" }}>
          Copia los datos de «{fila.nombre}» a una base aparte de la del registro. Mientras copia nadie entra a
          ese supermercado; al terminar, todos vuelven a entrar con su cuenta. No borra nada.
        </p>
      )}
      {accion === "borrar" && (
        <p className="plat-nota plat-peligro" style={{ margin: "0 0 var(--s2)" }}>
          Borra la base de «{fila.nombre}» con todo lo que tiene. <b>No se puede deshacer.</b>
        </p>
      )}
      <div className="linea">
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={placeholder}
          aria-label={`${boton}: ${fila.nombre}`}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className="linea">
        <button
          type="button"
          className={`plat-btn mini ${accion === "borrar" ? "peligro" : "fuerte"}`}
          onClick={guardar}
          disabled={busy || !valor || !codigoOk}
        >
          {busy ? "Un momento…" : boton}
        </button>
        <button type="button" className="plat-btn mini" onClick={onCancelar} disabled={busy}>
          Cancelar
        </button>
        {error && <span className="error">{error}</span>}
      </div>
    </div>
  );
}

export function TablaEstados({
  clientes,
  modos,
  error,
  abierto,
  onAbrir,
  onGuardado,
  onBorrado,
  onCicloCambiado,
  enlaceReporte,
  onFicha,
  buscarAlAbrir,
}: {
  clientes: ClientePlataforma[] | null;
  /** Slug → «exento» / «manual» / «automático», de la cartera de cobros (C1).
   *  `null` mientras no llegó: la columna dice «—», no inventa un modo. */
  modos: Map<string, string> | null;
  error: string | null;
  /** El slug en edición, o `null`. Lo maneja la página porque «Revisar la
   *  conexión» de la cola abre esta fila desde afuera. */
  abierto: string | null;
  onAbrir: (slug: string | null) => void;
  onGuardado: (slug: string, patch: Partial<ClientePlataforma>) => void;
  /** La fila se borró para siempre: sale de la lista. */
  onBorrado: (slug: string) => void;
  /** Cambió qué clientes cuentan (archivar, reactivar, borrar, renombrar):
   *  el análisis de arriba se vuelve a pedir. */
  onCicloCambiado: () => void;
  enlaceReporte: (slug: string) => void;
  /** Abre la ficha del cliente (2026-11-24). Sin ella, la fila no la ofrece:
   *  es la que se ve DENTRO de la ficha. */
  onFicha?: (slug: string) => void;
  /** Lo que se buscó en la barra de la consola, para arrancar filtrada. */
  buscarAlAbrir?: string;
}) {
  // Qué editor del ciclo está abierto, y en qué fila. Local: nadie de afuera
  // abre estos, a diferencia del de estado.
  const [ciclo, setCiclo] = useState<{ slug: string; accion: AccionCiclo } | null>(null);
  const abrirCiclo = (slug: string, accion: AccionCiclo) => {
    onAbrir(null);
    setCiclo((actual) => (actual?.slug === slug && actual.accion === accion ? null : { slug, accion }));
  };

  // Con muchos clientes: cuáles se miran (todos, los que nadie usa, los
  // archivados), buscar por nombre o código y ver de a 25. La fila que alguien
  // abrió —desde acá o desde la cola de llamadas— se ve siempre.
  const [cuales, setCuales] = useState<CualesClientes>("todos");
  const todos = clientes ?? VACIO;
  const sinUso = useMemo(() => todos.filter((c) => c.sin_uso).length, [todos]);
  const archivados = useMemo(() => todos.filter((c) => !c.activo).length, [todos]);
  const elegidos = useMemo(
    () =>
      cuales === "sin_uso"
        ? todos.filter((c) => c.sin_uso)
        : cuales === "archivados"
          ? todos.filter((c) => !c.activo)
          : todos,
    [todos, cuales]
  );
  const fija = useCallback(
    (c: ClientePlataforma) => c.slug === abierto || c.slug === ciclo?.slug,
    [abierto, ciclo]
  );
  const lista = useListaLarga(elegidos, textoDelCliente, {
    rotulo: "Buscar",
    fija,
    inicial: buscarAlAbrir,
    filtro:
      sinUso > 0 || archivados > 0 || cuales !== "todos" ? (
        <label>
          Ver{" "}
          <select value={cuales} onChange={(e) => setCuales(e.target.value as CualesClientes)}>
            <option value="todos">todos</option>
            <option value="sin_uso">sin uso ({sinUso})</option>
            <option value="archivados">archivados ({archivados})</option>
          </select>
        </label>
      ) : undefined,
  });

  if (error) return <div className="plat-aviso">{error}</div>;
  if (clientes === null) return <p className="plat-nota">Cargando los estados de cuenta…</p>;
  if (clientes.length === 0) return <p className="plat-nota">No hay clientes en el registro todavía.</p>;

  return (
    <>
    {lista.buscador}
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Estado</th>
            <th>Modo</th>
            <th>Último ingreso</th>
            <th>Motivo</th>
            <th>Cambiado</th>
            <th>Por</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lista.visibles.map((c) => (
            <tr key={c.slug} id={`plat-estado-${c.slug}`} className={c.activo ? undefined : "plat-archivado"}>
              <td>
                {onFicha ? (
                  <button type="button" className="plat-enlace" onClick={() => onFicha(c.slug)} data-abrir-ficha={c.slug}
                    title={`Abrir la ficha de ${c.nombre}`}>
                    {c.nombre}
                  </button>
                ) : (
                  <div style={{ fontWeight: 600 }}>{c.nombre}</div>
                )}
                <div className="cod mut">
                  {c.slug}
                  {!c.activo && " · archivado"}
                  {c.base_principal && (c.en_base_principal === false ? " · cliente original" : " · base principal")}
                </div>
                {abierto === c.slug && (
                  <EditorEstado
                    fila={c}
                    onCancelar={() => onAbrir(null)}
                    onGuardado={(patch) => {
                      onGuardado(c.slug, patch);
                      onAbrir(null);
                    }}
                  />
                )}
                {ciclo?.slug === c.slug && (
                  <EditorCiclo
                    key={ciclo.accion}
                    fila={c}
                    accion={ciclo.accion}
                    onCancelar={() => setCiclo(null)}
                    onHecho={(patch) => {
                      setCiclo(null);
                      if (patch === null) onBorrado(c.slug);
                      else onGuardado(c.slug, patch);
                      onCicloCambiado();
                    }}
                  />
                )}
              </td>
              <td>{ESTADO_CUENTA_TXT[c.estado] ?? c.estado}</td>
              <td>{modos?.get(c.slug) ?? SIN_DATO}</td>
              <td>
                <UltimoIngreso fila={c} />
              </td>
              <td>{c.motivo ?? SIN_DATO}</td>
              <td className="cod">{c.cambiado_en ? diaEnColombia(c.cambiado_en) : SIN_DATO}</td>
              <td className="cod">{c.cambiado_por ?? SIN_DATO}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button
                  type="button"
                  className="plat-btn mini"
                  onClick={() => {
                    setCiclo(null);
                    onAbrir(abierto === c.slug ? null : c.slug);
                  }}
                >
                  {abierto === c.slug ? "Cerrar" : "Cambiar"}
                </button>{" "}
                <button type="button" className="plat-btn mini" onClick={() => abrirCiclo(c.slug, "renombrar")}>
                  Renombrar
                </button>{" "}
                {c.activo ? (
                  <button type="button" className="plat-btn mini" onClick={() => abrirCiclo(c.slug, "archivar")}>
                    Archivar
                  </button>
                ) : (
                  <button type="button" className="plat-btn mini" onClick={() => abrirCiclo(c.slug, "reactivar")}>
                    Reactivar
                  </button>
                )}{" "}
                {c.activo && c.en_base_principal && (
                  <>
                    <button
                      type="button"
                      className="plat-btn mini"
                      onClick={() => abrirCiclo(c.slug, "mudar")}
                      title="Copia sus datos a una base aparte de la del registro. No borra nada."
                    >
                      Pasar a base propia
                    </button>{" "}
                  </>
                )}
                {!c.activo && !c.base_principal && (
                  <>
                    <button
                      type="button"
                      className="plat-btn mini peligro"
                      onClick={() => abrirCiclo(c.slug, "borrar")}
                      title="Borra la base de este cliente para siempre. Sólo se ofrece con el cliente archivado."
                    >
                      Borrar
                    </button>{" "}
                  </>
                )}
                <button
                  type="button"
                  className="plat-btn mini"
                  onClick={() => enlaceReporte(c.slug)}
                  title="Reporte de transparencia: qué toma la plataforma de este cliente, cómo lo calcula y, en modo operador, quién de RECABRA lo consultó."
                >
                  Reporte
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {lista.pie}
    </>
  );
}

type CualesClientes = "todos" | "sin_uso" | "archivados";
const VACIO: ClientePlataforma[] = [];
const textoDelCliente = (c: ClientePlataforma): string => `${c.nombre} ${c.slug}`;

/** Cuándo entró alguien por última vez, y si la cuenta está sin uso. Sale del
 *  registro (no de la base del cliente) y no dice quién. */
function UltimoIngreso({ fila }: { fila: ClientePlataforma }) {
  return (
    <>
      <div>{fila.ultimo_ingreso ? fechaCorta(fila.ultimo_ingreso) : "Nadie entró todavía"}</div>
      {fila.sin_uso && (
        <div className="mut">
          <span className="plat-chip plat-chip--suave">sin uso</span>{" "}
          {fila.dias_sin_ingreso !== null ? plural(fila.dias_sin_ingreso, "día", "días") : ""}
        </div>
      )}
      {fila.archivar_desde && <div className="mut">Avisado: se elimina el {fechaCorta(fila.archivar_desde)}</div>}
    </>
  );
}

// ─── Capacidad y altas en espera ───────────────────────────────────────────
//
// Lo que quien opera necesita ver cuando hay publicidad andando: cuánto de las
// conexiones y de los motores está usando el servicio, y qué supermercados
// quedaron en lista de espera porque el alta llegó con un tope alcanzado. El
// aviso le llega también por correo; acá queda aunque el correo no haya salido.

export function useSalud(activa: boolean) {
  const [salud, setSalud] = useState<SaludPlataforma | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    getSaludPlataforma()
      .then((s) => {
        if (vivo) setSalud(s);
      })
      .catch((e) => {
        if (vivo) setError(describeError(e, "No se pudo leer la capacidad."));
      });
    return () => {
      vivo = false;
    };
  }, [activa]);
  return { salud, error };
}

export function PanelCapacidad({ salud, error }: { salud: SaludPlataforma | null; error: string | null }) {
  if (error) return <div className="plat-aviso">{error}</div>;
  if (salud === null) return <p className="plat-nota">Cargando la capacidad…</p>;
  const m = salud.motores;
  return (
    <>
      <p className="plat-nota" style={{ marginTop: 0 }}>
        Ahora mismo: <b>{m.conexiones}</b>
        {m.tope_conexiones > 0 ? ` de ${m.tope_conexiones}` : ""} conexiones a bases de clientes y{" "}
        <b>{m.abiertos}</b>
        {m.tope_motores > 0 ? ` de ${m.tope_motores}` : ""} supermercados con su base abierta.
        {salud.clientes_degradados.length > 0 &&
          ` Con la base sin responder: ${salud.clientes_degradados.join(", ")}.`}
      </p>
      {salud.altas_en_espera.length === 0 ? (
        <p className="plat-nota">Nadie quedó en lista de espera.</p>
      ) : (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Supermercado</th>
                <th>Correo</th>
                <th>Llegó</th>
              </tr>
            </thead>
            <tbody>
              {salud.altas_en_espera.map((a) => (
                <tr key={`${a.slug}-${a.creado_en}`}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{a.nombre}</div>
                    <div className="cod mut">{a.slug}</div>
                  </td>
                  <td>{a.email}</td>
                  <td>{fechaCorta(diaEnColombia(a.creado_en))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ─── Solicitudes de supresión ──────────────────────────────────────────────

function EditorSupresion({
  fila,
  onGuardado,
  onCancelar,
}: {
  fila: SolicitudSupresion;
  onGuardado: (actualizada: SolicitudSupresion) => void;
  onCancelar: () => void;
}) {
  const [estado, setEstado] = useState<"atendida" | "rechazada">("atendida");
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    if (!nota.trim()) {
      setError("La nota es obligatoria.");
      return;
    }
    const seguro = confirm(
      `¿Marcar la solicitud de "${fila.cliente_slug}" como "${etiquetaSupresion(estado)}"?\n\n` +
        `Nota: ${nota.trim()}\n\n` +
        "Esto NO borra nada: la supresión real, si corresponde, se ejecuta a mano, fuera del sistema."
    );
    if (!seguro) return;
    setBusy(true);
    setError(null);
    try {
      onGuardado(await atenderSupresion(fila.id, { estado, nota: nota.trim() }));
    } catch (err) {
      setError(describeError(err, "No se pudo actualizar la solicitud."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="plat-editor">
      <div className="linea">
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as "atendida" | "rechazada")}
          aria-label={`Resolución de la solicitud de ${fila.cliente_slug}`}
        >
          <option value="atendida">Atendida</option>
          <option value="rechazada">Rechazada</option>
        </select>
        <input
          type="text"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Nota (obligatoria)"
          aria-label={`Nota de la solicitud de ${fila.cliente_slug}`}
        />
      </div>
      <div className="linea">
        <button type="button" className="plat-btn mini fuerte" onClick={guardar} disabled={busy}>
          {busy ? "Guardando…" : "Confirmar"}
        </button>
        <button type="button" className="plat-btn mini" onClick={onCancelar} disabled={busy}>
          Cancelar
        </button>
        {error && <span className="error">{error}</span>}
      </div>
    </div>
  );
}

/** Las supresiones se leen acá adentro y no en la página: es el único dato de
 *  la cartera que no depende del periodo ni del consolidado, y tenerlo junto a
 *  su tabla evita un estado más arriba que nadie más mira. */
export function useSupresiones() {
  const [filas, setFilas] = useState<SolicitudSupresion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    getSolicitudesSupresion()
      .then((r) => {
        if (vivo) setFilas(r);
      })
      .catch((err) => {
        if (vivo) setError(describeError(err, "No se pudo leer las solicitudes de supresión."));
      });
    return () => {
      vivo = false;
    };
  }, []);

  return { filas, error, setFilas };
}

export function TablaSupresiones({
  filas,
  error,
  setFilas,
}: {
  filas: SolicitudSupresion[] | null;
  error: string | null;
  setFilas: React.Dispatch<React.SetStateAction<SolicitudSupresion[] | null>>;
}) {
  const [abierto, setAbierto] = useState<number | null>(null);

  if (error) return <div className="plat-aviso">{error}</div>;
  if (filas === null) return <p className="plat-nota">Cargando las solicitudes…</p>;
  if (filas.length === 0) return <p className="plat-nota">No hay solicitudes de supresión todavía.</p>;

  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Quién pidió</th>
            <th>Estado</th>
            <th>Motivo</th>
            <th>Creada</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id}>
              <td>
                <div style={{ fontWeight: 600 }}>{f.cliente_slug}</div>
                {abierto === f.id && (
                  <EditorSupresion
                    fila={f}
                    onCancelar={() => setAbierto(null)}
                    onGuardado={(actualizada) => {
                      setFilas((prev) => (prev ? prev.map((x) => (x.id === f.id ? actualizada : x)) : prev));
                      setAbierto(null);
                    }}
                  />
                )}
              </td>
              <td className="cod">{f.email}</td>
              <td>{etiquetaSupresion(f.estado)}</td>
              <td>{f.motivo ?? SIN_DATO}</td>
              <td className="cod">{f.creado_en ? diaEnColombia(f.creado_en) : SIN_DATO}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                {f.estado === "pendiente" ? (
                  <button
                    type="button"
                    className="plat-btn mini"
                    onClick={() => setAbierto(abierto === f.id ? null : f.id)}
                  >
                    {abierto === f.id ? "Cerrar" : "Atender"}
                  </button>
                ) : (
                  <span className="mut">
                    {f.atendido_por ?? SIN_DATO}
                    {f.atendido_en ? ` · ${diaEnColombia(f.atendido_en)}` : ""}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
