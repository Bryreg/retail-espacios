# Etapa 5 del rediseño: los dos paneles, las fichas y lo rescatado — plan (fase A)

**Fecha:** 23 dic 2026.

**Es sólo plan:** no se tocó código ni la base. Se escribió primero en el disco temporal y se perdió con él. Esta copia lo rehace desde la conversación y le agrega al final las decisiones del dueño.

**Qué se leyó:**
- `CLAUDE.md` y `docs/ESTADO.md` de `main`: «Dónde retomar» y *El rediseño, etapa 1/2/3/4*.
- La etapa 4 B (PR 164, ya unida en `main`, squash `1061c79`):
  - `Venta` y `LineaDeVenta`;
  - `POST /api/ventas` y `POST /api/ventas/firmar`;
  - `services/ventas.py`, con `venta_de` y `lineas_vivas`.
- El dibujo aprobado:
  - `prototipo/MAPA.md` §0, §1.1, §2.4–2.5, §3, §4, §5, §9 y §12–§17;
  - los PNG de las rondas 10, 11, 12 y 15.
- `diagramas/comparacion.md`, `prototipo/README.md` y `spec.md` §3.6, §5 y §7.
- El código de hoy:
  - `estructura.ts`, `DashboardView.tsx` (Indicadores, sus 9 pestañas y Pendientes) y `Supervisar/paraRevisar.ts` (las 25 clases);
  - `Inicio/Inicio.tsx`, `MountView`, `CargaMasiva` y `Contrato/TerminarContrato.tsx`;
  - los routers `spaces`, `reservas`, `cobros`, `mounts`, `montajes`, `planogramas`, `bitacora`, `vender`, `files`, `planograms`, `bulk_leases`, `layout` y `participaciones`.

**Quien monta no entra en esta etapa** (ver D).

---

## A. Inventario

### A.1 Cada pantalla del dibujo que entra en la etapa 5 → qué la alimenta hoy

Leyenda de la columna «Servidor»:
- **existe:** la ruta ya está;
- **nueva-L:** ruta nueva, sólo lee;
- **nueva-E:** ruta nueva, escribe, sin cambiar la base.

#### Panel de ventas (MAPA §3.1)

| Parte del dibujo | Lo que la alimenta hoy | Servidor |
|---|---|---|
| Cabecera «14 muebles vendidos en 12 contratos: …» | Cálculo nuevo y puro (`paneles/ventas.ts`) sobre lo que ya baja `DashboardView`: contratos, reservas, montajes y cobros | `GET /spaces/comercial`, `/reservas`, `/mounts/`, `/montajes/pendientes` y `/cobros/pendientes` (existen). Más **`GET /api/ventas?sede=`** (nueva-L): cada contrato o reserva con su venta, para contar «contratos» = venta × proveedor |
| «Cargar de una planilla» · «Exportar CSV» · «Vender un espacio» | El cajón `CargaMasiva`, «Bajar todos (CSV)» de Indicadores › Contratos y el Vender nuevo | `/leases/bulk/validar`, `/confirmar` (existen). El CSV cambia de columnas (A.3) |
| Pastilla «N espacios libres · Vender» | «Disponibles hoy» del Inicio de antes; `soloLibre` del Vender nuevo | existe |
| Pastilla «N datos por corregir · Revisar» | Grupo «Corregir» de Pendientes | existe |
| Pastilla «N avisos de quien monta» (§3.1a) | No existe hoy | Llega con la app de quien monta. En la 5 no sale |
| Tablero: Te toca a ti / Esperando a otros / Todo bien / «Ya terminó» | Las clases de Pendientes, repartidas por mueble (A.2.c) | lo de la primera fila |
| Botones de «Te toca a ti» | Montajes › Verificar, Reservas por caducar, la ficha (Renovar, planometría), Distribución y Ventas por cargar | Existen. Firmar de a varios: `POST /api/ventas/firmar` |
| Menú «⋯» de cada tarjeta (I-4, I-5, C-2) | Repartido: reservas, ficha, planometría | Ver B.2: darle 7 días, recordar, reenviar y terminar varios son nuevas-E |
| Tabla «Contratos» (buscador, chips, orden, raya de fechas, página de 6, «Vigentes hoy · N no se suman», «Terminados y cancelados») | Indicadores › Contratos y «Por vencer» | existe + `GET /api/ventas` |
| «Valor contratado» (r15/12–13) | `canonDelMes`, `plata.ts › alMesDelCobro`, la realización del potencial de Indicadores y «bajo tarifa» | existe |
| «Revisar el armado»: Aprobar / Pedir otra foto, Recordarle, Subir el dibujo | Montajes › Verificar montaje; Adjuntar planometría | `POST /mounts/{id}/verificar` (`resultado`, `nota`, `reenviar`) y `POST /planograms` (existen). Recordarle: nueva-E |
| «Hecho hoy» | «Actividad reciente» del Inicio de antes | `GET /bitacora/`. Le faltan los filtros `desde` y `sede` (sólo lectura) |
| «Rinde más que su espacio», con su propuesta (§3.4) y su lámina (§3.5) | No existe (F8, etapa «Espacio según ventas») | Fuera de la 5 |

