/**
 * Pruebas de la pantalla de ingreso: que nadie funde un supermercado por
 * error ni entre al equivocado.
 *   npm run probar:ingreso
 *
 * Sale de una pregunta del dueño de la plataforma (2026-09-23): «¿cuando el
 * dueño de una sede invite a un administrador por correo va a quedar
 * aperturando un supermercado nuevo? ¿va a entrar en el supermercado
 * equivocado?». Dos capas:
 *
 *  1. src/utils/ingreso.ts, la aritmética pura (el token del enlace, qué
 *     supermercado arranca elegido en el selector, cómo se distinguen dos
 *     supermercados que se llaman igual);
 *  2. el FUENTE de Login.tsx, firebase.ts y la consola: que las decisiones
 *     sigan cableadas donde tienen que estar. Son las pruebas «de fuente» del
 *     repo — se verifican en reversa rompiendo el fuente a mano.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const salida = join(mkdtempSync(join(tmpdir(), "ing-")), "i.mjs");
const { outputFiles } = await build({
  entryPoints: [join(raiz, "src", "utils", "ingreso.ts")],
  bundle: true, format: "esm", write: false, platform: "neutral",
});
writeFileSync(salida, outputFiles[0].text);
const I = await import(pathToFileURL(salida).href);

let hechas = 0;
const prueba = (n, fn) => {
  try { fn(); hechas++; console.log("  ok   " + n); }
  catch (e) { console.error("  FALLA " + n + "\n         " + e.message); process.exitCode = 1; }
};
const fuente = (...partes) => readFileSync(join(raiz, "src", ...partes), "utf8");

console.log("El enlace de la invitación");

prueba("lee el token de la URL del correo", () => {
  assert.equal(I.tokenDeInvitacion("?invitacion=abc-123_XY"), "abc-123_XY");
  assert.equal(I.tokenDeInvitacion("?x=1&invitacion=t0k"), "t0k");
});

prueba("sin token, o con uno vacío, no hay invitación", () => {
  assert.equal(I.tokenDeInvitacion(""), null);
  assert.equal(I.tokenDeInvitacion("?invitacion="), null);
  assert.equal(I.tokenDeInvitacion("?invitacion=%20%20"), null);
  assert.equal(I.tokenDeInvitacion("?otra=cosa"), null);
});

console.log("El selector de supermercados");

const DOS = [
  { cliente: "pepito", nombre: "Galerías", rol: "owner" },
  { cliente: "otro", nombre: "Otro", rol: "worker" },
];

prueba("arranca VACÍO: no elige el primero de la lista por la persona", () => {
  assert.equal(I.clientePreseleccionado(DOS, null), "");
});

prueba("recuerda el último al que se entró desde este navegador", () => {
  assert.equal(I.clientePreseleccionado(DOS, "otro"), "otro");
});

prueba("un recuerdo que ya no está entre las membresías no se usa", () => {
  assert.equal(I.clientePreseleccionado(DOS, "borrado"), "");
});

const rol = (r) => ({ owner: "dueño", admin: "administrador", worker: "trabajador" })[r];

prueba("dos supermercados que se leen igual se distinguen por su código", () => {
  const iguales = [
    { cliente: "galerias", nombre: "Galerías", rol: "admin" },
    { cliente: "pepito", nombre: "GALERIAS", rol: "owner" },
  ];
  assert.equal(I.etiquetaDeMembresia(iguales[0], iguales, rol), "Galerías (galerias) · administrador");
  assert.equal(I.etiquetaDeMembresia(iguales[1], iguales, rol), "GALERIAS (pepito) · dueño");
});

prueba("los que no se repiten van sólo con su nombre", () => {
  assert.equal(I.etiquetaDeMembresia(DOS[1], DOS, rol), "Otro · trabajador");
});

prueba("el nombre comparable ignora tildes, mayúsculas y signos, como el backend", () => {
  assert.equal(I.nombreComparable("  Galerías. "), "galerias");
  assert.equal(I.nombreComparable("GALERIAS"), "galerias");
  assert.equal(I.nombreComparable("Súper Éxito #2"), "superexito2");
});

console.log("Login.tsx");

const login = fuente("pages", "Login.tsx");

prueba("el token del enlace viaja a /oauth", () => {
  assert.match(login, /loginOauth\(idToken, clienteElegido, aceptaPolitica, conEnlace\)/);
  assert.match(login, /const conEnlace = invitacion && !sinEnlace\.current \? invitacion : undefined;/);
});

prueba("el 403 «sin acceso» ya no abre el formulario de fundar", () => {
  // El aviso va con `sinCliente && !fundando`; el formulario, sólo con `fundando`.
  assert.match(login, /\) : sinCliente && !fundando \? \(/);
  assert.match(login, /onClick=\{\(\) => setFundando\(true\)\}/);
  assert.doesNotMatch(login, /funde\s+el suyo ahora mismo/, "vuelve la invitación a fundar en el aviso de «sin acceso»");
});

prueba("con un enlace de invitación en la URL no se ofrece fundar", () => {
  const bloque = login.slice(login.indexOf("{!invitacion && ("), login.indexOf("Registrar un supermercado nuevo"));
  assert.ok(bloque.length > 0 && bloque.length < 1200, "el botón de fundar no está detrás de `!invitacion`");
});

prueba("los errores del enlace tienen su propio cuadro, antes que el de «sin acceso»", () => {
  const error = login.indexOf(") : errorInvitacion ? (");
  const sinAcceso = login.indexOf(") : sinCliente && !fundando ? (");
  assert.ok(error > 0 && sinAcceso > error, "el cuadro del enlace tiene que ir antes");
  assert.match(login, /const deInvitacion = esErrorDeInvitacion\(err\);/);
});

prueba("el selector usa la preselección, no el primero de la lista", () => {
  assert.match(login, /setClienteElegido\(clientePreseleccionado\(r\.membresias, leerUltimoCliente\(\)\)\)/);
  assert.doesNotMatch(login, /setClienteElegido\(r\.membresias\[0\]/);
});

console.log("Google pregunta con qué cuenta");

prueba("el popup de Google muestra siempre el selector de cuentas", () => {
  assert.match(fuente("api", "firebase.ts"), /setCustomParameters\(\{ prompt: "select_account" \}\)/);
});

console.log("La consola");

const operativo = fuente("components", "plataforma", "cartera-operativo.tsx");

prueba("«Borrar» sólo se ofrece con el cliente archivado y fuera de la base principal", () => {
  assert.match(operativo, /\{!c\.activo && !c\.base_principal && \(/);
});

prueba("borrar exige escribir el código exacto antes de habilitar el botón", () => {
  // Borrar —y mudar a una base propia, que tampoco es un clic de más— piden el código.
  assert.match(operativo, /accion === "borrar" \|\| accion === "mudar" \? valor\.toLowerCase\(\) === fila\.slug/);
  assert.match(operativo, /disabled=\{busy \|\| !valor \|\| !codigoOk\}/);
});

console.log("La configuración, sin claves compartidas");

prueba("ni la pantalla ni la API ofrecen cambiar claves compartidas", () => {
  // Pregunta del dueño (2026-10-01): «ahora que el acceso es por correo, ¿esto
  // sigue siendo necesario?». No: se entra sólo con Google o correo, y la puerta
  // que esas claves abrían en el backend se apagó (`exigir_login_legado`).
  const dashboard = fuente("pages", "Dashboard.tsx");
  for (const [nombre, texto] of [["Dashboard.tsx", dashboard], ["api/auth.ts", fuente("api", "auth.ts")]]) {
    assert.doesNotMatch(texto, /updatePasswords|["'`]\/auth\/passwords|["'`]\/auth\/login|Guardar claves/, `${nombre} volvió a ofrecer las claves compartidas`);
  }
  assert.doesNotMatch(dashboard, /Conviven con la clave compartida/);
});

console.log("La voz: el ingreso habla de ti, como el resto de la app");

prueba("Login.tsx no le habla de usted a nadie (2026-11-20)", () => {
  // La invitación decía «Ingrese con la cuenta …» y los avisos «Escríbanos
  // para que lo revisemos», en una pantalla que en el mismo cuadro decía
  // «Escribí tu correo». Sólo la landing va de usted (decisión del dueño,
  // `features/landing/outputs/copy.md` §0); el ingreso es de la app.
  const sinComentarios = login.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const usted = /\b(Ingrese|ingrese|Escríbanos|Solicite|solicite|Elija|Acepte|usted|Su cuenta|lo invitó|lo invitaron|Si no la encuentra|Va a registrar|sumarse)\b/g;
  const hallados = [...sinComentarios.matchAll(usted)].map((m) => m[0]);
  assert.deepEqual(hallados, [], `textos en usted: ${hallados.join(", ")}`);
  assert.match(login, /Entra con la cuenta/);
  assert.match(login, /Escríbenos para que/);
});

console.log("Las páginas públicas y la sesión que se cierra (pulido, 2026-11-22)");

// La política: cursivas, títulos con `id` y el ancla «derechos» de la portada.
const legal = await build({
  stdin: {
    contents: `
      import { renderToStaticMarkup } from "react-dom/server";
      import { renderMarkdownLite, anclaDelTitulo } from "../src/legal/markdownLite";
      import * as Q from "../src/legal/queCambio";
      export const pintar = (md, alias) => renderToStaticMarkup(renderMarkdownLite(md, alias));
      export { anclaDelTitulo, Q };
    `,
    resolveDir: aqui, loader: "tsx",
  },
  bundle: true, format: "esm", platform: "node", write: false, jsx: "automatic", logLevel: "silent",
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const salidaLegal = join(mkdtempSync(join(tmpdir(), "legal-")), "l.mjs");
writeFileSync(salidaLegal, legal.outputFiles[0].text);
const L = await import(pathToFileURL(salidaLegal).href);
const politica = fuente("legal", "politica-datos.md");

prueba("la política se lee sin asteriscos sueltos: las cursivas son cursivas", () => {
  const html = L.pintar(politica);
  for (const palabra of ["fantasma", "dormida", "se libera", "asesoría", "owner"]) {
    assert.match(html, new RegExp(`<em>${palabra}</em>`), `«${palabra}» no salió en cursiva`);
  }
  const texto = html.replace(/<[^>]+>/g, "");
  assert.doesNotMatch(texto, /\*\S[^*]*\S?\*/, "quedó un *asterisco* sin pintar");
  assert.equal(L.pintar("**negrita** y *cursiva*"), "<p style=\"margin:0 0 14px;color:var(--ink-2);font-size:13px;line-height:1.7\"><strong>negrita</strong> y <em>cursiva</em></p>");
  // Un asterisco suelto (con espacio) no abre una cursiva.
  assert.doesNotMatch(L.pintar("3 * 4 = 12 * 1"), /<em>/);
});

