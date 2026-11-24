import Planometria, { textoDelAvisoDeMontaje } from "./Planometria";
import type { PorTerminar, ResultadoDeTerminar } from "../../utils/montajeDelContrato";

/**
 * Terminar la venta en «Contrato guardado» (reorganización del flujo,
 * 2026-11-24; decisión del dueño).
 *
 * Lo que le falta a lo recién guardado para que salga su aviso de montaje se
 * hace ACÁ, sin ir a Indicadores ni a Pendientes: la planometría de cada
 * espacio, con el mismo componente de la ficha (`Planometria`) y su mismo
 * mensaje de qué pasó con el aviso; y, en un porcentaje de cara, «Distribuir
 * la cara», que abre la distribución de siempre y vuelve a Contratos.
 *
 * ES LA ÚNICA PUERTA de Vender a las planometrías (`probar-vender`): el
 * formulario del contrato sigue sin campo de archivo —la planometría se carga
 * con el contrato ya hecho— y esto sólo se monta en «Contrato guardado», nunca
 * en una reserva ni en una edición. Sólo conoce los contratos que se acaban de
 * guardar (`porTerminar`): ninguno ajeno, ningún valor.
 *
 * No trae estilos propios: la nota (`nota-guardado`), el enlace (`enlace`) y
 * el código en mono son los de «Contrato guardado»; el campo, el de la ficha.
 */
export default function TerminarLaVenta({ porTerminar, onResuelto, onDistribuir }: {
  porTerminar: readonly PorTerminar[];
  /** Se adjuntó la planometría de ese contrato: qué pasó con su aviso. */
  onResuelto: (espacio: string, r: ResultadoDeTerminar) => void;
  /** «Distribuir la cara»: abre la distribución de esa cara. */
  onDistribuir?: (fixtureId: string, cara: "A" | "B") => void;
}) {
  if (porTerminar.length === 0) return null;
  return (
    <div data-terminar-la-venta>
      {porTerminar.map((p) => (p.falta === "planometria" ? (
        <div key={p.espacio} data-terminar="planometria">
          <p className="nota-guardado">
            <span className="mono">{p.visible}</span> · adjunta la planometría y sale el aviso de montaje. También se puede
            cargar después, en la ficha del espacio.
          </p>
          <div style={{ marginTop: 6 }}>
            <Planometria
              spaceCode={p.espacio}
              leaseId={p.contrato}
              isAdmin
              onCargada={(aviso) => onResuelto(p.espacio, aviso
                ? { texto: textoDelAvisoDeMontaje(aviso), salio: aviso.estado === "salio" && aviso.smtp_listo && aviso.montaje.length > 0 && !aviso.sede_de_ejemplo }
                : { texto: "La planometría quedó cargada.", salio: false })}
            />
          </div>
        </div>
      ) : p.hecho ? (
        <p key={p.espacio} className="nota-guardado" role="status" data-terminar="distribuida">{p.hecho}</p>
      ) : (
        <p key={p.espacio} className="nota-guardado" data-terminar="distribucion">
          <span className="mono">{p.visible}</span> · falta ubicarlo en la cara para que salga el aviso de montaje.
          {onDistribuir && (
            <>
              {" "}
              <button type="button" className="enlace" onClick={() => onDistribuir(p.fixtureId, p.cara)} data-distribuir-la-cara>
                Distribuir la cara
              </button>
            </>
          )}
        </p>
      )))}
    </div>
  );
}
