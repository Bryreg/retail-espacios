/* =====================================================================
   6. PIEZAS COMUNES
   ===================================================================== */
const LOGO_SVG = (() => {
  const B = [['logo-b1', 'M 86.2 100.57 L 55.28 118.92 L 55.28 157.31 C 55.28 157.31 132.39 203.51 133.41 203.51 C 134.43 203.51 167.73 183.47 167.73 183.47 L 167.73 145.76Z'],
    ['logo-b2', 'M 140.21 41.12 L 140.21 75.1 L 254.69 140.66 L 288.32 120.96 C 288.32 120.96 289.34 86.31 288.32 85.29 C 287.3 84.27 173.16 21.08 173.16 21.08Z'],
    ['logo-b3', 'M 228.2 140.66 L 185.05 165.12 L 185.05 201.13 L 209.51 216.08 L 255.71 189.58 L 255.71 155.27Z']];
  const HEX = 'M 108.23 94.08 L 108.23 57.39 L 29.42 105.29 L 29.42 163.72 L 181.27 254.09 C 181.27 254.09 309 176.63 310.02 176.63 C 311.04 176.63 310.02 112.42 310.02 112.42';
  return `<svg viewBox="19 11 1132 254" height="24" aria-hidden="true"><path d="${HEX}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>${B.map(([c, d]) => `<path class="${c}" d="${d}"/>`).join('')}<g fill="currentColor">${LETRAS_LOGO.map(d => `<path d="${d}"/>`).join('')}</g><path class="logo-b4" d="M 754.31 167.16 L 745.31 185.14 C 744.63 186.51 745.62 188.13 747.16 188.13 L 766.13 188.13 C 767.71 188.13 768.7 186.44 767.94 185.06 L 757.96 167.09 C 757.16 165.64 755.05 165.68 754.31 167.16"/></svg>`;
})();
function btn(t, o = {}) {
  const cls = ['btn', o.v && 'btn-' + o.v, o.tam && 'btn-' + o.tam, o.ancho && 'btn-ancho', o.solo && 'btn-icono'].filter(Boolean).join(' ');
  const inner = (o.ic ? ic(o.ic, o.tam === 'grande' ? 20 : 16) : '') + (o.solo ? `<span class="vh">${t}</span>` : t);
  const id = o.id ? ` id="${o.id}"` : '';
  if (o.dis) return `<button type="button" class="${cls}"${id} aria-disabled="true" data-motivo="${esc(o.dis)}" title="${esc(o.dis)}" ${o.attrs || ''}>${inner}</button>`;
  if (o.href) return `<a class="${cls}" href="${o.href}"${id} ${o.attrs || ''}>${inner}</a>`;
  return `<button type="button" class="${cls}"${id} ${o.attrs || ''}>${inner}</button>`;
}
const enlace = (t, href, o = {}) => href ? `<a class="enlace ${o.c2 ? 'enlace-c2' : ''}" href="${href}" ${o.attrs || ''}>${o.ic ? ic(o.ic) : ''}${t}</a>` : `<button type="button" class="enlace ${o.c2 ? 'enlace-c2' : ''}" ${o.attrs || ''}>${o.ic ? ic(o.ic) : ''}${t}</button>`;
const def = (termino, texto) => `<button type="button" class="def" data-def="${esc(texto)}" aria-label="Qué quiere decir «${esc(termino)}»: ${esc(texto)}">${ic('info')}</button>`;
const nomCod = k => `${esc(E(k).n)} <span class="cod">${E(k).cod}</span>`;
const leyendaEst = (es, extra = '') => `<ul class="leyenda t-chico" aria-label="Qué quiere decir cada forma">${es.map(e => `<li><span class="muestra muestra-${e === 'enparte' ? 'parte' : e}" aria-hidden="true"></span>${NOMBRE_EST[e]}</li>`).join('')}${extra}</ul>`;
const vacio = (icono, tit, txt, acc = '') => `<div class="vacio"><span class="vacio-ic">${ic(icono, 20)}</span><h2>${tit}</h2>${txt ? `<p>${txt}</p>` : ''}${acc ? `<div class="fila envuelve" style="justify-content:center">${acc}</div>` : ''}</div>`;

const AYUDA = {
  inicio: { t: 'Tus sedes', p: ['Cada fila es una sede: su plano en pequeño, sus números de hoy y lo que pide atención.', 'Toca el plano o el nombre para entrar.', 'Para cambiar de sede se vuelve aquí, con «Todas las sedes» o con el logo.'] },
  vender: { t: 'Vender espacios', p: ['A la derecha, los tipos de mueble que tienen algo disponible.', 'Toca un tipo: el plano lo ilumina y salen sus códigos. Marca uno o varios, de uno o varios tipos.', 'Toca «Continuar con el contrato».'] },
  venta: { t: 'Vender un espacio', p: ['Elige las fechas y uno o varios espacios libres.', 'Escribe el proveedor y el valor: total, mensual o % de las ventas.', 'Muéstraselo en 3D y firma o aparta.'] },
  panelv: { t: 'Panel de ventas', p: ['Cada mueble vendido está en una columna: Te toca a ti, Esperando a otros o Todo bien.', 'Lo de «Te toca a ti» lleva su botón. Lo que no es de un mueble vendido va arriba, en «También».', 'A la derecha revisas la foto del armado contra lo acordado.'] },
  nuevoplan: { t: 'Nuevo planograma', p: ['A la derecha, los tipos de mueble que llevan planograma.', 'Toca un tipo: el plano lo ilumina y salen sus caras. Elige una sin planograma.', 'Toca «Crear el planograma» y agrega sus productos. Si tu mueble no está, márcalo en Diseñar el plano.'] },
  plan: { t: 'Planogramas', p: ['Para crear uno, «Nuevo planograma», arriba a la derecha. A la izquierda, las caras que llevan planograma.', 'Agrega productos y ajusta sus frentes en la cara.', 'Sugiere el reparto con las ventas, revisa la guía y publica.'] },
  panelp: { t: 'Panel de planogramas', p: ['Cada cara que lleva planograma está en una columna: Te toca a ti, Esperando a otros o Todo bien.', 'Lo de «Te toca a ti» lleva su botón, también crear el de una cara que no tiene.', 'A la derecha, la foto contra la guía numerada.'] },
  diseno: { t: 'Diseñar el plano', p: ['Elige un mueble del catálogo o crea uno a medida.', 'Ponlo en el plano y muévelo con las flechas.', 'Marca si se vende, si lleva planograma o las dos cosas.'] },
  config: { t: 'Configuración', p: ['Lo de aquí vale para todas las sedes.', 'Tarifas y temporadas alimentan el precio de cada venta.', 'En Equipo decides quién ve qué.'] },
  otro: { t: 'Ayuda', p: ['Cada término raro lleva una «i»: tócala para leerla.', 'Ctrl K busca espacios, proveedores y contratos.', 'El logo te lleva a tus sedes.'] },
};
const GLOSARIO = [['Apartado', DEF_EST.apartado], ['Vendido en parte', DEF_EST.enparte], ['Tarifa', 'El precio de lista de cada tipo de espacio, al mes. Se cambia en Configuración.'], ['Frentes', 'Cuántas unidades de un producto se ven de frente en cada entrepaño.']];

