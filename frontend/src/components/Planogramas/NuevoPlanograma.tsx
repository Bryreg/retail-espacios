import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, ChevronRight, Pencil } from "lucide-react";
import { describeError } from "../../api/client";
import * as API from "../../api/planogramas";
import type { CaraDelPanelApi } from "../../api/panelDePlanogramas";
import type { UnifiedFixture } from "../../types/fixtures";
import { useFixtureStore } from "../../store/fixtureStore";
import { conNombrePropio, familiaDe, rotuloDeRecabra } from "../../catalogo/nombresPropios";
import { rutaDeLaHerramienta } from "../../estructura";
import MiniMapa from "../MiniMapa/MiniMapa";
import { nombreDeLaCara } from "../PanelDePlanogramas/planogramas";

/**
 * «Nuevo planograma» (etapa F9; MAPA §4.4, dibujo 18): el plano con lo que
 * lleva planograma y, a la derecha, el tipo de mueble, después la cara, y
 * «Crear el planograma». Crea el borrador vacío (se deshace: no avisa a nadie);
 * una cara que ya tiene planograma trae «Nueva versión».
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const claveDe = (c: Pick<CaraDelPanelApi, "codigo" | "cara" | "caras">) => (c.caras === 2 ? `${c.codigo}-${c.cara}` : c.codigo).toUpperCase();
const tipoDe = (c: Pick<CaraDelPanelApi, "tipo_de_mueble" | "caras">) => `${c.tipo_de_mueble ?? ""}:${c.caras}`;

export default function NuevoPlanograma({ sede, caras, fixtures, tipo, cara, onCreada, avisos }: {
  sede: string;
  caras: CaraDelPanelApi[];
  fixtures: UnifiedFixture[];
  tipo: string | null;
  cara: string | null;
  onCreada: (c: CaraDelPanelApi, deshacer: () => Promise<void>) => void;
  avisos: ReactNode;
}) {
  const navigate = useNavigate();
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tipos = [...new Set(caras.map(tipoDe))];
  const elTipo = tipo && tipos.includes(tipo) ? tipo : null;
  const laCara = cara ? caras.find((c) => claveDe(c) === cara.toUpperCase() && c.etapa === "sin") ?? null : null;
  const ir = (t: string | null, k: string | null) => {
    const p = new URLSearchParams();
    if (t) p.set("tipo", t);
    if (k) p.set("cara", k);
    navigate(`${rutaDeLaHerramienta(null)}/nuevo${p.toString() ? `?${p}` : ""}`, { replace: true });
  };
  const nombreDelTipo = (t: string) => {
    const [type, n] = t.split(":");
    const fam = { type: type || "gondola", gondolaType: type === "gondola" ? (n === "2" ? "double" : "wall") : null };
    const base = conNombrePropio(fam, nombresPropios, rotuloDeRecabra(familiaDe(fam)));
    return n === "2" ? `${base}, por lado` : base;
  };
  const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

  const crear = async () => {
    if (!laCara || creando) return;
    setCreando(true);
    setError(null);
    try {
      const d = await API.leerCara(sede, laCara.fixture_id, laCara.cara);
      const r = await API.guardarBorrador({ sede, fixture_id: laCara.fixture_id, cara: laCara.cara, version: d.planograma.version, piezas: [] });
      onCreada(laCara, async () => {
        await API.descartar({ sede, fixture_id: laCara.fixture_id, cara: laCara.cara, version: r.planograma.version });
      });
    } catch (e) {
      setError(describeError(e, "No se pudo crear el planograma."));
    } finally {
      setCreando(false);
    }
  };

  const delTipo = elTipo ? caras.filter((c) => tipoDe(c) === elTipo).sort((a, b) => Number(a.etapa !== "sin") - Number(b.etapa !== "sin")) : [];
  const idsDelTipo = new Set(delTipo.map((c) => c.fixture_id));
  const conPlan = new Set(caras.filter((c) => c.etapa !== "sin").map((c) => c.fixture_id));
  const lleva = new Set(caras.map((c) => c.fixture_id));
  const fElegido = laCara ? fixtures.find((f) => f.id === laCara.fixture_id) : null;

  const col = !elTipo ? (
    <section className="pv-tarjeta pg-col-nuevo" aria-labelledby="pg-tipo-tit">
      <div className="pv-tarjeta-cab"><div className="crece">
        <h2 id="pg-tipo-tit" tabIndex={-1}>¿De qué tipo de mueble es la cara?</h2>
        <p className="pv-chico pv-c2">Al tocar un tipo, el plano marca esos muebles. Un planograma es de una sola cara.</p>
      </div></div>
      <ul className="pg-tipos">
        {tipos.map((t) => {
          const n = caras.filter((c) => tipoDe(c) === t).length;
          const s = caras.filter((c) => tipoDe(c) === t && c.etapa === "sin").length;
          return (
            <li key={t}><button type="button" className="pg-tipo" onClick={() => ir(t, null)} data-tipo={t}>
              <span className="crece"><b>{nombreDelTipo(t)}</b><span className="pv-chico pv-c2">{plural(n, "cara", "caras")}, {s ? <b className="pv-medio">{s} sin planograma</b> : "todas con planograma"}</span></span>
              <ChevronRight {...IC} size={20} /></button></li>
          );
        })}
      </ul>
      <div className="pg-otro"><button type="button" className="pv-enlace" onClick={() => navigate("/plano")}><Pencil {...IC} />¿No está tu mueble? Márcalo en Diseñar el plano</button></div>
      {pie()}
    </section>
  ) : (
    <section className="pv-tarjeta pg-col-nuevo" aria-labelledby="pg-tipo-tit">
      <div className="pv-tarjeta-cab"><div className="crece">
        <button type="button" className="pv-enlace pv-c2" onClick={() => ir(null, null)}><ArrowLeft {...IC} />Todos los tipos</button>
        <h2 id="pg-tipo-tit" tabIndex={-1}>{nombreDelTipo(elTipo)}</h2>
        <p className="pv-chico pv-c2">{plural(delTipo.length, "cara", "caras")}, {delTipo.filter((c) => c.etapa === "sin").length} sin planograma. Elige una: un planograma es de una sola cara.</p>
      </div></div>
      <ul className="pg-caras-op">
        {delTipo.map((c) => {
          const k = claveDe(c);
          if (c.etapa !== "sin") {
            return (
              <li key={k} className="pg-cara-op pg-ya" data-cara-con-planograma={k}>
                <span className="crece"><b>{k.replace(/-([AB])$/, "·$1")}</b><span className="pv-chico pv-c2">{c.tipo ?? ""}{c.tipo ? ". " : ""}Ya tiene, versión {c.version?.numero ?? 1}</span></span>
                <button type="button" className="pv-btn pv-btn-chico" aria-label={`Nueva versión de ${nombreDeLaCara(c)}`}
                  onClick={() => navigate(c.borrador ? rutaDeLaHerramienta(k, "borrador") : rutaDeLaHerramienta(k))}>Nueva versión</button>
              </li>
            );
          }
          const sel = laCara !== null && claveDe(laCara) === k;
          return (
            <li key={k}><button type="button" className="pg-cara-op" aria-pressed={sel} data-cara-sin-planograma={k}
              aria-label={`${nombreDeLaCara(c)}, sin planograma${sel ? ", elegida" : ""}`} onClick={() => ir(elTipo, sel ? null : k)}>
              <span className="pg-caja" aria-hidden="true">{sel && <Check {...IC} />}</span>
              <span className="crece"><b>{nombreDeLaCara(c)}</b><span className="pv-chico pv-c2">{c.tipo ?? ""}</span></span>
              <span className="pg-ins-sin"><span className="pg-forma-sin" aria-hidden="true" />Sin planograma</span>
            </button></li>
          );
        })}
      </ul>
      <div className="pg-otro"><button type="button" className="pv-enlace" onClick={() => navigate("/plano")}><Pencil {...IC} />¿No está tu mueble? Márcalo en Diseñar el plano</button></div>
      <div className="pg-otro"><button type="button" className="pv-enlace" onClick={() => ir(null, null)}><ArrowLeft {...IC} />Elegir de otro tipo</button></div>
      {pie()}
    </section>
  );

  function pie() {
    return (
      <div className="pg-pie-nuevo" aria-live="polite">
        {laCara ? (
          <>
            <p className="pv-semi">Elegida: {nombreDeLaCara(laCara)}</p>
            <p className="pv-chico pv-c2">{laCara.tipo ?? ""}{laCara.tipo ? ". " : ""}Empieza vacía, en borrador: no llega a la tienda hasta que la publiques.</p>
          </>
        ) : (
          <>
            <p className="pv-semi">Todavía no elegiste ninguna cara.</p>
            <p className="pv-chico pv-c2">Las que ya tienen planograma se cambian con «Nueva versión».</p>
          </>
        )}
        {error && <p className="pv-chico pv-urgente" role="alert">{error}</p>}
        <button type="button" className="pv-btn pv-btn-pri pg-ancho" aria-disabled={!laCara || undefined} disabled={creando} data-crear-el-planograma
          title={laCara ? undefined : "Elige una cara sin planograma."} onClick={() => void crear()}>Crear el planograma</button>
      </div>
    );
  }

  return (
    <div className="pv pg" data-nuevo-planograma>
      <button type="button" className="pv-enlace pv-c2" onClick={() => navigate(rutaDeLaHerramienta(null))} data-volver-a-planogramas><ArrowLeft {...IC} />Planogramas</button>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1>Nuevo planograma</h1>
          <p>Elige el tipo de mueble, después la cara, y créalo. Solo las caras que llevan planograma en {sede}: {caras.length}.</p>
        </div>
      </header>
      <div className="pg-dos">
        <section className="pv-tarjeta" aria-label="Plano">
          <ul className="pg-leyenda pv-chico" aria-label="Qué quiere decir cada forma">
            <li><span className="pg-forma-sin" aria-hidden="true" />Sin planograma</li>
            <li><span className="pg-forma-con" aria-hidden="true" />Con planograma</li>
            {laCara && <li><span className="pg-forma-elegida" aria-hidden="true" />Elegida</li>}
          </ul>
          <div className="pg-plano-nuevo">
            <MiniMapa fixtures={fixtures} targetCode={fElegido?.code} altoMax={460}
              colorDe={(f) => (!lleva.has(f.id) ? null : elTipo && !idsDelTipo.has(f.id) ? null : conPlan.has(f.id) ? "rgb(var(--ink-2-rgb))" : "rgb(var(--ink-3-rgb))")}
              onElegir={(code) => {
                const f = fixtures.find((x) => x.code === code);
                const sin = caras.filter((c) => c.fixture_id === f?.id && c.etapa === "sin");
                const cualquiera = caras.find((c) => c.fixture_id === f?.id);
                if (!cualquiera) return;
                ir(tipoDe(cualquiera), sin.length ? claveDe(sin[laCara && sin.length > 1 && claveDe(laCara) === claveDe(sin[0]) ? 1 : 0]) : null);
              }} />
          </div>
          <p className="pv-rotulo pv-c2 pg-plano-pie">{elTipo ? `Marcado: ${nombreDelTipo(elTipo).toLowerCase()}. Toca una cara sin planograma para elegirla.` : "Solo los muebles que llevan planograma. Toca uno para ver su tipo."}</p>
        </section>
        {col}
      </div>
      {avisos}
    </div>
  );
}
