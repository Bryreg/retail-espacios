# Ronda 20: las hojas de comparación. Cada opción es el recorte de su pantalla real (tools/cmp20-*.png, de ronda20.js, a
# deviceScaleFactor 2), con la línea «Si eliges …» que ya trae el recorte. La recomendada va primero.
#   png/comparar/r20.png     las 11 decisiones en una hoja, a tamaño real (recortes a la mitad: 1 px = 1 px de pantalla);
#   png/comparar/r20-1.png   decisiones 1 a 4 (Diseñar el plano y el contrato), nítida (al doble);
#   png/comparar/r20-2.png   decisiones 5 a 8 (Planogramas);
#   png/comparar/r20-3.png   decisiones 9 a 11 (quien monta).
# Los recortes de celular (390 de ancho) van uno al lado del otro; los de 1440, uno debajo del otro.
import os
from PIL import Image, ImageDraw, ImageFont
P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
SB = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'; RG = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
DEC = [
    ('1', 'Decisión 1 · Eliminar un mueble que tiene contrato', 'Diseñar el plano. Hoy el diálogo promete que el contrato «queda en Pendientes», pero el servidor no guarda el plano (contrato vivo).',
     [('1a-panel', 'A · No se elimina: «Se vende» no se desmarca'), ('1a', 'A · El diálogo, con «Ver el contrato»'), ('1b', 'B · «Eliminar y terminar el contrato»'), ('1c', 'C · Que quede en Pendientes (cambia una regla del servidor)')]),
    ('2', 'Decisión 2 · «Deshacer» en los avisos de Diseñar el plano', 'Hoy el «Deshacer» de cualquier aviso deshace lo último, no lo de ese aviso; y es un paso atrás, no «durante 10 minutos».',
     [('2a', 'A · Solo el último aviso trae «Deshacer»'), ('2b', 'B · Cada aviso deshace lo suyo'), ('2c', 'C · Como el dibujo: 10 minutos')]),
    ('3', 'Decisión 3 · «Empezar copiando el plano de EJEMPLO»', 'Hoy copia sin nada comercial, pero un mueble sin modelo pierde alto, color, entrepaños, módulo y cómo se vende.',
     [('3a', 'A · La ficha física entera'), ('3b', 'B · Como está hoy')]),
    ('4', 'Decisión 4 · «Editar este mueble» y los tres puntos («…») de la tarjeta', 'El dibujo abre el contrato entero con ese mueble abierto. Hoy la ficha abre un solo mueble y la tarjeta, todo cerrado.',
     [('4a', 'A · El contrato entero, con la Punta de góndola 2 abierta'), ('4b', 'B · Hoy, desde la ficha: solo ese mueble'), ('4b-tarjeta', 'B · Hoy, desde la tarjeta: todo cerrado')]),
    ('5', 'Decisión 5 · Sugerir el reparto: topes y reserva', 'El spec los pide; hoy no hay, ni dónde guardarlos sin tocar la base.',
     [('5a', 'A · Dos reglas fijas'), ('5b', 'B · Por cara, que se cambian (tabla nueva)'), ('5c', 'C · Sin topes, como hoy')]),
    ('6', 'Decisión 6 · Qué se mide por defecto', 'Hoy, mitad unidades y mitad pesos (el dibujo). Cambió también las «Sugerencias de reparto» del Panel de planogramas.',
     [('6a', 'A · Mitad y mitad (así está)'), ('6b', 'B · En pesos, como antes'), ('6c', 'C · Cada cara elige (tabla nueva)')]),
    ('7', 'Decisión 7 · «Del ERP», al agregar productos', 'Hoy salen solo los productos de la sede. La búsqueda en el catálogo del ERP ya existe (la usa el planograma de siempre).',
     [('7a', 'A · Buscar en el catálogo del ERP'), ('7b', 'B · Como está hoy')]),
    ('8', 'Decisión 8 · Las formas «Estantes» y «A mano»', 'Hoy siguen en la vista «Caras» (el editor de siempre); la página nueva dibuja franjas.',
     [('8a', 'A · Un enlace a «Caras»'), ('8b', 'B · Las formas en la página nueva'), ('8c', 'C · Solo franjas')]),
    ('9', 'Decisión 9 · Quien monta, solo con su app', 'Hoy conserva la barra de administración, «Tus sedes» y el Panel de ventas con Indicadores.',
     [('9a', 'A · Solo la barra de su app'), ('9b', 'B · Como está hoy')]),
    ('10', 'Decisión 10 · «Tomar la foto» de un toque (espacio vendido)', 'Hoy abre el formulario de montaje de siempre; la foto de un planograma ya es de un toque.',
     [('10a', 'A · Cámara y confirmar'), ('10b', 'B · El formulario de hoy')]),
    ('11', 'Decisión 11 · La ruta desde la entrada y el plano isométrico', 'Hoy la tarea trae el plano chico sin ruta. El isométrico de «Nuevo planograma» va en las dos opciones.',
     [('11a', 'A · La ruta desde la entrada'), ('11b', 'B · El plano chico, como hoy'), ('11a-nuevo', 'A y B · El isométrico en «Nuevo planograma»')]),
]


