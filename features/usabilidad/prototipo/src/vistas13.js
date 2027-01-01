/* =====================================================================
   25. RONDA 20: once decisiones que dejó la revisión final del rediseño (rama `claude/rediseno-etapas-1798754810`,
   issue #173), cada una con sus opciones (1 ene 2027). Solo del prototipo: `?r20=1a` (o varias, `?r20=1a,2b`) dibuja
   esa opción en su pantalla real, con el cartel de la opción arriba, lo que cambia marcado con raya y la línea
   «Si eliges …» debajo. Sin el parámetro, el prototipo es el aprobado (rondas 1 a 19): nada de esto se ve.
   1 a 4, Diseñar el plano y el contrato: eliminar un mueble con contrato · «Deshacer» en los avisos · copiar el plano
   de EJEMPLO · «Editar este mueble». 5 a 8, Planogramas: topes y reserva · qué se mide · «Del ERP» · formas de las
   piezas. 9 a 11, quien monta: solo su app · la foto de un toque · la ruta desde la entrada. La primera opción de
   cada decisión es la recomendada.
   ===================================================================== */
const R20_DEC = {
  1: 'Eliminar un mueble que tiene contrato',
  2: '«Deshacer» en los avisos de Diseñar el plano',
  3: '«Empezar copiando el plano de EJEMPLO»',
  4: '«Editar este mueble» y el «⋯» de la tarjeta',
  5: 'Sugerir el reparto: topes y reserva',
  6: 'Qué se mide por defecto al sugerir el reparto',
  7: '«Del ERP», al agregar productos',
  8: 'Las formas «Estantes» y «A mano»',
  9: 'Quien monta, solo con su app',
  10: '«Tomar la foto» de un toque, en un espacio vendido',
  11: 'La ruta desde la entrada y el plano isométrico',
};
const R20_NADA = 'No hay nada que deshacer.';
const R20_OP = {
  '1a': { t: 'No se elimina mientras tenga contrato: lo dice y lleva al contrato', si: 'El diálogo dice que la Punta de góndola 1 tiene contrato con Snacks (ejemplo) hasta el 31 mar 2027 y que no se puede eliminar; «Ver el contrato» abre su ficha, donde está «Terminar contrato». Es lo mismo que ya decide el servidor al guardar el plano: solo cambia lo que dice la pantalla.', fin: R20_NADA,
    si2: '«Se vende» queda marcado y no se puede desmarcar, con su porqué: tiene contrato hasta el 31 mar 2027. «Eliminar el mueble» abre el diálogo que lo explica.', fin2: R20_NADA },
  '1b': { t: '«Eliminar y terminar el contrato», en un paso', si: 'El diálogo muestra el contrato y a quién se le avisa. Al confirmar, RECABRA termina hoy el contrato con Snacks (ejemplo), con los correos de siempre, y después quita el mueble del plano. Desmarcar «Se vende» hace lo mismo. Son dos pasos en el servidor: si el plano no se pudiera guardar, el contrato ya quedó terminado.', fin: 'No se deshace: terminar un contrato avisa por correo.' },
  '1c': { t: 'Cumplir lo que hoy promete el diálogo: el contrato queda en Pendientes', si: 'El mueble se elimina y su contrato sigue vivo, en Pendientes, como «Contrato sin mueble en el plano», hasta que lo ubiques o lo termines. Hay que quitar una regla del servidor que se puso a propósito: nació del caso «está libre y el sistema dice que está ocupado».', fin: 'El mueble vuelve con «Deshacer», mientras no guardes el plano.' },
  '2a': { t: 'Solo el último aviso trae «Deshacer»', si: 'Los avisos de antes se quedan sin botón. «Deshacer» siempre vuelve un paso atrás, como Ctrl Z o el «Deshacer» de arriba, así que solo tiene sentido en el último. El diálogo de eliminar dice «Se deshace con «Deshacer», arriba, o con Ctrl Z».', fin: 'Cada «Deshacer» vuelve un paso atrás.' },
  '2b': { t: 'Cada aviso deshace lo suyo', si: 'El «Deshacer» de cada aviso vuelve atrás solo esa acción, si después nada tocó el mismo mueble. Si algo lo tocó (aquí, la copia de la Isla se marcó para vender), su botón se apaga y dice por qué. Hay que programar cómo deshacer una acción del medio sin deshacer las de después.', fin: 'Se deshace mientras el aviso esté a la vista.' },
  '2c': { t: 'Como el dibujo: «Deshacer» durante 10 minutos', si: 'Cada aviso deshace lo suyo durante 10 minutos, aunque después hayas hecho otras cosas. Como el aviso se va a los pocos segundos, hace falta un lugar nuevo donde encontrar lo hecho (Diseñar el plano no tiene «Hecho hoy») y deshacer a mitad de la fila, como en B.', fin: 'Se deshace durante 10 minutos.' },
  '3a': { t: 'Copiar la ficha física entera, como en EJEMPLO', si: 'Cada mueble llega con su alto, color, entrepaños, módulo y cómo se vende: la Góndola 1 y la Nevera 1 se siguen vendiendo por participación (%), como en EJEMPLO. Nada comercial: sin proveedores, fechas, valores ni notas. Es lo que ya guarda el plano de cada mueble: la base no cambia.', fin: 'Se deshace con «Deshacer».' },
  '3b': { t: 'Como está hoy: solo el tipo, el tamaño y el lugar', si: 'Un mueble sin modelo llega con el alto, el color y los entrepaños de siempre de su tipo, y vendido entero: la Góndola 1 y la Nevera 1, que en EJEMPLO se venden por participación, llegan enteras. La página nueva no cambia cómo se vende un mueble: para arreglarlo hay que apagar «Probar el diseño nuevo».', fin: 'Se deshace con «Deshacer».' },
  '4a': { t: 'Como el dibujo: el contrato entero, con ese mueble abierto', si: '«Editar este mueble», en la ficha, y «Editar el contrato», en el «⋯» de la tarjeta, abren el contrato con Café (ejemplo) entero, con el lápiz de la Punta de góndola 2 ya abierto. Lo demás del contrato se ve y se cambia si quieres. Guardar manda un solo correo por persona, como hoy.', fin: 'No se deshace: avisa por correo (como hoy).' },
  '4b': { t: 'Como está hoy', si: 'Desde la ficha, «Editar este mueble» abre solo la Punta de góndola 2, como si fuera un contrato de un mueble: no se ve que va con la Góndola 2 · lado A.', fin: 'No se deshace: avisa por correo.',
    si2: 'Desde el «⋯» de la tarjeta se abre el contrato entero, con todo cerrado: hay que buscar la Punta de góndola 2 y tocar su lápiz.', fin2: 'No se deshace: avisa por correo.' },
  '5a': { t: 'Reglas fijas, sin nada que configurar', si: 'Arriba de la tabla, una frase con las dos reglas; lo demás se reparte según lo vendido. No se cambian en ningún lado y no se guardan: la base no cambia. Sin fila de reserva. «Cambiar en Configuración» se va.', fin: '«Pasar al borrador» se deshace, como hoy.' },
  '5b': { t: 'Topes y reserva por cara, que se cambian', si: 'Cada cara guarda su mínimo, su máximo y su reserva para productos nuevos, con «Cambiar». Lo sugerido los respeta y la reserva sale como una fila. Necesita una tabla nueva en la base (los topes de cada cara); las de hoy no cambian.', fin: 'Cambiar los topes se deshace; «Pasar al borrador», también.' },
  '5c': { t: 'Sin topes ni reserva, como está hoy', si: 'Lo sugerido es proporcional a lo vendido, sin frase de topes ni fila de reserva. Al pasarlo al borrador nadie queda con menos de 1 %. Un producto nuevo, todavía sin ventas, puede quedar casi sin espacio.', fin: '«Pasar al borrador» se deshace, como hoy.' },
  '6a': { t: 'Mitad unidades y mitad pesos, como el dibujo (así está)', si: 'Se abre midiendo mitad y mitad; con las fichas lo cambias para esa vez. Si tu ERP no manda las unidades de todos los productos, mide en pesos y lo dice. Las «Sugerencias de reparto» del Panel de planogramas miden igual (antes medían en pesos).', fin: 'No se guarda nada: se abre siempre igual.' },
  '6b': { t: 'En pesos, como medía antes', si: 'Se abre en pesos, y las «Sugerencias de reparto» del Panel de planogramas vuelven a medir en pesos. Un producto barato que se vende mucho pesa menos. Con las fichas pruebas otra medida para esa vez.', fin: 'No se guarda nada: se abre siempre igual.' },
  '6c': { t: 'Lo elige quien administra en cada cara', si: 'Con «Medir siempre así en esta cara», cada cara guarda su medida, y el Panel de planogramas usa la de cada una. Necesita una tabla nueva en la base (cómo se mide cada cara); las de hoy no cambian.', fin: 'Se cambia cuando quieras.' },
  '7a': { t: 'Buscar en el catálogo de tu ERP', si: 'Busca por nombre, código o código de barras en los productos que tu ERP ya le mandó a RECABRA (con Siesa, sus ítems; con la API, sus productos). Salen también los que todavía no se venden en EJEMPLO, marcados «Nuevo en esta sede». La búsqueda ya existe (la usa hoy el planograma de siempre) y solo lee: no escribe en el ERP ni cambia la base. Sin catálogo, salen los de la sede, como hoy.', fin: 'Agregar se deshace, como hoy.' },
  '7b': { t: 'Como está hoy: solo los productos que ya están en la sede', si: 'Salen los productos que ya están en EJEMPLO, con una línea que lo dice. Uno nuevo se escribe a mano, con su código del ERP, para que la sugerencia lo cruce con las ventas.', fin: 'Agregar se deshace, como hoy.' },
  '8a': { t: 'Un enlace a la vista «Caras»', si: 'En «Ubicar en la cara», una línea que dice dónde se dibujan las otras formas, con el enlace que abre esta cara en «Caras», el editor de hoy. Lo demás sigue en franjas. Ya está programado: no hay que hacer las formas otra vez.', fin: 'Lo que cambias en «Caras» se deshace como allí.' },
  '8b': { t: 'Traer las formas a la página nueva', si: 'Con un producto elegido, «Forma»: Franja · Estantes · A mano. Estantes la pega a lo ancho de un entrepaño; a mano la dibujas punto por punto. Hay que traer el editor de formas de «Caras» a esta página.', fin: 'Cada cambio se deshace, como el borrador.' },
  '8c': { t: 'Solo franjas', si: 'La página nueva solo dibuja franjas y no habla de otras formas. Un planograma con una pieza a lo ancho o a mano se ve igual, pero al tocar − o + se vuelve a acomodar en franjas. «Caras» queda solo con el diseño de siempre.', fin: 'Cada cambio se deshace, como el borrador.' },
  '9a': { t: 'Solo la barra de su app, como el dibujo', si: 'Arriba, el logo, la sede y su inicial (que abre «Salir»); abajo, Hoy · Enviadas · Avisar. Sin buscador, sin «Tus sedes» ni el Panel de ventas con sus Indicadores: si abre una dirección de administración, ve «Vender lo hace quien administra». Nunca ve dinero, como hoy.', fin: R20_NADA },
  '9b': { t: 'Como está hoy: la barra del diseño nuevo y lo de antes', si: 'Arriba, la barra de administración (con el buscador y el menú de la cuenta), «Todas las sedes» y las pestañas Panel de ventas (con Hoy e Indicadores) y Panel de planogramas, que es su app. Son más lugares que revisar para que nunca vea dinero.', fin: R20_NADA },
  '10a': { t: 'Un toque: se abre la cámara y confirmas', si: '«Tomar la foto» abre la cámara del teléfono. Con la foto tomada sale esta pantalla: «Mandar la foto» o «Tomar otra». Queda como «Lo monté», con su foto, igual que hoy. Sin señal, se guarda en el teléfono y se manda sola. «No se pudo» sigue en la tarea. La foto de un planograma ya abre la cámara así (y la manda sin preguntar).', fin: 'Mandada, no se deshace (como hoy): si quedó mal, quien administra pide otra.' },
  '10b': { t: 'Como está hoy: el formulario de montaje', si: '«Tomar la foto» abre el formulario de siempre: «¿Lo montaste?» con «Lo monté» y «No pude», la foto, quién reporta, una nota y «Confirmar». Son tres toques más que en un planograma.', fin: 'Mandado, no se deshace.' },
  '11a': { t: 'Como el dibujo: la ruta desde la entrada', si: 'En la tarea, «Dónde queda» dibuja el camino desde la entrada hasta el mueble, con una flecha, y lo dice en palabras. El plano isométrico de «Nuevo planograma» va en las dos opciones: no se decide aquí.', fin: R20_NADA,
    si2: 'En «Nuevo planograma», el plano isométrico (el de Vender) con solo lo que lleva planograma, en lugar del plano chico de hoy. Va en A y en B.', fin2: R20_NADA },
  '11b': { t: 'Como está hoy: el plano chico, sin ruta', si: 'La tarea trae el plano chico de siempre con el mueble marcado y, si hay una referencia cerca (las cajas, la entrada), una frase. El plano isométrico de «Nuevo planograma» va igual: no se decide aquí.', fin: R20_NADA },
};
const r20 = () => (qp('r20') || '').split(',').filter(x => R20_OP[x]);
const r20De = n => r20().find(x => x.slice(0, -1) === String(n));
const r20N = o => o.slice(0, -1);
const r20Letra = o => o.slice(-1).toUpperCase();
const r20Cuantas = n => Object.keys(R20_OP).filter(x => r20N(x) === String(n)).length;
const r20Si = (o, segunda) => { const x = R20_OP[o]; return `<div class="r20-si" data-r20-si="${o}"><p class="t-chico"><b>Si eliges ${r20Letra(o)}:</b> ${segunda ? x.si2 : x.si} <b>${segunda ? x.fin2 : x.fin}</b></p></div>`; };
/* Envuelve la etiqueta que empieza en `marcador` (hasta su cierre) en la zona marcada, con lo extra y la línea «Si eliges». */
function r20Envolver(h, marcador, o, { crop, extra = '', segunda = false, antes = '' } = {}) {
  const i = h.indexOf(marcador); if (i < 0) return h;
  const tag = /^<(\w+)/.exec(h.slice(i))[1], re = new RegExp(`<${tag}\\b|</${tag}>`, 'g'); re.lastIndex = i;
  let d = 0, m, fin = -1;
  while ((m = re.exec(h))) { if (m[0][1] === '/') { if (--d === 0) { fin = m.index + m[0].length; break; } } else d++; }
  if (fin < 0) return h;
  return h.slice(0, i) + `<div class="r20-zona r20-cambia" data-r20-crop="${crop || o}">${antes}${h.slice(i, fin)}${extra}${r20Si(o, segunda)}</div>` + h.slice(fin);
}

