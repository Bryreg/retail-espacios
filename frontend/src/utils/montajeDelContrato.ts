import type { MountConfirmation } from "../api/mounts";
import type { AvisosContrato } from "../types";

/**
 * Qué reporte de montaje es el de un contrato (2026-10-05).
 *
 * El reporte se guarda por CÓDIGO de espacio, no por contrato —no hay columna
 * para el contrato, y a las tablas viejas no se les agregan columnas—. El
 * tablero tomaba el último reporte de cada código sin mirar fechas, así que
 * cuando un espacio pasaba de un contrato a otro, el «montado» del anterior
 * sacaba al nuevo de la lista de pendientes y lo pintaba montado sin ninguna
 * prueba: justo el contrato que se está cobrando sin que nadie haya ido.
 *
 * La regla es la del enlace firmado (`routers/montaje.py::_se_confirma_desde`):
 * un reporte cuenta para un contrato si se hizo **desde la víspera de su
 * arranque**, hora de Colombia —el día en que se desarma lo anterior y se arma
 * esto—. `probar-montajes.mjs` vigila que las dos puntas digan lo mismo.
 */

/** Los reportes de cada código, el más reciente primero (el backend ya los
 *  manda en ese orden; se respeta tal cual). */
export function reportesPorCodigo(
  list: MountConfirmation[],
): Record<string, MountConfirmation[]> {
  const out: Record<string, MountConfirmation[]> = {};
  for (const m of list) (out[m.space_code] ??= []).push(m);
  return out;
}

/** Desde qué instante (ms UTC) cuenta un reporte para el contrato que arranca
 *  el `desde` (`AAAA-MM-DD`): la medianoche de Colombia (UTC−5 fijo, sin
 *  horario de verano) de la víspera. Sin fecha, null: cuenta cualquiera.
 *
 *  Se arma a mano y no con `new Date("AAAA-MM-DD")`, que toma medianoche UTC y
 *  en Colombia cae el día anterior. */
export function cuentaDesde(desde: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(desde ?? "");
  if (!m) return null;
  // Medianoche de Colombia son las 05:00 UTC; la víspera, un día antes.
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1, 5, 0, 0);
}

/** El instante de un reporte, en ms UTC. Postgres manda la hora con huso;
 *  SQLite, sin él —lo guardado es UTC—, y `Date.parse` la tomaría como hora
 *  local, cinco horas corrida. */
export function instanteDe(m: MountConfirmation): number {
  const t = (m.confirmado_en ?? "").trim();
  if (!t) return NaN;
  return Date.parse(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(t) ? t : `${t}Z`);
}

/** El último reporte de `code` que cuenta para el contrato que arranca el
 *  `desde`. Sin fecha —un espacio libre—, el último a secas. */
export function reporteDelContrato(
  porCodigo: Record<string, MountConfirmation[]>,
  code: string,
  desde: string | null | undefined,
): MountConfirmation | undefined {
  const lista = porCodigo[code];
  if (!lista?.length) return undefined;
  const corte = cuentaDesde(desde);
  if (corte === null) return lista[0];
  return lista.find((m) => instanteDe(m) >= corte);
}

/** Lo que el enlace de montaje dice de un reporte que ya se hizo.
 *
 *  «La foto quedó guardada como prueba» sólo con la foto de verdad: un reporte
 *  «montado» puede quedar sin ella porque la limpieza la borró al terminar el
 *  contrato sin renovación (`services/fotos_vencidas.py`) o porque un admin la
 *  borró para que la repitan, con el contrato en curso. Por eso el texto sin
 *  foto no dice la causa: decir «se borra cuando el contrato termina» con el
 *  contrato vigente sería mentirle a quien la tiene que volver a sacar. */
export function textoDelReporte(
  reporte: Pick<MountConfirmation, "estado" | "file_id">,
): string {
  if (reporte.estado !== "montado") return "Quedó registrado el motivo para que se pueda reclamar.";
  return reporte.file_id
    ? "La foto quedó guardada como prueba de que la exhibición está armada."
    : "Quedó registrado como montado. La foto ya no está guardada.";
}

/** El prefijo que el servidor le pone al nombre de la foto de un montaje
 *  (`MOUNT_FILE_PREFIX` de `routers/mounts.py`): `montaje--<código>--<foto>`. */
export const PREFIJO_FOTO_DE_MONTAJE = "montaje--";

