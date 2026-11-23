import { useAuthStore } from "../store/authStore";
import { useEstadoCuentaVivo } from "./suscripcion/useEstadoCuenta";

/**
 * Banner persistente de `aviso_cuenta` — `gracia` y `solo_lectura`.
 *
 * No es modal, no bloquea nada: la sesión sigue andando exactamente igual,
 * esto sólo la acompaña arriba de todo. `suspendido` NO pasa por acá — ese
 * estado reemplaza la pantalla entera (ver `BloqueoCuenta`), así que si
 * llegó hasta este componente ya no hay nada más que dibujar debajo.
 *
 * Se ve en Vender, delante de los proveedores: **nunca un monto, y nunca el
 * motivo**. El que escribe el sistema no lleva plata, pero el que escribe la
 * operadora es texto libre y nada impide que diga «debe $1.234.567» (revisión
 * de C2): por eso la franja dice un texto fijo por estado, y el motivo —con la
 * plata— está en «Ver suscripción», que abre Configuración → Suscripción,
 * sólo para la dueña y tras un clic.
 *
 * Está montado siempre en el tablero, aunque no dibuje nada, porque es el que
 * pregunta el estado de la cuenta en vivo (C2): así se entera de una cuenta que
 * pasó a gracia a mitad de sesión —eso no da 402— y de una que volvió a estar
 * al día, sin que nadie vuelva a entrar.
 */
export default function AvisoCuentaBanner({ onVerSuscripcion }: { onVerSuscripcion?: () => void }) {
  const aviso = useAuthStore((s) => s.avisoCuenta);
  const { revisar, revisando, duena } = useEstadoCuentaVivo();
  if (!aviso || aviso.estado === "suspendido") return null;

  const soloLectura = aviso.estado === "solo_lectura";
  const texto = duena
    ? "El detalle y cómo ponerse al día están en la suscripción."
    : "El dueño del supermercado ve el detalle y cómo ponerse al día.";

  return (
    <div
      role="status"
      style={{
        display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap",
        padding: "7px 16px",
        background: "var(--warning-50)",
        borderBottom: "1px solid var(--warning-100)",
        flexShrink: 0,
      }}
    >
      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--warning)", whiteSpace: "nowrap" }}>
        {soloLectura ? "Cuenta en solo lectura" : "Pago pendiente"}
      </span>
      {/* En sólo lectura, qué se puede y qué no, antes de dónde está el
          detalle (decía «…en la suscripción. — no se pueden…»). Equipo y la
          cuenta siguen andando a propósito (spec de cobranza, decisión 3: la
          dueña maneja a su gente para poder ponerse al día), así que el texto
          no dice «ningún cambio». */}
      <span style={{ flex: 1, fontSize: 12, color: "var(--ink-2)", lineHeight: 1.4 }}>
        {soloLectura && "Se puede ver y consultar todo, pero no guardar cambios en el plano, los contratos ni los montajes hasta ponerse al día. "}
        {texto}
      </span>
      {duena && onVerSuscripcion && (
        <button type="button" onClick={onVerSuscripcion} style={botonDeFranja}>
          Ver suscripción
        </button>
      )}
      <button
        type="button"
        onClick={() => void revisar()}
        disabled={revisando}
        title="Volver a consultar el estado de la cuenta"
        style={{ ...botonDeFranja, opacity: revisando ? 0.6 : 1 }}
      >
        {revisando ? "Mirando…" : "Volver a mirar el estado"}
      </button>
    </div>
  );
}

const botonDeFranja = {
  height: 24, padding: "0 10px",
  borderRadius: "var(--r-md)",
  background: "transparent", color: "var(--ink-2)",
  border: "1px solid var(--warning-100)", cursor: "pointer",
  fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", whiteSpace: "nowrap",
} as const;
