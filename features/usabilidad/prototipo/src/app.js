/* =====================================================================
   15. EL ENRUTADOR, LAS CAPAS Y EL TECLADO
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s), $$a = (s, r = document) => [...r.querySelectorAll(s)];
let RUTA_ANT = null, SCREEN = '', ORIGEN = null; // ORIGEN: el enlace del panel que abrió una página de adentro (vuelve ahí el foco)
function leerHash() {
  const [raw, ancla] = decodeURIComponent(location.hash.slice(1) || 'mapa').split('#');
  const [path, qs] = raw.split('?');
  return { path, q: new URLSearchParams(qs || ''), ancla };
}
function ruta(opts = {}) {
  const { path, q, ancla } = leerHash();
  // Las direcciones de antes (ronda 10: ?contrato= y ?planilla= sobre el panel) llevan a las páginas nuevas
  if (/^s\/[^/]+\/vender\/panel$/.test(path) && (q.get('contrato') || q.get('planilla'))) { const n = path + (q.get('contrato') ? '/contrato/' + q.get('contrato') : '/planilla'); q.delete('contrato'); q.delete('planilla'); history.replaceState(null, '', '#' + n + (q.toString() ? '?' + q : '')); return ruta(opts); }
  if (q.get('como')) ROL = { admin: 'admin', equipo: 'equipo', monta: 'monta', prov: 'prov' }[q.get('como')] || ROL;
  rutaR12Antes(q);
  if (q.get('cuenta')) CUENTA.estado = { aldia: 'al_dia', pendiente: 'gracia', lectura: 'solo_lectura', suspendida: 'suspendida' }[q.get('cuenta')] || CUENTA.estado;
  const p = path.split('/'); RUTA = path; SD = SEDES[0];
  if (V.edita && !(p[0] === 's' && p[2] === 'venta')) V = nuevo(); // salir de «Editar» sin guardar no deja nada a medias
  if (p[0] === 'inicio' && q.get('bienvenida') === '1') BIENVENIDA = true; // recién registrado: la Configuración inicial propone el primer contrato
  let html, id;
  const admin = (fn, sid) => { if (ROL === 'monta') { id = 'monta-no'; return pNoPuede(); } if (ROL === 'prov') { id = 'prov-no'; return pNoPuede(); } id = sid; return fn(); };
  if (p[0] === 'mapa') { id = 'mapa'; html = pMapa(); }
  else if (p[0] === 'ingresar') { id = p[1] === 'registro' ? 'registro' : 'ingresar'; html = p[1] === 'registro' ? pRegistro(q) : pIngresar(q); }
  else if (p[0] === 't') { ROL = 'monta'; ({ id, html } = pEnlace(p[1], p[2])); }
  else if (p[0] === 'inicio') html = admin(pInicio, 'inicio');
  else if (p[0] === 'config') html = admin(() => pConfig(p[1], q), 'config-' + (p[1] || 'tarifas'));
  else if (p[0] === 's' && sede(p[1])) {
    SD = sede(p[1]); SEDE_ANT = SD.id; const c = p[2], a = p[3], b = p[4];
    const h12 = rutaR12(p, q, admin); // ronda 12: páginas nuevas (vistas6.js)
    if (h12 != null) html = h12;
    else if (c === 'vender' && a === 'panel' && b === 'contrato') html = admin(() => pContrato(p[5], q), 'contrato');
    else if (c === 'vender' && a === 'panel' && b === 'planilla') html = admin(() => pPlanilla(q), 'planilla');
    else if (c === 'vender' && a === 'panel' && b === 'corregir') html = admin(() => pCorregir('v'), 'corregir');
    else if (c === 'vender' && a === 'panel') html = admin(() => pPanelV(q), 'panelv');
    else if (c === 'vender' && a === 'negociacion' && SD.rinde.length) html = admin(pNegociacion, 'negociacion');
    else if (c === 'vender' && (!a || E(a))) html = admin(() => q.get('f') === 'vencen' ? pVender(a || null, q) : pVentaUno(q, a || null), 'vender'); // ronda 14: Vender es el paso 1
    else if (c === 'venta' && ['1', '2', '3', '4', 'listo'].includes(a)) { if (a === '2' && q.get('falta')) V.falta = true; html = admin(() => pVenta(a, q), a === 'listo' ? 'ventalisto' : 'venta' + a); }
    else if (c === 'planogramas' && a === 'panel' && b === 'corregir') html = admin(() => pCorregir('p'), 'corregirp');
    else if (c === 'planogramas' && a === 'panel') html = admin(() => pPanelP(q), 'panelp');
    else if (c === 'planogramas' && a === 'nuevo') html = admin(() => pNuevoPlan(q), 'nuevoplan');
    else if (c === 'planogramas' && (!a || E(a))) html = admin(() => pPlan(a, b, q), b === 'sugerir' ? 'sugerir' : b === 'borrador' ? 'borrador' : 'plan');
    else if (c === 'diseno') html = admin(() => pDiseno(a, q), a === 'nuevo' ? 'diseno-medida' : SD.muebles.length || q.get('copia') || q.get('empezar') ? 'diseno' : 'diseno-vacio');
  }
  else if (p[0] === 'mostrar' && sede(p[1])) { SD = sede(p[1]); if (ROL === 'monta') { id = 'monta-no'; html = pNoPuede(); } else if ((p[2] === 'galletas' && SD.id === 'ejemplo') || p[2] === 'borrador' || ((p[2] || '').startsWith('esp-') && E(p[2].slice(4)))) { id = 'mostrar'; html = ROL === 'prov' ? pMostrarProv(p[2]) : `<div class="visor pagina-visor">${visorHTML(p[2], { h1: true, acc: btn('Volver a Vender', { href: `#s/${SD.id}/vender${(p[2] || '').startsWith('esp-') ? '/' + p[2].slice(4) : ''}`, ic: 'volver', tam: 'chico', attrs: 'data-volver-visor="1"' }) })}</div>`; } }
  else if (p[0] === 'lamina' && p[1] === 'ejemplo' && p[2] === 'galletas') { if (ROL === 'monta') { id = 'monta-no'; html = pNoPuede(); } else { id = 'lamina'; html = pLamina(); } }
  else if (p[0] === 'monta') {
    ROL = 'monta';
    if (!p[1]) { id = 'monta'; html = pMonta(); }
    else if (p[1] === 'enviadas') { id = 'monta-enviadas'; html = pMontaEnviadas(); }
    else if (p[1] === 'aviso') { id = 'monta-aviso'; html = pMontaAviso(p[2] === 'enviado'); if (p[2]) id = 'monta-aviso-enviado'; }
    else if (p[1] === 'no') { id = 'monta-no'; html = pNoPuede(); }
    else if (p[2] === 'no-se-pudo' && tareas().find(t => t.id === p[1])) { id = 'monta-nosepudo'; html = pNoSePudo(p[1], false); }
    else if (p[2] === 'avisado') { id = 'monta-avisado'; html = pNoSePudo(p[1], true); }
    else if (p[2] === 'enviada' || tareas().find(t => t.id === p[1])) { id = p[2] === 'enviada' ? 'monta-enviada' : 'monta-tarea'; html = pMontaTarea(p[1], p[2] === 'enviada'); }
  }
  if (html && CUENTA.estado === 'suspendida' && ['admin', 'equipo'].includes(ROL) && !['mapa', 'ingresar', 'registro', 'config-plan'].includes(id)) { id = 'suspendida'; html = pSuspendida(); }
  if (!html) { id = 'nf'; html = marco(cab('Esta pantalla no existe', 'El enlace está mal escrito o la pantalla se movió.', btn('Ir a tus sedes', { href: '#inicio', v: 'pri' }))); }
  // Antes de pintar: recordar el foco si es la misma ruta
  const misma = RUTA_ANT === path;
  const act = document.activeElement, idFoco = misma && act && act.id ? act.id : null, selFoco = misma && act && !act.id ? llaveFoco(act) : null;
  const caret = act && act.selectionStart != null ? act.selectionStart : null;
  $('#capas').innerHTML = ''; $('#ayuda-capa').innerHTML = '';
  document.getElementById('app').innerHTML = html;
  document.body.dataset.screen = id; document.body.dataset.rol = ROL; SCREEN = id;
  document.title = tituloDe(id);
  protoBarra(id);
  if (q.get('politica') && ['admin', 'equipo'].includes(ROL) && !$('#capas').innerHTML) $('#capas').innerHTML = dialogoPolitica(q.get('politica'));
  dibujar();
  // Foco: misma ruta → donde estaba; ruta nueva → el título (o el ancla)
  const capaNueva = $('#capas [role="dialog"]');
  if (capaNueva) { const h = capaNueva.querySelector('h2'); (h || capaNueva).focus(); }
  else if (misma && (idFoco || selFoco) && !(idFoco ? document.getElementById(idFoco) : buscarFoco(selFoco))) { const h = $('#tv-tit') || $('main h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  else if (misma && (idFoco || selFoco)) { const el = idFoco ? document.getElementById(idFoco) : buscarFoco(selFoco); if (el) { el.focus({ preventScroll: true }); if (caret != null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch (e) {} } }
  else if (!misma) {
    const capa = $('#capas [role="dialog"]');
    if (capa) { const h = capa.querySelector('h2'); (h || capa).focus(); }
    else {
      const el = ancla && document.getElementById(ancla);
      const vuelta = ['panelv', 'panelp'].includes(id) && ORIGEN && RUTA_ANT && /\/panel\/(contrato|planilla|corregir)/.test(RUTA_ANT) ? ($$a(`a[href="${ORIGEN.href}"]`)[ORIGEN.i] || $$a(`a[href="${ORIGEN.href}"]`)[0]) : null;
      const ver = q.get('ver') && document.getElementById('ver-' + q.get('ver'));
      if (vuelta) { ORIGEN = null; vuelta.focus({ preventScroll: true }); vuelta.scrollIntoView({ block: 'center' }); }
      else if (ver) { const h = $('main h1'); if (h) h.focus({ preventScroll: true }); ver.scrollIntoView({ block: 'start' }); }
      else if (el) { el.scrollIntoView({ block: 'start' }); const h = el.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
      else if (id === 'inicio' && SEDE_ANT && $(`[data-entrar="${SEDE_ANT}"]`)) { const l = $(`[data-entrar="${SEDE_ANT}"]`); window.scrollTo(0, 0); l.focus({ preventScroll: true }); l.closest('.sede-fila').scrollIntoView({ block: 'nearest' }); }
      else if (RUTA_ANT !== null) { window.scrollTo(0, 0); const h = $('main h1') || $('main'); if (h) h.focus({ preventScroll: true }); }
    }
  }
  RUTA_ANT = path;
  // «Buscar en todas las sedes» desde una sede: vuelve a Tus sedes y abre el buscador con lo escrito
  if (id === 'inicio' && q.get('buscar')) { const txt = q.get('buscar'); q.delete('buscar'); history.replaceState(null, '', '#inicio' + (q.toString() ? '?' + q : '')); abrirBuscar($('.buscador')); const i = $('#bus-in'); if (i) { i.value = txt; BUS.q = txt; pintarBuscar(); i.focus(); } }
}
function llaveFoco(el) {
  if (el === document.body || el.id === 'contenido') return null;
  for (const a of el.getAttributeNames()) if (a.startsWith('data-') && !['data-d', 'data-qs'].includes(a)) return { sel: `[${a}="${CSS.escape(el.getAttribute(a))}"]` + (el.dataset.d ? `[data-d="${el.dataset.d}"]` : '') };
  return { tag: el.tagName, cls: el.className, txt: (el.textContent || '').trim().replace(/\s*\d+$/, '') };
}
function buscarFoco(k) {
  if (k.sel) return $(k.sel);
  return $$a(k.tag).find(e => e.className === k.cls && (e.textContent || '').trim().replace(/\s*\d+$/, '') === k.txt) || null;
}
const TITULOS = { contrato: 'Ficha del contrato', planilla: 'Cargar una planilla', corregir: 'Datos por corregir', corregirp: 'Datos por corregir', ingresar: 'Ingresar', registro: 'Registrar un supermercado', enlace: 'Tu tarea', 'enlace-no': 'Enlace sin efecto', 'monta-nosepudo': 'No se pudo', 'monta-avisado': 'Aviso enviado', suspendida: 'Cuenta suspendida', nuevoplan: 'Nuevo planograma', mapa: 'Mapa del prototipo', inicio: 'Tus sedes', vender: 'Vender espacios', venta1: 'Vender: qué y cuándo', venta2: 'Vender: para quién y a qué precio', venta3: 'Vender: mostrárselo', venta4: 'Vender: cerrar', ventalisto: 'Venta lista', panelv: 'Panel de ventas', negociacion: 'Propuesta', lamina: 'Lámina del proveedor', plan: 'Planogramas', sugerir: 'Sugerir el reparto', borrador: 'Borrador del planograma', panelp: 'Panel de planogramas', diseno: 'Diseñar el plano', 'diseno-vacio': 'Diseñar el plano', 'diseno-medida': 'Mueble a medida', mostrar: 'Tu espacio en 3D', monta: 'Hoy', 'monta-tarea': 'Una tarea', 'monta-enviada': 'Foto enviada', 'monta-aviso': 'Avisar', 'monta-aviso-enviado': 'Aviso enviado', 'monta-enviadas': 'Enviadas', 'monta-no': 'Sin acceso', 'prov-no': 'Sin acceso', nf: 'No existe' };
const tituloDe = id => (TITULOS[id] || (id.startsWith('config') ? 'Configuración' : 'RECABRA')) + ', RECABRA';
function protoBarra(id) {
  const r = id === 'mapa' ? '' : ROL;
  $('#proto').innerHTML = `<span>Prototipo 3 de RECABRA. Ver como:</span>${[['admin', 'Dueña', '#inicio?como=admin'], ['equipo', 'Administración', '#inicio?como=equipo'], ['monta', 'Quien monta', '#monta'], ['prov', 'Proveedor', '#mostrar/ejemplo/galletas?como=prov']].map(([k, t, h]) => `<a href="${h}" ${r === k ? 'aria-current="true"' : ''}>${t}</a>`).join('')}<a href="#mapa" ${id === 'mapa' ? 'aria-current="true"' : ''}>Mapa</a>`;
}

/* ── Dibujar lo que depende del ancho real ───────────────────────────── */
function dibujar() {
  $$a('[data-plano]').forEach(el => {
    const t = el.dataset.plano, w = Math.max(200, el.clientWidth);
    if (t === 'vender') {
      const sel = el.dataset.sel, tipo = el.dataset.tipo, solo = el.dataset.solo === '1', fil = el.dataset.filtro, mk = solo || fil === 'vencen' || tipo ? null : marcasV();
      const vence = k => { const s = estado(k); return s.e === 'vendido' && dias(HOY, s.c.h) <= 30; };
      const L = eleccion(), elegido = k => L.includes(k);
      el.innerHTML = planoIso({ ancho: w, est: k => elegido(k) ? 'elegido' : estado(k).e, sel: elegido, marcas: mk, accion: 'pz',
        apagar: tipo ? (k => !elegido(k) && (E(k).tipo !== tipo || (solo && !disponible(k)))) : solo ? (k => !disponible(k)) : fil === 'vencen' ? (k => !vence(k)) : null,
        realce: tipo ? (k => (E(k).tipo === tipo && disponible(k) && !elegido(k)) || (k === sel && !disponible(k))) : fil === 'vencen' ? vence : (k => k === sel && !disponible(k)), rot2: fil === 'vencen' ? (k => { if (!vence(k)) return estadoCorto(k); const n = dias(HOY, estado(k).c.h); return `Vence ${enDias(n)}, el ${f(estado(k).c.h)}`; }) : null });
    } else if (t === 'venta') {
      const paso = el.dataset.paso, listo = paso === 'listo' && V.hecho;
      const tipoF = el.dataset.tipo, soloV = V.solo || PRESENTAR; // ronda 14: el tipo elegido arriba ilumina el plano; presentar muestra solo lo libre
      el.innerHTML = planoIso({ ancho: w, est: k => V.esp.includes(k) && !listo ? 'elegido' : estado(k, V.d, V.h).e, sel: k => V.esp.includes(k) && !listo, realce: listo ? (k => V.esp.includes(k)) : null, accion: paso === '1' ? 'pick' : null,
        apagar: soloV || tipoF ? (k => !V.esp.includes(k) && ((soloV && !['libre', 'unaparte'].includes(estado(k, V.d, V.h).e)) || (tipoF && E(k).tipo !== tipoF))) : null,
        rot2: k => { if (V.esp.includes(k) && !listo) return 'Elegido'; if (listo && V.esp.includes(k)) return V.hecho.tipo === 'apartado' ? 'Apartado hoy' : 'Vendido hoy'; const s = estado(k, V.d, V.h); return s.e === 'libre' ? 'Libre en tus fechas' : s.e === 'unaparte' ? (s.desde ? 'Libre desde el ' + f(s.desde) : 'Libre hasta el ' + f(s.hasta)) : s.e === 'enparte' ? `Queda el ${s.libre} % libre` : s.e === 'apartado' ? `Apartado hasta el ${f(s.c.suelta)}` : 'Se libera el ' + f(liberaDesde(k, V.d)); } });
    } else if (t === 'nuevoplan') {
      const tipo = el.dataset.tipo, cara = el.dataset.elegida, P_ = k => SD.plan.find(p => p.k === k);
      el.innerHTML = planoIso({ ancho: w, uso: 'planograma', accion: 'nplan', est: k => k === cara ? 'elegido' : P_(k) ? 'conplan' : 'sinplan', sel: k => k === cara,
        nomEst: k => P_(k) ? `Con planograma, versión ${P_(k).v}` : 'Sin planograma', rot2: k => k === cara ? 'Elegida' : P_(k) ? `Ya tiene, versión ${P_(k).v}` : 'Sin planograma',
        apagar: tipo ? (k => E(k).tipo !== tipo) : null, realce: tipo ? (k => E(k).tipo === tipo && !P_(k) && k !== cara) : null });
    } else if (t === 'diseno') {
      const S0 = SD; if (!SD.muebles.length && el.dataset.copia === '1') { SD = SEDES[0]; }
      const sel = el.dataset.sel, tipo = el.dataset.tipo;
      el.innerHTML = planoOrto({ ancho: w * DZOOM, max: 64 * DZOOM, porMueble: true, rejilla: true, etiquetas: true, sel: id => id === sel, accion: 'dsel', cls: tipo ? (m => m.tipo === tipo ? 'meta' : '') : null, hit: innerWidth < 768 ? 44 : 24 });
      el.parentElement.classList.toggle('desborda', DZOOM > 1);
      SD = S0;
    } else if (t === 'mini') {
      const meta = el.dataset.meta, acc = el.dataset.accion === '1', lleva = m => m.uso === 'planograma' || m.plan2;
      const cel = innerWidth < 768;
      el.innerHTML = planoOrto({ ancho: w, max: cel && acc ? 15 : 24, min: acc ? 10 : 18, porMueble: true, cls: m => m.id === meta ? 'meta' : acc && lleva(m) ? 'con-plan' : '', etiquetas: m => m.id === meta, accion: acc ? 'mcara' : null, accionSi: lleva, hit: acc ? (cel ? 44 : 24) : 0 });
    } else if (t === 'ruta') {
      const k = el.dataset.meta, cam = CAMINO[SD.id + ':' + k], mid = E(k).m;
      el.innerHTML = planoOrto({ ancho: w, max: 40, porMueble: true, cls: m => m.id === mid ? 'meta' : '', etiquetas: m => m.id === mid, camino: cam && cam.pts });
    }
  });
  $$a('[data-escena]').forEach(el => pintarEscena(el));
  dibujarR12(); dibujarR14();
}
function pintarEscena(el) {
  const D = datosVisor(el.dataset.escena);
  if (escenaR12(el, D)) return; // ronda 12: antes y después, recorrer
  const rr = el.getBoundingClientRect(); el.innerHTML = capaR12(escena3D(D.ks, D.parte, TOMA, rr.width && rr.height ? rr.width / rr.height : null), D);
  const ps = $$a('.visor-espacio, .pz-elegido .tapa', el); if (!ps.length) return;
  const r0 = el.getBoundingClientRect(); let x1 = 1e9, x2 = -1e9, y1 = 1e9;
  ps.forEach(p => { const r = p.getBoundingClientRect(); x1 = Math.min(x1, r.left); x2 = Math.max(x2, r.right); y1 = Math.min(y1, r.top); });
  const tag = document.createElement('div'); tag.className = 'visor-etiqueta'; tag.textContent = 'Tu espacio'; tag.setAttribute('aria-hidden', 'true');
  el.appendChild(tag);
  const w = tag.offsetWidth, h = tag.offsetHeight;
  tag.style.left = Math.max(8, Math.min(r0.width - w - 8, (x1 + x2) / 2 - r0.left - w / 2)) + 'px';
  tag.style.top = Math.max(8, y1 - r0.top - h - 12) + 'px';
}
let _rz; window.addEventListener('resize', () => { clearTimeout(_rz); _rz = setTimeout(dibujar, 150); });

