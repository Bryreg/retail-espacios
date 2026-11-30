# La API de integración de RECABRA (v1)

Esta guía es para la persona de sistemas del supermercado (o para quien integre su ERP). RECABRA no
se conecta a tu ERP: **tu ERP llama a RECABRA**. Con esta API puedes:

1. **Mandar tu catálogo de productos**, para que al planificar una cara en RECABRA se elija el
   producto de tu ERP (con su ID) en vez de escribirlo a mano.
2. **Mandar las ventas** de cada proveedor por sede y por día, para los contratos que se cobran por
   un porcentaje de las ventas: RECABRA propone el corte con lo que mandaste y una persona del
   supermercado lo revisa y lo guarda.
3. **Recoger lo que hay que cobrarle a cada proveedor** (uno por contrato y por mes) y **contestar**
   si lo registraste en tu ERP (con el número del documento) o si lo rechazaste (con el motivo).

Todo va en JSON, en UTF-8, con montos en **pesos colombianos enteros** (sin decimales) y fechas
`AAAA-MM-DD`. Todos los ejemplos de esta guía usan datos ficticios.

En esta carpeta está la colección de Postman con un pedido por ruta:
[`recabra.postman_collection.json`](recabra.postman_collection.json). También se descarga desde
RECABRA (Ajustes › Cuenta › Integraciones › «Descargar la colección de Postman»).

**¿Tu supermercado usa Siesa?** No hace falta programar nada: RECABRA lee de Siesa Hub. Mira
[`conectar-siesa.md`](conectar-siesa.md). Un supermercado usa un solo camino: con Siesa conectado no
se generan llaves y la API contesta `409` a `PUT /productos`, `DELETE /productos/…` y `PUT /ventas`.

---

## 1. Sacar la llave

La integración es del **plan pago** de RECABRA, sin costo aparte. En plan gratis la tarjeta
«Integraciones» se ve, pero no genera llaves: lleva a «Activar el plan».

1. El **dueño** del supermercado entra a RECABRA › **Ajustes › Cuenta**, tarjeta **«Integraciones»**.
2. Escribe un nombre para la llave («ERP», «Pruebas en Postman»…) y toca **«Generar una llave»**.
3. La llave (empieza con `rcb_`) **se muestra una sola vez**: cópiala y guárdala en un lugar seguro
   (el gestor de secretos de tu ERP, no un correo ni un chat). RECABRA sólo guarda una huella de la
   llave: si se pierde, no se puede recuperar; se revoca y se genera otra.
4. En la misma tarjeta está la **dirección de la API** (por ejemplo
   `https://retail-espacios.onrender.com/api/integracion/v1`).

Cada supermercado puede tener **hasta 5 llaves vivas** (por ejemplo, una para el ERP y otra para las
pruebas). La tarjeta muestra de cada una su nombre, cuándo se creó y su último uso, y el botón
**«Revocar»**: desde ese momento la llave deja de funcionar. Generar y revocar quedan en la bitácora
del supermercado, y todo lo que se escribe con una llave queda anotado como
«Integración · <nombre de la llave>».

**Quién responde por la llave:** quien la tiene puede mandar datos a RECABRA en nombre del
supermercado. Trátala como una contraseña.

## 2. Cómo se llama

Cada pedido lleva la cabecera:

```
Authorization: Bearer rcb_TU_LLAVE
```

y, si manda cuerpo, `Content-Type: application/json`.

### Errores

Todos los errores traen un `detail` en español para leer:

| Código | Qué pasó |
|---|---|
| `401` | Falta la llave, no es válida o fue revocada. También si el supermercado fue archivado. |
| `402` | La cuenta del supermercado no está al día: en **sólo lectura** se puede leer pero no escribir; **suspendida**, nada. La cabecera `X-Estado-Cuenta` dice cuál (`solo_lectura` o `suspendido`). O el supermercado está en **plan gratis**: la integración es del plan pago, y todo contesta `402` con la cabecera `X-Plan: gratis` (en lecturas y escrituras) salvo `GET /estado`, que contesta y dice el plan. La llave no se borra: vuelve a servir cuando el dueño activa el plan. |
| `404` | La ruta o el dato no existe (un cobro de otro supermercado, un producto que no está). También si la integración no está habilitada para tu instalación. |
| `409` | El pedido choca con lo que ya está (un cobro ya registrado con otro documento). |
| `413` | El cuerpo pesa más de 2 MB. |
| `422` | El cuerpo no es un JSON válido, le falta algo o pasa los topes. |
| `429` | Demasiados pedidos con esa llave: espera los segundos de la cabecera `Retry-After`. |

