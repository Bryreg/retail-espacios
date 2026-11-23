/**
 * Lo común del grabador: abrir Chromium, entrar a la copia local de la app con
 * la sesión ya puesta (igual que docs/manuales/herramientas/comun.cjs) y firmar
 * el enlace de montaje. No guarda nada fuera de la carpeta del video.
 */
const path = require("node:path");
const fs = require("node:fs");
const { createHmac, randomBytes } = require("node:crypto");
const NM = process.env.VIDEO_NODE_MODULES || "/home/user/retail-espacios/frontend/node_modules";
const { chromium } = require(path.join(NM, "playwright"));

const PUERTO = Number(process.env.VIDEO_PUERTO || 8815);
const BASE = `http://127.0.0.1:${PUERTO}`;
const SECRETO = "manual-solo-para-la-base-descartable-de-las-capturas-xxxxxxxxxxxx";
const CLAVES = { admin: "admin-manual", worker: "trabajador-manual" };
const CHROMIUM = process.env.VIDEO_CHROMIUM || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";

function lanzar(args = []) {
  return chromium.launch({
    executablePath: CHROMIUM,
    args: ["--lang=es-CO", "--font-render-hinting=none", "--force-color-profile=srgb", ...args],
    env: { ...process.env, LANG: "es_CO.UTF-8", LANGUAGE: "es_CO" },
  });
}

async function entrar(rol) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: CLAVES[rol] }),
  });
  if (!r.ok) throw new Error(`login ${rol}: ${r.status}`);
  return r.json();
}

/** Una ventana con la sesión del rol puesta. `sede`: la sede sembrada. */
async function abrir(nav, rol, { celular = false, escala = 3, ancho = 1280, alto = 720, sede = "PRINCIPAL" } = {}) {
  const opciones = celular
    ? { viewport: { width: celular.ancho || 390, height: celular.alto || 844 }, deviceScaleFactor: escala, isMobile: true, hasTouch: true }
    : { viewport: { width: ancho, height: alto }, deviceScaleFactor: escala };
  const contexto = await nav.newContext({ ...opciones, locale: "es-CO", timezoneId: "America/Bogota", baseURL: BASE, colorScheme: "light", reducedMotion: "reduce" });
  let sesion = null;
  if (rol) {
    sesion = await entrar(rol);
    await contexto.addInitScript(([ses, sede]) => {
      if (sessionStorage.getItem("video-sembrada")) return;
      sessionStorage.setItem("video-sembrada", "1");
      localStorage.setItem("retail-auth-v1", JSON.stringify({
        state: { token: ses.token, role: ses.role, cliente: ses.cliente, clienteNombre: ses.cliente_nombre,
          rolCliente: null, email: null, nombre: null, avisoCuenta: null, pedirConsentimiento: false, plataforma: false },
        version: 0,
      }));
      localStorage.setItem("retail-fixtures-v1", JSON.stringify({ state: { sede, sedes: [sede], clienteCache: ses.cliente }, version: 0 }));
      localStorage.setItem("recabra-config-inicial-vista", "1");
    }, [sesion, sede]);
  }
  const page = await contexto.newPage();
  page.setDefaultTimeout(20_000);
  return { contexto, page, sesion };
}

/** El enlace del correo de montaje, firmado como lo firma el servidor. */
function enlaceDeMontaje(codigo, contrato, cliente = "galerias") {
  const b64 = (x) => Buffer.from(x).toString("base64url");
  const cabecera = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const cuerpo = b64(JSON.stringify({ role: "montaje", code: codigo.toUpperCase(), cliente, contrato,
    exp: Math.floor(Date.now() / 1000) + 30 * 86400, jti: randomBytes(16).toString("hex") }));
  const firma = createHmac("sha256", SECRETO).update(`${cabecera}.${cuerpo}`).digest("base64url");
  return `/?montar=${encodeURIComponent(codigo)}&t=${cabecera}.${cuerpo}.${firma}`;
}

async function api(token, metodo, ruta, cuerpo) {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { authorization: "Bearer " + token, ...(cuerpo ? { "content-type": "application/json" } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${(await r.text()).slice(0, 300)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

module.exports = { chromium, lanzar, abrir, entrar, enlaceDeMontaje, api, BASE, PUERTO, fs, path };