/* ── Capas: visor, buscador, ayuda, diálogos ─────────────────────────── */
let DISPARADOR = [];
function abrirCapa(html, disparador) {
  const d = document.createElement('div'); d.innerHTML = html; const capa = d.firstElementChild;
  $('#capas').appendChild(capa); DISPARADOR.push(disparador || document.activeElement);
  const f = capa.querySelector('[autofocus], h2[tabindex], [role="dialog"] h2') || capa.querySelector('button, a, input');
  if (f) { if (f.tagName === 'H2') f.tabIndex = -1; f.focus(); }
  return capa;
}
function cerrarCapa() {
  const capas = $$a('#capas > *'); const top = capas.at(-1);
  if (!top) return false;
  if (top.dataset.capa === 'politica') { const { path, q } = leerHash(); q.delete('politica'); const s = q.toString(); top.remove(); history.replaceState(null, '', '#' + path + (s ? '?' + s : '')); const h = $('main h1'); if (h) h.focus(); return true; }
  top.remove(); const t = DISPARADOR.pop(); if (t && document.contains(t)) t.focus(); return true;
}
function abrirVisor(clave, trig) {
  R12.modo = '';
  const volver = SCREEN.startsWith('venta') ? 'Volver a la venta' : 'Volver';
  const capa = abrirCapa(`<div class="visor" role="dialog" aria-modal="true" aria-labelledby="visor-tit" data-capa="visor">${visorHTML(clave, { acc: btn(volver, { ic: 'volver', tam: 'chico', attrs: 'data-cerrar-capa="1"' }) }).replace('<h2 tabindex="-1"', '<h2 id="visor-tit" tabindex="-1"')}</div>`, trig);
  pintarEscena(capa.querySelector('[data-escena]'));
}
function abrirAyuda(k, trig) {
  if ($('#ayuda-capa').innerHTML) { cerrarAyuda(); return; }
  const A = AYUDA[k] || AYUDA.otro;
  $('#ayuda-capa').innerHTML = `<div class="ayuda" role="dialog" aria-modal="false" aria-labelledby="ayuda-tit"><div class="fila"><h2 id="ayuda-tit" tabindex="-1" class="crece">Ayuda: ${A.t}</h2>${btn('Cerrar la ayuda', { v: 'fantasma', tam: 'chico', solo: true, ic: 'cerrar', attrs: 'data-cerrar-ayuda="1"' })}</div><ol>${A.p.map(x => `<li>${x}</li>`).join('')}</ol>
   <details class="plegado"><summary>${ic('der')}Palabras de RECABRA</summary><div class="plegado-cuerpo"><dl class="pila-2 t-chico">${GLOSARIO.map(([t, d]) => `<div><dt class="semi">${t}</dt><dd class="c2">${d}</dd></div>`).join('')}</dl></div></details>
   <p class="t-chico c2">Atajo: Ctrl K para buscar. Esc cierra esta ayuda.</p></div>`;
  DISPARADOR.push(trig); $('#ayuda-tit').focus();
}
function cerrarAyuda() { $('#ayuda-capa').innerHTML = ''; const t = DISPARADOR.pop(); if (t && document.contains(t)) t.focus(); }
function dialogo(titulo, cuerpo, pie, trig) {
  return abrirCapa(`<div class="velo" data-capa="dialogo"><div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="dlg-tit"><div class="dialogo-cab"><h2 id="dlg-tit" class="crece" tabindex="-1">${titulo}</h2>${btn('Cerrar', { v: 'fantasma', tam: 'chico', solo: true, ic: 'cerrar', attrs: 'data-cerrar-capa="1"' })}</div><div class="dialogo-cuerpo">${cuerpo}</div><div class="dialogo-pie">${pie}</div></div></div>`, trig);
}

