/**
 * Las cuentas de Indicadores (rediseño UX 2026-10, etapa 5), sin React.
 * `probar-armazon` las corre sin navegador.
 *
 * Cada cifra de la pantalla sale de acá con su fórmula escrita al lado, y el
 * diccionario (`METRICAS`) dice esa misma fórmula con palabras: el «?» de cada
 * tarjeta y la pestaña «Diccionario» leen lo mismo.
 *
 * Las fechas van como `YYYY-MM-DD` y la plata, entera.
 */
import { filtroDeLaFila, type EstadoDeMontaje as EstadoDeLaLista } from "./montajes";

export type EstadoContraMeta = "ok" | "bajo" | "muy_bajo";

/** Cómo está un porcentaje contra su meta: en la meta o arriba, ámbar por
 *  debajo, y rojo diez puntos por debajo (90 → 80; 95 → 85), como se propuso
 *  en el dibujo. Siempre se dice con texto, nunca sólo con el color. */
export function contraLaMeta(valor: number, meta: number): EstadoContraMeta {
  if (valor >= meta) return "ok";
  return valor >= meta - 10 ? "bajo" : "muy_bajo";
}

export function textoContraLaMeta(valor: number, meta: number): string {
  const e = contraLaMeta(valor, meta);
  return e === "ok" ? `En la meta de ${meta} %` : `Bajo la meta de ${meta} %`;
}

/** Canon ÷ tarifa: lo que se cobra al mes contra lo que diría la tarifa de
 *  referencia de esos mismos espacios. Sólo cuentan las filas con tarifa (sin
 *  tarifa no hay contra qué comparar), y se dice cuántas quedaron afuera. */
export function canonContraTarifa(filas: readonly { alMes: number; tarifa: number }[]): {
  pct: number | null; canon: number; tarifa: number; contadas: number; sinTarifa: number;
} {
  let canon = 0, tarifa = 0, contadas = 0, sinTarifa = 0;
  for (const f of filas) {
    if (!(f.tarifa > 0)) { sinTarifa++; continue; }
    canon += f.alMes;
    tarifa += f.tarifa;
    contadas++;
  }
  return { pct: tarifa > 0 ? Math.round((canon / tarifa) * 100) : null, canon, tarifa, contadas, sinTarifa };
}

