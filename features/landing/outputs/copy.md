# Portada de RECABRA — copy vigente

Fuente única del texto de la portada pública (`frontend/src/pages/Landing/`). Lo que está entre
comillas o en bloque `>` es texto final. Reescrito entero el **2026-11-23**, para el lanzamiento
comercial: la versión anterior (Fases 9 a 17) está en el historial de git, que es donde va lo que ya
no se publica.

Las páginas de contenido (`/que-es-recabra`, `/como-funciona`, la guía, el glosario, las preguntas
frecuentes y `/precios`) NO viven acá: cada una es un archivo Markdown en
`frontend/src/publico/contenido/`, que es su propia fuente. Valen para ellas las reglas del §0.

---

## 0. Voz y reglas del copy

**Voz: español neutro** (decisión del dueño, 2026-11-23, para todo lo público: la portada, las
páginas de contenido, los metadatos, los datos estructurados y `llms.txt`).

- **Impersonal o de «tú».** Se describe lo que el sistema hace («el contrato se registra sobre el
  mueble») y, cuando se le habla al lector, se le habla de tú: «toca un mueble», «empieza por una
  sede», «tu supermercado». **Nada de voseo** («dibujás», «tocá», «elegí», «vos») y nada de
  «usted» mezclado: una sola persona gramatical en todo lo público.
- **Sin regionalismos.** Fuera «plata» (es *el valor*, *el canon*, *el ingreso*), «acá» (es *aquí*
  o se evita), «recién» por *apenas*, «al toque», «sin vueltas». El texto tiene que leerse natural
  en cualquier país de Hispanoamérica.
- **Vocabulario del oficio, que no es jerga técnica.** Canon, sede, góndola, punta de góndola,
  entrepaño, mercaderista, proveedor, cuenta de cobro, planometría. Son palabras del retail
  colombiano y se explican en `/glosario`.
- **Frases cortas.** Un punto por idea.

El **interior de la aplicación** (lo que está detrás del ingreso, la pantalla de ingreso y los
correos) sigue en voseo: no se toca desde acá.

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

> Dibuja el plano de cada sede, marca qué muebles se alquilan y vende sobre el plano. Contratos, tarifas, vencimientos y montaje con foto.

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

> RECABRA es el sistema con el que un supermercado administra y vende sus espacios de exhibición: puntas de góndola, caras de góndola, entrepaños, neveras e islas. Cada sede se dibuja en un plano, se marca qué muebles se alquilan a los proveedores y cada contrato queda registrado sobre el mueble.

> Cuando esa información está repartida entre hojas de cálculo, conversaciones y la memoria de cada persona, deja de ser administrable.

**Botones:** `Crear mi cuenta` · `Ya tengo cuenta`

**Letra chica:**

> Empezar es gratis. El registro se hace con Google o con correo y toma menos de un minuto.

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

> Seis funciones, todas en operación.

> Seis tarjetas. El plano de al lado acompaña cada una: acerca el mueble del que se habla, lo repinta, lo separa en dos caras y muestra los avisos.

### 01 / 06

> El inventario como plano, no como lista de códigos

> Cada sede se dibuja tal como está distribuida: góndolas, puntas, islas, neveras, bateas y cajas. Cada mueble conserva su código y sus medidas, y el plano muestra qué está libre, qué está tomado y qué se puede vender todavía. La misma sede se recorre en 3D para mostrarle al proveedor cómo quedará su exhibición.

Pie: `Plano 2D para dibujar · vista 3D para mostrar · muebles propios con sus medidas`

Capa sobre el plano: **Una góndola son dos espacios** — `GON-04·A tomada · GON-04·B con 40 % libre. Cada cara se vende aparte.`

### 02 / 06

> El contrato se registra sobre el mueble

> Se eligen las fechas, se toca el espacio en el plano y se completa una sola ficha: qué se vende, a quién y cuándo, y cómo se cobra. Un mueble se vende entero, por entrepaños o por porcentaje de una cara, a precio fijo o como porcentaje de las ventas. Antes de guardar, el contrato se lee como una frase.

Maqueta: `Contrato · Qué se vende` · `PUN-01 · Punta de góndola — Entera` · `Precio al mes — $ 1.300.000` · `Del 1 dic 2026 al 28 feb 2027 — 3 meses` · `Total del contrato — $ 3.900.000`

> «Bebidas Zafiro contrata PUN-01 del 1 dic 2026 al 28 feb 2027 por $ 3.900.000 en total.»