### Límites

- **120 pedidos por minuto** por llave.
- **1.000 productos** por pedido de productos; **2.000 renglones** por pedido de ventas; cuerpo de
  hasta **2 MB**. Si tienes más, pártelos en varios pedidos.
- `GET /productos` devuelve de a 100 por página; `GET /ventas`, hasta 2.000 renglones.

### Cargas por lote: el detalle por renglón

`PUT /productos` y `PUT /ventas` guardan **lo que está bien y devuelven lo que no**, renglón por
renglón (el número de renglón empieza en 1):

```json
{
  "recibidos": 3,
  "creados": 1,
  "actualizados": 1,
  "rechazados": [
    { "renglon": 3, "motivo": "Falta el id_externo (el ID del producto en tu ERP)." }
  ]
}
```

Un renglón rechazado no frena a los demás. Corrige y vuelve a mandar sólo esos (o el lote entero:
las cargas son idempotentes).

### El NIT

El proveedor se reconoce por su **NIT**. RECABRA lo compara **sólo con los dígitos y sin el dígito
de verificación**: `900.000.001-1`, `900000001-1` y `900000001` son el mismo. El dígito de
verificación sólo se reconoce **separado con guion**: `9000000011` (sin guion) se lee como diez
dígitos. Manda el NIT sin el dígito de verificación o con el guion.

El supermercado pone el NIT de cada proveedor en RECABRA (Ajustes › Comercial › «Proveedores y su
NIT»). **A un proveedor sin NIT no se le ofrecen cobros** ni se le cruzan ventas.

---

## 3. Las rutas

En los ejemplos, `{{base}}` es la dirección de la API.

### `GET /estado` — comprobar la llave

El primer pedido de cualquier prueba. Dice de quién es la llave, la versión, el plan del
supermercado y qué ha recibido RECABRA. Contesta también en plan gratis, para que quien prueba vea
por qué lo demás contesta `402`.

```
GET {{base}}/estado
```

```json
{
  "supermercado": "Mercado de Ejemplo",
  "llave": "Pruebas en Postman",
  "plan": "pago",
  "integracion_activa": true,
  "version": "v1",
  "api": "https://retail-espacios.onrender.com/api/integracion/v1",
  "limites": { "pedidos_por_minuto": 120, "productos_por_pedido": 1000, "ventas_por_pedido": 2000 },
  "recibido": {
    "productos": { "activos": 1248, "total": 1250, "ultimo_recibido_en": "2026-11-26T11:00:00+00:00" },
    "ventas": { "ultimo_recibido_en": "2026-11-26T11:02:00+00:00", "ultima_fecha": "2026-11-25" },
    "cobros_del_mes": { "periodo": "2026-11", "registrados": 3, "rechazados": 1 }
  }
}
```

En **plan gratis** contesta igual, con `"plan": "gratis"`, `"integracion_activa": false` y un
`"aviso"` que dice por qué lo demás contesta `402`:

```json
{ "plan": "gratis", "integracion_activa": false,
  "aviso": "La integración es del plan pago y este supermercado está en plan gratis. La llave vuelve a servir cuando el dueño active el plan en RECABRA. GET /estado contesta igual y dice el plan." }
```

### `GET /sedes` — las sedes y su código

```json
{ "sedes": [ { "codigo": "CENTRO", "nombre": "Centro" }, { "codigo": "NORTE", "nombre": "Norte" } ] }
```

El `codigo` es el que va en `sede` de las ventas.

### `GET /proveedores` — los proveedores con su NIT (sólo lectura)

```json
{ "proveedores": [
  { "nombre": "Lácteos del Valle", "nit": "900.000.001-1", "nit_normalizado": "900000001" },
  { "nombre": "Galletas del Norte", "nit": null, "nit_normalizado": null }
] }
```

### `PUT /productos` — cargar el catálogo

Crea o actualiza por `id_externo` (hasta 1.000 por pedido). Acepta `{"productos": [ … ]}` o la lista
sola.

