"""Un Siesa Hub SIMULADO, para las pruebas y los recorridos E2E del conector.

**Nunca se llama a Siesa de verdad.** Esto contesta como
``GET /siesahub/siesa/estandar/consulta/v3`` con la forma EXACTA de las fichas
de la colección de Siesa Hub (``detalle.paginacion`` con ``hay_mas_paginas``,
``detalle.Table`` con los campos de cada consulta) y sus errores: 401 «No
autorizado…», 400 «La consulta no existe o está inhabilitada», 500 ``codigo 10``
«Excepción» con el detalle de SQL Server, y la alerta «Sin registros.».

Entiende el subconjunto de ``parametros`` que manda RECABRA: condiciones
``campo OP valor`` unidas con AND, y grupos ``( … OR … )``; los textos entre
comillas simples dobles (``''2026-11-29''``). Anota cada pedido (``pedidos``)
para que una prueba vea la paginación, las cabeceras y que sólo hubo GET.

Datos FICTICIOS (``escenario``): ningún nombre ni NIT es de una empresa real.
"""
from __future__ import annotations

import json
import re
import urllib.parse
from datetime import date, timedelta

RUTA = "/siesahub/siesa/estandar/consulta/v3"

NO_AUTORIZADO = ("No autorizado, los datos proporcionados son incorrectos, por favor verifique si tiene permisos "
                 "asignados al servicio.")
SQL_CAIDO = ("A network-related or instance-specific error occurred while establishing a connection to SQL Server. "
             "The server was not found or was not accessible.")

CREDENCIALES = {"ConniKey": "ck-ficticia-7Q2c", "ConniToken": "ct-ficticia-ficticia-a91F",
                "client_id": "cid-ficticio-x0d3"}
COMPANIA = "900000000"


def _cuerpo(datos) -> bytes:
    return json.dumps(datos, ensure_ascii=False).encode("utf-8")


_TERMINO = re.compile(r"^\s*(\w+)\s*(>=|<=|<>|=|<|>|LIKE)\s*(''(.*?)''|-?\d+(?:\.\d+)?)\s*$", re.I)


def _partir(texto: str, palabra: str) -> list[str]:
    """Parte por `` AND `` (u ``OR``) fuera de paréntesis."""
    partes, nivel, actual, i = [], 0, "", 0
    sep = f" {palabra} "
    while i < len(texto):
        c = texto[i]
        if c == "(":
            nivel += 1
        elif c == ")":
            nivel -= 1
        if nivel == 0 and texto[i:i + len(sep)].upper() == sep:
            partes.append(actual)
            actual = ""
            i += len(sep)
            continue
        actual += c
        i += 1
    partes.append(actual)
    return [p.strip() for p in partes if p.strip()]


def _valor_de(fila: dict, campo: str):
    v = fila.get(campo)
    return v


def _cumple_termino(fila: dict, termino: str) -> bool:
    t = termino.strip()
    if t.startswith("(") and t.endswith(")"):
        return any(_cumple(fila, p) for p in _partir(t[1:-1], "OR"))
    m = _TERMINO.match(t)
    if not m:
        raise ValueError(termino)
    campo, op, crudo, texto = m.group(1), m.group(2).upper(), m.group(3), m.group(4)
    v = _valor_de(fila, campo)
    if v is None:
        return False
    if texto is not None:
        a, b = str(v), texto
        if op == "LIKE":
            return b.replace("%", "") in a
        # Fechas: se comparan como texto ISO (``2026-11-29T00:00:00`` ≥ ``2026-11-29``).
        if campo.lower().startswith(("idfecha", "fecha", "f120_fecha", "f200_ts", "f285_ts")) or "fecha" in campo.lower():
            a = a[:len(b)] if len(a) >= len(b) else a
    else:
        a, b = float(v), float(crudo)
    return {"=": a == b, "<>": a != b, ">=": a >= b, "<=": a <= b, "<": a < b, ">": a > b}[op]


def _cumple(fila: dict, parametros: str) -> bool:
    if not parametros or not parametros.strip():
        return True
    return all(_cumple_termino(fila, p) for p in _partir(parametros.strip(), "AND"))