prueba("cada título tiene un id estable y #derechos lleva a la sección 7", () => {
  assert.equal(L.anclaDelTitulo("7. Derechos del titular y cómo se ejercen"), "7-derechos-del-titular-y-como-se-ejercen");
  assert.equal(L.anclaDelTitulo("**2.1** Usuarios de la plataforma"), "2-1-usuarios-de-la-plataforma");
  const pagina = fuente("pages", "PoliticaDatos.tsx");
  const alias = /const ALIAS = (\{[^}]+\})/.exec(pagina);
  assert.ok(alias, "PoliticaDatos.tsx no declara las anclas con nombre");
  const html = L.pintar(politica, Function(`return ${alias[1]}`)());
  assert.match(html, /<h2 id="7-derechos-del-titular-y-como-se-ejercen"[^>]*><span id="derechos"/);
  assert.match(html, /<h3 id="7-1-como-se-ejercen-dentro-del-sistema"/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "hay dos títulos con el mismo id");
  // La portada enlaza a ese ancla.
  assert.match(readFileSync(join(raiz, "src", "pages", "Landing", "Landing.tsx"), "utf8"), /href="\/politica-datos#derechos"/);
  assert.match(pagina, /useIrAlAncla\(\)/, "la página no busca el ancla después de dibujarse");
});

