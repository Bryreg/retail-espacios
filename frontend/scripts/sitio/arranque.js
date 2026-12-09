/*
 * Lo primero que corre en una página pública, ANTES del primer pintado.
 * Va como archivo propio (`/assets/arranque-<hash>.js`, en el <head>, sin
 * `defer`): la CSP no admite scripts en línea, y esto tiene que decidir antes
 * de que el navegador dibuje el HTML que ya vino servido. Baja en paralelo con
 * la hoja de estilos, que bloquea igual, así que no le agrega una espera.
 *
 *  1. EL TEMA. El HTML servido trae «oscuro». Quien eligió el claro lo tiene en
 *     `localStorage`: se pasa al <html> y el CSS lo lee de ahí. Sin destello.
 *  2. LA PORTADA NO ES PARA TODOS. `/` trae la portada dibujada, pero quien
 *     tiene sesión abierta ve la aplicación, y quien llega por un enlace de
 *     montaje o de guía (`/?montar=…&t=…`, `/?guia=…`) ve su pantalla. A esos
 *     se les esconde la portada servida hasta que la aplicación toma el lugar
 *     (`main.tsx` saca la marca). Sin esto verían un parpadeo de la portada.
 *     La sesión no se lee: sólo se mira si HAY una guardada.
 *  3. EL BOTÓN DE TEMA de las páginas de contenido, que no cargan React.
 *  4. EL PÓSTER DEL VIDEO en el celular: el `<video data-poster-celular>` toma
 *     el póster sin letras en pantallas angostas (el mismo ancho que
 *     `ANCHO_DEL_CELULAR`, en `SeccionVideo.tsx`).
 *
 * ES5 a propósito: no pasa por ningún empaquetador.
 */
(function () {
  var html = document.documentElement;
  var LLAVE_TEMA = "recabra-tema-landing";
  var LLAVE_SESION = "retail-auth-v1";

  function temaGuardado() {
    try { return window.localStorage.getItem(LLAVE_TEMA) === "claro" ? "claro" : "oscuro"; }
    catch (e) { return "oscuro"; }
  }

  function haySesion() {
    try {
      var cruda = window.localStorage.getItem(LLAVE_SESION);
      if (!cruda) return false;
      var guardado = JSON.parse(cruda);
      return !!(guardado && guardado.state && guardado.state.token);
    } catch (e) { return false; }
  }

  var esPortada = html.getAttribute("data-pagina") === "portada";
  var ocultar = false;
  if (esPortada) {
    var ruta = window.location.pathname;
    var enLaRaiz = ruta === "/" || ruta === "" || ruta === "/index.html";
    var porEnlace = /[?&](t|montar|montaje|guia)=/.test(window.location.search);
    ocultar = !enLaRaiz || porEnlace || haySesion();
  }

  /* La barra del navegador del celular toma el color del fondo del tema
     (`theme-color`); fijo en oscuro, quedaba negra con el tema claro. */
  function pintarBarra(tema) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", tema === "claro" ? "#EFF1ED" : "#04070A");
  }

  if (ocultar) {
    html.className = (html.className.replace(/(^|\s)lp-activa(\s|$)/, " ") + " sin-portada").replace(/^\s+|\s+$/g, "");
    html.removeAttribute("data-lp-tema");
  } else {
    html.setAttribute("data-lp-tema", temaGuardado());
    pintarBarra(temaGuardado());
  }

  /* El botón de tema de las páginas de contenido (`data-cambiar-tema`). La
     portada tiene el suyo, de React, y no lleva este atributo. */
  function poner(tema) {
    html.setAttribute("data-lp-tema", tema);
    var raiz = document.querySelector(".lp");
    if (raiz) raiz.setAttribute("data-lp-tema", tema);
    pintarBarra(tema);
    var botones = document.querySelectorAll("[data-cambiar-tema]");
    for (var i = 0; i < botones.length; i++) {
      botones[i].setAttribute("aria-label", tema === "oscuro" ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
      botones[i].setAttribute("data-tema", tema);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (typeof window.matchMedia !== "function" || !window.matchMedia("(max-width: 820px)").matches) return;
    var videos = document.querySelectorAll("video[data-poster-celular]");
    for (var i = 0; i < videos.length; i++) {
      var p = videos[i].getAttribute("data-poster-celular");
      if (p && videos[i].paused && !videos[i].currentTime) videos[i].setAttribute("poster", p);
    }
  });

  if (!esPortada) {
    /* El menú del celular (`details[data-menu]`): se cierra con Esc —y el foco
       vuelve a «Menú»—, al tocar un enlace y al tocar fuera. La portada hace lo
       mismo desde React. */
    var menuAbierto = function () { return document.querySelector("details[data-menu][open]"); };
    document.addEventListener("keydown", function (e) {
      var m = menuAbierto();
      if (e.key !== "Escape" || !m) return;
      m.open = false;
      var s = m.querySelector("summary");
      if (s) s.focus();
    });
    document.addEventListener("pointerdown", function (e) {
      var m = menuAbierto();
      if (m && !m.contains(e.target)) m.open = false;
    });
    document.addEventListener("click", function (e) {
      var m = menuAbierto();
      var a = e.target && e.target.closest ? e.target.closest(".rail__hoja a") : null;
      if (m && a) m.open = false;
    });
    document.addEventListener("DOMContentLoaded", function () { poner(temaGuardado()); });
    document.addEventListener("click", function (e) {
      var t = e.target;
      while (t && t !== document) {
        if (t.getAttribute && t.getAttribute("data-cambiar-tema") !== null) {
          var siguiente = html.getAttribute("data-lp-tema") === "claro" ? "oscuro" : "claro";
          try { window.localStorage.setItem(LLAVE_TEMA, siguiente); } catch (err) { /* vale para esta visita */ }
          poner(siguiente);
          return;
        }
        t = t.parentNode;
      }
    });
  }
})();
