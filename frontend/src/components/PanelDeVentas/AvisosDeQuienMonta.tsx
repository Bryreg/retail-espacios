import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { describeError } from "../../api/client";
import {
  QUE_EN_EL_ESPACIO, TIPO_DEL_AVISO, deshacerElAviso, fotoDelAviso, resolverElAviso,
  type AvisoDeQuienMonta, type QueEnElEspacio,
} from "../../api/avisosDeQuienMonta";
import { fechaCorta } from "../Montaje/fechaDelAviso";
import { Dialogo } from "./comunes";
import { fecha, pesos } from "./ventas";

/**
 * El diálogo «Avisos de quien monta» (ronda 17, MAPA §19.2, dibujos 02 a 04):
 * una tarjeta por aviso, con la clase, quién y cuándo, lo que dice, la nota, la
 * foto y cómo está el espacio en RECABRA (quien administra sí ve la tarifa).
 *
 * · «Un proveedor quiere un espacio»: «Venderla» · «Ver en el plano» · «Descartar».
 * · «Tiene producto de un proveedor»: «Registrar su contrato» · «Descartar».
 * · «Está dañado» / «Lo usa la tienda»: «Sacarla de venta» · «Descartar».
 *
 * «Descartar» y «Sacarla de venta» no le avisan a nadie: se deshacen 10 minutos
 * y quedan en «Hecho hoy». Al vender o registrar el contrato, el aviso se cierra solo.
 */

const IC = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface ComoEstaElEspacio { libre: boolean; desde: string | null; tarifa: number | null }

/** «SEDE-GON-03-B» → «GON-03·B». */
export const codigoDelAviso = (sede: string, codigo: string) =>
  (codigo.toUpperCase().startsWith(`${sede.toUpperCase()}-`) ? codigo.slice(sede.length + 1) : codigo).replace(/-B$/i, "·B");

export function tituloParaAdministrar(a: AvisoDeQuienMonta, codigo: string): string {
  if (a.tipo === "quiere") return `${a.proveedor || "Un proveedor"} quiere ${codigo}`;
  if (a.que === "producto") return `Hay producto${a.proveedor ? ` de ${a.proveedor}` : ""} en ${codigo}`;
  if (a.que === "danado") return `${codigo} está dañado`;
  return `La tienda está usando ${codigo}`;
}

export function claseDelAviso(a: AvisoDeQuienMonta): string {
  return a.tipo === "quiere" ? TIPO_DEL_AVISO.quiere : QUE_EN_EL_ESPACIO[a.que as QueEnElEspacio] ?? TIPO_DEL_AVISO.puesto;
}

/** Cómo está en RECABRA, en una línea. */
export function comoEstaTexto(a: AvisoDeQuienMonta, e: ComoEstaElEspacio): string {
  if (!e.libre) return "En RECABRA ya no está libre: míralo en el plano.";
  if (a.tipo === "quiere") return `Está libre${e.desde ? ` desde el ${fecha(e.desde)}` : ""}.${e.tarifa ? ` A tarifa, ${pesos(e.tarifa)} al mes.` : ""}`;
  if (a.que === "producto") return "En RECABRA está libre: no tiene contrato ni apartado. Si hay un acuerdo, regístralo; si no, pídele al proveedor que lo retire (RECABRA no le escribe).";
  return "En RECABRA está libre. Si lo sacas de venta, no se ofrece en Vender hasta que lo devuelvas a «Disponible» en Diseñar el plano.";
}

