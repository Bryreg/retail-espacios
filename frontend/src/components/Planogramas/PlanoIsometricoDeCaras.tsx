import { useMemo } from "react";
import type { CaraDelPanelApi } from "../../api/panelDePlanogramas";
import { footprint2D, isDoubleGondola, type UnifiedFixture } from "../../types/fixtures";
import {
  ALTURA, VISTA_INICIAL, ejes, esquinasDelLado, ladosVisibles, ordenDePintado, proyectar, type Huella,
} from "../../utils/camaraPlano";
import { entradaDelPlano } from "../../utils/rutaDesdeLaEntrada";

/**
 * El plano isométrico de «Nuevo planograma» (ronda 20, decisión 11: va en las
 * dos opciones; MAPA §4.4). La misma vista con la que abre el plano de Vender
 * (`VISTA_INICIAL`, `utils/camaraPlano.ts`, con su orden de pintado), con lo
 * que lleva planograma marcado: **sin planograma**, contorno punteado; **con
 * planograma**, lleno; la elegida, con su borde fuerte. Lo demás de la tienda,
 * apagado, para ubicarse. Con un tipo elegido, sus caras dicen su código y si
 * ya tienen planograma. «Entrada» y «Cajas», como en el dibujo. Una góndola
 * doble se parte en sus dos caras, como en Vender. Sin plata ni contratos.
 */
