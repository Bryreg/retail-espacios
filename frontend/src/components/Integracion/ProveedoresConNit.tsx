import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { describeError } from "../../api/client";
import { ponerNit, proveedoresConNit, type ProveedorConNit } from "../../api/integracion";
import { esFallaDeLectura } from "../../utils/sinLeer";
import { AvisoSinLeer } from "../AvisoSinLeer";
import { useIntegracion } from "../../store/integracionStore";
import "./integracion.css";

/** El NIT tal como se escribe: dígitos, puntos y, si quiere, el guion con el
 *  dígito de verificación (la misma validación suave del servidor). */
export function nitValido(nit: string): boolean {
  const limpio = nit.replace(/\s+/g, "");
  if (!limpio) return true;
  if (!/^\d[\d.]*(-\d)?$/.test(limpio)) return false;
  const digitos = limpio.split("-")[0].replace(/\D/g, "");
  return digitos.length >= 5 && digitos.length <= 15;
}

/**
 * Ajustes › Comercial › «Proveedores y su NIT» (integración con el ERP,
 * 2026-11-26): el NIT con que el ERP reconoce a cada proveedor. Sin NIT, sus
 * ventas no se cruzan y sus cobros no se le ofrecen al ERP. Sólo con la
 * integración encendida y para quien administra (es dato de un tercero).
 */
export default function ProveedoresConNit({ titulo }: { titulo: React.CSSProperties }) {
  const [lista, setLista] = useState<ProveedorConNit[] | null>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const enfocar = useIntegracion((s) => s.proveedorAEnfocar);
  const soltar = useIntegracion((s) => s.enfocarProveedor);
  useEffect(() => {
    let vivo = true;
    proveedoresConNit()
      .then((l) => { if (vivo) { setLista(l); setSinLeer(false); } })
      .catch((e) => { if (vivo) { setLista([]); setSinLeer(esFallaDeLectura(e)); } });
    return () => { vivo = false; };
  }, [vuelta]);

  if (lista === null) return null;
  const faltan = lista.filter((p) => !p.nit).length;
  return (
    <div className="aj-bloque" data-bloque-ajustes="proveedores-nit">
      <div style={titulo}>Proveedores y su NIT</div>
      <p className="aj-nota">
        Con el NIT, RECABRA reconoce al proveedor en lo que manda tu ERP: sus ventas para el corte y lo que
        hay que cobrarle. {faltan > 0 ? `A ${faltan} ${faltan === 1 ? "le falta" : "les falta"}.` : ""}
      </p>
      {sinLeer && <AvisoSinLeer que={["los proveedores"]} onReintentar={() => setVuelta((n) => n + 1)} />}
      {lista.length === 0 && !sinLeer && <p className="aj-nota">Todavía no hay proveedores: llegan con el primer contrato.</p>}
      {lista.length > 0 && (
        <ul className="aj-lista" style={{ maxWidth: 620 }}>
          {lista.map((p) => (
            <FilaDeProveedor key={p.id} p={p} enfocar={enfocar === p.id} onEnfocado={() => soltar(null)}
              onGuardado={(x) => setLista((l) => (l ?? []).map((y) => (y.id === x.id ? x : y)))} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FilaDeProveedor({ p, enfocar, onEnfocado, onGuardado }: {
  p: ProveedorConNit; enfocar: boolean; onEnfocado: () => void; onGuardado: (p: ProveedorConNit) => void;
}) {
  const [nit, setNit] = useState(p.nit ?? "");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!enfocar) return;
    campo.current?.scrollIntoView({ block: "center" });
    campo.current?.focus();
    onEnfocado();
  }, [enfocar, onEnfocado]);
  const cambio = nit.trim() !== (p.nit ?? "");
  const valido = nitValido(nit);

  async function guardar() {
    if (!cambio || !valido || guardando) return;
    setGuardando(true);
    setMsg(null);
    try {
      const x = await ponerNit(p.id, nit.trim());
      onGuardado(x);
      setNit(x.nit ?? "");
      setMsg({ ok: true, text: x.nit ? "Guardado." : "NIT borrado." });
    } catch (e) {
      setMsg({ ok: false, text: describeError(e, "No se pudo guardar el NIT.") });
    } finally {
      setGuardando(false);
    }
  }

  const id = `nit-${p.id}`;
  return (
    <li data-proveedor-nit={p.nombre}>
      <div className="aj-sede">
        <b>{p.nombre}</b>
        <small>{p.nit ? `NIT ${p.nit}` : "Falta el NIT"}</small>
      </div>
      <form className="aj-fila-acc" style={{ gap: 8, alignItems: "center" }} onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <label htmlFor={id} className="sr-only">NIT de {p.nombre}</label>
        <input id={id} ref={campo} className="aj-campo" inputMode="numeric" value={nit} placeholder="900.123.456-7"
          maxLength={25} onChange={(e) => { setNit(e.target.value); setMsg(null); }}
          aria-invalid={!valido} aria-describedby={`${id}-msg`} style={{ width: 170, fontFamily: "var(--font-mono)" }} />
        <button type="submit" className="aj-btn" disabled={!cambio || !valido || guardando}>
          <Check size={14} aria-hidden /> {guardando ? "Guardando…" : "Guardar"}
        </button>
        <span id={`${id}-msg`} role="status" style={{ fontSize: "var(--t-2xs)", minWidth: 0,
          color: !valido ? "var(--ocupado-txt)" : msg ? (msg.ok ? "var(--libre-txt)" : "var(--ocupado-txt)") : "var(--ink-3)" }}>
          {!valido ? "Números, puntos y el guion: 900.123.456-7" : msg?.text ?? ""}
        </span>
      </form>
    </li>
  );
}
