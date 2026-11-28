import { create } from "zustand";
import { describeError } from "../api/client";
import * as API from "../api/planogramas";
import { rechazoDe } from "../api/participaciones";
import type { CaraDelPlanograma, DestinoOut, ProblemaDePlanograma, ResumenDePlanogramas } from "../api/planogramas";
import { useAuthStore } from "./authStore";
import { usePlanStore } from "./planStore";
import { fueraDelPlan, sedeSinPagar, sigueGratis } from "../components/Plan/usePlan";
import { mismasPiezas, piezasDeEntrada, type PiezaEnEdicion } from "../utils/planograma";
import type { FormaDePieza } from "../utils/piezas";
import type { Poligono, Punto } from "../utils/zonasGeometria";

/**
 * La pantalla «Planificar la cara» (fase 2 de la distribución): qué cara está
 * abierta, lo que dijo el servidor y la copia que se edita, con deshacer y
 * rehacer. El borrador oficial vive en el servidor: se guarda solo a los 20 s
 * de quieto, al cambiar de cara y al salir (si se quiere). Nada se guarda en el
 * navegador.
 *
 * **En plan gratis** (2026-11-26: guardar planogramas es del plan pago) se arma
 * igual y se ve EN PANTALLA: el autoguardado se apaga —no llueve «Activar el
 * plan» cada 20 s—, los destinos nuevos viven en pantalla con un id propio
 * (`ID_EN_PANTALLA`), y guardar o publicar pregunta el plan ANTES de mandar
 * (como Contratos con `sigueGratis`): abre «Activar el plan» y no toca lo
 * armado. Activado el plan, el mismo «Guardar» sube primero esos destinos y
 * después el borrador.
 */

/** Desde aquí, los ids de los destinos que viven sólo en pantalla (plan
 *  gratis). Los del servidor son autoincrementales y no llegan; los negativos
 *  ya son de lo vendido (`piezasDelPlano`). */
export const ID_EN_PANTALLA = 2_000_000_000;
export const esDestinoEnPantalla = (id: number): boolean => id >= ID_EN_PANTALLA;
let siguienteEnPantalla = ID_EN_PANTALLA;
/** Un destino armado en pantalla, sin pasar por el servidor (plan gratis). */
export function destinoEnPantalla(campos: Omit<DestinoOut, "id">): DestinoOut {
  return { ...campos, id: siguienteEnPantalla++ };
}

/** Lo que dice la pantalla cuando no se guarda por el plan (el mismo texto del servidor). */
export const GUARDAR_ES_DEL_PLAN_PAGO = "Guardar el planograma es del plan pago: activa el plan para guardarlo. Lo que armaste sigue en pantalla.";
/** El cobro por sede: la sede de la cara no está en el plan (sin montos). */
export const GUARDAR_LA_SEDE_ES_DEL_PLAN = "Esta sede no está en el plan: para guardar el planograma hay que agregarla. Lo que armaste sigue en pantalla.";

/** ¿El plan que ya se leyó es el gratis? (sin preguntar: para el autoguardado). */
export const enPlanGratis = (): boolean => usePlanStore.getState().plan?.plan === "gratis";
/** El cobro por sede (2026-11-27): la sede de la cara no está en el plan. Como
 *  en gratis, el autoguardado se apaga (no llueve el diálogo cada 20 s). */
export const enSedeSinPagar = (sede: string | null | undefined): boolean =>
  fueraDelPlan(usePlanStore.getState().sedes, sede);

/** Guardar es del plan pago: a quien administra se le abre «Activar el plan»
 *  (el trabajador no lo ve: la línea de arriba le dice a quién pedírselo). */
export function avisarDelPlan(): void {
  if (useAuthStore.getState().role === "admin") usePlanStore.getState().abrir();
}

export interface CaraAbierta {
  sede: string;
  fixtureId: string;
  cara: "A" | "B";
}

