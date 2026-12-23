// La revisión de siempre, rehecha después de perder el disco (23 dic 2026): lo esencial de lo que corría tools/todo.sh.
// · axe (fallas serias y críticas), en cada pantalla a 1440;
// · nada se desborda de 1024 a 1920 ni a 390;
// · las 7 medidas de letra (12, 13, 14, 16, 20, 24, 32) y las 3 alturas de botón (32, 40, 48);
// · contraste de texto (4,5:1; 3:1 en letra grande) y nada en ámbar, oro u ocre;
// · el cuadre: las columnas, la frase, las insignias de las pestañas y el Inicio cuentan lo mismo.
const { abrir, pagina, ir, axe, medir } = require('./comun.js');
const RUTAS = (process.env.RUTAS ? process.env.RUTAS.split(' ') : [
  '#inicio?como=admin', '#s/ejemplo/vender?como=admin', '#s/ejemplo/venta/2?demo=1&como=admin', '#s/ejemplo/venta/4?demo=1&como=admin',
  '#s/ejemplo/vender/panel?como=admin', '#s/centro/vender/panel?como=admin', '#s/ejemplo/vender/panel/contrato/c5?como=admin', '#s/centro/vender/panel/contrato/d1?tab=correos&como=admin',
  '#s/ejemplo/vender/panel/corregir?como=admin', '#s/ejemplo/vender/panel/planilla?como=admin', '#s/ejemplo/vender/panel/historial?como=admin', '#s/ejemplo/vender/PUN-06/ficha?como=admin',
  '#s/ejemplo/planogramas?como=admin', '#s/ejemplo/planogramas/panel?como=admin', '#s/ejemplo/planogramas/panel/corregir?como=admin', '#s/ejemplo/diseno?como=admin',
  '#config/tarifas?como=admin', '#config/equipo?como=admin', '#monta',
]);
const LETRA = [12, 13, 14, 16, 20, 24, 32], BOTON = [32, 40, 48];
(async () => {
  const b = await abrir(); let malos = 0; const log = (ok, n, x) => { if (!ok) malos++; console.log((ok ? 'ok  ' : 'MAL ') + n + (ok ? '' : ' ' + JSON.stringify(x).slice(0, 700))); };
  const pg = await pagina(b, 1440, 900);
  for (const h of RUTAS) {
    await ir(pg, h); const m = await medir(pg), ax = await axe(pg), err = pg.errores.splice(0);
    const letra = m.tamanos.filter(t => !LETRA.includes(t)), boton = m.botones.filter(t => !BOTON.includes(t));
    log(!ax.length && !letra.length && !boton.length && !m.contraste.length && !m.ambar.length && m.desborde <= 0 && !err.length, '1440 ' + h, { axe: ax, letra, boton, contraste: m.contraste, ambar: m.ambar, desborde: m.desborde, err });
  }
  for (const w of [1024, 1280, 1920, 390]) {
    const p2 = await pagina(b, w, 900, w === 390);
    for (const h of RUTAS) { await ir(p2, h); const d = await p2.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (d > 0) log(false, `${w} ${h}`, { desborde: d }); }
    console.log(`ok  desborde a ${w}: revisadas ${RUTAS.length} pantallas`);
  }
  // El cuadre de las cuentas
  for (const S of ['ejemplo', 'centro']) {
    await ir(pg, '#inicio?como=admin');
    // En el Inicio, la fila de la sede (la que lleva su enlace «Entrar»): ventas y planogramas de «Te toca a ti»
    const ini = await pg.evaluate(S => [...document.querySelectorAll('[data-inicio-v]')].filter(x => { let e = x; while (e && !e.querySelector(`[data-entrar="${S}"], a[href^="#s/${S}/"]`)) e = e.parentElement; return e && !e.querySelector('[data-inicio-v]:not(:scope [data-inicio-v])') !== null && e.querySelectorAll('[data-inicio-v]').length === 1; })
      .map(x => ({ v: +x.dataset.inicioV, p: +x.parentElement.querySelector('[data-inicio-p]').dataset.inicioP })), S);
    for (const [panel, ruta] of [['v', 'vender/panel'], ['p', 'planogramas/panel']]) {
      await ir(pg, `#s/${S}/${ruta}?como=admin`);
      const c = await pg.evaluate(panel => { const n = g => { const e = document.querySelector(`[data-col="${g}"] b`); return e ? +e.textContent : 0; };
        const ins = document.querySelector(`[data-insignia="${panel === 'v' ? 'panelv' : 'panelp'}"]`); const tot = document.querySelector('[data-total]'); const fin = document.querySelector('[data-fin]');
        return { tu: n('tu'), otros: n('otros'), bien: n('bien'), fin: fin ? +fin.dataset.fin : 0, total: tot ? parseInt(tot.dataset.total) : null, insignia: ins ? +ins.textContent : 0 }; }, panel);
      const ok = c.insignia === c.tu && (c.total == null || c.total === c.tu + c.otros + c.bien + c.fin);
      const enIni = ini.length === 1 && ini[0][panel] === c.tu;
      log(ok && enIni, `cuadre ${S} ${panel}`, { c, ini });
    }
  }
  console.log(`\nREVISIÓN: ${malos} con algo por corregir`);
  await b.close();
})();
