// Video v2 de RECABRA: «vender la solución». Todo dibujado, sin la app real.
// Un solo mundo (la tienda de ejemplo en isométrico) que la cámara recorre;
// arco de tono: oscuro y rojo en los problemas → la marca en la solución → luz al final.
// El dibujo aprobado está en scratchpad/video/dibujo-v2/storyboard.html.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import VOZ from "../voz-v2.json";
import { cercaApreton, cercaMesa, cercaPlanograma, cercaVacia, cercaVencido } from "./Cerca";

export const FPS = 30;
const ease = Easing.bezier(0.16, 0.84, 0.44, 1);
const easeIO = Easing.bezier(0.65, 0, 0.35, 1);
const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: string, b: string, t: number) => {
  const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [ch(a), ch(b)];
  return `#${x.map((v, i) => Math.round(lerp(v, y[i], Math.min(1, Math.max(0, t)))).toString(16).padStart(2, "0")).join("")}`;
};

const COL = {
  noche: "#04070A", noche2: "#0B1116", dia: "#EEF2F0", dia2: "#FFFFFF",
  tinta: "#EDF3F2", tintaDia: "#0B1116", tinta2: "#9DAEB6", tinta2Dia: "#4A5C68",
  am: "#FFD028", libre: "#00BE86", parte: "#F5A524", tomado: "#F4544E", casa: "#5B6E7A", apagado: "#26333D",
};
const FONT = "Inter, system-ui, sans-serif";
const MONO = "ui-monospace, Menlo, monospace";

// ───────────────────────── el guion: escenas y voces ─────────────────────────
type Voz = keyof typeof VOZ;
type Def = { id: string; voces: Voz[]; cola: number; corto?: boolean; pausas?: number[] }; // pausas: segundos de más después de cada voz
export const LARGO: Def[] = [
  { id: "gancho", voces: ["gancho"], cola: 0.9 },
  { id: "rafaga", voces: ["raf1", "raf2b", "raf3", "raf4"], cola: 0.7, pausas: [1.8] }, // que se vea el mueble señalado en el plano y luego la punta vacía entera
  { id: "causa", voces: ["causa"], cola: 0.8 },
  { id: "giro", voces: ["giro"], cola: 1.6 },
  { id: "vende", voces: ["vende"], cola: 0.6 },
  { id: "trato", voces: ["trato"], cola: 1.3 },
  { id: "controla", voces: ["controla"], cola: 1.1 },
  { id: "ordena", voces: ["ordena2"], cola: 1.2 },
  { id: "ventas", voces: ["ventas"], cola: 1.1 },
  { id: "ganas", voces: ["ganas"], cola: 1.4 },
  { id: "cierre", voces: ["cierre"], cola: 2.4 },
];
export const CORTO: Def[] = [
  { id: "rafaga", voces: ["c_gancho"], cola: 0.5, corto: true },
  { id: "giro", voces: ["giro"], cola: 1.2 },
  { id: "trato", voces: ["c_vende"], cola: 1.1, corto: true },
  { id: "controla", voces: ["c_controla"], cola: 0.9, corto: true },
  { id: "ordena", voces: ["c_ordena"], cola: 0.9, corto: true },
  { id: "cierre", voces: ["c_cierre"], cola: 2.6, corto: true },
];

type Clip = { voz: Voz; t: number; dur: number; texto: string };
type Escena = Def & { t0: number; t1: number; clips: Clip[]; habla: number };
export const plan = (defs: Def[]) => {
  let t = 0;
  const escenas: Escena[] = defs.map((d) => {
    const t0 = t;
    let v = t0 + 0.35;
    const clips = d.voces.map((voz, i) => {
      const c = { voz, t: v, dur: VOZ[voz].dur, texto: VOZ[voz].texto };
      v += VOZ[voz].dur + 0.3 + (d.pausas?.[i] ?? 0);
      return c;
    });
    const fin = clips[clips.length - 1].t + clips[clips.length - 1].dur;
    t = fin + d.cola;
    return { ...d, t0, t1: t, clips, habla: fin - t0 };
  });
  return { escenas, total: t };
};

// ───────────────────────── el mundo: la tienda ─────────────────────────
type Estado = keyof typeof COL;
type Mueble = { id: string; x: number; y: number; l: number; a: number; h: number; real: Estado };
const MUEBLES: Mueble[] = [
  { id: "GON-01", x: 1, y: 1, l: 6, a: 1, h: 1.5, real: "casa" },
  { id: "PUN-01", x: 7.3, y: 1, l: 1, a: 1, h: 1.5, real: "tomado" },
  { id: "GON-02", x: 1, y: 3.2, l: 6, a: 1, h: 1.5, real: "tomado" },
  { id: "PUN-02", x: 7.3, y: 3.2, l: 1, a: 1, h: 1.5, real: "parte" },
  { id: "GON-04", x: 1, y: 5.4, l: 6, a: 1, h: 1.5, real: "parte" },
  { id: "PUN-03", x: 7.3, y: 5.4, l: 1, a: 1, h: 1.5, real: "libre" },
  { id: "BEB-01", x: 10.2, y: 1, l: 1.3, a: 6.4, h: 2.3, real: "tomado" },
  { id: "EXP-02", x: 1, y: 8.2, l: 2.4, a: 1.4, h: 0.95, real: "libre" },
  { id: "CAJ-01", x: 4.4, y: 8.6, l: 1.2, a: 0.8, h: 0.8, real: "casa" },
  { id: "CAJ-02", x: 6.1, y: 8.6, l: 1.2, a: 0.8, h: 0.8, real: "casa" },
  { id: "ISL-01", x: 9.6, y: 8.5, l: 2.2, a: 1.3, h: 0.85, real: "libre" },
];
const TW = 58, TH = 33, TZ = 64;
const iso = (x: number, y: number, z: number): [number, number] => [(x - y) * TW, (x + y) * TH - z * TZ];
const centro = (id: string): [number, number] => {
  const m = MUEBLES.find((q) => q.id === id)!;
  return iso(m.x + m.l / 2, m.y + m.a / 2, m.h);
};
const TIENDA_CENTRO: [number, number] = iso(6.5, 5.5, 0.6);

// ───────────────────────── composición por formato ─────────────────────────
type Formato = {
  W: number; H: number; vertical: boolean;
  tienda: [number, number]; // dónde cae el foco de la cámara en pantalla
  texto: { x: number; y: number; w: number };
  ficha: { x: number; y: number; w: number };
  sub: number; // distancia del subtítulo al borde de abajo
  t1: number; t2: number; // tamaños de titular
};
const HORIZONTAL: Formato = {
  W: 1920, H: 1080, vertical: false, tienda: [610, 600],
  texto: { x: 1100, y: 150, w: 720 }, ficha: { x: 1100, y: 400, w: 700 }, sub: 54, t1: 104, t2: 72,
};
const VERTICAL: Formato = {
  W: 1080, H: 1920, vertical: true, tienda: [540, 560],
  texto: { x: 80, y: 930, w: 920 }, ficha: { x: 80, y: 1170, w: 920 }, sub: 220, t1: 96, t2: 76,
};

