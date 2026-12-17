# Lo que esperamos de RECABRA

**Estado: aprobado por el dueño (17 dic 2026), con la opción sugerida (la primera) en cada decisión D1–D16.** Siguiente paso: el dibujo de todas las pantallas, conectadas entre sí y con solo lo necesario.

Este documento dice qué tiene que lograr RECABRA, cómo debe funcionar, qué tan fácil tiene que ser de usar y qué cambia en cada pantalla.

Cómo se usa:
- **El dueño lo corrige** hasta que diga exactamente lo que quiere.
- **Con el texto aprobado se cambian las pantallas de hoy**, una por una. No es una app nueva. Cada cambio visible se dibuja primero sobre la pantalla real y se programa recién con el dibujo aprobado (CLAUDE.md › *Primero el dibujo*).
- **Lo marcado «A decidir»** lo decide el dueño.

Fuentes:
- la revisión de usabilidad del 2026-12-17 (`onboarding-ux` y las heurísticas de Nielsen, 20 hallazgos, que aquí se citan como «H1» a «H20»);
- la propuesta «espacio según ventas»;
- las tres direcciones de rediseño libre (A: el plano; B: las decisiones del día; C: la agenda);
- lo que el dueño ya pidió con sus palabras.

---

## 1. Qué es RECABRA y para quién

**En una frase:** RECABRA le permite a un supermercado vender, controlar y aprovechar cada espacio de exhibición de sus tiendas, para que ninguno deje de producir sin que alguien se entere.

**Quién la usa:**

| Persona | Qué hace con RECABRA | Qué nunca ve |
|---|---|---|
| **Dueño o administración comercial** | Vende espacios, revisa lo que pide atención, aprueba montajes, prepara la sede, decide el reparto. | — |
| **Quien monta** (trabajadora o mercaderista), en el celular | Ve qué tiene que armar hoy y dónde, lo arma y sube la foto. | Plata: ni precios, ni tarifas, ni cuánto paga nadie. La cifra no existe en su vista. |
| **El proveedor** (cuando se le muestra o recibe un enlace) | Ve su espacio en 3D, sus fechas, su contrato y sus ventas. | Nombres, precios o ventas de otros proveedores; rankings; la plata de la sede. |

**Lo que RECABRA tiene que lograr** (así se mide si funciona):
1. **Vender un espacio en 4 pasos como máximo**, sin cambiar de pantalla, mientras el proveedor está al teléfono o sentado enfrente.
2. **Una persona nueva deja su primera sede lista sin ayuda:** plano, tarifas, equipo y primer contrato.
3. **Un mismo dato se dice igual en todas partes:** el mismo nombre, el mismo color y el mismo número, con su fecha.
4. **Cada persona ve solo lo que le toca** (ver la tabla de arriba).
5. **Lo que pide atención hoy se ve al entrar**, cada cosa con su botón para resolverla.

---

## 2. Reglas de usabilidad

Valen para toda pantalla, la de hoy y las que vengan. Cada regla dice cómo se comprueba.

