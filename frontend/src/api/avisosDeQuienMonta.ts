import client from "./client";

/**
 * Ronda 17 (MAPA §19): los avisos de quien monta (`backend/app/routers/avisos_de_quien_monta.py`),
 * las ventas para «A quién ofrecerle espacio» (`routers/ofrecer.py`) y las
 * sugerencias de reparto (`routers/panel_de_planogramas.py`).
 *
 * Los avisos no mandan correo: quien administra los ve sólo en su panel.
 * «Descartar» y «Sacarla de venta» no avisan a nadie y se deshacen 10 minutos.
 */

export type TipoDeAviso = "quiere" | "puesto" | "plano";
export type QueEnElEspacio = "producto" | "danado" | "tienda";
export type QueEnElPlano = "falta" | "sobra" | "lugar" | "codigo";

export const TIPO_DEL_AVISO: Record<TipoDeAviso, string> = {
  quiere: "Un proveedor quiere un espacio",
  puesto: "Algo pasa en un espacio libre",
  plano: "El plano no coincide con la tienda",
};
export const QUE_EN_EL_ESPACIO: Record<QueEnElEspacio, string> = {
  producto: "Tiene producto de un proveedor",
  danado: "Está dañado o no se puede usar",
  tienda: "Lo está usando la tienda",
};
export const QUE_EN_EL_PLANO: Record<QueEnElPlano, string> = {
  falta: "Hay un mueble que el plano no tiene",
  sobra: "Un mueble del plano ya no está",
  lugar: "Un mueble está en otro lugar",
  codigo: "El código pegado no es el del plano",
};

/** Lo que ve quien administra de un aviso. */
export interface AvisoDeQuienMonta {
  id: number;
  sede: string;
  tipo: TipoDeAviso;
  que: string | null;
  espacio: string;
  proveedor: string | null;
  nota: string | null;
  con_foto: boolean;
  autor: string | null;
  creado_en: string;
  estado: "por_ver" | "descartado" | "fuera";
}

export interface AvisosPorVer { sede: string; avisos: AvisoDeQuienMonta[]; plano: AvisoDeQuienMonta[] }

/** Lo que ve quien monta de cada aviso suyo: sin plata ni contratos. */
export interface AvisoMio {
  id: number;
  tipo: TipoDeAviso;
  que: string | null;
  espacio: string;
  proveedor: string | null;
  creado_en: string;
  estado: "por_ver" | "descartado" | "fuera" | "apartado" | "vendido" | "contrato";
  que_hizo: string;
}

export interface AvisoNuevo {
  sede: string;
  tipo: TipoDeAviso;
  espacio: string;
  que?: string | null;
  proveedor?: string | null;
  nota?: string | null;
  foto?: File | null;
}

export const mandarElAviso = (a: AvisoNuevo): Promise<{ id: number }> => {
  const form = new FormData();
  form.append("sede", a.sede);
  form.append("tipo", a.tipo);
  form.append("espacio", a.espacio);
  if (a.que) form.append("que", a.que);
  if (a.proveedor) form.append("proveedor", a.proveedor);
  if (a.nota) form.append("nota", a.nota);
  if (a.foto) form.append("foto", a.foto);
  return client.post<{ id: number }>("/avisos-de-quien-monta", form, { timeout: 90_000 }).then((r) => r.data);
};

export const misAvisos = (sede: string): Promise<AvisoMio[]> =>
  client.get<{ avisos: AvisoMio[] }>("/avisos-de-quien-monta/mios", { params: { sede } }).then((r) => r.data.avisos);

export const avisosPorVer = (sede: string): Promise<AvisosPorVer> =>
  client.get<AvisosPorVer>("/avisos-de-quien-monta", { params: { sede } }).then((r) => r.data);

/** La foto, como un objeto URL (la ruta pide la sesión). */
export const fotoDelAviso = (id: number): Promise<string> =>
  client.get(`/avisos-de-quien-monta/${id}/foto`, { responseType: "blob" }).then((r) => URL.createObjectURL(r.data as Blob));

export const resolverElAviso = (id: number, accion: "descartar" | "sacar_de_venta") =>
  client.post<{ id: number; estado: string; espacio: string }>(`/avisos-de-quien-monta/${id}/resolver`, { accion }).then((r) => r.data);

