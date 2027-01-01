import { useState, type ReactNode } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronRight, CircleCheck, Copy, Ellipsis, Info, Keyboard,
  Maximize2, Minus, Pencil, Plus, RotateCcw, RotateCw, Ruler, Trash2, Undo2, X,
} from "lucide-react";
import type { FixType2D, PlacedItem2D } from "../../utils/convertirPlano";
import type { LoQueLlegoDeEjemplo } from "./copiarEjemplo";
import { isRentable, llevaPlanograma } from "../../types/fixtures";
import { Def, Dialogo, Menu } from "../PanelDeVentas/comunes";
import { ICONO, iconoDelTipo } from "./iconos";
import { useConfiguracionInicial } from "../Inicio/ConfiguracionInicial";
import "../PanelDeVentas/panel-de-ventas.css";
import "../PanelDeVentas/ficha-del-contrato.css";
import "./disenar.css";

/**
 * «Diseñar el plano» con el diseño nuevo (spec › sección 7, punto 6; MAPA §6.1,
 * dibujo `png/15-disenar-el-plano.png` y la ronda 19, `png/ronda19/4-A-…`). Son
 * las piezas que se dibujan alrededor del lienzo del 2D de siempre
 * (`FloorPlan2D.tsx`, que sigue haciendo todo: arrastrar, girar, guardar, los
 * choques). Sólo con «Probar el diseño nuevo» y para quien administra.
 */

/** Los cinco «más usados» del dibujo (spec F4; el dueño decide cuáles, D8). */
export const COMUNES_DEL_DISENO: readonly FixType2D[] = ["gondola_doble", "punta", "nevera_puertas", "gondola_mural", "isla"];

/** El nombre de un tipo en el catálogo nuevo: el de esta tienda si lo tiene;
 *  si no, el del catálogo. La estiba es «Exhibidor de piso» como en el dibujo:
 *  en la columna nueva entra entero (en la tira de siempre no entraba). */
export function nombreDelTipo(type: string, rotulo: string, propio: string | null): string {
  if (propio) return propio;
  if (type === "isla" && rotulo === "Exhib. de Piso") return "Exhibidor de piso";
  return rotulo;
}

/** Para qué sirve un mueble, como lo dibuja el lienzo y la leyenda. */
export type UsoDelMueble = "vende" | "planograma" | "ni";
export function usoDelMueble(item: Pick<PlacedItem2D, "type" | "rentable" | "llevaPlanograma">): UsoDelMueble {
  if (isRentable(item)) return "vende";
  return llevaPlanograma(item) ? "planograma" : "ni";
}

/** El borde de cada uso: entero, punteado largo o punteado corto y suave. */
export function bordeDelUso(uso: UsoDelMueble, zoom: number): { stroke: string; dash?: string; ancho: number } {
  if (uso === "vende") return { stroke: "var(--dn-texto, #1f2937)", ancho: 1.5 / zoom };
  if (uso === "planograma") return { stroke: "var(--dn-texto, #1f2937)", dash: `${6 / zoom},${4 / zoom}`, ancho: 1.5 / zoom };
  return { stroke: "var(--dn-texto-2, #6b7280)", dash: `${2 / zoom},${3 / zoom}`, ancho: 1.25 / zoom };
}

// ─── La cabecera ─────────────────────────────────────────────────────────────

export function CabeceraDelDiseno({ sede, vacio, onDeshacer, onGuardar, guardando, onRevisar, onOrdenar, onMedida, onAtajos }: {
  sede: string; vacio: boolean; guardando: boolean;
  onDeshacer: () => void; onGuardar: () => void;
  onRevisar: () => void; onOrdenar: () => void; onMedida: () => void; onAtajos: () => void;
}) {
  return (
    <header className="pv-cab dp-cab">
      <div className="pv-cab-txt">
        <h1>Diseñar el plano</h1>
        <p>Solo diseño: aquí acomodas el piso de {sede}. No se vende nada.</p>
      </div>
      {!vacio && (
        <div className="pv-cab-acc">
          <button type="button" className="pv-btn" onClick={onDeshacer} data-deshacer-plano><Undo2 {...ICONO} /> Deshacer</button>
          <button type="button" className="pv-btn pv-btn-pri" onClick={onGuardar} disabled={guardando} data-guardar-plano>
            <Check {...ICONO} /> {guardando ? "Guardando…" : "Guardar el plano"}
          </button>
          <Menu texto="Más acciones" icono={<Ellipsis {...ICONO} />} soloIcono etiqueta="Más acciones: Diseñar el plano" dataMenu="mas-del-plano"
            items={[
              { texto: "Revisar el plano", onClick: onRevisar, data: "revisar" },
              { texto: "Ordenar los códigos", onClick: onOrdenar, data: "ordenar" },
              { texto: "Tus muebles a medida", onClick: onMedida, data: "medida" },
              { texto: "Atajos de teclado", onClick: onAtajos, data: "atajos" },
            ]} />
        </div>
      )}
    </header>
  );
}

