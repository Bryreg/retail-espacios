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
