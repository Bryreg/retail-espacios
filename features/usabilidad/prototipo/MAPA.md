# Mapa de RECABRA nuevo (prototipo 3, ronda 9)

Inventario de **todas** las pantallas, pasos y capas del prototipo, sacado del código de `src/` (el enrutador está en `src/app.js › ruta()`, y cada pantalla en `src/vistas1.js` a `vistas4.js`). Sirve para dibujar el diagrama de flujo del RECABRA nuevo.

**Cómo leerlo.** Cada pantalla trae su ruta, su nombre, quién la ve, lo que se puede hacer ahí y a dónde lleva cada cosa. `X` es una sede (`ejemplo`, `centro`, `norte` o una creada en el momento), `K` es un espacio (un mueble o una cara: `GON-03-A`, `PUN-04`, `NEV-01`…), `ID` es un mueble de Diseñar (`GON-10`, `NUE-01`…).

**Quién la ve.** Hay tres papeles: **administración** (la dueña o quien vende), **quien monta** (arma en la tienda, en el celular) y el **proveedor** (con un enlace). En el prototipo el papel lo fija `?como=admin|monta|prov`, o la barra gris de arriba «Ver como». Las reglas:

- Toda ruta de administración abierta por quien monta muestra «Vender lo hace quien administra».
- Abierta por el proveedor, muestra «Esta parte es del supermercado».
- Las rutas `#monta…` ponen siempre el papel de quien monta.

**Las cuentas de los paneles (ronda 9).**

- **Ventas cuenta muebles vendidos:** cada línea de contrato vigente, por empezar, apartada o vencida en el último mes.
- **Planogramas cuenta caras que llevan planograma**, tengan uno o no.
- Cada uno cae en una sola columna: «Te toca a ti», «Esperando a otros» o «Todo bien». En ventas hay además la línea «Ya terminó».
- Las insignias de las pestañas y el Inicio cuentan «Te toca a ti».

---

## 0. Lo que está en toda pantalla de administración

**Barra de arriba** (`marco()`): está en todas las pantallas de administración.

| Pieza | Qué hace | Lleva a |
|---|---|---|
| Logo RECABRA | Ir a tus sedes | `#inicio` |
| «Buscar espacio, proveedor o contrato» (también **Ctrl K**) | Abre el buscador (capa) | §1.2 |
| «Ayuda» | Abre la ayuda de esa pantalla (capa) | §1.3 |
| «Configuración» | — | `#config/tarifas` |
| Avatar «DE» (Dueña, ejemplo) | Tu cuenta | `#config/plan` |
| «Saltar al contenido» (primer Tab) | Lleva el foco al contenido | — |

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
- **Esc** cierra lo de más arriba: globo de definición, editor de una fila, capa (buscador, visor, diálogo, cajón), ayuda o menú. En el visor de página completa vuelve a Vender.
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

#### 1.1a Diálogo «Agregar una sede» (capa sobre Inicio)

- Campo «Nombre de la sede».
- «Cancelar» o **Esc** cierran.
- **«Crear la sede»** la crea sin plano y vuelve a Inicio con el aviso «Creaste X. Sigue: dibujar su plano.», con «Deshacer».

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
  | **Contratos** | `#s/X/vender/panel?contrato=ID` (ficha) |
  | **Planogramas** | `#s/X/planogramas/K` |

- Dentro de una sede busca solo en esa sede y suma «Buscar «…» en todas las sedes», que lleva a `#inicio?buscar=…`.
- Sin resultados: «Nada coincide con …».

### 1.3 Ayuda (capa no modal)

**Quién la ve:** administración.

**Qué se puede hacer:**

- Leer 3 pasos propios de cada pantalla: Inicio, Vender, Venta, Panel de ventas, Planogramas, Nuevo planograma, Panel de planogramas, Diseñar y Configuración.
- Leer el glosario plegable «Palabras de RECABRA».
- Cerrarla con «Cerrar la ayuda», **Esc** o un clic afuera.

### 1.4 `#config/tarifas` · `#config/equipo` · `#config/ajustes` · `#config/plan`: Configuración

**Quién la ve:** administración. Vale para todo el supermercado. Tiene 4 pestañas.

| Pestaña | Qué se puede hacer |
|---|---|
| **Tarifas** | Tabla «Tarifas al mes» por tipo de espacio, con «Cambiar»: en el prototipo, solo un aviso. Tabla «Temporadas» (Navidad, Escolar): son los atajos de fechas de la venta. |
| **Equipo** | «Invitar a alguien» (aviso). Tabla de personas: qué hace y qué ve. Quien monta «nunca ve plata». |
| **Ajustes** | «Espacio según ventas» (plan pago): qué se mide, periodo, topes y reserva. «Borrar la sede de ejemplo» (aviso). |
| **Plan y cuenta** | Plan, sedes, renovación y cuenta. |