/* ── El buscador (Ctrl K) ────────────────────────────────────────────── */
function indice() {
  const L = [];
  const S0 = SD;
  const enSede = RUTA.startsWith('s/');
  SEDES.filter(S => S.muebles.length && (!enSede || S === S0)).forEach(S => { SD = S;
    Object.values(S.esp).forEach(e => L.push({ g: 'Espacios', t: e.n, d: `${S.n}, ${e.uso === 'venta' ? NOMBRE_EST[estado(e.k).e].toLowerCase() : 'lleva planograma'}`, cod: e.cod, h: e.uso === 'venta' ? `#s/${S.id}/vender/${e.k}` : `#s/${S.id}/planogramas/${e.k}` }));
    S.con.filter(c => etapaV(c)).forEach(c => L.push({ g: 'Contratos', t: `${PROV[c.p]} en la ${S.esp[c.k].n}`, d: `${S.n}, ${NOMBRE_EV[etapaV(c)].toLowerCase()}, hasta el ${f(c.h)}`, h: `#s/${S.id}/vender/panel/contrato/${c.id}` }));
    S.plan.forEach(p => L.push({ g: 'Planogramas', t: S.esp[p.k].n, d: `${S.n}, ${NOMBRE_EP[p.etapa].toLowerCase()}, ${p.prods.map(x => sinEj(x.p)).join(', ')}`, h: `#s/${S.id}/planogramas/${p.k}` }));
  });
  SD = S0;
  Object.values(PROV).forEach(p => L.push({ g: 'Proveedores', t: p, d: 'Sus contratos en el Panel de ventas', h: `#s/ejemplo/vender/panel?q=${encodeURIComponent(sinEj(p))}#contratos` }));
  return L;
}
/* En una sede, el buscador busca solo en ella: cambiar de sede es volver a Tus sedes */
const atajosBuscar = () => { const enSede = RUTA.startsWith('s/') && SD.muebles.length, id = enSede ? SD.id : 'ejemplo', n = enSede ? SD.n : 'EJEMPLO'; return ATAJOS_BUSCAR.map(x => ({ ...x, d: x.d.replace('EJEMPLO', n), h: x.h.replace('#s/ejemplo/', `#s/${id}/`) })); };
const ATAJOS_BUSCAR = [{ g: 'Para empezar', t: 'Vender un espacio', d: 'EJEMPLO', h: '#s/ejemplo/venta/1?nuevo=1' }, { g: 'Para empezar', t: 'Lo que vence en los próximos 7 días', d: 'EJEMPLO, Panel de ventas', h: '#s/ejemplo/vender/panel?vista=v7#contratos' }, { g: 'Para empezar', t: 'Fotos por revisar', d: 'EJEMPLO, Panel de ventas', h: '#s/ejemplo/vender/panel?m=m1#armado' }, { g: 'Para empezar', t: 'Diseñar el plano', d: 'EJEMPLO', h: '#s/ejemplo/diseno' }];
let BUS = { q: '', i: 0, res: [] };
function abrirBuscar(trig) {
  if ($('#capas [data-capa="buscar"]')) return;
  BUS = { q: '', i: 0, res: atajosBuscar() };
  abrirCapa(`<div class="velo" data-capa="buscar"><div class="paleta" role="dialog" aria-modal="true" aria-label="Buscar"><div class="paleta-entrada">${ic('buscar', 20)}<input id="bus-in" role="combobox" aria-expanded="true" aria-controls="bus-lista" aria-autocomplete="list" aria-label="Buscar espacio, proveedor, contrato o planograma" placeholder="Buscar espacio, proveedor, contrato o planograma…" autocomplete="off" spellcheck="false" autofocus><span class="tecla">Esc</span></div><div class="paleta-res" id="bus-lista" role="listbox" aria-label="Resultados"></div><div class="paleta-pie"><span>↑ ↓ para moverte</span><span>Enter para abrir</span><span>Esc para cerrar</span></div></div></div>`, trig);
  pintarBuscar();
}
function pintarBuscar() {
  const q = BUS.q.trim().toLowerCase();
  const G = ['Espacios', 'Proveedores', 'Contratos', 'Planogramas'];
  const enSede = RUTA.startsWith('s/');
  BUS.res = q ? accionesQue(BUS.q).concat(indice().filter(x => (x.t + ' ' + x.d + ' ' + (x.cod || '')).toLowerCase().includes(q)).sort((a, b) => G.indexOf(a.g) - G.indexOf(b.g))).slice(0, 12) : atajosBuscar();
  if (q && enSede) BUS.res.push({ g: 'Otras sedes', t: `Buscar «${BUS.q.trim()}» en todas las sedes`, d: 'Vuelve a Tus sedes y busca ahí', h: `#inicio?buscar=${encodeURIComponent(BUS.q.trim())}` });
  BUS.i = Math.min(BUS.i, Math.max(0, BUS.res.length - 1));
  let g = '', h = '';
  BUS.res.forEach((x, i) => { if (x.g !== g) { g = x.g; h += `<div class="paleta-grupo" role="presentation">${g}</div>`; } h += `<a class="paleta-op" role="option" id="bus-${i}" href="${x.h}" aria-selected="${i === BUS.i}" tabindex="-1">${ic(x.g === 'Espacios' ? 'lugar' : x.g === 'Contratos' ? 'doc' : x.g === 'Planogramas' ? 'capas' : x.g === 'Proveedores' ? 'persona' : 'der')}<span class="crece"><span class="medio">${esc(x.t)}</span><span class="t-chico c2"> ${esc(x.d)}</span></span></a>`; });
  $('#bus-lista').innerHTML = h || `<div class="vacio"><p>Nada coincide con «${esc(BUS.q)}». Prueba con el nombre de un espacio, un proveedor o un código como GON-03.</p></div>`;
  const inp = $('#bus-in'); inp.setAttribute('aria-activedescendant', BUS.res.length ? 'bus-' + BUS.i : '');
  const sel = $('#bus-' + BUS.i); if (sel) sel.scrollIntoView({ block: 'nearest' });
}

