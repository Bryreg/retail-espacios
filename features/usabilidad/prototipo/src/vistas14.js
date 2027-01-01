/* =====================================================================
   26. RONDA 21: Diseñar el plano, muebles a medida y la primera vez. Lo que dejó la fase 6 del rediseño (rama
   `claude/rediseno-etapas-1798754810`, issue #173, comentario «Fase: Diseñar el plano, muebles a medida y la primera
   vez»), cada decisión con sus opciones (1 ene 2027). Solo del prototipo: `?r21=1a` (o varias, `?r21=1a,2b`) dibuja
   esa opción en su pantalla real, con el cartel de la opción arriba, lo que cambia marcado con raya y la línea
   «Si eliges …» debajo. `?r21=tablero` dibuja el tablero «¿Así está bien?» con lo que ya se programó distinto al
   dibujo. Sin el parámetro, el prototipo es el aprobado (rondas 1 a 20): nada de esto se ve.
   1 «Cómo le dicen aquí» · 2 medidas exactas, partes y archivos · 3 «Para qué sirve» en la ficha · 4 el asistente
   a medida · 5 las casillas del asistente · 6 la fecha en la sede vacía · 7 Revisar y Ordenar · 8 los 5 más usados
   · 9 «Viniste desde Nuevo planograma» · 10 las tarifas de la sede vacía. La primera opción es la recomendada.
   ===================================================================== */
