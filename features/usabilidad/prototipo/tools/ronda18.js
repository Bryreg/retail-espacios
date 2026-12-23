// PNG y revisión de la ronda 18: «Hecho hoy» con las 5 últimas acciones y «Ver todo (N)». A 1440 (alto real) en png/ronda18/.
const { abrir, pagina, ir, DIR, medir, axe } = require('./comun.js');
const fs = require('fs');
const P = '#s/ejemplo/vender/panel';
const E = [
  ['01-hecho-hoy-cerrado-las-5-ultimas-y-ver-todo', P + '?como=admin', null, { filas: 5, hay: /Las 5 últimas de 9\. Ver todo \(9\)/ }],
  ['02-hecho-hoy-abierto-todo-lo-de-hoy-y-ver-menos', P + '?como=admin', async pg => { await pg.click('#hecho-v-mas'); await pg.waitForTimeout(500); }, { filas: 9, hay: /Todo lo de hoy: 9 acciones\. Ver menos/, foco: 'hecho-v-mas' }],
  ['03-hecho-hoy-abierto-visto-por-otra-persona', P + '?hecho=todo&como=equipo', null, { filas: 9, hay: /Dueña \(ejemplo\) firmó el contrato/ }],
  ['04-ver-menos-vuelve-a-las-5', P + '?hecho=todo&como=admin', async pg => { await pg.click('#hecho-v-mas'); await pg.waitForTimeout(500); }, { filas: 5, hay: /Ver todo \(9\)/, foco: 'hecho-v-mas' }],
];
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
(async () => { const b = await abrir(); let malos = 0, n = 0;
  fs.mkdirSync(`${DIR}/png/ronda18`, { recursive: true });
  const pg = await pagina(b, 1440, 900);
  for (const [nom, h, antes, x] of E) {
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => document.body.classList.add('sin-proto')); await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => { const s = document.querySelector('[data-hecho-hoy]'); return { filas: s.querySelectorAll('li.fila').length, txt: s.innerText.replace(/\s+/g, ' '), deshacer: s.querySelectorAll('[data-deshacer]').length, foco: document.activeElement.id }; });
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    if (r.filas !== x.filas) errores.push(`salen ${r.filas} filas y deberían ser ${x.filas}`);
    if (!x.hay.test(r.txt)) errores.push('falta: ' + x.hay);
    if (x.foco && r.foco !== x.foco) errores.push('el foco no quedó en el enlace');
    if (r.deshacer !== 1) errores.push(`«Deshacer» sale ${r.deshacer} veces`); // solo lo de hace 3 minutos: lo demás avisó o pasaron los 10 minutos
    if (r.filas === 9 && !(/No se deshace/.test(r.txt) && /Ya no se puede deshacer/.test(r.txt) && (nom.startsWith('03') ? /Dueña \(ejemplo\)/ : /Andrés \(ejemplo\)/).test(r.txt))) errores.push('faltan las reglas de «Deshacer» o quién lo hizo');
    await pg.setViewportSize({ width: 1440, height: await pg.evaluate(() => document.documentElement.scrollHeight) }); await pg.waitForTimeout(250);
    await pg.screenshot({ path: `${DIR}/png/ronda18/${nom}.png` }); await pg.setViewportSize({ width: 1440, height: 900 });
    const R = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = R.axe.length + R.letra.length + R.boton.length + R.contraste.length + R.ambar.length + (R.desborde > 0) + R.errores.length; n++;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + nom + (mal ? ' ' + JSON.stringify(R).slice(0, 700) : ''));
  }
  console.log(`\nRONDA 18: ${n} estados, ${malos} con algo por corregir`); await b.close(); })();
