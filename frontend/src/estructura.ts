/**
 * La estructura del rediseño (etapa 1, dibujo aprobado el 18 dic 2026:
 * `features/usabilidad/prototipo/`, spec › sección 3).
 *
 * Todo detrás del interruptor «Probar el diseño nuevo» (menú del avatar,
 * guardado en este navegador). Apagado, la app es la de siempre: este archivo
 * sólo agrega direcciones y nombres; no cambia ninguno de `modulos.ts`.
 *
 *   Tus sedes (`/`)
 *    └─ Una sede: cinco pestañas en tres grupos
 *        ├─ Vender · Panel de ventas
 *        ├─ Planogramas · Panel de planogramas
 *        └─ Diseñar el plano
 *   Configuración (arriba a la derecha): Ajustes de hoy.
 *
 * En esta etapa cada pestaña muestra las pantallas que YA existen (se rehacen
 * en las etapas que siguen). Las direcciones de esas pantallas no cambian
 * (`/contratos`, `/indicadores`, `/plano`…): un enlace guardado, el «atrás» y
 * los botones de adentro siguen llevando al mismo lugar. Lo único nuevo es
 * `/hoy`: el Inicio de antes (lo de hoy en la sede), que pasa a ser la primera
 * vista del Panel de ventas, porque `/` es ahora «Tus sedes».
 *
 * Puro, sin React: lo corre `scripts/probar-estructura.mjs`.
 */
import { RUTA_DE, moduloDeRuta, puedeAbrir, type Modulo } from "./modulos";

/** Dónde se guarda el interruptor, por navegador. */
export const LLAVE_DISENO_NUEVO = "recabra-diseno-nuevo";

/** La última sede que se abrió desde «Tus sedes» (por supermercado). */
export const llaveUltimaSede = (cliente: string | null) => `recabra-ultima-sede:${cliente ?? "-"}`;

/** El Inicio de antes, dentro del Panel de ventas. */
export const RUTA_HOY = "/hoy";

/** El Panel de ventas (etapa 5 A, MAPA §3.1): para quien administra, con el
 *  diseño nuevo, reemplaza al Inicio de antes (`/hoy` lleva acá). Es el mismo
 *  módulo «inicio» —la misma pantalla comercial, las mismas cuentas—, dibujado
 *  como el panel del dibujo. Quien monta sigue con Hoy e Indicadores. */
export const RUTA_PANEL_DE_VENTAS = "/ventas/panel";

/** La ficha del contrato (etapa 5 B, MAPA §3.2): una página dentro del panel,
 *  `/ventas/panel/contrato/c12` (un contrato) o `…/r7` (un apartado). Cualquier
 *  línea de una venta abre la misma ficha. */
export const RUTA_FICHA_DEL_CONTRATO = "/ventas/panel/contrato";
/** La dirección de la ficha (`c12`, con su pestaña: `c12?tab=cobro`) o, con
 *  `firmar-r7`, la de «Firmar contrato» de un apartado (etapa 5 C, ronda 15
 *  dibujo 11): `/ventas/panel/firmar/r7`. */
export const RUTA_FIRMAR_EL_APARTADO = "/ventas/panel/firmar";
export const rutaDeLaFicha = (clave: string) => {
  const [c, q] = clave.split("?");
  if (c.startsWith("firmar-")) return `${RUTA_FIRMAR_EL_APARTADO}/${encodeURIComponent(c.slice(7))}`;
  return `${RUTA_FICHA_DEL_CONTRATO}/${encodeURIComponent(c)}${q ? `?${q}` : ""}`;
};

const normal = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

/** El Panel de planogramas (etapa 5 E, MAPA §5.1): para quien administra, con
 *  el diseño nuevo, la primera vista de la pestaña «Panel de planogramas». Es
 *  el módulo «montajes»: Montajes (`/montajes`) sigue siendo la otra vista. */
export const RUTA_PANEL_DE_PLANOGRAMAS = "/planogramas/panel";
/** Sus «Datos por corregir» (MAPA §5.2; ronda 16, dibujos 05 y 06). */
export const RUTA_CORREGIR_PLANOGRAMAS = "/planogramas/panel/corregir";

/** Qué página del Panel de planogramas pide la dirección, o null. */
export function paginaDePlanogramas(pathname: string): "panel" | "corregir" | null {
  const p = normal(pathname).toLowerCase();
  return p === RUTA_PANEL_DE_PLANOGRAMAS ? "panel" : p === RUTA_CORREGIR_PLANOGRAMAS ? "corregir" : null;
}

