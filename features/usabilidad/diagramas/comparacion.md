# RECABRA actual frente a RECABRA nuevo: qué falta, qué vale la pena y cómo se integra

**Fecha:** 18 dic 2026.

**Qué se comparó:**
- **El actual:** el código de `main`. Ver `actual-inventario.md` y `actual-flujo.html`.
- **El nuevo:** el prototipo 3, ronda 9. Ver `nuevo-inventario.md` y `nuevo-flujo.html`.

**Con qué vara:**
- `nielsen-usability-heuristics` (se cita «N1» a «N10»);
- `onboarding-ux`: primera impresión, pantallas vacías, descubrir funciones y datos de ejemplo que enseñan;
- `slotting-fees-optimization`: acuerdos por desempeño, seguimiento después de vender y renovar o reasignar el espacio;
- las reglas duras de `CLAUDE.md` y `docs/ESTADO.md`: plata, privacidad entre proveedores, cobro, legal y «primero el dibujo».

Es una propuesta. **Nada de esto se programa sin el dibujo aprobado.**

---

## Resumen para el dueño (10 líneas)

1. El nuevo hace mejor lo de todos los días: vender, ver qué toca hoy, revisar fotos y hacer planogramas. Tiene menos pantallas (42 frente a 45) y casi todo se deshace.
2. Pero **el prototipo dibuja solo el trabajo diario.** No dibuja la entrada, el cobro del plan, la privacidad de los datos, los correos ni la consola de RECABRA. Hoy eso funciona y no se puede perder.
3. Del actual faltan **31 cosas**: 14 imprescindibles, 13 que conviene mantener y 4 que se pueden dejar.
4. **Imprescindibles de plata:** pagar el plan y las facturas, **anotar las ventas de los contratos por % de ventas**, **editar y cancelar un contrato**, y **darle más días a un apartado**.
5. **Imprescindibles legales y de privacidad:** aceptar la política de datos, la copia de seguridad, descargar o borrar los datos personales, la bitácora y los roles de dueño y administración.
6. **Imprescindibles de operación:**
   - que el proveedor y quien monta sigan recibiendo sus correos;
   - que los enlaces sin contraseña ya enviados sigan abriendo;
   - que quien monta pueda decir «No se pudo»;
   - repartir una cara vendida por porcentajes;
   - cargar contratos desde una planilla;
   - corregir los datos viejos que no cuadran.
7. Casi todo cabe sin pantallas nuevas: en la **ficha del contrato**, en un menú **«⋯»** en cada tarjeta del panel y en **dos pestañas más de Configuración** («Datos y seguridad» y «Conexiones»).
8. De las 4 acciones que quedaron sin botón, **3 vuelven** en el menú «⋯» de la tarjeta: «Darle 7 días más», «Ofrecérsela a otro» y «Descartar». **«Ver el armado» no necesita botón:** tocar la tarjeta lo abre.
9. **El riesgo mayor** es el contrato de varios muebles. Hoy cada contrato es un solo mueble, así que hay que cambiar la base de datos, los correos, la planilla, el cobro y la conexión con el ERP. Va primero y con su propio dibujo.
10. **Mi recomendación:** aprobar el nuevo como pantalla diaria; dibujar antes las 14 imprescindibles; mantener sin cambios la portada, el ingreso y la consola; y mandar a la app nueva las direcciones viejas.

---

## 1. Tabla de correspondencia: cada pantalla del actual, dónde vive en el nuevo

**Estado:**
- ✓ **Está:** el nuevo lo tiene.
- ◐ **A medias:** existe, pero le falta algo; se dice qué.
- ✗ **Falta:** el prototipo no lo tiene.
- ⌂ **Sin dibujar:** caja rayada en `nuevo-flujo.html`; el prototipo no lo trata.

**El número de la columna «Lo que falta» remite a la sección 2:** I = imprescindible, C = conviene, D = se puede dejar.

### 1.1 Las 45 pantallas del actual

