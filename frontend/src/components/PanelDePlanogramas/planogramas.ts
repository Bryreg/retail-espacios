/**
 * El Panel de planogramas (etapa 5 E del rediseño; dibujo aprobado,
 * `features/usabilidad/prototipo/`, MAPA §5.1 y §5.2, ronda 16 dibujos 05, 06,
 * 07, 08 y 16, ronda 18): la regla, sin React.
 *
 * **Se cuentan caras que llevan planograma** (MAPA, «Las cuentas de los
 * paneles»): cada una cae en UNA columna —«Te toca a ti», «Esperando a otros»
 * o «Todo bien»— según su etapa (la del servidor, `panel_de_planogramas.py`).
 * Lo que te toca a ti manda. La insignia de la pestaña y «Tus sedes» cuentan
 * «Te toca a ti» con esta misma cuenta (`cuentaDelPanelDePlanogramas`).
 *
 * Como en el Panel de ventas, **un armado con 14 días o más** sin hacerse (o
 * sin corregirse) pasa a «Te toca a ti» con «Recordarle a …»; si ya se le
 * recordó hoy, «le recordaste hoy» y el botón es «Ver el armado» (ronda 16,
 * «la regla vale también en planogramas»).
 *
 * La prueba es `scripts/probar-panel-de-planogramas.mjs`.
 */
import type { CaraDelPanelApi, EtapaDeLaCara } from "../../api/panelDePlanogramas";
import { DIAS_DE_ATRASO, dias, fecha, plural, type Grupo } from "../PanelDeVentas/ventas";

export { DIAS_DE_ATRASO };

/** Una cara del panel: lo del servidor, su nombre («GON-09·B») y si ya se le
 *  recordó hoy a quien monta. */
export interface CaraDelPanel extends CaraDelPanelApi {
  nombre: string;
  recordadoHoy: boolean;
}

/** El nombre de la cara como lo dice la app (U2 todavía no: el código), con la
 *  cara de un mueble de dos («GON-09·B»), como el Panel de ventas. */
export function nombreDeLaCara(c: Pick<CaraDelPanelApi, "codigo" | "cara" | "caras">): string {
  return c.caras === 2 ? `${c.codigo}·${c.cara}` : c.codigo;
}

export type AccionDeLaCara = "revisar-foto" | "resolver" | "recordar" | "ver-armado" | "abrir-borrador" | "publicar" | "agregar" | "crear";

/** Lo que dice el botón de cada acción: el de la tarjeta del panel y el de
 *  «Tus sedes» (etapa 5 F) dicen lo mismo. */
export function textoDelBotonDeLaCara(a: AccionDeLaCara, quienMonta: string): string {
  const T: Record<AccionDeLaCara, string> = {
    "revisar-foto": "Revisar la foto", resolver: "Resolver", recordar: `Recordarle a ${quienMonta}`, "ver-armado": "Ver el armado",
    "abrir-borrador": "Abrir el borrador", publicar: "Publicarlo", agregar: "Agregar productos", crear: "Crear",
  };
  return T[a];
}

/** Lo que dice la etapa (el dibujo, `NOMBRE_EP`): la insignia de «Revisar el armado». */
export const NOMBRE_DE_LA_ETAPA: Record<EtapaDeLaCara, string> = {
  borrador: "Borrador", publicado: "Publicado", armar: "Por armar en la tienda", nosepudo: "No se pudo armar",
  revisar: "Foto por revisar", bien: "Armado bien", corregir: "Hay que corregir", sin: "Sin planograma",
};
/** El orden de la columna «Qué pasa» (el de `ETAPAS_P`); las que no tienen planograma, al final. */
const ORDEN_DE_ETAPA: EtapaDeLaCara[] = ["borrador", "publicado", "armar", "nosepudo", "revisar", "bien", "corregir", "sin"];

/** Un borrador de 3 días o más pide «Abrir el borrador» (el dibujo, `atencionP`). */
export const DIAS_DEL_BORRADOR = 3;

