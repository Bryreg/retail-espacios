# Portada de RECABRA — copy vigente

Fuente única del texto de la portada pública (`frontend/src/pages/Landing/`). Lo que está entre
comillas o en bloque `>` es texto final. Reescrito entero el **2026-11-23**, para el lanzamiento
comercial, y pasado a **«tú»** el **2026-12-01**, con tres funciones nuevas: planogramas con tarjeta
propia, la conexión con Siesa o con el ERP y el chat de ayuda. Lo anterior está en el historial de
git, que es donde va lo que ya no se publica.

Las páginas de contenido (`/que-es-recabra`, `/como-funciona`, la guía, el glosario, las preguntas
frecuentes y `/precios`) NO viven acá: cada una es un archivo Markdown en
`frontend/src/publico/contenido/`, que es su propia fuente. Valen para ellas las reglas del §0.

---

## 0. Voz y reglas del copy

**Voz: español neutro** (decisión del dueño, 2026-11-23, para todo lo público: la portada, las
páginas de contenido, los metadatos, los datos estructurados y `llms.txt`).

- **De «tú»** (decisión del dueño, 2026-12-01: la página pública habla como la app por dentro). Al
  lector se le habla de tú: «Dibuja el plano de cada sede», «Registra el contrato sobre el mueble»,
  «eliges las fechas», «tu supermercado». El impersonal («se dibuja», «se registra») queda sólo
  donde se describe a otra persona o al sistema («el proveedor recibe la confirmación», «el
  servidor quita los valores»). **Nada de voseo** («dibujás», «tocá», «elegí», «vos», «acá») y
  nada de «usted» mezclado: una sola persona gramatical en todo lo público.
- **Sin regionalismos.** Fuera «plata» (es *el valor*, *el canon*, *el ingreso*), «acá» (es *aquí*
  o se evita), «recién» por *apenas*, «al toque», «sin vueltas». El texto tiene que leerse natural
  en cualquier país de Hispanoamérica.
- **Vocabulario del oficio, que no es jerga técnica.** Canon, sede, góndola, punta de góndola,
  entrepaño, mercaderista, proveedor, cuenta de cobro, planometría. Son palabras del retail
  colombiano y se explican en `/glosario`.
- **Frases cortas.** Un punto por idea.

El **interior de la aplicación** (lo que está detrás del ingreso, la pantalla de ingreso y los
correos) también va de «tú» desde el 2026-11-23; no se toca desde aquí.

El H1 es **«Recabra cada metro.»** — el imperativo de «tú», que además es el nombre de la marca
tal como se escribe. Está fijado en `backend/tests/test_landing_ataques.py::TITULAR_E`.

Reglas duras:

1. **Nada que el producto no haga.** Cada afirmación se revisa contra la aplicación y contra
   `docs/ESTADO.md`. Lo que NO se puede decir está en el §14.
2. **Verbos concretos.** «El contrato se registra sobre el mueble», no «optimización de la
   comercialización».
3. **Cero jerga de software en la página**: multi-tenant, SaaS, endpoint, backend, dashboard, KPI,
   onboarding.
4. **Dinero en pesos colombianos, con puntos de miles y espacio tras el signo, completo**:
   `$ 1.300.000`. Nunca «1,3 M», nunca decimales, nunca «COP».
5. **Fechas cortas, con el año**: `1 dic 2026`. Es el formato de la aplicación.
6. **Códigos como en la aplicación**: `PUN-01`, `GON-04·B`, `PUN-02·EN2`.
7. **Los estados se escriben, no sólo se pintan.** El color nunca es la única señal.
8. **El plano es de ejemplo y la página lo dice**, en texto visible.
9. **Sin testimonios, sin clientes, sin cifras de impacto.** No hay ninguno que citar.

Los nombres de los módulos son los de hoy: **Inicio, Contratos, Indicadores, Montajes, Plano de la
sede, Pendientes y Ajustes**. «Vender», «Supervisar» y «Editor 3D» ya no existen.

---

## 1. Metadatos y compartido

Se arman en el build (`frontend/scripts/sitio/generar.mjs`, `PORTADA`), con la dirección del sitio
que diga `SITIO_URL`. `lang="es-CO"`.

**`<title>`**

> RECABRA — Espacios comerciales de tu supermercado

**`<meta name="description">`**

> Qué mueble está libre, quién lo ocupa, a cuánto y hasta cuándo. RECABRA lleva el alquiler de los espacios de exhibición de tu supermercado, sede por sede.

**`og:description`**

> Dibuja el plano de cada sede, marca qué muebles alquilas y vende sobre el plano. Contratos, tarifas, vencimientos, montaje con foto y planogramas.

**`og:image:alt`**

> Plano isométrico de un supermercado de ejemplo, con los muebles pintados según estén libres, disponibles en parte o tomados.

La imagen (`public/og-recabra.png`, 1200 × 630) es una captura de la portada de este repo; se
rehace con `node scripts/generar-og.mjs` cuando cambia el titular.

---

## 2. Hero

**Marca:** RECABRA

**Antetítulo:**

> Espacios comerciales de supermercado

