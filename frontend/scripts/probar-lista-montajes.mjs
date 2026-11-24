/**
 * Pruebas de Montajes en una sola lista (rediseño UX 2026-10, etapa 7).
 *   npm run probar:lista-montajes
 *
 *  · El estado PRECISO de un contrato sale de su último reporte, de su
 *    verificación y de si su aviso todavía espera la planometría o la zona;
 *    quien no administra no sabe de avisos y lee «Sin montar».
 *  · Cada estado cae en UN filtro, y la cuenta de cada filtro suma lo mismo
 *    que «Todos».
 *  · Un planograma «por revisar» es «Montado, sin verificar»; «no se pudo» es
 *    «No realizado».
 *  · Quien trabaja en la tienda no verifica ni ve la lista de avisos que
 *    esperan, y la pantalla no lleva plata.
 *  · Lo de antes sigue: el enlace del correo abre el espacio, «Corregir el
 *    reporte» y el formulario con la cámara.
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const leer = (...p) => readFileSync(join(raiz, "src", ...p), "utf8");
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");

async function cargar(entrada) {
  const salida = join(mkdtempSync(join(tmpdir(), "mj-")), "m.mjs");
  const { outputFiles } = await build({ entryPoints: [join(raiz, "src", entrada)], bundle: true, format: "esm", write: false, platform: "neutral" });
  writeFileSync(salida, outputFiles[0].text);
  return import(pathToFileURL(salida).href);
}

let fallas = 0, n = 0;
async function prueba(nombre, fn) {
  n++;
  try { await fn(); console.log(`  ok   ${nombre}`); }
  catch (e) { fallas++; console.log(`  FALLA ${nombre}\n         ${e.message.split("\n").join("\n         ")}`); }
}

const M = await cargar("utils/montajes.ts");
console.log("Montajes en una sola lista");

await prueba("el estado de un contrato: reporte, verificación y aviso", () => {
  const { estadoDelContrato: e } = M;
  const espera = (p, d) => ({ falta_planometria: p, falta_distribucion: d });
  assert.equal(e(undefined, undefined), "sin_montar");        // quien no administra
  assert.equal(e(undefined, null), "aviso_enviado");
  assert.equal(e(undefined, espera(true, false)), "falta_planometria");
  assert.equal(e(undefined, espera(true, true)), "falta_planometria");
  assert.equal(e(undefined, espera(false, true)), "falta_zona");
  assert.equal(e(undefined, espera(false, false)), "sin_montar");
  assert.equal(e({ estado: "montado" }, null), "sin_verificar");
  assert.equal(e({ estado: "montado", verificacion: null }, null), "sin_verificar");
  assert.equal(e({ estado: "montado", verificacion: { resultado: "coincide" } }, null), "coincide");
  assert.equal(e({ estado: "montado", verificacion: { resultado: "no_coincide" } }, null), "no_coincide");
  // El reporte manda sobre el aviso: ya se montó, aunque la planometría falte.
  assert.equal(e({ estado: "no_montado" }, espera(true, false)), "no_realizado");
});

await prueba("el planograma usa las mismas palabras", () => {
  const { estadoDelPlanograma: e } = M;
  assert.deepEqual(["sin_montar", "por_revisar", "no_se_pudo", "no_coincide", "coincide"].map(e),
    ["sin_montar", "sin_verificar", "no_realizado", "no_coincide", "coincide"]);
});

await prueba("cada estado va a un filtro y las cuentas suman «Todos»", () => {
  const todos = Object.keys(M.TEXTO_DEL_ESTADO);
  assert.equal(todos.length, 8);
  const filtros = new Set(M.FILTROS_DE_MONTAJES.map((f) => f.id));
  for (const e of todos) assert.ok(filtros.has(M.filtroDe(e)), e);
  // «Hay que corregir» (2026-11-22): un «no coincide» estaba adentro de
  // «Verificado»; y «No se pudo», la palabra de la tabla de Contratos.
  assert.deepEqual(M.FILTROS_DE_MONTAJES.map((f) => f.texto), ["Todos", "Sin montar", "Hay que corregir", "No se pudo", "Montado, sin verificar", "Verificado", "Más adelante"]);
  const c = M.cuentaPorFiltro(todos);
  assert.deepEqual(c, { todos: 8, sin_montar: 4, corregir: 1, sin_verificar: 1, no_realizado: 1, verificado: 1, mas_adelante: 0 });
  assert.equal(c.sin_montar + c.corregir + c.sin_verificar + c.no_realizado + c.verificado, c.todos);
  assert.equal(M.filtroDe("no_coincide"), "corregir");
  assert.equal(M.TEXTO_DEL_ESTADO.no_coincide, "No coincide: hay que corregir");
  assert.equal(M.TEXTO_DEL_ESTADO.no_realizado, "No se pudo");
  assert.deepEqual(todos.filter(M.montajeAResolver).sort(),
    ["aviso_enviado", "falta_planometria", "falta_zona", "no_coincide", "no_realizado", "sin_montar"]);
});

await prueba("la tabla de Contratos y la ficha dicen «No coincide» (antes, «Montado» en verde)", () => {
  assert.deepEqual(M.chipDelMontaje(undefined), { color: "var(--ink-4)", texto: "Sin montar" });
  assert.deepEqual(M.chipDelMontaje({ estado: "no_montado" }), { color: "var(--ocupado)", texto: "No se pudo" });
  assert.deepEqual(M.chipDelMontaje({ estado: "montado", verificacion: { resultado: "no_coincide" } }), { color: "var(--warning)", texto: "No coincide" });
  assert.deepEqual(M.chipDelMontaje({ estado: "montado", verificacion: { resultado: "coincide" } }), { color: "var(--libre)", texto: "Montado" });
  const tablero = sinComentarios(leer("pages/DashboardView.tsx"));
  assert.match(tablero, /function MontajeChip\([\s\S]*?chipDelMontaje\(reporte\)/, "la tabla de Contratos volvió a pintar su montaje a mano");
  assert.match(sinComentarios(leer("components/Distribucion/ParticipacionesDeLaCara.tsx")), /chipDelMontaje\(reporte\)/);
});

await prueba("UNA regla de qué cuenta: lo sin montar que empieza en más de 7 días va a «Más adelante» (2026-11-22)", () => {
  const hoy = "2026-11-22";
  assert.equal(M.DIAS_ANTES_DE_EMPEZAR, 7);
  assert.equal(M.leTocaMontar("2026-09-01", hoy), true, "lo que ya corre");
  assert.equal(M.leTocaMontar("2026-11-29", hoy), true, "lo que empieza en 7 días");
  assert.equal(M.leTocaMontar("2026-11-30", hoy), false, "lo que empieza en 8 días");
  assert.equal(M.leTocaMontar("", hoy), true);
  // El 1 dic (9 días): Montajes lo lista en «Más adelante», el Inicio no lo cuenta.
  assert.equal(M.filtroDeLaFila("falta_planometria", "2026-12-01", hoy), "mas_adelante");
  assert.equal(M.filtroDeLaFila("sin_verificar", "2026-12-01", hoy), "sin_verificar", "lo montado no depende de la fecha");
  const filas = [
    { estado: "sin_montar", desde: "2026-09-01" }, { estado: "aviso_enviado", desde: "2026-11-25" },
    { estado: "falta_planometria", desde: "2026-12-01" }, { estado: "no_realizado", desde: "2026-10-01" },
    { estado: "sin_verificar", desde: "2026-09-01" },
  ];
  const c = M.cuentaDeLasFilas(filas, hoy);
  assert.deepEqual(c, { todos: 5, sin_montar: 2, corregir: 0, sin_verificar: 1, no_realizado: 1, verificado: 0, mas_adelante: 1 });
  assert.equal(c.sin_montar + c.sin_verificar + c.no_realizado + c.verificado + c.mas_adelante, c.todos);
  const v = sinComentarios(leer("pages/MountView.tsx"));
  assert.match(v, /cuentaDeLasFilas\(filas, hoy\)/, "Montajes cuenta los filtros por su lado");
  assert.match(v, /filtroDeLaFila\(f\.estado, f\.desde, hoy\) === filtro/, "el filtro no sigue a su cuenta");
});

await prueba("qué hacer con un no realizado, según el motivo", () => {
  assert.match(M.queHacerSegunElMotivo("sin_material"), /Reclámale el material al proveedor/);
  assert.match(M.queHacerSegunElMotivo("sin_producto"), /Reclámale el producto/);
  assert.match(M.queHacerSegunElMotivo("espacio_ocupado"), /Libera el espacio/);
  assert.match(M.queHacerSegunElMotivo(null), /registra el montaje de nuevo/);
  // Al trabajador: reclamarle al proveedor es de administración, él avisa.
  for (const m of ["sin_material", "sin_producto"]) {
    assert.match(M.queHacerSegunElMotivo(m, false), /^Avísale a quien administra la sede/);
    assert.doesNotMatch(M.queHacerSegunElMotivo(m, false), /Reclámale/);
  }
  assert.match(M.queHacerSegunElMotivo("sin_material", true), /^Reclámale el material al proveedor/);
});

const vista = sinComentarios(leer("pages/MountView.tsx"));
const verificar = sinComentarios(leer("components/Montaje/VerificarMontaje.tsx"));

await prueba("una reserva no se monta ni cuenta en «Sin montar» hasta confirmarla (2026-11-20)", () => {
  const estado = {
    "CENTRO-PUN-09": { status: "occupied", reservado: true, reservaHasta: "2026-11-20" },
    "CENTRO-PUN-01": { status: "occupied" },
    // Al trabajador le llega sólo la marca.
    "CENTRO-PUN-02-EN3": { status: "occupied", reservado: true, reservaHasta: null },
  };
  assert.equal(M.tomadoPorReserva(estado, "CENTRO-PUN-09"), true);
  assert.equal(M.tomadoPorReserva(estado, "centro-pun-09 "), true);
  assert.equal(M.tomadoPorReserva(estado, "CENTRO-PUN-02-EN3"), true);
  assert.equal(M.tomadoPorReserva(estado, "CENTRO-PUN-01"), false);
  assert.equal(M.tomadoPorReserva(estado, "CENTRO-PUN-05"), false);
  // La lista de Montajes la saltea antes de armar la fila (y su estado).
  assert.match(vista, /if \(fase !== "vigente" && fase !== "pendiente"\) continue;\s*if \(tomadoPorReserva\(estadoComercial, code\)\) continue;/,
    "Montajes lista una reserva como algo por montar");
});

await prueba("quien no administra: sin verificar y sin la lista de avisos", () => {
  assert.match(vista, /if \(isAdmin\) \{\s*Promise\.all\(sedesALaVista\.map\(\(s\) => montajesPendientes\(s\)/, "la lista de avisos (de administración) se pide sin preguntar el rol");
  assert.match(vista, /puedeVerificar=\{isAdmin\}/);
  assert.match(verificar, /const puede = puedeVerificar && montado;/);
  // Adjuntar la planometría (Pendientes) es de administración.
  assert.match(leer("pages/Dashboard.tsx"), /onAbrirPendientes=\{isAdmin \? /);
});

await prueba("sin plata en Montajes", () => {
  for (const [nombre, t] of [["MountView", vista], ["VerificarMontaje", verificar], ["montajes", sinComentarios(leer("utils/montajes.ts"))]]) {
    for (const p of ["negotiatedValue", "monthly_rent", "valor", "canon", "pesos(", "tarifa"]) {
      assert.ok(!t.includes(p), `${nombre} menciona «${p}»`);
    }
  }
});

await prueba("lo de antes sigue: enlace del correo, corregir el reporte y el formulario", () => {
  assert.match(vista, /const found = pendientes\.find\(\(p\) => p\.code\.toUpperCase\(\) === code\);/);
  assert.match(vista, /Corregir el reporte/);
  assert.match(vista, /<FormularioMontaje/);
  assert.match(vista, /La lista no se pudo actualizar/);
  // El reporte del contrato anterior no cuenta para el de ahora.
  assert.match(vista, /reporteDelContrato\(porCodigo, code, cara\.startDate\)/);
  // El enlace de quien monta muestra qué corregir.
  assert.match(sinComentarios(leer("pages/Montaje.tsx")), /reportado\?\.verificacion\?\.resultado === "no_coincide"/);
});

await prueba("verificar: la planometría al lado de la foto, «no coincide» pide la nota y puede reenviar", () => {
  assert.match(verificar, /Lo pedido · planometría/);
  assert.match(verificar, /Lo que quedó · foto del montaje/);
  assert.match(verificar, /resultado === "no_coincide" && nota\.trim\(\)\.length > 0/);
  assert.match(verificar, /verificarMontaje\(reporte\.id, resultado, resultado === "no_coincide" \? nota\.trim\(\) : undefined, resultado === "no_coincide" && reenviar\)/);
  assert.equal((verificar.match(/btn-principal/g) ?? []).length, 1);
});

console.log("\nEl enlace de montaje y Montajes, pulidos para producción (2026-11-22)");

const C = await cargar("utils/codigoParaLeer.ts");
const K = await cargar("utils/canon.ts");
const MJ = await cargar("utils/enlaceDeMontaje.ts");

await prueba("los códigos se escriben como en Indicadores: «PUN-02·EN2», «GON-02·A·PC1»", () => {
  assert.equal(C.codigoParaLeer("PUN-02-EN2", false), "PUN-02·EN2");
  assert.equal(C.codigoParaLeer("GON-02-PC1", true), "GON-02·A·PC1");
  assert.equal(C.codigoParaLeer("GON-05-B", true), "GON-05·B");
  assert.equal(C.codigoParaLeer("GON-05-B", false), "GON-05·B");
  assert.equal(C.codigoParaLeer("PUN-04", false), "PUN-04");
  assert.equal(C.codigoParaLeer("GON-01", true), "GON-01·A");
  assert.match(vista, /codigo: codigoParaLeer\(p\.corto, p\.doble\)/, "Montajes volvió a la forma con guiones");
});

await prueba("una sola forma de la hora, la de Colombia: «2:49 p. m.»", () => {
  assert.equal(K.horaEnColombia("2026-11-22T19:49:00Z"), "2:49 p. m.");
  assert.equal(K.horaEnColombia("2026-11-22T14:05:00"), "9:05 a. m.", "sin zona es UTC");
  assert.equal(K.horaEnColombia("2026-11-22T05:30:00Z"), "12:30 a. m.");
  assert.equal(K.horaEnColombia("2026-11-22T17:00:00-05:00"), "5:00 p. m.");
  assert.equal(K.horaEnColombia("no"), "");
});

await prueba("un enlace cortado no dice «venció»", () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const ahora = Date.UTC(2026, 10, 22);
  const vivo = `${b64({ alg: "HS256" })}.${b64({ exp: ahora / 1000 + 3600 })}.firma`;
  const viejo = `${b64({ alg: "HS256" })}.${b64({ exp: ahora / 1000 - 60 })}.firma`;
  assert.equal(MJ.porQueNoEntra(viejo, ahora), "vencido");
  assert.equal(MJ.porQueNoEntra(vivo, ahora), "incompleto", "vigente y rechazado: le falta la firma");
  assert.equal(MJ.porQueNoEntra(vivo.slice(0, 30), ahora), "incompleto");
  assert.equal(MJ.porQueNoEntra("", ahora), "incompleto");
  const app = leer("App.tsx");
  assert.match(app, /has\("montar"\)\) \{\s*return <Pantalla><Montaje sinToken \/><\/Pantalla>;/, "?montar= sin t vuelve a la portada");
});

await prueba("Montajes: filtro «Reporte sin mandar» y «Ver qué corregir» en un no coincide", () => {
  assert.match(vista, /filtro === "sin_mandar" \? filas\.filter\(conSinMandar\)/);
  assert.match(vista, /if \(f\.estado === "no_coincide"\) return \{ texto: "Ver qué corregir"/);
  assert.match(verificar, /data-corregir-montaje/);
  assert.ok(!verificar.includes("Registrar el montaje de nuevo"), "dos nombres para registrar de nuevo");
});

/* ── Reorganización del flujo (2026-11-24): la ventana de Montajes, abierta
   donde está la persona (la bandeja de Pendientes, el Inicio de quien trabaja
   en la tienda). Lo que se abre es LO MISMO que abre la fila de Montajes, con
   el mismo verbo en el botón, y sin plata. ── */
