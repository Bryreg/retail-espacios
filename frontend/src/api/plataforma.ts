import client from "./client";

// ─── Panel del operador de plataforma (Fase 2 clientes) ─────────────────────
//
// Shapes fijados por el contrato vinculante de la Fase 2
// (features/clientes/outputs/equipo-fase-2.md §2.2 B/C/D). Sólo datos del
// registro — nunca dinero ni datos de negocio de un cliente. La única plata
// del registro es la que la plataforma le COBRA a cada cliente (C1, «Cobros»,
// más abajo): la ve la operadora y nadie más.

/** ¿Esta cuenta es operador de plataforma? El legado (token sin email)
 *  siempre da `false` — no hace falta filtrarlo antes de preguntar, el
 *  backend ya lo resuelve así. */
export const soyOperador = (): Promise<boolean> =>
  client.get<{ operador: boolean }>("/plataforma/soy").then((r) => r.data.operador);

export type EstadoCuenta = "activo" | "gracia" | "solo_lectura" | "suspendido";

export const ESTADOS_CUENTA: EstadoCuenta[] = ["activo", "gracia", "solo_lectura", "suspendido"];

export interface ClientePlataforma {
  slug: string;
  nombre: string;
  /** `false` = archivado: nadie entra, no sale en el ingreso ni en el
   *  análisis de la consola, y los datos siguen intactos. */
  activo: boolean;
  /** El cliente de la instalación original: se archiva, pero nunca se borra,
   *  no baja a gratis y queda fuera de la cobranza automática. Nació en la
   *  base del registro; mudado a su base propia, lo sigue siendo. */
  base_principal: boolean;
  /** Sus datos viven en la base del registro: la consola ofrece mudarlo a una
   *  base propia. Mudado, sigue siendo el de siempre (`base_principal`). */
  en_base_principal?: boolean;
  estado: EstadoCuenta;
  motivo: string | null;
  cambiado_en: string | null;
  cambiado_por: string | null;
  /** El día del alta (`YYYY-MM-DD`), o `null` si no se sabe. */
  alta: string | null;
  /** El último día que entró alguien con acceso (sin decir quién), o `null`
   *  si nadie entró nunca. Sale del registro: no abre la base del cliente. */
  ultimo_ingreso: string | null;
  /** Días desde ese ingreso —o desde el alta, si nadie entró—. */
  dias_sin_ingreso: number | null;
  /** Activo y sin que nadie entre hace `INACTIVIDAD_DIAS` (15) o más. */
  sin_uso: boolean;
  /** Si se le avisó por correo que la cuenta se archiva por falta de uso,
   *  desde qué día (`YYYY-MM-DD`). Sólo con `ELIMINAR_INACTIVAS` prendido: ese día la cuenta se elimina. */
  archivar_desde: string | null;
}

/** Un alta que quedó en lista de espera por un tope (del día o de la
 *  conexión): no se creó su base. */
export interface AltaEnEspera {
  email: string;
  nombre: string;
  slug: string;
  creado_en: string;
}

/** Lo operativo de la plataforma (`GET /plataforma/salud`): cuánto de su
 *  capacidad está usando el servicio y quién espera para entrar. */
export interface SaludPlataforma {
  clientes_degradados: string[];
  correos_pendientes: number | null;
  motores: { abiertos: number; tope_motores: number; conexiones: number; tope_conexiones: number };
  altas_en_espera: AltaEnEspera[];
}

export const getSaludPlataforma = (): Promise<SaludPlataforma> =>
  client.get<SaludPlataforma>("/plataforma/salud").then((r) => r.data);

/** Todos los clientes del registro con su estado — 403 si quien pregunta no
 *  es operador. **Nunca se guarda en localStorage**: es la lista completa de
 *  clientes de la plataforma, y persistirla filtraría eso entre sesiones de
 *  la misma máquina (ver guardrail en el mismo espíritu que `referenceRates`
 *  en `store/fixtureStore.ts`). Vive sólo en el estado del componente que la
 *  pide, tan fresca como la última vez que se abrió el panel. */
export const getClientesPlataforma = (): Promise<ClientePlataforma[]> =>
  client
    .get<{ clientes: ClientePlataforma[] }>("/plataforma/clientes")
    .then((r) => r.data.clientes);

export interface CambiarEstadoPayload {
  estado: EstadoCuenta;
  motivo: string;
}

/** La fila actualizada — sin `nombre` ni `activo`: quien llama ya los tiene
 *  y los conserva al mezclar la respuesta en su copia local. */
export interface EstadoClienteActualizado {
  slug: string;
  estado: EstadoCuenta;
  motivo: string;
  cambiado_en: string;
  cambiado_por: string;
}

export const patchEstadoCliente = (
  slug: string,
  payload: CambiarEstadoPayload
): Promise<EstadoClienteActualizado> =>
  client
    .patch<EstadoClienteActualizado>(`/plataforma/clientes/${encodeURIComponent(slug)}`, payload)
    .then((r) => r.data);

// ─── El ciclo de vida de un cliente (2026-09-23) ────────────────────────────
//
// Renombrar cambia sólo el nombre visible (el código queda: va adentro de
// cada token). Archivar se deshace; borrar no, y el backend sólo lo acepta
// sobre un cliente ya archivado, que no sea el de la base principal, y con el
// código escrito a mano en `confirmacion`.

export interface ClienteDeConsola {
  slug: string;
  nombre: string;
  activo: boolean;
}

const rutaCliente = (slug: string) => `/plataforma/clientes/${encodeURIComponent(slug)}`;

export const renombrarCliente = (slug: string, nombre: string): Promise<ClienteDeConsola> =>
  client.put<ClienteDeConsola>(`${rutaCliente(slug)}/nombre`, { nombre }).then((r) => r.data);

export const archivarCliente = (slug: string, motivo: string): Promise<ClienteDeConsola> =>
  client.post<ClienteDeConsola>(`${rutaCliente(slug)}/archivar`, { motivo }).then((r) => r.data);

export const reactivarCliente = (slug: string, motivo: string): Promise<ClienteDeConsola> =>
  client.post<ClienteDeConsola>(`${rutaCliente(slug)}/reactivar`, { motivo }).then((r) => r.data);

export const borrarCliente = (slug: string, confirmacion: string): Promise<{ ok: boolean; slug: string }> =>
  client
    .post<{ ok: boolean; slug: string }>(`${rutaCliente(slug)}/borrar`, { confirmacion })
    .then((r) => r.data);

/** Muda al cliente de la base principal a una base propia. No borra nada. */
export const mudarClienteABasePropia = (
  slug: string, confirmacion: string,
): Promise<{ ok: boolean; slug: string; base: string; filas: Record<string, number> }> =>
  client
    .post<{ ok: boolean; slug: string; base: string; filas: Record<string, number> }>(
      `${rutaCliente(slug)}/mudar-a-base-propia`, { confirmacion }, { timeout: 600_000 },
    )
    .then((r) => r.data);

