/* =====================================================================
   22. RONDA 17: lo que la etapa 5 dejó afuera (23 dic 2026).
   1. Los avisos de quien monta: qué manda (tres clases, ninguna con plata), dónde los ve quien administra
      (la pastilla del Panel de ventas; el Panel de planogramas no tiene, porque todo lo de planogramas es
      de una cara y va en su tarjeta) y qué hace con cada uno. Quien monta ve en «Enviadas» qué pasó.
   2. «Rinde más que su espacio» pasa a ser una razón dentro de «A quién ofrecerle espacio», que trae al
      panel la «Ficha de negociación» de Indicadores de hoy (quién ya está, quién renueva, quién está al
      lado). El ERP no dice en qué mueble se vendió cada producto: se compara su venta antes y durante el
      espacio, nunca «ocupa el 40 % y vende el 75 % de la cara».
   3. «Sugerencias de reparto»: una tarjeta del Panel de planogramas, fuera de las columnas, con «Ahora no».
      Sin el ERP, la tarjeta y el botón «Sugerir el reparto» dicen qué falta.
   Solo del prototipo: `?erp=0` (sin el ERP conectado), como en la ronda 16.
   ===================================================================== */
const TIPO_AV = { quiere: 'Un proveedor quiere un espacio', puesto: 'Algo pasa en un espacio libre' };
const QUE_AV = { producto: 'Tiene producto de un proveedor', danado: 'Está dañado o no se puede usar', tienda: 'Lo está usando la tienda' };
/* Los avisos de quien monta de cada sede. `est`: nuevo · visto · apartado · vendido · fuera · contrato */
const AV17 = {
  ejemplo: [
    { id: 'av1', tipo: 'quiere', k: 'PUN-06', p: 'dulces', hora: 'hoy, 8:40 a. m.', nota: 'Me lo dijo su mercaderista: la quiere para enero.', est: 'nuevo' },
    { id: 'av2', tipo: 'puesto', que: 'producto', k: 'GON-03-B', p: 'aseo', de: 'Aseo (ejemplo)', hora: 'hoy, 9:12 a. m.', nota: 'Hay detergentes en los dos entrepaños de abajo.', foto: 1, est: 'nuevo' },
    { id: 'av3', tipo: 'puesto', que: 'danado', k: 'GON-04-B', hora: 'hoy, 10:05 a. m.', nota: 'El entrepaño de arriba está partido.', foto: 1, est: 'nuevo' },
    { id: 'av-1', tipo: 'quiere', k: 'PUN-04', p: 'galletas', hora: '11 dic 2026, 3:20 p. m.', nota: '', est: 'apartado' },
    { id: 'av-2', tipo: 'quiere', k: 'GON-03-A', p: 'cafe', hora: '9 dic 2026, 11:00 a. m.', nota: '', est: 'visto' },
  ],
};
const avDe = () => AV17[SD.id] || [];
const avNuevos = () => avDe().filter(a => a.est === 'nuevo');
const FUERA17 = new Set(); // los espacios que quien administra sacó de venta desde un aviso
const libreDeVerdad = e => !FUERA17.has(SD.id + e.k);

/* Lo que ve quien monta de cada aviso suyo: sin plata y sin nombrar a otro proveedor */
const EST_MONTA = { nuevo: 'Por ver', visto: 'Lo vio quien administra', apartado: 'Se la apartaron al proveedor', vendido: 'Se vendió: te llegará el armado', fuera: 'La sacaron de venta', contrato: 'Se registró su contrato: te llegará el armado' };
const tituloAv = a => a.tipo === 'quiere' ? `${esc(PROV[a.p])} quiere la ${esc(E(a.k).n)}` : a.que === 'producto' ? `Hay producto${a.de ? ` de ${esc(a.de)}` : ''} en la ${esc(E(a.k).n)}` : a.que === 'danado' ? `La ${esc(E(a.k).n)} está dañada` : `La tienda está usando la ${esc(E(a.k).n)}`;

