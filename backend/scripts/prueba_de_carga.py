"""Prueba de carga con muchos supermercados, contra un Postgres DESCARTABLE.

Para saber cuántos clientes aguanta una instalación antes de salir a venderla:
funda N supermercados por la API real, les carga un plano chico y un contrato,
simula gente usándolos a la vez y mide lo que importa —arranque, conexiones
abiertas en Postgres, memoria del proceso, p50/p95 de las rutas y cuánto tarda
la vuelta de mantenimiento—.

    # 1. Un Postgres local que se pueda tirar (nunca el de producción):
    initdb -D /tmp/pg-carga -U recabra --auth=trust && pg_ctl -D /tmp/pg-carga -o "-p 54329" start
    createdb -h 127.0.0.1 -p 54329 -U recabra carga

    # 2. El servidor (el backend de verdad, un proceso, como en Render):
    export CARGA_DB=postgresql://recabra@127.0.0.1:54329/carga
    python scripts/prueba_de_carga.py servidor &

    # 3. Fundar, usar y medir:
    python scripts/prueba_de_carga.py fundar --n 200
    python scripts/prueba_de_carga.py uso --clientes 200 --usuarios 40 --segundos 60
    python scripts/prueba_de_carga.py mantenimiento
    python scripts/prueba_de_carga.py consola
    python scripts/prueba_de_carga.py arranque      # reinicia el servidor y mide

**Sólo corre contra una base local.** El servidor de la prueba reemplaza la
verificación de Firebase por una de mentira (un `id_token` «carga:<nombre>» vale
por la cuenta `<nombre>@carga.invalid`), así que se niega a arrancar si la base
no está en 127.0.0.1/localhost. La app no cambia: el reemplazo es
`app.dependency_overrides`, sólo en este proceso.
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

AQUI = Path(__file__).resolve().parent
BACKEND = AQUI.parent
ESTADO = Path(os.getenv("CARGA_ESTADO", "/tmp/recabra-carga.json"))
PID = Path(os.getenv("CARGA_PID", "/tmp/recabra-carga.pid"))
TOKEN_MANTENIMIENTO = "token-de-la-prueba-de-carga"
SECRETO_JWT = "secreto-de-la-prueba-de-carga-no-es-de-produccion-0123456789"
OPERADORA = "operadora"
SEDE = "CENTRO"


def _url_de_la_base() -> str:
    url = os.getenv("CARGA_DB", "").strip()
    if not url:
        sys.exit("Falta CARGA_DB (la URL del Postgres descartable).")
    anfitrion = urlsplit(url).hostname or ""
    if anfitrion not in ("127.0.0.1", "localhost", "::1"):
        sys.exit(f"CARGA_DB apunta a «{anfitrion}»: esta prueba sólo corre contra una base local.")
    return url


def _entorno() -> dict[str, str]:
    """El entorno del servidor de la prueba: como producción, sin nada que salga
    de la máquina. Lo que ya venga puesto en el entorno (los topes que se
    quieran probar) se respeta."""
    base = {
        "DATABASE_URL": _url_de_la_base(),
        "JWT_SECRET": SECRETO_JWT,
        "MANTENIMIENTO_TOKEN": TOKEN_MANTENIMIENTO,
        "OPERADOR_EMAILS": f"{OPERADORA}@carga.invalid",
        "ALTAS_POR_DIA": "100000", "ALTAS_POR_IP_DIA": "0", "ALTAS_POR_USUARIO": "2",
        "SMTP_USER": "", "SMTP_PASSWORD": "", "EMAIL_API_KEY": "", "SENTRY_DSN": "",
        "RESPALDO_PASSPHRASE": "frase-de-la-prueba-de-carga",
        "LOG_LEVEL": "WARNING", "LOG_FORMAT": "texto",
    }
    return {**base, **{k: v for k, v in os.environ.items() if k not in ("DATABASE_URL", "JWT_SECRET")}}


# ─── El servidor ──────────────────────────────────────────────────────────────

def servidor(args) -> None:
    os.environ.update(_entorno())
    sys.path.insert(0, str(BACKEND))
    inicio = time.monotonic()

    import uvicorn

    from app.main import app
    from app.services.firebase_tokens import ClaimsVerificadas, VerificadorDeIdToken, get_verificador

    class DeMentira(VerificadorDeIdToken):
        def verificar(self, id_token: str):
            if not id_token.startswith("carga:"):
                return None
            nombre = id_token[6:].strip().lower()
            return ClaimsVerificadas(
                uid=f"carga-{nombre}", email=f"{nombre}@carga.invalid",
                email_verificado=True, proveedor="password", nombre=None,
            )

    app.dependency_overrides[get_verificador] = lambda: DeMentira()

    # Las pausas del recolector de basura: una colección completa frena TODO el
    # proceso (un solo worker), y se ve como una cola larga en el p95. Las que
    # pasan de 50 ms quedan en el log del servidor de la prueba.
    import gc

    empezo = {}

    def _medir_gc(fase, info):
        if fase == "start":
            empezo[info["generation"]] = time.perf_counter()
        elif info["generation"] in empezo:
            ms = (time.perf_counter() - empezo.pop(info["generation"])) * 1000
            if ms >= 50:
                print(f"GC gen{info['generation']}: {ms:.0f} ms ({info.get('collected', 0)} objetos)",
                      file=sys.stderr, flush=True)

    gc.callbacks.append(_medir_gc)
    PID.write_text(json.dumps({"pid": os.getpid(), "inicio": time.time(), "import_s": round(time.monotonic() - inicio, 2)}))
    uvicorn.run(app, host="127.0.0.1", port=args.puerto, workers=1, log_level="warning", access_log=False)


# ─── Clientes HTTP y medición ─────────────────────────────────────────────────

def _http(puerto: int, timeout: float = 120):
    import httpx

    return httpx.Client(base_url=f"http://127.0.0.1:{puerto}", timeout=timeout)


def _leer_estado() -> dict:
    return json.loads(ESTADO.read_text()) if ESTADO.exists() else {"clientes": {}}


def _guardar_estado(e: dict) -> None:
    ESTADO.write_text(json.dumps(e))


def conexiones() -> dict:
    """Cuántas conexiones tiene abiertas Postgres (todas las bases), sin contar
    ésta: total, ociosas y trabajando."""
    import psycopg2

    cx = psycopg2.connect(_url_de_la_base())
    try:
        cur = cx.cursor()
        cur.execute(
            "SELECT count(*), count(*) FILTER (WHERE state = 'idle'), "
            "count(*) FILTER (WHERE state <> 'idle') FROM pg_stat_activity "
            "WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()"
        )
        total, ociosas, activas = cur.fetchone()
        return {"total": total, "ociosas": ociosas, "activas": activas}
    finally:
        cx.close()


def memoria_mb() -> float | None:
    """La memoria residente (RSS) del servidor, en MB."""
    try:
        pid = json.loads(PID.read_text())["pid"]
        for linea in Path(f"/proc/{pid}/status").read_text().splitlines():
            if linea.startswith("VmRSS:"):
                return round(int(linea.split()[1]) / 1024, 1)
    except Exception:  # noqa: BLE001
        return None
    return None


def _p(valores: list[float], q: float) -> float:
    if not valores:
        return 0.0
    orden = sorted(valores)
    return orden[min(len(orden) - 1, int(round(q * (len(orden) - 1))))]


# ─── Fundar ───────────────────────────────────────────────────────────────────

def _plano(sede: str) -> list[dict]:
    """Seis muebles: cuatro góndolas dobles, una punta y una nevera."""
    muebles = []
    for i in range(4):
        muebles.append({
            "id": f"f-{sede}-GON-{i + 1:02d}", "code": f"GON-{i + 1:02d}", "sede": sede, "type": "gondola",
            "gondolaType": "double", "label": f"Góndola {i + 1}", "cx": 2 + i * 3, "cz": 3, "rotY": 0,
            "w": 2.4, "d": 0.9, "h": 1.8, "color": "#818cf8",
        })
    muebles.append({"id": f"f-{sede}-PUN-01", "code": "PUN-01", "sede": sede, "type": "endcap", "label": "Punta 1",
                    "cx": 2, "cz": 6, "rotY": 0, "w": 1.2, "d": 0.6, "h": 1.8, "color": "#f59e0b"})
    muebles.append({"id": f"f-{sede}-NEV-01", "code": "NEV-01", "sede": sede, "type": "fridge", "label": "Nevera 1",
                    "cx": 6, "cz": 6, "rotY": 0, "w": 1.5, "d": 0.8, "h": 2.0, "color": "#38bdf8"})
    return muebles


def fundar(args) -> None:
    from datetime import date, timedelta

    estado = _leer_estado()
    tiempos_alta: list[float] = []
    tiempos_plano: list[float] = []
    fallas = 0
    inicio = time.monotonic()
    with _http(args.puerto) as h:
        for i in range(1, args.n + 1):
            slug = f"carga{i:04d}"
            if slug in estado["clientes"]:
                continue
            t0 = time.monotonic()
            r = h.post("/api/clientes/alta", json={
                "id_token": f"carga:duenia{i:04d}", "slug": slug, "nombre": f"Supermercado de carga {i:04d}",
                "acepta_politica": True,
            })
            if r.status_code != 200:
                fallas += 1
                print(f"  alta {slug}: HTTP {r.status_code} {r.text[:200]}", flush=True)
                continue
            tiempos_alta.append(time.monotonic() - t0)
            token = r.json()["token"]
            con = {"Authorization": f"Bearer {token}"}
            t0 = time.monotonic()
            r = h.put(f"/api/layout/{SEDE}", headers=con, json={"fixtures": _plano(SEDE), "base_updated_at": None})
            if r.status_code != 200:
                fallas += 1
                print(f"  plano {slug}: HTTP {r.status_code} {r.text[:200]}", flush=True)
            actual = h.get("/api/layout/settings", headers=con).json()
            h.put("/api/layout/settings", headers=con, json={
                "sedes": sorted({*(actual.get("sedes") or []), SEDE}),
                "catalog_labels": actual.get("catalog_labels") or {},
                "base_updated_at": actual.get("updated_at"),
            })
            hoy = date.today()
            r = h.post("/api/contratos/vender", headers=con, json={
                "sede": SEDE, "proveedor": "Proveedor de carga", "correo": "compras@carga.invalid",
                "marca": "Marca de carga", "tipo": "contrato",
                "desde": (hoy - timedelta(days=5)).isoformat(), "hasta": (hoy + timedelta(days=60)).isoformat(),
                "lineas": [{"espacio": f"{SEDE}-GON-01", "valor": 1800000, "modo_precio": "total",
                            "valor_tecleado": 1800000}],
            })
            if r.status_code != 200:
                fallas += 1
                print(f"  contrato {slug}: HTTP {r.status_code} {r.text[:200]}", flush=True)
            tiempos_plano.append(time.monotonic() - t0)
            estado["clientes"][slug] = {"token": token, "emitido": time.time()}
            if i % 10 == 0:
                _guardar_estado(estado)
                print(f"  {i}/{args.n} · alta p50 {statistics.median(tiempos_alta):.2f} s · "
                      f"conexiones {conexiones()['total']} · RSS {memoria_mb()} MB", flush=True)
    _guardar_estado(estado)
    print(json.dumps({
        "fundados": len(tiempos_alta), "fallas": fallas, "segundos": round(time.monotonic() - inicio, 1),
        "alta_p50_s": round(_p(tiempos_alta, .5), 2), "alta_p95_s": round(_p(tiempos_alta, .95), 2),
        "plano_y_contrato_p50_s": round(_p(tiempos_plano, .5), 2),
        "conexiones": conexiones(), "rss_mb": memoria_mb(),
    }, ensure_ascii=False), flush=True)


# ─── Uso concurrente ──────────────────────────────────────────────────────────

RUTAS = (
    ("sondeo", "/api/layout/revisions", 6),          # cada pestaña, cada 20 s
    ("plano", f"/api/layout/{SEDE}", 2),
    ("comercial", f"/api/spaces/comercial?sede={SEDE}", 2),
    ("indicadores", "/api/dashboard/serie", 1),
    ("estado_cuenta", "/api/auth/estado-cuenta", 1),
)


def _renovar_tokens(puerto: int, estado: dict, slugs: list[str]) -> None:
    """Los tokens viven 12 h: los que pasaron de 10 h se vuelven a pedir."""
    viejos = [s for s in slugs if time.time() - estado["clientes"][s].get("emitido", 0) > 10 * 3600]
    if not viejos:
        return
    with _http(puerto) as h:
        for slug in viejos:
            r = h.post("/api/auth/oauth", json={"id_token": f"carga:duenia{int(slug[5:]):04d}", "cliente": slug})
            if r.status_code == 200:
                estado["clientes"][slug] = {"token": r.json()["token"], "emitido": time.time()}
    _guardar_estado(estado)


def uso(args) -> None:
    """`--usuarios` personas a la vez, repartidas entre `--clientes`
    supermercados. Cada una hace lo que hace una pestaña abierta: sondea, y cada
    tanto abre el plano, lo comercial y los indicadores. `--pausa` es lo que
    espera entre un pedido y el siguiente (0 = lo más rápido que pueda; una
    pestaña de verdad sondea cada 20 s). Sin `--concentrar` cada pedido va a un
    supermercado al azar entre todos: el peor caso para los motores."""
    import random

    estado = _leer_estado()
    slugs = sorted(estado["clientes"])[: args.clientes]
    if not slugs:
        sys.exit("No hay clientes fundados: corré `fundar` primero.")
    _renovar_tokens(args.puerto, estado, slugs)
    muy_activos = slugs[: max(1, len(slugs) // 10)]
    pesos = [r for r in RUTAS for _ in range(r[2])]
    tiempos: dict[str, list[float]] = {r[0]: [] for r in RUTAS}
    errores: dict[str, int] = {}
    candado = threading.Lock()
    fin = time.monotonic() + args.segundos
    pico = {"total": 0, "activas": 0, "rss": 0.0}

    def persona(n: int) -> None:
        azar = random.Random(n)
        # Cada pestaña arranca en su momento, no todas en el mismo instante:
        # sin esto, el primer segundo es una estampida que no existe en la
        # vida real y se come el p95 de toda la medición.
        if args.pausa:
            time.sleep(args.pausa * azar.random())
        with _http(args.puerto, timeout=60) as h:
            while time.monotonic() < fin:
                # Cada persona cambia de supermercado en cada pedido: es el peor
                # caso para los motores (todos los clientes activos a la vez).
                if not args.repartir:
                    slug = slugs[n % len(slugs)]
                elif args.concentrar and azar.random() < 0.8:
                    # El 80 % de los pedidos, al 10 % de los supermercados: lo
                    # más parecido a una cartera real (pocos trabajan a diario).
                    slug = azar.choice(muy_activos)
                else:
                    slug = azar.choice(slugs)
                nombre, ruta, _ = azar.choice(pesos)
                t0 = time.monotonic()
                try:
                    r = h.get(ruta, headers={"Authorization": f"Bearer {estado['clientes'][slug]['token']}"})
                    codigo = r.status_code
                except Exception as e:  # noqa: BLE001
                    codigo = type(e).__name__
                dt = time.monotonic() - t0
                with candado:
                    if codigo == 200:
                        tiempos[nombre].append(dt)
                    else:
                        errores[f"{nombre}:{codigo}"] = errores.get(f"{nombre}:{codigo}", 0) + 1
                if args.pausa:
                    time.sleep(args.pausa * (0.5 + azar.random()))

    def vigia() -> None:
        while time.monotonic() < fin:
            try:
                c = conexiones()
                pico["total"] = max(pico["total"], c["total"])
                pico["activas"] = max(pico["activas"], c["activas"])
                pico["rss"] = max(pico["rss"], memoria_mb() or 0)
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.5)

    hilos = [threading.Thread(target=persona, args=(n,)) for n in range(args.usuarios)]
    hilos.append(threading.Thread(target=vigia))
    inicio = time.monotonic()
    for t in hilos:
        t.start()
    for t in hilos:
        t.join()
    duro = time.monotonic() - inicio
    total = sum(len(v) for v in tiempos.values())
    salida = {
        "clientes": len(slugs), "usuarios": args.usuarios, "pausa_s": args.pausa,
        "concentrado": bool(args.concentrar), "segundos": round(duro, 1),
        "pedidos_ok": total, "por_segundo": round(total / duro, 1), "errores": errores,
        "conexiones_pico": pico["total"], "conexiones_activas_pico": pico["activas"],
        "conexiones_al_final": conexiones(), "rss_pico_mb": pico["rss"],
        "rutas": {
            n: {"n": len(v), "p50_ms": round(_p(v, .5) * 1000), "p95_ms": round(_p(v, .95) * 1000),
                "max_ms": round(max(v) * 1000) if v else 0}
            for n, v in tiempos.items()
        },
    }
    print(json.dumps(salida, ensure_ascii=False), flush=True)


# ─── Mantenimiento, consola, respaldo, arranque ───────────────────────────────

def mantenimiento(args) -> None:
    with _http(args.puerto, timeout=3600) as h:
        antes = conexiones()
        t0 = time.monotonic()
        r = h.post("/api/interno/mantenimiento", headers={"X-Mantenimiento-Token": TOKEN_MANTENIMIENTO})
        dt = time.monotonic() - t0
        print(json.dumps({
            "http": r.status_code, "segundos_medidos": round(dt, 1), "respuesta": r.json(),
            "conexiones_antes": antes, "conexiones_despues": conexiones(), "rss_mb": memoria_mb(),
        }, ensure_ascii=False), flush=True)


def consola(args) -> None:
    """Las pantallas de la consola de plataforma, como operadora."""
    with _http(args.puerto, timeout=600) as h:
        r = h.post("/api/auth/oauth", json={"id_token": f"carga:{OPERADORA}"})
        if r.status_code != 200:
            sys.exit(f"La operadora no pudo entrar: HTTP {r.status_code} {r.text[:200]}")
        con = {"Authorization": f"Bearer {r.json()['token']}"}
        salida = {}
        for nombre, ruta in (("clientes", "/api/plataforma/clientes"), ("cobros", "/api/plataforma/cobros"),
                             ("adopcion", "/api/plataforma/adopcion"), ("metricas_frio", "/api/plataforma/metricas"),
                             ("metricas_caliente", "/api/plataforma/metricas"),
                             ("tendencia", "/api/plataforma/tendencia"), ("salud", "/api/plataforma/salud")):
            t0 = time.monotonic()
            r = h.get(ruta, headers=con)
            salida[nombre] = {"http": r.status_code, "ms": round((time.monotonic() - t0) * 1000),
                              "kb": round(len(r.content) / 1024, 1)}
        salida["conexiones"] = conexiones()
        salida["rss_mb"] = memoria_mb()
        print(json.dumps(salida, ensure_ascii=False), flush=True)


def respaldo(args) -> None:
    with _http(args.puerto, timeout=3600) as h:
        t0 = time.monotonic()
        r = h.post("/api/interno/respaldo", headers={"X-Mantenimiento-Token": TOKEN_MANTENIMIENTO})
        print(json.dumps({
            "http": r.status_code, "segundos": round(time.monotonic() - t0, 1),
            "mb": round(len(r.content) / 1024 / 1024, 2) if r.status_code == 200 else None,
            "bases": r.headers.get("x-respaldo-bases"), "fallas": r.headers.get("x-respaldo-fallas"),
            "detalle": None if r.status_code == 200 else r.text[:300], "rss_mb": memoria_mb(),
        }, ensure_ascii=False), flush=True)


def arranque(args) -> None:
    """Mata el servidor (si corre), lo vuelve a levantar y mide cuánto tarda en
    contestar `GET /api/health/ready` y el primer pedido de un cliente."""
    import signal

    import httpx

    if PID.exists():
        try:
            os.kill(json.loads(PID.read_text())["pid"], signal.SIGTERM)
            time.sleep(2)
        except (ProcessLookupError, KeyError, ValueError):
            pass
    registro = open(args.log, "ab")
    t0 = time.monotonic()
    subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "servidor", "--puerto", str(args.puerto)],
                     stdout=registro, stderr=registro, env={**os.environ}, start_new_session=True)
    listo = None
    while time.monotonic() - t0 < args.espera:
        try:
            if httpx.get(f"http://127.0.0.1:{args.puerto}/api/health/ready", timeout=2).status_code == 200:
                listo = time.monotonic() - t0
                break
        except Exception:  # noqa: BLE001
            pass
        time.sleep(0.1)
    salida: dict = {"listo_s": round(listo, 2) if listo is not None else None}
    if listo is not None:
        try:
            salida["import_s"] = json.loads(PID.read_text()).get("import_s")
        except Exception:  # noqa: BLE001
            pass
        estado = _leer_estado()
        slugs = sorted(estado["clientes"])
        if slugs:
            _renovar_tokens(args.puerto, estado, slugs[-1:])
            con = {"Authorization": f"Bearer {estado['clientes'][slugs[-1]]['token']}"}
            t1 = time.monotonic()
            r = httpx.get(f"http://127.0.0.1:{args.puerto}/api/layout/revisions", headers=con, timeout=120)
            salida["primer_pedido_de_un_cliente"] = {"http": r.status_code, "ms": round((time.monotonic() - t1) * 1000)}
        salida["conexiones_al_estar_listo"] = conexiones()
        salida["rss_mb"] = memoria_mb()
    print(json.dumps(salida, ensure_ascii=False), flush=True)


def medir(_args) -> None:
    print(json.dumps({"conexiones": conexiones(), "rss_mb": memoria_mb()}), flush=True)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--puerto", type=int, default=int(os.getenv("CARGA_PUERTO", "8891")))
    sub = p.add_subparsers(dest="que", required=True)
    sub.add_parser("servidor").set_defaults(f=servidor)
    f = sub.add_parser("fundar"); f.add_argument("--n", type=int, default=50); f.set_defaults(f=fundar)
    u = sub.add_parser("uso")
    u.add_argument("--clientes", type=int, default=50)
    u.add_argument("--usuarios", type=int, default=20)
    u.add_argument("--segundos", type=float, default=30)
    u.add_argument("--pausa", type=float, default=0.0)
    u.add_argument("--repartir", action=argparse.BooleanOptionalAction, default=True)
    u.add_argument("--concentrar", action="store_true",
                   help="el 80 %% de los pedidos va al 10 %% de los supermercados")
    u.set_defaults(f=uso)
    sub.add_parser("mantenimiento").set_defaults(f=mantenimiento)
    sub.add_parser("consola").set_defaults(f=consola)
    sub.add_parser("respaldo").set_defaults(f=respaldo)
    a = sub.add_parser("arranque")
    a.add_argument("--espera", type=float, default=900)
    a.add_argument("--log", default="/tmp/recabra-carga-servidor.log")
    a.set_defaults(f=arranque)
    sub.add_parser("medir").set_defaults(f=medir)
    # `--puerto` también después del subcomando.
    for s in sub.choices.values():
        s.add_argument("--puerto", type=int, default=argparse.SUPPRESS)
    args = p.parse_args()
    args.f(args)


if __name__ == "__main__":
    main()
