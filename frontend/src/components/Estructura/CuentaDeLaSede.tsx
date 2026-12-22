import { Component, Suspense, lazy, type ReactNode } from "react";
import type { CuentaDeSede } from "../../utils/resumenDeSede";

const DashboardView = lazy(() => import("../../pages/DashboardView"));

/** Si la cuenta de una sede falla, la fila dice «sin datos» y nada más: no
 *  tumba «Tus sedes» ni la barra de la sede. */
class SinRuido extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(error: unknown) { console.warn("[RECABRA] La cuenta de una sede no se pudo hacer", error); }
  render() { return this.state.fallo ? null : this.props.children; }
}

const nada = () => {};

/**
 * La cuenta de UNA sede (diseño nuevo, etapa 1): la pantalla comercial de
 * siempre, montada sin dibujar para esa sede (`soloLaCuenta` + `sedeFija`), que
 * le pasa a `alContar` lo que la fila de «Tus sedes» o las insignias de la
 * barra de la sede dicen. No inventa ninguna cuenta: son las de adentro.
 * `alContar` tiene que ser la misma función entre un dibujo y otro.
 */
export default function CuentaDeLaSede({ sede, alContar }: { sede: string; alContar: (c: CuentaDeSede) => void }) {
  return (
    <SinRuido>
      <Suspense fallback={null}>
        <DashboardView soloLaCuenta sedeFija={sede} alContar={alContar} modo="supervisar" onDisenarPlano={nada} />
      </Suspense>
    </SinRuido>
  );
}
