/* ============================================================================
   RECABRA · Plataforma — las listas de clientes cuando son muchas

   La consola nació con un cliente y creció a cinco: cada tabla pintaba a
   todos. Con el alta abierta van a ser cientos, y una tabla de 300 filas con
   sus botones no se lee ni se encuentra a nadie en ella.

   Una sola regla para las tres listas que nombran a cada cliente (la cola de
   llamadas, los estados de cuenta y los cobros): se ven de a `PASO` filas,
   con «Ver más», y se busca por nombre o por código. **Con `PASO` clientes o
   menos no aparece nada de esto**: la pantalla es la de siempre.

   El orden no lo toca: cada lista llega ordenada por lo que importa (la cola,
   por urgencia), así que las primeras filas son las que hay que mirar.
   ========================================================================== */

import { useMemo, useState, type ReactNode } from "react";
import { plural } from "./formato";

/** Cuántas filas se ven de entrada y cuántas suma cada «Ver más». */
export const PASO = 25;

/** Sin tildes ni mayúsculas: «olimpica» encuentra «Olímpica». */
function paraBuscar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Las filas que coinciden con lo buscado (todas si no se buscó nada). */
function filtrarPorTexto<T>(filas: T[], busca: string, texto: (fila: T) => string): T[] {
  const q = paraBuscar(busca);
  return q ? filas.filter((f) => paraBuscar(texto(f)).includes(q)) : filas;
}

interface ListaLarga<T> {
  visibles: T[];
  /** `null` cuando la lista es corta: no hay nada que mostrar arriba. */
  buscador: ReactNode;
  /** `null` cuando no queda nada por ver. */
  pie: ReactNode;
}

/**
 * `filas` ya viene ordenada y filtrada por lo que la tabla decida; acá se
 * busca por texto y se corta. `fijas` son las que se ven siempre aunque queden
 * más abajo del corte (la fila que alguien abrió desde otro lado).
 */
export function useListaLarga<T>(
  filas: T[],
  texto: (fila: T) => string,
  opciones: { rotulo: string; fija?: (fila: T) => boolean; filtro?: ReactNode; inicial?: string } = { rotulo: "Buscar" }
): ListaLarga<T> {
  // `inicial`: lo que se buscó en la barra de la consola y coincidió con más
  // de un cliente (2026-11-24).
  const [busca, setBusca] = useState(opciones.inicial ?? "");
  const [cuantas, setCuantas] = useState(PASO);
  const coinciden = useMemo(() => filtrarPorTexto(filas, busca, texto), [filas, busca, texto]);
  const larga = filas.length > PASO || busca !== "" || !!opciones.filtro;
  const visibles = useMemo(() => {
    const primeras = coinciden.slice(0, cuantas);
    if (!opciones.fija) return primeras;
    const resto = coinciden.slice(cuantas).filter(opciones.fija);
    return resto.length ? [...primeras, ...resto] : primeras;
  }, [coinciden, cuantas, opciones.fija]);

  const buscador = larga ? (
    <div className="plat-filtros">
      <label>
        {opciones.rotulo}{" "}
        <input
          type="search"
          value={busca}
          placeholder="Nombre o código"
          onChange={(e) => {
            setBusca(e.target.value);
            setCuantas(PASO);
          }}
        />
      </label>
      {opciones.filtro}
      <span className="plat-nota" style={{ margin: 0 }} role="status">
        {coinciden.length === filas.length
          ? plural(filas.length, "cliente", "clientes")
          : `${coinciden.length} de ${plural(filas.length, "cliente", "clientes")}`}
      </span>
    </div>
  ) : null;

  const faltan = coinciden.length - Math.min(cuantas, coinciden.length);
  const pie =
    faltan > 0 ? (
      <p className="plat-nota">
        Se ven {Math.min(cuantas, coinciden.length)} de {coinciden.length}.{" "}
        <button type="button" className="plat-btn mini" onClick={() => setCuantas((n) => n + PASO)}>
          Ver {Math.min(PASO, faltan)} más
        </button>
      </p>
    ) : coinciden.length === 0 && filas.length > 0 ? (
      <p className="plat-nota">Ningún cliente coincide con lo que buscaste.</p>
    ) : null;

  return { visibles, buscador, pie };
}