/** «Archivos del contrato» de la ficha, sin las fotos de montaje (2026-11-20).
 *  La foto se cuelga del mismo espacio que los documentos y salía en la lista
 *  como «montaje--CENTRO-PUN-01--montaje.jpg», como si fuera un papel del
 *  contrato. No lo es: se ve en Montajes y en el registro del montaje. */
export function archivosDelContrato<T extends { filename: string }>(archivos: readonly T[]): T[] {
  return archivos.filter((a) => !(a.filename || "").startsWith(PREFIJO_FOTO_DE_MONTAJE));
}

/** La planometría y el aviso de montaje de un contrato recién guardado, como
 *  los dice «Contrato guardado» (2026-11-22).
 *
 *  Una renovación de cara entera o de parte hereda la planometría del contrato
 *  al que sigue (`montajes_pendientes.heredar_planometria`) y su aviso de
 *  montaje sale al guardar: ese contrato no está en `montaje_pendiente`. La
 *  pantalla listaba «Montaje» entre los avisos que salieron y, debajo, seguía
 *  diciendo «La planometría se carga en Indicadores…» y «Aviso de montaje ·
 *  Sale a quien monta cuando el espacio tenga su planometría…» sin marcar.
 *
 *  `null`: el servidor no dijo qué espera (sin `avisos` o sin
 *  `montaje_pendiente`), y se dice lo de siempre. Si no, `planometria`:
 *  «todos» la tienen (nada espera), «algunos» (salió el aviso y algo espera) o
 *  «ninguno»; `aviso`: el texto del paso «Aviso de montaje» y si ya pasó. */
export interface MontajeAlGuardar {
  planometria: "todos" | "algunos" | "ninguno";
  /** El paso «Aviso de montaje» de «Qué pasa ahora». */
  aviso: { hecho: boolean; texto: string };
  /** La nota de dónde se carga la planometría; `null`: no hay nada que cargar. */
  nota: string | null;
}

/** Por qué no salió ningún correo desde la sede de ejemplo, dicho igual en
 *  todas las pantallas (Vender, la planilla, las reservas, la planometría). */
export const LA_SEDE_DE_EJEMPLO_NO_AVISA = "la sede de ejemplo no manda correos";
/** Y lo que pasa en las sedes de verdad, para quien está probando. */
export const EN_TUS_SEDES_SI_AVISA = "En tus sedes, los avisos salen a los contactos que tengas cargados.";

export const NOTA_DE_LA_PLANOMETRIA = "La planometría se carga en Indicadores, en la ficha del espacio.";
export const AVISO_DE_MONTAJE_QUE_ESPERA =
  "Sale a quien monta cuando el espacio tenga su planometría (se carga en la ficha del espacio).";

export function montajeAlGuardar(avisos: AvisosContrato | null | undefined): MontajeAlGuardar | null {
  if (!avisos || !Array.isArray(avisos.montaje_pendiente)) return null;
  const espera = avisos.montaje_pendiente.length > 0;
  const salio = avisos.smtp_listo && avisos.montaje.length > 0;
  if (!espera) {
    return {
      planometria: "todos",
      nota: null,
      aviso: salio
        ? { hecho: true, texto: "Enviado a quien monta: la planometría vino del contrato anterior." }
        : {
          hecho: false,
          texto: avisos.sede_de_ejemplo
            ? `No sale: ${LA_SEDE_DE_EJEMPLO_NO_AVISA}. La planometría ya está: vino del contrato anterior.`
            : !avisos.smtp_listo
            ? "No salió: el correo no está configurado. La planometría ya está: vino del contrato anterior."
            : "No salió: no hay mercaderista cargado para esta sede. La planometría ya está: vino del contrato anterior.",
        },
    };
  }
  if (salio) {
    return {
      planometria: "algunos",
      nota: "Lo renovado ya tiene la planometría del contrato anterior; la de lo demás se carga en Indicadores, en la ficha del espacio.",
      aviso: {
        hecho: true,
        texto: "Enviado a quien monta por lo que ya tiene planometría; lo demás sale cuando tenga la suya (se carga en la ficha del espacio).",
      },
    };
  }
  return { planometria: "ninguno", nota: NOTA_DE_LA_PLANOMETRIA, aviso: { hecho: false, texto: AVISO_DE_MONTAJE_QUE_ESPERA } };
}
