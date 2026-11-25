# Para el abogado: lo que hay que corregir en el texto de la Política para la próxima versión

Lista de trabajo para la próxima versión de la **Política de Tratamiento de Datos Personales**
(`docs/legal/politica-datos.md`, idéntica a `frontend/src/legal/politica-datos.md`). Vigente hoy:
**2026-11-v4**.

**Decisión del dueño (2026-11-22):** en esta tanda **no se cambió el texto ni la versión** de la
política. Sólo se arregló cómo se ve en la pantalla (las cursivas salían con asteriscos y los
títulos no tenían ancla, así que `/politica-datos#derechos` no llevaba a la sección 7). Todo lo que
sigue es texto que conviene cambiar cuando se publique la próxima versión; cada punto dice dónde
está, qué dice hoy, qué hace la aplicación y una redacción propuesta. Al publicarla hay que subir
`VERSION_POLITICA` (`backend/app/models/consentimiento.py`) y las dos copias del documento a la vez,
y agregar la fila del historial (§11): el aviso que pide volver a aceptar la política muestra esa
fila como «qué cambió».

## 1. Errores del texto frente a la aplicación

1. **§7.1 a), «Solo el dueño».** Dice: «Un administrador que no sea **el fundador**, un mercaderista
   o el ingreso con las claves compartidas antiguas reciben un rechazo». La aplicación deja
   descargar a **cualquier persona con el rol Dueño** del supermercado, también a quien fue
   invitada como dueña después (un supermercado puede tener varios dueños, y se recomienda tener
   dos). Propuesta: «Un administrador que no sea **dueño**, un mercaderista o el ingreso con las
   claves compartidas antiguas reciben un rechazo».

2. **§5 y §6, «cliente» donde la aplicación dice «supermercado».** La v4 cambió «su cliente» por «su
   supermercado» en §7.1 y §5.3, pero §5.2, §5.3 (a, b, c y las notas 1 a 4) y §6 siguen diciendo
   «el supermercado cliente», «cada cliente», «el detalle de un cliente», «el cliente entra en
   mora», etc. En la pantalla todo se llama «supermercado». Propuesta: «el supermercado» en todos
   los casos en que se habla de quien contrata RECABRA; «cliente» sólo si hace falta la palabra
   jurídica (p. ej. «el supermercado, cliente de RECABRA» la primera vez en §5.2).

3. **§6, fila «Invitaciones».** Dice: «Hasta que se usan o caducan (7 días); una usada queda como
   constancia de quién invitó a quién», con «Cómo se borra: —». En la aplicación **ninguna
   invitación se borra por plazo**: las vencidas, las usadas y (desde el 2026-11-22) las canceladas
   o reemplazadas quedan guardadas, con el correo del invitado, el rol, quién invitó y cuándo. El
   enlace deja de servir a los 7 días, pero la fila queda. Sólo se borran las sin usar de una
   persona que pide la supresión (§7.1 e). Dos caminos: (a) decir lo que pasa («El enlace vence a
   los 7 días; la invitación queda guardada como constancia de quién invitó a quién, con qué rol y
   si se usó, se canceló o venció») y fijar un plazo con [COMPLETAR]; o (b) pedir que el
   mantenimiento las borre pasado un plazo, como ya hace con las altas en espera.

4. **§7.1 c), el límite del reporte.** Dice «Las mismas restricciones que el export: … y un límite
   de pedidos por hora». Desde el 2026-11-22 el reporte tiene **su propio límite (30 por hora)**,
   aparte del de las descargas (3 por hora, que comparten «Descargar los datos del supermercado» y
   «Descargar mis datos»): mirar el reporte o cambiarle la ventana ya no gasta las descargas.
   Propuesta: «…sólo su propio supermercado; y un límite de pedidos por hora, propio del reporte».
   §7.1 d) («el mismo límite de descargas por hora que el export del supermercado») sigue siendo
   cierto.

5. **§7.1 a) y b): ahora dejan línea en la bitácora del supermercado.** Desde el 2026-11-22,
   «Descargar los datos del supermercado» anota en la bitácora la descarga (cuántos contratos y
   proveedores, y el correo de quien la hizo) y «Solicitar supresión» anota la solicitud (el
   número, sin el motivo). El texto de a) y b) no lo dice (d sí lo dice de «Descargar mis datos»).
   Propuesta, al final de a): «Cada descarga queda anotada en la bitácora del supermercado.»; al
   final del primer párrafo de b): «…y queda anotada, sin el motivo, en la bitácora del
   supermercado.».

6. **§2.1 «Invitaciones» y §3.1: el correo de invitación dice quién invitó.** Desde el 2026-11-22
   el correo que recibe la persona invitada dice **quién la invitó: su nombre y su correo**
   («Te invitó: Diana Prueba (diana@…)»). Es un dato de quien invita que llega a un tercero (la
   persona invitada, que todavía no aceptó nada). §2.1 dice que se guarda «quién lo invitó», pero
   no que se le comunica al invitado. Propuesta, en §2.1: «…El correo de la invitación lleva un
   enlace de un solo uso que vence a los 7 días, y le dice a la persona invitada quién la invitó
   (nombre y correo)». [VALIDAR CON ABOGADO: si hace falta mencionarlo también en §3.1, como
   finalidad de los datos de quien invita.]

