import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { describeError } from "../api/client";
import { getPagoEnLinea, type EstadoDelPagoEnLinea } from "../api/suscripcion";
import { leerPlan } from "../components/Plan/usePlan";
import { pesos } from "../utils/indicadores";
import "../plan.css";

/**
 * La vuelta de Wompi (`/pago-en-linea?ref=…&id=…`, 2026-11-25).
 *
 * **La dirección de vuelta no se cree nunca**: cualquiera puede escribirla. Esta
 * pantalla sólo dice que se está confirmando el pago y le pregunta al servidor
 * en qué quedó (`GET /clientes/mi-suscripcion/pagos-en-linea/{ref}`), que lo
 * sabe por el evento firmado de Wompi. Pregunta cada pocos segundos durante un
 * minuto; después ofrece volver a consultar (un pago por PSE puede tardar).
 */
const CADA_MS = 2500;
const DURANTE_MS = 60_000;

export default function PagoEnLineaVuelta() {
  const referencia = new URLSearchParams(window.location.search).get("ref") ?? "";
  const [pago, setPago] = useState<EstadoDelPagoEnLinea | null>(null);
  const [error, setError] = useState("");
  const [esperando, setEsperando] = useState(true);
  const desde = useRef(Date.now());
  const [ronda, setRonda] = useState(0);

  const consultar = useCallback(async () => {
    if (!referencia) return null;
    try {
      const p = await getPagoEnLinea(referencia);
      setPago(p);
      setError("");
      return p;
    } catch (e) {
      setError(describeError(e, "No se pudo consultar el pago."));
      return null;
    }
  }, [referencia]);

  useEffect(() => {
    let vivo = true;
    let reloj: number | undefined;
    const vuelta = async () => {
      const p = await consultar();
      if (!vivo) return;
      if (p && p.estado !== "pendiente") {
        setEsperando(false);
        if (p.aplicado) void leerPlan();
        return;
      }
      if (Date.now() - desde.current > DURANTE_MS) { setEsperando(false); return; }
      reloj = window.setTimeout(() => { void vuelta(); }, CADA_MS);
    };
    void vuelta();
    return () => { vivo = false; if (reloj) window.clearTimeout(reloj); };
  }, [consultar, ronda]);

  const ICONO = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
  const volver = () => { window.location.assign("/"); };
  const otraVez = () => {
    desde.current = Date.now();
    setEsperando(true);
    setRonda((n) => n + 1);
  };

  let cuerpo: React.ReactNode;
  if (!referencia) {
    cuerpo = <p>Esta dirección no trae ningún pago para consultar.</p>;
  } else if (!pago && error) {
    cuerpo = <p role="alert">{error}</p>;
  } else if (!pago || pago.estado === "pendiente") {
    cuerpo = (
      <div className="plan-estado-pago" data-pago-estado="pendiente" role="status">
        <Clock {...ICONO} />
        <div>
          <h1>Estamos confirmando tu pago</h1>
          <p>
            {esperando
              ? "Wompi nos avisa en unos segundos. No hace falta que hagas nada más."
              : "Wompi todavía no lo confirma. Con PSE o Bancolombia puede tardar unos minutos: puedes cerrar esta página y RECABRA lo registra apenas llegue la confirmación."}
          </p>
          {pago && <p>Valor: <b>{pesos(pago.monto_cop)}</b></p>}
        </div>
      </div>
    );
  } else if (pago.estado === "aprobado" && pago.aplicado) {
    cuerpo = (
      <div className="plan-estado-pago" data-pago-estado="confirmado" role="status">
        <CheckCircle2 {...ICONO} />
        <div>
          <h1>Pago confirmado</h1>
          <p>
            {pago.concepto === "sede"
              // El cobro por sede (2026-11-27): se agregó una sede al plan.
              ? `${pago.sede ?? "La sede"} quedó en tu plan: ya puedes guardar contratos, reservas y planogramas en ella. Si tenías algo armado en la otra pestaña, vuelve y toca el botón de guardar.`
              : pago.concepto === "activacion"
                ? pago.sede
                  ? `Tu plan quedó activo con la sede ${pago.sede}: ya puedes guardar contratos, reservas y planogramas en ella.`
                  : "Tu plan quedó activo: ya puedes guardar contratos, reservas y planogramas."
                : "Quedó registrado contra tu cuenta de cobro."}
          </p>
          <p>Valor: <b>{pesos(pago.monto_cop)}</b></p>
        </div>
      </div>
    );
  } else if (pago.estado === "aprobado" || pago.estado === "monto_distinto") {
    cuerpo = (
      <div className="plan-estado-pago" data-pago-estado="revision" role="status">
        <Clock {...ICONO} />
        <div>
          <h1>Recibimos tu pago</h1>
          <p>RECABRA lo revisa y te escribe a tu correo para seguir.</p>
        </div>
      </div>
    );
  } else {
    cuerpo = (
      <div className="plan-estado-pago" data-pago-estado="no_aprobado" role="status">
        <XCircle {...ICONO} />
        <div>
          <h1>El pago no se completó</h1>
          <p>Wompi no lo aprobó. Puedes intentarlo de nuevo o pagar por transferencia.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="planes-pagina" data-pago-en-linea-vuelta style={{ maxWidth: 640, margin: "48px auto" }}>
      {cuerpo}
      <div className="plan-acciones" style={{ justifyContent: "flex-start" }}>
        {referencia && !esperando && pago?.estado === "pendiente" && (
          <button type="button" className="sec" onClick={otraVez}>Volver a consultar</button>
        )}
        <button type="button" className="sec" onClick={volver} data-volver>Volver a RECABRA</button>
      </div>
    </div>
  );
}