| # | Actual | Nuevo | Estado | Lo que falta |
|---|---|---|---|---|
| 1 | Portada «La tienda explicada» | — | ⌂ | Se mantiene tal cual (I-1) |
| 2 | Ingresar / Crear una cuenta / registrar un supermercado | — | ⌂ | I-1 |
| 3 | 5 páginas de contenido | — | ⌂ | Se mantienen tal cual (I-1) |
| 4 | Precios públicos | — | ⌂ | Se mantiene tal cual (I-1) |
| 5–6 | Política de datos y Términos | — | ⌂ | I-1 |
| 7 | Montaje por enlace, sin contraseña | Tarea de quien monta (`#monta/ID`) | ◐ | Supone una cuenta; falta abrirla por enlace (I-7) |
| 8 | Guía del planograma por enlace | Tarea de quien monta: lista numerada | ◐ | Falta por enlace, imprimir y «No se pudo» (I-7, C-9) |
| 9 | Aceptar política o términos nuevos | — | ⌂ | I-1 |
| 10–11 | Cuenta suspendida y aviso de pago | — | ⌂ | I-2 |
| 12 | Vuelta del pago en línea (Wompi) | — | ⌂ | I-2 |
| 13 | Menú lateral y barra | Barra de arriba y 5 pestañas de la sede | ✓ | Cambiar de sede ahora vuelve al Inicio (aprobado). Faltan «Más» (D-1), tema oscuro (D-2) y estado de sincronización (C-12) |
| 14 | Buscador Ctrl K | Buscador Ctrl K | ✓ | Busca espacios, proveedores, contratos y planogramas, pero **no funciones** (C-13) |
| 15 | Ayuda y glosario | Ayuda: 3 pasos y glosario | ✓ | — |
| 16 | Inicio | Inicio: tus sedes | ✓ | Mejor: todas las sedes. Configuración inicial: 5 pasos frente a 6 |
| 17 | Contratos (vender) | Vender y Venta 1 a 4 | ✓ | Faltan «Cuándo se libera cada espacio» (escalera) y la línea de tiempo (C-5) |
| 17 | — editar, reenviar, cancelar | Ficha del contrato: Ver, Firmar, Renovar | ✗ | I-4 |
| 17 | — «Reservar hasta…» | «Apartar sin firmar» (7 días) | ✓ | Falta prorrogar (I-5) |
| 17 | — contrato por % de ventas: el corte | El valor «% de ventas» al vender | ◐ | Faltan anotar las ventas y cobrar (I-3) |
| 18 | Ver en 3D / Presentar | Venta 3 y visor con 3 tomas | ◐ | Faltan probar el producto del proveedor y recorrer (C-6) |
| 19 | Cargar contratos desde planilla | — | ✗ | I-10 |
| 20 | Tarifas | Configuración › Tarifas | ◐ | «Cambiar» es solo un aviso en el prototipo; tarifa por sede (I-12) |
| 20b | Temporadas | Configuración › Tarifas › Temporadas | ◐ | Editarlas (C-11) |
| 21 | Ficha del espacio | Tocar un mueble ocupado en Vender: «ocupado hasta…» | ◐ | Faltan línea de tiempo del espacio, archivos y «No coincide con la tienda» (C-4, C-8) |
| 22 | Ficha de negociación | Propuesta (rinde más que su espacio) | ✓ | Mejor: con lámina |
| 23 | Reporte de plataforma del dueño | — | ⌂ | I-6 |
| 24 | Indicadores (9 pestañas) | Panel de ventas: valor contratado, bajo la tarifa, CSV, chips | ◐ | Historial (C-4); Quién paga, Metas, Análisis, Todas las sedes (C-10, D-3) |
| 25 | Pendientes (25 clases) | «Te toca a ti» y «También» de los dos paneles | ◐ | Faltan las de datos que no cuadran (I-11) y las de % de ventas (I-3) |
| 26–28 | Montajes, registrar, verificar | Panel › Revisar el armado · app de quien monta | ✓ | Falta «No se pudo» (I-8); falta guardar sin internet (C-12) |
| 29 | Plano 2D | Diseñar el plano | ✓ | Faltan Revisar el plano, nombres propios y atajos (C-3) |
| 30 | Renumerar | — | ✗ | C-3 |
| 31 | Plano 3D y Distribuir la cara | Visor 3D (solo mostrar) | ✗ | Distribuir por marcas (I-9); recorrer (C-6) |
| 32 | Mis muebles y su asistente | Crear un mueble a medida (3 pasos, 3D en vivo) | ◐ | Editar, retirar y reactivar (C-7) |
| 33 | Banco de prueba | — | ✗ | D-4 |
| 34–35 | Caras / Planificar la cara | Planogramas, Nuevo planograma, Sugerir, Borrador | ✓ | Mejor. Faltan retirar lo publicado, permisos y destinos escritos a mano (C-9) |
| 36, 36b | Planes y precio, activar el plan, agregar sede | Configuración › Plan y cuenta (solo lectura) | ◐ | I-2 |
| 37 | Ajustes (5 secciones) | Configuración (4 pestañas) | ◐ | I-6, I-13, I-14, C-11 |
| 38 | Servicio al cliente (chat) | — | ⌂ | C-1 |
| 39 | La trabajadora: Inicio, Indicadores y Montajes sin plata | App de quien monta: Hoy, Enviadas, Avisar | ✓ | Mejor: explica el límite y deja avisar |
| — | El proveedor: correos y la reunión | Su 3D y su lámina por enlace | ◐ | Faltan sus correos (I-7) |
| 40–43 | Consola, asesoría, informe, reporte del operador | — | ⌂ | Se mantienen tal cual (I-14) |

