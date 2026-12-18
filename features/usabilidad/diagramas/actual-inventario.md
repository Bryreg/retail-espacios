# RECABRA actual: inventario de pantallas y funciones

**Fecha:** 18 dic 2026.

**Fuente:** el código de `main` (`origin/main` = `df1137e`) en `/home/user/retail-espacios`. La rama de trabajo no cambia nada de `frontend/src` ni de `backend/app` respecto de `main` (se comprobó con `git diff`).

Se leyeron:
- el enrutador (`frontend/src/App.tsx`, `frontend/src/modulos.ts`);
- el armazón: menú, «Más», buscador y Ajustes;
- las páginas, cajones, modales y asistentes;
- las 31 rutas de la API (`backend/app/routers/`) y el mantenimiento diario (`backend/app/main.py`);
- las capturas de A de la auditoría (`auditoria-maestra/capturas/A-*.png` y `ux-auditoria/capturas/`).

**No se abrió producción ni se usaron credenciales de Siesa.**

**Quién es quién:**

| Persona | En el código | Qué es |
|---|---|---|
| **Dueño** | `rol_cliente = dueño` | Quien administra y además ve Equipo, Cuenta y suscripción, la copia de seguridad, «Mis datos» y el reporte de plataforma. |
| **Administración** | rol `admin` | Todo lo comercial; no ve lo de la cuenta. |
| **Quien monta** | rol `worker`, o alguien con un enlace firmado sin cuenta | Trabajadora o mercaderista. |
| **Proveedor** | — | **No tiene cuenta.** Lo toca a través de correos, de lo que se le muestra en la reunión (3D y lámina) y, si monta él, de los enlaces de montaje y de guía. |
| **Operador de RECABRA** | `plataforma` | Consola de la plataforma. |

**Cuentas:**
- 45 pantallas o vistas con trabajo propio, contando cada cajón o modal grande. Son 49 si se cuentan una por una las 5 páginas de contenido.
- 249 funciones a la vista, contadas por los «·» de la columna «Qué se puede hacer».
- 34 funciones sin pantalla propia (sección 9).

---

## 1. Página pública y entrada (sin sesión)

| # | Ruta | Lo que ve el usuario | Quién | Qué se puede hacer | A qué lleva | Código |
|---|---|---|---|---|---|---|
| 1 | `/` | **Portada «La tienda explicada»** | Cualquiera | Ver los 6 casos numerados sobre la tienda isométrica (acercar, alejar, centrar, ficha de cada mueble) · ver el video «Qué resuelve RECABRA, en un minuto» · tema claro u oscuro · menú de secciones · «Ingresar» · «Empieza gratis» | Ingreso (2), Precios (4), páginas de contenido (3) y Política (5) | `pages/Landing/Landing.tsx`, `PlanoIsometrico.tsx`, `SeccionVideo.tsx` |
| 2 | `/login`, `/#registro` (hoja sobre la portada) | **Ingresar a RECABRA / Crear una cuenta** | Cualquiera | Entrar con Google o con correo · olvidé mi contraseña · reenviar el correo de verificación · probar con otra cuenta · aceptar una invitación (`?invitacion=`) o seguir sin ella · **registrar un supermercado nuevo** (alta: nombre y enlace; nace en plan gratis con la sede de ejemplo) · aceptar la Política de datos | Dentro: Inicio (16) o, si es operador, Consola (40) | `pages/Login.tsx`, `components/IngresoPortada.tsx`; API `auth`, `alta` |
| 3 | `/que-es-recabra`, `/como-funciona`, `/guia/espacios-de-exhibicion-en-supermercados`, `/glosario`, `/preguntas-frecuentes` | **Páginas de contenido** (5) | Cualquiera, y buscadores | Leer · ir a Precios o a Ingresar · cada página también existe en Markdown (`/<ruta>.md`) | Ingreso, Precios | `src/publico/contenido/*.md`, `scripts/sitio/` (se generan como HTML en el build) |
| 4 | `/precios` | **Planes y precio** (público) | Cualquiera | Comparar plan gratis y plan pago; precio en línea o por transferencia | Ingreso | `contenido/precios.md` |
| 5 | `/politica-datos` | **Política de Tratamiento de Datos** | Cualquiera | Leer | Portada | `pages/PoliticaDatos.tsx` |
| 6 | `/terminos` | **Términos del servicio** | Cualquiera, cuando están vigentes | Leer | Portada | `pages/Terminos.tsx` |

## 2. Enlaces que abren sin contraseña (los usa quien monta, también el del proveedor)

