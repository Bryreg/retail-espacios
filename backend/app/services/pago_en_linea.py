"""El pago en línea con Wompi (decisión del dueño, 2026-11-25).

Además de la transferencia, la dueña o el dueño del supermercado (membresía
``owner``) puede pagar en línea —tarjeta, PSE o Bancolombia— por el Web Checkout
de Wompi. Dos precios por sede al mes: el de **lista**, en línea
(``PLAN_PRECIO_EN_LINEA_COP``), y el de **transferencia**, con descuento
(``PLAN_PRECIO_COP``, la variable de siempre). Se dice siempre «descuento por
transferencia», nunca «recargo».

── El interruptor ─────────────────────────────────────────────────────────────

Existe sólo con las CUATRO variables cargadas y bien formadas
(``configuracion()``): ``WOMPI_PUBLIC_KEY`` (``pub_test_…`` = pruebas,
``pub_prod_…`` = producción: el ambiente sale de ahí), ``WOMPI_INTEGRITY_SECRET``,
``WOMPI_EVENTS_SECRET`` y ``PLAN_PRECIO_EN_LINEA_COP`` (que además no puede ser
menor que ``PLAN_PRECIO_COP``). Si falta una, todo queda como antes: un precio,
sólo transferencia, y la ruta de eventos contesta 404. No hace falta la llave
privada de Wompi: no se le consulta nada, sólo se recibe el evento firmado.

── Dos pagos posibles ─────────────────────────────────────────────────────────

· ``activacion``: en plan gratis, sedes × precio en línea (con el descuento
  por cantidad de sedes si corresponde; con más sedes de las que se cotizan,
  no hay pago en línea). Al aprobarse: ``plan.activar_plan(origen="pasarela")``,
  la suscripción manual por el precio de lista si no tenía (lo mismo que
  registra la operadora al activar a mano), y queda PENDIENTE para la
  operadora emitir la cuenta de cobro de ese pago —se emite fuera de RECABRA—
  y registrarla en la consola, que la deja pagada con este pago.
· ``cuenta_de_cobro``: el saldo de una cuenta de cobro emitida, sin descuento.
  Al aprobarse: ``cobranza.registrar_pago`` con el medio ``en_linea`` y la
  referencia de la transacción, y se levanta gracia o sólo lectura si queda al
  día. **Nunca un «suspendido»**: eso lo decide una persona.

── El evento (lo delicado) ────────────────────────────────────────────────────

``procesar_evento``: la firma se verifica con el secreto de eventos y
comparación en tiempo constante; el cambio de estado del intento es un UPDATE
condicionado (``WHERE estado = 'pendiente'``), así que un evento repetido —o
dos a la vez— produce efectos UNA sola vez; el monto en centavos, la moneda y
el ambiente tienen que coincidir con lo guardado; sólo ``APPROVED`` hace algo;
los demás estados finales se guardan y nada más. La vuelta del navegador
(``redirect-url``) no se cree nunca: la pantalla pregunta el estado acá.

── El candado de las llaves de PRUEBA ──────────────────────────────────────────

Con una llave ``pub_test_…`` el checkout de Wompi aprueba la tarjeta de prueba
(4242…): cargada en producción, cualquiera activaría su plan sin pagar. Por eso,
con llaves de prueba, el pago en línea existe SÓLO para los códigos de cliente
de ``WOMPI_PRUEBAS_PARA`` (separados por coma); para los demás es exactamente
como apagado, y con la lista vacía no lo ve nadie (``configuracion_para``). El
evento tampoco aplica un pago de pruebas a un cliente fuera de la lista (queda
para la operadora). Con ``pub_prod_…`` la variable no tiene efecto. La página
pública se enciende sólo con ``pub_prod_…`` (``scripts/sitio/config.mjs``).

Nada de secretos, llaves ni cuerpos de eventos en el log.
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from urllib.parse import urlencode

log = logging.getLogger("recabra.pago_en_linea")

URL_CHECKOUT = "https://checkout.wompi.co/p/"
ACTOR_PASARELA = "sistema:pasarela"
MONEDA = "COP"
#: Cuántos intentos de pago puede abrir un supermercado por hora. Cada uno es
#: una fila y una visita a Wompi: más que esto es un error o un abuso.
INTENTOS_POR_HORA = 10
#: Las propiedades que la firma del evento TIENE que cubrir: sin ellas, alguien
#: que consiguiera un evento verdadero podría cambiarle el estado o el monto.
PROPIEDADES_FIRMADAS = ("transaction.id", "transaction.status", "transaction.amount_in_cents")
#: Los estados finales de una transacción y cómo se guardan.
ESTADOS_FINALES = {"APPROVED": "aprobado", "DECLINED": "rechazado", "VOIDED": "anulado", "ERROR": "error"}

NO_DISPONIBLE = "El pago en línea no está disponible."


class ErrorDePago(Exception):
    """El texto va tal cual al ``detail``."""

    status = 422


class NoDisponible(ErrorDePago):
    status = 404


class Conflicto(ErrorDePago):
    status = 409


class Demasiados(ErrorDePago):
    status = 429


# ─── La configuración ────────────────────────────────────────────────────────

def _entero(valor: str | None) -> int | None:
    crudo = (valor or "").strip().replace(".", "").replace(" ", "")
    if not crudo.isdigit():
        return None
    n = int(crudo)
    return n if n > 0 else None


def ambiente_de(llave: str) -> str | None:
    """``pub_test_…`` → ``test``; ``pub_prod_…`` → ``prod``; otra cosa, ``None``."""
    if llave.startswith("pub_test_") and len(llave) > len("pub_test_"):
        return "test"
    if llave.startswith("pub_prod_") and len(llave) > len("pub_prod_"):
        return "prod"
    return None


def _secreto(nombre: str) -> str:
    return (os.getenv(nombre) or "").strip()


def configuracion() -> dict | None:
    """``None`` si el pago en línea está apagado (falta una variable o no sirve).
    Si no, la llave pública, el ambiente y los dos precios. Nunca devuelve un
    secreto."""
    from app.services.plan import precio

    llave = (os.getenv("WOMPI_PUBLIC_KEY") or "").strip()
    ambiente = ambiente_de(llave)
    if ambiente is None or not _secreto("WOMPI_INTEGRITY_SECRET") or not _secreto("WOMPI_EVENTS_SECRET"):
        return None
    en_linea = _entero(os.getenv("PLAN_PRECIO_EN_LINEA_COP"))
    base = precio()
    if en_linea is None or base is None or en_linea < base["valor_cop"]:
        return None
    return {"llave_publica": llave, "ambiente": ambiente, "en_linea_cop": en_linea, "precio": base}


def clientes_de_prueba() -> frozenset[str]:
    """``WOMPI_PRUEBAS_PARA``: los códigos de cliente que pueden pagar en línea
    con llaves de PRUEBA. Vacía: ninguno."""
    crudo = os.getenv("WOMPI_PRUEBAS_PARA") or ""
    return frozenset(x.strip().lower() for x in crudo.split(",") if x.strip())


def permitido_para(conf: dict, slug: str | None) -> bool:
    """Con llaves de producción, todos; con las de prueba, sólo la lista."""
    if conf["ambiente"] == "prod":
        return True
    return (slug or "").strip().lower() in clientes_de_prueba()


def configuracion_para(slug: str | None) -> dict | None:
    """``configuracion()`` vista por UN cliente: ``None`` también si las llaves
    son de prueba y el cliente no está en ``WOMPI_PRUEBAS_PARA``. Es la que usa
    todo lo que ve o hace un supermercado."""
    conf = configuracion()
    if conf is None or not permitido_para(conf, slug):
        return None
    return conf


def _con_descuento_por_sedes(valor: int, precio: dict, sedes: int) -> int:
    """El precio por unidad con el descuento por cantidad de sedes, con el
    mismo redondeo que ``plan.precio``."""
    d = precio.get("descuento")
    if precio["unidad"] == "sede_mes" and d and sedes >= d["desde_sede"]:
        return round(valor * (100 - d["pct"]) / 100)
    return valor


def precios_para(conf: dict, sedes: int) -> dict | None:
    """Cuánto cuesta al mes, por cada camino, para ``sedes`` sedes. ``None`` si
    con esas sedes el valor se cotiza. Por supermercado, una unidad."""
    precio = conf["precio"]
    sedes = max(int(sedes or 0), 1)
    tope = precio.get("cotizar_mas_de_sedes")
    if precio["unidad"] == "sede_mes" and tope and sedes > tope:
        return None
    unidades = sedes if precio["unidad"] == "sede_mes" else 1
    en_linea = _con_descuento_por_sedes(conf["en_linea_cop"], precio, sedes)
    transferencia = _con_descuento_por_sedes(precio["valor_cop"], precio, sedes)
    return {
        "unidades": unidades,
        "en_linea_cop": en_linea,
        "transferencia_cop": transferencia,
        "total_en_linea_cop": en_linea * unidades,
        "total_transferencia_cop": transferencia * unidades,
    }


def para_la_pantalla(conf: dict, sedes: int) -> dict:
    """Lo que «Activar el plan» y «Planes y precio» necesitan, sólo para el
    dueño: el precio en línea por unidad, su descuento por sedes, cuánto se
    ahorra por transferencia y, para ESTE supermercado, cuántas sedes y el
    total (``None`` si se cotiza)."""
    precio = conf["precio"]
    cuerpo = {
        "valor_cop": conf["en_linea_cop"],
        "unidad": precio["unidad"],
        "ahorro_cop": conf["en_linea_cop"] - precio["valor_cop"],
        "sedes": max(int(sedes or 0), 1),
    }
    d = precio.get("descuento")
    if d:
        cuerpo["descuento"] = {
            "desde_sede": d["desde_sede"], "pct": d["pct"],
            "valor_cop": round(conf["en_linea_cop"] * (100 - d["pct"]) / 100),
        }
    p = precios_para(conf, sedes)
    cuerpo["total_cop"] = p["total_en_linea_cop"] if p else None
    return cuerpo


def sedes_que_se_cobran(db) -> int:
    """Las sedes dibujadas del supermercado, sin la de ejemplo (como el tope
    del plan gratis), y al menos una."""
    from app.models.models import LayoutSnapshot
    from app.services import sede_de_ejemplo

    ejemplo = sede_de_ejemplo.nombre(db)
    nombres = {(s or "").strip().upper() for (s,) in db.query(LayoutSnapshot.sede).all()}
    nombres.discard("")
    if ejemplo:
        nombres.discard(ejemplo)
    return max(len(nombres), 1)


# ─── Firmas ──────────────────────────────────────────────────────────────────

def firma_de_integridad(referencia: str, monto_centavos: int, moneda: str = MONEDA) -> str:
    """SHA-256 de ``<referencia><monto en centavos><moneda><secreto de
    integridad>``, en hexadecimal (docs.wompi.co, Widget & Checkout Web)."""
    cadena = f"{referencia}{monto_centavos}{moneda}{_secreto('WOMPI_INTEGRITY_SECRET')}"
    return hashlib.sha256(cadena.encode("utf-8")).hexdigest()


def _valor_en(data: dict, camino: str):
    actual = data
    for parte in camino.split("."):
        if not isinstance(actual, dict) or parte not in actual:
            return None
        actual = actual[parte]
    return actual


def checksum_esperado(evento: dict) -> str | None:
    """SHA-256 de los valores de ``signature.properties`` (en ese orden, leídos
    de ``data``), más ``timestamp``, más el secreto de eventos (docs.wompi.co,
    Eventos). ``None`` si el evento no trae con qué calcularlo."""
    firma = evento.get("signature")
    if not isinstance(firma, dict):
        return None
    propiedades = firma.get("properties")
    data = evento.get("data")
    timestamp = evento.get("timestamp")
    if not isinstance(propiedades, list) or not propiedades or not isinstance(data, dict):
        return None
    if timestamp is None or isinstance(timestamp, (dict, list, bool)):
        return None
    partes = []
    for p in propiedades:
        if not isinstance(p, str):
            return None
        valor = _valor_en(data, p)
        if valor is None or isinstance(valor, (dict, list)):
            return None
        partes.append(str(valor).lower() if isinstance(valor, bool) else str(valor))
    cadena = "".join(partes) + str(timestamp) + _secreto("WOMPI_EVENTS_SECRET")
    return hashlib.sha256(cadena.encode("utf-8")).hexdigest()


def firma_valida(evento: dict, cabecera: str | None = None) -> bool:
    """El checksum del cuerpo (y el de ``X-Event-Checksum`` si vino) contra el
    calculado, en tiempo constante. Exige que la firma cubra el id, el estado y
    el monto de la transacción."""
    firma = evento.get("signature") if isinstance(evento, dict) else None
    if not isinstance(firma, dict) or not isinstance(firma.get("checksum"), str):
        return False
    propiedades = firma.get("properties")
    if not isinstance(propiedades, list) or not all(p in propiedades for p in PROPIEDADES_FIRMADAS):
        return False
    esperado = checksum_esperado(evento)
    if esperado is None:
        return False
    recibido = firma["checksum"].strip().lower()
    if not hmac.compare_digest(esperado.encode(), recibido.encode()):
        return False
    if cabecera is not None and cabecera.strip():
        return hmac.compare_digest(esperado.encode(), cabecera.strip().lower().encode())
    return True


# ─── Abrir un intento ────────────────────────────────────────────────────────

def _referencia_nueva() -> str:
    """Impredecible y única: 24 caracteres hexadecimales al azar."""
    return "RCB-" + secrets.token_hex(12).upper()


def _frenar(reg, slug: str) -> None:
    from app.models.cobro import PagoEnLinea

    desde = datetime.now(timezone.utc) - timedelta(hours=1)
    n = reg.query(PagoEnLinea.id).filter(PagoEnLinea.cliente_slug == slug, PagoEnLinea.creado_en >= desde).count()
    if n >= INTENTOS_POR_HORA:
        raise Demasiados("Ya se abrieron varios pagos en la última hora. Espera un rato y vuelve a intentar.")


def url_de_checkout(conf: dict, referencia: str, monto_cop: int) -> str:
    from app.services.mailer import app_base_url

    centavos = monto_cop * 100
    vuelta = f"{app_base_url()}/pago-en-linea?" + urlencode({"ref": referencia})
    return URL_CHECKOUT + "?" + urlencode({
        "public-key": conf["llave_publica"],
        "currency": MONEDA,
        "amount-in-cents": str(centavos),
        "reference": referencia,
        "signature:integrity": firma_de_integridad(referencia, centavos),
        "redirect-url": vuelta,
    })


def _crear(reg, conf: dict, **campos) -> dict:
    from app.models.cobro import PagoEnLinea

    referencia = _referencia_nueva()
    fila = PagoEnLinea(referencia=referencia, moneda=MONEDA, ambiente=conf["ambiente"], estado="pendiente",
                       creado_en=datetime.now(timezone.utc), **campos)
    reg.add(fila)
    reg.commit()
    return {
        "referencia": referencia,
        "monto_cop": fila.monto_cop,
        "url": url_de_checkout(conf, referencia, fila.monto_cop),
    }


def iniciar_activacion(slug: str, usuario_id: int | None, sedes: int) -> dict:
    """«Pagar en línea» desde «Activar el plan». Sólo en plan gratis."""
    from app.clientes import sesion_registro
    from app.models.models import ClienteRow
    from app.plan import PLAN_GRATIS, plan_de

    conf = configuracion_para(slug)
    if conf is None:
        raise NoDisponible(NO_DISPONIBLE)
    if plan_de(slug) != PLAN_GRATIS:
        raise Conflicto("El plan de este supermercado ya está activo.")
    precios = precios_para(conf, sedes)
    if precios is None:
        raise Conflicto("Con esa cantidad de sedes el valor se cotiza: pide la activación y RECABRA te escribe.")
    reg = sesion_registro()
    try:
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if cliente is None:
            raise NoDisponible(NO_DISPONIBLE)
        _frenar(reg, slug)
        return _crear(
            reg, conf, cliente_slug=slug, cliente_creado=cliente.creado, concepto="activacion",
            sedes=precios["unidades"], valor_por_sede_cop=precios["en_linea_cop"],
            monto_cop=precios["total_en_linea_cop"], usuario_id=usuario_id,
        )
    finally:
        reg.close()


def iniciar_pago_de_factura(slug: str, usuario_id: int | None, factura_id: int) -> dict:
    """«Pagar en línea» desde Suscripción › «Cómo pagar»: el saldo de una cuenta
    de cobro emitida de la suscripción de HOY de este supermercado."""
    from app.clientes import sesion_registro
    from app.models.cobro import FacturaCobro, PagoCobro, Suscripcion
    from app.models.models import ClienteRow
    from app.services.cobranza import lo_que_se_paga

    conf = configuracion_para(slug)
    if conf is None:
        raise NoDisponible(NO_DISPONIBLE)
    reg = sesion_registro()
    try:
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
        factura = reg.query(FacturaCobro).filter(FacturaCobro.id == factura_id).first()
        # Una cuenta de cobro de otro supermercado (o de una suscripción vieja
        # del mismo código) no existe para éste: el mismo 404.
        if sus is None or factura is None or factura.suscripcion_id != sus.id:
            raise NoDisponible("No hay una cuenta de cobro con ese número.")
        if factura.estado != "emitida":
            raise Conflicto("Esa cuenta de cobro no tiene nada que pagar.")
        pagos = reg.query(PagoCobro).filter(PagoCobro.factura_id == factura.id).all()
        monto = lo_que_se_paga(factura, pagos)["en_linea_cop"]
        if monto is None:
            raise Conflicto(
                "Esta cuenta de cobro lleva retenciones: se paga por transferencia, con el certificado."
            )
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        _frenar(reg, slug)
        return _crear(
            reg, conf, cliente_slug=slug, cliente_creado=cliente.creado if cliente else None,
            concepto="cuenta_de_cobro", factura_id=factura.id, monto_cop=monto, usuario_id=usuario_id,
        )
    finally:
        reg.close()


def estado_para_la_duena(slug: str, referencia: str) -> dict:
    """La pantalla de vuelta: en qué quedó el intento. Sólo los de ESTE
    supermercado (y de esta fundación del código)."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea
    from app.models.models import ClienteRow

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.referencia == (referencia or "").strip()).first()
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if fila is None or cliente is None or fila.cliente_slug != slug or not _misma_fundacion(fila, cliente):
            raise NoDisponible("No hay un pago con esa referencia.")
        return {
            "referencia": fila.referencia,
            "concepto": fila.concepto,
            "estado": fila.estado,
            "monto_cop": fila.monto_cop,
            # Lo que la pantalla puede decir sin mentir: el plan quedó activo, o
            # el pago quedó registrado contra la cuenta de cobro.
            "aplicado": fila.resultado in ("plan_activado", "pago_registrado", "sede_agregada"),
            **_sede_del_pago(fila),
        }
    finally:
        reg.close()


