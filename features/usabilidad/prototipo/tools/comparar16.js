// Ronda 16: las piezas de la hoja de comparación, antes (ronda 15) y después.
// node comparar16.js antes   (saca la ronda 15 de git: el HTML del commit 79dfdd9, a tools/r16-antes.html)
// node comparar16.js despues
const { execSync } = require('child_process');
const path = require('path'), fs = require('fs');
const cual = process.argv[2];
if (cual === 'antes') { const f = path.join(__dirname, 'r16-antes.html'); fs.writeFileSync(f, execSync('git show 79dfdd9:features/usabilidad/prototipo/recabra-prototipo.html', { cwd: __dirname, maxBuffer: 1 << 26 })); process.env.ARCHIVO = 'tools/r16-antes.html'; }
const { abrir, pagina, ir, DIR } = require('./comun.js');
const clic = async (pg, sel, ms = 350) => { await pg.click(sel); await pg.waitForTimeout(ms); };
const P = [
  ['1-corregir', '#s/ejemplo/vender/panel/corregir?como=admin', null, 'section[aria-label="Casos"]'],
  ['2-tablero', '#s/ejemplo/vender/panel?como=admin', null, 'section.tablero'],
  ['3-armado', '#s/ejemplo/vender/panel?m=m2&como=admin', null, '#armado'],
  ['4-chips', '#s/ejemplo/vender/panel?vista=pct&como=admin', null, '#contratos'],
  ['5-editar', '#s/centro/venta/2?editar=d1&como=admin', null, { x: 0, y: 160, width: 1440, height: 680 }],
  ['6-hecho', '#s/ejemplo/vender/panel?como=admin', async pg => { await clic(pg, '#aprobar', 700); await clic(pg, '[data-hecho="ejemplomo-m2"]', 500); }, '[aria-labelledby="hecho-v"]'],
  ['7-correos', '#s/centro/vender/panel/contrato/d1?tab=correos&como=admin', null, '.ficha-cuerpo'],
  ['8-planogramas', '#s/ejemplo/planogramas/panel/corregir?erp=0&como=admin', null, { x: 0, y: 160, width: 1440, height: 420 }],
  ['9-archivo', '#s/ejemplo/vender/panel/contrato/c5?tab=archivos&como=admin', pg => clic(pg, '[data-r12="archivo-borrar"]', 450), '.dialogo'],
];
(async () => { const b = await abrir(); const pg = await pagina(b, 1440, 900);
  for (const [n, h, antes, que] of P) {
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => { document.body.classList.add('sin-proto'); document.querySelectorAll('#avisos > *').forEach(x => x.remove()); }); await pg.waitForTimeout(200);
    const p = `${DIR}/tools/cmp-${cual}-${n}.png`;
    if (typeof que === 'string') { await pg.setViewportSize({ width: 1440, height: 2400 }); await pg.waitForTimeout(200); await pg.locator(que).first().screenshot({ path: p }); await pg.setViewportSize({ width: 1440, height: 900 }); }
    else await pg.screenshot({ path: p, clip: que });
    console.log('ok', cual, n);
  }
  await b.close(); })();
