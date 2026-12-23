/* =====================================================================
   10. PLANOGRAMAS (3.4) y su panel de control
   ===================================================================== */
const BORR = {}; // borradores en curso, por sede y cara
function prodsDe(P, modo) {
  const kb = SD.id + ':' + P.k;
  if (modo === 'borrador' && P.sug && !BORR[kb]) BORR[kb] = SUG_G9.map((s, i) => ({ p: s.p, pct: s.sug, ventas: s.res ? 0 : P.prods[i].ventas, res: s.res }));
  if (modo === 'borrador' && !BORR[kb]) BORR[kb] = P.prods.map(p => Object.assign({}, p));
  return modo === 'borrador' ? BORR[kb] : P.prods;
}
function pPlan(k, modo, q) {
  const B = base();
  if (!carasPlan().length) return vacioSede('con planograma', 'plan');
  if (!SD.plan.length || (k && E(k) && !SD.plan.some(p => p.k === k) && carasPlan().some(e => e.k === k))) return pNuevoPlan(new URLSearchParams(k && E(k) ? { tipo: E(k).tipo, cara: k } : {}));
  const P = SD.plan.find(p => p.k === k) || SD.plan[0]; k = P.k;
  const borrador = P.etapa === 'borrador' || modo === 'borrador', ps = prodsDe(P, borrador ? 'borrador' : null), ubicar = q.get('ubicar') === '1';
  const lista = `<nav class="lista-caras" aria-label="Caras que llevan planograma">${SD.plan.map(p => `<a href="${B}/planogramas/${p.k}" data-marca="${p.k}" ${p.k === k ? 'aria-current="page"' : ''}><b class="medio">${esc(E(p.k).n)}</b><span class="fila envuelve"><span class="t-chico c2">Versión ${p.v}</span><span class="punto ${['revisar', 'corregir', 'armar'].includes(p.etapa) ? 'punto-urgente' : p.etapa === 'bien' ? 'punto-ok' : 'punto-hueco'} t-chico">${NOMBRE_EP[p.etapa]}</span></span></a>`).join('')}${carasPlan().filter(e => !SD.plan.some(p => p.k === e.k)).map(e => `<div class="lc-sin" data-marca="${e.k}"><b class="medio">${esc(e.n)}</b><span class="fila envuelve"><span class="ins ins-sinplan"><svg viewBox="0 0 12 12" aria-hidden="true">${formaEstado('sinplan', 6, 6, 5)}</svg>Sin planograma</span>${enlace('Crear', `${B}/planogramas/nuevo?tipo=${e.tipo}&cara=${e.k}`, { attrs: `aria-label="Crear el planograma de la ${esc(e.n)}"` })}</span></div>`).join('')}</nav>`;
  const donde = `<div class="mini-mapa"><div class="fila envuelve"><h3 class="t-chico semi">Dónde queda</h3><span class="t-chico c2">${esc(E(k).n)}: ${esc(mueble(E(k).m).donde).toLowerCase()}</span></div><div class="mt-2" data-plano="mini" data-meta="${E(k).m}" data-accion="1"></div><p class="t-rotulo c2 mt-1">Toca un mueble para ver su planograma. Al pasar por la lista, se marca aquí.</p></div>`;
  const vers = borrador ? `borrador de la versión ${P.etapa === 'borrador' ? P.v : P.v + 1}` : `versión ${P.v}, ${P.rige ? 'rige desde el ' + f(P.rige) : 'publicada el ' + f(P.desde)}`;
  const vacioCara = !ps.filter(p => !p.res).length;
  const accCab = btn('Nuevo planograma', { href: `${B}/planogramas/nuevo`, v: 'pri', ic: 'mas', id: 'nuevo-plan' });
  const accCara = borrador ? `<span class="t-chico c2">Rige desde el <b>${f('2027-01-05')}</b></span>` + btn('Publicar', { v: 'pri', tam: 'chico', ic: 'enviar', attrs: `data-publicar="${k}"`, dis: vacioCara ? 'Agrega al menos un producto.' : '' }) : btn('Nueva versión de esta cara', { href: `${B}/planogramas/${k}/borrador`, ic: 'lapiz', tam: 'chico' });
  const otras = SD.plan.filter(p => p.k !== k && p.prods.length).sort((a, b) => (E(b.k).tipo === E(k).tipo) - (E(a.k).tipo === E(k).tipo));
  const vacioPlan = `<div class="vacio plan-vacio"><span class="vacio-ic">${ic('grilla', 20)}</span><h3>Agrega los productos de esta cara</h3><p>Está vacía y en borrador: no llega a la tienda hasta que la publiques.</p>
    <div class="fila envuelve" style="justify-content:center">${btn('Agregar productos', { v: 'pri', ic: 'mas', id: 'agregar-vacio', attrs: 'data-agregar-prod="1" aria-haspopup="dialog"' })}</div>
    <details class="plegado copiar"><summary>${ic('der')}Copiar de otra cara</summary><div class="plegado-cuerpo"><p class="t-chico c2">Trae sus productos y su reparto al borrador; después los cambias.</p>${otras.map(p => btn(`${E(p.k).cod}, ${esc(E(p.k).n)}, versión ${p.v}`, { tam: 'chico', attrs: `data-copiar-de="${p.k}" data-copiar-a="${k}"` })).join('')}</div></details></div>`;
  const herr = `<div class="herr" role="toolbar" aria-label="Herramientas del planograma">${btn('Agregar productos', { ic: 'mas', tam: 'chico', attrs: 'data-agregar-prod="1" aria-haspopup="dialog"' })}${btn('Ubicar en la cara', { ic: 'mover', tam: 'chico', attrs: `data-ir="${B}/planogramas/${k}${modo ? '/' + modo : ''}${ubicar ? '' : '?ubicar=1'}" aria-pressed="${ubicar}"` })}
     ${btn('Sugerir el reparto', { ic: 'sugerir', tam: 'chico', href: `${B}/planogramas/${k}/sugerir`, attrs: modo === 'sugerir' ? 'aria-current="page"' : '' })}${btn('Guía numerada', { ic: 'imprimir', tam: 'chico', href: `${B}/planogramas/${k}/guia` })}${btn('Historial', { ic: 'historial', tam: 'chico', attrs: `data-historial="${k}" aria-haspopup="dialog"` })}</div>`;
  const filas = ps.filter(p => p.pct > 0).map((p, i) => { const dif = p.res ? null : p.ventas - p.pct;
    return `<tr><td><span class="nro-prod ${p.res ? 'pc-res' : 'pc-' + (i % 4)}">${p.res ? '+' : i + 1}</span></td><td>${esc(p.p)}</td>
     <td class="num">${ubicar && !p.res ? `<span class="paso-num" role="group" aria-label="Frentes de ${esc(sinEj(p.p))}"><button type="button" data-frente="${i}" data-d="-1" aria-label="Un frente menos">${ic('menos')}</button><input readonly value="${frentes(p.pct)}" aria-label="Frentes por entrepaño"><button type="button" data-frente="${i}" data-d="1" aria-label="Un frente más">${ic('mas')}</button></span>` : p.res ? '—' : frentes(p.pct)}</td>
     <td class="num">${pct(p.pct)}</td><td class="num">${p.res ? '—' : pct(p.ventas)}</td><td class="num ${dif > 3 ? 'dif-mas semi' : ''}">${dif == null ? '—' : pp(dif)}</td></tr>`; }).join('');
  let panel = '';
  if (modo === 'sugerir') {
    const med = q.get('medir') || 'mezcla';
    panel = `<section class="tarjeta" aria-labelledby="sug-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="sug-tit">Sugerir el reparto según ventas</h2><p class="t-chico c2">Cambia el borrador, no lo publicado. Lo publicas tú, con una fecha.</p></div><span class="ins ins-neutro">Solo administración</span></div>
     <div class="tarjeta-cuerpo pila"><div class="fila-4"><div class="pila-2"><span class="campo-rot" id="medir-rot">Qué se mide</span><div class="chips" role="radiogroup" aria-labelledby="medir-rot">${[['unidades', 'Unidades'], ['pesos', 'Pesos'], ['mezcla', 'Mitad unidades y mitad pesos']].map(([v, t]) => `<a class="chip" role="radio" aria-checked="${med === v}" href="${B}/planogramas/${k}/sugerir?medir=${v}" ${med === v ? 'aria-current="true"' : ''}>${t}</a>`).join('')}${btn('Margen', { tam: 'chico', dis: 'Hace falta que el ERP mande el costo de cada producto.' })}</div></div>
      <div class="pila-2"><span class="campo-rot">Periodo</span><span>Últimas 13 semanas: del 16 sep 2026 al 15 dic 2026, 91 de 91 días con datos</span></div></div>
      <div class="alerta">${ic('info')}<div class="crece">Topes: mínimo 10 % y máximo 35 % por producto, y una reserva del 5 % para productos nuevos. ${enlace('Cambiar en Configuración', '#config/ajustes')}</div></div>
      <div class="tabla-env"><table class="tabla"><thead><tr><th>Producto</th><th class="num">Hoy</th><th class="num">Sugerido</th><th class="num">Diferencia</th><th>Por qué</th></tr></thead><tbody>${SUG_G9.map(p => `<tr><td class="medio">${p.p}</td><td class="num">${p.hoy ? pct(p.hoy) : '—'}</td><td class="num semi">${pct(p.sug)}</td><td class="num">${pp(p.sug - p.hoy)}</td><td class="t-chico c2">${p.porque}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total de la cara</td><td class="num">100 %</td><td class="num">100 %</td><td></td><td></td></tr></tfoot></table></div></div>
     <div class="tarjeta-pie">${btn('Cerrar', { href: `${B}/planogramas/${k}`, v: 'fantasma' })}<span class="empuja"></span>${btn('Pasar al borrador', { href: `${B}/planogramas/${k}/borrador`, v: 'pri', id: 'pasar-borrador' })}</div></section>`;
  }
  const html = cab('Planogramas', `Solo los muebles que llevan planograma en ${esc(SD.n)}: ${plural(carasPlan().length, 'cara', 'caras')}.`, accCab)
   + `<div class="plan-grid"><section class="tarjeta col-caras" aria-label="Caras con planograma">${donde}${lista}</section>
      <div class="col"><section class="tarjeta" aria-labelledby="cara-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="cara-tit">${esc(E(k).n)} <span class="cod">${E(k).cod}</span></h2><p class="t-chico c2">${vers}</p></div><span class="punto ${borrador ? 'punto-hueco' : ['revisar', 'corregir', 'armar'].includes(P.etapa) ? 'punto-urgente' : 'punto-tinta'} t-chico">${borrador ? 'Borrador' : NOMBRE_EP[P.etapa]}</span><div class="cara-acc">${accCara}${menuCara(B, P)}</div></div>
       ${herr}<div class="tarjeta-cuerpo pila">${ubicar ? `<div class="alerta">${ic('mover')}<div class="crece">Cambia los frentes de cada producto con − y +. Cada frente es el 5 % de la cara; el que sigue en la guía cede o recibe el espacio.</div></div>` : ''}${vacioCara ? vacioPlan : caraPlan(ps)}
        ${vacioCara ? '' : `<div><h3>Guía numerada</h3><div class="tabla-env mt-2"><table class="tabla"><thead><tr><th style="width:var(--e-8)"><span class="vh">Número</span></th><th>Producto</th><th class="num">Frentes por entrepaño</th><th class="num">De la cara</th><th class="num">De las ventas ${def('De las ventas', 'Su parte de las ventas de esta cara en las últimas 13 semanas, mitad unidades y mitad pesos, según el ERP.')}</th><th class="num">Diferencia</th></tr></thead><tbody>${filas}</tbody>
         <tfoot><tr><td></td><td>Total, ${ENTREPANOS} entrepaños</td><td class="num">${ps.filter(p => !p.res).reduce((a, p) => a + frentes(p.pct), 0)} de ${FRENTES_POR_ENTREPANO}</td><td class="num">${pct(ps.reduce((a, p) => a + p.pct, 0))}</td><td class="num">100 %</td><td></td></tr></tfoot></table></div>
         <p class="t-chico c2 mt-2">Diferencia: lo que vende menos lo que ocupa, en puntos. Una cifra alta dice que el producto rinde más que su espacio.</p></div>`}
        <div>${enlace('Ver cómo va en el Panel de planogramas', `${B}/planogramas/panel?c=${k}#armado`)}</div></div></section>${panel}</div></div>`;
  return marco(html, { sede: 1, tab: 'plan', ayuda: 'plan' });
}
function pPanelP(q) {
  const B = base();
  if (!carasPlan().length) return vacioSede('con planograma', 'panelp');
  const gr = GRUPO[q.get('grupo')] ? q.get('grupo') : '', busca = (q.get('q') || '').toLowerCase(), orden = q.get('orden') || 'etapa';
  const link = o => { const p = new URLSearchParams(q); p.delete('c'); p.delete('como'); Object.entries(o).forEach(([k, v]) => v ? p.set(k, v) : p.delete(k)); const s = p.toString(); return `${B}/planogramas/panel${s ? '?' + s : ''}`; };
  const sel = SD.plan.find(p => p.k === q.get('c')) || SD.plan.find(p => p.etapa === 'revisar') || SD.plan.find(p => ['nosepudo', 'corregir', 'armar'].includes(p.etapa));
  let rev = `<section class="tarjeta" id="armado" aria-labelledby="armp-tit"><div class="tarjeta-cab"><h2 id="armp-tit">Revisar el armado</h2></div>${vacio('hecho', 'Nada por revisar', '')}</section>`;
  if (sel) {
    const fotoTxt = sel.hora ? 'hoy a las ' + sel.hora : f(sel.etapa === 'corregir' ? sel.pedida : sel.desde);
    rev = `<section class="tarjeta" id="armado" aria-labelledby="armp-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="armp-tit">Revisar el armado</h2><div class="t-chico c2">${nomCod(sel.k)}, versión ${sel.v}</div></div><span class="ins ins-neutro">${NOMBRE_EP[sel.etapa]}</span></div><div class="tarjeta-cuerpo pila">
     <div class="lado-a-lado"><figure><div class="tarjeta-cuerpo">${caraPlan(sel.prods, { chica: true })}</div><figcaption><b>La guía</b>, versión ${sel.v}</figcaption></figure>
      ${['revisar', 'bien', 'corregir'].includes(sel.etapa) ? `<figure class="foto"><div class="tarjeta-cuerpo est-dibujo">${caraPlan(sel.prods, { chica: true, foto: true, desorden: sel.etapa === 'corregir' })}</div><figcaption><b>La foto de ${SD.monta}</b>, ${fotoTxt}</figcaption></figure>` : `<figure><div class="sin-foto">Todavía no hay foto</div><figcaption>La foto de ${SD.monta}</figcaption></figure>`}</div>
     ${sel.etapa === 'revisar' ? `<label class="campo"><span>Si hay que corregir, el motivo</span><span class="selector"><select class="entrada" id="motivo-p"><option>Productos fuera de lugar</option><option>Falta un producto</option><option>La foto no se ve bien</option></select>${ic('abajo')}</span></label><div class="fila envuelve">${btn('Armado bien', { v: 'pri', ic: 'ok', attrs: `data-aprobarp="${sel.k}"` })}${btn('Hay que corregir', { attrs: `data-corregir="${sel.k}"` })}</div>`
                : sel.etapa === 'nosepudo' ? `<div class="alerta alerta-error">${ic('error')}<div class="crece"><b>No se pudo armar: ${sel.motivo.toLowerCase()}</b>Lo avisó ${SD.monta} el ${f(sel.pedida)}.</div></div><div class="fila envuelve">${btn('Volver a mandarlo a armar', { v: 'pri', tam: 'chico', attrs: `data-rearmarp="${sel.k}"` })}</div>`
      : sel.etapa === 'corregir' ? `<div class="alerta">${ic('alerta')}<div class="crece"><b>Pediste corregir el ${f(sel.pedida)}</b>${sel.motivo}: los productos quedaron en otro orden.</div></div>` : sel.etapa === 'armar' ? `<div class="alerta">${ic('reloj')}<div class="crece"><b>Publicado el ${f(sel.desde)}, ${haceDias(dias(sel.desde, HOY))} sin armar</b>Le toca a ${SD.monta}.</div></div>` : ''}
     <div class="pila-2"><span class="t-chico c2">También:</span><div class="chips">${SD.plan.filter(p => p !== sel && ['revisar', 'armar', 'corregir', 'bien'].includes(p.etapa)).map(p => `<a class="chip" href="${B}/planogramas/panel?c=${p.k}#armado">${esc(E(p.k).n)}<span class="n">${NOMBRE_EP[p.etapa]}</span></a>`).join('')}</div></div></div></section>`;
  }
  let lista = SD.plan.slice();
  if (gr) lista = lista.filter(p => fraseP(p).g === gr);
  if (busca) lista = lista.filter(p => (E(p.k).n + ' ' + E(p.k).cod + ' ' + p.prods.map(x => x.p).join(' ')).toLowerCase().includes(busca));
  const cmp = { cara: p => E(p.k).n, etapa: p => ETAPAS_P.findIndex(x => x[0] === p.etapa), desde: p => p.desde }[orden.replace('-', '')] || (p => p.etapa);
  lista.sort((a, b) => (cmp(a) < cmp(b) ? -1 : cmp(a) > cmp(b) ? 1 : 0) * (orden.startsWith('-') ? -1 : 1));
  const th = (c, t) => { const act = orden.replace('-', '') === c, desc = orden.startsWith('-'); return `<th ${act ? `aria-sort="${desc ? 'descending' : 'ascending'}"` : ''}><button type="button" class="orden" data-ir="${link({ orden: act && !desc ? '-' + c : c })}#lista">${t}${ic(act ? (desc ? 'ordenAbajo' : 'ordenArriba') : 'orden')}</button></th>`; };
  const CP = cuentaP(), linkG = g => `${link({ grupo: gr === g ? '' : g })}#lista`, hrefP = x => `${B}/planogramas/${x.k}`;
  const tableroP = () => tableroA('¿Cómo van tus planogramas?', 'Cada cara que lleva planograma está en una sola columna. Lo de «Te toca a ti» lleva su botón.', {
    tu: { n: CP.tu.length, unidad: CP.tu.length === 1 ? 'cara' : 'caras', items: CP.tu.map((x, i) => tarjetaTu(x, 'p', i, hrefP(x))), vacio: 'Nada por hacer hoy.' },
    otros: { n: CP.otros.length, unidad: CP.otros.length === 1 ? 'cara' : 'caras', items: CP.otros.slice(0, 4).map(x => tarjetaOtro(x, 'p', hrefP(x))), vacio: 'Nadie tiene nada pendiente.', mas: CP.otros.length ? `<div class="col-g-pie">${enlace('Ver en la lista', linkG('otros'))}</div>` : '' },
    bien: { n: CP.bien.length, unidad: CP.bien.length === 1 ? 'cara' : 'caras', items: CP.bien.slice(0, 3).map(x => itemG(nomX(x), hrefP(x), x.t, menuDe(x, 'p'))), vacio: 'Todavía ninguna.', mas: CP.bien.length > 3 ? `<div class="col-g-pie">${enlace(`Ver todas (${CP.bien.length})`, linkG('bien'))}</div>` : '' } }, '');
  const sinL = gr && gr !== 'tu' ? [] : carasPlan().filter(e => !SD.plan.some(p => p.k === e.k) && (!busca || (e.n + ' ' + e.cod).toLowerCase().includes(busca)));
  const html = cab('Panel de planogramas', `En ${esc(SD.n)}, ${fraseCuenta(CP, 'cara lleva planograma', 'caras llevan planograma')}.`, btn('Exportar CSV', { ic: 'bajar', attrs: 'data-exportar="planogramas"' }))
   + pastillasHTML('p') + tableroP() + `
   <div class="dos-col mt-6"><div class="col">
     <section class="tarjeta" id="lista" aria-labelledby="pl-tit"><div class="tarjeta-cab"><h2 id="pl-tit">Planogramas${gr ? ': ' + GRUPO[gr].t.toLowerCase() : ''}</h2>${gr ? `<span class="empuja">${enlace('Quitar el filtro', `${B}/planogramas/panel#lista`)}</span>` : ''}<span class="t-chico c2"><span data-tabla-caras="${lista.length + sinL.length}">${plural(lista.length + sinL.length, 'cara', 'caras')}</span>${gr || busca ? ' en esta vista' : `: ${SD.plan.length} con planograma y ${sinL.length} sin planograma todavía`}.</span></div>
      <div class="tabla-herr"><label class="con-icono">${ic('buscar')}<span class="vh">Buscar cara o producto</span><input class="entrada" type="search" placeholder="Buscar cara o producto…" value="${esc(busca)}" data-filtrar="${B}/planogramas/panel" data-qs="${esc(link({ q: '' }).split('?')[1] || '')}" autocomplete="off"></label></div>
      ${lista.length || sinL.length ? `<div class="tabla-env"><table class="tabla"><thead><tr>${th('cara', 'Cara')}<th>Productos</th>${th('desde', 'Desde')}${th('etapa', 'Qué pasa')}</tr></thead><tbody>${lista.map(p => `<tr><td class="celda-nombre"><a href="${B}/planogramas/${p.k}">${esc(E(p.k).n)}</a><div class="cod">${E(p.k).cod}, versión ${p.v}</div></td><td class="t-chico">${p.prods.length} productos</td><td class="t-chico">${p.rige ? 'rige el ' + f(p.rige) : f(p.desde)}</td><td>${(x => insG(x.g, x.t))(fraseP(p))}</td></tr>`).join('')}${sinL.map(e => `<tr><td class="celda-nombre"><a href="${B}/planogramas/nuevo?tipo=${e.tipo}&cara=${e.k}">${esc(e.n)}</a><div class="cod">${e.cod}, sin planograma</div></td><td class="t-chico c2">Ninguno todavía</td><td class="t-chico c2">—</td><td>${insG('tu', 'Crear su planograma')}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">${plural(lista.length + sinL.length, 'cara', 'caras')}</td></tr></tfoot></table></div>`
        : vacio('buscar', 'Ningún planograma coincide', '', btn('Quitar los filtros', { href: `${B}/planogramas/panel#lista`, tam: 'chico' }))}</section>
     ${bloqueHecho('p')}</div><div class="col">${rev}
     ${SD.plan.some(p => p.sug) ? `<section class="tarjeta" aria-labelledby="sug-p"><div class="tarjeta-cab"><h2 id="sug-p">Sugerencias de reparto por revisar</h2></div><div class="tarjeta-cuerpo pila">${SD.plan.filter(p => p.sug).map(p => `<div class="fila-4"><div class="crece"><b>${esc(E(p.k).n)}</b><div class="t-chico c2">3 productos cambian de tamaño según las ventas de 13 semanas.</div></div>${btn('Revisar', { href: `${B}/planogramas/${p.k}/sugerir`, tam: 'chico' })}</div>`).join('')}</div></section>` : ''}</div></div>`;
  return marco(html, { sede: 1, tab: 'panelp', ayuda: 'panelp' });
}

/* =====================================================================
   11. DISEÑAR EL PLANO (3.5): solo diseño, nada de vender
   ===================================================================== */
const COMUNES = ['Góndola doble', 'Punta de góndola', 'Nevera de puertas', 'Góndola mural', 'Exhibidor de piso'];
const DEMAS = ['Robatope', 'Ristra', 'Exhibidor en cruz', 'Impulsador de marca', 'Puesto de impulso', 'Vitrina', 'Isla', 'Canasta de caja', 'Congelador horizontal'];
let DZOOM = 1, PONER = null;
const MM0 = () => ({ base: 'Exhibidor de piso', ancho: 100, fondo: 40, alto: 190, entrepanos: 4, modulos: 1, nombre: 'Exhibidor de café', venta: true, plan: false, caras: 1 });
let MM = MM0();
const BASES = [['Góndola doble', 'Dos caras, con entrepaños a los dos lados'], ['Punta de góndola', 'La cabecera de un pasillo'], ['Exhibidor de piso', 'Suelto, en un pasillo o una entrada'], ['Nevera de puertas', 'Con puertas de vidrio'], ['Isla', 'Baja, se ve desde todos los lados']];
function pDiseno(sel, q) {
  if (q.get('para') === 'plan') VOLVER_PLAN = q.get('tipo') || 'todos';
  const B = base(), vacio_ = !SD.muebles.length && !q.get('copia') && !q.get('empezar');
  if (sel === 'nuevo') return pMedida(q);
  const cat = `<section class="tarjeta" aria-labelledby="cat-tit"><div class="tarjeta-cab"><h2 id="cat-tit">Muebles</h2></div><div class="tarjeta-cuerpo pila">
     <div><h3 class="t-chico c2 medio">Los más usados</h3><div class="pila-2 mt-2">${COMUNES.map(t => `<button type="button" class="cat-item" data-poner="${t}" aria-pressed="${PONER === t}">${planta(t)}${t}</button>`).join('')}</div></div>
     <details class="plegado"><summary>${ic('der')}Ver los demás (${DEMAS.length})</summary><div class="plegado-cuerpo">${DEMAS.map(t => `<button type="button" class="cat-item" data-poner="${t}" aria-pressed="${PONER === t}">${planta(t)}${t}</button>`).join('')}</div></details>
     <div><div class="fila"><h3 class="t-chico c2 medio crece">Tus muebles a medida</h3>${enlace('Ver todos', `${B}/diseno/medida`)}</div><div class="pila-2 mt-2">${SD.muebles.filter(m => m.aMedida).map(m => `<a class="cat-item" href="${B}/diseno/${m.id}">${planta('Isla')}${esc(m.n)}</a>`).join('') || '<p class="t-chico c2">Todavía ninguno.</p>'}</div></div>
     ${btn('Crear un mueble a medida', { href: `${B}/diseno/nuevo`, ancho: true, ic: 'regla' })}</div></section>`;
  let lienzo;
  if (vacio_) lienzo = `<section class="tarjeta lienzo" aria-label="Plano vacío">${vacio('lapiz', `${esc(SD.n)} todavía no tiene plano`, 'Pon los muebles donde se exhibe. En cada uno marcas si se vende, si lleva planograma o las dos cosas.', btn('Dibujar el primer mueble', { href: `${B}/diseno?empezar=1`, v: 'pri', ic: 'lapiz' }) + btn('Empezar copiando el plano de EJEMPLO', { href: `${B}/diseno?copia=1`, ic: 'duplicar' }))}</section>`;
  else lienzo = `<section class="tarjeta" aria-label="Plano de la sede"><div class="plano-herr"><div class="zoom" role="group" aria-label="Acercar o alejar"><button type="button" data-zoom="-1" aria-label="Alejar">${ic('menos')}</button><button type="button" data-zoom="0" aria-label="Encajar el plano">${ic('ampliar')}</button><button type="button" data-zoom="1" aria-label="Acercar">${ic('mas')}</button></div>
      ${sel && mueble(sel) ? btn('Rotar', { tam: 'chico', ic: 'rotar', attrs: `data-rotar="${sel}"` }) + btn('Duplicar', { tam: 'chico', ic: 'duplicar', attrs: `data-duplicar="${sel}"` }) : ''}
      <ul class="leyenda t-chico empuja"><li><span class="muestra muestra-elegido" aria-hidden="true"></span>Se vende</li><li><span class="muestra muestra-apartado" aria-hidden="true" style="border-color:var(--c-texto-2);background:var(--c-superficie)"></span>Lleva planograma</li></ul></div>
     ${PONER ? `<div class="tabla-resumen t-chico">${ic('info')} Toca el plano donde va el ${esc(PONER.toLowerCase())}, o ${enlace('ponlo en el centro', null, { attrs: `data-poner-centro="1"` })}.</div>` : ''}
     <div class="plano-caja lienzo" data-lienzo="1"><div data-plano="diseno" data-tipo="${VOLVER_PLAN && VOLVER_PLAN !== 'todos' ? VOLVER_PLAN : ''}" data-sel="${sel || ''}" data-copia="${q.get('copia') ? 1 : 0}"></div></div>
     <div class="plano-pie t-chico c2">Toca un mueble para elegirlo. Muévelo con las flechas del teclado (10 cm) o con Mayús y las flechas (50 cm); también arrastrándolo. ${enlace('Atajos de teclado', null, { ic: 'teclado', attrs: 'data-r12="atajos" aria-haspopup="dialog"' })}</div>
     <details class="plegado lista-muebles"><summary>${ic('der')}Elegir el mueble de una lista</summary><div class="plegado-cuerpo"><ul>${SD.muebles.map(m => `<li><a href="${B}/diseno/${m.id}" ${m.id === sel ? 'aria-current="true"' : ''}><span>${esc(m.n)}</span><span class="t-chico c2">${m.uso === 'venta' ? (m.plan2 ? 'Se vende y lleva planograma' : 'Se vende') : 'Lleva planograma'}</span></a></li>`).join('')}</ul></div></details></section>`;
  let der = '';
  if (sel && mueble(sel)) { const m = mueble(sel), plan = m.uso === 'planograma' || m.plan2, venta = m.uso === 'venta';
    der = `<section class="tarjeta" aria-labelledby="m-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="m-tit">${esc(m.n)}</h2><span class="cod">${m.id}</span></div>${m.aMedida ? '<span class="ins ins-neutro">A medida</span>' : ''}</div><div class="tarjeta-cuerpo pila">
     <dl class="kv"><dt>Tipo</dt><dd>${m.tipoN || TIPO[m.tipo].n.replace(', por cara', '')}</dd><dt>Medidas</dt><dd>${m.med || TIPO[m.tipo].med}</dd><dt>Caras</dt><dd>${m.lados ? 2 : 1}</dd><dt>Dónde</dt><dd>${esc(m.donde)}</dd><dt>Posición</dt><dd>${miles(m.x * 100)} × ${miles(m.y * 100)} cm</dd></dl>
     ${apodoCampo(m)}
     <fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve ${def('Para qué sirve', 'Decide en cuál camino aparece: Vender espacios, Planogramas o los dos.')}</legend>
      <label class="casilla"><input type="checkbox" ${venta ? 'checked' : ''} data-uso="venta" data-m="${m.id}"><span><b class="medio">Se vende</b><br><span class="t-chico c2">Aparece en Vender espacios, con su tarjeta de venta.</span></span></label>
      <label class="casilla"><input type="checkbox" ${plan ? 'checked' : ''} data-uso="plan" data-m="${m.id}"><span><b class="medio">Lleva planograma</b><br><span class="t-chico c2">Aparece en Planogramas: tú decides qué va.</span></span></label></fieldset>
     <div class="pila-2"><span class="campo-rot">Mover 10 cm</span><div class="flechas">${[['arriba', 'Arriba', 0, -1], ['izq', 'Izquierda', -1, 0], ['abajo', 'Abajo', 0, 1], ['der', 'Derecha', 1, 0]].map(([n, t, dx, dy]) => btn(t, { solo: true, tam: 'chico', ic: { arriba: 'ordenArriba', abajo: 'ordenAbajo', izq: 'izq', der: 'der' }[n], attrs: `data-mover="${m.id}" data-dx="${dx}" data-dy="${dy}"` })).join('')}</div></div>
     <p class="t-chico c2">Aquí no se vende nada: para vender o armar, usa las pestañas de arriba.</p>${btn('Eliminar el mueble', { v: 'peligro', ic: 'borrar', attrs: `data-eliminar="${m.id}" aria-haspopup="dialog"` })}</div></section>`; }
  else if (!vacio_) der = `<section class="tarjeta" aria-label="Mueble elegido">${vacio('grilla', 'Toca un mueble', 'Aquí ves sus medidas y marcas si se vende, si lleva planograma o las dos cosas.')}</section>`;
  const guia = vacio_ ? `<section class="tarjeta guia mt-0" aria-label="Configuración inicial"><b>Configuración inicial</b><span class="c2">4 de 5 pasos</span><span class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="4" aria-label="Pasos hechos"><i style="width:80%"></i></span><span><span class="ins ins-neutro">Estás aquí</span> dibuja el plano de ${esc(SD.n)}</span><span class="empuja t-chico c2">Falta: activar el plan para registrar contratos</span></section>
     <section class="alerta mt-4" aria-label="Primera vez en esta pantalla" data-tira="1">${ic('info')}<div class="crece"><b>Primera vez aquí</b>1. Elige un mueble del catálogo o crea uno a medida. 2. Ponlo en el plano y muévelo con las flechas. 3. Marca si se vende, si lleva planograma o las dos cosas.</div>${btn('Cerrar estos pasos', { v: 'fantasma', tam: 'chico', solo: true, ic: 'cerrar', attrs: 'data-cerrar-tira="1"' })}</section><div class="mt-6"></div>` : '';
  const html = cab('Diseñar el plano', `Solo diseño: aquí acomodas el piso de ${esc(SD.n)}. No se vende nada.`, vacio_ ? '' : btn('Deshacer', { ic: 'deshacer', attrs: 'data-deshacer-plano="1"' }) + btn('Guardar el plano', { v: 'pri', ic: 'ok', attrs: 'data-guardar-plano="1"' }) + disenoMenu(B))
   + guia + (VOLVER_PLAN && !vacio_ ? `<section class="alerta mb-4 volver-plan" aria-label="Viniste desde Nuevo planograma">${ic('info')}<div class="crece"><b>Viniste desde Nuevo planograma</b>${VOLVER_PLAN !== 'todos' ? `Resaltadas: las ${NOMBRE_TIPO_P[VOLVER_PLAN].toLowerCase().replace('góndola, por lado', 'góndolas').replace('punta de góndola', 'puntas de góndola').replace('nevera de puertas', 'neveras').replace('góndola mural', 'góndolas murales').replace('isla', 'islas')}. ` : ''}Toca el mueble, marca «Lleva planograma» y vuelve: ya aparece para crearlo.</div>${btn('Volver a Nuevo planograma', { href: `${B}/planogramas/nuevo${VOLVER_PLAN !== 'todos' ? '?tipo=' + VOLVER_PLAN : ''}`, tam: 'chico', ic: 'volver', id: 'volver-nuevo-plan' })}</section>` : '') + `<div class="tres-col ${vacio_ ? 'sin-der' : ''}">${cat}${lienzo}${der}</div>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}
function pMedida(q) {
  const B = base(), paso = +(q.get('paso') || 1);
  const pasos = ['Qué mueble es', 'Medidas', 'Nombre y para qué sirve'];
  const prog = `<ol class="pasos-asis" aria-label="Pasos">${pasos.map((t, i) => `<li class="${i + 1 < paso ? 'hecho' : ''}" ${i + 1 === paso ? 'aria-current="step"' : ''}><i>${i + 1 < paso ? ic('ok', 12) : i + 1}</i>${t}</li>`).join('')}</ol>`;
  const autoE = Math.max(2, Math.min(5, Math.floor((MM.alto - 30) / 40)));
  const medida = (k, t, min, max, ayuda) => `<div class="medida-fila"><div><b class="medio" id="rot-${k}">${t}</b><div class="t-chico c2">${ayuda || `de ${min} a ${max} cm`}</div></div>
     <span class="paso-num" role="group" aria-labelledby="rot-${k}"><button type="button" data-mm="${k}" data-d="-${k === 'entrepanos' || k === 'modulos' ? 1 : 10}" aria-label="Menos">${ic('menos')}</button><input id="in-${k}" inputmode="numeric" value="${MM[k]}" data-mm-in="${k}" data-min="${min}" data-max="${max}" aria-labelledby="rot-${k}" autocomplete="off">${k === 'entrepanos' || k === 'modulos' ? '' : '<span class="u">cm</span>'}<button type="button" data-mm="${k}" data-d="${k === 'entrepanos' || k === 'modulos' ? 1 : 10}" aria-label="Más">${ic('mas')}</button></span>
     ${k === 'entrepanos' ? `<div class="rango"><span></span><span class="t-chico">Automático: ${autoE}. Con este alto entran hasta 5.</span><span></span></div>` : k === 'modulos' ? `<div class="rango"><span></span><span class="t-chico">Ancho total: ${MM.ancho * MM.modulos} cm.</span><span></span></div>` : `<div class="rango"><span>${min}</span><input type="range" min="${min}" max="${max}" step="10" value="${MM[k]}" data-mm-in="${k}" aria-labelledby="rot-${k}"><span>${max}</span></div>`}</div>`;
  let cuerpo = '';
  if (paso === 1) cuerpo = `<fieldset class="pila-2 limpio"><legend class="campo-rot">¿A qué se parece?</legend>${BASES.map(([t, d]) => `<label class="casilla"><input type="radio" name="base" ${MM.base === t ? 'checked' : ''} data-mm-base="${t}"><span class="fila-3">${planta(t)}<span><b class="medio">${t}</b><br><span class="t-chico c2">${d}</span></span></span></label>`).join('')}</fieldset>`;
  if (paso === 2) cuerpo = `<p class="c2">En centímetros, como lo mides con el metro. El dibujo de la derecha cambia mientras escribes.</p>${medida('ancho', 'Ancho de un módulo', 60, 150)}${medida('fondo', 'Fondo', 30, 120)}${medida('alto', 'Alto', 120, 260)}<h3>Por dentro</h3>${medida('entrepanos', 'Entrepaños por cara', 2, 5, 'sin la base, de 2 a 5')}${medida('modulos', 'Módulos', 1, 6, 'de parante a parante, de 1 a 6')}`;
  if (paso === 3) cuerpo = `<label class="campo"><span>Nombre</span><input class="entrada" value="${esc(MM.nombre)}" data-mm-nombre="1" name="nombre" autocomplete="off"><span class="campo-ayuda">Como lo llaman en la tienda.</span></label>
     <fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve</legend><label class="casilla"><input type="checkbox" ${MM.venta ? 'checked' : ''} data-mm-uso="venta"><span><b class="medio">Se vende</b><br><span class="t-chico c2">Aparece en Vender espacios, con su tarjeta de venta.</span></span></label><label class="casilla"><input type="checkbox" ${MM.plan ? 'checked' : ''} data-mm-uso="plan"><span><b class="medio">Lleva planograma</b><br><span class="t-chico c2">Aparece en Planogramas.</span></span></label></fieldset>
     <div class="pila-2"><span class="campo-rot" id="caras-rot">Caras</span><div class="chips" role="radiogroup" aria-labelledby="caras-rot">${[1, 2].map(n => `<button type="button" class="chip" role="radio" aria-checked="${MM.caras === n}" data-mm-caras="${n}">${n === 1 ? 'Una cara' : 'Dos caras'}</button>`).join('')}</div></div>`;
  const sig = paso < 3 ? btn(`Siguiente: ${pasos[paso].toLowerCase()}`, { href: `${B}/diseno/nuevo?paso=${paso + 1}`, v: 'pri', id: 'siguiente' }) : btn('Crear y ponerlo en el plano', { v: 'pri', ic: 'ok', attrs: 'data-crear-mueble="1"', dis: !MM.venta && !MM.plan ? 'Marca si se vende, si lleva planograma o las dos cosas.' : '' });
  const html = cab('Crear un mueble a medida', 'Para lo que tu supermercado tiene y el catálogo no. Queda en «Tus muebles a medida» para usarlo en todas las sedes.', '', volverA('Diseñar el plano', `${B}/diseno`))
   + `<section class="tarjeta"><div class="tarjeta-cab">${prog}</div><div class="medida-grid"><div class="tarjeta-cuerpo-g pila">${cuerpo}</div><div class="tarjeta-cuerpo-g"><div class="vista3d" data-mueble3d="1">${mueble3D({ ancho: MM.ancho * MM.modulos, fondo: MM.fondo, alto: MM.alto, entrepanos: MM.entrepanos })}</div><div class="vista3d-pie t-chico"><span>Así se va a ver</span><span data-mm-resumen="1">${MM.ancho * MM.modulos} × ${MM.fondo} × ${MM.alto} cm</span></div></div></div>
     <div class="tarjeta-pie">${paso > 1 ? btn('Atrás', { href: `${B}/diseno/nuevo?paso=${paso - 1}`, ic: 'volver' }) : btn('Cancelar', { href: `${B}/diseno`, v: 'fantasma' })}<span class="empuja"></span>${sig}</div></section>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}

/* =====================================================================
   12. CONFIGURACIÓN (de todo el supermercado)
   ===================================================================== */
function pConfig(tab, q) {
  const dueno = ROL !== 'equipo';
  const T = { tarifas: 'Tarifas', equipo: 'Equipo', ajustes: 'Ajustes', conexiones: 'Conexiones', datos: 'Datos y seguridad', plan: 'Plan y cuenta' };
  const soloDueno = ['datos', 'plan'];
  if (!T[tab]) tab = 'tarifas';
  let c = '';
  if (!dueno && soloDueno.includes(tab)) c = `<section class="tarjeta">${vacio('persona', 'Esto lo ve el dueño del supermercado', 'La suscripción, la copia de seguridad, los datos del supermercado y la bitácora son del dueño.', btn('Volver a Tarifas', { href: '#config/tarifas', v: 'pri' }))}</section>`;
  else if (tab === 'tarifas') c = cfgTarifas(q);
  else if (tab === 'equipo') c = cfgEquipo(q);
  else if (tab === 'conexiones') c = cfgConexiones(q);
  else if (tab === 'datos') c = cfgDatos(q);
  else if (tab === 'plan') c = cfgPlan(q);
  else c = `<section class="tarjeta" aria-labelledby="aj-tit"><div class="tarjeta-cab"><h2 id="aj-tit">Espacio según ventas</h2><span class="ins ins-neutro">Plan pago</span><span class="t-chico c2">Lo usan «Sugerir el reparto» y «Rinde más que su espacio». Necesita la integración con el ERP encendida.</span></div>
    <table class="tabla tabla-lectura"><tbody><tr><td>Qué se mide por defecto</td><td class="medio">Mitad unidades y mitad pesos</td></tr><tr><td>Periodo</td><td class="medio">Últimas 13 semanas</td></tr><tr><td>Pedirle el costo al ERP, para el margen</td><td class="medio">Sí, todavía no llega</td></tr><tr><td>Topes por producto</td><td class="medio">Mínimo 10 % y máximo 35 %</td></tr><tr><td>Reserva para productos nuevos</td><td class="medio">5 %</td></tr><tr><td>Un producto deja de ser nuevo</td><td class="medio">A las 13 semanas con ventas</td></tr></tbody></table></section>
    ${ajustesR12(q)}
    <section class="tarjeta mt-6" aria-labelledby="ej-tit"><div class="tarjeta-cab"><h2 id="ej-tit">La sede de ejemplo</h2></div><div class="tarjeta-cuerpo fila-4"><p class="crece c2">EJEMPLO sirve para practicar: sus proveedores, marcas y contratos son inventados. Bórrala cuando tu primera sede esté lista.</p>${btn('Borrar la sede de ejemplo', { v: 'peligro', ic: 'borrar', attrs: 'data-borrar-ejemplo="1" aria-haspopup="dialog"' })}</div></section>`;
  const html = cab('Configuración', 'De todo el supermercado: vale para todas las sedes.') + `<nav class="pestanas pestanas-pagina" aria-label="Partes de la configuración">${Object.keys(T).filter(t => dueno || !soloDueno.includes(t)).map(t => `<a class="pestana" href="#config/${t}" ${tab === t ? 'aria-current="page"' : ''}>${T[t]}</a>`).join('')}</nav><div class="config-cuerpo">${c}</div>`;
  return marco(html, { ayuda: 'config' });
}

/* ── Nuevo planograma (séptima ronda): la misma lógica que Vender por tipo ──
   tipos que llevan planograma → el plano ilumina ese tipo y salen sus caras → se elige UNA cara → «Crear el planograma» */
const NOMBRE_TIPO_P = { gondola: 'Góndola, por lado', punta: 'Punta de góndola', nevera: 'Nevera de puertas', mural: 'Góndola mural', isla: 'Isla' };
const planDe = k => SD.plan.find(p => p.k === k);
let VOLVER_PLAN = null; // el tipo con el que se fue a Diseñar el plano desde aquí
function pNuevoPlan(q) {
  const B = base(); VOLVER_PLAN = null;
  if (!carasPlan().length) return vacioSede('con planograma', 'plan');
  const caras = carasPlan(), tipos = [...new Set(caras.map(e => e.tipo))];
  const tipo = q.get('tipo') && tipos.includes(q.get('tipo')) ? q.get('tipo') : null;
  const cara = q.get('cara') && E(q.get('cara')) && !planDe(q.get('cara')) ? q.get('cara') : null;
  const rq = o => { const p = new URLSearchParams(); const t = o.tipo === undefined ? tipo : o.tipo, c = o.cara === undefined ? cara : o.cara; if (t) p.set('tipo', t); if (c) p.set('cara', c); const s = p.toString(); return `${B}/planogramas/nuevo${s ? '?' + s : ''}`; };
  const sinPlan = t => caras.filter(e => e.tipo === t && !planDe(e.k));
  let col;
  if (!tipo) {
    const lista = tipos.map(t => { const n = caras.filter(e => e.tipo === t).length, s = sinPlan(t).length;
      return `<li><a class="tipo-item" href="${rq({ tipo: t, cara: null })}"><span class="crece"><b>${NOMBRE_TIPO_P[t]}</b><span class="t-chico c2">${plural(n, 'cara', 'caras')}, ${s ? `<b class="medio">${s} sin planograma</b>` : 'todas con planograma'}</span></span>${ic('der', 20)}</a></li>`; }).join('');
    col = `<section class="tarjeta col-venta" aria-labelledby="tv-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="tv-tit" tabindex="-1">¿De qué tipo de mueble es la cara?</h2><p class="t-chico c2">Al tocar un tipo, el plano ilumina esos muebles. Un planograma es de una sola cara.</p></div></div>
      <ul class="tipos">${lista}</ul><div class="otro-tipo mt-4">${enlace('¿No está tu mueble? Márcalo en Diseñar el plano', `${B}/diseno?para=plan`, { ic: 'lapiz' })}</div>${pieNuevo(B, cara)}</section>`;
  } else {
    const ks = caras.filter(e => e.tipo === tipo).sort((a, b) => (planDe(a.k) ? 1 : 0) - (planDe(b.k) ? 1 : 0));
    const fila = e => { const P = planDe(e.k);
      if (P) return `<li class="cara-op ya"><span class="crece"><b>${e.cod}</b><span class="t-chico c2">${esc(e.n)}. Ya tiene, versión ${P.v}</span></span>${btn('Nueva versión', { tam: 'chico', href: `${B}/planogramas/${e.k}/borrador`, attrs: `aria-label="Nueva versión de ${esc(e.cod)}, ${esc(e.n)}"` })}</li>`;
      const sel = cara === e.k;
      return `<li><a class="cara-op" href="${rq({ cara: sel ? null : e.k })}" aria-current="${sel}" data-cara="${e.k}" data-marca="${e.k}" aria-label="${esc(e.cod)}, ${esc(e.n)}, sin planograma${sel ? ', elegida' : ''}"><span class="codigo-caja" aria-hidden="true">${sel ? ic('ok', 16) : ''}</span><span class="crece"><b>${e.cod}</b><span class="t-chico c2">${esc(e.n)}</span></span><span class="ins ins-sinplan"><svg viewBox="0 0 12 12" aria-hidden="true">${formaEstado('sinplan', 6, 6, 5)}</svg>Sin planograma</span></a></li>`; };
    const s = sinPlan(tipo).length;
    col = `<section class="tarjeta col-venta" aria-labelledby="tv-tit"><div class="tarjeta-cab"><div class="crece">${enlace('Todos los tipos', rq({ tipo: null, cara: null }), { ic: 'volver', c2: true })}<h2 id="tv-tit" tabindex="-1">${NOMBRE_TIPO_P[tipo]}</h2><p class="t-chico c2">${plural(ks.length, 'cara', 'caras')}, ${s} sin planograma. Elige una: un planograma es de una sola cara.</p></div></div>
      <ul class="caras-op">${ks.map(fila).join('')}</ul>
      <div class="otro-tipo">${enlace('¿No está tu mueble? Márcalo en Diseñar el plano', `${B}/diseno?para=plan&tipo=${tipo}`, { ic: 'lapiz' })}</div>
      <div class="otro-tipo">${enlace('Elegir de otro tipo', rq({ tipo: null, cara: null }), { ic: 'volver' })}</div>${pieNuevo(B, cara)}</section>`;
  }
  const html = cab('Nuevo planograma', `Elige el tipo de mueble, después la cara, y créalo. Solo las caras que llevan planograma en ${esc(SD.n)}: ${caras.length}.`, '', volverA('Planogramas', `${B}/planogramas`))
    + `<div class="dos-col"><section class="tarjeta" aria-label="Plano"><div class="plano-herr"><ul class="leyenda t-chico" aria-label="Qué quiere decir cada forma"><li><span class="muestra muestra-sinplan" aria-hidden="true"></span>Sin planograma</li><li><span class="muestra muestra-conplan" aria-hidden="true"></span>Con planograma</li>${cara ? '<li><span class="muestra muestra-elegido" aria-hidden="true"></span>Elegida</li>' : ''}</ul></div>
       <div class="plano-caja"><div class="plano-svg" data-plano="nuevoplan" data-tipo="${tipo || ''}" data-elegida="${cara || ''}"></div></div>
       <div class="plano-pie t-chico c2">${tipo ? `Iluminado: ${NOMBRE_TIPO_P[tipo].toLowerCase()}. Toca una cara sin planograma para elegirla.` : 'Solo los muebles que llevan planograma. Toca uno para ver su tipo.'}</div></section>${col}</div>`;
  return marco(html, { sede: 1, tab: 'plan', ayuda: 'nuevoplan' });
}
function pieNuevo(B, cara) {
  return `<div class="vt-pie" aria-live="polite">${cara ? `<p class="semi">Elegida: ${E(cara).cod}</p><p class="t-chico c2">${esc(E(cara).n)}. Empieza vacía, en borrador: no llega a la tienda hasta que la publiques.</p>${btn('Crear el planograma', { v: 'pri', tam: 'grande', ancho: true, id: 'crear-plan', attrs: `data-crear-plan="${cara}"` })}`
    : `<p class="semi">Todavía no elegiste ninguna cara.</p><p class="t-chico c2">Las que ya tienen planograma se cambian con «Nueva versión».</p>${btn('Crear el planograma', { tam: 'grande', ancho: true, id: 'crear-plan', dis: 'Elige una cara sin planograma.' })}`}</div>`;
}
