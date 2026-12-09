import type React from "react";
import { BLOQUES, CAJAS, HEXAGONO, LETRAS, TRIANGULO } from "../../components/Marca/trazos";
import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import PlanoIsometrico, { PlanoEnTabla, type Caso } from "./PlanoIsometrico";
import SeccionVideo from "./SeccionVideo";
import { CENTRO, type Estado } from "./datos";
import { PUBLICO } from "./entorno";
import { bbox, caras } from "./motor";
import "./landing.css";

/**
 * La landing pública de RECABRA — `/` para quien NO tiene sesión.
 *
 * Es **«La tienda explicada»** (2026-12-02), el dibujo que el dueño aprobó
 * (`features/landing/outputs/opciones/F-tienda-explicada/`): la página empieza
 * por el DOLOR —qué pasa en una tienda cuando sus espacios se llevan de
 * memoria— y lo muestra sobre el plano vivo, con seis casos numerados colgados
 * de muebles de verdad. Después: el problema en seis tarjetas, los siete
 * servicios (cada uno con su artefacto dibujado en CSS/SVG, sin capturas), los
 * planes y el cierre. Reemplaza a la dirección E («La fusión»), que contaba
 * las funciones con una cámara guiada por el scroll: quien llegaba no entendía
 * de qué iba el negocio ni por qué comprar.
 *
 * Quien tiene sesión no pasa por acá: `App.tsx` lo manda a su supermercado o a
 * `/plataforma`, como siempre. El login vive en `/login`, con `?invitacion=`,
 * el deep link de montaje y todo lo demás intacto.
 *
 * REGLAS DE ESTA PÁGINA (no son cosméticas):
 *  · Es pública: **cero llamadas a `/api/*`**. El plano isométrico es un
 *    supermercado inventado sembrado en `datos.ts`; ningún cliente real toca
 *    esta pantalla. Todo ejemplo va rotulado «ejemplo».
 *  · Cero recursos externos: sin fuentes web, sin imágenes, sin scripts de
 *    terceros. Entra tal cual bajo la CSP de Fase 3 y el LCP es el `<h1>`.
 *  · El texto es el de `features/landing/outputs/copy.md`: ESPAÑOL NEUTRO de
 *    «tú», sin voseo ni regionalismos, montos completos y nada inventado (ni
 *    cifras de mercado, ni clientes, ni testimonios).
 *  · **Llega dibujada en el HTML** (`scripts/sitio/generar.mjs` la renderiza
 *    en el build y `main.tsx` la hidrata). Por eso el PRIMER render no puede
 *    depender del navegador: nada de `localStorage`, `window` ni la fecha de
 *    hoy al dibujar — eso entra después, en un efecto. Un texto distinto entre
 *    el servidor y el navegador rompe la hidratación.
 *  · Casi nada se mueve: el plano entra con un acercamiento corto y nada más.
 *    Con `prefers-reduced-motion`, ni eso.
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

/* ── el contenido ─────────────────────────────────────────────────────────── */

/**
 * Los seis casos del hero. Cada uno cuelga de un mueble del plano sembrado
 * (`datos.ts`) y lleva el color de su estado; a lo ancho, tres van a la
 * izquierda y tres a la derecha, de arriba abajo en el orden 1 → 6.
 */
const CASOS: readonly Caso[] = [
  { n: 1, llave: "CENTRO/GON-04·B", e: "libera", lado: "i", y: 26,
    dolor: "Se vendió por debajo de la tarifa y nadie lo notó.",
    hace: "Deja a la vista la diferencia con tu tarifa." },
  { n: 2, llave: "CENTRO/PUN-01", e: "tomado", lado: "i", y: 232,
    dolor: "El proveedor pagó y dice que nunca se la montaron.",
    hace: "Guarda la foto del montaje, con fecha." },
  { n: 3, llave: "CENTRO/PUN-02", e: "libera", lado: "i", y: 438,
    dolor: "Se cobra por ventas y este mes nadie hizo la cuenta.",
    hace: "Propone el corte con los datos de Siesa." },
  { n: 4, llave: "CENTRO/GON-01", e: "resto", lado: "d", y: 0,
    dolor: "Es de la casa y cada tienda la surte a su manera.",
    hace: "Planograma con guía de montaje numerada." },
  { n: 5, llave: "CENTRO/BEB-01", e: "tomado", lado: "d", y: 214,
    dolor: "El contrato se venció el 30 y el proveedor sigue ahí, sin pagar.",
    hace: "Avisa a 30, 15 y 6 días del vencimiento." },
  { n: 6, llave: "CENTRO/EXP-02", e: "libre", lado: "d", y: 438,
    dolor: "Lleva tres semanas vacía y nadie la ha ofrecido.",
    hace: "Muestra lo libre por fechas y por temporada." },
];

