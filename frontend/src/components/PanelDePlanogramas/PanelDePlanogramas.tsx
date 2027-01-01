import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, Check, CircleCheck, Clock, Download, Info, MoreHorizontal, RotateCcw, Search, User,
} from "lucide-react";
import { describeError } from "../../api/client";
import { urlDeFoto } from "../../api/guia";
import { leerCara, type VersionOut } from "../../api/planogramas";
import { leerFichaDeMontaje, revisarMontaje, type FichaDeMontaje } from "../../api/supervision";
import { hechoHoyDeLaSede, type LineaDeHechoHoy } from "../../api/panelDeVentas";
import {
  deshacerArmadoBien, deshacerLoCorregido, leerElPanel, recordarLaGuia, volverAMandarlaAArmar, type DatosDelPanelDePlanogramas,
} from "../../api/panelDePlanogramas";
import { useMedios } from "../../api/medios";
import { destinosDeLaGuia } from "../../utils/guia";
import { CaraDeLaGuia, repisasDeLaGuia } from "../Guia/HojaDeGuia";
import { useArmazon } from "../../store/armazonStore";
import { useFixtureStore } from "../../store/fixtureStore";
import { usePlanograma } from "../../store/planogramaStore";
import { RUTA_CORREGIR_PLANOGRAMAS, RUTA_PANEL_DE_PLANOGRAMAS, RUTA_PLANOGRAMAS, rutaDeLaHerramienta } from "../../estructura";
import { Def, Dialogo, Menu } from "../PanelDeVentas/comunes";
import { fecha, plural } from "../PanelDeVentas/ventas";
import {
  cuandoYQuien, estadoDeLoHecho, fraseDeLoHecho, hechoALaVista, inicioDelDia, lineasDeHechoHoy, sinElCorreo, yaDeshechas,
} from "../PanelDeVentas/hechoHoy";
import {
  DIAS_DE_ATRASO, NOMBRE_DE_LA_ETAPA, atrasoDeLaCara, codigoDeLaFila, csvDeLasCaras, desdeDeLaFila, elegidaEnElArmado,
  filasDeLaTablaDePlanogramas, fraseDelPanelDePlanogramas, menuDeLaCara, nombreDeLaCara, porRevisarEnElArmado, productosDeLaFila,
  tableroDePlanogramas, textoDelBotonDeLaCara, type AccionDeLaCara, type CaraDelPanel, type OpcionDelMenuDeLaCara, type OrdenDeLaTabla, type TarjetaDeLaCara,
} from "./planogramas";
import DatosPorCorregir from "./DatosPorCorregir";
import SugerenciasDeReparto, { nombreDeLaSugerencia } from "./Sugerencias";
import { ahoraNo, deshacerAhoraNo, leerSugerencias, type SugerenciasDeReparto as DatosDeSugerencias } from "../../api/avisosDeQuienMonta";
import "../Montaje/avisar.css";
import { avisarQueCambioElPanel } from "./cuenta";
import "../PanelDeVentas/panel-de-ventas.css";
import "./panel-de-planogramas.css";

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

const GRUPOS: Record<TarjetaDeLaCara["grupo"], { t: string; ic: ReactNode }> = {
  tu: { t: "Te toca a ti", ic: <User {...IC} /> },
  otros: { t: "Esperando a otros", ic: <Clock {...IC} /> },
  bien: { t: "Todo bien", ic: <CircleCheck {...IC} /> },
};

function InsG({ g, children }: { g: TarjetaDeLaCara["grupo"]; children: ReactNode }) {
  return <span className={`pv-g-ins g-${g}`}>{g === "tu" ? <User size={14} strokeWidth={1.75} aria-hidden /> : g === "otros" ? <Clock size={14} strokeWidth={1.75} aria-hidden /> : <Check size={14} strokeWidth={1.75} aria-hidden />}<span>{children}</span></span>;
}

/** Los motivos de «Hay que corregir» (el dibujo, §5.1). */
const MOTIVOS_DE_CORREGIR = ["Productos fuera de lugar", "Falta un producto", "La foto no se ve bien"];

/** «Te toca a ti» del Panel de planogramas lleva TODAS sus tarjetas (MAPA §5.1); las otras dos, hasta 4 y 3. */
const EN_LA_COLUMNA = { otros: 4, bien: 3 } as const;

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void> }

/** Las caras del panel con su nombre y si ya se le recordó hoy a quien monta. */
export function carasConNombre(d: DatosDelPanelDePlanogramas, recordadas: ReadonlySet<string>): CaraDelPanel[] {
  return d.caras.map((c) => ({ ...c, nombre: nombreDeLaCara(c), recordadoHoy: recordadas.has(c.codigo_cara.toUpperCase()) }));
}


/**
 * El Panel de planogramas (etapa 5 E; MAPA §5.1, ronda 16 dibujo 16, ronda 18):
 * la frase que suma, la pastilla de «Datos por corregir», el tablero de tres
 * columnas, la tabla «Planogramas», «Hecho hoy» y, a la derecha, «Revisar el
 * armado». Sólo con «Probar el diseño nuevo» y para quien administra. Espera a
 * tener todo antes de dibujar las columnas (nada salta de columna).
 */