**Lleva a:** las otras pestañas. A Ajustes también se llega desde «Cambiar en Configuración», en Sugerir el reparto.

---

## 2. Vender espacios adicionales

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
| `ap=ID` | Firma un apartado que ya existe |
| `falta=1` | Muestra el error de proveedor |
| `deshacer=1` | Deshace la venta recién hecha |
| `demo=1\|4\|8` | Ejemplos del prototipo |

#### Paso 1, `venta/1`: «Qué y cuándo»

**Qué se puede hacer:**

- **Fechas:**
  - atajos: 1 mes, 3 meses, 6 meses, Navidad o Escolar;
  - «Otras fechas»: desde y hasta.
- **El plano** (se toca un libre para elegirlo) y el conmutador «Solo lo libre».
- **«Libres en tus fechas: N»**, agrupados por tipo, con «Elegir» / «Elegido».
  - Si tocas uno ocupado, sale una alerta con cuándo se libera y hasta 3 libres parecidos para elegir.
- **«Libres solo una parte de tus fechas»** («i» con la definición): «Desde el …» lleva a `venta/2?e=K&d=fecha`.
- **Plegado «Vendidos o apartados en tus fechas»:** cada uno dice cuándo se libera. Los vendidos en parte traen «Vender el N % libre», que lleva a `venta/2?e=K&parte=N`.

**Lleva a:**

| Desde | A |
|---|---|
| «Cancelar» | `#s/X/vender` |
| «Siguiente: para quién y a qué precio» (deshabilitado sin elegir) | `venta/2` |

#### Paso 2, `venta/2`: «Para quién y a qué precio»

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
- **Con un solo mueble,** el plegado «Vender por partes o por porcentaje de la cara»: la cara entera, el 50 % o el 30 %.
- **Plegado «Correo y nota para el proveedor».**
- **Estado de error:** «Falta el proveedor: sin él no se puede firmar».

**Lleva a:**

| Desde | A |
|---|---|
| «Atrás» | `venta/1` |
| «Siguiente: mostrárselo» | `venta/3` |

#### Paso 3, `venta/3`: «Mostrárselo al proveedor»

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
- **«Deshacer»** (durante 10 minutos) lleva a `venta/4?deshacer=1`. También queda en el aviso y en «Hecho hoy».
- Seguir con «Qué sigue»: «Subir el dibujo» del armado.

**Lleva a:**

| Desde | A |
|---|---|
| «Subir el dibujo» | `#s/X/vender/panel?m=ID#armado` |
| «Ver su tarjeta» | `#s/X/vender/K` |
| «Vender otro espacio» | `venta/1?nuevo=1` |
| Sin venta en curso: «Ver las tarjetas de venta» | `#s/X/vender` |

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
| `contrato=ID` | Abre la ficha (§3.2) |
| `m=ID` | Elige el armado a revisar |
| `simular=cargando\|error` | Estados del prototipo |

**Qué se puede hacer:**

- **Cabecera.** La frase que suma: «14 muebles vendidos en 12 contratos: 4 te tocan a ti, 3 esperan a otros, 6 van bien y 1 ya terminó.» Tiene dos botones:

  | Botón | Lleva a |
  |---|---|
  | «Exportar CSV» | Descarga el archivo, con un aviso |
  | «Vender un espacio» | `venta/1?nuevo=1` |

- **«También, fuera de las columnas»:** lo que pide atención y no es de un mueble vendido. Una línea por aviso, con su botón:

  | Aviso | Botón | Lleva a |
  |---|---|---|
  | «Hay 6 espacios libres y 2 con una parte libre» | «Vender uno» | `venta/1?solo=1` |
  | «Marta (ejemplo) avisa: Dulces (ejemplo) quiere la Punta de góndola 6» | «Venderla» | `venta/2?e=K&p=…` |
  | «Galletas (ejemplo) vende más de lo que ocupa» | «Preparar propuesta» | §3.4 |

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

  **«Esperando a otros»** (hasta 4; «Ver en la tabla»): «Marta manda otra foto», «Lo arma Marta», «Empieza el …». Algunas tarjetas traen «Recordarle a Marta (ejemplo)»: queda en «Hecho hoy», con aviso y «Deshacer».

  **«Todo bien»** (hasta 3; «Ver todos (N)»): «Vence el …». Sin botón.

  **Línea «N mueble(s) ya terminó»** (el último mes), con «Ver en la tabla».

