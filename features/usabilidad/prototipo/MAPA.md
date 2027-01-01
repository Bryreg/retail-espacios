# Mapa de RECABRA nuevo (prototipo 3, ronda 14)

Inventario de **todas** las pantallas, pasos y capas del prototipo, sacado del código de `src/` (el enrutador está en `src/app.js › ruta()`, y cada pantalla en `src/vistas1.js` a `vistas5.js`; lo de la ronda 10 está en `vistas5.js`). Sirve para dibujar el diagrama de flujo del RECABRA nuevo.

**Cómo leerlo.** Cada pantalla trae su ruta, su nombre, quién la ve, lo que se puede hacer ahí y a dónde lleva cada cosa. `X` es una sede (`ejemplo`, `centro`, `norte` o una creada en el momento), `K` es un espacio (un mueble o una cara: `GON-03-A`, `PUN-04`, `NEV-01`…), `ID` es un mueble de Diseñar (`GON-10`, `NUE-01`…).

**Quién la ve.** Hay cuatro papeles: el **dueño** (la dueña: todo, más la suscripción, la copia, los datos y la bitácora), **administración** (todo lo comercial, sin lo de la cuenta), **quien monta** (arma en la tienda, en el celular; también el mercaderista del proveedor, por enlace y sin cuenta) y el **proveedor** (sin cuenta: lo suyo, en la reunión y por correo). En el prototipo el papel lo fija `?como=admin|equipo|monta|prov` (`admin` es la dueña; `equipo`, administración), o la barra gris de arriba «Ver como». Las reglas:

- Toda ruta de administración abierta por quien monta muestra «Vender lo hace quien administra».
- Abierta por el proveedor, muestra «Esta parte es del supermercado».
- Las rutas `#monta…` ponen siempre el papel de quien monta.

**Las cuentas de los paneles (ronda 9).**

- **Ventas cuenta muebles vendidos:** cada línea de contrato vigente, por empezar, apartada o vencida en el último mes.
- **Planogramas cuenta caras que llevan planograma**, tengan uno o no.
- Cada uno cae en una sola columna: «Te toca a ti», «Esperando a otros» o «Todo bien». En ventas hay además la línea «Ya terminó».
- Las insignias de las pestañas y el Inicio cuentan «Te toca a ti».
- **Ronda 10:** un mueble también te toca cuando **no se pudo armar** («Resolver»), cuando **falta ubicar su parte en la cara** («Ubicarla en la cara») o cuando **falta anotar las ventas del mes** de un contrato por % («Anotar las ventas»). Un contrato cancelado o un apartado soltado sale de todas las cuentas.

**Lo que se agregó en la ronda 10** (las 14 imprescindibles de la app de hoy, `diagramas/comparacion.md › Bloque 1`): está marcado con **[I-n]** en cada pantalla, y resumido en §12.

**Lo que cambió en la ronda 11** (el Panel de ventas más limpio, y lo mismo en su gemelo, el de planogramas): ya **no hay cajón lateral en ninguna parte**. La ficha del contrato y «Cargar de una planilla» son páginas propias (§3.2, §3.6); lo corto es un diálogo centrado. El bloque «También, fuera de las columnas» se cambió por **una línea de pastillas** bajo el subtítulo (§3.1, §5.1), y los datos que no cuadran tienen su página, «Datos por corregir» (§3.7, §5.2). Los enlaces viejos `?contrato=ID` y `?planilla=1` siguen sirviendo: llevan a la página nueva. Resumen en §13.


**Lo que se agregó en la ronda 12** (lo que «conviene» de la app de hoy, `diagramas/comparacion.md › Bloque 2`, menos C-10, que el dueño dejó fuera): está marcado con **[C-n]** en cada pantalla y resumido en §14. Nada de lo aprobado cambia: solo se agrega, sin cajones (páginas propias o diálogos centrados).
---

## 0. Lo que está en toda pantalla de administración

**Barra de arriba** (`marco()`): está en todas las pantallas de administración. **[I-2]** Debajo, cuando la cuenta se atrasa, una **franja** sin montos: «Pago pendiente» (el servicio sigue igual) o «Cuenta en solo lectura» (se ve todo, no se guarda), con «Ver la suscripción» (solo el dueño, lleva a `#config/plan`) y «Volver a mirar el estado».

| Pieza | Qué hace | Lleva a |
|---|---|---|
| Logo RECABRA | Ir a tus sedes | `#inicio` |
| «Buscar espacio, proveedor o contrato» (también **Ctrl K**) | Abre el buscador (capa) | §1.2 |
| «Ayuda» | Abre la ayuda de esa pantalla (capa) | §1.3 |
| «Configuración» | — | `#config/tarifas` |
| Avatar «DE» (Dueña, ejemplo) o «AE» (administración) | Tu cuenta | `#config/plan` (dueño) o `#config/equipo` |
| «Saltar al contenido» (primer Tab) | Lleva el foco al contenido | — |
| **[C-1]** Burbuja «Servicio al cliente», abajo a la derecha. **Solo si RECABRA enciende el chat** (en el prototipo, `?chat=1`). Con respuestas sin leer lleva un «1» | Diálogo centrado §1.7 | — |

**Barra de la sede**: está en toda pantalla dentro de una sede (`#s/X/…`).

| Pieza | Lleva a |
|---|---|
| «← Todas las sedes»: cambiar de sede es volver aquí; vuelve con el foco en la última sede abierta | `#inicio` |
| Nombre de la sede, insignia «De práctica» (solo EJEMPLO) y «Hoy, 16 dic 2026» | — |
| Pestaña «Vender» | `#s/X/vender` |
| Pestaña «Panel de ventas» con insignia N (N = «Te toca a ti» de ventas; no sale si es 0) | `#s/X/vender/panel` |
| Pestaña «Planogramas» | `#s/X/planogramas` |
| Pestaña «Panel de planogramas» con insignia N (N = «Te toca a ti» de planogramas) | `#s/X/planogramas/panel` |
| Pestaña «Diseñar el plano» | `#s/X/diseno` |

**Teclado en todas partes:**

- **Ctrl K** busca.
- **Esc** cierra lo de más arriba: globo de definición, editor de una fila, capa (buscador, visor, diálogo), ayuda o menú. En el visor de página completa vuelve a Vender. En la ficha del contrato, la planilla y «Datos por corregir», **Esc** vuelve al panel, igual que «←», con el foco en la fila o la tarjeta de donde se vino. **[ronda 12]** Igual en las páginas nuevas (§2.4, §2.5, §3.8, §4.5, §6.3 a §6.6): **Esc** hace lo mismo que su «←».
- Los botones «i» abren un globo con la definición: al pasar el mouse o al recibir el foco.

---

## 1. Supermercado (administración)

### 1.1 `#inicio`: Tus sedes

**Quién la ve:** administración.

**Qué se puede hacer:**

- **Tarjeta «Configuración inicial»** («4 de 5 pasos»): el botón «Seguir» lleva a `#s/norte/diseno`.
- **Una fila por sede con plano.** Trae:
  - la miniatura isométrica del plano, que es un enlace «Entrar a …»;
  - el nombre, también enlace;
  - «N espacios se venden, hoy», con la barra libre, vendido, apartado y vendido en parte, y sus números;
  - «$ … contratado al mes, hoy»;
  - «N vencen en los próximos 30 días», con el enlace «Ver cuáles».
- **Bloque «Te toca a ti»** de cada sede:
  - el número (ventas + planogramas) y «N muebles en ventas, N caras en planogramas»;
  - hasta 3 tarjetas numeradas, cada una con su botón: el de su aviso más urgente o el que sale de su estado (ver §4.1);
  - «Ver los N de ventas» y «Ver las N de planogramas».
- **Fila de sede sin plano** (Sede Norte): recuadro «Sin plano todavía» con «Diseñar el plano». El nombre también lleva a Diseñar.
- **«Agregar sede»** abre el diálogo §1.1a.
- La sede que abriste por última vez lleva la insignia «La última que abriste» y recibe el foco.
- Con `#inicio?buscar=texto` abre el buscador con ese texto. Llega ahí desde «Buscar en todas las sedes».

**Lleva a:**

| Desde | A |
|---|---|
| Miniatura o nombre, si hay algo en «Te toca a ti» de ventas | `#s/X/vender/panel` |
| Miniatura o nombre, si no hay nada | `#s/X/vender` |
| «Ver cuáles» | `#s/X/vender/panel?vista=v30#contratos` |
| Botones de las tarjetas | Los de §4.1 |
| «Ver los N de ventas» | `#s/X/vender/panel` |
| «Ver las N de planogramas» | `#s/X/planogramas/panel` |
| Sede sin plano | `#s/norte/diseno` |
| «Seguir» | `#s/norte/diseno` |

- **[C-11] Menú «⋯» de cada sede** (a la derecha del nombre). Sede Centro y Sede Norte: «Renombrar…» (diálogo: el nombre nuevo; «Guardar» → aviso con «Deshacer») y «Eliminar…» (diálogo «Eliminar la sede «…»», con el texto de la app de hoy: se borra el plano completo en todos los computadores; queda 30 días en Configuración › Ajustes › Sedes eliminadas; en rojo, cuántos muebles, cuántos con proveedor y cuántos contratos vivos se cierran; los contratos quedan archivados y dejan de avisar; el tablero pierde los ingresos, la ocupación y los vencimientos. **«Eliminar sede» no sirve hasta escribir el nombre de la sede**. Después: aviso con «Deshacer» y la sede pasa a la papelera). EJEMPLO: «Borrar la sede de ejemplo…» (el diálogo de antes).

#### 1.1a Diálogo «Agregar una sede al plan» (capa sobre Inicio y sobre Plan y cuenta) **[I-2]**

- Campo «Nombre de la sede».
- «Cuánto cuesta este mes»: «El precio por sede todavía no está publicado: al pedirla, RECABRA te escribe con el valor antes de cobrarte nada» (texto de la app de hoy) y el recuadro «[precio por sede: lo pone el dueño]».
- «Cancelar» o **Esc** cierran.
- «Pedir que se agregue»: aviso «Pediste la cotización…»; no crea nada todavía.
- **«Pagar en línea»** abre el pago (§1.5) y, con el pago confirmado, «Volver a RECABRA» crea la sede sin plano y vuelve a Inicio con «Creaste X. Sigue: dibujar su plano.», con «Deshacer».
- Administración (no dueño) ve solo: «Agregar la sede lo hace el dueño del supermercado».
- Recién registrado (`#inicio?bienvenida=1`) **[I-1, I-10]**: la tarjeta «Configuración inicial» dice «Sigue: registra tu primer contrato o cárgalos de una planilla», con «Vender un espacio» (`#s/ejemplo/venta/1?nuevo=1`) y «Cargar de una planilla» (`#s/ejemplo/vender/panel/planilla`).

### 1.2 Buscador (capa; Ctrl K o el campo de la barra)

**Quién lo ve:** administración.

**Qué se puede hacer:**

- Escribir. **↑ ↓** se mueven y **Enter** abre. **Esc** cierra.
- **Vacío**, ofrece atajos:

  | Atajo | Lleva a |
  |---|---|
  | «Vender un espacio» | `#s/X/venta/1?nuevo=1` |
  | «Lo que vence en los próximos 7 días» | `#s/X/vender/panel?vista=v7#contratos` |
  | «Fotos por revisar» | `#s/X/vender/panel?m=m1#armado` |
  | «Diseñar el plano» | `#s/X/diseno` |

- **Con texto**, trae resultados agrupados:

  | Grupo | Lleva a |
  |---|---|
  | **Espacios**, si se vende | `#s/X/vender/K` |
  | **Espacios**, si lleva planograma | `#s/X/planogramas/K` |
  | **Proveedores** | `#s/ejemplo/vender/panel?q=nombre#contratos` |
  | **Contratos** | `#s/X/vender/panel/contrato/ID` (ficha, §3.2) |
  | **Planogramas** | `#s/X/planogramas/K` |

- Dentro de una sede busca solo en esa sede y suma «Buscar «…» en todas las sedes», que lleva a `#inicio?buscar=…`.
- Sin resultados: «Nada coincide con …».

**[C-13] Grupo «Acciones».** Desde 3 letras, el buscador también encuentra acciones, por su nombre o por sus sinónimos de la app de hoy, **incluidos los nombres viejos**. Van primero, hasta 5:

| Escribes, por ejemplo | Sale | Lleva a |
|---|---|---|
| «renovar», «prorrogar», «vence» | Renovar un contrato | Panel de ventas › Vence en 30 días |
| «excel», «csv», «exportar» | Exportar los contratos · Historial de contratos, con Excel · Cargar contratos de una planilla | Panel · §3.8 · §3.6 |
| «habeas data», «privacidad», «supresión» | Datos y seguridad | `#config/datos` |
| «contratos» | Vender un espacio (Antes: «Contratos») | `venta/1?nuevo=1` |
| «indicadores», «supervisar» | Panel de ventas (Antes: «Indicadores» y «Supervisar») | `vender/panel` |
| «pendientes» | Lo que te toca hoy (Antes: «Pendientes») | `vender/panel` |
| «montajes» | Revisar las fotos del armado (Antes: «Montajes») | `vender/panel?m=…#armado` |
| «caras» · «plano de la sede» · «mis muebles» | Planogramas · Diseñar el plano · Tus muebles a medida | §4.1 · §6.1 · §6.5 |
| «renumerar» · «encimados» · «temporada» · «papelera» · «permisos» · «siesa» · «pagar» | Ordenar los códigos · Revisar el plano · Temporadas · Sedes eliminadas · Quién puede publicar · Conexiones · Plan y cuenta | §6.4 · §6.3 · §1.4 · §1.4 · §1.4 · §1.4 · §1.4 |

La lista completa (26 acciones y sus sinónimos) está en `src/vistas6.js › ACCIONES`.

### 1.3 Ayuda (capa no modal)

**Quién la ve:** administración.

**Qué se puede hacer:**

- Leer 3 pasos propios de cada pantalla: Inicio, Vender, Venta, Panel de ventas, Planogramas, Nuevo planograma, Panel de planogramas, Diseñar y Configuración.
- Leer el glosario plegable «Palabras de RECABRA».
- Cerrarla con «Cerrar la ayuda», **Esc** o un clic afuera.

### 1.4 `#config/tarifas` · `equipo` · `ajustes` · `conexiones` · `datos` · `plan`: Configuración

**Quién la ve:** administración. Vale para todo el supermercado. Tiene 6 pestañas; **Datos y seguridad** y **Plan y cuenta** son solo del dueño (administración no las ve; si abre su ruta, sale «Esto lo ve el dueño del supermercado» con «Volver a Tarifas»).

| Pestaña | Qué se puede hacer |
|---|---|
| **Tarifas** **[I-12]** (`?sede=X&editar=tipo`) | Tabla «Tarifas al mes»: la general y la columna «En [sede]», con chips para elegir la sede. «Cambiar» abre la fila en su lugar: la tarifa general y, para esa sede, «Igual que la general» o un valor propio; «Guardar» (aviso con «Deshacer»; lo ya firmado no cambia) o «No guardar». La venta toma la tarifa de la sede si tiene una. Tabla «Temporadas». |
| **Equipo** **[I-14, I-7]** | Tabla de personas: papel (Dueño · Administración · Quien monta), sedes y estado (Activa · Invitación enviada · Desactivada). Solo el dueño: «Invitar a alguien» (diálogo §1.4a), cambiar el papel (lista), «Desactivar» (diálogo: ya no entra; lo hecho queda en la bitácora; se puede volver a activar), «Activar» y «Revocar la invitación» (diálogo). «Quién planifica y publica planogramas»: Solo administración · También el equipo. «Quién recibe los avisos»: correo comercial y de montaje por sede, el recordatorio de vencimiento, «Enviar correo de prueba» y «Guardar». «Cortar un enlace»: pegar el enlace y «Cortar el enlace» (deja de abrir; los demás siguen). Administración ve la lista y los avisos, sin poder cambiar papeles. |
| **Ajustes** | «Espacio según ventas» (plan pago). «La sede de ejemplo»: «Borrar la sede de ejemplo» abre un diálogo que dice qué se pierde (todo lo de EJEMPLO, que es inventado). |
| **Conexiones** **[I-13]** (`?camino=siesa`) | «Con qué sistema se conecta»: Otro sistema (por API) o Siesa Enterprise (uno solo). **Tu ERP, por API:** la dirección, qué intercambia (productos, ventas, cobros), las llaves con «Revocar» (diálogo) y «Crear una llave» (se muestra una vez: «Copiar la llave», «Listo, ya está guardada»). **Siesa (solo lectura):** las cuatro credenciales (con campos de ejemplo), el ambiente (pruebas o producción), «Probar la conexión», «Conectar Siesa» (diálogo: se revocan las llaves de la API; lo ya mandado se queda), «Emparejar las sedes con los centros de operación», «NIT de los proveedores» y «Productos compartidos». Las llaves y la conexión solo las cambia el dueño. |
| **Datos y seguridad** **[I-6]** (solo el dueño; `?bit=` filtra) | «Copia de seguridad»: «Descargar copia de seguridad» (queda en la bitácora). «Tus datos»: «Descargar los datos del supermercado», «Descargar mis datos», motivo opcional y «Solicitar supresión» (diálogo §1.4b). «Bitácora»: quién hizo qué, con filtros (Todo, Contratos, Planogramas, Equipo, Datos). «Reporte de transparencia»: «Ver el reporte» (diálogo con sus cuatro partes; «Imprimir»). |
| **Plan y cuenta** **[I-2]** (solo el dueño) | El estado (Al día · Pago pendiente · Solo lectura · Suspendida), el plan, las sedes y la próxima cuenta de cobro. «Pagar en línea» (Wompi, §1.5) y «Pagar por transferencia» («Ver los datos para transferir»: diálogo con «[datos bancarios de RECABRA: los pone el dueño]»); los precios van en recuadro «[… lo pone el dueño]». Cuentas de cobro. «Sedes de tu plan» con «Agregar una sede al plan» (§1.1a). «Qué pasa si una cuenta de cobro se vence» (texto de la página de precios). |

**Lleva a:** las otras pestañas. A Ajustes también se llega desde «Cambiar en Configuración», en Sugerir el reparto; a Plan y cuenta, desde la franja de la cuenta y desde «Cuenta suspendida».

**[C-11] Ronda 12, en Configuración:**

- **Tarifas › Temporadas:** ahora con «Se vende» y «Cambiar» por fila (`?temporada=navidad#temporadas`): Desde, Hasta, «Se vende», «Guardar», «Volver al valor sugerido» y «No guardar». Al guardar, el atajo de fechas de la venta usa las fechas nuevas; aviso con «Deshacer».
- **Ajustes › «Cómo se llaman tus muebles»** (`#nombres`): cada tipo («Góndola, por cara», «Punta de góndola»…) con cómo le dicen en este supermercado («Cabecera (ejemplo)») o «Igual», y «Cambiar» (`?nombre=punta`). El código no cambia.
- **Ajustes › «Sedes eliminadas»** (`#papelera`): cada sede eliminada en los últimos 30 días, quién y cuándo, qué se cerró y el día en que se borra para siempre; «Restaurar» → vuelve a Tus sedes con su plano (aviso). Trae «Sede Sur (ejemplo)».
- **[C-9] Equipo › «Quién planifica y publica planogramas»** ya estaba (I-14): el «⋯» de cada cara en Planogramas y el buscador llevan ahí (`#config/equipo#pub-tit`).

#### 1.4a Diálogo «Invitar a alguien» **[I-14]**

- Correo y papel (Administración o Quien monta, con lo que ve cada uno).
- «Cancelar» o **Esc**; «Mandar la invitación» agrega la fila «Invitación enviada» y da un aviso con «Deshacer».

#### 1.4b Diálogo «¿Solicitar la supresión de los datos del supermercado?» **[I-6]**

- El texto de la app de hoy: «Esto NO borra nada ahora mismo: registra un pedido de supresión… que revisa una persona de RECABRA, y, si corresponde, la supresión se hace a mano».
- «Qué se perdería si se aprueba»: «[qué se suprime y qué se conserva por ley: texto vigente de la política, lo pone el dueño]», y «Antes, baja la copia de seguridad».
- «Dejarlo así» o **Esc**; «Sí, solicitar» lo anota en la bitácora.

### 1.5 Pago en línea (capa) **[I-2]**

- «Estamos confirmando tu pago» («Wompi nos avisa en unos segundos…») → «Pago confirmado» («Quedó registrado contra tu cuenta de cobro»). El estado «El pago no se completó» («Wompi no lo aprobó…») existe en el código (`pagoCuerpo`). Textos de la vuelta de Wompi de hoy.
- «Volver a RECABRA» cierra; si venía de agregar una sede, la crea.

### 1.6 Entrada y cuenta (sin la barra de administración)

| Ruta | Nombre | Quién | Qué se puede hacer | Lleva a |
|---|---|---|---|---|
| `#ingresar` (`?crear=1`) **[I-1]** | Ingresar a RECABRA / Crear una cuenta | Cualquiera | «Continuar con Google»; correo y contraseña con «Ingresar»; «Olvidé mi contraseña» (aviso); «Crear una cuenta» (aviso «Te mandamos un correo para verificar…»); «Registrar un supermercado nuevo». La administración llega a Tus sedes; quien monta, a Hoy. | `#inicio`, `#ingresar/registro` |
| `#ingresar/registro` **[I-1]** | Registrar un supermercado nuevo | Quien lo funda | Nombre del supermercado, código, «Leí y acepto la Política…» y «…los Términos del servicio» (textos de la app de hoy), «Leer la política» y «Leer los términos» (diálogo con «[texto vigente: lo pone el dueño]»). «Crear y entrar» se habilita con las dos casillas. Nace en el plan gratis con la sede de ejemplo. | `#inicio?bienvenida=1` |
| cualquier ruta con `?politica=datos\|terminos` **[I-1]** | «Actualizamos la Política…» / «Publicamos los Términos…» (diálogo) | Cualquiera con sesión | Versión y «Qué cambió» en recuadro «[… lo pone el dueño]»; «Leer la política completa»; «Ahora no» o **Esc**; «Aceptar» (aviso: queda registrada). | La pantalla de abajo |
| cualquier ruta de administración con la cuenta suspendida **[I-2]** | «El servicio está suspendido» (pantalla entera) | Dueño y administración | «Ver la suscripción» (solo el dueño), «Volver a mirar el estado», «Cerrar sesión». Nunca se suspende sola: lo decide una persona de RECABRA. | `#config/plan`, `#ingresar` |