def _sede_del_pago(fila) -> dict:
    """La sede que se agregó con este pago (cobro por sede), si la hay."""
    if fila.concepto not in ("sede", "activacion"):
        return {}
    from app.services import cobro_por_sede

    sol = cobro_por_sede.solicitud_del_pago(fila.referencia)
    return {"sede": sol.nombre_sede} if sol is not None else {}


def _como_utc(instante):
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def _misma_fundacion(fila, cliente) -> bool:
    if fila.cliente_creado is None or cliente.creado is None:
        return fila.cliente_creado is None and cliente.creado is None
    return abs((_como_utc(fila.cliente_creado) - _como_utc(cliente.creado)).total_seconds()) < 1


# ─── El evento de Wompi ──────────────────────────────────────────────────────

def _bitacora(accion: str, slug: str) -> None:
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma
    from app.plataforma_metricas import periodo_actual

    try:
        reg = sesion_registro()
        try:
            reg.add(BitacoraPlataforma(email=ACTOR_PASARELA, accion=accion, periodo=f"{slug}:{periodo_actual()}",
                                       en=datetime.now(timezone.utc)))
            reg.commit()
        finally:
            reg.close()
    except Exception:  # noqa: BLE001 — la constancia no tumba el pago
        log.exception("No se pudo anotar %s en la bitácora", accion)


