/**
 * Funda el supermercado del video por el alta DE VERDAD (`POST /api/clientes/alta`):
 * nace en plan gratis con su sede «EJEMPLO» (muebles, proveedores «(ejemplo)»,
 * contratos, reservas y montajes; `backend/app/services/sede_de_ejemplo.py`).
 * Después la operadora de la plataforma le activa el plan pago, como en la
 * consola (`POST /api/plataforma/clientes/{slug}/plan/activar`): así «Guardar
 * contrato» guarda y no se ve «Plan gratis» en ninguna pantalla, y la sede de
 * ejemplo se conserva. Deja la sesión del dueño en tmp/sesion-<puerto>.json.
 */
const fs = require("node:fs");
const path = require("node:path");
const { api, tokenDePrueba, ARCHIVO_SESION } = require("./sesion.cjs");
const CFG = JSON.parse(fs.readFileSync(process.env.VIDEO_ESCENAS || path.join(__dirname, "escenas.json"), "utf8"));

(async () => {
  const d = CFG.datos;
  const slug = `${d.codigo}${Date.now().toString(36).slice(-4)}`;
  const duenio = await api(null, "POST", "/api/clientes/alta", { id_token: tokenDePrueba(d.correo_del_duenio), slug, nombre: d.supermercado, acepta_politica: true });
  const operadora = await api(null, "POST", "/api/auth/oauth", { id_token: tokenDePrueba(process.env.VIDEO_OPERADORA || "operadora@recabra.example"), acepta_politica: true });
  if (!operadora.plataforma) throw new Error("La operadora no quedó como operadora (OPERADOR_EMAILS)");
  await api(operadora.token, "POST", `/api/plataforma/clientes/${slug}/plan/activar`, { referencia_pago: "VIDEO-0001", motivo: "Grabación del video" });
  const plan = await api(duenio.token, "GET", "/api/clientes/mi-plan");
  if (plan.plan !== "pago") throw new Error("El plan no quedó en pago: " + JSON.stringify(plan));
  if (plan.sede_de_ejemplo !== d.sede) throw new Error("No quedó la sede de ejemplo: " + JSON.stringify(plan));
  fs.mkdirSync(path.dirname(ARCHIVO_SESION), { recursive: true });
  fs.writeFileSync(ARCHIVO_SESION, JSON.stringify({ ...duenio, email: duenio.email || d.correo_del_duenio }, null, 1));
  console.log(`✔ «${d.supermercado}» fundado (${slug}), plan ${plan.plan}, sede de ejemplo ${plan.sede_de_ejemplo}`);
})().catch((e) => { console.error("✖", e.message); process.exit(1); });
