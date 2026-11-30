"""Borrar para siempre un supermercado YA archivado: su base y sus filas del
registro. Un solo camino para los dos que lo hacen: la operadora desde la
consola (`POST /plataforma/clientes/{slug}/borrar`) y las cuentas gratis sin
uso (`services/cuentas_inactivas.py`).

**Qué se va**: la base `recabra_<slug>`, la fila de `clientes`, las membresías
y las invitaciones de ese slug, su estado de cuenta, sus fundaciones, sus fotos
mensuales por cliente, su aviso de inactividad, su suscripción y su historial
de estados sin suscripción, su plan y sus solicitudes de activación, y su
conversación con servicio al cliente con sus mensajes y adjuntos, y las llaves
de su API de integración con el ERP. Las cuatro
primeras NO son limpieza: un cliente nuevo que alguna vez tome el mismo slug
heredaría miembros, invitaciones pendientes y hasta una suspensión ajena.

**Qué queda**: las cuentas de las personas (pueden estar en otros
supermercados), sus consentimientos, las solicitudes de supresión (son
constancia legal), la bitácora de la plataforma, la fila CONSOLIDADA de las
fotos mensuales —la historia de la plataforma no se reescribe— y sus cuentas de
cobro y pagos (constancia contable), atados a una suscripción que ya no existe:
el que funde el mismo slug arranca sin deuda.

La base se borra ANTES que las filas: si el `DROP` falla no se tocó nada, y si
lo que falla es el registro, el cliente sigue archivado y el borrado se puede
repetir (`DROP DATABASE IF EXISTS`).
"""
from __future__ import annotations


class NoSeBorra(Exception):
    """Por qué este cliente no se puede borrar. `codigo`: `no_existe`,
    `principal`, `activo` o `base` (el `DROP` falló)."""

    def __init__(self, codigo: str, mensaje: str):
        super().__init__(mensaje)
        self.codigo = codigo


def borrar_archivado(slug: str) -> str:
    """Borra el cliente `slug`, que tiene que estar archivado y no ser el de la
    base principal. Devuelve el slug tal como estaba en el registro."""
    from app.auth import invalidar_cache_membresia
    from app.clientes import (
        ErrorDeBaja, borrar_base, es_el_de_siempre, sesion_registro, vive_en_la_base_principal,
    )
    from app.models.identidad import Invitacion, Membresia
    from app.models.inactividad import AvisoDeInactividad
    from app.models.models import ClienteRow
    from app.models.plataforma import EstadoCliente, Fundacion, SnapshotMetricas
    from app.plataforma_estado import invalidar_cache_estado
    from app.services.cobranza import olvidar_cliente as olvidar_cliente_en_cobranza
    from app.services.chat_de_servicio import olvidar_cliente as olvidar_cliente_en_el_chat
    from app.services.integracion_erp import olvidar_cliente as olvidar_llaves_de_integracion
    from app.services.siesa import olvidar_cliente as olvidar_conexion_con_siesa
    from app.services.plan import olvidar_cliente as olvidar_cliente_en_planes

    reg = sesion_registro()
    try:
        fila = reg.query(ClienteRow).filter(ClienteRow.slug == (slug or "").strip().lower()).first()
        if fila is None:
            raise NoSeBorra("no_existe", "No existe ese cliente.")
        slug_real, db_name = fila.slug, fila.db_name
        if vive_en_la_base_principal(fila):
            raise NoSeBorra(
                "principal",
                "Este cliente vive en la base principal del sistema, la misma que guarda la lista "
                "de todos los clientes y sus usuarios: se puede archivar, pero no borrar.",
            )
        if es_el_de_siempre(fila):
            # Ya tiene su base propia (se mudó), pero sigue siendo el cliente
            # original de la instalación: no se borra con un clic de más.
            raise NoSeBorra(
                "principal",
                "Este es el supermercado original de la instalación: se puede archivar, pero no se "
                "borra desde la consola.",
            )
        if fila.activo:
            raise NoSeBorra(
                "activo",
                "Primero archívalo: un cliente activo no se borra. El archivo se puede deshacer; el borrado no.",
            )
    finally:
        reg.close()

    try:
        borrar_base(slug_real, db_name)
    except ErrorDeBaja as e:
        raise NoSeBorra("base", str(e)) from e

    reg = sesion_registro()
    try:
        fila = reg.query(ClienteRow).filter(ClienteRow.slug == slug_real).first()
        miembros = [
            m.usuario_id
            for m in reg.query(Membresia).filter(Membresia.cliente_slug == slug_real).all()
        ]
        for modelo, columna in (
            (Membresia, Membresia.cliente_slug),
            (Invitacion, Invitacion.cliente_slug),
            (Fundacion, Fundacion.cliente_slug),
            (SnapshotMetricas, SnapshotMetricas.cliente_slug),
            (EstadoCliente, EstadoCliente.slug),
            # El aviso de inactividad, si lo tenía: quien funde el mismo slug
            # no hereda una fecha de borrado ajena.
            (AvisoDeInactividad, AvisoDeInactividad.cliente_slug),
        ):
            reg.query(modelo).filter(columna == slug_real).delete(synchronize_session=False)
        # Su suscripción y su historial de estados sin suscripción (C1). Las
        # facturas y los pagos se quedan como constancia contable, colgados de
        # una suscripción cuyo id no se vuelve a usar: nadie los hereda.
        olvidar_cliente_en_cobranza(reg, slug_real)
        # Su plan, su historial de planes y sus solicitudes de activación.
        olvidar_cliente_en_planes(reg, slug_real)
        # Su conversación con servicio al cliente, sus mensajes y sus adjuntos
        # (comprobantes): datos personales y bancarios, no constancia contable.
        olvidar_cliente_en_el_chat(reg, slug_real)
        # Las llaves de la API de integración (de todas sus fundaciones): una
        # llave de un supermercado borrado no abre nada.
        olvidar_llaves_de_integracion(reg, slug_real)
        # La conexión con Siesa, con sus credenciales cifradas (conector Siesa,
        # 2026-11-30). Lo leído de Siesa vivía en la base del cliente, que ya se
        # borró arriba.
        olvidar_conexion_con_siesa(reg, slug_real)
        if fila is not None:
            reg.delete(fila)
        reg.commit()
    finally:
        reg.close()

    for usuario_id in miembros:
        invalidar_cache_membresia(usuario_id, slug_real)
    invalidar_cache_estado(slug_real)
    return slug_real