def _pasar(reg, fila_id: int, de: str, **cambios) -> bool:
    """El cambio de estado de un intento, atómico: sólo si sigue en ``de``.
    Devuelve si lo cambió ESTE llamado (un evento repetido o dos a la vez:
    sólo uno gana)."""
    from sqlalchemy import update
    from sqlalchemy.exc import IntegrityError

    from app.models.cobro import PagoEnLinea

    try:
        hecho = reg.execute(
            update(PagoEnLinea).where(PagoEnLinea.id == fila_id, PagoEnLinea.estado == de).values(**cambios)
        )
        reg.commit()
    except IntegrityError:
        # La transacción ya está en OTRO intento: no se aplica dos veces.
        reg.rollback()
        return False
    return hecho.rowcount == 1


def procesar_evento(evento, cabecera: str | None, tareas) -> tuple[int, dict]:
    """El evento de Wompi. Devuelve ``(código HTTP, cuerpo)``. 200 para todo lo
    que Wompi no tiene por qué reintentar (incluido lo que se ignora); 401 si
    la firma no vale; 404 si el pago en línea está apagado."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea

    conf = configuracion()
    if conf is None:
        return 404, {"detail": "Not Found"}
    if not isinstance(evento, dict) or not firma_valida(evento, cabecera):
        log.warning("Evento de Wompi con la firma inválida: se ignora")
        return 401, {"detail": "Firma inválida."}
    if evento.get("event") != "transaction.updated":
        return 200, {"ok": True, "ignorado": "otro_evento"}
    tx = (evento.get("data") or {}).get("transaction")
    if not isinstance(tx, dict):
        return 200, {"ok": True, "ignorado": "sin_transaccion"}
    estado_wompi = str(tx.get("status") or "")
    if estado_wompi not in ESTADOS_FINALES:
        return 200, {"ok": True, "ignorado": "no_final"}
    tx_id = str(tx.get("id") or "").strip()[:120]
    referencia = str(tx.get("reference") or "").strip()[:80]
    if not tx_id or not referencia:
        return 200, {"ok": True, "ignorado": "sin_datos"}

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.referencia == referencia).first()
        if fila is None:
            log.warning("Evento de Wompi con una referencia que no es de RECABRA: se ignora")
            return 200, {"ok": True, "ignorado": "referencia_desconocida"}
        if fila.transaccion_id == tx_id:
            return 200, {"ok": True, "repetido": True}
        if fila.estado != "pendiente":
            if estado_wompi == "APPROVED" and fila.estado == "aprobado":
                # Otra transacción aprobada para un intento que ya se pagó:
                # plata de más. No se aplica; queda para una persona.
                fila.pendiente_operadora = True
                fila.resultado = "otra_transaccion_aprobada"
                reg.commit()
                log.warning("Segunda transacción aprobada para el pago en línea #%s: queda para la operadora", fila.id)
                _avisar_operadora(tareas, fila, "Llegó una segunda transacción aprobada para el mismo pago.")
            return 200, {"ok": True, "ignorado": "ya_cerrado"}

        ahora = datetime.now(timezone.utc)
        medio = str(tx.get("payment_method_type") or "")[:40] or None
        if estado_wompi != "APPROVED":
            _pasar(reg, fila.id, "pendiente", estado=ESTADOS_FINALES[estado_wompi], transaccion_id=tx_id,
                   medio_wompi=medio, resuelto_en=ahora)
            return 200, {"ok": True, "estado": ESTADOS_FINALES[estado_wompi]}

        if not permitido_para(conf, fila.cliente_slug):
            # Un pago de PRUEBA para un cliente fuera de `WOMPI_PRUEBAS_PARA`
            # (la lista cambió después de abrirlo): no se aplica.
            if _pasar(reg, fila.id, "pendiente", estado="no_aplicado", transaccion_id=tx_id, medio_wompi=medio,
                      resuelto_en=ahora, pendiente_operadora=True, resultado="pruebas_no_permitidas"):
                log.warning("Pago en línea #%s de pruebas para un cliente fuera de WOMPI_PRUEBAS_PARA: no se aplica", fila.id)
                reg.refresh(fila)
                _avisar_operadora(tareas, fila, "Llegó un pago con llaves de PRUEBA para un supermercado que no está "
                                                "en WOMPI_PRUEBAS_PARA. No se aplicó nada.")
            return 200, {"ok": True, "estado": "no_aplicado"}
        coincide = (
            tx.get("amount_in_cents") == fila.monto_cop * 100
            and isinstance(tx.get("amount_in_cents"), int)
            and tx.get("currency") == MONEDA == fila.moneda
            and evento.get("environment") == fila.ambiente
        )
        if not coincide:
            if _pasar(reg, fila.id, "pendiente", estado="monto_distinto", transaccion_id=tx_id, medio_wompi=medio,
                      resuelto_en=ahora, pendiente_operadora=True, resultado="no_coincide"):
                log.warning("Pago en línea #%s aprobado con un monto, moneda o ambiente distinto: no se aplica", fila.id)
                reg.refresh(fila)
                _avisar_operadora(tareas, fila, "Wompi aprobó un pago que no coincide con lo que se pidió "
                                                "(monto, moneda o ambiente). No se aplicó nada.")
            return 200, {"ok": True, "estado": "monto_distinto"}

        if not _pasar(reg, fila.id, "pendiente", estado="aprobado", transaccion_id=tx_id, medio_wompi=medio,
                      resuelto_en=ahora):
            return 200, {"ok": True, "repetido": True}
        reg.refresh(fila)
        fila_id = fila.id
    finally:
        reg.close()

    _aplicar(fila_id, tareas)
    return 200, {"ok": True, "estado": "aprobado"}


def _guardar_resultado(fila_id: int, resultado: str, pendiente: bool) -> "object":
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.id == fila_id).first()
        fila.resultado = resultado
        fila.pendiente_operadora = pendiente
        reg.commit()
        reg.refresh(fila)
        reg.expunge(fila)
        return fila
    finally:
        reg.close()


def _aplicar(fila_id: int, tareas) -> None:
    """Lo que hace un pago aprobado. Ya quedó marcado ``aprobado`` (una sola
    vez): si algo de acá falla, el intento queda pendiente para la operadora,
    con el porqué, y nunca se reintenta solo."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.id == fila_id).first()
        reg.expunge(fila)
    finally:
        reg.close()
    try:
        if fila.concepto == "activacion":
            resultado, pendiente, nota = _activar(fila, tareas)
        elif fila.concepto == "sede":
            # El cobro por sede (2026-11-27): agregar una sede al plan.
            from app.services import cobro_por_sede

            resultado, pendiente, nota = cobro_por_sede.aplicar_pago_en_linea(fila)
            if resultado == "sede_agregada":
                _bitacora("pago_en_linea", fila.cliente_slug)
        else:
            resultado, pendiente, nota = _pagar_factura(fila, tareas)
    except Exception:  # noqa: BLE001
        log.exception("El pago en línea #%s se aprobó y no se pudo aplicar", fila_id)
        resultado, pendiente, nota = "no_se_pudo_aplicar", True, (
            "El pago se aprobó, pero RECABRA no pudo aplicarlo solo. Revísalo en la consola."
        )
    fila = _guardar_resultado(fila_id, resultado, pendiente)
    _avisar_operadora(tareas, fila, nota)