// ─── Cobros: lo que RECABRA le cobra a cada supermercado (C1, 2026-10-13) ───
//
// La única plata de este módulo que es de la PLATAFORMA y no de un cliente: la
// suscripción pactada, las cuentas de cobro que la operadora registra (número
// y CUFE si es electrónica: RECABRA no emite nada ante la DIAN) y los pagos
// que vio entrar en el banco, con lo que el supermercado retuvo. Todo vive en
// el registro y sólo lo pide la operadora. Sin pasarela: la landing sigue
// diciendo la verdad.
//
// Un cliente sin suscripción es EXENTO (Galerías): sin deuda y sin facturas.
// Nada de acá corta el servicio; lo único que hace el backend solo es LEVANTAR
// el estado de cuenta si la operadora lo pide al registrar el pago.
// Plata en pesos enteros; fechas `"YYYY-MM-DD"` de Colombia.

export type ModoCobro = "manual" | "automatico";
export type UnidadCobro = "supermercado_mes" | "sede_mes";
export type EstadoFactura = "borrador" | "emitida" | "pagada" | "anulada";
export type MedioPago = "transferencia" | "otro";

export interface SuscripcionCobro {
  id: number;
  modo: ModoCobro;
  /** Lo pactado por unidad y por mes. */
  valor_cop: number;
  unidad: UnidadCobro;
  cantidad: number;
  periodicidad_meses: number;
  plazo_pago_dias: number;
  /** Días después del vencimiento en que corresponde sólo lectura. */
  dia_solo_lectura: number;
  prorroga_hasta: string | null;
  /** Referencia del contrato o de los términos aceptados: sin ella no hay
   *  modo automático. */
  contrato_ref: string | null;
  razon_social: string | null;
  nit: string | null;
  correo_facturacion: string | null;
  municipio: string | null;
  retefuente_pct: number;
  reteica_pct: number;
  /** En % del IVA. */
  reteiva_pct: number;
  actualizado_por: string;
  actualizado_en: string;
}

export interface PagoCobro {
  id: number;
  /** `en_linea`: lo registró el sistema con un pago confirmado por Wompi. */
  medio: MedioPago | "en_linea";
  valor_recibido_cop: number;
  /** El descuento por transferencia que aplicó este pago (2026-11-25). */
  descuento_cop: number;
  retefuente_cop: number;
  reteica_cop: number;
  reteiva_cop: number;
  certificado_recibido: boolean;
  /** La referencia del banco. No es única: una transferencia puede pagar
   *  varias cuentas de cobro. */
  ref_externa: string;
  estado: "aprobado" | "anulado";
  recibido_el: string;
  /** El correo de la operadora que lo registró. */
  registrado_por: string;
}

export interface FacturaCobro {
  id: number;
  numero: string | null;
  cufe: string | null;
  /** `"2026-11"` o `"2026-11..2027-01"`. */
  periodo: string;
  emitida_el: string | null;
  vence_el: string;
  subtotal_cop: number;
  iva_cop: number;
  total_cop: number;
  retenciones_estimadas_cop: number;
  neto_esperado_cop: number;
  /** El descuento por transferencia (2026-11-25); 0 en las de antes. */
  descuento_transferencia_cop: number;
  /** Lo que se paga hoy por transferencia: el saldo neto menos el descuento. */
  por_transferencia_cop: number;
  estado: EstadoFactura;
  en_disputa: boolean;
  motivo_disputa: string | null;
  motivo_anulacion: string | null;
  pagada_el: string | null;
  /** Lo recibido más lo retenido, de los pagos aprobados. */
  abonado_cop: number;
  /** Lo que falta. Sólo una emitida debe algo. */
  saldo_cop: number;
  /** Emitida e impaga con el vencimiento ATRÁS: el día que vence, todavía no. */
  vencida: boolean;
  dias_atraso: number | null;
  pagos: PagoCobro[];
}

export interface UltimoPagoCobro extends PagoCobro {
  factura_id: number;
  factura_numero: string | null;
}

export interface ClienteCartera {
  /** El cobro por sede (sólo con `COBRO_POR_SEDE` encendido). */
  cobro_por_sede?: CobroPorSedeEnCartera | null;
  slug: string;
  nombre: string;
  activo: boolean;
  base_principal: boolean;
  estado: EstadoCuenta;
  cambiado_por: string | null;
  /** Sin suscripción: fuera de la cobranza. No es «al día», es «fuera». */
  exento: boolean;
  suscripcion: SuscripcionCobro | null;
  /** El estado que le correspondería por sus facturas (nunca «suspendido»).
   *  `null` si es exento. Hoy sólo se muestra. */
  estado_correspondiente: EstadoCuenta | null;
  dias_atraso: number | null;
  saldo_pendiente_cop: number | null;
  /** La impaga que vence primero. */
  proxima_factura: FacturaCobro | null;
  ultimo_pago: UltimoPagoCobro | null;
  facturas: FacturaCobro[];
}

export interface CarteraCobros {
  hoy: string;
  /** El interruptor `COBRANZA_AUTOMATICA` (C2): prendido, la escalera aplica
   *  lo que «correspondería» a las suscripciones automáticas cada 12 horas;
   *  apagado, sólo lo ensaya. */
  cobranza_automatica: boolean;
  clientes: ClienteCartera[];
  /** El pago en línea con Wompi (2026-11-25): lo que llegó y lo que le toca
   *  a la operadora. */
  pagos_en_linea?: PagosEnLineaDeConsola;
  /** Los dos precios, con el pago en línea encendido; `null` apagado. */
  precios?: {
    en_linea_cop: number;
    valor_cop: number;
    unidad: UnidadCobro;
    descuento?: DescuentoPorSedes | null;
    cotizar_mas_de_sedes?: number | null;
    /** Con llaves de PRUEBA, los únicos clientes con pago en línea; `null`: todos. */
    solo_para?: string[] | null;
  } | null;
}

/** Con cuántas sedes baja el precio de todas, cuánto y a cuánto queda cada una. */
export interface DescuentoPorSedes {
  desde_sede: number;
  pct: number;
  valor_cop: number;
}

export interface PagoEnLineaDeConsola {
  id: number;
  referencia: string;
  cliente_slug: string;
  cliente_nombre: string | null;
  concepto: "activacion" | "cuenta_de_cobro";
  factura_id: number | null;
  sedes: number | null;
  monto_cop: number;
  estado: "pendiente" | "aprobado" | "rechazado" | "anulado" | "error" | "monto_distinto" | "no_aplicado";
  ambiente: "test" | "prod";
  transaccion_id: string | null;
  medio_wompi: string | null;
  resultado: string | null;
  pendiente_operadora: boolean;
  factura_registrada_id: number | null;
  atendido_por: string | null;
  atendido_en: string | null;
  creado_en: string | null;
  resuelto_en: string | null;
}

export interface PagosEnLineaDeConsola {
  encendido: boolean;
  ambiente: "test" | "prod" | null;
  precio_en_linea_cop: number | null;
  /** Con llaves de prueba, los clientes que lo ven (`WOMPI_PRUEBAS_PARA`). */
  pruebas_para?: string[] | null;
  pagos: PagoEnLineaDeConsola[];
}

/** La cuenta de cobro de una activación pagada en línea (emitida fuera de
 *  RECABRA): queda registrada por el monto pagado y pagada con ese pago. */
