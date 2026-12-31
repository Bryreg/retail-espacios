import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { useFixtureStore } from "../../store/fixtureStore";
import { useAuthStore } from "../../store/authStore";
import { getContacts, getUsuarios, type ContactBook, type UsuariosResponse } from "../../api/auth";
export type { PasoInicial } from "../../utils/configuracionInicial";
import { pasosIniciales, type PasoInicial } from "../../utils/configuracionInicial";
import { useSedeDeEjemplo } from "../Plan/PlanEnPantalla";
import { usePlan } from "../Plan/usePlan";
import { useDisenoNuevo } from "../../store/disenoNuevo";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Ocultarla es de esta computadora y de este supermercado; se vuelve a
 *  mostrar desde Ajustes › Cuenta. */
const claveOculta = (cliente: string | null) => `recabra-config-inicial-oculta:${cliente ?? "-"}`;
export const EVENTO_CONFIGURACION = "recabra:config-inicial";

export function mostrarConfiguracionInicial(cliente: string | null): void {
  try { localStorage.removeItem(claveOculta(cliente)); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new Event(EVENTO_CONFIGURACION));
}

/** Los pasos y si se muestra (sólo administración, mientras falte algo y no
 *  se haya ocultado). */
export function useConfiguracionInicial(esAdmin: boolean) {
  const sedes = useFixtureStore((s) => s.sedes);
  const porSede = useFixtureStore((s) => s.fixturesBySede);
  const rates = useFixtureStore((s) => s.referenceRates);
  const cliente = useAuthStore((s) => s.cliente);
  const [contactos, setContactos] = useState<ContactBook | null>(null);
  const [usuarios, setUsuarios] = useState<UsuariosResponse | null>(null);
  const [oculta, setOculta] = useState(() => { try { return localStorage.getItem(claveOculta(cliente)) === "1"; } catch { return false; } });
  useEffect(() => {
    const re = () => { try { setOculta(localStorage.getItem(claveOculta(cliente)) === "1"); } catch { setOculta(false); } };
    window.addEventListener(EVENTO_CONFIGURACION, re);
    return () => window.removeEventListener(EVENTO_CONFIGURACION, re);
  }, [cliente]);
  // Se pide aunque esté oculta: con los pasos que faltan, el Inicio ofrece
  // «Configuración N de 6 · Continuar» junto a «Nuevo contrato».
  useEffect(() => {
    if (!esAdmin) return;
    getContacts().then(setContactos).catch(() => setContactos({ gerente: [], by_sede: {} }));
    getUsuarios().then(setUsuarios).catch(() => setUsuarios(null));
  }, [esAdmin]);
  const tarifas = Object.values(rates?.default ?? {}).filter((v) => v > 0).length;
  // La sede de ejemplo no es una sede del supermercado (2026-11-23): con ella
  // sola, «Crear las sedes» y «Dibujar el plano» siguen pendientes.
  const ejemplo = useSedeDeEjemplo();
  const propias = useMemo(() => sedes.filter((s) => s !== ejemplo), [sedes, ejemplo]);
  const nuevo = useDisenoNuevo((s) => s.nuevo);
  const planGratis = usePlan()?.plan === "gratis";
  const pasos = useMemo(() => pasosIniciales({
    sedes: propias, porSede, tarifas, contactos, usuarios,
    ...(nuevo ? { disenoNuevo: { ejemplo, planGratis } } : {}),
  }), [propias, porSede, tarifas, contactos, usuarios, nuevo, ejemplo, planGratis]);
  const hechos = pasos.filter((p) => p.hecho).length;
  const ocultar = () => { try { localStorage.setItem(claveOculta(cliente), "1"); } catch { /* queda en esta pestaña */ } setOculta(true); };
  return {
    pasos, hechos, ocultar,
    visible: esAdmin && !oculta && hechos < pasos.length,
    /** Falta algún paso (se muestre la lista o no). */
    pendiente: esAdmin && hechos < pasos.length,
    mostrar: () => mostrarConfiguracionInicial(cliente),
  };
}

/**
 * La configuración inicial (rediseño UX 2026-10, etapa 8): los seis pasos de
 * un supermercado nuevo, con el avance «N de 6». Cada paso dice lo que falta y
 * lo ya hecho, con los datos de verdad; el siguiente pendiente lleva la única
 * acción amarilla de la pantalla. Se oculta y se vuelve a mostrar desde
 * Ajustes › Cuenta.
 */
export default function ConfiguracionInicial({ pasos, hechos, onIr, onOcultar }: {
  pasos: PasoInicial[];
  hechos: number;
  onIr: (destino: PasoInicial["ir"]) => void;
  onOcultar: () => void;
}) {
  const siguiente = pasos.find((p) => !p.hecho);
  // Cuando falta poco (uno o dos pasos), la lista muestra sólo lo que falta:
  // con los seis pasos a la vista, a 1366×657 llenaba la primera pantalla y
  // las cifras del Inicio quedaban abajo. Los hechos, a un toque.
  const faltan = pasos.length - hechos;
  const compacta = faltan > 0 && faltan <= 2;
  const [todos, setTodos] = useState(false);
  const aLaVista = compacta && !todos ? pasos.filter((p) => !p.hecho) : pasos;
  return (
    <section className={"ini-config" + (compacta && !todos ? " compacta" : "")} data-configuracion-inicial aria-label="Configuración inicial">
      <header>
        <div>
          <h2>Configuración inicial</h2>
          <p>{hechos} de {pasos.length} · {faltan === 1 ? "falta un paso" : `faltan ${faltan} pasos`} para dejar el supermercado listo</p>
        </div>
        <div className="ini-config-der">
          {compacta && (
            <button type="button" className="ini-config-ocultar" onClick={() => setTodos((x) => !x)} aria-expanded={todos} data-ver-todos-los-pasos>
              {todos ? "Ver sólo lo que falta" : `Ver los ${pasos.length} pasos`}
            </button>
          )}
          <button type="button" className="ini-config-ocultar" onClick={onOcultar} title="Ocultar (se vuelve a mostrar desde Ajustes › Cuenta)">
            <X {...ICONO} /> Ocultar
          </button>
        </div>
      </header>
      <div className="ini-config-avance" role="progressbar" aria-label="Avance de la configuración inicial" aria-valuetext={`${hechos} de ${pasos.length} pasos`} aria-valuemin={0} aria-valuemax={pasos.length} aria-valuenow={hechos}>
        <i style={{ width: `${(hechos / pasos.length) * 100}%` }} />
      </div>
      <ol>
        {aLaVista.map((p) => (
          <li key={p.n} data-paso={p.n} data-hecho={p.hecho || undefined}>
            <span className="num">{p.hecho ? <Check {...ICONO} /> : p.n}</span>
            <span className="t"><b>{p.titulo}</b><small>{p.detalle}</small></span>
            <button type="button" className={p === siguiente ? "btn-principal" : "ini-config-btn"} onClick={() => onIr(p.ir)}>
              {p.hecho ? "Ver" : p.boton}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