await prueba("el botón de un montaje dice lo mismo en Montajes, en Pendientes y en el Inicio (`accionDelContrato`)", () => {
  // Lo sin reporte, con cualquiera de sus estados: «Registrar montaje».
  for (const e of ["sin_montar", "aviso_enviado", "falta_planometria", "falta_zona"]) {
    assert.equal(M.accionDelContrato(e, true), "Registrar montaje");
    assert.equal(M.accionDelContrato(e, false), "Registrar montaje");
  }
  assert.deepEqual([M.accionDelContrato("sin_verificar", true), M.accionDelContrato("sin_verificar", false)], ["Verificar montaje", "Ver registro y foto"]);
  assert.deepEqual([M.accionDelContrato("no_realizado", true), M.accionDelContrato("no_realizado", false)], ["Resolver", "Ver registro"]);
  assert.equal(M.accionDelContrato("no_coincide", true), "Ver qué corregir");
  assert.equal(M.accionDelContrato("no_coincide", false), "Ver qué corregir");
  assert.equal(M.accionDelContrato("coincide", true), "Ver registro y foto");
  // Montajes pinta esos mismos verbos en su lista (si cambia uno, cambian los dos).
  for (const t of ['return { texto: "Registrar montaje", hacer: () => setAbierto(f.pendiente!) }',
    'texto: isAdmin ? "Verificar montaje" : "Ver registro y foto"', 'texto: isAdmin ? "Resolver" : "Ver registro"',
    'return { texto: "Ver qué corregir"', 'return { texto: "Ver registro y foto", hacer: () => setMirando(f) }']) {
    assert.ok(vista.includes(t), `Montajes ya no dice «${t}»`);
  }
  // Y la frase de vuelta es la de Montajes.
  assert.equal(M.textoDelMontajeRegistrado("PUN-02", "montado"), "Listo: PUN-02 quedó reportado como montado.");
  assert.equal(M.textoDelMontajeRegistrado("PUN-02", "no_montado"), "Listo: PUN-02 quedó reportado como no montado, con el motivo.");
  assert.ok(vista.includes("`Listo: ${codigo} quedó reportado como montado.`") && vista.includes("`Listo: ${codigo} quedó reportado como no montado, con el motivo.`"),
    "Montajes dice otra cosa al volver de registrar");
});