| # | Regla | Se cumple cuando… |
|---|---|---|
| U1 | **Lo principal, primero.** | La acción principal de cada pantalla se ve sin bajar ni buscar. En un espacio libre, lo primero es «Vender este espacio» (H14). |
| U2 | **Palabras de tienda; el código, después.** | Se lee «Góndola 3 · lado A», con `GON-03·A` en letra chica al lado. No aparecen «canon», «planometría», «participación sin término», «distribuir» ni «corre» sin una explicación al lado (H13). |
| U3 | **Un estado, un nombre, un color.** | Los estados se llaman igual en Inicio, Plano, Contratos, Indicadores y 3D: **Libre · Vendido · Apartado · Vendido en parte**, y cada color quiere decir una sola cosa (H6, H7). *A decidir:* «Apartado» o «Reservado», y el color de «libre solo una parte de tus fechas». |
| U4 | **Cada número dice de cuándo es.** | Junto a cada conteo dice «hoy» o «del 16 dic al 15 ene». Si cambia con las fechas, lo dice: «7 hoy · 6 en todas tus fechas» (H7). |
| U5 | **Cada dato se pide una sola vez.** | Las fechas de una venta se ponen una vez. Lo demás las muestra con un «cambiar» (H16). |
| U6 | **Nada irreversible sin aviso, y con deshacer.** | Los botones dicen lo que hacen: «Firmar contrato», no «Guardar». Después de firmar, apartar o borrar hay «Deshacer» por unos minutos (H9). *A decidir:* cuántos minutos. |
| U7 | **Las pantallas vacías llevan a la acción.** | Ninguna lista, plano o tablero vacío queda en blanco. Dice qué va ahí y trae el botón para empezar, por ejemplo «Dibujar el primer mueble» (H11, H12). |
| U8 | **Los errores dicen cómo salir.** | Un aviso dice qué pasó y qué hacer. Si un espacio está vendido, ofrece otros libres parecidos; no basta con «ajusta las fechas» (H3). |
| U9 | **Lo complejo, plegado.** | El camino simple queda a la vista y lo avanzado detrás de un enlace. Por ejemplo, vender por partes, por porcentaje de la cara o cobrar un % de las ventas (H8). |
| U10 | **La ayuda está donde se necesita.** | El «?» se llama «Ayuda» y es visible. La primera vez que se usa una pantalla, una tira con sus 3 pasos que se puede cerrar. Cada término raro lleva una «i» con su definición (H19, H13). |
| U11 | **El mismo menú en todas partes.** | Las mismas entradas con los mismos nombres. Si el menú se achica, quedan los íconos con su nombre al pasar el mouse (H17). |
| U12 | **Cada uno ve lo suyo.** | Se cumple la tabla de la sección 1. Si alguien entra donde no puede, se le explica por qué y qué puede hacer, en vez de devolverlo a Inicio sin decir nada (H18). |
| U13 | **El sistema sugiere; una persona decide.** | Ninguna sugerencia cambia sola un contrato, un precio o un reparto publicado. |
| U14 | **Cómo se escribe.** | Español neutro, de «tú». Plata completa: «$ 1.800.000», nunca «1,8 M». Fechas: «16 dic 2026». Sin palabras en inglés. |
| U15 | **Pulcro.** | Cada cosa en pantalla tiene una razón. Un rótulo que repite lo que se ve, o una cifra que aparece dos veces, sobra. La forma de cada dato es la mejor para ese dato: un conteo se cuenta y unas fechas van en un eje de tiempo. |

---

## 3. Cómo debe funcionar

### F1 · Vender un espacio
- **Desde dónde se empieza:**
  - «Vender» en el menú;
  - «Vender este espacio» en la ficha de cualquier espacio libre del Plano (2D o 3D);
  - la tarjeta de lo libre en Inicio e Indicadores;
  - una alerta de Inicio, por ejemplo «vence la punta 5: ofrecérsela a otro».

  Si se entra con el espacio ya elegido, el asistente empieza en el paso 2.
- **El asistente, en 4 pasos** con el avance a la vista («Paso 2 de 4»):
  1. **Qué y cuándo.**
     - Las fechas, una sola vez, con atajos: 1, 3 o 6 meses, o una temporada.
     - Debajo, la lista de lo libre en esas fechas, agrupada por tipo de mueble y con su precio de tarifa. En el plano, «Solo libre» apaga lo demás (H15).
     - Lo vendido no se puede elegir y dice desde cuándo se libera (H3).
     - Se pueden elegir varios espacios para un solo contrato.
  2. **Para quién y a qué precio.**
     - Proveedor, marca (opcional) y el precio, que viene de la tarifa y se puede cambiar.
     - Plegado: vender por partes o por porcentaje de la cara, cobrar un % de las ventas, y el correo y la nota para el proveedor (H8).
  3. **Mostrárselo al proveedor.**
     - Un botón grande abre el 3D a pantalla completa y limpio: su nombre, su espacio, sus fechas y tres tomas listas (de frente, tres cuartos y de cerca).
     - No aparece ningún mensaje técnico (H1, H2). Este paso se puede saltar.
     - *A decidir:* si ahí se ve el precio.
  4. **Cerrar.**
     - La venta en una frase («Le vendes la Góndola 3 · lado A a Bebidas del Norte (ejemplo) del 16 dic 2026 al 15 ene 2027 por $ 450.000 al mes»).
     - Dos botones del mismo tamaño:
       - **«Apartar sin firmar»:** la fecha de vencimiento viene propuesta y, si no se firma, el espacio se libera solo. *A decidir:* cuántos días. El dibujo usa 7.
       - **«Firmar contrato».**

     Esto resuelve H9 y H10.
