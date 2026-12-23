/* =====================================================================
   16. DÉCIMA RONDA: las 14 imprescindibles de la app de hoy, dentro del diseño nuevo
   (diagramas/comparacion.md › Bloque 1, I-1 a I-14). Nada aquí cambia lo aprobado en las
   rondas 1 a 9: solo agrega. Textos legales y precios: los de la app de hoy, citados;
   lo que no existe va en un recuadro «[… lo pone el dueño]».
   ===================================================================== */
Object.assign(ICONOS, {
  puntos: '<circle cx="12" cy="12" r="1" /> <circle cx="19" cy="12" r="1" /> <circle cx="5" cy="12" r="1" />',
  llave: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" /> <path d="m21 2-9.6 9.6" /> <circle cx="7.5" cy="15.5" r="5.5" />',
  escudo: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />',
  enlace: '<path d="M9 17H7A5 5 0 0 1 7 7h2" /> <path d="M15 7h2a5 5 0 1 1 0 10h-2" /> <line x1="8" x2="16" y1="12" y2="12" />',
  tarjeta: '<rect width="20" height="14" x="2" y="5" rx="2" /> <line x1="2" x2="22" y1="10" y2="10" />',
});

/* ── Estado del prototipo para la ronda 10 ──────────────────────────────── */
const CUENTA = { estado: 'al_dia' }; // al_dia · gracia (pago pendiente) · solo_lectura · suspendida (lo decide una persona de RECABRA)
const TARIFA_SEDE = {}; // 'sede:tipo' → valor propio de esa sede
let BIENVENIDA = false;
const PROV_CORREO = { galletas: 'compras@galletas.ejemplo', snacks: 'ventas@snacks.ejemplo', aseo: 'trade@aseo.ejemplo', cafe: 'mercadeo@cafe.ejemplo', lacteos: 'compras@lacteos.ejemplo', dulces: 'ventas@dulces.ejemplo', bebidas: 'trade@bebidasdelnorte.ejemplo' };
const EQUIPO = [
  { id: 'u1', n: 'Dueña (ejemplo)', correo: 'duena@supermercado.ejemplo', papel: 'dueno', sedes: 'Todas', estado: 'activa' },
  { id: 'u2', n: 'Andrés (ejemplo)', correo: 'andres@supermercado.ejemplo', papel: 'admin', sedes: 'Todas', estado: 'activa' },
  { id: 'u3', n: 'Marta (ejemplo)', correo: 'marta@supermercado.ejemplo', papel: 'monta', sedes: 'EJEMPLO', estado: 'activa' },
  { id: 'u4', n: 'Jorge (ejemplo)', correo: 'jorge@supermercado.ejemplo', papel: 'monta', sedes: 'Sede Centro', estado: 'activa' },
  { id: 'u5', n: 'Camila (ejemplo)', correo: 'camila@supermercado.ejemplo', papel: 'admin', sedes: 'Sede Centro', estado: 'invitada', desde: '2026-12-14' },
];
const PAPEL = { dueno: ['Dueño', 'Todo, más la suscripción, la copia de seguridad, los datos del supermercado y la bitácora.'], admin: ['Administración', 'Todo lo comercial; no ve lo de la cuenta.'], monta: ['Quien monta', 'Qué armar hoy y dónde, de los dos caminos. Nunca ve plata.'] };
const AVISOS_SEDE = { ejemplo: { comercial: 'gerencia@supermercado.ejemplo', montaje: 'marta@supermercado.ejemplo' }, centro: { comercial: 'centro@supermercado.ejemplo', montaje: 'jorge@supermercado.ejemplo' }, norte: { comercial: '', montaje: '' } };
let PUBLICA = 'admin';
const CONEX = { camino: 'api', llaves: [{ id: 'k1', n: 'ERP (ejemplo)', creada: '2026-09-02', uso: '2026-12-16' }, { id: 'k2', n: 'Pruebas (ejemplo)', creada: '2026-11-20', uso: '2026-11-21' }], nueva: null };
const SIESA_CO = { ejemplo: 'CO 001 · Principal (ejemplo)', centro: 'CO 002 · Centro (ejemplo)', norte: '' };
const BITACORA = [
  ['2026-12-16', '8:05 a. m.', 'Dueña (ejemplo)', 'Contratos', 'Aprobó la foto de la Punta de góndola 8'],
  ['2026-12-15', '4:40 p. m.', 'Andrés (ejemplo)', 'Contratos', 'Firmó el contrato de la Nevera 1 con Lácteos (ejemplo)'],
  ['2026-12-14', '11:12 a. m.', 'Dueña (ejemplo)', 'Equipo', 'Invitó a Camila (ejemplo) como administración'],
  ['2026-12-12', '9:30 a. m.', 'Dueña (ejemplo)', 'Datos', 'Descargó la copia de seguridad'],
  ['2026-12-10', '6:02 p. m.', 'Andrés (ejemplo)', 'Planogramas', 'Empezó el borrador de la Góndola mural 10'],
];
/* Los enlaces firmados del correo de montaje: abren la tarea sin cuenta. Los de antes (?t=…) llevan aquí mismo */
const ENLACES = { 'k3m9-ejemplo': { tarea: 'm2', vence: '2027-01-14', estado: 'vivo' }, 'p7q2-ejemplo': { tarea: 'p-GON-09-A', vence: '2027-01-14', estado: 'vivo' }, 'viejo-ejemplo': { tarea: 'm3', vence: '2026-12-01', estado: 'vencido' }, 'cortado-ejemplo': { tarea: 'm3', vence: '2027-01-14', estado: 'cortado' } };
const ZONA = { id: null, cols: [] }; // «Dibujar a mano» en la cara
const PLANILLA = { filas: null };
let NS_MOTIVO = null;

/* ── Utilidades ──────────────────────────────────────────────────────────── */
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mesLargo = m => MESES_L[+m.slice(5, 7) - 1];
const mesCorto = m => MES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const finDeMes = m => masDias(masMeses(m + '-01', 1), -1);
const cortePendiente = c => c.cortes && (SIN_CORTE_DEMO() ? c.cortes[0] : c.cortes.find(x => x.ventas == null));
const sinUbicar = c => !!c.pct && !c.tramos && !c.ubicacion;
const recuadro = t => `<span class="recuadro">[${t}]</span>`;
const lineasProv = c => lineasDe(c).filter(x => x.p === c.p && etapaV(x));
const claveProv = nombre => { let p = Object.keys(PROV).find(x => PROV[x] === nombre.trim()); if (!p) { p = 'n' + Object.keys(PROV).length; PROV[p] = nombre.trim(); PCOLOR[p] = 2; } return p; };
function hecho(panel, t, revertir) { const h = { id: 'r10-' + Date.now(), t, hora: 'ahora', revertir }; HECHO[SD.id + ':' + panel].unshift(h); return h; }
function conDeshacer(panel, txt, revertir, luego) { const h = hecho(panel, txt, revertir); if (luego) luego(); setTimeout(() => aviso(txt + '.', () => { revertir(); const L = HECHO[SD.id + ':' + panel], i = L.indexOf(h); if (i >= 0) L.splice(i, 1); ruta(); }), 30); }

/* ── El menú «⋯» de cada tarjeta (I-4, I-5 y las acciones que quedaron sin botón en la ronda 9) ── */
function menuMas(nombre, items) {
  if (!items.length) return '';
  return `<details class="menu-mas"><summary class="btn btn-fantasma btn-chico btn-icono" aria-label="Más acciones: ${esc(nombre)}">${ic('puntos')}</summary><ul class="menu-mas-lista">${items.map(([t, o]) => `<li>${o.href ? `<a class="menu-op ${o.peligro ? 'peligro' : ''}" href="${o.href}">${t}</a>` : `<button type="button" class="menu-op ${o.peligro ? 'peligro' : ''}" ${o.attrs}>${t}</button>`}</li>`).join('')}</ul></details>`;
}
function menuDe(x, panel) {
  const B = base();
  if (panel === 'p') {
    const L = x.p ? [['Abrir el planograma', { href: `${B}/planogramas/${x.k}` }], ['Ver el armado', { href: `${B}/planogramas/panel?c=${x.k}#armado` }], ['Historial', { attrs: `data-historial="${x.k}" aria-haspopup="dialog"` }]].concat(x.p.sug ? [['Sugerir el reparto', { href: `${B}/planogramas/${x.k}/sugerir` }]] : [])
      : [['Crear el planograma', { href: `${B}/planogramas/nuevo?tipo=${E(x.k).tipo}&cara=${x.k}` }], ['Ver dónde queda', { href: `${B}/planogramas/${x.k}` }]];
    return menuMas(E(x.k).n, L);
  }
  const c = x.c, e = etapaV(c), m = monDe(c), L = [['Ver la ficha', { href: fichaH(c.id) }]];
  if (e === 'apartado') L.push(['Darle 7 días más', { attrs: `data-prorrogar="${c.id}"` }], ['Soltarlo ya', { attrs: `data-soltar="${c.id}" aria-haspopup="dialog"` }]);
  if (e === 'porvencer') L.push(['Renovar', { href: `${B}/venta/2?e=${c.k}&p=${c.p}&d=${masDias(c.h, 1)}` }], ['Ofrecérsela a otro', { href: `${B}/venta/2?e=${c.k}&d=${masDias(c.h, 1)}` }]);
  if (m && ['armar', 'otra', 'dibujo', 'nosepudo', 'revisar'].includes(m.e)) L.push(['Ver el armado', { href: `${B}/vender/panel?m=${m.id}#armado` }]);
  if (m && ['armar', 'otra'].includes(m.e) && !DONE.has(SD.id + 'mo-' + m.id)) L.push([`Recordarle a ${SD.monta}`, { attrs: sinAQuien() ? `aria-disabled="true" data-motivo="${esc(MOTIVO_SIN_A_QUIEN())}"` : `data-hecho="${SD.id}mo-${m.id}" data-panel="v" data-avisa="1" data-txt="Le recordaste a ${esc(SD.monta)} la foto de la ${esc(E(m.k).n)}"` }]);
  if (cortePendiente(c)) L.push(['Anotar las ventas', { attrs: `data-corte="${c.id}" aria-haspopup="dialog"` }]);
  if (c.cobro) L.push(['Ver los cortes', { href: fichaH(c.id, '?tab=cobro') }]);
  if (c.pct) L.push(['Dónde va en la cara', { href: fichaH(c.id, '?ver=cara') }]);
  if (!['vencido', 'apartado'].includes(e)) L.push(['Editar el contrato', { href: `${B}/venta/2?editar=${c.id}&linea=${c.k}` }], ['Reenviar el contrato', { attrs: `data-reenviar="${c.id}" aria-haspopup="dialog"` }]);
  if (e !== 'vencido') L.push([e === 'apartado' ? 'Cancelar el apartado…' : 'Terminar el contrato…', { attrs: `data-cancelar="${c.id}" aria-haspopup="dialog"`, peligro: 1 }]);
  return menuMas(nomX(x).replace(/<[^>]+>/g, ''), L);
}

/* ── Ronda 11: la línea de avisos bajo el subtítulo de cada panel (reemplaza «También, fuera de las columnas»).
   Pastillas con número y un verbo; solo salen las que tienen algo. No cuentan en las columnas. */
const fichaH = (id, extra = '') => `${base()}/vender/panel/contrato/${id}${extra}`;
let VOLVER_PANEL = null; // la vista del panel (con sus filtros) a la que vuelve «←»
function pastillasDe(panel) {
  const C = panel === 'v' ? cuentaV() : cuentaP(), B = base(), L = [];
  if (panel === 'v' && C.tambien.some(d => d.id === 'libres')) { const lib = vendibles().filter(e => estado(e.k).e === 'libre').length, par = vendibles().filter(e => estado(e.k).e === 'enparte').length;
    L.push({ id: 'libres', n: lib + par, uno: 'espacio libre', varios: 'espacios libres', verbo: 'Vender', href: `${B}/vender?solo=1`, def: `${plural(lib, 'entero', 'enteros')} y ${plural(par, 'con una parte libre', 'con una parte libre')}.` }); }
  const av = C.tambien.filter(d => d.id !== 'libres' && !d.id.startsWith('ri-')); // «Rinde más» ya está en la columna derecha
  if (av.length) { const monta = av.every(d => d.id.startsWith('av-')); L.push({ id: 'avisos', n: av.length, uno: monta ? 'aviso de quien monta' : 'aviso', varios: monta ? 'avisos de quien monta' : 'avisos', verbo: 'Ver', attrs: `data-avisos="${panel}" aria-haspopup="dialog"` }); }
  const dc = porCorregir(panel);
  if (dc.length) L.push({ id: 'corregir', n: dc.length, uno: 'dato por corregir', varios: 'datos por corregir', verbo: 'Revisar', href: `${B}/${panel === 'v' ? 'vender' : 'planogramas'}/panel/corregir` });
  return L;
}
function pastillasHTML(panel) {
  const L = pastillasDe(panel); if (!L.length) return '';
  return `<ul class="pastillas" aria-label="Fuera de las columnas">${L.map(x => { const t = `<b data-n="${x.n}">${x.n}</b> ${x.n === 1 ? x.uno : x.varios}<span class="pastilla-verbo">${x.verbo}</span>`;
    return `<li data-pastilla="${x.id}">${x.href ? `<a class="pastilla" href="${x.href}">${t}</a>` : `<button type="button" class="pastilla" ${x.attrs}>${t}</button>`}${x.def ? def(`${x.n} ${x.varios}`, x.def) : ''}</li>`; }).join('')}</ul>`;
}
const porCorregir = panel => ((panel === 'v' ? SD.corregir : SD.corregirP) || []).filter(x => !DONE.has(SD.id + x.id) && (!x.erp || erpConectado())); // ronda 16: lo del ERP, solo con el ERP conectado
/* El aviso de quien monta (y cualquier otro suelto), en un diálogo centrado */
function dlgAvisos(panel, trig) {
  const av = (panel === 'v' ? cuentaV() : cuentaP()).tambien.filter(d => d.id !== 'libres' && !d.id.startsWith('ri-'));
  dialogo(av.every(d => d.id.startsWith('av-')) ? (av.length === 1 ? 'Aviso de quien monta' : 'Avisos de quien monta') : 'Avisos', `<ul class="pila">${av.map(d => `<li class="aviso-fila"><p>${d.tit}</p><div class="fila envuelve">${botonAviso(d, panel, 'pri')}${d.id.startsWith('av-') ? btn('Descartar', { tam: 'chico', attrs: `data-hecho="${SD.id + d.id}" data-panel="${panel}" data-txt="Descartaste el aviso de la ${esc(E(d.ks[0]).n)}"` }) : ''}</div></li>`).join('')}</ul>`, btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), trig);
}
/* La página «Datos por corregir» de cada panel (I-11): cada caso con sus botones de hoy; lo hecho queda en «Hecho hoy» con «Deshacer» */
function pCorregir(panel) {
  const B = base(), L = porCorregir(panel), volver = panel === 'v' ? (VOLVER_PANEL || `${B}/vender/panel`) : `${B}/planogramas/panel`;
  const html = cab('Datos por corregir', `${L.length ? plural(L.length, 'caso', 'casos') : 'Ningún caso'} en ${esc(SD.n)} ${def('Datos por corregir', 'Son datos que no cuadran entre la base, el plano y lo cargado antes. No son un mueble vendido: no cuentan en las columnas del panel.')}`, '', volverA(panel === 'v' ? 'Panel de ventas' : 'Panel de planogramas', volver))
    + `<section class="tarjeta" aria-label="Casos">${L.length ? `<ul class="lista-casos">${L.map(x => `<li><div class="crece"><h2 class="t-cuerpo semi">${x.tipo}</h2><p class="t-chico c2">${x.txt}</p></div><div class="fila envuelve">${x.acc.map(([t, modo, h], i) => modo === 'href' ? btn(t, { href: h, tam: 'chico' }) : btn(t, { tam: 'chico', v: i ? '' : 'pri', attrs: `data-hecho="${SD.id + x.id}" data-panel="${panel}" data-txt="${esc(modo)}"` })).join('')}</div></li>`).join('')}</ul>`
      : vacio('hecho', 'Nada por corregir', 'Lo que resolviste queda en «Hecho hoy» del panel, con «Deshacer».', btn(panel === 'v' ? 'Volver al Panel de ventas' : 'Volver al Panel de planogramas', { href: volver, v: 'pri' }))}</section>`;
  return marco(html, { sede: 1, tab: panel === 'v' ? 'panelv' : 'panelp', ayuda: panel === 'v' ? 'panelv' : 'panelp' });
}