const R21_DEC = {
  1: '«Cómo le dicen aquí»: un segundo nombre para cada mueble',
  2: 'Dónde se cambian las medidas exactas, las partes y los archivos de un mueble',
  3: '«Para qué sirve» en la ficha de un mueble a medida',
  4: 'El asistente «Crear un mueble a medida»',
  5: '¿Hay que marcar al menos una casilla al crear un mueble a medida?',
  6: 'La fecha de la barra en una sede sin plano',
  7: '«Revisar el plano» y «Ordenar los códigos»',
  8: 'Los 5 más usados del catálogo de muebles',
  9: 'El aviso «Viniste desde Nuevo planograma»',
  10: 'Las tarifas de una sede sin plano',
};
const R21_M = Object.keys(R21_DEC).length;
const R21_NADA = 'No hay nada que deshacer.';
const R21_OP = {
  '1a': { t: 'No se agrega: un solo nombre, el código', si: 'El panel no trae «Cómo le dicen aquí»: el mueble se llama PUN-06 en todas las pantallas, como pide la regla «Un solo nombre por mueble». Si en la tienda a un tipo le dicen distinto (a la punta de góndola, «cabecera»), se cambia una vez para todo el supermercado en Configuración › Ajustes › «Cómo se llaman tus muebles», que ya existe. No se guarda nada nuevo.', fin: R21_NADA },
  '1b': { t: 'Una nota que solo se ve en el panel del mueble', si: 'En el panel, «Nota de este mueble», texto libre. No es un nombre: el buscador no la encuentra y no sale en Vender, en los contratos, en los correos ni en la app de quien monta. Se guarda en el mueble, dentro del plano (no es comercial: nada de precios ni proveedores); la base no cambia.', fin: 'Se deshace con «Deshacer» mientras no guardes el plano.' },
  '1c': { t: 'Como el dibujo: el campo «Cómo le dicen aquí»', si: 'El campo del dibujo: un segundo nombre para cada mueble, guardado en el plano. Es justo lo que quitó la regla «Un solo nombre por mueble»: un contrato ya cayó en el mueble equivocado porque el mismo mueble tenía dos nombres. Si alguien escribe «la punta de los dulces» en una planilla o un correo, RECABRA no sabe cuál es.', fin: 'Se deshace con «Deshacer» mientras no guardes el plano.' },
  '2a': { t: '«Más del mueble», en el mismo panel', si: 'Abajo del panel, un plegado «Más del mueble» con las medidas exactas, cómo se vende cada lado (entera o por partes) y sus archivos y su nota. Son las mismas piezas del editor de siempre, con sus avisos: si el mueble tiene algo vendido, pregunta antes de cambiar medidas o partes. Se guardan donde ya se guardan (medidas y partes en el plano; archivos y nota en el espacio): la base no cambia.', fin: 'Medidas y partes se deshacen con «Deshacer»; un archivo se borra desde su lista.' },
  '2b': { t: 'Un enlace: «Abrir en el editor de siempre»', si: 'En el panel, una línea con «Abrir en el editor de siempre»: abre el plano de antes con la Góndola 2 elegida, en su pestaña Medidas, donde están las medidas exactas, cómo se vende por partes, los archivos y la nota. «Volver al diseño nuevo» regresa aquí. No hay que programar nada nuevo, pero son dos pantallas distintas para un mismo mueble.', fin: R21_NADA },
  '2c': { t: 'Como está hoy: solo apagando «Probar el diseño nuevo»', si: 'El panel no dice dónde se cambian. Hay que apagar «Probar el diseño nuevo» en el menú de tu cuenta, buscar el mueble en el plano de siempre, cambiarlo y volver a prender el diseño nuevo.', fin: R21_NADA },
  '3a': { t: 'Como está hoy: se marca en el mueble que se pone, y lo dice', si: 'Lo que marques queda en el mueble que se pone ahora en el plano. La ficha no lo guarda: cada vez que pongas otro «Exhibidor de café» desde el catálogo, nace «Se vende» y lo cambias en su panel. Una frase lo dice debajo de las casillas. La base no cambia.', fin: 'Se cambia cuando quieras, en el panel de cada mueble.' },
  '3b': { t: 'Se guarda en la ficha: cada mueble nace así', si: ['Lo que marques queda en la ficha: cada «Exhibidor de café» que pongas nace con eso. Necesita una tabla nueva en la base (para qué sirve cada ficha): la tabla de las fichas no gana columnas. Cambiarlo en un mueble ya puesto no cambia la ficha.', 'La ficha técnica suma la fila «Para qué sirve», que se cambia con «Editar». Lo ya colocado no cambia: solo los que pongas después. Va en la tabla nueva.'], fin: 'Se cambia con «Editar», en la ficha.' },
  '4a': { t: 'Como quedó programado: el asistente de «Mis muebles»', si: ['Paso 1: las 11 familias de «Mis muebles» (también la caja, la columna y las neveras de bebidas y de vegetales) y «Empezar desde», que copia las medidas de un modelo.', 'Paso 2: las medidas de su familia con − y +, sin deslizadores. Sin «Módulos»: se escribe el ancho del mueble entero y el módulo de parante a parante.', 'Paso 3: nombre, cómo se vende y de dónde salen las medidas (el servidor lo pide). No pregunta «Una cara / Dos caras»: lo dice la familia (góndola central, dos; de pared, una). Son las reglas que ya revisa el servidor: la base no cambia.'], fin: 'Se corrige con «Editar», en la ficha.' },
  '4b': { t: 'Como el dibujo: 5 bases, deslizadores, «Módulos» y caras', si: ['Paso 1: 5 bases en vez de 11 familias. La caja, la columna, el impulsador, el puesto de impulso y las neveras de bebidas y de vegetales ya no se pueden crear a medida, y «Isla» no tiene familia: habría que decir cuál es.', 'Paso 2: deslizadores y «Módulos»; el ancho total sale de multiplicar. Es trabajo de pantalla: la ficha sigue guardando el ancho total.', 'Paso 3: sin «Cómo se vende» ni «De dónde salen las medidas»: nace entera y como «Las medí en la tienda», porque el servidor pide una. «Una cara / Dos caras» solo cambia algo en la góndola. Hay que rehacer el asistente.'], fin: 'Se corrige con «Editar», en la ficha.' },
  '5a': { t: 'Se permite no marcar ninguna (como la ronda 19)', si: 'Sin ninguna marcada, «Crear y ponerlo en el plano» funciona y una frase dice qué pasa: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas. Es lo que decidiste en la ronda 19 para el mueble ya puesto, y así está programado.', fin: 'Se marca después en su panel.' },
  '5b': { t: 'Hay que marcar al menos una (como el dibujo del asistente)', si: '«Crear y ponerlo en el plano» se apaga hasta que marques una, y dice por qué. Pero en el panel del mueble sí se puede dejar sin ninguna (ronda 19): un mueble a medida que no se vende ni lleva planograma se crea con una marcada y se desmarca después.', fin: 'Se cambia después en su panel.' },
  '6a': { t: 'Se esconde, como pide el spec (así está)', si: 'En una sede sin plano, la barra de la sede no trae «Hoy, 16 dic 2026»: todavía no hay nada que venza ni que armar. Sale sola con el primer mueble. Tampoco sale «Cargar de una planilla» en el Panel de ventas (así está). No se guarda nada.', fin: R21_NADA },
  '6b': { t: 'Se ve la fecha, como el dibujo', si: 'La barra de la sede trae «Hoy, 16 dic 2026» siempre, también sin plano, como en las demás sedes. Es un cambio de una línea.', fin: R21_NADA },
  '7a': { t: 'Las páginas del dibujo, dentro de la sede', si: ['«Revisar el plano» es una página de la sede: cada hallazgo con «Rompe algo» o «Aviso», «Marcar en el plano» y lo que lo arregla. Suma «Contratos para revisar uno por uno», que hoy trae el panel. La cuenta es la de hoy: solo cambia la pantalla, y no guarda nada.', '«Ordenar los códigos» es una página de la sede, solo para esta sede: Hoy → Pasa a ser, el plano con los que cambian, «Qué cambia», «Qué no cambia solo» y «Entiendo». Usa el previo y el cambio de hoy, los mismos del servidor.'], fin: [R21_NADA, 'No se deshace: no hay un botón para volver a los códigos de antes.'] },
  '7b': { t: 'Como está hoy: el panel de Revisar y «Renumerar el plano»', si: ['«Revisar el plano» abre un panel en la columna de la derecha, en lugar del mueble elegido: los hallazgos como botones «Toca para ir» y los contratos para revisar. Se cierra con la X.', '«Ordenar los códigos» abre «Renumerar el plano», la página de siempre, fuera de la sede: con «Alcance» (esta sede o todas), «Imprimir» y «Aplicar: renombrar 9 muebles», que pregunta antes.'], fin: [R21_NADA, 'No se deshace.'] },
  '8a': { t: 'Los 5 que más usas, contados en el plano', si: 'Los más usados salen de contar los muebles del plano de esta sede: en EJEMPLO, la punta de góndola (8), la góndola doble (6), la nevera de puertas (3), la góndola mural (1) y la isla (1). Se cuentan al abrir la página, así que no se mueven mientras dibujas. En una sede sin plano se cuentan los de tus otras sedes; sin ningún plano, los 5 de siempre. No se guarda nada.', fin: R21_NADA },
  '8b': { t: 'Fijos, los del dibujo (así está)', si: 'Siempre los mismos 5, en todas las sedes: góndola doble, punta de góndola, nevera de puertas, góndola mural y exhibidor de piso. Los demás, en «Ver los demás».', fin: R21_NADA },
  '9a': { t: 'Se agrega, como el dibujo', si: 'Si llegas desde «¿No está tu mueble? Márcalo en Diseñar el plano», arriba sale «Viniste desde Nuevo planograma», las góndolas quedan resaltadas en el plano y «Volver a Nuevo planograma» te deja en el mismo tipo. Se lee de la dirección: no se guarda nada.', fin: R21_NADA },
  '9b': { t: 'Sin el aviso (así está)', si: 'Diseñar el plano se abre como siempre, sin aviso ni resaltado. Para volver hay que tocar la pestaña Planogramas, otra vez «Nuevo planograma», y elegir el tipo de nuevo.', fin: R21_NADA },
  '10a': { t: 'Se esconden, como pide el spec', si: 'En Configuración › Tarifas, Sede Norte no sale entre las sedes mientras no tenga plano: todavía no tiene nada que vender. La tarifa general ya vale para ella, y su columna aparece sola con su primer mueble. El paso «Definir las tarifas» de la Configuración inicial sigue igual. No se guarda nada.', fin: R21_NADA },
  '10b': { t: 'Como está hoy: también la sede sin plano', si: 'Sede Norte sale en Tarifas como las demás, y si abres Tarifas estando en ella, abre con su columna: puedes ponerle precios antes de dibujar su primer mueble.', fin: 'Cada tarifa se cambia cuando quieras.' },
};
const r21 = () => (qp('r21') || '').split(',').filter(x => R21_OP[x] || x === 'tablero');
const r21De = n => r21().find(x => R21_OP[x] && x.slice(0, -1) === String(n));
const r21N = o => o.slice(0, -1);
const r21Letra = o => o.slice(-1).toUpperCase();
const r21Cuantas = n => Object.keys(R21_OP).filter(x => r21N(x) === String(n)).length;
const r21Si = (o, i = 0) => { const x = R21_OP[o], si = [].concat(x.si), fin = [].concat(x.fin); return `<div class="r21-si" data-r21-si="${o}"><p class="t-chico"><b>Si eliges ${r21Letra(o)}:</b> ${si[i] || si[0]} <b>${fin[i] || fin[0]}</b></p></div>`; };
/* Envuelve la etiqueta que empieza en `marcador` (hasta su cierre) en la zona, con lo extra y la línea «Si eliges». */
function r21Envolver(h, marcador, o, { crop, extra = '', i = 0, antes = '', cambia = true } = {}) {
  const ini = h.indexOf(marcador); if (ini < 0) return h;
  const fin = r20FinDe(h, ini);
  return h.slice(0, ini) + `<div class="r21-zona ${cambia ? 'r21-cambia' : ''}" data-r21-crop="${crop || o}">${antes}${h.slice(ini, fin)}${extra}${r21Si(o, i)}</div>` + h.slice(fin);
}
/* Marca con raya la etiqueta que empieza en `marcador` (sin línea «Si eliges») */
const r21Marcar = (h, marcador) => { const i = h.indexOf(marcador); if (i < 0) return h; const fin = r20FinDe(h, i); return h.slice(0, i) + `<div class="r21-marca r21-cambia">${h.slice(i, fin)}</div>` + h.slice(fin); };

