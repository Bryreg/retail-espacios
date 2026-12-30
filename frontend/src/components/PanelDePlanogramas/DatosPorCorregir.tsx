import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, CircleCheck, Info, RotateCcw } from "lucide-react";
import { describeError } from "../../api/client";
import {
  deshacerLoCorregido, dejarlo, leerLoQueHayQueCorregir, quitarloDelBorrador, retirarElPlanograma,
  type CaraQueYaNoLleva, type CasoPorCorregir, type PorCorregir, type ProductoQueElErpYaNoTrae,
} from "../../api/panelDePlanogramas";
import { useArmazon } from "../../store/armazonStore";
import { Def } from "../PanelDeVentas/comunes";
import { plural } from "../PanelDeVentas/ventas";
import { nombreDeLaCara } from "./planogramas";

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Lo que dice el caso de una cara que ya no lleva planograma (ronda 16,
 *  dibujo 05; ronda 19, dibujo 5-C: «se desmarcó «Lleva planograma»»). */
const QUE_PASO: Record<CaraQueYaNoLleva["motivo"], string> = {
  sin_mueble: "se borró en Diseñar el plano",
  sin_cara_b: "ya no tiene cara B en Diseñar el plano",
  sin_superficie: "su tipo de mueble ya no lleva planograma",
  desmarcada: "se desmarcó «Lleva planograma» en Diseñar el plano",
};

export function textoDelCaso(c: CasoPorCorregir): { titulo: string; texto: string } {
  if (c.caso === "producto_del_erp") {
    const cuando = c.dias === null ? "" : c.dias <= 0 ? " hoy" : ` hace ${plural(c.dias, "día", "días")}`;
    return { titulo: "Producto que el ERP ya no trae", texto: `«${c.producto}», en ${nombreDeLaCara(c)}: el ERP dejó de mandarlo${cuando}.` };
  }
  return {
    titulo: "Planograma de una cara que ya no lleva planograma",
    texto: `${c.codigo}${c.tipo ? `, ${c.tipo}` : ""}: ${QUE_PASO[c.motivo]} y su planograma sigue publicado.`,
  };
}

interface Aviso { id: number; texto: string; deshacer?: () => Promise<void> }

/**
 * «Datos por corregir» del Panel de planogramas (MAPA §5.2; ronda 16, dibujos
 * 05 y 06): el producto que el ERP ya no trae (sólo con el ERP conectado; sin
 * él, una línea lo dice y lleva a conectarlo) y el planograma de una cara que
 * ya no está o que ya no lleva planograma (ronda 19: «Volver a marcarla»). Cada acción se deshace durante 10 minutos y queda en «Hecho hoy»
 * del panel. «← Panel de planogramas» o Esc vuelven al panel.
 */
