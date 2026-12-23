/* =====================================================================
   17. RONDA 12: lo que «conviene» de la app de hoy (diagramas/comparacion.md › Bloque 2),
   C-1 a C-13 salvo C-10, que el dueño dejó fuera. Solo agrega: nada de lo aprobado cambia.
   Sin cajones: lo largo es una página propia y lo corto, un diálogo centrado.
   Los textos que explican qué se pierde o qué pasa son los de la app de hoy (`main`), citados.
   ===================================================================== */
Object.assign(ICONOS, {
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />',
  sinSenal: '<path d="M12 20h.01" /> <path d="M8.5 16.429a5 5 0 0 1 7 0" /> <path d="M5 12.859a10 10 0 0 1 5.17-2.69" /> <path d="M19 12.859a10 10 0 0 0-2.007-1.523" /> <path d="M2 8.82a15 15 0 0 1 4.177-2.643" /> <path d="M22 8.82a15 15 0 0 0-11.288-3.764" /> <path d="m2 2 20 20" />',
  teclado: '<path d="M10 8h.01" /> <path d="M12 12h.01" /> <path d="M14 8h.01" /> <path d="M16 12h.01" /> <path d="M18 8h.01" /> <path d="M6 8h.01" /> <path d="M7 16h10" /> <path d="M8 12h.01" /> <rect width="20" height="16" x="2" y="4" rx="2" />',
  archivar: '<rect width="20" height="5" x="2" y="3" rx="1" /> <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" /> <path d="M10 12h4" />',
  restaurar: '<rect width="20" height="5" x="2" y="3" rx="1" /> <path d="M4 8v11a2 2 0 0 0 2 2h2" /> <path d="M20 8v11a2 2 0 0 1-2 2h-2" /> <path d="m9 15 3-3 3 3" /> <path d="M12 12v9" />',
  excel: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /> <path d="M14 2v4a2 2 0 0 0 2 2h4" /> <path d="M8 13h2" /> <path d="M14 13h2" /> <path d="M8 17h2" /> <path d="M14 17h2" />',
  columnas: '<rect width="18" height="18" x="3" y="3" rx="2" /> <path d="M12 3v18" />',
  ruta: '<circle cx="6" cy="19" r="3" /> <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" /> <circle cx="18" cy="5" r="3" />',
  paquete: '<path d="m7.5 4.27 9 5.15" /> <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /> <path d="m3.3 7 8.7 5 8.7-5" /> <path d="M12 22V12" />',
  rango: '<rect width="18" height="18" x="3" y="4" rx="2" /> <path d="M16 2v4" /> <path d="M3 10h18" /> <path d="M8 2v4" /> <path d="M17 14h-6" /> <path d="M13 18H7" /> <path d="M7 14h.01" /> <path d="M17 18h.01" />',
});
let CHAT = false, SIN_SENAL = false;
const R12 = { chatLeido: false, cur: null, prod: null, modo: '', parada: 0, offline: new Set() };
const sinTilde = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* Lo que se lee de la dirección antes de pintar: el chat lo enciende RECABRA (en el prototipo, ?chat=1) y la señal de quien monta (?senal=0) */
function rutaR12Antes(q) {
  if (!TITULOS.linea) Object.assign(TITULOS, TITULOS_R12);
  if (q.get('chat')) CHAT = q.get('chat') === '1';
  if (q.get('senal')) { const antes = SIN_SENAL; SIN_SENAL = q.get('senal') === '0';
    if (antes && !SIN_SENAL && R12.offline.size) { const n = R12.offline.size; R12.offline.clear(); setTimeout(() => aviso(`Volvió la señal: ${n === 1 ? 'se mandó 1 foto' : `se mandaron ${n} fotos`}.`), 30); } }
}
/* Las rutas nuevas dentro de una sede. Devuelve el HTML (con su id puesto por admin) o null */
function rutaR12(p, q, admin) {
  const [, , c, a, b] = p;
  if (c === 'vender' && a === 'linea') return admin(() => pLinea(q), 'linea');
  if (c === 'vender' && a === 'panel' && b === 'historial') return admin(() => pHistorial(q), 'historial');
  if (c === 'vender' && a && E(a) && b === 'ficha') return admin(() => pFichaEspacio(a, q), 'ficha-espacio');
  if (c === 'diseno' && a === 'revisar') return admin(() => pRevisarPlano(q), 'revisar-plano');
  if (c === 'diseno' && a === 'ordenar') return admin(() => pOrdenar(q), 'ordenar');
  if (c === 'diseno' && a === 'medida' && b) return admin(() => pFichaTecnica(b), 'ficha-tecnica');
  if (c === 'diseno' && a === 'medida') return admin(() => pMedidaLista(q), 'muebles-medida');
  if (c === 'planogramas' && a && E(a) && b === 'guia') return admin(() => pGuia(a), 'guia');
  return null;
}
const TITULOS_R12 = { linea: 'Línea de tiempo de la sede', historial: 'Historial de contratos', 'ficha-espacio': 'Ficha del espacio', 'revisar-plano': 'Revisar el plano', ordenar: 'Ordenar los códigos', 'muebles-medida': 'Tus muebles a medida', 'ficha-tecnica': 'Ficha técnica', guia: 'Guía de armado' };
const PAGINAS_R12 = ['linea', 'historial', 'ficha-espacio', 'revisar-plano', 'ordenar', 'muebles-medida', 'ficha-tecnica', 'guia'];

/* ── C-1 · Servicio al cliente: una burbuja, solo si RECABRA la enciende; abre un diálogo centrado ── */
const CHAT_HILO = [
  { de: 'tu', hora: '15 dic 2026, 9:12 a. m.', txt: 'Buenos días. Les mando el comprobante de la transferencia de diciembre.', adj: 'comprobante-diciembre (ejemplo).pdf' },
  { de: 'rc', hora: '15 dic 2026, 10:03 a. m.', txt: 'Recibido, gracias. Lo revisamos y te confirmamos por aquí.' },
];
function chatBurbuja() {
  if (!CHAT || !['admin', 'equipo'].includes(ROL)) return '';
  const nuevo = !R12.chatLeido;
  return `<button type="button" class="chat-burbuja" data-r12="chat" aria-haspopup="dialog" aria-label="${nuevo ? 'Ayuda: tienes respuestas de RECABRA sin leer' : 'Ayuda: escribir a servicio al cliente de RECABRA'}">${ic('chat', 20)}<span class="solo-ancho">Servicio al cliente</span>${nuevo ? '<span class="cuenta" aria-hidden="true">1</span>' : ''}</button><div class="chat-hueco" aria-hidden="true"></div>`;
}
function dlgChat(t) {
  R12.chatLeido = true; const b = $('.chat-burbuja'); if (b) { b.setAttribute('aria-label', 'Ayuda: escribir a servicio al cliente de RECABRA'); const n = b.querySelector('.cuenta'); if (n) n.remove(); }
  dialogo('Servicio al cliente de RECABRA', `<p class="t-chico c2">Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m.</p>
    <ol class="hilo" aria-label="Mensajes">${CHAT_HILO.map(m => `<li class="hilo-msj ${m.de === 'tu' ? 'hilo-tu' : ''}"><span class="t-rotulo c2">${m.de === 'tu' ? 'Tú' : 'RECABRA'}, ${m.hora}</span><p>${esc(m.txt)}</p>${m.adj ? `<span class="adjunto">${ic('clip')}${esc(m.adj)}</span>` : ''}</li>`).join('')}</ol>
    <label class="campo"><span>Tu mensaje para RECABRA</span><textarea class="entrada" rows="3" id="chat-txt" placeholder="Escribe tu mensaje"></textarea></label>
    <div class="fila envuelve">${btn('Adjuntar un PDF o una imagen', { tam: 'chico', ic: 'clip', attrs: 'data-r12="chat-adjuntar"' })}<span class="t-chico c2">PDF o imagen, hasta 5 MB</span>${def('El comprobante', 'Si vas a mandar el comprobante de una transferencia, adjúntalo con el clip.')}</div>
    <label class="casilla"><input type="checkbox" id="chat-cobro"><span>No asociar a la cuenta de cobro</span></label>`,
  btn('Cerrar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Enviar', { v: 'pri', ic: 'enviar', attrs: 'data-r12="chat-enviar"' }), t);
}