/* ── Avisos con Deshacer ─────────────────────────────────────────────── */
function aviso(txt, deshacer) {
  const d = document.createElement('div'); d.className = 'aviso';
  d.innerHTML = `${ic('hecho', 20)}<span>${txt}</span>${deshacer ? btn('Deshacer', { tam: 'chico', ic: 'deshacer' }) : ''}`;
  $('#avisos').appendChild(d);
  if (deshacer) d.querySelector('button').addEventListener('click', () => { d.remove(); deshacer(); });
  let t; const ir = () => { t = setTimeout(() => d.remove(), 4000); }; const para = () => clearTimeout(t);
  d.addEventListener('mouseenter', para); d.addEventListener('mouseleave', ir); d.addEventListener('focusin', para); d.addEventListener('focusout', ir); ir();
}
function exportar(tipo) {
  const { q } = leerHash(); let filas, nombre;
  if (tipo === 'ventas') { const T = filasContratos(q); filas = [['Espacio', 'Código', 'Proveedor', 'Desde', 'Hasta', 'Al mes', 'Etapa']].concat(T.L.map(c => [E(c.k).n, c.cod || E(c.k).cod, PROV[c.p], f(c.d), f(c.h), Math.round(c.m), NOMBRE_EV[etapaV(c)]])); nombre = `contratos-${SD.id}.csv`; }
  else { filas = [['Cara', 'Código', 'Versión', 'Etapa', 'Productos']].concat(SD.plan.map(p => [E(p.k).n, E(p.k).cod, p.v, NOMBRE_EP[p.etapa], p.prods.map(x => x.p).join(' / ')])); nombre = `planogramas-${SD.id}.csv`; }
  const csv = filas.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  aviso(`Se descargó ${nombre}, con ${filas.length - 1} filas.`);
}
const irA = h => { location.hash = h; };