### 1.2 Las 249 funciones a la vista, por grupo

| Grupo del actual | Funciones | Dónde en el nuevo |
|---|---|---|
| Fechas, atajos, temporadas | ~8 | ✓ Venta 1 |
| Elegir espacios en el plano | ~6 | ✓ Vender, mejor: por tipo y varios a la vez |
| Qué se vende (entera, tramos, entrepaños, %) | ~6 | ◐ Solo entera, 50 % o 30 % de la cara; faltan tramos y entrepaños (I-9) |
| Proveedor, marca, desde, hasta | ~6 | ✓ Comunes y por mueble |
| Cómo se cobra (fijo o %, total o al mes, corte) | ~7 | ◐ Total, mensual o %; falta el corte (I-3) |
| Correo y nota al proveedor | 2 | ✓ |
| Planometría o dibujo | 3 | ✓ «Subir el dibujo» |
| Guardar, reservar, editar, reenviar, cancelar | ~6 | ◐ Firmar y apartar sí; editar, reenviar, cancelar y prorrogar no (I-4, I-5) |
| Visor de venta | ~14 | ◐ Tomas y pantalla completa sí; producto, antes y después, lámina desde el 3D no (C-6) |
| Pendientes (25 clases) | ~25 | ◐ Ver I-3 e I-11 |
| Indicadores (9 pestañas) | ~35 | ◐ Ver C-4, C-10 y D-3 |
| Montajes | ~14 | ◐ Ver I-8 y C-12 |
| Plano 2D | ~30 | ✓ La mayoría; faltan C-3 y C-7 |
| 3D y Distribuir | ~25 | ✗ Ver I-9 y C-6 |
| Mis muebles | ~14 | ◐ Ver C-7 |
| Planogramas | ~20 | ✓ Mejor; ver C-9 |
| Plan y cobro | ~10 | ⌂ I-2 |
| Ajustes | ~35 | ◐ I-6, I-12, I-13, I-14, C-11 |
| Armazón: Más, fijar, tema, sincronización | ~10 | ◐ D-1, D-2, C-12 |

### 1.3 Las 34 funciones sin pantalla

| Grupo | Nuevo | Qué hacer |
|---|---|---|
| Mantenimiento diario (11) | ⌂ | **Se mantiene tal cual** en el servidor: no se ve, no cambia con el rediseño. Hay que adaptar al contrato de varios muebles los recordatorios y la limpieza de fotos (ver riesgos). |
| Correos automáticos (9) | ⌂ | Se mantienen (I-7). Cambia su texto cuando un contrato tenga varios muebles. |
| Importaciones y conciliaciones (5) | ⌂ | I-10 e I-11 |
| Integraciones: ERP, Siesa, Wompi (3) | ⌂ | El nuevo **depende** del ERP para «Sugerir el reparto», «Agregar productos» y «Rinde más». I-13 e I-2. |
| Plataforma y cumplimiento (6) | ⌂ | I-6 e I-14 |

---

## 2. Lo que falta en el nuevo

**Cómo leer las decisiones:**
- **■ Sí, mantener:** imprescindible.
- **▲ Sí, conviene.**
- **◇ Decide el dueño.**
- **○ No hace falta.**

«Dibujo» dice si hay que dibujarlo antes de programar. La regla de la casa es dibujo primero cuando cambia lo que se ve.

### Bloque 1 · Imprescindible: sin esto se rompe algo que hoy funciona o una regla dura