/* El cartel de arriba: qué decisión y qué opción se ve. No es parte de la app. */
function r21Cartel(L) {
  const una = o => o === 'tablero'
    ? `<li class="r21-op"><div class="crece"><p class="semi">Además de las ${R21_M} decisiones: lo que ya se programó distinto al dibujo</p><p class="t-chico">¿Así está bien? Acéptalo todo junto, o dime cuál prefieres como el dibujo.</p></div><span class="ins ins-neutro">Para aceptar</span></li>`
    : `<li class="r21-op"><div class="crece"><p class="semi">Decisión ${r21N(o)} de ${R21_M}: ${R21_DEC[r21N(o)]}</p><p class="t-chico">Opción ${r21Letra(o)} de ${r21Cuantas(r21N(o))}: ${R21_OP[o].t}</p></div>${o.endsWith('a') ? '<span class="ins r21-reco">Recomendada</span>' : `<span class="ins ins-neutro">Opción ${r21Letra(o)}</span>`}</li>`;
  return `<aside class="r21-cartel" aria-label="Ronda 21: la opción que muestra este dibujo"><p class="t-rotulo c2">Ronda 21 · para decidir · es un dibujo, no la app. Lo marcado con raya es lo que cambia.</p><ul class="r21-ops">${L.map(una).join('')}</ul></aside>`;
}
marco = (o => function (html, opts) {
  const L = r21(); if (!L.length) return o.call(this, html, opts);
  let h = o.call(this, r21Cartel(L) + html, opts); const op6 = r21De(6);
  /* 6: la fecha de la barra en la sede sin plano */
  if (op6 && opts && opts.sede && !SD.muebles.length) {
    if (op6 === '6a') h = h.replace(/\s*<span class="hoy">Hoy, [^<]*<\/span>/, '');
    h = r21Envolver(h, '<div class="sedebar">', op6);
  }
  return h;
})(marco);