Pie: `Un acuerdo puede cubrir varios espacios. Un espacio también se puede reservar hasta una fecha: si no se confirma, se libera solo.`

Capa sobre el plano: **Una sola ficha** — proveedor, valor al mes, desde, hasta, `3 meses · 1 espacio`.

### 03 / 06

> Disponibilidad por fechas y por temporada

> Al elegir las fechas —o una temporada: Amor y Amistad, Halloween, Black Friday, Navidad, regreso a clases— el plano se pinta para ese periodo: libre todo el periodo, disponible en parte o tomado. Una línea de tiempo muestra los próximos doce meses de cada espacio y desde qué fecha se libera. Un mueble que se desocupa el 20 ya se puede ofrecer hoy.

Pie: `Nueve temporadas del calendario comercial colombiano, con la ventana de venta que cada supermercado defina`

### 04 / 06

> Tarifa de referencia y desviación

> Se registra una tarifa mensual por tipo de mueble, con ajuste por sede cuando una tienda vale más. El precio de cada contrato arranca en la tarifa; si se acuerda otro valor, queda a la vista la diferencia. Los contratos por debajo de la tarifa aparecen en Pendientes para revisarlos en la próxima renovación.

Maqueta: `Precio frente a tarifa` · `−17 %` · `Tarifa de referencia — $ 1.150.000`. Capa: `−17 % frente a la tarifa`.

Pie: `Los valores los ve la administración. El trabajador de la tienda y quien monta no ven ningún valor.`

### 05 / 06

> Avisos automáticos por correo

> Al guardar un contrato, el área comercial recibe el acuerdo con su valor y el proveedor recibe la confirmación. Quien monta recibe el aviso de montaje, sin ningún valor y con el enlace para reportar, cuando el espacio ya tiene cargada la imagen de cómo debe quedar. Antes del vencimiento el sistema avisa tres veces: a 30, 15 y 6 días, o en los plazos que cada supermercado configure.

Maqueta: `Comercial — acuerdo — con valor` · `Proveedor — confirmación — del acuerdo` · `Quien monta — aviso de montaje — sin valor`

Pie: `Cuando un contrato está por vencer, Renovar abre el siguiente con el mismo proveedor, la misma marca y el mismo valor al mes.`

### 06 / 06

> Montaje confirmado con foto y verificado

> El aviso de montaje trae un enlace que abre directamente el espacio asignado, sin usuario ni contraseña y sin ningún valor: qué va, cómo debe quedar y dónde queda en el plano de la sede. «Lo monté» exige una foto. «No pude» exige el motivo. Después, la administración compara la foto con lo pedido y marca si coincide.

Maqueta del teléfono: `PUN-01` · `Punta de góndola · sede CENTRO` · `Del 1 dic 2026 al 28 feb 2027` · botones `Lo monté` y `No pude`.

> «Lo monté» exige una foto: sin foto no hay montaje reportado. Se puede probar en el ejemplo.

Aviso al probarlo: `Montaje reportado con foto · PUN-01, sede CENTRO`

Pie: `La foto queda guardada con la fecha y con el nombre de quien la reportó. Es el respaldo ante un reclamo posterior del proveedor.`

### Cierre de la sección

> Además: planogramas para las góndolas que no se alquilan, con una guía de montaje numerada; carga de contratos desde una planilla de Excel, revisada fila por fila antes de guardar; historial de contratos que se exporta a Excel; todas las sedes en la misma cuenta, y cada integrante del equipo con el permiso que le corresponde.

Conector: `02` — Tres perfiles, tres vistas distintas del mismo sistema

---

## 4. Para quién

Cejilla: `02 / PARA QUIÉN`

> Tres perfiles, tres vistas distintas del mismo sistema

**Dueño o administrador** — *Vende con los datos a la vista*

> Tiene el plano, los valores y el calendario en una sola pantalla. Registra el contrato con la tarifa de referencia a la vista, sabe qué vence en los próximos 30 días y revisa en Indicadores la ocupación y el ingreso. El dueño de la cuenta, además, invita al equipo y maneja la suscripción y los datos del supermercado.

**Trabajador de la tienda y quien monta** — *Ejecutan y reportan, sin ver valores*

> El trabajador de la tienda entra con su cuenta y ve Inicio, Indicadores y Montajes sin ningún valor. Quien monta —un mercaderista o una persona del proveedor— no necesita cuenta: abre el enlace del correo, ve qué va y dónde, y reporta con una foto o con el motivo. El servidor quita los valores antes de enviar la pantalla.

