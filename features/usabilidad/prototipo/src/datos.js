/* =====================================================================
   1. LOS DATOS: un solo objeto con las sedes. Todo número sale de aquí.
   (Viene del prototipo 2; cambian los colores, que ahora son clases.)
   ===================================================================== */
const HOY = '2026-12-16';
const ORG = 'Supermercado Ejemplo';
const TIPO = {
  gondola: { n: 'Góndola, por cara', t: 450000, med: '440 × 90 × 150 cm, 5 entrepaños' },
  punta: { n: 'Punta de góndola', t: 600000, med: '90 × 60 × 150 cm, 5 entrepaños' },
  nevera: { n: 'Nevera de puertas', t: 700000, med: '580 × 65 × 200 cm, 6 puertas' },
  mural: { n: 'Góndola mural', t: 450000, med: '460 × 42 × 180 cm, 6 entrepaños' },
  isla: { n: 'Isla', t: 500000, med: '170 × 65 × 100 cm, 3 niveles' },
};
const PROV = {
  galletas: 'Galletas (ejemplo)', snacks: 'Snacks (ejemplo)', aseo: 'Aseo (ejemplo)', cafe: 'Café (ejemplo)',
  lacteos: 'Lácteos (ejemplo)', dulces: 'Dulces (ejemplo)', bebidas: 'Bebidas del Norte (ejemplo)',
};
/* Color de marca en los dibujos: uno de los 4 de producto, nunca uno de estado */
const PCOLOR = { galletas: 0, snacks: 1, aseo: 2, cafe: 3, lacteos: 1, dulces: 3, bebidas: 0 };
function pasillo(i, x, uso, conPuntas = true) {
  const L = [{ id: 'GON-0' + i, tipo: 'gondola', n: 'Góndola ' + i, x, y: 3.0, w: 0.9, h: 4.4, z: 1.5, lados: ['A', 'B'], uso, donde: 'Pasillo ' + i }];
  if (conPuntas) {
    L.push({ id: 'PUN-0' + (2 * i - 1), tipo: 'punta', n: 'Punta de góndola ' + (2 * i - 1), corto: 'Punta ' + (2 * i - 1), x, y: 2.35, w: 0.9, h: 0.6, z: 1.5, uso, donde: `Cabecera del pasillo ${i}, lado del fondo` });
    L.push({ id: 'PUN-0' + (2 * i), tipo: 'punta', n: 'Punta de góndola ' + (2 * i), corto: 'Punta ' + (2 * i), x, y: 7.45, w: 0.9, h: 0.6, z: 1.5, uso, donde: `Cabecera del pasillo ${i}, lado de las cajas` });
  }
  return L;
}
const prods = (...a) => a.map(([p, pct, ventas, nivel]) => ({ p, pct, ventas, nivel }));
const SEDES = [
  { id: 'ejemplo', n: 'EJEMPLO', practica: true, monta: 'Marta (ejemplo)', W: 14, H: 9.6, foto3d: true,
    muebles: [1, 2, 3, 4].flatMap(i => pasillo(i, 1.0 + (i - 1) * 3.2, 'venta')).concat([
      { id: 'NEV-01', tipo: 'nevera', n: 'Nevera 1', x: 12.9, y: 2.2, w: 0.65, h: 5.8, z: 2.0, uso: 'venta', donde: 'Pared derecha' },
      { id: 'GON-09', tipo: 'gondola', n: 'Góndola 9', x: 3.4, y: 0.5, w: 6.2, h: 0.8, z: 1.5, lados: ['A', 'B'], horiz: true, uso: 'planograma', donde: 'Pared del fondo' },
      { id: 'GON-10', tipo: 'mural', n: 'Góndola mural 10', corto: 'Mural 10', x: 0.12, y: 2.6, w: 0.42, h: 4.6, z: 1.8, uso: 'planograma', donde: 'Pared izquierda' },
      { id: 'NEV-02', tipo: 'nevera', n: 'Nevera 2', x: 10.5, y: 0.45, w: 2.1, h: 0.55, z: 2.0, uso: 'planograma', donde: 'Pared del fondo, a la derecha' },
      { id: 'ISL-01', tipo: 'isla', n: 'Isla de temporada', corto: 'Isla', aMedida: true, x: 5.5, y: 8.35, w: 1.7, h: 0.65, z: 1.0, uso: 'planograma', donde: 'Frente a las cajas' },
      { id: 'NEV-03', tipo: 'nevera', n: 'Nevera 3', x: 0.7, y: 0.45, w: 2.1, h: 0.55, z: 2.0, uso: 'planograma', donde: 'Pared del fondo, a la izquierda' },
      { id: 'GON-11', tipo: 'gondola', n: 'Góndola 11', x: 8.4, y: 8.35, w: 2.0, h: 0.6, z: 1.5, lados: ['A', 'B'], horiz: true, uso: 'planograma', donde: 'Frente a las cajas, a la derecha' },
    ]),
    con: [
      { id: 'c0', k: 'PUN-06', p: 'dulces', d: '2026-06-01', h: '2026-11-30', m: 600000 },
      { id: 'c1', k: 'GON-01-A', cod: 'GON-01·A·PC1', p: 'galletas', pct: 40, d: '2026-07-05', h: '2027-07-04', m: 180000, tramos: [0, 1, 2, 3] },
      { id: 'c2', k: 'GON-01-A', cod: 'GON-01·A·PC2', p: 'snacks', pct: 30, d: '2026-10-14', h: '2027-04-13', m: 135000, tramos: null },
      { id: 'c3', k: 'GON-01-B', p: 'aseo', d: '2026-05-01', h: '2027-04-30', m: 450000 },
      { id: 'c4', g: 'K-07', k: 'GON-02-A', p: 'cafe', d: '2026-12-16', h: '2027-06-15', m: 450000 },
      { id: 'c5', g: 'K-12', k: 'GON-04-A', p: 'lacteos', d: '2026-08-01', h: '2027-07-31', m: 450000 },
      { id: 'c6', k: 'PUN-01', p: 'snacks', d: '2026-10-01', h: '2027-03-31', m: 540000 },
      { id: 'c7', g: 'K-07', k: 'PUN-02', p: 'cafe', d: '2026-11-16', h: '2027-05-15', m: 600000 },
      { id: 'c8', k: 'PUN-03', p: 'aseo', d: '2026-06-30', h: '2026-12-29', m: 600000 },
      { id: 'c9', k: 'PUN-05', p: 'dulces', d: '2026-11-20', h: '2026-12-19', m: 600000 },
      { id: 'c10', g: 'K-12', k: 'PUN-08', p: 'bebidas', d: '2026-07-01', h: '2027-06-30', m: 600000, cobro: { pct: 6, corte: 'mensual' },
        cortes: [{ mes: '2026-10', ventas: 9200000, estado: 'cobrado' }, { mes: '2026-11', ventas: null, erp: 8750000 }] },
      { id: 'c11', k: 'NEV-01', cod: 'NEV-01·PC1', p: 'lacteos', pct: 50, d: '2026-12-01', h: '2027-05-31', m: 350000, tramos: [0, 1, 2, 3, 4] },
      { id: 'c12', k: 'PUN-07', p: 'snacks', d: '2027-01-10', h: '2027-04-09', m: 600000 },
      { id: 'a1', k: 'PUN-04', p: 'galletas', d: '2026-12-16', h: '2027-06-15', m: 600000, apartado: true, hecho: '2026-12-11', suelta: '2026-12-17' },
    ],
    mon: [
      { id: 'm1', c: 'c4', e: 'revisar', hora: '8:12 a. m.' }, { id: 'm2', c: 'c11', e: 'armar', desde: '2026-12-01' } /* ronda 16: lleva 15 días sin armar */,
      { id: 'm3', c: 'c7', e: 'otra', pedida: '2026-12-14', motivo: 'Falta el cartel de arriba' },
      ...['c1', 'c2', 'c3', 'c5', 'c8', 'c9', 'c10'].map((c, i) => ({ id: 'ok' + i, c, e: 'aprobado' })), // ronda 16: c6 vino de la planilla de antes y nunca tuvo foto
    ],
    plan: [
      { k: 'GON-09-A', v: 2, etapa: 'armar', desde: '2026-12-15', sug: true, prods: prods(['Gaseosa cola 1,5 L (ejemplo)', 35, 45, 'ojos'], ['Agua sin gas 600 ml (ejemplo)', 30, 20, 'pecho'], ['Jugo de naranja 1 L (ejemplo)', 20, 20, 'cintura'], ['Té frío 500 ml (ejemplo)', 15, 15, 'piso']) },
      { k: 'GON-09-B', v: 1, etapa: 'revisar', desde: '2026-12-12', hora: '9:40 a. m.', prods: prods(['Papas fritas (ejemplo)', 40, 46, 'ojos'], ['Galletas de soda (ejemplo)', 35, 31, 'pecho'], ['Maní salado (ejemplo)', 25, 23, 'cintura']) },
      { k: 'GON-10', v: 1, etapa: 'borrador', desde: '2026-12-10', prods: prods(['Arroz 1 kg (ejemplo)', 40, 38, 'ojos'], ['Aceite 1 L (ejemplo)', 30, 34, 'pecho'], ['Azúcar 1 kg (ejemplo)', 30, 28, 'cintura']) },
      { k: 'NEV-02', v: 3, etapa: 'bien', desde: '2026-12-12', prods: prods(['Yogur 1 L (ejemplo)', 50, 52, 'ojos'], ['Queso fresco (ejemplo)', 30, 29, 'pecho'], ['Mantequilla (ejemplo)', 20, 19, 'cintura']) },
      { k: 'ISL-01', v: 1, etapa: 'publicado', rige: '2027-01-05', desde: '2026-12-14', prods: prods(['Panetón (ejemplo)', 60, 64, 'ojos'], ['Turrón (ejemplo)', 40, 36, 'pecho']) },
    ],
    /* Los del Panel de planogramas (ronda 11): propuesta, para que el dueño confirme */
    corregirP: [
      { id: 'dp-erp', erp: 1, tipo: 'Producto que el ERP ya no trae', txt: '«Té frío 500 ml (ejemplo)», en la Góndola 9 · lado A: el ERP dejó de mandarlo hace 30 días.', acc: [['Quitarlo del borrador', 'Quitaste el Té frío 500 ml del borrador de la Góndola 9 · lado A'], ['Dejarlo', 'Dejaste el Té frío 500 ml en la Góndola 9 · lado A']] },
      { id: 'dp-desmarcada', tipo: 'Planograma de una cara que ya no lleva planograma', txt: 'NEV-05, Nevera 5: se desmarcó en Diseñar el plano y su planograma sigue publicado.', acc: [['Retirar el planograma', 'Retiraste el planograma de NEV-05'], ['Volver a marcarla', 'href', '#s/ejemplo/diseno']] },
    ],
    avisos: [{ k: 'PUN-06', p: 'dulces' }],
    rinde: [{ p: 'galletas', c: 'c1', vende: 75 }],
    /* Datos que no cuadran (ronda 10, I-11): los mismos casos que hoy salen en Pendientes */
    corregir: [
      { id: 'dc-fantasma', tipo: 'Contrato sin mueble en el plano', txt: 'GON-05·A, Aseo (ejemplo), hasta el 30 jun 2027: la base lo tiene y ningún plano lo dibuja.', acc: [['Ubicarlo en el plano', 'href', '#s/ejemplo/diseno'], ['Cancelar el contrato de la base', 'Cancelaste el contrato de la base de GON-05·A. Le avisamos por correo a Aseo (ejemplo)', 'avisa']] },
      { id: 'dc-plano', tipo: 'Contrato que solo vive en el plano', txt: 'NEV-04, Lácteos (ejemplo), del 1 feb 2026 al 31 ene 2027: el plano lo dibuja y la base no lo tiene.', acc: [['Pasarlo a la base', 'Pasaste a la base el contrato de NEV-04']] },
      { id: 'dc-forma', tipo: 'Contratos cargados antes: ¿el valor es al mes o el total?', txt: '2 contratos de la planilla vieja dicen «$ 1.800.000» sin decir si es al mes o por todo el periodo.', acc: [['Es al mes', 'Marcaste los 2 contratos como valor al mes'], ['Es el total', 'Marcaste los 2 contratos como valor total']] },
      /* Ronda 16: los 7 casos que hoy salen en Pendientes y el dibujo no ubicaba (decisión del dueño, 23 dic 2026).
         Un botón que manda un correo lleva «avisa» (o «avisaMonta», si el correo es para quien monta): queda con «No se deshace». */
      { id: 'dc-termino', r16: 1, tipo: 'Contrato de participación sin término', txt: 'GON-02·B·PC3, Snacks (ejemplo), del 1 oct 2026 al 31 mar 2027: no dice qué % de la cara le toca, así que cuenta como la cara entera hasta que se aclare. Por eso la Góndola 2 · lado B se ve tomada.', acc: [['Ponerle su %…', 'dialogo', 'termino'], ['Es la cara entera', 'Dejaste el contrato GON-02·B·PC3 como la cara entera']] },
      { id: 'dc-ocupado', r16: 1, tipo: 'Ocupado sin contrato', txt: 'GON-03·B, Góndola 3 · lado B: el plano la muestra ocupada y no tiene contrato ni apartado.', acc: [['Registrar su contrato', 'href', '#s/ejemplo/venta/2?e=GON-03-B'], ['Dejarla libre', 'Dejaste libre la Góndola 3 · lado B']] },
      { id: 'dc-amano', r16: 1, tipo: 'Marcado reservado a mano', txt: 'GON-04·B, Góndola 4 · lado B: alguien la marcó «reservada» a mano, sin proveedor ni fecha. Así no se suelta nunca.', acc: [['Apartarla de verdad', 'href', '#s/ejemplo/venta/2?e=GON-04-B'], ['Liberarla', 'Liberaste la Góndola 4 · lado B']] },
      { id: 'dc-sinmueble', r16: 1, tipo: 'Participación sin mueble', txt: 'NEV-03, Nevera 3: en Diseñar el plano ya no se vende por partes (ahora lleva planograma) y tiene 1 participación viva de Lácteos (ejemplo) hasta el 31 mar 2027.', acc: [['Volver a venderla por partes', 'href', '#s/ejemplo/diseno/NEV-03'], ['Terminar lo que queda…', 'dialogo', 'sinmueble']] },
      { id: 'dc-problemas', r16: 1, tipo: 'Distribución con problemas', txt: 'Góndola 1 · lado A: un tramo de Galletas (ejemplo) quedó fuera de la cara cuando se cambió su ancho en Diseñar el plano.', acc: [['Arreglarla en la cara', 'href', '#s/ejemplo/vender/panel/contrato/c1?ver=cara']] },
      { id: 'dc-revisar', r16: 1, tipo: 'Distribución para revisar', txt: 'Nevera 1: el mueble cambió desde que se confirmó cómo se reparte (pasó de 6 a 5 puertas).', acc: [['Revisar la cara', 'href', '#s/ejemplo/vender/panel/contrato/c11?ver=cara'], ['Sigue bien así', 'Confirmaste que la Nevera 1 sigue bien repartida']] },
      { id: 'dc-viejo', r16: 1, tipo: 'Montaje sin reporte', txt: 'Punta de góndola 1, Snacks (ejemplo): vino de la planilla de antes, arrancó el 1 oct 2026 y nadie mandó nunca la foto del armado.', acc: [['Ya estaba armada', 'Marcaste la Punta de góndola 1 como armada, sin foto'], ['Pedirle la foto a Marta (ejemplo)', 'Le pediste a Marta (ejemplo) la foto de la Punta de góndola 1', 'avisaMonta']] },
    ],
  },
  { id: 'centro', n: 'Sede Centro', monta: 'Jorge (ejemplo)', W: 13, H: 9.6,
    muebles: [1, 2, 3].flatMap(i => pasillo(i, 1.0 + (i - 1) * 3.2, 'venta')).concat([
      { id: 'GON-04', tipo: 'gondola', n: 'Góndola 4', x: 10.6, y: 3.0, w: 0.9, h: 4.4, z: 1.5, lados: ['A', 'B'], uso: 'planograma', donde: 'Pasillo 4' },
      { id: 'NEV-01', tipo: 'nevera', n: 'Nevera 1', x: 12.2, y: 2.2, w: 0.6, h: 5.8, z: 2.0, uso: 'venta', donde: 'Pared derecha' },
    ]),
    con: [
      // ronda 15: d1, d8 y d9 son UNA venta de tres muebles a dos proveedores, cada uno con sus fechas (para «Terminar contrato»)
      { id: 'd1', g: 'K-30', k: 'GON-01-A', p: 'bebidas', d: '2026-04-01', h: '2027-03-31', m: 450000 },
      { id: 'd2', k: 'GON-01-B', p: 'lacteos', d: '2026-07-01', h: '2027-06-30', m: 450000 },
      { id: 'd3', k: 'GON-02-B', p: 'snacks', d: '2026-07-01', h: '2026-12-31', m: 450000 },
      { id: 'd4', g: 'K-21', k: 'GON-03-A', p: 'cafe', d: '2026-12-16', h: '2027-03-15', m: 450000, apartado: true, hecho: '2026-12-14', suelta: '2026-12-20' },
      { id: 'd11', g: 'K-21', k: 'PUN-05', p: 'cafe', d: '2026-12-16', h: '2027-03-15', m: 600000, apartado: true, hecho: '2026-12-14', suelta: '2026-12-20' }, // ronda 15: un apartado de dos muebles
      { id: 'd5', k: 'PUN-01', p: 'galletas', d: '2026-09-01', h: '2027-02-28', m: 600000 },
      { id: 'd6', k: 'PUN-02', p: 'cafe', d: '2026-06-11', h: '2026-12-10', m: 600000 },
      { id: 'd7', k: 'PUN-03', p: 'aseo', d: '2026-06-23', h: '2026-12-22', m: 600000 },
      { id: 'd8', g: 'K-30', k: 'PUN-04', p: 'dulces', d: '2026-12-12', h: '2027-05-31', m: 600000 },
      { id: 'd9', g: 'K-30', k: 'PUN-06', p: 'bebidas', d: '2026-12-01', h: '2027-04-30', m: 600000 },
      { id: 'd10', k: 'NEV-01', cod: 'NEV-01·PC1', p: 'lacteos', pct: 60, d: '2026-03-01', h: '2027-08-31', m: 420000, tramos: [0, 1, 2, 3, 4, 5] },
    ],
    mon: [
      { id: 'n1', c: 'd9', e: 'revisar', hora: '10:05 a. m.' }, { id: 'n2', c: 'd8', e: 'nosepudo', desde: '2026-12-12', motivo: 'sin_producto', nota: 'El pedido llega el jueves.' },
      ...['d1', 'd2', 'd3', 'd5', 'd7', 'd10'].map((c, i) => ({ id: 'okc' + i, c, e: 'aprobado' })),
    ],
    plan: [
      { k: 'GON-04-A', v: 2, etapa: 'bien', desde: '2026-12-09', prods: prods(['Detergente 1 kg (ejemplo)', 45, 47, 'ojos'], ['Suavizante 1 L (ejemplo)', 30, 28, 'pecho'], ['Cloro 1 L (ejemplo)', 25, 25, 'cintura']) },
      { k: 'GON-04-B', v: 2, etapa: 'corregir', desde: '2026-12-09', pedida: '2026-12-13', motivo: 'Productos fuera de lugar', prods: prods(['Papel higiénico x 12 (ejemplo)', 50, 55, 'ojos'], ['Servilletas (ejemplo)', 25, 22, 'pecho'], ['Toallas de cocina (ejemplo)', 25, 23, 'cintura']) },
    ],
    avisos: [], rinde: [], corregir: [],
  },
  { id: 'norte', n: 'Sede Norte', monta: null, W: 14, H: 9.6, muebles: [], con: [], mon: [], plan: [], avisos: [], rinde: [], corregir: [] },
];
SEDES.forEach(S => {
  S.esp = {};
  S.muebles.forEach(m => {
    if (m.lados) m.lados.forEach(l => { const k = m.id + '-' + l; S.esp[k] = { k, cod: m.id + '·' + l, n: m.n + ' · lado ' + l, corto: m.n + ' · ' + l, tipo: m.tipo, m: m.id, lado: l, uso: m.uso }; });
    else S.esp[m.id] = { k: m.id, cod: m.id, n: m.n, corto: m.corto || m.n, tipo: m.tipo, m: m.id, uso: m.uso };
  });
  S.mon.forEach(x => { x.k = S.con.find(c => c.id === x.c).k; });
});
const VENTAS_GALLETAS = {
  periodo: 'del 16 nov 2026 al 13 dic 2026 (4 semanas)',
  productos: [['Galletas de avena (ejemplo)', 2880000, 720], ['Galletas de chocolate (ejemplo)', 2400000, 600], ['Galletas saladas (ejemplo)', 1200000, 300]],
  evol: [['Año anterior', 'del 5 jul 2025 al 13 dic 2025', 170000], ['Antes del espacio', 'del 24 ene 2026 al 4 jul 2026', 180000], ['Con el espacio', 'del 5 jul 2026 al 13 dic 2026', 225000]],
};
const SUG_G9 = [
  { p: 'Gaseosa cola 1,5 L (ejemplo)', hoy: 35, sug: 35, porque: 'Vende el 30 % de las unidades y el 45 % de los pesos; queda en el máximo.' },
  { p: 'Agua sin gas 600 ml (ejemplo)', hoy: 30, sug: 28.8, porque: 'Vende el 40 % de las unidades y el 20 % de los pesos.' },
  { p: 'Jugo de naranja 1 L (ejemplo)', hoy: 20, sug: 14.4, porque: 'Vende el 10 % de las unidades y el 20 % de los pesos.' },
  { p: 'Té frío 500 ml (ejemplo)', hoy: 15, sug: 16.8, porque: 'Vende el 20 % de las unidades y el 15 % de los pesos.' },
  { p: 'Reserva para productos nuevos', hoy: 0, sug: 5, porque: 'Para un producto que llegue sin ventas todavía.', res: true },
];
const CAMINO = {
  'ejemplo:NEV-01': { txt: 'Entra y sigue derecho por el pasillo de las cajas hasta el fondo a la derecha: es la nevera larga contra la pared.', pts: [[0.9, 9.4], [0.9, 9.1], [12.4, 9.1], [12.4, 5.0]] },
  'ejemplo:PUN-02': { txt: 'Entrando, el primer pasillo a la izquierda: la punta de la Góndola 1 que mira a las cajas.', pts: [[0.9, 9.4], [0.9, 8.4], [1.45, 8.4], [1.45, 8.1]] },
  'ejemplo:GON-09-A': { txt: 'Al fondo de la tienda, contra la pared de atrás: la góndola larga. El lado que mira hacia la tienda.', pts: [[0.9, 9.4], [0.9, 9.1], [2.6, 9.1], [2.6, 1.8], [6.5, 1.8]] },
  'ejemplo:GON-09-B': { txt: 'Al fondo de la tienda: el lado de la góndola larga que mira a la pared.', pts: [[0.9, 9.4], [0.9, 9.1], [2.6, 9.1], [2.6, 0.3], [6.5, 0.3]] },
  'ejemplo:GON-02-A': { txt: 'Entrando, el segundo pasillo: el lado izquierdo de la Góndola 2.', pts: [[0.9, 9.4], [0.9, 9.1], [3.9, 9.1], [3.9, 5.2]] },
};

