/**
 * «A quién ofrecerle espacio» (ronda 17, MAPA §19.3, dibujos 01, 10 a 13): para
 * lo libre de la sede, con quién conviene hablar y por qué, con la regla de la
 * Ficha de negociación de Indicadores (`FichaDeNegociacion.tsx`): quien ya está
 * en el mueble, quien lo tuvo, quien está al lado y quien renueva pronto. Con
 * el ERP conectado, una razón más: «Rinde más que su espacio» (vende más al día
 * en la sede desde que tiene su espacio). El ERP no dice en qué mueble se vendió
 * cada producto: nunca se compara lo que ocupa con lo que vende.
 *
 * Es interno (plata y otros proveedores): sólo quien administra.
 *
 * Puro, sin React: lo corre `scripts/probar-ronda17.mjs`.
 */
import { fecha, pesos } from "./ventas";

/** Un espacio con algo libre hoy (de lo que la pantalla ya calcula: el tablero de Indicadores). */
export interface EspacioConAlgoLibre {
  /** El código completo (`EJEMPLO-PUN-06`). */
  espacio: string;
  /** Como se lee (`PUN-06`, `GON-01·A`). */
  codigo: string;
  fixtureId: string;
  cara: "A" | "B";
  estado: "libre" | "parcial";
  /** Lo libre, a tarifa, al mes. */
  libreAlMes: number;
  /** El % libre de una cara por participación (30), o null. */
  pctLibre: number | null;
  /** «4 de 6 entrepaños libres», si se vende por partes. */
  partesLibres: string | null;
  /** Quien ya está en esa cara (contrato que corre o firmado). */
  clientes: string[];
  /** Quien está en la otra cara del mismo mueble. */
  vecinos: { proveedor: string; codigo: string }[];
  /** Libre: desde cuándo (el día después del último contrato), o null. */
  libreDesde: string | null;
  /** Libre: quién la tuvo por última vez y hasta cuándo, o null. */
  tuvo: { proveedor: string; desde: string; hasta: string; alMes: number | null } | null;
}

export interface ContextoParaOfrecer {
  sede: string;
  /** Lo que vence en 90 días sin renovar, por proveedor. */
  renuevan: { proveedor: string; codigo: string; fecha: string; alMes: number | null }[];
  /** El % que ya tiene un proveedor en una cara por participación (`GON-01·A`), o null. */
  pctDe: (codigo: string, proveedor: string) => number | null;
  /** Hasta cuándo va lo que ya tiene en esa cara, o null. */
  hastaDe: (codigo: string, proveedor: string) => string | null;
  /** Lo que paga cada proveedor al mes en la sede. */
  pagaAlMes: Record<string, number>;
  /** Lo que cobra la sede al mes. */
  canon: number;
}

export interface AvisoDeQuiere { espacio: string; proveedor: string; autor: string; cuando: string }

/** Las ventas del ERP de un proveedor (`/a-quien-ofrecer/ventas`), por su nombre. */
export interface VentasDe {
  con_nit: boolean;
  rinde: boolean;
  sube_pct: number | null;
  desde: string;
  con: { desde: string; hasta: string; por_dia: number | null } | null;
  antes: { desde: string; hasta: string; por_dia: number | null } | null;
  anio_anterior: { desde: string; hasta: string; por_dia: number | null } | null;
}

export interface FilaParaOfrecer {
  espacio: string;
  codigo: string;
  fixtureId: string;
  cara: "A" | "B";
  /** «PUN-06, libre desde el 30 nov 2026», «El 30 % libre de GON-01·A». */
  que: string;
  proveedor: string;
  /** La frase: «Ofrécesela a …: …». */
  por: string;
  /** Con el ERP, si le rinde: «Desde que tiene su espacio vende 25 % más al día…». */
  rinde: string | null;
  alMes: number;
  pctLibre: number | null;
  /** El % que ya tiene en la cara (para «Quedaría con el 70 %»). */
  ya: number | null;
  /** «Por qué a …», para la propuesta. */
  razones: string[];
  /** La recomendación de la propuesta (sin la cifra en negrita: va aparte). */
  reco: { texto: string; alMes: number };
}

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** «Desde que tiene su espacio vende 25 % más al día en la sede: $ 180.000 → $ 225.000, según tu ERP.» */
export function fraseDeRinde(v: VentasDe | undefined): string | null {
  if (!v || !v.rinde || !v.con?.por_dia || !v.antes?.por_dia) return null;
  return `Desde que tiene su espacio vende ${v.sube_pct} % más al día en la sede: ${pesos(v.antes.por_dia)} → ${pesos(v.con.por_dia)}, según tu ERP.`;
}

