# Conectar Siesa con RECABRA

Esta guía es para el supermercado que usa **Siesa Enterprise** con **Siesa Hub**. No hace falta
programar nada: escribes en RECABRA las credenciales de un usuario de Siesa Hub y **RECABRA lee de
Siesa** tus productos y tus ventas cada noche. RECABRA **sólo lee**: no escribe nada en Siesa (los
cobros a los proveedores los sigues registrando en Siesa como hoy).

Con lo que lee:

- al planificar una cara, el producto se elige de tu catálogo de Siesa (con su Id de ítem);
- el corte de un contrato que se cobra por un % de las ventas sale **propuesto «Según Siesa»**, con
  la cuenta escrita (venta bruta − descuentos − devoluciones = base sin impuestos). Lo revisas y lo
  guardas tú: nada se carga solo.

Es del plan pago de RECABRA, sin costo aparte. Los ejemplos de esta guía usan datos ficticios.

---

## 1. En Siesa Hub: un usuario sólo para RECABRA

Lo hace quien administra Siesa Hub en tu empresa (o tu asesor de Siesa).

1. **Administración › Usuarios**: crea (o elige) un usuario que use sólo RECABRA. Así, si algún día
   quieres cortar el acceso, lo haces sin tocar a nadie más.
2. En ese usuario, pulsa **«Token»**: ahí salen su **ConniKey** y su **ConniToken**.
3. **Administración › Permisos servicios**: dale a ese usuario permiso de **lectura** a estas seis
   consultas, y a ningún conector:

   | Consulta | Para qué la usa RECABRA |
   |---|---|
   | `API_v2_CentrosOperacion` | Tus centros de operación, para emparejarlos con las sedes. |
   | `API_v2_Terceros` | Tus proveedores (sólo los marcados como proveedor): para reconocer su NIT. |
   | `API_v2_Items` | Tu catálogo de productos y el proveedor habitual de cada uno. |
   | `enterprise_mc_items_extensiones_v1` | Para cruzar las ventas con el producto (y su código de barras principal). |
   | `enterprise_c_acum_compras_v1` | A quién le compraste cada producto en los últimos 12 meses (ver §4). |
   | `enterprise_vts_acum_ventas_fecha_v1` | Las ventas por día, centro de operación y producto. |

4. Anota también el **Id de la compañía** (Administración › Compañías: es tu NIT) y el
   **client_id**, que te entrega Siesa junto con el acceso a Siesa Hub.

## 2. En RECABRA: conectar (sólo el dueño)

1. Entra a **Ajustes › Cuenta › Integraciones** y elige **«Siesa»**.
2. Escribe el Id de la compañía, el client_id, la ConniKey y la ConniToken, y el ambiente. **Empieza
   por «Pruebas»**; cuando todo cuadre, cámbialo a «Producción» con «Cambiar credenciales».
3. Pulsa **«Probar la conexión»**. RECABRA prueba cada consulta y te dice cuál falla y qué hacer
   (por ejemplo, «El usuario de Siesa no tiene permiso para la consulta de ventas»).
4. Con la prueba bien, pulsa **«Conectar»**. La primera lectura empieza sola: trae los productos y
   las ventas desde el inicio del corte de ventas pendiente más antiguo (no años de historia).

RECABRA guarda las credenciales **cifradas** y no las vuelve a mostrar: después sólo verás sus
últimos 4 caracteres. Sólo el dueño de la cuenta conecta, cambia las credenciales y desconecta.

**Un solo camino.** Si ya usabas la API de RECABRA con llaves («Otro sistema por API»), al conectar
Siesa se revocan esas llaves (RECABRA te lo pregunta antes). Lo que ya habías mandado por la API no
se borra.

## 3. Emparejar las sedes

En Siesa, la sede se llama **centro de operación** (un código de hasta 3 caracteres). En **Ajustes ›
Sede y plano › Sedes**, elige al lado de cada sede su centro de operación. Un centro no se usa en dos
sedes. Una sede **sin emparejar** no lee ventas: sus contratos por % se cargan a mano, como hoy. Lo
puede hacer el dueño o el administrador; después, «Leer ahora».

## 4. Los productos compartidos

Un producto **cuenta** para el contrato de un proveedor sólo si es de ese proveedor y de nadie más:
su proveedor habitual en Siesa y **sin compras a otro proveedor en los últimos 12 meses**. Si se le
compró a más de uno, RECABRA no puede saber de quién es cada venta: es un **producto compartido** y
queda **fuera de todo contrato por %** hasta que decidas, producto por producto, en **Ajustes ›
Comercial › Productos compartidos**: «Cuenta para <proveedor>» o «No cuenta». Así nunca se le cobra
a un proveedor lo que vendió otro.

- Lo que decidas vale para los cortes que todavía no se han guardado; un corte guardado no cambia.
- Si a un producto decidido se le compra después a un proveedor nuevo, vuelve a «por revisar».
- Un producto sin proveedor en Siesa no cuenta para nadie.
- Si la consulta de compras no se puede leer (por ejemplo, falta el permiso), RECABRA **no propone
  ningún corte** y te dice por qué: sin ella no puede saber qué productos son de un solo proveedor.

## 5. El NIT de cada proveedor

El proveedor de un contrato se cruza con Siesa **por su NIT, sin dígito de verificación**. Ponlo en
**Ajustes › Comercial › Proveedores y su NIT** («900.123.456-7» o «900123456», da igual). En
Indicadores › Contratos, la columna «Siesa · ventas del proveedor» te avisa si falta («Falta el NIT
del proveedor») o si no está en tus proveedores de Siesa («Ese NIT no existe en Siesa»).

## 6. Cuándo lee y qué pasa si Siesa falla

- Cada noche, las ventas del día anterior (y vuelve a leer los últimos días por si Siesa corrigió
  algo) y los productos que cambiaron. Con **«Leer ahora»** lees a mano (dueño o administrador).
- Si Siesa no contesta (mantenimiento, su base de datos caída, un permiso que se quitó), RECABRA
  **sigue con lo último que leyó** y te lo dice en Integraciones, con la fecha de la última lectura.
- Cada lectura hace pedidos a Siesa Hub: si tu plan de Siesa cobra por peticiones, tenlo en cuenta
  (confírmalo con tu asesor de Siesa).

## 7. Desconectar

El dueño, en Integraciones › «Desconectar»: se borran las credenciales y RECABRA deja de leer. Lo que
ya leyó se queda en tu cuenta, pero no se usa para los cortes mientras no vuelvas a conectar. Para
cortar el acceso del lado de Siesa, quita los permisos del usuario de RECABRA en Siesa Hub.
