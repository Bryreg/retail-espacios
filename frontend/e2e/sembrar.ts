/**
 * La siembra de los recorridos E2E: TODO por la API real, como lo haría la
 * pantalla (nada escrito a mano en la base, nada en la base del repo). Cada
 * recorrido arma su propia sede con un nombre único, así los recorridos no se
 * pisan entre sí aunque compartan el servidor.
 */
import { createHmac, randomBytes } from "node:crypto";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { JWT_SECRET_E2E, OPERADORA_E2E, PUERTO_ALTAS_E2E, PUERTO_CHAT_E2E, PUERTO_ERP_E2E, PUERTO_SEDES_E2E, PUERTO_SIESA_E2E, PUERTO_WOMPI_E2E, SLUG_SEDES_E2E, SLUG_WOMPI_E2E, TRANSFERENCIA_E2E, WOMPI_E2E } from "./constantes.mjs";

export const CLAVE_ADMIN = process.env.E2E_ADMIN_PASSWORD || "clave-admin-e2e";
export const CLAVE_WORKER = process.env.E2E_WORKER_PASSWORD || "clave-worker-e2e";

export interface Sesion {
  token: string;
  role: "admin" | "worker";
  cliente: string;
  cliente_nombre: string;
}

/** El ingreso por clave (`LOGIN_LEGADO=1`, sólo en la prueba). */
export async function entrar(api: APIRequestContext, rol: "admin" | "worker"): Promise<Sesion> {
  const r = await api.post("/api/auth/login", { data: { password: rol === "admin" ? CLAVE_ADMIN : CLAVE_WORKER } });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

const con = (s: Sesion) => ({ Authorization: `Bearer ${s.token}` });

/** Deja la sesión en el navegador como la deja el ingreso (`retail-auth-v1`),
 *  y la sede elegida en el plano, ANTES de que cargue la app. */
export async function sesionEnElNavegador(page: Page, s: Sesion, sede?: string) {
  await page.addInitScript(([ses, sedeElegida]) => {
    // Sólo la primera vez de cada pestaña: un «Salir» o un 401 a mitad del
    // recorrido no tienen que resucitar la sesión al recargar.
    if (sessionStorage.getItem("e2e-sembrada")) return;
    sessionStorage.setItem("e2e-sembrada", "1");
    localStorage.setItem("retail-auth-v1", JSON.stringify({
      state: {
        token: ses.token, role: ses.role, cliente: ses.cliente, clienteNombre: ses.cliente_nombre,
        rolCliente: null, email: null, nombre: null, avisoCuenta: null, pedirConsentimiento: false, plataforma: false,
      },
      version: 0,
    }));
    if (sedeElegida) {
      // `clienteCache`: si no, `scopeToCliente` descarta lo local (y la sede
      // elegida) por creerlo de otro supermercado.
      localStorage.setItem("retail-fixtures-v1", JSON.stringify({ state: { sede: sedeElegida, sedes: [sedeElegida], clienteCache: ses.cliente }, version: 0 }));
    }
  }, [s, sede ?? ""] as const);
}

/** Un nombre de sede propio de cada recorrido (mayúsculas, sin espacios).
 *  Lleva la marca `0` antes de su sufijo: así `plano()` sabe cuáles son de
 *  prueba (las fijas, «EJEMPLO», «CENTRO», «NAVE»…, no tienen dígitos). */
export function sedeUnica(prefijo: string): string {
  return `${prefijo}0${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

/** Las sedes de `sedeUnica`. */
export const esSedeDePrueba = (sede: string) => /^[A-Z]+0[0-9A-Z]{4}$/.test(sede);

/** La lista de sedes admite hasta 100 (`schemas/layout.py`). Cada recorrido
 *  agrega la suya y nadie la saca: con todos los recorridos de una corrida la
 *  lista pasaba de 100 y el guardado contestaba 422. Al pasar de este tope se
 *  sacan las de prueba MÁS VIEJAS (las del principio de la lista: se agregan
 *  al final), nunca las fijas ni la que se está agregando. Las que quedan son
 *  las más nuevas, que son las de los recorridos que están corriendo. */
export const TOPE_DE_SEDES_EN_LOS_RECORRIDOS = 60;

export function sedesConLaNueva(actuales: readonly string[], sede: string, tope = TOPE_DE_SEDES_EN_LOS_RECORRIDOS): string[] {
  const sedes = [...new Set([...actuales, sede])];
  let sobran = sedes.length - tope;
  return sobran <= 0 ? sedes : sedes.filter((x) => !(sobran > 0 && x !== sede && esSedeDePrueba(x) && sobran-- > 0));
}

export interface Mueble {
  id: string; code: string; sede: string; type: string; label: string;
  cx: number; cz: number; rotY: number; w: number; d: number; h: number; color: string;
  [k: string]: unknown;
}

/** Una góndola doble entera (sin partes): se vende por cara. */
export const gondola = (sede: string, code: string, cx: number): Mueble => ({
  id: `f-${sede}-${code}`, code, sede, type: "gondola", gondolaType: "double", label: `Góndola ${code}`,
  cx, cz: 3, rotY: 0, w: 2.4, d: 0.9, h: 1.8, color: "#818cf8",
});

/** Una góndola que se vende por participación (% de la cara). */
export const gondolaPorParticipacion = (sede: string, code: string, cx: number): Mueble => ({
  ...gondola(sede, code, cx), partes: { division: "participacion" },
});

/** El plano de la sede y la lista de sedes (para que la app la ofrezca). */
export async function plano(api: APIRequestContext, s: Sesion, sede: string, muebles: Mueble[]) {
  const r = await api.put(`/api/layout/${encodeURIComponent(sede)}`, {
    headers: con(s), data: { fixtures: muebles, base_updated_at: null },
  });
  expect(r.status(), await r.text()).toBe(200);
  const actual = await (await api.get("/api/layout/settings", { headers: con(s) })).json();
  const sedes = sedesConLaNueva(actual.sedes ?? [], sede);
  const r2 = await api.put("/api/layout/settings", {
    headers: con(s), data: { sedes, catalog_labels: actual.catalog_labels ?? {}, base_updated_at: actual.updated_at ?? null },
  });
  expect([200, 409], await r2.text()).toContain(r2.status());
}

/** El día de hoy en Colombia, que es el que usa el servidor. Con la fecha UTC
 *  del runner, de 19:00 a 24:00 de Colombia las pruebas esperaban «mañana». */
/**
 * Clic en la cara A de una góndola doble del plano 2D (sin girar, la franja
 * del frente va al sur: es la mitad de abajo).
 *
 * Espera primero a que el plano quede quieto (`data-encuadrada`): al abrir,
 * el plano se encuadra solo una vez, un instante después de que llegan los
 * muebles, y cambia de tamaño. Medir antes y hacer clic después caía en la
 * otra cara (la ficha decía «Disponible» en vez de «Reservado», de vez en
 * cuando). Medir y hacer clic van después de esa marca.
 */
export async function clicEnLaCaraA(page: Page, mueble: Locator) {
  await expect(page.locator(".plano2d[data-encuadrada]")).toBeVisible();
  const caja = await mueble.boundingBox();
  expect(caja).not.toBeNull();
  await mueble.click({ position: { x: caja!.width / 2, y: caja!.height - 4 } });
}

export const hoyEnColombia = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

export const isoDentroDe = (dias: number): string => {
  const d = new Date(`${hoyEnColombia()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/** Un contrato entero por la misma ruta que «Guardar contrato» de Vender. */
export async function venderEntera(api: APIRequestContext, s: Sesion, sede: string, espacio: string, o: {
  proveedor: string; valor: number; desde?: string; hasta?: string;
}) {
  const r = await api.post("/api/contratos/vender", {
    headers: con(s),
    data: {
      sede, proveedor: o.proveedor, correo: "compras@ejemplo.co", marca: o.proveedor, tipo: "contrato",
      desde: o.desde ?? isoDentroDe(-5), hasta: o.hasta ?? isoDentroDe(60),
      lineas: [{ espacio, valor: o.valor, modo_precio: "total", valor_tecleado: o.valor }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

/** Un contrato por participación (% de la cara), como lo guarda Vender. */
export async function venderParticipacion(api: APIRequestContext, s: Sesion, sede: string, cara: string, o: {
  proveedor: string; puntosBasicos: number; valor: number; desde?: string; hasta?: string;
}) {
  const r = await api.post("/api/contratos/vender", {
    headers: con(s),
    data: {
      sede, proveedor: o.proveedor, correo: "compras@ejemplo.co", marca: o.proveedor, tipo: "contrato",
      desde: o.desde ?? isoDentroDe(-5), hasta: o.hasta ?? isoDentroDe(60),
      lineas: [{
        participacion: { cara, puntos_basicos: o.puntosBasicos, renueva: null },
        valor: o.valor, modo_precio: "total", valor_tecleado: o.valor,
      }],
    },
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

export const conSesion = con;

/** El enlace del correo de montaje (`/?montar=…&t=…`), firmado como lo firma
 *  `bulk_leases._enlace_de_montaje` (`auth.create_mount_token`): en la prueba
 *  no sale ningún correo, así que se arma acá con el secreto de la prueba. */
export function enlaceDeMontaje(codigo: string, cliente: string, contrato: number): string {
  const b64 = (x: string | Buffer) => Buffer.from(x).toString("base64url");
  const cabecera = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const cuerpo = b64(JSON.stringify({
    role: "montaje", code: codigo.toUpperCase(), cliente, contrato,
    exp: Math.floor(Date.now() / 1000) + 30 * 86400, jti: randomBytes(16).toString("hex"),
  }));
  const firma = createHmac("sha256", JWT_SECRET_E2E).update(`${cabecera}.${cuerpo}`).digest("base64url");
  return `/?montar=${encodeURIComponent(codigo)}&t=${cabecera}.${cuerpo}.${firma}`;
}

/** Lo que dice la base de un espacio (lo que lee el plano). */
export async function comercial(api: APIRequestContext, s: Sesion): Promise<Record<string, {
  status: string; supplierName?: string; negotiatedValue?: number | null; endDate?: string; leaseId?: number;
}>> {
  const r = await api.get("/api/spaces/comercial", { headers: con(s) });
  expect(r.status()).toBe(200);
  return r.json();
}

// ─── Los recorridos con cuentas (el plan gratis, 2026-11-23) ────────────────
//
// Van contra el SEGUNDO servidor (`servidor.mjs` con `E2E_ALTAS=1`, que es
// `app_e2e.py`): ahí el alta y el ingreso con cuenta andan sin Firebase, con
// un token de prueba que dice quién es (`e2e:<uid>:<correo>`). Un recorrido
// de éstos pone `test.use({ baseURL: URL_ALTAS })`.


export const URL_ALTAS = `http://127.0.0.1:${PUERTO_ALTAS_E2E}`;
/** El servidor con el pago en línea encendido (Wompi simulado). */
export const URL_WOMPI = `http://127.0.0.1:${PUERTO_WOMPI_E2E}`;
/** El servidor con el chat de servicio al cliente encendido. */
export const URL_CHAT = `http://127.0.0.1:${PUERTO_CHAT_E2E}`;
/** El servidor con la integración con el ERP encendida. */
export const URL_ERP = `http://127.0.0.1:${PUERTO_ERP_E2E}`;
/** El sexto: el cobro por sede encendido (2026-11-27). */
export const URL_SEDES = `http://127.0.0.1:${PUERTO_SEDES_E2E}`;
/** El séptimo servidor: el conector Siesa encendido contra un Siesa simulado. */
export const URL_SIESA = `http://127.0.0.1:${PUERTO_SIESA_E2E}`;
export const SLUG_SEDES = SLUG_SEDES_E2E;
export const SECRETO_DE_EVENTOS_E2E = WOMPI_E2E.WOMPI_EVENTS_SECRET;
export const SLUG_WOMPI = SLUG_WOMPI_E2E;
export const OPERADORA = OPERADORA_E2E;
export const TRANSFERENCIA = TRANSFERENCIA_E2E;

export interface SesionDeCuenta extends Sesion {
  rol_cliente: "owner" | "admin" | "worker" | null;
  email: string;
  plataforma?: boolean;
}

const tokenDePrueba = (correo: string) => `e2e:uid-${correo.replace(/[^a-z0-9]/gi, "-")}:${correo}`;

/** Un código de supermercado propio de cada recorrido (minúsculas). */
export function slugUnico(prefijo: string): string {
  return `${prefijo}${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 36).toString(36)}`.toLowerCase();
}

/** Funda un supermercado por el alta de verdad: quien lo funda queda de dueño. */
export async function fundar(api: APIRequestContext, slug: string, nombre: string, correo: string): Promise<SesionDeCuenta> {
  const r = await api.post("/api/clientes/alta", {
    data: { id_token: tokenDePrueba(correo), slug, nombre, acepta_politica: true },
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

/** Entra con su cuenta (canjea la invitación que tenga a su correo). */
export async function entrarConCuenta(api: APIRequestContext, correo: string, cliente?: string): Promise<SesionDeCuenta> {
  const r = await api.post("/api/auth/oauth", {
    data: { id_token: tokenDePrueba(correo), acepta_politica: true, ...(cliente ? { cliente } : {}) },
  });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

/** El dueño invita a una persona a su supermercado. */
export async function invitar(api: APIRequestContext, s: Sesion, correo: string, rol: "admin" | "worker") {
  const r = await api.post("/api/usuarios/invitar", { headers: con(s), data: { email: correo, rol } });
  expect(r.status(), await r.text()).toBe(200);
}

/** Deja en el navegador la sesión de una persona con cuenta, como la deja el
 *  ingreso, con la sede elegida y sin los avisos del primer día. */
export async function sesionDeCuenta(page: Page, s: SesionDeCuenta, sede?: string) {
  await page.addInitScript(([ses, sedeElegida]) => {
    if (sessionStorage.getItem("e2e-sembrada")) return;
    sessionStorage.setItem("e2e-sembrada", "1");
    localStorage.setItem("retail-auth-v1", JSON.stringify({
      state: {
        token: ses.token, role: ses.role, cliente: ses.cliente, clienteNombre: ses.cliente_nombre,
        rolCliente: ses.rol_cliente ?? null, email: ses.email, nombre: null, avisoCuenta: null,
        pedirConsentimiento: false, pedirTerminos: null, plataforma: !!ses.plataforma,
      },
      version: 0,
    }));
    localStorage.setItem("recabra-pendientes-del-dia", new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()));
    if (sedeElegida) {
      localStorage.setItem("retail-fixtures-v1", JSON.stringify({ state: { sede: sedeElegida, sedes: [sedeElegida], clienteCache: ses.cliente }, version: 0 }));
    }
  }, [s, sede ?? ""] as const);
}

/** La cabecera de una sesión, para los pedidos directos a la API. */
export const cabecera = (s: Sesion) => con(s);

/**
 * La libreta de avisos (Configuración › Equipo) de UNA sede. La libreta es del
 * supermercado y `PUT /api/notifications/contacts` la reemplaza entera: dos
 * recorridos que la escriben a la vez se pisan, y el último borra la sede del
 * otro (PR 167: «Volver a mandarlo a armar» quedaba apagado porque otro
 * recorrido había borrado a quien monta). Se escribe sólo la sede pedida, sobre
 * lo que hay, y se comprueba que quedó; si otro la pisó, se vuelve a escribir.
 */
export async function libretaDeLaSede(api: APIRequestContext, s: Sesion, sede: string,
  quien: { admin?: string[]; mercaderista: string[] }, gerente?: string[]) {
  const igual = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x) => b.includes(x));
  for (let i = 0; i < 30; i++) {
    const r = await api.get("/api/notifications/contacts", { headers: con(s) });
    const libreta = await r.json();
    // Una sede sin nadie no se guarda: falta en la libreta, y eso es «vacía».
    const suya = libreta.by_sede?.[sede] ?? { admin: [], mercaderista: [] };
    if (igual(suya.mercaderista, quien.mercaderista) && igual(suya.admin, quien.admin ?? [])
      && (!gerente || gerente.every((g) => (libreta.gerente ?? []).includes(g)))) return;
    await api.put("/api/notifications/contacts", { headers: con(s), data: {
      gerente: [...new Set([...(libreta.gerente ?? []), ...(gerente ?? [])])],
      by_sede: { ...(libreta.by_sede ?? {}), [sede]: { admin: quien.admin ?? [], mercaderista: quien.mercaderista } } } });
    await new Promise((x) => setTimeout(x, 50 + Math.random() * 250));
  }
  throw new Error(`La libreta de ${sede} no quedó escrita`);
}