/* El cartel de arriba: qué decisión y qué opción se ve. No es parte de la app. */
function r20Cartel(L) {
  const una = o => `<li class="r20-op"><div class="crece"><p class="semi">Decisión ${r20N(o)} de 11: ${R20_DEC[r20N(o)]}</p><p class="t-chico">Opción ${r20Letra(o)} de ${r20Cuantas(r20N(o))}: ${R20_OP[o].t}</p></div>${o.endsWith('a') ? '<span class="ins r20-reco">Recomendada</span>' : `<span class="ins ins-neutro">Opción ${r20Letra(o)}</span>`}</li>`;
  return `<aside class="r20-cartel" aria-label="Ronda 20: la opción que muestra este dibujo"><p class="t-rotulo c2">Ronda 20 · para decidir · es un dibujo, no la app. Lo marcado con raya es lo que cambia.</p><ul class="r20-ops">${L.map(una).join('')}</ul></aside>`;
}
marco = (o => function (html, opts) { const L = r20(); return o.call(this, L.length ? r20Cartel(L) + html : html, opts); })(marco);
/* En la app de quien monta, el cartel va arriba del teléfono */
cel = (o => function (html, nav, enlace) { const L = r20(); if (!L.length) return o.apply(this, arguments);
  let h = o.call(this, html, nav, enlace);
  if (r20De(9) === '9b') h = h.replace(/<header class="cel-top">[\s\S]*?<\/header>/, r20BarraDeHoy());
  else if (r20De(9) === '9a') h = h.replace(/<header class="cel-top">[\s\S]*?<\/header>/, x => `<div class="r20-zona r20-cambia r20-sin-relleno">${x}</div>`);
  return r20Cartel(L) + h;
})(cel);
/* Pone unos avisos fijos abajo (Diseñar el plano): no se van solos, para el dibujo */
function r20Avisos(o, avisos, conSi = true) {
  setTimeout(() => { const a = $('#avisos'); if (!a) return; a.querySelectorAll('[data-r20-avisos]').forEach(x => x.remove());
    a.insertAdjacentHTML('beforeend', `<div class="r20-zona r20-cambia r20-avisos" data-r20-avisos="1" ${conSi ? `data-r20-crop="${o}"` : ''}>${avisos.map(([t, b]) => `<div class="aviso">${ic('hecho', 20)}<span>${t}</span>${b || ''}</div>`).join('')}${conSi ? r20Si(o) : ''}</div>`); }, 0);
}
const r20Deshacer = (dis) => btn('Deshacer', { tam: 'chico', ic: 'deshacer', dis });

