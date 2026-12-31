import { useCallback, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, ChevronRight, CircleCheck, Pencil, RotateCcw, Ruler } from "lucide-react";
import type { ModeloPropio } from "../../catalogo/propias";
import { paletaConPropias } from "../../catalogo/editor3D";
import { conNombrePropio } from "../../catalogo/nombresPropios";
import { useFichasPropias } from "../../store/fichasPropias";
import { useFixtureStore } from "../../store/fixtureStore";
import { useAuthStore } from "../../store/authStore";
import { ORIGENES, familiaDe, formularioDe } from "../../utils/formularioDeFicha";
import { fechaCorta } from "../Plan/usePlan";
import { iconoDelTipo, ICONO } from "../FloorPlan2D/iconos";
import type { FixType2D } from "../../utils/convertirPlano";
import { RetirarMueble, retirarOReactivar, useColocadosCon } from "./RetirarMueble";
import { dibujoDe, useFoto } from "./VistaDeLaFicha";
import { comoSeVendeDe, medidasDe, nombreCortoDe, porDentroDe } from "./textos";
import "../PanelDeVentas/panel-de-ventas.css";
import "../FloorPlan2D/disenar.css";

/**
 * «Tus muebles a medida» y su ficha técnica, con el diseño nuevo (MAPA §6.5 y
 * §6.6, dibujo `png/conviene/C-7-tus-muebles-a-medida.png`). Son los muebles de
 * «Mis muebles» de siempre (las fichas propias del supermercado, que sirven en
 * todas las sedes): misma lista, mismo retirar y reactivar, otra cara.
 */

/** El tipo del plano 2D de una ficha (para su ícono). */
function tipoDelPlano(m: ModeloPropio): FixType2D {
  if (m.tipo === "gondola") return (m.variante === "wall" ? "gondola_mural" : "gondola_doble") as FixType2D;
  return m.tipo as FixType2D;
}

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void> }

function useAvisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((xs) => [...xs.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((xs) => xs.filter((x) => x.id !== id)), deshacer ? 10_000 : 6_000);
  }, []);
  const vista = (
    <div className="pv-avisos" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className="pv-aviso" role="status" data-aviso>
          <CircleCheck {...ICONO} />
          <span className="crece">{a.texto}</span>
          {a.deshacer && (
            <button type="button" className="pv-btn" onClick={() => {
              const f = a.deshacer!;
              setAvisos((xs) => xs.filter((x) => x.id !== a.id));
              f().then(() => avisar("Listo: se deshizo.")).catch((e) => avisar((e as Error).message));
            }}><RotateCcw {...ICONO} /> Deshacer</button>
          )}
        </div>
      ))}
    </div>
  );
  return { avisar, vista };
}

function lineaDe(m: ModeloPropio): string {
  const familia = familiaDe(formularioDe(m).entrada);
  const adentro = porDentroDe(m);
  return [medidasDe(m), adentro, comoSeVendeDe(m, familia)].filter(Boolean).join(" · ");
}

function Colocados({ id }: { id: string }) {
  const n = useColocadosCon(id);
  return <span className="pv-chico pv-c2">{n === 0 ? "Ninguno colocado en los planos" : n === 1 ? "1 colocado en el plano" : `${n} colocados en los planos`}</span>;
}

