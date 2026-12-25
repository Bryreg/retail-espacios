import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Info, Loader2, UserRound } from "lucide-react";
import { describeError } from "../../api/client";
import { fichaDeLaVenta, type FichaDeLaVenta } from "../../api/fichaDelContrato";
import { firmarElApartado } from "../../api/panelDeVentas";
import { reservasDeEspacio } from "../../api/reservas";
import { armarLaFicha, listaY } from "./ficha";
import { fecha, masDias, pesos, plural, type LineaDelPanel } from "./ventas";
import "../VenderNuevo/vender-nuevo.css";
import "./panel-de-ventas.css";

/**
 * «Firmar contrato» de un apartado de varios muebles (etapa 5 C; ronda 15,
 * dibujo 11; MAPA §17): el paso «Cerrar» de la venta, con los muebles del
 * apartado. Se firman JUNTOS los del mismo proveedor (`POST /api/ventas/firmar`,
 * todo o nada). Firmar avisa por correo: no se deshace.
 *
 * Lo que se ve de cada mueble —fechas, marca, lo que suma al mes— es la MISMA
 * línea del Panel de ventas (`armarLaFicha`).
 */

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;
const PASOS = ["Qué y cuándo", "Para quién y a qué precio", "Mostrárselo", "Cerrar"];

export interface DatosDeFirmar {
  /** La clave del apartado: `r7`. */
  clave: string;
  sede: string;
  hoy: string;
  lineas: LineaDelPanel[];
  /** Quién recibe los avisos de montaje (sus correos); null mientras se pregunta. */
  quienMonta: string[] | null;
  /** El plano de la sede con esos muebles marcados (`${fixtureId}-${cara}`). */
  plano: (caras: string[]) => ReactNode;
  acciones: {
    /** Vuelve a donde se vino (el panel o la ficha), con el aviso. */
    volver: (aviso?: string) => void;
    abrirFicha: (clave: string) => void;
    /** Se firmó: se releen los contratos y las reservas de la sede. */
    recargar: () => void;
  };
}

