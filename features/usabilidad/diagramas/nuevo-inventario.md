# RECABRA nuevo: inventario de pantallas y funciones (prototipo 3, ronda 9)

**Fecha:** 18 dic 2026.

**Fuente:** `prototipo3/recabra-prototipo.html` (código en `prototipo3/src/`) y su inventario `prototipo3/MAPA.md`. Abrí con Playwright 25 rutas de MAPA.md, de las tres personas, y todas existen y muestran su pantalla. Se suma lo aprobado en `features/usabilidad/spec.md` y `features/usabilidad/prototipo/README.md`.

Lleva **el mismo formato y las mismas zonas** que `actual-inventario.md`, para comparar fila por fila. Lo que la app de hoy tiene y el prototipo **no dibuja** va marcado **«sin dibujar todavía»**: no se inventa cómo sería.

**Cuentas:**
- **42 pantallas o vistas con trabajo propio**, contando capas, diálogos y las 4 pestañas de Configuración. Además hay 6 estados que cruzan todo: éxito con deshacer, deshabilitado con motivo, vacío, cargando, error y «no existe».
- **Unas 160 funciones a la vista**, contadas igual que en el actual (por los «·» de la columna «Qué se puede hacer»; el actual da 249 con la misma regla).
- **23 piezas de la app de hoy sin dibujar**: las cajas rayadas del diagrama.
- **0 funciones sin pantalla dibujadas.** El prototipo solo da por hechos el ERP (productos y ventas para «Sugerir el reparto») y el aviso a quien monta al vender o publicar.

**Quién es quién:**

| Persona | Qué es |
|---|---|
| **Administración** | La dueña o quien vende. |
| **Quien monta** | Trabaja en el celular y nunca ve plata. |
| **Proveedor** | Entra con un enlace y solo ve lo suyo. |

**No hay operador de plataforma dibujado, ni distinción entre dueño y administración.**

---

## 1. Página pública y entrada (sin sesión): sin dibujar todavía

| # | Hoy en la app | En el prototipo |
|---|---|---|
| 1 | Portada «La tienda explicada» | **Sin dibujar todavía.** |
| 2 | Ingresar o crear una cuenta, y registrar un supermercado nuevo | **Sin dibujar todavía.** |
| 3–4 | Páginas de contenido y precios públicos | **Sin dibujar todavía.** |
| 5–6 | Política de datos y Términos | **Sin dibujar todavía.** |

## 2. Enlaces sin contraseña

| # | Hoy en la app | En el prototipo |
|---|---|---|
| 7 | Montaje por enlace del correo | **Sin dibujar todavía.** Quien monta usa su app del celular (zona 6), que supone una cuenta. |
| 8 | Guía del planograma por enlace | **Sin dibujar todavía.** La guía llega como tarea a la app de quien monta. |
| 8b | — | **Nuevo:** el enlace del proveedor (zona 7). |

## 3. Estados de la cuenta: sin dibujar todavía

| # | Hoy | En el prototipo |
|---|---|---|
| 9–12 | Aceptar una política nueva, cuenta suspendida, pago atrasado, vuelta de Wompi | **Sin dibujar todavía.** |

## 4. El armazón

| # | Dónde | Lo que ve el usuario | Quién | Qué se puede hacer | Código |
|---|---|---|---|---|---|
| 13 | Barra de arriba y barra de la sede | **Barras** | Administración | Logo y «← Todas las sedes» (cambiar de sede **siempre vuelve al Inicio**, con el foco en la última abierta) · «Buscar espacio, proveedor o contrato» (Ctrl K) · «Ayuda» · «Configuración» · avatar (tu cuenta) · «Saltar al contenido» · **5 pestañas de la sede**: Vender, Panel de ventas (con su número), Planogramas, Panel de planogramas (con su número) y Diseñar el plano · nombre de la sede, «De práctica» y la fecha de hoy · Esc cierra lo de más arriba | `src/app.js › marco()` |
| 14 | Ctrl K | **Buscador** (capa) | Administración | Atajos con el campo vacío: vender, vence en 7 días, fotos por revisar, diseñar · resultados agrupados por espacio, proveedor, contrato y planograma · solo en esta sede o «Buscar en todas las sedes» · ↑ ↓ Enter Esc | MAPA §1.2 |
| 15 | «Ayuda» | **Ayuda de la pantalla** | Administración | 3 pasos por pantalla (9 pantallas) · glosario «Palabras de RECABRA» · la «i» de cada término | MAPA §1.3 |