def _activar(fila, tareas) -> tuple[str, bool, str]:
    from app.clientes import sesion_registro
    from app.models.cobro import Suscripcion
    from app.models.models import ClienteRow
    from app.services import cobranza
    from app.services import plan as plan_srv

    reg = sesion_registro()
    try:
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == fila.cliente_slug).first()
        valido = cliente is not None and _misma_fundacion(fila, cliente)
        tiene_suscripcion = reg.query(Suscripcion.id).filter(Suscripcion.cliente_slug == fila.cliente_slug).first()
    finally:
        reg.close()
    if not valido:
        return "sin_cliente", True, ("Se aprobó un pago de activación de un supermercado que ya no existe. "
                                     "Hay que devolverlo.")
    hecho = plan_srv.activar_plan(
        fila.cliente_slug, origen="pasarela", referencia_pago=fila.transaccion_id, actor=ACTOR_PASARELA,
        motivo="Pago en línea aprobado", tareas=tareas,
    )
    _bitacora("plan_activado", fila.cliente_slug)
    if not hecho["movido"]:
        return "ya_estaba_activo", True, ("Se aprobó un pago de activación, pero el plan ya estaba activo. "
                                          "Revisa si hay que devolverlo o tomarlo como abono.")
    if tiene_suscripcion is None:
        # Lo mismo que registra la operadora al activar a mano: la suscripción
        # manual, por el precio de lista y las sedes que se pagaron.
        cobranza.guardar_suscripcion(fila.cliente_slug, {
            "modo": "manual", "valor_cop": fila.valor_por_sede_cop or fila.monto_cop,
            "unidad": "sede_mes" if _por_sede() else "supermercado_mes",
            "cantidad": fila.sedes or 1,
        }, ACTOR_PASARELA)
    from app.services import cobro_por_sede

    if cobro_por_sede.aplica_a(fila.cliente_slug):
        # El cobro por sede (2026-11-27): activar es agregar LA sede desde la
        # que se activó; la regla empieza este mes.
        cobro_por_sede.activar_con_sede(fila.cliente_slug, fila)
    return "plan_activado", True, ("El plan quedó activo con un pago en línea. Falta emitir la cuenta de cobro "
                                   "de ese pago y registrarla en la consola (Cobros › Pagos en línea).")