/* =====================================================================
   2. UTILIDADES
   ===================================================================== */
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DT = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const ISO = t => t.toISOString().slice(0, 10);
const f = s => { const t = DT(s); return t.getUTCDate() + ' ' + MES[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); };
const masDias = (s, n) => { const t = DT(s); t.setUTCDate(t.getUTCDate() + n); return ISO(t); };
const masMeses = (s, n) => { const t = DT(s); t.setUTCMonth(t.getUTCMonth() + n); return ISO(t); };
const fin = (s, n) => masDias(masMeses(s, n), -1);
const dias = (a, b) => Math.round((DT(b) - DT(a)) / 864e5);
const $$ = n => '$\u00a0' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pct = n => String(Math.round(n * 10) / 10).replace('.', ',') + '\u00a0%';
const pp = n => (n > 0 ? '+' : n < 0 ? '−' : '') + String(Math.round(Math.abs(n) * 10) / 10).replace('.', ',') + '\u00a0pp';
const miles = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sinEj = s => s.replace(' (ejemplo)', '');
function meses(d, h) { let n = 0; while (fin(d, n + 1) <= h) n++; const r = dias(masMeses(d, n), h) + 1; return n + r / 30; }
function txtMeses(d, h) { const m = meses(d, h); if (Math.abs(m - Math.round(m)) < 0.01) { const r = Math.round(m); return r + (r === 1 ? ' mes' : ' meses'); } return (dias(d, h) + 1) + ' días'; }
const enDias = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días';
const haceDias = n => n === 0 ? 'hoy' : n === 1 ? 'hace 1 día' : 'hace ' + n + ' días';
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const NOMBRE_EST = { libre: 'Libre', vendido: 'Vendido', apartado: 'Apartado', enparte: 'Vendido en parte', unaparte: 'Libre solo una parte', elegido: 'Elegido' };
const DEF_EST = {
  libre: 'Nadie lo tiene en esas fechas: se puede vender.', vendido: 'Tiene un contrato firmado que cubre esas fechas.',
  apartado: 'Un proveedor lo apartó sin firmar. Si no firma a tiempo, se libera solo.', enparte: 'Se vendió un porcentaje de la cara; el resto se puede vender.',
  unaparte: 'Está libre solo en algunos días de las fechas que elegiste.',
};

