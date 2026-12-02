# Portada de RECABRA — copy vigente

Fuente única del texto de la portada pública (`frontend/src/pages/Landing/`). Lo que está entre
comillas o en bloque `>` es texto final. Desde el **2026-12-02** la portada es **«La tienda
explicada»**: el dibujo que el dueño aprobó (`opciones/F-tienda-explicada/`), que empieza por el
dolor y lo muestra sobre la tienda. Las secciones 2 a 9 de este documento son ese dibujo, palabra
por palabra. Lo anterior (la dirección E, reescrita el 2026-11-23 y pasada a «tú» el 2026-12-01)
está en el historial de git, que es donde va lo que ya no se publica.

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

El H1 es **«Todo lo que se exhibe en tu supermercado, en un solo plano.»** — el titular B, que el
dueño eligió el 2026-12-02 entre cinco: afirma (no pregunta) y cubre lo que se alquila y lo que es
de la casa. Está fijado en `backend/tests/test_landing_ataques.py::TITULAR_E`.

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

> RECABRA — Alquiler de espacios y planogramas de supermercado

**`<meta name="description">`**

> Todo lo que se exhibe en tu supermercado, en un solo plano: los espacios que alquilas a proveedores y los planogramas de las góndolas de la casa, sede por sede.

**`og:description`**

> Dibuja el plano de cada sede, alquila tus espacios a proveedores y planifica las góndolas de la casa. Contratos, vencimientos, montaje con foto y planogramas.

**`og:image:alt`**

> Plano isométrico de un supermercado de ejemplo, con los muebles pintados según estén libres, disponibles en parte o tomados.

La imagen (`public/og-recabra.png`, 1200 × 630) es una captura de la portada de este repo; se
rehace con `node scripts/generar-og.mjs` cuando cambia el titular.

---

## 2. Hero

**Línea de arriba:**

> Para supermercados · alquiler de espacios y planogramas

**Título (H1)** — afirma, no pregunta, y cubre las dos cosas: lo que se alquila y lo que es de la casa:

> Todo lo que se exhibe en tu supermercado, en un solo plano.

**Subtítulo:**

> Lo que alquilas a proveedores y lo que surtes tú: qué va en cada mueble, de quién es, a cuánto y hasta cuándo.

**La frase que da paso a la tienda:**

> Cuando eso se lleva en una hoja de cálculo y en la memoria de una persona, pasan cosas como estas:

**Los seis casos**, numerados sobre la tienda de ejemplo. Cada uno es un dolor y, debajo del rótulo
`Con RECABRA`, lo que el sistema hace con él. A lo ancho van tres a la izquierda (1, 2, 3) y tres a
la derecha (4, 5, 6), de arriba abajo; en pantallas angostas, en lista debajo del plano.

| N.º | Mueble | El dolor | Con RECABRA |
|---|---|---|---|
| 1 | GON-04·B (ámbar) | Se vendió por debajo de la tarifa y nadie lo notó. | Deja a la vista la diferencia con tu tarifa. |
| 2 | PUN-01 (rojo) | El proveedor pagó y dice que nunca se la montaron. | Guarda la foto del montaje, con fecha. |
| 3 | PUN-02 (ámbar) | Se cobra por ventas y este mes nadie hizo la cuenta. | Propone el corte con los datos de Siesa. |
| 4 | GON-01 (gris, de la casa) | Es de la casa y cada tienda la surte a su manera. | Planograma con guía de montaje numerada. |
| 5 | BEB-01 (rojo) | El contrato se venció el 30 y el proveedor sigue ahí, sin pagar. | Avisa a 30, 15 y 6 días del vencimiento. |
| 6 | EXP-02 (verde) | Lleva tres semanas vacía y nadie la ha ofrecido. | Muestra lo libre por fechas y por temporada. |

**Nota bajo la tienda:**

> La tienda del dibujo y sus casos son un ejemplo: no son de ningún cliente.

**La frase de cierre del hero:**

> Que ningún espacio de tu tienda deje de producir sin que te enteres.

**Botones:** `Crear mi cuenta` · `Ver cómo lo resuelve`

**Letra chica:**

> Empezar es gratis.

### El video (sólo si los archivos están entregados)

Antetítulo `En video` y título:

> Cómo se usa, en pocos minutos

El pie del video y su transcripción viven con el video (`frontend/src/pages/Landing/video.ts`).

---

## 3. El problema

Antetítulo `El problema`. Título:

> Lo que pasa cuando los espacios se llevan de memoria

Seis tarjetas. Cada una: el número, el título, el dolor y, bajo `Con RECABRA`, la respuesta.

### 1

> Espacios vacíos que nadie ofrece

> No hay dónde ver qué está libre ni desde cuándo. El espacio se queda sin producir.

Con RECABRA:

> Ves lo libre hoy, en diciembre o en cualquier temporada, y lo ofreces.

### 2

> Contratos que se vencen solos

> El proveedor sigue exhibiendo sin pagar, o se va sin que nadie le proponga renovar.

