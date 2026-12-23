/* =====================================================================
   20. RONDA 15: el contrato con varios muebles, lo que faltaba dibujar (decisiones del dueño, 22 y 23 dic 2026).
   - No hay «Deshacer» de una venta: si algo quedó mal, se edita o se termina desde su ficha.
   - «Terminar contrato», a la vista en la barra de la ficha: un mueble, el contrato con un proveedor o toda la venta.
   - Al terminar se avisa por correo: al proveedor, solo lo suyo y sin el motivo; a quien monta, sin plata:
     «Retira la exhibición» si ya estaba armado, «Ya no tienes que armarla» si todavía no, y nada si no le había llegado.
   - Firmar un apartado de varios muebles: se firman juntos.
   - «Valor contratado»: un contrato por % de las ventas suma lo del último corte, o «$ 0 · todavía sin corte» (datos.js).
   ===================================================================== */
const listaY = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a.at(-1) : (a[0] || '');
const laDe = x => 'la ' + esc(E(x.k).n);
const vivosDeLaVenta = c => lineasDe(c).filter(x => etapaV(x) && !x.apartado);
function alcanceDe(c, al) { return al === 'venta' ? vivosDeLaVenta(c) : al === 'contrato' ? lineasProv(c) : [c]; }
/* Qué sabe quien monta de cada mueble: ya armado, mandado a armar, o nada todavía (el aviso espera el dibujo) */
const montaDe = x => { const m = monDe(x); if (m && ['aprobado', 'revisar', 'otra'].includes(m.e)) return 'armado'; if (m && ['armar', 'nosepudo'].includes(m.e)) return 'porarmar'; return 'nada'; };

function opcionesTerminar(c) {
  const prov = lineasProv(c), venta = vivosDeLaVenta(c), provs = [...new Set(venta.map(x => x.p))], L = [];
  if (venta.length > 1) L.push(['linea', `Solo la ${esc(E(c.k).n)} <span class="cod">${c.cod || E(c.k).cod}</span>`]);
  if (prov.length > 1) L.push(['contrato', `El contrato con ${esc(PROV[c.p])}: ${plural(prov.length, 'mueble', 'muebles')}`]);
  if (provs.length > 1) L.push(['venta', `Toda la venta: ${plural(venta.length, 'mueble', 'muebles')} de ${plural(provs.length, 'proveedor', 'proveedores')}`]);
  return L;
}

/* El botón de la barra de la ficha: con un mueble, un botón; con varios, un menú con cada alcance */
function botonTerminar(c, todo, contratos) {
  if (todo.length === 1) return btn('Terminar contrato', { tam: 'chico', ic: 'borrar', attrs: `data-cancelar="${c.id}" data-alcance="linea" aria-haspopup="dialog"` });
  const ops = todo.map(x => [`Solo la ${esc(E(x.k).n)}…`, { attrs: `data-cancelar="${x.id}" data-alcance="linea" aria-haspopup="dialog"` }]);
  contratos.filter(cs => cs.length > 1).forEach(cs => ops.push([`El contrato con ${esc(PROV[cs[0].p])}: ${plural(cs.length, 'mueble', 'muebles')}…`, { attrs: `data-cancelar="${cs[0].id}" data-alcance="contrato" aria-haspopup="dialog"` }]));
  if (contratos.length > 1) ops.push([`Toda la venta: ${plural(todo.length, 'mueble', 'muebles')}…`, { attrs: `data-cancelar="${c.id}" data-alcance="venta" aria-haspopup="dialog"` }]);
  return menuBoton('Terminar contrato', 'borrar', ops);
}

