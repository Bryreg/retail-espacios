/**
 * El servidor de los recorridos E2E (auditoría pre-lanzamiento, P1-19): el
 * backend DE VERDAD (FastAPI) con una base SQLite descartable, sirviendo el
 * `frontend/dist` ya construido —lo mismo que corre en Render, sin el proxy de
 * Vite—. Lo lanza `playwright.config.ts` (`webServer`).
 *
 * - La base va en una carpeta temporal nueva en cada arranque: nunca toca
 *   `backend/retail_espacios.db` ni ninguna base del repo. Los datos los siembra
 *   cada recorrido por la API (`e2e/sembrar.ts`).
 * - `ENV=test`, un `JWT_SECRET` largo y el ingreso por clave (`LOGIN_LEGADO=1`)
 *   con claves propias de la prueba: la pantalla sólo ofrece Google/correo
 *   (Firebase), que acá no hay.
 *
 * Variables: `E2E_PYTHON` (el intérprete con las dependencias del backend; por
 * defecto `python3`), `E2E_PORT` (8765), `E2E_TMP` (dónde crear la carpeta).
 *
 * Con `E2E_ALTAS=1` levanta el SEGUNDO servidor (2026-11-23), el de los
 * recorridos que necesitan cuentas (el plan gratis): `e2e/app_e2e.py` —la app
 * de verdad con un verificador de identidad de prueba—, en `E2E_PORT_ALTAS`
 * (el puerto de siempre + 100), con su propia base y una operadora de la
 * plataforma. Nada de eso existe en el servidor de los demás recorridos.
 *
 * Con `E2E_WOMPI=1` levanta el TERCERO (2026-11-25): el mismo `app_e2e.py`, con
 * el pago en línea encendido (llaves de Wompi ficticias de prueba y los dos
 * precios), en el puerto de siempre + 200 (`pago-en-linea.e2e.ts`).
 *
 * Con `E2E_CHAT=1` levanta el CUARTO (2026-11-25): el mismo `app_e2e.py`, con el
 * chat de servicio al cliente encendido, en el puerto de siempre + 300
 * (`chat-de-servicio.e2e.ts`).
 *
 * Con `E2E_SIESA=1` levanta el SÉPTIMO (2026-11-30): el mismo `app_e2e.py`, con
 * el conector Siesa encendido contra un Siesa Hub SIMULADO, en el puerto de
 * siempre + 600 (`conector-siesa.e2e.ts`).
 *
 * Con `E2E_ERP=1` levanta el QUINTO (2026-11-26): el mismo `app_e2e.py`, con la
 * API de integración con el ERP encendida, en el puerto de siempre + 400
 * (`integracion-erp.e2e.ts`).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JWT_SECRET_E2E, OPERADORA_E2E, PUERTO_ALTAS_E2E, PUERTO_CHAT_E2E, PUERTO_E2E, PUERTO_ERP_E2E, PUERTO_SEDES_E2E, PUERTO_SIESA_E2E, PUERTO_WOMPI_E2E, SEDES_E2E, SIESA_E2E, TRANSFERENCIA_E2E, WOMPI_E2E } from "./constantes.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const backend = join(aqui, "..", "..", "backend");
const dist = join(aqui, "..", "dist", "index.html");
if (!existsSync(dist)) {
  console.error("[e2e] Falta frontend/dist: corré `npm run build` antes de los recorridos.");
  process.exit(1);
}

const carpeta = mkdtempSync(join(process.env.E2E_TMP || tmpdir(), "recabra-e2e-"));
const conWompi = process.env.E2E_WOMPI === "1";
const conChat = process.env.E2E_CHAT === "1";
const conErp = process.env.E2E_ERP === "1";
const conSedes = process.env.E2E_SEDES === "1";
const conSiesa = process.env.E2E_SIESA === "1";
const conAltas = process.env.E2E_ALTAS === "1" || conWompi || conChat || conErp || conSedes || conSiesa;
const puerto = String(conSiesa ? PUERTO_SIESA_E2E : conSedes ? PUERTO_SEDES_E2E : conErp ? PUERTO_ERP_E2E : conChat ? PUERTO_CHAT_E2E : conWompi ? PUERTO_WOMPI_E2E : conAltas ? PUERTO_ALTAS_E2E : PUERTO_E2E);
const python = process.env.E2E_PYTHON || "python3";
// `--app-dir`: la carpeta de `app_e2e.py`; `app` (el backend) sale del `cwd`.
const queApp = conAltas ? ["--app-dir", aqui, "app_e2e:app"] : ["app.main:app"];

const hijo = spawn(python, ["-m", "uvicorn", ...queApp, "--host", "127.0.0.1", "--port", puerto], {
  cwd: backend,
  stdio: "inherit",
  env: {
    ...process.env,
    ENV: "test",
    DATABASE_URL: `sqlite:///${join(carpeta, "recabra.db")}`,
    JWT_SECRET: JWT_SECRET_E2E,
    LOGIN_LEGADO: "1",
    ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD || "clave-admin-e2e",
    WORKER_PASSWORD: process.env.E2E_WORKER_PASSWORD || "clave-worker-e2e",
    // Sin correo de verdad, sin respaldo, sin Sentry: nada sale de la máquina.
    SMTP_USER: "", SMTP_PASSWORD: "", EMAIL_API_KEY: "", SENTRY_DSN: "", LOG_FORMAT: "texto",
    APP_URL: `http://127.0.0.1:${puerto}`,
    // Sólo en el servidor de las altas: quién opera la plataforma y unos datos
    // para transferir DE PRUEBA. El precio queda SIN configurar a propósito:
    // el recorrido comprueba que la pantalla no inventa un número.
    ...(conAltas ? { OPERADOR_EMAILS: OPERADORA_E2E, PLAN_PRECIO_COP: "", PLAN_AL_FUNDAR: "", SEDE_DE_EJEMPLO: "",
      PLAN_MOSTRAR_TRANSFERENCIA: "", COBRO_INSTRUCCIONES_TRANSFERENCIA: TRANSFERENCIA_E2E,
      // Todos los recorridos fundan desde 127.0.0.1: con el tope por conexión
      // de producción (3 en 24 h) el cuarto supermercado quedaba en lista de
      // espera. Los topes del alta los prueba `tests/test_alta_tope_diario.py`.
      ALTAS_POR_IP_DIA: "0", ALTAS_POR_DIA: "500" } : {}),
    // El del pago en línea: los dos precios y las llaves ficticias de prueba.
    ...(conWompi ? WOMPI_E2E : {}),
    // El del chat de servicio al cliente: encendido. En los demás, apagado
    // (aunque la máquina lo tenga en su entorno).
    CHAT_DE_SERVICIO: conChat ? "1" : "",
    // El de la integración con el ERP: encendida, y los supermercados que se
    // fundan, en plan pago (venden contratos). En los demás, apagada.
    INTEGRACION_ERP: conErp ? "1" : "",
    ...(conErp ? { PLAN_AL_FUNDAR: "pago" } : {}),
    // El del cobro por sede: encendido, con los dos precios y Wompi simulado
    // para su supermercado de prueba. En los demás, apagado.
    COBRO_POR_SEDE: "",
    ...(conSedes ? { ...SEDES_E2E, E2E_SEDES: "1" } : {}),
    // El del conector Siesa: encendido contra el Siesa SIMULADO. En los demás,
    // apagado (aunque la máquina lo tenga en su entorno).
    CONECTOR_SIESA: "", LLAVE_DE_CREDENCIALES: "", SIESA_URL_PRUEBAS: "", SIESA_URL_PRODUCCION: "",
    ...(conSiesa ? SIESA_E2E : {}),
  },
});

const cerrar = () => {
  hijo.kill("SIGTERM");
  try { rmSync(carpeta, { recursive: true, force: true }); } catch { /* ya no está */ }
};
process.on("SIGINT", () => { cerrar(); process.exit(0); });
process.on("SIGTERM", () => { cerrar(); process.exit(0); });
hijo.on("exit", (code) => { try { rmSync(carpeta, { recursive: true, force: true }); } catch { /* */ } process.exit(code ?? 0); });
