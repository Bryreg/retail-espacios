/**
 * Lo que comparten el servidor de los recorridos (`servidor.mjs`) y la siembra
 * (`sembrar.ts`). El secreto firma los tokens de la base DESCARTABLE de la
 * prueba —nunca es el de Render— y la siembra lo usa para firmar el enlace de
 * montaje como lo firma el correo (`bulk_leases._enlace_de_montaje`): en la
 * prueba no sale ningún correo.
 */
export const JWT_SECRET_E2E = "e2e-solo-para-la-base-descartable-de-los-recorridos-" + "x".repeat(24);
export const PUERTO_E2E = Number(process.env.E2E_PORT || 8765);

/**
 * El SEGUNDO servidor de los recorridos (2026-11-23): el de los que necesitan
 * cuentas —fundar un supermercado, su dueño, su gente, la operadora—, que es
 * `e2e/app_e2e.py` (la app de verdad con un verificador de identidad de
 * prueba). Va aparte para que los demás recorridos sigan con UN solo
 * supermercado, como hasta ahora: con dos, el ingreso por clave pide elegir.
 */
export const PUERTO_ALTAS_E2E = Number(process.env.E2E_PORT_ALTAS || PUERTO_E2E + 100);
/** Quien opera la plataforma en ese servidor (`OPERADOR_EMAILS`). */
export const OPERADORA_E2E = "operadora@recabra.example";
/** Los «datos para transferir» de ese servidor: de prueba, no son de nadie. */
export const TRANSFERENCIA_E2E = "Banco de Prueba · Cuenta de ahorros 000-000000-00 · Titular de prueba";

/**
 * El TERCER servidor (2026-11-25): el del pago en línea con Wompi encendido.
 * Las mismas cuentas que el segundo (`app_e2e.py`), con los dos precios y
 * unas llaves de Wompi FICTICIAS de prueba: nada sale de la máquina. Wompi se
 * simula: el recorrido intercepta el checkout y manda él mismo el evento,
 * firmado con este secreto de eventos (que sólo existe en esta base de prueba).
 */
export const PUERTO_WOMPI_E2E = Number(process.env.E2E_PORT_WOMPI || PUERTO_E2E + 200);
export const WOMPI_E2E = {
  WOMPI_PUBLIC_KEY: "pub_test_e2eLlavePublicaFicticia",
  WOMPI_INTEGRITY_SECRET: "test_integrity_e2eSecretoFicticio",
  WOMPI_EVENTS_SECRET: "test_events_e2eSecretoFicticio",
  PLAN_PRECIO_EN_LINEA_COP: "507000",
  PLAN_PRECIO_COP: "490000",
  PLAN_PRECIO_UNIDAD: "sede_mes",
  PLAN_DESCUENTO_DESDE_SEDE: "6",
  PLAN_DESCUENTO_PCT: "20",
  PLAN_COTIZAR_MAS_DE_SEDES: "10",
  // El candado de las llaves de prueba: sólo este supermercado paga en línea.
  WOMPI_PRUEBAS_PARA: "wompiprueba",
};
/** El supermercado de prueba de ese servidor (el único de `WOMPI_PRUEBAS_PARA`). */
export const SLUG_WOMPI_E2E = "wompiprueba";

/**
 * El CUARTO servidor (2026-11-25): el del chat de servicio al cliente
 * ENCENDIDO (`CHAT_DE_SERVICIO=1`). Las mismas cuentas que el segundo
 * (`app_e2e.py`), en el puerto de siempre + 300. Va aparte para que los demás
 * recorridos sigan viendo la app como está en producción: con el chat apagado.
 */
export const PUERTO_CHAT_E2E = Number(process.env.E2E_PORT_CHAT || PUERTO_E2E + 300);

/**
 * El QUINTO servidor (2026-11-26): el de la API de integración con el ERP
 * ENCENDIDA (`INTEGRACION_ERP=1`). Las mismas cuentas que el segundo
 * (`app_e2e.py`), en el puerto de siempre + 400. Va aparte para que los demás
 * recorridos sigan viendo la app como está en producción: con la integración
 * apagada.
 */
export const PUERTO_ERP_E2E = Number(process.env.E2E_PORT_ERP || PUERTO_E2E + 400);

/**
 * El SEXTO servidor (2026-11-27): el del COBRO POR SEDE encendido
 * (`COBRO_POR_SEDE=1`), con los dos precios y las llaves ficticias de Wompi
 * (sólo para `SLUG_SEDES_E2E`). Las mismas cuentas que el segundo
 * (`app_e2e.py`), en el puerto de siempre + 500. Va aparte para que los demás
 * recorridos sigan viendo la app como está en producción: con la regla apagada.
 */
export const PUERTO_SEDES_E2E = Number(process.env.E2E_PORT_SEDES || PUERTO_E2E + 500);
export const SLUG_SEDES_E2E = "sedesprueba";
// Con el reintento de CI, el recorrido usa el segundo código (el primero ya existe).
export const SEDES_E2E = { ...WOMPI_E2E, WOMPI_PRUEBAS_PARA: `${SLUG_SEDES_E2E},${SLUG_SEDES_E2E}2`, COBRO_POR_SEDE: "1" };

/**
 * El SÉPTIMO servidor (2026-11-30): el del CONECTOR SIESA encendido
 * (`INTEGRACION_ERP=1`, `CONECTOR_SIESA=1`) contra un Siesa Hub SIMULADO
 * (`backend/tests/siesa_simulado.py`, servido por `app_e2e.py` en
 * `PUERTO_SIESA_SIMULADO_E2E`): nunca se llama a Siesa de verdad. Las mismas
 * cuentas que el segundo, en el puerto de siempre + 600; los supermercados que
 * se fundan, en plan pago. La llave de cifrado es de prueba.
 */
export const PUERTO_SIESA_E2E = Number(process.env.E2E_PORT_SIESA || PUERTO_E2E + 600);
export const PUERTO_SIESA_SIMULADO_E2E = Number(process.env.E2E_PORT_SIESA_SIMULADO || PUERTO_E2E + 650);
export const SIESA_E2E = {
  INTEGRACION_ERP: "1", CONECTOR_SIESA: "1", PLAN_AL_FUNDAR: "pago", E2E_SIESA: "1",
  LLAVE_DE_CREDENCIALES: "llave-de-cifrado-de-la-base-descartable-de-los-recorridos",
  SIESA_URL_PRUEBAS: `http://127.0.0.1:${PUERTO_SIESA_SIMULADO_E2E}`, SIESA_URL_PRODUCCION: "",
  E2E_PUERTO_SIESA_SIMULADO: String(PUERTO_SIESA_SIMULADO_E2E),
  // El Siesa simulado está en esta máquina: nunca por el proxy de salida.
  NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost",
};
/** Las credenciales FICTICIAS que acepta el Siesa simulado (`siesa_simulado.CREDENCIALES`). */
export const CREDENCIALES_SIESA_E2E = {
  id_compania: "900000000", client_id: "cid-ficticio-x0d3", conni_key: "ck-ficticia-7Q2c",
  conni_token: "ct-ficticia-ficticia-a91F",
};