---

### 1.7 Diálogo «Servicio al cliente de RECABRA» **[C-1]**

**Quién lo ve:** el dueño y la administración, solo si RECABRA encendió el chat. Lo abre la burbuja (§0).

- «Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m.» (texto de la app de hoy).
- Los mensajes: los tuyos a la derecha y los de RECABRA a la izquierda, con día y hora; un adjunto se ve con su clip y su nombre («comprobante-diciembre (ejemplo).pdf»).
- «Tu mensaje para RECABRA»; «Adjuntar un PDF o una imagen» («PDF o imagen, hasta 5 MB»; la «i» dice que el comprobante de una transferencia va con el clip); «No asociar a la cuenta de cobro».
- «Enviar» → aviso «Mensaje enviado a RECABRA». «Cerrar» o **Esc** → el foco vuelve a la burbuja.

## 2. Vender espacios adicionales

> **Ronda 14: Vender, rehecho para vender cómodo.** `#s/X/vender` y `venta/1` son **la misma pantalla** (el paso 1); lo de §2.1 «Vender por tipo» queda solo para `?f=vencen` (lo que vence, desde el Inicio). Lo de abajo en §2.1 y §2.2 › Paso 1 describe la ronda 13 y vale como historia; lo vigente es este bloque y §16.
>
> **`#s/X/vender[/K][?tipo=T]` = `venta/1`: «Vender un espacio», paso 1.**
> - **Arriba**, el título y los cuatro pasos (los ya hechos son enlaces para volver); a la derecha, «Línea de tiempo» y **«Presentar al proveedor»**.
> - **Las fechas primero**, en una franja a todo el ancho: «¿Para qué fechas?» (1 mes, 3 meses, 6 meses, Navidad, Escolar), «Del … al …» y «Otras fechas». Todo lo de abajo se cuenta en esas fechas.
> - **El plano**, con los tipos como **filtros** encima (Todos · Góndola, por lado · Punta de góndola · Nevera de puertas, cada uno con cuántos libres hay en tus fechas) y «Solo lo libre». Al elegir un tipo, el plano lo ilumina y sus códigos salen como **casillas** debajo de los filtros. También se elige tocando el plano. La leyenda va al pie del plano.
> - **«Tu venta»**, a la derecha y siempre a la vista: cada mueble elegido con su tarifa y «×» para quitarlo, las fechas, **la suma al mes** y **«Continuar (N)»** (atajo **Ctrl Enter**).
> - **Debajo del plano**: «Cuándo se libera cada espacio» (la escalera A·4), «Libres solo una parte de tus fechas» y el plegado «Vendidos o apartados».
> - Si se abre con un mueble ocupado (`vender/K`), un aviso dice hasta cuándo y trae «Ver la ficha del espacio».
> - **A 390:** pasos y acciones, fechas, filtros y casillas, «Ver el plano» (el plano es opcional), «Tu venta» y, al final, la escalera y lo demás.
>
> **Pasos 2 a 4 y «Venta lista»:** el contrato ocupa el ancho (la misma forma de antes: fila por mueble con lápiz y pie fijo con el total y «Siguiente»); a la derecha, **«Dónde quedan»**, el plano en miniatura con los muebles marcados y «Cambiar los muebles o las fechas». En el paso 2, **«Cerrar sin mostrar»** salta el paso 3. **Ctrl Enter** toca el botón principal de cada paso; **firmar no tiene atajo**.
>
> **«Presentar al proveedor»** (pasos 1 y 3): se esconden las pestañas, el buscador, la configuración, el chat, la ficha del espacio, «Solo lo libre» (queda siempre encendido), «Vendidos o apartados» y la línea de tiempo; una franja oscura dice «Estás presentando»; «Tu venta» muestra su precio y «Salir de presentar» en vez de «Continuar». **Esc** o «Salir de presentar» vuelven. Los pasos 2 y 4 (precio y firma) apagan el modo presentar.


### 2.1 `#s/X/vender` (y `#s/X/vender/K`): Vender espacios adicionales

**Quién la ve:** administración.

**Variantes:**

| Ruta | Qué cambia |
|---|---|
| `?tipo=gondola\|punta\|nevera\|mural\|isla` | Ilumina ese tipo en el plano |
| `?solo=1` | Solo lo libre |
| `?f=vencen` | Resalta lo que vence en 30 días, con los días que faltan |
| `/K` | Marca un espacio. Si está ocupado, dice hasta cuándo |

**Qué se puede hacer:**

- **Plano isométrico** con leyenda (libre, vendido, apartado, vendido en parte, elegido) y el conmutador «Solo lo libre».
  - Tocar un mueble disponible lo marca o lo desmarca: entra en la elección y el plano pasa a su tipo.
  - Tocar uno ocupado lleva a `#s/X/vender/K`, con la línea «ocupado hasta …» o «apartado hasta …».
  - Los números negros sobre el plano son los muebles de «Te toca a ti» del Panel de ventas, en su orden.
- **Columna derecha, paso a paso:**
  1. «¿Qué tipo de mueble quieres vender?»: cada tipo con sus disponibles y su tarifa. Lleva a `?tipo=T`. Los tipos sin nada libre salen apagados.
  2. Con un tipo elegido salen sus códigos como casillas (✓). Al pasar el mouse o el foco por un código, se marca en el plano. Para volver: «Todos los tipos» y «Elegir de otro tipo».
  3. **El resumen de la elección** (fijo abajo de la columna): las fichas de lo elegido con «Quitar», la suma con la tarifa y **«Continuar con el contrato»** (deshabilitado sin elegir: «Elige al menos un mueble.»).
- «Vender un espacio» (arriba).
- Sin muebles que se vendan, la pantalla queda vacía y ofrece «Diseñar el plano».

**Lleva a:**

| Desde | A |
|---|---|
| «Continuar con el contrato» | `#s/X/venta/2` |
| «Vender un espacio» | `#s/X/venta/1?nuevo=1` |
| Vacío | `#s/X/diseno` |

- **[C-4]** Si tocas un mueble ocupado, la línea «ocupado hasta el …» trae «Ver la ficha del espacio» (§2.5).
- **[C-5]** En la cabecera, «Línea de tiempo» (§2.4), junto a «Vender un espacio».

### 2.2 El asistente de venta: `#s/X/venta/1` a `/4` y `/listo`

**Quién lo ve:** administración.

**El plano está a la izquierda.** En el paso 1 se elige ahí. En los pasos 2 a 4 muestra lo elegido. En el celular no sale.

**Arriba, los 4 pasos.** En los pasos 2 a 4, el pie fijo lleva «Atrás», el valor del contrato y «Siguiente».

**Formas de entrar** (parámetros):

| Parámetro | Qué hace |
|---|---|
| `nuevo=1` | Empieza de cero |
| `e=K` | Entra con un espacio elegido |
| `p=proveedor` | Trae el proveedor |
| `d=fecha` | Fija desde cuándo |
| `parte=N` | Vende el N % de la cara |
| `solo=1` | Solo lo libre |
| `ap=ID` | Firma un apartado que ya existe; si el apartado tiene varios muebles del mismo proveedor, se firman juntos (ronda 15) |
| `falta=1` | Muestra el error de proveedor |
| `demo=1\|4\|8` | Ejemplos del prototipo |

#### Paso 1, `venta/1`: «Qué y cuándo»

**Qué se puede hacer:**

- **Fechas:**
  - atajos: 1 mes, 3 meses, 6 meses, Navidad o Escolar;
  - «Otras fechas»: desde y hasta.
- **El plano** (se toca un libre para elegirlo) y el conmutador «Solo lo libre».
- **«Libres en tus fechas: N»** (ronda 13: en la forma compacta de Vender por tipo): cada tipo con cuántos libres, cuántos elegidos y su tarifa; al tocarlo se abren sus códigos como casillas («Elegir la …» / «Quitar la …»). Al tocar un mueble en el plano, se abre su tipo en la barra.
  - Si tocas uno ocupado, sale una alerta con cuándo se libera y hasta 3 libres parecidos para elegir.
- **«Libres solo una parte de tus fechas»** («i» con la definición): «Desde el …» lleva a `venta/2?e=K&d=fecha`.
- **Plegado «Vendidos o apartados en tus fechas»:** cada uno dice cuándo se libera. Los vendidos en parte traen «Vender el N % libre», que lleva a `venta/2?e=K&parte=N`.

**Lleva a:**

| Desde | A |
|---|---|
| «Cancelar» | `#s/X/vender` |
| «Siguiente: para quién y a qué precio» (deshabilitado sin elegir) | `venta/2` |

**Dónde va cada cosa (ronda 13).** En la barra lateral, solo lo que decide: los pasos, «¿Para qué fechas?» con «Del … al …», «Libres en tus fechas» y el pie («Cancelar», «Siguiente»). **Debajo del plano**, en una tarjeta a su ancho: «Cuándo se libera cada espacio», «Libres solo una parte de tus fechas» y el plegado «Vendidos o apartados». En el código van plano → barra → lo de abajo: así los recorre el teclado y así quedan a 390 (la barra primero, después la escalera y lo demás; el plano sigue oculto en el celular).

- **[C-5] «Cuándo se libera cada espacio»**, debajo del plano (ronda 13; en la ronda 12 iba en la barra, bajo las fechas): la escalera que el dueño aprobó (A·4, `docs/engram/01`). Para la duración elegida, cuántos espacios quedan libres si el contrato arranca cada uno de los próximos 120 días. A todo el ancho del bloque, **sin eje vertical**: cada meseta lleva su cifra; **peine de días** bajo el eje; debajo de cada fecha, los códigos que se liberan («+PUN-05») o que se ocupan («−…»); las temporadas que se venden, de fondo. **El cursor escribe la lectura** arriba a la derecha: «Si arrancas el 30 dic 2026 → 7 libres». Con el mouse o con el teclado (← → un día, Mayús una semana, Inicio y Fin); **tocar un día o Enter fija las fechas** (misma duración) y la lista de abajo cambia. La «i» lo explica.
- **`venta/2?e=K&d=…&h=…`** (de la línea de tiempo): arranca con ese espacio y esas fechas exactas.

#### Paso 2, `venta/2`: «Para quién y a qué precio»

**Ronda 13:** con varios muebles, la lista «N muebles · en negrita, lo propio de cada uno» (con su lápiz por fila) va **debajo del plano**; si alguno choca, la barra lo dice en una alerta roja y la fila queda marcada en la lista.

**Qué se puede hacer:**

- **Lo común a todos los muebles:**
  - las fechas, con «Cambiar», que lleva a `venta/1`;
  - **«Mostrar en 3D»**, que abre el visor (§2.3);
  - el proveedor, con los recientes primero;
  - la marca (opcional).
- **El valor:** Total, Mensual o % de ventas.
  - En Mensual, el precio sale de la tarifa; «Cambiar» abre el campo.
- **Con varios muebles,** una fila por mueble con código, fechas, proveedor y valor:
  - el lápiz «Cambiar …» abre su editor: desde, hasta, proveedor y marca, con «Listo», «Igual que los demás» y **Esc**;
  - lo propio de cada mueble va en negrita;
  - si sus fechas chocan con otra venta, la fila sale con borde rojo y el motivo;
  - con más de 6 muebles, la lista se desplaza dentro de su caja.
- **Con un solo mueble,** el plegado «Vender por partes o por porcentaje de la cara»: la cara entera, el 50 % o el 30 %, y **[I-9]** «Por tramos» (de izquierda a derecha; 4 en una góndola) o «Por entrepaños» (de arriba abajo; 5 en una góndola): se tocan los que se venden, y el % sale solo («Eliges 2 de 4: el 50 % de la cara. Así Marta sabe dónde va»). Lo vendido así ya queda ubicado en la cara; lo vendido por % queda «Falta ubicarla en la cara».
- **Plegado «Correo y nota para el proveedor».**
- **Estado de error:** «Falta el proveedor: sin él no se puede firmar».

**Lleva a:**

| Desde | A |
|---|---|
| «Atrás» | `venta/1` |
| «Siguiente: mostrárselo» | `venta/3` |

**Modo editar [I-4]** (`venta/2?editar=ID[&linea=K]`, desde la ficha o el «⋯»): el mismo paso con todo el contrato de ese proveedor cargado (con `linea`, abierto el editor de ese mueble). El título es «Editar el contrato con [proveedor]». Abajo: «Volver a la ficha» y «Siguiente: revisar y avisar», que lleva a `venta/4?editar=ID`: «Guardar y avisar», con la lista de lo que cambia (antes → ahora), a quién se le envía de nuevo (comercial; el proveedor, solo su contrato, «Tu contrato cambió»; montaje, sin precios) y los botones «Atrás», «No guardar» (vuelve a la ficha) y **«Guardar y reenviar»** (deshabilitado si choca o falta el proveedor) → la ficha, con aviso y «Deshacer». Salir del asistente sin guardar no deja nada a medias.

#### Paso 3, `venta/3`: «Mostrárselo al proveedor»

**Ronda 13:** con varios proveedores, los botones «Mostrar a …» tienen el alto normal, y lo que verá el proveedor va en una «i».

**Qué se puede hacer:**

- Ver la vista 3D previa.
- **«Mostrar en pantalla completa»**: abre el visor (§2.3).
  - Con varios proveedores hay un botón por proveedor, «Mostrar a … (N muebles)», y cada uno ve solo lo suyo.
- El paso se puede saltar.

**Lleva a:**

| Desde | A |
|---|---|
| «Atrás» | `venta/2` |
| «Siguiente: cerrar la venta» | `venta/4` |

#### Paso 4, `venta/4`: «Cerrar la venta»

**Ronda 13:** con varios muebles, «El contrato, mueble por mueble» (los muebles de cada proveedor y «Cada proveedor firma su parte») va **debajo del plano**; en la barra quedan la frase («Vendes 4 muebles en un contrato, a 2 proveedores», con una «i»), las alertas, «Qué pasa al cerrar» y el pie.

**Qué se puede hacer:**

- Leer la frase de la venta. Con varios muebles, un grupo por proveedor con lo que firma cada uno.
- Leer «Qué pasa al cerrar».
- **Alertas** («Firmar» y «Apartar» quedan deshabilitados mientras falte algo):

  | Alerta | Enlace | Lleva a |
  |---|---|---|
  | Un mueble choca con otra venta | «Cambiar sus fechas» | `venta/2` |
  | Falta el proveedor | «Escribir el proveedor» | `venta/2?falta=1` |

- **Botones:**
  - «Apartar sin firmar»: no sale al firmar un apartado (`?ap=`);
  - **«Firmar contrato»**: muestra «Firmando…» y pasa a `venta/listo?t=firmado`, o a `t=apartado` si se apartó.

**Lleva a:**

| Desde | A |
|---|---|
| «Atrás» | `venta/3` |
| «Cancelar» | `#s/X/vender` |
| «Firmar contrato» | `venta/listo?t=firmado` |
| «Apartar sin firmar» | `venta/listo?t=apartado` |

#### Venta lista, `venta/listo`

**Qué se puede hacer:**

- Leer «Listo: vendiste / apartaste …», con los datos.
- **Sin «Deshacer»** (decisión del dueño, ronda 15): una línea dice qué correo salió («Ya le enviamos el resumen a …»; en la sede de ejemplo, que no salió ninguno) y «Si algo quedó mal, ábrelo en su ficha: ahí lo editas o lo terminas».
- Seguir con «Qué sigue»: «Subir el dibujo» del armado.

**Lleva a:**

| Desde | A |
|---|---|
| «Subir el dibujo» | `#s/X/vender/panel?m=ID#armado` |
| «Ver su tarjeta» | `#s/X/vender/K` |
| «Vender otro espacio» | `venta/1?nuevo=1` |
| Sin venta en curso: «Ver las tarjetas de venta» | `#s/X/vender` |

### 2.4 `#s/X/vender/linea[?k=K&d=…]`: Línea de tiempo de la sede **[C-5]** (ronda 12)

**Quién la ve:** administración, también en la reunión con el proveedor: **las barras dicen «Vendido», «Apartado» o «Vendido en parte», nunca quién ni por cuánto** (lo dice la «i»).

- Un carril por cada espacio que se vende, 12 meses desde hoy, con las rayas de los meses.
- Cada hueco libre es un enlace («Punta de góndola 5: libre del 20 dic 2026 al 15 dic 2027»). Al tocarlo, debajo del carril: «Punta de góndola 5 disponible del … al … · N días» y **«Contratar estas fechas»** → `venta/2?e=K&d=…&h=…`.
- A 390, los carriles se deslizan de lado y miden 44 px de alto.
- «Vender un espacio»; «← Vender» o **Esc**.

### 2.5 `#s/X/vender/K/ficha`: Ficha del espacio **[C-4, C-8]** (ronda 12)

**Quién la ve:** administración. Se llega desde Vender (un mueble ocupado), desde el historial (§3.8) o el buscador.

- «← Vender»; el nombre, su código, su estado y cuándo se libera; «Vender» (si está libre) o «Renovar» (si vence en 30 días), «Ver en 3D» y «Ver en el plano».
- El resumen: Tipo, Dónde, Tarifa y cuántos contratos tuvo.
- **«Línea de tiempo»** del espacio, de jul 2025 a dic 2027: lo vendido, lo apartado y lo que terminó o se canceló, con la raya de hoy.
- **«Contratos de este espacio»**: los vivos y los viejos, con proveedor, fechas, valor y cómo están; los vivos llevan «Ver la ficha» (§3.2).
- **«Archivos»** (C-8): los mismos de la pestaña de la ficha del contrato, con «Subir un archivo».

### 2.3 Visor 3D

Puede salir de dos formas:

- **Como capa** («Mostrar en 3D» o «Mostrar en pantalla completa»);
- **Como página:** `#mostrar/X/borrador`, `#mostrar/X/esp-K` y `#mostrar/ejemplo/galletas`.

**Quién lo ve:** administración, y el proveedor (§7).

**Qué se puede hacer:**

- Ver el nombre del proveedor, su espacio y sus fechas.
- Cambiar la toma: «De frente», «Tres cuartos» o «De cerca».
- No muestra precios ni a otros proveedores.

**Lleva a:**

| Forma | Cómo se sale |
|---|---|
| Capa | «Volver a la venta» o **Esc**: vuelve a donde estaba |
| Página, en administración | «Volver a Vender» o **Esc**: va a `#s/X/vender[/K]` |

---

**[C-6] Ronda 12: las herramientas de la reunión**, en una franja bajo la cabecera del visor (solo administración; el proveedor con su enlace no las ve):

| Botón | Qué hace |
|---|---|
| «Probar su producto» | Diálogo «Probar su producto en el mueble»: los productos de ese proveedor (ejemplo) o «Subir otro producto, con foto y medidas» (nombre, ancho, alto, fondo, «Elegir la foto»); «Ponerlo en el mueble» → el espacio se llena con su producto y una nota: «es solo para mirar, no cambia el contrato». Después: «Cambiar el producto» y «Quitar el producto». |
| «Antes y después» (se queda apretado) | La escena partida en dos, con el mismo encuadre: «Antes: así está hoy» y «Después: con …». A 390, una arriba de la otra. |
| «Recorrer la tienda» (se queda apretado) | La cámara va de parada en parada («Parada 2 de 4: Góndola 2 · lado A», con ‹ ›). Caminar en primera persona va en un recuadro: «[Decide el dueño: ¿se mantiene caminar en primera persona?]». |
| «Bajar la lámina» | Diálogo: PDF o imagen, «Con el producto que probaste»; «Bajar» → aviso. Lleva solo lo de ese proveedor. |

## 3. Panel de ventas

### 3.1 `#s/X/vender/panel`: Panel de ventas

**Quién lo ve:** administración.

**Parámetros:**

| Parámetro | Qué hace |
|---|---|
| `grupo=tu\|otros\|bien\|fin` | Filtra la tabla por columna |
| `vista=v7\|v30\|v90\|armar\|bajo` | Vista guardada de la tabla |
| `q=texto` | Busca en la tabla |
| `orden=campo` o `-campo` | Ordena la tabla |
| `pag=N` | Página de la tabla |
| `todas=1` | Muestra todo «Te toca a ti» |
| `contrato=ID`, `planilla=1` | Enlaces viejos: llevan a `/panel/contrato/ID` y `/panel/planilla` |
| `m=ID` | Elige el armado a revisar |
| `simular=cargando\|error` | Estados del prototipo |

**Qué se puede hacer:**

- **Cabecera.** La frase que suma, en una línea: «14 muebles vendidos en 12 contratos: 6 te tocan a ti, 3 esperan a otros, 4 van bien y 1 ya terminó.» Tiene tres botones:

  | Botón | Lleva a |
  |---|---|
  | «Cargar de una planilla» **[I-10]** | La página §3.6 (`/panel/planilla`) |
  | «Exportar CSV» | Descarga el archivo, con un aviso (mismo formato que la planilla) |
  | «Vender un espacio» | `venta/1?nuevo=1` |

- **Pastillas (ronda 11), debajo del subtítulo:** lo que pide atención y no es de un mueble vendido. Cada pastilla lleva un número y un verbo, y solo sale si tiene algo. El número no cambia las columnas.

  | Pastilla | Lleva a o abre |
  |---|---|
  | «8 espacios libres · Vender» (la «i» dice: 6 enteros y 2 con una parte libre) | `#s/X/vender?solo=1` |
  | «1 aviso de quien monta · Ver» | Diálogo §3.1a |
  | «3 datos por corregir · Revisar» **[I-11]** | La página §3.7, `/panel/corregir` |

  «Galletas (ejemplo) vende más de lo que ocupa» ya no se repite: queda solo en «Rinde más que su espacio».