export interface TarjetaDeLaCara {
  cara: CaraDelPanel;
  grupo: Exclude<Grupo, "fin">;
  frase: string;
  accion: AccionDeLaCara | null;
}

/** Cuántos días lleva esperando el armado o la corrección (0 si no espera). */
export function atrasoDeLaCara(c: Pick<CaraDelPanelApi, "etapa" | "espera_desde">, hoy: string): number {
  if ((c.etapa !== "armar" && c.etapa !== "corregir") || !c.espera_desde) return 0;
  return Math.max(0, dias(c.espera_desde, hoy));
}

/** La columna, la frase y el botón de una cara (el dibujo, `fraseP` y `botonDe`). */
export function tarjetaDeLaCara(c: CaraDelPanel, hoy: string, quienMonta: string): TarjetaDeLaCara {
  const n = atrasoDeLaCara(c, hoy);
  switch (c.etapa) {
    case "sin":
      return { cara: c, grupo: "tu", frase: "Todavía no tiene planograma", accion: "crear" };
    case "borrador": {
      const viejo = c.desde ? dias(c.desde, hoy) >= DIAS_DEL_BORRADOR : false;
      return {
        cara: c, grupo: "tu", frase: c.productos ? "Publicarlo con una fecha" : "Agregar sus productos",
        accion: viejo ? "abrir-borrador" : c.productos ? "publicar" : "agregar",
      };
    }
    case "revisar":
      return { cara: c, grupo: "tu", frase: "Revisar la foto", accion: "revisar-foto" };
    case "nosepudo": {
      const m = c.aviso?.motivo_legible;
      return { cara: c, grupo: "tu", frase: `No se pudo armar${m ? `: ${m.charAt(0).toLowerCase()}${m.slice(1)}` : ""}`, accion: "resolver" };
    }
    case "armar":
    case "corregir": {
      const corrige = c.etapa === "corregir";
      if (n >= DIAS_DE_ATRASO) {
        return {
          cara: c, grupo: "tu",
          frase: `${corrige ? `Lleva ${n} días sin corregir` : `Lleva ${n} días sin armar`}${c.recordadoHoy ? " · le recordaste hoy" : ""}`,
          accion: c.recordadoHoy ? "ver-armado" : "recordar",
        };
      }
      return {
        cara: c, grupo: "otros", frase: corrige ? `${quienMonta} lo corrige y manda otra foto` : `Lo arma ${quienMonta}`,
        accion: c.recordadoHoy ? null : "recordar",
      };
    }
    case "publicado":
      return { cara: c, grupo: "otros", frase: `Empieza a regir el ${fecha(c.programada?.rige_desde ?? c.version?.rige_desde ?? null)}`, accion: null };
    case "bien":
      return { cara: c, grupo: "bien", frase: "Armado igual a la guía", accion: null };
  }
}

/** El orden de «Te toca a ti»: lo que más apura arriba (el dibujo, `atencionP`):
 *  la foto, lo que no se pudo, el armado atrasado, el borrador viejo, el
 *  borrador, y al final las caras que todavía no tienen planograma. */
const URGENCIA: Record<AccionDeLaCara, number> = {
  "revisar-foto": 0, resolver: 1, recordar: 2, "ver-armado": 2, "abrir-borrador": 3, publicar: 4, agregar: 4, crear: 5,
};

export interface TableroDePlanogramas {
  tu: TarjetaDeLaCara[];
  otros: TarjetaDeLaCara[];
  bien: TarjetaDeLaCara[];
  total: number;
}