**Título (H1):**

> Recabra cada metro.

**Subtítulo** (la línea que enseña los cuatro colores: libre, ocupa, a cuánto, hasta cuándo):

> Qué mueble está libre, quién lo ocupa, a cuánto y hasta cuándo.

**Cuerpo:**

> RECABRA es el sistema con el que administras y vendes los espacios de exhibición de tu supermercado: puntas de góndola, caras de góndola, entrepaños, neveras e islas. Dibujas cada sede en un plano, marcas qué muebles alquilas a los proveedores y registras cada contrato sobre el mueble.

> Cuando esa información está repartida entre hojas de cálculo, conversaciones y la memoria de cada persona, deja de ser administrable.

**Botones:** `Crear mi cuenta` · `Ya tengo cuenta`

**Letra chica:**

> Empezar es gratis. Te registras con Google o con correo en menos de un minuto.

> Los datos del plano son ilustrativos. No corresponden a ningún supermercado real.

### El video (sólo si los archivos están entregados)

Cejilla: `EN VIDEO`

> Cómo se usa, en pocos minutos

El título, la descripción y la transcripción salen de `frontend/src/pages/Landing/video.ts`.
Enlace de respaldo: `Descargar el video «Cómo funciona RECABRA»`. Plegable: `Transcripción del
video`.

---

## 3. Funciones

Cejilla: `01 / FUNCIONES`

> Funciones

> Siete funciones sobre el plano, todas en operación.

> Siete tarjetas. El plano de al lado acompaña cada una: acerca el mueble del que se habla, lo repinta, lo separa en dos caras, muestra los avisos y enfoca una góndola que no se alquila. Después: la conexión con tu sistema y la ayuda dentro de la app.

(«y la ayuda dentro de la app» sólo con `CHAT_DE_SERVICIO` encendido en el build.) La frase «todas en
operación» vale para las siete tarjetas; la conexión con Siesa no se cuenta entre ellas porque se
activa a pedido.

### 01 / 07

> El inventario como plano, no como lista de códigos

> Dibujas cada sede tal como está distribuida: góndolas, puntas, islas, neveras, bateas y cajas. Cada mueble conserva su código y sus medidas, y el plano te muestra qué está libre, qué está tomado y qué puedes vender todavía. Recorres la misma sede en 3D para mostrarle al proveedor cómo quedará su exhibición.

Pie: `Plano 2D para dibujar · vista 3D para mostrar · muebles propios con sus medidas`

Capa sobre el plano: **Una góndola son dos espacios** — `GON-04·A tomada · GON-04·B con 40 % libre. Cada cara se vende aparte.`

### 02 / 07

> Registra el contrato sobre el mueble

> Eliges las fechas, tocas el espacio en el plano y completas una sola ficha: qué vendes, a quién y cuándo, y cómo cobras. Un mueble se vende entero, por entrepaños o por porcentaje de una cara, a precio fijo o como porcentaje de las ventas. Antes de guardar, lees el contrato como una frase.

Maqueta: `Contrato · Qué se vende` · `PUN-01 · Punta de góndola — Entera` · `Precio al mes — $ 1.300.000` · `Del 1 dic 2026 al 28 feb 2027 — 3 meses` · `Total del contrato — $ 3.900.000`

> «Bebidas Zafiro contrata PUN-01 del 1 dic 2026 al 28 feb 2027 por $ 3.900.000 en total.»

Pie: `Un acuerdo puede cubrir varios espacios. Un espacio también lo puedes reservar hasta una fecha: si no se confirma, se libera solo.`

Capa sobre el plano: **Una sola ficha** — proveedor, valor al mes, desde, hasta, `3 meses · 1 espacio`.

### 03 / 07

> Disponibilidad por fechas y por temporada

> Eliges las fechas —o una temporada: Amor y Amistad, Halloween, Black Friday, Navidad, regreso a clases— y el plano se pinta para ese periodo: libre todo el periodo, disponible en parte o tomado. Una línea de tiempo te muestra los próximos doce meses de cada espacio y desde qué fecha se libera. Un mueble que se desocupa el 20 ya lo puedes ofrecer hoy.

Pie: `Nueve temporadas del calendario comercial colombiano, con la ventana de venta que tú definas`

### 04 / 07

> Tarifa de referencia y desviación

> Registras una tarifa mensual por tipo de mueble, con ajuste por sede cuando una tienda vale más. El precio de cada contrato arranca en la tarifa; si acuerdas otro valor, la diferencia queda a la vista. Los contratos por debajo de la tarifa aparecen en Pendientes para que los revises en la próxima renovación.

Maqueta: `Precio frente a tarifa` · `−17 %` · `Tarifa de referencia — $ 1.150.000`. Capa: `−17 % frente a la tarifa`.

Pie: `Los valores los ve la administración. El trabajador de la tienda y quien monta no ven ningún valor.`

### 05 / 07

> Avisos automáticos por correo

> Al guardar un contrato, el área comercial recibe el acuerdo con su valor y el proveedor recibe la confirmación. Quien monta recibe el aviso de montaje, sin ningún valor y con el enlace para reportar, cuando el espacio ya tiene cargada la imagen de cómo debe quedar. Antes del vencimiento el sistema avisa tres veces: a 30, 15 y 6 días, o en los plazos que tú configures.