/* ── 1, 2, 7, 8 y 9: Diseñar el plano ── */
const R21_USADOS = { gondola: 'Góndola doble', punta: 'Punta de góndola', nevera: 'Nevera de puertas', mural: 'Góndola mural', isla: 'Isla' };
const R21_CONTRATO_REVISAR = { code: 'PUN-03', antes: 'PUN-04', prov: 'Aseo (ejemplo)', h: '2026-12-29' };
const r21ContratosRevisar = () => SD.id !== 'ejemplo' ? '' : `<div class="pila-2"><p class="semi">Contratos para revisar uno por uno</p><p class="t-chico c2">1 contrato vigente sobre un mueble que hoy se llama distinto de como se llamaba cuando se negoció. El papel y el letrero dicen el código viejo; el plano, el de ahora.</p>
  <button type="button" class="r21-hallazgo"><span><span class="cod-grande semi">${R21_CONTRATO_REVISAR.code}</span> · se negoció como «${R21_CONTRATO_REVISAR.antes}»</span><span class="t-chico c2">${R21_CONTRATO_REVISAR.prov}, hasta el ${f(R21_CONTRATO_REVISAR.h)} (ejemplo)</span></button></div>`;
pDiseno = (o => function (sel) {
  const L = r21(); if (!L.length) return o.apply(this, arguments);
  if (L.includes('tablero') && sel !== 'nuevo') return r21Tablero();
  let h = o.apply(this, arguments); if (sel === 'nuevo') return h;
  const m = sel && mueble(sel), op1 = r21De(1), op2 = r21De(2), op7 = r21De(7), op8 = r21De(8), op9 = r21De(9);
  if (op1 && m) {
    const campo = apodoCampo(m);
    const nuevo = op1 === '1a' ? `<p class="t-chico c2">Se llama ${m.id} en todas las pantallas. ¿En la tienda le dicen distinto a este tipo de mueble? ${enlace('Cámbialo en «Cómo se llaman tus muebles»', '#config/ajustes#nombres')}</p>`
      : op1 === '1b' ? `<label class="campo"><span>Nota de este mueble</span><textarea class="entrada" rows="2" id="r21-nota-${m.id}" aria-describedby="r21-nota-ayuda">Le dicen «la punta de los dulces».</textarea><span class="campo-ayuda" id="r21-nota-ayuda">Solo se ve aquí. No es un nombre: el buscador no la encuentra y no sale en Vender, contratos, correos ni en la app de quien monta.</span></label>`
        : campo;
    h = h.replace(campo, `<div class="r21-zona r21-cambia" data-r21-crop="${op1}">${nuevo}${r21Si(op1)}</div>`);
  }
  if (op2 && m) {
    const pre = '<p class="t-chico c2">Aquí no se vende nada: para vender o armar, usa las pestañas de arriba.</p>';
    let extra = '';
    if (op2 === '2a') {
      const med = TIPO[m.tipo].med, n = med.match(/(\d+) × (\d+) × (\d+) cm/) || [], ent = (med.match(/(\d+) entrepaños/) || [])[1];
      const c = SD.con.find(x => E(x.k) && E(x.k).m === m.id && !x.apartado);
      const num = (id, t, v, u = 'cm') => `<label class="campo"><span>${t}</span><span class="unidad"><input class="entrada num" id="${id}" inputmode="numeric" value="${v}" autocomplete="off"><span>${u}</span></span></label>`;
      extra = `<details class="plegado" open><summary>${ic('der')}Más del mueble</summary><div class="plegado-cuerpo pila">
        <div class="pila-2"><span class="campo-rot">Medidas exactas</span><div class="r21-tres">${num('r21-ancho', 'Ancho', n[1] || 90)}${num('r21-fondo', 'Fondo', n[2] || 60)}${num('r21-alto', 'Alto', n[3] || 150)}</div>
          ${ent ? `<div class="fila"><span class="crece" id="r21-ent">Entrepaños por cara</span><span class="paso-num" role="group" aria-labelledby="r21-ent"><button type="button" aria-label="Menos">${ic('menos')}</button><input inputmode="numeric" value="${ent}" aria-labelledby="r21-ent" autocomplete="off"><button type="button" aria-label="Más">${ic('mas')}</button></span></div>` : ''}
          ${c ? `<p class="t-chico c2">Tiene algo vendido: ${esc(PROV[c.p])} firmó por un mueble con estas medidas. Si las cambias, te preguntamos antes y le avisas.</p>` : ''}</div>
        <div class="pila-2"><span class="campo-rot" id="r21-como">Cómo se vende${m.lados ? ' el lado B' : ''}</span><div class="chips" role="radiogroup" aria-labelledby="r21-como">${['Entera', 'Por entrepaños', 'Por participación (%)'].map((t, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}">${t}</button>`).join('')}</div>${m.lados ? '<p class="t-chico c2">El lado A tiene contrato: cómo se vende no se cambia mientras dure.</p>' : ''}</div>
        <div class="pila-2"><span class="campo-rot">Archivos y nota${m.lados ? ' del lado B' : ''}</span><p class="t-chico c2">Todavía no tiene archivos.</p>${btn('Subir un archivo', { tam: 'chico', ic: 'subir' })}
          <label class="campo"><span>Nota del espacio</span><textarea class="entrada" rows="2" placeholder="Notas del espacio"></textarea><span class="campo-ayuda">Solo la ve quien administra.</span></label></div></div></details>`;
    } else if (op2 === '2b') extra = `<p class="linea-estado">${ic('info')}<span>¿Medidas exactas, cómo se vende por partes, archivos o la nota?</span>${enlace('Abrir en el editor de siempre', null)}</p>`;
    else extra = `<p class="t-chico c2 r21-vacio">(Aquí no aparece nada.)</p>`;
    h = h.replace(pre, `<div class="r21-zona r21-cambia" data-r21-crop="${op2}">${extra}${r21Si(op2)}</div>${pre}`);
  }
  if (op7 === '7b' && !m) {
    const pasillos = new Set(SD.muebles.filter(x => /^Pasillo/.test(x.donde)).map(x => x.donde)).size, err = REVISION_EJ.filter(x => x.sev === 'error').length;
    const panel = `<section class="tarjeta" aria-labelledby="r21-rv-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="r21-rv-tit">Revisión del plano</h2><span class="t-chico c2">${plural(SD.muebles.length, 'mueble', 'muebles')} · ${plural(pasillos, 'pasillo', 'pasillos')}</span></div>${btn('Cerrar la revisión', { solo: true, v: 'fantasma', tam: 'chico', ic: 'cerrar' })}</div><div class="tarjeta-cuerpo pila">
      <p class="t-chico">${err} cosas rompen algo aguas abajo.</p><div class="pila-2">${REVISION_EJ.map(x => `<button type="button" class="r21-hallazgo ${x.sev === 'error' ? 'r21-rompe' : ''}"><span>${x.txt}</span><span class="t-chico c2">Toca para ir</span></button>`).join('')}</div>${r21ContratosRevisar()}</div></section>`;
    h = h.replace(/<section class="tarjeta" aria-label="Mueble elegido">[\s\S]*?<\/section>/, `<div class="r21-zona r21-cambia" data-r21-crop="7b">${panel}${r21Si('7b')}</div>`);
  }
  if (op8) {
    if (op8 === '8a') {
      const n = {}; SD.muebles.forEach(x => { const t = R21_USADOS[x.tipo]; if (t) n[t] = (n[t] || 0) + 1; });
      const top = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 5), demas = DEMAS.filter(t => !top.includes(t)).concat(COMUNES.filter(t => !top.includes(t)));
      const item = t => `<button type="button" class="cat-item" data-poner="${t}" aria-pressed="false">${planta(t)}<span class="crece">${t}</span>${n[t] ? `<span class="t-chico c2">${n[t]}</span>` : ''}</button>`;
      h = h.replace(/<div><h3 class="t-chico c2 medio">Los más usados<\/h3><div class="pila-2 mt-2">[\s\S]*?<\/div><\/div>\s*<details class="plegado"><summary>[\s\S]*?<\/details>/, `<div><h3 class="t-chico c2 medio">Los que más usas en ${esc(SD.n)}</h3><p class="t-chico c2">Con cuántos hay en el plano.</p><div class="pila-2 mt-2">${top.map(item).join('')}</div></div>
        <details class="plegado"><summary>${ic('der')}Ver los demás (${demas.length})</summary><div class="plegado-cuerpo">${demas.map(item).join('')}</div></details>`);
    }
    h = r21Envolver(h, '<section class="tarjeta" aria-labelledby="cat-tit">', op8);
  }
  if (op9) {
    const i = h.indexOf('<section class="alerta mb-4 volver-plan"');
    if (op9 === '9b' && i >= 0) { h = h.slice(0, i) + h.slice(r20FinDe(h, i)); h = h.replace(/data-tipo="\w+"/, 'data-tipo=""'); }
    const a = h.indexOf(op9 === '9a' ? '<section class="alerta mb-4 volver-plan"' : '<div class="tres-col'), z = r20FinDe(h, h.indexOf('<div class="tres-col'));
    if (a >= 0) h = h.slice(0, a) + `<div class="r21-zona r21-cambia" data-r21-crop="${op9}">${h.slice(a, z)}${r21Si(op9)}</div>` + h.slice(z);
  }
  return h;
})(pDiseno);

/* ── 7: «Revisar el plano» y «Ordenar los códigos» ── */
pRevisarPlano = (o => function () {
  const op = r21De(7); let h = o.apply(this, arguments); if (!op) return h;
  if (op === '7a') { h = h.replace('</ol></div></section>', `</ol><div class="r21-marca r21-cambia">${r21ContratosRevisar()}</div></div></section>`); return r21Envolver(h, '<div class="dos-col">', '7a', { cambia: false }); }
  return h;
})(pRevisarPlano);
pOrdenar = (o => function () {
  const op = r21De(7); if (!op) return o.apply(this, arguments);
  if (op === '7a') return r21Envolver(o.apply(this, arguments), '<div class="dos-col">', '7a', { crop: '7a-ordenar', i: 1 });
  const B = base(), L = renumeracion(), cambian = L.filter(x => x.antes !== x.despues), igual = L.length - cambian.length;
  const html = `<div class="r21-zona r21-cambia" data-r21-crop="7b-ordenar"><div class="cab"><div class="cab-txt">${volverA('Volver al plano', `${B}/diseno`)}<h1 tabindex="-1">Renumerar el plano</h1><p>Fuera de la sede, la página de siempre.</p></div>
    <div class="cab-acc"><label class="campo r21-alcance"><span>Alcance</span><span class="selector"><select class="entrada"><option>Todas las sedes</option><option selected>${esc(SD.n)}</option></select>${ic('abajo')}</span></label>${btn('Volver a calcular', { ic: 'reintentar' })}${btn('Imprimir', { ic: 'imprimir' })}${btn(`Aplicar: renombrar ${plural(cambian.length, 'mueble', 'muebles')}`, { v: 'pri', ic: 'ok' })}</div></div>
    <section class="tarjeta" aria-labelledby="r21-rn-tit"><div class="tarjeta-cuerpo pila"><h2 id="r21-rn-tit">Renumeración del plano</h2><p class="t-chico">El nombre de un mueble es su código, y hay uno solo. Aquí el sistema lo reasigna siguiendo el recorrido del plano. Ningún mueble se agrega ni se borra y no se mueve una sola coordenada: lo único que cambia es cómo se llama.</p>
      <div class="alerta">${ic('info')}<div class="crece"><b>Previo: no se escribió nada todavía.</b>${plural(cambian.length, 'mueble cambia', 'muebles cambian')} de nombre y ${plural(igual, 'queda', 'quedan')} igual.</div></div>
      <div class="tabla-env" tabindex="0" role="region" aria-label="Antes y ahora"><table class="tabla"><thead><tr><th scope="col">Antes</th><th scope="col">Ahora</th><th scope="col">Cambia</th><th scope="col">Mueble</th></tr></thead><tbody>${L.slice(0, 12).map(x => `<tr><td class="cod-grande">${x.antes}</td><td class="cod-grande semi">${x.despues}</td><td>${x.antes !== x.despues ? 'Sí' : 'No'}</td><td class="t-chico c2">${esc(x.m.n)}, ${esc(x.m.donde.toLowerCase())}</td></tr>`).join('')}</tbody></table></div>
      <p class="t-chico c2">«Aplicar» pregunta antes: «¿Renombrar ${plural(cambian.length, 'mueble', 'muebles')}?», con «Qué cambia», «Qué no cambia solo» y «Entiendo que no se puede deshacer».</p></div></section>${r21Si('7b', 1)}</div>`;
  return marco(html, { ayuda: 'diseno' });
})(pOrdenar);

/* ── 3, 4 y 5: el asistente «Crear un mueble a medida» ── */
const R21_FAM = [['Góndola doble', 'central, dos caras', 'Góndola doble'], ['Góndola mural', 'de pared, una cara', 'Góndola mural'], ['Punta de góndola', '', 'Punta de góndola'], ['Exhibidor de piso', 'estiba', 'Exhibidor de piso'], ['Impulsador de marca', '', 'Impulsador de marca'], ['Puesto de impulso', '', 'Puesto de impulso'],
  ['Nevera de bebidas', '', 'Vitrina'], ['Nevera de puertas', '', 'Nevera de puertas'], ['Nevera de vegetales', '', 'Congelador horizontal'], ['Caja', 'se venden sus bahías de impulso', 'Canasta de caja'], ['Columna', 'se vende su forro', '']];
function r21Paso(paso) {
  const mm = (k, t, v, det) => `<div class="medida-fila"><div><b class="medio" id="r21-rot-${k}">${t}</b>${det ? `<div class="t-chico c2">${det}</div>` : ''}</div><span class="paso-num" role="group" aria-labelledby="r21-rot-${k}"><button type="button" aria-label="Menos">${ic('menos')}</button><input inputmode="numeric" value="${v}" aria-labelledby="r21-rot-${k}" autocomplete="off">${k === 'ent' ? '' : '<span class="u">cm</span>'}<button type="button" aria-label="Más">${ic('mas')}</button></span></div>`;
  if (paso === 1) return `<fieldset class="pila-2 limpio"><legend class="campo-rot">¿Qué mueble es?</legend><p class="t-chico c2">Elige el más parecido. Las medidas y cómo se vende se ajustan en los pasos que siguen.</p>
    <div class="r21-familias" role="radiogroup" aria-label="Qué mueble es">${R21_FAM.map(([n, d, p]) => `<button type="button" class="r21-familia" role="radio" aria-checked="${n === 'Punta de góndola'}">${planta(p)}<span><b class="medio">${n}</b>${d ? `<br><span class="t-chico c2">${d}</span>` : ''}</span></button>`).join('')}</div></fieldset>
    <div class="pila-2"><span class="campo-rot" id="r21-desde">Empezar desde · opcional: copia sus medidas y cómo se vende</span><div class="chips" role="radiogroup" aria-labelledby="r21-desde">${['Medida estándar', 'Punta corta de 60 cm (ejemplo)', 'Punta de 120 cm (ejemplo)'].map((t, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}">${t}</button>`).join('')}</div></div>`;
  if (paso === 2) return `<p class="c2">En centímetros, como lo mides con el metro. El dibujo de la derecha cambia mientras escribes.</p>${mm('ancho', 'Ancho', 90, 'de 60 a 150 cm')}${mm('fondo', 'Fondo', 60, 'de 40 a 90 cm')}${mm('alto', 'Alto', 150, 'de 120 a 220 cm')}<h3>Por dentro</h3>${mm('ent', 'Entrepaños por cara', 4, 'sin la base, de 2 a 6')}${mm('modulo', 'Módulo', 90, 'de parante a parante, de 60 a 120 cm')}`;
  return `<label class="campo"><span>Nombre</span><input class="entrada" value="Punta de la entrada" autocomplete="off"><span class="campo-ayuda">Así aparece en «Tus muebles a medida» y en el catálogo del plano.</span></label>
    <div class="pila-2"><span class="campo-rot" id="r21-vende">Cómo se vende</span><div class="chips" role="radiogroup" aria-labelledby="r21-vende">${['Entera', 'Por entrepaños'].map((t, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}">${t}</button>`).join('')}</div></div>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">¿De dónde salieron las medidas?</legend>${[['Las medí en la tienda', 'Con metro. En el plano lleva «≈».'], ['Ficha del fabricante', 'Pide el enlace de la página.'], ['Un catálogo o listado', 'Pide el enlace o una nota.']].map(([t, d], i) => `<label class="casilla"><input type="radio" name="r21-origen" ${i === 0 ? 'checked' : ''}><span><b class="medio">${t}</b><br><span class="t-chico c2">${d}</span></span></label>`).join('')}</fieldset>
    <details class="plegado"><summary>${ic('der')}Más opciones: tarifa «Punta de góndola» · nota · código interno</summary><div class="plegado-cuerpo"><p class="t-chico c2">La tarifa de su familia o una propia, una nota y el código interno.</p></div></details>
    <fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve</legend><label class="casilla"><input type="checkbox" checked><span><b class="medio">Se vende</b><br><span class="t-chico c2">Aparece en Vender espacios, con su tarjeta de venta.</span></span></label><label class="casilla"><input type="checkbox"><span><b class="medio">Lleva planograma</b><br><span class="t-chico c2">Aparece en Planogramas.</span></span></label></fieldset>`;
}
pMedida = (o => function (q) {
  const op3 = r21De(3), op4 = r21De(4), op5 = r21De(5), paso = +(q.get('paso') || 1);
  if (!op3 && !op4 && !op5) return o.apply(this, arguments);
  if (op4 === '4a') MM = Object.assign(MM0(), { base: 'Punta de góndola', ancho: 90, fondo: 60, alto: 150, entrepanos: 4, nombre: 'Punta de la entrada' });
  if (op5) { MM.venta = false; MM.plan = false; }
  let h = o.apply(this, arguments);
  const ini = h.indexOf('<div class="tarjeta-cuerpo-g pila">'), fin = h.indexOf('</div><div class="tarjeta-cuerpo-g">', ini);
  if (op4 === '4a') h = h.slice(0, ini) + `<div class="tarjeta-cuerpo-g pila r21-cambia">${r21Paso(paso)}` + h.slice(fin);
  else if (op4 === '4b') h = h.replace('<div class="tarjeta-cuerpo-g pila">', '<div class="tarjeta-cuerpo-g pila r21-cambia">');
  const FS = '<fieldset class="pila-2 limpio"><legend class="campo-rot">Para qué sirve</legend>';
  if (op3 && paso === 3) {
    const frase = op3 === '3a' ? 'Se marca en este mueble, el que se pone ahora. Si después pones otro igual desde el catálogo, nace «Se vende» y lo cambias en su panel.' : 'Queda en la ficha: cada «Exhibidor de café» que pongas nace así. Se cambia con «Editar», en la ficha.';
    const i = h.indexOf(FS), z = r20FinDe(h, i);
    h = h.slice(0, i) + `<div class="r21-marca r21-cambia">${h.slice(i, z - '</fieldset>'.length)}<p class="t-chico c2">${frase}</p></fieldset></div>` + h.slice(z);
  }
  if (op5 && paso === 3) {
    const i = h.indexOf(FS), z = r20FinDe(h, i);
    const frase = op5 === '5a' ? 'Ni se vende ni lleva planograma: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas.' : 'Marca si se vende, si lleva planograma o las dos cosas.';
    h = h.slice(0, i) + `<div class="r21-marca r21-cambia">${h.slice(i, z - '</fieldset>'.length)}<p class="t-chico c2">${frase}</p></fieldset></div>` + h.slice(z);
    if (op5 === '5a') h = h.replace(/<button type="button" class="btn btn-pri" aria-disabled="true" data-motivo="[^"]*" title="[^"]*" data-crear-mueble="1">/, '<button type="button" class="btn btn-pri" data-crear-mueble="1">');
    h = h.replace(/(<button type="button" class="btn btn-pri"[^>]*data-crear-mueble="1">[\s\S]*?<\/button>)/, '<span class="r21-marca r21-cambia r21-en-linea">$1</span>');
  }
  const op = op4 || op5 || op3;
  return r21Envolver(h, '<section class="tarjeta"><div class="tarjeta-cab"><ol class="pasos-asis"', op, { crop: op4 ? `${op4}-${paso}` : op, i: op4 ? paso - 1 : 0, cambia: false });
})(pMedida);
pFichaTecnica = (o => function () {
  let h = o.apply(this, arguments); if (r21De(3) !== '3b') return h;
  h = h.replace(/(<dt>Cómo se vende<\/dt><dd>[^<]*<\/dd>)/, '$1<dt class="r21-fila">Para qué sirve</dt><dd class="r21-fila">Se vende · nace así cada vez que lo pones</dd>');
  return r21Envolver(h, '<div class="dos-col">', '3b', { crop: '3b-ficha', i: 1, cambia: false });
})(pFichaTecnica);

/* ── 10: las tarifas de una sede sin plano (Configuración › Tarifas) ── */
cfgTarifas = (o => function (q) {
  const op = r21De(10); let h = o.apply(this, arguments); if (!op) return h;
  const N = SEDES.find(s => !s.muebles.length);
  if (op === '10a') h = h.replace('<div class="tabla-env"><table class="tabla"><thead><tr><th scope="col">Tipo de espacio</th>', `<p class="t-chico c2 r21-marca r21-cambia">${esc(N.n)} no sale aquí: todavía no tiene plano. La tarifa general ya vale para ella; su columna aparece sola cuando pongas su primer mueble.</p>$&`);
  else h = h.replace(/(<div class="chips" role="group" aria-label="Ver la columna «Esta sede» de">[\s\S]*?)(<\/div><\/div>)/, (_, a, b) => `${a}<span class="r21-marca r21-cambia r21-en-linea"><a class="chip" href="#config/tarifas?sede=${N.id}" ${qp('sede') === N.id ? 'aria-current="true"' : ''}>${esc(N.n)}</a></span>${b}`);
  return r21Envolver(h, '<section class="tarjeta" aria-labelledby="tar-tit">', op, { cambia: false });
})(cfgTarifas);

/* ── «¿Así está bien?»: lo que ya se programó distinto al dibujo (issue #173) ── */
function r21Tablero() {
  const par = (a, b) => `<div class="r21-par"><div class="pila-2"><span class="t-rotulo c2">En el dibujo</span>${a}</div><div class="pila-2"><span class="t-rotulo c2">Así quedó programado</span>${b}</div></div>`;
  const elegir = (n) => `<div class="chips" role="radiogroup" aria-label="Punto ${n}">${['Así está bien', 'Prefiero el dibujo'].map((t, i) => `<button type="button" class="chip" role="radio" aria-checked="${i === 0}">${t}</button>`).join('')}</div>`;
  const guia = (hechos, total, txt, falta) => `<div class="tarjeta guia r21-guia"><b>Configuración inicial</b><span class="c2">${hechos} de ${total} pasos</span><span class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${hechos}" aria-label="Pasos hechos: ${hechos} de ${total}"><i style="width:${Math.round(hechos / total * 100)}%"></i></span><span><span class="ins ins-neutro">Estás aquí</span> ${txt}</span><span class="t-chico c2">Falta: ${falta}</span></div>`;
  const pest = conVistas => `<div class="r21-pest"><span class="pestana">Vender</span><span class="pestana">Panel de ventas</span><span class="pestana">Planogramas</span><span class="pestana">Panel de planogramas</span><span class="pestana" aria-current="page">Diseñar el plano</span>${conVistas ? `<span class="chips r21-vistas">${['2D', '3D', 'Mis muebles'].map((t, i) => `<span class="chip" ${i === 0 ? 'aria-current="true"' : ''}>${t}</span>`).join('')}</span>` : ''}</div>`;
  const tarjeta = (n, tit, dib, nota, pie) => `<section class="tarjeta" aria-labelledby="r21-t${n}"><div class="tarjeta-cab"><span class="r21-num" aria-hidden="true">${n}</span><h2 id="r21-t${n}" class="crece">${tit}</h2></div><div class="tarjeta-cuerpo pila">${dib}<p class="t-chico">${nota}</p>${pie}</div></section>`;
  const cuerpo = `<div class="r21-tablero">
    ${tarjeta(1, 'Los muebles se llaman por su código', par(`<div class="r21-mini"><b>Punta de góndola 6</b><span class="cod">PUN-06</span></div>`, `<div class="r21-mini"><b>PUN-06</b><span class="t-chico c2">Punta de góndola</span></div>`), 'Es la regla «el código es el nombre»: un solo nombre, igual en el plano, los contratos, los correos y los letreros. Volver a «Punta de góndola 6» sería un segundo nombre.', elegir(1))}
    ${tarjeta(2, 'La guía de la primera vez tiene los 6 pasos de la app', par(guia(4, 5, 'dibuja el plano de Sede Norte', 'activar el plan'), guia(2, 6, 'dibuja el plano de Sede Norte', 'definir responsables por sede y 2 pasos más')), 'Son los pasos de verdad de la Configuración inicial: crea tu primera sede real, dibuja el plano, tarifas, responsables, equipo y, en el plan gratis, activar el plan. El dibujo contaba 5.', elegir(2))}
    ${tarjeta(3, 'El panel del mueble sin medidas exactas, partes, archivos ni nota', `<p class="linea-estado">${ic('info')}<span>Esto no es distinto al dibujo: el panel dibujado tampoco los traía. Lo que falta decidir es dónde se cambian.</span></p>`, 'Se decide en la decisión 2 de esta ronda, con sus tres opciones.', '<span class="ins ins-neutro">Va en la decisión 2</span>')}
    ${tarjeta(4, 'La barra de la sede conserva 2D · 3D · Mis muebles', par(pest(false), pest(true)), 'En «Diseñar el plano», a la derecha de las pestañas: el 3D (recorrer la tienda y «Distribuir esta cara») y «Mis muebles». Quitarlas dejaría el 3D sin entrada.', elegir(4))}
  </div>
  <div class="pila-2"><div class="fila envuelve">${btn('Aceptar las 3 así', { v: 'pri', ic: 'ok' })}<span class="t-chico c2">O toca «Prefiero el dibujo» en la que quieras cambiar: se dibuja como una decisión aparte.</span></div>
  <div class="r21-si" data-r21-si="tablero"><p class="t-chico"><b>Si las aceptas:</b> quedan como están programadas y el MAPA las anota como aprobadas. La 3 no se acepta aquí: va con la decisión 2. <b>No cambia nada en la app.</b></p></div></div>`;
  const html = cab('¿Así está bien?', 'Lo que la fase de Diseñar el plano ya programó distinto al dibujo aprobado.', '', volverA('Diseñar el plano', `${base()}/diseno`)) + `<div class="r21-zona r21-cambia" data-r21-crop="tablero">${cuerpo}</div>`;
  return marco(html, { sede: 1, tab: 'diseno', ayuda: 'diseno' });
}
