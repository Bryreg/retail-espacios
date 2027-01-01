"""La bitácora: quién hizo qué.

Dos reglas, y las dos importan más de lo que parece.

**`anotar` no hace commit.** Se agrega a la sesión que ya trae el endpoint y
viaja con su transacción, así que el registro y el cambio caen juntos o no cae
ninguno. Una bitácora que dice que se borró un contrato que en realidad no se
borró es peor que no tener bitácora: manda a buscar donde no hay nada.

**Nunca entra un secreto.** El detalle es para reconocer la línea —"Alpina ·
NAVE-PUN-01"—, no para reconstruir el dato. Una contraseña, el contenido de un
contrato o un token no se anotan: la bitácora la va a leer más gente que la
base, y es justo lo que un atacante buscaría primero.

**El email del actor, cuando hay cuenta real.** Con las cuentas individuales
de Fase 1, ``app.auth.require_auth`` deja el correo de quien pide en
``request.state.actor_email`` para los tokens que lo traen (los de
``/oauth`` — el login legado no tiene con qué). Acá se agrega al ``detalle``
si está, así "quién" deja de ser sólo un rol y pasa a ser una persona en TODA
la bitácora —incluida la de contratos, archivos y demás acciones de negocio—
sin tener que tocar esos routers uno por uno: todos ya reciben el mismo
``Request`` y ya llaman a ``anotar``.

**El rol de la línea es el de la persona, no el del token** (2026-11-20). El
dueño viaja como ``admin`` en el token (spec de la Fase 1, decisión 5) y la
bitácora lo anotaba así: «admin · 127.0.0.1». ``require_auth`` deja el rol de
la membresía en ``request.state.actor_rol_membresia`` y, si es ``owner``, la
línea dice ``owner``. Sólo cambia lo anotado: los permisos siguen leyendo el
rol del token (``require_admin``) y la membresía, como siempre.
"""
from datetime import datetime, timedelta, timezone

from fastapi import Request
from sqlalchemy.orm import Session

from app.models.models import AuditEntry
from app.red import ip_del_cliente

