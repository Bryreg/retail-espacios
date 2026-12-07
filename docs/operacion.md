# RECABRA — operación y recuperación

El manual de lo que hace falta para que el servicio aguante solo y para volver de
un desastre. Lo que es estado del proyecto vive en `docs/ESTADO.md`
(*Operación y despliegue (2026-10-30)*); esto es el **cómo**. Escrito para el plan
**gratuito** de Render, que es el que se usa hasta justo antes del lanzamiento
comercial: nada de acá necesita consola, shell ni pre-deploy pagos.

---

## 1. Lo que hay que configurar una vez

Cada paso dice dónde se hace. Sin ellos el código está, pero no corre.

### En GitHub (Settings → Secrets and variables → Actions)

| Nombre | Tipo | Para qué |
|---|---|---|
| `RESPALDO_S3_BUCKET` | Secret, opcional | `s3://bucket/carpeta` en S3 o R2, para una segunda copia fuera de GitHub. |
| `RESPALDO_S3_ENDPOINT` | Secret, opcional | Sólo R2: `https://<cuenta>.r2.cloudflarestorage.com`. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION` | Secrets, con el bucket | Las credenciales del bucket (en R2 la región es `auto`). Dale permiso sólo de escritura en esa carpeta. |
| `MANTENIMIENTO_TOKEN` | Secret | El mismo valor que la variable del servicio en Render (abajo). Lo usan el cron de mantenimiento **y el respaldo nocturno**. |
| `MANTENIMIENTO_URL` | Variable, opcional | Si el servicio no está en `https://retail-espacios.onrender.com`. |

Sin `MANTENIMIENTO_TOKEN`, los workflows `Respaldo nocturno` y `Mantenimiento
programado` se **saltean con un aviso**, no fallan.

**La base NO se abre a internet** (Render → la base → *Networking*: sin IPs
permitidas, «External traffic not allowed»). El respaldo no la necesita: lo toma
el servicio desde adentro (§2). GitHub no guarda ni la URL de la base ni la frase
de cifrado.

### En Render (el servicio → Environment)

| Variable | Valor |
|---|---|
| `JWT_SECRET` | A mano, aleatoria, 32 bytes o más: `openssl rand -base64 48`. **No viene del Blueprint.** Cambiarla cierra todas las sesiones. |
| `MANTENIMIENTO_TOKEN` | Aleatoria (`openssl rand -hex 32`), la misma que el secret de GitHub. Sin ella `POST /api/interno/mantenimiento` y `POST /api/interno/respaldo` dan 404. |
| `RESPALDO_PASSPHRASE` | Aleatoria (`openssl rand -base64 48`). La frase con la que el servicio cifra el respaldo. **Guardala también fuera de Render** (un gestor de contraseñas): sin ella el respaldo no se abre. Sin la variable, el respaldo contesta 409 y no entrega nada. |
| `CUOTA_BASE_MB` | `1024` en la base gratuita; la del plan contratado al cambiar. |
| `SENTRY_DSN` | Opcional: el DSN del proyecto de Sentry. Sin ella, nada. |
| `STATEMENT_TIMEOUT_S` | Opcional, `30` por defecto; `0` lo apaga. |
| `TERMINOS_VIGENTES` | Vacía hasta que el abogado entregue los términos. Con la versión (`2026-10-v1`) **y** el texto sin marcas de borrador, el alta y la dueña los aceptan. Ver `docs/legal/revision-2026-10-30.md` §4. |
| `RETENCION_*` | Opcionales: los plazos de conservación (§12). Sin ellas, los propuestos. |
| `ALTAS_POR_DIA`, `ALTAS_POR_IP_DIA`, `ALTAS_POR_USUARIO` | Opcionales: los topes del alta (10, 3 y 2). Para una campaña, ver §13. |
| `DB_CONEXIONES_CLIENTES`, `DB_MOTORES_MAX`, `DB_MOTOR_OCIOSO_S` | Opcionales: cuántas conexiones y motores de clientes mantiene el servicio (30, 300 y 300 s). Sólo se tocan al cambiar de plan de Postgres (§13). |
| `ELIMINAR_INACTIVAS` | **Vacía** (apagado): la eliminación de cuentas gratis sin uso sólo ensaya. Con `1`, se eliminan a los 30 días con aviso el día 15 (§15, «Cuentas sin uso»). Se prende cuando los Términos y la Política publicados lo digan. |

### En Render (el servicio → Settings)

- **Build & Deploy → Auto-Deploy → «After CI Checks Pass»** (`autoDeployTrigger:
  checksPass` en `render.yaml`). Como el servicio se creó a mano, el Blueprint
  puede no estar sincronizado: hacelo también en el panel.
- **Health Check Path → `/api/health/ready`** (mismo motivo).

### En GitHub (Settings → Branches → Branch protection rules → `main`)

Para que nada llegue a `main` sin pasar el CI —y, con eso, a producción—:

1. *Add rule* (o *Rulesets → New branch ruleset*), patrón `main`.
2. **Require a pull request before merging** (sin aprobaciones obligatorias si
   trabajás solo).
3. **Require status checks to pass before merging** → buscá y marcá
   `Frontend · typecheck + build` y `Backend · pytest` (aparecen después de que
   corrieron una vez). Marcá también **Require branches to be up to date**.
4. **Do not allow bypassing the above settings** (si no, un admin puede saltearla
   sin querer).
5. Lo mismo para `staging` cuando exista.

---

## 2. El respaldo nocturno

`.github/workflows/respaldo.yml`, todas las noches a las 01:41 de Colombia (y a
mano: Actions → *Respaldo nocturno* → *Run workflow*).

**Desde adentro de Render.** La base no acepta conexiones de afuera, así que el
workflow no se conecta a ella: le pide el archivo al servicio
(`POST /api/interno/respaldo`, con `MANTENIMIENTO_TOKEN`), que la ve por la red
interna (`DATABASE_URL`), arma el respaldo en una carpeta temporal
(`services/respaldo_interno.py`), lo cifra con `RESPALDO_PASSPHRASE` y lo
devuelve. GitHub sólo recibe y guarda bytes cifrados. Lo que consume: unos
segundos de CPU y algo de disco temporal del servicio (se borra al terminar),
una lectura de la base y la transferencia del archivo comprimido; a las 01:41 no
hay nadie usando la app.

1. `backend/scripts/respaldar_plataforma.py` lista las bases —la del registro
   (que es también la de GALERIAS), cada `clientes.db_name` y toda `recabra_*`
   que exista aunque el registro no la nombre— y hace un `pg_dump -Fc` de cada una.
2. Empaqueta todo en un `.tar` y lo cifra con `gpg --symmetric` (AES256).
3. El workflow lo sube como **artefacto** (14 días) y, si está configurado, al
   **bucket**. La retención del bucket la pone su regla de ciclo de vida: en R2,
   *Bucket → Settings → Object lifecycle rules → Delete objects after 14 days*; en
   S3, *Management → Lifecycle rules → Expire current versions after 14 days*.

Si falla, el workflow queda en rojo y GitHub le manda un correo a quien lo
programó. El `MANIFIESTO.json` de adentro dice cuándo se tomó (UTC), cuánto pesa y
el sha256 de cada base.

**RPO** (cuánto se puede perder): como mucho, lo que pasó desde el último
respaldo verde — **24 horas**. Se mide mirando la hora del último *Respaldo
nocturno* verde en Actions (o `tomado_en` del manifiesto). Si un día falla, el RPO
de ese día es 48 h: por eso el correo de la falla hay que leerlo.

Lo que **no** cubre: los archivos que estén sólo en el navegador de alguien (los
planos sin guardar) y lo que se escriba después de las 01:41. La **copia de cada
supermercado** (Configuración → «Copia de seguridad», un ZIP que baja la dueña)
sigue existiendo y es otra cosa: la que tiene el cliente en su mano.

### Bajar y descifrar un respaldo

```bash
# Actions → Respaldo nocturno → la corrida → Artifacts → bajar el .zip
unzip recabra-respaldo-2026-10-30-0641.zip
gpg --decrypt recabra-respaldo-2026-10-30-0641.tar.gpg > respaldo.tar   # pide la frase
tar -xf respaldo.tar          # deja la carpeta respaldo/ con los .dump y MANIFIESTO.json
```

Del bucket: `aws s3 cp s3://bucket/carpeta/<nombre>.tar.gpg .` (con
`--endpoint-url` en R2) y lo mismo.

Necesitás `pg_restore` de la **misma versión mayor que el servidor, o más nueva**
(`psql "$URL" -Atc "SHOW server_version"`), y Python con
`pip install sqlalchemy psycopg2-binary`.

---

## 3. Restaurar la plataforma entera (la base de Render se perdió)

1. **Creá una base nueva en Render** (New → PostgreSQL). En su *Networking*,
   agregá **sólo tu IP** (la de la máquina desde donde restaurás) y anotá su
   *External Database URL*. Todavía **no** le cambies `DATABASE_URL` al servicio: si la app
   arranca contra una base vacía, le crea las tablas y le siembra pasillos de
   ejemplo, y la restauración se va a negar (o hay que usar `--reemplazar`).
2. **Suspendé el servicio** (Settings → *Suspend Web Service*) para que nadie
   escriba en la base vieja si todavía responde a medias.
3. Bajá y descifrá el último respaldo (arriba).
4. Ensayo, sin tocar nada:
   ```bash
   cd backend
   python scripts/restaurar_plataforma.py ../respaldo --destino "$URL_NUEVA" --ensayo
   ```
   Dice qué base va a cuál: la del registro a la base nueva, cada cliente a su
   `recabra_<slug>` en el mismo servidor.
5. De verdad (anotá la hora: es el arranque del RTO):
   ```bash
   python scripts/restaurar_plataforma.py ../respaldo --destino "$URL_NUEVA"
   ```
   Verifica el sha256 de cada `.dump`, crea las bases de los clientes y carga
   cada una en una sola transacción. Al final dice cuánto tardó.
6. En el servicio: **Environment → `DATABASE_URL`** = la *Internal* URL de la base
   nueva (si se creó desde `render.yaml`, re-vinculala). *Resume* el servicio.
7. Esperá a que `https://retail-espacios.onrender.com/api/health/ready` dé 200.
   **Esa hora menos la del paso 5 es el RTO.**
8. Comprobá: entrá como operador a la consola (los clientes están), entrá a un
   supermercado (sus contratos están), abrí un plano 3D con fotos.