Con RECABRA:

> Avisos antes de vencer y «Renovar» con los mismos datos.

### 3

> Precios sin control

> Cada quien vende al valor que le parece y nadie compara con la tarifa.

Con RECABRA:

> Tarifa de referencia por tipo de mueble y la diferencia a la vista.

### 4

> Lo vendido no se comprueba

> El proveedor paga y no hay prueba de que se montó. Llega el reclamo y no hay con qué responder.

Con RECABRA:

> Foto del montaje con fecha y nombre, y tú la verificas.

### 5

> Lo de la casa, cada tienda a su manera

> Las góndolas que no se alquilan se surten según quien esté de turno. Lo que decidió la oficina no llega igual a todas las sedes.

Con RECABRA:

> Planograma por cara y guía de montaje numerada: lo que decide la oficina llega escrito a cada sede.

### 6

> Todo depende de una persona

> Si quien lleva la hoja de cálculo se enferma o se va, se va con ella lo que se vendió, a quién y hasta cuándo.

Con RECABRA:

> Cada contrato queda sobre el mueble, a la vista de quien tú decidas, con el permiso que le corresponde.

---

## 4. Servicios

Antetítulo `Servicios`. Título:

> Con qué lo resuelve

Siete tarjetas. Cada una lleva un dibujo hecho en la propia página (CSS o SVG, nunca una captura
de la app) con datos de ejemplo y el rótulo `ejemplo`. El dibujo es decorado: no dice nada que el
texto no diga.

### 01 · El plano

> Dibuja tu tienda

> Cada sede, tal como está: góndolas, puntas, islas, neveras y cajas. En 2D para dibujar y en 3D para mostrarle al proveedor.

Dibujo: la sala en `2D · para dibujar` y en `3D · para mostrar`.

### 02 · Los contratos

> Vende cada espacio

> Tocas el mueble y registras el contrato: entero, por entrepaños o por porcentaje de una cara; a precio fijo o por porcentaje de las ventas.

Dibujo: la ficha `PUN-01 · Punta de góndola` — proveedor Bebidas Zafiro, valor al mes $ 1.300.000,
fechas 1 dic 2026 → 28 feb 2027, `Total · 3 meses` $ 3.900.000.

### 03 · Los avisos

> Todos quedan avisados

> Al guardar, el área comercial y el proveedor reciben su correo. Quien monta recibe el suyo, sin ningún valor, cuando está la planometría. Y antes de vencer, tres avisos.

Dibujo: `Comercial` (el acuerdo, con valor) · `Proveedor` (la confirmación) · `Quien monta` (sin
ningún valor), y la línea `30 días` · `15 días` · `6 días` · `vence`.

### 04 · El montaje

> Que quede montado

> Quien monta abre un enlace, sin contraseña y sin ningún valor, y reporta con una foto.

Dibujo: el teléfono de quien monta — `PUN-01`, `Punta de góndola · sede CENTRO`, `Foto del
montaje`, `Lo monté` · `No pude`.

### 05 · Los planogramas

> Planifica lo que no alquilas

> Repartes la cara de las góndolas de la casa y mandas la guía de montaje numerada.

Dibujo: `GON-08 · cara A` repartida en `1 Marca propia 40 %` · `2 Aseo 35 %` · `3 Promo 25 %`,
con la regla `0` · `96 cm` · `180 cm` · `240 cm`.

### 06 · Los indicadores

> Mide lo que entra

> Ocupación, ingreso mensual contratado, precio frente a tarifa, lo que está por vencer y los montajes pendientes.

Dibujo: `Sede CENTRO · diciembre` — `Ocupación` 35 % (8 de 23 espacios con contrato), `Por vencer`
3 (contratos en los próximos 30 días), `Montajes` 2 (pendientes de verificar).

### 07 · La conexión

> Cobra por ventas con los datos de tu sistema

Marca al lado del título: `A pedido` (el conector Siesa no corre solo para nadie todavía).

> Con Siesa o con tu ERP, RECABRA te propone el corte de los contratos por porcentaje de las ventas. Tú lo revisas y lo guardas.

Dibujo: `Corte propuesto · según Siesa` — Venta bruta $ 4.200.000, − Descuentos y devoluciones
− $ 200.000, = Base $ 4.000.000, `× 5 % = a cobrar` $ 200.000.

### El chat de ayuda (sólo con `CHAT_DE_SERVICIO` encendido en el build)

Una línea bajo las siete tarjetas. Apagado, no se nombra.

> Chat de ayuda dentro de la app. Si eres el dueño de la cuenta, tienes el botón «Ayuda» dentro de RECABRA para escribirnos tus dudas sobre el servicio y mandarnos el comprobante de pago. Un archivo por mensaje: un PDF o una imagen de hasta 5 MB.

---

## 5 a 7 · Retiradas