## 5. Administración

| # | Ruta | Lo que ve el usuario | Qué se puede hacer | A qué lleva |
|---|---|---|---|---|
| 16 | `#inicio` | **Tus sedes** | Configuración inicial (4 de 5 pasos, «Seguir») · una fila por sede con la **miniatura del plano**: libre, vendido, apartado y en parte, la plata contratada al mes, lo que vence en 30 días («Ver cuáles») · **«Te toca a ti»** con el número y hasta 3 tarjetas con su botón · «Ver los N de ventas» y «de planogramas» · sede sin plano: «Diseñar el plano» · «Agregar sede» (diálogo, con deshacer) · «La última que abriste» | La sede (panel o Vender), los paneles, Diseñar |
| 17 | `#s/X/vender[/K]` | **Vender espacios adicionales** | Plano isométrico con la leyenda y «Solo lo libre» · elegir el tipo (el plano lo ilumina) y sus códigos · **varios muebles de varios tipos** · lo ocupado dice hasta cuándo · lo que vence, resaltado con sus días (`?f=vencen`) · números negros = «Te toca a ti» · resumen fijo de lo elegido y «Continuar con el contrato» · «Vender un espacio» · vacío: «Diseñar el plano» | Venta 1 y 2 |
| 18 | `#s/X/venta/1` | **Venta 1 · Qué y cuándo** | Atajos de 1, 3 y 6 meses, Navidad, Escolar · otras fechas · libres en tus fechas por tipo, con «Elegir» · ocupado: cuándo se libera y 3 parecidos · libres solo una parte («Desde el…») · plegado «Vendidos o apartados», con «Vender el N % libre» · Cancelar | Venta 2 |
| 19 | `#s/X/venta/2` | **Venta 2 · Para quién y a qué precio** | Fechas con «Cambiar» · «Mostrar en 3D» · proveedor (recientes primero) y marca · **valor total, mensual o % de las ventas**, y «Cambiar» el precio · **una fila por mueble con sus propias fechas, proveedor y marca** (lápiz, «Igual que los demás»), con borde rojo si choca · por partes: entera, 50 % o 30 % · correo y nota · error «Falta el proveedor» | Venta 3 |
| 20 | `#s/X/venta/3` | **Venta 3 · Mostrárselo** (visor 3D en capa o página) | Vista previa · «Mostrar en pantalla completa» · con varios proveedores, «Mostrar a …» uno por uno · tres tomas · se puede saltar | Venta 4 |
| 21 | `#s/X/venta/4` | **Venta 4 · Cerrar la venta** | La frase por proveedor · «Qué pasa al cerrar» · alertas que frenan (choque de fechas, falta el proveedor) · **«Apartar sin firmar»** (7 días) · **«Firmar contrato»** («Firmando…») · Atrás · Cancelar | Venta lista |
| 22 | `#s/X/venta/listo` | **Venta lista** | **Deshacer durante 10 min** · «Subir el dibujo» · «Ver su tarjeta» · «Vender otro espacio» | Revisar el armado, Vender |
| 23 | `#s/X/vender/panel` | **Panel de ventas** | Frase que suma muebles y contratos · «Exportar CSV» · «Vender un espacio» · «También»: libres («Vender uno»), aviso de quien monta («Venderla»), rinde más («Preparar propuesta») · **tres columnas:** Te toca a ti (Revisar la foto, Firmar contrato, Renovar, Subir el dibujo), Esperando a otros («Recordarle a…»), Todo bien, y «Ya terminó» · **tabla de contratos:** buscador, chips de 7, 30 y 90 días, por armar, bajo la tarifa; columnas que se ordenan; varios muebles por fila; total «Vigentes hoy» y lo que no se suma; 6 por página; «Ver en el plano»; cargando, error y vacío · «Hecho hoy» con deshacer · **Valor contratado** · «Rinde más que su espacio» | Ficha, armado, venta, propuesta |
| 24 | `…/panel?contrato=ID` | **Ficha del contrato** (cajón) | Muebles del contrato, cada uno con lo suyo · historial y lo pendiente · «Ver en el plano», «Firmar contrato», «Renovar» · Esc | Vender, venta |
| 25 | `…/panel?m=ID#armado` | **Revisar el armado (ventas)** | Cómo debe quedar frente a la foto · motivo · **Aprobar** / **Pedir otra foto** (con deshacer) · «Recordarle a…» · «Subir la foto o el dibujo» · chips «También por revisar» | — |
| 26 | `#s/X/vender/negociacion/…` | **Propuesta (rinde más que su espacio)** | Sus ventas antes y durante · ventas por metro de anaquel · precio que fijas tú · «Ver la lámina» · «Venderle el 30 %» | Lámina, venta |
| 27 | `#lamina/X/…` | **Lámina para el proveedor** | Solo sus datos · «Enviar por correo» y «Descargar PDF» (avisos) · «Mostrar en la reunión» | Vista del proveedor |
| 28 | `#s/X/planogramas[/K]` | **Planogramas** | **Minimapa «Dónde queda» arriba de la lista** · **«Nuevo planograma»** · caras sin planograma con «Crear» · publicar con fecha (deshacer) · «Nueva versión de esta cara» · **Agregar productos** (diálogo del ERP) · **Ubicar en la cara** (frentes − y +) · Sugerir el reparto · Guía numerada (aviso) · **Historial** (diálogo) · cara vacía: «Copiar de otra cara» · «Ver cómo va en el Panel» | Nuevo, sugerir, borrador, panel |
| 29 | `#s/X/planogramas/nuevo` | **Nuevo planograma** | Tipo de mueble → plano iluminado → cara sin planograma → «Crear el planograma» (vacío, con deshacer) · las que ya tienen: «Nueva versión» · «¿No está tu mueble? Márcalo en Diseñar el plano» | Planogramas, Diseñar |
| 30 | `…/K/sugerir` | **Sugerir el reparto** | Medir por unidades, pesos o mezcla (margen deshabilitado: falta el costo) · periodo y topes · hoy frente a lo sugerido, con el porqué · «Cambiar en Configuración» · «Pasar al borrador» | Borrador |
| 31 | `…/K/borrador` | **Borrador** | Agregar, ubicar, sugerir · «Publicar»: a quien monta le llega el armado | — |
| 32 | `#s/X/planogramas/panel` | **Panel de planogramas** | Frase que suma caras · CSV · tres columnas: Te toca a ti (Revisar la foto, Abrir el borrador, Publicarlo, Agregar productos, Crear), Esperando a otros («Recordarle»), Todo bien · tabla de caras (buscar, ordenar) · «Hecho hoy» · **Revisar el armado:** Armado bien / Hay que corregir · sugerencias de reparto por revisar | Planogramas |
| 33 | `#s/X/diseno[/ID]` | **Diseñar el plano** (solo diseño) | Deshacer · Guardar · catálogo (los más usados, «Ver los demás», tus muebles a medida) · poner tocando el plano o en el centro · arrastrar o mover con flechas (10 cm y 50 cm) · acercar, encajar · elegir de una lista · Rotar, Duplicar · panel del mueble: medidas, caras, dónde; **«Se vende» y/o «Lleva planograma»** · «Eliminar el mueble» (con confirmación y deshacer) · viniendo de Nuevo planograma, las caras resaltadas | Mueble a medida |
| 34 | `#s/X/diseno/nuevo?paso=1-3` | **Crear un mueble a medida** | 1 qué mueble es (5 bases) · 2 medidas con − y +, campo, deslizador y **3D en vivo** · 3 nombre, para qué sirve, caras · «Crear y ponerlo en el plano» | Diseñar |
| 35 | `#s/norte/diseno` | **Sede sin plano** | Configuración inicial · «Primera vez aquí» · «Dibujar el primer mueble» · «Empezar copiando el plano de EJEMPLO» | Diseñar |
| 36 | `#config/…` | **Configuración**, en 4 pestañas | **Tarifas** al mes por tipo («Cambiar»: solo un aviso) y Temporadas · **Equipo:** «Invitar a alguien» (aviso) y qué hace y qué ve cada uno · **Ajustes:** «Espacio según ventas» (qué se mide, periodo, topes, reserva) y «Borrar la sede de ejemplo» · **Plan y cuenta:** plan, sedes, renovación (solo lectura) | — |
| — | — | Pago del plan y cuentas de cobro · copia, bitácora y mis datos · Siesa, llaves del ERP y avisos por correo · servicio al cliente (chat) · reporte de plataforma | **Sin dibujar todavía.** | — |