- **[C-4]** Junto a las vistas de la tabla, «Terminados y cancelados» lleva al historial completo (§3.8).

#### 3.1a Diálogo «Aviso de quien monta» (centrado)

- Una línea por aviso: «Marta (ejemplo) avisa: Dulces (ejemplo) quiere la Punta de góndola 6».
- «Venderla» → `venta/2?e=K&p=…`; «Descartar» → queda en «Hecho hoy» con «Deshacer».
- «Cerrar» o **Esc**: el foco vuelve a la pastilla.

- **El tablero «¿Cómo van tus ventas?», en tres columnas.**
  - Cada mueble vendido está en una sola columna.
  - El nombre de cada tarjeta abre la ficha del contrato (§3.2).
  - Si un mueble tiene varias cosas por hacer, cuenta una vez: su tarjeta lleva la más urgente y «y N más».

  **«Te toca a ti»** (N muebles, hasta 4; luego «Ver todos (N)» o «Ver menos»): cada tarjeta lleva su botón.

  | Botón | Cuándo sale | Lleva a o hace |
  |---|---|---|
  | «Revisar la foto» | Llegó la foto | `?m=ID#armado` |
  | «Firmar contrato» | Apartado | `venta/4?ap=ID` |
  | «Renovar» | Vence en 30 días | `venta/2?e=K&p=…&d=…`, o la ficha si no hay aviso |
  | «Subir el dibujo» | Vendido hoy, sin dibujo | `?m=ID#armado` |
  | «Resolver» **[I-8]** | Quien monta avisó que no se pudo | `?m=ID#armado` |
  | «Ubicarla en la cara» **[I-9]** | Una participación sin ubicar | La ficha, `/panel/contrato/ID?ver=cara` |
  | «Anotar las ventas» **[I-3]** | Un contrato por % sin el corte del mes | Diálogo §3.2b |

  **Menú «⋯» de cada tarjeta [I-4, I-5]** (en las tres columnas): «Ver la ficha»; según el caso, «Darle 7 días más» y «Soltarlo ya» (apartado), «Renovar» y «Ofrecérsela a otro» (vence en 30 días), «Ver el armado», «Recordarle a Marta», «Anotar las ventas», «Ver los cortes», «Dónde va en la cara»; y «Editar el contrato», «Reenviar el contrato» y «Terminar el contrato…» (ronda 15; en un apartado sigue «Cancelar el apartado…»).

  **«Esperando a otros»** (hasta 4; «Ver en la tabla»): «Marta manda otra foto», «Lo arma Marta», «Empieza el …». Algunas tarjetas traen «Recordarle a Marta (ejemplo)»: queda en «Hecho hoy», con aviso y «Deshacer».

  **«Todo bien»** (hasta 3; «Ver todos (N)»): «Vence el …». Sin botón.

  **Línea «N mueble(s) ya terminó»** (el último mes), con «Ver en la tabla».

- **Tabla «Contratos»:**
  - Se lee «14 muebles en 12 contratos. N muebles vencen en los próximos 30 días.»
  - Tiene buscador.
  - Tiene chips de vista, que cuentan muebles: Todos, Vence en 7, 30 o 90 días, Por armar y Bajo la tarifa.
  - Las columnas Espacio, Proveedor, Vence, Al mes y Qué pasa se ordenan.
  - Cada fila es un contrato. Si tiene varios muebles, una raya de fechas por mueble. Filtrada, dice «1 de los 2 muebles de su contrato».
  - El total, en una fila: «Vigentes hoy: N muebles, en N contratos, todas las páginas · 3 no se suman», con la plata. Cuáles no se suman (apartados, por empezar, vencidos) va en la «i» de al lado.
  - Cada fila abre la ficha (§3.2). La nota de la raya de fechas va en la «i» de la paginación.
  - Paginación de 6 contratos: «Anterior» y «Siguiente».
  - Filtrada por columna, sale «Quitar el filtro».
  - Con una vista de vencimiento, sale «Ver en el plano», que lleva a `#s/X/vender?f=vencen`.
  - **Estados:**
    - cargando (`simular=cargando`): «Cargando contratos…»;
    - error (`simular=error`): «No se pudieron cargar los contratos», con «Reintentar»;
    - vacío: «Ningún contrato coincide», con «Quitar los filtros».
- **«Hecho hoy»:** lo resuelto hoy, con «Deshacer» durante 10 minutos. Lo de antes dice «Ya no se puede deshacer». Una venta firmada no trae «Deshacer», y un contrato terminado dice «No se deshace» (ronda 15).
- **«Revisar el armado»** (columna derecha). Muestra el mueble de `?m=` o el primero pendiente.
  - **Foto por revisar:**
    - «Cómo debe quedar» contra «La foto de Marta»;
    - motivo (lista);
    - **«Aprobar»**: aviso «Foto aprobada: el contrato pasa a Vigente», con «Deshacer»;
    - **«Pedir otra foto»**.
  - **Por armar u otra foto pedida:** alerta con los días que lleva, y «Recordarle a Marta».
  - **Falta el dibujo:** «Subir la foto o el dibujo».
  - **Chips «También por revisar»:** llevan a `?m=ID#armado`.
  - **Vacío:** «Nada por revisar».
- **«Valor contratado»:** solo lectura. La cifra al mes, la barra contratado / apartado / libre, la tabla «Si todo estuviera vendido» y lo vendido bajo la tarifa. **Ronda 15:** un contrato por % de las ventas suma **lo de su último corte** (no el mínimo), y debajo va «Por % de las ventas», uno por fila: «Lo del último corte, oct 2026 · $ 552.000» o «$ 0 · todavía sin corte». La «i» lo explica. «Vigentes hoy» de la tabla suma lo mismo.
- **«Rinde más que su espacio»** («i» que dice que es interno): «Preparar propuesta» lleva a §3.4.
- Sin muebles que se vendan, la pantalla queda vacía y ofrece «Diseñar el plano».

### 3.2 Ficha del contrato: página propia, `#s/X/vender/panel/contrato/ID[?tab=muebles|cobro|correos|archivos|historial]`

**Quién la ve:** administración. (Hasta la ronda 10 era un cajón sobre el panel; desde la ronda 11 es una página. `?contrato=ID` lleva aquí.)

**Cómo está hecha.** Es la ficha de **una venta**. Si la venta tiene varios proveedores, adentro hay **un contrato por proveedor** («2 contratos, uno por proveedor», con una «i»: cada uno firma y recibe solo el suyo). Cualquier `ID` de la venta abre la misma ficha.

- **Arriba:** «← Panel de ventas»; el título con los muebles («Góndola 4 · lado A y Punta de góndola 8»), sus códigos y su estado.
- **Una barra de acciones:** «Editar» y «Reenviar» (con un proveedor, botones; con varios, cada uno abre «El contrato con [proveedor]») y «⋯» «Más acciones de esta venta»: «Ver en el plano», «Ver el armado», «Soltarlo ya» y «Ofrecérsela a otro» (si aplica) (ronda 15: ya no trae cancelar). **«Terminar contrato»** (ronda 15), a la vista: con un mueble, un botón; con varios, un menú: «Solo la [mueble]…» por cada uno, «El contrato con [proveedor]: N muebles…» (si ese proveedor tiene más de uno) y «Toda la venta: N muebles…» (si hay más de un proveedor). Todos abren §3.2a. Si es un apartado: «Firmar contrato» y «Darle 7 días más»; si vence en 30 días: «Renovar».
- **El resumen, en una fila:** Qué se vendió · A quién · Cuánto al mes · Hasta cuándo.
- **Si es un apartado [I-5]:** una línea «Apartado sin firmar hasta el …»; qué pasa si caduca va en la «i».
- **Pestañas:**

  | Pestaña | Qué tiene |
  |---|---|
  | «Muebles y fechas» | Un bloque por contrato, con el proveedor de título. Cada mueble: nombre, código, fechas, marca, quién lo monta, valor y estado; con varios, su «⋯» («Editar este mueble», «Terminar solo este mueble…»). **[I-9]** En una participación, «Dónde va en la cara» (`?ver=cara`): los 10 tramos, «Falta ubicar a …», «Acomodar solas» y «Dibujar a mano» (`&mano=ID`). |
  | «Cobro» | Por contrato: valor fijo, o el % de sus ventas con su corte. **[I-3]** Con %, la tabla de cortes, «Anotar las ventas de [mes]» (diálogo §3.2b) y «En «Valor contratado»»: «$ 552.000 al mes · lo del último corte, oct 2026» o «$ 0 · todavía sin corte» (ronda 15, decisión del dueño). `?ver=cortes` abre esta pestaña. |
  | «Correos» **[I-7]** | El correo de cada proveedor y la lista: «Contrato nuevo», «Tu contrato cambió», «Aviso de montaje, sin precios», cada uno con «Ver el correo». El del proveedor trae solo su contrato. En la sede de ejemplo no sale ningún correo (va en la «i»). |
  | «Historial» | Lo firmado, lo editado, lo cancelado y lo de quien monta. |

**Lleva a:**

| Desde | A |
|---|---|
| «Ver en el plano» | `#s/X/vender/K` |
| «Firmar contrato» (si está apartado) | `venta/4?ap=ID` |
| «Renovar» (si vence en 30 días) | `venta/2?e=K&p=…&d=…` |
| «Editar» / «Editar este mueble» | `venta/2?editar=ID[&linea=K]` (§2.2, modo editar; «Volver a la ficha» vuelve aquí) |
| «Reenviar» | Diálogo: a quién le llega de nuevo (el proveedor, solo lo suyo; montaje, sin precios) |
| «Terminar contrato» | Diálogo §3.2a |
| «Abrir la tarea» (en el correo de montaje) | `#t/k3m9-ejemplo` |
| «← Panel de ventas» o **Esc** | El panel como estaba (filtros y página), con el foco en la fila o tarjeta de donde se vino |

**[C-8] Pestaña «Archivos»** (ronda 12, entre «Correos» e «Historial»): los archivos de los muebles de la venta (PDF, Excel o foto), con tipo, peso, mueble y fecha; «Bajar» y «Eliminar…» (diálogo: se quita de la ficha del mueble para todos; durante 10 minutos se deshace, después no se recupera; «Eliminar» → aviso con «Deshacer»). Abajo, «Subir un archivo» («PDF, Excel o una foto: la planometría, el contrato firmado, fotos viejas»). En la ficha de c5 (EJEMPLO) hay tres de ejemplo.

#### 3.2a Diálogo «¿Terminar el contrato…?» **[I-4]** (ronda 15; antes «¿Cancelar el contrato…?»)

- **Qué se termina** (solo si hay más de una opción): «Solo la [mueble]», «El contrato con [proveedor]: N muebles» y «Toda la venta: N muebles de M proveedores». Cambiar la opción cambia el título y la lista de a quién se avisa.
- Qué pasa: «Termina hoy, 16 dic 2026»; el espacio queda libre en Vender y deja de contar; el dibujo y la foto se quedan.
- «Motivo (queda en la bitácora; no va en ningún correo)»: El proveedor desistió · Se cargó mal · La tienda necesita el espacio · Otro motivo.
- **«A quién le avisamos por correo»**, cada fila con «Ver el correo» (se abre ahí mismo):
  - cada proveedor, «Tu contrato terminó», **solo con sus muebles y sin el motivo**; sin correo: «[Proveedor] no tiene correo: avísale tú»;
  - quien monta, **sin precios**: «Retira la exhibición» de lo que ya estaba armado y «Ya no tienes que armarla» de lo que se le mandó y no se armó; si todavía no le había llegado el armado: «A Marta no le llega nada de la …»;
  - en la sede de ejemplo: «En la sede de ejemplo no sale ningún correo: es para practicar».
- «No se deshace. Si fue un error, vuelve a venderlo desde Vender.»
- «Dejarlo así» o **Esc**; «Sí, terminar» («Sí, terminar toda la venta») → la ficha (si quedan muebles) o el panel, con el aviso «Terminaste … Les avisamos por correo a …» **sin «Deshacer»**; queda en «Hecho hoy» con «No se deshace».
- Un apartado sigue con su diálogo «¿Cancelar el apartado…?»: al proveedor no le llega ningún correo.

#### 3.2b Diálogo «Las ventas de [mes] en la [mueble]» **[I-3]**

- Lo vendido por ese proveedor en ese mueble, del 1 al último día del mes; nunca ventas de otro proveedor.
- Con el ERP conectado: «Según tu ERP: $ …» con «Ponerlo».
- Campo «Lo vendido» y «Se cobra el N %: $ …», en vivo.
- «Cancelar» o **Esc**; «Guardar el corte» → aviso con «Deshacer»; el mueble pasa a «Todo bien».

### 3.3 Revisar el armado

**[I-8]** Si quien monta avisó que no se pudo: «No se pudo armar: [motivo]», quién y cuándo, y su nota; «Volver a mandarlo a armar» (aviso con «Deshacer») o «Terminar el contrato…» (§3.2a).

Es el bloque de §3.1, enlazado con `?m=ID#armado`. Lo abren el buscador, el Inicio, las tarjetas y «Subir el dibujo».

### 3.6 Cargar contratos de una planilla: página propia, `#s/X/vender/panel/planilla[?paso=2]` **[I-10]**

**Quién lo ve:** administración. (Era un cajón; `?planilla=1` lleva aquí.)

- **Paso 1, «Elegir la planilla»:** las columnas (Espacio, Sede, Proveedor, Correo, Marca, Valor al mes, Desde, Hasta y Nota; las fechas, día primero), que es el mismo formato de «Exportar CSV»; «Arrastra el archivo o toca para elegirlo» y «Elegir la planilla» → paso 2.
- **Paso 2, «Revisar y guardar»:** fila por fila, «Lista», «Con aviso» (con el motivo) o «No entra» (con el motivo). «Atrás» y **«Guardar N y avisar»** → el panel, con aviso y «Deshacer». En la sede de ejemplo no sale ningún correo.
- «← Panel de ventas» o **Esc** vuelven al panel.

### 3.7 `#s/X/vender/panel/corregir`: Datos por corregir **[I-11]** (ronda 11)

**Quién lo ve:** administración. Se llega por la pastilla «N datos por corregir · Revisar».

- Subtítulo «N casos en [sede]», con una «i»: no son muebles vendidos y no cuentan en las columnas.
- Un caso por fila, con sus botones:

  | Caso | Botones |
  |---|---|
  | «Contrato sin mueble en el plano» | «Ubicarlo en el plano» (→ `#s/X/diseno`) · «Cancelar el contrato de la base» |
  | «Contrato que solo vive en el plano» | «Pasarlo a la base» |
  | «Contratos cargados antes: ¿el valor es al mes o el total?» | «Es al mes» · «Es el total» |

- Cada acción da un aviso con «Deshacer» y queda en «Hecho hoy» del panel; el caso sale de la lista y la pastilla baja en uno.
- Sin casos: «Nada por corregir», con «Volver al Panel de ventas».
- «← Panel de ventas» o **Esc** vuelven al panel, con el foco en la pastilla.

- **[C-8]** Cuando quien monta avisa «El plano no coincide con la tienda» (§7.10), sale aquí un caso más, arriba: «El plano no coincide con la tienda», con lo que avisó, «Abrir Diseñar el plano» y «Descartar». La pastilla del panel sube en uno.

### 3.8 `#s/X/vender/panel/historial[?fin=termino|cancelado|reemplazado&q=…]`: Historial de contratos **[C-4]** (ronda 12)

**Quién lo ve:** administración. Se llega por «Terminados y cancelados» (§3.1) o el buscador.

- «Terminados, cancelados y reemplazados en EJEMPLO, sin límite de fecha.» y «Bajar en Excel» (aviso con el nombre del archivo).
- Buscador y chips con su número: Todos · Terminados · Cancelados · Reemplazados.
- Tabla: Espacio (lleva a la ficha del espacio, §2.5), Proveedor, Fechas, Al mes y «Cómo terminó» («Terminó el …», o «Cancelado el …» / «Reemplazado el …» con el motivo).
- Incluye lo que se cancela en la sesión. Vacía: «Ningún contrato coincide», con «Quitar los filtros».
- «← Panel de ventas» o **Esc**.

### 3.4 `#s/X/vender/negociacion/galletas`: Propuesta para Galletas (ejemplo)

**Quién la ve:** administración. Es interna: compara proveedores.

Solo existe si la sede tiene un caso de «rinde más que su espacio». En el ejemplo, solo EJEMPLO.

**Qué se puede hacer:**

- Ver sus ventas en la sede: el total, «antes y durante el espacio» y ocupa contra vende.
- Leer las ventas por metro de anaquel, con su «i».
- Ver el espacio que se le puede ofrecer (el % libre) y el campo «Precio que fijas tú, al mes».

**Lleva a:**

| Desde | A |
|---|---|
| «Ver la lámina» | `#lamina/X/galletas` |
| «Venderle el 30 %» | `venta/2?e=GON-01-A&parte=30&p=galletas` |
| «← Panel de ventas» | `#s/X/vender/panel` |

### 3.5 `#lamina/ejemplo/galletas`: Lámina para Galletas (ejemplo), vista de administración

**Quién la ve:** administración, y el proveedor (§7).

**Qué se puede hacer:**

- Ver solo los datos de ese proveedor: su espacio, sus ventas por producto, su evolución y el espacio adicional que se le ofrece, con su precio.
- «Enviar por correo» (aviso) y «Descargar PDF» (aviso).

**Lleva a:**

| Desde | A |
|---|---|
| «Mostrar en la reunión» | `#lamina/ejemplo/galletas?como=prov` |
| «← Propuesta» | §3.4 |

---

## 4. Planogramas

### 4.1 `#s/X/planogramas` y `#s/X/planogramas/K`: Planogramas (lista y cara)

**Quién la ve:** administración.

**Variantes:**

| Ruta | Qué muestra |
|---|---|
| `#s/X/planogramas` sola | Abre la primera cara con planograma |
| `/K` de una cara **sin** planograma | Abre Nuevo planograma (§4.4) con esa cara elegida |
| Una sede sin caras que lleven planograma | Vacío, con «Diseñar el plano» |
| Una sede sin ningún planograma | Nuevo planograma |

**Qué se puede hacer:**

- **«Nuevo planograma»** (arriba): lleva a §4.4.
- **Columna izquierda:**
  - **Minimapa «Dónde queda»** (arriba de la lista): marca la cara elegida y la que tiene el mouse o el foco. Tocar un mueble con planograma lleva a `planogramas/K`; si tiene dos caras, alterna entre ellas.
  - **Lista de caras:** cada cara con planograma muestra versión y estado, y lleva a `planogramas/K`. Las caras sin planograma traen «Crear», que lleva a `planogramas/nuevo?tipo=T&cara=K`.
- **La cara:**
  - versión y estado;
  - **«Publicar»** (en borrador; deshabilitado si está vacía): «Rige desde el 5 ene 2027», con aviso y «Deshacer»;
  - **«Nueva versión de esta cara»**: lleva a `K/borrador`.
- **Herramientas:**
  - «Agregar productos» abre el diálogo §4.1a;
  - «Ubicar en la cara» (`?ubicar=1`): − y + de frentes por producto;
  - «Sugerir el reparto» lleva a `K/sugerir`;
  - «Guía numerada»: aviso de descarga;
  - «Historial» abre el diálogo §4.1b.
- **El dibujo de la cara** (alzado con entrepaños y frentes) y la tabla **«Guía numerada»**: frentes, de la cara, de las ventas («i») y diferencia.
- **Cara vacía:**
  - «Agregar los productos de esta cara»;
  - plegado «Copiar de otra cara», con un botón por cara. Copia los productos al borrador, con aviso.
- «Ver cómo va en el Panel de planogramas» lleva a `#s/X/planogramas/panel?c=K#armado`.

- **[C-9] Ronda 12:** «Guía numerada» abre la guía para imprimir (§4.5). La cara trae su menú «⋯»: «Retirar el planograma publicado…» (si no es un borrador), «Ver la guía para imprimir» y «Quién puede publicar» (Configuración › Equipo).

#### 4.1c Diálogo «Retirar el planograma publicado» **[C-9]**

Texto de la app de hoy: la cara queda «Sin planograma publicado» (hoy rige la versión N); la guía de montaje de esa versión deja de mostrarse a quien monta; la versión no se borra (queda en «Versiones» y se puede volver a publicar, como borrador); si era lo único en uso de la sede, la sede deja de contarse en la próxima cuenta de cobro. «Dejarlo publicado» o «Sí, retirarlo» → aviso con «Deshacer»; la cara pasa a «Crear» en el Panel de planogramas.

#### 4.1a Diálogo «Agregar productos a la cara»

- Buscar en el ERP y marcar las casillas de productos.
- «Cancelar» o **Esc** cierran.
- **«Agregar a la cara»** lleva a `planogramas/K/borrador`, con el aviso de cuántos frentes cedió el más grande.

- **[C-9] Ronda 12:** dos pestañas arriba, «Del ERP» (lo de antes) y **«Escribir a mano»**, para lo que el ERP no trae: Nombre, «Qué es» (Marca propia · Promoción · Categoría · Producto · Grupo) y «Color en la guía» (Violeta, Cian, Fucsia, Pervinca). Las pestañas se cambian también con ← →.

#### 4.1b Diálogo «Historial de la …»

- Las versiones, con fecha y estado.
- «Cerrar» o **Esc** cierran.

### 4.2 `#s/X/planogramas/K/sugerir`: Sugerir el reparto según ventas

**Quién la ve:** administración. Es la misma pantalla que §4.1, con un panel más.

**Qué se puede hacer:**

- Elegir qué se mide (`?medir=unidades|pesos|mezcla`). «Margen» está deshabilitado: hace falta el costo del ERP.
- Leer el periodo y los topes.
- Ver la tabla de hoy contra lo sugerido, con el porqué de cada producto.

**Lleva a:**

| Desde | A |
|---|---|
| «Cambiar en Configuración» | `#config/ajustes` |
| «Cerrar» | `planogramas/K` |
| **«Pasar al borrador»** | `planogramas/K/borrador` |