#### Ficha del contrato (§3.2, una venta, página `/ventas/panel/contrato/:id`)

| Parte del dibujo | Lo que la alimenta hoy | Servidor |
|---|---|---|
| Título, estado, «N contratos, uno por proveedor» y el resumen | La ficha del espacio (cajón) | **`GET /api/ventas/{id}`** (nueva-L), sobre `venta_de` + `lineas_vivas`. Un contrato de antes es una «venta de uno» |
| Editar (por contrato, por mueble) | «Editar contrato» del Vender nuevo | Existe para uno. Para el contrato entero de un proveedor: nueva-E `POST /api/ventas/{id}/editar`, todo o nada |
| Reenviar | Sólo al editar | nueva-E `POST /api/ventas/{id}/reenviar` |
| «Terminar contrato»: Solo la … / El contrato con … / Toda la venta | `TerminarContrato` (etapa 4 A, de a uno) | Nueva-E `GET`/`POST /api/ventas/{id}/terminar?lineas=…`: todo o nada, un correo por proveedor y uno solo a quien monta |
| «⋯ Más acciones» | Vender, Montajes, Reservas, Contratos | existen |
| Pestaña Muebles y fechas, con «Dónde va en la cara» (I-9) | Distribución | `/participaciones/*` |
| Pestaña Cobro, con «Anotar las ventas» (§3.2b) y «En Valor contratado» | Ventas por cargar; etapa 4 A | `/cobros`, `/cobros/pendientes` y `POST /cobros/{id}/cortes` |
| Pestaña Correos (I-7) | No existe | nueva-L `GET /api/ventas/{id}/correos` |
| Pestaña Archivos (C-8) | Archivos de la ficha y la planometría | existen |
| Pestaña Historial | La línea de tiempo y la bitácora | Bitácora con filtro `entidad`/`ids` (lectura) |
| Apartado: «Firmar contrato», «Darle 7 días más» | Reservas por caducar | `POST /api/ventas/firmar`. Darle 7 días: nueva-E |
| Firmar un apartado de varios (r15/11, `venta/4?ap=`) | De a uno en Supervisar | `POST /api/ventas/firmar` + `GET /api/ventas/{id}` |

#### Las páginas del panel

| Pantalla | Hoy | Servidor |
|---|---|---|
| Cargar de una planilla (§3.6) | Cajón `CargaMasiva` | `/leases/bulk/*` |
| Datos por corregir (§3.7) | Pendientes › Corregir | `/layout/importacion/*` y `/contratos/precio-sin-forma*` |
| Historial de contratos (§3.8) | Indicadores › Historial | `GET /spaces/historial` |
| Ficha del espacio (§2.5) | La ficha cajón y `LineaDeTiempo` | `/spaces/by-code/{code}[/historial]`, `/spaces/linea` y los archivos |

#### Panel de planogramas (§5.1)

