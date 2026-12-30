import { create } from "zustand";
import type { GrupoDeRevision } from "../components/Supervisar/paraRevisar";
import type { ResumenContrato } from "../components/Contrato/Contrato";

/**
 * Lo que el armazón de la aplicación (menú, barra de arriba) necesita saber de
 * las pantallas, y lo que les pide (rediseño UX 2026-10).
 *
 * La pantalla comercial (`DashboardView`) es la que sabe cuánto hay para
 * revisar —lo cuenta con lo que ya bajó— y la que dibuja la bandeja de
 * Pendientes; el armazón dibuja el botón y la abre. No se persiste: es el
 * estado de esta pestaña, no una preferencia ni un dato.
 */
/** Los temas de Ajustes (rediseño UX 2026-10, etapa 8). */
export type TemaDeAjustes = "comercial" | "sede" | "avisos" | "equipo" | "cuenta";

/** Lo que el armazón le pide a la pantalla comercial (`DashboardView`), que
 *  es la que lo sabe hacer: abrir la planilla, ir al Diccionario. */
export type PedidoALaPantalla = "planilla" | "diccionario" | "historial"
  /** «Ver cuáles» de «Tus sedes» (diseño nuevo): Indicadores › Plano con lo
   *  que vence en 30 días, como la cifra «Por vencer» del Inicio de siempre. */
  | "porVencer";

/** Lo que «Tus sedes» o el buscador le piden al Panel de ventas o al de
 *  planogramas (etapa 5 F): el panel lo atiende cuando ya tiene todo y lo
 *  borra. Sólo con el diseño nuevo y para quien administra.
 *  - `accion`: el botón de una tarjeta de «Te toca a ti» (`clave` es la del
 *    mueble o la de la cara). El panel lo hace sólo si esa tarjeta sigue
 *    pidiendo lo mismo: si cambió, no hace nada (se ve cómo quedó).
 *  - `tabla`: la tabla «Contratos» con una vista o un texto, rodada a la vista.
 *  - `fotos`: «Revisar el armado» con la primera foto por revisar. */
export type PedidoAlPanel =
  | { panel: "ventas" | "planogramas"; sede: string; tipo: "accion"; clave: string; accion: string }
  | { panel: "ventas"; sede: string; tipo: "tabla"; vista?: "v7" | "v30"; busca?: string }
  | { panel: "ventas"; sede: string; tipo: "fotos" };

/** Un contrato del Panel de ventas, para el buscador (etapa 5 F): lo que la
 *  cuenta de cada sede ya tiene a mano. `clave` es la de su ficha (`c12`, `r7`). */
export interface ContratoParaBuscar {
  clave: string;
  nombre: string;
  proveedor: string;
  /** «vigente», «por armar»…: la etapa del panel, en minúscula. */
  etapa: string;
  hasta: string;
}

/** De qué montaje se vino a Pendientes («Ubicar la zona», «Adjuntar
 *  planometría»): la bandeja marca su fila y una barra ofrece volver a
 *  Montajes mientras se resuelve (2026-10-28). */
export interface DesdeMontaje {
  /** `SEDE-CODIGO` del contrato. */
  codigo: string;
  /** Lo que se lee: `GON-04-PC1`. */
  corto: string;
  estado: "falta_zona" | "falta_planometria";
  /** Proveedor · marca. */
  quien: string;
  /** El contrato que espera la planometría (`lease_id` de los avisos). */
  leaseId?: number | null;
  /** «Adjuntar planometría» de Montajes hace la acción (2026-11-22): la
   *  pantalla comercial abre la ficha con la planometría de ese contrato y lo
   *  pone en `false` (que no se repita al volver a Indicadores). */
  planometriaPedida?: boolean;
}

/** De qué pantalla de afuera de lo comercial se abrió Pendientes: su nombre
 *  (`NOMBRE_DE` de `modulos.ts`) y su dirección exacta. */
export interface VueltaDePendientes {
  nombre: string;
  ruta: string;
}

/** «Contrato guardado» que se dejó para «Distribuir la cara»: al volver a
 *  Contratos se muestra como estaba (la pantalla comercial se desmonta al ir
 *  al 3D y lo perdería). */