| # | Ruta | Lo que ve el usuario | Quién | Qué se puede hacer | A qué lleva | Código |
|---|---|---|---|---|---|---|
| 7 | `/?t=<token>` → `?montaje=1` (y `?montar=CODIGO`) | **Montaje de un espacio** (el enlace del correo de montaje) | Quien monta: mercaderista del proveedor o del supermercado | Ver solo su espacio y dónde queda (plano cercano o toda la tienda) · ver la planometría en grande · decir «¿Lo montaste?»: sí con foto (cámara o galería) o «No se pudo» con motivo · corregir y registrar de nuevo · avisos si el enlace venció, si el contrato se canceló o si quedó a medias · **sin precios** | Termina ahí | `pages/Montaje.tsx`, `components/Montaje/FormularioMontaje.tsx`, `MiZonaEnLaCara.tsx`; API `montaje` |
| 8 | `/?guia&t=<token>` | **Guía de montaje del planograma** | Quien monta el planograma (a quien se le mandó) | Ver una cara y una versión · ir tachando los números de la hoja · ver la cara en grande · imprimir la hoja · «¿Cómo quedó?»: «Quedó montada» (foto opcional) o «No se pudo» con motivo · leer qué hay que corregir si la revisión dijo «no coincide» · corregir el aviso · **sin precios** | Termina ahí | `pages/GuiaDeMontaje.tsx`, `components/Guia/HojaDeGuia.tsx`; API `guia` |

## 3. Estados de la cuenta (encima de cualquier pantalla)

| # | Ruta | Lo que ve el usuario | Quién | Qué se puede hacer | A qué lleva | Código |
|---|---|---|---|---|---|---|
| 9 | (diálogo) | **Acepta la Política / los Términos** | Cualquiera con sesión, cuando hay una versión nueva | Aceptar · «Ahora no» | La pantalla de abajo | `components/ModalConsentimiento.tsx` |
| 10 | (pantalla entera) | **Cuenta suspendida** | El supermercado suspendido | Ver la suscripción · volver a consultar el estado · cerrar sesión | Suscripción | `components/BloqueoCuenta.tsx` |
| 11 | (franja) | **Aviso de la cuenta** (pago atrasado, etc.) | Dueño y administración | «Ver suscripción» · volver a consultar | Ajustes › Cuenta | `components/AvisoCuentaBanner.tsx` |
| 12 | `/pago-en-linea?ref=…` | **Estamos confirmando tu pago / Pago confirmado / No se completó** (vuelta de Wompi) | Dueño | Esperar la confirmación del servidor (consulta cada pocos segundos durante un minuto) · volver a consultar · volver a RECABRA | Inicio | `pages/PagoEnLineaVuelta.tsx`; API `pago_en_linea` |

## 4. El armazón (presente en todas las pantallas de adentro)

| # | Dónde | Lo que ve el usuario | Quién | Qué se puede hacer | Código |
|---|---|---|---|---|---|
| 13 | Barra superior y menú lateral | **Menú y barra** | Todos (quien monta ve 3 entradas; en el celular, barra inferior) | **Menú:** Inicio · Vender › Contratos · Montar › Montajes, Planogramas · Seguir › Indicadores · Preparar › Plano de la sede, Mis muebles, Tarifas · Planes y precio · Ajustes · Equipo y Cuenta y suscripción (solo el dueño). En el Plano el menú se achica a íconos («Plano», «Planes»). **Barra:** elegir la sede (desplegable) y cuántos muebles tiene · «Buscar» (Ctrl K) · «Más» (las acciones raras o peligrosas de esa pantalla; se pueden **fijar hasta 3 en la barra**) · «?» Ayuda · estado de sincronización (sincronizado / guardado en este equipo / error, con «Volver a leer») · «Pendientes» con contador · menú de la persona (Ajustes, Planes y precio, tema claro u oscuro, Plataforma si es operador, cerrar sesión) · burbuja «Servicio al cliente» · banner «Sede de ejemplo» con «Borrar la sede de ejemplo» | `components/Armazon/MenuDeModulos.tsx`, `Mas.tsx`, `pages/Dashboard.tsx`, `components/SyncStatus/` |
| 14 | Ctrl K | **Buscador** | Todos (sin funciones de plata para quien monta) | Buscar una función (30 acciones con sinónimos: «renovar», «excel», «habeas data»…), un espacio por código o un término del glosario | `components/Armazon/Buscador.tsx`, `src/acciones.ts` |
| 15 | «?» | **Ayuda de esta pantalla** | Todos | Qué hace la pantalla y el glosario de sus términos (14 términos; los de plata no se le muestran a quien monta) · «Abrir el diccionario de métricas» | `components/Armazon/Ayuda.tsx`, `acciones.ts › GLOSARIO` |

