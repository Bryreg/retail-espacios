# RECABRA: el sistema en una página (prototipo 3)

Tres capas en `src/tokens.css`: **primitivo** (`--p-…`, el valor crudo) → **semántico** (`--c-…`, `--t-…`, `--e-…`: para qué sirve) → **componente** (`--boton-…`, `--campo-…`, `--tabla-…`). `src/app.css` usa sólo `var(--…)`: ningún px, hex, ms ni rgba suelto (revisado con un lector de valores sueltos: 0). Las únicas cifras fuera de tokens son los cortes de `@media` (CSS no acepta variables ahí) y la geometría de los dibujos SVG.

## Letra: IBM Plex Sans, 7 tamaños y 4 pesos

La letra que la app ya eligió con procedencia (`docs/ESTADO.md` › «La identidad, elegida»). Va incrustada: se ve igual sin internet.

| Token | Tamaño / interlineado | Para qué |
|---|---|---|
| `--t-rotulo` | 12 / 16 | Mínimo absoluto: rótulos, ejes, códigos, encabezados de tabla |
| `--t-chico` | 13 / 18 | Secundario y detalle de filas |
| `--t-cuerpo` | 14 / 20 | Cuerpo, campos y botones |
| `--t-tarjeta` | 16 / 24 | Título de tarjeta; cuerpo en el celular |
| `--t-titulo` | 20 / 28 | El `h1` de cada pantalla (uno solo) |
| `--t-cifra` | 24 / 32 | Cifra de indicador y conteo de etapa |
| `--t-protagonista` | 32 / 40 | La cifra protagonista: valor contratado, total de ventas |

Pesos 400, 500, 600 y 700. Cifras tabulares en toda la app. Sin mayúsculas espaciadas ni monoespaciada: el código va detrás del nombre, en 12 px y `#606A7E`.

## Espacio: 4 · 8 · 12 · 16 · 24 · 32 · 48

Margen de página 24 (16 en el celular). Relleno de tarjeta 16 (24 en la principal). Entre tarjetas 16 o 24. Entre rótulo y campo 4, entre campos 16. Medido en las 75 capturas: ningún relleno, margen ni separación fuera de la escala.

## Color y contraste

| Uso | Par | Contraste |
|---|---|---|
| Tinta (texto principal, acción principal) | `#0F172A` sobre `#FFFFFF` | 17,85:1 |
| Texto 2 | `#546072` sobre `#FFFFFF` / fondo `#F6F7F9` | 6,38:1 / 5,95:1 |
| Texto 3 (el más claro permitido) | `#606A7E` sobre `#FFFFFF` / `#F6F7F9` | 5,44:1 / 5,08:1 |
| Borde de controles | `#7D8696` sobre `#FFFFFF` / `#F6F7F9` | 3,67:1 / 3,42:1 |
| **Libre** | `#047857`; sobre su tinte `#E7F3EF` | 5,48:1; 4,82:1 |
| **Vendido** | `#B42318`; sobre su tinte `#FBEAE8` | 6,57:1; 5,65:1 |
| **Vendido en parte** | relleno `#DD6B20`; texto `#9A4A0F` sobre `#FCEFE6` | 3,39:1; 5,54:1 |
| **Apartado** (el único azul) | relleno `#1D6FD8`; texto `#175CD3` sobre `#E8F0FC` | 4,86:1; 5,22:1 |
| Peligro (borrar) y «vence en ≤ 7 días» | `#B42318` | 6,57:1 |

Validador de `dataviz` sobre los 4 estados: **ALL CHECKS PASS** (peor caso ΔE 8,4 en deuteranopía). Por eso **cada estado lleva forma además de color**, igual en el plano, la leyenda, las barras y las insignias: libre = relleno liso y círculo; libre solo una parte = lunares y triángulo; vendido = trama diagonal y cuadrado; apartado = contorno discontinuo; vendido en parte = relleno parcial y medio círculo; elegido = blanco por todas sus caras, borde de 3 px y ✓. Sin ámbar, oro ni ocre.

**Productos (planogramas y marcas)**, aparte de los estados: violeta `#6D28D9` (texto blanco 7,10:1), cian `#0891B2` (texto tinta 4,85:1), fucsia `#86198F` (blanco 8,24:1) y pervinca `#5B6BB0` (blanco 5,03:1). Validador de `dataviz` sobre los cuatro, en el orden de la cara: **ALL CHECKS PASS** (luz, croma ≥ 0,10, ΔE entre vecinos 8,9 en deuteranopía y 17,9 en visión normal, todos ≥ 3:1 contra blanco). Ninguno es gris, así que no se confunde con «resto de la sala». Número y nombre siempre escritos dentro del bloque.

**«Libre solo una parte»** tiene forma propia: triángulo en el rótulo y la insignia, y lunares verdes en el mueble (no rayas, que con daltonismo se confunden con la trama de lo vendido).

## Componentes