export const registrarCuentaDePagoEnLinea = (
  id: number, datos: { numero: string; periodo: string | null; cufe: string | null },
): Promise<PagoEnLineaDeConsola> =>
  client.post<PagoEnLineaDeConsola>(`/plataforma/pagos-en-linea/${id}/cuenta-de-cobro`, datos).then((r) => r.data);

/** Lo que había con ese pago se resolvió a mano (una devolución, un abono). */
export const marcarPagoEnLineaAtendido = (id: number): Promise<PagoEnLineaDeConsola> =>
  client.post<PagoEnLineaDeConsola>(`/plataforma/pagos-en-linea/${id}/atendido`).then((r) => r.data);

/** La cartera de cobros. **Nunca se guarda en localStorage**, igual que la
 *  lista de clientes: son datos de facturación de toda la plataforma. */
export const getCobros = (): Promise<CarteraCobros> =>
  client.get<CarteraCobros>("/plataforma/cobros").then((r) => r.data);

export interface SuscripcionPayload {
  modo: ModoCobro;
  valor_cop: number;
  unidad: UnidadCobro;
  cantidad: number;
  periodicidad_meses: number;
  plazo_pago_dias: number;
  dia_solo_lectura: number;
  prorroga_hasta: string | null;
  contrato_ref: string | null;
  razon_social: string | null;
  nit: string | null;
  correo_facturacion: string | null;
  municipio: string | null;
  retefuente_pct: number;
  reteica_pct: number;
  reteiva_pct: number;
}

export const guardarSuscripcion = (slug: string, payload: SuscripcionPayload): Promise<SuscripcionCobro> =>
  client.put<SuscripcionCobro>(`${rutaCliente(slug)}/suscripcion`, payload).then((r) => r.data);

export interface FacturaPayload {
  periodo: string;
  numero: string;
  cufe: string | null;
  emitida_el: string | null;
  vence_el: string | null;
  /** `null`: lo pactado por los meses del período. */
  subtotal_cop: number | null;
  iva_cop: number;
  /** El descuento por transferencia (2026-11-25). 0: nada cambia. */
  descuento_transferencia_cop?: number;
}

export const emitirFactura = (slug: string, payload: FacturaPayload): Promise<FacturaCobro> =>
  client.post<FacturaCobro>(`${rutaCliente(slug)}/facturas`, payload).then((r) => r.data);

export interface PagoPayload {
  medio: MedioPago;
  valor_recibido_cop: number;
  retefuente_cop: number;
  reteica_cop: number;
  reteiva_cop: number;
  certificado_recibido: boolean;
  ref_externa: string;
  recibido_el: string | null;
  /** Si con este pago queda al día, el estado de cuenta baja a lo que
   *  corresponde, firmado `sistema:cobranza`. Apagado, no se toca. */
  levantar_estado: boolean;
}

/** Lo que pasó con el estado de cuenta tras un pago con `levantar_estado`. Si
 *  no se movió, `razon` dice por qué (`no_mejora`, `exento`,
 *  `lo_puso_una_persona`…). Sin cliente (se borró), sólo vienen `movido` y
 *  `razon`. */
export interface EstadoTrasPago {
  movido: boolean;
  razon: string | null;
  estado?: EstadoCuenta;
  motivo?: string | null;
  cambiado_en?: string | null;
  cambiado_por?: string | null;
}

export interface PagoRegistrado {
  factura: FacturaCobro;
  pago: PagoCobro;
  /** `null` si no se pidió levantar el estado. */
  estado_cuenta: EstadoTrasPago | null;
}

const rutaFactura = (id: number) => `/plataforma/facturas/${encodeURIComponent(String(id))}`;

export const registrarPago = (facturaId: number, payload: PagoPayload): Promise<PagoRegistrado> =>
  client.post<PagoRegistrado>(`${rutaFactura(facturaId)}/pagos`, payload).then((r) => r.data);

export const anularFactura = (facturaId: number, motivo: string): Promise<FacturaCobro> =>
  client.post<FacturaCobro>(`${rutaFactura(facturaId)}/anular`, { motivo }).then((r) => r.data);

export const marcarDisputa = (facturaId: number, enDisputa: boolean, motivo: string): Promise<FacturaCobro> =>
  client
    .post<FacturaCobro>(`${rutaFactura(facturaId)}/disputa`, { motivo, en_disputa: enDisputa })
    .then((r) => r.data);

// ─── La escalera de cobranza (C2) ───────────────────────────────────────────
//
// Sólo suscripciones automáticas de clientes activos: activo hasta el día del
// vencimiento, gracia desde el siguiente, sólo lectura a los `dia_solo_lectura`
// días; nunca suspendido, y nunca encima de un estado que puso una persona.
// «Correr cobranza» desde la consola es SIEMPRE un ensayo: calcula con el mismo
// código que la pasada de las 12 horas y no escribe ni manda nada. Aplicarla
// es cosa del interruptor del servidor.

export type HitoCobranza =
  | "por_vencer" | "vencida" | "mas_7" | "aviso_solo_lectura" | "solo_lectura" | "pago_recibido";

export interface CorreoCobranza {
  factura_id: number;
  factura: string | null;
  hito: HitoCobranza;
  /** Cuántos: los correos no viajan. Dueñas activas + correo de facturación. */
  destinatarios: number;
  /** `null` en ensayo; `false` si no salió (o no había a quién). */
  enviado: boolean | null;
  nota: string | null;
}

export interface PasoCobranza {
  slug: string;
  nombre: string;
  de: EstadoCuenta;
  a: EstadoCuenta;
  movido: boolean;
  /** Por qué no se mueve: `sin_cambio`, `lo_puso_una_persona`… */
  razon: string | null;
  correos: CorreoCobranza[];
}

export interface PlanCobranza {
  hoy: string;
  ensayo: boolean;
  interruptor: boolean;
  clientes: PasoCobranza[];
  errores: string[];
  /** La misma línea que deja en el log de Render. */
  resumen: string;
}

/** Ensaya la escalera para hoy o para `fecha` (`"YYYY-MM-DD"`): «¿qué pasa el
 *  15 de noviembre?». No escribe ni manda nada. */
export const correrCobranza = (fecha: string | null): Promise<PlanCobranza> =>
  client
    .post<PlanCobranza>("/plataforma/cobranza/correr", null, { params: fecha ? { ensayo: 1, fecha } : { ensayo: 1 } })
    .then((r) => r.data);

// ─── Métricas del negocio (Fase 4 plataforma) ───────────────────────────────
//
// Shape FIJADO por el contrato vinculante de la Fase 4 (mensaje del Maestro,
// campo por campo) -- no se ajusta a ojo mirando una respuesta real. El
// backend arma estos agregados recorriendo las bases de cliente en secuencia,
// solo lectura, tolerante a fallos: una base rota deja su fila con `error` y
// `metricas: null`, el resto sigue (patrón `_run_lease_maintenance`). El JSON
// JAMÁS trae filas de negocio ni datos de usuarios finales -- sólo números y
// el top-5 de proveedores (nombre + conteo).

export interface ProveedorTop {
  nombre: string;
  contratos_activos: number;
}