## 6. Quien monta (celular; nunca ve plata)

| # | Ruta | Lo que ve el usuario | Qué se puede hacer |
|---|---|---|---|
| 37 | `#monta`, `#monta/ID`, `/enviada`, `#monta/enviadas` | **Hoy armas N cosas · Una tarea · Foto enviada · Enviadas** | Tareas de los dos caminos (espacio vendido y planograma) · nota si piden otra foto · «Es parte de un contrato de N muebles» · dónde queda (el camino y el plano) · cómo debe quedar (estante o lista numerada de productos y frentes) · «Tomar la foto» · fotos esperando revisión · barra inferior Hoy, Enviadas, Avisar |
| 38 | `#monta/aviso`, `#monta/no` | **Avisar · Vender lo hace quien administra** | Elegir el espacio, quién lo quiere y una nota · «Enviar el aviso», que llega a «También» del panel · si entra donde no puede, ve el motivo y «Avisar» |

## 7. El proveedor (con su enlace)

| # | Ruta | Lo que ve el usuario | Qué se puede hacer |
|---|---|---|---|
| 39 | `#mostrar/…?como=prov`, `#lamina/…?como=prov` | **Tu espacio en 3D · Tu espacio y tus ventas** | Visor 3D con tres tomas · su lámina, solo con lo suyo · cualquier otra ruta: «Esta parte es del supermercado» |
| — | — | Correos del contrato | **Sin dibujar todavía.** |

