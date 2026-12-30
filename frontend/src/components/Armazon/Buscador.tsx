import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight, CornerDownLeft, FileText, MapPin, Search, User, Zap } from "lucide-react";
import { useLocation } from "react-router-dom";
import { ACCIONES, buscarAcciones, buscarEnElGlosario, coincide, detalleDe, type Accion, type ContextoDeAccion } from "../../acciones";
import { useFixtureStore, selectFixtures } from "../../store/fixtureStore";
import { contractPhase, isDoubleGondola, isRentable } from "../../types/fixtures";
import { nombreDeMueble } from "../../utils/nomenclatura";
import { useModalAbierto } from "../../tema";
import { llaveDeContratos, useArmazon, type ContratoParaBuscar } from "../../store/armazonStore";
import { useAuthStore } from "../../store/authStore";
import { useDisenoNuevo } from "../../store/disenoNuevo";
import { RUTA_PANEL_DE_VENTAS, esTusSedes, rutaDeLaFicha } from "../../estructura";
import type { Entrar } from "../Estructura/TusSedes";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «30 nov 2026»: el formato corto de la app (decía «30/11/2026»). */
function fechaLarga(iso: string): string {
  const [y, m, d] = (iso ?? "").split("-");
  const mes = MESES[Number(m) - 1];
  return y && mes && d ? `${Number(d.slice(0, 2))} ${mes} ${y}` : iso;
}

/** Un espacio por código, con su estado y lo que corresponde hacer. `sede`:
 *  la suya (en «Tus sedes» se busca en todas). */
interface EspacioEncontrado { id: string; cara: "A" | "B"; codigo: string; estado: string; accion: string; sede: string }

/** Un atajo del buscador vacío o «Buscar en todas las sedes» (etapa 5 F). */
interface Atajo { texto: string; detalle: string; hacer: () => void; data: string }

type Resultado =
  | { tipo: "accion"; a: Accion }
  | { tipo: "espacio"; e: EspacioEncontrado }
  | { tipo: "proveedor"; p: { nombre: string; sede: string } }
  | { tipo: "contrato"; c: ContratoParaBuscar & { sede: string } }
  | { tipo: "termino"; t: { termino: string; definicion: string } }
  | { tipo: "atajo"; x: Atajo; grupo: "Para empezar" | "Otras sedes" };

const mismaSede = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

/**
 * El buscador de funciones (rediseño UX 2026-10, etapa 8): Ctrl K o la lupa.
 * Encuentra una función por su nombre o por cómo le dice la gente, un espacio
 * por su código —con su estado y la acción que corresponde— y un término del
 * glosario. ↑ ↓ para moverse, Enter para abrir, Esc para cerrar. Abajo, «Ver
 * el mapa de todas las funciones».
 *
 * Quien trabaja en la tienda también encuentra los espacios (2026-11-20): el
 * cuadro se los prometía —«un espacio (PUN-07)»— y cualquier código le daba
 * «No encontré nada». No vende ni renueva, así que elegir uno le abre su
 * FICHA en Indicadores (la misma que abre tocando el mueble en el plano, sin
 * plata). El estado son fechas, nunca montos.
 */