Maqueta: `Comercial — acuerdo — con valor` · `Proveedor — confirmación — del acuerdo` · `Quien monta — aviso de montaje — sin valor`

Pie: `Cuando un contrato está por vencer, Renovar te abre el siguiente con el mismo proveedor, la misma marca y el mismo valor al mes.`

### 06 / 07

> Montaje confirmado con foto y verificado

> El aviso de montaje trae un enlace que abre directamente el espacio asignado, sin usuario ni contraseña y sin ningún valor: qué va, cómo debe quedar y dónde queda en el plano de la sede. «Lo monté» exige una foto. «No pude» exige el motivo. Después, comparas la foto con lo pedido y marcas si coincide.

Maqueta del teléfono: `PUN-01` · `Punta de góndola · sede CENTRO` · `Del 1 dic 2026 al 28 feb 2027` · botones `Lo monté` y `No pude`.

> «Lo monté» exige una foto: sin foto no hay montaje reportado. Pruébalo en el ejemplo.

Aviso al probarlo: `Montaje reportado con foto · PUN-01, sede CENTRO`

Pie: `La foto queda guardada con la fecha y con el nombre de quien la reportó. Es el respaldo ante un reclamo posterior del proveedor.`

### 07 / 07 (nueva, 2026-12-01)

> Planogramas para lo que no se alquila

> Las góndolas de la casa también se planifican, y lo que queda libre de un mueble que vendes. Repartes la cara entre destinos —tu marca propia, una categoría, un producto o grupo, una promoción— con el porcentaje de cada uno. RECABRA no te deja publicar si un destino pisa lo vendido o si la cara no alcanza. Publicas una versión con fecha y mandas la guía de montaje numerada, sin precios.

Maqueta: `GON-08 · Cara A · Versión 2` · `1 Marca propia · arroz y granos — 40 %` · `2 Categoría · aseo del hogar — 35 %` · `3 Promoción de temporada — 25 %`

> La guía dice qué va dónde, en centímetros y por estante, contados desde arriba.

Pie: `Armarlo y ver cómo queda es gratis; guardarlo y publicarlo, del plan pago. Si un planograma deja de regir, quien administra lo retira.`

Capa sobre el plano (enfoca `GON-08`, gris): **Una góndola de la casa** — `GON-08 no se alquila: lleva planograma. 1 marca propia · 2 categoría · 3 promoción`.

Verificado en: `backend/app/services/planogramas.py` (destinos, `PISA_LO_VENDIDO`, `NO_ALCANZA`, publicar,
retirar), *Guía de montaje (2026-10-24)* y *Planogramas e integración, del plan pago (2026-11-26)* en
`docs/ESTADO.md`.

### Cierre de la sección

> Además: carga de contratos desde una planilla de Excel, revisada fila por fila antes de guardar; historial de contratos que se exporta a Excel; todas tus sedes en la misma cuenta, y cada integrante de tu equipo con el permiso que le corresponde.

Conector: `01` — Conexión con tu sistema y ayuda dentro de la app (sin chat: `Conexión con tu sistema`)

---

## 3 bis. Conexión y ayuda (nueva, 2026-12-01)

Va después de la película del plano, porque no tiene nada que mostrar en él. Cejilla: `01 / CONEXIÓN Y
AYUDA` (sin chat: `01 / CONEXIÓN`).

> Conexión con tu sistema y ayuda dentro de la app

Sin chat: `Conexión con tu sistema`.

**Tarjeta 1** — rótulo `Conexión · del plan pago`

> Se conecta con Siesa y con el ERP de tu supermercado

> RECABRA puede leer los productos y las ventas de tu supermercado para dos cosas: buscar el producto cuando armas un planograma y proponerte el corte de los contratos que cobras por porcentaje de las ventas. La propuesta trae la cuenta escrita; tú la revisas y la guardas. Nada se carga solo.

> **Con Siesa.** Si usas Siesa Enterprise con Siesa Hub, RECABRA lee de Siesa tus productos y tus ventas una vez al día. Sólo lee: no escribe nada en Siesa. Un producto que le compraste a más de un proveedor no se le cuenta a ninguno hasta que decidas de quién es.

> **Con otro sistema.** Tu equipo de sistemas conecta el ERP con la API de RECABRA, con una llave que genera el dueño de la cuenta: el ERP manda los productos y las ventas, y recoge lo que hay que cobrarle a cada proveedor.

Maqueta (`Corte propuesto · Según Siesa` · `ejemplo`): `Venta bruta — $ 4.200.000` · `− Descuentos —
$ 150.000` · `− Devoluciones — $ 50.000` · `= Base sin impuestos — $ 4.000.000` · `× 5 % = a cobrar — $ 200.000`.
Es la cuenta de la nota «Según Siesa» de la app (`components/Integracion/NotaDeSiesa.tsx`), con
números inventados.

> Tu supermercado usa uno de los dos caminos, no los dos. Es del plan pago, sin costo aparte. Se activa a pedido: escríbenos y lo conectamos contigo.

