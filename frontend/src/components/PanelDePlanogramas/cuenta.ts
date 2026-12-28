import { useEffect, useState } from "react";
import { leerElPanel } from "../../api/panelDePlanogramas";
import type { PanelDeLaSede } from "../../utils/resumenDeSede";
import { nombreDeLaCara, tableroDePlanogramas, type CaraDelPanel } from "./planogramas";

/**
 * «Te toca a ti» del Panel de planogramas de una sede, para la insignia de la
 * pestaña y «Tus sedes» (etapa 5 E): la MISMA cuenta que la columna del panel
 * (`tableroDePlanogramas`), caras y no avisos. El panel avisa cuando algo
 * cambia (`avisarQueCambioElPanel`) y se vuelve a leer.
 */

const EVENTO = "recabra:panel-de-planogramas";

export function avisarQueCambioElPanel(sede: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENTO, { detail: sede }));
}

export function cuentaDeLasCaras(caras: readonly CaraDelPanel[], hoy: string): PanelDeLaSede {
  const t = tableroDePlanogramas(caras, hoy, "quien monta");
  return { n: t.tu.length, primeros: t.tu.slice(0, 3).map((x) => ({ clave: x.cara.codigo_cara, nombre: x.cara.nombre, frase: x.frase })) };
}

export function useCuentaDelPanelDePlanogramas(sede: string, activo: boolean): PanelDeLaSede | null {
  const [cuenta, setCuenta] = useState<PanelDeLaSede | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) return;
    const k = (e: Event) => { if (!(e as CustomEvent).detail || (e as CustomEvent).detail === sede) setVuelta((x) => x + 1); };
    window.addEventListener(EVENTO, k);
    return () => window.removeEventListener(EVENTO, k);
  }, [activo, sede]);
  useEffect(() => {
    if (!activo || !sede) { setCuenta(null); return; }
    let vivo = true;
    leerElPanel(sede).then((d) => {
      if (!vivo) return;
      const caras = d.caras.map((c) => ({ ...c, nombre: nombreDeLaCara(c), recordadoHoy: false }));
      setCuenta(cuentaDeLasCaras(caras, d.hoy));
    }).catch(() => { if (vivo) setCuenta(null); });
    return () => { vivo = false; };
  }, [activo, sede, vuelta]);
  return cuenta;
}