## 5. Dentro de la sede: administración y dueño

| # | Ruta | Lo que ve el usuario | Quién | Qué se puede hacer | A qué lleva | Código |
|---|---|---|---|---|---|---|
| 16 | `/` | **Inicio** («Hola · esto es lo que pide atención hoy en …») | Todos (quien monta, sin plata) | **Configuración inicial**, 6 pasos: crear las sedes, dibujar el plano, definir las tarifas, responsables por sede, invitar al equipo y primer contrato; «Ocultar» · 4 cifras: contratos activos, por vencer en 30 días, montajes por resolver y canon del mes, cada una con «Ver cuáles» · **Piso de la sede** (plano isométrico con estados, filtro por estado) · **Pendientes de hoy** con «Ver los N» · «Nuevo contrato» · fecha del día · «Planilla» · «Tarifas» · franja del plan (gratis, activar el plan, borrar la sede de ejemplo, agregar sede) | Contratos (17), Indicadores (24) con el filtro puesto, Montajes (27), Pendientes (26), Ajustes (37), ficha del espacio (21) | `components/Inicio/Inicio.tsx`, `ConfiguracionInicial.tsx`, `components/Plan/PlanEnPantalla.tsx` |
| 17 | `/contratos` | **Contratos** (vender) | Administración | **Fechas:** «¿Para qué fechas?» desde/hasta, atajos de 1, 3 y 6 meses, Temporadas · **Piso:** plano isométrico (girar, acercar, centrar; tocar espacios para sumarlos) o **Línea de tiempo** (huecos libres → «Contratar estas fechas») · **Cuándo se libera cada espacio** (escalera con cursor «si arrancas el … → N libres») · **Tarifa de referencia** por tipo · **El contrato:** qué se vende (entero, por tramos, por entrepaños, por porcentaje; «Bajar a», «Todo lo que queda»), a quién y cuándo (proveedor con autocompletar, marca, desde/hasta, cambiar fechas), cómo se cobra (precio fijo o % de las ventas; total o al mes; corte al final o cada mes; volver a la tarifa), correo y nota para el proveedor, planometría (subir o quitar) · **«Ver en 3D»** (24) · «Guardar contrato» (firma) · «Reservar hasta…» (apartar con fecha) · «Empezar de nuevo» · «Armar otro contrato» · editar un contrato y «Guardar y reenviar» · cancelar un contrato · en el plan gratis se arma pero no se guarda | Visor 3D (18), Planilla (19), Tarifas (20), Temporadas, ficha (21) | `components/Contrato/ModoVender.tsx` (1520 líneas), `CamposDelContrato.tsx`, `LineaDelContrato.tsx`, `LineaDeLaSede.tsx`, `ParaQueFechas.tsx`, `Planometria.tsx`, `ConfirmarEdicion.tsx`, `CancelarContrato.tsx`, `components/Libera/Libera.tsx`; API `vender`, `spaces`, `reservas` |
| 18 | (modal desde Contratos) | **Ver en 3D / Presentar** (visor de venta) | Administración, mostrándoselo al proveedor | Tomas (de frente, tres cuartos, de cerca) · pantalla completa · «Las otras caras del contrato» · **probar el producto del proveedor** (buscar, subir un producto con foto y medidas, quitar) · «Antes y después» · «Cómo va» · **«La lámina»** y «Bajar la propuesta» (imagen o PDF para mandarle) · cambiar el nombre del proveedor · con o sin el arte · «Volver al contrato» | Contratos | `components/Contrato/VisorDeVenta.tsx` (1218), `StoreEditor3D/EditorDeFicha.tsx` |
| 19 | (cajón desde Contratos, Inicio o «Más») | **Cargar contratos desde planilla** | Administración | Subir un Excel o CSV · ver la validación fila por fila · «Guardar N y avisar» (manda los correos) · volver al mapa | Contratos | `components/CargaMasiva/CargaMasiva.tsx`; API `leases/bulk` |
| 20 | (modal) | **Tarifas de referencia** | Administración | Canon mensual por tipo de mueble, general y por sede · reintentar | — | `components/RatesModal/RatesModal.tsx`; API `layout/rates` |
| 20b | (modal) | **Temporadas** | Administración | Ajustar los días de cada temporada (Navidad, Black Friday…) y si se vende · volver al valor sugerido | — | `components/SeasonPicker/SeasonsModal.tsx` |
| 21 | (cajón sobre cualquier plano) | **Ficha del espacio** | Todos (sin plata para quien monta) | Estado y fechas · línea de tiempo del espacio («Ver todos») · «Vender» o «Vender el N %» · «Renovar» · «Editar contrato» · ver la foto del montaje · «No coincide con la tienda» (reporte) · «Ver la exhibición en 3D» · «Abrir en Distribución» · el anterior y el siguiente · archivos del espacio (subir PDF, Excel o imagen y eliminar, editando) | Contratos, 3D (31), Distribución | `pages/DashboardView.tsx` (ficha), `components/Ficha/LineaDeTiempo.tsx`, `Supervisar/NoCoincideConLaTienda.tsx`; API `files`, `spaces` |
| 22 | (cajón desde Indicadores) | **Ficha de negociación** | Administración | Ver el espacio, el proveedor y la brecha contra la tarifa · «Armar la propuesta en Contratos» · «Ver la ficha del espacio» | Contratos | `components/Indicadores/FichaDeNegociacion.tsx` |
| 23 | `/reporte-plataforma` | **Reporte de plataforma** (qué datos toma RECABRA, valores mes a mes, quién los consultó, tus derechos) | Dueño | Leer e imprimir · volver | — | `pages/ReportePlataforma.tsx`; API `clientes/mi-reporte-plataforma` |
| 24 | `/indicadores` | **Indicadores** (antes «Supervisar») | Todos (quien monta, sin plata) | Elegir el periodo · 9 pestañas: **Mapa de oportunidades** (ocupación, realización del potencial, precio frente a tarifa, pendientes, mapa de decisión con acciones prioritarias numeradas, «Ver como tabla») · **Análisis** (resultado, capacidad por vender, cartera de clientes, ejecución operativa; «Preparar propuesta», «Ver en el mapa», «Ir a Montajes») · **Plano** (estado por espacio) · **Contratos** (vigentes, por vencer; «Bajar todos (CSV)») · **Historial** (terminados, cancelados y reemplazados; filtros, Excel) · **Quién paga** (ranking del canon, «Bajar (CSV)») · **Participaciones** (revisar las participaciones de cara, filtrar por proveedor y fechas, abrir en Distribución) · **Todas las sedes** (comparar y «Abrir») · **Diccionario** (fórmula, periodo y meta de cada cifra) | Ficha (21), negociación (22), Contratos, Montajes, Distribución (31) | `pages/DashboardView.tsx` (9646 líneas), `components/Indicadores/*` (7 archivos) |
| 25 | (cajón «Pendientes», también «Para revisar») | **Pendientes** | Todos (quien monta ve lo suyo) | 3 grupos: **Hoy · 30 días · Corregir**, con 25 clases de tarea y su botón: ventas por cargar (contratos por % de ventas: anotar el corte) · falta distribuir · falta planometría · vencidos · no se pudo montar · reservas que caducan (confirmar o cancelar) · por vencer en 30 días (Renovar) · contratado sin montar · borradores sin confirmar · **contrato sin mueble en el plano** · **contrato que sólo vive en el plano** («Pasarlo a la base») · ocupado sin contrato · marcado reservado a mano · participación sin mueble · contrato de participación sin término · distribución con problemas o para revisar · bajo tarifa de referencia · montaje sin reporte · planograma montado por revisar, que no coincide, que no se pudo o sin montar (con «Mandar la guía») · **contratos cargados antes: ¿el valor es al mes?** («Es al mes», «Es el total», «Por % de ventas», «Todos son al mes», con deshacer) | La ficha o la pantalla de cada tarea | `pages/DashboardView.tsx` › Pendientes, `components/Supervisar/*`, `utils/auditoriaDesfase.ts`; API `cobros`, `reservas`, `layout/importacion`, `contratos/precio-sin-forma` |
| 26 | `/montajes` | **Montajes** | Todos | Filtros con conteo: todos, sin montar, hay que corregir, no se pudo, montado sin verificar, verificado, más adelante, reporte sin mandar · por fila: «Ubicar la zona», «Adjuntar planometría», «Registrar montaje» (27), «Resolver», «Verificar montaje» (28), «Corregir el reporte» · «Resumen de montajes» · lo guardado en el equipo sin internet se manda después | Registrar (27), Verificar (28), ficha | `pages/MountView.tsx`, `components/Montaje/MontajeEnElSitio.tsx`; API `mounts`, `montajes` |
| 27 | (dentro de Montajes) | **Registrar montaje** | Quien monta y administración | Foto (cámara o galería, ver en grande, quitar) · «¿Lo montaste?» sí o no con motivo · plano cerca o toda la tienda | Montajes | `components/Montaje/FormularioMontaje.tsx` |
| 28 | (cajón) | **Verificar montaje** (lo pedido al lado de lo que quedó) | Administración | «Coincide» o «No coincide» · guardar la verificación · «Registrar de nuevo» · «Verificar el siguiente» | Montajes | `components/Montaje/VerificarMontaje.tsx`, `Supervision/RevisarMontaje.tsx` |
| 29 | `/plano` | **Plano de la sede · 2D** | Administración (quien monta no entra) | **Mirar o Editar** · catálogo de muebles (21 tipos) y «Crear un mueble con otras medidas» · colocar, mover, rotar (R), duplicar (Ctrl D), eliminar, deshacer y rehacer (Ctrl Z, Ctrl Y), selección múltiple · por mueble: código, cómo le dicen en la tienda, si se vende, cómo se vende (partes), destino, medidas, entrepaños y módulo · buscar espacio, categoría o proveedor · filtrar por estado · mostrar códigos · acercar, alejar y centrar · pantalla completa · atajos de teclado · **«Revisar»** (códigos repetidos, muebles encimados, pasillos angostos) · **«Renumerar»** (30) · sedes: agregar, renombrar y eliminar · miniatura 3D del mueble o de la sede, «Abrir en 3D» · plano vacío: «Pasa a Editar para agregar muebles» | 3D (31), Mis muebles (32), Renumerar (30), ficha (21), Contratos | `components/FloorPlan2D/FloorPlan2D.tsx` (4473), `DialogosDeSede.tsx`, `Miniatura3D.tsx`; API `layout` |
| 30 | `/renumerar` | **Renumerar el plano** (Ordenar códigos) | Administración | Calcular el nuevo orden siguiendo el recorrido · informe antes → después por sede · imprimirlo para caminar la tienda · «Sí, renombrar» · volver a calcular · volver al plano | Plano | `pages/Renumerar.tsx`; API `layout/renumeracion` |
| 31 | `/plano/3d` | **Plano de la sede · 3D** | Administración | Recorrer la tienda (girar, acercar, cenital) · **primera persona** (caminar los pasillos, con minimapa) · con o sin el arte del proveedor · en el mueble elegido: **probar un producto** (subir, ranuras de 2,5 cm, entrepaños automáticos, de fábrica o a mano) y quitarlo · liberar la repisa · **«Distribuir esta cara»** (participaciones: piezas por marca, dibujar a mano, acomodar solas, copiar zonas, ver en 3D en grande, guardar borrador, confirmar, vender por partes) · «Editar en el 2D» · pantalla completa · Presentar (limpia la sesión de pruebas y suelta al proveedor de la reunión) | 2D, Contratos | `components/StoreEditor3D/StoreEditor3D.tsx` (8691), `components/Distribucion/*` (8 archivos); API `participaciones`, `catalogo` |
| 32 | `/plano/muebles`, `/nuevo`, `/<clave>` | **Mis muebles** y su asistente de 3 pasos | Administración | Lista con foto · «Crear un mueble»: 1) qué mueble es (11 tipos; empezar desde una medida estándar), 2) medidas con **3D en vivo** (ancho, fondo, alto, entrepaños, módulo; rangos, ±, automático), 3) nombre y cómo se vende (entera, por tramos, por entrepaños; el forro; bahías de impulso; de dónde salen las medidas) · editar · retirar y reactivar · «Probar en 3D» · al terminar: «Colocar en el plano», «Crear otro» | Plano 2D con el mueble listo para soltar | `pages/MisMuebles.tsx`, `components/taller/*` (5); API `muebles` |
| 33 | `/taller/banco` | **Banco de prueba de muebles** | Administración (por «Más») | Mirar un mueble solo, girarlo, probar el producto dentro y la luz, carta de color, subir imagen | — | `pages/TallerMuebles.tsx` |
| 34 | `/plano/caras` (el menú lo llama **Planogramas**) | **Caras** | Administración | Cuántas caras faltan repartir, están en curso, piden revisión o están listas · filtrar por estado y por grupo · «Lo libre» (lo que no se vendió) · una fila por cara con su estado y su montaje, y un botón: «Distribuir la cara», «Seguir y publicar», «Nueva versión» · actualizar | Planificar la cara (35) | `pages/CarasDeLaSede.tsx`; API `planogramas/caras` |
| 35 | (pantalla dentro de Caras o del 3D) | **Planificar la cara** (planograma) | Administración, o el equipo si el permiso lo deja | Elegir destinos (productos del ERP o escritos a mano; marca propia, promoción, categoría, producto o grupo; color) · dibujarlos en la cara o «Acomodar solos» · deshacer y rehacer · guardar el borrador · **publicar** con fecha (sin fin o con fin, para una promoción) · **Versiones** · **ver e imprimir la guía** · **mandar la guía** a quien corresponde (copiar el enlace) · retirar el planograma publicado · descartar el borrador | Guía (8) por correo, Montajes | `components/Planograma/*` (7), `components/Guia/*`; API `planogramas` |
| 36 | `/planes` | **Planes y precio** | Administración (el dueño ve el precio) | Plan gratis frente a plan pago · cómo se activa y cómo se paga · **Activar el plan** (pedir la activación; pagar en línea con Wompi o por transferencia) · ver suscripción y facturación | Ajustes › Cuenta, Wompi (12) | `pages/PlanesYPrecio.tsx`, `components/Plan/ActivarElPlan.tsx`, `FormasDePago.tsx` |
| 36b | (modal) | **Agregar una sede al plan** | Dueño | Pagar la sede en línea o por transferencia · pedir una cotización · ver las sedes de mi plan | — | `components/Plan/AgregarSede.tsx` |
| 37 | (pantalla con menú lateral) | **Ajustes**, en 5 secciones | Administración; algunas solo el dueño | **Comercial:** tarifas, temporadas, metas por sede (ocupación y canon ÷ tarifa), **conector Siesa** (conectar, probar, leer, cambiar credenciales, desconectar) y productos compartidos (decidir cuáles cuentan) · **Sede y plano:** sedes (agregar, renombrar, eliminar y **papelera de sedes** para restaurar), nombres de los muebles, ordenar códigos, catálogo de muebles propios, emparejar sedes con centros de operación de Siesa, NIT de los proveedores · **Avisos:** correos de aviso, días de recordatorio, responsables por sede (comercial y montaje), «Enviar correo de prueba» · **Equipo:** usuarios e invitaciones (invitar con rol, cambiar de rol, activar o desactivar, revocar invitación), quién planifica y publica planogramas, **cortar un enlace** de montaje o de guía · **Cuenta:** suscripción y facturación (estado, cuentas de cobro, pagar en línea, mandar el comprobante por el chat), sedes de tu plan, **copia de seguridad** (ZIP con todo), **mis datos** (descargar o pedir la supresión), **bitácora** (quién hizo qué), **integraciones con el ERP** (crear y borrar llaves de la API), volver a mostrar la Configuración inicial | — | `pages/Dashboard.tsx` › `Ajustes` (líneas 1200–1450), `components/Ajustes/*`, `components/Integracion/*`, `components/suscripcion/*` |
| 38 | (burbuja) | **Servicio al cliente** (chat) | Administración y dueño, con el chat encendido | Escribir a RECABRA · adjuntar PDF o imagen de hasta 5 MB · leer las respuestas y el aviso de no leído · asociarlo o no a una cuenta de cobro | Bandeja del operador (40) | `components/Chat/*`; API `chat` |

