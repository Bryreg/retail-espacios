# Ronda 21: las hojas de comparación. Cada opción es el recorte de su pantalla real (tools/cmp21-*.png, de ronda21.js, a
# deviceScaleFactor 2), con la línea «Si eliges …» que ya trae el recorte. La recomendada va primero.
#   png/comparar/r21.png     las 10 decisiones y el tablero en una hoja, de conjunto (tres recortes por fila);
#   png/comparar/r21-1.png   decisiones 1 a 3 (el panel del mueble y la ficha), nítida (dos recortes por fila, a tamaño real);
#   png/comparar/r21-2.png   decisiones 4 y 5 (el asistente a medida);
#   png/comparar/r21-3.png   decisiones 6 a 8 (la primera vez, Revisar y Ordenar, el catálogo);
#   png/comparar/r21-4.png   decisiones 9 y 10 y el tablero «¿Así está bien?».
# Cada hoja queda por debajo de 8000 px de alto, lo más que acepta el chat del dueño.
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
DEC = [
    ('1', 'Decisión 1 · «Cómo le dicen aquí»: un segundo nombre para cada mueble', 'Choca con la regla «Un solo nombre por mueble» (un contrato ya cayó en el mueble equivocado por eso). No se programó.',
     [('1a', 'A · No se agrega: un solo nombre, el código'), ('1b', 'B · Una nota que solo se ve en el panel'), ('1c', 'C · Como el dibujo: «Cómo le dicen aquí»')]),
    ('2', 'Decisión 2 · Dónde se cambian las medidas exactas, las partes y los archivos', 'Con el diseño nuevo, de un mueble que no es a medida, hoy solo se cambian apagando «Probar el diseño nuevo».',
     [('2a', 'A · «Más del mueble», en el mismo panel'), ('2b', 'B · «Abrir en el editor de siempre»'), ('2c', 'C · Como hoy: nada en el panel')]),
    ('3', 'Decisión 3 · «Para qué sirve» en la ficha a medida', 'Hoy se marca en el mueble que se pone al crear la ficha; la ficha no lo guarda (haría falta guardarlo aparte).',
     [('3a', 'A · Como hoy, y una frase lo dice'), ('3b', 'B · En la ficha (tabla nueva)'), ('3b-ficha', 'B · La ficha técnica lo muestra')]),
    ('4', 'Decisión 4 · El asistente «Crear un mueble a medida»', 'Quedó el de «Mis muebles» con la cabecera y los pasos del dibujo. La A es como quedó: se programa sin tocar la base.',
     [('4a-1', 'A · Paso 1: las 11 familias'), ('4a-2', 'A · Paso 2: medidas con − y +'), ('4a-3', 'A · Paso 3: cómo se vende y de dónde salen las medidas'), ('4b-1', 'B · Paso 1: las 5 bases del dibujo'), ('4b-2', 'B · Paso 2: deslizadores y «Módulos»'), ('4b-3', 'B · Paso 3: «Una cara / Dos caras»')]),
    ('5', 'Decisión 5 · ¿Hay que marcar al menos una casilla al crear?', 'La ronda 19 permitió ninguna en el mueble; el dibujo del asistente apagaba «Crear» sin ninguna. Hoy se permite ninguna.',
     [('5a', 'A · Se permite ninguna'), ('5b', 'B · Al menos una')]),
    ('6', 'Decisión 6 · La fecha de la barra en una sede sin plano', 'El spec (F3) la esconde; el dibujo la muestra. Hoy está escondida.',
     [('6a', 'A · Se esconde (así está)'), ('6b', 'B · Se ve, como el dibujo')]),
    ('7', 'Decisión 7 · «Revisar el plano» y «Ordenar los códigos»', 'Hoy son el panel de Revisar de siempre y «Renumerar el plano», no las páginas del dibujo.',
     [('7a', 'A · La página «Revisar el plano»'), ('7a-ordenar', 'A · La página «Ordenar los códigos»'), ('7b', 'B · Hoy: el panel de Revisar'), ('7b-ordenar', 'B · Hoy: «Renumerar el plano»')]),
    ('8', 'Decisión 8 · Los 5 más usados del catálogo', 'Hoy son los 5 fijos del dibujo.',
     [('8a', 'A · Los que más usas, contados'), ('8b', 'B · Fijos (así está)')]),
    ('9', 'Decisión 9 · «Viniste desde Nuevo planograma»', 'El aviso de vuelta no se programó.',
     [('9a', 'A · Se agrega, como el dibujo'), ('9b', 'B · Sin el aviso (así está)')]),
    ('10', 'Decisión 10 · Las tarifas de una sede sin plano', 'El spec (F3) las esconde en una sede vacía; hoy Sede Norte sale en Tarifas como las demás.',
     [('10a', 'A · Se esconden'), ('10b', 'B · Como hoy: sale la sede vacía')]),
    ('T', '¿Así está bien? · Lo que ya se programó distinto al dibujo', 'Para aceptar en bloque, o elegir cuál cambiar. La 3 no es distinta al dibujo: va con la decisión 2.',
     [('tablero', 'Las 4, lado a lado')]),
]