/** ¿La dirección es el Panel de planogramas (o sus «Datos por corregir»)? Sólo con el diseño nuevo. */
export function esPanelDePlanogramas(pathname: string, nuevo: boolean): boolean {
  return nuevo && paginaDePlanogramas(pathname) !== null;
}

/** Las páginas de Planogramas (etapa F9, MAPA §4): para quien administra, con
 *  el diseño nuevo, la pestaña «Planogramas». `K` es la cara por su código
 *  sin la sede («GON-09-A»; la de un mueble de una cara, «INT-01»):
 *    /planogramas              la primera cara (o «Nuevo planograma»)
 *    /planogramas/K            la cara
 *    /planogramas/K/borrador   su borrador
 *    /planogramas/K/sugerir    «Sugerir el reparto según ventas» (§4.2)
 *    /planogramas/K/guia       la guía para imprimir (§4.5)
 *    /planogramas/nuevo        «Nuevo planograma» (§4.4)
 *  `/planogramas/panel…` es el Panel de planogramas (otra pestaña). */
export const RUTA_PLANOGRAMAS = "/planogramas";
export type PaginaDeLaHerramienta = "lista" | "cara" | "borrador" | "sugerir" | "guia" | "nuevo";
export function paginaDeLaHerramienta(pathname: string): { pagina: PaginaDeLaHerramienta; clave: string | null } | null {
  const p = normal(pathname);
  if (paginaDePlanogramas(p) !== null) return null;
  if (p.toLowerCase() === RUTA_PLANOGRAMAS) return { pagina: "lista", clave: null };
  if (p.toLowerCase() === `${RUTA_PLANOGRAMAS}/nuevo`) return { pagina: "nuevo", clave: null };
  const m = /^\/planogramas\/([^/]{1,80})(?:\/(borrador|sugerir|guia))?$/i.exec(p);
  if (!m || m[1].toLowerCase() === "panel") return null;
  let clave: string;
  try { clave = decodeURIComponent(m[1]).trim().toUpperCase(); } catch { return null; }
  return { pagina: (m[2]?.toLowerCase() as PaginaDeLaHerramienta | undefined) ?? "cara", clave };
}
export const rutaDeLaHerramienta = (clave: string | null, pagina: Exclude<PaginaDeLaHerramienta, "lista" | "nuevo"> = "cara") =>
  clave ? `${RUTA_PLANOGRAMAS}/${encodeURIComponent(clave)}${pagina === "cara" ? "" : `/${pagina}`}` : RUTA_PLANOGRAMAS;

/** La app de quien monta (etapa F9, MAPA §7): con el diseño nuevo, quien monta
 *  trabaja en `/monta` (Hoy), `/monta/enviadas`, `/monta/aviso`, `/monta/ID`
 *  (una tarea), `/monta/ID/no-se-pudo` y `/monta/no` («Vender lo hace quien
 *  administra»). Reemplaza a Montajes para quien monta; quien administra
 *  sigue con Montajes. */
export const RUTA_MONTA = "/monta";
export type PaginaDeQuienMonta = "hoy" | "enviadas" | "aviso" | "no" | "tarea" | "no-se-pudo";
export function paginaDeQuienMonta(pathname: string): { pagina: PaginaDeQuienMonta; id: string | null } | null {
  const p = normal(pathname);
  if (p.toLowerCase() === RUTA_MONTA) return { pagina: "hoy", id: null };
  const m = /^\/monta\/([^/]{1,160})(?:\/(no-se-pudo))?$/i.exec(p);
  if (!m) return null;
  const a = m[1].toLowerCase();
  if (!m[2] && (a === "enviadas" || a === "aviso" || a === "no")) return { pagina: a as PaginaDeQuienMonta, id: null };
  let id: string;
  try { id = decodeURIComponent(m[1]); } catch { return null; }
  return { pagina: m[2] ? "no-se-pudo" : "tarea", id };
}

/** Las páginas del panel (etapa 5 D, MAPA §3.6 a §3.8): «Cargar de una
 *  planilla», «Datos por corregir» y el historial de contratos («Terminados y
 *  cancelados»). Como la ficha del contrato, viven dentro del panel: «← Panel
 *  de ventas» o Esc vuelven a él como estaba. */
export type PaginaDelPanel = "planilla" | "corregir" | "historial";
export const RUTA_DE_LA_PAGINA: Record<PaginaDelPanel, string> = {
  planilla: "/ventas/panel/planilla",
  corregir: "/ventas/panel/corregir",
  historial: "/ventas/panel/historial",
};