7. **§2.1 «Invitaciones»: cancelar y reemplazar.** Ahora quien maneja el equipo puede **cancelar**
   una invitación pendiente, y una invitación nueva al mismo correo **reemplaza** a la anterior (el
   enlace viejo deja de servir y lo dice). Se guarda cuándo se anuló y quién (o «reemplazada»).
   Propuesta, en §2.1: «…quién lo invitó, cuándo caduca la invitación y, si se canceló o se
   reemplazó por otra, cuándo y quién la canceló».

## 2. Lo que hay que sacar cuando se completen los campos

8. **El aviso «BORRADOR PARA REVISIÓN DE ABOGADO»**, arriba de todo y otra vez al final (las dos
   citas que empiezan con `> **BORRADOR PARA REVISIÓN DE ABOGADO**`), y **la nota «Antes de
   publicarla hay que completar los campos entre corchetes y hacerla revisar por un abogado…»** del
   comienzo. Hoy la página pública los muestra tal cual a cualquier visitante. Se sacan cuando
   estén resueltos todos los **[COMPLETAR]** (hoy 32) y los **[VALIDAR CON ABOGADO]** (hoy 17).

9. **La «Nota técnica para quien mantiene el sistema»** del final de §11 (la de `VERSION_POLITICA`
   y `app/models/consentimiento.py`). Es una instrucción para programadores, no para el titular:
   conviene moverla a la documentación del sistema y que la página pública no la muestre.

10. **La frase del comienzo «Donde la ley exige una fórmula precisa, el borrador la marca para que
    el abogado la ajuste».** Deja de tener sentido cuando no quedan marcas.

## 3. Para revisar con calma (no es un error, pero conviene decidir)

11. **§5.3 nota 4 y §7.2:** la ejecución de una supresión de un tercero (personal del supermercado,
    contacto de un proveedor) por RECABRA cuando el supermercado no contesta. Ya está marcado
    [VALIDAR CON ABOGADO]; la aplicación lo permite (la consola del operador anonimiza a una persona
    en todas las bases).

12. **§7.1 b), «Solicitar supresión»:** sólo puede haber una solicitud pendiente por supermercado a
    la vez (una segunda contesta «Ya hay una solicitud de supresión pendiente…»). El texto no lo
    dice; quizá convenga, para que nadie crea que la segunda quedó registrada.

13. **Términos del servicio** (`docs/legal/borradores/terminos-servicio.md`): la aceptación sigue
    apagada hasta que el dueño ponga `TERMINOS_VIGENTES` con un texto sin marcas de borrador; la
    página `/terminos` dice que todavía no hay términos publicados. Si se publican junto con la
    próxima versión de la política, el aviso de aceptación pide las dos cosas en un solo paso.

## 4. El plan gratis (2026-11-23): lo que cambia para los Términos y para la Política

Desde el lanzamiento comercial, un supermercado que se funda por el autoservicio **nace en plan
gratis** y pasa al plan pago cuando quiere hacer contratos o reservas. **No se tocó el texto de la
política ni su versión**, ni el borrador de los términos: lo que sigue es lo que conviene escribir
cuando se publiquen. Cada punto dice qué hace hoy la aplicación.

14. **Términos §5 («Precio, cuentas de cobro y pago»): qué incluye cada plan.** Hoy el borrador
    habla de un precio pactado y no de planes. La aplicación tiene dos:
    - **Plan gratis** — dibujar el plano de las sedes y sus muebles, cargar tarifas de referencia y
      temporadas, invitar al equipo, armar planogramas y guías de montaje, y recorrer una sede de
      ejemplo. **No** deja crear, renovar, editar, confirmar ni cancelar contratos o reservas.
    - **Plan pago** — todo lo anterior más los contratos y las reservas, con sus avisos por correo.
    Propuesta: una cláusula que describa los dos planes con esas palabras y diga que el plan gratis
    no tiene costo ni plazo. [COMPLETAR: si el plan gratis tiene plazo o es indefinido.]
    [COMPLETAR: precio del plan pago y unidad —por supermercado o por sede, al mes—; la pantalla lo
    toma de la configuración (`PLAN_PRECIO_COP`, `PLAN_PRECIO_UNIDAD`) y, mientras no esté, dice que
    RECABRA escribe con el valor.]

15. **Términos: que el plan gratis puede cambiar.** Los topes del plan gratis son configurables y
    hoy valen: hasta 3 sedes (sin contar la de ejemplo), 400 muebles por sede, 10 personas en el
    equipo contando invitaciones pendientes, 20 correos por día y 100 MB de archivos. Propuesta: una
    cláusula que reserve a RECABRA cambiar lo que incluye el plan gratis y sus topes, con aviso
    previo. [COMPLETAR: con cuántos días de aviso y por qué medio.] [VALIDAR CON ABOGADO: si un
    cambio que le quita algo a quien ya usa el plan gratis necesita algo más que el aviso.]

