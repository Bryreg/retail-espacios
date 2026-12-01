/**
 * El logo de RECABRA (2026-12-01): los bloques en el hexágono y el nombre.
 *
 * Dos piezas sueltas, para que cada lugar las acomode a su ancho (el menú
 * angosto muestra sólo el símbolo): `SimboloRecabra` y `LetrasRecabra`.
 * `LogoRecabra` es las dos juntas.
 *
 * El contorno y las letras se pintan con `currentColor`: quien lo usa pone
 * `color: var(--marca-tinta)` (azul de la marca en claro, blanco en oscuro;
 * `tema.css`, `landing.css`). Los SVG van con `aria-hidden`: el nombre lo dice
 * quien los envuelve (`aria-label="RECABRA"`), una sola vez.
 */
import { BLOQUES, CAJAS, HEXAGONO, LETRAS, TRIANGULO } from "./trazos";
import "./marca.css";

export function SimboloRecabra({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={CAJAS.simbolo} aria-hidden="true" focusable="false">
      {BLOQUES.map((b) => <path key={b.color} d={b.d} fill={b.color} />)}
      <path d={HEXAGONO} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LetrasRecabra({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={CAJAS.letras} aria-hidden="true" focusable="false">
      {LETRAS.map((d, i) => <path key={i} d={d} fill="currentColor" />)}
      <path d={TRIANGULO.d} fill={TRIANGULO.color} />
    </svg>
  );
}

/** El símbolo y el nombre, uno al lado del otro. */
export function LogoRecabra({ className }: { className?: string }) {
  return (
    <span className={className ? `logo-recabra ${className}` : "logo-recabra"} role="img" aria-label="RECABRA">
      <SimboloRecabra className="logo-simbolo" />
      <LetrasRecabra className="logo-letras" />
    </span>
  );
}