/** La página del panel de esa dirección, o null. */
export function paginaDeLaRuta(pathname: string): PaginaDelPanel | null {
  const m = /^\/ventas\/panel\/(planilla|corregir|historial)$/i.exec(normal(pathname));
  return m ? (m[1].toLowerCase() as PaginaDelPanel) : null;
}

/** La ficha del espacio (etapa 5 D, MAPA §2.5): una página de Vender,
 *  `/vender/espacio/SEDE-PUN-03`. «← Vender» o Esc vuelven a Vender. */
export const RUTA_FICHA_DEL_ESPACIO = "/vender/espacio";
export const rutaDeLaFichaDelEspacio = (codigo: string) => `${RUTA_FICHA_DEL_ESPACIO}/${encodeURIComponent(codigo.trim().toUpperCase())}`;

/** El código del espacio de la ficha de esa dirección, o null. */
export function espacioDeLaRuta(pathname: string): string | null {
  const m = /^\/vender\/espacio\/([^/]{1,120})$/i.exec(normal(pathname));
  if (!m) return null;
  try { return decodeURIComponent(m[1]).trim().toUpperCase() || null; } catch { return null; }
}

/** ¿La dirección es «Tus sedes»? Sólo con el diseño nuevo. */
export function esTusSedes(pathname: string, nuevo: boolean): boolean {
  const p = normal(pathname);
  return nuevo && (p === "/" || p === "/index.html");
}

/**
 * El módulo de una dirección, con el interruptor. Apagado es exactamente
 * `moduloDeRuta` (y `/hoy` no es de nadie: va al Inicio, como cualquier
 * dirección desconocida). Encendido, `/hoy` es el Inicio de antes; `/` también
 * da «inicio» —es la misma pantalla comercial—, pero el armazón dibuja ahí
 * «Tus sedes» (`esTusSedes`).
 */
export function moduloDeRutaCon(pathname: string, nuevo: boolean): Modulo | null {
  const p = normal(pathname);
  if (p === RUTA_HOY || p === RUTA_PANEL_DE_VENTAS || fichaDeLaRuta(p) !== null || paginaDeLaRuta(p) !== null) return nuevo ? "inicio" : null;
  // La ficha del espacio es de Vender (la pestaña marcada es «Vender»).
  if (espacioDeLaRuta(p) !== null) return nuevo ? "contratos" : null;
  // El Panel de planogramas (etapa 5 E): apagado no es de nadie (va al Inicio).
  if (paginaDePlanogramas(p) !== null) return nuevo ? "montajes" : null;
  // Las páginas de Planogramas (etapa F9): apagado no son de nadie.
  if (paginaDeLaHerramienta(p) !== null) return nuevo ? "caras" : null;
  // La app de quien monta (etapa F9): es Montajes.
  if (paginaDeQuienMonta(p) !== null) return nuevo ? "montajes" : null;
  return moduloDeRuta(pathname);
}

/** La clave de la ficha del contrato de esa dirección (`c12`, `r7`, o `firmar-r7`), o null. */
export function fichaDeLaRuta(pathname: string): string | null {
  const m = /^\/ventas\/panel\/contrato\/([cr]\d{1,12})$/i.exec(normal(pathname));
  if (m) return m[1].toLowerCase();
  // «Firmar contrato» de un apartado (etapa 5 C): `firmar-r7`.
  const f = /^\/ventas\/panel\/firmar\/(r\d{1,12})$/i.exec(normal(pathname));
  return f ? `firmar-${f[1].toLowerCase()}` : null;
}

/** ¿La dirección es el Panel de ventas (o su ficha del contrato, o una de sus
 *  páginas)? Sólo con el diseño nuevo. */
export function esPanelDeVentas(pathname: string, nuevo: boolean): boolean {
  return nuevo && (normal(pathname) === RUTA_PANEL_DE_VENTAS || fichaDeLaRuta(pathname) !== null || paginaDeLaRuta(pathname) !== null);
}

/** La ficha del contrato que pide la dirección, sólo con el diseño nuevo. */
export function fichaDelContratoCon(pathname: string, nuevo: boolean): string | null {
  return nuevo ? fichaDeLaRuta(pathname) : null;
}

/** La dirección de un módulo, con el interruptor: encendido, el Inicio de
 *  antes vive en `/hoy` (la de `/` es «Tus sedes»), y para quien administra es
 *  el Panel de ventas (etapa 5 A). */
