import { useEffect, useRef, useState } from "react";
import { leerPesos, textoDePesos } from "../utils/pesosTecleados";

/**
 * Un campo de plata en pesos enteros: se lee «$ 450.000», acepta «450.000»,
 * «450000» o «$450.000», y el punto nunca es decimal (`utils/pesosTecleados`).
 *
 * Guarda cada vez que lo escrito se entiende (`onValor`, 0 = vacío); lo que no
 * se entiende NO se guarda: el campo queda marcado y dice por qué. Al salir,
 * se reescribe con los puntos de mil.
 */
export default function CampoDePesos({
  valor, onValor, placeholder = "—", etiqueta, style, className,
}: {
  valor: number;
  onValor: (pesos: number) => void;
  placeholder?: string;
  /** El `aria-label` (el campo no tiene rótulo visible propio). */
  etiqueta: string;
  style?: React.CSSProperties;
  className?: string;
}) {
  const [texto, setTexto] = useState(() => textoDePesos(valor));
  const enfocado = useRef(false);
  // Lo que cambia por fuera (otra sede elegida, la lectura del servidor) se
  // escribe en el campo, salvo mientras alguien lo está tecleando.
  useEffect(() => {
    if (!enfocado.current) setTexto(textoDePesos(valor));
  }, [valor]);
  // Mientras se teclea «250.» todavía no se entiende y no es un error: se
  // avisa al salir del campo (y hasta entonces no se guarda).
  const [tecleando, setTecleando] = useState(false);
  const error = tecleando ? null : leerPesos(texto).error;
  return (
    <span style={{ display: "block" }} className={className}>
    <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <span aria-hidden style={{ fontSize: 12, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>$</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={etiqueta}
        aria-invalid={error ? true : undefined}
        title={error ?? undefined}
        data-campo-pesos
        placeholder={placeholder}
        value={texto}
        onFocus={() => { enfocado.current = true; setTecleando(true); }}
        onChange={(e) => {
          setTexto(e.target.value);
          const l = leerPesos(e.target.value);
          if (l.valor !== null && l.valor !== valor) onValor(l.valor);
        }}
        onBlur={() => {
          enfocado.current = false;
          setTecleando(false);
          const l = leerPesos(texto);
          if (l.valor !== null) setTexto(textoDePesos(l.valor));
        }}
        style={{ ...style, ...(error ? { borderColor: "var(--danger)" } : null) }}
      />
    </span>
    {error && (
      <span role="alert" data-pesos-error style={{ display: "block", marginTop: 3, fontSize: 11, lineHeight: 1.35, color: "var(--danger)", whiteSpace: "normal", textAlign: "left" }}>
        {error}
      </span>
    )}
    </span>
  );
}
