import type { UnifiedFixture } from "../../types/fixtures";
import { comoSeVendeLaFicha, textoDeComoSeVende } from "../../utils/partes";

/**
 * «Empezar copiando el plano de EJEMPLO» (ronda 20, decisión 3 A): cada mueble
 * llega con su ficha física entera —alto, color, entrepaños, módulo y cómo se
 * vende, también por participación— y sin nada comercial. Esto es lo que la
 * ficha del mueble elegido dice que llegó («Lo que llegó de EJEMPLO»). Puro:
 * lo prueba `probar-ronda20`.
 */
export interface LoQueLlegoDeEjemplo {
  /** «150 cm». */
  alto: string;
  /** Los entrepaños de su ficha, si los dice. */
  entrepanos: number | null;
  /** «Por participación (%)», «Entera o por puertas (3)», «Entera». */
  como: string;
}

const cm = (m: number) => String(Math.round(m * 1000) / 10).replace(".", ",");
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cómo se vende un mueble del plano, dicho para la ficha: la participación
 *  por su nombre, el resto como lo dice «Mis muebles». */
export function comoSeVendeElMueble(f: Pick<UnifiedFixture, "type" | "partes" | "entrepanos">): string {
  if (f.partes?.division === "participacion") return "Por participación (%)";
  const como = comoSeVendeLaFicha({ tipo: f.type, partes: f.partes ?? null, entrepanos: f.entrepanos ?? null });
  const texto = como ? textoDeComoSeVende(como) : "";
  return texto ? conMayuscula(texto) : "Entera";
}

export function loQueLlegoDeEjemplo(f: UnifiedFixture): LoQueLlegoDeEjemplo {
  return {
    alto: `${cm(f.h)} cm`,
    entrepanos: typeof f.entrepanos === "number" ? f.entrepanos : null,
    como: comoSeVendeElMueble(f),
  };
}
