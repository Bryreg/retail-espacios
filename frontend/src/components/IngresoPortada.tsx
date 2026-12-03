import { Suspense, lazy, useEffect } from "react";

const Login = lazy(() => import("../pages/Login"));

/**
 * El ingreso en la VENTANA de la portada (Fase 10; ventana desde el
 * 2026-12-03). «Crear mi cuenta» y «Ya tengo cuenta» no saltan a `/login`: la
 * landing dispara `recabra:ingresar`, `App.tsx` arma este componente y se lo
 * pasa a `<Landing ingreso={…}>`, que lo abre encima de la página. Es también
 * lo que ve quien llega sin sesión a `/login` (la invitación, una sesión que
 * se cerró) o a una pantalla de adentro. El formulario de siempre entra
 * perezoso. Cierra la × de la ventana, un toque afuera o Escape.
 *
 * Mientras está montado, el `<html>` toma el tema de la landing (oscuro salvo
 * que la portada esté en claro) para que los tokens de :root del formulario
 * pinten a juego —y lo sigue si cambia—; al desmontarse vuelve lo que había.
 */
export default function IngresoPortada({ modo, onCerrar }: {
  modo: "login" | "registro";
  onCerrar: () => void;
}) {
  useEffect(() => {
    const html = document.documentElement;
    const antes = html.dataset.tema;
    const seguir = () => {
      const quiere = html.dataset.lpTema === "claro" ? undefined : "oscuro";
      if (html.dataset.tema === quiere) return;
      if (quiere === undefined) delete html.dataset.tema;
      else html.dataset.tema = quiere;
    };
    seguir();
    // La portada fija su tema un instante después de montarse (lee el guardado):
    // si la ventana ya estaba abierta, hay que seguirla.
    const ojo = new MutationObserver(seguir);
    ojo.observe(html, { attributes: true, attributeFilter: ["data-lp-tema"] });
    return () => {
      ojo.disconnect();
      if (antes === undefined) delete html.dataset.tema;
      else html.dataset.tema = antes;
    };
  }, []);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  return (
    <div>
      <Suspense fallback={<div aria-busy="true" style={{ minHeight: 320 }} />}>
        <Login enHoja modoInicial={modo} />
      </Suspense>
    </div>
  );
}