export default function PlanoIsometricoDeCaras({ fixtures, caras, delTipo, elegida, onTocar }: {
  fixtures: readonly UnifiedFixture[];
  caras: readonly CaraDelPanelApi[];
  /** Las caras del tipo elegido (se iluminan y llevan rótulo), o null. */
  delTipo: ReadonlySet<string> | null;
  /** La cara elegida (`fixtureId-cara`), o null. */
  elegida: string | null;
  onTocar: (c: CaraDelPanelApi) => void;
}) {
  const dibujo = useMemo(() => {
    const e = ejes(VISTA_INICIAL);
    const porCara = new Map(caras.map((c) => [`${c.fixture_id}-${c.cara}`, c]));
    const lleva = new Set(caras.map((c) => c.fixture_id));
    const piezas: { caja: Huella; clave: string; c: CaraDelPanelApi | null }[] = [];
    for (const f of fixtures) {
      const fp = footprint2D(f);
      const x0 = f.cx - fp.w / 2, x1 = f.cx + fp.w / 2, z0 = f.cz - fp.d / 2, z1 = f.cz + fp.d / 2;
      const h = Math.max(f.h || 1, 0.4) * ALTURA;
      if (lleva.has(f.id) && isDoubleGondola(f)) {
        // Como Vender: más ancho que hondo, el corte va por Z y la B es la de +z.
        if (fp.w >= fp.d) {
          const zm = (z0 + z1) / 2;
          piezas.push({ caja: { x0, x1, z0, z1: zm, h }, clave: `${f.id}-A`, c: porCara.get(`${f.id}-A`) ?? null });
          piezas.push({ caja: { x0, x1, z0: zm, z1, h }, clave: `${f.id}-B`, c: porCara.get(`${f.id}-B`) ?? null });
        } else {
          const xm = (x0 + x1) / 2;
          piezas.push({ caja: { x0, x1: xm, z0, z1, h }, clave: `${f.id}-A`, c: porCara.get(`${f.id}-A`) ?? null });
          piezas.push({ caja: { x0: xm, x1, z0, z1, h }, clave: `${f.id}-B`, c: porCara.get(`${f.id}-B`) ?? null });
        }
      } else {
        piezas.push({ caja: { x0, x1, z0, z1, h }, clave: `${f.id}-A`, c: lleva.has(f.id) ? porCara.get(`${f.id}-A`) ?? null : null });
      }
    }
    if (!piezas.length) return null;
    const gx0 = Math.min(...piezas.map((p) => p.caja.x0)) - 1, gx1 = Math.max(...piezas.map((p) => p.caja.x1)) + 1;
    const gz0 = Math.min(...piezas.map((p) => p.caja.z0)) - 1, gz1 = Math.max(...piezas.map((p) => p.caja.z1)) + 1;
    const P = (x: number, y: number, z: number) => proyectar(e, x, y, z);
    const piso = [P(gx0, 0, gz0), P(gx1, 0, gz0), P(gx1, 0, gz1), P(gx0, 0, gz1)];
    const todos = [...piso, ...piezas.flatMap(({ caja: c }) => [c.x0, c.x1].flatMap((x) => [c.z0, c.z1].flatMap((z) => [P(x, 0, z), P(x, c.h, z)])))];
    const minX = Math.min(...todos.map((q) => q[0])), maxX = Math.max(...todos.map((q) => q[0]));
    const minY = Math.min(...todos.map((q) => q[1])), maxY = Math.max(...todos.map((q) => q[1]));
    const W = 960, aire = 56;
    const k = (W - 2 * aire) / (maxX - minX || 1);
    const sx = (q: [number, number]) => (q[0] - minX) * k + aire, sy = (q: [number, number]) => (q[1] - minY) * k + aire;
    const pts = (qs: [number, number][]) => qs.map((q) => `${sx(q).toFixed(1)},${sy(q).toFixed(1)}`).join(" ");
    const H = Math.round((maxY - minY) * k + 2 * aire);
    const lados = ladosVisibles(e);
    const orden = ordenDePintado(piezas.map((p) => p.caja), e);
    const prismas = orden.map((i) => {
      const { caja, clave, c } = piezas[i];
      const tapa: [number, number][] = [P(caja.x0, caja.h, caja.z0), P(caja.x1, caja.h, caja.z0), P(caja.x1, caja.h, caja.z1), P(caja.x0, caja.h, caja.z1)];
      const arriba = P((caja.x0 + caja.x1) / 2, caja.h, (caja.z0 + caja.z1) / 2);
      return { clave, c, lados: lados.map((l) => pts(esquinasDelLado(e, caja, l))), tapa: pts(tapa), ax: sx(arriba), ay: sy(arriba) };
    });
    const cajas = fixtures.filter((f) => f.type === "checkout");
    const rotulos: { x: number; y: number; texto: string }[] = [];
    if (cajas.length) {
      // Encima de las cajas: la entrada queda abajo, en el borde del piso.
      const q = P(cajas.reduce((a, f) => a + f.cx, 0) / cajas.length, Math.max(...cajas.map((f) => (f.h || 1) * ALTURA)), cajas.reduce((a, f) => a + f.cz, 0) / cajas.length);
      rotulos.push({ x: sx(q), y: sy(q) - 10, texto: "Cajas" });
    }
    const ent = entradaDelPlano(fixtures);
    if (ent) { const q = P(ent[0], 0, ent[1]); rotulos.push({ x: sx(q), y: sy(q) + 18, texto: "Entrada" }); }
    return { W, H, piso: pts(piso), prismas, rotulos };
  }, [fixtures, caras]);

  if (!dibujo) return null;
  const clase = (p: { clave: string; c: CaraDelPanelApi | null }) => {
    if (!p.c) return "pg-iso-ctx";
    const iluminada = !delTipo || delTipo.has(p.clave);
    return [
      p.c.etapa === "sin" ? "pg-iso-sin" : "pg-iso-con",
      iluminada ? "" : "pg-iso-apagada",
      elegida === p.clave ? "pg-iso-elegida" : "",
    ].filter(Boolean).join(" ");
  };
  // Los rótulos de las caras del tipo elegido, sin montarse uno sobre otro.
  const puestos: { x: number; y: number }[] = [];
  const rotulosDeCaras = delTipo ? dibujo.prismas.filter((p) => p.c && delTipo.has(p.clave)).map((p) => {
    const c = p.c!;
    const codigo = c.caras === 2 ? `${c.codigo}·${c.cara}` : c.codigo;
    const estado = c.etapa === "sin" ? "Sin planograma" : `Ya tiene, versión ${c.version?.numero ?? 1}`;
    const ancho = Math.max(codigo.length * 7.4, estado.length * 6.1) + 16;
    // Al costado de su cara (la A a la izquierda, la B a la derecha), con su línea.
    const lado = c.cara === "B" ? 1 : -1;
    let x = Math.min(Math.max(p.ax + lado * (ancho / 2 + 28), ancho / 2 + 4), dibujo.W - ancho / 2 - 4), y = p.ay - 40;
    for (let n = 0; n < 6 && puestos.some((q) => Math.abs(q.x - x) < ancho && Math.abs(q.y - y) < 34); n++) y += n % 2 ? -40 * n : 40 * n;
    y = Math.min(Math.max(y, 4), dibujo.H - 36);
    puestos.push({ x, y });
    return { clave: p.clave, codigo, estado, ancho, x, y, ax: p.ax, ay: p.ay };
  }) : [];

  return (
    <svg viewBox={`0 0 ${dibujo.W} ${dibujo.H}`} className="pg-iso" role="img" data-plano-isometrico
      aria-label="El plano de la tienda en isométrico, con las caras que llevan planograma. Elige la cara en la lista de al lado o tocándola aquí.">
      <polygon className="pg-iso-piso" points={dibujo.piso} />
      {dibujo.prismas.map((p) => (
        <g key={p.clave} className={clase(p)} data-cara-iso={p.c ? p.clave : undefined}
          onClick={p.c ? () => onTocar(p.c!) : undefined} style={p.c ? { cursor: "pointer" } : undefined}>
          {p.lados.map((l, i) => <polygon key={i} className="lado" points={l} />)}
          <polygon className="tapa" points={p.tapa} />
        </g>
      ))}
      {dibujo.rotulos.map((r) => (
        <text key={r.texto} x={r.x} y={r.y} textAnchor="middle" className="pg-iso-ref">{r.texto}</text>
      ))}
      {rotulosDeCaras.map((r) => (
        <g key={r.clave} className="pg-iso-rotulo" data-rotulo-de-cara={r.codigo}>
          <line x1={r.ax} y1={r.ay} x2={r.x} y2={r.y + 32} />
          <rect x={r.x - r.ancho / 2} y={r.y} width={r.ancho} height={32} rx={4} />
          <text x={r.x - r.ancho / 2 + 8} y={r.y + 13} className="cod">{r.codigo}</text>
          <text x={r.x - r.ancho / 2 + 8} y={r.y + 26} className="est">{r.estado}</text>
        </g>
      ))}
    </svg>
  );
}