**Proveedor** — *Recibe la confirmación de lo contratado*

> Recibe por correo la confirmación de su acuerdo: qué espacio, en qué sede, con qué fechas y por qué valor. No necesita cuenta. Antes de firmar puede ver el mueble en 3D con su marca aplicada, en una vista de presentación que no muestra precios.

Rótulos de las tres maquetas: `Pantalla de la administración` · `Pantalla de quien monta` · `Correo del proveedor` · `Supermercado de ejemplo` · `Proveedor y valores de ejemplo` · `El servidor quita los valores antes de enviar la pantalla.`

### Lo que muestra Indicadores

> No son proyecciones. Son las cifras que el sistema calcula sobre los contratos cargados, para la fecha o el periodo que se elija.

| Cifra | Qué dice |
|---|---|
| Ocupación | 35 % · espacios que se alquilan y tienen contrato en el periodo |
| Ingreso mensual contratado | lo que suman al mes los contratos vigentes |
| Precio frente a tarifa | cuánto se aparta lo cobrado de la tarifa de referencia |
| Por vencer | espacios e ingreso que terminan pronto si no se renuevan |
| Montajes | lo contratado que todavía no se montó o no se verificó |

Bajo el anillo: `8 de 23 espacios con contrato en el periodo` (ejemplo).

> Un mapa de oportunidades señala los espacios con algo por resolver, y cada cifra explica de dónde sale en un diccionario dentro del propio sistema.

Conector: `03` — Cómo se empieza

---

## 5. Cómo se empieza

Cejilla: `03 / CÓMO SE EMPIEZA`

> Cómo se empieza

> Tres etapas. La primera toma un minuto; la segunda concentra el trabajo y se hace una sola vez por sede.

**1 · Crear la cuenta y el supermercado**

> El registro se hace con Google o con correo. Quien crea la cuenta queda como dueño y desde ahí invita al equipo: cada persona entra con su propio correo y con el rol que le corresponde.

Etiquetas: `dueño de la cuenta` · `administrador` · `trabajador`

**2 · Dibujar el plano de cada sede**

> Los muebles se colocan según la distribución real de la sala y se marca cuáles se alquilan y cómo: enteros, por entrepaños o por porcentaje. Cajas y columnas quedan como referencia, en gris. Se cargan las tarifas por tipo de mueble y, si los contratos vigentes ya están en una planilla, se suben en un solo paso: el sistema revisa fila por fila cuáles entran y cuáles no, antes de guardar nada.

**3 · Vender sobre el plano**

> Se eligen las fechas o la temporada, se ven los espacios disponibles y se registra el contrato sobre el mueble. Al guardar salen los avisos y el espacio cambia de estado en el plano.

Rótulos de la sala animada: `Cuenta creada · sala vacía` · `Dibujando la sala · todo en gris` · `10 espacios alquilables, pintados`

> Los datos de cada supermercado son suyos y no se mezclan con los de ningún otro.

Conector: `04` — Planes y precio

---

## 6 y 7 · Asesoría y Confianza — retiradas (Fase 16)

Siguen fuera de la portada, por decisión del dueño. `probar-landing.mjs` afirma su ausencia.

---

## 8. Planes y precio

Cejilla: `04 / PLANES`

> Planes y precio

> Se empieza gratis. El plan pago solo hace falta para registrar contratos y reservas.

**Plan gratis** — `$ 0`

> Incluye todo menos los contratos y las reservas: dibujar el plano de cada sede, crear muebles, cargar tarifas, invitar al equipo y recorrer una sede de ejemplo con contratos ya hechos.

Botón: `Empezar gratis`

**Plan pago**

El valor sale de `PLAN_PRECIO_COP` (pesos enteros) y `PLAN_PRECIO_UNIDAD` (`supermercado_mes` o `sede_mes`), las mismas variables de la app, en el build. Con
la variable: el valor completo (`$ 250.000`) y, debajo, la unidad. Sin ella:

> El valor se informa al pedir la activación

> Hace falta para registrar contratos y reservas. La activación se pide desde la propia cuenta, cuando se va a guardar el primer contrato.

> El pago es por transferencia bancaria contra cuenta de cobro. No se usa pasarela de pagos ni se piden datos de tarjeta.

Sólo si está `SITIO_CORREO_CONTACTO`:

> Para cadenas con varias sedes, el alcance se revisa en conjunto: *correo*.

**Si una cuenta de cobro se vence:**

