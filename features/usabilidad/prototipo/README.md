# El dibujo aprobado de la nueva RECABRA (18 dic 2026, rondas 1 a 9)

Este es el **dibujo**, no la app. Implementa `../spec.md` con la estructura que definió el dueño
(sección 3). El dueño lo aprobó pantalla por pantalla entre el 17 y el 18 dic 2026. Con este dibujo
se decide qué se programa: CLAUDE.md › *Primero el dibujo, después el código*.

- **`recabra-prototipo.html`**: un solo archivo, sin internet. Se abre en el navegador y se navega
  completo. Las rutas van por `#` (por ejemplo `#s/ejemplo/vender`). Los datos son inventados; los
  proveedores y las personas llevan «(ejemplo)».
- **`png/`**: las pantallas clave, de 1440 de ancho salvo las que dicen «celular» (390).
- **`tokens.md`**: el sistema de diseño en una página: letra, espacios, paleta de estados con sus
  formas y componentes.
- **`encargo.md`**: el encargo con el que se dibujó, que junta la spec, la auditoría y los requisitos
  de diseño, y las verificaciones que tuvo que pasar.

## Lo que aprobó el dueño, en sus palabras

| Parte | Qué quedó | Pantallas |
|---|---|---|
| Inicio | Una fila por sede: **miniatura del plano**, el resumen (libre, vendido, apartado, en parte), el valor contratado al mes, lo que vence en 30 días y las 3 primeras cosas que piden atención. La sede sin plano dice «Sin plano todavía» y ofrece «Diseñar el plano». | 01, 02 |
| Cambiar de sede | **Siempre vuelve al Inicio.** No hay menú desplegable: la barra de la sede tiene «← Todas las sedes» y el logo también lleva al Inicio, con la última sede marcada. | 03 |
| Vender | El panel de la derecha muestra los **tipos de mueble** disponibles para comercializar. Al tocar uno, **el plano ilumina ese tipo** y el panel muestra **solo los códigos disponibles**. Se pueden **elegir varios muebles, de varios tipos**. «Continuar» sigue con el contrato. | 04–06 |
| El contrato | Fechas, proveedor y marca **comunes**, y **cada mueble puede tener sus propias fechas, proveedor o marca** (el lápiz de su fila). Una fila por mueble y el pie fijo con el total. **Cabe en una pantalla.** Con varios proveedores, cada uno firma y ve solo lo suyo. | 07–10 |
| Panel de ventas | «¿En qué va cada venta?»: los pasos como un camino, cada número con su frase y «Te toca» donde actúa el usuario. El total de la tabla cuenta **solo lo vigente hoy** y coincide con «contratado al mes». Un contrato de varios muebles ocupa una fila. | 11, 12 |
| Planogramas, su panel, Diseñar el plano, mueble a medida, quien monta | Como en la spec, sin cambios del dueño en esta ronda. | 13–17 |

## Rondas 7 a 9 (también aprobadas)

- **Nuevo planograma**: botón en Planogramas → tipo de mueble → el plano ilumina → se elige la cara → planograma vacío. «¿No está tu mueble?» lleva a Diseñar el plano. «Nuevo borrador» pasó a llamarse «Nueva versión de esta cara». Pantallas 13 y 18.
- **Minimapa arriba de la lista** en Planogramas.
- **Paneles en «Tres columnas»** (Te toca a ti / Esperando a otros / Todo bien / Ya terminó), en ventas y en planogramas. Hay una sola cuenta: **muebles** en ventas y **caras** en planogramas. Las columnas, la tabla, el Inicio y las insignias de las pestañas coinciden, y `tools/cuadre.js` lo comprobaba en el prototipo. Lo que no es de un mueble va aparte, en «También». Pantallas 11 y 14.
- **`MAPA.md`**: todas las rutas del prototipo, con qué se hace en cada una y a dónde lleva.

## Ronda 10: las 14 imprescindibles de la app de hoy, dibujadas (aprobada el 22 dic 2026)

Las 14 cosas que la comparación (`../diagramas/comparacion.md`, bloque 1) marcó como imprescindibles quedaron dibujadas dentro del diseño aprobado, sin cambiar las rondas 1 a 9. En `png/imprescindibles/` hay una imagen por cada una y la hoja con las 14; `MAPA.md` §12 dice dónde quedó cada I-n.