9. Si para restaurar abriste la base nueva a tu IP (*Networking*), **sacá esa IP**:
   la base vuelve a quedar cerrada y el respaldo nocturno sigue andando desde
   adentro.

Al arrancar, la app reconoce la base de `DATABASE_URL` como la del cliente de
siempre aunque se llame distinto que la vieja (`registrar_el_de_siempre`), y
`app/migraciones.py` la encuentra ya sellada en su versión de Alembic.

## 4. Restaurar un solo supermercado

Para mirarlo sin tocar el de verdad (lo recomendable primero):

```bash
python scripts/restaurar_plataforma.py ../respaldo --destino "$URL" \
    --solo recabra_olimpica --como recabra_olimpica_revision
```

Y conectate a `recabra_olimpica_revision` con `psql` para ver qué hay. Para
devolverlo a como estaba en el respaldo **pisando lo que tiene hoy** (se pierde lo
escrito después del respaldo):

```bash
python scripts/restaurar_plataforma.py ../respaldo --destino "$URL" \
    --solo recabra_olimpica --reemplazar
```

Con el servicio andando, los pedidos de ese supermercado pueden fallar durante
la carga; avisale a la dueña antes. Después, `DROP DATABASE recabra_olimpica_revision`.

GALERIAS nació en la base del registro: mientras siga ahí, restaurarla suelta es
restaurar el registro entero (todas las cuentas), y conviene la copia ZIP de la
dueña (`scripts/restaurar_copia.py`, ver ESTADO *La copia de seguridad*). **Después
de mudarla a su base propia (§16) se restaura como cualquier otro supermercado**,
con `--solo recabra_galerias`.

## 5. El simulacro (una vez por trimestre, y antes del lanzamiento)

Un respaldo que nunca se restauró no es un respaldo. Lista:

- [ ] Correr *Respaldo nocturno* a mano y confirmar que queda verde.
- [ ] Bajar el artefacto y descifrarlo **con la frase guardada fuera de GitHub**.
- [ ] Crear una base Postgres descartable (otra base gratuita, Neon, o un
      `docker run postgres:16` local) y restaurar ahí con `--destino` (paso 3.5).
- [ ] Levantar la app local contra esa base (`DATABASE_URL=… uvicorn app.main:app`)
      y comprobar: `/api/health/ready` 200, la consola lista los clientes, un
      supermercado muestra sus contratos y una foto.
- [ ] Restaurar un supermercado suelto con `--como` (paso 4).
- [ ] Anotar en `docs/ESTADO.md` (*Operación y despliegue*): fecha, tamaño del
      respaldo, **RPO** (antigüedad del respaldo usado) y **RTO** (de empezar a
      restaurar a `/ready` en 200), y qué falló.
- [ ] Borrar la base descartable.

---

## 6. El mantenimiento

Lo que corre solo: vencer contratos, recordatorios, reintentar correos, purgar
la bitácora y lo demás que tiene plazo (§12), fotos vencidas, cierre del mes, la
escalera de cobranza, el tamaño de la base y el chequeo de códigos `…-PC<n>`.

- **El hilo de la app**: al arrancar y cada 12 h, mientras esté despierta.
- **El cron de GitHub** (`.github/workflows/mantenimiento.yml`): cada 3 horas
  llama a `POST /api/interno/mantenimiento` con la cabecera
  `X-Mantenimiento-Token`, y de paso despierta al servicio.

Los dos pasan por un **candado de líder** (advisory lock en el registro): corre una
vuelta a la vez aunque coincidan, o aunque haya varias instancias. Cada vuelta deja
una línea `Mantenimiento (cron|hilo) terminado en … s: {…}` en el log de Render. La
última vuelta, el tamaño de la base, los clientes degradados y los correos en cola
se ven en `GET /api/plataforma/salud` (operadores).

A mano: Actions → *Mantenimiento programado* → *Run workflow*, o
`curl -X POST -H "X-Mantenimiento-Token: …" https://…/api/interno/mantenimiento`.

## 7. Los correos que no salen

Todo correo de un pedido (contrato nuevo, montaje, edición, guía) queda anotado en
`correos_pendientes`, en la base del supermercado, **antes** de salir. Si el
proveedor falla, una línea WARNING `Correo #N no salió (intento i de 7…)` —con
cuántos destinatarios y sus dominios, nunca las direcciones— y se reintenta: a los
5 min, 30 min, 2 h, 6 h, 12 h y 24 h (cada 5 min mientras la app está despierta, y
en cada vuelta de mantenimiento). Al séptimo intento queda `abandonado`, con su
WARNING. Lo enviado se borra a los 30 días; lo abandonado, a los 90.

Si ves `HTTP 401` en esas líneas: la `EMAIL_API_KEY` se revocó o el remitente dejó
de estar verificado. Se arregla en Render → Environment, y lo pendiente sale solo
en el próximo reintento.

## 8. Cuando algo anda mal

| Síntoma | Dónde mirar |
|---|---|
| `/api/health/ready` da 503 | El registro no contesta: la base de Render (¿venció la gratuita?, ¿llegó al tope?). |
| Un supermercado ve «La base de este supermercado no está disponible…» (503) | Su base no se pudo preparar (se prepara la primera vez que alguien la pide después de un despliegue): el log tiene `La base del cliente X no se pudo preparar`. Se reintenta sola al minuto, en su próximo pedido, y en cada vuelta de mantenimiento; `GET /api/plataforma/salud` la lista. |
| Alguien ve «RECABRA está atendiendo muchos pedidos a la vez…» (503) | El tope de conexiones estuvo lleno más de 10 s. El log tiene `Sin conexiones para X`. Si se repite: §13, «Cuándo subir de plan». |
| `La base ocupa … MB: 7x % de la cuota` | Ver abajo. |
| `El plano de la sede X pesa … KiB` | Ese plano se acerca al tope de 2 MiB del guardado; pasado el tope, guardar da 413. |
| `canceling statement due to statement timeout` | Una consulta pasó de `STATEMENT_TIMEOUT_S`. Si es legítima (una copia ZIP muy grande), subilo en Render. |
| `Cliente X: N mueble(s) … que se lee como participación` | Renombralos con la renumeración del plano (`scripts/buscar_codigos_pc.py` lo explica). |

### La base se llena

Los archivos (fotos de montaje, documentos, planometrías, artes) viven adentro de
la base. Lo que libera lugar es la limpieza de fotos de contratos terminados, que
está **apagada** y sólo ensaya:

1. En el log de Render buscá las líneas `Fotos vencidas, cliente …` de la última
   vuelta: dicen cuántas fotos y cuántos MB borraría en cada supermercado.
2. Si lo que dice está bien (sólo contratos terminados hace más de lo previsto),
   Render → Environment → `LIMPIAR_FOTOS_VENCIDAS=1`.
3. En la vuelta siguiente la línea dice lo que borró. Mirá la próxima medición del
   tamaño (`La base ocupa …`).

Si con eso no alcanza: subir de plan la base (y `CUOTA_BASE_MB`), o mover los
archivos a un almacenamiento de objetos (P2-6 de la auditoría, pendiente).

---

## 9. Migraciones (Alembic, sólo aditivo)

- Un cambio de esquema que `create_all` no hace (una columna o un índice en una
  tabla que ya existe) va en una migración: `cd backend && alembic revision -m "…"`.
- **Sólo agregar**: tablas, columnas que aceptan NULL (o con `server_default`),
  índices. Nada se borra, se renombra ni cambia de tipo:
  `tests/test_migraciones.py` lo rechaza. Una columna se agrega con
  `agregar_columna_si_falta` de `app.migraciones`, y también va en el modelo
  (`test_t22` exige la migración).
- Corre sola al arrancar, en el registro y en cada supermercado, bajo un advisory
  lock. En un plan pago, como paso previo: `preDeployCommand: python -m
  app.migraciones` (comentado en `render.yaml`). A mano: `python -m app.migraciones`.
- Una base nueva nace de `create_all` sellada en la última revisión; una que ya
  existía sin Alembic se sella en `0001_linea_base` y recibe lo que siga.

## 10. Staging

`render.staging.yaml` es un Blueprint aparte, **inactivo** hasta que lo des de
alta (Render → New → Blueprint → este repo → *Blueprint file path*:
`render.staging.yaml`). Servicio y base en plan gratuito, rama `staging`, deploy
cuando el CI pasa. Ojo: Render admite **una** base gratuita por workspace; si
producción ya la usa, la de staging es paga o se reemplaza por otra gratuita
(Neon) en `DATABASE_URL`.

El flujo:

1. `git switch -c staging main && git push -u origin staging` (una vez).
2. Un PR de backend va primero contra `staging`. Mergeado y con el CI verde,
   Render lo despliega en staging.
3. Se prueba allá contra datos **anonimizados**: restaurá un supermercado con
   `--como` en una base aparte, cambiá nombres de proveedores, correos y
   teléfonos (`UPDATE suppliers SET email = NULL, phone = NULL, contact_name = 'Contacto ' || id`),
   y cargalo en staging. Nunca la base de producción tal cual.
4. Un PR `staging → main`, que vuelve a pasar el CI, y a producción.

## 11. Los derechos de una persona (Ley 1581): consultas y supresiones

Una persona —con o sin cuenta: una administradora que se fue, el contacto de una
marca, alguien a quien le llegan los avisos— escribe al canal de atención de la
política (§8.1) pidiendo saber qué datos suyos hay o que se borren. **Los plazos
corren desde el día hábil siguiente a que llega el pedido:**

| Pedido | Plazo | Prórroga (avisando antes del vencimiento, con el motivo) |
|---|---|---|
| **Consulta** (qué datos hay) | **10 días hábiles** (art. 14) | 5 días hábiles más |
| **Reclamo** (corregir, suprimir, revocar) | **15 días hábiles** (art. 15) | 8 días hábiles más |

Si el reclamo llega incompleto, se le pide lo que falta dentro de los 5 días
siguientes; si en 2 meses no contesta, se entiende que desistió. Mientras el
reclamo está en trámite, anotá en la referencia «reclamo en trámite».

### El paso a paso

1. **Anotar el pedido**: fecha de llegada, quién pide, qué pide, el correo con el que
   aparece en RECABRA. Calcular la fecha límite (días hábiles de Colombia).
