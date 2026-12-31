"""La sede de ejemplo: para recorrer la app con contratos ya hechos (2026-11-23).

Un supermercado que nace en plan gratis no puede hacer contratos, así que sin
esto Contratos, Indicadores, Montajes y Pendientes se verían vacíos. Al fundarse
recibe UNA sede, ``EJEMPLO``, con muebles, proveedores y marcas «de ejemplo»
(genéricos: ningún nombre de empresa real), contratos en distintos estados
—vigente, por vencer, vencido, firmado a futuro, reserva, por participación— y
montajes. Las fechas son relativas al día de la siembra (el de Colombia).

**Cómo se siembra.** Nada de filas armadas a mano para lo comercial: cada
contrato y cada reserva pasan por ``services/vender.guardar``, que es lo que
corre detrás de «Guardar contrato» —la misma revisión contra el plano, los
mismos candados, las mismas filas—. No pasa por las RUTAS, así que la compuerta
del plan gratis no la frena (la compuerta es de las rutas: ``app/plan.py``). El
plano es la fila de ``layout_snapshots`` que escribiría el primer guardado.

**Las reglas del ejemplo** (decisiones del dueño):

· **No manda un solo correo.** Sus proveedores no tienen correo y
  ``contacts.recipients_for`` no devuelve a nadie para esta sede; los caminos
  que escriben a un correo tecleado (la guía de montaje) la rechazan.
· **No cuenta** en las métricas de la plataforma ni en la cobranza
  (``plataforma_metricas``, ``plataforma_detalle``: ``sin_el_ejemplo``).
· **Se borra con un botón** («Borrar la sede de ejemplo»), DE VERDAD: no va a
  la papelera ni deja contratos cerrados en el historial. ``borrar`` recorre las
  claves foráneas del modelo desde los espacios de la sede, así que una tabla
  nueva que cuelgue de un contrato se borra sola; lo que se enlaza por nombre
  de sede (sin clave foránea) está en ``TABLAS_POR_SEDE`` y
  ``tests/test_sede_de_ejemplo.py`` falla si aparece otra tabla con columna
  ``sede`` sin decidir.
· **Sus contratos no se editan en plan gratis**: la compuerta, como cualquiera.

Dónde queda anotado que la sede es de ejemplo: ``app_config``, clave
``sede_de_ejemplo`` (JSON: la sede, los ids de sus proveedores y el día). Sin
esa clave no hay ejemplo: Galerías y todo cliente de antes no la tienen.
"""
from __future__ import annotations

import json
import logging
import struct
import zlib
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import Base
from app.fechas import hoy
from app.models.models import AppConfig, LayoutSnapshot, LeaseFile, MountConfirmation, Space, SpaceFile, Supplier
from app.services.meses import _sumar_meses, al_peso, meses_entre

log = logging.getLogger("recabra.ejemplo")

SEDE = "EJEMPLO"
CLAVE = "sede_de_ejemplo"
#: Lo que queda al borrarla: el nombre que tuvo. Ver `es_resto_del_ejemplo`.
CLAVE_BORRADA = "sede_de_ejemplo_borrada"
ACTOR = "sistema:ejemplo"
#: Con qué empieza el `id` de cada mueble sembrado: lo que distingue al plano
#: del ejemplo de uno que el supermercado dibuje en una sede del mismo nombre.
PREFIJO_DE_ID = "ejemplo-"

#: Las claves de ``app_config`` que el primer guardado de un plano toca
#: (``routers/layout.py``; un servicio no importa de un router).
SEDES_KEY = "layout_sedes"
SETTINGS_UPDATED_KEY = "layout_settings_updated_at"
RATES_KEY = "layout_reference_rates"
RATES_UPDATED_KEY = "layout_reference_rates_updated_at"