def _por_sede() -> bool:
    from app.services.plan import precio

    p = precio()
    return bool(p and p["unidad"] == "sede_mes")


def _pagar_factura(fila, tareas) -> tuple[str, bool, str]:
    from app.clientes import sesion_registro
    from app.fechas import hoy
    from app.models.cobro import FacturaCobro, PagoCobro
    from app.models.plataforma import EstadoCliente
    from app.services import cobranza

    reg = sesion_registro()
    try:
        ya = (reg.query(PagoCobro.id)
              .filter(PagoCobro.factura_id == fila.factura_id, PagoCobro.medio == "en_linea",
                      PagoCobro.ref_externa == fila.transaccion_id).first())
        factura = reg.query(FacturaCobro).filter(FacturaCobro.id == fila.factura_id).first()
    finally:
        reg.close()
    if ya is not None:
        return "pago_registrado", False, ""
    if factura is None:
        return "sin_cuenta_de_cobro", True, "Se aprobó un pago en línea de una cuenta de cobro que ya no existe."
    try:
        hecho = cobranza.registrar_pago(fila.factura_id, {
            "valor_recibido_cop": fila.monto_cop, "ref_externa": fila.transaccion_id, "recibido_el": hoy(),
        }, ACTOR_PASARELA, en_linea=True)
    except cobranza.ErrorDeCobranza as e:
        log.warning("Pago en línea #%s aprobado sin poder registrarse: %s", fila.id, e)
        return "no_se_pudo_registrar", True, (
            "Se aprobó un pago en línea que no se pudo registrar contra su cuenta de cobro "
            f"({escape(str(e))}). Revísalo en la consola."
        )
    _bitacora("pago_en_linea", fila.cliente_slug)
    # Al día: se levanta gracia o sólo lectura (si quedó al día), nunca un
    # suspendido. Lo firma `sistema:cobranza`, como el «levantar» de la consola.
    reg = sesion_registro()
    try:
        estado = reg.query(EstadoCliente.estado).filter(EstadoCliente.slug == factura.cliente_slug).first()
    finally:
        reg.close()
    if hecho["factura"]["estado"] == "pagada":
        try:
            cobranza.levantar_si_corresponde(
                factura.cliente_slug, de_la_suscripcion=factura.suscripcion_id, nunca_desde_suspendido=True,
            )
        except cobranza.NoEncontrado:
            pass
    from app.routers.plataforma import _escalera_de_la_factura

    tareas.add_task(_escalera_de_la_factura, factura.id, "un pago en línea")
    if estado is not None and estado[0] == "suspendido":
        return "pago_registrado", True, ("Se registró un pago en línea de una cuenta suspendida. La suspensión "
                                         "no se levanta sola: decide tú si la levantas.")
    return "pago_registrado", False, ""