2. **Verificar que es la persona**: que escribe desde ese correo, o que acredita la
   representación. Si no, pedirlo (el plazo de «incompleto» corre).
3. **¿Quién responde?** Si es una persona con cuenta (dueña, administración,
   mercaderista), responde RECABRA. Si es personal del supermercado o el contacto de
   un proveedor, el responsable es **el supermercado**: avisarle a la persona que se
   le trasladó y escribirle a la dueña; cuando la dueña lo instruya (o lo pida la
   persona y la dueña no conteste en el plazo, ver la política §7.2), se ejecuta acá.
4. **Consulta → exportar.** En la consola, con la sesión de operador:

   ```
   POST /api/plataforma/titulares/exportar
   {"correo": "persona@dominio.co", "referencia": "Radicado 2026-11-03 #4"}
   ```

   o, para el contacto de un proveedor de un supermercado (el número del proveedor lo
   da la dueña):

   ```
   {"cliente": "acme", "proveedor_id": 12, "referencia": "…"}
   ```

   (también se puede buscar por `"telefono"`, y limitar a un supermercado con
   `"cliente"`). Devuelve un JSON con la cuenta, cada lugar donde aparece la persona
   en el registro y en cada supermercado, y `no_revisados` (bases que no se pudieron
   abrir: reintentar). Se le manda a la persona, con la lista de
   `fuera_de_esta_descarga`.
5. **Supresión → anonimizar, con confirmación estricta (2026-12-07).** En la consola:
   *Derechos de una persona* → correo (o teléfono, o supermercado y número del
   proveedor) → **referencia obligatoria** → **«Revisar qué se borraría»**. La ventana
   dice dónde está la persona y cuántos datos se tocarían; para borrar hay que
   **escribir el correo** (o el teléfono, o el número del proveedor) y, si es la
   **única dueña** de un supermercado activo, marcar la casilla. Por la API son dos
   pasos:

   ```
   POST /api/plataforma/titulares/revisar-supresion
   {"correo": "persona@dominio.co", "referencia": "Radicado 2026-11-03 #4"}
   → {"total": 7, "supermercados": {...}, "unica_duena": [], "no_revisados": [], "clave": "…"}

   POST /api/plataforma/titulares/suprimir
   {"correo": "…", "referencia": "…", "clave": "…", "confirmacion": "persona@dominio.co"}
   ```

   Revisar **no cambia nada** (hace la supresión entera y la deshace). El servidor no
   borra sin la `clave` de una revisión de los **últimos 10 minutos** para la misma
   persona y referencia, ni si `confirmacion` no coincide; vuelve a revisar al borrar y
   contesta **409 sin tocar nada** si una base no se pudo revisar (`sin_revisar`: no
   hay clave, reintentar más tarde), si algo cambió (`cambio`), si venció o es de otra
   persona (`revisar_de_nuevo`), o si es la única dueña sin
   `"aunque_sea_la_unica_duena": true` (`unica_duena`: primero que la dueña pase el
   supermercado a otra persona, o se tramita la supresión del supermercado). Lo que se
   conserva por ley (contratos, bitácora, facturación, constancias de autorización)
   queda anonimizado, no borrado: el detalle está en
   `backend/app/services/titulares.py` y en la política §7.1 e).
6. **Lo que el sistema no alcanza, a mano:**
   - borrar la cuenta en **Firebase** (consola de Firebase → Authentication → Users →
     buscar el correo → *Delete account*);
   - si se restaura un respaldo de antes de la supresión dentro de los 14 días que
     viven, **volver a aplicar** cada supresión atendida después de la fecha del
     respaldo (las constancias están en `GET /api/plataforma/titulares`; el correo
     de cada una, en el canal de atención);
   - los respaldos vencen solos a los 14 días: no hay que tocarlos.
7. **Responder** a la persona dentro del plazo: qué se hizo, el número de constancia,
   lo que quedó por obligación legal y por qué.

Cada paso deja rastro: una **constancia** en `derechos_de_titulares` (con la huella
de la persona, nunca su correo), una línea `titular_export`/`titular_supresion` en la
bitácora de la plataforma por cada supermercado tocado —que ese supermercado ve en su
reporte de transparencia— y una `titular.exportado`/`titular.suprimido` en la
bitácora del supermercado. `GET /api/plataforma/titulares` lista las constancias.

Las personas con cuenta pueden, además, bajar lo suyo solas: menú de la cuenta →
**Descargar mis datos** (`GET /api/auth/mis-datos`, 3 por hora).

## 12. Cuánto se guarda (retención)

El mantenimiento borra solo lo que no es prueba de nada, con plazos que se cambian
por variable en Render (los valores son los propuestos en la política §6; los que
el abogado tiene que confirmar están marcados ahí):

| Variable | Por defecto | Qué |
|---|---|---|
| `RETENCION_BITACORA_DIAS` | 365 | Bitácora de cada supermercado |
| `RETENCION_BITACORA_PLATAFORMA_DIAS` | 760 | Bitácora del operador (25 meses: el reporte de transparencia muestra 24) |
| `RETENCION_INTENTOS_DIAS` | 1 | Intentos fallidos (login, cuenta) y de export; los del alta, 24 h fijas |
| `RETENCION_ALTAS_EN_ESPERA_DIAS` | 90 | Altas que llegaron con el tope del día |
| `RETENCION_CORREOS_ENVIADOS_DIAS` | 30 | Cola de correos: lo enviado |
| `RETENCION_CORREOS_ABANDONADOS_DIAS` | 90 | Cola de correos: lo que no salió |

Las sesiones cerradas y los enlaces cortados se borran al vencer; las fotos de
montaje y planometrías, con `LIMPIAR_FOTOS_VENCIDAS` (§8); los respaldos, a los 30
días (regla del bucket, §2). Un valor menor que 1 o que no es un número se ignora
(con un WARNING) y vale el de por defecto: un «0» no vacía la bitácora.


## 13. El plan gratis y la activación del plan pago

Desde el 2026-11-23 un supermercado que se funda por el autoservicio **nace en plan gratis**:
dibuja el plano y los muebles, carga tarifas y temporadas, invita a su equipo y conoce el sistema.
No puede crear, renovar, editar, confirmar ni cancelar contratos y reservas, y desde el 2026-11-26
(decisión del dueño) tampoco **guardar planogramas** (los arma y los ve en pantalla; guardarlos y
publicarlos es del plan pago) ni usar la **integración con el ERP** (generar una llave contesta 402
y la API contesta 402 salvo `GET /estado`). Nace además
con una sede **EJEMPLO** (muebles, proveedores y contratos inventados, para recorrer la app), que
no manda correos, no cuenta en las cifras de la consola y se borra con un botón. Galerías y todo
cliente que ya existía, y los que se fundan a mano, **no tienen fila de plan y están completos**.

### Cuando un dueño pide la activación

1. Llega un correo a `OPERADOR_EMAILS`: «RECABRA · piden activar el plan», con el supermercado,
   su código y quién la pidió. También está en la consola: *Lo operativo › Planes › Solicitudes de
   activación*.
2. Escribirle al dueño con el valor (si `PLAN_PRECIO_COP` no está cargado, la pantalla le dijo
   «RECABRA te escribe con el valor») y esperar la transferencia. Los datos para transferir
   (`COBRO_INSTRUCCIONES_TRANSFERENCIA`) él ya los ve en «Activar el plan» desde que la pidió.
3. Con la plata en el banco: *Planes › «Activar plan»* en su fila. Se escribe la **referencia del
   pago** y, si todavía no tiene suscripción, el **valor al mes** y si es por supermercado o por
   sede. Un solo paso: registra la suscripción (manual; los datos de facturación y las retenciones
   se completan después en *Cobros*), pasa el cliente a pago, cierra la solicitud y le manda al
   dueño «Su plan de RECABRA está activo». Desde ese momento guarda contratos y planogramas, y
   genera llaves de la integración si está encendida.
4. La cuenta de cobro y el pago se registran como siempre, en *Cobros*.

«Cerrar sin activar» cierra una solicitud que no va (un error, un pedido repetido de palabra); el
dueño puede volver a pedirla. Todo lo que se hace con el plan de un cliente queda en su historial
(`GET /api/plataforma/clientes/<código>/plan`) y en su reporte de transparencia, sin montos.

### Bajar a gratis, o pasar a pago sin pago

*Planes › «Bajar a gratis»*, con motivo. Los contratos que el supermercado ya tenía **se siguen
viendo y siguen corriendo** (montajes, vencimientos, avisos); lo que no puede es hacer nuevos ni
tocar los que hay. Lo mismo con sus **planogramas**: la versión publicada sigue vigente, su guía se
lee, se manda y se revisa, y se puede descartar un borrador; lo que no puede es guardar uno nuevo ni
publicar. Sus **llaves de la integración** no se borran: dejan de servir (402, salvo `GET /estado`)
y vuelven a servir al activar el plan; el dueño las puede revocar igual. No es «sólo lectura»: el plano, las tarifas y el equipo siguen andando, y el
estado de cuenta no cambia. El cliente de la base principal no baja a gratis. «Pasar a pago sin
pago» es para una cortesía o para deshacer un error: no registra suscripción ni manda correo.

### Las variables (Render → Environment)

| Variable | Por defecto | Qué |
|---|---|---|
| `PLAN_PRECIO_COP` | — | Precio del plan pago, en pesos enteros al mes. Sin ella, la pantalla no muestra un número |
| `PLAN_PRECIO_UNIDAD` | `supermercado_mes` | `supermercado_mes` o `sede_mes` |
| `PLAN_DESCUENTO_DESDE_SEDE`, `PLAN_DESCUENTO_PCT` | — | Sólo por sede: con cuántas sedes baja el precio de **todas** y cuánto (`6` y `20`: «Con 6 sedes o más, cada sede cuesta $ 392.000 al mes (20 % menos)») |
| `PLAN_COTIZAR_MAS_DE_SEDES` | — | Sólo por sede: con más sedes que éstas, la pantalla dice que el valor se cotiza (`10`) |
| `PLAN_MOSTRAR_TRANSFERENCIA` | `con_solicitud` | Cuándo ve el dueño los datos para transferir: `con_solicitud`, `siempre` o `nunca` |
| `PLAN_AL_FUNDAR` | `gratis` | Con `pago`, el plan gratis queda apagado: el que se funda nace completo, como antes |
| `SEDE_DE_EJEMPLO` | `1` | Con `0`, el que se funda nace sin sede de ejemplo |
| `PLAN_GRATIS_DEJA_CANCELAR` | `0` | Con `1`, en plan gratis se puede cancelar un contrato o una reserva que ya existía |
| `GRATIS_MAX_SEDES` | 3 | Tope del plan gratis: sedes con plano (sin contar la de ejemplo) |
| `GRATIS_MAX_MUEBLES_POR_SEDE` | 400 | Muebles en el plano de una sede |
| `GRATIS_MAX_PERSONAS` | 10 | Equipo más invitaciones pendientes |
| `GRATIS_MAX_CORREOS_POR_DIA` | 20 | Correos que la cuenta hace salir en un día (invitaciones, guías, prueba) |
| `GRATIS_MAX_ARCHIVOS_MB` | 100 | Lo que pesan sus archivos |

