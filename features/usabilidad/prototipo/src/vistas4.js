/* =====================================================================
   13. QUIEN MONTA: en el celular, sin plata, tareas de los dos caminos
   ===================================================================== */
/* enlace: la tarea abierta por el enlace del correo, sin cuenta: sin barra de abajo y sin el nombre de nadie */
function cel(html, nav, enlace) {
  const T = tareas().length, env = enviadas().length;
  const c = `<div class="cel"><header class="cel-top"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><span class="empuja semi">${enlace ? `${ORG}, ${esc(SD.n)}` : esc(SD.n)}</span>${senalCel()}${enlace ? '' : `<span class="avatar" aria-label="${SD.monta}">${SD.monta[0]}</span>`}</header>
   <main id="contenido" class="cel-cuerpo" tabindex="-1">${html}</main>
   ${enlace ? '' : `<nav class="cel-nav" aria-label="Secciones">${[['hoy', 'Hoy', '#monta', 'casa', T], ['enviadas', 'Enviadas', '#monta/enviadas', 'enviar', env], ['avisar', 'Avisar', '#monta/aviso', 'alerta', 0]].map(([k, t, h, i, n]) => `<a href="${h}" ${nav === k ? 'aria-current="page"' : ''}>${ic(i, 20)}<span>${t}${n ? ` (${n})` : ''}</span></a>`).join('')}</nav>`}</div>`;
  return innerWidth < 600 ? c : `<div class="cel-fondo">${c}</div>`;
}
function tareas() {
  const v = SD.mon.filter(m => ['armar', 'otra'].includes(m.e) && monVivo(m)).map(m => { const c = SD.con.find(x => x.id === m.c), otros = lineasDe(c).filter(x => x !== c); return { id: m.id, k: m.k, camino: 'Espacio vendido', quien: PROV[c.p], color: PCOLOR[c.p], nota: m.e === 'otra' ? `Piden otra foto: ${m.motivo.toLowerCase()}` : '', junto: otros.length ? `Es parte de un contrato de ${otros.length + 1} muebles; también va ${otros.map(x => 'la ' + E(x.k).n).join(' y ')}. Cada uno lleva su foto.` : '' }; });
  const p = SD.plan.filter(x => ['armar', 'corregir'].includes(x.etapa)).map(x => ({ id: 'p-' + x.k, k: x.k, camino: 'Planograma', quien: 'Versión ' + x.v, prods: x.prods, nota: x.etapa === 'corregir' ? 'Hay que corregir: ' + x.motivo.toLowerCase() : '' }));
  return v.concat(p);
}
function enviadas() {
  return SD.mon.filter(m => m.e === 'revisar' && monVivo(m)).map(m => ({ k: m.k, t: 'Espacio vendido', hora: m.hora, off: R12.offline.has(m.id) })).concat(SD.plan.filter(p => p.etapa === 'revisar').map(p => ({ k: p.k, t: 'Planograma', hora: p.hora, off: R12.offline.has('p-' + p.k) })));
}
const comoQueda = t => t.prods ? `<div class="tarjeta-cuerpo">${caraPlan(t.prods, { chica: true, sinRot: true })}</div>` : estante(t.color, null, false, t.quien);
function pMonta() {
  const T = tareas();
  return cel(`<div><h1 tabindex="-1">Hoy armas ${plural(T.length, 'cosa', 'cosas')}</h1><p class="c2">${f(HOY)}, en ${esc(SD.n)}</p></div>${senalHoy()}
   ${T.map(t => `<article class="tarea" aria-labelledby="tt-${t.id}"><span class="ins ins-neutro">${t.camino}</span><a class="tarea-tit" id="tt-${t.id}" href="#monta/${t.id}">${esc(E(t.k).n)}${ic('der', 20)}</a><p class="t-chico c2">${esc(t.quien)}${t.nota ? `. <b class="semi" style="color:var(--c-texto)">${esc(t.nota)}</b>` : ''}</p>
     ${t.junto ? `<p class="t-chico c2">${esc(t.junto)}</p>` : ''}
     <p class="t-chico"><b class="semi">Dónde:</b> ${(CAMINO[SD.id + ':' + t.k] || { txt: mueble(E(t.k).m).donde }).txt}</p>
     <a class="tarea-prev" href="#monta/${t.id}" aria-label="Ver grande cómo debe quedar la ${esc(E(t.k).n)}"><div>${comoQueda(t)}</div><span class="t-chico c2">Así debe quedar. Tócalo para verlo grande.</span></a>
     ${btn('Tomar la foto', { href: `#monta/${t.id}/enviada`, v: 'pri', ancho: true, ic: 'camara', tam: 'grande' })}</article>`).join('') || `<div class="tarea">${vacio('hecho', 'Nada por armar hoy', 'Cuando te llegue un armado, aparece aquí.')}</div>`}`, 'hoy');
}
function pMontaEnviadas() {
  const L = enviadas();
  const off = R12.offline.size;
  return cel(`<div><h1 tabindex="-1">Enviadas</h1><p class="c2">Esperan que quien administra las revise.</p></div>${off ? `<div class="alerta">${ic('sinSenal')}<div class="crece"><b>${off === 1 ? '1 foto sin mandar' : off + ' fotos sin mandar'}</b>Guardadas en el teléfono: se mandan al volver la señal.</div></div>` : ''}${L.map(x => `<div class="tarea"><span class="fila envuelve"><span class="ins ins-neutro">${x.t}</span>${x.off ? `<span class="punto punto-urgente t-chico">Sin mandar</span>` : ''}</span><b>${esc(E(x.k).n)}</b><p class="t-chico c2">${x.off ? 'Guardada en el teléfono a las ' + x.hora : 'Enviada hoy a las ' + x.hora}</p></div>`).join('') || `<div class="tarea">${vacio('enviar', 'No hay fotos esperando', '')}</div>`}`, 'enviadas');
}
function pMontaTarea(id, enviada, enlace) {
  const t = tareas().find(x => x.id === id), base_ = enlace ? `#t/${enlace}` : `#monta/${id}`;
  if (enviada) {
    if (id.startsWith('p-')) { const p = SD.plan.find(x => x.k === id.slice(2)); if (p) { p.etapa = 'revisar'; p.hora = '10:32 a. m.'; } } else { const m = SD.mon.find(x => x.id === id); if (m && m.e !== 'revisar') { m.e = 'revisar'; m.hora = '10:32 a. m.'; } }
    if (SIN_SENAL && !enlace) R12.offline.add(id);
    if (SIN_SENAL && !enlace) return cel(`<span class="listo-ic">${ic('sinSenal', 24)}</span><h1 tabindex="-1">Guardada en el teléfono</h1><p class="c2">Se manda sola al volver la señal. Mientras, queda en «Enviadas» como «Sin mandar».</p>${btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}`, 'hoy');
    return cel(`<span class="listo-ic">${ic('ok', 24)}</span><h1 tabindex="-1">Foto enviada</h1><p class="c2">Quien administra la revisa y, si falta algo, te dice qué.</p>${enlace ? '<p class="t-chico c2">Ya puedes cerrar esta página.</p>' : btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}`, 'hoy', enlace);
  }
  if (!t) return pMonta();
  const cam = CAMINO[SD.id + ':' + t.k];
  return cel(`${enlace ? enlaceCab(enlace) : volverA('Volver a Hoy', '#monta')}<div><span class="ins ins-neutro">${t.camino}</span><h1 tabindex="-1" class="mt-2">${esc(E(t.k).n)}</h1><p class="c2">${esc(t.quien)}</p>${t.junto ? `<p class="t-chico c2">${esc(t.junto)}</p>` : ''}</div>
   <section class="pila-2"><h2>Dónde queda</h2><p class="t-chico">${cam ? cam.txt : esc(mueble(E(t.k).m).donde)}</p><div class="tarjeta" data-plano="ruta" data-meta="${t.k}"></div></section>
   <section class="pila-2"><h2>Cómo debe quedar</h2><div class="tarjeta">${t.prods ? `<div class="tarjeta-cuerpo pila-2">${caraPlan(t.prods)}<ol class="pila-2 t-chico">${t.prods.map((p, i) => `<li class="fila"><span class="nro-prod pc-${i % 4}">${i + 1}</span>${esc(p.p)}, ${frentes(p.pct)} frentes por entrepaño</li>`).join('')}</ol></div>` : comoQueda(t)}</div></section>
   ${btn('Tomar la foto', { href: `${base_}/enviada`, v: 'pri', ancho: true, ic: 'camara', tam: 'grande' })}${btn('No se pudo', { href: `${base_}/no-se-pudo`, ancho: true, tam: 'grande' })}`, 'hoy', enlace);
}
function pMontaAviso(ok) {
  const r12 = avisoR12(ok); if (r12) return r12;
  if (ok) return cel(`<span class="listo-ic">${ic('ok', 24)}</span><h1 tabindex="-1">Aviso enviado</h1><p class="c2">Le llegó a quien administra, en su Panel de ventas. Si lo vende, te llega el armado.</p>${btn('Volver a Hoy', { href: '#monta', v: 'pri', ancho: true, tam: 'grande' })}`, 'avisar');
  return cel(`<div><h1 tabindex="-1">Un proveedor quiere un espacio</h1><p class="c2">Tú avisas; vender lo hace quien administra.</p></div>${avisoSelector('')}
   <label class="campo"><span>¿Qué espacio?</span><span class="selector"><select class="entrada" name="espacio">${vendibles().map(e => `<option ${e.k === 'PUN-06' ? 'selected' : ''}>${e.n}</option>`).join('')}</select>${ic('abajo')}</span></label>
   <label class="campo"><span>¿Quién lo quiere?</span><input class="entrada" name="proveedor" value="${PROV.dulces}" autocomplete="off"></label><label class="campo"><span>Nota (opcional)</span><textarea class="entrada" name="nota" rows="3">Lo vio esta mañana en la tienda.</textarea></label>
   ${btn('Enviar el aviso', { href: '#monta/aviso/enviado', v: 'pri', ancho: true, ic: 'enviar', tam: 'grande' })}`, 'avisar');
}
function pNoPuede() {
  if (ROL === 'prov') return `<div class="prov-pagina"><header class="barra"><span class="logo" aria-hidden="true">${LOGO_SVG}</span><span class="barra-org">${ORG}</span></header><main id="contenido" class="pagina" tabindex="-1"><section class="tarjeta">${vacio('tienda', 'Esta parte es del supermercado', 'Con tu enlace ves lo tuyo: tu espacio en 3D y tus ventas en la sede.', btn('Tu espacio en 3D', { href: '#mostrar/ejemplo/galletas', v: 'pri', ic: 'cubo' }) + btn('Tus ventas en la sede', { href: '#lamina/ejemplo/galletas', ic: 'doc' })).replace('<h2>', '<h1 class="t-tarjeta" tabindex="-1">').replace('</h2>', '</h1>')}</section></main></div>`;
  return cel(`<h1 tabindex="-1">Vender lo hace quien administra</h1><p class="c2">Con tu cuenta ves qué armar hoy y dónde. Si un proveedor quiere un espacio, avísale a quien administra.</p>
   ${btn('Avisar a quien administra', { href: '#monta/aviso', v: 'pri', ancho: true, tam: 'grande' })}${btn('Volver a Hoy', { href: '#monta', ancho: true, tam: 'grande' })}`, '');
}
function pMostrarProv(clave) {
  return `<div class="visor pagina-visor">${visorHTML(clave, { h1: true, acc: clave === 'galletas' ? btn('Tus ventas en la sede', { href: `#lamina/${SD.id}/galletas`, ic: 'doc', tam: 'chico' }) : '' })}</div>`;
}

