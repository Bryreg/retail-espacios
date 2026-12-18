# Encargo: RECABRA, versión profesional (prototipo 3)

Eres el diseñador principal de producto de un software que se **vende a supermercados**. Tu trabajo es llevar el prototipo aprobado a **calidad de producto comercial**: que se vea y se sienta profesional, al nivel del admin de Shopify, el tablero de Stripe o Linear (su estructura y su rigor, no su piel).

Lo que dijo el dueño, con sus palabras:
- «El concepto está bien, le falta diseño.»
- «Sé riguroso, es un sistema comercializable que debe verse y sentirse profesional.»
- Antes: «Pulcro, que cada cosa esté ahí por algo, que pueda cerrar trato y revisar información todo a la mano.»
- Antes: «Que la forma de presentar los datos sea la más óptima para lo que están diseñados.»
- Antes: «Se ve muy obvio que es hecho con IA»; lo rechazó.
- Antes: «Entre menos mejor, solo lo necesario» y «todo está relacional y debe ir conectado».

(`...` = `/tmp/claude-0/-home-user/b6c0cfa6-704d-5de3-b0d7-7586acd1bc8e/scratchpad`)

## 1. Qué es fijo: el concepto aprobado
- **`/home/user/retail-espacios/features/usabilidad/spec.md`** es la fuente de verdad. Su **sección 3 (la estructura) manda**:
  - Inicio con las sedes;
  - dentro de la sede, dos caminos (Vender espacios adicionales y Planogramas), cada uno con su panel de control;
  - «Diseñar el plano» aparte, solo para diseño, con muebles del catálogo y a medida;
  - Configuración para todo el supermercado.

  En cada decisión D1–D20, E1 y E2 rige la primera opción.
- **El prototipo aprobado en concepto** es `.../prototipo2/recabra-prototipo.html` (con su código en `.../prototipo2/`) y sus PNG en `.../prototipo2/png/`.
  - **Conserva:** su contenido, sus flujos, sus conexiones y su objeto de datos único. Puedes partir de su código.
  - **Rehaz:** todo el diseño.

## 2. Qué arreglas: la auditoría maestra
Lee entero `.../auditoria-maestra/informe.md`. Sus capturas y medidas están en `.../auditoria-maestra/capturas/` y `medidas/`.

- **Los 20 problemas de B** (sección 3 del informe) se resuelven todos.
- **Los «Requisitos de diseño para la próxima versión»** (sección 5) se cumplen todos. Son obligatorios, no sugerencias: la escala tipográfica, la de espaciado, la paleta con su contraste, los componentes, los estados, las tablas, cómo se muestra cada dato y la accesibilidad.
- **Lo que A hace mejor** (sección 4 del informe) se conserva:
  - funciona en celular y portátil;
  - foco diseñado;
  - buscador con Ctrl K;
  - lo pendiente se ve al entrar: las 3 primeras alertas en la tarjeta de cada sede;
  - lo que vence está a 1 clic;
  - el asistente de muebles con vista 3D en vivo.

**El plano de Vender es isométrico.** El dueño lo declaró innegociable y le gusta, con la fecha de liberación escrita sobre cada mueble. Puedes recortarlo de las capturas reales de A (`.../ux-auditoria/capturas/12-*.png`, `10-*.png`) o dibujarlo en SVG isométrico. Cumple lo de la auditoría:
- rótulos que no se pisan;
- lo elegido con un borde de 3 px y ✓;
- los estados con trama y texto, no solo con color.

La planta ortogonal queda para «Diseñar el plano», como hoy.

**Paleta:**
- **Sin ámbar, oro ni ocre:** el dueño los prohibió.
- **Los colores de estado**, como propone la auditoría:
  - libre `#047857`;
  - vendido `#B42318`;
  - vendido en parte `#DD6B20`, con texto `#9A4A0F`;
  - apartado `#1D6FD8`.

  Verifica sus pares con un validador de contraste y de daltonismo.
- **Los colores de los productos en planogramas** no pueden repetir los de estado.

## 3. Herramientas que tienes que usar
Lee las skills de `/home/user/retail-espacios/.claude/skills/` y aplícalas:
- `frontend-design` y `ui-ux-pro-max`: dirección, tipografía y sistema;
- `design-system`: tokens en tres capas (primitivo → semántico → componente);
- `emil-design-eng`: los detalles de interacción y pulido;
- `web-design-guidelines`;
- `frontend-ui-engineering`: accesibilidad;
- `nielsen-usability-heuristics`;
- `planogram-optimization`: para que las herramientas de planograma se sientan de un profesional del retail.