## 8. Consola de la plataforma: sin dibujar todavía

Consola, sesión de asesoría, informe para el cliente, bandeja del chat y reporte de un cliente: **sin dibujar todavía.**

## 9. Funciones sin pantalla propia: sin dibujar todavía

El prototipo no dibuja tareas programadas, correos, importaciones ni integraciones. Solo **supone** tres cosas:
- que hay ventas y productos del ERP («Sugerir el reparto», «Agregar productos», «Rinde más que su espacio»);
- que a quien monta **le llega** el armado al vender o publicar;
- que «Recordarle a…» manda algo.

## 10. Lo nuevo que no existe hoy

- **Inicio por sedes** con la miniatura del plano, y cambiar de sede volviendo al Inicio.
- **Vender por tipo de mueble** con el plano iluminado.
- **Contrato de varios muebles y varios proveedores**, cada mueble con sus fechas, proveedor y marca; con varios proveedores, cada uno firma su parte.
- **Paneles en tres columnas**, con una sola cuenta: muebles en ventas y caras en planogramas.
- **Deshacer** en todo lo que cambia algo, durante 10 minutos, y **«Hecho hoy»**.
- **Nuevo planograma** por tipo, plano iluminado y cara; minimapa arriba de la lista.
- **Sugerir el reparto según ventas**, con topes y reserva para productos nuevos.
- **Propuesta y lámina** para «Rinde más que su espacio».
- **Vista del proveedor con enlace**, solo con lo suyo.
- **Quien monta con su app:** Hoy, Enviadas y Avisar.
