"""Envío de correo — sólo biblioteca estándar.

Dos caminos, elegidos con ``EMAIL_PROVIDER``:

* ``smtp`` (por defecto) — ``smtplib`` contra un servidor de correo.
* ``brevo`` / ``sendgrid`` — una llamada HTTPS a la API del proveedor.

El segundo existe porque **el hosting puede bloquear la salida SMTP**. En
Render con plan gratuito, ``connect()`` devuelve ``[Errno 101] Network is
unreachable`` antes de intentar autenticarse: ninguna credencial de Gmail
funciona ahí, y el error no tiene nada que ver con la contraseña. El puerto
443 sí sale, así que el mismo correo viaja por HTTPS.

Los dos proveedores permiten verificar una dirección suelta como remitente
—``bmgpersonal99@gmail.com``, por ejemplo— sin tener un dominio propio.

Se usa ``urllib.request`` y no ``httpx`` ni ``requests`` a propósito: este
módulo no agrega dependencias, y ``requirements.txt`` no trae ningún cliente
HTTP. Una dependencia nueva es una forma de romper el despliegue.

Recipients come from the ``notify_emails`` app_config key (comma-separated).
If SMTP credentials or recipients are missing, the send is skipped with a log
line. This module NEVER raises to the caller.

Env vars: SMTP_HOST (default smtp.gmail.com), SMTP_PORT (default 587, STARTTLS),
SMTP_USER, SMTP_PASSWORD, MAIL_FROM (default SMTP_USER).
"""
import json
import logging
import os
import smtplib
import threading
import time
import urllib.error
import urllib.request
from datetime import date
from email.message import EmailMessage
from html import escape

from sqlalchemy.orm import Session

from app.auth import get_config
from app.observabilidad import resumen_de_destinatarios, sin_correos

logger = logging.getLogger("retail.mailer")


# ─── Settings ─────────────────────────────────────────────────────────────────

def proveedor() -> str:
    """``smtp``, ``brevo`` o ``sendgrid``. Lo desconocido cae en smtp."""
    valor = os.getenv("EMAIL_PROVIDER", "smtp").strip().lower()
    return valor if valor in ("smtp", "brevo", "sendgrid") else "smtp"


def api_key() -> str:
    return os.getenv("EMAIL_API_KEY", "").strip()


def nombre_remitente() -> str:
    return os.getenv("MAIL_FROM_NAME", "RECABRA").strip() or "RECABRA"


def smtp_settings() -> dict:
    user = os.getenv("SMTP_USER", "").strip()
    # Sin espacios. Google muestra la contraseña de aplicación en cuatro grupos
    # —"abcd efgh ijkl mnop"— y quien la copia se lleva los espacios; el
    # servidor la rechaza con un error de credenciales que no dice eso, y se
    # pierde media hora buscando el problema donde no está. Lo mismo con el
    # salto de línea que a veces queda pegado al pegar en el panel de Render.
    password = "".join(os.getenv("SMTP_PASSWORD", "").split())
    return {
        "host": os.getenv("SMTP_HOST", "smtp.gmail.com").strip(),
        "port": int(os.getenv("SMTP_PORT", "587")),
        "user": user,
        "password": password,
        "mail_from": (os.getenv("MAIL_FROM", "").strip() or user),
    }


def app_base_url() -> str:
    """De dónde cuelgan los enlaces que van en los correos.

    Configurable porque el mismo código corre en Render y en una máquina local;
    sin barra final para que quien concatene no genere doble barra.
    """
    # UNA sola variable para la dirección del sitio (2026-11-23): `SITIO_URL`,
    # la misma con la que se construyen el canonical y el sitemap. `APP_URL`,
    # el nombre de antes, se sigue aceptando.
    from app.sitio_publico import sitio_url

    return sitio_url()


def correo_configurado() -> bool:
    """¿Hay con qué mandar un correo?

    Se llamaba ``smtp_configured``. Con un proveedor HTTPS de por medio, un
    nombre que afirma SMTP describe mal lo que mide: devolvería ``True`` sin
    que haya ningún SMTP en juego.
    """
    if proveedor() != "smtp":
        return bool(api_key() and smtp_settings()["mail_from"])
    settings = smtp_settings()
    return bool(settings["user"] and settings["password"])


