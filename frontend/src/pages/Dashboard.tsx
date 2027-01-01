import { Component, Suspense, lazy, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { LogoRecabra } from "../components/Marca/Logo";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Settings, LogOut, X, Send, ShieldCheck, Download, ShieldAlert, FileText, MapPin, Inbox, Search, CircleHelp, ArrowLeft, Armchair, LayoutGrid, Moon, Sun, Tag, Check } from "lucide-react";
// El editor 3D va en su propio pedazo y se baja al entrar al modo «store»:
// importado de una, cada carga del tablero (KPIs, Supervisar, Vender) bajaba y
// parseaba ~160 KB gzip del editor y de la prueba de producto que no usaba.
const StoreEditor3D = lazy(() => import("../components/StoreEditor3D/StoreEditor3D"));
const PlanificarCara = lazy(() => import("../components/Planograma/PlanificarCara"));
const MisMuebles = lazy(() => import("./MisMuebles"));
const CarasDeLaSede = lazy(() => import("./CarasDeLaSede"));
const PlanesYPrecio = lazy(() => import("./PlanesYPrecio"));
// Cada módulo es su propio pedazo (auditoría P2-20): el armazón (menú, barra,
// Ajustes) llega primero y la pantalla del módulo después. Antes el pedazo del
// tablero traía la pantalla comercial, el plano 2D y Montajes juntos (336 kB
// gzip) aunque se entrara a uno solo.
const FloorPlan2D = lazy(() => import("../components/FloorPlan2D/FloorPlan2D"));
const DashboardView = lazy(() => import("./DashboardView"));
const MountView = lazy(() => import("./MountView"));
const PanelDePlanogramas = lazy(() => import("../components/PanelDePlanogramas/PanelDePlanogramas"));
const PaginaDePlanogramas = lazy(() => import("../components/Planogramas/PaginaDePlanogramas"));
import type { ModoComercial } from "./DashboardView";
import type { ReactNode } from "react";
import { LimiteDeError } from "../components/ErrorDeApp";
import AvisoCambioDeSede from "../components/Armazon/AvisoCambioDeSede";
// El diseño nuevo (etapa 1 del rediseño), detrás de «Probar el diseño nuevo»
// del menú de la cuenta (`estructura.ts`). Apagado no se dibuja nada de esto.
import { useDisenoNuevo } from "../store/disenoNuevo";
import { RUTA_MONTA, paginaDeLaHerramienta, paginaDeQuienMonta } from "../estructura";
import { RUTA_DE_LA_PAGINA, RUTA_HOY, RUTA_PANEL_DE_VENTAS, espacioDeLaRuta, esPanelDeVentas, esTusSedes, paginaDePlanogramas, fichaDelContratoCon, llaveUltimaSede, moduloDeRutaCon, paginaDeLaRuta, pestanaDe, rutaDeCon, rutaDeLaFicha, rutaDeLaFichaDelEspacio } from "../estructura";
import BarraDeLaSede from "../components/Estructura/BarraDeLaSede";
import type { Entrar } from "../components/Estructura/TusSedes";
const TusSedes = lazy(() => import("../components/Estructura/TusSedes"));
import { MenuLateral, BarraDeAbajo } from "../components/Armazon/MenuDeModulos";
import { NOMBRE_DE, RUTA_DE, puedeAbrir, vueltaAlCambiar, type Modulo, type VueltaDelPlano } from "../modulos";
import { useArmazon, type DesdeMontaje, type TemaDeAjustes } from "../store/armazonStore";
import type { ContextoDeAccion } from "../acciones";
import Mas from "../components/Armazon/Mas";
// Lo que se abre a pedido (Ctrl K, la ayuda, Tarifas, Temporadas y las
// secciones de Ajustes) baja cuando se abre (auditoría P2-20).
const cargarBuscador = () => import("../components/Armazon/Buscador");
const Buscador = lazy(cargarBuscador);
const precargarBuscador = () => { void cargarBuscador(); };
const Ayuda = lazy(() => import("../components/Armazon/Ayuda"));
const MetasPorSede = lazy(() => import("../components/Ajustes/Metas"));
const SedesDeAjustes = lazy(() => import("../components/Ajustes/Sedes"));
const PermisosDePlanogramas = lazy(() => import("../components/Ajustes/Permisos"));
const CortarEnlace = lazy(() => import("../components/Ajustes/CortarEnlace"));
// La integración con el ERP (2026-11-26): la tarjeta de Cuenta y el NIT de los
// proveedores. Con la integración apagada no dibujan nada.
const TarjetaDeIntegraciones = lazy(() => import("../components/Integracion/TarjetaDeIntegraciones"));
const ProveedoresConNit = lazy(() => import("../components/Integracion/ProveedoresConNit"));
// El conector Siesa (2026-11-30): sólo con su interruptor encendido.
const IntegracionesDelDuenio = lazy(() => import("../components/Integracion/Siesa"));
const SiesaParaElAdmin = lazy(() => import("../components/Integracion/Siesa").then((m) => ({ default: m.SiesaParaElAdmin })));
const ProductosCompartidos = lazy(() => import("../components/Integracion/ProductosCompartidos"));
const RatesModal = lazy(() => import("../components/RatesModal/RatesModal"));
const SeasonsModal = lazy(() => import("../components/SeasonPicker/SeasonsModal"));
import { mostrarConfiguracionInicial, type PasoInicial } from "../components/Inicio/ConfiguracionInicial";
import "../components/Ajustes/ajustes.css";
import "../armazon.css";
// El sistema de diseño de la etapa 2: sólo con `html[data-diseno="nuevo"]`.
import "../diseno.css";
import "../diseno-generado.css";
import SyncStatus from "../components/SyncStatus/SyncStatus";
import AvisoCuentaBanner from "../components/AvisoCuentaBanner";
import { FilaDelPlan, FranjaDeEjemplo, LineaDeSedeSinPagar, PlanEnAjustes, PlanEnContratos, RotuloSinPagar } from "../components/Plan/PlanEnPantalla";
import { esEjemploPorSede, fueraDelPlan, usePlan, useSedesDelPlan } from "../components/Plan/usePlan";
import { usePlanStore } from "../store/planStore";
// «Activar el plan» (plan gratis): baja recién cuando se abre.
const ActivarElPlan = lazy(() => import("../components/Plan/ActivarElPlan"));
const AgregarSede = lazy(() => import("../components/Plan/AgregarSede"));
// El botón «Ayuda» del chat de servicio al cliente (2026-11-25): sólo el dueño,
// sólo con el chat encendido (lo decide el servidor). Se pide aparte.
const BotonAyuda = lazy(() => import("../components/Chat/BotonAyuda"));
import MiSuscripcion from "../components/suscripcion/MiSuscripcion";
import { soyOperador } from "../api/plataforma";
import { useAuthStore, selectIsAdmin } from "../store/authStore";
import { useDisponible } from "../store/integracionStore";
import {
  getNotificationConfig,
  updateNotificationConfig,
  sendTestNotification,
  getContacts,
  saveContacts,
  getBitacora,
  getAccionesBitacora,
  getUsuarios,
  invitarUsuario,
  setMiembroActivo,
  setMiembroRol,
  cancelarInvitacion,
  type ContactBook,
  type InvitacionPendiente,
  type LineaBitacora,
  type Miembro,
  type UsuariosResponse,
} from "../api/auth";
import { describeError } from "../api/client";
import { descargarMiExport, solicitarSupresion } from "../api/derechos";
import { descargarMisDatos } from "../api/legal";
import { descargarCopia } from "../api/copia";
import { useFixtureStore } from "../store/fixtureStore";
import { usePlanograma } from "../store/planogramaStore";
import { useModalAbierto, useTema } from "../tema";
import { altoDeLaVentana, useEscalaDeLaApp } from "../escala";
import { fechaCorta } from "../utils/propuesta";
import { diaEnColombia } from "../utils/canon";
import {
  LARGO_DEL_NOMBRE_PROPIO, familiasConNombre, nombrePropio, nombreParaGuardar,
  type FamiliaConNombre,
} from "../catalogo/nombresPropios";

/** Código que venía en el enlace del correo de montaje (`?montar=NAVE-PUN-01`).
 *
 *  Se lee AL CARGAR EL MÓDULO y no dentro de un componente. La primera versión
 *  lo hacía en un inicializador de `useState`, y bajo StrictMode React invoca
 *  ese inicializador dos veces: la primera leía el código y limpiaba la URL, la
 *  segunda ya no encontraba nada, y ese null era el valor que quedaba. El
 *  enlace del correo abría el resumen en vez del espacio.
 *
 *  Leerlo acá ocurre exactamente una vez, antes de que React renderice, y la
 *  URL queda limpia para que recargar no reabra siempre el mismo espacio. */
const MOUNT_DEEP_LINK: string | null = (() => {
  if (typeof window === "undefined") return null;
  const code = new URLSearchParams(window.location.search).get("montar");
  if (!code) return null;
  const url = new URL(window.location.href);
  url.searchParams.delete("montar");
  window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  return code;
})();

// ─── Logo mark ────────────────────────────────────────────────────────────────

// ─── Settings modal (admin) ──────────────────────────────────────────────────

const inputStyle: React.CSSProperties = {
  width: "100%", height: 34, padding: "0 10px",
  borderRadius: "var(--r-md)", border: "1px solid var(--line)",
  background: "var(--surface-2)", color: "var(--ink-1)",
  fontSize: 12.5, fontFamily: "inherit", outline: "none",
};

// Era 10px en mayúsculas con tracking, en CADA sección. El catálogo lo llama
// «eyebrow on every section» y la recomendación es sacarlo: que mande el título.
const sectionLabelStyle: React.CSSProperties = {
  fontSize: 13, fontWeight: 600,
  color: "var(--ink-1)", marginBottom: 10,
};

const fieldLabelStyle: React.CSSProperties = {
  display: "block", fontSize: 12, fontWeight: 500,
  color: "var(--ink-2)", marginBottom: 4,
};

function ActionButton({
  children,
  onClick,
  disabled,
  primary = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        height: 32, padding: "0 14px",
        borderRadius: "var(--r-md)",
        // Deshabilitado, con colores propios y no con `opacity`: en oscuro el
        // acento es claro y «Invitar» quedaba blanco sobre gris claro (1,12:1,
        // auditoría 2026-11-22). La tinta del acento es `--accent-ink` (blanca
        // en claro, la sala en oscuro), nunca un blanco fijo.
        background: disabled ? "var(--surface-2)" : primary ? "var(--accent)" : "var(--surface)",
        color: disabled ? "var(--ink-3)" : primary ? "var(--accent-ink)" : "var(--ink-2)",
        border: disabled ? "1px solid var(--line)" : primary ? "1px solid transparent" : "1px solid var(--line)",
        cursor: disabled ? "default" : "pointer",
        fontSize: 12.5, fontWeight: 600, fontFamily: "inherit",
        boxShadow: "var(--shadow-xs)",
        transition: "opacity .12s",
      }}
    >
      {children}
    </button>
  );
}

type Feedback = { ok: boolean; text: string } | null;

function FeedbackNote({ msg }: { msg: Feedback }) {
  if (!msg) return null;
  return (
    <div
      style={{
        marginTop: 8, fontSize: 12, fontWeight: 500,
        color: msg.ok ? "var(--success)" : "var(--danger)",
      }}
    >
      {msg.text}
    </div>
  );
}

/** Comma-separated text ⇄ address list. The book is typed by hand by one
 *  person, so a text field beats any chip widget for the amount of editing
 *  this actually gets — once a year, when someone changes job. */
const asText = (list?: string[]) => (list ?? []).join(", ");
const asList = (text: string) =>
  text.split(",").map((s) => s.trim()).filter(Boolean);

/** Who gets told when a contract is saved.
 *
 *  Split by role because the messages differ, not just the addresses: the
 *  merchandiser receives a work order with no money in it. Before this, one
 *  global list got a single email carrying the negotiated value — which handed
 *  prices to the person whose job is to mount the display. */
