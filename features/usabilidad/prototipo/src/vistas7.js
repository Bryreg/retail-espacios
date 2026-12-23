/* =====================================================================
   19. RONDA 14: vender, cómodo de punta a punta. El dueño dio libertad sobre toda la pantalla.
   - Vender y el paso 1 son la misma pantalla: primero las fechas (una franja a todo el ancho),
     después los tipos como filtros sobre el plano, los códigos como casillas y, a la derecha,
     «Tu venta»: lo elegido, la suma al mes y «Continuar» (Ctrl Enter), siempre a la vista.
   - Pasos 2 a 4: el contrato ocupa el ancho; el plano queda en miniatura a la derecha.
   - «Presentar al proveedor»: esconde lo interno (pestañas, buscador, ficha del espacio,
     lo vendido a otros) y deja solo lo libre, el 3D y su precio.
   ===================================================================== */
let PRESENTAR = false;
const PASOS_V = ['Qué y cuándo', 'Para quién y a qué precio', 'Mostrárselo', 'Cerrar'];
const PANTALLAS_VENTA = ['vender', 'venta1', 'venta2', 'venta3', 'venta4', 'ventalisto'];
function cabVenta(n, titulo) {
  const B = base(), libre = !PRESENTAR && !V.hecho && !V.edita;
  const pasos = `<ol class="pasos pasos-venta" aria-label="Pasos de la venta">${PASOS_V.map((t, i) => { const k = i + 1, hecho = k < n, act = k === n;
    return `<li class="${hecho ? 'hecho' : ''}" ${act ? 'aria-current="step"' : ''}>${hecho && libre ? `<a href="${B}/venta/${k}">${t}</a>` : t}</li>`; }).join('')}</ol>`;
  const pres = [1, 3].includes(n) && !V.edita ? `<button type="button" class="btn ${PRESENTAR ? 'btn-pri' : ''}" aria-pressed="${PRESENTAR}" data-r14="presentar" aria-keyshortcuts="Escape">${ic('ver')}${PRESENTAR ? 'Salir de presentar' : 'Presentar al proveedor'}</button>` : '';
  const acc = (n === 1 && !PRESENTAR ? btn('Línea de tiempo', { href: `${B}/vender/linea`, ic: 'rango' }) : '') + pres;
  return `<div class="venta-cab"><div class="crece"><h1 tabindex="-1">${titulo}</h1>${pasos}</div>${acc ? `<div class="cab-acc">${acc}</div>` : ''}</div>
   ${PRESENTAR ? `<p class="presentando-nota" role="status">${ic('ver')}<span><b>Estás presentando.</b> Se ve solo lo libre, sin otros proveedores ni plata interna. «Salir de presentar» o Esc para volver.</span></p>` : ''}`;
}
function franjaFechas() {
  return `<section class="tarjeta franja-fechas" aria-labelledby="ff-tit"><h2 id="ff-tit" class="campo-rot">¿Para qué fechas?</h2>
    <div class="chips" role="group" aria-labelledby="ff-tit">${Object.keys(ATAJOS).map(a => `<button type="button" class="chip" aria-pressed="${V.atajo === a}" data-atajo="${a}" id="atajo-${a.replace(' ', '')}">${a}</button>`).join('')}</div>
    <p class="ff-rango">Del <b>${f(V.d)}</b> al <b>${f(V.h)}</b>, ${txtMeses(V.d, V.h)}</p>${enlace(V.otras ? 'Ocultar las fechas' : 'Otras fechas', null, { attrs: `data-otras="1" id="otras" aria-expanded="${V.otras}"` })}
    ${V.otras ? `<div class="ff-otras"><label class="campo"><span>Desde</span><input class="entrada" type="date" value="${V.d}" data-fecha="d" min="${HOY}"></label><label class="campo"><span>Hasta</span><input class="entrada" type="date" value="${V.h}" data-fecha="h" min="${V.d}"></label></div>` : ''}</section>`;
}
/* Vender y el paso 1, la misma pantalla */
function pVentaUno(q, k) {
  if (V.sede !== SD.id || V.hecho) V = nuevo();
  if (!vendibles().length) return vacioSede('que se vendan', 'vender');
  const B = base(), path = leerHash().path, tipo = q.get('tipo') && TIPO[q.get('tipo')] ? q.get('tipo') : null;
  V.esp = V.esp.filter(x => E(x) && estado(x, V.d, V.h).e === 'libre');
  const est = e => estado(e.k, V.d, V.h), todos = vendibles(), lib = todos.filter(e => est(e).e === 'libre');
  const una = todos.filter(e => est(e).e === 'unaparte'), ocu = todos.filter(e => ['vendido', 'apartado', 'enparte'].includes(est(e).e));
  const tipos = [...new Set(todos.map(e => e.tipo))];
  const chipT = (t, n) => `<a class="chip chip-tipo" data-tipo-f="${t || 'todos'}" href="#${path}${t ? '?tipo=' + t : ''}" ${tipo === t ? 'aria-current="true"' : ''}>${t ? NOMBRE_TIPO[t] : 'Todos'} <span class="n">${n}</span></a>`;
  const chips = chipT(null, lib.length) + tipos.map(t => chipT(t, lib.filter(e => e.tipo === t).length)).join('');
  const codigo = e => { const sel = V.esp.includes(e.k);
    return `<li><button type="button" class="codigo" id="pick-${e.k}" aria-pressed="${sel}" data-pick="${e.k}" data-marca="${e.k}" aria-label="${sel ? 'Quitar' : 'Elegir'} la ${esc(e.n)}"><span class="codigo-caja" aria-hidden="true">${sel ? ic('ok', 16) : ''}</span><span><b>${e.cod}</b><span class="t-chico c2">${esc(e.corto)}</span></span></button></li>`; };
  const deTipo = tipo ? lib.filter(e => e.tipo === tipo) : [];
  const codigos = tipo ? (deTipo.length ? `<div class="codigos-tipo"><p class="t-chico c2">${NOMBRE_TIPO[tipo]}: ${plural(deTipo.length, 'libre', 'libres')} en tus fechas, ${$$(tarifaTipo(tipo))} al mes cada uno.</p><ul class="codigos">${deTipo.map(codigo).join('')}</ul></div>`
      : `<p class="codigos-tipo t-chico c2">Ningún ${NOMBRE_TIPO[tipo].toLowerCase()} libre en tus fechas. Debajo del plano ves cuándo se liberan.</p>`)
    : `<p class="codigos-tipo t-chico c2">Elige un tipo, o toca un mueble libre en el plano.</p>`;
  const ocupado = k && E(k) && est(E(k)).e !== 'libre' ? `<div class="alerta">${ic('info')}<div class="crece"><b>${esc(E(k).n)}: ${NOMBRE_EST[est(E(k)).e].toLowerCase()} en tus fechas.</b>${estadoCorto(k)}.${PRESENTAR ? '' : ` ${enlace('Ver la ficha del espacio', `${B}/vender/${k}/ficha`)}`}</div></div>` : '';
  const aviso = V.aviso ? `<div class="alerta" role="alert">${ic('info')}<div class="crece">${V.aviso}</div></div>` : '';
  const solo = V.solo || PRESENTAR;
  const plano = `<section class="tarjeta plano-venta" aria-label="Elegir los muebles"><div class="plano-herr"><div class="chips" role="group" aria-label="Tipo de mueble">${chips}</div>
      ${PRESENTAR ? '' : `<button type="button" class="conmutador empuja" role="switch" aria-checked="${solo}" data-solo-venta="1"><i aria-hidden="true"></i>Solo lo libre</button>`}</div>
     ${aviso}${ocupado}${codigos}
     <button type="button" class="btn btn-chico solo-movil ver-plano" aria-expanded="false" data-r14="ver-plano">${ic('lugar')}Ver el plano</button>
     <div class="plano-caja"><div class="plano-svg" data-plano="venta" data-paso="1" data-tipo="${tipo || ''}" data-sel="${k || ''}"></div></div>
     <div class="plano-pie">${leyendaEst(solo ? ['libre', 'unaparte'] : ['libre', 'unaparte', 'vendido', 'apartado', 'enparte'], V.esp.length ? '<li><span class="muestra muestra-elegido" aria-hidden="true"></span>Elegido</li>' : '')}</div></section>`;
  const suma = V.esp.reduce((a, x) => a + tarifa(x) * pctDe(x) / 100, 0);
  const tu = `<section class="tarjeta tu-venta asis" aria-labelledby="tv14-tit"><div class="tarjeta-cab"><h2 id="tv14-tit">Tu venta</h2><span class="t-chico c2" aria-live="polite">${V.esp.length ? plural(V.esp.length, 'mueble', 'muebles') : 'vacía'}</span></div>
     <div class="asis-cuerpo">${V.esp.length ? `<ul class="tv-lista">${V.esp.map(x => `<li><div class="crece"><b class="medio">${E(x).cod}</b><span class="t-chico c2">${esc(E(x).n)}</span></div><span class="num medio">${$$(tarifa(x) * pctDe(x) / 100)}</span><button type="button" class="quitar" data-pick="${x}" aria-label="Quitar la ${esc(E(x).n)}">${ic('cerrar')}</button></li>`).join('')}</ul>
       <p class="t-chico c2">Del ${f(V.d)} al ${f(V.h)}, con la tarifa${PRESENTAR ? '' : '. El precio se ajusta en el paso 2'}.</p>`
      : '<p class="t-chico c2">Todavía no elegiste ningún mueble. Puedes elegir varios, de distintos tipos, para un mismo contrato.</p>'}</div>
     <div class="asis-pie"><p class="asis-total"><span>Suma al mes</span><b class="num">${$$(suma)}</b>${V.esp.length && !PRESENTAR ? '<span class="t-rotulo c2">Atajo: Ctrl Enter</span>' : ''}</p>${PRESENTAR ? btn('Salir de presentar', { attrs: 'data-r14="presentar"' })
       : btn(`Continuar${V.esp.length > 1 ? ` (${V.esp.length})` : ''}`, { href: `${B}/venta/2`, v: 'pri', id: 'siguiente', dis: V.esp.length ? '' : 'Elige al menos un mueble libre.', attrs: 'aria-keyshortcuts="Control+Enter"' })}</div></section>`;
  const abajo = `<section class="tarjeta venta-abajo" aria-label="Cuándo se libera y lo demás de tus fechas"><div class="tarjeta-cuerpo pila">${escaleraHTML()}
     ${una.length ? `<div class="grupo"><div class="grupo-cab"><span>Libres solo una parte de tus fechas ${def('Libre solo una parte', DEF_EST.unaparte)}</span><span>${una.length}</span></div>
       ${una.map(e => { const s = est(e); return `<div class="grupo-fila"><span class="crece">${esc(e.n)}<br><span class="t-chico c2">${s.desde ? 'libre desde el ' + f(s.desde) : 'libre hasta el ' + f(s.hasta)}</span></span>${s.desde ? btn(`Desde el ${f(s.desde)}`, { tam: 'chico', href: `${B}/venta/2?e=${e.k}&d=${s.desde}` }) : `<span class="t-chico c2">ya firmado desde el ${f(masDias(s.hasta, 1))}</span>`}</div>`; }).join('')}</div>` : ''}
     ${PRESENTAR ? '' : `<details class="plegado"><summary>${ic('der')}Vendidos o apartados en tus fechas: ${ocu.length}</summary><div class="plegado-cuerpo"><p class="t-chico c2">No se eligen; cada uno dice cuándo se libera.</p>
       ${ocu.map(e => { const s = est(e); return `<div class="fila envuelve">${insignia(s.e)}<span class="crece">${esc(e.n)}</span>${s.e === 'enparte' ? enlace(`Vender el ${s.libre} % libre`, `${B}/venta/2?e=${e.k}&parte=${s.libre}`) : `<span class="t-chico c2">${s.e === 'apartado' ? 'si no firma, se libera el ' : 'se libera el '}${f(liberaDesde(e.k, V.d))}</span>`}</div>`; }).join('')}</div></details>`}</div></section>`;
  const html = cabVenta(1, 'Vender un espacio') + franjaFechas() + `<div class="dos-col venta venta-14 con-abajo">${plano}${tu}${abajo}</div>`;
  return marco(html, { sede: 1, tab: 'vender', ayuda: 'venta' });
}
/* Pasos 2 a 4 y «lista»: el contrato a todo el ancho, el plano en miniatura a la derecha */
function ventaContrato(paso, n, titulo, cuerpo, abajo, pieHTML) {
  const B = base(), cods = V.esp.map(k => E(k).cod).join(', ');
  const mini = `<aside class="tarjeta mini-venta" aria-labelledby="mv-tit"><div class="tarjeta-cuerpo pila-2"><h2 id="mv-tit" class="t-chico semi">Dónde quedan</h2><div data-plano="r14-mini" aria-hidden="true"></div>
     <p class="t-chico">${V.esp.length ? `${plural(V.esp.length, 'mueble', 'muebles')}: ${cods}` : 'Sin muebles todavía.'}</p>${!V.hecho && !V.edita && !PRESENTAR && paso !== 'listo' ? enlace('Cambiar los muebles o las fechas', `${B}/venta/1`) : ''}</div></aside>`;
  const html = cabVenta(n, titulo) + `<div class="dos-col venta-contrato"><section class="tarjeta asis contrato-main" aria-label="${esc(titulo)}"><div class="asis-cuerpo">${cuerpo}${abajo}</div>${pieHTML}</section>${mini}</div>`;
  return marco(html, { sede: 1, tab: 'vender', ayuda: 'venta' });
}
/* Lo que se dibuja después de pintar (ronda 14) */
function dibujarR14() {
  $$a('[data-plano="r14-mini"]').forEach(el => { const w = Math.max(200, el.clientWidth); el.innerHTML = planoIso({ ancho: w, est: k => V.esp.includes(k) && !V.hecho ? 'elegido' : V.hecho && V.esp.includes(k) ? 'elegido' : 'neutro', sinRotulos: true, mini: true }).replace(/role="group" aria-label="[^"]*"/, 'aria-hidden="true" focusable="false"'); });
  document.body.classList.toggle('presentando', PRESENTAR && PANTALLAS_VENTA.includes(SCREEN));
}
document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-r14]'); if (!t) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  const a = t.dataset.r14;
  if (a === 'presentar') { PRESENTAR = !PRESENTAR; ruta(); setTimeout(() => { const b = $('.venta-cab [data-r14="presentar"]'); if (b) b.focus(); }, 0); aviso(PRESENTAR ? 'Modo presentar: se ve solo lo libre y lo suyo.' : 'Saliste del modo presentar.'); }
  else if (a === 'ver-plano') { const s = t.closest('.plano-venta'), ab = !s.classList.contains('abierto'); s.classList.toggle('abierto', ab); t.setAttribute('aria-expanded', ab); t.lastChild.textContent = ab ? 'Ocultar el plano' : 'Ver el plano'; dibujar(); }
});
document.addEventListener('keydown', ev => {
  if (!PANTALLAS_VENTA.includes(SCREEN)) return;
  if (ev.key === 'Escape' && PRESENTAR && !$('#capas > *') && !$('.globo') && !$('details.menu-mas[open]')) { ev.preventDefault(); ev.stopImmediatePropagation(); PRESENTAR = false; ruta(); aviso('Saliste del modo presentar.'); return; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter' && !$('#capas > *')) { const b = $('#siguiente'); /* firmar no tiene atajo: se toca a propósito */ if (b && b.getAttribute('aria-disabled') !== 'true') { ev.preventDefault(); ev.stopImmediatePropagation(); b.click(); } }
});