16. **Términos: cómo se activa el plan pago.** El dueño toca «Pedir la activación» (queda el
    pedido con su correo y la fecha, y un aviso a RECABRA); paga por transferencia; RECABRA activa
    el plan desde su consola, registra la suscripción y le escribe al dueño. Los datos para
    transferir se le muestran al dueño **después** de pedir la activación. Sigue sin pasarela y sin
    datos de tarjeta. Propuesta: describirlo así en §5, y decir desde cuándo corre el primer período
    de cobro. [COMPLETAR: si el primer período corre desde la activación o desde el pago.] Si más
    adelante se conecta una pasarela (el sistema quedó preparado, no conectado), cambian este punto,
    la Política (un encargado nuevo) y la portada, que hoy dice que no se usa pasarela.

17. **Términos §6–§8: bajar de pago a gratis no es «sólo lectura».** RECABRA puede pasar un
    supermercado de pago a gratis (con motivo, que queda en un historial). En ese caso los contratos
    que ya existían **se siguen viendo y siguen corriendo** (montajes, vencimientos, avisos); lo que
    no se puede es hacer contratos nuevos ni modificar o cancelar los que hay. Es distinto de la
    escalera de cobranza (gracia, sólo lectura, suspensión), que sigue igual. [COMPLETAR: en qué
    casos RECABRA baja a gratis —falta de pago, fin del período pactado, a pedido del
    supermercado— y con qué aviso.] [VALIDAR CON ABOGADO: que no poder cancelar un contrato propio
    mientras se está en gratis no choque con §8 («los datos no se borran por falta de pago») ni con
    los derechos del titular; hay una variable (`PLAN_GRATIS_DEJA_CANCELAR`) para permitirlo.]

18. **Términos y Política: la sede de ejemplo.** Al fundarse en plan gratis, el supermercado recibe
    una sede «EJEMPLO» con muebles, seis proveedores y marcas genéricos («Galletas (ejemplo)»…),
    contratos, reservas y reportes de montaje **inventados**, y seis imágenes dibujadas (planometrías y
    fotos de montaje). **No
    lleva datos de ninguna persona real**: los proveedores no tienen correo ni teléfono y quien
    «reportó» los montajes figura como «Persona de ejemplo». No manda correos, no cuenta en lo que
    RECABRA mira de cada supermercado (§5.3 de la Política) y se borra de verdad con un botón.
    Propuesta para los Términos: una frase que diga que esos datos son ficticios, que no
    representan a ningún proveedor ni persona y que el supermercado puede borrarlos cuando quiera.
    [VALIDAR CON ABOGADO: si hace falta mencionarla en la Política o alcanza con los Términos, dado
    que no contiene datos personales.]

19. **Política §2 y §6: datos nuevos que guarda RECABRA.** (a) La **solicitud de activación**: el
    correo y el identificador de la cuenta del dueño que la pidió, la fecha, y quién de RECABRA la
    atendió y cuándo. (b) El **plan** de cada supermercado y su **historial de cambios**: de qué a
    qué, el motivo, quién lo cambió (el correo de quien opera RECABRA, o «sistema») y, si hubo pago,
    la referencia de la transferencia. (c) En la base del supermercado, la cuenta de correos que
    hizo salir en el día (un número, sin direcciones). Todo se borra cuando se borra el
    supermercado; el correo de la solicitud entra en «Descargar mis datos» y se anonimiza con la
    supresión de esa persona. Propuesta: sumar (a) y (b) a la tabla de §2 («de la relación
    comercial») y a la de plazos de §6. [COMPLETAR: plazo de conservación de las solicitudes
    atendidas o descartadas; hoy no se borran por plazo.]

20. **Política §5.3 y §7.1 c): el reporte de transparencia.** ~~El reporte que ve el dueño suma
    cinco líneas posibles~~ **Desde el 2026-11-25 el reporte del dueño ya no trae ninguna línea de
    acceso (ver el punto 33).** Las cinco líneas del plan («Vio el plan de todos los supermercados
    y sus pedidos de activación», «Vio el plan de tu supermercado y su historial», «Cambió el plan
    de tu supermercado», «Activó el plan pago de tu supermercado» y «Cerró tu pedido de activación
    sin activar el plan») se siguen guardando en el registro de RECABRA, que ve el operador.
    Ninguna lleva montos ni la referencia del pago. Si §5.3 enumera lo que RECABRA hace sobre cada
    supermercado, conviene sumar «consultar y cambiar su plan».

21. **Política §6 y Términos: las cuentas gratis sin uso se eliminan.** **Decisión del dueño
    (2026-11-23):** una cuenta del plan gratis en la que nadie entra durante 30 días **se elimina**
    (la base del supermercado y sus filas del registro: equipo, invitaciones, plan), con un aviso
    por correo a los dueños el día 15. Está programado y **apagado** (`ELIMINAR_INACTIVAS`): se
    prende cuando los Términos y §6 de la Política publicados ya lo digan. Alcanza sólo a cuentas
    en plan gratis, sin suscripción, con la cuenta al día, sin ingresos ni movimiento en 15 días y
    **sin ningún contrato propio, ni vivo ni pasado** (una cuenta que alguna vez pagó no se borra
    sola). La página pública ya lo dice (`preguntas-frecuentes.md` y `precios.md`). Propuesta para
    los Términos: una cláusula con esas condiciones, el plazo y el aviso; para §6 de la Política,
    una fila «Cuentas del plan gratis sin uso · 30 días sin ingresos, con aviso a los 15 · Se
    borran solas». [VALIDAR CON ABOGADO: que 15 días de aviso por correo alcancen para borrar los
    datos de un supermercado que no paga nada, y qué pasa con los datos personales del equipo
    (las cuentas de las personas no se borran: quedan sin ese supermercado).]