prueba("el aviso de re-aceptar dice la versión y qué cambió, de la fila del historial (§11)", () => {
  const n = L.Q.novedadesDeLaPolitica(politica);
  assert.ok(n && /^\d{4}-\d{2}-v\d+$/.test(n.version), "no encontró la versión");
  const vigente = /VERSION_POLITICA\s*=\s*"([^"]+)"/.exec(readFileSync(join(raiz, "..", "backend", "app", "models", "consentimiento.py"), "utf8"));
  assert.equal(n.version, vigente[1], "la versión del documento no es la del backend");
  assert.ok(n.texto && n.texto.length > 40, "no encontró qué cambió");
  assert.doesNotMatch(n.texto, /\*\*|`/);
  assert.match(fuente("components", "ModalConsentimiento.tsx"), /data-novedades-politica/);
});

prueba("el ingreso no corta la tarjeta: minHeight y margin auto, no height:100dvh centrado", () => {
  assert.doesNotMatch(login, /height:\s*"100dvh"/);
  assert.match(login, /minHeight: altoDeLaVentana/);
  assert.match(login, /margin: enHoja \? undefined : "auto"/);
  assert.match(login, /<ConEscala \/>/, "el ingreso a página entera no escala como el tablero");
});

prueba("una sesión que se cierra sola lo dice en el ingreso (y desde / no va a la portada)", () => {
  const cliente = fuente("api", "client.ts");
  assert.match(cliente, /status === 401\) \{\s*sesionCerradaSola\(\)/);
  assert.match(cliente, /replaceState\(null, "", "\/login"\)/);
  assert.match(cliente, /sessionStorage\.setItem\(LLAVE_SESION_CERRADA/);
  assert.match(login, /leerSesionCerrada\(\)/);
  assert.match(login, /Tu sesión se cerró/);
});

prueba("el modo registro tiene título y un token que no sirve se dice en palabras", () => {
  assert.match(login, /fbMode === "registro" && \(\s*<h2[^>]*>\s*Crear una cuenta/);
  assert.match(login, /setAltaError\(errorDeIdentidad\(err/);
  assert.match(login, /No pudimos confirmar tu cuenta/);
});

console.log(`\n${hechas} pruebas`);
