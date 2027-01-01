// Ronda 20: las 11 decisiones de la revisión final, cada opción en su pantalla real (`?r20=…`). PNG con deviceScaleFactor 2
// en png/ronda20/ (1440 de ancho y alto real; las de quien monta a 390), y los recortes de cada opción para las hojas
// png/comparar/r20*.png (tools/cmp20-*.png, los junta comparar20.py). Revisa lo mismo que ronda19.js.
const { ir, DIR, medir, axe } = require('./comun.js');
const { chromium } = require('playwright');
// En español de Colombia, para que las fechas de los campos salgan como «16/11/2026»
const ES = { args: ['--lang=es-CO'], env: { ...process.env, LANG: 'es_CO.UTF-8', LANGUAGE: 'es_CO' } };
const abrir = async () => { try { return await chromium.launch(ES); } catch (e) { return chromium.launch({ ...ES, executablePath: '/opt/pw-browsers/chromium' }); } };
const fs = require('fs');
const D = '#s/ejemplo/diseno', N = '#s/norte/diseno', V2 = '#s/ejemplo/venta/2', SUG = '#s/ejemplo/planogramas/GON-09-A/sugerir', PL = '#s/ejemplo/planogramas/GON-09-A', M = '#monta';
const clic = s => async pg => { await pg.click(s); await pg.waitForTimeout(400); };
// [nombre, dirección, recorte, antes, ancho]. El recorte es el valor de data-r20-crop, o {hasta: op} para «de arriba del teléfono hasta la línea».
const E = [
  ['1-A-panel-se-vende-no-se-desmarca-recomendada', D + '/PUN-01?r20=1a&como=admin', '1a-panel'],
  ['1-A-dialogo-no-se-elimina-ver-el-contrato', D + '/PUN-01?r20=1a&como=admin', '1a', clic('[data-eliminar="PUN-01"]')],
  ['1-B-dialogo-eliminar-y-terminar-el-contrato', D + '/PUN-01?r20=1b&como=admin', '1b', clic('[data-eliminar="PUN-01"]')],
  ['1-C-dialogo-el-contrato-queda-en-pendientes', D + '/PUN-01?r20=1c&como=admin', '1c', clic('[data-eliminar="PUN-01"]')],
  ['2-A-solo-el-ultimo-aviso-deshace-recomendada', D + '/GON-02?r20=2a&como=admin', '2a'],
  ['2-B-cada-aviso-deshace-lo-suyo', D + '/GON-02?r20=2b&como=admin', '2b'],
  ['2-C-deshacer-durante-10-minutos', D + '/GON-02?r20=2c&como=admin', '2c'],
  ['3-A-copia-la-ficha-fisica-entera-recomendada', N + '/GON-01?copia=1&r20=3a&como=admin', '3a'],
  ['3-B-como-hoy-sin-alto-ni-forma-de-venta', N + '/GON-01?copia=1&r20=3b&como=admin', '3b'],
  ['4-A-contrato-entero-con-el-mueble-abierto-recomendada', V2 + '?editar=c7&linea=PUN-02&r20=4a&como=admin', '4a'],
  ['4-B-desde-la-ficha-solo-ese-mueble', V2 + '?editar=c7&uno=1&r20=4b&como=admin', '4b'],
  ['4-B-desde-la-tarjeta-contrato-entero-cerrado', V2 + '?editar=c7&r20=4b&como=admin', '4b-tarjeta'],
  ['5-A-reglas-fijas-recomendada', SUG + '?r20=5a&como=admin', '5a'],
  ['5-B-topes-por-cara-tabla-nueva', SUG + '?r20=5b&como=admin', '5b'],
  ['5-C-sin-topes-como-hoy', SUG + '?r20=5c&como=admin', '5c'],
  ['6-A-mitad-unidades-mitad-pesos-recomendada', SUG + '?r20=6a&como=admin', '6a'],
  ['6-B-en-pesos', SUG + '?r20=6b&como=admin', '6b'],
  ['6-C-cada-cara-elige-tabla-nueva', SUG + '?r20=6c&como=admin', '6c'],
  ['7-A-buscar-en-el-catalogo-del-erp-recomendada', PL + '?r20=7a&como=admin', '7a', clic('[data-agregar-prod]')],
  ['7-B-como-hoy-productos-de-la-sede', PL + '?r20=7b&como=admin', '7b', clic('[data-agregar-prod]')],
  ['8-A-enlace-a-caras-recomendada', PL + '?ubicar=1&r20=8a&como=admin', '8a'],
  ['8-B-formas-en-la-pagina-nueva', PL + '?ubicar=1&r20=8b&como=admin', '8b'],
  ['8-C-solo-franjas', PL + '?ubicar=1&r20=8c&como=admin', '8c'],
  ['9-A-solo-la-barra-de-su-app-recomendada-390', M + '?r20=9a', { hasta: '9a' }, null, 390],
  ['9-B-como-hoy-barra-de-administracion-390', M + '?r20=9b', { hasta: '9b' }, null, 390],
  ['10-A-un-toque-camara-y-confirmar-recomendada-390', M + '/m2/foto?r20=10a', '10a', null, 390],
  ['10-B-como-hoy-formulario-de-montaje-390', M + '/m2/foto?r20=10b', '10b', null, 390],
  ['11-A-tarea-ruta-desde-la-entrada-recomendada-390', M + '/p-GON-09-A?r20=11a', '11a', null, 390],
  ['11-A-nuevo-planograma-isometrico-en-las-dos', '#s/ejemplo/planogramas/nuevo?tipo=gondola&r20=11a&como=admin', '11a-nuevo'],
  ['11-B-tarea-plano-chico-sin-ruta-390', M + '/p-GON-09-A?r20=11b', '11b', null, 390],
  ['00-eliminar-con-contrato-390-recomendada', D + '/PUN-01?r20=1a&como=admin', null, clic('[data-eliminar="PUN-01"]'), 390],
  ['00-sugerir-el-reparto-390-recomendadas', SUG + '?r20=5a,6a&como=admin', null, null, 390],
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
  fs.mkdirSync(`${DIR}/png/ronda20`, { recursive: true });
  for (const [nom, h, crop, antes, ancho = 1440] of E) {
    const pg = await pagina(b, ancho);
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => document.body.classList.add('sin-proto')); await pg.waitForTimeout(250);
    const r = await pg.evaluate(() => ({ txt: document.body.innerText.replace(/\s+/g, ' '), cartel: !!document.querySelector('.r20-cartel'), reco: document.querySelectorAll('.r20-reco').length, si: document.querySelectorAll('[data-r20-si]').length, dlg: !!document.querySelector('#capas [role="dialog"]'), plata: /\$\s?\d/.test((document.querySelector('.cel') || { innerText: '' }).innerText) }));
    // Sin diálogo, la pantalla entera a su alto real (lo fijo de abajo, como la barra de quien monta, no tapa nada)
    if (!antes) { await pg.setViewportSize({ width: ancho, height: await pg.evaluate(() => document.documentElement.scrollHeight) }); await pg.waitForTimeout(300); }
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    const op = (new URLSearchParams(h.split('?')[1])).get('r20').split(',');
    if (!r.cartel) errores.push('falta el cartel de la opción');
    if (r.reco !== op.filter(x => x.endsWith('a')).length) errores.push('«Recomendada» sale ' + r.reco + ' veces');
    if (r.si < op.length) errores.push('falta la línea «Si eliges…»');
    if (antes && !r.dlg) errores.push('no se abrió el diálogo');
    if (r.plata) errores.push('quien monta ve plata');
    if (/\b(plata|vos|NAVE|POBLADO|Galer[ií]as|ámbar|oro|ocre)\b/i.test(r.txt)) errores.push('palabra prohibida');
    if (/\b(ciudad jard[ií]n)\b/i.test(r.txt)) errores.push('nombre real');
    if (/\b(ten[eé]s|pod[eé]s|quer[eé]s|tocá|mirá|elegí|fijate)\b/i.test(r.txt)) errores.push('voseo');
    await pg.screenshot({ path: `${DIR}/png/ronda20/${nom}.png` });
    if (crop && crop.hasta) {
      const c = await pg.evaluate(o => { const a = document.querySelector('.cel').getBoundingClientRect(), z = document.querySelector(`[data-r20-crop-fin="${o}"]`).getBoundingClientRect(); return { x: a.left, y: a.top + scrollY, width: a.width, height: z.bottom - a.top + 8 }; }, crop.hasta);
      await pg.screenshot({ path: `${DIR}/tools/cmp20-${crop.hasta}.png`, clip: c });
    } else if (crop) await pg.locator(`[data-r20-crop="${crop}"]`).first().screenshot({ path: `${DIR}/tools/cmp20-${crop}.png` });
    const R = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = R.axe.length + R.letra.length + R.boton.length + R.contraste.length + R.ambar.length + (R.desborde > 0) + R.errores.length; n++;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + nom + (mal ? ' ' + JSON.stringify(R).slice(0, 700) : ''));
    await pg.context().close();
  }
  // Nada se desborda a 390, tampoco en las pantallas de 1440
  const pg = await pagina(b, 390);
  for (const [nom, h, , antes, ancho = 1440] of E) { if (ancho !== 1440) continue; await ir(pg, h); if (antes) await antes(pg); const d = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (d > 0) { malos++; console.log(`MAL 390 ${nom} se desborda ${d}px`); } }
  console.log(`ok  desborde a 390: revisadas ${E.filter(x => (x[4] || 1440) === 1440).length} pantallas de 1440`);
  console.log(`\nRONDA 20: ${n} estados, ${malos} con algo por corregir`); await b.close(); })();