await prueba("el montaje abierto en el sitio reusa las piezas de Montajes: ni una copia, ni plata, ni estilos propios", () => {
  const sitio = sinComentarios(leer("components/Montaje/MontajeEnElSitio.tsx"));
  assert.match(sitio, /import \{ FormularioDelTablero, fixturesDeSede, pendienteDelCodigo \} from "\.\.\/\.\.\/pages\/MountView";/);
  assert.match(sitio, /import VerificarMontaje from "\.\/VerificarMontaje";/);
  for (const exportada of ["export function FormularioDelTablero(", "export function fixturesDeSede(", "export function pendienteDelCodigo("]) {
    assert.ok(vista.includes(exportada), `Montajes ya no exporta «${exportada}»`);
  }
  // El reporte es el de ESE contrato (no el del anterior sobre el mismo espacio), como en la lista.
  assert.match(sitio, /reporteDelContrato\(reportesPorCodigo\(reportes\), item\.code, item\.desde\)/);
  // Verificar y resolver siguen siendo de administración.
  assert.match(sitio, /puedeVerificar=\{isAdmin\}/);
  // Desde Pendientes, el formulario va en un cajón encima de la bandeja (como la ficha del espacio).
  assert.match(sitio, /<Cajon etiqueta=\{`Registrar el montaje de \$\{titulo\}`\} sinCabecera capa=\{1\} ancho=\{520\} onCerrar=\{onCerrar\}>/);
  for (const p of ["negotiatedValue", "monthly_rent", "valor", "canon", "pesos(", "tarifa", "className=\"", ".css"]) {
    assert.ok(!sitio.includes(p), `MontajeEnElSitio menciona «${p}»`);
  }
});