«Para quién», «Cómo empiezas» y el bloque aparte «Conexión y ayuda» salieron de la portada el
2026-12-02, con «La tienda explicada»: no están en el dibujo aprobado. La conexión quedó como el
servicio 07. «Asesoría» y «Confianza» ya habían salido en la Fase 16. No se vuelven a pegar desde
el historial sin dibujarlas antes.

---

## 8. Planes

Antetítulo `Planes`. Título:

> Empiezas gratis. Pagas cuando vas a vender.

**Plan gratis** — `$ 0`:

> Para conocer RECABRA: dibujas el plano de cada sede, creas tus muebles, cargas tus tarifas, invitas a tu equipo y recorres una sede de ejemplo.

**Plan pago** — el valor NO se escribe en la página: sale del build (`PUBLICO`, `entorno.ts`).
Con pago en línea: el precio en línea, su unidad seguida de `, en línea`, y debajo
`O <precio> por transferencia, con descuento.`. Sin pago en línea: un solo precio y su unidad. Sin
precio configurado:

> El valor se informa al pedir la activación

Debajo del precio:

> Hace falta para registrar contratos y reservas y para guardar planogramas.

Con la integración encendida en el build, la frase termina `, e incluye la integración con el ERP
sin costo aparte.`

**Las condiciones**, en letra pequeña bajo las dos tarjetas (el mismo texto de antes):

> Pides la activación desde tu propia cuenta, cuando vas a guardar el primer contrato o planograma.

Con pago en línea:

> Pagas en línea, con tarjeta, PSE o Bancolombia, y el plan se activa al instante; o por transferencia bancaria contra cuenta de cobro, con descuento. Los datos de la tarjeta los escribes en Wompi: RECABRA no los recibe ni los guarda.

Sin pago en línea:

> Pagas por transferencia bancaria contra cuenta de cobro. No se usa pasarela de pagos y no te pedimos datos de tarjeta.

Con correo de contacto configurado:

> Si tienes una cadena con varias sedes, revisamos el alcance en conjunto: `<correo>`.

> Si una cuenta de cobro se vence:

> Primer aviso en pantalla; el servicio sigue sin cambios.

> Si la mora persiste, tu cuenta pasa a solo lectura: conservas el acceso y la consulta, pero no registras contratos nuevos.

> Tus datos no se eliminan por falta de pago. Cuando te pones al día, sigues donde quedaste.

Enlace: `Ver el detalle de los planes` → `/precios`.

---

## 9. Cierre

> Empieza por una sede

> Dibuja la sede con más espacios para alquilar y mira qué tienes libre esta temporada.

**Botones:** `Crear mi cuenta` · `Ya tengo cuenta`

---

## 10. Pie

> RECABRA · Gestión de espacios comerciales en supermercados

Columnas: **Producto** (Servicios, Cómo funciona, Planes y precio, Qué es RECABRA) · **Guías**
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

Navegación: `El problema` · `Servicios` · `Planes`, y a la derecha `Ya tengo cuenta` y `Crear mi
cuenta`. Botones del plano: `Alejar` · `Acercar` · `Centrar` · `Ver en
3D` · `Volver al plano` · `Recorrerla` · `Salir` · `Cargando…`. Tema: `Cambiar a modo claro` ·
`Cambiar a modo oscuro`. `Ir al contenido`.

Ayuda del plano, sólo al llegar con el teclado:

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

### 11.3 Estados del mueble

`Libre todo el periodo` (verde) · `Disponible en parte` (ámbar) · `Tomado` (rojo) · `Resto de la
sala` (gris). Son las palabras del plano de Contratos, dentro de la aplicación. La portada ya no
lleva leyenda a la vista (no está en el dibujo aprobado): el estado se lee en la ficha de cada
mueble, en su nombre accesible y en la tabla equivalente; el color nunca va solo.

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

`#top` · `#problema` · `#servicios` · `#precio` · `#cierre` · `#guias` (la columna «Guías» del pie)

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
| Ejemplo de ocupación | `35 %`, 8 de 23 · por vencer 3 · montajes 2 | números inventados del dibujo de «Los indicadores» |
| Ejemplo del planograma | `40 % + 35 % + 25 % = 100 %` de una cara de 240 cm (96 + 84 + 60) | números inventados del dibujo de «Los planogramas» |
| Marco legal | Ley 1581 de 2012 · Decreto 1377 de 2013 | `docs/legal/politica-datos.md` |
| Servicios | **7** · Casos del hero **6** · Dolores **6** | `Landing.tsx` (`CASOS`, `DOLORES`) |
| Lecturas de Siesa | **una vez al día** (más «Leer ahora») | `docs/operacion.md` §22 |
| Adjunto del chat | **uno por mensaje**, PDF o imagen, **hasta 5 MB** | `docs/operacion.md` §19 · política 2.8 |
| Productos compartidos | compras de los **últimos 12 meses** | `docs/integracion/conectar-siesa.md` §4 |
| Ejemplo del corte propuesto | `$ 4.200.000 − $ 200.000 = $ 4.000.000 × 5 % = $ 200.000` | números inventados; la cuenta es la de `NotaDeSiesa.tsx` |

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