/* =====================================================================
   3. LA SEDE ACTIVA Y LAS CUENTAS (todas salen de aquí)
   ===================================================================== */
let SD = SEDES[0];
const sede = id => SEDES.find(s => s.id === id);
const E = k => SD.esp[k];
/* La tarifa de un tipo: la de esta sede si tiene una propia; si no, la general (Configuración › Tarifas) */
const tarifaTipo = t => TARIFA_SEDE[SD.id + ':' + t] || TIPO[t].t;
const tarifa = k => tarifaTipo(E(k).tipo);
const vendibles = () => Object.values(SD.esp).filter(e => e.uso === 'venta');
const carasPlan = () => Object.values(SD.esp).filter(e => e.uso === 'planograma' || (mueble(e.m) && mueble(e.m).plan2));
const mueble = id => SD.muebles.find(m => m.id === id);
/* Lo vivo de un espacio. Lo cancelado no cuenta; al editar un contrato, sus propias líneas no chocan consigo mismas */
function vivos(k, d = HOY, h = HOY) { return SD.con.filter(c => c.k === k && !c.cancelado && !(V && V.edita && V.edita.ids.includes(c.id)) && !(V && V.ap && !V.hecho && (V.apIds || [V.ap]).includes(c.id)) && c.d <= h && c.h >= d && (!c.apartado || c.suelta >= HOY)); }
function estado(k, d = HOY, h = HOY) {
  const cs = vivos(k, d, h);
  if (!cs.length) return { e: 'libre' };
  const part = cs.filter(c => c.pct);
  if (part.length) { const p = part.reduce((a, c) => a + c.pct, 0); if (p < 100) return { e: 'enparte', libre: 100 - p, cs: part }; }
  const cubre = cs.find(c => c.d <= d && c.h >= h);
  if (cubre) return { e: cubre.apartado ? 'apartado' : 'vendido', c: cubre, cs };
  const maxH = cs.reduce((a, c) => c.h > a ? c.h : a, '0');
  if (maxH < h) return { e: 'unaparte', desde: masDias(maxH, 1), cs };
  const minD = cs.reduce((a, c) => c.d < a ? c.d : a, '9');
  return { e: 'unaparte', hasta: masDias(minD, -1), cs };
}
function conteo(d = HOY, h = HOY) { const r = { libre: 0, unaparte: 0, vendido: 0, apartado: 0, enparte: 0 }; vendibles().forEach(e => r[estado(e.k, d, h).e]++); return r; }
function plataHoy() {
  let contratado = 0, apartado = 0, libre = 0;
  vendibles().forEach(e => {
    const s = estado(e.k);
    if (s.e === 'libre') libre += tarifa(e.k);
    if (s.e === 'vendido') contratado += alMesContratado(s.c);
    if (s.e === 'apartado') apartado += s.c.m;
    if (s.e === 'enparte') { contratado += s.cs.reduce((a, c) => a + alMesContratado(c), 0); libre += tarifa(e.k) * s.libre / 100; }
  });
  const porVentas = SD.con.filter(c => c.cobro && etapaV(c) && !c.apartado && c.d <= HOY).map(c => ({ c, corte: ultimoCorte(c) }));
  return { contratado, apartado, libre, total: contratado + apartado + libre, porVentas };
}
/* Ronda 15 (decisión del dueño, 22 dic): un contrato por % de las ventas suma en «Valor contratado» lo de su ÚLTIMO corte
   anotado, no el mínimo; sin corte todavía, $ 0 con la nota «todavía sin corte» (23 dic). `?sincorte=1`, solo del prototipo,
   muestra el contrato de Bebidas como recién vendido, sin cortes. */