**Referencias de estructura para tablas** (no copies la piel):
- tablas administrativas con una frase de resumen arriba («2 de 6 con problemas»);
- números tabulares alineados a la derecha;
- estados con punto y texto;
- encabezados que ordenan;
- fila de total;
- filas de 40 px.

**Tokens:** defínelos primero, en un `:root` (color, tipografía, espaciado, radios, sombras, alturas de control). **Todo** el CSS los usa; no quedan valores sueltos.

## 4. Reglas que no cambian
- **Quien monta nunca ve plata;** la cifra no existe en su vista.
- **El proveedor solo ve lo suyo:** nada de otros proveedores, montos de otros, rankings ni la plata de la sede.
- **El sistema sugiere y una persona decide;** el % contratado nunca cambia solo.
- **Escritura:**
  - español neutro, de «tú», sin palabras en inglés visibles;
  - plata completa («$ 450.000»);
  - fechas «16 dic 2026» (hoy es el 16 dic 2026);
  - nombres de tienda antes que códigos.
- **Datos de ejemplo,** con «(ejemplo)» y sin nombres reales.
  - Los mismos datos de un solo objeto, de modo que todo cuadre entre pantallas.
  - Puedes usar Google Fonts.
- **Solo dibujo:**
  - el repo no se toca: ni archivos, ni commits;
  - no abras producción ni otros servicios externos;
  - detén por su PID los procesos que arranques.

## 5. Qué entregas
En `.../prototipo3/`:
- **El prototipo navegable** (`index.html`), con todas las pantallas y estados del prototipo 2, más los que la auditoría pide que faltan:
  - búsqueda;
  - orden y filtros en las tablas;
  - estados vacío, cargando y error;
  - éxito con deshacer.
- **`recabra-prototipo.html`, autocontenido:** CSS dentro e imágenes en data URI, incluidas las miniaturas del mapa. Que abra sin ninguna imagen rota.
- **`png/`:** un PNG por pantalla y estado, con `00-mapa.png`. Más el escritorio en 1280 y 1920 de Inicio, Vender y el panel de ventas, y las vistas de quien monta y del proveedor a 390 px.
- **`tokens.md`:** el sistema en una página (escala, paleta con contrastes, componentes y estados).

## 6. Cómo te verificas (no entregues sin esto)
Con Playwright (`require('playwright')`, `chromium.launch()` sin opciones) y axe (`@axe-core/playwright`, en `/home/user/retail-espacios/frontend/node_modules`):
1. **Enlaces:** se recorren todos; ninguno roto y ningún error de JavaScript.
2. **axe:** ninguna falla en ninguna pantalla.
3. **Desborde:** nada se sale a 1024, 1280, 1366 ni 1920 px. Quien monta y el proveedor, a 390 px.
4. **Tokens:**
   - cuenta los tamaños de letra distintos en uso: como mucho los 7 de la escala;
   - las alturas de botón: como mucho 3;
   - los márgenes y espacios, solo de la escala;
   - ningún texto por debajo de 12 px.
5. **Teclado:**
   - la venta completa y la aprobación de una foto se pueden hacer solo con Tab, Enter y Esc;
   - el foco se ve siempre;
   - Esc cierra los paneles y el visor.
6. **Objetivos táctiles:** 24 px como mínimo en escritorio y 44 px en el celular.
7. **Color:**
   - contraste de 4,5:1 en el texto y 3:1 en bordes e íconos;
   - simula protanopía y deuteranopía en el plano y en las etapas: ningún estado depende solo del color.
8. **Reglas de negocio:** busca en el texto de las vistas de quien monta y del proveedor que no haya nada prohibido.
9. **Mira cada PNG tú mismo.** Pregúntate si un gerente de supermercado pagaría por esto. Si algo se ve de plantilla o «hecho con IA», rehazlo.

## 7. Respuesta final
En 25 líneas como máximo:
- la ruta del HTML autocontenido;
- los PNG agrupados;
- el resultado de cada verificación de la sección 6, con números;
- qué decidiste en diseño y por qué;
- qué del spec o de la auditoría no cerró, para volver al texto en vez de resolverlo distinto en silencio.