/** Shape del reporte de transparencia (`GET .../reporte`), DISTINTO del de
 *  /metricas y /tendencia: el backend remapea `contratos_activos` -> `contratos`
 *  al armar `valores[].top_proveedores` (plataforma_reporte.py::_top_reporte). */
export interface ProveedorTopReporte {
  nombre: string;
  contratos: number;
}

export interface PeriodoMetricas {
  anio_mes: string;
  desde: string;
  hasta: string;
}

/** Agregados taxativos de la spec. Fase 7 quitó la supresión de celda chica:
 *  el operador ve los agregados EXACTOS de todos los clientes, sin umbral.
 *  `ocupacion_pct` puede venir `null` (sin espacios comercializables o sin
 *  contratos activos que la calculen ese período) -- nunca se asume un 0 en
 *  su lugar, porque 0% de ocupación y "no hay dato" no son lo mismo.
 *  `ingreso_contratado_mes` es SIEMPRE un número (0.0 con cero contratos
 *  activos): es la suma exacta del canon de los contratos activos, así que
 *  con un contrato es ese contrato, sin ocultarlo. `canon_promedio_mensual`
 *  es un número con 1 o más contratos activos y `null` SOLO con cero (no
 *  existe el promedio de cero cosas). */
export interface AgregadosMetricas {
  sedes_con_plano: number;
  espacios_comercializables: number;
  ocupacion_pct: number | null;
  canon_promedio_mensual: number | null;
  ingreso_contratado_mes: number;
  top_proveedores: ProveedorTop[];
  usuarios_con_cuenta: number;
}

export interface ConsolidadoMetricas extends AgregadosMetricas {
  clientes_total: number;
  clientes_con_error: number;
  /** Oportunidad de precio (Fase 6), consolidada Σ canon / Σ tarifa de los
   *  clientes con tarifa configurada -- NUNCA promedio de spreads (ver
   *  `clientes_con_tarifa`); Fase 7: suma a TODOS los clientes legibles con
   *  tarifa configurada, sin umbral. `null` cuando ningún cliente legible
   *  tiene tarifa configurada, o hay tarifa pero ningún contrato con tarifa
   *  aplicable. La tarifa de referencia en sí JAMÁS sale de la base del
   *  cliente -- esto es sólo la relación canon/tarifa, 1 decimal, negativo =
   *  por debajo. */
  spread_pct: number | null;
  /** Cuántos clientes del consolidado tienen tarifa de referencia
   *  configurada -- distingue "nadie configuró tarifa" de "configuraron
   *  pero ningún contrato tiene tarifa aplicable" cuando `spread_pct` es
   *  `null`. */
  clientes_con_tarifa: number;
}

/** Agregados por cliente -- superset de `AgregadosMetricas` con
 *  `ultimo_acceso`, que sólo tiene sentido por cliente (el consolidado no
 *  tiene una fecha única que lo resuma). Es SOLO la fecha, nunca quién --
 *  la spec es explícita: "la fecha, no quién". */
export interface AgregadosMetricasCliente extends AgregadosMetricas {
  ultimo_acceso: string | null;
  /** Oportunidad de precio (Fase 6): `(Σ canon / Σ tarifa aplicable − 1) ×
   *  100` sobre los contratos activos con tarifa aplicable de este cliente,
   *  1 decimal. Negativo = cobra por debajo de su tarifa de referencia.
   *  `null` por CUALQUIERA de dos motivos taxativos -- distinguilos con
   *  `tarifa_configurada`, nunca se adivina cuál fue:
   *   (i) `tarifa_configurada === false` -- el cliente no configuró tarifa;
   *   (ii) hay tarifa pero cero contratos con tarifa aplicable en el
   *        período (Fase 7: ya no hay umbral -- con 1 contrato con tarifa
   *        aplicable, el número sale exacto).
   *  La tarifa de referencia NUNCA viaja en este campo ni en ningún otro --
   *  sólo la relación. */
  spread_pct: number | null;
  /** Si el cliente tiene tarifa de referencia configurada (default o por
   *  sede) en `/api/layout/rates`. `false` es el estado más común al
   *  principio -- la consola lo dice, no inventa un spread. */
  tarifa_configurada: boolean;
  /** Contratos activos de este cliente cuyo espacio no tiene tarifa
   *  aplicable (ni por sede ni default) -- no entran en la cuenta del
   *  spread. Conteo, nunca un monto. */
  contratos_sin_tarifa: number;
}

export interface ClienteMetricas {
  slug: string;
  nombre: string;
  estado_cuenta: EstadoCuenta;
  /** Mensaje de la base rota, o `null` si se leyó bien. Cuando hay error,
   *  `metricas` es siempre `null` -- nunca los dos a la vez. */
  error: string | null;
  metricas: AgregadosMetricasCliente | null;
}

export interface MetricasPlataforma {
  periodo: PeriodoMetricas;
  /** ISO 8601 UTC -- cuándo se armó esta respuesta (si `de_cache`, cuándo se
   *  armó la que quedó en caché, no cuándo se sirvió esta llamada). */
  generado_en: string;
  /** `true` en un hit del caché de 5 min del registro. */
  de_cache: boolean;
  consolidado: ConsolidadoMetricas;
  clientes: ClienteMetricas[];
}

/** `periodo` en formato `"YYYY-MM"`; sin él, el backend usa el mes actual.
 *  Cada llamada anota en la bitácora del registro quién (el operador, por el
 *  JWT), cuándo y qué período -- eso lo hace el backend, no hay nada que
 *  mandar acá para eso. */
export const getMetricasPlataforma = (periodo?: string): Promise<MetricasPlataforma> =>
  client
    .get<MetricasPlataforma>("/plataforma/metricas", { params: periodo ? { periodo } : undefined })
    .then((r) => r.data);

// ─── Tendencia temporal (Fase 5 plataforma) ─────────────────────────────────
//
// Shape verificado contra el backend real (`backend/app/plataforma_tendencia.py`
// -- funciones `serie()` y `_mes_vacio()`, ambas leídas antes de escribir este
// bloque): `GET /plataforma/tendencia` SIEMPRE trae `meses` puntos
// consecutivos, del más viejo al más nuevo, terminando en el mes en curso --
// nunca se omite un mes, un hueco se rellena con `_mes_vacio()` (`sin_dato:
// true`, todo lo demás `null`/`[]`) para que el gráfico no interpole una
// recta sobre la ausencia. Fase 7 quitó la supresión de celda chica: los
// agregados de un mes con snapshot son EXACTOS, sin umbral. Dos ausencias
// distintas por mes, nunca un 0 inventado en su lugar:
//   (a) `sin_dato: true`                              -- no hay snapshot ese mes.
//   (b) `sin_dato: false`, `canon_promedio_mensual: null` y
//       `top_proveedores: []`                         -- cero contratos activos
//       ese mes (NUNCA supresión -- `ingreso_contratado_mes` sigue siendo un
//       número exacto, 0.0 en ese caso, nunca `null`).
//   (c) `sin_dato: false`, `ocupacion_pct: null`       -- sin espacios
//       comercializables ese mes (distinto de (b): ver `publicar_fila`).
// `parcial: true` es el mes en curso, cuyos números todavía pueden cambiar.

