# Ronda 17: la hoja «png/comparar/r17.png», cada cosa antes (ronda 16, a la izquierda) y después (a la derecha).
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
T, F, f = ImageFont.truetype(SB, 34), ImageFont.truetype(SB, 24), ImageFont.truetype(RG, 19)
FILAS = [
    ('1-pastilla', 'La pastilla de avisos de quien monta', 'Antes, 1 aviso («un proveedor quiere un espacio»). Ahora cuenta las dos clases de avisos de la tienda: 3 en EJEMPLO. El Panel de planogramas no tiene pastilla de avisos.'),
    ('2-avisos', 'Qué hacer con cada aviso', 'Cada aviso dice quién y cuándo, la nota, la foto y cómo está el espacio. Venderla · Registrar su contrato · Sacarla de venta · Descartar (estas dos se deshacen).'),
    ('3-avisar', 'Quien monta: «¿Qué quieres avisar?»', 'Antes, dos pestañas. Ahora tres opciones claras, y la línea: lo de una tarea va con «No se pudo». Nunca ve plata.'),
    ('4-enviadas', 'Quien monta: «Tus avisos» en Enviadas', 'Ve qué pasó con cada aviso suyo (Por ver, Lo vio quien administra, Se la apartaron…), sin precios.'),
    ('5-ofrecer', '«Rinde más que su espacio» pasa a ser una razón de «A quién ofrecerle espacio»', 'Trae al panel la Ficha de negociación de hoy (quién ya está, quién lo tuvo, quién renueva). «Rinde más» compara sus ventas antes y durante, no «ocupa 40 % y vende 75 %».'),
    ('6-propuesta', 'La propuesta: por qué a ese proveedor y el precio de referencia', 'Se quitan «Ocupa / Vende» y «ventas por metro de anaquel»: el ERP no dice en qué mueble se vendió. Se agregan las razones, la recomendación y 3, 6 y 12 meses a tarifa.'),
    ('7-sugerencias', '«Sugerencias de reparto», fuera de las columnas', 'Dice cuántos productos cambian y cuánto, con qué ventas, y trae «Ahora no» (se deshace). Ya no se repite como «y 1 más» en la tarjeta de la cara.'),
]
COL, G, IZ = 1000, 40, 40
imgs = []
for k, _, _ in FILAS:
    par = []
    for cual in ('antes', 'despues'):
        a = Image.open(f'{P}tools/cmp17-{cual}-{k}.png').convert('RGB')
        if a.width > COL: a = a.resize((COL, round(a.height * COL / a.width)))
        par.append(a)
    imgs.append(par)
W = IZ + 2 * COL + G + IZ
H = 170 + sum(150 + max(a.height, b.height) + G for a, b in imgs) + G
im = Image.new('RGB', (W, H), '#F6F7F9'); d = ImageDraw.Draw(im)
d.text((IZ, 36), 'Ronda 17: lo que la etapa 5 dejó afuera', font=T, fill='#0F172A')
d.text((IZ, 92), 'A la izquierda, la ronda 16; a la derecha, la ronda 17. Cada pantalla entera, a 1440, está en png/ronda17/.', font=f, fill='#546072')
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
im.save(P + 'png/comparar/r17.png', optimize=True); print(im.size)