#: Tablas que se enlazan a la sede por su NOMBRE, sin clave foránea: lo que
#: ``borrar`` saca además de lo que cuelga de los espacios. ``audit_log`` no
#: está: la bitácora del supermercado no se reescribe.
TABLAS_POR_SEDE = ("layout_snapshots", "mount_confirmations", "planogramas", "destinos",
                   "renumeracion_nombres", "sedes_en_papelera", "archived_spaces", "spaces",
                   # Las ventas que el ERP haya mandado a nombre de la sede de
                   # ejemplo (integración con el ERP, 2026-11-26): son de ella.
                   "ventas_del_erp",
                   # Su centro de operación de Siesa, si alguien la emparejó
                   # (conector Siesa, 2026-11-30).
                   "siesa_sedes",
                   # Las ventas de varios muebles hechas en ella (etapa 4): sus
                   # líneas cuelgan de la venta y de sus contratos.
                   "ventas",
                   # Los avisos de quien monta de la sede de ejemplo (ronda 17).
                   "avisos_de_quien_monta")

#: Las tarifas de referencia de la sede de ejemplo (sólo de ella: ``by_sede``;
#: las generales del supermercado quedan vacías para que cargue las suyas).
TARIFAS = {"gondola": 450_000, "punta": 600_000, "nevera_puertas": 1_400_000}

#: Proveedores y marcas genéricos. Ningún nombre de empresa real.
PROVEEDORES = {
    "galletas": ("Galletas (ejemplo)", "Marca de ejemplo · Galletas"),
    "bebidas": ("Bebidas (ejemplo)", "Marca de ejemplo · Bebidas"),
    "cafe": ("Café (ejemplo)", "Marca de ejemplo · Café"),
    "aseo": ("Aseo (ejemplo)", "Marca de ejemplo · Aseo"),
    "snacks": ("Snacks (ejemplo)", "Marca de ejemplo · Snacks"),
    "lacteos": ("Lácteos (ejemplo)", "Marca de ejemplo · Lácteos"),
}
NOTA = "Contrato de ejemplo: no es de un proveedor real."


def se_siembra() -> bool:
    """``SEDE_DE_EJEMPLO=0`` apaga la siembra (el supermercado nace sin sede de
    ejemplo). Prendida por defecto."""
    import os

    return (os.getenv("SEDE_DE_EJEMPLO") or "1").strip().lower() not in ("0", "false", "no", "off")


# ─── ¿Cuál es la sede de ejemplo? ─────────────────────────────────────────────

# `app_config`, leído y escrito acá mismo (lo de `auth.get_config`): este módulo
# lo cargan las cuentas de la plataforma, que no tienen por qué arrastrar
# `app.auth` (y su `JWT_SECRET`) para preguntar por una sede.

def get_config(db: Session, clave: str) -> Optional[str]:
    fila = db.query(AppConfig).filter(AppConfig.key == clave).first()
    return fila.value if fila is not None else None


def set_config(db: Session, clave: str, valor: str) -> None:
    fila = db.query(AppConfig).filter(AppConfig.key == clave).first()
    if fila is not None:
        fila.value = valor
    else:
        db.add(AppConfig(key=clave, value=valor))


def _marca(db: Session) -> dict:
    try:
        dato = json.loads(get_config(db, CLAVE) or "{}")
    except (ValueError, TypeError):
        return {}
    return dato if isinstance(dato, dict) else {}


def nombre(db: Session) -> Optional[str]:
    """El nombre de la sede de ejemplo de este supermercado, o ``None``."""
    sede = _marca(db).get("sede")
    return sede.strip().upper() if isinstance(sede, str) and sede.strip() else None


def es_de_ejemplo(db: Session, sede: Optional[str]) -> bool:
    if not sede:
        return False
    ejemplo = nombre(db)
    return ejemplo is not None and sede.strip().upper() == ejemplo


def sin_el_ejemplo(db: Session):
    """La condición para una consulta que une ``Space``: fuera lo de la sede de
    ejemplo. ``None`` si este supermercado no tiene (no hay nada que filtrar).
    Para las cuentas de la plataforma, que no la cuentan."""
    ejemplo = nombre(db)
    if ejemplo is None:
        return None
    return func.upper(func.trim(func.coalesce(Space.sede, ""))) != ejemplo