Con `SITIO_CORREO_CONTACTO`: «escríbenos a *correo* y lo conectamos contigo».

**Por qué «a pedido» y no «ya funciona»:** el conector Siesa está apagado en producción
(`CONECTOR_SIESA`) y todavía no se probó con datos reales de Siesa; la API también vive detrás de
`INTEGRACION_ERP`. No se nombra ningún otro ERP: Siesa por el conector, «otro sistema» por la API.
Nunca «registra los cobros en Siesa» (no existe).

Verificado en: `docs/integracion/conectar-siesa.md`, `docs/integracion/api.md`, `docs/operacion.md`
§20 y §22, política de datos 2.9 y 2.10.

**Tarjeta 2, sólo con `CHAT_DE_SERVICIO` encendido en el build** — rótulo `Ayuda · para el dueño de la cuenta`

> Chat de ayuda dentro de la app

> Si eres el dueño de la cuenta, tienes el botón «Ayuda» dentro de RECABRA para escribirnos tus dudas sobre el servicio y mandarnos el comprobante de pago. Cuando te respondemos, te llega un aviso por correo.

Maqueta (`Ayuda · RECABRA` · `ejemplo`): el mensaje `Te mando el comprobante de la cuenta de cobro
CC-0001.` y el adjunto `comprobante.pdf`.

> Un archivo por mensaje: un PDF o una imagen de hasta 5 MB. Los administradores y el equipo de la tienda no ven el chat. Nunca te pedimos por ahí claves, contraseñas ni datos de tarjetas.

Sin tiempos de respuesta: nadie los prometió. Verificado en `docs/operacion.md` §19 y la política de
datos 2.8.

Conector: `02` — Tres perfiles, tres vistas distintas del mismo sistema

---

## 4. Para quién

Cejilla: `02 / PARA QUIÉN`

> Tres perfiles, tres vistas distintas del mismo sistema

**Dueño o administrador** — *Vende con los datos a la vista*

> Tienes el plano, los valores y el calendario en una sola pantalla. Registras el contrato con la tarifa de referencia a la vista, sabes qué vence en los próximos 30 días y revisas en Indicadores la ocupación y el ingreso. Si eres el dueño de la cuenta, además invitas al equipo y manejas la suscripción y los datos del supermercado.

**Trabajador de la tienda y quien monta** — *Ejecutan y reportan, sin ver valores*

> El trabajador de la tienda entra con su cuenta y ve Inicio, Indicadores y Montajes sin ningún valor. Quien monta —un mercaderista o una persona del proveedor— no necesita cuenta: abre el enlace del correo, ve qué va y dónde, y reporta con una foto o con el motivo. El servidor quita los valores antes de enviar la pantalla.

**Proveedor** — *Recibe la confirmación de lo contratado*

> Recibe por correo la confirmación de su acuerdo: qué espacio, en qué sede, con qué fechas y por qué valor. No necesita cuenta. Antes de firmar puede ver el mueble en 3D con su marca aplicada, en una vista de presentación que no muestra precios.

(Las dos últimas describen a otras personas: quedan en tercera persona.)

Rótulos de las tres maquetas: `Pantalla de la administración` · `Pantalla de quien monta` · `Correo del proveedor` · `Supermercado de ejemplo` · `Proveedor y valores de ejemplo` · `El servidor quita los valores antes de enviar la pantalla.`

### Lo que muestra Indicadores

> No son proyecciones. Son las cifras que el sistema calcula sobre tus contratos, para la fecha o el periodo que elijas.

| Cifra | Qué dice |
|---|---|
| Ocupación | 35 % · espacios que se alquilan y tienen contrato en el periodo |
| Ingreso mensual contratado | lo que suman al mes los contratos vigentes |
| Precio frente a tarifa | cuánto se aparta lo cobrado de la tarifa de referencia |
| Por vencer | espacios e ingreso que terminan pronto si no se renuevan |
| Montajes | lo contratado que todavía no se montó o no se verificó |

Bajo el anillo: `8 de 23 espacios con contrato en el periodo` (ejemplo).

> Un mapa de oportunidades te señala los espacios con algo por resolver, y cada cifra te explica de dónde sale en un diccionario dentro del propio sistema.

Conector: `03` — Cómo empiezas

---

## 5. Cómo empiezas

Cejilla: `03 / CÓMO EMPIEZAS`

> Cómo empiezas

> Tres etapas. La primera te toma un minuto; la segunda concentra el trabajo y la haces una sola vez por sede.

**1 · Crea la cuenta y el supermercado**

> Te registras con Google o con correo y quedas como dueño de la cuenta. Desde ahí invitas al equipo: cada persona entra con su propio correo y con el rol que le corresponde.

Etiquetas: `dueño de la cuenta` · `administrador` · `trabajador`

**2 · Dibuja el plano de cada sede**

> Colocas los muebles según la distribución real de la sala y marcas cuáles se alquilan y cómo: enteros, por entrepaños o por porcentaje. Cajas y columnas quedan como referencia, en gris. Cargas las tarifas por tipo de mueble y, si tus contratos vigentes ya están en una planilla, los subes en un solo paso: el sistema revisa fila por fila cuáles entran y cuáles no, antes de guardar nada.

