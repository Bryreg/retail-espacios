import { useEffect, useMemo, useRef, useState } from "react";
import { AvisoSinLeer } from "../components/AvisoSinLeer";
import { esFallaDeLectura } from "../utils/sinLeer";
import { Check, MapPin, TriangleAlert, X } from "lucide-react";
import { useDisenoNuevo } from "../store/disenoNuevo";
import AvisarALaAdministracion, { type EspacioParaAvisar } from "../components/Montaje/AvisarALaAdministracion";
import { useNavigate } from "react-router-dom";
import AppDeQuienMonta, { type TareaDeQuienMonta } from "../components/QuienMonta/AppDeQuienMonta";
import { RUTA_MONTA, type PaginaDeQuienMonta } from "../estructura";
import { codigoVisibleDe } from "../utils/partes";
import { useFixtureStore, selectFixtures } from "../store/fixtureStore";
import { confirmMount, fetchMounts, latestByCode, MOTIVO_LABEL, type MountConfirmation, type MountMotivo } from "../api/mounts";
import { montajesPendientes, type MontajePendiente } from "../api/montajesPendientes";
import { leerMontajesDePlanogramas, type CaraDelMontaje } from "../api/supervision";
import { useAuthStore, selectIsAdmin } from "../store/authStore";
import VerificarMontaje from "../components/Montaje/VerificarMontaje";
import RevisarMontaje from "../components/Supervision/RevisarMontaje";
import VerGuia from "../components/Guia/VerGuia";
import {
  FILTROS_DE_MONTAJES, TEXTO_DEL_ESTADO, cuentaDeLasFilas, estadoDelContrato, estadoDelPlanograma, filtroDe, filtroDeLaFila, diaDeHoy, montajeAResolver, tomadoPorReserva,
  type EstadoDeMontaje, type FiltroDeMontajes,
} from "../utils/montajes";
import type { EstadoPorEspacio } from "../utils/estadoComercial";
import "./montajes.css";
import { reportesPorCodigo, reporteDelContrato } from "../utils/montajeDelContrato";
import { contractPhase, fullSpaceCode, isRentable, isDoubleGondola } from "../types/fixtures";
import { planometriaDelEspacio, planometriaUrl } from "../api/planograms";
import FormularioMontaje, {
  type EspacioAMontar, type PlanoDelEspacio,
} from "../components/Montaje/FormularioMontaje";
import type { UnifiedFixture } from "../types/fixtures";
import { codigoParaLeer } from "../utils/codigoParaLeer";
import {
  CAMBIARON_LOS_BORRADORES, borrarBorrador, claveDeBorrador, clavesDeBorradores, esErrorDeRed, guardarBorrador, leerBorrador,
} from "../utils/borradorDeMontaje";
import { MAX_SUBIDA, prepararFoto } from "../utils/foto";
// El tipo de cada espacio, como le dicen acá («tope de góndola»): la lista y el
// formulario del montaje.
import { conNombrePropio } from "../catalogo/nombresPropios";
import type { DesdeMontaje } from "../store/armazonStore";
import {
  cantidadDe, codigoDeParte, esParticipacion, esPieza, indiceDePartes, partirCodigo, piezasDeLaFamilia, sufijoDeParte,
  textoDeParticipacionParaMontar, textoParaMontar, type ParteRef,
} from "../utils/partes";

/** Una cara de un mueble que hay que montar, con lo que ordena la lista. */
export interface Pendiente extends EspacioAMontar {
  /** El contrato ya arrancó hace poco: montarlo tarde es plata que el proveedor
   *  reclama. */
  urgente: boolean;
  /** Arrancó hace más de un mes y nunca se reportó. La exhibición está armada
   *  hace rato — lo que falta es el papel. Se deja en la lista para poder
   *  reportarlo, pero al final: si va arriba, entierra el trabajo de hoy. */
  viejo: boolean;
}

/** Días hacia atrás en que todavía tiene sentido tratar un montaje como
 *  pendiente de verdad. Espeja la ventana del tablero. */
const VENTANA_DIAS = 30;

/** Lo que dice la fila de una parte vendida: cuál es y contada desde dónde
 *  («Puerta 2 de 3, contando de izquierda a derecha…»). Una participación de
 *  la cara (`…-PC3`) es un contrato a montar como cualquier otro, con su
 *  rótulo «Participación 3 · cara A» (D13): sin el %, que el tablero no carga,
 *  ni zonas ni plata (§4.8, §4.9). */
function parteParaMontar(parte: ParteRef, cara: "A" | "B", f: UnifiedFixture): string {
  return esParticipacion(parte)
    ? textoDeParticipacionParaMontar(parte, cara)
    : textoParaMontar(parte, cantidadDe(f, parte.clase));
}