/* ── Clics ────────────────────────────────────────────────────────────── */
document.addEventListener('click', ev => {
  $$a('details.menu-mas[open]').forEach(m => { if (!m.contains(ev.target)) m.open = false; });
  const t = ev.target.closest('button, a, [role="button"], [data-pz], [data-pick], [data-dsel]');
  if (!t) { if ($('#ayuda-capa').innerHTML && !ev.target.closest('.ayuda')) cerrarAyuda(); if (ev.target.classList.contains('velo')) cerrarCapa(); return; }
  const d = t.dataset;
  if (d.saltar) { ev.preventDefault(); const m = $('#contenido'); if (m) m.focus(); return; }
  if (t.getAttribute('aria-disabled') === 'true') { ev.preventDefault(); aviso(d.motivo || 'No disponible.'); return; }
  if (t.closest('.paleta-op')) { setTimeout(() => { $$a('#capas [data-capa="buscar"]').forEach(x => x.remove()); DISPARADOR.pop(); }, 0); return; }
  if (d.ir) { ev.preventDefault(); irA(d.ir.replace(/^#/, '#')); return; }
  if (d.buscar) { abrirBuscar(t); return; }
  if (d.ayuda) { ev.stopPropagation(); abrirAyuda(d.ayuda, t); return; }
  if (d.cerrarAyuda) { cerrarAyuda(); return; }
  if (d.cerrarCapa) { cerrarCapa(); return; }
  if (d.visor) { abrirVisor(d.visor, t); return; }
  if (d.aviso) { aviso(d.aviso); return; }
  if (d.cerrarTira) { const x = t.closest('[data-tira]'); if (x) x.remove(); const h = $('main h1'); if (h) h.focus(); return; }
  if (d.toma) { TOMA = d.toma; $$a('[data-toma]').forEach(b => b.setAttribute('aria-pressed', b.dataset.toma === TOMA)); $$a('[data-escena]').forEach(pintarEscena); return; }
  if (d.pz) { const { q } = leerHash(); const p = new URLSearchParams(q); p.delete('como');
    if (disponible(d.pz)) { const L = eleccion(); V.esp = L.includes(d.pz) ? L.filter(x => x !== d.pz) : L.concat(d.pz); p.set('tipo', E(d.pz).tipo); const s = p.toString(); const h = `${base()}/vender${s ? '?' + s : ''}`; if (location.hash === h) ruta(); else irA(h); }
    else { const s = p.toString(); irA(`${base()}/vender/${d.pz}${s ? '?' + s : ''}`); } return; }
  if (d.toggle) { const L = eleccion(); V.esp = L.includes(d.toggle) ? L.filter(x => x !== d.toggle) : L.concat(d.toggle); const quitar = t.classList.contains('quitar'); ruta(); if (quitar) { const c = document.querySelector(`.codigo[data-toggle="${d.toggle}"]`) || document.getElementById('continuar') || document.querySelector('#tv-tit'); if (c) { if (c.id === 'tv-tit') c.tabIndex = -1; c.focus(); } } else { const c = document.querySelector(`.codigo[data-toggle="${d.toggle}"]`); if (c) c.focus(); } return; }
  if (d.pick) { const k = d.pick, s = estado(k, V.d, V.h);
    if (s.e === 'libre') { V.aviso = null; V.esp = V.esp.includes(k) ? V.esp.filter(x => x !== k) : V.esp.concat(k); }
    else { const par = vendibles().filter(e => e.tipo === E(k).tipo && estado(e.k, V.d, V.h).e === 'libre').slice(0, 3);
      V.aviso = `<b>${E(k).n}: ${NOMBRE_EST[s.e].toLowerCase()} en tus fechas</b>${s.e === 'unaparte' ? (s.desde ? `Está libre desde el ${f(s.desde)}.` : `Está libre hasta el ${f(s.hasta)}.`) : `Se libera el ${f(liberaDesde(k, V.d))}.`} ${par.length ? `Te sirven estos libres parecidos:<div class="chips mt-2">${par.map(e => `<button type="button" class="chip" data-pick="${e.k}">${e.n}</button>`).join('')}</div>` : ''}`; }
    ruta(); if (t.tagName !== 'BUTTON' || !document.getElementById(t.id)) { const b = document.getElementById('pick-' + k); if (b) b.focus(); } return; }
  if (d.atajo) { V.atajo = d.atajo; V.d = d.atajo === 'Escolar' ? '2026-12-26' : HOY; V.h = ATAJOS[d.atajo](V.d); V.total = null; V.esp = V.esp.filter(k => estado(k, V.d, V.h).e === 'libre'); ruta(); return; }
  if (d.otras) { V.otras = !V.otras; ruta(); return; }
  if (d.soloVenta) { V.solo = !V.solo; ruta(); return; }
  if (d.parte !== undefined) { V.parte = d.parte === 'null' ? null : +d.parte; V.parteModo = null; V.parteSel = []; V.total = null; ruta(); return; }
  if (d.valor) { V.valor = d.valor; ruta(); const b = document.getElementById('valor-' + d.valor); if (b) b.focus(); return; }
  if (d.editarPrecio) { V.editPrecio = true; ruta(); const i = $('#campo-precio'); if (i) { i.focus(); i.select(); } return; }
  if (d.prov) { V.prov = PROV[d.prov]; V.falta = false; ruta(); return; }
  if (d.propio) { const k = d.propio; if (V.abierto === k) { cerrarLinea(k); return; } if (V.abierto) limpiaPropio(V.abierto); V.abierto = k; ruta(); const i = document.getElementById('l-d-' + k); if (i) i.focus(); return; }
  if (d.igual) { const k = d.igual; delete V.propio[k]; V.abierto = null; ruta(); const b = document.querySelector(`[data-propio="${k}"]`); if (b) b.focus(); return; }
  if (d.cerrarLinea) { cerrarLinea(d.cerrarLinea); return; }
  if (d.cerrarVenta) { if (!V.prov.trim()) return; t.setAttribute('aria-busy', 'true'); t.innerHTML = `<svg class="ic gira" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>${d.cerrarVenta === 'apartado' ? 'Apartando…' : 'Firmando…'}`;
    setTimeout(() => { irA(`${base()}/venta/listo?t=${d.cerrarVenta}`); setTimeout(() => aviso(`${d.cerrarVenta === 'apartado' ? 'Apartaste' : 'Vendiste'} ${nomVenta()}.`), 50); }, 600); return; }
  if (d.hecho && d.avisa) { DONE.add(d.hecho); HECHO[SD.id + ':' + d.panel].unshift({ id: d.hecho, t: d.txt, hora: 'ahora', fin: 1 }); recordado(d.hecho); ruta(); aviso(d.txt + '.'); return; } // ronda 16: lo que manda un correo no se deshace
  if (d.hecho) { DONE.add(d.hecho); const L = HECHO[SD.id + ':' + d.panel]; L.unshift({ id: d.hecho, t: d.txt, hora: 'ahora' }); ruta(); aviso(d.txt + '.', () => { DONE.delete(d.hecho); const i = L.findIndex(h => h.id === d.hecho); if (i >= 0) L.splice(i, 1); ruta(); }); return; }
  if (d.deshacer) { DONE.delete(d.deshacer); const L = HECHO[SD.id + ':' + d.panel], i = L.findIndex(h => h.id === d.deshacer); if (i >= 0) { const h = L[i]; if (h.revertir) h.revertir(); L.splice(i, 1); } ruta(); aviso('Lo deshiciste.'); return; }
  if (d.aprobar) { const m = SD.mon.find(x => x.id === d.aprobar), antes = m.e; m.e = 'aprobado'; const h = { id: 'ap' + m.id, t: `Aprobaste la foto de la ${E(m.k).n}`, hora: 'ahora', revertir: () => { m.e = antes; } }; HECHO[SD.id + ':v'].unshift(h);
    irA(`${base()}/vender/panel#armado`); setTimeout(() => aviso('Foto aprobada: el contrato pasa a Vigente.', () => { h.revertir(); HECHO[SD.id + ':v'].splice(HECHO[SD.id + ':v'].indexOf(h), 1); ruta(); }), 30); return; }
  if (d.pedir) { const m = SD.mon.find(x => x.id === d.pedir), antes = m.e; m.e = 'otra'; m.pedida = HOY; m.motivo = ($('#motivo-v') || {}).value || 'Otro'; HECHO[SD.id + ':v'].unshift({ id: 'po' + m.id, t: `Le pediste a ${SD.monta} otra foto de la ${E(m.k).n}`, hora: 'ahora', fin: 1 }); ruta(); aviso(`Le pediste otra foto a ${SD.monta}.`); return; }
  if (d.subir) { const m = SD.mon.find(x => x.id === d.subir); m.e = 'armar'; m.desde = HOY; HECHO[SD.id + ':v'].unshift({ id: 'sd' + m.id, t: `Subiste el dibujo de la ${E(m.k).n}: a ${SD.monta} le llegó la tarea`, hora: 'ahora', fin: 1 }); ruta(); aviso(`Dibujo subido: a ${SD.monta} le llegó la tarea.`); return; }
  if (d.aprobarp) { const p = SD.plan.find(x => x.k === d.aprobarp), antes = p.etapa; p.etapa = 'bien'; const h = { id: 'pb' + p.k, t: `Marcaste bien armado el planograma de la ${E(p.k).n}`, hora: 'ahora', revertir: () => { p.etapa = antes; } }; HECHO[SD.id + ':p'].unshift(h); ruta(); aviso('Marcado como armado bien.', () => { h.revertir(); HECHO[SD.id + ':p'].splice(HECHO[SD.id + ':p'].indexOf(h), 1); ruta(); }); return; }
  if (d.corregir) { const p = SD.plan.find(x => x.k === d.corregir), antes = p.etapa; p.etapa = 'corregir'; p.pedida = HOY; p.motivo = ($('#motivo-p') || {}).value || 'Otro'; HECHO[SD.id + ':p'].unshift({ id: 'pc' + p.k, t: `Le pediste a ${SD.monta} corregir la ${E(p.k).n}: le llegó la guía de nuevo`, hora: 'ahora', fin: 1 }); ruta(); aviso(`Le pediste a ${SD.monta} que corrija el armado.`); return; }
  if (d.exportar) { exportar(d.exportar); return; }
  if (d.historial) { const P = SD.plan.find(p => p.k === d.historial);
    dialogo(`Historial de la ${esc(E(P.k).n)}`, `<ol class="historial">${Array.from({ length: P.v }, (_, i) => P.v - i).map(v => `<li><div><div class="medio">Versión ${v}${v === P.v ? ', la de hoy' : ''}</div><div class="t-chico c2">Publicada el ${f(masDias(P.desde, -(P.v - v) * 45))} por la Dueña (ejemplo)${v === P.v ? `. ${NOMBRE_EP[P.etapa]}.` : '. Armada bien.'}</div></div></li>`).join('')}</ol>`, btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), t); return; }
  if (d.agregarProd) { dlgAgregarProd(t); return; } // ronda 12: con la pestaña «Escribir a mano»
  if (d.agregarOk) { const { path } = leerHash(); const k = path.split('/')[3] || SD.plan[0].k; const P = SD.plan.find(p => p.k === k) || SD.plan[0]; const ps = prodsDe(P, 'borrador'); const may = ps.filter(p => !p.res).sort((a, b) => b.pct - a.pct)[0]; const vacia = !may; if (may) may.pct -= 5; ps.splice(ps.findIndex(p => p.res) >= 0 ? ps.findIndex(p => p.res) : ps.length, 0, { p: 'Bebida energética 250 ml (ejemplo)', pct: vacia ? 100 : 5, ventas: vacia ? 100 : 4, nivel: 'ojos' });
    cerrarCapa(); irA(`${base()}/planogramas/${P.k}/borrador`); setTimeout(() => aviso(vacia ? 'Agregaste 1 producto: por ahora ocupa toda la cara.' : 'Agregaste 1 producto al borrador: 1 frente, que cedió el más grande.'), 30); return; }
  if (d.frente !== undefined) { const { path } = leerHash(); const k = path.split('/')[3]; const P = SD.plan.find(p => p.k === k); const modo = path.split('/')[4]; const ps = P.etapa === 'borrador' || modo === 'borrador' ? prodsDe(P, 'borrador') : P.prods;
    const i = +d.frente, dd = +d.d * 5, j = ps.findIndex((p, x) => x > i && !p.res) >= 0 ? ps.findIndex((p, x) => x > i && !p.res) : ps.findIndex((p, x) => x !== i && !p.res);
    if (ps[i].pct + dd >= 5 && ps[j] && ps[j].pct - dd >= 5) { ps[i].pct += dd; ps[j].pct -= dd; }
    ruta(); return; }
  if (d.publicar) { const P = SD.plan.find(p => p.k === d.publicar), kb = SD.id + ':' + P.k, antes = JSON.parse(JSON.stringify(P));
    if (BORR[kb]) P.prods = BORR[kb].filter(p => !p.res); if (P.etapa !== 'borrador') P.v++; P.etapa = 'publicado'; P.rige = '2027-01-05'; P.desde = HOY; P.sug = false; delete BORR[kb];
    HECHO[SD.id + ':p'].unshift({ id: 'pu' + P.k + P.v, t: `Publicaste la versión ${P.v} de la ${E(P.k).n}: a ${SD.monta} le llega el armado`, hora: 'ahora', fin: 1 }); // ronda 16: avisa, no se deshace
    irA(`${base()}/planogramas/${P.k}`); setTimeout(() => aviso(`Publicaste la versión ${P.v}: rige desde el ${f(P.rige)} y a ${SD.monta} le llega el armado.`), 30); return; }
  if (d.agregarSede) { dialogoAgregarSede(t); return; }
  if (d.crearSede) { const n = ($('#sede-nombre').value || 'Sede Sur').trim(); const id = 'sede' + Date.now(); SEDES.push({ id, n, monta: null, W: 14, H: 9.6, muebles: [], con: [], mon: [], plan: [], avisos: [], rinde: [], corregir: [], esp: {} }); HECHO[id + ':v'] = []; HECHO[id + ':p'] = [];
    cerrarCapa(); ruta(); aviso(`Creaste ${esc(n)}. Sigue: dibujar su plano.`, () => { SEDES.splice(SEDES.findIndex(s => s.id === id), 1); ruta(); }); return; }
  // Diseñar el plano
  if (d.mcara) { const cs = carasPlan().filter(e => e.m === d.mcara), act = leerHash().path.split('/')[3], i = cs.findIndex(e => e.k === act); const k = (i >= 0 && cs.length > 1 ? cs[(i + 1) % cs.length] : cs.find(e => SD.plan.some(p => p.k === e.k)) || cs[0]).k; irA(`${base()}/planogramas/${k}`); return; }
  if (d.nplan) { const k = d.nplan, tiene = SD.plan.some(p => p.k === k); irA(`${base()}/planogramas/nuevo?tipo=${E(k).tipo}${tiene ? '' : '&cara=' + k}`); return; }
  if (d.crearPlan) { const k = d.crearPlan; if (!SD.plan.some(p => p.k === k)) SD.plan.push({ k, v: 1, etapa: 'borrador', desde: HOY, prods: [] }); irA(`${base()}/planogramas/${k}`); setTimeout(() => aviso(`Creaste el planograma de la ${esc(E(k).n)}, en borrador. Agrega sus productos.`, () => { const i = SD.plan.findIndex(p => p.k === k && !p.prods.length); if (i >= 0) SD.plan.splice(i, 1); irA(`${base()}/planogramas/nuevo?tipo=${E(k).tipo}&cara=${k}`); }), 30); return; }
  if (d.copiarDe) { const de = SD.plan.find(p => p.k === d.copiarDe), P = SD.plan.find(p => p.k === d.copiarA); P.prods = de.prods.map(x => Object.assign({}, x)); BORR[SD.id + ':' + P.k] = P.prods.map(x => Object.assign({}, x)); ruta(); aviso(`Copiaste los ${de.prods.length} productos de la ${esc(E(de.k).n)}. Cámbialos a tu gusto antes de publicar.`); return; }
  if (d.dsel) { irA(`${base()}/diseno/${d.dsel}`); return; }
  if (d.poner) { PONER = PONER === d.poner ? null : d.poner; ruta(); return; }
  if (d.ponerCentro) { ponerMueble(SD.W / 2 - 0.6, SD.H / 2 - 0.4); return; }
  if (d.zoom !== undefined) { DZOOM = d.zoom === '0' ? 1 : Math.max(0.6, Math.min(2, DZOOM + (+d.zoom) * 0.25)); dibujar(); return; }
  if (d.rotar) { const m = mueble(d.rotar); [m.w, m.h] = [m.h, m.w]; if (m.lados) m.horiz = !m.horiz; ruta(); aviso(`Rotaste la ${esc(m.n)}.`); return; }
  if (d.duplicar) { const m = mueble(d.duplicar), n = Object.assign({}, m, { id: m.id + '-2', n: m.n + ' (copia)', x: Math.min(SD.W - m.w, m.x + 0.6), y: Math.min(SD.H - m.h, m.y + 0.6) }); SD.muebles.push(n); reEsp(); irA(`${base()}/diseno/${n.id}`); setTimeout(() => aviso(`Duplicaste la ${esc(m.n)}.`, () => { SD.muebles.splice(SD.muebles.indexOf(n), 1); reEsp(); irA(`${base()}/diseno/${m.id}`); }), 30); return; }
  if (d.mover) { moverMueble(d.mover, +d.dx * 0.1, +d.dy * 0.1); return; }
  if (d.eliminar) { const m = mueble(d.eliminar); dialogo(`¿Eliminar la ${esc(m.n)}?`, `<p>Se quita del plano${m.uso === 'venta' ? ' y de Vender espacios' : ' y de Planogramas'}. Puedes deshacerlo durante 10 minutos.</p>`, btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Eliminar el mueble', { v: 'peligro', ic: 'borrar', attrs: `data-eliminar-ok="${m.id}"` }), t); return; }
  if (d.eliminarOk) { const m = mueble(d.eliminarOk), i = SD.muebles.indexOf(m); SD.muebles.splice(i, 1); reEsp(); cerrarCapa(); irA(`${base()}/diseno`); setTimeout(() => aviso(`Eliminaste la ${esc(m.n)}.`, () => { SD.muebles.splice(i, 0, m); reEsp(); irA(`${base()}/diseno/${m.id}`); }), 30); return; }
  if (d.deshacerPlano) { aviso('No hay cambios para deshacer en esta sesión.'); return; }
  if (d.guardarPlano) { aviso(`Plano de ${esc(SD.n)} guardado.`); return; }
  // Mueble a medida
  if (d.mm) { const k = d.mm, el = $(`[data-mm-in="${k}"]`); MM[k] = Math.max(+el.dataset.min, Math.min(+el.dataset.max, MM[k] + (+d.d))); ruta(); return; }
  if (d.mmCaras) { MM.caras = +d.mmCaras; ruta(); return; }
  if (d.crearMueble) { const n = { id: 'MED-0' + (SD.muebles.filter(m => m.aMedida).length + 1), tipo: 'isla', n: MM.nombre || 'Mueble a medida', aMedida: true, tipoN: MM.base, med: `${MM.ancho * MM.modulos} × ${MM.fondo} × ${MM.alto} cm, ${MM.entrepanos} entrepaños`, x: +(SD.W / 2 - MM.ancho * MM.modulos / 200).toFixed(1), y: +(SD.H / 2 - MM.fondo / 200).toFixed(1), w: MM.ancho * MM.modulos / 100, h: MM.fondo / 100, z: MM.alto / 100, uso: MM.venta ? 'venta' : 'planograma', plan2: MM.venta && MM.plan, donde: 'En el centro de la tienda' };
    SD.muebles.push(n); reEsp(); MM = MM0(); irA(`${base()}/diseno/${n.id}`); setTimeout(() => aviso(`${esc(n.n)} quedó en el centro del plano, elegido. Muévelo con las flechas.`, () => { SD.muebles.splice(SD.muebles.indexOf(n), 1); reEsp(); irA(`${base()}/diseno`); }), 30); return; }
});
function reEsp() { const S = SD; S.esp = {}; S.muebles.forEach(m => { if (m.lados) m.lados.forEach(l => { const k = m.id + '-' + l; S.esp[k] = { k, cod: m.id + '·' + l, n: m.n + ' · lado ' + l, corto: m.n + ' · ' + l, tipo: m.tipo, m: m.id, lado: l, uso: m.uso }; }); else S.esp[m.id] = { k: m.id, cod: m.id, n: m.n, corto: m.corto || m.n, tipo: m.tipo, m: m.id, uso: m.uso }; }); }
function ponerMueble(x, y) {
  const t = PONER; if (!t) return;
  const tipo = { 'Góndola doble': 'gondola', 'Punta de góndola': 'punta', 'Nevera de puertas': 'nevera', 'Góndola mural': 'mural' }[t] || 'isla';
  const dim = { gondola: [0.9, 4.4], punta: [0.9, 0.6], nevera: [0.65, 3], mural: [0.42, 4.6], isla: [1.2, 0.8] }[tipo];
  const id = 'NUE-0' + (SD.muebles.filter(m => m.id.startsWith('NUE')).length + 1);
  if (!SD.muebles.length) SD.W = SD.W || 14;
  const m = { id, tipo, n: t + ' nueva', x: Math.max(0, Math.min(SD.W - dim[0], x)), y: Math.max(0, Math.min(SD.H - dim[1], y)), w: dim[0], h: dim[1], z: 1.5, uso: 'venta', donde: 'Recién puesto', lados: tipo === 'gondola' ? ['A', 'B'] : undefined };
  SD.muebles.push(m); reEsp(); PONER = null; irA(`${base()}/diseno/${id}`); setTimeout(() => aviso(`Pusiste: ${esc(m.n)}. Márcale para qué sirve.`, () => { SD.muebles.splice(SD.muebles.indexOf(m), 1); reEsp(); irA(`${base()}/diseno`); }), 30);
}
function moverMueble(id, dx, dy) {
  const m = mueble(id); if (!m) return;
  m.x = Math.round(Math.max(0, Math.min(SD.W - m.w, m.x + dx)) * 10) / 10; m.y = Math.round(Math.max(0, Math.min(SD.H - m.h, m.y + dy)) * 10) / 10;
  ruta(); const g = $(`[data-dsel="${id}"]`); if (g && document.activeElement !== g && !document.activeElement.dataset.mover) g.focus();
}
/* Arrastrar en Diseñar (con alternativa de teclado y botones) */
let ARR = null;
document.addEventListener('pointerdown', ev => { const g = ev.target.closest('[data-dsel]'); if (!g) { const l = ev.target.closest('[data-lienzo]'); if (l && PONER) { const svg = l.querySelector('svg'), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, s = (r.width / vb.width) * ((vb.width - 32) / SD.W); ponerMueble((ev.clientX - r.left - 16 * r.width / vb.width) / s, (ev.clientY - r.top - 16 * r.width / vb.width) / s); } return; }
  const svg = g.ownerSVGElement, r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; ARR = { id: g.dataset.dsel, x: ev.clientX, y: ev.clientY, s: (r.width / vb.width) * ((vb.width - 32) / SD.W), m: false }; });
document.addEventListener('pointermove', ev => { if (!ARR) return; const dx = (ev.clientX - ARR.x) / ARR.s, dy = (ev.clientY - ARR.y) / ARR.s; if (Math.abs(dx) + Math.abs(dy) < 0.1) return; ARR.m = true; const m = mueble(ARR.id); m.x = Math.max(0, Math.min(SD.W - m.w, m.x + dx)); m.y = Math.max(0, Math.min(SD.H - m.h, m.y + dy)); ARR.x = ev.clientX; ARR.y = ev.clientY; dibujar(); });
document.addEventListener('pointerup', () => { if (ARR && ARR.m) { const m = mueble(ARR.id); m.x = Math.round(m.x * 10) / 10; m.y = Math.round(m.y * 10) / 10; const id = ARR.id; ARR = null; irA(`${base()}/diseno/${id}`); } else ARR = null; });

/* ── Entradas ─────────────────────────────────────────────────────────── */
let _f;
document.addEventListener('input', ev => {
  const t = ev.target, d = t.dataset;
  if (t.id === 'bus-in') { BUS.q = t.value; BUS.i = 0; pintarBuscar(); return; }
  if (d.campo === 'prov') { V.prov = t.value; if (t.value.trim()) V.falta = false; }
  if (d.campoL) { const k = d.linea; V.propio[k] = V.propio[k] || {}; V.propio[k][d.campoL] = t.value; }
  if (d.campo === 'marca') V.marca = t.value;
  if (d.campo === 'correo') V.correo = t.value;
  if (d.fecha) { V[d.fecha] = t.value; V.atajo = null; }
  if (d.oferta) PRECIO_OFERTA = +t.value.replace(/\D/g, '') || null;
  if (d.total) V.total = +t.value.replace(/\D/g, '') || null;
  if (d.precio) V.precio = +t.value.replace(/\D/g, '') || null;
  if (d.pv) V.pv = +t.value.replace(/[^\d,]/g, '').replace(',', '.') || V.pv;
  if (d.mmNombre) MM.nombre = t.value;
  if (d.mmIn) { const v = +t.value.replace(/\D/g, ''); if (v) { MM[d.mmIn] = v; const w = $('[data-mueble3d]'); if (w) w.innerHTML = mueble3D({ ancho: MM.ancho * MM.modulos, fondo: MM.fondo, alto: MM.alto, entrepanos: MM.entrepanos }); const r = $('[data-mm-resumen]'); if (r) r.textContent = `${MM.ancho * MM.modulos} × ${MM.fondo} × ${MM.alto} cm`; $$a(`[data-mm-in="${d.mmIn}"]`).forEach(x => { if (x !== t) x.value = v; }); } }
  if (d.filtrar) { clearTimeout(_f); const val = t.value; _f = setTimeout(() => { const p = new URLSearchParams(d.qs.replace(/^\?/, '')); if (val.trim()) p.set('q', val.trim()); else p.delete('q'); const s = p.toString(); t.id = t.id || 'filtro-lista'; history.replaceState(null, '', d.filtrar + (s ? '?' + s : '')); ruta(); }, 250); }
});
document.addEventListener('change', ev => { const t = ev.target, d = t.dataset;
  if (d.fecha || d.campoL === 'd' || d.campoL === 'h') { const id = t.id; ruta(); if (d.campoL && id) { const i = document.getElementById(id); if (i) i.focus(); } }
  if (d.mmIn) { const v = Math.max(+t.dataset.min || 0, Math.min(+t.dataset.max || 9999, +t.value.replace(/\D/g, '') || 0)); MM[d.mmIn] = v; ruta(); }
  if (d.mmBase) { MM.base = d.mmBase; }
  if (d.mmUso) { MM[d.mmUso] = t.checked; ruta(); }
  if (d.uso) { const m = mueble(d.m); const venta = $(`[data-uso="venta"][data-m="${d.m}"]`).checked, plan = $(`[data-uso="plan"][data-m="${d.m}"]`).checked;
    if (!venta && !plan) { t.checked = true; aviso('Cada mueble sirve para algo: deja marcado al menos uno.'); return; }
    m.uso = venta ? 'venta' : 'planograma'; m.plan2 = venta && plan; reEsp(); ruta(); aviso(`La ${esc(m.n)} ahora ${venta && plan ? 'se vende y lleva planograma' : venta ? 'se vende' : 'lleva planograma'}.`); }
});

function cerrarLinea(k) { limpiaPropio(k); V.abierto = null; ruta(); const b = document.querySelector(`[data-propio="${k}"]`); if (b) b.focus(); }
/* ── Teclado ──────────────────────────────────────────────────────────── */
document.addEventListener('keydown', ev => {
  const t = ev.target;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); abrirBuscar(document.activeElement); return; }
  if (ev.key === 'Escape') {
    const g = $('.globo'); if (g) { g.remove(); return; }
    const ed = t.closest && t.closest('.fm-editor'); if (ed) { ev.preventDefault(); cerrarLinea(ed.dataset.k); return; }
    if (t.id === 'bus-in' || $('#capas > *')) { if (cerrarCapa()) { ev.preventDefault(); return; } }
    if ($('#ayuda-capa').innerHTML) { cerrarAyuda(); ev.preventDefault(); return; }
    const m = $('details.menu-mas[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); return; }
    const vv = $('[data-volver-visor]'); if (vv && SCREEN === 'mostrar') { ev.preventDefault(); irA(vv.getAttribute('href')); return; }
    if (['contrato', 'planilla', 'corregir', 'corregirp'].includes(SCREEN)) { const v = $('main .volver'); if (v) { ev.preventDefault(); irA(v.getAttribute('href')); } return; } // las páginas de adentro del panel: Esc vuelve
    return;
  }
  if (t.id === 'bus-in') {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); BUS.i = (BUS.i + (ev.key === 'ArrowDown' ? 1 : -1) + BUS.res.length) % Math.max(1, BUS.res.length); $$a('.paleta-op').forEach((o, i) => o.setAttribute('aria-selected', i === BUS.i)); t.setAttribute('aria-activedescendant', 'bus-' + BUS.i); const s = $('#bus-' + BUS.i); if (s) s.scrollIntoView({ block: 'nearest' }); }
    if (ev.key === 'Enter' && BUS.res[BUS.i]) { ev.preventDefault(); const h = BUS.res[BUS.i].h; $$a('#capas [data-capa="buscar"]').forEach(x => x.remove()); DISPARADOR.pop(); irA(h); }
    return;
  }
  if (ev.key === 'Tab') { const capa = $$a('#capas > *').at(-1) || ($('#ayuda-capa').innerHTML ? null : null);
    if (capa) { const fs = $$a('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"]), summary', capa).filter(x => x.offsetParent !== null || x === document.activeElement);
      if (fs.length) { const i = fs.indexOf(document.activeElement); if (ev.shiftKey && (i <= 0)) { ev.preventDefault(); fs.at(-1).focus(); } else if (!ev.shiftKey && (i === fs.length - 1 || i < 0)) { ev.preventDefault(); fs[0].focus(); } } } }
  if ((ev.key === 'Enter' || ev.key === ' ') && t.getAttribute('role') === 'button' && t.tagName !== 'BUTTON') { ev.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
  if (t.dataset && t.dataset.dsel && ev.key.startsWith('Arrow')) { ev.preventDefault(); const st = ev.shiftKey ? 0.5 : 0.1; const [dx, dy] = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[ev.key];
    if (!location.hash.endsWith('/' + t.dataset.dsel)) { history.replaceState(null, '', `${base()}/diseno/${t.dataset.dsel}`); }
    moverMueble(t.dataset.dsel, dx, dy); const g = $(`[data-dsel="${t.dataset.dsel}"]`); if (g) g.focus(); return; }
  if (t.getAttribute('role') === 'radio' && t.dataset.valor && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) { ev.preventDefault(); const o = ['total', 'mensual', 'ventas'], i = o.indexOf(t.dataset.valor), n = o[(i + (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? 2 : 1)) % 3]; V.valor = n; ruta(); const b = document.getElementById('valor-' + n); if (b) b.focus(); }
});
/* Globos de definición («i») */
function globo(el) { cerrarGlobo(); const g = document.createElement('div'); g.className = 'globo'; g.setAttribute('role', 'tooltip'); g.textContent = el.dataset.def; document.body.appendChild(g); const r = el.getBoundingClientRect(); g.style.left = Math.max(8, Math.min(innerWidth - g.offsetWidth - 8, r.left + r.width / 2 - g.offsetWidth / 2)) + 'px'; g.style.top = (r.bottom + 8) + 'px'; }
function cerrarGlobo() { $$a('.globo').forEach(x => x.remove()); }
document.addEventListener('mouseover', ev => { const d = ev.target.closest('.def'); if (d) globo(d); });
document.addEventListener('mouseout', ev => { if (ev.target.closest('.def')) cerrarGlobo(); });
document.addEventListener('focusin', ev => { if (ev.target.classList && ev.target.classList.contains('def')) globo(ev.target); else cerrarGlobo(); });

window.addEventListener('hashchange', () => ruta({ nav: true }));
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => ruta());

/* Al pasar el mouse o el foco por un código, su mueble se marca en el plano */
function marcar(k, on) { const g = document.querySelector(`[data-plano="vender"] [data-pz="${k}"]`) || document.querySelector(`[data-plano="nuevoplan"] [data-nplan="${k}"]`); if (g) g.classList.toggle('pz-marca', on); const e = E(k), mm = e && document.querySelector(`[data-plano="mini"] [data-id="${e.m}"]`); if (mm) mm.classList.toggle('marca', on); }
document.addEventListener('mouseover', ev => { const c = ev.target.closest('[data-marca]'); if (c) marcar(c.dataset.marca, true); });
document.addEventListener('mouseout', ev => { const c = ev.target.closest('[data-marca]'); if (c) marcar(c.dataset.marca, false); });
document.addEventListener('focusin', ev => { const c = ev.target.closest && ev.target.closest('[data-marca]'); if (c) marcar(c.dataset.marca, true); });
document.addEventListener('focusout', ev => { const c = ev.target.closest && ev.target.closest('[data-marca]'); if (c) marcar(c.dataset.marca, false); });