export default function Buscador({ esAdmin, ctx, onCerrar, entrar }: {
  esAdmin: boolean; ctx: ContextoDeAccion; onCerrar: () => void;
  /** Entrar a otra sede (el de «Tus sedes»): un resultado de otra sede la elige primero. */
  entrar?: Entrar;
}) {
  useModalAbierto();
  // Arranca con lo tecleado mientras bajaba (lo junta el armazón).
  const [q, setQ] = useState(() => useArmazon.getState().tomarTecleado());
  const [i, setI] = useState(0);
  const [mapa, setMapa] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const fixtures = useFixtureStore(selectFixtures);
  const pedirVender = useFixtureStore((s) => s.pedirVender);
  const pedirFicha = useFixtureStore((s) => s.pedirFicha);
  // Etapa 5 F (MAPA §1.2), con el diseño nuevo y para quien administra: los
  // proveedores y los contratos (cada contrato abre su ficha), los atajos del
  // buscador vacío y, dentro de una sede, «Buscar … en todas las sedes». En
  // «Tus sedes» se busca en todas; dentro de una sede, sólo en ella.
  const nuevo = useDisenoNuevo((s) => s.nuevo);
  const conPanel = nuevo && esAdmin;
  const enSedes = esTusSedes(useLocation().pathname, nuevo) && conPanel;
  const sedeActual = useFixtureStore((s) => s.sede);
  const sedes = useFixtureStore((s) => s.sedes);
  const porSede = useFixtureStore((s) => s.fixturesBySede);
  const cliente = useAuthStore((s) => s.cliente);
  const indice = useArmazon((s) => s.contratosParaBuscar);
  /** Las sedes en las que se busca: la de adentro, o todas las del supermercado. */
  const dondeBusca = useMemo(() => (enSedes ? sedes : sedeActual ? [sedeActual] : []), [enSedes, sedes, sedeActual]);
  const contratos = useMemo(() => (!conPanel ? [] : dondeBusca.flatMap((sd) => (indice[llaveDeContratos(cliente, sd)] ?? []).map((c) => ({ ...c, sede: sd })))),
    [conPanel, dondeBusca, indice, cliente]);
  /** Ir a una dirección de otra sede: entrar a ella primero. */
  const irEn = (sd: string, ruta: string, despues?: () => void) => {
    if (entrar && !mismaSede(sd, sedeActual ?? "")) { entrar(sd, ruta, despues); return; }
    ctx.navegar(ruta);
    despues?.();
  };

  // El foco, antes de pintar (`useLayoutEffect`, y `autoFocus` en el campo):
  // con `useEffect` llegaba un instante después y lo tecleado en ese
  // instante se perdía.
  useLayoutEffect(() => { campo.current?.focus(); }, []);

  const espacios = useMemo<EspacioEncontrado[]>(() => {
    const out: EspacioEncontrado[] = [];
    const todos = enSedes ? sedes.flatMap((sd) => (porSede[sd] ?? []).map((f) => [sd, f] as const)) : fixtures.map((f) => [sedeActual ?? "", f] as const);
    for (const [sd, f] of todos) {
      if (!isRentable(f)) continue;
      const caras: ["A" | "B", { status?: string; startDate?: string; endDate?: string }, string][] = [["A", f, f.code]];
      if (isDoubleGondola(f) && f.faceB) caras.push(["B", f.faceB, `${f.code}-B`]);
      for (const [cara, d, cod] of caras) {
        const fase = contractPhase({ status: (d.status ?? "free") as never, startDate: d.startDate ?? "", endDate: d.endDate ?? "" });
        const ocupado = fase === "vigente";
        out.push({
          id: f.id, cara, codigo: nombreDeMueble({ code: cod }),
          estado: ocupado ? `vence el ${fechaLarga(d.endDate ?? "")}` : fase === "pendiente" ? `contratado desde el ${fechaLarga(d.startDate ?? "")}` : d.status === "reserved" ? "reservado" : "disponible",
          // Renovar o vender es de administración: el trabajador, la ficha.
          accion: !esAdmin ? "Ver la ficha" : ocupado ? "Renovar contrato" : fase === "pendiente" ? "Ver el contrato" : "Nuevo contrato",
          sede: sd,
        });
      }
    }
    return out;
  }, [fixtures, esAdmin, enSedes, sedes, porSede, sedeActual]);

  /** Los atajos del buscador vacío, dentro de una sede (el dibujo, «Para empezar»). */
  const atajos = useMemo<Atajo[]>(() => {
    if (!conPanel || enSedes || !sedeActual) return [];
    const sd = sedeActual;
    const alPanel = (p: Parameters<ReturnType<typeof useArmazon.getState>["pedirAlPanel"]>[0]) => () => {
      ctx.navegar(RUTA_PANEL_DE_VENTAS);
      useArmazon.getState().pedirAlPanel(p);
    };
    return [
      { texto: "Vender un espacio", detalle: sd, hacer: () => ctx.ir("contratos"), data: "vender" },
      { texto: "Lo que vence en los próximos 7 días", detalle: `${sd}, Panel de ventas`, hacer: alPanel({ panel: "ventas", sede: sd, tipo: "tabla", vista: "v7" }), data: "v7" },
      { texto: "Fotos por revisar", detalle: `${sd}, Panel de ventas`, hacer: alPanel({ panel: "ventas", sede: sd, tipo: "fotos" }), data: "fotos" },
      { texto: "Diseñar el plano", detalle: sd, hacer: () => ctx.ir("plano"), data: "disenar" },
    ];
  }, [conPanel, enSedes, sedeActual, ctx]);

  const resultados = useMemo<Resultado[]>(() => {
    const texto = q.trim();
    if (!texto && !mapa) return atajos.map((x) => ({ tipo: "atajo" as const, x, grupo: "Para empezar" as const }));
    const acciones = (mapa && !texto ? ACCIONES.filter((a) => esAdmin || !a.admin) : buscarAcciones(texto, esAdmin)).map((a) => ({ tipo: "accion" as const, a }));
    if (!texto) return acciones;
    const es = espacios.filter((e) => coincide(texto, e.codigo)).slice(0, 8).map((e) => ({ tipo: "espacio" as const, e }));
    // Los proveedores (uno por sede) y los contratos (proveedor, espacio o código).
    const vistos = new Set<string>();
    const ps: Resultado[] = [];
    for (const c of contratos) {
      const k = `${c.sede}|${c.proveedor.toLowerCase()}`;
      if (vistos.has(k) || c.proveedor === "Sin proveedor" || !coincide(texto, c.proveedor)) continue;
      vistos.add(k);
      ps.push({ tipo: "proveedor", p: { nombre: c.proveedor, sede: c.sede } });
    }
    const cs = contratos.filter((c) => coincide(texto, c.proveedor, c.nombre)).slice(0, 8).map((c) => ({ tipo: "contrato" as const, c }));
    const ts = buscarEnElGlosario(texto, esAdmin).map((t) => ({ tipo: "termino" as const, t }));
    const otras: Resultado[] = conPanel && !enSedes && sedes.length > 1 ? [{
      tipo: "atajo", grupo: "Otras sedes",
      x: {
        texto: `Buscar «${texto}» en todas las sedes`, detalle: "Vuelve a Tus sedes y busca ahí", data: "todas",
        // El buscador queda abierto con lo escrito: en «Tus sedes» busca en todas.
        hacer: () => { ctx.navegar("/"); setI(0); campo.current?.focus(); },
      },
    }] : [];
    return [...acciones, ...es, ...ps.slice(0, 5), ...cs, ...ts, ...otras];
  }, [q, mapa, espacios, esAdmin, atajos, contratos, conPanel, enSedes, sedes, ctx]);

  useEffect(() => { setI(0); }, [q, mapa]);

  function abrir(r: Resultado) {
    if (r.tipo === "termino") { setAbierto((x) => (x === r.t.termino ? null : r.t.termino)); return; }
    if (r.tipo === "atajo" && r.grupo === "Otras sedes") { r.x.hacer(); return; }
    onCerrar();
    if (r.tipo === "accion") r.a.hacer(ctx);
    else if (r.tipo === "atajo") r.x.hacer();
    // Un contrato abre su ficha (etapa 5 B); un proveedor, sus contratos en la tabla del panel.
    else if (r.tipo === "contrato") irEn(r.c.sede, rutaDeLaFicha(r.c.clave));
    else if (r.tipo === "proveedor") {
      const p = r.p;
      irEn(p.sede, RUTA_PANEL_DE_VENTAS, () => useArmazon.getState().pedirAlPanel({ panel: "ventas", sede: p.sede, tipo: "tabla", busca: p.nombre }));
    }
    else if (esAdmin && enSedes && !mismaSede(r.e.sede, sedeActual ?? "")) { const e = r.e; irEn(e.sede, "/contratos", () => pedirVender(e.id, e.cara)); }
    else if (esAdmin) { pedirVender(r.e.id, r.e.cara); ctx.ir("contratos"); }
    else { pedirFicha(r.e.id, r.e.cara); ctx.ir("indicadores"); }
  }

  function tecla(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); onCerrar(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(resultados.length - 1, x + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    if (e.key === "Enter" && resultados[i]) { e.preventDefault(); abrir(resultados[i]); }
  }

  const grupo = (r: Resultado) => (r.tipo === "accion" ? (mapa && !q.trim() ? "Todas las funciones" : "Acciones") : r.tipo === "espacio" ? "Espacios"
    : r.tipo === "proveedor" ? "Proveedores" : r.tipo === "contrato" ? "Contratos" : r.tipo === "atajo" ? r.grupo : "Glosario");
  let anterior: string | null = null;

  return (
    <div className="buscador-capa" data-capa-modal onMouseDown={onCerrar}>
      <div className="buscador" role="dialog" aria-modal="true" aria-label="Buscar funciones, espacios y términos" onMouseDown={(e) => e.stopPropagation()} data-buscador>
        <label className="buscador-campo">
          <Search {...ICONO} />
          <input ref={campo} autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={tecla}
            placeholder={conPanel ? "Busca un espacio (PUN-07), un proveedor, un contrato o una función…" : "Busca una función, un espacio (PUN-07) o un término…"} aria-label="Buscar"
            role="combobox" aria-expanded={resultados.length > 0} aria-controls="buscador-lista"
            aria-activedescendant={resultados[i] ? `buscador-${i}` : undefined} />
          <kbd>Esc</kbd>
        </label>
        <ul id="buscador-lista" role="listbox" className="buscador-lista">
          {resultados.map((r, n) => {
            const g = grupo(r);
            const titulo = g !== anterior ? <li className="buscador-grupo" role="presentation" key={`g-${g}`}>{g}</li> : null;
            anterior = g;
            const activo = n === i;
            return [
              titulo,
              <li key={`${r.tipo}-${n}`} id={`buscador-${n}`} role="option" aria-selected={activo} className="buscador-fila"
                onMouseEnter={() => setI(n)} onClick={() => abrir(r)} data-resultado={r.tipo}
                data-atajo={r.tipo === "atajo" ? r.x.data : undefined} data-contrato={r.tipo === "contrato" ? r.c.clave : undefined}>
                {r.tipo === "accion" ? (
                  <><Zap {...ICONO} /><span className="t"><b>{r.a.texto}</b><small>{r.a.donde} · {detalleDe(r.a, esAdmin)}</small></span></>
                ) : r.tipo === "espacio" ? (
                  <><MapPin {...ICONO} /><span className="t"><b className="mono">{r.e.codigo}</b><small>{enSedes ? `${r.e.sede}, ` : ""}{r.e.estado} → {r.e.accion}</small></span></>
                ) : r.tipo === "proveedor" ? (
                  <><User {...ICONO} /><span className="t"><b>{r.p.nombre}</b><small>{enSedes ? `${r.p.sede}, sus` : "Sus"} contratos en el Panel de ventas</small></span></>
                ) : r.tipo === "contrato" ? (
                  <><FileText {...ICONO} /><span className="t"><b>{r.c.proveedor} en la {r.c.nombre}</b><small>{r.c.sede}, {r.c.etapa}, hasta el {fechaLarga(r.c.hasta)}</small></span></>
                ) : r.tipo === "atajo" ? (
                  <><ChevronRight {...ICONO} /><span className="t"><b>{r.x.texto}</b><small>{r.x.detalle}</small></span></>
                ) : (
                  <><BookOpen {...ICONO} /><span className="t"><b>{r.t.termino}</b>{abierto === r.t.termino ? <small className="def">{r.t.definicion}</small> : <small>Enter para leer la definición</small>}</span></>
                )}
                {activo && <CornerDownLeft {...ICONO} className="enter" />}
              </li>,
            ];
          })}
          {q.trim() && resultados.length === 0 && <li className="buscador-nada">No encontré nada con «{q.trim()}».</li>}
        </ul>
        <footer className="buscador-pie">
          <span>↑ ↓ moverse · Enter abrir · Esc cerrar</span>
          <button type="button" className="buscador-mapa" onClick={() => { setMapa((v) => !v); setQ(""); campo.current?.focus(); }} aria-pressed={mapa}>
            {mapa ? "Ocultar el mapa" : "Ver el mapa de todas las funciones"}
          </button>
        </footer>
      </div>
    </div>
  );
}
