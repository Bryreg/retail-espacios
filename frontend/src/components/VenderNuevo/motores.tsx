/**
 * Los MOTORES de la venta: un `useContrato` (el motor de Vender de siempre:
 * precios, partes, porcentajes, la revisión del servidor y el guardado) por
 * cada pedido de «Tu venta» (`agrupar.ts`: proveedor, marca, correo y fechas).
 *
 * Van encadenados —cada nivel monta el siguiente— para que la pantalla los
 * reciba TODOS en el mismo dibujo, sin efectos que los copien hacia arriba. La
 * clave de cada nivel es estable (el pedido común es siempre `comun`; los
 * demás, por el primer mueble que los formó): escribir el proveedor común no
 * vuelve a montar nada. Lo que un motor tiene que recordar si se vuelve a
 * montar (los precios tocados a mano, cómo se lee cada precio, el % de cada
 * cara) queda en `memoria`, que la pantalla le pasa como semilla.
 */
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useContrato, type ArgsContrato, type Contrato, type ResumenContrato, type SemillaContrato } from "../Contrato/Contrato";
import { useSesionDeVenta, type SesionDeVenta } from "../Contrato/sesionDeVenta";
import type { ModoPrecio } from "../../api/vender";
import type { Grupo } from "./agrupar";

export interface Motor {
  id: string;
  grupo: Grupo;
  c: Contrato;
  sesion: SesionDeVenta;
}

export interface Memoria {
  valores: Record<string, string>;
  modos: Record<string, ModoPrecio>;
  porcentajes: Record<string, number>;
}

/** Lo común a toda la venta, que cada motor sigue. */
export interface AjustesComunes {
  sede: string;
  nota: string;
  cobro: { modo: "fijo" } | { modo: "ventas"; texto: string; corte: "mensual" | "al_final" };
  /** Cómo se lee el precio de cada línea: «Total» o «Mensual». */
  modoPrecio: ModoPrecio;
  caduca: string;
  /** Renovar o editar: lo de la semilla que no es de un pedido. */
  semilla: SemillaContrato | null;
  /** Editar el contrato entero (2026-12-31): la semilla de CADA pedido (su
   *  «Editar contrato»). Sin esto, la semilla va al pedido común. */
  semillaDe?: (g: Grupo & { id: string }) => SemillaContrato | null;
}

export interface ArgsDeLosMotores {
  grupos: (Grupo & { id: string })[];
  ajustes: AjustesComunes;
  memoria: React.MutableRefObject<Memoria>;
  base: Pick<ArgsContrato, "ocupacionDe" | "onQuitar" | "onCambiarCara" | "onCambiarParte" | "planoPendiente">;
  alGuardar: (id: string, r: ResumenContrato) => void;
  children: (motores: Motor[]) => ReactNode;
}

export function Motores(props: ArgsDeLosMotores) {
  return <Nivel {...props} i={0} antes={[]} />;
}

function Nivel(props: ArgsDeLosMotores & { i: number; antes: Motor[] }) {
  const { grupos, i, antes, children } = props;
  const g = grupos[i];
  if (!g) return <>{children(antes)}</>;
  return <UnMotor key={g.id} {...props} g={g} />;
}

function UnMotor(props: ArgsDeLosMotores & { i: number; antes: Motor[]; g: Grupo & { id: string } }) {
  const { g, ajustes, memoria, base, alGuardar, grupos, i, antes } = props;

  // La semilla se arma UNA vez, al montar: el motor la lee en su estado inicial.
  const semilla = useMemo((): SemillaContrato => {
    const m = memoria.current;
    const s = ajustes.semillaDe ? ajustes.semillaDe(g) : g.comun ? ajustes.semilla : null;
    return {
      ...(s ?? {}),
      id: s?.id ?? g.id,
      proveedor: g.proveedor,
      correo: g.correo,
      marca: g.marca,
      desde: g.desde,
      hasta: g.hasta,
      valores: { ...m.valores, ...(s?.valores ?? {}) },
      modos: { ...m.modos, ...(s?.modos ?? {}) },
      porcentajes: { ...m.porcentajes, ...(s?.porcentajes ?? {}) },
      cobro: ajustes.cobro,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const c = useContrato({
    espacios: g.espacios,
    sede: ajustes.sede,
    rango: null,
    semilla,
    ocupacionDe: base.ocupacionDe,
    onQuitar: base.onQuitar,
    onCambiarCara: base.onCambiarCara,
    onCambiarParte: base.onCambiarParte,
    onGuardado: (r) => alGuardar(g.id, r),
    planoPendiente: g.comun ? base.planoPendiente : null,
  });

  // ── Lo de la pantalla, al motor ────────────────────────────────────────
  useEffect(() => { if (c.proveedor !== g.proveedor) c.setProveedor(g.proveedor); }, [g.proveedor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.marca !== g.marca) c.setMarca(g.marca); }, [g.marca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.correo !== g.correo) c.setCorreo(g.correo); }, [g.correo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.desde !== g.desde) c.setDesde(g.desde); }, [g.desde]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.hasta !== g.hasta) c.setHasta(g.hasta); }, [g.hasta]); // eslint-disable-line react-hooks/exhaustive-deps
  // La nota interna no viaja al editar (Vender lo mira el proveedor).
  useEffect(() => { if (!c.edita && c.nota !== ajustes.nota) c.setNota(ajustes.nota); }, [ajustes.nota]); // eslint-disable-line react-hooks/exhaustive-deps
  const cobro = ajustes.cobro;
  useEffect(() => {
    if (c.cobroModo !== cobro.modo) c.setCobroModo(cobro.modo);
    if (cobro.modo === "ventas") {
      if (c.ventasTexto !== cobro.texto) c.setVentasTexto(cobro.texto);
      if (c.corte !== cobro.corte) c.setCorte(cobro.corte);
    }
  }, [cobro.modo, cobro.modo === "ventas" ? cobro.texto : "", cobro.modo === "ventas" ? cobro.corte : ""]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c.caduca !== ajustes.caduca) c.setCaduca(ajustes.caduca); }, [ajustes.caduca, c.lineas.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Total | Mensual» es de toda la venta: la línea que entra lo sigue.
  useEffect(() => {
    if (cobro.modo === "ventas") return;
    for (const l of c.lineas) {
      if (l.sinElegir || (l.tipo === "pc" && l.pb <= 0)) continue;
      if (l.modo !== ajustes.modoPrecio) c.cambiarModo(l.clave, ajustes.modoPrecio);
    }
  }, [ajustes.modoPrecio, c.lineas, cobro.modo]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Lo del motor, a la memoria (sin volver a dibujar nada) ─────────────
  const memo = useRef(memoria);
  memo.current = memoria;
  useEffect(() => {
    const m = memo.current.current;
    for (const l of c.lineas) {
      m.modos[l.clave] = l.modo;
      if (c.tocado(l.clave)) m.valores[l.clave] = l.valor;
      if (l.tipo === "pc" && l.pb > 0) m.porcentajes[l.codigoCara] = l.pb;
    }
  });

  const sesion = useSesionDeVenta(c.proveedor);
  const motor: Motor = { id: g.id, grupo: g, c, sesion };
  return <Nivel {...props} grupos={grupos} i={i + 1} antes={[...antes, motor]} />;
}
