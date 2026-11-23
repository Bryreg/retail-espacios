"""El aviso de IndexNow (`backend/scripts/indexnow.py`): lo que arma, sin red."""
import importlib.util
from pathlib import Path

GUION = Path(__file__).resolve().parents[1] / "scripts" / "indexnow.py"


def _modulo():
    spec = importlib.util.spec_from_file_location("indexnow_de_prueba", GUION)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_saca_del_sitemap_solo_las_direcciones_del_sitio():
    m = _modulo()
    xml = """<?xml version="1.0"?><urlset>
      <url><loc>https://www.ejemplo.com/</loc></url>
      <url><loc> https://www.ejemplo.com/glosario </loc></url>
      <url><loc>https://otro.example/robo</loc></url>
      <url><loc>https://www.ejemplo.com.malo.example/</loc></url>
    </urlset>"""
    assert m.direcciones_del_sitemap(xml, "https://www.ejemplo.com") == [
        "https://www.ejemplo.com/", "https://www.ejemplo.com/glosario",
    ]


def test_el_aviso_lleva_el_dominio_la_llave_y_donde_comprobarla():
    m = _modulo()
    cuerpo = m.cuerpo_del_aviso("https://www.ejemplo.com", "abcdef1234567890", ["https://www.ejemplo.com/"])
    assert cuerpo == {
        "host": "www.ejemplo.com",
        "key": "abcdef1234567890",
        "keyLocation": "https://www.ejemplo.com/abcdef1234567890.txt",
        "urlList": ["https://www.ejemplo.com/"],
    }


def test_no_manda_nada_con_una_direccion_o_una_llave_mal_escritas(capsys):
    m = _modulo()
    assert m.main(["http://sin-https.example", "abcdef1234567890"]) == 2
    assert m.main(["https://www.ejemplo.com/ruta", "abcdef1234567890"]) == 2
    assert m.main(["https://www.ejemplo.com", "corta"]) == 2
    assert m.main(["https://www.ejemplo.com", "con espacios y / barras"]) == 2