function ContactsSection({ sedes }: { sedes: string[] }) {
  const [book, setBook] = useState<ContactBook | null>(null);
  const [msg, setMsg] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getContacts()
      .then(setBook)
      .catch(() => setMsg({ ok: false, text: "No se pudo cargar la libreta de contactos." }));
  }, []);

  if (!book) {
    return (
      <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
        <div style={sectionLabelStyle}>Quién recibe los avisos</div>
        <div style={{ fontSize: 12, color: "var(--ink-3)" }}>Cargando…</div>
      </div>
    );
  }

  const setSedeRole = (sede: string, role: "admin" | "mercaderista", text: string) =>
    setBook({
      ...book,
      by_sede: {
        ...book.by_sede,
        [sede]: {
          admin: book.by_sede[sede]?.admin ?? [],
          mercaderista: book.by_sede[sede]?.mercaderista ?? [],
          [role]: asList(text),
        },
      },
    });

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setBook(await saveContacts(book));
      setMsg({ ok: true, text: "Contactos guardados." });
    } catch {
      setMsg({ ok: false, text: "No se pudieron guardar los contactos." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={sectionLabelStyle}>Quién recibe los avisos</div>
      <p style={{ fontSize: 11.5, color: "var(--ink-2)", margin: "-4px 0 12px", lineHeight: 1.5 }}>
        Al guardar un contrato sale un aviso por rol. El gerente y el administrador de la
        sede reciben el resumen comercial con el valor; el mercaderista recibe la orden de
        montaje <strong>sin valores</strong>. Varios correos separados por coma.
      </p>

      <div style={{ marginBottom: 12 }}>
        <label style={fieldLabelStyle}>Gerente operacional · recibe todas las sedes</label>
        <input
          type="text"
          value={asText(book.gerente)}
          onChange={(e) => setBook({ ...book, gerente: asList(e.target.value) })}
          placeholder="gerente@empresa.com"
          style={inputStyle}
        />
      </div>

      {sedes.map((sede) => (
        <div
          key={sede}
          style={{
            marginBottom: 10, padding: "10px 12px",
            border: "1px solid var(--line)", borderRadius: "var(--r-md)",
            background: "var(--surface-2)",
          }}
        >
          <div
            style={{
              fontFamily: "var(--font-mono)", fontSize: 11.5, fontWeight: 600,
              color: "var(--ink-1)", marginBottom: 8,
            }}
          >
            {sede}
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            <div>
              <label style={fieldLabelStyle}>Administrador de sede</label>
              <input
                type="text"
                value={asText(book.by_sede[sede]?.admin)}
                onChange={(e) => setSedeRole(sede, "admin", e.target.value)}
                placeholder="admin.sede@empresa.com"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={fieldLabelStyle}>Mercaderista · sin valores</label>
              <input
                type="text"
                value={asText(book.by_sede[sede]?.mercaderista)}
                onChange={(e) => setSedeRole(sede, "mercaderista", e.target.value)}
                placeholder="mercaderista@empresa.com"
                style={inputStyle}
              />
            </div>
          </div>
        </div>
      ))}

      <div style={{ marginTop: 12 }}>
        <ActionButton onClick={save} disabled={busy} primary>
          {busy ? "Guardando…" : "Guardar contactos"}
        </ActionButton>
      </div>
      <FeedbackNote msg={msg} />
    </div>
  );
}

// ─── Usuarios (Fase 1 identidad) ────────────────────────────────────────────

/** `owner`/`admin`/`worker` → la palabra que la persona espera leer, no el
 *  nombre de la columna. */
/** «Cómo se llaman los muebles acá» (sólo administración, como todo este
 *  panel): una fila por familia, con el nombre de RECABRA y el de la tienda.
 *
 *  Es `catalogLabels`, que ya existía y sólo se editaba con el lápiz de la
 *  biblioteca del Plano —escondido detrás de un hover, y sólo lo aplicaba esa
 *  biblioteca—. Desde ahora el nombre propio sale en todas las pantallas del
 *  supermercado (`catalogo/nombresPropios.ts`), así que se edita en un lugar
 *  que se encuentra. Se guarda al salir del campo, con la lista de sedes (el
 *  mismo `PUT /api/layout/settings`, y el mismo debounce), como las tarifas: no
 *  hay botón de guardar. */
function NombresDeMueblesSection() {
  const nombres = useFixtureStore((s) => s.catalogLabels);
  const setCatalogLabel = useFixtureStore((s) => s.setCatalogLabel);
  const familias = familiasConNombre();
  return (
    <div data-seccion="nombres-de-muebles" style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={sectionLabelStyle}>Cómo se llaman los muebles aquí</div>
      <p style={{ fontSize: 11.5, color: "var(--ink-2)", margin: "-4px 0 12px", lineHeight: 1.5 }}>
        Si en la tienda a la estiba le dicen «mamut» o a la punta «tope de góndola», escríbelo
        al lado: sale así en Contratos, Indicadores, Montajes, Tarifas, el Plano de la sede
        (también en 3D) y la lámina que se lleva el proveedor. Vacío, queda el de RECABRA.
        Los informes de RECABRA siguen con el suyo, para poder comparar supermercados. Se
        guarda al salir del campo; ningún mueble, código ni tarifa cambia.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)", gap: "6px 10px", alignItems: "center" }}>
        <div style={{ ...fieldLabelStyle, marginBottom: 0 }}>En RECABRA</div>
        <div style={{ ...fieldLabelStyle, marginBottom: 0 }}>Aquí le dicen</div>
        {familias.map((f) => (
          <FilaDeNombre
            key={f.clave}
            familia={f}
            guardado={nombrePropio(f.clave, nombres) ?? ""}
            onGuardar={(texto) => setCatalogLabel(f.clave, nombreParaGuardar(f.clave, texto))}
          />
        ))}
      </div>
    </div>
  );
}