/** «El problema»: el dolor, y debajo lo que RECABRA hace con él. */
const DOLORES: ReadonlyArray<{ n: number; t: string; d: string; con: string }> = [
  { n: 1, t: "Espacios vacíos que nadie ofrece",
    d: "No hay dónde ver qué está libre ni desde cuándo. El espacio se queda sin producir.",
    con: "Ves lo libre hoy, en diciembre o en cualquier temporada, y lo ofreces." },
  { n: 2, t: "Contratos que se vencen solos",
    d: "El proveedor sigue exhibiendo sin pagar, o se va sin que nadie le proponga renovar.",
    con: "Avisos antes de vencer y «Renovar» con los mismos datos." },
  { n: 3, t: "Precios sin control",
    d: "Cada quien vende al valor que le parece y nadie compara con la tarifa.",
    con: "Tarifa de referencia por tipo de mueble y la diferencia a la vista." },
  { n: 4, t: "Lo vendido no se comprueba",
    d: "El proveedor paga y no hay prueba de que se montó. Llega el reclamo y no hay con qué responder.",
    con: "Foto del montaje con fecha y nombre, y tú la verificas." },
  { n: 5, t: "Lo de la casa, cada tienda a su manera",
    d: "Las góndolas que no se alquilan se surten según quien esté de turno. Lo que decidió la oficina no llega igual a todas las sedes.",
    con: "Planograma por cara y guía de montaje numerada: lo que decide la oficina llega escrito a cada sede." },
  { n: 6, t: "Todo depende de una persona",
    d: "Si quien lleva la hoja de cálculo se enferma o se va, se va con ella lo que se vendió, a quién y hasta cuándo.",
    con: "Cada contrato queda sobre el mueble, a la vista de quien tú decidas, con el permiso que le corresponde." },
];

/* ── los artefactos de «Con qué lo resuelve» ──────────────────────────────────
   Cada servicio se muestra con un dibujo hecho acá, en CSS o SVG, con datos de
   ejemplo: nada de capturas de la app (no van con la página y envejecen). Son
   decorado con su rótulo «ejemplo»; lo que dicen ya lo dice el texto. */

/** El plano en 2D: tres góndolas dobles con sus puntas y una nevera, cada
 *  mueble con el color de su estado. `[x, y, ancho, alto, estado]`, en px. */
const PLANO_2D: ReadonlyArray<readonly [number, number, number, number, Estado]> = [
  [26, 20, 34, 22, "tomado"], [26, 48, 16, 100, "libera"], [44, 48, 16, 100, "tomado"], [26, 154, 34, 22, "tomado"],
  [98, 20, 34, 22, "libre"], [98, 48, 16, 100, "resto"], [116, 48, 16, 100, "resto"], [98, 154, 34, 22, "libera"],
  [170, 20, 34, 22, "tomado"], [170, 48, 16, 100, "libre"], [188, 48, 16, 100, "tomado"], [170, 154, 34, 22, "libre"],
  [246, 34, 24, 128, "libera"],
];

/** La misma sala de ejemplo, en 3D y en chico. Se dibuja al renderizar (son
 *  funciones puras de `motor.ts`), así llega hecha en el HTML servido. */
