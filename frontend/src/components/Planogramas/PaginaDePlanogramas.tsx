import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CircleCheck, Copy, Grid3x3, History, Info, Minus, Move, MoreHorizontal, Pencil, Plus, Printer, RotateCcw, Send, Sparkles,
} from "lucide-react";
import { describeError } from "../../api/client";
import * as API from "../../api/planogramas";
import type { CaraDelPlanograma, DestinoOut } from "../../api/planogramas";
import { leerElPanel, deshacerLoCorregido, type CaraDelPanelApi, type DatosDelPanelDePlanogramas } from "../../api/panelDePlanogramas";
import { leerSugerenciaDeLaCara, type QueSeMide, type SugerenciaDeLaCara } from "../../api/avisosDeQuienMonta";
import { destinatariosDeLaGuia, type Guia, type PiezaDeGuia } from "../../api/guia";
import { mandarLaGuia } from "../Guia/EnviarGuia";
import { CaraDeLaGuia, repisasDeLaGuia } from "../Guia/HojaDeGuia";
import { destinosDeLaGuia, nivelesDesdeArriba } from "../../utils/guia";
import { colorLibre, destinosConocidos, type PiezaEnEdicion } from "../../utils/planograma";
import { useFixtureStore, selectFixtures } from "../../store/fixtureStore";
import { useArmazon } from "../../store/armazonStore";
import { RUTA_PANEL_DE_PLANOGRAMAS, rutaDeLaHerramienta, type PaginaDeLaHerramienta } from "../../estructura";
import MiniMapa from "../MiniMapa/MiniMapa";
import { Def, Menu } from "../PanelDeVentas/comunes";
import { fecha } from "../PanelDeVentas/ventas";
import { NOMBRE_DE_LA_ETAPA, nombreDeLaCara } from "../PanelDePlanogramas/planogramas";
import { avisarQueCambioElPanel } from "../PanelDePlanogramas/cuenta";
import { AgregarProductos, HistorialDeLaCara, RetirarElPublicado, type ProductoAMano } from "./dialogos";
import NuevoPlanograma from "./NuevoPlanograma";
import { usePlanograma } from "../../store/planogramaStore";
import { RUTA_DE } from "../../modulos";
import type { ProductoDelErp } from "../../api/integracion";
import {
  PB_POR_FRENTE, acomodarEnFranjas, agregarAlReparto, cambiarUnFrente, conLoSugerido, enElOrdenDeLaGuia, frentesDe, pct, porqueDe, pp,
  REGLAS_FIJAS, SE_MIDE_ASI, textoDeFrentes,
} from "./reparto";
import "../PanelDeVentas/panel-de-ventas.css";
import "../PanelDeVentas/ficha-del-contrato.css";
import "./planogramas.css";

const VerGuia = lazy(() => import("../Guia/VerGuia"));

/**
 * Planogramas (etapa F9 del rediseño; MAPA §4.1 a §4.5, dibujos 13, 17 y 18 y
 * ronda 17 dibujo 17). Sólo con «Probar el diseño nuevo» y para quien
 * administra. A la izquierda «Dónde queda» y la lista de las caras que llevan
 * planograma (las del Panel de planogramas); a la derecha la cara elegida con
 * sus herramientas en un solo lugar —«Agregar productos», «Ubicar en la cara»
 * (− y + de frentes), «Sugerir el reparto», «Guía numerada», «Historial»—, su
 * dibujo y la guía numerada; en borrador, «Publicar».
 *
 * Lee y escribe con las rutas de siempre (`/api/planogramas/…`): la base no
 * cambia. Cambiar el borrador no avisa a nadie y se deshace; publicar le manda
 * la guía a quien monta y no se deshace (ronda 16).
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** La clave de la dirección: «GON-09-A», o «INT-01» si el mueble tiene una cara. */
export const claveDeLaCara = (c: Pick<CaraDelPanelApi, "codigo" | "cara" | "caras">) => (c.caras === 2 ? `${c.codigo}-${c.cara}` : c.codigo).toUpperCase();

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void>; noSeDeshace?: boolean }

const MEDIDAS: { m: QueSeMide; texto: string }[] = [
  { m: "unidades", texto: "Unidades" }, { m: "pesos", texto: "Pesos" }, { m: "mezcla", texto: "Mitad unidades y mitad pesos" },
];