def _avisar_operadora(tareas, fila, nota: str) -> None:
    """Un correo a quienes operan la plataforma, por la cola de correos del
    supermercado (se reintenta si falla). Sólo cuando le toca hacer algo."""
    if not nota or not fila.pendiente_operadora:
        return
    from app.clientes import buscar, motor_de
    from app.plataforma_estado import correos_de_operador
    from app.services.cola_de_correos import encolar_en_motor
    from app.services.mailer import html_shell, send_mail_to_bg

    destino = correos_de_operador()
    if not destino:
        return
    asunto = "RECABRA · pago en línea: algo por hacer"
    filas = [
        ("Supermercado", escape(fila.cliente_slug)),
        ("Concepto", {"activacion": "Activar el plan", "sede": "Agregar una sede"}.get(fila.concepto, "Cuenta de cobro")),
        ("Monto", f"$ {fila.monto_cop:,}".replace(",", ".")),
        ("Transacción de Wompi", escape(fila.transaccion_id or "—")),
        ("Referencia", escape(fila.referencia)),
    ]
    html = html_shell(asunto, filas, escape(nota) + " Está en la consola: Lo operativo › Cobros › Pagos en línea.")
    try:
        cliente = buscar(fila.cliente_slug)
        if cliente is not None:
            encolar_en_motor(tareas, motor_de(cliente), None, destino, asunto, html)
            return
    except Exception:  # noqa: BLE001
        log.warning("No se pudo encolar el aviso del pago en línea #%s; sale sin cola", fila.id, exc_info=True)
    tareas.add_task(send_mail_to_bg, destino, asunto, html)