## 6. Quien monta (cuenta `worker`)

| # | Ruta | Lo que ve el usuario | Qué se puede hacer | Código |
|---|---|---|---|---|
| 39 | `/`, `/indicadores`, `/montajes` (en el celular, barra inferior «Inicio · Indicadores · Montajes») | **Inicio, Indicadores y Montajes sin plata** | Pendientes de hoy · contratos activos, por vencer y disponibles hoy · «Avísale a quien administra» · registrar montaje con foto · ver indicadores sin canon. **Si abre `/contratos` o `/plano`, vuelve al Inicio sin aviso.** Los precios los borra el servidor para este rol. | `modulos.ts › puedeAbrir`, `pages/Dashboard.tsx` |

## 7. El proveedor (sin cuenta)

| Dónde lo toca | Qué recibe | Código |
|---|---|---|
| Correo «Confirmación de espacio» / «Nuevo contrato» | El resumen de su contrato y la nota que escribió el supermercado | `routers/spaces.py`, `routers/bulk_leases.py` |
| Correo «Tu contrato cambió» | La edición de su contrato, reenviada | `services/aviso_de_edicion.py` |
| La reunión | El 3D de su espacio, sus tomas, su producto de prueba y la **lámina o propuesta** (descargable) | `VisorDeVenta.tsx`, `StoreEditor3D.tsx` (Presentar) |
| Si monta él | Los enlaces de montaje (7) y de guía (8) | `pages/Montaje.tsx`, `GuiaDeMontaje.tsx` |