| ID | Qué es y quién lo usa | ¿Mantener? Por qué | Cómo integrarlo al nuevo | Dibujo |
|---|---|---|---|---|
| **I-1** | **Entrada y legal:** portada, páginas, precios, ingreso con Google o correo, invitación, **registrar un supermercado nuevo**, aceptar la política o los términos nuevos. La usan todos los clientes nuevos. | ■ Sí. Sin entrada no hay producto. La aceptación es ley (Habeas Data). onboarding-ux: la primera impresión empieza aquí. | **Se mantiene tal cual.** La portada ya tiene su diseño aprobado (2 dic). Al entrar, el administrador va a «Tus sedes», quien monta a «Hoy» y el operador a la consola. El diálogo de aceptación, con los tokens nuevos. | **Sí**, solo la hoja de ingreso y el diálogo con la piel nueva (no cambia el flujo). |
| **I-2** | **Pagar el plan y las cuentas de cobro:** activar el plan, Wompi o transferencia, agregar una sede pagada, estado de la suscripción, cuenta suspendida, pago atrasado y la vuelta del pago. La usa el dueño. | ■ Sí. Es el cobro de RECABRA. | **Configuración › Plan y cuenta** deja de ser de lectura: estado, próxima cuenta de cobro, «Pagar en línea», «Pagar por transferencia», sedes del plan y «Agregar una sede al plan». La **franja** del pago atrasado arriba de todo. **Cuenta suspendida** como pantalla entera. «Agregar sede» del Inicio abre el pago de la sede si el plan lo pide. | **Sí** |
| **I-3** | **Contratos por % de las ventas:** anotar el corte de ventas de cada mes («Ventas por cargar»), o recibirlo del ERP, y cobrar. Lo usa la administración. | ■ Sí. Es plata. slotting-fees: un acuerdo por desempeño sin medición no se puede cobrar. El nuevo deja vender por % y no dice cómo se cobra. | **Panel de ventas › Te toca a ti:** tarjeta «Anotar las ventas de noviembre» con su botón; con el ERP conectado, llega sola. **Ficha del contrato:** sección «Cortes», cada mes con ventas, % y valor. En «Valor contratado» cuenta el mínimo mensual (decisión pendiente en el README). | **Sí** |
| **I-4** | **Editar un contrato y reenviarlo; cancelar un contrato.** Lo usa la administración. | ■ Sí. Hoy funciona; sin eso un error de fechas o de precio no tiene arreglo. N3: control y salida. | **Ficha del contrato:** «Editar» abre la venta en el paso 2 con todo cargado y al final dice «Guardar y avisar al proveedor». «Cancelar el contrato» pide confirmación, se puede deshacer 10 minutos y deja el mueble libre. Con varios muebles: «Cancelar solo este mueble» o «el contrato entero». | **Sí** |
| **I-5** | **«Darle 7 días más» a un apartado** (sin botón en la ronda 9) y las **reservas que caducan.** Lo usa la administración. | ■ Sí. El apartado se suelta solo a los 7 días; si el proveedor pide 2 días más y no hay cómo dárselos, se pierde la venta. | **Menú «⋯» de la tarjeta** «Firmar contrato» en el panel: «Darle 7 días más» y «Soltarlo ya». También en la **ficha** del apartado. Con aviso y deshacer. | **Sí** (el menú «⋯», que sirve también para C-2 y C-3) |
| **I-6** | **Privacidad y datos:** copia de seguridad, descargar o pedir la supresión de los datos personales, la bitácora y el reporte de plataforma del dueño. Lo usa el dueño. | ■ Sí. Ley 1581 (Habeas Data). Hoy ya está en producción y se probó. | **Configuración ›** nueva pestaña **«Datos y seguridad»** con 4 bloques: Copia de seguridad (botón), Tus datos (descargar o pedir la supresión), Bitácora (lista con filtro) y Reporte de plataforma (enlace). **Solo el dueño la ve** (I-14). | **Sí** |
| **I-7** | **Correos y enlaces sin contraseña:** contrato nuevo y confirmación al proveedor, «tu contrato cambió», aviso de montaje con enlace firmado, guía del planograma por enlace, responsables por sede, correo de prueba y «Cortar un enlace». Lo usan el proveedor y el mercaderista, que muchas veces es del proveedor y **no tiene cuenta**. | ■ Sí. Es como el proveedor se entera de lo que compró. Hay enlaces ya enviados en circulación. | **Automático.** Venta 4 › «Qué pasa al cerrar» ya lo anuncia. La **tarea de quien monta** (`#monta/ID`) se abre **también por enlace firmado**, sin barra inferior y sin cuenta, para el mercaderista del proveedor. **Configuración › Equipo:** «Quién recibe los avisos» (comercial y montaje por sede) y «Cortar un enlace». Las direcciones viejas `?t=` y `?guia&t=` llevan a esa tarea. | **Sí**, la tarea abierta por enlace y el bloque de avisos |
| **I-8** | **«No se pudo montar», con el motivo** (no llegó el producto, falta material, el lugar está ocupado…). Lo usa quien monta. | ■ Sí. Hoy existe. Sin eso, una tarea que no se puede hacer queda colgada y administración no se entera. N9. | **Tarea de quien monta:** segundo botón **«No se pudo»**, con los motivos de hoy. En el panel la tarjeta pasa a «Te toca a ti» con «Resolver». | **Sí** |
| **I-9** | **Repartir una cara entre varias marcas** (participaciones): dónde va cada una, con piezas dibujadas, copiar zonas y confirmar. También vender por tramos o por entrepaños. Lo usa la administración. | ■ Sí. El nuevo vende «el 30 % de la cara», pero no dice **dónde** va ese 30 %. Sin eso quien monta no sabe dónde armar, y lo ocupado lo deciden los términos vivos (regla dura de `CLAUDE.md`). | **Venta 2 › Vender por partes:** además de 50 % y 30 %, «Por tramos» y «Por entrepaños». **Ficha del contrato › «Dónde va en la cara»:** el dibujo de la cara con la pieza de cada marca, «Acomodar solas» o «Dibujar a mano». En el panel, «Te toca a ti: falta ubicar a Galletas en la cara». | **Sí** (lo más delicado del bloque) |
| **I-10** | **Cargar contratos desde una planilla** (Excel o CSV), en dos pasos: revisar fila por fila y guardar avisando. Lo usa la administración al empezar. | ■ Sí. Un supermercado que ya tiene 200 contratos no los va a vender uno por uno. onboarding-ux: datos que enseñan y arranque rápido. | **Panel de ventas**, cabecera: «Cargar contratos de una planilla» junto a «Exportar CSV». **Configuración inicial:** «Registra tu primer contrato o cárgalos de una planilla». Mismo formato que el CSV que exporta (ida y vuelta). | **Sí** |
| **I-11** | **Datos que no cuadran:** contrato sin mueble en el plano, contrato que solo vive en el plano, ocupado sin contrato, participación sin término, «¿el valor viejo es al mes o el total?». La usa la administración. | ■ Sí. Son los datos de hoy que pasan al nuevo; si no se corrigen, la plata del panel no cuadra. N1: estado verdadero. | **Panel de ventas › «También»**, un grupo **«Datos por corregir (N)»**: cada uno con su botón de hoy («Pasarlo a la base», «Es al mes», «Es el total», «Ubicarlo en el plano»), con deshacer. No va en «Te toca a ti»: no es un mueble vendido. | **Sí** |
| **I-12** | **Tarifas de verdad:** cambiar la tarifa al mes por tipo, general y **por sede**. La usa la administración. | ■ Sí. La venta toma el precio de la tarifa; en el prototipo «Cambiar» es solo un aviso. | **Configuración › Tarifas:** «Cambiar» abre la fila en su lugar y agrega la columna «Esta sede» con «Igual que la general». | No: ya está dibujado; falta que funcione. |
| **I-13** | **Conexiones:** llaves de la API del ERP y conector Siesa (conectar, probar, leer, centros de operación, NIT de proveedores, productos compartidos). Lo usa el dueño o quien administra. | ■ Sí. El nuevo **depende** de las ventas y los productos del ERP (Sugerir el reparto, Agregar productos, Rinde más). | **Configuración ›** nueva pestaña **«Conexiones»**: «Tu ERP» (crear y borrar llaves), «Siesa» (los pasos de hoy) y, para Siesa, «Emparejar sedes» y «NIT de los proveedores». En «Sugerir el reparto», si no hay ventas: «Conecta tu ERP» lleva ahí. | **Sí** |
| **I-14** | **Roles y la consola de RECABRA:** dueño frente a administración (quién ve la suscripción, la copia y la supresión), quién publica planogramas, invitar de verdad, desactivar, revocar; y la consola del operador (cartera, cobros, planes, Habeas Data, chat). | ■ Sí. Privacidad y cobro. La consola es como RECABRA cobra y atiende; no la ve el supermercado. | **Configuración › Equipo:** cada persona con su papel (**Dueño · Administración · Quien monta**), «Invitar», «Desactivar», «Revocar invitación» y «Quién publica planogramas». **La consola se mantiene tal cual** por ahora, porque es de uso interno y no cambia con el rediseño. *Decide el dueño* si se rediseña después. | **Sí** para Equipo; **no** para la consola |