export default function PaginaDePlanogramas({ sede, pagina, clave }: { sede: string; pagina: PaginaDeLaHerramienta; clave: string | null }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const q = useMemo(() => new URLSearchParams(search), [search]);
  const fixtures = useFixtureStore(selectFixtures);
  const [panel, setPanel] = useState<DatosDelPanelDePlanogramas | null>(null);
  const [errorPanel, setErrorPanel] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const releer = () => setVuelta((v) => v + 1);
  useEffect(() => {
    let vivo = true;
    setErrorPanel(null);
    leerElPanel(sede).then((d) => { if (vivo) setPanel(d); })
      .catch((e) => { if (vivo) setErrorPanel(describeError(e, "No se pudieron leer los planogramas.")); });
    return () => { vivo = false; };
  }, [sede, vuelta]);

  const caras = panel?.caras ?? [];
  const conPlan = caras.filter((c) => c.etapa !== "sin");
  const elegida = clave ? caras.find((c) => claveDeLaCara(c) === clave) ?? null : (conPlan[0] ?? null);

  // ── Los avisos de abajo (con «Deshacer» lo que no avisa a nadie) ──
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const nAviso = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>, noSeDeshace?: boolean) => {
    const id = ++nAviso.current;
    setAvisos((xs) => [...xs.slice(-2), { id, texto, deshacer, noSeDeshace }]);
    window.setTimeout(() => setAvisos((xs) => xs.filter((x) => x.id !== id)), deshacer ? 12_000 : 8_000);
  }, []);

  if (errorPanel) {
    return (
      <div className="pv pg" data-planogramas>
        <div className="pv-alerta pv-alerta-error" role="alert"><div className="crece"><b>{errorPanel}</b>
          <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={releer}><RotateCcw {...IC} /> Reintentar</button></div></div></div>
      </div>
    );
  }
  if (!panel) return <div className="pv pg" data-planogramas aria-busy="true"><p className="pv-chico pv-c2" role="status">Leyendo los planogramas…</p></div>;
  if (caras.length === 0) {
    return (
      <div className="pv pg" data-planogramas>
        <header className="pv-cab"><div className="pv-cab-txt"><h1>Planogramas</h1></div></header>
        <div className="pv-tarjeta"><div className="pv-vacio" data-planogramas-vacio>
          <b>Ninguna cara lleva planograma en {sede}</b>
          <span>Marca en Diseñar el plano los muebles que llevan planograma.</span>
          <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" onClick={() => navigate("/plano")}>Diseñar el plano</button>
        </div></div>
      </div>
    );
  }
  // «Nuevo planograma»: pedido, sin ningún planograma en la sede, o una cara sin planograma.
  if (pagina === "nuevo" || conPlan.length === 0 || (elegida && elegida.etapa === "sin") || (clave && !elegida)) {
    const sin = elegida && elegida.etapa === "sin" ? elegida : null;
    return (
      <NuevoPlanograma sede={sede} caras={caras} fixtures={fixtures}
        tipo={q.get("tipo") ?? (sin ? (sin.tipo_de_mueble ?? "") + ":" + sin.caras : null)} cara={q.get("cara") ?? (sin ? claveDeLaCara(sin) : null)}
        onCreada={(c, deshacer) => {
          releer();
          avisarQueCambioElPanel(sede);
          navigate(rutaDeLaHerramienta(claveDeLaCara(c)));
          avisar(`Creaste el planograma de ${nombreDeLaCara(c)}, en borrador. Agrega sus productos.`, async () => { await deshacer(); releer(); avisarQueCambioElPanel(sede); navigate(`${rutaDeLaHerramienta(null)}/nuevo`); });
        }}
        avisos={<Avisos avisos={avisos} setAvisos={setAvisos} avisar={avisar} />} />
    );
  }
  return (
    <LaCara key={`${elegida!.fixture_id}:${elegida!.cara}`} sede={sede} panel={panel} c={elegida!} pagina={pagina} q={q}
      fixtures={fixtures} avisar={avisar} releerPanel={releer}
      avisos={<Avisos avisos={avisos} setAvisos={setAvisos} avisar={avisar} />} />
  );
}

