/**
 * Lo común del grabador: abrir Chromium, fundar el supermercado del video,
 * entrar a la copia local de la app con la sesión ya puesta y firmar el enlace
 * de montaje como lo firma el servidor. No guarda nada fuera de la carpeta del video.
 */
const path = require("node:path");
const fs = require("node:fs");
const { createHmac, randomBytes } = require("node:crypto");
const NM = process.env.VIDEO_NODE_MODULES || "/home/user/retail-espacios/frontend/node_modules";
const { chromium } = require(path.join(NM, "playwright"));

const PUERTO = Number(process.env.VIDEO_PUERTO || 8941);
const BASE = `http://127.0.0.1:${PUERTO}`;
const SECRETO = process.env.VIDEO_JWT || "video-solo-para-la-base-descartable-de-la-grabacion-xxxxxxxxxxxxxxxx";
const CHROMIUM = process.env.VIDEO_CHROMIUM || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
const DIR = process.env.VIDEO_DIR || path.resolve(__dirname, "..");
const TMP = process.env.VIDEO_TMP || path.join(DIR, "tmp");
const ARCHIVO_SESION = path.join(TMP, `sesion-${PUERTO}.json`);

function lanzar(args = []) {
  return chromium.launch({
    executablePath: CHROMIUM,
    args: ["--lang=es-CO", "--font-render-hinting=none", "--force-color-profile=srgb", ...args],
    env: { ...process.env, LANG: "es_CO.UTF-8", LANGUAGE: "es_CO" },
  });
}

/** El día de hoy en Colombia, que es el que usa el servidor. */
const hoyEnColombia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

async function api(token, metodo, ruta, cuerpo) {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(cuerpo ? { "content-type": "application/json" } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${(await r.text()).slice(0, 300)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** El token de identidad de prueba de `frontend/e2e/app_e2e.py`: dice quién es. */
const tokenDePrueba = (correo) => `e2e:uid-${correo.replace(/[^a-z0-9]/gi, "-")}:${correo}`;

/** La sesión del dueño del supermercado del video (la deja `fundar.cjs`). */
function sesionFundada() {
  if (!fs.existsSync(ARCHIVO_SESION)) throw new Error(`No hay supermercado fundado (${ARCHIVO_SESION}): corre levantar.sh`);
  return JSON.parse(fs.readFileSync(ARCHIVO_SESION, "utf8"));
}

/** Una ventana con la sesión puesta (o sin sesión: el celular de quien monta). */
async function abrir(nav, sesion, { celular = false, escala = 2, ancho = 1600, alto = 900, sede = "EJEMPLO" } = {}) {
  const opciones = celular
    ? { viewport: { width: celular.ancho || 390, height: celular.alto || 844 }, deviceScaleFactor: escala, isMobile: true, hasTouch: true }
    : { viewport: { width: ancho, height: alto }, deviceScaleFactor: escala };
  const contexto = await nav.newContext({ ...opciones, locale: "es-CO", timezoneId: "America/Bogota", baseURL: BASE, colorScheme: "light", reducedMotion: "reduce" });
  if (sesion) {
    // Como la deja el ingreso (`frontend/e2e/sembrar.ts` › `sesionDeCuenta`), con la
    // sede elegida y sin la bandeja de Pendientes ni la tarjeta del primer día.
    await contexto.addInitScript(([ses, sede, hoy]) => {
      if (sessionStorage.getItem("video-sembrada")) return;
      sessionStorage.setItem("video-sembrada", "1");
      localStorage.setItem("retail-auth-v1", JSON.stringify({
        state: { token: ses.token, role: ses.role, cliente: ses.cliente, clienteNombre: ses.cliente_nombre,
          rolCliente: ses.rol_cliente ?? null, email: ses.email, nombre: null, avisoCuenta: null,
          pedirConsentimiento: false, pedirTerminos: null, plataforma: !!ses.plataforma },
        version: 0,
      }));
      localStorage.setItem("retail-fixtures-v1", JSON.stringify({ state: { sede, sedes: [sede], clienteCache: ses.cliente }, version: 0 }));
      localStorage.setItem("recabra-pendientes-del-dia", hoy);
      localStorage.setItem("recabra-config-inicial-vista", "1");
      localStorage.setItem(`recabra-config-inicial-oculta:${ses.cliente ?? "-"}`, "1");
    }, [sesion, sede, hoyEnColombia()]);
  }
  const page = await contexto.newPage();
  page.setDefaultTimeout(20_000);
  return { contexto, page, sesion };
}

/** El enlace del correo de montaje, firmado como lo firma el servidor
 *  (`auth.create_mount_token`): en la grabación no sale ningún correo. */
function enlaceDeMontaje(codigo, contrato, cliente) {
  const b64 = (x) => Buffer.from(x).toString("base64url");
  const cabecera = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const cuerpo = b64(JSON.stringify({ role: "montaje", code: codigo.toUpperCase(), cliente, contrato,
    exp: Math.floor(Date.now() / 1000) + 30 * 86400, jti: randomBytes(16).toString("hex") }));
  const firma = createHmac("sha256", SECRETO).update(`${cabecera}.${cuerpo}`).digest("base64url");
  return `/?montar=${encodeURIComponent(codigo)}&t=${cabecera}.${cuerpo}.${firma}`;
}

module.exports = { chromium, lanzar, abrir, enlaceDeMontaje, api, tokenDePrueba, sesionFundada, hoyEnColombia, BASE, PUERTO, DIR, TMP, ARCHIVO_SESION, fs, path };