def es_resto_del_ejemplo(db: Session, sede: Optional[str], fixtures) -> bool:
    """¿Este plano que quiere CREAR una sede es la copia vieja del ejemplo que
    ya se borró? Otra pestaña u otro computador que todavía la tiene guardada
    la volvería a subir sola (el navegador siembra en el servidor las sedes que
    éste «no conoce»), y la sede de ejemplo resucitaría sin sus contratos y sin
    su marca. Se reconoce por el nombre que tuvo y por los ``id`` de los
    muebles sembrados; una sede propia con ese nombre, dibujada a mano, pasa."""
    try:
        borrada = json.loads(get_config(db, CLAVE_BORRADA) or "{}")
    except (ValueError, TypeError):
        return False
    nombre_de_antes = borrada.get("sede") if isinstance(borrada, dict) else None
    if not nombre_de_antes or (sede or "").strip().upper() != nombre_de_antes:
        return False
    return any(isinstance(f, dict) and str(f.get("id") or "").startswith(PREFIJO_DE_ID) for f in (fixtures or []))


def fuera_el_ejemplo(db: Session, consulta):
    """``consulta`` (que une ``Space``) sin las filas de la sede de ejemplo."""
    condicion = sin_el_ejemplo(db)
    return consulta if condicion is None else consulta.filter(condicion)


def estado(db: Session) -> dict:
    """Para la pantalla: si hay sede de ejemplo y cómo se llama."""
    marca = _marca(db)
    sede = nombre(db)
    return {"sede": sede, "sembrada_el": marca.get("sembrada_el") if sede else None}


# ─── La imagen de ejemplo (sin librerías: un PNG a mano) ──────────────────────

def _png(ancho: int, alto: int, fila_de) -> bytes:
    def trozo(tipo: bytes, datos: bytes) -> bytes:
        return struct.pack(">I", len(datos)) + tipo + datos + struct.pack(">I", zlib.crc32(tipo + datos) & 0xFFFFFFFF)

    crudo = b"".join(b"\x00" + fila_de(y) for y in range(alto))
    return (b"\x89PNG\r\n\x1a\n" + trozo(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0))
            + trozo(b"IDAT", zlib.compress(crudo, 9)) + trozo(b"IEND", b""))


