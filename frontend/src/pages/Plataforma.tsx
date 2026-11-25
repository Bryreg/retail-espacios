import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { LogOut } from "lucide-react";
import {
  CONSOLIDADO_SLUG,
  getAdopcion,
  getAjustes,
  getClientesPlataforma,
  getMetricasPlataforma,
  getPendientes,
  getTendencia,
  soyOperador,
  type Adopcion,
  type AjustesVigentes,
  type ClientePlataforma,
  type MetricasPlataforma,
  type PendientesDeHoy,
  type PuntoTendencia,
  type Tendencia,
} from "../api/plataforma";
import { describeError } from "../api/client";
import { useAuthStore } from "../store/authStore";
import { TemaToggle } from "../tema";
import { mesLargo, periodosOfrecidos, plata, plural } from "../components/plataforma/formato";
import { armarCola, armarComposicion, type OrdenCola } from "../components/plataforma/cartera-datos";
import {
  TablaEstados,
  TablaSupresiones,
  useSalud,
  useSupresiones,
} from "../components/plataforma/cartera-operativo";
// El cajón de los derechos de una persona: fuera del área de análisis a
// propósito (ver la cabecera de ese archivo).
import { PanelTitulares } from "../components/titulares/PanelTitulares";
import { TablaCobros, mapaDeModos, useCartera } from "../components/plataforma/cartera-cobros";
import { TablaPlanes, usePlanes } from "../components/plataforma/cartera-planes";
import { CAPITULOS_INFORME, InformeDeCartera } from "../components/plataforma/cartera-informe";
import { Hoy, cuantasPendientes, tramosDeAntiguedad } from "../components/plataforma/consola-hoy";
import { BarraPartes, BarrasAntiguedad } from "../components/plataforma/graficos";
import { Asesoria } from "../components/plataforma/consola-asesoria";
import { FichaDelCliente } from "../components/plataforma/consola-ficha";
import { PanelAjustes, PanelSistema } from "../components/plataforma/consola-sistema";

/* ============================================================================
   /plataforma — LA CONSOLA DE RECABRA, POR TAREAS (2026-11-24)

   La usa quien opera RECABRA para ajustar el sistema y responder por él ante
   los supermercados. Antes era un solo documento —el informe de cartera— con
   lo operativo plegado en cajones al final; ahora el menú de la izquierda
   sigue el orden del trabajo, con un nombre por cosa:

     Hoy · Clientes · Asesoría · Cobros y planes · Datos personales · Sistema ·
     Ajustes · Informe de cartera

   · **Hoy** es la entrada: lo que pide atención, en el orden en que se
     atiende, y cada cosa se resuelve ahí con las tablas de siempre.
   · **Clientes** lista a todos; tocar un nombre (o buscarlo arriba, en la
     barra) abre su **ficha**, con todo junto y las acciones a la mano.
   · **Asesoría** (2026-11-25) tiene la cola de llamadas —mudada del Informe,
     con su amarillo— y la lista de clientes con su sesión y su informe
     (`components/plataforma/consola-asesoria.tsx`).
   · **Informe de cartera** es el documento de antes, sin la cola
     (`components/plataforma/cartera-informe.tsx`).

   Dónde se está viaja en la dirección (`?ver=…&cliente=…`): «Atrás» del
   navegador vuelve, y la ficha tiene su «← Volver a …».

   Lo que se lee y cuándo. Cada lectura que barre a todos deja una línea en el
   reporte de transparencia de cada supermercado, así que se piden recién
   cuando hacen falta:
     · al entrar: `/clientes`, `/supresiones` y `/salud` (ésta no deja línea);
     · en Hoy: `/pendientes` (activaciones y cobros, una sola lectura);
     · en Cobros y planes: `/planes` y `/cobros`;
     · en Asesoría, en el Informe, con «Leer sus cifras» de una ficha o con
       «Armar la lista de llamadas» de Hoy: `/metricas` y `/adopcion` (las
       «cifras»); la `/tendencia`, sólo en el Informe;
     · en Ajustes: `/ajustes` (no deja línea: no trae datos de nadie).

   El guard `soyOperador` y el manejo de 401/403/503 se conservan tal cual: el
   403 real lo tira el backend en cada endpoint.
   ========================================================================== */