/** Slug reservado para el consolidado ponderado (Σ/Σ) de todos los clientes;
 *  el mismo valor que usa el backend como default de `cliente`
 *  (`plataforma_tendencia.CONSOLIDADO_SLUG`). */
export const CONSOLIDADO_SLUG = "__consolidado__";

export interface PuntoTendencia {
  periodo: string; // "YYYY-MM"
  parcial: boolean;
  sin_dato: boolean;
  capturado_en: string | null;
  origen: "vista" | "cierre" | null;
  clientes_incluidos: number | null;
  clientes_con_error: number | null;
  sedes_con_plano: number | null;
  espacios_comercializables: number | null;
  ocupacion_pct: number | null;
  canon_promedio_mensual: number | null;
  ingreso_contratado_mes: number | null;
  top_proveedores: ProveedorTop[];
  usuarios_con_cuenta: number | null;
}

export interface Tendencia {
  cliente: string; // slug pedido, o CONSOLIDADO_SLUG
  nombre: string;
  meses: number;
  desde: string; // "YYYY-MM"
  hasta: string; // "YYYY-MM"
  periodo_actual: string; // "YYYY-MM"
  generado_en: string; // ISO 8601 UTC
  serie: PuntoTendencia[];
}

/** `cliente`: slug del cliente o `CONSOLIDADO_SLUG` (default del backend si
 *  se omite). `meses`: 1..24, 12 por defecto -- fuera de rango el backend
 *  responde 422 (`MesesInvalidos`), un slug inexistente responde 404
 *  (`ClienteDesconocido`), y quien no es operador, 403. **Nunca se guarda en
 *  localStorage**: son métricas de clientes, el mismo guardrail que
 *  `getClientesPlataforma` y `getMetricasPlataforma` -- vive sólo en el
 *  estado de quien la pide. */
export const getTendencia = (cliente: string = CONSOLIDADO_SLUG, meses = 12): Promise<Tendencia> =>
  client
    .get<Tendencia>("/plataforma/tendencia", { params: { cliente, meses } })
    .then((r) => r.data);

// ─── Cohortes de adopción (Fase 6 plataforma) ───────────────────────────────
//
// Shape FIJADO por el contrato vinculante de la Fase 6 (mensaje del Maestro,
// campo por campo) -- codificado contra el contrato, no contra una respuesta
// real (el backend lo implementa en paralelo). Todo sale del registro
// (usuarios, membresías, fundaciones, estados_cliente) -- ninguna base de
// cliente se abre para esto salvo lo que `/metricas` ya abre para
// `con_contratos_activos`. Ningún correo, nombre ni id de usuario en el
// cuerpo -- sólo conteos y fechas sin hora. La clasificación se calcula UNA
// vez en el backend: el frontend NUNCA re-deriva estados a partir de fechas,
// sólo pinta `clasificacion` tal cual llega.

export type Clasificacion = "nueva" | "activa" | "fantasma" | "dormida" | "sin_cuentas";

export interface CohorteAdopcion {
  /** Mes de alta `"YYYY-MM"`, o `null` = "sin fecha de alta" (se muestra con
   *  ese texto, al final -- no se inventa un mes). */
  cohorte: string | null;
  clientes: number;
  /** % de la cohorte con algún acceso en los últimos 30 días. `null` cuando
   *  no aplica (p. ej. cohorte vacía) -- nunca se asume 0. */
  retencion_30d_pct: number | null;
  nueva: number;
  activa: number;
  fantasma: number;
  dormida: number;
  sin_cuentas: number;
}

export interface ClienteAdopcion {
  slug: string;
  nombre: string;
  estado_cuenta: EstadoCuenta;
  /** Mensaje de la base rota, o `null` si se leyó bien (mismo patrón que
   *  `ClienteMetricas.error`). */
  error: string | null;
  cohorte: string | null;
  clasificacion: Clasificacion;
  usuarios_con_cuenta: number;
  usuarios_activos_30d: number;
  /** Desde el último acceso de CUALQUIER usuario del cliente. `null` si
   *  nunca entró nadie -- no es lo mismo que 0. */
  dias_sin_acceso: number | null;
  con_contratos_activos: boolean;
}

export interface Adopcion {
  periodo: string; // "YYYY-MM"
  generado_en: string; // ISO 8601 UTC
  /** Ya vienen ordenadas por mes ascendente -- no reordenar. */
  cohortes: CohorteAdopcion[];
  /** Ya vienen ordenados fantasma → dormida → sin_cuentas → nueva → activa
   *  (es "a quién llamar hoy" primero) -- respetar el orden del backend, no
   *  reordenar por otra cosa. */
  clientes: ClienteAdopcion[];
}

/** Sin parámetros: el backend fija `periodo` al mes actual. 401 sin token,
 *  403 quien no es operador. **Nunca se guarda en localStorage**: mismo
 *  guardrail que `getClientesPlataforma`/`getMetricasPlataforma`/
 *  `getTendencia` -- vive sólo en el estado de quien la pide. */
export const getAdopcion = (): Promise<Adopcion> =>
  client.get<Adopcion>("/plataforma/adopcion").then((r) => r.data);

// ─── Reporte de transparencia (Fase 7 plataforma) ───────────────────────────
//
// Shape FIJADO por el contrato vinculante de la Fase 7 (mensaje del Maestro,
// campo por campo) -- idéntico en backend y frontend, y el MISMO JSON para
// las dos vías de acceso: el dueño del cliente (`getMiReportePlataforma` en
// `api/derechos.ts`, que reexporta este tipo) y el operador
// (`getReporteCliente`, acá abajo). Es la contrapartida de haber quitado la
// supresión de celda chica (Fase 7, Parte A): cada cliente puede auditar exactamente qué
// agregado tomó la plataforma de él, cómo lo calculó, de dónde, para qué, y
// quién del operador lo consultó y cuándo. Sin filas de contratos, sin PII de
// usuarios finales, proveedor SANEADO -- misma frontera que `/metricas`.

export interface CatalogoEntrada {
  clave: string;
  nombre: string;
  definicion: string;
  fuente: string;
  finalidad: "asesoria" | "salud_cartera" | "cobranza";
  endpoints: string[];
  tratamiento: "exacto" | "saneado" | "sin_hora" | "conteo" | "relacion";
}

/** Un mes de la ventana del reporte. `sin_dato: true` -- sin snapshot ese mes
 *  (no hay fila en `snapshot_metricas`) -- deja el resto en `null`/`[]`,
 *  mismo patrón que `PuntoTendencia`. Con `sin_dato: false`, los crudos que
 *  vienen de `snapshot_metricas` para ese cliente: caras, ocupadas,
 *  contratos, canon total, usuarios, top de proveedores SANEADO. Sin filas de
 *  contratos individuales. */
export interface ValorReporte {
  periodo: string; // "YYYY-MM"
  sin_dato: boolean;
  origen: "vista" | "cierre" | null;
  capturado_en: string | null;
  sedes_con_plano: number | null;
  espacios_comercializables: number | null;
  ocupadas: number | null;
  ocupacion_pct: number | null;
  contratos_activos: number | null;
  canon_total: number | null;
  canon_promedio_mensual: number | null;
  usuarios_con_cuenta: number | null;
  top_proveedores: ProveedorTopReporte[];
}