**3 · Vende sobre el plano**

> Eliges las fechas o la temporada, ves los espacios disponibles y registras el contrato sobre el mueble. Al guardar salen los avisos y el espacio cambia de estado en el plano.

Rótulos de la sala animada: `Cuenta creada · sala vacía` · `Dibujando la sala · todo en gris` · `10 espacios alquilables, pintados`

> Los datos de tu supermercado son tuyos y no se mezclan con los de ningún otro.

Conector: `04` — Planes y precio

---

## 6 y 7 · Asesoría y Confianza — retiradas (Fase 16)

Siguen fuera de la portada, por decisión del dueño. `probar-landing.mjs` afirma su ausencia.

---

## 8. Planes y precio

Cejilla: `04 / PLANES`

> Planes y precio

> Empiezas gratis. El plan pago te hace falta para registrar contratos y reservas y para guardar planogramas.

Con `INTEGRACION_ERP` encendida en el build se agrega «, y trae la integración con el ERP».

**Plan gratis** — `$ 0`

> Te sirve para dibujar el plano y los muebles y conocer el sistema: dibujas el plano de cada sede, creas muebles, cargas tarifas, invitas al equipo y recorres una sede de ejemplo con contratos ya hechos.

Botón: `Empezar gratis`

**Plan pago**

El valor sale de `PLAN_PRECIO_COP` (pesos enteros) y `PLAN_PRECIO_UNIDAD` (`supermercado_mes` o `sede_mes`), las mismas variables de la app, en el build; con el pago en línea, también de `PLAN_PRECIO_EN_LINEA_COP`. Sin la primera:

> El valor se informa al pedir la activación

> Te hace falta para registrar contratos y reservas y para guardar planogramas. Pides la activación desde tu propia cuenta, cuando vas a guardar el primer contrato o planograma.

(Con `INTEGRACION_ERP`: «…para guardar planogramas, e incluye la integración con el ERP sin costo aparte».)

Sin pago en línea:

> Pagas por transferencia bancaria contra cuenta de cobro. No se usa pasarela de pagos y no te pedimos datos de tarjeta.

Con pago en línea:

> Pagas en línea, con tarjeta, PSE o Bancolombia, y el plan se activa al instante; o por transferencia bancaria contra cuenta de cobro, con descuento. Los datos de la tarjeta los escribes en Wompi: RECABRA no los recibe ni los guarda.

Sólo si está `SITIO_CORREO_CONTACTO`:

> Si tienes una cadena con varias sedes, revisamos el alcance en conjunto: *correo*.

**Si una cuenta de cobro se vence:**

> Primer aviso en pantalla; el servicio sigue sin cambios.

> Si la mora persiste, tu cuenta pasa a solo lectura: conservas el acceso y la consulta, pero no registras contratos nuevos.

> Tus datos no se eliminan por falta de pago. Cuando te pones al día, sigues donde quedaste.

Enlace: `Ver el detalle de los planes` (a `/precios`).

Conector: `05` — Empieza por una sede

**No se anuncia el cobro por sede** (`COBRO_POR_SEDE`): el dueño no lo eligió para la página pública.

---

## 9. Cierre

> Empieza por una sede

> Comienza por la sede con más espacios para vender y revisa la disponibilidad de esta temporada. Si el resultado es útil, suma las demás.

Botones: `Crear mi cuenta` · `Ya tengo cuenta`

> Te registras con Google o con correo. El plano de esta página es un ejemplo; el tuyo lo dibujas con tus propias sedes.

### Para saber más

Cejilla: `PARA SABER MÁS`

> Guías y respuestas

| Enlace | Bajada |
|---|---|
| Qué es RECABRA | Qué resuelve y para qué supermercados sirve. |
| Cómo funciona | Del plano al contrato, al montaje con foto y a los indicadores. |
| Guía: alquilar espacios de exhibición | Puntas de góndola, caras, entrepaños, neveras, participación y temporadas. |
| Glosario | Canon, planometría, planograma, entrepaño, participación, conexión con Siesa y más. |
| Preguntas frecuentes | Precio, datos, roles, proveedores, Siesa y lo que el sistema no hace. |
| Planes y precio | Qué incluye el plan gratis y cuándo te hace falta el plan pago. |

---

## 10. Pie

> RECABRA · Gestión de espacios comerciales en supermercados

Columnas: **Producto** (Funciones, Cómo funciona, Planes y precio, Qué es RECABRA) · **Guías**
(Alquilar espacios de exhibición, Glosario, Preguntas frecuentes) · **Cuenta y legal** (Crear mi
cuenta, Ya tengo cuenta, Política de Tratamiento de Datos, Tratamiento de datos y derechos del
titular). `Volver arriba`.

Línea legal. La razón social, el NIT, la ciudad y el correo de protección de datos salen de
`SITIO_RAZON_SOCIAL`, `SITIO_NIT`, `SITIO_CIUDAD` y `SITIO_CORREO_DATOS`; mientras falten, quedan
los `[COMPLETAR: …]` a la vista, que son del dueño y del abogado:

