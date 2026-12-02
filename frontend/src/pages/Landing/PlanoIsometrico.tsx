import {
  Component, Fragment, Suspense, lazy, useCallback, useEffect, useRef, useState,
  type ReactNode,
} from "react";
import {
  ALQUILABLES, ETIQUETA, PIEZAS, SEDES,
  pesos, type Estado, type Pieza, type Sede,
} from "./datos";
import { bbox, caras, leerPaleta, proy, quieto, PALETA_VACIA, type Paleta } from "./motor";

/**
 * La tienda del hero de «La tienda explicada» (2026-12-02): el plano
 * isométrico vivo, quieto en su caja, con SEIS casos numerados colgados de
 * muebles de verdad. Cada caso es un dolor y lo que RECABRA hace con él; el
 * texto lo pone `Landing.tsx`, este archivo sólo sabe dónde va cada número.
 *
 * Viene de la sala pegada de la dirección E. Se fueron la cámara guiada por el
 * scroll, las escenas y las capas de prueba; quedaron tocar un mueble (su
 * ficha), el teclado, acercar, arrastrar y «Ver en 3D». Tres reglas de allá
 * siguen valiendo:
 *
 *  · **La cámara vive fuera de React.** `cam` y `tgt` están en `useRef` y cada
 *    cuadro escribe UN solo `transform` sobre el `<g>` de la escena; los pines
 *    y sus líneas se mueven en ese mismo cuadro, a mano, sin render.
 *  · **Nada de `setPointerCapture` en el contenedor del plano.** Capturar el
 *    puntero ahí le roba el clic a los botones y a la ficha que viven encima;
 *    el arrastre se sigue con eventos de ventana.
 *  · **Los rótulos tienen tamaño constante en pantalla:** el `<g>` publica
 *    `--lbl` y `--sede` en píxeles divididos por la escala vigente.
 *
 * La vista 3D de verdad (three.js) sigue entrando SOLO bajo demanda, en su
 * propio chunk: `React.lazy` + `import()` dinámico.
 */
const Vista3D = lazy(() => import("./Vista3D"));

/** Un caso del hero: el número, el mueble del que cuelga y de qué lado va su
 *  etiqueta cuando hay ancho para ponerlas a los costados. */
export interface Caso {
  n: number;
  /** `SEDE/CODE` de un mueble de `datos.ts`. */
  llave: string;
  /** El estado que pinta el número: el mismo color del mueble. */
  e: Estado;
  lado: "i" | "d";
  /** Dónde arranca la etiqueta, en píxeles desde arriba de la caja (sólo a lo ancho). */
  y: number;
  dolor: string;
  hace: string;
}

/** El ancho de la etiqueta a los costados (`.caso`, `landing.css`). */
const ANCHO_ETIQUETA = 276;

const INDICE: Record<string, number> = {};
PIEZAS.forEach((p, i) => { INDICE[p.llave] = i; });

interface Nodo {
  g: SVGGElement | null;
  estado: Estado;
  oy: number;
}

/* ── la ficha ─────────────────────────────────────────────────────────────── */

function Ficha({ p, onCerrar, fichaRef }: {
  p: Pieza | null;
  onCerrar: () => void;
  fichaRef: React.RefObject<HTMLDivElement>;
}) {
  return (
    <div className="ficha" ref={fichaRef} data-open={p ? "true" : "false"}
      role="group" aria-live="polite" aria-label="Ficha del mueble">
      {p && (
        <>
          <button className="ficha__close" type="button" onClick={onCerrar} aria-label="Cerrar">
            <svg width="16" height="16" aria-hidden="true"><use href="#lp-i-close" /></svg>
          </button>
          <p className="ficha__code">{p.code}</p>
          <p className="ficha__type">{p.tipo}</p>
          <p className="ficha__loc">{p.ubi ? p.ubi + " · " : ""}sede {p.sede}</p>
          <div className="ficha__hr" />
          <p className="ficha__state" style={{ color: `var(--st-${p.e}-ink)` }}>
            <i className="dot" style={{ background: `var(--st-${p.e})` }} aria-hidden="true" />
            {ETIQUETA[p.e]}
          </p>
          {p.e === "resto" && <p className="ficha__row">No se alquila. Es parte del local.</p>}
          {p.e === "libre" && (
            <>
              <p className="ficha__row">Tarifa de referencia</p>
              <p className="ficha__row ficha__money">{pesos(p.tarifa ?? 0)} al mes</p>
            </>
          )}
          {(p.e === "tomado" || p.e === "libera") && (
            <>
              {p.detalle && <p className="ficha__row"><b>{p.detalle}</b></p>}
              <p className="ficha__row">{p.prov}</p>
              <p className="ficha__row ficha__money">{pesos(p.canon ?? 0)} al mes</p>
              <p className="ficha__row">{p.fecha}</p>
            </>
          )}
          {p.prov && <p className="ficha__foot">Proveedor y valores de ejemplo</p>}
        </>
      )}
    </div>
  );
}

