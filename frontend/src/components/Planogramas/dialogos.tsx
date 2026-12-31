import { useMemo, useState } from "react";
import type { CaraDelPlanograma, ColorDeDestino, DestinoOut, TipoDeDestino } from "../../api/planogramas";
import { Dialogo } from "../PanelDeVentas/comunes";
import { fecha } from "../PanelDeVentas/ventas";
import { textoDelTipo } from "../../utils/planograma";

/**
 * Los diálogos de la página de una cara (etapa F9, MAPA §4.1a, §4.1b y §4.1c):
 * «Agregar productos a la cara» (con «Del ERP» y «Escribir a mano»),
 * «Historial de la …» y «Retirar el planograma publicado».
 */

/** Lo que se escribe a mano (§4.1a, ronda 12): nombre, qué es y su color. */
export interface ProductoAMano { nombre: string; tipo: TipoDeDestino; color: ColorDeDestino; codigo: string }

const QUE_ES: { tipo: TipoDeDestino; texto: string }[] = [
  { tipo: "marca_propia", texto: "Marca propia" },
  { tipo: "promocion", texto: "Promoción" },
  { tipo: "categoria", texto: "Categoría" },
  { tipo: "producto", texto: "Producto" },
  { tipo: "otro", texto: "Grupo" },
];
const COLORES: { c: ColorDeDestino; texto: string }[] = [
  { c: "d1", texto: "Violeta" }, { c: "d2", texto: "Cian" }, { c: "d3", texto: "Fucsia" }, { c: "d4", texto: "Pervinca" },
];