let RUTA = '', ROL = 'admin';
function marco(html, o = {}) {
  const enConfig = RUTA.startsWith('config');
  const barra = `<header class="barra"><a class="logo" href="#inicio" aria-label="RECABRA: ir a tus sedes">${LOGO_SVG}</a><span class="barra-sep" aria-hidden="true"></span><span class="barra-org">${ORG}</span>
    <div class="barra-centro"><button type="button" class="buscador" data-buscar="1" aria-keyshortcuts="Control+K" aria-label="Buscar espacio, proveedor o contrato">${ic('buscar')}<span>Buscar espacio, proveedor o contrato</span><span class="tecla" aria-hidden="true">Ctrl K</span></button></div>
    <div class="barra-der">${btn('<span class="solo-ancho">Ayuda</span>', { v: 'fantasma', tam: 'chico', ic: 'ayuda', attrs: `data-ayuda="${o.ayuda || 'otro'}" aria-haspopup="dialog" aria-label="Ayuda"` })}
     <a class="btn btn-fantasma btn-chico" href="#config/tarifas" ${enConfig ? 'aria-current="page"' : ''} aria-label="Configuración">${ic('ajustes')}<span class="solo-ancho">Configuración</span></a>
     ${ROL === 'equipo' ? `<a class="btn btn-fantasma btn-chico" href="#config/equipo" aria-label="Tu cuenta: Andrés (ejemplo), administración"><span class="avatar" aria-hidden="true">AE</span></a>` : `<a class="btn btn-fantasma btn-chico" href="#config/plan" aria-label="Tu cuenta: Dueña (ejemplo)"><span class="avatar" aria-hidden="true">DE</span></a>`}</div></header>${franjaCuenta()}`;
  let sb = '';
  if (o.sede) {
    const B = base(), t = o.tab, pv = pendV(), pp_ = pendP();
    const tab = (id, txt, href, n) => `<a class="pestana" href="${href}" ${t === id ? 'aria-current="page"' : ''}>${txt}${n ? `<span class="cuenta" aria-label="${n} te tocan a ti" data-insignia="${id}">${n}</span>` : ''}</a>`;
    sb = `<div class="sedebar"><div class="sedebar-fila"><a class="btn btn-fantasma btn-chico volver-sedes" href="#inicio" data-volver-sedes="${SD.id}">${ic('volver')}Todas las sedes</a><span class="sedebar-sep" aria-hidden="true"></span><span class="sede-nombre">${esc(SD.n)}</span>${SD.practica ? `<span class="ins ins-neutro" title="Sus proveedores, marcas y contratos son inventados. Sirve para practicar.">De práctica</span>` : ''}

       <span class="hoy">Hoy, ${f(HOY)}</span></div>
      <nav class="pestanas" aria-label="Secciones de la sede"><div class="pestanas-grupo">${tab('vender', 'Vender', B + '/vender')}${tab('panelv', 'Panel de ventas', B + '/vender/panel', pv)}</div><span class="pestanas-div" aria-hidden="true"></span>
       <div class="pestanas-grupo">${tab('plan', 'Planogramas', B + '/planogramas')}${tab('panelp', 'Panel de planogramas', B + '/planogramas/panel', pp_)}</div><span class="pestanas-div" aria-hidden="true"></span>${tab('diseno', 'Diseñar el plano', B + '/diseno')}</nav></div>`;
  }
  return barra + sb + `<main id="contenido" class="pagina" tabindex="-1">${html}</main>` + chatBurbuja();
}
const cab = (titulo, txt, acc = '', volver = '') => `<div class="cab"><div class="cab-txt">${volver}<h1 tabindex="-1">${titulo}</h1>${txt ? `<p>${txt}</p>` : ''}</div>${acc ? `<div class="cab-acc">${acc}</div>` : ''}</div>`;
const volverA = (t, h) => `<a class="volver" href="${h}">${ic('volver')}${t}</a>`;

/* =====================================================================
   7. INICIO: las sedes (3.1)
   ===================================================================== */