function diasDesde(iso: string): number {
  if (!iso) return 0;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  const inicio = Date.UTC(y, m - 1, d);
  const hoy = new Date();
  const cero = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((cero - inicio) / 86_400_000);
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function fecha(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `${d} ${MESES[m - 1]}` : iso;
}

/** Una fila de la lista: un contrato o un planograma. */
interface Fila {
  clave: string;
  clase: "contrato" | "planograma";
  sede: string;
  /** Lo que se lee primero: `PUN-01-B`, «GON-12 · cara A». */
  codigo: string;
  parte?: string;
  /** Contrato: proveedor · marca; planograma: «Versión N». */
  quien: string;
  tipo: string;
  desde: string;
  estado: EstadoDeMontaje;
  /** El contrato, para registrarlo. */
  pendiente?: Pendiente;
  /** Su último reporte (contrato). */
  reporte?: MountConfirmation;
  /** La versión (planograma), para revisarla. */
  versionId?: number;
  /** Planograma: quien mira lo puede revisar (lo puede publicar). Si no —el
   *  trabajador, en un mueble interno que publica administración—, la fila
   *  sólo abre la guía. */
  puedeRevisar?: boolean;
  /** Planograma «no se pudo»: el motivo en palabras. */
  motivo?: string | null;
  /** La app de quien monta (etapa F9): el mueble en el plano, la nota de
   *  «Piden otra foto» / «Hay que corregir» y cuándo se mandó la foto. */
  fixtureCode?: string | null;
  nota?: string | null;
  enviadaEn?: string | null;
}

/**
 * Montajes (rediseño UX 2026-10, etapa 7): todos los montajes de la sede en
 * una sola lista —los de contratos y los de planogramas—, con su estado
 * preciso y lo que se hace con cada uno: registrar, verificar, resolver un «no
 * se pudo», adjuntar la planometría que falta o revisar el de un planograma.
 *
 * Quien trabaja en la tienda ve la misma lista, sin verificar y sin la lista
 * de avisos que esperan (es de administración); de los planogramas que no
 * publica, la guía. En ningún lado hay valores,
 * igual que en su correo. En el teléfono, cada fila es una tarjeta grande.
 */
export default function MountView({
  initialCode,
  onDone,
  onAbrirPendientes,
  resaltar,
  app = null,
}: {
  /** Con el diseño nuevo, quien monta trabaja en su app (etapa F9, MAPA §7):
   *  la misma lista de Montajes, dibujada como «Hoy · Enviadas · Avisar». */
  app?: { pagina: PaginaDeQuienMonta; id: string | null } | null;
  /** Código que venía en el enlace del correo, si vino por ahí. */
  initialCode?: string | null;
  /** «Resumen de montajes»: lleva a Indicadores. */
  onDone?: () => void;
  /** «Adjuntar planometría» / «Ubicar la zona»: hace eso (la ficha con la
   *  planometría de ese contrato, «Distribuir la cara»), con la vuelta a
   *  Montajes. */
  onAbrirPendientes?: (d: DesdeMontaje) => void;
  /** Se volvió de Pendientes: la fila de ese contrato (`SEDE-CODIGO`) a la vista. */
  resaltar?: string | null;
}) {
  const fixturesBySede = useFixtureStore((s) => s.fixturesBySede);
  const sedes = useFixtureStore((s) => s.sedes);
  const activeSede = useFixtureStore((s) => s.sede);
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const fixtures = useFixtureStore(selectFixtures);
  const isAdmin = useAuthStore(selectIsAdmin);
  /** Ronda 17: con el diseño nuevo, quien monta avisa desde acá («Avisar»). */
  const nuevo = useDisenoNuevo((s) => s.nuevo);
  const puedeAvisar = nuevo && !isAdmin;
  const [avisandoCon, setAvisandoCon] = useState<{ v: "elegir" | "mios"; n: number } | null>(null);
  const avisando = avisandoCon?.v ?? null;
  /** Cada toque en «Avisar» o «Tus avisos» empieza de nuevo (aunque ya estuviera abierto). */
  const setAvisando = (v: "elegir" | "mios" | null) => setAvisandoCon((x) => (v ? { v, n: (x?.n ?? 0) + 1 } : null));
  /** Lo que se puede elegir en «¿Qué espacio?»: cada cara de la sede, por su código. */
  const paraAvisar = useMemo<EspacioParaAvisar[]>(() => {
    if (!puedeAvisar) return [];
    const out: EspacioParaAvisar[] = [];
    for (const f of fixtures) {
      if (!f.code) continue;
      const doble = isDoubleGondola(f);
      for (const cara of (doble ? ["A", "B"] : ["A"]) as ("A" | "B")[]) {
        out.push({ codigo: fullSpaceCode(f.sede || activeSede, cara === "B" ? `${f.code}-B` : f.code), nombre: codigoVisibleDe(f.code, cara, doble, null), seVende: isRentable(f) });
      }
    }
    return out.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  }, [puedeAvisar, fixtures, activeSede]);
  /** Vender por partes: las puertas vendidas no están en el mueble fusionado,
   *  están en el mapa crudo de la base, por su código. */
  const estadoComercial = useFixtureStore((s) => s.estadoComercial);
  const indicePartes = useMemo(() => indiceDePartes(estadoComercial), [estadoComercial]);
  /** El primer pull del servidor ya terminó — antes de eso no hay espacios. */
  const layoutListo = useFixtureStore((s) => s.lastSyncedAt) !== null;
  /** La última sincronización falló: una lista vacía puede ser falta de señal
   *  y no falta de trabajo. */
  const sinConexion = useFixtureStore((s) => s.syncState) === "error";

  const [mounts, setMounts] = useState<MountConfirmation[]>([]);
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState<Pendiente | null>(null);
  /** «No pude» ya marcado al abrir el formulario (la app: «No se pudo»). */
  const [abiertoNoPude, setAbiertoNoPude] = useState(false);
  const [fotoEnviada, setFotoEnviada] = useState<{ titulo: string; texto: string } | null>(null);
  const navigate = useNavigate();
  /** Los filtros de estado y, aparte, «Reporte sin mandar» (lo guardado en
   *  este equipo, que no es un estado de la base). */
  const [filtro, setFiltro] = useState<FiltroDeMontajes | "sin_mandar">("todos");
  /** El mercaderista puede cubrir varias sedes: con esto las ve juntas. */
  const [todasLasSedes, setTodasLasSedes] = useState(false);
  const [mirando, setMirando] = useState<Fila | null>(null);
  const [revisandoVersion, setRevisandoVersion] = useState<number | null>(null);
  /** La guía de un planograma que quien mira no revisa: sólo para mirarla. */
  const [guiaDe, setGuiaDe] = useState<number | null>(null);
  /** Los avisos que esperan (sólo administración), por código de espacio. */
  const [avisos, setAvisos] = useState<Map<string, MontajePendiente> | null>(null);
  const [planogramas, setPlanogramas] = useState<(CaraDelMontaje & { sede: string })[]>([]);
  const [recargar, setRecargar] = useState(0);
  /** Lo que dijo la última revisión de un planograma, o el «Listo» del
   *  montaje que se acaba de registrar. */
  const [hecho, setHecho] = useState<string | null>(null);
  /** Los reportes guardados en este equipo que no llegaron (sin conexión, y
   *  se volvió a la lista o se cerró la página), por `claveDeBorrador`. Antes
   *  la fila no decía nada: el aviso salía sólo al abrir el formulario. Se
   *  vuelve a leer cada vez que se guarda, se manda o se descarta uno. */
  const [sinMandar, setSinMandar] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    let vivo = true;
    const leer = () => { void clavesDeBorradores().then((c) => { if (vivo) setSinMandar(c); }); };
    leer();
    window.addEventListener(CAMBIARON_LOS_BORRADORES, leer);
    return () => { vivo = false; window.removeEventListener(CAMBIARON_LOS_BORRADORES, leer); };
  }, []);

  /** La foto de un espacio vendido, de un toque (ronda 20, decisión 10 A):
   *  lo guardado en el teléfono sin señal se manda solo al volver la señal.
   *  Los pendientes se leen de un ref: el efecto se arma una vez. */
  const pendientesRef = useRef<Pendiente[]>([]);
  useEffect(() => {
    if (!app) return;
    let mandando = false;
    const mandarLoGuardado = async () => {
      if (mandando) return;
      mandando = true;
      try {
        const guardadas = await clavesDeBorradores();
        if (!guardadas.size || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
        for (const p of pendientesRef.current) {
          const clave = claveDeBorrador(p);
          if (!guardadas.has(clave)) continue;
          const b = await leerBorrador(clave);
          if (!b) continue;
          const foto = b.foto ? new File([b.foto], b.fotoNombre || "foto.jpg", { type: b.foto.type || "image/jpeg" }) : null;
          try {
            const m = await confirmMount({ spaceCode: p.code, sede: p.sede, estado: b.estado, motivo: b.motivo, nota: b.nota, reportadoPor: b.quien, foto });
            await borrarBorrador(clave);
            setMounts((prev) => [m, ...prev]);
          } catch { /* sigue guardado: se intenta otra vez con la próxima señal */ }
        }
      } finally { mandando = false; }
    };
    // Al volver la señal y, por si la app se abrió ya con señal, cada minuto.
    window.addEventListener("online", mandarLoGuardado);
    const cada = window.setInterval(() => { void mandarLoGuardado(); }, 60_000);
    const primera = window.setTimeout(() => { void mandarLoGuardado(); }, 5_000);
    return () => { window.removeEventListener("online", mandarLoGuardado); window.clearInterval(cada); window.clearTimeout(primera); };
  }, [app]);

  const sedesALaVista = useMemo(
    () => (todasLasSedes && sedes.length ? sedes : [activeSede]).filter(Boolean),
    [todasLasSedes, sedes, activeSede],
  );

  /** Qué lecturas fallaron (auditoría P2-15): sin los reportes, todo se ve
   *  «sin montar»; sin los planogramas, faltan filas. No es «no hay nada». */
  const [sinLeer, setSinLeer] = useState<{ reportes: boolean; avisos: boolean; planogramas: boolean }>(
    { reportes: false, avisos: false, planogramas: false });
  const [vueltaDeReportes, setVueltaDeReportes] = useState(0);
  useEffect(() => {
    let vivo = true;
    fetchMounts()
      .then((m) => { if (vivo) { setMounts(m); setSinLeer((x) => ({ ...x, reportes: false })); } })
      .catch((e) => { if (vivo) { setMounts([]); setSinLeer((x) => ({ ...x, reportes: esFallaDeLectura(e) })); } })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [vueltaDeReportes]);

  useEffect(() => {
    let vivo = true;
    /** Una sede que falla no tumba a las otras, pero se anota. */
    let fallo = { avisos: false, planogramas: false };
    if (isAdmin) {
      Promise.all(sedesALaVista.map((s) => montajesPendientes(s).catch((e) => {
        if (esFallaDeLectura(e)) fallo = { ...fallo, avisos: true };
        return [] as MontajePendiente[];
      })))
        .then((ls) => {
          if (!vivo) return;
          setAvisos(new Map(ls.flat().map((m) => [m.espacio.toUpperCase(), m])));
          setSinLeer((x) => ({ ...x, avisos: fallo.avisos }));
        });
    }
    Promise.all(sedesALaVista.map((s) => leerMontajesDePlanogramas(s).then((cs) => cs.map((c) => ({ ...c, sede: s }))).catch((e) => {
      if (esFallaDeLectura(e)) fallo = { ...fallo, planogramas: true };
      return [];
    })))
      .then((ls) => {
        if (!vivo) return;
        setPlanogramas(ls.flat());
        setSinLeer((x) => ({ ...x, planogramas: fallo.planogramas }));
      });
    return () => { vivo = false; };
  }, [isAdmin, sedesALaVista, recargar]);
  const queNoSeLeyo = [
    ...(sinLeer.reportes ? ["los reportes de montaje"] : []),
    ...(sinLeer.avisos ? ["los avisos que esperan"] : []),
    ...(sinLeer.planogramas ? ["los montajes de planogramas"] : []),
  ];
  const reintentar = () => {
    if (sinLeer.reportes) setVueltaDeReportes((n) => n + 1);
    if (sinLeer.avisos || sinLeer.planogramas) setRecargar((n) => n + 1);
  };

  const ultimo = useMemo(() => latestByCode(mounts), [mounts]);
  const porCodigo = useMemo(() => reportesPorCodigo(mounts), [mounts]);

  // Todos los espacios con contrato corriendo o por empezar, de todas las
  // sedes: el enlace del correo puede apuntar a cualquiera. La lista muestra
  // las de la sede (o todas, si se pide).
  const espacios = useMemo<{ p: Pendiente; reporte?: MountConfirmation }[]>(() => {
    const out: { p: Pendiente; reporte?: MountConfirmation }[] = [];
    const universo = sedes.length
      ? sedes.flatMap((s) => (fixturesBySede[s] ?? []).map((f) => [s, f] as const))
      : fixtures.map((f) => [activeSede, f] as const);

    for (const [sede, f] of universo) {
      // La caja y la columna no se montan enteras (no se venden), pero sus
      // piezas vendidas sí: la bahía de impulso, el forro.
      const soloPiezas = !isRentable(f);
      if (soloPiezas && piezasDeLaFamilia(f.type).length === 0) continue;
      // El código completo se arma con la sede del propio mueble cuando la
      // trae, igual que al guardar el contrato: un mueble puede haber quedado
      // con la sede escrita adentro y no coincidir con la clave del mapa.
      const base = fullSpaceCode((f.sede as string) || sede, f.code);
      const caras: { code: string; corto: string; data: Partial<UnifiedFixture>; parte?: string }[] = [
        { code: base, corto: f.code, data: f },
      ];
      const doble = !soloPiezas && isDoubleGondola(f);
      if (!soloPiezas && isDoubleGondola(f) && f.faceB) {
        caras.push({
          code: `${base}-B`,
          corto: `${f.code}-B`,
          data: f.faceB as Partial<UnifiedFixture>,
        });
      }
      // Vender por partes: cada puerta vendida se monta como un espacio más,
      // con su propio contrato y su propio reporte.
      for (const c of [...caras]) {
        for (const { partido, estado } of indicePartes.get(c.code) ?? []) {
          if (!partido.parte || (soloPiezas && !esPieza(partido.parte))) continue;
          caras.push({
            // El completo de la cara más el de la parte: `NAVE-NEV-03-PU2`.
            code: `${c.code}-${sufijoDeParte(partido.parte)}`,
            corto: codigoDeParte(f.code, partido.cara, partido.parte),
            data: { ...estado, status: estado.status as UnifiedFixture["status"] } as Partial<UnifiedFixture>,
            parte: parteParaMontar(partido.parte, partido.cara, f),
          });
        }
      }
      // De la caja, sólo sus piezas: la caja entera no tiene contrato.
      for (const { code, corto, data, parte } of soloPiezas ? caras.slice(1) : caras) {
        const cara = {
          status: (data.status ?? "free") as UnifiedFixture["status"],
          startDate: data.startDate ?? "",
          endDate: data.endDate ?? "",
        };
        const fase = contractPhase(cara);
        // Solo lo que tiene contrato por delante o corriendo. Lo vencido ya no
        // se monta, y lo libre no tiene qué montar.
        if (fase !== "vigente" && fase !== "pendiente") continue;
        // Una reserva viva sale tomada en el mapa, pero no es un contrato: no
        // se monta ni se avisa hasta confirmarla (`tomadoPorReserva`).
        if (tomadoPorReserva(estadoComercial, code)) continue;
        // El reporte de ESTE contrato: el «montado» del contrato anterior sobre
        // el mismo espacio no cuenta (2026-10-05, `utils/montajeDelContrato.ts`).
        const reporte = reporteDelContrato(porCodigo, code, cara.startDate);
        out.push({
          p: {
            code,
            corto,
            doble,
            fixtureCode: f.code,
            sede: (data.sede as string) || sede,
            label: conNombrePropio(f, nombresPropios, f.label || f.code),
            marca: (data.brandCategory as string) || "",
            proveedor: (data.supplierName as string) || "",
            desde: data.startDate ?? "",
            hasta: data.endDate ?? "",
            urgente: fase === "vigente" && diasDesde(data.startDate ?? "") <= VENTANA_DIAS,
            viejo: fase === "vigente" && diasDesde(data.startDate ?? "") > VENTANA_DIAS,
            ...(parte ? { parte } : {}),
          },
          ...(reporte ? { reporte } : {}),
        });
      }
    }
    return out;
  }, [fixturesBySede, sedes, fixtures, activeSede, porCodigo, nombresPropios, indicePartes, estadoComercial]);

  /** Lo que falta montar (sin reporte de «montado» de su contrato). Tres
   *  tramos: lo que arrancó y hay que montar ya, lo que viene, y al final lo
   *  viejo sin reportar. Ordenar solo por fecha ponía arriba contratos de
   *  enero y enterraba el trabajo de esta semana. */
  const pendientes = useMemo<Pendiente[]>(() => {
    const tramo = (p: Pendiente) => (p.urgente ? 0 : p.viejo ? 2 : 1);
    return espacios
      .filter((e) => e.reporte?.estado !== "montado")
      .map((e) => e.p)
      .sort((a, b) => tramo(a) - tramo(b) || a.desde.localeCompare(b.desde));
  }, [espacios]);
  pendientesRef.current = pendientes;

  const mismaSede = (s: string) => sedesALaVista.some((x) => x.trim().toUpperCase() === (s ?? "").trim().toUpperCase());

  /** La lista: contratos y planogramas de la sede, por fecha de inicio (lo que
   *  ya empezó y falta montar, arriba). */
  const filas = useMemo<Fila[]>(() => {
    const out: Fila[] = [];
    for (const { p, reporte } of espacios) {
      if (!mismaSede(p.sede)) continue;
      const aviso = isAdmin ? (avisos === null ? undefined : (avisos.get(p.code.toUpperCase()) ?? null)) : undefined;
      out.push({
        clave: `c-${p.sede}-${p.code}`, clase: "contrato", sede: p.sede, codigo: codigoParaLeer(p.corto, p.doble),
        ...(p.parte ? { parte: p.parte } : {}),
        quien: [p.proveedor || "Sin proveedor", p.marca].filter(Boolean).join(" · "),
        tipo: p.label, desde: p.desde, estado: estadoDelContrato(reporte, aviso), pendiente: p,
        ...(reporte ? { reporte } : {}),
        fixtureCode: p.fixtureCode, nota: reporte?.verificacion?.resultado === "no_coincide" ? (reporte.verificacion.nota ?? null) : null,
        enviadaEn: reporte?.confirmado_en ?? null,
      });
    }
    for (const c of planogramas) {
      out.push({
        clave: `p-${c.version_id}`, clase: "planograma", sede: c.sede, codigo: c.nombre,
        quien: `Planograma · versión ${c.numero}`, tipo: "Planograma", desde: c.rige_desde,
        estado: estadoDelPlanograma(c.estado), versionId: c.version_id, puedeRevisar: c.puede_revisar !== false,
        motivo: c.estado === "no_se_pudo" ? (c.aviso?.motivo_legible ?? null) : null,
        fixtureCode: (fixturesBySede[c.sede] ?? fixtures).find((f) => f.id === c.fixture_id)?.code ?? null,
        nota: c.estado === "no_coincide" ? (c.revision?.nota ?? null) : null,
        enviadaEn: c.aviso?.en ?? null,
      });
    }
    // Lo que hay que resolver arriba: sin montar, no se pudo, no coincide.
    const urgencia = (f: Fila) => (montajeAResolver(f.estado) ? 0 : 1);
    out.sort((a, b) => urgencia(a) - urgencia(b) || a.desde.localeCompare(b.desde) || a.codigo.localeCompare(b.codigo));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espacios, planogramas, avisos, isAdmin, sedesALaVista]);

  /** Las cuentas de los filtros, con LA regla de qué cuenta (`utils/montajes.ts`):
   *  lo sin montar que empieza en más de 7 días va a «Más adelante». La misma
   *  del Inicio, del mapa de Indicadores y del chip de Contratos. */
  const hoy = diaDeHoy();
  const cuenta = useMemo(() => cuentaDeLasFilas(filas, hoy), [filas, hoy]);
  const conSinMandar = (f: Fila) => !!f.pendiente && sinMandar.has(claveDeBorrador(f.pendiente));
  const cuantosSinMandar = filas.filter(conSinMandar).length;
  const visibles = filtro === "todos" ? filas
    : filtro === "sin_mandar" ? filas.filter(conSinMandar)
    : filas.filter((f) => filtroDeLaFila(f.estado, f.desde, hoy) === filtro);

  // Enlace del correo: abrir directamente ese espacio.
  const [yaConfirmado, setYaConfirmado] = useState<MountConfirmation | null>(null);

  /** El espacio ya reportado, reconstruido para poder volver a abrirlo.
   *
   *  No está en `pendientes` justamente porque ya se reportó, así que se arma
   *  de nuevo desde el layout. Sin esto no hay forma de corregir una foto
   *  movida: el espacio desaparece de la lista y el enlace del correo solo
   *  dice "ya se reportó". */
  const reportarDeNuevo = useMemo<Pendiente | null>(() => {
    if (!yaConfirmado) return null;
    return pendienteDelCodigo(yaConfirmado.space_code, fixturesBySede, nombresPropios, estadoComercial);
  }, [yaConfirmado, fixturesBySede, nombresPropios, estadoComercial]);
  const abiertoPorEnlace = useRef(false);
  useEffect(() => {
    // Esperar a que el layout haya llegado del servidor. Sin esta condición el
    // efecto corría apenas terminaban de cargar las confirmaciones, cuando la
    // lista de espacios todavía estaba vacía: no encontraba nada, se marcaba
    // como consumido y el enlace del correo no volvía a funcionar nunca.
    if (!initialCode || cargando || !layoutListo || abiertoPorEnlace.current) return;
    abiertoPorEnlace.current = true;
    const code = initialCode.toUpperCase();
    const found = pendientes.find((p) => p.code.toUpperCase() === code);
    if (found) {
      setAbierto(found);
      return;
    }
    // Tocar el enlace dos veces es lo más normal del mundo. Decir por qué no
    // hay nada que hacer es mejor que dejar la lista sin explicación. Si no
    // está entre los pendientes es porque su contrato ya se reportó —y ése es
    // su último reporte— o porque no tiene contrato por montar.
    const previo = ultimo[code];
    if (previo) setYaConfirmado(previo);
  }, [initialCode, cargando, layoutListo, pendientes, ultimo]);

  // Se volvió de Pendientes: esa fila, a la vista. Va ANTES del `return` del
  // formulario: un hook después de un `return` condicional rompe la pantalla
  // («Rendered fewer hooks than expected») al tocar «Registrar montaje».
  // Llegando de una fila de Pendientes («Ir a Montajes») la lista todavía se
  // está cargando: se vuelve a buscar la fila cuando termina.
  useEffect(() => {
    if (!resaltar || cargando || !layoutListo) return;
    const t = window.setTimeout(() => document.querySelector(".mj-fila[data-resaltada]")?.scrollIntoView({ block: "center" }), 200);
    return () => window.clearTimeout(t);
  }, [resaltar, cargando, layoutListo]);

  if (abierto) {
    return (
      <FormularioDelTablero
        item={abierto}
        vecinos={fixturesDeSede(fixturesBySede, abierto.sede)}
        modoInicial={abiertoNoPude ? "no_montado" : null}
        onCancel={() => { setAbierto(null); setAbiertoNoPude(false); if (app) navigate(RUTA_MONTA); }}
        onSaved={(m) => {
          setAbiertoNoPude(false);
          if (app) {
            setMounts((prev) => [m, ...prev]);
            setAbierto(null);
            setFotoEnviada(m.estado === "montado"
              ? { titulo: "Foto enviada", texto: "Quien administra la revisa y, si falta algo, te dice qué." }
              : { titulo: "Avisaste que no se pudo", texto: "Le llegó a quien administra, en su panel." });
            navigate(RUTA_MONTA);
            return;
          }
          setMounts((prev) => [m, ...prev]);
          // Sin esto se volvía a la lista sin ninguna señal de que el reporte
          // entró (por el enlace del correo sí dice «Listo, quedó reportado»):
          // quien monta lo buscaba en la lista o lo mandaba dos veces.
          const codigo = codigoParaLeer(abierto.corto, abierto.doble);
          setHecho(m.estado === "montado"
            ? `Listo: ${codigo} quedó reportado como montado.`
            : `Listo: ${codigo} quedó reportado como no montado, con el motivo.`);
          setAbierto(null);
        }}
      />
    );
  }

  // La app de quien monta (etapa F9): la misma lista, como «Hoy · Enviadas · Avisar».
  if (app) {
    const aTarea = (f: Fila): TareaDeQuienMonta => ({
      id: f.clase === "contrato" ? `c-${f.pendiente?.code ?? f.codigo}` : `p-${f.versionId}`,
      clase: f.clase, codigo: f.codigo, fixtureCode: f.fixtureCode ?? null,
      quien: f.clase === "contrato" ? (f.pendiente?.proveedor || "Sin proveedor") : f.quien.replace(/^Planograma · versión/, "Versión"),
      ...(f.parte ? { parte: f.parte } : {}),
      nota: f.estado === "no_coincide" ? `${f.clase === "contrato" ? "Piden otra foto" : "Hay que corregir"}${f.nota ? `: ${f.nota}` : ""}` : null,
      ...(f.versionId !== undefined ? { versionId: f.versionId } : {}),
      enviadaEn: f.enviadaEn ?? null,
      sinMandar: conSinMandar(f),
    });
    const deHoy = filas.filter((f) => {
      const x = filtroDeLaFila(f.estado, f.desde, hoy);
      return (x === "sin_montar" || x === "corregir") && !conSinMandar(f) && (f.clase === "planograma" ? f.versionId !== undefined : !!f.pendiente);
    }).map(aTarea);
    const lasEnviadas = filas.filter((f) => filtroDe(f.estado) === "sin_verificar" || conSinMandar(f)).map(aTarea);
    const vecinos = fixturesDeSede(fixturesBySede, activeSede);
    return (
      <AppDeQuienMonta pagina={app.pagina} id={app.id} sede={activeSede} hoy={hoy} tareas={deHoy} enviadas={lasEnviadas}
        fixtures={vecinos.length ? vecinos : fixtures} paraAvisar={paraAvisar} cargando={cargando || !layoutListo} sinConexion={sinConexion}
        fotoEnviada={fotoEnviada} onFotoVista={() => setFotoEnviada(null)}
        onMandarFotoDelEspacio={async (t, original) => {
          // «Mandar la foto» (ronda 20, decisión 10 A): queda como «Lo monté»,
          // con su foto — el mismo `POST /mounts/` del formulario—, y sin
          // señal se guarda en el teléfono, como el formulario.
          const p = filas.find((x) => aTarea(x).id === t.id)?.pendiente;
          if (!p) throw new Error("Esa tarea ya no está: la armó otra persona o la cambió quien administra.");
          const foto = await prepararFoto(original);
          if (foto.size > MAX_SUBIDA) throw new Error("No se pudo achicar esta foto y pesa más de lo que el servidor acepta. Tómala otra vez.");
          try {
            const m = await confirmMount({ spaceCode: p.code, sede: p.sede, estado: "montado", foto });
            void borrarBorrador(claveDeBorrador(p));
            setMounts((prev) => [m, ...prev]);
            return "enviada";
          } catch (e) {
            if (!esErrorDeRed(e)) throw e;
            const ok = await guardarBorrador(claveDeBorrador(p), { estado: "montado", foto, fotoNombre: foto.name, guardado: new Date().toISOString() });
            if (ok) return "guardada";
            throw new Error("Sin señal, y este teléfono no deja guardar la foto: no cierres esta página y vuelve a intentar.");
          }
        }}
        onNoSePudoDelEspacio={(t) => { const f = filas.find((x) => aTarea(x).id === t.id); if (f?.pendiente) { setAbiertoNoPude(true); setAbierto(f.pendiente); } }}
        onRecargar={() => setRecargar((n) => n + 1)} />
    );
  }

  /** Después de verificar uno: el siguiente sin verificar, en el orden de la
   *  lista, y cuántos quedan (sin contar el que se acaba de verificar). */
  const siguienteSinVerificar = (actual: string) => {
    const quedan = filas.filter((f) => f.estado === "sin_verificar" && f.clave !== actual);
    const f = quedan[0];
    if (!f) return null;
    return {
      codigo: f.codigo,
      detalle: `${f.quien} · ${f.tipo} · montado, sin verificar`,
      quedan: quedan.length,
      sede: f.sede,
      onAbrir: () => {
        if (f.clase === "planograma" && f.versionId !== undefined) { setMirando(null); setRevisandoVersion(f.versionId); }
        else setMirando(f);
      },
    };
  };

  /** Lo que se hace con la fila: un botón, con el verbo del estado. */
  const accion = (f: Fila): { texto: string; hacer: () => void } | null => {
    if (f.clase === "planograma") {
      if (f.versionId === undefined) return null;
      // La ficha de la revisión pide poder publicar esa cara: quien no puede
      // (el trabajador, casi siempre) mira la guía —lo que hay que montar—.
      if (!f.puedeRevisar) return { texto: "Ver la guía", hacer: () => setGuiaDe(f.versionId!) };
      return f.versionId !== undefined
        ? { texto: f.estado === "sin_verificar" ? "Verificar montaje" : f.estado === "no_realizado" ? "Resolver" : f.estado === "sin_montar" ? "Ver la guía y revisar" : "Ver revisión", hacer: () => setRevisandoVersion(f.versionId!) }
        : null;
    }
    // Con un reporte sin mandar en este equipo, la fila abre el formulario,
    // que lo ofrece arriba («Mandar ahora» / «Descartar»). Va primero: lo
    // guardado ya se hizo en la tienda, falte o no la planometría.
    if (f.pendiente && sinMandar.has(claveDeBorrador(f.pendiente))) return { texto: "Mandar el reporte", hacer: () => setAbierto(f.pendiente!) };
    if ((f.estado === "falta_planometria" || f.estado === "falta_zona") && onAbrirPendientes) {
      const estado = f.estado;
      return {
        texto: estado === "falta_planometria" ? "Adjuntar planometría" : "Ubicar la zona",
        hacer: () => onAbrirPendientes({
          codigo: f.pendiente?.code ?? f.codigo, corto: f.codigo, estado, quien: f.quien,
          leaseId: avisos?.get((f.pendiente?.code ?? "").toUpperCase())?.lease_id ?? null,
        }),
      };
    }
    if (filtroDe(f.estado) === "sin_montar" && f.pendiente) return { texto: "Registrar montaje", hacer: () => setAbierto(f.pendiente!) };
    if (f.estado === "sin_verificar") return { texto: isAdmin ? "Verificar montaje" : "Ver registro y foto", hacer: () => setMirando(f) };
    if (f.estado === "no_realizado") return { texto: isAdmin ? "Resolver" : "Ver registro", hacer: () => setMirando(f) };
    // Se montó y quien verificó dijo que no es lo pedido: qué corregir, con
    // «Registrar de nuevo» (antes, «Ver registro y foto», como uno que está bien).
    if (f.estado === "no_coincide") return { texto: "Ver qué corregir", hacer: () => setMirando(f) };
    return { texto: "Ver registro y foto", hacer: () => setMirando(f) };
  };

  return (
    <div className="montajes" data-montajes>
      <header className="mj-cab">
        <div>
          <h2>Montajes</h2>
          {/* Tres estados, no dos: mientras el layout todavía venía en camino
              —o si la sincronización falló por falta de señal— la pantalla
              decía "no hay espacios pendientes", y con eso el mercaderista
              guarda el celular y se va. */}
          <p className="mj-sub">
            {cargando || !layoutListo
              ? "Cargando espacios…"
              : queNoSeLeyo.length > 0
              ? `${cuenta.sin_montar} sin reporte a la vista`
              : cuenta.sin_montar === 0 && cuenta.corregir === 0
              ? "No hay espacios pendientes de montaje."
              : [cuenta.sin_montar > 0 ? `${cuenta.sin_montar} por montar` : "",
                 cuenta.corregir > 0 ? `${cuenta.corregir} para corregir` : ""].filter(Boolean).join(" · ")}
            {" · "}contratos y planogramas de {todasLasSedes ? "todas las sedes" : activeSede}, por fecha de inicio
          </p>
        </div>
        <span className="mj-der">
          {sedes.length > 1 && (
            <label className="mj-todas">
              <input type="checkbox" checked={todasLasSedes} onChange={(e) => setTodasLasSedes(e.target.checked)} /> Todas las sedes
            </label>
          )}
          {puedeAvisar && (
            <span className="mj-avisar">
              <button type="button" className="mj-btn" onClick={() => setAvisando("elegir")} aria-pressed={avisando === "elegir"} data-abrir-avisar>
                <TriangleAlert size={14} aria-hidden /> Avisar
              </button>
              <button type="button" className="mj-enlace" onClick={() => setAvisando("mios")} data-abrir-mis-avisos>Tus avisos</button>
            </span>
          )}
          {onDone && (
            <button type="button" className="mj-enlace" onClick={onDone} data-resumen-de-montajes>
              Resumen de montajes
            </button>
          )}
        </span>
      </header>
      {puedeAvisar && avisando ? (
        <AvisarALaAdministracion key={`${avisando}-${avisandoCon?.n}`} sede={activeSede} espacios={paraAvisar} inicial={avisando}
          onVolverAHoy={() => setAvisando(null)} />
      ) : (<>
      {!cargando && layoutListo && cuenta.sin_montar === 0 && sinConexion && (
        <p className="mj-aviso">
          La lista no se pudo actualizar. Busca señal y vuelve a entrar antes de dar por
          hecho que no hay nada.
        </p>
      )}

      {yaConfirmado && (
        <div className="mj-ya">
          <Check size={15} style={{ color: "var(--success)", flexShrink: 0, marginTop: 1 }} />
          <div>
            <b className="mono">{reportarDeNuevo ? codigoParaLeer(reportarDeNuevo.corto, reportarDeNuevo.doble) : yaConfirmado.space_code}</b> ya se
            reportó como {yaConfirmado.estado === "montado" ? "montado" : "no montado"}
            {yaConfirmado.reportado_por ? ` por ${yaConfirmado.reportado_por}` : ""}.
            {/* Una foto movida, con guantes y una mano, es lo más normal del
                mundo — y es la prueba que el proveedor va a discutir en tres
                meses. El histórico guarda todos los reportes y vale el último,
                así que corregir es volver a reportar. */}
            {reportarDeNuevo && (
              <>
                {" "}
                <button type="button" className="mj-enlace subrayado" onClick={() => { setAbierto(reportarDeNuevo); setYaConfirmado(null); }}>
                  Corregir el reporte
                </button>
              </>
            )}
          </div>
          <button type="button" onClick={() => setYaConfirmado(null)} aria-label="Cerrar aviso" className="mj-cerrar">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Arriba de la lista y no al final: con una lista larga, el «Listo» de
          un montaje recién registrado quedaba fuera de la vista. */}
      {hecho && (
        <p className="mj-hecho" role="status" data-montaje-hecho>
          {hecho}
          <button type="button" aria-label="Cerrar el aviso" className="mj-cerrar" onClick={() => setHecho(null)}><X size={14} /></button>
        </p>
      )}

      <div className="mj-filtros" role="group" aria-label="Filtrar montajes" data-filtros-montajes>
        {FILTROS_DE_MONTAJES.filter((x) => x.id !== "mas_adelante" || cuenta.mas_adelante > 0 || filtro === x.id).map((x) => (
          <button key={x.id} type="button" aria-pressed={filtro === x.id} onClick={() => setFiltro(x.id)} data-filtro={x.id}>
            {x.texto} <span className="mono">{cuenta[x.id]}</span>
          </button>
        ))}
        {/* Sólo cuando hay alguno (o está elegido): casi siempre es 0. */}
        {(cuantosSinMandar > 0 || filtro === "sin_mandar") && (
          <button type="button" aria-pressed={filtro === "sin_mandar"} onClick={() => setFiltro("sin_mandar")} data-filtro="sin_mandar">
            Reporte sin mandar <span className="mono">{cuantosSinMandar}</span>
          </button>
        )}
      </div>

      <AvisoSinLeer que={queNoSeLeyo} onReintentar={reintentar} />

      {visibles.length === 0 ? (
        <p className="mj-vacio">{filas.length === 0 ? "No hay montajes en esta sede." : "Ninguno en este filtro."}</p>
      ) : (
        <ul className="mj-lista" data-lista-montajes>
          <li className="mj-fila mj-titulos" aria-hidden>
            <span>Espacio</span><span>Clase</span><span>Proveedor o versión</span><span>Inicio</span><span>Estado</span><span />
          </li>
          {visibles.map((f) => {
            const a = accion(f);
            const guardado = conSinMandar(f);
            return (
              <li key={f.clave} className="mj-fila" data-montaje={f.clase} data-estado={f.estado} data-urgente={f.pendiente?.urgente && filtroDe(f.estado) === "sin_montar" || undefined}
                data-resaltada={(!!resaltar && (f.pendiente?.code ?? f.codigo) === resaltar) || undefined}
                data-sin-mandar={guardado || undefined}>
                <span className="mj-cod">
                  <b className="mono">{f.codigo}</b>
                  {f.parte && <small className="mj-parte">{f.parte}</small>}
                  {todasLasSedes && <small className="mj-sede"><MapPin size={11} /> {f.sede}</small>}
                </span>
                <span className="mj-clase">{f.clase === "contrato" ? "Contrato" : "Planograma"}</span>
                <span className="mj-quien">
                  {f.quien}
                  {f.clase === "contrato" && <small>{f.tipo}</small>}
                </span>
                <span className="mj-desde">{f.desde ? `desde el ${fecha(f.desde)}` : "—"}</span>
                <span className="mj-estado">
                  <i className={`mj-punto ${filtroDe(f.estado)}`} />
                  {TEXTO_DEL_ESTADO[f.estado]}
                  {f.reporte?.estado === "no_montado" && f.reporte.motivo && <small>{MOTIVO_LABEL[f.reporte.motivo as MountMotivo]}</small>}
                  {f.motivo && <small>{f.motivo}</small>}
                  {guardado && <small className="mj-sin-mandar" title="Guardado en este equipo: todavía no llegó al sistema">Reporte sin mandar en este equipo</small>}
                </span>
                <span className="mj-accion">
                  {a && <button type="button" className="mj-btn" onClick={a.hacer}>{a.texto}</button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      </>)}

      {mirando?.reporte && (
        <VerificarMontaje
          key={mirando.clave}
          reporte={mirando.reporte}
          titulo={mirando.codigo}
          puedeVerificar={isAdmin}
          onCerrar={() => setMirando(null)}
          onVerificado={(m) => setMounts((prev) => prev.map((x) => (x.id === m.id ? { ...x, verificacion: m.verificacion } : x)))}
          onRegistrarDeNuevo={mirando.pendiente ? () => { const p = mirando.pendiente!; setMirando(null); setAbierto(p); } : undefined}
          siguiente={isAdmin ? siguienteSinVerificar(mirando.clave) : undefined}
        />
      )}
      {revisandoVersion !== null && (
        <RevisarMontaje versionId={revisandoVersion} onCerrar={() => setRevisandoVersion(null)}
          onRevisada={(texto) => { setRevisandoVersion(null); setHecho(texto); setRecargar((n) => n + 1); }} />
      )}
      {guiaDe !== null && <VerGuia versionId={guiaDe} puedeCompartir={false} onCerrar={() => setGuiaDe(null)} />}
    </div>
  );
}

/** El espacio de un contrato por su código completo, armado desde el layout:
 *  para corregir un reporte y para abrir el montaje de ese espacio desde otra
 *  pantalla (`components/Montaje/MontajeEnElSitio.tsx`: Pendientes y el
 *  Inicio, 2026-11-24). */
export function pendienteDelCodigo(
  codigo: string,
  fixturesBySede: Record<string, UnifiedFixture[]>,
  nombresPropios: Record<string, string>,
  estadoComercial: EstadoPorEspacio,
): Pendiente | null {
  const code = codigo.toUpperCase();
  // `NAVE-NEV-03-B-PU2` → el mueble `NAVE-NEV-03`, la cara B y la puerta 2.
  const partido = partirCodigo(code);
  const base = partido.base;
  for (const [sede, lista] of Object.entries(fixturesBySede)) {
    for (const f of lista) {
      const completo = fullSpaceCode((f.sede as string) || sede, f.code);
      if (completo !== base) continue;
      const caraB = partido.cara === "B";
      const data = (partido.parte
        ? { ...(estadoComercial[code] ?? {}) }
        : (caraB ? f.faceB : f)) as Partial<UnifiedFixture>;
      return {
        code,
        corto: codigoDeParte(f.code, partido.cara, partido.parte),
        doble: isRentable(f) && isDoubleGondola(f),
        ...(partido.parte ? { parte: parteParaMontar(partido.parte, partido.cara, f) } : {}),
        fixtureCode: f.code,
        sede: (data?.sede as string) || (f.sede as string) || sede,
        label: conNombrePropio(f, nombresPropios, f.label || f.code),
        marca: (data?.brandCategory as string) || "",
        proveedor: (data?.supplierName as string) || "",
        desde: data?.startDate ?? "",
        hasta: data?.endDate ?? "",
        urgente: false,
        viejo: false,
      };
    }
  }
  return null;
}

// ─── El formulario, tal como lo abre el tablero ──────────────────────────────

/** Los muebles de una sede, tolerando que la clave del mapa y la sede escrita
 *  dentro del mueble difieran en mayúsculas o espacios. */
export function fixturesDeSede(
  porSede: Record<string, UnifiedFixture[]>,
  sede: string,
): UnifiedFixture[] {
  const directo = porSede[sede];
  if (directo) return directo;
  const buscada = (sede ?? "").trim().toUpperCase();
  const clave = Object.keys(porSede).find((k) => k.trim().toUpperCase() === buscada);
  return clave ? porSede[clave] : [];
}

/**
 * El mismo formulario que abre el enlace del correo, conectado a la sesión.
 *
 * Lo único que cambia entre las dos puertas: acá el reporte viaja con el token
 * de la sesión y la planometría se busca por contrato; por el enlace firmado
 * las dos cosas salen del propio token.
 */
export function FormularioDelTablero({
  item, vecinos, onCancel, onSaved, modoInicial = null,
}: {
  /** «No pude» ya marcado (desde «No coincide con la tienda» de la ficha). */
  modoInicial?: "montado" | "no_montado" | null;
  item: Pendiente;
  vecinos: UnifiedFixture[];
  onCancel: () => void;
  onSaved: (m: MountConfirmation) => void;
}) {
  /** Cómo debe quedar armada la exhibición, según lo que el proveedor mandó.
   *
   *  Se busca por el CÓDIGO del espacio y no por el id del contrato: quien
   *  monta no tiene por qué saber que existen contratos. Que no haya es normal
   *  —no todas lo traen—, así que la ausencia no se anuncia como un error. */
  const [plano, setPlano] = useState<PlanoDelEspacio | null>(null);
  // Con cuenta propia el servidor guarda quién reportó: no se pregunta.
  const nombre = useAuthStore((s) => s.nombre);
  const email = useAuthStore((s) => s.email);
  const quienReporta = email ? nombre?.trim() || email : null;
  useEffect(() => {
    let vivo = true;
    planometriaDelEspacio(item.code).then((p) => {
      if (vivo && p) setPlano({ url: planometriaUrl(p.id), tipo: p.content_type });
    });
    return () => { vivo = false; };
  }, [item.code]);

  return (
    <FormularioMontaje
      item={item}
      vecinos={vecinos}
      plano={plano}
      quienReporta={quienReporta}
      modoInicial={modoInicial}
      onEnviar={(datos) => confirmMount({ ...datos, spaceCode: item.code, sede: item.sede })}
      onCancel={onCancel}
      onSaved={onSaved}
    />
  );
}