22. **Términos §15 («Aceptación»).** La aceptación versionada de los términos sigue apagada
    (`TERMINOS_VIGENTES` vacío), también para quien se funda en plan gratis: hoy acepta sólo la
    Política. Con el plan gratis abierto al público, conviene publicar los términos antes de hacer
    publicidad: son los que dicen qué incluye lo gratis y qué pasa al pagar.

## 5. El sitio público para el lanzamiento (2026-11-23)

La portada y seis páginas nuevas de contenido (`/que-es-recabra`, `/como-funciona`,
`/guia/espacios-de-exhibicion-en-supermercados`, `/glosario`, `/preguntas-frecuentes` y `/precios`)
salen ahora a buscadores y a asistentes de IA. No se tocó el texto de la política ni
`VERSION_POLITICA`. Lo que conviene que el abogado mire:

23. **Lo que la página pública afirma sobre los datos** (son promesas hechas a quien todavía no
    aceptó nada). Textos, en `frontend/src/publico/contenido/preguntas-frecuentes.md` y en la portada:
    «Los datos de cada supermercado se guardan separados de los de los demás», «El dueño de la cuenta
    puede descargar una copia de seguridad completa y los datos del supermercado, y puede solicitar su
    supresión», «un reporte de transparencia que dice qué datos toma RECABRA, para qué, y qué persona
    de RECABRA los consultó y cuándo» (**cambiado el 2026-11-25** a «…qué datos toma RECABRA,
    cómo los calcula, para qué y sus valores mes a mes», porque el reporte ya no trae los
    accesos: punto 33; lo mismo en el glosario público), «una bitácora registra durante un año quién hizo qué» y «Los
    datos no se eliminan por falta de pago». [VALIDAR CON ABOGADO: que coincidan con la política y
    con los términos, sobre todo la última frente a la retención de cuentas sin uso.]

24. **El pie legal ya no tiene que quedar con `[COMPLETAR]`.** La razón social, el NIT, la ciudad y
    el correo de protección de datos de la portada se completan con variables del despliegue
    (`SITIO_RAZON_SOCIAL`, `SITIO_NIT`, `SITIO_CIUDAD`, `SITIO_CORREO_DATOS`), sin tocar código.
    Tienen que ser los mismos datos que queden en la política.

25. **La política sigue fuera del sitemap y de `llms.txt`** mientras diga «BORRADOR PARA REVISIÓN DE
    ABOGADO» (punto 8): se puede leer y la enlaza el pie, pero no se anuncia a los buscadores.
    Cuando esté cerrada, avisar para agregarla.

26. **Rastreadores de inteligencia artificial.** `robots.txt` permite, por defecto, que los
    rastreadores que entrenan modelos lean las páginas PÚBLICAS (texto comercial, sin datos
    personales); la aplicación y la API están cerradas para todos. Se cambia con
    `ROBOTS_IA_ENTRENAMIENTO=bloquear`. [VALIDAR CON ABOGADO: si los términos deben decir algo sobre
    el uso del contenido público del sitio.]

27. **Sin analítica de terceros.** No se agregó ningún script de medición ni cookies. Si más adelante
    se quiere medir campañas con una herramienta de un tercero, eso es un tratamiento nuevo: nueva
    versión de la política, con finalidad, encargado y transferencia.

28. **El video de la portada** (cuando esté): se aloja en el propio sitio, sin reproductor de
    terceros. Si muestra pantallas de la aplicación, tienen que ser de la sede de ejemplo, sin datos
    de un supermercado ni de un proveedor real. [VALIDAR CON ABOGADO sólo si aparecen personas.]

## 6. Lanzamiento comercial · varios supermercados (2026-11-23)

Lo que se preparó para alojar muchos supermercados y que conviene mirar antes de salir a hacer
publicidad. Nada de esto cambió el texto de la política ni su versión.

29. **Cuentas sin uso: el correo de aviso y el de despedida.** Ver el punto 21 (la regla ya no
    archiva: elimina). Los dos textos están en `backend/app/services/cuentas_inactivas.py`
    (`mensaje` y `mensaje_de_eliminada`). El aviso dice desde cuándo no entra nadie, qué día se
    elimina, que «una cuenta eliminada no se puede recuperar» y que con entrar una vez se
    conserva; el de despedida confirma que se eliminó. Para definir: (a) si el aviso tiene que
    citar la cláusula de los Términos; (b) cuánto tiempo siguen los datos en las copias de
    seguridad después de eliminada la cuenta (hoy, lo que dure la copia), y si hay que decirlo.

