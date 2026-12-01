/**
 * Rehace los íconos PNG de `public/` a partir de `public/favicon.svg`
 * (2026-12-01, el logo de los bloques):
 *
 *   apple-touch-icon.png  180 × 180   el ícono al guardar el sitio en el celular
 *   icono-512.png         512 × 512   el logo de los datos estructurados
 *
 * Los dos van a sangre (sin esquinas redondas: las pone el sistema), sobre el
 * mismo fondo del favicon. Se corre a mano cuando cambia el favicon:
 *
 *   node scripts/generar-iconos.mjs
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const publico = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const svg = readFileSync(join(publico, "favicon.svg"), "utf8")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/ rx="\d+"/, "")
  .replace(/ width="32" height="32"/, ' width="100%" height="100%"');
if (/ rx="/.test(svg)) throw new Error("el favicon ya no tiene la forma que este guion espera");

const navegador = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
for (const [archivo, lado] of [["apple-touch-icon.png", 180], ["icono-512.png", 512]]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado }, deviceScaleFactor: 1 });
  await pagina.setContent(`<!doctype html><style>html,body{margin:0;height:100%;background:#04070A}svg{display:block}</style>${svg}`);
  await pagina.screenshot({ path: join(publico, archivo), omitBackground: false });
  await pagina.close();
  console.log(`listo: ${archivo} (${lado} × ${lado})`);
}
await navegador.close();