### 4.3 `#s/X/planogramas/K/borrador`: Borrador del planograma

**Quién la ve:** administración. Es §4.1 con el borrador de la siguiente versión.

**Qué se puede hacer:**

- Agregar productos, ubicar y sugerir.
- **«Publicar»**: aviso «Publicaste la versión N: rige desde el …», con «Deshacer». A quien monta le llega el armado.

### 4.4 `#s/X/planogramas/nuevo[?tipo=T&cara=K]`: Nuevo planograma

**Quién la ve:** administración.

**Qué se puede hacer:**

- **Plano isométrico** solo con lo que lleva planograma: sin planograma, con planograma o elegida. Tocar una cara lleva a `nuevo?tipo=T&cara=K`; si ya tiene planograma, solo cambia el tipo.
- **Columna derecha:**
  1. «¿De qué tipo de mueble es la cara?»: cada tipo con sus caras y cuántas no tienen planograma. Lleva a `?tipo=T`.
  2. Con un tipo, sus caras:
     - las que no tienen planograma se eligen (✓) y llevan a `?cara=K`;
     - las que ya tienen traen «Nueva versión», que lleva a `planogramas/K/borrador`.
  3. **«Crear el planograma»** (deshabilitado sin cara: «Elige una cara sin planograma.»): crea el borrador vacío y lleva a `planogramas/K`, con el aviso «Creaste el planograma… Agrega sus productos.» y «Deshacer».
- «¿No está tu mueble? Márcalo en Diseñar el plano» lleva a `#s/X/diseno?para=plan[&tipo=T]`.

**Lleva a:**

| Desde | A |
|---|---|
| «Todos los tipos» o «Elegir de otro tipo» | `nuevo` |
| «← Planogramas» | `#s/X/planogramas` |

---

### 4.5 `#s/X/planogramas/K/guia`: Guía de armado, para imprimir **[C-9]** (ronda 12)

**Quién la ve:** administración (la hoja es para quien monta: no lleva precios).

- «Imprimir» y «Mandar la guía» (aviso: le llega a quien monta, con su enlace).
- La hoja: logo, supermercado y sede, la cara con su código, versión y desde cuándo rige; «Cómo debe quedar» (el dibujo numerado y la lista con los frentes por entrepaño); «Dónde queda» (el plano chico, marcada); **«¿No se pudo armar?»**: «Abre el enlace de esta tarea y toca «No se pudo». Elige el motivo: le llega a quien administra», con «Abrir el enlace de la tarea» (`#t/p7q2-ejemplo` → §7.8 y §7.9).
- «← Planogramas» o **Esc**.

## 5. Panel de planogramas

### 5.1 `#s/X/planogramas/panel`: Panel de planogramas

**Quién lo ve:** administración.

**Parámetros:**

| Parámetro | Qué hace |
|---|---|
| `grupo=tu\|otros\|bien` | Filtra la lista por columna |
| `q=texto` | Busca en la lista |
| `orden=cara\|desde\|etapa` (o con `-`) | Ordena la lista |
| `c=K` | Elige el armado a revisar |

**Qué se puede hacer:**

- **Cabecera.** La frase que suma: «En EJEMPLO, 8 caras llevan planograma: 5 te tocan a ti, 2 esperan a otros y 1 va bien.» Tiene «Exportar CSV».
- **Pastillas (ronda 11), debajo del subtítulo:** las mismas reglas que en §3.1. En la sede de ejemplo sale solo «2 datos por corregir · Revisar», que lleva a §5.2. Si hubiera un aviso que no es de una cara, saldría «N avisos · Ver» con su diálogo.
- **El tablero «¿Cómo van tus planogramas?», en tres columnas:**

  **«Te toca a ti»** (todas las tarjetas): cada tarjeta lleva su botón.

  | Botón | Cuándo sale | Lleva a |
  |---|---|---|
  | «Revisar la foto» | Llegó la foto | `?c=K#armado` |
  | «Abrir el borrador» | Borrador de 3 días o más | `planogramas/K` |
  | «Publicarlo» o «Agregar productos» | Borrador | `planogramas/K` |
  | «Crear» | Cara sin planograma | `nuevo?tipo=T&cara=K` |

  **«Esperando a otros»** (hasta 4; «Ver en la lista»): «Lo arma Marta», «Empieza a regir el …», «Marta lo corrige». Traen «Recordarle a Marta» (queda en «Hecho hoy») y «y N más», por ejemplo una sugerencia de reparto.

  **«Todo bien»** (hasta 3; «Ver todas»): «Armado igual a la guía».

- **Tabla «Planogramas».**
  - Se lee «8 caras: 5 con planograma y 3 sin planograma todavía».
  - Tiene buscador.
  - Las columnas Cara, Desde y Qué pasa se ordenan.
  - Cada fila lleva a `planogramas/K`. Las caras sin planograma llevan a `nuevo?tipo&cara`.
  - Al pie, «N caras».
  - Filtrada, sale «Quitar el filtro». Vacía, «Ningún planograma coincide», con «Quitar los filtros».
- **«Hecho hoy»:** con «Deshacer».
- **Menú «⋯» de cada tarjeta:** «Abrir el planograma», «Ver el armado», «Historial» y, si hay, «Sugerir el reparto»; en una cara sin planograma, «Crear el planograma» y «Ver dónde queda». En «Te toca a ti», «Resolver» **[I-8]** cuando no se pudo armar.
- **«Revisar el armado»** (columna derecha):
  - La guía contra la foto de Marta.
  - Con foto por revisar: el motivo, **«Armado bien»** y **«Hay que corregir»**. Los dos dan aviso y se pueden deshacer en «Hecho hoy».
  - Las alertas de «Hay que corregir» y «sin armar».
  - Chips «También:», que llevan a `?c=K#armado` (es parte de «Revisar el armado», no el bloque que se quitó).
- **«Sugerencias de reparto por revisar»:** «Revisar» lleva a `planogramas/K/sugerir`.
- Sin caras, la pantalla queda vacía y ofrece «Diseñar el plano».

### 5.2 `#s/X/planogramas/panel/corregir`: Datos por corregir de planogramas (ronda 11, **propuesta**)

**Quién lo ve:** administración. La misma página que §3.7, con sus casos. Los dos casos son una propuesta para que el dueño diga si van:

| Caso | Botones |
|---|---|
| «Producto que el ERP ya no trae» («Té frío 500 ml (ejemplo)» en la Góndola 9 · lado A) | «Quitarlo del borrador» · «Dejarlo» |
| «Planograma de una cara que ya no lleva planograma» (NEV-05, se desmarcó en Diseñar el plano) | «Retirar el planograma» · «Volver a marcarla» (→ `#s/X/diseno`) |

«← Panel de planogramas» o **Esc** vuelven al panel.

---

## 6. Diseñar el plano

### 6.1 `#s/X/diseno` y `#s/X/diseno/ID`: Diseñar el plano

**Quién la ve:** administración. Es solo diseño: aquí no se vende nada.

**Variantes:**

| Parámetro | Qué hace |
|---|---|
| `?copia=1` | Empieza copiando el plano de EJEMPLO |
| `?empezar=1` | Empieza con el plano vacío |
| `?para=plan[&tipo=T]` | Viene desde Nuevo planograma (ver abajo) |

**Qué se puede hacer:**

- «Deshacer» (aviso) y «Guardar el plano» (aviso).
- **Catálogo «Muebles»:**
  - los más usados, y «Ver los demás (9)»;
  - tocar uno lo deja listo para poner: se toca el plano donde va, o «ponlo en el centro». Lleva a `diseno/NUE-0N`, con el aviso «Pusiste… Márcale para qué sirve.» y «Deshacer»;
  - «Tus muebles a medida»;
  - «Crear un mueble a medida» lleva a §6.2.
- **El plano en planta:**
  - acercar, encajar y alejar;
  - tocar un mueble lleva a `diseno/ID`;
  - arrastrarlo, o moverlo con las flechas (10 cm) o con Mayús y las flechas (50 cm);
  - plegado «Elegir el mueble de una lista»;
  - con un mueble elegido: «Rotar» y «Duplicar» (aviso con «Deshacer»).
- **El panel del mueble elegido:**
  - tipo, medidas, caras, dónde y posición;
  - **«Para qué sirve»**: «Se vende» y «Lleva planograma». Hay que dejar al menos uno, y el cambio da aviso;
  - flechas «Mover 10 cm»;
  - **«Eliminar el mueble»**, que abre el diálogo §6.1a.
- Sin mueble elegido: «Toca un mueble».
- **Sede sin plano** (Sede Norte):
  - la tarjeta «Configuración inicial»;
  - la tira «Primera vez aquí», que se cierra;
  - «Dibujar el primer mueble», que lleva a `?empezar=1`;
  - «Empezar copiando el plano de EJEMPLO», que lleva a `?copia=1`.
- **Viniste desde Nuevo planograma** (`?para=plan`): un aviso arriba y las caras del tipo resaltadas. «Volver a Nuevo planograma» lleva a `planogramas/nuevo[?tipo=T]`.

- **[C-3, C-7] Ronda 12:**
  - En la cabecera, un «⋯» «Más acciones: Diseñar el plano»: «Revisar el plano» (§6.3), «Ordenar los códigos» (§6.4), «Tus muebles a medida» (§6.5) y «Atajos de teclado» (diálogo §6.1b).
  - En el catálogo, junto a «Tus muebles a medida», «Ver todos» (§6.5).
  - En el panel del mueble, el campo **«Cómo le dicen aquí»** («la punta de los dulces»): como lo llaman en la tienda; el código no cambia.
  - Bajo el plano, «Atajos de teclado». Con un mueble elegido y fuera de los campos: **Ctrl Z** deshace, **Ctrl D** duplica, **R** rota, **Supr** elimina (pregunta antes) y **?** abre los atajos.

#### 6.1b Diálogo «Atajos de teclado» **[C-3]**

Ctrl Z, Ctrl Y, Ctrl D, R, flechas (10 cm), Mayús y flechas (50 cm), Supr y ?, cada uno con lo que hace. «Cerrar» o **Esc**.

#### 6.1a Diálogo «¿Eliminar la …?»

- «Cancelar» o **Esc** cierran.
- **«Eliminar el mueble»** lleva a `diseno`, con aviso y «Deshacer».

### 6.2 `#s/X/diseno/nuevo?paso=1|2|3`: Crear un mueble a medida

**Quién la ve:** administración.

**Qué se puede hacer:**

- **Paso 1, «Qué mueble es»:** a qué se parece (5 bases).
- **Paso 2, «Medidas»:** ancho de un módulo, fondo, alto, entrepaños y módulos. Cada uno con − y +, campo y deslizador. El dibujo 3D cambia mientras escribes.
- **Paso 3, «Nombre y para qué sirve»:** el nombre, «Se vende» o «Lleva planograma», y una o dos caras.
- **«Crear y ponerlo en el plano»** (deshabilitado si no sirve para nada) lleva a `diseno/MED-0N`, con aviso y «Deshacer».

**Lleva a:**

| Desde | A |
|---|---|
| «Cancelar» | `diseno` |
| «Atrás» | El paso anterior |
| «Siguiente» | El paso siguiente |
| «← Diseñar el plano» | `diseno` |

---

- **[C-7]** `?paso=2&editar=ID` abre el asistente para **editar** un mueble a medida («Editar» de §6.5 y §6.6).

### 6.3 `#s/X/diseno/revisar[?h=N]`: Revisar el plano **[C-3]** (ronda 12)

- «19 muebles · 4 pasillos en EJEMPLO» y «Volver a revisar».
- Los hallazgos, con los textos de la app de hoy: primero lo que rompe («2 cosas rompen algo aguas abajo.»), después los avisos. Cada uno: «Rompe algo» o «Aviso», qué es («Código repetido», «Muebles encimados», «Pasillo angosto»), el texto («PUN-08 lo llevan 2 muebles — …», «ISL-01 y GON-11 se montan 0,12 m²», «Entre los pasillos 3 y 4 quedan 0,85 m — no pasa un carrito»), «Marcar en el plano» (los marca en el plano de la derecha) y «Cambiar el código» o «Ver en el plano» (§6.1). **En EJEMPLO los tres son inventados** («(ejemplo)»); en otra sede sale la cuenta de verdad: «El plano está limpio: sin dos muebles llamados igual, sin muebles encimados y con pasillos por donde se puede caminar.»
- «← Diseñar el plano» o **Esc**.

### 6.4 `#s/X/diseno/ordenar[?entiendo=1]`: Ordenar los códigos **[C-3]** (ronda 12)

- «Previo: no se escribió nada todavía. 9 muebles cambian de código y 10 quedan igual.» «Imprimir el informe» (es lo que se camina en la tienda) y «Volver a calcular».
- «Cambian de nombre»: tabla Hoy → Pasa a ser, con dónde está cada uno, y «Quedan igual: N» plegado. El nuevo orden sigue el recorrido: por tipo, de izquierda a derecha y de arriba abajo.
- «Antes de cambiarlos»: el plano chico con los que cambian marcados; **«Qué cambia»** y **«Qué no cambia solo»** (textos de la app de hoy: letreros, guías impresas y correos que ya salieron siguen con el código de antes).
- «Entiendo: no se deshace, no hay un botón para volver a los códigos de antes.» **«Sí, cambiar 9 códigos» no sirve hasta marcarlo.** Después: vuelve a Diseñar el plano con un aviso.

### 6.5 `#s/X/diseno/medida[?retirados=1]`: Tus muebles a medida **[C-7]** (ronda 12)

- «Los que creaste para Supermercado Ejemplo. Sirven en todas las sedes.» y «Crear un mueble a medida» (§6.2).
- Cada uno: su planta, nombre (lleva a §6.6), medidas, por dentro, cómo se vende y cuántos hay colocados; «Editar» (`diseno/nuevo?paso=2&editar=ID`) y «Retirar…».
- Plegado **«Retirados: N»**, cada uno con «Retirado el …» y «Reactivar» (aviso).
- Diálogo «¿Retirar «…»?» (texto de la app de hoy): deja de ofrecerse en el catálogo del plano; los ya colocados siguen igual, con sus medidas y su tarifa; se reactiva desde «Retirados». «Dejarlo así» o «Retirar» → aviso con «Deshacer».

### 6.6 `#s/X/diseno/medida/ID`: Ficha técnica **[C-7]** (ronda 12)

- Título, código, «A medida» o «Retirado»; «Editar» y «Retirar…» (o «Reactivar»).
- «Ficha técnica»: Parte de, Medidas, Por dentro («3 niveles · con forro»), Cómo se vende, **De dónde salen las medidas** («Las medí en la tienda» / «Ficha del fabricante» / «Un catálogo o listado», con su nota; la «i» dice qué pide cada una) y En los planos (cuántos colocados). Al lado, el dibujo con sus medidas.

## 7. Quien monta (en el celular; nunca ve plata)

La sede de quien monta es EJEMPLO. Abajo, una barra con tres secciones:

| Sección | Lleva a |
|---|---|
| «Hoy (N)» | `#monta` |
| «Enviadas (N)» | `#monta/enviadas` |
| «Avisar» | `#monta/aviso` |

### 7.1 `#monta`: «Hoy armas N cosas»

**Quién la ve:** quien monta.

**Qué se puede hacer:**

- Ver una tarjeta por tarea, de los dos caminos («Espacio vendido» y «Planograma»). Cada una trae:
  - el proveedor o la versión;
  - la nota, si piden otra foto o hay que corregir;
  - «Es parte de un contrato de N muebles», si lo es;
  - **Dónde**;
  - la miniatura «Así debe quedar».
- Vacío: «Nada por armar hoy».

**Lleva a:**

| Desde | A |
|---|---|
| El título o la miniatura | `#monta/ID` (`m2`, `m3`, `p-GON-09-A`) |
| «Tomar la foto» | `#monta/ID/enviada` |

### 7.2 `#monta/ID`: Una tarea

**Quién la ve:** quien monta.

**Qué se puede hacer:**

- Leer «Dónde queda», con el texto del camino y el plano con la ruta.
- Ver «Cómo debe quedar»: el estante, o la cara del planograma con la lista numerada de productos y frentes.

**Lleva a:**

| Desde | A |
|---|---|
| «Volver a Hoy» | `#monta` |
| «Tomar la foto» | `#monta/ID/enviada` |
| «No se pudo» **[I-8]** | `#monta/ID/no-se-pudo` (§7.9) |

### 7.3 `#monta/ID/enviada`: Foto enviada

**Quién la ve:** quien monta.

**Qué pasa:** la tarea pasa a «Foto por revisar» en el panel de administración.

**Lleva a:** «Volver a Hoy», a `#monta`.

### 7.4 `#monta/enviadas`: Enviadas

**Quién la ve:** quien monta.

**Qué se puede hacer:** ver las fotos que esperan revisión, con la hora. Vacío: «No hay fotos esperando».

### 7.5 `#monta/aviso`: «Un proveedor quiere un espacio»

**Quién la ve:** quien monta.

**Qué se puede hacer:**

- **[C-8]** Arriba, dos segmentos: «Un proveedor quiere un espacio» (este) y «El plano no coincide» (§7.10).
- Elegir el espacio en la lista y escribir quién lo quiere y una nota.
- **«Enviar el aviso»** lleva a `#monta/aviso/enviado`.

En administración, el aviso aparece en el Panel de ventas, en la pastilla «1 aviso de quien monta · Ver» (§3.1a).

### 7.6 `#monta/aviso/enviado`: Aviso enviado

**Quién la ve:** quien monta.

**Lleva a:** «Volver a Hoy», a `#monta`.

### 7.7 `#monta/no`, o cualquier ruta de administración con el papel de quien monta: «Vender lo hace quien administra»

**Quién la ve:** quien monta.

**Lleva a:**

| Desde | A |
|---|---|
| «Avisar a quien administra» | `#monta/aviso` |
| «Volver a Hoy» | `#monta` |

### 7.8 `#t/<enlace>`: la tarea abierta por el enlace del correo, sin cuenta **[I-7]**

**Quién la ve:** quien monta, también el mercaderista del proveedor, que no tiene cuenta.

- Es la misma tarea de §7.2, sin la barra de abajo y sin el nombre de nadie: arriba, el supermercado y la sede, y «Te llegó por correo. Este enlace abre solo esta tarea, sin contraseña, y vence el …».
- «Tomar la foto» → `#t/<enlace>/enviada` («Ya puedes cerrar esta página»); «No se pudo» → `#t/<enlace>/no-se-pudo`.
- Enlaces del ejemplo: `k3m9-ejemplo` (espacio vendido), `p7q2-ejemplo` (planograma), `viejo-ejemplo` («Este enlace venció») y `cortado-ejemplo` («Este enlace ya no abre»: lo cortaron en Equipo).
- Las direcciones de hoy (`/?t=…` y `/?guia&t=…`) deben llevar aquí, con el mismo enlace y la misma caducidad (comparacion.md §4.3).

### 7.9 `#monta/ID/no-se-pudo` → `/avisado`: «No se pudo armar la …» **[I-8]**

**Quién la ve:** quien monta (también por enlace: `#t/<enlace>/no-se-pudo`).

- «¿Por qué?»: El proveedor no entregó el material · No llegó el producto · El espacio está ocupado por otra cosa · Otro motivo (los de la app de hoy); nota opcional.
- «Avisar que no se pudo» (deshabilitado sin motivo) → «Avisaste que no se pudo»: le llega a quien administra, en su panel («Resolver»). «Volver a Hoy» o, por enlace, «Ya puedes cerrar esta página».
- «Volver a la tarea».

---

### 7.10 `#monta/aviso?tipo=plano` → `/enviado?tipo=plano`: «El plano no coincide con la tienda» **[C-8]** (ronda 12)

**Quién la ve:** quien monta.

- «Tú avisas; el plano lo cambia quien administra.»
- «¿Qué pasa?»: Hay un mueble que el plano no tiene · Un mueble del plano ya no está · Un mueble está en otro lugar · El código pegado no es el del plano. «¿Cerca de qué?» (lista), nota, «Tomar una foto (opcional)» y «Enviar el aviso».
- Enviado: «Le llegó a quien administra, en «Datos por corregir» de su Panel de ventas.» (§3.7).

### 7.11 Sin señal **[C-12]** (ronda 12; en el prototipo, `#monta?senal=0`, y `?senal=1` la devuelve)

- En la barra de arriba, «Sin conexión» con su ícono. En «Hoy», la alerta: «Sin señal. Puedes seguir: las fotos se guardan en el teléfono y se mandan solas al volver la señal.»
- «Tomar la foto» → **«Guardada en el teléfono»**: «Se manda sola al volver la señal. Mientras, queda en «Enviadas» como «Sin mandar».»
- «Enviadas»: arriba, «1 foto sin mandar», y la tarjeta con la marca «Sin mandar» y «Guardada en el teléfono a las …».
- Al volver la señal: aviso «Volvió la señal: se mandó 1 foto.» Por el enlace sin cuenta (§7.8) no se guarda nada en el teléfono.

## 8. Proveedor (con su enlace; solo ve lo suyo)

### 8.1 `#mostrar/ejemplo/galletas?como=prov`: Tu espacio en 3D

**Quién la ve:** el proveedor.

**Qué se puede hacer:** ver el visor 3D de su espacio (el 40 % de la Góndola 1 · lado A) y cambiar la toma.

**Lleva a:** «Tus ventas en la sede», a §8.2.

### 8.2 `#lamina/ejemplo/galletas?como=prov`: «Galletas (ejemplo): tu espacio y tus ventas»

**Quién la ve:** el proveedor.

**Qué se puede hacer:** ver la lámina (§3.5) sin los botones de administración.

**Lleva a:** «Tu espacio en 3D», a §8.1.

### 8.3 Cualquier otra ruta con `?como=prov`: «Esta parte es del supermercado»

**Quién la ve:** el proveedor.

**Lleva a:** «Tu espacio en 3D» (§8.1) y «Tus ventas en la sede» (§8.2).

---

## 9. Estados que cruzan todo