30. **El último ingreso de cada supermercado, en la consola del operador.** La tabla de estados de
    cuenta muestra el último DÍA en que entró alguien con acceso a ese supermercado (sin decir
    quién) y cuántos días lleva sin ingresos. Es el mismo dato que la consola ya mostraba como
    «días sin acceso» (anotado en la revisión de la Fase 7); ahora también con la fecha.

31. **La IP de quien funda, para el tope por conexión.** Al fundar un supermercado, la constancia de
    aceptación de la política ya guardaba la dirección IP. Ahora ese mismo dato se usa además para
    contar cuántas cuentas nuevas fundaron desde una misma conexión en 24 horas (tope de 3) y dejar
    en lista de espera a la siguiente. No se guarda ningún dato nuevo; cambia que tiene un segundo
    uso (evitar el abuso del alta). Verificar que la finalidad «seguridad y prevención de abuso»
    de la política lo cubre.

32. **La lista de espera del alta, visible para el operador.** Quien llega con un tope alcanzado
    queda anotado (correo, nombre del supermercado y código que quería) y la operadora lo ve en la
    consola. Ya se guardaba y ya se purga a los 90 días (`RETENCION_ALTAS_EN_ESPERA_DIAS`); lo
    nuevo es que se muestra en la pantalla del operador y no sólo en un correo.

## 7. El registro de accesos es sólo de RECABRA (2026-11-25)

33. **Decisión del dueño de RECABRA (2026-11-25): el reporte de transparencia del cliente ya no
    trae los accesos del operador.** El dueño preguntó por qué cada consulta del operador «deja
    reporte en el cliente» y decidió: «déjalo con seguir guardando el registro pero sólo para mí».
    Lo que hace hoy la aplicación:
    - **Se sigue guardando** cada acceso del operador a los datos de un cliente (la bitácora de la
      plataforma: correo del operador, día y hora, acción, período y cliente), con el mismo plazo
      de conservación (§6, 25 meses).
    - **El cliente deja de verlo**: el reporte de transparencia que genera el dueño (Ajustes ›
      Cuenta › Tus datos › «Reporte de transparencia») ya no trae la lista de accesos ni su conteo.
      Conserva el catálogo de los datos que la plataforma toma de él (definición, fuente,
      finalidad), los valores mes a mes y la versión de la política.
    - **El operador sí lo ve**: en la ficha de cada cliente («Lo último que pasó») y en el reporte
      en modo operador, con el conteo por operador.

    **El texto de la política todavía no cambió.** Hoy promete lo contrario en §5.3 (primer
    párrafo, «Qué cambió…», el cierre del detalle de espacios y contratos, la excepción de los
    derechos de una persona, (c) y (d), y las dos notas [VALIDAR CON ABOGADO]), en la fila
    «Bitácora de la plataforma» de la tabla de §6 y en §7.1 c). La redacción nueva está
    preparada (abajo, párrafo por párrafo, cada uno marcado con «[VALIDAR CON ABOGADO: cambio del
    2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]»), pero **no se
    aplicó**: el documento tiene una copia que sirve la página pública
    (`frontend/src/legal/politica-datos.md`) y las pruebas exigen que las dos sean idénticas
    byte a byte; cambiar sólo una rompe esas pruebas, y la copia no estaba entre lo que se podía
    tocar en esta tanda. Hay que aplicar la redacción en las dos a la vez.

    **Lo que el abogado tiene que revisar:**
    - (a) Si el reporte **sin la lista de accesos** sigue siendo «medida adecuada de información al
      titular» (Ley 1581, art. 8 b), que es lo que la política afirma en la última nota de §5.3.
      Hasta ahora el argumento era «el cliente puede comprobar, y no solamente creer, quién miró sus
      cifras y cuándo» (§5.3 d); ese argumento desaparece. Lo que queda: el catálogo taxativo, los
      valores exactos, la finalidad declarada y el registro interno, que RECABRA podría mostrar a
      pedido (¿hay que decir que se entrega a pedido, por el canal de §8, como parte de una
      consulta?).
    - (b) Si el registro interno (correo del operador, fecha, acción, cliente) cambia de
      finalidad: antes era **información al titular**; ahora es **control interno y rendición de
      cuentas de RECABRA**. ¿Alcanza §3.5 («Bitácora y frenos de seguridad») o hay que nombrar esta
      finalidad?
    - (c) Si sacar una garantía que ya se prometía en la versión vigente (2026-11-v4) exige una
      versión nueva y volver a pedir la aceptación (§4.1, §11). La política sigue marcada como
      borrador y la aceptación de los Términos está apagada, pero la de la política **no**: el
      sistema guarda aceptaciones de la política contra la versión `2026-11-v4` (punto 34).
    - (d) La página pública (`preguntas-frecuentes.md`, `glosario.md`) y la pantalla de Ajustes
      ya no prometen «quién lo consultó» (punto 23): confirmar la redacción nueva.

