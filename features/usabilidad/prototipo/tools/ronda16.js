// PNG y revisión de la ronda 16: lo que la etapa 5 marcó «FALTA EN EL DIBUJO», con las decisiones del dueño (23 dic 2026).
// A 1440 (alto real) en png/ronda16/. Cada estado: axe, letra, botones, contraste, ámbar, desborde, errores y las reglas de la ronda.
// SOLO=regex para sacar solo algunos.
const { abrir, pagina, ir, DIR, medir, axe } = require('./comun.js');
const fs = require('fs');
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null;
const clic = async (pg, sel, ms = 350) => { await pg.click(sel); await pg.waitForTimeout(ms); };
const P = '#s/ejemplo/vender/panel', C = '#s/ejemplo/vender/panel/corregir?como=admin', F = '#s/centro/vender/panel/contrato/d1?tab=correos&como=admin';
const E = [
  ['01-datos-por-corregir-ventas-los-7-casos-nuevos', C, null],
  ['02-ponerle-su-pct-al-contrato-sin-termino', C, pg => clic(pg, '[data-r16-dlg="termino"]', 450)],
  ['03-terminar-la-participacion-sin-mueble-no-se-deshace', C, pg => clic(pg, '[data-r16-dlg="sinmueble"]', 450)],
  ['04-pedir-la-foto-avisa-y-no-se-deshace', C, pg => clic(pg, '[data-caso="dc-viejo"] button:has-text("Pedirle la foto")', 450)],
  ['05-datos-por-corregir-planogramas-con-el-erp', '#s/ejemplo/planogramas/panel/corregir?como=admin', null],
  ['06-datos-por-corregir-planogramas-sin-el-erp', '#s/ejemplo/planogramas/panel/corregir?erp=0&como=admin', null],
  ['07-panel-ventas-armado-de-15-dias-en-te-toca-a-ti', P + '?como=admin', null],
  ['08-revisar-el-armado-15-dias-y-subir-la-foto-tu', P + '?m=m2&como=admin', null],
  ['09-subir-la-foto-tu', P + '?m=m2&como=admin', pg => clic(pg, '[data-r16-subir="m2"]', 450)],
  ['10-contratos-por-pct-de-la-cara', P + '?vista=pct&como=admin', null],
  ['11-editar-otro-mueble-se-vende-aparte', '#s/centro/venta/2?editar=d1&como=admin', null],
  ['12-recordarle-sin-a-quien-avisar', P + '?m=m2&sinmonta=1&como=admin', async pg => { await pg.evaluate(() => document.querySelector('#app .g-tu button[aria-disabled="true"]').click()); await pg.waitForTimeout(300); }],
  ['13-hecho-hoy-con-quien-lo-hizo-deshacer-y-no-se-deshace', P + '?como=admin', async pg => { await clic(pg, '#aprobar', 700); await clic(pg, '[data-hecho="ejemplomo-m2"]', 500); }],
  ['14-hecho-hoy-visto-por-otra-persona', P + '?como=equipo', null],
  ['15-eliminar-un-archivo-no-se-deshace', '#s/ejemplo/vender/panel/contrato/c5?tab=archivos&como=admin', pg => clic(pg, '[data-r12="archivo-borrar"]', 450)],
  ['16-panel-planogramas-hay-que-corregir-no-se-deshace', '#s/ejemplo/planogramas/panel?como=admin', pg => clic(pg, '[data-corregir="GON-09-B"]', 450)],
  ['17-ficha-correos-que-salio-a-quien-y-cuando', F, null],
  ['18-ficha-correos-ver-el-del-proveedor', F, pg => clic(pg, '[data-correo^="proveedor:"]', 450)],
  ['19-ficha-correos-ver-el-de-quien-monta', F, pg => clic(pg, '[data-r16-correo^="montaje:"]', 450)],
];
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
(async () => { const b = await abrir(); const R = {}; let malos = 0;
  fs.mkdirSync(`${DIR}/png/ronda16`, { recursive: true });
  const pg = await pagina(b, 1440, 900);
  for (const [n, h, antes] of E) {
    if (SOLO && !SOLO.test(n)) continue;
    await ir(pg, h); if (antes) await antes(pg); await pg.evaluate(() => { document.body.classList.add('sin-proto'); }); await pg.waitForTimeout(200);
    const m = await medir(pg), ax = await axe(pg), errores = pg.errores.splice(0);
    const texto = await pg.evaluate(() => ['#app', '#capas', '#avisos'].map(s => document.querySelector(s).innerText).join('\n')), av = await pg.evaluate(() => document.querySelector('#avisos').innerText);
    const hv = await pg.evaluate(() => { const d = document.querySelector('.dialogo-cuerpo'); return d ? Math.max(900, d.scrollHeight + 340) : document.documentElement.scrollHeight; });
    await pg.setViewportSize({ width: 1440, height: Math.min(hv, 6000) }); await pg.waitForTimeout(250);
    await pg.screenshot({ path: `${DIR}/png/ronda16/${n}.png` }); await pg.setViewportSize({ width: 1440, height: 900 });
    if (/^(03|15)/.test(n) && !/No se deshace/.test(texto)) errores.push('el diálogo no dice «No se deshace»');
    if (/^(04|16)/.test(n) && /Deshacer/.test(av)) errores.push('lo que avisa trae «Deshacer»');
    if (/^13/.test(n) && !(/Deshacer/.test(texto) && /No se deshace/.test(texto) && /Andrés \(ejemplo\)/.test(texto))) errores.push('«Hecho hoy» no muestra las dos cosas o quién lo hizo');
    if (/^14/.test(n) && !/Dueña \(ejemplo\) aprobó/.test(texto)) errores.push('lo de otra persona no dice quién');
    if (/^06/.test(n) && /Té frío/.test(texto)) errores.push('sin ERP sale el caso del ERP');
    if (/^07/.test(n) && !/Lleva 15 días sin armar/.test(texto)) errores.push('el armado atrasado no está en «Te toca a ti»');
    if (/^18/.test(n)) { const c = await pg.evaluate(() => document.querySelector('.dialogo').innerText); if (/Dulces|Punta de góndola 4/.test(c)) errores.push('el correo del proveedor muestra a otro'); }
    if (/^19/.test(n)) { const c = await pg.evaluate(() => document.querySelector('.dialogo').innerText); if (/\$|al mes|%/.test(c)) errores.push('el correo de quien monta lleva plata'); }
    const r = R[n] = { axe: ax, letra: m.tamanos.filter(t => !LETRA.includes(t)), boton: m.botones.filter(t => !BOTON.includes(t)), contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, errores };
    const mal = r.axe.length + r.letra.length + r.boton.length + r.contraste.length + r.ambar.length + (r.desborde > 0) + r.errores.length;
    malos += mal ? 1 : 0; console.log((mal ? 'MAL ' : 'ok  ') + n + (mal ? ' ' + JSON.stringify(r).slice(0, 700) : ''));
  }
  console.log(`\nRONDA 16: ${Object.keys(R).length} estados, ${malos} con algo por corregir`); await b.close(); })();
