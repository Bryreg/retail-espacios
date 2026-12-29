import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { useFixtureStore } from "../../store/fixtureStore";
import { useAuthStore } from "../../store/authStore";
import { useArmazon } from "../../store/armazonStore";
import { RUTA_PANEL_DE_PLANOGRAMAS, RUTA_PANEL_DE_VENTAS, llaveUltimaSede, rutaDeCon } from "../../estructura";
import { getContacts } from "../../api/auth";
import { textoDelBoton, type Accion } from "../PanelDeVentas/ventas";
import { textoDelBotonDeLaCara, type AccionDeLaCara } from "../PanelDePlanogramas/planogramas";
import { useConfiguracionInicial, type PasoInicial } from "../Inicio/ConfiguracionInicial";
import { RotuloSinPagar, useSedeDeEjemplo } from "../Plan/PlanEnPantalla";
import { tituloDeSeccion } from "../Supervisar/paraRevisar";
import {
  ESTADOS_DEL_INICIO, cuentaParaMostrar, esDePlanogramas, pesosCompletos, queDiceElAviso, subtituloDeTeToca, teTocaATi, tramosDeLaBarra, verLosDe,
  type AvisoDeLaSede, type CuentaDeSede,
} from "../../utils/resumenDeSede";
import CuentaDeLaSede from "./CuentaDeLaSede";
import MiniaturaDeSede from "./MiniaturaDeSede";
import "./estructura.css";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Una sede tiene el mismo nombre en todos lados (mayúsculas sin espacios de
 *  los costados), como la compara el plan. */
const igual = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toUpperCase() === b.trim().toUpperCase();

/** Dos cuentas que dicen lo mismo: no se vuelve a dibujar la página. */
const firma = (c: CuentaDeSede) => JSON.stringify([c.estados, c.canonAlMes, c.vencen30, c.avisos.map((a) => [a.clave, a.grupo, a.codigo]), c.panel ?? null, c.panelDePlanogramas ?? null]);

export interface Entrar {
  /** Entra a la sede (la elige en el store) y va a `ruta`; `despues` corre ya
   *  adentro (abrir Pendientes en un aviso, pedir «Por vencer»). */
  (sede: string, ruta: string, despues?: () => void): void;
}

/**
 * «Tus sedes» (diseño nuevo, etapa 1; dibujo aprobado `png/01-inicio.png` y
 * `02-inicio-celular.png`): una fila por sede con la miniatura de su plano,
 * su resumen de hoy, el valor contratado al mes, lo que vence en 30 días y las
 * tres primeras cosas de «Te toca a ti». Cambiar de sede es volver acá: la
 * última que se abrió va marcada y con el foco.
 *
 * Cada número sale de la pantalla comercial de esa sede (`CuentaDeLaSede`):
 * los estados de la clave de Indicadores, el canon del mes del Inicio, «Por
 * vencer» y Pendientes. A quien trabaja en la tienda no se le muestra plata.
 */
