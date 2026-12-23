import { useEffect, useState } from "react";
import { AlertTriangle, Mail, Trash2, User } from "lucide-react";
import { avisosAlTerminar, cancelLease, type AvisosAlTerminar, type CorreoDeFin } from "../../api/spaces";
import { describeError } from "../../api/client";
import { BOTON, BOTON_PELIGRO, Dialogo, ESTILO_PELIGRO } from "../Distribucion/LeyendaDeParticipaciones";
import { fechaCorta } from "./Contrato";

/**
 * «¿Terminar el contrato…?» (diseño nuevo; ronda 15 del dibujo, `png/ronda15/`
 * 02, 03 y 07). No hay «Deshacer» (decisión del dueño, 23 dic 2026): el
 * diálogo lo dice y dice a quién se le avisa por correo y qué recibe cada uno,
 * con lo mismo que manda el servidor (`GET …/terminar`, `services/aviso_de_fin.py`):
 *
 * · el proveedor, «Tu contrato terminó», sólo con lo suyo y sin el motivo;
 * · quien monta, sin precios: «Retira la exhibición» o «Ya no tienes que
 *   armarla»; o que no le llega nada, porque nunca le llegó el armado.
 *
 * El motivo va sólo a la bitácora. Termina UN contrato: terminar varios muebles
 * de una venta («El contrato con …», «Toda la venta») llega con la venta de
 * varios muebles y su ficha.
 */
export const MOTIVOS_DE_FIN = [
  "El proveedor desistió",
  "Se cargó mal: hay que volver a hacerlo",
  "La tienda necesita el espacio",
  "Otro motivo",
] as const;

