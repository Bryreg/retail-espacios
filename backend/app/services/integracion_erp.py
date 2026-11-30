"""La API de integración con el ERP del supermercado (decisión del dueño, 2026-11-26).

El dueño pidió primero «integración con Siesa Cloud» y después aclaró: «La idea
es conectar cualquier ERP, no sólo Siesa». Entonces RECABRA **no se conecta a
ningún ERP**: ofrece su propia API (``/api/integracion/v1``) y el ERP del
supermercado —o quien lo integre— la llama con una llave que genera el dueño.
Tres cosas:

1. **Productos**: el ERP manda su catálogo y, al planificar una cara, el
   producto se elige de ahí (el nombre y su ID quedan en el destino).
2. **Ventas**: el ERP manda lo vendido por proveedor (NIT), sede y día; el corte
   de un contrato por % de las ventas sale PROPUESTO con eso, y siempre lo
   guarda una persona.
3. **Cobros**: el ERP recoge lo que hay que cobrarle a cada proveedor —uno por
   contrato y por mes— y contesta si lo registró (con su documento) o lo
   rechazó (con el motivo).

── El interruptor ─────────────────────────────────────────────────────────────

``INTEGRACION_ERP`` en ``1``, ``true``, ``si``, ``sí`` u ``on`` la enciende.
Apagada, las rutas no existen (404 a toda sesión o llave válida; sin
credencial, el 401 de siempre) y ninguna pantalla cambia. No se ata a ningún
plan: eso es una decisión de precio del dueño.

── Las llaves ─────────────────────────────────────────────────────────────────

``rcb_`` + 43 caracteres al azar (``secrets.token_urlsafe(32)``: 256 bits). Se
muestra UNA vez; se guarda sólo su SHA-256. Se buscan por el hash (único) y se
comparan otra vez en tiempo constante. A lo sumo ``LLAVES_VIVAS`` vivas por
supermercado. Cuelgan de la fundación (``cliente_creado``): quien funde de
nuevo el mismo código no hereda llaves.

── Nada inventado ─────────────────────────────────────────────────────────────

El valor de un cobro sale de la MISMA cuenta que usa la app para el canon de un
mes (``services/canon.py``, con ``historial.tramo_devengado``): un contrato de
valor fijo, lo que devenga en ese mes; uno por % de las ventas, el monto de su
corte ya cargado (sin corte cargado no hay cobro que ofrecer). Un proveedor sin
NIT no se le ofrece al ERP.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import threading
import time
from collections import deque
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional

VALORES_ENCENDIDO = frozenset({"1", "true", "si", "sí", "on"})
VERSION = "v1"
PREFIJO = "rcb_"
#: Llaves vivas (sin revocar) por supermercado.
LLAVES_VIVAS = 5
#: Pedidos por llave y por minuto (429 al pasarse).
PEDIDOS_POR_MINUTO = 120
#: Topes por pedido.
PRODUCTOS_POR_PEDIDO = 1000
VENTAS_POR_PEDIDO = 2000
PRODUCTOS_POR_PAGINA = 100
VENTAS_POR_LECTURA = 2000
#: Cada cuánto se anota el último uso de una llave (no en cada pedido).
SEGUNDOS_ENTRE_USOS = 60

TOPE_NOMBRE_LLAVE = 60
TOPE_ID = 60
TOPE_NOMBRE = 200
TOPE_CODIGO_BARRAS = 40
TOPE_CATEGORIA = 120
TOPE_DOCUMENTO = 60
TOPE_MOTIVO = 300

ESTADOS_DE_COBRO = ("pendiente", "registrado", "rechazado")
MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
MESES_LARGOS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
                "octubre", "noviembre", "diciembre")


class ErrorDeIntegracion(Exception):
    """El texto va tal cual al ``detail``."""

    status = 422


class NoExiste(ErrorDeIntegracion):
    status = 404


class Choca(ErrorDeIntegracion):
    status = 409


# ─── El interruptor ──────────────────────────────────────────────────────────

def encendido() -> bool:
    return (os.getenv("INTEGRACION_ERP") or "").strip().lower() in VALORES_ENCENDIDO


def ruta_base() -> str:
    """La dirección base de la API, para la tarjeta y la colección de Postman."""
    from app.services.mailer import app_base_url

    return f"{app_base_url()}/api/integracion/{VERSION}"


# ─── Utilidades ──────────────────────────────────────────────────────────────

def _ahora() -> datetime:
    return datetime.now(timezone.utc)


def _como_utc(instante):
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def _iso(instante) -> str | None:
    utc = _como_utc(instante)
    return utc.isoformat() if utc is not None else None


def _texto(valor: Any, tope: int) -> str | None:
    """Un texto limpio (sin controles ni espacios de sobra) o ``None``."""
    if valor is None:
        return None
    if isinstance(valor, (int, float)) and not isinstance(valor, bool):
        valor = str(valor)
    if not isinstance(valor, str):
        raise ValueError("tiene que ser un texto")
    limpio = " ".join("".join(c for c in valor if c.isprintable()).split())
    if len(limpio) > tope:
        raise ValueError(f"tiene más de {tope} caracteres")
    return limpio or None


def _numero(valor: Any) -> float | None:
    if valor is None:
        return None
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        raise ValueError("tiene que ser un número")
    if valor != valor or valor in (float("inf"), float("-inf")):
        raise ValueError("tiene que ser un número")
    return float(valor)


def _misma_fundacion(a, b) -> bool:
    a, b = _como_utc(a), _como_utc(b)
    if a is None or b is None:
        return a is None and b is None
    return abs((a - b).total_seconds()) < 1


def _fila_del_cliente(reg, slug: str):
    from app.models.models import ClienteRow

    return reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()


# ─── El NIT ──────────────────────────────────────────────────────────────────

_NIT_ESCRITO = re.compile(r"^\d[\d.\s]*(-\s*\d)?$")


def nit_normalizado(nit: Optional[str]) -> str:
    """Sólo los dígitos y sin el dígito de verificación: «900.123.456-7» →
    «900123456». El dígito de verificación sólo se reconoce separado con
    guion: «9001234567» se queda con los diez dígitos (no se adivina)."""
    if not nit:
        return ""
    base = str(nit).split("-", 1)[0]
    return "".join(c for c in base if c.isdigit())


def validar_nit(nit: Optional[str]) -> str | None:
    """El NIT tal como se va a guardar, o ``None`` para borrarlo. Validación
    suave: dígitos, puntos y un guion con el dígito de verificación."""
    limpio = " ".join((nit or "").split())
    if not limpio:
        return None
    if len(limpio) > 25 or not _NIT_ESCRITO.match(limpio):
        raise ErrorDeIntegracion("Escribe el NIT con números, puntos y, si quieres, el guion con el dígito de "
                                 "verificación: 900.123.456-7.")
    digitos = nit_normalizado(limpio)
    if not 5 <= len(digitos) <= 15:
        raise ErrorDeIntegracion("El NIT tiene que tener entre 5 y 15 dígitos (sin el de verificación).")
    return limpio.replace(" ", "")


# ─── Las llaves ──────────────────────────────────────────────────────────────

def _hash(secreto: str) -> str:
    return hashlib.sha256(secreto.encode("utf-8")).hexdigest()


def _publica(fila) -> dict:
    return {
        "id": fila.id,
        "nombre": fila.nombre,
        "pista": f"{fila.prefijo}…{fila.ultimos}",
        "creada_en": _iso(fila.creada_en),
        "ultimo_uso_en": _iso(fila.ultimo_uso_en),
    }


def _vivas(reg, cliente_row) -> list:
    from app.models.integracion import LlaveDeIntegracion

    filas = (reg.query(LlaveDeIntegracion)
             .filter(LlaveDeIntegracion.cliente_slug == cliente_row.slug, LlaveDeIntegracion.revocada_en.is_(None))
             .order_by(LlaveDeIntegracion.id).all())
    return [f for f in filas if _misma_fundacion(f.cliente_creado, cliente_row.creado)]


def listar_llaves(slug: str) -> list[dict]:
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        fila = _fila_del_cliente(reg, slug)
        return [] if fila is None else [_publica(f) for f in _vivas(reg, fila)]
    finally:
        reg.close()


def generar_llave(slug: str, nombre: str | None, usuario_id: int | None) -> tuple[dict, str]:
    """Crea una llave y devuelve ``(lo público, el secreto)``. El secreto no se
    guarda: es la única vez que existe fuera del ERP."""
    from app.clientes import sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    try:
        limpio = _texto(nombre, TOPE_NOMBRE_LLAVE)
    except ValueError:
        raise ErrorDeIntegracion(f"El nombre de la llave puede tener hasta {TOPE_NOMBRE_LLAVE} caracteres.")
    if not limpio:
        raise ErrorDeIntegracion("Ponle un nombre a la llave: «ERP», «Pruebas en Postman»…")
    reg = sesion_registro()
    try:
        cliente = _fila_del_cliente(reg, slug)
        if cliente is None:
            raise NoExiste("Not Found")
        if len(_vivas(reg, cliente)) >= LLAVES_VIVAS:
            raise Choca(f"Ya tienes {LLAVES_VIVAS} llaves: revoca una que no uses antes de generar otra.")
        secreto = PREFIJO + secrets.token_urlsafe(32)
        fila = LlaveDeIntegracion(
            cliente_slug=cliente.slug, cliente_creado=cliente.creado, nombre=limpio, hash=_hash(secreto),
            prefijo=secreto[:len(PREFIJO) + 6], ultimos=secreto[-4:], creada_en=_ahora(), creada_por=usuario_id,
        )
        reg.add(fila)
        reg.commit()
        return _publica(fila), secreto
    finally:
        reg.close()


def revocar_llave(slug: str, llave_id: int, usuario_id: int | None) -> dict:
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        cliente = _fila_del_cliente(reg, slug)
        fila = next((f for f in _vivas(reg, cliente) if f.id == llave_id), None) if cliente else None
        if fila is None:
            raise NoExiste("No hay una llave viva con ese número.")
        fila.revocada_en = _ahora()
        fila.revocada_por = usuario_id
        reg.commit()
        olvidar_freno(fila.id)
        return _publica(fila)
    finally:
        reg.close()


class LlaveValida:
    """Lo que sabe un pedido de la API de quién es: el cliente y la llave."""

    def __init__(self, cliente, llave_id: int, nombre: str):
        self.cliente = cliente
        self.llave_id = llave_id
        self.nombre = nombre

    @property
    def firma(self) -> str:
        """Cómo se lee en la bitácora del supermercado."""
        return f"Integración · {self.nombre}"


def llave_por_secreto(secreto: str):
    """La fila de la llave VIVA de ese secreto, con su cliente vivo y de la
    misma fundación; si no, ``None`` (el que llama contesta 401)."""
    from app.clientes import buscar, sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    if not secreto or not secreto.startswith(PREFIJO) or len(secreto) > 200:
        return None
    buscado = _hash(secreto)
    reg = sesion_registro()
    try:
        fila = reg.query(LlaveDeIntegracion).filter(LlaveDeIntegracion.hash == buscado).first()
        # La búsqueda es por el índice; la comparación final, en tiempo constante.
        if fila is None or not hmac.compare_digest(fila.hash, buscado) or fila.revocada_en is not None:
            return None
        cliente_row = _fila_del_cliente(reg, fila.cliente_slug)
        if cliente_row is None or not cliente_row.activo or not _misma_fundacion(fila.cliente_creado, cliente_row.creado):
            return None
        cliente = buscar(fila.cliente_slug)
        if cliente is None:
            return None
        ahora = _ahora()
        ultimo = _como_utc(fila.ultimo_uso_en)
        if ultimo is None or (ahora - ultimo).total_seconds() >= SEGUNDOS_ENTRE_USOS:
            fila.ultimo_uso_en = ahora
            reg.commit()
        return LlaveValida(cliente, fila.id, fila.nombre)
    finally:
        reg.close()


def olvidar_cliente(reg, slug: str) -> None:
    """En la transacción del borrado de un supermercado: sus llaves (de todas
    sus fundaciones)."""
    from app.models.integracion import LlaveDeIntegracion

    reg.query(LlaveDeIntegracion).filter(LlaveDeIntegracion.cliente_slug == slug).delete(synchronize_session=False)


# ─── El freno por llave (en memoria: «Un solo proceso») ──────────────────────

_freno: dict[int, deque] = {}
_freno_candado = threading.Lock()


def frenar(llave_id: int) -> int | None:
    """``None`` si el pedido pasa; si no, cuántos segundos esperar."""
    ahora = time.monotonic()
    with _freno_candado:
        cola = _freno.setdefault(llave_id, deque())
        while cola and ahora - cola[0] >= 60:
            cola.popleft()
        if len(cola) >= PEDIDOS_POR_MINUTO:
            return max(1, int(60 - (ahora - cola[0])) + 1)
        cola.append(ahora)
        return None


def olvidar_freno(llave_id: int | None = None) -> None:
    with _freno_candado:
        if llave_id is None:
            _freno.clear()
        else:
            _freno.pop(llave_id, None)


# ─── Lotes: el detalle por renglón ───────────────────────────────────────────

def _lista(cuerpo: Any, clave: str, tope: int) -> list:
    """Acepta ``[ … ]`` o ``{"<clave>": [ … ]}``."""
    if isinstance(cuerpo, dict):
        cuerpo = cuerpo.get(clave)
    if not isinstance(cuerpo, list):
        raise ErrorDeIntegracion(f"Manda una lista de {clave}: {{\"{clave}\": [ … ]}}.")
    if not cuerpo:
        raise ErrorDeIntegracion(f"La lista de {clave} está vacía.")
    if len(cuerpo) > tope:
        raise ErrorDeIntegracion(f"A lo sumo {tope} {clave} por pedido: llegaron {len(cuerpo)}. Pártelos en varios pedidos.")
    return cuerpo


def _rechazo(indice: int, motivo: str, **extra) -> dict:
    return {"renglon": indice + 1, **{k: v for k, v in extra.items() if v is not None}, "motivo": motivo}


# ─── Productos ───────────────────────────────────────────────────────────────

def _producto_publico(p) -> dict:
    return {
        "id_externo": p.id_externo, "nombre": p.nombre, "codigo_barras": p.codigo_barras,
        "categoria": p.categoria, "nit_proveedor": p.nit_proveedor, "activo": bool(p.activo),
        "actualizado_en": _iso(p.actualizado_en),
    }


def cargar_productos(db, cuerpo: Any) -> dict:
    """Crea o actualiza por ``id_externo``. Lo que no cumple no entra y se dice
    por qué, renglón por renglón; lo demás se guarda. No hace commit."""
    from app.models.integracion import ProductoDelErp

    filas = _lista(cuerpo, "productos", PRODUCTOS_POR_PEDIDO)
    rechazados: list[dict] = []
    validos: dict[str, dict] = {}
    for i, f in enumerate(filas):
        if not isinstance(f, dict):
            rechazados.append(_rechazo(i, "El renglón tiene que ser un objeto con id_externo y nombre."))
            continue
        crudo_id = f.get("id_externo")
        try:
            id_externo = _texto(crudo_id, TOPE_ID)
        except ValueError as e:
            rechazados.append(_rechazo(i, f"id_externo {e}."))
            continue
        if not id_externo:
            rechazados.append(_rechazo(i, "Falta el id_externo (el ID del producto en tu ERP)."))
            continue
        try:
            nombre = _texto(f.get("nombre"), TOPE_NOMBRE)
            barras = _texto(f.get("codigo_barras"), TOPE_CODIGO_BARRAS)
            categoria = _texto(f.get("categoria"), TOPE_CATEGORIA)
            nit = _texto(f.get("nit_proveedor"), 25)
        except ValueError as e:
            rechazados.append(_rechazo(i, f"Un campo {e}.", id_externo=id_externo))
            continue
        if not nombre:
            rechazados.append(_rechazo(i, "Falta el nombre del producto.", id_externo=id_externo))
            continue
        activo = f.get("activo", True)
        if not isinstance(activo, bool):
            rechazados.append(_rechazo(i, "activo tiene que ser true o false.", id_externo=id_externo))
            continue
        if nit is not None and not nit_normalizado(nit):
            rechazados.append(_rechazo(i, "nit_proveedor no tiene dígitos.", id_externo=id_externo))
            continue
        # Un campo opcional que no viene se deja como estaba (un renglón con
        # sólo id_externo y nombre no borra el código de barras ya recibido);
        # con `null` explícito, se borra.
        # «origen» vacío: llegó por la API (con Siesa conectado la API no
        # escribe; ver `services/siesa.py`, un solo camino).
        campos = {"nombre": nombre, "activo": activo, "origen": None}
        if "codigo_barras" in f:
            campos["codigo_barras"] = barras
        if "categoria" in f:
            campos["categoria"] = categoria
        if "nit_proveedor" in f:
            campos.update(nit_proveedor=nit, nit_normalizado=nit_normalizado(nit) or None)
        validos[id_externo] = campos
    existentes = {p.id_externo: p for p in db.query(ProductoDelErp)
                  .filter(ProductoDelErp.id_externo.in_(list(validos))).all()} if validos else {}
    ahora = _ahora()
    creados = actualizados = 0
    for id_externo, campos in validos.items():
        p = existentes.get(id_externo)
        if p is None:
            db.add(ProductoDelErp(id_externo=id_externo, creado_en=ahora, actualizado_en=ahora, **campos))
            creados += 1
        else:
            for k, v in campos.items():
                setattr(p, k, v)
            p.actualizado_en = ahora
            actualizados += 1
    db.flush()
    return {"recibidos": len(filas), "creados": creados, "actualizados": actualizados,
            "rechazados": rechazados}


def _escapar_like(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def filtro_de_origen(columna, siesa: bool):
    """Lo de UN camino: lo leído de Siesa (``origen="siesa"``) o lo que llegó
    por la API (``origen`` vacío). Nunca los dos mezclados."""
    return columna == "siesa" if siesa else columna.is_(None)


def buscar_productos(db, buscar: str | None, pagina: int = 1, *, solo_activos: bool = False,
                     por_pagina: int = PRODUCTOS_POR_PAGINA, siesa: bool = False) -> dict:
    """Por nombre, ID o código de barras (sin mayúsculas), de a páginas."""
    from sqlalchemy import func, or_

    from app.models.integracion import ProductoDelErp

    q = db.query(ProductoDelErp).filter(filtro_de_origen(ProductoDelErp.origen, siesa))
    if solo_activos:
        q = q.filter(ProductoDelErp.activo.is_(True))
    termino = " ".join((buscar or "").split())[:80]
    if termino:
        patron = f"%{_escapar_like(termino.lower())}%"
        q = q.filter(or_(
            func.lower(ProductoDelErp.nombre).like(patron, escape="\\"),
            func.lower(ProductoDelErp.id_externo).like(patron, escape="\\"),
            func.lower(ProductoDelErp.codigo_barras).like(patron, escape="\\"),
        ))
    total = q.count()
    pagina = max(1, int(pagina or 1))
    filas = q.order_by(ProductoDelErp.nombre, ProductoDelErp.id_externo).offset((pagina - 1) * por_pagina).limit(por_pagina).all()
    return {"total": total, "pagina": pagina, "por_pagina": por_pagina, "productos": [_producto_publico(p) for p in filas]}


def producto_por_id(db, id_externo: str, *, siesa: bool | None = None):
    from app.models.integracion import ProductoDelErp

    q = db.query(ProductoDelErp).filter(ProductoDelErp.id_externo == (id_externo or "").strip())
    if siesa is not None:
        q = q.filter(filtro_de_origen(ProductoDelErp.origen, siesa))
    return q.first()


def dar_de_baja_producto(db, id_externo: str) -> dict:
    p = producto_por_id(db, id_externo, siesa=False)
    if p is None:
        raise NoExiste(f"No hay un producto con id_externo «{id_externo}».")
    p.activo = False
    p.actualizado_en = _ahora()
    db.flush()
    return _producto_publico(p)


# ─── Sedes ───────────────────────────────────────────────────────────────────

def sedes(db) -> list[dict]:
    """Las sedes con el código que se usa en los demás pedidos."""
    import json

    from app.auth import get_config
    from app.services.sede_archive import SEDES_KEY, sedes_conocidas
    from app.services.layout_lookup import normalizar
    from app.services import sede_de_ejemplo

    nombres: dict[str, str] = {}
    try:
        lista = json.loads(get_config(db, SEDES_KEY) or "[]")
    except (ValueError, TypeError):
        lista = []
    for s in lista if isinstance(lista, list) else []:
        if isinstance(s, str) and normalizar(s):
            nombres.setdefault(normalizar(s), s.strip())
    for codigo in sedes_conocidas(db):
        nombres.setdefault(codigo, codigo)
    ejemplo = sede_de_ejemplo.nombre(db)
    return [{"codigo": c, "nombre": n, "de_ejemplo": bool(ejemplo and c == ejemplo)}
            for c, n in sorted(nombres.items())]


# ─── Ventas ──────────────────────────────────────────────────────────────────

def _fecha(valor: Any) -> date:
    if not isinstance(valor, str):
        raise ValueError
    return date.fromisoformat(valor.strip()[:10])


def cargar_ventas(db, cuerpo: Any, llave: str | None) -> dict:
    """Idempotente: la clave es (sede, fecha, NIT, producto o vacío) y volver
    a mandar un renglón lo REEMPLAZA. No hace commit."""
    from app.fechas import hoy
    from app.models.integracion import VentaDelErp
    from app.services.layout_lookup import normalizar

    filas = _lista(cuerpo, "ventas", VENTAS_POR_PEDIDO)
    conocidas = {s["codigo"] for s in sedes(db)}
    dia = hoy()
    rechazados: list[dict] = []
    validos: dict[tuple, dict] = {}
    for i, f in enumerate(filas):
        if not isinstance(f, dict):
            rechazados.append(_rechazo(i, "El renglón tiene que ser un objeto con fecha, sede, nit_proveedor y valor_cop."))
            continue
        try:
            fecha = _fecha(f.get("fecha"))
        except ValueError:
            rechazados.append(_rechazo(i, "La fecha tiene que ir como AAAA-MM-DD."))
            continue
        if fecha > dia:
            rechazados.append(_rechazo(i, f"La fecha {fecha.isoformat()} todavía no llega: sólo ventas de hoy o de antes."))
            continue
        sede_cruda = f.get("sede")
        sede = normalizar(sede_cruda) if isinstance(sede_cruda, str) else ""
        if not sede:
            rechazados.append(_rechazo(i, "Falta la sede (el código de GET /sedes)."))
            continue
        if sede not in conocidas:
            rechazados.append(_rechazo(i, f"La sede «{sede_cruda}» no existe en RECABRA: mira los códigos en GET /sedes.",
                                       sede=str(sede_cruda)[:40]))
            continue
        try:
            nit = _texto(f.get("nit_proveedor"), 25)
            producto = _texto(f.get("id_producto"), TOPE_ID) or ""
            valor = _numero(f.get("valor_cop"))
            unidades = _numero(f.get("unidades"))
        except ValueError as e:
            rechazados.append(_rechazo(i, f"Un campo {e}."))
            continue
        norm = nit_normalizado(nit)
        if not norm:
            rechazados.append(_rechazo(i, "Falta el nit_proveedor (sólo cuentan sus dígitos)."))
            continue
        if valor is None or valor < 0:
            rechazados.append(_rechazo(i, "valor_cop tiene que ser un número en pesos, 0 o más.", nit_proveedor=nit))
            continue
        if unidades is not None and unidades < 0:
            rechazados.append(_rechazo(i, "unidades tiene que ser 0 o más.", nit_proveedor=nit))
            continue
        validos[(sede, fecha, norm, producto)] = {"nit_proveedor": nit, "valor_cop": float(round(valor)),
                                                   "unidades": unidades}
    creados = reemplazados = 0
    ahora = _ahora()
    existentes: dict[tuple, Any] = {}
    if validos:
        fechas = [k[1] for k in validos]
        for v in (db.query(VentaDelErp)
                  .filter(VentaDelErp.sede.in_({k[0] for k in validos}),
                          VentaDelErp.nit_normalizado.in_({k[2] for k in validos}),
                          VentaDelErp.fecha >= min(fechas), VentaDelErp.fecha <= max(fechas)).all()):
            existentes[(v.sede, v.fecha, v.nit_normalizado, v.id_producto or "")] = v
    for (sede, fecha, norm, producto), campos in validos.items():
        fila = existentes.get((sede, fecha, norm, producto))
        if fila is None:
            db.add(VentaDelErp(sede=sede, fecha=fecha, nit_normalizado=norm, id_producto=producto,
                               recibido_en=ahora, llave=llave, **campos))
            creados += 1
        else:
            for k, v in campos.items():
                setattr(fila, k, v)
            fila.recibido_en = ahora
            fila.llave = llave
            reemplazados += 1
    db.flush()
    return {"recibidos": len(filas), "creados": creados, "reemplazados": reemplazados, "rechazados": rechazados}


def _venta_publica(v) -> dict:
    return {"fecha": v.fecha.isoformat(), "sede": v.sede, "nit_proveedor": v.nit_proveedor,
            "id_producto": v.id_producto or None, "valor_cop": int(round(v.valor_cop or 0)),
            "unidades": v.unidades, "recibido_en": _iso(v.recibido_en)}


def listar_ventas(db, desde: date | None, hasta: date | None, sede: str | None, nit: str | None) -> dict:
    from app.models.integracion import VentaDelErp
    from app.services.layout_lookup import normalizar

    q = db.query(VentaDelErp).filter(VentaDelErp.origen.is_(None))
    if desde:
        q = q.filter(VentaDelErp.fecha >= desde)
    if hasta:
        q = q.filter(VentaDelErp.fecha <= hasta)
    if sede:
        q = q.filter(VentaDelErp.sede == normalizar(sede))
    if nit:
        q = q.filter(VentaDelErp.nit_normalizado == nit_normalizado(nit))
    total = q.count()
    filas = q.order_by(VentaDelErp.fecha, VentaDelErp.sede, VentaDelErp.nit_normalizado, VentaDelErp.id_producto) \
        .limit(VENTAS_POR_LECTURA).all()
    return {"total": total, "mostrados": len(filas), "ventas": [_venta_publica(v) for v in filas]}


def ventas_del_periodo(db, sede: str, nit: str, desde: date, hasta: date) -> dict | None:
    """Lo vendido por el proveedor (NIT) en la sede, del ``desde`` al ``hasta``.

    Por día: si llegó el total del día (renglón sin producto), vale ése; si
    no, la suma de sus productos. Nunca las dos cosas: así un ERP que manda el
    total y además el detalle no cuenta dos veces. ``None`` si no hay nada."""
    from app.models.integracion import VentaDelErp

    norm = nit_normalizado(nit)
    if not norm or not sede:
        return None
    # Sólo lo que llegó por la API: lo leído de Siesa tiene su propia cuenta
    # (`services/siesa.py`, que deja fuera los productos compartidos).
    filas = (db.query(VentaDelErp)
             .filter(VentaDelErp.origen.is_(None), VentaDelErp.sede == sede, VentaDelErp.nit_normalizado == norm,
                     VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta).all())
    if not filas:
        return None
    por_dia: dict[date, dict] = {}
    ultima = None
    for v in filas:
        d = por_dia.setdefault(v.fecha, {"total": None, "productos": 0.0})
        if v.id_producto:
            d["productos"] += float(v.valor_cop or 0)
        else:
            d["total"] = float(v.valor_cop or 0)
        r = _como_utc(v.recibido_en)
        if ultima is None or (r and r > ultima):
            ultima = r
    valor = 0.0
    for d in sorted(por_dia):
        x = por_dia[d]
        valor += x["total"] if x["total"] is not None else x["productos"]
    dias = (hasta - desde).days + 1
    sin = [(desde + timedelta(days=i)).isoformat() for i in range(dias) if (desde + timedelta(days=i)) not in por_dia]
    return {"valor": int(round(valor)), "dias_con_ventas": len(por_dia), "dias_del_periodo": dias,
            "dias_sin_ventas": sin[:62], "recibidas_en": _iso(ultima)}


# ─── Cobros ──────────────────────────────────────────────────────────────────

_PERIODO = re.compile(r"^(\d{4})-(\d{2})$")


def leer_periodo(texto: str | None) -> tuple[int, int]:
    """«2026-11» → (2026, 11). Sin periodo, el mes de hoy (día de Colombia)."""
    from app.fechas import hoy

    if not texto:
        d = hoy()
        return d.year, d.month
    m = _PERIODO.match(texto.strip())
    if not m or not 1 <= int(m.group(2)) <= 12:
        raise ErrorDeIntegracion("El periodo va como AAAA-MM: 2026-11.")
    return int(m.group(1)), int(m.group(2))


def _id_de_cobro(lease_id: int, anio: int, mes: int) -> str:
    return f"{lease_id}-{anio}{mes:02d}"


def leer_id_de_cobro(texto: str) -> tuple[int, int, int]:
    m = re.match(r"^(\d{1,10})-(\d{4})(\d{2})$", (texto or "").strip())
    if not m or not 1 <= int(m.group(3)) <= 12:
        raise NoExiste("No hay un cobro con ese id: los ids son como 123-202611.")
    return int(m.group(1)), int(m.group(2)), int(m.group(3))


def _sede_del_espacio(space) -> str | None:
    from app.services.layout_lookup import normalizar

    return normalizar(space.sede) if space.sede else None


def calcular_cobros(db, anio: int, mes: int, *, sede: str | None = None) -> list[dict]:
    """Lo que hay que cobrarle a cada proveedor en ese mes: UNO por contrato.

    El valor sale de la cuenta del canon de la app (``services/canon.py``):

    · Un contrato de valor fijo: lo que devenga en ese mes (``devengado_del_contrato``
      con el tramo de ``historial.tramo_devengado``: lo cancelado corre hasta su
      baja, lo reemplazado no cuenta), al peso.
    · Un contrato por % de las ventas: el monto de su corte YA CARGADO que
      termina en ese mes. Sin corte cargado no hay cobro que ofrecer.

    Un cobro de $ 0 no se ofrece. Cada renglón dice si el proveedor tiene NIT
    (``nit``): quien llama decide (la API no ofrece los que no)."""
    from app.fechas import hoy
    from app.models.models import Space, SpaceLease
    from app.models.vender import CobroPorVenta, CorteDeVenta
    from app.services.canon import devengado_del_contrato, limites_del_mes
    from app.services.historial import bajas_efectivas, cerrados_a_mano, tramo_devengado
    from app.services.layout_lookup import normalizar
    from app.services.meses import al_peso

    ini, fin = limites_del_mes(anio, mes)
    periodo = f"{anio}-{mes:02d}"
    hoy_ = hoy()
    por_ventas = {c.lease_id: c for c in db.query(CobroPorVenta).all()}
    fuera: list[dict] = []

    def renglon(lease, space, valor, concepto, tipo, extra=None):
        prov = lease.supplier
        r = {
            "id": _id_de_cobro(lease.id, anio, mes), "lease_id": lease.id, "periodo": periodo,
            "contrato": space.code, "sede": _sede_del_espacio(space),
            "proveedor": {"nombre": prov.name if prov else None, "nit": (prov.nit if prov else None) or None},
            "marca": lease.marca, "concepto": concepto, "tipo": tipo, "valor": int(valor),
            "desde": lease.start_date.isoformat(), "hasta": lease.end_date.isoformat(),
            "supplier_id": lease.supplier_id,
        }
        if extra:
            r.update(extra)
        return r

    q = (db.query(SpaceLease, Space).join(Space, Space.id == SpaceLease.space_id)
         .filter(SpaceLease.start_date <= fin, SpaceLease.end_date >= ini))
    if sede:
        q = q.filter(Space.sede == normalizar(sede))
    crudas = q.all()
    ids = [l.id for l, _s in crudas]
    cerrados = cerrados_a_mano(db, ids)
    bajas = bajas_efectivas(db, [i for i in ids if cerrados.get(i) == "cancelado"])
    nombre_mes = f"{MESES_LARGOS[mes - 1]} de {anio}"
    for lease, space in crudas:
        if lease.id in por_ventas:
            continue
        tramo = tramo_devengado(lease, cerrados, bajas, hoy_)
        if tramo is None:
            continue
        corta = tramo[1] if tramo[1] < lease.end_date else None
        valor = al_peso(devengado_del_contrato(float(lease.monthly_rent or 0), lease.start_date, lease.end_date,
                                               anio, mes, corta))
        if valor <= 0:
            continue
        fuera.append(renglon(lease, space, valor, f"Arriendo del espacio {space.code}, {nombre_mes}", "fijo"))

    q = (db.query(CorteDeVenta, SpaceLease, Space)
         .join(SpaceLease, SpaceLease.id == CorteDeVenta.lease_id)
         .join(Space, Space.id == SpaceLease.space_id)
         .filter(CorteDeVenta.periodo_hasta >= ini, CorteDeVenta.periodo_hasta <= fin))
    if sede:
        q = q.filter(Space.sede == normalizar(sede))
    for corte, lease, space in q.all():
        valor = int(round(float(corte.monto or 0)))
        if valor <= 0:
            continue
        cobro = por_ventas.get(lease.id)
        pct = f"{cobro.porcentaje:g}".replace(".", ",") if cobro else "?"
        d, h = corte.periodo_desde, corte.periodo_hasta
        concepto = (f"{pct} % de las ventas del espacio {space.code}, del {d.day} {MESES[d.month - 1]} "
                    f"al {h.day} {MESES[h.month - 1]} {h.year}")
        fuera.append(renglon(lease, space, valor, concepto, "ventas", {
            "ventas": int(round(float(corte.ventas or 0))), "porcentaje": cobro.porcentaje if cobro else None,
            "corte": {"desde": d.isoformat(), "hasta": h.isoformat()},
        }))
    fuera.sort(key=lambda r: (r["sede"] or "", r["contrato"], r["lease_id"]))
    return fuera


def _con_estado(db, cobros: list[dict], anio: int, mes: int) -> list[dict]:
    """Le pega a cada cobro su estado (sin fila: pendiente). Un registrado cuyo
    valor ya no es el que se registró sale con ``revisar``; uno registrado que
    ya no se calcula (el contrato se canceló o se reemplazó) sale igual, con
    valor 0 y ``revisar``: nunca desaparece en silencio."""
    from app.models.integracion import CobroAlErp

    periodo = f"{anio}-{mes:02d}"
    filas = {c.lease_id: c for c in db.query(CobroAlErp).filter(CobroAlErp.periodo == periodo).all()}
    vistos = set()
    for c in cobros:
        f = filas.get(c["lease_id"])
        vistos.add(c["lease_id"])
        c.update({"estado": "pendiente", "documento": None, "motivo": None, "respondido_en": None, "revisar": False})
        if f is not None:
            c.update({"estado": f.estado, "documento": f.documento, "motivo": f.motivo,
                      "respondido_en": _iso(f.respondido_en)})
            if f.estado == "registrado" and f.valor_registrado is not None and int(f.valor_registrado) != c["valor"]:
                c.update({"revisar": True, "valor_registrado": int(f.valor_registrado)})
    for lease_id, f in filas.items():
        if lease_id in vistos or f.estado != "registrado":
            continue
        from app.models.models import Space, SpaceLease

        par = db.query(SpaceLease, Space).join(Space, Space.id == SpaceLease.space_id).filter(SpaceLease.id == lease_id).first()
        if par is None:
            continue
        lease, space = par
        prov = lease.supplier
        cobros.append({
            "id": _id_de_cobro(lease_id, anio, mes), "lease_id": lease_id, "periodo": periodo,
            "contrato": space.code, "sede": _sede_del_espacio(space),
            "proveedor": {"nombre": prov.name if prov else None, "nit": (prov.nit if prov else None) or None},
            "marca": lease.marca, "concepto": "Ya no hay nada que cobrar en este mes", "tipo": "fijo", "valor": 0,
            "desde": lease.start_date.isoformat(), "hasta": lease.end_date.isoformat(),
            "supplier_id": lease.supplier_id, "estado": "registrado", "documento": f.documento, "motivo": None,
            "respondido_en": _iso(f.respondido_en), "revisar": True,
            "valor_registrado": int(f.valor_registrado or 0),
        })
    return cobros


def cobros_para_el_erp(db, periodo: str | None, estado: str | None) -> dict:
    """``GET /cobros``: los cobros de ese mes de proveedores CON NIT."""
    anio, mes = leer_periodo(periodo)
    if estado and estado not in ESTADOS_DE_COBRO:
        raise ErrorDeIntegracion("El estado va como pendiente, registrado o rechazado.")
    todos = _con_estado(db, calcular_cobros(db, anio, mes), anio, mes)
    ofrecidos = [c for c in todos if c["proveedor"]["nit"]]
    sin_nit = len(todos) - len(ofrecidos)
    if estado:
        ofrecidos = [c for c in ofrecidos if c["estado"] == estado]
    salida = []
    for c in ofrecidos:
        r = {k: v for k, v in c.items() if k not in ("lease_id", "supplier_id")}
        r["proveedor"] = {**c["proveedor"], "nit_normalizado": nit_normalizado(c["proveedor"]["nit"])}
        salida.append(r)
    return {"periodo": f"{anio}-{mes:02d}", "cobros": salida, "sin_nit": sin_nit}


def _cobro_ofrecido(db, cobro_id: str) -> tuple[dict, int, int]:
    lease_id, anio, mes = leer_id_de_cobro(cobro_id)
    todos = _con_estado(db, calcular_cobros(db, anio, mes), anio, mes)
    c = next((x for x in todos if x["lease_id"] == lease_id), None)
    if c is None or not c["proveedor"]["nit"]:
        raise NoExiste("No hay un cobro con ese id para tu ERP.")
    return c, anio, mes


def contestar_cobro(db, cobro_id: str, cuerpo: Any, llave: str) -> tuple[dict, bool]:
    """El ERP dice qué pasó con el cobro. Devuelve ``(cobro, cambio)``:
    ``cambio`` en falso si la respuesta ya estaba (idempotente). No hace commit."""
    from app.models.integracion import CobroAlErp

    if not isinstance(cuerpo, dict):
        raise ErrorDeIntegracion("Manda {\"estado\": \"registrado\", \"documento\": \"…\"} o "
                                 "{\"estado\": \"rechazado\", \"motivo\": \"…\"}.")
    estado = cuerpo.get("estado")
    if estado not in ("registrado", "rechazado"):
        raise ErrorDeIntegracion("El estado va como registrado o rechazado.")
    try:
        documento = _texto(cuerpo.get("documento"), TOPE_DOCUMENTO)
        motivo = _texto(cuerpo.get("motivo"), TOPE_MOTIVO)
    except ValueError as e:
        raise ErrorDeIntegracion(f"Un campo {e}.")
    if estado == "registrado" and not documento:
        raise ErrorDeIntegracion("Falta el documento: el número con que quedó en tu ERP.")
    if estado == "rechazado" and not motivo:
        raise ErrorDeIntegracion("Falta el motivo del rechazo: se lo mostramos al supermercado.")
    c, anio, mes = _cobro_ofrecido(db, cobro_id)
    periodo = f"{anio}-{mes:02d}"
    fila = db.query(CobroAlErp).filter(CobroAlErp.lease_id == c["lease_id"], CobroAlErp.periodo == periodo).first()
    if fila is not None and fila.estado == "registrado":
        if estado == "registrado" and fila.documento == documento:
            return c, False
        if estado == "registrado":
            raise Choca(f"Este cobro ya está registrado con el documento N.º {fila.documento}: no se cambia por otro. "
                        "Si hay que corregirlo, pídele al supermercado que lo revise en RECABRA.")
        raise Choca(f"Este cobro ya está registrado con el documento N.º {fila.documento}: ya no se puede rechazar.")
    if fila is not None and fila.estado == "rechazado" and estado == "rechazado" and fila.motivo == motivo:
        return c, False
    if fila is None:
        fila = CobroAlErp(lease_id=c["lease_id"], periodo=periodo)
        db.add(fila)
    fila.estado = estado
    fila.documento = documento if estado == "registrado" else None
    fila.motivo = motivo if estado == "rechazado" else None
    fila.valor_registrado = float(c["valor"]) if estado == "registrado" else None
    fila.respondido_en = _ahora()
    fila.respondido_por = llave
    db.flush()
    c.update({"estado": estado, "documento": fila.documento, "motivo": fila.motivo,
              "respondido_en": _iso(fila.respondido_en), "revisar": False})
    c.pop("valor_registrado", None)
    return c, True


def volver_a_ofrecer(db, cobro_id: str) -> dict:
    """Un cobro rechazado vuelve a pendiente (lo decide una persona en la app).
    No hace commit."""
    from app.models.integracion import CobroAlErp

    lease_id, anio, mes = leer_id_de_cobro(cobro_id)
    fila = db.query(CobroAlErp).filter(CobroAlErp.lease_id == lease_id,
                                       CobroAlErp.periodo == f"{anio}-{mes:02d}").first()
    if fila is None or fila.estado != "rechazado":
        raise Choca("Sólo un cobro que tu ERP rechazó se vuelve a ofrecer.")
    db.delete(fila)
    db.flush()
    return {"id": cobro_id, "estado": "pendiente"}


def cobros_para_la_app(db, sede: str | None) -> list[dict]:
    """Para la columna «Cobro en tu ERP» de Contratos: por contrato, el cobro
    MÁS RECIENTE que se le ofrece (o se le ofrecería) al ERP: el del mes en
    curso y, si no hay (un contrato por ventas), el último mes con corte
    cargado, hasta seis meses atrás."""
    from app.fechas import hoy

    d = hoy()
    meses = []
    a, m = d.year, d.month
    for _ in range(7):
        meses.append((a, m))
        a, m = (a, m - 1) if m > 1 else (a - 1, 12)
    fuera: dict[int, dict] = {}
    for anio, mes in meses:
        for c in _con_estado(db, calcular_cobros(db, anio, mes, sede=sede), anio, mes):
            if c["lease_id"] in fuera:
                continue
            fuera[c["lease_id"]] = {
                "id": c["id"], "lease_id": c["lease_id"], "periodo": c["periodo"], "valor": c["valor"],
                "tipo": c["tipo"], "estado": c["estado"], "documento": c["documento"], "motivo": c["motivo"],
                "revisar": c["revisar"], "falta_nit": not c["proveedor"]["nit"], "supplier_id": c["supplier_id"],
                "proveedor": c["proveedor"]["nombre"],
            }
    return list(fuera.values())


# ─── El estado (la tarjeta y GET /estado) ────────────────────────────────────

def estado_de_lo_recibido(db) -> dict:
    from sqlalchemy import func

    from app.fechas import hoy
    from app.models.integracion import CobroAlErp, ProductoDelErp, VentaDelErp

    # Lo que llegó por la API (lo leído de Siesa tiene su propio estado).
    api_p = ProductoDelErp.origen.is_(None)
    api_v = VentaDelErp.origen.is_(None)
    activos = db.query(func.count(ProductoDelErp.id)).filter(api_p, ProductoDelErp.activo.is_(True)).scalar() or 0
    total = db.query(func.count(ProductoDelErp.id)).filter(api_p).scalar() or 0
    ultimo_producto = db.query(func.max(ProductoDelErp.actualizado_en)).filter(api_p).scalar()
    ultima_venta = db.query(func.max(VentaDelErp.recibido_en)).filter(api_v).scalar()
    ultima_fecha = db.query(func.max(VentaDelErp.fecha)).filter(api_v).scalar()
    d = hoy()
    periodo = f"{d.year}-{d.month:02d}"
    por_estado = dict(db.query(CobroAlErp.estado, func.count(CobroAlErp.id))
                      .filter(CobroAlErp.periodo == periodo).group_by(CobroAlErp.estado).all())
    return {
        "productos": {"activos": int(activos), "total": int(total), "ultimo_recibido_en": _iso(ultimo_producto)},
        "ventas": {"ultimo_recibido_en": _iso(ultima_venta),
                   "ultima_fecha": ultima_fecha.isoformat() if ultima_fecha else None},
        "cobros_del_mes": {"periodo": periodo, "registrados": int(por_estado.get("registrado", 0)),
                           "rechazados": int(por_estado.get("rechazado", 0))},
    }


# ─── La colección de Postman ─────────────────────────────────────────────────

def ruta_de_la_coleccion():
    from pathlib import Path

    return Path(__file__).resolve().parent.parent / "integracion" / "recabra.postman_collection.json"