/* ── I-8: «No se pudo», en Revisar el armado ── */
function noSePudoHTML(m, c) {
  return `<div class="alerta alerta-error">${ic('error')}<div class="crece"><b>No se pudo armar: ${MOTIVOS_NS[m.motivo].toLowerCase()}</b>Lo avisó ${SD.monta} el ${f(m.desde)}.${m.nota ? ` «${esc(m.nota)}»` : ''}</div></div>
    <div class="fila envuelve">${btn('Volver a mandarlo a armar', { v: 'pri', tam: 'chico', attrs: `data-rearmar="${m.id}"` })}${btn('Terminar el contrato…', { tam: 'chico', attrs: `data-cancelar="${c.id}" aria-haspopup="dialog"` })}</div>`;
}

/* =====================================================================
   I-4, I-5, I-3, I-9 y I-7: la ficha de la venta (ronda 11: una página dentro del panel, en una columna).
   Arriba, el resumen en una fila; debajo, pestañas: Muebles y fechas · Cobro · Correos · Historial.
   Con varios proveedores, cada contrato es un bloque con su proveedor de título.
   ===================================================================== */
const PEST_FICHA = [['muebles', 'Muebles y fechas'], ['cobro', 'Cobro'], ['correos', 'Correos'], ['archivos', 'Archivos'], ['historial', 'Historial']]; // «Archivos»: ronda 12, C-8
function menuBoton(t, ic_, items) { return `<details class="menu-mas menu-boton"><summary class="btn btn-chico">${ic(ic_)}${t}${ic('abajo')}</summary><ul class="menu-mas-lista">${items.map(([x, o]) => `<li>${o.href ? `<a class="menu-op" href="${o.href}">${x}</a>` : `<button type="button" class="menu-op" ${o.attrs}>${x}</button>`}</li>`).join('')}</ul></details>`; }
function pContrato(id, q) {
  const c = SD.con.find(x => x.id === id), B = base(), volver = VOLVER_PANEL || `${B}/vender/panel`;
  const todo = c ? lineasDe(c).filter(x => etapaV(x)) : [];
  if (!c || !todo.length) return marco(cab('Este contrato ya no está', 'Se canceló o se soltó. Queda en el historial del espacio.', '', volverA('Panel de ventas', volver)), { sede: 1, tab: 'panelv', ayuda: 'panelv' });
  const provs = [...new Set(todo.map(x => x.p))], e = etapaV(c), contratos = provs.map(p => todo.filter(x => x.p === p));
  const tab = q.get('tab') || (q.get('ver') === 'cortes' ? 'cobro' : 'muebles');
  const st = c.apartado ? 'apartado' : todo.some(x => x.pct) ? 'enparte' : 'vendido';
  // La barra de acciones: una sola
  const uno = contratos.length === 1, cp = cs => cs[0];
  const editar = uno ? btn('Editar', { tam: 'chico', ic: 'lapiz', href: `${B}/venta/2?editar=${c.id}` }) : menuBoton('Editar', 'lapiz', contratos.map(cs => [`El contrato con ${esc(PROV[cp(cs).p])}`, { href: `${B}/venta/2?editar=${cp(cs).id}` }]));
  const reenviar = uno ? btn('Reenviar', { tam: 'chico', ic: 'enviar', attrs: `data-reenviar="${c.id}" aria-haspopup="dialog"` }) : menuBoton('Reenviar', 'enviar', contratos.map(cs => [`El contrato con ${esc(PROV[cp(cs).p])}`, { attrs: `data-reenviar="${cp(cs).id}" aria-haspopup="dialog"` }]));
  const mas = [];
  if (c.apartado) mas.push(['Soltarlo ya', { attrs: `data-soltar="${c.id}" aria-haspopup="dialog"` }]);
  if (e === 'porvencer') mas.push(['Ofrecérsela a otro', { href: `${B}/venta/2?e=${c.k}&d=${masDias(c.h, 1)}` }]);
  mas.push(['Ver en el plano', { href: `${B}/vender/${c.k}` }]);
  todo.filter(x => monDe(x) && monDe(x).e !== 'aprobado').forEach(x => mas.push([`Ver el armado${todo.length > 1 ? ` de ${x.cod || E(x.k).cod}` : ''}`, { href: `${B}/vender/panel?m=${monDe(x).id}#armado` }]));
  if (c.apartado) mas.push(['Cancelar el apartado…', { attrs: `data-cancelar="${c.id}" aria-haspopup="dialog"`, peligro: 1 }]);
  const barra = c.apartado ? btn('Firmar contrato', { href: `${B}/venta/4?ap=${c.id}`, v: 'pri', tam: 'chico' }) + btn('Darle 7 días más', { tam: 'chico', attrs: `data-prorrogar="${c.id}"` })
    : (e === 'porvencer' ? btn('Renovar', { href: `${B}/venta/2?e=${c.k}&p=${c.p}&d=${masDias(c.h, 1)}`, v: 'pri', tam: 'chico' }) : '') + editar + reenviar + botonTerminar(c, todo, contratos);
  const acciones = `<div class="barra-acc">${barra}${menuMas('esta venta', mas).replace('aria-label="Más acciones: esta venta"', 'aria-label="Más acciones de esta venta"')}</div>`;
  // El resumen, en una fila
  const fijo = todo.filter(x => !x.cobro).reduce((a, x) => a + x.m, 0), pcts = todo.filter(x => x.cobro);
  const hMax = todo.reduce((a, x) => x.h > a ? x.h : a, '0'), distintas = new Set(todo.map(x => x.h)).size > 1;
  const resumen = `<dl class="resumen-fila"><div><dt>Qué se vendió</dt><dd>${plural(todo.length, 'mueble', 'muebles')}${todo.some(x => x.pct) ? ', por partes' : ''}</dd></div><div><dt>A quién</dt><dd>${provs.map(p => esc(PROV[p])).join(' y ')}</dd></div>
    <div><dt>Cuánto al mes</dt><dd>${fijo ? $$(fijo) : ''}${pcts.length ? `${fijo ? ' y ' : ''}el ${pcts[0].cobro.pct} % de las ventas` : ''}</dd></div><div><dt>Hasta cuándo</dt><dd>${c.apartado ? `Sin firmar hasta el ${f(c.suelta)}` : f(hMax)}${distintas && !c.apartado ? ' <span class="t-chico c2">(el último)</span>' : ''}</dd></div></dl>`;
  const ap = c.apartado ? `<p class="linea-estado">${ic('reloj')}<span>Apartado sin firmar hasta el <b>${f(c.suelta)}</b>.</span>${def('Si caduca', `Si no se firma ni le das más días, el ${f(masDias(c.suelta, 1))} se suelta solo: el espacio queda libre en Vender, el apartado sale del panel y queda en el historial. Al proveedor no le llega ningún correo: el aviso sale al firmar.`)}</p>` : '';
  const pest = `<nav class="pestanas pestanas-pagina" aria-label="Partes de la ficha">${PEST_FICHA.map(([k, t]) => `<a class="pestana" href="${fichaH(id, '?tab=' + k)}" ${tab === k ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const titulo = (cs, i) => contratos.length > 1 ? `<h2 class="ficha-bloque-tit" id="cp-${cp(cs).id}-${i}">Contrato con ${esc(PROV[cp(cs).p])}</h2>` : '';
  let cuerpo;
  if (tab === 'cobro') cuerpo = contratos.map((cs, i) => `<section class="ficha-bloque">${titulo(cs, i)}${cobroHTML(cs)}</section>`).join('');
  else if (tab === 'correos') cuerpo = contratos.map((cs, i) => `<section class="ficha-bloque">${titulo(cs, i)}${correosHTML(cs)}</section>`).join('');
  else if (tab === 'archivos') cuerpo = `<section class="ficha-bloque">${archivosHTML(todo.map(x => x.k))}</section>`;
  else if (tab === 'historial') cuerpo = `<section class="ficha-bloque">${historialHTML(c, todo)}</section>`;
  else cuerpo = contratos.map((cs, i) => `<section class="ficha-bloque">${titulo(cs, i)}${lineasHTML(cs)}${cs.filter(x => x.pct).map(x => caraZonasHTML(x, q)).join('')}</section>`).join('');
  const html = `<div class="cab cab-ficha"><div class="cab-txt">${volverA('Panel de ventas', volver)}<h1 tabindex="-1">${esc(nombresDe(todo))}</h1><div class="fila envuelve mt-1"><span class="cod">${todo.map(x => x.cod || E(x.k).cod).join(', ')}</span>${insignia(st)}${provs.length > 1 ? `<span class="ins ins-neutro">${provs.length} contratos, uno por proveedor</span>${def('Uno por proveedor', 'Cada proveedor firma su contrato y recibe solo el suyo: nunca ve los muebles, las fechas ni la plata del otro.')}` : ''}</div></div>${acciones}</div>
    <div class="ficha">${resumen}${ap}${pest}<div class="ficha-cuerpo">${cuerpo}</div></div>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}
/* Muebles y fechas: una fila por mueble; con varios, cada fila con su «⋯» */
function lineasHTML(cs) {
  const B = base();
  return `<ul class="lineas">${cs.map(x => { const m = monDe(x), cod = x.cod || E(x.k).cod;
    return `<li><div class="crece"><b class="medio">${esc(E(x.k).n)}${x.pct ? `, el ${x.pct} %` : ''}</b> <span class="cod">${cod}</span><div class="t-chico c2">${f(x.d)} – ${f(x.h)} · ${x.marca ? `marca ${esc(x.marca)}` : 'sin marca'} · lo monta ${esc(SD.monta)}</div></div><span class="num medio">${x.cobro ? `el ${x.cobro.pct} %` : $$(x.m)}</span><span class="t-chico linea-etapa">${m ? NOMBRE_MT[m.e] : NOMBRE_EV[etapaV(x)]}</span>${cs.length > 1 ? menuMas(cod, [['Editar este mueble', { href: `${B}/venta/2?editar=${x.id}&linea=${x.k}` }], ['Terminar solo este mueble…', { attrs: `data-cancelar="${x.id}" data-alcance="linea" aria-haspopup="dialog"`, peligro: 1 }]]) : ''}</li>`; }).join('')}</ul>`;
}
/* Cobro: cómo se cobra; con % de las ventas, sus cortes (I-3) */
function cobroHTML(cs) {
  const c = cs[0], suma = cs.reduce((a, x) => a + x.m, 0);
  if (!c.cobro) return `<dl class="kv"><dt>Cómo se cobra</dt><dd>Valor fijo</dd><dt>Al mes</dt><dd>${$$(suma)}</dd><dt>Desde</dt><dd>${f(c.d)}</dd></dl>`;
  const p = c.cobro.pct, pend = cortePendiente(c);
  return `<dl class="kv"><dt>Cómo se cobra</dt><dd>El ${p} % de sus ventas ${def('De sus ventas', `Se cobra el ${p} % de lo que ${PROV[c.p]} vende en este mueble, según tu ERP. Nunca se suman ventas de otro proveedor.`)}</dd><dt>Corte</dt><dd>Cada mes</dd><dt>En «Valor contratado»</dt><dd>${ultimoCorte(c) ? `${$$(ultimoCorte(c).monto)} al mes · lo del último corte, ${mesCorto(ultimoCorte(c).mes)}` : '$ 0 · todavía sin corte'} ${def('En «Valor contratado»', 'Un contrato por % de las ventas suma lo de su último corte anotado. Sin corte todavía, suma $ 0 hasta que anotes el primero.')}</dd></dl>
    <div id="ver-cortes" class="mt-4"><div class="fila"><h3 class="t-chico semi crece">Cortes</h3>${pend ? btn(`Anotar las ventas de ${mesLargo(pend.mes)}`, { tam: 'chico', v: 'pri', attrs: `data-corte="${c.id}" aria-haspopup="dialog"` }) : ''}</div>
    <div class="tabla-env mt-2" tabindex="0" role="region" aria-label="Cortes"><table class="tabla tabla-lectura t-chico"><caption class="vh">Cortes de ${esc(PROV[c.p])}</caption><thead><tr><th scope="col">Mes</th><th scope="col" class="num">Ventas</th><th scope="col" class="num">Se cobra</th><th scope="col">Estado</th></tr></thead><tbody>
    ${(SIN_CORTE_DEMO() ? c.cortes.map(x => ({ mes: x.mes, ventas: null })) : c.cortes).map(x => `<tr><td>${mesCorto(x.mes)}</td><td class="num">${x.ventas == null ? '—' : $$(x.ventas)}</td><td class="num">${x.ventas == null ? '—' : $$(x.ventas * p / 100)}</td><td>${x.ventas == null ? `<span class="punto punto-urgente">Falta anotar</span>` : x.estado === 'cobrado' ? 'Cobrado' : 'Por cobrar'}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function historialHTML(c, todo) {
  const hist = [];
  if (c.apartado || c.hecho) hist.push(['Apartado', `${f(c.hecho || masDias(c.d, -10))}, por la Dueña (ejemplo)`]);
  if (!c.apartado) hist.push([`Firmado${todo.length > 1 ? `, ${todo.length} muebles` : ''}`, `${f(c.d < HOY ? masDias(c.d, -6) : masDias(HOY, -1))}, por la Dueña (ejemplo)`]);
  todo.forEach(x => { if (x.editado) hist.push([`Editado y reenviado (${x.cod || E(x.k).cod})`, `${f(x.editado)}, por la Dueña (ejemplo)`]); const m = monDe(x), cod = todo.length > 1 ? ` (${x.cod || E(x.k).cod})` : '';
    if (m && m.e === 'revisar') hist.push([`Foto del armado${cod}`, `hoy a las ${m.hora}, de ${SD.monta}`]);
    if (m && m.e === 'otra') hist.push([`Otra foto pedida${cod}: ${m.motivo.toLowerCase()}`, `${f(m.pedida)}, por la Dueña (ejemplo)`]);
    if (m && m.e === 'nosepudo') hist.push([`No se pudo armar${cod}: ${MOTIVOS_NS[m.motivo].toLowerCase()}`, `${f(m.desde)}, de ${SD.monta}`]);
    if (m && m.e === 'aprobado') hist.push([`Foto aprobada${cod}`, `${f(x.d < HOY ? masDias(x.d, 2) : HOY)}, por la Dueña (ejemplo)`]); });
  lineasDe(c).filter(x => x.cancelado).forEach(x => hist.push([`Cancelado: ${x.cod || E(x.k).cod}${x.motivoCancel ? `, ${x.motivoCancel.toLowerCase()}` : ''}`, `${f(x.cancelado)}, por la Dueña (ejemplo)`]));
  return `<ol class="historial">${hist.map(([t, d]) => `<li><div><div class="medio">${t}</div><div class="t-chico c2">${d}</div></div></li>`).join('')}</ol>`;
}

/* I-9: dónde va cada marca en la cara. 10 tramos del 10 %; lo libre, con trama */
function caraZonasHTML(x, q) {
  const k = x.k, ps = SD.con.filter(c => c.k === k && c.pct && etapaV(c));
  const dueno = Array(10).fill(null); ps.forEach(c => (c.tramos || []).forEach(i => { dueno[i] = c; }));
  const mano = q.get('mano') && ps.find(c => c.id === q.get('mano') && sinUbicar(c));
  if (mano && ZONA.id !== mano.id) { ZONA.id = mano.id; ZONA.cols = []; }
  const falta = ps.filter(sinUbicar), libres = dueno.filter(d => !d).length;
  const celda = (d, i) => { const sel = mano && ZONA.cols.includes(i), cls = sel ? `pc-${PCOLOR[mano.p]} zona-sel` : d ? `pc-${PCOLOR[d.p]}` : 'zona-libre';
    if (mano) return `<button type="button" class="zona-col ${cls}" data-zona-col="${i}" aria-pressed="${sel}" ${d ? `aria-disabled="true" data-motivo="Ese tramo es de ${esc(sinEj(PROV[d.p]))}."` : ''} aria-label="Tramo ${i + 1}${d ? ', de ' + esc(sinEj(PROV[d.p])) : sel ? ', elegido' : ', libre'}"><span>${i + 1}</span></button>`;
    return `<div class="zona-col ${cls}" aria-hidden="true"></div>`; };
  const rot = ps.filter(c => c.tramos).map(c => `<li><span class="muestra-prod pc-${PCOLOR[c.p]}" aria-hidden="true"></span>${esc(sinEj(PROV[c.p]))}, ${c.pct} %: tramos ${c.tramos.map(i => i + 1).join(', ')}</li>`).join('') + (libres ? `<li><span class="muestra-prod zona-libre" aria-hidden="true"></span>Libre: ${libres * 10} %</li>` : '');
  return `<div id="ver-cara" class="mt-6"><div class="fila"><h3 class="t-chico semi">Dónde va en la cara: ${esc(E(k).n)}</h3>${def('Dónde va en la cara', 'Lo ocupado lo deciden los contratos vivos, no el dibujo: el dibujo solo dice dónde va cada marca, para que quien monta sepa dónde armar.')}</div>
    <div class="zonas mt-2" ${mano ? `role="group" aria-label="Tramos de la cara: toca los de ${esc(sinEj(PROV[mano.p]))}"` : `role="img" aria-label="${esc(ps.filter(c => c.tramos).map(c => `${sinEj(PROV[c.p])} en los tramos ${c.tramos.map(i => i + 1).join(', ')}`).join('; ') || 'Nadie ubicado todavía')}"`}><div class="zonas-filas" aria-hidden="true">${Array.from({ length: ENTREPANOS }, () => '<i></i>').join('')}</div>${dueno.map(celda).join('')}</div>
    <ul class="leyenda t-chico mt-2">${rot}</ul>
    ${mano ? `<p class="t-chico mt-2"><b>Toca los tramos de ${esc(sinEj(PROV[mano.p]))}</b>: le tocan ${mano.pct / 10}. Llevas ${ZONA.cols.length}.</p><div class="fila envuelve mt-2">${btn('Confirmar', { tam: 'chico', v: 'pri', attrs: `data-zona-ok="${mano.id}"`, dis: ZONA.cols.length === mano.pct / 10 ? '' : `Elige ${mano.pct / 10} tramos.` })}${btn('No guardar', { tam: 'chico', href: fichaH(x.id, '?ver=cara') })}</div>`
      : falta.map(c => `<p class="linea-estado mt-2">${ic('info')}<span>Falta ubicar a <b>${esc(sinEj(PROV[c.p]))}</b> (${c.pct} %)</span><span class="fila envuelve empuja">${btn('Acomodar solas', { tam: 'chico', v: 'pri', attrs: `data-acomodar="${c.id}"` })}${btn('Dibujar a mano', { tam: 'chico', href: fichaH(x.id, `?ver=cara&mano=${c.id}`) })}</span></p>`).join('')}</div>`;
}

/* I-7: los correos de este contrato. El del proveedor lleva solo lo suyo; el de montaje, sin precios */
function correosHTML(cs) {
  const c = cs[0], L = [];
  if (!c.apartado) L.push(['proveedor', 'Contrato nuevo', `a ${PROV_CORREO[c.p] || 'nadie: el proveedor no tiene correo'}`, masDias(c.d < HOY ? c.d : HOY, -6)]);
  if (cs.some(x => x.editado)) L.push(['cambio', 'Tu contrato cambió', `a ${PROV_CORREO[c.p]}`, cs.find(x => x.editado).editado]);
  if (!c.apartado && c.d <= HOY) L.push(['montaje', 'Aviso de montaje, sin precios', `a ${SD.monta}`, masDias(c.d, -2)]);
  if (!L.length) return `<p class="t-chico c2">Todavía ninguno: el aviso al proveedor sale al firmar.</p>`;
  return `<dl class="kv"><dt>Correo del proveedor</dt><dd>${PROV_CORREO[c.p] || 'Sin correo'}</dd></dl><ul class="lineas mt-2">${L.map(([t, n, a, d]) => `<li><div class="crece"><b class="medio">${n}</b><div class="t-chico c2">${a}, el ${f(d)}</div></div>${enlace('Ver el correo', null, { attrs: `data-correo="${t}:${c.id}" aria-haspopup="dialog"` })}</li>`).join('')}</ul>${SD.practica ? `<p class="t-rotulo c2 mt-2">En la sede de ejemplo no sale ningún correo ${def('Sede de ejemplo', 'EJEMPLO es para practicar: lo que hagas ahí no le escribe a nadie.')}</p>` : ''}`;
}
function correoHTML(tipo, id) {
  const c = SD.con.find(x => x.id === id), cs = lineasProv(c).length ? lineasProv(c) : [c], fila = (k, v) => `<tr><td>${k}</td><td class="medio">${v}</td></tr>`;
  const espacio = cs.map(x => `${esc(E(x.k).n)} (${x.cod || E(x.k).cod})`).join(', ');
  if (tipo === 'montaje') return `<p class="t-chico c2">Para: ${SD.monta} y los responsables de montaje de ${esc(SD.n)}. Sin precios.</p><div class="correo"><p class="semi">Montaje: ${espacio}</p><table class="tabla tabla-lectura t-chico"><tbody>${fila('Proveedor', esc(PROV[c.p]))}${fila('Dónde', esc(mueble(E(c.k).m).donde))}${fila('Desde', f(c.d))}</tbody></table><p class="t-chico">${enlace('Abrir la tarea', '#t/k3m9-ejemplo')}: abre sin contraseña, solo esta tarea. Vence el 14 ene 2027.</p></div>`;
  const cambio = tipo === 'cambio';
  return `<p class="t-chico c2">Para: ${PROV_CORREO[c.p]}. Solo su contrato: nada de otros proveedores.</p><div class="correo"><p class="semi">${cambio ? 'Tu contrato cambió' : 'Confirmación de espacio'}: ${espacio} en ${esc(SD.n)}</p><table class="tabla tabla-lectura t-chico"><tbody>${fila('Proveedor', esc(PROV[c.p]))}${fila('Espacio', espacio)}${fila('Fechas', `${f(c.d)} – ${f(c.h)}`)}${fila('Valor', c.cobro ? `El ${c.cobro.pct} % de tus ventas en el espacio` : `${$$(cs.reduce((a, x) => a + x.m, 0))} al mes`)}</tbody></table><p class="t-chico c2">Cualquier ajuste sobre lo acordado, responde este correo.</p></div>`;
}

/* ── I-4: editar (el asistente en el paso 2, con todo cargado) ── */
function cargarEdicion(id, linea) {
  const c = SD.con.find(x => x.id === id); if (!c) return;
  if (V.edita && V.edita.id === id) { if (linea && V.esp.length > 1 && V.abierto !== linea && !V._linea) { V.abierto = linea; V._linea = 1; } return; }
  const cs = lineasProv(c);
  V = nuevo(); V.edita = { id, ids: cs.map(x => x.id), antes: cs.map(x => Object.assign({}, x)) };
  V.esp = cs.map(x => x.k); V.d = cs[0].d; V.h = cs[0].h; V.atajo = null; V.prov = PROV[c.p]; V.marca = c.marca || ''; V.correo = PROV_CORREO[c.p] || '';
  cs.forEach(x => { if (x.pct) V.partes[x.k] = x.pct; if (x.d !== V.d || x.h !== V.h) V.propio[x.k] = { d: x.d, h: x.h }; });
  if (c.cobro) { V.valor = 'ventas'; V.pv = c.cobro.pct; } else V.precio = cs.reduce((a, x) => a + x.m, 0);
  if (linea && cs.length > 1) { V.abierto = linea; V._linea = 1; }
}
function cambiosEdicion() {
  const L = [];
  V.edita.antes.forEach(a => { const k = a.k, cod = a.cod || E(k).cod;
    if (a.d !== dDe(k) || a.h !== hDe(k)) L.push(`${cod}: fechas ${f(a.d)} – ${f(a.h)} → <b>${f(dDe(k))} – ${f(hDe(k))}</b>`);
    if (PROV[a.p] !== provDe(k).trim()) L.push(`${cod}: proveedor ${esc(PROV[a.p])} → <b>${esc(provDe(k))}</b>`);
    if ((a.marca || '') !== marcaDe(k).trim()) L.push(`${cod}: marca ${a.marca ? esc(a.marca) : 'sin marca'} → <b>${esc(marcaDe(k)) || 'sin marca'}</b>`);
    if (V.valor === 'mensual' && Math.round(a.m) !== Math.round(mensualL(k))) L.push(`${cod}: ${$$(a.m)} → <b>${$$(mensualL(k))}</b> al mes`);
    if (V.valor === 'ventas' && a.cobro && a.cobro.pct !== V.pv) L.push(`${cod}: el ${a.cobro.pct} % → <b>el ${String(V.pv).replace('.', ',')} %</b> de sus ventas`); });
  return L;
}
function edicionHTML(motivo, choca, sinProv) {
  const B = base(), L = cambiosEdicion(), c = SD.con.find(x => x.id === V.edita.id), pr = provDe(V.esp[0]).trim() || PROV[c.p];
  return `<p class="frase">${L.length ? `Cambia el contrato con <b>${esc(pr)}</b>:` : 'Todavía no cambiaste nada.'}</p>${L.length ? `<ul class="lista-puntos t-chico">${L.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${choca ? `<div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>Un mueble choca con otra venta en sus fechas.</b> ${enlace('Cambiar sus fechas', `${B}/venta/2?editar=${V.edita.id}`)}</div></div>` : ''}${sinProv ? `<div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>Falta el proveedor.</b></div></div>` : ''}
    <div><h2 class="t-chico semi">Se envía de nuevo a</h2><ul class="lista-puntos t-chico"><li><span><b>Comercial</b>: gerente y administrador de ${esc(SD.n)}.</span></li><li><span><b>El proveedor</b>: ${PROV_CORREO[c.p] || 'sin correo'}, solo su contrato, con el asunto «Tu contrato cambió».</span></li><li><span><b>Montaje</b>: ${SD.monta}, sin precios.</span></li></ul>${SD.practica ? '<p class="t-chico c2 mt-1">En la sede de ejemplo no sale ningún correo: es para practicar.</p>' : ''}</div>`;
}

/* ── I-9 en la venta: vender por tramos o por entrepaños ── */
const TRAMOS = { gondola: 4, mural: 4, nevera: 6, punta: 1, isla: 1 }, ENTRE = { gondola: 5, mural: 6, punta: 5, nevera: 6, isla: 3 };
const partesDe = (k, modo) => (modo === 'tramos' ? TRAMOS : ENTRE)[E(k).tipo];
function partesModos(k) {
  if (!k || estado(k).e === 'enparte') return '';
  return [['tramos', 'Por tramos'], ['entrepanos', 'Por entrepaños']].filter(([m]) => partesDe(k, m) > 1).map(([m, t]) => `<button type="button" class="chip" aria-pressed="${V.parteModo === m}" data-parte-modo="${m}">${t}</button>`).join('');
}
function partesElegir(k) {
  if (!V.parteModo || !k) return '';
  const n = partesDe(k, V.parteModo), nom = i => V.parteModo === 'tramos' ? `Tramo ${i + 1}` : `Entrepaño ${i + 1}${i === 0 ? ' (arriba)' : i === n - 1 ? ' (abajo)' : ''}`;
  return `<div class="pila-2 mt-3"><span class="campo-rot" id="parte-rot">${V.parteModo === 'tramos' ? 'Qué tramos, de izquierda a derecha' : 'Qué entrepaños, de arriba abajo'}</span><div class="chips" role="group" aria-labelledby="parte-rot">${Array.from({ length: n }, (_, i) => `<button type="button" class="chip" aria-pressed="${V.parteSel.includes(i)}" data-parte-sel="${i}">${nom(i)}</button>`).join('')}</div>
    <p class="t-chico c2">${V.parteSel.length ? `Eliges ${V.parteSel.length} de ${n}: el ${pctDe(k)} % de la cara. Así ${SD.monta} sabe dónde va.` : `Toca los que se venden. Cada uno es 1 de ${n}.`}</p></div>`;
}

/* =====================================================================
   I-10: cargar contratos desde una planilla, en dos pasos (ronda 11: una página dentro del Panel de ventas)
   ===================================================================== */
function filasPlanilla() {
  if (PLANILLA.filas) return PLANILLA.filas;
  const libres = vendibles().filter(e => estado(e.k).e === 'libre').slice(0, 4);
  const provs = ['aseo', 'dulces', 'cafe', 'bebidas'];
  const F = libres.map((e, i) => ({ k: e.k, cod: e.cod, p: provs[i % 4], m: tarifa(e.k), d: '2027-01-01', h: '2027-06-30', estado: 'lista' }));
  if (F.length) F[F.length - 1] = Object.assign(F[F.length - 1], { estado: 'aviso', nota: 'La fecha «15/01» no trae el año: se leyó 15 ene 2027.', d: '2027-01-15' });
  F.push({ k: null, cod: 'GON-12·A', p: 'snacks', m: 450000, d: '2027-01-01', h: '2027-06-30', estado: 'no', nota: 'No hay un espacio GON-12·A en EJEMPLO.' });
  return (PLANILLA.filas = F);
}
function pPlanilla(q) {
  const paso = q.get('paso') === '2' ? 2 : 1, B = base(), volver = VOLVER_PANEL || `${B}/vender/panel`, F = paso === 2 ? filasPlanilla() : [], entran = F.filter(x => x.estado !== 'no');
  const n = s => F.filter(x => x.estado === s).length;
  const cuerpo = paso === 1 ? `<p class="t-chico">Columnas: <b>Espacio</b>, Sede, <b>Proveedor</b>, Correo, Marca, <b>Valor al mes</b>, <b>Desde</b>, <b>Hasta</b> y Nota. ${def('Formato de la planilla', 'Las fechas se leen día primero: 15/09/2026 es el 15 de septiembre. Es el mismo formato que «Exportar CSV»: lo que bajas, lo puedes volver a subir. Las partes y los porcentajes se venden en Vender, uno por uno.')}</p>
      <div class="soltar-aqui">${ic('subir', 20)}<span>Arrastra el archivo, Excel o CSV, o toca para elegirlo</span>${btn('Elegir la planilla', { tam: 'chico', href: `${B}/vender/panel/planilla?paso=2` })}</div>`
    : `<p class="t-chico"><b>contratos-ejemplo.csv</b>: ${plural(F.length, 'fila', 'filas')}. <span class="semi">${n('lista')} listas</span>, ${n('aviso')} con aviso y ${n('no')} no entra.</p>
      <div class="tabla-env" tabindex="0" role="region" aria-label="Filas de la planilla"><table class="tabla t-chico"><caption class="vh">Filas de la planilla</caption><thead><tr><th scope="col">Espacio</th><th scope="col">Proveedor</th><th scope="col">Fechas</th><th scope="col" class="num">Al mes</th><th scope="col">Qué pasa</th></tr></thead><tbody>
      ${F.map(x => `<tr><td class="medio">${x.cod}</td><td>${esc(PROV[x.p])}</td><td>${f(x.d)} – ${f(x.h)}</td><td class="num">${$$(x.m)}</td><td>${x.estado === 'lista' ? '<span class="punto punto-ok">Lista</span>' : x.estado === 'aviso' ? `<span class="punto punto-hueco">Con aviso</span><div class="t-rotulo c2">${x.nota}</div>` : `<span class="punto punto-urgente">No entra</span><div class="t-rotulo c2">${x.nota}</div>`}</td></tr>`).join('')}</tbody></table></div>`;
  const pie = paso === 1 ? btn('Cancelar', { v: 'fantasma', href: volver }) : btn('Atrás', { href: `${B}/vender/panel/planilla`, ic: 'volver' }) + '<span class="empuja"></span>' + btn(`Guardar ${entran.length} y avisar`, { v: 'pri', attrs: 'data-planilla-ok="1"', dis: entran.length ? '' : 'Ninguna fila entra.' });
  const html = cab('Cargar contratos de una planilla', esc(SD.n), '', volverA('Panel de ventas', volver))
    + `<section class="tarjeta" aria-label="La planilla"><div class="tarjeta-cab"><ol class="pasos-asis" aria-label="Pasos">${paso === 1 ? '<li aria-current="step"><i>1</i>Elegir la planilla</li><li><i>2</i>Revisar y guardar</li>' : `<li class="hecho"><i>${ic('ok', 12)}</i>Elegir la planilla</li><li aria-current="step"><i>2</i>Revisar y guardar</li>`}</ol></div>
      <div class="tarjeta-cuerpo pila">${cuerpo}</div><div class="tarjeta-pie">${pie}</div></section>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}

/* =====================================================================
   I-2 e I-1: la cuenta (franja, suspendida), el ingreso y el registro, la política
   ===================================================================== */
function franjaCuenta() {
  if (!['gracia', 'solo_lectura'].includes(CUENTA.estado)) return '';
  const lect = CUENTA.estado === 'solo_lectura', dueno = ROL !== 'equipo';
  return `<div class="franja ${lect ? 'franja-lectura' : ''}" role="status">${ic(lect ? 'error' : 'info')}<b>${lect ? 'Cuenta en solo lectura' : 'Pago pendiente'}</b><span class="crece">${lect ? 'Se puede ver y consultar todo, pero no guardar cambios en el plano, los contratos ni los montajes hasta ponerse al día. ' : ''}${dueno ? 'El detalle y cómo ponerse al día están en la suscripción.' : 'El dueño del supermercado ve el detalle y cómo ponerse al día.'}</span>${dueno ? enlace('Ver la suscripción', '#config/plan') : ''}${enlace('Volver a mirar el estado', null, { attrs: 'data-aviso="Mirando… La cuenta sigue igual."' })}</div>`;
}
function pSuspendida() {
  const dueno = ROL !== 'equipo';
  return `<main id="contenido" class="pantalla-sola" tabindex="-1"><section class="tarjeta sola"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><h1 tabindex="-1" class="t-titulo mt-4">El servicio está suspendido</h1>
    <p class="c2 mt-2">${dueno ? 'El servicio de este supermercado está suspendido. El motivo y cómo ponerse al día están en la suscripción.' : 'El servicio de este supermercado está suspendido. El dueño ve el motivo y cómo ponerse al día.'}</p>
    <div class="fila envuelve mt-4">${dueno ? btn('Ver la suscripción', { href: '#config/plan', v: 'pri' }) : ''}${btn('Volver a mirar el estado', { attrs: 'data-aviso="Mirando… La cuenta sigue suspendida."' })}${btn('Cerrar sesión', { href: '#ingresar', v: 'fantasma' })}</div>
    <p class="t-chico c2 mt-4">Cuando RECABRA reactive la cuenta, esta pantalla se levanta sola: se vuelve a consultar cada pocos minutos. Nunca se suspende sola: lo decide una persona de RECABRA.</p></section></main>`;
}
const REG = { pol: false, ter: false, crear: false };
function hojaIngreso(h) { return `<main id="contenido" class="pantalla-sola" tabindex="-1"><section class="tarjeta sola">${h}</section></main>`; }
function pIngresar(q) {
  const crear = q.get('crear') === '1';
  return hojaIngreso(`<span class="logo" aria-hidden="true">${LOGO_SVG}</span><h1 tabindex="-1" class="t-titulo mt-4">${crear ? 'Crear una cuenta' : 'Ingresar a RECABRA'}</h1>
    ${btn('Continuar con Google', { ancho: true, tam: 'grande', href: '#inicio?como=admin', ic: 'persona' })}<p class="t-chico c2 separador-o">o con correo</p>
    <label class="campo"><span>Correo</span><input class="entrada" type="email" autocomplete="email" spellcheck="false" placeholder="tu@supermercado.ejemplo…"></label>
    <label class="campo"><span>Contraseña</span><input class="entrada" type="password" autocomplete="${crear ? 'new-password' : 'current-password'}"></label>
    ${crear ? btn('Crear cuenta', { v: 'pri', ancho: true, tam: 'grande', attrs: 'data-aviso="Te mandamos un correo para verificar tu cuenta. Confírmalo y vuelve a entrar."' }) : btn('Ingresar', { v: 'pri', ancho: true, tam: 'grande', href: '#inicio?como=admin' })}
    <div class="fila envuelve">${crear ? enlace('Ya tengo cuenta', '#ingresar') : enlace('Crear una cuenta', '#ingresar?crear=1') + enlace('Olvidé mi contraseña', null, { attrs: 'data-aviso="Te mandamos un enlace para elegir una contraseña nueva."' })}</div>
    <p class="t-chico c2">Al entrar, la administración llega a Tus sedes; quien monta, a Hoy.</p>
    <div class="sep-arriba"><p class="t-chico c2">¿Vas a registrar tu supermercado en RECABRA?</p>${enlace('Registrar un supermercado nuevo', '#ingresar/registro')}</div>`);
}
function pRegistro() {
  const listo = REG.pol && REG.ter;
  return hojaIngreso(`${volverA('Ingresar', '#ingresar')}<h1 tabindex="-1" class="t-titulo mt-2">Registrar un supermercado nuevo</h1>
    <p class="t-chico c2">Esto crea un supermercado <b>nuevo y vacío</b>, contigo como dueño, separado de cualquier otro. Si trabajas para un supermercado que ya usa RECABRA, no lo crees: pídele a su dueño una invitación a tu correo.</p>
    <label class="campo"><span>Nombre del supermercado</span><input class="entrada" id="reg-nombre" value="Supermercado La Esquina (ejemplo)" autocomplete="organization"></label>
    <label class="campo"><span>Código</span><input class="entrada" id="reg-codigo" value="la_esquina" autocomplete="off" spellcheck="false" aria-describedby="reg-codigo-ayuda"><span class="campo-ayuda" id="reg-codigo-ayuda">Minúsculas, sin espacios ni tildes, arranca con una letra. Así lo identifica el sistema: no se puede cambiar después.</span></label>
    <label class="casilla"><input type="checkbox" data-reg="pol" ${REG.pol ? 'checked' : ''}><span>Leí y acepto la Política de Tratamiento de Datos Personales.</span></label>
    <label class="casilla"><input type="checkbox" data-reg="ter" ${REG.ter ? 'checked' : ''}><span>Leí y acepto, en nombre del supermercado, los Términos del servicio.</span></label>
    <div class="fila envuelve">${enlace('Leer la política', null, { attrs: 'data-legal="politica" aria-haspopup="dialog"' })}${enlace('Leer los términos', null, { attrs: 'data-legal="terminos" aria-haspopup="dialog"' })}</div>
    ${btn('Crear y entrar', { v: 'pri', ancho: true, tam: 'grande', href: listo ? '#inicio?como=admin&bienvenida=1' : '', dis: listo ? '' : !REG.pol ? 'Para fundar el cliente hay que aceptar la Política de Tratamiento de Datos Personales.' : 'Para fundar el cliente hay que aceptar los Términos del servicio.' })}
    <p class="t-chico c2">Nace en el plan gratis, con la sede de ejemplo para practicar.</p>`);
}
function dialogoPolitica(cual) {
  const ter = cual === 'terminos';
  return `<div class="velo" data-capa="politica"><div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="pol-tit"><div class="dialogo-cab"><h2 id="pol-tit" class="crece" tabindex="-1">${ter ? 'Publicamos los Términos del servicio' : 'Actualizamos la Política de Tratamiento de Datos'}</h2></div>
    <div class="dialogo-cuerpo"><p>${ter ? 'Como dueña del supermercado, hace falta que los revises y los aceptes en su nombre.' : 'Para seguir usando RECABRA con tu cuenta hace falta que la revises y la aceptes.'}</p>
     <p class="t-chico"><b>Versión ${recuadro('número de la versión vigente: lo pone el dueño')}.</b> Qué cambió: ${recuadro('texto vigente de la política: lo pone el dueño')}</p>
     <p>${enlace(ter ? 'Leer los Términos del servicio' : 'Leer la política completa', null, { attrs: `data-legal="${ter ? 'terminos' : 'politica'}"` })}</p></div>
    <div class="dialogo-pie">${btn('Ahora no', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' })}${btn('Aceptar', { v: 'pri', attrs: 'data-aceptar-politica="1"' })}</div></div></div>`;
}

/* =====================================================================
   I-7 e I-8: la tarea abierta por enlace (sin cuenta) y «No se pudo»
   ===================================================================== */
const enlaceCab = token => `<p class="t-chico c2">Te llegó por correo. Este enlace abre solo esta tarea, sin contraseña, y vence el ${f(ENLACES[token].vence)}.</p>`;
function pEnlace(token, sub) {
  const L = ENLACES[token];
  if (!L || L.estado !== 'vivo') { const cortado = L && L.estado === 'cortado';
    return { id: 'enlace-no', html: cel(`<h1 tabindex="-1">${cortado ? 'Este enlace ya no abre' : 'Este enlace venció'}</h1><p class="c2">${cortado ? 'Quien administra lo cortó. Si te toca armar, pídele uno nuevo.' : 'Pídele a quien administra que te mande uno nuevo.'}</p>`, '', true) }; }
  if (sub === 'enviada') return { id: 'monta-enviada', html: pMontaTarea(L.tarea, true, token) };
  if (sub === 'no-se-pudo') return { id: 'monta-nosepudo', html: pNoSePudo(L.tarea, false, token) };
  if (sub === 'avisado') return { id: 'monta-avisado', html: pNoSePudo(L.tarea, true, token) };
  return { id: 'enlace', html: pMontaTarea(L.tarea, false, token) };
}
function pNoSePudo(id, avisado, token) {
  const vuelta = token ? `#t/${token}` : `#monta/${id}`;
  if (avisado) { const t = tareas().find(x => x.id === id);
    if (t) { if (id.startsWith('p-')) { const p = SD.plan.find(x => x.k === id.slice(2)); p.etapa = 'nosepudo'; p.motivo = MOTIVOS_NS[NS_MOTIVO || 'otro']; p.pedida = HOY; } else { const m = SD.mon.find(x => x.id === id); m.e = 'nosepudo'; m.motivo = NS_MOTIVO || 'otro'; m.desde = HOY; } }
    return cel(`<span class="listo-ic">${ic('ok', 24)}</span><h1 tabindex="-1">Avisaste que no se pudo</h1><p class="c2">Le llegó a quien administra, en su panel. Cuando lo resuelva, la tarea te vuelve a llegar.</p>${token ? '<p class="t-chico c2">Ya puedes cerrar esta página.</p>' : btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}`, 'hoy', token); }
  const t = tareas().find(x => x.id === id); if (!t) return pMonta();
  return cel(`${volverA('Volver a la tarea', vuelta)}<h1 tabindex="-1" class="mt-2">No se pudo armar la ${esc(E(t.k).n)}</h1>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">¿Por qué?</legend>${Object.entries(MOTIVOS_NS).map(([k, txt]) => `<label class="casilla"><input type="radio" name="ns" data-ns="${k}" ${NS_MOTIVO === k ? 'checked' : ''}><span>${txt}</span></label>`).join('')}</fieldset>
    <label class="campo"><span>Nota (opcional)</span><textarea class="entrada" rows="3" placeholder="Lo que quieras que sepa quien administra…"></textarea></label>
    ${btn('Avisar que no se pudo', { href: NS_MOTIVO ? `${vuelta}/avisado` : '', v: 'pri', ancho: true, tam: 'grande', dis: NS_MOTIVO ? '' : 'Elige el motivo.' })}`, 'hoy', token);
}

/* =====================================================================
   Configuración: Tarifas (I-12), Equipo (I-14 e I-7), Conexiones (I-13), Datos y seguridad (I-6), Plan y cuenta (I-2)
   ===================================================================== */
function cfgTarifas(q) {
  const S = sede(q.get('sede')) || SEDES[0], ed = q.get('editar'), S0 = SD; SD = S;
  const filas = ['gondola', 'punta', 'nevera', 'mural', 'isla'].map(t => { const propia = TARIFA_SEDE[S.id + ':' + t];
    if (ed === t) return `<tr class="editando"><td class="medio">${TIPO[t].n}</td><td class="t-chico c2">${TIPO[t].med}</td><td class="num"><label class="vh" for="tar-gen">Tarifa general de ${TIPO[t].n}</label><span class="unidad"><input class="entrada num" id="tar-gen" inputmode="numeric" value="${miles(TIPO[t].t)}" autocomplete="off"><span>$</span></span></td>
      <td><label class="casilla casilla-chica"><input type="checkbox" id="tar-igual" ${propia ? '' : 'checked'} data-tar-igual="1"><span>Igual que la general</span></label><label class="vh" for="tar-sede">Tarifa de ${TIPO[t].n} en ${esc(S.n)}</label><span class="unidad ${propia ? '' : 'oculto'}" data-tar-sede-caja="1"><input class="entrada num" id="tar-sede" inputmode="numeric" value="${miles(propia || TIPO[t].t)}" autocomplete="off"><span>$</span></span></td>
      <td class="num"><span class="fila">${btn('Guardar', { tam: 'chico', v: 'pri', attrs: `data-tar-ok="${t}" data-sede="${S.id}"` })}${btn('No guardar', { tam: 'chico', v: 'fantasma', href: `#config/tarifas?sede=${S.id}` })}</span></td></tr>`;
    return `<tr><td class="medio">${TIPO[t].n}</td><td class="t-chico c2">${TIPO[t].med}</td><td class="num">${$$(TIPO[t].t)}</td><td>${propia ? `<b class="medio">${$$(propia)}</b>` : '<span class="c2">Igual que la general</span>'}</td><td class="num">${btn('Cambiar', { tam: 'chico', v: 'fantasma', href: `#config/tarifas?sede=${S.id}&editar=${t}`, attrs: `aria-label="Cambiar la tarifa de ${TIPO[t].n}"` })}</td></tr>`; }).join('');
  SD = S0;
  return `<section class="tarjeta" aria-labelledby="tar-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="tar-tit">Tarifas al mes</h2><span class="t-chico c2">El precio de lista de cada tipo de espacio. Cada venta parte de aquí; lo que ya se firmó no cambia.</span></div></div>
    <div class="tabla-herr"><div class="chips" role="group" aria-label="Ver la columna «Esta sede» de">${SEDES.filter(s => s.muebles.length).map(s => `<a class="chip" href="#config/tarifas?sede=${s.id}" ${s === S ? 'aria-current="true"' : ''}>${esc(s.n)}</a>`).join('')}</div></div>
    <div class="tabla-env"><table class="tabla"><thead><tr><th scope="col">Tipo de espacio</th><th scope="col">Medidas</th><th scope="col" class="num">General, al mes</th><th scope="col">En ${esc(S.n)}</th><th scope="col"><span class="vh">Acción</span></th></tr></thead><tbody>${filas}</tbody></table></div></section>
    ${temporadasHTML(q)}`;
}
function cfgEquipo() {
  const dueno = ROL !== 'equipo';
  const est = u => u.estado === 'activa' ? '<span class="punto punto-ok">Activa</span>' : u.estado === 'invitada' ? `<span class="punto punto-hueco">Invitación enviada</span><div class="t-rotulo c2">el ${f(u.desde)}</div>` : '<span class="punto punto-tinta">Desactivada</span>';
  const acc = u => !dueno || u.papel === 'dueno' ? '' : u.estado === 'invitada' ? btn('Revocar la invitación', { tam: 'chico', v: 'fantasma', attrs: `data-revocar="${u.id}" aria-haspopup="dialog"` }) : u.estado === 'activa' ? btn('Desactivar', { tam: 'chico', v: 'fantasma', attrs: `data-desactivar="${u.id}" aria-haspopup="dialog"` }) : btn('Activar', { tam: 'chico', v: 'fantasma', attrs: `data-activar="${u.id}"` });
  const papel = u => !dueno || u.papel === 'dueno' ? `<b class="medio">${PAPEL[u.papel][0]}</b>` : `<span class="selector"><select class="entrada" data-papel="${u.id}" aria-label="Papel de ${esc(u.n)}">${['admin', 'monta'].map(p => `<option value="${p}" ${u.papel === p ? 'selected' : ''}>${PAPEL[p][0]}</option>`).join('')}</select>${ic('abajo')}</span>`;
  return `<section class="tarjeta" aria-labelledby="eq-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="eq-tit">Equipo</h2><span class="t-chico c2">${dueno ? 'Cada persona con su papel. Solo el dueño invita, cambia papeles y desactiva.' : 'Lo cambia el dueño del supermercado.'}</span></div>${dueno ? btn('Invitar a alguien', { v: 'pri', tam: 'chico', ic: 'mas', attrs: 'data-invitar="1" aria-haspopup="dialog"' }) : ''}</div>
    <div class="tabla-env tabla-equipo"><table class="tabla"><thead><tr><th scope="col">Persona</th><th scope="col">Papel</th><th scope="col">Sedes</th><th scope="col">Estado</th><th scope="col"><span class="vh">Acción</span></th></tr></thead><tbody>${EQUIPO.map(u => `<tr><td><span class="medio">${esc(u.n)}</span><div class="t-rotulo c2">${u.correo}</div></td><td>${papel(u)}</td><td class="t-chico">${u.sedes}</td><td class="t-chico">${est(u)}</td><td class="num">${acc(u)}</td></tr>`).join('')}</tbody></table></div>
    <dl class="pila-2 t-chico papeles">${Object.values(PAPEL).map(([t, d]) => `<div><dt class="semi">${t}</dt><dd class="c2">${d}</dd></div>`).join('')}</dl></section>
   <section class="tarjeta mt-6" aria-labelledby="pub-tit"><div class="tarjeta-cab"><h2 id="pub-tit">Quién planifica y publica planogramas</h2></div><div class="tarjeta-cuerpo"><fieldset class="pila-2 limpio"><legend class="vh">Quién publica</legend>
     ${[['admin', 'Solo administración', 'Planifica y publica en todos los muebles.'], ['equipo', 'También el equipo', 'El equipo planifica solo los muebles que no se venden.']].map(([v, t, d]) => `<label class="casilla"><input type="radio" name="publica" data-publica="${v}" ${PUBLICA === v ? 'checked' : ''} ${dueno ? '' : 'disabled'}><span><b class="medio">${t}</b><br><span class="t-chico c2">${d}</span></span></label>`).join('')}</fieldset></div></section>
   <section class="tarjeta mt-6" aria-labelledby="av-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="av-tit">Quién recibe los avisos</h2><span class="t-chico c2">Comercial recibe los contratos con su valor. Montaje recibe el aviso de montaje con su enlace, sin precios.</span></div>${btn('Enviar correo de prueba', { tam: 'chico', ic: 'correo', attrs: 'data-aviso="Te mandamos un correo de prueba. En la sede de ejemplo no sale ningún correo."' })}</div>
    <div class="tabla-env"><table class="tabla"><thead><tr><th scope="col">Sede</th><th scope="col">Comercial</th><th scope="col">Montaje</th></tr></thead><tbody>${SEDES.map(s => { const a = AVISOS_SEDE[s.id] || { comercial: '', montaje: '' }; return `<tr><td class="medio">${esc(s.n)}</td><td><label class="vh" for="av-c-${s.id}">Correo comercial de ${esc(s.n)}</label><input class="entrada" type="email" id="av-c-${s.id}" value="${a.comercial}" placeholder="Nadie todavía…" autocomplete="off" spellcheck="false"></td><td><label class="vh" for="av-m-${s.id}">Correo de montaje de ${esc(s.n)}</label><input class="entrada" type="email" id="av-m-${s.id}" value="${a.montaje}" placeholder="Nadie todavía…" autocomplete="off" spellcheck="false"></td></tr>`; }).join('')}</tbody></table></div>
    <div class="tarjeta-pie"><span class="t-chico">Recordatorio de vencimiento: 30 y 7 días antes, a comercial.</span><span class="empuja"></span>${btn('Guardar', { tam: 'chico', attrs: 'data-aviso="Guardaste quién recibe los avisos."' })}</div></section>
   <section class="tarjeta mt-6" aria-labelledby="ce-tit"><div class="tarjeta-cab"><h2 id="ce-tit">Cortar un enlace</h2></div><div class="tarjeta-cuerpo pila-2"><p class="t-chico">Si un enlace de montaje o de guía llegó a quien no debía, pégalo aquí y deja de abrir. Los demás siguen andando.</p>
    <div class="fila-4"><label class="campo crece"><span>Enlace a cortar</span><input class="entrada" id="cortar-in" placeholder="Pega aquí el enlace del correo de montaje o de la guía…" autocomplete="off" spellcheck="false"></label>${btn('Cortar el enlace', { attrs: 'data-cortar="1"' })}</div></div></section>`;
}
function cfgConexiones(q) {
  const camino = q.get('camino') === 'siesa' ? 'siesa' : CONEX.camino, dueno = ROL !== 'equipo';
  const opcion = (v, t, d, est) => `<label class="casilla"><input type="radio" name="camino" data-camino="${v}" ${camino === v ? 'checked' : ''}><span class="crece"><b class="medio">${t}</b> ${est}<br><span class="t-chico c2">${d}</span></span></label>`;
  const api = `<section class="tarjeta mt-6" aria-labelledby="api-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="api-tit">Tu ERP, por API</h2><span class="t-chico c2">El sistema de inventario, ventas y contabilidad de tu supermercado.</span></div><span class="ins ins-neutro">Del plan pago</span></div>
     <div class="tarjeta-cuerpo pila"><dl class="kv"><dt>Dirección de la API</dt><dd class="cod">https://api.recabra.ejemplo/integracion/v1</dd></dl>
      <table class="tabla tabla-lectura t-chico"><caption class="vh">Qué intercambia</caption><tbody><tr><td class="medio">Productos</td><td>Para buscar el producto de tu ERP al planificar una cara.</td></tr><tr><td class="medio">Ventas</td><td>Para los contratos que se cobran por % de las ventas, «Sugerir el reparto» y «Rinde más que su espacio».</td></tr><tr><td class="medio">Cobros</td><td>Tu ERP recoge lo que se le cobra a cada proveedor y contesta con su documento.</td></tr></tbody></table>
      <h3 class="t-chico semi">Llaves</h3><div class="tabla-env"><table class="tabla t-chico"><thead><tr><th scope="col">Nombre</th><th scope="col">Creada</th><th scope="col">Último uso</th><th scope="col"><span class="vh">Acción</span></th></tr></thead><tbody>${CONEX.llaves.map(k => `<tr><td class="medio">${esc(k.n)}</td><td>${f(k.creada)}</td><td>${f(k.uso)}</td><td class="num">${dueno ? btn('Revocar', { tam: 'chico', v: 'fantasma', attrs: `data-revocar-llave="${k.id}" aria-haspopup="dialog"` }) : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="c2">Todavía ninguna</td></tr>'}</tbody></table></div>
      ${CONEX.nueva ? `<div class="alerta">${ic('llave')}<div class="crece"><b>La llave «${esc(CONEX.nueva.n)}»: cópiala ahora, no se vuelve a mostrar</b><span class="cod">rk_ejemplo_7Fq2…Xw9</span><div class="fila envuelve mt-2">${btn('Copiar la llave', { tam: 'chico', attrs: 'data-aviso="Copiaste la llave."' })}${btn('Listo, ya está guardada', { tam: 'chico', v: 'pri', attrs: 'data-llave-lista="1"' })}</div></div></div>`
        : dueno ? `<div class="fila-4"><label class="campo crece"><span>Nombre de la llave nueva</span><input class="entrada" id="llave-nombre" placeholder="ERP, Pruebas en Postman…" autocomplete="off"></label>${btn('Crear una llave', { ic: 'llave', attrs: 'data-crear-llave="1"' })}</div>` : '<p class="t-chico c2">Las llaves las crea y las revoca el dueño de la cuenta.</p>'}</div></section>`;
  const sedesCO = SEDES.map(s => `<tr><td class="medio">${esc(s.n)}</td><td><label class="vh" for="co-${s.id}">Centro de operación de ${esc(s.n)}</label><span class="selector"><select class="entrada" id="co-${s.id}"><option value="">Sin emparejar</option>${Object.values(SIESA_CO).filter(Boolean).map(c => `<option ${SIESA_CO[s.id] === c ? 'selected' : ''}>${c}</option>`).join('')}</select>${ic('abajo')}</span></td></tr>`).join('');
  const nit = Object.entries(PROV).slice(0, 4).map(([k, n], i) => `<tr><td class="medio">${esc(n)}</td><td><label class="vh" for="nit-${k}">NIT de ${esc(n)}</label><input class="entrada" id="nit-${k}" value="${i < 2 ? '900.000.00' + (i + 1) + '-' + i + ' (ejemplo)' : ''}" placeholder="Sin NIT…" autocomplete="off"></td></tr>`).join('');
  const siesa = `<section class="tarjeta mt-6" aria-labelledby="si-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="si-tit">Siesa Enterprise, por Siesa Hub</h2><span class="t-chico c2">RECABRA solo lee: productos y ventas, cada noche. Solo escribes aquí las credenciales.</span></div><span class="ins ins-neutro">Solo lectura</span></div>
     <div class="tarjeta-cuerpo pila"><div class="rejilla-2"><label class="campo"><span>Tu compañía en Siesa</span><input class="entrada" placeholder="El identificador de tu compañía ante Siesa (ejemplo)…" autocomplete="off"><span class="campo-ayuda">En Siesa Hub › Administración › Compañías.</span></label>
      <label class="campo"><span>client_id</span><input class="entrada" placeholder="cliente-ejemplo…" autocomplete="off" spellcheck="false"></label><label class="campo"><span>conni_key</span><input class="entrada" placeholder="llave-ejemplo…" autocomplete="off" spellcheck="false"></label><label class="campo"><span>conni_token</span><input class="entrada" type="password" placeholder="token-ejemplo…" autocomplete="off"></label></div>
      <fieldset class="pila-2 limpio"><legend class="campo-rot">Ambiente de Siesa</legend><div class="chips" role="radiogroup" aria-label="Ambiente de Siesa"><button type="button" class="chip" role="radio" aria-checked="true">Pruebas</button><button type="button" class="chip" role="radio" aria-checked="false">Producción</button></div></fieldset>
      <div class="fila envuelve">${btn('Probar la conexión', { attrs: 'data-aviso="Así se ve cuando la prueba sale bien: leímos 2 centros de operación (ejemplo). En el prototipo no se llama a Siesa."' })}${dueno ? btn('Conectar Siesa', { v: 'pri', attrs: 'data-siesa="1" aria-haspopup="dialog"' }) : ''}</div>
      <h3 class="t-chico semi">Emparejar las sedes con los centros de operación</h3><div class="tabla-env"><table class="tabla t-chico"><thead><tr><th scope="col">Sede</th><th scope="col">Centro de operación en Siesa</th></tr></thead><tbody>${sedesCO}</tbody></table></div>
      <h3 class="t-chico semi">NIT de los proveedores</h3><p class="t-chico c2">Para saber de quién son las ventas que llegan de Siesa.</p><div class="tabla-env"><table class="tabla t-chico"><thead><tr><th scope="col">Proveedor</th><th scope="col">NIT</th></tr></thead><tbody>${nit}</tbody></table></div>
      <h3 class="t-chico semi">Productos compartidos</h3><label class="casilla"><input type="checkbox" checked><span>Contar los productos que venden dos proveedores para los dos<br><span class="t-chico c2">Si no, cada producto cuenta solo para el proveedor de su NIT.</span></span></label></div></section>`;
  return `<section class="tarjeta" aria-labelledby="con-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="con-tit">Con qué sistema se conecta</h2><span class="t-chico c2">Conecta RECABRA con el sistema de tu supermercado para no escribir dos veces lo mismo. Un supermercado se conecta por un solo camino.</span></div></div>
    <div class="tarjeta-cuerpo"><fieldset class="pila-2 limpio"><legend class="vh">Camino</legend>${opcion('api', 'Otro sistema (por API)', 'Tu sistema le manda a RECABRA los productos y las ventas con una llave que generas aquí, y recoge los cobros.', CONEX.camino === 'api' ? '<span class="punto punto-ok t-chico">Conectado</span>' : '')}${opcion('siesa', 'Siesa Enterprise', 'RECABRA lee de Siesa tus productos y tus ventas cada noche.', CONEX.camino === 'siesa' ? '<span class="punto punto-ok t-chico">Conectado</span>' : '<span class="t-chico c2">Sin conectar</span>')}</fieldset></div></section>${camino === 'siesa' ? siesa : api}`;
}
function cfgDatos() {
  const filtro = (leerHash().q.get('bit') || 'todo'), B = BITACORA.filter(b => filtro === 'todo' || b[3] === filtro);
  return `<section class="tarjeta" aria-labelledby="cs-tit"><div class="tarjeta-cab"><h2 id="cs-tit">Copia de seguridad</h2><span class="ins ins-neutro">Solo el dueño</span></div><div class="tarjeta-cuerpo pila-2"><p class="t-chico">Todo el supermercado en un archivo ZIP: planos, espacios, contratos, proveedores, montajes con sus fotos, documentos y configuración. Bájala cada tanto y guárdala fuera de RECABRA, en tu computador o en Drive.</p>
    <div>${btn('Descargar copia de seguridad', { ic: 'bajar', attrs: 'data-copia="1"' })}</div><p class="t-chico c2">Trae los valores de los contratos y los datos de contacto: trátala como un documento confidencial. Cada descarga queda en la bitácora.</p></div></section>
   <section class="tarjeta mt-6" aria-labelledby="td-tit"><div class="tarjeta-cab"><h2 id="td-tit">Tus datos</h2></div><div class="tarjeta-cuerpo pila"><p class="t-chico">Política de Tratamiento de Datos Personales (Ley 1581/2012). Los datos del supermercado y la supresión solo los puede pedir el dueño. Tus datos personales los baja cada persona desde su cuenta: «Descargar mis datos».</p>
    <div class="fila envuelve">${btn('Descargar los datos del supermercado', { ic: 'bajar', attrs: 'data-aviso="Listo: el archivo con los datos del supermercado se está descargando. Queda en la bitácora."' })}${btn('Descargar mis datos', { ic: 'persona', attrs: 'data-aviso="Se descargaron tus datos personales."' })}</div>
    <div class="pila-2"><label class="campo"><span>Solicitar supresión (motivo opcional)</span><textarea class="entrada" rows="2" id="sup-motivo" placeholder="Por qué quieres que se borren los datos del supermercado…"></textarea></label><div>${btn('Solicitar supresión', { v: 'peligro', attrs: 'data-supresion="1" aria-haspopup="dialog"' })}</div></div></div></section>
   <section class="tarjeta mt-6" aria-labelledby="bi-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="bi-tit">Bitácora</h2><span class="t-chico c2">Quién hizo qué y cuándo.</span></div></div><div class="tabla-herr"><div class="chips" aria-label="Filtrar la bitácora">${['todo', 'Contratos', 'Planogramas', 'Equipo', 'Datos'].map(x => `<a class="chip" href="#config/datos?bit=${x}" ${filtro === x ? 'aria-current="true"' : ''}>${x === 'todo' ? 'Todo' : x}</a>`).join('')}</div></div>
    <div class="tabla-env" tabindex="0" role="region" aria-label="Bitácora"><table class="tabla t-chico"><thead><tr><th scope="col">Cuándo</th><th scope="col">Quién</th><th scope="col">Qué</th></tr></thead><tbody>${B.map(b => `<tr><td>${f(b[0])}<div class="t-rotulo c2">${b[1]}</div></td><td>${b[2]}</td><td>${b[4]}</td></tr>`).join('')}</tbody></table></div></section>
   <section class="tarjeta mt-6" aria-labelledby="rp-tit"><div class="tarjeta-cab"><h2 id="rp-tit">Reporte de transparencia</h2></div><div class="tarjeta-cuerpo fila-4"><p class="crece t-chico">Qué tomó RECABRA de tu supermercado, cómo lo calculó y quién lo consultó.</p>${btn('Ver el reporte', { ic: 'doc', attrs: 'data-reporte="1" aria-haspopup="dialog"' })}</div></section>`;
}
function cfgPlan(q) {
  const cc = (n, mes, est) => `<tr><td class="medio">${n}</td><td>${mes}</td><td class="num">${recuadro('valor: sale del servidor')}</td><td>${est}</td></tr>`;
  const estado = { al_dia: '<span class="punto punto-ok">Al día</span>', gracia: '<span class="punto punto-urgente">Pago pendiente</span>', solo_lectura: '<span class="punto punto-urgente">Solo lectura</span>', suspendida: '<span class="punto punto-urgente">Suspendida</span>' }[CUENTA.estado];
  return `<section class="tarjeta" aria-labelledby="pl-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="pl-tit">Plan y cuenta</h2><span class="t-chico c2">Solo el dueño lo ve.</span></div>${estado}</div><div class="tarjeta-cuerpo pila"><dl class="kv" style="max-width:var(--panel-lateral)"><dt>Plan</dt><dd>Pago</dd><dt>Sedes del plan</dt><dd>${SEDES.filter(s => !s.practica).length}, más la de ejemplo</dd><dt>Próxima cuenta de cobro</dt><dd>CC-0012 (ejemplo), vence el 5 ene 2027</dd><dt>Cuenta</dt><dd>Dueña (ejemplo)</dd></dl></div></section>
   <section class="tarjeta mt-6" aria-labelledby="fp-tit"><div class="tarjeta-cab"><h2 id="fp-tit">Pagar la cuenta de cobro</h2></div><div class="tarjeta-cuerpo rejilla-2">
    <div class="forma-pago"><h3>Pagar en línea</h3><p>${recuadro('precio en línea: lo pone el dueño')}</p><p class="t-chico c2">Tarjeta, PSE o Bancolombia. Los datos de la tarjeta los escribes en Wompi, no en RECABRA, que no los recibe ni los guarda.</p>${btn('Pagar en línea', { v: 'pri', ic: 'tarjeta', attrs: 'data-pagar="cuenta" aria-haspopup="dialog"' })}</div>
    <div class="forma-pago"><h3>Pagar por transferencia</h3><p>${recuadro('precio por transferencia: lo pone el dueño')}</p><p class="t-chico c2">Contra cuenta de cobro, con descuento. RECABRA activa el plan cuando ve el pago en el banco. El comprobante nos lo puedes mandar por el chat de ayuda.</p>${btn('Ver los datos para transferir', { attrs: 'data-transferir="1" aria-haspopup="dialog"' })}</div></div></section>
   <section class="tarjeta mt-6" aria-labelledby="cc-tit"><div class="tarjeta-cab"><h2 id="cc-tit">Cuentas de cobro</h2></div><div class="tabla-env" tabindex="0" role="region" aria-label="Cuentas de cobro"><table class="tabla t-chico"><thead><tr><th scope="col">Número</th><th scope="col">Mes</th><th scope="col" class="num">Valor</th><th scope="col">Estado</th></tr></thead><tbody>${cc('CC-0012 (ejemplo)', 'ene 2027', CUENTA.estado === 'al_dia' ? 'Por pagar, vence el 5 ene 2027' : 'Vencida el 5 dic 2026')}${cc('CC-0011 (ejemplo)', 'dic 2026', 'Pagada el 3 dic 2026')}</tbody></table></div></section>
   <section class="tarjeta mt-6" aria-labelledby="sp-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="sp-tit">Sedes de tu plan</h2></div>${btn('Agregar una sede al plan', { tam: 'chico', ic: 'mas', attrs: 'data-agregar-sede="1" aria-haspopup="dialog"' })}</div><ul class="lista-filas">${SEDES.map(s => `<li><span class="medio crece">${esc(s.n)}</span><span class="t-chico c2">${s.practica ? 'De práctica: no se cobra' : 'En el plan'}</span></li>`).join('')}</ul></section>
   <section class="tarjeta mt-6" aria-labelledby="mo-tit"><div class="tarjeta-cab"><h2 id="mo-tit">Qué pasa si una cuenta de cobro se vence</h2></div><div class="tarjeta-cuerpo pila-2 t-chico"><p>Hay tres momentos, y en ninguno pierdes datos:</p><ol class="lista-puntos"><li><span><b>Aviso en pantalla.</b> El servicio sigue sin cambios.</span></li><li><span><b>Solo lectura.</b> Si la mora persiste, y con aviso previo por correo, tu cuenta pasa a solo lectura: conservas el acceso y la consulta, pero no registras cambios.</span></li><li><span><b>Regularización.</b> Cuando te pones al día, sigues donde quedaste. Tus datos no se eliminan por falta de pago.</span></li></ol><p class="c2">Texto de la página pública de precios. La franja no lleva montos: se ve en Vender, delante de los proveedores.</p></div></section>`;
}

/* ── I-2: agregar una sede pagada; el pago en línea (Wompi) ── */
function dialogoAgregarSede(trig) {
  if (ROL === 'equipo') return dialogo('Agregar una sede', '<p>Agregar la sede lo hace el dueño del supermercado.</p>', btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), trig);
  dialogo('Agregar una sede al plan', `<label class="campo"><span>Nombre de la sede</span><input class="entrada" id="sede-nombre" name="sede" placeholder="Por ejemplo: Sede Sur…" autocomplete="off" autofocus></label>
    <div class="forma-pago"><h3>Cuánto cuesta este mes</h3><p class="t-chico">El precio por sede todavía no está publicado: al pedirla, RECABRA te escribe con el valor antes de cobrarte nada.</p><p>${recuadro('precio por sede: lo pone el dueño')}</p></div>
    <p class="t-chico c2">Después de crearla, el siguiente paso es dibujar su plano. Lo que armaste no se pierde.</p>`,
    btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Pedir que se agregue', { attrs: 'data-aviso="Pediste la cotización: RECABRA te escribe con el valor antes de cobrarte nada." data-cerrar-capa="1"' }) + btn('Pagar en línea', { v: 'pri', ic: 'tarjeta', attrs: 'data-pagar="sede"' }), trig);
}
function dialogoPago(para, estadoPago) {
  const nombre = para === 'sede' ? (($('#sede-nombre') || {}).value || 'Sede Sur').trim() : '';
  cerrarCapaSiDialogo();
  const ini = estadoPago || 'confirmando';
  dialogo('Pago en línea', `<div data-pago-cuerpo="1">${pagoCuerpo(ini, nombre)}</div>`, para === 'sede' ? `<input type="hidden" id="sede-nombre" value="${esc(nombre)}">${btn('Volver a RECABRA', { v: 'pri', attrs: 'data-crear-sede="1" data-pago-fin="1"', dis: ini === 'confirmando' ? 'Esperando la confirmación de Wompi.' : '' })}` : btn('Volver a RECABRA', { v: 'pri', attrs: 'data-cerrar-capa="1" data-pago-fin="1"' }));
  if (ini === 'confirmando') setTimeout(() => { const c = $('[data-pago-cuerpo]'); if (c) { c.innerHTML = pagoCuerpo('confirmado', nombre); const b = $('[data-pago-fin]'); if (b) { b.removeAttribute('aria-disabled'); b.removeAttribute('title'); } } }, 1200);
}
function pagoCuerpo(e, nombre) {
  if (e === 'confirmando') return `<p class="semi" role="status">Estamos confirmando tu pago</p><p class="t-chico c2">Wompi nos avisa en unos segundos. No hace falta que hagas nada más.</p>`;
  if (e === 'nocompleto') return `<p class="semi" role="status">El pago no se completó</p><p class="t-chico c2">Wompi no lo aprobó. Puedes intentarlo de nuevo o pagar por transferencia.</p>`;
  return `<p class="semi" role="status">Pago confirmado</p><p class="t-chico c2">${nombre ? `Quedó registrado contra tu cuenta de cobro. Al volver se crea ${esc(nombre)}.` : 'Quedó registrado contra tu cuenta de cobro.'}</p>`;
}
function cerrarCapaSiDialogo() { const top = $$a('#capas > *').at(-1); if (top && top.dataset.capa === 'dialogo') { top.remove(); DISPARADOR.pop(); } }

/* ── Los diálogos de la ficha y de Configuración ── */
function dlgCancelar(id, alcance, trig) {
  const c = SD.con.find(x => x.id === id);
  if (!c.apartado) return dlgTerminar(id, alcance, trig);
  dialogo(`¿Cancelar el apartado de la ${esc(E(c.k).n)}?`, `<label class="campo"><span>Motivo (queda en la bitácora)</span><span class="selector"><select class="entrada" id="cancel-motivo"><option>El proveedor desistió</option><option>La tienda necesita el espacio</option><option>Otro motivo</option></select>${ic('abajo')}</span></label>
    <div class="alerta alerta-error">${ic('alerta')}<div class="crece">El espacio queda libre hoy en Vender y el apartado sale del panel.</div></div>
    <p class="t-chico"><b>Correos:</b> al proveedor no le llega ningún correo: el aviso sale al firmar.</p>
    <p class="t-chico c2">Puedes deshacerlo durante 10 minutos.</p>`, btn('Dejarlo así', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Sí, cancelar', { v: 'peligro', ic: 'borrar', attrs: `data-cancelar-ok="${id}"` }), trig);
}
function dlgCorte(id, trig) {
  const c = SD.con.find(x => x.id === id), x = cortePendiente(c), erp = CONEX.camino ? x.erp : null;
  dialogo(`Las ventas de ${mesLargo(x.mes)} en la ${esc(E(c.k).n)}`, `<p class="t-chico">Lo vendido por <b>${esc(PROV[c.p])}</b> en este mueble, del ${f(x.mes + '-01')} al ${f(finDeMes(x.mes))}. Solo sus ventas: nunca las de otro proveedor.</p>
    ${erp ? `<div class="alerta">${ic('info')}<div class="crece"><b>Según tu ERP: ${$$(erp)}</b>Llegó sola por la API. Revísala y ponla, o escribe otra.<div class="mt-2">${btn('Ponerlo', { tam: 'chico', attrs: `data-poner-erp="${erp}"` })}</div></div></div>` : ''}
    <label class="campo"><span>Lo vendido</span><span class="unidad"><input class="entrada" id="corte-ventas" inputmode="numeric" data-corte-in="${c.cobro.pct}" autocomplete="off" placeholder="0"><span>$</span></span></label>
    <p class="t-chico" aria-live="polite" id="corte-cobra">Se cobra el ${c.cobro.pct} %: —</p>`, btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Guardar el corte', { v: 'pri', attrs: `data-corte-ok="${id}"` }), trig);
}
function dlgSimple(t, cuerpo, ok, trig) { dialogo(t, cuerpo, btn('Dejarlo así', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + ok, trig); }

/* =====================================================================
   Las acciones de la ronda 10 (el resto de los clics vive en app.js)
   ===================================================================== */
function irFicha(id, extra = '') { const h = fichaH(id, extra); if (location.hash === h) ruta(); else irA(h); }
function aplicarEdicion() {
  const antes = V.edita.antes, ids = V.edita.ids, id = V.edita.id;
  ids.forEach(i => { const c = SD.con.find(x => x.id === i), k = c.k; c.d = dDe(k); c.h = hDe(k); c.p = claveProv(provDe(k)); c.marca = marcaDe(k).trim() || undefined;
    if (V.valor === 'ventas' && c.cobro) c.cobro = Object.assign({}, c.cobro, { pct: V.pv }); else if (V.valor === 'mensual') c.m = mensualL(k); else if (V.valor === 'total') c.m = totalL(k) / meses(c.d, c.h);
    c.editado = HOY; });
  const pr = PROV[SD.con.find(x => x.id === id).p];
  V = nuevo();
  sinDeshacer('v', `Guardaste los cambios y se reenvió el contrato a ${pr}`, () => antes.forEach(a => Object.assign(SD.con.find(x => x.id === a.id), a, { editado: undefined })), () => irFicha(id));
}
document.addEventListener('click', ev => {
  const t = ev.target.closest('button, a, [role="button"], summary'); if (!t) return;
  const d = t.dataset;
  if (t.closest('.menu-mas-lista')) { const m = t.closest('details'); setTimeout(() => { if (m) m.open = false; }, 0); }
  if (d.aviso && d.cerrarCapa) aviso(d.aviso); // app.js cierra la capa antes de mirar el aviso
  if (t.matches('a[href*="/panel/"]') && ['panelv', 'panelp'].includes(SCREEN)) { const h = t.getAttribute('href'); ORIGEN = { href: h, i: $$a(`a[href="${h}"]`).indexOf(t) }; }
  if (d.avisos) { dlgAvisos(d.avisos, t); return; }
  if (t.getAttribute('aria-disabled') === 'true') return;
  if (d.prorrogar) { const c = SD.con.find(x => x.id === d.prorrogar), antes = c.suelta; c.suelta = masDias(c.suelta, 7); conDeshacer('v', `Le diste 7 días más al apartado de la ${E(c.k).n}: se suelta el ${f(masDias(c.suelta, 1))}`, () => { c.suelta = antes; }, () => ruta()); return; }
  if (d.soltar) { const c = SD.con.find(x => x.id === d.soltar); dlgSimple(`¿Soltar el apartado de la ${esc(E(c.k).n)}?`, '<p>El espacio queda libre hoy en Vender y el apartado sale del panel. Al proveedor no le llega ningún correo. Puedes deshacerlo durante 10 minutos.</p>', btn('Soltarlo', { v: 'peligro', attrs: `data-soltar-ok="${c.id}"` }), t); return; }
  if (d.soltarOk) { const c = SD.con.find(x => x.id === d.soltarOk), antes = c.suelta; c.suelta = masDias(HOY, -1); cerrarCapaSiDialogo(); conDeshacer('v', `Soltaste el apartado de la ${E(c.k).n}: quedó libre`, () => { c.suelta = antes; }, () => irA(`${base()}/vender/panel`)); return; }
  if (d.cancelar) { dlgCancelar(d.cancelar, d.alcance, t); return; }
  if (d.cancelarOk && !SD.con.find(x => x.id === d.cancelarOk).apartado) { terminarOk(d.cancelarOk, d.al); return; }
  if (d.cancelarOk) { const c = SD.con.find(x => x.id === d.cancelarOk), r = $('input[name="alcance"]:checked'), solo = r ? r.value === 'linea' : lineasProv(c).length === 1;
    const L = solo ? [c] : lineasProv(c), motivo = ($('#cancel-motivo') || {}).value, quedan = lineasDe(c).filter(x => etapaV(x) && !L.includes(x));
    L.forEach(x => { x.cancelado = HOY; x.motivoCancel = motivo; }); cerrarCapaSiDialogo();
    conDeshacer('v', solo ? `Cancelaste la ${E(c.k).n}: quedó libre` : `Cancelaste el contrato con ${PROV[c.p]}: ${plural(L.length, 'mueble quedó libre', 'muebles quedaron libres')}`, () => L.forEach(x => { delete x.cancelado; delete x.motivoCancel; }), () => quedan.length ? irFicha(quedan[0].id) : irA(`${base()}/vender/panel`)); return; }
  if (d.reenviar) { const c = SD.con.find(x => x.id === d.reenviar);
    dlgSimple(`¿Reenviar el contrato con ${esc(PROV[c.p])}?`, `<p>Se envía de nuevo, igual que al firmarlo, a:</p><ul class="lista-puntos t-chico"><li><span><b>Comercial</b>: gerente y administrador de ${esc(SD.n)}.</span></li><li><span><b>El proveedor</b>: ${PROV_CORREO[c.p] || 'sin correo'}, solo su contrato.</span></li><li><span><b>Montaje</b>: ${SD.monta}, sin precios.</span></li></ul>${SD.practica ? '<p class="t-chico c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>' : ''}`, btn('Reenviar', { v: 'pri', ic: 'enviar', attrs: `data-reenviar-ok="${c.id}"` }), t); return; }
  if (d.reenviarOk) { const c = SD.con.find(x => x.id === d.reenviarOk); cerrarCapaSiDialogo(); hecho('v', `Reenviaste el contrato con ${PROV[c.p]}`).fin = 1; CORREO_SESION.push({ c: c.id, tipo: 'reenvio', hora: horaAhora() }); aviso(`Reenviaste el contrato a ${PROV[c.p]}.`); return; }
  if (d.correo) { const [tipo, id] = d.correo.split(':'); dialogo(tipo === 'montaje' ? 'El aviso de montaje' : 'El correo del proveedor', correoHTML(tipo, id), btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), t); return; }
  if (d.corte) { dlgCorte(d.corte, t); return; }
  if (d.ponerErp) { const i = $('#corte-ventas'); i.value = miles(+d.ponerErp); i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); return; }
  if (d.corteOk) { const c = SD.con.find(x => x.id === d.corteOk), x = cortePendiente(c), v = +($('#corte-ventas').value || '').replace(/\D/g, '');
    if (!v) { aviso('Escribe lo vendido, o pon el valor del ERP.'); return; }
    x.ventas = v; x.estado = 'por_cobrar'; cerrarCapaSiDialogo();
    conDeshacer('v', `Anotaste las ventas de ${mesLargo(x.mes)} de ${PROV[c.p]}: se cobran ${$$(v * c.cobro.pct / 100)}`, () => { x.ventas = null; delete x.estado; }, () => ruta()); return; }
  if (d.acomodar) { const c = SD.con.find(x => x.id === d.acomodar), usados = SD.con.filter(x => x.k === c.k && x.tramos && etapaV(x)).flatMap(x => x.tramos), n = c.pct / 10, libres = [...Array(10).keys()].filter(i => !usados.includes(i));
    c.tramos = libres.slice(0, n); sinDeshacer('v', `Acomodaste a ${PROV[c.p]} en los tramos ${c.tramos.map(i => i + 1).join(', ')} de la ${E(c.k).n}: a ${SD.monta} le llega dónde armarla`, () => { c.tramos = null; }, () => ruta()); return; }
  if (d.zonaCol !== undefined) { const i = +d.zonaCol; ZONA.cols = ZONA.cols.includes(i) ? ZONA.cols.filter(x => x !== i) : ZONA.cols.concat(i).sort((a, b) => a - b); ruta(); const b = $(`[data-zona-col="${i}"]`); if (b) b.focus(); return; }
  if (d.zonaOk) { const c = SD.con.find(x => x.id === d.zonaOk); c.tramos = ZONA.cols.slice(); ZONA.id = null; ZONA.cols = []; sinDeshacer('v', `Ubicaste a ${PROV[c.p]} en los tramos ${c.tramos.map(i => i + 1).join(', ')}: a ${SD.monta} le llega dónde armarla`, () => { c.tramos = null; }, () => irFicha(c.id, '&ver=cara')); return; }
  if (d.rearmar) { const m = SD.mon.find(x => x.id === d.rearmar), antes = Object.assign({}, m); m.e = 'armar'; m.desde = HOY; sinDeshacer('v', `Le volviste a mandar a ${SD.monta} el armado de la ${E(m.k).n}`, () => Object.assign(m, antes), () => ruta()); return; }
  if (d.rearmarp) { const p = SD.plan.find(x => x.k === d.rearmarp), antes = p.etapa; p.etapa = 'armar'; p.desde = HOY; sinDeshacer('p', `Le volviste a mandar a ${SD.monta} el planograma de la ${E(p.k).n}`, () => { p.etapa = antes; }, () => ruta()); return; }
  if (d.guardarEdicion) { aplicarEdicion(); return; }
  if (d.parteModo) { V.parteModo = V.parteModo === d.parteModo ? null : d.parteModo; V.parteSel = []; V.parte = null; V.total = null; ruta(); const b = $(`[data-parte-modo="${d.parteModo}"]`); if (b) b.focus(); return; }
  if (d.parteSel !== undefined) { const i = +d.parteSel; V.parteSel = V.parteSel.includes(i) ? V.parteSel.filter(x => x !== i) : V.parteSel.concat(i).sort((a, b) => a - b); V.total = null; ruta(); const b = $(`[data-parte-sel="${i}"]`); if (b) b.focus(); return; }
  if (d.planillaOk) { const F = filasPlanilla().filter(x => x.estado !== 'no'), ids = [];
    F.forEach((x, i) => { const id = 'pl' + Date.now() + i; ids.push(id); SD.con.push({ id, k: x.k, p: x.p, d: x.d, h: x.h, m: x.m, hecho: HOY }); SD.mon.push({ id: 'mp' + id, c: id, k: x.k, e: 'dibujo' }); });
    PLANILLA.filas = null; cerrarCapaSiDialogo();
    sinDeshacer('v', `Guardaste ${plural(F.length, 'contrato', 'contratos')} de la planilla${SD.practica ? '. De lo guardado en la sede de ejemplo no salió ningún aviso' : ''}`, () => { SD.con = SD.con.filter(c => !ids.includes(c.id)); SD.mon = SD.mon.filter(m => !ids.includes(m.c)); }, () => irA(`${base()}/vender/panel`)); return; }
  if (d.aceptarPolitica) { const { path, q } = leerHash(); q.delete('politica'); const s = q.toString(); history.replaceState(null, '', '#' + path + (s ? '?' + s : '')); $$a('#capas > *').forEach(x => x.remove()); ruta(); aviso('Aceptaste la nueva versión. Queda registrada con tu nombre y la fecha.'); return; }
  if (d.legal) { dialogo(d.legal === 'terminos' ? 'Términos del servicio' : 'Política de Tratamiento de Datos Personales', `<p>${recuadro(d.legal === 'terminos' ? 'texto vigente de los términos: lo pone el dueño' : 'texto vigente de la política: lo pone el dueño')}</p><p class="t-chico c2">Es la misma página pública de hoy (${d.legal === 'terminos' ? '/terminos' : '/politica-datos'}); el prototipo no la copia.</p>`, btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), t); return; }
  if (d.pagar) { if (d.pagar === 'sede' && !(($('#sede-nombre') || {}).value || '').trim()) { aviso('Escribe el nombre de la sede.'); return; } dialogoPago(d.pagar); return; }
  if (d.transferir) { dialogo('Pagar por transferencia', `<p class="t-chico">Pagas por transferencia bancaria contra la cuenta de cobro, con los datos que te entrega RECABRA:</p><p>${recuadro('datos bancarios de RECABRA: los pone el dueño')}</p><p class="t-chico c2">RECABRA activa o registra el pago cuando lo ve en el banco. El comprobante nos lo puedes mandar por el chat de ayuda, dentro de la app.</p>`, btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), t); return; }
  if (d.supresion) { dlgSimple('¿Solicitar la supresión de los datos del supermercado?', `<p>Esto NO borra nada ahora mismo: registra un pedido de supresión de los datos del supermercado que revisa una persona de RECABRA, y, si corresponde, la supresión se hace a mano.</p><p class="t-chico"><b>Qué se perdería si se aprueba:</b> ${recuadro('qué se suprime y qué se conserva por ley: texto vigente de la política, lo pone el dueño')}</p><p class="t-chico c2">Antes, baja la copia de seguridad: es lo único que te queda si se aprueba.</p>`, btn('Sí, solicitar', { v: 'peligro', attrs: 'data-supresion-ok="1"' }), t); return; }
  if (d.supresionOk) { cerrarCapaSiDialogo(); BITACORA.unshift([HOY, 'ahora', 'Dueña (ejemplo)', 'Datos', 'Solicitó la supresión de los datos del supermercado']); ruta(); aviso('Solicitud registrada (queda en la bitácora). Una persona de RECABRA la va a revisar.'); return; }
  if (d.copia) { BITACORA.unshift([HOY, 'ahora', 'Dueña (ejemplo)', 'Datos', 'Descargó la copia de seguridad']); ruta(); aviso('Se descargó la copia de seguridad. Queda en la bitácora.'); return; }
  if (d.reporte) { dialogo('Reporte de transparencia', `${[['Qué datos toma RECABRA', 'Los contratos, los espacios, los montajes y, si conectaste tu ERP, las ventas y los productos.'], ['Valores mes a mes', 'Lo que se calculó con tus datos cada mes.'], ['Quién los consultó', 'Cada consulta de RECABRA, con fecha y motivo.'], ['Tus derechos', recuadro('texto vigente de la política: lo pone el dueño')]].map(([h, p]) => `<div><h3 class="t-chico semi">${h}</h3><p class="t-chico">${p}</p></div>`).join('')}<p class="t-rotulo c2">Hoy es la página «Reporte de plataforma»; aquí se abre sin salir de Configuración.</p>`, btn('Imprimir', { ic: 'imprimir', attrs: 'data-aviso="Se abrió la impresión del reporte."' }) + btn('Cerrar', { v: 'pri', attrs: 'data-cerrar-capa="1"' }), t); return; }
  if (d.invitar) { dialogo('Invitar a alguien', `<label class="campo"><span>Correo</span><input class="entrada" id="inv-correo" type="email" placeholder="nombre@supermercado.ejemplo…" autocomplete="off" spellcheck="false"></label>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">Papel</legend>${['admin', 'monta'].map((p, i) => `<label class="casilla"><input type="radio" name="inv-papel" value="${p}" ${i ? '' : 'checked'}><span><b class="medio">${PAPEL[p][0]}</b><br><span class="t-chico c2">${PAPEL[p][1]}</span></span></label>`).join('')}</fieldset>
    <p class="t-chico c2">Le llega un correo con un enlace para entrar. Si ya tiene cuenta, entra con ella.</p>`, btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Mandar la invitación', { v: 'pri', ic: 'enviar', attrs: 'data-invitar-ok="1"' }), t); return; }
  if (d.invitarOk) { const c = ($('#inv-correo').value || '').trim(); if (!c.includes('@')) { aviso('Escribe un correo.'); return; } const papel = ($('input[name="inv-papel"]:checked') || {}).value || 'admin';
    const u = { id: 'u' + Date.now(), n: c.split('@')[0] + ' (ejemplo)', correo: c, papel, sedes: 'Todas', estado: 'invitada', desde: HOY }; EQUIPO.push(u); cerrarCapaSiDialogo(); ruta(); aviso(`Le mandamos la invitación a ${c}.`, () => { EQUIPO.splice(EQUIPO.indexOf(u), 1); ruta(); }); return; }
  if (d.desactivar) { const u = EQUIPO.find(x => x.id === d.desactivar); dlgSimple(`¿Desactivar a ${esc(u.n)}?`, `<p>Ya no puede entrar a RECABRA. Lo que hizo se queda, con su nombre, en la bitácora. Puedes volver a activarla cuando quieras.</p>`, btn('Desactivar', { v: 'peligro', attrs: `data-desactivar-ok="${u.id}"` }), t); return; }
  if (d.desactivarOk || d.activar) { const u = EQUIPO.find(x => x.id === (d.desactivarOk || d.activar)), antes = u.estado; u.estado = d.activar ? 'activa' : 'desactivada'; cerrarCapaSiDialogo(); ruta(); aviso(`${u.n} quedó ${d.activar ? 'activa' : 'desactivada'}.`, () => { u.estado = antes; ruta(); }); return; }
  if (d.revocar) { const u = EQUIPO.find(x => x.id === d.revocar); dlgSimple(`¿Revocar la invitación a ${esc(u.correo)}?`, '<p>El enlace del correo deja de servir. Si después la quieres en el equipo, la vuelves a invitar.</p>', btn('Revocar', { v: 'peligro', attrs: `data-revocar-ok="${u.id}"` }), t); return; }
  if (d.revocarOk) { const i = EQUIPO.findIndex(x => x.id === d.revocarOk), u = EQUIPO[i]; EQUIPO.splice(i, 1); cerrarCapaSiDialogo(); ruta(); aviso(`Revocaste la invitación a ${u.correo}.`, () => { EQUIPO.splice(i, 0, u); ruta(); }); return; }
  if (d.cortar) { const v = ($('#cortar-in').value || '').trim(); if (!v) { aviso('Pega el enlace que quieres cortar.'); return; } const tok = Object.keys(ENLACES).find(k => v.includes(k)); if (tok) ENLACES[tok].estado = 'cortado'; aviso(v.includes('guia') ? 'Listo: esa guía ya no abre con ese enlace.' : 'Listo: ese enlace de montaje ya no abre.'); return; }
  if (d.crearLlave) { const n = ($('#llave-nombre').value || '').trim(); if (!n) { aviso('Ponle un nombre a la llave: «ERP», «Pruebas en Postman»…'); return; } CONEX.nueva = { n }; ruta(); return; }
  if (d.llaveLista) { CONEX.llaves.push({ id: 'k' + Date.now(), n: CONEX.nueva.n, creada: HOY, uso: HOY }); CONEX.nueva = null; ruta(); aviso('Guardaste la llave nueva.'); return; }
  if (d.revocarLlave) { const k = CONEX.llaves.find(x => x.id === d.revocarLlave); dlgSimple(`¿Revocar la llave «${esc(k.n)}»?`, '<p>El sistema que la usa deja de mandar datos y de recoger los cobros. Lo que ya mandó se queda.</p>', btn('Revocar la llave', { v: 'peligro', attrs: `data-revocar-llave-ok="${k.id}"` }), t); return; }
  if (d.revocarLlaveOk) { const i = CONEX.llaves.findIndex(x => x.id === d.revocarLlaveOk), k = CONEX.llaves[i]; CONEX.llaves.splice(i, 1); cerrarCapaSiDialogo(); ruta(); aviso(`Revocaste la llave «${k.n}».`, () => { CONEX.llaves.splice(i, 0, k); ruta(); }); return; }
  if (d.siesa) { dlgSimple('¿Conectar Siesa?', '<p>Un supermercado se conecta por un solo camino: al conectar Siesa se revocan las llaves de la API y ese sistema deja de mandar datos. Lo que ya mandó se queda.</p><p class="t-chico c2">Siesa es solo de lectura: RECABRA lee productos y ventas, no escribe nada en Siesa.</p>', btn('Conectar Siesa', { v: 'pri', attrs: 'data-siesa-ok="1"' }), t); return; }
  if (d.siesaOk) { cerrarCapaSiDialogo(); const antes = CONEX.llaves.slice(); CONEX.camino = 'siesa'; CONEX.llaves = []; irA('#config/conexiones'); setTimeout(() => aviso('Conectaste Siesa. La primera lectura corre esta noche.', () => { CONEX.camino = 'api'; CONEX.llaves = antes; ruta(); }), 30); return; }
  if (d.tarOk) { const t_ = d.tarOk, S = d.sede, gen = +($('#tar-gen').value || '').replace(/\D/g, ''), igual = $('#tar-igual').checked, prop = +($('#tar-sede').value || '').replace(/\D/g, '');
    if (!gen) { aviso('Escribe la tarifa general.'); return; } const antes = [TIPO[t_].t, TARIFA_SEDE[S + ':' + t_]]; TIPO[t_].t = gen; if (igual || !prop) delete TARIFA_SEDE[S + ':' + t_]; else TARIFA_SEDE[S + ':' + t_] = prop;
    irA(`#config/tarifas?sede=${S}`); setTimeout(() => aviso(`Guardaste la tarifa de ${TIPO[t_].n}. Lo ya firmado no cambia.`, () => { TIPO[t_].t = antes[0]; if (antes[1]) TARIFA_SEDE[S + ':' + t_] = antes[1]; else delete TARIFA_SEDE[S + ':' + t_]; ruta(); }), 30); return; }
  if (d.borrarEjemplo) { dlgSimple('¿Borrar la sede de ejemplo?', '<p>Se borran EJEMPLO y todo lo que tiene: sus muebles, contratos, proveedores, marcas y planogramas de práctica. Tus otras sedes no cambian.</p><p class="t-chico c2">Lo de la sede de ejemplo es inventado: no se pierde nada tuyo.</p>', btn('Borrar la sede de ejemplo', { v: 'peligro', ic: 'borrar', attrs: 'data-aviso="En el prototipo la sede de ejemplo no se borra." data-cerrar-capa="1"' }), t); return; }
});
document.addEventListener('change', ev => { const t = ev.target, d = t.dataset;
  if (d.reg) { REG[d.reg] = t.checked; ruta(); const i = $(`[data-reg="${d.reg}"]`); if (i) i.focus(); }
  if (d.ns) { NS_MOTIVO = d.ns; ruta(); const i = $(`[data-ns="${d.ns}"]`); if (i) i.focus(); }
  if (d.papel) { const u = EQUIPO.find(x => x.id === d.papel), antes = u.papel; u.papel = t.value; aviso(`${u.n} ahora es ${PAPEL[u.papel][0].toLowerCase()}.`, () => { u.papel = antes; ruta(); }); }
  if (d.publica) { PUBLICA = d.publica; aviso(d.publica === 'admin' ? 'Solo administración planifica y publica.' : 'El equipo también planifica los muebles que no se venden.'); }
  if (d.camino) { const { q } = leerHash(); if (d.camino === 'siesa') q.set('camino', 'siesa'); else q.delete('camino'); const s = q.toString(); irA('#config/conexiones' + (s ? '?' + s : '')); }
  if (d.tarIgual) { const c = $('[data-tar-sede-caja]'); if (c) c.classList.toggle('oculto', t.checked); }
});
document.addEventListener('input', ev => { const t = ev.target;
  if (t.dataset.corteIn) { const v = +t.value.replace(/\D/g, ''), o = $('#corte-cobra'); if (o) o.textContent = `Se cobra el ${t.dataset.corteIn} %: ${v ? $$(v * +t.dataset.corteIn / 100) : '—'}`; }
});
