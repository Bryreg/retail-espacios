# Ronda 18: la hoja «png/comparar/r18.png», cada cosa antes (ronda 17, a la izquierda) y después (a la derecha).
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
T, F, f = ImageFont.truetype(SB, 34), ImageFont.truetype(SB, 24), ImageFont.truetype(RG, 19)
FILAS = [
    ('1-cerrado', '«Hecho hoy», cerrado: las 5 últimas y «Ver todo (9)»', 'Antes salía todo lo de hoy, una fila por acción. Ahora, las 5 últimas; al pie «Las 5 últimas de 9» y «Ver todo (9)».'),
    ('2-abierto', '«Hecho hoy», abierto: todo lo de hoy y «Ver menos»', 'Al abrirlo salen las 9, con las mismas reglas: «Deshacer», «No se deshace», «Ya no se puede deshacer» y quién lo hizo. «Ver menos» vuelve a las 5.'),
]
COL, G, IZ = 1000, 40, 40
imgs = []
for k, _, _ in FILAS:
    par = []
    for cual in ('antes', 'despues'):
        a = Image.open(f'{P}tools/cmp18-{cual}-{k}.png').convert('RGB')
        if a.width > COL: a = a.resize((COL, round(a.height * COL / a.width)))
        par.append(a)
    imgs.append(par)
W = IZ + 2 * COL + G + IZ
H = 170 + sum(150 + max(a.height, b.height) + G for a, b in imgs) + G
im = Image.new('RGB', (W, H), '#F6F7F9'); d = ImageDraw.Draw(im)
d.text((IZ, 36), 'Ronda 18: «Hecho hoy» muestra las 5 últimas y «Ver todo»', font=T, fill='#0F172A')
d.text((IZ, 92), 'A la izquierda, la ronda 17 (con sus datos: 2 acciones); a la derecha, la ronda 18 (9 acciones). Cada pantalla entera, a 1440, está en png/ronda18/.', font=f, fill='#546072')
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
im.save(P + 'png/comparar/r18.png', optimize=True); print(im.size)
