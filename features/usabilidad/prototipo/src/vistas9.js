/* =====================================================================
   21. RONDA 16: lo que el plan de la etapa 5 marcó «FALTA EN EL DIBUJO», con las decisiones del dueño (23 dic 2026).
   1. «Deshacer» en los paneles: solo en lo que no manda un correo ni borra un archivo. Lo demás dice «No se deshace».
   2. Los 7 casos de Pendientes que el dibujo no ubicaba, y los 2 de planogramas, van en «Datos por corregir»
      (datos.js). El del producto que el ERP ya no trae sale solo con el ERP conectado.
   3. Un armado que lleva 14 días o más sin hacerse sube a «Te toca a ti», con «Recordarle a …».
   4. «Correos» de la ficha: qué salió, a quién y cuándo; «Ver el correo» se arma en el momento, sin guardar copias.
   Además: «Subir la foto tú», el chip «Por % de la cara», «otro mueble se vende aparte», «Recordarle» sin a quién
   avisar y «Hecho hoy» con quién lo hizo.
   Solo del prototipo: `?sinmonta=1` (nadie recibe los avisos de montaje de la sede) y `?erp=0` (sin el ERP conectado).
   ===================================================================== */
const qp = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k);
const DIAS_ATRASO = 14;
const yo = () => ROL === 'equipo' ? 'Andrés (ejemplo)' : 'Dueña (ejemplo)';
const erpConectado = () => qp('erp') !== '0' && !!CONEX.camino && (CONEX.camino === 'siesa' || CONEX.llaves.length > 0);
const sinAQuien = () => qp('sinmonta') === '1' || !(AVISOS_SEDE[SD.id] && AVISOS_SEDE[SD.id].montaje);
const MOTIVO_SIN_A_QUIEN = () => `Nadie recibe los avisos de montaje de ${SD.n}: elige quién los recibe en Configuración › Equipo.`;
const esRecordar = id => /^(mo|pa|pc)-/.test(id);
const MONTA0 = Object.fromEntries(SEDES.map(S => [S.id, S.monta]));

/* Lo que manda un correo: queda en «Hecho hoy» con «No se deshace», y el aviso no trae «Deshacer» */
function sinDeshacer(panel, txt, _revertir, luego) { const h = hecho(panel, txt); h.fin = 1; if (luego) luego(); setTimeout(() => aviso(txt + '.'), 30); return h; }
function btnRecordar(t, hid, panel, txt, v = '') {
  if (sinAQuien()) return btn(t, { tam: 'chico', v, dis: MOTIVO_SIN_A_QUIEN() });
  return btn(t, { tam: 'chico', v, attrs: `data-hecho="${hid}" data-panel="${panel}" data-avisa="1" data-txt="${esc(txt)}"` });
}
/* Los correos que salieron en esta sesión del prototipo (reenviar, recordar): la pestaña «Correos» los lista */
const CORREO_SESION = [];
const horaAhora = () => 'hoy, ahora';
function recordado(hid) { const id = hid.replace(SD.id, ''); if (!id.startsWith('mo-')) return; const m = SD.mon.find(x => 'mo-' + x.id === id); if (m) CORREO_SESION.push({ c: m.c, k: m.k, tipo: 'recordar', hora: horaAhora() }); }

/* ── 3. El armado con 14 días o más: sube a «Te toca a ti» ── */
const atraso = c => { const m = monDe(c); if (!m || !['armar', 'otra'].includes(m.e) || etapaV(c) !== 'armar') return 0; const n = dias(m.e === 'armar' ? m.desde : m.pedida, HOY); return n >= DIAS_ATRASO ? n : 0; };
fraseV = (o => function (c) {
  const n = atraso(c), m = monDe(c);
  if (n) return { g: 'tu', t: `${m.e === 'armar' ? `Lleva ${n} días sin armar` : `Lleva ${n} días sin mandar otra foto`}${DONE.has(SD.id + 'mo-' + m.id) ? ' · le recordaste hoy' : ''}` };
  return o.apply(this, arguments);
})(fraseV);
fraseP = (o => function (p) {
  if (p.etapa === 'armar' && dias(p.desde, HOY) >= DIAS_ATRASO) return { g: 'tu', t: `Lleva ${dias(p.desde, HOY)} días sin armar` };
  return o.apply(this, arguments);
})(fraseP);
botonDe = (o => function (x, panel, i = 0) {
  if (panel === 'v' && !x.avisos.length && atraso(x.c)) return btn('Ver el armado', { href: `${base()}/vender/panel?m=${monDe(x.c).id}#armado`, tam: 'chico', v: i ? '' : 'pri' });
  return o.apply(this, arguments);
})(botonDe);