const SIN_CORTE_DEMO = () => new URLSearchParams(location.hash.split('?')[1] || '').get('sincorte') === '1';
function ultimoCorte(c) {
  if (!c.cobro || SIN_CORTE_DEMO()) return null;
  const x = (c.cortes || []).filter(k => k.ventas != null).sort((a, b) => a.mes < b.mes ? -1 : 1).at(-1);
  return x ? { mes: x.mes, monto: Math.round(x.ventas * c.cobro.pct / 100) } : null;
}
const alMesContratado = c => c.cobro ? (ultimoCorte(c) ? ultimoCorte(c).monto : 0) : c.m;
function liberaDesde(k, d) { const cs = vivos(k, d, '2099-01-01'); let t = d; cs.sort((a, b) => a.d < b.d ? -1 : 1).forEach(c => { const h = c.apartado ? c.suelta : c.h; if (c.d <= t && h >= t) t = masDias(h, 1); }); return t; }
function proxima(k) { return SD.con.filter(c => c.k === k && c.d > HOY).sort((a, b) => a.d < b.d ? -1 : 1)[0]; }
/* La frase corta del estado, con su fecha: la misma en el plano, la tarjeta y la tabla */
function estadoCorto(k) {
  const s = estado(k);
  if (s.e === 'libre') { const p = proxima(k); return p ? `Libre hasta el ${f(masDias(p.d, -1))}` : 'Libre'; }
  if (s.e === 'vendido') return `Se libera el ${f(masDias(s.c.h, 1))}`;
  if (s.e === 'apartado') return `Apartado hasta el ${f(s.c.suelta)}`;
  return `Queda el ${s.libre} % libre`;
}
// Etapas de una venta (sección 3.6)
const ETAPAS_V = [['apartado', 'Apartado'], ['firmado', 'Firmado'], ['armar', 'Por armar'], ['foto', 'Foto por revisar'], ['vigente', 'Vigente'], ['porvencer', 'Por vencer'], ['vencido', 'Vencido o renovado']];
const NOMBRE_EV = Object.fromEntries(ETAPAS_V);
const monDe = c => SD.mon.find(m => m.c === c.id);
/* Un armado cuenta mientras su contrato siga vivo: lo cancelado no pide foto */
const monVivo = m => { const c = SD.con.find(x => x.id === m.c); return !!(c && etapaV(c)); };
/* Un contrato puede llevar varios muebles: cada línea es un mueble, con su propio armado */
const grupoDe = c => c.g || c.id;
const lineasDe = c => SD.con.filter(x => grupoDe(x) === grupoDe(c));
/* Agrupa por contrato solo las líneas de L: en una vista filtrada, cada fila muestra los muebles de la vista, no los demás */
function agrupar(L) { const m = new Map(); L.forEach(c => { const g = grupoDe(c); if (!m.has(g)) m.set(g, []); m.get(g).push(c); }); return [...m.values()].map(cs => ({ c: cs[0], cs })); }
const nombresDe = cs => cs.length > 1 ? cs.slice(0, -1).map(x => E(x.k).n).join(', ') + ' y ' + E(cs.at(-1).k).n : E(cs[0].k).n;
function etapaV(c) {
  if (c.cancelado) return null;
  if (c.apartado) return c.suelta >= HOY ? 'apartado' : null;
  if (c.h < HOY) return dias(c.h, HOY) <= 30 ? 'vencido' : null;
  if (c.d > HOY) return 'firmado';
  const m = monDe(c);
  if (m && ['armar', 'otra', 'dibujo', 'nosepudo'].includes(m.e)) return 'armar';
  if (m && m.e === 'revisar') return 'foto';
  return dias(HOY, c.h) <= 30 ? 'porvencer' : 'vigente';
}
const ETAPAS_P = [['borrador', 'Borrador'], ['publicado', 'Publicado'], ['armar', 'Por armar en la tienda'], ['nosepudo', 'No se pudo armar'], ['revisar', 'Foto por revisar'], ['bien', 'Armado bien'], ['corregir', 'Hay que corregir']];
const NOMBRE_EP = Object.fromEntries(ETAPAS_P);
const NOMBRE_MT = { revisar: 'Foto por revisar', armar: 'Por armar', otra: 'Otra foto pedida', aprobado: 'Aprobado', dibujo: 'Falta el dibujo', nosepudo: 'No se pudo armar' };
/* Los motivos de «No se pudo», los mismos de la app de hoy (FormularioMontaje.tsx) */
const MOTIVOS_NS = { sin_material: 'El proveedor no entregó el material', sin_producto: 'No llegó el producto', espacio_ocupado: 'El espacio está ocupado por otra cosa', otro: 'Otro motivo' };

