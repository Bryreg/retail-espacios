# Ronda 19: la hoja «png/comparar/r19.png». Las 5 decisiones, una tras otra, con sus opciones de arriba abajo
# (la recomendada primero), a tamaño real para que se lean. Cada opción es el recorte de su pantalla real (tools/cmp19-*.png, de ronda19.js), con la línea
# «Si eliges …» que ya trae el recorte. Las pantallas enteras están en png/ronda19/.
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
T, F, f, fb = ImageFont.truetype(SB, 34), ImageFont.truetype(SB, 26), ImageFont.truetype(RG, 19), ImageFont.truetype(SB, 19)
DEC = [
    ('1', 'Decisión 1 · «Ya estaba armada», en «Montaje sin reporte»', 'Panel de ventas › Datos por corregir. Hoy el botón está apagado: el servidor no acepta un armado de contrato sin foto.',
     [('1a', 'A · Cambiarlo por «Subir la foto tú»'), ('1b', 'B · «Ya estaba armada», sin foto'), ('1c', 'C · Solo «Pedirle la foto»')]),
    ('2', 'Decisión 2 · «Dejarla libre», en «Ocupado sin contrato»', 'Panel de ventas › Datos por corregir. Hoy está apagado: la marca «Ocupado» vive solo en el plano viejo.',
     [('2a', 'A · «Dejarla libre» borra la marca vieja'), ('2b', 'B · «Corregirlo en el plano»'), ('2c', 'C · Como está: apagado')]),
    ('3', 'Decisión 3 · «Sigue bien así», en «Distribución para revisar»', 'Panel de ventas › Datos por corregir. Hoy está apagado: confirmar puede mandarle el armado a quien monta.',
     [('3a', 'A · Solo «Revisar la cara»'), ('3b', 'B · «Sigue bien así» sin avisar'), ('3c', 'C · «Sigue bien así» y avisa')]),
    ('4', 'Decisión 4 · Qué caras llevan planograma', 'Panel de planogramas › «Te toca a ti». Hoy lleva planograma todo mueble que no se vende. EJEMPLO suma las Góndolas 12 y 13, de la tienda.',
     [('4a', 'A · Una marca «Lleva planograma» por mueble'), ('4b', 'B · Dejarlo como está'), ('4c', 'C · Solo las caras con planograma')]),
    ('5', 'Decisión 5 · «Planograma de una cara que ya no lleva planograma»', 'Panel de planogramas › Datos por corregir. La app puso «Arreglarla en Diseñar el plano» en vez de «Volver a marcarla».',
     [('5a', 'A · Como está en la app'), ('5b', 'B · Solo «Retirar el planograma»'), ('5c', 'C · También «Volver a marcarla» (con 4 A)')]),
]
COL, G, IZ = 1400, 36, 40
W = IZ + COL + IZ
filas = []
for d, tit, nota, ops in DEC:
    imgs = []
    for k, _ in ops:
        a = Image.open(f'{P}tools/cmp19-{k}.png').convert('RGB')
        if a.width > COL: a = a.resize((COL, round(a.height * COL / a.width)), Image.LANCZOS)
        imgs.append(a)
    filas.append((tit, nota, ops, imgs))
H = 200 + sum(140 + sum(i.height + 80 for i in imgs) for *_, imgs in filas)
im = Image.new('RGB', (W, H), '#F6F7F9'); dr = ImageDraw.Draw(im)
dr.text((IZ, 36), 'Ronda 19: cinco decisiones para el dueño, cada una con sus opciones', font=T, fill='#0F172A')
dr.text((IZ, 92), 'Cada opción, dibujada en su pantalla real del prototipo (?r19=…). La primera de cada decisión es la recomendada.', font=f, fill='#546072')
dr.text((IZ, 122), 'Debajo de cada una, qué pasa si la eliges. Lo marcado con raya es lo que cambia. Pantallas enteras en png/ronda19/; detalle en MAPA.md §21.', font=f, fill='#546072')
y = 190
for tit, nota, ops, imgs in filas:
    dr.text((IZ, y), tit, font=F, fill='#0F172A'); dr.text((IZ, y + 40), nota, font=f, fill='#546072')
    y += 86
    for i, ((k, t), img) in enumerate(zip(ops, imgs)):
        x = IZ
        dr.text((x, y), t, font=fb, fill='#0F172A')
        if i == 0:
            w = dr.textlength(t, font=fb) + 14; wr = dr.textlength('Recomendada', font=fb) + 28
            dr.rounded_rectangle((x + w, y - 3, x + w + wr, y + 25), 13, fill='#0F172A'); dr.text((x + w + 14, y), 'Recomendada', font=fb, fill='#FFFFFF')
        dr.rounded_rectangle((x - 1, y + 35, x + img.width + 1, y + 37 + img.height), 6, outline='#C9CFD8')
        im.paste(img, (x, y + 36))
        y += 36 + img.height + 44
    y += 40
im = im.crop((0, 0, W, y))
os.makedirs(P + 'png/comparar', exist_ok=True)
im.save(P + 'png/comparar/r19.png', optimize=True); print(im.size)