export type Guardado =
  | { estado: "quieto"; ultimoAuto: number | null }
  | { estado: "guardando" }
  | { estado: "error"; mensaje: string }
  | { estado: "version_vieja"; mensaje: string }
  /** Plan gratis: no se mandó nada; lo armado sigue en pantalla. */
  | { estado: "plan" };

interface Estado {
  abierta: CaraAbierta | null;
  datos: CaraDelPlanograma | null;
  cargando: boolean;
  error: string | null;
  piezas: PiezaEnEdicion[];
  atras: PiezaEnEdicion[][];
  adelante: PiezaEnEdicion[][];
  /** La forma elegida de cada destino (Franja, Estantes, A mano). */
  formas: Record<number, FormaDePieza>;
  /** Destinos recién creados que todavía no vienen en `datos`. */
  nuevos: DestinoOut[];
  guardado: Guardado;
  /** El trazo «A mano» de la pieza elegida (null: no se está dibujando). */
  trazo: Punto[] | null;
  elegida: number | null;
  /** Lo que acaba de pasar, en palabras (con las piezas de ese momento: si la
   *  cara cambia después, la pista vieja deja de verse). */
  pista: { texto: string; piezas: PiezaEnEdicion[] } | null;
  /** Mirando una versión publicada (solo lectura). */
  mirando: API.VersionOut | null;
  /** El estado de los planogramas de cada sede (para el plano). */
  resumenes: Record<string, ResumenDePlanogramas | undefined>;

  abrir: (c: CaraAbierta) => Promise<void>;
  cerrar: () => void;
  recargar: () => Promise<void>;
  poner: (destinoId: number, vertices: Poligono | null) => void;
  ponerVarias: (cambios: { destinoId: number; vertices: Poligono | null }[]) => void;
  agregar: (destino: DestinoOut, pb: number) => void;
  cambiarPb: (destinoId: number, pb: number) => void;
  quitar: (destinoId: number) => void;
  vaciar: () => void;
  deshacer: () => void;
  rehacer: () => void;
  descartarCambios: () => void;
  ponerForma: (destinoId: number, f: FormaDePieza) => void;
  elegir: (id: number | null) => void;
  ponerTrazo: (t: Punto[] | null) => void;
  decir: (texto: string | null) => void;
  anotarDestino: (d: DestinoOut) => void;
  guardarBorrador: (automatico: boolean) => Promise<boolean>;
  publicar: (rigeDesde: string, hasta: string | null) => Promise<{ ok: true; numero: number } | { ok: false; mensaje: string; errores: ProblemaDePlanograma[] }>;
  descartarBorrador: () => Promise<boolean>;
  /** «Retirar el planograma publicado» (2026-11-28): no pide plan ni sede. */
  retirarPublicado: () => Promise<boolean>;
  mirar: (v: API.VersionOut | null) => void;
  leerResumen: (sede: string) => Promise<void>;
}

const QUIETO: Guardado = { estado: "quieto", ultimoAuto: null };
const AUTOGUARDADO_MS = 20_000;
let reloj: ReturnType<typeof setTimeout> | null = null;

/** ¿Hay cambios sin guardar? Contra el borrador del servidor (o, sin
 *  borrador, contra lo que arrancó la pantalla: la vigente o nada). */
export function haySinGuardar(s: Pick<Estado, "datos" | "piezas">): boolean {
  return !!s.datos && !mismasPiezas(s.piezas, piezasDeEntrada(s.datos));
}