Un tope en `0` queda apagado; uno mal escrito vale el de por defecto. Ninguno recorta lo que ya
hay, y ninguno vale para quien tiene el plan activo.

### Si algo sale mal

- **Hay que apagar el plan gratis ya**: `PLAN_AL_FUNDAR=pago` (y, si hace falta,
  `SEDE_DE_EJEMPLO=0`). Los que ya nacieron gratis siguen gratis hasta que se los active.
- **Un supermercado nuevo nació sin sede de ejemplo**: la siembra falló y el alta siguió (está en
  el log: «No se pudo sembrar la sede de ejemplo de …»). No hay que hacer nada: la app anda igual.
- **Pago en línea (Wompi)**: está programado y **apagado** hasta que se carguen sus cuatro
  variables. Cómo se enciende, cómo se prueba y cómo se apaga: §18.

## 14. El sitio público: buscadores, asistentes de IA y dominio propio

Desde el 2026-11-23 la portada y las páginas de contenido (`/que-es-recabra`,
`/como-funciona`, la guía, `/glosario`, `/preguntas-frecuentes`, `/precios`) salen
**dibujadas en el HTML** —las leen los buscadores y los asistentes que no ejecutan
JavaScript— con su canonical, `sitemap.xml`, `robots.txt`, `llms.txt` y datos
estructurados. Lo arma el build (`frontend/scripts/sitio/`) y lo sirve
`backend/app/sitio_publico.py`. Una dirección que no existe contesta **404**.

### Las variables

Todas opcionales, ninguna secreta. Las de la primera tabla se leen **en el build**:
después de cambiarlas hay que reconstruir (en Render, *Manual Deploy → Clear build
cache & deploy*); con sólo reiniciar el HTML sigue diciendo lo de antes, y el
arranque lo avisa en el log («SITIO_URL=… pero el sitio público se construyó con…»).

| Variable (build) | Para qué | Si falta |
|---|---|---|
| `SITIO_URL` | La dirección pública, sin barra final. **Una sola** para canonical, sitemap, Open Graph, datos estructurados y los enlaces de los correos (`APP_URL` se sigue aceptando). | `https://retail-espacios.onrender.com` |
| `PLAN_PRECIO_COP` | El valor del plan pago al mes, en pesos enteros (`250000`). Es la misma variable de la app (§13): se carga una sola vez. | La página dice «El valor se informa al pedir la activación» y no publica la oferta paga. |
| `PLAN_PRECIO_UNIDAD` | `supermercado_mes` o `sede_mes`, como en la app (§13). | «al mes por supermercado». |
| `SITIO_CORREO_CONTACTO` | El correo comercial que se publica. | No se nombra ninguno. |
| `SITIO_RAZON_SOCIAL`, `SITIO_NIT`, `SITIO_CIUDAD`, `SITIO_CORREO_DATOS` | El pie legal. | Quedan los `[COMPLETAR]` a la vista. |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | El `content` de la meta de verificación. | Sin meta. |
| `ROBOTS_IA_ENTRENAMIENTO` | `permitir` o `bloquear` a los rastreadores que **entrenan** modelos. | `permitir` |

| Variable (arranque) | Para qué | Si falta |
|---|---|---|
| `DOMINIO_CANONICO` | El dominio propio (`www.ejemplo.com`). Redirige (301) las páginas que lleguen por el dominio viejo. | Sin redirección. |
| `DOMINIOS_VIEJOS` | Desde qué dominios, separados por coma. | `retail-espacios.onrender.com` |
| `INDEXNOW_KEY` | La llave de IndexNow; se publica en `/<llave>.txt`. | Esa dirección no existe. |
| `NO_INDEXAR` | `1` en staging o en una copia de prueba: toda respuesta sale con `X-Robots-Tag: noindex`. **En producción no se pone.** | Se indexa lo público. |

### Pasar a un dominio propio (en este orden)

1. Comprar el dominio y agregarlo en Render (*Settings → Custom Domains*); esperar
   el certificado. Probar que `https://<nuevo>/api/health` contesta.
2. En Firebase, *Authentication → Settings → Authorized domains*: agregar el nuevo.
   Sin esto, el ingreso con Google se rechaza en el dominio nuevo.
3. En Render, `ALLOWED_ORIGINS`: agregar `https://<nuevo>` (se deja también el viejo).
4. Poner `SITIO_URL=https://<nuevo>` y **reconstruir**. Revisar
   `https://<nuevo>/sitemap.xml` y el canonical de la portada: tienen que nombrar el
   dominio nuevo. Desde ahí los correos salen con enlaces al dominio nuevo.
5. Recién entonces, `DOMINIO_CANONICO=<nuevo>` (sin `https://`) y reiniciar. Las
   páginas del dominio viejo redirigen al nuevo con su ruta y su consulta: los enlaces
   de correos viejos (`/?montar=…&t=…`, `/login?invitacion=…`) siguen abriendo.
   `/api/`, `/assets/` y `/video/` **no** se redirigen: el cron de mantenimiento, el
   respaldo y el chequeo de salud siguen andando por la dirección de Render.
6. Cada persona tiene que **entrar de nuevo** en el dominio nuevo: la sesión se guarda
   en el navegador por dominio. Conviene avisarlo.
7. En Search Console: agregar la propiedad del dominio nuevo, mandar el sitemap y usar
   «Cambio de dirección» desde la propiedad vieja.

Para volver atrás: quitar `DOMINIO_CANONICO` y reiniciar.

### Darse de alta en los buscadores

- **Google Search Console:** agregar la propiedad. Con dominio propio conviene
  verificar por DNS (un registro TXT, no depende de ningún despliegue); si no, elegir
  «Etiqueta HTML», copiar el `content` en `GOOGLE_SITE_VERIFICATION` y reconstruir.
  Después: *Sitemaps → `sitemap.xml`*.
- **Bing Webmaster Tools** (de ahí saca resultados ChatGPT): se puede importar desde
  Search Console, o verificar con `BING_SITE_VERIFICATION` (opción «Meta tag»).
- **IndexNow** (opcional): generar una llave, ponerla en `INDEXNOW_KEY`, reiniciar, y
  después de un despliegue que cambie el contenido:
  `python backend/scripts/indexnow.py https://<sitio> <llave>` (con `--ensayo` no manda nada).

### Los rastreadores de IA (`robots.txt`)

Dos familias. Los que **buscan y responden** citando la fuente (OAI-SearchBot,
ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, y los buscadores de
siempre) van **siempre permitidos**: es donde RECABRA quiere aparecer. Los que juntan
texto para **entrenar** modelos (GPTBot, ClaudeBot, Google-Extended, CCBot…) son
decisión del dueño: `ROBOTS_IA_ENTRENAMIENTO`. Por defecto, permitidos: lo público es
material comercial sin datos de nadie, y cerrar `Google-Extended` saca además el sitio
de las respuestas de Gemini. La aplicación y `/api/` están cerradas para todos.

### Medir sin terceros

No hay analítica de terceros ni se agregó ninguna: la política de datos no la
contempla. Lo que hay para medir: Search Console y Bing Webmaster (consultas,
impresiones y clics, sin tocar el sitio) y los logs de Render (pedidos por ruta y por
agente). Para medir campañas, los enlaces pueden llevar `?utm_source=…`: llegan al
log del servidor, que es propio. Sumar una herramienta que mande datos de visitantes
a un tercero exige antes cambiar la política (nueva versión, con el abogado).

### El video de la portada

Los archivos van en `frontend/public/video/` con estos nombres:
`recabra-como-funciona.mp4` y `recabra-como-funciona.jpg` (obligatorios),
`recabra-como-funciona.webm` y `recabra-como-funciona.es.vtt` (opcionales). El título,
la duración, la fecha y la transcripción se escriben en
`frontend/src/pages/Landing/video.ts`. Sin el `.mp4` o el `.jpg`, el build no publica
nada del video.

---

## 15. Varios supermercados: capacidad, alta y cuentas sin uso

Cada supermercado tiene su propia base dentro de la misma instancia de Postgres.
Lo que limita cuántos entran no es el programa sino tres recursos de Render, y el
servicio se cuida solo de los dos primeros:

| Recurso | Cuánto usa | El límite |
|---|---|---|
| **Conexiones a Postgres** | A lo sumo `15 + DB_CONEXIONES_CLIENTES` por instancia (45 con los valores de fábrica), haya los clientes que haya. En reposo, 0 de clientes: a los 5 minutos sin uso el motor de un cliente se suelta. | 100 en todos los planes de Postgres de Render hasta 4 GB de RAM (200 con 8 GB, 400 con 16 GB). Durante un despliegue hay dos instancias a la vez: por eso 45 y no 90. |
| **Memoria del servicio** | ~115 MB en frío; ~150 MB con 200 clientes bajo carga máxima (medido). Un motor de cliente abierto pesa ~0,1 MB (comparten dialecto y caché de consultas) y `DB_MOTORES_MAX` (300) los acota. | 512 MB en el plan Starter. |
| **Disco de la base** | **~11 MB por supermercado recién creado**, vacío (7,5 MB son el catálogo de Postgres, que cada base trae) más sus datos y archivos. 200 clientes vacíos = 2,2 GB. | 1 GB fijo en la base gratuita (**unos 80 clientes y se llena**); en los planes pagos el disco se agranda pagando por GB. `CUOTA_BASE_MB` avisa desde el 70 %. |

**El arranque no depende de cuántos clientes hay** (1,4 s con 0 y con 200): sólo
prepara el registro y el supermercado de siempre. La base de cada uno de los demás
se prepara —tablas y migraciones— la primera vez que alguien la pide después de un
despliegue (ese primer pedido tarda unos 100–200 ms más) y la vuelta de
mantenimiento del arranque las recorre a todas en segundo plano. Ningún pedido corre
contra una base sin preparar.