/* Los dos correos, para ver dentro del diálogo («Ver el correo») */
function correoFinProv(p, L) {
  const fila = (k, v) => `<tr><td>${k}</td><td class="medio">${v}</td></tr>`, suyos = L.filter(x => x.p === p);
  return `<p class="t-rotulo c2">Para: ${PROV_CORREO[p]}. Solo su contrato: nada de otros proveedores y sin el motivo.</p><div class="correo"><p class="semi">Tu contrato terminó: ${listaY(suyos.map(x => esc(E(x.k).n)))} en ${esc(SD.n)}</p>
    <table class="tabla tabla-lectura t-chico"><tbody>${fila('Supermercado', esc(ORG))}${fila('Proveedor', esc(PROV[p]))}${suyos.map(x => fila(esc(E(x.k).n), `firmado del ${f(x.d)} al ${f(x.h)}`)).join('')}${fila('Termina', `hoy, ${f(HOY)}`)}</tbody></table>
    <p class="t-chico">Desde hoy ${suyos.length > 1 ? 'esos espacios ya no están' : 'ese espacio ya no está'} a tu nombre. Si tienes una duda sobre lo acordado, responde este correo y le llega a ${esc(ORG)}.</p></div>`;
}
function correoFinMonta(L) {
  const arm = L.filter(x => montaDe(x) === 'armado'), por = L.filter(x => montaDe(x) === 'porarmar');
  const asunto = arm.length && por.length ? `Retira ${plural(arm.length, 'exhibición', 'exhibiciones')} y ya no armes ${plural(por.length, 'espacio', 'espacios')}` : arm.length ? `Retira la exhibición: ${listaY(arm.map(x => esc(E(x.k).n)))}` : `Ya no tienes que armar: ${listaY(por.map(x => esc(E(x.k).n)))}`;
  const filas = arm.map(x => [x, 'Retira la exhibición desde hoy.']).concat(por.map(x => [x, 'Ya no tienes que armarla.']));
  return `<p class="t-rotulo c2">Para: ${esc(SD.monta)} y los responsables de montaje de ${esc(SD.n)}. Sin precios.</p><div class="correo"><p class="semi">${asunto}</p>
    <table class="tabla tabla-lectura t-chico"><thead><tr><th scope="col">Espacio</th><th scope="col">Dónde</th><th scope="col">Qué hacer</th></tr></thead><tbody>${filas.map(([x, q]) => `<tr><td class="medio">${esc(E(x.k).n)}<div class="t-rotulo c2">${esc(PROV[x.p])}</div></td><td>${esc(mueble(E(x.k).m).donde)}</td><td>${q}</td></tr>`).join('')}</tbody></table>
    <p class="t-chico">El contrato terminó hoy, ${f(HOY)}. ${filas.length > 1 ? 'Los enlaces de esas tareas ya no abren.' : 'El enlace de la tarea ya no abre.'}</p></div>`;
}
const verCorreo = html => `<details class="ver-correo"><summary class="enlace">Ver el correo</summary><div class="pila-2 mt-2">${html}</div></details>`;

/* A quién le avisamos: una fila por proveedor y una para quien monta */
function avisosTerminar(L) {
  const provs = [...new Set(L.map(x => x.p))], filas = [];
  provs.forEach(p => { const suyos = L.filter(x => x.p === p);
    filas.push(PROV_CORREO[p]
      ? `<li class="aviso-fin">${ic('correo')}<div class="crece"><p><b class="medio">${esc(PROV[p])}</b> <span class="t-chico c2">${PROV_CORREO[p]}</span></p><p class="t-chico c2">«Tu contrato terminó», solo con ${listaY(suyos.map(laDe))}. Sin el motivo.</p>${verCorreo(correoFinProv(p, L))}</div></li>`
      : `<li class="aviso-fin">${ic('alerta')}<div class="crece"><p><b class="medio">${esc(PROV[p])}</b> no tiene correo: avísale tú.</p></div></li>`); });
  if (!SD.monta) return filas.join('');
  const arm = L.filter(x => montaDe(x) === 'armado'), por = L.filter(x => montaDe(x) === 'porarmar'), nada = L.filter(x => montaDe(x) === 'nada');
  if (arm.length || por.length) filas.push(`<li class="aviso-fin">${ic('persona')}<div class="crece"><p><b class="medio">${esc(SD.monta)}</b> <span class="t-chico c2">quien monta · sin precios</span></p>
    ${arm.length ? `<p class="t-chico c2">«Retira la exhibición» de ${listaY(arm.map(laDe))}: ${arm.length > 1 ? 'ya estaban armadas' : 'ya estaba armada'}.</p>` : ''}${por.length ? `<p class="t-chico c2">«Ya no tienes que armarla»: ${listaY(por.map(laDe))}, que todavía no ${por.length > 1 ? 'estaban armadas' : 'estaba armada'}.</p>` : ''}${verCorreo(correoFinMonta(L))}</div></li>`);
  if (nada.length) filas.push(`<li class="aviso-fin">${ic('persona')}<div class="crece"><p class="t-chico c2">A ${esc(SD.monta)} no le llega nada de ${listaY(nada.map(laDe))}: todavía no le había llegado el armado.</p></div></li>`);
  return filas.join('');
}
function avisadosTxt(L) {
  if (SD.practica) return 'En la sede de ejemplo no salió ningún correo.';
  const a = [...new Set(L.map(x => x.p))].filter(p => PROV_CORREO[p]).map(p => PROV[p]);
  if (SD.monta && L.some(x => montaDe(x) !== 'nada')) a.push(SD.monta);
  return a.length ? `Les avisamos por correo a ${listaY(a)}.` : 'No salió ningún correo.';
}