| Parte | Hoy | Servidor |
|---|---|---|
| Cabecera, tablero y tabla | Caras y los 4 `planograma_*` de Pendientes | `/planogramas/caras` y `/planogramas/supervision` |
| «Revisar el armado»: Armado bien / Hay que corregir | `PlanogramasPorRevisar` | `/planogramas/supervision/revisar` |
| «Recordarle» | «Mandar la guía» | `/planogramas/guia/enviar` |
| «⋯» con Crear y Abrir el borrador | Caras › Planificar la cara | Existen. Llevan a las pantallas de hoy de Planogramas |
| Datos por corregir de planogramas (§5.2) | No existe | «Cara que ya no lleva planograma» sale del plano. «Producto que el ERP ya no trae» sale de `productos_del_erp` |
| «Sugerencias de reparto» | No existe (F7) | Fuera de la 5 |

**No entra en la etapa 5:**
- Planogramas como herramienta (§4);
- Diseñar el plano (§6);
- la app de quien monta (§7);
- Configuración (I-2, I-6, I-12, I-13, I-14, C-11);
- el buscador con acciones (C-13);
- el 3D completo (C-6);
- los muebles a medida (C-7).

### A.2 Cada función de hoy que estos paneles reemplazan → dónde queda

**A.2.a Hoy (`/hoy`, el Inicio de antes)**
- La Configuración inicial queda en «Tus sedes».
- Las cuatro cifras:
  - «Contratos activos» → la frase del panel y «Vigentes hoy»;
  - «Por vencer» → el chip «Vence en 30 días» y «Renovar»;
  - «Montajes por resolver» → «Te toca a ti» y el chip «Por armar»;
  - «Canon del mes» → «Valor contratado».
- «Disponibles hoy» → la pastilla de libres.
- El plano → Vender.
- «Pendientes de hoy» → el tablero y las pastillas.
- «Actividad reciente» → «Hecho hoy» y la pestaña Historial de la ficha.
- Nuevo contrato, Planilla y Tarifas → «Vender un espacio», «Cargar de una planilla» y Configuración.

**A.2.b Indicadores (9 pestañas)**
- Se dejan (D-3):
  - Mapa de oportunidades, Análisis y Mapa de decisión;
  - el Diccionario;
  - el selector del periodo.
- **La Ficha de negociación se pierde** con el interruptor encendido hasta F8. La brecha contra la tarifa la cubre el chip «Bajo la tarifa».
- Plano → Vender.
- Contratos y su CSV → la tabla y «Exportar CSV».
- Historial → §3.8.
- Quién paga queda fuera (C-10).
- **Participaciones de toda la sede → FALTA EN EL DIBUJO.**
- Todas las sedes → «Tus sedes».

**A.2.c Pendientes (las 25 clases de `paraRevisar.ts`)**

| Clase | Dónde queda |
|---|---|
| `ventas_por_cargar` | «Anotar las ventas» |
| `falta_distribuir` | «Ubicarla en la cara» |
| `falta_planometria` | «Subir el dibujo» |
| `vencidos` | Línea «Ya terminó» |
| `no_se_pudo_montar` | «Resolver» |
| `reservas` | «Firmar contrato», con «Darle 7 días más» y «Soltarlo ya» |
| `por_vencer` | «Renovar», con «Ofrecérsela a otro» |
| `sin_montar` | «Lo arma Marta», con «Recordarle». **Lo rojo de los 14 días: FALTA** |
| `borradores` | Propuesta: «Ubicarla en la cara» |
| `contrato_sin_mueble` · `solo_en_el_plano` · `precio_sin_forma` | Datos por corregir (dibujado) |
| `ocupado_sin_contrato` · `reservado_a_mano` · `participacion_sin_mueble` · `sin_termino` · `distribucion_con_problemas` · `distribucion_para_revisar` · `montajes_viejos` | **FALTA EN EL DIBUJO**. `CLAUDE.md` cita *Contrato de participación sin término* |
| `bajo_tarifa` | Chip «Bajo la tarifa» y «Valor contratado» |
| `planograma_*` (4) | Panel de planogramas: Revisar la foto · Marta lo corrige · Resolver · Lo arma Marta |
| «No coincide con la tienda» | Datos por corregir (C-8) |

