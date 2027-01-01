import { useMemo } from "react";
import { footprint2D, isRentable, type UnifiedFixture } from "../../types/fixtures";
import { nombreDeMueble } from "../../utils/nomenclatura";
import { REFERENCIAS } from "../../catalogo/minimapa";
import { nombreVigente } from "../../catalogo/catalogo";
import { centroQueEntra, conPreposicion } from "../../utils/ubicacionEnPalabras";

/**
 * El plano de la tienda visto desde arriba, con UN mueble señalado.
 *
 * No es el editor en chiquito. El mercaderista no viene a editar: viene parado
 * en la entrada con el celular en la mano a resolver una sola pregunta —
 * ¿dónde queda esto?—, así que el mapa dibuja el contexto en gris y gasta todo
 * el color en el destino.
 *
 * Convención de coordenadas (ver types/fixtures.ts): cx/cz son el centro en
 * metros, w es el ancho (eje X), d el fondo (eje Z), y rotY el giro en
 * RADIANES. El plano se dibuja cenital, así que Z va hacia abajo en pantalla.
 */

/** Un mueble que no se alquila igual sirve: son las referencias de la tienda. */
const GRIS_INFRA = "var(--resto-borde)";
const GRIS_OTROS = "var(--resto)";

// Las referencias (cajas, neveras, frutas) viven en `catalogo/minimapa.ts`.

/** Dónde está parado quien camina y hacia dónde mira. */
export interface CamaraEnPlanta {
  /** Posición en metros, misma convención que cx/cz de los muebles. */
  x: number;
  z: number;
  /** Hacia dónde mira, como vector en el plano. No hace falta normalizarlo.
   *  Se pasa el vector y no un ángulo a propósito: el 3D lo saca de
   *  `camera.getWorldDirection()` y así nadie tiene que acertarle a la
   *  convención de Euler de Three.js desde este lado. */
  dirX: number;
  dirZ: number;
}

export interface MiniMapaProps {
  /** Todos los muebles de la sede, no solo el de destino. */
  fixtures: UnifiedFixture[];
  /** Código corto del mueble a señalar (el del layout, no el `SEDE-CODE`).
   *  Sin esto el plano no señala nada, que es lo que quiere la caminata. */
  targetCode?: string;
  /** Dibuja el "usted está aquí" con su cono de visión. */
  camara?: CamaraEnPlanta;
  /** Hace el plano entero elegible por posición, no por mueble: devuelve el
   *  punto en METROS donde se tocó. Es el teletransporte — clic en el plano y
   *  la caminata aterriza ahí. */
  onIrA?: (x: number, z: number) => void;
  /** Ancho del lienzo en px. El alto se calcula según la forma de la tienda. */
  ancho?: number;
  /** Tope de alto. Sube cuando el plano es el instrumento de trabajo y no una
   *  miniatura de referencia. */
  altoMax?: number;
  /** Color de cada mueble que NO es el destino. Devolver null deja el gris.
   *  Sirve para pintar disponibilidad sin que este componente sepa nada de
   *  contratos ni de fechas. */
  colorDe?: (f: UnifiedFixture) => string | null;
  /** Hace el plano elegible: se recibe el código corto del mueble tocado.
   *  Sin esto el mapa es de solo lectura, como en la pantalla del montaje. */
  onElegir?: (codigoCorto: string) => void;
  /** «Cerca» (2026-11-22, el enlace de montaje en el celular): el encuadre se
   *  acerca al destino —unos metros alrededor y la referencia más cercana—,
   *  con los códigos de los muebles de al lado y las referencias en letra que
   *  se lee. Sin esto, la tienda entera: en un celular el rótulo del destino
   *  quedaba de 9,5 px y una punta, de cuatro píxeles. */
  cerca?: boolean;
  /** La ruta desde la entrada (ronda 20, decisión 11 A): los puntos en metros,
   *  desde la entrada hasta el frente del mueble. Se dibuja punteada, con una
   *  flecha al final y «Entrada» donde empieza. */
  ruta?: readonly [number, number][];
}