/* ── 1a. La pastilla: cuenta los avisos de quien monta por ver; el Panel de planogramas no tiene ── */
atencionV = (o => function () { return o.apply(this, arguments).filter(d => !d.id.startsWith('av-')); })(atencionV); // los avisos ya no salen de SD.avisos: son AV17
atencionP = (o => function () { return o.apply(this, arguments).filter(d => !d.id.startsWith('ps-')); })(atencionP); // la sugerencia no se cuelga de la tarjeta: va en su tarjeta (3)
pastillasDe = function (panel) {
  const C = panel === 'v' ? cuentaV() : cuentaP(), B = base(), L = [];
  if (panel === 'v' && C.tambien.some(d => d.id === 'libres')) { const lib = vendibles().filter(e => estado(e.k).e === 'libre' && libreDeVerdad(e)).length, par = vendibles().filter(e => estado(e.k).e === 'enparte').length;
    L.push({ id: 'libres', n: lib + par, uno: 'espacio libre', varios: 'espacios libres', verbo: 'Vender', href: `${B}/vender?solo=1`, def: `${plural(lib, 'entero', 'enteros')} y ${plural(par, 'con una parte libre', 'con una parte libre')}.` }); }
  const av = panel === 'v' ? avNuevos() : [];
  if (av.length) L.push({ id: 'avisos', n: av.length, uno: 'aviso de quien monta', varios: 'avisos de quien monta', verbo: 'Ver', attrs: `data-avisos="${panel}" aria-haspopup="dialog"`, def: `Lo que ${SD.monta} vio en la tienda y no es de una tarea suya. No cuenta en las columnas.` });
  const dc = porCorregir(panel);
  if (dc.length) L.push({ id: 'corregir', n: dc.length, uno: 'dato por corregir', varios: 'datos por corregir', verbo: 'Revisar', href: `${B}/${panel === 'v' ? 'vender' : 'planogramas'}/panel/corregir` });
  return L;
};

/* ── 1b. El diálogo «Avisos de quien monta»: qué pasa, la nota y la foto, y qué hacer con cada uno ── */
function botonesAv(a) {
  const B = base(), des = btn('Descartar', { tam: 'chico', attrs: `data-r17-av="${a.id}:descartar"` });
  if (a.tipo === 'quiere') return btn('Venderla', { href: `${B}/venta/2?e=${a.k}&p=${a.p}`, tam: 'chico', v: 'pri' }) + btn('Ver en el plano', { href: `${B}/vender/${a.k}`, tam: 'chico', ic: 'lugar' }) + des;
  if (a.que === 'producto') return btn('Registrar su contrato', { href: `${B}/venta/2?e=${a.k}${a.p ? '&p=' + a.p : ''}`, tam: 'chico', v: 'pri' }) + des;
  return btn('Sacarla de venta', { tam: 'chico', v: 'pri', attrs: `data-r17-av="${a.id}:fuera"` }) + des;
}
function hechoAv(a) {
  const s = estado(a.k), e = E(a.k);
  if (a.tipo === 'quiere') return `Está libre desde el ${f('2026-11-30')}. A tarifa, ${$$(tarifa(a.k))} al mes.`;
  if (a.que === 'producto') return `En RECABRA está libre: no tiene contrato ni apartado. Si hay un acuerdo, regístralo; si no, pídele al proveedor que lo retire (RECABRA no le escribe).`;
  return `En RECABRA está libre${s.e === 'libre' ? '' : ''}. Si la sacas de venta, no se ofrece en Vender hasta que la devuelvas desde su ficha.`;
}
function avisoHTML(a) {
  const e = E(a.k), foto = a.foto ? `<figure class="av-foto">${estante(a.que === 'danado' ? 3 : PCOLOR[a.p] ?? 1, a.hora, a.que === 'danado', e.n)}<figcaption>La foto de ${esc(SD.monta)}</figcaption></figure>` : '';
  return `<li class="av-tarj" data-av="${a.id}"><div class="av-cuerpo"><div class="fila envuelve"><span class="ins ins-neutro">${a.tipo === 'quiere' ? TIPO_AV.quiere : QUE_AV[a.que]}</span><span class="t-rotulo c2">${esc(SD.monta)}, ${a.hora}</span></div>
    <p class="semi">${tituloAv(a)} <span class="cod">${e.cod}</span></p>${a.nota ? `<p class="t-chico">«${esc(a.nota)}»</p>` : ''}<p class="t-chico c2">${hechoAv(a)}</p>
    <div class="fila envuelve">${botonesAv(a)}</div></div>${foto}</li>`;
}
dlgAvisos = function (panel, trig) {
  const L = avNuevos();
  dialogo(L.length === 1 ? 'Aviso de quien monta' : `Avisos de quien monta (${L.length})`,
    `<p class="t-chico c2">Lo que ${esc(SD.monta)} vio en la tienda y no es de una tarea suya. Lo de una tarea («No se pudo») va en la tarjeta de su mueble, con «Resolver».</p>
     <ul class="pila av-lista">${L.map(avisoHTML).join('')}</ul>
     <p class="t-rotulo c2">«Descartar» y «Sacarla de venta» se deshacen durante 10 minutos: no le avisan a nadie. ${esc(SD.monta)} ve en su teléfono qué pasó con cada aviso, sin precios.</p>`,
    btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), trig);
};

