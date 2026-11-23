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
