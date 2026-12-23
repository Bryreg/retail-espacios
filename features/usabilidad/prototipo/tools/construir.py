# Arma recabra-prototipo.html: mete en un solo archivo el CSS y el JS de src/ que nombra index.html.
# (Reescrito el 23 dic 2026 después de perder el disco: las fuentes se sacaron del HTML armado hasta la ronda 15.)
# src/imagenes.js trae las miniaturas y la foto 3D como data URI; va sin salto de línea, como iba.
import os, re, sys
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = open(os.path.join(D, 'index.html'), encoding='utf-8').read()
leer = lambda n: open(os.path.join(D, 'src', n), encoding='utf-8').read()
for n in re.findall(r'<link rel="stylesheet" href="src/([^"]+)">', s):
    s = s.replace(f'<link rel="stylesheet" href="src/{n}">', '<style>\n' + leer(n) + '\n</style>')
for n in re.findall(r'<script src="src/([^"]+)"></script>', s):
    s = s.replace(f'<script src="src/{n}"></script>', ('<script>' + leer(n) + '</script>') if n == 'imagenes.js' else ('<script>\n' + leer(n) + '\n</script>'))
assert not re.search(r'(href|src)="src/', s), 'quedó una ruta a src/'
salida = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, 'recabra-prototipo.html')
open(salida, 'w', encoding='utf-8').write(s)
print(salida, round(len(s.encode('utf-8')) / 1024), 'KB')
