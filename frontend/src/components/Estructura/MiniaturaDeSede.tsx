import { useId, useMemo } from "react";
import type { UnifiedFixture } from "../../types/fixtures";
import { footprint2D, isDoubleGondola, isRentable } from "../../types/fixtures";
import {
  ALTURA, VISTA_INICIAL, ejes, esquinasDelLado, ladosVisibles, ordenDePintado, proyectar, type Huella,
} from "../../utils/camaraPlano";
import type { EstadoDeCara } from "../../utils/resumenDeSede";

/**
 * La miniatura de una sede en «Tus sedes» (dibujo aprobado: `png/01-inicio.png`):
 * el plano isométrico de la sede en pequeño, SÓLO con los muebles que se
 * venden, sin rótulos, con la forma y el color de cada estado de hoy (tokens.md:
 * libre relleno liso; vendido trama diagonal; apartado contorno discontinuo;
 * vendido en parte relleno a medias). La vista es la misma con la que abre el
 * plano de Vender e Indicadores (`VISTA_INICIAL`, la cámara de
 * `utils/camaraPlano.ts`, con su orden de pintado). Una góndola doble se parte
 * en sus dos caras, como allá. No dice nombres ni plata: la puede ver quien
 * monta.
 */
export default function MiniaturaDeSede({ muebles, porCara }: {
  muebles: readonly UnifiedFixture[];
  /** El estado de cada cara (`${id}-${A|B}`), de la cuenta de la sede. */
  porCara: Record<string, EstadoDeCara>;
}) {
  const trama = `dn-trama-${useId().replace(/:/g, "")}`;
  const dibujo = useMemo(() => {
    const e = ejes(VISTA_INICIAL);
    const piezas: { caja: Huella; clave: string; largoX: boolean }[] = [];
    for (const f of muebles) {
      if (!isRentable(f)) continue;
      const fp = footprint2D(f);
      const x0 = f.cx - fp.w / 2, x1 = f.cx + fp.w / 2, z0 = f.cz - fp.d / 2, z1 = f.cz + fp.d / 2;
      const h = Math.max(f.h || 1, 0.4) * ALTURA;
      const largoX = fp.w >= fp.d;
      if (isDoubleGondola(f)) {
        // Como el plano de Vender: más ancho que hondo, el corte va por Z y la
        // mitad de +z es la B; si no, por X y la B queda del lado de +x.
        if (largoX) {
          const zm = (z0 + z1) / 2;
          piezas.push({ caja: { x0, x1, z0, z1: zm, h }, clave: `${f.id}-A`, largoX });
          piezas.push({ caja: { x0, x1, z0: zm, z1, h }, clave: `${f.id}-B`, largoX });
        } else {
          const xm = (x0 + x1) / 2;
          piezas.push({ caja: { x0, x1: xm, z0, z1, h }, clave: `${f.id}-A`, largoX });
          piezas.push({ caja: { x0: xm, x1, z0, z1, h }, clave: `${f.id}-B`, largoX });
        }
      } else {
        piezas.push({ caja: { x0, x1, z0, z1, h }, clave: `${f.id}-A`, largoX });
      }
    }
    if (piezas.length === 0) return null;
    const gx0 = Math.min(...piezas.map((p) => p.caja.x0)) - 1, gx1 = Math.max(...piezas.map((p) => p.caja.x1)) + 1;
    const gz0 = Math.min(...piezas.map((p) => p.caja.z0)) - 1, gz1 = Math.max(...piezas.map((p) => p.caja.z1)) + 1;
    const P = (x: number, y: number, z: number) => proyectar(e, x, y, z);
    const piso = [P(gx0, 0, gz0), P(gx1, 0, gz0), P(gx1, 0, gz1), P(gx0, 0, gz1)];
    const todos = [...piso, ...piezas.flatMap(({ caja: c }) => [c.x0, c.x1].flatMap((x) => [c.z0, c.z1].flatMap((z) => [P(x, 0, z), P(x, c.h, z)])))];
    const minX = Math.min(...todos.map((q) => q[0])), maxX = Math.max(...todos.map((q) => q[0]));
    const minY = Math.min(...todos.map((q) => q[1])), maxY = Math.max(...todos.map((q) => q[1]));
    const ancho = maxX - minX || 1;
    // A 280 px de ancho, con 6 de aire (la miniatura del dibujo).
    const k = 268 / ancho;
    const a = (q: [number, number]) => `${((q[0] - minX) * k + 6).toFixed(1)},${((q[1] - minY) * k + 6).toFixed(1)}`;
    const pts = (qs: [number, number][]) => qs.map(a).join(" ");
    const lados = ladosVisibles(e);
    const orden = ordenDePintado(piezas.map((p) => p.caja), e);
    const prismas = orden.map((i) => {
      const { caja, clave, largoX } = piezas[i];
      const estado = porCara[clave] ?? "libre";
      const tapa: [number, number][] = [P(caja.x0, caja.h, caja.z0), P(caja.x1, caja.h, caja.z0), P(caja.x1, caja.h, caja.z1), P(caja.x0, caja.h, caja.z1)];
      // Vendido en parte: la mitad de la tapa llena, a lo largo del mueble.
      const relleno: [number, number][] | null = estado !== "parte" ? null : largoX
        ? (() => { const xm = (caja.x0 + caja.x1) / 2; return [P(caja.x0, caja.h, caja.z0), P(xm, caja.h, caja.z0), P(xm, caja.h, caja.z1), P(caja.x0, caja.h, caja.z1)]; })()
        : (() => { const zm = (caja.z0 + caja.z1) / 2; return [P(caja.x0, caja.h, caja.z0), P(caja.x1, caja.h, caja.z0), P(caja.x1, caja.h, zm), P(caja.x0, caja.h, zm)]; })();
      return {
        clave, estado,
        lados: lados.map((l) => pts(esquinasDelLado(e, caja, l))),
        tapa: pts(tapa),
        relleno: relleno ? pts(relleno) : null,
      };
    });
    return { w: 280, h: Math.round((maxY - minY) * k + 12), piso: pts(piso), prismas };
  }, [muebles, porCara]);

  if (!dibujo) return null;
  return (
    <svg viewBox={`0 0 ${dibujo.w} ${dibujo.h}`} aria-hidden="true" focusable="false" data-miniatura>
      <defs>
        <pattern id={trama} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect className="dn-trama-fondo" width="6" height="6" />
          <rect className="dn-trama-raya" width="2.5" height="6" />
        </pattern>
      </defs>
      <polygon className="dn-iso-piso" points={dibujo.piso} />
      {dibujo.prismas.map((p) => (
        <g key={p.clave} className={`dn-pz-${p.estado}`} data-cara={p.clave} data-estado={p.estado}>
          {p.lados.map((l, i) => <polygon key={i} className="lado" points={l} />)}
          <polygon className="tapa" points={p.tapa} style={p.estado === "vendido" ? { fill: `url(#${trama})` } : undefined} />
          {p.relleno && <polygon className="relleno" points={p.relleno} />}
        </g>
      ))}
    </svg>
  );
}