/** Alto mínimo y máximo del dibujo.
 *
 *  El alto NO es fijo: sale de la forma de la planta. Con un alto fijo, una
 *  tienda larga y angosta —que es la forma normal de un supermercado— se
 *  dibujaba a menos de 5 px por metro, y una punta de góndola de 0,9 × 0,4 m
 *  quedaba de cuatro píxeles. El mapa se veía; no se podía usar. El tope de
 *  arriba existe porque abajo del mapa todavía tienen que caber los dos
 *  botones grandes sin hacer scroll. */
const ALTO_MIN = 125;
const ALTO_MAX = 320;

interface Caja {
  f: UnifiedFixture;
  x: number;
  y: number;
  /** Ya con el giro aplicado, igual que el plano 2D: se intercambian ancho y
   *  fondo en vez de rotar el rectángulo, para que las dos vistas dibujen la
   *  misma huella. */
  w: number;
  h: number;
  destino: boolean;
  color: string;
}

/** Huella vista desde arriba, con el giro aplicado. */
function huellaDe(f: { w: number; d: number; rotY?: number }): { w: number; d: number } {
  return footprint2D(f);
}

/** Describe en palabras dónde queda el mueble, para quien no mire el dibujo.
 *  Devuelve null cuando no hay con qué comparar. */
export function describirUbicacion(
  fixtures: UnifiedFixture[],
  targetCode: string,
): string | null {
  const code = targetCode.trim().toUpperCase();
  const target = fixtures.find((f) => f.code.toUpperCase() === code);
  if (!target) return null;

  // La referencia más cercana que un humano reconozca sin plano, medida de
  // BORDE a borde y no de centro a centro.
  //
  // No es una sutileza: en NAVE la pared de refrigerados está dibujada como UN
  // mueble de 26 metros de ancho. Midiendo al centro, a una punta que está a
  // 3 m de la nevera se le decía "a 8 m", y con esa frase se camina para el
  // lado equivocado. Con datos reales, medir al centro se equivocaba en 11 de
  // los 19 espacios alquilables de esa sede.
  const t = huellaDe(target);
  let mejor: { frase: string; dist: number } | null = null;
  for (const f of fixtures) {
    if (f.id === target.id) continue;
    const ref = REFERENCIAS[f.type];
    if (!ref) continue;
    const o = huellaDe(f);
    const dx = Math.max(0, Math.abs(f.cx - target.cx) - (o.w + t.w) / 2);
    const dz = Math.max(0, Math.abs(f.cz - target.cz) - (o.d + t.d) / 2);
    const dist = Math.hypot(dx, dz);
    if (!mejor || dist < mejor.dist) mejor = { frase: ref.frase, dist };
  }
  if (!mejor) return null;
  // Ahora la distancia es el hueco real entre los dos muebles, así que
  // "pegado" quiere decir pegado.
  if (mejor.dist < 0.6) return `Pegado ${conPreposicion("a", mejor.frase)}`;
  const metros = Math.max(1, Math.round(mejor.dist));
  return `A unos ${metros} m ${conPreposicion("de", mejor.frase)}`;
}