export const deshacerElAviso = (id: number) =>
  client.post(`/avisos-de-quien-monta/${id}/deshacer`).then((r) => r.data);

/** «A quién ofrecerle espacio»: las ventas por día de cada proveedor, según el ERP. */
export interface TramoDeVentas { desde: string; hasta: string; por_dia: number | null; dias: number }
export interface VentasDelProveedor {
  supplier_id: number;
  nombre: string;
  con_nit: boolean;
  desde: string;
  con: TramoDeVentas | null;
  antes: TramoDeVentas | null;
  anio_anterior: TramoDeVentas | null;
  rinde: boolean;
  sube_pct: number | null;
}
export interface VentasParaOfrecer { sede: string; erp_conectado: boolean; proveedores: VentasDelProveedor[] }

export const ventasParaOfrecer = (sede: string): Promise<VentasParaOfrecer> =>
  client.get<VentasParaOfrecer>("/a-quien-ofrecer/ventas", { params: { sede } }).then((r) => r.data);

/** «Sugerencias de reparto» del Panel de planogramas. */
export interface SugerenciaDeReparto {
  planograma_id: number;
  /** Como se lee: «GON-09·A». */
  nombre?: string;
  fixture_id: string;
  cara: "A" | "B";
  codigo_cara: string;
  productos: number;
  cambian: number;
  mas: { destino_id: number; nombre: string; hoy_pb: number; sugerido_pb: number };
  desde: string;
  hasta: string;
}
export interface SugerenciasDeReparto {
  sede: string;
  erp_conectado: boolean;
  sugerencias: SugerenciaDeReparto[];
  dejadas: SugerenciaDeReparto[];
  a_mano?: boolean;
  desde?: string;
  hasta?: string;
}

export const leerSugerencias = (sede: string): Promise<SugerenciasDeReparto> =>
  client.get<SugerenciasDeReparto>("/planogramas/panel/sugerencias", { params: { sede } }).then((r) => r.data);

export const ahoraNo = (sede: string, planogramaId: number) =>
  client.post("/planogramas/panel/sugerencias/ahora-no", { sede, planograma_id: planogramaId }).then((r) => r.data);

export const deshacerAhoraNo = (sede: string, planogramaId: number) =>
  client.post("/planogramas/panel/sugerencias/ahora-no/deshacer", { sede, planograma_id: planogramaId }).then((r) => r.data);

/** «Sugerir el reparto según ventas» de UNA cara (etapa F9, MAPA §4.2): sólo lee. */
export type QueSeMide = "unidades" | "pesos" | "mezcla";
export interface ProductoDelReparto {
  destino_id: number;
  nombre: string;
  /** Tiene su ID del ERP: lo escrito a mano se queda con lo suyo. */
  con_erp: boolean;
  hoy_pb: number;
  sugerido_pb: number;
  /** Su parte de las ventas de la cara (null: escrito a mano). */
  ventas_pb: number | null;
  /** La regla fija que lo dejó así (ronda 20, decisión 5 A): «nuevo», menos de
   *  13 semanas de ventas, se queda con lo suyo; «minimo», no baja de 1 frente. */
  regla?: "nuevo" | "minimo" | null;
}
export interface SugerenciaDeLaCara {
  sede: string;
  fixture_id: string;
  cara: "A" | "B";
  desde: string;
  hasta: string;
  dias: number;
  semanas: number;
  erp_conectado: boolean;
  /** Sobre qué se sugiere: el borrador si lo hay, si no lo que rige. */
  de: "borrador" | "vigente" | null;
  medir?: QueSeMide;
  productos?: number;
  puntos_para_sugerir?: number;
  reparto: null | {
    productos: ProductoDelReparto[];
    a_mano: boolean;
    /** Lo que se midió de verdad: sin las unidades de todos, en pesos. */
    medido: QueSeMide;
    con_unidades: boolean;
    desde: string;
    hasta: string;
    dias_con_datos: number;
    dias: number;
  };
}

export const leerSugerenciaDeLaCara = (sede: string, fixtureId: string, cara: "A" | "B", medir: QueSeMide = "mezcla"): Promise<SugerenciaDeLaCara> =>
  client.get<SugerenciaDeLaCara>("/planogramas/panel/sugerencias/cara", { params: { sede, fixture_id: fixtureId, cara, medir } }).then((r) => r.data);