# Los códigos que se usan hoy. Están acá juntos a propósito: es la lista de lo
# que el sistema considera digno de recordar, y conviene poder leerla de un
# vistazo antes de agregar el siguiente.
ACCIONES = {
    "login.ok": "Ingreso",
    "login.fallo": "Intento fallido",
    "clave.cambio": "Cambio de contraseña",
    "contrato.alta": "Contrato creado",
    "enlace.revocado": "Enlace de montaje o guía cortado",
    "contrato.baja": "Contrato cancelado",
    "espacio.estado": "Estado de espacio cambiado",
    # El panel del Plano (rediseño, PR 3): la nota del contrato, de la reserva o
    # del espacio. La línea dice dónde, nunca el texto (es libre y de administración).
    "espacio.nota": "Nota del espacio cambiada",
    "archivo.alta": "Documento subido",
    "archivo.baja": "Documento borrado",
    "archivo.descarga": "Documento descargado",
    "sede.baja": "Sede borrada",
    "sede.renumerar": "Plano renumerado",
    "contrato.importado": "Contratos importados del plano",
    "contrato.barrido": "Empezar de cero: contratos y planos limpiados",
    "copia.descarga": "Copia de seguridad descargada",
    # La escribe el mantenimiento, sin usuario (sale «sistema · desconocida»):
    # las fotos de montaje y las planometrías de contratos terminados hace más
    # de 5 días sin renovación. No termina en «.baja» a propósito: es una tarea
    # esperada y la pantalla pinta de rojo lo que termina así. Ver
    # `services/fotos_vencidas.py`.
    "archivo.vencido": "Fotos y planometrías vencidas, borradas",
    # Las fichas propias de los muebles (`routers/muebles.py`). Retirar no es
    # borrar —lo colocado sigue igual—, así que no termina en «.baja».
    "ficha_mueble.alta": "Ficha de mueble creada",
    "ficha_mueble.cambio": "Ficha de mueble cambiada",
    "ficha_mueble.retiro": "Ficha de mueble retirada",
    "ficha_mueble.reactivacion": "Ficha de mueble reactivada",
    # Participaciones de cara (`routers/participaciones.py`). La cancelación de una
    # reserva termina en «.baja» como la de un contrato: la pantalla la pinta igual.
    # La cancelación de un contrato de participación sigue anotando `contrato.baja`
    # (el camino de siempre). El autoguardado del borrador no anota nada.
    "participacion.reserva": "Reserva provisional de participación creada",
    "participacion.contrato": "Contrato de participación creado",
    "participacion.confirmada": "Reserva provisional confirmada como contrato",
    "participacion.renovada": "Participación renovada",
    "participacion.editada": "Reserva provisional cambiada",
    "reserva.baja": "Reserva provisional cancelada",
    "distribucion.borrador": "Borrador de distribución guardado",
    "distribucion.confirmada": "Distribución confirmada",
    "distribucion.descartada": "Borrador de distribución descartado",
    # fase 2 · I1 · «Copiar zonas de otra cara»: las zonas llegan como borrador
    # (no se copia ningún contrato ni reserva) y hay que confirmarlas.
    "distribucion.copiada": "Zonas copiadas de otra cara (borrador)",
    # El rediseño de Vender (`docs/rediseno/vender-api.md`): la reserva de una
    # cara entera o de una parte (§8), cuya cancelación termina en «.baja» como
    # la de una reserva de participación, y los cortes de un contrato que se
    # cobra por ventas (§3).
    "reserva_espacio.alta": "Reserva de espacio creada",
    "reserva_espacio.confirmada": "Reserva de espacio confirmada como contrato",
    "reserva_espacio.baja": "Reserva de espacio cancelada",
    # El Panel de ventas (etapa 5 C): lo que no avisa y se deshace 10 minutos.
    "reserva_espacio.prorrogada": "Apartado con más días",
    "reserva_espacio.soltada": "Apartado soltado",
    "reserva_espacio.deshecha": "Cambio de un apartado, deshecho",
    "cobro.corte": "Corte de ventas cargado",
    "cobro.corte_deshecho": "Corte de ventas cargado, deshecho",
    # «Editar contrato» (Supervisar → Vender con el contrato cargado,
    # `services/editar_contrato.py`): corregido en su lugar, con el antes y el
    # después; o reemplazado por otra forma de venderlo (el viejo se cierra,
    # no se cancela). La bitácora es de administración (`routers/bitacora.py`).
    "contrato.editado": "Contrato editado",
    "contrato.reemplazado": "Contrato reemplazado por otra forma de venderlo",
}