export default function PanelDePlanogramas({ sede, pagina }: { sede: string; pagina: "panel" | "corregir" }) {
  const navigate = useNavigate();
  const [datos, setDatos] = useState<DatosDelPanelDePlanogramas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => setVuelta((x) => x + 1), []);
  useEffect(() => {
    let vivo = true;
    leerElPanel(sede).then((d) => {
      if (!vivo) return;
      setDatos(d); setError(null);
      // La insignia de la pestaña y «Tus sedes» cuentan lo mismo: que se relean.
      if (vuelta > 0) avisarQueCambioElPanel(sede);
    })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer el panel.")); });
    return () => { vivo = false; };
  }, [sede, vuelta]);
  // Al cerrar el planograma de una cara, el panel al día.
  const abierta = usePlanograma((s) => s.abierta);
  const habiaAbierta = useRef(false);
  useEffect(() => {
    if (abierta) { habiaAbierta.current = true; return; }
    if (habiaAbierta.current) { habiaAbierta.current = false; recargar(); }
  }, [abierta, recargar]);

  if (pagina === "corregir") {
    return <DatosPorCorregir sede={sede} onVolver={() => navigate(RUTA_PANEL_DE_PLANOGRAMAS)} onCambio={recargar} />;
  }
  return <ElPanel sede={sede} datos={datos} error={error} onRecargar={recargar} />;
}

