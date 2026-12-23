/**
 * El paso 1 del Vender nuevo, que es también la pantalla de Vender: primero
 * las fechas (una franja a todo el ancho), después los tipos como filtros
 * sobre el plano, los códigos como casillas y, a la derecha, «Tu venta», con
 * la suma al mes y «Continuar» (Ctrl Enter) siempre a la vista. Debajo del
 * plano, lo que no decide: cuándo se libera cada espacio, lo libre solo una
 * parte de las fechas y, plegado, lo vendido o apartado.
 */
import { useMemo, useState } from "react";
import { BadgeCheck, CalendarRange, Check, ChevronRight, CircleAlert, Info, Map as MapIcon, X } from "lucide-react";
import type { DatosDeVenderNuevo, EspacioLibre } from "./tipos";
import type { Motor } from "./motores";
import { BotonPresentar, CabeceraDeLaVenta, type Paso } from "./VenderNuevo";
import { alMes, choqueDe, conPrecio, conY, dia, meses, plata, plural, quitarLinea } from "./util";
import { useFixtureStore } from "../../store/fixtureStore";
import { toISODate, upcomingSeasons } from "../../types/seasons";
import { meses as cuantosMeses, sumarDias, sumarMeses } from "../../utils/meses";
import { codigoVisibleDe, divisionDe } from "../../utils/partes";
import { isDoubleGondola } from "../../types/fixtures";
import { hoyEnColombia } from "../../utils/canon";
import { CampoFecha } from "./CampoFecha";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export function PasoQueYCuando({
  datos, motores, presentar, onPresentar, desde, hasta, onFechas, titulo, onContinuar, onIrAPaso, onElegirDesde,
}: {
  /** «Desde el 30 dic 2026»: ese mueble, con sus fechas propias. */
  onElegirDesde: (fixtureId: string, face: "A" | "B", desde: string) => void;
  datos: DatosDeVenderNuevo;
  motores: Motor[];
  presentar: boolean;
  onPresentar: (on: boolean) => void;
  desde: string;
  hasta: string;
  onFechas: (desde: string, hasta: string) => void;
  titulo: React.RefObject<HTMLHeadingElement>;
  onContinuar: () => void;
  onIrAPaso: (p: Paso) => void;
}) {
  const k = datos.contrato;
  const [vista, setVista] = useState<"plano" | "linea">("plano");
  const [verPlano, setVerPlano] = useState(false);
  const lineas = motores.flatMap((m) => m.c.lineas.map((l) => ({ l, c: m.c })));
  const elegidas = new Set(k.claves);

  // ── Los tipos: «Todos N · Góndola N …» y los códigos del elegido ───────
  const tipo = datos.tipos.find((t) => t.cat === datos.tipoFijado) ?? null;
  const enLaVenta = (cat: string): EspacioLibre[] => {
    const t = datos.tipos.find((x) => x.cat === cat);
    if (!t) return [];
    const vistos = new Set<string>();
    return k.espacios.flatMap((e) => {
      const clave = `${e.fixture.id}-${e.face}`;
      if (vistos.has(clave) || !t.claves.includes(clave) || t.libres.some((x) => x.clave === clave)) return [];
      if (t.parciales.some((x) => x.clave === clave)) return [];
      vistos.add(clave);
      return [{ clave, fixture: e.fixture, face: e.face, codigo: codigoVisibleDe(e.fixture.code, e.face, isDoubleGondola(e.fixture), null) }];
    });
  };
  const libresDe = (cat: string) => {
    const t = datos.tipos.find((x) => x.cat === cat);
    return t ? [...t.libres, ...enLaVenta(cat)] : [];
  };
  const totalLibres = datos.tipos.reduce((n, t) => n + libresDe(t.cat).length, 0);
  const codigos = tipo ? libresDe(tipo.cat).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true })) : [];

  // ── Lo de debajo del plano ───────────────────────────────────────────────
  const parciales = datos.tipos.flatMap((t) => t.parciales);
  const porFechas = parciales.filter((p) => !p.porPartes && !p.porParticipacion);
  const enParte = parciales.filter((p) => p.porPartes || p.porParticipacion);
  const tomados = datos.tomados;

  // ── Tu venta ─────────────────────────────────────────────────────────────
  const suma = lineas.reduce((t, { l, c }) => t + (conPrecio(l) ? alMes(l, c) : 0), 0);
  const nMuebles = new Set(lineas.map(({ l }) => `${l.fixture.id}-${l.face}`)).size;
  // Lo último que se tocó y no se puede vender en estas fechas: se dice arriba.
  const ultima = lineas[lineas.length - 1] ?? null;
  const ultimaChoca = ultima && !presentar ? choqueDe(ultima.l) : null;

  /** «Vender lo libre» de una cara vendida en parte: por sus partes (la
   *  nevera, por puertas) o por su porcentaje, nunca entera. */
  const elegirParcial = (p: { fixture: EspacioLibre["fixture"]; face: "A" | "B" }) => {
    if (elegidas.has(`${p.fixture.id}-${p.face}`)) return;
    k.onCambiarCara(p.fixture.id, p.face);
    const d = divisionDe(p.fixture);
    if (d && d.clase !== "participacion" && k.onVenderAsi) void k.onVenderAsi(p.fixture.id, p.face, d.clase, null);
  };

  return (
    <>
      <CabeceraDeLaVenta
        paso={1}
        titulo="Vender un espacio"
        refTitulo={titulo}
        enlaces={false}
        onIrAPaso={onIrAPaso}
        presentar={presentar}
        acciones={<>
          {!presentar && (
            <button type="button" className="vn-btn" aria-pressed={vista === "linea"} onClick={() => setVista((v) => (v === "linea" ? "plano" : "linea"))}>
              {vista === "linea" ? <MapIcon {...ICONO} /> : <CalendarRange {...ICONO} />}
              {vista === "linea" ? "Ver el plano" : "Línea de tiempo"}
            </button>
          )}
          <BotonPresentar presentar={presentar} onPresentar={onPresentar} />
        </>}
      />
      <FranjaDeFechas desde={desde} hasta={hasta} onFechas={onFechas} />

      <div className="vn-uno">
        <section className="vn-tarjeta vn-plano" aria-label="Elegir los muebles">
          <div className="vn-plano-herr">
            <div className="vn-chips" role="group" aria-label="Tipo de mueble">
              <button type="button" className="vn-chip" aria-pressed={!tipo} onClick={() => datos.setTipoFijado(null)}>
                Todos <span className="n">{totalLibres}</span>
              </button>
              {datos.tipos.filter((t) => t.claves.length || libresDe(t.cat).length).map((t) => (
                <button key={t.cat} type="button" className="vn-chip" aria-pressed={tipo?.cat === t.cat}
                  onClick={() => datos.setTipoFijado(tipo?.cat === t.cat ? null : t.cat)}>
                  {t.nombre} <span className="n">{libresDe(t.cat).length}</span>
                </button>
              ))}
            </div>
            {!presentar && (
              <button type="button" className="vn-conmutador" role="switch" aria-checked={datos.soloLibre}
                onClick={() => datos.setSoloLibre(!datos.soloLibre)}>
                <i aria-hidden="true" />Solo lo libre
              </button>
            )}
          </div>
          {ultimaChoca && ultima && (
            <div className="vn-alerta" role="status">
              <CircleAlert {...ICONO} />
              <div className="crece">
                <b>{ultima.l.visible}: no está libre en tus fechas.</b> {ultimaChoca}{" "}
                <button type="button" className="vn-enlace" onClick={() => k.onVerFicha(ultima.l.fixture.id, ultima.l.face)}>Ver la ficha del espacio</button>
                {" · "}
                <button type="button" className="vn-enlace" onClick={() => quitarLinea(ultima.l, ultima.c)}>Quitarlo de tu venta</button>
              </div>
            </div>
          )}
          {tipo ? (
            codigos.length ? (
              <div className="vn-codigos-tipo">
                <p className="vn-chico">
                  {tipo.nombre}: {plural(codigos.length, "libre", "libres")} en tus fechas
                  {tipo.tarifa !== null ? `, ${plata(tipo.tarifa)} al mes cada uno` : ""}.
                </p>
                <ul className="vn-codigos">
                  {codigos.map((e) => {
                    const sel = elegidas.has(e.clave);
                    return (
                      <li key={e.clave}>
                        <button type="button" className="vn-codigo" aria-pressed={sel}
                          onClick={() => k.onCambiarCara(e.fixture.id, e.face)}
                          onMouseEnter={() => k.onResaltar([e.clave])} onMouseLeave={() => k.onResaltar(null)}>
                          <span className="vn-codigo-caja" aria-hidden="true">{sel ? <Check size={16} strokeWidth={2} /> : null}</span>
                          <span><b>{e.codigo}</b><span className="vn-chico">{e.fixture.label || e.fixture.code}</span></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="vn-codigos-tipo vn-chico">Ningún {tipo.nombre.toLowerCase()} libre en tus fechas. Debajo del plano ves cuándo se liberan.</p>
            )
          ) : (
            <p className="vn-codigos-tipo vn-chico">Elige un tipo, o toca un mueble libre en el plano.</p>
          )}
          <button type="button" className="vn-btn vn-btn-chico vn-solo-movil vn-ver-plano" aria-expanded={verPlano}
            onClick={() => setVerPlano((v) => !v)}>
            <MapIcon {...ICONO} />{verPlano ? "Ocultar el plano" : "Ver el plano"}
          </button>
          <div className={`vn-plano-caja${verPlano ? " abierto" : ""}`}>
            {vista === "linea" && !presentar ? datos.linea : datos.plano({ presentar })}
          </div>
          <div className={`vn-plano-pie${verPlano ? " abierto" : ""}`}>
            {/* La clave del dibujo (ronda 14). Presentando, sólo lo que se ofrece. */}
            <ul className="vn-clave" aria-label="Clave del plano">
              <li><i data-estado="libre" aria-hidden="true" />Libre</li>
              <li><i data-estado="fechas" aria-hidden="true" />Libre solo una parte</li>
              {!presentar && <li><i data-estado="vendido" aria-hidden="true" />Vendido</li>}
              {!presentar && <li><i data-estado="apartado" aria-hidden="true" />Apartado</li>}
              {!presentar && <li><i data-estado="parte" aria-hidden="true" />Vendido en parte</li>}
              <li><i data-estado="elegido" aria-hidden="true" />Elegido</li>
            </ul>
          </div>
        </section>

        <section className="vn-tarjeta vn-tu-venta" aria-labelledby="vn-tu-venta-tit">
          <div className="vn-tarjeta-cab">
            <h2 id="vn-tu-venta-tit">Tu venta</h2>
            <span className="vn-chico" aria-live="polite">{nMuebles ? plural(nMuebles, "mueble", "muebles") : "vacía"}</span>
          </div>
          <div className="vn-tu-venta-cuerpo">
            {lineas.length ? (
              <>
                <ul className="vn-tv-lista">
                  {lineas.map(({ l, c }) => {
                    const choque = choqueDe(l);
                    return (
                      <li key={`${c.sede}|${l.clave}`} className={choque ? "choca" : undefined}
                        onMouseEnter={() => k.onResaltar([`${l.fixture.id}-${l.face}`])} onMouseLeave={() => k.onResaltar(null)}>
                        <div className="crece">
                          <b>{l.visible}{l.tipo === "pc" && l.pb > 0 ? ` · ${(l.pb / 100).toLocaleString("es-CO")} %` : ""}</b>
                          <span className="vn-chico">{[`${l.fixture.label || l.nombre}${l.doble ? ` · lado ${l.face}` : ""}`, l.textoParte].filter(Boolean).join(" · ")}</span>
                          {choque && <span className="vn-chico vn-txt-error"><CircleAlert size={12} aria-hidden /> {choque}</span>}
                        </div>
                        <span className="vn-num">{conPrecio(l) ? plata(alMes(l, c)) : "—"}</span>
                        <button type="button" className="vn-quitar" aria-label={`Quitar ${l.visible} de tu venta`} onClick={() => quitarLinea(l, c)}>
                          <X {...ICONO} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="vn-chico">
                  Del {dia(desde)} al {dia(hasta)}, con la tarifa{presentar ? "" : ". El precio se ajusta en el paso 2"}.
                </p>
              </>
            ) : (
              <p className="vn-chico">Todavía no elegiste ningún mueble. Puedes elegir varios, de distintos tipos, para un mismo contrato.</p>
            )}
          </div>
          <div className="vn-tu-venta-pie">
            <p className="vn-total">
              <span>Suma al mes</span>
              <b className="vn-num">{plata(suma)}</b>
              {lineas.length > 0 && !presentar && <span className="vn-atajo">Atajo: Ctrl Enter</span>}
            </p>
            {presentar ? (
              <button type="button" className="vn-btn" onClick={() => onPresentar(false)}>Salir de presentar</button>
            ) : (
              <button type="button" className="vn-btn vn-btn-pri" data-vn-siguiente aria-keyshortcuts="Control+Enter"
                aria-disabled={lineas.length ? undefined : "true"}
                title={lineas.length ? undefined : "Elige al menos un mueble libre."}
                onClick={() => { if (lineas.length) onContinuar(); }}>
                Continuar{nMuebles > 1 ? ` (${nMuebles})` : ""}
              </button>
            )}
          </div>
        </section>

        <section className="vn-tarjeta vn-abajo" aria-label="Cuándo se libera y lo demás de tus fechas">
          <div className="vn-escalera">
            <div className="vn-escalera-cab">
              <h2>Cuándo se libera cada espacio</h2>
              <span className="vn-chico">{datos.lectura}</span>
            </div>
            {datos.escalera}
          </div>
          {porFechas.length > 0 && (
            <div className="vn-grupo">
              <div className="vn-grupo-cab">
                <span>Libres solo una parte de tus fechas{" "}
                  <span className="vn-def" title="Libre una parte de las fechas que elegiste: se puede vender desde que se libera, o hasta que empieza lo ya firmado.">
                    <Info size={14} aria-label="Qué es" /></span>
                </span>
                <span>{porFechas.length}</span>
              </div>
              {porFechas.map((p) => {
                const libreDesde = p.desde && p.desde > desde ? p.desde : null;
                return (
                  <div key={p.clave} className="vn-grupo-fila">
                    <span className="crece">{p.codigo} · {p.fixture.label || p.fixture.code}<br />
                      <span className="vn-chico">{libreDesde ? `libre desde el ${dia(libreDesde)}` : p.hasta ? `libre hasta el ${dia(p.hasta)}` : "libre una parte de tus fechas"}</span>
                    </span>
                    {libreDesde ? (
                      <button type="button" className="vn-btn vn-btn-chico"
                        onClick={() => onElegirDesde(p.fixture.id, p.face, libreDesde)}>Desde el {dia(libreDesde)}</button>
                    ) : p.hasta ? (
                      <span className="vn-chico">ya firmado desde el {dia(sumarDias(p.hasta, 1))}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          {!presentar && (
            <details className="vn-plegado">
              <summary><ChevronRight {...ICONO} />Vendidos o apartados en tus fechas: {tomados.length + enParte.length}</summary>
              <div className="vn-plegado-cuerpo">
                <p className="vn-chico">No se eligen; cada uno dice cuándo se libera.</p>
                {enParte.map((p) => (
                  <div key={p.clave} className="vn-fila">
                    <span className="vn-insignia" data-estado="parte"><i aria-hidden="true" />Vendido en parte</span>
                    <span className="crece">{p.codigo} · {p.fixture.label || p.fixture.code}{p.porPartes ? ` · ${p.porPartes}` : ""}</span>
                    <button type="button" className="vn-enlace" onClick={() => elegirParcial(p)}>Vender lo libre</button>
                  </div>
                ))}
                {tomados.map((t) => (
                  <div key={t.clave} className="vn-fila">
                    <span className="vn-insignia" data-estado={t.apartado ? "apartado" : "vendido"}><i aria-hidden="true" />{t.apartado ? "Apartado" : "Vendido"}</span>
                    <span className="crece">{t.codigo} · {t.fixture.label || t.fixture.code}</span>
                    <span className="vn-chico">{t.libera ? `${t.apartado ? "si no firma, se libera el " : "se libera el "}${dia(t.libera)}` : ""}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      </div>
    </>
  );
}

/** «¿Para qué fechas?»: los atajos, el rango escrito y «Otras fechas». */
export function FranjaDeFechas({ desde, hasta, onFechas }: { desde: string; hasta: string; onFechas: (d: string, h: string) => void }) {
  const seasonWindows = useFixtureStore((s) => s.seasonWindows);
  const [otras, setOtras] = useState(false);
  const hoy = hoyEnColombia();
  const atajos = useMemo(() => {
    const base = hoy;
    const lista = [
      { texto: "1 mes", desde: base, hasta: sumarDias(sumarMeses(base, 1), -1) },
      { texto: "3 meses", desde: base, hasta: sumarDias(sumarMeses(base, 3), -1) },
      { texto: "6 meses", desde: base, hasta: sumarDias(sumarMeses(base, 6), -1) },
    ];
    const vistas = new Set<string>();
    for (const t of upcomingSeasons(new Date(), seasonWindows)) {
      if (vistas.has(t.label) || vistas.size >= 3) continue;
      vistas.add(t.label);
      lista.push({ texto: t.label, desde: toISODate(t.from) < hoy ? hoy : toISODate(t.from), hasta: toISODate(t.to) });
    }
    return lista;
  }, [hoy, seasonWindows]);
  const cubre = useMemo(() => {
    const d = new Date(`${desde}T00:00:00`), h = new Date(`${hasta}T00:00:00`);
    if (!(d <= h)) return [] as string[];
    return [...new Set(upcomingSeasons(d, seasonWindows).filter((t) => t.from <= h && t.to >= d).map((t) => t.label))];
  }, [desde, hasta, seasonWindows]);
  const n = desde <= hasta ? cuantosMeses(desde, hasta) : 0;
  return (
    <section className="vn-tarjeta vn-franja" aria-labelledby="vn-ff-tit">
      <h2 id="vn-ff-tit" className="vn-rot">¿Para qué fechas?</h2>
      <div className="vn-chips" role="group" aria-labelledby="vn-ff-tit">
        {atajos.map((a) => (
          <button key={a.texto} type="button" className="vn-chip vn-chip-redondo" aria-pressed={desde === a.desde && hasta === a.hasta}
            onClick={() => onFechas(a.desde, a.hasta)}>{a.texto}</button>
        ))}
      </div>
      <p className="vn-ff-rango">Del <b>{dia(desde)}</b> al <b>{dia(hasta)}</b>{n > 0 ? `, ${meses(n)}` : ""}</p>
      {cubre.length > 0 && (
        <p className="vn-ff-cubre vn-chico" data-cubre><BadgeCheck size={14} strokeWidth={1.75} aria-hidden /> Cubre {conY(cubre)}</p>
      )}
      <button type="button" className="vn-enlace" aria-expanded={otras} onClick={() => setOtras((x) => !x)}>
        {otras ? "Ocultar las fechas" : "Otras fechas"}
      </button>
      {otras && (
        <div className="vn-ff-otras">
          <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Desde</span>
            <CampoFecha etiqueta="Desde" valor={desde} onCambio={(d) => onFechas(d, d > hasta ? d : hasta)} />
          </div>
          <div className="vn-campo"><span className="vn-rot" aria-hidden="true">Hasta</span>
            <CampoFecha etiqueta="Hasta" valor={hasta} min={desde} onCambio={(h) => onFechas(desde, h)} />
          </div>
        </div>
      )}
    </section>
  );
}