Lo principal:
- **Una venta tiene un contrato por proveedor, y cada contrato lleva sus muebles como líneas.**
- **El menú «⋯» de cada tarjeta** reúne darle 7 días más, soltar, ofrecerla a otro, descartar, editar, reenviar y cancelar.
- **Configuración** suma las pestañas «Datos y seguridad», «Conexiones» y «Plan y cuenta».

Los textos legales, los precios y los datos bancarios **no se inventaron**: donde faltan, van recuadros «[… lo pone el dueño]».

## Rondas 11 a 14

- **Ronda 11 (aprobada el 22 dic 2026):** no queda ninguna barra lateral que se abra encima. La ficha del contrato es una página propia («← Panel de ventas», Editar, Reenviar, «⋯», un resumen en una fila y las pestañas Muebles y fechas, Cobro, Correos e Historial). El bloque «También» se reemplazó por pastillas bajo el título del panel: «8 espacios libres · Vender», «1 aviso de quien monta · Ver» y «3 datos por corregir · Revisar». Pantallas en `png/ronda11/`.
- **Ronda 12 (aprobada el 22 dic 2026):** lo que conviene tener de la app de hoy (comparacion.md, bloque 2), dibujado; C-10 (metas y «Quién paga») quedó fuera por decisión del dueño. Pantallas en `png/conviene/`. MAPA.md §14 dice dónde quedó cada C-n.

- **Ronda 13:** en Vender, la barra lateral nunca es más alta que el plano. Lo que no cabe va en una tarjeta debajo del plano: la escalera «Cuándo se libera cada espacio», los libres solo en parte y la lista de muebles del contrato. En el paso 1, los libres se eligen por tipo y código, como en Vender por tipo. Pantallas en `png/ronda13/`.

- **Ronda 14 (aprobada por el dueño el 22 dic 2026; reemplaza a la 13):** Vender rehecho para vender cómodo. Vender y el paso 1 son una sola pantalla: las fechas arriba, a todo el ancho; los tipos como filtros sobre el plano; a la derecha «Tu venta», con lo elegido, la suma y «Continuar»; la escalera debajo. En los pasos 2 a 4 el contrato usa todo el ancho y a la derecha queda «Dónde quedan». Con «Presentar al proveedor» se esconde todo lo interno y lo de otros proveedores. La venta medida pasa de 11 a 9 clics y de 43 a 34 teclas. Pantallas en `png/ronda14/`.

## Decisiones del dueño (22 dic 2026)

- **Todo el dibujo está aprobado:** las rondas 1 a 14.
- **Al cancelar un contrato se avisa por correo a los dos:** al proveedor, que su contrato se canceló, y a quien monta, que ya no tiene que armarlo, sin plata. Hoy la app no avisa a nadie: es un cambio.
- **Contratos por % de las ventas:** en «Valor contratado» cuenta **lo del último corte**, no el mínimo mensual. El prototipo todavía muestra el mínimo; al programarlo manda esta decisión.
- **«Presentar al proveedor»:** lo vendido a otros queda en el plano **apagado y sin nombres**, como está dibujado.
- **Queda fuera:** C-10, metas por sede y «Quién paga».

## Ronda 15 aprobada (23 dic 2026)

Lo que faltaba dibujar para el contrato con varios muebles (la etapa 4). Las pantallas están en `png/ronda15/`
(`antes-y-despues.png` compara cada cosa con la ronda 14) y MAPA.md §17 dice dónde quedó cada una.

Decisiones del dueño:

- **No hay «Deshacer»; hay «Terminar contrato».** El botón está en la barra de la ficha. Con varios muebles es un menú:
  «Solo la …», «El contrato con [proveedor]» o «Toda la venta». El diálogo dice «No se deshace». Ni «Venta lista»
  ni «Hecho hoy» ofrecen deshacer una venta ni un contrato terminado. Pantallas 01 a 04, 07 a 10.
- **Los correos de una venta salen enseguida**, como hoy.
- **Al terminar se avisa por correo:**
  - al proveedor, siempre, solo con lo suyo y sin el motivo;
  - a quien monta, sin precios: **«Retira la exhibición»** si ya estaba armado, «Ya no tienes que armarla» si se le
    mandó y no lo armó, y nada si todavía no le había llegado el armado.

  Pantallas 05 a 07.
