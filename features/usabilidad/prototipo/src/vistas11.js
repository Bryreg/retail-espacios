/* =====================================================================
   23. RONDA 18: «Hecho hoy» muestra las 5 últimas acciones y «Ver todo (N)» abre el resto de lo de hoy (pedido del dueño, 23 dic 2026).
   Abierto, sale todo lo de hoy y «Ver menos» lo vuelve a cerrar; el foco se queda en ese enlace. La dirección lo guarda: `?hecho=todo`.
   Las reglas siguen: «Deshacer» solo en lo que no avisa y durante 10 minutos, «No se deshace», «Ya no se puede deshacer» y quién lo hizo.
   La sede EJEMPLO tiene hoy 9 acciones en el Panel de ventas.
   ===================================================================== */
const HECHO_VISIBLES = 5;
(() => { const L = HECHO['ejemplo:v'], Y = 'Dueña (ejemplo)', A = 'Andrés (ejemplo)';
  L.unshift(
    { id: 'h18a', t: 'Descartaste el aviso de Marta (ejemplo) sobre la Góndola 3 · lado A', t3: 'descartó el aviso de Marta (ejemplo) sobre la Góndola 3 · lado A', quien: Y, hora: 'hace 3 minutos' },
    { id: 'h18b', t: 'Subiste una foto vieja a la Punta de góndola 1', t3: 'subió una foto vieja a la Punta de góndola 1', quien: A, hora: '10:35 a. m.', vencido: true },
    { id: 'h18c', t: 'Reenviaste el contrato de la Punta de góndola 3 a Aseo (ejemplo)', t3: 'reenvió el contrato de la Punta de góndola 3 a Aseo (ejemplo)', quien: A, hora: '10:20 a. m.', fin: 1 },
    { id: 'h18d', t: 'Aprobaste la foto de la Góndola 1 · lado B, Aseo (ejemplo)', t3: 'aprobó la foto de la Góndola 1 · lado B, Aseo (ejemplo)', quien: Y, hora: '9:48 a. m.', vencido: true },
    { id: 'h18e', t: 'Soltaste el apartado de la Góndola 3 · lado B, de Café (ejemplo)', t3: 'soltó el apartado de la Góndola 3 · lado B, de Café (ejemplo)', quien: A, hora: '9:20 a. m.', vencido: true });
  L.push(
    { id: 'h18f', t: `Subiste el dibujo de la Góndola 2 · lado A: a Marta (ejemplo) le llegó la tarea`, t3: 'subió el dibujo de la Góndola 2 · lado A: a Marta (ejemplo) le llegó la tarea', quien: Y, hora: '7:25 a. m.', fin: 1 },
    { id: 'h18g', t: 'Firmaste el contrato de la Góndola 2 · lado A con Café (ejemplo)', t3: 'firmó el contrato de la Góndola 2 · lado A con Café (ejemplo)', quien: Y, hora: '7:20 a. m.', venta: 1 });
})();
bloqueHecho = (o => function (panel) {
  const L = HECHO[SD.id + ':' + panel], q = leerHash().q, todo = q.get('hecho') === 'todo';
  if (L.length <= HECHO_VISIBLES) return o.apply(this, arguments);
  const guardado = L.slice(), h = (L.splice(todo ? L.length : HECHO_VISIBLES), o.apply(this, arguments)); L.splice(0, L.length, ...guardado);
  const p = new URLSearchParams(q); p.delete('como'); if (todo) p.delete('hecho'); else p.set('hecho', 'todo');
  const url = `${base()}/${panel === 'v' ? 'vender' : 'planogramas'}/panel${p.toString() ? '?' + p : ''}`;
  const filas = h; // el foco se queda en el enlace, que pasa de «Ver todo (N)» a «Ver menos»
  const pie = `<div class="tarjeta-pie" id="hecho-${panel}-pie">${todo ? `<span class="t-chico c2">Todo lo de hoy: ${plural(L.length, 'acción', 'acciones')}.</span>${enlace('Ver menos', url, { attrs: `id="hecho-${panel}-mas"` })}`
    : `<span class="t-chico c2">Las ${HECHO_VISIBLES} últimas de ${L.length}.</span>${enlace(`Ver todo (${L.length})`, url, { attrs: `id="hecho-${panel}-mas"` })}`}</div>`;
  return filas.replace(/<\/section>$/, pie + '</section>');
})(bloqueHecho);