> [COMPLETAR: razón social] · NIT [COMPLETAR: NIT] · [COMPLETAR: ciudad, Colombia]
> Tratamiento de datos personales conforme a la Ley 1581 de 2012 y al Decreto 1377 de 2013.
> Para ejercer los derechos del titular de los datos, el canal es [COMPLETAR: correo de protección de datos].

> © 2026 RECABRA. Todos los derechos reservados.

> El plano de esta página corresponde a un supermercado ficticio, definido en el código de la propia página. No representa a ningún cliente.

---

## 11. Microcopy

### 11.1 Barra, botones y controles

Navegación: `Funciones` · `Para quién` · `Cómo empiezas` · `Planes`. Cifras de la barra: `7
libres` · `3 en parte` · `6 tomados`. Botones del plano: `Alejar` · `Acercar` · `Centrar` · `Ver en
3D` · `Volver al plano` · `Recorrerla` · `Salir` · `Cargando…`. Tema: `Cambiar a modo claro` ·
`Cambiar a modo oscuro`. `Ir al contenido`.

Rótulo del plano:

> Supermercado de ejemplo · Toca un mueble

Ayuda del plano (escritorio, celular y teclado):

> Arrastra para moverte. Ctrl + rueda para acercar. Toca un mueble para ver su ficha.

> Desliza para moverte. Pellizca para acercar. Toca un mueble.

> Flechas para moverte · + y − para acercar · Enter para abrir la ficha del mueble · Esc para cerrarla

### 11.2 Ficha del mueble

```
PUN-02                              ← código
Punta de góndola                    ← tipo
Pasillo 2, de cara a las cajas · sede CENTRO
────────────────────────────────
● Disponible en parte               ← estado, con la palabra al lado del punto
2 de 5 entrepaños vendidos          ← lo que la app escribe debajo del código
Confites Milagro
$ 480.000 al mes
EN1 y EN2, hasta el 31 ene 2027
────────────────────────────────
Proveedor y valores de ejemplo
```

| Estado | Lo que sigue |
|---|---|
| `Libre todo el periodo` | `Tarifa de referencia` · valor `al mes` |
| `Disponible en parte` | el detalle (`2 de 5 entrepaños vendidos`, `queda 40 %`, `libre 20 dic`) · proveedor · valor · fecha |
| `Tomado` | proveedor · valor `al mes` · `hasta el 28 feb 2027` |
| `Resto de la sala` | `No se alquila. Es parte del local.` |

### 11.3 Leyenda

> Estado en el periodo

`Libre todo el periodo` (verde) · `Disponible en parte` (ámbar) · `Tomado` (rojo) · `Resto de la
sala` (gris). Son las palabras del plano de Contratos, dentro de la aplicación.

> Es la misma lectura que tendrás dentro del sistema, con tu propia tienda.

### 11.4 Estados de error del plano

| Situación | Texto |
|---|---|
| El plano no pudo dibujarse | `No pudimos dibujar el plano de ejemplo. El resto de la página funciona igual.` · `Reintentar` |
| El 3D no pudo cargar | `No pudimos abrir la vista 3D en este dispositivo. El plano sigue disponible.` · `Volver al plano` |
| El navegador no soporta la vista 3D | `Este navegador no puede mostrar la vista 3D. Dentro de RECABRA la puedes abrir desde un computador de escritorio.` |

### 11.5 Accesibilidad

Etiqueta del plano interactivo:

> Plano interactivo de un supermercado de ejemplo. Usa las flechas para moverte y Enter para abrir la ficha de un mueble.

Etiqueta del dibujo:

> Plano isométrico de un supermercado de ejemplo, visto desde arriba en perspectiva. Dieciséis muebles alquilables pintados según su estado —verde libre, ámbar disponible en parte, rojo tomado— entre pasillos, cajas y neveras en gris que no se alquilan.

Descripción larga:

> Supermercado de ejemplo con dos sedes. En la sede CENTRO hay diez espacios alquilables: tres libres, tres disponibles en parte —una punta con dos de sus cinco entrepaños vendidos, una cara de góndola con el 40 % libre y un exhibidor que se libera el 20 de diciembre— y cuatro tomados. En la sede PALMAS hay seis: cuatro libres y dos tomados. Cada espacio tiene un código, un tipo de mueble, un proveedor de ejemplo y un canon mensual. Los datos son inventados.

> Los datos del plano son inventados, para mostrar cómo se ve. Ningún supermercado real aparece en esta página.

Tabla equivalente: `Los mismos datos del plano, en tabla` · `Código` · `Tipo` · `Sede` · `Estado` ·
`Proveedor de ejemplo` · `Canon mensual`.

Vista 3D: `Vista 3D del supermercado de ejemplo. Arrastra o usa las flechas para girar la cámara, +
y − para acercar, Esc para volver al plano.` · `Sede CENTRO · vista 3D de ejemplo`.

### 11.6 Anclas

`#top` · `#que-hace` · `#conexion` · `#para-quien` · `#como-se-usa` · `#precio` · `#cierre` · `#guias` · `#video`

