"""Carga masiva de contratos desde una planilla.

El caso real: la temporada se negocia en una reunión y queda en un Excel con
cuarenta filas. Cargarlas de a una por el mapa es media tarde de trabajo y, peor,
media tarde de oportunidades de equivocarse.

Dos pasos a propósito, ``validar`` y ``confirmar``:

· **validar** no escribe nada. Devuelve un veredicto por fila —qué mueble
  resolvió, qué le falta, con qué choca— para que la revisión ocurra ANTES de
  crear cuarenta contratos y disparar los correos. Una importación a ciegas que
  sale mal no se deshace con un botón.
· **confirmar** vuelve a validar (la base pudo cambiar entre un paso y el otro)
  y crea sólo lo que pasa.

El archivo lo lee el navegador con la librería de Excel que la app ya usa, así
que acá entra JSON plano: el servidor no aprende a abrir hojas de cálculo, y de
paso el mismo endpoint sirve para un CSV o para lo que venga después.

**Más estricto que el alta de a uno, a propósito.** Ahí un código sin mueble en
el plano se acepta —hay filas sembradas y muebles borrados después del contrato—
pero un código que no existe en una planilla de cuarenta filas es un error de
tipeo, y crearlo callado deja un contrato colgado de un espacio fantasma que
nadie va a montar.
"""

from collections import defaultdict
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from html import escape
from typing import Callable, Optional
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import create_mount_token, dias_del_enlace_de_montaje, require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.models.models import SpaceLease, Supplier
from app.models.vender import CondicionesDeContrato
from app.routers.layout import reference_rates_raw
from app.plan import exige_plan_pago
from app.services import sede_de_ejemplo
from app.services.layout_lookup import (
    Ambiguedad, Colision, PlanoIndexado, codigo_para_leer, contratos_que_chocan, describe_location, frase_de_choque, frase_tomada,
    motivo_para_no_vender_parte, sin_prefijo_de_sede,
)
from app.services.alta_de_contrato import (
    cache_de_proveedores, escribir_contrato, espacio_para, proveedor_por_nombre,
)
from app.services.catalogo_muebles import nombre_vigente, tipo_de_tarifa
from app.services.bitacora import anotar
from app.services.candado import tomar_candados
from app.services.fichas_propias import tarifas_propias
from app.services.meses import meses_entre
from app.services.partes import (
    cantidad_de, chocan, es_division, es_participacion, partir_codigo, referencia_de_espacio, texto_de_parte,
    texto_para_montar,
)
from app.services.importar_del_plano import caras_con_participaciones
from app.services.montajes_pendientes import ids_pendientes
from app.services.participaciones import bloqueo_por_participaciones, codigo_cara
from app.services.renumeracion import Rastreador
from app.schemas.spaces import AvisosContrato
from app.services.condiciones import ETIQUETA_DEL_VALOR, condiciones_de, texto_del_total, texto_del_valor
from app.services.contacts import recipients_for
from app.schemas.pesos import PesosOpcional
from app.services.mailer import (
    app_base_url, correo_configurado, fecha_de_correo, format_cop, html_de_montaje, html_shell, send_mail_to_bg,
)
from app.services.cola_de_correos import encolar_correo

router = APIRouter(prefix="/leases/bulk", tags=["carga masiva"])

#: Tope de filas por archivo. No es una limitación técnica sino de revisión: una
#: planilla de mil filas no se revisa en pantalla, y aprobar a ciegas es lo que
#: los dos pasos existen para evitar.
MAX_FILAS = 300

OK, AVISO, ERROR = "ok", "aviso", "error"


# ─── Entrada y salida ─────────────────────────────────────────────────────────

class FilaIn(BaseModel):
    #: Número de fila en la planilla ORIGINAL, con encabezado incluido, para que
    #: el mensaje diga "fila 14" y esa sea la fila 14 del Excel del usuario.
    fila: int
    espacio: str = ""
    sede: Optional[str] = None
    proveedor: str = ""
    correo: Optional[str] = None
    marca: Optional[str] = None
    #: En la PLANILLA, lo de cada MES (decisión del dueño, 2026-10-26): el total
    #: es ese valor × los meses. En los demás caminos que reusan `_revisar`
    #: (Vender, reservas, editar), el total del contrato, como siempre. En pesos
    #: enteros (auditoría P2-11): `1234.5` entra como `1235`.
    valor: PesosOpcional = None
    #: ISO. El navegador ya resolvió el formato de la celda —fecha de Excel,
    #: dd/mm/aaaa, aaaa-mm-dd— porque es donde está el archivo.
    desde: Optional[str] = None
    hasta: Optional[str] = None
    nota: Optional[str] = None


class LoteIn(BaseModel):
    #: Sede por defecto para las filas que no traen la suya.
    sede: Optional[str] = None
    filas: list[FilaIn] = Field(default_factory=list)