### Qué mirar

- `GET /api/plataforma/salud` y, en la consola, **Lo operativo › Capacidad y altas
  en espera**: conexiones y motores abiertos contra sus topes, clientes con la base
  sin responder y quién quedó en lista de espera.
- En el log: `Sin conexiones para X` (el tope estuvo lleno 10 s), `La base ocupa …
  % de la cuota`, y `Mantenimiento (cron) terminado en … s` (con 200 clientes, unos
  10–20 s; el cron espera hasta 600 s).

### Cuándo subir de plan (y qué tocar)

- **El disco es lo primero que se acaba.** Antes de la campaña: pasar la base a un
  plan pago y poner `CUOTA_BASE_MB` con el disco contratado. Calcular 11 MB por
  cuenta nueva más lo que suban.
- **Conexiones**: con un Postgres de 8 GB (200 conexiones) se puede subir
  `DB_CONEXIONES_CLIENTES` a 80; con 16 GB (400), a 180. La regla:
  `(conexiones del plan − 10) / 2 − 15`. `DB_MOTORES_MAX` (300) sólo hace falta
  subirlo si hay más de 300 supermercados trabajando en los mismos cinco minutos.
- **No prender el «connection pooling» (PgBouncer) de Render sin revisarlo**: el
  mantenimiento, el respaldo y las migraciones usan candados de sesión de Postgres
  (`pg_advisory_lock`), que no funcionan a través de un pooler por transacción.
- **Un solo proceso** sigue siendo regla (ESTADO, «Un solo proceso»): la cuenta de
  conexiones también vive en memoria.

### El alta, para una campaña

| Variable | Por defecto | Qué frena |
|---|---|---|
| `ALTAS_POR_DIA` | 10 | Supermercados nuevos en 24 h, en toda la plataforma. |
| `ALTAS_POR_IP_DIA` | 3 | Cuentas nuevas que fundan desde una misma conexión en 24 h (`0` lo apaga). Evita que una sola máquina se gaste el tope del día. |
| `ALTAS_POR_USUARIO` | 2 | Supermercados que puede fundar una misma cuenta. |

Pasado un tope de los dos primeros, el alta **queda en lista de espera**: no se
crea la base, la persona lee que le van a escribir, a `OPERADOR_EMAILS` le llega el
correo «RECABRA · alta en espera» y queda en la consola (Lo operativo › Capacidad y
altas en espera) aunque el correo no haya salido. Para habilitarla: la persona
vuelve a intentarlo al día siguiente, o se sube el tope y se le avisa. Para un día
de campaña conviene subir `ALTAS_POR_DIA` a lo que se espere recibir (cada alta son
11 MB de disco) y dejar el tope por conexión como está.

### Cuentas sin uso

**Decisión del dueño (2026-11-23): una cuenta del plan gratis sin uso se elimina a los
30 días, con aviso por correo el día 15.** Está programado y **APAGADO**
(`ELIMINAR_INACTIVAS`). Lo que hay:

1. **Se ven**: en la consola, Estados de cuenta muestra el último ingreso de cada
   supermercado y marca «sin uso» a los que llevan `INACTIVIDAD_DIAS` (15) sin que
   nadie entre; el filtro «sin uso» las junta.
2. **No cuestan conexiones**: su motor se suelta solo. Cuestan disco (11 MB) y un
   paso de ~50 ms en cada vuelta de mantenimiento.
3. **A quién alcanza** (todo a la vez): en **plan gratis dicho por su fila de plan**
   (un cliente sin fila —Galerías, los de antes, los fundados a mano— no se toca
   nunca), sin suscripción, con estado de cuenta activo, sin ingresos en 15 días,
   **sin ningún contrato propio, ni vivo ni pasado** (los de la sede de ejemplo no
   cuentan) y sin movimiento en su bitácora en ese plazo.
4. **Qué pasa.** Apagado, cada vuelta de mantenimiento deja en el log
   `Cuentas sin uso, ENSAYO …` con cuántas avisaría y cuántas eliminaría. Prendido
   (`1`): el día 15 sin uso les escribe a las dueñas con la fecha (15 días después,
   `INACTIVIDAD_AVISO_DIAS`) y dice que eliminar no se puede deshacer; si alguien
   entra, el aviso se anula. Si nadie entra, ese día la archiva, **borra su base y
   sus filas del registro** —lo mismo que «Borrar» de la consola,
   `services/baja.py`—, les escribe a las dueñas y a la operadora, y deja la línea
   `borrado_por_inactividad` en la bitácora de la plataforma. Si el borrado falla,
   la cuenta queda archivada con su base intacta y se reintenta en la vuelta
   siguiente.
5. **No hay papelera.** Lo único que queda de una cuenta eliminada es lo que esté en
   las copias de seguridad de esos días (§ respaldo), mientras duren.
6. **Antes de prenderlo:** leer el ensayo en el log, y que los Términos y la
   Política publicados ya lo digan (`docs/legal/para-el-abogado.md`, puntos 21 y
   29). La variable de antes, `ARCHIVAR_INACTIVAS`, ya no hace nada.

### El ingreso de emergencia con varios clientes

`LOGIN_LEGADO=1` (la clave compartida, apagada) abre sólo el supermercado de
siempre. Con dos o más clientes activos hay que decir cuál en el pedido:
`{"password": "…", "cliente": "galerias"}`. Las sesiones y los enlaces de montaje
y de guía no cambian con la cantidad de clientes: todos llevan su supermercado
adentro.

### La prueba de carga

`backend/scripts/prueba_de_carga.py` (su cabecera tiene la receta): contra un
Postgres local descartable funda N supermercados por la API real, les carga un
plano y un contrato, simula pestañas abiertas y mide arranque, conexiones, memoria,
p50/p95 y la vuelta de mantenimiento. Sólo corre contra una base en `127.0.0.1`.
Conviene repetirla antes de cambiar los topes de arriba.

## 16. Mudar Galerías a su base propia (una sola vez)

**Qué es.** Galerías fue el primer supermercado y sus datos viven en la misma base que
el registro de RECABRA (la lista de supermercados, las cuentas, los planes). Los demás
nacieron cada uno en su base. La mudanza copia los datos de Galerías a una base
propia, `recabra_galerias`, y desde ese momento es un supermercado como los demás:
restaurar una copia de seguridad de uno ya no pisa al otro (auditoría P2-4). Cómo
está hecha: `backend/app/services/mudanza.py`.

**Qué nota Galerías.** Mientras se copia (segundos o pocos minutos, según cuántas
fotos tenga) nadie puede entrar y a los que estaban adentro se les cierra la sesión.
Al terminar vuelven a entrar con su cuenta y encuentran todo igual: mismo código,
mismas personas, mismos contratos, mismos archivos.

**Antes** (en este orden):

1. Que el último respaldo nocturno haya salido bien (§2), o correrlo a mano.
2. Elegir un momento sin gente trabajando en Galerías y **sin un despliegue en
   curso** (durante un despliegue hay dos instancias y la otra seguiría unos
   segundos con la base de antes).
3. Que haya lugar. La copia necesita, mientras dure el respaldo, tanto espacio como
   pesa hoy la base principal. No hay que calcularlo: si no entra en la cuota
   (`CUOTA_BASE_MB`, §8 «La base se llena»), la mudanza se niega a empezar y dice
   cuánto ocupa la instancia y cuánto pesa la base principal.

**Hacerla.** Consola › Lo operativo › Estados de cuenta, en la fila de Galerías:
«Pasar a base propia», escribir `galerias` y confirmar. El botón sólo aparece en el
supermercado que vive en la base principal; una vez mudado, desaparece.

**Comprobar.** Entrar a Galerías con una cuenta de siempre: Inicio, un contrato, una
planometría (abre el archivo) y Montajes. En la consola, la fila de Galerías dice
«cliente original» en vez de «base principal».

**Si falla.** No cambió nada: la mudanza es todo o nada. Borra la base a medio hacer,
deja a Galerías activa en la base principal y contesta por qué (lo más probable:
falta de espacio, o que alguien escribió mientras se copiaba). Se puede intentar de
nuevo.

**El respaldo que queda.** Las tablas de Galerías en la base principal NO se borran:
quedan congeladas como estaban el día de la mudanza. Ocupan lugar. Vaciarlas es un
paso aparte que todavía no está programado; se pide cuando se confirme que todo quedó
bien (un par de semanas y un respaldo nocturno verificado).

**Lo que no cambia por mudarla.** Galerías sigue siendo «el de siempre»: no baja a
plan gratis, queda fuera de la cobranza automática y de las cuentas sin uso, no se
borra desde la consola y la clave de emergencia (`LOGIN_LEGADO`) abre sólo el suyo.
Un reinicio o un despliegue no la devuelven a la base principal.

**Volver atrás** no tiene botón, a propósito: apuntar otra vez a la base principal
sería volver a los datos del día de la mudanza y perder lo trabajado después. Si
hiciera falta, es una restauración (§4) y se decide con calma.

## 17. Punto de recuperación antes de la reorganización por rol (2026-11-24)

El dueño pidió poder volver atrás si la organización nueva (el plano como
Inicio de quien administra, el menú por trabajo, la ficha con el montaje y el
planograma) no convence.

**Dónde está.** En GitHub, la rama fija `punto-de-recuperacion-2026-11-24`
guarda el sistema tal como estaba en producción ese día: `main` en el commit
`e6ea8ac`, después del PR 131 y antes de la rama `claude/reorganizacion-flujo`.
Esa rama no se toca, no se borra y no se le sube nada.

**Qué cubre.** El código completo: pantallas, servidor y documentación. La
reorganización **no cambia el servidor ni la base de datos** (no trae
migraciones ni rutas nuevas), así que volver atrás es sólo código: los
contratos, los planos y las fotos siguen como estén.

**Cómo se vuelve.**

1. Si la reorganización todavía no se mergeó a `main`: no hay nada que deshacer.
2. Si ya se mergeó: se abre un PR que revierte ese merge (deja `main` con el
   contenido de `punto-de-recuperacion-2026-11-24`), se espera a que las
   verificaciones queden en verde y se mergea. Render despliega solo. No se
   reescribe la historia ni se fuerza ningún push.