/* ── 8 y 9. «Hecho hoy»: todo lo de la administración de la sede, con quién lo hizo; «Deshacer» solo en lo que no avisa ── */
function bloqueHecho(panel) {
  const L = HECHO[SD.id + ':' + panel], Y = yo();
  const fila = h => { const mio = !h.quien || h.quien === Y, txt = mio ? h.t : `${esc(h.quien)} ${h.t3 || h.t}`;
    const est = h.venta ? '' : h.fin ? '<span class="t-rotulo c2">No se deshace</span>' : h.vencido ? '<span class="t-rotulo c2">Ya no se puede deshacer</span>' : btn('Deshacer', { tam: 'chico', ic: 'deshacer', attrs: `data-deshacer="${h.id}" data-panel="${panel}"` });
    return `<li class="fila"><div class="crece"><div class="t-chico">${txt}</div><div class="t-rotulo c2">${mio ? 'Tú · ' : ''}${h.hora}</div></div>${est}</li>`; };
  return `<section class="tarjeta" aria-labelledby="hecho-${panel}" data-hecho-hoy><div class="tarjeta-cab"><h2 id="hecho-${panel}">Hecho hoy</h2>${def('Hecho hoy', `Lo que hizo hoy la administración de ${SD.n}, con quién lo hizo. Lo que no le avisa a nadie se deshace durante 10 minutos; lo que manda un correo o borra un archivo no se deshace.`)}</div><div class="tarjeta-cuerpo">${L.length ? `<ul class="pila">${L.map(fila).join('')}</ul>` : `<p class="t-chico c2">Todavía nada. Lo que se resuelva hoy en ${esc(SD.n)} queda aquí, con quién lo hizo.</p>`}</div></section>`;
}