/** Días de `a` a `b` (b − a): positivo si b es después. */
export function diasHasta(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

export interface PuntoQueVence { codigo: string; dias: number; alMes: number; renovado: boolean }

/** Lo que vence en los próximos `dias` días (90): cada contrato como un punto
 *  sobre el eje de días, y el canon al mes que se cae sin renovar (sin un
 *  contrato siguiente firmado). */
export function venceEn(filas: readonly { codigo: string; hasta: string; alMes: number; renovado: boolean }[],
  hoy: string, dias = 90): { puntos: PuntoQueVence[]; sinRenovar: number; total: number } {
  const puntos = filas
    .map((f) => ({ codigo: f.codigo, dias: diasHasta(hoy, f.hasta), alMes: f.alMes, renovado: f.renovado }))
    .filter((p) => p.dias >= 0 && p.dias <= dias)
    .sort((a, b) => a.dias - b.dias || a.codigo.localeCompare(b.codigo));
  return {
    puntos,
    sinRenovar: puntos.filter((p) => !p.renovado).reduce((t, p) => t + p.alMes, 0),
    total: puntos.reduce((t, p) => t + p.alMes, 0),
  };
}

export type EstadoDeMontaje = "verificado" | "sin_verificar" | "sin_montar" | "no_realizado";

/** Montajes del mes: los contratos que empiezan en el mes de `hoy`, y cuántos
 *  están en la tienda (montados, verificados o no) por estado. */
export function montajesDelMes(contratos: readonly { desde: string; estado: EstadoDeMontaje }[], hoy: string) {
  const mes = hoy.slice(0, 7);
  const delMes = contratos.filter((c) => c.desde.slice(0, 7) === mes);
  const n: Record<EstadoDeMontaje, number> = { verificado: 0, sin_verificar: 0, sin_montar: 0, no_realizado: 0 };
  for (const c of delMes) n[c.estado]++;
  return { total: delMes.length, enLaTienda: n.verificado + n.sin_verificar, porEstado: n };
}

/** Un montaje para la cuenta de «por resolver»: su estado con las palabras de
 *  Montajes (`utils/montajes.ts`) y desde cuándo corre (el contrato, desde su
 *  inicio; el planograma, desde que rige). */
export interface MontajeQueCuenta { estado: EstadoDeLaLista; desde: string | null }

/** Montajes por resolver: UNA cuenta para el Inicio y para todo lo que diga
 *  «sin montar» fuera de Montajes, con la regla de Montajes
 *  (`filtroDeLaFila`, `utils/montajes.ts`): «Sin montar» es lo que nadie
 *  reportó montado y ya corre o empieza en 7 días o menos —sin ventana hacia
 *  atrás: un contrato de hace dos meses sin reporte sigue sin montar—; «no
 *  se pudo», lo que se reportó que no se pudo; «hay que corregir», lo que se
 *  montó y quien verificó dijo que no coincide. Lo que empieza más adelante
 *  está en «Más adelante» de Montajes: no está por resolver. */
export function montajesPorResolver(montajes: readonly MontajeQueCuenta[], hoy: string): { sinMontar: number; noRealizado: number; corregir: number; total: number } {
  let sinMontar = 0, noRealizado = 0, corregir = 0;
  for (const m of montajes) {
    const f = filtroDeLaFila(m.estado, m.desde, hoy);
    if (f === "no_realizado") noRealizado++;
    else if (f === "corregir") corregir++;
    else if (f === "sin_montar") sinMontar++;
  }
  return { sinMontar, noRealizado, corregir, total: sinMontar + noRealizado + corregir };
}

/** «Ver los 24 en Pendientes ›», y con uno «Ver 1 en Pendientes ›» (decía
 *  «Ver los 1»). */
export function verEnPendientes(n: number): string {
  return n === 1 ? "Ver 1 en Pendientes ›" : `Ver los ${n} en Pendientes ›`;
}

/** Los disponibles hoy con los días que llevan sin contrato (desde el día
 *  después del último que terminó); `null` si nunca tuvieron uno. */
export function diasSinContrato(codigos: readonly string[], ultimoFin: Record<string, string>, hoy: string) {
  return codigos
    .map((codigo) => {
      const fin = ultimoFin[codigo.toUpperCase()];
      return { codigo, dias: fin ? Math.max(0, diasHasta(fin, hoy)) : null };
    })
    .sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1) || a.codigo.localeCompare(b.codigo));
}

/** El último valor de una serie contra el anterior. */
export function variacion(serie: readonly number[]): { actual: number; anterior: number | null; pct: number | null } {
  const actual = serie[serie.length - 1] ?? 0;
  const anterior = serie.length > 1 ? serie[serie.length - 2] : null;
  const pct = anterior && anterior > 0 ? Math.round(((actual - anterior) / anterior) * 1000) / 10 : null;
  return { actual, anterior, pct };
}

/** Plata entera, con puntos de mil: «$ 9.939.500». */
export function pesos(n: number): string {
  return "$ " + Math.round(n).toLocaleString("es-CO");
}

/** Una tabla a CSV para Excel en español: `;` entre columnas, comillas donde
 *  hace falta y BOM para que lea bien las tildes. */
export function aCsv(columnas: readonly string[], filas: readonly (readonly (string | number | null | undefined)[])[]): string {
  const celda = (v: string | number | null | undefined) => {
    const t = v === null || v === undefined ? "" : String(v);
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return "﻿" + [columnas, ...filas].map((f) => f.map(celda).join(";")).join("\r\n") + "\r\n";
}

/** Una fecha `AAAA-MM-DD` para Excel en español: «01/12/2026». Lo que no es
 *  una fecha queda como vino (vacío, sin fecha). */
export function fechaParaCsv(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? "").trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso ?? "");
}

/** La fase de un contrato con palabras de persona, para el CSV (decía
 *  «vigente» en minúscula, la clave interna). */
export function faseParaCsv(fase: string): string {
  return fase === "vigente" ? "Vigente" : fase === "pendiente" ? "Firmado, por empezar"
    : fase === "vencido" ? "Vencido" : fase === "sin_contrato" ? "Sin contrato" : fase;
}