# Las acciones que se anotaban sin título y la pantalla mostraba con la clave
# cruda («planograma.revision»): planogramas, sus destinos y sus guías, y la
# corrección de un precio sin forma. Y la verificación del montaje de un
# contrato (rediseño UX, 2026-10-26). `test_bitacora_titulos` revisa que toda
# acción que se anota tenga el suyo.
ACCIONES.update({
    "contrato.precio_corregido": "Precio de contrato corregido (al mes o total)",
    "destino.creado": "Destino de planograma creado",
    "destino.cambiado": "Destino de planograma cambiado",
    "planograma.borrador": "Borrador de planograma guardado",
    "planograma.descartado": "Borrador de planograma descartado",
    "planograma.retirado": "Planograma publicado retirado",
    "planograma.publicado": "Planograma publicado",
    "planograma.quien_publica": "Permiso para publicar planogramas cambiado",
    "planograma.revision": "Montaje de planograma revisado",
    "guia.enviada": "Guía de montaje enviada",
    "guia.aviso": "Aviso de montaje de un planograma",
    "guia.foto": "Foto de la guía de montaje",
    "montaje.verificado": "Montaje de contrato verificado",
    "ajustes.metas": "Metas de Indicadores cambiadas",
    # Rediseño, etapa 4 (B): la venta de varios muebles, firmada de una vez.
    "venta.alta": "Venta de varios muebles firmada",
    # Rediseño, etapa 5 (A): el Panel de ventas. «Recordarle» avisa y no se
    # deshace; «Subir la foto tú» y «Aprobar» se deshacen durante 10 minutos.
    "montaje.recordado": "Armado recordado a quien monta",
    "montaje.rearmado": "Armado mandado otra vez a quien monta",
    "montaje.subido": "Foto del armado subida por administración",
    "montaje.subida_deshecha": "Foto del armado subida por administración, deshecha",
    "montaje.verificacion_deshecha": "Verificación de montaje deshecha",
    # Rediseño, etapa 5 (E): el Panel de planogramas. «Recordarle» y «Volver a
    # mandarlo a armar» avisan y no se deshacen; lo demás se deshace 10 minutos.
    "planograma.recordado": "Guía recordada a quien monta",
    "planograma.rearmado": "Guía mandada otra vez a quien monta (no se pudo armar)",
    "planograma.revision_deshecha": "Revisión de montaje de planograma, deshecha",
    "planograma.producto_quitado": "Producto que el ERP ya no trae, quitado del borrador",
    "planograma.producto_quitado_deshecho": "Producto quitado del borrador, deshecho",
    "planograma.producto_dejado": "Producto que el ERP ya no trae, dejado en el planograma",
    "planograma.producto_dejado_deshecho": "Producto dejado en el planograma, deshecho",
    "planograma.retirado_sin_cara": "Planograma de una cara que ya no está, retirado",
    "planograma.retiro_deshecho": "Planograma retirado, deshecho",
    # Rediseño, etapa 5 (B): la ficha del contrato. Las dos avisan por correo:
    # no se deshacen. Cada contrato terminado anota además su `contrato.baja`.
    "venta.terminada": "Contratos de una venta terminados",
    "venta.reenviada": "Contrato reenviado al proveedor",
    # Editar el contrato entero de un proveedor (2026-12-31): reenvía, no se
    # deshace. Cada mueble anota además su `contrato.editado`.
    "venta.editada": "Contrato de una venta editado y reenviado",
    # Rediseño, etapa 5 (D): «Datos por corregir». Lo que no avisa se deshace
    # durante 10 minutos (`routers/corregir.py`).
    "contrato.importacion_deshecha": "Contrato pasado del plano a la base, deshecho",
    "espacio.estado_deshecho": "Cambio de estado de espacio, deshecho",
    "espacio.marca_borrada": "Marca «Ocupado» a mano borrada del plano",
    "participacion.termino_puesto": "% de la cara puesto a un contrato sin término",
    "participacion.termino_deshecho": "% de la cara puesto a un contrato sin término, deshecho",
    # Ronda 17: los avisos de quien monta (sin correo) y lo que hace quien
    # administra con ellos («Descartar» y «Sacarla de venta» se deshacen 10
    # minutos), y «Ahora no» de una sugerencia de reparto (también se deshace).
    "aviso_de_quien_monta.enviado": "Aviso de quien monta recibido",
    "aviso_de_quien_monta.descartado": "Aviso de quien monta descartado",
    "aviso_de_quien_monta.sacado_de_venta": "Espacio sacado de venta desde un aviso de quien monta",
    "aviso_de_quien_monta.deshecho": "Aviso de quien monta, deshecho",
    "planograma.sugerencia_pospuesta": "Sugerencia de reparto dejada para el mes que viene",
    "planograma.sugerencia_pospuesta_deshecha": "Sugerencia de reparto dejada para el mes que viene, deshecha",
})