---

## 12. Cifras verificadas

**Si un número no está en esta tabla, no se escribe en la portada.**

| Cifra | Valor | Verificado en |
|---|---|---|
| Avisos de vencimiento | **30, 15 y 6 días** por defecto, configurables | `backend/app/services/reminders.py` (`reminder_days`) · Ajustes › Avisos |
| Correos al guardar un contrato | **2 enseguida** (comercial y proveedor) y **el de montaje cuando hay planometría** | `docs/ESTADO.md`, «el correo de montaje espera a la planometría» |
| Temporadas del calendario | **9** | `frontend/src/types/seasons.ts` |
| Línea de tiempo | **12 meses** | Contratos › Línea de tiempo |
| Por vencer | **30 días** | Inicio y Pendientes |
| Roles | **3**: dueño, administrador, trabajador | `frontend/src/store/authStore.ts`, Ajustes › Equipo |
| Formas de vender un mueble | **3**: entero, por entrepaños o partes, por participación | Plano › ficha del mueble › Venta |
| Formas de cobro | **2**: precio fijo, % de las ventas | Contratos › Cómo se cobra |
| Ejemplo del contrato | `$ 1.300.000 × 3 meses = $ 3.900.000` | el valor es mensual y el total es el valor por los meses |
| Ejemplo de ocupación | `35 %`, 8 de 23 | datos sintéticos de la maqueta |
| Marco legal | Ley 1581 de 2012 · Decreto 1377 de 2013 | `docs/legal/politica-datos.md` |
| Tarjetas de Funciones | **7** (la 07, planogramas, desde el 2026-12-01) | `Landing.tsx` |
| Lecturas de Siesa | **una vez al día** (más «Leer ahora») | `docs/operacion.md` §22 |
| Adjunto del chat | **uno por mensaje**, PDF o imagen, **hasta 5 MB** | `docs/operacion.md` §19 · política 2.8 |
| Productos compartidos | compras de los **últimos 12 meses** | `docs/integracion/conectar-siesa.md` §4 |
| Ejemplo del corte propuesto | `$ 4.200.000 − $ 150.000 − $ 50.000 = $ 4.000.000 × 5 % = $ 200.000` | números inventados; la cuenta es la de `NotaDeSiesa.tsx` |

---

## 13. El supermercado de ejemplo

**Todo es inventado** y está sembrado en `frontend/src/pages/Landing/datos.ts`: la portada no hace
una sola llamada a `/api/*`. El supermercado no se nombra («Supermercado de ejemplo»). Los
proveedores no son empresas existentes: `Lácteos Monteverde` · `Bebidas Zafiro` · `Galletas Doña
Rita` · `Café Alto Bosque` · `Cárnicos San Isidro` · `Aseo Rocío` · `Confites Milagro` · `Frutas del
Ocaso`. **No reemplazar por marcas reales.**

Periodo del ejemplo: del 1 al 31 de diciembre de 2026 (temporada de Navidad). Dos sedes, CENTRO y
PALMAS; 16 espacios alquilables: 7 libres, 3 disponibles en parte y 6 tomados.

| Sede | Código | Tipo | Estado | Detalle | Proveedor | Al mes | Fecha |
|---|---|---|---|---|---|---|---|
| CENTRO | `PUN-01` | Punta de góndola | Tomado | — | Bebidas Zafiro | `$ 1.300.000` | hasta el 28 feb 2027 |
| CENTRO | `PUN-02` | Punta de góndola | Disponible en parte | 2 de 5 entrepaños vendidos | Confites Milagro | `$ 480.000` | EN1 y EN2, hasta el 31 ene 2027 |
| CENTRO | `PUN-05` | Punta de góndola | Libre | — | — | `$ 1.000.000` (tarifa) | — |
| CENTRO | `EXP-01` | Estiba | Tomado | — | Galletas Doña Rita | `$ 1.200.000` | hasta el 31 mar 2027 |
| CENTRO | `EXP-02` | Estiba | Libre | — | — | `$ 1.200.000` (tarifa) | — |
| CENTRO | `CRS-01` | Exhibidor cruz | Disponible en parte | libre 20 dic | Aseo Rocío | `$ 900.000` | hasta el 19 dic 2026 |
| CENTRO | `GON-04·A` | Góndola, por cara | Tomado | — | Lácteos Monteverde | `$ 240.000` | hasta el 30 abr 2027 |
| CENTRO | `GON-04·B` | Góndola, por cara | Disponible en parte | queda 40 % | Café Alto Bosque | `$ 138.000` | 60 % vendido, hasta el 31 mar 2027 |
| CENTRO | `BEB-01` | Nevera de bebidas | Tomado | — | Bebidas Zafiro | `$ 450.000` | hasta el 28 feb 2027 |
| CENTRO | `FRU-02` | Frutas y verduras | Libre | — | — | `$ 380.000` (tarifa) | — |
| PALMAS | `PUN-01` | Punta de góndola | Tomado | — | Café Alto Bosque | `$ 1.100.000` | hasta el 15 ene 2027 |
| PALMAS | `PUN-03` | Punta de góndola | Libre | — | — | `$ 1.000.000` (tarifa) | — |
| PALMAS | `CAJ-02` | Cabecera de caja | Libre | — | — | `$ 850.000` (tarifa) | — |
| PALMAS | `ISL-01` | Isla de congelados | Tomado | — | Cárnicos San Isidro | `$ 700.000` | hasta el 30 jun 2027 |
| PALMAS | `GON-11·A` | Góndola, por cara | Libre | — | — | `$ 230.000` (tarifa) | — |
| PALMAS | `BAT-01` | Batea | Libre | — | — | `$ 320.000` (tarifa) | — |