export default function FirmarElApartado({ datos }: { datos: DatosDeFirmar }) {
  const { clave, sede, hoy, acciones } = datos;
  const quienMonta = datos.quienMonta && datos.quienMonta.length === 1 ? datos.quienMonta[0] : "quien monta";
  const [ficha, setFicha] = useState<FichaDeLaVenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [desde, setDesde] = useState<string | null>(null);
  const [firmando, setFirmando] = useState(false);
  const [rechazo, setRechazo] = useState("");
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let vivo = true;
    fichaDeLaVenta(clave).then((f) => { if (vivo) setFicha(f); })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer el apartado.")); });
    return () => { vivo = false; };
  }, [clave]);
  useEffect(() => { if (ficha) titulo.current?.focus(); }, [ficha]);

  /** Los muebles que se firman juntos: los apartados vivos del mismo proveedor de la venta. */
  const muebles = useMemo(() => {
    if (!ficha) return [];
    const cs = armarLaFicha(ficha.lineas, datos.lineas, hoy);
    const suyo = cs.find((c) => c.muebles.some((m) => m.clave === clave));
    return (suyo?.muebles ?? []).filter((m) => m.linea.apartado && m.linea.reservaId !== null);
  }, [ficha, datos.lineas, hoy, clave]);
  const ids = muebles.map((m) => m.linea.reservaId).join(",");
  // «Está apartado desde el …»: cuándo se apartó (la reserva lo guarda).
  useEffect(() => {
    if (!ids) return;
    let vivo = true;
    reservasDeEspacio(sede).then((rs) => {
      if (!vivo) return;
      const suyas = rs.filter((r) => ids.split(",").includes(String(r.id)) && r.creado_en).map((r) => String(r.creado_en));
      const primera = suyas.sort()[0];
      setDesde(primera ? new Date(Date.parse(primera) - 5 * 3_600_000).toISOString().slice(0, 10) : null);
    }).catch(() => { /* sin la fecha del apartado, no se dice */ });
    return () => { vivo = false; };
  }, [sede, ids]);

  // Esc vuelve, como «Atrás».
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !firmando) acciones.volver(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [acciones, firmando]);

  const cab = (
    <div className="vn-cab">
      <div className="vn-cab-izq">
        <h1 tabIndex={-1} ref={titulo}>Cerrar la venta</h1>
        <ol className="vn-pasos" aria-label="Pasos de la venta">
          {PASOS.map((t, i) => (
            <li key={t} className={i < 3 ? "vn-hecho" : undefined} aria-current={i === 3 ? "step" : undefined}>
              <span>{t}{i < 3 ? <span className="sr-only"> (hecho)</span> : null}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );

  if (error || (ficha && !muebles.length)) {
    return (
      <div className="vn" data-firmar-el-apartado={clave}>
        {cab}
        <section className="vn-tarjeta vn-contrato">
          <div className="vn-contrato-cuerpo">
            <p className="vn-frase"><b>{error ? "No se pudo abrir el apartado" : "Este apartado ya no está"}</b></p>
            <p className="vn-chico">{error ?? "Se firmó, se soltó o caducó. Queda en el historial del espacio."}</p>
          </div>
          <div className="vn-contrato-pie">
            <button type="button" className="vn-btn" onClick={() => acciones.volver()}><ArrowLeft {...ICONO} />Atrás</button>
          </div>
        </section>
      </div>
    );
  }
  if (!ficha) return <div className="vn" data-firmar-el-apartado={clave}>{cab}<p className="vn-chico" role="status">Abriendo el apartado…</p></div>;

  const proveedor = muebles[0].linea.proveedor;
  const total = muebles.reduce((a, m) => a + m.linea.alMes, 0);
  const caduca = muebles.map((m) => m.linea.caduca ?? "").filter(Boolean).sort()[0] ?? "";
  const nombres = muebles.map((m) => m.linea.nombre);
  const firmar = async () => {
    if (firmando) return;
    setFirmando(true); setRechazo("");
    try {
      const r = await firmarElApartado(muebles[0].linea.reservaId!);
      const a = r.avisos as { smtp_listo?: boolean; proveedor?: string[]; comercial?: string[]; montaje?: string[]; montaje_pendiente?: number[] } | null;
      const quien = ficha.sede_de_ejemplo ? "En la sede de ejemplo no salió ningún correo."
        : !a || !a.smtp_listo ? "No salió ningún correo: el envío no está configurado."
        : (() => {
          const q = [...(a.proveedor?.length ? [proveedor] : []), ...(a.comercial?.length ? ["comercial"] : []), ...(a.montaje?.length ? [quienMonta] : [])];
          return q.length ? `Les avisamos por correo a ${listaY(q)}.` : "No salió ningún correo.";
        })();
      acciones.recargar();
      acciones.volver(`Firmaste el contrato con ${proveedor}: ${plural(muebles.length, "mueble", "muebles")}. ${quien}`);
    } catch (e) {
      setRechazo(describeError(e, "No se pudo firmar. No se firmó nada."));
      setFirmando(false);
    }
  };

  return (
    <div className="vn" data-firmar-el-apartado={clave}>
      {cab}
      <div className="vn-contrato-dos">
        <section className="vn-tarjeta vn-contrato" aria-label="Cerrar la venta">
          <div className="vn-contrato-cuerpo">
            <p className="vn-frase">
              Vendes {plural(muebles.length, "mueble", "muebles")} en un contrato.{" "}
              <span className="vn-def" title="Más abajo está cada mueble con su proveedor, sus fechas y su valor."><Info size={14} aria-label="Mueble por mueble" /></span>
            </p>
            <p className="vn-chico" data-apartado-hasta>
              {desde ? `Está apartado desde el ${fecha(desde)}. ` : "Está apartado. "}Si no se firma, se libera solo el {fecha(masDias(caduca, 1))}.
            </p>
            {muebles.length > 1 && (
              <div className="vn-alerta" data-se-firman-juntos>
                <Info {...ICONO} />
                <div className="crece">
                  <b>Se firman juntos los {muebles.length} muebles del apartado:</b><br />
                  {listaY(nombres.map((n) => `la ${n}`))}. ¿Uno ya no va?{" "}
                  <button type="button" className="vn-enlace" onClick={() => acciones.abrirFicha(clave)} data-soltarlo-desde-la-ficha>Suéltalo antes desde la ficha</button>.
                </div>
              </div>
            )}
            <div>
              <h2 className="vn-chico vn-semi">Qué pasa al cerrar</h2>
              <ul className="vn-puntos vn-chico">
                <li>Queda en el plano y entra al Panel de ventas.</li>
                <li>A {quienMonta} le llega un armado por mueble, cada uno en su fecha.</li>
                <li>Si pusiste el correo, el proveedor recibe el resumen.</li>
              </ul>
            </div>
            <section aria-labelledby="fa-firma-tit" className="vn-firma">
              <h2 id="fa-firma-tit" className="vn-semi">El contrato, mueble por mueble</h2>
              <div className="vn-grupo">
                <div className="vn-grupo-cab">
                  <span><b>{proveedor}</b> firma {plural(muebles.length, "mueble", "muebles")}</span>
                  <span>{pesos(total)} al mes</span>
                </div>
                <ul>
                  {muebles.map((m) => (
                    <li key={m.clave} className="vn-fm" data-mueble-del-apartado={m.clave}>
                      <div className="vn-fm-fila sin-lapiz">
                        <span className="vn-fm-cod">{m.linea.nombre}</span>
                        <span className="vn-fm-fechas">{fecha(m.linea.desde)} – {fecha(m.linea.hasta)}</span>
                        <span className="vn-fm-prov">{m.linea.marca || <span className="vn-c2">sin marca</span>}</span>
                        <span className="vn-fm-valor vn-num">{pesos(m.linea.alMes)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="vn-nota-firma"><UserRound {...ICONO} /><span>Firmar le avisa por correo al proveedor y a quien monta: <b>no se deshace</b>.</span></p>
            </section>
            {rechazo && <div className="vn-alerta vn-alerta-error" role="alert"><Info {...ICONO} /><div className="crece">{rechazo}</div></div>}
          </div>
          <div className="vn-contrato-pie">
            <div className="vn-total arriba" style={{ flexBasis: "100%", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span className="vn-chico">Contrato completo</span>
              <b className="vn-num" style={{ fontSize: 16 }}>{pesos(total)} al mes</b>
            </div>
            <button type="button" className="vn-btn" onClick={() => acciones.volver()} disabled={firmando}><ArrowLeft {...ICONO} />Atrás</button>
            <button type="button" className="vn-btn vn-btn-fantasma" onClick={() => acciones.volver()} disabled={firmando}>Cancelar</button>
            <span className="vn-empuja" />
            <button type="button" className="vn-btn vn-btn-pri" onClick={() => void firmar()} disabled={firmando} data-firmar-el-apartado-ok>
              {firmando ? <><Loader2 {...ICONO} className="vn-gira" />Firmando…</> : "Firmar contrato"}
            </button>
          </div>
        </section>
        <aside className="vn-tarjeta vn-mini" aria-labelledby="fa-mini-tit">
          <h2 id="fa-mini-tit" className="vn-chico vn-semi">Dónde quedan</h2>
          <div className="vn-mini-plano" aria-hidden="true" ref={(el) => el?.setAttribute("inert", "")}>
            {datos.plano(muebles.map((m) => `${m.linea.fixtureId}-${m.linea.cara}`).filter((x) => !x.startsWith("null")))}
          </div>
          <p className="vn-chico">{plural(muebles.length, "mueble", "muebles")}: {nombres.join(", ")}</p>
        </aside>
      </div>
    </div>
  );
}