| Estado | Cómo se ve | Dónde |
|---|---|---|
| **Éxito con deshacer** | Un aviso abajo durante 4 s (se detiene con el mouse o el foco), con «Deshacer». Lo hecho queda en «Hecho hoy» durante 10 minutos. | Vender, aprobar, pedir otra foto, armado bien, corregir, publicar, crear planograma, copiar, recordar, crear sede, poner, duplicar, eliminar o crear un mueble |
| **Deshabilitado** | `aria-disabled`; al tocarlo, un aviso con el motivo | «Continuar con el contrato», «Siguiente», «Firmar», «Apartar», «Publicar», «Crear el planograma», «Margen», «Crear y ponerlo en el plano», «Anterior» y «Siguiente» de las páginas |
| **Vacío** | Qué va ahí y el botón para empezar | Sede sin muebles en Vender, en los paneles o en Planogramas; tabla sin resultados; nada por revisar; nada por armar |
| **Cargando y error** | «Cargando contratos…» y «No se pudieron cargar…», con «Reintentar» | Tabla de contratos, con `?simular=cargando\|error` |
| **No existe** | «Esta pantalla no existe», con «Ir a tus sedes» (lleva a `#inicio`) | Cualquier ruta mal escrita |
| **Sin acceso** | §7.7 (quien monta) y §8.3 (proveedor) | — |

## 10. Solo del prototipo (no son parte del producto)

- `#mapa`, la ruta por defecto: «RECABRA, prototipo 3: 23 pantallas». Cada caja abre su pantalla. (Las pantallas de la ronda 10 no tienen caja propia en ese mapa: están en este documento.)
- La barra gris «Prototipo 3 de RECABRA. Ver como: Dueña · Administración · Quien monta · Proveedor · Mapa».
- `?chat=1` enciende el chat de servicio al cliente (ronda 12) y `?senal=0` le quita la señal a quien monta.
- `?demo=…` en la venta, `?simular=…` en el panel, `?como=…` en cualquier ruta, `?cuenta=pendiente|lectura|suspendida|aldia` (el estado de la cuenta), `?politica=datos|terminos` (el diálogo de aceptación) y `?sincorte=1` (ronda 15: el contrato por % de Bebidas, como recién vendido y sin cortes).

## 11. Lo que quedó sin botón en la ronda 9: resuelto en la ronda 10

Las cuatro acciones que no tenían dónde tocarse viven ahora en el menú «⋯» de cada tarjeta (§3.1): «Darle 7 días más», «Ofrecérsela a otro», «Descartar el aviso» y «Ver el armado».

## 12. Ronda 10: dónde quedó cada imprescindible

| I-n | Qué es | Dónde quedó |
|---|---|---|
| I-1 | Entrada y legal | `#ingresar`, `#ingresar/registro` → `#inicio?bienvenida=1`; diálogo `?politica=` (§1.6). La portada, las páginas públicas y los precios no se tocan. |
| I-2 | Pagar el plan y la cuenta | Configuración › Plan y cuenta, pago en línea (§1.5), agregar una sede pagada (§1.1a), franja de pago pendiente o solo lectura (§0), cuenta suspendida (§1.6). |
| I-3 | Contratos por % de las ventas | Panel › Te toca a ti «Anotar las ventas», ficha › pestaña «Cobro», diálogo §3.2b. |
| I-4 | Editar, reenviar y cancelar | Ficha (§3.2), menú «⋯», asistente en modo editar (§2.2), diálogo §3.2a. Por contrato o por mueble. |
| I-5 | Darle 7 días más; caducidad | Menú «⋯» de la tarjeta del apartado y ficha (§3.2). |
| I-6 | Privacidad y datos | Configuración › Datos y seguridad (solo el dueño). |
| I-7 | Correos y enlaces sin contraseña | `#t/…` (§7.8), ficha › Correos, Configuración › Equipo › «Quién recibe los avisos» y «Cortar un enlace». |
| I-8 | «No se pudo» | Tarea de quien monta (§7.2, §7.9) → panel «Resolver» (§3.1 y §5.1). |
| I-9 | Repartir una cara; tramos y entrepaños | Venta 2 › «Por tramos» y «Por entrepaños» (§2.2); ficha › «Dónde va en la cara»; Te toca a ti «Ubicarla en la cara». |
| I-10 | Cargar contratos de una planilla | Panel › «Cargar de una planilla» (§3.6); Configuración inicial del recién registrado. |
| I-11 | Datos que no cuadran | Panel › pastilla «N datos por corregir · Revisar» → página §3.7 (y §5.2 en planogramas). |
| I-12 | Tarifas de verdad, por sede | Configuración › Tarifas (§1.4). |
| I-13 | API del ERP y Siesa | Configuración › Conexiones (§1.4). |
| I-14 | Papeles, invitar, desactivar, revocar | Configuración › Equipo (§1.4); dueño frente a administración en toda Configuración. La consola de RECABRA queda fuera. |

## 13. Ronda 11: el panel más limpio

| Antes (ronda 10) | Ahora (ronda 11) |
|---|---|
| Ficha del contrato: cajón desde la derecha, `?contrato=ID` | Página propia, `/vender/panel/contrato/ID?tab=…` (§3.2); el enlace viejo lleva aquí |
| «Cargar de una planilla»: cajón, `?planilla=1` | Página propia, `/vender/panel/planilla` (§3.6) |
| Bloque «También, fuera de las columnas» | Pastillas bajo el subtítulo (§3.1, §5.1) |
| Aviso de quien monta con su «⋯» en el bloque | Pastilla → diálogo centrado §3.1a («Venderla», «Descartar») |
| «Datos por corregir (N)» dentro del bloque | Pastilla → página §3.7; en planogramas, §5.2 (propuesta) |
| «Galletas vende más…» repetido en el bloque | Solo en «Rinde más que su espacio» |
| Fila aparte «No se suman 3 muebles…» bajo el total | «· 3 no se suman» en la misma fila, con la «i» |
| Textos de ayuda en párrafos (tablero, ficha, raya de fechas, correos de ejemplo) | En una «i» |

Ninguna cuenta cambió: las columnas, las insignias y el Inicio dan lo mismo que en la ronda 10 (`tools/cuadre.js`).

## 14. Ronda 12: dónde quedó cada cosa que conviene

| C-n | Qué es | Dónde quedó |
|---|---|---|
| C-1 | Servicio al cliente con adjuntos | Burbuja abajo a la derecha, solo si RECABRA la enciende (§0) → diálogo §1.7. |
| C-2 | «Ofrecérsela a otro» | Ya estaba (ronda 10): menú «⋯» de la tarjeta y de la ficha. |
| C-3 | Cuidar el plano | Diseñar › «⋯»: Revisar el plano (§6.3), Ordenar los códigos (§6.4); «Cómo le dicen aquí» y los atajos (§6.1, §6.1b). «Descartar» el aviso ya estaba (§3.1a). |
| C-4 | Historial y línea de tiempo del mueble | Panel › «Terminados y cancelados» → §3.8, con Excel; Vender › mueble ocupado → ficha del espacio §2.5. |
| C-5 | «Cuándo se libera» y la línea de la sede | La escalera A·4 en Venta › Qué y cuándo (§2.2); Vender › «Línea de tiempo» → §2.4 con «Contratar estas fechas». |
| C-6 | El 3D de venta completo | Visor: «Probar su producto», «Antes y después», «Recorrer la tienda», «Bajar la lámina» (§2.3). Primera persona: decide el dueño. |
| C-7 | Muebles a medida | §6.5 y §6.6: editar, retirar, reactivar y la ficha técnica. |
| C-8 | Archivos y «No coincide» | Ficha del contrato › «Archivos» (§3.2) y ficha del espacio (§2.5); quien monta › Avisar › «El plano no coincide» (§7.10) → Datos por corregir (§3.7). |
| C-9 | Planograma | «⋯» de la cara: retirar el publicado (§4.1c), quién publica (Equipo); «Escribir a mano» (§4.1a); guía para imprimir con «¿No se pudo armar?» (§4.5). |
| C-10 | Metas y «Quién paga» | **Fuera, por decisión del dueño.** |
| C-11 | Temporadas, nombres, sedes y papelera | Configuración › Tarifas y Ajustes (§1.4); Inicio › «⋯» de cada sede (§1.1). |
| C-12 | Montar sin internet | §7.11: «Sin conexión», «Guardada en el teléfono» y «Sin mandar». |
| C-13 | El buscador con acciones | Grupo «Acciones», con sinónimos y nombres viejos (§1.2). |

## 15. Ronda 13: la barra de Vender no es más alta que el plano

**La regla, para todo Vender:** a 1440 × 900 y a 1280 × 900, la barra lateral no es más alta que la columna del plano; lo que no cabe va **debajo del plano**, a su ancho. La barra ya no se estira hasta el alto de la pantalla: mide lo que trae. La mide `tools/alturas.js` en 21 estados por ancho (Vender por tipo, tipo elegido, varios elegidos, ocupado, lo que vence; los pasos 1 a 4 con uno y con varios muebles, editar, por partes, apartado y lista). La ficha del espacio y la línea de tiempo son de una sola columna.

| Estado (1440) | Barra antes | Barra ahora | Columna del plano ahora |
|---|---|---|---|
| Paso 1 | 1.250 px | 486 px (636 con un tipo abierto) | 1.241 px (plano + escalera y lo demás) |
| Paso 2, 4 muebles | 665 px | 429 px | 895 px |
| Paso 2, editar | 755 px | 429 px | 985 px |
| Paso 3, 2 proveedores | 628 px | 581 px | 613 px |
| Paso 4, 4 muebles | 743 px | 413 px | 1.037 px |
| Pasos 2 a 4 con un mueble | 628 px (mínimo forzado) | 353 a 509 px | 613 px |

## 16. Ronda 14: vender, cómodo de punta a punta

| Decisión | Por qué, en una línea |
|---|---|
| Vender y el paso 1, una sola pantalla | Había dos entradas para lo mismo (Vender por tipo y «Vender un espacio» → paso 1): una sola es más consistente (Nielsen 4) y ahorra un paso. |
| Las fechas primero, a todo el ancho | Son la primera pregunta de toda venta; lo libre depende de ellas (Nielsen 2: el orden del mundo real). |
| Los tipos como filtros sobre el plano | El tipo se elige mirando el plano; los filtros quedan a la vista y no empujan la barra (reconocer en vez de recordar, Nielsen 6). |
| «Tu venta» como carrito, siempre a la vista | Lo elegido, la suma y «Continuar» en un solo lugar: estado visible (Nielsen 1) y un solo botón principal por pantalla. |
| En los pasos 2 a 4, el contrato a lo ancho y el plano en miniatura | Ahí se escribe y se revisa; el plano solo orienta (Nielsen 8, diseño minimalista). |
| «Cerrar sin mostrar» y Ctrl Enter | Mostrar es opcional y el experto va más rápido (Nielsen 7); firmar no tiene atajo, a propósito (Nielsen 5). |
| «Presentar al proveedor» | En la reunión la pantalla la ve el proveedor: solo lo libre, el 3D y su precio; nada de otros ni de lo interno (regla de engram 01). |

**Lo que cuesta la misma venta** (`tools/clics.js`; GON-02·B, GON-03·A y PUN-06 a Bebidas del Norte, firmada; sin contar las letras del proveedor):

| Camino | Ronda 13 | Ronda 14 |
|---|---|---|
| Con el mouse, eligiendo por tipo | 11 clics | 9 clics |
| Con el mouse, tocando el plano | 8 clics | 7 clics |
| Solo con el teclado (un mueble, de Vender a firmar) | 43 teclas | 34 teclas |

`tools/alturas.js` sigue: en Vender, «Tu venta» y «Dónde quedan» nunca son más altos que la columna principal, a 1440 y a 1280.

## 17. Ronda 15: el contrato con varios muebles, lo que faltaba dibujar (23 dic 2026)

Lo que el plan de la etapa 4 marcó «FALTA EN EL DIBUJO», con las decisiones del dueño:
- **No hay «Deshacer»** de una venta: se termina el contrato y listo.
- Al terminar se avisa por correo al proveedor (siempre, sin el motivo) y a quien monta («Retira la exhibición» si ya estaba armado).
- Un % de las ventas sin corte suma «$ 0 · todavía sin corte».

| Qué | Dónde quedó | PNG (`png/r15/`) |
|---|---|---|
| El botón «Terminar contrato» | Barra de la ficha (§3.2): con varios muebles, un menú con «Solo la …», «El contrato con …» y «Toda la venta». El «⋯» de las tarjetas, «Terminar el contrato…»; cada fila de «Muebles y fechas», «Terminar solo este mueble…» | 01, 09 |
| Terminar un mueble de una venta de varios | §3.2a con «Solo la Punta de góndola 4»: a quien monta, «Ya no tienes que armarla» | 02 |
| Terminar el contrato con un proveedor | §3.2a: los dos muebles de Bebidas; a quien monta, «Retira la exhibición» | 03 |
| Terminar toda la venta | §3.2a: dos proveedores, cada uno con su correo; quien monta recibe uno solo | 04 |
| El correo al proveedor, «Tu contrato terminó» | Dentro del diálogo, «Ver el correo»: solo lo suyo, sin el motivo ni plata | 05 |
| El correo a quien monta | «Retira la exhibición» / «Ya no tienes que armarla», por mueble, sin precios | 06 |
| Sin armado todavía | «A Marta no le llega nada de la …» | 07 |
| Después de terminar | Aviso sin «Deshacer» con a quién se avisó; «Hecho hoy» dice «No se deshace» | 08 |
| Venta lista sin «Deshacer» | §2.2 › Venta lista | 10 |
| Firmar un apartado de varios muebles | `venta/4?ap=ID`: «Se firman juntos los 2 muebles del apartado … ¿Uno ya no va? Suéltalo antes desde la ficha» (Sede Centro, Café). Corrige además que el apartado chocara consigo mismo | 11 |
| «Valor contratado» con el último corte | Panel (§3.1): «Por % de las ventas»; con `?sincorte=1`, «$ 0 · todavía sin corte» | 12, 13 |
| Ficha › Cobro | «En «Valor contratado»»: lo del último corte, o «$ 0 · todavía sin corte» | 14, 15 |

**Datos del prototipo que cambian:**
- En la Sede Centro, d1, d8 y d9 son una venta de tres muebles a dos proveedores, cada uno con sus fechas.
- d4 y d11 forman un apartado de dos muebles.
- En EJEMPLO, el contrato por % de Bebidas suma $ 552.000 (6 % de $ 9.200.000, el corte de oct 2026) en lugar de $ 600.000: «Valor contratado» e Inicio dicen $ 4.907.000. «Si todo estuviera vendido» baja en lo mismo, porque suma lo contratado.

**Lo que no cambió:**
- «Deshacer» sigue donde no es una venta ni terminar un contrato: aprobar una foto, soltar o prorrogar un apartado, anotar un corte, el plano.
- El historial (§3.8) sigue igual: no hay nada anulado que esconder.

`tools/ronda15.js` saca los 15 PNG a 1440 y revisa en cada uno:
- axe, medidas, contraste y desborde;
- que no aparezca «Deshacer»;
- que el correo del proveedor no nombre a otro ni lleve el motivo;
- que el de quien monta no lleve plata.

`tools/comparar15.js` y `comparar15.py` arman `png/comparar/r15.png`: antes (ronda 14) y después.

## 18. Ronda 16: lo que faltaba dibujar para los paneles (etapa 5, 23 dic 2026)

Lo que el plan de la etapa 5 (`../etapa5-plan.md`) marcó «FALTA EN EL DIBUJO», con las decisiones del dueño del 23 dic 2026:
- **«Deshacer»** va solo en lo que no avisa. Lo que manda un correo o borra un archivo dice «No se deshace».
- **Los datos que no cuadran** van en «Datos por corregir»: los 7 casos de Pendientes que el dibujo no ubicaba y los 2 de planogramas.
- **Un armado con 14 días o más** sin hacerse sube a «Te toca a ti».
- **La pestaña «Correos»** dice qué salió, a quién y cuándo. «Ver el correo» se arma en el momento, sin guardar copias.

El código está en `src/vistas9.js` y los datos en `src/datos.js`. Hay dos parámetros que solo sirven en el prototipo:
- `?sinmonta=1`: nadie recibe los avisos de montaje de la sede;
- `?erp=0`: sin el ERP conectado.

**Las fuentes del prototipo.** Desde esta ronda están en el repo:
- `index.html` y `src/`, sacadas del HTML armado hasta la ronda 15;
- `tools/construir.py`, que las junta. Da el mismo archivo, byte a byte;
- `tools/todo.sh`, que arma el prototipo y corre la revisión (`tools/revisar.js`) y esta ronda.

| Qué | Dónde quedó | PNG (`png/ronda16/`) |
|---|---|---|
| Los 7 casos de Pendientes | «Datos por corregir» (§3.7). Cada caso dice qué pasa y trae el botón que lo resuelve:<br>· **Contrato de participación sin término**, el que cita `CLAUDE.md` («Ponerle su %…» · «Es la cara entera»)<br>· Ocupado sin contrato («Registrar su contrato» · «Dejarla libre»)<br>· Marcado reservado a mano («Apartarla de verdad» · «Liberarla»)<br>· Participación sin mueble («Volver a venderla por partes» · «Terminar lo que queda…», que avisa al proveedor y no se deshace)<br>· Distribución con problemas («Arreglarla en la cara»)<br>· Distribución para revisar («Revisar la cara» · «Sigue bien así»)<br>· Montaje sin reporte («Ya estaba armada» · «Pedirle la foto a Marta (ejemplo)»)<br>La pastilla del panel pasa de 3 a 10 | 01, 02, 03, 04 |
| Los 2 casos del Panel de planogramas | «Datos por corregir» de planogramas (§5.2), que ya no es una propuesta. «Producto que el ERP ya no trae» sale **solo con el ERP conectado**. Sin el ERP, una línea lo dice y lleva a «Conectar el ERP» | 05, 06 |
| El armado con 14 días o más | Pasa de «Esperando a otros» a «Te toca a ti» con «Lleva N días sin armar» y «Recordarle a …». En «Revisar el armado», la alerta va en rojo. Si ya se le recordó hoy, dice «le recordaste hoy» y el botón es «Ver el armado». La regla vale también en planogramas | 07, 08 |
| «Subir la foto tú» | En «Revisar el armado», junto a «Recordarle». El diálogo trae la foto y la casilla «Ya la comparé con cómo debe quedar: está bien», marcada:<br>· marcada: se aprueba y el contrato pasa a Vigente;<br>· sin marcar: queda «Foto por revisar», como «Tu foto».<br>A quien monta se le quita la tarea, sin correo. Se deshace | 08, 09 |
| El chip de las participaciones | Tabla «Contratos»: «Por % de la cara», con todas las de la sede. Cada fila dice su % y abre «Dónde va en la cara» | 10 |
| Agregar un mueble a un contrato firmado | No se agrega. Al editar (paso 2) una línea dice: «¿Otro mueble? A un contrato firmado no se le agregan muebles: véndelo aparte desde Vender y queda en su propio contrato, con su correo». Trae «Vender otro espacio» | 11 |
| «Recordarle» sin a quién avisar | El botón queda desactivado. Al tocarlo dice: «Nadie recibe los avisos de montaje de [sede]: elige quién los recibe en Configuración › Equipo». En «Revisar el armado» lo dice una línea con «Elegir quién los recibe». Lo mismo pasa con «Pedir otra foto» y «Pedirle la foto» | 12 |
| «Hecho hoy», con quién lo hizo | Lo de toda la administración de la sede:<br>· lo tuyo dice «Tú · hora»;<br>· lo de otra persona empieza por su nombre («Andrés (ejemplo) reenvió…»).<br>La «i» explica qué se deshace | 13, 14 |
| «Deshacer» según la decisión | Ver la tabla de abajo | 04, 13, 15, 16 |
| La pestaña «Correos» de la ficha | Una tabla por contrato: Qué correo, A quién (con su dirección) y Cuándo (día y hora), y «Ver el correo».<br>· Comercial recibe un solo resumen por venta.<br>· El aviso de montaje va uno por mueble.<br>· Al abrir un correo, una línea dice «Armado ahora, con los datos de hoy. RECABRA no guarda una copia del que salió».<br>· También salen el reenvío y los recordatorios de la sesión | 17, 18, 19 |

**Dónde hay «Deshacer» y dónde «No se deshace»** (en el aviso de abajo y en «Hecho hoy»):

| Se deshace durante 10 minutos (no le avisa a nadie) | No se deshace (manda un correo o borra) |
|---|---|
| Aprobar una foto · Subir la foto tú · Darle 7 días más · Soltar o cancelar un apartado (al proveedor no le llega nada) · Anotar las ventas · Es al mes / Es el total · Pasarlo a la base · Dejarla libre · Liberarla · Ponerle su % · Es la cara entera · Sigue bien así · Ya estaba armada · Descartar un aviso · Armado bien (planograma) · Quitarlo del borrador / Dejarlo / Retirar el planograma | Pedir otra foto · Recordarle a … · Pedirle la foto · Volver a mandarlo a armar · Hay que corregir (le llega la guía de nuevo) · Reenviar · Editar y reenviar · Guardar la planilla y avisar · Acomodar o ubicar una participación (a quien monta le llega dónde armarla) · Publicar un planograma · Terminar un contrato o lo que queda · Cancelar el contrato de la base · Eliminar un archivo |

**Datos del prototipo que cambian:**
- En EJEMPLO, la Nevera 1 (Lácteos, 50 %) arranca el 1 dic 2026 y su armado lleva 15 días. Por eso:
  - «Te toca a ti» pasa de 6 a 7 muebles;
  - «Esperando a otros» pasa de 3 a 2.
- La Punta de góndola 1 (Snacks) ya no tiene registro de armado: es el «Montaje sin reporte».
- «Hecho hoy» trae una acción de Andrés (ejemplo) en cada panel.