export default function MiniMapa({
  fixtures,
  targetCode,
  camara,
  onIrA,
  ancho = 330,
  altoMax = ALTO_MAX,
  colorDe,
  onElegir,
  cerca = false,
  ruta,
}: MiniMapaProps) {
  const escena = useMemo(() => {
    if (fixtures.length === 0) return null;
    const code = (targetCode ?? "").trim().toUpperCase();

    // Encuadre: todo lo que hay en la sede, más un metro de aire para que
    // nada quede pegado al borde.
    // Cada eje con SU medida, no con la mayor de las dos. Usar max(w, d) para
    // los dos lados parecía la opción segura y en NAVE infla el recinto casi al
    // doble de alto: la pared de refrigerados mide 26 m de ancho, así que
    // aportaba 13 m de margen también hacia arriba y hacia abajo. El plano
    // terminaba dibujado en la mitad del cuadro, con todo más chico de lo
    // necesario justo donde hay que encontrar una punta de 90 cm.
    const M = 1;
    const cajas0 = fixtures.map((f) => {
      const fp = footprint2D(f);
      return { x0: f.cx - fp.w / 2, x1: f.cx + fp.w / 2, z0: f.cz - fp.d / 2, z1: f.cz + fp.d / 2 };
    });
    // Con la ruta, la entrada tiene que entrar en el dibujo con su rótulo.
    const MR = ruta?.length ? M + 0.6 : M;
    let minX = Math.min(...cajas0.map((c) => c.x0)) - MR;
    let maxX = Math.max(...cajas0.map((c) => c.x1)) + MR;
    let minZ = Math.min(...cajas0.map((c) => c.z0)) - MR;
    let maxZ = Math.max(...cajas0.map((c) => c.z1)) + MR;
    const iDestino = fixtures.findIndex((f) => f.code.toUpperCase() === code);
    if (cerca && iDestino >= 0) {
      // Unos metros alrededor del destino y, si está a mano, el pedazo más
      // cercano de la referencia que da la frase («A unos 4 m de las cajas»).
      const t = cajas0[iDestino];
      let x0 = t.x0 - 4, x1 = t.x1 + 4, z0 = t.z0 - 3, z1 = t.z1 + 3;
      let mejor: { x: number; z: number; d: number } | null = null;
      fixtures.forEach((f, i) => {
        if (i === iDestino || !REFERENCIAS[f.type]) return;
        const c = cajas0[i];
        const x = Math.min(Math.max((t.x0 + t.x1) / 2, c.x0), c.x1);
        const z = Math.min(Math.max((t.z0 + t.z1) / 2, c.z0), c.z1);
        const d = Math.hypot(x - (t.x0 + t.x1) / 2, z - (t.z0 + t.z1) / 2);
        if (d <= 12 && (!mejor || d < mejor.d)) mejor = { x, z, d };
      });
      const m = mejor as { x: number; z: number; d: number } | null;
      if (m) { x0 = Math.min(x0, m.x - 1.5); x1 = Math.max(x1, m.x + 1.5); z0 = Math.min(z0, m.z - 1.5); z1 = Math.max(z1, m.z + 1.5); }
      // Ni más grande que la tienda ni fuera de ella.
      minX = Math.max(minX, x0); maxX = Math.min(maxX, x1); minZ = Math.max(minZ, z0); maxZ = Math.min(maxZ, z1);
    }

    const anchoM = Math.max(maxX - minX, 0.1);
    const fondoM = Math.max(maxZ - minZ, 0.1);
    // El lienzo toma la forma de la tienda, dentro de los topes. Así la escala
    // la fija el ancho disponible y no se desperdicia mitad del dibujo en aire.
    const height = Math.round(
      Math.min(altoMax, Math.max(ALTO_MIN, (ancho * fondoM) / anchoM)),
    );
    // Una sola escala para los dos ejes: un plano deformado desorienta más de
    // lo que ayuda.
    const escala = Math.min(ancho / anchoM, height / fondoM);
    const wPx = anchoM * escala;
    const hPx = fondoM * escala;
    // Centrado dentro del lienzo.
    const offX = (ancho - wPx) / 2;
    const offY = (height - hPx) / 2;

    const px = (x: number) => offX + (x - minX) * escala;
    const py = (z: number) => offY + (z - minZ) * escala;

    let destino: Caja | null = null;
    const cajas: Caja[] = fixtures.map((f) => {
      const esDestino = f.code.toUpperCase() === code;
      const fp = footprint2D(f);
      const w = Math.max(fp.w * escala, 3);
      const h = Math.max(fp.d * escala, 3);
      const caja: Caja = {
        f,
        x: px(f.cx) - w / 2,
        y: py(f.cz) - h / 2,
        w,
        h,
        destino: esDestino,
        color: esDestino
          ? "var(--accent)"
          : colorDe?.(f) ?? (isRentable(f) ? GRIS_OTROS : GRIS_INFRA),
      };
      if (esDestino) destino = caja;
      return caja;
    });

    // Etiquetas de referencia: una sola por tipo, sobre el grupo más grande.
    // Repetir "Cajas" cinco veces sobre cinco cajas no orienta, ensucia.
    const etiquetas: { x: number; y: number; texto: string; ancho: number; codigo?: boolean }[] = [];
    // De cerca, la letra es más grande y cada referencia y cada mueble de al
    // lado dice qué es: es lo que se mira para orientarse frente al pasillo.
    const letra = cerca ? 12.5 : 8.5;
    const dentro = (x: number, y: number) => x >= 4 && x <= ancho - 4 && y >= 8 && y <= height - 6;
    if (cerca) {
      for (const c of cajas) {
        if (c.destino) continue;
        const ref = REFERENCIAS[c.f.type];
        // El centro de lo que se ve de la caja (una pared de 26 m entra a medias).
        let x = (Math.max(c.x, 0) + Math.min(c.x + c.w, ancho)) / 2;
        const y = (Math.max(c.y, 0) + Math.min(c.y + c.h, height)) / 2;
        if (!dentro(x, y)) continue;
        const texto = ref ? ref.corto : isRentable(c.f) ? nombreDeMueble(c.f) : null;
        if (!texto) continue;
        const anchoT = texto.length * (ref ? 8.6 : 7.4) + 10;
        // El rótulo va centrado en `x`: de un mueble que asoma apenas por un
        // costado, la mitad quedaba fuera del dibujo («NEVERAS» cortado contra
        // el borde, en el celular). Se corre hacia adentro lo que haga falta.
        x = centroQueEntra(x, anchoT, ancho);
        if (etiquetas.some((e) => Math.abs(e.x - x) < (anchoT + e.ancho) / 2 && Math.abs(e.y - y) < 17)) continue;
        etiquetas.push({ x, y, texto, ancho: anchoT, codigo: !ref });
      }
    }
    for (const [tipo, ref] of Object.entries(cerca ? {} : REFERENCIAS)) {
      const grupo = fixtures.filter((f) => f.type === tipo);
      if (grupo.length === 0) continue;
      const cx = grupo.reduce((a, f) => a + f.cx, 0) / grupo.length;
      const cz = grupo.reduce((a, f) => a + f.cz, 0) / grupo.length;
      const x = px(cx);
      const y = py(cz);
      // Una etiqueta encima de otra no orienta a nadie: en NAVE "CARNES" y
      // "NEVERAS" caían en el mismo lugar y se leían como una sola palabra.
      // Ante choque gana la primera y la segunda no se dibuja: el mapa igual
      // muestra el mueble, y una referencia clara vale más que dos ilegibles.
      // 5 px por letra se quedaba corto: el texto va en negrita, en
      // mayúsculas y con letter-spacing, así que ocupa cerca de 6,5 px por
      // letra a 8,5 px de cuerpo. Con la cuenta vieja "CARNES" y "NEVERAS"
      // pasaban el filtro en NAVE y se dibujaban una encima de la otra igual.
      const ancho = ref.corto.length * 6.5 + 8;
      const choca = etiquetas.some(
        (e) => Math.abs(e.x - x) < (ancho + e.ancho) / 2 && Math.abs(e.y - y) < 13,
      );
      if (choca) continue;
      etiquetas.push({ x, y, texto: ref.corto, ancho });
    }

    // La vuelta de px a metros: la necesita el teletransporte para saber a
    // dónde apuntó el dedo, y el marcador de cámara para ubicarse.
    const mx = (xPx: number) => minX + (xPx - offX) / escala;
    const mz = (yPx: number) => minZ + (yPx - offY) / escala;

    return { cajas, destino: destino as Caja | null, etiquetas, height, px, py, mx, mz, escala, letra };
  }, [fixtures, targetCode, ancho, altoMax, colorDe, cerca, ruta]);

  if (!escena) return null;
  const { cajas, destino, etiquetas, height, px, py, mx, mz, letra } = escena;

  /** Traduce el clic del navegador a metros de la tienda.
   *
   *  Va por getBoundingClientRect y no por e.nativeEvent.offsetX: el SVG se
   *  dibuja con width="100%" y un viewBox fijo, así que el píxel de pantalla y
   *  el del viewBox no son el mismo número salvo que el ancho coincida por
   *  casualidad. */
  const irAlPunto = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onIrA) return;
    const caja = e.currentTarget.getBoundingClientRect();
    if (caja.width === 0 || caja.height === 0) return;
    const xPx = ((e.clientX - caja.left) / caja.width) * ancho;
    const yPx = ((e.clientY - caja.top) / caja.height) * height;
    onIrA(mx(xPx), mz(yPx));
  };

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${ancho} ${height}`}
      style={{
        display: "block",
        borderRadius: "var(--r-md)",
        background: "var(--surface-2)",
        cursor: onIrA ? "crosshair" : undefined,
      }}
      onClick={onIrA ? irAlPunto : undefined}
      role="img"
      aria-label={
        destino
          ? `Plano de la tienda con ${nombreDeMueble(destino.f)} señalado`
          : "Plano de la tienda"
      }
    >
      {/* El resto de la tienda, apagado. Está para dar contexto, no para leerse. */}
      {cajas
        .filter((c) => !c.destino)
        .map((c) => (
          <rect
            key={c.f.id}
            x={c.x}
            y={c.y}
            width={c.w}
            height={c.h}
            rx={1.5}
            fill={c.color}
            opacity={onElegir && colorDe?.(c.f) ? 0.9 : 0.55}
            style={onElegir && colorDe?.(c.f) ? { cursor: "pointer" } : undefined}
            onClick={onElegir && colorDe?.(c.f) ? () => onElegir(c.f.code) : undefined}
          >
            {onElegir && colorDe?.(c.f) && (
              <title>{`${nombreDeMueble(c.f)} · ${nombreVigente(c.f.label ?? "")}`}</title>
            )}
          </rect>
        ))}

      {etiquetas.map((e, i) => (
        <text
          key={`${e.texto}-${i}`}
          x={e.x}
          y={e.y + letra * 0.35}
          textAnchor="middle"
          style={{
            fontSize: e.codigo ? letra : letra + 0.5,
            fontWeight: 700,
            fill: e.codigo ? "var(--ink-2)" : "var(--ink-3)",
            fontFamily: e.codigo ? "var(--font-mono)" : undefined,
            letterSpacing: e.codigo ? undefined : "0.04em",
            textTransform: "uppercase",
            paintOrder: "stroke",
            stroke: "var(--surface-2)",
            strokeWidth: cerca ? 3 : 0,
          }}
        >
          {e.texto}
        </text>
      ))}

      {/* Usted está aquí, con el cono de visión.
          Es el préstamo más directo que hay de los videojuegos y resuelve lo
          que hace abandonar un recorrido en primera persona: no saber para
          dónde se está mirando. El cono se dibuja antes que el punto para que
          el punto quede encima y siempre se lea. */}
      {camara && (() => {
        const cx = px(camara.x);
        const cy = py(camara.z);
        const largo = Math.hypot(camara.dirX, camara.dirZ) || 1;
        const ux = camara.dirX / largo;
        const uz = camara.dirZ / largo;
        // Un cono de ±28°, parecido al campo de visión de la cámara 3D.
        const ALCANCE = 34;
        const SENO = Math.sin((28 * Math.PI) / 180);
        const COSENO = Math.cos((28 * Math.PI) / 180);
        const punta = (giro: number) => {
          const gx = ux * COSENO - uz * giro * SENO;
          const gz = ux * giro * SENO + uz * COSENO;
          return `${cx + gx * ALCANCE},${cy + gz * ALCANCE}`;
        };
        return (
          <g style={{ pointerEvents: "none" }}>
            <polygon
              points={`${cx},${cy} ${punta(1)} ${punta(-1)}`}
              fill="var(--accent)"
              opacity={0.22}
            />
            <circle cx={cx} cy={cy} r={5.5} fill="#fff" opacity={0.9} />
            <circle cx={cx} cy={cy} r={4} fill="var(--accent)" />
          </g>
        );
      })()}

      {/* El destino: anillo, relleno y etiqueta. Todo el color del dibujo se
          gasta acá, que es lo único que hay que encontrar. */}
      {/* La ruta desde la entrada (ronda 20, 11 A): punteada, con su flecha. */}
      {ruta && ruta.length > 1 && (() => {
        const pts = ruta.map(([x, z]) => [px(x), py(z)] as const);
        const [ex, ey] = pts[0];
        const [ux, uy] = pts[pts.length - 2], [vx, vy] = pts[pts.length - 1];
        const largo = Math.hypot(vx - ux, vy - uy) || 1;
        const dx = (vx - ux) / largo, dy = (vy - uy) / largo;
        const punta = 7;
        const flecha = `${vx},${vy} ${vx - dx * punta - dy * punta * 0.6},${vy - dy * punta + dx * punta * 0.6} ${vx - dx * punta + dy * punta * 0.6},${vy - dy * punta - dx * punta * 0.6}`;
        const anchoT = 7 * 6.2 + 8;
        const xT = centroQueEntra(ex, anchoT, ancho);
        const yT = ey + 12 > height - 2 ? ey - 6 : ey + 12;
        return (
          <g data-ruta-desde-la-entrada>
            <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--ink-1)" strokeWidth={2}
              strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
            <polygon points={flecha} fill="var(--ink-1)" />
            <circle cx={ex} cy={ey} r={3} fill="var(--ink-1)" />
            <text x={xT} y={yT} textAnchor="middle" style={{ fontSize: 10.5, fontWeight: 600, fill: "var(--ink-2)", paintOrder: "stroke", stroke: "var(--surface-2)", strokeWidth: 3 }}>Entrada</text>
          </g>
        );
      })()}

      {destino && (
        <g>
          <circle
            cx={destino.x + destino.w / 2}
            cy={destino.y + destino.h / 2}
            r={Math.max(destino.w, destino.h) / 2 + 11}
            fill="var(--accent)"
            opacity={0.13}
          />
          <circle
            cx={destino.x + destino.w / 2}
            cy={destino.y + destino.h / 2}
            r={Math.max(destino.w, destino.h) / 2 + 11}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.6}
          />
          <rect
            x={destino.x}
            y={destino.y}
            width={destino.w}
            height={destino.h}
            rx={1.5}
            fill="var(--accent)"
          />
          {/* La etiqueta va sobre una pastilla opaca: sin fondo se montaba
              encima de los muebles vecinos y se volvía ilegible justo en la
              zona más cargada del plano, que es la que hay que leer. */}
          {(() => {
            const texto = nombreDeMueble(destino.f);
            // De cerca, la pastilla y su letra crecen con el resto.
            const fsP = cerca ? 13 : 9.5, altoP = cerca ? 19 : 13;
            const anchoPastilla = texto.length * (cerca ? 7.9 : 5.6) + (cerca ? 14 : 10);
            const cxD = destino.x + destino.w / 2;
            const radio = Math.max(destino.w, destino.h) / 2 + 11;
            // Arriba salvo que no quepa: contra el borde superior se voltea.
            const arriba = destino.y + destino.h / 2 - radio - altoP > 2;
            const yPastilla = arriba
              ? destino.y + destino.h / 2 - radio - altoP
              : destino.y + destino.h / 2 + radio + 3;
            return (
              <>
                <rect
                  x={cxD - anchoPastilla / 2}
                  y={yPastilla}
                  width={anchoPastilla}
                  height={altoP}
                  rx={altoP / 2}
                  fill="var(--accent)"
                />
                {/* `--accent-ink`, la tinta sobre el acento de cada tema: en
                    oscuro el acento es claro y el blanco no se leía. */}
                <text
                  x={cxD}
                  y={yPastilla + altoP * 0.72}
                  textAnchor="middle"
                  style={{ fontSize: fsP, fontWeight: 700, fill: "var(--accent-ink)" }}
                >
                  {texto}
                </text>
              </>
            );
          })()}
        </g>
      )}
    </svg>
  );
}