# Auditoría P2-14 (2026-10-30): las escrituras de administración que no
# dejaban rastro. Una prueba recorre las rutas y exige `anotar` en cada una
# que modifica (`tests/test_bitacora_en_toda_escritura.py`).
ACCIONES.update({
    "usuario.invitado": "Persona invitada",
    "usuario.cambio": "Persona activada o desactivada",
    # Cambiar el rol desde Ajustes › Equipo (2026-11-20). Desde el 2026-11-21
    # las tres de Equipo dicen a quién: «luis@x: Trabajador → Administrador»,
    # «luis@x: desactivado», «luis@x: rol Trabajador» (las de antes, sin él).
    "usuario.rol": "Rol de una persona cambiado",
    "ajustes.tarifas": "Tarifas de referencia cambiadas",
    "ajustes.sedes": "Lista de sedes o nombres del catálogo cambiados",
    "ajustes.temporadas": "Temporadas cambiadas",
    "ajustes.avisos": "Configuración de avisos cambiada",
    "ajustes.contactos": "Contactos de los avisos cambiados",
    "proveedor.alta": "Proveedor creado",
    "proveedor.baja": "Proveedor borrado",
    "planometria.alta": "Planometría subida",
    "planometria.baja": "Planometría borrada",
    "plano.guardado": "Plano guardado",
    "arte.alta": "Arte del catálogo subido",
    "arte.ficha": "Ficha de un arte del catálogo cambiada",
    "arte.baja": "Arte del catálogo borrado",
    # La papelera de sedes (P2-18) y las repisas del 3D (P1-15).
    "sede.restaurada": "Sede restaurada de la papelera",
    "repisa.liberada": "Repisa del 3D liberada",
})

# Auditoría pre-lanzamiento, privacidad (P0-2, P1-14): los términos del servicio
# aceptados por la dueña, y los derechos de una persona concreta. Las dos de
# `titular.exportado`/`.suprimido` las escribe la plataforma (rol «plataforma»)
# cuando el operador atiende una solicitud; la línea dice el número de la
# constancia, nunca a quién. No terminan en «.baja»: suprimir es anonimizar.
ACCIONES.update({
    "terminos.aceptados": "Términos del servicio aceptados",
    "titular.descarga": "Una persona bajó sus datos personales",
    "titular.exportado": "La plataforma exportó los datos de una persona (derecho de acceso)",
    "titular.suprimido": "La plataforma anonimizó a una persona (derecho de supresión)",
})

# fase 2 · I5 · El renombre de una sede (`POST /layout/{sede}/renombrar`,
# `services/renombre_sede.py`): sus códigos pasan al nombre nuevo y lo vendido
# sigue vivo. No termina en «.baja» a propósito: no se pierde nada, y la
# pantalla pinta de rojo lo que termina así.
ACCIONES["sede.renombrar"] = "Sede renombrada"

# Pulido para producción (2026-11-22): cancelar una invitación pendiente desde
# Ajustes › Equipo (termina en «.baja»: se pinta como un borrado, y lo es), y
# los dos derechos del dueño que no dejaban rastro en la bitácora de su propio
# supermercado: bajar los datos y pedir la supresión.
ACCIONES.update({
    "invitacion.baja": "Invitación cancelada",
    "datos.descarga": "Datos del supermercado descargados",
    "supresion.solicitud": "Supresión de los datos del supermercado solicitada",
})

# El plan gratis (2026-11-23): el dueño pidió activar el plan pago, y la sede
# de ejemplo que se borra con un botón (termina en «.baja»: es un borrado).
ACCIONES.update({
    "plan.solicitud": "Activación del plan pedida",
    "ejemplo.baja": "Sede de ejemplo borrada",
})