| Campo | | |
|---|---|---|
| `id_externo` | obligatorio | El ID del producto en tu ERP, como texto (conserva los ceros a la izquierda). Hasta 60 caracteres. |
| `nombre` | obligatorio | Hasta 200 caracteres. Así sale en la cara y en la guía de montaje. |
| `codigo_barras` | opcional | Hasta 40. |
| `categoria` | opcional | Hasta 120. |
| `nit_proveedor` | opcional | El NIT del proveedor del producto. |
| `activo` | opcional | `true` (por defecto) o `false`. |

Un campo opcional que no mandas se deja como estaba; con `null`, se borra.

```json
PUT {{base}}/productos
{ "productos": [
  { "id_externo": "0012345", "nombre": "Yogur griego natural 150 g", "codigo_barras": "7700000000017",
    "categoria": "Lácteos", "nit_proveedor": "900.000.001-1" },
  { "id_externo": "0020001", "nombre": "Galletas de avena 300 g", "categoria": "Galletería" }
] }
```

```json
{ "recibidos": 2, "creados": 2, "actualizados": 0, "rechazados": [] }
```

### `GET /productos?buscar=&pagina=` — consultar el catálogo

Busca por nombre, ID o código de barras. Devuelve `total`, `pagina`, `por_pagina` y `productos`.

### `DELETE /productos/{id_externo}` — dar de baja

Deja el producto **inactivo** (no lo borra: puede estar en un planograma). Para reactivarlo, vuelve
a mandarlo con `"activo": true`.

### `PUT /ventas` — cargar las ventas

Un renglón por **sede, día y proveedor** (el total del día) o por **sede, día, proveedor y
producto** (hasta 2.000 por pedido):

| Campo | | |
|---|---|---|
| `fecha` | obligatorio | `AAAA-MM-DD`, de hoy o antes. |
| `sede` | obligatorio | El `codigo` de `GET /sedes`. |
| `nit_proveedor` | obligatorio | El NIT del proveedor. |
| `valor_cop` | obligatorio | Lo vendido en pesos, 0 o más (se redondea al peso). |
| `id_producto` | opcional | El `id_externo` del producto, si mandas el detalle. |
| `unidades` | opcional | 0 o más. |

**Es idempotente**: la clave es (sede, fecha, NIT, producto o vacío). Volver a mandar el mismo
renglón **lo reemplaza, no lo suma**: puedes mandar todos los días el mes en curso completo.

**Total o detalle, no las dos cosas:** para un día, si llega el total (sin `id_producto`), RECABRA
usa el total y no suma los productos de ese día; si no, suma los productos.

```json
PUT {{base}}/ventas
{ "ventas": [
  { "fecha": "2026-11-01", "sede": "CENTRO", "nit_proveedor": "900.000.001-1", "valor_cop": 152300 },
  { "fecha": "2026-11-02", "sede": "CENTRO", "nit_proveedor": "900.000.002-2", "id_producto": "0020001",
    "valor_cop": 45600, "unidades": 12 }
] }
```

```json
{ "recibidos": 2, "creados": 2, "reemplazados": 0, "rechazados": [] }
```

### `GET /ventas?desde=&hasta=&sede=&nit_proveedor=` — comprobar lo recibido

```json
{ "total": 1, "mostrados": 1, "ventas": [
  { "fecha": "2026-11-01", "sede": "CENTRO", "nit_proveedor": "900.000.001-1", "id_producto": null,
    "valor_cop": 152300, "unidades": null, "recibido_en": "2026-11-26T11:02:00+00:00" }
] }
```

**Qué hace RECABRA con las ventas:** cuando termina el período de un contrato que se cobra por un %
de las ventas, al cargar su corte RECABRA propone lo que vendió ese proveedor (por NIT) en la sede
del contrato durante el período, dice cuándo llegaron las ventas y de cuántos días del período hay
datos. **Nada se carga solo**: una persona del supermercado lo revisa, lo puede cambiar y lo guarda.

### `GET /cobros?periodo=AAAA-MM&estado=` — lo que hay que cobrar

Uno por **contrato** y por **mes** (sin `periodo`, el mes en curso). `estado` filtra:
`pendiente`, `registrado` o `rechazado`.

