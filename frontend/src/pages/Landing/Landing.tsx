import type React from "react";
import { BLOQUES, CAJAS, HEXAGONO, LETRAS, TRIANGULO } from "../../components/Marca/trazos";
import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import PlanoIsometrico, { PlanoEnTabla } from "./PlanoIsometrico";
import { MiniMorfo, SalaPasos } from "./Miniaturas";
import SeccionVideo from "./SeccionVideo";
import { pesos } from "./datos";
import { PUBLICO } from "./entorno";
import { quieto } from "./motor";
import "./landing.css";

/**
 * La landing pública de RECABRA — `/` para quien NO tiene sesión.
 *
 * Es la dirección **E · «La fusión»** del taller de diseño
 * (`features/landing/outputs/opciones/E-fusion/`), elegida por el dueño: la
 * estructura y la densidad de C con el gesto de A concentrado donde vale.
 * Ocho secciones; la cámara sobre el plano vive sólo en dos —el hero y «Lo que
 * hace»— y en el momento corto de «Cómo se arranca». El resto es estático y se
 * lee a la velocidad que quiera el lector.
 *
 * Quien tiene sesión no pasa por acá: `App.tsx` lo manda a su supermercado o a
 * `/plataforma`, como siempre. El login vive en `/login`, con `?invitacion=`,
 * el deep link de montaje y todo lo demás intacto.
 *
 * REGLAS DE ESTA PÁGINA (no son cosméticas):
 *  · Es pública: **cero llamadas a `/api/*`**. El plano isométrico es un
 *    supermercado inventado sembrado en `datos.ts`; ningún cliente real toca
 *    esta pantalla.
 *  · Cero recursos externos: sin fuentes web, sin imágenes, sin scripts de
 *    terceros. Entra tal cual bajo la CSP de Fase 3 y el LCP es el `<h1>`.
 *  · El texto es el de `features/landing/outputs/copy.md`. Desde el
 *    2026-11-23 la voz es ESPAÑOL NEUTRO (decisión del dueño): impersonal o de
 *    «tú», sin voseo ni regionalismos, y cada afirmación revisada contra el
 *    producto de hoy. Si un texto no entra en su espacio, se pide el recorte
 *    allá: el copy tiene una sola fuente.
 *  · **Llega dibujada en el HTML** (`scripts/sitio/generar.mjs` la renderiza
 *    en el build y `main.tsx` la hidrata). Por eso el PRIMER render no puede
 *    depender del navegador: nada de `localStorage`, `window` ni la fecha de
 *    hoy al dibujar — eso entra después, en un efecto. Un texto distinto entre
 *    el servidor y el navegador rompe la hidratación.
 *  · `prefers-reduced-motion` no apaga nada: deja la cámara **quieta**. Los
 *    encuadres siguen cambiando al bajar, pero de golpe; las capas de prueba
 *    aparecen igual. Nadie pierde una sola prueba visual.
 */

const LLAVE_TEMA = "recabra-tema-landing";

/** «Crear mi cuenta» / «Ya tengo cuenta» abren el ingreso ENCIMA de la
 *  portada (la hoja la monta `App.tsx`, que es quien conoce el login: esta
 *  página sigue sin importar ni sesión ni API). El `href` queda de respaldo
 *  para el clic con modificadores, el botón del medio y quien no tenga JS. */
function irA(modo: "login" | "registro") {
  return (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent("recabra:ingresar", { detail: modo }));
  };
}

type Tema = "claro" | "oscuro";

/** El oscuro es el modo de la casa: es la estética que se está proponiendo.
 *  El claro está entero y a un clic, y queda recordado. */
function temaGuardado(): Tema {
  try {
    return window.localStorage.getItem(LLAVE_TEMA) === "claro" ? "claro" : "oscuro";
  } catch {
    return "oscuro";
  }
}

/** Antes del primer pintado en el navegador; al dibujar en Node, nada (ahí
 *  `useLayoutEffect` sólo sabe quejarse). Se pregunta por un DOM de verdad:
 *  las pruebas ponen un `window` de mentira para poder dibujar la página. */
const usarEfectoDeMaqueta =
  typeof document !== "undefined" && typeof document.createElement === "function" ? useLayoutEffect : useEffect;

/** El año del pie mientras no corre el navegador: el HTML servido y el primer
 *  render tienen que decir lo mismo, así que no se le pregunta al reloj. */
const ANIO_DEL_BUILD = 2026;

/* ── piezas sueltas ───────────────────────────────────────────────────────── */

/** El cubo isométrico con las tres caras del estado. Va en línea (nada de un
 *  `.svg` externo, por la CSP). */
/** El logo (2026-12-01): los bloques en el hexágono y el nombre, del archivo
 *  del dueño (`components/Marca/trazos.ts`). El contorno y las letras toman
 *  `currentColor` (`.lp .mark`, `landing.css`): blanco en oscuro, azul de la
 *  marca en claro. Las páginas de contenido recortan estos dos `<svg>` de la
 *  portada ya dibujada (`scripts/sitio/generar.mjs`): no cambiar sus clases. */
function Marca() {
  return (
    <>
      <svg className="mark__glyph" viewBox={CAJAS.simbolo} aria-hidden="true" focusable="false">
        {BLOQUES.map((b) => <path key={b.color} d={b.d} fill={b.color} />)}
        <path d={HEXAGONO} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <svg className="mark__letras" viewBox={CAJAS.letras} aria-hidden="true" focusable="false">
        {LETRAS.map((d, i) => <path key={i} d={d} fill="currentColor" />)}
        <path d={TRIANGULO.d} fill={TRIANGULO.color} />
      </svg>
    </>
  );
}

/** Un icono del pliego de símbolos de abajo. */
function Ico({ n, tam = 17 }: { n: string; tam?: number }) {
  return <svg width={tam} height={tam} aria-hidden="true"><use href={`#lp-i-${n}`} /></svg>;
}

/**
 * Una cifra que sube al entrar en cuadro.
 *
 * El valor final está en el HTML desde el primer pintado —no un `0` que sólo
 * se convierte en cifra si corre el JavaScript—: la animación lo baja a cero y
 * lo vuelve a subir cuando la cifra entra en pantalla. Con movimiento
 * reducido, ni eso: se queda como está.
 */
function Contador({ hasta, sufijo = "", plata = false, className, inmediato = false }: {
  hasta: number;
  sufijo?: string;
  plata?: boolean;
  className?: string;
  inmediato?: boolean;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const final = (plata ? pesos(hasta) : String(hasta)) + sufijo;

  useEffect(() => {
    const nodo = ref.current;
    if (!nodo || quieto()) return;
    let vivo = true;
    const correr = () => {
      const t0 = performance.now();
      const paso = (t: number) => {
        if (!vivo) return;
        const u = Math.min(1, (t - t0) / 1100);
        const e = 1 - Math.pow(1 - u, 4);
        const v = hasta * e;
        nodo.textContent = (plata ? pesos(v) : String(Math.round(v))) + sufijo;
        if (u < 1) requestAnimationFrame(paso);
      };
      nodo.textContent = (plata ? pesos(0) : "0") + sufijo;
      requestAnimationFrame(paso);
    };
    if (inmediato || !("IntersectionObserver" in window)) {
      correr();
      return () => { vivo = false; };
    }
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      correr();
    }, { threshold: 0.4 });
    io.observe(nodo);
    return () => { vivo = false; io.disconnect(); };
  }, [hasta, sufijo, plata, inmediato]);

  return <b className={className} ref={ref}>{final}</b>;
}

/** El conector que nombra, literal, el título de la sección siguiente. */
function Gancho({ n, titulo, a }: { n: string; titulo: string; a: string }) {
  return (
    <a className="hook rv" href={a}>
      <span className="hook__n">{n}</span>
      <span className="hook__t">{titulo}</span>
      <span className="hook__arrow"><Ico n="down" /></span>
    </a>
  );
}