/* ── el escenario ─────────────────────────────────────────────────────────── */

function Escenario({ casos }: { casos: readonly Caso[] }) {
  const planboxRef = useRef<HTMLDivElement | null>(null);
  const escenaRef = useRef<SVGGElement | null>(null);
  const fichaRef = useRef<HTMLDivElement | null>(null);
  const nodos = useRef<Nodo[]>(PIEZAS.map((p) => ({ g: null, estado: p.e, oy: 0 })));
  const pisos = useRef<Record<string, { poly: SVGPolygonElement | null; txt: SVGTextElement | null }>>({
    CENTRO: { poly: null, txt: null }, PALMAS: { poly: null, txt: null },
  });
  /* Los pines, sus líneas y las etiquetas: se ubican a mano en cada cuadro. */
  const pines = useRef<Array<HTMLSpanElement | null>>([]);
  const lineas = useRef<Array<SVGPathElement | null>>([]);
  const etiquetas = useRef<Array<HTMLLIElement | null>>([]);
  /** De dónde sale la línea de cada etiqueta; `null`: las etiquetas van abajo, en lista. */
  const salidas = useRef<Array<{ x: number; y: number } | null>>([]);
  const aLosLados = useRef(false);
  const paleta = useRef<Paleta>(PALETA_VACIA);

  /* La cámara. Fuera de React a propósito (ver el comentario de arriba). */
  const V = useRef(0);
  const cam = useRef({ s: 1, px: 0, py: 0 });
  const tgt = useRef({ s: 1, px: 0, py: 0 });
  const base = useRef({ s: 1, tx: 0, ty: 0 });
  const base0 = useRef<{ s: number; tx: number; ty: number } | null>(null);
  const base1 = useRef<{ s: number; tx: number; ty: number } | null>(null);
  const raf = useRef<number | null>(null);
  const animV = useRef<number | null>(null);
  const hoverBloq = useRef(false);
  const movio = useRef(0);

  const [activo, setActivo] = useState<{ i: number; fijo: boolean } | null>(null);
  const activoRef = useRef(activo);
  activoRef.current = activo;
  const [en3d, setEn3d] = useState(false);
  const [recorrido, setRecorrido] = useState(false);
  const [cargando3d, setCargando3d] = useState(false);
  const [error3d, setError3d] = useState<"carga" | "soporte" | null>(null);
  /* ── pintura ────────────────────────────────────────────────────────────── */

  /** Dónde cae en pantalla el techo de un mueble, en píxeles de la caja. */
  const enPantalla = useCallback((i: number): [number, number] => {
    const p = PIEZAS[i];
    const S = base.current.s * cam.current.s;
    const c = proy(p.x + p.w / 2, p.y + nodos.current[i].oy + p.d / 2, p.h, V.current);
    return [base.current.tx + cam.current.px + S * c[0], base.current.ty + cam.current.py + S * c[1]];
  }, []);

  const ubicarPines = useCallback(() => {
    casos.forEach((c, k) => {
      const i = INDICE[c.llave];
      if (i === undefined) return;
      const [x, y] = enPantalla(i);
      const pin = pines.current[k];
      if (pin) {
        pin.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        pin.setAttribute("data-listo", "1");
      }
      const linea = lineas.current[k];
      const de = salidas.current[k];
      if (linea) linea.setAttribute("d", de ? `M${de.x} ${de.y}L${x.toFixed(1)} ${y.toFixed(1)}` : "");
    });
  }, [casos, enPantalla]);

  /** Lee del CSS si las etiquetas van a los lados y de dónde sale cada línea. */
  const medirEtiquetas = useCallback(() => {
    const caja = planboxRef.current;
    if (!caja) return;
    const r = caja.getBoundingClientRect();
    const primera = etiquetas.current[0];
    aLosLados.current = !!primera && getComputedStyle(primera).position === "absolute";
    casos.forEach((c, k) => {
      const el = etiquetas.current[k];
      if (!el || !aLosLados.current) { salidas.current[k] = null; return; }
      const e = el.getBoundingClientRect();
      salidas.current[k] = {
        x: Math.round((c.lado === "i" ? e.right : e.left) - r.left),
        y: Math.round(e.top - r.top + 40),
      };
    });
  }, [casos]);

  const ubicarFicha = useCallback((i: number) => {
    const caja = planboxRef.current;
    const ficha = fichaRef.current;
    if (!caja || !ficha) return;
    const r = caja.getBoundingClientRect();
    const [sx, sy] = enPantalla(i);
    const fw = ficha.offsetWidth || 252;
    const fh = ficha.offsetHeight || 170;
    let x = sx - fw / 2;
    let y = sy - fh - 14;
    if (y < 8) y = sy + 18;
    x = Math.max(8, Math.min(r.width - fw - 8, x));
    y = Math.max(8, Math.min(r.height - fh - 8, y));
    ficha.style.left = x + "px";
    ficha.style.top = y + "px";
  }, [enPantalla]);

  const aplicar = useCallback(() => {
    const g = escenaRef.current;
    if (!g) return;
    const S = base.current.s * cam.current.s;
    g.style.setProperty("--lbl", 11 / S + "px");
    g.style.setProperty("--sede", 12 / S + "px");
    g.setAttribute("transform",
      `translate(${base.current.tx + cam.current.px},${base.current.ty + cam.current.py}) scale(${S})`);
    const act = activoRef.current;
    if (act) ubicarFicha(act.i);
    ubicarPines();
  }, [ubicarPines, ubicarFicha]);

  const mezclarBase = useCallback(() => {
    const b0 = base0.current;
    const b1 = base1.current;
    if (!b0 || !b1) return;
    const v = V.current;
    base.current = {
      s: b0.s + (b1.s - b0.s) * v,
      tx: b0.tx + (b1.tx - b0.tx) * v,
      ty: b0.ty + (b1.ty - b0.ty) * v,
    };
  }, []);

  /** Repinta la geometría entera con el `v` y las separaciones vigentes. */
  const pintar = useCallback(() => {
    const v = V.current;
    (Object.keys(SEDES) as Sede[]).forEach((nombre) => {
      const s = SEDES[nombre];
      const nodo = pisos.current[nombre];
      if (!nodo.poly || !nodo.txt) return;
      const x = s.dx - 0.8;
      const y = s.dy - 0.8;
      const q = (a: number, b: number) => {
        const t = proy(a, b, 0, v);
        return t[0] + "," + t[1];
      };
      nodo.poly.setAttribute("points",
        `${q(x, y)} ${q(x + s.w, y)} ${q(x + s.w, y + s.d)} ${q(x, y + s.d)}`);
      const lt = proy(x + s.w / 2, y + s.d + 1.6, 0, v);
      nodo.txt.setAttribute("x", String(lt[0]));
      nodo.txt.setAttribute("y", String(lt[1]));
    });
    PIEZAS.forEach((p, i) => {
      const g = nodos.current[i].g;
      if (!g) return;
      const f = caras(p, v, nodos.current[i].oy);
      const hijos = g.children;
      hijos[0].setAttribute("points", f.right);
      hijos[1].setAttribute("points", f.left);
      hijos[2].setAttribute("points", f.top);
      hijos[3].setAttribute("points", f.top);
      const lab = hijos[4];
      if (lab) {
        const c = proy(p.x + p.w / 2, p.y + nodos.current[i].oy + p.d / 2, p.h, v);
        lab.setAttribute("x", String(c[0]));
        lab.setAttribute("y", String(c[1] - 0.3));
      }
    });
    mezclarBase();
    aplicar();
  }, [aplicar, mezclarBase]);

  /** Vuelve a pintar los `fill` de una pieza con la paleta vigente. */
  const teñir = useCallback((i: number) => {
    const g = nodos.current[i].g;
    if (!g) return;
    const c = paleta.current[nodos.current[i].estado];
    (g.children[0] as SVGElement).setAttribute("fill", c.right);
    (g.children[1] as SVGElement).setAttribute("fill", c.left);
    (g.children[2] as SVGElement).setAttribute("fill", c.top);
  }, []);

  const refrescarPaleta = useCallback(() => {
    const caja = planboxRef.current;
    if (!caja) return;
    const raiz = caja.closest(".lp") ?? document.documentElement;
    paleta.current = leerPaleta(raiz);
    PIEZAS.forEach((_, i) => teñir(i));
    (Object.keys(SEDES) as Sede[]).forEach((n) => {
      const nodo = pisos.current[n];
      if (!nodo.poly) return;
      nodo.poly.setAttribute("fill", paleta.current.piso);
      nodo.poly.setAttribute("stroke", paleta.current.canto);
    });
  }, [teñir]);

  /* ── encuadres ──────────────────────────────────────────────────────────── */

  /** La sede CENTRO entera —el piso y sus muebles— centrada en la caja. Con las
   *  etiquetas a los lados, el piso llega justo hasta ellas; si van abajo, usa
   *  todo el ancho. */
  const calcBase = useCallback((v: number) => {
    const caja = planboxRef.current;
    const r = caja ? caja.getBoundingClientRect() : { width: 800, height: 600 };
    const vw = Math.max(1, r.width);
    const vh = Math.max(1, r.height);
    const piso = SEDES.CENTRO;
    const bb = bbox([
      ...PIEZAS.filter((p) => p.sede === "CENTRO"),
      { x: piso.dx - 0.8, y: piso.dy - 0.8, w: piso.w, d: piso.d, h: 0 } as Pieza,
    ], v);
    const libre = aLosLados.current ? vw - 2 * ANCHO_ETIQUETA + 80 : vw - 20;
    const s = Math.min(libre / bb.w, (vh * (aLosLados.current ? 0.8 : 0.9)) / bb.h);
    return { s, tx: vw / 2 - s * (bb.x + bb.w / 2), ty: vh / 2 - s * (bb.y + bb.h / 2) };
  }, []);

  const kick = useCallback(() => {
    if (raf.current !== null) return;
    const paso = () => {
      raf.current = null;
      const k = 0.14;
      const ds = tgt.current.s - cam.current.s;
      const dx = tgt.current.px - cam.current.px;
      const dy = tgt.current.py - cam.current.py;
      cam.current.s += ds * k;
      cam.current.px += dx * k;
      cam.current.py += dy * k;
      aplicar();
      if (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4 || Math.abs(ds) > 0.0008) kick();
    };
    raf.current = requestAnimationFrame(paso);
  }, [aplicar]);

  /** Vuelve al encuadre de la caja (el de `calcBase`, sin acercar ni correr). */
  const encuadrar = useCallback((inmediato: boolean) => {
    tgt.current = { s: 1, px: 0, py: 0 };
    if (inmediato || quieto()) {
      cam.current = { s: 1, px: 0, py: 0 };
      aplicar();
    } else {
      kick();
    }
  }, [aplicar, kick]);

  const refrescarBase = useCallback(() => {
    medirEtiquetas();
    base0.current = calcBase(0);
    base1.current = calcBase(1);
    mezclarBase();
  }, [calcBase, medirEtiquetas, mezclarBase]);

  /* ── ficha ──────────────────────────────────────────────────────────────── */

  const abrir = useCallback((i: number, fijo: boolean) => {
    hoverBloq.current = fijo;
    setActivo({ i, fijo });
  }, []);

  const cerrar = useCallback(() => {
    hoverBloq.current = false;
    setActivo(null);
  }, []);

  useEffect(() => {
    PIEZAS.forEach((_, i) => {
      nodos.current[i].g?.setAttribute("data-active", activo?.i === i ? "true" : "false");
    });
    if (activo) ubicarFicha(activo.i);
  }, [activo, ubicarFicha]);

  /* ── arranque ───────────────────────────────────────────────────────────── */

  useEffect(() => {
    refrescarPaleta();
    refrescarBase();
    pintar();
    encuadrar(true);
    if (!quieto()) {
      cam.current.s = 0.94;
      aplicar();
      requestAnimationFrame(() => encuadrar(false));
    }
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      if (animV.current !== null) cancelAnimationFrame(animV.current);
    };
    // Sólo al montar: lo de adentro son funciones estables (useCallback).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* El tema lo cambia la landing en el `.lp`: hay que releer la paleta. */
  useEffect(() => {
    const caja = planboxRef.current;
    const raiz = caja?.closest(".lp");
    if (!raiz) return;
    const mo = new MutationObserver(() => refrescarPaleta());
    mo.observe(raiz, { attributes: true, attributeFilter: ["data-lp-tema"] });
    return () => mo.disconnect();
  }, [refrescarPaleta]);

  /* La caja cambia de tamaño (la ventana, o el paso de etiquetas a los lados a
     etiquetas abajo): se vuelve a medir y a encuadrar. */
  useEffect(() => {
    let t: number | undefined;
    const alRedimensionar = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        refrescarBase();
        encuadrar(true);
      }, 140);
    };
    window.addEventListener("resize", alRedimensionar);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", alRedimensionar);
    };
  }, [encuadrar, refrescarBase]);

  /* ── zoom, arrastre, pellizco ───────────────────────────────────────────── */

  const sincronizar = useCallback(() => {
    tgt.current = { s: cam.current.s, px: cam.current.px, py: cam.current.py };
  }, []);

  const zoomEn = useCallback((f: number, cx?: number, cy?: number) => {
    const caja = planboxRef.current;
    if (!caja) return;
    const r = caja.getBoundingClientRect();
    const ax = cx === undefined ? r.width / 2 : cx;
    const ay = cy === undefined ? r.height / 2 : cy;
    const S = base.current.s * cam.current.s;
    const wx = (ax - (base.current.tx + cam.current.px)) / S;
    const wy = (ay - (base.current.ty + cam.current.py)) / S;
    cam.current.s = Math.max(0.35, Math.min(5, cam.current.s * f));
    const S2 = base.current.s * cam.current.s;
    cam.current.px = ax - S2 * wx - base.current.tx;
    cam.current.py = ay - S2 * wy - base.current.ty;
    sincronizar();
    aplicar();
  }, [aplicar, sincronizar]);

  useEffect(() => {
    const caja = planboxRef.current;
    if (!caja) return;
    const punteros = new Map<number, { x: number; y: number }>();
    let arrastre: { x: number; y: number; px: number; py: number } | null = null;
    let pinza: { d: number; s: number } | null = null;

    const alBajar = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest(".stage__svg")) return;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const v = Array.from(punteros.values());
      if (v.length === 1) {
        arrastre = { x: e.clientX, y: e.clientY, px: cam.current.px, py: cam.current.py };
        movio.current = 0;
      } else if (v.length === 2) {
        pinza = { d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), s: cam.current.s };
        arrastre = null;
      }
    };
    const alMover = (e: PointerEvent) => {
      if (!punteros.has(e.pointerId)) return;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const v = Array.from(punteros.values());
      if (pinza && v.length === 2) {
        const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
        const r = caja.getBoundingClientRect();
        zoomEn((d / pinza.d) * pinza.s / cam.current.s,
          (v[0].x + v[1].x) / 2 - r.left, (v[0].y + v[1].y) / 2 - r.top);
      } else if (arrastre) {
        const dx = e.clientX - arrastre.x;
        const dy = e.clientY - arrastre.y;
        movio.current = Math.max(movio.current, Math.abs(dx) + Math.abs(dy));
        if (movio.current > 10) {
          cam.current.px = arrastre.px + dx;
          cam.current.py = arrastre.py + dy;
          sincronizar();
          aplicar();
        }
      }
    };
    const alSoltar = (e: PointerEvent) => {
      punteros.delete(e.pointerId);
      if (punteros.size < 2) pinza = null;
      if (punteros.size === 0) arrastre = null;
    };
    /* La rueda sola SIEMPRE scrollea la página: el plano está pegado a toda la
       pantalla y «armarlo» con el clic lo dejaba secuestrando el scroll hasta
       que el mouse salía (dueño, 2026-09-06). El zoom por rueda pide Ctrl/⌘;
       la pinza del trackpad manda ctrlKey sola; quedan los botones y la pinza
       táctil. */
    const alRodar = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = caja.getBoundingClientRect();
      zoomEn(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    };

    caja.addEventListener("pointerdown", alBajar);
    caja.addEventListener("wheel", alRodar, { passive: false });
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alSoltar);
    return () => {
      caja.removeEventListener("pointerdown", alBajar);
      caja.removeEventListener("wheel", alRodar);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
    };
  }, [aplicar, sincronizar, zoomEn]);

  /* ── «Ver en 3D»: un solo parámetro animado ─────────────────────────────── */

  const irA = useCallback((v: number) => {
    if (quieto()) {
      V.current = v;
      refrescarBase();
      pintar();
      encuadrar(true);
      return;
    }
    if (animV.current !== null) cancelAnimationFrame(animV.current);
    const v0 = V.current;
    const t0 = performance.now();
    const paso = (t: number) => {
      const u = Math.min(1, (t - t0) / 760);
      const e = 1 - Math.pow(1 - u, 3);
      V.current = v0 + (v - v0) * e;
      pintar();
      if (u < 1) {
        animV.current = requestAnimationFrame(paso);
      } else {
        animV.current = null;
        encuadrar(true);
      }
    };
    animV.current = requestAnimationFrame(paso);
  }, [encuadrar, pintar, refrescarBase]);

  const alternar3d = useCallback(() => {
    const yaEn3D = V.current > 0.5;
    irA(yaEn3D ? 0 : 1);
    setEn3d(!yaEn3D);
    if (yaEn3D) {
      setRecorrido(false);
      setError3d(null);
    }
  }, [irA]);

  const volverDelRecorrido = useCallback(() => {
    setRecorrido(false);
    planboxRef.current?.focus({ preventScroll: true });
  }, []);

  const sinSoporte3d = useCallback(() => {
    setRecorrido(false);
    setError3d("soporte");
  }, []);

  /** El único camino a three.js de toda la página, y sólo si lo piden. */
  const abrirRecorrido = useCallback(async () => {
    if (recorrido) { volverDelRecorrido(); return; }
    setCargando3d(true);
    setError3d(null);
    try {
      await import("./Vista3D");
      setRecorrido(true);
    } catch {
      setError3d("carga");
    } finally {
      setCargando3d(false);
    }
  }, [recorrido, volverDelRecorrido]);

  /* ── teclado ────────────────────────────────────────────────────────────── */

  const alTeclear = (ev: React.KeyboardEvent) => {
    const paso = 48;
    switch (ev.key) {
      case "ArrowLeft": cam.current.px += paso; break;
      case "ArrowRight": cam.current.px -= paso; break;
      case "ArrowUp": cam.current.py += paso; break;
      case "ArrowDown": cam.current.py -= paso; break;
      case "+": case "=": zoomEn(1.18); return;
      case "-": case "_": zoomEn(1 / 1.18); return;
      case "Escape": cerrar(); return;
      case "Enter": case " ": {
        const g = (document.activeElement as Element | null)?.closest?.(".pieza");
        if (g) {
          ev.preventDefault();
          const k = g.getAttribute("data-llave");
          if (k && INDICE[k] !== undefined) abrir(INDICE[k], true);
        }
        return;
      }
      default: return;
    }
    ev.preventDefault();
    sincronizar();
    aplicar();
  };

  const llaveDe = (t: EventTarget | null): number | null => {
    const g = (t as Element | null)?.closest?.(".pieza");
    const k = g?.getAttribute("data-llave");
    return k && INDICE[k] !== undefined ? INDICE[k] : null;
  };

  const piezaActiva = activo ? PIEZAS[activo.i] : null;

  return (
    <div className="tienda" data-recorrido={recorrido ? "1" : undefined}>
    <div className="stage">
      <div
        className="stage__plan"
        ref={planboxRef}
        tabIndex={0}
        role="application"
        aria-label="Plano interactivo de un supermercado de ejemplo. Usa las flechas para moverte y Enter para abrir la ficha de un mueble."
        aria-describedby="lp-plano-desc"
        onKeyDown={alTeclear}
        onFocus={(e) => { if (e.target === e.currentTarget) e.currentTarget.setAttribute("data-kb", "1"); }}
        onBlur={(e) => { if (e.target === e.currentTarget) e.currentTarget.setAttribute("data-kb", "0"); }}
        onClick={(e) => {
          const t = e.target as Element;
          if (t.closest(".hud") || t.closest(".ficha")) return;
          if (movio.current > 10) { movio.current = 0; return; }
          const i = llaveDe(e.target);
          if (i === null) { cerrar(); return; }
          abrir(i, true);
        }}
        onMouseOver={(e) => {
          if (hoverBloq.current) return;
          const i = llaveDe(e.target);
          if (i !== null && i !== activoRef.current?.i) abrir(i, false);
        }}
        onFocusCapture={(e) => {
          const i = llaveDe(e.target);
          if (i !== null) abrir(i, true);
        }}
      >
        {/* `group` y no `img`: adentro hay muebles que se tocan y se enfocan
            (role="button"), y una imagen no puede tener hijos interactivos
            (axe, nested-interactive · auditoría P2-21). La etiqueta es la misma. */}
        <svg
          className="stage__svg"
          role="group"
          aria-label="Plano isométrico de un supermercado de ejemplo, visto desde arriba en perspectiva. Dieciséis muebles alquilables pintados según su estado —verde libre, ámbar disponible en parte, rojo tomado— entre pasillos, cajas y neveras en gris que no se alquilan."
        >
          <g ref={escenaRef}>
            {(Object.keys(SEDES) as Sede[]).map((nombre) => (
              <g key={nombre} pointerEvents="none">
                <polygon
                  ref={(el) => { pisos.current[nombre].poly = el; }}
                  fill={PALETA_VACIA.piso} stroke={PALETA_VACIA.canto} strokeWidth={0.06} opacity={0.92}
                />
                <text className="sede-label" ref={(el) => { pisos.current[nombre].txt = el; }}>{nombre}</text>
              </g>
            ))}
            {PIEZAS.map((p, i) => (
              <g
                key={p.llave}
                className="pieza"
                data-llave={p.llave}
                ref={(el) => { nodos.current[i].g = el; }}
                {...(p.alq
                  ? {
                    tabIndex: 0,
                    role: "button",
                    "aria-label": `${p.code}, ${p.tipo}, sede ${p.sede}, ${ETIQUETA[p.e]}`,
                  }
                  : { "aria-hidden": true })}
              >
                <polygon className="face" />
                <polygon className="face" />
                <polygon className="face" fillOpacity={p.alq ? 1 : 0.92} />
                <polygon className="pieza__ring" style={{ strokeWidth: "0.1px" }} />
                {p.alq && <text className="pieza__code">{p.code}</text>}
              </g>
            ))}
          </g>
        </svg>

        <div className="vignette" aria-hidden="true" />

        {/* Los seis casos: una línea desde su etiqueta y un pin sobre el mueble.
            Decorado (`aria-hidden`): el texto de cada caso está en la lista. */}
        <div className="pines" aria-hidden="true">
          <svg className="pines__lineas">
            {casos.map((c, k) => (
              <path key={c.n} data-e={c.e} ref={(el) => { lineas.current[k] = el; }} />
            ))}
          </svg>
          {casos.map((c, k) => (
            <span key={c.n} className="pin" data-e={c.e} ref={(el) => { pines.current[k] = el; }}><b>{c.n}</b></span>
          ))}
        </div>

        <div className="hud">
          <div className="tools">
            <button className="tool" type="button" aria-label="Alejar" title="Alejar" onClick={() => zoomEn(1 / 1.22)}>
              <svg width="15" height="15" aria-hidden="true"><use href="#lp-i-minus" /></svg>
            </button>
            <button className="tool" type="button" aria-label="Acercar" title="Acercar" onClick={() => zoomEn(1.22)}>
              <svg width="15" height="15" aria-hidden="true"><use href="#lp-i-plus" /></svg>
            </button>
            <button className="tool" type="button" aria-label="Centrar" title="Centrar"
              onClick={() => encuadrar(false)}>
              <svg width="15" height="15" aria-hidden="true"><use href="#lp-i-target" /></svg><span>Centrar</span>
            </button>
            <button className="tool" type="button" aria-pressed={en3d}
              aria-label={en3d ? "Volver al plano" : "Ver en 3D"} title={en3d ? "Volver al plano" : "Ver en 3D"}
              onClick={alternar3d}>
              <svg width="15" height="15" aria-hidden="true"><use href="#lp-i-cube" /></svg>
              <span>{en3d ? "Volver al plano" : "Ver en 3D"}</span>
            </button>
            {en3d && (
              <button className="tool" type="button" aria-pressed={recorrido} disabled={cargando3d}
                aria-label={recorrido ? "Salir del recorrido" : "Recorrer la sala en 3D"}
                title={recorrido ? "Salir del recorrido" : "Recorrer la sala en 3D"}
                onClick={abrirRecorrido}>
                <svg width="15" height="15" aria-hidden="true"><use href="#lp-i-map" /></svg>
                <span>{cargando3d ? "Cargando…" : recorrido ? "Salir" : "Recorrerla"}</span>
              </button>
            )}
          </div>
          <p className="help">
            <span className="kb">Flechas para moverte · + y − para acercar · Enter para abrir la ficha del mueble · Esc para cerrarla</span>
          </p>
        </div>

        <Ficha p={piezaActiva} onCerrar={() => { cerrar(); planboxRef.current?.focus({ preventScroll: true }); }} fichaRef={fichaRef} />

        {recorrido && (
          <Suspense fallback={<div className="escena3d"><p className="escena3d__pie">Cargando la vista 3D…</p></div>}>
            <Vista3D onSinSoporte={sinSoporte3d} onVolver={volverDelRecorrido} />
          </Suspense>
        )}

        {error3d && (
          <div className="escena3d escena3d--aviso">
            <div className="escena3d__caja">
              <p>
                {error3d === "soporte"
                  ? "Este navegador no puede mostrar la vista 3D. Dentro de RECABRA la puedes abrir desde un computador de escritorio."
                  : "No pudimos abrir la vista 3D en este dispositivo. El plano sigue disponible."}
              </p>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setError3d(null)}>
                Volver al plano
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
    <ListaDeCasos casos={casos} refs={etiquetas} />
    </div>
  );
}