/** Bajar un CSV con ese nombre (en el navegador). */
export function bajarCsv(nombre: string, contenido: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface Metrica {
  id: string;
  nombre: string;
  formula: string;
  periodo: string;
  comparacion: string;
  umbral: string;
  origen: string;
  /** Lleva plata: el trabajador no la ve. */
  plata: boolean;
  /** Lo que lee quien no administra de una métrica sin plata cuya fórmula
   *  nombra la tarifa o el ingreso (2026-11-22). */
  formulaSinPlata?: string;
  origenSinPlata?: string;
}

/** El diccionario de métricas: la definición exacta de cada cifra. */
export const METRICAS: readonly Metrica[] = [
  { id: "canon", nombre: "Canon mensual contratado", plata: true,
    formula: "Lo que pagan al mes los contratos vigentes hoy: el valor total de cada uno repartido en sus meses (el «al mes»), más lo cargado en los cortes de ventas de los que se cobran por % de las ventas, repartido igual. Es la suma de Indicadores › Contratos › Vigentes hoy, y de ese mismo total salen los porcentajes de «Quién paga» y del cliente principal.",
    periodo: "Hoy.", comparacion: "La curva de 12 meses y el «frente a» del mes anterior miden otra cosa: lo devengado en cada mes, cada contrato por los días que corrió.",
    umbral: "Sin meta propia: se lee junto al potencial a tarifa.", origen: "Los contratos de la sede y los cortes de ventas cargados." },
  { id: "potencial", nombre: "Potencial a tarifa", plata: true,
    formula: "Suma de la tarifa de referencia al mes de cada cara que se vende en la sede, esté o no contratada.",
    periodo: "Un mes, con la tarifa de hoy.", comparacion: "El canon como porcentaje del potencial.",
    umbral: "—", origen: "Tarifas de referencia (Ajustes › Tarifas) y el plano de la sede." },
  { id: "ocupacion", nombre: "Ocupación", plata: false,
    formula: "Caras que trabajan hoy (contratadas, por partes o por participación) ÷ caras que se venden en la sede.",
    periodo: "Hoy (o el periodo elegido en Indicadores).", comparacion: "Contra la meta de la sede.",
    umbral: "Ámbar bajo la meta; rojo diez puntos debajo.", origen: "El plano de la sede y los contratos de la base." },
  { id: "canon_tarifa", nombre: "Canon ÷ tarifa", plata: true,
    formula: "Canon al mes de los contratos vigentes ÷ la tarifa de referencia al mes de esos mismos espacios. Sólo cuentan los espacios con tarifa.",
    periodo: "Hoy.", comparacion: "Contra la meta (95 % propuesto).",
    umbral: "Ámbar bajo la meta; rojo diez puntos debajo.", origen: "Contratos de la base y tarifas de referencia." },
  { id: "sin_facturar", nombre: "Sin facturar por espacios disponibles", plata: true,
    formula: "Tarifa de referencia al mes de las caras disponibles hoy: lo que la sede deja de cobrar por mes si siguen vacías.",
    periodo: "Un mes.", comparacion: "—", umbral: "—", origen: "Tarifas y el plano de la sede." },
  { id: "vence_90", nombre: "Canon que vence en 90 días", plata: true,
    formula: "Canon al mes de los contratos que terminan en los próximos 90 días; «sin renovar» es la parte que no tiene un contrato siguiente firmado.",
    periodo: "Los próximos 90 días.", comparacion: "Renovado contra sin renovar.",
    umbral: "Todo lo sin renovar pide acción.", origen: "Contratos de la base (el vigente y el próximo de cada espacio)." },
  { id: "disponibles_dia", nombre: "Espacios disponibles por día", plata: false,
    formula: "Para cada día de los próximos 90, cuántos espacios no tienen contrato ni reserva ese día.",
    periodo: "Los próximos 90 días.", comparacion: "—", umbral: "—", origen: "La línea de tiempo de la sede." },
  { id: "dias_entre", nombre: "Días disponibles entre contratos", plata: false,
    formula: "Para los espacios disponibles hoy, los días desde que terminó su último contrato.",
    periodo: "Hasta hoy.", comparacion: "—", umbral: "—", origen: "El historial de contratos de la base." },
  { id: "montajes", nombre: "Montajes de los contratos del mes", plata: false,
    formula: "Contratos que empiezan este mes y cuántos están en la tienda (montados, verificados o no), por estado: verificado, sin verificar, sin montar, no se pudo.",
    periodo: "El mes en curso.", comparacion: "En la tienda contra el total.",
    umbral: "—", origen: "Contratos y reportes de montaje (con su verificación)." },
  { id: "vence_30", nombre: "Ingreso por vencer en 30 días", plata: true,
    formula: "Canon al mes de los contratos vigentes que terminan en los próximos 30 días y no tienen un contrato siguiente firmado (para quien no administra, cuántos son).",
    periodo: "Los próximos 30 días (y, al lado, los 90).", comparacion: "—",
    umbral: "Todo lo sin renovar pide acción; hasta 7 días es prioridad alta.", origen: "Contratos de la base (el vigente y el próximo de cada espacio)." },
  { id: "montajes_pendientes", nombre: "Caras con montajes pendientes", plata: false,
    formula: "Caras con algo por montar o revisar, con las palabras de Montajes: sin montar (contratos y planogramas sin reporte que ya corren o empiezan en 7 días o menos, también los que esperan la planometría o la zona y los planogramas con la guía sin enviar), no se pudo, montado sin verificar y verificado que no coincide. Una cara cuenta una vez, con su estado más urgente: por eso puede ser menos que los «Montajes por resolver» del Inicio, que cuenta cada contrato y cada planograma (sin montar, no se pudo y hay que corregir).",
    periodo: "Hoy.", comparacion: "—", umbral: "«No se pudo» pide gestión.", origen: "Reportes de montaje y planogramas." },
  { id: "caras_sin_contrato", nombre: "Caras sin contrato", plata: false,
    formula: "Caras que se venden y hoy no tienen contrato, partes vendidas ni participaciones que las ocupen. Para administración, su valor a tarifa al mes.",
    formulaSinPlata: "Caras que se venden y hoy no tienen contrato, partes vendidas ni participaciones que las ocupen.",
    periodo: "Hoy.", comparacion: "Cuántas faltan para la meta de ocupación.", umbral: "—", origen: "El plano de la sede, los contratos y las tarifas.",
    origenSinPlata: "El plano de la sede y los contratos." },
  { id: "venta_parcial", nombre: "Venta parcial", plata: false,
    formula: "Caras con algo vendido y lugar para vender más: partes libres (entrepaños, puertas) o lo que no está comprometido de una cara por participación. Para administración, lo libre a tarifa al mes.",
    formulaSinPlata: "Caras con algo vendido y lugar para vender más: partes libres (entrepaños, puertas) o lo que no está comprometido de una cara por participación.",
    periodo: "Hoy.", comparacion: "—", umbral: "—", origen: "Contratos de las partes, la ocupación por participación y las tarifas.",
    origenSinPlata: "Contratos de las partes y la ocupación por participación." },
  { id: "cliente_principal", nombre: "Cliente principal", plata: false,
    formula: "El proveedor que más paga al mes en la sede (administración) o el que tiene más espacios con contrato vigente (quien no administra), con su parte del ingreso.",
    formulaSinPlata: "El proveedor que tiene más espacios con contrato vigente en la sede, y cuántos son.",
    periodo: "Hoy.", comparacion: "—", umbral: "Avisa si tiene un contrato por vencer en 90 días.", origen: "Contratos de la base y cortes de ventas.",
    origenSinPlata: "Contratos de la base." },
  { id: "brecha", nombre: "Brecha del potencial", plata: true,
    formula: "Potencial a tarifa − canon del mes, partido por causa: caras sin contrato (a tarifa), capacidad libre en caras vendidas en parte (a tarifa) y el resto, precio y cobro (precios distintos a la tarifa, ventas sin cargar, contratos por empezar).",
    periodo: "Un mes, con la tarifa de hoy.", comparacion: "Cada causa como parte de la brecha.", umbral: "—", origen: "Contratos, ocupación por participación y tarifas." },
  { id: "pendientes", nombre: "Pendientes por fecha límite", plata: false,
    formula: "Lo de la bandeja de Pendientes: hoy, los próximos 30 días y lo que no cuadra.",
    periodo: "Hoy.", comparacion: "—", umbral: "Lo de hoy pide acción hoy.", origen: "La bandeja de Pendientes." },
];

export function metrica(id: string): Metrica | undefined {
  return METRICAS.find((m) => m.id === id);
}
