/* =====================================================================
   24. RONDA 19: cinco decisiones que la etapa 5 (D y E) dejó para el dueño, cada una con sus opciones (28 dic 2026).
   Solo del prototipo: `?r19=1a` (o varias, `?r19=1a,2a,3a`) dibuja esa opción en su pantalla real, con el cartel
   de la opción arriba, lo que cambia marcado con raya y la línea «Si eliges …» debajo. Sin el parámetro, el
   prototipo es el aprobado (rondas 1 a 18): nada de esto se ve.
   1. «Ya estaba armada» (Montaje sin reporte) · 2. «Dejarla libre» (Ocupado sin contrato) · 3. «Sigue bien así»
   (Distribución para revisar), en Panel de ventas › Datos por corregir. 4. Qué caras llevan planograma (Panel de
   planogramas y Diseñar el plano). 5. «Planograma de una cara que ya no lleva planograma» (Datos por corregir de
   planogramas). La primera opción de cada decisión es la recomendada.
   ===================================================================== */
const R19_DEC = {
  1: '«Ya estaba armada», en «Montaje sin reporte»',
  2: '«Dejarla libre», en «Ocupado sin contrato»',
  3: '«Sigue bien así», en «Distribución para revisar»',
  4: 'Qué caras llevan planograma',
  5: '«Planograma de una cara que ya no lleva planograma»',
};
const R19_DEJARLA = 'Se va sola la próxima vez que se guarde el plano de la sede: el plano ya no guarda «Ocupado» a mano.';
const R19_OP = {
  '1a': { t: 'Cambiarlo por «Subir la foto tú»', si: 'Abre «Subir la foto tú», el mismo de «Revisar el armado»: subes la foto que tomaste en la tienda y, si la marcas bien, queda aprobada y el caso se va. Se guarda como el reporte del armado de ese contrato, con su foto; a Marta (ejemplo) no le llega nada. Ya existe en la app.', fin: 'Se deshace durante 10 minutos.' },
  '1b': { t: '«Ya estaba armada», sin foto: «La vi armada en la tienda»', si: 'Abre una confirmación y queda escrito que tú la viste armada hoy, sin foto (como «Lo vi en la tienda» de los planogramas). Cambia una regla de hoy: en los contratos no se acepta un armado sin foto, y ante un reclamo del proveedor no habrá foto que mostrarle.', fin: 'Se deshace durante 10 minutos.' },
  '1c': { t: 'Quitarlo: solo «Pedirle la foto a Marta (ejemplo)»', si: 'Un solo botón: a Marta (ejemplo) le llega un correo que le pide la foto, y el caso sigue aquí hasta que la mande.', fin: 'No se deshace.' },
  '2a': { t: '«Dejarla libre» borra la marca vieja del plano', si: 'La Góndola 3 · lado B queda libre en el momento. RECABRA vuelve a guardar el plano de EJEMPLO tal como está y, al guardarlo, se borra la marca «Ocupado» vieja: lo mismo que hoy pasa sola la próxima vez que alguien guarda el plano. No escribe nada comercial en el plano.', fin: 'No se deshace: volver a marcarla sería escribir otra vez en el plano.' },
  '2b': { t: 'Sin «Dejarla libre»: «Corregirlo en el plano»', si: 'Te lleva a Diseñar el plano con la Góndola 3 elegida. Allí la marca no se ve: se borra cuando guardas el plano. Hasta que lo guardes, el caso sigue aquí. No escribe nada comercial.', fin: 'No hay nada que deshacer.' },
  '2c': { t: 'Como está en la app: «Dejarla libre» apagado', si: 'No cambia nada. El botón dice «Se va sola la próxima vez que se guarde el plano de la sede», y el caso sigue hasta que alguien guarde el plano de EJEMPLO por otro motivo.', fin: 'No hay nada que deshacer.' },
  '3a': { t: 'Quitarlo: solo «Revisar la cara»', si: 'Abre la cara con el mueble de hoy (5 puertas) y lo que estaba repartido; la confirmas allí, mirándola. Si algún contrato esperaba su lugar, a Marta (ejemplo) le llega el armado, como hoy. El caso se va al confirmar.', fin: 'Confirmar no se deshace, como hoy.' },
  '3b': { t: '«Sigue bien así» sin avisarle a quien monta', si: 'Confirma el mismo reparto sobre el mueble de hoy sin abrir la cara y sin mandarle nada a Marta (ejemplo). Si el reparto ya no entra en el mueble, no se confirma y pasa a «Distribución con problemas». Hay que agregarle a la app una confirmación que no avise.', fin: 'No se deshace.' },
  '3c': { t: '«Sigue bien así» con la confirmación de siempre', si: 'Confirma el mismo reparto sin abrir la cara. Si algún contrato de la cara esperaba su lugar, a Marta (ejemplo) le llega el armado por correo. Si el reparto ya no entra en el mueble, no se confirma.', fin: 'No se deshace.' },
  '4a': { t: 'Una marca «Lleva planograma» en cada mueble, en Diseñar el plano', si: 'En «Te toca a ti» salen solo los muebles marcados y los que ya tienen planograma: las Góndolas 12 y 13, de la tienda y sin marcar, no salen. La marca se guarda en el plano, como «Se vende»: es del mueble, no un dato comercial, y la base no cambia. Al estrenarla, todo mueble que no se vende queda marcado, así que nada cambia hasta que desmarques uno.', fin: 'Se desmarca y se vuelve a marcar cuando quieras.',
    si2: 'Con las dos casillas sin marcar, el mueble queda en el plano para ubicarse, sin tarjeta en Vender ni en Planogramas. Cambia la regla del dibujo aprobado («hay que dejar al menos una»).', fin2: 'Se guarda con «Guardar el plano»; antes, «Deshacer» lo vuelve atrás.' },
  '4b': { t: 'Dejarlo como está: lleva planograma todo lo que no se vende', si: 'No cambia nada. Cada cara de un mueble que no se vende sale en «Te toca a ti» con «Crear»: aquí, las Góndolas 12 y 13 de la tienda suman 4 tarjetas (9 en vez de 5), y la insignia del panel y el Inicio cuentan 9.', fin: 'No hay nada que deshacer.',
    si2: 'En Diseñar el plano hay una sola casilla, «Se vende». Lo que no se vende lleva planograma, lo quieras o no.', fin2: 'Como hoy.' },
  '4c': { t: 'Solo las caras que ya tienen planograma', si: 'El panel cuenta solo las caras con planograma: en EJEMPLO, 5 en vez de 8, y «Te toca a ti» baja a 2. Las que no tienen dejan de salir: un planograma nuevo se empieza en Planogramas con «Nuevo planograma». No cambia la base ni el plano.', fin: 'No hay nada que deshacer.' },
  '5a': { t: 'Como está en la app', si: '«Retirar el planograma» siempre. Si el mueble sigue en el plano (perdió su cara B o cambió de tipo), además «Arreglarla en Diseñar el plano». Si el mueble se borró, solo «Retirar»: no se puede volver a poner el mismo mueble.', fin: '«Retirar» se deshace durante 10 minutos.' },
  '5b': { t: 'Solo «Retirar el planograma»', si: 'Un solo botón en todos los casos. Si fue un error del plano, lo arreglas por tu cuenta en Diseñar el plano.', fin: '«Retirar» se deshace durante 10 minutos.' },
  '5c': { t: 'Con la marca de la decisión 4 A: también «Volver a marcarla»', si: 'Como A, y vuelve el caso del dibujo aprobado: si alguien desmarca «Lleva planograma» en un mueble con planograma publicado, sale «se desmarcó en Diseñar el plano» con «Volver a marcarla», que abre ese mueble en Diseñar el plano. Solo sirve si en la decisión 4 eliges A.', fin: '«Retirar» se deshace durante 10 minutos.' },
};
const r19 = () => (qp('r19') || '').split(',').filter(x => R19_OP[x]);
const r19De = n => r19().find(x => x[0] === String(n));
const r19Letra = o => o[1].toUpperCase();
const r19Cuantas = n => Object.keys(R19_OP).filter(x => x[0] === String(n)).length;
const r19Si = (o, segunda) => { const x = R19_OP[o]; return `<div class="r19-si" data-r19-si="${o}"><p class="t-chico"><b>Si eliges ${r19Letra(o)}:</b> ${segunda ? x.si2 : x.si} <b>${segunda ? x.fin2 : x.fin}</b></p></div>`; };