/* =====================================================================
   4. LO QUE PIDE ATENCIÓN HOY (F2): los avisos de cada panel, con su botón.
      No se cuentan solos: cada aviso se cuelga de la tarjeta de su mueble o de su cara
      (cuentaV y cuentaP, en vistas2.js); el que no es de uno va aparte, en «También».
   ===================================================================== */
const DONE = new Set();
/* Ronda 16: «Hecho hoy» es de toda la administración de la sede, con quién lo hizo. `t3` es la frase dicha por otro */
const HECHO = { 'ejemplo:v': [{ id: 'h0', t: 'Aprobaste la foto de la Punta de góndola 8, Bebidas del Norte (ejemplo)', t3: 'aprobó la foto de la Punta de góndola 8, Bebidas del Norte (ejemplo)', quien: 'Dueña (ejemplo)', hora: '8:05 a. m.', vencido: true },
    { id: 'h1', t: 'Reenviaste el contrato de la Góndola 1 · lado B a Aseo (ejemplo)', t3: 'reenvió el contrato de la Góndola 1 · lado B a Aseo (ejemplo)', quien: 'Andrés (ejemplo)', hora: '7:52 a. m.', fin: 1 }],
  'ejemplo:p': [{ id: 'hp0', t: 'Marcaste bien armado el planograma de la Nevera 2', t3: 'marcó bien armado el planograma de la Nevera 2', quien: 'Andrés (ejemplo)', hora: '9:41 a. m.', vencido: true }], 'centro:v': [], 'centro:p': [], 'norte:v': [], 'norte:p': [] };
