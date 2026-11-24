import { useState } from "react";
import { Send } from "lucide-react";
import { describeError } from "../../api/client";
import { destinatariosDeLaGuia } from "../../api/guia";
import type { ProblemaDePlanograma, VersionOut } from "../../api/planogramas";
import { usePlanograma } from "../../store/planogramaStore";
import { pct } from "../../utils/participaciones";
import { queCambia, type PiezaEnEdicion } from "../../utils/planograma";
import { BOTON, Dialogo } from "../Distribucion/LeyendaDeParticipaciones";
import { ElegirDestinatarios, mandarLaGuia, useDestinatarios } from "../Guia/EnviarGuia";

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Qué pasó con la guía al publicar: salió a esos correos, no salió (y por
 *  qué), o no se pidió mandarla (`null`). */
export type EnvioAlPublicar = { enviados: string[] } | { noSalio: string } | null;

/** «Publicar la versión N»: desde cuándo rige, hasta cuándo (opcional), qué
 *  cambia y, en el mismo paso (2026-11-24), mandar la guía a quien corresponde
 *  —los mismos destinatarios y el mismo envío que «Mandarla a quien
 *  corresponde»—, marcado cuando hay a quién. Los destinatarios salen de la
 *  sede, así que se leen con una versión anterior de esta cara; la primera
 *  versión no tiene ninguna: se leen al publicar y va a quien monta en la sede. */