**A.2.d Montajes (`MountView`), para quien administra**
- Los filtros → las columnas y el chip «Por armar».
- Verificar → Aprobar / Pedir otra foto.
- Adjuntar planometría → «Subir el dibujo».
- Ubicar la zona → «Ubicarla en la cara».
- Resolver → «Resolver».
- **Registrar el montaje desde la oficina → FALTA EN EL DIBUJO.**
- Corregir el reporte y lo que no se mandó sin internet → la app de quien monta.

### A.3 FALTA EN EL DIBUJO (con su propuesta)

1. **Los 7 datos que no cuadran sin lugar**, más los borradores de distribución.
   - Los 7 van como filas nuevas de «Datos por corregir», cada una con su botón de hoy.
   - Los borradores van como «Ubicarla en la cara».
2. **Un armado de 14 días o más** sube a «Te toca a ti», con «Recordarle a …».
3. **Registrar el montaje desde la oficina:** «Subir la foto tú» en «Revisar el armado».
4. **Las participaciones de toda la sede:** un chip «Por % de la cara» en la tabla de Contratos.
5. **Agregar un mueble a un contrato firmado:** no se agrega, se vende aparte. Una línea lo dice al editar.
6. **«Recordarle» sin nadie a quién avisar:** el botón queda desactivado y dice por qué y dónde se arregla.
7. **«Hecho hoy»:** lo de toda la administración de la sede, con quién lo hizo.

Diferencias conocidas, sin dibujo nuevo:
- Quien monta se nombra por su correo.
- No salen en la 5:
  - la pastilla de avisos de quien monta;
  - «Rinde más que su espacio»;
  - «Sugerencias de reparto».
- El CSV pasa al formato de la planilla, sólo en el panel nuevo.

---

## B. Datos

### B.1 Lo que se calcula en el navegador

Funciones puras, sin React, probadas por `probar-paneles`:
- **`paneles/ventas.ts`:**
  - cada mueble en una sola columna;
  - la acción más urgente, con «y N más»;
  - la frase, los chips y «Vigentes hoy»;
  - la agrupación por venta × proveedor.
- **La cuenta única:** columna = insignia = «Tus sedes». Para eso cambia `cuentaDeLaSede`, que hoy cuenta avisos.
- **«Valor contratado»:** se reusa `canonDelMes`, `alMesDelCobro` y la realización del potencial.
- **`paneles/planogramas.ts`:** cada cara en una sola columna.

### B.2 Lo que se pide nuevo al servidor (sin cambiar la base)

Todas las rutas nuevas cumplen esto:
- son de administración;
- dejan rastro en la bitácora (`test_bitacora_en_toda_escritura`);
- las que tocan contratos o reservas llevan su compuerta del plan (`test_compuerta_del_plan`);
- los GET toman los datos por query cuando se puede (barrido de `test_montaje_enlace`).

| Ruta | Para qué |
|---|---|
| `GET /api/ventas?sede=` | A qué venta pertenece cada contrato o reserva. Sólo ids |
| `GET /api/ventas/{id}` | La ficha de una venta |
| `GET /api/ventas/{id}/correos` | Qué salió, a quién y cuándo, sacado de la bitácora. La vista del correo se arma en el momento |
| `GET`/`POST /api/ventas/{id}/terminar` | Terminar uno, el contrato de un proveedor o toda la venta, todo o nada (`aviso_de_fin.py`, juntando los correos) |
| `POST /api/ventas/{id}/reenviar` | «Reenviar» |
| `POST /api/ventas/{id}/editar` | Editar el contrato de un proveedor entero, todo o nada |
| `PATCH /reservas/{id}/caduca` (y el de un % apartado) | «Darle 7 días más» y deshacerlo |
| `POST /montajes/{lease_id}/recordar` | «Recordarle», una vez al día (`notification_logs`) |
| `GET /bitacora/?desde=&sede=&entidad=&ids=` | «Hecho hoy» y la pestaña Historial |
| Rutas que compensan, sólo dentro de los 10 minutos | El «Deshacer» de lo que no avisa |

### B.3 ¿Cambia la base?

**No.** Con las decisiones de abajo, se usan tablas que ya existen y las dos de la etapa 4 B.