# La API de integración con el ERP (2026-11-26, `routers/integracion.py`): el
# dueño genera y revoca llaves (la revocación termina en «.baja»: se pinta como
# un borrado), lo que escribe el ERP con su llave —la línea dice «Integración ·
# <nombre de la llave>»— y lo que hace una persona: volver a ofrecer un cobro
# rechazado y el NIT de un proveedor.
ACCIONES.update({
    "integracion.llave_alta": "Llave de integración generada",
    "integracion.llave_baja": "Llave de integración revocada",
    "integracion.productos": "Productos recibidos del ERP",
    "integracion.ventas": "Ventas recibidas del ERP",
    "integracion.cobro": "Cobro contestado por el ERP",
    "integracion.cobro_reofrecido": "Cobro rechazado vuelto a ofrecer al ERP",
    "proveedor.nit": "NIT de un proveedor cambiado",
    # El conector Siesa (2026-11-30, `routers/siesa.py`).
    "siesa.conectado": "Siesa conectado",
    "siesa.credenciales": "Credenciales de Siesa cambiadas",
    "siesa.desconectado": "Siesa desconectado",
    "siesa.leer_ahora": "Lectura de Siesa pedida a mano",
    "siesa.sede": "Sede emparejada con un centro de operación de Siesa",
    "siesa.compartido": "Producto compartido decidido",
})

# Lo que ya no puede pasar (2026-10-02) y por eso el filtro de la pantalla no lo
# ofrece. El título se queda en ACCIONES: las filas viejas, de hasta un año, se
# siguen leyendo con su nombre.
#
# · `login.fallo` y `clave.cambio` los escribían el ingreso y el cambio de las
#   claves compartidas, apagados desde el 2026-10-01 (sólo vuelven con el
#   interruptor de emergencia `LOGIN_LEGADO`).
# · `contrato.barrido` lo escribía «Empezar de cero», que salió de producción.
RETIRADAS = {"login.fallo", "clave.cambio", "contrato.barrido"}

# Un año. Suficiente para cualquier reclamo de un proveedor sobre un contrato
# de temporada, y corto para que la tabla no crezca sin techo en una base de
# plan gratuito.
DIAS_QUE_SE_GUARDA = 365


def plural(n: int, uno: str, varios: str) -> str:
    """«1 sede», «3 sedes»: el número con la palabra que le toca. La bitácora
    decía «1 sede(s)», «17 mueble(s)» (2026-11-22)."""
    return f"{n} {uno if n == 1 else varios}"


def anotar(
    db: Session,
    request: Request | None,
    rol: str,
    accion: str,
    *,
    entidad: str | None = None,
    entidad_id: str | int | None = None,
    detalle: str | None = None,
) -> None:
    """Agrega una línea a la bitácora. **No hace commit**: lo hace quien llama."""
    # `request.state` no tiene `actor_email` salvo que `require_auth` (o
    # `require_auth_or_query_token`) lo haya puesto — que es exactamente
    # cuándo el token trae uno. Sin eso, `getattr` con default deja `detalle`
    # intacto: ningún llamador existente cambia de comportamiento.
    estado = getattr(request, "state", None) if request is not None else None
    email_actor = getattr(estado, "actor_email", None)
    if rol == "admin" and getattr(estado, "actor_rol_membresia", None) == "owner":
        rol = "owner"
    detalle_final = f"{detalle} · {email_actor}" if (detalle and email_actor) else (detalle or email_actor)
    db.add(
        AuditEntry(
            at=datetime.now(timezone.utc),
            rol=rol or "desconocido",
            ip=ip_del_cliente(request),
            accion=accion,
            entidad=entidad,
            entidad_id=str(entidad_id) if entidad_id is not None else None,
            detalle=detalle_final,
        )
    )


def purgar(db: Session, dias: int = DIAS_QUE_SE_GUARDA) -> int:
    """Borra lo más viejo que el plazo de guarda. Devuelve cuántas líneas se fueron."""
    corte = datetime.now(timezone.utc) - timedelta(days=dias)
    borradas = db.query(AuditEntry).filter(AuditEntry.at < corte).delete(synchronize_session=False)
    db.commit()
    return borradas
