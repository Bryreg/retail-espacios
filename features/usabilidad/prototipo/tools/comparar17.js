// Ronda 17: las piezas de la hoja de comparación, antes (ronda 16 aprobada) y después.
// node comparar17.js antes   (saca la ronda 16 de git: el HTML del commit 43648df, a tools/r17-antes.html)
// node comparar17.js despues
const { execSync } = require('child_process');
const path = require('path'), fs = require('fs');
const cual = process.argv[2];
if (cual === 'antes') { const f = path.join(__dirname, 'r17-antes.html'); fs.writeFileSync(f, execSync('git show 43648df:features/usabilidad/prototipo/recabra-prototipo.html', { cwd: __dirname, maxBuffer: 1 << 26 })); process.env.ARCHIVO = 'tools/r17-antes.html'; }
const { abrir, pagina, ir, DIR } = require('./comun.js');
const clic = async (pg, sel, ms = 350) => { await pg.click(sel); await pg.waitForTimeout(ms); };
const A = cual === 'antes';
const P = [
  ['1-pastilla', '#s/ejemplo/vender/panel?como=admin', null, 'ul.pastillas'],
  ['2-avisos', '#s/ejemplo/vender/panel?como=admin', pg => clic(pg, '[data-avisos]', 450), '.dialogo'],
  ['3-avisar', '#monta/aviso', null, '.cel'],
  ['4-enviadas', '#monta/enviadas', null, '.cel'],
  ['5-ofrecer', '#s/ejemplo/vender/panel?como=admin', null, A ? 'section[aria-labelledby="rinde-tit"]' : '[data-ofrecer]'],
  ['6-propuesta', '#s/ejemplo/vender/negociacion/galletas?como=admin', null, '.rejilla-2'],
  ['7-sugerencias', '#s/ejemplo/planogramas/panel?como=admin', null, A ? 'section[aria-labelledby="sug-p"]' : '[data-sug]'],
];
(async () => { const b = await abrir(); const pg = await pagina(b, 1440, 900);
  for (const [n, h, antes, que] of P) {
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => { document.body.classList.add('sin-proto'); document.querySelectorAll('#avisos > *').forEach(x => x.remove()); }); await pg.waitForTimeout(200);
    await pg.setViewportSize({ width: 1440, height: 2400 }); await pg.waitForTimeout(200);
    await pg.locator(que).first().screenshot({ path: `${DIR}/tools/cmp17-${cual}-${n}.png` }); await pg.setViewportSize({ width: 1440, height: 900 });
    console.log('ok', cual, n);
  }
  await b.close(); })();