Si algún día se pidiera algo que sí la cambia (copia exacta de cada correo, deshacer el borrado de un archivo, avisos de quien monta), se haría así:
- sólo tablas nuevas, nunca columnas nuevas en lo que ya existe;
- clasificadas en `traspaso.TABLAS_DEL_CLIENTE` y en `TABLAS_POR_SEDE`;
- con la huella (`backend/scripts/huella_de_contratos.py`) antes y después, sobre una copia restaurada;
- nunca se abre `backend/retail_espacios.db`.

---

## C. Reglas que no se rompen

| Regla | Cómo se cumple | Qué la prueba |
|---|---|---|
| Quien monta nunca ve plata | No entra a los paneles nuevos. Las rutas nuevas son de administración. Los correos de montaje van sin precios | `test_ventas_ficha.py` (403 y sin `$`), `probar-estructura` y `e2e/worker` |
| Un proveedor nunca ve datos de otro | Un correo por proveedor, sólo con lo suyo. Presentar no lleva a los paneles | Una canaria en los correos y `probar-vender-nuevo` |
| Nada de un cliente visible a otro | Todo sale de la base del cliente del pedido. El id de otro da 404 | `test_varios_supermercados` y `test_suite_sin_fuga` |
| Sin ámbar, oro ni ocre | Todo cuelga de `data-diseno="nuevo"` con los tokens | `probar-diseno` y `e2e/sistema-de-diseno` |
| El plano isométrico, intocable | Los paneles no lo dibujan. No se toca `IsoMap` | `probar-vender-nuevo` y `probar-vender` |
| Dinero completo y fechas «16 dic 2026» | `pesos` y `fechas.ts` | `probar-paneles` |
| Español neutro, de «tú» | Los textos del dibujo | `probar-neutro` y `test_espanol_neutro` |
| Lo que se ve antes de confirmar es lo que sale | La vista previa sale de la misma ruta | `test_ventas_ficha.py` |

---

## D. Cómo convive con lo de hoy

- **Va detrás de «Probar el diseño nuevo»** y sólo para quien administra: `nuevo && esAdmin`.
- **Las direcciones nuevas:**
  - `/ventas/panel`, con `/contrato/:id`, `/planilla`, `/corregir` y `/historial`;
  - `/planogramas/panel` y `/planogramas/panel/corregir`;
  - `/vender/espacio/:codigo`.

  Van en `estructura.ts`, `RUTAS_DE_LA_APP` y `CERRADAS_EN_ROBOTS`.
- **Encendido, lo de antes lleva a lo nuevo:**
  - `/hoy` e `/indicadores` → el panel;
  - `/montajes` → «Revisar el armado».
- **Quien monta sigue con Hoy, Indicadores y Montajes**, sin plata, hasta su etapa.
- **Apagado no cambia nada:**
  - las rutas nuevas sólo las llaman las pantallas nuevas;
  - `DELETE /spaces/…/leases/…`, `/contratos/vender` y `/reservas` no cambian.

**Lo demuestran:**
- `probar-estructura`, con las direcciones apagadas;
- `e2e/estructura` › A;
- las capturas apagadas de las diez pantallas de la etapa 2, con 0 píxeles distintos;
- las suites de hoy sin tocar: `indicadores`, `plano-y-pendientes`, `montaje`, `historial`, `contratos`, `terminar-contrato`, `vender-reservas` y `worker`.

---

## E. Pruebas

**Siguen pasando:**
- `probar:estructura`, `diseno`, `vender-nuevo`, `comercial`, `canon`, `supervision`, `montajes`, `lista-montajes`, `planogramas`, `por-vencer`, `flujos`, `neutro` y `tema`;
- los e2e `estructura`, `sistema-de-diseno`, `vender-nuevo`, `terminar-contrato`, `indicadores`, `plano-y-pendientes`, `montaje`, `montajes-trabajador`, `worker`, `historial`, `contratos`, `vender-reservas` y `accesibilidad`;
- en pytest, `test_ventas`, `test_aviso_de_fin`, `test_reservas_de_espacio`, `test_cobros_por_venta`, `test_mounts`, `test_supervision_planogramas`, `test_editar_contrato`, `test_bitacora_en_toda_escritura`, `test_compuerta_del_plan`, `test_montaje_enlace`, `test_proveedor_pii`, `test_varios_supermercados`, `test_espanol_neutro` y `test_migraciones`.