**Lo que no cambió:**
- Las columnas, la tabla y las cuentas siguen con la regla de la ronda 9. `tools/revisar.js` revisa el cuadre: columnas, frase, insignias e Inicio.
- Los «Borradores sin confirmar» de una distribución no tienen fila propia: caen en «Ubicarla en la cara».
- «Montaje sin reporte» y la regla de los 14 días son casos distintos:
  - el primero es un contrato de antes que nunca tuvo tarea de armado;
  - el segundo, una tarea mandada que nadie hizo.

`tools/ronda16.js` saca los 19 PNG a 1440 y revisa en cada uno:
- axe 4.11.4, las 7 medidas de letra y las 3 alturas de botón;
- el contraste, que no haya ámbar y que nada se desborde;
- que lo que avisa no traiga «Deshacer»;
- que «Hecho hoy» diga quién lo hizo;
- que sin ERP no salga el caso del ERP;
- que el correo del proveedor no nombre a otro y que el de quien monta no lleve plata.

`tools/comparar16.js` y `comparar16.py` arman `png/comparar/r16.png`: la ronda 15, sacada de git, contra la 16.

## 19. Ronda 17: lo que la etapa 5 dejó afuera (23 dic 2026, **para aprobar**)

El plan de la etapa 5 (`../etapa5-plan.md`, A.3 «Diferencias conocidas») dejó fuera tres cosas que la app de hoy no tiene: la pastilla de avisos de quien monta, «Rinde más que su espacio» y «Sugerencias de reparto». Esta ronda las dibuja contra lo que sí hay hoy en `main`. El código está en `src/vistas10.js` (y unas reglas al final de `src/app.css`). `?erp=0` sigue sirviendo para ver la sede sin el ERP.

### 19.1 Lo que hay hoy en la app

| Qué | Hoy en `main` |
|---|---|
| Avisos de quien monta | **Solo los de una tarea.** Quien monta reporta un montaje como «montado» (con foto) o «no se pudo» con motivo (`sin_material`, `sin_producto`, `espacio_ocupado`, `otro`; en planogramas, `MOTIVOS_DE_NO_MONTAJE`). No hay avisos sueltos ni tabla para guardarlos. «No coincide con la tienda» (`utils/noCoincide.ts`) es de quien administra, desde la ficha: «Registrar el contrato», «Sacarlo de venta», «Registrar que no se pudo». |
| «Rinde más que su espacio» | **No existe.** Lo más parecido es «Preparar propuesta» de Indicadores › Mapa de oportunidades y Análisis (`FichaDeNegociacion.tsx`): para un espacio con algo libre, la disponibilidad, el precio de referencia a 3, 6 y 12 meses, «Con quién negociar» (quien ya está en la cara, su % del ingreso, quien renueva en 90 días, quien está en la otra cara) y una recomendación. No usa ventas. El Mapa de decisión no tiene capa de ventas. |
| Ventas del ERP | `ventas_del_erp`: por sede, día, NIT del proveedor y producto, en pesos y unidades. **No dice en qué mueble se vendió.** Un proveedor sin NIT no cruza sus ventas. |
| «Sugerencias de reparto» | **No existe.** Lo que sí hay: los productos de un planograma pueden llevar el ID del ERP («Con este número RECABRA cruza el producto con las ventas que manda tu ERP»). Con eso alcanza para sugerir sin cambiar la base. Falta el costo (margen) y las medidas (frentes), como ya decía §4.2. |

### 19.2 Avisos de quien monta

**Qué manda quien monta** (Avisar, `#monta/aviso`): ya no son dos pestañas sino «¿Qué quieres avisar?» con tres opciones:

| Opción | Ruta | Le llega a quien administra en |
|---|---|---|
| «Un proveedor quiere un espacio»: el espacio, quién y una nota | `#monta/aviso?tipo=quiere` | La pastilla del Panel de ventas |
| **«Algo pasa en un espacio libre»** (nueva): el espacio, «¿Qué pasa?» (Tiene producto de un proveedor · Está dañado o no se puede usar · Lo está usando la tienda), de quién es el producto, la nota y la foto | `#monta/aviso?tipo=puesto` | La pastilla del Panel de ventas |
| «El plano no coincide con la tienda» (§7.10, sin cambios) | `#monta/aviso?tipo=plano` | «Datos por corregir» (§3.7) |

Abajo, una línea: «¿Es de algo que te tocaba armar? Ábrelo en «Hoy» y toca «No se pudo»». Cada formulario trae «← Otro aviso». Enviado: «Le llegó a quien administra, en su Panel de ventas. En «Enviadas» ves qué pasó con tu aviso», con «Volver a Hoy» y «Ver mis avisos».

**«Enviadas» trae «Tus avisos»** (los últimos 30 días), cada uno con lo que hizo quien administra: Por ver · Lo vio quien administra · Se la apartaron al proveedor · Se vendió: te llegará el armado · La sacaron de venta · Se registró su contrato. Sin precios ni datos de otro proveedor.

**Dónde los ve quien administra:** solo en la pastilla «N avisos de quien monta · Ver» del Panel de ventas (con «i»). No cuentan en las columnas ni en el Inicio. **El Panel de planogramas no tiene pastilla de avisos:** todo lo de planogramas es de una cara («No se pudo» → «Resolver» en su tarjeta). Se quita de §5.1 la línea «si hubiera un aviso que no es de una cara».

**El diálogo** (§3.1a, rehecho): una tarjeta por aviso, con la clase, quién y cuándo, lo que dice, la nota entre comillas, la foto si la hay y cómo está el espacio en RECABRA (quien administra sí ve la tarifa). Los botones:

| Aviso | Botones |
|---|---|
| Un proveedor quiere un espacio | «Venderla» (`venta/2?e=K&p=…`) · «Ver en el plano» · «Descartar» |
| Tiene producto de un proveedor | «Registrar su contrato» (`venta/2?e=K&p=…`) · «Descartar». Si no hay acuerdo, se le pide al proveedor que lo retire: RECABRA no le escribe |
| Está dañado (o lo usa la tienda) | «Sacarla de venta» · «Descartar» |

«Descartar» y «Sacarla de venta» **se deshacen** durante 10 minutos (no le avisan a nadie, regla de la ronda 16) y quedan en «Hecho hoy». Lo sacado de venta deja de contar como libre: la pastilla de libres, «Valor contratado» y «A quién ofrecerle espacio» bajan. Al vender o registrar el contrato, el aviso se cierra solo.

### 19.3 «Rinde más que su espacio» → una razón de «A quién ofrecerle espacio»

**La propuesta:** la tarjeta de la columna derecha del Panel de ventas se llama **«A quién ofrecerle espacio»** y trae al panel la Ficha de negociación de hoy (que el plan de la etapa 5 daba por perdida). Arriba: «8 espacios con algo libre: $ 3.485.000 al mes, a tarifa». Una fila por espacio, con quién conviene hablar y por qué (la misma regla de hoy: quien ya está en el mueble, quien lo tuvo, quien renueva pronto, quien está al lado), lo que vale a tarifa y «Preparar propuesta». Al pie, «Ver los 8 en Vender».

- **Con el ERP**, la fila del proveedor al que le rinde lleva la etiqueta **«Rinde más que su espacio»**: «Desde que tiene su espacio vende 25 % más al día en la sede: $ 180.000 → $ 225.000, según tu ERP».
- **Sin el ERP**, las filas salen igual (sin la etiqueta) y una línea dice «Con tu ERP conectado verías también a quién le rinde su espacio», con «Conectar el ERP».

**La propuesta** (§3.4, `vender/negociacion/P`, ahora para cada fila): «Por qué a [proveedor]» (las razones, su % de lo que cobra la sede y la recomendación), «Sus ventas en la sede» (con ERP: antes y durante; si al proveedor le falta el NIT, «Poner su NIT»; sin ERP, «Conectar el ERP») y «El espacio que se le puede ofrecer», con el precio de referencia a 3, 6 y 12 meses, «Precio que fijas tú» y «Venderle…». «Ver la lámina» sale solo con ventas.

**Lo que se quita del dibujo aprobado:** «Ocupa 40 % · Vende 75 %» de la cara y «Ventas por metro de anaquel». El ERP no dice en qué mueble se vendió cada producto, así que esas cifras no se pueden sacar de verdad.

### 19.4 «Sugerencias de reparto»

- **Una tarjeta del Panel de planogramas** (columna derecha), fuera de las columnas porque es opcional. Por cara: «3 de 4 productos cambian de tamaño. El que más, Jugo de naranja 1 L (ejemplo): de 20 % a 14,4 %», el periodo de ventas, «Revisar» (§4.2) y en «⋯», **«Ahora no»** (la esconde hasta el mes que viene; se deshace). Al pie: «Los productos escritos a mano no tienen ventas del ERP: en la sugerencia quedan con lo que tienen hoy».
- **Cuándo sale** («i»): cuando las ventas de 13 semanas piden que algún producto cambie 1 punto o más.
- **Ya no se cuelga de la tarjeta de la cara** («y 1 más»): salía dos veces. El «⋯» de la cara sigue trayendo «Sugerir el reparto».
- **Sin el ERP:** la tarjeta dice «Con tu ERP conectado, RECABRA te sugiere cuánto espacio darle a cada producto según lo que vende» y «Conectar el ERP». En Planogramas, «Sugerir el reparto» queda desactivado: «Necesita las ventas de tu ERP: conéctalo en Configuración › Conexiones».

### 19.5 Para programarlo

- Avisos de quien monta: **hace falta guardar los avisos** (una tabla nueva, `avisos_de_quien_monta`; nunca columnas nuevas), con las reglas de B.3 del plan. Las rutas: una para mandarlo (quien monta, también por enlace), una para listarlos (administración) y una para resolverlos.
- «A quién ofrecerle espacio» sin ERP sale de lo que ya calcula `FichaDeNegociacion` / `mapaDeDecision`. Con ERP, la venta por día antes y durante, por NIT.
- Sugerencias: de `ventas_del_erp` por producto, con el ID del ERP de cada producto del planograma. No cambia la base.

`tools/ronda17.js` saca los 17 PNG a 1440 (`png/ronda17/`) y revisa, además de lo de siempre: que quien monta no vea plata, que lo que no avisa traiga «Deshacer», las cuentas de la pastilla (3, 2 al descartar, 7 libres al sacar de venta), que sin ERP no salga lo que lo necesita, que la propuesta no compare ocupa contra vende y que la sugerencia no se repita. `tools/comparar17.js` y `comparar17.py` arman `png/comparar/r17.png`: la ronda 16 contra la 17.

## 20. Ronda 18: «Hecho hoy» muestra las 5 últimas (23 dic 2026, **para aprobar**)

Pedido del dueño: un día con mucho trabajo dejaba «Hecho hoy» muy largo. El código está en `src/vistas11.js`.

- **Cerrado** (como se abre el panel): las **5 últimas acciones** de hoy, la más nueva arriba. Al pie: «Las 5 últimas de 9.» y el enlace **«Ver todo (9)»**. Con 5 o menos no hay pie: sale todo, como antes.
- **Abierto** (`?hecho=todo`): todo lo de hoy, en el mismo bloque y en el mismo orden. Al pie: «Todo lo de hoy: 9 acciones.» y **«Ver menos»**, que vuelve a las 5. El foco se queda en ese enlace, que cambia de texto; la página no salta.
- **Las reglas no cambian:** «Deshacer» solo en lo que no avisa y durante 10 minutos; «No se deshace» en lo que manda un correo o borra un archivo; «Ya no se puede deshacer» pasados los 10 minutos; una venta firmada no lleva nada; lo tuyo dice «Tú · hora» y lo de otra persona empieza por su nombre.
- Vale igual en el Panel de planogramas (el mismo bloque); en EJEMPLO no se nota, porque tiene una sola acción.

**Datos del prototipo:** EJEMPLO tiene hoy 9 acciones en el Panel de ventas: 1 que se deshace (hace 3 minutos), 3 que no se deshacen, 4 a las que ya se les pasaron los 10 minutos y 1 venta firmada; 5 de la Dueña (ejemplo) y 4 de Andrés (ejemplo).

`tools/ronda18.js` saca 4 PNG a 1440 (`png/ronda18/`: cerrado, abierto, abierto visto por Andrés y «Ver menos») y revisa cuántas filas salen, el pie, que el foco quede en el enlace, que «Deshacer» salga una sola vez y que estén las tres frases y quién lo hizo. `tools/comparar18.js` y `comparar18.py` arman `png/comparar/r18.png`: la ronda 17 contra la 18.

## 21. Ronda 19: cinco decisiones que dejó la etapa 5 (28 dic 2026, **aprobada**)

**Lo que eligió el dueño (30 dic 2026), la opción recomendada en las cinco:**
1. «Montaje sin reporte»: **A, «Subir la foto tú»** (en lugar de «Ya estaba armada»).
2. «Ocupado sin contrato»: **A, «Dejarla libre» borra la marca vieja** al volver a guardar el plano. No se deshace.
3. «Distribución para revisar»: **A, se quita «Sigue bien así»**; queda solo «Revisar la cara».
4. Qué caras llevan planograma: **A, la marca «Lleva planograma» por mueble** en Diseñar el plano (en el JSON del plano, como «se vende»; la base no cambia).
5. Planograma de una cara que ya no lo lleva: **C**, «Retirar el planograma» y «Arreglarla en Diseñar el plano» como en la app, **más «Volver a marcarla»**, que existe porque en la 4 se eligió A.

La etapa 5 D y 5 E (`docs/ESTADO.md` en `main`, «Lo que no es como en el dibujo») dejó apagados tres botones de «Datos por corregir» del Panel de ventas y dos diferencias del Panel de planogramas, «para decidir con el dueño». Esta ronda dibuja cada decisión con 2 o 3 opciones, **en su pantalla real**, la recomendada primero. Antes de dibujar se leyó en `origin/main` cómo funciona hoy cada caso, para que todas las opciones se puedan programar.

El código está en `src/vistas12.js` (y unas reglas al final de `src/app.css`). Es solo del prototipo: `?r19=1a` (o varias, `?r19=1a,2a,3a`) dibuja esa opción con un cartel arriba («Decisión N de 5 · Opción X», con «Recomendada» en la A), lo que cambia marcado con raya y debajo la línea **«Si eliges X: …»** (qué ves, qué se guarda y si se deshace). **Sin el parámetro, el prototipo es el aprobado** (`tools/igual.js` lo comprueba contra la ronda 18).

PNG: `png/ronda19/` (19 a 1440 y uno a 390) y la hoja `png/comparar/r19.png` con las 5 decisiones.

### 21.1 «Ya estaba armada», en «Montaje sin reporte» (Panel de ventas › Datos por corregir)

**Lo que hay hoy en `main`:** `routers/mounts.py › registrar_montaje` no acepta un «montado» sin foto («La foto del montaje es obligatoria: es la prueba de que la exhibición quedó armada»); `MountConfirmation` no tiene dónde decir «lo vi». «Lo vi en la tienda» existe **solo en planogramas**: es una revisión (`RevisionDePlanograma.en_la_tienda`, `services/supervision_planogramas.py`, regla 3 del dueño) y no sirve para el armado de un contrato. «Subir la foto tú» (`POST /mounts/desde-la-oficina`, con `aprobada`) ya existe: guarda un «montado» con foto para cualquier código de espacio, le quita la tarea a quien monta sin correo y se deshace 10 minutos (`DELETE /mounts/{id}`). El caso (`corregir.ts › montajesViejos`) se va cuando el contrato tiene un reporte de «montado». Hoy el botón está apagado con `YA_ESTABA_ARMADA`.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** «Subir la foto tú» en lugar de «Ya estaba armada» | «Subir la foto tú» · «Pedirle la foto a Marta (ejemplo)». El diálogo trae la foto y «Ya la miré: está bien armada» | Se guarda el reporte con foto; aprobada, el caso se va. A quien monta no le llega nada. **Se deshace 10 minutos.** Ya está en el servidor | `1-A-…`, `1-A-dialogo-…` |
| B · «Ya estaba armada…» con «La vi armada en la tienda» | El diálogo avisa «Queda sin foto» | Queda quién y cuándo, sin foto. **Cambia una regla del servidor** (armado de contrato sin foto); se guardaría en `nota` del reporte o en una tabla nueva, nunca una columna. Se deshace 10 minutos | `1-B-…`, `1-B-dialogo-…` |
| C · Solo «Pedirle la foto» | Un botón | Correo a quien monta (`POST /montajes/{id}/recordar`, una vez al día). **No se deshace** | `1-C-…` |

**Por qué A:** cierra el caso con la prueba que pide la regla de siempre y no hay que programar nada nuevo en el servidor.

### 21.2 «Dejarla libre», en «Ocupado sin contrato»

**Lo que hay hoy en `main`:** el «Ocupado» puesto a mano vive solo en el JSON viejo del plano. El servidor **ya no acepta** `status` al guardar el plano, así que la marca se borra sola la próxima vez que alguien guarda ese plano (`services/importar_del_plano.py`, `residuo`; `schemas/layout.py`; el aviso de Pendientes: «No hay que hacer nada… Para apurarlo, abre el plano de esa sede y mueve cualquier mueble»). El guardado del plano tiene control de choques (`base_updated_at`: 409 si otro guardó en el medio). Hoy «Dejarla libre» está apagado con `DEJARLA_LIBRE`, porque su «Deshacer» obligaría a escribir otra vez algo comercial en el plano (regla «Una sola verdad»).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** «Dejarla libre» que borra la marca | «Registrar su contrato» · «Dejarla libre» | RECABRA vuelve a guardar el plano tal como está; al guardarlo se borra la marca vieja. **Borra, no escribe** nada comercial. **No se deshace** (deshacer sería escribirla de nuevo). Si otro está guardando el plano, el 409 de siempre: «inténtalo en un rato» | `2-A-…` |
| B · «Corregirlo en el plano» | «Registrar su contrato» · «Corregirlo en el plano» | Abre Diseñar el plano con la Góndola 3; la marca no se ve allí y se borra al guardar. Hasta entonces el caso sigue | `2-B-…` |
| C · Como en la app | «Dejarla libre» apagado, con su porqué | Nada cambia; se va cuando alguien guarde el plano | `2-C-…` |

**Por qué A:** hace lo que el dueño pidió en un toque y no rompe la regla: el plano pierde un dato comercial viejo, no gana uno. En B el usuario va a una pantalla donde no hay nada que ver ni corregir.

### 21.3 «Sigue bien así», en «Distribución para revisar»

**Lo que hay hoy en `main`:** el caso sale cuando la firma del mueble cambió desde que se confirmó el reparto (`distribucion.para_revisar`, `firma_confirmada`). Confirmar es `POST /api/participaciones/distribucion/confirmar` (`services/participaciones.py › confirmar_distribucion`): valida estricto (si ya no entra, queda borrador y 409 `distribucion_invalida`), guarda la firma nueva y, ya confirmada, `_montajes_que_esperaban` le manda el armado a quien monta de los contratos de la cara que esperaban su lugar (una vez). Hoy el botón está apagado con `SIGUE_BIEN_ASI`.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** solo «Revisar la cara» | Un botón | Abre la cara con el mueble de hoy; se confirma mirando. Como hoy, puede salir el armado a quien monta | `3-A-…` |
| B · «Sigue bien así» sin avisar | Dos botones | Confirma el mismo reparto sin abrir la cara y sin mandar nada. Necesita una confirmación nueva en el servidor que no llame a `_montajes_que_esperaban` (sin cambiar la base). **No se deshace** | `3-B-…` |
| C · «Sigue bien así» como siempre | Dos botones | La confirmación de siempre, sin mirar: puede salir el armado por correo. **No se deshace** | `3-C-…` |

**Por qué A:** el caso existe porque el mueble cambió (en el ejemplo, de 6 a 5 puertas); confirmarlo sin mirarlo es justo lo que el caso quiere evitar, y «Revisar la cara» ya trae el botón de confirmar.

### 21.4 Qué caras llevan planograma (Panel de planogramas y Diseñar el plano)

**Lo que hay hoy en `main`:** `services/panel_de_planogramas.py › caras_del_panel`: llevan planograma las caras de los muebles que **no se venden** (`es_comercializable`, la bandera `rentable` del mueble en el JSON del plano) y toda cara que ya tenga un planograma (borrador o versión que rige o va a regir). Diseñar el plano (`FloorPlan2D.tsx`) tiene una sola marca, «Se vende» (Comercializable / No comercializable). `LayoutIn.fixtures` es `list[Any]`: el mueble guarda sus campos tal cual, así que una marca nueva del mueble **no cambia la base ni el esquema** (como `rentable`). El dibujo aprobado (§6.1) ya tenía «Para qué sirve»: «Se vende» y «Lleva planograma».

Para que se vea la diferencia, en esta ronda EJEMPLO suma las Góndolas 12 y 13, de la tienda, que no se venden (4 caras).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** una marca «Lleva planograma» por mueble | Panel: «Te toca a ti» con 5 caras (las Góndolas 12 y 13, sin marcar, no salen). Diseñar el plano: «Se vende» y «Lleva planograma», las dos sin marcar en la Góndola 12, con «Ni se vende ni lleva planograma: queda en el plano para ubicarte»; la leyenda suma esa forma (punteada) | La marca se guarda en el plano, en el mueble, como `rentable`: no es un dato comercial y la base no cambia. Al estrenarla, todo mueble que no se vende queda marcado, así que nada cambia hasta desmarcar. **Cambia el dibujo aprobado:** se permite no marcar ninguna. Se cambia cuando quieras | `4-A-panel-…`, `4-A-disenar-…` |
| B · Dejarlo como está | Panel: 9 caras en «Te toca a ti» (4 «Crear» más); insignia 9. Diseñar el plano: solo «Se vende» | Nada cambia | `4-B-panel-…`, `4-B-disenar-…` |
| C · Solo las caras que ya tienen planograma | Panel: 5 caras, «Te toca a ti» 2, y la línea «¿Una cara sin planograma todavía? Empiézala en Planogramas» con «Nuevo planograma» | Las caras sin planograma dejan de salir. No cambia la base ni el plano | `4-C-panel-…` |

**Por qué A:** es lo que el dueño aprobó en el dibujo, deja decidir mueble por mueble y no toca la base.