function ElPanel({ sede, datos, error, onRecargar }: {
  sede: string; datos: DatosDelPanelDePlanogramas | null; error: string | null; onRecargar: () => void;
}) {
  const navigate = useNavigate();
  const cargando = datos === null;
  const hoy = datos?.hoy ?? "";
  const quienMonta = datos && datos.quien_monta.length === 1 ? datos.quien_monta[0] : "quien monta";
  const sinAQuien = !!datos && datos.quien_monta.length === 0;
  const motivoSinAQuien = `Nadie recibe los avisos de montaje de ${sede}: elige quién los recibe en Configuración › Equipo.`;

  // ── Avisos de abajo ──
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), deshacer ? 12_000 : 6_000);
  }, []);

  // ── «Hecho hoy» (sólo lo de planogramas) ──
  const [hecho, setHecho] = useState<LineaDeHechoHoy[] | null>(null);
  const [vueltaHecho, setVueltaHecho] = useState(0);
  const releer = useCallback(() => setVueltaHecho((x) => x + 1), []);
  // ── Ronda 17: «Sugerencias de reparto» ──
  const [sugerencias, setSugerencias] = useState<DatosDeSugerencias | null>(null);
  const [vueltaSug, setVueltaSug] = useState(0);
  useEffect(() => {
    let vivo = true;
    leerSugerencias(sede).then((d) => { if (vivo) setSugerencias(d); })
      .catch(() => { if (vivo) setSugerencias({ sede, erp_conectado: false, sugerencias: [], dejadas: [] }); });
    return () => { vivo = false; };
  }, [sede, vueltaSug]);
  useEffect(() => {
    let vivo = true;
    hechoHoyDeLaSede(sede, inicioDelDia())
      .then((l) => { if (vivo) setHecho(lineasDeHechoHoy(l, "planogramas")); })
      .catch(() => { if (vivo) setHecho([]); });
    return () => { vivo = false; };
  }, [sede, vueltaHecho]);
  const deshechas = useMemo(() => yaDeshechas(hecho ?? []), [hecho]);
  const [hechoTodo, setHechoTodo] = useState(false);
  const alVerTodo = useRef<number | null>(null);
  const hechoVisto = useMemo(() => hechoALaVista(hecho ?? [], hechoTodo), [hecho, hechoTodo]);
  const hechoMasRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (alVerTodo.current === null) return;
    const area = hechoMasRef.current?.closest<HTMLElement>("[data-area-del-panel]") ?? document.scrollingElement;
    if (area) area.scrollTop = alVerTodo.current;
    alVerTodo.current = null;
  }, [hechoTodo]);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const i = window.setInterval(() => setAhora(Date.now()), 30_000); return () => window.clearInterval(i); }, []);
  /** Lo recordado hoy: de la bitácora y de lo que se acaba de tocar. */
  const [recordadasAhora, setRecordadasAhora] = useState<Set<string>>(new Set());
  const recordadas = useMemo(() => {
    const s = new Set(recordadasAhora);
    for (const l of hecho ?? []) if (l.accion === "planograma.recordado" && l.entidad_id) s.add(l.entidad_id.toUpperCase());
    return s;
  }, [hecho, recordadasAhora]);
  // El tablero espera a «Hecho hoy» (lo recordado hoy cambia la columna de un armado atrasado).
  const listo = !cargando && hecho !== null;
  const caras = useMemo(() => (datos ? carasConNombre(datos, recordadas) : []), [datos, recordadas]);
  const tt = useMemo(() => tableroDePlanogramas(caras, hoy, quienMonta), [caras, hoy, quienMonta]);

  // ── «Revisar el armado» ──
  const [elegida, setElegida] = useState<string | null>(null);
  const armada = elegidaEnElArmado(caras, elegida);
  const armadoRef = useRef<HTMLElement>(null);
  const verArmado = (c: CaraDelPanel) => {
    setElegida(c.codigo_cara);
    window.setTimeout(() => { armadoRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }); armadoRef.current?.focus(); }, 0);
  };

  // ── Abrir el planograma de una cara: las páginas de Planogramas (etapa F9,
  //    MAPA §4). «Crear» lleva a «Nuevo planograma» con esa cara elegida; lo
  //    del borrador («Abrir el borrador», «Publicarlo», «Agregar productos»),
  //    al borrador. ──
  const claveDe = (c: Pick<CaraDelPanel, "codigo" | "cara" | "caras">) => (c.caras === 2 ? `${c.codigo}-${c.cara}` : c.codigo).toUpperCase();
  const abrirLaCara = (c: CaraDelPanel, que: "cara" | "borrador" | "crear" | "sugerir" = "cara") => {
    if (que === "crear" || c.etapa === "sin") {
      navigate(`${RUTA_PLANOGRAMAS}/nuevo?tipo=${encodeURIComponent(`${c.tipo_de_mueble ?? ""}:${c.caras}`)}&cara=${encodeURIComponent(claveDe(c))}`);
      return;
    }
    navigate(rutaDeLaHerramienta(claveDe(c), que));
  };
  const verDondeQueda = (c: CaraDelPanel) => useFixtureStore.getState().pedirEnfoque3D(c.fixture_id, c.cara);

  // ── Recordarle ──
  const [recordando, setRecordando] = useState<string | null>(null);
  const recordar = async (c: CaraDelPanel) => {
    if (sinAQuien) { avisar(motivoSinAQuien); return; }
    if (!c.version) return;
    setRecordando(c.codigo_cara);
    try {
      const r = await recordarLaGuia(c.version.id);
      setRecordadasAhora((s) => new Set(s).add(c.codigo_cara.toUpperCase()));
      const a = r.a.length === 1 ? r.a[0] : "quien monta";
      avisar(`Le recordaste a ${a} la guía de ${c.nombre}.${r.sede_de_ejemplo ? " En la sede de ejemplo no sale ningún correo." : !r.smtp_listo ? " El correo no está configurado: no salió." : ""}`);
    } catch (e) {
      avisar(describeError(e, "No se pudo recordarle. Prueba de nuevo."));
    } finally {
      setRecordando(null);
      releer();
    }
  };

  // ── El «⋯» y los botones de las tarjetas ──
  const [historial, setHistorial] = useState<CaraDelPanel | null>(null);
  const opcion = (id: OpcionDelMenuDeLaCara, c: CaraDelPanel) => {
    if (id === "abrir") return abrirLaCara(c);
    if (id === "crear") return abrirLaCara(c, "crear");
    if (id === "armado" || id === "resolver") return verArmado(c);
    if (id === "historial") return setHistorial(c);
    if (id === "donde") return verDondeQueda(c);
  };
  const menuDe = (t: TarjetaDeLaCara) => (
    <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta={`Más acciones: ${t.cara.nombre}`} dataMenu="tarjeta"
      items={menuDeLaCara(t).map((it) => ({ texto: it.texto, data: it.id, onClick: () => opcion(it.id, t.cara) }))} />
  );
  const TEXTO: Record<AccionDeLaCara, string> = Object.fromEntries(
    (["revisar-foto", "resolver", "recordar", "ver-armado", "abrir-borrador", "publicar", "agregar", "crear"] as AccionDeLaCara[])
      .map((a) => [a, textoDelBotonDeLaCara(a, quienMonta)]),
  ) as Record<AccionDeLaCara, string>;
  const hacer = (a: AccionDeLaCara, c: CaraDelPanel) => {
    if (a === "revisar-foto" || a === "resolver" || a === "ver-armado") return verArmado(c);
    if (a === "recordar") return void recordar(c);
    if (a === "crear") return abrirLaCara(c, "crear");
    return abrirLaCara(c, "borrador");
  };
  // El botón de una tarjeta pedido desde «Tus sedes» (etapa 5 F): lo mismo que
  // en el tablero, y sólo si esa cara sigue pidiendo eso.
  const pedidoAlPanel = useArmazon((s) => s.pedidoAlPanel);
  useEffect(() => {
    const p = pedidoAlPanel;
    if (!p || p.panel !== "planogramas" || p.tipo !== "accion" || p.sede.trim().toUpperCase() !== sede.trim().toUpperCase() || !listo) return;
    useArmazon.getState().pedirAlPanel(null);
    const t = tt.tu.find((x) => x.cara.codigo_cara === p.clave);
    if (t && t.accion === p.accion) hacer(t.accion, t.cara);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoAlPanel, listo, sede]);
  const boton = (t: TarjetaDeLaCara, pri: boolean) => {
    if (!t.accion) return null;
    const dis = t.accion === "recordar" && sinAQuien;
    return (
      <button type="button" className={`pv-btn pv-btn-chico${pri ? " pv-btn-pri" : ""}`} data-accion={t.accion}
        aria-disabled={dis || undefined} title={dis ? motivoSinAQuien : TEXTO[t.accion]}
        aria-label={t.accion === "crear" ? `Crear el planograma de ${t.cara.nombre}` : undefined}
        disabled={t.accion === "recordar" && recordando === t.cara.codigo_cara}
        onClick={() => hacer(t.accion!, t.cara)}>
        {TEXTO[t.accion]}
      </button>
    );
  };
  const nombre = (c: CaraDelPanel) => (
    <button type="button" className="pv-nombre" onClick={() => abrirLaCara(c)}>{c.nombre}</button>
  );
  const tarjeta = (t: TarjetaDeLaCara, i: number) => {
    const b = boton(t, t.grupo === "tu" && i === 0);
    const frase = t.accion && TEXTO[t.accion] === t.frase ? "" : t.frase;
    return (
      <li key={t.cara.codigo_cara} className={t.grupo === "tu" ? "pv-tarjeta-tu" : undefined} data-tarjeta={t.cara.codigo_cara} data-grupo={t.grupo}>
        <div className="crece">
          {nombre(t.cara)}
          {frase && <span className="pv-chico pv-c2" title={frase}>{frase}</span>}
        </div>
        <span className="pv-tarjeta-acc">{b}{menuDe(t)}</span>
      </li>
    );
  };

  // ── La tabla ──
  const [grupo, setGrupo] = useState<TarjetaDeLaCara["grupo"] | "">("");
  const [busca, setBusca] = useState("");
  const [orden, setOrden] = useState<OrdenDeLaTabla>("etapa");
  const tablaRef = useRef<HTMLElement>(null);
  const filas = useMemo(() => filasDeLaTablaDePlanogramas(tt, { grupo, busca, orden }), [tt, grupo, busca, orden]);
  const nFilas = filas.con.length + filas.sin.length;
  const conPlanograma = caras.filter((c) => c.etapa !== "sin").length;
  const irALaTabla = (g: TarjetaDeLaCara["grupo"]) => {
    setGrupo(g);
    window.setTimeout(() => tablaRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 0);
  };
  const th = (campo: "cara" | "desde" | "etapa", texto: string) => {
    const act = orden.replace("-", "") === campo, desc = orden.startsWith("-");
    return (
      <th aria-sort={act ? (desc ? "descending" : "ascending") : undefined} scope="col">
        <button type="button" className="pv-orden" onClick={() => setOrden((act && !desc ? `-${campo}` : campo) as OrdenDeLaTabla)}>
          {texto}{act ? (desc ? <ArrowDown {...IC} size={14} /> : <ArrowUp {...IC} size={14} />) : <ArrowUpDown {...IC} size={14} />}
        </button>
      </th>
    );
  };
  const exportar = () => {
    const csv = csvDeLasCaras(caras);
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `planogramas-${sede.toLowerCase()}-${hoy}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    avisar(`Se descargó ${a.download} con ${plural(caras.length, "cara", "caras")}.`);
  };

  if (error && !datos) {
    return (
      <div className="pv" data-panel-de-planogramas>
        <div className="pv-alerta pv-alerta-error" role="alert"><AlertCircle {...IC} />
          <div className="crece"><b>{error}</b>
            <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={onRecargar}><RotateCcw {...IC} /> Reintentar</button></div>
          </div>
        </div>
      </div>
    );
  }
  if (datos && caras.length === 0) {
    return (
      <div className="pv" data-panel-de-planogramas>
        <header className="pv-cab"><div className="pv-cab-txt"><h1>Panel de planogramas</h1></div></header>
        <div className="pv-tarjeta"><div className="pv-vacio">
          <b>Ninguna cara lleva planograma en {sede}</b>
          <span>Llevan planograma los muebles que no se venden. Márcalos en Diseñar el plano.</span>
          <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" onClick={() => navigate("/plano")}>Diseñar el plano</button>
        </div></div>
      </div>
    );
  }

  return (
    <div className="pv" data-panel-de-planogramas>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1>Panel de planogramas</h1>
          <p data-frase-del-panel aria-busy={!listo || undefined}>{listo ? fraseDelPanelDePlanogramas(tt, sede) : "Contando las caras…"}</p>
        </div>
        <div className="pv-cab-acc">
          <button type="button" className="pv-btn" onClick={exportar} disabled={!listo} data-exportar-csv><Download {...IC} /> Exportar CSV</button>
        </div>
      </header>

      {datos && datos.datos_por_corregir > 0 && (
        <ul className="pv-pastillas" aria-label="Fuera de las columnas">
          <li data-pastilla="corregir">
            <button type="button" className="pv-pastilla" onClick={() => navigate(RUTA_CORREGIR_PLANOGRAMAS)}>
              <b>{datos.datos_por_corregir}</b> {datos.datos_por_corregir === 1 ? "dato por corregir" : "datos por corregir"}<span className="pv-pastilla-verbo">Revisar</span>
            </button>
          </li>
        </ul>
      )}

      <section className="pv-tarjeta" aria-labelledby="pp-tablero-tit" data-tablero>
        <div className="pv-tarjeta-cab">
          <h2 id="pp-tablero-tit">¿Cómo van tus planogramas?</h2>
          <Def titulo="¿Cómo van tus planogramas?">Cada cara que lleva planograma está en una sola columna. Lo de «Te toca a ti» lleva su botón.</Def>
        </div>
        <div className="pv-tablero-cols">
          {(["tu", "otros", "bien"] as const).map((g) => {
            const xs = !listo ? [] : g === "tu" ? tt.tu : g === "otros" ? tt.otros.slice(0, EN_LA_COLUMNA.otros) : tt.bien.slice(0, EN_LA_COLUMNA.bien);
            const N = !listo ? 0 : tt[g].length;
            return (
              <section key={g} className={`pv-col-g g-${g}`} aria-labelledby={`pp-g-${g}`} data-columna={g}>
                <div className="pv-col-g-cab">
                  <span className="pv-g-ic" aria-hidden="true">{GRUPOS[g].ic}</span>
                  <div>
                    <h3 id={`pp-g-${g}`}>{GRUPOS[g].t}</h3>
                    <p className="pv-col-g-n" data-col={g}><b>{N}</b> <span>{N === 1 ? "cara" : "caras"}</span></p>
                  </div>
                </div>
                <ul className="pv-g-items">
                  {!listo ? <li><span className="pv-chico pv-c2" role="status">Contando…</span></li> : xs.length ? xs.map(tarjeta) : (
                    <li><span className="pv-chico pv-c2">{g === "tu" ? "Nada por hacer hoy." : g === "otros" ? "Nadie tiene nada pendiente." : "Todavía ninguna."}</span></li>
                  )}
                </ul>
                <div className="pv-col-g-pie">
                  {g === "otros" && N > 0 && <button type="button" className="pv-enlace" onClick={() => irALaTabla("otros")}>Ver en la lista</button>}
                  {g === "bien" && N > EN_LA_COLUMNA.bien && <button type="button" className="pv-enlace" onClick={() => irALaTabla("bien")}>Ver todas ({N})</button>}
                </div>
              </section>
            );
          })}
        </div>
      </section>

      <div className="pv-dos-col">
        <div className="pv-col">
          <section className="pv-tarjeta" id="lista" ref={tablaRef} aria-labelledby="pp-lista-tit" data-tabla-planogramas aria-busy={!listo || undefined}>
            <div className="pv-tarjeta-cab">
              <h2 id="pp-lista-tit">Planogramas{grupo ? `: ${GRUPOS[grupo].t.toLowerCase()}` : ""}</h2>
              <span className="pv-chico pv-c2">
                <span data-tabla-caras={nFilas}>{plural(nFilas, "cara", "caras")}</span>
                {grupo || busca.trim() ? " en esta vista" : `: ${conPlanograma} con planograma y ${caras.length - conPlanograma} sin planograma todavía`}.
              </span>
              {grupo && <span className="pv-empuja"><button type="button" className="pv-enlace" onClick={() => setGrupo("")}>Quitar el filtro</button></span>}
            </div>
            <div className="pv-tabla-herr">
              <label className="pv-buscar">
                <Search {...IC} />
                <span className="sr-only">Buscar cara o producto</span>
                <input type="search" placeholder="Buscar cara o producto…" value={busca} autoComplete="off" onChange={(e) => setBusca(e.target.value)} data-buscar-caras />
              </label>
            </div>
            {!listo ? (
              <div className="pv-vacio" role="status">Cargando planogramas…</div>
            ) : !nFilas ? (
              <div className="pv-vacio">
                <b>Ningún planograma coincide</b>
                <button type="button" className="pv-btn pv-btn-chico" onClick={() => { setGrupo(""); setBusca(""); }}>Quitar los filtros</button>
              </div>
            ) : (
              <div className="pv-tabla-env">
                <table className="pv-tabla">
                  <caption className="sr-only">Planogramas de {sede}</caption>
                  <thead>
                    <tr>{th("cara", "Cara")}<th scope="col">Productos</th>{th("desde", "Desde")}{th("etapa", "Qué pasa")}</tr>
                  </thead>
                  <tbody>
                    {[...filas.con, ...filas.sin].map((t) => (
                      <tr key={t.cara.codigo_cara} data-fila-cara={t.cara.codigo_cara}>
                        <td>
                          <button type="button" className="pv-nombre pv-semi" onClick={() => abrirLaCara(t.cara)}>{t.cara.nombre}{t.cara.tipo ? <span className="pv-c2 pp-tipo"> · {t.cara.tipo}</span> : null}</button>
                          <div className="pv-cod">{codigoDeLaFila(t.cara)}</div>
                        </td>
                        <td className={`pv-chico${t.cara.etapa === "sin" ? " pv-c2" : ""}`}>{productosDeLaFila(t.cara)}</td>
                        <td className={`pv-chico${t.cara.etapa === "sin" ? " pv-c2" : ""}`}>{desdeDeLaFila(t.cara)}</td>
                        <td><InsG g={t.grupo}>{t.cara.etapa === "sin" ? "Crear su planograma" : t.frase}</InsG></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={4} data-pie-caras>{plural(nFilas, "cara", "caras")}</td></tr></tfoot>
                </table>
              </div>
            )}
          </section>

          <section className="pv-tarjeta" aria-labelledby="pp-hecho-tit" data-hecho-hoy>
            <div className="pv-tarjeta-cab">
              <h2 id="pp-hecho-tit">Hecho hoy</h2>
              <Def titulo="Hecho hoy">Lo que hizo hoy la administración de {sede} en los planogramas, con quién lo hizo. Lo que no le avisa a nadie se deshace durante 10 minutos; lo que le manda la guía a quien monta no se deshace.</Def>
            </div>
            <div className="pv-tarjeta-cuerpo">
              {hecho === null ? <p className="pv-chico pv-c2">Cargando…</p> : hecho.length === 0 ? (
                <p className="pv-chico pv-c2">Todavía nada. Lo que resuelvas hoy queda aquí, con «Deshacer» durante 10 minutos.</p>
              ) : (
                <ul className="pv-hecho">
                  {hechoVisto.filas.map((l) => {
                    const e = deshechas.has(l.id) ? "nada" : estadoDeLoHecho(l, ahora);
                    return (
                      <li key={l.id} data-hecho={l.accion}>
                        <div className="crece">
                          <div className="pv-chico">{fraseDeLoHecho(l)}</div>
                          <div className="pv-rotulo pv-c2">{cuandoYQuien(l)}</div>
                        </div>
                        {e === "no-se-deshace" && <span className="pv-rotulo pv-c2" data-no-se-deshace>No se deshace</span>}
                        {e === "ya-no" && <span className="pv-rotulo pv-c2">Ya no se puede deshacer</span>}
                        {e === "deshacer" && (
                          <button type="button" className="pv-btn pv-btn-chico" data-deshacer onClick={() => void deshacerDeLaBitacora(l)}>
                            <RotateCcw {...IC} /> Deshacer
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {hechoVisto.pie && (
              <div className="pv-tarjeta-pie pv-hecho-pie" data-hecho-pie>
                <span className="pv-chico pv-c2">{hechoVisto.pie.texto}</span>
                <button type="button" className="pv-enlace" aria-expanded={hechoTodo} ref={hechoMasRef}
                  onClick={(e) => {
                    const area = e.currentTarget.closest<HTMLElement>("[data-area-del-panel]") ?? document.scrollingElement;
                    alVerTodo.current = area ? area.scrollTop : 0;
                    setHechoTodo((x) => !x);
                  }}>
                  {hechoVisto.pie.enlace}
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="pv-col">
          <RevisarElArmado
            ref={armadoRef}
            c={listo ? armada : null}
            cargando={!listo}
            otras={listo ? porRevisarEnElArmado(caras).filter((x) => x !== armada) : []}
            sede={sede}
            hoy={hoy}
            quienMonta={quienMonta}
            sinAQuien={sinAQuien}
            motivoSinAQuien={motivoSinAQuien}
            ejemplo={!!datos?.sede_de_ejemplo}
            onElegir={(c) => setElegida(c.codigo_cara)}
            onElegirQuienRecibe={() => useArmazon.getState().abrirAjustes("avisos")}
            onHecho={(texto, deshacer) => {
              onRecargar(); releer();
              avisar(texto, deshacer ? async () => { await deshacer(); onRecargar(); releer(); } : undefined);
            }}
            onError={(texto) => { avisar(texto); onRecargar(); }}
          />

          {listo && sugerencias && (
            <SugerenciasDeReparto sede={sede} datos={sugerencias}
              onRevisar={(x) => {
                const c = caras.find((y) => y.fixture_id === x.fixture_id && y.cara === x.cara);
                if (c) abrirLaCara(c, "sugerir");
              }}
              onAhoraNo={(x) => {
                const nombre = x.nombre || nombreDeLaSugerencia(sede, x.codigo_cara);
                ahoraNo(sede, x.planograma_id).then(() => {
                  setVueltaSug((v) => v + 1); releer();
                  avisar(`Dejaste para el mes que viene la sugerencia de reparto de ${nombre}.`, async () => {
                    await deshacerAhoraNo(sede, x.planograma_id); setVueltaSug((v) => v + 1); releer();
                  });
                }).catch((e) => avisar(describeError(e, "No se pudo. Prueba de nuevo.")));
              }}
              onConectarElErp={() => useArmazon.getState().abrirAjustes("cuenta")} />
          )}
        </div>
      </div>

      {historial && <HistorialDeLaCara c={historial} sede={sede} onCerrar={() => setHistorial(null)} />}

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className="pv-aviso" role="status">
            <CircleCheck {...IC} />
            <span className="crece">{a.texto}</span>
            {a.deshacer && (
              <button type="button" className="pv-btn" onClick={() => {
                const f = a.deshacer!;
                setAvisos((xs) => xs.filter((x) => x.id !== a.id));
                f().then(() => avisar("Listo: se deshizo.")).catch((e) => avisar(describeError(e, "No se pudo deshacer.")));
              }}><RotateCcw {...IC} /> Deshacer</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  /** «Deshacer» desde «Hecho hoy»: «Armado bien» y lo de «Datos por corregir». */
  async function deshacerDeLaBitacora(l: LineaDeHechoHoy) {
    const [codigo = "", externo] = sinElCorreo(l.detalle).split(" · ").map((x) => x.trim());
    try {
      if (l.accion === "planograma.revision") {
        const c = caras.find((x) => x.codigo_cara.toUpperCase() === codigo.toUpperCase());
        if (!c?.version) throw new Error("Esa cara ya cambió: mira «Revisar el armado».");
        await deshacerArmadoBien(c.version.id);
      } else if (l.accion === "planograma.producto_quitado") {
        await deshacerLoCorregido("quitar", sede, codigo, externo);
      } else if (l.accion === "planograma.producto_dejado") {
        await deshacerLoCorregido("dejar", sede, codigo, externo);
      } else if (l.accion === "planograma.retirado_sin_cara") {
        await deshacerLoCorregido("retirar", sede, codigo);
      } else if (l.accion === "planograma.sugerencia_pospuesta") {
        // Ronda 17: «Ahora no» de una sugerencia de reparto.
        const x = sugerencias?.dejadas.find((d) => d.codigo_cara.toUpperCase() === codigo.toUpperCase());
        if (!x) throw new Error("Esa sugerencia ya cambió: mira «Sugerencias de reparto».");
        await deshacerAhoraNo(sede, x.planograma_id);
        setVueltaSug((v) => v + 1);
      }
      onRecargar(); releer();
      avisar("Listo: se deshizo.");
    } catch (e) {
      avisar(describeError(e, "No se pudo deshacer."));
      releer();
    }
  }
}

// ─── «Revisar el armado» (§5.1, ronda 16 dibujo 16) ───────────────────────────

interface PropsDelArmado {
  c: CaraDelPanel | null;
  cargando: boolean;
  otras: CaraDelPanel[];
  sede: string;
  hoy: string;
  quienMonta: string;
  sinAQuien: boolean;
  motivoSinAQuien: string;
  /** La sede de ejemplo no manda correos. */
  ejemplo: boolean;
  onElegir: (c: CaraDelPanel) => void;
  onElegirQuienRecibe: () => void;
  onHecho: (texto: string, deshacer?: () => Promise<void>) => void;
  onError: (texto: string) => void;
}

const RevisarElArmado = forwardRef<HTMLElement, PropsDelArmado>(function RevisarElArmado(p, ref) {
  const { c } = p;
  const [ficha, setFicha] = useState<FichaDeMontaje | null | undefined>(undefined);
  const [motivo, setMotivo] = useState(MOTIVOS_DE_CORREGIR[0]);
  const [guardando, setGuardando] = useState(false);
  useMedios((s) => s.token); // la foto se vuelve a pedir con el token de medios al día
  const versionId = c?.version?.estado === "vigente" ? c.version.id : null;
  useEffect(() => {
    if (versionId === null) { setFicha(null); return; }
    let vivo = true;
    setFicha(undefined);
    leerFichaDeMontaje(versionId).then((f) => { if (vivo) setFicha(f); }).catch(() => { if (vivo) setFicha(null); });
    return () => { vivo = false; };
  }, [versionId, c?.etapa]);
  const repisas = useMemo(() => (ficha ? repisasDeLaGuia(ficha) : []), [ficha]);
  const destinos = useMemo(() => (ficha ? destinosDeLaGuia(ficha, repisas) : []), [ficha, repisas]);

  if (!c || !c.version) {
    return (
      <section className="pv-tarjeta" id="armado" ref={ref} tabIndex={-1} aria-labelledby="pp-armado-tit" data-revisar-el-armado>
        <div className="pv-tarjeta-cab"><h2 id="pp-armado-tit">Revisar el armado</h2></div>
        {p.cargando ? <div className="pv-vacio" role="status">Buscando lo que hay por revisar…</div>
          : <div className="pv-vacio"><CircleCheck {...IC} size={24} /><b>Nada por revisar</b><span>No hay fotos por revisar ni armados atrasados.</span></div>}
      </section>
    );
  }
  const v = c.version;
  const guia = (
    <figure data-la-guia>
      <div className="pp-guia">{ficha === undefined ? <div className="pv-sin-foto">Buscando la guía…</div>
        : ficha === null ? <div className="pv-sin-foto">No se pudo leer la guía</div>
        : <CaraDeLaGuia guia={ficha} destinos={destinos} repisas={repisas} />}</div>
      <figcaption><b>La guía</b>, versión {v.numero}</figcaption>
    </figure>
  );
  const foto = c.fotos[0];
  const deQuien = `La foto de ${p.quienMonta}`;
  const fotoTxt = c.aviso?.en ? (c.aviso.en.slice(0, 10) === p.hoy ? `hoy a las ${horaCorta(c.aviso.en)}` : fecha(c.aviso.en.slice(0, 10))) : "";
  const conFoto = (
    <figure data-la-foto>
      {foto ? <a href={urlDeFoto(foto)} target="_blank" rel="noreferrer"><img src={urlDeFoto(foto)} alt={`${deQuien}, ${c.nombre}`} /></a>
        : <div className="pv-sin-foto">{c.etapa === "revisar" ? "Avisó que quedó armada, sin foto" : "Todavía no hay foto"}</div>}
      <figcaption>{foto || c.etapa === "revisar" ? <><b>{deQuien}</b>{fotoTxt ? `, ${fotoTxt}` : ""}</> : deQuien}</figcaption>
    </figure>
  );
  const sinAQuienLinea = p.sinAQuien && (
    <p className="pv-linea-estado"><Info {...IC} /><span className="crece">Nadie recibe los avisos de montaje de {p.sede}: «Hay que corregir» y «Recordarle» no le llegarían a nadie.</span>
      <button type="button" className="pv-enlace" onClick={p.onElegirQuienRecibe}>Elegir quién los recibe</button></p>
  );

  const armadoBien = async () => {
    setGuardando(true);
    try {
      await revisarMontaje({ version_id: v.id, resultado: "coincide" });
      p.onHecho(`Marcaste bien armado el planograma de ${c.nombre}.`, () => deshacerArmadoBien(v.id));
    } catch (e) { p.onError(describeError(e, "No se pudo guardar. Prueba de nuevo.")); }
    finally { setGuardando(false); }
  };
  const hayQueCorregir = async () => {
    if (p.sinAQuien) { p.onError(p.motivoSinAQuien); return; }
    setGuardando(true);
    try {
      const r = await revisarMontaje({ version_id: v.id, resultado: "no_coincide", otra_cosa: true, nota: motivo, reenviar: true });
      const a = r.reenvio === "enviada" && r.reenviada_a.length === 1 ? r.reenviada_a[0] : p.quienMonta;
      p.onHecho(`Le pediste a ${a} que corrija el armado.${r.reenvio === "enviada" ? ""
        : p.ejemplo ? " En la sede de ejemplo no sale ningún correo." : " El correo no está configurado: no salió."}`);
    } catch (e) { p.onError(describeError(e, "No se pudo guardar. Prueba de nuevo.")); }
    finally { setGuardando(false); }
  };
  const rearmar = async () => {
    if (p.sinAQuien) { p.onError(p.motivoSinAQuien); return; }
    setGuardando(true);
    try {
      const r = await volverAMandarlaAArmar(v.id);
      const a = r.a.length === 1 ? r.a[0] : p.quienMonta;
      p.onHecho(`Le volviste a mandar a ${a} la guía de ${c.nombre}.${r.sede_de_ejemplo ? " En la sede de ejemplo no sale ningún correo." : !r.smtp_listo ? " El correo no está configurado: no salió." : ""}`);
    } catch (e) { p.onError(describeError(e, "No se pudo volver a mandar la guía. Prueba de nuevo.")); }
    finally { setGuardando(false); }
  };

  const n = atrasoDeLaCara(c, p.hoy);
  const tarde = n >= DIAS_DE_ATRASO;
  let detalle: ReactNode = null;
  if (c.etapa === "revisar") {
    detalle = (
      <>
        <label className="pv-campo">
          <span>Si hay que corregir, el motivo</span>
          <select value={motivo} onChange={(e) => setMotivo(e.target.value)} data-motivo-de-corregir>{MOTIVOS_DE_CORREGIR.map((m) => <option key={m}>{m}</option>)}</select>
        </label>
        <div className="pv-fila">
          <button type="button" className="pv-btn pv-btn-pri" disabled={guardando} onClick={() => void armadoBien()} data-armado-bien><Check {...IC} /> Armado bien</button>
          <button type="button" className="pv-btn" disabled={guardando} aria-disabled={p.sinAQuien || undefined} title={p.sinAQuien ? p.motivoSinAQuien : undefined}
            onClick={() => void hayQueCorregir()} data-hay-que-corregir>Hay que corregir</button>
        </div>
        {sinAQuienLinea}
      </>
    );
  } else if (c.etapa === "nosepudo") {
    const m = c.aviso?.motivo_legible;
    detalle = (
      <>
        <div className="pv-alerta pv-alerta-error"><AlertCircle {...IC} /><div className="crece"><b>No se pudo armar{m ? `: ${m.toLowerCase()}` : ""}</b>
          {`Lo avisó ${c.aviso?.por ?? p.quienMonta}${c.aviso?.en ? ` el ${fecha(c.aviso.en.slice(0, 10))}` : ""}.`}{c.aviso?.nota ? ` «${c.aviso.nota}»` : ""}</div></div>
        <div className="pv-fila">
          <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" disabled={guardando} aria-disabled={p.sinAQuien || undefined} title={p.sinAQuien ? p.motivoSinAQuien : undefined}
            onClick={() => void rearmar()} data-volver-a-mandarlo>Volver a mandarlo a armar</button>
        </div>
        {sinAQuienLinea}
      </>
    );
  } else if (c.etapa === "corregir") {
    detalle = (
      <div className={`pv-alerta${tarde ? " pv-alerta-error" : ""}`} data-atraso={n}><AlertCircle {...IC} />
        <div className="crece"><b>Pediste corregir el {fecha(c.espera_desde)}{tarde ? `: lleva ${n} días` : ""}</b>{c.revision?.nota ?? ""}{c.revision?.nota ? ". " : ""}{tarde ? `Con ${DIAS_DE_ATRASO} días o más pasa a «Te toca a ti»: recuérdale a ${p.quienMonta}.` : `Le toca a ${p.quienMonta}.`}</div></div>
    );
  } else if (c.etapa === "armar") {
    detalle = (
      <div className={`pv-alerta${tarde ? " pv-alerta-error" : ""}`} data-atraso={n}><Clock {...IC} />
        <div className="crece"><b>Publicado el {fecha(c.espera_desde)}, {n === 0 ? "hoy" : `hace ${plural(n, "día", "días")}`} sin armar</b>
          {tarde ? `Con ${DIAS_DE_ATRASO} días o más pasa a «Te toca a ti»: recuérdale a ${p.quienMonta}.` : `Le toca a ${p.quienMonta}.`}</div></div>
    );
  }
  return (
    <section className="pv-tarjeta" id="armado" ref={ref} tabIndex={-1} aria-labelledby="pp-armado-tit" data-revisar-el-armado={c.codigo_cara}>
      <div className="pv-tarjeta-cab">
        <div className="crece">
          <h2 id="pp-armado-tit">Revisar el armado</h2>
          <div className="pv-chico pv-c2">{c.nombre}{c.tipo ? ` · ${c.tipo}` : ""}, versión {v.numero}</div>
        </div>
        <span className="pv-ins">{NOMBRE_DE_LA_ETAPA[c.etapa]}</span>
      </div>
      <div className="pv-tarjeta-cuerpo pv-pila">
        <div className="pv-lado-a-lado">{guia}{conFoto}</div>
        {detalle}
        {p.otras.length > 0 && (
          <div className="pv-pila-2">
            <span className="pv-chico pv-c2">También:</span>
            <div className="pv-chips">
              {p.otras.map((o) => (
                <button key={o.codigo_cara} type="button" className="pv-chip-armado" onClick={() => p.onElegir(o)}>
                  {o.nombre}<span className="n">{NOMBRE_DE_LA_ETAPA[o.etapa]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
});

/** «9:40 a. m.», la hora de Colombia. */
function horaCorta(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(t);
}

/** «Historial de la …» (el «⋯» de una tarjeta): las versiones publicadas, la de hoy primero. */
function HistorialDeLaCara({ c, sede, onCerrar }: { c: CaraDelPanel; sede: string; onCerrar: () => void }) {
  const [versiones, setVersiones] = useState<VersionOut[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    leerCara(sede, c.fixture_id, c.cara).then((d) => { if (vivo) setVersiones(d.planograma.versiones); })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer el historial.")); });
    return () => { vivo = false; };
  }, [sede, c.fixture_id, c.cara]);
  const ESTADO: Record<string, string> = { no_rige: "Todavía no rige", sin_montar: "Por armar en la tienda", por_revisar: "Foto por revisar", no_se_pudo: "No se pudo armar", coincide: "Armado bien", no_coincide: "Hay que corregir", sin_registro: "Sin aviso de armado" };
  return (
    <Dialogo titulo={`Historial de ${c.nombre}`} onCerrar={onCerrar} data="historial-de-la-cara"
      pie={<button type="button" className="pv-btn" onClick={onCerrar}>Cerrar</button>}>
      {error ? <p className="pv-error" role="alert">{error}</p> : versiones === null ? <p className="pv-chico pv-c2">Cargando…</p> : versiones.length === 0 ? (
        <p className="pv-chico pv-c2">Todavía no se publicó ninguna versión.</p>
      ) : (
        <ol className="pv-lineas pp-historial">
          {versiones.map((x) => (
            <li key={x.id}>
              <div className="crece">
                <div className="pv-medio">Versión {x.numero}{x.estado === "vigente" ? ", la de hoy" : x.estado === "programada" ? `, rige el ${fecha(x.rige_desde)}` : x.estado === "retirada" ? ", retirada" : ""}</div>
                <div className="pv-chico pv-c2">Publicada el {fecha((x.publicada_en ?? x.rige_desde).slice(0, 10))}{x.publicada_por ? ` por ${x.publicada_por}` : ""}.{x.montaje ? ` ${ESTADO[x.montaje.estado] ?? ""}.` : ""}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Dialogo>
  );
}