3. Lo que se haya mergeado DESPUÉS de la reorganización se revisa caso por caso
   antes de revertir, para no llevarse por delante un arreglo que no tiene que
   ver.

**Los datos son otra copia.** Este punto no guarda contratos ni planos. La copia
de los datos de cada supermercado se baja desde Ajustes › Cuenta › «Copia de
seguridad», y la de toda la base se hace como dice la §4.

## 18. El pago en línea con Wompi (2026-11-25)

Además de la transferencia, el dueño de un supermercado puede pagar **en línea** —tarjeta, PSE o
Bancolombia— por el checkout de Wompi. Dos precios por sede al mes: **$ 507.000 en línea** (el de
lista) y **$ 490.000 por transferencia** (con descuento). Sirve para dos cosas: **activar el plan**
estando en plan gratis, y **pagar una cuenta de cobro** desde Configuración › Suscripción.

**Está apagado hasta que se carguen las cuatro variables.** Si falta una, todo queda como antes:
un precio, sólo transferencia, y la página pública sigue diciendo que no se usa pasarela.

### Lo que necesitas antes

1. La cuenta de Wompi a tu nombre, creada y aprobada por Wompi (eso lo haces tú en
   wompi.com; RECABRA no la crea).
2. En el panel de comercios de Wompi (comercios.wompi.co), en la parte de desarrolladores
   («Secretos para integración técnica», según la documentación de Wompi), tres datos. Hay unos de **pruebas** (empiezan con `pub_test_`, `test_…`) y unos
   de **producción** (`pub_prod_`, `prod_…`). Empieza por los de pruebas.
   - la **llave pública** (`pub_test_…` / `pub_prod_…`),
   - el **secreto de integridad**,
   - el **secreto de eventos**.
   La **llave privada no hace falta**: RECABRA no la usa. No la cargues.
3. Las llaves y los secretos **nunca** se mandan por chat ni por correo, ni van en el repositorio:
   se copian directo del panel de Wompi al de Render.

### Encenderlo (Render → el servicio → Environment)

| Variable | Valor |
|---|---|
| `WOMPI_PUBLIC_KEY` | La llave pública. Con `pub_test_` es el ambiente de pruebas; con `pub_prod_`, el real. |
| `WOMPI_INTEGRITY_SECRET` | El secreto de integridad (firma el pago que se manda a Wompi). |
| `WOMPI_EVENTS_SECRET` | El secreto de eventos (con él RECABRA comprueba que el aviso de pago viene de Wompi). |
| `PLAN_PRECIO_EN_LINEA_COP` | `507000`. El precio por sede al mes pagando en línea. `PLAN_PRECIO_COP` sigue siendo el de transferencia (`490000`) y no puede ser mayor que éste. |
| `WOMPI_PRUEBAS_PARA` | **Sólo mientras pruebas con las llaves de prueba**: el código de tu supermercado de prueba (o varios, separados por coma). Con llaves `pub_test_` el pago en línea existe SÓLO para esos supermercados; para todos los demás es como apagado, y sin esta variable no lo ve nadie. Es el candado: la tarjeta de prueba de Wompi se aprueba sola, y sin él cualquiera activaría su plan sin pagar. Con las llaves de producción no tiene efecto; bórrala al pasar a ellas. |

Guarda y deja que Render **reconstruya** (la página pública lee la llave pública y el precio en
línea al construirse; los dos secretos, no: sólo el servidor). **La página pública muestra los dos
precios sólo con la llave de producción** (`pub_prod_`): con las de prueba sigue como hoy. El 20 % por 6 sedes o más y el
«con más de 10 sedes se cotiza» salen de las variables de siempre (`PLAN_DESCUENTO_*`,
`PLAN_COTIZAR_MAS_DE_SEDES`) y valen igual para los dos precios.

### La dirección de eventos (en el panel de Wompi)

En el panel de comercios de Wompi, la **URL de eventos**. Wompi pide **una por ambiente** (pruebas
y producción); el menú exacto no lo dice su documentación, búscalo en la parte de desarrolladores:

```
https://<tu dirección>/api/pagos/wompi/eventos
```

Hoy: `https://retail-espacios.onrender.com/api/pagos/wompi/eventos` (cuando tengas dominio propio,
cámbiala por la del dominio). Es la que avisa que un pago se aprobó: **sin ella el plan no se
activa solo** —el dinero entra, pero RECABRA no se entera—.

### Probarlo con las llaves de pruebas

1. Funda un supermercado de prueba (o usa uno gratis tuyo) y anota su código.
2. Carga las cuatro variables con las llaves **de pruebas** (`pub_test_…`) **y**
   `WOMPI_PRUEBAS_PARA=<el código de tu supermercado de prueba>`, y registra la URL de eventos en
   el ambiente de pruebas de Wompi. Ningún otro supermercado ve nada distinto, y la página pública
   tampoco cambia.
3. Entra como dueño de ese supermercado de prueba y abre «Activar el plan». Deben verse las dos
   tarjetas: «Pagar en línea» y «Pagar por transferencia».
4. Toca **«Pagar en línea»**. Wompi muestra su página de pago en modo de pruebas. Usa los datos de
   prueba de Wompi: la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y cualquier CVC de 3
   números) se **aprueba**; la `4111 1111 1111 1111` se **rechaza**. En PSE de pruebas eliges el
   banco que aprueba o el que rechaza.
5. Al volver, RECABRA dice «Estamos confirmando tu pago» y, apenas llega el aviso de Wompi,
   «Pago confirmado». El plan queda activo.
6. En la consola, **Lo operativo › Cobros**, arriba aparece «Pagos en línea (Wompi)» con el pago y
   lo que te toca (abajo).
7. Cuando todo funcione, cambia las tres de Wompi por las **de producción**, **borra
   `WOMPI_PRUEBAS_PARA`** y registra la URL de eventos en el ambiente de producción de Wompi. Ahí
   lo ven todos los dueños y la página pública muestra los dos precios. Un pago de pruebas nunca se
   aplica en producción ni al revés: RECABRA compara el ambiente del aviso con el de la llave. Y
   un pago de pruebas de un supermercado que no está en la lista no se aplica: queda para ti.

### Lo que te toca después de cada pago en línea

- **Una activación**: el plan queda activo solo y RECABRA te escribe («RECABRA · pago en línea:
  algo por hacer»). Te queda **emitir la cuenta de cobro de ese pago** (por fuera de RECABRA, como
  siempre) y registrarla: Consola › Cobros › Pagos en línea › «Registrar su cuenta de cobro», con
  el número. Queda registrada por el monto pagado y **ya pagada** con ese pago. Si el supermercado
  no tenía suscripción, RECABRA le creó una manual por el precio de lista y las sedes que pagó:
  revísala.
- **Una cuenta de cobro**: queda pagada sola y, si con eso queda al día, la cuenta sale de gracia o
  de sólo lectura. **Una cuenta suspendida no se levanta sola**: te llega el aviso y decides tú.
- **Algo raro** (un monto que no coincide, un pago de un plan que ya estaba activo, un supermercado
  borrado): no se aplica nada, te llega el aviso y aparece en la lista. Lo resuelves por fuera
  (por ejemplo, una devolución desde el panel de Wompi) y tocas «Resuelto».

### El descuento por transferencia en las cuentas de cobro

Desde que el pago en línea está encendido, al registrar una cuenta de cobro la consola propone el
total por el precio de lista y un renglón **«Descuento por transferencia»** (la diferencia entre los
dos precios por las sedes; por ejemplo, total $ 507.000 y descuento $ 17.000). Los dos se pueden
cambiar. Un supermercado con un precio pactado propio no lleva descuento (la consola propone 0).
Al registrar el pago **por transferencia** que salda la cuenta, el descuento se aplica solo y queda
pagada con $ 490.000. Un abono no lleva descuento; el pago que la cierre, sí.

Una cuenta de cobro **con retenciones** no se ofrece en línea (un pago con tarjeta no trae el
certificado ni el detalle de lo retenido): esa se paga por transferencia.

### Apagarlo

Borra (o deja vacía) **una** de las cuatro variables —lo más simple, `WOMPI_PUBLIC_KEY`— y deja
que Render reconstruya. Todo vuelve a ser como antes: un precio, sólo transferencia, y la dirección
de eventos contesta «no existe». Los pagos que ya entraron quedan registrados.

### Antes de encenderlo en producción

- Los textos legales: la política de datos nombra a Wompi desde la versión 2026-11-v5 (2026-11-27).
  Los términos siguen en borrador y todavía dicen «no se usa pasarela»: se corrigen al publicarlos.
- Si el precio lleva IVA, lo ves con tu contador (el pago en línea cobra el valor tal cual).


## 19. El chat de servicio al cliente (2026-11-25)

El dueño de cada supermercado puede escribirle a RECABRA desde la app —el botón **«Ayuda»**, abajo
a la derecha— y adjuntar **un archivo por mensaje: PDF o imagen (JPG, PNG o WEBP), hasta 5 MB**.
Sirve sobre todo para mandar el comprobante de una transferencia. Tú lo lees y respondes desde la
consola, en **Mensajes**.

**Está apagado.** Mientras `CHAT_DE_SERVICIO` no esté encendida, la app y la consola son
exactamente las de antes: no aparece «Ayuda», ni «Enviar el comprobante por el chat», ni
«Mensajes», y las direcciones del chat contestan «no existe».

### Quién lo usa

- **Sólo el dueño** del supermercado (la persona con el rol «Dueño» en Equipo). Un administrador o
  un trabajador no ve «Ayuda» ni puede usar el chat.
- Con la cuenta en **sólo lectura** o **suspendida**, el dueño puede escribir y adjuntar igual: la
  pantalla de bloqueo también muestra «Ayuda».
- En **Cuenta y suscripción › Cómo pagar**, el botón **«Enviar el comprobante por el chat»** abre el
  chat con el mensaje ya asociado a la cuenta de cobro pendiente: el número (por ejemplo
  `CC-0001`) se ve en el mensaje.
- El chat no es en tiempo real: el panel abierto se actualiza solo cada 15 segundos, y el botón
  «Ayuda» muestra un punto cuando respondiste y el dueño no lo ha leído.

### Encenderlo y apagarlo (Render → el servicio → Environment)

| Variable | Valor |
|---|---|
| `CHAT_DE_SERVICIO` | `1` lo enciende (también valen `true`, `si`, `sí`, `on`). Vacía, borrada o cualquier otro valor: apagado. |