## 8. Consola de la plataforma (operador de RECABRA)

| # | Ruta | Lo que ve el usuario | Qué se puede hacer | Código |
|---|---|---|---|---|
| 40 | `/plataforma` | **«¿Cómo va el negocio y a quién llamo primero?»** | Elegir el periodo · **el titular** (indicadores de la cartera) · **la adopción** (una marca por cliente) · **la cola de llamadas** (ordenar por dinero o por riesgo) · **la tendencia de 12 meses** · **quién cobra por debajo de lo que dice que vale** · **lo operativo:** estado de cada cliente, renombrar, archivar, reactivar, borrar, mudar a base propia, capacidad y salud (altas en espera) · **cobros:** emitir factura, registrar pago, anular, disputa, cambiar la suscripción, pagos en línea por atender (cuenta de cobro, atendido) · **planes:** activar plan, descartar solicitudes · **sedes del plan:** regla de cobro por sede, contar ahora, registrar la cuenta emitida · **supresiones y titulares (Habeas Data):** buscar a una persona, exportar sus datos, revisar qué se borraría, borrar para siempre, ver las constancias · **bandeja de mensajes del chat:** ver adjuntos, responder, marcar resuelto · salir | `pages/Plataforma.tsx`, `components/plataforma/*` (10), `components/titulares/PanelTitulares.tsx`; API `plataforma`, `titulares`, `chat` |
| 41 | `/plataforma/clientes/:slug` | **Sesión de asesoría del cliente** | Capítulos «Qué encontramos», «Qué proponemos», «Los datos detrás» y «Cartera» · buscar código, zona o proveedor · filtrar por sede y por tipo · «Armar el informe para el cliente» | `pages/DetalleCliente.tsx` (2042) |
| 42 | `/plataforma/clientes/:slug/informe` | **Informe para el cliente** (3 hojas A4) | Imprimir o guardar en PDF · volver a la sesión | `pages/InformeCliente.tsx` |
| 43 | `/plataforma/reporte/:slug` | **Reporte de plataforma** de un cliente | Leer e imprimir | `pages/ReportePlataforma.tsx` (modo operador) |

