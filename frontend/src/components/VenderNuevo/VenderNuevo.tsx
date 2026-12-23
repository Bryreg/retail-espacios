/**
 * VENDER, el diseño nuevo (etapa 3 del rediseño; el dibujo aprobado es la
 * ronda 14 de `features/usabilidad/prototipo`, §2.2–2.5 y §15–16 de MAPA.md).
 * Sólo con «Probar el diseño nuevo»: apagado, Contratos es el de siempre.
 *
 * Cuatro pasos: qué y cuándo (las fechas, el plano y «Tu venta»), para quién y
 * a qué precio, mostrárselo (opcional) y cerrar; después, «Venta lista».
 *
 * NO es otro motor: cada pedido de la venta corre en `useContrato`, el mismo
 * de Vender de hoy (`motores.tsx`), y lo que ya sabía hacer cada línea —cómo
 * se vende, sus partes, su %, su precio, lo que choca— se edita con la MISMA
 * pieza (`Fila` de `ModoVender.tsx`) en el lápiz de cada mueble. Lo nuevo es
 * la forma y vender a varios proveedores o con fechas propias, que se guarda
 * en varios pedidos de hoy, sin cambios en el servidor (`agrupar.ts`).
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye } from "lucide-react";
import type { DatosDeVenderNuevo } from "./tipos";
import type { ResumenContrato } from "../Contrato/Contrato";
import { agrupar, caraDe, type Comun, type Propio } from "./agrupar";
import { Motores, type AjustesComunes, type Memoria, type Motor } from "./motores";
import { PasoQueYCuando } from "./PasoQueYCuando";
import { PasosDelContrato, type CierreDeLaVenta } from "./PasosDelContrato";
import { AbriendoEl3D, carasDelVisorDe, LimiteDelVisor } from "../Contrato/ModoVender";
import type { CaraActiva, CaraDelVisor } from "../Contrato/VisorDeVenta";
import { useFixtureStore } from "../../store/fixtureStore";
import { toISODate } from "../../types/seasons";
import type { ModoPrecio } from "../../api/vender";
import "./vender-nuevo.css";

const VisorDeVenta = lazy(() => import("../Contrato/VisorDeVenta"));

export type Paso = 1 | 2 | 3 | 4 | 5;
export const PASOS = ["Qué y cuándo", "Para quién y a qué precio", "Mostrárselo", "Cerrar"] as const;

export type ValorDeLaVenta = "total" | "mensual" | "ventas";

export interface EstadoDeLaVenta {
  comun: Comun & { nota: string };
  setComun: (c: Partial<Comun & { nota: string }>) => void;
  /** El correo de cada proveedor que no es el común (por su nombre normalizado). */
  correos: Record<string, string>;
  setCorreo: (proveedor: string, correo: string) => void;
  propios: Record<string, Propio>;
  setPropio: (cara: string, p: Propio | null) => void;
  valor: ValorDeLaVenta;
  setValor: (v: ValorDeLaVenta) => void;
  ventasTexto: string;
  setVentasTexto: (t: string) => void;
  corte: "mensual" | "al_final";
  setCorte: (c: "mensual" | "al_final") => void;
  caduca: string;
  setCaduca: (d: string) => void;
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export default function VenderNuevo({ datos }: { datos: DatosDeVenderNuevo }) {
  const k = datos.contrato;
  const semilla = k.semilla;
  const edita = semilla?.edita ?? null;
  const desdeRango = toISODate(datos.rango.from);
  const hastaRango = toISODate(datos.rango.to);

  // ── Las fechas comunes son las del plano (la franja de arriba). Una
  //    renovación o una edición traen las suyas: se le piden al plano, y
  //    mientras no llegan, mandan las de la semilla. ──────────────────────
  const [fechasDeLaSemilla, setFechasDeLaSemilla] = useState<{ desde: string; hasta: string } | null>(
    () => (semilla ? { desde: semilla.desde, hasta: semilla.hasta } : null));
  const desde = fechasDeLaSemilla?.desde ?? desdeRango;
  const hasta = fechasDeLaSemilla?.hasta ?? hastaRango;
  useEffect(() => {
    if (!fechasDeLaSemilla) return;
    if (fechasDeLaSemilla.desde === desdeRango && fechasDeLaSemilla.hasta === hastaRango) { setFechasDeLaSemilla(null); return; }
    k.onFechas(fechasDeLaSemilla.desde, fechasDeLaSemilla.hasta);
  }, [fechasDeLaSemilla, desdeRango, hastaRango]); // eslint-disable-line react-hooks/exhaustive-deps
  const cambiarFechas = useCallback((d: string, h: string) => {
    setFechasDeLaSemilla(null);
    k.onFechas(d, h);
  }, [k]);

  // ── Lo común de la venta ────────────────────────────────────────────────
  const [comunCrudo, setComunCrudo] = useState(() => ({
    proveedor: semilla?.proveedor ?? "", marca: semilla?.marca ?? "", correo: semilla?.correo ?? "", nota: "",
  }));
  const [correos, setCorreos] = useState<Record<string, string>>({});
  const [propios, setPropios] = useState<Record<string, Propio>>({});
  const [valor, setValor] = useState<ValorDeLaVenta>(() => (semilla?.cobro?.modo === "ventas" ? "ventas"
    : (Object.values(semilla?.modos ?? {})[0] ?? "mensual")));
  const modoPrecio = useRef<ModoPrecio>(valor === "total" ? "total" : "mensual");
  if (valor !== "ventas") modoPrecio.current = valor;
  const [ventasTexto, setVentasTexto] = useState(semilla?.cobro?.modo === "ventas" ? semilla.cobro.texto : "");
  const [corte, setCorte] = useState<"mensual" | "al_final">(semilla?.cobro?.modo === "ventas" ? semilla.cobro.corte : "mensual");
  const [caduca, setCaduca] = useState("");

  const [paso, setPaso] = useState<Paso>(k.retomada ? 5 : semilla ? 2 : 1);
  const [presentar, setPresentar] = useState(false);
  const [firmados, setFirmados] = useState<ResumenContrato[]>(() => (k.retomada ? [k.retomada] : []));
  const [cierre, setCierre] = useState<CierreDeLaVenta | null>(null);

  // Una renovación o una edición que llega con la pantalla ya abierta: la
  // venta vuelve a empezar con lo suyo, en el paso 2.
  const semillaVista = useRef(semilla?.id ?? null);
  useEffect(() => {
    const id = semilla?.id ?? null;
    if (id === semillaVista.current) return;
    semillaVista.current = id;
    if (!semilla) return;
    setComunCrudo({ proveedor: semilla.proveedor, marca: semilla.marca, correo: semilla.correo, nota: "" });
    setPropios({});
    setCorreos({});
    setValor(semilla.cobro?.modo === "ventas" ? "ventas" : (Object.values(semilla.modos ?? {})[0] ?? "mensual"));
    if (semilla.cobro?.modo === "ventas") { setVentasTexto(semilla.cobro.texto); setCorte(semilla.cobro.corte); }
    setFechasDeLaSemilla({ desde: semilla.desde, hasta: semilla.hasta });
    setFirmados([]);
    setCierre(null);
    setPaso(2);
    setPresentar(false);
  }, [semilla]);

  // Vuelta de «Distribuir la cara»: lo firmado, como estaba.
  const retomada = useRef(k.retomada);
  useEffect(() => {
    if (!k.retomada || k.retomada === retomada.current) return;
    retomada.current = k.retomada;
    setFirmados([k.retomada]);
    setPaso(5);
  }, [k.retomada]);

  const comun = useMemo(() => ({ ...comunCrudo, desde, hasta }), [comunCrudo, desde, hasta]);

  // ── Los pedidos ──────────────────────────────────────────────────────────
  // Editando no hay pedidos propios: es UN contrato que se corrige.
  const grupos = useMemo(() => {
    const gs = agrupar(k.espacios, comun, edita ? {} : propios, correos);
    return gs.map((g) => ({ ...g, id: g.comun ? "comun" : `g-${caraDe(g.espacios[0])}` }));
  }, [k.espacios, comun, propios, correos, edita]);

  const memoria = useRef<Memoria>({ valores: {}, modos: {}, porcentajes: {} });
  const guardados = useRef(new Map<string, ResumenContrato>());
  /** Mientras «Firmar» guarda pedido tras pedido, lo junta `firmar`. Fuera de
   *  eso guarda sólo la edición (UN contrato): pasa directo a «Venta lista». */
  const enSecuencia = useRef(false);
  const gruposVivos = useRef<typeof grupos>([]);
  gruposVivos.current = grupos;
  const alGuardar = useCallback((id: string, r: ResumenContrato) => {
    guardados.current.set(id, r);
    if (enSecuencia.current) return;
    const g = gruposVivos.current.find((x) => x.id === id);
    for (const e of g?.espacios ?? []) k.onQuitar(e.fixture.id, e.face, e.parte);
    k.alGuardarUno();
    setFirmados([r]);
    setCierre(null);
    setPaso(5);
  }, [k]);

  const ajustes: AjustesComunes = {
    sede: datos.sede,
    nota: comun.nota,
    cobro: valor === "ventas" ? { modo: "ventas", texto: ventasTexto, corte } : { modo: "fijo" },
    modoPrecio: modoPrecio.current,
    caduca,
    semilla,
  };

  // Lo que se perdería al cambiar de sede (el aviso del armazón).
  const nMuebles = k.espacios.length;
  useEffect(() => {
    const t = nMuebles > 0 || comun.proveedor.trim()
      ? [comun.proveedor.trim() || null, nMuebles ? `${nMuebles} espacio${nMuebles === 1 ? "" : "s"}` : null].filter(Boolean).join(", ")
      : null;
    k.onBorrador(t);
  }, [nMuebles, comun.proveedor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => k.onBorrador(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const estado: EstadoDeLaVenta = {
    comun,
    setComun: (c) => setComunCrudo((x) => ({ ...x, ...c })),
    correos,
    setCorreo: (p, c) => setCorreos((x) => ({ ...x, [norm(p)]: c })),
    propios,
    setPropio: (cara, p) => setPropios((x) => {
      const y = { ...x };
      if (p && Object.keys(p).length) y[cara] = p; else delete y[cara];
      return y;
    }),
    valor, setValor, ventasTexto, setVentasTexto, corte, setCorte, caduca, setCaduca,
  };

  // ── Presentar al proveedor ───────────────────────────────────────────────
  // Esconde lo interno: las pestañas, el buscador, la configuración, la ayuda,
  // la ficha del espacio y lo vendido a otros. Sólo lo libre, siempre.
  const soloAntes = useRef<boolean | null>(null);
  const cambiarPresentar = useCallback((on: boolean) => {
    setPresentar(on);
    if (on) { soloAntes.current = datos.soloLibre; datos.setSoloLibre(true); }
    else if (soloAntes.current !== null) { datos.setSoloLibre(soloAntes.current); soloAntes.current = null; }
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-presentar]")?.focus());
  }, [datos]);
  const presentando = presentar && (paso === 1 || paso === 3);
  useEffect(() => {
    const html = document.documentElement;
    if (presentando) html.dataset.presentando = "1"; else delete html.dataset.presentando;
    return () => { delete html.dataset.presentando; };
  }, [presentando]);
  useEffect(() => { if (presentar && !(paso === 1 || paso === 3)) cambiarPresentar(false); }, [paso]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── El 3D ────────────────────────────────────────────────────────────────
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const [en3D, setEn3D] = useState<{ motor: string | null; cara: CaraActiva } | null>(null);
  const abrir3D = (motor: string | null, cara: CaraDelVisor) => {
    k.onResaltar(null);
    // La pantalla completa se pide en el clic: después del `import` del
    // visor el navegador ya no la da.
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    setEn3D({ motor, cara: { fixtureId: cara.fixtureId, face: cara.face } });
  };
  const cerrar3D = useCallback(() => {
    setEn3D(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ya salió */ });
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-ver-3d]")?.focus());
  }, []);

  // ── El teclado: Ctrl Enter (el botón principal del paso; firmar no tiene
  //    atajo: se toca a propósito) y Esc para salir de presentar. ─────────
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (en3D || document.querySelector("[data-capa-modal], [role='dialog'][aria-modal='true']")) return;
      if (e.key === "Escape" && presentar) {
        e.preventDefault();
        cambiarPresentar(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        const b = document.querySelector<HTMLButtonElement>("[data-vn-siguiente]");
        if (b && !b.disabled && b.getAttribute("aria-disabled") !== "true") { e.preventDefault(); b.click(); }
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [presentar, en3D, cambiarPresentar]);

  // El título de cada paso, con el foco al cambiar (para el lector de pantalla).
  const titulo = useRef<HTMLHeadingElement>(null);
  const irA = useCallback((p: Paso) => {
    setPaso(p);
    requestAnimationFrame(() => { titulo.current?.focus(); window.scrollTo({ top: 0 }); });
  }, []);

  /** Firmar o apartar TODA la venta: se revisan todos los pedidos con el
   *  servidor (`?validar=1`, no escribe nada) y se guardan uno tras otro. Si
   *  uno falla a la mitad, lo guardado se queda, la pantalla dice qué quedó
   *  firmado y qué no, y lo que falló sigue en «Tu venta». */
  const firmar = async (motores: Motor[], tipo: "contrato" | "reserva") => {
    const pedidos = motores.filter((m) => m.c.lineas.length > 0);
    if (!pedidos.length) return;
    setCierre({ estado: "revisando", texto: "" });
    try {
      const filas = await Promise.all(pedidos.map((m) => m.c.validarAhora(tipo)));
      const malas = filas.flat();
      if (malas.length) {
        setCierre({ estado: "error", texto: `No se firmó nada. ${[...new Set(malas)].join(" ")}` });
        return;
      }
    } catch {
      // Sin la revisión no se arranca: no se guarda la mitad a ciegas.
      setCierre({ estado: "error", texto: "No se pudo revisar la venta con el servidor. No se firmó nada: vuelve a intentarlo." });
      return;
    }
    setCierre({ estado: "firmando", texto: "" });
    enSecuencia.current = true;
    const hechos: { m: Motor; r: ResumenContrato }[] = [];
    let fallo: Motor | null = null;
    for (const m of pedidos) {
      guardados.current.delete(m.id);
      await m.c.guardar(tipo);
      const r = guardados.current.get(m.id);
      if (!r) { fallo = m; break; }
      hechos.push({ m, r });
    }
    enSecuencia.current = false;
    // Lo guardado sale de «Tu venta» (ya está en la base) y la base se relee.
    for (const { m } of hechos) {
      for (const e of m.grupo.espacios) k.onQuitar(e.fixture.id, e.face, e.parte);
      for (const e of m.grupo.espacios) setPropios((x) => { const y = { ...x }; delete y[caraDe(e)]; return y; });
    }
    if (hechos.length) k.alGuardarUno();
    const todos = [...firmados, ...hechos.map((h) => h.r)];
    setFirmados(todos);
    if (!fallo) {
      setCierre(null);
      irA(5);
      return;
    }
    const firmadosTxt = hechos.flatMap((h) => h.r.espacios);
    const fallados = pedidos.slice(hechos.length).flatMap((m) => m.c.lineas.map((l) => l.visible));
    // El motivo lo dice el motor que falló, ya con su error (la pantalla lo
    // lee vivo: `c.error`).
    setCierre({ estado: "partido", texto: "", firmados: firmadosTxt, fallados, fallo: fallo.id });
  };

  const terminar = () => {
    setFirmados([]);
    setCierre(null);
    setPropios({});
    setCorreos({});
    setComunCrudo({ proveedor: "", marca: "", correo: "", nota: "" });
    memoria.current = { valores: {}, modos: {}, porcentajes: {} };
    k.alTerminar();
    irA(1);
  };

  const cancelar = () => {
    setPropios({});
    setCorreos({});
    setCierre(null);
    setComunCrudo({ proveedor: "", marca: "", correo: "", nota: "" });
    memoria.current = { valores: {}, modos: {}, porcentajes: {} };
    if (edita) k.onSalirDeEdicion();
    else k.onCancelar();
    irA(1);
  };

  return (
    <div className={`vn${presentando ? " vn-presentando" : ""}`} data-vender-nuevo data-paso={paso}>
      <Motores
        grupos={paso === 5 ? [] : grupos}
        ajustes={ajustes}
        memoria={memoria}
        base={{
          ocupacionDe: k.ocupacionDe, onQuitar: k.onQuitar, onCambiarCara: k.onCambiarCara, onCambiarParte: k.onCambiarParte,
          planoPendiente: k.planoPendiente,
        }}
        alGuardar={alGuardar}
      >
        {(motores) => {
          const visor = en3D ? (() => {
            const m = en3D.motor ? motores.find((x) => x.id === en3D.motor) : null;
            const lista = m ? [m] : motores.filter((x) => norm(x.grupo.proveedor) === norm(comun.proveedor) || motores.length === 1);
            const caras = (lista.length ? lista : motores).flatMap((x) => carasDelVisorDe(x.c.lineas, nombresPropios));
            const quien = m ?? lista[0] ?? motores[0];
            if (!quien || !caras.length) return null;
            const alProveedor = (v: string) => {
              if (quien.grupo.comun) estado.setComun({ proveedor: v });
              else for (const e of quien.grupo.espacios) estado.setPropio(caraDe(e), { ...propios[caraDe(e)], proveedor: v });
            };
            return (
              <LimiteDelVisor onCerrar={cerrar3D}>
                <Suspense fallback={<AbriendoEl3D />}>
                  <VisorDeVenta
                    caras={caras}
                    activa={en3D.cara}
                    onActiva={(cara) => setEn3D((x) => (x ? { ...x, cara } : x))}
                    proveedor={quien.c.proveedor}
                    onProveedor={alProveedor}
                    sesion={quien.sesion}
                    onCerrar={cerrar3D}
                    sede={quien.c.sede}
                  />
                </Suspense>
              </LimiteDelVisor>
            );
          })() : null;
          return (
            <>
              {paso === 1 ? (
                <PasoQueYCuando
                  datos={datos}
                  motores={motores}
                  presentar={presentando}
                  onPresentar={cambiarPresentar}
                  desde={desde}
                  hasta={hasta}
                  onFechas={cambiarFechas}
                  titulo={titulo}
                  onContinuar={() => irA(2)}
                  onIrAPaso={irA}
                  onElegirDesde={(fixtureId, face, d) => {
                    if (!k.claves.includes(`${fixtureId}-${face}`)) k.onCambiarCara(fixtureId, face);
                    estado.setPropio(`${fixtureId}-${face}`, { ...propios[`${fixtureId}-${face}`], desde: d });
                    irA(2);
                  }}
                />
              ) : (
                <PasosDelContrato
                  datos={datos}
                  motores={motores}
                  paso={paso}
                  presentar={presentando}
                  onPresentar={cambiarPresentar}
                  estado={estado}
                  titulo={titulo}
                  onIrAPaso={irA}
                  onFechas={cambiarFechas}
                  onAbrir3D={abrir3D}
                  onFirmar={(tipo) => void firmar(motores, tipo)}
                  cierre={cierre}
                  firmados={firmados}
                  onTerminar={terminar}
                  onCancelar={cancelar}
                />
              )}
              {visor}
            </>
          );
        }}
      </Motores>
      {presentando && (
        <span className="sr-only" role="status">Modo presentar: se ve solo lo libre y lo suyo.</span>
      )}
    </div>
  );
}

/** El encabezado de Vender: el título, los cuatro pasos (los hechos son
 *  enlaces) y, a la derecha, lo que el paso ofrece. */
export function CabeceraDeLaVenta({ paso, titulo, refTitulo, enlaces, onIrAPaso, acciones, presentar }: {
  paso: Paso;
  titulo: string;
  refTitulo: React.RefObject<HTMLHeadingElement>;
  enlaces: boolean;
  onIrAPaso: (p: Paso) => void;
  acciones?: React.ReactNode;
  presentar: boolean;
}) {
  return (
    <>
      <div className="vn-cab">
        <div className="vn-cab-izq">
          <h1 tabIndex={-1} ref={refTitulo}>{titulo}</h1>
          <ol className="vn-pasos" aria-label="Pasos de la venta">
            {PASOS.map((t, i) => {
              const n = (i + 1) as Paso;
              const hecho = n < paso;
              const actual = n === paso;
              return (
                <li key={t} className={hecho ? "vn-hecho" : undefined} aria-current={actual ? "step" : undefined}>
                  {hecho && enlaces ? (
                    <button type="button" className="vn-paso-enlace" onClick={() => onIrAPaso(n)}>{t}</button>
                  ) : <span>{t}{hecho ? <span className="sr-only"> (hecho)</span> : null}</span>}
                </li>
              );
            })}
          </ol>
        </div>
        {acciones && <div className="vn-cab-acc">{acciones}</div>}
      </div>
      {presentar && (
        <p className="vn-presentando-nota" role="status">
          <Eye size={16} strokeWidth={1.75} aria-hidden />
          <span><b>Estás presentando.</b> Se ve solo lo libre, sin otros proveedores ni precios internos. «Salir de presentar» o Esc para volver.</span>
        </p>
      )}
    </>
  );
}

/** «Presentar al proveedor» / «Salir de presentar». */
export function BotonPresentar({ presentar, onPresentar }: { presentar: boolean; onPresentar: (on: boolean) => void }) {
  return (
    <button type="button" className={`vn-btn${presentar ? " vn-btn-pri" : ""}`} aria-pressed={presentar} data-presentar
      aria-keyshortcuts={presentar ? "Escape" : undefined} onClick={() => onPresentar(!presentar)}>
      <Eye size={16} strokeWidth={1.75} aria-hidden />
      {presentar ? "Salir de presentar" : "Presentar al proveedor"}
    </button>
  );
}