**Nuevas:**
- `probar:paneles`: las columnas, la cuenta única, «Vigentes hoy» = «Valor contratado», el formato de montos y fechas.
- `tests/test_ventas_ficha.py`: la ficha, terminar, reenviar, editar, la vista previa igual a lo encolado, 403 y 404.
- Casos nuevos en `test_reservas_de_espacio` (darle 7 días y deshacerlo) y en `test_bitacora` (los filtros).
- `tests/test_montajes_recordar.py`.
- Los e2e `panel-de-ventas`, `ficha-del-contrato`, `panel-de-planogramas` y `paginas-del-panel`, cada uno con su lado a lado contra el dibujo.

---

## F. Partición (PRs chicos, en este orden)

| PR | Qué trae | Depende de |
|---|---|---|
| **5A · Panel de ventas** | Tablero, tabla, «Valor contratado», «Revisar el armado», «Hecho hoy» y el CSV. «Tus sedes» y las insignias pasan a la cuenta del panel. `GET /api/ventas?sede=` | La etapa 4 B (ya unida) |
| **5B · Ficha del contrato** | La página con sus 5 pestañas, «Terminar contrato» de varios y «Reenviar» | 5A |
| **5C · Acciones de las tarjetas** | El «⋯», firmar un apartado de varios, darle 7 días o soltarlo, renovar u ofrecerla a otro, «Recordarle», «Resolver», editar el contrato entero y el «Deshacer» | 5B |
| **5D · Páginas del panel** | Planilla, Datos por corregir, Historial y la ficha del espacio como página | 5A (puede ir en paralelo) |
| **5E · Panel de planogramas** | Tablero, tabla, «Revisar el armado», «Recordarle», «Hecho hoy» y Datos por corregir | 5A (puede ir en paralelo) |
| **5F · Cierre** | El buscador lleva a la ficha, los botones de «Tus sedes», `DONDE_QUEDO` y la medición completa | 5A a 5E |

Cada PR va detrás del interruptor, actualiza `docs/ESTADO.md` y trae su lado a lado contra los PNG del dibujo.

---

## G. Preguntas que se le hicieron al dueño

1. ¿Dónde se puede «Deshacer»?
2. ¿Dónde van los datos que no cuadran y que el dibujo no tiene?
3. ¿Cómo se muestra un armado de 14 días o más?
4. ¿Qué muestra la pestaña «Correos»?
5. ¿Qué casos de «Datos por corregir» van en el Panel de planogramas?

## Decisiones del dueño (23 dic 2026)

1. **«Deshacer»** va solo en lo que no manda un correo ni borra un archivo. Lo demás dice «No se deshace».
2. **Los 7 casos de Pendientes y los 2 del Panel de planogramas se dibujan primero** en «Datos por corregir» (ronda 16), y se aprueban antes de programarlos.
3. **Un armado con 14 días o más** pasa a «Te toca a ti», con «Recordarle a …».
4. **La pestaña «Correos»** muestra qué salió, a quién y cuándo. «Ver el correo» se arma en el momento y no se guardan copias: no cambia la base.

## Decisión del dueño (25 dic 2026)
- Editar de una vez el contrato entero de un proveedor con varios muebles (lo dibujado): **se programa después, en un PR aparte y chico**, con su plan y sus pruebas (cambia cómo guarda una edición el servidor, sin tocar la base). Mientras, se edita mueble por mueble desde el «⋯» de la ficha.

## Decisiones del dueño (30 dic 2026, ronda 19)
Eligió la opción recomendada en las cinco (MAPA §21): «Subir la foto tú» en «Montaje sin reporte»; «Dejarla libre» borra la marca vieja del plano; se quita «Sigue bien así»; la marca «Lleva planograma» por mueble en Diseñar el plano; y en la cara que ya no lleva planograma, «Retirar», «Arreglarla en Diseñar el plano» y «Volver a marcarla». Se programan en un PR aparte, después del cierre (5F).