export default function TusSedes({ esAdmin, entrar, onAgregarSede, onPaso }: {
  esAdmin: boolean;
  entrar: Entrar;
  /** «Agregar sede» (sólo quien administra): Configuración › Sede y plano. */
  onAgregarSede?: () => void;
  /** El botón «Seguir» de la configuración inicial. */
  onPaso: (ir: PasoInicial["ir"], sede: string | null) => void;
}) {
  const sedes = useFixtureStore((s) => s.sedes);
  const porSede = useFixtureStore((s) => s.fixturesBySede);
  const cliente = useAuthStore((s) => s.cliente);
  const ejemplo = useSedeDeEjemplo();
  const [cuentas, setCuentas] = useState<Record<string, CuentaDeSede>>({});
  const alContar = useCallback((c: CuentaDeSede) => {
    setCuentas((antes) => (antes[c.sede] && firma(antes[c.sede]) === firma(c) ? antes : { ...antes, [c.sede]: c }));
  }, []);
  const [ultima] = useState<string | null>(() => {
    try { return localStorage.getItem(llaveUltimaSede(cliente)); } catch { return null; }
  });
  const conPlano = (s: string) => (porSede[s] ?? []).length > 0;
  /** Quién recibe los avisos de montaje de cada sede (la libreta), para
   *  «Recordarle a …» de la primera tarjeta (etapa 5 F). Una sola lectura. */
  const [libreta, setLibreta] = useState<Record<string, string[]> | null>(null);
  useEffect(() => {
    if (!esAdmin) return;
    let vivo = true;
    getContacts().then((b) => {
      if (!vivo) return;
      setLibreta(Object.fromEntries(Object.entries(b.by_sede).map(([k, v]) => [k.trim().toUpperCase(), v?.mercaderista ?? []])));
    }).catch(() => { if (vivo) setLibreta(null); });
    return () => { vivo = false; };
  }, [esAdmin]);

  // Volver acá deja el foco en la última sede que se abrió.
  const tituloUltima = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => tituloUltima.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, []);

  // La configuración inicial: la tira de siempre, en una línea.
  const config = useConfiguracionInicial(esAdmin);
  const siguiente = config.pasos.find((p) => !p.hecho) ?? null;
  const sedeParaElPaso = useMemo(() => {
    if (!siguiente) return null;
    if (siguiente.ir === "plano") return sedes.find((s) => !igual(s, ejemplo) && !conPlano(s)) ?? null;
    return sedes.find((s) => !igual(s, ejemplo) && conPlano(s)) ?? sedes.find((s) => conPlano(s)) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siguiente, sedes, ejemplo, porSede]);

  return (
    <div className="dn-sedes" data-tus-sedes>
      <div className="dn-sedes-pagina">
        <header className="dn-cab">
          <h1>Tus sedes</h1>
          <p>Elige la sede en la que vas a trabajar. Cada una trae sus números de hoy y lo que pide atención.</p>
        </header>

        {config.visible && siguiente && (
          <section className="dn-tarjeta dn-guia" aria-label="Configuración inicial" data-configuracion-inicial-tira>
            <b>Configuración inicial</b>
            <span className="c2">{config.hechos} de {config.pasos.length} pasos</span>
            <span className="dn-progreso" role="progressbar" aria-label="Pasos hechos" aria-valuemin={0}
              aria-valuemax={config.pasos.length} aria-valuenow={config.hechos}>
              <i style={{ width: `${(config.hechos / config.pasos.length) * 100}%` }} />
            </span>
            <span>Sigue: <b>{siguiente.ir === "plano" && sedeParaElPaso
              ? `dibujar el plano de ${sedeParaElPaso}`
              : siguiente.titulo.charAt(0).toLowerCase() + siguiente.titulo.slice(1)}</b></span>
            <button type="button" className="dn-btn dn-btn-chico dn-empuja" onClick={() => onPaso(siguiente.ir, sedeParaElPaso)}>Seguir</button>
          </section>
        )}

        <section className="dn-tarjeta" aria-label="Sedes">
          {sedes.length === 0 && (
            <p className="dn-sede-fila dn-texto-2">Todavía no hay sedes.{esAdmin ? " Agrega la primera para dibujar su plano." : ""}</p>
          )}
          {sedes.map((s) => {
            const reciente = igual(s, ultima);
            const deEjemplo = igual(s, ejemplo);
            const insignias = (
              <>
                {deEjemplo && <span className="dn-ins" title="Sus proveedores, marcas y contratos son inventados. Sirve para practicar.">De práctica</span>}
                <RotuloSinPagar sede={s} />
                {reciente && <span className="dn-ins" data-ultima-sede>La última que abriste</span>}
              </>
            );
            if (!conPlano(s)) {
              const ruta = esAdmin ? "/plano" : "/hoy";
              return (
                <div key={s} className={"dn-sede-fila" + (reciente ? " reciente" : "")} data-sede-fila={s} data-sin-plano>
                  <div className="dn-mini vacia">
                    <b>Sin plano todavía</b>
                    {esAdmin && (
                      <a href={ruta} className="dn-btn dn-btn-chico" onClick={(e) => { e.preventDefault(); entrar(s, ruta); }}>
                        <Pencil {...ICONO} /> Diseñar el plano
                      </a>
                    )}
                  </div>
                  <div className="dn-pila">
                    <div className="dn-sede-tit">
                      <a href={ruta} ref={reciente ? tituloUltima : undefined} onClick={(e) => { e.preventDefault(); entrar(s, ruta); }}>
                        {s}<ChevronRight {...ICONO} />
                      </a>
                      {insignias}
                    </div>
                    <p className="dn-texto-2">Dibuja sus muebles y marca cuáles se venden y cuáles llevan planograma. Después aparece aquí con su plano y sus números.</p>
                  </div>
                  <div />
                </div>
              );
            }
            const cuenta = cuentas[s] ? cuentaParaMostrar(cuentas[s], esAdmin) : null;
            return (
              <FilaDeSede key={s} sede={s} cuenta={cuenta} esAdmin={esAdmin} reciente={reciente} insignias={insignias}
                refTitulo={reciente ? tituloUltima : undefined} entrar={entrar} muebles={porSede[s] ?? []} alContar={alContar}
                quienMonta={libreta ? libreta[s.trim().toUpperCase()] ?? [] : null} />
            );
          })}
          {esAdmin && onAgregarSede && (
            <div className="dn-tarjeta-pie">
              <button type="button" className="dn-btn" onClick={onAgregarSede} data-agregar-sede>
                <Plus {...ICONO} /> Agregar sede
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** ¿La fila ya se vio? La cuenta de una sede baja lo suyo del servidor: con
 *  muchas sedes, sólo las que se miran (y una vez vistas, se quedan). */
function useYaSeVio<T extends Element>(): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [visto, setVisto] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visto || !ref.current) return;
    const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setVisto(true); }, { rootMargin: "200px" });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [visto]);
  return [ref, visto];
}