34. **Versión y consentimientos guardados.** La política se le muestra a la gente desde
    `frontend/src/legal/politica-datos.md` (la página `/politica-datos` y el aviso que pide volver
    a aceptarla, que lee «qué cambió» de la fila de la versión en el historial de §11). Cada
    aceptación queda en la tabla `consentimientos` del registro (`usuario_id`, `version`, fecha,
    IP, origen: `alta`, `invitacion` o `login`), contra la constante `VERSION_POLITICA`
    (`backend/app/models/consentimiento.py`, hoy `2026-11-v4`). El alta de un supermercado no se
    hace sin aceptar, y al entrar se avisa a quien no aceptó la vigente. **Si la versión sube**, las
    filas viejas no se tocan: quien aceptó la `2026-11-v4` queda sin fila para la nueva, el aviso
    post-login se la vuelve a pedir (no bloquea) y el reporte de transparencia dice «sin
    aceptación registrada» de la versión vigente hasta que el dueño la acepte de nuevo. **No se
    subió la versión** en esta tanda (decisión que le toca al dueño, con el abogado).

35. **Lo que RECABRA lee ahora para asesorar (2026-11-25).** El dueño pidió sumar a la sesión de
    asesoría estas lecturas de la base de cada supermercado, todas de sólo lectura, anotadas en el
    registro de RECABRA y declaradas en el catálogo del reporte de transparencia (que el cliente sí ve):
    - **montaje de lo vendido**: cuántos contratos están montados, verificados, sin montar o «no se
      pudo» (con el motivo, que es una lista fija), y cuántos días tarda el montaje y la verificación;
    - **uso por rol**: por rol (dueño, administración, tienda, enlace de montaje), cuántas personas
      tienen acceso, cuántas entraron en 30 días y cuántas acciones de cada tipo anotó la bitácora
      del supermercado (sólo el rol, el tipo de acción y la fecha; nunca quién, su correo, su IP ni el
      texto de la línea);
    - **planogramas de los muebles que no se venden**: cuántas caras tienen planograma y cómo está su
      guía;
    - **renovaciones**: cuántos días antes del vencimiento se firmó la siguiente (la fecha sale de la
      línea «contrato creado» de la bitácora del supermercado) y qué de lo que vence ya está renovado;
      en el detalle, si el contrato vigente ya tiene el siguiente firmado (desde cuándo y si es del
      mismo proveedor);
    - **por qué terminaron los contratos**, en 12 meses y por causa (venció, se canceló, se borró su
      sede), con el canon; nunca el nombre del proveedor. No hay un texto libre con el motivo;
    - el detalle cuenta como **reservada** una cara con una reserva provisional de participación.

    **Redacción propuesta** para §5.3 (a), al final de la lista del detalle de espacios y contratos
    (no aplicada, por lo dicho en el punto 33):

    > - **cómo opera la tienda**, en cantidades: cuántos contratos vigentes están montados,
    >   verificados, sin montar o no se pudieron montar (con el motivo de la lista), cuántos días
    >   tarda el montaje y su verificación, cuántas caras de los muebles que no se venden tienen
    >   planograma y cómo está su guía, con cuánta anticipación se firman las renovaciones y por qué
    >   causa terminaron los contratos de los últimos doce meses (vencimiento, cancelación o sede
    >   borrada), con el canon que se fue; y, por rol, cuántas personas tienen acceso, cuántas
    >   entraron en los últimos treinta días y cuántas acciones de cada tipo registró la bitácora
    >   del supermercado —nunca quién, su correo, su dirección IP ni el texto de la línea—;
    > - si el contrato vigente de un espacio **ya tiene el siguiente firmado**, desde cuándo y si
    >   es del mismo proveedor. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la
    >   política; ver «Para el abogado», punto 35.]

    Y en §5.3 (a), «si en el **período** consultado está **ocupado o libre**», sumar «o reservado
    (por una reserva del espacio o una reserva provisional de participación)» (la reserva ya se leía
    desde el 2026-11-25 y no se había escrito). **Lo que el abogado tiene que revisar:** (a) si el
    **uso por rol** es un dato de la organización o, en un rol con UNA sola persona («1 de 1 persona
    entró», «3 acciones de contratos»), un dato de esa persona determinable (la misma pregunta que ya
    está abierta para la fecha del último acceso en §5.3); (b) si leer la fecha de las líneas de la
    bitácora del supermercado para estas cuentas entra en la finalidad declarada de la bitácora (§3.5)
    o hay que nombrarla en §3.6; (c) si estas lecturas caben en la versión vigente o piden una nueva.

### Anexo al punto 33: la redacción preparada, párrafo por párrafo


#### §5.3, primer párrafo

**Antes:**

```
RECABRA opera una consola propia (`/plataforma`) para quien administra el servicio como
negocio. Desde esa consola, el **operador de la plataforma** ve **agregados exactos** del
negocio de cada supermercado cliente, **sin umbral** mínimo de contratos, y a cambio cada
supermercado cliente puede pedir cuando quiera un **reporte de transparencia** con cada
dato que la plataforma tomó de él, cómo lo calculó, para qué, y quién del operador lo
consultó y cuándo. Las dos mitades son un solo trato y hay que leerlas juntas.
```

**Después:**