/* ── 1c. Quien monta: «Avisar» elige qué avisar; «Enviadas» dice qué pasó con cada aviso ── */
const volverAvisar = () => volverA('Otro aviso', '#monta/aviso');
pMontaAviso = function (ok) {
  const tipo = leerHash().q.get('tipo');
  if (tipo === 'plano') return avisoR12(ok);
  if (ok) return cel(`<span class="listo-ic">${ic('ok', 24)}</span><h1 tabindex="-1">Aviso enviado</h1><p class="c2">Le llegó a quien administra, en su Panel de ventas. En «Enviadas» ves qué pasó con tu aviso.</p>${btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}${btn('Ver mis avisos', { href: '#monta/enviadas#tus-avisos', ancho: true, tam: 'grande' })}`, 'avisar');
  const espacios = sel => `<label class="campo"><span>¿Qué espacio?</span><span class="selector"><select class="entrada" name="espacio">${vendibles().map(e => `<option ${e.k === sel ? 'selected' : ''}>${e.n}</option>`).join('')}</select>${ic('abajo')}</span></label>`;
  if (tipo === 'quiere') return cel(`${volverAvisar()}<div><h1 tabindex="-1">${TIPO_AV.quiere}</h1><p class="c2">Tú avisas; vender lo hace quien administra.</p></div>${espacios('PUN-06')}
     <label class="campo"><span>¿Quién lo quiere?</span><input class="entrada" name="proveedor" value="${PROV.dulces}" autocomplete="off"></label><label class="campo"><span>Nota (opcional)</span><textarea class="entrada" name="nota" rows="3">Me lo dijo su mercaderista: la quiere para enero.</textarea></label>
     ${btn('Enviar el aviso', { href: '#monta/aviso/enviado?tipo=quiere', v: 'pri', ancho: true, ic: 'enviar', tam: 'grande' })}`, 'avisar');
  if (tipo === 'puesto') return cel(`${volverAvisar()}<div><h1 tabindex="-1">${TIPO_AV.puesto}</h1><p class="c2">Tú avisas; quien administra decide qué hacer.</p></div>${espacios('GON-03-B')}
     <fieldset class="pila-2 limpio"><legend class="campo-rot">¿Qué pasa?</legend>${Object.entries(QUE_AV).map(([k, t], i) => `<label class="casilla"><input type="radio" name="r17-que" value="${k}" ${i === 0 ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
     <label class="campo"><span>¿De quién es el producto? (opcional)</span><input class="entrada" name="de" value="${PROV.aseo}" autocomplete="off"></label>
     <label class="campo"><span>Nota (opcional)</span><textarea class="entrada" name="nota" rows="3">Hay detergentes en los dos entrepaños de abajo.</textarea></label>
     <div class="soltar-r12">${ic('camara', 20)}<div class="crece"><b class="medio">Foto tomada</b><div class="t-chico c2">Ayuda a quien administra a decidir.</div></div>${btn('Otra', { tam: 'chico', attrs: 'data-aviso="En el prototipo no se toma la foto."' })}</div>
     ${btn('Enviar el aviso', { href: '#monta/aviso/enviado?tipo=puesto', v: 'pri', ancho: true, ic: 'enviar', tam: 'grande' })}`, 'avisar');
  const op = (t, h, i, txt) => `<a class="tarea eleccion" href="${h}"><span class="eleccion-ic">${ic(i, 20)}</span><span class="crece"><span class="tarea-tit-txt semi">${t}</span><span class="t-chico c2">${txt}</span></span>${ic('der', 20)}</a>`;
  return cel(`<div><h1 tabindex="-1">¿Qué quieres avisar?</h1><p class="c2">Le llega a quien administra. Tú avisas; lo demás lo decide quien administra.</p></div>
    <nav class="pila-2" aria-label="Qué quieres avisar">${op(TIPO_AV.quiere, '#monta/aviso?tipo=quiere', 'persona', 'Te pidió un espacio, o lo dijo su mercaderista.')}${op(TIPO_AV.puesto, '#monta/aviso?tipo=puesto', 'alerta', 'Tiene producto de alguien, está dañado o lo usa la tienda.')}${op('El plano no coincide con la tienda', '#monta/aviso?tipo=plano', 'lugar', 'Falta un mueble, sobra uno o el código no es el del plano.')}</nav>
    <p class="t-chico c2">¿Es de algo que te tocaba armar? Ábrelo en «Hoy» y toca «No se pudo».</p>`, 'avisar');
};
avisoR12 = (o => function (ok) { const h = o.apply(this, arguments); return h && !ok ? h.replace(/<nav class="segmentos"[\s\S]*?<\/nav>/, '').replace('<div><h1', volverAvisar() + '<div><h1') : h; })(avisoR12);
pMontaEnviadas = (o => function () {
  const h = o.apply(this, arguments), L = avDe();
  const tus = `<section class="pila-2" id="tus-avisos" aria-labelledby="tus-av"><h2 id="tus-av" class="t-tarjeta">Tus avisos</h2><p class="t-chico c2">Los de los últimos 30 días y qué hizo quien administra.</p>
    ${L.map(a => `<div class="tarea"><span class="fila envuelve"><span class="ins ins-neutro">${a.tipo === 'quiere' ? TIPO_AV.quiere : QUE_AV[a.que]}</span><span class="punto ${a.est === 'nuevo' ? 'punto-hueco' : 'punto-ok'} t-chico">${EST_MONTA[a.est]}</span></span><b>${tituloAv(a)}</b><p class="t-chico c2">Enviado ${a.hora.startsWith('hoy') ? a.hora : 'el ' + a.hora}</p></div>`).join('') || `<div class="tarea">${vacio('alerta', 'Ningún aviso', 'Lo que avises desde «Avisar» queda aquí.')}</div>`}</section>`;
  return h.replace('</main>', tus + '</main>');
})(pMontaEnviadas);

/* ── 2. «A quién ofrecerle espacio» (con «Rinde más que su espacio» como una razón, solo con el ERP) ── */
const OFRECER = {
  ejemplo: [
    { k: 'PUN-06', p: 'dulces', que: `La Punta de góndola 6 entera, libre desde el ${f('2026-11-30')}`, por: () => `Ofrécesela a ${PROV.dulces}: la tuvo hasta el ${f('2026-11-30')} y renueva la Punta de góndola 5 el ${f('2026-12-19')}.${avNuevos().some(a => a.id === 'av1') ? ` ${SD.monta} avisó hoy que la quiere.` : ''}` },
    { k: 'GON-01-A', p: 'galletas', parte: 30, que: 'El 30 % libre de la Góndola 1 · lado A', por: () => erpConectado() ? `Ofrécele el 30 % a ${PROV.galletas}, que ya tiene el 40 %.` : `Ya están ${PROV.galletas}, con el 40 %, y ${PROV.snacks}, con el 30 %: ofrécelo a uno de los dos.`, rinde: { antes: 180000, con: 225000 } },
    { k: 'NEV-01', p: 'lacteos', parte: 50, que: 'El 50 % libre de la Nevera 1', por: () => `Ofrécele el otro 50 % a ${PROV.lacteos}, que ya tiene la mitad.` },
  ],
};
const subeRinde = r => Math.round((r.con / r.antes - 1) * 100);
function ofrecerHTML() {
  const B = base(), L = OFRECER[SD.id] || [], erp = erpConectado();
  if (!L.length) return '';
  const n = vendibles().filter(e => (estado(e.k).e === 'libre' && libreDeVerdad(e)) || estado(e.k).e === 'enparte').length;
  const fila = x => { const al = tarifa(x.k) * (x.parte || 100) / 100, r = erp && x.rinde;
    return `<li class="of-fila"><div class="crece pila-2"><div><b>${esc(x.que)}</b> <span class="cod">${E(x.k).cod}</span></div>${r ? `<span class="ins ins-neutro of-rinde">${ic('sugerir', 14)}<span>Rinde más que su espacio</span></span>` : ''}
      <p class="t-chico">${x.por()}</p>${r ? `<p class="t-chico c2">Desde que tiene su espacio vende ${subeRinde(r)} % más al día en la sede: ${$$(r.antes)} → ${$$(r.con)}, según tu ERP.</p>` : ''}
      <p class="t-chico c2">${$$(al)} al mes, a tarifa.</p></div>${btn('Preparar propuesta', { href: `${B}/vender/negociacion/${x.p}?e=${x.k}`, tam: 'chico' })}</li>`; };
  return `<section class="tarjeta" aria-labelledby="ofrecer-tit" data-ofrecer><div class="tarjeta-cab"><div class="crece"><h2 id="ofrecer-tit">A quién ofrecerle espacio</h2><div class="t-chico c2">${plural(n, 'espacio', 'espacios')} con algo libre: ${$$(plataHoy().libre)} al mes, a tarifa.</div></div>${def('A quién ofrecerle espacio', `Para lo libre, con quién conviene hablar: quien ya está en ese mueble, quien lo tuvo, quien renueva pronto o quien está al lado.${erp ? ' Con tu ERP, también a quién le rinde su espacio: vende más en la sede desde que lo tiene.' : ''} Es interno: nunca lo ve un proveedor.`)}</div>
    <ul class="lista-of">${L.map(fila).join('')}</ul>
    <div class="tarjeta-pie pila-2">${erp ? '' : `<p class="linea-estado">${ic('info')}<span>Con tu ERP conectado verías también a quién le rinde su espacio.</span>${enlace('Conectar el ERP', '#config/conexiones')}</p>`}${enlace(`Ver los ${n} en Vender`, `${B}/vender?solo=1`)}</div></section>`;
}
pPanelV = (o => function () {
  const h = o.apply(this, arguments), nuevo = ofrecerHTML();
  return h.replace(/<section class="tarjeta" aria-labelledby="rinde-tit">[\s\S]*?<\/section>/, nuevo).replace('<section class="tarjeta" aria-labelledby="rinde-tit">', '');
})(pPanelV);

/* La propuesta (§3.4), para cualquier espacio de la lista: por qué a ese proveedor, sus ventas (si hay ERP), el precio de referencia */
const PROPUESTA = {
  dulces: { k: 'PUN-06', razones: () => [`Tuvo la Punta de góndola 6 del ${f('2026-06-01')} al ${f('2026-11-30')}, a ${$$(600000)} al mes.`, `Su contrato de la Punta de góndola 5 vence el ${f('2026-12-19')}, sin renovar: negocien juntos la renovación y la 6.`, `Hoy paga ${$$(600000)} al mes en ${esc(SD.n)}: el 12 % de lo que cobra la sede.`].concat(avNuevos().some(a => a.id === 'av1') ? [`${SD.monta} avisó hoy que la quiere.`] : []),
    reco: `Ofrécele la 6 junto con la renovación de la 5: <b>${$$(1200000)} al mes</b> a tarifa.`, ventas: 'nit' },
  galletas: { k: 'GON-01-A', parte: 30, ya: 40, razones: () => [`Ya tiene el 40 % de la Góndola 1 · lado A, hasta el ${f('2027-07-04')}.`, `Tiene apartada la Punta de góndola 4: firmarlo antes del ${f('2026-12-18')}.`, `Hoy paga ${$$(180000)} al mes en ${esc(SD.n)}: el 4 % de lo que cobra la sede.`],
    reco: `Ofrécele el 30 % al firmar la Punta de góndola 4: <b>${$$(135000)} al mes</b> a tarifa.`, ventas: 'si' },
  lacteos: { k: 'NEV-01', parte: 50, ya: 50, razones: () => [`Ya tiene el otro 50 % de la Nevera 1, hasta el ${f('2027-05-31')}.`, `También está en la Góndola 4 · lado A, hasta el ${f('2027-07-31')}.`, `Hoy paga ${$$(800000)} al mes en ${esc(SD.n)}: el 16 % de lo que cobra la sede.`],
    reco: `Ofrécele la nevera entera: <b>${$$(350000)} al mes</b> más, a tarifa.`, ventas: 'igual' },
};
pNegociacion = function () {
  const B = base(), cual = leerHash().path.split('/').pop(), pid = cual in PROPUESTA ? cual : 'galletas', P = PROPUESTA[pid], k = P.k, e = E(k), erp = erpConectado();
  const al = tarifa(k) * (P.parte || 100) / 100, G = VENTAS_GALLETAS, mx = Math.max(...G.evol.map(x => x[2]));
  let ventas;
  if (!erp) ventas = `<p class="linea-estado">${ic('info')}<span>Con tu ERP conectado verías aquí si le rinde su espacio: sus ventas en la sede antes y durante.</span>${enlace('Conectar el ERP', '#config/conexiones')}</p>`;
  else if (P.ventas === 'nit') ventas = `<div class="alerta">${ic('info')}<div class="crece"><b>Tu ERP no trae ventas de ${esc(PROV[pid])}</b>Le falta su NIT en RECABRA: sin él no se cruzan sus ventas. <div class="mt-2">${btn('Poner su NIT', { href: '#config/conexiones', tam: 'chico' })}</div></div></div>`;
  else if (P.ventas === 'igual') ventas = `<p class="t-chico">Desde que tiene su espacio vende lo mismo al día en la sede: ${$$(410000)} → ${$$(418000)} (2 % más), según tu ERP. Aquí la razón es otra: ya está en el mueble.</p>`;
  else ventas = `<ul class="barras-h">${G.evol.map(([t, r, v], i) => `<li class="${i === 2 ? 'dest' : ''}"><div><div class="t-chico semi">${t}</div><div class="t-rotulo c2">${r}</div></div><div class="b"><i style="width:${v / mx * 100}%"></i></div><b class="num">${$$(v)}</b></li>`).join('')}</ul>
      <p class="t-chico"><span class="ins ins-neutro">${ic('sugerir', 14)}<span>Rinde más que su espacio</span></span> Vende ${subeRinde(OFRECER.ejemplo[1].rinde)} % más al día desde que tiene su espacio.</p>
      <p class="t-rotulo c2">Son sus ventas en toda la sede, según tu ERP, por día. El ERP no dice en qué mueble se vendió cada producto: por eso no se compara lo que ocupa con lo que vende en la cara. Las ventas son evidencia para negociar: nunca cambian el % contratado.</p>`;
  const parte = P.parte ? `<div class="partes" role="img" aria-label="${esc(PROV[pid])} ${P.ya} %, más ${P.parte} % ofrecido${P.ya + P.parte < 100 ? ', el resto de otro proveedor' : ''}"><div class="pc-${PCOLOR[pid]}" style="width:${P.ya}%">${sinEj(PROV[pid])} ${P.ya} %</div><div class="p-oferta" style="width:${P.parte}%">+ ${P.parte} %</div>${P.ya + P.parte < 100 ? '<div class="p-otro" style="flex:1">otro</div>' : ''}</div>` : '';
  const html = cab(`Propuesta para ${esc(PROV[pid])}`, `Interna: compara con otros proveedores y con lo que paga, así que no se le muestra.${pid === 'galletas' && erp ? ' Lo que sí ve está en la lámina.' : ''}`, pid === 'galletas' && erp ? btn('Ver la lámina', { href: `#lamina/${SD.id}/galletas`, ic: 'doc' }) : '', volverA('Panel de ventas', `${B}/vender/panel`))
   + `<div class="rejilla-2"><section class="tarjeta" aria-labelledby="neg-por"><div class="tarjeta-cab"><h2 id="neg-por">Por qué a ${esc(PROV[pid])}</h2></div><div class="tarjeta-cuerpo-g pila">
       <ul class="lista-puntos t-chico">${P.razones().map(r => `<li>${r}</li>`).join('')}</ul>
       <p class="of-reco t-chico"><b>Recomendación:</b> ${P.reco}</p>
       <div class="pila-2"><h3>Sus ventas en la sede</h3>${ventas}</div></div></section>
     <section class="tarjeta" aria-labelledby="neg-o"><div class="tarjeta-cab"><h2 id="neg-o">El espacio que se le puede ofrecer</h2></div><div class="tarjeta-cuerpo-g pila">
       <div><b>${esc(OFRECER.ejemplo.find(x => x.k === k).que)}</b> <span class="cod">${e.cod}</span>${P.parte ? `<p class="t-chico c2">Quedaría con el ${P.ya + P.parte} % de la cara.</p>` : ''}</div>${parte}
       <div class="pila-2"><h3>Precio de referencia</h3><p class="t-chico">${$$(al)} al mes, a tarifa.</p><ul class="chips" aria-label="A tarifa, según cuántos meses">${[3, 6, 12].map(m => `<li class="chip of-meses">${m} meses <b>${$$(al * m)}</b></li>`).join('')}</ul></div>
       <label class="campo"><span>Precio que fijas tú, al mes</span><span class="unidad"><input class="entrada" inputmode="numeric" value="${miles(al)}" autocomplete="off"><span>$</span></span><span class="campo-ayuda">La tarifa es tu precio de lista. RECABRA no sugiere precios.</span></label>
       <div class="fila envuelve">${btn(P.parte ? `Venderle el ${P.parte} %` : `Venderle la ${e.n}`, { href: `${B}/venta/2?e=${k}${P.parte ? '&parte=' + P.parte : ''}&p=${pid}`, v: 'pri' })}</div></div></section></div>`;
  return marco(html, { sede: 1, tab: 'panelv', ayuda: 'panelv' });
};

/* ── 3. «Sugerencias de reparto»: su tarjeta, con «Ahora no»; sin el ERP, qué falta ── */
function sugerenciasHTML() {
  const B = base(), erp = erpConectado(), L = SD.plan.filter(p => p.sug && !DONE.has(SD.id + 'ps-' + p.k)), dejadas = SD.plan.filter(p => p.sug && DONE.has(SD.id + 'ps-' + p.k));
  if (!SD.plan.some(p => p.sug) && erp) return '';
  const cab = `<div class="tarjeta-cab"><h2 id="sug-p">Sugerencias de reparto</h2>${def('Sugerencias de reparto', 'Sale cuando las ventas de las últimas 13 semanas, según tu ERP, piden otro reparto en una cara con planograma: algún producto cambia 1 punto o más. Es opcional: no cuenta en las columnas. «Ahora no» la esconde hasta el mes que viene.')}</div>`;
  if (!erp) return `<section class="tarjeta" aria-labelledby="sug-p" data-sug>${cab}<div class="tarjeta-cuerpo pila-2"><p class="t-chico">Con tu ERP conectado, RECABRA te sugiere cuánto espacio darle a cada producto según lo que vende.</p><div>${btn('Conectar el ERP', { href: '#config/conexiones', tam: 'chico' })}</div></div></section>`;
  const fila = p => { const cambian = SUG_G9.filter(x => !x.res && Math.abs(x.sug - x.hoy) >= 1), mas = cambian.slice().sort((a, b) => Math.abs(b.sug - b.hoy) - Math.abs(a.sug - a.hoy))[0], n = p.prods.length;
    return `<li class="of-fila"><div class="crece pila-2"><b>${esc(E(p.k).n)}</b><p class="t-chico">${cambian.length} de ${n} productos cambian de tamaño. El que más, ${esc(mas.p)}: de ${String(mas.hoy).replace('.', ',')} % a ${String(mas.sug).replace('.', ',')} %.</p><p class="t-rotulo c2">Ventas del ${f('2026-09-16')} al ${f('2026-12-15')}.</p></div>
      <div class="fila">${btn('Revisar', { href: `${B}/planogramas/${p.k}/sugerir`, tam: 'chico' })}${menuMas(E(p.k).n, [['Ahora no', { attrs: `data-hecho="${SD.id}ps-${p.k}" data-panel="p" data-txt="Dejaste para el mes que viene la sugerencia de reparto de la ${esc(E(p.k).n)}"` }]])}</div></li>`; };
  return `<section class="tarjeta" aria-labelledby="sug-p" data-sug>${cab}${L.length ? `<ul class="lista-of">${L.map(fila).join('')}</ul>` : `<div class="tarjeta-cuerpo"><p class="t-chico c2">Ninguna por revisar.${dejadas.length ? ` La de la ${esc(E(dejadas[0].k).n)} vuelve en enero si las ventas siguen igual.` : ''}</p></div>`}
    <div class="tarjeta-pie"><p class="t-rotulo c2">Los productos escritos a mano no tienen ventas del ERP: en la sugerencia quedan con lo que tienen hoy.</p></div></section>`;
}
pPanelP = (o => function () {
  const h = o.apply(this, arguments), nuevo = sugerenciasHTML();
  const sin = h.replace(/<section class="tarjeta" aria-labelledby="sug-p">[\s\S]*?<\/section>/, '');
  return sin.replace(/(<section class="tarjeta" id="armado"[\s\S]*?<\/section>)/, m => m + nuevo);
})(pPanelP);
/* Sin el ERP, «Sugerir el reparto» de Planogramas queda desactivado y dice por qué */
pPlan = (o => function () {
  const h = o.apply(this, arguments);
  if (erpConectado()) return h;
  return h.replace(/<a class="btn btn-chico" href="[^"]*\/sugerir"[^>]*>([\s\S]*?)<\/a>/, () => btn('Sugerir el reparto', { ic: 'sugerir', tam: 'chico', dis: 'Necesita las ventas de tu ERP: conéctalo en Configuración › Conexiones.' }));
})(pPlan);

document.addEventListener('click', ev => {
  const t = ev.target.closest('button, a'); if (!t) return;
  const d = t.dataset; if (t.getAttribute('aria-disabled') === 'true') return;
  if (d.r17Av) { const [id, acc] = d.r17Av.split(':'), a = avDe().find(x => x.id === id), antes = a.est, n = E(a.k).n; cerrarCapaSiDialogo();
    if (acc === 'descartar') { a.est = 'visto'; conDeshacer('v', `Descartaste el aviso de ${SD.monta} sobre la ${n}`, () => { a.est = antes; }, () => ruta()); }
    if (acc === 'fuera') { a.est = 'fuera'; FUERA17.add(SD.id + a.k); conDeshacer('v', `Sacaste de venta la ${n}: no se ofrece en Vender hasta que la devuelvas`, () => { a.est = antes; FUERA17.delete(SD.id + a.k); }, () => ruta()); }
    return; }
});
/* Lo sacado de venta deja de contar como libre: en la pastilla, en «Valor contratado» y en «A quién ofrecerle espacio» */
plataHoy = (o => function () { const r = o.apply(this, arguments), fuera = vendibles().filter(e => !libreDeVerdad(e) && estado(e.k).e === 'libre').reduce((a, e) => a + tarifa(e.k), 0); r.libre -= fuera; r.total -= fuera; return r; })(plataHoy);