Más dos accesos internos sin menú: `/taller` (lleva a Mis muebles) y la pantalla de error de la app («Probar de nuevo sin recargar», «Recargar», `components/ErrorDeApp.tsx`).

---

## 9. Funciones sin pantalla propia

**Tareas programadas.** El **mantenimiento diario** lo dispara el cron con `POST /api/interno/mantenimiento` (`backend/app/main.py`, `_run_lease_maintenance`), supermercado por supermercado:
1. **Recordatorios de vencimiento** por correo, según los días configurados en Avisos (`services/reminders.py`).
2. **Retención:** purga de datos vencidos por política (`services/retencion.py`).
3. **Cola de correos:** reintenta los que no salieron y purga los viejos (`services/cola_de_correos.py`).
4. **Chequeo de códigos `…-PC<n>`** sin término (`services/chequeos_de_despliegue.py`).
5. **Limpieza de fotos vencidas** de montajes de contratos terminados (`services/fotos_vencidas.py`).
6. **Purga del registro de la plataforma** y **medida del tamaño de la base** (`services/retencion.py`, `tamano_de_base.py`).
7. **Cobranza automática:** avisos de atraso de la suscripción por hitos (`services/cobranza_automatica.py`).
8. **Cobro por sede:** arma la cuenta propuesta del mes (`services/cobro_por_sede.py`).
9. **Lectura programada de Siesa:** ventas y productos (`services/siesa.py`).
10. **Cuentas sin uso:** aviso y eliminación; hoy corre en ensayo, con el interruptor apagado (`services/cuentas_inactivas.py`).
11. **Respaldo interno** (`POST /api/interno/respaldo`, `services/respaldo_interno.py`).