function Avisos({ avisos, setAvisos, avisar }: { avisos: Aviso[]; setAvisos: (f: (xs: Aviso[]) => Aviso[]) => void; avisar: (t: string) => void }) {
  return (
    <div className="pv-avisos" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className="pv-aviso" role="status" data-aviso>
          <CircleCheck {...IC} />
          <span className="crece">{a.texto}</span>
          {a.noSeDeshace && <span className="pv-rotulo pg-no-se-deshace">No se deshace</span>}
          {a.deshacer && (
            <button type="button" className="pv-btn" onClick={() => {
              const f = a.deshacer!;
              setAvisos((xs) => xs.filter((x) => x.id !== a.id));
              f().then(() => avisar("Listo: se deshizo.")).catch((e) => avisar(describeError(e, "No se pudo deshacer.")));
            }}><RotateCcw {...IC} /> Deshacer</button>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── La cara ─────────────────────────────────────────────────────────────────

function LaCara({ sede, panel, c, pagina, q, fixtures, avisar, releerPanel, avisos }: {
  sede: string; panel: DatosDelPanelDePlanogramas; c: CaraDelPanelApi; pagina: PaginaDeLaHerramienta; q: URLSearchParams;
  fixtures: ReturnType<typeof selectFixtures>;
  avisar: (texto: string, deshacer?: () => Promise<void>, noSeDeshace?: boolean) => void;
  releerPanel: () => void;
  avisos: React.ReactNode;
}) {
  const navigate = useNavigate();
  const clave = claveDeLaCara(c);
  const nombre = nombreDeLaCara(c);
  const [datos, setDatos] = useState<CaraDelPlanograma | null>(null);
  const [error, setError] = useState<string | null>(null);
  const medir = (q.get("medir") as QueSeMide | null) ?? "mezcla";
  const [sug, setSug] = useState<SugerenciaDeLaCara | null>(null);
  const datosRef = useRef<CaraDelPlanograma | null>(null);
  datosRef.current = datos;
  const leer = useCallback(() => {
    let vivo = true;
    API.leerCara(sede, c.fixture_id, c.cara).then((d) => { if (vivo) setDatos(d); })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer la cara.")); });
    return () => { vivo = false; };
  }, [sede, c.fixture_id, c.cara]);
  useEffect(() => leer(), [leer]);
  const borradorEn = datos?.planograma.borrador?.en ?? null;
  useEffect(() => {
    let vivo = true;
    leerSugerenciaDeLaCara(sede, c.fixture_id, c.cara, medir).then((s) => { if (vivo) setSug(s); })
      .catch(() => { if (vivo) setSug({ sede, fixture_id: c.fixture_id, cara: c.cara, desde: "", hasta: "", dias: 91, semanas: 13, erp_conectado: false, de: null, reparto: null }); });
    return () => { vivo = false; };
  }, [sede, c.fixture_id, c.cara, medir, borradorEn, datos?.planograma.vigente?.id]);

  const [dialogo, setDialogo] = useState<null | "agregar" | "historial" | "retirar">(null);
  const [guardando, setGuardando] = useState(false);
  const [problemas, setProblemas] = useState<string[]>([]);
  const ubicar = q.get("ubicar") === "1";
  const [rige, setRige] = useState<string>("");
  const [cambiandoRige, setCambiandoRige] = useState(false);
  // Esc en «Sugerir el reparto» hace lo mismo que «Cerrar» (MAPA §0).
  useEffect(() => {
    if (pagina !== "sugerir" || dialogo) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); navigate(rutaDeLaHerramienta(clave, datosRef.current?.planograma.borrador ? "borrador" : "cara")); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [pagina, dialogo, navigate, clave]);

  // Espera todo antes de dibujar (la cara y lo que dice el ERP).
  if (error) {
    return (
      <div className="pv pg" data-planogramas><div className="pv-alerta pv-alerta-error" role="alert"><b>{error}</b></div></div>
    );
  }
  if (!datos || !sug) return <div className="pv pg" data-planogramas aria-busy="true"><p className="pv-chico pv-c2" role="status">Leyendo {nombre}…</p></div>;

  const d = datos;
  const pl = d.planograma;
  const publicada = pl.vigente ?? pl.programadas[0] ?? null;
  const hayBorrador = !!pl.borrador;
  const enBorrador = pagina === "borrador" || (hayBorrador && !publicada);
  const destinos = destinosConocidos(d);
  // Lo que se edita (Ubicar, Sugerir, Agregar) sale del borrador si hay uno:
  // editar desde lo publicado pisaría el borrador con las piezas de antes.
  const editaElBorrador = enBorrador || (hayBorrador && (ubicar || pagina === "sugerir"));
  const fuente = editaElBorrador ? (pl.borrador?.piezas ?? publicada?.piezas ?? []) : (publicada?.piezas ?? pl.borrador?.piezas ?? []);
  const piezas: PiezaEnEdicion[] = enElOrdenDeLaGuia(fuente.map((p) => ({ destinoId: p.destino_id, pb: p.pb, vertices: p.vertices })));
  const vacia = piezas.length === 0;
  const siguiente = Math.max(0, ...pl.versiones.map((v) => v.numero)) + 1;
  const vendido = d.vendido.participaciones.map((p) => p.poligonos);
  const ventas = new Map((sug.reparto?.productos ?? []).map((p) => [p.destino_id, p]));
  const conErp = sug.erp_conectado;
  const hoy = d.hoy;
  const rigeDesde = rige || hoy;

  // ── Guardar el borrador (no avisa a nadie: se deshace) ──
  const guardar = async (nuevas: { destinoId: number; pb: number }[], texto: string, ir = true): Promise<boolean> => {
    const antes = datosRef.current!;
    const antesPiezas = antes.planograma.borrador?.piezas ?? null;
    const acomodadas = acomodarEnFranjas(antes.superficie, nuevas, vendido);
    setGuardando(true);
    setProblemas([]);
    try {
      const r = await API.guardarBorrador({ sede, fixture_id: c.fixture_id, cara: c.cara, version: antes.planograma.version,
        piezas: acomodadas.map((p) => ({ destino_id: p.destinoId, pb: p.pb, vertices: p.vertices })) });
      setDatos(r);
      avisarQueCambioElPanel(sede);
      if (ir && pagina !== "borrador") navigate(rutaDeLaHerramienta(clave, "borrador") + (ubicar ? "?ubicar=1" : ""));
      const sinLugar = acomodadas.filter((p) => !p.vertices).length;
      avisar(texto + (sinLugar ? ` ${sinLugar === 1 ? "Un producto no entró" : `${sinLugar} productos no entraron`} en la cara: achica otro.` : ""), async () => {
        const ahora = datosRef.current!;
        const vuelta = antesPiezas === null
          ? await API.descartar({ sede, fixture_id: c.fixture_id, cara: c.cara, version: ahora.planograma.version })
          : await API.guardarBorrador({ sede, fixture_id: c.fixture_id, cara: c.cara, version: ahora.planograma.version,
            piezas: antesPiezas.map((p) => ({ destino_id: p.destino_id, pb: p.pb, vertices: p.vertices })) });
        setDatos(vuelta);
        avisarQueCambioElPanel(sede);
      });
      return true;
    } catch (e) {
      avisar(describeError(e, "No se pudo guardar el borrador. Prueba de nuevo."));
      leer();
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const libre = Math.max(0, 10000 - d.vendido.participaciones.reduce((s, p) => s + p.pb, 0));
  const agregar = async (ids: number[], aMano: ProductoAMano | null, delCatalogo: ProductoDelErp[] = []) => {
    let nuevos = ids;
    // Del catálogo del ERP, uno que la sede todavía no tiene: se crea en la
    // sede con su código (el ERP sólo se lee; ronda 20, decisión 7 A).
    if (delCatalogo.length) {
      try {
        const usados = [...destinos.values()].filter((x) => piezas.some((p) => p.destinoId === x.id)).map((x) => x.color);
        for (const p of delCatalogo) {
          const hecho = await API.crearDestino({ sede, nombre: p.nombre, tipo: "producto", color: colorLibre(usados), codigo_externo: p.id_externo });
          usados.push(hecho.color);
          nuevos = [...nuevos, hecho.id];
        }
      } catch (e) { avisar(describeError(e, "No se pudo agregar el producto.")); return; }
    }
    if (aMano) {
      try {
        const usados = [...destinos.values()].filter((x) => piezas.some((p) => p.destinoId === x.id)).map((x) => x.color);
        const hecho = await API.crearDestino({ sede, nombre: aMano.nombre, tipo: aMano.tipo, color: aMano.color ?? colorLibre(usados),
          codigo_externo: aMano.codigo || null });
        nuevos = [hecho.id];
      } catch (e) { avisar(describeError(e, "No se pudo agregar el producto.")); return; }
    }
    const base: PiezaEnEdicion[] = editaElBorrador || !pl.borrador ? piezas
      : enElOrdenDeLaGuia(pl.borrador.piezas.map((p) => ({ destinoId: p.destino_id, pb: p.pb, vertices: p.vertices })));
    const n = agregarAlReparto(base, nuevos, libre);
    const cuantos = n.length - base.length;
    setDialogo(null);
    await guardar(n, vacia
      ? (cuantos === 1 ? "Agregaste 1 producto: por ahora ocupa toda la cara." : `Agregaste ${cuantos} productos: por ahora se reparten la cara.`)
      : (cuantos === 1 ? "Agregaste 1 producto al borrador: 1 frente, que cedió el más grande." : `Agregaste ${cuantos} productos al borrador: 1 frente cada uno, que cedió el más grande.`));
  };

  const frente = async (i: number, dd: 1 | -1) => {
    const n = cambiarUnFrente(piezas, i, dd);
    if (!n) { avisar(dd > 0 ? "No hay de dónde sacar otro frente: el que sigue ya tiene lo mínimo." : "Ya tiene lo mínimo."); return; }
    const nom = destinos.get(piezas[i].destinoId)?.nombre ?? "el producto";
    await guardar(n, `${dd > 0 ? "Un frente más" : "Un frente menos"} para ${nom}: ahora ${textoDeFrentes(n[i].pb)}.`);
  };

  const publicar = async () => {
    setGuardando(true);
    setProblemas([]);
    try {
      const r = await API.publicar({ sede, fixture_id: c.fixture_id, cara: c.cara, version: d.planograma.version, rige_desde: rigeDesde, hasta: null });
      setDatos(r);
      const numero = r.publicada ?? siguiente;
      const v = r.planograma.versiones.find((x) => x.numero === numero);
      let a = "";
      if (v) {
        try {
          const dest = await destinatariosDeLaGuia(v.id);
          if (!dest.montaje.length) a = `. Nadie recibe los avisos de montaje de ${sede}: la guía no salió (elige quién los recibe en Configuración › Equipo)`;
          else if (!dest.correo_listo) a = ". El correo no está configurado: la guía no salió";
          else {
            const m = await mandarLaGuia(v.id, dest.montaje);
            a = m.ok ? ` y a ${m.enviados.join(", ")} le llega el armado` : `. La guía no salió: ${m.mensaje}`;
          }
        } catch { a = ". La guía no salió: mándala desde «Guía numerada»"; }
      }
      avisarQueCambioElPanel(sede);
      releerPanel();
      navigate(rutaDeLaHerramienta(clave));
      avisar(`Publicaste la versión ${numero}: rige desde el ${fecha(rigeDesde)}${a}.`, undefined, true);
    } catch (e) {
      const errores = ((e as { response?: { data?: { detail?: { errores?: { frase: string }[] } } } }).response?.data?.detail?.errores ?? []).map((x) => x.frase);
      setProblemas(errores);
      avisar(describeError(e, "No se pudo publicar."));
    } finally {
      setGuardando(false);
    }
  };

  const nuevaVersion = async () => {
    if (hayBorrador) { navigate(rutaDeLaHerramienta(clave, "borrador")); return; }
    await guardar(piezas.map((p) => ({ destinoId: p.destinoId, pb: p.pb })), `Empezaste la versión ${siguiente} de ${nombre}, en borrador: no llega a la tienda hasta que la publiques.`);
  };

  const pasarAlBorrador = async () => {
    if (!sug.reparto) return;
    const ok = await guardar(conLoSugerido(piezas, sug.reparto.productos), `Pasaste la sugerencia al borrador de ${nombre}. Lo publicas tú, con una fecha.`, false);
    if (ok) navigate(rutaDeLaHerramienta(clave, "borrador"));
  };

  const copiarDe = async (otra: CaraDelPanelApi) => {
    try {
      const o = await API.leerCara(sede, otra.fixture_id, otra.cara);
      const fuenteO = o.planograma.vigente?.piezas ?? o.planograma.borrador?.piezas ?? [];
      const total = fuenteO.reduce((s, p) => s + p.pb, 0) || 1;
      const n = enElOrdenDeLaGuia(fuenteO).map((p) => ({ destinoId: p.destino_id, pb: Math.floor((p.pb * libre) / total) }));
      if (n.length) n[0].pb += libre - n.reduce((s, p) => s + p.pb, 0);
      await guardar(n, `Copiaste los productos de ${nombreDeLaCara(otra)} al borrador: ${n.length}.`);
    } catch (e) { avisar(describeError(e, "No se pudo copiar.")); }
  };

  const retirar = async () => {
    try {
      const r = await API.retirar({ sede, fixture_id: c.fixture_id, cara: c.cara, version: d.planograma.version });
      setDatos(r);
      setDialogo(null);
      avisarQueCambioElPanel(sede);
      releerPanel();
      avisar(`Retiraste el planograma publicado de ${nombre}.`, async () => {
        await deshacerLoCorregido("retirar", sede, c.codigo_cara);
        leer(); releerPanel(); avisarQueCambioElPanel(sede);
      });
    } catch (e) { avisar(describeError(e, "No se pudo retirar.")); }
  };

  // ── El dibujo de la cara: la hoja de la guía, armada con lo que se ve ──
  const fixture = fixtures.find((f) => f.id === c.fixture_id);
  const guia: Guia = {
    sede, hoy, cara: c.cara, codigo: c.codigo,
    fixture: { ...(fixture ?? {}), id: c.fixture_id, code: d.fixture.code, label: d.fixture.label, type: d.fixture.type ?? "gondola" } as unknown as Guia["fixture"],
    superficie: d.superficie,
    version: { id: publicada?.id ?? 0, numero: enBorrador ? siguiente : (publicada?.numero ?? siguiente), rige_desde: publicada?.rige_desde ?? hoy,
      hasta: null, estado: "vigente", vencida_hace_dias: null, hay_una_mas_nueva: false, para_revisar: false },
    piezas: piezas.map((p): PiezaDeGuia => {
      const x = destinos.get(p.destinoId);
      return { destino_id: p.destinoId, pb: p.pb, vertices: p.vertices, nombre: x?.nombre ?? "Un producto", tipo: x?.tipo ?? "producto",
        color: x?.color ?? "d1", como_se_monta: x?.como_se_monta ?? null, codigo_externo: x?.codigo_externo ?? null };
    }),
    anterior: null, asignado: vendido.flat(), vendida_entera: false, fotos: [],
  };
  const repisas = repisasDeLaGuia(guia);
  const enLaGuia = destinosDeLaGuia(guia, repisas);
  const entrepanos = Math.max(1, nivelesDesdeArriba(d.superficie.exclusiones, repisas).length);
  const numeroDe = new Map(enLaGuia.map((x) => [x.destino_id, x.numero]));

  const etapa = enBorrador ? "Borrador" : NOMBRE_DE_LA_ETAPA[c.etapa];
  const urgente = !enBorrador && ["revisar", "corregir", "armar", "nosepudo"].includes(c.etapa);
  const vers = enBorrador ? `borrador de la versión ${siguiente}`
    : publicada ? `versión ${publicada.numero}, ${publicada.estado === "programada" ? `rige desde el ${fecha(publicada.rige_desde)}` : `publicada el ${fecha(publicada.publicada_en ?? publicada.rige_desde)}`}` : "";
  const otras = panel.caras.filter((x) => x.etapa !== "sin" && x.productos > 0 && claveDeLaCara(x) !== clave);
  const sinErp = "Necesita las ventas de tu ERP: conéctalo en Configuración › Conexiones.";
  const sinGuia = "Publícalo para tener su guía.";

  const lista = (
    <nav className="pg-lista" aria-label="Caras que llevan planograma">
      {panel.caras.map((x) => {
        const k = claveDeLaCara(x);
        if (x.etapa === "sin") {
          return (
            <div key={k} className="pg-lista-sin" data-cara-sin={k}>
              <b className="pv-medio">{nombreDeLaCara(x)}</b>
              <span className="pv-fila"><span className="pg-ins-sin"><span className="pg-forma-sin" aria-hidden="true" />Sin planograma</span>
                <button type="button" className="pv-enlace" aria-label={`Crear el planograma de ${nombreDeLaCara(x)}`}
                  onClick={() => navigate(`${rutaDeLaHerramienta(null)}/nuevo?tipo=${encodeURIComponent(`${x.tipo_de_mueble ?? ""}:${x.caras}`)}&cara=${encodeURIComponent(k)}`)}>Crear</button></span>
            </div>
          );
        }
        const malo = ["revisar", "corregir", "armar", "nosepudo"].includes(x.etapa);
        return (
          <button key={k} type="button" className="pg-lista-cara" aria-current={k === clave ? "page" : undefined} data-cara-de-la-lista={k}
            onClick={() => navigate(rutaDeLaHerramienta(k))}>
            <b className="pv-medio">{nombreDeLaCara(x)}</b>
            <span className="pv-fila pv-chico"><span className="pv-c2">Versión {x.version?.numero ?? 1}</span>
              <span className={`pg-punto ${malo ? "pg-punto-urgente" : x.etapa === "bien" ? "pg-punto-ok" : "pg-punto-hueco"}`}>{NOMBRE_DE_LA_ETAPA[x.etapa]}</span></span>
          </button>
        );
      })}
    </nav>
  );

  const conPlanograma = new Set(panel.caras.filter((x) => x.etapa !== "sin").map((x) => x.fixture_id));
  const lleva = new Set(panel.caras.map((x) => x.fixture_id));
  const donde = (
    <div className="pg-donde">
      <div className="pv-fila"><h3 className="pv-chico pv-semi">Dónde queda</h3></div>
      <div className="pg-mini">
        <MiniMapa fixtures={fixtures} targetCode={fixture?.code} altoMax={220}
          colorDe={(f) => (conPlanograma.has(f.id) ? "rgb(var(--ink-2-rgb))" : lleva.has(f.id) ? "rgb(var(--ink-3-rgb))" : null)}
          onElegir={(code) => {
            const f = fixtures.find((x) => x.code === code);
            const cs = panel.caras.filter((x) => x.fixture_id === f?.id && x.etapa !== "sin");
            if (!cs.length) return;
            const i = cs.findIndex((x) => claveDeLaCara(x) === clave);
            navigate(rutaDeLaHerramienta(claveDeLaCara(cs[i >= 0 && cs.length > 1 ? (i + 1) % cs.length : 0])));
          }} />
      </div>
      <p className="pv-rotulo pv-c2">Toca un mueble para ver su planograma.</p>
    </div>
  );

  const herramientas = (
    <div className="pg-herr" role="toolbar" aria-label="Herramientas del planograma">
      <button type="button" className="pv-btn pv-btn-chico" onClick={() => setDialogo("agregar")} aria-haspopup="dialog" data-herramienta="agregar"><Plus {...IC} />Agregar productos</button>
      <button type="button" className="pv-btn pv-btn-chico" aria-pressed={ubicar} data-herramienta="ubicar" disabled={vacia}
        onClick={() => navigate(rutaDeLaHerramienta(clave, pagina === "borrador" || hayBorrador ? "borrador" : "cara") + (ubicar ? "" : "?ubicar=1"))}><Move {...IC} />Ubicar en la cara</button>
      <button type="button" className="pv-btn pv-btn-chico" data-herramienta="sugerir" aria-current={pagina === "sugerir" ? "page" : undefined}
        aria-disabled={!conErp || vacia || undefined} title={!conErp ? sinErp : vacia ? "Agrega al menos dos productos." : undefined}
        onClick={() => { if (conErp && !vacia) navigate(rutaDeLaHerramienta(clave, "sugerir")); else avisar(!conErp ? sinErp : "Agrega al menos dos productos."); }}>
        <Sparkles {...IC} />Sugerir el reparto</button>
      <button type="button" className="pv-btn pv-btn-chico" data-herramienta="guia" aria-disabled={!publicada || undefined} title={!publicada ? sinGuia : undefined}
        onClick={() => (publicada ? navigate(rutaDeLaHerramienta(clave, "guia")) : avisar(sinGuia))}><Printer {...IC} />Guía numerada</button>
      <button type="button" className="pv-btn pv-btn-chico" onClick={() => setDialogo("historial")} aria-haspopup="dialog" data-herramienta="historial"><History {...IC} />Historial</button>
    </div>
  );

  const accCara = enBorrador ? (
    <span className="pv-fila pg-publicar">
      {cambiandoRige ? (
        <label className="pv-chico pv-c2">Rige desde el{" "}
          <input type="date" className="pg-fecha" min={hoy} value={rigeDesde} onChange={(e) => setRige(e.target.value)} aria-label="Rige desde"
            onBlur={() => setCambiandoRige(false)} autoFocus /></label>
      ) : (
        <span className="pv-chico pv-c2" data-rige-desde>Rige desde el <b>{fecha(rigeDesde)}</b>{" "}
          <button type="button" className="pv-enlace pv-chico" onClick={() => setCambiandoRige(true)}>Cambiar</button></span>
      )}
      <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" data-publicar disabled={guardando} aria-disabled={vacia || undefined}
        title={vacia ? "Agrega al menos un producto." : undefined}
        onClick={() => (vacia ? avisar("Agrega al menos un producto.") : void publicar())}><Send {...IC} />Publicar</button>
    </span>
  ) : (
    <button type="button" className="pv-btn pv-btn-chico" onClick={() => void nuevaVersion()} disabled={guardando} data-nueva-version>
      <Pencil {...IC} />{hayBorrador ? "Abrir el borrador" : "Nueva versión de esta cara"}</button>
  );
  const menu = (
    <Menu texto="" icono={<MoreHorizontal {...IC} />} soloIcono etiqueta={`Más acciones: ${nombre}`} dataMenu="cara"
      items={[
        ...(publicada ? [{ texto: "Retirar el planograma publicado…", data: "retirar", onClick: () => setDialogo("retirar") }] : []),
        { texto: "Ver la guía para imprimir", data: "guia", deshabilitado: publicada ? undefined : sinGuia, onClick: () => navigate(rutaDeLaHerramienta(clave, "guia")) },
        { texto: "Quién puede publicar", data: "quien-publica", onClick: () => useArmazon.getState().abrirAjustes("equipo") },
      ]} />
  );

  const filas = enLaGuia.map((x, i) => {
    const v = ventas.get(x.destino_id);
    const ventaPb = v?.ventas_pb ?? null;
    const dif = ventaPb === null ? null : ventaPb - x.pb;
    const idx = piezas.findIndex((p) => p.destinoId === x.destino_id);
    return (
      <tr key={x.destino_id} data-producto-de-la-guia={x.numero}>
        <td><span className={`pg-nro pg-nro-${x.color}`}>{x.numero}</span></td>
        <td>{x.nombre}</td>
        <td className="num">
          {ubicar ? (
            <span className="pg-paso" role="group" aria-label={`Frentes de ${x.nombre}`}>
              <button type="button" aria-label="Un frente menos" disabled={guardando} onClick={() => void frente(idx, -1)} data-frente-menos={i + 1}><Minus {...IC} /></button>
              <output aria-label="Frentes por entrepaño">{textoDeFrentes(x.pb)}</output>
              <button type="button" aria-label="Un frente más" disabled={guardando} onClick={() => void frente(idx, 1)} data-frente-mas={i + 1}><Plus {...IC} /></button>
            </span>
          ) : textoDeFrentes(x.pb)}
        </td>
        <td className="num">{pct(x.pb)}</td>
        <td className="num">{ventaPb === null ? "—" : pct(ventaPb)}</td>
        <td className={`num${dif !== null && dif > 300 ? " pv-semi" : ""}`}>{dif === null ? "—" : pp(dif)}</td>
      </tr>
    );
  });
  const totalFrentes = piezas.reduce((s, p) => s + frentesDe(p.pb), 0);

  const vacioPlan = (
    <div className="pv-vacio pg-vacio" data-cara-vacia>
      <Grid3x3 {...IC} size={20} />
      <b>Agrega los productos de esta cara</b>
      <span>Está vacía y en borrador: no llega a la tienda hasta que la publiques.</span>
      <button type="button" className="pv-btn pv-btn-pri" onClick={() => setDialogo("agregar")} aria-haspopup="dialog" data-agregar-vacio><Plus {...IC} />Agregar productos</button>
      {otras.length > 0 && (
        <details className="pg-copiar">
          <summary><Copy {...IC} />Copiar de otra cara</summary>
          <div className="pv-pila-2">
            <p className="pv-chico pv-c2">Trae sus productos y su reparto al borrador; después los cambias.</p>
            <div className="pv-chips">{otras.map((o) => (
              <button key={claveDeLaCara(o)} type="button" className="pv-btn pv-btn-chico" onClick={() => void copiarDe(o)} data-copiar-de={claveDeLaCara(o)}>
                {nombreDeLaCara(o)}, versión {o.version?.numero ?? 1}</button>
            ))}</div>
          </div>
        </details>
      )}
    </div>
  );

  const sugerir = pagina === "sugerir" && (
    <section className="pv-tarjeta" aria-labelledby="pg-sug-tit" data-sugerir-el-reparto>
      <div className="pv-tarjeta-cab">
        <div className="crece"><h2 id="pg-sug-tit">Sugerir el reparto según ventas</h2>
          <p className="pv-chico pv-c2">Cambia el borrador, no lo publicado. Lo publicas tú, con una fecha.</p></div>
        <span className="pv-ins">Solo administración</span>
      </div>
      <div className="pv-tarjeta-cuerpo pv-pila">
        {!conErp ? (
          <p className="pv-chico">{sinErp}</p>
        ) : (
          <>
            <div className="pg-medir">
              <div className="pv-pila-2"><span className="pv-rotulo pv-semi" id="pg-medir-rot">Qué se mide</span>
                <div className="pv-chips" role="radiogroup" aria-labelledby="pg-medir-rot">
                  {MEDIDAS.map((x) => (
                    <button key={x.m} type="button" role="radio" aria-checked={medir === x.m} className="pv-chip" aria-pressed={medir === x.m} data-medir={x.m}
                      onClick={() => navigate(`${rutaDeLaHerramienta(clave, "sugerir")}?medir=${x.m}`, { replace: true })}>{x.texto}</button>
                  ))}
                  <button type="button" className="pv-chip" aria-disabled="true" title="Hace falta que el ERP mande el costo de cada producto." data-medir="margen">Margen</button>
                </div></div>
              <div className="pv-pila-2"><span className="pv-rotulo pv-semi">Periodo</span>
                <span className="pv-chico" data-periodo>Últimas {sug.semanas} semanas: del {fecha(sug.desde)} al {fecha(sug.hasta)}{sug.reparto ? `, ${sug.reparto.dias_con_datos} de ${sug.reparto.dias} días con datos` : ""}</span></div>
            </div>
            <p className="pv-chico pv-c2" data-se-mide-asi>{SE_MIDE_ASI}</p>
            {sug.reparto && sug.reparto.medido !== medir && (
              <p className="pv-linea-estado"><Info {...IC} /><span className="crece">Tu ERP no manda las unidades de todos estos productos: se mide en pesos.</span></p>
            )}
            {!sug.reparto ? (
              <p className="pv-chico pv-c2" data-sin-sugerencia>{(sug.productos ?? 0) < 2
                ? "Hace falta al menos dos productos con su código del ERP para sugerir un reparto."
                : "Tu ERP no trae ventas de estos productos en estas semanas: no hay qué sugerir."}</p>
            ) : (<>
              <div className="pv-alerta" data-reglas-fijas><Info {...IC} /><div className="crece"><b>Dos reglas fijas</b> {REGLAS_FIJAS}</div></div>
              <div className="pv-tabla-env">
                <table className="pv-tabla" data-tabla-sugerida>
                  <thead><tr><th>Producto</th><th className="num">Hoy</th><th className="num">Sugerido</th><th className="num">Diferencia</th><th>Por qué</th></tr></thead>
                  <tbody>{enElOrdenDeLaGuia(piezas).map((p) => {
                    const x = ventas.get(p.destinoId);
                    if (!x) return null;
                    return (
                      <tr key={p.destinoId} data-sugerido={x.nombre}>
                        <td className="pv-medio">{x.nombre}</td><td className="num">{pct(x.hoy_pb)}</td>
                        <td className="num pv-semi">{pct(x.sugerido_pb)}</td><td className="num">{pp(x.sugerido_pb - x.hoy_pb)}</td>
                        <td className="pv-chico pv-c2">{porqueDe(x, sug.puntos_para_sugerir)}</td>
                      </tr>
                    );
                  })}</tbody>
                  <tfoot><tr><td>Total de la cara</td>
                    <td className="num">{pct(sug.reparto.productos.reduce((s, x) => s + x.hoy_pb, 0))}</td>
                    <td className="num">{pct(sug.reparto.productos.reduce((s, x) => s + x.sugerido_pb, 0))}</td><td /><td /></tr></tfoot>
                </table>
              </div>
            </>)}
            {sug.reparto?.a_mano && <p className="pv-rotulo pv-c2">Los productos escritos a mano no tienen ventas del ERP: en la sugerencia quedan con lo que tienen hoy.</p>}
          </>
        )}
      </div>
      <div className="pv-tarjeta-pie">
        <button type="button" className="pv-btn pv-btn-fantasma" onClick={() => navigate(rutaDeLaHerramienta(clave, hayBorrador ? "borrador" : "cara"))} data-cerrar-sugerir>Cerrar</button>
        <span className="pv-empuja" />
        <button type="button" className="pv-btn pv-btn-pri" disabled={!sug.reparto || guardando} onClick={() => void pasarAlBorrador()} data-pasar-al-borrador>Pasar al borrador</button>
      </div>
    </section>
  );

  return (
    <div className="pv pg" data-planogramas data-cara-elegida={clave} data-modo={enBorrador ? "borrador" : "publicado"}>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1>Planogramas</h1>
          <p>Solo los muebles que llevan planograma en {sede}: {panel.caras.length === 1 ? "1 cara" : `${panel.caras.length} caras`}.</p>
        </div>
        <div className="pv-cab-acc">
          <button type="button" className="pv-btn pv-btn-pri" onClick={() => navigate(`${rutaDeLaHerramienta(null)}/nuevo`)} data-nuevo-planograma><Plus {...IC} />Nuevo planograma</button>
        </div>
      </header>

      <div className="pg-grid">
        <section className="pv-tarjeta pg-col-caras" aria-label="Caras con planograma">{donde}{lista}</section>
        <div className="pv-pila">
          <section className="pv-tarjeta" aria-labelledby="pg-cara-tit" data-la-cara>
            <div className="pv-tarjeta-cab pg-cab-cara">
              <div className="crece">
                <h2 id="pg-cara-tit">{nombre} <span className="pv-rotulo pv-c2 pv-medio">{c.tipo ?? ""}</span></h2>
                <p className="pv-chico pv-c2" data-version-de-la-cara>{vers}</p>
              </div>
              <span className={`pg-punto pv-chico ${enBorrador ? "pg-punto-hueco" : urgente ? "pg-punto-urgente" : "pg-punto-tinta"}`} data-etapa-de-la-cara>{etapa}</span>
              <div className="pv-fila pg-acc-cara">{accCara}{menu}</div>
            </div>
            {herramientas}
            <div className="pv-tarjeta-cuerpo pv-pila">
              {ubicar && !vacia && (<>
                <p className="pv-linea-estado" data-ayuda-ubicar><Move {...IC} /><span className="crece">Cambia los frentes de cada producto con − y +. Cada frente es el {PB_POR_FRENTE / 100} % de la cara; el que sigue en la guía cede o recibe el espacio.</span></p>
                {/* Las otras formas («Estantes», «A mano») siguen en «Caras», el
                    editor de siempre (ronda 20, decisión 8 A). */}
                <p className="pv-linea-estado" data-otras-formas><Info {...IC} /><span>¿Un producto a lo ancho de un entrepaño, o con otra forma? Dibújalo en la vista «Caras».</span>
                  <button type="button" className="pv-enlace" data-abrir-en-caras
                    onClick={() => { navigate(RUTA_DE.caras); void usePlanograma.getState().abrir({ sede, fixtureId: c.fixture_id, cara: c.cara }); }}>Abrir esta cara en «Caras»</button></p>
              </>)}
              {problemas.length > 0 && (
                <div className="pv-alerta pv-alerta-error" role="alert" data-problemas>
                  <div className="crece"><b>No se publicó: corrige esto primero.</b><ul className="pg-puntos">{problemas.map((t) => <li key={t}>{t}</li>)}</ul></div>
                </div>
              )}
              {vacia ? vacioPlan : (
                <>
                  <div className="pg-dibujo" data-dibujo-de-la-cara><CaraDeLaGuia guia={guia} destinos={enLaGuia} repisas={repisas} /></div>
                  <div>
                    <h3 className="pv-semi">Guía numerada</h3>
                    <div className="pv-tabla-env">
                      <table className="pv-tabla" data-guia-numerada>
                        <thead><tr><th style={{ width: 40 }}><span className="sr-only">Número</span></th><th>Producto</th><th className="num">Frentes por entrepaño</th><th className="num">De la cara</th>
                          <th className="num">De las ventas <Def titulo="De las ventas">Su parte de las ventas de esta cara en las últimas 13 semanas, {medir === "mezcla" ? "mitad unidades y mitad pesos" : medir}, según el ERP.</Def></th><th className="num">Diferencia</th></tr></thead>
                        <tbody>{filas}</tbody>
                        <tfoot><tr><td /><td>Total, {entrepanos === 1 ? "1 entrepaño" : `${entrepanos} entrepaños`}</td>
                          <td className="num">{totalFrentes} de {10000 / PB_POR_FRENTE}</td><td className="num">{pct(piezas.reduce((s, p) => s + p.pb, 0))}</td>
                          <td className="num">{conErp && sug.reparto ? "100 %" : "—"}</td><td /></tr></tfoot>
                      </table>
                    </div>
                    <p className="pv-chico pv-c2" style={{ marginTop: 8 }}>Diferencia: lo que vende menos lo que ocupa, en puntos. Una cifra alta dice que el producto rinde más que su espacio.</p>
                    {numeroDe.size > 0 && piezas.some((p) => !p.vertices) && <p className="pv-chico pv-urgente">Hay productos sin lugar en la cara: achica otro con «Ubicar en la cara».</p>}
                  </div>
                </>
              )}
              <div><button type="button" className="pv-enlace" onClick={() => navigate(RUTA_PANEL_DE_PLANOGRAMAS)} data-ver-en-el-panel>Ver cómo va en el Panel de planogramas</button></div>
            </div>
          </section>
          {sugerir}
        </div>
      </div>

      {dialogo === "agregar" && (
        <AgregarProductos nombreDeLaCara={nombre} sede={sede} biblioteca={d.biblioteca as DestinoOut[]} yaEnLaCara={new Set(piezas.map((p) => p.destinoId))}
          onCerrar={() => setDialogo(null)} onAgregar={agregar} />
      )}
      {dialogo === "historial" && <HistorialDeLaCara nombre={nombre} datos={d} onCerrar={() => setDialogo(null)} />}
      {dialogo === "retirar" && publicada && (
        <RetirarElPublicado nombre={nombre} numero={publicada.numero} onCerrar={() => setDialogo(null)} onRetirar={retirar} />
      )}
      {pagina === "guia" && publicada && (
        <Suspense fallback={null}>
          <VerGuia versionId={publicada.id} puedeCompartir onCerrar={() => navigate(rutaDeLaHerramienta(clave))} />
        </Suspense>
      )}
      {avisos}
    </div>
  );
}
