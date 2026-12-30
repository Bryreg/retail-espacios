import client from "./client";
import type { AvisoDeMontaje } from "./guia";
import type { EstadoDeMontaje } from "./planogramas";
import type { RevisionDeMontaje } from "./supervision";

/**
 * Lo que el Panel de planogramas (etapa 5 E del rediseño) le pide al servidor
 * (`backend/app/routers/panel_de_planogramas.py`). Todo es de administración,
 * sin plata, y nada cambia la base (`backend/tests/test_panel_de_planogramas.py`).
 * «Armado bien» y «Hay que corregir» son la revisión de siempre
 * (`api/supervision.ts › revisarMontaje`).
 */

/** La etapa de una cara, como la del dibujo (`ETAPAS_P`). */
export type EtapaDeLaCara = "sin" | "borrador" | "publicado" | "armar" | "nosepudo" | "revisar" | "bien" | "corregir";

/** Una cara que lleva planograma (las de los muebles que no se venden y
 *  cualquiera que ya tenga uno). */
export interface CaraDelPanelApi {
  fixture_id: string;
  cara: "A" | "B";
  /** 1 o 2: si el mueble tiene cara B. */
  caras: number;
  /** El código del mueble, sin la sede: «GON-09». */
  codigo: string;
  /** El código completo de la cara: «EJEMPLO-GON-09-B» (el de la bitácora). */
  codigo_cara: string;
  /** El nombre del mueble en el plano: «Góndola de la casa». */
  tipo: string | null;
  tipo_de_mueble: string | null;
  comercializable: boolean;
  etapa: EtapaDeLaCara;
  montaje: EstadoDeMontaje | null;
  /** La versión de la que se habla: la que rige o, si no, la que va a regir. */
  version: { id: number; numero: number; rige_desde: string; estado: "vigente" | "programada" } | null;
  programada: { id: number; numero: number; rige_desde: string } | null;
  borrador: boolean;
  borrador_en: string | null;
  productos: number;
  destinos: string[];
  /** La columna «Desde»: el día del borrador, o el que rige. */
  desde: string | null;
  /** Desde cuándo espera el armado (o la corrección). */
  espera_desde: string | null;
  aviso: AvisoDeMontaje | null;
  revision: RevisionDeMontaje | null;
  /** Las fotos nuevas, la más nueva primero (sólo con «Foto por revisar»). */
  fotos: number[];
}

export interface DatosDelPanelDePlanogramas {
  sede: string;
  hoy: string;
  caras: CaraDelPanelApi[];
  /** Quién recibe los avisos de montaje de la sede (sus correos). */
  quien_monta: string[];
  sede_de_ejemplo: boolean;
  datos_por_corregir: number;
}

export const leerElPanel = (sede: string): Promise<DatosDelPanelDePlanogramas> =>
  client.get<DatosDelPanelDePlanogramas>("/planogramas/panel", { params: { sede } }).then((r) => r.data);

export interface Avisado { a: string[]; sede_de_ejemplo: boolean; smtp_listo: boolean }

/** «Recordarle a …»: la guía otra vez, sólo a quien monta. Avisa: no se deshace. */
export const recordarLaGuia = (versionId: number): Promise<Avisado> =>
  client.post<Avisado>("/planogramas/panel/recordar", { version_id: versionId }).then((r) => r.data);

/** «Volver a mandarlo a armar» de lo que no se pudo armar. Avisa: no se deshace. */
export const volverAMandarlaAArmar = (versionId: number): Promise<Avisado> =>
  client.post<Avisado>("/planogramas/panel/rearmar", { version_id: versionId }).then((r) => r.data);

/** El «Deshacer» de «Armado bien» (10 minutos). */
export const deshacerArmadoBien = (versionId: number): Promise<void> =>
  client.post("/planogramas/panel/deshacer-revision", { version_id: versionId }).then(() => undefined);

// ─── Datos por corregir (§5.2) ────────────────────────────────────────────────

export interface ProductoQueElErpYaNoTrae {
  id: string;
  caso: "producto_del_erp";
  producto: string;
  codigo_externo: string;
  destino_id: number;
  fixture_id: string;
  cara: "A" | "B";
  caras: number;
  codigo: string;
  codigo_cara: string;
  /** Hace cuántos días el ERP lo dio de baja. */
  dias: number | null;
  en_borrador: boolean;
  publicado: boolean;
}

export interface CaraQueYaNoLleva {
  id: string;
  caso: "cara_sin_planograma";
  planograma_id: number;
  /** El mueble se borró, perdió su cara B, o su tipo ya no tiene una cara para
   *  planificar; o alguien le quitó la marca «Lleva planograma» (`desmarcada`, ronda 19). */
  motivo: "sin_mueble" | "sin_cara_b" | "sin_superficie" | "desmarcada";
  /** El mueble en el plano (para «Volver a marcarla»); null si se borró. */
  fixture_id?: string | null;
  codigo: string;
  codigo_cara: string | null;
  tipo: string | null;
  versiones: number[];
}

export type CasoPorCorregir = ProductoQueElErpYaNoTrae | CaraQueYaNoLleva;

export interface PorCorregir { sede: string; erp_conectado: boolean; casos: CasoPorCorregir[] }

export const leerLoQueHayQueCorregir = (sede: string): Promise<PorCorregir> =>
  client.get<PorCorregir>("/planogramas/panel/corregir", { params: { sede } }).then((r) => r.data);

const producto = (sede: string, c: ProductoQueElErpYaNoTrae) => ({ sede, fixture_id: c.fixture_id, cara: c.cara, destino_id: c.destino_id });

export const quitarloDelBorrador = (sede: string, c: ProductoQueElErpYaNoTrae): Promise<{ borrador_nuevo: boolean }> =>
  client.post<{ borrador_nuevo: boolean }>("/planogramas/panel/corregir/quitar", producto(sede, c)).then((r) => r.data);
export const dejarlo = (sede: string, c: ProductoQueElErpYaNoTrae): Promise<void> =>
  client.post("/planogramas/panel/corregir/dejar", producto(sede, c)).then(() => undefined);
export const retirarElPlanograma = (sede: string, c: CaraQueYaNoLleva): Promise<{ versiones: number[] }> =>
  client.post<{ versiones: number[] }>("/planogramas/panel/corregir/retirar", { sede, planograma_id: c.planograma_id }).then((r) => r.data);

/** Los «Deshacer» de «Datos por corregir»: con lo que dice la línea de «Hecho
 *  hoy» (el código completo de la cara y, si es un producto, su código del ERP). */
export type QueSeDeshace = "quitar" | "dejar" | "retirar";
export const deshacerLoCorregido = (que: QueSeDeshace, sede: string, codigoCara: string, codigoExterno?: string | null): Promise<void> =>
  client.post(`/planogramas/panel/corregir/${que}/deshacer`, {
    sede, codigo_cara: codigoCara, ...(codigoExterno ? { codigo_externo: codigoExterno } : {}),
  }).then(() => undefined);