// ─── El catálogo ─────────────────────────────────────────────────────────────

export interface TipoDelCatalogo { type: FixType2D; nombre: string }
export interface MuebleAMedida { id: string; nombre: string; tipo: FixType2D }

export function CatalogoDelDiseno({ comunes, demas, aMedida, elegido, onPoner, onPonerAMedida, onVerTodos, onCrear }: {
  comunes: TipoDelCatalogo[]; demas: TipoDelCatalogo[]; aMedida: MuebleAMedida[];
  /** Lo que está listo para poner: un tipo o un mueble a medida. */
  elegido: { type: FixType2D; aMedida: string | null } | null;
  onPoner: (t: FixType2D) => void; onPonerAMedida: (m: MuebleAMedida) => void;
  onVerTodos: () => void; onCrear: () => void;
}) {
  const [demasAbierto, setDemasAbierto] = useState(() => !!elegido && demas.some((d) => d.type === elegido.type) && !elegido.aMedida);
  const item = (t: TipoDelCatalogo) => {
    const Ico = iconoDelTipo(t.type);
    const activo = !!elegido && elegido.type === t.type && !elegido.aMedida;
    return (
      <button key={t.type} type="button" className="dp-cat-item" aria-pressed={activo} data-poner={t.type} onClick={() => onPoner(t.type)}>
        <span className="dp-cat-ico" aria-hidden><Ico {...ICONO} /></span>{t.nombre}
      </button>
    );
  };
  return (
    <section className="pv-tarjeta dp-catalogo" aria-labelledby="dp-cat-tit" data-catalogo-del-diseno>
      <div className="pv-tarjeta-cab"><h2 id="dp-cat-tit">Muebles</h2></div>
      <div className="pv-tarjeta-cuerpo dp-pila">
        <div>
          <h3 className="pv-chico pv-c2 pv-medio">Los más usados</h3>
          <div className="dp-pila-2">{comunes.map(item)}</div>
        </div>
        <div className="dp-plegado">
          <button type="button" className="dp-plegado-sum" aria-expanded={demasAbierto} onClick={() => setDemasAbierto((x) => !x)} data-ver-los-demas>
            <ChevronRight {...ICONO} className="dp-giro" /> Ver los demás ({demas.length})
          </button>
          {demasAbierto && <div className="dp-pila-2 dp-plegado-cuerpo">{demas.map(item)}</div>}
        </div>
        <div>
          <div className="dp-fila">
            <h3 className="pv-chico pv-c2 pv-medio crece">Tus muebles a medida</h3>
            <button type="button" className="pv-enlace pv-chico" onClick={onVerTodos} data-ver-todos-a-medida>Ver todos</button>
          </div>
          <div className="dp-pila-2">
            {aMedida.length === 0 ? <p className="pv-chico pv-c2">Todavía ninguno.</p> : aMedida.map((m) => {
              const Ico = iconoDelTipo(m.tipo);
              const activo = !!elegido && elegido.aMedida === m.id;
              return (
                <button key={m.id} type="button" className="dp-cat-item" aria-pressed={activo} data-poner-a-medida={m.id} onClick={() => onPonerAMedida(m)}>
                  <span className="dp-cat-ico" aria-hidden><Ico {...ICONO} /></span>{m.nombre}
                </button>
              );
            })}
          </div>
        </div>
        <button type="button" className="pv-btn dp-ancho" onClick={onCrear} data-crear-a-medida><Ruler {...ICONO} /> Crear un mueble a medida</button>
      </div>
    </section>
  );
}

// ─── La barra del lienzo y la leyenda ───────────────────────────────────────

