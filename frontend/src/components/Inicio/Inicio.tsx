import { useEffect, useState } from "react";
import { AlarmClock, Banknote, CircleCheck, CircleDashed, FilePlus2, FileText, Hammer, History, ListChecks, X } from "lucide-react";
import { getBitacora, type LineaBitacora } from "../../api/auth";
import { useNavigate } from "react-router-dom";
import ConfiguracionInicial, { useConfiguracionInicial } from "./ConfiguracionInicial";
import { PlanEnElInicio, SedeSinPagarEnElInicio } from "../Plan/PlanEnPantalla";
import { useArmazon } from "../../store/armazonStore";
import { fechaCorta } from "../../utils/propuesta";
import { diaEnColombia, horaEnColombia, hoyEnColombia } from "../../utils/canon";
import "./inicio.css";

/**
 * Inicio (rediseño UX 2026-10, etapa 3): lo que pide atención hoy en la sede,
 * en una pantalla. Cuatro cifras que llevan a su módulo, lo que vence hoy con
 * su acción, y lo último que pasó.
 *
 * No calcula nada: cada cifra y cada fila le llegan de la pantalla comercial
 * (`DashboardView`), que es la que ya las cuenta para Indicadores y para
 * «Para revisar». Así el Inicio y los Indicadores no pueden decir dos cosas.
 * Quien trabaja en la tienda no ve plata: su cuarta cifra son los espacios
 * disponibles, y no ve la bitácora (es de administración).
 *
 * Reorganización del flujo (2026-11-24): quien trabaja en la tienda hace su
 * trabajo desde acá. «Pendientes de hoy» le lista cada montaje por resolver
 * (`montajes`: los que cuenta «Montajes por resolver») con el botón que esa
 * fila tiene en Montajes —«Registrar montaje», «Ver registro», «Ver qué
 * corregir», «Ver la guía»—, que abre ahí mismo la ventana de Montajes. Antes
 * había que ir a Montajes, filtrar y abrir el formulario. Sin plata: ni la
 * fila ni lo que abre la llevan.
 *
 * Organización por rol (2026-11-24, pedido del dueño): el Inicio de quien
 * administra ES el plano de su sede. De arriba abajo: las cifras del día; el
 * plano con su clave (libre, reservado, vendido, vendido en parte y lo que no
 * se vende) y, al tocar un mueble, su ficha al lado —sin nada elegido, ahí va
 * «Pendientes de hoy»—; «Cuándo se libera cada espacio»; y «Actividad
 * reciente». El plano, la ficha y la escalera los arma la pantalla comercial:
 * son los mismos de Indicadores › Plano y de Contratos (`plano`, `libera`).
 * Quien trabaja en la tienda sigue con su lista.
 */

const ICONO = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export interface FilaDeHoy {
  clave: string;
  /** Qué es («Vencidos», «Ventas por cargar»…). */
  titulo: string;
  /** El espacio, si el aviso tiene uno. */
  codigo: string | null;
  /** Cuándo: «venció hace 3 días», «hoy»… */
  cuando: string | null;
  accion: { texto: string; onClick: () => void };
  /** Abrir la ficha del espacio (tocar el código). */
  onFicha?: () => void;
}

export interface CifrasDelInicio {
  /** Los que corren hoy (las filas de «Vigentes hoy»). */
  contratos: number;
  /** Firmados que todavía no empezaron. */
  firmados: number;
  porVencer: number;
  /** La misma cuenta que los filtros de Montajes (`montajesPorResolver`):
   *  lo sin reporte que ya corre o empieza en 7 días, lo que no se pudo montar
   *  y lo que hay que corregir. */
  montajesPorResolver: { sinMontar: number; noRealizado: number; corregir: number; total: number };
  /** Sólo quien administra. */
  canonDelMes: number | null;
  disponibles: number;
}

function pesos(n: number): string {
  return "$ " + Math.round(n).toLocaleString("es-CO");
}

/** Cuándo pasó: la hora si fue hoy, si no el día («21 nov 2026»). Las dos,
 *  de Colombia (`diaEnColombia`): de 7 p. m. a medianoche el día UTC ya es
 *  mañana. */