**Correos automáticos** (`services/mailer.py`, `cola_de_correos.py`):
12. Invitación al equipo (`routers/usuarios.py`).
13. Contrato nuevo o confirmación de espacio, a comercial y al proveedor (`routers/spaces.py`, `bulk_leases.py`).
14. **Aviso de montaje** con el enlace firmado, a los responsables de montaje de la sede. Sale solo cuando el contrato ya tiene planometría (`routers/montajes.py › avisar_los_listos`).
15. Contrato modificado o «Tu contrato cambió» (`services/aviso_de_edicion.py`).
16. Guía del planograma a sus destinatarios (`routers/planogramas.py`).
17. «Su plan de RECABRA está activo», y al operador: piden activar el plan, agregar una sede o cotizar una sede (`routers/plan.py`).
18. Chat: «RECABRA te respondió» y «mensaje nuevo de un supermercado» (`services/chat_de_servicio.py`).
19. Pago en línea: «algo por hacer» al operador (`services/pago_en_linea.py`).
20. Correo de prueba de Avisos (`routers/notifications.py`).

**Importaciones y conciliaciones:**
21. **Carga masiva** de contratos desde Excel o CSV, en dos pasos, validar y confirmar (`routers/bulk_leases.py`).
22. **Importación del plano:** pasar a la base los contratos que solo viven en el JSON del plano (`routers/layout.py › importacion`, `services/importar_del_plano.py`).
23. **Auditoría de desfase:** contratos sin mueble en el plano; la calcula el navegador (`frontend/src/utils/auditoriaDesfase.ts`).
24. **Precio sin forma:** decidir si los contratos viejos son al mes o el total, con deshacer (`routers/vender.py`).
25. **Ciclo de las participaciones:** caducan las reservas provisionales y se renuevan las participaciones (`services/ciclo_participaciones.py`, `reservas.py`).