export function rutaDeCon(m: Modulo, nuevo: boolean, esAdmin = false): string {
  if (nuevo && m === "inicio") return esAdmin ? RUTA_PANEL_DE_VENTAS : RUTA_HOY;
  return RUTA_DE[m];
}

export type Pestana = "vender" | "panel-ventas" | "planogramas" | "panel-planogramas" | "disenar";

export interface DefPestana {
  id: Pestana;
  texto: string;
  /** 1: vender; 2: planogramas; 3: diseñar. Una raya entre grupos. */
  grupo: 1 | 2 | 3;
  /** Los módulos de hoy que viven en esta pestaña, el primero es adonde lleva. */
  modulos: readonly Modulo[];
}

/** Las cinco pestañas, en el orden del dibujo (`png/03-barra-de-la-sede.png`). */
export const PESTANAS: readonly DefPestana[] = [
  { id: "vender", texto: "Vender", grupo: 1, modulos: ["contratos"] },
  { id: "panel-ventas", texto: "Panel de ventas", grupo: 1, modulos: ["inicio", "indicadores"] },
  { id: "planogramas", texto: "Planogramas", grupo: 2, modulos: ["caras"] },
  { id: "panel-planogramas", texto: "Panel de planogramas", grupo: 2, modulos: ["montajes"] },
  { id: "disenar", texto: "Diseñar el plano", grupo: 3, modulos: ["plano", "plano3d", "muebles"] },
];

/** La pestaña de un módulo. «Planes y precio» no es de ninguna: es de la
 *  cuenta, no de una sede. */
export function pestanaDe(m: Modulo | null): Pestana | null {
  if (!m) return null;
  return PESTANAS.find((p) => p.modulos.includes(m))?.id ?? null;
}

/** Las pestañas que este rol abre: las de su primer módulo (y quien trabaja
 *  en la tienda, como hoy, sólo el Inicio, Indicadores y Montajes: el Panel
 *  de ventas y el de planogramas). */
export function pestanasPara(esAdmin: boolean): DefPestana[] {
  return PESTANAS.filter((p) => puedeAbrir(p.modulos[0], esAdmin));
}

/** Las vistas de adentro de una pestaña que tiene más de una pantalla de hoy:
 *  el Panel de ventas (Hoy | Indicadores) y Diseñar el plano (2D | 3D | Mis
 *  muebles). Es el mismo control que tenía el Plano (2D | 3D | Muebles | Caras),
 *  sin Caras, que pasó a ser la pestaña Planogramas. */
export const VISTAS_DE: Partial<Record<Pestana, readonly { modulo: Modulo; texto: string; para: string }[]>> = {
  "panel-ventas": [
    { modulo: "inicio", texto: "Hoy", para: "Lo que pide atención hoy en la sede: las cifras del día, el plano, lo que se libera y lo último que pasó" },
    { modulo: "indicadores", texto: "Indicadores", para: "Cómo va la sede: ocupación, vencimientos, contratos y lo que hay que revisar" },
  ],
  disenar: [
    { modulo: "plano", texto: "2D", para: "Dibujar la tienda vista desde arriba y editar los muebles" },
    { modulo: "plano3d", texto: "3D", para: "Mirar la tienda en 3D: recorrerla, probar productos y distribuir caras" },
    { modulo: "muebles", texto: "Mis muebles", para: "Los muebles de tu supermercado, con sus medidas: crearlos, editarlos y retirarlos" },
  ],
};

/** Las vistas de una pestaña para ese rol. Quien administra, con el Panel de
 *  ventas (etapa 5 A), ve «Panel | Indicadores»: el Panel reemplaza a «Hoy».
 *  Quien monta sigue con «Hoy | Indicadores». */