// Cámara de cada escena: qué punto del mundo se mira, dónde cae en pantalla y a qué escala.
type Cam = { foco: [number, number]; pant: [number, number]; s: number };
const camDe = (id: string, F: Formato, sub = 0): Cam => {
  const H = !F.vertical;
  const todo = (s: number, pant = F.tienda): Cam => ({ foco: TIENDA_CENTRO, pant, s });
  switch (id) {
    case "gancho": return H ? todo(1.05, [1260, 620]) : todo(0.9, [540, 560]);
    case "rafaga": return H ? todo(0.95, [700, 600]) : todo(0.88, [540, 720]);
    case "causa": return H ? todo(0.6, [380, 640]) : todo(0.55, [540, 520]);
    case "giro": return H ? todo(0.95, [1210, 520]) : todo(0.9, [540, 700]);
    case "vende": return { foco: centro("EXP-02"), pant: F.tienda, s: H ? 1.9 : 1.7 };
    case "controla": return sub === 0 ? { foco: centro("BEB-01"), pant: F.tienda, s: H ? 1.25 : 1.1 } : { foco: centro("PUN-01"), pant: F.tienda, s: H ? 2.0 : 1.8 };
    case "ordena": return { foco: centro("GON-01"), pant: F.tienda, s: H ? 1.45 : 1.25 };
    case "trato": return { foco: centro("PUN-03"), pant: H ? [1440, 720] : [600, 780], s: H ? 0.95 : 0.78 };
    case "ventas": return { foco: centro("PUN-02"), pant: F.tienda, s: H ? 2.0 : 1.8 };
    case "ganas": return H ? todo(0.85, [600, 600]) : todo(0.72, [540, 500]);
    case "cierre": return H ? todo(0.5, [960, 260]) : todo(0.55, [540, 400]);
    default: return todo(1);
  }
};

// ───────────────────────── piezas ─────────────────────────
const LOGO = (
  <>
    <path d="M 86.2 100.57 L 55.28 118.92 L 55.28 157.31 C 55.28 157.31 132.39 203.51 133.41 203.51 C 134.43 203.51 167.73 183.47 167.73 183.47 L 167.73 145.76Z" fill="#EB5844" />
    <path d="M 140.21 41.12 L 140.21 75.1 L 254.69 140.66 L 288.32 120.96 C 288.32 120.96 289.34 86.31 288.32 85.29 C 287.3 84.27 173.16 21.08 173.16 21.08Z" fill="#01A872" />
    <path d="M 228.2 140.66 L 185.05 165.12 L 185.05 201.13 L 209.51 216.08 L 255.71 189.58 L 255.71 155.27Z" fill="#FABA1B" />
  </>
);
const Logo: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <div style={{ display: "flex", alignItems: "center", gap: size * 0.4, fontFamily: FONT, fontWeight: 900, fontSize: size, letterSpacing: "0.08em", color }}>
    <svg viewBox="40 15 265 215" width={size * 1.3} height={size * 1.05}>{LOGO}</svg>RECABRA
  </div>
);