await prueba("Pendientes resuelve los montajes en el sitio: la fila abre la ventana de Montajes y la bandeja sigue ahí", () => {
  const dv = sinComentarios(leer("pages/DashboardView.tsx"));
  // Baja a pedido (con el pedazo de Montajes), no con el tablero.
  assert.match(dv, /const MontajeEnElSitio = lazy\(\(\) => import\("\.\.\/components\/Montaje\/MontajeEnElSitio"\)\);/);
  assert.doesNotMatch(dv, /from "\.\/MountView"|from "\.\.\/components\/Montaje\/MontajeEnElSitio"/, "el tablero importa Montajes de entrada");
  // El botón de la fila: el verbo de Montajes, y abre acá (sin navegar).
  const accion = dv.slice(dv.indexOf("const accionMontajes ="), dv.indexOf("const [enfocarAlVolver"));
  assert.match(accion, /texto: accionDelContrato\(estado, isAdmin\)/);
  assert.match(accion, /onClick: \(\) => abrirMontaje\(fullSpaceCode\(entry\.fixture\.sede \|\| sede, entry\.code\), !montajeDe\(entry\)\)/);
  assert.doesNotMatch(accion, /onIrAMontajes|Ir a Montajes/, "la fila vuelve a mandar a Montajes");
  assert.ok(!dv.includes('"Ir a Montajes"'), "queda un «Ir a Montajes» en el tablero");
  // Las tres secciones de montaje de Pendientes llevan su botón.
  assert.match(dv, /accion=\{accionMontajes\(entry, "no_realizado"\)\}/, "«No se pudo montar» no tiene «Resolver»");
  assert.equal((dv.match(/accion=\{accionMontajes\(entry\)\}/g) || []).length, 2, "«Contratado sin montar» o «Montaje sin reporte» no tienen «Registrar montaje»");
  // Desde la bandeja, el formulario va en un cajón encima; el registro la esconde y al cerrarlo vuelve.
  // (Sólo una fila del Inicio, sin la bandeja, abre el formulario a pantalla entera, como Montajes.)
  assert.match(dv, /setMontajeAbierto\(\{ codigo, registrar, enCajon: desdeLaFicha \|\| useArmazon\.getState\(\)\.bandejaAbierta \|\| !inicio, desdeLaFicha, respuesta \}\);/);
  assert.match(dv, /oculto=\{guiaParaMandar !== null \|\| revisarMontajeDe !== null \|\| \(montajeAbierto !== null && !montajeAbierto\.registrar\)\}/);
  // Al registrar: el reporte entra a la lista (la fila sale) y la bandeja NO se cierra.
  const hecho = dv.slice(dv.indexOf("const montajeRegistrado ="), dv.indexOf("const cerrarMontaje ="));
  assert.match(hecho, /setMontajes\(\(prev\) => \[m, \.\.\.prev\]\);/);
  assert.match(hecho, /const enElInicio = montajeAbierto\?\.desdeLaFicha \? inicio : !montajeAbierto\?\.enCajon;\s*if \(enElInicio\) setAvisoDelInicio\(texto\); else setAvisoDeSupervision\(texto\);\s*setMontajeAbierto\(null\);/);
  assert.doesNotMatch(hecho, /cerrarBandeja|cerrarPendientes|onIrAMontajes/, "registrar un montaje cierra la bandeja o lleva a otra pantalla");
});