/* ── C-3 · Cuidar el plano: revisar, ordenar los códigos, «Cómo le dicen aquí» y los atajos ── */
const APODO = { 'ejemplo:PUN-06': 'la punta de los dulces' };
const disenoMenu = B => menuMas('Diseñar el plano', [['Revisar el plano', { href: `${B}/diseno/revisar` }], ['Ordenar los códigos', { href: `${B}/diseno/ordenar` }], ['Tus muebles a medida', { href: `${B}/diseno/medida` }], ['Atajos de teclado', { attrs: 'data-r12="atajos" aria-haspopup="dialog"' }]]);
const apodoCampo = m => `<label class="campo"><span>Cómo le dicen aquí</span><input class="entrada" id="apodo-${m.id}" data-r12-apodo="${m.id}" value="${esc(APODO[SD.id + ':' + m.id] || '')}" placeholder="Por ejemplo: la punta de los dulces" autocomplete="off"><span class="campo-ayuda">Como lo llaman en la tienda. El código ${m.id} no cambia.</span></label>`;
const ATAJOS_D = [['Ctrl Z', 'Deshacer'], ['Ctrl Y', 'Rehacer'], ['Ctrl D', 'Duplicar el mueble elegido'], ['R', 'Rotar el mueble elegido'], ['Flechas', 'Mover 10 cm'], ['Mayús y flechas', 'Mover 50 cm'], ['Supr', 'Eliminar el mueble (pregunta antes)'], ['?', 'Ver estos atajos']];
function dlgAtajos(t) { dialogo('Atajos de teclado', `<p class="t-chico c2">En Diseñar el plano, con un mueble elegido.</p><dl class="kv atajos">${ATAJOS_D.map(([k, d]) => `<dt><kbd>${k}</kbd></dt><dd>${d}</dd>`).join('')}</dl>`, btn('Cerrar', { v: 'pri', attrs: 'data-cerrar-capa="1"' }), t); }
/* En EJEMPLO, la revisión trae tres hallazgos inventados para ver cómo se ven; en otra sede, la cuenta de verdad */
const REVISION_EJ = [
  { sev: 'error', clase: 'Código repetido', ids: ['PUN-08'], txt: 'PUN-08 lo llevan 2 muebles — en el plano no se distinguen, comparten contratos, archivos y correos, y quien lo escriba en una planilla no elige cuál (ejemplo).', acc: 'Cambiar el código' },
  { sev: 'error', clase: 'Muebles encimados', ids: ['ISL-01', 'GON-11'], txt: 'ISL-01 y GON-11 se montan 0,12 m² (ejemplo).', acc: 'Ver en el plano' },
  { sev: 'aviso', clase: 'Pasillo angosto', ids: ['GON-03', 'GON-04'], txt: 'Entre los pasillos 3 y 4 quedan 0,85 m — no pasa un carrito (ejemplo).', acc: 'Ver en el plano' },
];
function pRevisarPlano(q) {
  const B = base(), L = SD.id === 'ejemplo' ? REVISION_EJ : [], sel = Math.min(L.length - 1, Math.max(0, +(q.get('h') || 0))), err = L.filter(x => x.sev === 'error').length;
  const pasillos = new Set(SD.muebles.filter(m => /^Pasillo/.test(m.donde)).map(m => m.donde)).size;
  const lista = L.length ? `<p class="semi">${err ? `${err} ${err === 1 ? 'cosa rompe' : 'cosas rompen'} algo aguas abajo.` : 'Nada roto; lo de abajo puede ser deliberado.'}</p>
    <ol class="lista-casos hallazgos">${L.map((x, i) => `<li ${i === sel ? 'aria-current="true"' : ''}><div class="crece"><div class="fila envuelve"><span class="punto ${x.sev === 'error' ? 'punto-urgente' : 'punto-hueco'} t-chico">${x.sev === 'error' ? 'Rompe algo' : 'Aviso'}</span><h2 class="t-cuerpo semi">${x.clase}</h2></div><p class="t-chico c2">${x.txt}</p></div><div class="fila envuelve">${btn('Marcar en el plano', { tam: 'chico', v: i === sel ? 'pri' : '', href: `${B}/diseno/revisar?h=${i}`, attrs: i === sel ? 'aria-current="true"' : '' })}${btn(x.acc, { tam: 'chico', href: `${B}/diseno/${x.ids[0].split('-').slice(0, 2).join('-')}` })}</div></li>`).join('')}</ol>`
    : `<div class="alerta">${ic('hecho')}<div class="crece">El plano está limpio: sin dos muebles llamados igual, sin muebles encimados y con pasillos por donde se puede caminar.</div></div>`;
  const marcados = L.length ? L[sel].ids.map(k => k.split('-').slice(0, 2).join('-')) : [];
  const html = cab('Revisar el plano', `${plural(SD.muebles.length, 'mueble', 'muebles')} · ${plural(pasillos, 'pasillo', 'pasillos')} en ${esc(SD.n)}`, btn('Volver a revisar', { ic: 'reintentar', href: `${B}/diseno/revisar` }), volverA('Diseñar el plano', `${B}/diseno`))
    + `<div class="dos-col"><section class="tarjeta" aria-label="Hallazgos"><div class="tarjeta-cuerpo pila">${lista}</div></section>
       <section class="tarjeta" aria-labelledby="rv-tit"><div class="tarjeta-cab"><h2 id="rv-tit">Dónde queda</h2>${L.length ? `<span class="t-chico c2">${L[sel].clase}</span>` : ''}</div><div class="tarjeta-cuerpo"><div data-plano="r12-marca" data-ids="${marcados.join(',')}"></div></div></section></div>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}
/* Ordenar los códigos: el nuevo orden sigue el recorrido (de izquierda a derecha y de arriba abajo), por tipo */
function renumeracion() {
  const grupos = {}; SD.muebles.forEach(m => { const pre = m.id.split('-')[0]; (grupos[pre] = grupos[pre] || []).push(m); });
  const L = [];
  Object.entries(grupos).forEach(([pre, ms]) => ms.slice().sort((a, b) => a.x - b.x || a.y - b.y).forEach((m, i) => L.push({ m, antes: m.id, despues: `${pre}-${String(i + 1).padStart(2, '0')}` })));
  return L;
}
function pOrdenar(q) {
  const B = base(), L = renumeracion(), cambian = L.filter(x => x.antes !== x.despues), igual = L.length - cambian.length, ok = q.get('entiendo') === '1';
  const conContrato = cambian.filter(x => SD.con.some(c => c.k.startsWith(x.antes) && !c.cancelado && c.h >= HOY)).length;
  const html = cab('Ordenar los códigos', `Previo: no se escribió nada todavía. ${plural(cambian.length, 'mueble cambia', 'muebles cambian')} de código y ${plural(igual, 'queda', 'quedan')} igual.`, btn('Imprimir el informe', { ic: 'imprimir', attrs: 'data-aviso="Se abrió el informe para imprimir: es lo que se camina en la tienda."' }) + btn('Volver a calcular', { ic: 'reintentar', href: `${B}/diseno/ordenar` }), volverA('Diseñar el plano', `${B}/diseno`))
    + `<div class="dos-col"><section class="tarjeta" aria-labelledby="or-tit"><div class="tarjeta-cab"><h2 id="or-tit">Cambian de nombre</h2><span class="t-chico c2">${plural(cambian.length, 'mueble', 'muebles')}${conContrato ? `, ${conContrato} con contrato vivo` : ''}</span></div>
        <div class="tabla-env"><table class="tabla"><caption class="vh">Códigos de antes y de después</caption><thead><tr><th scope="col">Hoy</th><th scope="col"><span class="vh">Pasa a</span></th><th scope="col">Pasa a ser</th><th scope="col">Dónde</th></tr></thead><tbody>${cambian.map(x => `<tr><td class="cod-grande">${x.antes}</td><td aria-hidden="true" class="c2">→</td><td class="cod-grande semi">${x.despues}</td><td class="t-chico c2">${esc(x.m.n)}, ${esc(x.m.donde.toLowerCase())}</td></tr>`).join('')}</tbody></table></div>
        <details class="plegado"><summary>${ic('der')}Quedan igual: ${igual}</summary><div class="plegado-cuerpo"><p class="t-chico">${L.filter(x => x.antes === x.despues).map(x => x.antes).join(', ')}</p></div></details></section>
       <section class="tarjeta" aria-labelledby="or2-tit"><div class="tarjeta-cab"><h2 id="or2-tit">Antes de cambiarlos</h2></div><div class="tarjeta-cuerpo pila">
        <div data-plano="r12-orden"></div>
        <p class="t-chico"><b>Qué cambia:</b> el código de cada uno en el plano, y con él sus espacios, contratos y montajes. Desde ahora los correos, las guías y los informes salen con el código nuevo.</p>
        <p class="t-chico"><b>Qué no cambia solo:</b> los letreros de la tienda, las guías impresas y los correos que ya salieron siguen diciendo el código de antes. Imprime este informe y cámbialos en la tienda.</p>
        <label class="casilla"><input type="checkbox" data-r12="entiendo" ${ok ? 'checked' : ''}><span>Entiendo: no se deshace, no hay un botón para volver a los códigos de antes.</span></label>
        ${btn(`Sí, cambiar ${plural(cambian.length, 'código', 'códigos')}`, { v: 'peligro', ic: 'ok', attrs: 'data-r12="ordenar-ok"', dis: ok ? '' : 'Marca primero que entiendes que no se deshace.' })}</div></section></div>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}

