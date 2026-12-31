/**
 * «Datos por corregir» del Panel de ventas (etapa 5 D; MAPA §3.7 y ronda 16,
 * dibujos 01 a 04): cada dato que no cuadra, en una fila, con lo que pasa y el
 * botón que lo resuelve.
 *
 * Los casos son los de siempre, los mismos que Pendientes › Corregir: los
 * calcula `DashboardView` como siempre (`utils/auditoriaDesfase.ts`, la
 * importación del plano, `usePrecioSinForma`, el resumen de las
 * participaciones, los montajes). Esto sólo los pone en palabras, en el orden
 * del dibujo. «Bajo tarifa» no va: en el panel es un chip de la tabla.
 *
 * Puro, sin React: lo corre `scripts/probar-paneles.mjs`.
 */
import { fecha, pesos, plural } from "./ventas";
import { listaY } from "./ficha";

/** Un botón de una fila: lo que dice y qué hace (`accion`). Con
 *  `deshabilitado`, el porqué. */
export interface BotonDelCaso {
  texto: string;
  accion: string;
  pri?: boolean;
  /** Abre un diálogo (lleva «…» o pregunta antes). */
  dialogo?: boolean;
  deshabilitado?: string;
}

/** Una fila de «Datos por corregir» (genérica: la usa también el Panel de planogramas). */
export interface CasoPorCorregir {
  clave: string;
  tipo: string;
  linea: string;
  botones: BotonDelCaso[];
  /** Lo que necesita la acción (un código, un contrato…). */
  datos?: Record<string, unknown>;
}

export interface EntradaDeCorregir {
  sede: string;
  hoy: string;
  /** «Contrato sin mueble en el plano» (`auditoriaDesfase`): `codigo` como se lee. */
  sinMueble: { espacio: string; codigo: string; proveedor: string; hasta: string }[];
  /** «Contrato que sólo vive en el plano»: lo que se puede pasar y lo que no (con su motivo). */
  soloEnElPlano: { espacio: string; codigo: string; proveedor: string; desde: string; hasta: string; motivo?: string }[];
  /** «¿Al mes o el total?»: los contratos cargados antes (una fila para todos). */
  precioSinForma: { leaseId: number; valor: number }[];
  /** «Contrato de participación sin término». `cara`: el código de la cara que se ve tomada. */
  sinTermino: { espacio: string; codigo: string; leaseId: number | null; proveedor: string | null; desde: string; hasta: string; cara: string }[];
  /** «Ocupado sin contrato»: el «Ocupado» puesto a mano en el plano viejo
   *  (`residuo` de la importación). `sede`, la del plano que lo tiene; sin ella
   *  (un caso que no sale del plano), «Dejarla libre» no puede borrarlo. */
  ocupadoSinContrato: { espacio: string; codigo: string; sede?: string }[];
  reservadoAMano: { espacio: string; codigo: string }[];
  /** «Participación sin mueble»: la cara, lo vivo y hasta cuándo. */
  participacionSinMueble: { clave: string; codigo: string; enElPlano: boolean; vivas: number; hasta: string; proveedores: string[]; leaseIds: number[]; fixtureId: string | null }[];
  conProblemas: { clave: string; codigo: string; problemas: number; fixtureId: string | null; cara: "A" | "B" }[];
  paraRevisar: { clave: string; codigo: string; fixtureId: string | null; cara: "A" | "B" }[];
  /** «Montaje sin reporte»: contratos que arrancaron hace más de 30 días sin que nadie mandara la foto. */
  montajesViejos: { espacio: string; codigo: string; proveedor: string; desde: string; leaseId: number | null;
    /** A quien monta todavía no le llegó el armado (falta el dibujo o ubicarla): no hay foto que pedirle. */
    sinArmado?: boolean }[];
  /** Quién recibe los avisos de montaje (correos); null mientras se pregunta. */
  quienMonta: string[] | null;
  /** Ronda 17 [C-8]: «El plano no coincide con la tienda», lo que avisó quien
   *  monta (sin correo). `cuando`: «hoy» o «el 11 dic 2026». */
  planoNoCoincide?: { id: number; codigo: string; que: string; autor: string | null; cuando: string; nota: string | null }[];
}

/** «Pedirle la foto a …»: a quien monta, por su correo (U2), o «quien monta». */
const aQuienMonta = (q: string[] | null) => (q && q.length === 1 ? q[0] : "quien monta");