- **Al terminar:** «Listo», con «Deshacer» por unos minutos, y qué sigue dicho sin jerga: «Sube la foto o el dibujo de cómo debe quedar armado».
- **Lo que no se pierde de hoy:**
  - la frase que resume el contrato;
  - el aviso «Falta el proveedor», que frena el cierre;
  - el precio desde la tarifa;
  - la lista «Qué pasa ahora»;
  - que en el plan gratis lo armado no se pierde al activar el plan.

### F2 · Atender el día (Inicio)
- **Inicio es la lista de lo que pide atención hoy, ordenada por plata y urgencia.** Cada fila dice qué pasa, con su plata y sus días, y trae el botón para resolverlo ahí mismo. Por ejemplo:
  - «La punta 5 vence en 3 días, en Navidad: [Renovar] [Ofrecérsela a otro]»;
  - «La nevera 1 arrancó y no tiene foto: [Recordarle a quien monta]»;
  - «Quedan 5 espacios libres para Navidad: [Vender uno]».

  (Idea de la dirección B.)
- **«Hecho hoy»** muestra lo que se resolvió, con deshacer.
- **Cada alerta lleva un número que también se ve sobre el mueble** cuando se abre el plano (idea de la dirección A).
- **Pendientes y Configuración inicial** (H4):
  - La lista completa de Pendientes no se abre sola la primera vez, ni mientras falten pasos de la Configuración inicial.
  - En la sede de ejemplo, la lista avisa que son tareas de práctica.
- *A decidir:* cuántas filas muestra Inicio antes de «Ver todas»; dibujado con 7.

### F3 · La primera vez
- **La Configuración inicial dice la verdad de lo que se ve** (H5):
  - el paso 1 es «Crea tu primera sede real (EJEMPLO es para practicar)»;
  - ningún paso aparece hecho si no lo está;
  - en el plan gratis, el último paso es «Activa el plan para registrar contratos», con «Ver planes».
- **La guía sigue visible en cualquier sede hasta completarse**, con «Estás aquí» en el paso de esa sede (H12).
- **En una sede vacía se esconde lo que todavía no sirve:** la fecha, la planilla y las tarifas (H12).

### F4 · Preparar la sede
- **Plano vacío** (H11):
  - «Dibujar el primer mueble» lleva directo a editar.
  - «Empezar copiando el plano de EJEMPLO».
  - *A decidir:* un video corto de cómo dibujar el plano (hoy no existe).
- **El catálogo de muebles** trae arriba los 5 más comunes y el resto en «Ver los demás». Ningún rótulo se corta a mitad de palabra (H11, H20). *A decidir:* cuáles son los 5.
- **Tarifas y equipo** funcionan como hoy.

### F5 · El montaje
- **Quien monta**, en el celular:
  - «Hoy armas N cosas», cada una con dónde queda (el camino desde la entrada), cómo debe quedar (la foto o el dibujo acordado) y un botón grande para la foto.
  - Sin plata.
- **Administración** ve la foto al lado de cómo debía quedar, con «Aprobar» o «Pedir otra foto» y el motivo. Al lado, lo que falta: arrancó sin foto y hace cuántos días.
- **Palabras:** «foto o dibujo de cómo debe quedar armado» en lugar de «planometría» (H13).

### F6 · Planogramas (las góndolas que no se alquilan)
Funcionan como hoy: qué producto va dónde y una guía numerada para que cada tienda monte igual. Se les suma F7.

