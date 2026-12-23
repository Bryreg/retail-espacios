// Ronda 18: las piezas de la hoja de comparación, antes (ronda 17 aprobada, commit bd4bfbd) y después.
// node comparar18.js antes  ·  node comparar18.js despues
const { execSync } = require('child_process');
const path = require('path'), fs = require('fs');
const cual = process.argv[2];
if (cual === 'antes') { const f = path.join(__dirname, 'r18-antes.html'); fs.writeFileSync(f, execSync('git show bd4bfbd:features/usabilidad/prototipo/recabra-prototipo.html', { cwd: __dirname, maxBuffer: 1 << 26 })); process.env.ARCHIVO = 'tools/r18-antes.html'; }
const { abrir, pagina, ir, DIR } = require('./comun.js');
const P = [['1-cerrado', '#s/ejemplo/vender/panel?como=admin'], ['2-abierto', '#s/ejemplo/vender/panel?hecho=todo&como=admin']];
(async () => { const b = await abrir(); const pg = await pagina(b, 1440, 900);
  for (const [n, h] of P) { await ir(pg, h); await pg.evaluate(() => { document.body.classList.add('sin-proto'); document.querySelectorAll('#avisos > *').forEach(x => x.remove()); });
    await pg.locator('[data-hecho-hoy]').screenshot({ path: `${DIR}/tools/cmp18-${cual}-${n}.png` }); console.log('ok', cual, n); }
  await b.close(); })();