/* ── C-4 · El historial: terminados, cancelados y reemplazados, sin límite de fecha; y la ficha de cada espacio ── */
const HIST_EJ = [
  { id: 'h1', k: 'PUN-06', p: 'snacks', d: '2025-12-01', h: '2026-05-31', m: 560000, fin: 'termino' },
  { id: 'h2', k: 'GON-02-A', p: 'galletas', d: '2026-01-01', h: '2026-06-30', m: 420000, fin: 'cancelado', el: '2026-04-15', motivo: 'El proveedor desistió' },
  { id: 'h3', k: 'GON-03-A', p: 'bebidas', d: '2025-09-01', h: '2026-08-31', m: 450000, fin: 'reemplazado', el: '2026-03-01', motivo: 'Se editó: cambió el valor al mes' },
  { id: 'h4', k: 'PUN-01', p: 'snacks', d: '2025-10-01', h: '2026-09-30', m: 520000, fin: 'termino' },
  { id: 'h5', k: 'NEV-01', p: 'lacteos', d: '2025-06-01', h: '2026-05-31', m: 650000, fin: 'termino' },
  { id: 'h7', k: 'GON-04-A', p: 'cafe', d: '2025-08-01', h: '2026-07-31', m: 430000, fin: 'termino' },
  { id: 'h6', k: 'PUN-07', p: 'dulces', d: '2026-02-01', h: '2026-07-31', m: 600000, fin: 'cancelado', el: '2026-02-20', motivo: 'Se cargó mal' },
];
const FIN_N = { termino: 'Terminó', cancelado: 'Cancelado', reemplazado: 'Reemplazado' };
function historialDe(S) {
  const viejos = S.id === 'ejemplo' ? HIST_EJ : [];
  const vivos_ = S.con.filter(c => c.cancelado || (!c.apartado && c.h < HOY)).map(c => ({ ...c, fin: c.cancelado ? 'cancelado' : 'termino', el: c.cancelado ? HOY : null, motivo: c.cancelado ? (c.motivo || 'Cancelado hoy') : null }));
  return vivos_.concat(viejos).sort((a, b) => (b.el || b.h) < (a.el || a.h) ? -1 : 1);
}
function pHistorial(q) {
  const B = base(), todo = historialDe(SD), fil = q.get('fin') || '', busca = (q.get('q') || '').trim();
  const L = todo.filter(x => (!fil || x.fin === fil) && (!busca || sinTilde(E(x.k).n + ' ' + PROV[x.p] + ' ' + E(x.k).cod).includes(sinTilde(busca))));
  const chip = (v, t) => `<a class="chip" href="${B}/vender/panel/historial${v ? '?fin=' + v : ''}" ${fil === v ? 'aria-current="true"' : ''}>${t} <span class="n">${todo.filter(x => !v || x.fin === v).length}</span></a>`;
  const filas = L.map(x => `<tr><td class="celda-nombre"><a href="${B}/vender/${x.k}/ficha">${esc(E(x.k).n)}</a><div class="cod">${x.cod || E(x.k).cod}</div></td><td>${esc(PROV[x.p])}</td><td class="t-chico">${f(x.d)} – ${f(x.h)}</td><td class="num">${$$(x.m)}</td>
    <td>${x.fin === 'termino' ? `<span class="punto punto-hueco t-chico">Terminó el ${f(x.h)}</span>` : `<span class="punto ${x.fin === 'cancelado' ? 'punto-urgente' : 'punto-tinta'} t-chico">${FIN_N[x.fin]} el ${f(x.el)}</span><div class="t-rotulo c2">${esc(x.motivo)}</div>`}</td></tr>`).join('');
  const html = cab('Historial de contratos', `Terminados, cancelados y reemplazados en ${esc(SD.n)}, sin límite de fecha.`, btn('Bajar en Excel', { ic: 'excel', attrs: `data-aviso="Se descargó historial-${SD.id}.xlsx con ${plural(L.length, 'contrato', 'contratos')}."` }), volverA('Panel de ventas', `${B}/vender/panel`))
    + `<section class="tarjeta" aria-labelledby="hi-tit"><div class="tarjeta-cab"><h2 id="hi-tit">${plural(L.length, 'contrato', 'contratos')}</h2></div>
      <div class="tabla-herr"><label class="con-icono">${ic('buscar')}<span class="vh">Buscar espacio, proveedor o código</span><input class="entrada" type="search" placeholder="Buscar espacio, proveedor o código…" value="${esc(busca)}" data-filtrar="${B}/vender/panel/historial" data-qs="${fil ? 'fin=' + fil : ''}" autocomplete="off"></label><div class="chips" aria-label="Cómo terminó">${chip('', 'Todos')}${chip('termino', 'Terminados')}${chip('cancelado', 'Cancelados')}${chip('reemplazado', 'Reemplazados')}</div></div>
      ${L.length ? `<div class="tabla-env"><table class="tabla"><caption class="vh">Historial de contratos de ${esc(SD.n)}</caption><thead><tr><th scope="col">Espacio</th><th scope="col">Proveedor</th><th scope="col">Fechas</th><th scope="col" class="num">Al mes</th><th scope="col">Cómo terminó</th></tr></thead><tbody>${filas}</tbody></table></div>`
        : vacio('historial', 'Ningún contrato coincide', 'Prueba con otro nombre o quita el filtro.', btn('Quitar los filtros', { href: `${B}/vender/panel/historial`, tam: 'chico' }))}</section>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}
/* La ficha de un espacio: su línea de tiempo, sus contratos (vivos y viejos), sus archivos y lo que avisó quien monta */
function pFichaEspacio(k, q) {
  const B = base(), e = E(k), s = estado(k), vivos_ = SD.con.filter(c => c.k === k && !c.cancelado && c.h >= HOY), viejos = historialDe(SD).filter(x => x.k === k);
  const A = '2025-06-01', Z = '2027-12-31', T = dias(A, Z), X = d => Math.max(0, Math.min(100, dias(A, d < A ? A : d > Z ? Z : d) / T * 100));
  const barras = vivos_.concat(viejos.filter(x => x.fin !== 'reemplazado')).map(c => { const h = c.fin === 'cancelado' ? c.el : c.apartado ? c.suelta : c.h, cl = c.apartado ? 'ls-apartado' : c.fin ? 'ls-viejo' : c.pct ? 'ls-parte' : 'ls-vendido', t = c.apartado ? 'Apartado' : c.fin === 'cancelado' ? 'Cancelado' : c.fin ? 'Terminó' : c.pct ? `Vendido el ${c.pct} %` : 'Vendido';
    return `<span class="ls-b ${cl}" style="left:${X(c.d)}%;width:${Math.max(0.8, X(h) - X(c.d))}%" title="${t}: del ${f(c.d)} al ${f(h)}"><span>${t}</span></span>`; }).join('');
  const meses_ = ['2025-07-01', '2026-01-01', '2026-07-01', '2027-01-01', '2027-07-01'];
  const acc = disponible(k) ? btn('Vender', { href: `${B}/venta/2?e=${k}`, v: 'pri', ic: 'mas' }) : s.e === 'vendido' && dias(HOY, s.c.h) <= 30 ? btn('Renovar', { href: `${B}/venta/2?e=${k}&p=${s.c.p}&d=${masDias(s.c.h, 1)}`, v: 'pri' }) : '';
  const filas = vivos_.map(c => ({ ...c, est: c.apartado ? 'Apartado' : c.d > HOY ? `Empieza el ${f(c.d)}` : 'Vigente', vivo: true })).concat(viejos.map(x => ({ ...x, est: x.fin === 'termino' ? `Terminó el ${f(x.h)}` : `${FIN_N[x.fin]} el ${f(x.el)}` })));
  const html = `<div class="cab cab-ficha"><div class="cab-txt">${volverA('Vender', `${B}/vender/${k}`)}<h1 tabindex="-1">${esc(e.n)}</h1><div class="fila envuelve mt-1"><span class="cod">${e.cod}</span>${insignia(s.e === 'unaparte' ? 'libre' : s.e)}${estadoCorto(k) !== 'Libre' ? `<span class="t-chico c2">${estadoCorto(k)}</span>` : ''}</div></div>
     <div class="cab-acc barra-acc">${acc}${btn('Ver en 3D', { ic: 'cubo', attrs: `data-visor="esp-${k}" aria-haspopup="dialog"` })}${btn('Ver en el plano', { ic: 'lugar', href: `${B}/vender/${k}` })}</div></div>
   <div class="ficha"><dl class="resumen-fila"><div><dt>Tipo</dt><dd>${TIPO[e.tipo].n}</dd></div><div><dt>Dónde</dt><dd>${esc(mueble(e.m).donde)}</dd></div><div><dt>Tarifa</dt><dd>${$$(tarifa(k))} al mes</dd></div><div><dt>Contratos</dt><dd>${plural(filas.length, 'en total', 'en total')}</dd></div></dl>
    <div class="ficha-cuerpo"><section class="ficha-bloque" aria-labelledby="lt-tit"><h2 class="ficha-bloque-tit" id="lt-tit">Línea de tiempo</h2>
      <div class="ls-pista ls-sola" role="img" aria-label="${esc(filas.map(c => `${c.est}: del ${f(c.d)} al ${f(c.h)}`).join('; '))}">${meses_.map(m => `<i class="raya" style="left:${X(m)}%"></i>`).join('')}${barras}<b class="ls-hoy" style="left:${X(HOY)}%"></b></div>
      <div class="ls-eje t-rotulo c2" aria-hidden="true">${meses_.filter(m => Math.abs(X(m) - X(HOY)) > 6).map(m => `<span style="left:${X(m)}%">${MES[DT(m).getUTCMonth()]} ${DT(m).getUTCFullYear()}</span>`).join('')}<span class="ls-eje-hoy" style="left:${X(HOY)}%">hoy</span></div></section>
     <section class="ficha-bloque" aria-labelledby="ce-tit"><h2 class="ficha-bloque-tit" id="ce-tit">Contratos de este espacio</h2>
      <ul class="lineas">${filas.map(c => `<li><div class="crece"><b class="medio">${esc(PROV[c.p])}</b><div class="t-chico c2">${f(c.d)} – ${f(c.h)}${c.pct ? `, el ${c.pct} %` : ''}${c.motivo ? ` · ${esc(c.motivo)}` : ''}</div></div><span class="num medio">${$$(c.m)}</span><span class="t-chico linea-etapa">${c.est}</span>${c.vivo ? enlace('Ver la ficha', fichaH(c.id)) : ''}</li>`).join('')}</ul></section>
     <section class="ficha-bloque" aria-labelledby="ae-tit"><h2 class="ficha-bloque-tit" id="ae-tit">Archivos</h2>${archivosHTML([k])}</section></div></div>`;
  return marco(html, { sede: 1, tab: 'vender', ayuda: 'vender' });
}

/* ── C-5 · «Cuándo se libera cada espacio»: la escalera A·4 (docs/engram/01), a todo el ancho del bloque,
   sin eje vertical, la cifra al inicio de cada meseta, el peine de días y el cursor que escribe la lectura ── */
const ESC_DIAS = 120;
function serieLibera() {
  const dur = dias(V.d, V.h), L = [];
  for (let i = 0; i <= ESC_DIAS; i++) { const d = masDias(HOY, i), h = masDias(d, dur), set = new Set(vendibles().filter(e => estado(e.k, d, h).e === 'libre').map(e => e.k)); L.push({ d, h, n: set.size, set }); }
  return L;
}
const curEsc = S => R12.cur != null ? R12.cur : Math.max(0, Math.min(ESC_DIAS, dias(HOY, V.d)));
const lecturaEsc = (S, i) => `Si arrancas el <b>${f(S[i].d)}</b> → <b>${plural(S[i].n, 'libre', 'libres')}</b>`;
function escaleraHTML() {
  const S = serieLibera(), i = curEsc(S);
  return `<section class="escalera" aria-labelledby="esc-tit"><div class="fila envuelve"><h2 id="esc-tit" class="t-chico semi">Cuándo se libera cada espacio</h2>${def('Cuándo se libera', `Cuántos espacios quedan libres por ${txtMeses(V.d, V.h)} si el contrato arranca cada día de los próximos ${ESC_DIAS}. Debajo, los códigos que se liberan ese día. Toca un día para arrancar ahí; con el teclado, ← → mueven un día, Mayús una semana y Enter lo elige.`)}<p class="esc-lectura empuja t-chico" id="esc-lect" aria-hidden="true">${lecturaEsc(S, i)}</p></div>
    <div class="escalera-caja" data-r12-esc="1" tabindex="0" role="slider" aria-labelledby="esc-tit" aria-valuemin="0" aria-valuemax="${ESC_DIAS}" aria-valuenow="${i}" aria-valuetext="${esc(lecturaEsc(S, i).replace(/<[^>]+>/g, ''))}"></div></section>`;
}
function dibujarEscalera(el) {
  const S = serieLibera(), i = curEsc(S), w = Math.max(280, el.clientWidth), pad = 12, top = 22, H = 96, ejeY = top + H, cw = (w - pad * 2) / ESC_DIAS, X = j => pad + j * cw;
  const mn = Math.min(...S.map(x => x.n)) - 1, mx = Math.max(...S.map(x => x.n)), Y = n => top + H - (n - mn) / Math.max(1, mx - mn) * (H - 14);
  let g = '';
  TEMPORADAS.filter(x => x.vende).map(x => [x.n, x.d, x.h]).forEach(([t, a, b], j) => { const ia = Math.max(0, dias(HOY, a)), ib = Math.min(ESC_DIAS, dias(HOY, b)); if (ib <= ia) return; const anchoB = X(ib) - X(ia); g += `<rect class="esc-temp esc-temp-${j}" x="${X(ia)}" y="${top - 6}" width="${anchoB}" height="${H + 6}"><title>${t}</title></rect>${anchoB > t.length * 7 + 8 ? `<text class="esc-txt-temp" x="${X(ia) + 4}" y="${top + 8}">${t}</text>` : ''}`; });
  let path = `M${X(0)},${Y(S[0].n)}`, area = `M${X(0)},${ejeY} L${X(0)},${Y(S[0].n)}`, rot = '', chips = [], filas = [];
  S.forEach((x, j) => { if (!j) return; if (x.n !== S[j - 1].n) { path += ` H${X(j)} V${Y(x.n)}`; area += ` H${X(j)} V${Y(x.n)}`; } });
  path += ` H${X(ESC_DIAS)}`; area += ` H${X(ESC_DIAS)} V${ejeY} Z`;
  S.forEach((x, j) => { if (j && x.n === S[j - 1].n) return; rot += `<text class="esc-txt-n" x="${X(j) + 4}" y="${Y(x.n) - 5}">${x.n}</text>`;
    if (!j) return; const entra = [...x.set].filter(k => !S[j - 1].set.has(k)), sale = [...S[j - 1].set].filter(k => !x.set.has(k));
    entra.forEach(k => chips.push({ j, t: E(k).cod.replace('·', '-'), sale: false })); sale.forEach(k => chips.push({ j, t: E(k).cod.replace('·', '-'), sale: true })); });
  const CW = 64; let chipsSvg = '', maxFila = 0;
  chips.forEach(c => { const x0 = Math.min(w - pad - CW, Math.max(pad, X(c.j) - 2)); let r = 0; while (filas[r] != null && x0 - filas[r] < CW + 2) r++; if (r > 2) return; filas[r] = x0; maxFila = Math.max(maxFila, r);
    const y0 = ejeY + 26 + r * 22; chipsSvg += `<g class="esc-chip ${c.sale ? 'sale' : ''}"><line x1="${X(c.j)}" y1="${ejeY}" x2="${X(c.j)}" y2="${y0}"/><rect x="${x0}" y="${y0}" width="${CW}" height="19" rx="3"/><text x="${x0 + CW / 2}" y="${y0 + 13}" text-anchor="middle">${c.sale ? '−' : '+'}${c.t}</text></g>`; });
  let peine = ''; for (let j = 0; j <= ESC_DIAS; j++) { const d = masDias(HOY, j), mes = d.endsWith('-01'); peine += `<line class="${mes ? 'esc-mes' : 'esc-dia'}" x1="${X(j)}" y1="${ejeY}" x2="${X(j)}" y2="${ejeY + (mes ? 9 : 4)}"/>${mes ? `<text class="esc-txt-eje" x="${X(j) + 3}" y="${ejeY + 20}">${MES[DT(d).getUTCMonth()]}${DT(d).getUTCMonth() === 0 ? ' ' + DT(d).getUTCFullYear() : ''}</text>` : ''}`; }
  const alto = ejeY + 26 + (maxFila + 1) * 22 + 4;
  el.innerHTML = `<svg width="${w}" height="${alto}" viewBox="0 0 ${w} ${alto}" aria-hidden="true">${g}<path class="esc-area" d="${area}"/><path class="esc-linea" d="${path}"/>${rot}<line class="esc-eje" x1="${pad}" y1="${ejeY}" x2="${w - pad}" y2="${ejeY}"/>${peine}${chipsSvg}
    <g class="esc-cursor"><line x1="${X(i)}" y1="${top - 8}" x2="${X(i)}" y2="${ejeY}"/><circle cx="${X(i)}" cy="${Y(S[i].n)}" r="4.5"/></g></svg>`;
  el._esc = { S, X, pad, cw };
}
function moverEscalera(el, i, fijar) {
  const S = el._esc ? el._esc.S : serieLibera(); i = Math.max(0, Math.min(ESC_DIAS, i)); R12.cur = i;
  if (fijar) { const dur = dias(V.d, V.h); V.d = S[i].d; V.h = masDias(S[i].d, dur); V.atajo = null; R12.cur = null; ruta(); setTimeout(() => { const n = $('[data-r12-esc]'); if (n) n.focus(); }, 0); return; }
  dibujarEscalera(el); el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', lecturaEsc(S, i).replace(/<[^>]+>/g, '')); const l = $('#esc-lect'); if (l) l.innerHTML = lecturaEsc(S, i);
}

/* La línea de tiempo de la sede: un carril por espacio, 12 meses; tocar un hueco libre dice de cuándo a cuándo y lo contrata.
   La ve el proveedor en la reunión: las barras dicen «Contratado», «Apartado» o «En parte», nunca quién ni por cuánto. */
const LS_DIAS = 365;
function tramosDe(k) {
  const L = []; let cur = null;
  for (let i = 0; i < LS_DIAS; i++) { const d = masDias(HOY, i), e = estado(k, d, d).e; if (!cur || cur.e !== e) { cur = { e, d, h: d }; L.push(cur); } else cur.h = d; }
  return L;
}
function pLinea(q) {
  const B = base(), selK = q.get('k'), selD = q.get('d'), X = d => dias(HOY, d) / LS_DIAS * 100, W = (a, b) => (dias(a, b) + 1) / LS_DIAS * 100;
  const meses_ = Array.from({ length: 12 }, (_, i) => masMeses('2027-01-01', i - 0)).filter(m => dias(HOY, m) < LS_DIAS);
  const N = { vendido: 'Vendido', apartado: 'Apartado', enparte: 'Vendido en parte' };
  const filas = vendibles().map(e => { const T = tramosDe(e.k), sel = selK === e.k ? T.find(t => t.e === 'libre' && t.d === selD) : null;
    return `<div class="ls-fila" id="ls-${e.k}"><div class="ls-nom"><b class="medio">${esc(E(e.k).corto)}</b><span class="cod">${e.cod}</span></div><div class="ls-pista">${meses_.map(m => `<i class="raya" style="left:${X(m)}%"></i>`).join('')}
      ${T.map(t => t.e === 'libre' ? `<a class="ls-hueco ${sel === t ? 'sel' : ''}" href="${B}/vender/linea?k=${e.k}&d=${t.d}#ls-${e.k}" style="left:${X(t.d)}%;width:${W(t.d, t.h)}%" aria-label="${esc(E(e.k).n)}: libre del ${f(t.d)} al ${f(t.h)}" ${sel === t ? 'aria-current="true"' : ''}>${W(t.d, t.h) > 7 ? '<span>Libre</span>' : ''}</a>`
        : `<span class="ls-b ls-${t.e === 'enparte' ? 'parte' : t.e}" style="left:${X(t.d)}%;width:${W(t.d, t.h)}%" title="${N[t.e]}: del ${f(t.d)} al ${f(t.h)}">${W(t.d, t.h) > 9 ? `<span>${N[t.e]}</span>` : ''}</span>`).join('')}</div></div>
      ${sel ? `<div class="ls-fila ls-fila-sel"><div aria-hidden="true"></div><div class="ls-sel" role="status"><span><b>${esc(E(e.k).n)}</b> disponible del ${f(sel.d)} al ${f(sel.h)} · ${plural(dias(sel.d, sel.h) + 1, 'día', 'días')}</span>${btn('Contratar estas fechas', { v: 'pri', tam: 'chico', href: `${B}/venta/2?e=${e.k}&d=${sel.d}&h=${sel.h}` })}</div></div>` : ''}`; }).join('');
  const html = cab('Línea de tiempo de la sede', `Cada espacio que se vende en ${esc(SD.n)}, del ${f(HOY)} al ${f(masDias(HOY, LS_DIAS - 1))}. Toca un hueco libre.`, btn('Vender un espacio', { href: `${B}/venta/1?nuevo=1`, v: 'pri', ic: 'mas' }), volverA('Vender', `${B}/vender`))
    + `<section class="tarjeta" aria-label="Línea de tiempo"><div class="plano-herr">${leyendaEst(['libre', 'vendido', 'apartado', 'enparte'])}${def('La línea de tiempo', 'La ve el proveedor en la reunión: dice si está contratado, apartado o en parte, nunca quién ni por cuánto.')}</div>
      <div class="ls-env" role="region" aria-label="Carriles por espacio" tabindex="0"><div class="ls-caja"><div class="ls-fila ls-cab" aria-hidden="true"><div class="ls-nom"></div><div class="ls-pista ls-meses">${meses_.map(m => `<span style="left:${X(m)}%">${MES[DT(m).getUTCMonth()]}${DT(m).getUTCMonth() === 0 ? ' ' + DT(m).getUTCFullYear() : ''}</span>`).join('')}</div></div>${filas}</div></div></section>`;
  return marco(html, { sede: 1, tab: 'vender', ayuda: 'vender' });
}

/* ── C-6 · El 3D de venta completo: probar su producto, antes y después, recorrer, la lámina ── */
const PRODUCTOS_PROV = { bebidas: ['Agua Clara 600 ml (ejemplo)', 'Limonada 1 L (ejemplo)', 'Agua con gas 600 ml (ejemplo)'], galletas: ['Galletas de avena (ejemplo)', 'Galletas de chocolate (ejemplo)'], otro: ['Producto de prueba (ejemplo)'] };
const PARADAS = ['PUN-02', 'GON-02-A', 'PUN-06', 'NEV-01'];
function visorHerr(clave) {
  if (ROL === 'prov') return '';
  const D = datosVisor(clave);
  return `<div class="visor-herr" role="group" aria-label="Para la reunión">${btn(R12.prod ? 'Cambiar el producto' : 'Probar su producto', { tam: 'chico', ic: 'paquete', attrs: `data-r12="probar" data-clave="${clave}" aria-haspopup="dialog"` })}
    ${R12.prod ? btn('Quitar el producto', { tam: 'chico', v: 'fantasma', attrs: `data-r12="quitar-prod" data-clave="${clave}"` }) : ''}
    <button type="button" class="btn btn-chico" aria-pressed="${R12.modo === 'antes'}" data-r12="modo" data-modo="antes" data-clave="${clave}">${ic('columnas')}Antes y después</button>
    <button type="button" class="btn btn-chico" aria-pressed="${R12.modo === 'recorrer'}" data-r12="modo" data-modo="recorrer" data-clave="${clave}">${ic('ruta')}Recorrer la tienda</button>
    ${R12.modo === 'recorrer' ? `<span class="fila">${btn('Parada anterior', { tam: 'chico', solo: true, ic: 'izq', attrs: `data-r12="parada" data-d="-1" data-clave="${clave}"` })}<span class="t-chico" aria-live="polite">Parada ${R12.parada + 1} de ${PARADAS.length}: ${esc(E(PARADAS[R12.parada]).n)}</span>${btn('Parada siguiente', { tam: 'chico', solo: true, ic: 'der', attrs: `data-r12="parada" data-d="1" data-clave="${clave}"` })}</span>${recuadro('Decide el dueño: ¿se mantiene caminar en primera persona?')}` : ''}
    ${btn('Bajar la lámina', { tam: 'chico', ic: 'bajar', attrs: `data-r12="lamina" data-clave="${clave}" aria-haspopup="dialog"` })}</div>${D.prov && R12.prod ? `<p class="t-chico c2 visor-nota">Con ${esc(R12.prod)}: es solo para mirar, no cambia el contrato.</p>` : ''}`;
}
function capaProducto(ks, parte) {
  if (!R12.prod) return '';
  const polys = ks.map(k => { let p = POLI[k]; if (!p) return null; if (parte && p.length === 4) { const t = parte / 100, m = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; p = [p[0], p[1], m(p[1], p[2]), m(p[0], p[3])]; } return p; }).filter(Boolean);
  return `<defs><pattern id="r12-prod" width="16" height="22" patternUnits="userSpaceOnUse"><rect x="2" y="3" width="11" height="17" rx="2" class="pc-0"/><rect x="4" y="7" width="7" height="4" rx="1" fill="var(--c-superficie)" opacity=".85"/></pattern></defs>${polys.map(p => `<polygon fill="url(#r12-prod)" points="${p.map(q => q.join(',')).join(' ')}"/>`).join('')}`;
}
/* Pinta la escena según el modo; devuelve true si se ocupó */
function escenaR12(el, D) {
  if (!['admin', 'equipo'].includes(ROL)) return false;
  const rr = el.getBoundingClientRect(), asp = rr.width && rr.height ? rr.width / rr.height : null;
  if (R12.modo === 'antes') {
    const a2 = asp ? asp / 2 : null;
    el.innerHTML = `<div class="antes-despues"><figure><div class="ad-escena">${escena3D(D.ks, D.parte, TOMA, a2).replace(/<polygon class="visor-espacio"[^>]*\/>/g, '')}</div><figcaption>Antes: así está hoy</figcaption></figure><figure><div class="ad-escena">${capaR12(escena3D(D.ks, D.parte, TOMA, a2), D)}</div><figcaption>Después: ${R12.prod ? 'con ' + esc(R12.prod) : 'con su espacio marcado'}</figcaption></figure></div>`;
    return true;
  }
  if (R12.modo === 'recorrer') { el.innerHTML = escena3D([PARADAS[R12.parada]], null, 'frente', asp); return true; }
  return false;
}
const capaR12 = (svg, D) => ['admin', 'equipo'].includes(ROL) && R12.prod ? svg.replace('</svg>', capaProducto(D.ks, D.parte) + '</svg>') : svg;
function dlgProbar(clave, t) {
  const D = datosVisor(clave), pk = Object.keys(PROV).find(p => PROV[p] === D.prov), L = PRODUCTOS_PROV[pk] || PRODUCTOS_PROV.otro;
  dialogo('Probar su producto en el mueble', `<p class="t-chico c2">${esc(D.nom)}. Es solo para mirar en la reunión: no cambia el contrato.</p>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">${D.prov ? `Productos de ${esc(D.prov)}` : 'Productos'}</legend>${L.map((p, i) => `<label class="casilla"><input type="radio" name="r12-prod" value="${esc(p)}" ${i === 0 ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</fieldset>
    <details class="plegado"><summary>${ic('der')}Subir otro producto, con foto y medidas</summary><div class="plegado-cuerpo pila-2"><label class="campo"><span>Nombre</span><input class="entrada" autocomplete="off" placeholder="Por ejemplo: Agua Clara 1,5 L"></label>
      <div class="rejilla-3"><label class="campo"><span>Ancho, cm</span><input class="entrada" inputmode="numeric" value="7"></label><label class="campo"><span>Alto, cm</span><input class="entrada" inputmode="numeric" value="22"></label><label class="campo"><span>Fondo, cm</span><input class="entrada" inputmode="numeric" value="7"></label></div>
      ${btn('Elegir la foto', { tam: 'chico', ic: 'imagen', attrs: 'data-aviso="En el prototipo no se sube nada."' })}</div></details>`,
  btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Ponerlo en el mueble', { v: 'pri', attrs: `data-r12="probar-ok" data-clave="${clave}"` }), t);
}
function dlgLamina(clave, t) {
  const D = datosVisor(clave);
  dialogo('Bajar la lámina', `<p>${D.prov ? `La lámina de ${esc(D.prov)}: su espacio en 3D y sus fechas. Lleva solo lo suyo.` : 'La lámina de este espacio: el 3D y sus fechas.'}</p>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">Formato</legend><label class="casilla"><input type="radio" name="r12-fmt" checked><span>PDF, para mandarla por correo</span></label><label class="casilla"><input type="radio" name="r12-fmt"><span>Imagen</span></label></fieldset>
    <label class="casilla"><input type="checkbox" checked><span>Con el producto que probaste${R12.prod ? `: ${esc(R12.prod)}` : ''}</span></label>`,
  btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Bajar', { v: 'pri', ic: 'bajar', attrs: 'data-r12="lamina-ok"' }), t);
}

/* ── C-7 · Tus muebles a medida: editar, retirar, reactivar y la ficha técnica ── */
const MEDIDA_EXTRA = [{ id: 'EXH-01', n: 'Exhibidor de caja (ejemplo)', base: 'Punta de góndola', med: '60 × 40 × 140 cm', dentro: '4 entrepaños', vende: 'se vende entera', origen: 'Ficha del fabricante', nota: 'Enlace de la página del fabricante (ejemplo)', retirado: '2026-09-30', colocados: 0 }];
const FICHA_ISL = { base: 'Isla', med: '170 × 65 × 100 cm', dentro: '3 niveles · con forro', vende: 'se vende entera', origen: 'Las medí en la tienda', nota: 'Medida en la tienda con metro.', colocados: 1 };
const medidasLista = () => SD.muebles.filter(m => m.aMedida).map(m => ({ id: m.id, n: m.n, ...FICHA_ISL, retirado: R12['ret:' + m.id] || null, colocados: 1 })).concat(SD.id === 'ejemplo' ? MEDIDA_EXTRA.map(x => ({ ...x, retirado: R12['ret:' + x.id] === undefined ? x.retirado : R12['ret:' + x.id] })) : []);
function pMedidaLista(q) {
  const B = base(), L = medidasLista(), vig = L.filter(x => !x.retirado), ret = L.filter(x => x.retirado);
  const tarjeta = x => `<li class="medida-item"><span class="medida-planta" aria-hidden="true">${planta(x.base === 'Isla' ? 'Isla' : 'Punta de góndola')}</span><div class="crece"><h2 class="t-cuerpo semi"><a href="${B}/diseno/medida/${x.id}">${esc(x.n)}</a></h2><p class="t-chico c2">${x.med} · ${x.dentro} · ${x.vende}</p><p class="t-rotulo c2">${x.retirado ? `Retirado el ${f(x.retirado)}` : plural(x.colocados, 'colocado en el plano', 'colocados en el plano')}</p></div>
    <div class="fila envuelve">${x.retirado ? btn('Reactivar', { tam: 'chico', ic: 'restaurar', attrs: `data-r12="reactivar" data-id="${x.id}"` }) : btn('Editar', { tam: 'chico', ic: 'lapiz', href: `${B}/diseno/nuevo?paso=2&editar=${x.id}` }) + btn('Retirar…', { tam: 'chico', v: 'fantasma', ic: 'archivar', attrs: `data-r12="retirar" data-id="${x.id}" aria-haspopup="dialog"` })}</div></li>`;
  const html = cab('Tus muebles a medida', `Los que creaste para ${esc(ORG)}. Sirven en todas las sedes.`, btn('Crear un mueble a medida', { href: `${B}/diseno/nuevo`, v: 'pri', ic: 'regla' }), volverA('Diseñar el plano', `${B}/diseno`))
    + `<section class="tarjeta" aria-label="Vigentes">${vig.length ? `<ul class="lista-casos">${vig.map(tarjeta).join('')}</ul>` : vacio('regla', 'Ninguno vigente', 'Los retirados están aquí abajo.')}</section>
     ${ret.length ? `<details class="plegado tarjeta mt-4" ${q.get('retirados') === '1' ? 'open' : ''}><summary>${ic('der')}Retirados: ${ret.length}</summary><div class="plegado-cuerpo"><ul class="lista-casos">${ret.map(tarjeta).join('')}</ul></div></details>` : ''}`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}
function pFichaTecnica(id) {
  const B = base(), x = medidasLista().find(m => m.id === id);
  if (!x) return marco(cab('Ese mueble no está en tus muebles a medida', '', btn('Ver tus muebles a medida', { href: `${B}/diseno/medida`, v: 'pri' }), volverA('Tus muebles a medida', `${B}/diseno/medida`)), { sede: 1, tab: 'diseno' });
  const html = `<div class="cab cab-ficha"><div class="cab-txt">${volverA('Tus muebles a medida', `${B}/diseno/medida`)}<h1 tabindex="-1">${esc(x.n)}</h1><div class="fila envuelve mt-1"><span class="cod">${x.id}</span><span class="ins ins-neutro">${x.retirado ? 'Retirado' : 'A medida'}</span></div></div>
     <div class="cab-acc barra-acc">${x.retirado ? btn('Reactivar', { ic: 'restaurar', attrs: `data-r12="reactivar" data-id="${x.id}"` }) : btn('Editar', { ic: 'lapiz', href: `${B}/diseno/nuevo?paso=2&editar=${x.id}` }) + btn('Retirar…', { ic: 'archivar', attrs: `data-r12="retirar" data-id="${x.id}" aria-haspopup="dialog"` })}</div></div>
   <div class="dos-col"><section class="tarjeta" aria-labelledby="ft-tit"><div class="tarjeta-cab"><h2 id="ft-tit">Ficha técnica</h2></div><div class="tarjeta-cuerpo"><dl class="kv"><dt>Parte de</dt><dd>${x.base}</dd><dt>Medidas</dt><dd>${x.med}</dd><dt>Por dentro</dt><dd>${x.dentro}</dd><dt>Cómo se vende</dt><dd>${x.vende}</dd><dt>De dónde salen las medidas</dt><dd>${x.origen}${def('De dónde salen', 'Las medí en la tienda: con metro, en el plano lleva «≈». Ficha del fabricante: pide el enlace de la página. Un catálogo o listado: pide el enlace o una nota.')}<div class="t-chico c2">${esc(x.nota)}</div></dd><dt>En los planos</dt><dd>${plural(x.colocados, 'colocado', 'colocados')}</dd></dl></div></section>
    <section class="tarjeta" aria-label="Dibujo"><div class="tarjeta-cuerpo medida-dibujo">${planta(x.base === 'Isla' ? 'Isla' : 'Punta de góndola')}<p class="t-chico c2">${x.med}</p></div></section></div>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}