# ─── Formatting helpers ───────────────────────────────────────────────────────

def format_cop(value: float) -> str:
    """COP con separador de miles: 1500000 → ``$ 1.500.000``."""
    return "$ " + f"{value:,.0f}".replace(",", ".")


def fecha_de_correo(valor) -> str:
    """Una fecha como la lee una persona: ``2026-11-20`` → ``20/11/2026``.

    Los correos decían la fecha como la guarda la base («desde el
    2026-11-20») mientras la app dice «20/11/2026» (2026-11-20). Toma una
    ``date`` (o ``datetime``) o el texto ISO que traen las filas de Vender; lo
    que no se puede leer como fecha sale tal cual, y ``None`` o vacío, vacío.
    """
    if valor is None or valor == "":
        return ""
    if isinstance(valor, date):
        return f"{valor.day:02d}/{valor.month:02d}/{valor.year:04d}"
    try:
        return fecha_de_correo(date.fromisoformat(str(valor).strip()[:10]))
    except ValueError:
        return str(valor)


def html_shell(title: str, rows: list[tuple[str, str]], footer: str = "") -> str:
    """Simple inline-styled HTML email body: a title, a key/value table, a footer.

    El título es TEXTO —es el asunto del correo— y se escapa acá (2026-10-02):
    lleva la sede o el código del espacio, que escribe quien administra, y un
    nombre de sede con `<` armaba HTML en el correo. Las filas y el pie, en
    cambio, son HTML (llevan enlaces): quien llama escapa lo que pone adentro.
    """
    rows_html = "".join(
        "<tr>"
        f'<td style="padding:6px 12px;color:#6b7280;font-size:13px;white-space:nowrap;">{label}</td>'
        f'<td style="padding:6px 12px;color:#111827;font-size:13px;font-weight:600;">{value}</td>'
        "</tr>"
        for label, value in rows
    )
    footer_html = (
        f'<p style="margin:16px 0 0;font-size:13px;color:#374151;">{footer}</p>' if footer else ""
    )
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;'
        'padding:24px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">'
        f'<h2 style="margin:0 0 16px;font-size:18px;color:#111827;">{escape(title)}</h2>'
        f'<table style="border-collapse:collapse;width:100%;background:#f9fafb;border-radius:6px;">'
        f"{rows_html}</table>"
        f"{footer_html}"
        '<p style="margin:24px 0 0;font-size:11px;color:#9ca3af;">'
        "Mensaje automático del sistema de gestión de espacios — RECABRA.</p>"
        "</div>"
    )


def boton_de_correo(url: str, texto: str) -> str:
    """Un botón ancho y alto para tocar con el pulgar (``url`` ya escapada por
    quien llama; ``texto`` se escapa acá). Es un ``<a>``: los clientes de
    correo no ejecutan nada, y un enlace de texto de 13 px no se acierta con
    guantes."""
    return (
        f'<a href="{url}" style="display:block;margin:10px 0 0;padding:14px 16px;background:#1570EF;'
        'color:#ffffff;border-radius:10px;text-align:center;font-size:16px;font-weight:700;'
        f'line-height:1.25;text-decoration:none;">{escape(texto)}</a>'
    )