/** Las filas, la más urgente arriba (lo que alguien pidió, lo que rinde, lo que vale más). */
export function aQuienOfrecer(
  espacios: readonly EspacioConAlgoLibre[], c: ContextoParaOfrecer, avisos: readonly AvisoDeQuiere[],
  ventas: Record<string, VentasDe> | null, tope = 5,
): FilaParaOfrecer[] {
  const filas: (FilaParaOfrecer & { orden: number })[] = [];
  const conRinde = (p: string) => (ventas ? ventas[Object.keys(ventas).find((k) => igual(k, p)) ?? ""] : undefined);
  for (const e of espacios) {
    const parte = e.pctLibre !== null ? `el ${e.pctLibre} %` : e.partesLibres ? "lo libre" : null;
    const que = e.estado === "libre"
      ? `${e.codigo}${e.libreDesde ? `, libre desde el ${fecha(e.libreDesde)}` : ", libre"}`
      : e.pctLibre !== null ? `El ${e.pctLibre} % libre de ${e.codigo}` : `${e.partesLibres ?? "Lo libre"} de ${e.codigo}`;
    const aviso = avisos.find((a) => a.espacio.toUpperCase() === e.espacio.toUpperCase());
    const renueva = (p: string) => c.renuevan.filter((r) => igual(r.proveedor, p)).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
    let proveedor = "", por = "";
    const razones: string[] = [];
    // 1. Quien ya está en el mueble (el que rinde primero).
    const presentes = [...e.clientes].sort((a, b) => Number(!!conRinde(b)?.rinde) - Number(!!conRinde(a)?.rinde));
    if (presentes.length) {
      proveedor = presentes[0];
      const ya = c.pctDe(e.codigo, proveedor);
      if (presentes.length > 1 && !conRinde(proveedor)?.rinde) {
        const con = (p: string) => { const x = c.pctDe(e.codigo, p); return x !== null ? `${p}, con el ${x} %` : p; };
        por = `Ya están ${con(presentes[0])}, y ${con(presentes[1])}: ofrécelo a uno de los dos.`;
      } else {
        por = `Ofrécele ${parte ?? "lo libre"} a ${proveedor}, que ya ${ya !== null ? `tiene el ${ya} %` : "está en ese mueble"}.`;
      }
      const hasta = c.hastaDe(e.codigo, proveedor);
      razones.push(`Ya ${ya !== null ? `tiene el ${ya} % de` : "está en"} ${e.codigo}${hasta ? `, hasta el ${fecha(hasta)}` : ""}.`);
    } else if (e.tuvo) {
      // 2. Quien lo tuvo.
      proveedor = e.tuvo.proveedor;
      const r = renueva(proveedor);
      por = `Ofrécesela a ${proveedor}: la tuvo hasta el ${fecha(e.tuvo.hasta)}${r ? ` y renueva ${r.codigo} el ${fecha(r.fecha)}` : ""}.`;
      razones.push(`Tuvo ${e.codigo} del ${fecha(e.tuvo.desde)} al ${fecha(e.tuvo.hasta)}${e.tuvo.alMes ? `, a ${pesos(e.tuvo.alMes)} al mes` : ""}.`);
    } else if (e.vecinos.length) {
      // 3. Quien está al lado.
      proveedor = e.vecinos[0].proveedor;
      por = `Ofrécesela a ${proveedor}, que ya está en ${e.vecinos[0].codigo}.`;
      razones.push(`Ya está en ${e.vecinos[0].codigo}, en el mismo mueble.`);
    } else if (aviso) {
      proveedor = aviso.proveedor;
      por = `Ofrécesela a ${proveedor}.`;
    } else {
      // 4. Quien renueva pronto.
      const r = [...c.renuevan].sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
      if (!r) continue;
      proveedor = r.proveedor;
      por = `Ofrécesela a ${proveedor}, que renueva ${r.codigo} el ${fecha(r.fecha)}: negocien juntos.`;
    }
    const r = renueva(proveedor);
    if (r && !razones.some((x) => x.includes(r.codigo))) razones.push(`Su contrato de ${r.codigo} vence el ${fecha(r.fecha)}, sin renovar: negocien juntos la renovación y ${e.codigo}.`);
    const paga = Object.entries(c.pagaAlMes).find(([k]) => igual(k, proveedor))?.[1] ?? 0;
    if (paga > 0 && c.canon > 0) razones.push(`Hoy paga ${pesos(paga)} al mes en ${c.sede}: el ${Math.round((paga / c.canon) * 100)} % de lo que cobra la sede.`);
    const delAviso = aviso && igual(aviso.proveedor, proveedor);
    if (delAviso) {
      por += ` ${aviso!.autor} avisó ${aviso!.cuando} que la quiere.`;
      razones.push(`${aviso!.autor} avisó ${aviso!.cuando} que la quiere.`);
    }
    const v = conRinde(proveedor);
    const rinde = fraseDeRinde(v);
    const ya = e.clientes.some((x) => igual(x, proveedor)) ? c.pctDe(e.codigo, proveedor) : null;
    const reco = r && r.alMes !== null
      ? { texto: `Ofrécele ${parte ?? e.codigo} junto con la renovación de ${r.codigo}:`, alMes: r.alMes + e.libreAlMes }
      : { texto: `Ofrécele ${parte ?? e.codigo}${ya !== null && e.pctLibre !== null && ya + e.pctLibre >= 100 ? ", y queda con la cara entera" : ""}:`, alMes: e.libreAlMes };
    filas.push({
      espacio: e.espacio, codigo: e.codigo, fixtureId: e.fixtureId, cara: e.cara, que, proveedor, por, rinde,
      alMes: e.libreAlMes, pctLibre: e.pctLibre, ya, razones, reco,
      orden: (delAviso || aviso ? 0 : rinde ? 1 : 2) * 1e12 - e.libreAlMes,
    });
  }
  return filas.sort((a, b) => a.orden - b.orden).slice(0, tope).map(({ orden: _o, ...f }) => f);
}