- **Un contrato por % de las ventas suma en «Valor contratado» lo del último corte**, y si todavía no tiene corte,
  **«$ 0 · todavía sin corte»**. «Vigentes hoy» suma lo mismo. Pantallas 12 a 15.
- **Un apartado de varios muebles se firma junto**, con «¿Uno ya no va? Suéltalo antes desde la ficha». Pantalla 11.

## Ronda 21 (para decidir, 1 ene 2027)

Diez decisiones que dejó la fase de Diseñar el plano, muebles a medida y la primera vez (issue #173), cada una con 2 o 3 opciones dibujadas en su pantalla real, la recomendada primero y con lo que pasa si se elige: «Cómo le dicen aquí», dónde se cambian las medidas exactas, las partes y los archivos, «Para qué sirve» en la ficha a medida, el asistente a medida y sus casillas, la fecha y las tarifas de una sede sin plano, «Revisar el plano» y «Ordenar los códigos», los 5 más usados y «Viniste desde Nuevo planograma». Además, el tablero «¿Así está bien?» con lo que ya se programó distinto al dibujo, para aceptarlo en bloque. Pantallas en `png/ronda21/`, la hoja en `png/comparar/r21.png` (y por grupos, `r21-1.png` a `r21-4.png`, cada una de menos de 8000 px de alto) y el detalle en MAPA.md §23. Se ven en el prototipo con `?r21=1a` (o `?r21=1a,8a`, o `?r21=tablero`); sin eso, el prototipo es el aprobado.

## Ronda 20 (aprobada por el dueño, 1 ene 2027)

Once decisiones que dejó la revisión final del rediseño (issue #173), cada una con 2 o 3 opciones dibujadas en su pantalla real, la recomendada primero y con lo que pasa si se elige: eliminar un mueble con contrato, «Deshacer» en los avisos y copiar el plano de EJEMPLO (Diseñar el plano); «Editar este mueble»; topes y reserva, qué se mide, «Del ERP» y las formas de las piezas (Planogramas); y quien monta: solo su app, la foto de un toque y la ruta desde la entrada. Pantallas en `png/ronda20/`, la hoja en `png/comparar/r20.png` (y por grupos, `r20-1.png` a `r20-3.png`) y el detalle en MAPA.md §22. Se ven en el prototipo con `?r20=1a` (o `?r20=5a,6a`); sin eso, el prototipo es el aprobado.

## Ronda 19 (para decidir, 28 dic 2026)

Cinco decisiones que la etapa 5 (D y E) dejó apagadas o distintas en la app, cada una con 2 o 3 opciones dibujadas en su pantalla real, la recomendada primero y con lo que pasa si se elige: «Ya estaba armada», «Dejarla libre» y «Sigue bien así» en Datos por corregir del Panel de ventas; qué caras llevan planograma; y el planograma de una cara que ya no lo lleva. Pantallas en `png/ronda19/`, la hoja en `png/comparar/r19.png` y el detalle en MAPA.md §21. Se ven en el prototipo con `?r19=1a` (o `?r19=1a,2a,3a`); sin eso, el prototipo es el aprobado.

## Ronda 18 (aprobada por el dueño, 24 dic 2026)

«Hecho hoy» del Panel de ventas muestra las 5 últimas acciones y «Ver todo (N)»; abierto, todo lo de hoy y «Ver menos». Pantallas en `png/ronda18/`, comparación en `png/comparar/r18.png` y el detalle en MAPA.md §20.

## Ronda 17 (aprobada por el dueño, 23 dic 2026)

Lo que la etapa 5 dejó afuera (`../etapa5-plan.md`, A.3): los avisos de quien monta, «Rinde más que su espacio» y «Sugerencias de reparto», dibujados contra lo que hay hoy en `main`. Pantallas en `png/ronda17/`, comparación con la ronda 16 en `png/comparar/r17.png` y el detalle en MAPA.md §19. Cambia algo aprobado: «Rinde más» pasa a ser una razón de «A quién ofrecerle espacio», y la propuesta ya no dice «ocupa 40 % · vende 75 %» (el ERP no sabe en qué mueble se vendió).

Decisiones del dueño (23 dic 2026):
- «A quién ofrecerle espacio» para todos, con «Rinde más que su espacio» como etiqueta adentro (solo con ERP).
- Los avisos de quien monta salen solo en el panel, sin correo a quien administra.
- Se aprueba una tabla nueva para guardar los avisos de quien monta, sin tocar lo que existe (con la prueba de «huella» de la etapa 4).

## Ronda 16 (aprobada por el dueño, 23 dic 2026)

Aprobada entera, incluida la lista de acciones que pasan a «No se deshace» porque mandan correo (MAPA §18).

Lo que el plan de la etapa 5 (`../etapa5-plan.md`) marcó «FALTA EN EL DIBUJO», ya con las decisiones del dueño del 23 dic:
- los datos que no cuadran;
- el armado de 14 días o más;
- «Subir la foto tú»;
- el chip «Por % de la cara»;
- otro mueble se vende aparte;
- «Recordarle» sin a quién avisar;
- «Hecho hoy» con quién lo hizo;
- «Deshacer» solo en lo que no avisa;
- la pestaña «Correos».

Las pantallas están en `png/ronda16/` y `png/comparar/r16.png` las compara con la ronda 15. MAPA.md §18 dice dónde quedó cada cosa.

Desde esta ronda las fuentes están en el repo: `index.html` y `src/`, y `tools/construir.py` las junta en `recabra-prototipo.html`.

## Actual frente a nuevo

Está en `../diagramas/`:
- el diagrama de flujo de la app actual y el del nuevo;
- `comparacion.md`: qué hay en la actual que falta en el nuevo, si vale la pena y cómo se integra. Son 14 imprescindibles, 13 que conviene tener y 4 que se pueden dejar.

## Lo que pasó antes de mostrárselo

Una auditoría maestra comparó la app actual, el prototipo anterior y este, con la misma vara.
Puntajes de 0 a 4:

| | App actual | Prototipo 2 | Este |
|---|---|---|---|
| Usabilidad | 2,0 | 2,7 | 3,7 |
| Diseño visual | 1,9 | 1,8 | 3,6 |
| Acceso a los datos | 2,6 | 2,6 | 3,6 |
| Accesibilidad | 2,7 | 1,6 | 3,7 |
| Reglas del negocio | 2,7 | 4,0 | 4,0 |
| Heurísticas de Nielsen (sobre 40) | 20 | 27 | 36 |

Las verificaciones, repetidas en cada ronda:
- **Accesibilidad:** axe con 0 fallas; contraste de 4,5:1 en texto y 3:1 en bordes e íconos; con
  daltonismo, ningún estado depende solo del color.
- **Pantallas:** nada se desborda de 1024 a 1920 ni a 390.
- **Medidas:** 7 tamaños de letra, botones de 32, 40 y 48 px, y objetivos de 24 px en escritorio y
  44 px en el celular.
- **Teclado:** la venta completa se hace solo con teclado.
- **Reglas:** quien monta no ve plata, y un proveedor no ve nada de otro.

## Lo que el dueño todavía no decidió

1. **La forma de cobro de un contrato de varios muebles.** Lo dibujado: una sola para todo el
   contrato (total, al mes o % de ventas), y lo que cambia por mueble es el monto.
2. **Los contratos por % de las ventas, ¿suman al «valor contratado»?** Lo dibujado: suman su mínimo
   mensual.
3. **Lo que va dibujado sin confirmar:**
   - el plano isométrico en Vender, como en el dibujo (el dueño lo había declarado innegociable);
   - el naranja para «vendido en parte» (no es ámbar);
   - la miniatura del Inicio muestra solo los muebles que se venden;
   - la etiqueta «La última que abriste» en el Inicio.
4. **El panel de ventas mide casi dos pantallas.** Para que quepa en una, la tabla de contratos iría
   en su propia pestaña.

## Lo que la app de hoy no tiene y esto pide

- **Contratos de varios muebles:** hoy cada contrato (`SpaceLease`) es un mueble con su proveedor,
  marca y fechas. Lo dibujado agrupa varios muebles en un contrato, cada uno con datos propios y una
  tarea de armado por mueble. Necesita un modelo nuevo y es lo más grande del cambio.
- **Inicio por sedes con miniaturas** y **cambiar de sede volviendo al Inicio**.
- **Vender por tipo de mueble** con el plano iluminado.
