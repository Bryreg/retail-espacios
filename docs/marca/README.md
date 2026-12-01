# El logo de RECABRA

Elegido por el dueño el 2026-12-01: **los bloques en el hexágono** (la página 2
de su archivo de Illustrator, `RECABRA`). Tres bloques —rojo, verde y amarillo—
vistos desde arriba, dentro de un contorno abierto, y el nombre al lado.

| Archivo | Qué es | Dónde va |
|---|---|---|
| `logo-fondo-claro.svg` | El símbolo y el nombre, en el azul de la marca | Sobre fondos claros |
| `logo-fondo-oscuro.svg` | Lo mismo, con el contorno y las letras en blanco | Sobre fondos oscuros |
| `simbolo-fondo-claro.svg`, `simbolo-fondo-oscuro.svg` | Sólo el símbolo | Donde no entra el nombre |
| `nombre-fondo-claro.svg`, `nombre-fondo-oscuro.svg` | Sólo el nombre | — |
| `icono.svg` | Los tres bloques, sin el contorno, sobre una ficha oscura | El ícono de la pestaña y del celular |

## Colores

| Color | Valor | Qué pinta |
|---|---|---|
| Azul de la marca | `#232958` | El contorno y las letras, sobre claro |
| Rojo | `#EB5844` | Un bloque |
| Verde | `#01A872` | Un bloque |
| Amarillo | `#FABA1B` | Un bloque |
| Verde agua | `#44B493` | El triángulo de la «A» |
| Fondo del ícono | `#04070A` | La ficha del ícono |

## Qué viene del archivo del dueño y qué no

Del archivo sale, sin tocar: los tres bloques, el contorno, las letras, el
triángulo y sus colores (la versión para fondo claro).

Dos piezas son **adaptaciones hechas al ponerlo en la app**, que el dueño
aprobó. Si su diseñador hace las suyas, se reemplazan:

1. **La versión para fondo oscuro**: el contorno y las letras en blanco. El
   archivo sólo traía los bloques sobre claro.
2. **El ícono**: los tres bloques sin el contorno, sobre la ficha oscura del
   ícono anterior. Con el contorno, a 16 px se volvía un borrón.

El archivo traía además otro símbolo (un rombo con una «A» sobre una «V», para
fondo oscuro) y un borrador del nombre en amarillo, cortado: no se usan.

## Dónde está en el código

- Los trazos: `frontend/src/components/Marca/trazos.ts` (no se dibujan a mano).
- El componente de la app: `frontend/src/components/Marca/Logo.tsx` y su
  `marca.css`. El contorno y las letras toman `--marca-tinta` (`tema.css` en la
  app, `landing.css` en la página pública).
- La portada: `Marca`, en `frontend/src/pages/Landing/Landing.tsx`. Las páginas
  de contenido recortan el logo de la portada ya dibujada
  (`frontend/scripts/sitio/generar.mjs`).
- El ícono: `frontend/public/favicon.svg`. Los PNG salen de él con
  `node scripts/generar-iconos.mjs`; la imagen que sale al compartir el enlace,
  con `node scripts/generar-og.mjs` (ver el comentario de cada guion).