export function vistasDe(p: Pestana | null, esAdmin: boolean): readonly { modulo: Modulo; texto: string; para: string; ruta?: string }[] | undefined {
  if (!p) return undefined;
  if (p === "panel-ventas" && esAdmin) {
    return [
      { modulo: "inicio", texto: "Panel", para: "Cómo van tus ventas: lo que te toca, lo que espera a otros, los contratos y el valor contratado", ruta: RUTA_PANEL_DE_VENTAS },
      ...(VISTAS_DE["panel-ventas"] ?? []).filter((v) => v.modulo !== "inicio"),
    ];
  }
  // El Panel de planogramas (etapa 5 E): para quien administra, «Panel |
  // Montajes». Montajes es la lista de hoy (nada de lo que hace queda sin
  // camino); quien monta sigue sólo con Montajes.
  if (p === "panel-planogramas" && esAdmin) {
    return [
      { modulo: "montajes", texto: "Panel", para: "Cómo van tus planogramas: lo que te toca, lo que espera a otros y el armado de cada cara", ruta: RUTA_PANEL_DE_PLANOGRAMAS },
      { modulo: "montajes", texto: "Montajes", para: "La lista de montajes de hoy: contratos y planogramas, con sus fotos", ruta: RUTA_DE.montajes },
    ];
  }
  // Planogramas (etapa F9): para quien administra, las páginas nuevas y, como
  // otra vista, Plano › Caras de hoy (todo lo que hace sigue con camino).
  if (p === "planogramas" && esAdmin) {
    return [
      { modulo: "caras", texto: "Planogramas", para: "Hacer los planogramas de las caras que lo llevan: productos, ubicación, sugerencias, guía y publicar", ruta: RUTA_PLANOGRAMAS },
      { modulo: "caras", texto: "Caras", para: "La lista de caras de hoy, con el editor de siempre", ruta: RUTA_DE.caras },
    ];
  }
  return VISTAS_DE[p];
}

/**
 * Cada entrada del menú lateral de hoy y adónde quedó con el diseño nuevo. Es
 * la lista que el dueño pidió («nada que funcione hoy puede quedar sin
 * camino») y la que asevera `probar-estructura`: cada módulo de hoy tiene una
 * pestaña, o queda en Configuración o en el menú del avatar.
 *
 * Al cierre de la etapa 5 (5 F) dice dónde quedó para quien administra, ya con
 * los dos paneles. Quien monta, desde la ronda 20 (decisión 9 A), sólo tiene su
 * app (`/monta`): lo suyo dice dónde le quedó (`quienMonta`).
 */
export const DONDE_QUEDO: readonly { entrada: string; modulo?: Modulo; donde: string; quienMonta?: string }[] = [
  { entrada: "Inicio", modulo: "inicio", donde: "Tus sedes (todas las sedes) y, dentro de la sede, el Panel de ventas", quienMonta: "Su app, Hoy (`/monta`)" },
  { entrada: "Contratos", modulo: "contratos", donde: "Vender (para vender) y Panel de ventas › Contratos (la tabla, la ficha del contrato, la planilla y el historial)" },
  { entrada: "Montajes", modulo: "montajes", donde: "Panel de ventas y Panel de planogramas › «Revisar el armado»; la lista de hoy, en Panel de planogramas › Montajes", quienMonta: "Su app, «Hoy · Enviadas · Avisar» (`/monta`), con sólo su barra" },
  { entrada: "Planogramas", modulo: "caras", donde: "Planogramas (las páginas nuevas; la lista de hoy, en la vista «Caras»)" },
  { entrada: "Indicadores", modulo: "indicadores", donde: "Panel de ventas › Indicadores (Mapa de oportunidades, Análisis, Mapa de decisión y Diccionario)" },
  { entrada: "Plano de la sede", modulo: "plano", donde: "Diseñar el plano › 2D" },
  { entrada: "Plano de la sede · 3D", modulo: "plano3d", donde: "Diseñar el plano › 3D" },
  { entrada: "Mis muebles", modulo: "muebles", donde: "Diseñar el plano › Mis muebles" },
  { entrada: "Tarifas", donde: "Configuración › Comercial › Tarifas" },
  { entrada: "Planes y precio", modulo: "planes", donde: "Menú del avatar › Planes y precio" },
  { entrada: "Ajustes", donde: "Configuración (arriba a la derecha)" },
  { entrada: "Equipo", donde: "Configuración › Equipo" },
  { entrada: "Cuenta y suscripción", donde: "Configuración › Cuenta" },
  { entrada: "Reporte de transparencia, copia, tus datos y bitácora", donde: "Configuración › Cuenta, como hoy" },
  { entrada: "Selector de sede", donde: "Tus sedes: cambiar de sede es volver ahí («← Todas las sedes» o el logo)" },
  { entrada: "Pendientes", donde: "«Te toca a ti», las pastillas y «Datos por corregir» de cada panel (y el botón «Pendientes» de la barra)", quienMonta: "Su app: Hoy dice lo que le toca armar" },
  { entrada: "Buscar (Ctrl K), Más, Ayuda y el estado del guardado", donde: "La barra de arriba; el buscador también encuentra proveedores y contratos, y cada contrato abre su ficha" },
  { entrada: "Servicio al cliente (chat)", donde: "Abajo a la derecha, como hoy" },
];
