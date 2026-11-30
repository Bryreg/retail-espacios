import { defineConfig, devices } from "@playwright/test";

/**
 * Los recorridos de extremo a extremo (auditoría pre-lanzamiento, P1-19 y
 * P2-21). Corren contra el backend de verdad sirviendo el `dist` construido
 * (`e2e/servidor.mjs`), con una base SQLite nueva en cada corrida.
 *
 *   npm run build && npm run e2e
 *
 * En CI los corre el job «E2E» de `.github/workflows/deploy.yml`. Localmente,
 * `E2E_PYTHON` apunta al intérprete con las dependencias del backend y, si el
 * Chromium no es el que trae esta versión de Playwright, `PW_CHROMIUM` a su
 * ejecutable.
 */
const PUERTO = Number(process.env.E2E_PORT || 8765);
/** El servidor de los recorridos con cuentas (`e2e/app_e2e.py`): ver `servidor.mjs`. */
const PUERTO_ALTAS = Number(process.env.E2E_PORT_ALTAS || PUERTO + 100);
/** El del pago en línea con Wompi encendido (llaves ficticias): `servidor.mjs`. */
const PUERTO_WOMPI = Number(process.env.E2E_PORT_WOMPI || PUERTO + 200);
/** El del chat de servicio al cliente encendido: `servidor.mjs`. */
const PUERTO_CHAT = Number(process.env.E2E_PORT_CHAT || PUERTO + 300);
/** El de la integración con el ERP encendida: `servidor.mjs`. */
const PUERTO_ERP = Number(process.env.E2E_PORT_ERP || PUERTO + 400);
/** El del cobro por sede encendido: `servidor.mjs`. */
const PUERTO_SEDES = Number(process.env.E2E_PORT_SEDES || PUERTO + 500);
/** El del conector Siesa encendido, contra un Siesa simulado: `servidor.mjs`. */
const PUERTO_SIESA = Number(process.env.E2E_PORT_SIESA || PUERTO + 600);

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.e2e\.ts$/,
  // Comparten UN servidor (un proceso, como en Render) y cada recorrido arma
  // su propia sede: pueden ir en paralelo, pero pocos a la vez.
  workers: process.env.CI ? 2 : 3,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../e2e-informe" }]] : [["list"]],
  outputDir: "../e2e-resultados",
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      url: `http://127.0.0.1:${PUERTO}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El de los recorridos con cuentas (el plan gratis): otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_ALTAS: "1" },
      url: `http://127.0.0.1:${PUERTO_ALTAS}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El del pago en línea (Wompi simulado): otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_WOMPI: "1" },
      url: `http://127.0.0.1:${PUERTO_WOMPI}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El del chat de servicio al cliente encendido: otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_CHAT: "1" },
      url: `http://127.0.0.1:${PUERTO_CHAT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El de la integración con el ERP encendida: otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_ERP: "1" },
      url: `http://127.0.0.1:${PUERTO_ERP}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El del cobro por sede encendido: otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_SEDES: "1" },
      url: `http://127.0.0.1:${PUERTO_SEDES}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    // El del conector Siesa encendido (Siesa simulado): otra base, otro puerto.
    {
      command: "node e2e/servidor.mjs",
      cwd: "..",
      env: { E2E_SIESA: "1" },
      url: `http://127.0.0.1:${PUERTO_SIESA}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