/* El cartel de arriba: qué decisión y qué opción se ve. No es parte de la app. */
function r19Cartel(L) {
  const una = o => `<li class="r19-op"><div class="crece"><p class="semi">Decisión ${o[0]} de 5: ${R19_DEC[o[0]]}</p><p class="t-chico">Opción ${r19Letra(o)} de ${r19Cuantas(o[0])}: ${R19_OP[o].t}</p></div>${o[1] === 'a' ? '<span class="ins r19-reco">Recomendada</span>' : `<span class="ins ins-neutro">Opción ${r19Letra(o)}</span>`}</li>`;
  return `<aside class="r19-cartel" aria-label="Ronda 19: la opción que muestra este dibujo"><p class="t-rotulo c2">Ronda 19 · para decidir · es un dibujo, no la app. Lo marcado con raya es lo que cambia.</p><ul class="r19-ops">${L.map(una).join('')}</ul></aside>`;
}
marco = (o => function (html, opts) { const L = r19(); return o.call(this, L.length ? r19Cartel(L) + html : html, opts); })(marco);

/* ── 1, 2 y 3: los botones de cada caso en Datos por corregir del Panel de ventas ── */
const R19_FILAS = {
  '1a': ['dc-viejo', [['Subir la foto tú', 'dialogo', 'r19foto'], ['Pedirle la foto a Marta (ejemplo)', 'Le pediste a Marta (ejemplo) la foto de la Punta de góndola 1', 'avisaMonta']]],
  '1b': ['dc-viejo', [['Ya estaba armada…', 'dialogo', 'r19vi'], ['Pedirle la foto a Marta (ejemplo)', 'Le pediste a Marta (ejemplo) la foto de la Punta de góndola 1', 'avisaMonta']]],
  '1c': ['dc-viejo', [['Pedirle la foto a Marta (ejemplo)', 'Le pediste a Marta (ejemplo) la foto de la Punta de góndola 1', 'avisaMonta']]],
  '2a': ['dc-ocupado', [['Registrar su contrato', 'href', '#s/ejemplo/venta/2?e=GON-03-B'], ['Dejarla libre', 'Dejaste libre la Góndola 3 · lado B: se borró la marca vieja del plano', 'avisa']]],
  '2b': ['dc-ocupado', [['Registrar su contrato', 'href', '#s/ejemplo/venta/2?e=GON-03-B'], ['Corregirlo en el plano', 'href', '#s/ejemplo/diseno/GON-03']]],
  '2c': ['dc-ocupado', [['Registrar su contrato', 'href', '#s/ejemplo/venta/2?e=GON-03-B'], ['Dejarla libre', 'R19DIS']]],
  '3a': ['dc-revisar', [['Revisar la cara', 'href', '#s/ejemplo/vender/panel/contrato/c11?ver=cara']]],
  '3b': ['dc-revisar', [['Revisar la cara', 'href', '#s/ejemplo/vender/panel/contrato/c11?ver=cara'], ['Sigue bien así', 'Confirmaste que la Nevera 1 sigue bien repartida. A Marta (ejemplo) no le llegó nada', 'avisa']]],
  '3c': ['dc-revisar', [['Revisar la cara', 'href', '#s/ejemplo/vender/panel/contrato/c11?ver=cara'], ['Sigue bien así', 'Confirmaste que la Nevera 1 sigue bien repartida', 'avisaMonta']]],
};
/* ── 5: los casos de Datos por corregir del Panel de planogramas ── */
const R19_P = {
  borrado: { id: 'dp-r19-borrado', tipo: 'Planograma de una cara que ya no lleva planograma', txt: 'NEV-05, Nevera 5: se borró en Diseñar el plano y su planograma sigue publicado.' },
  sinb: { id: 'dp-r19-sinb', tipo: 'Planograma de una cara que ya no lleva planograma', txt: 'EXH-02·B, Exhibidor 2: ya no tiene cara B en Diseñar el plano y su planograma sigue publicado.' },
  desmarcada: { id: 'dp-r19-desmarcada', tipo: 'Planograma de una cara que ya no lleva planograma', txt: 'NEV-06, Nevera 6: se desmarcó «Lleva planograma» en Diseñar el plano y su planograma sigue publicado.' },
};
const r19Retirar = c => ['Retirar el planograma', `Retiraste el planograma de ${c}`];
const R19_FILAS_P = {
  '5a': [{ ...R19_P.borrado, acc: [r19Retirar('NEV-05')] }, { ...R19_P.sinb, acc: [r19Retirar('EXH-02·B'), ['Arreglarla en Diseñar el plano', 'href', '#s/ejemplo/diseno']] }],
  '5b': [{ ...R19_P.borrado, acc: [r19Retirar('NEV-05')] }, { ...R19_P.sinb, acc: [r19Retirar('EXH-02·B')] }],
  '5c': [{ ...R19_P.borrado, acc: [r19Retirar('NEV-05')] }, { ...R19_P.sinb, acc: [r19Retirar('EXH-02·B'), ['Arreglarla en Diseñar el plano', 'href', '#s/ejemplo/diseno']] }, { ...R19_P.desmarcada, acc: [r19Retirar('NEV-06'), ['Volver a marcarla', 'href', '#s/ejemplo/diseno/NEV-03']] }],
};
pCorregir = (o => function (panel) {
  const L = r19(); if (!L.length || SD.id !== 'ejemplo') return o.apply(this, arguments);
  const marcar = [];
  let h;
  if (panel === 'v') {
    const antes = SD.corregir;
    SD.corregir = antes.map(x => { const op = L.find(y => R19_FILAS[y] && R19_FILAS[y][0] === x.id); if (!op) return x; marcar.push([x.id, op]); return { ...x, acc: R19_FILAS[op][1] }; });
    try { h = o.apply(this, arguments); } finally { SD.corregir = antes; }
  } else {
    const op = L.find(y => R19_FILAS_P[y]); if (!op) return o.apply(this, arguments);
    const antes = SD.corregirP;
    SD.corregirP = antes.filter(x => x.id !== 'dp-desmarcada').concat(R19_FILAS_P[op]);
    try { h = o.apply(this, arguments); } finally { SD.corregirP = antes; }
    R19_FILAS_P[op].forEach((x, i, a) => marcar.push([x.id, i === a.length - 1 ? op : null]));
  }
  h = h.replace(/<button type="button" class="btn btn-chico"[^>]*data-txt="R19DIS"[^>]*>([^<]*)<\/button>/, (_, t) => btn(t, { tam: 'chico', dis: R19_DEJARLA }));
  marcar.forEach(([id, op]) => {
    h = h.replace(new RegExp(`<li data-caso="${id}">([\\s\\S]*?)</li>`), (_, dentro) => `<li data-caso="${id}" class="r19-cambia" ${panel === 'v' ? `data-r19-crop="${op}"` : ''}>${dentro}${op ? r19Si(op) : ''}</li>`);
  });
  if (panel === 'p') h = h.replace('<ul class="lista-casos">', `<ul class="lista-casos" data-r19-crop="${L.find(y => R19_FILAS_P[y])}">`);
  return h;
})(pCorregir);