export default function PublicarVersion({ numero, vigente, antes, despues, nombre, hoy, desdeSugerido, hastaSugerido, versionParaContactos = null, puedeMandar = false, onCerrar, onPublicada }: {
  numero: number; vigente: VersionOut | null; antes: PiezaEnEdicion[]; despues: PiezaEnEdicion[]; nombre: (id: number) => string;
  hoy: string; desdeSugerido: string; hastaSugerido: string | null;
  /** Una versión ya publicada de esta cara, para leer a quién corresponde la guía. */
  versionParaContactos?: number | null;
  /** Quien publica puede mandar la guía (`permisos.planificar`). */
  puedeMandar?: boolean;
  onCerrar: () => void; onPublicada: (n: number, desde: string, envio: EnvioAlPublicar) => void;
}) {
  const [desde, setDesde] = useState(desdeSugerido);
  const [conFin, setConFin] = useState(!!hastaSugerido);
  const [hasta, setHasta] = useState(hastaSugerido ?? "");
  const [haciendo, setHaciendo] = useState<null | "publicando" | "enviando">(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [errores, setErrores] = useState<ProblemaDePlanograma[]>([]);
  const elegir = useDestinatarios(puedeMandar ? versionParaContactos : null);
  const conLista = puedeMandar && versionParaContactos !== null;
  const correoListo = !conLista || !!elegir.d?.correo_listo;
  /** Marcado por defecto cuando hay a quién mandarla (quien monta en la sede);
   *  en la primera versión no se sabe hasta publicar: marcado. */
  const [mandarPedido, setMandarPedido] = useState<boolean | null>(null);
  const hayAQuien = conLista ? !!elegir.d && elegir.d.correo_listo && elegir.d.montaje.length > 0 : true;
  const mandar = puedeMandar && correoListo && (mandarPedido ?? hayAQuien) && (!conLista || !!elegir.d);
  const cambios = queCambia(antes, despues, nombre);
  const CAMPO = "w-full rounded-lg border border-line bg-surface px-2.5 py-2 text-sm text-ink-1 focus:border-accent focus:outline-none";
  const ETIQUETA = "mb-1 block text-[10px] font-medium uppercase tracking-widest text-ink-3";
  const problema = !desde ? "Elige desde cuándo rige." : desde < hoy ? "«Rige desde» no puede ser antes de hoy."
    : conFin && !hasta ? "Elige hasta cuándo, o saca «Tiene fin»." : conFin && hasta < desde ? "«Hasta» no puede ser antes de «Rige desde»."
    : mandar && conLista && elegir.problema ? `${elegir.problema} O saca «Enviar la guía».` : null;

  async function publicar() {
    if (problema || haciendo) return;
    setHaciendo("publicando");
    setMensaje(null);
    setErrores([]);
    const r = await usePlanograma.getState().publicar(desde, conFin ? hasta : null);
    if (!r.ok) {
      setHaciendo(null);
      setMensaje(r.mensaje);
      setErrores(r.errores);
      return;
    }
    let envio: EnvioAlPublicar = null;
    const id = usePlanograma.getState().datos?.planograma.versiones.find((x) => x.numero === r.numero)?.id ?? null;
    if (mandar && id !== null) {
      setHaciendo("enviando");
      if (conLista) {
        const m = await mandarLaGuia(id, elegir.todos);
        envio = m.ok ? { enviados: m.enviados } : { noSalio: m.mensaje };
      } else {
        // La primera versión: a quien monta en la sede, leído ahora.
        try {
          const d = await destinatariosDeLaGuia(id);
          if (!d.correo_listo) envio = { noSalio: "El correo de RECABRA no está configurado: copia el enlace y mándalo tú." };
          else if (d.montaje.length === 0) envio = { noSalio: `No hay nadie cargado para montar en ${d.sede} (Configuración → Contactos).` };
          else {
            const m = await mandarLaGuia(id, d.montaje);
            envio = m.ok ? { enviados: m.enviados } : { noSalio: m.mensaje };
          }
        } catch (e) {
          envio = { noSalio: describeError(e, "No se pudo leer a quién mandarla.") };
        }
      }
    }
    setHaciendo(null);
    onPublicada(r.numero, desde, envio);
  }
  return (
    <Dialogo titulo={`Publicar la versión ${numero}`} onCerrar={onCerrar} ancho="max-w-md" cerrarAfuera={false}>
      <div className="flex flex-col gap-3 text-sm" data-publicar-version>
        <p className="text-ink-2">Pasa a ser la instrucción oficial de montaje.{vigente ? ` La versión ${vigente.numero} queda guardada en el historial.` : ""}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ETIQUETA} htmlFor="pub-desde">Rige desde</label>
            <input id="pub-desde" type="date" className={CAMPO} min={hoy} value={desde} onChange={(e) => setDesde(e.target.value)} />
          </div>
          <div>
            <label className={ETIQUETA} htmlFor="pub-hasta">Hasta <span className="normal-case tracking-normal">· opcional</span></label>
            {conFin ? (
              <input id="pub-hasta" type="date" className={CAMPO} min={desde || hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} />
            ) : (
              <button type="button" className={`${BOTON} w-full`} onClick={() => setConFin(true)}>Tiene fin (una promoción)</button>
            )}
          </div>
        </div>
        {conFin && (
          <p className="text-xs text-ink-3">Al vencer, esta versión sigue vigente con un recordatorio hasta que publiques otra.
            <button type="button" className="ml-1 underline underline-offset-2 hover:text-ink-1" onClick={() => { setConFin(false); setHasta(""); }}>Sin fin</button></p>
        )}
        <div className="rounded-xl border border-line px-3 py-2.5" data-que-cambia>
          <p className="text-xs font-semibold">{vigente ? `Qué cambia contra la versión ${vigente.numero}` : "Qué se publica"}</p>
          <ul className="mt-1 flex flex-col gap-0.5 text-xs text-ink-2">
            {(vigente ? cambios : despues.map((p) => `${nombre(p.destinoId)} · ${pct(p.pb)}.`)).map((c) => <li key={c}>{c}</li>)}
            {vigente && cambios.length === 0 && <li>Nada cambia de lugar ni de %.</li>}
          </ul>
        </div>
        {puedeMandar && (
          <div className="flex flex-col gap-2 rounded-xl border border-line px-3 py-2.5" data-enviar-al-publicar>
            <label className="flex items-center gap-2.5 text-xs font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--ink-1-rgb))]" checked={mandar}
                disabled={!correoListo || (conLista && !elegir.d)} onChange={(e) => setMandarPedido(e.target.checked)} data-mandar-al-publicar />
              Enviar la guía a quien corresponde
            </label>
            <p className="text-xs text-ink-3">Le llega el enlace a la guía (sin contraseña, para imprimir o seguirla en el teléfono) y lo que va dónde. Sin precios.</p>
            {conLista ? (
              mandar || !elegir.d || !elegir.d.correo_listo || elegir.d.montaje.length === 0 ? <ElegirDestinatarios e={elegir} /> : null
            ) : (
              <p className="text-xs text-ink-2">Va a quien monta en la sede (Configuración → Contactos). Si no hay nadie cargado, se publica igual y te lo decimos.</p>
            )}
            {conLista && elegir.error && <p role="alert" className="text-xs" style={{ color: "rgb(var(--ocupado-txt-rgb))" }}>{elegir.error}</p>}
          </div>
        )}
        {(problema || mensaje) && (
          <div role="alert" className="text-xs" style={{ color: "rgb(var(--ocupado-txt-rgb))" }}>
            <p>{problema ?? mensaje}</p>
            {errores.length > 0 && <ul className="mt-0.5 list-disc pl-4">{errores.map((e) => <li key={e.frase}>{e.frase}</li>)}</ul>}
          </div>
        )}
        <div data-pie-del-dialogo className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BOTON} onClick={onCerrar}>Volver</button>
          <button type="button" className="btn-principal inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
            disabled={!!problema || !!haciendo} onClick={() => void publicar()} data-confirmar-publicar>
            <Send {...ICONO} />{haciendo === "publicando" ? "Publicando…" : haciendo === "enviando" ? "Enviando la guía…"
              : mandar ? "Publicar y enviar la guía" : `Publicar versión ${numero}`}
          </button>
        </div>
      </div>
    </Dialogo>
  );
}