```
RECABRA opera una consola propia (`/plataforma`) para quien administra el servicio como
negocio. Desde esa consola, el **operador de la plataforma** ve **agregados exactos** del
negocio de cada supermercado cliente, **sin umbral** mínimo de contratos, y a cambio cada
supermercado cliente puede pedir cuando quiera un **reporte de transparencia** con cada
dato que la plataforma tomó de él, cómo lo calculó, para qué y sus valores mes a mes. Cada
consulta del operador queda además anotada en un **registro interno de RECABRA** (punto d).
Las dos mitades son un solo trato y hay que leerlas juntas. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3, «Qué cambió respecto de la versión anterior» (última oración)

**Antes:**

```
diferencia la celda omitida— y, en su lugar, se le da al cliente algo que sí se puede
verificar: la trazabilidad completa de lo que se tomó de él y de quién lo miró.
```

**Después:**

```
diferencia la celda omitida— y, en su lugar, se le da al cliente algo que sí se puede
verificar: la trazabilidad completa de lo que se tomó de él, y RECABRA conserva el registro
de quién lo miró. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3 (a), párrafo que cierra el detalle de espacios y contratos

**Antes:**

```
Este detalle abre **una sola base de cliente por consulta**, es de **sólo lectura** —el
operador no puede crear, modificar ni borrar nada del negocio de un cliente desde su
consola— y **queda anotado en la bitácora** con el correo del operador, el día, el cliente
y el período consultados, de modo que el propio cliente lo ve después en su reporte de
transparencia.
```

**Después:**

```
Este detalle abre **una sola base de cliente por consulta**, es de **sólo lectura** —el
operador no puede crear, modificar ni borrar nada del negocio de un cliente desde su
consola— y **queda anotado en la bitácora** con el correo del operador, el día, el cliente
y el período consultados. Esa anotación es un registro interno de RECABRA: el cliente no la
ve en su reporte de transparencia (punto d). [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3, «La única excepción: atender el derecho de una persona»

**Antes:**

```
exportar lo que hay de ella o **anonimizarla**. Es lo único que el operador puede escribir en
la base de un supermercado, y sólo para eso: queda una **constancia** (sin el correo de la
persona: una huella que no se puede leer), una línea en la **bitácora de la plataforma** con
el supermercado tocado —que el supermercado ve en su reporte de transparencia— y otra en la
**bitácora del supermercado**.
```

**Después:**

```
exportar lo que hay de ella o **anonimizarla**. Es lo único que el operador puede escribir en
la base de un supermercado, y sólo para eso: queda una **constancia** (sin el correo de la
persona: una huella que no se puede leer), una línea en la **bitácora de la plataforma** con
el supermercado tocado —registro interno de RECABRA— y otra en la **bitácora del
supermercado**, que el supermercado sí lee. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3 (c), lista de lo que contiene el reporte (el punto de los accesos)

**Antes:**

```
- los **accesos del operador** que alcanzaron a ese cliente en la ventana —incluidas las
  consultas del **detalle de espacios y contratos** de ese cliente—: por cada uno, la
  **fecha sin hora**, el **correo del operador** que consultó, la acción y el período, más
  el conteo total;
```

**Después:**

```
(se quitó el punto entero)
```

#### §5.3 (c), cómo se pide

**Antes:**

```
Se pide de dos maneras, y las dos devuelven exactamente el mismo contenido: el **dueño**
del supermercado lo genera desde su propia sesión —en Ajustes › Cuenta › Tus datos ›
«Reporte de transparencia»—, con las mismas garantías que la descarga de la sección 7: sólo
el dueño, sólo su supermercado, con
un límite de pedidos por hora—, o se lo pide al operador, que puede entregárselo en una
asesoría. El reporte es **informativo**: no borra, no corrige y no cambia ningún dato; para
eso están los derechos de la sección 7.
```

**Después:**

```
Se pide de dos maneras: el **dueño** del supermercado lo genera desde su propia sesión
—en Ajustes › Cuenta › Tus datos › «Reporte de transparencia»—, con las mismas garantías que
la descarga de la sección 7: sólo el dueño, sólo su supermercado, con un límite de pedidos
por hora—, o se lo pide al operador, que puede entregárselo en una asesoría con el mismo
catálogo, los mismos valores y la misma versión de la política. El reporte **no incluye**
la lista de los accesos del operador ni su conteo: ese registro es interno de RECABRA (punto
d). El reporte es **informativo**: no borra, no corrige y no cambia ningún dato; para eso
están los derechos de la sección 7. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3 (d), la bitácora

**Antes:**

```
**d) La bitácora.** Cada consulta del operador queda anotada —con el **correo del
operador**, el momento y el período consultado— en la **bitácora** de la plataforma: las
métricas, la tendencia histórica, la lectura de adopción, el listado de clientes, el panel
de solicitudes de supresión, el **detalle de espacios y contratos** de un cliente, el
propio reporte de transparencia y la atención de los **derechos de una persona** (exportar
o anonimizar, con el supermercado tocado). Esa bitácora es lo que
alimenta la lista de accesos del reporte: por eso el cliente puede comprobar, y no
solamente creer, quién miró sus cifras y cuándo.
```

**Después:**

```
**d) La bitácora.** Cada consulta del operador queda anotada —con el **correo del
operador**, el momento y el período consultado— en la **bitácora** de la plataforma: las
métricas, la tendencia histórica, la lectura de adopción, el listado de clientes, el panel
de solicitudes de supresión, el **detalle de espacios y contratos** de un cliente, el
propio reporte de transparencia y la atención de los **derechos de una persona** (exportar
o anonimizar, con el supermercado tocado). Esa bitácora es un **registro interno de
RECABRA**: la consulta quien opera la plataforma, por cliente y por operador, para rendir
cuentas de su propio uso y atender un reclamo, y no forma parte del reporte de
transparencia del cliente. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §5.3, nota [VALIDAR CON ABOGADO] sobre el cambio de esta versión, punto 1