class SiesaSimulado:
    """``responder(url, cabeceras)`` → ``(estado HTTP, cuerpo)``."""

    def __init__(self, tablas: dict[str, list[dict]] | None = None, *, compania: str = COMPANIA,
                 credenciales: dict | None = None):
        self.tablas = tablas or {}
        self.compania = compania
        self.credenciales = dict(credenciales or CREDENCIALES)
        #: consulta → "permiso" | "inhabilitada" | "base" | "filtros" | "tiempo" | "basura"
        self.fallas: dict[str, str] = {}
        self.pedidos: list[dict] = []
        self.sin_registros_como_alerta = True

    # Para las pruebas: lo que se puede preguntar después.
    def de(self, descripcion: str) -> list[dict]:
        return [p for p in self.pedidos if p["descripcion"] == descripcion]

    def responder(self, url: str, cabeceras: dict, metodo: str = "GET") -> tuple[int, bytes]:
        partes = urllib.parse.urlsplit(url)
        q = dict(urllib.parse.parse_qsl(partes.query, keep_blank_values=True))
        self.pedidos.append({"metodo": metodo, "ruta": partes.path, "descripcion": q.get("descripcion"),
                             "paginacion": q.get("paginacion"), "parametros": q.get("parametros", ""),
                             "idCompania": q.get("idCompania"), "cabeceras": sorted(cabeceras)})
        if metodo != "GET" or partes.path != RUTA:
            return 404, _cuerpo({"codigo": 1, "mensaje": "Recurso no encontrado", "detalle": None})
        # Las cabeceras HTTP no distinguen mayúsculas (urllib manda «Connikey»).
        bajas = {k.lower(): v for k, v in cabeceras.items()}
        if any(bajas.get(k.lower()) != v for k, v in self.credenciales.items()) or q.get("idCompania") != self.compania:
            return 401, _cuerpo({"codigo": 1, "mensaje": NO_AUTORIZADO, "detalle": None})
        descripcion = q.get("descripcion") or ""
        falla = self.fallas.get(descripcion) or self.fallas.get("*")
        if falla == "permiso":
            return 401, _cuerpo({"codigo": 1, "mensaje": NO_AUTORIZADO, "detalle": None})
        if falla == "inhabilitada":
            return 400, _cuerpo({"codigo": 1, "mensaje": "La consulta no existe o está inhabilitada", "detalle": None})
        if falla == "base":
            return 500, _cuerpo({"codigo": 10, "mensaje": "Excepción", "detalle": SQL_CAIDO})
        if falla == "filtros":
            return 400, _cuerpo({"codigo": 1, "mensaje": "Por favor verifique los filtros enviados.", "detalle": None})
        if falla == "basura":
            return 200, b"<html>no es json</html>"
        if falla == "tiempo":
            from app.services.siesa import ErrorDeSiesa

            raise ErrorDeSiesa("tiempo", tecnico="timeout simulado")
        if descripcion not in self.tablas:
            return 400, _cuerpo({"codigo": 1, "mensaje": "La consulta no existe o está inhabilitada", "detalle": None})
        m = re.fullmatch(r"numPag=(\d+)\|tamPag=(\d+)", q.get("paginacion") or "")
        if not m:
            return 400, _cuerpo({"codigo": 1, "mensaje": "Por favor verifique los filtros enviados.", "detalle": None})
        pagina, tam = int(m.group(1)), int(m.group(2))
        if tam > 100:
            return 400, _cuerpo({"codigo": 1, "mensaje": "La cantidad de registros solicitados excede el limite "
                                 "permitido. Limite = 100.", "detalle": None})
        try:
            filas = [f for f in self.tablas[descripcion] if _cumple(f, q.get("parametros", ""))]
        except ValueError:
            return 400, _cuerpo({"codigo": 1, "mensaje": "Por favor verifique los filtros enviados.", "detalle": None})
        if not filas and self.sin_registros_como_alerta:
            return 200, _cuerpo({"codigo": 1, "mensaje": "Sin registros.", "detalle": None})
        total = len(filas)
        paginas = max(1, -(-total // tam))
        if pagina > paginas:
            return 200, _cuerpo({"codigo": 1, "mensaje": f"La pagina a consultar no existe: {pagina}.", "detalle": None})
        tramo = filas[(pagina - 1) * tam: pagina * tam]
        hay_mas = pagina < paginas
        return 200, _cuerpo({"codigo": 0, "mensaje": "Transacción Exitosa", "detalle": {
            "paginacion": {"pagina_actual": pagina, "tamano_pagina": tam, "registros_pagina": len(tramo),
                           "total_registros": total, "total_paginas": paginas, "hay_mas_paginas": hay_mas,
                           "siguiente_pagina": pagina + 1 if hay_mas else None, "fin_de_datos": not hay_mas},
            "Table": tramo}})

    def instalar(self, monkeypatch) -> "SiesaSimulado":
        """Reemplaza el GET de ``services/siesa.py`` por este simulador."""
        from app.services import siesa

        def _pedir(url, cabeceras, timeout):
            dic = {k: (v.valor() if isinstance(v, siesa.Secreto) else v) for k, v in cabeceras}
            return self.responder(url, dic, "GET")

        monkeypatch.setattr(siesa, "_pedir", _pedir)
        return self


# ─── El escenario: Supermercado La Ceiba (FICTICIO) ──────────────────────────

PROVEEDORES = {
    # rowid: (NIT, DV, razón social, proveedor)
    1: ("900000000", "1", "Supermercado La Ceiba S.A.S.", 0),
    11: ("900000001", "1", "Lácteos del Valle S.A.S.", 1),
    12: ("900000002", "2", "Galletas del Norte S.A.S.", 1),
    13: ("900000003", "3", "Bebidas La Fuente S.A.S.", 1),
    14: ("900000004", "4", "Aseo Total S.A.S.", 1),
    15: ("900000005", "5", "Lácteos La Pradera S.A.S.", 1),
    16: ("900000006", "6", "Distribuidora Andina S.A.S.", 1),
}

#: Id del ítem: (nombre, rowid del proveedor habitual o None, precio base por día).
PRODUCTOS = {
    1001234: ("LECHE ENTERA 1 L BOLSA", 11, 184_000),
    1001240: ("YOGUR GRIEGO NATURAL 150 G", 11, 126_500),
    1001302: ("QUESO CAMPESINO 500 G", 11, 101_500),
    1001310: ("KUMIS 1 L", 11, 820_000),
    1001320: ("MANTEQUILLA 250 G", 11, 300_000),
    2003311: ("GALLETAS DE AVENA 300 G", 12, 74_300),
    2003320: ("GALLETAS SALTINAS 400 G", 12, 210_000),
    3005001: ("JUGO DE NARANJA 1 L", 13, 150_000),
    4007001: ("DETERGENTE LIQUIDO 2 L", 14, 90_000),
    5009001: ("BOLSA REUTILIZABLE", None, 5_000),
}
#: Compras a OTRO proveedor (además del habitual): id del ítem → rowids.
COMPRADOS_A_OTRO = {1001234: (15,), 1001240: (16,), 1001302: (15,), 2003311: (16,)}

CENTROS = (("001", "Principal"), ("002", "Norte"), ("003", "Sur"), ("004", "Estadio"), ("090", "Bodega central"))


def escenario(hoy: date, *, dias: int = 75) -> dict[str, list[dict]]:
    """Las tablas de Siesa de La Ceiba, con ventas de los ``dias`` antes de ``hoy``."""
    terceros = [{"f200_id_cia": 1, "f200_rowid": r, "f200_id": n, "f200_nit": n, "f200_dv_nit": dv,
                 "f200_id_tipo_ident": "N", "f200_ind_tipo_tercero": 2, "f200_razon_social": rs,
                 "f200_apellido1": None, "f200_apellido2": None, "f200_nombres": None, "f200_ind_cliente": 0,
                 "f200_ind_proveedor": p, "f200_ind_empleado": 0, "f200_ind_accionista": 0, "f200_ind_otros": 0,
                 "f200_ind_interno": 0, "f200_nombre_est": None, "f200_fecha_nacimiento": None,
                 "f200_id_ciiu": None, "f200_ind_estado": 1, "f200_ind_no_domiciliado": 0,
                 "f200_ts": "2026-01-15T10:00:00"}
                for r, (n, dv, rs, p) in PROVEEDORES.items()]
    items, extensiones = [], []
    for i, (id_item, (nombre, prov, _precio)) in enumerate(PRODUCTOS.items(), start=1):
        nit = PROVEEDORES[prov][0] if prov else None
        items.append({"f120_ts": "2026-01-15T10:00:00", "f120_id_cia": 1, "f120_id": id_item, "f120_rowid": 500 + i,
                      "f120_referencia": f"REF-{id_item}", "f120_descripcion": nombre,
                      "f120_descripcion_corta": nombre[:20], "f120_id_grupo_impositivo": "IVA19",
                      "f120_id_tipo_inv_serv": "INV", "f120_id_grupo_dscto": None, "f120_ind_tipo_item": 1,
                      "f120_ind_compra": 1, "f120_ind_venta": 1, "f120_ind_manufactura": 0,
                      "f120_ind_lista_precios_ext": 0, "f120_ind_lote": 0, "f120_vida_util": 0,
                      "f200_id_prov": nit, "f200_nit_prov": nit, "f120_id_sucursal_prov": "001" if nit else None,
                      "f200_id_cli": None, "f200_nit_cli": None, "f120_id_sucursal_cli": None,
                      "f120_id_unidad_inventario": "UND", "f120_id_unidad_adicional": None,
                      "f120_id_unidad_orden": "UND", "f120_id_unidad_empaque": None,
                      "f120_id_descripcion_tecnica": None, "f120_id_extension1": None, "f120_id_extension2": None,
                      "f120_notas": None, "f120_usuario_creacion": "ficticio", "f120_usuario_actualizacion": "ficticio",
                      "f120_fecha_creacion": "2025-06-01T08:00:00", "f120_fecha_actualizacion": "2026-01-15T10:00:00"})
        extensiones.append({"ts": "2026-01-15T10:00:00", "idCia": 1, "rowid": 9000 + i, "rowidItem": 500 + i,
                            "idExt1Detalle": None, "idExt2Detalle": None, "indEstado": 1, "fechaInactivacion": None,
                            "fechaCreacion": "2025-06-01T08:00:00", "rowidFoto": None, "notas": None,
                            "usuarioInactivacion": None, "usuarioCreacion": "ficticio",
                            "usuarioActualizacion": "ficticio", "fechaActualizacion": "2026-01-15T10:00:00",
                            "idExtension1": None, "idExtension2": None, "rowidMovtoEntidad": None,
                            "porcMaxExcesoKit": 0, "porcMinExcesoKit": 0, "idUnidadValidacionKit": None,
                            "idBarrasPrincipal": f"770{id_item:010d}", "idPlanKit": None, "rowidItemExtGen": None,
                            "indGumUnificado": 0})
    ext_de = {id_item: 9000 + i for i, id_item in enumerate(PRODUCTOS, start=1)}
    compras = []
    rowid = 1
    mes = (hoy.replace(day=1) - timedelta(days=1)).replace(day=1)
    for id_item, (_n, prov, _p) in PRODUCTOS.items():
        for r in ((prov,) if prov else ()) + COMPRADOS_A_OTRO.get(id_item, ()):
            compras.append({"idCia": 1, "idPeriodo": mes.year * 100 + mes.month, "anoMes": mes.year * 100 + mes.month,
                            "fechaCubo": mes.isoformat() + "T00:00:00", "idConcepto": 401, "idMotivo": "01",
                            "idCoDocto": "001", "rowidTerceroComprador": None, "rowidTerceroProv": r,
                            "idSucursalProv": "001", "rowidItemExt": ext_de[id_item], "rowidBodega": 1,
                            "idCoMovto": "001", "indNaturaleza": 1, "cant1": 100, "cant2": 0, "costoProm": 1000,
                            "vlrBruto": 100000, "vlrDsctos": 0, "vlrImp": 19000, "vlrImpDescontable": 19000,
                            "frecuencia": 1, "idUnMovto": "01", "idMonedaDocto": "COP", "vlrBrutoAlt": 0,
                            "vlrDsctosAlt": 0, "vlrImpAlt": 0, "idProyecto": None, "rowidCcosto": None,
                            "rowidItemExtSobrecos": None, "rowid": rowid, "indConsignacion": 0})
            rowid += 1
    centros = [{"f285_id_cia": 1, "f285_id": co, "f285_descripcion": d, "f285_id_regional": "01",
                "f285_ind_estado": 1, "f285_ts": "2026-01-15T10:00:00"} for co, d in CENTROS]
    ventas = []
    rowid = 1
    for k in range(dias, 0, -1):
        dia = hoy - timedelta(days=k)
        for co, factor in (("001", 1.0), ("002", 0.5), ("003", 0.25)):
            for id_item, (_n, _prov, precio) in PRODUCTOS.items():
                bruto = round(precio * factor)
                dscto = round(bruto * 0.05)
                dev = round(bruto * 0.02) if dia.day % 7 == 0 else 0
                ventas.append({"idCia": 1, "idCo": co, "idFecha": dia.isoformat() + "T00:00:00",
                               "rowidItemExt": ext_de[id_item], "vlrBrutoVenta": float(bruto),
                               "vlrDsctoVenta": float(dscto), "vlrImpVenta": float(round((bruto - dscto) * 0.19)),
                               "costoPromedioVenta": float(round(bruto * 0.7)), "vlrBrutoDev": float(dev),
                               "vlrDsctoDev": float(round(dev * 0.05)), "vlrImpDev": float(round(dev * 0.19)),
                               "costoPromedioDev": 0.0, "cant1Venta": 10.0, "cant2Venta": 0.0,
                               "cant1Dev": 1.0 if dev else 0.0, "cant2Dev": 0.0, "rowid": rowid})
                rowid += 1
    return {"API_v2_CentrosOperacion": centros, "API_v2_Terceros": terceros, "API_v2_Items": items,
            "enterprise_mc_items_extensiones_v1": extensiones, "enterprise_c_acum_compras_v1": compras,
            "enterprise_vts_acum_ventas_fecha_v1": ventas}


def base_de(ventas: list[dict], co: str, rowid_ext: int, desde: date, hasta: date) -> tuple[float, float, float]:
    """La cuenta esperada de un ítem en un centro y un período: (bruta,
    descuentos, devoluciones netas)."""
    b = d = v = 0.0
    for f in ventas:
        dia = date.fromisoformat(f["idFecha"][:10])
        if f["idCo"] == co and f["rowidItemExt"] == rowid_ext and desde <= dia <= hasta:
            b += f["vlrBrutoVenta"]
            d += f["vlrDsctoVenta"]
            v += f["vlrBrutoDev"] - f["vlrDsctoDev"]
    return b, d, v