export default function DatosPorCorregir({ sede, onVolver, onCambio }: { sede: string; onVolver: () => void; onCambio: () => void }) {
  const navigate = useNavigate();
  const [d, setD] = useState<PorCorregir | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [haciendo, setHaciendo] = useState<string | null>(null);
  const recargar = useCallback(() => { setVuelta((x) => x + 1); onCambio(); }, [onCambio]);
  useEffect(() => {
    let vivo = true;
    leerLoQueHayQueCorregir(sede).then((x) => { if (vivo) { setD(x); setError(null); } })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudo leer lo que hay que corregir.")); });
    return () => { vivo = false; };
  }, [sede, vuelta]);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Al entrar, el foco en el título de la página (el lector lo dice; nada se marca).
    tituloRef.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      onVolver();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onVolver]);

  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, deshacer?: () => Promise<void>) => {
    const id = ++n.current;
    setAvisos((a) => [...a.slice(-2), { id, texto, deshacer }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), deshacer ? 12_000 : 6_000);
  }, []);

  const hacer = async (c: CasoPorCorregir, que: "quitar" | "dejar" | "retirar") => {
    if (haciendo) return;
    setHaciendo(c.id);
    try {
      if (que === "retirar") {
        const x = c as CaraQueYaNoLleva;
        await retirarElPlanograma(sede, x);
        avisar(`Retiraste el planograma de ${x.codigo}: ya no rige.`, () => deshacerLoCorregido("retirar", sede, x.codigo_cara ?? ""));
      } else {
        const x = c as ProductoQueElErpYaNoTrae;
        if (que === "quitar") {
          await quitarloDelBorrador(sede, x);
          avisar(`Quitaste «${x.producto}» del borrador de ${nombreDeLaCara(x)}. Lo que está armado no cambia hasta que lo publiques.`,
            () => deshacerLoCorregido("quitar", sede, x.codigo_cara, x.codigo_externo));
        } else {
          await dejarlo(sede, x);
          avisar(`Dejaste «${x.producto}» en el planograma de ${nombreDeLaCara(x)}.`,
            () => deshacerLoCorregido("dejar", sede, x.codigo_cara, x.codigo_externo));
        }
      }
      recargar();
    } catch (e) {
      avisar(describeError(e, "No se pudo. Prueba de nuevo."));
      recargar();
    } finally {
      setHaciendo(null);
    }
  };

  const casos = d?.casos ?? [];
  return (
    <div className="pv" data-datos-por-corregir="planogramas">
      <button type="button" className="pv-enlace pp-volver" onClick={onVolver} data-volver-al-panel>
        <ArrowLeft {...IC} /> Panel de planogramas
      </button>
      <header className="pv-cab">
        <div className="pv-cab-txt">
          <h1 ref={tituloRef} tabIndex={-1} className="pp-titulo">Datos por corregir</h1>
          <p className="pv-chico pv-c2">
            {d ? `${casos.length ? plural(casos.length, "caso", "casos") : "Ningún caso"} en ${sede}` : "Buscando…"}{" "}
            <Def titulo="Datos por corregir">Son datos que no cuadran entre la base, el plano y lo cargado antes. No son una cara del panel: no cuentan en sus columnas. Lo que le avisa a alguien por correo no se deshace.</Def>
          </p>
        </div>
      </header>

      {error && (
        <div className="pv-alerta pv-alerta-error" role="alert"><AlertCircle {...IC} /><div className="crece"><b>{error}</b>
          <div style={{ marginTop: 8 }}><button type="button" className="pv-btn pv-btn-chico" onClick={recargar}><RotateCcw {...IC} /> Reintentar</button></div></div></div>
      )}

      {d && (casos.length === 0 ? (
        <section className="pv-tarjeta"><div className="pv-vacio">
          <CircleCheck {...IC} size={24} />
          <b>Nada por corregir</b>
          <span>Lo que resolviste queda en «Hecho hoy» del panel.</span>
          <button type="button" className="pv-btn pv-btn-pri pv-btn-chico" onClick={onVolver}>Volver al Panel de planogramas</button>
        </div></section>
      ) : (
        <section className="pv-tarjeta" aria-label="Casos por corregir">
          <ul className="pp-casos">
            {casos.map((c) => {
              const t = textoDelCaso(c);
              return (
                <li key={c.id} className="pp-caso" data-caso={c.caso}>
                  <div className="crece">
                    <h2 className="pp-caso-tit">{t.titulo}</h2>
                    <p className="pv-chico pv-c2">{t.texto}</p>
                  </div>
                  <div className="pv-fila pp-caso-acc">
                    {c.caso === "producto_del_erp" ? (
                      <>
                        <button type="button" className="pv-btn pv-btn-pri" disabled={haciendo !== null} onClick={() => void hacer(c, "quitar")} data-quitarlo>Quitarlo del borrador</button>
                        <button type="button" className="pv-btn" disabled={haciendo !== null} onClick={() => void hacer(c, "dejar")} data-dejarlo>Dejarlo</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="pv-btn pv-btn-pri" disabled={haciendo !== null} onClick={() => void hacer(c, "retirar")} data-retirar>Retirar el planograma</button>
                        {c.motivo === "desmarcada" ? (
                          // Ronda 19 (decisión 5 del dueño, dibujo 5-C): abre ese mueble en
                          // Diseñar el plano, ya elegido, para volver a marcarlo.
                          <button type="button" className="pv-btn" onClick={() => navigate("/plano", { state: { elegir: c.fixture_id } })} data-volver-a-marcarla>Volver a marcarla</button>
                        ) : c.motivo !== "sin_mueble" && <button type="button" className="pv-btn" onClick={() => navigate("/plano")} data-a-disenar>Arreglarla en Diseñar el plano</button>}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {d && !d.erp_conectado && (
        <p className="pv-linea-estado pp-sin-erp" data-sin-erp>
          <Info {...IC} />
          <span>Sin el ERP conectado no se revisa si dejó de traer un producto de un planograma.</span>
          <button type="button" className="pv-enlace" onClick={() => useArmazon.getState().abrirAjustes("cuenta")}>Conectar el ERP</button>
        </p>
      )}

      <div className="pv-avisos" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className="pv-aviso" role="status">
            <CircleCheck {...IC} />
            <span className="crece">{a.texto}</span>
            {a.deshacer && (
              <button type="button" className="pv-btn" onClick={() => {
                const f = a.deshacer!;
                setAvisos((xs) => xs.filter((x) => x.id !== a.id));
                f().then(() => { avisar("Listo: se deshizo."); recargar(); }).catch((e) => avisar(describeError(e, "No se pudo deshacer.")));
              }}><RotateCcw {...IC} /> Deshacer</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