function atencionSede() {
  const v = cuentaV().tu, p = cuentaP().tu;
  const top = v.slice(0, 2).map(x => ({ x, panel: 'v' })).concat(p.slice(0, 1).map(x => ({ x, panel: 'p' }))).concat(v.slice(2).map(x => ({ x, panel: 'v' }))).concat(p.slice(1).map(x => ({ x, panel: 'p' }))).slice(0, 3);
  return { v, p, top };
}
/* La miniatura: el mismo plano isométrico de Vender, en pequeño y sin rótulos (forma + color por estado) */
function miniSede(S) { SD = S; return planoIso({ ancho: 280, est: k => estado(k).e, sinRotulos: true, mini: true }).replace(/^<svg width="\d+" height="\d+"/, '<svg class="mini-svg"').replace(/role="group" aria-label="[^"]*"/, 'aria-hidden="true" focusable="false"'); }
let SEDE_ANT = null;
function pInicio() {
  const filas = SEDES.map(S => {
    SD = S; const reciente = SEDE_ANT === S.id, marca = reciente ? '<span class="ins ins-neutro">La última que abriste</span>' : '';
    if (!S.muebles.length) return `<div class="sede-fila sin-plano ${reciente ? 'reciente' : ''}" id="sede-${S.id}"><div class="sede-mini vacia"><span class="semi">Sin plano todavía</span>${btn('Diseñar el plano', { href: `#s/${S.id}/diseno`, ic: 'lapiz', tam: 'chico' })}</div>
      <div class="pila-2"><div class="sede-tit"><a href="#s/${S.id}/diseno" data-entrar="${S.id}">${esc(S.n)}${ic('der')}</a>${marca}<span class="empuja">${menuSede(S)}</span></div><p class="c2">Dibuja sus muebles y marca cuáles se venden y cuáles llevan planograma. Después aparece aquí con su plano y sus números.</p></div><div></div></div>`;
    const c = conteo(), pl = plataHoy(), tot = vendibles().length, venc = S.con.filter(x => etapaV(x) === 'porvencer').length, A = atencionSede();
    const entra = A.v.length ? `#s/${S.id}/vender/panel` : `#s/${S.id}/vender`;
    const seg = ['libre', 'vendido', 'apartado', 'enparte'].map(e => `<i class="ba-${e === 'enparte' ? 'parte' : e}" style="width:${c[e] / tot * 100}%"></i>`).join('');
    const rot = ['libre', 'vendido', 'apartado', 'enparte'].map(e => `<li><span class="muestra muestra-${e === 'enparte' ? 'parte' : e}" aria-hidden="true"></span>${NOMBRE_EST[e]} <b>${c[e]}</b></li>`).join('');
    const at = A.top.map(({ x, panel }, i) => { const b = botonDe(x, panel, i), frase = b.includes(`>${x.t}<`) ? '' : ': ' + x.t.charAt(0).toLowerCase() + x.t.slice(1);
      return `<li><span class="nro nro-hueco" aria-hidden="true">${i + 1}</span><div class="crece"><div class="t-chico semi">${nomX(x)}</div><div class="t-rotulo c2">En ${panel === 'v' ? 'ventas' : 'planogramas'}${frase}</div></div>${b}</li>`; }).join('');
    const mini = miniSede(S);
    return `<div class="sede-fila ${reciente ? 'reciente' : ''}" id="sede-${S.id}"><a class="sede-mini" href="${entra}" aria-label="Entrar a ${esc(S.n)}">${mini}</a>
      <div class="pila-2"><div class="sede-tit"><a href="${entra}" data-entrar="${S.id}">${esc(S.n)}${ic('der')}</a>${S.practica ? '<span class="ins ins-neutro">De práctica</span>' : ''}${marca}<span class="empuja">${menuSede(S)}</span></div>
       <p class="dato-k">${tot} espacios se venden, hoy</p><div class="barra-apilada mt-2" role="img" aria-label="${['libre', 'vendido', 'apartado', 'enparte'].map(e => NOMBRE_EST[e] + ' ' + c[e]).join(', ')} de ${tot}">${seg}</div><ul class="rotulos-barra t-chico">${rot}</ul>
       <div class="sede-cifras mt-3"><div><div class="t-prota">${$$(pl.contratado)}</div><div class="dato-k">contratado al mes, hoy</div></div>
        <div><div class="fila"><b class="t-tarjeta">${venc}</b><span class="dato-k">${venc === 1 ? 'vence' : 'vencen'} en los próximos 30 días</span></div>${venc ? `<div class="mt-1">${enlace('Ver cuáles', `#s/${S.id}/vender/panel?vista=v30#contratos`, { ic: 'der' })}</div>` : ''}</div></div></div>
      <div><div class="fila envuelve"><h2 class="t-chico semi">Te toca a ti</h2><span class="cuenta" data-inicio-tu="${A.v.length + A.p.length}">${A.v.length + A.p.length}</span><span class="t-chico c2"><span data-inicio-v="${A.v.length}">${plural(A.v.length, 'mueble', 'muebles')} en ventas</span>, <span data-inicio-p="${A.p.length}">${plural(A.p.length, 'cara', 'caras')} en planogramas</span></span></div>
       <ul class="mini-at mt-3">${at || '<li><span></span><span class="c2">Nada pide atención hoy.</span><span></span></li>'}</ul>
       <div class="fila-4 mt-2">${A.v.length ? enlace(A.v.length === 1 ? 'Ver el de ventas' : `Ver los ${A.v.length} de ventas`, `#s/${S.id}/vender/panel`) : ''}${A.p.length ? enlace(A.p.length === 1 ? 'Ver la de planogramas' : `Ver las ${A.p.length} de planogramas`, `#s/${S.id}/planogramas/panel`) : ''}</div></div></div>`;
  }).join('');
  SD = SEDES[0];
  const html = cab('Tus sedes', 'Elige la sede en la que vas a trabajar. Cada una trae sus números de hoy y lo que pide atención.')
    + `<section class="tarjeta guia" aria-label="Configuración inicial"><b>Configuración inicial</b><span class="c2">4 de 5 pasos</span><span class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="4" aria-label="Pasos hechos"><i style="width:80%"></i></span>
       ${BIENVENIDA ? `<span>Sigue: <b>registra tu primer contrato o cárgalos de una planilla</b></span><span class="empuja fila envuelve">${btn('Vender un espacio', { href: '#s/ejemplo/venta/1?nuevo=1', tam: 'chico' })}${btn('Cargar de una planilla', { href: '#s/ejemplo/vender/panel/planilla', tam: 'chico', ic: 'subir' })}</span>` : `<span>Sigue: <b>dibuja el plano de Sede Norte</b></span><span class="empuja">${btn('Seguir', { href: '#s/norte/diseno', tam: 'chico' })}</span>`}</section>
      <section class="tarjeta mt-4" aria-label="Sedes">${filas}<div class="tarjeta-pie">${btn('Agregar sede', { ic: 'mas', attrs: 'data-agregar-sede="1" aria-haspopup="dialog"' })}</div></section>`;
  return marco(html, { ayuda: 'inicio' });
}

/* =====================================================================
   8. VENDER ESPACIOS ADICIONALES (3.3)
   ===================================================================== */
/* Los números del plano de Vender: los muebles de «Te toca a ti» del Panel de ventas, en el orden de esa columna */
const marcasV = () => { const r = {}; cuentaV().tu.forEach(x => { if (!r[x.k]) r[x.k] = Object.keys(r).length + 1; }); return r; };
function vacioSede(que, tab) {
  return marco(cab(tab === 'plan' ? 'Planogramas' : 'Vender espacios adicionales', '') + `<div class="tarjeta">${vacio('lapiz', `${esc(SD.n)} todavía no tiene muebles ${que}`, 'Se marcan al diseñar el plano: en cada mueble eliges si se vende, si lleva planograma o las dos cosas.', btn('Diseñar el plano', { href: base() + '/diseno', v: 'pri' }))}</div>`, { sede: 1, tab, ayuda: tab });
}
/* Vender por tipo (tercera ronda, palabras del dueño): tipos → códigos → Continuar al contrato.
   Se pueden elegir varios muebles, de varios tipos, para un mismo contrato. */
const NOMBRE_TIPO = { gondola: 'Góndola, por lado', punta: 'Punta de góndola', nevera: 'Nevera de puertas', mural: 'Góndola mural', isla: 'Isla' };
const disponible = k => ['libre', 'enparte'].includes(estado(k).e);
function eleccion() { if (V.sede !== SD.id || V.hecho) V = nuevo(); V.esp = V.esp.filter(k => E(k) && disponible(k)); return V.esp; }
function resumenEleccion(B) {
  const L = eleccion(), suma = L.reduce((a, k) => a + tarifa(k) * pctDe(k) / 100, 0);
  const chips = L.map(k => `<li><span class="elegido-chip"><b>${E(k).cod}</b>${pctDe(k) < 100 ? `<span class="t-rotulo">${pctDe(k)} %</span>` : ''}<button type="button" class="quitar" data-toggle="${k}" aria-label="Quitar ${esc(E(k).cod)}, ${esc(E(k).n)}">${ic('cerrar')}</button></span></li>`).join('');
  return `<div class="vt-pie" aria-live="polite"><p class="semi">${L.length ? `${plural(L.length, 'mueble elegido', 'muebles elegidos')}` : 'Todavía no elegiste ningún mueble.'}</p>
    ${L.length ? `<ul class="elegidos">${chips}</ul><p class="t-chico c2">Suman <b class="medio">${$$(suma)}</b> al mes, con la tarifa.</p>` : '<p class="t-chico c2">Puedes elegir varios, de distintos tipos, para un mismo contrato.</p>'}
    ${L.length ? btn('Continuar con el contrato', { href: `${B}/venta/2`, v: 'pri', tam: 'grande', ancho: true, id: 'continuar' }) : btn('Continuar con el contrato', { tam: 'grande', ancho: true, id: 'continuar', dis: 'Elige al menos un mueble.' })}</div>`;
}
function pVender(k, q) {
  if (!vendibles().length) return vacioSede('que se vendan', 'vender');
  const solo = q.get('solo') === '1', filtro = q.get('f') || 'todos', B = base();
  const todos = vendibles(), L = eleccion();
  const tipo = q.get('tipo') && TIPO[q.get('tipo')] ? q.get('tipo') : null;
  const qs = o => { const p = new URLSearchParams(); if (o.solo ?? solo) p.set('solo', '1'); if ((o.f ?? filtro) !== 'todos') p.set('f', o.f ?? filtro); const t = o.tipo === undefined ? tipo : o.tipo; if (t) p.set('tipo', t); const s = p.toString(); return s ? '?' + s : ''; };
  const ruta = x => `${B}/vender${x ? '/' + x : ''}`;
  const tipos = [...new Set(todos.map(e => e.tipo))];
  const disp = t => todos.filter(e => e.tipo === t && disponible(e.k));
  const ocupadoLinea = k && E(k) && !disponible(k) ? (() => { const s = estado(k); return `<div class="vt-sola">${insignia(s.e === 'apartado' ? 'apartado' : 'vendido', s.e === 'apartado' ? `${esc(E(k).n)}: apartado hasta el ${f(s.c.suelta)}` : `${esc(E(k).n)}: ocupado hasta el ${f(s.c.h)}`)}${enlace('Ver la ficha del espacio', `${B}/vender/${k}/ficha`)}</div>`; })() : '';
  let col;
  if (!tipo) {
    const lista = tipos.map(t => { const n = disp(t).length, ya = L.filter(x => E(x).tipo === t).length;
      if (!n) return `<li><div class="tipo-item apagado"><span class="crece"><b>${NOMBRE_TIPO[t]}</b><span class="t-chico c2">0 disponibles: todo ocupado</span></span></div></li>`;
      return `<li><a class="tipo-item" href="${ruta(null)}${qs({ tipo: t })}"><span class="crece"><b>${NOMBRE_TIPO[t]}</b><span class="t-chico c2">${plural(n, 'disponible', 'disponibles')}${ya ? `, ${ya} ${ya === 1 ? 'elegido' : 'elegidos'}` : ''}</span></span><span class="tipo-precio"><b>${$$(tarifaTipo(t))}</b><span class="t-chico c2">al mes</span></span>${ic('der', 20)}</a></li>`; }).join('');
    col = `<section class="tarjeta col-venta" aria-labelledby="tv-tit"><div class="tarjeta-cab"><div class="crece"><h2 id="tv-tit">¿Qué tipo de mueble quieres vender?</h2><p class="t-chico c2">Al tocar un tipo, el plano ilumina esos muebles.</p></div></div>${ocupadoLinea}<ul class="tipos">${lista}</ul>${resumenEleccion(B)}</section>`;
  } else {
    const ds = disp(tipo);
    const chip = e => { const s = estado(e.k), sel = L.includes(e.k);
      return `<li><button type="button" class="codigo" aria-pressed="${sel}" data-toggle="${e.k}" data-marca="${e.k}" aria-label="${esc(e.cod)}, ${esc(e.n)}${s.e === 'enparte' ? `, queda el ${s.libre} %` : ''}"><span class="codigo-caja" aria-hidden="true">${sel ? ic('ok', 16) : ''}</span><span><b>${e.cod}</b>${s.e === 'enparte' ? `<span class="t-chico">queda el ${s.libre} %</span>` : ''}</span></button></li>`; };
    col = `<section class="tarjeta col-venta" aria-labelledby="tv-tit"><div class="tarjeta-cab"><div class="crece">${enlace('Todos los tipos', ruta(null) + qs({ tipo: null }), { ic: 'volver', c2: true })}<h2 id="tv-tit">${NOMBRE_TIPO[tipo]}</h2><p class="t-chico c2">${plural(ds.length, 'disponible', 'disponibles')}, ${$$(tarifaTipo(tipo))} al mes. Marca los que quieras.</p></div></div>
      ${ocupadoLinea}<ul class="codigos">${ds.map(chip).join('')}</ul><div class="otro-tipo">${enlace('Elegir de otro tipo', ruta(null) + qs({ tipo: null }), { ic: 'volver' })}</div>${resumenEleccion(B)}</section>`;
  }
  const html = cab('Vender espacios adicionales', `Elige el tipo de mueble, después los códigos, y sigue con el contrato. Solo los muebles que se venden: ${todos.length} espacios.`, btn('Línea de tiempo', { href: `${B}/vender/linea`, ic: 'rango' }) + btn('Vender un espacio', { href: `${B}/venta/1?nuevo=1`, v: 'pri', ic: 'mas' }))
    + `<div class="dos-col"><section class="tarjeta" aria-label="Plano"><div class="plano-herr">${leyendaEst(['libre', 'vendido', 'apartado', 'enparte'], L.length ? '<li><span class="muestra muestra-elegido" aria-hidden="true"></span>Elegido</li>' : '')}
        <button type="button" class="conmutador empuja" role="switch" aria-checked="${solo}" data-ir="${ruta(k)}${qs({ solo: !solo })}"><i aria-hidden="true"></i>Solo lo libre</button></div>
       <div class="plano-caja"><div class="plano-svg" data-plano="vender" data-sel="${k || ''}" data-tipo="${tipo || ''}" data-solo="${solo ? 1 : 0}" data-filtro="${filtro}"></div></div>
       <div class="plano-pie t-chico c2">${filtro === 'vencen' ? 'Resaltado: lo que vence en los próximos 30 días, con los días que faltan.' : tipo ? `Iluminado: ${NOMBRE_TIPO[tipo].toLowerCase()}. Toca uno disponible para marcarlo o desmarcarlo.` : 'Toca un mueble libre para marcarlo. Los números negros son lo que te toca a ti en el Panel de ventas, en su orden.'}</div></section>
      ${col}</div>`;
  return marco(html, { sede: 1, tab: 'vender', ayuda: 'vender' });
}

/* ── El asistente de venta (F1) ─────────────────────────────────────── */
let V = nuevo();
function nuevo() { return { sede: SD.id, esp: [], partes: {}, parteModo: null, parteSel: [], edita: null, propio: {}, abierto: null, d: HOY, h: fin(HOY, 1), atajo: '1 mes', prov: '', marca: '', correo: '', precio: null, editPrecio: false, valor: 'mensual', total: null, pv: 8, parte: null, ap: null, solo: false, hecho: null, otras: false, aviso: null, falta: false }; }
const ATAJOS = { '1 mes': d => fin(d, 1), '3 meses': d => fin(d, 3), '6 meses': d => fin(d, 6), 'Navidad': () => '2026-12-25', 'Escolar': () => '2027-01-30' };
function pctDe(k) { if (V.partes && V.partes[k]) return V.partes[k]; if (V.parteModo && V.esp.length === 1 && V.parteSel.length) return Math.round(V.parteSel.length / partesDe(k, V.parteModo) * 100); if (V.parte && V.esp.length === 1) return V.parte; const s = estado(k); return s.e === 'enparte' ? s.libre : 100; }
const mensualBase = () => V.esp.reduce((a, k) => a + tarifa(k) * pctDe(k) / 100, 0);
const mensual = () => V.precio ?? mensualBase();
/* Cada mueble puede tener sus fechas, su proveedor y su marca; si no, usa los comunes */
const P_ = k => (V.propio && V.propio[k]) || {};
const dDe = k => P_(k).d || V.d, hDe = k => P_(k).h || V.h, provDe = k => P_(k).prov ?? V.prov, marcaDe = k => P_(k).marca ?? V.marca;
function distinto(k) { const p = P_(k), t = []; if ((p.d && p.d !== V.d) || (p.h && p.h !== V.h)) t.push('fechas propias'); if (p.prov != null && p.prov.trim() !== V.prov.trim()) t.push('otro proveedor'); if (p.marca != null && p.marca.trim() !== V.marca.trim()) t.push('otra marca'); return t; }
const pesoDe = k => tarifa(k) * pctDe(k) / 100 / (mensualBase() || 1);
const mensualL = k => mensual() * pesoDe(k);
const totalBaseL = k => Math.round(mensualL(k) * meses(dDe(k), hDe(k)));
const totalV = () => V.total ?? V.esp.reduce((a, k) => a + totalBaseL(k), 0);
const totalL = k => V.total == null ? totalBaseL(k) : Math.round(V.total * totalBaseL(k) / (V.esp.reduce((a, x) => a + totalBaseL(x), 0) || 1));
function choque(k) { const s = estado(k, dDe(k), hDe(k)); if (['libre', 'enparte'].includes(s.e)) return null; if (s.e === 'unaparte') return s.desde ? `Choca con otra venta: libre recién desde el ${f(s.desde)}.` : `Choca con otra venta: libre solo hasta el ${f(s.hasta)}.`; return `Choca con otra venta: se libera el ${f(liberaDesde(k, dDe(k)))}.`; }
const proveedores = () => [...new Set(V.esp.map(k => provDe(k).trim()).filter(Boolean))];
const faltaProv = () => V.esp.some(k => !provDe(k).trim());
const valorTxt = () => V.valor === 'mensual' ? `${$$(mensual())} al mes` : V.valor === 'total' ? `${$$(totalV())} en total` : `el ${String(V.pv).replace('.', ',')} % de sus ventas`;
function nomVenta() { const n = V.esp.map(k => (pctDe(k) < 100 ? `el ${pctDe(k)} % de la ` : 'la ') + E(k).n); return n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n.at(-1) : n[0]; }
const RECIENTES = ['bebidas', 'galletas', 'cafe'];
function pVenta(paso, q) {
  if (V.sede !== SD.id) V = nuevo();
  if (q.get('ap')) { const c = SD.con.find(x => x.id === q.get('ap')); if (c && (!V.ap || V.ap !== c.id || V.hecho)) { V = nuevo(); const L = apartadoJunto(c); Object.assign(V, { esp: L.map(x => x.k), d: c.d, h: c.h, prov: PROV[c.p], ap: c.id, apIds: L.map(x => x.id), atajo: null, precio: L.reduce((a, x) => a + x.m, 0) }); } }
  else if (q.get('e') && q.get('e') !== V._e) { V = nuevo(); V._e = q.get('e'); V.esp = [q.get('e')]; if (q.get('d')) { V.d = q.get('d'); V.h = q.get('h') || fin(V.d, 1); V.atajo = null; } if (q.get('p')) V.prov = PROV[q.get('p')]; if (q.get('parte')) V.parte = +q.get('parte'); }
  if (q.get('solo')) V.solo = q.get('solo') === '1';
  if (q.get('nuevo') && !V._nuevo) { V = nuevo(); V._nuevo = 1; }
  if (!q.get('nuevo')) delete V._nuevo;
  if (q.get('editar')) cargarEdicion(q.get('editar'), q.get('linea'));
  if (q.get('demo') && !V.esp.length) { V.esp = ['GON-03-A']; V.prov = PROV.bebidas; }
  if (['4', '8'].includes(q.get('demo')) && V._demo !== q.get('demo')) { V = nuevo(); V._demo = q.get('demo'); V.esp = ['GON-02-B', 'GON-03-A', 'PUN-06', 'PUN-07'].concat(V._demo === '8' ? ['GON-03-B', 'GON-04-B', 'GON-01-A', 'NEV-01'] : []); V.prov = PROV.bebidas; V.marca = 'Agua Clara (ejemplo)';
    V.propio = { 'GON-03-A': { d: '2027-02-01', h: '2027-04-30' }, 'PUN-06': { prov: PROV.galletas, marca: 'Avena Real (ejemplo)' }, 'PUN-07': { h: '2027-03-15' } }; }
  if (['2', '4'].includes(paso)) PRESENTAR = false; // ronda 14: precio y firma no se presentan
  if (paso === '1') return pVentaUno(q, null); // ronda 14: el paso 1 es la pantalla de Vender
  const B = base();
  const atras = n => btn('Atrás', { href: `${B}/venta/${n}`, ic: 'volver' });
  const cancelar = btn('Cancelar', { href: `${B}/vender`, v: 'fantasma' });
  let cuerpo = '', pie = '', n = +paso || 4, abajo = ''; // abajo (ronda 13): lo que no decide va debajo del plano, no en la barra
  if (paso === '1') { // (ronda 14) ya no se llega aquí: el paso 1 es pVentaUno (vistas7.js); queda por historia
    const lib = vendibles().filter(e => estado(e.k, V.d, V.h).e === 'libre'), una = vendibles().filter(e => estado(e.k, V.d, V.h).e === 'unaparte'), ocu = vendibles().filter(e => ['vendido', 'apartado', 'enparte'].includes(estado(e.k, V.d, V.h).e));
    cuerpo = `<fieldset class="pila-2 limpio"><legend class="campo-rot">¿Para qué fechas?</legend><div class="chips">${Object.keys(ATAJOS).map(a => `<button type="button" class="chip" aria-pressed="${V.atajo === a}" data-atajo="${a}" id="atajo-${a.replace(' ', '')}">${a}</button>`).join('')}</div></fieldset>
     <div class="fila envuelve"><span>Del <b>${f(V.d)}</b> al <b>${f(V.h)}</b>, ${txtMeses(V.d, V.h)}</span>${enlace(V.otras ? 'Ocultar las fechas' : 'Otras fechas', null, { attrs: `data-otras="1" id="otras" aria-expanded="${V.otras}"` })}</div>
     ${V.otras ? `<div class="rejilla-2"><label class="campo"><span>Desde</span><input class="entrada" type="date" value="${V.d}" data-fecha="d" min="${HOY}"></label><label class="campo"><span>Hasta</span><input class="entrada" type="date" value="${V.h}" data-fecha="h" min="${V.d}"></label></div>` : ''}
     ${V.aviso ? `<div class="alerta" role="alert">${ic('info')}<div class="crece">${V.aviso}</div></div>` : ''}
     ${plural(lib.length, "libre", "libres")}`;
    abajo = `<section class="tarjeta venta-abajo" aria-label="Cuándo se libera y lo demás de tus fechas"><div class="tarjeta-cuerpo pila">${escaleraHTML()}
     ${una.length ? `<div class="grupo"><div class="grupo-cab"><span>Libres solo una parte de tus fechas ${def('Libre solo una parte', DEF_EST.unaparte)}</span><span>${una.length}</span></div>
       ${una.map(e => { const s = estado(e.k, V.d, V.h); return `<div class="grupo-fila"><span class="crece">${esc(e.n)}<br><span class="t-chico c2">${s.desde ? 'libre desde el ' + f(s.desde) : 'libre hasta el ' + f(s.hasta)}</span></span>${s.desde ? btn(`Desde el ${f(s.desde)}`, { tam: 'chico', href: `${B}/venta/2?e=${e.k}&d=${s.desde}` }) : `<span class="t-chico c2">ya firmado desde el ${f(masDias(s.hasta, 1))}</span>`}</div>`; }).join('')}</div>` : ''}
     <details class="plegado"><summary>${ic('der')}Vendidos o apartados en tus fechas: ${ocu.length}</summary><div class="plegado-cuerpo"><p class="t-chico c2">No se eligen; cada uno dice cuándo se libera.</p>
       ${ocu.map(e => { const s = estado(e.k, V.d, V.h); return `<div class="fila envuelve">${insignia(s.e)}<span class="crece">${esc(e.n)}</span>${s.e === 'enparte' ? enlace(`Vender el ${s.libre} % libre`, `${B}/venta/2?e=${e.k}&parte=${s.libre}`) : `<span class="t-chico c2">${s.e === 'apartado' ? 'si no firma, se libera el ' : 'se libera el '}${f(liberaDesde(e.k, V.d))}</span>`}</div>`; }).join('')}</div></details></div></section>`;
    pie = cancelar + `<span class="empuja"></span>` + btn(`Siguiente: para quién y a qué precio${V.esp.length > 1 ? ` (${V.esp.length})` : ''}`, { href: `${B}/venta/2`, v: 'pri', id: 'siguiente', dis: V.esp.length ? '' : 'Elige al menos un espacio libre.' });
  } else if (!V.esp.length && paso !== 'listo') {
    cuerpo = vacio('lugar', 'Todavía no elegiste ningún espacio', 'Empieza por las fechas y un espacio libre.', btn('Elegir un espacio', { href: `${B}/venta/1`, v: 'pri' }));
  } else if (paso === '2') {
    const varios = V.esp.length > 1;
    const vb = (v, t) => `<button type="button" role="radio" aria-checked="${V.valor === v}" data-valor="${v}" id="valor-${v}" tabindex="${V.valor === v ? 0 : -1}">${t}</button>`;
    const err = V.falta && !V.prov.trim() && V.esp.every(k => !P_(k).prov);
    const fuente = V.precio == null ? (varios ? 'Suma de las tarifas.' : `Tarifa de «${TIPO[E(V.esp[0]).tipo].n}»${pctDe(V.esp[0]) < 100 ? `, el ${pctDe(V.esp[0])} %` : ''}.`) : 'Cambiado a mano.';
    const ctl = V.valor === 'mensual'
      ? (V.editPrecio ? `<label class="campo"><span>Precio al mes</span><span class="unidad"><input class="entrada" id="campo-precio" inputmode="numeric" value="${miles(mensual())}" data-precio="1" autocomplete="off" aria-describedby="precio-ayuda"><span>$</span></span><span class="campo-ayuda" id="precio-ayuda">La tarifa da ${$$(mensualBase())}.</span></label>`
        : `<div class="campo"><span class="campo-rot">Precio al mes</span><span class="valor-fuente t-chico c2">${fuente} ${enlace('Cambiar', null, { attrs: 'data-editar-precio="1" id="cambiar-precio" aria-label="Cambiar el precio al mes"' })}</span></div>`)
      : V.valor === 'total' ? `<label class="campo"><span>Monto por todo el periodo</span><span class="unidad"><input class="entrada" inputmode="numeric" value="${miles(totalV())}" data-total="1" autocomplete="off"><span>$</span></span></label>`
      : `<label class="campo"><span>% de sus ventas</span><span class="unidad"><input class="entrada" inputmode="decimal" value="${String(V.pv).replace('.', ',')}" data-pv="1" autocomplete="off" aria-describedby="pv-ayuda"><span>%</span></span></label>`;
    const provsOrden = [...RECIENTES.map(p => PROV[p]), ...Object.values(PROV).filter(p => !RECIENTES.some(r => PROV[r] === p))];
    cuerpo = `<section class="comun" aria-labelledby="comun-tit">
      <h2 id="comun-tit" class="comun-tit">${varios ? 'Aplica a todos los muebles salvo los que cambies' : `${esc(E(V.esp[0]).n)} <span class="cod">${E(V.esp[0]).cod}</span>${pctDe(V.esp[0]) < 100 ? `, el ${pctDe(V.esp[0])} % de la cara` : ''}`}</h2>
      <div class="comun-fechas"><span class="campo-rot">Fechas</span><span class="crece">${f(V.d)} – ${f(V.h)}, ${txtMeses(V.d, V.h)}</span>${enlace('Cambiar', `${B}/venta/1`, { attrs: `aria-label="Cambiar las fechas${varios ? ' comunes' : ''}"` })}${btn('Mostrar en 3D', { tam: 'chico', ic: 'cubo', attrs: 'data-visor="borrador" aria-haspopup="dialog"' })}</div>
      <div class="rejilla-2 comun-campos"><label class="campo"><span>${varios ? 'Proveedor común' : 'Proveedor'}</span><input class="entrada" id="campo-prov" name="proveedor" list="provs" value="${esc(V.prov)}" data-campo="prov" placeholder="Escribe o elige un reciente…" autocomplete="off" ${err ? 'aria-invalid="true" aria-describedby="err-prov"' : ''}>${err ? `<span class="campo-error" id="err-prov">${ic('error')}Falta el proveedor: sin él no se puede firmar.</span>` : ''}</label>
       <label class="campo"><span>${varios ? 'Marca común (opcional)' : 'Marca (opcional)'}</span><input class="entrada" name="marca" value="${esc(V.marca)}" data-campo="marca" placeholder="La que va en el espacio…" autocomplete="off"></label></div>
      <datalist id="provs">${provsOrden.map(p => `<option value="${p}">`).join('')}</datalist>
      <div class="valor-fila"><div class="campo"><span class="campo-rot" id="valor-rot">El valor</span><div class="seg seg-chico" role="radiogroup" aria-labelledby="valor-rot">${vb('total', 'Total')}${vb('mensual', 'Mensual')}${vb('ventas', '% de ventas')}</div></div>${ctl}</div>
      ${V.valor === 'ventas' ? `<p class="campo-ayuda" id="pv-ayuda">Paga cada mes ese porcentaje de lo que vende ahí, con las ventas del ERP.</p>` : ''}
     </section>
     ${varios ? '' : `<details class="plegado" ${V.parte || V.parteModo ? 'open' : ''}><summary>${ic('der')}Vender por partes o por porcentaje de la cara</summary><div class="plegado-cuerpo"><div class="chips">${[null, 50, 30].map(p => `<button type="button" class="chip" aria-pressed="${!V.parteModo && V.parte === p}" data-parte="${p}">${p ? p + ' % de la cara' : 'La cara entera'}</button>`).join('')}${partesModos(V.esp[0])}</div>${partesElegir(V.esp[0])}</div></details>`}
     <details class="plegado"><summary>${ic('der')}Correo y nota para ${proveedores().length > 1 ? 'los proveedores' : 'el proveedor'} (opcional)</summary><div class="plegado-cuerpo"><label class="campo"><span>Correo</span><input class="entrada" type="email" name="email" autocomplete="email" spellcheck="false" placeholder="nombre@proveedor.com…" value="${esc(V.correo)}" data-campo="correo"></label><label class="campo"><span>Nota</span><textarea class="entrada" rows="3" name="nota" placeholder="Lo que quieras que lea con el resumen…"></textarea></label></div></details>`;
    const chocan = V.esp.filter(choque).length;
    if (varios && chocan) cuerpo += `<div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>${chocan === 1 ? 'Un mueble choca' : chocan + ' muebles chocan'} con otra venta en sus fechas.</b>Está marcado en rojo en la lista de los muebles.</div></div>`;
    if (V.edita) cuerpo += otroMuebleHTML(); // ronda 16: a un contrato firmado no se le agregan muebles
    if (varios) abajo = `<section class="tarjeta venta-abajo" aria-label="Los muebles del contrato"><div class="tarjeta-cuerpo">${lineasContrato(true)}</div></section>`;
    pie = V.edita ? btn('Volver a la ficha', { href: fichaH(V.edita.id), ic: 'volver' }) + '%TOTAL%' + btn('Siguiente: revisar y avisar', { href: `${B}/venta/4?editar=${V.edita.id}`, v: 'pri', id: 'siguiente' })
      : atras(1) + '%TOTAL%' + btn('Cerrar sin mostrar', { href: `${B}/venta/4`, v: 'fantasma', id: 'saltar-mostrar' }) + btn('Siguiente: mostrárselo', { href: `${B}/venta/3`, v: 'pri', id: 'siguiente', attrs: 'aria-keyshortcuts="Control+Enter"' }); // ronda 14: mostrar es opcional; saltarlo ahorra un paso
  } else if (paso === '3') {
    const PV = proveedores();
    cuerpo = `<div class="visor-previa" aria-hidden="false"><div class="visor-escena chica" data-escena="borrador"></div></div>
     ${PV.length > 1 ? `<p class="semi">Cada proveedor ve solo lo suyo:</p><div class="pila-2">${PV.map((p, i) => btn(`Mostrar a ${esc(sinEj(p))} (${plural(V.esp.filter(k => provDe(k).trim() === p).length, 'mueble', 'muebles')})`, { ancho: true, ic: 'ampliar', id: i ? 'mostrar-' + i : 'mostrar-grande', attrs: `data-visor="borrador:${esc(p)}" aria-haspopup="dialog"` })).join('')}</div>`
       : btn('Mostrar en pantalla completa', { tam: 'grande', ancho: true, ic: 'ampliar', id: 'mostrar-grande', attrs: 'data-visor="borrador" aria-haspopup="dialog"' })}
     <p class="c2 t-chico">No verá precios ni a otros proveedores. Este paso se puede saltar. ${def('Qué verá', 'Su nombre, su espacio, sus fechas y tres tomas: de frente, tres cuartos y de cerca. No verá precios ni a otros proveedores.')}</p>`;
    pie = atras(2) + '%TOTAL%' + btn('Siguiente: cerrar la venta', { href: `${B}/venta/4`, v: 'pri', id: 'siguiente' });
  } else if (paso === '4') {
    const sinProv = faltaProv(), apC = V.ap && SD.con.find(x => x.id === V.ap), PV = proveedores(), varios = V.esp.length > 1, choca = V.esp.some(choque);
    const motivo = sinProv ? 'Falta el proveedor.' : choca ? 'Un mueble choca con otra venta en sus fechas.' : '';
    if (varios) abajo = `<section class="tarjeta venta-abajo" aria-labelledby="firma-tit"><div class="tarjeta-cab"><h2 id="firma-tit">El contrato, mueble por mueble</h2></div><div class="tarjeta-cuerpo pila">${lineasFirma()}${PV.length > 1 ? `<p class="nota-firma">${ic('persona')}<span><b>Cada proveedor firma su parte</b> y recibe solo lo suyo: nunca ve los muebles ni la plata del otro.</span></p>` : ''}</div></section>`;
    cuerpo = `${varios ? `<p class="frase">Vendes ${plural(V.esp.length, 'mueble', 'muebles')} en un contrato${PV.length > 1 ? `, a ${PV.length} proveedores` : ''}. ${def('Mueble por mueble', 'Más abajo está cada mueble con su proveedor, sus fechas y su valor.')}</p>`
      : `<p class="frase">Le vendes ${esc(nomVenta())} a <b>${sinProv ? '…' : esc(V.prov)}</b> del <b>${f(V.d)}</b> al <b>${f(V.h)}</b> por <b>${valorTxt()}</b>.</p>`}
     ${choca ? `<div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>Un mueble choca con otra venta en sus fechas.</b> ${enlace('Cambiar sus fechas', `${B}/venta/2`)}</div></div>` : ''}${sinProv ? `<div class="alerta alerta-error" role="alert">${ic('error')}<div class="crece"><b>Falta el proveedor${varios ? ' de algún mueble' : ''}.</b> Sin él no se puede apartar ni firmar. ${enlace('Escribir el proveedor', `${B}/venta/2?falta=1`)}</div></div>` : ''}
     ${apC && apC.apartado ? `<p class="c2 t-chico">Está apartado desde el ${f(apC.hecho)}. Si no se firma, se libera solo el ${f(masDias(apC.suelta, 1))}.</p>${apartadoVariosHTML(apC)}` : ''}
     <div><h2 class="t-chico semi">Qué pasa al cerrar</h2><ul class="lista-puntos t-chico">${apC ? '' : `<li>Si lo apartas y no se firma, se libera solo el ${f(masDias(HOY, 7))} (7 días).</li>`}<li>Queda en el plano y entra al Panel de ventas.</li><li>A ${SD.monta} le llega ${varios ? 'un armado por mueble, cada uno en su fecha' : 'el armado para el ' + f(V.d)}.</li><li>Si pusiste el correo, ${PV.length > 1 ? 'cada proveedor recibe el resumen de lo suyo' : 'el proveedor recibe el resumen'}.</li></ul></div>`;
    if (V.edita) { abajo = ''; cuerpo = edicionHTML(motivo, choca, sinProv); pie = '%TOTAL-ARRIBA%' + btn('Atrás', { href: `${B}/venta/2?editar=${V.edita.id}`, ic: 'volver' }) + btn('No guardar', { href: fichaH(V.edita.id), v: 'fantasma' }) + `<span class="empuja"></span>` + btn('Guardar y reenviar', { v: 'pri', ic: 'enviar', id: 'guardar-edicion', attrs: 'data-guardar-edicion="1"', dis: motivo }); }
    else pie = '%TOTAL-ARRIBA%' + atras(3) + btn('Cancelar', { href: `${B}/vender`, v: 'fantasma' }) + `<span class="empuja"></span>` + (apC ? '' : btn('Apartar sin firmar', { id: 'apartar', attrs: 'data-cerrar-venta="apartado"', dis: motivo })) + btn('Firmar contrato', { v: 'pri', id: 'firmar', attrs: 'data-cerrar-venta="firmado"', dis: motivo });
  } else if (paso === 'listo') {
    if (V.esp.length && !V.hecho && q.get('t')) cerrarVenta(q.get('t') === 'apartado' ? 'apartado' : 'firmado');
    if (!V.hecho) cuerpo = vacio('hecho', 'No hay una venta en curso', '', btn('Ver las tarjetas de venta', { href: `${B}/vender`, v: 'pri' }));
    else { const ap = V.hecho.tipo === 'apartado';
      cuerpo = `<span class="listo-ic">${ic('ok', 24)}</span><div><h2 class="t-tarjeta">Listo: ${ap ? 'apartaste' : 'vendiste'} ${esc(nomVenta())}</h2><p class="c2 mt-1">${V.esp.length > 1 ? `${esc(proveedores().join(' y '))}, ${plural(V.esp.length, 'mueble', 'muebles')}` : `${esc(V.prov)}, del ${f(V.d)} al ${f(V.h)}`}, ${valorTxt()}${ap ? `. Se libera solo el ${f(masDias(HOY, 7))} si no se firma` : ''}.</p></div>
       ${listoCorreos(ap)}
       <div class="alerta">${ic('camara')}<div class="crece"><b>Qué sigue</b>Sube la foto o el dibujo de cómo debe quedar armado, para que ${SD.monta} lo arme igual.<div class="mt-2">${btn('Subir el dibujo', { href: `${B}/vender/panel?m=${V.hecho.mon || ''}#armado`, v: 'pri', tam: 'chico', ic: 'subir' })}</div></div></div>`;
      pie = btn('Ver su tarjeta', { href: `${B}/vender/${V.esp[0]}` }) + `<span class="empuja"></span>` + btn('Vender otro espacio', { href: `${B}/venta/1?nuevo=1` }); n = 5; }
  }
  const titulo = V.edita && ['2', '4'].includes(paso) ? (paso === '2' ? `Editar el contrato con ${esc(PROV[SD.con.find(x => x.id === V.edita.id).p])}` : 'Guardar y avisar') : { 1: 'Qué y cuándo', 2: 'Para quién y a qué precio', 3: 'Mostrárselo al proveedor', 4: 'Cerrar la venta' }[paso];
  const conTotal = ['2', '3', '4'].includes(paso) && V.esp.length;
  const total = cl => conTotal ? `<p class="asis-total ${cl}" aria-live="polite"><span>${V.esp.length > 1 ? 'Contrato completo' : 'Valor'}</span><b class="num">${valorTxt()}</b></p>` : '<span class="empuja"></span>';
  // ronda 14: el contrato a todo el ancho, el plano en miniatura (vistas7.js › ventaContrato)
  if (PRESENTAR && paso === '3') pie = btn('Salir de presentar', { attrs: 'data-r14="presentar"' }) + '%TOTAL%';
  return ventaContrato(paso, n, paso === 'listo' ? 'Venta lista' : titulo, cuerpo, abajo, pie ? `<div class="asis-pie">${pie.replace('%TOTAL-ARRIBA%', total('arriba')).replace('%TOTAL%', total(''))}</div>` : '');
}
/* Los muebles del contrato: una fila por mueble (código, fechas, proveedor y valor); lo propio va en negrita y se edita en la fila */
const valorCorto = k => V.valor === 'mensual' ? $$(mensualL(k)) : V.valor === 'total' ? $$(totalL(k)) : `${String(V.pv).replace('.', ',')} %`;
const colValor = () => V.valor === 'mensual' ? 'Al mes' : V.valor === 'total' ? 'En total' : 'De sus ventas';
function limpiaPropio(k) { const p = V.propio[k]; if (!p) return; if (p.d === V.d) delete p.d; if (p.h === V.h) delete p.h; if (p.prov != null && p.prov.trim() === V.prov.trim()) delete p.prov; if (p.marca != null && p.marca.trim() === V.marca.trim()) delete p.marca; if (!Object.keys(p).length) delete V.propio[k]; }
function filaM(k, o = {}) {
  const t = distinto(k), ch = choque(k), ab = o.editable && V.abierto === k, p = provDe(k).trim(), m = marcaDe(k).trim(), cod = E(k).cod;
  const neg = (x, on, que) => on ? `<b>${x}</b><span class="vh"> (${que})</span>` : x;
  const fechas = neg(`${f(dDe(k))} – ${f(hDe(k))}`, t.includes('fechas propias'), 'fechas propias');
  const quien = o.firma ? (m ? neg(esc(sinEj(m)), t.includes('otra marca'), 'otra marca') : '<span class="c2">sin marca</span>')
    : p ? neg(esc(sinEj(p)), t.includes('otro proveedor'), 'otro proveedor') + (t.includes('otra marca') && m ? `<span class="solo-ancho"> · ${neg(esc(sinEj(m)), true, 'otra marca')}</span>` : '') : '<span class="fm-falta">sin proveedor</span>';
  const marcaCel = !o.firma && t.includes('otra marca') && m ? `<span class="solo-cel"> · ${neg(esc(sinEj(m)), true, 'otra marca')}</span>` : '';
  const provComun = !o.firma && p && !t.includes('otro proveedor');
  const editor = ab ? `<div class="fm-editor" id="ed-${k}" data-k="${k}" role="group" aria-label="Datos propios de ${cod}"><div class="rejilla-2">
      <label class="campo"><span>Desde</span><input class="entrada" type="date" id="l-d-${k}" value="${dDe(k)}" min="${HOY}" data-linea="${k}" data-campo-l="d" ${ch ? `aria-describedby="ch-${k}"` : ''}></label><label class="campo"><span>Hasta</span><input class="entrada" type="date" id="l-h-${k}" value="${hDe(k)}" min="${dDe(k)}" data-linea="${k}" data-campo-l="h" ${ch ? `aria-describedby="ch-${k}"` : ''}></label>
      <label class="campo"><span>Proveedor de este mueble</span><input class="entrada" id="l-prov-${k}" list="provs" value="${esc(provDe(k))}" autocomplete="off" data-linea="${k}" data-campo-l="prov"></label><label class="campo"><span>Marca (opcional)</span><input class="entrada" id="l-marca-${k}" value="${esc(marcaDe(k))}" autocomplete="off" data-linea="${k}" data-campo-l="marca"></label></div>
      <div class="fila envuelve">${btn('Listo', { tam: 'chico', v: 'pri', attrs: `data-cerrar-linea="${k}"` })}${btn('Igual que los demás', { tam: 'chico', attrs: `data-igual="${k}"` })}<span class="t-chico c2 solo-ancho">Esc cierra sin perder lo escrito.</span></div></div>` : '';
  return `<li class="fm ${ch ? 'con-choque' : ''} ${ab ? 'abierta' : ''}"><div class="fm-fila ${o.firma ? 'sin-prov' : ''} ${o.editable ? 'con-lapiz' : ''}">
    <span class="fm-cod" title="${esc(E(k).n)}"><span class="vh">${esc(E(k).n)}, </span>${cod}${pctDe(k) < 100 ? `<span class="fm-parte">${pctDe(k)} %</span>` : ''}</span>
    <span class="fm-datos"><span class="fm-fechas">${fechas}${marcaCel}</span><span class="fm-prov ${provComun ? 'comun-cel' : ''}" title="${esc(o.firma ? m : p)}">${quien}</span></span><span class="fm-valor num">${valorCorto(k)}</span>
    ${o.editable ? btn(`Cambiar ${cod}`, { solo: true, ic: 'lapiz', tam: 'chico', v: 'fantasma', attrs: `data-propio="${k}" aria-expanded="${ab}" ${ab ? `aria-controls="ed-${k}"` : ''}` }) : ''}</div>
    ${ch ? `<p class="fm-choque" id="ch-${k}">${ic('error')}${ch}</p>` : ''}${editor}</li>`;
}
function lineasContrato(editable) {
  if (!V.esp.length) return '';
  const hayPropio = V.esp.some(k => distinto(k).length), largo = V.esp.length > 6;
  return `<section class="grupo fm-lista" aria-labelledby="fm-tit"><div class="grupo-cab"><span id="fm-tit">${plural(V.esp.length, 'mueble', 'muebles')}${largo ? '<span class="fm-desliza"> · desliza para ver todos</span>' : ''}</span>${hayPropio ? '<span class="fm-ley">En negrita, lo propio de cada uno</span>' : ''}<span>${colValor()}</span></div>
    <ul class="${largo ? 'desliza' : ''}" ${largo ? `tabindex="0" aria-label="${plural(V.esp.length, 'mueble', 'muebles')}; la lista se desplaza"` : ''}>${V.esp.map(k => filaM(k, { editable })).join('')}</ul></section>`;
}
/* En la firma: un grupo por proveedor, con una fila por mueble y lo que suma ese proveedor */
function lineasFirma() {
  const grupos = [...new Set(V.esp.map(k => provDe(k).trim()))];
  return grupos.map((p, i) => { const ks = V.esp.filter(k => provDe(k).trim() === p);
    const suma = V.valor === 'mensual' ? `${$$(ks.reduce((a, k) => a + mensualL(k), 0))} al mes` : V.valor === 'total' ? `${$$(ks.reduce((a, k) => a + totalL(k), 0))} en total` : `el ${String(V.pv).replace('.', ',')} % de sus ventas`;
    return `<section class="grupo fm-lista" aria-labelledby="fg-${i}"><div class="grupo-cab"><span id="fg-${i}">${p ? esc(p) : 'Sin proveedor'} <span class="fm-firma">firma ${plural(ks.length, 'mueble', 'muebles')}</span></span><span class="num">${suma}</span></div>
      <ul>${ks.map(k => filaM(k, { firma: true })).join('')}</ul></section>`; }).join('');
}
function cerrarVenta(tipo) {
  if (V.ap) { const L = (V.apIds || [V.ap]).map(id => SD.con.find(x => x.id === id)), c = L[0]; V.hecho = { tipo: 'firmado', antes: Object.assign({}, c), ids: [] }; L.forEach(x => { delete x.apartado; }); HECHO[SD.id + ':v'].unshift({ id: 'hv' + Date.now(), t: `Firmaste el contrato de ${L.length > 1 ? plural(L.length, 'mueble', 'muebles') : 'la ' + E(c.k).n} con ${PROV[c.p]}`, hora: 'ahora', venta: 1 }); return; }
  const clave = nombre => { let p = Object.keys(PROV).find(x => PROV[x] === nombre.trim()); if (!p) { p = 'n' + Object.keys(PROV).length; PROV[p] = nombre.trim(); PCOLOR[p] = 2; } return p; };
  const m = V.valor === 'ventas' ? 0 : V.valor === 'total' ? totalV() / meses(V.d, V.h) : mensual();
  const g = V.esp.length > 1 ? 'K' + Date.now() : undefined, base_ = mensualBase() || 1;
  const ids = V.esp.map((k, i) => { const id = 'n' + Date.now() + i; SD.con.push({ id, g, k, p: clave(provDe(k)), marca: marcaDe(k) || undefined, d: dDe(k), h: hDe(k), m: m * (tarifa(k) * pctDe(k) / 100) / base_, pct: pctDe(k) < 100 ? pctDe(k) : undefined, ubicacion: V.parteModo && V.parteSel.length ? { modo: V.parteModo, sel: V.parteSel.slice() } : undefined, apartado: tipo === 'apartado' || undefined, hecho: HOY, suelta: masDias(HOY, 7) });
    if (tipo === 'firmado') SD.mon.push({ id: 'mn' + id, k, c: id, e: 'dibujo' }); return id; });
  V.hecho = { tipo, ids, mon: tipo === 'firmado' ? 'mn' + ids[0] : '' };
  HECHO[SD.id + ':v'].unshift({ id: 'hv' + Date.now(), t: `${tipo === 'apartado' ? 'Apartaste' : 'Vendiste'} ${nomVenta()} a ${proveedores().join(' y ')}`, hora: 'ahora', venta: 1 });
}
function deshacerVenta() {
  if (!V.hecho) return;
  if (V.hecho.antes) Object.assign(SD.con.find(x => x.id === V.hecho.antes.id), V.hecho.antes);
  V.hecho.ids.forEach(id => { const i = SD.con.findIndex(c => c.id === id); if (i >= 0) SD.con.splice(i, 1); const j = SD.mon.findIndex(m => m.c === id); if (j >= 0) SD.mon.splice(j, 1); });
  const L = HECHO[SD.id + ':v'], h = L.findIndex(x => x.venta); if (h >= 0) L.splice(h, 1);
  V.hecho = null; aviso('Deshiciste la venta: el espacio volvió a quedar libre.');
}

/* ── El visor 3D limpio (lo ve el proveedor) ─────────────────────────── */
let TOMA = 'tres';
function datosVisor(clave) {
  let prov, ks, parte, d, h;
  if (clave === 'galletas') { const c = SD.con.find(x => x.id === 'c1'); prov = PROV.galletas; ks = [c.k]; parte = c.pct; d = c.d; h = c.h; }
  else if (clave.startsWith('esp-')) { const k = clave.slice(4); ks = [k]; const s = estado(k); prov = s.e === 'vendido' || s.e === 'apartado' ? PROV[s.c.p] : null; d = s.c ? s.c.d : HOY; h = s.c ? s.c.h : null; }
  else { if (V.sede !== SD.id || !V.esp.length) { V = nuevo(); V.esp = ['GON-03-A']; V.prov = PROV.bebidas; } const solo = clave.startsWith('borrador:') ? clave.slice(9) : null; ks = solo ? V.esp.filter(k => provDe(k).trim() === solo) : V.esp; prov = solo || (proveedores().length === 1 ? proveedores()[0] : null); parte = ks.length === 1 && pctDe(ks[0]) < 100 ? pctDe(ks[0]) : null; d = ks.map(dDe).sort()[0]; h = ks.map(hDe).sort().at(-1); }
  return { prov, ks, parte, d, h, nom: ks.length > 1 ? plural(ks.length, 'espacio', 'espacios') + ': ' + ks.map(k => E(k).n).join(', ') : (parte ? `El ${parte} % de la ` : '') + E(ks[0]).n };
}
function visorHTML(clave, o = {}) {
  const D = datosVisor(clave);
  return `<div class="visor-cab"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><div class="crece"><p class="t-chico">${ORG}, ${esc(SD.n)}</p><${o.h1 ? 'h1' : 'h2'} tabindex="-1" class="t-titulo">${D.prov ? esc(D.prov) + ': tu espacio' : 'Este espacio'}</${o.h1 ? 'h1' : 'h2'}></div>
    <div class="visor-dato"><b>${esc(D.nom)}</b><p class="c2 t-chico">${D.h ? `del ${f(D.d)} al ${f(D.h)}` : 'libre desde hoy'}</p></div>${o.acc || ''}</div>
   <div class="visor-escena" data-escena="${clave}"></div>
   <div class="visor-tomas" role="group" aria-label="Tomas">${[['frente', 'De frente'], ['tres', 'Tres cuartos'], ['cerca', 'De cerca']].map(([k, t]) => `<button type="button" aria-pressed="${TOMA === k}" data-toma="${k}">${t}</button>`).join('')}</div>${visorHerr(clave)}`;
}