- **Contrato de valor fijo:** el valor es lo que el contrato aporta al canon de ese mes en RECABRA
  (su valor al mes por los días que corre en ese mes; uno cancelado, hasta su baja).
- **Contrato por % de las ventas:** el monto del corte **ya cargado** que termina en ese mes. Sin
  corte cargado no hay cobro.
- Un proveedor **sin NIT** no aparece (`sin_nit` dice cuántos quedaron afuera por eso).

```json
GET {{base}}/cobros?periodo=2026-11
{
  "periodo": "2026-11",
  "sin_nit": 0,
  "cobros": [ {
    "id": "123-202611",
    "periodo": "2026-11",
    "contrato": "CENTRO-PUN-01",
    "sede": "CENTRO",
    "proveedor": { "nombre": "Lácteos del Valle", "nit": "900.000.001-1", "nit_normalizado": "900000001" },
    "marca": "Yogur Valle",
    "concepto": "Arriendo del espacio CENTRO-PUN-01, noviembre de 2026",
    "tipo": "fijo",
    "valor": 650000,
    "desde": "2026-11-15",
    "hasta": "2027-01-14",
    "estado": "pendiente",
    "documento": null,
    "motivo": null,
    "respondido_en": null,
    "revisar": false
  } ]
}
```

Un cobro por ventas trae además `ventas`, `porcentaje` y `corte` (`desde`, `hasta`).

El `id` es **estable** (contrato y mes): úsalo para no registrar dos veces lo mismo.

**Si el valor cambia después de registrado** (por ejemplo, el supermercado corrigió el contrato),
RECABRA no lo cambia en silencio: el cobro sigue `registrado`, con `"revisar": true`,
`valor_registrado` (el que tenías) y `valor` (el de ahora). Revísalo con el supermercado.

### `POST /cobros/{id}/resultado` — contestar

Registrado en tu ERP:

```json
POST {{base}}/cobros/123-202611/resultado
{ "estado": "registrado", "documento": "FV-000123" }
```

Rechazado (el supermercado ve el motivo y, cuando lo corrija, lo vuelve a ofrecer):

```json
{ "estado": "rechazado", "motivo": "El proveedor no existe en el ERP" }
```

Responde el cobro con su estado nuevo. **Es idempotente:** repetir el mismo registro (mismo
documento) no cambia nada. Un cobro **registrado no se pisa**: registrarlo con otro documento, o
rechazarlo después, da `409` con el documento que ya tiene. `documento`: hasta 60 caracteres;
`motivo`: hasta 300.

---

## 4. La primera prueba, en orden

1. En Postman, importa `recabra.postman_collection.json`. En las **variables de la colección** pon
   `base` (la dirección de la tarjeta) y `llave`.
2. **«Estado (ping)»**: tiene que contestar `200` con el nombre de tu supermercado. Si da `401`,
   revisa la llave (¿la copiaste entera?, ¿no la revocaron?).
3. **«Sedes»** y **«Proveedores»**: anota los códigos de sede y revisa qué proveedores tienen NIT.
4. **«Cargar productos»** con dos o tres productos. En RECABRA, la tarjeta de Integraciones dice
   cuántos llegaron; en un planograma, «Producto o grupo» ya los busca.
5. **«Cargar ventas»** de unos días, con una sede y un NIT reales del paso 3. Mándalo dos veces: la
   segunda dice `reemplazados`, no `creados`. **«Consultar ventas recibidas»** para comprobarlo.
6. **«Cobros del mes»**: copia el `id` de un cobro en la variable `cobro`.
7. **«Registrar un cobro»** con un documento de prueba. En RECABRA, Indicadores › Contratos dice
   «Registrado · documento N.º …».
8. Cuando todo cuadre, genera una llave aparte para el ERP («ERP») y **revoca la de las pruebas**.

## 5. Recomendaciones para el ERP

- Productos: una carga completa la primera vez y después, cada noche, lo que cambió.
- Ventas: cada noche, el mes en curso entero (o los últimos días); como reemplaza, no duplica.
- Cobros: una vez al día, `GET /cobros?estado=pendiente` del mes en curso y del anterior, y
  contestar cada uno.
- Respeta `Retry-After` en un `429`; reintenta un `5xx` con espera creciente.
