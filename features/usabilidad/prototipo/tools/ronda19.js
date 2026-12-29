// Ronda 19: las 5 decisiones del dueño, cada opción en su pantalla real (`?r19=…`). PNG a 1440 (alto real) en png/ronda19/,
// uno a 390, y los recortes de cada opción para la hoja png/comparar/r19.png (tools/cmp19-*.png, los junta comparar19.py).
const { abrir, pagina, ir, DIR, medir, axe } = require('./comun.js');
const fs = require('fs');
const V = '#s/ejemplo/vender/panel/corregir', P = '#s/ejemplo/planogramas/panel', PC = '#s/ejemplo/planogramas/panel/corregir', D = '#s/ejemplo/diseno';
const clic = s => async pg => { await pg.click(s); await pg.waitForTimeout(400); };
const E = [
  ['1-A-subir-la-foto-tu-recomendada', V + '?r19=1a&como=admin', '1a'],
  ['1-A-dialogo-subir-la-foto-tu', V + '?r19=1a&como=admin', null, clic('[data-r16-dlg="r19foto"]')],
  ['1-B-ya-estaba-armada-la-vi-en-la-tienda', V + '?r19=1b&como=admin', '1b'],
  ['1-B-dialogo-la-vi-armada-en-la-tienda', V + '?r19=1b&como=admin', null, clic('[data-r16-dlg="r19vi"]')],
  ['1-C-solo-pedirle-la-foto', V + '?r19=1c&como=admin', '1c'],
  ['2-A-dejarla-libre-borra-la-marca-no-se-deshace-recomendada', V + '?r19=2a&como=admin', '2a'],
  ['2-B-corregirlo-en-el-plano', V + '?r19=2b&como=admin', '2b'],
  ['2-C-como-en-la-app-dejarla-libre-apagado', V + '?r19=2c&como=admin', '2c'],
  ['3-A-solo-revisar-la-cara-recomendada', V + '?r19=3a&como=admin', '3a'],
  ['3-B-sigue-bien-asi-sin-avisar-no-se-deshace', V + '?r19=3b&como=admin', '3b'],
  ['3-C-sigue-bien-asi-avisa-a-quien-monta-no-se-deshace', V + '?r19=3c&como=admin', '3c'],
  ['4-A-panel-solo-lo-marcado-recomendada', P + '?r19=4a&como=admin', '4a'],
  ['4-A-disenar-el-plano-marca-lleva-planograma', D + '/GON-12?r19=4a&como=admin', '4a-diseno'],
  ['4-B-panel-como-hoy-todo-lo-que-no-se-vende', P + '?r19=4b&como=admin', '4b'],
  ['4-B-disenar-el-plano-solo-se-vende', D + '/GON-12?r19=4b&como=admin', '4b-diseno'],
  ['4-C-panel-solo-las-caras-con-planograma', P + '?r19=4c&como=admin', '4c'],
  ['5-A-como-en-la-app-recomendada', PC + '?r19=5a&como=admin', '5a'],
  ['5-B-solo-retirar-el-planograma', PC + '?r19=5b&como=admin', '5b'],
  ['5-C-volver-a-marcarla-con-la-decision-4-A', PC + '?r19=5c&como=admin', '5c'],
  ['00-datos-por-corregir-390-las-tres-recomendadas', V + '?r19=1a,2a,3a&como=admin', null, null, 390],
];
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
(async () => { const b = await abrir(); let malos = 0, n = 0;
  fs.mkdirSync(`${DIR}/png/ronda19`, { recursive: true });
  for (const [nom, h, crop, antes, ancho = 1440] of E) {
    const pg = await pagina(b, ancho, 900, ancho === 390);
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => document.body.classList.add('sin-proto')); await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => ({ txt: document.body.innerText.replace(/\s+/g, ' '), cartel: !!document.querySelector('.r19-cartel'), reco: document.querySelectorAll('.r19-reco').length, ops: [...document.querySelectorAll('.r19-op')].length, si: document.querySelectorAll('[data-r19-si]').length, dlg: !!document.querySelector('#capas [role="dialog"]') }));
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    const op = (new URLSearchParams(h.split('?')[1])).get('r19').split(',');
    if (!r.cartel) errores.push('falta el cartel de la opción');
    if (r.reco !== op.filter(x => x.endsWith('a')).length) errores.push('«Recomendada» sale ' + r.reco + ' veces');
    if (r.si < op.length) errores.push('falta la línea «Si eliges…»');
    if (antes && !r.dlg) errores.push('no se abrió el diálogo');
    if (/\b(plata|vos|NAVE|POBLADO|Galer[ií]as)\b/i.test(r.txt)) errores.push('palabra prohibida');
    if (/\b(ciudad jardin)\b/i.test(r.txt)) errores.push('nombre real');
    if (!antes) { await pg.setViewportSize({ width: ancho, height: await pg.evaluate(() => document.documentElement.scrollHeight) }); await pg.waitForTimeout(250); }
    await pg.screenshot({ path: `${DIR}/png/ronda19/${nom}.png` });
    if (crop) await pg.locator(`[data-r19-crop="${crop}"]`).screenshot({ path: `${DIR}/tools/cmp19-${crop}.png` });
    const R = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = R.axe.length + R.letra.length + R.boton.length + R.contraste.length + R.ambar.length + (R.desborde > 0) + R.errores.length; n++;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + nom + (mal ? ' ' + JSON.stringify(R).slice(0, 700) : ''));
    await pg.context().close();
  }
  console.log(`\nRONDA 19: ${n} estados, ${malos} con algo por corregir`); await b.close(); })();