**Integraciones:**
26. **API de integración con el ERP** (`/api/integracion/v1`, con llave): el ERP del cliente manda sedes, proveedores, productos y ventas, y lee los cobros por % de ventas y su resultado (`routers/integracion.py`).
27. **Conector Siesa:** conectar, probar, leer, centros de operación, productos compartidos, NIT y contratos (`routers/siesa.py`). No se probó.
28. **Wompi:** evento firmado del pago en línea (`POST /api/pagos/wompi/eventos`).

**Plataforma y cumplimiento:**
29. **Bitácora:** cada acción queda registrada con quién y cuándo (`services/bitacora.py`).
30. **Copia de seguridad ZIP** (`routers/copia.py`); restaurarla y respaldar la plataforma, por consola (`backend/scripts/restaurar_copia.py`, `respaldar_plataforma.py`).
31. **Derechos del titular:** exportar o pedir la supresión (`routers/derechos.py`, `titulares.py`).
32. **Sede de ejemplo:** se siembra al fundar y se borra (`services/sede_de_ejemplo.py`).
33. **Límites del plan gratis:** se arma pero no se guarda (`services/limites_del_gratis.py`). **Turnos por supermercado:** uno saturado no frena a los demás (`services/turnos.py`).
34. **Sitio público:** HTML generado, `sitemap.xml`, `robots.txt`, `llms.txt` e IndexNow (`scripts/sitio/`, `backend/scripts/indexnow.py`). Scripts de consola: `auditar_desfase.py`, `buscar_codigos_pc.py`, `fotos_vencidas.py`, `importar_contratos_del_plano.py`, `prueba_de_carga.py`.

---

## 10. Escondidas: funciones que un usuario no encuentra sin saber que existen

- **«Más» y fijar en la barra.** Todas las acciones (30) se encuentran en el buscador Ctrl K, y 11 viven además en el menú «Más» de alguna pantalla: Temporadas, Historial con Excel, Banco de prueba, Copia de seguridad, Bitácora, Ordenar códigos… Se pueden fijar hasta 3 en la barra, pero nada lo anuncia.
- **La papelera de sedes.** Una sede borrada se puede restaurar desde Ajustes › Sede y plano.
- **«Cortar un enlace».** Revoca un enlace de montaje o de guía que se mandó por error (Ajustes › Equipo).
- **«Contratos cargados antes: ¿el valor es al mes?»** y **«Contrato que sólo vive en el plano»** solo aparecen como tarjetas de Pendientes.
- **Probar el producto del proveedor en el 3D y bajar la lámina o propuesta.** Está dentro de «Ver en 3D», en un panel lateral que hay que abrir.
- **El 3D en primera persona** (caminar los pasillos) y la **vista cenital.**
- **La API del ERP y el conector Siesa.** Están en Ajustes › Comercial y Cuenta, sin entrada en el menú.
- **El chat de servicio al cliente.** Una burbuja que solo existe si el operador lo encendió.
- **El reporte de plataforma del dueño** (`/reporte-plataforma`). Solo se llega por un enlace.
- **«Todas las sedes»** y **«Quién paga»** en Indicadores, con descarga CSV.
- **Renumerar.** Botón en la barra del plano 2D y en «Más».