export const usePlanograma = create<Estado>()((set, get) => {
  /** Un cambio de la copia: va a deshacer, borra rehacer y arma el autoguardado. */
  const cambiar = (piezas: PiezaEnEdicion[]) => {
    const s = get();
    if (s.mirando || !s.datos?.permisos.planificar) return;
    set({ piezas, atras: [...s.atras.slice(-60), s.piezas], adelante: [], trazo: null });
    armarAutoguardado();
  };
  const armarAutoguardado = () => {
    if (reloj) clearTimeout(reloj);
    // En plan gratis no se arma: lo armado queda en pantalla, sin pedidos.
    if (enPlanGratis()) return;
    reloj = setTimeout(() => {
      const s = get();
      if (enPlanGratis()) return;
      if (s.abierta && haySinGuardar(s) && (s.guardado.estado === "quieto" || s.guardado.estado === "plan")) void s.guardarBorrador(true);
    }, AUTOGUARDADO_MS);
  };
  const cuerpo = () => {
    const { abierta, datos } = get();
    return { sede: abierta!.sede, fixture_id: abierta!.fixtureId, cara: abierta!.cara, version: datos?.planograma.version ?? 0 };
  };
  /** Los destinos armados en pantalla en plan gratis, al servidor (ya con el
   *  plan activo), y las piezas, las formas y deshacer con el id nuevo. */
  const subirLosDeEnPantalla = async () => {
    const s = get();
    const usados = new Set(s.piezas.map((p) => p.destinoId).filter(esDestinoEnPantalla));
    if (usados.size === 0) return;
    const nuevoId = new Map<number, number>();
    const creados: DestinoOut[] = [];
    for (const d of s.nuevos) {
      if (!usados.has(d.id)) continue;
      const hecho = await API.crearDestino({
        sede: s.abierta!.sede, nombre: d.nombre, tipo: d.tipo, color: d.color,
        como_se_monta: d.como_se_monta, codigo_externo: d.codigo_externo, en_la_sede: !!d.en_la_sede,
      });
      nuevoId.set(d.id, hecho.id);
      creados.push(hecho);
    }
    const id = (x: number) => nuevoId.get(x) ?? x;
    const mover = (ps: PiezaEnEdicion[]) => ps.map((p) => (nuevoId.has(p.destinoId) ? { ...p, destinoId: id(p.destinoId) } : p));
    set((e) => ({
      piezas: mover(e.piezas),
      atras: e.atras.map(mover),
      adelante: e.adelante.map(mover),
      formas: Object.fromEntries(Object.entries(e.formas).map(([k, f]) => [String(id(Number(k))), f])),
      elegida: e.elegida === null ? null : id(e.elegida),
      nuevos: [...e.nuevos.filter((n) => !nuevoId.has(n.id)), ...creados],
    }));
  };
  const llegaron = (d: CaraDelPlanograma, conservar = false) => {
    set((s) => ({
      datos: d,
      piezas: conservar ? s.piezas : piezasDeEntrada(d),
      ...(conservar ? {} : { atras: [], adelante: [] }),
      nuevos: s.nuevos.filter((n) => !(String(n.id) in d.destinos)),
    }));
    if (d.sede) void get().leerResumen(d.sede);
  };

  return {
    abierta: null, datos: null, cargando: false, error: null, piezas: [], atras: [], adelante: [], formas: {}, nuevos: [],
    guardado: QUIETO, trazo: null, elegida: null, pista: null, mirando: null, resumenes: {},

    abrir: async (c) => {
      if (reloj) clearTimeout(reloj);
      set({ abierta: c, datos: null, cargando: true, error: null, piezas: [], atras: [], adelante: [], formas: {},
        guardado: QUIETO, trazo: null, elegida: null, pista: null, mirando: null });
      try {
        const d = await API.leerCara(c.sede, c.fixtureId, c.cara);
        if (get().abierta !== c) return;
        llegaron(d);
        set({ cargando: false });
      } catch (e) {
        if (get().abierta !== c) return;
        set({ cargando: false, error: describeError(e, "No se pudo leer la cara.") });
      }
    },
    cerrar: () => {
      if (reloj) clearTimeout(reloj);
      set({ abierta: null, datos: null, piezas: [], atras: [], adelante: [], trazo: null, elegida: null, pista: null, mirando: null,
        guardado: QUIETO, error: null });
    },
    recargar: async () => {
      const c = get().abierta;
      if (!c) return;
      try {
        const d = await API.leerCara(c.sede, c.fixtureId, c.cara);
        if (get().abierta !== c) return;
        llegaron(d);
        set({ guardado: QUIETO });
      } catch (e) {
        set({ guardado: { estado: "error", mensaje: describeError(e, "No se pudo leer la cara.") } });
      }
    },
    poner: (destinoId, vertices) => cambiar(get().piezas.map((p) => (p.destinoId === destinoId ? { ...p, vertices } : p))),
    ponerVarias: (cambios) => {
      const por = new Map(cambios.map((c) => [c.destinoId, c.vertices]));
      cambiar(get().piezas.map((p) => (por.has(p.destinoId) ? { ...p, vertices: por.get(p.destinoId)! } : p)));
    },
    agregar: (destino, pb) => {
      const s = get();
      if (s.piezas.some((p) => p.destinoId === destino.id)) return;
      get().anotarDestino(destino);
      cambiar([...s.piezas, { destinoId: destino.id, pb, vertices: null }]);
      set({ elegida: destino.id });
    },
    cambiarPb: (destinoId, pb) => cambiar(get().piezas.map((p) => (p.destinoId === destinoId ? { ...p, pb, vertices: p.pb === pb ? p.vertices : null } : p))),
    quitar: (destinoId) => {
      cambiar(get().piezas.filter((p) => p.destinoId !== destinoId));
      if (get().elegida === destinoId) set({ elegida: null });
    },
    vaciar: () => cambiar(get().piezas.map((p) => ({ ...p, vertices: null }))),
    deshacer: () => {
      const s = get();
      const antes = s.atras[s.atras.length - 1];
      if (!antes) return;
      set({ piezas: antes, atras: s.atras.slice(0, -1), adelante: [s.piezas, ...s.adelante], trazo: null });
      armarAutoguardado();
    },
    rehacer: () => {
      const s = get();
      const despues = s.adelante[0];
      if (!despues) return;
      set({ piezas: despues, adelante: s.adelante.slice(1), atras: [...s.atras, s.piezas], trazo: null });
      armarAutoguardado();
    },
    descartarCambios: () => {
      const d = get().datos;
      if (!d) return;
      cambiar(piezasDeEntrada(d));
    },
    ponerForma: (destinoId, f) => set((s) => ({ formas: { ...s.formas, [destinoId]: f } })),
    elegir: (elegida) => set({ elegida, trazo: null }),
    ponerTrazo: (trazo) => set({ trazo }),
    decir: (texto) => set({ pista: texto === null ? null : { texto, piezas: get().piezas } }),
    anotarDestino: (d) => set((s) => ({ nuevos: [...s.nuevos.filter((n) => n.id !== d.id), d] })),

    guardarBorrador: async (automatico) => {
      const s = get();
      if (!s.abierta || !s.datos || s.guardado.estado === "guardando") return false;
      if (automatico && enPlanGratis()) return false;
      if (automatico && enSedeSinPagar(s.abierta.sede)) return false;
      // Plan gratis: se pregunta ANTES de mandar (la operadora pudo activarlo).
      if (await sigueGratis()) {
        if (!automatico) avisarDelPlan();
        set({ guardado: { estado: "plan" } });
        return false;
      }
      // Cobro por sede: la sede de la cara fuera del plan abre «Agregar la
      // sede … a tu plan» y no se manda nada (lo armado queda en pantalla).
      if (await sedeSinPagar(s.abierta.sede)) {
        set({ guardado: { estado: "plan" } });
        return false;
      }
      set({ guardado: { estado: "guardando" } });
      try {
        await subirLosDeEnPantalla();
        const enviadas = get().piezas;
        const d = await API.guardarBorrador({
          ...cuerpo(), automatico,
          piezas: enviadas.map((p) => ({ destino_id: p.destinoId, pb: p.pb, vertices: p.vertices })),
        });
        // Lo que se siguió editando mientras viajaba queda en pantalla.
        const siguio = get().piezas !== enviadas;
        set({ datos: d, guardado: { estado: "quieto", ultimoAuto: automatico ? Date.now() : null } });
        // Si no, la copia pasa a ser lo guardado (los vértices como los dejó el
        // servidor: limpios y cuantizados), así «sin guardar» compara igual.
        if (!siguio) set({ piezas: piezasDeEntrada(d) });
        else armarAutoguardado();
        return true;
      } catch (e) {
        const r = rechazoDe(e);
        if (r?.code === "version_vieja") {
          set({ guardado: { estado: "version_vieja", mensaje: "Otra sesión cambió este planograma mientras lo editabas." } });
        } else {
          set({ guardado: { estado: "error", mensaje: describeError(e, "No se pudo guardar. Tu trabajo sigue aquí.") } });
        }
        return false;
      }
    },

    publicar: async (rigeDesde, hasta) => {
      const s = get();
      if (!s.abierta || !s.datos) return { ok: false, mensaje: "La cara no está abierta.", errores: [] };
      if (await sigueGratis()) {
        avisarDelPlan();
        set({ guardado: { estado: "plan" } });
        return { ok: false, mensaje: GUARDAR_ES_DEL_PLAN_PAGO, errores: [] };
      }
      if (await sedeSinPagar(s.abierta.sede)) {
        set({ guardado: { estado: "plan" } });
        return { ok: false, mensaje: GUARDAR_LA_SEDE_ES_DEL_PLAN, errores: [] };
      }
      if (haySinGuardar(s) && !(await get().guardarBorrador(false))) {
        const g = get().guardado;
        return { ok: false, mensaje: "mensaje" in g ? g.mensaje : "No se pudo guardar el borrador.", errores: [] };
      }
      try {
        const d = await API.publicar({ ...cuerpo(), rige_desde: rigeDesde, hasta });
        llegaron(d);
        set({ guardado: QUIETO, pista: null, trazo: null });
        return { ok: true, numero: d.publicada ?? d.planograma.vigente?.numero ?? 0 };
      } catch (e) {
        const r = rechazoDe(e);
        const errores = Array.isArray(r?.cuerpo.errores) ? (r!.cuerpo.errores as ProblemaDePlanograma[]) : [];
        if (r?.code === "version_vieja") set({ guardado: { estado: "version_vieja", mensaje: r.message } });
        return { ok: false, mensaje: r?.message || describeError(e, "No se pudo publicar."), errores };
      }
    },

    retirarPublicado: async () => {
      const s = get();
      if (!s.abierta || !s.datos) return false;
      try {
        const d = await API.retirar(cuerpo());
        llegaron(d);
        set({ guardado: QUIETO });
        return true;
      } catch (e) {
        set({ guardado: { estado: "error", mensaje: describeError(e, "No se pudo retirar el planograma.") } });
        return false;
      }
    },

    descartarBorrador: async () => {
      const s = get();
      if (!s.abierta || !s.datos) return false;
      try {
        const d = await API.descartar(cuerpo());
        llegaron(d);
        set({ guardado: QUIETO });
        return true;
      } catch (e) {
        set({ guardado: { estado: "error", mensaje: describeError(e, "No se pudo descartar el borrador.") } });
        return false;
      }
    },

    mirar: (mirando) => set({ mirando, trazo: null, elegida: null }),

    leerResumen: async (sede) => {
      try {
        const r = await API.leerResumen(sede);
        set((s) => ({ resumenes: { ...s.resumenes, [sede]: r } }));
      } catch {
        /* El plano sigue sin el estado del planograma: no es un error de la persona. */
      }
    },
  };
});

useAuthStore.subscribe((s, antes) => {
  if (s.token !== antes.token || s.cliente !== antes.cliente) {
    usePlanograma.getState().cerrar();
    usePlanograma.setState({ resumenes: {}, nuevos: [] });
  }
});