/* ── 1: eliminar un mueble que tiene contrato (Diseñar el plano) ── */
const r20ContratosDe = id => SD.con.filter(c => E(c.k) && E(c.k).m === id && etapaV(c) && !c.apartado);
pDiseno = (o => function (sel) {
  let h = o.apply(this, arguments); const op1 = r20De(1), op2 = r20De(2), op3 = r20De(3);
  if (op1 === '1a' && sel && mueble(sel) && r20ContratosDe(sel).length) {
    const c = r20ContratosDe(sel)[0], motivo = `Tiene contrato con ${PROV[c.p]} hasta el ${f(c.h)}. Para dejar de venderla, primero termina el contrato.`;
    h = h.replace(`<input type="checkbox" checked data-uso="venta" data-m="${sel}"><span><b class="medio">Se vende</b><br><span class="t-chico c2">Aparece en Vender espacios, con su tarjeta de venta.</span></span>`,
      `<input type="checkbox" checked disabled aria-describedby="r20-vende-${sel}" data-uso="venta" data-m="${sel}"><span><b class="medio">Se vende</b><br><span class="t-chico c2" id="r20-vende-${sel}">${esc(motivo)}</span></span>`);
    h = r20Envolver(h, '<fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve', '1a', { crop: '1a-panel', segunda: true });
  }
  if (op2) {
    const A = [['Duplicaste la Isla de temporada.', op2 === '2a' ? '' : op2 === '2b' ? r20Deshacer('Después cambiaste la copia: usa «Deshacer», arriba.') : r20Deshacer()],
      ['Rotaste la Góndola 2.', op2 === '2a' ? '' : r20Deshacer()], ['La Isla de temporada (copia) se vende: aparece en Vender espacios.', r20Deshacer()]];
    if (op2 === '2b') A[0][0] += ' <span class="r20-aviso-nota">Ya no: después cambiaste la copia.</span>';
    r20Avisos(op2, A);
  }
  if (op3 && SD.id === 'norte') {
    const n = SD.muebles.length;
    r20Avisos(op3, [[op3 === '3a' ? `Copiaste el plano de EJEMPLO: ${n} muebles, con sus medidas y cómo se vende cada uno, sin sus contratos. Ajústalo a Sede Norte.` : `Copiaste el plano de EJEMPLO: ${n} muebles, sin sus contratos. Ajústalo a Sede Norte.`, r20Deshacer()]], false);
    const m = sel && mueble(sel);
    if (m && ['GON-01', 'NEV-01'].includes(m.id)) {
      const med = TIPO[m.tipo].med, alto = (med.match(/× (\d+) cm/) || [])[1], ent = (med.match(/(\d+) entrepaños/) || [])[1];
      const fila = (k, a, b) => `<dt>${k}</dt><dd>${op3 === '3a' ? a : b}</dd>`;
      const kv = `<dl class="kv r20-kv">${fila('Alto', `${alto} cm, como en EJEMPLO`, `El de siempre de su tipo (en EJEMPLO, ${alto} cm)`)}${ent ? fila('Entrepaños', `${ent}, como en EJEMPLO`, `Los de siempre (en EJEMPLO, ${ent})`) : ''}${fila('Color', 'El de EJEMPLO', 'El de siempre de su tipo')}${fila('Cómo se vende', 'Por participación (%), como en EJEMPLO', 'Entera (en EJEMPLO, por participación)')}</dl>`;
      if (op3 === '3b') h = h.replace(`<dt>Medidas</dt><dd>${m.med || med}</dd>`, `<dt>Medidas</dt><dd>${med.replace(/ × \d+ cm.*$/, ' cm; alto y entrepaños, los de siempre')}</dd>`);
      h = r20Envolver(h, '<dl class="kv">', op3, { antes: `<p class="t-chico semi">Lo que llegó de EJEMPLO</p>`, extra: kv });
    }
  }
  return h;
})(pDiseno);
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-eliminar]'); const op = r20De(1); if (!t || !op) return;
  const m = mueble(t.dataset.eliminar), cs = r20ContratosDe(m.id); if (!cs.length) return;
  ev.stopImmediatePropagation(); ev.preventDefault();
  const c = cs[0], prov = PROV[c.p], fila = `<li><span><b class="medio">${esc(prov)}</b>, hasta el ${f(c.h)} <span class="cod">${E(c.k).cod}</span></span></li>`;
  const cerrar = (x = 'Cancelar') => btn(x, { v: 'fantasma', attrs: 'data-cerrar-capa="1"' });
  if (op === '1a') dialogo(`La ${esc(m.n)} tiene contrato`, `<p>No se puede eliminar mientras tenga un contrato vivo: el contrato se quedaría sin lugar en la tienda.</p><ul class="lista-puntos t-chico">${fila}</ul><p class="t-chico c2">Para quitarla, primero termina el contrato desde su ficha. Después vuelve aquí y elimínala.</p>${r20Si('1a')}`,
    cerrar('Entendido') + btn('Ver el contrato', { v: 'pri', href: `${base()}/vender/panel/contrato/${c.id}` }), t);
  if (op === '1b') dialogo(`¿Eliminar la ${esc(m.n)} y terminar su contrato?`, `<p>Tiene contrato con ${esc(prov)} hasta el ${f(c.h)}. Si sigues:</p><ol class="lista-puntos t-chico"><li><span>Termina hoy, ${f(HOY)}, el contrato con ${esc(prov)}.</span></li><li><span>Se quita la ${esc(m.n)} del plano y de Vender espacios.</span></li></ol>
    <div class="pila-2"><span class="campo-rot">A quién le avisamos por correo</span><ul class="lista-puntos t-chico"><li><span>${esc(prov)}: «Tu contrato terminó», solo su espacio, sin precios.</span></li><li><span>${esc(SD.monta)}, sin precios: «Ya no tienes que armarla».</span></li></ul></div>
    <p class="t-rotulo c2">No se deshace. Si fue un error, vuelve a ponerla en el plano y a venderla desde Vender.</p>${r20Si('1b')}`,
    cerrar() + btn('Eliminar y terminar el contrato', { v: 'peligro', ic: 'borrar', attrs: 'data-cerrar-capa="1"' }), t);
  if (op === '1c') dialogo(`¿Eliminar la ${esc(m.n)}?`, `<p>Se quita del plano y de Vender espacios. Se deshace con «Deshacer».</p><p class="t-chico">Su contrato no se borra: queda en Pendientes como «Contrato sin mueble en el plano» hasta que lo ubiques o lo termines.</p><ul class="lista-puntos t-chico">${fila}</ul>${r20Si('1c')}`,
    cerrar() + btn('Eliminar el mueble', { v: 'peligro', ic: 'borrar', attrs: 'data-cerrar-capa="1"' }), t);
  const d = $('#capas .dialogo'); if (d) { d.dataset.r20Crop = op; d.classList.add('r20-cambia'); }
}, true);

