import { useFixtureStore } from "../../store/fixtureStore";
import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, Camera, Check, CircleCheck, Clock, Download, History, Info, MapPin,
  MoreHorizontal, Plus, RotateCcw, Search, Upload, User, X,
} from "lucide-react";
import { describeError } from "../../api/client";
import { fileUrl } from "../../api/files";
import { verificarMontaje } from "../../api/mounts";
import { planometriaDelEspacio, planometriaUrl } from "../../api/planograms";
import {
  darleMasDias, deshacerElApartado, deshacerElCorte, deshacerLaAprobacion, deshacerLaSubida, hechoHoyDeLaSede,
  recordarElArmado, subirLaFotoTu, volverAMandarloAArmar, type LineaDeHechoHoy,
} from "../../api/panelDeVentas";
import { fichaDeLaVenta } from "../../api/fichaDelContrato";
import { deshacerElEstado, deshacerPasarALaBase, deshacerSuPct } from "../../api/corregir";
import { deshacerPrecio } from "../../api/precioSinForma";
import { getSpaceByCode } from "../../api/spaces";
import { Menu } from "./comunes";
import { AnotarLasVentasDialogo, CancelarApartadoDialogo, SoltarDialogo } from "./dialogos";
import { ReenviarDialogo, TerminarDialogo } from "./FichaDelContrato";
import { armarLaFicha, type Alcance, type ContratoDeLaFicha, type MuebleDeLaFicha } from "./ficha";
import {
  POR_PAGINA, VISTAS, agrupar, csvDeLasLineas, dias, fecha, filasDeLaTabla, fraseDelPanel, pesos, plural, tablero,
  textoDeLoQueNoSeSuma, textoDelBoton, venceTexto, vigentesHoy, EN_LA_COLUMNA, DIAS_DE_ATRASO, motivoSinEditarEntero, masDias, menuDeLaTarjeta,
  type Accion, type Grupo, type LineaDelPanel, type OpcionDelMenu, type Orden, type Tarjeta, type Vista,
} from "./ventas";
import { cuandoYQuien, estadoDeLoHecho, fraseDeLoHecho, hechoALaVista, inicioDelDia, lineasDeHechoHoy, yaDeshechas } from "./hechoHoy";
import { useArmazon } from "../../store/armazonStore";
import { deshacerElAviso, type AvisoDeQuienMonta, type VentasDelProveedor } from "../../api/avisosDeQuienMonta";
import AvisosDeQuienMontaDialogo, { type ComoEstaElEspacio } from "./AvisosDeQuienMonta";
import { Propuesta, TarjetaAQuienOfrecer } from "./AQuienOfrecer";
import type { FilaParaOfrecer } from "./ofrecer";
import { avisoDe } from "./hechoHoy";
import "../Montaje/avisar.css";
import "./panel-de-ventas.css";

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Lo que `DashboardView` le pasa al panel: SUS datos y SUS funciones. El
 *  panel cambia la forma, no lo que se cuenta (`ventas.ts`). */
export interface DatosDelPanel {
  sede: string;
  hoy: string;
  lineas: LineaDelPanel[];
  /** Todavía no llegó lo que decide la columna de cada mueble (contratos,
   *  reservas, montaje, cortes, ventas): el tablero, la tabla y «Revisar el
   *  armado» esperan, para que nada salte de columna ni cierre un «⋯» abierto. */
  cargando: boolean;
  /** Algo no se pudo leer: con qué. */
  sinLeer: string[];
  onReintentar: () => void;
  /** Quién recibe los avisos de montaje de la sede (sus correos); null mientras se pregunta. */
  quienMonta: string[] | null;
  libres: { enteros: number; enParte: number };
  datosPorCorregir: number;
  valor: {
    contratado: number; apartado: number; libre: number;
    porVentas: { proveedor: string; nombre: string; corte: { mes: string; monto: number } | null }[];
    bajo: { nombre: string; alMes: number; tarifa: number }[];
  };
  /** Ronda 17: los avisos de quien monta que esperan (la pastilla); null mientras se leen. */
  avisosDeQuienMonta?: AvisoDeQuienMonta[] | null;
  /** Cómo está un espacio en RECABRA (por su código completo), para el diálogo de los avisos. */
  espacioDelAviso?: (codigo: string) => ComoEstaElEspacio;
  /** Ronda 17: «A quién ofrecerle espacio» (null mientras se lee). */
  ofrecer?: { erp: boolean; filas: FilaParaOfrecer[]; ventasDe: (proveedor: string) => VentasDelProveedor | null } | null;
  /** Al volver de la ficha del contrato (etapa 5 B): el aviso de lo que se
   *  hizo allá y, con «Ver el armado», el mueble que hay que mostrar. */
  alVolver?: { n: number; aviso?: string; armado?: string; deshacer?: () => Promise<void> };
  acciones: {
    /** Abre la ficha del contrato (etapa 5 B) de ese mueble; con `tab`, en esa pestaña. */
    abrirFicha: (l: LineaDelPanel, tab?: "cobro") => void;
    /** «Firmar contrato» de un apartado (etapa 5 C): el paso «Cerrar» con sus muebles. */
    firmar: (l: LineaDelPanel) => void;
    renovar: (l: LineaDelPanel) => void;
    /** «Ofrecérsela a otro» (etapa 5 C): Vender desde el día siguiente, sin proveedor. */
    ofrecer: (l: LineaDelPanel) => void;
    /** «Editar el contrato» (etapa 5 C): el contrato con ese proveedor, entero. */
    /** Con varios muebles, el contrato entero; si no se pudo abrir, por qué. */
    /** `abrir`: el contrato entero con el lápiz de `l` ya abierto (ronda 20, 4 A). */
    editar: (l: LineaDelPanel, delContrato: LineaDelPanel[], abrir?: boolean) => void | null | Promise<string | null>;
    /** Algo cambió un contrato o un apartado: se releen los de la sede. */
    recargar: () => void;
    /** Se anotó un corte (o se deshizo): se releen los cortes y los cobros. */
    recargarCortes: (l: LineaDelPanel, monto: number | null) => void;
    subirDibujo: (l: LineaDelPanel) => void;
    resolver: (l: LineaDelPanel) => void;
    ubicar: (l: LineaDelPanel) => void;
    venderUnEspacio: () => void;
    cargarPlanilla: () => void;
    verLibres: () => void;
    verDatosPorCorregir: () => void;
    verTerminados: () => void;
    verVencenEnElPlano: () => void;
    elegirQuienRecibe: () => void;
    /** Se aprobó, se pidió otra foto, se subió o se deshizo: se relee el montaje. */
    recargarMontaje: () => void;
    /** Ronda 17: se resolvió o se deshizo un aviso de quien monta. */
    recargarAvisos?: () => void;
    /** Vender ese espacio (código completo), con el proveedor si se sabe (y el precio fijado). */
    venderElEspacio?: (espacio: string, proveedor: string | null, alMes?: number | null) => void;
    /** La ficha del espacio («Ver en el plano»). */
    verElEspacio?: (codigo: string) => void;
    /** Configuración › Cuenta, donde se conecta el ERP y se ponen los NIT. */
    conectarElErp?: () => void;
  };
}

/** La «i» con su definición. */
function Def({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <span className="pv-def">
      <button type="button" aria-label={`Qué es «${titulo}»`}><Info {...IC} /></button>
      <span className="pv-globo" role="tooltip">{children}</span>
    </span>
  );
}

const GRUPOS: Record<Grupo, { t: string; ic: ReactNode }> = {
  tu: { t: "Te toca a ti", ic: <User {...IC} /> },
  otros: { t: "Esperando a otros", ic: <Clock {...IC} /> },
  bien: { t: "Todo bien", ic: <CircleCheck {...IC} /> },
  fin: { t: "Ya terminó", ic: <Check {...IC} /> },
};

function InsG({ g, children }: { g: Grupo; children: ReactNode }) {
  return <span className={`pv-g-ins g-${g}`}>{g === "tu" ? <User size={14} strokeWidth={1.75} aria-hidden /> : g === "otros" ? <Clock size={14} strokeWidth={1.75} aria-hidden /> : g === "bien" ? <Check size={14} strokeWidth={1.75} aria-hidden /> : <CircleCheck size={14} strokeWidth={1.75} aria-hidden />}<span>{children}</span></span>;
}

const NOMBRE_DEL_ARMADO: Record<string, string> = {
  foto: "Foto por revisar", armar: "Por armar", otra: "Otra foto pedida", dibujo: "Falta el dibujo", nosepudo: "No se pudo armar", aprobado: "Aprobado",
};
const MOTIVOS_DE_OTRA_FOTO = ["Falta el cartel de arriba", "Productos fuera de lugar", "La foto no se ve bien", "No es el mueble del contrato"];

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void> }

/** Trae `el` arriba del área del panel sin rodar la ventana: `scrollIntoView`
 *  rodaba también la página y la barra de arriba quedaba fuera (etapa 5 F). */