const CAJA_3D = bbox(CENTRO, 1);
function Sala3D() {
  const m = 0.6;
  return (
    <svg className="sala3d" viewBox={`${CAJA_3D.x - m} ${CAJA_3D.y - m} ${CAJA_3D.w + 2 * m} ${CAJA_3D.h + 2 * m}`}
      preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {CENTRO.map((p) => {
        const f = caras(p, 1);
        return (
          <g key={p.llave} data-e={p.e}>
            <polygon className="c-der" points={f.right} />
            <polygon className="c-izq" points={f.left} />
            <polygon className="c-top" points={f.top} />
          </g>
        );
      })}
    </svg>
  );
}

function Rotulo({ children }: { children: ReactNode }) {
  return <div className="art__rot"><span>{children}</span><i>ejemplo</i></div>;
}

/* ── la página ────────────────────────────────────────────────────────────── */

/** `ingreso`: el formulario de ingreso, que `App.tsx` pasa armado cuando la
 *  portada pidió entrar (o cuando alguien sin sesión cae en `/login` o en una
 *  pantalla de adentro). Se abre en una VENTANA encima de la página, que queda
 *  atrás, oscurecida y quieta (dibujo aprobado el 2026-12-03): esta página no
 *  sabe qué hay adentro (ni sesión ni API). `alCerrarIngreso` la cierra: la ×,
 *  un toque afuera y Escape (este último lo escucha `IngresoPortada`). */
