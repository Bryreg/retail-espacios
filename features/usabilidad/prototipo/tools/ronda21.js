// Ronda 21: Diseñar el plano, muebles a medida y la primera vez. Cada opción en su pantalla real (`?r21=…`), y el
// tablero «¿Así está bien?» (`?r21=tablero`). PNG con deviceScaleFactor 2 en png/ronda21/ (1440 de ancho y alto real;
// tres a 390), y los recortes de cada opción para las hojas png/comparar/r21*.png (tools/cmp21-*.png, los junta
// comparar21.py). Revisa lo mismo que ronda20.js.
const { ir, DIR, medir, axe } = require('./comun.js');
const { chromium } = require('playwright');
// En español de Colombia, para que las fechas de los campos salgan como «16/11/2026»
const ES = { args: ['--lang=es-CO'], env: { ...process.env, LANG: 'es_CO.UTF-8', LANGUAGE: 'es_CO' } };
const abrir = async () => { try { return await chromium.launch(ES); } catch (e) { return chromium.launch({ ...ES, executablePath: '/opt/pw-browsers/chromium' }); } };
const fs = require('fs');
const D = '#s/ejemplo/diseno', N = '#s/norte/diseno', W = '#s/ejemplo/diseno/nuevo', T = '#config/tarifas';
// [nombre, dirección, recorte (el valor de data-r21-crop), antes, ancho]
const E = [
  ['1-A-un-solo-nombre-el-codigo-recomendada', D + '/PUN-06?r21=1a&como=admin', '1a'],
  ['1-B-una-nota-que-solo-se-ve-en-el-panel', D + '/PUN-06?r21=1b&como=admin', '1b'],
  ['1-C-como-el-dibujo-como-le-dicen-aqui', D + '/PUN-06?r21=1c&como=admin', '1c'],
  ['2-A-mas-del-mueble-en-el-panel-recomendada', D + '/GON-02?r21=2a&como=admin', '2a'],
  ['2-B-abrir-en-el-editor-de-siempre', D + '/GON-02?r21=2b&como=admin', '2b'],
  ['2-C-como-hoy-apagando-el-diseno-nuevo', D + '/GON-02?r21=2c&como=admin', '2c'],
  ['3-A-se-marca-en-el-mueble-que-se-pone-recomendada', W + '?paso=3&r21=3a&como=admin', '3a'],
  ['3-B-se-guarda-en-la-ficha-tabla-nueva', W + '?paso=3&r21=3b&como=admin', '3b'],
  ['3-B-la-ficha-tecnica-dice-para-que-sirve', D + '/medida/ISL-01?r21=3b&como=admin', '3b-ficha'],
  ['4-A-paso-1-las-11-familias-recomendada', W + '?paso=1&r21=4a&como=admin', '4a-1'],
  ['4-A-paso-2-medidas-sin-deslizadores', W + '?paso=2&r21=4a&como=admin', '4a-2'],
  ['4-A-paso-3-como-se-vende-y-de-donde-salen', W + '?paso=3&r21=4a&como=admin', '4a-3'],
  ['4-B-paso-1-las-5-bases-del-dibujo', W + '?paso=1&r21=4b&como=admin', '4b-1'],
  ['4-B-paso-2-deslizadores-y-modulos', W + '?paso=2&r21=4b&como=admin', '4b-2'],
  ['4-B-paso-3-una-cara-o-dos-caras', W + '?paso=3&r21=4b&como=admin', '4b-3'],
  ['5-A-se-permite-ninguna-recomendada', W + '?paso=3&r21=5a&como=admin', '5a'],
  ['5-B-al-menos-una', W + '?paso=3&r21=5b&como=admin', '5b'],
  ['6-A-sin-la-fecha-recomendada', N + '?r21=6a&como=admin', '6a'],
  ['6-B-con-la-fecha-como-el-dibujo', N + '?r21=6b&como=admin', '6b'],
  ['7-A-revisar-el-plano-pagina-recomendada', D + '/revisar?r21=7a&como=admin', '7a'],
  ['7-A-ordenar-los-codigos-pagina', D + '/ordenar?r21=7a&como=admin', '7a-ordenar'],
  ['7-B-como-hoy-panel-de-revisar', D + '?r21=7b&como=admin', '7b'],
  ['7-B-como-hoy-renumerar-el-plano', D + '/ordenar?r21=7b&como=admin', '7b-ordenar'],
  ['8-A-los-5-que-mas-usas-recomendada', D + '?r21=8a&como=admin', '8a'],
  ['8-B-fijos-como-hoy', D + '?r21=8b&como=admin', '8b'],
  ['9-A-viniste-desde-nuevo-planograma-recomendada', D + '?para=plan&tipo=gondola&r21=9a&como=admin', '9a'],
  ['9-B-sin-el-aviso-como-hoy', D + '?para=plan&tipo=gondola&r21=9b&como=admin', '9b'],
  ['10-A-tarifas-sin-la-sede-vacia-recomendada', T + '?sede=ejemplo&r21=10a&como=admin', '10a'],
  ['10-B-tarifas-con-la-sede-vacia-como-hoy', T + '?sede=norte&r21=10b&como=admin', '10b'],
  ['11-asi-esta-bien-tablero', D + '/PUN-06?r21=tablero&como=admin', 'tablero'],
  ['00-un-solo-nombre-390-recomendada', D + '/PUN-06?r21=1a&como=admin', null, null, 390],
  ['00-asistente-paso-1-390-recomendada', W + '?paso=1&r21=4a&como=admin', null, null, 390],
  ['00-asi-esta-bien-390', D + '/PUN-06?r21=tablero&como=admin', null, null, 390],
];
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
async function pagina(b, w) {
  const movil = w < 600, ctx = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, isMobile: movil, hasTouch: movil, locale: 'es-CO' });
  await ctx.route(/^https?:\/\//, r => r.abort());
  const pg = await ctx.newPage(); pg.errores = [];
  pg.on('pageerror', e => pg.errores.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') pg.errores.push('consola: ' + m.text()); });
  return pg;
}
(async () => { const b = await abrir(); let malos = 0, n = 0;
  fs.mkdirSync(`${DIR}/png/ronda21`, { recursive: true });
  for (const [nom, h, crop, antes, ancho = 1440] of E) {
    const pg = await pagina(b, ancho);
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => document.body.classList.add('sin-proto')); await pg.waitForTimeout(250);
    const r = await pg.evaluate(() => ({ txt: document.body.innerText.replace(/\s+/g, ' '), cartel: !!document.querySelector('.r21-cartel'), reco: document.querySelectorAll('.r21-reco').length, si: document.querySelectorAll('[data-r21-si]').length, dlg: !!document.querySelector('#capas [role="dialog"]'), plata: /\$\s?\d/.test((document.querySelector('.cel') || { innerText: '' }).innerText) }));
    // Sin diálogo, la pantalla entera a su alto real (lo fijo de abajo, como la barra de quien monta, no tapa nada)
    if (!antes) { await pg.setViewportSize({ width: ancho, height: await pg.evaluate(() => document.documentElement.scrollHeight) }); await pg.waitForTimeout(300); }
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    const op = (new URLSearchParams(h.split('?')[1])).get('r21').split(',');
    if (!r.cartel) errores.push('falta el cartel de la opción');
    if (r.reco !== op.filter(x => x.endsWith('a')).length) errores.push('«Recomendada» sale ' + r.reco + ' veces');
    if (r.si < op.length) errores.push('falta la línea «Si eliges…»');
    if (antes && !r.dlg) errores.push('no se abrió el diálogo');
    if (r.plata) errores.push('quien monta ve plata');
    if (/\b(plata|vos|NAVE|POBLADO|Galer[ií]as|ámbar|oro|ocre)\b/i.test(r.txt)) errores.push('palabra prohibida');
    if (/\b(ciudad jard[ií]n)\b/i.test(r.txt)) errores.push('nombre real');
    if (/\b(ten[eé]s|pod[eé]s|quer[eé]s|tocá|mirá|elegí|fijate)\b/i.test(r.txt)) errores.push('voseo');
    await pg.screenshot({ path: `${DIR}/png/ronda21/${nom}.png` });
    if (crop && crop.hasta) {
      const c = await pg.evaluate(o => { const a = document.querySelector('.cel').getBoundingClientRect(), z = document.querySelector(`[data-r21-crop-fin="${o}"]`).getBoundingClientRect(); return { x: a.left, y: a.top + scrollY, width: a.width, height: z.bottom - a.top + 8 }; }, crop.hasta);
      await pg.screenshot({ path: `${DIR}/tools/cmp21-${crop.hasta}.png`, clip: c });
    } else if (crop) await pg.locator(`[data-r21-crop="${crop}"]`).first().screenshot({ path: `${DIR}/tools/cmp21-${crop}.png` });
    const R = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = R.axe.length + R.letra.length + R.boton.length + R.contraste.length + R.ambar.length + (R.desborde > 0) + R.errores.length; n++;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + nom + (mal ? ' ' + JSON.stringify(R).slice(0, 700) : ''));
    await pg.context().close();
  }
  // Nada se desborda a 390, tampoco en las pantallas de 1440
  const pg = await pagina(b, 390);
  for (const [nom, h, , antes, ancho = 1440] of E) { if (ancho !== 1440) continue; await ir(pg, h); if (antes) await antes(pg); const d = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (d > 0) { malos++; console.log(`MAL 390 ${nom} se desborda ${d}px`); } }
  console.log(`ok  desborde a 390: revisadas ${E.filter(x => (x[4] || 1440) === 1440).length} pantallas de 1440`);
  console.log(`\nRONDA 21: ${n} estados, ${malos} con algo por corregir`); await b.close(); })();