def imagen_de_ejemplo(color: tuple[int, int, int] = (129, 140, 248)) -> bytes:
    """Un dibujo esquemático de un mueble con entrepaños y bloques de producto,
    en el color pedido. Es un DIBUJO, a propósito: nada que parezca la foto de
    una tienda o de un producto de verdad."""
    ancho, alto = 480, 360
    fondo, marco, estante = (243, 244, 246), (55, 65, 81), (156, 163, 175)
    claro = tuple(min(255, c + 60) for c in color)

    def fila(y: int) -> bytes:
        if y < 24 or y >= alto - 24:
            return bytes(fondo) * ancho
        px = bytearray()
        en_estante = (y - 24) % 78 >= 70
        for x in range(ancho):
            if x < 40 or x >= ancho - 40:
                px += bytes(fondo)
            elif x < 46 or x >= ancho - 46 or y < 30 or y >= alto - 30:
                px += bytes(marco)
            elif en_estante:
                px += bytes(estante)
            elif (y - 24) % 78 < 14:
                px += bytes(fondo)
            else:
                px += bytes(color if ((x - 46) // 44) % 2 == 0 else claro) if (x - 46) % 44 < 40 else bytes(fondo)
        return bytes(px)

    return _png(ancho, alto, fila)


# ─── El plano ─────────────────────────────────────────────────────────────────

def _mueble(code: str, tipo: str, label: str, cx: float, cz: float, w: float, d: float, h: float,
            rot: float = 0.0, **extra) -> dict:
    return {"id": f"{PREFIJO_DE_ID}{code}", "code": code, "sede": SEDE, "type": tipo, "label": label,
            "cx": cx, "cz": cz, "rotY": rot, "w": w, "d": d, "h": h, **extra}


def muebles() -> list[dict]:
    """Una sala chica y ordenada: cuatro góndolas dobles con sus puntas, una
    góndola de la casa (no se vende) y una nevera contra la pared."""
    import math

    v = math.pi / 2
    doble = dict(gondolaType="double", color="#818cf8")
    fuera = [
        _mueble("GON-09", "gondola", "Góndola de la casa", 20.0, 2.7, 11.6, 1.2, 1.8, rentable=False, **doble),
        _mueble("GON-01", "gondola", "Góndola doble", 9.2, 10.32, 7.2, 1.6, 1.8, v,
                partes={"division": "participacion"}, **doble),
    ]
    for i, x in enumerate([15.6, 22.0, 28.4]):
        fuera.append(_mueble(f"GON-0{i + 2}", "gondola", "Góndola doble", x, 10.32, 7.2, 1.6, 1.8, v, **doble))
    for i, x in enumerate([9.2, 15.6, 22.0, 28.4]):
        fuera.append(_mueble(f"PUN-0{2 * i + 1}", "punta", "Punta de góndola", x, 5.96, 1.6, 1.0, 1.8))
        fuera.append(_mueble(f"PUN-0{2 * i + 2}", "punta", "Punta de góndola", x, 14.68, 1.6, 1.0, 1.8))
    fuera.append(_mueble("NEV-01", "nevera_puertas", "Nevera de puertas", 37.5, 10.8, 10.4, 1.3, 2.1, v,
                         partes={"division": "participacion"}))
    return fuera


# ─── Sembrar ──────────────────────────────────────────────────────────────────

def _plazo(hasta: date, meses: int) -> tuple[date, date]:
    """Un plazo de ``meses`` meses enteros que termina ``hasta``."""
    return _sumar_meses(hasta + timedelta(days=1), -meses), hasta


def _desde(desde: date, meses: int) -> tuple[date, date]:
    return desde, _sumar_meses(desde, meses) - timedelta(days=1)


def _linea(espacio: str, al_mes: int, desde: date, hasta: date) -> dict:
    return {"espacio": f"{SEDE}-{espacio}", "valor": al_peso(al_mes * meses_entre(desde, hasta)),
            "modo_precio": "mensual", "valor_tecleado": al_mes}


def _porcentaje(cara: str, pb: int, al_mes: int, desde: date, hasta: date) -> dict:
    return {"participacion": {"cara": f"{SEDE}-{cara}", "puntos_basicos": pb, "renueva": None},
            "valor": al_peso(al_mes * meses_entre(desde, hasta)), "modo_precio": "mensual", "valor_tecleado": al_mes}


def _pedidos(dia: date) -> list[dict]:
    """Los contratos y las reservas del ejemplo, relativos a ``dia``."""
    def pedido(quien: str, plazo: tuple[date, date], lineas, tipo: str = "contrato", caduca: Optional[date] = None):
        proveedor, marca = PROVEEDORES[quien]
        desde, hasta = plazo
        return {"sede": SEDE, "proveedor": proveedor, "correo": None, "marca": marca, "nota": NOTA,
                "desde": desde, "hasta": hasta, "tipo": tipo, "caduca": caduca, "cobro": {"modo": "fijo"},
                "lineas": [hacer(desde, hasta) for hacer in lineas]}

    def entero(espacio: str, al_mes: int):
        return lambda d, h: _linea(espacio, al_mes, d, h)

    def parte(cara: str, pb: int, al_mes: int):
        return lambda d, h: _porcentaje(cara, pb, al_mes, d, h)

    vigente = _plazo(dia + timedelta(days=118), 6)        # corre hace ~2 meses
    largo = _plazo(dia + timedelta(days=200), 12)
    return [
        # Vigentes.
        pedido("galletas", vigente, [entero("PUN-01", 600_000)]),
        pedido("bebidas", _plazo(dia + timedelta(days=150), 6), [entero("PUN-02", 620_000), entero("GON-02", 450_000)]),
        # Por vencer (dentro de 30 días).
        pedido("cafe", _plazo(dia + timedelta(days=12), 6), [entero("PUN-03", 600_000)]),
        pedido("aseo", _plazo(dia + timedelta(days=25), 3), [entero("PUN-04", 580_000)]),
        # Vencido: terminó hace veinte días; la punta está libre.
        pedido("snacks", _plazo(dia - timedelta(days=20), 6), [entero("PUN-05", 600_000)]),
        # Firmado, todavía no arranca.
        pedido("lacteos", _desde(dia + timedelta(days=15), 6), [entero("GON-04", 470_000)]),
        # Por participación: porcentajes de una cara.
        pedido("galletas", largo, [parte("GON-01", 4000, 180_000)]),
        pedido("snacks", vigente, [parte("GON-01", 3000, 135_000)]),
        pedido("aseo", largo, [parte("GON-01-B", 10000, 450_000)]),
        pedido("lacteos", largo, [parte("NEV-01", 5000, 700_000)]),
        # Reservas: una punta entera y un porcentaje, con su fecha de caducidad.
        pedido("lacteos", _desde(dia + timedelta(days=10), 3), [entero("PUN-06", 600_000)],
               tipo="reserva", caduca=dia + timedelta(days=7)),
        pedido("cafe", _desde(dia + timedelta(days=5), 6), [parte("GON-01", 2000, 90_000)],
               tipo="reserva", caduca=dia + timedelta(days=5)),
    ]


def sembrar(db: Session, dia: Optional[date] = None) -> dict:
    """Crea la sede de ejemplo en la base de ESTE supermercado. No hace commit.

    No siembra dos veces ni encima de algo: si el supermercado ya tiene una
    sede de ejemplo, o ya existe una sede ``EJEMPLO`` suya, no toca nada."""
    from app.models.vender import MontajePendiente
    from app.services import vender

    if nombre(db) is not None:
        return {"sembrada": False, "motivo": "ya_tiene"}
    if db.query(LayoutSnapshot.id).filter(func.upper(LayoutSnapshot.sede) == SEDE).first() is not None:
        return {"sembrada": False, "motivo": "sede_ocupada"}
    dia = dia or hoy()
    ahora = datetime.now(timezone.utc)

    # 1. El plano y la lista de sedes, como el primer guardado.
    db.add(LayoutSnapshot(sede=SEDE, fixtures_json=json.dumps(muebles())))
    try:
        sedes = json.loads(get_config(db, SEDES_KEY) or "[]")
    except (ValueError, TypeError):
        sedes = []
    if not isinstance(sedes, list):
        sedes = []
    if SEDE not in sedes:
        set_config(db, SEDES_KEY, json.dumps([*sedes, SEDE]))
        set_config(db, SETTINGS_UPDATED_KEY, ahora.isoformat())

    # 2. Sus tarifas de referencia: sólo las de esta sede.
    try:
        tarifas = json.loads(get_config(db, RATES_KEY) or "{}")
    except (ValueError, TypeError):
        tarifas = {}
    if not isinstance(tarifas, dict):
        tarifas = {}
    por_sede = tarifas.get("by_sede") if isinstance(tarifas.get("by_sede"), dict) else {}
    set_config(db, RATES_KEY, json.dumps({"default": tarifas.get("default") or {},
                                          "by_sede": {**por_sede, SEDE: dict(TARIFAS)}}))
    set_config(db, RATES_UPDATED_KEY, ahora.isoformat())
    db.flush()

    # 3. Contratos y reservas, por el mismo camino que «Guardar contrato».
    antes = {i for (i,) in db.query(Supplier.id).all()}
    lease_de: dict[str, int] = {}
    for p in _pedidos(dia):
        hecho = vender.guardar(db, p, ACTOR)
        for c in hecho.contratos:
            lease_de[c["espacio"]] = c["lease_id"]
    proveedores = sorted({i for (i,) in db.query(Supplier.id).all()} - antes)

    # 4. Planometrías y montajes de algunos, para que Montajes y Pendientes
    #    tengan de todo: montado con foto, «no se pudo», con planometría y sin
    #    montar todavía, y sin planometría (queda en Pendientes).
    from app.routers.mounts import MOUNT_FILE_PREFIX

    def planometria(codigo: str, color) -> None:
        lease_id = lease_de[f"{SEDE}-{codigo}"]
        datos = imagen_de_ejemplo(color)
        db.add(LeaseFile(lease_id=lease_id, kind="planometria", filename="planometria-de-ejemplo.png",
                         content_type="image/png", size=len(datos), data=datos, subido_por="RECABRA (ejemplo)"))
        # El aviso de montaje «ya salió»: no queda esperando para mandar nada.
        db.query(MontajePendiente).filter(MontajePendiente.lease_id == lease_id).delete(synchronize_session=False)

    def montaje(codigo: str, estado_: str, hace_dias: int, color=None, motivo=None, nota=None) -> None:
        completo = f"{SEDE}-{codigo}"
        file_id = None
        if color is not None:
            space = db.query(Space).filter(Space.code == completo).first()
            datos = imagen_de_ejemplo(color)
            foto = SpaceFile(space_id=space.id, filename=f"{MOUNT_FILE_PREFIX}{completo}--foto-de-ejemplo.png",
                             content_type="image/png", size=len(datos), data=datos)
            db.add(foto)
            db.flush()
            file_id = foto.id
        db.add(MountConfirmation(space_code=completo, sede=SEDE, estado=estado_, motivo=motivo, nota=nota,
                                 file_id=file_id, reportado_por="Persona de ejemplo", rol="worker",
                                 confirmado_en=ahora - timedelta(days=hace_dias)))

    planometria("PUN-01", (245, 158, 11))
    planometria("PUN-02", (59, 130, 246))
    planometria("PUN-03", (120, 53, 15))
    planometria("PUN-04", (16, 185, 129))
    montaje("PUN-01", "montado", 40, color=(245, 158, 11))
    montaje("PUN-03", "montado", 90, color=(120, 53, 15))
    montaje("PUN-04", "no_montado", 3, motivo="sin_material", nota="Ejemplo: el exhibidor del proveedor no llegó.")

    set_config(db, CLAVE, json.dumps({"sede": SEDE, "proveedores": proveedores, "sembrada_el": dia.isoformat()}))
    db.flush()
    return {"sembrada": True, "sede": SEDE, "contratos": len(lease_de), "proveedores": len(proveedores)}


# ─── Borrar ───────────────────────────────────────────────────────────────────

def _pk_unica(tabla):
    cols = list(tabla.primary_key.columns)
    return cols[0] if len(cols) == 1 else None


def _juntar_hijos(db: Session, ids: dict[str, set]) -> None:
    """Desde las filas ya juntadas, baja por TODAS las claves foráneas del
    modelo hasta que no aparezca nada nuevo: los contratos de los espacios, las
    condiciones de los contratos, los archivos, los términos, las zonas…"""
    tablas = Base.metadata.tables
    cambio = True
    while cambio:
        cambio = False
        for tabla in tablas.values():
            pk = _pk_unica(tabla)
            if pk is None:
                continue
            for col in tabla.columns:
                for fk in col.foreign_keys:
                    padre = fk.column.table.name
                    pk_del_padre = _pk_unica(fk.column.table)
                    if not ids.get(padre) or pk_del_padre is None or fk.column.name != pk_del_padre.name:
                        continue
                    hallados = set()
                    lista = list(ids[padre])
                    for i in range(0, len(lista), 500):
                        hallados |= {f[0] for f in db.execute(select(pk).where(col.in_(lista[i:i + 500])))}
                    nuevos = hallados - ids.setdefault(tabla.name, set())
                    if nuevos:
                        ids[tabla.name] |= nuevos
                        cambio = True


def borrar(db: Session) -> dict:
    """Borra DE VERDAD la sede de ejemplo: el plano, sus espacios y todo lo que
    cuelga de ellos (contratos, reservas, participaciones, montajes, archivos),
    sus tarifas, sus proveedores de ejemplo que no se usen en otra cosa, y la
    marca. No hace commit. Devuelve qué se fue; sin sede de ejemplo, nada."""
    sede = nombre(db)
    if sede is None:
        return {"borrada": False}
    marca = _marca(db)
    tablas = Base.metadata.tables
    columna_sede = lambda t: func.upper(func.trim(func.coalesce(t.c.sede, "")))  # noqa: E731

    # 1. Las raíces: lo que dice el nombre de la sede.
    ids: dict[str, set] = {}
    for nombre_tabla in TABLAS_POR_SEDE:
        tabla = tablas[nombre_tabla]
        pk = _pk_unica(tabla)
        ids[nombre_tabla] = {f[0] for f in db.execute(select(pk).where(columna_sede(tabla) == sede))}
    # Los espacios archivados de la sede (si alguien la borró por el camino de
    # siempre antes de que existiera este): la fila de `spaces` es la suya.
    archivados = tablas["archived_spaces"]
    ids["spaces"] |= {f[0] for f in db.execute(
        select(archivados.c.space_id).where(columna_sede(archivados) == sede))}
    # Las fotos de los montajes cuelgan del espacio; por las dudas, también las
    # que el reporte nombra.
    montajes = tablas["mount_confirmations"]
    ids.setdefault("space_files", set()).update(
        f[0] for f in db.execute(select(montajes.c.file_id).where(columna_sede(montajes) == sede)) if f[0])

    # 2. Todo lo que cuelga, por las claves foráneas.
    _juntar_hijos(db, ids)

    # 3. Los proveedores de ejemplo que no quedan en nada más.
    de_ejemplo = {int(i) for i in (marca.get("proveedores") or []) if isinstance(i, int)}
    en_uso = set()
    for tabla in tablas.values():
        pk = _pk_unica(tabla)
        for col in tabla.columns:
            if any(fk.column.table.name == "suppliers" for fk in col.foreign_keys) and de_ejemplo:
                consulta = select(col).where(col.in_(de_ejemplo))
                propios = ids.get(tabla.name)
                if propios and pk is not None:
                    consulta = consulta.where(pk.notin_(propios))
                en_uso |= {f[0] for f in db.execute(consulta)}
    ids["suppliers"] = de_ejemplo - en_uso

    # 4. Borrar, hijos antes que padres.
    cuenta = {}
    for tabla in reversed(Base.metadata.sorted_tables):
        propios = ids.get(tabla.name)
        pk = _pk_unica(tabla)
        if not propios or pk is None:
            continue
        lista = list(propios)
        n = 0
        for i in range(0, len(lista), 500):
            n += db.execute(tabla.delete().where(pk.in_(lista[i:i + 500]))).rowcount or 0
        cuenta[tabla.name] = n

    # 5. La lista de sedes, sus tarifas y la marca.
    ahora = datetime.now(timezone.utc)
    try:
        sedes = json.loads(get_config(db, SEDES_KEY) or "[]")
    except (ValueError, TypeError):
        sedes = []
    if isinstance(sedes, list) and any(isinstance(s, str) and s.strip().upper() == sede for s in sedes):
        set_config(db, SEDES_KEY, json.dumps([s for s in sedes if not (isinstance(s, str) and s.strip().upper() == sede)]))
        set_config(db, SETTINGS_UPDATED_KEY, ahora.isoformat())
    try:
        tarifas = json.loads(get_config(db, RATES_KEY) or "{}")
    except (ValueError, TypeError):
        tarifas = {}
    if isinstance(tarifas, dict) and isinstance(tarifas.get("by_sede"), dict) and sede in tarifas["by_sede"]:
        tarifas["by_sede"] = {k: v for k, v in tarifas["by_sede"].items() if k != sede}
        set_config(db, RATES_KEY, json.dumps(tarifas))
        set_config(db, RATES_UPDATED_KEY, ahora.isoformat())
    db.query(AppConfig).filter(AppConfig.key == CLAVE).delete(synchronize_session=False)
    db.flush()
    set_config(db, CLAVE_BORRADA, json.dumps({"sede": sede, "en": ahora.isoformat()}))
    db.flush()
    db.expire_all()
    log.info("Sede de ejemplo borrada: %s", ", ".join(f"{k}={v}" for k, v in sorted(cuenta.items())))
    return {"borrada": True, "sede": sede, "contratos": cuenta.get("space_leases", 0),
            "espacios": cuenta.get("spaces", 0), "proveedores": cuenta.get("suppliers", 0)}
