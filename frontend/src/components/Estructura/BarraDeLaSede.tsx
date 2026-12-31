import { Fragment, useCallback, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { pestanaDe, pestanasPara, rutaDeCon, vistasDe } from "../../estructura";
import type { Modulo } from "../../modulos";
import { fechaCorta } from "../../utils/propuesta";
import { hoyEnColombia } from "../../utils/canon";
import { teTocaATi, type CuentaDeSede } from "../../utils/resumenDeSede";
import { RotuloSinPagar, useSedeDeEjemplo } from "../Plan/PlanEnPantalla";
import CuentaDeLaSede from "./CuentaDeLaSede";
import { useFixtureStore } from "../../store/fixtureStore";
import "./estructura.css";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/**
 * La barra de la sede (diseño nuevo, etapa 1; dibujo aprobado
 * `png/03-barra-de-la-sede.png`): «← Todas las sedes», el nombre de la sede y
 * la fecha de hoy, y las cinco pestañas en tres grupos. Cambiar de sede es
 * volver a «Tus sedes»: no hay menú desplegable.
 *
 * Las insignias cuentan «Te toca a ti»: lo de Pendientes de la sede, el de
 * ventas en el Panel de ventas y el de planogramas en el de planogramas (la
 * misma cuenta que la fila de la sede en «Tus sedes»). Desde la etapa 5 A,
 * para quien administra, la de ventas es la columna «Te toca a ti» del panel:
 * muebles, no avisos.
 *
 * Adentro de cada pestaña van, por ahora, las pantallas de hoy
 * (`estructura.ts`); las que tienen más de una (el Panel de ventas, Diseñar el
 * plano) llevan sus vistas a la derecha de las pestañas.
 */
export default function BarraDeLaSede({ sede, modulo, esAdmin, alLado }: {
  sede: string;
  modulo: Modulo;
  esAdmin: boolean;
  /** Lo que va a la derecha de las vistas en esa pestaña (el botón «Pendientes»
   *  en el Panel de ventas). */
  alLado?: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const sedeVacia = useFixtureStore((s) => (s.fixturesBySede[sede]?.length ?? 0) === 0 && s.lastSyncedAt != null);
  const ejemplo = useSedeDeEjemplo();
  const deEjemplo = !!ejemplo && ejemplo.trim().toUpperCase() === sede.trim().toUpperCase();
  const [cuenta, setCuenta] = useState<CuentaDeSede | null>(null);
  const alContar = useCallback((c: CuentaDeSede) => setCuenta((antes) => {
    if (antes && antes.sede === c.sede && antes.avisos.length === c.avisos.length
      && antes.avisos.every((a, i) => a.clave === c.avisos[i].clave)
      && (antes.panel?.n ?? null) === (c.panel?.n ?? null)
      && (antes.panelDePlanogramas?.n ?? null) === (c.panelDePlanogramas?.n ?? null)) return antes;
    return c;
  }), []);
  const toca = cuenta && cuenta.sede === sede ? teTocaATi(cuenta.avisos, cuenta.panel, cuenta.panelDePlanogramas) : null;
  const actual = pestanaDe(modulo);
  const pestanas = pestanasPara(esAdmin);
  const vistas = vistasDe(actual, esAdmin);
  /** Una vista con su dirección está marcada si se está en ella (el Panel de
   *  planogramas y Montajes son el mismo módulo, etapa 5 E). */
  const enRuta = (r: string) => { const p = pathname.replace(/\/+$/, "") || "/"; return p === r || p.startsWith(`${r}/`); };
  const marcada = (v: { modulo: Modulo; ruta?: string }) => (v.ruta && (vistas ?? []).filter((o) => o.modulo === v.modulo).length > 1
    ? enRuta(v.ruta) : modulo === v.modulo);
  const insignia = (id: string) => (!toca ? 0 : id === "panel-ventas" ? toca.ventas : id === "panel-planogramas" ? toca.planogramas : 0);

  return (
    <div className="dn-sedebar" data-barra-de-la-sede>
      <div className="dn-sedebar-fila">
        <Link to="/" className="dn-btn dn-btn-fantasma dn-btn-chico dn-volver" data-volver-sedes>
          <ArrowLeft {...ICONO} /> Todas las sedes
        </Link>
        <span className="dn-sep" aria-hidden="true" />
        <span className="dn-sede-nombre" data-sede-de-la-barra>{sede}</span>
        {deEjemplo && <span className="dn-ins" title="Sus proveedores, marcas y contratos son inventados. Sirve para practicar.">De práctica</span>}
        <RotuloSinPagar sede={sede} />
        {/* En una sede vacía la fecha todavía no dice nada (spec F3, H12). */}
        {!sedeVacia && <span className="dn-hoy">Hoy, {fechaCorta(hoyEnColombia())}</span>}
      </div>
      <div className="dn-pestanas-fila">
        <nav className="dn-pestanas" aria-label="Secciones de la sede">
          {[1, 2, 3].map((g, i) => {
            const del = pestanas.filter((p) => p.grupo === g);
            if (del.length === 0) return null;
            return (
              <Fragment key={g}>
                {i > 0 && pestanas.some((p) => p.grupo < g) && <span className="dn-pestanas-div" aria-hidden="true" />}
                <div className="dn-pestanas-grupo">
                  {del.map((p) => {
                    const n = insignia(p.id);
                    return (
                      <Link key={p.id} to={vistasDe(p.id, esAdmin)?.[0]?.ruta ?? rutaDeCon(p.modulos[0], true, esAdmin)} className="dn-pestana"
                        aria-current={actual === p.id ? "page" : undefined} data-pestana={p.id}>
                        {p.texto}
                        {n > 0 && <><span className="dn-cuenta" aria-hidden="true" data-insignia={p.id}>{n}</span><span className="sr-only">, {n} te {n === 1 ? "toca" : "tocan"} a ti</span></>}
                      </Link>
                    );
                  })}
                </div>
              </Fragment>
            );
          })}
        </nav>
        {(vistas || alLado) && (
          <div className="dn-vistas-lado">
            {vistas && (
              <div className="dn-vistas" role="group" aria-label="Vista" data-vistas-de-la-pestana>
                {vistas.map((v) => (
                  <button key={v.ruta ?? v.modulo} type="button" aria-pressed={marcada(v)} title={v.para}
                    onClick={() => navigate(v.ruta ?? rutaDeCon(v.modulo, true, esAdmin))} data-vista={v.modulo}>
                    {v.texto}
                  </button>
                ))}
              </div>
            )}
            {alLado}
          </div>
        )}
      </div>
      <CuentaDeLaSede key={sede} sede={sede} alContar={alContar} />
    </div>
  );
}
