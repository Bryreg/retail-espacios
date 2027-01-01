// ¿El HTML rearmado (construir.py) se ve igual que otro? Saca la misma captura de 4 rutas con los dos y las compara píxel a píxel.
// node igual.js ruta/a/otro.html   (el otro, relativo a la carpeta del prototipo o absoluto)
// RUTAS='#a #b' node igual.js …   compara esas rutas en lugar de las 4 de siempre (ronda 21: las que toca, sin ?r21 y con ?r20)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const DIR = path.resolve(__dirname, '..'), otro = path.resolve(DIR, process.argv[2]);
const RUTAS = process.env.RUTAS ? process.env.RUTAS.split(' ') : ['#inicio?como=admin', '#s/ejemplo/vender?como=admin', '#s/ejemplo/vender/panel?como=admin', '#s/ejemplo/planogramas/panel?como=admin'];
(async () => {
  let b; try { b = await chromium.launch(); } catch (e) { b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); }
  const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); let distintas = 0;
  for (const h of RUTAS) {
    const fotos = [];
    for (const f of [path.join(DIR, 'recabra-prototipo.html'), otro]) { await pg.goto('about:blank'); await pg.goto('file://' + f + h); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(500); fotos.push(await pg.screenshot({ fullPage: true })); }
    const igual = Buffer.compare(fotos[0], fotos[1]) === 0; if (!igual) distintas++;
    console.log((igual ? 'igual   ' : 'DISTINTA') + ' ' + h);
  }
  console.log(`\n${RUTAS.length - distintas} de ${RUTAS.length} capturas iguales`); await b.close();
})();