export function AgregarProductos({ nombreDeLaCara, biblioteca, yaEnLaCara, onCerrar, onAgregar }: {
  nombreDeLaCara: string;
  /** Los productos de la sede (los que trae el ERP llevan su código). */
  biblioteca: DestinoOut[];
  yaEnLaCara: ReadonlySet<number>;
  onCerrar: () => void;
  onAgregar: (ids: number[], aMano: ProductoAMano | null) => Promise<void>;
}) {
  const [pestana, setPestana] = useState<"erp" | "mano">("erp");
  const [q, setQ] = useState("");
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [mano, setMano] = useState<ProductoAMano>({ nombre: "", tipo: "marca_propia", color: "d1", codigo: "" });
  const [enviando, setEnviando] = useState(false);
  const lista = useMemo(() => {
    const t = q.trim().toLocaleLowerCase("es");
    return biblioteca
      .filter((d) => !yaEnLaCara.has(d.id))
      .filter((d) => !t || d.nombre.toLocaleLowerCase("es").includes(t) || (d.codigo_externo ?? "").toLocaleLowerCase("es").includes(t))
      .sort((a, b) => Number(!a.codigo_externo) - Number(!b.codigo_externo) || a.nombre.localeCompare(b.nombre, "es"));
  }, [biblioteca, yaEnLaCara, q]);
  const puede = pestana === "erp" ? marcados.size > 0 : mano.nombre.trim().length > 0;
  const alternar = (id: number) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setPestana((p) => (p === "erp" ? "mano" : "erp")); }
  };
  return (
    <Dialogo titulo={`Agregar productos a ${nombreDeLaCara}`} onCerrar={onCerrar} data="agregar-productos"
      pie={<>
        <button type="button" className="pv-btn" onClick={onCerrar}>Cancelar</button>
        <span className="pv-empuja" />
        <button type="button" className="pv-btn pv-btn-pri" disabled={!puede || enviando} data-agregar-a-la-cara
          onClick={async () => {
            setEnviando(true);
            try { await onAgregar(pestana === "erp" ? [...marcados] : [], pestana === "mano" ? { ...mano, nombre: mano.nombre.trim(), codigo: mano.codigo.trim() } : null); }
            finally { setEnviando(false); }
          }}>Agregar a la cara</button>
      </>}>
      <div className="pv-pila">
        <div className="pg-pestanas" role="tablist" aria-label="De dónde sale el producto" onKeyDown={teclas}>
          <button type="button" role="tab" aria-selected={pestana === "erp"} tabIndex={pestana === "erp" ? 0 : -1} onClick={() => setPestana("erp")} data-pestana="erp">Del ERP</button>
          <button type="button" role="tab" aria-selected={pestana === "mano"} tabIndex={pestana === "mano" ? 0 : -1} onClick={() => setPestana("mano")} data-pestana="mano">Escribir a mano</button>
        </div>
        {pestana === "erp" ? (
          <div className="pv-pila-2" role="tabpanel">
            <label className="pv-campo">
              <span>Buscar en los productos de la sede</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o código del ERP" />
            </label>
            {lista.length === 0 ? (
              <p className="pv-chico pv-c2">{biblioteca.length === 0 ? "La sede todavía no tiene productos: escríbelo a mano." : "Ninguno con lo que escribiste."}</p>
            ) : (
              <ul className="pg-casillas" aria-label="Productos">
                {lista.map((d) => (
                  <li key={d.id}>
                    <label className="pv-casilla">
                      <input type="checkbox" checked={marcados.has(d.id)} onChange={() => alternar(d.id)} />
                      <span className="crece">{d.nombre}</span>
                      <span className="pv-rotulo pv-c2">{d.codigo_externo ? `ERP ${d.codigo_externo}` : textoDelTipo(d.tipo)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <p className="pv-rotulo pv-c2">El ERP manda las ventas por código, no los nombres: aquí salen los productos que ya están en la sede. Uno nuevo se escribe a mano, con su código del ERP.</p>
          </div>
        ) : (
          <div className="pv-pila-2" role="tabpanel">
            <label className="pv-campo"><span>Nombre</span>
              <input value={mano.nombre} maxLength={80} onChange={(e) => setMano({ ...mano, nombre: e.target.value })} placeholder="Marca propia (ejemplo)" name="nombre" /></label>
            <label className="pv-campo"><span>Qué es</span>
              <select value={mano.tipo} onChange={(e) => setMano({ ...mano, tipo: e.target.value as TipoDeDestino })} name="tipo">
                {QUE_ES.map((x) => <option key={x.tipo} value={x.tipo}>{x.texto}</option>)}
              </select></label>
            <fieldset className="pg-colores"><legend>Color en la guía</legend>
              {COLORES.map((x) => (
                <label key={x.c} className="pg-color">
                  <input type="radio" name="color" checked={mano.color === x.c} onChange={() => setMano({ ...mano, color: x.c })} />
                  <span className="pg-muestra" style={{ background: `rgb(var(--destino-${x.c.slice(1)}-rgb))` }} aria-hidden="true" />{x.texto}
                </label>
              ))}
            </fieldset>
            <label className="pv-campo"><span>Código del ERP (opcional)</span>
              <input value={mano.codigo} maxLength={60} onChange={(e) => setMano({ ...mano, codigo: e.target.value })} name="codigo" /></label>
            <p className="pv-rotulo pv-c2">Con su código, RECABRA cruza el producto con las ventas que manda tu ERP. Sin código, en la sugerencia se queda con lo que tiene.</p>
          </div>
        )}
      </div>
    </Dialogo>
  );
}

export function HistorialDeLaCara({ nombre, datos, onCerrar }: { nombre: string; datos: CaraDelPlanograma; onCerrar: () => void }) {
  const ESTADO: Record<string, string> = { vigente: "Rige", programada: "Va a regir", reemplazada: "Reemplazada", retirada: "Retirada" };
  const vs = [...datos.planograma.versiones].sort((a, b) => b.numero - a.numero);
  return (
    <Dialogo titulo={`Historial de ${nombre}`} onCerrar={onCerrar} data="historial-de-la-cara"
      pie={<><span className="pv-empuja" /><button type="button" className="pv-btn" onClick={onCerrar}>Cerrar</button></>}>
      {vs.length === 0 && !datos.planograma.borrador ? <p className="pv-chico pv-c2">Todavía no tiene versiones.</p> : (
        <ul className="pv-lineas">
          {datos.planograma.borrador && <li className="pv-linea"><b>Borrador</b><span className="pv-chico pv-c2">{datos.planograma.borrador.en ? `desde el ${fecha(datos.planograma.borrador.en)}` : ""}</span></li>}
          {vs.map((v) => (
            <li key={v.id} className="pv-linea" data-version={v.numero}>
              <b>Versión {v.numero}</b>
              <span className="pv-chico pv-c2">{ESTADO[v.estado] ?? v.estado}: desde el {fecha(v.rige_desde)}{v.hasta ? ` hasta el ${fecha(v.hasta)}` : ""}{v.publicada_en ? `, publicada el ${fecha(v.publicada_en)}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}

export function RetirarElPublicado({ nombre, numero, onCerrar, onRetirar }: { nombre: string; numero: number; onCerrar: () => void; onRetirar: () => Promise<void> }) {
  const [enviando, setEnviando] = useState(false);
  return (
    <Dialogo titulo="Retirar el planograma publicado" onCerrar={onCerrar} data="retirar-el-publicado"
      pie={<>
        <button type="button" className="pv-btn" onClick={onCerrar}>Dejarlo publicado</button>
        <span className="pv-empuja" />
        <button type="button" className="pv-btn pv-btn-pri" disabled={enviando} data-si-retirarlo
          onClick={async () => { setEnviando(true); try { await onRetirar(); } finally { setEnviando(false); } }}>Sí, retirarlo</button>
      </>}>
      <div className="pv-pila-2 pv-chico">
        <p>{nombre} queda «Sin planograma publicado» (hoy rige la versión {numero}).</p>
        <ul className="pg-puntos">
          <li>La guía de montaje de esa versión deja de mostrarse a quien monta.</li>
          <li>La versión no se borra: queda en «Historial» y se puede volver a publicar, como borrador.</li>
          <li>Si era lo único en uso de la sede, la sede deja de contarse en la próxima cuenta de cobro.</li>
        </ul>
        <p className="pv-c2">Se deshace durante 10 minutos.</p>
      </div>
    </Dialogo>
  );
}