export function BarraDelLienzo({ conMueble, onAlejar, onEncajar, onAcercar, onRotar, onDuplicar }: {
  conMueble: boolean; onAlejar: () => void; onEncajar: () => void; onAcercar: () => void; onRotar: () => void; onDuplicar: () => void;
}) {
  return (
    <div className="dp-herr">
      <div className="dp-zoom" role="group" aria-label="Acercar o alejar">
        <button type="button" onClick={onAlejar} aria-label="Alejar"><Minus {...ICONO} /></button>
        <button type="button" onClick={onEncajar} aria-label="Encajar el plano"><Maximize2 {...ICONO} /></button>
        <button type="button" onClick={onAcercar} aria-label="Acercar"><Plus {...ICONO} /></button>
      </div>
      {conMueble && (
        <>
          <button type="button" className="pv-btn pv-btn-chico" onClick={onRotar} data-rotar><RotateCw {...ICONO} /> Rotar</button>
          <button type="button" className="pv-btn pv-btn-chico" onClick={onDuplicar} data-duplicar><Copy {...ICONO} /> Duplicar</button>
        </>
      )}
      <ul className="dp-leyenda pv-chico" aria-label="Qué dice el borde de cada mueble" data-leyenda-del-diseno>
        <li><span className="dp-muestra" data-uso="vende" aria-hidden />Se vende</li>
        <li><span className="dp-muestra" data-uso="planograma" aria-hidden />Lleva planograma</li>
        <li><span className="dp-muestra" data-uso="ni" aria-hidden />Ni se vende ni lleva planograma</li>
      </ul>
    </div>
  );
}

// ─── El panel del mueble elegido ─────────────────────────────────────────────

export interface FichaDelElegido {
  item: PlacedItem2D;
  tipo: string;
  medidas: string;
  caras: number;
  donde: string;
  aMedida: boolean;
  /** Este tipo no se vende nunca (columna, caja…): el porqué. */
  nuncaSeVende: string | null;
  /** Sin superficie (una caja, una columna): no hay planograma que armar. */
  sinCara: boolean;
  /** Lo que llegó de EJEMPLO, si se copió de ahí en esta pantalla (ronda 20, 3 A). */
  deEjemplo?: LoQueLlegoDeEjemplo | null;
  /** El nombre de la sede de ejemplo. */
  ejemplo?: string;
}