| Componente | Medidas |
|---|---|
| Botón | 32 (en filas y tarjetas), 40 (por defecto), 48 (cierre del asistente y todo botón en el celular). Radio 8, 14 px, peso 600. Principal en tinta; secundario blanco con borde `#7D8696`; fantasma; peligro en rojo con confirmación o «Deshacer». Una acción principal por zona. `<button>` para hacer, `<a>` para ir. |
| Enlace de acción | Subrayado, objetivo de 24 px de alto como mínimo (44 en el celular). |
| Campo | 40 de alto (44 en el celular), rótulo arriba, ayuda abajo, error en rojo con ícono y `aria-describedby`. |
| Fila de mueble del contrato | Una fila de 40: código (84), fechas, proveedor, valor y lápiz de 32 («Cambiar GON-03·A»). Lo propio en negrita; choque con borde rojo de 2 y una línea de motivo. En el celular, tarjeta de 2 líneas con lápiz de 44. Más de 6 muebles: la lista se desplaza dentro de su caja (4 filas y media a la vista). |
| Miniatura de sede | El plano isométrico de Vender en pequeño (`--mini-sede`: 200 a 280 px de ancho), sin rótulos, con la forma y el color de cada estado; la leyenda con los números va al lado. Es un enlace «Entrar a …». Sin plano: recuadro punteado «Sin plano todavía» con «Diseñar el plano». A 390, arriba y a todo el ancho. |
| Barra de la sede | «← Todas las sedes» a la izquierda del nombre: cambiar de sede es volver a Tus sedes, que recuerda la última abierta y le pone el foco. |
| Cara en Nuevo planograma | En el plano isométrico y en la insignia: «Sin planograma» es hueco con borde de rayas en tinta; «Con planograma», gris lleno con dos líneas; «Elegida», blanco con borde grueso y ✓. Neutros a propósito: no repiten ningún color de estado de venta ni de producto. |
| Grupos de los paneles | Tres columnas y una línea: «Te toca a ti»: tinta llena con ícono de persona. «Esperando a otros»: borde de guiones, ícono de reloj. «Todo bien»: verde suave con borde verde y ✓. «Ya terminó»: gris claro con borde fino, en una línea debajo. Siempre con su nombre y su número; tokens `--c-g-*`. **Una sola cuenta:** ventas cuenta muebles vendidos y planogramas cuenta caras; cada uno cae en una sola columna, y las columnas más «Ya terminó» suman el total del subtítulo, de la tabla y de su pie. Un mueble con varias cosas por hacer cuenta una vez: su tarjeta lleva la más urgente y «y N más». Lo que no es de un mueble va en **pastillas** bajo el subtítulo (ronda 11): un número y un verbo («8 espacios libres · Vender», «1 aviso de quien monta · Ver», «3 datos por corregir · Revisar»); solo sale la que tiene algo, y no cambia las columnas. La insignia de cada pestaña y el Inicio cuentan «Te toca a ti». |
| Minimapa «Dónde queda» | Arriba de la lista de caras. Marca la cara elegida (borde grueso) y la que tiene el mouse o el foco (tinta llena). Cada mueble con planograma se toca: objetivo de 24 px (44 en el celular). |
| Asistente de venta | Columna de 600 en los pasos 2 a 4 (`--panel-asistente-ancho`), 448 en el paso 1. Pie fijo con «Atrás», el total del contrato y «Siguiente». |
| Insignia de estado | 22 de alto, 12 px peso 500, forma + texto sobre su tinte. |
| Pestañas | Un solo estilo: activo con subrayado de 2 px en tinta. El segmentado sólo para elegir un valor (Total · Mensual · % de ventas). |
| Tarjeta | Radio 12, borde de 1 px `#E4E7EC`, sin sombra. Sólo las capas (diálogo, menú, aviso) llevan sombra. Desde la ronda 11 no hay cajones laterales: lo largo es una página propia y lo corto, un diálogo centrado. |
| Tabla | Filas de 40 (32 de sólo lectura), celdas 8 × 12, encabezado de 12 px fijo, números a la derecha con la unidad en el encabezado, columnas que se ordenan (`aria-sort`), buscador, vistas en chips, fila de total, «Exportar CSV» y frase de resumen arriba. |
| Menú «⋯» (ronda 10) | Un botón fantasma de 32 (44 en el celular) al final de cada tarjeta de los paneles y de cada línea de la ficha. Abre una lista bajo el botón, con sombra de capa; lo que borra o cancela va en rojo y abre una confirmación. Esc lo cierra y devuelve el foco. |
| Ficha de una venta (ronda 10) | Un bloque por proveedor («Contrato con …») con borde fino: cómo se cobra, fechas, correo, muebles como líneas, «Editar», «Reenviar», «Cancelar…», y si toca, Cortes, «Dónde va en la cara» y Correos. |
| Dónde va en la cara (ronda 10) | 10 tramos del 10 %, con los 5 entrepaños marcados; cada marca en su color de producto, lo libre con trama; al dibujar a mano, cada tramo es un botón con su número. |
| Recuadro «[… lo pone el dueño]» (ronda 10) | Borde de guiones sobre gris claro: un texto legal o un precio que el prototipo no inventa. |
| Franja de la cuenta (ronda 10) | Debajo de la barra: «Pago pendiente» en gris, «Cuenta en solo lectura» en el tinte de peligro. Sin montos. |
| Íconos | Un juego lineal (Lucide, ISC), 16 en línea y 20 solos, trazo 1,75. |

## Estados de cada componente

| Estado | Cómo se ve |
|---|---|
| Pasar el mouse | Fondo con 4 % de tinta |
| Presionado | `scale(.98)` y 8 % de tinta |
| Foco | Anillo de 2 px en tinta, separado 2 px (blanco sobre oscuro). Medido: 100 % de las paradas de Tab con anillo |
| Deshabilitado | Opacidad .5, `aria-disabled` y el motivo al tocarlo («Elige al menos un espacio libre») |
| Cargando | Mismo ancho, giro y «Firmando…»; tablas con renglones fantasma y «Cargando contratos…» |
| Vacío | Qué va ahí y el botón para empezar («Dibujar el primer mueble», «Quitar los filtros») |
| Error | Qué pasó y qué hacer, con «Reintentar» |
| Éxito | Aviso con `aria-live`, 4 s (se detiene al pasar el mouse o con el foco) y «Deshacer»; lo hecho queda 10 minutos en «Hecho hoy» |

Movimiento: 120–320 ms con `cubic-bezier(.23, 1, .32, 1)`; con `prefers-reduced-motion`, nada se desplaza.