Guarda; Render reinicia el servicio (no hace falta reconstruir). **La política de datos lo dice desde la versión
2026-11-v6 (2026-11-30)**, punto 2.8: qué se guarda del chat y de los adjuntos, quién lo ve y por
cuánto tiempo. Ya se puede encender. Apagarlo no borra nada: los mensajes
quedan guardados y vuelven a verse al encenderlo.

### Cómo se usa la bandeja (Consola › Mensajes)

1. En la consola, a la izquierda, arriba de «En esta pieza»: **Bandeja › Mensajes**, con cuántas
   conversaciones tienen algo **sin leer**.
2. A la izquierda de la bandeja, los supermercados que escribieron, el más reciente arriba. El
   **punto** azul quiere decir que hay mensajes sin leer.
3. Al abrir uno ves arriba una franja con lo que la consola ya sabe de ese cliente: su **plan**, su
   **estado de cuenta** y la **cuenta de cobro pendiente** (número, vencimiento y cuánto falta).
4. En un mensaje con adjunto: **«Ver»** abre el archivo (se puede descargar desde ahí).
   **«Registrar el pago»** abre el mismo formulario de siempre de la cartera de cobros para esa
   cuenta de cobro (la que el dueño asoció al mensaje o, si no asoció ninguna, la pendiente): llenas
   la referencia y el valor como siempre. No es un camino nuevo: queda igual que si lo hubieras
   registrado desde Lo operativo › Cobros.
5. **Responder**: escribe y toca «Enviar»; puedes adjuntar un PDF o una imagen. Al dueño nunca le
   llega quién de RECABRA respondió: ve «RECABRA».
6. **«Marcar resuelto»** cuando no queda nada por hacer. Si el supermercado vuelve a escribir, la
   conversación se reabre sola.

### Los correos

- Cuando un supermercado escribe, te llega **«RECABRA · mensaje nuevo de un supermercado»** (a los
  correos de `OPERADOR_EMAILS`), como los avisos de activación.
- Cuando respondes, al dueño le llega **«RECABRA te respondió»** con el enlace a la app.
- Como mucho **un correo cada 30 minutos por conversación** en cada sentido, para no llenar los
  buzones. Los correos **no llevan** el texto del mensaje ni el adjunto: sólo avisan. Salen por la
  cola de correos de siempre (§7: si no salen, se reintentan).

### Lo que conviene saber

- **Lo que lees queda anotado.** Abrir la conversación de un supermercado (o un adjunto suyo),
  responder y marcarla resuelta deja una línea en la bitácora de la consola, como las demás
  consultas sobre un cliente, y el dueño la ve en su reporte de transparencia («Leyó la conversación
  de tu supermercado con RECABRA»). Si la tienes abierta, se anota una vez cada 10 minutos.
- **Freno**: un supermercado puede mandar hasta 30 mensajes y 10 adjuntos por hora; pasado eso, la
  app le pide esperar un rato.
- **Los adjuntos se guardan en la base** (no en el disco de Render, que se borra), y se revisan por
  su contenido: un archivo que no es de verdad un PDF o una imagen no entra, aunque se llame
  `.pdf`. Cuentan en el tamaño de la base (§15).
- **Al borrar un supermercado** (desde la consola, o una cuenta gratis sin uso, §15) se borran su conversación, sus mensajes y
  sus adjuntos: son datos personales y, por los comprobantes, bancarios. Quien funde de nuevo el
  mismo código empieza con el chat vacío.
- **Nunca** pidas por el chat claves, contraseñas ni números de tarjeta.

## 20. La API de integración con el ERP del supermercado (2026-11-26)

RECABRA **no se conecta** al ERP del supermercado (Siesa, SAP, el que sea): le **ofrece una API** y
el ERP la llama. Con ella el ERP manda su catálogo de productos y las ventas de cada proveedor, y
recoge lo que hay que cobrarle a cada proveedor y contesta si lo registró. La guía para la persona de
sistemas del supermercado es [`docs/integracion/api.md`](integracion/api.md), con la colección de
Postman al lado.

**Está apagada.** Mientras `INTEGRACION_ERP` no esté encendida, la app es exactamente la de antes y
las direcciones de la API contestan «no existe».

### Encenderla y apagarla (Render → el servicio → Environment)

| Variable | Valor |
|---|---|
| `INTEGRACION_ERP` | `1` la enciende (también valen `true`, `si`, `sí`, `on`). Vacía, borrada o cualquier otro valor: apagada. |

Guarda; Render reinicia el servicio. **La política de datos lo dice desde la versión
2026-11-v6 (2026-11-30)**, puntos 2.9, 5.2 y 10 (el NIT de proveedores que son personas naturales,
los datos que llegan del ERP, las llaves): ya se puede encender. Los términos (uso de la API,
custodia de la llave) siguen en borrador. Apagarla
no borra nada: las llaves, los productos, las ventas y las respuestas de los cobros quedan guardados
y vuelven a usarse al encenderla. Se enciende para todos los supermercados a la vez; **es del plan
pago** (2026-11-26, decisión del dueño: va incluida, sin costo aparte): en plan gratis la tarjeta se
ve y lleva a «Activar el plan». Encendida, «Planes y precio», «Activar el plan» y las páginas
públicas la nombran entre lo del plan pago (las páginas públicas, desde el siguiente build: la misma
variable entra al build del Dockerfile); apagada, no la nombra nadie.

### Ayudar a un supermercado a conectarse

1. El **dueño** entra a **Ajustes › Cuenta**, tarjeta **«Integraciones»**, escribe un nombre
   («Pruebas en Postman») y toca **«Generar una llave»**. La llave se muestra **una sola vez**: que
   la copie ahí mismo. Nadie en RECABRA puede verla después (sólo se guarda una huella).
2. Que baje la colección con **«Descargar la colección de Postman»** y se la pase, con la llave y la
   dirección de la API que muestra la tarjeta, a quien administra su ERP. La llave, por un canal
   seguro (nunca por el chat de servicio ni por correo abierto).
3. Que su persona de sistemas siga «La primera prueba, en orden» de `api.md`: estado, sedes,
   proveedores, productos, ventas, cobros.
4. **El NIT de cada proveedor** lo pone el supermercado en **Ajustes › Comercial › «Proveedores y su
   NIT»**. Sin NIT, sus ventas no se cruzan y sus cobros no se le ofrecen al ERP (la columna de
   Contratos dice «Falta el NIT del proveedor» y lleva ahí).
5. Para ver que anda: la tarjeta pasa a **«Conectado»** con el último pedido y lo recibido; en un
   planograma, «Producto o grupo» busca en el catálogo; en Pendientes, el corte de un contrato por %
   de las ventas sale «Según tu ERP»; en Indicadores › Contratos, la columna «Cobro en tu ERP».

Errores frecuentes: `401` (la llave está mal copiada o la revocaron), `402` (la cuenta del
supermercado está en sólo lectura o suspendida: lee, pero no escribe; o está en **plan gratis**: la
integración es del plan pago y la API contesta 402 con `X-Plan: gratis` salvo `GET /estado`, que
dice `"plan": "gratis"`), `422` con «La sede … no
existe» (usar los códigos de `GET /sedes`), `429` (más de 120 pedidos por minuto con la misma llave).

### Revocar una llave

El dueño, en la misma tarjeta: **«Revocar»** al lado de la llave (pide confirmación). Desde ese
momento la llave da `401`. Se recomienda revocar la de las pruebas cuando el ERP ya tenga la suya, y
revocar de inmediato una llave que se haya filtrado. Cada supermercado tiene a lo sumo 5 llaves
vivas. Generar y revocar quedan en la bitácora del supermercado.

Si el dueño no puede entrar y hay que cortar una llave ya (filtrada, por ejemplo): **apagar
`INTEGRACION_ERP`** corta todas las llaves de todos los supermercados a la vez; archivar el
supermercado corta las suyas. Al **borrar** un supermercado se borran sus llaves, y quien funde el
mismo código no hereda ninguna.

### Lo que hay que saber

- **Nada se carga solo.** Las ventas del ERP sólo PROPONEN el corte; lo guarda una persona.
- **El valor de un cobro** es lo que la app ya cuenta como ingreso de ese contrato en ese mes (el
  canon del mes) o, en un contrato por % de las ventas, el corte ya cargado. Si un cobro ya
  registrado cambia de valor (alguien corrigió el contrato), el ERP lo ve marcado «revisar» y la
  columna dice «el valor cambió: revísalo»: nunca se cambia en silencio.
- **Un cobro rechazado** se vuelve a ofrecer desde Indicadores › Contratos («Volver a ofrecer»),
  después de corregir lo que dijo el ERP (por ejemplo, crear el proveedor allá).
- Lo que escribe el ERP queda en la bitácora del supermercado como «Integración · <nombre de la
  llave>».


## 21. El cobro por sede (2026-11-27)

**Encender.** La política publicada dice que RECABRA cuenta las sedes en uso para cobrar desde la
versión 2026-11-v6 (2026-11-30, punto 5.3 a bis): en Render → *Environment*, `COBRO_POR_SEDE=1` (también
`true`, `si`, `on`). Hace falta el precio por sede (`PLAN_PRECIO_COP`, `PLAN_PRECIO_UNIDAD=sede_mes`;
para el en línea, las variables de §18). Apagar: borrar la variable; lo pagado queda guardado.

**Quién queda en la regla.** Se decide la primera vez que se mira a cada cliente: los que nacieron
en la app (con fila de plan) y no tienen una suscripción de precio acordado. Galerías, los de antes
y los de precio acordado siguen como hoy. Se ve y se cambia en Consola › Cobros › «Sedes del plan»
del cliente → «Cobrarle por sede» / «Dejar de cobrarle por sede», con motivo.

**Cada mes.** El día 1 (al arrancar el servicio y cada 12 h) RECABRA cuenta las sedes en uso de cada
cliente con la regla y deja la **cuenta propuesta** (la línea «Cobro por sede: N cuenta(s)
propuesta(s)» del log). En Cobros, los clientes con algo pendiente dicen «Sedes del plan · por
hacer». La operadora:
1. abre «Sedes del plan» (queda en el reporte de transparencia del cliente), revisa el detalle por
   sede y el total (con el 20 % si hay 6 o más en uso; con más de 10, se cotiza);
