// Rehace cuadros sueltos (parpadeos de Chromium al renderizar) como imagen fija y los pega encima.
//   CHROME=… node parchar.mjs V2-Largo out/V2-Largo.mp4 out/V2-Largo-parchado.mp4 1611 [más cuadros…]
// Los cuadros los da shot-qc (.claude/skills/shot-qc).
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const [comp, src, dst, ...frames] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const browserExecutable = process.env.CHROME || undefined; // ver render.sh
const c = await selectComposition({ serveUrl, id: comp, browserExecutable });
fs.mkdirSync("out/parche", { recursive: true });
const ins = [], filt = []; let last = "0:v";
for (const [k, f] of frames.entries()) {
  const png = `out/parche/${comp}-${f}.png`;
  await renderStill({ serveUrl, composition: c, frame: Number(f), output: png, browserExecutable });
  ins.push("-i", png);
  filt.push(`[${last}][${k + 1}:v]overlay=0:0:enable='eq(n,${f})'[v${k}]`); last = `v${k}`;
}
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, ...ins, "-filter_complex", filt.join(";"), "-map", `[${last}]`, "-map", "0:a", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy", dst]);
console.log("ok", dst);