### F7 · Repartir la góndola según ventas (nuevo)
- **Qué hace:**
  - En una cara de planograma, «Sugerir el reparto» calcula el % de la cara que le toca a cada producto según sus ventas del ERP.
  - Se mide por unidades, por pesos o por una mezcla. El margen, cuando haya costo.
  - La tabla muestra, por producto: lo de hoy, lo sugerido, la diferencia y el porqué.
- **Con qué límites:** mínimos y máximos por producto, y una reserva para productos nuevos.
- **Quién decide:** «Pasar al borrador», y publica una persona.
- **En las caras vendidas por participación, el % contratado nunca cambia.** Ahí las ventas son evidencia, no una orden.
- *A decidir:*
  - qué se mide por defecto (sugerido: mitad unidades y mitad pesos);
  - el periodo (sugerido: 13 semanas);
  - cuándo un producto deja de ser nuevo;
  - los topes;
  - si se le pide el costo al ERP para medir el margen.
- **Requisito:** encender la integración con el ERP en producción, para que lleguen las ventas reales.

### F8 · Vender más espacio con evidencia (nuevo)
- **En Indicadores**, «Rinde más que su espacio» marca a los proveedores que venden más de lo que ocupan, con «Preparar propuesta».
- **La ficha de negociación es interna:** sus ventas en la sede, cómo le fue antes y durante el espacio, y el espacio libre que se le puede ofrecer, con el precio que fija el dueño.
- **La lámina para el proveedor muestra solo lo suyo:** su espacio, sus ventas por producto, su evolución y el precio del espacio adicional. Se muestra en la reunión, se manda por correo o se descarga.
- *A decidir:*
  - si el proveedor ve alguna comparación con su categoría (sugerido: no);
  - si «ventas por metro de anaquel» se usa, solo internamente.

### F9 · Quien monta (la vista de la trabajadora)
- Sus números coinciden: «Pendientes de hoy · 8», con el botón «Ver los 8» (H18).
- Si entra donde no puede, ve un aviso: «Vender lo hace quien administra».
- *A decidir:* si puede avisar «Un proveedor quiere este espacio», que deja el pedido en los pendientes de administración.

### F10 · El proveedor
- Lo único que ve es lo de F1 paso 3 y la lámina de F8. Nada de otros proveedores.

---

## 4. Pantalla por pantalla: qué cambia

| Pantalla | Para qué sirve | Qué cambia |
|---|---|---|
| **Menú** | Moverse. | Las mismas entradas y nombres en todas partes (U11). «Ayuda» con texto (U10). «Contratos» pasa a llamarse **«Vender»** y la lista de contratos queda dentro. *A decidir:* el nombre. |
| **Inicio** | Ver y resolver lo de hoy. | Lista de decisiones con su botón, «Hecho hoy» y los conteos con su fecha (F2). La guía honesta (F3). Pendientes no se abre solo (H4). |
| **Pendientes** (panel) | La lista completa. | Ordenada por plata y urgencia, sin jerga, cada fila con su botón. En la sede de ejemplo, el aviso de que son de práctica. |
| **Vender** (hoy Contratos) | Vender y ver contratos. | El asistente de 4 pasos (F1). La leyenda dice «en tus fechas». Un solo lugar para las fechas. Lo vendido no se puede elegir y propone otros libres. |
| **Visor 3D (mostrar)** | Que el proveedor vea su espacio. | Limpio, con su nombre, fechas y tres tomas. El panel técnico, solo para el supermercado. |
| **Plano de la sede** (2D y 3D) | Ver y preparar la tienda. | Los mismos nombres de estado y la leyenda con su fecha. Nombres de tienda antes del código. Los números de las alertas sobre el mueble. |
| **Ficha de un espacio** | Lo de un espacio. | Libre: «Vender este espacio» arriba y la tarifa a la vista. «Sin repartir» solo si hay algo vendido (H14). Título con el nombre: «Punta de góndola 5», con el código debajo. |
| **Editor del plano** | Dibujar muebles. | Vacío con botones para empezar; el catálogo con los 5 más comunes arriba; rótulos enteros (F4). |
| **Montajes** | Controlar el armado. | Foto al lado de lo acordado, «Aprobar / Pedir otra», lo que falta con sus días y palabras simples (F5). |
| **Planogramas** | Góndolas que no se alquilan. | Se suma «Sugerir el reparto» (F7). |
| **Distribuir esta cara** | Repartir una cara. | En las caras por participación, la evidencia de ventas solo para administración; el % contratado no se toca (F7). |
| **Indicadores** | Ver cómo va el negocio. | Los mismos estados y fechas (U3, U4). La tarjeta de lo libre con «Vender uno». La capa «Rinde más que su espacio» (F8). |
| **Ficha de negociación y lámina del proveedor** (nuevas) | Ofrecer más espacio. | Ver F8. |
| **Tarifas, Mis muebles, Equipo, Ajustes, Planes y Cuenta** | Configurar. | Sin cambios de fondo. Se les aplican las reglas U2, U3, U4, U10 y U14. Ajustes suma «Espacio según ventas» (F7). |
| **Inicio de la trabajadora** | Lo que monta hoy. | Ver F5 y F9. |

