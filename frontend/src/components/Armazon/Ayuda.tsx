import Cajon from "./Cajon";
import { ayudaDeLaPantalla, terminosDeLaPantalla } from "../../acciones";
import type { Modulo } from "../../modulos";
import { useFixtureStore } from "../../store/fixtureStore";

/**
 * La ayuda «?» de cada pantalla (rediseño UX 2026-10, etapa 8): qué hace, en
 * tres pasos, y la definición de cada término que aparece en ella. Las cifras
 * tienen su propio «?» con la fórmula (Indicadores › Diccionario). A quien
 * trabaja en la tienda no le define los términos de plata (`plata` en el
 * glosario) ni le nombra lo que sólo ve administración (`ayudaDeLaPantalla`).
 */
export default function Ayuda({ modulo, esAdmin, onCerrar, onDiccionario }: {
  modulo: Modulo;
  /** Quien no administra no ve plata: ni «Canon» ni la tarifa en los términos. */
  esAdmin: boolean;
  onCerrar: () => void;
  onDiccionario: () => void;
}) {
  const variasSedes = useFixtureStore((s) => s.sedes.length > 1);
  const a = ayudaDeLaPantalla(modulo, esAdmin, variasSedes);
  const terminos = terminosDeLaPantalla(modulo, esAdmin);
  return (
    <Cajon titulo={`Ayuda · ${a.titulo}`} sub="Qué hace esta pantalla y qué quiere decir cada término" onCerrar={onCerrar} etiqueta="Ayuda de la pantalla" ancho={440}>
      <div className="ayuda" data-ayuda={modulo}>
        <p className="ayuda-que">{a.que}</p>
        <ol className="ayuda-pasos">{a.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
        <h3>Términos de esta pantalla</h3>
        <dl className="ayuda-terminos">
          {terminos.map((t) => (<div key={t.termino}><dt>{t.termino}</dt><dd>{t.definicion}</dd></div>))}
        </dl>
        <p className="ayuda-pie">
          Cada cifra tiene su «?» con la fórmula, el periodo y la meta.{" "}
          <button type="button" className="ayuda-enlace" onClick={onDiccionario}>Abrir el diccionario de métricas</button>
          {" "}· Ctrl K busca cualquier función por su nombre.
        </p>
      </div>
    </Cajon>
  );
}