def hoja(nombre, titulo, decs, esc, cols=1):
    k = esc / 2  # los recortes vienen al doble
    T, F, f, fb = (ImageFont.truetype(SB, round(34 * esc)), ImageFont.truetype(SB, round(26 * esc)), ImageFont.truetype(RG, round(19 * esc)), ImageFont.truetype(SB, round(19 * esc)))
    IZ, COL, G = round(40 * esc), round(1400 * esc), round(32 * esc)
    def cargar(c):
        a = Image.open(f'{P}tools/cmp21-{c}.png').convert('RGB')
        a = a.resize((round(a.width * k), round(a.height * k)), Image.LANCZOS) if k != 1 else a
        mx = (COL - (cols - 1) * G) // cols
        if a.width > mx: a = a.resize((mx, round(a.height * mx / a.width)), Image.LANCZOS)
        return a
    bloques = []
    for d, tit, nota, ops in decs:
        imgs = [cargar(c) for c, _ in ops]
        # Filas: los angostos (celular y paneles) se juntan de lado mientras quepan
        filas, fila, ancho = [], [], 0
        for (c, t), im in zip(ops, imgs):
            if fila and (ancho + G + im.width > COL or (cols == 1 and (im.width > COL * 0.6 or fila[-1][2].width > COL * 0.6))):
                filas.append(fila); fila, ancho = [], 0
            fila.append((c, t, im)); ancho += (G if len(fila) > 1 else 0) + im.width
        if fila: filas.append(fila)
        bloques.append((tit, nota, filas))
    lh = round(26 * esc)
    def partir(t, w):  # el rótulo, en renglones que quepan sobre su recorte
        dr0 = ImageDraw.Draw(Image.new('RGB', (1, 1))); L, r = [], ''
        for p in t.split(' '):
            if r and dr0.textlength(r + ' ' + p, font=fb) > w: L.append(r); r = p
            else: r = (r + ' ' + p).strip()
        return L + [r]
    def cab(fl, reco):  # alto de los rótulos de una fila
        return max((len(partir(t, max(i.width, round(240 * esc)))) + (1 if reco and t.startswith('A') and n == 0 else 0)) * lh for n, (c, t, i) in enumerate(fl)) + round(10 * esc)
    H = round(200 * esc) + sum(round(130 * esc) + sum(cab(fl, True) + max(i.height for _, _, i in fl) + round(44 * esc) for fl in filas) for *_, filas in bloques)
    W = IZ * 2 + COL
    im = Image.new('RGB', (W, H), '#F6F7F9'); dr = ImageDraw.Draw(im)
    dr.text((IZ, round(36 * esc)), titulo, font=T, fill='#0F172A')
    dr.text((IZ, round(92 * esc)), 'Cada opción, dibujada en su pantalla real del prototipo (?r21=…). La primera de cada decisión es la recomendada.', font=f, fill='#546072')
    dr.text((IZ, round(122 * esc)), 'Debajo de cada una, qué pasa si la eliges. Lo marcado con raya es lo que cambia. Pantallas enteras en png/ronda21/; detalle en MAPA.md §23.', font=f, fill='#546072')
    y = round(190 * esc)
    for tit, nota, filas in bloques:
        dr.text((IZ, y), tit, font=F, fill='#0F172A'); dr.text((IZ, y + round(40 * esc)), nota, font=f, fill='#546072')
        y += round(86 * esc); primera = True
        for fl in filas:
            x, alto = IZ, cab(fl, primera)
            for c, t, img in fl:
                yy = y
                if primera and t.startswith('A '):
                    wr = dr.textlength('Recomendada', font=fb) + round(28 * esc)
                    dr.rounded_rectangle((x, yy - round(3 * esc), x + wr, yy + round(23 * esc)), round(13 * esc), fill='#0F172A'); dr.text((x + round(14 * esc), yy), 'Recomendada', font=fb, fill='#FFFFFF')
                    yy += lh; primera = False
                for r in partir(t, max(img.width, round(240 * esc))):
                    dr.text((x, yy), r, font=fb, fill='#0F172A'); yy += lh
                dr.rounded_rectangle((x - 1, y + alto - 1, x + img.width + 1, y + alto + img.height + 1), round(6 * esc), outline='#C9CFD8')
                im.paste(img, (x, y + alto))
                x += max(img.width, round(240 * esc)) + G
            y += alto + max(i.height for _, _, i in fl) + round(44 * esc)
        y += round(40 * esc)
    im = im.crop((0, 0, W, y))
    os.makedirs(P + 'png/comparar', exist_ok=True)
    im.save(P + f'png/comparar/{nombre}.png', optimize=True); print(nombre, im.size)


hoja('r21', 'Ronda 21: diez decisiones de Diseñar el plano, y el tablero (vista de conjunto)', DEC, 1, 3)
hoja('r21-1', 'Ronda 21 (1 de 4): el panel del mueble y la ficha, decisiones 1 a 3', DEC[:3], 2, 2)
hoja('r21-2', 'Ronda 21 (2 de 4): el asistente a medida, decisiones 4 y 5', DEC[3:5], 2, 2)
hoja('r21-3', 'Ronda 21 (3 de 4): la primera vez, Revisar y el catálogo, decisiones 6 a 8', DEC[5:8], 2, 2)
hoja('r21-4', 'Ronda 21 (4 de 4): decisiones 9 y 10, y «¿Así está bien?»', DEC[8:], 2, 2)
