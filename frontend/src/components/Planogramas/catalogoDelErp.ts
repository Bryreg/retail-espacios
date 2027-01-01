import type { DestinoOut } from "../../api/planogramas";
import type { ProductoDelErp } from "../../api/integracion";

/** Una fila de «Del ERP» con el catálogo de tu ERP (ronda 20, decisión 7 A):
 *  el producto del catálogo, y el de la sede que ya lo usa (si lo hay). */
export interface FilaDelCatalogo {
  producto: ProductoDelErp;
  /** El producto de la sede con ese código del ERP. */
  deLaSede: DestinoOut | null;
  enLaCara: boolean;
}

/** Cruza lo que contestó el catálogo con los productos de la sede: cada uno
 *  sabe si ya está en la cara, si ya es de la sede o si es nuevo aquí. Puro:
 *  lo prueba `probar-ronda20`. */
export function filasDelCatalogo(productos: readonly ProductoDelErp[], biblioteca: readonly DestinoOut[], yaEnLaCara: ReadonlySet<number>): FilaDelCatalogo[] {
  const porCodigo = new Map(biblioteca.filter((d) => d.codigo_externo).map((d) => [String(d.codigo_externo).trim().toUpperCase(), d]));
  return productos.map((producto) => {
    const deLaSede = porCodigo.get(producto.id_externo.trim().toUpperCase()) ?? null;
    return { producto, deLaSede, enLaCara: !!deLaSede && yaEnLaCara.has(deLaSede.id) };
  });
}

