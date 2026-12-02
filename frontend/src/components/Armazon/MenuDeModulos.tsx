import { Link } from "react-router-dom";
import { LogoRecabra } from "../Marca/Logo";
import { Armchair, BarChart3, CreditCard, FileText, Hammer, House, LayoutGrid, Map as IconoPlano, Settings, Tag, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { RUTA_DE, puedeAbrir, type Modulo } from "../../modulos";
import type { TemaDeAjustes } from "../../store/armazonStore";

/** El ícono del menú: el mismo tamaño y trazo que la barra (hoja de piezas). */
const ICONO_MENU = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

interface ItemDelMenu {
  modulo: Modulo;
  /** El nombre entero, en el menú lateral. */
  largo: string;
  /** El nombre en el riel y en la barra de abajo, donde no entra el largo. */
  corto: string;
  /** Para qué sirve, en el `title`: el nombre solo no siempre lo dice. */
  para: string;
  /** Lo que lee quien no administra, si `para` nombra plata (2026-11-22). */
  paraSinPlata?: string;
  Icono: LucideIcon;
}

/** Los módulos, en el orden del dibujo aprobado. «Plano de la sede» junta lo
 *  que eran dos pestañas (Plano y Editor 3D): adentro se elige 2D | 3D. Es la
 *  lista del riel angosto (640–1023 px y el Plano) y de la barra de abajo del
 *  teléfono, donde no entran las entradas que se sumaron al ordenar el menú
 *  por el trabajo de cada rol (2026-11-24). */
export const ITEMS_DEL_MENU: ItemDelMenu[] = [
  { modulo: "inicio", largo: "Inicio", corto: "Inicio", Icono: House,
    para: "Lo que pide atención hoy en la sede" },
  { modulo: "contratos", largo: "Contratos", corto: "Contratos", Icono: FileText,
    para: "Qué está disponible para unas fechas y el contrato, ahí mismo" },
  { modulo: "indicadores", largo: "Indicadores", corto: "Indicadores", Icono: BarChart3,
    para: "Cómo va la sede: canon, ocupación, vencimientos y lo que hay que revisar",
    paraSinPlata: "Cómo va la sede: ocupación, vencimientos, montajes y lo que hay que revisar" },
  { modulo: "montajes", largo: "Montajes", corto: "Montajes", Icono: Hammer,
    para: "Que lo contratado y lo planificado quede armado en la tienda" },
  { modulo: "plano", largo: "Plano de la sede", corto: "Plano", Icono: IconoPlano,
    para: "Dibujar la tienda en 2D y verla en 3D" },
];

const DE = (m: Modulo) => ITEMS_DEL_MENU.find((i) => i.modulo === m)!;

/** Una entrada que sólo va en el menú ancho (no en el riel ni en el teléfono). */
type Entrada =
  | { tipo: "modulo"; item: ItemDelMenu; soloAncho?: boolean }
  | { tipo: "accion"; id: string; largo: string; para: string; Icono: LucideIcon; hacer: () => void };

/** El menú de quien administra, ordenado por su trabajo (organización por
 *  rol, 2026-11-24; pedido del dueño): Inicio · Vender · Montar · Seguir ·
 *  Preparar. Cada grupo lleva su rótulo chico. */
function gruposDeAdministracion(acciones: { onTarifas?: () => void }): { rotulo: string | null; entradas: Entrada[] }[] {
  return [
    { rotulo: null, entradas: [{ tipo: "modulo", item: DE("inicio") }] },
    { rotulo: "Vender", entradas: [{ tipo: "modulo", item: DE("contratos") }] },
    { rotulo: "Montar", entradas: [
      { tipo: "modulo", item: DE("montajes") },
      { tipo: "modulo", soloAncho: true, item: { modulo: "caras", largo: "Planogramas", corto: "Planogramas", Icono: LayoutGrid,
        para: "Qué va en cada cara de los muebles de la tienda, su guía y cómo va su montaje" } },
    ] },
    { rotulo: "Seguir", entradas: [{ tipo: "modulo", item: DE("indicadores") }] },
    { rotulo: "Preparar", entradas: [
      { tipo: "modulo", item: DE("plano") },
      { tipo: "modulo", soloAncho: true, item: { modulo: "muebles", largo: "Mis muebles", corto: "Muebles", Icono: Armchair,
        para: "Los muebles de tu supermercado, con sus medidas: crearlos, editarlos y retirarlos" } },
      ...(acciones.onTarifas ? [{ tipo: "accion" as const, id: "tarifas", largo: "Tarifas", Icono: Tag,
        para: "Las tarifas de referencia por tipo de mueble, general y por sede", hacer: acciones.onTarifas }] : []),
    ] },
  ];
}

/** El módulo del menú que se marca: el 3D y «Mis muebles» son parte del Plano.
 *  (En el Plano el menú es siempre el riel, donde «Planogramas» y «Mis
 *  muebles» no van: se marca «Plano de la sede».) */
function marcado(actual: Modulo | null): Modulo | null {
  return actual === "plano3d" || actual === "muebles" || actual === "caras" ? "plano" : actual;
}

function Item({ item, actual, esAdmin, soloAncho = false }: { item: ItemDelMenu; actual: Modulo | null; esAdmin: boolean; soloAncho?: boolean }) {
  const { modulo, largo, corto, Icono } = item;
  const para = esAdmin ? item.para : item.paraSinPlata ?? item.para;
  return (
    <Link
      to={RUTA_DE[modulo]}
      className={"item-menu" + (soloAncho ? " solo-ancho" : "")}
      title={para}
      aria-current={!soloAncho && marcado(actual) === modulo ? "page" : undefined}
      data-modulo={modulo}
    >
      <Icono {...ICONO_MENU} />
      <span className="largo">{largo}</span>
      <span className="corto" aria-hidden>{corto}</span>
    </Link>
  );
}

/** Un botón del menú que abre una ventana (Tarifas) o Ajustes en una sección.
 *  Sólo en el menú ancho. */
function Boton({ id, largo, para, Icono, hacer }: { id: string; largo: string; para: string; Icono: LucideIcon; hacer: () => void }) {
  return (
    <button type="button" className="item-menu solo-ancho" onClick={hacer} title={para} data-entrada={id}>
      <Icono {...ICONO_MENU} />
      <span className="largo">{largo}</span>
    </button>
  );
}

/** El menú de módulos: lateral desde 640 px (riel entre 640 y 1023) y barra
 *  de abajo en el teléfono (`armazon.css`). Ajustes es de quien administra y
 *  va aparte, abajo del menú: no es un lugar donde se trabaja todos los días.
 *
 *  Quien administra lo ve ordenado por su trabajo, en grupos con rótulo
 *  (2026-11-24): Inicio · Vender (Contratos) · Montar (Montajes,
 *  Planogramas) · Seguir (Indicadores) · Preparar (Plano de la sede, Mis
 *  muebles, Tarifas); al final Planes y precio y Ajustes, y el dueño además
 *  Equipo y Cuenta y suscripción. En el riel angosto y en el teléfono no
 *  entran: ahí quedan las entradas de siempre. Quien trabaja en la tienda,
 *  como siempre: Inicio, Indicadores y Montajes. */
export function MenuLateral({ actual, esAdmin, esDuenio = false, clienteNombre, sede, onAjustes, onAbrirAjustes, onTarifas }: {
  actual: Modulo | null;
  esAdmin: boolean;
  /** El dueño del supermercado: además, Equipo y Cuenta y suscripción. */
  esDuenio?: boolean;
  clienteNombre: string | null;
  sede: string;
  onAjustes: () => void;
  /** Ajustes abierto en una sección («Equipo», «Cuenta y suscripción»). */
  onAbrirAjustes?: (tema: TemaDeAjustes) => void;
  /** La ventana «Tarifas de referencia». */
  onTarifas?: () => void;
}) {
  const items = ITEMS_DEL_MENU.filter((i) => puedeAbrir(i.modulo, esAdmin));
  return (
    <nav className="menu-lateral" aria-label="Módulos">
      <LogoRecabra className="marca" />
      {esAdmin ? (
        <div className="grupo">
          {gruposDeAdministracion({ onTarifas }).map((g) => (
            <div key={g.rotulo ?? "inicio"} className="seccion-menu" role="group" aria-label={g.rotulo ?? undefined}
              data-grupo-del-menu={g.rotulo ?? "inicio"}>
              {g.rotulo && <span className="rotulo-grupo" aria-hidden>{g.rotulo}</span>}
              {g.entradas.map((e) => e.tipo === "modulo"
                ? <Item key={e.item.modulo} item={e.item} actual={actual} esAdmin={esAdmin} soloAncho={e.soloAncho} />
                : <Boton key={e.id} {...e} />)}
            </div>
          ))}
        </div>
      ) : (
        <div className="grupo">
          {items.map((i) => <Item key={i.modulo} item={i} actual={actual} esAdmin={esAdmin} />)}
        </div>
      )}
      {esAdmin && (
        <div className="grupo">
          {/* «Planes y precio» (2026-11-23): un módulo con dirección propia,
              pero de la cuenta —como Ajustes—, no del trabajo de todos los
              días: por eso va acá y no en la barra de abajo del teléfono,
              donde se llega por el menú de la cuenta. */}
          <Link to={RUTA_DE.planes} className="item-menu" data-modulo="planes"
            title="Qué incluye cada plan, cuánto cuesta el plan pago y cómo se activa"
            aria-current={actual === "planes" ? "page" : undefined}>
            <Tag {...ICONO_MENU} />
            <span className="largo">Planes y precio</span>
            <span className="corto" aria-hidden>Planes</span>
          </Link>
          <button type="button" className="item-menu" onClick={onAjustes}
            title="Usuarios, avisos, nombres de los muebles, suscripción, copia y bitácora">
            <Settings {...ICONO_MENU} />
            <span className="largo">Ajustes</span>
            <span className="corto" aria-hidden>Ajustes</span>
          </button>
          {/* Sólo el dueño (2026-11-24): Ajustes abierto en su sección. */}
          {esDuenio && onAbrirAjustes && (
            <>
              <Boton id="equipo" largo="Equipo" Icono={Users} hacer={() => onAbrirAjustes("equipo")}
                para="Quién entra al supermercado: invitar por correo con su rol, activar o desactivar" />
              <Boton id="cuenta" largo="Cuenta y suscripción" Icono={CreditCard} hacer={() => onAbrirAjustes("cuenta")}
                para="La suscripción y su cobro, la copia de seguridad, tus datos y la bitácora" />
            </>
          )}
        </div>
      )}
      <div className="pie">
        {clienteNombre && <b>{clienteNombre}</b>}
        Sede: {sede}
      </div>
    </nav>
  );
}

export function BarraDeAbajo({ actual, esAdmin }: { actual: Modulo | null; esAdmin: boolean }) {
  const items = ITEMS_DEL_MENU.filter((i) => puedeAbrir(i.modulo, esAdmin));
  return (
    <nav className="barra-abajo" aria-label="Módulos">
      {items.map((i) => <Item key={i.modulo} item={i} actual={actual} esAdmin={esAdmin} />)}
    </nav>
  );
}
