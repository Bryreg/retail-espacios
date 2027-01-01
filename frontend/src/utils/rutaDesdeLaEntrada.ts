import { footprint2D, type UnifiedFixture } from "../types/fixtures";

/**
 * La ruta desde la entrada hasta un mueble (ronda 20, decisión 11 A; MAPA
 * §7.2): lo que dibuja «Dónde queda» en la tarea de quien monta, con una
 * flecha, y la frase que lo dice en palabras. Quien monta muchas veces no
 * conoce la tienda: el camino desde la puerta es lo que le ahorra preguntar.
 *
 * **La entrada no está en el plano** (no hay dónde marcarla sin tocar la base):
 * se toma en el borde del piso más cercano a las cajas, que es donde entra la
 * gente; sin cajas, abajo a la izquierda del plano (como la dibuja el dibujo).
 * El camino va por los pasillos: una cuadrícula de medio metro sin los muebles
 * (con 15 cm de aire), el más corto con las menos vueltas.
 *
 * Puro: ni React ni el store. Lo prueba `scripts/probar-ronda20.mjs`.
 */

export type Punto = [number, number];

export interface RutaEnElPlano {
  /** Dónde se toma la entrada, en metros del plano. */
  entrada: Punto;
  /** Desde la entrada hasta el frente del mueble, en metros (cx, cz). */
  puntos: Punto[];
  /** «Entra y sigue derecho unos 8 m, gira a la derecha y camina unos 5 m: GON-09, lado A, queda a tu izquierda.» */
  frase: string;
}

interface Rect { x0: number; x1: number; z0: number; z1: number }
const rectDe = (f: UnifiedFixture): Rect => {
  const fp = footprint2D(f);
  return { x0: f.cx - fp.w / 2, x1: f.cx + fp.w / 2, z0: f.cz - fp.d / 2, z1: f.cz + fp.d / 2 };
};
const MARGEN = 1;
const AIRE = 0.15;

/** El piso: lo que ocupan los muebles, con un metro de aire (como el plano chico). */
function pisoDe(fixtures: readonly UnifiedFixture[]): Rect | null {
  if (!fixtures.length) return null;
  const rs = fixtures.map(rectDe);
  return {
    x0: Math.min(...rs.map((r) => r.x0)) - MARGEN, x1: Math.max(...rs.map((r) => r.x1)) + MARGEN,
    z0: Math.min(...rs.map((r) => r.z0)) - MARGEN, z1: Math.max(...rs.map((r) => r.z1)) + MARGEN,
  };
}

/** Dónde se toma la entrada: en el borde del piso más cercano a las cajas; sin
 *  cajas, abajo a la izquierda. */
export function entradaDelPlano(fixtures: readonly UnifiedFixture[]): Punto | null {
  const piso = pisoDe(fixtures);
  if (!piso) return null;
  const cajas = fixtures.filter((f) => f.type === "checkout");
  if (!cajas.length) return [piso.x0 + MARGEN, piso.z1];
  const cx = cajas.reduce((a, f) => a + f.cx, 0) / cajas.length;
  const cz = cajas.reduce((a, f) => a + f.cz, 0) / cajas.length;
  const bordes: [number, Punto][] = [
    [cx - piso.x0, [piso.x0, cz]], [piso.x1 - cx, [piso.x1, cz]],
    [cz - piso.z0, [cx, piso.z0]], [piso.z1 - cz, [cx, piso.z1]],
  ];
  bordes.sort((a, b) => a[0] - b[0]);
  return bordes[0][1];
}

/** Un montículo chico para Dijkstra. */
class Monticulo {
  private c: number[] = [];
  private p: number[] = [];
  get vacio() { return this.c.length === 0; }
  poner(costo: number, v: number) {
    this.c.push(costo); this.p.push(v);
    let i = this.c.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (this.c[j] <= this.c[i]) break;
      [this.c[i], this.c[j]] = [this.c[j], this.c[i]]; [this.p[i], this.p[j]] = [this.p[j], this.p[i]];
      i = j;
    }
  }
  sacar(): [number, number] {
    const top: [number, number] = [this.c[0], this.p[0]];
    const uc = this.c.pop()!, up = this.p.pop()!;
    if (this.c.length) {
      this.c[0] = uc; this.p[0] = up;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1, b = a + 1;
        let m = i;
        if (a < this.c.length && this.c[a] < this.c[m]) m = a;
        if (b < this.c.length && this.c[b] < this.c[m]) m = b;
        if (m === i) break;
        [this.c[i], this.c[m]] = [this.c[m], this.c[i]]; [this.p[i], this.p[m]] = [this.p[m], this.p[i]];
        i = m;
      }
    }
    return top;
  }
}