export function tableroDePlanogramas(caras: readonly CaraDelPanel[], hoy: string, quienMonta: string): TableroDePlanogramas {
  const ts = caras.map((c) => tarjetaDeLaCara(c, hoy, quienMonta));
  const de = (g: TarjetaDeLaCara["grupo"]) => ts.filter((t) => t.grupo === g);
  const porNombre = (a: TarjetaDeLaCara, b: TarjetaDeLaCara) => a.cara.nombre.localeCompare(b.cara.nombre, "es", { numeric: true });
  return {
    tu: de("tu").sort((a, b) => URGENCIA[a.accion!] - URGENCIA[b.accion!] || porNombre(a, b)),
    otros: de("otros").sort((a, b) => (a.cara.desde ?? "").localeCompare(b.cara.desde ?? "") || porNombre(a, b)),
    bien: de("bien").sort(porNombre),
    total: ts.length,
  };
}

/** «Te toca a ti» del panel: lo que cuentan la insignia de la pestaña y «Tus sedes». */
export function cuentaDelPanelDePlanogramas(caras: readonly CaraDelPanel[], hoy: string): number {
  return tableroDePlanogramas(caras, hoy, "quien monta").tu.length;
}

/** La frase que suma: «En EJEMPLO, 8 caras llevan planograma: 5 te tocan a ti,
 *  2 esperan a otros y 1 va bien.» */
export function fraseDelPanelDePlanogramas(t: TableroDePlanogramas, sede: string): string {
  const p = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  return `En ${sede}, ${p(t.total, "cara lleva planograma", "caras llevan planograma")}: ${p(t.tu.length, "te toca a ti", "te tocan a ti")}, `
    + `${p(t.otros.length, "espera a otros", "esperan a otros")} y ${p(t.bien.length, "va bien", "van bien")}.`;
}

// ─── La tabla «Planogramas» ───────────────────────────────────────────────────

export type OrdenDeLaTabla = "cara" | "-cara" | "desde" | "-desde" | "etapa" | "-etapa";

export interface FiltroDeLaTabla { grupo: TarjetaDeLaCara["grupo"] | ""; busca: string; orden: OrdenDeLaTabla }

/** Las filas de la tabla: primero las que tienen planograma (ordenadas), después
 *  las que todavía no tienen (como el dibujo). Busca por la cara, su código y
 *  sus productos. Con «Esperando a otros» o «Todo bien», las que no tienen
 *  planograma no salen (son de «Te toca a ti»). */
export function filasDeLaTablaDePlanogramas(t: TableroDePlanogramas, f: FiltroDeLaTabla): { con: TarjetaDeLaCara[]; sin: TarjetaDeLaCara[] } {
  let ts = [...t.tu, ...t.otros, ...t.bien];
  if (f.grupo) ts = ts.filter((x) => x.grupo === f.grupo);
  const q = f.busca.trim().toLocaleLowerCase("es");
  if (q) ts = ts.filter((x) => [x.cara.nombre, x.cara.codigo, x.cara.tipo ?? "", ...x.cara.destinos].join(" ").toLocaleLowerCase("es").includes(q));
  const campo = f.orden.replace("-", "") as "cara" | "desde" | "etapa";
  const signo = f.orden.startsWith("-") ? -1 : 1;
  const valor = (x: TarjetaDeLaCara): string | number =>
    campo === "cara" ? x.cara.nombre : campo === "desde" ? (x.cara.programada?.rige_desde && x.cara.etapa === "publicado" ? x.cara.programada.rige_desde : x.cara.desde ?? "") : ORDEN_DE_ETAPA.indexOf(x.cara.etapa);
  const con = ts.filter((x) => x.cara.etapa !== "sin").sort((a, b) => {
    const va = valor(a), vb = valor(b);
    const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es", { numeric: true });
    return (c || a.cara.nombre.localeCompare(b.cara.nombre, "es", { numeric: true })) * signo;
  });
  const sin = ts.filter((x) => x.cara.etapa === "sin").sort((a, b) => a.cara.nombre.localeCompare(b.cara.nombre, "es", { numeric: true }));
  return { con, sin };
}