export interface VentaPorRetomar {
  resumen: ResumenContrato;
  /** El primer espacio del contrato, para «Ver la ficha». */
  ultimo: { id: string; face: "A" | "B" } | null;
  /** La cara que se fue a distribuir. */
  fixtureId: string;
  cara: "A" | "B";
}

interface EstadoDelArmazon {
  /** Cuánto hay para revisar (la pastilla roja). */
  cuentaPendientes: number;
  setCuentaPendientes: (n: number) => void;
  /** La bandeja de Pendientes, abierta encima de la pantalla. */
  bandejaAbierta: boolean;
  /** El grupo con el que se pidió abrir (`null`: el que corresponda). */
  grupoPedido: GrupoDeRevision | null;
  /** `desde`: la pantalla de afuera de lo comercial (el Plano, Montajes) desde
   *  la que se abrió; la bandeja se dibuja en el Inicio y, al cerrarla quien
   *  mira, se vuelve ahí (`cerrarPendientes`). */
  abrirBandeja: (grupo?: GrupoDeRevision | null, desde?: VueltaDePendientes | null) => void;
  /** La cierra una fila que lleva a otra cosa (la ficha, Contratos, el 3D):
   *  lo pedido es esa pantalla, no se vuelve. */
  cerrarBandeja: () => void;
  /** De dónde se vino a Pendientes, si fue desde afuera de lo comercial. */
  vueltaDePendientes: VueltaDePendientes | null;
  /** La cierra quien mira (la ✕, Esc, el botón Pendientes, «Volver a …»): si
   *  se vino del Plano o de Montajes, `volverA` pide volver ahí. Tocar
   *  «Revisar» estando en el Plano dejaba el Inicio atrás, sin camino de vuelta
   *  (recorrido de los manuales, 2026-11-20). */
  cerrarPendientes: () => void;
  /** La dirección a la que el armazón tiene que volver (la atiende y la borra). */
  volverA: string | null;
  yaVolvio: () => void;
  /** «Distribuir la cara» de «Contrato guardado»: lo que se retoma al volver. */
  ventaPorRetomar: VentaPorRetomar | null;
  setVentaPorRetomar: (v: VentaPorRetomar | null) => void;
  /** Ajustes, abierto en un tema (`null`: cerrado). */
  ajustes: TemaDeAjustes | null;
  abrirAjustes: (tema?: TemaDeAjustes) => void;
  cerrarAjustes: () => void;
  /** Lo pedido a la pantalla comercial; ella lo atiende y lo borra. */
  pedido: PedidoALaPantalla | null;
  pedir: (p: PedidoALaPantalla) => void;
  atender: () => void;
  /** Un contrato a medio cargar en Contratos («Snacks Norte, 2 espacios»):
   *  cambiar de sede lo vacía, así que el selector de sede pregunta antes. */
  borradorDeVenta: string | null;
  setBorradorDeVenta: (t: string | null) => void;
  desdeMontaje: DesdeMontaje | null;
  abrirDesdeMontaje: (d: DesdeMontaje) => void;
  /** Lo mismo, sin abrir Pendientes: la acción va directo (la planometría en
   *  la ficha, la zona en «Distribuir la cara») y la barra de arriba lleva de
   *  vuelta a Montajes. */
  resolverDesdeMontaje: (d: DesdeMontaje) => void;
  soltarPlanometriaDelMontaje: () => void;
  olvidarMontaje: () => void;
  /** El buscador de funciones (Ctrl K) y la ayuda «?» de la pantalla. */
  buscador: boolean;
  setBuscador: (v: boolean) => void;
  /** Lo tecleado entre abrir el buscador y que su campo exista (baja a
   *  pedido): sin esto, abrirlo con el mouse y escribir enseguida «reno»
   *  dejaba «no». Lo junta el armazón y el buscador lo toma al montar. */
  tecleadoAlAbrir: string;
  sumarTecleado: (t: string) => void;
  tomarTecleado: () => string;
  ayuda: boolean;
  setAyuda: (v: boolean) => void;
  /** «Tus sedes» (diseño nuevo): el aviso de Pendientes que se tocó en la fila
   *  de una sede (su `clave`). La bandeja lo trae a la vista y lo marca, como
   *  una chincheta del plano, y lo suelta. */
  avisoPedido: string | null;
  pedirAviso: (clave: string | null) => void;
  /** Etapa 5 F: lo pedido a un panel (lo atiende y lo borra el panel). */
  pedidoAlPanel: PedidoAlPanel | null;
  pedirAlPanel: (p: PedidoAlPanel | null) => void;
  /** Etapa 5 F: los contratos de cada sede ya contada, para el buscador. La
   *  llave lleva el supermercado (`llaveDeContratos`): lo de uno nunca sale en
   *  el buscador de otro, aunque la pestaña no se recargue al cambiar. */
  contratosParaBuscar: Record<string, ContratoParaBuscar[]>;
  setContratosParaBuscar: (cliente: string | null, sede: string, l: ContratoParaBuscar[]) => void;
}