await prueba("el Inicio de quien trabaja en la tienda lista sus montajes con el botón de Montajes, sin plata", () => {
  const dv = sinComentarios(leer("pages/DashboardView.tsx"));
  const filas = dv.slice(dv.indexOf("const montajesDelInicio: FilaDeHoy[] ="), dv.indexOf("const nombreDeQuienEntra ="));
  assert.ok(filas.length > 400, "no se encontraron las filas de montaje del Inicio");
  // Sólo a quien no administra (quien administra los tiene en Pendientes), y sólo en el Inicio.
  assert.match(filas, /const montajesDelInicio: FilaDeHoy\[\] = inicio && !isAdmin \? \[/);
  // Los mismos que cuenta «Montajes por resolver» (`porResolver`): con las participaciones, lo viejo y lo que empieza en 7 días.
  assert.match(filas, /\.\.\.montajeDeTodo\.noMontado\.map/);
  assert.match(filas, /\.\.\.montajeDeTodo\.noCoincide\.map/);
  assert.match(filas, /\[\.\.\.montajeDeTodo\.sinMontar, \.\.\.montajeDeTodo\.viejos, \.\.\.montajeDeTodo\.proximos\]\.map/);
  assert.match(filas, /texto: accionDelContrato\(estado, false\),/, "el botón no es el de la fila de Montajes del trabajador");
  assert.match(filas, /titulo: TEXTO_DEL_ESTADO\[estado\],/);
  // Los planogramas que sólo mira: «Ver la guía», como en Montajes.
  assert.match(filas, /c\.puede_revisar === false && montajeAResolver\(estadoDelPlanograma\(c\.estado\)\)/);
  assert.match(filas, /accion: \{ texto: "Ver la guía", onClick: \(\) => setGuiaParaVer\(c\.version_id\) \}/);
  assert.match(dv, /<VerGuia versionId=\{guiaParaVer\} puedeCompartir=\{false\} onCerrar=\{\(\) => setGuiaParaVer\(null\)\} \/>/);
  // Ni un valor en lo que se le arma.
  for (const p of ["negotiatedValue", "formatCOP", "alMes", "tarifa", "canon", "enLaUnidad", "pesos("]) {
    assert.ok(!filas.includes(p), `las filas de montaje del Inicio mencionan «${p}»`);
  }
  // El formulario ocupa la pantalla (como en Montajes) y al volver se está en el Inicio, con el «Listo».
  assert.match(dv, /if \(!soloLaCuenta && montajeAbierto\?\.registrar && !montajeAbierto\.enCajon\) \{\s*return \(\s*<Suspense fallback=\{<Bajando que="el montaje" \/>\}>\s*<MontajeEnElSitio/);
  const inicio = sinComentarios(leer("components/Inicio/Inicio.tsx"));
  assert.match(inicio, /\{visibles\.map\(fila\)\}\s*\{montajes\.map\(fila\)\}/, "los montajes no van en «Pendientes de hoy» (o van con otra fila)");
  assert.match(inicio, /const deHoy = cuentaHoy \+ montajes\.length;/);
  assert.match(inicio, /<div role="status" className="ind-aviso" data-aviso-del-inicio>/);
  assert.doesNotMatch(inicio, /mj-|fm-|style=\{\{/, "el Inicio trae estilos de otra pantalla o estilos sueltos nuevos");
});

// Organización por rol (2026-11-24): la ficha del espacio deja revisar el
// montaje ahí mismo, con las piezas de Montajes y sin plata.
await prueba("la ficha del espacio: el estado del montaje con las palabras de Montajes, la foto y el botón de su fila, en el sitio", () => {
  const dv = sinComentarios(leer("pages/DashboardView.tsx"));
  const i = dv.indexOf("function MontajeDeLaFicha(");
  assert.ok(i >= 0, "no está MontajeDeLaFicha");
  const pieza = dv.slice(i, dv.indexOf("\n}\n", i));
  // El estado y el verbo, los de Montajes.
  assert.match(pieza, /const estado = estadoDelContrato\(reporte, undefined\);/);
  assert.match(pieza, /texto=\{toca \? TEXTO_DEL_ESTADO\[estado\] : undefined\}/);
  assert.match(pieza, /\{accionDelContrato\(estado, isAdmin\)\}/);
  assert.match(pieza, /onClick=\{\(\) => onAbrir\(!reporte\)\}/, "sin reporte no abre el formulario");
  // La regla de cuándo le toca montarlo, la de Montajes.
  assert.match(pieza, /leTocaMontar\(entry\.startDate, hoyEnColombia\(\)\)/);
  // La foto del reporte, de su archivo.
  assert.match(pieza, /src=\{fileUrl\(conFoto\)\}/);
  for (const p of ["negotiatedValue", "formatCOP", "alMes", "canon", "enLaUnidad"]) {
    assert.ok(!pieza.includes(p), `el montaje de la ficha menciona «${p}»`);
  }
  // Abre la MISMA ventana (`MontajeEnElSitio`, por `abrirMontaje`) en un
  // cajón, sólo cuando la ficha está al lado del plano.
  assert.match(dv, /onAbrirMontaje=\{fichaAlLado \? \(codigo, registrar\) => abrirMontaje\(codigo, registrar, true\) : undefined\}/);
  assert.match(dv, /enCajon: desdeLaFicha \|\| useArmazon\.getState\(\)\.bandejaAbierta \|\| !inicio/);
  // Con el botón en la fila, «Resolver en Montajes» no se repite.
  assert.match(dv, /\{onIrAMontajes && !onAbrirMontaje && \(/);
});

const NC = await cargar("utils/noCoincide.ts");

await prueba("«No coincide con la tienda»: las opciones según el estado del espacio (ejecutado, 2026-11-24)", () => {
  const o = (x) => NC.opcionesNoCoincide({ rentable: true, libre: false, conContrato: false, tocaMontar: false, reporte: null, ...x });
  // Libre en el sistema: venderlo o sacarlo de venta. «Ocupado» a mano no existe.
  assert.deepEqual(o({ libre: true }), ["registrar_contrato", "sacar_de_venta"]);
  // Vendido y ya reportado montado: no coincide, o no se pudo.
  assert.deepEqual(o({ conContrato: true, tocaMontar: true, reporte: "montado" }), ["montaje_no_coincide", "no_pude_montar"]);
  // Vendido sin reporte (o con un «no se pudo»): sólo «no se pudo».
  assert.deepEqual(o({ conContrato: true, tocaMontar: true }), ["no_pude_montar"]);
  assert.deepEqual(o({ conContrato: true, tocaMontar: true, reporte: "no_montado" }), ["no_pude_montar"]);
  // Un contrato que todavía no toca montar, una reserva o lo que no se vende: sin botón.
  assert.deepEqual(o({ conContrato: true }), []);
  assert.deepEqual(o({}), []);
  assert.deepEqual(o({ rentable: false, libre: true }), []);
  for (const k of ["registrar_contrato", "sacar_de_venta", "montaje_no_coincide", "no_pude_montar"]) {
    assert.ok(NC.TEXTO_NO_COINCIDE[k].boton && NC.TEXTO_NO_COINCIDE[k].pregunta, k);
  }
});

await prueba("«No coincide con la tienda» usa los caminos que ya existían: sin ruta nueva, y la ventana abre con el «no» marcado", () => {
  const dv = sinComentarios(leer("pages", "DashboardView.tsx"));
  assert.match(dv, /if \(o === "registrar_contrato"\) \{ setNoCoincideDe\(null\); negociar\(e\.fixture, e\.face\); return; \}/);
  assert.match(dv, /if \(o === "no_pude_montar"\) \{ setNoCoincideDe\(null\); abrirMontaje\(codigo, true, true, "no"\); return; \}/);
  assert.match(dv, /if \(o === "montaje_no_coincide"\) \{ setNoCoincideDe\(null\); abrirMontaje\(codigo, false, true, "no"\); return; \}/);
  assert.match(dv, /await updateSpaceStatus\(espacio\.id, "maintenance"\);/, "sacar de venta no es el «Mantenimiento» del plano");
  assert.doesNotMatch(dv, /updateSpaceStatus\([^)]*"occupied"/, "se marca «Ocupado» a mano");
  assert.match(dv, /onNoCoincide=\{fichaAlLado && isAdmin \? \(entry, opciones\) => setNoCoincideDe\(\{ entry, opciones \}\) : undefined\}/, "el botón sale fuera de la ficha al lado o para el trabajador");
  assert.match(dv, /respuesta=\{montajeAbierto\.respuesta \?\? null\}/);
  const sitio = sinComentarios(leer("components", "Montaje", "MontajeEnElSitio.tsx"));
  assert.match(sitio, /modoInicial=\{respuesta === "no" \? "no_montado" : null\}/);
  assert.match(sitio, /resultadoInicial=\{respuesta === "no" && isAdmin && reporte\.estado === "montado" \? "no_coincide" : null\}/);
  assert.match(sinComentarios(leer("components", "Montaje", "FormularioMontaje.tsx")), /useState<"montado" \| "no_montado" \| null>\(modoInicial\)/);
  assert.match(sinComentarios(leer("components", "Montaje", "VerificarMontaje.tsx")), /useState<"coincide" \| "no_coincide" \| null>\(resultadoInicial\)/);
  // La ventana: la de los diálogos de siempre, sin plata.
  const v = sinComentarios(leer("components", "Supervisar", "NoCoincideConLaTienda.tsx"));
  assert.match(v, /import \{ BOTON, Dialogo \} from "\.\.\/Distribucion\/LeyendaDeParticipaciones";/);
  assert.doesNotMatch(v, /formatCOP|negotiatedValue|\$ /);
});

await prueba("la planometría en grande se cierra con un toque afuera de la imagen o con «Cerrar» (2026-11-24)", () => {
  const v = sinComentarios(leer("components", "Montaje", "VisorDeImagen.tsx"));
  assert.match(v, /data-visor-fondo onClick=\{\(e\) => \{ if \(e\.target === e\.currentTarget\) onCerrar\(\); \}\}/);
  assert.match(v, /<X size=\{18\} aria-hidden \/> Cerrar/);
  const f = sinComentarios(leer("components", "Montaje", "FormularioMontaje.tsx"));
  assert.match(f, /onClick=\{\(\) => setEnGrande\(true\)\} data-ver-en-grande/, "«Toca para verla en grande» no abre el visor de la página");
  assert.doesNotMatch(f.slice(f.indexOf("data-ver-en-grande") - 400, f.indexOf("data-ver-en-grande")), /target="_blank"[^>]*>\s*<img/, "la imagen se abre en otra pestaña");
});

console.log(`\n${n} pruebas · ${fallas ? `${fallas} FALLA(N)` : "montajes en una sola lista"}`);
process.exit(fallas ? 1 : 0);
