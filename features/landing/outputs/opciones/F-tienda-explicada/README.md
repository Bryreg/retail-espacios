# F · «La tienda explicada» — el dibujo aprobado

**Aprobado por el dueño el 2026-12-02** («Aprobado, prográmalo»). Es la portada vigente:
`frontend/src/pages/Landing/` es este dibujo llevado a código, y `../../copy.md` es su texto.

- `index.html` — el dibujo, tal como se aprobó (se abre con doble clic; usa `img/sala.png` y
  `img/logo-oscuro.svg`, que están al lado; no baja nada de la red).
- `dibujo-aprobado-1280.png` — el mismo dibujo, en imagen.

## Qué es

Una página que empieza por el **dolor** y lo muestra sobre la tienda:

1. **Hero.** El titular dice qué es RECABRA —«Todo lo que se exhibe en tu supermercado, en un solo
   plano.»— y debajo la tienda de ejemplo lleva seis casos numerados: cada uno es algo que pasa
   cuando los espacios se llevan en una hoja de cálculo, y lo que RECABRA hace con eso.
2. **El problema.** Los seis dolores, en tarjetas.
3. **Servicios — «Con qué lo resuelve».** Siete, cada uno con un dibujo hecho en la propia página
   (no capturas de la app).
4. **Planes** y **cierre**.

## Por qué reemplazó a la E («La fusión»)

La E contaba las funciones con una cámara que el scroll movía sobre el plano. Al dueño le
preocupaba que quien llegara **no entendiera de qué va el negocio ni por qué comprar**. Se
dibujaron cinco tipos de página con la skill `ui-ux-pro-max` (catálogo, antes y después, recorrido,
tienda explicada, póster) y eligió la 4; después pidió que contara el dolor, que los números fueran
en orden (1-2-3 a la izquierda, 4-5-6 a la derecha) y que los servicios se dibujaran en el estilo
de la página en vez de llevar capturas.

## Decisiones del dueño que quedaron en el dibujo

- **El titular afirma, no pregunta**, y cubre las dos mitades del producto: el alquiler a
  proveedores y los planogramas de lo que es de la casa. Lo eligió entre cinco (el «B»).
- **Oscuro**, como la sala a media luz de siempre.
- **Nada inventado**: ni cifras de mercado, ni clientes, ni testimonios. Los ejemplos van
  rotulados «ejemplo» y la tienda es la sembrada en `datos.ts`.

## En qué se aparta el código del dibujo

- La tienda del hero **no es una imagen**: es el plano vivo (`PlanoIsometrico.tsx`), con los pines
  colgados de muebles de verdad. Se puede tocar un mueble, acercar, y conserva «Ver en 3D», con
  una fila discreta de botones bajo la tienda que el dibujo no muestra.
- El **menú** no lleva «Cómo empiezas»: esa sección no está dibujada.
- El **pie** es el de siempre (las columnas de enlaces y el bloque legal), no la línea del dibujo.
- **Planes**: el valor sale del build, no se escribe a mano, y las condiciones de pago y de mora
  van en letra pequeña bajo las dos tarjetas, con la redacción de antes.
- Se conservó el **botón claro/oscuro** de la barra.
- En pantallas angostas las seis etiquetas van **en lista debajo de la tienda**, con el número
  sobre cada mueble.

## Dos textos corregidos después de aprobar

Al llevarlo a código, dos frases no cuadraban con el producto y el dueño pidió cambiarlas
(2026-12-02); `index.html` y la imagen ya las traen corregidas:

- Servicio 03: los correos de comercial y proveedor salen al guardar; el de quien monta, cuando
  está la planometría.
- Dolor 5: la guía de montaje no es «la misma para todas las sedes»; «lo que decide la oficina
  llega escrito a cada sede».