function FilaDeNombre({ familia, guardado, onGuardar }: {
  familia: FamiliaConNombre;
  guardado: string;
  onGuardar: (texto: string) => void;
}) {
  const [borrador, setBorrador] = useState(guardado);
  const [editando, setEditando] = useState(false);
  // Lo que llega del servidor (otra estación lo cambió) entra mientras no se
  // está escribiendo encima.
  useEffect(() => { if (!editando) setBorrador(guardado); }, [guardado, editando]);
  const id = `nombre-propio-${familia.clave}`;
  return (
    <>
      <label htmlFor={id} style={{ fontSize: 12, color: "var(--ink-2)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        <span aria-hidden style={{ marginRight: 6 }}>{familia.emoji}</span>{familia.rotulo}
      </label>
      <input
        id={id}
        data-familia={familia.clave}
        className="aj-con-ejemplo"
        type="text"
        value={borrador}
        maxLength={LARGO_DEL_NOMBRE_PROPIO}
        placeholder={familia.rotulo}
        onFocus={() => setEditando(true)}
        onChange={(e) => setBorrador(e.target.value)}
        onBlur={() => {
          setEditando(false);
          if (borrador.trim() !== guardado) onGuardar(borrador);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
          if (e.key === "Escape") { e.stopPropagation(); setBorrador(guardado); setEditando(false); }
        }}
        style={{ ...inputStyle, height: 30 }}
      />
    </>
  );
}

function rolLabelUsuario(rol: Miembro["rol"]): string {
  if (rol === "owner") return "Dueño";
  if (rol === "admin") return "Administrador";
  return "Trabajador";
}

/** El rol de una línea de la bitácora, en palabras: decía «admin · 127.0.0.1».
 *  Desde el 2026-11-20 la del dueño llega `owner` (el servidor anota el rol de
 *  la membresía, no el del token). Lo que no es una persona sale tal cual. */
function rolDeLaBitacora(rol: string): string {
  if (rol === "owner" || rol === "admin" || rol === "worker") return rolLabelUsuario(rol);
  if (rol === "sistema") return "Sistema";
  if (rol === "plataforma") return "RECABRA";
  if (rol === "montaje") return "Enlace de montaje";
  if (rol === "integracion") return "Integración";
  return rol;
}

/** Miembros con cuenta individual (Google/correo) e invitaciones que
 *  todavía nadie aceptó, para el cliente de la sesión actual — el token
 *  manda, no hay selector de cliente acá.
 *
 *  Es la ÚNICA forma de dar acceso desde 2026-10-01: «Claves de acceso», que
 *  convivía con esta sección durante la transición, se fue junto con el
 *  acceso por clave compartida. */
function UsuariosSection() {
  // A qué supermercado se invita, dicho en la pantalla (2026-09-23): con dos
  // supermercados en la misma cuenta, invitar desde el equivocado mandaba a
  // la persona al equivocado.
  const clienteNombre = useAuthStore((s) => s.clienteNombre);
  const miCorreo = useAuthStore((s) => s.email);
  const [datos, setDatos] = useState<UsuariosResponse | null>(null);
  const [cargando, setCargando] = useState(true);
  const [msg, setMsg] = useState<Feedback>(null);

  const [invEmail, setInvEmail] = useState("");
  const [invRol, setInvRol] = useState<Miembro["rol"]>("worker");
  // La etiqueta «Rol» no nombraba al selector (axe, `select-name`).
  const idRolInvitar = useId();
  const [invitando, setInvitando] = useState(false);
  const [invMsg, setInvMsg] = useState<Feedback>(null);

  // Qué fila está a mitad de un activar/desactivar, para deshabilitar sólo
  // ESE botón y no toda la sección mientras viaja el PATCH.
  const [cambiando, setCambiando] = useState<number | null>(null);
  const [cancelando, setCancelando] = useState<number | null>(null);

  const cargar = () => {
    setCargando(true);
    setMsg(null);
    getUsuarios()
      .then(setDatos)
      .catch((err) => setMsg({ ok: false, text: describeError(err, "No se pudo leer la lista de usuarios.") }))
      .finally(() => setCargando(false));
  };

  useEffect(cargar, []);

  const soyDuenio =
    !miCorreo ||
    (datos?.miembros ?? []).some((m) => m.email === miCorreo && m.rol === "owner" && m.activo);

  const invitar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEmail.trim() || invitando) return;
    const correo = invEmail.trim();
    // Invitar como Dueño pide confirmación, como darle el rol desde la fila
    // (auditoría 2026-11-22): antes salía de un clic, y una invitación de dueño
    // a un correo equivocado quedaba viva 7 días.
    if (invRol === "owner" && !confirm(
      `¿Invitar a ${correo} como Dueño? Va a poder ver la suscripción, bajar la copia de seguridad, manejar a los otros dueños y pedir la supresión del supermercado.`
    )) return;
    // Si ya tiene una invitación pendiente, la nueva la reemplaza: el enlace
    // del correo anterior deja de servir.
    const previa = datos?.invitaciones.find((i) => i.email.toLowerCase() === correo.toLowerCase());
    if (previa && !confirm(
      `${correo} ya tiene una invitación pendiente como ${rolLabelUsuario(previa.rol).toLowerCase()}. La nueva, como ${rolLabelUsuario(invRol).toLowerCase()}, la reemplaza y el enlace del correo anterior deja de servir. ¿Seguir?`
    )) return;
    setInvitando(true);
    setInvMsg(null);
    try {
      const { correo_enviado } = await invitarUsuario({ email: correo, rol: invRol });
      const donde = clienteNombre ?? "este supermercado";
      const rol = rolLabelUsuario(invRol).toLowerCase();
      // El correo pasa por la cola (2026-11-21): «enviada» sólo si salió. Si
      // no, la invitación existe igual y el correo se reintenta solo.
      setInvMsg(correo_enviado
        ? { ok: true, text: `Invitación enviada a ${correo}: entra a ${donde} como ${rol}, con esa misma cuenta.` }
        : {
            ok: false,
            text: `Invitación creada para ${correo}, pero el correo no salió todavía: RECABRA lo vuelve a intentar solo. Si mientras tanto entra a ${donde} con esa misma cuenta, ya queda como ${rol}.`,
          });
      setInvEmail("");
      cargar();
    } catch (err) {
      // 409: la persona ya es miembro de este cliente — describeError ya
      // trae el detalle del backend, no hace falta inventar uno genérico.
      setInvMsg({ ok: false, text: describeError(err, "No se pudo enviar la invitación.") });
    } finally {
      setInvitando(false);
    }
  };

  /** Cambiar el rol (2026-11-20): reinvitar a un miembro da 409, y no había
   *  otra forma de pasar a un trabajador a administrador. Las reglas las pone
   *  el servidor; acá sólo se ofrece lo que el servidor va a aceptar. */
  const cambiarRol = async (m: Miembro, rol: Miembro["rol"]) => {
    if (rol === m.rol) return;
    const quien = m.nombre || m.email;
    const nuevo = rolLabelUsuario(rol).toLowerCase();
    // Entre trabajador y administrador cambia lo que dice su sesión: la que
    // tenga abierta deja de valer y vuelve a entrar (dueño ↔ administrador no).
    const vuelveAEntrar = (m.rol === "worker") !== (rol === "worker");
    const pregunta = rol === "owner"
      ? `¿Darle el rol Dueño a ${quien}? Va a poder ver la suscripción, bajar la copia de seguridad, manejar a los otros dueños y pedir la supresión del supermercado.`
      : `¿Pasar a ${quien} a ${nuevo}?${vuelveAEntrar ? " Si tiene la sesión abierta, va a tener que volver a entrar." : ""}`;
    if (!confirm(pregunta)) return;
    setCambiando(m.id);
    setMsg(null);
    try {
      await setMiembroRol(m.id, rol);
      setDatos((prev) =>
        prev ? { ...prev, miembros: prev.miembros.map((x) => (x.id === m.id ? { ...x, rol } : x)) } : prev
      );
      setMsg({ ok: true, text: `Listo: ${quien} ahora es ${nuevo}.` });
    } catch (err) {
      setMsg({ ok: false, text: describeError(err, "No se pudo cambiar el rol.") });
    } finally {
      setCambiando(null);
    }
  };

  /** «Cancelar invitación» (2026-11-22): el enlace del correo deja de servir.
   *  A la invitación de un dueño la cancela sólo otro dueño (403 si no). */
  const cancelar = async (inv: InvitacionPendiente) => {
    if (!confirm(`¿Cancelar la invitación de ${inv.email}? El enlace que le llegó por correo deja de servir.`)) return;
    setCancelando(inv.id);
    setMsg(null);
    try {
      await cancelarInvitacion(inv.id);
      setDatos((prev) => (prev ? { ...prev, invitaciones: prev.invitaciones.filter((x) => x.id !== inv.id) } : prev));
      setMsg({ ok: true, text: `Listo: se canceló la invitación de ${inv.email}.` });
    } catch (err) {
      setMsg({ ok: false, text: describeError(err, "No se pudo cancelar la invitación.") });
      cargar();
    } finally {
      setCancelando(null);
    }
  };

  const cambiarActivo = async (m: Miembro) => {
    // Desactivar le corta el acceso YA — a mitad de un turno de trabajo si
    // hace falta. Reactivar es reversible y no lo pide; apagar sí.
    if (m.activo) {
      const seguro = confirm(
        `¿Desactivar a ${m.nombre || m.email}? Pierde el acceso a este supermercado de inmediato.`
      );
      if (!seguro) return;
    }
    setCambiando(m.id);
    setMsg(null);
    try {
      await setMiembroActivo(m.id, !m.activo);
      // El endpoint sólo confirma `{ok}`, no manda la fila de vuelta: se
      // actualiza la copia local a mano en vez de re-pedir toda la lista.
      setDatos((prev) =>
        prev
          ? {
              ...prev,
              miembros: prev.miembros.map((x) => (x.id === m.id ? { ...x, activo: !m.activo } : x)),
            }
          : prev
      );
    } catch (err) {
      setMsg({ ok: false, text: describeError(err, "No se pudo actualizar la membresía.") });
    } finally {
      setCambiando(null);
    }
  };

  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={sectionLabelStyle}>Usuarios{clienteNombre ? ` de ${clienteNombre}` : ""}</div>
      <p style={{ fontSize: 12, color: "var(--ink-2)", margin: "-4px 0 12px", lineHeight: 1.5 }}>
        Cuentas individuales con Google o correo, para {clienteNombre ?? "este supermercado"}. La
        persona tiene que entrar con el correo que escribas aquí: si entra con otra cuenta, la
        invitación no la encuentra.
      </p>

      {/* Invitar */}
      <form onSubmit={invitar} style={{ display: "flex", gap: 8, alignItems: "flex-end", marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <label style={fieldLabelStyle}>Invitar por correo</label>
          <input
            type="email"
            value={invEmail}
            onChange={(e) => setInvEmail(e.target.value)}
            placeholder="persona@empresa.com"
            style={inputStyle}
          />
        </div>
        {/* El ancho lo da la opción más larga: a 120 px fijos se leía
            «Administrado» (recorrido del manual del dueño, 2026-11-20). */}
        <div style={{ flex: "0 0 auto" }}>
          <label style={fieldLabelStyle} htmlFor={idRolInvitar}>Rol</label>
          <select
            id={idRolInvitar}
            value={invRol}
            onChange={(e) => setInvRol(e.target.value as Miembro["rol"])}
            style={{ ...inputStyle, width: "auto" }}
            data-rol-invitar
          >
            <option value="worker">Trabajador</option>
            <option value="admin">Administrador</option>
            {/* Sólo un dueño hace dueños: el backend lo exige (403) y acá ni
                se ofrece. Una sesión sin correo —sólo existe con el acceso por
                clave compartida prendido a mano, `LOGIN_LEGADO`— sigue
                pudiendo, igual que en el backend. */}
            {soyDuenio && <option value="owner">Dueño</option>}
          </select>
        </div>
        <ActionButton onClick={() => {}} disabled={invitando || !invEmail.trim()} primary>
          {invitando ? "Enviando…" : "Invitar"}
        </ActionButton>
      </form>
      <FeedbackNote msg={invMsg} />

      {cargando ? (
        <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 8 }}>Cargando…</div>
      ) : datos ? (
        <>
          {datos.miembros.length === 0 && datos.invitaciones.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 8 }}>
              Todavía no hay nadie más: invita a tu equipo con su correo.
            </div>
          ) : (
            <div
              style={{
                marginTop: 4,
                border: "1px solid var(--line)", borderRadius: "var(--r-md)",
                background: "var(--surface-2)", overflow: "hidden",
              }}
            >
              {datos.miembros.map((m) => {
                // La fila propia no se toca: ni desactivarse (perdés el acceso en
                // el acto) ni cambiarse el rol. El servidor también lo rechaza.
                // A un dueño lo maneja sólo otro dueño.
                const esYo = !!miCorreo && m.email === miCorreo;
                const puedoTocar = !esYo && (m.rol !== "owner" || soyDuenio);
                return (
                <div
                  key={m.id}
                  data-miembro={m.email}
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "8px 10px",
                    borderBottom: "1px solid var(--line-soft)",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 12.5, fontWeight: 600,
                      color: m.activo ? "var(--ink-1)" : "var(--ink-4)",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                      {m.nombre || m.email}
                      {esYo && <span style={{ fontWeight: 500, color: "var(--ink-3)" }}> · tú</span>}
                    </div>
                    <div style={{
                      fontSize: 12, color: "var(--ink-3)",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                      {m.email}{!puedoTocar && ` · ${rolLabelUsuario(m.rol)}`}
                      {!m.activo && " · desactivado"}
                    </div>
                  </div>
                  {puedoTocar && (
                    <select
                      value={m.rol}
                      onChange={(e) => cambiarRol(m, e.target.value as Miembro["rol"])}
                      disabled={cambiando === m.id}
                      aria-label={`Rol de ${m.nombre || m.email}`}
                      style={{ ...inputStyle, width: "auto", height: 28, padding: "0 6px", fontSize: 12 }}
                    >
                      <option value="worker">Trabajador</option>
                      <option value="admin">Administrador</option>
                      {/* Sólo un dueño da el rol Dueño (403 en el servidor). */}
                      {soyDuenio && <option value="owner">Dueño</option>}
                    </select>
                  )}
                  {/* El último ingreso, dicho como tal: decía «recién» suelto. Con
                      ancho propio, para que los selectores queden en columna. */}
                  <div
                    style={{ fontSize: 12, color: "var(--ink-3)", whiteSpace: "nowrap", minWidth: 92, textAlign: "right" }}
                    title={m.ultimo_login ? `Último ingreso: ${exacto(m.ultimo_login)}` : undefined}
                  >
                    {m.ultimo_login ? `Entró ${conArticulo(haceCuanto(m.ultimo_login))}` : "Nunca entró"}
                  </div>
                  {puedoTocar && (
                  <button
                    onClick={() => cambiarActivo(m)}
                    disabled={cambiando === m.id}
                    style={{
                      // Mismo ancho con «Activar» que con «Desactivar»: el
                      // selector de rol se corría en las filas desactivadas.
                      height: 28, padding: "0 10px", minWidth: 92,
                      borderRadius: "var(--r-md)",
                      border: `1px solid ${m.activo ? "var(--danger)" : "var(--line)"}`,
                      background: "var(--surface)",
                      color: m.activo ? "var(--danger)" : "var(--ink-2)",
                      fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                      cursor: cambiando === m.id ? "default" : "pointer",
                      opacity: cambiando === m.id ? 0.55 : 1,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {cambiando === m.id ? "…" : m.activo ? "Desactivar" : "Activar"}
                  </button>
                  )}
                </div>
                );
              })}

              {datos.invitaciones.map((inv) => {
                // A la invitación de un dueño la cancela sólo otro dueño (403).
                const puedoCancelar = inv.rol !== "owner" || soyDuenio;
                return (
                <div
                  key={inv.id}
                  data-invitacion={inv.email}
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "8px 10px",
                    borderBottom: "1px solid var(--line-soft)",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 12.5, fontWeight: 600, color: "var(--ink-2)",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                      {inv.email}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
                      Invitación pendiente · {rolLabelUsuario(inv.rol)}
                    </div>
                  </div>
                  <div
                    style={{ fontSize: 12, color: "var(--ink-3)", whiteSpace: "nowrap", minWidth: 92, textAlign: "right" }}
                    title={`Vence el ${exacto(inv.expira_en)}`}
                  >
                    {fraseVencimiento(inv.expira_en)}
                  </div>
                  {puedoCancelar && (
                    <button
                      type="button"
                      onClick={() => cancelar(inv)}
                      disabled={cancelando === inv.id}
                      aria-label={`Cancelar la invitación de ${inv.email}`}
                      style={{
                        height: 28, padding: "0 10px", minWidth: 92,
                        borderRadius: "var(--r-md)",
                        border: "1px solid var(--line)",
                        background: "var(--surface)", color: "var(--ink-2)",
                        fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                        cursor: cancelando === inv.id ? "default" : "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {cancelando === inv.id ? "…" : "Cancelar invitación"}
                    </button>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </>
      ) : null}

      <FeedbackNote msg={msg} />
    </div>
  );
}

// ─── Bitácora ─────────────────────────────────────────────────────────────────

/** Cuándo pasó, en la unidad que uno pregunta.
 *
 *  "Hace 3 min" contesta lo que importa cuando algo acaba de pasar; la fecha
 *  entera contesta lo que importa cuando el proveedor reclama por algo de hace
 *  dos meses. Las dos están: una en la línea, la otra al pasar el mouse. */
function haceCuanto(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const seg = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (seg < 60) return "recién";
  const min = Math.round(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `hace ${d} ${d === 1 ? "día" : "días"}`;
  return fechaCorta(diaEnColombia(iso));
}

/** Cuándo vence una invitación, en la misma unidad relativa que el resto de
 *  la pantalla — "vence en 3 d" y no una fecha ISO que hay que traducir de
 *  cabeza. Frase completa (no sólo el número) porque "vencida" sola no
 *  admite el prefijo "vence " sin sonar mal. */
function fraseVencimiento(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const seg = Math.round((t - Date.now()) / 1000);
  if (seg <= 0) return "Vencida";
  const min = Math.round(seg / 60);
  if (min < 60) return `Vence en ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Vence en ${h} ${h === 1 ? "hora" : "horas"}`;
  const d = Math.round(h / 24);
  return `Vence en ${d} ${d === 1 ? "día" : "días"}`;
}

/** «hace 3 min» queda; una fecha («3 nov 2026») lleva «el» adelante. */
const conArticulo = (cuando: string) => (/^\d/.test(cuando) ? `el ${cuando}` : cuando);

/** El instante entero, para el `title`: el día y la hora de Colombia
 *  («22 nov 2026, 3:45 p. m.»), no los del navegador. */
const exacto = (iso: string) => {
  const t = new Date(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + "Z");
  if (Number.isNaN(t.getTime())) return "—";
  const hora = t.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
  return `${fechaCorta(diaEnColombia(iso))}, ${hora}`;
};

/** De qué clase es la línea, para poder encontrarla sin leerlas todas.
 *
 *  Antes esto pintaba una barrita de color al costado de cada fila. El
 *  catálogo de tells de diseño generado la llama «la señal más confiable de
 *  todas», y con razón: es decoración que finge ser información.
 *
 *  Ahora el color va en el TÍTULO de la línea, que es lo que uno lee. Un
 *  borrado se ve rojo porque la palabra «borrado» está en rojo, no porque
 *  tenga un adorno al lado. Lo demás queda en tinta: si algo tiene color, es
 *  porque hay que mirarlo. */
function tonoDe(accion: string): string {
  if (accion.endsWith(".baja")) return "var(--danger)";
  if (accion === "login.fallo") return "var(--warning)";
  return "var(--ink-1)";
}

function BitacoraSection() {
  const [lineas, setLineas] = useState<LineaBitacora[]>([]);
  const [catalogo, setCatalogo] = useState<Record<string, string>>({});
  const [filtro, setFiltro] = useState("");
  const [cargando, setCargando] = useState(true);
  const [msg, setMsg] = useState<Feedback>(null);

  const cargar = (accion: string) => {
    setCargando(true);
    setMsg(null);
    getBitacora({ limite: 60, accion: accion || undefined })
      .then(setLineas)
      .catch((err) => setMsg({ ok: false, text: describeError(err, "No se pudo leer la bitácora.") }))
      .finally(() => setCargando(false));
  };

  useEffect(() => {
    getAccionesBitacora().then(setCatalogo).catch(() => setCatalogo({}));
  }, []);

  useEffect(() => { cargar(filtro); }, [filtro]);

  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <div style={{ ...sectionLabelStyle, flex: 1 }}>Bitácora</div>
        <button
          onClick={() => cargar(filtro)}
          title="Volver a leer"
          style={{
            background: "transparent", border: "none", padding: 0,
            color: "var(--accent)", cursor: "pointer",
            fontSize: 12, fontWeight: 600, fontFamily: "inherit",
          }}
        >
          Actualizar
        </button>
      </div>

      <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 10, lineHeight: 1.5 }}>
        Contratos, documentos, borrados e ingresos. Se guarda un año.
      </div>

      <select
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        style={{ ...inputStyle, marginBottom: 10 }}
      >
        <option value="">Todo</option>
        {Object.entries(catalogo).map(([codigo, nombre]) => (
          <option key={codigo} value={codigo}>{nombre}</option>
        ))}
      </select>

      {cargando ? (
        <div style={{ fontSize: 12, color: "var(--ink-3)" }}>Leyendo…</div>
      ) : lineas.length === 0 ? (
        <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
          {filtro ? "Nada de eso todavía." : "Todavía no hay nada anotado."}
        </div>
      ) : (
        // Sin caja con scroll propio (2026-11-22): adentro del panel de Ajustes,
        // que ya se desplaza, eran dos barras y ~4 líneas a la vista a 1280×650.
        <div
          data-bitacora-lista
          style={{
            border: "1px solid var(--line)", borderRadius: "var(--r-md)",
            background: "var(--surface-2)",
          }}
        >
          {lineas.map((l) => (
            <div
              key={l.id}
              style={{
                display: "flex", alignItems: "flex-start", gap: 8,
                padding: "7px 10px",
                borderBottom: "1px solid var(--line-soft)",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: tonoDe(l.accion) }}>
                  {l.titulo}
                </div>
                {/* Entero, no cortado con «…»: desde el 2026-11-21 las líneas de
                    Equipo dicen a quién y qué cambió, y eso es lo que se lee. */}
                {(l.texto ?? l.detalle) && (
                  <div
                    style={{
                      fontSize: 12, color: "var(--ink-2)", marginTop: 1,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {l.texto ?? l.detalle}
                  </div>
                )}
                <div
                  style={{
                    fontSize: 12, color: "var(--ink-3)", marginTop: 2,
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  {rolDeLaBitacora(l.rol)} · {l.ip}
                </div>
              </div>
              <div
                style={{ fontSize: 12, color: "var(--ink-3)", whiteSpace: "nowrap", paddingTop: 1 }}
                title={exacto(l.at)}
              >
                {haceCuanto(l.at)}
              </div>
            </div>
          ))}
        </div>
      )}
      <FeedbackNote msg={msg} />
    </div>
  );
}

/** Bytes para una persona: «850 KB», «12,4 MB». */
function peso(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}

/** «Copia de seguridad»: todo el supermercado en un ZIP, para guardarlo fuera
 *  de RECABRA (2026-10-02). Reemplaza a `scripts/respaldo.py`, que entraba con
 *  la clave compartida y quedó sin puerta cuando se apagó.
 *
 *  Sólo el dueño —la membresía `owner`, como «Tus datos»—: lleva la plata de
 *  los contratos y los contactos de los proveedores, así que a un admin
 *  invitado ni se le muestra. Una sesión abierta antes de que el ingreso dijera
 *  el rol (`rolCliente` en null) la ve, y si no es el dueño el 403 lo dice. */
function CopiaSection() {
  const rolCliente = useAuthStore((s) => s.rolCliente);
  const [avance, setAvance] = useState<string | null>(null);
  const [msg, setMsg] = useState<Feedback>(null);

  if (rolCliente && rolCliente !== "owner") return null;

  const bajar = async () => {
    setAvance("Armando la copia…");
    setMsg(null);
    try {
      const { nombre, bytes } = await descargarCopia((bajado, total) =>
        setAvance(
          total
            ? `Descargando… ${Math.min(100, Math.round((bajado / total) * 100))} %`
            : `Descargando… ${peso(bajado)}`
        )
      );
      setMsg({ ok: true, text: `Listo: ${nombre} (${peso(bytes)}).` });
    } catch (err) {
      setMsg({
        ok: false,
        text: describeError(err, "No se pudo armar la copia. Prueba de nuevo en un rato."),
      });
    } finally {
      setAvance(null);
    }
  };

  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={sectionLabelStyle}>Copia de seguridad</div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 12, lineHeight: 1.5 }}>
        Todo el supermercado en un archivo ZIP: planos, espacios, contratos, proveedores,
        montajes con sus fotos, documentos y configuración. Bájala cada tanto y guárdala
        fuera de RECABRA, en tu computador o en Drive.
      </div>
      <ActionButton onClick={bajar} disabled={avance !== null}>
        <Download size={12} />
        {avance ?? "Descargar copia de seguridad"}
      </ActionButton>
      <FeedbackNote msg={msg} />
      <div style={{ marginTop: 8, fontSize: 12, color: "var(--ink-3)", lineHeight: 1.4 }}>
        Trae los valores de los contratos y los datos de contacto: trátala como un documento
        confidencial. Cada descarga queda en la bitácora.
      </div>
    </div>
  );
}

/** «Suscripción» (C2): lo que RECABRA le cobra a este supermercado —estado de
 *  la cuenta, lo pactado, la próxima cuenta de cobro con retenciones y neto,
 *  cómo transferir, el historial y los datos de facturación—.
 *
 *  Sólo la dueña, con el mismo filtro que la copia de seguridad: a un admin
 *  invitado ni se le muestra, y si una sesión vieja sin rol la ve, el 403 del
 *  backend lo dice. La plata vive acá y no en la franja de «pago pendiente»,
 *  que se ve en Vender delante de los proveedores. */
function SuscripcionSection({ enfocar }: { enfocar: boolean }) {
  const rolCliente = useAuthStore((s) => s.rolCliente);
  const ancla = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (enfocar) ancla.current?.scrollIntoView({ block: "start" });
  }, [enfocar]);

  // Sólo con la membresía de dueña escrita: la sesión de la clave compartida
  // (sin rol) pedía `/clientes/mi-suscripcion` y se ganaba un 403 en cada
  // visita a Ajustes › Cuenta. El servidor la exige (`require_owner`).
  if (rolCliente !== "owner") return null;

  return (
    <div ref={ancla} style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }}>
      <div style={sectionLabelStyle}>Suscripción</div>
      {/* Las secciones de arriba también cargan solas y la empujan: cuando
          llegan sus datos, se vuelve a traer a la vista. */}
      <MiSuscripcion alCargar={() => enfocar && ancla.current?.scrollIntoView({ block: "start" })} />
    </div>
  );
}

/** "Tus datos" (Fase 3, Ley 1581/2012): derechos del titular, propios de esta
 *  fase y en su propio archivo (`api/derechos.ts`) -- no comparten código con
 *  el resto de Configuración a propósito, porque su frontera es distinta: acá
 *  no importa el rol del JWT (que siempre es "admin" para un owner, Fase 1,
 *  decisión 5) sino la membresía real, y eso el backend lo resuelve solo.
 *
 *  Con el filtro de la copia y la suscripción (2026-11-20): a un administrador
 *  que sabemos que no es el dueño se le mostraban los tres botones y los tres
 *  fallaban. Ahora ve qué es de quién —los datos del supermercado, la supresión
 *  y el reporte, del dueño; sus datos personales, de cada persona— y dónde
 *  bajar los suyos. Una sesión sin rol los ve, y si no es el dueño el 403 lo
 *  dice (como en la copia). */
function TusDatosSection() {
  const rolCliente = useAuthStore((s) => s.rolCliente);
  const navigate = useNavigate();
  const [descargando, setDescargando] = useState(false);
  const [exportMsg, setExportMsg] = useState<Feedback>(null);

  const [motivo, setMotivo] = useState("");
  const [pidiendo, setPidiendo] = useState(false);
  const [supresionMsg, setSupresionMsg] = useState<Feedback>(null);

  const bajarExport = async () => {
    setDescargando(true);
    setExportMsg(null);
    try {
      await descargarMiExport();
      setExportMsg({ ok: true, text: "Listo: el archivo con los datos del supermercado se está descargando. Queda en la bitácora." });
    } catch (err) {
      setExportMsg({
        ok: false,
        text: describeError(err, "No se pudieron descargar los datos del supermercado. Prueba de nuevo en un rato."),
      });
    } finally {
      setDescargando(false);
    }
  };

  const pedirSupresion = async () => {
    const seguro = confirm(
      "Esto NO borra nada ahora mismo: registra un pedido de supresión de los datos del " +
        "supermercado que revisa una persona de RECABRA, y, si corresponde, la supresión se " +
        "hace a mano. ¿Confirmas la solicitud?"
    );
    if (!seguro) return;
    setPidiendo(true);
    setSupresionMsg(null);
    try {
      await solicitarSupresion(motivo.trim() || undefined);
      setSupresionMsg({
        ok: true,
        text: "Solicitud registrada (queda en la bitácora). Una persona de RECABRA la va a revisar.",
      });
      setMotivo("");
    } catch (err) {
      setSupresionMsg({
        ok: false,
        text: describeError(err, "No se pudo registrar la solicitud."),
      });
    } finally {
      setPidiendo(false);
    }
  };

  if (rolCliente && rolCliente !== "owner") {
    return (
      <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }} data-tus-datos="persona">
        <div style={sectionLabelStyle}>Tus datos</div>
        <div style={{ fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5 }}>
          Tus datos personales los bajas tú, desde el menú de tu cuenta, arriba a la derecha:
          «Descargar mis datos». Los datos del supermercado, la solicitud de supresión y el
          reporte de transparencia son del dueño de la cuenta: si los necesitas, pídeselos.
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "16px 18px", borderTop: "1px solid var(--line-soft)" }} data-tus-datos="duenio">
      <div style={sectionLabelStyle}>Tus datos</div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 12, lineHeight: 1.5 }}>
        Política de Tratamiento de Datos Personales (Ley 1581/2012). Los datos del supermercado
        y la supresión sólo los puede pedir el dueño. Tus datos personales los baja cada persona
        desde el menú de su cuenta, arriba a la derecha: «Descargar mis datos».
      </div>

      <div style={{ marginBottom: 14 }}>
        <ActionButton onClick={bajarExport} disabled={descargando}>
          <Download size={12} />
          {descargando ? "Generando…" : "Descargar los datos del supermercado"}
        </ActionButton>
        <FeedbackNote msg={exportMsg} />
      </div>

      <div>
        <label style={fieldLabelStyle}>Solicitar supresión (motivo opcional)</label>
        <input
          type="text"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Por qué quieres que se borren los datos del supermercado"
          style={{ ...inputStyle, marginBottom: 8 }}
        />
        <ActionButton onClick={pedirSupresion} disabled={pidiendo}>
          <ShieldAlert size={12} />
          {pidiendo ? "Enviando…" : "Solicitar supresión"}
        </ActionButton>
        <FeedbackNote msg={supresionMsg} />
      </div>

      <div style={{ marginTop: 14 }}>
        <ActionButton onClick={() => navigate("/reporte-plataforma")}>
          <FileText size={12} />
          Reporte de transparencia
        </ActionButton>
        <div style={{ marginTop: 6, fontSize: 12, color: "var(--ink-3)", lineHeight: 1.4 }}>
          Qué tomó RECABRA de tu supermercado, cómo lo calculó y quién lo consultó.
        </div>
      </div>
    </div>
  );
}

