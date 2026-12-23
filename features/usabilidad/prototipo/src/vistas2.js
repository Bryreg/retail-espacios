/* =====================================================================
   9. PANEL DE VENTAS (3.6), ficha de contrato, negociación y lámina
   ===================================================================== */
function bloqueHecho(panel) {
  const L = HECHO[SD.id + ':' + panel];
  return `<section class="tarjeta" aria-labelledby="hecho-${panel}"><div class="tarjeta-cab"><h2 id="hecho-${panel}">Hecho hoy</h2></div><div class="tarjeta-cuerpo">${L.length ? `<ul class="pila">${L.map(h => `<li class="fila"><div class="crece"><div class="t-chico">${h.t}</div><div class="t-rotulo c2">${h.hora}</div></div>${h.venta ? '' : h.fin ? '<span class="t-rotulo c2">No se deshace</span>' : h.vencido ? '<span class="t-rotulo c2">Ya no se puede deshacer</span>' : btn('Deshacer', { tam: 'chico', ic: 'deshacer', attrs: `data-deshacer="${h.id}" data-panel="${panel}"` })}</li>`).join('')}</ul>` : '<p class="t-chico c2">Todavía nada. Lo que resuelvas hoy queda aquí, con «Deshacer» durante 10 minutos.</p>'}</div></section>`;
}
function revisarArmado(m) {
  const B = base();
  if (!m) return `<section class="tarjeta" id="armado" aria-labelledby="armado-tit"><div class="tarjeta-cab"><h2 id="armado-tit">Revisar el armado</h2></div>${vacio('hecho', 'Nada por revisar', 'No hay fotos por revisar ni armados atrasados.')}</section>`;
  const c = SD.con.find(x => x.id === m.c), col = PCOLOR[c.p], nombre = PROV[c.p] || V.prov;
  const otros = SD.mon.filter(x => ['revisar', 'nosepudo', 'armar', 'otra', 'dibujo'].includes(x.e) && monVivo(x) && x.id !== m.id).map(x => `<a class="chip" href="${B}/vender/panel?m=${x.id}#armado">${esc(E(x.k).n)}<span class="n">${NOMBRE_MT[x.e]}</span></a>`).join('');
  let det;
  if (m.e === 'revisar') det = `<div class="lado-a-lado"><figure>${estante(col, null, false, nombre)}<figcaption><b>Cómo debe quedar</b></figcaption></figure><figure>${estante(col, 'Hoy, ' + m.hora, true)}<figcaption><b>La foto de ${SD.monta}</b>, hoy a las ${m.hora}</figcaption></figure></div>
    <p class="t-chico c2">Falta el cartel de arriba en la foto: compáralo antes de aprobar.</p>
    <div class="fila-4"><label class="campo crece"><span>Si pides otra foto, el motivo</span><span class="selector"><select class="entrada" id="motivo-v"><option>Falta el cartel de arriba</option><option>Productos fuera de lugar</option><option>La foto no se ve bien</option></select>${ic('abajo')}</span></label></div>
    <div class="fila envuelve">${btn('Aprobar', { v: 'pri', ic: 'ok', id: 'aprobar', attrs: `data-aprobar="${m.id}"` })}${btn('Pedir otra foto', { ic: 'camara', attrs: `data-pedir="${m.id}"` })}</div>`;
  else if (m.e === 'nosepudo') det = noSePudoHTML(m, c);
  else if (m.e === 'dibujo') det = `<div class="alerta">${ic('subir')}<div class="crece"><b>Falta la foto o el dibujo de cómo debe quedar armado</b>Súbelo y a ${SD.monta} le llega la tarea.<div class="mt-2">${btn('Subir la foto o el dibujo', { v: 'pri', tam: 'chico', ic: 'subir', attrs: `data-subir="${m.id}"` })}</div></div></div>`;
  else { const n = dias(m.e === 'armar' ? m.desde : m.pedida, HOY);
    det = `<div class="alerta">${ic('reloj')}<div class="crece"><b>${m.e === 'armar' ? `Arrancó el ${f(m.desde)} y no tiene foto, ${haceDias(n)}` : `Pediste otra foto el ${f(m.pedida)}, ${haceDias(n)}`}</b>${m.e === 'otra' ? m.motivo + '. ' : ''}Le toca a ${SD.monta}.</div></div>
     <div class="lado-a-lado"><figure>${estante(col, null, false, nombre)}<figcaption><b>Cómo debe quedar</b></figcaption></figure><figure><div class="sin-foto">Todavía no hay foto</div><figcaption>La foto de ${SD.monta}</figcaption></figure></div>
     <div>${btn('Recordarle a ' + SD.monta, { tam: 'chico', attrs: `data-hecho="${SD.id}mo-${m.id}" data-panel="v" data-txt="Le recordaste a ${SD.monta} la foto de la ${esc(E(m.k).n)}"` })}</div>`; }
  return `<section class="tarjeta" id="armado" aria-labelledby="armado-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="armado-tit">Revisar el armado</h2><div class="t-chico c2">${nomCod(m.k)}, ${esc(nombre)}</div></div><span class="ins ins-neutro">${NOMBRE_MT[m.e]}</span></div>
    <div class="tarjeta-cuerpo pila">${det}${otros ? `<div class="pila-2"><span class="t-chico c2">También por revisar:</span><div class="chips">${otros}</div></div>` : ''}</div></section>`;
}
/* La tabla de contratos: buscar, vistas, orden, total y exportar */
function filasContratos(q) {
  const vista = q.get('vista') || '', busca = (q.get('q') || '').toLowerCase().trim(), orden = q.get('orden') || 'vence';
  let L = SD.con.filter(c => etapaV(c));
  const dv = c => dias(HOY, c.h);
  if (vista === 'v7') L = L.filter(c => !c.apartado && c.d <= HOY && dv(c) >= 0 && dv(c) <= 7);
  if (vista === 'v30') L = L.filter(c => !c.apartado && c.d <= HOY && dv(c) >= 0 && dv(c) <= 30);
  if (vista === 'v90') L = L.filter(c => !c.apartado && c.d <= HOY && dv(c) >= 0 && dv(c) <= 90);
  if (vista === 'armar') L = L.filter(c => etapaV(c) === 'armar');
  if (vista === 'bajo') L = L.filter(c => !c.pct && !c.apartado && c.m < tarifa(c.k));
  if (vista === 'pct') L = L.filter(c => c.pct); // ronda 16: las participaciones de toda la sede
  if (busca) L = L.filter(c => (E(c.k).n + ' ' + E(c.k).cod + ' ' + PROV[c.p]).toLowerCase().includes(busca));
  const gr = GRUPO[q.get('grupo')] ? q.get('grupo') : '';
  if (gr) L = L.filter(c => fraseV(c).g === gr);
  const campo = orden.replace('-', ''), sig = orden.startsWith('-') ? -1 : 1;
  const val = { vence: c => c.h, espacio: c => E(c.k).n, proveedor: c => PROV[c.p], mes: c => c.m, etapa: c => ETAPAS_V.findIndex(x => x[0] === etapaV(c)) }[campo] || (c => c.h);
  L.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sig);
  return { L, vista, busca, orden, gr };
}
function venceTxt(c) {
  if (c.apartado) return `<span class="${dias(HOY, c.suelta) <= 3 ? 'urgente' : ''}">se suelta ${enDias(dias(HOY, c.suelta))}</span><div class="t-rotulo c2">${f(c.suelta)}</div>`;
  if (c.d > HOY) return `empieza ${enDias(dias(HOY, c.d))}<div class="t-rotulo c2">${f(c.d)}</div>`;
  if (c.h < HOY) return `venció<div class="t-rotulo c2">${f(c.h)}</div>`;
  const n = dias(HOY, c.h); return `<span class="${n <= 7 ? 'urgente' : ''}">${enDias(n)}</span><div class="t-rotulo c2">${f(c.h)}</div>`;
}
/* El Panel de ventas. Todo cuenta muebles vendidos (cuentaV): la frase de arriba, las columnas, la tabla y su total */
function pPanelV(q) {
  if (!vendibles().length) return vacioSede('que se vendan', 'panelv');
  const B = base(), todas = q.get('todas') === '1', sim = q.get('simular');
  const cs = SD.con.filter(c => etapaV(c));
  const T = filasContratos(q);
  const link = o => { const p = new URLSearchParams(q); p.delete('m'); p.delete('contrato'); p.delete('simular'); p.delete('como'); p.delete('pag'); Object.entries(o).forEach(([k, v]) => v ? p.set(k, v) : p.delete(k)); const s = p.toString(); return `${B}/vender/panel${s ? '?' + s : ''}`; };
  const C = cuentaV(), linkG = g => `${link({ grupo: T.gr === g ? '' : g, vista: '' })}#contratos`, ficha = x => fichaH(x.c.id);
  VOLVER_PANEL = '#' + leerHash().path + (leerHash().q.toString() ? '?' + leerHash().q : '');
  const pipe = tableroA('¿Cómo van tus ventas?', 'Cada mueble vendido está en una sola columna. Lo de «Te toca a ti» lleva su botón.', {
    tu: { n: C.tu.length, unidad: C.tu.length === 1 ? 'mueble' : 'muebles', items: (todas ? C.tu : C.tu.slice(0, 4)).map((x, i) => tarjetaTu(x, 'v', i, ficha(x))), vacio: 'Nada por hacer hoy.', mas: C.tu.length > 4 ? `<div class="col-g-pie">${todas ? enlace('Ver menos', `${B}/vender/panel`) : enlace(`Ver todos (${C.tu.length})`, `${B}/vender/panel?todas=1`)}</div>` : '' },
    otros: { n: C.otros.length, unidad: C.otros.length === 1 ? 'mueble' : 'muebles', items: C.otros.slice(0, 4).map(x => tarjetaOtro(x, 'v', ficha(x))), vacio: 'Nadie tiene nada pendiente.', mas: C.otros.length ? `<div class="col-g-pie">${enlace(C.otros.length > 4 ? `Ver los ${C.otros.length} en la tabla` : 'Ver en la tabla', linkG('otros'))}</div>` : '' },
    bien: { n: C.bien.length, unidad: C.bien.length === 1 ? 'mueble' : 'muebles', items: C.bien.slice(0, 3).map(x => itemG(nomX(x), ficha(x), x.t, menuDe(x, 'v'))), vacio: 'Todavía ninguno.', mas: C.bien.length > 3 ? `<div class="col-g-pie">${enlace(`Ver todos (${C.bien.length})`, linkG('bien'))}</div>` : '' } },
    C.fin.length ? `<span data-fin="${C.fin.length}">${insG('fin', C.fin.length === 1 ? '1 mueble ya terminó' : C.fin.length + ' muebles ya terminaron')}</span> el último mes: ${C.fin.map(x => `${nomX(x)}, el ${f(x.c.h)}`).join('; ')}. ${enlace('Ver en la tabla', linkG('fin'))}` : '');
  const pend = SD.mon.filter(m => ['revisar', 'nosepudo', 'armar', 'otra', 'dibujo'].includes(m.e) && monVivo(m));
  const msel = SD.mon.find(m => m.id === q.get('m')) || pend.find(m => m.e === 'revisar') || pend[0];
  const pl = plataHoy(), bajo = SD.con.filter(c => !c.pct && !c.apartado && c.m && c.h >= HOY && c.m < tarifa(c.k));
  const A = '2026-05-01', Z = '2027-08-31', TT = dias(A, Z), X = s => Math.max(0, Math.min(100, dias(A, s) / TT * 100));
  const meses_eje = ['2026-06-01', '2026-09-01', '2026-12-01', '2027-03-01', '2027-06-01'];
  const th = (campo, t, num) => { const act = T.orden.replace('-', '') === campo, desc = T.orden.startsWith('-');
    return `<th class="${num ? 'num' : ''}" ${act ? `aria-sort="${desc ? 'descending' : 'ascending'}"` : ''}><button type="button" class="orden" data-ir="${link({ orden: act && !desc ? '-' + campo : campo })}#contratos">${t}${ic(act ? (desc ? 'ordenAbajo' : 'ordenArriba') : 'orden')}</button></th>`; };
  const vistas = [['', 'Todos'], ['v7', 'Vence en 7 días'], ['v30', 'Vence en 30 días'], ['v90', 'Vence en 90 días'], ['armar', 'Por armar'], ['bajo', 'Bajo la tarifa'], ['pct', 'Por % de la cara']]
    .map(([v, t]) => `<a class="chip" href="${link({ vista: v, grupo: '' })}#contratos" data-chip="${v || 'todos'}" ${T.vista === v && !T.gr ? 'aria-current="true"' : ''}>${t} <span class="n">${filasContratos(new URLSearchParams(v ? { vista: v } : {})).L.length}</span></a>`).join('');
  const v30 = filasContratos(new URLSearchParams({ vista: 'v30' })).L.length;
  /* El total de la tabla: lo vigente hoy se suma; lo apartado, lo que empieza después y lo vencido va aparte. Las dos partes suman los muebles de la vista */
  const GR = agrupar(T.L), vig = T.L.filter(c => !c.apartado && c.d <= HOY && c.h >= HOY), apT = T.L.filter(c => c.apartado), futT = T.L.filter(c => !c.apartado && c.d > HOY), vencT = T.L.filter(c => !c.apartado && c.h < HOY);
  const aparte = [].concat(apT.map(c => `${E(c.k).n} apartada sin firmar (${$$(c.m)})`), futT.map(c => `${E(c.k).n}, que empieza el ${f(c.d)} (${$$(c.m)})`), vencT.map(c => `${E(c.k).n}, vencida el ${f(c.h)} (${$$(c.m)})`));
  const enVista = T.gr || T.vista || T.busca;
  const POR = 6, pags = Math.max(1, Math.ceil(GR.length / POR)), pag = Math.min(pags, Math.max(1, +(q.get('pag') || 1))), filas = GR.slice((pag - 1) * POR, pag * POR);
  let cuerpoTabla;
  if (sim === 'cargando') cuerpoTabla = `<div class="tabla-resumen" role="status">Cargando contratos…</div><div class="tarjeta-cuerpo pila" aria-hidden="true">${Array.from({ length: 6 }, () => '<span class="esq"></span>').join('')}</div>`;
  else if (sim === 'error') cuerpoTabla = `<div class="tarjeta-cuerpo"><div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>No se pudieron cargar los contratos</b>Se cortó la conexión con el servidor. Lo que ya estaba guardado no se perdió. Vuelve a intentar en un momento.<div class="mt-2">${btn('Reintentar', { href: link({}) + '#contratos', tam: 'chico', ic: 'reintentar' })}</div></div></div></div>`;
  else if (!T.L.length) cuerpoTabla = vacio('buscar', 'Ningún contrato coincide', T.busca ? `No hay contratos con «${esc(T.busca)}» en esta vista.` : 'No hay contratos en esta vista.', btn('Quitar los filtros', { href: `${B}/vender/panel#contratos`, tam: 'chico' }));
  else cuerpoTabla = `<div class="tabla-env"><table class="tabla"><caption class="vh">Contratos de ${esc(SD.n)}</caption><thead><tr>${th('espacio', 'Espacio')}${th('proveedor', 'Proveedor')}<th scope="col" style="width:26%"><span class="vh">Fechas</span><div class="eje" aria-hidden="true">${meses_eje.map(m => `<span style="left:${X(m)}%">${MES[DT(m).getUTCMonth()]}${DT(m).getUTCMonth() < 3 || m === meses_eje[0] ? ' ' + DT(m).getUTCFullYear() : ''}</span>`).join('')}</div></th>${th('vence', 'Vence')}${th('mes', 'Al mes', 1)}${th('etapa', 'Qué pasa')}</tr></thead><tbody>
     ${filas.map(({ c, cs }) => { const suma = cs.reduce((a, x) => a + (x.apartado ? x.m : alMesContratado(x)), 0), bajoT = cs.some(x => !x.pct && !x.apartado && x.m < tarifa(x.k)), deN = lineasDe(c).filter(x => etapaV(x)).length;
      const fr = cs.map(fraseV), etTxt = cs.length === 1 || new Set(fr.map(x => x.g + x.t)).size === 1 ? insG(fr[0].g, fr[0].t)
        : `<ul class="pila-2">${cs.map((x, i) => `<li>${insG(fr[i].g, `${fr[i].t}, ${x.cod || E(x.k).cod}`)}</li>`).join('')}</ul>`;
      return `<tr><td class="celda-nombre ${cs.length > 1 ? 'varios' : ''}"><a href="${T.vista === 'pct' ? fichaH(c.id, '?ver=cara') : fichaH(c.id)}">${cs.length > 1 ? plural(cs.length, 'mueble', 'muebles') : esc(E(c.k).n) + (T.vista === 'pct' && c.pct ? `, el ${c.pct} %` : '')}</a><div class="cod">${cs.map(x => x.cod || E(x.k).cod).join(', ')}</div>${deN > cs.length ? `<div class="t-rotulo c2">${cs.length} de los ${deN} muebles de su contrato</div>` : ''}</td><td>${[...new Set(cs.map(x => x.p))].length > 1 ? `<span class="medio">${[...new Set(cs.map(x => x.p))].length} proveedores</span><div class="t-rotulo c2">${[...new Set(cs.map(x => sinEj(PROV[x.p])))].join(', ')}</div>` : PROV[c.p]}</td>
      <td>${cs.map(x => `<div class="linea ${cs.length > 1 ? 'mt-1' : ''}" role="img" aria-label="${esc((cs.length > 1 ? (x.cod || E(x.k).cod) + ': ' : '') + 'del ' + f(x.d) + ' al ' + f(x.h))}" title="${esc((cs.length > 1 ? (x.cod || E(x.k).cod) + ': ' : '') + 'del ' + f(x.d) + ' al ' + f(x.h))}"><i class="${x.apartado ? 'ap' : x.d > HOY ? 'fut' : ''}" style="left:${X(x.d)}%;width:${Math.max(1, X(x.h) - X(x.d))}%"></i><b style="left:${X(HOY)}%"></b></div>`).join('')}${new Set(cs.map(x => x.d + x.h)).size > 1 ? '<div class="t-rotulo c2 mt-1">Fechas distintas por mueble</div>' : ''}</td>
      <td class="t-chico">${cs.length > 1 && new Set(cs.map(x => x.h)).size > 1 ? (() => { const x = cs.filter(y => y.h >= HOY).sort((a, b) => a.h < b.h ? -1 : 1)[0] || c; return `${venceTxt(x)}<div class="t-rotulo c2">el primero, ${x.cod || E(x.k).cod}</div>`; })() : venceTxt(c)}</td><td class="num"><b class="medio">${$$(suma)}</b>${bajoT ? '<div class="t-rotulo c2">bajo la tarifa</div>' : ''}</td><td>${etTxt}</td></tr>`; }).join('')}</tbody>
     <tfoot>${vig.length || aparte.length ? `<tr><td colspan="4">Vigentes hoy: <span data-vigentes="${vig.length}">${plural(vig.length, 'mueble', 'muebles')}</span>, en ${plural(agrupar(vig).length, 'contrato', 'contratos')}${pags > 1 ? ', todas las páginas' : ''}${aparte.length ? `<span class="c2 no-semi"> · <span data-aparte="${aparte.length}">${aparte.length} no ${aparte.length === 1 ? 'se suma' : 'se suman'}</span></span>${def('No se suman', `${aparte.length > 1 ? aparte.slice(0, -1).join('; ') + ' y ' + aparte.at(-1) : aparte[0]}. No cuentan en el total: todavía no rigen o ya vencieron.`)}` : ''}</td><td class="num">${$$(vig.reduce((a, c) => a + alMesContratado(c), 0))}</td><td></td></tr>` : ''}</tfoot></table></div>
     <div class="paginas"><span class="t-chico c2">Contratos ${(pag - 1) * POR + 1} a ${Math.min(pag * POR, GR.length)} de ${GR.length}.</span>${def('La raya negra', 'En la columna de fechas, la raya negra de cada fila es hoy.')}${pags > 1 ? `<nav class="fila empuja" aria-label="Páginas">${btn('Anterior', { tam: 'chico', ic: 'izq', href: pag > 1 ? link({ pag: pag - 1 }) + '#contratos' : '', dis: pag > 1 ? '' : 'Ya estás en la primera página.' })}${btn('Siguiente', { tam: 'chico', href: pag < pags ? link({ pag: pag + 1 }) + '#contratos' : '', dis: pag < pags ? '' : 'Ya estás en la última página.' })}</nav>` : ''}</div>`;
  const html = cab('Panel de ventas', `${fraseCuenta(C, 'mueble vendido', 'muebles vendidos', ` en ${plural(agrupar(cs).length, 'contrato', 'contratos')}`)}.`, btn('Cargar de una planilla', { ic: 'subir', href: `${B}/vender/panel/planilla` }) + btn('Exportar CSV', { ic: 'bajar', attrs: 'data-exportar="ventas"' }) + btn('Vender un espacio', { href: `${B}/venta/1?nuevo=1`, v: 'pri', ic: 'mas' })) + pastillasHTML('v') + pipe
    + `<div class="dos-col mt-6"><div class="col">
       <section class="tarjeta" id="contratos" aria-labelledby="ct-tit" ${sim === 'cargando' ? 'aria-busy="true"' : ''}><div class="tarjeta-cab"><h2 id="ct-tit">Contratos${T.gr ? ': ' + GRUPO[T.gr].t.toLowerCase() : ''}</h2><span class="t-chico c2">${enVista ? 'En esta vista, ' : ''}<span data-tabla-muebles="${T.L.length}">${plural(T.L.length, 'mueble', 'muebles')}</span> en ${plural(GR.length, 'contrato', 'contratos')}. ${plural(v30, 'mueble vence', 'muebles vencen')} en los próximos 30 días.</span>${['v7', 'v30', 'v90'].includes(T.vista) ? `<span class="empuja">${enlace('Ver en el plano', `${B}/vender?f=vencen`, { ic: 'lugar' })}</span>` : ''}${T.vista === 'pct' ? `<span class="t-chico c2">Cada una abre «Dónde va en la cara». ${def('Por % de la cara', 'Los contratos que se vendieron como un porcentaje de una cara, de todos los proveedores de la sede. Desde la ficha se ve y se cambia dónde va cada uno.')}</span>` : ''}${T.gr ? `<span class="empuja">${enlace('Quitar el filtro', `${B}/vender/panel#contratos`)}</span>` : ''}</div>
        <div class="tabla-herr"><label class="con-icono">${ic('buscar')}<span class="vh">Buscar espacio, proveedor o código</span><input class="entrada" type="search" placeholder="Buscar espacio, proveedor o código…" value="${esc(T.busca)}" data-filtrar="${B}/vender/panel" data-qs="${esc(link({ q: '' }).split('?')[1] || '')}" autocomplete="off"></label><div class="chips" aria-label="Vistas guardadas">${vistas}</div><span class="empuja">${enlace('Terminados y cancelados', `${B}/vender/panel/historial`, { ic: 'historial' })}</span></div>${cuerpoTabla}</section>
       ${bloqueHecho('v')}</div>
      <div class="col">${revisarArmado(msel)}
       <section class="tarjeta" aria-labelledby="valor-tit"><div class="tarjeta-cab"><h2 id="valor-tit">Valor contratado</h2>${def('Valor contratado', 'Lo que suman al mes los contratos vigentes hoy. Un contrato por % de las ventas suma lo de su último corte anotado; si todavía no tiene corte, suma $ 0.')}</div><div class="tarjeta-cuerpo pila"><div><span class="t-prota">${$$(pl.contratado)}</span><p class="dato-k">al mes, hoy</p></div>
        <div class="barra-apilada" role="img" aria-label="Contratado ${$$(pl.contratado)}, apartado ${$$(pl.apartado)}, libre ${$$(pl.libre)}"><i class="ba-tinta" style="width:${pl.contratado / pl.total * 100}%"></i><i class="ba-apartado" style="width:${pl.apartado / pl.total * 100}%"></i><i class="ba-gris" style="width:${pl.libre / pl.total * 100}%"></i></div>
        <table class="tabla tabla-lectura t-chico"><tbody><tr><td><span class="fila"><span class="muestra-prod ba-tinta" aria-hidden="true"></span>Contratado</span></td><td class="num">${$$(pl.contratado)}</td></tr><tr><td><span class="fila"><span class="muestra-prod ba-apartado" aria-hidden="true"></span>Apartado sin firmar</span></td><td class="num">${$$(pl.apartado)}</td></tr><tr><td><span class="fila"><span class="muestra-prod ba-gris" aria-hidden="true"></span>Libre, sin vender</span></td><td class="num">${$$(pl.libre)}</td></tr></tbody><tfoot><tr><td>Si todo estuviera vendido</td><td class="num">${$$(pl.total)}</td></tr></tfoot></table>
        ${porVentasHTML(pl.porVentas)}
        ${bajo.length ? `<p class="t-chico c2">Vendido por debajo de la tarifa: ${bajo.map(c => `${esc(E(c.k).n)}, ${$$(c.m)} (tarifa ${$$(tarifa(c.k))})`).join('; ')}.</p>` : ''}</div></section>
       ${SD.rinde.length ? `<section class="tarjeta" aria-labelledby="rinde-tit"><div class="tarjeta-cab"><h2 id="rinde-tit">Rinde más que su espacio</h2>${def('Rinde más que su espacio', 'Proveedores que venden en la sede más de lo que ocupan, según el ERP. Es interno.')}</div><div class="tarjeta-cuerpo">${SD.rinde.map(r => { const c = SD.con.find(x => x.id === r.c); return `<div class="fila-4"><div class="crece"><b>${PROV[r.p]}</b><div class="t-chico c2">Ocupa el ${c.pct} % de la ${esc(E(c.k).n)} y hace el ${r.vende} % de sus ventas.</div></div>${btn('Preparar propuesta', { href: `${B}/vender/negociacion/${r.p}`, tam: 'chico' })}</div>`; }).join('')}</div></section>` : ''}
       </div></div>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}
let PRECIO_OFERTA = null;
function pNegociacion() {
  const B = base(), c1 = SD.con.find(x => x.id === 'c1'), k = c1.k, s = estado(k), G = VENTAS_GALLETAS, tot = G.productos.reduce((a, p) => a + p[1], 0), un = G.productos.reduce((a, p) => a + p[2], 0);
  const tar = tarifa(k) * s.libre / 100, of = PRECIO_OFERTA ?? tar, metros = 4.4 * 5 * 0.4, rv = SD.rinde[0].vende, mx = Math.max(...G.evol.map(x => x[2]));
  const html = cab(`Propuesta para ${PROV.galletas}`, 'Ficha interna: compara proveedores, así que no se le muestra al proveedor. Lo que sí ve está en la lámina.', btn('Ver la lámina', { href: `#lamina/${SD.id}/galletas`, v: 'pri', ic: 'doc' }), volverA('Panel de ventas', `${B}/vender/panel`))
   + `<div class="rejilla-2"><section class="tarjeta" aria-labelledby="neg-v"><div class="tarjeta-cab"><h2 id="neg-v">Sus ventas en la sede</h2><span class="t-chico c2">${G.periodo}</span></div><div class="tarjeta-cuerpo-g pila">
      <div><span class="t-prota">${$$(tot)}</span><p class="dato-k">${miles(un)} unidades</p></div>
      <div><h3>Antes y durante el espacio, ventas por día</h3><ul class="barras-h mt-2">${G.evol.map(([t, r, v], i) => `<li class="${i === 2 ? 'dest' : ''}"><div><div class="t-chico semi">${t}</div><div class="t-rotulo c2">${r}</div></div><div class="b"><i style="width:${v / mx * 100}%"></i></div><b class="num">${$$(v)}</b></li>`).join('')}</ul></div>
      <div><h3>En la ${E(k).n}</h3><table class="tabla tabla-lectura mt-2"><thead><tr><th>Proveedor</th><th class="num">Ocupa</th><th class="num">Vende</th></tr></thead><tbody><tr><td>${PROV.galletas}</td><td class="num">${c1.pct} %</td><td class="num"><b>${rv} %</b></td></tr><tr><td>${PROV.snacks}</td><td class="num">30 %</td><td class="num">${100 - rv} %</td></tr></tbody></table>
      <p class="t-chico c2 mt-2">Ventas por metro de anaquel: ${$$(tot / metros)} ${def('Ventas por metro de anaquel', `Solo interno: ${String(metros).replace('.', ',')} m de anaquel.`)}</p></div>
      <p class="t-chico c2">Las ventas son evidencia para negociar: nunca cambian el % contratado.</p></div></section>
    <section class="tarjeta" aria-labelledby="neg-o"><div class="tarjeta-cab"><h2 id="neg-o">El espacio que se le puede ofrecer</h2></div><div class="tarjeta-cuerpo-g pila">
      <div><b>El ${s.libre} % libre de la ${E(k).n}</b> <span class="cod">${E(k).cod}</span><p class="t-chico c2">Quedaría con el ${c1.pct + s.libre} % de la cara.</p></div>
      <div class="partes" role="img" aria-label="Galletas ${c1.pct} %, más ${s.libre} % ofrecido, el resto de otro proveedor"><div class="${'pc-' + PCOLOR.galletas}" style="width:${c1.pct}%">Galletas ${c1.pct} %</div><div class="p-oferta" style="width:${s.libre}%">+ ${s.libre} %</div><div class="p-otro" style="flex:1">otro</div></div>
      <label class="campo"><span>Precio que fijas tú, al mes</span><span class="unidad"><input class="entrada" inputmode="numeric" value="${miles(of)}" data-oferta="1" autocomplete="off"><span>$</span></span><span class="campo-ayuda">La tarifa daría ${$$(tar)}. RECABRA no sugiere precios.</span></label>
      <div class="fila envuelve">${btn(`Venderle el ${s.libre} %`, { href: `${B}/venta/2?e=${k}&parte=${s.libre}&p=galletas` })}</div></div></section></div>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}
function laminaHTML(h1) {
  const c1 = SD.con.find(x => x.id === 'c1'), k = c1.k, s = estado(k), G = VENTAS_GALLETAS, tot = G.productos.reduce((a, p) => a + p[1], 0), un = G.productos.reduce((a, p) => a + p[2], 0), of = PRECIO_OFERTA ?? tarifa(k) * s.libre / 100, mx = Math.max(...G.evol.map(x => x[2]));
  const H = h1 ? 'h1' : 'h2';
  return `<article class="lamina"><div class="lamina-cab"><div class="crece"><p class="t-chico c2">${ORG}, ${esc(SD.n)}</p><${H} class="t-titulo" ${h1 ? 'tabindex="-1"' : ''}>${PROV.galletas}: tu espacio y tus ventas</${H}></div><span class="c2">${f(HOY)}</span></div>
   <div class="rejilla-2" style="gap:var(--e-8)"><div class="pila"><div><h3>Tu espacio hoy</h3><p class="mt-1">El <b>${c1.pct} %</b> de la ${E(k).n}, desde el ${f(c1.d)}. En esa cara <b>queda el ${s.libre} % libre</b>.</p></div>
     <div class="partes" role="img" aria-label="Tú ${c1.pct} %, ${s.libre} % libre, el resto no es tuyo"><div class="pc-${PCOLOR.galletas}" style="width:${c1.pct}%">Tú, ${c1.pct} %</div><div class="p-otro" style="width:${100 - c1.pct - s.libre}%"></div><div class="p-libre" style="flex:1">${s.libre} % libre</div></div>
     <p class="t-rotulo c2">Lo gris no se detalla: no es tuyo.</p>
     <div><h3>Tus ventas en la sede</h3><p class="t-chico c2">${G.periodo}</p><table class="tabla tabla-lectura mt-2"><thead><tr><th>Producto</th><th class="num">Pesos</th><th class="num">Unidades</th></tr></thead><tbody>${G.productos.map(p => `<tr><td>${p[0]}</td><td class="num">${$$(p[1])}</td><td class="num">${miles(p[2])}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="num">${$$(tot)}</td><td class="num">${miles(un)}</td></tr></tfoot></table></div></div>
    <div class="pila"><div><h3>Tu evolución, ventas por día</h3><ul class="barras-h mt-2">${G.evol.map(([t, r, v], i) => `<li class="${i === 2 ? 'dest' : ''}"><div><div class="t-chico semi">${t}</div><div class="t-rotulo c2">${r}</div></div><div class="b"><i style="width:${v / mx * 100}%"></i></div><b class="num">${$$(v)}</b></li>`).join('')}</ul></div>
     <p class="alerta t-chico">Es lo que vendiste en la sede mientras tuviste el espacio. No dice que el espacio lo haya causado ni promete un aumento.</p>
     <div class="oferta"><h3>El espacio adicional que te ofrecemos</h3><p>El ${s.libre} % más de la ${E(k).n}: quedarías con el <b>${c1.pct + s.libre} %</b>.</p><p><span class="t-cifra">${$$(of)}</span> <span class="c2">al mes, precio fijado por el supermercado</span></p></div></div></div></article>`;
}
function pLamina() {
  if (ROL === 'prov') return `<div class="prov-pagina"><header class="barra"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><span class="barra-org">${ORG}</span><span class="empuja">${btn('Tu espacio en 3D', { href: `#mostrar/${SD.id}/galletas`, ic: 'cubo', tam: 'chico' })}</span></header><main id="contenido" class="pagina" tabindex="-1">${laminaHTML(true)}</main></div>`;
  const B = base();
  const html = cab(`Lámina para ${PROV.galletas}`, `Solo datos de ${PROV.galletas}: lo que ve en la reunión o recibe por correo.`, btn('Mostrar en la reunión', { href: `#lamina/${SD.id}/galletas?como=prov`, ic: 'ampliar' }) + btn('Enviar por correo', { ic: 'correo', attrs: `data-aviso="Enviada a ${PROV.galletas}. En la sede de ejemplo no sale ningún correo."` }) + btn('Descargar PDF', { v: 'pri', ic: 'bajar', attrs: 'data-aviso="Se descargó la lámina en PDF."' }), volverA('Propuesta', `${B}/vender/negociacion/galletas`)) + laminaHTML(false);
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
}

/* ── Octava ronda: los dos paneles dicho «en cristiano» ──────────────────
   Cada venta (por mueble) y cada planograma cae en uno de cuatro grupos, con una frase de persona.
   El dueño eligió las tres columnas: Te toca a ti · Esperando a otros · Todo bien (y la línea «Ya terminó»). */
const GRUPO = { tu: { t: 'Te toca a ti', ic: 'persona' }, otros: { t: 'Esperando a otros', ic: 'reloj' }, bien: { t: 'Todo bien', ic: 'ok' }, fin: { t: 'Ya terminó', ic: 'hecho' } };
function fraseV(c) {
  const e = etapaV(c), m = monDe(c);
  if (e === 'apartado') return { g: 'tu', t: `Firmarlo antes del ${f(masDias(c.suelta, 1))}` };
  if (e === 'firmado') return { g: 'otros', t: `Empieza el ${f(c.d)}` };
  if (e === 'armar') return m && m.e === 'dibujo' ? { g: 'tu', t: 'Subir el dibujo del armado' } : m && m.e === 'nosepudo' ? { g: 'tu', t: `No se pudo armar: ${MOTIVOS_NS[m.motivo].toLowerCase()}` } : m && m.e === 'otra' ? { g: 'otros', t: `${SD.monta} manda otra foto` } : { g: 'otros', t: `Lo arma ${SD.monta}` };
  if (e === 'foto') return { g: 'tu', t: 'Revisar la foto' };
  if (sinUbicar(c) && e !== 'vencido') return { g: 'tu', t: 'Falta ubicarla en la cara' };
  if (cortePendiente(c) && e !== 'vencido') return { g: 'tu', t: `Anotar las ventas de ${mesLargo(cortePendiente(c).mes)}` };
  if (e === 'porvencer') return { g: 'tu', t: `Vence el ${f(c.h)}: renovar u ofrecer` };
  if (e === 'vencido') return { g: 'fin', t: `Terminó el ${f(c.h)}` };
  return { g: 'bien', t: `Vence el ${f(c.h)}` };
}
function fraseP(p) {
  if (p.etapa === 'borrador') return { g: 'tu', t: p.prods.length ? 'Publicarlo con una fecha' : 'Agregar sus productos' };
  if (p.etapa === 'publicado') return { g: 'otros', t: `Empieza a regir el ${f(p.rige)}` };
  if (p.etapa === 'armar') return { g: 'otros', t: `Lo arma ${SD.monta}` };
  if (p.etapa === 'revisar') return { g: 'tu', t: 'Revisar la foto' };
  if (p.etapa === 'nosepudo') return { g: 'tu', t: `No se pudo armar: ${p.motivo.toLowerCase()}` };
  if (p.etapa === 'corregir') return { g: 'otros', t: `${SD.monta} lo corrige y manda otra foto` };
  return { g: 'bien', t: 'Armado igual a la guía' };
}
const insG = (g, t) => `<span class="g-ins g-${g}">${ic(GRUPO[g].ic, 14)}<span>${t}</span></span>`;
/* El tablero de tres columnas. cols: { tu: { n, unidad, items, vacio, mas }, otros: {...}, bien: {...} }; fin: la línea «Ya terminó» o '' */
function tableroA(titulo, desc, cols, fin) {
  const col = g => { const C = cols[g];
    return `<section class="col-g g-${g}" aria-labelledby="g-${g}"><div class="col-g-cab"><span class="g-ic" aria-hidden="true">${ic(GRUPO[g].ic, 20)}</span><div><h3 id="g-${g}">${GRUPO[g].t}</h3><p class="col-g-n" data-col="${g}"><b>${C.n}</b> <span>${C.unidad}</span></p></div></div>
      <ul class="g-items">${C.items.join('') || `<li class="g-vacio"><span class="t-chico c2">${C.vacio}</span></li>`}</ul>${C.mas || ''}</section>`; };
  return `<section class="tarjeta tablero" aria-labelledby="tablero-tit"><div class="tarjeta-cab"><div class="crece"><div class="fila"><h2 id="tablero-tit">${titulo}</h2>${def(titulo, desc)}</div></div></div>
    <div class="tablero-cols">${['tu', 'otros', 'bien'].map(col).join('')}</div>${fin ? `<p class="tablero-fin t-chico">${fin}</p>` : ''}</section>`;
}
const itemG = (nombre, href, frase, acc) => `<li><div class="crece"><a href="${href}" class="medio">${nombre}</a><span class="t-chico c2">${frase}</span></div>${acc || ''}</li>`;

/* ── Novena ronda: UNA sola forma de contar ──────────────────────────────
   Ventas: se cuenta cada mueble vendido (una línea de contrato: un mueble, o la parte de un mueble que se vendió
   por participación), porque cada uno tiene su fecha y su armado. Planogramas: se cuenta cada cara que lleva planograma.
   Cada uno cae en UNA columna según su estado (fraseV / fraseP). Lo que pide atención y es de ese mueble va en su
   tarjeta (la más urgente, «y N más»); lo que no es de un mueble vendido va aparte, en «También».
   Las insignias de las pestañas y el Inicio cuentan «Te toca a ti» con esta misma cuenta. */
function cuentaV() {
  const L = atencionV().filter(d => !DONE.has(SD.id + d.id));
  const xs = SD.con.filter(c => etapaV(c)).map(c => ({ c, k: c.k, ...fraseV(c), avisos: [] })), tambien = [];
  L.forEach(d => { const cand = (d.c ? xs.filter(x => x.c.id === d.c) : d.ks.length === 1 ? xs.filter(x => x.k === d.ks[0]) : []).filter(x => x.g === 'tu' || x.g === 'otros');
    const x = cand.find(y => y.g === 'tu') || cand[0]; if (x) x.avisos.push(d); else tambien.push(d); });
  const ord = x => x.avisos.length ? L.indexOf(x.avisos[0]) : 999;
  return { total: xs.length, tambien, tu: xs.filter(x => x.g === 'tu').sort((a, b) => ord(a) - ord(b)), otros: xs.filter(x => x.g === 'otros').sort((a, b) => a.c.d < b.c.d ? -1 : 1),
    bien: xs.filter(x => x.g === 'bien').sort((a, b) => a.c.h < b.c.h ? -1 : 1), fin: xs.filter(x => x.g === 'fin') };
}
function cuentaP() {
  const L = atencionP().filter(d => !DONE.has(SD.id + d.id));
  const xs = carasPlan().map(e => { const p = SD.plan.find(x => x.k === e.k); return p ? { k: e.k, p, ...fraseP(p), avisos: [] } : { k: e.k, p: null, g: 'tu', t: 'Todavía no tiene planograma', avisos: [] }; }), tambien = [];
  L.forEach(d => { const x = d.ks.length === 1 && xs.find(y => y.k === d.ks[0] && (y.g === 'tu' || y.g === 'otros')); if (x) x.avisos.push(d); else tambien.push(d); });
  const ord = x => x.avisos.length ? L.indexOf(x.avisos[0]) : x.p ? 900 : 950;
  return { total: xs.length, tambien, tu: xs.filter(x => x.g === 'tu').sort((a, b) => ord(a) - ord(b)), otros: xs.filter(x => x.g === 'otros'), bien: xs.filter(x => x.g === 'bien'), fin: [] };
}
const nomX = x => esc(E(x.k).n) + (x.c && x.c.pct ? `, el ${x.c.pct} %` : '');
/* El botón de un aviso: un enlace, o una acción que queda en «Hecho hoy» con «Deshacer» */
const botonAviso = (d, panel, v = '') => d.acc.h ? btn(d.acc.t, { href: d.acc.h, tam: 'chico', v }) : esRecordar(d.id) ? btnRecordar(d.acc.t, `${SD.id + d.id}`, panel, d.acc.act, v) : btn(d.acc.t, { tam: 'chico', v, attrs: `data-hecho="${SD.id + d.id}" data-panel="${panel}" data-txt="${esc(d.acc.act)}"` }); // ronda 16: «Recordarle» avisa: no se deshace
/* El botón de una tarjeta: el de su aviso más urgente; si no tiene aviso, el que sale de su estado */
function botonDe(x, panel, i = 0) {
  const B = base(), v = i ? '' : 'pri';
  if (x.avisos.length) return botonAviso(x.avisos[0], panel, v);
  if (panel === 'p') return x.p ? btn(x.p.etapa === 'revisar' ? 'Revisar la foto' : x.p.etapa === 'nosepudo' ? 'Resolver' : x.p.prods.length ? 'Publicarlo' : 'Agregar productos', { href: ['revisar', 'nosepudo'].includes(x.p.etapa) ? `${B}/planogramas/panel?c=${x.k}#armado` : `${B}/planogramas/${x.k}`, tam: 'chico', v })
    : btn('Crear', { href: `${B}/planogramas/nuevo?tipo=${E(x.k).tipo}&cara=${x.k}`, tam: 'chico', v, attrs: `aria-label="Crear el planograma de la ${esc(E(x.k).n)}"` });
  const e = etapaV(x.c), m = monDe(x.c);
  if (e === 'armar' && m && m.e === 'nosepudo') return btn('Resolver', { href: `${B}/vender/panel?m=${m.id}#armado`, tam: 'chico', v });
  if (sinUbicar(x.c)) return btn('Ubicarla en la cara', { href: fichaH(x.c.id, '?ver=cara'), tam: 'chico', v });
  if (cortePendiente(x.c) && e !== 'porvencer') return btn('Anotar las ventas', { tam: 'chico', v, attrs: `data-corte="${x.c.id}" aria-haspopup="dialog"` });
  const [t, h] = e === 'apartado' ? ['Firmar contrato', `${B}/venta/4?ap=${x.c.id}`] : e === 'foto' ? ['Revisar la foto', `${B}/vender/panel?m=${m ? m.id : ''}#armado`] : e === 'porvencer' ? ['Renovar', fichaH(x.c.id)] : ['Subir el dibujo', `${B}/vender/panel?m=${m ? m.id : ''}#armado`];
  return btn(t, { href: h, tam: 'chico', v });
}
const masDe = x => x.avisos.length > 1 ? ` <span class="t-rotulo c2">y ${x.avisos.length - 1} más</span>` : '';
function tarjetaTu(x, panel, i, href) {
  const b = botonDe(x, panel, i), txt = b.includes(`>${x.t}<`) ? '' : x.t;
  return `<li><div class="crece"><a href="${href}" class="medio">${nomX(x)}</a>${txt ? `<span class="t-chico c2">${txt}</span>` : ''}${masDe(x)}</div>${b}${menuDe(x, panel)}</li>`;
}
function tarjetaOtro(x, panel, href) {
  const b = x.avisos.length ? botonAviso(x.avisos[0], panel) : '';
  return `<li><div class="crece"><a href="${href}" class="medio">${nomX(x)}</a><span class="t-chico c2">${x.t}</span>${masDe(x)}</div>${b}${menuDe(x, panel)}</li>`;
}
/* La frase que suma: «14 muebles vendidos: 4 te tocan a ti, 3 esperan a otros, 6 van bien y 1 ya terminó» */
function fraseCuenta(C, uno, varios, tras = '') {
  const p = (n, s, pl) => `<b data-n="${n}">${n}</b> ${n === 1 ? s : pl}`, partes = [p(C.tu.length, 'te toca a ti', 'te tocan a ti'), p(C.otros.length, 'espera a otros', 'esperan a otros'), p(C.bien.length, 'va bien', 'van bien')];
  if (C.fin.length) partes.push(p(C.fin.length, 'ya terminó', 'ya terminaron'));
  return `<span data-total="${C.total}">${C.total} ${C.total === 1 ? uno : varios}</span>${tras}: ${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

/* Ronda 15: los contratos por % de las ventas dentro de «Valor contratado»: lo del último corte, o $ 0 si todavía no hay */
function porVentasHTML(L) {
  if (!L || !L.length) return '';
  return `<div class="pila-2"><p class="t-chico semi">Por % de las ventas</p><ul class="lineas">${L.map(({ c, corte }) => `<li><div class="crece"><span class="t-chico">${esc(PROV[c.p])}, ${esc(E(c.k).n)}</span><div class="t-rotulo c2">${corte ? `Lo del último corte, ${mesCorto(corte.mes)}` : 'Se anota cuando cierre el primer mes'}</div></div><span class="num t-chico">${corte ? $$(corte.monto) : '$ 0 · todavía sin corte'}</span></li>`).join('')}</ul></div>`;
}