function dlgRetirar(id, t) {
  const x = medidasLista().find(m => m.id === id);
  dlgSimple(`¿Retirar «${esc(x.n)}»?`, `<p>Deja de ofrecerse en el catálogo del plano. ${x.colocados === 0 ? 'No hay ninguno colocado en los planos.' : x.colocados === 1 ? 'El que ya está colocado sigue igual, con sus medidas y su tarifa.' : `Los ${x.colocados} que ya están colocados siguen igual, con sus medidas y su tarifa.`} Se puede reactivar cuando quieras desde «Retirados».</p>`, btn('Retirar', { v: 'peligro', ic: 'archivar', attrs: `data-r12="retirar-ok" data-id="${id}"` }), t);
}

/* ── C-8 · Archivos del espacio, y «El plano no coincide con la tienda» desde quien monta ── */
const ARCHIVOS = {
  'ejemplo:GON-04-A': [{ n: 'Planometría Lácteos 2026 (ejemplo).pdf', t: 'PDF', peso: '1,2 MB', el: '2026-08-01' }, { n: 'Foto del montaje (ejemplo).jpg', t: 'Foto', peso: '2,4 MB', el: '2026-08-03' }],
  'ejemplo:PUN-08': [{ n: 'Ventas Bebidas 2026 (ejemplo).xlsx', t: 'Excel', peso: '84 KB', el: '2026-10-05' }],
};
function archivosHTML(ks) {
  const items = ks.flatMap(k => (ARCHIVOS[SD.id + ':' + k] || []).map((a, i) => ({ ...a, k, i })));
  return `${items.length ? `<ul class="lineas archivos">${items.map(a => `<li><span class="archivo-ic" aria-hidden="true">${ic(a.t === 'Excel' ? 'excel' : a.t === 'Foto' ? 'imagen' : 'doc', 20)}</span><div class="crece"><b class="medio">${esc(a.n)}</b><div class="t-chico c2">${a.t}, ${a.peso} · ${ks.length > 1 ? esc(E(a.k).n) + ' · ' : ''}subido el ${f(a.el)}</div></div>${btn('Bajar', { tam: 'chico', v: 'fantasma', ic: 'bajar', attrs: `data-aviso="Se descargó ${esc(a.n)}."` })}${btn('Eliminar…', { tam: 'chico', v: 'fantasma', ic: 'borrar', attrs: `data-r12="archivo-borrar" data-k="${a.k}" data-i="${a.i}" aria-haspopup="dialog"` })}</li>`).join('')}</ul>` : '<p class="t-chico c2">Todavía no hay archivos.</p>'}
    <div class="soltar-r12 mt-2">${ic('subir', 20)}<div class="crece"><b class="medio">Subir un archivo</b><div class="t-chico c2">PDF, Excel o una foto: la planometría, el contrato firmado, fotos viejas.</div></div>${btn('Elegir el archivo', { tam: 'chico', attrs: 'data-aviso="En el prototipo no se sube nada."' })}</div>`;
}
const CASO_PLANO = { id: 'dc-tienda', tipo: 'El plano no coincide con la tienda', txt: 'Marta (ejemplo) avisó hoy: «Junto a la Punta de góndola 6 hay una nevera que el plano no tiene».', acc: [['Abrir Diseñar el plano', 'href', '#s/ejemplo/diseno'], ['Descartar', 'Descartaste el aviso de Marta (ejemplo)']] };
const avisoSelector = tipo => `<nav class="segmentos" aria-label="Qué quieres avisar"><a href="#monta/aviso" ${tipo !== 'plano' ? 'aria-current="page"' : ''}>Un proveedor quiere un espacio</a><a href="#monta/aviso?tipo=plano" ${tipo === 'plano' ? 'aria-current="page"' : ''}>El plano no coincide</a></nav>`;
function avisoR12(ok) {
  const tipo = leerHash().q.get('tipo');
  if (tipo !== 'plano') return null;
  if (ok) { if (SD.id === 'ejemplo' && !SD.corregir.some(x => x.id === CASO_PLANO.id)) SD.corregir.unshift(CASO_PLANO);
    return cel(`<span class="listo-ic">${ic('ok', 24)}</span><h1 tabindex="-1">Aviso enviado</h1><p class="c2">Le llegó a quien administra, en «Datos por corregir» de su Panel de ventas. Si hay que cambiar el plano, lo cambia ahí.</p>${btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}`, 'avisar'); }
  return cel(`<div><h1 tabindex="-1">El plano no coincide con la tienda</h1><p class="c2">Tú avisas; el plano lo cambia quien administra.</p></div>${avisoSelector('plano')}
   <fieldset class="pila-2 limpio"><legend class="campo-rot">¿Qué pasa?</legend>${['Hay un mueble que el plano no tiene', 'Un mueble del plano ya no está', 'Un mueble está en otro lugar', 'El código pegado no es el del plano'].map((t, i) => `<label class="casilla"><input type="radio" name="r12-nc" ${i === 0 ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
   <label class="campo"><span>¿Cerca de qué?</span><span class="selector"><select class="entrada" name="cerca">${vendibles().map(e => `<option ${e.k === 'PUN-06' ? 'selected' : ''}>${e.n}</option>`).join('')}</select>${ic('abajo')}</span></label>
   <label class="campo"><span>Nota (opcional)</span><textarea class="entrada" name="nota" rows="3">Junto a la Punta de góndola 6 hay una nevera que el plano no tiene.</textarea></label>
   ${btn('Tomar una foto (opcional)', { ancho: true, ic: 'camara', tam: 'grande', attrs: 'data-aviso="En el prototipo no se toma la foto."' })}${btn('Enviar el aviso', { href: '#monta/aviso/enviado?tipo=plano', v: 'pri', ancho: true, ic: 'enviar', tam: 'grande' })}`, 'avisar');
}

/* ── C-9 · Planograma: retirar el publicado, quién publica, escribir a mano y la guía para imprimir ── */
const menuCara = (B, P) => menuMas(E(P.k).n, [].concat(P.etapa !== 'borrador' ? [['Retirar el planograma publicado…', { attrs: `data-r12="retirar-plan" data-k="${P.k}" aria-haspopup="dialog"`, peligro: 1 }]] : [], [['Ver la guía para imprimir', { href: `${B}/planogramas/${P.k}/guia` }], ['Quién puede publicar', { href: '#config/equipo#pub-tit' }]]));
function dlgRetirarPlan(k, t) {
  const P = SD.plan.find(p => p.k === k);
  dialogo('Retirar el planograma publicado', `<p>La ${esc(E(k).n)} queda <b>«Sin planograma publicado»</b> (hoy rige la versión ${P.v}).</p><ul class="lista-puntos t-chico"><li><span>La guía de montaje de esa versión deja de mostrarse a quien monta.</span></li><li><span>La versión no se borra: queda en «Versiones» y se puede volver a publicar (queda como borrador).</span></li><li><span>Si era lo único en uso de la sede, la sede deja de contarse en la próxima cuenta de cobro.</span></li></ul>`,
    btn('Dejarlo publicado', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Sí, retirarlo', { v: 'peligro', attrs: `data-r12="retirar-plan-ok" data-k="${k}"` }), t);
}
const COLORES_P = [['0', 'Violeta'], ['1', 'Cian'], ['2', 'Fucsia'], ['3', 'Pervinca']];
function agregarProdCuerpo(tab) {
  const tabs = `<div class="segmentos" role="tablist" aria-label="De dónde sale el producto">${[['erp', 'Del ERP'], ['mano', 'Escribir a mano']].map(([k, t]) => `<button type="button" role="tab" id="ap-${k}" aria-selected="${tab === k}" aria-controls="ap-panel" tabindex="${tab === k ? 0 : -1}" data-r12="ap-tab" data-tab="${k}">${t}</button>`).join('')}</div>`;
  const erp = `<label class="con-icono">${ic('buscar')}<span class="vh">Buscar en el ERP</span><input class="entrada" placeholder="Buscar por nombre o código del ERP…" autocomplete="off"></label><div class="pila-2">${['Bebida energética 250 ml (ejemplo)', 'Agua con gas 600 ml (ejemplo)', 'Limonada 1 L (ejemplo)'].map((p, i) => `<label class="casilla"><input type="checkbox" ${i === 0 ? 'checked' : ''}><span>${p}<br><span class="t-chico c2">Vende ${['4', '2', '3'][i]} % de la categoría</span></span></label>`).join('')}</div>`;
  const mano = `<p class="t-chico c2">Para lo que el ERP no trae: una marca propia, una promoción, un grupo.</p><label class="campo"><span>Nombre</span><input class="entrada" id="ap-nombre" value="Marca propia (ejemplo)" autocomplete="off"></label>
    <label class="campo"><span>Qué es</span><span class="selector"><select class="entrada" id="ap-que">${['Marca propia', 'Promoción', 'Categoría', 'Producto', 'Grupo'].map(t => `<option>${t}</option>`).join('')}</select>${ic('abajo')}</span></label>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">Color en la guía</legend><div class="fila envuelve">${COLORES_P.map(([c, t], i) => `<label class="casilla color-op"><input type="radio" name="ap-color" ${i === 2 ? 'checked' : ''}><span class="muestra-color pc-${c}" aria-hidden="true"></span><span>${t}</span></label>`).join('')}</div></fieldset>`;
  return `${tabs}<div id="ap-panel" role="tabpanel" aria-labelledby="ap-${tab}" class="pila mt-2">${tab === 'mano' ? mano : erp}</div>`;
}
function dlgAgregarProd(t) { dialogo('Agregar productos a la cara', agregarProdCuerpo('erp'), btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Agregar a la cara', { v: 'pri', attrs: 'data-agregar-ok="1"' }), t); }
function pGuia(k) {
  const B = base(), P = SD.plan.find(p => p.k === k);
  if (!P) return marco(cab('Esta cara no tiene planograma publicado', '', btn('Ir a Planogramas', { href: `${B}/planogramas`, v: 'pri' }), volverA('Planogramas', `${B}/planogramas`)), { sede: 1, tab: 'plan' });
  const ps = P.prods, enlace_ = Object.entries(ENLACES).find(([, L]) => L.tarea === 'p-' + k && L.estado === 'vivo');
  const html = cab('Guía de armado', `Para imprimir y llevar a la tienda. Sin precios.`, btn('Imprimir', { ic: 'imprimir', v: 'pri', attrs: 'data-aviso="Se abrió la guía para imprimir."' }) + btn('Mandar la guía', { ic: 'enviar', attrs: `data-aviso="Le llegó la guía a ${esc(SD.monta || 'quien monta')}, con su enlace."` }), volverA('Planogramas', `${B}/planogramas/${k}`))
    + `<article class="hoja" aria-label="La hoja impresa"><header class="hoja-cab"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><div class="crece"><p class="t-chico c2">${ORG}, ${esc(SD.n)}</p><h2>${esc(E(k).n)} <span class="cod">${E(k).cod}</span></h2><p class="t-chico">Versión ${P.v}, ${P.rige ? 'rige desde el ' + f(P.rige) : 'publicada el ' + f(P.desde)}</p></div></header>
      <div class="dos-col hoja-cuerpo"><div class="pila"><h3 class="t-chico semi">Cómo debe quedar</h3>${caraPlan(ps)}<ol class="pila-2 t-chico">${ps.map((p, i) => `<li class="fila"><span class="nro-prod pc-${i % 4}">${i + 1}</span>${esc(p.p)}, ${frentes(p.pct)} frentes por entrepaño</li>`).join('')}</ol></div>
       <div class="pila"><h3 class="t-chico semi">Dónde queda</h3><p class="t-chico">${esc(mueble(E(k).m).donde)}</p><div data-plano="mini" data-meta="${E(k).m}"></div>
        <div class="hoja-nosepudo"><b class="t-chico semi">¿No se pudo armar?</b><p class="t-chico">Abre el enlace de esta tarea y toca «No se pudo». Elige el motivo: le llega a quien administra.</p>${enlace_ ? `<p class="t-chico">${enlace('Abrir el enlace de la tarea', '#t/' + enlace_[0])}</p>` : ''}</div></div></div></article>`;
  return marco(html, { sede: 1, tab: 'plan', ayuda: 'plan' });
}

/* ── C-11 · Temporadas editables, nombres de los muebles, renombrar o eliminar una sede y la papelera ── */
const TEMPORADAS = [{ id: 'navidad', n: 'Navidad', d: '2026-12-01', h: '2026-12-25', vende: true, sug: ['2026-12-01', '2026-12-25'] }, { id: 'escolar', n: 'Escolar', d: '2026-12-26', h: '2027-01-30', vende: true, sug: ['2026-12-26', '2027-01-30'] }];
function temporadasHTML(q) {
  const ed = q.get('temporada');
  return `<section class="tarjeta mt-6" aria-labelledby="tem-tit" id="temporadas"><div class="tarjeta-cab"><h2 id="tem-tit">Temporadas</h2><span class="t-chico c2">Aparecen como atajo de fechas al vender.</span></div><div class="tabla-env"><table class="tabla"><thead><tr><th scope="col">Temporada</th><th scope="col">Fechas</th><th scope="col">Se vende</th><th scope="col"><span class="vh">Acción</span></th></tr></thead><tbody>${TEMPORADAS.map(t => ed === t.id
    ? `<tr class="editando"><td class="medio">${t.n}</td><td><div class="fila envuelve"><label class="vh" for="tem-d">Desde</label><input class="entrada" type="date" id="tem-d" value="${t.d}"><span aria-hidden="true">–</span><label class="vh" for="tem-h">Hasta</label><input class="entrada" type="date" id="tem-h" value="${t.h}"></div></td><td><label class="casilla casilla-chica"><input type="checkbox" id="tem-v" ${t.vende ? 'checked' : ''}><span>Se vende</span></label></td>
       <td class="num"><span class="fila envuelve">${btn('Guardar', { tam: 'chico', v: 'pri', attrs: `data-r12="tem-ok" data-id="${t.id}"` })}${btn('Volver al valor sugerido', { tam: 'chico', v: 'fantasma', attrs: `data-r12="tem-sug" data-id="${t.id}"` })}${btn('No guardar', { tam: 'chico', v: 'fantasma', href: '#config/tarifas#temporadas' })}</span></td></tr>`
    : `<tr><td class="medio">${t.n}</td><td>${f(t.d)} – ${f(t.h)}</td><td>${t.vende ? 'Sí' : '<span class="c2">No</span>'}</td><td class="num">${btn('Cambiar', { tam: 'chico', v: 'fantasma', href: `#config/tarifas?temporada=${t.id}#temporadas`, attrs: `aria-label="Cambiar la temporada ${t.n}"` })}</td></tr>`).join('')}</tbody></table></div></section>`;
}
const NOMBRES_MUEBLE = { punta: 'Cabecera (ejemplo)' };
const PAPELERA = [{ S: null, id: 'sur', n: 'Sede Sur (ejemplo)', el: '2026-12-02', por: 'Dueña (ejemplo)', muebles: 12, contratos: 2 }];
function ajustesR12(q) {
  const ed = q.get('nombre');
  const nombres = `<section class="tarjeta mt-6" aria-labelledby="nm-tit" id="nombres"><div class="tarjeta-cab"><div class="crece"><h2 id="nm-tit">Cómo se llaman tus muebles</h2><span class="t-chico c2">El nombre de cada tipo en ${esc(ORG)}. El código no cambia.</span></div></div><div class="tabla-env"><table class="tabla"><thead><tr><th scope="col">En RECABRA</th><th scope="col">Aquí le dicen</th><th scope="col"><span class="vh">Acción</span></th></tr></thead><tbody>${['gondola', 'punta', 'nevera', 'mural', 'isla'].map(t => ed === t
    ? `<tr class="editando"><td class="medio">${TIPO[t].n}</td><td><label class="vh" for="nm-in">Cómo le dicen a ${TIPO[t].n}</label><input class="entrada" id="nm-in" value="${esc(NOMBRES_MUEBLE[t] || '')}" placeholder="${TIPO[t].n}" autocomplete="off"></td><td class="num"><span class="fila envuelve">${btn('Guardar', { tam: 'chico', v: 'pri', attrs: `data-r12="nombre-ok" data-t="${t}"` })}${btn('No guardar', { tam: 'chico', v: 'fantasma', href: '#config/ajustes#nombres' })}</span></td></tr>`
    : `<tr><td class="medio">${TIPO[t].n}</td><td>${NOMBRES_MUEBLE[t] ? `<b class="medio">${esc(NOMBRES_MUEBLE[t])}</b>` : '<span class="c2">Igual</span>'}</td><td class="num">${btn('Cambiar', { tam: 'chico', v: 'fantasma', href: `#config/ajustes?nombre=${t}#nombres`, attrs: `aria-label="Cambiar cómo le dicen a ${TIPO[t].n}"` })}</td></tr>`).join('')}</tbody></table></div></section>`;
  const pap = `<section class="tarjeta mt-6" aria-labelledby="pa-tit" id="papelera"><div class="tarjeta-cab"><div class="crece"><h2 id="pa-tit">Sedes eliminadas</h2><span class="t-chico c2">Quedan 30 días aquí, con su plano; después se borran para siempre.</span></div></div>
    <div class="tarjeta-cuerpo">${PAPELERA.length ? `<ul class="lista-casos">${PAPELERA.map((x, i) => `<li><div class="crece"><h3 class="t-cuerpo semi">${esc(x.S ? x.S.n : x.n)}</h3><p class="t-chico c2">La eliminó ${esc(x.por)} el ${f(x.el)}: ${plural(x.muebles, 'mueble', 'muebles')}, ${plural(x.contratos, 'contrato cerrado', 'contratos cerrados')}. Se borra para siempre el ${f(masDias(x.el, 30))}.</p></div>${btn('Restaurar', { tam: 'chico', ic: 'restaurar', attrs: `data-r12="restaurar" data-i="${i}"` })}</li>`).join('')}</ul>` : '<p class="t-chico c2">Ninguna sede eliminada en los últimos 30 días.</p>'}</div></section>`;
  return nombres + pap;
}
const menuSede = S => S.practica ? menuMas(S.n, [['Borrar la sede de ejemplo…', { attrs: 'data-borrar-ejemplo="1" aria-haspopup="dialog"', peligro: 1 }]]) : menuMas(S.n, [['Renombrar…', { attrs: `data-r12="renombrar" data-s="${S.id}" aria-haspopup="dialog"` }], ['Eliminar…', { attrs: `data-r12="eliminar-sede" data-s="${S.id}" aria-haspopup="dialog"`, peligro: 1 }]]);
function dlgRenombrar(id, t) {
  const S = sede(id);
  dlgSimple(`Renombrar ${esc(S.n)}`, `<label class="campo"><span>Nombre de la sede</span><input class="entrada" id="sede-n" value="${esc(S.n)}" autocomplete="off"></label><p class="t-chico c2">Cambia el nombre en todas las pantallas. El plano y los contratos no cambian.</p>`, btn('Guardar', { v: 'pri', attrs: `data-r12="renombrar-ok" data-s="${id}"` }), t);
}
function dlgEliminarSede(id, t) {
  const S = sede(id), S0 = SD; SD = S; const vivos_ = S.con.filter(c => !c.cancelado && c.h >= HOY).length, conProv = new Set(S.con.filter(c => !c.cancelado && c.h >= HOY).map(c => c.k)).size; SD = S0;
  dlgSimple(`Eliminar la sede «${esc(S.n)}»`, `<p>Se borra el plano completo de esta sede <b>en todos los computadores</b>. Queda 30 días en la papelera de Configuración › Ajustes › Sedes eliminadas, desde donde se restaura.</p>
    <ul class="perdida"><li>${plural(S.muebles.length, 'mueble en el plano', 'muebles en el plano')}</li>${conProv ? `<li>${conProv} con proveedor asignado</li>` : ''}${vivos_ ? `<li>${plural(vivos_, 'contrato vivo se cierra', 'contratos vivos se cierran')}</li>` : ''}</ul>
    <p class="t-chico">${vivos_ ? 'Los contratos se cierran y quedan archivados: siguen en la base de datos con su valor y sus fechas, pero dejan de avisar por vencimiento. ' : ''}El tablero pierde los ingresos, la ocupación y los vencimientos de esta sede.</p>
    <label class="campo"><span>Escribe <b>${esc(S.n)}</b> para confirmar:</span><input class="entrada" id="sede-conf" data-r12-conf="${esc(S.n)}" autocomplete="off"></label>`,
    btn('Eliminar sede', { v: 'peligro', ic: 'borrar', attrs: `data-r12="eliminar-sede-ok" data-s="${id}"`, dis: 'Escribe el nombre de la sede para confirmar.' }), t);
}
function prepararSede(S) {
  S.esp = {}; S.muebles.forEach(m => { if (m.lados) m.lados.forEach(l => { const k = m.id + '-' + l; S.esp[k] = { k, cod: m.id + '·' + l, n: m.n + ' · lado ' + l, corto: m.n + ' · ' + l, tipo: m.tipo, m: m.id, lado: l, uso: m.uso }; }); else S.esp[m.id] = { k: m.id, cod: m.id, n: m.n, corto: m.corto || m.n, tipo: m.tipo, m: m.id, uso: m.uso }; });
  ['v', 'p'].forEach(p => { HECHO[S.id + ':' + p] = HECHO[S.id + ':' + p] || []; });
  return S;
}

/* ── C-13 · El buscador también encuentra acciones, con los sinónimos y los nombres viejos ── */
const ACCIONES = [
  ['Renovar un contrato', 'Panel de ventas › Vence en 30 días', 'vender/panel?vista=v30#contratos', 'renovar prorrogar extender vence vencimiento'],
  ['Vender un espacio', 'Antes: «Contratos»', 'venta/1?nuevo=1', 'contratos contrato nuevo arrendar alquilar vender'],
  ['Exportar los contratos', 'Panel de ventas › Exportar CSV', 'vender/panel#contratos', 'excel csv exportar descargar bajar'],
  ['Historial de contratos, con Excel', 'Terminados, cancelados y reemplazados', 'vender/panel/historial', 'historial terminados cancelados reemplazados viejos excel'],
  ['Cargar contratos de una planilla', 'Panel de ventas', 'vender/panel/planilla', 'cargar importar planilla excel masiva'],
  ['Línea de tiempo de la sede', 'Vender › Contratar estas fechas', 'vender/linea', 'linea de tiempo huecos calendario disponibilidad'],
  ['Cuándo se libera cada espacio', 'Vender › Qué y cuándo', 'venta/1', 'cuando se libera libera escalera fecha de inicio'],
  ['Lo que te toca hoy', 'Antes: «Pendientes»', 'vender/panel', 'pendientes para revisar tareas hoy'],
  ['Panel de ventas', 'Antes: «Indicadores» y «Supervisar»', 'vender/panel', 'indicadores supervisar tablero ocupacion'],
  ['Revisar las fotos del armado', 'Antes: «Montajes»', 'vender/panel?m=m1#armado', 'montajes montaje fotos verificar'],
  ['Datos por corregir', 'Panel de ventas', 'vender/panel/corregir', 'corregir desfase no coincide fantasma'],
  ['Planogramas', 'Antes: «Caras»', 'planogramas', 'caras planograma distribucion'],
  ['Diseñar el plano', 'Antes: «Plano de la sede»', 'diseno', 'plano editor 2d plano de la sede'],
  ['Revisar el plano', 'Diseñar el plano › ⋯', 'diseno/revisar', 'revisar codigos repetidos encimados pasillos'],
  ['Ordenar los códigos', 'Diseñar el plano › ⋯', 'diseno/ordenar', 'renumerar ordenar codigos imprimir'],
  ['Tus muebles a medida', 'Antes: «Mis muebles»', 'diseno/medida', 'mis muebles mueble a medida retirar reactivar'],
  ['Tarifas', 'Configuración', '#config/tarifas', 'tarifa precio de lista canon'],
  ['Temporadas', 'Configuración › Tarifas', '#config/tarifas#temporadas', 'temporada navidad escolar'],
  ['Invitar a alguien', 'Configuración › Equipo', '#config/equipo', 'invitar usuario equipo rol'],
  ['Quién puede publicar planogramas', 'Configuración › Equipo', '#config/equipo#pub-tit', 'permiso permisos publicar quien publica'],
  ['Cortar un enlace', 'Configuración › Equipo', '#config/equipo', 'cortar revocar enlace'],
  ['Datos y seguridad', 'Configuración', '#config/datos', 'habeas data datos personales privacidad supresion borrar mis datos'],
  ['Copia de seguridad', 'Configuración › Datos y seguridad', '#config/datos', 'copia respaldo backup zip bitacora'],
  ['Sedes eliminadas', 'Configuración › Ajustes', '#config/ajustes#papelera', 'papelera restaurar sede eliminada'],
  ['Plan y cuenta', 'Configuración', '#config/plan', 'pagar suscripcion factura plan wompi transferencia comprobante'],
  ['Conexiones', 'Configuración', '#config/conexiones', 'api erp siesa integracion llave'],
];
function accionesQue(q) {
  const s = sinTilde(q.trim()); if (s.length < 3) return [];
  const id = RUTA.startsWith('s/') && SD.muebles.length ? SD.id : 'ejemplo';
  return ACCIONES.filter(([t, , , sin]) => sinTilde(t).includes(s) || sin.split(' ').some(w => w.startsWith(s)) || sin.includes(s)).slice(0, 5).map(([t, d, h, sin]) => {
    return { g: 'Acciones', t, d, h: h.startsWith('#') ? h : `#s/${id}/${h}` };
  });
}

/* ── C-12 · Montar sin internet: la marca en la barra y en «Enviadas» ── */
const senalCel = () => SIN_SENAL ? `<span class="senal" role="status">${ic('sinSenal')}Sin conexión</span>` : '';
const senalHoy = () => SIN_SENAL ? `<div class="alerta">${ic('sinSenal')}<div class="crece"><b>Sin señal</b>Puedes seguir: las fotos se guardan en el teléfono y se mandan solas al volver la señal.</div></div>` : '';

/* ── Lo que se dibuja después de pintar (la escalera, los planos chicos de esta ronda) ── */
function dibujarR12() {
  $$a('[data-r12-esc]').forEach(el => dibujarEscalera(el));
  $$a('[data-plano="r12-marca"]').forEach(el => { const ids = (el.dataset.ids || '').split(',').filter(Boolean); el.innerHTML = planoOrto({ ancho: Math.max(200, el.clientWidth), max: 40, porMueble: true, cls: m => ids.includes(m.id) ? 'meta' : '', etiquetas: m => ids.includes(m.id) }); });
  $$a('[data-plano="r12-orden"]').forEach(el => { const L = renumeracion().filter(x => x.antes !== x.despues).map(x => x.antes); el.innerHTML = planoOrto({ ancho: Math.max(200, el.clientWidth), max: 32, porMueble: true, cls: m => L.includes(m.id) ? 'meta' : '', etiquetas: m => L.includes(m.id) }); });
  const b = $('.chat-burbuja'); if (b) document.body.classList.add('con-chat'); else document.body.classList.remove('con-chat');
}

/* ── Los clics y las teclas de esta ronda (antes que los de app.js) ── */
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-r12], [data-r12-esc]'); if (!t) return;
  const d = t.dataset, a = d.r12;
  if (t.getAttribute('aria-disabled') === 'true') return; // lo maneja app.js (aviso con el motivo)
  const listo = () => { ev.preventDefault(); ev.stopImmediatePropagation(); $$a('details.menu-mas[open]').forEach(m => { m.open = false; }); };
  if (t.matches('[data-r12-esc]')) { listo(); const r = t.getBoundingClientRect(), E_ = t._esc; if (!E_) return; moverEscalera(t, Math.round((ev.clientX - r.left - E_.pad) / E_.cw), true); return; }
  if (a === 'entiendo') { history.replaceState(null, '', `${base()}/diseno/ordenar${t.checked ? '?entiendo=1' : ''}`); ruta(); setTimeout(() => { const c = $('[data-r12="entiendo"]'); if (c) c.focus(); }, 0); ev.stopImmediatePropagation(); return; }
  listo();
  if (a === 'chat') dlgChat(t);
  else if (a === 'chat-enviar') { const v = ($('#chat-txt') || {}).value; if (v && v.trim()) CHAT_HILO.push({ de: 'tu', hora: 'hoy, ahora', txt: v.trim() }); cerrarCapa(); aviso('Mensaje enviado a RECABRA.'); }
  else if (a === 'chat-adjuntar') aviso('En el prototipo no se adjunta nada.');
  else if (a === 'atajos') dlgAtajos(t);
  else if (a === 'ordenar-ok') { const n = renumeracion().filter(x => x.antes !== x.despues).length; irA(`${base()}/diseno`); setTimeout(() => aviso(`Se cambiaron ${plural(n, 'código', 'códigos')}. Imprime el informe y cambia los letreros en la tienda.`), 50); }
  else if (a === 'probar') dlgProbar(d.clave, t);
  else if (a === 'probar-ok') { const r = $('input[name="r12-prod"]:checked'); R12.prod = r ? r.value : 'Producto de prueba (ejemplo)'; cerrarCapa(); repintarVisor(d.clave); aviso(`Se puso ${R12.prod} en el mueble. Es solo para mirar.`); }
  else if (a === 'quitar-prod') { R12.prod = null; repintarVisor(d.clave); }
  else if (a === 'modo') { R12.modo = R12.modo === d.modo ? '' : d.modo; R12.parada = Math.max(0, PARADAS.indexOf(datosVisor(d.clave).ks[0])); repintarVisor(d.clave, `[data-r12="modo"][data-modo="${d.modo}"]`); }
  else if (a === 'parada') { R12.parada = (R12.parada + +d.d + PARADAS.length) % PARADAS.length; repintarVisor(d.clave, `[data-r12="parada"][data-d="${d.d}"]`); }
  else if (a === 'lamina') dlgLamina(d.clave, t);
  else if (a === 'lamina-ok') { cerrarCapa(); aviso('Se descargó la lámina en PDF.'); }
  else if (a === 'retirar') dlgRetirar(d.id, t);
  else if (a === 'retirar-ok') { const id = d.id; R12['ret:' + id] = HOY; cerrarCapa(); ruta(); setTimeout(() => aviso('Retiraste el mueble: ya no sale en el catálogo.', () => { R12['ret:' + id] = null; ruta(); }), 30); }
  else if (a === 'reactivar') { R12['ret:' + d.id] = null; ruta(); setTimeout(() => aviso('Reactivaste el mueble: vuelve al catálogo del plano.'), 30); }
  else if (a === 'archivo-borrar') { const L = ARCHIVOS[SD.id + ':' + d.k], x = L[+d.i];
    dlgSimple(`¿Eliminar «${esc(x.n)}»?`, `<p>Se quita de la ficha de la ${esc(E(d.k).n)} para todos y se borra. No se deshace: si lo necesitas otra vez, súbelo de nuevo.</p>`, btn('Eliminar', { v: 'peligro', ic: 'borrar', attrs: `data-r12="archivo-borrar-ok" data-k="${d.k}" data-i="${d.i}"` }), t); }
  else if (a === 'archivo-borrar-ok') { const L = ARCHIVOS[SD.id + ':' + d.k], i = +d.i, x = L[i]; L.splice(i, 1); HECHO[SD.id + ':v'].unshift({ id: 'ar' + Date.now(), t: `Eliminaste el archivo «${x.n}» de la ${E(d.k).n}`, hora: 'ahora', fin: 1 }); cerrarCapa(); ruta(); setTimeout(() => aviso(`Eliminaste ${x.n}. No se deshace.`), 30); }
  else if (a === 'retirar-plan') dlgRetirarPlan(d.k, t);
  else if (a === 'retirar-plan-ok') { const i = SD.plan.findIndex(p => p.k === d.k), P = SD.plan[i]; SD.plan.splice(i, 1); cerrarCapa(); irA(`${base()}/planogramas/${d.k}`); setTimeout(() => aviso('Se retiró el planograma publicado: la cara queda sin planograma publicado.', () => { SD.plan.splice(i, 0, P); ruta(); }), 60); }
  else if (a === 'ap-tab') { const c = t.closest('.dialogo-cuerpo'); c.innerHTML = agregarProdCuerpo(d.tab); const n = $(`#ap-${d.tab}`); if (n) n.focus(); }
  else if (a === 'tem-ok' || a === 'tem-sug') { const T = TEMPORADAS.find(x => x.id === d.id), antes = { ...T };
    if (a === 'tem-sug') { [T.d, T.h] = T.sug; T.vende = true; } else { T.d = $('#tem-d').value || T.d; T.h = $('#tem-h').value || T.h; T.vende = $('#tem-v').checked; }
    ATAJOS[T.n] = () => T.h; irA('#config/tarifas#temporadas'); setTimeout(() => aviso(`Guardaste ${T.n}: del ${f(T.d)} al ${f(T.h)}.`, () => { Object.assign(T, antes); ATAJOS[T.n] = () => T.h; ruta(); }), 60); }
  else if (a === 'nombre-ok') { const tt = d.t, antes = NOMBRES_MUEBLE[tt], v = $('#nm-in').value.trim(); if (v) NOMBRES_MUEBLE[tt] = v; else delete NOMBRES_MUEBLE[tt]; irA('#config/ajustes#nombres'); setTimeout(() => aviso(`Guardaste cómo le dicen a ${TIPO[tt].n}.`, () => { if (antes) NOMBRES_MUEBLE[tt] = antes; else delete NOMBRES_MUEBLE[tt]; ruta(); }), 60); }
  else if (a === 'restaurar') { const x = PAPELERA.splice(+d.i, 1)[0]; const S = x.S || prepararSede({ id: x.id, n: x.n, monta: null, W: 13, H: 9.6, muebles: JSON.parse(JSON.stringify(sede('centro').muebles)), con: [], mon: [], plan: [], avisos: [], rinde: [], corregir: [] }); SEDES.push(S); ruta(); setTimeout(() => aviso(`Restauraste ${S.n}: vuelve a Tus sedes con su plano.`), 30); }
  else if (a === 'renombrar') dlgRenombrar(d.s, t);
  else if (a === 'renombrar-ok') { const S = sede(d.s), antes = S.n, v = $('#sede-n').value.trim(); if (!v) { aviso('Escribe un nombre.'); return; } S.n = v; cerrarCapa(); ruta(); setTimeout(() => aviso(`La sede ahora se llama ${v}.`, () => { S.n = antes; ruta(); }), 30); }
  else if (a === 'eliminar-sede') dlgEliminarSede(d.s, t);
  else if (a === 'eliminar-sede-ok') { const i = SEDES.findIndex(S => S.id === d.s), S = SEDES[i]; SEDES.splice(i, 1); PAPELERA.unshift({ S, id: S.id, n: S.n, el: HOY, por: ROL === 'equipo' ? 'Andrés (ejemplo)' : 'Dueña (ejemplo)', muebles: S.muebles.length, contratos: S.con.filter(c => !c.cancelado && c.h >= HOY).length }); cerrarCapa(); irA('#inicio'); setTimeout(() => aviso(`Eliminaste ${S.n}. Queda 30 días en Sedes eliminadas.`, () => { SEDES.splice(i, 0, S); PAPELERA.splice(PAPELERA.findIndex(x => x.S === S), 1); ruta(); }), 60); }
});
function repintarVisor(clave, foco) {
  const v = $('#capas .visor') || $('.pagina-visor'); if (!v) return;
  const h = v.querySelector('.visor-herr'); if (h) { const div = document.createElement('div'); div.innerHTML = visorHerr(clave); const nota = v.querySelector('.visor-nota'); if (nota) nota.remove(); h.replaceWith(...div.childNodes); }
  pintarEscena(v.querySelector('[data-escena]'));
  const n = foco && v.querySelector(foco); if (n) n.focus();
}
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset && t.dataset.r12Conf != null) { const b = $('[data-r12="eliminar-sede-ok"]'), ok = t.value.trim() === t.dataset.r12Conf; if (b) { b.setAttribute('aria-disabled', ok ? 'false' : 'true'); if (ok) b.removeAttribute('data-motivo'); else b.dataset.motivo = 'Escribe el nombre de la sede para confirmar.'; } }
  if (t.dataset && t.dataset.r12Apodo) { APODO[SD.id + ':' + t.dataset.r12Apodo] = t.value; }
});
document.addEventListener('mousemove', ev => { const el = ev.target.closest && ev.target.closest('[data-r12-esc]'); if (!el || !el._esc) return; const r = el.getBoundingClientRect(), i = Math.round((ev.clientX - r.left - el._esc.pad) / el._esc.cw); if (i !== R12.cur && i >= 0 && i <= ESC_DIAS) moverEscalera(el, i, false); });
document.addEventListener('keydown', ev => {
  const t = ev.target;
  if (t.dataset && t.dataset.r12Esc && ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '].includes(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); const i = curEsc();
    if (ev.key === 'Enter' || ev.key === ' ') moverEscalera(t, i, true); else moverEscalera(t, ev.key === 'Home' ? 0 : ev.key === 'End' ? ESC_DIAS : i + (ev.key === 'ArrowRight' ? 1 : -1) * (ev.shiftKey ? 7 : 1), false); return; }
  if (t.getAttribute && t.getAttribute('role') === 'tab' && t.dataset.r12 === 'ap-tab' && ['ArrowLeft', 'ArrowRight'].includes(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); const o = t.dataset.tab === 'erp' ? 'mano' : 'erp'; const c = t.closest('.dialogo-cuerpo'); c.innerHTML = agregarProdCuerpo(o); $(`#ap-${o}`).focus(); return; }
  if (ev.key === 'Escape' && PAGINAS_R12.includes(SCREEN) && !$('#capas > *') && !$('.globo') && !$('details.menu-mas[open]') && !$('#ayuda-capa').innerHTML) { const v = $('main .volver'); if (v) { ev.preventDefault(); ev.stopImmediatePropagation(); irA(v.getAttribute('href')); } return; }
  // Atajos de Diseñar el plano (C-3): fuera de los campos
  if (SCREEN === 'diseno' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !$('#capas > *')) {
    const k = ev.key.toLowerCase(), clic = s => { const b = $(s); if (b) { ev.preventDefault(); ev.stopImmediatePropagation(); b.click(); return true; } return false; };
    if (ev.key === '?') { ev.preventDefault(); ev.stopImmediatePropagation(); dlgAtajos(t); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'z') { clic('[data-deshacer-plano]'); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'd') { clic('[data-duplicar]'); return; }
    if (!ev.ctrlKey && !ev.metaKey && k === 'r') { clic('[data-rotar]'); return; }
    if (ev.key === 'Delete') { clic('[data-eliminar]'); return; }
  }
});


/* =====================================================================
   18. RONDA 13: en Vender, la barra lateral no es más alta que el plano. En el paso 1, la barra trae
   solo lo que decide (fechas y «Libres en tus fechas» en la forma compacta de Vender por tipo); la escalera
   y lo demás van debajo del plano (vistas1.js › pVenta, `abajo`).
   ===================================================================== */
/* (ronda 14) La forma compacta de la barra se reemplazó: Vender y el paso 1 son una sola pantalla (vistas7.js). */