/** Los temas de Ajustes, en el orden del menú lateral. */
const TEMAS_DE_AJUSTES: readonly { id: TemaDeAjustes; texto: string; sub: string }[] = [
  { id: "comercial", texto: "Comercial", sub: "Tarifas · Temporadas · Metas" },
  { id: "sede", texto: "Sede y plano", sub: "Sedes · Nombres · Códigos · Catálogo" },
  { id: "avisos", texto: "Avisos", sub: "Correos · Responsables" },
  { id: "equipo", texto: "Equipo", sub: "Usuarios · Permisos · Enlaces" },
  { id: "cuenta", texto: "Cuenta", sub: "Suscripción · Copia · Datos · Bitácora" },
];

/**
 * Ajustes (rediseño UX 2026-10, etapa 8): una pantalla con menú lateral por
 * tema. Junta lo que estaba en el engranaje, en botones de la barra de la sede
 * (Tarifas), en el Plano (las sedes) y en direcciones sin enlace (/taller,
 * /renumerar). Las piezas son las de siempre; cambia dónde viven.
 */
function SettingsModal({
  onClose,
  enfocar = null,
  tema,
  onTema,
  onTarifas,
  onTemporadas,
  onConfiguracionInicial,
  bloqueado = false,
}: {
  onClose: () => void;
  /** Abrir directo en una sección: la franja de «pago pendiente» abre acá la
   *  suscripción. */
  enfocar?: "suscripcion" | null;
  tema: TemaDeAjustes;
  onTema: (t: TemaDeAjustes) => void;
  onTarifas: () => void;
  onTemporadas: () => void;
  onConfiguracionInicial: () => void;
  /** Hay un diálogo encima (Tarifas, Temporadas): Esc es de él. */
  bloqueado?: boolean;
}) {
  const navigate = useNavigate();
  const sedeActiva = useFixtureStore((s) => s.sede);
  // «Claves de acceso» vivía acá arriba y se fue (2026-10-01): desde la Fase 15
  // se entra sólo con Google o correo, y las claves compartidas por rol ya no
  // abrían nada desde la app — sólo una puerta del backend, que se apagó (ver
  // `exigir_login_legado` en `backend/app/routers/auth.py`). A una persona se le
  // corta el acceso desde Usuarios, de a una.

  // Notifications
  const [emails, setEmails] = useState("");
  const [days, setDays] = useState("");
  const [cfgLoading, setCfgLoading] = useState(true);
  const [cfgMsg, setCfgMsg] = useState<Feedback>(null);
  const [testMsg, setTestMsg] = useState<Feedback>(null);

  const [busy, setBusy] = useState<"cfg" | "test" | null>(null);

  // The contact book is keyed by sede, so it needs the same list the rest of
  // the app uses rather than a second one that could drift out of step.
  const sedes = useFixtureStore((s) => s.sedes);

  useEffect(() => {
    getNotificationConfig()
      .then((c) => {
        setEmails(c.notify_emails);
        setDays(c.reminder_days);
      })
      .catch(() =>
        setCfgMsg({ ok: false, text: "No se pudo cargar la configuración de notificaciones." })
      )
      .finally(() => setCfgLoading(false));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Un diálogo encima (Tarifas, renombrar o borrar una sede) se cierra él.
      if (e.key === "Escape" && !bloqueado && !document.querySelector('[aria-modal="true"]')) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, bloqueado]);

  const saveConfig = async () => {
    setBusy("cfg");
    setCfgMsg(null);
    try {
      await updateNotificationConfig({ notify_emails: emails, reminder_days: days });
      setCfgMsg({ ok: true, text: "Configuración guardada." });
    } catch {
      setCfgMsg({ ok: false, text: "No se pudo guardar la configuración." });
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async () => {
    setBusy("test");
    setTestMsg(null);
    try {
      const res = await sendTestNotification();
      setTestMsg({ ok: res.ok, text: res.detail });
    } catch {
      setTestMsg({ ok: false, text: "No se pudo enviar el correo de prueba." });
    } finally {
      setBusy(null);
    }
  };

  // Mientras este panel está abierto, ÉL es la pantalla: el botón principal de
  // lo que quedó atrás pierde el amarillo (regla del dueño, un amarillo por
  // pantalla). Configuración no tiene botón principal propio —son interruptores
  // que guardan solos— así que sólo apaga, no enciende.
  useModalAbierto();

  // La integración con el ERP: el NIT de los proveedores, sólo encendida y para
  // quien administra.
  const integracion = useDisponible();
  const esAdmin = useAuthStore((s) => s.role) === "admin";
  const esDuenio = useAuthStore((s) => s.rolCliente) === "owner";

  const bloque = (titulo: string, texto: string, boton: string, hacer: () => void, dato?: string) => (
    <div className="aj-bloque" data-bloque-ajustes={dato}>
      <div style={sectionLabelStyle}>{titulo}</div>
      <p className="aj-nota">{texto}</p>
      <button type="button" className="aj-btn" onClick={hacer}>{boton}</button>
    </div>
  );

  return (
    <div className="ajustes-capa" data-capa-modal onClick={onClose}>
      <div className="ajustes" role="dialog" aria-label="Ajustes" onClick={(e) => e.stopPropagation()} data-ajustes={tema}>
        <header className="ajustes-cab">
          <h2>Ajustes</h2>
          <button type="button" onClick={onClose} title="Cerrar" aria-label="Cerrar Ajustes" className="aj-icono"><X size={16} /></button>
        </header>
        <div className="ajustes-cuerpo">
          <nav className="ajustes-menu" aria-label="Temas de Ajustes">
            {TEMAS_DE_AJUSTES.map((t) => (
              <button key={t.id} type="button" aria-current={tema === t.id ? "page" : undefined} onClick={() => onTema(t.id)} data-tema={t.id}>
                <b>{t.texto}</b><small>{t.sub}</small>
              </button>
            ))}
          </nav>
          <div className="ajustes-tema">
            {tema === "comercial" && (
              <>
                {/* El conector Siesa: el estado, para el administrador (el dueño lo ve en Cuenta). */}
                {integracion && integracion.siesa?.conectado && esAdmin && !esDuenio && (
                  <Suspense fallback={null}><SiesaParaElAdmin titulo={sectionLabelStyle} /></Suspense>
                )}
                {bloque("Tarifas", "El canon mensual de referencia por tipo de mueble, general y por sede. Se guarda solo.", "Abrir las tarifas", onTarifas, "tarifas")}
                {bloque("Temporadas", "Las fechas de cada temporada, los días antes y después, si se vende, y volver al valor sugerido.", "Editar las temporadas", onTemporadas, "temporadas")}
                <div className="aj-bloque" data-bloque-ajustes="metas">
                  <div style={sectionLabelStyle}>Metas por sede</div>
                  <Suspense fallback={null}><MetasPorSede sedes={sedes} /></Suspense>
                </div>
                {integracion && integracion.siesa?.conectado && esAdmin && (
                  <Suspense fallback={null}><ProductosCompartidos titulo={sectionLabelStyle} /></Suspense>
                )}
                {integracion && esAdmin && (
                  <Suspense fallback={null}><ProveedoresConNit titulo={sectionLabelStyle} /></Suspense>
                )}
              </>
            )}
            {tema === "sede" && (
              <>
                <div className="aj-bloque" data-bloque-ajustes="sedes">
                  <div style={sectionLabelStyle}>Sedes</div>
                  <Suspense fallback={null}><SedesDeAjustes /></Suspense>
                </div>
                <NombresDeMueblesSection />
                {bloque("Ordenar códigos", "Renumerar el plano siguiendo el recorrido de la tienda, todas las sedes o una, con el informe antes → después para imprimir.", "Ordenar los códigos", () => { onClose(); navigate("/renumerar"); }, "renumerar")}
                {bloque("Catálogo de muebles propios", "Las fichas de los muebles del supermercado: crear, editar, retirar o reactivar, y cómo se vende cada una.", "Abrir Mis muebles", () => { onClose(); navigate("/plano/muebles"); }, "taller")}
              </>
            )}
            {tema === "avisos" && (
              <>
                <div className="aj-bloque">
                  <div style={sectionLabelStyle}>Notificaciones por correo</div>
                  {cfgLoading ? (
                    <div style={{ fontSize: 12, color: "var(--ink-3)" }}>Cargando configuración…</div>
                  ) : (
                    <>
                      <div style={{ marginBottom: 10 }}>
                        <label style={fieldLabelStyle}>Correos destinatarios (separados por coma)</label>
                        <input
                          type="text"
                          value={emails}
                          onChange={(e) => setEmails(e.target.value)}
                          placeholder="correo1@dominio.com, correo2@dominio.com"
                          style={inputStyle}
                        />
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label style={fieldLabelStyle}>Días de recordatorio antes del vencimiento</label>
                        <input
                          type="text"
                          value={days}
                          onChange={(e) => setDays(e.target.value)}
                          placeholder="30,15,6"
                          style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
                        />
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <ActionButton onClick={saveConfig} disabled={busy !== null} primary>
                          {busy === "cfg" ? "Guardando…" : "Guardar notificaciones"}
                        </ActionButton>
                        <ActionButton onClick={sendTest} disabled={busy !== null}>
                          <Send size={12} />
                          {busy === "test" ? "Enviando…" : "Enviar correo de prueba"}
                        </ActionButton>
                      </div>
                      <FeedbackNote msg={cfgMsg} />
                      <FeedbackNote msg={testMsg} />
                    </>
                  )}
                </div>
                <ContactsSection sedes={sedes} />
              </>
            )}
            {tema === "equipo" && (
              <>
                <UsuariosSection />
                <div className="aj-bloque" data-bloque-ajustes="permisos">
                  <div style={sectionLabelStyle}>Quién planifica y publica planogramas</div>
                  <Suspense fallback={null}><PermisosDePlanogramas sede={sedeActiva} /></Suspense>
                </div>
                <div className="aj-bloque" data-bloque-ajustes="cortar-enlace">
                  <div style={sectionLabelStyle}>Cortar un enlace</div>
                  <Suspense fallback={null}><CortarEnlace /></Suspense>
                </div>
              </>
            )}
            {tema === "cuenta" && (
              <>
                <PlanEnAjustes titulo={sectionLabelStyle} />
                <SuscripcionSection enfocar={enfocar === "suscripcion"} />
                {/* Con el conector Siesa encendido, arriba se elige el camino (Siesa u otro sistema por API). */}
                {esDuenio && integracion !== null && (
                  <Suspense fallback={null}>
                    {integracion && integracion.siesa
                      ? <IntegracionesDelDuenio titulo={sectionLabelStyle} />
                      : <TarjetaDeIntegraciones titulo={sectionLabelStyle} />}
                  </Suspense>
                )}
                <CopiaSection />
                <TusDatosSection />
                <BitacoraSection />
                {bloque("Configuración inicial", "Los seis pasos para dejar el supermercado listo, en el Inicio.", "Volver a mostrarla", onConfiguracionInicial, "config-inicial")}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── La barra de arriba ───────────────────────────────────────────────────────

/** Las iniciales de quien entró, para el círculo del menú de la cuenta. */
function iniciales(texto: string | null): string {
  const partes = (texto ?? "").replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  const dos = partes.length >= 2 ? partes[0][0] + partes[1][0] : (partes[0] ?? "?").slice(0, 2);
  return dos.toUpperCase();
}

/** Supermercado, persona y rol. El rol dicta la mitad de lo que se ve en
 *  pantalla —la plata va tachada para el trabajador—, así que va con la
 *  palabra. Una sesión de antes del 2026-10-02 no trae el rol en el
 *  supermercado y cae a la palabra del token. */
function useQuienSoy(isAdmin: boolean) {
  const clienteNombre = useAuthStore((s) => s.clienteNombre);
  const nombre = useAuthStore((s) => s.nombre);
  const email = useAuthStore((s) => s.email);
  const rolCliente = useAuthStore((s) => s.rolCliente);
  const rol = rolCliente ? rolLabelUsuario(rolCliente) : isAdmin ? "Administrador" : "Trabajador";
  const persona = nombre?.trim() || email || null;
  return { clienteNombre, persona, rol };
}

/** El menú de la cuenta (rediseño UX 2026-10): quién sos y con qué rol, el
 *  tema claro u oscuro y cerrar la sesión. Antes eran tres cosas sueltas en la
 *  barra —el texto de la persona, el sol/luna y la puerta—; ahora la barra
 *  deja lugar a lo que se usa todo el día y esto queda a un toque. En el
 *  teléfono, donde no hay menú lateral, también lleva Ajustes. */
function MenuDeLaCuenta({ isAdmin, onLogout, onAjustes, onPlanes }: {
  isAdmin: boolean;
  onLogout: () => void;
  onAjustes: () => void;
  onPlanes: () => void;
}) {
  const { clienteNombre, persona, rol } = useQuienSoy(isAdmin);
  // «Descargar mis datos» (auditoría P1-14): sólo con cuenta personal, que es
  // la que tiene correo; una sesión sin cuenta no tiene «mis» datos.
  const conCuenta = !!useAuthStore((s) => s.email);
  const [bajando, setBajando] = useState(false);
  const bajarMisDatos = async () => {
    if (bajando) return;
    setBajando(true);
    try {
      await descargarMisDatos();
    } catch (err) {
      alert(describeError(err, "No se pudieron bajar tus datos. Prueba de nuevo en un rato."));
    } finally {
      setBajando(false);
    }
  };
  const [abierto, setAbierto] = useState(false);
  const [tema, alternarTema] = useTema();
  const disenoNuevo = useDisenoNuevo((s) => s.nuevo);
  const ponerDisenoNuevo = useDisenoNuevo((s) => s.poner);
  // «Plan gratis» al lado del rol (2026-11-23): dónde está el supermercado,
  // sin franja ni aviso. Con el plan activo no dice nada.
  const enPlanGratis = usePlan()?.plan === "gratis";
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  return (
    <div className="cuenta-app" ref={caja}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        title={[clienteNombre, persona, rol].filter(Boolean).join(" · ")}
        onClick={() => setAbierto((v) => !v)}
      >
        <span className="avatar-app" aria-hidden>{iniciales(persona ?? clienteNombre)}</span>
        <span className="quien-corto">
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-1)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
            {persona ?? clienteNombre ?? rol}
          </span>
          <span style={{ fontSize: 11, color: "var(--ink-3)" }} data-rol-y-plan>{rol}{enPlanGratis ? " · Plan gratis" : ""}</span>
        </span>
      </button>
      {abierto && (
        <div className="menu-cuenta" role="menu">
          <div className="quien">
            {clienteNombre && <b>{clienteNombre}</b>}
            <span>{persona ? `${persona} · ${rol}` : rol}</span>
          </div>
          <FilaDelPlan esAdmin={isAdmin} onAbrir={() => setAbierto(false)} />
          {/* Claro / oscuro: TODA la fila es el control (2026-11-20). Antes
              era un texto con el botón sol/luna al costado, y tocar el texto
              —lo que uno toca— no hacía nada. Es una casilla del menú
              (marcada = oscuro); el ícono sigue siendo el del tema AL QUE SE
              VA. El menú queda abierto: se ve el cambio y se puede volver. */}
          <button type="button" role="menuitemcheckbox" aria-checked={tema === "oscuro"} className="fila"
            data-fila-tema onClick={alternarTema}>
            Tema claro u oscuro
            <span className="der">{tema === "claro" ? <Moon {...ICONO_BARRA} /> : <Sun {...ICONO_BARRA} />}</span>
          </button>
          {/* El diseño nuevo (etapa 1 del rediseño): se prueba en ESTE
              navegador, sin cambiarle la app a nadie más. */}
          <button type="button" role="menuitemcheckbox" aria-checked={disenoNuevo} className="fila"
            data-fila-diseno-nuevo onClick={() => {
              setAbierto(false);
              ponerDisenoNuevo(!disenoNuevo);
              // Se vuelve a abrir: los planos (2D, isométrico, 3D) eligen sus
              // colores al dibujarse, y así todo arranca con los del diseño
              // elegido.
              window.location.reload();
            }}>
            Probar el diseño nuevo
            <span className="der">{disenoNuevo ? <Check {...ICONO_BARRA} /> : null}</span>
          </button>
          {isAdmin && (
            <button type="button" role="menuitem" className="fila" data-fila-planes
              onClick={() => { setAbierto(false); onPlanes(); }}>
              <Tag {...ICONO_BARRA} /> Planes y precio
            </button>
          )}
          {isAdmin && (
            <button type="button" role="menuitem" className="fila solo-telefono"
              onClick={() => { setAbierto(false); onAjustes(); }}>
              <Settings {...ICONO_BARRA} /> Ajustes
            </button>
          )}
          {conCuenta && (
            <button type="button" role="menuitem" className="fila" disabled={bajando}
              title="Un archivo con tu cuenta y lo que te menciona en los supermercados donde tienes acceso"
              onClick={() => { void bajarMisDatos(); }}>
              <Download {...ICONO_BARRA} /> {bajando ? "Preparando…" : "Descargar mis datos"}
            </button>
          )}
          <button type="button" role="menuitem" className="fila"
            onClick={() => { setAbierto(false); onLogout(); }}>
            <LogOut {...ICONO_BARRA} /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

/** La sede, elegida en UN solo lugar para toda la aplicación (rediseño UX
 *  2026-10). Antes había un selector en la barra de la sede, otro en el plano
 *  y otro en el 3D, y los tres movían la misma sede del store. Crear,
 *  renombrar o eliminar una sede sigue en el plano (su menú ⋯). */
function SelectorDeSede() {
  const sedes = useFixtureStore((s) => s.sedes);
  const sede = useFixtureStore((s) => s.sede);
  const setSede = useFixtureStore((s) => s.setSede);
  const muebles = useFixtureStore((s) => (s.fixturesBySede[s.sede] ?? []).length);
  /** Con un contrato a medio cargar, cambiar de sede lo vacía: se pregunta. */
  const borrador = useArmazon((s) => s.borradorDeVenta);
  const [pedida, setPedida] = useState<string | null>(null);
  // El cobro por sede (2026-11-27): «sin pagar» en la lista y al lado.
  const delPlan = useSedesDelPlan();
  return (
    <div className="selector-sede">
      <MapPin {...ICONO_BARRA} className="ico" />
      <select className="sede-sel" value={sede} aria-label="Sede"
        onChange={(e) => { const v = e.target.value; if (borrador && v !== sede) setPedida(v); else setSede(v); }}>
        {(sedes.includes(sede) ? sedes : [sede, ...sedes]).map((x) => (
          <option key={x} value={x}>{delPlan?.plan !== "gratis" && fueraDelPlan(delPlan, x) && !esEjemploPorSede(delPlan, x) ? `${x} · sin pagar` : x}</option>
        ))}
      </select>
      {/* Cuál de cuántas y cuántos muebles tiene: el selector lista TODAS las
          sedes, tengan plano o no. */}
      {/* Con una sola sede, «1 de 1» no dice nada y cortaba el resto a 1280
          px («1 de 1 · 16 …»): va sólo cuando hay para elegir. */}
      <span className="cuantos" title={`${sedes.includes(sede) ? `Sede ${sedes.indexOf(sede) + 1} de ${sedes.length} · ` : ""}${muebles} mueble${muebles === 1 ? "" : "s"}`}>
        {sedes.includes(sede) && sedes.length > 1 && <>{sedes.indexOf(sede) + 1} de {sedes.length}{" · "}</>}
        {muebles} mueble{muebles === 1 ? "" : "s"}
      </span>
      <RotuloSinPagar sede={sede} />
      {pedida && borrador && (
        <AvisoCambioDeSede actual={sede} nueva={pedida} borrador={borrador}
          onSeguir={() => setPedida(null)}
          onCambiar={() => { setSede(pedida); setPedida(null); }} />
      )}
    </div>
  );
}

/** El ícono de la barra: un tamaño y un trazo para todos (hoja de piezas del
 *  rediseño, 2026-10). `probar-vender` lo asevera. */
const ICONO_BARRA = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** 2D | 3D | Muebles | Caras: el Plano de la sede junta lo que eran dos pestañas
 *  (Plano y Editor 3D) y, desde el 2026-10-28, los muebles propios del
 *  supermercado (lo que era el taller). Va en la barra mientras se está en el
 *  Plano; cada vista es su dirección (`/plano`, `/plano/3d`, `/plano/muebles`). */
function VistaDelPlano({ modulo, ir }: { modulo: Modulo; ir: (m: Modulo) => void }) {
  if (modulo !== "plano" && modulo !== "plano3d" && modulo !== "muebles" && modulo !== "caras") return null;
  return (
    <div className="vista-plano" role="group" aria-label="Vista del plano">
      {([["plano", "2D", "Dibujar la tienda vista desde arriba y editar los muebles"],
         ["plano3d", "3D", "Mirar la tienda en 3D: recorrerla, probar productos y distribuir caras"],
         ["muebles", "Muebles", "Mis muebles: los de tu supermercado, con sus medidas. Crearlos, editarlos y retirarlos"],
         ["caras", "Caras", "Todas las caras: qué falta repartir, qué está listo y cómo va su montaje"]] as const).map(([m, palabra, para]) => (
        <button key={m} type="button" aria-pressed={modulo === m} title={para} onClick={() => ir(m)}
          aria-label={m === "muebles" ? "Mis muebles" : m === "caras" ? "Caras" : undefined}>
          {/* En el teléfono «Muebles» y «Caras» no entran al lado de la sede
              y la cuenta: va el ícono (`armazon.css`). */}
          {m === "muebles" ? <><Armchair className="ico-movil" {...ICONO_BARRA} /><span className="txt-ancho">{palabra}</span></>
            : m === "caras" ? <><LayoutGrid className="ico-movil" {...ICONO_BARRA} /><span className="txt-ancho">{palabra}</span></> : palabra}
        </button>
      ))}
    </div>
  );
}

/** Pendientes (etapa 3): la bandeja de lo que hay para revisar, encima de la
 *  pantalla en uso. La cuenta roja es la misma en todos los módulos, también
 *  con Contratos abierto (antes ahí salía sin número y parecía que no había
 *  nada; recorrido de los manuales, 2026-11-21), y la bandeja sólo se abre si
 *  se la pide. Fuera de las
 *  pantallas comerciales (Plano, Montajes) lleva al Inicio y la abre ahí:
 *  sus filas resuelven con la ficha y el plano de la sede. */
function BotonPendientes({ modulo, ir }: { modulo: Modulo; ir: (m: Modulo) => void }) {
  const cuenta = useArmazon((s) => s.cuentaPendientes);
  const abierta = useArmazon((s) => s.bandejaAbierta);
  const abrir = useArmazon((s) => s.abrirBandeja);
  const cerrar = useArmazon((s) => s.cerrarPendientes);
  const location = useLocation();
  const comercial = modulo === "inicio" || modulo === "contratos" || modulo === "indicadores";
  const n = cuenta;
  return (
    <button
      type="button"
      className="btn-pendientes"
      aria-expanded={abierta}
      title="Lo que hay que resolver: hoy, los próximos 30 días y lo que no cuadra"
      onClick={() => {
        if (abierta) { cerrar(); return; }
        // Desde el Plano o Montajes: se anota de dónde, para volver al cerrarla.
        abrir(null, comercial ? undefined : { nombre: NOMBRE_DE[modulo], ruta: location.pathname + location.search });
        if (!comercial) ir("inicio");
      }}
    >
      <Inbox {...ICONO_BARRA} />
      <span className="txt">Pendientes</span>
      {n > 0 && <span className="cuenta" aria-label={`${n} para revisar`}>{n}</span>}
    </button>
  );
}

/** La pastilla roja de «Pendientes» fuera del Inicio y de Indicadores (Plano,
 *  Montajes y Contratos: Contratos es la pantalla comercial en modo Vender, que
 *  no pide todo lo que se cuenta y no la manda).
 *  La cuenta la hace la pantalla comercial (`DashboardView`) con lo que baja;
 *  al entrar directo a `/montajes` (o recargar ahí) nunca se montaba y el botón
 *  salía sin número, mientras en Inicio e Indicadores decía «Pendientes 1»
 *  (recorrido de los manuales, 2026-11-20). Acá corre la MISMA cuenta, sin
 *  dibujar nada (`soloLaCuenta`): una sola regla, el mismo número en todos los
 *  módulos. Si falla o tarda, no tapa ni tumba la pantalla de al lado. */
class SinRuido extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(error: unknown) { console.warn("[RECABRA] La cuenta de Pendientes no se pudo hacer", error); }
  render() { return this.state.fallo ? null : this.props.children; }
}

function CuentaDePendientes() {
  return (
    <SinRuido>
      <Suspense fallback={null}>
        <DashboardView soloLaCuenta inicio modo="supervisar" onDisenarPlano={() => {}} />
      </Suspense>
    </SinRuido>
  );
}

interface TopbarProps {
  modulo: Modulo;
  ir: (m: Modulo) => void;
  isAdmin: boolean;
  operador: boolean;
  onIrPlataforma: () => void;
  onAjustes: () => void;
  onLogout: () => void;
  /** Lo que hacen las funciones de «Más», lo fijado y el buscador. */
  ctx: ContextoDeAccion;
  quien: string;
}

/** La barra de arriba del armazón: la sede, el guardado y la cuenta. Los
 *  módulos se fueron al menú (`MenuDeModulos.tsx`). */
function Topbar({ modulo, ir, isAdmin, operador, onIrPlataforma, onAjustes, onLogout, ctx, quien }: TopbarProps) {
  /* Los botones de ícono de la barra: 32 px, el ícono a 16 con trazo 1,75 y
     en gris (`--ink-2`), como en la hoja de piezas del rediseño. Sin palabra
     al lado: el `title` y el `aria-label` la dicen. */
  const iconButtonStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", justifyContent: "center",
    width: 32, height: 32, borderRadius: "var(--r-md)",
    background: "transparent", border: "none",
    color: "var(--ink-2)", cursor: "pointer",
    transition: "background .12s",
    flexShrink: 0,
  };

  return (
    <header
      className="barra-app"
      style={{
        display: "flex", alignItems: "center", gap: 14,
        height: 56, padding: "0 18px",
        background: "var(--surface)",
        borderBottom: "1px solid var(--line)",
        flexShrink: 0,
        minWidth: 0,
      }}
    >
      {/* En el teléfono no hay menú lateral: la marca va acá. */}
      <LogoRecabra className="marca-movil" />

      <SelectorDeSede />

      <VistaDelPlano modulo={modulo} ir={ir} />

      <span className="esp" />

      {/* El buscador de funciones (Ctrl K), la ayuda de la pantalla, «Más» del
          módulo y lo fijado (etapa 8): ninguna función queda escondida. */}
      <button type="button" className="btn-buscar" onClick={() => useArmazon.getState().setBuscador(true)}
        // Que el buscador empiece a bajar al acercarse a la lupa: llega antes.
        onPointerEnter={precargarBuscador} onFocus={precargarBuscador}
        title="Buscar una función, un espacio o un término (Ctrl K)" aria-label="Buscar (Ctrl K)" data-abrir-buscador>
        <Search {...ICONO_BARRA} /><span className="txt">Buscar</span><kbd>Ctrl K</kbd>
      </button>
      <Mas modulo={modulo} esAdmin={isAdmin} quien={quien} ctx={ctx} />
      <button type="button" className="btn-ayuda" onClick={() => useArmazon.getState().setAyuda(true)}
        title="Qué hace esta pantalla y qué quiere decir cada término" aria-label="Ayuda de esta pantalla" data-abrir-ayuda>
        <CircleHelp {...ICONO_BARRA} />
      </button>

      {/* El estado del guardado (punto y palabra). Un clic sincroniza: es lo
          que hacía el botón «Actualizar» de la barra de la sede, que se fue. */}
      <SyncStatus />

      <BotonPendientes modulo={modulo} ir={ir} />

      {/* Fase 2 clientes: sólo existe en el DOM si el backend confirmó
          `operador === true` — no es un botón deshabilitado para el resto de
          las cuentas, directamente no está. Fase 4 plataforma: NAVEGA a la
          ruta propia `/plataforma`. */}
      {operador && (
        <button
          title="Plataforma"
          aria-label="Plataforma"
          onClick={onIrPlataforma}
          style={iconButtonStyle}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "var(--surface-3)"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
        >
          <ShieldCheck {...ICONO_BARRA} />
        </button>
      )}

      <MenuDeLaCuenta isAdmin={isAdmin} onLogout={onLogout} onAjustes={onAjustes} onPlanes={() => ir("planes")} />
    </header>
  );
}

/** La barra de quien monta con el diseño nuevo (ronda 20, decisión 9 A; MAPA
 *  §7): el logo (lleva a Hoy), la sede y su inicial, que abre «Salir». Sin
 *  buscador, «Tus sedes», el Panel de ventas ni Indicadores: abajo, su app
 *  (Hoy · Enviadas · Avisar). Mientras dure la prueba, el menú de la inicial
 *  también apaga «Probar el diseño nuevo». Con varias sedes, la sede se elige
 *  ahí mismo (es lo único que hacía «Tus sedes» para quien monta). */
function BarraDeQuienMonta({ onLogout }: { onLogout: () => void }) {
  const sede = useFixtureStore((s) => s.sede);
  const sedes = useFixtureStore((s) => s.sedes);
  const setSede = useFixtureStore((s) => s.setSede);
  const { clienteNombre, persona, rol } = useQuienSoy(false);
  const disenoNuevo = useDisenoNuevo((s) => s.nuevo);
  const ponerDisenoNuevo = useDisenoNuevo((s) => s.poner);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); window.removeEventListener("keydown", tecla); };
  }, [abierto]);
  const inicial = iniciales(persona ?? clienteNombre).slice(0, 1);
  return (
    <header className="dn-barra qm-barra" data-barra-de-quien-monta>
      <Link to={RUTA_MONTA} className="dn-logo" aria-label="RECABRA: ir a Hoy"><LogoRecabra /></Link>
      <div className="dn-der">
        {sedes.length > 1 ? (
          <select className="qm-sede" value={sede} aria-label="Sede" onChange={(e) => setSede(e.target.value)} data-sede-de-quien-monta>
            {(sedes.includes(sede) ? sedes : [sede, ...sedes]).map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        ) : <span className="qm-sede" data-sede-de-quien-monta>{sede}</span>}
        <div className="cuenta-app" ref={caja}>
          <button type="button" aria-haspopup="menu" aria-expanded={abierto} aria-label={`Tu cuenta: ${persona ?? rol}`}
            onClick={() => setAbierto((v) => !v)} data-inicial-de-quien-monta>
            <span className="avatar-app" aria-hidden>{inicial}</span>
          </button>
          {abierto && (
            <div className="menu-cuenta" role="menu">
              <div className="quien">
                {clienteNombre && <b>{clienteNombre}</b>}
                <span>{persona ? `${persona} · ${rol}` : rol}</span>
              </div>
              <button type="button" role="menuitemcheckbox" aria-checked={disenoNuevo} className="fila" data-fila-diseno-nuevo
                onClick={() => { setAbierto(false); ponerDisenoNuevo(!disenoNuevo); window.location.reload(); }}>
                Probar el diseño nuevo
                <span className="der">{disenoNuevo ? <Check {...ICONO_BARRA} /> : null}</span>
              </button>
              <button type="button" role="menuitem" className="fila" data-salir onClick={() => { setAbierto(false); onLogout(); }}>
                <LogOut {...ICONO_BARRA} /> Salir
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/** La barra de arriba del diseño nuevo (etapa 1; dibujo `png/01-inicio.png`):
 *  el logo (lleva a «Tus sedes»), el supermercado, el buscador (Ctrl K) al
 *  centro y, a la derecha, lo de siempre —el guardado, «Más», la ayuda— más
 *  «Configuración» (los Ajustes de hoy) y la cuenta. Sin selector de sede:
 *  cambiar de sede es volver a «Tus sedes». */
function BarraNueva({ modulo, ir, isAdmin, operador, onIrPlataforma, onAjustes, onLogout, ctx, quien }: TopbarProps) {
  const clienteNombre = useAuthStore((s) => s.clienteNombre);
  return (
    <header className="dn-barra" data-barra-nueva>
      <Link to="/" className="dn-logo" aria-label="RECABRA: ir a tus sedes" data-logo-a-tus-sedes>
        <LogoRecabra />
      </Link>
      {clienteNombre && <><span className="dn-sep" aria-hidden="true" /><span className="dn-org">{clienteNombre}</span></>}
      <div className="dn-centro">
        <button type="button" className="dn-buscador" onClick={() => useArmazon.getState().setBuscador(true)}
          onPointerEnter={precargarBuscador} onFocus={precargarBuscador}
          aria-label="Buscar espacio, proveedor o contrato (Ctrl K)" aria-keyshortcuts="Control+K" data-abrir-buscador>
          <Search {...ICONO_BARRA} /><span className="txt">Buscar espacio, proveedor o contrato</span><kbd className="dn-tecla">Ctrl K</kbd>
        </button>
      </div>
      <div className="dn-der">
        <SyncStatus />
        <Mas modulo={modulo} esAdmin={isAdmin} quien={quien} ctx={ctx} />
        <button type="button" className="dn-btn dn-btn-fantasma dn-btn-chico" onClick={() => useArmazon.getState().setAyuda(true)}
          aria-label="Ayuda de esta pantalla" data-abrir-ayuda>
          <CircleHelp {...ICONO_BARRA} /><span className="dn-solo-ancho">Ayuda</span>
        </button>
        {isAdmin && (
          <button type="button" className="dn-btn dn-btn-fantasma dn-btn-chico" onClick={onAjustes}
            aria-label="Configuración" title="Tarifas, temporadas, sedes, avisos, equipo y la cuenta" data-configuracion>
            <Settings {...ICONO_BARRA} /><span className="dn-solo-ancho">Configuración</span>
          </button>
        )}
        {operador && (
          <button type="button" className="dn-btn dn-btn-fantasma dn-btn-chico" aria-label="Plataforma" title="Plataforma" onClick={onIrPlataforma}>
            <ShieldCheck {...ICONO_BARRA} />
          </button>
        )}
        <MenuDeLaCuenta isAdmin={isAdmin} onLogout={onLogout} onAjustes={onAjustes} onPlanes={() => ir("planes")} />
      </div>
    </header>
  );
}

// ─── Dashboard shell ──────────────────────────────────────────────────────────

/** Los módulos cuya pantalla ya tiene su `<h1>` a la vista (el Inicio dice
 *  «Hola», Caras y Mis muebles su nombre). Los demás reciben uno para el lector
 *  de pantalla (auditoría P2-21: axe pedía un `<h1>` por página). */
const CON_TITULO_PROPIO = new Set<Modulo>(["inicio", "caras", "muebles", "planes"]);

/** Mientras baja el pedazo de la pantalla del módulo (P2-20). */
function AbriendoModulo({ nombre }: { nombre: string }) {
  return (
    <div role="status" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
      Abriendo {nombre}…
    </div>
  );
}

/** El último pedido de 3D que ya cambió de pantalla. Vive afuera del
 *  componente, como `ultimaDistribucionPedida` en el editor: el pedido queda en
 *  el store y no debe atenderse dos veces. Se compara el OBJETO y no su
 *  contador: cada pedido es un objeto nuevo, y el contador vuelve a 1 si el
 *  store se vacía. */
let ultimoEnfoqueQueLlevoAl3D: object | null = null;

export default function Dashboard() {
  // Arriving from the mount email opens that screen straight away, on the
  // space the email was about.
  const mountCode = MOUNT_DEEP_LINK;
  // Un solo diseño que se escala con la pantalla (`escala.ts`).
  useEscalaDeLaApp();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = useAuthStore(selectIsAdmin);
  const logout = useAuthStore((s) => s.logout);
  const clienteNombre = useAuthStore((s) => s.clienteNombre);
  const planAbierto = usePlanStore((s) => s.abierto);
  const sedeAbierta = usePlanStore((s) => s.sedeAbierta);
  const sedesDelPlan = useSedesDelPlan();
  const sede = useFixtureStore((s) => s.sede);
  // El cobro por sede (2026-11-27): con la regla, «Activar el plan» (en
  // gratis) es agregar LA sede en uso: se abre «Agregar la sede … a tu plan».
  useLayoutEffect(() => {
    if (planAbierto && sedesDelPlan?.aplica && sede) {
      usePlanStore.setState({ abierto: false, sedeAbierta: sede.toUpperCase() });
    }
  }, [planAbierto, sedesDelPlan, sede]);

  /** El diseño nuevo (etapa 1): «Tus sedes» en `/`, el Inicio de antes en
   *  `/hoy` y las pantallas de hoy en sus pestañas (`estructura.ts`). Apagado,
   *  todo como siempre. */
  const nuevo = useDisenoNuevo((s) => s.nuevo);
  // El sistema de diseño (etapa 2) cuelga de la raíz. Se pone AL DIBUJAR, no
  // en un efecto: las pantallas que eligen colores al dibujarse (los planos)
  // tienen que leerlo ya en su primer dibujo. Al salir del armazón (la
  // portada, la plataforma) se quita.
  if (typeof document !== "undefined") {
    if (nuevo) document.documentElement.dataset.diseno = "nuevo";
    else delete document.documentElement.dataset.diseno;
  }
  useEffect(() => () => { delete document.documentElement.dataset.diseno; }, []);
  const enSedes = esTusSedes(location.pathname, nuevo);
  /** El módulo lo dice la dirección (`modulos.ts`). */
  const modulo = moduloDeRutaCon(location.pathname, nuevo);
  const ir = useCallback((m: Modulo) => navigate(rutaDeCon(m, nuevo, isAdmin)), [navigate, nuevo, isAdmin]);
  /** El Panel de ventas (etapa 5 A): con el diseño nuevo, quien administra ve
   *  el panel en lugar del Inicio de antes; `/hoy` lleva ahí (un enlace
   *  guardado, «Volver», lo que pide `ir("inicio")`). Quien monta sigue en `/hoy`. */
  const panelDeVentas = isAdmin && esPanelDeVentas(location.pathname, nuevo);
  /** La ficha del contrato (etapa 5 B): una página dentro del panel. */
  const fichaDelContrato = panelDeVentas ? fichaDelContratoCon(location.pathname, nuevo) : null;
  /** Las páginas del panel (etapa 5 D): la planilla, «Datos por corregir» y el historial. */
  const paginaDelPanel = panelDeVentas ? paginaDeLaRuta(location.pathname) : null;
  /** La ficha del espacio (etapa 5 D): una página de Vender. */
  const espacioDeLaFicha = nuevo && isAdmin ? espacioDeLaRuta(location.pathname) : null;
  useEffect(() => {
    const p = location.pathname.replace(/\/+$/, "") || "/";
    if (nuevo && isAdmin && p === RUTA_HOY) navigate(RUTA_PANEL_DE_VENTAS + location.search, { replace: true });
    // El Panel de planogramas es de quien administra: quien monta sigue en Montajes.
    else if (nuevo && !isAdmin && paginaDePlanogramas(p) !== null) navigate(RUTA_MONTA, { replace: true });
    // La app de quien monta (etapa F9): con el diseño nuevo reemplaza a
    // Montajes para quien monta; quien administra sigue con Montajes.
    else if (nuevo && !isAdmin && p === RUTA_DE.montajes) navigate(RUTA_MONTA + location.search, { replace: true });
    else if (nuevo && isAdmin && paginaDeQuienMonta(p) !== null) navigate(RUTA_DE.montajes, { replace: true });
    // Quien monta, sólo con su app (ronda 20, decisión 9 A): «Tus sedes» lleva
    // a Hoy y cualquier otra dirección (el Panel de ventas y su ficha, Hoy e
    // Indicadores de antes, lo de administración) a «Vender lo hace quien
    // administra».
    else if (nuevo && !isAdmin && paginaDeQuienMonta(p) === null) navigate(p === "/" || p === "/index.html" ? RUTA_MONTA : `${RUTA_MONTA}/no`, { replace: true });
  }, [nuevo, isAdmin, location.pathname, location.search, navigate]);
  /** El Panel de planogramas (etapa 5 E): con el diseño nuevo y para quien
   *  administra, `/planogramas/panel` (y sus «Datos por corregir»). Es el
   *  módulo «montajes»: Montajes sigue en `/montajes`, la otra vista. */
  const panelDePlanogramas = nuevo && isAdmin ? paginaDePlanogramas(location.pathname) : null;
  /** Las páginas de Planogramas (etapa F9, MAPA §4): con el diseño nuevo y
   *  para quien administra, `/planogramas`, `/planogramas/K…` y `…/nuevo`. */
  const herramienta = nuevo && isAdmin ? paginaDeLaHerramienta(location.pathname) : null;
  /** La app de quien monta (etapa F9, MAPA §7): `/monta…`, con el diseño nuevo. */
  const appMonta = nuevo && !isAdmin ? paginaDeQuienMonta(location.pathname) : null;
  // El enlace del correo de montaje abre Montajes, sobre ese espacio.
  useEffect(() => {
    if (mountCode) navigate(RUTA_DE.montajes, { replace: true });
  }, [mountCode, navigate]);
  // Una dirección que no es de ningún módulo, o un módulo que este rol no
  // abre (quien trabaja en la tienda: Inicio, Indicadores y Montajes), va al
  // Inicio. Es lo mismo que hacía la pestaña: un trabajador sólo podía estar
  // en la sede o en los montajes.
  const permitido = modulo !== null && puedeAbrir(modulo, isAdmin);
  useEffect(() => {
    // Con el diseño nuevo, quien monta que entra a algo de administración ve
    // «Vender lo hace quien administra» (etapa F9, MAPA §7.7).
    if (!permitido) navigate(nuevo && !isAdmin && modulo !== null ? `${RUTA_MONTA}/no` : RUTA_DE.inicio, { replace: true });
  }, [permitido, navigate, nuevo, isAdmin, modulo]);
  const efectivo: Modulo = permitido ? modulo! : "inicio";

  const temaAjustes = useArmazon((s) => s.ajustes);
  /** Se vino de Montajes a resolver algo: la barra para volver. */
  const desdeMontaje = useArmazon((s) => s.desdeMontaje);
  /** Pendientes, abierta desde el Plano o Montajes (se dibuja en el Inicio):
   *  al cerrarla quien mira, se vuelve ahí (`cerrarPendientes`). */
  const volverA = useArmazon((s) => s.volverA);
  useEffect(() => {
    if (!volverA) return;
    useArmazon.getState().yaVolvio();
    navigate(volverA);
  }, [volverA, navigate]);
  /** «Adjuntar planometría» / «Ubicar la zona» de Montajes HACEN eso
   *  (2026-11-22): antes llevaban a Pendientes, de ahí a «Cargar planometría»
   *  y de ahí a la ficha (tres saltos). La planometría abre la ficha del
   *  espacio en Indicadores › Plano con la de ese contrato arriba
   *  (`planometriaPedida`, la atiende DashboardView); la zona abre «Distribuir
   *  la cara». La barra «Volver a Montajes» acompaña en los dos. Sin el
   *  contrato o el mueble, Pendientes en esa fila, como antes. */
  const resolverDesdeMontaje = useCallback((d: DesdeMontaje) => {
    const st = useFixtureStore.getState();
    if (d.estado === "falta_zona") {
      // La zona es de una participación (`…-PC1`): su cara. Sin `utils/partes`
      // (esto va en el pedazo de entrada): la cara B termina en «-B».
      const pre = `${(st.sede || "").trim().toUpperCase()}-`;
      const sinPc = d.codigo.toUpperCase().replace(/-PC\d+$/, "");
      const corto = sinPc.startsWith(pre) ? sinPc.slice(pre.length) : sinPc;
      const cara: "A" | "B" = corto.endsWith("-B") ? "B" : "A";
      const base = cara === "B" ? corto.slice(0, -2) : corto;
      const f = (st.fixturesBySede[st.sede] ?? []).find((x) => (x.code || "").trim().toUpperCase() === base);
      if (f) {
        useArmazon.getState().resolverDesdeMontaje(d);
        st.pedirEnfoque3D(f.id, cara, { distribucion: {} });
        return;
      }
    }
    if (d.estado === "falta_planometria" && typeof d.leaseId === "number") {
      useArmazon.getState().resolverDesdeMontaje({ ...d, planometriaPedida: true });
      ir("indicadores");
      return;
    }
    ir("inicio");
    useArmazon.getState().abrirDesdeMontaje(d);
  }, [ir]);
  /** Al volver, la fila de ese contrato marcada en Montajes. */
  const [montajeResaltado, setMontajeResaltado] = useState<string | null>(null);
  useEffect(() => {
    if (efectivo !== "montajes") { setMontajeResaltado(null); return; }
    // Se volvió a Montajes (por la barra o por el menú): esa fila, marcada.
    const d = useArmazon.getState().desdeMontaje;
    if (d) {
      setMontajeResaltado(d.codigo);
      useArmazon.getState().olvidarMontaje();
      useArmazon.getState().cerrarBandeja();
    }
  }, [efectivo]);
  const buscadorAbierto = useArmazon((s) => s.buscador);
  const ayudaAbierta = useArmazon((s) => s.ayuda);
  /** Tarifas y Temporadas, abiertas desde Ajustes, Ctrl K o «Más». */
  const [modalDeAjuste, setModalDeAjuste] = useState<"tarifas" | "temporadas" | null>(null);
  const cliente = useAuthStore((s) => s.cliente);
  /** El dueño ve en el menú, además, Equipo y Cuenta y suscripción. */
  const rolDeLaCuenta = useAuthStore((s) => s.rolCliente);
  const quien = useAuthStore((s) => s.email) ?? useAuthStore.getState().role ?? "anonimo";
  const planificando = usePlanograma((s) => s.abierta !== null);
  /** El alto del área de las pantallas, medido: Vender y Supervisar cuentan
   *  el alto de su plano contra él (`--alto-area` → `--alto-plano`,
   *  `vender.css`). Ya descuenta la barra de la aplicación y el aviso de la
   *  cuenta, que la cuenta con `100dvh` tenía que adivinar. */
  const areaRef = useRef<HTMLElement>(null);
  const [altoArea, setAltoArea] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const medir = () => setAltoArea(el.clientHeight);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [seccionConfig, setSeccionConfig] = useState<"suscripcion" | null>(null);

  // Fase 2 clientes: quién es operador de plataforma se pregunta de nuevo en
  // cada sesión — nunca se persiste (a diferencia de `avisoCuenta`, que es
  // parte de la sesión misma). El legado (token sin email) siempre da
  // `false`, así que pedirlo acá no distingue caminos: el backend resuelve.
  const [operador, setOperador] = useState(false);

  useEffect(() => {
    let vivo = true;
    soyOperador()
      .then((v) => { if (vivo) setOperador(v); })
      .catch(() => { if (vivo) setOperador(false); });
    return () => { vivo = false; };
  }, []);

  // «Ver la exhibición en 3D» se pide desde la pantalla comercial: el pedido
  // viaja por el store y acá se cambia de módulo. El encuadre lo resuelve el
  // propio editor.
  //
  // Cada pedido lleva al 3D UNA sola vez (2026-11-24). El pedido se queda en el
  // store —el editor lo lee para encuadrar— y `ir` cambia de identidad con cada
  // cambio de dirección, así que este efecto volvía a correr al navegar: con un
  // pedido ya atendido, tocar «Inicio» devolvía al 3D y no había cómo salir sin
  // recargar. Lo reportó el dueño en producción.
  const enfoque3D = useFixtureStore((s) => s.enfoque3D);
  useEffect(() => {
    if (!enfoque3D || !isAdmin) return;
    if (enfoque3D === ultimoEnfoqueQueLlevoAl3D) return;
    ultimoEnfoqueQueLlevoAl3D = enfoque3D;
    ir("plano3d");
  }, [enfoque3D, isAdmin, ir]);

  // «Vender» del panel del Plano (rediseño, PR 3): el pedido viaja por el
  // store y acá se pasa a Contratos, que lo arma en Vender.
  const pedidoVender = useFixtureStore((s) => s.pedidoVender);
  useEffect(() => {
    if (pedidoVender && isAdmin) ir("contratos");
  }, [pedidoVender, isAdmin, ir]);

  // Distribuir, al guardar una cara, vuelve a donde se pidió (2026-11-24): a
  // Contratos («Distribuir la cara» de «Contrato guardado») o, como siempre,
  // a Indicadores, que abre Supervisar con el aviso.
  const pedidoSupervisar = useFixtureStore((s) => s.pedidoSupervisar);
  useEffect(() => {
    if (!pedidoSupervisar || !isAdmin) return;
    if (pedidoSupervisar.a === "contratos") ir("contratos");
    else ir("indicadores");
  }, [pedidoSupervisar, isAdmin, ir]);

  /** Contratos, Indicadores e Inicio son la misma pantalla comercial
   *  (`DashboardView`) en otro modo: pasar de uno a otro no la vuelve a montar
   *  —el contrato a medio armar, el periodo y lo elegido siguen ahí—. */
  const comercial = efectivo === "inicio" || efectivo === "contratos" || efectivo === "indicadores";
  /** La bandeja de Pendientes se cierra cuando una de sus filas lleva a otro
   *  módulo (Renovar → Contratos, Distribuir → el 3D): lo que se pidió es esa
   *  pantalla. Llegar al Inicio DESDE el Plano o Montajes para abrirla
   *  (`BotonPendientes`) no la cierra. */
  const moduloAnterior = useRef(efectivo);
  /** La dirección de la pantalla anterior, con su búsqueda: adónde vuelve el 3D. */
  const rutaActual = location.pathname + location.search;
  const rutaAnterior = useRef(rutaActual);
  /** Se llegó al 3D desde otra pantalla: la barra para volver (`vueltaAlCambiar`). */
  const [vueltaDelPlano, setVueltaDelPlano] = useState<VueltaDelPlano | null>(null);
  useEffect(() => {
    const antes = moduloAnterior.current;
    const rutaDeAntes = rutaAnterior.current;
    moduloAnterior.current = efectivo;
    rutaAnterior.current = rutaActual;
    if (antes === efectivo) return;
    setVueltaDelPlano((v) => vueltaAlCambiar(v, antes, efectivo, rutaDeAntes));
    const eraComercial = antes === "inicio" || antes === "contratos" || antes === "indicadores";
    if (eraComercial) useArmazon.getState().cerrarBandeja();
  }, [efectivo, rutaActual]);
  const modoComercial: ModoComercial = efectivo === "contratos" ? "vender" : "supervisar";
  const abrirAjustes = () => { setSeccionConfig(null); useArmazon.getState().abrirAjustes("comercial"); };
  /** Lo que hace cada función del registro (`acciones.ts`). */
  const ctx: ContextoDeAccion = {
    ir,
    navegar: (r) => navigate(r),
    abrirAjustes: (t) => { setSeccionConfig(null); useArmazon.getState().abrirAjustes(t); },
    abrirPendientes: (g) => {
      useArmazon.getState().abrirBandeja(g ?? null, comercial ? undefined : { nombre: NOMBRE_DE[efectivo], ruta: rutaActual });
      if (!comercial) ir("inicio");
    },
    pedir: (p) => useArmazon.getState().pedir(p),
    abrirTarifas: () => setModalDeAjuste("tarifas"),
    abrirTemporadas: () => setModalDeAjuste("temporadas"),
    abrirAyuda: () => useArmazon.getState().setAyuda(true),
    mostrarConfiguracionInicial: () => { mostrarConfiguracionInicial(cliente); useArmazon.getState().cerrarAjustes(); ir("inicio"); },
  };
  /** «Tus sedes» (diseño nuevo): entrar a una sede es elegirla y abrir la
   *  pestaña. Con un contrato a medio cargar en otra sede, pregunta antes, como
   *  preguntaba el selector de sede. La sede queda como «la última que
   *  abriste» (por supermercado, en este navegador). */
  const [entradaPedida, setEntradaPedida] = useState<{ sede: string; ruta: string; despues?: () => void } | null>(null);
  const hacerEntrar = useCallback((s: string, ruta: string, despues?: () => void) => {
    const st = useFixtureStore.getState();
    if (st.sede !== s) st.setSede(s);
    try { localStorage.setItem(llaveUltimaSede(cliente), s); } catch { /* sin almacenamiento, sin marca */ }
    navigate(ruta);
    despues?.();
  }, [navigate, cliente]);
  const entrarALaSede: Entrar = useCallback((s, ruta, despues) => {
    if (useArmazon.getState().borradorDeVenta && s !== useFixtureStore.getState().sede) {
      setEntradaPedida({ sede: s, ruta, despues });
      return;
    }
    hacerEntrar(s, ruta, despues);
  }, [hacerEntrar]);
  /** «Seguir» de la configuración inicial, en «Tus sedes». */
  const pasoInicial = (paso: PasoInicial["ir"], s: string | null) => {
    const a = useArmazon.getState();
    if (paso === "ajustes-sede") a.abrirAjustes("sede");
    else if (paso === "ajustes-avisos") a.abrirAjustes("avisos");
    else if (paso === "ajustes-equipo") a.abrirAjustes("equipo");
    else if (paso === "tarifas") setModalDeAjuste("tarifas");
    else if (paso === "planes") ir("planes");
    else if (s) entrarALaSede(s, paso === "plano" ? RUTA_DE.plano : RUTA_DE.contratos);
    else navigate(paso === "plano" ? RUTA_DE.plano : RUTA_DE.contratos);
  };
  // Ctrl K (⌘ K en Mac) abre el buscador desde cualquier pantalla.
  const soloSuApp = useRef(false);
  soloSuApp.current = nuevo && !isAdmin;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        // Quien monta con el diseño nuevo no tiene buscador (ronda 20, 9 A).
        if (soloSuApp.current) return;
        e.preventDefault();
        const a = useArmazon.getState();
        a.setBuscador(!a.buscador);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  // Lo tecleado ANTES de que el buscador exista (2026-11-20). Baja a pedido
  // (`lazy`), y abierto con el mouse el foco se queda en la lupa mientras
  // llega: «reno» tecleado enseguida quedaba «no». Mientras no está su campo
  // (`[data-buscador]`), las letras se juntan acá y el buscador arranca con
  // ellas; Esc lo cierra como lo cerraría él.
  useEffect(() => {
    if (!buscadorAbierto) return;
    const k = (e: KeyboardEvent) => {
      if (document.querySelector("[data-buscador]")) return;
      if (e.key === "Escape") { e.preventDefault(); useArmazon.getState().setBuscador(false); return; }
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      useArmazon.getState().sumarTecleado(e.key);
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [buscadorAbierto]);

  return (
    <div
      style={{
        display: "flex", flexDirection: "column",
        height: altoDeLaVentana, overflow: "hidden",
        background: "var(--bg)",
      }}
    >
      <AvisoCuentaBanner
        onVerSuscripcion={() => {
          setSeccionConfig("suscripcion");
          useArmazon.getState().abrirAjustes("cuenta");
        }}
      />
      {/* La franja «Ejemplo», mientras la sede elegida es la de ejemplo. */}
      {!enSedes && !(nuevo && !isAdmin) && <FranjaDeEjemplo esAdmin={isAdmin} />}

      <div className={nuevo ? "armazon dn-armazon dn-raiz" : "armazon"} data-modulo={efectivo} data-diseno-nuevo={nuevo || undefined}>
        {!nuevo && <MenuLateral actual={efectivo} esAdmin={isAdmin} esDuenio={rolDeLaCuenta === "owner"} clienteNombre={clienteNombre}
          sede={sede} onAjustes={abrirAjustes}
          onAbrirAjustes={ctx.abrirAjustes} onTarifas={isAdmin ? ctx.abrirTarifas : undefined} />}

        <div className="armazon-der">
          {nuevo && !isAdmin ? (
            <BarraDeQuienMonta onLogout={logout} />
          ) : nuevo ? (
            <BarraNueva modulo={efectivo} ir={ir} isAdmin={isAdmin} operador={operador}
              onIrPlataforma={() => navigate("/plataforma")} onAjustes={abrirAjustes} onLogout={logout} ctx={ctx} quien={quien} />
          ) : <Topbar
            modulo={efectivo}
            ir={ir}
            isAdmin={isAdmin}
            operador={operador}
            onIrPlataforma={() => navigate("/plataforma")}
            onAjustes={abrirAjustes}
            onLogout={logout}
            ctx={ctx}
            quien={quien}
          />}

          {/* Diseño nuevo: adentro de una sede, su barra con las cinco pestañas. */}
          {nuevo && !enSedes && !appMonta && pestanaDe(efectivo) && (
            <BarraDeLaSede sede={sede} modulo={efectivo} esAdmin={isAdmin}
              alLado={pestanaDe(efectivo) === "panel-ventas" ? <BotonPendientes modulo={efectivo} ir={ir} /> : undefined} />
          )}

          {/* Se vino de Montajes a resolver algo («Ubicar la zona»): mientras
              tanto, esta barra lleva de vuelta a ese montaje, esté donde esté
              (Pendientes, la ficha, el plano). */}
          {desdeMontaje && efectivo !== "montajes" && (
            <div className="volver-montaje" role="status" data-volver-montaje>
              <span>
                Resolviendo <b className="mono">{desdeMontaje.corto}</b> para Montajes:{" "}
                {desdeMontaje.estado === "falta_zona" ? "falta ubicar su zona en la cara." : "falta su planometría."}
              </span>
              <button type="button" onClick={() => ir("montajes")}>
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Volver a Montajes
              </button>
              <button type="button" className="cerrar" aria-label="Quitar este aviso" onClick={() => useArmazon.getState().olvidarMontaje()}>
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          )}

          {/* Se llegó al 3D desde otra pantalla («Distribuir» de la ficha,
              Pendientes, Indicadores): el camino de vuelta, mientras se siga en
              el Plano. Con la barra de Montajes encima, ésa ya lleva de vuelta. */}
          {vueltaDelPlano && !desdeMontaje && (
            <div className="volver-montaje" role="status" data-volver-plano>
              <span>Viniste desde <b>{NOMBRE_DE[vueltaDelPlano.modulo]}</b>.</span>
              <button type="button" onClick={() => navigate(vueltaDelPlano.ruta)}>
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Volver a {NOMBRE_DE[vueltaDelPlano.modulo]}
              </button>
              <button type="button" className="cerrar" aria-label="Quitar este aviso" onClick={() => setVueltaDelPlano(null)}>
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          )}

          {/* El cobro por sede (2026-11-27): la sede elegida no está en el plan. */}
          {efectivo === "contratos" && <LineaDeSedeSinPagar que="contrato" esAdmin={isAdmin} />}

          {/* En Contratos y en plan gratis: el precio, otra vez, mientras se
              arma el contrato (no recién al guardarlo). Va ANTES del área, como
              las barras de arriba: el área mide su alto (`--alto-area`) con lo
              que queda, y la pantalla no se corta por abajo. */}
          {efectivo === "contratos" && <PlanEnContratos esAdmin={isAdmin} onVerPlanes={() => ir("planes")} />}

          {/* El área de las pantallas: Vender y Supervisar miden el alto de su
              plano contra ESTE alto (`--alto-area`, medido), así el plano mide
              lo mismo en las dos sin adivinar cuánto mide el marco. */}
          <main
            ref={areaRef}
            className="area-pantallas"
            style={{
              flex: 1, overflow: "hidden", display: "flex", flexDirection: "column",
              ...(altoArea ? { ["--alto-area" as string]: `${altoArea}px` } : {}),
            }}
          >
            {/* El título de la pantalla para quien navega con lector (P2-21):
                las que no dicen el suyo en un <h1> visible. */}
            {/* El Vender nuevo (etapa 3) trae su título a la vista: «Vender un espacio». */}
            {!CON_TITULO_PROPIO.has(efectivo) && !(nuevo && efectivo === "contratos" && isAdmin) && <h1 className="sr-only">{NOMBRE_DE[efectivo]}</h1>}
            {/* Un error en la pantalla del módulo no tumba el armazón (P1-19):
                el menú sigue andando y al cambiar de módulo se vuelve a armar. */}
            <LimiteDeError nivel="modulo" donde={NOMBRE_DE[efectivo]} reinicio={efectivo}>
            <Suspense fallback={<AbriendoModulo nombre={NOMBRE_DE[efectivo]} />}>
            {enSedes ? (
              <TusSedes esAdmin={isAdmin} entrar={entrarALaSede} onPaso={pasoInicial}
                onAgregarSede={isAdmin ? () => { setSeccionConfig(null); useArmazon.getState().abrirAjustes("sede"); } : undefined} />
            ) : comercial ? (
              <DashboardView
                inicio={efectivo === "inicio"}
                panel={panelDeVentas}
                fichaDelContrato={fichaDelContrato}
                pagina={paginaDelPanel}
                espacioDeLaFicha={espacioDeLaFicha}
                onAbrirPagina={(pg) => navigate(RUTA_DE_LA_PAGINA[pg])}
                onAbrirEspacio={(codigo) => navigate(rutaDeLaFichaDelEspacio(codigo))}
                onIrAVender={() => ir("contratos")}
                onAbrirFicha={(clave) => navigate(rutaDeLaFicha(clave))}
                onVolverAlPanel={() => navigate(RUTA_PANEL_DE_VENTAS)}
                onIrAMontajes={(codigo) => {
                  // Desde una fila de Pendientes («Ir a Montajes»): esa fila,
                  // marcada (`resaltar`), como al volver de Pendientes.
                  setMontajeResaltado(codigo ?? null);
                  ir("montajes");
                }}
                onIrAlInicio={() => (nuevo ? navigate("/") : ir("inicio"))}
                modo={modoComercial}
                onModo={(m) => ir(m === "vender" ? "contratos" : "indicadores")}
                onDisenarPlano={() => ir("plano")}
              />
            ) : efectivo === "plano3d" ? (
              <Suspense fallback={
                <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
                  Abriendo el editor 3D…
                </div>
              }>
                <StoreEditor3D />
              </Suspense>
            ) : efectivo === "muebles" ? (
              <Suspense fallback={
                <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
                  Abriendo Mis muebles…
                </div>
              }>
                <MisMuebles />
              </Suspense>
            ) : efectivo === "caras" && herramienta ? (
              <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }} data-area-del-panel>
                <PaginaDePlanogramas sede={sede} pagina={herramienta.pagina} clave={herramienta.clave} />
              </div>
            ) : efectivo === "caras" ? (
              <Suspense fallback={
                <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", fontSize: 13 }}>
                  Abriendo las caras…
                </div>
              }>
                <CarasDeLaSede />
              </Suspense>
            ) : efectivo === "planes" ? (
              <PlanesYPrecio onVerSuscripcion={() => {
                setSeccionConfig("suscripcion");
                useArmazon.getState().abrirAjustes("cuenta");
              }} />
            ) : efectivo === "montajes" && panelDePlanogramas ? (
              <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }} data-area-del-panel>
                <PanelDePlanogramas sede={sede} pagina={panelDePlanogramas} />
              </div>
            ) : efectivo === "montajes" && appMonta ? (
              <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" }} data-area-de-quien-monta>
                <MountView initialCode={mountCode} app={appMonta} />
              </div>
            ) : efectivo === "montajes" ? (
              <MountView initialCode={mountCode} onDone={() => ir("indicadores")} resaltar={montajeResaltado}
                onAbrirPendientes={isAdmin ? (d) => resolverDesdeMontaje(d) : undefined} />
            ) : (
              <FloorPlan2D />
            )}
            </Suspense>
            </LimiteDeError>
            {(!comercial || efectivo === "contratos") && <CuentaDePendientes />}
          </main>
        </div>
      </div>

      {!nuevo && <BarraDeAbajo actual={efectivo} esAdmin={isAdmin} />}

      {entradaPedida && (
        <AvisoCambioDeSede actual={sede} nueva={entradaPedida.sede} borrador={useArmazon.getState().borradorDeVenta ?? ""}
          onSeguir={() => setEntradaPedida(null)}
          onCambiar={() => { const e = entradaPedida; setEntradaPedida(null); hacerEntrar(e.sede, e.ruta, e.despues); }} />
      )}

      {/* «Ayuda»: el chat de servicio al cliente, fijo abajo a la derecha.
          Convive con el «?» de la guía de cada pantalla. A quien no es dueño ni
          se le pide el pedazo. */}
      {rolDeLaCuenta === "owner" && (
        <Suspense fallback={null}>
          <BotonAyuda />
        </Suspense>
      )}

      {temaAjustes && isAdmin && (
        <SettingsModal enfocar={seccionConfig} tema={temaAjustes} onTema={(t) => useArmazon.getState().abrirAjustes(t)}
          onClose={() => useArmazon.getState().cerrarAjustes()}
          onTarifas={() => setModalDeAjuste("tarifas")} onTemporadas={() => setModalDeAjuste("temporadas")}
          onConfiguracionInicial={ctx.mostrarConfiguracionInicial} bloqueado={modalDeAjuste !== null} />
      )}
      <Suspense fallback={null}>
      {modalDeAjuste === "tarifas" && isAdmin && <RatesModal onClose={() => setModalDeAjuste(null)} />}
      {modalDeAjuste === "temporadas" && isAdmin && <SeasonsModal onClose={() => setModalDeAjuste(null)} />}
      {buscadorAbierto && !(nuevo && !isAdmin) && <Buscador esAdmin={isAdmin} ctx={ctx} entrar={entrarALaSede} onCerrar={() => useArmazon.getState().setBuscador(false)} />}
      {ayudaAbierta && (
        <Ayuda modulo={efectivo} esAdmin={isAdmin} onCerrar={() => useArmazon.getState().setAyuda(false)}
          onDiccionario={() => { useArmazon.getState().setAyuda(false); ctx.ir("indicadores"); ctx.pedir("diccionario"); }} />
      )}
      </Suspense>
      {/* «Activar el plan» (plan gratis): encima de la pantalla en uso, que no
          se desmonta. Lo abre un 402 `X-Plan: gratis` (`api/client.ts`) o
          Contratos antes de guardar. Sólo a quien administra. */}
      {planAbierto && isAdmin && (
        <Suspense fallback={null}>
          <ActivarElPlan onCerrar={() => usePlanStore.getState().cerrar()}
            onVerPlanes={efectivo === "planes" ? undefined : () => { usePlanStore.getState().cerrar(); ir("planes"); }} />
        </Suspense>
      )}
      {/* El cobro por sede (2026-11-27): «Agregar la sede … a tu plan». Lo abre
          un 402 `X-Plan: sede`, Contratos o Planogramas antes de guardar, o
          «Agregar esta sede». Con la regla, «Activar el plan» (en gratis) es
          agregar la sede en uso. */}
      {sedeAbierta && (
        <Suspense fallback={null}>
          <AgregarSede sede={sedeAbierta.toUpperCase()}
            onCerrar={() => { usePlanStore.getState().cerrarSede(); usePlanStore.getState().cerrar(); }}
            onVerSedes={() => {
              usePlanStore.getState().cerrarSede(); usePlanStore.getState().cerrar();
              setSeccionConfig(null); useArmazon.getState().abrirAjustes("cuenta");
            }} />
        </Suspense>
      )}
      {/* «Planificar la cara» (planogramas con destinos): encima de todo,
          desde el panel del mueble del plano. */}
      {planificando && (
        <Suspense fallback={null}>
          <PlanificarCara />
        </Suspense>
      )}
    </div>
  );
}