# ─── La consola ──────────────────────────────────────────────────────────────

def _fila_de_consola(f, nombres: dict) -> dict:
    def iso(x):
        return _como_utc(x).isoformat() if x else None

    return {
        "id": f.id, "referencia": f.referencia, "cliente_slug": f.cliente_slug,
        "cliente_nombre": nombres.get(f.cliente_slug), "concepto": f.concepto, "factura_id": f.factura_id,
        "sedes": f.sedes, "monto_cop": f.monto_cop, "estado": f.estado, "ambiente": f.ambiente,
        "transaccion_id": f.transaccion_id, "medio_wompi": f.medio_wompi, "resultado": f.resultado,
        "pendiente_operadora": bool(f.pendiente_operadora), "factura_registrada_id": f.factura_registrada_id,
        "atendido_por": f.atendido_por, "atendido_en": iso(f.atendido_en),
        "creado_en": iso(f.creado_en), "resuelto_en": iso(f.resuelto_en),
    }


def para_la_consola(limite: int = 100) -> dict:
    """Los intentos que ya se resolvieron (los pendientes, abiertos hace menos
    de un día, todavía no dicen nada), lo que le toca a la operadora primero."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea
    from app.models.models import ClienteRow

    reg = sesion_registro()
    try:
        nombres = {c.slug: c.nombre for c in reg.query(ClienteRow).all()}
        filas = (
            reg.query(PagoEnLinea)
            .filter(PagoEnLinea.estado != "pendiente")
            .order_by(PagoEnLinea.pendiente_operadora.desc(), PagoEnLinea.id.desc())
            .limit(limite).all()
        )
        conf = configuracion()
        return {
            "encendido": conf is not None,
            "ambiente": conf["ambiente"] if conf else None,
            "precio_en_linea_cop": conf["en_linea_cop"] if conf else None,
            # Con llaves de prueba, los únicos clientes que lo ven.
            "pruebas_para": sorted(clientes_de_prueba()) if conf and conf["ambiente"] == "test" else None,
            "pagos": [_fila_de_consola(f, nombres) for f in filas],
        }
    finally:
        reg.close()


def registrar_cuenta_de_cobro(pago_id: int, datos: dict, actor: str) -> dict:
    """Lo que le queda a la operadora de una activación pagada en línea: la
    cuenta de cobro de ese pago, emitida fuera de RECABRA. Se registra por el
    monto pagado (sin descuento: se pagó en línea) y queda pagada con ese pago,
    con el medio ``en_linea`` y la referencia de la transacción."""
    from app.clientes import sesion_registro
    from app.fechas import hoy
    from app.models.cobro import PagoEnLinea
    from app.services import cobranza

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.id == pago_id).first()
        if fila is None:
            raise NoDisponible("No hay un pago en línea con ese número.")
        if fila.concepto == "sede" and fila.estado == "aprobado" and fila.resultado == "sede_agregada":
            reg.expunge(fila)
            return _numero_de_la_sede(fila, datos, actor)
        if fila.concepto != "activacion" or fila.estado != "aprobado" or fila.resultado != "plan_activado":
            raise Conflicto("Ese pago en línea no espera una cuenta de cobro.")
        if fila.factura_registrada_id is not None:
            raise Conflicto("Ese pago en línea ya tiene su cuenta de cobro.")
        reg.expunge(fila)
    finally:
        reg.close()
    from app.fechas import ZONA_DEL_NEGOCIO

    dia = _como_utc(fila.resuelto_en).astimezone(ZONA_DEL_NEGOCIO).date() if fila.resuelto_en else hoy()
    factura = cobranza.emitir_factura(fila.cliente_slug, {
        "periodo": datos.get("periodo") or f"{dia.year:04d}-{dia.month:02d}",
        "numero": datos.get("numero"),
        "cufe": datos.get("cufe"),
        "emitida_el": dia,
        "vence_el": dia,
        "subtotal_cop": fila.monto_cop,
        "iva_cop": 0,
    }, actor, hoy=hoy())
    try:
        cobranza.registrar_pago(factura["id"], {
            "valor_recibido_cop": fila.monto_cop, "ref_externa": fila.transaccion_id, "recibido_el": dia,
        }, actor, en_linea=True)
    except cobranza.ErrorDeCobranza:
        # Con retenciones esperadas el pago no la cubre: la cuenta de cobro
        # queda registrada y el pago se registra a mano desde la cartera.
        log.warning("La cuenta de cobro del pago en línea #%s quedó sin su pago", pago_id)
    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.id == pago_id).first()
        fila.factura_registrada_id = factura["id"]
        fila.pendiente_operadora = False
        fila.atendido_por = actor
        fila.atendido_en = datetime.now(timezone.utc)
        reg.commit()
        return _fila_de_consola(fila, {})
    finally:
        reg.close()


def _numero_de_la_sede(fila, datos: dict, actor: str) -> dict:
    """Una sede agregada en línea: la cuenta de cobro de ese pago se emite
    afuera y su número queda en la sede del plan, no en Cobros (allá un mes se
    cobra una sola vez, y la cuenta del mes es la propuesta)."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea
    from app.models.sedes_del_plan import SedeDelPlan
    from app.services import cobro_por_sede

    reg = sesion_registro()
    try:
        sede = reg.query(SedeDelPlan).filter(SedeDelPlan.pago_en_linea_id == fila.id).first()
        sede_id = sede.id if sede is not None else None
    finally:
        reg.close()
    if sede_id is None:
        raise Conflicto("Ese pago en línea no tiene una sede del plan.")
    try:
        cobro_por_sede.anotar_numero(sede_id, datos.get("numero"), actor)
    except cobro_por_sede.ErrorDeSede as e:
        raise ErrorDePago(str(e)) from e
    reg = sesion_registro()
    try:
        f = reg.query(PagoEnLinea).filter(PagoEnLinea.id == fila.id).first()
        f.pendiente_operadora = False
        f.atendido_por = actor
        f.atendido_en = datetime.now(timezone.utc)
        reg.commit()
        return _fila_de_consola(f, {})
    finally:
        reg.close()


def marcar_atendido(pago_id: int, actor: str) -> dict:
    """La operadora resolvió a mano lo que había (una devolución, un abono): se
    saca de «por hacer»."""
    from app.clientes import sesion_registro
    from app.models.cobro import PagoEnLinea

    reg = sesion_registro()
    try:
        fila = reg.query(PagoEnLinea).filter(PagoEnLinea.id == pago_id).first()
        if fila is None:
            raise NoDisponible("No hay un pago en línea con ese número.")
        if not fila.pendiente_operadora:
            raise Conflicto("Ese pago en línea no tiene nada por hacer.")
        fila.pendiente_operadora = False
        fila.atendido_por = actor
        fila.atendido_en = datetime.now(timezone.utc)
        reg.commit()
        return _fila_de_consola(fila, {})
    finally:
        reg.close()
