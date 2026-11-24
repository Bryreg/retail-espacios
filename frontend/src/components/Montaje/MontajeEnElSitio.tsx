import { useEffect, useMemo } from "react";
import Cajon from "../Armazon/Cajon";
import VerificarMontaje from "./VerificarMontaje";
// Las MISMAS piezas de Montajes: el formulario conectado a la sesión y el
// espacio armado desde el plano. Nada se copia: se importa de la pantalla.
import { FormularioDelTablero, fixturesDeSede, pendienteDelCodigo } from "../../pages/MountView";
import type { MountConfirmation } from "../../api/mounts";
import { useFixtureStore } from "../../store/fixtureStore";
import { selectIsAdmin, useAuthStore } from "../../store/authStore";
import { reporteDelContrato, reportesPorCodigo } from "../../utils/montajeDelContrato";
import { textoDelMontajeRegistrado } from "../../utils/montajes";
import { codigoParaLeer } from "../../utils/codigoParaLeer";

/**
 * El montaje de UN contrato, abierto donde está la persona (reorganización
 * del flujo, 2026-11-24; decisión del dueño): la misma ventana que abre su
 * fila en Montajes, sin ir a Montajes.
 *
 * · Sin reporte de ese contrato: el formulario «Registrar montaje»
 *   (`FormularioDelTablero`, el de Montajes).
 * · Con reporte: «Verificar montaje» / «Resolver» / «Ver registro»
 *   (`VerificarMontaje`), con «Registrar de nuevo».
 *
 * La usan la bandeja de Pendientes (`enCajon`: el formulario va en un cajón
 * encima de la bandeja, como la ficha del espacio) y el Inicio de quien
 * trabaja en la tienda (el formulario ocupa la pantalla, como en Montajes).
 * No trae plata —el formulario y el registro no la tienen— ni estilos propios.
 * Baja a pedido, con el pedazo de Montajes.
 */
export default function MontajeEnElSitio({ codigo, reportes, registrando, enCajon = false, respuesta = null, onRegistrarDeNuevo, onRegistrado, onVerificado, onCerrar }: {
  /** «No coincide con la tienda» (2026-11-24): la ventana abre con la
   *  respuesta negativa ya marcada —«No pude» en el formulario, «No
   *  coincide» en el registro—. Se puede cambiar como siempre. */
  respuesta?: "no" | null;
  /** El código completo del contrato (`SEDE-PUN-02`, `SEDE-GON-01-PC1`). */
  codigo: string;
  /** Los reportes de montaje que la pantalla ya bajó. */
  reportes: MountConfirmation[];
  /** El formulario (si no, el registro). Lo lleva quien lo abre: sabe dónde
   *  dibujar cada cosa. Sin reporte de ese contrato, el formulario igual. */
  registrando: boolean;
  /** El formulario en un cajón encima de lo que hay (Pendientes). */
  enCajon?: boolean;
  /** «Registrar de nuevo» desde el registro. */
  onRegistrarDeNuevo: () => void;
  /** Se registró: el reporte y la frase «Listo: … quedó reportado…». */
  onRegistrado: (m: MountConfirmation, texto: string) => void;
  onVerificado: (m: MountConfirmation) => void;
  onCerrar: () => void;
}) {
  const fixturesBySede = useFixtureStore((s) => s.fixturesBySede);
  const nombresPropios = useFixtureStore((s) => s.catalogLabels);
  const estadoComercial = useFixtureStore((s) => s.estadoComercial);
  const isAdmin = useAuthStore(selectIsAdmin);
  const item = useMemo(
    () => pendienteDelCodigo(codigo, fixturesBySede, nombresPropios, estadoComercial),
    [codigo, fixturesBySede, nombresPropios, estadoComercial],
  );
  /** El reporte de ESTE contrato (no el del anterior sobre el mismo espacio). */
  const reporte = useMemo(
    () => (item ? reporteDelContrato(reportesPorCodigo(reportes), item.code, item.desde) : undefined),
    [item, reportes],
  );
  // El mueble ya no está en el plano: no hay nada que abrir.
  useEffect(() => { if (!item) onCerrar(); }, [item, onCerrar]);
  if (!item) return null;
  const titulo = codigoParaLeer(item.corto, item.doble);

  if (!reporte || registrando) {
    const formulario = (
      <FormularioDelTablero
        item={item}
        vecinos={fixturesDeSede(fixturesBySede, item.sede)}
        onCancel={onCerrar}
        modoInicial={respuesta === "no" ? "no_montado" : null}
        onSaved={(m) => onRegistrado(m, textoDelMontajeRegistrado(titulo, m.estado === "montado" ? "montado" : "no_montado"))}
      />
    );
    return enCajon
      ? (
        <Cajon etiqueta={`Registrar el montaje de ${titulo}`} sinCabecera capa={1} ancho={520} onCerrar={onCerrar}>
          {/* Del alto del cajón: el formulario rueda adentro y su barra de
              «Confirmar» queda pegada abajo, como en Montajes. */}
          <div style={{ display: "flex", flexDirection: "column", height: "100%" }} data-montaje-en-el-sitio>{formulario}</div>
        </Cajon>
      )
      : formulario;
  }
  return (
    <VerificarMontaje
      key={reporte.id}
      reporte={reporte}
      titulo={titulo}
      puedeVerificar={isAdmin}
      resultadoInicial={respuesta === "no" && isAdmin && reporte.estado === "montado" ? "no_coincide" : null}
      onCerrar={onCerrar}
      onVerificado={onVerificado}
      onRegistrarDeNuevo={onRegistrarDeNuevo}
    />
  );
}