2. emite la cuenta de cobro FUERA de RECABRA por ese total y la registra con «Registrar la cuenta
   emitida» (número y vencimiento): queda en Cobros con su descuento por transferencia;
3. si la cuenta sale en $ 0 no hay nada que emitir. «Contar ahora» la arma si todavía no salió.
Si el conteo falla (la base del cliente no se lee), **el cliente sigue guardando** con las sedes
del mes anterior: nada se le corta. Se reintenta en cada vuelta; desde el día 2 la fila del cliente
en Cobros dice «No se pudo contar las sedes de <mes>: siguen valiendo las de <mes anterior>» con el
error resumido, el botón dice «Sedes del plan · sin contar», y llega UN correo por cliente y mes
(«no se pudo contar las sedes de un supermercado»). Qué hacer: revisar la base de ese cliente
(log del servicio, «Salud»), y cuando vuelva, «Contar ahora» o esperar la vuelta siguiente; el mes
queda con lo que esté en uso ese día.

**Agregar una sede.** En línea queda sola; en «Pagos en línea» aparece «por hacer»: emitir afuera la
cuenta de cobro de ese pago y anotar su número (no va a Cobros: un mes se cobra una vez allá). Por
transferencia llega un correo («piden agregar una sede al plan»): al ver el pago, «Agregar» en la
fila de la sede, con la referencia y el monto. «Pedir cotización»: escribirle con el valor y
agregarla a mano.

**Si un cliente reclama.** «Pagué y no puedo guardar»: mirar «Sedes del plan» (¿la sede está en el
plan del mes? ¿el pago en línea quedó `monto_distinto` o `sede_ya_estaba`?) y, si corresponde,
«Agregar» a mano con la referencia. «Me cobraron una sede que no uso»: el detalle de la propuesta
dice qué tenía en uso el día del conteo (un planograma publicado cuenta, y hoy no se puede retirar
desde la app). Lo pagado de un mes no se devuelve; un error de la cuenta se corrige anulándola en
Cobros y descartando la propuesta (sus sedes salen del plan) antes de volver a contar.


## 22. El conector Siesa (2026-11-30)

Para los supermercados que usan **Siesa Enterprise** con **Siesa Hub**. Siesa no llama sola a otras
APIs, así que acá es al revés que en el §20: **RECABRA lee de Siesa** con las credenciales que el
dueño escribe en Ajustes › Cuenta › Integraciones (camino «Siesa»). Lee de noche los productos y las
ventas del día anterior por sede y los deja donde ya los usa la integración: el buscador de
productos del planograma y el corte propuesto de los contratos por % de las ventas. **Sólo lee**:
no existe código que escriba en Siesa (registrar los cobros allá «todavía no está disponible»).
La guía para el supermercado es [`docs/integracion/conectar-siesa.md`](integracion/conectar-siesa.md).

**Está apagado.** Mientras `CONECTOR_SIESA` no esté encendido la pantalla es la de antes, sus
direcciones contestan «no existe» y la vuelta de la noche no lee nada (aunque haya una conexión
guardada: se queda guardada y vuelve a usarse al encenderlo).

**El texto legal ya está:** la política de datos dice qué lee RECABRA de Siesa, para qué, y cómo
guarda las credenciales desde la **versión 2026-12-v7 (2026-12-01)**, puntos 2.10, 5.2, 6, 9.1 y 10.
Los términos del servicio siguen en borrador (lo de Siesa que les toca está en la propuesta que
recibió el dueño: quién responde por el usuario de Siesa Hub y por el costo de las lecturas).

### Encenderlo (Render → el servicio → Environment)

| Variable | Valor |
|---|---|
| `CONECTOR_SIESA` | `1` lo enciende (también `true`, `si`, `sí`, `on`). Necesita además `INTEGRACION_ERP` encendida: vive detrás de ella y es del plan pago, como ella. |
| `LLAVE_DE_CREDENCIALES` | La llave con que se cifran las credenciales de Siesa de cada supermercado. Una llave Fernet o cualquier texto de 32 caracteres o más, al azar (por ejemplo `python -c "import secrets; print(secrets.token_urlsafe(48))"`). **Sin ella, «Conectar» se rechaza** («falta la llave de cifrado del servidor: las credenciales no se guardaron»): nunca se guardan en claro. **No la cambies** con supermercados conectados: lo guardado con la anterior ya no se lee y cada dueño tendría que volver a escribir sus credenciales («Cambiar credenciales»). Guárdala también fuera de Render (en el gestor de contraseñas de la operación). |
| `SIESA_URL_PRUEBAS` | La dirección de Siesa Hub del ambiente de pruebas. Vacía: `https://apiqa.siesacloud.com`. |
| `SIESA_URL_PRODUCCION` | La de producción. **Sin valor por defecto**: mientras esté vacía, elegir «Producción» dice que todavía no está disponible. Cárgala cuando Siesa confirme cuál es. |

Las dos direcciones tienen que empezar por `https://`: una que no lo haga cuenta como si no estuviera
cargada (las credenciales no viajan sin cifrar). RECABRA tampoco sigue una redirección de Siesa: las
credenciales sólo van a la dirección que está en estas variables.

Las direcciones son del servidor: el supermercado no las escribe. Guarda; Render reinicia.

### Ayudar a un supermercado a conectarse

1. Que su persona de Siesa cree en **Siesa Hub › Administración › Usuarios** un usuario sólo para
   RECABRA, pulse **«Token»** (ahí salen la ConniKey y la ConniToken) y en **Administración ›
   Permisos servicios** le dé permiso de **lectura** a las seis consultas de la lista (la pantalla
   las muestra): `API_v2_CentrosOperacion`, `API_v2_Terceros`, `API_v2_Items`,
   `enterprise_mc_items_extensiones_v1`, `enterprise_c_acum_compras_v1` y
   `enterprise_vts_acum_ventas_fecha_v1`. Ningún conector.
2. El **dueño** (sólo él) escribe en Ajustes › Cuenta › Integraciones › «Siesa» el Id de la
   compañía (el NIT, sin dígito de verificación), el client_id, la ConniKey, la ConniToken y el
   ambiente (empezar por **Pruebas**), y pulsa **«Probar la conexión»**: prueba cada consulta y dice
   cuál falla. Con todo bien, **«Conectar»** (vuelve a probar y sólo guarda si todo contesta). La
   primera lectura empieza sola y trae las ventas desde el inicio del corte pendiente más antiguo.
3. El dueño o el administrador **emparejan cada sede con su centro de operación** en Ajustes › Sede y
   plano › Sedes (un centro no sirve a dos sedes). Una sede sin emparejar no lee ventas: sus cortes
   se cargan a mano. Después, «Leer ahora».
4. Que revisen **Ajustes › Comercial › Productos compartidos** (comprados a más de un proveedor en 12
   meses): quedan fuera de todo contrato por % hasta que alguien decida «Cuenta para…» o «No
   cuenta». Y el **NIT** de cada proveedor con contrato por % («Proveedores y su NIT»).
5. Si el supermercado venía usando la API con llaves (§20), conectar Siesa pide revocarlas: **un solo
   camino por supermercado**. Lo que ya llegó por la API no se borra.

### Qué hacer ante cada error de Siesa

La pantalla lo dice con palabras de persona; el detalle técnico (HTTP, código y mensaje de Siesa,
nunca las credenciales) queda en el log del servicio, en líneas `recabra.siesa`.

| Lo que dice la pantalla | Qué es | Qué hacer |
|---|---|---|
| «Siesa no pudo abrir su base de datos.» | HTTP 500, `codigo 10`, «Excepción» con un detalle de SQL Server: la base del ERP de ese cliente no contesta. | No es de RECABRA ni de las credenciales. Esperar; si sigue al otro día, que el supermercado le escriba a su asesor de Siesa. RECABRA sigue con lo último que leyó. |
| «El usuario de Siesa no tiene permiso para la consulta de …» | HTTP 401 en ESA consulta (las demás sí contestan). | Que den el permiso de esa consulta en Permisos servicios y vuelvan a probar. Si es la de **compras**, el corte NO se propone hasta arreglarlo (la pantalla lo dice). |
| «Siesa no aceptó las credenciales.» | 401 en todas: credenciales malas, ambiente equivocado o un usuario sin ningún permiso. | Revisar los cuatro datos (sin espacios) y el ambiente; volver a sacar el Token si hace falta. |
| «Siesa dice que … no existe o está inhabilitada.» | HTTP 400 «La consulta no existe o está inhabilitada». | Que su asesor de Siesa la habilite para la compañía. |
| «Siesa no entendió el pedido de …» | HTTP 400 «verifique los filtros». | Es de nuestro lado: mirar en el log la consulta y los `parametros`, y avisar a desarrollo. |
| «Siesa no contestó a tiempo.» / «No se pudo llegar a Siesa.» / «Siesa no está disponible en este momento.» | Tiempo de espera (40 s por pedido), red o un 502/503 de Siesa Hub. | Esperar a la próxima vuelta o «Leer ahora». Si es de todos los clientes, revisar la salida a internet del servicio. |
| «RECABRA no puede leer las credenciales guardadas.» | Cambió `LLAVE_DE_CREDENCIALES`. | Volver a poner la llave anterior, o que el dueño use «Cambiar credenciales». |

### Lo que hay que saber

- **Cuándo lee:** en la vuelta de mantenimiento, una vez por día (de Colombia) por supermercado
  conectado y en plan pago, incremental (productos por fecha de actualización; ventas que falten y
  repaso de los últimos 3 días), con tope de 240 s y 600 páginas por vuelta. Lo que no alcanza queda
  «a medias» y sigue en la próxima vuelta o con «Leer ahora» (dueño o administrador; no bloquea la
  pantalla). Nunca corren dos lecturas del mismo supermercado a la vez. Línea del log: «Siesa
  (<código>): vuelta de la noche: …».
- **Consumo de Siesa Hub:** cada página es un pedido; Siesa Hub cuenta «peticiones por servicio» y
  podría cobrarlas al supermercado (por confirmar con Siesa).
- **Desconectar** (sólo el dueño) borra las credenciales; lo leído se queda en la base del
  supermercado y deja de usarse. **Borrar el supermercado** borra la conexión.
- Constancia en la bitácora del supermercado: `siesa.conectado`, `siesa.credenciales`,
  `siesa.desconectado`, `siesa.sede`, `siesa.compartido`, `siesa.leer_ahora`.