/* El diálogo «¿Terminar…?» */
function dlgTerminar(id, alcance, trig) {
  const c = SD.con.find(x => x.id === id), ops = opcionesTerminar(c);
  const al = ops.some(o => o[0] === alcance) ? alcance : lineasProv(c).length > 1 ? 'contrato' : 'linea', L = alcanceDe(c, al);
  const titulo = al === 'venta' ? '¿Terminar toda la venta?' : al === 'contrato' ? `¿Terminar el contrato con ${esc(PROV[c.p])}?` : `¿Terminar el contrato de la ${esc(E(c.k).n)}?`;
  const radios = ops.length > 1 ? `<fieldset class="pila-2 limpio"><legend class="campo-rot">Qué se termina</legend>${ops.map(([v, t]) => `<label class="casilla"><input type="radio" name="alcance" value="${v}" data-r15-alcance="${id}" ${v === al ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>` : '';
  const muchos = L.length > 1;
  dialogo(titulo, `${radios}
    <div class="alerta alerta-error">${ic('alerta')}<div class="crece">Termina hoy, <span class="semi">${f(HOY)}</span>. ${muchos ? `Los ${L.length} espacios quedan libres` : 'El espacio queda libre'} en Vender y ${muchos ? 'dejan' : 'deja'} de contar en ocupación e ingresos. El dibujo de cómo debe quedar y la foto del armado <span class="semi">se quedan</span>: son la prueba de lo que se acordó y de lo que se armó.</div></div>
    <label class="campo"><span>Motivo (queda en la bitácora; no va en ningún correo)</span><span class="selector"><select class="entrada" id="cancel-motivo"><option>El proveedor desistió</option><option>Se cargó mal: hay que volver a hacerlo</option><option>La tienda necesita el espacio</option><option>Otro motivo</option></select>${ic('abajo')}</span></label>
    <section class="pila-2" aria-labelledby="fin-avisos"><h3 id="fin-avisos" class="t-chico semi">A quién le avisamos por correo</h3><ul class="lineas">${avisosTerminar(L)}</ul>${SD.practica ? `<p class="t-rotulo c2">En la sede de ejemplo no sale ningún correo: es para practicar.</p>` : ''}</section>
    <p class="t-chico c2">No se deshace. Si fue un error, vuelve a venderlo desde Vender.</p>`,
  btn('Dejarlo así', { v: 'fantasma', attrs: 'data-cerrar-capa="1"' }) + btn(al === 'venta' ? 'Sí, terminar toda la venta' : 'Sí, terminar', { v: 'peligro', ic: 'borrar', attrs: `data-cancelar-ok="${id}" data-al="${al}"` }), trig);
}
function terminarOk(id, alD) {
  const c = SD.con.find(x => x.id === id), r = $('input[name="alcance"]:checked'), al = r ? r.value : alD || 'linea';
  const L = alcanceDe(c, al), motivo = ($('#cancel-motivo') || {}).value, quedan = lineasDe(c).filter(x => etapaV(x) && !L.includes(x)), quien = avisadosTxt(L);
  L.forEach(x => { x.cancelado = HOY; x.motivoCancel = motivo; }); cerrarCapaSiDialogo();
  const t = al === 'venta' ? `Terminaste toda la venta: ${plural(L.length, 'mueble quedó libre', 'muebles quedaron libres')}` : al === 'contrato' ? `Terminaste el contrato con ${PROV[c.p]}: ${plural(L.length, 'mueble quedó libre', 'muebles quedaron libres')}` : `Terminaste el contrato de la ${E(c.k).n}: quedó libre`;
  HECHO[SD.id + ':v'].unshift({ id: 'fin' + Date.now(), t: `${t}. ${quien}`, hora: 'ahora', fin: 1 });
  if (quedan.length) irFicha(quedan[0].id); else irA(`${base()}/vender/panel`);
  setTimeout(() => aviso(`${t}. ${quien}`), 30);
}
document.addEventListener('change', ev => {
  const t = ev.target; if (!t.dataset || !t.dataset.r15Alcance) return;
  const trig = typeof DISPARADOR !== 'undefined' ? DISPARADOR.at(-1) : null, v = t.value;
  cerrarCapaSiDialogo(); dlgTerminar(t.dataset.r15Alcance, v, trig);
  setTimeout(() => { const r = document.querySelector(`input[name="alcance"][value="${v}"]`); if (r) r.focus(); }, 60);
});

/* Venta lista, sin «Deshacer»: qué correo salió y dónde se arregla lo que quedó mal */
function listoCorreos(ap) {
  const id = (V.hecho && V.hecho.ids && V.hecho.ids[0]) || V.ap;
  const quien = ap ? 'Al proveedor no le llega ningún correo hasta que lo firmes.' : SD.practica ? 'En la sede de ejemplo no salió ningún correo.' : `Ya le enviamos el resumen a ${listaY(proveedores().map(esc))}.`;
  return `<p class="t-chico c2">${quien} Si algo quedó mal, ${id ? enlace('ábrelo en su ficha', fichaH(id)) : 'ábrelo en su ficha'}: ahí lo editas o lo terminas.</p>`;
}

/* Firmar un apartado de varios muebles: se firman juntos */
const apartadoJunto = c => lineasDe(c).filter(x => x.apartado && x.p === c.p && etapaV(x));
function apartadoVariosHTML(c) {
  const L = apartadoJunto(c); if (L.length < 2) return '';
  return `<div class="alerta">${ic('info')}<div class="crece"><b>Se firman juntos los ${L.length} muebles del apartado:</b> ${listaY(L.map(laDe))}. ¿Uno ya no va? ${enlace('Suéltalo antes desde la ficha', fichaH(c.id))}.</div></div>`;
}