class FilaOut(BaseModel):
    fila: int
    estado: str
    mensajes: list[str] = Field(default_factory=list)
    #: Lo que el servidor entendió, para que la revisión sea sobre lo resuelto y
    #: no sobre lo que la persona cree que escribió.
    codigo: Optional[str] = None
    nombre: Optional[str] = None
    #: El nombre con el que el plano DIBUJA el mueble resuelto, cuando alguien se
    #: lo puso a mano y no es su código. None cuando el mueble se dibuja con su
    #: propio código, que es el caso normal.
    #:
    #: Sin esto la revisión no puede mostrar el desvío: ``codigo`` repite lo que
    #: la persona tecleó con la sede antepuesta y ``nombre`` es el label del tipo
    #: —«Impulsador de marca» para los once impulsadores—, así que los dos campos
    #: son idénticos para el mueble correcto y para el equivocado.
    nombre_dibujado: Optional[str] = None
    sede: Optional[str] = None
    proveedor: Optional[str] = None
    marca: Optional[str] = None
    correo: Optional[str] = None
    #: El TOTAL del contrato, lo que se guarda (`monthly_rent`).
    valor: Optional[float] = None
    #: Sólo la planilla: lo de cada mes, tal como vino, y los meses del
    #: contrato (``meses_entre``). ``valor`` = ``al_peso(valor_mes × meses)``.
    valor_mes: Optional[float] = None
    meses: Optional[float] = None
    desde: Optional[str] = None
    hasta: Optional[str] = None
    nota: Optional[str] = None
    dias: Optional[int] = None
    referencia: Optional[float] = None
    #: El proveedor todavía no existe en la base y se va a crear. Vale avisarlo:
    #: "Nutresa" y "NUTRESA S.A." son dos proveedores distintos para el sistema.
    proveedor_nuevo: bool = False
    #: El contrato que quedó creado, en la respuesta de /confirmar. La pantalla
    #: lo necesita para colgarle la planometría, que existe recién después de
    #: que el contrato existe. Al validar es siempre None.
    lease_id: Optional[int] = None
    #: Si el espacio es una parte (``NEV-03-PU2``), cuál, dicho para quien la
    #: monta: «Puerta 2 de 3, contando de izquierda a derecha mirando el
    #: frente». Va en los tres correos. ``None`` es la cara entera.
    parte: Optional[str] = None


class LoteOut(BaseModel):
    filas: list[FilaOut]
    ok: int
    avisos: int
    errores: int


class ConfirmadoOut(BaseModel):
    creados: int
    omitidos: int
    filas: list[FilaOut]
    #: A quién se le avisó, de verdad.
    #:
    #: La planilla no lo usaba —carga cuarenta contratos y se mira el resumen—
    #: pero el contrato multiespacio de la pantalla de Vender pasa por acá, y
    #: ahí cerrar la llamada creyendo que se le avisó al mercaderista, sin que
    #: haya salido un correo, es el modo de falla que vuelve inútil todo esto.
    #: Reporta lo ENCOLADO, no lo entregado.
    avisos: Optional[AvisosContrato] = None


# ─── Utilidades ───────────────────────────────────────────────────────────────