export interface SpreadActualReporte {
  periodo: string; // "YYYY-MM"
  tarifa_configurada: boolean;
  spread_pct: number | null;
  contratos_sin_tarifa: number;
}

export interface LineaAccesoReporte {
  fecha: string; // sin hora -- "YYYY-MM-DD"
  operador: string; // email del operador que consultó
  accion: string;
  periodo: string;
}

export interface ReporteTransparencia {
  cliente: { slug: string; nombre: string };
  generado_en: string; // ISO 8601 UTC
  ventana: { desde: string; hasta: string; meses: number }; // "YYYY-MM"
  politica: {
    version_vigente: string;
    version_aceptada: string | null;
    aceptada_en: string | null;
    base_legal: string;
    url: string;
  };
  /** Lista TAXATIVA de agregados de `/metricas`, `/tendencia` y `/adopcion`
   *  -- estática en el código del backend (`plataforma_reporte.py::CATALOGO`),
   *  no prosa suelta armada acá. */
  catalogo: CatalogoEntrada[];
  /** Mes a mes en la ventana, del más viejo al más nuevo -- mismo patrón que
   *  `Tendencia.serie`: siempre `ventana.meses` puntos consecutivos. */
  valores: ValorReporte[];
  /** Spread del mes en curso, o `null` si no aplica (sin tarifa configurada
   *  ni contratos con tarifa aplicable en ningún mes de la ventana). La
   *  tarifa de referencia en sí NUNCA sale -- sólo la relación, igual que en
   *  `/metricas`. */
  spread_actual: SpreadActualReporte | null;
  /** Cada línea de `bitacora_plataforma` que alcanzó a este cliente en la
   *  ventana -- fecha SIN hora, correo del operador, acción y período. */
  accesos: { total: number; lineas: LineaAccesoReporte[] };
  /** Los 4 derechos del titular, como texto ya armado para mostrar. */
  derechos: { export: string; supresion: string; reporte: string; contacto: string };
}

/** Para el OPERADOR: `GET /plataforma/clientes/{slug}/reporte?meses=N`
 *  (`require_operador`, ruta declarada DESPUÉS de las literales de
 *  `/metricas`/`/tendencia`/`/adopcion`, antes de `/clientes/{slug}` a secas).
 *  El propio reporte queda anotado en la bitácora (`accion="reporte"`) --
 *  el reporte siguiente del dueño lo va a listar como un acceso más. `meses`
 *  1..24, 12 por defecto. Ningún otro slug se abre -- sólo el que se pide. */
export const getReporteCliente = (slug: string, meses = 12): Promise<ReporteTransparencia> =>
  client
    .get<ReporteTransparencia>(`/plataforma/clientes/${encodeURIComponent(slug)}/reporte`, { params: { meses } })
    .then((r) => r.data);

// ─── Detalle por cliente para asesoría (Fase 8) ─────────────────────────────
//
// Shape FIJADO por el contrato vinculante de la Fase 8 (mensaje del Maestro,
// campo por campo) -- codificado contra el contrato, no contra una respuesta
// real (el backend lo implementa en paralelo, contra el MISMO shape). Abre UNA
// sola base de cliente, solo lectura -- espacio por espacio, contrato por
// contrato, con oportunidades y recomendaciones ya calculadas por el backend.
// Nunca viaja acá: datos de contacto de proveedor, notas, fotos, ningún dato
// de usuario del supermercado, ni el valor de una tarifa de referencia (sólo
// `tarifa_configurada` sí/no). El nombre del proveedor ya llega SANEADO
// (`sanear_nombre_proveedor`) -- no se retoca en el frontend.

export interface ClienteDetalle {
  slug: string;
  nombre: string;
  estado_cuenta: EstadoCuenta;
}

/** Agregado por sede dentro del detalle -- distinto de `AgregadosMetricas`
 *  (que es del cliente entero): acá es SOLO conteo de espacios de esa sede,
 *  sin canon ni proveedores. `ocupacion_pct` es `null` con cero espacios
 *  comercializables en esa sede. */
export interface SedeDetalle {
  sede: string;
  espacios: number;
  ocupados: number;
  libres: number;
  ocupacion_pct: number | null;
}

/** Contrato vigente de un espacio ocupado (o que arranca/vence en el
 *  período). `dias_para_vencer` puede ser negativo si ya venció dentro del
 *  período mostrado (el backend decide el signo; el frontend lo muestra tal
 *  cual). `arranca_en_periodo`: el contrato empezó dentro de la ventana
 *  pedida -- un espacio así cuenta como ocupado igual. */
export interface ContratoEspacioDetalle {
  proveedor: string;
  marca: string | null;
  canon_mensual: number;
  inicio: string; // "YYYY-MM-DD"
  fin: string; // "YYYY-MM-DD"
  dias_para_vencer: number;
  arranca_en_periodo: boolean;
}

/** Un espacio comercializable del plano (cara `-B` incluida). `codigo` es el
 *  código completo `SEDE-CODE`; `codigo_corto` es sin el prefijo de sede.
 *  `contrato` es `null` sólo cuando `estado === "libre"` -- con `"ocupado"` o
 *  `"se_libera"` siempre viene el contrato que sustenta ese estado. */
export interface EspacioDetalle {
  codigo: string;
  sede: string;
  codigo_corto: string;
  cara: "A" | "B" | null;
  tipo: string;
  zona: string | null;
  area_m2: number | null;
  estado: "ocupado" | "libre" | "se_libera";
  contrato: ContratoEspacioDetalle | null;
  /** Vender por partes: las puertas de esta cara con contrato en el período
   *  (`NAVE-NEV-03-PU2`), cada una con el suyo. Ausente si no hay ninguna.
   *  La cara cuenta tomada si lo está ella o alguna de sus puertas. */
  partes?: ParteDetalle[];
}

/** Una parte vendida de una cara (la puerta 2 de una nevera). Nunca trae la
 *  tarifa de la puerta: sólo el contrato público, como la cara. */
export interface ParteDetalle {
  /** `PU2`. */
  parte: string;
  codigo: string;
  codigo_corto: string;
  contrato: ContratoEspacioDetalle;
}

/** Una PIEZA vendida (la bahía de impulso de una caja, el forro de una
 *  columna): no cuelga de ninguna cara —la caja y la columna nunca son
 *  espacios— y nunca cuenta en la ocupación. Sin la tarifa de su clase. */
export interface PiezaDetalle {
  /** `BI1`, `FO`. */
  parte: string;
  codigo: string;
  codigo_corto: string;
  sede: string;
  /** La clase de la pieza (`parte_bahia`, `parte_forro`). */
  tipo: string;
  contrato: ContratoEspacioDetalle;
}

/** Resumen por tipo de espacio de ESTE cliente. `canon_promedio/minimo/maximo`
 *  son de los contratos VIGENTES de ese tipo -- `null` con cero contratos
 *  vigentes de ese tipo (no existe el promedio/mínimo/máximo de cero cosas).
 *  `tarifa_configurada`: sí/no -- JAMÁS el valor de la tarifa en sí. */