### Bloque 2 · Conviene

| ID | Qué es y quién lo usa | ¿Mantener? Por qué | Cómo integrarlo al nuevo | Dibujo |
|---|---|---|---|---|
| **C-1** | **Servicio al cliente (chat)** con adjuntos. Lo usan el dueño y la administración. | ▲ Sí. Es soporte en el momento, y el comprobante de pago va por ahí. | Burbuja abajo a la derecha, solo si RECABRA la enciende, como hoy, con la piel nueva. | Sí, breve |
| **C-2** | **«Ofrecérsela a otro»** cuando un mueble vence (sin botón en la ronda 9). Lo usa la administración. | ▲ Sí. slotting-fees: al vencer se renueva **o se reasigna**; sin el atajo, el espacio queda libre más días. | **Menú «⋯»** de la tarjeta «Renovar» (junto a «Renovar») y en la ficha: abre Venta 1 con ese mueble y desde el día siguiente al vencimiento. | Sí (es el mismo «⋯» de I-5) |
| **C-3** | **Descartar el aviso de quien monta** (sin botón) y **cuidar el plano:** revisar el plano (códigos repetidos, muebles encimados, pasillos angostos), ordenar los códigos (renumerar e imprimir), cómo le dicen al mueble en la tienda y los atajos (Ctrl Z, Ctrl D, R). | ▲ Sí. Sin «Descartar», «También» se llena; sin «Revisar», los códigos repetidos rompen la venta. N5. | **«×» en la línea del aviso**, en «También», con deshacer. **Diseñar el plano › «⋯»:** «Revisar el plano» y «Ordenar los códigos» (la página imprimible de hoy). En el panel del mueble: «Cómo le dicen aquí». | Sí |
| **C-4** | **Historial del espacio y de los contratos:** terminados, cancelados y reemplazados, con Excel; la línea de tiempo de cada mueble. | ▲ Sí. slotting-fees: el seguimiento después de vender («antes y durante») es el argumento para renovar más caro. Hoy el nuevo muestra solo lo terminado en el último mes. | **Panel de ventas › tabla:** chip **«Terminados»** sin límite de fecha, con CSV. Al tocar un mueble ocupado en Vender: la **ficha del espacio**, con su línea de tiempo y sus contratos. | Sí |
| **C-5** | **«Cuándo se libera cada espacio»** (la escalera aprobada tras cinco intentos) y la **línea de tiempo** de la sede («Contratar estas fechas»). | ▲ Sí. Es la forma que el dueño eligió para negociar una fecha de inicio (`docs/engram/01`). Venta 1 lo dice mueble por mueble, pero no de un vistazo. | **Venta 1**, bajo los atajos de fechas: la escalera angosta «si arrancas el … → N libres», que al tocar un escalón fija las fechas. | Sí |
| **C-6** | **El 3D de venta completo:** probar el producto del proveedor en el mueble, antes y después, recorrer la tienda, primera persona y la lámina desde el 3D. | ▲ Sí. Es la herramienta de cierre en la reunión. slotting-fees: mostrar el valor del espacio. | **Visor 3D** (Venta 3 y la tarjeta): botones «Probar su producto», «Antes y después» y «Recorrer». La primera persona, *decide el dueño*. | Sí |
| **C-7** | **Mis muebles: editar, retirar y reactivar**, y la ficha técnica (de dónde salen las medidas, el forro, las bahías de impulso). | ▲ Sí. Un mueble a medida mal medido hoy se corrige; en el nuevo no. | **Diseñar › «Tus muebles a medida»:** cada uno con «Editar» (el mismo asistente de 3 pasos) y «Retirar», y un plegado con los retirados para reactivarlos. | Sí, breve |
| **C-8** | **Archivos del espacio** (PDF, Excel, fotos) y **«No coincide con la tienda».** | ▲ Sí. Ahí viven planometrías viejas y fotos. Quien monta encuentra muebles que el plano no tiene. | **Ficha del contrato › «Archivos»**. **Avisar** (quien monta): opción «El plano no coincide con la tienda», que llega a «También». | Sí |
| **C-9** | **Planograma:** retirar el publicado, permisos («quién publica»), destinos escritos a mano (marca propia, promoción), guía imprimible y **«No se pudo»** en la guía. | ▲ Sí. Hoy existen y el dueño los pidió («o que use los predeterminados, pero a medida»). | **Planogramas › «⋯» de la cara:** «Retirar el planograma». «Agregar productos»: pestaña «Escribir a mano». «Guía numerada» descarga el PDF de verdad. Permisos en Configuración › Equipo (I-14). «No se pudo» en la tarea (I-8). | Sí |
| **C-10** | **Metas por sede** (ocupación y valor ÷ tarifa) y **«Quién paga»** (ranking de proveedores por plata). | ◇ Decide el dueño. Útil para dirección, pero no es del día a día. El ranking nunca se le muestra al proveedor. | Metas: Configuración › Ajustes, y en el Inicio «Libre 6 de 17 · meta 90 %». Quién paga: chip «Por proveedor» en la tabla del panel. | Sí, si se aprueba |
| **C-11** | **Temporadas editables, nombres de los muebles por supermercado, renombrar o eliminar una sede y papelera de sedes.** | ▲ Sí. Cada supermercado tiene sus temporadas y sus nombres; borrar una sede por error hoy tiene arreglo. | Configuración › Tarifas › Temporadas con «Cambiar». **Inicio**, menú «⋯» de cada sede: «Renombrar» y «Eliminar» (con confirmación). Configuración › Ajustes › «Sedes eliminadas» para restaurar. | Sí |
| **C-12** | **Montar sin internet** (se guarda y se manda después) y su indicador. | ▲ Sí. En la bodega de la tienda no hay señal. Hoy funciona. | Automático en la app de quien monta: «Guardada en el teléfono: se manda al volver la señal», y en «Enviadas» la marca «sin mandar». | Sí, breve |
| **C-13** | **El buscador también busca funciones** (30 acciones con sinónimos: «renovar», «excel», «habeas data»…). | ▲ Sí. Es lo que reemplaza al menú «Más» y ayuda a quien venía del actual. N6 y N7. | El buscador nuevo suma el grupo «Acciones» con los sinónimos de hoy, **incluidos los nombres viejos** («Contratos», «Indicadores», «Pendientes»). | No: mismo componente. |