### 21.5 «Planograma de una cara que ya no lleva planograma» (Panel de planogramas › Datos por corregir)

**Lo que hay hoy en `main`:** el caso es un planograma publicado en una cara que ya no existe (`DatosPorCorregir.tsx`: `sin_mueble` «se borró en Diseñar el plano», `sin_cara_b`, `sin_superficie`). Botones: «Retirar el planograma» (`POST …/panel/corregir/retirar`, se deshace 10 minutos) y «Arreglarla en Diseñar el plano» (abre `/plano`; no sale si el mueble se borró). No hay «Volver a marcarla» porque no hay marca (decisión 4).

| Opción | Qué se ve | PNG |
|---|---|---|
| **A · Recomendada:** como en la app | Mueble borrado: solo «Retirar». Mueble que sigue en el plano: «Retirar» · «Arreglarla en Diseñar el plano» | `5-A-…` |
| B · Solo «Retirar el planograma» | Un botón en todos los casos | `5-B-…` |
| C · También «Volver a marcarla» (solo con 4 A) | Como A, y el caso del dibujo aprobado: «se desmarcó «Lleva planograma»…» con «Volver a marcarla» | `5-C-…` |

En las tres, «Retirar» se deshace 10 minutos. **Por qué A:** ya está programado y da un camino a quien borró la cara B por error; si en la decisión 4 se elige A, C es A más el caso de la marca.

### 21.6 Las verificaciones

`tools/ronda19.js` saca los 20 PNG y revisa en cada uno: axe 4.11.4 sin fallas, las 7 medidas de letra y las 3 alturas de botón, contraste, nada en ámbar, nada se desborda (también a 390), que esté el cartel, que «Recomendada» salga solo en la A, que esté la línea «Si eliges…», que los diálogos abran y que no haya palabras ni nombres prohibidos. Además guarda los recortes (`tools/cmp19-*.png`) que `tools/comparar19.py` junta en `png/comparar/r19.png`. `tools/revisar.js` sigue sin fallas y `tools/igual.js` da las capturas iguales a la ronda 18 sin `?r19`.

## 22. Ronda 20: once decisiones que dejó la revisión final del rediseño (1 ene 2027, **aprobada**)

**Lo que eligió el dueño (1 ene 2027):**
1. Eliminar un mueble que tiene contrato: **B, «Eliminar y terminar el contrato» en un paso** («un mueble sí se puede eliminar»). El diálogo dice que termina hoy el contrato, que se quita del plano y a quién se avisa (el proveedor; quien monta, sin precios). **No se deshace.** Desmarcar «Se vende» en un mueble vendido hace lo mismo.
2. a 11. **La opción recomendada (A)** en todas: solo el último aviso trae «Deshacer»; copiar EJEMPLO copia la ficha física entera; «Editar este mueble» abre el contrato entero con ese mueble abierto; dos reglas fijas al sugerir; mitad unidades y mitad pesos; «Del ERP» busca en el catálogo del ERP; un enlace a «Caras» para Estantes y A mano; quien monta solo con la barra de su app; «Tomar la foto» abre la cámara y confirma; la tarea dibuja la ruta desde la entrada.

