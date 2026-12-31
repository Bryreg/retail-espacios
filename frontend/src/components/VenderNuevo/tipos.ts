import type { ReactNode } from "react";
import type { DateRange } from "../SeasonPicker/SeasonPicker";
import type { UnifiedFixture } from "../../types/fixtures";
import type { ArgsContrato, CaraElegida, ResumenContrato, SemillaContrato } from "../Contrato/Contrato";
import type { CambioDePartes } from "../../utils/partesDelMueble";
import type { FormaDeLaLinea, ParticipacionDeLaCara } from "../../utils/partes";

/** Un espacio que se puede ofrecer en las fechas (de la lista por tipo de hoy,
 *  `porCategoria`). */
export interface EspacioLibre {
  clave: string;
  fixture: UnifiedFixture;
  face: "A" | "B";
  codigo: string;
}

/** Libre sólo una parte de las fechas, o con partes vendidas, o por
 *  participación con algo comprometido. */
export interface EspacioParcial extends EspacioLibre {
  /** El primer día libre (si se libera adentro de las fechas). */
  desde: string | null;
  /** Libre desde el arranque y tomado después: el último día libre. */
  hasta: string | null;
  /** «1 de 3 puertas vendida». */
  porPartes: string | null;
  porParticipacion: boolean;
}

export interface TipoDeVenta {
  cat: string;
  nombre: string;
  tarifa: number | null;
  /** Lo que el plano enciende al elegir el tipo. */
  claves: string[];
  libres: EspacioLibre[];
  parciales: EspacioParcial[];
}

/** Vendido o apartado en TODAS las fechas. */
export interface EspacioTomado extends EspacioLibre {
  /** El primer día en que vuelve a estar libre (ISO), o `null` si no se sabe. */
  libera: string | null;
  apartado: boolean;
}

/** Lo que la pantalla de Contratos de hoy (`DashboardView`) le pasa al Vender
 *  nuevo. Son SUS datos y SUS funciones: el Vender nuevo cambia la forma, no
 *  lo que se cuenta ni cómo se guarda. */
export interface DatosDeVenderNuevo {
  sede: string;
  fixtures: UnifiedFixture[];
  rango: DateRange;
  setRango: (r: DateRange) => void;
  isAdmin: boolean;
  /** El plano de Vender, con los rótulos del dibujo. `sinRotulos`: la miniatura. */
  plano: (o: { presentar: boolean; sinRotulos?: boolean }) => ReactNode;
  linea: ReactNode;
  escalera: ReactNode;
  lectura: ReactNode;
  /** La clave del plano de Vender (la de hoy). */
  leyenda: ReactNode;
  tipos: TipoDeVenta[];
  tomados: EspacioTomado[];
  tipoFijado: string | null;
  setTipoFijado: (cat: string | null) => void;
  soloLibre: boolean;
  setSoloLibre: (v: boolean) => void;
  /** El último mueble que se tocó en el plano. */
  seleccionado: UnifiedFixture | null;
  contrato: {
    espacios: CaraElegida[];
    claves: string[];
    ocupacionDe?: (f: UnifiedFixture, cara: "A" | "B") => ParticipacionDeLaCara | undefined;
    onVenderAsi?: (fixtureId: string, face: "A" | "B", forma: FormaDeLaLinea, cambio: CambioDePartes | null) => Promise<string | null> | void;
    onQuitar: (fixtureId: string, face: "A" | "B", parte?: string) => void;
    onCambiarCara: (fixtureId: string, face: "A" | "B") => void;
    onCambiarParte: (fixtureId: string, face: "A" | "B", parte: string | null) => void;
    onSumarEnTodas?: (tipo: string, parte: string) => void;
    onResaltar: (claves: string[] | null) => void;
    semilla: SemillaContrato | null;
    planoPendiente?: ArgsContrato["planoPendiente"];
    onBorrador: (t: string | null) => void;
    onFechas: (desde: string, hasta: string) => void;
    alGuardarUno: () => void;
    /** Editar el contrato entero (2026-12-31): guardado, vuelve a la ficha con este aviso. */
    alEditarEntero?: (aviso: string) => void;
    /** Quién recibe los avisos de montaje de la sede (sus correos), si se sabe. */
    quienMonta?: string[] | null;
    alTerminar: () => void;
    onVerFicha: (fixtureId: string, face: "A" | "B") => void;
    onDistribuir: (resumen: ResumenContrato, fixtureId: string, cara: "A" | "B") => void;
    /** Lo firmado, al volver de «Distribuir la cara». */
    retomada: ResumenContrato | null;
    onSalirDeEdicion: () => void;
    /** El botón de salir al editar: «Volver a la ficha» si se abrió desde la ficha o el panel (etapa 5 C). */
    rotuloDeSalir?: string;
    /** Vaciar la venta (lo de «Empezar de nuevo»). */
    onCancelar: () => void;
    /** Renovar o editar desde una ficha: volver a ella. */
    onVolver?: () => void;
    rotuloDeVolver: string;
    onPlanilla?: () => void;
  };
}