### Bloque 3 · Se puede dejar

| ID | Qué es | ¿Mantener? | Por qué | Si se mantiene, dónde |
|---|---|---|---|---|
| **D-1** | Menú «Más» con fijar 3 acciones en la barra | ○ No | El buscador con acciones (C-13) y el «⋯» de cada tarjeta lo cubren. Pocos lo descubrieron (escondido, N6). | — |
| **D-2** | Tema claro u oscuro | ◇ Decide el dueño | El dueño pidió pantalla clara. El oscuro duplica el trabajo de contraste. | En el avatar, «Tema». |
| **D-3** | Indicadores › Análisis, Mapa de decisión, Todas las sedes y Diccionario | ○ No | El Inicio compara las sedes, los paneles dicen qué toca y la «i» y el glosario reemplazan al diccionario. Eran la causa de 8 pestañas y 4 columnas (auditoría, densidad 2/4). | Si se quiere un informe para dirección: un «Informe del mes» descargable desde el Inicio. |
| **D-4** | Banco de prueba de muebles | ○ No para el cliente | Es una herramienta interna de diseño 3D. | Dejarla en una dirección interna, sin enlace. |

**Las 4 acciones sin botón de la ronda 9:** «Darle 7 días más» → I-5 · «Ofrecérsela a otro» → C-2 · «Descartar» el aviso → C-3 · **«Ver el armado»** → no necesita botón: al tocar la tarjeta «Lo arma…» o «…manda otra foto», la columna «Revisar el armado» de la derecha cambia a ese mueble (hoy el nombre lleva a la ficha; propongo que el **cuerpo** de la tarjeta elija el armado y el **nombre** abra la ficha). *Dibujo: sí, breve.*