const DIRS: Punto[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const VUELTA = 3;

const metros = (m: number) => (m < 1.5 ? "1 m" : `unos ${Math.round(m)} m`);

/** La ruta desde la entrada hasta el mueble `code` (y, en una doble, su lado
 *  `cara`). null si no hay plano, no está el mueble o no hay por dónde llegar. */
export function rutaDesdeLaEntrada(fixtures: readonly UnifiedFixture[], code: string, cara?: "A" | "B" | null): RutaEnElPlano | null {
  const c = code.trim().toUpperCase();
  const destino = fixtures.find((f) => (f.code || "").trim().toUpperCase() === c);
  const piso = pisoDe(fixtures);
  const entrada = entradaDelPlano(fixtures);
  if (!destino || !piso || !entrada) return null;

  const ancho = piso.x1 - piso.x0, fondo = piso.z1 - piso.z0;
  const paso = Math.max(0.5, Math.max(ancho, fondo) / 140);
  const nx = Math.max(2, Math.ceil(ancho / paso)), nz = Math.max(2, Math.ceil(fondo / paso));
  const centro = (i: number): Punto => [piso.x0 + ((i % nx) + 0.5) * paso, piso.z0 + (Math.floor(i / nx) + 0.5) * paso];
  const rects = fixtures.map((f) => ({ f, r: rectDe(f) }));
  const libre = new Uint8Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) {
    const [x, z] = centro(i);
    libre[i] = rects.some(({ r }) => x > r.x0 - AIRE && x < r.x1 + AIRE && z > r.z0 - AIRE && z < r.z1 + AIRE) ? 0 : 1;
  }
  // La salida: la celda libre más cercana a la entrada.
  let inicio = -1, mejor = Infinity;
  for (let i = 0; i < nx * nz; i++) {
    if (!libre[i]) continue;
    const [x, z] = centro(i);
    const d = Math.hypot(x - entrada[0], z - entrada[1]);
    if (d < mejor) { mejor = d; inicio = i; }
  }
  if (inicio < 0) return null;

  // La llegada: frente al mueble (en una doble, del lado de su cara).
  const t = rectDe(destino);
  const fp = footprint2D(destino);
  const largoX = fp.w >= fp.d;
  const alLado = (x: number, z: number) => {
    if (!cara) return true;
    if (largoX) return cara === "A" ? z < t.z0 : z > t.z1;
    return cara === "A" ? x < t.x0 : x > t.x1;
  };
  const cerca = (x: number, z: number) => {
    const dx = Math.max(0, t.x0 - x, x - t.x1), dz = Math.max(0, t.z0 - z, z - t.z1);
    return Math.hypot(dx, dz) <= AIRE + paso * 1.6;
  };
  const metas = new Set<number>();
  for (let i = 0; i < nx * nz; i++) { const [x, z] = centro(i); if (libre[i] && cerca(x, z) && alLado(x, z)) metas.add(i); }
  if (!metas.size) for (let i = 0; i < nx * nz; i++) { const [x, z] = centro(i); if (libre[i] && cerca(x, z)) metas.add(i); }
  if (!metas.size) return null;

  // Dijkstra sobre (celda, hacia dónde va): cada paso cuesta 1 y cada vuelta, 3.
  const N = nx * nz;
  const costo = new Float64Array(N * 5).fill(Infinity);
  const antes = new Int32Array(N * 5).fill(-1);
  const h = new Monticulo();
  const s0 = inicio * 5 + 4;
  costo[s0] = 0; h.poner(0, s0);
  let fin = -1;
  while (!h.vacio) {
    const [k, s] = h.sacar();
    if (k > costo[s]) continue;
    const celda = Math.floor(s / 5), dir = s % 5;
    if (metas.has(celda)) { fin = s; break; }
    const ix = celda % nx, iz = Math.floor(celda / nx);
    for (let d = 0; d < 4; d++) {
      const jx = ix + DIRS[d][0], jz = iz + DIRS[d][1];
      if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
      const j = jz * nx + jx;
      if (!libre[j]) continue;
      const nk = k + 1 + (dir !== 4 && dir !== d ? VUELTA : 0);
      const ns = j * 5 + d;
      if (nk < costo[ns]) { costo[ns] = nk; antes[ns] = s; h.poner(nk, ns); }
    }
  }
  if (fin < 0) return null;
  const celdas: number[] = [];
  for (let s = fin; s >= 0; s = antes[s]) celdas.push(Math.floor(s / 5));
  celdas.reverse();

  // La puerta, frente a la primera celda libre: así el primer tramo entra
  // derecho a la tienda y no arranca con un paso de lado.
  const c0 = centro(celdas[0]);
  const puerta: Punto = Math.abs(entrada[1] - piso.z1) < 1e-6 || Math.abs(entrada[1] - piso.z0) < 1e-6
    ? [c0[0], entrada[1]] : [entrada[0], c0[1]];
  // Los puntos: la entrada, las esquinas y la llegada (sin los del medio de un tramo recto).
  const crudos: Punto[] = [puerta, ...celdas.map(centro)];
  const puntos: Punto[] = [crudos[0]];
  for (let i = 1; i < crudos.length - 1; i++) {
    const [a, b, c2] = [puntos[puntos.length - 1], crudos[i], crudos[i + 1]];
    const cruz = (b[0] - a[0]) * (c2[1] - b[1]) - (b[1] - a[1]) * (c2[0] - b[0]);
    if (Math.abs(cruz) > 1e-9) puntos.push(b);
  }
  puntos.push(crudos[crudos.length - 1]);

  // En palabras: cada tramo con sus metros y cada vuelta a qué lado.
  const tramos = puntos.slice(1).map((p, i) => ({ dx: p[0] - puntos[i][0], dz: p[1] - puntos[i][1] }))
    .map((v) => ({ ...v, largo: Math.hypot(v.dx, v.dz) })).filter((v) => v.largo > 0.05);
  const lado = (a: { dx: number; dz: number }, b: { dx: number; dz: number }) => (a.dx * b.dz - a.dz * b.dx > 0 ? "derecha" : "izquierda");
  const nombre = `${destino.code}${cara ? `, lado ${cara}` : ""}`;
  let frase: string;
  if (!tramos.length) frase = `Entra: ${nombre} queda justo ahí.`;
  else if (tramos.length > 4) frase = `Entra y sigue la línea punteada, unos ${Math.round(tramos.reduce((a, v) => a + v.largo, 0))} m: ahí está ${nombre}.`;
  else {
    const partes = [`Entra y sigue derecho ${metros(tramos[0].largo)}`];
    for (let i = 1; i < tramos.length; i++) partes.push(`gira a la ${lado(tramos[i - 1], tramos[i])} y camina ${metros(tramos[i].largo)}`);
    const ult = tramos[tramos.length - 1], fin2 = puntos[puntos.length - 1];
    const hacia = { dx: destino.cx - fin2[0], dz: destino.cz - fin2[1] };
    const adelante = (ult.dx * hacia.dx + ult.dz * hacia.dz) / (ult.largo * (Math.hypot(hacia.dx, hacia.dz) || 1));
    const donde = adelante > 0.7 ? "al frente" : `a tu ${lado(ult, hacia)}`;
    frase = `${partes.join(", ")}: ${nombre}${cara ? "," : ""} queda ${donde}.`;
  }
  return { entrada: puerta, puntos, frase };
}

/** El lado de la cara que dice el código de la tarea («GON-09·A», «GON-09 · cara B», «GON-09-B»), o null. */
export function caraDeLaTarea(codigo: string): "A" | "B" | null {
  const m = /(?:·|-|\s)\s*(?:cara |lado )?([AB])$/i.exec(codigo.trim());
  return m ? (m[1].toUpperCase() as "A" | "B") : null;
}