export const llaveDeContratos = (cliente: string | null, sede: string) => `${cliente ?? "-"}|${sede.trim().toUpperCase()}`;

export const useArmazon = create<EstadoDelArmazon>()((set, get) => ({
  cuentaPendientes: 0,
  setCuentaPendientes: (n) => set((s) => (s.cuentaPendientes === n ? s : { cuentaPendientes: n })),
  bandejaAbierta: false,
  grupoPedido: null,
  abrirBandeja: (grupo = null, desde) => set((s) => ({
    bandejaAbierta: true, grupoPedido: grupo,
    // Pedirla otra vez desde el Inicio (ya abierta) no olvida de dónde se vino.
    vueltaDePendientes: desde !== undefined ? desde : s.bandejaAbierta ? s.vueltaDePendientes : null,
  })),
  cerrarBandeja: () => set({ bandejaAbierta: false, grupoPedido: null, vueltaDePendientes: null }),
  vueltaDePendientes: null,
  cerrarPendientes: () => set((s) => ({
    bandejaAbierta: false, grupoPedido: null, vueltaDePendientes: null,
    volverA: s.vueltaDePendientes?.ruta ?? null,
  })),
  volverA: null,
  yaVolvio: () => set({ volverA: null }),
  ventaPorRetomar: null,
  setVentaPorRetomar: (v) => set({ ventaPorRetomar: v }),
  ajustes: null,
  abrirAjustes: (tema = "comercial") => set({ ajustes: tema }),
  cerrarAjustes: () => set({ ajustes: null }),
  pedido: null,
  pedir: (p) => set({ pedido: p }),
  atender: () => set({ pedido: null }),
  borradorDeVenta: null,
  setBorradorDeVenta: (t) => set((s) => (s.borradorDeVenta === t ? s : { borradorDeVenta: t })),
  desdeMontaje: null,
  abrirDesdeMontaje: (d) => set({ desdeMontaje: d, bandejaAbierta: true, grupoPedido: null }),
  resolverDesdeMontaje: (d) => set({ desdeMontaje: d, bandejaAbierta: false, grupoPedido: null }),
  soltarPlanometriaDelMontaje: () => set((s) => (s.desdeMontaje?.planometriaPedida
    ? { desdeMontaje: { ...s.desdeMontaje, planometriaPedida: false } } : s)),
  olvidarMontaje: () => set({ desdeMontaje: null }),
  buscador: false,
  setBuscador: (v) => set({ buscador: v, tecleadoAlAbrir: "" }),
  tecleadoAlAbrir: "",
  sumarTecleado: (t) => set((s) => ({ tecleadoAlAbrir: s.tecleadoAlAbrir + t })),
  tomarTecleado: () => {
    const t = get().tecleadoAlAbrir;
    if (t) set({ tecleadoAlAbrir: "" });
    return t;
  },
  ayuda: false,
  setAyuda: (v) => set({ ayuda: v }),
  avisoPedido: null,
  pedirAviso: (clave) => set({ avisoPedido: clave }),
  pedidoAlPanel: null,
  pedirAlPanel: (p) => set({ pedidoAlPanel: p }),
  contratosParaBuscar: {},
  setContratosParaBuscar: (cliente, sede, l) => set((s) => {
    const k = llaveDeContratos(cliente, sede);
    const antes = s.contratosParaBuscar[k];
    if (antes && JSON.stringify(antes) === JSON.stringify(l)) return s;
    return { contratosParaBuscar: { ...s.contratosParaBuscar, [k]: l } };
  }),
}));