/* ── 1 y 2. «Datos por corregir»: los casos nuevos; lo que avisa no se deshace; lo del ERP, solo con el ERP ── */
function pCorregir(panel) {
  const B = base(), L = porCorregir(panel), volver = panel === 'v' ? (VOLVER_PANEL || `${B}/vender/panel`) : `${B}/planogramas/panel`;
  const boton = (x, [t, modo, h], i) => {
    const v = i ? '' : 'pri';
    if (modo === 'href') return btn(t, { href: h, tam: 'chico' });
    if (modo === 'dialogo') return btn(t, { tam: 'chico', v, attrs: `data-r16-dlg="${h}" aria-haspopup="dialog"` });
    if (h === 'avisa') return btn(t, { tam: 'chico', v, attrs: `data-hecho="${SD.id + x.id}" data-panel="${panel}" data-avisa="1" data-txt="${esc(modo)}"` });
    if (h === 'avisaMonta') return sinAQuien() ? btn(t, { tam: 'chico', v, dis: MOTIVO_SIN_A_QUIEN() }) : btn(t, { tam: 'chico', v, attrs: `data-hecho="${SD.id + x.id}" data-panel="${panel}" data-avisa="1" data-txt="${esc(modo)}"` });
    return btn(t, { tam: 'chico', v, attrs: `data-hecho="${SD.id + x.id}" data-panel="${panel}" data-txt="${esc(modo)}"` });
  };
  const sinErp = panel === 'p' && !erpConectado() ? `<p class="linea-estado mt-2">${ic('info')}<span>Sin el ERP conectado no se revisa si dejó de traer un producto de un planograma.</span>${enlace('Conectar el ERP', '#config/conexiones')}</p>` : '';
  const html = cab('Datos por corregir', `${L.length ? plural(L.length, 'caso', 'casos') : 'Ningún caso'} en ${esc(SD.n)} ${def('Datos por corregir', 'Son datos que no cuadran entre la base, el plano y lo cargado antes. No son un mueble vendido: no cuentan en las columnas del panel. Lo que le avisa a alguien por correo no se deshace.')}`, '', volverA(panel === 'v' ? 'Panel de ventas' : 'Panel de planogramas', volver))
    + `<section class="tarjeta" aria-label="Casos">${L.length ? `<ul class="lista-casos">${L.map(x => `<li data-caso="${x.id}"><div class="crece"><h2 class="t-cuerpo semi">${x.tipo}</h2><p class="t-chico c2">${x.txt}</p></div><div class="fila envuelve">${x.acc.map((a, i) => boton(x, a, i)).join('')}</div></li>`).join('')}</ul>`
      : vacio('hecho', 'Nada por corregir', 'Lo que resolviste queda en «Hecho hoy» del panel.', btn(panel === 'v' ? 'Volver al Panel de ventas' : 'Volver al Panel de planogramas', { href: volver, v: 'pri' }))}</section>${sinErp}`;
  return marco(html, { sede: 1, tab: panel === 'v' ? 'panelv' : 'panelp', ayuda: panel === 'v' ? 'panelv' : 'panelp' });
}
function dlgCaso(cual, t) {
  if (cual === 'termino') return dialogo('Ponerle su % al contrato GON-02·B·PC3', `<p class="t-chico c2">Snacks (ejemplo), del 1 oct 2026 al 31 mar 2027. Hoy cuenta como la cara entera de la Góndola 2 · lado B.</p>
    <label class="campo"><span>% de la cara que le toca</span><span class="unidad"><input class="entrada" id="r16-pct" inputmode="numeric" value="30" autocomplete="off"><span>%</span></span></label>
    <p class="t-chico c2">El resto de la cara queda libre para vender. Su contrato no cambia: al proveedor no le llega ningún correo.</p>`,
    btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Guardar el %', { v: 'pri', attrs: 'data-r16-ok="termino"' }), t);
  if (cual === 'sinmueble') return dialogo('¿Terminar la participación de Lácteos (ejemplo) en la Nevera 3?', `<div class="alerta alerta-error">${ic('alerta')}<div class="crece">Termina hoy, <span class="semi">${f(HOY)}</span>. Deja de contar en la Nevera 3, que ya no se vende por partes.</div></div>
    <section class="pila-2" aria-labelledby="r16-avisos"><h3 id="r16-avisos" class="t-chico semi">A quién le avisamos por correo</h3><ul class="lineas">
     <li class="aviso-fin">${ic('correo')}<div class="crece"><p><b class="medio">${esc(PROV.lacteos)}</b> <span class="t-chico c2">${PROV_CORREO.lacteos}</span></p><p class="t-chico c2">«Tu contrato terminó», solo con lo suyo. Sin el motivo.</p></div></li>
     <li class="aviso-fin">${ic('persona')}<div class="crece"><p class="t-chico c2">A ${esc(SD.monta)} no le llega nada: la Nevera 3 no estaba en ninguna tarea suya.</p></div></li></ul>${SD.practica ? '<p class="t-rotulo c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>' : ''}</section>
    <p class="t-chico c2">No se deshace. Si fue un error, vuelve a venderla desde Vender.</p>`,
    btn('Dejarlo así', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Sí, terminar', { v: 'peligro', ic: 'borrar', attrs: 'data-r16-ok="sinmueble"' }), t);
}

/* ── 4 y 7. «Revisar el armado»: «Subir la foto tú», y «Recordarle» cuando no hay a quién avisar ── */
function revisarArmado(m) {
  const B = base();
  if (!m) return `<section class="tarjeta" id="armado" aria-labelledby="armado-tit"><div class="tarjeta-cab"><h2 id="armado-tit">Revisar el armado</h2></div>${vacio('hecho', 'Nada por revisar', 'No hay fotos por revisar ni armados atrasados.')}</section>`;
  const c = SD.con.find(x => x.id === m.c), col = PCOLOR[c.p], nombre = PROV[c.p] || V.prov;
  const otros = SD.mon.filter(x => ['revisar', 'nosepudo', 'armar', 'otra', 'dibujo'].includes(x.e) && monVivo(x) && x.id !== m.id).map(x => `<a class="chip" href="${B}/vender/panel?m=${x.id}#armado">${esc(E(x.k).n)}<span class="n">${NOMBRE_MT[x.e]}</span></a>`).join('');
  const deQuien = m.porQuien ? (m.porQuien === yo() ? 'Tu foto' : `La foto de ${esc(m.porQuien)}`) : `La foto de ${SD.monta}`;
  let det;
  if (m.e === 'revisar') det = `<div class="lado-a-lado"><figure>${estante(col, null, false, nombre)}<figcaption><b>Cómo debe quedar</b></figcaption></figure><figure>${estante(col, 'Hoy, ' + m.hora, true)}<figcaption><b>${deQuien}</b>, hoy ${/ahora/.test(m.hora) ? '' : 'a las '}${m.hora}</figcaption></figure></div>
    <p class="t-chico c2">Falta el cartel de arriba en la foto: compáralo antes de aprobar.</p>
    <div class="fila-4"><label class="campo crece"><span>Si pides otra foto, el motivo</span><span class="selector"><select class="entrada" id="motivo-v"><option>Falta el cartel de arriba</option><option>Productos fuera de lugar</option><option>La foto no se ve bien</option></select>${ic('abajo')}</span></label></div>
    <div class="fila envuelve">${btn('Aprobar', { v: 'pri', ic: 'ok', id: 'aprobar', attrs: `data-aprobar="${m.id}"` })}${sinAQuien() ? btn('Pedir otra foto', { ic: 'camara', dis: MOTIVO_SIN_A_QUIEN() }) : btn('Pedir otra foto', { ic: 'camara', attrs: `data-pedir="${m.id}"` })}</div>
    <p class="t-rotulo c2">Aprobar se deshace durante 10 minutos. «Pedir otra foto» le escribe a ${SD.monta}: no se deshace.</p>`;
  else if (m.e === 'nosepudo') det = noSePudoHTML(m, c);
  else if (m.e === 'dibujo') det = `<div class="alerta">${ic('subir')}<div class="crece"><b>Falta la foto o el dibujo de cómo debe quedar armado</b>Súbelo y a ${SD.monta} le llega la tarea.<div class="mt-2">${btn('Subir la foto o el dibujo', { v: 'pri', tam: 'chico', ic: 'subir', attrs: `data-subir="${m.id}"` })}</div></div></div>`;
  else { const n = dias(m.e === 'armar' ? m.desde : m.pedida, HOY), tarde = n >= DIAS_ATRASO;
    const sin = sinAQuien() ? `<p class="linea-estado">${ic('info')}<span>Nadie recibe los avisos de montaje de ${esc(SD.n)}: «Recordarle» no le llegaría a nadie.</span>${enlace('Elegir quién los recibe', '#config/equipo')}</p>` : '';
    det = `<div class="alerta ${tarde ? 'alerta-error' : ''}">${ic('reloj')}<div class="crece"><b>${m.e === 'armar' ? `Arrancó el ${f(m.desde)} y no tiene foto: ${tarde ? `lleva ${n} días` : haceDias(n)}` : `Pediste otra foto el ${f(m.pedida)}, ${haceDias(n)}`}</b>${m.e === 'otra' ? m.motivo + '. ' : ''}${tarde ? `Con ${DIAS_ATRASO} días o más pasa a «Te toca a ti»: recuérdale a ${SD.monta} o sube tú la foto.` : `Le toca a ${SD.monta}.`}</div></div>
     <div class="lado-a-lado"><figure>${estante(col, null, false, nombre)}<figcaption><b>Cómo debe quedar</b></figcaption></figure><figure><div class="sin-foto">Todavía no hay foto</div><figcaption>${deQuien}</figcaption></figure></div>
     <div class="fila envuelve">${DONE.has(SD.id + 'mo-' + m.id) ? `<span class="t-chico c2">${ic('ok')} Le recordaste hoy.</span>` : btnRecordar('Recordarle a ' + SD.monta, `${SD.id}mo-${m.id}`, 'v', `Le recordaste a ${SD.monta} la foto de la ${E(m.k).n}`)}${btn('Subir la foto tú', { tam: 'chico', ic: 'camara', attrs: `data-r16-subir="${m.id}" aria-haspopup="dialog"` })}</div>${sin}
     <p class="t-rotulo c2">${sinAQuien() ? '' : `«Recordarle» le escribe a ${SD.monta}: no se deshace. `}${def('Subir la foto tú', `Si tomaste tú la foto en la tienda, o te llegó por otro lado. A ${SD.monta} se le quita la tarea, sin correo.`)}</p>`; }
  return `<section class="tarjeta" id="armado" aria-labelledby="armado-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="armado-tit">Revisar el armado</h2><div class="t-chico c2">${nomCod(m.k)}, ${esc(nombre)}</div></div><span class="ins ins-neutro">${NOMBRE_MT[m.e]}</span></div>
    <div class="tarjeta-cuerpo pila">${det}${otros ? `<div class="pila-2"><span class="t-chico c2">También por revisar:</span><div class="chips">${otros}</div></div>` : ''}</div></section>`;
}
function dlgSubirFoto(id, t) {
  const m = SD.mon.find(x => x.id === id);
  dialogo(`Subir la foto del armado de la ${esc(E(m.k).n)}`, `<p class="t-chico c2">Si tomaste tú la foto en la tienda, o te llegó por otro lado. A ${esc(SD.monta)} se le quita la tarea de esta foto; no le llega ningún correo.</p>
    <div class="soltar-r12">${ic('camara', 20)}<div class="crece"><b class="medio">foto-${E(m.k).cod.toLowerCase()} (ejemplo).jpg</b><div class="t-chico c2">Foto, 2,1 MB · tomada hoy</div></div>${btn('Elegir otra', { tam: 'chico', attrs: 'data-aviso="En el prototipo no se sube nada."' })}</div>
    <label class="casilla"><input type="checkbox" id="r16-aprobada" checked><span>Ya la comparé con cómo debe quedar: está bien. <span class="c2">Se aprueba y el contrato pasa a Vigente.</span></span></label>`,
    btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Subir la foto', { v: 'pri', ic: 'subir', attrs: `data-r16-subir-ok="${id}"` }), t);
}

/* ── 6. Editar un contrato firmado: otro mueble se vende aparte ── */
function otroMuebleHTML() {
  return `<p class="linea-estado">${ic('info')}<span><b>¿Otro mueble?</b> A un contrato firmado no se le agregan muebles: véndelo aparte desde Vender y queda en su propio contrato, con su correo.</span>${enlace('Vender otro espacio', `${base()}/venta/1?nuevo=1`)}</p>`;
}

/* ── 10. «Correos»: qué salió, a quién y cuándo. «Ver el correo» se arma ahora, con los datos de hoy ── */
const HORAS = ['10:14 a. m.', '11:02 a. m.', '3:26 p. m.', '9:48 a. m.', '4:10 p. m.'];
const horaDe = s => HORAS[[...s].reduce((a, ch) => a + ch.charCodeAt(0), 0) % HORAS.length];
function correosDe(cs) {
  const c = cs[0], av = AVISOS_SEDE[SD.id] || {}, L = [];
  const firma = c.firma || [masDias(lineasDe(c).reduce((a, x) => x.d < a ? x.d : a, '9'), -6), HOY].sort()[0], hora = horaDe(grupoDe(c));
  if (!c.apartado) L.push(PROV_CORREO[c.p] ? { tipo: 'proveedor', n: 'Contrato nuevo', a: esc(PROV[c.p]), dir: PROV_CORREO[c.p], nota: 'Solo su contrato', d: f(firma), h: hora }
    : { tipo: null, n: 'Contrato nuevo', a: esc(PROV[c.p]), dir: '', nota: 'No salió: no tiene correo', d: f(firma), h: hora });
  if (!c.apartado && av.comercial && lineasDe(c).filter(x => etapaV(x))[0].p === c.p) // comercial recibe uno por venta: va en el primer contrato
    L.push({ tipo: 'comercial', n: 'Resumen de la venta', a: `Comercial de ${esc(SD.n)}`, dir: av.comercial, nota: 'Con precios: es interno', d: f(firma), h: hora });
  cs.filter(x => x.editado).forEach(x => L.push({ tipo: 'cambio', n: 'Tu contrato cambió', a: esc(PROV[c.p]), dir: PROV_CORREO[c.p], nota: 'Solo su contrato', d: f(x.editado), h: '9:05 a. m.' }));
  cs.filter(x => !x.apartado && montaDe(x) !== 'nada').forEach(x => L.push({ tipo: 'montaje', k: x.k, n: `Aviso de montaje: ${esc(E(x.k).n)}`, a: esc(MONTA0[SD.id] || 'Quien monta'), dir: av.montaje || '', nota: 'Sin precios', d: f([masDias(x.d, -2), HOY].sort()[0]), h: '7:30 a. m.' }));
  CORREO_SESION.filter(x => cs.some(y => y.id === x.c)).forEach(x => L.push(x.tipo === 'reenvio'
    ? { tipo: 'proveedor', n: 'Contrato reenviado', a: esc(PROV[c.p]), dir: PROV_CORREO[c.p], nota: 'Solo su contrato', d: '', h: x.hora }
    : { tipo: 'recordar', k: x.k, n: `Recordatorio: la foto de la ${esc(E(x.k).n)}`, a: esc(MONTA0[SD.id]), dir: av.montaje, nota: 'Sin precios', d: '', h: x.hora }));
  return L;
}
function correosHTML(cs) {
  const c = cs[0], L = correosDe(cs);
  if (!L.length) return `<p class="t-chico c2">Todavía ninguno: el correo al proveedor sale al firmar.</p>`;
  const cuando = x => SD.practica ? 'No salió: es de práctica' : x.d ? `${x.d}, ${x.h}` : x.h;
  const ver = x => !x.tipo ? '' : enlace('Ver el correo', null, { attrs: `${['proveedor', 'cambio'].includes(x.tipo) ? `data-correo="${x.tipo}:${c.id}"` : `data-r16-correo="${x.tipo}:${c.id}:${x.k || ''}"`} aria-haspopup="dialog" aria-label="Ver el correo «${x.n.replace(/<[^>]+>/g, '')}»"` });
  return `<p class="t-chico c2">Lo que salió por correo de este contrato, a quién y cuándo. ${def('Ver el correo', 'Se arma ahora, con los datos de hoy: RECABRA no guarda una copia de cada correo. Si el contrato cambió después, lo ves como quedó.')}</p>
    <div class="tabla-env mt-2"><table class="tabla t-chico" data-correos><caption class="vh">Correos del contrato con ${esc(PROV[c.p])}</caption><thead><tr><th scope="col">Qué correo</th><th scope="col">A quién</th><th scope="col">Cuándo</th><th scope="col"><span class="vh">Ver</span></th></tr></thead><tbody>
    ${L.map(x => `<tr><td><b class="medio">${x.n}</b><div class="t-rotulo c2">${x.nota}</div></td><td>${x.a}${x.dir ? `<div class="t-rotulo c2">${x.dir}</div>` : ''}</td><td>${cuando(x)}</td><td>${ver(x)}</td></tr>`).join('')}</tbody></table></div>
    ${SD.practica ? `<p class="t-rotulo c2 mt-2">En la sede de ejemplo no sale ningún correo: esto es lo que saldría.</p>` : ''}`;
}
const NOTA_CORREO = () => `<p class="linea-estado">${ic('info')}<span>Armado ahora, con los datos de hoy. RECABRA no guarda una copia del que salió.</span></p>`;
correoHTML = (o => function () { return NOTA_CORREO() + o.apply(this, arguments); })(correoHTML); // el del proveedor y «Tu contrato cambió» (vistas5)
function dlgCorreo(tipo, id, k, t) {
  const c = SD.con.find(x => x.id === id), cs = lineasProv(c).length ? lineasProv(c) : [c], av = AVISOS_SEDE[SD.id] || {}, fila = (a, b) => `<tr><td>${a}</td><td class="medio">${b}</td></tr>`;
  let tit, cuerpo;
  if (tipo === 'comercial') { tit = 'El resumen de la venta, para comercial';
    cuerpo = NOTA_CORREO() + `<p class="t-chico c2">Para: ${av.comercial}. Es interno: lleva los precios.</p><div class="correo"><p class="semi">Venta en ${esc(SD.n)}: ${esc(nombresDe(lineasDe(c).filter(x => etapaV(x))))}</p><table class="tabla tabla-lectura t-chico"><tbody>${lineasDe(c).filter(x => etapaV(x)).map(x => fila(`${esc(E(x.k).n)} <span class="cod">${x.cod || E(x.k).cod}</span>`, `${esc(PROV[x.p])}, ${f(x.d)} – ${f(x.h)}, ${x.cobro ? `el ${x.cobro.pct} % de las ventas` : $$(x.m) + ' al mes'}`)).join('')}</tbody></table></div>`; }
  else if (tipo === 'montaje') { const x = cs.find(y => y.k === k) || c; tit = 'El aviso de montaje';
    cuerpo = NOTA_CORREO() + `<p class="t-chico c2">Para: ${esc(MONTA0[SD.id])} y los responsables de montaje de ${esc(SD.n)} (${av.montaje}). Sin precios.</p><div class="correo"><p class="semi">Montaje: ${esc(E(x.k).n)} (${x.cod || E(x.k).cod})</p><table class="tabla tabla-lectura t-chico"><tbody>${fila('Proveedor', esc(PROV[x.p]))}${fila('Dónde', esc(mueble(E(x.k).m).donde))}${fila('Desde', f(x.d))}</tbody></table><p class="t-chico">${enlace('Abrir la tarea', '#t/k3m9-ejemplo')}: abre sin contraseña, solo esta tarea.</p></div>`; }
  else { tit = 'El recordatorio a quien monta';
    cuerpo = NOTA_CORREO() + `<p class="t-chico c2">Para: ${esc(MONTA0[SD.id])} (${av.montaje}). Sin precios.</p><div class="correo"><p class="semi">Falta la foto del armado: ${esc(E(k).n)}</p><table class="tabla tabla-lectura t-chico"><tbody>${fila('Proveedor', esc(PROV[c.p]))}${fila('Dónde', esc(mueble(E(k).m).donde))}</tbody></table><p class="t-chico">${enlace('Abrir la tarea', '#t/k3m9-ejemplo')}: abre sin contraseña, solo esta tarea.</p></div>`; }
  dialogo(tit, cuerpo, btn('Cerrar', { attrs: 'data-cerrar-capa="1"' }), t);
}

document.addEventListener('click', ev => {
  const t = ev.target.closest('button, a'); if (!t) return;
  const d = t.dataset; if (t.getAttribute('aria-disabled') === 'true') return;
  if (d.r16Dlg) { dlgCaso(d.r16Dlg, t); return; }
  if (d.r16Ok === 'termino') { const v = +(($('#r16-pct') || {}).value || '').replace(/\D/g, '') || 30, id = SD.id + 'dc-termino'; DONE.add(id); cerrarCapaSiDialogo();
    conDeshacer('v', `Le pusiste el ${v} % de la cara al contrato GON-02·B·PC3 de ${PROV.snacks}`, () => DONE.delete(id), () => ruta()); return; }
  if (d.r16Ok === 'sinmueble') { DONE.add(SD.id + 'dc-sinmueble'); cerrarCapaSiDialogo();
    sinDeshacer('v', `Terminaste la participación de ${PROV.lacteos} en la Nevera 3${SD.practica ? '. En la sede de ejemplo no salió ningún correo' : `. Le avisamos por correo a ${PROV.lacteos}`}`, null, () => ruta()); return; }
  if (d.r16Subir) { dlgSubirFoto(d.r16Subir, t); return; }
  if (d.r16SubirOk) { const m = SD.mon.find(x => x.id === d.r16SubirOk), antes = Object.assign({}, m), ok = ($('#r16-aprobada') || {}).checked; cerrarCapaSiDialogo();
    if (ok) { m.e = 'aprobado'; conDeshacer('v', `Subiste la foto de la ${E(m.k).n} y la aprobaste: el contrato pasa a Vigente`, () => Object.assign(m, antes), () => irA(`${base()}/vender/panel#armado`)); }
    else { m.e = 'revisar'; m.hora = 'ahora'; m.porQuien = yo(); conDeshacer('v', `Subiste la foto de la ${E(m.k).n}: queda por revisar`, () => { Object.keys(m).forEach(k => delete m[k]); Object.assign(m, antes); }, () => irA(`${base()}/vender/panel?m=${m.id}#armado`)); }
    return; }
  if (d.r16Correo) { const [tipo, id, k] = d.r16Correo.split(':'); dlgCorreo(tipo, id, k, t); return; }
});