function aLaVista(el: HTMLElement | null, suave = false) {
  if (!el) return;
  const area = el.closest<HTMLElement>("[data-area-del-panel]");
  if (!area || area.scrollHeight <= area.clientHeight) { el.scrollIntoView({ block: "start", behavior: suave ? "smooth" : "auto" }); return; }
  area.scrollTo({ top: area.scrollTop + el.getBoundingClientRect().top - area.getBoundingClientRect().top - 8, behavior: suave ? "smooth" : "auto" });
}

export default function PanelDeVentas({ datos }: { datos: DatosDelPanel }) {
  const { sede, hoy, lineas, acciones } = datos;
  /** La sede todavía no tiene plano (spec F3, H12): se esconde lo que no sirve. */
  const sedeVacia = useFixtureStore((s) => (s.fixturesBySede[sede]?.length ?? 0) === 0 && s.sede === sede && s.lastSyncedAt != null);
  /** Quien monta, por su correo (la libreta guarda correos): uno, o «quien monta». */
  const quienMonta = datos.quienMonta && datos.quienMonta.length === 1 ? datos.quienMonta[0] : "quien monta";
  const sinAQuien = datos.quienMonta !== null && datos.quienMonta.length === 0;
  const motivoSinAQuien = `Nadie recibe los avisos de montaje de ${sede}: elige quién los recibe en Configuración › Equipo.`;

  // ── Avisos de abajo ──
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), deshacer ? 12_000 : 6_000);
  }, []);

  // ── Ronda 17: los avisos de quien monta y la propuesta ──
  const [verAvisos, setVerAvisos] = useState(false);
  const pastillaAvisos = useRef<HTMLButtonElement>(null);
  const [propuesta, setPropuesta] = useState<FilaParaOfrecer | null>(null);
  const deLaPropuesta = useRef<HTMLButtonElement | null>(null);
  const cerrarPropuesta = useCallback(() => {
    setPropuesta(null);
    window.setTimeout(() => deLaPropuesta.current?.focus(), 0);
  }, []);

  // ── «Hecho hoy» ──
  const [hecho, setHecho] = useState<LineaDeHechoHoy[] | null>(null);
  const [vueltaHecho, setVueltaHecho] = useState(0);
  const releer = useCallback(() => setVueltaHecho((x) => x + 1), []);
  useEffect(() => {
    let vivo = true;
    hechoHoyDeLaSede(sede, inicioDelDia()).then((l) => { if (vivo) setHecho(lineasDeHechoHoy(l)); }).catch(() => { if (vivo) setHecho([]); });
    return () => { vivo = false; };
  }, [sede, vueltaHecho]);
  /** Lo ya deshecho no vuelve a ofrecer «Deshacer». */
  const deshechas = useMemo(() => yaDeshechas(hecho ?? []), [hecho]);
  /** Ronda 18: cerrado, las 5 últimas; «Ver todo (N)» abre el resto y «Ver menos» lo cierra.
   *  El foco se queda en el enlace y la página no salta (se guarda dónde estaba). */
  const [hechoTodo, setHechoTodo] = useState(false);
  const alVerTodo = useRef<number | null>(null);
  const hechoVisto = useMemo(() => hechoALaVista(hecho ?? [], hechoTodo), [hecho, hechoTodo]);
  const hechoMasRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (alVerTodo.current === null) return;
    // El panel rueda dentro de su área (`data-area-del-panel`), no la ventana.
    const area = hechoMasRef.current?.closest<HTMLElement>("[data-area-del-panel]") ?? document.scrollingElement;
    if (area) area.scrollTop = alVerTodo.current;
    alVerTodo.current = null;
  }, [hechoTodo]);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const i = window.setInterval(() => setAhora(Date.now()), 30_000); return () => window.clearInterval(i); }, []);
  /** Lo recordado hoy (de la bitácora y de lo que se acaba de tocar). */
  const [recordadosAhora, setRecordadosAhora] = useState<Set<number>>(new Set());
  const recordadosHoy = useMemo(() => {
    const s = new Set(recordadosAhora);
    for (const l of hecho ?? []) if (l.accion === "montaje.recordado" && l.entidad === "contrato" && l.entidad_id) s.add(Number(l.entidad_id));
    return s;
  }, [hecho, recordadosAhora]);
  const conRecordados = useMemo(
    () => (recordadosHoy.size ? lineas.map((l) => (l.leaseId !== null && recordadosHoy.has(l.leaseId) ? { ...l, recordadoHoy: true } : l)) : lineas),
    [lineas, recordadosHoy],
  );
  const tt = useMemo(() => tablero(conRecordados, hoy, quienMonta), [conRecordados, hoy, quienMonta]);
  const todasT = useMemo(() => [...tt.tu, ...tt.otros, ...tt.bien, ...tt.fin], [tt]);
  const contratos = useMemo(() => agrupar(todasT.map((x) => x.linea)).length, [todasT]);

  // ── «Revisar el armado» ──
  const porRevisar = useMemo(
    () => todasT.filter((x) => ["foto", "nosepudo", "armar", "otra", "dibujo"].includes(x.linea.armado.estado) && x.etapa !== "vencido"),
    [todasT],
  );
  const [elegido, setElegido] = useState<string | null>(null);
  const armado = porRevisar.find((x) => x.linea.clave === elegido)
    ?? porRevisar.find((x) => x.linea.armado.estado === "foto") ?? porRevisar[0] ?? null;
  const armadoRef = useRef<HTMLElement>(null);
  const verArmado = (l: LineaDelPanel) => {
    setElegido(l.clave);
    window.setTimeout(() => aLaVista(armadoRef.current, true), 0);
    window.setTimeout(() => armadoRef.current?.focus({ preventScroll: true }), 0);
  };

  // ── Al volver de la ficha del contrato ──
  const alVolver = datos.alVolver;
  useEffect(() => {
    if (!alVolver || !alVolver.n) return;
    releer();
    if (alVolver.aviso) {
      const d = alVolver.deshacer;
      avisar(alVolver.aviso, d ? async () => { await d(); acciones.recargar(); releer(); } : undefined);
    }
    if (alVolver.armado) {
      const l = lineas.find((x) => x.clave === alVolver.armado);
      if (l) verArmado(l);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alVolver?.n]);

  // ── Recordarle ──
  const [recordando, setRecordando] = useState<number | null>(null);
  const recordar = async (l: LineaDelPanel) => {
    if (sinAQuien) { avisar(motivoSinAQuien); return; }
    if (l.leaseId === null) return;
    setRecordando(l.leaseId);
    try {
      const r = await recordarElArmado(l.leaseId);
      setRecordadosAhora((s) => new Set(s).add(l.leaseId!));
      const a = r.a.length === 1 ? r.a[0] : "quien monta";
      avisar(`Le recordaste a ${a} el armado de ${l.nombre}.${r.sede_de_ejemplo ? " En la sede de ejemplo no sale ningún correo." : !r.smtp_listo ? " El correo no está configurado: no salió." : ""}`);
      releer();
    } catch (e) {
      avisar(describeError(e, "No se pudo recordarle. Prueba de nuevo."));
      releer();
    } finally {
      setRecordando(null);
    }
  };

  // ── Las acciones del «⋯» (etapa 5 C) ──
  type Dlg =
    | { tipo: "soltar" | "cancelar" | "anotar"; l: LineaDelPanel }
    | { tipo: "terminar"; clave: string; contratos: ContratoDeLaFicha[]; desde: MuebleDeLaFicha; alcance: Alcance }
    | { tipo: "reenviar"; clave: string; c: ContratoDeLaFicha; ejemplo: boolean };
  const [dlg, setDlg] = useState<Dlg | null>(null);
  /** Lo hecho que no avisa: el aviso con «Deshacer» (10 minutos). */
  const listo = (texto: string, deshacer?: () => Promise<void>, despues?: () => void) => {
    acciones.recargar(); releer();
    avisar(texto, deshacer ? async () => { await deshacer(); acciones.recargar(); despues?.(); releer(); } : undefined);
  };
  /** La venta de ese mueble, para «Terminar el contrato…» y «Reenviar el contrato». */
  const conLaVenta = async (l: LineaDelPanel, luego: (clave: string, cs: ContratoDeLaFicha[], m: MuebleDeLaFicha, ejemplo: boolean) => void) => {
    const clave = l.leaseId !== null ? `c${l.leaseId}` : `r${l.reservaId}`;
    try {
      const f = await fichaDeLaVenta(clave);
      const cs = armarLaFicha(f.lineas, lineas, hoy);
      const m = cs.flatMap((c) => c.muebles).find((x) => x.clave === clave);
      if (!m) { avisar("Este contrato ya no está: recarga y mira cómo quedó."); return; }
      luego(clave, cs, m, f.sede_de_ejemplo);
    } catch (e) { avisar(describeError(e, "No se pudo leer el contrato.")); }
  };
  const delMismoContrato = (l: LineaDelPanel) => todasT.map((x) => x.linea).filter((y) => agrupar([y, l]).length === 1 && y.leaseId !== null && !y.apartado);
  const [dandoDias, setDandoDias] = useState<number | null>(null);
  const opcion = (id: OpcionDelMenu, l: LineaDelPanel) => {
    if (id === "ficha") return acciones.abrirFicha(l);
    if (id === "dias") {
      if (l.reservaId === null || dandoDias !== null) return;
      const rid = l.reservaId;
      setDandoDias(rid);
      darleMasDias(rid, 7).then((r) => {
        listo(`Le diste 7 días más al apartado de la ${l.nombre}: se suelta el ${fecha(masDias(r.caduca, 1))}.`, async () => { await deshacerElApartado(rid); });
      }).catch((e) => avisar(describeError(e, "No se le pudieron dar más días."))).finally(() => setDandoDias(null));
      return;
    }
    if (id === "soltar" || id === "cancelar" || id === "anotar") return setDlg({ tipo: id, l });
    if (id === "renovar") return acciones.renovar(l);
    if (id === "ofrecer") return acciones.ofrecer(l);
    if (id === "armado") return verArmado(l);
    if (id === "recordar") return void recordar(l);
    if (id === "cortes") return acciones.abrirFicha(l, "cobro");
    if (id === "cara") return acciones.ubicar(l);
    if (id === "editar") return void Promise.resolve(acciones.editar(l, delMismoContrato(l), true)).then((r) => { if (r) avisar(r); });
    if (id === "reenviar") return void conLaVenta(l, (clave, cs, m, ejemplo) => {
      const c = cs.find((x) => x.muebles.includes(m));
      if (c) setDlg({ tipo: "reenviar", clave, c, ejemplo });
    });
    if (id === "terminar") return void conLaVenta(l, (clave, cs, m) => {
      const c = cs.find((x) => x.muebles.includes(m));
      setDlg({ tipo: "terminar", clave, contratos: cs, desde: m, alcance: c && c.muebles.length > 1 ? "contrato" : "linea" });
    });
  };
  const menuDe = (x: Tarjeta) => {
    const items = menuDeLaTarjeta(x, hoy, quienMonta, sinAQuien ? motivoSinAQuien : null);
    return (
      <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta={`Más acciones: ${nombreDe(x.linea)}`} dataMenu="tarjeta"
        items={items.map((it) => ({
          texto: it.texto, peligro: it.peligro, data: it.id, onClick: () => opcion(it.id, x.linea),
          deshabilitado: (it.id === "editar" && delMismoContrato(x.linea).length > 1 ? motivoSinEditarEntero(delMismoContrato(x.linea)) : null) ?? it.deshabilitado,
        }))} />
    );
  };

  const hacer = (a: Accion, l: LineaDelPanel) => {
    if (a === "revisar-foto" || a === "resolver" || a === "subir-dibujo" || a === "ver-armado") return verArmado(l);
    if (a === "recordar") return void recordar(l);
    if (a === "firmar") return acciones.firmar(l);
    if (a === "renovar") return acciones.renovar(l);
    if (a === "ubicar") return acciones.ubicar(l);
    if (a === "anotar") return setDlg({ tipo: "anotar", l });
  };
  const TEXTO = (a: Accion) => textoDelBoton(a, quienMonta);
  const boton = (x: Tarjeta, pri: boolean) => {
    if (!x.accion) return null;
    const dis = x.accion === "recordar" && sinAQuien;
    return (
      <button type="button" className={`pv-btn pv-btn-chico${pri ? " pv-btn-pri" : ""}`} data-accion={x.accion}
        aria-disabled={dis || undefined} title={dis ? motivoSinAQuien : undefined}
        disabled={x.accion === "recordar" && recordando === x.linea.leaseId}
        onClick={() => hacer(x.accion!, x.linea)}>
        {TEXTO(x.accion)}
      </button>
    );
  };
  const nombreDe = (l: LineaDelPanel) => `${l.nombre}${l.esParticipacion && l.pct !== null ? `, el ${l.pct} %` : ""}`;

  // ── El tablero ──
  const [verTodosTu, setVerTodosTu] = useState(false);
  const tarjeta = (x: Tarjeta, i: number) => {
    const b = boton(x, x.grupo === "tu" && i === 0);
    const frase = x.grupo === "tu" && x.accion && TEXTO(x.accion) === x.frase ? "" : x.frase;
    return (
      <li key={x.linea.clave} className={x.grupo === "tu" ? "pv-tarjeta-tu" : undefined} data-tarjeta={x.linea.clave} data-grupo={x.grupo}>
        <div className="crece">
          <button type="button" className="pv-nombre" onClick={() => acciones.abrirFicha(x.linea)}>{nombreDe(x.linea)}</button>
          {frase && <span className="pv-chico pv-c2">{frase}</span>}
          {x.mas > 0 && <span className="pv-rotulo pv-c2">y {x.mas} más</span>}
        </div>
        <span className="pv-tarjeta-acc">{b}{menuDe(x)}</span>
      </li>
    );
  };

  // ── La tabla ──
  const [vista, setVista] = useState<Vista>("");
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState<Grupo | "">("");
  const [orden, setOrden] = useState<Orden>("vence");
  const [pag, setPag] = useState(1);
  const tablaRef = useRef<HTMLElement>(null);
  const filas = useMemo(() => filasDeLaTabla(todasT, hoy, { vista, busca, grupo, orden }), [todasT, hoy, vista, busca, grupo, orden]);
  const cuantosEn = (v: Vista) => filasDeLaTabla(todasT, hoy, { vista: v, busca: "", grupo: "", orden: "vence" }).length;
  const grupos = useMemo(() => agrupar(filas.map((x) => x.linea)).map((ls) => ls.map((l) => filas.find((x) => x.linea === l)!)), [filas]);
  const pags = Math.max(1, Math.ceil(grupos.length / POR_PAGINA));
  const pagina = Math.min(pag, pags);
  const deLaPagina = grupos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const total = vigentesHoy(filas, hoy);
  const v30 = cuantosEn("v30");
  const enVista = !!(grupo || vista || busca.trim());
  const irALaTabla = (g: Grupo) => {
    setGrupo(g); setVista(""); setPag(1);
    window.setTimeout(() => aLaVista(tablaRef.current, true), 0);
  };
  // ── Lo que piden «Tus sedes» y el buscador (etapa 5 F) ──
  // «Ver cuáles» y los atajos del buscador: la tabla con su vista o un
  // proveedor. El botón de una tarjeta: lo mismo que el botón en el tablero, y
  // sólo si esa tarjeta sigue pidiendo eso (si cambió, se ve cómo quedó).
  const pedidoAlPanel = useArmazon((s) => s.pedidoAlPanel);
  useEffect(() => {
    const p = pedidoAlPanel;
    if (!p || p.panel !== "ventas" || p.sede.trim().toUpperCase() !== sede.trim().toUpperCase()) return;
    if (p.tipo === "tabla") {
      useArmazon.getState().pedirAlPanel(null);
      setVista(p.vista ?? ""); setBusca(p.busca ?? ""); setGrupo(""); setPag(1);
      window.setTimeout(() => {
        aLaVista(tablaRef.current);
        tablaRef.current?.querySelector<HTMLElement>(p.busca ? "[data-buscar-contratos]" : `[data-chip="${p.vista ?? "todos"}"]`)?.focus({ preventScroll: true });
      }, 0);
      return;
    }
    // Lo demás espera a que el tablero esté (y a «Hecho hoy»: lo recordado hoy cambia el botón).
    if (datos.cargando || hecho === null) return;
    useArmazon.getState().pedirAlPanel(null);
    if (p.tipo === "fotos") {
      const x = porRevisar.find((t) => t.linea.armado.estado === "foto") ?? porRevisar[0];
      if (x) verArmado(x.linea);
      else window.setTimeout(() => { aLaVista(armadoRef.current); armadoRef.current?.focus({ preventScroll: true }); }, 0);
      return;
    }
    const t = tt.tu.find((x) => x.linea.clave === p.clave);
    if (t && t.accion === p.accion) hacer(t.accion, t.linea);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoAlPanel, datos.cargando, hecho, sede]);

  // Las fechas de la raya: de lo más viejo a lo más lejano de la tabla.
  const eje = useMemo(() => {
    const ds = todasT.flatMap((x) => [x.linea.desde, x.linea.hasta]).filter(Boolean).sort();
    const a = ds[0] ?? hoy, z = ds[ds.length - 1] ?? hoy;
    const desde = a < hoy ? a : hoy, hasta = z > hoy ? z : hoy;
    const total = Math.max(1, dias(desde, hasta));
    return { desde, hasta, x: (iso: string) => Math.max(0, Math.min(100, (dias(desde, iso) / total) * 100)) };
  }, [todasT, hoy]);
  const marcas = useMemo(() => {
    const out: { iso: string; t: string }[] = [];
    const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    const y = Number(eje.desde.slice(0, 4)), m = Number(eje.desde.slice(5, 7));
    const meses = Math.max(1, (Number(eje.hasta.slice(0, 4)) - y) * 12 + Number(eje.hasta.slice(5, 7)) - m);
    const paso = meses > 9 ? 3 : meses > 4 ? 2 : 1;
    for (let i = 0; i <= meses; i += paso) {
      const mm = ((m - 1 + i) % 12) + 1, yy = y + Math.floor((m - 1 + i) / 12);
      const iso = `${yy}-${String(mm).padStart(2, "0")}-01`;
      if (iso < eje.desde) continue;
      out.push({ iso, t: `${MES[mm - 1]}${out.length === 0 || mm <= paso ? ` ${yy}` : ""}` });
    }
    return out.slice(0, 6);
  }, [eje]);
  const th = (campo: "espacio" | "proveedor" | "vence" | "mes" | "etapa", texto: string, num = false) => {
    const act = orden.replace("-", "") === campo, desc = orden.startsWith("-");
    return (
      <th className={num ? "num" : undefined} aria-sort={act ? (desc ? "descending" : "ascending") : undefined} scope="col">
        <button type="button" className="pv-orden" onClick={() => { setOrden((act && !desc ? `-${campo}` : campo) as Orden); setPag(1); }}>
          {num && (act ? (desc ? <ArrowDown {...IC} size={14} /> : <ArrowUp {...IC} size={14} />) : <ArrowUpDown {...IC} size={14} />)}
          {texto}
          {!num && (act ? (desc ? <ArrowDown {...IC} size={14} /> : <ArrowUp {...IC} size={14} />) : <ArrowUpDown {...IC} size={14} />)}
        </button>
      </th>
    );
  };

  const exportar = () => {
    const csv = csvDeLasLineas(todasT.map((x) => x.linea), sede);
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `contratos-${sede.toLowerCase()}-${hoy}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    const nCsv = todasT.filter((x) => !x.linea.apartado).length;
    avisar(`Se descargó ${a.download} con ${plural(nCsv, "mueble", "muebles")}, en el formato de «Cargar de una planilla».`);
  };

  const tu = verTodosTu ? tt.tu : tt.tu.slice(0, EN_LA_COLUMNA.tu);
  const libresN = datos.libres.enteros + datos.libres.enParte;
  /** Ronda 17: espera a tenerlos (no salta la fila de pastillas). */
  const nAvisos = datos.cargando ? 0 : datos.avisosDeQuienMonta?.length ?? 0;

  if (propuesta && datos.ofrecer) {
    return (
      <Propuesta fila={propuesta} sede={sede} erp={datos.ofrecer.erp} ventas={datos.ofrecer.ventasDe(propuesta.proveedor)}
        onVolver={cerrarPropuesta}
        onVender={(alMes) => acciones.venderElEspacio?.(propuesta.espacio, propuesta.proveedor, alMes)}
        onConectarElErp={() => acciones.conectarElErp?.()} onPonerSuNit={() => acciones.conectarElErp?.()} />
    );
  }

  return (
    <div className="pv" data-panel-de-ventas>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1>Panel de ventas</h1>
          <p data-frase-del-panel aria-busy={datos.cargando || undefined}>{datos.cargando ? "Contando lo vendido…" : fraseDelPanel(tt, contratos)}</p>
        </div>
        <div className="pv-cab-acc">
          {/* En una sede vacía, la planilla todavía no sirve (spec F3, H12). */}
          {!sedeVacia && <button type="button" className="pv-btn" onClick={acciones.cargarPlanilla}><Upload {...IC} /> Cargar de una planilla</button>}
          <button type="button" className="pv-btn" onClick={exportar} data-exportar-csv><Download {...IC} /> Exportar CSV</button>
          <button type="button" className="pv-btn pv-btn-pri" onClick={acciones.venderUnEspacio}><Plus {...IC} /> Vender un espacio</button>
        </div>
      </header>

      {(libresN > 0 || datos.datosPorCorregir > 0 || nAvisos > 0) && (
        <ul className="pv-pastillas" aria-label="Fuera de las columnas">
          {libresN > 0 && (
            <li data-pastilla="libres">
              <button type="button" className="pv-pastilla" onClick={acciones.verLibres}>
                <b>{libresN}</b> {libresN === 1 ? "espacio libre" : "espacios libres"}<span className="pv-pastilla-verbo">Vender</span>
              </button>
              <Def titulo={`${libresN} espacios libres`}>{plural(datos.libres.enteros, "entero", "enteros")} y {plural(datos.libres.enParte, "con una parte libre", "con una parte libre")}.</Def>
            </li>
          )}
          {nAvisos > 0 && (
            <li data-pastilla="avisos">
              <button type="button" className="pv-pastilla" ref={pastillaAvisos} aria-haspopup="dialog" onClick={() => setVerAvisos(true)}>
                <b>{nAvisos}</b> {nAvisos === 1 ? "aviso de quien monta" : "avisos de quien monta"}<span className="pv-pastilla-verbo">Ver</span>
              </button>
              <Def titulo={`${nAvisos} ${nAvisos === 1 ? "aviso" : "avisos"} de quien monta`}>Lo que quien monta vio en la tienda y no es de una tarea suya. No cuenta en las columnas.</Def>
            </li>
          )}
          {datos.datosPorCorregir > 0 && (
            <li data-pastilla="corregir">
              <button type="button" className="pv-pastilla" onClick={acciones.verDatosPorCorregir}>
                <b>{datos.datosPorCorregir}</b> {datos.datosPorCorregir === 1 ? "dato por corregir" : "datos por corregir"}<span className="pv-pastilla-verbo">Revisar</span>
              </button>
            </li>
          )}
        </ul>
      )}

      {datos.sinLeer.length > 0 && (
        <div className="pv-alerta pv-alerta-error" role="alert" style={{ marginBottom: 24 }}>
          <AlertCircle {...IC} />
          <div className="crece"><b>No se pudo leer {datos.sinLeer.join(", ")}</b>Lo que ya estaba guardado no se perdió. Las columnas pueden estar incompletas.
            <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={datos.onReintentar}><RotateCcw {...IC} /> Reintentar</button></div>
          </div>
        </div>
      )}

      <section className="pv-tarjeta" aria-labelledby="pv-tablero-tit" data-tablero>
        <div className="pv-tarjeta-cab">
          <h2 id="pv-tablero-tit">¿Cómo van tus ventas?</h2>
          <Def titulo="¿Cómo van tus ventas?">Cada mueble vendido está en una sola columna. Lo de «Te toca a ti» lleva su botón.</Def>
        </div>
        <div className="pv-tablero-cols">
          {(["tu", "otros", "bien"] as const).map((g) => {
            const xs = datos.cargando ? [] : g === "tu" ? tu : g === "otros" ? tt.otros.slice(0, EN_LA_COLUMNA.otros) : tt.bien.slice(0, EN_LA_COLUMNA.bien);
            const N = datos.cargando ? 0 : tt[g].length;
            return (
              <section key={g} className={`pv-col-g g-${g}`} aria-labelledby={`pv-g-${g}`} data-columna={g}>
                <div className="pv-col-g-cab">
                  <span className="pv-g-ic" aria-hidden="true">{GRUPOS[g].ic}</span>
                  <div>
                    <h3 id={`pv-g-${g}`}>{GRUPOS[g].t}</h3>
                    <p className="pv-col-g-n" data-col={g}><b>{N}</b> <span>{N === 1 ? "mueble" : "muebles"}</span></p>
                  </div>
                </div>
                <ul className="pv-g-items">
                  {datos.cargando ? <li><span className="pv-chico pv-c2" role="status">Contando…</span></li> : xs.length ? xs.map(tarjeta) : (
                    <li><span className="pv-chico pv-c2">{g === "tu" ? "Nada por hacer hoy." : g === "otros" ? "Nadie tiene nada pendiente." : "Todavía ninguno."}</span></li>
                  )}
                </ul>
                <div className="pv-col-g-pie">
                  {g === "tu" && N > EN_LA_COLUMNA.tu && (
                    <button type="button" className="pv-enlace" onClick={() => setVerTodosTu((v) => !v)}>{verTodosTu ? "Ver menos" : `Ver todos (${N})`}</button>
                  )}
                  {g === "otros" && N > 0 && <button type="button" className="pv-enlace" onClick={() => irALaTabla("otros")}>{N > EN_LA_COLUMNA.otros ? `Ver los ${N} en la tabla` : "Ver en la tabla"}</button>}
                  {g === "bien" && N > EN_LA_COLUMNA.bien && <button type="button" className="pv-enlace" onClick={() => irALaTabla("bien")}>Ver todos ({N})</button>}
                </div>
              </section>
            );
          })}
        </div>
        {!datos.cargando && tt.fin.length > 0 && (
          <p className="pv-tablero-fin pv-chico" data-fin={tt.fin.length}>
            <InsG g="fin">{tt.fin.length === 1 ? "1 mueble ya terminó" : `${tt.fin.length} muebles ya terminaron`}</InsG>
            <span>el último mes: {tt.fin.map((x) => `${x.linea.nombre}, el ${fecha(x.linea.hasta)}`).join("; ")}.</span>
            <button type="button" className="pv-enlace" onClick={() => irALaTabla("fin")}>Ver en la tabla</button>
          </p>
        )}
      </section>

      <div className="pv-dos-col">
        <div className="pv-col">
          <section className="pv-tarjeta" id="contratos" ref={tablaRef} aria-labelledby="pv-ct-tit" data-tabla-contratos aria-busy={datos.cargando || undefined}>
            <div className="pv-tarjeta-cab">
              <h2 id="pv-ct-tit">Contratos{grupo ? `: ${GRUPOS[grupo].t.toLowerCase()}` : ""}</h2>
              <span className="pv-chico pv-c2">
                {enVista ? "En esta vista, " : ""}<span data-tabla-muebles={filas.length}>{plural(filas.length, "mueble", "muebles")}</span> en {plural(grupos.length, "contrato", "contratos")}. {plural(v30, "mueble vence", "muebles vencen")} en los próximos 30 días.
              </span>
              {vista === "pct" && <span className="pv-chico pv-c2">Cada una abre su ficha. <Def titulo="Por % de la cara">Los contratos que se vendieron como un porcentaje de una cara, de todos los proveedores de la sede.</Def></span>}
              {["v7", "v30", "v90"].includes(vista) && <span className="pv-empuja"><button type="button" className="pv-enlace" onClick={acciones.verVencenEnElPlano}><MapPin {...IC} /> Ver en el plano</button></span>}
              {grupo && <span className="pv-empuja"><button type="button" className="pv-enlace" onClick={() => { setGrupo(""); setPag(1); }}>Quitar el filtro</button></span>}
            </div>
            <div className="pv-tabla-herr">
              <label className="pv-buscar">
                <Search {...IC} />
                <span className="sr-only">Buscar espacio, proveedor o código</span>
                <input type="search" placeholder="Buscar espacio, proveedor o código…" value={busca} autoComplete="off"
                  onChange={(e) => { setBusca(e.target.value); setPag(1); }} data-buscar-contratos />
              </label>
              <div className="pv-chips" role="group" aria-label="Vistas guardadas">
                {VISTAS.map((v) => (
                  <button key={v.id || "todos"} type="button" className="pv-chip" aria-pressed={vista === v.id && !grupo}
                    data-chip={v.id || "todos"} onClick={() => { setVista(v.id); setGrupo(""); setPag(1); }}>
                    {v.texto} <span className="n">{cuantosEn(v.id)}</span>
                  </button>
                ))}
              </div>
              <span className="pv-empuja"><button type="button" className="pv-enlace" onClick={acciones.verTerminados}><History {...IC} /> Terminados y cancelados</button></span>
            </div>
            {datos.cargando ? (
              <div className="pv-vacio" role="status">Cargando contratos…</div>
            ) : !filas.length ? (
              <div className="pv-vacio">
                <b>Ningún contrato coincide</b>
                <span>{busca.trim() ? `No hay contratos con «${busca.trim()}» en esta vista.` : "No hay contratos en esta vista."}</span>
                <button type="button" className="pv-btn pv-btn-chico" onClick={() => { setVista(""); setBusca(""); setGrupo(""); setPag(1); }}>Quitar los filtros</button>
              </div>
            ) : (
              <>
                <div className="pv-tabla-env">
                  <table className="pv-tabla">
                    <caption className="sr-only">Contratos de {sede}</caption>
                    <thead>
                      <tr>
                        {th("espacio", "Espacio")}
                        {th("proveedor", "Proveedor")}
                        <th scope="col" style={{ width: "26%" }}>
                          <span className="sr-only">Fechas</span>
                          <div className="pv-eje" aria-hidden="true">{marcas.map((m) => <span key={m.iso} style={{ left: `${eje.x(m.iso)}%` }}>{m.t}</span>)}</div>
                        </th>
                        {th("vence", "Vence")}
                        {th("mes", "Al mes", true)}
                        {th("etapa", "Qué pasa")}
                      </tr>
                    </thead>
                    <tbody>
                      {deLaPagina.map((xs) => {
                        const c = xs[0].linea;
                        const provs = [...new Set(xs.map((x) => x.linea.proveedor))];
                        const suma = xs.reduce((a, x) => a + x.linea.alMes, 0);
                        const delContrato = todasT.filter((y) => y.linea !== c && agrupar([y.linea, c]).length === 1).length + 1;
                        const frases = new Set(xs.map((x) => x.grupo + x.frase));
                        return (
                          <tr key={c.clave} data-fila-contrato={c.clave}>
                            <td>
                              <button type="button" className="pv-nombre pv-semi" onClick={() => acciones.abrirFicha(c)}>
                                {xs.length > 1 ? plural(xs.length, "mueble", "muebles") : `${c.nombre}${vista === "pct" && c.pct !== null ? `, el ${c.pct} %` : ""}`}
                              </button>
                              <div className="pv-cod">{xs.length > 1 ? xs.map((x) => x.linea.nombre).join(", ") : c.tipo}</div>
                              {delContrato > xs.length && <div className="pv-rotulo pv-c2">{xs.length} de los {delContrato} muebles de su contrato</div>}
                            </td>
                            <td>{provs.length > 1 ? <><span className="pv-medio">{provs.length} proveedores</span><div className="pv-rotulo pv-c2">{provs.join(", ")}</div></> : c.proveedor}</td>
                            <td>
                              {xs.map((x) => (
                                <div key={x.linea.clave} className="pv-linea" role="img"
                                  aria-label={`${xs.length > 1 ? `${x.linea.nombre}: ` : ""}del ${fecha(x.linea.desde)} al ${fecha(x.linea.hasta)}`}
                                  title={`${xs.length > 1 ? `${x.linea.nombre}: ` : ""}del ${fecha(x.linea.desde)} al ${fecha(x.linea.hasta)}`}>
                                  <i className={x.linea.apartado ? "ap" : x.linea.desde > hoy ? "fut" : undefined}
                                    style={{ left: `${eje.x(x.linea.desde)}%`, width: `${Math.max(1, eje.x(x.linea.hasta) - eje.x(x.linea.desde))}%` }} />
                                  <b style={{ left: `${eje.x(hoy)}%` }} />
                                </div>
                              ))}
                              {new Set(xs.map((x) => x.linea.desde + x.linea.hasta)).size > 1 && <div className="pv-rotulo pv-c2" style={{ marginTop: 4 }}>Fechas distintas por mueble</div>}
                            </td>
                            <td className="pv-chico">
                              {(() => {
                                const v = venceTexto(c, hoy);
                                return <><span className={v.urgente ? "pv-urgente" : undefined}>{v.principal}</span><div className="pv-rotulo pv-c2">{v.fecha}</div></>;
                              })()}
                            </td>
                            <td className="num"><b className="pv-medio pv-num">{pesos(suma)}</b>{xs.some((x) => x.linea.bajoTarifa) && <div className="pv-rotulo pv-c2">bajo la tarifa</div>}{c.porVentas && <div className="pv-rotulo pv-c2">del último corte</div>}</td>
                            <td>
                              {frases.size === 1 ? <InsG g={xs[0].grupo}>{xs[0].frase}</InsG> : (
                                <ul className="pv-pila-2">{xs.map((x) => <li key={x.linea.clave}><InsG g={x.grupo}>{`${x.frase}, ${x.linea.nombre}`}</InsG></li>)}</ul>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {(total.vigentes.length > 0 || total.aparte.length > 0) && (
                      <tfoot>
                        <tr>
                          <td colSpan={4} data-vigentes-hoy>
                            Vigentes hoy: <span data-vigentes={total.vigentes.length}>{plural(total.vigentes.length, "mueble", "muebles")}</span>, en {plural(total.contratos, "contrato", "contratos")}{pags > 1 ? ", todas las páginas" : ""}
                            {total.aparte.length > 0 && (
                              <span className="pv-c2" style={{ fontWeight: 400 }}> · <span data-aparte={total.aparte.length}>{total.aparte.length} no {total.aparte.length === 1 ? "se suma" : "se suman"}</span> <Def titulo="No se suman">{textoDeLoQueNoSeSuma(total.aparte, hoy)}</Def></span>
                            )}
                          </td>
                          <td className="num pv-num" data-suma-vigentes>{pesos(total.suma)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <div className="pv-paginas">
                  <span className="pv-chico pv-c2">Contratos {(pagina - 1) * POR_PAGINA + 1} a {Math.min(pagina * POR_PAGINA, grupos.length)} de {grupos.length}.</span>
                  <Def titulo="La raya negra">En la columna de fechas, la raya negra de cada fila es hoy.</Def>
                  {pags > 1 && (
                    <nav className="pv-fila pv-empuja" aria-label="Páginas">
                      <button type="button" className="pv-btn pv-btn-chico" disabled={pagina <= 1} onClick={() => setPag(pagina - 1)}>Anterior</button>
                      <button type="button" className="pv-btn pv-btn-chico" disabled={pagina >= pags} onClick={() => setPag(pagina + 1)}>Siguiente</button>
                    </nav>
                  )}
                </div>
              </>
            )}
          </section>

          <section className="pv-tarjeta" aria-labelledby="pv-hecho-tit" data-hecho-hoy>
            <div className="pv-tarjeta-cab">
              <h2 id="pv-hecho-tit">Hecho hoy</h2>
              <Def titulo="Hecho hoy">Lo que hizo hoy la administración de {sede}, con quién lo hizo. Lo que no le avisa a nadie se deshace durante 10 minutos; lo que manda un correo o borra un archivo no se deshace.</Def>
            </div>
            <div className="pv-tarjeta-cuerpo">
              {hecho === null ? <p className="pv-chico pv-c2">Cargando…</p> : hecho.length === 0 ? (
                <p className="pv-chico pv-c2">Todavía nada. Lo que se resuelva hoy en {sede} queda aquí, con quién lo hizo.</p>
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
                <button type="button" className="pv-enlace" id="pv-hecho-mas" aria-expanded={hechoTodo} ref={hechoMasRef}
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
            x={datos.cargando ? null : armado}
            cargando={datos.cargando}
            otros={datos.cargando ? [] : porRevisar.filter((y) => y !== armado)}
            sede={sede}
            hoy={hoy}
            quienMonta={quienMonta}
            sinAQuien={sinAQuien}
            motivoSinAQuien={motivoSinAQuien}
            recordando={recordando}
            onElegir={(l) => setElegido(l.clave)}
            onRecordar={(l) => void recordar(l)}
            onSubirDibujo={acciones.subirDibujo}
            onTerminar={(l) => opcion("terminar", l)}
            onElegirQuienRecibe={acciones.elegirQuienRecibe}
            onHecho={(texto, deshacer) => { acciones.recargarMontaje(); releer(); avisar(texto, deshacer ? async () => { await deshacer(); acciones.recargarMontaje(); releer(); } : undefined); }}
            onError={(texto) => avisar(texto)}
          />

          <section className="pv-tarjeta" aria-labelledby="pv-valor-tit" data-valor-contratado>
            <div className="pv-tarjeta-cab">
              <h2 id="pv-valor-tit">Valor contratado</h2>
              <Def titulo="Valor contratado">Lo que suman al mes los contratos vigentes hoy. Un contrato por % de las ventas suma lo de su último corte anotado; si todavía no tiene corte, suma $ 0.</Def>
            </div>
            <div className="pv-tarjeta-cuerpo pv-pila">
              <div>
                <span className="pv-prota pv-num" data-valor-al-mes>{pesos(datos.valor.contratado)}</span>
                <p className="pv-chico pv-c2">al mes, hoy</p>
              </div>
              {(() => {
                const { contratado, apartado, libre } = datos.valor;
                const tot = contratado + apartado + libre || 1;
                return (
                  <div className="pv-barra" role="img" aria-label={`Contratado ${pesos(contratado)}, apartado ${pesos(apartado)}, libre ${pesos(libre)}`}>
                    <i className="pv-ba-tinta" style={{ width: `${(contratado / tot) * 100}%` }} />
                    <i className="pv-ba-apartado" style={{ width: `${(apartado / tot) * 100}%` }} />
                    <i className="pv-ba-gris" style={{ width: `${(libre / tot) * 100}%` }} />
                  </div>
                );
              })()}
              <table className="pv-tabla pv-tabla-lectura">
                <tbody>
                  <tr><td><span className="pv-fila" style={{ gap: 8 }}><span className="pv-muestra pv-ba-tinta" aria-hidden="true" />Contratado</span></td><td className="num pv-num">{pesos(datos.valor.contratado)}</td></tr>
                  <tr><td><span className="pv-fila" style={{ gap: 8 }}><span className="pv-muestra pv-ba-apartado" aria-hidden="true" />Apartado sin firmar</span></td><td className="num pv-num">{pesos(datos.valor.apartado)}</td></tr>
                  <tr><td><span className="pv-fila" style={{ gap: 8 }}><span className="pv-muestra pv-ba-gris" aria-hidden="true" />Libre, sin vender</span></td><td className="num pv-num">{pesos(datos.valor.libre)}</td></tr>
                </tbody>
                <tfoot><tr><td>Si todo estuviera vendido</td><td className="num pv-num">{pesos(datos.valor.contratado + datos.valor.apartado + datos.valor.libre)}</td></tr></tfoot>
              </table>
              {datos.valor.porVentas.length > 0 && (
                <div className="pv-pila-2" data-por-ventas>
                  <p className="pv-chico pv-semi">Por % de las ventas</p>
                  <ul className="pv-lineas">
                    {datos.valor.porVentas.map((p, i) => (
                      <li key={i}>
                        <div className="crece">
                          <span className="pv-chico">{p.proveedor}, {p.nombre}</span>
                          <div className="pv-rotulo pv-c2">{p.corte ? `Lo del último corte, ${p.corte.mes}` : "Se anota cuando cierre el primer mes"}</div>
                        </div>
                        <span className="pv-num pv-chico">{p.corte ? pesos(p.corte.monto) : "$ 0 · todavía sin corte"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {datos.valor.bajo.length > 0 && (
                <p className="pv-chico pv-c2" data-bajo-la-tarifa>
                  Vendido por debajo de la tarifa: {datos.valor.bajo.map((b) => `${b.nombre}, ${pesos(b.alMes)} (tarifa ${pesos(b.tarifa)})`).join("; ")}.
                </p>
              )}
            </div>
          </section>

          {datos.ofrecer && !datos.cargando && (
            <TarjetaAQuienOfrecer filas={datos.ofrecer.filas} erp={datos.ofrecer.erp} libres={libresN} libreAlMes={datos.valor.libre}
              onPreparar={(f, b) => { deLaPropuesta.current = b; setPropuesta(f); aLaVista(document.querySelector("[data-panel-de-ventas]")); }}
              onVerEnVender={acciones.verLibres} onConectarElErp={() => acciones.conectarElErp?.()} />
          )}
        </div>
      </div>

      {verAvisos && datos.avisosDeQuienMonta && datos.espacioDelAviso && (
        <AvisosDeQuienMontaDialogo sede={sede} avisos={datos.avisosDeQuienMonta} comoEsta={datos.espacioDelAviso}
          onCerrar={() => { setVerAvisos(false); window.setTimeout(() => pastillaAvisos.current?.focus(), 0); }}
          onVender={(e, p) => { setVerAvisos(false); acciones.venderElEspacio?.(e, p); }}
          onVerEnElPlano={(e) => { setVerAvisos(false); acciones.verElEspacio?.(e); }}
          onHecho={(texto, deshacer) => {
            setVerAvisos(false);
            acciones.recargarAvisos?.(); releer();
            avisar(texto, async () => { await deshacer(); acciones.recargarAvisos?.(); releer(); });
            window.setTimeout(() => pastillaAvisos.current?.focus(), 0);
          }}
          onError={(t) => avisar(t)} />
      )}

      {dlg?.tipo === "soltar" && <SoltarDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, d) => { setDlg(null); listo(t, d); }} />}
      {dlg?.tipo === "cancelar" && <CancelarApartadoDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, d) => { setDlg(null); listo(t, d); }} />}
      {dlg?.tipo === "anotar" && (
        <AnotarLasVentasDialogo l={dlg.l} onCerrar={() => setDlg(null)} onListo={(t, monto, d) => {
          const l = dlg.l;
          setDlg(null); acciones.recargarCortes(l, monto); releer();
          avisar(t, async () => { await d(); acciones.recargarCortes(l, null); releer(); });
        }} />
      )}
      {dlg?.tipo === "terminar" && (
        <TerminarDialogo clave={dlg.clave} contratos={dlg.contratos} desde={dlg.desde} alcanceInicial={dlg.alcance} quienMonta={quienMonta}
          onCerrar={() => setDlg(null)} onTerminado={(texto) => { setDlg(null); acciones.recargar(); acciones.recargarMontaje(); releer(); avisar(texto); }} />
      )}
      {dlg?.tipo === "reenviar" && (
        <ReenviarDialogo clave={dlg.clave} c={dlg.c} sede={sede} ejemplo={dlg.ejemplo} quienMonta={quienMonta}
          onCerrar={() => setDlg(null)} onListo={(texto) => { setDlg(null); releer(); avisar(texto); }} />
      )}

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

  /** «Deshacer» desde «Hecho hoy»: la aprobación o la foto subida de ese espacio. */
  async function deshacerDeLaBitacora(l: LineaDeHechoHoy) {
    // Ronda 17: «Descartar» y «Sacarla de venta» de un aviso de quien monta.
    if (l.accion === "aviso_de_quien_monta.descartado" || l.accion === "aviso_de_quien_monta.sacado_de_venta") {
      try {
        const id = avisoDe(l);
        if (id === null) throw new Error("Ese aviso ya no está.");
        await deshacerElAviso(id);
        acciones.recargarAvisos?.();
        releer();
        avisar("Listo: se deshizo.");
      } catch (e) {
        avisar(describeError(e, "No se pudo deshacer."));
        releer();
      }
      return;
    }
    // Etapa 5 D: lo de «Datos por corregir».
    if (["contrato.importado", "espacio.estado", "participacion.termino_puesto", "contrato.precio_corregido"].includes(l.accion)) {
      try {
        const id = l.entidad_id ?? "";
        if (l.accion === "contrato.importado") await deshacerPasarALaBase(id);
        else if (l.accion === "participacion.termino_puesto") await deshacerSuPct(Number(id));
        else if (l.accion === "contrato.precio_corregido") await deshacerPrecio([Number(id)]);
        else {
          const s = await getSpaceByCode(id);
          if (!s) throw new Error("Ese espacio ya no está.");
          await deshacerElEstado(s.id);
        }
        acciones.recargar();
        releer();
        avisar("Listo: se deshizo.");
      } catch (e) {
        avisar(describeError(e, "No se pudo deshacer."));
        releer();
      }
      return;
    }
    // Etapa 5 C: los apartados y «Anotar las ventas».
    if (l.accion.startsWith("reserva_espacio.") || l.accion === "cobro.corte") {
      try {
        if (l.accion === "cobro.corte") {
          const desde = /(\d{4}-\d{2}-\d{2})→/.exec(l.detalle ?? "")?.[1];
          const lease = Number(l.entidad_id);
          if (!desde || !Number.isFinite(lease)) throw new Error("sin periodo");
          await deshacerElCorte(lease, desde);
          const linea = lineas.find((x) => x.leaseId === lease);
          if (linea) acciones.recargarCortes(linea, null);
        } else {
          await deshacerElApartado(Number(l.entidad_id));
          acciones.recargar();
        }
        releer();
        avisar("Listo: se deshizo.");
      } catch (e) {
        avisar(describeError(e, "No se pudo deshacer."));
        releer();
      }
      return;
    }
    const codigo = (l.entidad_id ?? "").toUpperCase();
    const linea = lineas.find((x) => x.codigoCompleto.toUpperCase() === codigo);
    const id = linea?.armado.montajeId ?? null;
    if (id === null) { avisar("No se encontró ese armado: ya cambió. Mira «Revisar el armado»."); return; }
    try {
      if (l.accion === "montaje.subido") await deshacerLaSubida(id);
      else await deshacerLaAprobacion(id);
      acciones.recargarMontaje();
      releer();
      avisar("Listo: se deshizo.");
    } catch (e) {
      avisar(describeError(e, "No se pudo deshacer."));
      releer();
    }
  }
}

// ─── «Revisar el armado» ──────────────────────────────────────────────────────

interface PropsDelArmado {
  x: Tarjeta | null;
  cargando?: boolean;
  otros: Tarjeta[];
  sede: string;
  hoy: string;
  quienMonta: string;
  sinAQuien: boolean;
  motivoSinAQuien: string;
  recordando: number | null;
  onElegir: (l: LineaDelPanel) => void;
  onRecordar: (l: LineaDelPanel) => void;
  onSubirDibujo: (l: LineaDelPanel) => void;
  /** «Terminar el contrato…» de lo que no se pudo armar (MAPA §3.3). */
  onTerminar: (l: LineaDelPanel) => void;
  onElegirQuienRecibe: () => void;
  onHecho: (texto: string, deshacer?: () => Promise<void>) => void;
  onError: (texto: string) => void;
}

const RevisarElArmado = forwardRef<HTMLElement, PropsDelArmado>(function RevisarElArmado(p, ref) {
  const { x } = p;
  const l = x?.linea ?? null;
  const [plano, setPlano] = useState<{ url: string; pdf: boolean } | null | undefined>(undefined);
  const [motivo, setMotivo] = useState(MOTIVOS_DE_OTRA_FOTO[0]);
  const [guardando, setGuardando] = useState(false);
  const [subir, setSubir] = useState(false);
  const codigo = l?.codigoCompleto ?? "";
  useEffect(() => {
    if (!codigo) return;
    let vivo = true;
    setPlano(undefined);
    planometriaDelEspacio(codigo).then((r) => {
      if (vivo) setPlano(r ? { url: planometriaUrl(r.id), pdf: (r.content_type ?? "").includes("pdf") } : null);
    }).catch(() => { if (vivo) setPlano(null); });
    return () => { vivo = false; };
  }, [codigo]);

  if (!x || !l) {
    return (
      <section className="pv-tarjeta" id="armado" ref={ref} tabIndex={-1} aria-labelledby="pv-armado-tit" data-revisar-el-armado>
        <div className="pv-tarjeta-cab"><h2 id="pv-armado-tit">Revisar el armado</h2></div>
        {p.cargando ? <div className="pv-vacio" role="status">Buscando lo que hay por revisar…</div>
          : <div className="pv-vacio"><CircleCheck {...IC} size={24} /><b>Nada por revisar</b><span>No hay fotos por revisar ni armados atrasados.</span></div>}
      </section>
    );
  }
  const e = l.armado.estado;
  const comoDebe = (
    <figure>
      {plano === undefined ? <div className="pv-sin-foto">Buscando el dibujo…</div>
        : plano === null ? <div className="pv-sin-foto">Sin dibujo todavía</div>
        : plano.pdf ? <div className="pv-sin-foto"><a className="pv-enlace" href={plano.url} target="_blank" rel="noreferrer">Abrir el dibujo (PDF)</a></div>
        : <a href={plano.url} target="_blank" rel="noreferrer"><img src={plano.url} alt={`Cómo debe quedar ${l.nombre}`} /></a>}
      <figcaption><b>Cómo debe quedar</b></figcaption>
    </figure>
  );
  const deQuien = `La foto de ${p.quienMonta}`;
  const aprobar = async () => {
    if (!l.armado.montajeId) return;
    setGuardando(true);
    try {
      await verificarMontaje(l.armado.montajeId, "coincide");
      const id = l.armado.montajeId;
      p.onHecho("Foto aprobada: el contrato pasa a Vigente.", () => deshacerLaAprobacion(id));
    } catch (err) { p.onError(describeError(err, "No se pudo aprobar. Prueba de nuevo.")); }
    finally { setGuardando(false); }
  };
  const pedirOtra = async () => {
    if (!l.armado.montajeId || p.sinAQuien) return;
    setGuardando(true);
    try {
      const m = await verificarMontaje(l.armado.montajeId, "no_coincide", motivo, true);
      const salio = m.verificacion?.aviso_reenviado;
      p.onHecho(salio === false
        ? `Pediste otra foto de ${l.nombre}. El correo no salió (no está configurado): avísale a ${p.quienMonta}.`
        : `Le pediste otra foto de ${l.nombre} a ${p.quienMonta}.`);
    } catch (err) { p.onError(describeError(err, "No se pudo pedir otra foto. Prueba de nuevo.")); }
    finally { setGuardando(false); }
  };
  const n = l.armado.desde ? Math.max(0, dias(l.armado.desde, p.hoy)) : 0;
  const tarde = n >= DIAS_DE_ATRASO;
  const sinAQuienLinea = p.sinAQuien && (
    <p className="pv-linea-estado"><Info {...IC} /><span className="crece">Nadie recibe los avisos de montaje de {p.sede}: «Recordarle» no le llegaría a nadie.</span>
      <button type="button" className="pv-enlace" onClick={p.onElegirQuienRecibe}>Elegir quién los recibe</button></p>
  );

  let detalle: ReactNode;
  if (e === "foto") {
    detalle = (
      <>
        <div className="pv-lado-a-lado">
          {comoDebe}
          <figure>
            {l.armado.fotoId ? <a href={fileUrl(l.armado.fotoId)} target="_blank" rel="noreferrer"><img src={fileUrl(l.armado.fotoId)} alt={`${deQuien}, ${l.nombre}`} /></a> : <div className="pv-sin-foto">Sin foto</div>}
            <figcaption><b>{l.armado.por ? `La foto de ${l.armado.por}` : deQuien}</b>{l.armado.en ? `, ${l.armado.en}` : ""}</figcaption>
          </figure>
        </div>
        <p className="pv-chico pv-c2">Compárala con cómo debe quedar antes de aprobar.</p>
        <label className="pv-campo">
          <span>Si pides otra foto, el motivo</span>
          <select value={motivo} onChange={(ev) => setMotivo(ev.target.value)}>{MOTIVOS_DE_OTRA_FOTO.map((m) => <option key={m}>{m}</option>)}</select>
        </label>
        <div className="pv-fila">
          <button type="button" className="pv-btn pv-btn-pri" disabled={guardando} onClick={() => void aprobar()} data-aprobar><Check {...IC} /> Aprobar</button>
          <button type="button" className="pv-btn" disabled={guardando} aria-disabled={p.sinAQuien || undefined} title={p.sinAQuien ? p.motivoSinAQuien : undefined}
            onClick={() => (p.sinAQuien ? p.onError(p.motivoSinAQuien) : void pedirOtra())} data-pedir-otra-foto><Camera {...IC} /> Pedir otra foto</button>
        </div>
        {sinAQuienLinea}
        <p className="pv-rotulo pv-c2">Aprobar se deshace durante 10 minutos. «Pedir otra foto» le escribe a {p.quienMonta}: no se deshace.</p>
      </>
    );
  } else if (e === "nosepudo") {
    // MAPA §3.3 (I-8): «Volver a mandarlo a armar» le escribe a quien monta (no
    // se deshace); «Terminar el contrato…» abre el diálogo de siempre.
    const rearmar = async () => {
      if (l.leaseId === null || p.sinAQuien) return;
      setGuardando(true);
      try {
        const r = await volverAMandarloAArmar(l.leaseId);
        const a = r.a.length === 1 ? r.a[0] : "quien monta";
        p.onHecho(`Le volviste a mandar a ${a} el armado de ${l.nombre}.${r.sede_de_ejemplo ? " En la sede de ejemplo no sale ningún correo." : !r.smtp_listo ? " El correo no está configurado: no salió." : ""}`);
      } catch (err) { p.onError(describeError(err, "No se pudo volver a mandar el armado. Prueba de nuevo.")); }
      finally { setGuardando(false); }
    };
    detalle = (
      <>
        <div className="pv-alerta pv-alerta-error"><AlertCircle {...IC} /><div className="crece"><b>No se pudo armar{l.armado.motivo ? `: ${l.armado.motivo.toLowerCase()}` : ""}</b>{`${l.armado.por ? `Lo avisó ${l.armado.por}` : `Lo avisó ${p.quienMonta}`}${l.armado.en ? `, ${l.armado.en}` : ""}`.replace(/\.?$/, ".")}</div></div>
        <div className="pv-fila">
          <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" disabled={guardando} aria-disabled={p.sinAQuien || undefined} title={p.sinAQuien ? p.motivoSinAQuien : undefined}
            onClick={() => (p.sinAQuien ? p.onError(p.motivoSinAQuien) : void rearmar())} data-volver-a-mandarlo>Volver a mandarlo a armar</button>
          <button type="button" className="pv-btn pv-btn-chico" aria-haspopup="dialog" onClick={() => p.onTerminar(l)} data-terminar-desde-el-armado>Terminar el contrato…</button>
        </div>
        {sinAQuienLinea}
      </>
    );
  } else if (e === "dibujo") {
    detalle = (
      <div className="pv-alerta"><Upload {...IC} /><div className="crece"><b>Falta la foto o el dibujo de cómo debe quedar armado</b>Súbelo y a {p.quienMonta} le llega la tarea.
        <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-pri pv-btn-chico" onClick={() => p.onSubirDibujo(l)} data-subir-dibujo><Upload {...IC} /> Subir la foto o el dibujo</button></div></div></div>
    );
  } else {
    const pedida = e === "otra";
    detalle = (
      <>
        <div className={`pv-alerta${tarde ? " pv-alerta-error" : ""}`} data-atraso={n}>
          <Clock {...IC} />
          <div className="crece">
            <b>{pedida ? `Pediste otra foto el ${fecha(l.armado.desde)}${tarde ? `: lleva ${n} días` : `, hace ${plural(n, "día", "días")}`}` : `Arrancó el ${fecha(l.armado.desde)} y no tiene foto${tarde ? `: lleva ${n} días` : n > 0 ? `, hace ${plural(n, "día", "días")}` : ""}`}</b>
            {tarde ? `Con ${DIAS_DE_ATRASO} días o más pasa a «Te toca a ti»: recuérdale a ${p.quienMonta} o sube tú la foto.` : `Le toca a ${p.quienMonta}.`}
          </div>
        </div>
        <div className="pv-lado-a-lado">{comoDebe}<figure><div className="pv-sin-foto">Todavía no hay foto</div><figcaption>{deQuien}</figcaption></figure></div>
        <div className="pv-fila">
          {l.recordadoHoy ? <span className="pv-chico pv-c2"><Check {...IC} /> Le recordaste hoy.</span> : (
            <button type="button" className="pv-btn pv-btn-chico" aria-disabled={p.sinAQuien || undefined} title={p.sinAQuien ? p.motivoSinAQuien : undefined}
              disabled={p.recordando === l.leaseId} onClick={() => p.onRecordar(l)} data-recordar>Recordarle a {p.quienMonta}</button>
          )}
          <button type="button" className="pv-btn pv-btn-chico" onClick={() => setSubir(true)} aria-haspopup="dialog" data-subir-la-foto-tu><Camera {...IC} /> Subir la foto tú</button>
        </div>
        {sinAQuienLinea}
        <p className="pv-rotulo pv-c2">
          {p.sinAQuien ? "" : `«Recordarle» le escribe a ${p.quienMonta}: no se deshace. `}
          <Def titulo="Subir la foto tú">Si tomaste tú la foto en la tienda, o te llegó por otro lado. A {p.quienMonta} se le quita la tarea, sin correo.</Def>
        </p>
      </>
    );
  }
  return (
    <section className="pv-tarjeta" id="armado" ref={ref} tabIndex={-1} aria-labelledby="pv-armado-tit" data-revisar-el-armado={l.clave}>
      <div className="pv-tarjeta-cab">
        <div className="crece">
          <h2 id="pv-armado-tit">Revisar el armado</h2>
          <div className="pv-chico pv-c2">{l.nombre}{l.tipo ? ` · ${l.tipo}` : ""}, {l.proveedor}</div>
        </div>
        <span className="pv-ins">{NOMBRE_DEL_ARMADO[e] ?? ""}</span>
      </div>
      <div className="pv-tarjeta-cuerpo pv-pila">
        {detalle}
        {p.otros.length > 0 && (
          <div className="pv-pila-2">
            <span className="pv-chico pv-c2">También por revisar:</span>
            <div className="pv-chips">
              {p.otros.map((o) => (
                <button key={o.linea.clave} type="button" className="pv-chip-armado" onClick={() => p.onElegir(o.linea)}>
                  {o.linea.nombre}<span className="n">{NOMBRE_DEL_ARMADO[o.linea.armado.estado]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {subir && <SubirLaFotoTu linea={l} sede={p.sede} quienMonta={p.quienMonta} onCerrar={() => setSubir(false)}
        onListo={(texto, deshacer) => { setSubir(false); p.onHecho(texto, deshacer); }} />}
    </section>
  );
});

function SubirLaFotoTu({ linea, sede, quienMonta, onCerrar, onListo }: {
  linea: LineaDelPanel; sede: string; quienMonta: string;
  onCerrar: () => void; onListo: (texto: string, deshacer: () => Promise<void>) => void;
}) {
  const [foto, setFoto] = useState<File | null>(null);
  const [aprobada, setAprobada] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const primero = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primero.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onCerrar(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);
  const subir = async () => {
    if (!foto) { setError("Elige la foto primero."); return; }
    setGuardando(true); setError(null);
    try {
      const m = await subirLaFotoTu(linea.codigoCompleto, sede, foto, aprobada);
      onListo(aprobada ? `Subiste la foto de ${linea.nombre}: el contrato pasa a Vigente.` : `Subiste la foto de ${linea.nombre}: queda «Foto por revisar».`,
        () => deshacerLaSubida(m.id));
    } catch (e) {
      setError(describeError(e, "No se pudo subir la foto. Prueba de nuevo."));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="pv-velo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="pv-dialogo" role="dialog" aria-modal="true" aria-labelledby="pv-subir-tit" data-dialogo-subir-la-foto>
        <div className="pv-dialogo-cab">
          <h2 id="pv-subir-tit" className="crece">Subir la foto del armado de {linea.nombre}</h2>
          <button type="button" className="pv-btn pv-btn-chico pv-btn-fantasma" aria-label="Cerrar" onClick={onCerrar}><X {...IC} /></button>
        </div>
        <div className="pv-dialogo-cuerpo">
          <p className="pv-chico pv-c2">Si tomaste tú la foto en la tienda, o te llegó por otro lado. A {quienMonta} se le quita la tarea de esta foto; no le llega ningún correo.</p>
          <div className="pv-soltar">
            <Camera {...IC} size={20} />
            <div className="crece">
              {foto ? <><b className="pv-medio">{foto.name}</b><div className="pv-chico pv-c2">Foto, {(foto.size / 1_048_576).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB</div></>
                : <span className="pv-c2">Todavía no elegiste la foto.</span>}
            </div>
            <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only"
              onChange={(e) => setFoto(e.target.files?.[0] ?? null)} data-foto-de-la-oficina />
            <button ref={primero} type="button" className="pv-btn pv-btn-chico" onClick={() => entrada.current?.click()}>{foto ? "Elegir otra" : "Elegir la foto"}</button>
          </div>
          <label className="pv-casilla">
            <input type="checkbox" checked={aprobada} onChange={(e) => setAprobada(e.target.checked)} data-ya-la-compare />
            <span>Ya la comparé con cómo debe quedar: está bien. <span className="pv-c2">Se aprueba y el contrato pasa a Vigente.</span></span>
          </label>
          {error && <p className="pv-error" role="alert">{error}</p>}
        </div>
        <div className="pv-dialogo-pie">
          <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="pv-btn pv-btn-pri" disabled={guardando} onClick={() => void subir()} data-subir-la-foto><Upload {...IC} /> Subir la foto</button>
        </div>
      </div>
    </div>
  );
}
