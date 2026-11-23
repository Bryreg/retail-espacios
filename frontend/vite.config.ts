import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// @ts-ignore -- módulos de Node sin tipos: los comparte con `scripts/sitio/generar.mjs`.
import { configDelSitio, paraElNavegador } from "./scripts/sitio/config.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));

/**
 * El sitio público como HTML de verdad (2026-11-23): al terminar el build,
 * dibuja la portada con React en Node, arma las páginas de contenido, el
 * cascarón de la app, `robots.txt`, `sitemap.xml`, `llms.txt` y el mapa de
 * rutas que lee el servidor. Ver `scripts/sitio/generar.mjs`.
 *
 * Va como plugin y no como un paso más de `npm run build` para que CUALQUIER
 * `vite build` deje un `dist/` completo: los recorridos E2E y el Docker de
 * Render construyen con comandos distintos.
 */
function sitioPublico(env: Record<string, string>): Plugin {
  let esBuildDeLaApp = false;
  return {
    name: "sitio-publico",
    apply: "build",
    configResolved(config) {
      esBuildDeLaApp = !config.build.ssr;
    },
    async closeBundle() {
      if (!esBuildDeLaApp) return;
      // @ts-ignore -- ídem.
      const { generarSitio } = await import("./scripts/sitio/generar.mjs");
      await generarSitio({ raiz: AQUI, env: { ...process.env, ...env } });
    },
  };
}

// Point the dev server at a SHARED backend so two workstations see the same
// data: create frontend/.env.local with
//   VITE_API_TARGET=https://retail-espacios.onrender.com
// Without it each machine proxies to its own localhost backend (and, with no
// DATABASE_URL, its own private SQLite file) — so nothing can ever sync.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_API_TARGET || "http://localhost:8000";
  // Lo que la portada dibuja y cambia de un despliegue a otro (el valor del
  // plan pago, el pie legal, si hay video): se lee del entorno EN EL BUILD y
  // queda horneado, igual que las `VITE_FIREBASE_*`. El mismo objeto lo usa el
  // dibujo en Node, así el HTML servido y el navegador dicen lo mismo.
  const publico = paraElNavegador(configDelSitio({ ...process.env, ...env }, join(AQUI, "public")));
  return {
    plugins: [react(), sitioPublico(env)],
    define: {
      __RECABRA_PUBLICO__: JSON.stringify(publico),
    },
    optimizeDeps: {
      exclude: ["@react-three/drei"],
      include: ["stats.js"],
    },
    server: {
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          // No rewrite: backend/app/main.py mounts every router with
          // prefix="/api", so the prefix must survive the proxy — locally and
          // against a deployed instance alike. Stripping it (as this config
          // used to) made every dev-server call 404, or 405 once a built
          // frontend/dist existed and the SPA catch-all began swallowing them.
        },
      },
    },
  };
});