export function PanelDelElegido({ f, onVende, onLleva, onMover, onEliminar }: {
  f: FichaDelElegido;
  onVende: (v: boolean) => void; onLleva: (v: boolean) => void;
  onMover: (dx: number, dy: number) => void; onEliminar: () => void;
}) {
  const vende = isRentable(f.item);
  const lleva = llevaPlanograma(f.item);
  const pos = `${Math.round(f.item.x * 100).toLocaleString("es-CO")} × ${Math.round(f.item.y * 100).toLocaleString("es-CO")} cm`;
  return (
    <section className="pv-tarjeta dp-panel" aria-labelledby="dp-m-tit" data-panel-del-mueble={f.item.code}>
      <div className="pv-tarjeta-cab">
        <div className="crece"><h2 id="dp-m-tit">{f.item.code}</h2><span className="pv-chico pv-c2">{f.tipo}</span></div>
        {f.aMedida && <span className="pv-rotulo dp-ins">A medida</span>}
      </div>
      <div className="pv-tarjeta-cuerpo dp-pila">
        {f.deEjemplo && <p className="pv-chico pv-semi" data-lo-que-llego>Lo que llegó de {f.ejemplo}</p>}
        <dl className="dp-kv">
          <dt>Tipo</dt><dd>{f.tipo}</dd>
          <dt>Medidas</dt><dd>{f.medidas}</dd>
          <dt>Caras</dt><dd>{f.caras}</dd>
          <dt>Dónde</dt><dd>{f.donde}</dd>
          <dt>Posición</dt><dd>{pos}</dd>
          {f.deEjemplo && (<>
            <dt>Alto</dt><dd>{f.deEjemplo.alto}, como en {f.ejemplo}</dd>
            {f.deEjemplo.entrepanos !== null && <><dt>Entrepaños</dt><dd>{f.deEjemplo.entrepanos}, como en {f.ejemplo}</dd></>}
            <dt>Color</dt><dd>El de {f.ejemplo}</dd>
            <dt>Cómo se vende</dt><dd data-como-se-vende>{f.deEjemplo.como}, como en {f.ejemplo}</dd>
          </>)}
        </dl>
        <fieldset className="dp-uso" data-para-que-sirve>
          <legend className="pv-medio">Para qué sirve <Def titulo="Para qué sirve">Decide en cuál camino aparece: Vender espacios, Planogramas o los dos.</Def></legend>
          <label className="pv-casilla" data-casilla="vende" aria-disabled={f.nuncaSeVende ? true : undefined}>
            <input type="checkbox" checked={vende} disabled={!!f.nuncaSeVende} onChange={(e) => onVende(e.target.checked)} />
            <span><b className="pv-medio">Se vende</b><br /><span className="pv-chico pv-c2">{f.nuncaSeVende ?? "Aparece en Vender espacios, con su tarjeta de venta."}</span></span>
          </label>
          <label className="pv-casilla" data-casilla="planograma" aria-disabled={f.sinCara ? true : undefined}>
            <input type="checkbox" checked={lleva && !f.sinCara} disabled={f.sinCara} onChange={(e) => onLleva(e.target.checked)} />
            <span><b className="pv-medio">Lleva planograma</b><br /><span className="pv-chico pv-c2">{f.sinCara ? "No tiene una cara donde ubicar productos." : "Aparece en Planogramas: tú decides qué va."}</span></span>
          </label>
          {!vende && !(lleva && !f.sinCara) && (
            <p className="pv-chico pv-c2" data-ni-se-vende-ni-lleva>Ni se vende ni lleva planograma: queda en el plano para ubicarte, sin tarjeta en Vender ni en Planogramas.</p>
          )}
        </fieldset>
        <div className="dp-pila-2">
          <span className="pv-medio">Mover 10 cm</span>
          <div className="dp-flechas" role="group" aria-label="Mover 10 cm">
            <button type="button" className="pv-btn pv-btn-chico" style={{ gridArea: "ar" }} aria-label="Arriba" onClick={() => onMover(0, -0.1)}><ArrowUp {...ICONO} /></button>
            <button type="button" className="pv-btn pv-btn-chico" style={{ gridArea: "iz" }} aria-label="Izquierda" onClick={() => onMover(-0.1, 0)}><ArrowLeft {...ICONO} /></button>
            <button type="button" className="pv-btn pv-btn-chico" style={{ gridArea: "ab" }} aria-label="Abajo" onClick={() => onMover(0, 0.1)}><ArrowDown {...ICONO} /></button>
            <button type="button" className="pv-btn pv-btn-chico" style={{ gridArea: "de" }} aria-label="Derecha" onClick={() => onMover(0.1, 0)}><ArrowRight {...ICONO} /></button>
          </div>
        </div>
        <p className="pv-chico pv-c2">Aquí no se vende nada: para vender o armar, usa las pestañas de arriba.</p>
        <button type="button" className="pv-btn dp-peligro dp-ancho" onClick={onEliminar} aria-haspopup="dialog" data-eliminar-mueble>
          <Trash2 {...ICONO} /> Eliminar el mueble
        </button>
      </div>
    </section>
  );
}

export function PanelSinElegir() {
  return (
    <section className="pv-tarjeta dp-panel" aria-label="Mueble elegido" data-toca-un-mueble>
      <div className="pv-vacio">
        <b>Toca un mueble</b>
        <span>Aquí ves sus medidas y marcas si se vende, si lleva planograma o las dos cosas.</span>
      </div>
    </section>
  );
}

export function PanelDeVarios({ n, onRotar, onDuplicar, onEliminar }: { n: number; onRotar: () => void; onDuplicar: () => void; onEliminar: () => void }) {
  return (
    <section className="pv-tarjeta dp-panel" aria-label="Varios muebles elegidos" data-varios-elegidos>
      <div className="pv-tarjeta-cab"><h2>{n} muebles elegidos</h2></div>
      <div className="pv-tarjeta-cuerpo dp-pila">
        <p className="pv-chico pv-c2">Mayús y clic suma o quita uno. Arrastra uno para mover todos.</p>
        <button type="button" className="pv-btn dp-ancho" onClick={onRotar}><RotateCw {...ICONO} /> Rotar los {n}</button>
        <button type="button" className="pv-btn dp-ancho" onClick={onDuplicar}><Copy {...ICONO} /> Duplicar los {n}</button>
        <button type="button" className="pv-btn dp-peligro dp-ancho" onClick={onEliminar} aria-haspopup="dialog"><Trash2 {...ICONO} /> Eliminar los {n}</button>
      </div>
    </section>
  );
}

// ─── El plano vacío, la guía y la primera vez ────────────────────────────────