/* ── 3: para copiar, la Sede Norte trae los muebles de EJEMPLO (sin nada comercial) ── */
(() => {
  const v = new URLSearchParams(location.hash.split('?')[1] || '').get('r20') || '';
  if (!/(^|,)3[ab]/.test(v)) return;
  const S = SEDES.find(x => x.id === 'norte'), EJ = SEDES.find(x => x.id === 'ejemplo');
  S.muebles = EJ.muebles.map(m => Object.assign({}, m)); S.esp = {};
  S.muebles.forEach(m => { if (m.lados) m.lados.forEach(l => { const k = m.id + '-' + l; S.esp[k] = { k, cod: m.id + '·' + l, n: m.n + ' · lado ' + l, corto: m.n + ' · ' + l, tipo: m.tipo, m: m.id, lado: l, uso: m.uso }; }); else S.esp[m.id] = { k: m.id, cod: m.id, n: m.n, corto: m.corto || m.n, tipo: m.tipo, m: m.id, uso: m.uso }; });
})();

/* ── 4: «Editar este mueble» (la ficha) y el «⋯» de la tarjeta: a dónde llevan ── */
cargarEdicion = (o => function (id, linea) {
  if (!(r20De(4) === '4b' && qp('uno'))) return o.apply(this, arguments);
  const c = SD.con.find(x => x.id === id); if (!c || (V.edita && V.edita.id === id)) return;
  V = nuevo(); V.edita = { id, ids: [c.id], antes: [Object.assign({}, c)] };
  V.esp = [c.k]; V.d = c.d; V.h = c.h; V.atajo = null; V.prov = PROV[c.p]; V.marca = c.marca || ''; V.correo = PROV_CORREO[c.p] || ''; V.precio = c.m;
})(cargarEdicion);
pVenta = (o => function (paso) {
  let h = o.apply(this, arguments); const op = r20De(4);
  if (!op || paso !== '2' || !V.edita) return h;
  if (op === '4b' && qp('uno')) return r20Envolver(h, '<section class="tarjeta', '4b');
  return r20Envolver(h, '<section class="grupo fm-lista"', op, { crop: op === '4b' ? '4b-tarjeta' : op, segunda: op === '4b' });
})(pVenta);