/* Los diálogos de 1 A y 1 B */
dlgCaso = (o => function (cual, t) {
  if (cual === 'r19foto') return dialogo('Subir la foto del armado de la Punta de góndola 1', `<p class="t-chico c2">Snacks (ejemplo), desde el 1 oct 2026. Si tomaste tú la foto en la tienda, o te llegó por otro lado. Queda como la foto del armado de este contrato; a ${esc(SD.monta)} no le llega ningún correo.</p>
    <div class="soltar-r12">${ic('camara', 20)}<div class="crece"><b class="medio">foto-pun-01 (ejemplo).jpg</b><div class="t-chico c2">Foto, 2,4 MB · tomada hoy</div></div>${btn('Elegir otra', { tam: 'chico', attrs: 'data-aviso="En el prototipo no se sube nada."' })}</div>
    <label class="casilla"><input type="checkbox" id="r19-bien" checked><span>Ya la miré: está bien armada. <span class="c2">Se aprueba y el caso se va de Datos por corregir.</span></span></label>
    <p class="t-rotulo c2">Se deshace durante 10 minutos, en el aviso de abajo y en «Hecho hoy».</p>`,
    btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('Subir la foto', { v: 'pri', ic: 'subir', attrs: 'data-r19-ok="foto"' }), t);
  if (cual === 'r19vi') return dialogo('¿La viste armada en la tienda?', `<p class="t-chico c2">Punta de góndola 1, Snacks (ejemplo), desde el 1 oct 2026. Nadie mandó nunca la foto del armado.</p>
    <div class="alerta">${ic('alerta')}<div class="crece"><b>Queda sin foto</b>Se guarda que tú la viste armada hoy, ${f(HOY)}. Si Snacks (ejemplo) reclama que su exhibición no se armó, no habrá foto que mostrarle.</div></div>
    <p class="t-rotulo c2">A ${esc(SD.monta)} no le llega nada. Se deshace durante 10 minutos.</p>`,
    btn('Cancelar', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn('La vi armada en la tienda', { v: 'pri', ic: 'ok', attrs: 'data-r19-ok="vi"' }), t);
  return o.apply(this, arguments);
})(dlgCaso);
document.addEventListener('click', ev => {
  const t = ev.target.closest('button, a'); if (!t || !t.dataset.r19Ok) return;
  const id = SD.id + 'dc-viejo', foto = t.dataset.r19Ok === 'foto'; DONE.add(id); cerrarCapaSiDialogo();
  conDeshacer('v', foto ? 'Subiste la foto del armado de la Punta de góndola 1 y la aprobaste' : 'Anotaste que viste armada la Punta de góndola 1 en la tienda, sin foto', () => DONE.delete(id), () => ruta());
});

/* ── 4: qué caras llevan planograma ──
   Para que se vea la diferencia, EJEMPLO suma dos góndolas de la tienda que no se venden (12 y 13, cuatro caras).
   4 A: llevan la marca «Lleva planograma» sin marcar (uso «tienda»): ni se venden ni llevan planograma.
   4 B y 4 C: como en la app, lo que no se vende lleva planograma. En 4 C solo cuentan las caras con planograma. */
(() => {
  const v = new URLSearchParams(location.hash.split('?')[1] || '').get('r19') || '';
  if (!/(^|,)4[abc]/.test(v)) return;
  const S = SEDES.find(x => x.id === 'ejemplo'), uso = /(^|,)4a/.test(v) ? 'tienda' : 'planograma';
  [{ id: 'GON-12', tipo: 'gondola', n: 'Góndola 12', x: 1.95, y: 8.35, w: 2.0, h: 0.6, z: 1.5, lados: ['A', 'B'], horiz: true, uso, donde: 'Frente a las cajas, a la izquierda' },
   { id: 'GON-13', tipo: 'gondola', n: 'Góndola 13', x: 10.8, y: 8.35, w: 1.85, h: 0.6, z: 1.5, lados: ['A', 'B'], horiz: true, uso, donde: 'Frente a las cajas, junto a la Nevera 1' }]
    .forEach(m => { S.muebles.push(m); m.lados.forEach(l => { const k = m.id + '-' + l; S.esp[k] = { k, cod: m.id + '·' + l, n: m.n + ' · lado ' + l, corto: m.n + ' · ' + l, tipo: m.tipo, m: m.id, lado: l, uso: m.uso }; }); });
  // 4 C: la cara sin planograma no cuenta (el mueble se sigue dibujando igual en el plano)
  if (/(^|,)4c/.test(v)) Object.values(S.esp).forEach(e => { if (e.uso === 'planograma' && !S.plan.some(p => p.k === e.k)) e.uso = 'r19-fuera'; });
})();
tableroA = (o => function (titulo) {
  const h = o.apply(this, arguments), op = r19De(4);
  if (!op || titulo !== '¿Cómo van tus planogramas?' || SD.id !== 'ejemplo') return h;
  const nuevo = op === '4c' ? `<p class="linea-estado r19-linea">${ic('info')}<span>Aquí salen solo las caras que ya tienen planograma. ¿Una cara sin planograma todavía? Empiézala en Planogramas.</span>${enlace('Nuevo planograma', `${base()}/planogramas/nuevo`)}</p>` : '';
  return `<div class="r19-zona r19-cambia" data-r19-crop="${op}">${h}${nuevo}${r19Si(op)}</div>`;
})(tableroA);
/* En Diseñar el plano: la casilla de cada opción y cómo se dibuja un mueble que no se vende ni lleva planograma */
const R19_SIN_USO = 'Ni se vende ni lleva planograma';
planoOrto = (o => function () {
  let h = o.apply(this, arguments);
  if (r19De(4) !== '4a') return h;
  SD.muebles.filter(m => m.uso === 'tienda').forEach(m => {
    h = h.replace(new RegExp(`(data-id="${m.id}"><title>)${m.n}, lleva planograma`), `$1${m.n}, ${R19_SIN_USO.toLowerCase()}`)
      .replace(new RegExp(`(data-id="${m.id}"><title>[^<]*</title>(?:<rect class="orto-hit"[^>]*/>)?<rect class="orto-mueble )`), '$1tienda ');
  });
  return h;
})(planoOrto);
pDiseno = (o => function (sel) {
  let h = o.apply(this, arguments); const op = r19De(4), m = sel && mueble(sel);
  if (!op || SD.id !== 'ejemplo') return h;
  if (op === '4a') h = h.replace('Lleva planograma</li></ul>', `Lleva planograma</li><li><span class="muestra r19-muestra-tienda" aria-hidden="true"></span>${R19_SIN_USO}</li></ul>`);
  else h = h.replace(/<ul class="leyenda t-chico empuja">[\s\S]*?<\/ul>/, '<ul class="leyenda t-chico empuja"><li><span class="muestra muestra-elegido" aria-hidden="true"></span>Se vende</li><li><span class="muestra muestra-apartado" aria-hidden="true" style="border-color:var(--c-texto-2);background:var(--c-superficie)"></span>No se vende: lleva planograma</li></ul>');
  if (!m || op === '4c') return h;
  const re = /<fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve[\s\S]*?<\/fieldset>/;
  if (op === '4a') return h.replace(re, f => `<div class="r19-zona r19-cambia" data-r19-crop="4a-diseno">${f}${m.uso === 'tienda' ? `<p class="t-chico c2">${R19_SIN_USO}: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas.</p>` : ''}${r19Si('4a', true)}</div>`);
  const venta = m.uso === 'venta';
  return h.replace(re, `<div class="r19-zona r19-cambia" data-r19-crop="4b-diseno"><fieldset class="pila-2 limpio"><legend class="campo-rot">Se vende ${def('Se vende', 'Lo que no se vende sale en Planogramas: lleva planograma.')}</legend>
      <label class="casilla"><input type="checkbox" ${venta ? 'checked' : ''} data-uso="venta" data-m="${m.id}"><span><b class="medio">Se vende</b><br><span class="t-chico c2">${venta ? 'Aparece en Vender espacios, con su tarjeta de venta.' : 'Sin marcar: lleva planograma y aparece en Planogramas.'}</span></span></label></fieldset>${r19Si('4b', true)}</div>`);
})(pDiseno);
/* 4 C: la tabla ya no habla de caras sin planograma */
pPanelP = (o => function () { const h = o.apply(this, arguments); return r19De(4) === '4c' && SD.id === 'ejemplo' ? h.replace(/: (\d+) con planograma y 0 sin planograma todavía/, ', todas con planograma') : h; })(pPanelP);