---

## 5. Lo que decide el dueño

| # | Decisión | Opciones (la primera es la sugerida) |
|---|---|---|
| D1 | Nombre del estado de lo apartado sin firmar | «Apartado» (como el botón) · «Reservado» (como hoy) |
| D2 | Color de «libre solo una parte de tus fechas» | Verde rayado · otro |
| D3 | Cuántos días dura un apartado | 7 · 3 · 15 · lo elige cada vez |
| D4 | Cuántos minutos dura «Deshacer» | 10 · 5 · 30 |
| D5 | Si el proveedor ve el precio en el 3D | No · sí |
| D6 | Nombre de la entrada «Contratos» | «Vender» · «Contratos» · «Vender y contratos» |
| D7 | Si la trabajadora puede avisar «Un proveedor quiere este espacio» | Sí · no |
| D8 | Los 5 muebles más comunes del catálogo | (lista) |
| D9 | Video del plano vacío | Hacerlo · quitar el botón |
| D10 | Filas de Inicio antes de «Ver todas» | 7 · 5 · 10 |
| D11 | Reparto por ventas: qué se mide por defecto | Mitad unidades y mitad pesos · unidades · pesos |
| D12 | Reparto por ventas: el periodo | 13 semanas · 4 semanas · el mismo del año anterior |
| D13 | Reparto por ventas: pedir el costo al ERP para el margen | Sí · no por ahora |
| D14 | Si el proveedor ve una comparación con su categoría | No · solo en palabras, con un mínimo de proveedores |
| D15 | «Ventas por metro de anaquel», solo interno | Sí · no |
| D16 | Si el reparto por ventas es del plan pago | Sí · no |

---

## 6. En qué orden se cambia

Cada etapa se dibuja sobre la pantalla real, se aprueba y recién ahí se programa.

1. **Que todo diga lo mismo** (U2, U3, U4, U11, U14): nombres de estado, colores, números con fecha, el menú y palabras de tienda. Es la base de todo lo demás.
2. **Vender en 4 pasos** (F1), con el 3D limpio, «Apartar» o «Firmar» y el deshacer.
3. **La primera vez y las pantallas vacías** (F3, F4).
4. **Inicio como lista de decisiones** (F2) y Pendientes ordenado.
5. **El montaje y la trabajadora** (F5, F9).
6. **Espacio según ventas** (F7, F8). Necesita la integración con el ERP encendida y las decisiones D11 a D16.

## 7. Cómo sabremos que quedó bien

- **Una persona que nunca usó RECABRA** hace estas tres cosas en la sede de ejemplo sin ayuda:
  - vender un espacio;
  - encontrar qué vence esta semana;
  - aprobar la foto de un montaje.

  Se cuenta cuántos pasos dio y dónde dudó.
- **En toda la app**, un mismo estado tiene el mismo nombre, color y número. Se revisa pantalla por pantalla.
- **Las vistas de la trabajadora y del proveedor** no muestran nada de lo prohibido. Se prueba con sus cuentas.
- **Cada pantalla pasa la revisión de Nielsen** (`.claude/skills/nielsen-usability-heuristics`) sin hallazgos graves.