/* ── 5 y 6: Sugerir el reparto (topes y reserva; qué se mide) ── */
const R20_SUG = [['Gaseosa cola 1,5 L (ejemplo)', 35, 37.5, 'Vende el 30 % de las unidades y el 45 % de los pesos.'], ['Agua sin gas 600 ml (ejemplo)', 30, 30, 'Vende el 40 % de las unidades y el 20 % de los pesos.'],
  ['Jugo de naranja 1 L (ejemplo)', 20, 15, 'Vende el 10 % de las unidades y el 20 % de los pesos.'], ['Té frío 500 ml (ejemplo)', 15, 17.5, 'Vende el 20 % de las unidades y el 15 % de los pesos.']];
pPlan = (o => function (k, modo, q) {
  let h = o.apply(this, arguments); const op5 = r20De(5), op6 = r20De(6), op8 = r20De(8);
  if (modo === 'sugerir' && (op5 || op6)) {
    const iT = h.indexOf('Topes: mínimo'), iA = h.lastIndexOf('<div class="alerta">', iT), iF = h.indexOf('</table></div>', iT) + '</table></div>'.length;
    if (op5 && iT > 0) {
      const filas = R20_SUG.map(([p, hoy, sug, porque]) => `<tr><td class="medio">${p}</td><td class="num">${pct(hoy)}</td><td class="num semi">${pct(sug)}</td><td class="num">${pp(sug - hoy)}</td><td class="t-chico c2">${porque}</td></tr>`).join('');
      const tabla = x => x.replace(/<tbody>[\s\S]*?<\/tbody>/, `<tbody>${filas}</tbody>`);
      const seg = h.slice(iA, iF), tablaHoy = seg.slice(seg.indexOf('<div class="tabla-env">')).replace('<div class="tabla-env">', '<div class="tabla-env" tabindex="0" role="region" aria-label="Lo sugerido, producto por producto">');
      let nuevo;
      if (op5 === '5a') nuevo = `<div class="alerta">${ic('info')}<div class="crece"><b>Dos reglas fijas</b>Nadie baja de 1 frente (el 5 % de la cara). Un producto con menos de 13 semanas de ventas se queda con lo que tiene hoy.</div></div>${tabla(tablaHoy)}`;
      else if (op5 === '5b') nuevo = `<div class="alerta">${ic('info')}<div class="crece">Topes de esta cara: mínimo 10 % y máximo 35 % por producto, y una reserva del 5 % para productos nuevos. ${enlace('Cambiar', null, { attrs: 'aria-expanded="true" aria-controls="r20-topes"' })}</div></div>
        <div class="r20-topes" id="r20-topes"><label class="campo"><span>Mínimo por producto, en %</span><input class="entrada r20-num" value="10" inputmode="numeric" autocomplete="off"></label><label class="campo"><span>Máximo por producto, en %</span><input class="entrada r20-num" value="35" inputmode="numeric" autocomplete="off"></label><label class="campo"><span>Reserva para nuevos, en %</span><input class="entrada r20-num" value="5" inputmode="numeric" autocomplete="off"></label>${btn('Guardar para esta cara', { tam: 'chico', v: 'pri' })}</div>${tablaHoy}`;
      else nuevo = `<p class="t-chico c2">Lo sugerido es proporcional a lo vendido en estas 13 semanas.</p>${tabla(tablaHoy)}`;
      h = h.slice(0, iA) + `<div class="r20-zona r20-cambia" data-r20-crop="${op5}">${nuevo}${r20Si(op5)}</div>` + h.slice(iF);
    }
    if (op6) {
      const i0 = h.indexOf('<div class="fila-4"><div class="pila-2"><span class="campo-rot" id="medir-rot">');
      const med = q.get('medir') || (op6 === '6b' ? 'pesos' : 'mezcla');
      let seg = h.slice(i0, r20FinDe(h, i0)).replace(/aria-checked="(true|false)" href="([^"]*?)medir=(\w+)" (aria-current="true")?/g, (_, __, href, v) => `aria-checked="${v === med}" href="${href}medir=${v}" ${v === med ? 'aria-current="true"' : ''}`);
      const nota = op6 === '6a' ? 'Se abre así cada vez. Si tu ERP no manda las unidades de todos los productos, mide en pesos y lo dice. Las «Sugerencias de reparto» del Panel de planogramas miden igual.'
        : op6 === '6b' ? 'Se abre en pesos, como antes. Para probar otra medida, toca su ficha: no se guarda.' : '';
      const extra = op6 === '6c' ? `<label class="casilla r20-casilla"><input type="checkbox" checked><span><b class="medio">Medir siempre así en esta cara</b><br><span class="t-chico c2">Queda guardado para la ${esc(E(k).n)}. El Panel de planogramas usa lo de cada cara.</span></span></label>` : `<p class="t-chico c2">${nota}</p>`;
      h = h.slice(0, i0) + `<div class="r20-zona r20-cambia" data-r20-crop="${op6}">${seg}${extra}${r20Si(op6)}</div>` + h.slice(i0 + (r20FinDe(h, i0) - i0));
    }
  }
  if (op8 && q.get('ubicar') === '1') {
    const extra = op8 === '8a' ? `<p class="linea-estado">${ic('info')}<span>¿Un producto a lo ancho de un entrepaño, o con otra forma? Dibújalo en la vista «Caras».</span>${enlace('Abrir esta cara en «Caras»', `${base()}/planogramas/${k}`)}</p>`
      : op8 === '8b' ? `<div class="pila-2"><span class="campo-rot" id="r20-forma">Forma de Gaseosa cola 1,5 L (ejemplo)</span><div class="chips" role="radiogroup" aria-labelledby="r20-forma">${[['Franja', 'de arriba a abajo'], ['Estantes', 'a lo ancho'], ['A mano', 'cualquier forma']].map(([t, d], i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}">${t}<span class="n">${d}</span></button>`).join('')}</div><p class="t-chico c2">Estantes: la pieza va a lo ancho, pegada a un entrepaño. A mano: la dibujas punto por punto, con imán a los entrepaños y bordes.</p></div>`
      : `<p class="t-chico c2">Las piezas se dibujan en franjas, de arriba a abajo.</p>`;
    const i = h.indexOf('Cambia los frentes de cada producto con − y +');
    if (i > 0) h = r20Envolver(h.slice(0, h.lastIndexOf('<div class="alerta">', i)) + '<div class="alerta" data-r20-m="8">' + h.slice(h.lastIndexOf('<div class="alerta">', i) + '<div class="alerta">'.length), '<div class="alerta" data-r20-m="8">', op8, { extra });
  }
  return h;
})(pPlan);
/* El cierre de la etiqueta que empieza en i */
function r20FinDe(h, i) { const tag = /^<(\w+)/.exec(h.slice(i))[1], re = new RegExp(`<${tag}\\b|</${tag}>`, 'g'); re.lastIndex = i; let d = 0, m; while ((m = re.exec(h))) { if (m[0][1] === '/') { if (--d === 0) return m.index + m[0].length; } else d++; } return h.length; }

/* ── 7: «Del ERP» en «Agregar productos a la cara» ── */
agregarProdCuerpo = (o => function (tab) {
  const op = r20De(7); let h = o.apply(this, arguments);
  if (!op || tab !== 'erp') return h;
  const P = op === '7a'
    ? [['Agua sin gas 600 ml (ejemplo)', 'ERP 100231', 'Ya está en esta cara', false, true], ['Agua con gas 600 ml (ejemplo)', 'ERP 100245', 'Se vende en EJEMPLO: el 4 % de la categoría', true], ['Agua saborizada 500 ml (ejemplo)', 'ERP 100310', 'Nuevo en esta sede: todavía sin ventas aquí', false, false, true]]
    : [['Agua sin gas 600 ml (ejemplo)', 'ERP 100231', 'Ya está en esta cara', false, true], ['Agua con gas 600 ml (ejemplo)', 'ERP 100245', 'Se vende en EJEMPLO: el 4 % de la categoría', true]];
  const lista = P.map(([n, cod, d, marcado, ya, nuevo]) => `<label class="casilla"><input type="checkbox" ${marcado ? 'checked' : ''} ${ya ? 'disabled' : ''}><span class="crece">${n}${nuevo ? ' <span class="ins ins-neutro">Nuevo en esta sede</span>' : ''}<br><span class="t-chico c2"><span class="cod">${cod}</span> · ${d}</span></span></label>`).join('');
  const erp = op === '7a'
    ? `<label class="campo"><span>Buscar en el catálogo de tu ERP</span><span class="con-icono">${ic('buscar')}<input class="entrada" value="agua" placeholder="Nombre, código o código de barras" autocomplete="off"></span></label><div class="pila-2">${lista}</div><p class="t-rotulo c2">Salen los productos que tu ERP le mandó a RECABRA, también los que todavía no se venden en EJEMPLO. ¿No está? Escríbelo a mano.</p>`
    : `<label class="campo"><span>Buscar en los productos de la sede</span><span class="con-icono">${ic('buscar')}<input class="entrada" value="agua" placeholder="Nombre o código del ERP" autocomplete="off"></span></label><div class="pila-2">${lista}</div><p class="t-rotulo c2">El ERP manda las ventas por código, no los nombres: aquí salen los productos que ya están en la sede. Uno nuevo se escribe a mano, con su código del ERP.</p>`;
  h = h.replace(/(<div id="ap-panel"[^>]*>)[\s\S]*<\/div>$/, (_, a) => `${a}<div class="r20-zona r20-cambia">${erp}${r20Si(op)}</div></div>`);
  setTimeout(() => { const d = $('#capas .dialogo'); if (d) { d.dataset.r20Crop = op; d.classList.add('r20-cambia'); } }, 0);
  return h;
})(agregarProdCuerpo);

/* ── 9: la barra de hoy de quien monta (la de administración) ── */
function r20BarraDeHoy() {
  return `<div class="r20-zona r20-cambia r20-sin-relleno"><header class="barra r20-barra"><a class="logo" href="#monta" aria-label="RECABRA">${LOGO_SVG}</a>
    <div class="barra-der empuja">${btn('Buscar espacio, proveedor o contrato', { v: 'fantasma', solo: true, ic: 'buscar' })}<button type="button" class="btn btn-fantasma btn-chico" aria-label="Tu cuenta: ${SD.monta}"><span class="avatar" aria-hidden="true">${SD.monta[0]}</span></button></div></header>
    <div class="sedebar"><div class="sedebar-fila"><a class="btn btn-fantasma btn-chico volver-sedes" href="#inicio">${ic('volver')}Todas las sedes</a><span class="sedebar-sep" aria-hidden="true"></span><span class="sede-nombre">${esc(SD.n)}</span></div>
    <nav class="pestanas" aria-label="Secciones de la sede"><a class="pestana" href="#monta">Panel de ventas</a><a class="pestana" href="#monta" aria-current="page">Panel de planogramas</a></nav></div></div>`;
}
pMonta = (o => function () {
  const op = r20De(9); const h = o.apply(this, arguments); if (!op) return h;
  return h.replace('<main id="contenido" class="cel-cuerpo" tabindex="-1">', m => m + `<div data-r20-crop-fin="${op}">${r20Si(op)}</div>`);
})(pMonta);

/* ── 10 y 11: la tarea de quien monta ── */
pMontaTarea = (o => function (id, enviada, enl) {
  const op10 = r20De(10), op11 = r20De(11), t = tareas().find(x => x.id === id);
  if (op10 && !enviada && t && leerHash().path.endsWith('/foto')) {
    const vuelta = volverA('Volver a la tarea', `#monta/${id}`);
    if (op10 === '10a') return cel(`${vuelta}<div class="r20-zona r20-cambia" data-r20-crop="10a"><div><span class="ins ins-neutro">${t.camino}</span><h1 tabindex="-1" class="mt-2">¿Quedó como el dibujo?</h1><p class="c2">${esc(E(t.k).n)} · ${esc(t.quien)}</p></div>
      <figure class="tarjeta r20-foto"><div class="tarjeta-cuerpo">${estante(t.color, 'tomada hace un momento', false, t.quien)}</div><figcaption class="t-chico c2">La foto que tomaste (en el prototipo, un dibujo)</figcaption></figure>
      ${btn('Mandar la foto', { href: `#monta/${id}/enviada`, v: 'pri', ancho: true, ic: 'enviar', tam: 'grande' })}${btn('Tomar otra', { ancho: true, ic: 'camara', tam: 'grande' })}
      <p class="t-chico c2">Queda como «Lo monté», con tu foto. Sin señal, se guarda en el teléfono y se manda sola.</p>${r20Si('10a')}</div>`, 'hoy');
    const c = SD.con.find(x => x.id === SD.mon.find(m => m.id === id).c);
    return cel(`${vuelta}<div class="r20-zona r20-cambia" data-r20-crop="10b"><div><span class="ins ins-neutro">${t.camino}</span><p class="t-chico c2 mt-2">${E(t.k).cod} · ${esc(E(t.k).n)}</p><h1 tabindex="-1">${esc(t.quien)}</h1><p class="t-chico c2">${f(c.d)} – ${f(c.h)}</p></div>
      <div class="pila-2" role="group" aria-label="¿Lo montaste?"><span class="campo-rot" aria-hidden="true">¿Lo montaste?</span><div class="r20-dos">${btn('Lo monté', { ic: 'ok', tam: 'grande', attrs: 'aria-pressed="true"' })}${btn('No pude', { ic: 'cerrar', tam: 'grande', attrs: 'aria-pressed="false"' })}</div></div>
      <div class="pila-2"><span class="campo-rot">Foto del espacio armado · obligatoria</span>${btn('Tomar foto', { ancho: true, ic: 'camara', tam: 'grande' })}${enlace('Elegir de la galería', null)}</div>
      <label class="campo"><span>Quién reporta</span><input class="entrada" value="${esc(SD.monta)}" autocomplete="off"></label>
      <label class="campo"><span>Nota (opcional)</span><input class="entrada" placeholder="Algo que haya que saber" autocomplete="off"></label>
      ${btn('Confirmar', { v: 'pri', ancho: true, tam: 'grande', href: `#monta/${id}/enviada` })}${r20Si('10b')}</div>`, 'hoy');
  }
  let h = o.apply(this, arguments);
  if (op11 && t && !enviada) {
    if (op11 === '11b') h = h.replace(/(<section class="pila-2"><h2>Dónde queda<\/h2><p class="t-chico">)[\s\S]*?(<\/p>)<div class="tarjeta" data-plano="ruta" data-meta="[^"]*"><\/div>/, (_, a, b) => `${a}${esc(mueble(E(t.k).m).donde)}${b}<div class="tarjeta r20-mini" data-plano="mini" data-meta="${E(t.k).m}"></div>`);
    h = r20Envolver(h, '<section class="pila-2"><h2>Dónde queda</h2>', op11);
  }
  return h;
})(pMontaTarea);
pNuevoPlan = (o => function () {
  const h = o.apply(this, arguments); return r20De(11) === '11a' ? r20Envolver(h, '<section class="tarjeta" aria-label="Plano">', '11a', { crop: '11a-nuevo', segunda: true }) : h;
})(pNuevoPlan);