/* =====================================================================
   14. EL MAPA
   ===================================================================== */
const NODOS = {
  inicio: ['Inicio: tus sedes', 'resumen y lo que te toca', '#inicio', 0, 0], config: ['Configuración', 'de todo el supermercado', '#config/tarifas', 0, 1],
  diseno: ['Diseñar el plano', 'solo diseño', '#s/ejemplo/diseno/GON-10', 0, 2], 'diseno-medida': ['Mueble a medida', 'con 3D en vivo', '#s/ejemplo/diseno/nuevo?paso=2', 0, 3], 'diseno-vacio': ['Sede sin plano', 'Sede Norte', '#s/norte/diseno', 0, 4],
  vender: ['Vender espacios', 'por tipo: códigos y Continuar', '#s/ejemplo/vender?tipo=gondola', 1, 0], venta1: ['Venta, paso 1', 'qué y cuándo', '#s/ejemplo/venta/1?nuevo=1', 1, 1], venta2: ['Venta, paso 2', 'total, mensual o % de las ventas', '#s/ejemplo/venta/2?e=GON-03-A&p=bebidas', 1, 2], venta3: ['Venta, paso 3', 'mostrárselo', '#s/ejemplo/venta/3?demo=1', 1, 3], venta4: ['Venta, paso 4', 'cerrar', '#s/ejemplo/venta/4?demo=1', 1, 4],
  mostrar: ['Visor 3D', 'también lo ve el proveedor', '#mostrar/ejemplo/esp-GON-03-A', 2, 0, 1], panelv: ['Panel de ventas', 'tres columnas, contratos, armado', '#s/ejemplo/vender/panel', 2, 1], negociacion: ['Ficha de negociación', 'interna', '#s/ejemplo/vender/negociacion/galletas', 2, 2], lamina: ['Lámina del proveedor', 'también la ve el proveedor', '#lamina/ejemplo/galletas', 2, 3, 1], ventalisto: ['Venta lista', 'qué correo salió', '#s/ejemplo/venta/listo?demo=1', 2, 4],
  plan: ['Planogramas', 'todas las herramientas', '#s/ejemplo/planogramas/GON-09-A', 3, 0], sugerir: ['Sugerir el reparto', 'según ventas', '#s/ejemplo/planogramas/GON-09-A/sugerir', 3, 1], panelp: ['Panel de planogramas', 'tres columnas, caras, armado', '#s/ejemplo/planogramas/panel', 3, 2],
  monta: ['Hoy armas 3 cosas', 'quien monta, en el celular', '#monta', 4, 0], 'monta-tarea': ['Una tarea', 'dónde y cómo', '#monta/m2', 4, 1], 'monta-enviada': ['Foto enviada', '', '#monta/m2/enviada', 4, 2], 'monta-aviso': ['Avisar', 'un proveedor quiere un espacio', '#monta/aviso', 4, 3], 'monta-no': ['Vender lo hace quien administra', 'si abre un enlace de Vender', '#monta/no', 4, 4],
};
const ARISTAS = [
  ['inicio', 'panelv', 'Revisar la foto'], ['inicio', 'vender', 'EJEMPLO › Vender'], ['inicio', 'diseno-vacio', 'Sede Norte'], ['inicio', 'config', 'Configuración'], ['diseno-vacio', 'diseno', 'Empezar copiando'],
  ['diseno', 'diseno-medida', 'Crear un mueble a medida'], ['vender', 'venta2', 'Continuar con el contrato'], ['venta2', 'mostrar', 'Mostrar en 3D'], ['vender', 'plan', 'Planogramas'],
  ['venta1', 'venta2', 'Siguiente'], ['venta2', 'venta3', 'Siguiente'], ['venta3', 'mostrar', 'Pantalla completa'], ['venta3', 'venta4', 'Siguiente: cerrar'], ['venta4', 'ventalisto', 'Firmar contrato'], ['ventalisto', 'panelv', 'Subir el dibujo'],
  ['panelv', 'venta2', 'Renovar'], ['panelv', 'venta1', 'Vender uno'], ['panelv', 'negociacion', 'Preparar propuesta'], ['negociacion', 'lamina', 'Ver la lámina'],
  ['plan', 'sugerir', 'Sugerir el reparto'], ['sugerir', 'plan', 'Pasar al borrador'], ['plan', 'panelp', 'Panel'], ['panelp', 'sugerir', 'Revisar'],
  ['monta', 'monta-tarea', 'La tarea'], ['monta-tarea', 'monta-enviada', 'Tomar la foto'], ['monta', 'monta-aviso', 'Avisar'], ['monta-no', 'monta-aviso', 'Avisar'],
];
function pMapa() {
  const NW = 224, NH = 140 + 52, GX = 288, GY = 232, X = c => 24 + c * GX, Y = r => 40 + r * GY;
  const centro = id => { const n = NODOS[id]; return [X(n[3]) + NW / 2, Y(n[4]) + NH / 2]; };
  const ancho = 24 + 5 * GX, alto = Y(4) + NH + 64;
  let lineas = '', rot = ''; const puestos = [];
  ARISTAS.forEach(([a, b, t]) => {
    const [x1, y1] = centro(a), [x2, y2] = centro(b), na = NODOS[a], nb = NODOS[b];
    const borde = (x, y, tx, ty) => { const dx = tx - x, dy = ty - y; const s = Math.min((NW / 2 + 6) / Math.abs(dx || 1e-9), (NH / 2 + 6) / Math.abs(dy || 1e-9)); return [x + dx * s, y + dy * s]; };
    let [ax, ay] = borde(x1, y1, x2, y2), [bx, by] = borde(x2, y2, x1, y1), cx = (ax + bx) / 2, cy = (ay + by) / 2;
    if (na[3] === nb[3] && Math.abs(na[4] - nb[4]) > 1) { const lado = na[3] === 4 ? -1 : 1; ax = bx = x1 + lado * (NW / 2 + 6); ay = y1 + 30 * Math.sign(y2 - y1); by = y2 - 30 * Math.sign(y2 - y1); cx = ax + lado * 56; cy = (ay + by) / 2; }
    if (na[4] === nb[4] && Math.abs(na[3] - nb[3]) > 1) { ax = x1 + 30 * Math.sign(x2 - x1); bx = x2 - 30 * Math.sign(x2 - x1); ay = by = y1 + NH / 2 + 6; cx = (ax + bx) / 2; cy = ay + 40; }
    lineas += `<path class="mapa-flecha" d="M${ax},${ay} Q${cx},${cy} ${bx},${by}" marker-end="url(#flecha)"/>`;
    const w = anchoTxt(t, 500) + 16, h = 20;
    const pt = s => [(1 - s) * (1 - s) * ax + 2 * (1 - s) * s * cx + s * s * bx, (1 - s) * (1 - s) * ay + 2 * (1 - s) * s * cy + s * s * by];
    let mejor = null; for (const dy of [0, -24, 24, -48, 48]) { for (const s of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) { const [px, py] = pt(s); const r = { x: px - w / 2, y: py + dy - h / 2, w, h }; if (!puestos.some(p => cruza(p, r, 2))) { mejor = r; break; } } if (mejor) break; }
    mejor = mejor || { x: pt(.5)[0] - w / 2, y: pt(.5)[1] - h / 2, w, h }; puestos.push(mejor);
    rot += `<rect class="mapa-rot" x="${mejor.x}" y="${mejor.y}" width="${w}" height="${h}" rx="10"/><text class="mapa-rot-t" x="${mejor.x + w / 2}" y="${mejor.y + 14}" text-anchor="middle">${esc(t)}</text>`;
  });
  const nodos = Object.entries(NODOS).map(([id, n]) => `<a class="mapa-nodo ${n[5] ? 'prov' : ''}" href="${n[2]}${n[2].includes('?') ? '&' : '?'}como=${/^monta($|-)/.test(id) ? 'monta' : 'admin'}" style="left:${X(n[3])}px;top:${Y(n[4])}px;width:${NW}px"><img src="${IMGS.mini(id)}" alt="" width="${NW}" height="140"><div>${n[0]}<small>${n[1] || 'Quien monta'}</small></div></a>`).join('');
  return `<main id="contenido" class="mapa-env" tabindex="-1"><h1 tabindex="-1">RECABRA, prototipo 3: ${Object.keys(NODOS).length} pantallas</h1>
   <p class="c2 t-chico mt-1 lectura">Supermercado › Sede › Camino. Cada caja es una pantalla (tócala para abrirla) y cada flecha dice qué botón lleva de una a otra. Borde grueso: también lo ve el proveedor. En toda pantalla de administración: el logo lleva a Inicio, «Buscar» (Ctrl K), «Ayuda» y «Configuración»; dentro de una sede, las cinco pestañas. Proveedor: «Ver como: Proveedor» abre el visor 3D y la lámina de Galletas (ejemplo), sin nada más.</p>
   <div class="mapa-scroll mt-4" tabindex="0" role="region" aria-label="Mapa de pantallas"><div class="mapa" style="width:${ancho}px;height:${alto - 40}px">
   <div class="mapa-banda" style="left:12px;top:${Y(0) - 28}px;width:${4 * GX - 8}px;height:${Y(4) + NH - Y(0) + 40}px"><span>Administración, escritorio</span></div><div class="mapa-banda" style="left:${X(4) - 12}px;top:${Y(0) - 28}px;width:${NW + 24}px;height:${Y(4) + NH - Y(0) + 40}px"><span>Quien monta, celular</span></div>
   <svg width="${ancho}" height="${alto}" class="mapa-capa" style="z-index:1" aria-hidden="true">${DEFS}${lineas}</svg>${nodos}<svg width="${ancho}" height="${alto}" class="mapa-capa" style="z-index:3" aria-hidden="true">${rot}</svg></div></div></main>`;
}
