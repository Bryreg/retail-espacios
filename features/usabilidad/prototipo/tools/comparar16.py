# Ronda 16: la hoja «png/comparar/r16.png», cada cosa antes (ronda 15, a la izquierda) y después (a la derecha).
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
T, F, f = ImageFont.truetype(SB, 34), ImageFont.truetype(SB, 24), ImageFont.truetype(RG, 19)
FILAS = [
    ('1-corregir', '«Datos por corregir»: los 7 casos de Pendientes que faltaban', 'Antes, 3 casos. Ahora 10: sin término, ocupado sin contrato, reservado a mano, participación sin mueble, distribución con problemas o para revisar y montaje sin reporte.'),
    ('2-tablero', 'Un armado de 14 días o más sube a «Te toca a ti»', 'La Nevera 1 lleva 15 días sin armar: pasa de «Esperando a otros» a «Te toca a ti», con «Recordarle a Marta (ejemplo)».'),
    ('3-armado', '«Revisar el armado»: «Subir la foto tú»', 'Además de «Recordarle», se puede subir la foto uno mismo. Lo que le escribe a quien monta dice que no se deshace.'),
    ('4-chips', 'Contratos: el chip «Por % de la cara»', 'Las participaciones de toda la sede en una vista; cada fila abre «Dónde va en la cara».'),
    ('5-editar', 'Editar un contrato firmado: otro mueble se vende aparte', 'Al editar no se agregan muebles: una línea lo dice y lleva a «Vender otro espacio».'),
    ('6-hecho', '«Hecho hoy»: con quién lo hizo, y «Deshacer» solo en lo que no avisa', 'Aprobar una foto se deshace; recordarle a Marta (le escribe) dice «No se deshace»; lo de Andrés (ejemplo) lleva su nombre.'),
    ('7-correos', 'Ficha › Correos: qué salió, a quién y cuándo', 'Una tabla por contrato. «Ver el correo» se arma en el momento, con los datos de hoy: no se guardan copias.'),
    ('8-planogramas', 'Datos por corregir de planogramas, sin el ERP conectado', 'El caso del producto que el ERP ya no trae sale solo con el ERP conectado; sin él, una línea lo dice.'),
    ('9-archivo', 'Eliminar un archivo no se deshace', 'Antes: «Durante 10 minutos puedes deshacerlo». Ahora: se borra; si hace falta, se sube de nuevo.'),
]
COL, G, IZ = 1000, 40, 40
imgs = []
for k, _, _ in FILAS:
    par = []
    for cual in ('antes', 'despues'):
        a = Image.open(f'{P}tools/cmp-{cual}-{k}.png').convert('RGB')
        if a.width > COL: a = a.resize((COL, round(a.height * COL / a.width)))
        par.append(a)
    imgs.append(par)
W = IZ + 2 * COL + G + IZ
H = 170 + sum(150 + max(a.height, b.height) + G for a, b in imgs) + G
im = Image.new('RGB', (W, H), '#F6F7F9'); d = ImageDraw.Draw(im)
d.text((IZ, 36), 'Ronda 16: lo que faltaba dibujar para los paneles (etapa 5), con las decisiones del dueño', font=T, fill='#0F172A')
d.text((IZ, 92), 'A la izquierda, la ronda 15; a la derecha, la ronda 16. Cada pantalla entera, a 1440, está en png/ronda16/.', font=f, fill='#546072')
d.text((IZ, 128), 'Antes', font=F, fill='#546072'); d.text((IZ + COL + G, 128), 'Después', font=F, fill='#047857')
y = 170
for (k, tit, nota), (a, b) in zip(FILAS, imgs):
    d.text((IZ, y), tit, font=F, fill='#0F172A'); d.text((IZ, y + 40), nota, font=f, fill='#546072')
    y += 90
    for x, img in ((IZ, a), (IZ + COL + G, b)):
        d.rounded_rectangle((x - 1, y - 1, x + img.width + 1, y + img.height + 1), 6, outline='#C9CFD8')
        im.paste(img, (x, y))
    y += max(a.height, b.height) + 30 + G
im = im.crop((0, 0, W, y))
os.makedirs(P + 'png/comparar', exist_ok=True)
im.save(P + 'png/comparar/r16.png', optimize=True); print(im.size)