/* ── la página ────────────────────────────────────────────────────────────── */

/** `ingreso`: el formulario de ingreso, que `App.tsx` pasa armado cuando la
 *  portada pidió entrar. Vive en la tarjeta del hero, al lado del plano, que
 *  sigue vivo: esta página no sabe qué hay adentro (ni sesión ni API). */
export default function Landing({ ingreso }: { ingreso?: ReactNode } = {}) {
  const raizRef = useRef<HTMLDivElement | null>(null);
  const progRef = useRef<HTMLElement | null>(null);
  const anilloRef = useRef<SVGCircleElement | null>(null);
  /* Arranca en «oscuro», que es lo que trae el HTML servido, y recién después
     —antes del primer pintado— toma el tema guardado. Quien tiene «claro» no ve
     un destello: `assets/arranque-*.js` ya lo dejó puesto en el `<html>` y el
     CSS de los tokens claros también lo lee de ahí. */
  const [tema, setTema] = useState<Tema>("oscuro");
  usarEfectoDeMaqueta(() => { setTema(temaGuardado()); }, []);
  const [perfil, setPerfil] = useState<"g" | "t" | "p">("g");
  const [temporada, setTemporada] = useState(0);
  const [foto, setFoto] = useState(false);
  const [aviso, setAviso] = useState("");
  const [estados, setEstados] = useState(0);

  /* El tema se escribe en el `<html>` (para el fondo de la página) y en la
     raíz de la landing (para los tokens). Al desmontar se limpia: la
     aplicación de adentro tiene su propio tema y no se entera de este. */
  usarEfectoDeMaqueta(() => {
    const html = document.documentElement;
    html.classList.add("lp-activa");
    html.dataset.lpTema = tema;
    return () => {
      html.classList.remove("lp-activa");
      delete html.dataset.lpTema;
    };
  }, [tema]);

  /* El pedido de ingreso puede venir del pie o de la barra: la tarjeta que lo
     muestra es la del hero, así que la página sube hasta ahí. */
  useEffect(() => {
    if (!ingreso) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: quieto ? "auto" : "smooth" });
  }, [ingreso]);

  const cambiarTema = useCallback(() => {
    setTema((t) => {
      const siguiente: Tema = t === "oscuro" ? "claro" : "oscuro";
      try {
        window.localStorage.setItem(LLAVE_TEMA, siguiente);
      } catch {
        /* si no se puede guardar, el cambio vale para esta visita */
      }
      return siguiente;
    });
  }, []);

  /* Movimiento reducido y puntero grueso: se anotan en la raíz de la landing
     y el CSS decide. Se escuchan en vivo porque las dos cosas cambian. */
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const mr = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mc = window.matchMedia("(pointer:coarse)");
    const marcar = () => {
      raiz.setAttribute("data-reducido", mr.matches ? "1" : "0");
      raiz.setAttribute("data-coarse", mc.matches ? "1" : "0");
    };
    marcar();
    mr.addEventListener("change", marcar);
    mc.addEventListener("change", marcar);
    return () => {
      mr.removeEventListener("change", marcar);
      mc.removeEventListener("change", marcar);
    };
  }, []);

  /* Revelado al bajar: una observación por bloque, no un `scroll` escuchado.
     El mismo observador enciende los medidores. Con `prefers-reduced-motion`
     el CSS ya deja todo visible; el observador igual marca `is-in` para que
     nada dependa de que haya corrido. */
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const nodos = Array.from(raiz.querySelectorAll<HTMLElement>(
      ".rv, .card__demo, .timeline, .panel, .reco, .trust__it",
    ));
    const encender = (n: HTMLElement) => {
      n.classList.add("is-in");
      n.querySelectorAll<HTMLElement>(".meter[data-meter]").forEach((m) => {
        const barra = m.firstElementChild as HTMLElement | null;
        if (barra) barra.style.width = m.getAttribute("data-meter") + "%";
      });
    };
    if (!("IntersectionObserver" in window)) {
      nodos.forEach(encender);
      return;
    }
    const io = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        encender(e.target as HTMLElement);
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.14 });
    nodos.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  /* La barra de progreso y la navegación viva. Atributos y estilo directo: no
     hay por qué re-renderizar la página entera en cada cuadro de scroll. */
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const enlaces = Array.from(raiz.querySelectorAll<HTMLAnchorElement>(".rail__nav a"));
    const secciones = enlaces.map((a) => raiz.querySelector(a.getAttribute("href") || ""));
    let pedido = false;
    const alScroll = () => {
      const h = document.documentElement;
      if (progRef.current) {
        const total = Math.max(1, h.scrollHeight - h.clientHeight);
        progRef.current.style.width = (h.scrollTop / total * 100).toFixed(1) + "%";
      }
      const y = h.scrollTop + 140;
      let cur = -1;
      secciones.forEach((s, i) => {
        if (s && s.getBoundingClientRect().top + window.scrollY <= y) cur = i;
      });
      enlaces.forEach((a, i) => a.setAttribute("aria-current", i === cur ? "true" : "false"));
    };
    const alPedir = () => {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(() => { pedido = false; alScroll(); });
    };
    alScroll();
    window.addEventListener("scroll", alPedir, { passive: true });
    return () => window.removeEventListener("scroll", alPedir);
  }, []);

  /* El anillo de ocupación se dibuja al entrar en cuadro. */
  useEffect(() => {
    const anillo = anilloRef.current;
    if (!anillo) return;
    const pintar = () => { anillo.style.strokeDashoffset = (326.7 * (1 - 0.35)).toFixed(1); };
    if (!("IntersectionObserver" in window)) { pintar(); return; }
    const io = new IntersectionObserver((e) => {
      if (!e[0].isIntersecting) return;
      pintar();
      io.disconnect();
    }, { threshold: 0.4 });
    io.observe(anillo);
    return () => io.disconnect();
  }, []);

  /* Los tres estados de la cuenta se encienden en cadena. */
  const estadosRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const caja = estadosRef.current;
    if (!caja) return;
    const relojes: number[] = [];
    const arrancar = () => {
      if (quieto()) { setEstados(3); return; }
      [0, 1, 2].forEach((i) => {
        relojes.push(window.setTimeout(() => setEstados(i + 1), i * 760));
      });
    };
    if (!("IntersectionObserver" in window)) { arrancar(); return; }
    const io = new IntersectionObserver((e) => {
      if (!e[0].isIntersecting) return;
      io.disconnect();
      arrancar();
    }, { threshold: 0.4 });
    io.observe(caja);
    return () => { io.disconnect(); relojes.forEach((r) => window.clearTimeout(r)); };
  }, []);

  /* El aviso de «Montado» se va solo. */
  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(""), 4200);
    return () => window.clearTimeout(t);
  }, [aviso]);

  const [anio, setAnio] = useState(ANIO_DEL_BUILD);
  useEffect(() => { setAnio(new Date().getFullYear()); }, []);

  return (
    <div className="lp" ref={raizRef} data-lp-tema={tema} data-ingreso={ingreso ? "1" : undefined}>
      {/* El pliego de símbolos: todos los iconos de la página, en línea. */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
        <defs>
          <symbol id="lp-i-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></symbol>
          <symbol id="lp-i-minus" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M5 12h14" /></symbol>
          <symbol id="lp-i-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="12" r="6.5" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /></symbol>
          <symbol id="lp-i-cube" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></symbol>
          <symbol id="lp-i-map" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z" /><path d="M9 4v13M15 7v13" /></symbol>
          <symbol id="lp-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></symbol>
          <symbol id="lp-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" /></symbol>
          <symbol id="lp-i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M13 6l6 6-6 6" /></symbol>
          <symbol id="lp-i-down" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v13M6 12l6 6 6-6" /></symbol>
          <symbol id="lp-i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></symbol>
          <symbol id="lp-i-mail" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></symbol>
          <symbol id="lp-i-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="4.5" y="10" width="15" height="10" rx="2" /><path d="M8 10V7a4 4 0 018 0v3" /></symbol>
          <symbol id="lp-i-camera" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M3 8.5h3.5L8 6h8l1.5 2.5H21v10H3z" /><circle cx="12" cy="13" r="3.2" /></symbol>
          <symbol id="lp-i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 12.5l5 5 10-11" /></symbol>
          <symbol id="lp-i-doc" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></symbol>
          <symbol id="lp-i-cal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></symbol>
          <symbol id="lp-i-tag" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M11 3H4v7l10 10 7-7L11 3z" /><circle cx="7.6" cy="7.6" r="1.3" /></symbol>
          <symbol id="lp-i-bell" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 9a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9z" /><path d="M10 18.5a2.2 2.2 0 004 0" /></symbol>
          <symbol id="lp-i-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19h16M7 16V9M12 16V5M17 16v-5" /></symbol>
          <symbol id="lp-i-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" /></symbol>
          <symbol id="lp-i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.2 1.2" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.2-1.2" /></symbol>
          <symbol id="lp-i-chat" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z" /><path d="M8 9.5h8M8 12.5h5" strokeLinecap="round" /></symbol>
          <symbol id="lp-i-grid" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.4" /></symbol>
        </defs>
      </svg>

      <a href="#contenido" className="skip">Ir al contenido</a>

      <div className="deco" aria-hidden="true">
        <div className="deco__veil" />
        <div className="deco__grid" />
      </div>

      {/* ═══ LA BARRA: navegación viva, cifras y progreso ═══ */}
      <header className="rail">
        <div className="wrap">
          <div className="rail__in">
            <a className="mark" href="#top" aria-label="RECABRA, inicio">
              <Marca />
            </a>
            <nav className="rail__nav" aria-label="Secciones">
              <a href="#que-hace">Funciones</a>
              <a href="#para-quien">Para quién</a>
              <a href="#como-se-usa">Cómo empiezas</a>
              <a href="#precio">Planes</a>
            </nav>
            <div className="rail__live" aria-hidden="true">
              <span className="rail__kv"><Contador hasta={7} inmediato /><span>libres</span></span>
              <span className="rail__kv"><Contador hasta={3} inmediato /><span>en parte</span></span>
              <span className="rail__kv"><Contador hasta={6} inmediato /><span>tomados</span></span>
            </div>
            <div className="rail__acts">
              <button className="iconbtn" type="button" onClick={cambiarTema}
                aria-label={tema === "oscuro" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                title="Claro / oscuro">
                <Ico n={tema === "oscuro" ? "sun" : "moon"} tam={18} />
              </button>
              <a className="btn btn--primary btn--sm" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
            </div>
            <div className="rail__prog" aria-hidden="true"><i ref={progRef} /></div>
          </div>
        </div>
      </header>

      <main id="contenido">
        {/* ═══ EL FILM: hero + «Funciones», sobre una sola sala ═══ */}
        <div className="film">
          <PlanoIsometrico />

          <div className="script">
            {/* ─ HERO ─ Llega visible en el HTML servido (`is-in` puesto de
                entrada): el titular es el LCP y no espera a ningún script. */}
            <section className="panel panel--hero is-in" data-scene="hero" id="top">
              {ingreso ? (
                <div className="card card--ingreso">{ingreso}</div>
              ) : (
              <div className="card">
                <p className="mark__txt" style={{ display: "block", marginBottom: 10 }}>RECABRA</p>
                <p className="eyebrow">Espacios comerciales de supermercado</p>
                <h1 style={{ margin: "10px 0 14px" }}>Recabra cada metro.</h1>
                <p className="lead" style={{ marginBottom: 14 }}>
                  Qué mueble está <span style={{ color: "var(--st-libre-ink)" }}>libre</span>,
                  {" "}quién lo <span style={{ color: "var(--st-tomado-ink)" }}>ocupa</span>,
                  {" "}<span style={{ color: "var(--signal-ink)" }}>a cuánto</span> y
                  {" "}<span style={{ color: "var(--st-libera-ink)" }}>hasta cuándo</span>.
                </p>
                <p className="body">
                  RECABRA es el sistema con el que administras y vendes los espacios de exhibición
                  de tu supermercado: puntas de góndola, caras de góndola, entrepaños, neveras e
                  islas. Dibujas cada sede en un plano, marcas qué muebles alquilas a los
                  proveedores y registras cada contrato sobre el mueble.
                </p>
                <p className="body" style={{ marginTop: "var(--s3)" }}>
                  Cuando esa información está repartida entre hojas de cálculo, conversaciones y
                  la memoria de cada persona, deja de ser administrable.
                </p>
                <div className="cta-row">
                  <a className="btn btn--primary" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
                  <a className="btn btn--ghost" href="/login" onClick={irA("login")}>Ya tengo cuenta</a>
                </div>
                <p className="fine">
                  Empezar es gratis. Te registras con Google o con correo en menos de un minuto.
                </p>
                <p className="fine">
                  Los datos del plano son ilustrativos. No corresponden a ningún supermercado real.
                </p>
              </div>
              )}
            </section>

            {/* ─ EL VIDEO ─ Sólo si los archivos están en el build (ver `video.ts`). */}
            {PUBLICO.video && (
              <section className="panel panel--corto" data-scene="hero" aria-labelledby="lp-video-t">
                <div className="card">
                  <p className="sec__num mono">EN VIDEO</p>
                  <h2 className="h3" id="lp-video-t" style={{ margin: "8px 0 12px" }}>Cómo se usa, en pocos minutos</h2>
                  <SeccionVideo />
                </div>
              </section>
            )}

            {/* ─ 01 · FUNCIONES ─ */}
            <section className="panel panel--corto" data-scene="qh-intro" id="que-hace">
              <div className="card">
                <p className="sec__num mono">01 / FUNCIONES</p>
                <h2 style={{ margin: "8px 0 12px" }}>Funciones</h2>
                <p className="lead">Siete funciones sobre el plano, todas en operación.</p>
                <p className="card__foot">
                  Siete tarjetas. El plano de al lado acompaña cada una: acerca el mueble del que
                  se habla, lo repinta, lo separa en dos caras, muestra los avisos y enfoca una
                  góndola que no se alquila. Después: la conexión con tu sistema
                  {PUBLICO.chat ? " y la ayuda dentro de la app" : ""}.
                </p>
              </div>
            </section>

            <article className="panel" data-scene="qh-1">
              <div className="card">
                <span className="num">01 <b>/</b> 07</span>
                <span className="card__i"><Ico n="map" /></span>
                <h3>El inventario como plano, no como lista de códigos</h3>
                <p className="body">
                  Dibujas cada sede tal como está distribuida: góndolas, puntas, islas, neveras,
                  bateas y cajas. Cada mueble conserva su código y sus medidas, y el plano te
                  muestra qué está libre, qué está tomado y qué puedes vender todavía. Recorres la
                  misma sede en 3D para mostrarle al proveedor cómo quedará su exhibición.
                </p>
                <div className="card__demo"><MiniMorfo /></div>
                <p className="card__foot">Plano 2D para dibujar · vista 3D para mostrar · muebles propios con sus medidas</p>
              </div>
            </article>

            <article className="panel" data-scene="qh-2">
              <div className="card">
                <span className="num">02 <b>/</b> 07</span>
                <span className="card__i"><Ico n="doc" /></span>
                <h3>Registra el contrato sobre el mueble</h3>
                <p className="body">
                  Eliges las fechas, tocas el espacio en el plano y completas una sola ficha: qué
                  vendes, a quién y cuándo, y cómo cobras. Un mueble se vende entero, por
                  entrepaños o por porcentaje de una cara, a precio fijo o como porcentaje de las
                  ventas. Antes de guardar, lees el contrato como una frase.
                </p>
                <div className="card__demo">
                  <div className="mini">
                    <div className="mini__bar"><span>Contrato · Qué se vende</span></div>
                    <div className="mini__body">
                      <div className="kvrow"><span>PUN-01 · Punta de góndola</span><b>Entera</b></div>
                      <div className="kvrow"><span>Precio al mes</span><b>$ 1.300.000</b></div>
                      <div className="kvrow"><span>Del 1 dic 2026 al 28 feb 2027</span><b>3 meses</b></div>
                      <div className="total">
                        <span className="tiny" style={{ textTransform: "uppercase", letterSpacing: ".12em" }}>Total del contrato</span>
                        <Contador hasta={3900000} plata />
                      </div>
                    </div>
                  </div>
                  <p className="tiny" style={{ marginTop: 10 }}>
                    «Bebidas Zafiro contrata PUN-01 del 1 dic 2026 al 28 feb 2027 por $ 3.900.000 en total.»
                  </p>
                </div>
                <p className="card__foot">
                  Un acuerdo puede cubrir varios espacios. Un espacio también lo puedes reservar
                  hasta una fecha: si no se confirma, se libera solo.
                </p>
              </div>
            </article>

            <article className="panel" data-scene="qh-3">
              <div className="card">
                <span className="num">03 <b>/</b> 07</span>
                <span className="card__i"><Ico n="cal" /></span>
                <h3>Disponibilidad por fechas y por temporada</h3>
                <p className="body">
                  Eliges las fechas —o una temporada: Amor y Amistad, Halloween, Black Friday,
                  Navidad, regreso a clases— y el plano se pinta para ese periodo: libre todo el
                  periodo, disponible en parte o tomado. Una línea de tiempo te muestra los
                  próximos doce meses de cada espacio y desde qué fecha se libera. Un mueble que se
                  desocupa el 20 ya lo puedes ofrecer hoy.
                </p>
                <div className="card__demo">
                  <div className="chips" role="group" aria-label="Temporada de ejemplo">
                    {["Amor y Amistad", "Halloween", "Black Friday", "Navidad"].map((t, i) => (
                      <button key={t} className="chip" type="button" aria-pressed={temporada === i}
                        onClick={() => setTemporada(i)}>{t}</button>
                    ))}
                  </div>
                  <GridTemporada n={temporada} />
                </div>
                <p className="card__foot">
                  Nueve temporadas del calendario comercial colombiano, con la ventana de venta que
                  tú definas
                </p>
              </div>
            </article>

            <article className="panel" data-scene="qh-4">
              <div className="card">
                <span className="num">04 <b>/</b> 07</span>
                <span className="card__i"><Ico n="tag" /></span>
                <h3>Tarifa de referencia y desviación</h3>
                <p className="body">
                  Registras una tarifa mensual por tipo de mueble, con ajuste por sede cuando una
                  tienda vale más. El precio de cada contrato arranca en la tarifa; si acuerdas
                  otro valor, la diferencia queda a la vista. Los contratos por debajo de la tarifa
                  aparecen en Pendientes para que los revises en la próxima renovación.
                </p>
                <div className="card__demo">
                  <div className="mini">
                    <div className="mini__bar">
                      <span>Precio frente a tarifa</span>
                      <span style={{ marginLeft: "auto", color: "var(--st-libera-ink)" }}>−17 %</span>
                    </div>
                    <div className="mini__body">
                      <div className="meter" data-meter="83"><i /></div>
                      <div className="kvrow" style={{ border: 0, paddingTop: 10 }}>
                        <span>Tarifa de referencia</span><b>$ 1.150.000</b>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="card__foot">
                  Los valores los ve la administración. El trabajador de la tienda y quien monta no
                  ven ningún valor.
                </p>
              </div>
            </article>

            <article className="panel" data-scene="qh-5">
              <div className="card">
                <span className="num">05 <b>/</b> 07</span>
                <span className="card__i"><Ico n="bell" /></span>
                <h3>Avisos automáticos por correo</h3>
                <p className="body">
                  Al guardar un contrato, el área comercial recibe el acuerdo con su valor y el
                  proveedor recibe la confirmación. Quien monta recibe el aviso de montaje, sin
                  ningún valor y con el enlace para reportar, cuando el espacio ya tiene cargada la
                  imagen de cómo debe quedar. Antes del vencimiento el sistema avisa tres veces: a
                  30, 15 y 6 días, o en los plazos que tú configures.
                </p>
                <div className="card__demo">
                  <div style={{ display: "grid", gap: 6 }}>
                    <div className="mailrow"><Ico n="mail" tam={14} /><b>Comercial</b> acuerdo <span className="mailrow__tag">con valor</span></div>
                    <div className="mailrow"><Ico n="mail" tam={14} /><b>Proveedor</b> confirmación <span className="mailrow__tag">del acuerdo</span></div>
                    <div className="mailrow"><Ico n="mail" tam={14} /><b>Quien monta</b> aviso de montaje <span className="mailrow__tag mailrow__tag--none">sin valor</span></div>
                  </div>
                  <div className="timeline" aria-hidden="true">
                    <span className="timeline__n">30</span><span className="timeline__l"><i /></span>
                    <span className="timeline__n">15</span><span className="timeline__l"><i /></span>
                    <span className="timeline__n">6</span>
                  </div>
                </div>
                <p className="card__foot">
                  Cuando un contrato está por vencer, Renovar te abre el siguiente con el mismo
                  proveedor, la misma marca y el mismo valor al mes.
                </p>
              </div>
            </article>

            <article className="panel" data-scene="qh-6">
              <div className="card">
                <span className="num">06 <b>/</b> 07</span>
                <span className="card__i"><Ico n="camera" /></span>
                <h3>Montaje confirmado con foto y verificado</h3>
                <p className="body">
                  El aviso de montaje trae un enlace que abre directamente el espacio asignado, sin
                  usuario ni contraseña y sin ningún valor: qué va, cómo debe quedar y dónde queda
                  en el plano de la sede. «Lo monté» exige una foto. «No pude» exige el motivo.
                  Después, comparas la foto con lo pedido y marcas si coincide.
                </p>
                <div className="card__demo">
                  <div className="demo6">
                    <div className="fono">
                      <div className="fono__top"><i /></div>
                      <div className="fono__in">
                        <p className="fono__code">PUN-01</p>
                        <p className="fono__where">Punta de góndola · sede CENTRO<br />Del 1 dic 2026 al 28 feb 2027</p>
                        <div className="fono__shot" data-on={foto ? "true" : "false"}>
                          <svg viewBox="0 0 160 76" style={{ display: "block", width: "100%", height: "100%" }} aria-hidden="true">
                            <defs>
                              <linearGradient id="lp-ph" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stopColor="var(--st-libera)" stopOpacity=".35" />
                                <stop offset="1" stopColor="var(--signal)" stopOpacity=".22" />
                              </linearGradient>
                            </defs>
                            <rect width="160" height="76" fill="url(#lp-ph)" />
                            <g fill="var(--fg)" opacity=".22">
                              <rect x="18" y="16" width="34" height="10" rx="2" /><rect x="18" y="32" width="34" height="10" rx="2" /><rect x="18" y="48" width="34" height="10" rx="2" />
                              <rect x="62" y="16" width="34" height="10" rx="2" /><rect x="62" y="32" width="34" height="10" rx="2" /><rect x="62" y="48" width="34" height="10" rx="2" />
                              <rect x="106" y="16" width="34" height="42" rx="2" />
                            </g>
                          </svg>
                        </div>
                        <div className="fono__btns">
                          <button className="fono__b fono__b--ok" type="button"
                            onClick={() => {
                              setFoto((f) => {
                                if (!f) setAviso("Montaje reportado con foto · PUN-01, sede CENTRO");
                                return !f;
                              });
                            }}>
                            <Ico n="check" tam={14} /> Lo monté
                          </button>
                          <button className="fono__b fono__b--no" type="button" disabled>No pude</button>
                        </div>
                      </div>
                    </div>
                    <p className="tiny demo6__side">
                      «Lo monté» exige una foto: sin foto no hay montaje reportado. Pruébalo en el
                      ejemplo.
                    </p>
                  </div>
                </div>
                <p className="card__foot">
                  La foto queda guardada con la fecha y con el nombre de quien la reportó. Es el
                  respaldo ante un reclamo posterior del proveedor.
                </p>
              </div>
            </article>

            <article className="panel" data-scene="qh-7">
              <div className="card">
                <span className="num">07 <b>/</b> 07</span>
                <span className="card__i"><Ico n="grid" /></span>
                <h3>Planogramas para lo que no se alquila</h3>
                <p className="body">
                  Las góndolas de la casa también se planifican, y lo que queda libre de un mueble
                  que vendes. Repartes la cara entre destinos —tu marca propia, una categoría, un
                  producto o grupo, una promoción— con el porcentaje de cada uno. RECABRA no te deja
                  publicar si un destino pisa lo vendido o si la cara no alcanza. Publicas una
                  versión con fecha y mandas la guía de montaje numerada, sin precios.
                </p>
                <div className="card__demo">
                  <div className="mini">
                    <div className="mini__bar"><span>GON-08 · Cara A · Versión 2</span></div>
                    <div className="mini__body">
                      <div className="kvrow"><span><i className="plg plg--1" aria-hidden="true">1</i>Marca propia · arroz y granos</span><b>40 %</b></div>
                      <div className="kvrow"><span><i className="plg plg--2" aria-hidden="true">2</i>Categoría · aseo del hogar</span><b>35 %</b></div>
                      <div className="kvrow"><span><i className="plg plg--3" aria-hidden="true">3</i>Promoción de temporada</span><b>25 %</b></div>
                    </div>
                  </div>
                  <p className="tiny" style={{ marginTop: 10 }}>
                    La guía dice qué va dónde, en centímetros y por estante, contados desde arriba.
                  </p>
                </div>
                <p className="card__foot">
                  Armarlo y ver cómo queda es gratis; guardarlo y publicarlo, del plan pago. Si un
                  planograma deja de regir, quien administra lo retira.
                </p>
              </div>
            </article>

            <section className="panel panel--corto" data-scene="qh-cierre">
              <div className="card">
                <p className="lead">
                  Además: carga de contratos desde una planilla de Excel, revisada fila por fila
                  antes de guardar; historial de contratos que se exporta a Excel; todas tus sedes
                  en la misma cuenta, y cada integrante de tu equipo con el permiso que le
                  corresponde.
                </p>
                <a className="hook" href="#conexion">
                  <span className="hook__n">01</span>
                  <span className="hook__t">{PUBLICO.chat ? "Conexión con tu sistema y ayuda dentro de la app" : "Conexión con tu sistema"}</span>
                  <span className="hook__arrow"><Ico n="down" /></span>
                </a>
              </div>
            </section>
          </div>
        </div>

        <PlanoEnTabla />

        {/* ═══ 01 · CONEXIÓN Y AYUDA ═══ Lo que no se ve en el plano: la
            conexión con Siesa o con el ERP (se activa a pedido: el conector
            Siesa todavía no corre solo para nadie) y el chat de ayuda, que se
            anuncia sólo con `CHAT_DE_SERVICIO` encendido en el build. */}
        <section className="wrap sec" id="conexion" aria-labelledby="lp-conexion-t">
          <header className="sec__head rv">
            <p className="sec__num mono">{PUBLICO.chat ? "01 / CONEXIÓN Y AYUDA" : "01 / CONEXIÓN"}</p>
            <h2 id="lp-conexion-t">{PUBLICO.chat ? "Conexión con tu sistema y ayuda dentro de la app" : "Conexión con tu sistema"}</h2>
          </header>

          <div className="extras" data-con-chat={PUBLICO.chat ? "1" : undefined}>
            <article className="glasscard extra rv rv-1" aria-labelledby="lp-erp-t">
              <div className="pbar"><span className="pbar__dots"><i /><i /><i /></span>Conexión · del plan pago</div>
              <div className="pad">
                <span className="card__i"><Ico n="link" /></span>
                <h3 id="lp-erp-t">Se conecta con Siesa y con el ERP de tu supermercado</h3>
                <p className="body">
                  RECABRA puede leer los productos y las ventas de tu supermercado para dos cosas:
                  buscar el producto cuando armas un planograma y proponerte el corte de los
                  contratos que cobras por porcentaje de las ventas. La propuesta trae la cuenta
                  escrita; tú la revisas y la guardas. Nada se carga solo.
                </p>
                <ul className="extra__caminos">
                  <li>
                    <b>Con Siesa.</b> Si usas Siesa Enterprise con Siesa Hub, RECABRA lee de Siesa
                    tus productos y tus ventas una vez al día. Sólo lee: no escribe nada en Siesa.
                    Un producto que le compraste a más de un proveedor no se le cuenta a ninguno
                    hasta que decidas de quién es.
                  </li>
                  <li>
                    <b>Con otro sistema.</b> Tu equipo de sistemas conecta el ERP con la API de
                    RECABRA, con una llave que genera el dueño de la cuenta: el ERP manda los
                    productos y las ventas, y recoge lo que hay que cobrarle a cada proveedor.
                  </li>
                </ul>
                <div className="mini" aria-label="Ejemplo de un corte propuesto" role="group">
                  <div className="mini__bar"><span>Corte propuesto · Según Siesa</span><span style={{ marginLeft: "auto" }}>ejemplo</span></div>
                  <div className="mini__body">
                    <div className="kvrow"><span>Venta bruta</span><b>$ 4.200.000</b></div>
                    <div className="kvrow"><span>− Descuentos</span><b>$ 150.000</b></div>
                    <div className="kvrow"><span>− Devoluciones</span><b>$ 50.000</b></div>
                    <div className="kvrow"><span>= Base sin impuestos</span><b>$ 4.000.000</b></div>
                    <div className="kvrow"><span>× 5 % = a cobrar</span><b>$ 200.000</b></div>
                  </div>
                </div>
                <p className="small">
                  Tu supermercado usa uno de los dos caminos, no los dos. Es del plan pago, sin
                  costo aparte. Se activa a pedido:{" "}
                  {PUBLICO.correoContacto
                    ? <>escríbenos a <a className="lnk" href={`mailto:${PUBLICO.correoContacto}`}>{PUBLICO.correoContacto}</a> y lo conectamos contigo.</>
                    : "escríbenos y lo conectamos contigo."}
                </p>
              </div>
            </article>

            {PUBLICO.chat && (
              <article className="glasscard extra rv rv-2" aria-labelledby="lp-chat-t">
                <div className="pbar"><span className="pbar__dots"><i /><i /><i /></span>Ayuda · para el dueño de la cuenta</div>
                <div className="pad">
                  <span className="card__i"><Ico n="chat" /></span>
                  <h3 id="lp-chat-t">Chat de ayuda dentro de la app</h3>
                  <p className="body">
                    Si eres el dueño de la cuenta, tienes el botón «Ayuda» dentro de RECABRA para
                    escribirnos tus dudas sobre el servicio y mandarnos el comprobante de pago.
                    Cuando te respondemos, te llega un aviso por correo.
                  </p>
                  <div className="mini" aria-label="Ejemplo de un mensaje con adjunto" role="group">
                    <div className="mini__bar"><span>Ayuda · RECABRA</span><span style={{ marginLeft: "auto" }}>ejemplo</span></div>
                    <div className="mini__body">
                      <p className="burbuja">Te mando el comprobante de la cuenta de cobro CC-0001.</p>
                      <p className="adjunto"><Ico n="doc" tam={14} /> comprobante.pdf</p>
                    </div>
                  </div>
                  <p className="small">
                    Un archivo por mensaje: un PDF o una imagen de hasta 5 MB. Los administradores
                    y el equipo de la tienda no ven el chat. Nunca te pedimos por ahí claves,
                    contraseñas ni datos de tarjetas.
                  </p>
                </div>
              </article>
            )}
          </div>

          <Gancho n="02" titulo="Tres perfiles, tres vistas distintas del mismo sistema" a="#para-quien" />
        </section>

        {/* ═══ 02 · PARA QUIÉN ═══ */}
        <section className="wrap sec" id="para-quien">
          <header className="sec__head rv">
            <p className="sec__num mono">02 / PARA QUIÉN</p>
            <h2>Tres perfiles, tres vistas distintas del mismo sistema</h2>
          </header>

          <div className="roles">
            <div className="roles__tabs" role="tablist" aria-label="Perfiles">
              <Perfil id="g" activo={perfil} onElegir={setPerfil}
                rot="Dueño o administrador" titulo="Vende con los datos a la vista">
                Tienes el plano, los valores y el calendario en una sola pantalla. Registras el
                contrato con la tarifa de referencia a la vista, sabes qué vence en los próximos
                30 días y revisas en Indicadores la ocupación y el ingreso. Si eres el dueño de la
                cuenta, además invitas al equipo y manejas la suscripción y los datos del
                supermercado.
              </Perfil>
              <Perfil id="t" activo={perfil} onElegir={setPerfil}
                rot="Trabajador de la tienda y quien monta" titulo="Ejecutan y reportan, sin ver valores">
                El trabajador de la tienda entra con su cuenta y ve Inicio, Indicadores y Montajes
                sin ningún valor. Quien monta —un mercaderista o una persona del proveedor— no
                necesita cuenta: abre el enlace del correo, ve qué va y dónde, y reporta con una
                foto o con el motivo. El servidor quita los valores antes de enviar la pantalla.
              </Perfil>
              <Perfil id="p" activo={perfil} onElegir={setPerfil}
                rot="Proveedor" titulo="Recibe la confirmación de lo contratado">
                Recibe por correo la confirmación de su acuerdo: qué espacio, en qué sede, con qué
                fechas y por qué valor. No necesita cuenta. Antes de firmar puede ver el mueble en
                3D con su marca aplicada, en una vista de presentación que no muestra precios.
              </Perfil>
            </div>

            <div className="glasscard rv rv-2" style={{ overflow: "hidden" }}>
              <div className="pbar">
                <span className="pbar__dots"><i /><i /><i /></span>
                <span>{perfil === "g" ? "Pantalla de la administración" : perfil === "t" ? "Pantalla de quien monta" : "Correo del proveedor"}</span>
                <span className="pbar__sp" /><span>Supermercado de ejemplo</span>
              </div>

              <div className="rpane" id="lp-pane-g" role="tabpanel" aria-labelledby="lp-tab-g" data-on={perfil === "g"}>
                <div className="mini">
                  <div className="mini__bar"><span>Sede CENTRO · del 1 dic al 31 dic 2026</span></div>
                  <div className="mini__body">
                    <div className="kvrow"><span>PUN-01 · Punta de góndola</span><b>Bebidas Zafiro</b></div>
                    <div className="kvrow"><span>Valor al mes</span><b>$ 1.300.000</b></div>
                    <div className="kvrow"><span>Tarifa de referencia</span><b>$ 1.150.000</b></div>
                    <div className="kvrow"><span>Hasta</span><b>28 feb 2027</b></div>
                  </div>
                </div>
                <div className="chips">
                  <span className="chip"><i className="dot dot--libre" aria-hidden="true" style={{ marginRight: 6 }} />7 libres</span>
                  <span className="chip"><i className="dot dot--libera" aria-hidden="true" style={{ marginRight: 6 }} />3 en parte</span>
                  <span className="chip"><i className="dot dot--tomado" aria-hidden="true" style={{ marginRight: 6 }} />6 tomados</span>
                </div>
                <p className="tiny">Proveedor y valores de ejemplo</p>
              </div>

              <div className="rpane" id="lp-pane-t" role="tabpanel" aria-labelledby="lp-tab-t" data-on={perfil === "t"}>
                <div className="mini">
                  <div className="mini__bar"><span>Enlace de montaje · sin contraseña</span></div>
                  <div className="mini__body">
                    <div className="kvrow"><span>PUN-02·EN2 · Punta de góndola</span><b>sede CENTRO</b></div>
                    <div className="kvrow"><span>Qué parte</span><b>Entrepaño 2 de 5</b></div>
                    <div className="kvrow"><span>Valor al mes</span><b><span className="redact">$ 240.000</span></b></div>
                    <div className="kvrow"><span>Tarifa de referencia</span><b><span className="redact">$ 230.000</span></b></div>
                  </div>
                </div>
                <div className="fono__btns" style={{ maxWidth: 280 }}>
                  <span className="fono__b fono__b--ok"><Ico n="check" tam={14} /> Lo monté</span>
                  <span className="fono__b fono__b--no">No pude</span>
                </div>
                <p className="tiny">El servidor quita los valores antes de enviar la pantalla.</p>
              </div>

              <div className="rpane" id="lp-pane-p" role="tabpanel" aria-labelledby="lp-tab-p" data-on={perfil === "p"}>
                <div className="mini">
                  <div className="mini__bar"><Ico n="mail" tam={13} /><span>Confirmación del acuerdo</span></div>
                  <div className="mini__body">
                    <div className="kvrow"><span>Proveedor</span><b>Bebidas Zafiro</b></div>
                    <div className="kvrow"><span>Espacios</span><b>PUN-01 · BEB-01</b></div>
                    <div className="kvrow"><span>Sede</span><b>CENTRO</b></div>
                    <div className="kvrow"><span>Desde / hasta</span><b>1 dic 2026 → 28 feb 2027</b></div>
                  </div>
                </div>
                <p className="tiny">Proveedor y valores de ejemplo</p>
              </div>
            </div>
          </div>

          <div className="glasscard rv" style={{ marginTop: 40, overflow: "hidden" }}>
            <div className="pbar">
              <span className="pbar__dots"><i /><i /><i /></span>
              Lo que muestra Indicadores
              <span className="pbar__sp" /><span>Ocupación · ejemplo</span>
            </div>
            <div className="pad">
              <p className="lead" style={{ marginBottom: 24 }}>
                No son proyecciones. Son las cifras que el sistema calcula sobre tus contratos,
                para la fecha o el periodo que elijas.
              </p>
              <div className="readout">
                <div className="readout__hero">
                  <div className="readout__ring">
                    <svg viewBox="0 0 120 120" style={{ width: "100%", height: "100%" }} aria-hidden="true">
                      <circle cx="60" cy="60" r="52" fill="none" stroke="var(--brd)" strokeWidth="9" />
                      <circle ref={anilloRef} cx="60" cy="60" r="52" fill="none" stroke="var(--signal)" strokeWidth="9"
                        strokeLinecap="round" strokeDasharray="326.7" strokeDashoffset="326.7"
                        transform="rotate(-90 60 60)"
                        style={{ transition: "stroke-dashoffset 1200ms cubic-bezier(.16,.84,.44,1)" }} />
                    </svg>
                    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
                      <Contador className="fig" hasta={35} sufijo=" %" />
                    </div>
                  </div>
                  <p className="tiny">8 de 23 espacios con contrato en el periodo</p>
                </div>
                <ul>
                  <li className="rrow"><span className="rrow__k"><i className="dot dot--libre" aria-hidden="true" />Ocupación</span><span className="rrow__v">35 % · espacios que se alquilan y tienen contrato en el periodo</span></li>
                  <li className="rrow"><span className="rrow__k"><i className="dot dot--tomado" aria-hidden="true" />Ingreso mensual contratado</span><span className="rrow__v">lo que suman al mes los contratos vigentes</span></li>
                  <li className="rrow"><span className="rrow__k"><i className="dot dot--libre" aria-hidden="true" />Precio frente a tarifa</span><span className="rrow__v">cuánto se aparta lo cobrado de la tarifa de referencia</span></li>
                  <li className="rrow"><span className="rrow__k"><i className="dot dot--libera" aria-hidden="true" />Por vencer</span><span className="rrow__v">espacios e ingreso que terminan pronto si no se renuevan</span></li>
                  <li className="rrow"><span className="rrow__k"><i className="dot dot--resto" aria-hidden="true" />Montajes</span><span className="rrow__v">lo contratado que todavía no se montó o no se verificó</span></li>
                </ul>
              </div>
              <p className="body" style={{ marginTop: 24 }}>
                Un mapa de oportunidades te señala los espacios con algo por resolver, y cada cifra
                te explica de dónde sale en un diccionario dentro del propio sistema.
              </p>
            </div>
          </div>

          <Gancho n="03" titulo="Cómo empiezas" a="#como-se-usa" />
        </section>

        {/* ═══ 03 · CÓMO SE EMPIEZA ═══ */}
        <section className="sec" id="como-se-usa" style={{ paddingBottom: 0 }}>
          <div className="wrap">
            <header className="sec__head rv">
              <p className="sec__num mono">03 / CÓMO EMPIEZAS</p>
              <h2>Cómo empiezas</h2>
              <p className="lead">
                Tres etapas. La primera te toma un minuto; la segunda concentra el trabajo y la
                haces una sola vez por sede.
              </p>
            </header>
          </div>

          <SalaPasos>
            <ol className="pasos">
              <li className="paso" data-on="true">
                <span className="paso__pipe"><i /></span>
                <span className="paso__n">1</span>
                <h3 className="h4">Crea la cuenta y el supermercado</h3>
                <p className="body">
                  Te registras con Google o con correo y quedas como dueño de la cuenta. Desde ahí
                  invitas al equipo: cada persona entra con su propio correo y con el rol que le
                  corresponde.
                </p>
                <div className="chips" style={{ marginTop: 6 }}>
                  <span className="chip chip--stat">dueño de la cuenta</span>
                  <span className="chip chip--stat">administrador</span>
                  <span className="chip chip--stat">trabajador</span>
                </div>
              </li>
              <li className="paso" data-on="false">
                <span className="paso__pipe"><i /></span>
                <span className="paso__n">2</span>
                <h3 className="h4">Dibuja el plano de cada sede</h3>
                <p className="body">
                  Colocas los muebles según la distribución real de la sala y marcas cuáles se
                  alquilan y cómo: enteros, por entrepaños o por porcentaje. Cajas y columnas
                  quedan como referencia, en gris. Cargas las tarifas por tipo de mueble y, si tus
                  contratos vigentes ya están en una planilla, los subes en un solo paso: el
                  sistema revisa fila por fila cuáles entran y cuáles no, antes de guardar nada.
                </p>
              </li>
              <li className="paso" data-on="false">
                <span className="paso__pipe"><i /></span>
                <span className="paso__n">3</span>
                <h3 className="h4">Vende sobre el plano</h3>
                <p className="body">
                  Eliges las fechas o la temporada, ves los espacios disponibles y registras el
                  contrato sobre el mueble. Al guardar salen los avisos y el espacio cambia de
                  estado en el plano.
                </p>
              </li>
            </ol>
          </SalaPasos>

          <div className="wrap">
            <p className="small rv" style={{ marginTop: 20 }}>
              Los datos de tu supermercado son tuyos y no se mezclan con los de ningún otro.
            </p>
            <Gancho n="04" titulo="Planes y precio" a="#precio" />
          </div>
        </section>

        {/* ═══ 04 · PLANES ═══ */}
        <section className="wrap sec" id="precio">
          <header className="sec__head rv">
            <p className="sec__num mono">04 / PLANES</p>
            <h2>Planes y precio</h2>
            <p className="lead">
              Empiezas gratis. El plan pago te hace falta para registrar contratos y reservas y para
              guardar planogramas{PUBLICO.integracion ? ", y trae la integración con el ERP" : ""}.
            </p>
          </header>

          <div className="precio">
            <div className="planes rv rv-1">
              <div className="glasscard" style={{ overflow: "hidden" }}>
                <div className="pbar"><span className="pbar__dots"><i /><i /><i /></span>Plan gratis</div>
                <div className="pad">
                  <p className="precio__tag">$ 0</p>
                  <p className="body">
                    Te sirve para dibujar el plano y los muebles y conocer el sistema: dibujas el plano
                    de cada sede, creas muebles, cargas tarifas, invitas al equipo y recorres una sede
                    de ejemplo con contratos ya hechos.
                  </p>
                  <p style={{ marginTop: 20 }}>
                    <a className="btn btn--primary" href="/login#registro" onClick={irA("registro")}>Empezar gratis</a>
                  </p>
                </div>
              </div>
              <div className="glasscard" style={{ overflow: "hidden" }}>
                <div className="pbar"><span className="pbar__dots"><i /><i /><i /></span>Plan pago</div>
                <div className="pad">
                  {PUBLICO.precio && PUBLICO.precioEnLinea ? (
                    <>
                      <p className="precio__tag">{PUBLICO.precioEnLinea}</p>
                      <p className="small">{PUBLICO.precioUnidad ? `${PUBLICO.precioUnidad}, en línea` : "en línea"}</p>
                      <p className="small" data-precio-transferencia>
                        O {PUBLICO.precio} por transferencia, con descuento.
                      </p>
                    </>
                  ) : PUBLICO.precio ? (
                    <>
                      <p className="precio__tag">{PUBLICO.precio}</p>
                      {PUBLICO.precioUnidad && <p className="small">{PUBLICO.precioUnidad}</p>}
                    </>
                  ) : (
                    <p className="precio__tag precio__tag--texto">El valor se informa al pedir la activación</p>
                  )}
                  <p className="body" style={{ marginTop: 12 }}>
                    Te hace falta para registrar contratos y reservas y para guardar planogramas
                    {PUBLICO.integracion ? ", e incluye la integración con el ERP sin costo aparte" : ""}. Pides la
                    activación desde tu propia cuenta, cuando vas a guardar el primer contrato o planograma.
                  </p>
                  {PUBLICO.precioEnLinea ? (
                    <p className="body" style={{ marginTop: 12 }}>
                      Pagas en línea, con tarjeta, PSE o Bancolombia, y el plan se activa al instante;
                      o por transferencia bancaria contra cuenta de cobro, con descuento. Los datos de la
                      tarjeta los escribes en Wompi: RECABRA no los recibe ni los guarda.
                    </p>
                  ) : (
                    <p className="body" style={{ marginTop: 12 }}>
                      Pagas por transferencia bancaria contra cuenta de cobro. No se usa pasarela de
                      pagos y no te pedimos datos de tarjeta.
                    </p>
                  )}
                  {PUBLICO.correoContacto && (
                    <p className="body" style={{ marginTop: 12 }}>
                      Si tienes una cadena con varias sedes, revisamos el alcance en conjunto:{" "}
                      <a className="lnk" href={`mailto:${PUBLICO.correoContacto}`}>{PUBLICO.correoContacto}</a>.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="rv rv-2">
              <p className="small" style={{ marginBottom: 12 }}>Si una cuenta de cobro se vence:</p>
              <div className="estados" ref={estadosRef}>
                <div className="estado" data-on={estados > 0}><span className="estado__d" /><p className="estado__t">Primer aviso en pantalla; el servicio sigue sin cambios.</p></div>
                <div className="estado" data-on={estados > 1}><span className="estado__d" /><p className="estado__t">Si la mora persiste, tu cuenta pasa a solo lectura: conservas el acceso y la consulta, pero no registras contratos nuevos.</p></div>
                <div className="estado" data-on={estados > 2}><span className="estado__d" /><p className="estado__t">Tus datos no se eliminan por falta de pago. Cuando te pones al día, sigues donde quedaste.</p></div>
              </div>
              <p className="small" style={{ marginTop: 16 }}>
                <a className="lnk" href="/precios">Ver el detalle de los planes <span className="lnk__up"><Ico n="arrow" tam={14} /></span></a>
              </p>
            </div>
          </div>

          <Gancho n="05" titulo="Empieza por una sede" a="#cierre" />
        </section>

        {/* ═══ 05 · CIERRE ═══ */}
        <section className="wrap cierre" id="cierre">
          <div className="beam" aria-hidden="true" />
          <h2 className="rv">Empieza por una sede</h2>
          <p className="lead rv rv-1" style={{ maxWidth: "56ch" }}>
            Comienza por la sede con más espacios para vender y revisa la disponibilidad de esta
            temporada. Si el resultado es útil, suma las demás.
          </p>
          <div className="cierre__cta rv rv-2">
            <a className="btn btn--primary" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
            <a className="btn btn--ghost" href="/login" onClick={irA("login")}>Ya tengo cuenta</a>
          </div>
          <p className="small rv rv-3">
            Te registras con Google o con correo. El plano de esta página es un ejemplo; el tuyo
            lo dibujas con tus propias sedes.
          </p>
        </section>

        {/* ═══ PARA SABER MÁS ═══ Las páginas de contenido (`src/publico/`):
            llegan como HTML propio, sin la aplicación. */}
        <section className="wrap sec guias" id="guias" aria-labelledby="lp-guias-t">
          <header className="sec__head rv">
            <p className="sec__num mono">PARA SABER MÁS</p>
            <h2 id="lp-guias-t">Guías y respuestas</h2>
          </header>
          <ul className="guias__lista rv rv-1">
            <li><a className="guia" href="/que-es-recabra"><b>Qué es RECABRA</b><span>Qué resuelve y para qué supermercados sirve.</span></a></li>
            <li><a className="guia" href="/como-funciona"><b>Cómo funciona</b><span>Del plano al contrato, al montaje con foto y a los indicadores.</span></a></li>
            <li><a className="guia" href="/guia/espacios-de-exhibicion-en-supermercados"><b>Guía: alquilar espacios de exhibición</b><span>Puntas de góndola, caras, entrepaños, neveras, participación y temporadas.</span></a></li>
            <li><a className="guia" href="/glosario"><b>Glosario</b><span>Canon, planometría, planograma, entrepaño, participación, conexión con Siesa y más.</span></a></li>
            <li><a className="guia" href="/preguntas-frecuentes"><b>Preguntas frecuentes</b><span>Precio, datos, roles, proveedores, Siesa y lo que el sistema no hace.</span></a></li>
            <li><a className="guia" href="/precios"><b>Planes y precio</b><span>Qué incluye el plan gratis y cuándo te hace falta el plan pago.</span></a></li>
          </ul>
        </section>
      </main>

      <footer className="pie">
        <div className="wrap">
          <div className="pie__grid">
            <div className="pie__col">
              <a className="mark" href="#top" aria-label="RECABRA, volver arriba" style={{ marginBottom: 12 }}>
                <Marca />
              </a>
              <p className="small">RECABRA · Gestión de espacios comerciales en supermercados</p>
              <p style={{ marginTop: 14 }}>
                <a className="lnk" href="#top">Volver arriba <span className="lnk__up"><Ico n="arrow" tam={14} /></span></a>
              </p>
            </div>
            <div className="pie__col">
              <h2 className="pie__t">Producto</h2>
              <ul>
                <li><a href="#que-hace">Funciones</a></li>
                <li><a href="/como-funciona">Cómo funciona</a></li>
                <li><a href="/precios">Planes y precio</a></li>
                <li><a href="/que-es-recabra">Qué es RECABRA</a></li>
              </ul>
            </div>
            <div className="pie__col">
              <h2 className="pie__t">Guías</h2>
              <ul>
                <li><a href="/guia/espacios-de-exhibicion-en-supermercados">Alquilar espacios de exhibición</a></li>
                <li><a href="/glosario">Glosario</a></li>
                <li><a href="/preguntas-frecuentes">Preguntas frecuentes</a></li>
              </ul>
            </div>
            <div className="pie__col">
              <h2 className="pie__t">Cuenta y legal</h2>
              <ul>
                <li><a href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a></li>
                <li><a href="/login" onClick={irA("login")}>Ya tengo cuenta</a></li>
                <li><a href="/politica-datos">Política de Tratamiento de Datos</a></li>
                <li><a href="/politica-datos#derechos">Tratamiento de datos y derechos del titular</a></li>
              </ul>
            </div>
          </div>
          <div className="pie__legal">
            <p className="tiny">
              {PUBLICO.razonSocial || <span className="slot">[COMPLETAR: razón social]</span>}
              {" · NIT "}
              {PUBLICO.nit || <span className="slot">[COMPLETAR: NIT]</span>}
              {" · "}
              {PUBLICO.ciudad || <span className="slot">[COMPLETAR: ciudad, Colombia]</span>}<br />
              Tratamiento de datos personales conforme a la Ley 1581 de 2012 y al Decreto 1377 de 2013.<br />
              Para ejercer los derechos del titular de los datos, el canal es{" "}
              {PUBLICO.correoDatos
                ? <a className="lnk" href={`mailto:${PUBLICO.correoDatos}`}>{PUBLICO.correoDatos}</a>
                : <span className="slot">[COMPLETAR: correo de protección de datos]</span>}.
            </p>
            <p className="tiny">© {anio} RECABRA. Todos los derechos reservados.</p>
            <p className="tiny">
              El plano de esta página corresponde a un supermercado ficticio, definido en el código
              de la propia página. No representa a ningún cliente.
            </p>
          </div>
        </div>
      </footer>

      <div className="toast" role="status" aria-live="polite" data-on={aviso ? "true" : "false"}>
        <span style={{ color: "var(--st-libre)", display: "flex" }}><Ico n="check" tam={16} /></span>
        <span>{aviso}</span>
      </div>
    </div>
  );
}

/* ── piezas de las secciones ──────────────────────────────────────────────── */

function Perfil({ id, activo, onElegir, rot, titulo, children }: {
  id: "g" | "t" | "p";
  activo: string;
  onElegir: (id: "g" | "t" | "p") => void;
  rot: string;
  titulo: string;
  children: React.ReactNode;
}) {
  const orden: Array<"g" | "t" | "p"> = ["g", "t", "p"];
  return (
    <button
      className="rtab" role="tab" type="button"
      id={`lp-tab-${id}`} aria-controls={`lp-pane-${id}`} aria-selected={activo === id}
      onClick={() => onElegir(id)}
      onKeyDown={(e) => {
        const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1
          : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const i = orden.indexOf(id);
        const siguiente = orden[(i + d + orden.length) % orden.length];
        onElegir(siguiente);
        document.getElementById(`lp-tab-${siguiente}`)?.focus();
      }}
    >
      <span className="rtab__k">{rot}</span>
      <span className="rtab__t">{titulo}</span>
      <span className="rtab__d">{children}</span>
    </button>
  );
}

/** Los dieciséis espacios repintados por temporada, en la tarjeta 03. */
const MAPAS = ["lllllllaaaTTTTTT", "llllaaTTTTTTllll", "llaaaTTTTTTTTll", "laaTTTTTTTTTlll"];
const COLOR: Record<string, string> = {
  l: "var(--st-libre)", a: "var(--st-libera)", T: "var(--st-tomado)",
};

function GridTemporada({ n }: { n: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const caja = ref.current;
    if (!caja) return;
    const m = MAPAS[n] || MAPAS[0];
    const celdas = Array.from(caja.children) as HTMLElement[];
    const relojes = celdas.map((c, i) => window.setTimeout(() => {
      c.style.background = COLOR[m.charAt(i)] || "var(--st-resto)";
    }, quieto() ? 0 : i * 22));
    return () => relojes.forEach((r) => window.clearTimeout(r));
  }, [n]);
  return (
    <div className="gridmini" ref={ref} style={{ marginTop: 12 }} aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => <i key={i} />)}
    </div>
  );
}