---

## 3. Lo que el nuevo tiene y el actual no

- Inicio por sedes, con miniatura, plata, vencimientos y «Te toca a ti» de cada una. Cambiar de sede es volver al Inicio.
- Vender por tipo de mueble, con el plano iluminado. Elegir varios muebles de varios tipos. Un contrato con varios muebles y varios proveedores, cada uno con lo suyo.
- Paneles en tres columnas con **una sola cuenta**, y total «Vigentes hoy» que cuadra con «contratado al mes».
- **Deshacer en todo** durante 10 minutos, y «Hecho hoy».
- Nuevo planograma por tipo, plano y cara. Minimapa. **Sugerir el reparto según ventas**, con topes y reserva.
- Propuesta y lámina para «Rinde más que su espacio».
- La vista del proveedor con su enlace: 3D y lámina, solo lo suyo.
- App de quien monta con «Avisar» y la explicación de lo que no puede ver.
- Sistema de diseño medido: 7 tamaños de letra, botones de 32, 40 y 48 px, axe en 0 y forma además de color.

---

## 4. Riesgos de pasar del actual al nuevo

### 4.1 Datos que hoy existen y el nuevo no muestra

| Dato | Dónde vive hoy | Riesgo | Qué hacer |
|---|---|---|---|
| Cortes de ventas de los contratos por % | `cobros`, API del ERP | Se cobra mal o no se cobra | I-3 |
| Participaciones dibujadas (piezas por marca en la cara) | `participaciones` | Quien monta no sabe dónde va cada marca | I-9 |
| Reservas provisionales y su caducidad | `reservas` | Un apartado caduca sin aviso | I-5 |
| Historial: terminados, cancelados, reemplazados | `spaces/historial` | Se pierde el antes y durante para renovar | C-4 |
| Archivos y planometrías viejas | `files`, `planograms` | Quedan sin dónde verse | C-8 |
| Notas, correo del proveedor, quién editó y cuándo | contrato y bitácora | No hay ficha que las muestre | I-4, I-6 |
| Metas por sede, temporadas propias, nombres de los muebles | `layout/metas`, `seasons`, ajustes | Se pierden ajustes de cada cliente | C-10, C-11 |
| Ficha técnica de muebles propios (forro, bahías, de dónde salen las medidas) | `muebles` | Al editar un mueble se pierde | C-7 |
| Partes del mueble (tramos, entrepaños, partes vendidas) | el plano (JSON del layout) | Venta 2 solo ofrece la cara entera, 50 % o 30 % | I-9 |
| Versiones viejas de planogramas y sus guías enviadas | `planogramas` | El historial del nuevo muestra versiones, pero no las guías | C-9 |