type Ver = "hoy" | "clientes" | "asesoria" | "cobros" | "datos" | "sistema" | "ajustes" | "informe";

const MENU: Array<{ ver: Ver; titulo: string; que: string }> = [
  { ver: "hoy", titulo: "Hoy", que: "lo que pide atención" },
  { ver: "clientes", titulo: "Clientes", que: "cada supermercado y su ficha" },
  { ver: "asesoria", titulo: "Asesoría", que: "a quién llamar y la sesión de cada cliente" },
  { ver: "cobros", titulo: "Cobros y planes", que: "activaciones, suscripciones y pagos" },
  { ver: "datos", titulo: "Datos personales", que: "Ley 1581" },
  { ver: "sistema", titulo: "Sistema", que: "disponibilidad, mantenimiento y capacidad" },
  { ver: "ajustes", titulo: "Ajustes", que: "lo que se ajusta en Render" },
  { ver: "informe", titulo: "Informe de cartera", que: "cómo va el negocio" },
];
const TITULO: Record<Ver, string> = Object.fromEntries(MENU.map((m) => [m.ver, m.titulo])) as Record<Ver, string>;
const esVer = (v: string | null): v is Ver => MENU.some((m) => m.ver === v);

const mesActual = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export default function Plataforma() {
  const email = useAuthStore((s) => s.email);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const ver: Ver = esVer(params.get("ver")) ? (params.get("ver") as Ver) : "hoy";
  const fichaDe = params.get("cliente");
  const desde: Ver = esVer(params.get("desde")) ? (params.get("desde") as Ver) : "clientes";

  /* Guard de cortesía: mientras no se sepa, no se pinta nada de negocio. */
  const [operador, setOperador] = useState<"verificando" | "si" | "no">("verificando");
  useEffect(() => {
    let vivo = true;
    soyOperador()
      .then((v) => {
        if (vivo) setOperador(v ? "si" : "no");
      })
      .catch(() => {
        if (vivo) setOperador("no");
      });
    return () => {
      vivo = false;
    };
  }, []);
  const op = operador === "si";

  const irA = useCallback(
    (v: Ver) => {
      setParams({ ver: v });
      window.scrollTo(0, 0);
    },
    [setParams]
  );
  const abrirFicha = useCallback(
    (slug: string) => {
      setParams({ ver: "clientes", cliente: slug, desde: ver });
      window.scrollTo(0, 0);
    },
    [setParams, ver]
  );

  // ── Lo que se lee al entrar ─────────────────────────────────────────────
  /* Sube cuando la consola archiva, reactiva, renombra o borra un cliente:
     cambió quién cuenta y se vuelve a pedir la lista y el análisis. */
  const [recarga, setRecarga] = useState(0);
  const [clientes, setClientes] = useState<ClientePlataforma[] | null>(null);
  const [clientesError, setClientesError] = useState<string | null>(null);
  useEffect(() => {
    if (!op) return;
    let vivo = true;
    getClientesPlataforma()
      .then((c) => {
        if (vivo) setClientes(c);
      })
      .catch((err) => {
        if (vivo) setClientesError(describeError(err, "No se pudo leer la lista de clientes."));
      });
    return () => {
      vivo = false;
    };
  }, [op, recarga]);
  const supresiones = useSupresiones();
  const capacidad = useSalud(op);

  // ── Hoy: lo pendiente ───────────────────────────────────────────────────
  const [pendientesPedidos, setPendientesPedidos] = useState(false);
  useEffect(() => {
    if (ver === "hoy") setPendientesPedidos(true);
  }, [ver]);
  const [pendientes, setPendientes] = useState<PendientesDeHoy | null>(null);
  const [pendientesError, setPendientesError] = useState<string | null>(null);
  const [vueltaPendientes, setVueltaPendientes] = useState(0);
  useEffect(() => {
    if (!op || !pendientesPedidos) return;
    let vivo = true;
    getPendientes()
      .then((p) => {
        if (!vivo) return;
        setPendientes(p);
        setPendientesError(null);
      })
      .catch((err) => {
        if (vivo) setPendientesError(describeError(err, "No se pudo leer lo pendiente."));
      });
    return () => {
      vivo = false;
    };
  }, [op, pendientesPedidos, vueltaPendientes, recarga]);
  const releerPendientes = useCallback(() => setVueltaPendientes((n) => n + 1), []);

  // ── Cobros y planes: se piden al abrir su pestaña ───────────────────────
  // Cada `GET /cobros` y `GET /planes` deja una línea en el reporte de
  // transparencia de todos los clientes (revisión de C2): no se piden al
  // entrar, ni se vuelven a pedir tras un cambio de estado.
  const [cobrosPedidos, setCobrosPedidos] = useState(false);
  useEffect(() => {
    if (ver === "cobros") setCobrosPedidos(true);
  }, [ver]);
  const cobros = useCartera(op && cobrosPedidos, recarga);
  const modos = useMemo(() => mapaDeModos(cobros.cartera), [cobros.cartera]);
  const planes = usePlanes(op && cobrosPedidos, recarga);

  // ── Ajustes ─────────────────────────────────────────────────────────────
  const [ajustes, setAjustes] = useState<AjustesVigentes | null>(null);
  const [ajustesError, setAjustesError] = useState<string | null>(null);
  useEffect(() => {
    if (!op || ver !== "ajustes" || ajustes) return;
    let vivo = true;
    getAjustes()
      .then((a) => {
        if (vivo) setAjustes(a);
      })
      .catch((err) => {
        if (vivo) setAjustesError(describeError(err, "No se pudieron leer los ajustes."));
      });
    return () => {
      vivo = false;
    };
  }, [op, ver, ajustes]);

  // ── Las cifras (métricas y adopción) y el informe (más la tendencia) ────
  // Las cifras barren a todos y dejan su línea en el reporte de cada uno: se
  // piden al abrir Asesoría o el Informe, o con un botón (la ficha, Hoy).
  const [cifrasPedidas, setCifrasPedidas] = useState(false);
  const [informePedido, setInformePedido] = useState(false);
  useEffect(() => {
    if (ver === "informe") setInformePedido(true);
    if (ver === "informe" || ver === "asesoria") setCifrasPedidas(true);
  }, [ver]);
  const [periodo, setPeriodo] = useState(mesActual());
  const [metricas, setMetricas] = useState<MetricasPlataforma | null>(null);
  const [metricasError, setMetricasError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  /* Sube en cada resolución de /metricas. La tendencia y la adopción se piden
     DESPUÉS, nunca antes: el backend hace write-through del snapshot del mes
     en curso al calcular métricas, así que pedir la tendencia primero deja el
     mes actual como «sin dato». */
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!op || !cifrasPedidas) return;
    let vivo = true;
    setCargando(true);
    setMetricasError(null);
    getMetricasPlataforma(periodo)
      .then((m) => {
        if (vivo) setMetricas(m);
      })
      .catch((err) => {
        if (vivo) setMetricasError(describeError(err, "No se pudieron leer las métricas."));
      })
      .finally(() => {
        if (!vivo) return;
        setCargando(false);
        setVersion((v) => v + 1);
      });
    return () => {
      vivo = false;
    };
  }, [op, cifrasPedidas, periodo, recarga]);

  const [tendencia, setTendencia] = useState<Tendencia | null>(null);
  const [tendenciaError, setTendenciaError] = useState<string | null>(null);
  useEffect(() => {
    if (!op || version === 0 || !informePedido) return;
    let vivo = true;
    setTendenciaError(null);
    getTendencia(CONSOLIDADO_SLUG, 12)
      .then((t) => {
        if (vivo) setTendencia(t);
      })
      .catch((err) => {
        if (vivo) setTendenciaError(describeError(err, "No se pudo leer la tendencia."));
      });
    return () => {
      vivo = false;
    };
  }, [op, version, informePedido]);

  const [adopcion, setAdopcion] = useState<Adopcion | null>(null);
  const [adopcionError, setAdopcionError] = useState<string | null>(null);
  useEffect(() => {
    if (!op || version === 0) return;
    let vivo = true;
    setAdopcionError(null);
    getAdopcion()
      .then((a) => {
        if (vivo) setAdopcion(a);
      })
      .catch((err) => {
        if (vivo) setAdopcionError(describeError(err, "No se pudo leer la adopción."));
      });
    return () => {
      vivo = false;
    };
  }, [op, version]);

  /* La serie de los clientes que hoy no se dejan leer: hace posible la
     corrección de composición del titular sin inventar nada (ver el informe). */
  const [seriesIlegibles, setSeriesIlegibles] = useState<Map<string, PuntoTendencia[]>>(new Map());
  const ilegibles = useMemo(
    () => (metricas?.clientes ?? []).filter((c) => c.metricas === null).map((c) => c.slug),
    [metricas]
  );
  const claveIlegibles = ilegibles.join(",");
  useEffect(() => {
    if (!op || !informePedido || ilegibles.length === 0) {
      setSeriesIlegibles(new Map());
      return;
    }
    let vivo = true;
    Promise.all(
      ilegibles.map((slug) =>
        getTendencia(slug, 12)
          .then((t) => [slug, t.serie] as const)
          .catch(() => null)
      )
    ).then((rs) => {
      if (!vivo) return;
      const m = new Map<string, PuntoTendencia[]>();
      rs.forEach((r) => {
        if (r) m.set(r[0], r[1]);
      });
      setSeriesIlegibles(m);
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op, informePedido, claveIlegibles]);

  const [orden, setOrden] = useState<OrdenCola>("riesgo");
  const [editandoEstado, setEditandoEstado] = useState<string | null>(null);
  const cola = useMemo(() => (metricas ? armarCola(metricas, adopcion, orden) : []), [metricas, adopcion, orden]);
  const periodos = useMemo(() => periodosOfrecidos(tendencia?.serie, periodo), [tendencia, periodo]);
  const composicion = useMemo(
    () => (metricas && tendencia ? armarComposicion(metricas, tendencia.serie, seriesIlegibles) : null),
    [metricas, tendencia, seriesIlegibles]
  );

  /* El periodo VIAJA con el clic: la sesión que se abre desde la cartera abre
     en el mismo mes que se estaba mirando, y desde ahí al informe. */
  const abrirSesion = useCallback(
    (slug: string) => {
      navigate(`/plataforma/clientes/${encodeURIComponent(slug)}?periodo=${encodeURIComponent(periodo)}`);
    },
    [navigate, periodo]
  );
  const abrirInforme = useCallback(
    (slug: string) => {
      navigate(`/plataforma/clientes/${encodeURIComponent(slug)}/informe?periodo=${encodeURIComponent(periodo)}`);
    },
    [navigate, periodo]
  );
  const enlaceReporte = useCallback(
    (slug: string) => navigate(`/plataforma/reporte/${encodeURIComponent(slug)}`),
    [navigate]
  );
  const mezclarEnLaLista = useCallback((slug: string, patch: Partial<ClientePlataforma>) => {
    setClientes((prev) => (prev ? prev.map((x) => (x.slug === slug ? { ...x, ...patch } : x)) : prev));
  }, []);
  const alMoverEstado = useCallback(
    (slug: string, patch: Partial<ClientePlataforma>) => {
      mezclarEnLaLista(slug, patch);
      // El estado también se lee en la cartera de cobros: se copia, no se
      // vuelve a pedir (cada pedido deja línea en la bitácora).
      cobros.actualizarEstado(slug, { estado: patch.estado, cambiado_por: patch.cambiado_por });
    },
    [mezclarEnLaLista, cobros]
  );

  // ── Buscar un cliente desde la barra: un paso hasta su ficha ────────────
  const [busca, setBusca] = useState("");
  const opcionDe = (c: ClientePlataforma) => `${c.nombre} · ${c.slug}`;
  const buscar = (texto: string) => {
    setBusca(texto);
    const elegido = clientes?.find((c) => opcionDe(c) === texto || c.slug === texto.trim().toLowerCase());
    if (elegido) {
      setBusca("");
      abrirFicha(elegido.slug);
    }
  };

  if (operador === "no") return <Navigate to="/" replace />;

  const totalHoy = cuantasPendientes(pendientes, capacidad.salud, supresiones.filas);
  const metricasDelCliente = fichaDe ? metricas?.clientes.find((c) => c.slug === fichaDe) ?? null : null;
  const puestoEnLaCola = fichaDe && metricas ? cola.findIndex((f) => f.slug === fichaDe) : -1;
  const colaLista = metricas ? cola : null;

  return (
    <div className="plat plat-pagina">
      <header className="plat-barra">
        <div className="plat-marca">
          RECABRA <span>· Consola</span>
        </div>
        <form
          className="plat-ctrl plat-buscar"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = busca.trim().toLowerCase();
            // Con la lista todavía en camino, un código escrito entero abre su
            // ficha igual (la ficha dice si no existe).
            if (!clientes && /^[a-z0-9-]+$/.test(q)) {
              setBusca("");
              abrirFicha(q);
              return;
            }
            const uno = clientes?.filter((c) => `${c.nombre} ${c.slug}`.toLowerCase().includes(q)) ?? [];
            if (q && uno.length === 1) {
              setBusca("");
              abrirFicha(uno[0].slug);
            } else if (q) setParams({ ver: "clientes", buscar: busca.trim() });
          }}
        >
          <label htmlFor="plat-buscar">Cliente</label>
          <input
            id="plat-buscar"
            type="search"
            list="plat-clientes"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
            placeholder="Buscar por nombre o código"
            autoComplete="off"
          />
          <datalist id="plat-clientes">
            {(clientes ?? []).map((c) => (
              <option key={c.slug} value={opcionDe(c)} />
            ))}
          </datalist>
        </form>
        <div className="sep" />
        {email && <span className="plat-correo">{email}</span>}
        <TemaToggle />
        <button type="button" className="plat-btn mini" onClick={logout} title="Salir">
          <LogOut size={13} /> Salir
        </button>
      </header>

      {operador === "verificando" ? (
        <div style={{ padding: 40 }} className="plat-nota">
          Verificando acceso…
        </div>
      ) : (
        <div className="plat-shell">
          <nav className="plat-indice" aria-label="Menú de la consola">
            <h4>La consola</h4>
            <div className="plat-toc">
              {MENU.map((m) => (
                <a
                  key={m.ver}
                  href={`?ver=${m.ver}`}
                  className={ver === m.ver ? "on" : undefined}
                  aria-current={ver === m.ver ? "page" : undefined}
                  data-menu={m.ver}
                  title={m.que}
                  onClick={(e) => {
                    e.preventDefault();
                    irA(m.ver);
                  }}
                >
                  {m.titulo}
                  {m.ver === "hoy" && totalHoy !== null && totalHoy > 0 ? <span className="plat-cuenta"> · {totalHoy}</span> : null}
                </a>
              ))}
              {ver === "informe" &&
                CAPITULOS_INFORME.map((c) => (
                  <a key={c.id} className="sub" href={`#${c.id}`}>
                    {c.num} · {c.titulo}
                  </a>
                ))}
            </div>
          </nav>

          <main className="plat-doc">
            {ver === "hoy" && (
              <Hoy
                pendientes={pendientes}
                pendientesError={pendientesError}
                salud={capacidad.salud}
                saludError={capacidad.error}
                clientes={clientes}
                supresiones={supresiones.filas}
                supresionesError={supresiones.error}
                setSupresiones={supresiones.setFilas}
                onRecargar={releerPendientes}
                onEstadoMovido={alMoverEstado}
                onFicha={abrirFicha}
                irA={irA}
                cola={colaLista}
                cifrasPedidas={cifrasPedidas}
                cifrasError={metricasError}
                onPedirCifras={() => setCifrasPedidas(true)}
                abrirSesion={abrirSesion}
              />
            )}

            {ver === "clientes" && fichaDe && (
              <FichaDelCliente
                key={fichaDe}
                slug={fichaDe}
                volver={TITULO[desde]}
                onVolver={() => irA(desde)}
                metricasDelCliente={metricasDelCliente}
                metricasPedidas={cifrasPedidas}
                onPedirMetricas={() => setCifrasPedidas(true)}
                onCambioEnLaLista={alMoverEstado}
                onBorrado={(slug) => setClientes((prev) => (prev ? prev.filter((x) => x.slug !== slug) : prev))}
                enlaceReporte={enlaceReporte}
                abrirSesion={abrirSesion}
                abrirInforme={abrirInforme}
                periodo={periodo}
                enLaCola={puestoEnLaCola >= 0 ? { fila: cola[puestoEnLaCola], puesto: puestoEnLaCola + 1 } : null}
                totalCola={cola.length}
              />
            )}

            {ver === "asesoria" && (
              <Asesoria
                periodo={periodo}
                clientes={clientes}
                cola={colaLista}
                cifrasError={metricasError}
                adopcionError={adopcionError}
                orden={orden}
                setOrden={setOrden}
                abrirSesion={abrirSesion}
                abrirInforme={abrirInforme}
                onFicha={abrirFicha}
              />
            )}

            {ver === "clientes" && !fichaDe && (
              <div data-consola-clientes>
                <div className="plat-tapa">
                  <div className="rotulo">Clientes</div>
                  <h1>Cada supermercado, su estado y su ficha</h1>
                  <div className="cred">
                    <span>
                      <b>En el registro</b> {clientes ? plural(clientes.length, "cliente", "clientes") : "cargando…"}
                    </span>
                    <span>
                      <b>Para atender a uno</b> toca su nombre: se abre su ficha con todo junto
                    </span>
                  </div>
                </div>
                <TablaEstados
                  key={params.get("buscar") ?? ""}
                  clientes={clientes}
                  modos={modos}
                  error={clientesError}
                  abierto={editandoEstado}
                  onAbrir={setEditandoEstado}
                  onGuardado={alMoverEstado}
                  onBorrado={(slug) => setClientes((prev) => (prev ? prev.filter((x) => x.slug !== slug) : prev))}
                  onCicloCambiado={() => setRecarga((n) => n + 1)}
                  enlaceReporte={enlaceReporte}
                  onFicha={abrirFicha}
                  buscarAlAbrir={params.get("buscar") ?? undefined}
                />
                <p className="plat-nota">
                  Cambiar el estado corta o restringe el servicio de inmediato. El motivo queda de constancia, también al
                  reactivar. <b>Archivar</b> saca al cliente del ingreso y del análisis sin tocar sus datos, y se deshace.{" "}
                  <b>Borrar</b> elimina su base para siempre: sólo se ofrece con el cliente ya archivado y nunca con el de la
                  base principal.
                </p>
              </div>
            )}

            {ver === "cobros" && (
              <div data-consola-cobros>
                <div className="plat-tapa">
                  <div className="rotulo">Cobros y planes</div>
                  <h1>Lo que RECABRA le cobra a cada supermercado</h1>
                  <div className="cred">
                    <span>
                      <b>Planes</b>{" "}
                      {planes.planes
                        ? `${plural(planes.planes.clientes.filter((c) => c.plan === "gratis").length, "en plan gratis", "en plan gratis")} · ${plural(planes.planes.solicitudes.filter((s) => s.estado === "pendiente").length, "pide activar", "piden activar")}`
                        : "cargando…"}
                    </span>
                    <span>
                      <b>Cobros</b>{" "}
                      {cobros.cartera
                        ? `${plural(cobros.cartera.clientes.filter((c) => !c.exento).length, "con suscripción", "con suscripción")} · ${plural(cobros.cartera.clientes.filter((c) => c.dias_atraso !== null).length, "con atraso", "con atraso")}`
                        : "cargando…"}
                    </span>
                  </div>
                </div>
                {/* Arriba de todo, a la vista (2026-11-25): cuánto se debe y con
                    cuánto atraso, y cómo se reparten los planes. De las mismas
                    lecturas que listan las tablas de abajo. */}
                <div className="plat-bloque plat-mosaico" data-cobros-vistazo>
                  <div data-cobros-antiguedad>
                    <div className="et">Lo que se debe, por antigüedad</div>
                    {cobros.cartera ? (
                      <>
                        <p className="plat-frase" style={{ margin: "0 0 var(--s2)" }}>
                          {cobros.cartera.clientes.some((c) => c.dias_atraso !== null)
                            ? `Se deben ${plata(cobros.cartera.clientes.reduce((s, c) => s + (c.dias_atraso !== null ? c.saldo_pendiente_cop ?? 0 : 0), 0))}, de ${plural(cobros.cartera.clientes.filter((c) => c.dias_atraso !== null).length, "cliente", "clientes")}; el atraso más largo es de ${plural(Math.max(...cobros.cartera.clientes.map((c) => c.dias_atraso ?? 0)), "día", "días")}.`
                            : "Nadie está atrasado."}
                        </p>
                        <BarrasAntiguedad
                          tramos={tramosDeAntiguedad(cobros.cartera.clientes)}
                          vacio="Ningún cliente tiene una suscripción que cobrar."
                          ancho={480}
                        />
                      </>
                    ) : (
                      <p className="plat-nota">{cobros.error ? "No se pudo leer la cartera: ver abajo." : "Leyendo la cartera…"}</p>
                    )}
                  </div>
                  <div data-cobros-planes>
                    <div className="et">Los planes</div>
                    {planes.planes ? (
                      <BarraPartes
                        cifra={plural(planes.planes.clientes.length, "cliente", "clientes")}
                        partes={[
                          { t: "pago", v: planes.planes.clientes.filter((c) => c.plan === "pago" && !c.sin_fila).length, tono: "dato" },
                          { t: "gratis, pidió activar", v: planes.planes.clientes.filter((c) => c.plan === "gratis" && c.solicitud_pendiente).length, tono: "hueco" },
                          { t: "gratis", v: planes.planes.clientes.filter((c) => c.plan === "gratis" && !c.solicitud_pendiente).length, tono: "dato-tenue" },
                          { t: "completo (de antes)", v: planes.planes.clientes.filter((c) => c.sin_fila).length, tono: "resto" },
                        ]}
                        ancho={360}
                        vacio="Todavía no hay clientes."
                      />
                    ) : (
                      <p className="plat-nota">{planes.error ? "No se pudieron leer los planes: ver abajo." : "Leyendo los planes…"}</p>
                    )}
                  </div>
                </div>
                <section className="plat-cap" id="c-planes" data-cajon-planes>
                  <div className="plat-cap-cab">
                    <h2>Planes</h2>
                    <span className="der">gratis o pago, y las activaciones</span>
                  </div>
                  <TablaPlanes
                    planes={planes.planes}
                    error={planes.error}
                    onCambio={planes.recargar}
                    // Sólo cuando «Activar plan» registró una suscripción: la
                    // cartera de cobros tiene una fila nueva.
                    onSuscripcion={cobros.recargar}
                  />
                  <p className="plat-nota">
                    Un supermercado que se funda por el autoservicio nace en <b>plan gratis</b>: todo menos contratos y
                    reservas. Cuando entra la transferencia, <b>Activar plan</b> registra la suscripción y lo pasa a pago en
                    un paso. Los clientes de antes están completos sin haber pasado por aquí.
                  </p>
                </section>
                <section className="plat-cap" id="c-cobros">
                  <div className="plat-cap-cab">
                    <h2>Cobros</h2>
                    <span className="der">suscripciones, cuentas de cobro y pagos</span>
                  </div>
                  <TablaCobros
                    cartera={cobros.cartera}
                    error={cobros.error}
                    onCambio={cobros.recargar}
                    onEstadoMovido={mezclarEnLaLista}
                  />
                  <p className="plat-nota">
                    Se registra a mano: la cuenta de cobro que ya se emitió (RECABRA no factura ante la DIAN) y el pago que
                    entró por el banco, con lo que el supermercado retuvo. Un cliente sin suscripción queda <b>exento</b>.{" "}
                    {cobros.cartera?.cobranza_automatica
                      ? "La escalera automática está prendida: pasa sola a gracia y a sólo lectura a las suscripciones automáticas, y nunca suspende ni toca lo que puso una persona."
                      : "La escalera automática está apagada: sólo ensaya, y nada de esta tabla corta el servicio."}{" "}
                    Lo que hace el sistema lo firma <span className="cod">sistema:cobranza</span>.
                  </p>
                </section>
              </div>
            )}

            {ver === "datos" && (
              <div data-consola-datos>
                <div className="plat-tapa">
                  <div className="rotulo">Datos personales</div>
                  <h1>Lo que una persona pide sobre sus datos (Ley 1581)</h1>
                  <div className="cred">
                    <span>
                      <b>Plazos</b> consulta, 10 días hábiles · reclamo, 15
                    </span>
                    <span>
                      <b>Paso a paso</b> <span className="cod">docs/operacion.md</span> §11
                    </span>
                  </div>
                </div>
                <section className="plat-cap" id="d-supresiones">
                  <div className="plat-cap-cab">
                    <h2>Pedidos de supresión de un supermercado</h2>
                    <span className="der">
                      {supresiones.filas
                        ? `${plural(supresiones.filas.filter((f) => f.estado === "pendiente").length, "pendiente", "pendientes")} de ${supresiones.filas.length}`
                        : "cargando…"}
                    </span>
                  </div>
                  <TablaSupresiones filas={supresiones.filas} error={supresiones.error} setFilas={supresiones.setFilas} />
                  <p className="plat-nota">
                    Nada se borra desde aquí: la supresión de un supermercado entero, si corresponde, se ejecuta a mano y
                    fuera del sistema.
                  </p>
                </section>
                <section className="plat-cap" id="d-persona">
                  <div className="plat-cap-cab">
                    <h2>Los datos de una persona</h2>
                    <span className="der">consultar o suprimir</span>
                  </div>
                  <PanelTitulares />
                  <p className="plat-nota">
                    Cada atención deja constancia —sin el correo de la persona— y una línea en la bitácora de la plataforma
                    y en la del supermercado tocado.
                  </p>
                </section>
              </div>
            )}

            {ver === "sistema" && (
              <PanelSistema salud={capacidad.salud} error={capacidad.error} clientes={clientes} onFicha={abrirFicha} />
            )}

            {ver === "ajustes" && <PanelAjustes ajustes={ajustes} error={ajustesError} />}

            {ver === "informe" && (
              <InformeDeCartera
                periodo={periodo}
                esMesEnCurso={periodo === mesActual()}
                selectorDePeriodo={
                  <>
                    <label htmlFor="plat-periodo">Periodo</label>
                    {/* El `<select>` de A, no un `<input type="month">`: ese
                        control lo pinta el navegador en SU idioma y a 390 px se
                        corta. Los meses salen de la serie de doce. */}
                    <select
                      id="plat-periodo"
                      value={periodo}
                      onChange={(e) => setPeriodo(e.target.value || mesActual())}
                      title="El periodo manda sobre las métricas del informe."
                    >
                      {periodos.map((o) => (
                        <option key={o.p} value={o.p} disabled={o.sinDato && o.p !== periodo}>
                          {mesLargo(o.p)}
                          {o.sinDato ? " · sin dato" : ""}
                        </option>
                      ))}
                    </select>
                    {periodo === mesActual() && <span className="plat-chip plat-chip--parcial">mes en curso · parcial</span>}
                  </>
                }
                metricas={metricas}
                metricasError={metricasError}
                cargando={cargando}
                tendencia={tendencia}
                tendenciaError={tendenciaError}
                adopcion={adopcion}
                adopcionError={adopcionError}
                composicion={composicion}
                irAsesoria={() => irA("asesoria")}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