**Antes:**

```
>    visible para el operador pero acompañado de la trazabilidad completa del reporte de
>    transparencia (catálogo, valores y accesos con fecha y correo del operador), es
```

**Después:**

```
>    visible para el operador pero acompañado del reporte de transparencia (catálogo y
>    valores; desde el 2026-11-25, sin los accesos del operador, que quedan en un registro
>    interno de RECABRA), es
```

#### §5.3, última nota [VALIDAR CON ABOGADO]

**Antes:**

```
> **[VALIDAR CON ABOGADO]** Confirmar que estos agregados —conteos, porcentajes, promedios
> y sumas de canon ya sin umbral, nombre comercial de un proveedor junto a un conteo de
> contratos, una fecha de último acceso sin identidad y la lectura de adopción con su
> clasificación— no constituyen, ni siquiera combinados entre sí, un dato personal en el
> sentido del artículo 3 de la Ley 1581 (vinculable a una persona natural determinada o
> determinable), y que el reporte de transparencia del punto (c) es una medida adecuada de
> información al titular en los términos del artículo 8, literal b, de esa ley.
```

**Después:**

```
> **[VALIDAR CON ABOGADO]** Confirmar que estos agregados —conteos, porcentajes, promedios
> y sumas de canon ya sin umbral, nombre comercial de un proveedor junto a un conteo de
> contratos, una fecha de último acceso sin identidad y la lectura de adopción con su
> clasificación— no constituyen, ni siquiera combinados entre sí, un dato personal en el
> sentido del artículo 3 de la Ley 1581 (vinculable a una persona natural determinada o
> determinable), y que el reporte de transparencia del punto (c) es una medida adecuada de
> información al titular en los términos del artículo 8, literal b, de esa ley **ahora que
> ya no trae la lista de los accesos del operador** (cambio del 2026-11-25: el registro se
> sigue guardando, pero sólo lo ve RECABRA). Si no lo fuera, el camino es volver a mostrar
> esa lista o informar los accesos de otra manera.
```

#### §6, fila «Bitácora de la plataforma (accesos del operador)» de la tabla de plazos

**Antes:**

```
| Bitácora de la plataforma (accesos del operador) | **25 meses**: uno más que la ventana de 24 meses del reporte de transparencia, para que el reporte esté siempre completo [COMPLETAR: confirmar plazo] | Se borra sola |
```

**Después:**

```
| Bitácora de la plataforma (accesos del operador; registro interno de RECABRA, que el cliente no ve en su reporte) | **25 meses**: uno más que la ventana de 24 meses del reporte, para que el registro que consulta el operador esté siempre completo [COMPLETAR: confirmar plazo] [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.] | Se borra sola |
```

#### §7.1 c), Reporte de transparencia

**Antes:**

```
El **dueño** del supermercado puede generar, cuando quiera, el reporte de transparencia
descrito en el punto 5.3: el catálogo de los datos que la plataforma toma de su cuenta —con
la definición, la fuente y la finalidad de cada uno—, los valores mes a mes de la ventana
que pida (hasta 24 meses), la lista de los accesos del operador que alcanzaron a su cuenta
—con la fecha, sin hora, y el correo del operador que consultó— y la versión de la política
que aceptó. Es la forma de ejercer el derecho a **ser informado** sobre la lectura agregada
que hace el operador de la plataforma.
```

**Después:**

```
El **dueño** del supermercado puede generar, cuando quiera, el reporte de transparencia
descrito en el punto 5.3: el catálogo de los datos que la plataforma toma de su cuenta —con
la definición, la fuente y la finalidad de cada uno—, los valores mes a mes de la ventana
que pida (hasta 24 meses) y la versión de la política que aceptó. Es la forma de ejercer el
derecho a **ser informado** sobre la lectura que hace el operador de la plataforma. Los
accesos del operador no van en el reporte: quedan en el registro interno de RECABRA (punto
5.3 d). [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

#### §7.1 c), restricciones (última oración)

**Antes:**

```
por hora. El reporte **no borra ni modifica nada** —es informativo—, y también se lo puede
pedir al operador, que lo entrega con idéntico contenido.
```

**Después:**

```
por hora. El reporte **no borra ni modifica nada** —es informativo—, y también se lo puede
pedir al operador, que lo entrega con el mismo catálogo, los mismos valores y la misma
versión de la política. [VALIDAR CON ABOGADO: cambio del 2026-11-25, sin versión nueva de la política; ver «Para el abogado», punto 33.]
```