export default function Landing({ ingreso, alCerrarIngreso }: {
  ingreso?: ReactNode;
  alCerrarIngreso?: () => void;
} = {}) {
  const raizRef = useRef<HTMLDivElement | null>(null);
  const ventanaRef = useRef<HTMLDivElement | null>(null);
  /* Arranca en «oscuro», que es lo que trae el HTML servido, y recién después
     —antes del primer pintado— toma el tema guardado. Quien tiene «claro» no ve
     un destello: `assets/arranque-*.js` ya lo dejó puesto en el `<html>` y el
     CSS de los tokens claros también lo lee de ahí. */
  const [tema, setTema] = useState<Tema>("oscuro");
  usarEfectoDeMaqueta(() => { setTema(temaGuardado()); }, []);

  /* El tema se escribe en el `<html>` (para el fondo de la página) y en la
     raíz de la landing (para los tokens). Al desmontar se limpia: la
     aplicación de adentro tiene su propio tema y no se entera de este. */
  usarEfectoDeMaqueta(() => {
    const html = document.documentElement;
    html.classList.add("lp-activa");
    html.dataset.lpTema = tema;
    /* La barra del navegador del celular, del color del fondo del tema. */
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const barraAntes = meta?.content;
    if (meta) meta.content = tema === "claro" ? "#EFF1ED" : "#04070A";
    return () => {
      html.classList.remove("lp-activa");
      delete html.dataset.lpTema;
      if (meta && barraAntes) meta.content = barraAntes;
    };
  }, [tema]);

  /* La ventana de ingreso, mientras está abierta: lo de atrás queda inerte (ni
     foco ni lector de pantalla pasan por ahí), la página no se desplaza y el
     foco entra a la ventana. Al cerrar, todo vuelve y el foco regresa al botón
     que la abrió. */
  const abierto = !!ingreso;
  useEffect(() => {
    const raiz = raizRef.current;
    const ventana = ventanaRef.current;
    if (!abierto || !raiz || !ventana) return;
    const antes = document.activeElement as HTMLElement | null;
    const fondo = Array.from(raiz.children).filter((n) => !n.contains(ventana)) as HTMLElement[];
    fondo.forEach((n) => { n.setAttribute("inert", ""); n.setAttribute("aria-hidden", "true"); });
    /* Se frena en el `<body>`, no en el `<html>`: el que desplaza la página es
       el del cuerpo (`overflow-x: hidden`, arriba en el CSS), y tocar el del
       `<html>` cambiaba de caja y la página saltaba al principio. */
    const cuerpo = document.body;
    const barra = window.innerWidth - document.documentElement.clientWidth;
    const previo = { overflow: cuerpo.style.overflow, padding: cuerpo.style.paddingRight };
    cuerpo.style.overflow = "hidden";
    if (barra > 0) cuerpo.style.paddingRight = `${barra}px`;
    ventana.focus({ preventScroll: true });
    return () => {
      fondo.forEach((n) => { n.removeAttribute("inert"); n.removeAttribute("aria-hidden"); });
      cuerpo.style.overflow = previo.overflow;
      cuerpo.style.paddingRight = previo.padding;
      if (antes && document.contains(antes)) antes.focus({ preventScroll: true });
    };
  }, [abierto]);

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

  /* Movimiento reducido: se anota en la raíz de la landing y el CSS decide.
     Se escucha en vivo porque cambia. */
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const mr = window.matchMedia("(prefers-reduced-motion: reduce)");
    const marcar = () => raiz.setAttribute("data-reducido", mr.matches ? "1" : "0");
    marcar();
    mr.addEventListener("change", marcar);
    return () => mr.removeEventListener("change", marcar);
  }, []);

  /* La navegación viva: en qué sección va el lector. Un atributo, sin
     re-renderizar la página; un cálculo por cuadro como mucho. */
  useEffect(() => {
    const raiz = raizRef.current;
    if (!raiz) return;
    const enlaces = Array.from(raiz.querySelectorAll<HTMLAnchorElement>(".rail__nav a"));
    const secciones = enlaces.map((a) => raiz.querySelector(a.getAttribute("href") || ""));
    let pedido = false;
    const alScroll = () => {
      const y = document.documentElement.scrollTop + 140;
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

  /* El menú del celular: se cierra con Esc (y el foco vuelve a «Menú»), al
     tocar un enlace y al tocar fuera. */
  const menuRef = useRef<HTMLDetailsElement>(null);
  const alTeclearMenu = (e: React.KeyboardEvent) => {
    const m = menuRef.current;
    if (e.key !== "Escape" || !m?.open) return;
    m.open = false;
    m.querySelector("summary")?.focus();
  };
  const alTocarMenu = (e: React.MouseEvent) => {
    const m = menuRef.current;
    if (m && (e.target as Element).closest(".rail__hoja a")) m.open = false;
  };
  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      const m = menuRef.current;
      if (m?.open && !m.contains(e.target as Node)) m.open = false;
    };
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, []);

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
          <symbol id="lp-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></symbol>
          <symbol id="lp-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" /></symbol>
          <symbol id="lp-i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M13 6l6 6-6 6" /></symbol>
          <symbol id="lp-i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></symbol>
        </defs>
      </svg>

      <a href="#contenido" className="skip">Ir al contenido</a>

      <div className="deco" aria-hidden="true">
        <div className="deco__veil" />
        <div className="deco__grid" />
      </div>

      {/* ═══ LA BARRA ═══ */}
      <header className="rail">
        <div className="wrap">
          <div className="rail__in">
            <a className="mark" href="#top" aria-label="RECABRA, inicio">
              <Marca />
            </a>
            <nav className="rail__nav" aria-label="Secciones">
              <a href="#problema">El problema</a>
              <a href="#servicios">Servicios</a>
              <a href="#precio">Planes</a>
            </nav>
            <div className="rail__acts">
              <button className="iconbtn" type="button" onClick={cambiarTema}
                aria-label={tema === "oscuro" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                title="Claro / oscuro">
                <Ico n={tema === "oscuro" ? "sun" : "moon"} tam={18} />
              </button>
              <a className="rail__entrar" href="/login" onClick={irA("login")}>Ya tengo cuenta</a>
              <a className="btn btn--primary btn--sm" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
              {/* El menú del celular y la tablet (dibujo aprobado, 2026-12-08):
                  las secciones, «Ya tengo cuenta» y el tema, que en la barra
                  no caben. `<details>`: abre y cierra aunque no haya JS. */}
              <details className="rail__menu" ref={menuRef} onKeyDown={alTeclearMenu} onClick={alTocarMenu}>
                <summary><span className="rail__menu-abrir">Menú</span><span className="rail__menu-cerrar">Cerrar</span></summary>
                <div className="rail__hoja">
                  <nav aria-label="Secciones">
                    <a href="#problema">El problema</a>
                    <a href="#servicios">Servicios</a>
                    <a href="#precio">Planes</a>
                  </nav>
                  <div className="rail__hoja-pie">
                    <a className="btn btn--ghost" href="/login" onClick={irA("login")}>Ya tengo cuenta</a>
                    <button className="btn btn--ghost" type="button" onClick={cambiarTema}>
                      <Ico n={tema === "oscuro" ? "sun" : "moon"} tam={16} />
                      {tema === "oscuro" ? "Modo claro" : "Modo oscuro"}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          </div>
        </div>
      </header>

      <main id="contenido">
        {/* ═══ HERO ═══ El titular es el LCP: llega en el HTML servido y no
            espera a ningún script. La tienda se dibuja al hidratar. */}
        <section className="hero" id="top">
          <div className="wrap">
            <p className="eti">Para supermercados · alquiler de espacios y planogramas</p>
            <h1>Todo lo que se exhibe en tu supermercado, en un solo plano.</h1>
            <p className="lead hero__lead">
              Lo que alquilas a proveedores y lo que surtes tú: qué va en cada mueble, de quién
              es, a cuánto y hasta cuándo.
            </p>
            <p className="body hero__paso">
              Cuando eso se lleva en una hoja de cálculo y en la memoria de una persona, pasan cosas
              como estas:
            </p>

            <PlanoIsometrico casos={CASOS} />

            <p className="small hero__nota">
              La tienda del dibujo y sus casos son un ejemplo: no son de ningún cliente.
            </p>
            <PlanoEnTabla />

            <p className="frase">
              Que ningún espacio de tu tienda <em>deje de producir sin que te enteres.</em>
            </p>
            <div className="cta-row">
              <a className="btn btn--primary" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
              <a className="btn btn--ghost" href="#servicios">Ver cómo lo resuelve</a>
            </div>
            <p className="small hero__gratis">Empezar es gratis.</p>
          </div>
        </section>

        {/* ─ EL VIDEO ─ Sólo si los archivos están en el build (ver `video.ts`). */}
        {PUBLICO.video && (
          <section className="sec sec--video" aria-labelledby="lp-video-t">
            <div className="wrap">
              <p className="eti">En video</p>
              <h2 id="lp-video-t">Qué resuelve RECABRA, en un minuto</h2>
              <SeccionVideo />
            </div>
          </section>
        )}

        {/* ═══ EL PROBLEMA ═══ */}
        <section className="sec" id="problema" aria-labelledby="lp-problema-t">
          <div className="wrap">
            <p className="eti">El problema</p>
            <h2 id="lp-problema-t">Lo que pasa cuando los espacios se llevan de memoria</h2>
            <div className="dol">
              {DOLORES.map((d) => (
                <article className="tj dol__it" key={d.n}>
                  <span className="dol__n" aria-hidden="true">{d.n}</span>
                  <h3>{d.t}</h3>
                  <p className="body">{d.d}</p>
                  <div className="dol__con">
                    <span className="con__rot">Con RECABRA</span>
                    <p className="body">{d.con}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ═══ SERVICIOS ═══ Siete, cada uno con su artefacto dibujado. */}
        <section className="sec" id="servicios" aria-labelledby="lp-servicios-t">
          <div className="wrap">
            <p className="eti">Servicios</p>
            <h2 id="lp-servicios-t">Con qué lo resuelve</h2>
            <div className="bento">
              <article className="tj s7">
                <span className="tj__n">01 · El plano</span>
                <h3>Dibuja tu tienda</h3>
                <p className="body">
                  Cada sede, tal como está: góndolas, puntas, islas, neveras y cajas. En 2D para
                  dibujar y en 3D para mostrarle al proveedor.
                </p>
                <div className="art" aria-hidden="true">
                  <div className="plano2">
                    <div className="p2d">
                      <div className="p2d__in">
                        {PLANO_2D.map(([x, y, w, h, e], i) => (
                          <b key={i} data-e={e} style={{ left: x, top: y, width: w, height: h }} />
                        ))}
                      </div>
                      <small>2D · para dibujar</small>
                    </div>
                    <div className="p3d"><Sala3D /><small>3D · para mostrar</small></div>
                  </div>
                </div>
              </article>

              <article className="tj s5">
                <span className="tj__n">02 · Los contratos</span>
                <h3>Vende cada espacio</h3>
                <p className="body">
                  Tocas el mueble y registras el contrato: entero, por entrepaños o por porcentaje de
                  una cara; a precio fijo o por porcentaje de las ventas.
                </p>
                <div className="art" aria-hidden="true">
                  <Rotulo>PUN-01 · Punta de góndola</Rotulo>
                  <div className="ficha2">
                    <div className="f"><span>proveedor</span><span>Bebidas Zafiro</span></div>
                    <div className="f"><span>valor al mes</span><span>$ 1.300.000</span></div>
                    <div className="f"><span>fechas</span><span>1 dic 2026 → 28 feb 2027</span></div>
                    <div className="tot"><span>Total · 3 meses</span><span>$ 3.900.000</span></div>
                  </div>
                </div>
              </article>

              <article className="tj s4">
                <span className="tj__n">03 · Los avisos</span>
                <h3>Todos quedan avisados</h3>
                <p className="body">
                  Al guardar, el área comercial y el proveedor reciben su correo. Quien monta recibe
                  el suyo, sin ningún valor, cuando está la planometría. Y antes de vencer, tres avisos.
                </p>
                <div className="art" aria-hidden="true">
                  <div className="correos">
                    <div>Comercial<small>el acuerdo, con valor</small></div>
                    <div>Proveedor<small>la confirmación</small></div>
                    <div className="pun">Quien monta<small>sin ningún valor</small></div>
                  </div>
                  <div className="linea">
                    <span style={{ left: "8%" }} /><em style={{ left: "8%" }}>30 días</em>
                    <span style={{ left: "46%" }} /><em style={{ left: "46%" }}>15 días</em>
                    <span style={{ left: "76%" }} /><em style={{ left: "76%" }}>6 días</em>
                    <span className="fin" style={{ left: "97%" }} /><em style={{ left: "93%" }}>vence</em>
                  </div>
                </div>
              </article>

              <article className="tj s4">
                <span className="tj__n">04 · El montaje</span>
                <h3>Que quede montado</h3>
                <p className="body">
                  Quien monta abre un enlace, sin contraseña y sin ningún valor, y reporta con una
                  foto.
                </p>
                <div className="art" aria-hidden="true">
                  <div className="tel">
                    <div className="cod">PUN-01</div>
                    <div className="sub">Punta de góndola · sede CENTRO</div>
                    <div className="fotoM">Foto del montaje</div>
                    <div className="bot"><span className="si">Lo monté</span><span className="no">No pude</span></div>
                  </div>
                </div>
              </article>

              <article className="tj s4">
                <span className="tj__n">05 · Los planogramas</span>
                <h3>Planifica lo que no alquilas</h3>
                <p className="body">
                  Repartes la cara de las góndolas de la casa y mandas la guía de montaje numerada.
                </p>
                <div className="art" aria-hidden="true">
                  <Rotulo>GON-08 · cara A</Rotulo>
                  <div className="caraP">
                    <span className="c1"><b>1</b><u>Marca propia</u><em>40 %</em></span>
                    <span className="c2"><b>2</b><u>Aseo</u><em>35 %</em></span>
                    <span className="c3"><b>3</b><u>Promo</u><em>25 %</em></span>
                  </div>
                  <div className="reglaP"><span>0</span><span>96 cm</span><span>180 cm</span><span>240 cm</span></div>
                </div>
              </article>

              <article className="tj s6">
                <span className="tj__n">06 · Los indicadores</span>
                <h3>Mide lo que entra</h3>
                <p className="body">
                  Ocupación, ingreso mensual contratado, precio frente a tarifa, lo que está por
                  vencer y los montajes pendientes.
                </p>
                <div className="art" aria-hidden="true">
                  <Rotulo>Sede CENTRO · diciembre</Rotulo>
                  <div className="kpis">
                    <div>
                      <div className="k">Ocupación</div><div className="v">35 %</div>
                      <div className="barra"><i /></div><div className="d">8 de 23 espacios con contrato</div>
                    </div>
                    <div>
                      <div className="k">Por vencer</div><div className="v" data-e="libera">3</div>
                      <div className="d">contratos en los próximos 30 días</div>
                    </div>
                    <div>
                      <div className="k">Montajes</div><div className="v" data-e="tomado">2</div>
                      <div className="d">pendientes de verificar</div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="tj s6">
                <span className="tj__n">07 · La conexión</span>
                <div className="tj__tit">
                  <h3>Cobra por ventas con los datos de tu sistema</h3>
                  <span className="ped">A pedido</span>
                </div>
                <p className="body">
                  Con Siesa o con tu ERP, RECABRA te propone el corte de los contratos por porcentaje
                  de las ventas. Tú lo revisas y lo guardas.
                </p>
                <div className="art" aria-hidden="true">
                  <Rotulo>Corte propuesto · según Siesa</Rotulo>
                  <div className="corte">
                    <div className="t100"><i className="x1" /><i className="x2" /><i className="x3" /></div>
                    <div className="f"><span>Venta bruta</span><span>$ 4.200.000</span></div>
                    <div className="f"><span>− Descuentos y devoluciones</span><span>− $ 200.000</span></div>
                    <div className="f"><span>= Base</span><span>$ 4.000.000</span></div>
                    <div className="tot"><span>× 5 % = a cobrar</span><span>$ 200.000</span></div>
                  </div>
                </div>
              </article>
            </div>

            {/* El chat de ayuda se anuncia sólo con `CHAT_DE_SERVICIO` encendido
                en el build: apagado, no existe y no se promete. */}
            {PUBLICO.chat && (
              <p className="body servicios__chat">
                <b>Chat de ayuda dentro de la app.</b> Si eres el dueño de la cuenta, tienes el botón
                «Ayuda» dentro de RECABRA para escribirnos tus dudas sobre el servicio y mandarnos el
                comprobante de pago. Un archivo por mensaje: un PDF o una imagen de hasta 5 MB.
              </p>
            )}
          </div>
        </section>

        {/* ═══ PLANES ═══ Los valores salen del build (`entorno.ts`): acá no se
            escribe ningún precio a mano. */}
        <section className="sec" id="precio" aria-labelledby="lp-precio-t">
          <div className="wrap">
            <p className="eti">Planes</p>
            <h2 id="lp-precio-t">Empiezas gratis. Pagas cuando vas a vender.</h2>
            <div className="planes">
              <article className="tj">
                <h3>Plan gratis</h3>
                <p className="precio__tag">$ 0</p>
                <p className="body">
                  Para conocer RECABRA: dibujas el plano de cada sede, creas tus muebles, cargas tus
                  tarifas, invitas a tu equipo y recorres una sede de ejemplo.
                </p>
              </article>
              <article className="tj tj--pago">
                <h3>Plan pago</h3>
                {PUBLICO.precio && PUBLICO.precioEnLinea ? (
                  <>
                    <p className="precio__tag precio__tag--pago">{PUBLICO.precioEnLinea}</p>
                    <p className="small">{PUBLICO.precioUnidad ? `${PUBLICO.precioUnidad}, en línea` : "en línea"}</p>
                    <p className="small" data-precio-transferencia>
                      O {PUBLICO.precio} por transferencia, con descuento.
                    </p>
                  </>
                ) : PUBLICO.precio ? (
                  <>
                    <p className="precio__tag precio__tag--pago">{PUBLICO.precio}</p>
                    {PUBLICO.precioUnidad && <p className="small">{PUBLICO.precioUnidad}</p>}
                  </>
                ) : (
                  <p className="precio__tag precio__tag--texto">El valor se informa al pedir la activación</p>
                )}
                <p className="body">
                  Hace falta para registrar contratos y reservas y para guardar planogramas
                  {PUBLICO.integracion ? ", e incluye la integración con el ERP sin costo aparte" : ""}.
                </p>
              </article>
            </div>

            {/* Las condiciones, tal como estaban: en letra pequeña bajo las dos tarjetas. */}
            <div className="condiciones">
              <p className="small">
                Pides la activación desde tu propia cuenta, cuando vas a guardar el primer contrato o
                planograma.{" "}
                {PUBLICO.precioEnLinea
                  ? "Pagas en línea, con tarjeta, PSE o Bancolombia, y el plan se activa al instante; o por transferencia bancaria contra cuenta de cobro, con descuento. Los datos de la tarjeta los escribes en Wompi: RECABRA no los recibe ni los guarda."
                  : "Pagas por transferencia bancaria contra cuenta de cobro. No se usa pasarela de pagos y no te pedimos datos de tarjeta."}
              </p>
              {PUBLICO.correoContacto && (
                <p className="small">
                  Si tienes una cadena con varias sedes, revisamos el alcance en conjunto:{" "}
                  <a className="lnk" href={`mailto:${PUBLICO.correoContacto}`}>{PUBLICO.correoContacto}</a>.
                </p>
              )}
              <p className="small">Si una cuenta de cobro se vence:</p>
              <ol className="mora">
                <li><p className="estado__t">Primer aviso en pantalla; el servicio sigue sin cambios.</p></li>
                <li><p className="estado__t">Si la mora persiste, tu cuenta pasa a solo lectura: conservas el acceso y la consulta, pero no registras contratos nuevos.</p></li>
                <li><p className="estado__t">Tus datos no se eliminan por falta de pago. Cuando te pones al día, sigues donde quedaste.</p></li>
              </ol>
              <p className="small">
                <a className="lnk" href="/precios">Ver el detalle de los planes <span className="lnk__ir"><Ico n="arrow" tam={14} /></span></a>
              </p>
            </div>
          </div>
        </section>

        {/* ═══ CIERRE ═══ */}
        <section className="sec sec--cierre" id="cierre" aria-labelledby="lp-cierre-t">
          <div className="wrap">
            <div className="cierre">
              <div>
                <h2 id="lp-cierre-t">Empieza por una sede</h2>
                <p>Dibuja la sede con más espacios para alquilar y mira qué tienes libre esta temporada.</p>
              </div>
              <div className="cierre__cta">
                <a className="btn btn--oscuro" href="/login#registro" onClick={irA("registro")}>Crear mi cuenta</a>
                <a className="btn btn--borde" href="/login" onClick={irA("login")}>Ya tengo cuenta</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="pie">
        <div className="wrap">
          <div className="pie__grid">
            <div className="pie__col">
              <a className="mark" href="#top" aria-label="RECABRA, volver arriba">
                <Marca />
              </a>
              <p className="small">RECABRA · Gestión de espacios comerciales en supermercados</p>
              <p className="pie__arriba">
                <a className="lnk" href="#top">Volver arriba <span className="lnk__up"><Ico n="arrow" tam={14} /></span></a>
              </p>
            </div>
            <div className="pie__col">
              <h2 className="pie__t">Producto</h2>
              <ul>
                <li><a href="#servicios">Servicios</a></li>
                <li><a href="/como-funciona">Cómo funciona</a></li>
                <li><a href="/precios">Planes y precio</a></li>
                <li><a href="/que-es-recabra">Qué es RECABRA</a></li>
              </ul>
            </div>
            <div className="pie__col" id="guias">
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

      {/* ═══ LA VENTANA DE INGRESO ═══ Encima de la página, que queda atrás. */}
      {ingreso && (
        <div className="vent" onMouseDown={(e) => { if (e.target === e.currentTarget) alCerrarIngreso?.(); }}>
          <div className="card card--ingreso vent__caja" role="dialog" aria-modal="true"
            aria-label="Ingresar a RECABRA" tabIndex={-1} ref={ventanaRef}>
            <button className="vent__x" type="button" aria-label="Cerrar" title="Cerrar" onClick={() => alCerrarIngreso?.()}>
              <Ico n="close" tam={18} />
            </button>
            {ingreso}
          </div>
        </div>
      )}
    </div>
  );
}