export interface ResumenTipoDetalle {
  tipo: string;
  total: number;
  ocupados: number;
  libres: number;
  canon_promedio: number | null;
  canon_minimo: number | null;
  canon_maximo: number | null;
  tarifa_configurada: boolean;
}

/** Proveedor de este cliente. `desde`: fecha (sin hora) del primer contrato
 *  de este proveedor con este cliente, o `null` si no se pudo determinar. */
export interface ProveedorDetalle {
  nombre: string;
  espacios: number;
  tipos: string[];
  sedes: string[];
  canon_total: number;
  canon_promedio: number;
  participacion_pct: number;
  desde: string | null;
  contratos_por_vencer_60d: number;
}

export interface MovimientoEntrada {
  proveedor: string;
  codigo: string;
  tipo: string;
  canon_mensual: number;
  fecha: string; // "YYYY-MM-DD"
  cancelado: boolean;
}

export interface MovimientoSalida {
  proveedor: string;
  codigo: string;
  tipo: string;
  canon_mensual: number;
  fecha: string; // "YYYY-MM-DD"
  motivo: "vencimiento" | "cancelacion";
}

/** Un mes de la ventana de movimientos (siempre 12, del más viejo al más
 *  nuevo -- mismo patrón que `Tendencia.serie`, pero acá no hay `sin_dato`:
 *  un mes sin movimientos simplemente trae `entradas`/`salidas` vacíos, y el
 *  frontend lo colapsa en una línea ("sin movimientos"). */
export interface MovimientoMes {
  mes: string; // "YYYY-MM"
  entradas: MovimientoEntrada[];
  salidas: MovimientoSalida[];
}

/** Candidato a ocupar un espacio libre/que se libera: un proveedor de este
 *  mismo cliente que todavía no ocupa ESE espacio. `mismo_tipo`: ya ocupa
 *  otro espacio del mismo tipo que el ofrecido (candidato más natural). */
export interface OportunidadCandidato {
  proveedor: string;
  canon_actual: number;
  mismo_tipo: boolean;
}

/** Oportunidad sobre un espacio libre o que se libera, ya ordenadas por
 *  `valor_estimado_mensual` descendente por el backend -- no reordenar.
 *  `precio_sugerido` es `null` sólo si ni este cliente ni la plataforma
 *  tienen una referencia calculable para ese tipo (entonces
 *  `origen_precio` también es `null`); con precio, `origen_precio` distingue
 *  "promedio de ESTE cliente" de "benchmark de la plataforma" -- el texto de
 *  la oportunidad (y su matiz) se arma en el frontend a partir de estos
 *  campos, nunca viaja como prosa desde el backend. */
export interface Oportunidad {
  codigo: string;
  sede: string;
  tipo: string;
  estado: "libre" | "se_libera";
  precio_sugerido: number | null;
  origen_precio: "cliente" | "benchmark" | null;
  valor_estimado_mensual: number;
  candidatos: OportunidadCandidato[];
}

export type TipoRecomendacion =
  | "espacio_libre"
  | "contrato_por_vencer"
  | "precio_bajo_tarifa"
  | "concentracion_proveedor"
  | "sede_subutilizada"
  | "sin_tarifa"
  | "arranque";

export type PrioridadRecomendacion = "alta" | "media" | "baja";

/** Recomendación ya calculada y priorizada por el backend -- `explicacion`
 *  SÍ viaja como texto (a diferencia de las oportunidades), generada por el
 *  backend a partir de los datos, sin PII. `datos` es de forma libre por
 *  `tipo` (los campos que sustentan esa recomendación puntual) -- el
 *  frontend nunca depende de una clave particular de `datos` para pintar la
 *  lista, sólo la usa si quiere enriquecer (no es parte del contrato de
 *  render mínimo). Ya vienen ordenadas por prioridad y luego valor -- no
 *  reordenar. */
export interface Recomendacion {
  id: string;
  tipo: TipoRecomendacion;
  prioridad: PrioridadRecomendacion;
  valor_estimado_mensual: number;
  explicacion: string;
  datos: Record<string, unknown>;
}

/** `GET /plataforma/clientes/{slug}/detalle?periodo=YYYY-MM` -- shape
 *  VINCULANTE de la Fase 8 (spec `features/asesoria-detalle/spec.md`).
 *  `benchmark_plataforma`: UN número por tipo de espacio (promedio de TODOS
 *  los clientes legibles de ese tipo) -- sin desglose ni nombres de otros
 *  clientes; es el mapa `{tipo: promedio}` que usan las oportunidades de este
 *  cliente cuando él mismo no tiene contratos vigentes de ese tipo. */
export interface DetalleCliente {
  cliente: ClienteDetalle;
  periodo: string; // "YYYY-MM"
  desde: string; // "YYYY-MM-DD"
  hasta: string; // "YYYY-MM-DD"
  generado_en: string; // ISO 8601 UTC
  sedes_con_plano: number;
  sedes: SedeDetalle[];
  espacios: EspacioDetalle[];
  /** Las piezas con contrato en el período. Ausente si no hay ninguna. */
  piezas?: PiezaDetalle[];
  contratos_fuera_del_plano: number;
  resumen_por_tipo: ResumenTipoDetalle[];
  proveedores: ProveedorDetalle[];
  movimientos: MovimientoMes[];
  benchmark_plataforma: Record<string, number>;
  oportunidades: Oportunidad[];
  recomendaciones: Recomendacion[];
}

/** `periodo` en formato `"YYYY-MM"`; sin él, el backend usa el mes actual
 *  (misma ventana que `/metricas`). 401 sin token (interceptor), 403 quien no
 *  es operador, 404 slug inexistente (texto fijo), 422 período inválido,
 *  503 base ilegible (texto fijo) -- todos con el `detail` del backend, que
 *  se muestra tal cual en `EstadoError`. Cada llamada anota
 *  `accion="detalle"` en la bitácora del registro (el backend, no hay nada
 *  que mandar acá para eso). **Nunca se guarda en localStorage**: mismo
 *  guardrail que el resto de `/plataforma/*` -- vive sólo en el estado de
 *  quien la pide. */
export const getDetalleCliente = (slug: string, periodo?: string): Promise<DetalleCliente> =>
  client
    .get<DetalleCliente>(`/plataforma/clientes/${encodeURIComponent(slug)}/detalle`, {
      params: periodo ? { periodo } : undefined,
    })
    .then((r) => r.data);

// ─── El plan de cada cliente: gratis o pago (2026-11-23) ────────────────────
//
// Un supermercado que se funda por el autoservicio nace en plan gratis (el
// plano y los muebles; contratos, reservas, planogramas y la integración con el
// ERP son del plan pago desde el 2026-11-26). Su dueño pide la activación desde la app; acá se
// ve la solicitud y, cuando llega el pago, «Activar plan» registra la
// suscripción y lo pasa a pago en un paso. `sin_fila`: un cliente de antes
// (Galerías, los que fundó la consola), completo sin haber pasado por acá.