export default function AvisosDeQuienMontaDialogo({ sede, avisos, comoEsta, onCerrar, onVender, onVerEnElPlano, onHecho, onError }: {
  sede: string;
  avisos: AvisoDeQuienMonta[];
  comoEsta: (codigo: string) => ComoEstaElEspacio;
  onCerrar: () => void;
  onVender: (espacio: string, proveedor: string | null) => void;
  onVerEnElPlano: (espacio: string) => void;
  /** Lo hecho, con su «Deshacer». */
  onHecho: (texto: string, deshacer: () => Promise<void>) => void;
  onError: (texto: string) => void;
}) {
  const [ocupado, setOcupado] = useState<number | null>(null);
  const autores = [...new Set(avisos.map((a) => a.autor || "quien monta"))];
  /** En medio de la frase, «quien monta»; al empezarla, «Quien monta». */
  const quien = autores.length === 1 ? autores[0] : "quien monta";
  const Quien = quien.charAt(0).toUpperCase() + quien.slice(1);
  const resolver = async (a: AvisoDeQuienMonta, accion: "descartar" | "sacar_de_venta") => {
    setOcupado(a.id);
    try {
      await resolverElAviso(a.id, accion);
      const c = codigoDelAviso(sede, a.espacio);
      onHecho(accion === "descartar" ? `Descartaste el aviso de ${a.autor || "quien monta"} sobre ${c}.`
        : `Sacaste de venta ${c}: no se ofrece en Vender hasta que lo devuelvas.`, async () => { await deshacerElAviso(a.id); });
    } catch (e) {
      onError(describeError(e, "No se pudo. Prueba de nuevo."));
    } finally {
      setOcupado(null);
    }
  };
  return (
    <Dialogo titulo={avisos.length === 1 ? "Aviso de quien monta" : `Avisos de quien monta (${avisos.length})`} onCerrar={onCerrar}
      data="avisos-de-quien-monta" pie={<button type="button" className="pv-btn" onClick={onCerrar}>Cerrar</button>}>
      <div className="pv-pila">
        <p className="pv-chico pv-c2">Lo que {quien} vio en la tienda y no es de una tarea suya. Lo de una tarea («No se pudo») va en la tarjeta de su mueble, con «Resolver».</p>
        {avisos.length === 0 && <p className="pv-chico">Ninguno por ver.</p>}
        <ul className="pv-pila av-admin-lista">
          {avisos.map((a) => {
            const c = codigoDelAviso(sede, a.espacio);
            const e = comoEsta(a.espacio);
            const tocando = ocupado === a.id;
            return (
              <li key={a.id} className="av-admin" data-aviso-de-quien-monta={a.tipo}>
                <div className="crece pv-pila-2">
                  <div className="pv-fila av-fila">
                    <span className="av-ins">{claseDelAviso(a)}</span>
                    <span className="pv-rotulo pv-c2">{a.autor || "Quien monta"}, {fechaCorta(a.creado_en)}</span>
                  </div>
                  <p className="pv-semi">{tituloParaAdministrar(a, c)}</p>
                  {a.nota && <p className="pv-chico">«{a.nota}»</p>}
                  <p className="pv-chico pv-c2">{comoEstaTexto(a, e)}</p>
                  <div className="pv-fila av-botones">
                    {a.tipo === "quiere" && (
                      <>
                        <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" disabled={!e.libre} onClick={() => onVender(a.espacio, a.proveedor)}>Venderla</button>
                        <button type="button" className="pv-btn pv-btn-chico" onClick={() => onVerEnElPlano(a.espacio)}><MapPin {...IC} /> Ver en el plano</button>
                      </>
                    )}
                    {a.tipo === "puesto" && a.que === "producto" && (
                      <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" disabled={!e.libre} onClick={() => onVender(a.espacio, a.proveedor)}>Registrar su contrato</button>
                    )}
                    {a.tipo === "puesto" && a.que !== "producto" && (
                      <button type="button" className="pv-btn pv-btn-chico pv-btn-pri" disabled={tocando || !e.libre} onClick={() => void resolver(a, "sacar_de_venta")} data-sacar-de-venta>Sacarla de venta</button>
                    )}
                    <button type="button" className="pv-btn pv-btn-chico" disabled={tocando} onClick={() => void resolver(a, "descartar")} data-descartar>Descartar</button>
                  </div>
                </div>
                {a.con_foto && <FotoDelAviso id={a.id} autor={a.autor || "quien monta"} />}
              </li>
            );
          })}
        </ul>
        <p className="pv-rotulo pv-c2">«Descartar» y «Sacarla de venta» se deshacen durante 10 minutos: no le avisan a nadie. {Quien} ve en su teléfono qué pasó con cada aviso, sin precios.</p>
      </div>
    </Dialogo>
  );
}

function FotoDelAviso({ id, autor }: { id: number; autor: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    let hecha: string | null = null;
    fotoDelAviso(id).then((u) => { hecha = u; if (vivo) setUrl(u); else URL.revokeObjectURL(u); }).catch(() => {});
    return () => { vivo = false; if (hecha) URL.revokeObjectURL(hecha); };
  }, [id]);
  return (
    <figure className="av-admin-foto">
      {url ? <img src={url} alt={`La foto de ${autor}`} /> : <div className="av-admin-foto-vacia" aria-hidden="true" />}
      <figcaption className="pv-rotulo pv-c2">La foto de {autor}</figcaption>
    </figure>
  );
}