def html_de_montaje(title: str, espacios: list[tuple[str, str, str]], footer: str = "",
                    intro: str = "", boton: str = "Ver dónde queda y confirmar") -> str:
    """El correo de quien monta, para el celular (2026-11-22): UNA columna,
    un bloque por espacio y un botón grande por enlace.

    Con ``html_shell`` era una tabla de dos columnas: a 360 px el código y el
    texto quedaban apretados y el enlace era una línea de texto de 13 px. Cada
    espacio es ``(titulo, detalle, url)``: el título y el detalle son HTML ya
    escapado; la URL, ya armada (``&`` incluido, como la escribe quien llama).
    """
    bloques = "".join(
        '<div style="margin:0 0 12px;padding:14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;">'
        f'<div style="font-family:Menlo,Consolas,monospace;font-size:16px;font-weight:700;color:#111827;">{titulo}</div>'
        f'<div style="margin-top:4px;font-size:14px;line-height:1.45;color:#374151;">{detalle}</div>'
        f"{boton_de_correo(url, boton)}"
        "</div>"
        for titulo, detalle, url in espacios
    )
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;'
        'padding:20px 16px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">'
        f'<h2 style="margin:0 0 12px;font-size:19px;line-height:1.3;color:#111827;">{escape(title)}</h2>'
        + (f'<p style="margin:0 0 12px;font-size:14px;color:#374151;">{intro}</p>' if intro else "")
        + bloques
        + (f'<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#374151;">{footer}</p>' if footer else "")
        + '<p style="margin:24px 0 0;font-size:11px;color:#9ca3af;">'
        "Mensaje automático del sistema de gestión de espacios — RECABRA.</p>"
        "</div>"
    )


# ─── Sending ──────────────────────────────────────────────────────────────────

def destino_para_log(recipients: list[str]) -> str:
    """A quién fue, sin los correos (auditoría pre-lanzamiento, P2-23). El
    mismo resumen que el resto de los logs (`observabilidad`)."""
    return resumen_de_destinatarios(recipients)


def clean_recipients(values) -> list[str]:
    """Keep plausible addresses, de-duplicated, order preserved.

    Deliberately loose — this is an internal address book typed by hand, not a
    signup form. The only thing worth rejecting is what would make the SMTP
    envelope invalid.
    """
    seen: set[str] = set()
    out: list[str] = []
    for raw in values or []:
        if not isinstance(raw, str):
            continue
        addr = raw.strip()
        if not addr or "@" not in addr or " " in addr:
            continue
        key = addr.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(addr)
    return out