/** Los casos, en el orden del dibujo (ronda 16, 01). */
export function casosDeVentas(e: EntradaDeCorregir): CasoPorCorregir[] {
  const casos: CasoPorCorregir[] = [];
  const sinAQuien = e.quienMonta !== null && e.quienMonta.length === 0;
  const motivoSinAQuien = `Nadie recibe los avisos de montaje de ${e.sede}: elige quién los recibe en Configuración › Equipo.`;

  // Ronda 17 [C-8]: lo que avisó quien monta va arriba.
  for (const x of e.planoNoCoincide ?? []) {
    casos.push({
      clave: `pn-${x.id}`, tipo: "El plano no coincide con la tienda",
      linea: `${x.autor || "Quien monta"} avisó ${x.cuando}: «${x.nota || x.que}» (cerca de ${x.codigo}).`,
      botones: [
        { texto: "Abrir Diseñar el plano", accion: "abrir-diseno", pri: true },
        { texto: "Descartar", accion: "descartar-aviso" },
      ],
      datos: { aviso: x.id, codigo: x.codigo, autor: x.autor },
    });
  }
  for (const x of e.sinMueble) {
    casos.push({
      clave: `fa-${x.espacio}`, tipo: "Contrato sin mueble en el plano",
      linea: `${x.codigo}, ${x.proveedor || "sin proveedor"}${x.hasta ? `, hasta el ${fecha(x.hasta)}` : ""}: la base lo tiene y ningún plano lo dibuja.`,
      botones: [
        { texto: "Ubicarlo en el plano", accion: "ubicar-en-el-plano" },
        { texto: "Cancelar el contrato de la base", accion: "cancelar-de-la-base", dialogo: true },
      ],
      datos: { espacio: x.espacio, codigo: x.codigo },
    });
  }
  for (const x of e.soloEnElPlano) {
    const cuando = x.desde && x.hasta ? `, del ${fecha(x.desde)} al ${fecha(x.hasta)}` : "";
    casos.push({
      clave: `ip-${x.espacio}`, tipo: "Contrato que solo vive en el plano",
      linea: x.motivo
        ? `${x.codigo}, ${x.proveedor || "sin proveedor"}${cuando}: el plano lo dibuja y la base no lo tiene. No se puede pasar: ${x.motivo}.`
        : `${x.codigo}, ${x.proveedor}${cuando}: el plano lo dibuja y la base no lo tiene.`,
      botones: x.motivo
        ? [{ texto: "Corregirlo en el plano", accion: "abrir-diseno" }]
        : [{ texto: "Pasarlo a la base", accion: "pasar-a-la-base", pri: true }],
      datos: { espacio: x.espacio, codigo: x.codigo },
    });
  }
  if (e.precioSinForma.length > 0) {
    const valores = [...new Set(e.precioSinForma.map((c) => c.valor))].sort((a, b) => b - a);
    const dicen = valores.length === 1 ? `«${pesos(valores[0])}»` : listaY(valores.slice(0, 3).map((v) => `«${pesos(v)}»`)) + (valores.length > 3 ? " y otros" : "");
    const n = e.precioSinForma.length;
    casos.push({
      clave: "precio-sin-forma", tipo: "Contratos cargados antes: ¿el valor es al mes o el total?",
      linea: `${plural(n, "contrato de la planilla vieja dice", "contratos de la planilla vieja dicen")} ${dicen} sin decir si es al mes o por todo el periodo.`,
      botones: [
        { texto: "Es al mes", accion: "es-al-mes", pri: true },
        { texto: "Es el total", accion: "es-el-total" },
      ],
      datos: { contratos: e.precioSinForma },
    });
  }
  for (const x of e.sinTermino) {
    const sinContrato = x.leaseId === null ? "No se encontró su contrato: recarga la página." : undefined;
    casos.push({
      clave: `st-${x.espacio}-${x.desde}`, tipo: "Contrato de participación sin término",
      linea: `${x.codigo}${x.proveedor ? `, ${x.proveedor}` : ""}, del ${fecha(x.desde)} al ${fecha(x.hasta)}: no dice qué % de la cara le toca, así que cuenta como la cara entera hasta que se aclare. Por eso la ${x.cara} se ve tomada.`,
      botones: [
        { texto: "Ponerle su %…", accion: "ponerle-su-pct", pri: true, dialogo: true, deshabilitado: sinContrato },
        { texto: "Es la cara entera", accion: "es-la-cara-entera", deshabilitado: sinContrato },
      ],
      datos: { leaseId: x.leaseId, codigo: x.codigo, proveedor: x.proveedor, desde: x.desde, hasta: x.hasta, cara: x.cara },
    });
  }
  for (const x of e.ocupadoSinContrato) {
    casos.push({
      clave: `nc-${x.espacio}`, tipo: "Ocupado sin contrato",
      linea: `${x.codigo}: el plano la muestra ocupada y no tiene contrato ni apartado.`,
      botones: [
        { texto: "Registrar su contrato", accion: "registrar-su-contrato" },
        { texto: "Dejarla libre", accion: "dejarla-libre", deshabilitado: x.sede ? undefined : DEJARLA_LIBRE_SIN_PLANO },
      ],
      datos: { espacio: x.espacio, codigo: x.codigo, sede: x.sede },
    });
  }
  for (const x of e.reservadoAMano) {
    casos.push({
      clave: `ra-${x.espacio}`, tipo: "Marcado reservado a mano",
      linea: `${x.codigo}: alguien la marcó «reservada» a mano, sin proveedor ni fecha. Así no se suelta nunca.`,
      botones: [
        { texto: "Apartarla de verdad", accion: "apartarla-de-verdad" },
        { texto: "Liberarla", accion: "liberarla" },
      ],
      datos: { espacio: x.espacio, codigo: x.codigo },
    });
  }
  for (const x of e.participacionSinMueble) {
    const de = x.proveedores.length ? ` de ${listaY(x.proveedores)}` : "";
    const vivas = `${plural(x.vivas, "participación viva", "participaciones vivas")}${de} hasta el ${fecha(x.hasta)}`;
    const sinContrato = x.leaseIds.length === 0 ? "No tiene un contrato vivo que terminar: lo que queda son apartados, que se sueltan solos." : undefined;
    casos.push({
      clave: `sm-${x.clave}`, tipo: "Participación sin mueble",
      linea: x.enElPlano
        ? `${x.codigo}: en Diseñar el plano ya no se vende por partes y tiene ${vivas}.`
        : `${x.codigo}: el mueble ya no está en el plano y tiene ${vivas}.`,
      botones: [
        { texto: "Volver a venderla por partes", accion: "venderla-por-partes" },
        { texto: "Terminar lo que queda…", accion: "terminar-lo-que-queda", dialogo: true, deshabilitado: sinContrato },
      ],
      datos: { codigo: x.codigo, leaseIds: x.leaseIds, fixtureId: x.fixtureId, proveedores: x.proveedores },
    });
  }
  for (const x of e.conProblemas) {
    casos.push({
      clave: `cp-${x.clave}`, tipo: "Distribución con problemas",
      linea: `${x.codigo}: ${plural(x.problemas, "problema", "problemas")} en cómo se reparte la cara (un tramo fuera de la cara, encimado con otro o más grande de lo que se vendió).`,
      botones: [{ texto: "Arreglarla en la cara", accion: "abrir-la-cara", deshabilitado: x.fixtureId ? undefined : "El mueble ya no está en el plano." }],
      datos: { fixtureId: x.fixtureId, cara: x.cara },
    });
  }
  for (const x of e.paraRevisar) {
    casos.push({
      clave: `pr-${x.clave}`, tipo: "Distribución para revisar",
      linea: `${x.codigo}: el mueble cambió desde que se confirmó cómo se reparte.`,
      // Ronda 19 (decisión 3 del dueño): sin «Sigue bien así». La cara se
      // confirma mirándola, con el mueble de hoy.
      botones: [
        { texto: "Revisar la cara", accion: "abrir-la-cara", deshabilitado: x.fixtureId ? undefined : "El mueble ya no está en el plano." },
      ],
      datos: { fixtureId: x.fixtureId, cara: x.cara },
    });
  }
  for (const x of e.montajesViejos) {
    casos.push({
      clave: `mv-${x.espacio}`, tipo: "Montaje sin reporte",
      linea: `${x.codigo}${x.proveedor ? `, ${x.proveedor}` : ""}: arrancó el ${fecha(x.desde)} y nadie mandó nunca la foto del armado.`,
      botones: [
        // Ronda 19 (decisión 1 del dueño): «Subir la foto tú», el de «Revisar el
        // armado». Sin foto no se marca armada: la foto es la prueba.
        { texto: "Subir la foto tú", accion: "subir-la-foto-tu", pri: true, dialogo: true },
        { texto: `Pedirle la foto a ${aQuienMonta(e.quienMonta)}`, accion: "pedirle-la-foto",
          deshabilitado: sinAQuien ? motivoSinAQuien : x.leaseId === null ? "No se encontró su contrato: recarga la página."
            : x.sinArmado ? "A quien monta todavía no le llegó este armado: falta el dibujo. Súbelo desde el panel." : undefined },
      ],
      datos: { espacio: x.espacio, codigo: x.codigo, leaseId: x.leaseId, proveedor: x.proveedor, desde: x.desde },
    });
  }
  return casos;
}

/** «Dejarla libre» borra la marca «Ocupado» del plano que la tiene (ronda 19).
 *  Una cara que la muestra ocupada sin que el plano la marque no tiene qué borrar. */
export const DEJARLA_LIBRE_SIN_PLANO = "No hay una marca del plano que borrar: recarga la página.";

/** «10 casos en EJEMPLO» (o «Ningún caso»). */
export function subtituloDeCorregir(n: number, sede: string): string {
  return `${n ? plural(n, "caso", "casos") : "Ningún caso"} en ${sede}`;
}

/** El % que se escribe («30», «12,5») en centésimas (3000, 1250), o null. */
export function puntosDelPct(texto: string): number | null {
  const t = texto.trim().replace(/\s*%$/, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const pb = Math.round(Number(t) * 100);
  return pb >= 1 && pb <= 10_000 ? pb : null;
}