function FilaDeSede({ sede, cuenta, esAdmin, reciente, insignias, refTitulo, entrar, muebles, alContar, quienMonta }: {
  sede: string;
  cuenta: CuentaDeSede | null;
  esAdmin: boolean;
  reciente: boolean;
  insignias: React.ReactNode;
  refTitulo?: React.Ref<HTMLAnchorElement>;
  entrar: Entrar;
  muebles: Parameters<typeof MiniaturaDeSede>[0]["muebles"];
  alContar: (c: CuentaDeSede) => void;
  /** Quién recibe los avisos de montaje de esta sede (null: no se sabe). */
  quienMonta: string[] | null;
}) {
  const [refFila, vista] = useYaSeVio<HTMLDivElement>();
  const toca = cuenta ? teTocaATi(cuenta.avisos, cuenta.panel, cuenta.panelDePlanogramas) : null;
  /** El Panel de planogramas (etapa 5 E): para quien administra, con su cuenta; si no, Montajes. */
  const alPanelDePlanogramas = esAdmin && cuenta?.panelDePlanogramas ? RUTA_PANEL_DE_PLANOGRAMAS : "/montajes";
  // Con algo de ventas que le toca, la sede abre en el Panel de ventas; si no,
  // en Vender. Quien trabaja en la tienda no vende: siempre el Panel. Para
  // quien administra, el Panel de ventas es el de la etapa 5 A.
  const alPanel = rutaDeCon("inicio", true, esAdmin);
  const ruta = !esAdmin || (toca && toca.ventas > 0) ? alPanel : "/contratos";
  const ir = (r: string, despues?: () => void) => (e: React.MouseEvent) => { e.preventDefault(); entrar(sede, r, despues); };
  const abrirAviso = (a: AvisoDeLaSede) => (esDePlanogramas(a)
    ? ir("/montajes")
    : ir("/hoy", () => { useArmazon.getState().abrirBandeja(a.grupo); useArmazon.getState().pedirAviso(a.clave); }));
  const e = cuenta?.estados;
  const monta = quienMonta && quienMonta.length === 1 ? quienMonta[0] : "quien monta";
  return (
    <div ref={refFila} className={"dn-sede-fila" + (reciente ? " reciente" : "")} data-sede-fila={sede}>
      {/* La cuenta de esta sede: no dibuja nada. */}
      {vista && <CuentaDeLaSede sede={sede} alContar={alContar} />}
      <a href={ruta} className="dn-mini" aria-label={`Entrar a ${sede}`} onClick={ir(ruta)} data-entrar-mini>
        {e ? <MiniaturaDeSede muebles={muebles} porCara={e.porCara} /> : <span className="dn-contando">Contando…</span>}
      </a>

      <div className="dn-pila">
        <div className="dn-sede-tit">
          <a href={ruta} ref={refTitulo} onClick={ir(ruta)} data-entrar={sede}>{sede}<ChevronRight {...ICONO} /></a>
          {insignias}
        </div>
        {!e ? (
          <p className="dn-contando" role="status">Contando los espacios de hoy…</p>
        ) : (
          <>
            <p className="dn-dato" data-total-sede>{e.total} {e.total === 1 ? "espacio se vende" : "espacios se venden"}, hoy</p>
            <div className="dn-apilada" role="img" data-barra-sede
              aria-label={`${ESTADOS_DEL_INICIO.map((x) => `${x.texto} ${e[x.id]}`).join(", ")} de ${e.total}`}>
              {tramosDeLaBarra(e).filter((t) => t.n > 0).map((t) => <i key={t.id} className={`dn-ba-${t.id}`} style={{ width: `${t.pct}%` }} />)}
            </div>
            <ul className="dn-rotulos">
              {ESTADOS_DEL_INICIO.map((x) => (
                <li key={x.id} data-estado-sede={x.id}>
                  <span className={`dn-muestra dn-muestra-${x.id}`} aria-hidden="true" />
                  {x.texto} <b>{e[x.id]}</b>
                </li>
              ))}
            </ul>
            <div className="dn-cifras">
              {esAdmin && cuenta!.canonAlMes !== null && (
                <div data-contratado-sede>
                  <div className="dn-prota">{pesosCompletos(cuenta!.canonAlMes)}</div>
                  <div className="dn-dato">contratado al mes, hoy</div>
                </div>
              )}
              <div data-vencen-sede>
                <div className="dn-fila">
                  <b className="dn-cifra-chica">{cuenta!.vencen30}</b>{" "}
                  <span className="dn-dato">{cuenta!.vencen30 === 1 ? "vence" : "vencen"} en los próximos 30 días</span>
                </div>
                {cuenta!.vencen30 > 0 && (
                  <a href={cuenta?.panel ? RUTA_PANEL_DE_VENTAS : "/indicadores"} className="dn-enlace" data-ver-cuales
                    onClick={cuenta?.panel
                      // Etapa 5 F (el dibujo, MAPA §1.1): la tabla del Panel de ventas con «Vence en 30 días».
                      ? ir(RUTA_PANEL_DE_VENTAS, () => useArmazon.getState().pedirAlPanel({ panel: "ventas", sede, tipo: "tabla", vista: "v30" }))
                      : ir("/indicadores", () => useArmazon.getState().pedir("porVencer"))}>
                    <ChevronRight {...ICONO} /> Ver cuáles
                  </a>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="dn-toca" data-te-toca>
        <div className="dn-fila">
          <h2>Te toca a ti</h2>
          {toca && <span className="dn-cuenta" data-te-toca-total>{toca.total}</span>}
          {toca && (
            <span className="dn-dato" data-te-toca-subtitulo>{subtituloDeTeToca(toca)}</span>
          )}
        </div>
        {!toca ? (
          <p className="dn-contando">Contando…</p>
        ) : toca.total === 0 ? (
          <p className="dn-texto-2 dn-toca-lista">Nada pide atención hoy.</p>
        ) : (
          <>
            <ol className="dn-toca-lista">
              {toca.delPanel.map((x, i) => {
                // Etapa 5 F: el botón es el de su tarjeta en el panel («Revisar la
                // foto», «Firmar contrato», «Crear»…) y lo hace el panel al entrar.
                const enPlanogramas = x.en === "planogramas";
                const boton = !x.accion ? "Revisar" : enPlanogramas
                  ? textoDelBotonDeLaCara(x.accion as AccionDeLaCara, monta) : textoDelBoton(x.accion as Accion, monta);
                const r = enPlanogramas ? alPanelDePlanogramas : alPanel;
                const sinAQuien = x.accion === "recordar" && quienMonta !== null && quienMonta.length === 0;
                const despues = x.accion ? () => useArmazon.getState().pedirAlPanel({ panel: enPlanogramas ? "planogramas" : "ventas", sede, tipo: "accion", clave: x.clave, accion: x.accion! }) : undefined;
                return (
                  <li key={x.clave} data-aviso-sede={enPlanogramas ? "panel-planogramas" : "panel"} data-toca-clave={x.clave}>
                    <span className="dn-nro" aria-hidden="true">{i + 1}</span>
                    <div>
                      <div className="dn-toca-que">{x.nombre}</div>
                      <div className="dn-toca-donde">En {enPlanogramas ? "planogramas" : "ventas"}{x.frase === boton ? "" : `: ${x.frase.charAt(0).toLowerCase()}${x.frase.slice(1)}`}</div>
                    </div>
                    <a href={r} className={"dn-btn dn-btn-chico" + (i === 0 ? " dn-btn-pri" : "")} data-accion={x.accion ?? undefined}
                      aria-disabled={sinAQuien || undefined} title={sinAQuien ? `Nadie recibe los avisos de montaje de ${sede}: elige quién los recibe en Configuración › Equipo.` : undefined}
                      onClick={ir(r, despues)} aria-label={x.accion ? `${boton}: ${x.nombre}` : `Revisar ${x.nombre}`}>
                      {boton}
                    </a>
                  </li>
                );
              })}
              {toca.primeros.map((a, j) => { const i = j + toca.delPanel.length; return (
                <li key={a.clave} data-aviso-sede={a.seccion}>
                  <span className="dn-nro" aria-hidden="true">{i + 1}</span>
                  <div>
                    <div className="dn-toca-que">{a.codigo ?? tituloDeSeccion(a.seccion, a.grupo)}</div>
                    <div className="dn-toca-donde">{a.codigo ? queDiceElAviso(a) : `En ${esDePlanogramas(a) ? "planogramas" : "ventas"}`}</div>
                  </div>
                  <a href={esDePlanogramas(a) ? "/montajes" : "/hoy"} className={"dn-btn dn-btn-chico" + (i === 0 ? " dn-btn-pri" : "")}
                    onClick={abrirAviso(a)} aria-label={`Revisar ${a.codigo ?? tituloDeSeccion(a.seccion, a.grupo)}`}>
                    Revisar
                  </a>
                </li>
              ); })}
            </ol>
            <div className="dn-ver">
              {toca.ventas > 0 && (
                <a href={alPanel} className="dn-enlace" onClick={cuenta?.panel ? ir(alPanel) : ir("/hoy", () => useArmazon.getState().abrirBandeja())} data-ver-ventas>
                  {verLosDe(toca.ventas, "ventas", toca.porPanel)}
                </a>
              )}
              {toca.planogramas > 0 && (
                <a href={alPanelDePlanogramas} className="dn-enlace" onClick={ir(alPanelDePlanogramas)} data-ver-planogramas>
                  {verLosDe(toca.planogramas, "planogramas", toca.porPanel)}
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