/** Las seis etiquetas. A lo ancho van a los costados de la tienda, cada una
 *  con su línea hasta el mueble; en pantallas angostas son una lista numerada
 *  debajo (el número es el mismo del pin). El orden de lectura es 1 → 6. */
function ListaDeCasos({ casos, refs }: {
  casos: readonly Caso[];
  refs?: React.MutableRefObject<Array<HTMLLIElement | null>>;
}) {
  return (
    <ol className="casos" aria-label="Seis casos de ejemplo, numerados sobre la tienda">
      {casos.map((c, k) => (
        <li key={c.n} className="caso" data-e={c.e} data-lado={c.lado}
          style={{ "--y": c.y + "px" } as React.CSSProperties}
          ref={refs ? (el) => { refs.current[k] = el; } : undefined}>
          <b className="caso__n" aria-hidden="true">{c.n}</b>
          <div>
            <p className="body caso__dolor">{c.dolor}</p>
            <p className="caso__hace"><span>Con RECABRA</span>{c.hace}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * Si el plano se cae, la página no se cae con él: aparece el texto de
 * `copy.md` con su botón «Reintentar», y los seis casos siguen debajo como
 * lista. La nota y la tabla equivalente viven afuera.
 */
class Limite extends Component<{ children: ReactNode; casos: readonly Caso[] }, { roto: boolean; intento: number }> {
  constructor(props: { children: ReactNode; casos: readonly Caso[] }) {
    super(props);
    this.state = { roto: false, intento: 0 };
  }

  static getDerivedStateFromError() {
    return { roto: true };
  }

  render() {
    if (this.state.roto) {
      return (
        <div className="tienda tienda--rota">
          <div className="stage">
            <div className="stage__plan">
              <div className="plano-error">
                <p className="body">No pudimos dibujar el plano de ejemplo. El resto de la página funciona igual.</p>
                <button type="button" className="btn btn--ghost btn--sm"
                  onClick={() => this.setState((s) => ({ roto: false, intento: s.intento + 1 }))}>
                  Reintentar
                </button>
              </div>
            </div>
          </div>
          <ListaDeCasos casos={this.props.casos} />
        </div>
      );
    }
    return <Fragment key={this.state.intento}>{this.props.children}</Fragment>;
  }
}

export default function PlanoIsometrico({ casos }: { casos: readonly Caso[] }) {
  return <Limite casos={casos}><Escenario casos={casos} /></Limite>;
}

/** La descripción larga y la tabla equivalente: la lectura sin el dibujo. */
export function PlanoEnTabla() {
  return (
    <div className="tabla-tira">
      <p className="tiny sr" id="lp-plano-desc">
        Supermercado de ejemplo con dos sedes. En la sede CENTRO hay diez espacios alquilables:
        tres libres, tres disponibles en parte —una punta con dos de sus cinco entrepaños
        vendidos, una cara de góndola con el 40 % libre y un exhibidor que se libera el 20 de
        diciembre— y cuatro tomados. En la sede PALMAS hay seis: cuatro libres y dos tomados. Cada
        espacio tiene un código, un tipo de mueble, un proveedor de ejemplo y un canon mensual.
        Los datos son inventados.
      </p>
      <details className="tabla-alt">
        <summary>Los mismos datos del plano, en tabla</summary>
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr>
                <th>Código</th><th>Tipo</th><th>Sede</th><th>Estado</th>
                <th>Proveedor de ejemplo</th><th>Canon mensual</th>
              </tr>
            </thead>
            <tbody>
              {ALQUILABLES.map((p) => (
                <tr key={p.llave}>
                  <td>{p.code}</td>
                  <td>{p.tipo}</td>
                  <td>{p.sede}</td>
                  <td>{ETIQUETA[p.e]}{p.detalle ? ` · ${p.detalle}` : ""}</td>
                  <td>{p.prov ?? "—"}</td>
                  <td>{pesos(p.canon ?? p.tarifa ?? 0)} al mes{p.tarifa ? " (tarifa)" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