export function ListaAMedida({ onVolver, onCrear, onAbrir, onEditar, avisoInicial }: {
  onVolver: () => void; onCrear: () => void;
  onAbrir: (m: ModeloPropio) => void; onEditar: (m: ModeloPropio) => void;
  avisoInicial?: string | null;
}) {
  const propias = useFichasPropias();
  const cliente = useAuthStore((s) => s.clienteNombre ?? s.cliente) ?? "tu supermercado";
  const vigentes = useMemo(() => propias.filter((m) => !m.retirado), [propias]);
  const retirados = useMemo(() => propias.filter((m) => m.retirado), [propias]);
  const [retirando, setRetirando] = useState<ModeloPropio | null>(null);
  const [verRetirados, setVerRetirados] = useState(true);
  const { avisar, vista } = useAvisos();
  const yaAviso = useRef(false);
  if (avisoInicial && !yaAviso.current) { yaAviso.current = true; window.setTimeout(() => avisar(avisoInicial), 0); }
  const reactivar = async (m: ModeloPropio) => {
    try { avisar(await retirarOReactivar(m)); } catch (e) { avisar((e as Error).message); }
  };
  return (
    <div className="dp" data-tus-muebles-a-medida>
      <div className="pv">
        <button type="button" className="pv-enlace pv-chico dp-volver" onClick={onVolver} data-volver-al-plano>
          <ArrowLeft {...ICONO} /> Diseñar el plano
        </button>
        <header className="pv-cab dp-cab">
          <div className="pv-cab-txt">
            <h1>Tus muebles a medida</h1>
            <p>Los que creaste para {cliente}. Sirven en todas las sedes.</p>
          </div>
          <div className="pv-cab-acc">
            <button type="button" className="pv-btn pv-btn-pri" onClick={onCrear} data-crear-a-medida><Ruler {...ICONO} /> Crear un mueble a medida</button>
          </div>
        </header>
        <div className="dp-pila">
          {vigentes.length === 0 && (
            <div className="pv-tarjeta"><div className="pv-vacio">
              <b>{retirados.length ? "Ninguno vigente" : "Todavía no creaste ninguno"}</b>
              <span>Para lo que tu supermercado tiene y el catálogo no: ármalo una vez y queda para todas las sedes.</span>
            </div></div>
          )}
          {vigentes.map((m) => {
            const Ico = iconoDelTipo(tipoDelPlano(m));
            return (
              <div key={m.clave} className="pv-tarjeta dp-medida" data-ficha-propia={m.clave}>
                <span className="dp-cat-ico dp-cat-ico-g" aria-hidden><Ico {...ICONO} /></span>
                <div className="crece">
                  <button type="button" className="pv-enlace dp-medida-nombre" onClick={() => onAbrir(m)}>{m.fuente.confiabilidad === "estimado" ? "≈ " : ""}{m.nombre}</button>
                  <div className="pv-chico pv-c2">{lineaDe(m)}</div>
                  <Colocados id={m.id} />
                </div>
                <button type="button" className="pv-btn pv-btn-chico" onClick={() => onEditar(m)} data-editar={m.clave}><Pencil {...ICONO} /> Editar</button>
                <button type="button" className="pv-btn pv-btn-chico pv-btn-fantasma" onClick={() => setRetirando(m)} data-retirar={m.clave}><Archive {...ICONO} /> Retirar…</button>
              </div>
            );
          })}
          {retirados.length > 0 && (
            <div className="pv-tarjeta dp-retirados" data-retirados>
              <button type="button" className="dp-plegado-sum" aria-expanded={verRetirados} onClick={() => setVerRetirados((x) => !x)}>
                <ChevronRight {...ICONO} className="dp-giro" /> Retirados: {retirados.length}
              </button>
              {verRetirados && retirados.map((m) => {
                const Ico = iconoDelTipo(tipoDelPlano(m));
                return (
                  <div key={m.clave} className="dp-medida dp-medida-r" data-ficha-propia={m.clave}>
                    <span className="dp-cat-ico dp-cat-ico-g" aria-hidden><Ico {...ICONO} /></span>
                    <div className="crece">
                      <button type="button" className="pv-enlace dp-medida-nombre" onClick={() => onAbrir(m)}>{m.nombre}</button>
                      <div className="pv-chico pv-c2">{lineaDe(m)}</div>
                      {m.retirado_en && <span className="pv-chico pv-c2">Retirado el {fechaCorta(m.retirado_en)}</span>}
                    </div>
                    <button type="button" className="pv-btn pv-btn-chico" onClick={() => void reactivar(m)} data-reactivar={m.clave}><ArchiveRestore {...ICONO} /> Reactivar</button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {retirando && (
        <RetirarMueble mueble={retirando} onCerrar={() => setRetirando(null)}
          onRetirado={(t) => {
            const m = retirando;
            setRetirando(null);
            avisar(t, async () => { await retirarOReactivar({ ...m, retirado: true }); });
          }} />
      )}
      {vista}
    </div>
  );
}

export function FichaTecnica({ mueble: m, onVolver, onEditar }: { mueble: ModeloPropio; onVolver: () => void; onEditar: () => void }) {
  const propias = useFichasPropias();
  const paleta = useMemo(() => paletaConPropias(propias), [propias]);
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const form = useMemo(() => formularioDe(m), [m]);
  const fixture = useMemo(() => dibujoDe(form, paleta)?.fixture ?? null, [form, paleta]);
  const foto = useFoto(`mueble:${m.id}:${m.w}x${m.d}x${m.h}:${m.entrepanos ?? ""}:${m.modulo ?? ""}:${JSON.stringify(m.partes ?? {})}`, fixture);
  const familia = familiaDe(form.entrada);
  const parteDe = familia ? conNombrePropio({ type: familia.tipo, gondolaType: familia.variante }, nombresPropios, nombreCortoDe(familia)) : m.tipo;
  const origen = ORIGENES.find((o) => o.valor === m.fuente.confiabilidad);
  const [retirando, setRetirando] = useState(false);
  const { avisar, vista } = useAvisos();
  const reactivar = async () => { try { avisar(await retirarOReactivar(m)); } catch (e) { avisar((e as Error).message); } };
  return (
    <div className="dp" data-ficha-tecnica={m.clave}>
      <div className="pv">
        <button type="button" className="pv-enlace pv-chico dp-volver" onClick={onVolver} data-volver-a-medida>
          <ArrowLeft {...ICONO} /> Tus muebles a medida
        </button>
        <header className="pv-cab dp-cab">
          <div className="pv-cab-txt">
            <h1>{m.nombre}</h1>
            <p><span className="pv-num">{m.clave}</span> · <span className="pv-rotulo dp-ins">{m.retirado ? "Retirado" : "A medida"}</span></p>
          </div>
          <div className="pv-cab-acc">
            <button type="button" className="pv-btn" onClick={onEditar} data-editar={m.clave}><Pencil {...ICONO} /> Editar</button>
            {m.retirado
              ? <button type="button" className="pv-btn" onClick={() => void reactivar()} data-reactivar={m.clave}><ArchiveRestore {...ICONO} /> Reactivar</button>
              : <button type="button" className="pv-btn" onClick={() => setRetirando(true)} data-retirar={m.clave}><Archive {...ICONO} /> Retirar…</button>}
          </div>
        </header>
        <div className="dp-ficha">
          <section className="pv-tarjeta" aria-labelledby="dp-ft-tit">
            <div className="pv-tarjeta-cab"><h2 id="dp-ft-tit">Ficha técnica</h2></div>
            <div className="pv-tarjeta-cuerpo">
              <dl className="dp-kv">
                <dt>Parte de</dt><dd>{parteDe}</dd>
                <dt>Medidas</dt><dd>{medidasDe(m)}</dd>
                <dt>Por dentro</dt><dd>{porDentroDe(m) || "—"}</dd>
                <dt>Cómo se vende</dt><dd>{comoSeVendeDe(m, familia)}</dd>
                <dt>De dónde salen las medidas</dt><dd>{origen?.titulo ?? "—"}{m.fuente.nota ? <><br /><span className="pv-chico pv-c2">{m.fuente.nota}</span></> : null}{m.fuente.url ? <><br /><span className="pv-chico pv-c2">{m.fuente.url}</span></> : null}</dd>
                <dt>En los planos</dt><dd><Colocados id={m.id} /></dd>
              </dl>
            </div>
          </section>
          <section className="pv-tarjeta dp-ficha-foto" aria-label="Así se ve">
            {foto ? <img src={foto} alt={`${m.nombre}, en 3D`} /> : <span className="pv-chico pv-c2">Dibujando…</span>}
            <div className="pv-tarjeta-pie pv-chico pv-c2"><span className="crece">Así se ve</span><span>{medidasDe(m)}</span></div>
          </section>
        </div>
      </div>
      {retirando && (
        <RetirarMueble mueble={m} onCerrar={() => setRetirando(false)}
          onRetirado={(t) => { setRetirando(false); avisar(t, async () => { await retirarOReactivar({ ...m, retirado: true }); }); }} />
      )}
      {vista}
    </div>
  );
}