function VerCorreo({ correo }: { correo: CorreoDeFin }) {
  return (
    <details className="mt-1" data-ver-correo>
      <summary className="cursor-pointer text-xs font-semibold text-ink-1 underline underline-offset-2">Ver el correo</summary>
      <p className="mt-2 text-[11px] text-ink-3">Para: {correo.para.join(", ")}</p>
      <div className="mt-1 rounded-lg border border-line bg-surface-2 p-3">
        <p className="text-xs font-semibold text-ink-1">{correo.asunto}</p>
        <table className="mt-2 w-full text-xs">
          <tbody>
            {correo.filas.map(([a, b], i) => (
              <tr key={i} className="border-t border-line first:border-t-0">
                <td className="py-1 pr-3 align-top text-ink-3">{a}</td>
                <td className="py-1 align-top font-semibold text-ink-1">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-ink-2">{correo.pie}</p>
      </div>
    </details>
  );
}

/** A quién le avisamos: una fila por el proveedor y una por quien monta. */
function AQuienLeAvisamos({ a, nombre }: { a: AvisosAlTerminar; nombre: string }) {
  const icono = { size: 16, strokeWidth: 1.75, "aria-hidden": true, className: "mt-0.5 shrink-0 text-ink-2" } as const;
  return (
    <section aria-labelledby="fin-avisos" className="mt-3">
      <h3 id="fin-avisos" className="text-xs font-semibold text-ink-1">A quién le avisamos por correo</h3>
      <ul className="mt-1 divide-y divide-line">
        <li className="flex gap-2 py-2" data-aviso-proveedor>
          {a.proveedor_correo ? <Mail {...icono} /> : <AlertTriangle {...icono} />}
          <div className="min-w-0 flex-1 text-xs">
            {a.proveedor_correo ? (
              <>
                <p><b className="font-semibold text-ink-1">{a.proveedor ?? "El proveedor"}</b> <span className="text-ink-3">{a.proveedor_correo}</span></p>
                <p className="text-ink-2">«Tu contrato terminó», solo con {nombre}. Sin el motivo.</p>
                {a.al_proveedor && <VerCorreo correo={a.al_proveedor} />}
              </>
            ) : (
              <p className="text-ink-2"><b className="font-semibold text-ink-1">{a.proveedor ?? "El proveedor"}</b> no tiene correo: avísale tú.</p>
            )}
          </div>
        </li>
        <li className="flex gap-2 py-2" data-aviso-quien-monta>
          <User {...icono} />
          <div className="min-w-0 flex-1 text-xs">
            {a.quien_monta ? (
              <>
                <p><b className="font-semibold text-ink-1">Quien monta</b> <span className="text-ink-3">{a.quien_monta_correos.join(", ")} · sin precios</span></p>
                <p className="text-ink-2">«{a.quien_monta}»{a.quien_monta === "Retira la exhibición" ? `: ${nombre} ya estaba armada.` : `: ${nombre} todavía no estaba armada.`}</p>
                {a.a_quien_monta && <VerCorreo correo={a.a_quien_monta} />}
              </>
            ) : (
              <p className="text-ink-2">
                {a.quien_monta_por_que_no === "sin_correos"
                  ? "A quien monta no le llega nada: esta sede no tiene a quién avisar de montaje."
                  : `A quien monta no le llega nada de ${nombre}: todavía no le había llegado el armado.`}
              </p>
            )}
          </div>
        </li>
      </ul>
      {a.sede_de_ejemplo && <p className="text-[11px] text-ink-3">En la sede de ejemplo no sale ningún correo: es para practicar.</p>}
      {!a.sede_de_ejemplo && !a.correo_listo && <p className="text-[11px] text-ink-3">El envío de correos no está configurado: no sale ninguno.</p>}
    </section>
  );
}

/** Quién quedó avisado, para el aviso de después. */
export function quienQuedoAvisado(a: AvisosAlTerminar | null): string {
  if (!a) return "";
  if (a.sede_de_ejemplo) return "En la sede de ejemplo no salió ningún correo.";
  if (!a.correo_listo) return "No salió ningún correo: el envío no está configurado.";
  const quienes = [a.proveedor_correo ? a.proveedor ?? "el proveedor" : null, a.quien_monta ? "quien monta" : null].filter(Boolean) as string[];
  return quienes.length ? `Les avisamos por correo a ${quienes.join(" y a ")}.` : "No salió ningún correo.";
}

export default function TerminarContrato({ spaceId, leaseId, nombre, onCerrar, onTerminado }: {
  spaceId: number;
  leaseId: number;
  /** Cómo se nombra el espacio («la PUN-07», «la Punta de góndola 7»). */
  nombre: string;
  onCerrar: () => void;
  /** Ya terminó: el aviso de lo que pasó, con a quién se le avisó. */
  onTerminado: (aviso: string) => void;
}) {
  const [avisos, setAvisos] = useState<AvisosAlTerminar | null>(null);
  const [sinLeer, setSinLeer] = useState(false);
  const [motivo, setMotivo] = useState<string>(MOTIVOS_DE_FIN[0]);
  const [terminando, setTerminando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    avisosAlTerminar(spaceId, leaseId)
      .then((a) => { if (vivo) setAvisos(a); })
      .catch(() => { if (vivo) setSinLeer(true); });
    return () => { vivo = false; };
  }, [spaceId, leaseId]);

  async function terminar() {
    if (terminando) return;
    setTerminando(true);
    setError("");
    try {
      await cancelLease(spaceId, leaseId, motivo);
      onTerminado(`Terminaste el contrato de ${nombre}: quedó libre. ${quienQuedoAvisado(avisos)}`.trim());
    } catch (e) {
      setError(describeError(e, "No se pudo terminar el contrato."));
      setTerminando(false);
    }
  }

  const hoy = avisos?.termina;
  return (
    <Dialogo titulo={`¿Terminar el contrato de ${nombre}?`} onCerrar={onCerrar} ancho="max-w-lg">
      <div data-terminar-contrato>
        <div className="flex gap-2 rounded-lg border p-3 text-xs" style={ESTILO_PELIGRO}>
          <AlertTriangle size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          <p className="text-ink-1">
            Termina hoy{hoy ? <>, <b className="font-semibold">{fechaCorta(hoy)}</b></> : ""}. El espacio queda libre en Vender y
            deja de contar en ocupación e ingresos. El dibujo de cómo debe quedar y la foto del armado{" "}
            <b className="font-semibold">se quedan</b>: son la prueba de lo que se acordó y de lo que se armó.
          </p>
        </div>
        <label className="mt-3 block text-xs font-semibold text-ink-1">
          Motivo (queda en la bitácora; no va en ningún correo)
          <select value={motivo} onChange={(e) => setMotivo(e.target.value)} data-motivo-de-fin
            className="mt-1 block h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm font-normal text-ink-1">
            {MOTIVOS_DE_FIN.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        {avisos ? <AQuienLeAvisamos a={avisos} nombre={nombre} />
          : sinLeer ? <p className="mt-3 text-xs text-ink-2">No se pudo leer a quién se le avisa. Al terminar, el proveedor y quien monta reciben su correo igual.</p>
          : <p className="mt-3 text-xs text-ink-3" role="status">Viendo a quién se le avisa…</p>}
        <p className="mt-3 text-xs text-ink-2" data-no-se-deshace>No se deshace. Si fue un error, vuelve a venderlo desde Vender.</p>
        {error && <p role="alert" className="mt-2 text-xs" style={{ color: "rgb(var(--ocupado-txt-rgb))" }}>{error}</p>}
        <div className="mt-4 flex justify-end gap-2" data-pie-del-dialogo>
          <button type="button" className={BOTON} onClick={onCerrar} disabled={terminando}>Dejarlo así</button>
          <button type="button" className={BOTON_PELIGRO} style={ESTILO_PELIGRO} onClick={terminar} disabled={terminando} data-si-terminar>
            <Trash2 size={14} aria-hidden /> {terminando ? "Terminando…" : "Sí, terminar"}
          </button>
        </div>
      </div>
    </Dialogo>
  );
}