export function PlanoVacio({ sede, ejemplo, onEmpezar, onCopiar }: { sede: string; ejemplo: string | null; onEmpezar: () => void; onCopiar: () => void }) {
  return (
    <section className="pv-tarjeta dp-vacio-plano" aria-label="Plano vacío" data-plano-vacio>
      <div className="pv-vacio">
        <span className="dp-vacio-ico" aria-hidden><Pencil size={24} strokeWidth={1.75} /></span>
        <b>{sede} todavía no tiene plano</b>
        <span>Pon los muebles donde se exhibe. En cada uno marcas si se vende, si lleva planograma o las dos cosas.</span>
        <div className="dp-fila dp-centro">
          <button type="button" className="pv-btn pv-btn-pri" onClick={onEmpezar} data-dibujar-el-primero><Pencil {...ICONO} /> Dibujar el primer mueble</button>
          {ejemplo && <button type="button" className="pv-btn" onClick={onCopiar} data-copiar-ejemplo><Copy {...ICONO} /> Empezar copiando el plano de {ejemplo}</button>}
        </div>
      </div>
    </section>
  );
}

export function GuiaDeLaSede({ hechos, total, estasAqui, sigue, falta }: { hechos: number; total: number; estasAqui: string | null; sigue?: string | null; falta: string | null }) {
  return (
    <section className="pv-tarjeta dp-guia" aria-label="Configuración inicial" data-guia-de-la-sede>
      <b>Configuración inicial</b>
      <span className="pv-c2">{hechos} de {total} pasos</span>
      <span className="dp-progreso" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechos} aria-label="Pasos hechos">
        <i style={{ width: `${(hechos / Math.max(1, total)) * 100}%` }} />
      </span>
      {estasAqui
        ? <span><span className="pv-rotulo dp-ins" data-estas-aqui>Estás aquí</span> {estasAqui}</span>
        : sigue ? <span>Sigue: {sigue}</span> : null}
      {falta && <span className="dp-empuja pv-chico pv-c2">Falta: {falta}</span>}
    </section>
  );
}

/** La guía de la primera vez en Diseñar el plano (spec F3 y F4, MAPA §6.1):
 *  la Configuración inicial mientras falte algo, con «Estás aquí» en el paso de
 *  esta sede (su plano), y en la sede vacía la tira «Primera vez aquí», que se
 *  cierra (en este navegador). */
const LLAVE_TIRA = "recabra-primera-vez-diseno";
export function GuiaDelDiseno({ sede, vacia }: { sede: string; vacia: boolean }) {
  const conf = useConfiguracionInicial(true);
  const [cerrada, setCerrada] = useState(() => { try { return localStorage.getItem(LLAVE_TIRA) === "1"; } catch { return false; } });
  const pendientes = conf.pasos.filter((p) => !p.hecho);
  // «Estás aquí» es el paso de esta sede (su plano); con el plano ya hecho, lo
  // que sigue es el primer paso que falta.
  const sigue = vacia ? null : pendientes[0] ?? null;
  const otros = pendientes.filter((p) => !(vacia && p.ir === "plano") && p !== sigue);
  const enMinuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const falta = otros.length === 0 ? null
    : otros.length === 1 ? enMinuscula(otros[0].titulo)
      : `${enMinuscula(otros[0].titulo)} y ${otros.length - 1} ${otros.length === 2 ? "paso más" : "pasos más"}`;
  return (
    <>
      {conf.visible && (
        <GuiaDeLaSede hechos={conf.hechos} total={conf.pasos.length}
          estasAqui={vacia ? `dibuja el plano de ${sede}` : null} sigue={sigue ? enMinuscula(sigue.titulo) : null} falta={falta} />
      )}
      {vacia && !cerrada && (
        <PrimeraVezAqui onCerrar={() => { try { localStorage.setItem(LLAVE_TIRA, "1"); } catch { /* sólo esta vez */ } setCerrada(true); }} />
      )}
    </>
  );
}

export function PrimeraVezAqui({ onCerrar }: { onCerrar: () => void }) {
  return (
    <section className="dp-alerta" aria-label="Primera vez en esta pantalla" data-primera-vez-aqui>
      <Info {...ICONO} />
      <div className="crece">
        <b>Primera vez aquí</b>{" "}
        1. Elige un mueble del catálogo o crea uno a medida. 2. Ponlo en el plano y muévelo con las flechas. 3. Marca si se vende, si lleva planograma o las dos cosas.
      </div>
      <button type="button" className="pv-btn pv-btn-chico pv-btn-fantasma" aria-label="Cerrar estos pasos" onClick={onCerrar}><X {...ICONO} /></button>
    </section>
  );
}

// ─── Los diálogos ────────────────────────────────────────────────────────────

