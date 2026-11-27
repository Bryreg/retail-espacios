import { useEffect, useRef, useState } from "react";
import { Check, Circle, LayoutGrid, Megaphone, Package, Plus, Search, Store } from "lucide-react";
import { describeError } from "../../api/client";
import { buscarProductos, miles, productoPorId, type ProductoDelErp } from "../../api/integracion";
import { useDisponible } from "../../store/integracionStore";
import "../Integracion/integracion.css";
import * as API from "../../api/planogramas";
import type { ColorDeDestino, DestinoOut, TipoDeDestino } from "../../api/planogramas";
import { pbDeTexto, pct } from "../../utils/participaciones";
import { COLORES_DE_DESTINO, TIPOS_DE_DESTINO, tonoDeDestino } from "../../utils/planograma";
import { BOTON, Dialogo } from "../Distribucion/LeyendaDeParticipaciones";
import { destinoEnPantalla, esDestinoEnPantalla } from "../../store/planogramaStore";

/**
 * «Agregar destino» (y «Cambiar» uno que ya está en la cara): nombre, qué es,
 * cuánto de la cara (cualquier número: 15, 17,5…), el color (sale solo, se
 * puede cambiar), cómo se monta (lo lee la mercaderista en su guía) y el código
 * en el sistema del supermercado (para unirlo después con su ERP). Arriba, los
 * destinos guardados de la sede para reusar con un toque.
 *
 * Con la integración con el ERP encendida y su catálogo recibido (2026-11-26,
 * dibujos 6a y 6b), un «Producto o grupo» se BUSCA en lo que mandó el ERP: al
 * elegirlo, el nombre y el ID quedan puestos y marcados («lo puso tu ERP»), y
 * siempre queda «¿No está? Escríbelo a mano». Sin catálogo, o apagada, el
 * formulario es exactamente el de antes.
 */

const ETIQUETA = "mb-1 block text-[10px] font-medium uppercase tracking-widest text-ink-3";
const CAMPO = "w-full rounded-lg border border-line bg-surface px-2.5 py-2 text-sm text-ink-1 placeholder:text-ink-3 focus:border-accent focus:outline-none";
const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const ICONO_DEL_TIPO: Record<TipoDeDestino, typeof Store> = {
  categoria: LayoutGrid, marca_propia: Store, producto: Package, promocion: Megaphone, otro: Circle,
};
const textoDePb = (pb: number) => pct(pb).replace(/\s*%$/, "");

export function IconoDelTipo({ tipo, size = 14 }: { tipo: TipoDeDestino; size?: number }) {
  const I = ICONO_DEL_TIPO[tipo] ?? Circle;
  return <I size={size} strokeWidth={1.75} aria-hidden />;
}

