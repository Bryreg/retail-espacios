// PNG y revisión de la ronda 17: lo que la etapa 5 dejó afuera (avisos de quien monta, «Rinde más que su espacio», «Sugerencias de reparto»).
// A 1440 (alto real) en png/ronda17/. Cada estado: axe, letra, botones, contraste, ámbar, desborde, errores y las reglas de la ronda.
// SOLO=regex para sacar solo algunos.
const { abrir, pagina, ir, DIR, medir, axe } = require('./comun.js');
const fs = require('fs');
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null;
const clic = async (pg, sel, ms = 350) => { await pg.click(sel); await pg.waitForTimeout(ms); };
const P = '#s/ejemplo/vender/panel', PP = '#s/ejemplo/planogramas/panel', N = '#s/ejemplo/vender/negociacion/';
const E = [
  ['01-panel-ventas-tres-avisos-y-a-quien-ofrecerle-espacio', P + '?como=admin', null],
  ['02-avisos-de-quien-monta-que-hacer-con-cada-uno', P + '?como=admin', pg => clic(pg, '[data-avisos]', 450)],
  ['03-descartar-un-aviso-se-deshace', P + '?como=admin', async pg => { await clic(pg, '[data-avisos]', 450); await clic(pg, '[data-r17-av="av1:descartar"]', 600); }],
  ['04-sacarla-de-venta-se-deshace', P + '?como=admin', async pg => { await clic(pg, '[data-avisos]', 450); await clic(pg, '[data-r17-av="av3:fuera"]', 600); }],
  ['05-quien-monta-que-quieres-avisar', '#monta/aviso', null],
  ['06-quien-monta-algo-pasa-en-un-espacio-libre', '#monta/aviso?tipo=puesto', null],
  ['07-quien-monta-un-proveedor-quiere-un-espacio', '#monta/aviso?tipo=quiere', null],
  ['08-quien-monta-aviso-enviado', '#monta/aviso/enviado?tipo=puesto', null],
  ['09-quien-monta-enviadas-y-tus-avisos', '#monta/enviadas', null],
  ['10-panel-ventas-a-quien-ofrecerle-espacio-sin-erp', P + '?erp=0&como=admin', null],
  ['11-propuesta-galletas-rinde-mas-que-su-espacio', N + 'galletas?como=admin', null],
  ['12-propuesta-dulces-le-falta-el-nit', N + 'dulces?como=admin', null],
  ['13-propuesta-lacteos-sin-erp', N + 'lacteos?erp=0&como=admin', null],
  ['14-panel-planogramas-sugerencias-de-reparto', PP + '?como=admin', null],
  ['15-sugerencia-ahora-no-se-deshace', PP + '?como=admin', async pg => { await clic(pg, '[data-sug] summary', 300); await clic(pg, '[data-sug] .menu-op', 600); }],
  ['16-panel-planogramas-sin-erp', PP + '?erp=0&como=admin', null],
  ['17-planogramas-sugerir-sin-erp-desactivado', '#s/ejemplo/planogramas/GON-09-A?erp=0&como=admin', async pg => { await pg.evaluate(() => document.querySelector('#app button[aria-disabled="true"]').click()); await pg.waitForTimeout(300); }],
];
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
(async () => { const b = await abrir(); const R = {}; let malos = 0;
  fs.mkdirSync(`${DIR}/png/ronda17`, { recursive: true });
  const pg = await pagina(b, 1440, 900);
  for (const [n, h, antes] of E) {
    if (SOLO && !SOLO.test(n)) continue;
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => { document.body.classList.add('sin-proto'); }); await pg.waitForTimeout(200);
    const texto = (await pg.evaluate(() => ['#app', '#capas', '#avisos'].map(s => document.querySelector(s).innerText).join('\n'))).replace(/\s+/g, ' '), av = await pg.evaluate(() => document.querySelector('#avisos').innerText);
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    const hv = await pg.evaluate(() => { const d = document.querySelector('.dialogo-cuerpo'); return d ? Math.max(900, d.scrollHeight + 340) : document.documentElement.scrollHeight; });
    await pg.setViewportSize({ width: 1440, height: Math.min(hv, 6000) }); await pg.waitForTimeout(250);
    await pg.screenshot({ path: `${DIR}/png/ronda17/${n}.png` }); await pg.setViewportSize({ width: 1440, height: 900 });
    // Las reglas de la ronda
    if (/^0[5-9]/.test(n) && /\$|tarifa|al mes/.test(texto)) errores.push('quien monta ve plata');
    if (/^0[3-4]|^15/.test(n) && !/Deshacer/.test(av)) errores.push('lo que no avisa no trae «Deshacer»');
    if (/^01/.test(n) && !/3 avisos de quien monta/.test(texto)) errores.push('la pastilla no cuenta los 3 avisos');
    if (/^03/.test(n) && !/2 avisos de quien monta/.test(texto)) errores.push('la pastilla no bajó a 2');
    if (/^04/.test(n) && !/7 espacios libres/.test(texto)) errores.push('lo sacado de venta sigue contando como libre');
    if (/^(10|13|16)/.test(n) && /Rinde más que su espacio|3 de 4 productos/.test(texto)) errores.push('sin ERP sale lo que necesita el ERP');
    if (/^(01|11)/.test(n) && !/Rinde más que su espacio/.test(texto)) errores.push('con ERP no sale «Rinde más»');
    if (/^(11|12|13)/.test(n) && /Ocupa[\s\S]*Vende|metro de anaquel/.test(texto)) errores.push('compara lo que ocupa con lo que vende en la cara');
    if (/^14/.test(n) && /y 1 más/.test(texto)) errores.push('la sugerencia se repite en la tarjeta de la cara');
    if (/^1[4-6]/.test(n) && /aviso de quien monta/.test(texto)) errores.push('el Panel de planogramas trae avisos de quien monta');
    const r = R[n] = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = r.axe.length + r.letra.length + r.boton.length + r.contraste.length + r.ambar.length + (r.desborde > 0) + r.errores.length;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + n + (mal ? ' ' + JSON.stringify(r).slice(0, 700) : ''));
  }
  console.log(`\nRONDA 17: ${Object.keys(R).length} estados, ${malos} con algo por corregir`); await b.close(); })();