const base = () => '#s/' + SD.id;
function atencionV() {
  const L = [], B = base();
  SD.con.filter(c => c.apartado && c.suelta >= HOY && dias(HOY, c.suelta) <= 3).forEach(c => L.push({ id: 'ap-' + c.id, c: c.id, ks: [c.k], plata: c.m, dias: dias(HOY, c.suelta),
    tit: `El apartado de la ${E(c.k).n} se suelta ${enDias(dias(HOY, c.suelta))}`,
    acc: { t: 'Firmar contrato', h: `${B}/venta/4?ap=${c.id}` } }));
  SD.con.filter(c => !c.apartado && c.d <= HOY && c.h >= HOY && dias(HOY, c.h) <= 30 && dias(c.d, HOY) >= 7).forEach(c => L.push({ id: 'vc-' + c.id, c: c.id, ks: [c.k], plata: c.m, dias: dias(HOY, c.h),
    tit: `La ${E(c.k).n} vence ${enDias(dias(HOY, c.h))}`,
    acc: { t: 'Renovar', h: `${B}/venta/2?e=${c.k}&p=${c.p}&d=${masDias(c.h, 1)}` } }));
  const lib = vendibles().filter(e => estado(e.k).e === 'libre'), par = vendibles().filter(e => estado(e.k).e === 'enparte');
  if (lib.length + par.length) L.push({ id: 'libres', ks: lib.map(e => e.k), plata: plataHoy().libre, dias: dias(HOY, '2026-12-25'),
    tit: `Hay ${plural(lib.length, 'espacio libre', 'espacios libres')}${par.length ? ` y ${par.length} con una parte libre` : ''}`,
    acc: { t: 'Vender uno', h: `${B}/venta/1?solo=1` } });
  SD.mon.filter(m => ['armar', 'otra'].includes(m.e) && monVivo(m)).forEach(m => { const c = SD.con.find(x => x.id === m.c); const n = dias(m.e === 'armar' ? m.desde : m.pedida, HOY);
    L.push({ id: 'mo-' + m.id, c: c.id, ks: [m.k], plata: c.m, dias: Math.max(0, 3 - n),
      tit: m.e === 'armar' ? `La ${E(m.k).n} arrancó ${haceDias(n)} y no tiene foto` : `Pediste otra foto de la ${E(m.k).n} ${haceDias(n)}`,
      acc: { t: 'Recordarle a ' + SD.monta, act: `Le recordaste a ${SD.monta} la foto de la ${E(m.k).n}` } }); });
  SD.mon.filter(m => m.e === 'revisar' && monVivo(m)).forEach(m => { const c = SD.con.find(x => x.id === m.c);
    L.push({ id: 'mr-' + m.id, c: c.id, ks: [m.k], plata: c.m, dias: 0, tit: `Llegó la foto de la ${E(m.k).n}`,
      acc: { t: 'Revisar la foto', h: `${B}/vender/panel?m=${m.id}#armado` } }); });
  SD.avisos.filter(a => estado(a.k).e === 'libre').forEach(a => L.push({ id: 'av-' + a.k, ks: [a.k], plata: tarifa(a.k), dias: 1,
    tit: `${SD.monta} avisa: ${PROV[a.p]} quiere la ${E(a.k).n}`,
    acc: { t: 'Venderla', h: `${B}/venta/2?e=${a.k}&p=${a.p}` } }));
  SD.rinde.forEach(r => { const c = SD.con.find(x => x.id === r.c), s = estado(c.k); if (s.e !== 'enparte') return;
    L.push({ id: 'ri-' + r.p, c: c.id, ks: [c.k], plata: tarifa(c.k) * s.libre / 100, dias: 20,
      tit: `${PROV[r.p]} vende más de lo que ocupa`,
      acc: { t: 'Preparar propuesta', h: `${B}/vender/negociacion/${r.p}` } }); });
  return L.sort((a, b) => b.plata / (b.dias + 1) - a.plata / (a.dias + 1));
}
function atencionP() {
  const L = [], B = base();
  SD.plan.forEach(p => {
    const n = E(p.k).n;
    if (p.etapa === 'revisar') L.push({ id: 'pr-' + p.k, ks: [p.k], u: 0, tit: `Llegó la foto del planograma de la ${n}`, acc: { t: 'Revisar la foto', h: `${B}/planogramas/panel?c=${p.k}#armado` } });
    if (p.etapa === 'armar') L.push({ id: 'pa-' + p.k, ks: [p.k], u: 1, tit: `El planograma de la ${n} lleva ${plural(dias(p.desde, HOY), 'día', 'días')} sin armar`, acc: { t: 'Recordarle a ' + SD.monta, act: `Le recordaste a ${SD.monta} el planograma de la ${n}` } });
    if (p.etapa === 'corregir') L.push({ id: 'pc-' + p.k, ks: [p.k], u: 1, tit: `Hay que corregir el armado de la ${n}`, acc: { t: 'Recordarle a ' + SD.monta, act: `Le recordaste a ${SD.monta} corregir la ${n}` } });
    if (p.sug) L.push({ id: 'ps-' + p.k, ks: [p.k], u: 2, tit: `Las ventas sugieren otro reparto para la ${n}`, acc: { t: 'Revisar la sugerencia', h: `${B}/planogramas/${p.k}/sugerir` } });
    if (p.etapa === 'borrador' && dias(p.desde, HOY) >= 3) L.push({ id: 'pb-' + p.k, ks: [p.k], u: 3, tit: `El borrador de la ${n} lleva ${dias(p.desde, HOY)} días sin publicar`, acc: { t: 'Abrir el borrador', h: `${B}/planogramas/${p.k}` } });
  });
  return L.sort((a, b) => a.u - b.u);
}
/* Las insignias de las pestañas cuentan «Te toca a ti», igual que la primera columna de cada panel */
const pendV = () => cuentaV().tu.length;
const pendP = () => cuentaP().tu.length;