export default function FormularioDeDestino({ sede, libre, colorSugerido, biblioteca, enLaCara, cambiando, onListo, onCerrar, enPantalla = false }: {
  sede: string;
  /** Lo libre para planificar (el tope del %; al cambiar, más lo que ya tenía). */
  libre: number;
  colorSugerido: ColorDeDestino;
  biblioteca: readonly DestinoOut[];
  /** Los destinos que ya están en la cara (no se ofrecen dos veces). */
  enLaCara: ReadonlySet<number>;
  /** Cambiar uno que ya está: su destino y su %. */
  cambiando?: { destino: DestinoOut; pb: number } | null;
  onListo: (d: DestinoOut, pb: number) => void;
  onCerrar: () => void;
  /** Plan gratis (2026-11-26): el destino nuevo vive en pantalla, sin pasar
   *  por el servidor; se sube al guardar, ya con el plan activo. Cambiar uno
   *  guardado sí va al servidor (y contesta el 402 del plan). */
  enPantalla?: boolean;
}) {
  const d0 = cambiando?.destino ?? null;
  const [nombre, setNombre] = useState(d0?.nombre ?? "");
  const [tipo, setTipo] = useState<TipoDeDestino>(d0?.tipo ?? "categoria");
  const [color, setColor] = useState<ColorDeDestino>(d0?.color ?? colorSugerido);
  const [texto, setTexto] = useState(cambiando ? textoDePb(cambiando.pb) : "");
  const [como, setComo] = useState(d0?.como_se_monta ?? "");
  const [codigo, setCodigo] = useState(d0?.codigo_externo ?? "");
  const [guardar, setGuardar] = useState(d0?.en_la_sede ?? true);
  const [elegido, setElegido] = useState<DestinoOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, setHaciendo] = useState(false);

  // El producto del ERP (sólo con catálogo recibido).
  const disponible = useDisponible();
  const hayCatalogo = !!disponible && disponible.catalogo > 0;
  const [delErp, setDelErp] = useState<ProductoDelErp | null>(null);
  const [aMano, setAMano] = useState(false);
  const modoErp = hayCatalogo && tipo === "producto" && !aMano;
  // Uno ya guardado con el ID de un producto del ERP y su mismo nombre: lo puso el ERP.
  useEffect(() => {
    if (!hayCatalogo || !d0 || d0.tipo !== "producto" || !d0.codigo_externo) return;
    let vivo = true;
    productoPorId(d0.codigo_externo)
      .then((p) => { if (vivo && p && p.nombre === d0.nombre) setDelErp(p); else if (vivo) setAMano(true); })
      .catch(() => { if (vivo) setAMano(true); });
    return () => { vivo = false; };
  }, [hayCatalogo, d0]);
  const elegirDelErp = (p: ProductoDelErp) => {
    setDelErp(p); setNombre(p.nombre); setCodigo(p.id_externo); setElegido(null); setError(null);
  };
  const cambiarDelErp = () => { setDelErp(null); setNombre(""); setCodigo(""); };
  const nombreRef = useRef<HTMLInputElement>(null);
  const escribirAMano = () => {
    setAMano(true); setDelErp(null);
    setTimeout(() => nombreRef.current?.focus(), 0);
  };

  const tope = libre + (cambiando?.pb ?? 0);
  const pb = pbDeTexto(texto);
  const ofrecidos = biblioteca.filter((d) => !enLaCara.has(d.id) || d.id === d0?.id);
  const usar = (d: DestinoOut) => {
    setElegido(d); setNombre(d.nombre); setTipo(d.tipo); setColor(d.color); setComo(d.como_se_monta ?? ""); setCodigo(d.codigo_externo ?? "");
    setGuardar(true);
    // Uno guardado de la sede se usa tal cual: no se busca en el ERP.
    setAMano(true); setDelErp(null);
  };
  const problema = modoErp && !delErp ? "Elige el producto de tu ERP o escríbelo a mano."
    : !nombre.trim() ? "Ponle un nombre."
    : pb === null ? "Escribe cuánto de la cara: un número entre 0,01 y 100."
    : pb > tope ? `Queda ${pct(tope)} para planificar: no entra ${pct(pb)}.`
    : null;

  async function listo() {
    if (problema || pb === null || haciendo) { setError(problema); return; }
    setHaciendo(true);
    setError(null);
    try {
      const base = elegido ?? d0;
      const campos = { nombre: nombre.trim(), tipo, color, como_se_monta: como.trim() || null, codigo_externo: codigo.trim() || null, en_la_sede: guardar };
      const cambio = base && (base.nombre !== campos.nombre || base.tipo !== tipo || base.color !== color
        || (base.como_se_monta ?? null) !== campos.como_se_monta || (base.codigo_externo ?? null) !== campos.codigo_externo
        || !!base.en_la_sede !== guardar);
      const d = !base ? (enPantalla ? destinoEnPantalla({ sede, ...campos }) : await API.crearDestino({ sede, ...campos }))
        : cambio ? (esDestinoEnPantalla(base.id) ? { ...base, ...campos } : await API.cambiarDestino(base.id, campos)) : base;
      onListo(d, pb);
    } catch (e) {
      setError(describeError(e, "No se pudo guardar el destino."));
    } finally {
      setHaciendo(false);
    }
  }

  return (
    <Dialogo titulo={cambiando ? `Cambiar ${d0?.nombre ?? "el destino"}` : "Agregar destino"} onCerrar={onCerrar} ancho="max-w-lg" cerrarAfuera={false}>
      <div className="flex flex-col gap-4" data-formulario-de-destino>
        {!cambiando && ofrecidos.length > 0 && (
          <div>
            <span className={ETIQUETA}>Guardados en {sede}</span>
            <div className="flex flex-wrap gap-1.5" data-biblioteca>
              {ofrecidos.map((d) => (
                <button key={d.id} type="button" onClick={() => usar(d)} aria-pressed={elegido?.id === d.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs ${elegido?.id === d.id ? "border-ink-1 font-semibold text-ink-1" : "border-line text-ink-2 hover:text-ink-1"}`}>
                  <span aria-hidden className="inline-block h-3 w-3 rounded-sm border" style={{ background: tonoDeDestino(d.color), borderColor: tonoDeDestino(d.color) }} />
                  {d.nombre}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-ink-3">O uno nuevo, abajo.</p>
          </div>
        )}

        {!modoErp && (
          <div>
            <label className={ETIQUETA} htmlFor="destino-nombre">Nombre</label>
            <input id="destino-nombre" ref={nombreRef} className={CAMPO} value={nombre} maxLength={120} placeholder="Lácteos, Marca propia, Halloween…"
              onChange={(e) => { setNombre(e.target.value); setElegido(null); }} autoFocus={!cambiando} />
            {hayCatalogo && tipo === "producto" && aMano && !elegido && (
              <p className="mt-1 text-[11px] text-ink-3">
                Escrito a mano. <button type="button" className="int-enlace" onClick={() => { setAMano(false); setNombre(""); setCodigo(""); }}>Buscarlo en tu ERP</button>
              </p>
            )}
          </div>
        )}

        <div>
          <span className={ETIQUETA}>Qué es</span>
          <div role="radiogroup" aria-label="Qué es" className="flex flex-wrap gap-1.5">
            {TIPOS_DE_DESTINO.map((t) => (
              <button key={t.tipo} type="button" role="radio" aria-checked={tipo === t.tipo} onClick={() => setTipo(t.tipo)} data-tipo={t.tipo}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs ${tipo === t.tipo ? "border-ink-1 bg-ink-1 font-semibold text-surface" : "border-line text-ink-2 hover:text-ink-1"}`}>
                <IconoDelTipo tipo={t.tipo} />{t.texto}
              </button>
            ))}
          </div>
        </div>

        {modoErp && (delErp
          ? (
            <div data-producto-del-erp={delErp.id_externo}>
              <span className={ETIQUETA}>Producto <span className="normal-case tracking-normal">· de tu ERP</span></span>
              <div className="int-elegido">
                <Package size={16} strokeWidth={1.75} aria-hidden className="text-ink-3" />
                <span><b>{delErp.nombre}</b><small>ID {delErp.id_externo}{delErp.categoria ? ` · ${delErp.categoria}` : ""}</small></span>
                <button type="button" className="int-enlace" onClick={cambiarDelErp}>Cambiar</button>
              </div>
              <p className="mt-1 text-[11px] text-ink-3">Así se llama en tu ERP. En la cara y en la guía sale con este nombre.</p>
            </div>
          )
          : <BuscadorDelErp onElegir={elegirDelErp} onAMano={escribirAMano} total={disponible ? disponible.catalogo : 0} />)}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={ETIQUETA} htmlFor="destino-pct">Cuánto de la cara</label>
            <div className="flex items-baseline gap-1.5">
              <input id="destino-pct" className={`${CAMPO} font-mono`} inputMode="decimal" value={texto} placeholder="15"
                onChange={(e) => setTexto(e.target.value)} aria-describedby="destino-pct-ayuda" />
              <span className="text-sm font-semibold text-ink-3">%</span>
            </div>
            <p id="destino-pct-ayuda" className="mt-1 text-[11px] text-ink-3">Cualquier número: 15, 17,5… Queda {pct(tope)} para planificar.</p>
          </div>
          <div>
            <span className={ETIQUETA}>Color</span>
            <div role="radiogroup" aria-label="Color" className="flex h-[38px] items-center gap-2">
              {COLORES_DE_DESTINO.map((c, i) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Color ${i + 1}`} onClick={() => setColor(c)}
                  className="h-7 w-7 rounded-lg border-2"
                  style={{ background: `color-mix(in srgb, ${tonoDeDestino(c)} 28%, rgb(var(--surface-rgb)))`, borderColor: tonoDeDestino(c),
                    outline: color === c ? "2px solid rgb(var(--ink-1-rgb))" : undefined, outlineOffset: 2 }} />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-ink-3">Sale solo; se puede cambiar.</p>
          </div>
        </div>

        <div>
          <label className={ETIQUETA} htmlFor="destino-como">Cómo se monta <span className="normal-case tracking-normal">· opcional</span></label>
          <textarea id="destino-como" className={`${CAMPO} min-h-[64px] resize-y`} maxLength={2000} value={como}
            placeholder="Ej.: precio al frente, lo más vendido a la altura de los ojos." onChange={(e) => setComo(e.target.value)} />
          <p className="mt-1 text-[11px] text-ink-3">Lo lee quien monta, en su guía.</p>
        </div>

        {modoErp && delErp ? (
          <div>
            <label className={ETIQUETA} htmlFor="destino-codigo">ID de tu ERP <span className="normal-case tracking-normal">· lo puso tu ERP</span></label>
            <input id="destino-codigo" className={`${CAMPO} font-mono`} value={codigo} readOnly aria-readonly
              style={{ background: "var(--surface-2)" }} data-lo-puso-tu-erp />
            <p className="mt-1 text-[11px] text-ink-3">Con este número RECABRA cruza el producto con las ventas que manda tu ERP.</p>
          </div>
        ) : (
          <div>
            <label className={ETIQUETA} htmlFor="destino-codigo">Código en tu sistema <span className="normal-case tracking-normal">· opcional</span></label>
            <input id="destino-codigo" className={`${CAMPO} font-mono`} maxLength={120} value={codigo} placeholder="CAT-102"
              onChange={(e) => setCodigo(e.target.value)} />
            <p className="mt-1 text-[11px] text-ink-3">El que le da el sistema de inventario o de ventas del supermercado, para cruzar los datos más adelante.</p>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-ink-2">
          <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--ink-1-rgb))]" />
          Guardarlo en los destinos de {sede} para usarlo en otros muebles
        </label>

        {error && <p role="alert" className="text-xs" style={{ color: "rgb(var(--ocupado-txt-rgb))" }}>{error}</p>}

        <div data-pie-del-dialogo className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BOTON} onClick={onCerrar}>Cancelar</button>
          <button type="button" className="btn-principal inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
            onClick={() => void listo()} disabled={haciendo} data-agregar-a-la-cara>
            {cambiando ? <Check {...ICONO} /> : <Plus {...ICONO} />}
            {haciendo ? "Guardando…" : cambiando ? "Guardar el cambio" : "Agregar a la cara"}
          </button>
        </div>
      </div>
    </Dialogo>
  );
}

/** El buscador del catálogo del ERP: por nombre, ID o código de barras. */
function BuscadorDelErp({ onElegir, onAMano, total }: {
  onElegir: (p: ProductoDelErp) => void; onAMano: () => void; total: number;
}) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ total: number; productos: ProductoDelErp[] } | null>(null);
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    const termino = q.trim();
    if (termino.length < 2) { setRes(null); return; }
    let vivo = true;
    const t = setTimeout(() => {
      buscarProductos(termino)
        .then((r) => { if (vivo) { setRes(r); setFalla(false); } })
        .catch(() => { if (vivo) { setRes(null); setFalla(true); } });
    }, 220);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);
  return (
    <div data-buscador-del-erp>
      <label className={ETIQUETA} htmlFor="destino-buscar-erp">Producto <span className="normal-case tracking-normal">· de tu ERP</span></label>
      <div className="relative">
        <Search size={16} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input id="destino-buscar-erp" className={`${CAMPO} pl-8`} value={q} autoFocus autoComplete="off"
          placeholder="Busca en tu ERP por nombre, código o código de barras" onChange={(e) => setQ(e.target.value)} />
      </div>
      {res && (
        <div className="int-resultados" data-resultados-del-erp>
          {res.productos.length > 0 && (
            <ul aria-label="Productos de tu ERP">
              {res.productos.map((p) => (
                <li key={p.id_externo}>
                  <button type="button" onClick={() => onElegir(p)} data-producto={p.id_externo}>
                    <Package size={16} strokeWidth={1.75} aria-hidden className="text-ink-3" />
                    <span className="nombre">{p.nombre}{p.categoria && <small>{p.categoria}</small>}</span>
                    <span className="id">ID {p.id_externo}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="pie">
            {res.productos.length === 0 ? `Ninguno de los ${miles(total)} productos de tu ERP coincide`
              : `${miles(res.productos.length)} de ${miles(total)} productos de tu ERP${res.total > res.productos.length ? " (escribe más para ver el resto)" : ""}`}
            {" "}· ¿No está? <button type="button" className="int-enlace" onClick={onAMano}>Escríbelo a mano</button>
          </div>
        </div>
      )}
      {!res && (
        <p className="mt-1 text-[11px] text-ink-3">
          {falla ? "No se pudo buscar en tu ERP. " : `${miles(total)} productos de tu ERP. `}
          ¿No está? <button type="button" className="int-enlace" onClick={onAMano}>Escríbelo a mano</button>
        </p>
      )}
    </div>
  );
}