> Primer aviso en pantalla; el servicio continúa sin cambios.

> Si la mora persiste, la cuenta pasa a solo lectura: se conserva el acceso y la consulta, pero no se registran contratos nuevos.

> Los datos no se eliminan por falta de pago. Regularizada la cuenta, la operación se reanuda donde quedó.

Enlace: `Ver el detalle de los planes` (a `/precios`).

Conector: `05` — Empieza por una sede

**Lo que depende del plan gratis (frente B):** «Empezar es gratis», la tarjeta «Plan gratis», «recorrer
una sede de ejemplo con contratos ya hechos» y «La activación se pide desde la propia cuenta». Si
el plan gratis no está desplegado, esas cuatro frases no son ciertas todavía.

---

## 9. Cierre

> Empieza por una sede

> Comienza por la sede con más espacios para vender y revisa la disponibilidad de esta temporada. Si el resultado es útil, suma las demás.

Botones: `Crear mi cuenta` · `Ya tengo cuenta`

> Registro con Google o con correo. El plano de esta página es un ejemplo; el de cada supermercado se dibuja con sus propias sedes.

### Para saber más

Cejilla: `PARA SABER MÁS`

> Guías y respuestas

| Enlace | Bajada |
|---|---|
| Qué es RECABRA | Qué resuelve y para qué supermercados sirve. |
| Cómo funciona | Del plano al contrato, al montaje con foto y a los indicadores. |
| Guía: alquilar espacios de exhibición | Puntas de góndola, caras, entrepaños, neveras, participación y temporadas. |
| Glosario | Canon, planometría, planograma, entrepaño, participación y más. |
| Preguntas frecuentes | Precio, datos, roles, proveedores y lo que el sistema no hace. |
| Planes y precio | Qué incluye el plan gratis y cuándo hace falta el plan pago. |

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

Navegación: `Funciones` · `Para quién` · `Cómo se empieza` · `Planes`. Cifras de la barra: `7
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
| El navegador no soporta la vista 3D | `Este navegador no puede mostrar la vista 3D. Dentro de RECABRA se puede abrir desde un equipo de escritorio.` |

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

`#top` · `#que-hace` · `#para-quien` · `#como-se-usa` · `#precio` · `#cierre` · `#guias` · `#video`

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

1. **No hay pasarela de pagos.** Ni tarjeta ni pagos en línea: transferencia contra cuenta de cobro.
2. **No emite facturación electrónica** ni se integra con la DIAN.
3. **No cobra ni gestiona la cobranza al proveedor.** Registra el acuerdo; cobrar lo hace el supermercado.
4. **Ningún precio que no venga de `PLAN_PRECIO_COP`.** Sin la variable, la página no dice un número.

**Contratos y documentos**

5. **No genera el documento legal del contrato ni lo firma.** No hay PDF de contrato ni firma electrónica.
6. **No hay un flujo de aprobaciones.**

**Integraciones**

7. **No se integra con ningún ERP ni con el punto de venta.** La planilla se sube a mano.
8. **No hay API pública.**
9. **No hay aplicación nativa.** Es una página web; el enlace de montaje abre en el celular. No decir «app».
10. **No manda WhatsApp ni SMS.** Los avisos son por correo.
11. **No funciona sin internet.**

**Análisis y datos**

12. **No mide ventas, tráfico ni conversión.** En los contratos por % de las ventas, las ventas se escriben a mano.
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

20. **No hay soporte 24/7 ni tiempos de respuesta comprometidos.** El canal es un correo.
21. **No hay certificaciones de seguridad.**
22. **Ni la disponibilidad ni la copia de seguridad se prometen con números.**
23. **No se promete que el plan gratis dure para siempre ni cuántas sedes admite:** eso lo decide el dueño.

Lo que la versión anterior prohibía y **hoy sí existe**: editar un contrato ya guardado, el
historial de contratos por espacio y el plan gratis.

---

## 15. Cómo sigue esto

- Si un texto no entra en su espacio, se pide el recorte acá: el copy tiene una sola fuente.
- Cambiar el H1 obliga a cambiar `TITULAR_E` en `backend/tests/test_landing_ataques.py` y a rehacer
  la imagen compartida (`node scripts/generar-og.mjs`).
- Lo que el dueño tiene que completar antes de hacer publicidad, todo por variables del build:
  **el valor del plan pago y su unidad**, **el correo de contacto**, **la razón social, el NIT y la
  ciudad**, y **el correo de protección de datos**.