function horaDe(iso: string): string {
  const dia = diaEnColombia(iso);
  if (dia !== hoyEnColombia()) return fechaCorta(dia);
  return horaEnColombia(iso);
}

function Tarjeta({ icono, rotulo, definicion, valor, nota, alarma = false, accion }: {
  icono: React.ReactNode;
  rotulo: string;
  /** Qué cuenta, dicho entero: va en el `title` del rótulo. */
  definicion: string;
  valor: string;
  nota?: string;
  alarma?: boolean;
  accion?: { texto: string; onClick: () => void };
}) {
  return (
    <section className="ini-tarjeta" data-cifra-inicio={rotulo}>
      <h3 title={definicion}>{icono}{rotulo}</h3>
      <div className={"valor" + (alarma ? " alarma" : "")}>{valor}</div>
      {nota && <p className="nota">{nota}</p>}
      {accion && (
        <button type="button" className="ini-link" onClick={accion.onClick}>{accion.texto}</button>
      )}
    </section>
  );
}

export default function Inicio({
  esAdmin, sede, nombre, cifras, filasDeHoy, montajes = [], aviso = null, cuentaHoy, totalPendientes,
  onNuevoContrato, onVerTabla, onVerPorVencer, onVerMontajes, onVerIndicadores, onVerPendientes, onTarifas,
  plano, libera = null,
}: {
  /** El plano de la sede (la tarjeta de Indicadores › Plano) y la ficha del
   *  mueble elegido, que va al lado en el lugar de «Pendientes de hoy». Sólo
   *  quien administra. */
  plano?: { mapa: React.ReactNode; ficha: React.ReactNode | null };
  /** «Cuándo se libera cada espacio», el panel de Contratos. */
  libera?: React.ReactNode;
  esAdmin: boolean;
  sede: string;
  nombre: string | null;
  cifras: CifrasDelInicio;
  filasDeHoy: FilaDeHoy[];
  /** Los montajes por resolver de quien trabaja en la tienda, cada uno con
   *  el botón de su fila de Montajes. Van todos, después de lo de hoy. */
  montajes?: FilaDeHoy[];
  /** Lo que se acaba de hacer desde acá («Listo: PUN-02 quedó reportado como
   *  montado.»), con su cierre. */
  aviso?: { texto: string; onCerrar: () => void } | null;
  cuentaHoy: number;
  totalPendientes: number;
  onNuevoContrato?: () => void;
  onVerTabla: () => void;
  onVerPorVencer: () => void;
  onVerMontajes: () => void;
  onVerIndicadores: () => void;
  onVerPendientes: () => void;
  /** Configuración inicial › Definir las tarifas. */
  onTarifas?: () => void;
}) {
  // La configuración inicial (etapa 8): mientras se muestra, su siguiente paso
  // es la única acción amarilla de la pantalla y «Nuevo contrato» cede el amarillo.
  const config = useConfiguracionInicial(esAdmin);
  const navigate = useNavigate();
  const irPaso = (d: string) => {
    const a = useArmazon.getState();
    if (d === "ajustes-sede") a.abrirAjustes("sede");
    else if (d === "ajustes-avisos") a.abrirAjustes("avisos");
    else if (d === "ajustes-equipo") a.abrirAjustes("equipo");
    else if (d === "plano") navigate("/plano");
    else if (d === "tarifas") onTarifas?.();
    else onNuevoContrato?.();
  };
  // Lo último que pasó: la bitácora, sólo para quien administra (el servidor
  // también lo exige). Se pide al entrar; sin ella el Inicio igual sirve.
  const [actividad, setActividad] = useState<LineaBitacora[] | null>(null);
  useEffect(() => {
    if (!esAdmin) return;
    let vivo = true;
    // Los ingresos llenan la bitácora y no son trabajo: acá va lo que se hizo.
    getBitacora({ limite: 40 })
      .then((l) => { if (vivo) setActividad(l.filter((x) => !x.accion.startsWith("login.")).slice(0, 8)); })
      .catch(() => { if (vivo) setActividad([]); });
    return () => { vivo = false; };
  }, [esAdmin]);

  const visibles = filasDeHoy.slice(0, 8);
  /** Lo que el panel tiene para hacer hoy: los avisos y los montajes. */
  const deHoy = cuentaHoy + montajes.length;
  const fila = (f: FilaDeHoy) => (
    <li key={f.clave}>
      <div className="que">
        <span className="tit">{f.titulo}</span>
        {(f.codigo || f.cuando) && (
          <span className="det">
            {f.codigo && (f.onFicha
              ? <button type="button" className="codigo" onClick={f.onFicha} title="Abrir la ficha del espacio">{f.codigo}</button>
              : <span className="codigo">{f.codigo}</span>)}
            {f.codigo && f.cuando && " · "}
            {f.cuando}
          </span>
        )}
      </div>
      <button type="button" className="btn-s" onClick={f.accion.onClick}>{f.accion.texto}</button>
    </li>
  );
  const panelPendientes = (
    <section className="ini-panel" data-pendientes-de-hoy>
      <header>
        {/* Sin «· 0» al lado de «Ver los 2»: se contradecían (2026-11-22). */}
        <h2>Pendientes de hoy{deHoy > 0 ? ` · ${deHoy}` : ""}</h2>
        {totalPendientes > 0 && (
          <button type="button" className="ini-link" onClick={onVerPendientes}>
            {totalPendientes === 1 ? "Ver el pendiente" : `Ver los ${totalPendientes}`}
          </button>
        )}
      </header>
      {visibles.length === 0 && montajes.length === 0 ? (
        <p className="vacio">
          {totalPendientes > 0
            ? `Nada con fecha límite hoy; en Pendientes ${totalPendientes === 1 ? "hay 1 para mirar" : `hay ${totalPendientes} para mirar`}.`
            : "Nada con fecha límite hoy."}
        </p>
      ) : (
        <ul className="ini-lista">
          {visibles.map(fila)}
          {montajes.map(fila)}
        </ul>
      )}
      {filasDeHoy.length > visibles.length && (
        <button type="button" className="ini-link mas" onClick={onVerPendientes}>
          y {filasDeHoy.length - visibles.length} más de hoy
        </button>
      )}
    </section>
  );
  // La bitácora es de administración: quien trabaja en la tienda no la ve.
  const panelActividad = esAdmin ? (
    <section className="ini-panel" data-actividad>
      <header>
        <h2><History {...ICONO} /> Actividad reciente</h2>
      </header>
      {actividad === null ? (
        <p className="vacio">Cargando…</p>
      ) : actividad.length === 0 ? (
        <p className="vacio">Todavía no hay movimientos.</p>
      ) : (
        <ul className="ini-actividad">
          {actividad.map((l) => (
            <li key={l.id}>
              <span className="tit">{l.titulo}</span>
              {(l.texto ?? l.detalle) && <span className="det">{l.texto ?? l.detalle}</span>}
              <time dateTime={l.at}>{horaDe(l.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : null;
  return (
    <div className="inicio" data-inicio>
      <header className="ini-cab">
        <div>
          <h1>Hola{nombre ? `, ${nombre}` : ""}</h1>
          <p>Esto es lo que pide atención hoy en {sede}.</p>
        </div>
        <div className="der">
          <span className="hoy">Hoy, {fechaCorta(hoyEnColombia())}</span>
          {config.pendiente && !config.visible && (
            <button type="button" className="ini-nuevo-sec ini-nuevo" onClick={config.mostrar} data-continuar-configuracion>
              <ListChecks {...ICONO} /> Configuración {config.hechos} de {config.pasos.length} · Continuar
            </button>
          )}
          {onNuevoContrato && (
            <button type="button" className={config.visible ? "ini-nuevo-sec ini-nuevo" : "btn-principal ini-nuevo"} onClick={onNuevoContrato}>
              <FilePlus2 {...ICONO} /> Nuevo contrato
            </button>
          )}
        </div>
      </header>

      <PlanEnElInicio esAdmin={esAdmin} />
      <SedeSinPagarEnElInicio esAdmin={esAdmin} />

      {/* Lo que se acaba de registrar desde acá: sin esto se volvía al Inicio
          sin ninguna señal de que el reporte entró. */}
      {aviso && (
        <div role="status" className="ind-aviso" data-aviso-del-inicio>
          <CircleCheck {...ICONO} />
          <span>{aviso.texto}</span>
          <button type="button" className="btn-s" aria-label="Cerrar el aviso" onClick={aviso.onCerrar}>
            <X {...ICONO} />
          </button>
        </div>
      )}

      {config.visible && (
        <ConfiguracionInicial pasos={config.pasos} hechos={config.hechos} onIr={irPaso} onOcultar={config.ocultar} />
      )}

      <div className="ini-tarjetas">
        <Tarjeta
          icono={<FileText {...ICONO} />}
          rotulo="Contratos activos"
          definicion="Contratos que corren hoy en la sede, incluidas las partes vendidas por separado."
          valor={String(cifras.contratos)}
          nota={cifras.firmados > 0 ? `y ${cifras.firmados} firmado${cifras.firmados === 1 ? "" : "s"} que todavía no empieza${cifras.firmados === 1 ? "" : "n"}` : undefined}
          accion={{ texto: "Ver cuáles son", onClick: onVerTabla }}
        />
        <Tarjeta
          icono={<AlarmClock {...ICONO} />}
          rotulo="Por vencer (30 días)"
          definicion="Contratos con proveedor que terminan en los próximos 30 días."
          valor={String(cifras.porVencer)}
          // Quien no administra no renueva: le toca avisar, no «actuar».
          nota={cifras.porVencer > 0 ? (esAdmin ? "Requieren acción" : "Avísale a quien administra") : "Nada vence este mes"}
          alarma={cifras.porVencer > 0}
          accion={cifras.porVencer > 0 ? { texto: "Ver cuáles", onClick: onVerPorVencer } : undefined}
        />
        <Tarjeta
          icono={<Hammer {...ICONO} />}
          rotulo="Montajes por resolver"
          definicion="Contratos y planogramas sin reporte que ya corren o empiezan en 7 días o menos (Montajes › Sin montar), más los que no se pudieron montar (Montajes › No se pudo) y los que se montaron y no coinciden (Montajes › Hay que corregir). Lo que empieza después está en Montajes › Más adelante."
          valor={String(cifras.montajesPorResolver.total)}
          nota={cifras.montajesPorResolver.total > 0 ? [
            cifras.montajesPorResolver.sinMontar > 0 && `${cifras.montajesPorResolver.sinMontar} sin montar`,
            cifras.montajesPorResolver.noRealizado > 0 && `${cifras.montajesPorResolver.noRealizado} ${cifras.montajesPorResolver.noRealizado === 1 ? "no se pudo montar" : "no se pudieron montar"}`,
            cifras.montajesPorResolver.corregir > 0 && `${cifras.montajesPorResolver.corregir} para corregir`,
          ].filter(Boolean).join(" · ") : undefined}
          accion={{ texto: "Ver montajes", onClick: onVerMontajes }}
        />
        {esAdmin && cifras.canonDelMes !== null ? (
          <Tarjeta
            icono={<Banknote {...ICONO} />}
            rotulo="Canon del mes"
            definicion="Lo que pagan al mes los contratos vigentes hoy: el valor de cada contrato repartido en sus meses, más lo cargado de los que cobran por % de las ventas. Es la suma de Indicadores › Contratos › Vigentes hoy."
            valor={pesos(cifras.canonDelMes)}
            accion={{ texto: "Ver de dónde sale", onClick: onVerIndicadores }}
          />
        ) : (
          <Tarjeta
            icono={<CircleDashed {...ICONO} />}
            rotulo="Disponibles hoy"
            definicion="Caras que se pueden contratar hoy: sin contrato ni reserva."
            valor={String(cifras.disponibles)}
            accion={{ texto: "Ver cuáles son", onClick: onVerIndicadores }}
          />
        )}
      </div>

      {plano && esAdmin ? (
        <>
          <div className="supervisar-hoja ini-plano" data-plano-del-inicio data-ficha={plano.ficha ? true : undefined}>
            {plano.mapa}
            <div className="col-revisar">{plano.ficha ?? panelPendientes}</div>
          </div>
          {libera}
          {panelActividad}
        </>
      ) : (
        <div className={"ini-dos" + (esAdmin ? "" : " solo")}>
          {panelPendientes}
          {panelActividad}
        </div>
      )}
    </div>
  );
}