def _post_json(url: str, headers: dict, payload: dict, timeout: int = 20) -> tuple[int, str]:
    """POST de JSON con la biblioteca estándar. Devuelve ``(código, cuerpo)``.

    Un 4xx o 5xx no levanta excepción acá: el cuerpo de la respuesta es lo que
    explica qué pasó —«remitente no verificado», «clave inválida»— y es
    justamente lo que hay que mostrarle a quien aprieta el botón de prueba.
    """
    datos = json.dumps(payload).encode("utf-8")
    pedido = urllib.request.Request(
        url, data=datos, method="POST",
        headers={**headers, "Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(pedido, timeout=timeout) as r:
            return r.status, r.read(2000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read(2000).decode("utf-8", "replace")


def _enviar_por_api(
    recipients: list[str], subject: str, html_body: str, settings: dict
) -> tuple[bool, str]:
    """Manda el correo por la API HTTPS del proveedor configurado."""
    clave = api_key()
    if not clave:
        return False, "Falta EMAIL_API_KEY en el servidor."
    remitente = settings["mail_from"]
    if not remitente:
        return False, "Falta MAIL_FROM: el proveedor necesita saber desde qué dirección sale."

    cual = proveedor()
    if cual == "brevo":
        url = "https://api.brevo.com/v3/smtp/email"
        cabeceras = {"api-key": clave}
        cuerpo = {
            "sender": {"email": remitente, "name": nombre_remitente()},
            "to": [{"email": d} for d in recipients],
            "subject": subject,
            "htmlContent": html_body,
        }
        esperado = (200, 201, 202)
    else:  # sendgrid
        url = "https://api.sendgrid.com/v3/mail/send"
        cabeceras = {"Authorization": f"Bearer {clave}"}
        cuerpo = {
            "personalizations": [{"to": [{"email": d} for d in recipients]}],
            "from": {"email": remitente, "name": nombre_remitente()},
            "subject": subject,
            "content": [{"type": "text/html", "value": html_body}],
        }
        esperado = (200, 202)

    codigo, respuesta = _post_json(url, cabeceras, cuerpo)
    if codigo in esperado:
        return True, "Enviado."
    if codigo in (401, 403):
        return False, (
            f"{cual.capitalize()} rechazó la credencial o el remitente (HTTP {codigo}). "
            f"Revisá que EMAIL_API_KEY sea válida y que «{remitente}» esté verificado "
            f"como remitente en {cual.capitalize()}. Respuesta: {respuesta[:300]}"
        )
    return False, f"{cual.capitalize()} respondió HTTP {codigo}. {respuesta[:300]}"


def enviar_con_diagnostico(
    recipients: list[str], subject: str, html_body: str
) -> tuple[bool, str, float]:
    """Manda un correo y devuelve ``(ok, motivo, segundos)``.

    El motivo existe para el botón de prueba. Antes ese botón respondía
    «Revise las credenciales SMTP y los registros del servidor» pasara lo que
    pasara: una contraseña rechazada y un puerto bloqueado por la red daban el
    mismo texto, y para distinguirlos había que entrar a los logs del
    servidor. Un botón de prueba que no dice qué falló no prueba nada.

    Los segundos importan tanto como el motivo: una autenticación rechazada
    vuelve en menos de un segundo, y un puerto bloqueado tarda hasta que corta
    el temporizador. Con ese número se sabe si el problema es la credencial o
    la red sin leer un solo log.
    """
    recipients = clean_recipients(recipients)
    if not recipients:
        return False, "No hay destinatarios.", 0.0

    settings = smtp_settings()
    inicio = time.monotonic()

    # Camino HTTPS: el hosting puede tener cerrada la salida SMTP y el 443 no.
    if proveedor() != "smtp":
        try:
            ok, motivo = _enviar_por_api(recipients, subject, html_body, settings)
        except Exception as e:
            logger.exception("Error enviando correo por API (%s)", subject)
            ok, motivo = False, f"{type(e).__name__}: {e}"
        tardanza = time.monotonic() - inicio
        if ok:
            logger.info("Correo enviado (%s) a %s", subject, resumen_de_destinatarios(recipients))
        else:
            # Un no-2xx no levanta excepción: sin esta línea, una clave revocada
            # no dejaba rastro en el log (auditoría P1-4). Sin direcciones.
            logger.warning("Correo no salió (%s), %s: %s",
                           subject, resumen_de_destinatarios(recipients), sin_correos(motivo))
        return ok, motivo, tardanza

    if not settings["user"] or not settings["password"]:
        return False, "Faltan SMTP_USER o SMTP_PASSWORD en el servidor.", 0.0

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings["mail_from"]
        msg["To"] = ", ".join(recipients)
        msg.set_content("Este mensaje tiene contenido HTML: abrilo con un programa de correo que lo muestre.")
        msg.add_alternative(html_body, subtype="html")

        # El puerto decide el modo. 465 es SSL desde el saludo y 587 es STARTTLS:
        # antes se hacía starttls() siempre, así que configurar 465 —que es una
        # elección habitual— fallaba con un error que no mencionaba el puerto.
        if settings["port"] == 465:
            cliente = smtplib.SMTP_SSL(settings["host"], settings["port"], timeout=30)
        else:
            cliente = smtplib.SMTP(settings["host"], settings["port"], timeout=30)
        with cliente as smtp:
            if settings["port"] != 465:
                smtp.starttls()
            smtp.login(settings["user"], settings["password"])
            smtp.send_message(msg)

        tardanza = time.monotonic() - inicio
        logger.info("Correo enviado (%s) a %s", subject, resumen_de_destinatarios(recipients))
        return True, "Enviado.", tardanza
    # El ORDEN importa: smtplib.SMTPException hereda de OSError, así que un
    # `except OSError` puesto antes se tragaría también los errores de
    # autenticación y los reportaría como problema de red.
    except smtplib.SMTPAuthenticationError as e:
        tardanza = time.monotonic() - inicio
        logger.exception("Error enviando correo (%s)", subject)
        return (
            False,
            f"El servidor de correo rechazó las credenciales (código {e.smtp_code}). "
            "Con Gmail hace falta una contraseña de aplicación de 16 caracteres, "
            "no la contraseña de la cuenta.",
            tardanza,
        )
    except smtplib.SMTPException as e:
        tardanza = time.monotonic() - inicio
        logger.exception("Error enviando correo (%s)", subject)
        return False, f"El servidor de correo respondió con un error. {type(e).__name__}: {e}", tardanza
    except OSError as e:
        # No se pudo ni abrir el socket: la credencial nunca entró en juego.
        # Es lo que pasa en Render con plan gratuito, que cierra la salida SMTP
        # y devuelve «Network is unreachable» en connect(). Decir «revise las
        # credenciales» acá manda a buscar el problema donde no está.
        tardanza = time.monotonic() - inicio
        logger.exception("Error enviando correo (%s)", subject)
        return (
            False,
            f"El servidor no pudo abrir la conexión con {settings['host']}:{settings['port']} "
            f"({type(e).__name__}: {e}). No son las credenciales: no se llegó a autenticar. "
            "Es la red de donde corre la aplicación, que bloquea la salida SMTP.",
            tardanza,
        )
    except Exception as e:
        tardanza = time.monotonic() - inicio
        logger.exception("Error enviando correo (%s)", subject)
        return False, f"{type(e).__name__}: {e}", tardanza


def send_mail_to(recipients: list[str], subject: str, html_body: str) -> bool:
    """Send one HTML email to an explicit recipient list.

    Split out from ``send_mail`` because a contract now produces DIFFERENT
    messages for different people — the merchandiser gets a work order with no
    money in it — so the recipients can no longer come from one global config
    key.
    """
    ok, motivo, _t = enviar_con_diagnostico(recipients, subject, html_body)
    # El motivo ya quedó en el log (WARNING o la traza), sin direcciones; y queda
    # a mano para la cola de correos, que lo anota en su fila.
    _ultimo.motivo = "" if ok else motivo
    return ok


_ultimo = threading.local()


def motivo_del_ultimo_fallo() -> str:
    """Por qué falló el último `send_mail_to` de ESTE hilo ("" si salió)."""
    return getattr(_ultimo, "motivo", "")


def send_mail(db: Session, subject: str, html_body: str) -> bool:
    """Send an HTML email to the configured recipients. Returns True on success.

    Never raises: missing recipients/credentials or SMTP errors are logged and
    reported as False so callers can decide whether to retry later.
    """
    raw = get_config(db, "notify_emails", "") or ""
    recipients = [e.strip() for e in raw.split(",") if e.strip()]
    if not recipients:
        logger.info("Correo omitido (%s): no hay destinatarios en notify_emails", subject)
        return False

    settings = smtp_settings()
    if not settings["user"] or not settings["password"]:
        logger.info("Correo omitido (%s): faltan SMTP_USER / SMTP_PASSWORD", subject)
        return False

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings["mail_from"]
        msg["To"] = ", ".join(recipients)
        msg.set_content("Este mensaje tiene contenido HTML: abrilo con un programa de correo que lo muestre.")
        msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(settings["host"], settings["port"], timeout=30) as smtp:
            smtp.starttls()
            smtp.login(settings["user"], settings["password"])
            smtp.send_message(msg)

        logger.info("Correo enviado (%s) a %s", subject, resumen_de_destinatarios(recipients))
        return True
    except Exception:
        logger.exception("Error enviando correo (%s)", subject)
        return False


def send_mail_to_bg(recipients: list[str], subject: str, html_body: str) -> bool:
    """Entry point for FastAPI BackgroundTasks with explicit recipients.

    Needs no DB session: the addresses were already resolved while handling the
    request, which also means the caller could show them to the user first.

    Desde la cola de correos (auditoría P1-4) los routers no la ponen sola en
    un ``BackgroundTask``: la pasan a ``cola_de_correos.encolar_correo``, que
    anota el correo antes de mandarlo y lo reintenta si falla. Devuelve si salió.
    """
    return send_mail_to(recipients, subject, html_body)


# `send_mail_bg` vivía acá y abría su propia sesión contra `SessionLocal`, que
# ahora es la base del cliente por defecto. Con un supermercado por base eso
# habría mandado el correo de un cliente leyendo la configuración de otro. No
# lo llamaba nadie —los routers usan `send_mail_to_bg`, que no necesita base
# porque los destinatarios ya se resolvieron durante el pedido—, así que se
# borra en vez de arreglarse: código muerto que apunta a la base equivocada es
# una trampa esperando a que alguien la use.