Reglas de la escena: el gris es mayoría; los códigos son cortos; las dos caras de una góndola son
dos espacios y pueden tener estados distintos; los prefijos son los del código real
(`frontend/src/utils/nomenclatura.ts`); la ficha de `PUN-02` se abre sola al cargar.

---

## 14. Lo que NO prometemos

Nada de esto existe hoy, así que no puede aparecer en un titular ni en un texto de relleno.

**Dinero y facturación**

1. **El pago en línea (Wompi) sólo se nombra con sus variables puestas** (`PLAN_PRECIO_EN_LINEA_COP` y una llave pública de producción). Sin ellas: transferencia contra cuenta de cobro.
2. **No emite facturación electrónica** ni se integra con la DIAN.
3. **No cobra ni gestiona la cobranza al proveedor.** Registra el acuerdo; cobrar lo hace el supermercado. **No registra los cobros en Siesa** (es una fase futura): el conector sólo lee.
4. **Ningún precio que no venga de `PLAN_PRECIO_COP`.** Sin la variable, la página no dice un número.

**Contratos y documentos**

5. **No genera el documento legal del contrato ni lo firma.** No hay PDF de contrato ni firma electrónica.
6. **No hay un flujo de aprobaciones.**

**Integraciones**

7. **Con el ERP, sólo dos caminos: el conector Siesa (sólo lectura) y la API con llave para otro sistema.** Ningún otro ERP por nombre (ni SAP ni ningún otro). Los dos son del plan pago y se dicen «a pedido»: el conector Siesa está apagado en producción y sin probar con datos reales. Nada con el punto de venta.
8. **La API no es pública:** se usa con una llave que genera el dueño de la cuenta.
9. **No hay aplicación nativa.** Es una página web; el enlace de montaje abre en el celular. No decir «app».
10. **No manda WhatsApp ni SMS.** Los avisos son por correo.
11. **No funciona sin internet.**

**Análisis y datos**

12. **No mide ventas, tráfico ni conversión por su cuenta.** En los contratos por % de las ventas, sin conexión las ventas se escriben a mano; con Siesa o el ERP, el corte sale **propuesto** y lo guarda una persona. Nunca «se carga solo».
13. **No hay pronósticos.** Ninguna cifra de la página dice «va a».
14. **No se publican tarifas de mercado ni comparaciones entre supermercados.**

**Equipo**

15. **Tres roles y ninguno más.** No hay permisos a la medida.
16. **El proveedor no tiene cuenta ni portal.**

**Cifras y comparaciones**

17. **Ninguna cifra de impacto de negocio**: nada de «+30 % de ingresos» ni «ahorra 10 horas al mes».
18. **Ningún cliente, ningún logo, ningún testimonio.**
19. **Ninguna comparación con un competidor por nombre.**

**Disponibilidad**

20. **No hay soporte 24/7 ni tiempos de respuesta comprometidos.** El chat de ayuda (sólo con `CHAT_DE_SERVICIO`) lo usa sólo el dueño de la cuenta y no es en tiempo real: nada de «respuesta inmediata» ni de plazos.
21. **No hay certificaciones de seguridad.**
22. **Ni la disponibilidad ni la copia de seguridad se prometen con números.**
23. **No se promete que el plan gratis dure para siempre ni cuántas sedes admite:** eso lo decide el dueño.

Lo que la versión anterior prohibía y **hoy sí existe**: editar un contrato ya guardado, el
historial de contratos por espacio, el plan gratis, el pago en línea (con sus variables), la API de
integración y el conector Siesa (los dos a pedido) y el chat de ayuda (con su variable).

**Lo que el dueño NO eligió anunciar:** el cobro por sede (`COBRO_POR_SEDE`).

---

## 15. Cómo sigue esto

- Si un texto no entra en su espacio, se pide el recorte acá: el copy tiene una sola fuente.
- Cambiar el H1 obliga a cambiar `TITULAR_E` en `backend/tests/test_landing_ataques.py` y a rehacer
  la imagen compartida (`node scripts/generar-og.mjs`).
- El chat de ayuda se anuncia sólo con `CHAT_DE_SERVICIO` encendido en el build (la misma variable
  que lo enciende en la app; `ARG` del `Dockerfile`).
- Lo que el dueño tiene que completar antes de hacer publicidad, todo por variables del build:
  **el valor del plan pago y su unidad**, **el correo de contacto**, **la razón social, el NIT y la
  ciudad**, y **el correo de protección de datos**.