- **Tabla «Contratos»:**
  - Se lee «14 muebles en 12 contratos. N muebles vencen en los próximos 30 días.»
  - Tiene buscador.
  - Tiene chips de vista, que cuentan muebles: Todos, Vence en 7, 30 o 90 días, Por armar y Bajo la tarifa.
  - Las columnas Espacio, Proveedor, Vence, Al mes y Qué pasa se ordenan.
  - Cada fila es un contrato. Si tiene varios muebles, una raya de fechas por mueble. Filtrada, dice «1 de los 2 muebles de su contrato».
  - El total, «Vigentes hoy: N muebles, en N contratos», con la plata, más «No se suman N muebles: …» (apartados, por empezar, vencidos).
  - Paginación de 6 contratos: «Anterior» y «Siguiente».
  - Filtrada por columna, sale «Quitar el filtro».
  - Con una vista de vencimiento, sale «Ver en el plano», que lleva a `#s/X/vender?f=vencen`.
  - **Estados:**
    - cargando (`simular=cargando`): «Cargando contratos…»;
    - error (`simular=error`): «No se pudieron cargar los contratos», con «Reintentar»;
    - vacío: «Ningún contrato coincide», con «Quitar los filtros».
- **«Hecho hoy»:** lo resuelto hoy, con «Deshacer» durante 10 minutos. Lo de antes dice «Ya no se puede deshacer».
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
- **«Valor contratado»:** solo lectura. La cifra al mes, la barra contratado / apartado / libre, la tabla «Si todo estuviera vendido» y lo vendido bajo la tarifa.
- **«Rinde más que su espacio»** («i» que dice que es interno): «Preparar propuesta» lleva a §3.4.
- Sin muebles que se vendan, la pantalla queda vacía y ofrece «Diseñar el plano».

### 3.2 Ficha del contrato: cajón sobre el panel, `#s/X/vender/panel?contrato=ID`

**Quién la ve:** administración.

**Qué se puede hacer:**

- Leer los nombres y códigos, el estado y «Varios proveedores: cada uno firmó su parte».
- Leer los datos: proveedor, fechas, valor al mes, etapa y quién monta.
- Ver los muebles del contrato, cada uno con sus fechas, proveedor, marca, valor y estado.
- Leer el **Historial** y lo pendiente.

**Lleva a:**

| Desde | A |
|---|---|
| «Ver en el plano» | `#s/X/vender/K` |
| «Firmar contrato» (si está apartado) | `venta/4?ap=ID` |
| «Renovar» (si vence en 30 días) | `venta/2?e=K&p=…&d=…` |
| «Cerrar», **Esc** o un clic afuera | De vuelta al panel, en `#contratos` |

### 3.3 Revisar el armado

Es el bloque de §3.1, enlazado con `?m=ID#armado`. Lo abren el buscador, el Inicio, las tarjetas y «Subir el dibujo».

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

#### 4.1a Diálogo «Agregar productos a la cara»

- Buscar en el ERP y marcar las casillas de productos.
- «Cancelar» o **Esc** cierran.
- **«Agregar a la cara»** lleva a `planogramas/K/borrador`, con el aviso de cuántos frentes cedió el más grande.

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
- **«También»:** solo sale si hay un aviso que no es de una cara.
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
- **«Revisar el armado»** (columna derecha):
  - La guía contra la foto de Marta.
  - Con foto por revisar: el motivo, **«Armado bien»** y **«Hay que corregir»**. Los dos dan aviso y se pueden deshacer en «Hecho hoy».
  - Las alertas de «Hay que corregir» y «sin armar».
  - Chips «También», que llevan a `?c=K#armado`.
- **«Sugerencias de reparto por revisar»:** «Revisar» lleva a `planogramas/K/sugerir`.
- Sin caras, la pantalla queda vacía y ofrece «Diseñar el plano».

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

- Elegir el espacio en la lista y escribir quién lo quiere y una nota.
- **«Enviar el aviso»** lleva a `#monta/aviso/enviado`.

En administración, el aviso aparece en el Panel de ventas, en «También».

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

---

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

- `#mapa`, la ruta por defecto: «RECABRA, prototipo 3: 23 pantallas». Cada caja abre su pantalla.
- La barra gris «Prototipo 3 de RECABRA. Ver como: Administración · Quien monta · Proveedor · Mapa».
- `?demo=…` en la venta, `?simular=…` en el panel y `?como=…` en cualquier ruta.

## 11. Lo que quedó sin botón (para decidir)

Al pasar los paneles a tres columnas, cada tarjeta lleva un solo botón: el de su aviso más urgente. Estas acciones secundarias del prototipo 2 ya no tienen dónde tocarse:

- «Darle 7 días más» a un apartado;
- «Ofrecérsela a otro» cuando vence;
- «Descartar» el aviso de quien monta;
- «Ver el armado» desde el aviso de una foto que no llega. El nombre de la tarjeta lleva a la ficha, y el armado se revisa a la derecha.