### 4.2 El contrato de varios muebles frente a `SpaceLease`

Hoy **un contrato = un espacio** (`SpaceLease`), con su proveedor, marca, fechas, precio y forma de cobro. El nuevo agrupa **N muebles en un contrato**, y cada uno puede tener sus fechas, proveedor y marca; con varios proveedores, cada uno firma su parte. Es el cambio más grande (lo dice el README aprobado). Hay que resolver:

1. **El modelo de datos.** Lo más seguro: un «contrato» nuevo que agrupa líneas, donde **cada línea es el `SpaceLease` de hoy**. Así lo que hoy cuenta por espacio sigue funcionando: ocupación, montajes, recordatorios, fotos, `fisicos_de` y `revisar_capacidad`. Los contratos viejos pasan a ser contratos de una línea, sin tocar sus datos.
2. **Varios proveedores en un contrato.** ¿Es un contrato, o uno por proveedor agrupado en una venta? Propongo **«una venta» con un contrato por proveedor**: el correo, la firma, el cobro y la privacidad siguen siendo por proveedor, y nadie ve lo de otro.
3. **La forma de cobro** común o por mueble: pendiente del dueño (README, punto 1).
4. **% de las ventas por línea**, porque las ventas del ERP son por proveedor y producto. Nunca se suman ventas de otro proveedor (regla de slotting-fees en el repo).
5. **Todo lo que hoy recibe un espacio** debe aceptar la agrupación: la planilla, el CSV, la API del ERP (`/cobros`), Siesa (`/contratos`), los correos, «Cancelar solo este mueble», los códigos `…-PC<n>` y «Valor contratado».
6. **Migración:** un guion que se pueda deshacer, primero en una base de prueba y después supermercado por supermercado.

**Hace falta dibujo** (la ficha del contrato de varios muebles, editar y cancelar por línea) y una spec técnica antes de tocar la base.

### 4.3 Enlaces de montaje y de guía ya enviados

Hay correos con enlaces `/?t=…` (montaje) y `/?guia&t=…` (guía) que el mercaderista puede abrir días después.
- Si el nuevo los quita, esos enlaces se rompen en plena tienda.
- **Qué hacer:** mantener esas direcciones y abrirlas en la **tarea nueva por enlace** (I-7), con el mismo token y la misma caducidad.
- «Cortar un enlace» sigue funcionando.
- No se cambia el formato del token hasta que caduquen todos los viejos.

### 4.4 Usuarios que ya aprendieron el actual

| Hoy dicen | En el nuevo | Ayuda |
|---|---|---|
| Contratos | Vender | Redirigir `/contratos` → `#s/X/vender` |
| Pendientes | «Te toca a ti» (en los paneles y en el Inicio) | El buscador encuentra «Pendientes» (C-13) |
| Indicadores | Panel de ventas | Redirigir `/indicadores` → panel |
| Montajes | Revisar el armado (paneles) · app de quien monta | Redirigir `/montajes` → panel |
| Plano 2D / 3D | Diseñar el plano / visor 3D | Redirigir `/plano` → Diseñar |
| Caras | Planogramas | Redirigir `/plano/caras` → Planogramas |
| Reservar | Apartar | Glosario: «Apartado (antes «reserva»)» |
| Canon | Valor al mes | Glosario |
| Planometría | Dibujo de cómo debe quedar | Glosario |
| El selector de sede arriba | Volver al Inicio | Primera vez: la tira «Para cambiar de sede, vuelve a Tus sedes» |

**Además:**
- **Los manuales v1.2** (rama `claude/vibrant-wozniak-1ny6q4`) quedan viejos y hay que rehacerlos.
- **La trabajadora** pierde Indicadores sin plata. Ganó la app de quien monta, que es lo que usa.
- onboarding-ux: la **primera entrada después del cambio** necesita una tira «Qué cambió», que se cierra, con 3 puntos y un enlace a la ayuda.

---

## 5. Orden propuesto

1. **Primero:** el dibujo del contrato de varios muebles y la spec técnica (4.2).
2. **Después, dibujar las 14 imprescindibles**, en tres tandas:
   - plata: I-2 a I-5, I-12;
   - personas y legal: I-1, I-6, I-7, I-14;
   - operación: I-8 a I-11, I-13.
3. **Al programar:** mantener las direcciones viejas (4.3, 4.4) y la tira «Qué cambió».
4. **Luego** lo que conviene (bloque 2). Del bloque 3, solo lo que el dueño elija.