def _fecha(valor: Optional[str]) -> Optional[date]:
    if not valor:
        return None
    try:
        return datetime.strptime(str(valor).strip()[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def al_peso(v: float) -> float:
    """Redondeado al peso, con los medios hacia arriba: el ``Math.round`` con
    que Vender saca el total de «Al mes» para un valor positivo."""
    return float(Decimal(repr(float(v))).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _codigo_completo(espacio: str, sede: str) -> str:
    """``PUN-04`` + ``NAVE`` → ``NAVE-PUN-04``, sin duplicar el prefijo.

    La planilla puede traer el corto o el completo; en la reunión se habla del
    corto, y el corto se repite entre sedes.
    """
    code = (espacio or "").strip().upper()
    s = (sede or "").strip().upper()
    if not s or code.startswith(f"{s}-"):
        return code
    return f"{s}-{code}"


def _se_pisan(a_desde: date, a_hasta: date, b_desde: date, b_hasta: date) -> bool:
    """Inclusivo en los dos extremos, como todo el resto del proyecto: alguien
    tiene que desmontar una exhibición antes de armar la siguiente."""
    return a_desde <= b_hasta and a_hasta >= b_desde


def _tipo_de_tarifa(tipo: str) -> str:
    """La clave de tarifa de un tipo de mueble, del catálogo de muebles
    (``services/catalogo_muebles.py``): las dos caras de una góndola comparten
    la de ``gondola``."""
    return tipo_de_tarifa(tipo)


# ─── Los dos nombres de un mueble, dichos en castellano ───────────────────────

def _rechazo_ambiguo(a: Ambiguedad, sede: str) -> str:
    """El rechazo tiene que ofrecer LOS DOS CAMINOS, cada uno con su código completo.

    Antes terminaba en «Escribí el código completo del que quisiste», y seguir
    ese consejo era una trampa: quien mira la cajita que el plano rotula
    «IMP-08» escribe ``CIUDAD JARDIN-IMP-08``, que es el OTRO mueble —el que
    lleva ese código de verdad—, y el contrato entraba callado en el equivocado.
    Un mensaje que pide adivinar entre dos muebles que no nombra es tan mudo
    como no decir nada.

    Primero el que la persona probablemente quiso: el que el plano DIBUJA con el
    texto que tecleó. Es lo que estaba mirando cuando escribió la fila.
    """
    #: El del código no siempre se dibuja con su código: en la corrida renumerada
    #: de CIUDAD JARDIN, el mueble ``IMP-12`` se dibuja «IMP-08». Describirlo mal
    #: sería volver a mandar a la persona al mueble que no quería.
    el_del_codigo = (
        f"tiene ese código, aunque el plano lo dibuje «{a.nombre_tecleado}»"
        if a.nombre_tecleado
        else "se dibuja con su propio código"
    )
    return (
        f"«{a.texto}» es ambiguo en {sede}. "
        f"Escribe {a.codigo_dibujado} para el mueble que el plano dibuja «{a.texto}», "
        f"o {a.codigo_tecleado} para el que {el_del_codigo}."
    )


def _avisos_de_colision(c: Colision) -> list[str]:
    """La fila entra, pero el mueble tiene un gemelo de nombre: hay que decirlo.

    Es la categoría que esta pantalla ya tiene —«entra, pero se mira»— y es la
    correcta acá: los dos muebles son FÍSICAMENTE DISTINTOS y contratar los dos
    es legítimo, así que rechazar el código completo dejaría seis muebles de
    CIUDAD JARDIN imposibles de contratar y rompería la pantalla de Vender, que
    manda siempre el código completo.

    Cada aviso dice **qué se está por contratar** y **cuál es el otro**, los dos
    con su código completo. Cuando las dos direcciones se dan a la vez —el mueble
    ``IMP-12`` se dibuja «IMP-08», que es el código de otro, y su propio código
    «IMP-12» es el nombre dibujado de un tercero— el segundo aviso no repite el
    encabezado: la pantalla los junta en un solo párrafo y dos preámbulos
    idénticos se leen como ruido.
    """
    dibujo = (
        f"que el plano dibuja «{c.nombre_dibujado}»"
        if c.nombre_dibujado
        else "que se dibuja con su propio código"
    )
    mensajes: list[str] = []
    if c.otro_tiene_por_codigo_mi_nombre:
        mensajes.append(
            f"Ojo: este contrato va al mueble {c.codigo}, {dibujo}. Ese nombre es el "
            f"código de OTRO mueble de la sede: {c.otro_tiene_por_codigo_mi_nombre}."
        )
    if c.otro_se_dibuja_con_mi_codigo:
        if mensajes:
            mensajes.append(
                f"Y su código, «{c.corto}», es además el nombre con el que el plano "
                f"dibuja a un tercero: {c.otro_se_dibuja_con_mi_codigo}."
            )
        else:
            mensajes.append(
                f"Ojo: este contrato va al mueble {c.codigo}, {dibujo}. OTRO mueble de "
                f"la sede se dibuja «{c.corto}» y su código es "
                f"{c.otro_se_dibuja_con_mi_codigo}."
            )
    return mensajes


# ─── El corazón: revisar una tanda sin escribir nada ──────────────────────────

#: La planilla es sólo para muebles que se venden ENTEROS (decisión del dueño,
#: 2026-10-26): las partes y los porcentajes se venden en Vender, que los
#: dibuja y sabe cuánto queda de cada cara.
SOLO_ENTEROS = "La planilla es sólo para muebles que se venden enteros"


def _frase_participacion(codigo: str) -> str:
    """La frase de una fila con el código de una participación de cara
    (``GON-01-PC1``): existe, pero no se vende por acá."""
    return (f"«{codigo}» es una participación (un % de la cara). {SOLO_ENTEROS}: los porcentajes se "
            "venden en Contratos.")


def _frase_parte(codigo: str) -> str:
    """Una parte física (``NEV-03-PU2``, ``GON-05-TR3``, ``CAJ-04-BI1``)."""
    return f"«{codigo}» es una parte. {SOLO_ENTEROS}: las partes se venden en Contratos."


def _bloqueo(db: Session, caras_pc: set[str], sede: str, codigo: str, desde: date, hasta: date,
            excluir_termino: Optional[int] = None) -> Optional[str]:
    """``bloqueo_por_participaciones`` sólo si la cara de ``codigo`` tiene
    términos (``caras_pc``, de ``caras_con_participaciones``): así no relee el
    plano en cada una de las trescientas filas de una planilla. Se mira con la
    sede del mueble (la del código resuelto) y con la del plano, que pueden no
    coincidir en un plano viejo."""
    if not caras_pc:
        return None
    cara = partir_codigo(codigo).cara_entera
    if cara not in caras_pc and codigo_cara(sede, codigo) not in caras_pc:
        return None
    return bloqueo_por_participaciones(db, sede, codigo, desde, hasta, excluir_id=excluir_termino)


def _revisar(
    db: Session, lote: LoteIn, exigir_valor: bool = True, delante_del_proveedor: bool = False,
    excluir_lease: Optional[int] = None, excluir_termino: Optional[int] = None,
    planilla: bool = False,
) -> list[FilaOut]:
    """``planilla=True``: SÓLO los dos pasos de la planilla. El valor de cada
    fila es lo de cada MES (el total sale × los meses, la cuenta de Vender) y
    sólo entran muebles que se venden enteros: ni partes ni porcentajes.

    ``exigir_valor=False``: el guardado de Vender de un contrato que se cobra
    por un % de las ventas (``services/vender.py``), cuyo valor va en 0.

    ``delante_del_proveedor=True``: también Vender. Un choque se dice con UNA
    frase neutra (``frase_tomada``): sin distinguir un contrato de una reserva y
    con las fechas como se leen («2 nov»). Y sin comparar con la tarifa de
    referencia: ni «% por debajo» ni su monto, en ningún mensaje.

    ``excluir_lease`` / ``excluir_termino``: SÓLO «Editar contrato»
    (``services/editar_contrato.py``): el contrato que se edita (y, si era un
    porcentaje, su término) no choca consigo mismo. Ningún otro camino los
    pasa: la planilla y Vender siguen viendo todo."""
    if len(lote.filas) > MAX_FILAS:
        raise HTTPException(
            status_code=400,
            detail=f"La planilla trae {len(lote.filas)} filas y el tope es {MAX_FILAS}. "
                   "Pártela en varias: un archivo que no se puede revisar en pantalla "
                   "no se puede aprobar con criterio.",
        )

    rates = reference_rates_raw(db)
    #: Las tarifas de las fichas propias del supermercado (`cli:<clave>`),
    #: leídas una sola vez: cada fila que resuelve un mueble pregunta la suya.
    propios = tarifas_propias(db)
    #: Los muebles de todas las sedes, leídos una sola vez: cada fila pregunta
    #: tres cosas al plano y una planilla trae hasta trescientas.
    plano = PlanoIndexado(db)
    #: El registro de renumeraciones, también leído una sola vez: cada fila que
    #: no resuelve le pregunta lo mismo. No lee nada hasta que alguna pregunte.
    rastreador = Rastreador(db)
    proveedores = {
        (s.name or "").strip().lower(): s
        for s in db.query(Supplier).all()
    }
    #: Las caras con términos de participación, leídas una vez (ver `_bloqueo`).
    caras_pc = caras_con_participaciones(db)

    salida: list[FilaOut] = []
    #: Lo aceptado hasta ahora, para que dos filas del MISMO archivo no se
    #: vendan el mismo espacio en fechas que se pisan —ni la nevera entera y una
    #: de sus puertas—. Es el error más fácil de cometer en una planilla y el
    #: más difícil de ver leyéndola.
    tomados: list[tuple[str, date, date, int]] = []

    for fila in lote.filas:
        out = FilaOut(fila=fila.fila, estado=OK)
        errores: list[str] = []
        avisos: list[str] = []

        sede = (fila.sede or lote.sede or "").strip().upper()
        out.sede = sede or None
        codigo = _codigo_completo(fila.espacio, sede)
        out.codigo = codigo or None

        proveedor = (fila.proveedor or "").strip()
        out.proveedor = proveedor or None
        out.marca = (fila.marca or "").strip() or None
        out.correo = (fila.correo or "").strip() or None
        # Se guarda en el contrato (`notes`), que es donde vive desde que lo
        # comercial es de la base. Viaja de vuelta sólo para que la pantalla la
        # muestre en el previo, antes de confirmar: hubo un tiempo en que la
        # pantalla la escribía en el JSON del plano, y ya no.
        out.nota = (fila.nota or "").strip() or None

        # ── El espacio ────────────────────────────────────────────────────────
        fixture = None
        tecleado = (fila.espacio or "").strip()
        if not tecleado:
            # `_codigo_completo("", "NAVE")` devuelve «NAVE-», que no es el código
            # de nada: devolverlo como "lo que el servidor entendió" sería otro
            # eco que confirma un error en vez de mostrarlo.
            out.codigo = None
            errores.append("Falta el código del espacio.")
        elif not sede:
            # Sin sede el código queda corto, y el corto resolvía igual contra el
            # plano: la fila pasaba y creaba un Space nuevo —«IMP-08» al lado de
            # «CIUDAD JARDIN-IMP-08»— para el mismo mueble físico, cada uno ciego
            # al contrato del otro. Es una doble venta literal, sin nomenclatura
            # de por medio.
            errores.append(
                "Falta la sede: sin ella el código queda corto y crea un espacio nuevo."
            )
        else:
            # Primero la ambigüedad: si el texto calza dos muebles, cuál resolvió
            # el servidor es lo de menos, porque las dos respuestas son
            # defendibles y sólo una es la que la persona quiso.
            ambiguo = plano.ambiguedad(sede, tecleado)
            resuelto = None if ambiguo else plano.resolver(sede, tecleado)
            if ambiguo:
                errores.append(_rechazo_ambiguo(ambiguo, sede))
            elif resuelto is None:
                corto = sin_prefijo_de_sede(tecleado, sede)
                otras = [s for s in plano.sedes_con_codigo(corto) if s != sede]
                # El servidor sabe en qué se convirtió un nombre que él mismo
                # retiró al renumerar, y hasta ahora se lo callaba. Después de
                # renumerar, TODA planilla vieja de la casa cae en este renglón:
                # sin esta línea el mensaje es cierto y deja a la persona sin
                # ninguna pista de por qué. No resuelve la fila —adivinar el
                # mueble es el error que esta fase eliminó—, la explica.
                pista = rastreador.pista(sede, tecleado)
                partido = partir_codigo(tecleado)
                al_reves = partir_codigo(partido.base) if partido.cara == "B" and partido.parte is None else None
                if al_reves is not None and al_reves.parte is not None:
                    # «NEV-03-PU2-B»: la parte de la cara B se escribe con la
                    # cara antes de la parte.
                    pista = (pista + " " if pista else "") + (
                        f"Si es una parte de la cara B, la cara va antes: "
                        f"«{sin_prefijo_de_sede(al_reves.base, sede)}-B-{al_reves.parte.sufijo}»."
                    )
                una_cara = plano.sin_cara_b(sede, tecleado)
                if una_cara is not None:
                    # El mueble existe; lo que no existe es su cara B. Decir
                    # «no hay ningún mueble» manda a buscar un tipeo.
                    errores.append(
                        f"«{sin_prefijo_de_sede(una_cara.codigo, una_cara.sede)}» tiene una sola cara: "
                        "no hay cara B que vender."
                    )
                elif otras:
                    # Un tipeo en la columna Sede mandaba el contrato a otro
                    # supermercado sin un aviso. Decir dónde sí está es la
                    # diferencia entre corregirlo y salir a buscar un error que
                    # no existe.
                    errores.append(
                        f"«{corto}» no existe en {sede}; sí existe en {', '.join(otras)}."
                    )
                else:
                    errores.append(
                        f"No hay ningún mueble con el código «{codigo}» en el plano de {sede}."
                    )
                if pista:
                    errores.append(pista)
            else:
                fixture = resuelto.fixture
                # El código completo lo arma la sede DEL FIXTURE, nunca el texto
                # pelado de la fila.
                codigo = resuelto.codigo
                out.codigo = codigo
                out.sede = resuelto.sede or sede
                # Se dice aunque la fila termine en error: la revisión tiene que
                # poder ver contra qué mueble resolvió, sobre todo cuando no entra.
                out.nombre_dibujado = resuelto.nombre_dibujado
                # La COMPUERTA: la cara B que no existe, lo no comercializable,
                # la puerta de una nevera que se vende entera o con un número
                # de más. Una sola regla para la planilla, Vender y el contrato
                # suelto (`motivo_para_no_vender_parte`).
                parte = resuelto.parte
                motivo = motivo_para_no_vender_parte(fixture, resuelto.partido)
                if planilla and parte is not None:
                    # Antes que la compuerta: «la nevera se vende entera» o
                    # «no hay PU4» manda a corregir un código que igual no
                    # entraría por acá.
                    errores.append(_frase_participacion(codigo) if es_participacion(parte) else _frase_parte(codigo))
                elif motivo:
                    # También la cara entera de una cara que se vende por
                    # participación, y una participación de una que no
                    # (`NEV-03-PC1`: «no se vende por participación»).
                    errores.append(motivo[1])
                elif es_participacion(parte):
                    # Una participación de una cara que sí se vende así
                    # existe, pero su contrato lleva el porcentaje y la
                    # capacidad de la cara: se carga en Distribución
                    # (`/api/participaciones`). Por acá quedaría un lease sin
                    # término, que cuenta como la cara entera.
                    errores.append(_frase_participacion(codigo))
                else:
                    # El nombre guardado en el mueble, dicho con el de hoy
                    # (`nombre_vigente`): es también el que se lleva la fila
                    # de `spaces` que nace con este contrato.
                    out.nombre = nombre_vigente(fixture.get("label")) or fixture.get("code")
                    if parte is not None:
                        n = cantidad_de(fixture, parte.clase)
                        out.nombre = f"{out.nombre} · {texto_de_parte(parte)}"
                        out.parte = texto_para_montar(parte, n)
                        # Los espacios internos del Editor 3D (los slots) se
                        # marcan vendidos en el plano, sin contrato: un tramo
                        # o un entrepaño puede caer encima de uno. El servidor
                        # no sabe en qué fila cae cada uno (eso lo dibuja el
                        # navegador), así que dice lo del mueble. Se avisa, no
                        # se frena: el espacio interno no tiene contrato que
                        # lo respalde, y puede estar viejo.
                        internos = sum(
                            1 for s in (fixture.get("slots") or [])
                            if isinstance(s, dict) and s.get("status") in ("occupied", "reserved")
                        )
                        if internos and es_division(parte):
                            avisos.append(
                                f"El mueble tiene {internos} espacio{'s' if internos != 1 else ''} interno"
                                f"{'s' if internos != 1 else ''} marcado{'s' if internos != 1 else ''} vendido"
                                f"{'s' if internos != 1 else ''} en el 3D del plano, sin contrato: "
                                "revisa que no caigan en lo que se vende."
                            )
                    # El texto resolvió sin dudas, pero el MUEBLE puede tener un
                    # gemelo de nombre: es el residuo que dejaba abierta la doble
                    # venta. Quien mira la cajita rotulada «IMP-08» y escribe el
                    # código completo llega al otro mueble, y hasta acá entraba
                    # sin una palabra. Entra igual —los dos muebles existen y los
                    # dos se alquilan— pero se mira.
                    colision = plano.colision(sede, resuelto)
                    if colision:
                        avisos.extend(_avisos_de_colision(colision))
                    # La del modelo del mueble si tiene una propia (la media
                    # estiba, el exhibidor de cartón, una ficha propia del
                    # supermercado), y si no la de su tipo. Una puerta, la de
                    # su clase o, vacía, la de la nevera entre sus puertas.
                    out.referencia, _origen = referencia_de_espacio(rates, sede or "", fixture, parte, propios)

        # ── El proveedor ──────────────────────────────────────────────────────
        #: Notas que se dicen pero NO pintan la fila. "Proveedor nuevo" es cierto
        #: y útil, pero en una planilla de una temporada entera casi todas las
        #: filas lo son: dejarlo teñir de amarillo entrena a la gente a ignorar
        #: el amarillo, que es justo lo que hace falta que miren.
        notas: list[str] = []

        if not proveedor:
            errores.append("Falta el proveedor.")
        elif proveedor.lower() not in proveedores:
            out.proveedor_nuevo = True
            notas.append("Proveedor nuevo: se va a crear.")

        if out.correo and ("@" not in out.correo or " " in out.correo):
            avisos.append(f"El correo «{out.correo}» no parece válido; no se va a guardar.")
            out.correo = None

        # ── El valor ──────────────────────────────────────────────────────────
        valor = float(fila.valor or 0)
        # En la planilla el total sale recién con las fechas (abajo).
        out.valor = None if planilla else (valor or None)
        if planilla:
            out.valor_mes = valor or None
        if valor <= 0 and not exigir_valor:
            pass
        elif valor <= 0:
            errores.append("Falta el valor, o quedó en cero.")

        # ── Las fechas ────────────────────────────────────────────────────────
        desde, hasta = _fecha(fila.desde), _fecha(fila.hasta)
        out.desde = desde.isoformat() if desde else None
        out.hasta = hasta.isoformat() if hasta else None
        if not desde or not hasta:
            errores.append("Faltan las fechas, o no se entendieron.")
        elif desde > hasta:
            errores.append("La fecha de fin es anterior a la de inicio.")
        else:
            # Los dos extremos cuentan: un contrato de un día dura un día.
            out.dias = (hasta - desde).days + 1
            out.meses = round(meses_entre(desde, hasta), 4)
            if planilla and valor > 0:
                # Lo que se guarda es el TOTAL: lo de cada mes × los meses,
                # redondeado al peso (la cuenta de «Al mes» en Vender).
                out.valor = al_peso(valor * meses_entre(desde, hasta))

        # ── La tarifa, mes contra mes ─────────────────────────────────────────
        # La tarifa de referencia es MENSUAL y el valor guardado es el total del
        # plazo: compararlos tal cual dejaba pasar callado un contrato de seis
        # meses cobrado a la sexta parte. Delante del proveedor (Vender) nunca
        # se compara: ni en la frase, ni en el monto de referencia, ni en un 409
        # que no se pinte (viaja igual al navegador de la pantalla que él mira).
        if valor > 0 and out.referencia and not delante_del_proveedor and desde and hasta and desde <= hasta:
            al_mes = valor if planilla else valor / max(meses_entre(desde, hasta), 1e-9)
            desvio = round((1 - al_mes / out.referencia) * 100)
            if desvio >= 15:
                avisos.append(
                    f"{desvio}% por debajo de la tarifa de referencia "
                    f"({format_cop(out.referencia)} al mes)."
                )

        # ── Choques ───────────────────────────────────────────────────────────
        # Con la regla de la dueña: el mismo espacio, o la nevera entera y una
        # de sus puertas (`partes.chocan`). Dos puertas distintas, no.
        if not errores and desde and hasta and codigo:
            yo = partir_codigo(codigo)
            for otro_codigo, otro_desde, otro_hasta, otra_fila in tomados:
                if (otro_codigo == codigo or chocan(yo, partir_codigo(otro_codigo))) \
                        and _se_pisan(desde, hasta, otro_desde, otro_hasta):
                    if delante_del_proveedor:
                        errores.append(f"«{sin_prefijo_de_sede(otro_codigo, out.sede or '')}» ya está en otra "
                                       "línea de este contrato.")
                    else:
                        errores.append(
                            f"Choca con la fila {otra_fila} de esta misma planilla, "
                            f"que ya toma «{otro_codigo}» del {otro_desde} al {otro_hasta}."
                        )
                    break

        if not errores and desde and hasta and codigo:
            choques = contratos_que_chocan(db, codigo, desde, hasta, sede=out.sede, excluir_lease=excluir_lease)
            if choques:
                lease, space, _otro = choques[0]
                errores.append(frase_tomada(space.code or "", lease, out.sede or "") if delante_del_proveedor
                               else frase_de_choque(codigo, space.code or "", lease))

        # Defensa en profundidad: la cara entera (o una división física suya)
        # de una cara con reservas o contratos de participación que cuentan en
        # esas fechas. La compuerta ya frena la de una cara POR participación;
        # esto cubre la que dejó de serlo con términos vivos, que el guardado
        # del plano impide pero un plano escrito a mano podría traer.
        if not errores and desde and hasta and codigo:
            bloqueo = _bloqueo(db, caras_pc, sede, codigo, desde, hasta, excluir_termino)
            if bloqueo:
                errores.append(bloqueo)

        if errores:
            out.estado = ERROR
            out.mensajes = errores + avisos + notas
        else:
            out.estado = AVISO if avisos else OK
            out.mensajes = avisos + notas
            tomados.append((codigo, desde, hasta, fila.fila))

        salida.append(out)

    return salida


def _resumen(filas: list[FilaOut]) -> tuple[int, int, int]:
    return (
        sum(1 for f in filas if f.estado == OK),
        sum(1 for f in filas if f.estado == AVISO),
        sum(1 for f in filas if f.estado == ERROR),
    )


# ─── Endpoints ────────────────────────────────────────────────────────────────

def validar_lote(db: Session, lote: LoteIn, planilla: bool = True) -> LoteOut:
    filas = _revisar(db, lote, planilla=planilla)
    ok, avisos, errores = _resumen(filas)
    return LoteOut(filas=filas, ok=ok, avisos=avisos, errores=errores)


@router.post("/validar", response_model=LoteOut, dependencies=[Depends(require_admin)])
def validar(lote: LoteIn, db: Session = Depends(get_db)):
    """Revisa la tanda y no escribe nada. Es el paso que hace revisable la carga."""
    return validar_lote(db, lote)


@router.post("/confirmar", response_model=ConfirmadoOut, dependencies=[Depends(exige_plan_pago)])
def confirmar(
    lote: LoteIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """Crea los contratos de las filas que pasan. Vuelve a validar antes."""
    return confirmar_lote(db, lote, background_tasks, cliente, request=request, rol=rol)


def confirmar_lote(db: Session, lote: LoteIn, background_tasks: BackgroundTasks, cliente: Cliente,
                   planilla: bool = True, request: Optional[Request] = None,
                   rol: str = "admin", origen: str = "planilla",
                   antes_del_commit: Optional[Callable[[list[FilaOut]], None]] = None) -> ConfirmadoOut:
    """Crea los contratos de las filas que pasan. Vuelve a validar antes.

    ``planilla=False`` sólo lo usan las pruebas de la venta por partes
    (``tests/sin_planilla.py``): la revisión común —la de Vender— sin las dos
    reglas de la planilla (valor al mes, sólo enteros). También «Pasar a
    contrato» de una repisa del 3D (``routers/layout.py``, auditoría P1-15),
    con ``origen`` para la bitácora y ``antes_del_commit``: lo que tiene que
    caer en la MISMA transacción que los contratos (la repisa que se limpia).

    Revalidar no es paranoia: entre la revisión y el botón alguien pudo vender
    uno de esos espacios desde el mapa, y crear el contrato igual dejaría dos
    proveedores en la misma punta.

    **Con candado.** Con la venta por partes, la nevera entera y su puerta 2
    son dos filas de ``spaces`` (la de la puerta puede no existir todavía): dos
    sesiones que confirman a la vez pasarían las dos la revisión. Se revisa una
    vez para saber qué muebles toca (los códigos resueltos, que llevan la sede
    del mueble, y los tecleados), se toman los candados de esos muebles en orden
    (``services/candado.py``) y se vuelve a revisar YA con el candado puesto: lo
    que se escribe es lo que pasó esa segunda revisión.
    """
    filas = _revisar(db, lote, planilla=planilla)
    codigos = {f.codigo for f in filas if f.codigo}
    for fila in lote.filas:
        sede = (fila.sede or lote.sede or "").strip().upper()
        if (fila.espacio or "").strip():
            codigos.add(_codigo_completo(fila.espacio, sede))
    tomar_candados(db, codigos)
    # Lectura fresca (regla dura de participaciones): lo que la primera
    # revisión cargó en la sesión no se refresca solo al volver a consultarlo.
    db.expire_all()
    filas = _revisar(db, lote, planilla=planilla)
    por_fila = {f.fila: f for f in filas}
    plano = PlanoIndexado(db)
    #: El proveedor se busca igual que en la revisión: sin espacios y sin
    #: mayúsculas (`alta_de_contrato.proveedor_por_nombre`). Una sola carga
    #: para toda la tanda: el que crea una fila lo encuentra la siguiente.
    proveedores = cache_de_proveedores(db)

    creados: list[FilaOut] = []
    for fila in lote.filas:
        v = por_fila.get(fila.fila)
        if not v or v.estado == ERROR:
            continue

        # Acotado a la sede, como en la revisión: el código ya viene completo y
        # con la sede del fixture, así que esto no puede caer en otra tienda.
        resuelto = plano.resolver(v.sede or "", v.codigo or "")
        fixture = resuelto.fixture if resuelto else None
        parte = resuelto.parte if resuelto else None
        # El alta es la MISMA que la del contrato de participación
        # (`services/alta_de_contrato.py`, D11): espacio buscado o creado libre
        # con su huella, proveedor sin mayúsculas, y sólo lo que ya arrancó ocupa.
        space = espacio_para(db, v.codigo, v.nombre, v.sede, fixture, parte)
        supplier = proveedor_por_nombre(db, v.proveedor or "", v.correo, proveedores)
        lease = escribir_contrato(
            db, space, supplier, v.marca, _fecha(v.desde), _fecha(v.hasta), v.valor, v.nota,
        )
        # Cómo se escribió el precio: al mes, como en Vender. Sin esto el
        # contrato quedaba «sin forma» y caía en «Contratos cargados antes».
        if v.valor_mes:
            db.add(CondicionesDeContrato(lease_id=lease.id, modo_precio="mensual", valor_tecleado=v.valor_mes))
        v.lease_id = lease.id   # para que la pantalla le cuelgue la planometría
        # La bitácora, en la MISMA transacción (auditoría P1-18): la línea y el
        # contrato caen juntos o no cae ninguno. Mismo detalle que Vender.
        anotar(db, request, rol, "contrato.alta", entidad="contrato", entidad_id=lease.id,
               detalle=f"{space.code} · {supplier.name} · {_fecha(v.desde)}→{_fecha(v.hasta)} · {origen}")
        creados.append(v)

    if antes_del_commit is not None:
        antes_del_commit(creados)
    db.commit()

    avisos: Optional[AvisosContrato] = None
    if creados:
        avisos = _avisar(db, background_tasks, lote.sede, creados, cliente)

    return ConfirmadoOut(
        creados=len(creados),
        omitidos=len(filas) - len(creados),
        filas=filas,
        avisos=avisos,
    )


def _enlace_de_montaje(fila: FilaOut, cliente: Cliente) -> str:
    """El enlace firmado que abre ESE espacio para confirmar su montaje.

    Lleva adentro del token el cliente —sin eso, el enlace de un supermercado
    abriría la pantalla contra la base de otro— y el contrato que se monta, y
    vive hasta un mes después de que arranca (`auth.dias_del_enlace_de_montaje`).
    """
    codigo = fila.codigo or ""
    dias = dias_del_enlace_de_montaje(_fecha(fila.desde))
    token = create_mount_token(codigo, cliente.slug, days=dias, contrato=fila.lease_id)
    return f"{app_base_url()}/?montar={quote(codigo)}&t={quote(token)}"


# ─── Los avisos, uno por rol y uno por tanda ──────────────────────────────────

#: Los tres que reciben aviso de un contrato nuevo.
ROLES = ("comercial", "montaje", "proveedor")


def _avisar(
    db: Session,
    background_tasks: BackgroundTasks,
    sede_lote,
    creados: list[FilaOut],
    cliente: Cliente,
    roles=ROLES,
) -> AvisosContrato:
    """Un correo por rol para TODA la tanda, no uno por contrato.

    Cuarenta contratos por el camino de a uno serían ciento veinte correos en un
    minuto: nadie los lee, el proveedor de correo los trata como spam y el aviso
    que sí importaba se pierde entre los otros. Lo mismo vale para un contrato
    de tres espacios hecho desde el mapa: son tres espacios, no tres acuerdos.

    Devuelve a quién se le encoló algo, que es lo que la pantalla muestra al
    cerrar. Sin SMTP configurado no se encola nada y se dice.

    ``roles``: a quiénes se avisa. El montaje de un contrato que todavía tiene
    fila en ``montajes_pendientes`` —todo contrato recién guardado: espera su
    planometría y, si es un porcentaje, su zona confirmada— no sale: va a
    comercial y al proveedor, y la pantalla lo sabe por ``montaje_pendiente``.
    Sale después, una vez, sólo con ``("montaje",)``
    (``routers/montajes.avisar_los_listos``).

    El valor se dice «Valor del contrato» (lo que se guarda es el total del
    plazo) y, si se escribió por mes, con lo de cada mes entre paréntesis
    (``services/condiciones.py``).
    """
    listo = correo_configurado()
    encolados = AvisosContrato(smtp_listo=listo, comercial=[], montaje=[], proveedor=[])
    condiciones, cobros = condiciones_de(db, [c.lease_id for c in creados])
    sin_montaje = ids_pendientes(db, [c.lease_id for c in creados]) if "montaje" in roles else set()
    encolados.montaje_pendiente = sorted(sin_montaje)
    # La sede de ejemplo no manda un solo correo, tampoco al proveedor (2026-11-23).
    ejemplo = sede_de_ejemplo.nombre(db)
    if ejemplo is not None:
        de_verdad = [c for c in creados if (c.sede or sede_lote or "").strip().upper() != ejemplo]
        encolados.sede_de_ejemplo = len(de_verdad) < len(creados)
        creados = de_verdad

    def valor_de(f: FilaOut) -> str:
        return texto_del_valor(f.valor, condiciones.get(f.lease_id), cobros.get(f.lease_id))

    def ubicacion(f: FilaOut, sede: str) -> str:
        """Dónde queda, en palabras, para quien monta (lo que decía el correo
        del contrato suelto, que desde el 2026-10-20 sale por acá). Se calcula
        ACÁ y no en la tarea, que corre con la sesión ya cerrada; Gmail
        descarta el SVG embebido, así que el plano dibujado vive del otro lado
        del enlace."""
        texto = describe_location(db, f.codigo or "", f.sede or sede)
        return f"Dónde queda: {escape(texto)}<br>" if texto else ""

    por_sede: dict[str, list[FilaOut]] = defaultdict(list)
    for c in creados:
        por_sede[c.sede or (sede_lote or "").strip().upper() or ""].append(c)

    for sede, filas in por_sede.items():
        who = recipients_for(db, sede)
        cuantos = len(filas)
        total = texto_del_total([(f.valor, condiciones.get(f.lease_id), cobros.get(f.lease_id)) for f in filas])

        if "comercial" in roles and who["comercial"] and listo:
            encolados.comercial.extend(who["comercial"])
            asunto = f"{cuantos} contrato{'s' if cuantos != 1 else ''} nuevo{'s' if cuantos != 1 else ''} — {sede or 'sede'}"
            rows = [
                (f"{escape(f.codigo or '')} · {escape(f.proveedor or '')}",
                 (f"{escape(f.parte)}<br>" if f.parte else "")
                 + f"{fecha_de_correo(f.desde)} → {fecha_de_correo(f.hasta)} · {valor_de(f)}")
                for f in filas
            ]
            if total is not None:
                rows.append((ETIQUETA_DEL_VALOR, total))
            # Antes decía «Cargados desde una planilla.» también para lo vendido
            # en el mapa, que pasa por el mismo camino (2026-10-02).
            encolar_correo(
                background_tasks, db, send_mail_to_bg, who["comercial"], asunto,
                html_shell(asunto, rows, f"Contratos de {escape(cliente.nombre)}, recién guardados en RECABRA."),
            )

        a_montar = [f for f in filas if f.lease_id not in sin_montaje]
        if "montaje" in roles and who["montaje"] and listo and a_montar:
            encolados.montaje.extend(who["montaje"])
            cuantos_a_montar = len(a_montar)
            asunto = (f"{cuantos_a_montar} espacio{'s' if cuantos_a_montar != 1 else ''} por montar — "
                      f"{sede or 'sede'}")
            # Cada espacio con SU enlace firmado (2026-10-02). Entre el 2026-09-02
            # y esta fecha el correo sólo decía «Abrir RECABRA»: quien monta sin
            # cuenta propia —la mayoría, gente del proveedor— recibía un aviso
            # con el que no podía hacer nada.
            # Un bloque por espacio con un botón grande (2026-11-22): con la
            # tabla de dos columnas, a 360 px el enlace era una línea de texto.
            espacios = [
                (escape(codigo_para_leer(db, f.codigo or "", f.sede or sede)),
                 # Cuál puerta, contada desde dónde: sin esto, la puerta 2
                 # de una nevera de tres se arma en la que primero se ve.
                 (f"<strong>{escape(f.parte)}</strong><br>" if f.parte else "")
                 + ubicacion(f, sede)
                 + f"{escape(f.proveedor or '')}{f' · {escape(f.marca)}' if f.marca else ''} · "
                 # La fecha como la lee una persona (20/11/2026), no la de la
                 # base: «desde el 2026-11-20» (2026-11-20).
                 f"desde el {fecha_de_correo(f.desde)}",
                 _enlace_de_montaje(f, cliente))
                for f in a_montar
            ]
            pie = (
                "Cada enlace abre ese espacio señalado en el plano, y ahí mismo se "
                "confirma el montaje — sin contraseña. <strong>La foto es "
                "obligatoria</strong>: es la prueba de que la exhibición quedó armada. "
                "Quien tenga cuenta en RECABRA también los ve en "
                f'<a href="{app_base_url()}/" style="color:#0369A1;">Montajes</a>.'
                '<br><br><span style="color:#94A3B8;font-size:12px;">'
                "Los enlaces son personales: no los reenvíes. Vencen un mes después de "
                "que arranca cada contrato.</span>"
            )
            encolar_correo(
                background_tasks, db, send_mail_to_bg, who["montaje"], asunto,
                html_de_montaje(asunto, espacios, pie),
            )

    # La constancia al proveedor va agrupada POR PROVEEDOR: uno que se llevó seis
    # espacios recibe un correo con los seis, no seis correos.
    por_proveedor: dict[int, tuple[Supplier, list[FilaOut]]] = {}
    for c in creados:
        # Por el contrato que se acaba de crear, no por el nombre escrito en la
        # fila: «Bic» se guardó con el proveedor «BIC» que ya existía.
        lease = db.get(SpaceLease, c.lease_id) if c.lease_id else None
        supplier = lease.supplier if lease else None
        if supplier and not supplier.email and supplier.name not in encolados.proveedor_sin_correo:
            encolados.proveedor_sin_correo.append(supplier.name)
        if not supplier or not supplier.email:
            continue
        por_proveedor.setdefault(supplier.id, (supplier, []))[1].append(c)

    for supplier, filas in por_proveedor.values():
        if not listo or "proveedor" not in roles:
            continue
        encolados.proveedor.append(supplier.email)
        cuantos = len(filas)
        asunto = f"Confirmación de {cuantos} espacio{'s' if cuantos != 1 else ''}"
        # Con el nombre del supermercado (2026-10-02): el proveedor trabaja con
        # varios, y «respondé este correo» le escribía a la plataforma, no a la
        # tienda —el remitente es el de RECABRA para todos los clientes—.
        rows = [("Supermercado", escape(cliente.nombre))] + [
            (escape(f"{f.codigo} — {f.nombre or ''}".strip(" —")),
             (f"{escape(f.parte)}<br>" if f.parte else "")
             + f"{fecha_de_correo(f.desde)} → {fecha_de_correo(f.hasta)} · {valor_de(f)}")
            for f in filas
        ]
        encolar_correo(
            background_tasks, db, send_mail_to_bg, [supplier.email], asunto,
            html_shell(
                asunto, rows,
                f"Cualquier ajuste sobre lo acordado, comunícate con {escape(cliente.nombre)}.",
            ),
        )

    return encolados