def hoja(nombre, titulo, decs, esc):
    k = esc / 2  # los recortes vienen al doble
    T, F, f, fb = (ImageFont.truetype(SB, round(34 * esc)), ImageFont.truetype(SB, round(26 * esc)), ImageFont.truetype(RG, round(19 * esc)), ImageFont.truetype(SB, round(19 * esc)))
    IZ, COL, G = round(40 * esc), round(1400 * esc), round(32 * esc)
    def cargar(c):
        a = Image.open(f'{P}tools/cmp20-{c}.png').convert('RGB')
        a = a.resize((round(a.width * k), round(a.height * k)), Image.LANCZOS) if k != 1 else a
        if a.width > COL: a = a.resize((COL, round(a.height * COL / a.width)), Image.LANCZOS)
        return a
    bloques = []
    for d, tit, nota, ops in decs:
        imgs = [cargar(c) for c, _ in ops]
        # Filas: los angostos (celular y paneles) se juntan de lado mientras quepan
        filas, fila, ancho = [], [], 0
        for (c, t), im in zip(ops, imgs):
            if fila and (ancho + G + im.width > COL or im.width > COL * 0.6 or fila[-1][2].width > COL * 0.6):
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
    dr.text((IZ, round(92 * esc)), 'Cada opción, dibujada en su pantalla real del prototipo (?r20=…). La primera de cada decisión es la recomendada.', font=f, fill='#546072')
    dr.text((IZ, round(122 * esc)), 'Debajo de cada una, qué pasa si la eliges. Lo marcado con raya es lo que cambia. Pantallas enteras en png/ronda20/; detalle en MAPA.md §22.', font=f, fill='#546072')
    y = round(190 * esc)
    for tit, nota, filas in bloques:
        dr.text((IZ, y), tit, font=F, fill='#0F172A'); dr.text((IZ, y + round(40 * esc)), nota, font=f, fill='#546072')
        y += round(86 * esc); primera = True
        for fl in filas:
            x, alto = IZ, cab(fl, primera)
            for c, t, img in fl:
                yy = y
                if primera and t.startswith('A'):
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


hoja('r20', 'Ronda 20: once decisiones para el dueño, cada una con sus opciones', DEC, 1)
hoja('r20-1', 'Ronda 20 (1 de 3): Diseñar el plano y el contrato, decisiones 1 a 4', DEC[:4], 2)
hoja('r20-2', 'Ronda 20 (2 de 3): Planogramas, decisiones 5 a 8', DEC[4:8], 2)
hoja('r20-3', 'Ronda 20 (3 de 3): quien monta, decisiones 9 a 11', DEC[8:], 2)