La rama que programó el rediseño (`claude/rediseno-etapas-1798754810`, PR 174, sin unir) terminó con una revisión final (issue #173: el comentario «Revisión final» y el de la fase F9, «Planogramas y la app de quien monta»). Dejó once cosas que cambian lo que se ve o que el código no puede hacer como está dibujado. Esta ronda dibuja cada una con 2 o 3 opciones, **en su pantalla real**, la recomendada primero. Antes de dibujar se leyó en esa rama cómo funciona hoy cada caso (abajo, «Lo que hay hoy», con sus archivos), para que todas las opciones se puedan programar.

El código está en `src/vistas13.js` (y unas reglas al final de `src/app.css`). Es solo del prototipo: `?r20=1a` (o varias, `?r20=5a,6a`) dibuja esa opción con un cartel arriba («Decisión N de 11 · Opción X», con «Recomendada» solo en la A), lo que cambia marcado con raya y debajo la línea **«Si eliges X: …»** (qué ves, qué se guarda y si se deshace). **Sin el parámetro, el prototipo es el aprobado** (`tools/igual.js` lo comprueba contra la ronda 19).

PNG: `png/ronda20/` (32 pantallas con deviceScaleFactor 2: las de administración a 1440, las de quien monta a 390, y dos de administración a 390). Hojas: `png/comparar/r20.png` (las 11 decisiones, a tamaño real) y, más nítidas, `r20-1.png` (decisiones 1 a 4), `r20-2.png` (5 a 8) y `r20-3.png` (9 a 11).

Reglas de todas las opciones: nada comercial en el JSON del plano; `space_leases` no gana columnas y ninguna tabla de hoy gana columnas (lo que necesita guardar algo nuevo lo dice: **tabla nueva**); quien monta nunca ve dinero; un proveedor solo ve lo suyo; nadie se suspende solo.

**Dos hallazgos al leer el código:**
- **Decisión 7:** la búsqueda en el catálogo del ERP **ya existe**. `GET /api/integracion/app/productos?buscar=` (`backend/app/routers/integracion.py › buscar_productos`, ~l. 291; `frontend/src/api/integracion.ts`, ~l. 113) busca por nombre, ID o código de barras en `productos_del_erp` (con Siesa, lo leído de Siesa; si no, lo que mandó la API) y la usa hoy el formulario del planograma de siempre. Por eso la recomendada (A) es buscar en el catálogo, y «como está hoy» pasa a ser la B. No hace falta pedirle nada nuevo a Siesa.
- **Decisión 11:** el plano isométrico no se decide (es del producto, sin discusión): va en «Nuevo planograma» en las dos opciones. La decisión real es la **ruta desde la entrada** en la tarea de quien monta. En el dibujo aprobado la guía para imprimir (§4.5) lleva el plano chico, no el isométrico.

### 22.1 Eliminar un mueble que tiene contrato (Diseñar el plano)

**Lo que hay hoy:** `frontend/src/components/FloorPlan2D/DisenarElPlano.tsx › EliminarElMueble` (~l. 340) dice «Se quita del plano… Se deshace con «Deshacer»» y, con contrato (`FloorPlan2D.tsx`, ~l. 2838, por `status`/`supplierName` del mueble), «El contrato que tiene no se borra: queda en Pendientes como «Contrato sin mueble en el plano»». **No es cierto:** al guardar, `PUT /layout` (`backend/app/routers/layout.py`, ~l. 1800-1833, `contratos_que_quedarian_sin_mueble`) contesta 409 `contratos_vivos` y no guarda nada (dice el código: cancelar un contrato es dinero y un compromiso con un proveedor, y no lo decide un guardado del plano). Lo mismo al desmarcar «Se vende» (`marcarDn`, ~l. 2026) en un mueble vendido. En el prototipo se dibuja con la Punta de góndola 1 (Snacks (ejemplo), hasta el 31 mar 2027).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** no se elimina mientras tenga contrato | «Se vende» marcado y apagado: «Tiene contrato con Snacks (ejemplo) hasta el 31 mar 2027. Para dejar de venderla, primero termina el contrato.» «Eliminar el mueble» abre «La Punta de góndola 1 tiene contrato», con el proveedor y la fecha, «Entendido» y **«Ver el contrato»** (su ficha, donde está «Terminar contrato») | No se guarda nada. Es la regla que ya tiene el servidor: solo cambia lo que dice la pantalla (los datos ya están en el mueble). | `1-A-panel-…`, `1-A-dialogo-…`, `00-eliminar-con-contrato-390-…` |
| B · «Eliminar y terminar el contrato» en un paso | El diálogo lista: termina hoy el contrato; se quita del plano; a quién se avisa (el proveedor, «Tu contrato terminó»; quien monta, sin precios) y «No se deshace» | Dos llamadas: `DELETE /spaces/{id}/leases/{id}` (la de «Terminar contrato», con sus correos) y después el guardado del plano. Si el plano no se guarda, el contrato ya quedó terminado. **No se deshace** | `1-B-dialogo-…` |
| C · Cumplir lo que hoy promete el diálogo | «Se quita del plano… Su contrato no se borra: queda en Pendientes» | Hay que quitar la regla del servidor (la «tercera puerta»), que nació del caso «está libre y el sistema dice que está ocupado». El mueble vuelve con «Deshacer» mientras no se guarde | `1-C-dialogo-…` |

**Por qué A:** dice la verdad sin tocar el servidor, lleva al lugar donde de verdad se termina un contrato (con sus correos y su «No se deshace») y no reabre el problema que la regla cerró. B junta en un botón del plano algo que avisa a un proveedor; C deshace una regla de seguridad.

### 22.2 «Deshacer» en los avisos (Diseñar el plano)

**Lo que hay hoy:** `DisenarElPlano.tsx › AvisosDelDiseno` (~l. 380): cada aviso con `deshacer` llama a `onDeshacer`, que en `FloorPlan2D.tsx` (~l. 2835) es `undo()`: el paso atrás del plano (Ctrl Z). Se ven hasta 3 avisos (`avisarDn`, ~l. 587: se van a los 10 s los de «Deshacer», a los 6 s los demás). Tocar «Deshacer» en un aviso viejo deshace **lo último**, no lo de ese aviso. ESTADO (rama del rediseño) › «Diseñar el plano…» › «Lo que no es como en el dibujo»: «El Deshacer es el del plano (un paso atrás, como Ctrl Z), no «durante 10 minutos»». El dibujo aprobado (el diálogo de eliminar, §6.1a) dice «Puedes deshacerlo durante 10 minutos». Se dibuja con tres avisos: duplicar la Isla, rotar la Góndola 2 y marcar la copia de la Isla para vender.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** solo el último aviso trae «Deshacer» | Los dos de antes, sin botón | «Deshacer» = un paso atrás, como Ctrl Z y el «Deshacer» de arriba. El diálogo de eliminar dice «Se deshace con «Deshacer», arriba, o con Ctrl Z». Un cambio chico en `AvisosDelDiseno` | `2-A-…` |
| B · Cada aviso deshace lo suyo | Los tres con «Deshacer»; el del duplicado, apagado: «Ya no: después cambiaste la copia» | Hay que programar deshacer una acción del medio (solo si nada de después tocó ese mueble) | `2-B-…` |
| C · Como el dibujo: 10 minutos | Los tres con «Deshacer» | Cada uno deshace lo suyo durante 10 minutos. Necesita lo de B y un lugar nuevo donde encontrar lo hecho cuando el aviso se va (Diseñar el plano no tiene «Hecho hoy») | `2-C-…` |

**Por qué A:** es lo que el código ya hace bien (un paso atrás) y deja de prometer otra cosa. En un plano que se guarda con «Guardar el plano», deshacer de a un paso es lo esperable.

### 22.3 «Empezar copiando el plano de EJEMPLO» (Diseñar el plano de una sede sin plano)

**Lo que hay hoy:** `FloorPlan2D.tsx › copiarEjemploDn` (~l. 2008) copia los muebles de EJEMPLO con `storeToItems` (`frontend/src/utils/convertirPlano.ts`, ~l. 194) y les borra lo comercial (estado libre, sin proveedor, fechas, valor ni nota): bien. Pero `storeToItems` solo trae la ficha del mueble (`nace`: alto, color, `fichaDe`) **si el mueble tiene `modelo`**; uno sin modelo, al guardarse como nuevo (`itemsToStore`), nace con el alto y el color de su tipo y sin su forma de venderse, entrepaños ni módulo. La Góndola 1 y la Nevera 1 (en la app, GON-01 y NEV-01) se venden por participación en EJEMPLO y llegan **enteras** a la copia. En el prototipo, la Sede Norte recién copiada con la Góndola 1 elegida.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** la ficha física entera | «Lo que llegó de EJEMPLO»: alto 150 cm, 5 entrepaños, su color, «por participación (%), como en EJEMPLO». Aviso: «…19 muebles, con sus medidas y cómo se vende cada uno, sin sus contratos» | Se copia todo lo físico del mueble del JSON del plano (lo que ya guarda: nada comercial). La base no cambia. Se deshace | `3-A-…` |
| B · Como está hoy | Alto y entrepaños «los de siempre», color de su tipo, «Entera (en EJEMPLO, por participación)» | La página nueva no cambia cómo se vende un mueble: para arreglarlo hay que apagar «Probar el diseño nuevo» | `3-B-…` |

No se dibujó una C («las medidas sí, cómo se vende no»): dejaría cada mueble por participación sin poder marcarse en la página nueva.
**Por qué A:** «copiar el plano de EJEMPLO» se lee como copiarlo tal cual; lo comercial ya no viaja, y lo físico no es comercial.

### 22.4 «Editar este mueble» (ficha del contrato) y el «⋯» de la tarjeta

**Lo que hay hoy:** el dibujo aprobado (§2.2 «Modo editar», §3.2) abre `venta/2?editar=ID&linea=K`: el contrato entero con el editor de ese mueble abierto. En la app, «Editar este mueble» (`frontend/src/components/PanelDeVentas/FichaDelContrato.tsx`, ~l. 320) llama `editar(l, [l])`, y con un solo mueble `DashboardView.tsx` (~l. 9914) abre el «Editar contrato» de un mueble. El «⋯» de la tarjeta (`PanelDeVentas.tsx`, ~l. 308) pasa todos los del proveedor y abre `editarContratoEntero` (~l. 6330), pero `PasosDelContrato.tsx` empieza con `abierta = null` (~l. 128): nada abierto. Se dibuja con el contrato de Café (ejemplo): Góndola 2 · lado A y Punta de góndola 2.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** como el dibujo | Los dos caminos abren «Editar el contrato con Café (ejemplo)», con la Punta de góndola 2 abierta (fechas, proveedor, marca) | `editarContratoEntero` recibe qué mueble abrir y `PasosDelContrato` empieza con ese `abierta`. Un correo por persona, como hoy. No se deshace (avisa por correo, regla de la ronda 16) | `4-A-…` |
| B · Como está hoy | Desde la ficha, solo la Punta de góndola 2 (no se ve que va con la Góndola 2); desde la tarjeta, el contrato entero cerrado | Nada cambia | `4-B-desde-la-ficha-…`, `4-B-desde-la-tarjeta-…` |

**Por qué A:** es lo aprobado, y editar un mueble sin ver que es parte de un contrato de dos termina en dos correos o en fechas que no cuadran. Lo que la app ya apaga con su motivo (muebles que se cobran distinto, dos en la misma cara) sigue igual.

### 22.5 Sugerir el reparto: topes y reserva (Planogramas › «Sugerir el reparto»)

**Lo que hay hoy:** `frontend/src/components/Planogramas/PaginaDePlanogramas.tsx` (sugerir, ~l. 540-575) y `backend/app/services/ofrecer.py › reparto` (~l. 136): lo sugerido es proporcional a lo vendido; al pasarlo al borrador nadie queda con menos de 1 %. No hay topes ni reserva ni la fila «Reserva para productos nuevos» ni «Cambiar en Configuración»: no hay dónde guardarlos sin tocar la base. El spec (F7) los pide: «mínimos y máximos por producto, y una reserva para productos nuevos».

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** dos reglas fijas | «Dos reglas fijas: nadie baja de 1 frente (el 5 % de la cara). Un producto con menos de 13 semanas de ventas se queda con lo que tiene hoy.» Tabla sin fila de reserva | Constantes en el código (`ofrecer.py` y `reparto.ts`): nada que guardar, la base no cambia. «Pasar al borrador» se deshace | `5-A-…` |
| B · Topes y reserva por cara | «Topes de esta cara: mínimo 10 %, máximo 35 %, reserva 5 %» con «Cambiar» (los tres campos y «Guardar para esta cara»); la fila de reserva | **Tabla nueva** (los topes de cada cara), sin tocar las de hoy | `5-B-…` |
| C · Sin topes, como hoy | Solo «Lo sugerido es proporcional a lo vendido» | Un producto nuevo, sin ventas todavía, puede quedar casi sin espacio | `5-C-…` |

**Por qué A:** cubre lo que el spec quiere proteger (que nadie desaparezca y que lo nuevo tenga su tiempo) sin tabla nueva ni una pantalla más de configuración. Un tope fijo de máximo se dejó fuera: con dos o tres productos no deja sumar 100 %.

### 22.6 Qué se mide por defecto al sugerir

**Lo que hay hoy:** «Mitad unidades y mitad pesos» (el dibujo): `PaginaDePlanogramas.tsx` (~l. 169, `medir ?? "mezcla"`) y `ofrecer.py` (`MEDIDA_POR_DEFECTO = "mezcla"`, ~l. 127). Si el ERP no manda las unidades de todos los productos, mide en pesos y lo dice. **También cambió las «Sugerencias de reparto» del Panel de planogramas** (antes, pesos), aun con el interruptor apagado.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** mitad y mitad (así está) | La ficha «Mitad unidades y mitad pesos» elegida y la línea que dice que el panel mide igual y cuándo pasa a pesos | Nada que programar. No se guarda nada | `6-A-…` |
| B · En pesos, como antes | La ficha «Pesos» elegida | Un cambio de la constante; el panel vuelve a pesos. Un producto barato que se vende mucho pesa menos | `6-B-…` |
| C · Cada cara elige | «Medir siempre así en esta cara» | **Tabla nueva** (cómo se mide cada cara); el panel usa lo de cada cara | `6-C-…` |

**Por qué A:** es lo aprobado y ya está; mide rotación y valor a la vez, y cae solo a pesos cuando falta el dato.

### 22.7 «Del ERP», al agregar productos (Planogramas › «Agregar productos»)

**Lo que hay hoy:** `frontend/src/components/Planogramas/dialogos.tsx` (~l. 69-90): «Buscar en los productos de la sede» y la línea «El ERP manda las ventas por código, no los nombres: aquí salen los productos que ya están en la sede». Pero el catálogo del ERP **sí está en RECABRA**: `productos_del_erp` (nombre, código, código de barras; con Siesa, sus ítems; con la API, `PUT /productos`) y su buscador `GET /api/integracion/app/productos` (de solo lectura, cualquier sesión, 8 resultados, desde 2 letras), que ya usa el formulario del planograma de siempre (`FormularioDeDestino.tsx`). Siesa fase 1 es de solo lectura, y esto solo lee.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** buscar en el catálogo del ERP | «Buscar en el catálogo de tu ERP»: cada producto con su código; «Ya está en esta cara» (apagado), «Se vende en EJEMPLO», y los que no se venden en la sede con «Nuevo en esta sede» | Usa la ruta que ya existe: no cambia el servidor ni la base, no escribe en el ERP. Sin catálogo, los de la sede, como hoy. Agregar se deshace | `7-A-…` |
| B · Como está hoy | «Buscar en los productos de la sede» y la línea de hoy | Uno nuevo se escribe a mano con su código | `7-B-…` |

**Por qué A:** es lo dibujado y ya está en el servidor; traer un producto nuevo a la cara es justo cuando más sirve el catálogo.

### 22.8 Las formas «Estantes» y «A mano» (Planogramas › «Ubicar en la cara»)

**Lo que hay hoy:** `frontend/src/utils/piezas.ts › FORMAS` (~l. 49): Franja (de arriba a abajo), Estantes (a lo ancho, pegada a un entrepaño) y A mano (el polígono libre con imán). La página nueva (`Planogramas/reparto.ts`) acomoda todo en franjas (`acomodarSolas`); las otras formas siguen en la vista «Caras» (el editor de siempre, Planogramas | Caras).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** un enlace a «Caras» | En «Ubicar en la cara»: «¿Un producto a lo ancho de un entrepaño, o con otra forma? Dibújalo en la vista «Caras».» y «Abrir esta cara en «Caras»» | Ya existe: un enlace. Lo demás sigue en franjas | `8-A-…` |
| B · Las formas en la página nueva | «Forma de Gaseosa cola 1,5 L (ejemplo)»: Franja · Estantes · A mano | Hay que traer el editor de formas de «Caras» a la página | `8-B-…` |
| C · Solo franjas | «Las piezas se dibujan en franjas» | Una pieza a lo ancho o a mano se ve igual, pero al tocar − o + se vuelve franja; «Caras» queda solo con el diseño de siempre | `8-C-…` |

**Por qué A:** no se pierde nada y no hay que programar otra vez lo que ya funciona; la franja alcanza para casi todas las caras.

### 22.9 Quien monta, solo con su app

**Lo que hay hoy:** con el diseño nuevo, quien monta trabaja en `/monta` (`frontend/src/estructura.ts`, ~l. 102-112; `components/QuienMonta/AppDeQuienMonta.tsx`), pero conserva la barra de arriba del diseño nuevo (buscador y menú de la cuenta), «Tus sedes» y el Panel de ventas › Hoy | Indicadores (`estructura.ts`, ~l. 257-298; su app es la pestaña «Panel de planogramas»). El dibujo (§7) lo deja solo con su app. La revisión final anotó que nadie prueba que no haya «$» en `/hoy` ni `/indicadores` para quien monta (lo cubre el servidor).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** solo la barra de su app | Arriba, logo, sede y su inicial (que abre «Salir»); abajo, Hoy · Enviadas · Avisar | Sin buscador, «Tus sedes» ni Indicadores; toda dirección de administración lleva a «Vender lo hace quien administra» (§7.7). Nunca ve dinero | `9-A-…-390` |
| B · Como está hoy | La barra de administración, «Todas las sedes» y las pestañas Panel de ventas y Panel de planogramas | Más pantallas que cuidar para que no vea dinero | `9-B-…-390` |

**Por qué A:** es lo aprobado, es más simple en el celular y achica lo que hay que vigilar. Mientras dure la prueba del diseño nuevo, el menú de la inicial debe poder apagarlo.

### 22.10 «Tomar la foto» de un toque, en un espacio vendido

**Lo que hay hoy:** en la tarea de un planograma, «Tomar la foto» abre la cámara de una (`AppDeQuienMonta.tsx`, ~l. 320-324: `input capture="environment"`) y la manda sin preguntar. En la de un espacio vendido abre el formulario de montaje de siempre (`components/Montaje/FormularioMontaje.tsx`, ~l. 427-565): «¿Lo montaste?» (Lo monté · No pude), la foto obligatoria, quién reporta, una nota y «Confirmar». Ese formulario guarda en el teléfono sin señal.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** cámara y confirmar | Con la foto tomada: «¿Quedó como el dibujo?», la foto, «Mandar la foto» y «Tomar otra» | Se guarda como «Lo monté» con su foto (el mismo `POST` del formulario), también sin señal. «No se pudo» sigue en la tarea. Mandada, no se deshace | `10-A-…-390` |
| B · El formulario de hoy | El formulario de siempre | Tres toques más que un planograma | `10-B-…-390` |

**Por qué A:** es lo dibujado (§7.2), iguala los dos caminos y quien monta ya sabe el «no pude» por su botón aparte. La pantalla de confirmar evita mandar una foto movida.

### 22.11 La ruta desde la entrada y el plano isométrico

**Lo que hay hoy:** la tarea de quien monta (`AppDeQuienMonta.tsx`, ~l. 304) dibuja «Dónde queda» con el `MiniMapa` de siempre: el mueble marcado, sin camino; la frase («Dónde:», `describirUbicacion`) sale solo si hay una referencia cerca. «Nuevo planograma» (`components/Planogramas/NuevoPlanograma.tsx`, ~l. 11 y 165) también usa el `MiniMapa`, no el isométrico del dibujo (§4.4). La guía para imprimir es la de siempre. El dibujo (§7.2) trae el camino desde la entrada con flecha y en palabras.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** la ruta desde la entrada | «Dónde queda»: el camino punteado desde la entrada hasta la Góndola 9, con flecha, y la frase | Hay que calcular el camino en el plano (por los pasillos) y dibujarlo sobre el plano chico | `11-A-tarea-…-390` |
| B · Como está hoy | El plano chico con la Góndola 9 marcada y «Pared del fondo» | Nada cambia en la tarea | `11-B-tarea-…-390` |
| En A y en B | «Nuevo planograma» con el plano isométrico (el de Vender), solo lo que lleva planograma | No se decide: el isométrico va | `11-A-nuevo-planograma-isometrico-en-las-dos` |

**Por qué A:** quien monta muchas veces no conoce la tienda; el camino desde la puerta es lo que le ahorra preguntar.

### 22.12 Las verificaciones

`tools/ronda20.js` saca los 32 PNG (deviceScaleFactor 2, Chromium en español de Colombia para que las fechas de los campos salgan 16/11/2026) y revisa en cada uno: axe 4.11.4 sin fallas, las 7 medidas de letra y las 3 alturas de botón, contraste, nada en ámbar, nada se desborda (y cada pantalla de 1440 otra vez a 390), que esté el cartel, que «Recomendada» salga solo en la A, que esté la línea «Si eliges…», que los diálogos abran, que quien monta no vea «$» y que no haya palabras prohibidas, nombres reales ni voseo. Guarda los recortes (`tools/cmp20-*.png`) que `tools/comparar20.py` junta en `png/comparar/r20.png` y `r20-1/2/3.png`. Resultado: 32 de 32 sin nada por corregir. `tools/revisar.js` sigue sin fallas y `tools/igual.js` da 4 de 4 capturas iguales a la ronda 19 sin `?r20` (y otras 8, de las pantallas que esta ronda toca, también iguales).

## 23. Ronda 21: Diseñar el plano, muebles a medida y la primera vez (1 ene 2027, **para aprobar**)

La fase 6 del rediseño (rama `claude/rediseno-etapas-1798754810`, PR 174, sin unir; issue #173, comentario «Fase: Diseñar el plano, muebles a medida y la primera vez»; `docs/ESTADO.md` › «El rediseño: Diseñar el plano, muebles a medida y la primera vez (2026-12-31)» › «Lo que no es como en el dibujo») dejó diez cosas para decidir. Esta ronda dibuja cada una con 2 o 3 opciones, **en su pantalla real**, la recomendada primero, y un tablero **«¿Así está bien?»** con lo que ya se programó distinto al dibujo, para aceptarlo en bloque o elegir cuál cambiar. Antes de dibujar se leyó en esa rama cómo funciona hoy cada caso («Lo que hay hoy», con sus archivos), para que todas las opciones se puedan programar. «Deshacer» de 10 minutos, que también estaba en la lista del issue, ya lo decidió la ronda 20 (decisión 2, A).

El código está en `src/vistas14.js` (y unas reglas al final de `src/app.css`). Es solo del prototipo: `?r21=1a` (o varias, `?r21=1a,8a`) dibuja esa opción con un cartel arriba («Decisión N de 10», «Opción X de K», con «Recomendada» solo en la A), lo que cambia marcado con raya y debajo la línea **«Si eliges X: …»** (qué ves, qué se guarda y si se deshace). `?r21=tablero` dibuja el tablero. **Sin el parámetro, el prototipo es el aprobado** (`tools/igual.js` lo comprueba contra la ronda 20).

PNG: `png/ronda21/` (33 pantallas con deviceScaleFactor 2: 30 a 1440 y 3 a 390). Hojas, cada una por debajo de 8000 px de alto: `png/comparar/r21.png` (las 10 decisiones y el tablero, de conjunto) y, nítidas, `r21-1.png` (decisiones 1 a 3), `r21-2.png` (4 y 5), `r21-3.png` (6 a 8) y `r21-4.png` (9, 10 y el tablero).

Reglas de todas las opciones: nada comercial en el JSON del plano; ninguna tabla de hoy gana columnas (lo que necesita guardar algo nuevo lo dice: **tabla nueva**); quien monta nunca ve dinero; un nombre por mueble.

**Lo que salió al leer el código:**
- **Decisión 4:** la recomendada es **como quedó** (el asistente de «Mis muebles»), así que pasa a ser la A y «como el dibujo» la B (como la decisión 7 de la ronda 20). Es lo que se programa sin tocar la base: el dibujo deja seis familias fuera, «Isla» no tiene familia, y la ficha exige «de dónde salen las medidas», que el dibujo no pregunta.
- **Decisión 10** es nueva y aparte de la 6: el spec (F3) esconde en una sede vacía la fecha, la planilla y **las tarifas**. La fecha y la planilla ya se esconden; las tarifas no. El prototipo aprobado ya las escondía (Configuración › Tarifas solo lista sedes con plano); la app las muestra.
- **El tablero, punto 3, no es una decisión:** el panel dibujado (§6.1) tampoco traía medidas exactas, partes, archivos ni nota; lo que sí falta decidir es **dónde se cambian**, y eso es la decisión 2. En el tablero sale como «Va en la decisión 2», sin opciones.
- **El tablero, punto 1** (el código como nombre) es la regla «el código es el nombre» (ESTADO › «Un solo nombre (fase 13)»): cambiarlo sería un segundo nombre. Se deja para aceptar, con la razón escrita.

### 23.1 «Cómo le dicen aquí»: un segundo nombre para cada mueble

**Lo que hay hoy:** no se programó. `frontend/src/components/FloorPlan2D/DisenarElPlano.tsx › PanelDelElegido` (~l. 182) trae código y tipo, Tipo, Medidas, Caras, Dónde, Posición, «Para qué sirve», Mover y Eliminar. ESTADO › «Un solo nombre por mueble (2026-11-24)»: un contrato cayó en el mueble equivocado por tener dos nombres. Lo que existe es el nombre propio de cada **tipo** (Configuración; MAPA §1.4 «Cómo se llaman tus muebles»). El panel de siempre tenía la «Nota del espacio» (`FloorPlan2D.tsx`, ~l. 4338: `spaces.notes`, por cara, que con contrato es la nota del contrato), por eso la B no la usa. Se dibuja con la Punta de góndola 6.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** no se agrega | «Se llama PUN-06 en todas las pantallas. ¿En la tienda le dicen distinto a este tipo de mueble?» y el enlace a «Cómo se llaman tus muebles» | No se guarda nada nuevo; el nombre por tipo ya existe | `1-A-…`, `00-un-solo-nombre-390-…` |
| B · Una nota que solo se ve en el panel | «Nota de este mueble»: «Le dicen «la punta de los dulces».», con «Solo se ve aquí. No es un nombre…» | Un campo de texto en el mueble, en el JSON del plano (no comercial). El buscador no lo lee; no sale en Vender, contratos, correos ni en la app de quien monta. Se deshace hasta guardar el plano | `1-B-…` |
| C · Como el dibujo | El campo «Cómo le dicen aquí» de la ronda 12 | Un segundo nombre guardado en el plano: justo lo que la regla quitó | `1-C-…` |

**Por qué A:** la regla nació de un error con contratos, y el nombre por tipo ya cubre «en esta tienda le dicen cabecera». Si el dueño quiere anotar algo, B lo deja como nota y no como nombre.

### 23.2 Dónde se cambian las medidas exactas, las partes y los archivos

**Lo que hay hoy:** el panel nuevo (`PanelDelElegido`) no los trae. Siguen en el panel de siempre (`FloorPlan2D.tsx › AssignmentPanel`, ~l. 4140), en sus pestañas: **Venta** (`PartesDelMueble`, «Cómo se vende», ~l. 4670), **Medidas** (ancho y fondo del plano más `GeometriaDelMueble`, con su aviso «tiene algo vendido», ~l. 4805) y **Documentos** (`FilesSection` y la nota, ~l. 4863). Con el diseño nuevo se llega solo apagando «Probar el diseño nuevo». Se dibuja con la Góndola 2 (el lado A tiene contrato con Café (ejemplo)).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** «Más del mueble» | Un plegado en el panel: Medidas exactas (ancho, fondo, alto, entrepaños), el aviso de lo vendido, «Cómo se vende el lado B» (Entera · Por entrepaños · Por participación) y «Archivos y nota del lado B» | Reusa `GeometriaDelMueble`, `PartesDelMueble` y `FilesSection`, con sus guardas. Medidas y partes en el plano, archivos y nota en el espacio: la base no cambia. Medidas y partes se deshacen | `2-A-…` |
| B · «Abrir en el editor de siempre» | Una línea con el enlace | Abre el plano de antes con el mueble elegido en Medidas; «Volver al diseño nuevo». Nada nuevo que programar, dos pantallas para un mueble | `2-B-…` |
| C · Como hoy | Nada en el panel | Hay que apagar el diseño nuevo | `2-C-…` |

**Por qué A:** todo lo de un mueble en un solo lugar, con piezas que ya existen y ya cuidan lo vendido.

### 23.3 «Para qué sirve» en la ficha de un mueble a medida

**Lo que hay hoy:** `frontend/src/components/taller/AsistenteDeMueble.tsx` (~l. 52-73 y 243-258, `ParaQueSirve`): se marca en el mueble que se pone al crear la ficha (`pages/MisMuebles.tsx`, ~l. 85, `marcas: { rentable, llevaPlanograma }`). La ficha (`ModeloPropio`, su tabla) no lo guarda: poner después la misma ficha desde el catálogo nace «Se vende». Se dibuja en el paso 3 del asistente («Exhibidor de café») y en la ficha técnica de la Isla de temporada.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** como hoy, y lo dice | Debajo de las casillas: «Se marca en este mueble, el que se pone ahora. Si después pones otro igual desde el catálogo, nace «Se vende» y lo cambias en su panel.» | Nada nuevo que guardar. Se cambia en el panel de cada mueble | `3-A-…` |
| B · Se guarda en la ficha | «Queda en la ficha: cada «Exhibidor de café» que pongas nace así.» y en la ficha técnica la fila «Para qué sirve» | **Tabla nueva** (para qué sirve cada ficha): la tabla de las fichas no gana columnas. Lo ya colocado no cambia | `3-B-…`, `3-B-la-ficha-tecnica-…` |

**Por qué A:** sin tabla nueva, y la marca ya vive donde importa (en cada mueble del plano); la frase evita la sorpresa.

### 23.4 El asistente «Crear un mueble a medida»

**Lo que hay hoy:** el asistente de «Mis muebles» con la cabecera y los pasos del dibujo (`AsistenteDeMueble.tsx`, `disenoNuevo`). Paso 1 (`PasoQueEs`, ~l. 341): las familias de `utils/formularioDeFicha.ts › FAMILIAS_DEL_FORMULARIO` (~l. 100; 11 con la góndola central y la de pared) y «Empezar desde». Paso 2 (`PasoMedidas`): ancho, fondo, alto, entrepaños y módulo con − y +, sin deslizadores ni «Módulos». Paso 3 (`PasoNombre`): nombre, cómo se vende, **¿De dónde salieron las medidas?** (`ORIGENES`, ~l. 491; el servidor lo pide) y «Más opciones»; no pregunta «Una cara / Dos caras» (lo da la familia). **Las letras van al revés que en el encargo:** la recomendada es como quedó.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** como quedó | Paso 1: las 11 familias y «Empezar desde»; paso 2: medidas de la Punta de góndola con − y +; paso 3: cómo se vende (Entera · Por entrepaños), de dónde salen las medidas, «Más opciones» y «Para qué sirve» | Ya está. Las reglas son las del servidor; la base no cambia | `4-A-paso-1/2/3-…`, `00-asistente-paso-1-390-…` |
| B · Como el dibujo (§6.2) | Paso 1: 5 bases; paso 2: deslizadores y «Módulos»; paso 3: «Una cara / Dos caras» | Hay que rehacer el asistente. Caja, columna, impulsador, puesto de impulso y neveras de bebidas y de vegetales ya no se crean a medida; «Isla» no tiene familia; nace entera y «Las medí en la tienda» porque el servidor pide un origen | `4-B-paso-1/2/3-…` |

**Por qué A:** es lo que se programa sin tocar la base y sin inventar datos que el servidor exige; y no deja fuera seis tipos de mueble.

### 23.5 ¿Hay que marcar al menos una casilla al crear?

**Lo que hay hoy:** se permite ninguna, con la frase «Ni se vende ni lleva planograma…» (`AsistenteDeMueble.tsx`, ~l. 255), como decidió la ronda 19 para el mueble ya puesto. El §6.2 apagaba «Crear y ponerlo en el plano» sin ninguna.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** se permite ninguna | Las dos sin marcar, la frase y «Crear y ponerlo en el plano» encendido | Así está | `5-A-…` |
| B · Al menos una | «Marca si se vende, si lleva planograma o las dos cosas.» y el botón apagado | Se crea con una y se desmarca en el panel (que sí deja ninguna) | `5-B-…` |

**Por qué A:** la misma regla en el asistente y en el panel (ronda 19); una caja o una columna a medida no se venden ni llevan planograma.

### 23.6 La fecha de la barra en una sede sin plano

**Lo que hay hoy:** `frontend/src/components/Estructura/BarraDeLaSede.tsx` (~l. 42 y 75): sin muebles, no sale «Hoy, …» (spec F3, H12). Tampoco «Cargar de una planilla» (`PanelDeVentas.tsx`, ~l. 149 y 492). El dibujo de la sede sin plano la mostraba. Se dibuja en Sede Norte.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** se esconde (así está) | La barra sin la fecha | Sale sola con el primer mueble. Nada que guardar | `6-A-…` |
| B · Se ve, como el dibujo | «Hoy, 16 dic 2026» | Un cambio de una línea | `6-B-…` |

**Por qué A:** lo pide el spec y ya está; sin plano no hay nada que venza.

### 23.7 «Revisar el plano» y «Ordenar los códigos»

**Lo que hay hoy:** el «⋯» de la cabecera abre el panel de siempre (`FloorPlan2D.tsx › RevisionPanel`, ~l. 3633: hallazgos de `revisarPlano` como botones «Toca para ir» y «Contratos para revisar uno por uno», con `contratosConNombreAjeno`) en la columna de la derecha; «Ordenar los códigos» navega a `/renumerar` (~l. 2749; `pages/Renumerar.tsx`: «Renumerar el plano», fuera de la sede, «Alcance» con la sede activa o todas, «Volver a calcular», «Imprimir» y «Aplicar: renombrar N muebles», que pregunta con «Entiendo que no se puede deshacer»). No son las páginas §6.3 y §6.4.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** las páginas del dibujo | §6.3 con los hallazgos, «Marcar en el plano» y, sumado, «Contratos para revisar uno por uno»; §6.4 con Hoy → Pasa a ser, el plano, «Qué cambia», «Qué no cambia solo» y «Entiendo» | Solo cambia la pantalla: la cuenta (`revisarPlano`) y el previo y el cambio de la renumeración son los de hoy. Ordenar solo toca esta sede. No se deshace | `7-A-revisar-…`, `7-A-ordenar-…` |
| B · Como hoy | El panel «Revisión del plano» en la columna derecha; «Renumerar el plano» fuera de la sede | Nada cambia | `7-B-como-hoy-panel-…`, `7-B-como-hoy-renumerar-…` |

**Por qué A:** lo aprobado, dentro de la sede y con la barra nueva; la página de Revisar conserva lo único que el panel tenía de más (los contratos para revisar), y ordenar los códigos de una sede no ofrece «todas las sedes» al lado del botón que no se deshace.

### 23.8 Los 5 más usados del catálogo (D8)

**Lo que hay hoy:** `DisenarElPlano.tsx › COMUNES_DEL_DISENO` (~l. 24): góndola doble, punta de góndola, nevera de puertas, góndola mural y exhibidor de piso, fijos (`FloorPlan2D.tsx`, ~l. 2733).

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** los 5 que más usas | «Los que más usas en EJEMPLO», cada uno con cuántos hay: punta de góndola 8, góndola doble 6, nevera de puertas 3, góndola mural 1, isla 1; el exhibidor de piso pasa a «Ver los demás» | Se cuentan al abrir (no se mueven mientras dibujas). Sede sin plano: los de tus otras sedes; sin ningún plano, los fijos. Nada que guardar | `8-A-…` |
| B · Fijos (así está) | Los 5 de siempre | Nada cambia | `8-B-…` |

**Por qué A:** cada supermercado ve arriba lo que de verdad pone, y la primera vez (sin plano) ve los mismos de hoy.

### 23.9 «Viniste desde Nuevo planograma»

**Lo que hay hoy:** `components/Planogramas/NuevoPlanograma.tsx` (~l. 95 y 128): «¿No está tu mueble? Márcalo en Diseñar el plano» hace `navigate("/plano")`, sin `?para=plan`, sin aviso ni resaltado.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** como el dibujo | Arriba, «Viniste desde Nuevo planograma», las góndolas resaltadas y «Volver a Nuevo planograma» | Se lee de la dirección; nada que guardar | `9-A-…` |
| B · Sin el aviso (así está) | Diseñar el plano como siempre | Para volver, otra vez Planogramas › Nuevo planograma y el tipo | `9-B-…` |

**Por qué A:** es un ida y vuelta corto; sin el aviso, quien marca el mueble pierde el camino de vuelta.

### 23.10 Las tarifas de una sede sin plano

**Lo que hay hoy:** `components/RatesModal/RatesModal.tsx` (~l. 43, `useState(sede)`, y ~l. 156-169, «Ajustar sede:» con todas las `sedes`): la sede vacía sale como las demás, y abrir Tarifas estando en ella abre con su columna. El spec (F3) pide esconderlas; el prototipo aprobado ya lo hacía. El paso «Definir las tarifas» de la Configuración inicial (`utils/configuracionInicial.ts`, ~l. 67) es aparte y no cambia.

| Opción | Qué se ve | Qué pasa | PNG |
|---|---|---|---|
| **A · Recomendada:** se esconden | En Configuración › Tarifas, sin Sede Norte, y «Sede Norte no sale aquí: todavía no tiene plano…» | Filtrar las sedes sin muebles. La general ya vale para ella. Nada que guardar | `10-A-…` |
| B · Como hoy | Sede Norte entre las sedes, con su columna | Se le pueden poner precios antes de su primer mueble | `10-B-…` |

**Por qué A:** lo pide el spec; una tarifa de sede para una sede sin muebles no se usa y confunde.

### 23.11 «¿Así está bien?»: lo que ya se programó distinto al dibujo

El tablero (`?r21=tablero`, `11-asi-esta-bien-tablero`, `00-asi-esta-bien-390`) pone lado a lado «En el dibujo» y «Así quedó programado», con «Así está bien» (marcado) o «Prefiero el dibujo» en cada uno, y «Aceptar las 3 así»:
1. **Los muebles se llaman por su código** («PUN-06», debajo «Punta de góndola»): la regla «el código es el nombre» (fase 13).
2. **La guía de la primera vez tiene los 6 pasos de la app** («2 de 6 pasos», `configuracionInicial.ts › pasosIniciales`), no «4 de 5».
3. **El panel sin medidas exactas, partes, archivos ni nota:** no es distinto al dibujo (el §6.1 tampoco los traía). Va en la decisión 2.
4. **La barra de la sede conserva 2D · 3D · Mis muebles** (`estructura.ts`, ~l. 222 y 249-251): el 3D es donde se recorre la tienda y se distribuyen las caras; quitarlas lo dejaría sin entrada.

«Prefiero el dibujo» en uno de ellos lo convierte en una decisión aparte, con sus opciones.

### 23.12 Las verificaciones

`tools/ronda21.js` saca los 33 PNG (deviceScaleFactor 2, Chromium en español de Colombia) y revisa en cada uno: axe 4.11.4 sin fallas, las 7 medidas de letra y las 3 alturas de botón, contraste, nada en ámbar, nada se desborda (y cada pantalla de 1440 otra vez a 390), que esté el cartel, que «Recomendada» salga solo en la A (y en ninguna en el tablero), que esté la línea «Si eliges…» y que no haya palabras prohibidas, nombres reales ni voseo. Guarda los recortes (`tools/cmp21-*.png`) que `tools/comparar21.py` junta en `png/comparar/r21.png` y `r21-1.png` a `r21-4.png`. Resultado: 33 de 33 sin nada por corregir. `tools/revisar.js` sigue sin fallas. `tools/igual.js` (que ahora acepta `RUTAS='…'`) da 4 de 4 iguales a la ronda 20 sin `?r21`, otras 10 iguales en las pantallas que esta ronda toca, y 7 iguales con opciones de la ronda 20 (`?r20=…`).