/** El único movimiento de texto de la película: las palabras suben desde el borde de su línea. */
const Titular: React.FC<{ lineas: string[]; f: number; entra: number; sale: number; size: number; color: string; peso?: number; acento?: number }> = ({ lineas, f, entra, sale, size, color, peso = 800, acento }) => {
  let k = 0;
  return (
    <div style={{ fontFamily: FONT, fontWeight: peso, fontSize: size, lineHeight: 1.06, letterSpacing: "-0.03em", color }}>
      {lineas.map((ln, li) => (
        <div key={li} style={{ overflow: "hidden", padding: "0.04em 40px 0.2em 14px", margin: "-0.04em -40px -0.2em -14px" }}>
          {ln.split(" ").map((w, wi) => {
            const t0 = entra + li * 9 + wi * 2.2;
            k++;
            const u = interpolate(f, [t0, t0 + 17], [0, 1], { ...cl, easing: ease });
            const salida = interpolate(f, [sale - 9 + li * 1.2, sale + li * 1.2], [0, 1], { ...cl, easing: Easing.in(Easing.cubic) });
            const y = lerp(108, 0, u) + salida * 108;
            return (
              <span key={wi} style={{ display: "inline-block", transform: `translateY(${y.toFixed(2)}%)`, marginRight: "0.26em", color: acento === li ? COL.am : undefined, visibility: u <= 0 ? "hidden" : "visible" }}>
                {w}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const Contador: React.FC<{ a: number; f: number; t0: number; dur?: number; fmt: (n: number) => string }> = ({ a, f, t0, dur = 24, fmt }) => {
  const u = interpolate(f, [t0, t0 + dur], [0, 1], { ...cl, easing: ease });
  const n = a * u;
  return <>{fmt(a >= 10000 ? Math.round(n / 1000) * 1000 : Math.round(n))}</>;
};
const pesos = (n: number) => `$ ${n.toLocaleString("es-CO").replace(/,/g, ".")}`;

// ───────────────────────── la película ─────────────────────────
export const Pelicula: React.FC<{ defs: Def[]; vertical?: boolean; sinLetras?: boolean }> = ({ defs, vertical, sinLetras }) => {
  const F = vertical ? VERTICAL : HORIZONTAL;
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const { escenas } = plan(defs);
  const i = Math.max(0, escenas.findIndex((e) => t >= e.t0 && t < e.t1));
  const E = escenas[i === -1 ? escenas.length - 1 : i];
  const lf = (t - E.t0) * FPS; // cuadro local de la escena
  const fin = (E.t1 - E.t0) * FPS;
  const voz0 = (E.clips[0].t - E.t0) * FPS;
  const hab = E.habla * FPS;

  // Luz de la película (0 = noche, 1 = día) y su tinta.
  const luzDe = (id: string) => (id === "ganas" || id === "cierre" ? 1 : 0);
  const ePrev = escenas[i - 1];
  const luz = lerp(ePrev ? luzDe(ePrev.id) : luzDe(E.id), luzDe(E.id), interpolate(lf, [0, 24], [0, 1], { ...cl, easing: easeIO }));
  const tinta = blend(COL.tinta, COL.tintaDia, luz);
  const tinta2 = blend(COL.tinta2, COL.tinta2Dia, luz);
  const panel = blend(COL.noche2, COL.dia2, luz);
  const borde = luz > 0.5 ? "rgba(11,17,22,.12)" : "rgba(255,255,255,.12)";

  // Cámara: de la de la escena anterior a la de esta, en 0,9 s.
  const sub = E.id === "controla" && lf > voz0 + hab * 0.5 ? 1 : 0;
  const camA = ePrev ? camDe(ePrev.id, F, ePrev.id === "controla" ? 1 : 0) : camDe(E.id, F);
  const camB = camDe(E.id, F, 0);
  let u = interpolate(lf, [0, 27], [0, 1], { ...cl, easing: easeIO });
  let cam: Cam = { foco: [lerp(camA.foco[0], camB.foco[0], u), lerp(camA.foco[1], camB.foco[1], u)], pant: [lerp(camA.pant[0], camB.pant[0], u), lerp(camA.pant[1], camB.pant[1], u)], s: lerp(camA.s, camB.s, u) };
  if (E.id === "controla") {
    const c2 = camDe("controla", F, 1);
    const k = interpolate(lf, [voz0 + hab * 0.5 - 6, voz0 + hab * 0.5 + 21], [0, 1], { ...cl, easing: easeIO });
    cam = { foco: [lerp(cam.foco[0], c2.foco[0], k), lerp(cam.foco[1], c2.foco[1], k)], pant: cam.pant, s: lerp(cam.s, c2.s, k) };
  }
  // un acercamiento lento mientras habla (dirección: hacia adentro)
  cam.s *= 1 + 0.03 * interpolate(lf, [0, fin], [0, 1], cl);

  // Planos de cerca: la cámara entra al mueble y el dibujo de cerca ocupa la pantalla.
  const RAF_L = !E.corto && E.id === "rafaga";
  const golpeL = (k: number) => (E.clips[k].t - E.t0) * FPS;
  const durL = (k: number) => E.clips[k].dur * FPS;
  const pc0 = voz0, pcd = hab - voz0; // la frase de la escena, en cuadros
  let z = 0, zMueble = "";
  const ENTRA = 24; // cuadros con el mueble marcado en rojo sobre el plano antes de que la cámara entre
  if (RAF_L) {
    const g0 = golpeL(0), g1 = golpeL(1), g2 = golpeL(2);
    z = lf < g1 ? interpolate(lf, [g0 + ENTRA, g0 + ENTRA + 16], [0, 1], { ...cl, easing: easeIO }) : interpolate(lf, [g2 - 13, g2 - 1], [1, 0], { ...cl, easing: easeIO });
    zMueble = lf < g1 ? "PUN-03" : "PUN-02";
  }
  if (E.id === "ordena") {
    z = Math.min(interpolate(lf, [6, 20], [0, 1], { ...cl, easing: easeIO }), interpolate(lf, [fin - 13, fin - 1], [1, 0], { ...cl, easing: easeIO }));
    zMueble = "GON-01";
  }
  if (z > 0) {
    const [mx, my] = centro(zMueble);
    cam = { foco: [lerp(cam.foco[0], mx, z), lerp(cam.foco[1], my, z)], pant: [lerp(cam.pant[0], F.W / 2, z), lerp(cam.pant[1], F.H / 2, z)], s: cam.s * lerp(1, 7, z * z) };
  }
  const cercaOp = interpolate(z, [0.45, 0.95], [0, 1], cl);
  const vendTrato = pc0 + pcd * 0.88;
  const aPantalla = (p: [number, number]): [number, number] => [cam.pant[0] + (p[0] - cam.foco[0]) * cam.s, cam.pant[1] + (p[1] - cam.foco[1]) * cam.s];

  // Color de cada mueble según la escena.
  const ORDEN = ["gancho", "rafaga", "causa", "giro"];
  const antesDelGiro = ORDEN.indexOf(E.id) >= 0 && E.id !== "giro";
  const iTrato = escenas.findIndex((e) => e.id === "trato");
  const RAFAGA = E.corto ? ["EXP-02", "BEB-01", "PUN-01"] : ["PUN-03", "PUN-02", "PUN-01", "GON-01"];
  const golpe = (k: number) => (E.corto ? voz0 + (hab - voz0) * (k / 3) : (E.clips[k].t - E.t0) * FPS);
  const colorDe = (m: Mueble): { c: string; brillo: number; op: number } => {
    let c = COL.apagado as string, brillo = 0, op = 1;
    if (E.id === "gancho") op = interpolate(lf, [0, 30], [0, 0.55], cl);
    if (E.id === "rafaga") {
      const k = RAFAGA.indexOf(m.id);
      if (k >= 0) {
        const g = golpe(k);
        const on = interpolate(lf, [g - 2, g + 6], [0, 1], cl);
        c = blend(COL.apagado, COL.tomado, on);
        const siguiente = k + 1 < RAFAGA.length ? golpe(k + 1) : 1e9;
        brillo = on * interpolate(lf, [siguiente, siguiente + 10], [1, 0.25], cl);
      }
    }
    if (E.id === "causa") { c = RAFAGA.slice(0, 4).includes(m.id) ? COL.tomado : COL.apagado; op = 0.35; }
    if (!antesDelGiro) {
      c = COL[m.real];
      if (E.id === "giro") {
        // el momento de la película: la tienda pasa de apagada a ordenada, en ola
        const d = (m.x + m.y) * 2.2;
        const w = interpolate(lf, [voz0 + 6 + d, voz0 + 18 + d], [0, 1], { ...cl, easing: ease });
        c = blend(COL.apagado, COL[m.real], w);
        brillo = interpolate(lf, [voz0 + 6 + d, voz0 + 14 + d, voz0 + 30 + d], [0, 0.8, 0], cl);
      }
      if (E.id === "vende" && m.id === "EXP-02") {
        const vend = voz0 + hab * 0.78;
        c = blend(COL.libre, COL.tomado, interpolate(lf, [vend, vend + 10], [0, 1], cl));
        brillo = interpolate(lf, [vend, vend + 6, vend + 26], [0, 1, 0.3], cl);
      }
      if (m.id === "PUN-03" && iTrato >= 0 && i > iTrato) c = COL.tomado;
      if (E.id === "trato" && m.id === "PUN-03") {
        c = blend(COL.libre, COL.tomado, interpolate(lf, [vendTrato, vendTrato + 10], [0, 1], cl));
        brillo = interpolate(lf, [vendTrato, vendTrato + 6, vendTrato + 26], [0, 1, 0.3], cl);
      }
      const foco = { vende: "EXP-02", controla: sub ? "PUN-01" : "BEB-01", ordena: "GON-01", ventas: "PUN-02", trato: "PUN-03" }[E.id as "vende"];
      if (foco) op = m.id === foco ? 1 : 0.32;
      if (E.id === "ganas" || E.id === "cierre") { const prevVende = true; if (prevVende && m.id === "EXP-02") c = COL.tomado; }
      if (E.id === "cierre") op = 0.45;
    }
    return { c, brillo, op };
  };

  // Altura y salto de cada mueble: la tienda se arma al empezar, cada problema late, y en el giro saltan al encenderse.
  const alza = (m: Mueble): { k: number; lift: number } => {
    let k = 1, lift = 0;
    if (i === 0) {
      const d = 3 + (m.x + m.y) * 1.5;
      k = interpolate(lf, [d, d + 18], [0, 1], { ...cl, easing: Easing.out(Easing.back(1.7)) });
    }
    if (E.id === "rafaga") {
      const j = RAFAGA.indexOf(m.id);
      if (j >= 0) { const g = golpe(j); k *= 1 + 0.22 * interpolate(lf, [g - 2, g + 4, g + 16], [0, 1, 0], { ...cl, easing: easeIO }); }
    }
    if (E.id === "giro") {
      const w0 = voz0 + 6 + (m.x + m.y) * 2.2;
      lift = 0.32 * interpolate(lf, [w0, w0 + 6, w0 + 18], [0, 1, 0], { ...cl, easing: easeIO });
    }
    if (E.id === "trato" && m.id === "PUN-03") lift = 0.3 * interpolate(lf, [vendTrato, vendTrato + 5, vendTrato + 16], [0, 1, 0], { ...cl, easing: easeIO });
    if (E.id === "vende" && m.id === "EXP-02") {
      const v = voz0 + hab * 0.78;
      lift = 0.25 * interpolate(lf, [v, v + 5, v + 16], [0, 1, 0], { ...cl, easing: easeIO });
    }
    return { k, lift };
  };

  // ── el mundo ──
  const piso = [iso(0, 0, 0), iso(13, 0, 0), iso(13, 11, 0), iso(0, 11, 0)];
  const pt = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  let mundoOp = E.id === "causa" ? interpolate(lf, [0, 15], [1, 0.5], cl) : 1;
  mundoOp *= 1 - interpolate(z, [0.55, 0.95], [0, 1], cl);
  if (E.id === "trato") mundoOp *= Math.max(1 - interpolate(lf, [0, 10], [0, 1], cl), interpolate(lf, [pc0 + pcd * 0.62, pc0 + pcd * 0.72], [0, 1], cl));
  const orden = [...MUEBLES].sort((p, q) => p.x + p.l / 2 + p.y + p.a / 2 - (q.x + q.l / 2 + q.y + q.a / 2));
  const mundo = (
    <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, opacity: mundoOp }}>
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      <g transform={`translate(${cam.pant[0] - cam.foco[0] * cam.s} ${cam.pant[1] - cam.foco[1] * cam.s}) scale(${cam.s})`}>
        <polygon points={piso.map(pt).join(" ")} fill={blend("#0E151B", "#DDE4E1", luz)} stroke={luz > 0.5 ? "rgba(11,17,22,.10)" : "rgba(255,255,255,.08)"} />
        <clipPath id="piso"><polygon points={piso.map(pt).join(" ")} /></clipPath>
        {E.id === "giro" && (() => {
          // la luz que cruza el piso: va delante de la ola que enciende los muebles
          const c = (lf - voz0 - 6) / 2.2;
          const op = interpolate(c, [-1, 2, 20, 26], [0, 1, 1, 0], cl);
          const banda = [iso(c + 0.4, -2, 0), iso(-2, c + 0.4, 0), iso(-2, c - 1.6, 0), iso(c - 1.6, -2, 0)].map(pt).join(" ");
          return op > 0 ? <polygon points={banda} fill={COL.am} opacity={0.22 * op} clipPath="url(#piso)" /> : null;
        })()}
        {Array.from({ length: 12 }, (_, k) => (
          <line key={k} x1={iso(k + 1, 0, 0)[0]} y1={iso(k + 1, 0, 0)[1]} x2={iso(k + 1, 11, 0)[0]} y2={iso(k + 1, 11, 0)[1]} stroke={luz > 0.5 ? "rgba(11,17,22,.05)" : "rgba(255,255,255,.035)"} />
        ))}
        {orden.map((m) => {
          const { c, brillo, op } = colorDe(m);
          const { k: alto, lift } = alza(m);
          const { x, y, l, a } = m;
          const h = Math.max(0.02, m.h * alto);
          const top = [iso(x, y, h), iso(x + l, y, h), iso(x + l, y + a, h), iso(x, y + a, h)];
          const izq = [iso(x, y + a, 0), iso(x + l, y + a, 0), iso(x + l, y + a, h), iso(x, y + a, h)];
          const der = [iso(x + l, y, 0), iso(x + l, y + a, 0), iso(x + l, y + a, h), iso(x + l, y, h)];
          return (
            <g key={m.id} opacity={op * Math.min(1, alto * 3)} transform={`translate(0 ${(-lift * TZ).toFixed(2)})`}>
              {brillo > 0.01 && <polygon points={top.map(pt).join(" ")} fill={c} opacity={brillo * 0.9} filter="url(#glow)" />}
              <polygon points={der.map(pt).join(" ")} fill={blend(c, "#000000", 0.38)} />
              <polygon points={izq.map(pt).join(" ")} fill={blend(c, "#000000", 0.2)} />
              <polygon points={top.map(pt).join(" ")} fill={c} />
              {/* estantes en el frente de las góndolas */}
              {m.id.startsWith("GON") && [0.33, 0.66].map((q) => (
                <line key={q} x1={iso(x, y + a, h * q)[0]} y1={iso(x, y + a, h * q)[1]} x2={iso(x + l, y + a, h * q)[0]} y2={iso(x + l, y + a, h * q)[1]} stroke="rgba(0,0,0,.25)" strokeWidth={2} />
              ))}
            </g>
          );
        })}
      </g>
    </svg>
  );

  // ── lo que se superpone a cada escena ──
  const T = F.texto, Fi = F.ficha, H = !F.vertical;
  const saleT = fin - 3;
  const Seccion: React.FC<{ n: string; lineas: string[] }> = ({ n, lineas }) => (
    <div style={{ position: "absolute", left: T.x, top: T.y, width: T.w }}>
      <div style={{ fontFamily: MONO, fontSize: H ? 22 : 26, letterSpacing: "0.2em", color: COL.am, opacity: interpolate(lf, [4, 14, saleT - 8, saleT], [0, 1, 1, 0], cl), marginBottom: 18 }}>{n}</div>
      <Titular lineas={lineas} f={lf} entra={4} sale={saleT} size={F.t2} color={tinta} />
    </div>
  );
  const FOCO: Record<string, string> = { vende: "EXP-02", controla: sub ? "PUN-01" : "BEB-01", ordena: "GON-01", ventas: "PUN-02" };
  const Ficha: React.FC<{ children: React.ReactNode; entra?: number; y?: number }> = ({ children, entra = 16, y }) => {
    const top = y ?? Fi.y;
    const v = interpolate(lf, [entra, entra + 16], [0, 1], { ...cl, easing: ease });
    const s = interpolate(lf, [saleT - 9, saleT], [1, 0], cl);
    const foco = FOCO[E.id];
    // la línea que une el mueble con su ficha: se dibuja del mueble hacia la ficha
    let linea: React.ReactNode = null;
    if (foco) {
      const [mx, my] = aPantalla(centro(foco));
      const [fx, fy] = H ? [Fi.x, top + 46] : [Fi.x + 110, top];
      const d = interpolate(lf, [entra - 12, entra + 2], [0, 1], { ...cl, easing: ease });
      const len = Math.hypot(fx - mx, fy - my);
      linea = (
        <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, opacity: s }}>
          <line x1={mx} y1={my} x2={fx} y2={fy} stroke={COL.am} strokeWidth={3} strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - d)} opacity={0.85} />
          <circle cx={mx} cy={my} r={9 * interpolate(lf, [entra - 14, entra - 8], [0, 1], { ...cl, easing: Easing.out(Easing.back(2)) })} fill={COL.am} />
        </svg>
      );
    }
    return (
      <>
        {linea}
        <div style={{ position: "absolute", left: Fi.x, top, width: Fi.w, background: panel, border: `1px solid ${borde}`, borderRadius: 22, padding: H ? "26px 30px" : "26px 32px", fontFamily: FONT, color: tinta, fontSize: H ? 30 : 32, opacity: Math.min(1, v * 1.4) * s, transform: H ? `translateX(${((1 - v) * -40).toFixed(2)}px) scale(${(0.96 + 0.04 * v).toFixed(4)})` : `translateY(${((1 - v) * -30).toFixed(2)}px) scale(${(0.96 + 0.04 * v).toFixed(4)})`, transformOrigin: H ? "0% 20%" : "20% 0%", boxShadow: "0 30px 80px rgba(0,0,0,.35)" }}>
          {children}
        </div>
      </>
    );
  };
  const aparece = (t0: number, d = 10) => interpolate(lf, [t0, t0 + d], [0, 1], { ...cl, easing: ease });
  const Fila: React.FC<{ k: string; v: React.ReactNode; color?: string; en: number }> = ({ k, v, color, en }) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: `${(10 * aparece(en - 6, 8)).toFixed(2)}px 0`, maxHeight: (aparece(en - 6, 8) * (H ? 60 : 64)).toFixed(2) + "px", overflow: "hidden", borderTop: aparece(en - 6, 8) > 0 ? `1px solid ${borde}` : "none", opacity: aparece(en), transform: `translateY(${((1 - aparece(en)) * 10).toFixed(2)}px)` }}>
      <span style={{ color: tinta2 }}>{k}</span><span style={{ fontFamily: MONO, color: color ?? tinta, fontWeight: 600 }}>{v}</span>
    </div>
  );
  const marca = (p: number) => voz0 + hab * p; // un momento de la frase (0 a 1)

  let capa: React.ReactNode = null;
  switch (E.id) {
    case "gancho":
      capa = (
        <div style={{ position: "absolute", left: H ? 150 : 80, top: H ? 300 : 960, width: H ? 1250 : 920 }}>
          <Titular lineas={H ? ["Cada espacio de tu", "supermercado puede", "producir."] : ["Cada espacio de", "tu supermercado", "puede producir."]} f={lf} entra={voz0} sale={saleT} size={F.t1} color={tinta} />
          <div style={{ height: 36 }} />
          <Titular lineas={["¿Sabes cuánto está", "produciendo hoy?"]} f={lf} entra={marca(0.55)} sale={saleT} size={F.t1 * 0.62} color={COL.am} peso={700} />
        </div>
      );
      break;
    case "rafaga": {
      const textos = E.corto ? ["Vacío", "Vencido", "¿Montado?"] : ["", "", "«Pagué y nunca me montaron»", "Cada tienda la surte a su manera"];
      capa = (
        <>
          {RAFAGA.map((id, k) => {
            if (!textos[k]) return null;
            const g = golpe(k);
            const [px, py] = aPantalla(centro(id));
            const v = interpolate(lf, [g, g + 10], [0, 1], { ...cl, easing: ease });
            const siguiente = k + 1 < RAFAGA.length ? golpe(k + 1) : 1e9;
            const dim = interpolate(lf, [siguiente - 4, siguiente + 4], [1, 0], cl);
            const izq = H ? px > 900 : px > 540;
            return (
              <div key={id} style={{ position: "absolute", left: px, top: py - 40, transform: `translate(${izq ? "-100%" : "0"}, -100%) translateX(${izq ? -24 : 24}px)`, opacity: v * dim * interpolate(lf, [saleT - 10, saleT], [1, 0], cl) }}>
                <div style={{ background: COL.tomado, color: "#fff", fontFamily: FONT, fontWeight: 700, fontSize: H ? 30 : 34, padding: "12px 20px", borderRadius: 14, whiteSpace: "nowrap", maxWidth: H ? 620 : 640, transformOrigin: izq ? "100% 100%" : "0% 100%", transform: `scale(${interpolate(lf, [g, g + 12], [0.5, 1], { ...cl, easing: Easing.out(Easing.back(1.8)) }).toFixed(4)})` }}>
                  <div style={{ fontFamily: MONO, fontSize: H ? 18 : 21, opacity: 0.85, letterSpacing: "0.08em" }}>{id}</div>
                  {textos[k]}
                </div>
              </div>
            );
          })}
          {RAF_L && cercaOp > 0 && (() => {
            const g1 = golpeL(1);
            const w = interpolate(lf, [g1 - 7, g1 + 5], [0, 1], { ...cl, easing: easeIO });
            return (
              <div style={{ position: "absolute", inset: 0, opacity: cercaOp, transform: `scale(${lerp(0.7, 1, cercaOp).toFixed(4)})` }}>
                {w < 1 && <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, transform: `translateX(${(-w * F.W).toFixed(1)}px)` }} dangerouslySetInnerHTML={{ __html: cercaVacia(lf, golpeL(0) + ENTRA + 10, 2 * FPS, F.vertical) }} />}
                {w > 0 && <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, transform: `translateX(${((1 - w) * F.W).toFixed(1)}px)` }} dangerouslySetInnerHTML={{ __html: cercaVencido(lf, golpeL(1), durL(1), F.vertical) }} />}
              </div>
            );
          })()}
        </>
      );
      break;
    }
    case "trato": {
      const op1 = interpolate(lf, [0, 10], [0, 1], cl) * interpolate(lf, [pc0 + pcd * 0.6, pc0 + pcd * 0.68], [1, 0], cl);
      const op2 = interpolate(lf, [pc0 + pcd * 0.6, pc0 + pcd * 0.68], [0, 1], cl) * interpolate(lf, [saleT - 8, saleT], [1, 0], cl);
      const [sx, sy] = aPantalla(centro("PUN-03"));
      capa = (
        <>
          {op1 > 0 && <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, opacity: op1, transform: `scale(${lerp(1.04, 1, interpolate(lf, [0, 14], [0, 1], { ...cl, easing: ease })).toFixed(4)})` }} dangerouslySetInnerHTML={{ __html: cercaMesa(lf, pc0, pcd, F.vertical, !!E.corto) }} />}
          {op2 > 0 && <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, opacity: op2 }} dangerouslySetInnerHTML={{ __html: cercaApreton(lf, pc0, pcd, F.vertical) }} />}
          {lf >= vendTrato && (
            <div style={{ position: "absolute", left: sx, top: sy - (H ? 90 : 80), transform: `translate(-50%, -100%) rotate(-8deg) scale(${interpolate(lf, [vendTrato, vendTrato + 8], [1.8, 1], { ...cl, easing: Easing.out(Easing.cubic) }).toFixed(4)})`, opacity: interpolate(lf, [vendTrato, vendTrato + 5], [0, 1], cl) * interpolate(lf, [saleT - 8, saleT], [1, 0], cl), padding: "6px 18px", border: `4px solid ${COL.tomado}`, color: COL.tomado, background: "rgba(4,7,10,.85)", borderRadius: 10, fontFamily: FONT, fontWeight: 900, fontSize: H ? 40 : 44, letterSpacing: "0.08em", whiteSpace: "nowrap" }}>VENDIDO</div>
          )}
        </>
      );
      break;
    }
    case "causa": {
      const filas: [string, string, string][] = [["PUN-01", "¿Bebidas?", "¿feb?"], ["GON-04", "—", "??"], ["BEB-01", "venció…", "¿cobrado?"], ["EXP-02", "", ""], ["GON-01", "cada tienda", "—"]];
      capa = (
        <>
          <div style={{ position: "absolute", left: H ? 1060 : 80, top: H ? 170 : 1000, width: H ? 760 : 920 }}>
            <Titular lineas={["Una hoja de cálculo", "y la memoria", "de una persona."]} f={lf} entra={marca(0.3)} sale={saleT} size={F.t2} color={tinta} />
          </div>
          <div style={{ position: "absolute", left: H ? 1060 : 80, top: H ? 520 : 1350, width: H ? 760 : 920, background: "#0E151B", border: "1px solid rgba(255,255,255,.12)", borderRadius: 14, padding: 18, fontFamily: MONO, fontSize: H ? 24 : 28, color: COL.tinta2, opacity: aparece(4) * interpolate(lf, [saleT - 10, saleT], [1, 0], cl) }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr 1fr", gap: "0 18px" }}>
              {["A", "B", "C"].map((h) => <span key={h} style={{ color: "#4A5C68", paddingBottom: 6 }}>{h}</span>)}
              {filas.flatMap((r, ri) => r.map((c, ci) => (
                <span key={`${ri}${ci}`} style={{ borderTop: "1px solid rgba(255,255,255,.07)", padding: "8px 0", opacity: aparece(8 + ri * 5 + ci * 2, 6), color: c.includes("?") ? COL.parte : undefined }}>{c || " "}</span>
              )))}
            </div>
          </div>
        </>
      );
      break;
    }
    case "giro": {
      const ley: [Estado, string][] = [["libre", "Libre"], ["parte", "Disponible en parte"], ["tomado", "Tomado"], ["casa", "De la casa"]];
      capa = (
        <>
          <div style={{ position: "absolute", left: H ? 150 : 80, top: H ? 120 : 160, opacity: aparece(voz0) * interpolate(lf, [saleT - 8, saleT], [1, 0], cl) }}><Logo size={H ? 40 : 48} color={tinta} /></div>
          <div style={{ position: "absolute", left: H ? 150 : 80, right: H ? 150 : 80, bottom: H ? 150 : 520, textAlign: H ? "left" : "left" }}>
            <Titular lineas={H ? ["Todo lo que se exhibe,", "en un solo plano."] : ["Todo lo que", "se exhibe, en", "un solo plano."]} f={lf} entra={marca(0.45)} sale={saleT} size={F.t2} color={tinta} acento={H ? 1 : 2} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 28px", marginTop: 26, fontFamily: FONT, fontSize: H ? 24 : 30, color: tinta2 }}>
              {ley.map(([k, txt], j) => (
                <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 10, opacity: aparece(marca(0.75) + j * 4) * interpolate(lf, [saleT - 8, saleT], [1, 0], cl) }}>
                  <span style={{ width: 18, height: 18, borderRadius: 4, background: COL[k] }} />{txt}
                </span>
              ))}
            </div>
          </div>
        </>
      );
      break;
    }
    case "vende": {
      const vend = marca(0.78);
      capa = (
        <>
          <Seccion n="1 · VENDE" lineas={E.corto ? ["Vende cada espacio"] : ["Ningún espacio", "sin vender"]} />
          <Ficha y={E.corto ? Fi.y - 80 : Fi.y}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontFamily: MONO, fontWeight: 700 }}>EXP-02 · Exhibidor</span>
              <span style={{ color: lf < vend ? COL.libre : COL.tomado, fontWeight: 700 }}>{lf < vend ? "● Libre en diciembre" : "● Vendido"}</span>
            </div>
            <div style={{ display: "flex", gap: 10, marginBottom: 14, opacity: aparece(26) }}>
              {["Hoy", "Diciembre", "Escolar"].map((c, j) => {
                const act = j === (lf < marca(0.3) ? 0 : 1);
                return <span key={c} style={{ padding: "6px 16px", borderRadius: 99, border: `1px solid ${act ? COL.am : borde}`, background: act ? COL.am : "transparent", color: act ? COL.noche : tinta2, fontSize: H ? 22 : 27, fontWeight: 600 }}>{c}</span>;
              })}
            </div>
            <Fila k="Tu tarifa" v={<><Contador a={1300000} f={lf} t0={marca(0.42)} fmt={pesos} /> / mes</>} en={marca(0.4)} />
            <Fila k="Proveedor" v="Bebidas (ejemplo)" en={vend - 4} />
            <Fila k="Contrato" v="hasta 28 feb 2027" color={COL.tomado} en={vend + 2} />
            {lf >= vend && (
              <div style={{ position: "absolute", right: 26, top: -26, padding: "6px 18px", border: `4px solid ${COL.tomado}`, color: COL.tomado, background: panel, borderRadius: 10, fontWeight: 900, fontSize: H ? 34 : 38, letterSpacing: "0.08em", transform: `rotate(-8deg) scale(${interpolate(lf, [vend, vend + 8], [1.8, 1], { ...cl, easing: Easing.out(Easing.cubic) }).toFixed(4)})`, opacity: interpolate(lf, [vend, vend + 5], [0, 1], cl) }}>VENDIDO</div>
            )}
          </Ficha>
        </>
      );
      break;
    }
    case "controla": {
      const corte = marca(0.5);
      const dias = Math.max(0, Math.round(interpolate(lf, [voz0 + 4, corte - 6], [34, 0], cl)));
      const avisos = [30, 15, 6];
      const p1 = interpolate(lf, [corte - 8, corte], [1, 0], cl);
      const p2 = aparece(corte - 1, 10);
      capa = (
        <>
          <Seccion n="2 · CONTROLA" lineas={["Que nada", "se te pase"]} />
          <Ficha>
            <div style={{ opacity: p1, display: p1 > 0 && p2 <= 0 ? "block" : "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontFamily: MONO, fontWeight: 700 }}>BEB-01 · Nevera</span><span style={{ color: tinta2 }}>vence el 30 dic 2026</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 16, margin: "14px 0 6px" }}>
                <span style={{ fontSize: H ? 92 : 110, fontWeight: 800, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums", color: dias <= 6 ? COL.tomado : tinta }}>{dias}</span>
                <span style={{ color: tinta2 }}>días para vencer</span>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {avisos.map((a) => {
                  const on = dias <= a;
                  const fa = voz0 + 4 + ((34 - a) / 34) * (corte - 10 - voz0);
                  const sc = on ? interpolate(lf, [fa, fa + 10], [0.7, 1], { ...cl, easing: Easing.out(Easing.back(2.2)) }) : 0.96;
                  return <span key={a} style={{ display: "inline-block", padding: "8px 16px", borderRadius: 12, background: on ? COL.am : "transparent", border: `1px solid ${on ? COL.am : borde}`, color: on ? COL.noche : tinta2, fontWeight: 600, fontSize: H ? 22 : 27, transform: `scale(${sc.toFixed(4)})` }}>✉ Aviso a {a} días</span>;
                })}
              </div>
            </div>
            {p2 > 0 && (
              <div style={{ opacity: p2 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                  <span style={{ fontFamily: MONO, fontWeight: 700, whiteSpace: "nowrap" }}>PUN-01 · Punta</span><span style={{ color: tinta2, whiteSpace: "nowrap" }}>sede EJEMPLO</span>
                </div>
                <div style={{ height: H ? 150 : 190, borderRadius: 14, overflow: "hidden", position: "relative", background: "#1A242C" }}>
                  {/* la foto del montaje, dibujada: la punta con sus productos */}
                  {Array.from({ length: 4 }, (_, r) => (
                    <div key={r} style={{ position: "absolute", left: "12%", right: "12%", top: `${12 + r * 21}%`, height: "15%", display: "flex", gap: 6 }}>
                      {Array.from({ length: 9 }, (_, q) => <div key={q} style={{ flex: 1, borderRadius: 3, background: [COL.tomado, COL.am, COL.libre, "#6B8FD6"][(r + q) % 4], opacity: interpolate(lf, [corte + 8 + q * 1.2 + r * 3, corte + 14 + q * 1.2 + r * 3], [0, 0.9], cl) }} />)}
                    </div>
                  ))}
                  <div style={{ position: "absolute", left: 12, bottom: 10, fontFamily: MONO, fontSize: H ? 18 : 22, color: "#fff", background: "rgba(0,0,0,.5)", padding: "4px 10px", borderRadius: 8 }}>foto · 2 dic 2026 · 10:42 · Luis</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
                  <span style={{ color: COL.libre, fontWeight: 700 }}>✓ Montado</span>
                  <span style={{ padding: "8px 18px", borderRadius: 12, fontWeight: 700, fontSize: H ? 24 : 29, background: lf > marca(0.9) ? COL.libre : "transparent", border: `1px solid ${lf > marca(0.9) ? COL.libre : borde}`, color: lf > marca(0.9) ? COL.noche : tinta }}>{lf > marca(0.9) ? "Verificado" : "Verificar"}</span>
                </div>
              </div>
            )}
          </Ficha>
        </>
      );
      break;
    }
    case "ordena": {
      capa = cercaOp > 0 ? (
        <svg width={F.W} height={F.H} style={{ position: "absolute", inset: 0, opacity: cercaOp * interpolate(lf, [saleT - 8, saleT], [1, 0], cl), transform: `scale(${lerp(0.7, 1, cercaOp).toFixed(4)})` }} dangerouslySetInnerHTML={{ __html: cercaPlanograma(lf, pc0, pcd, F.vertical, !!E.corto) }} />
      ) : null;
      break;
    }
    case "ventas":
      capa = (
        <>
          <Seccion n="A PEDIDO · CON SIESA" lineas={["¿Cobras", "por ventas?"]} />
          <Ficha>
            <div style={{ fontFamily: MONO, fontSize: H ? 20 : 24, letterSpacing: "0.12em", color: tinta2, marginBottom: 8 }}>CORTE PROPUESTO · PUN-02</div>
            <Fila k="Venta bruta" v={<Contador a={4200000} f={lf} t0={marca(0.4)} fmt={pesos} />} en={marca(0.38)} />
            <Fila k="− Descuentos" v={<>− <Contador a={200000} f={lf} t0={marca(0.5)} fmt={pesos} /></>} en={marca(0.48)} />
            <Fila k="= Base" v={pesos(4000000)} en={marca(0.6)} />
            <Fila k="× 5 % a cobrar" v={<Contador a={200000} f={lf} t0={marca(0.7)} fmt={pesos} />} color={COL.am} en={marca(0.68)} />
            <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
              <span style={{ padding: "8px 18px", borderRadius: 12, fontWeight: 700, background: lf > marca(0.92) ? COL.libre : "transparent", border: `1px solid ${lf > marca(0.92) ? COL.libre : borde}`, color: lf > marca(0.92) ? COL.noche : tinta2, fontSize: H ? 24 : 29 }}>{lf > marca(0.92) ? "✓ Guardado" : "Revisar y guardar"}</span>
            </div>
          </Ficha>
        </>
      );
      break;
    case "ganas": {
      const cifras: [string, React.ReactNode, string][] = [
        ["Ocupación", <><Contador a={35} f={lf} t0={marca(0.25)} fmt={(n) => String(n)} /> %</>, "8 de 23 espacios con contrato"],
        ["Ingreso del mes", <Contador a={9800000} f={lf} t0={marca(0.3)} fmt={pesos} />, "contratado"],
        ["Por vencer", <Contador a={3} f={lf} t0={marca(0.55)} dur={12} fmt={(n) => String(n)} />, "en los próximos 30 días"],
        ["Montajes", <Contador a={2} f={lf} t0={marca(0.75)} dur={12} fmt={(n) => String(n)} />, "por verificar"],
      ];
      capa = (
        <div style={{ position: "absolute", left: H ? 1120 : 80, top: H ? 170 : 930, width: H ? 680 : 920, fontFamily: FONT, color: tinta }}>
          {cifras.map(([k, v, d], j) => {
            const en = [0.22, 0.28, 0.52, 0.72][j];
            return (
              <div key={k} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 20, padding: H ? "16px 0" : "18px 0", borderTop: `1px solid ${borde}`, opacity: aparece(marca(en)) * interpolate(lf, [saleT - 10, saleT], [1, 0], cl) }}>
                <div><div style={{ fontSize: H ? 30 : 36, fontWeight: 600 }}>{k}</div><div style={{ fontSize: H ? 21 : 26, color: tinta2 }}>{d}</div></div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: H ? 64 : 72, fontWeight: 800, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{v}</div>
                  {j === 0 && <div style={{ width: H ? 220 : 260, height: 10, borderRadius: 6, background: borde, overflow: "hidden", marginLeft: "auto" }}><div style={{ height: "100%", width: `${35 * interpolate(lf, [marca(0.25), marca(0.25) + 24], [0, 1], { ...cl, easing: ease })}%`, background: COL.libre }} /></div>}
                </div>
              </div>
            );
          })}
        </div>
      );
      break;
    }
    case "cierre":
      capa = (
        <div style={{ position: "absolute", left: 0, right: 0, top: H ? 430 : 760, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: H ? 34 : 44, padding: "0 80px" }}>
          <div style={{ opacity: aparece(4, 16), transform: `scale(${lerp(0.92, 1, aparece(4, 16))})` }}><Logo size={H ? 64 : 72} color={tinta} /></div>
          {!E.corto && <Titular lineas={H ? ["Que ningún espacio de tu tienda deje", "de producir sin que te enteres."] : ["Que ningún espacio", "de tu tienda deje", "de producir sin", "que te enteres."]} f={lf} entra={voz0} sale={1e9} size={H ? 58 : 66} color={tinta} />}
          <div style={{ opacity: aparece(E.corto ? voz0 : marca(0.62)), fontFamily: FONT, fontWeight: 800, fontSize: H ? 64 : 80, letterSpacing: "-0.03em", color: tinta, position: "relative" }}>
            Empieza gratis.
            <div style={{ position: "absolute", left: 0, bottom: -6, height: 10, borderRadius: 6, background: COL.am, width: `${interpolate(lf, [(E.corto ? voz0 : marca(0.62)) + 8, (E.corto ? voz0 : marca(0.62)) + 24], [0, 100], { ...cl, easing: ease })}%` }} />
          </div>
          <div style={{ opacity: aparece((E.corto ? voz0 : marca(0.75)) + 6), fontFamily: FONT, fontSize: H ? 30 : 38, color: tinta2 }}>Dibuja tu plano y recorre una sede de ejemplo.</div>
        </div>
      );
      break;
  }

  // ── subtítulos: la frase en trozos cortos, al ritmo de la voz ──
  // Subtítulos: una sola caja que se queda mientras Alex habla (no se apaga entre frases);
  // sólo el texto cambia, con un fundido corto. La frase va en trozos cortos, al ritmo de la voz.
  let subtitulo: string | null = null, subOp = 0, textoOp = 1;
  {
    const todos = escenas.flatMap((e) => e.clips);
    const ventana = todos.map((c, k) => ({ c, a: c.t, b: k + 1 < todos.length ? Math.min(todos[k + 1].t, c.t + c.dur + 0.6) : c.t + c.dur + 0.6 }));
    const k = ventana.findIndex((w) => t >= w.a && t < w.b);
    if (k >= 0) {
      const { c } = ventana[k];
      // tramo continuo de frases: la caja entra al principio y sale al final del tramo
      let r0 = k, r1 = k;
      while (r0 > 0 && ventana[r0 - 1].b >= ventana[r0].a - 0.001) r0--;
      while (r1 + 1 < ventana.length && ventana[r1].b >= ventana[r1 + 1].a - 0.001) r1++;
      subOp = Math.min(interpolate(t, [ventana[r0].a - 0.05, ventana[r0].a + 0.12], [0, 1], cl), interpolate(t, [ventana[r1].b - 0.18, ventana[r1].b], [1, 0], cl));
      const trozos: string[] = [];
      for (const p of c.texto.split(/(?<=[:.?,])\s+/)) {
        const last = trozos[trozos.length - 1];
        if (last && (last + " " + p).length <= (H ? 58 : 34)) trozos[trozos.length - 1] = last + " " + p;
        else trozos.push(p);
      }
      const total = trozos.reduce((acc, x) => acc + x.length, 0);
      const pos = Math.min(total - 0.01, ((t - c.t) / c.dur) * total);
      let acc = 0;
      for (const x of trozos) {
        if (pos < acc + x.length) { subtitulo = x; textoOp = interpolate(t - (c.t + (acc / total) * c.dur), [0, 0.12], [0.2, 1], cl); break; }
        acc += x.length;
      }
    }
  }

  const fondo = blend(COL.noche, COL.dia, luz);
  const tonoProblema = E.id === "rafaga" || E.id === "causa" ? 1 : 0;
  return (
    <AbsoluteFill style={{ background: fondo, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(${F.W * 0.6}px ${F.H * 0.55}px at ${sinLetras ? 57 : 70}% 10%, ${tonoProblema ? "rgba(244,84,78,.10)" : luz > 0.5 ? "rgba(255,208,40,.0)" : "rgba(255,208,40,.08)"}, transparent 65%)` }} />
      {sinLetras ? <AbsoluteFill style={{ transform: "translateX(-250px)" }}>{mundo}</AbsoluteFill> : mundo}
      {!sinLetras && capa}
      {!sinLetras && <div style={{ position: "absolute", right: H ? 40 : 40, top: H ? 34 : 60, fontFamily: MONO, fontSize: H ? 16 : 20, letterSpacing: "0.16em", color: tinta2, opacity: 0.8 }}>EJEMPLO</div>}
      {!sinLetras && subtitulo && subOp > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: F.sub, display: "flex", justifyContent: "center", opacity: subOp }}>
          <div style={{ maxWidth: F.W - 160, fontFamily: FONT, fontWeight: 600, fontSize: H ? 36 : 44, lineHeight: 1.25, color: "#F2F5F3", background: "rgba(4,7,10,.78)", borderRadius: 14, padding: "10px 24px", textAlign: "center" }}>
            <span style={{ opacity: textoOp }}>{subtitulo}</span>
          </div>
        </div>
      )}
      {escenas.flatMap((e) => e.clips).map((c, k) => (
        <Sequence key={k} from={Math.round(c.t * FPS)}><Audio src={staticFile(`v2/${c.voz}.wav`)} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