export function EliminarElMueble({ nombres, donde, conContrato, onCancelar, onEliminar }: {
  nombres: string[]; donde: string; conContrato: boolean; onCancelar: () => void; onEliminar: () => void;
}) {
  const uno = nombres.length === 1;
  return (
    <Dialogo titulo={uno ? `¿Eliminar ${nombres[0]}?` : `¿Eliminar ${nombres.length} muebles?`} onCerrar={onCancelar} data="eliminar-mueble"
      pie={<>
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={onCancelar}>Cancelar</button>
        <button type="button" className="pv-btn dp-peligro" onClick={onEliminar} data-eliminar-ok><Trash2 {...ICONO} /> {uno ? "Eliminar el mueble" : `Eliminar los ${nombres.length}`}</button>
      </>}>
      <p>Se {uno ? "quita" : "quitan"} del plano{donde}. Se deshace con «Deshacer», arriba, o con Ctrl Z.</p>
      {conContrato && <p className="pv-chico">El contrato que tiene no se borra: queda en Pendientes como «Contrato sin mueble en el plano» hasta que lo ubiques.</p>}
    </Dialogo>
  );
}

const ATAJOS_DEL_DISENO: [string, string][] = [
  ["Ctrl Z", "Deshacer"], ["Ctrl Y", "Rehacer"], ["Ctrl D", "Duplicar el mueble elegido"], ["R", "Rotar el mueble elegido"],
  ["Flechas", "Mover 10 cm"], ["Mayús y flechas", "Mover 50 cm"], ["Supr", "Eliminar el mueble (pregunta antes)"], ["?", "Ver estos atajos"],
];

export function AtajosDelDiseno({ onCerrar }: { onCerrar: () => void }) {
  return (
    <Dialogo titulo="Atajos de teclado" onCerrar={onCerrar} data="atajos-del-diseno"
      pie={<button type="button" className="pv-btn pv-btn-pri" onClick={onCerrar}>Cerrar</button>}>
      <p className="pv-chico pv-c2">En Diseñar el plano, con un mueble elegido.</p>
      <dl className="dp-kv dp-atajos">
        {ATAJOS_DEL_DISENO.map(([k, d]) => <FilaDeAtajo key={k} k={k} d={d} />)}
      </dl>
    </Dialogo>
  );
}
function FilaDeAtajo({ k, d }: { k: string; d: string }) {
  return <><dt><kbd>{k}</kbd></dt><dd>{d}</dd></>;
}

// ─── Los avisos de abajo ─────────────────────────────────────────────────────

export interface AvisoDelDiseno { id: number; texto: string; deshacer?: boolean }

/** El aviso que trae «Deshacer» (ronda 20, decisión 2 A): sólo el último que
 *  se puede deshacer. «Deshacer» vuelve UN paso atrás (como Ctrl Z y el de
 *  arriba), así que en un aviso de antes desharía otra cosa que la que dice. */
export function ultimoQueSeDeshace(avisos: AvisoDelDiseno[]): number | null {
  for (let i = avisos.length - 1; i >= 0; i--) if (avisos[i].deshacer) return avisos[i].id;
  return null;
}

export function AvisosDelDiseno({ avisos, onDeshacer, onQuitar }: { avisos: AvisoDelDiseno[]; onDeshacer: () => void; onQuitar: (id: number) => void }) {
  const conBoton = ultimoQueSeDeshace(avisos);
  return (
    <div className="pv-avisos" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className="pv-aviso" role="status" data-aviso>
          <CircleCheck {...ICONO} />
          <span className="crece">{a.texto}</span>
          {a.id === conBoton && (
            <button type="button" className="pv-btn" onClick={() => { onQuitar(a.id); onDeshacer(); }} data-deshacer-aviso>
              <RotateCcw {...ICONO} /> Deshacer
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Un bloque con su rótulo y la explicación del atajo de abajo del lienzo. */
export function PieDelLienzo({ onAtajos, children }: { onAtajos: () => void; children?: ReactNode }) {
  return (
    <div className="dp-pie pv-chico pv-c2">
      <p>Toca un mueble para elegirlo. Muévelo con las flechas del teclado (10 cm) o con Mayús y las flechas (50 cm); también arrastrándolo.</p>
      <button type="button" className="pv-enlace pv-chico" onClick={onAtajos} aria-haspopup="dialog" data-atajos-del-diseno><Keyboard {...ICONO} /> Atajos de teclado</button>
      {children}
    </div>
  );
}