/** «Desde» de una fila: el día del borrador o el que rige («rige el 5 ene 2027» si todavía no rige). */
export function desdeDeLaFila(c: CaraDelPanelApi): string {
  if (c.etapa === "sin") return "—";
  if (c.etapa === "publicado" && (c.programada ?? c.version)) return `rige el ${fecha((c.programada ?? c.version)!.rige_desde)}`;
  return c.desde ? fecha(c.desde) : "—";
}

/** «3 productos», «Ninguno todavía». */
export const productosDeLaFila = (c: CaraDelPanelApi) => (c.etapa === "sin" ? "Ninguno todavía" : plural(c.productos, "producto", "productos"));

/** Lo de debajo del nombre: «GON-09-B, versión 1», «GON-11-A, sin planograma». */
export function codigoDeLaFila(c: CaraDelPanelApi): string {
  const cod = c.caras === 2 ? `${c.codigo}-${c.cara}` : c.codigo;
  if (c.etapa === "sin") return `${cod}, sin planograma`;
  if (c.version) return `${cod}, versión ${c.version.numero}`;
  return `${cod}, borrador`;
}

/** El CSV (el dibujo: Cara, Código, Versión, Etapa, Productos). */
export function csvDeLasCaras(caras: readonly CaraDelPanel[]): string {
  const celda = (v: string | number) => {
    const t = String(v);
    return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const filas = [["Cara", "Código", "Versión", "Etapa", "Productos"]].concat(
    [...caras].sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true })).map((c) => [
      c.tipo ? `${c.nombre} · ${c.tipo}` : c.nombre, c.codigo_cara, c.version ? String(c.version.numero) : "",
      NOMBRE_DE_LA_ETAPA[c.etapa], c.destinos.join(" / "),
    ]),
  );
  return filas.map((f) => f.map(celda).join(",")).join("\n");
}

// ─── El «⋯» de cada tarjeta (MAPA §5.1) ──────────────────────────────────────

export type OpcionDelMenuDeLaCara = "abrir" | "armado" | "historial" | "crear" | "donde" | "resolver";

/** «Abrir el planograma», «Ver el armado», «Historial»; en una cara sin
 *  planograma, «Crear el planograma» y «Ver dónde queda»; en «Te toca a ti»,
 *  «Resolver» cuando no se pudo armar. («Sugerir el reparto» es la ronda 17:
 *  no entra en la etapa 5.) */
export function menuDeLaCara(t: TarjetaDeLaCara): { id: OpcionDelMenuDeLaCara; texto: string }[] {
  if (t.cara.etapa === "sin") return [{ id: "crear", texto: "Crear el planograma" }, { id: "donde", texto: "Ver dónde queda" }];
  const ops: { id: OpcionDelMenuDeLaCara; texto: string }[] = [{ id: "abrir", texto: "Abrir el planograma" }];
  if (t.cara.version?.estado === "vigente") ops.push({ id: "armado", texto: "Ver el armado" });
  ops.push({ id: "historial", texto: "Historial" });
  if (t.grupo === "tu" && t.cara.etapa === "nosepudo") ops.push({ id: "resolver", texto: "Resolver" });
  return ops;
}

/** Lo que entra en «Revisar el armado»: las que tienen algo de su armado (la
 *  elegida, o la primera con foto, o la primera que no se pudo, que hay que
 *  corregir o por armar). */
export function porRevisarEnElArmado(caras: readonly CaraDelPanel[]): CaraDelPanel[] {
  return caras.filter((c) => c.version?.estado === "vigente" && ["revisar", "nosepudo", "corregir", "armar", "bien"].includes(c.etapa));
}

export function elegidaEnElArmado(caras: readonly CaraDelPanel[], clave: string | null): CaraDelPanel | null {
  const xs = porRevisarEnElArmado(caras);
  return xs.find((c) => c.codigo_cara === clave)
    ?? xs.find((c) => c.etapa === "revisar") ?? xs.find((c) => ["nosepudo", "corregir", "armar"].includes(c.etapa)) ?? null;
}