export interface PlanDeConsola {
  slug: string;
  nombre: string;
  activo: boolean;
  plan: "gratis" | "pago";
  sin_fila: boolean;
  cambiado_en: string | null;
  cambiado_por: string | null;
  solicitud_pendiente: boolean;
  tiene_suscripcion: boolean;
  base_principal: boolean;
}

export interface SolicitudDeActivacion {
  id: number;
  cliente_slug: string;
  cliente_nombre: string | null;
  email: string;
  estado: "pendiente" | "atendida" | "descartada";
  creada_en: string | null;
  atendida_en: string | null;
  atendida_por: string | null;
}

export interface PlanesDeConsola {
  clientes: PlanDeConsola[];
  solicitudes: SolicitudDeActivacion[];
  /** El precio configurado (`PLAN_PRECIO_COP`), o `null`. */
  precio: { valor_cop: number; unidad: UnidadCobro } | null;
  /** El cobro por sede encendido: «Activar plan» pregunta qué sede se agrega. */
  cobro_por_sede?: boolean;
}

export const getPlanes = (): Promise<PlanesDeConsola> =>
  client.get<PlanesDeConsola>("/plataforma/planes").then((r) => r.data);

export interface ActivarPlanPayload {
  referencia_pago: string;
  motivo?: string | null;
  /** Sólo si el cliente todavía no tiene suscripción. */
  suscripcion?: Pick<SuscripcionPayload, "modo" | "valor_cop" | "unidad" | "cantidad"> | null;
  /** El cobro por sede: la sede que se agrega al activar. */
  sede?: string | null;
}

export const activarPlan = (slug: string, payload: ActivarPlanPayload): Promise<{ plan: string; movido: boolean; avisados: number }> =>
  client.post(`${rutaCliente(slug)}/plan/activar`, payload).then((r) => r.data);

export const cambiarPlan = (slug: string, plan: "gratis" | "pago", motivo: string): Promise<{ plan: string; movido: boolean }> =>
  client.put(`${rutaCliente(slug)}/plan`, { plan, motivo }).then((r) => r.data);

export const descartarSolicitud = (id: number): Promise<SolicitudDeActivacion> =>
  client.post<SolicitudDeActivacion>(`/plataforma/solicitudes-de-activacion/${id}/descartar`).then((r) => r.data);


// ─── El cobro por sede (2026-11-27) ─────────────────────────────────────────
//
// Con `COBRO_POR_SEDE` encendido. «Sedes del plan» de un cliente LEE su base
// (dibujadas y en uso), con constancia en su reporte de transparencia. Plata:
// sólo la consola. Nunca en `localStorage`.

export interface SedeDelPlanFila {
  id: number; sede: string; periodo: string; origen: string; medio: string | null; mitad: boolean;
  monto_cop: number | null; referencia: string | null; numero_cuenta: string | null; cuenta_id: number | null;
  en_papelera: boolean; desde: string | null; creado_por: string;
}

export interface CuentaPropuestaDeConsola {
  id: number; cliente_slug: string; periodo: string; contada_el: string | null; contada_por: string;
  sedes_dibujadas: number; sedes_en_uso: number;
  detalle: { sede: string; contratos: number; reservas: number; planogramas: number }[];
  valor_sede_en_linea_cop: number | null; valor_sede_transferencia_cop: number; descuento_pct: number;
  total_cop: number; descuento_transferencia_cop: number; cotizar: boolean;
  estado: "propuesta" | "emitida" | "sin_cobro" | "descartada"; factura_id: number | null;
}

export interface ReglaPorSede {
  por_sede: boolean; origen: string; motivo: string | null; cambiado_por: string; cambiado_en: string | null;
  primer_periodo: string | null;
}

export interface SedesDelPlanDeConsola {
  slug: string; nombre: string | null; aplica: boolean; regla: ReglaPorSede | null;
  hoy: string; periodo: string; dia_de_la_mitad: number;
  sedes: { sede: string; dibujada: boolean; en_plan: boolean;
    en_uso: { contratos: number; reservas: number; planogramas: number } | null; filas: SedeDelPlanFila[] }[];
  dibujadas: number; en_uso: number; en_el_plan: number;
  proxima: { periodo: string; cuenta: { sedes: number; descuento_pct: number; valor_sede_transferencia_cop: number;
    valor_sede_en_linea_cop: number | null; total_cop: number; descuento_transferencia_cop: number;
    total_transferencia_cop: number; cotizar: boolean } | null };
  solicitudes: { id: number; sede: string; medio: string; mitad: boolean; monto_cop: number | null;
    es_activacion: boolean; email: string | null; pedida_el: string | null }[];
  propuestas: CuentaPropuestaDeConsola[];
  /** La cuenta del mes no se pudo contar (desde el día 2): siguen las del mes anterior. */
  sin_contar?: SinContar | null;
}

export interface SinContar {
  periodo: string; anterior: string; texto: string; error: string | null; intentos: number; avisado: boolean;
}

/** Lo que trae cada fila de la cartera, sin abrir la base del cliente. */
export interface CobroPorSedeEnCartera {
  por_sede: boolean | null;
  regla: ReglaPorSede | null;
  en_el_plan: number;
  propuesta: CuentaPropuestaDeConsola | null;
  solicitudes: number;
  sin_contar?: SinContar | null;
}

export const getSedesDelPlanDeConsola = (slug: string): Promise<SedesDelPlanDeConsola> =>
  client.get<SedesDelPlanDeConsola>(`${rutaCliente(slug)}/sedes-del-plan`).then((r) => r.data);

export const cambiarCobroPorSede = (slug: string, por_sede: boolean, motivo: string): Promise<ReglaPorSede> =>
  client.put<ReglaPorSede>(`${rutaCliente(slug)}/cobro-por-sede`, { por_sede, motivo }).then((r) => r.data);

export const agregarSedeAMano = (slug: string, payload: {
  sede: string; referencia: string; medio?: string; monto_cop?: number | null; numero_cuenta?: string | null;
}): Promise<SedeDelPlanFila> =>
  client.post<SedeDelPlanFila>(`${rutaCliente(slug)}/sedes-del-plan`, payload).then((r) => r.data);

export const contarSedesAhora = (slug: string): Promise<CuentaPropuestaDeConsola> =>
  client.post<CuentaPropuestaDeConsola>(`${rutaCliente(slug)}/cuenta-propuesta/contar`).then((r) => r.data);

export const emitirCuentaPropuesta = (id: number, payload: { numero: string; vence_el?: string | null; cufe?: string | null }) =>
  client.post(`/plataforma/cuentas-propuestas/${id}/emitir`, payload).then((r) => r.data);

export const descartarCuentaPropuesta = (id: number): Promise<CuentaPropuestaDeConsola> =>
  client.post<CuentaPropuestaDeConsola>(`/plataforma/cuentas-propuestas/${id}/descartar`).then((r) => r.data);

export const descartarSolicitudDeSede = (id: number) =>
  client.post(`/plataforma/solicitudes-de-sede/${id}/descartar`).then((r) => r.data);

export const anotarNumeroDeSede = (id: number, numero: string): Promise<SedeDelPlanFila> =>
  client.post<SedeDelPlanFila>(`/plataforma/sedes-del-plan/${id}/numero`, { numero }).then((r) => r.data);
