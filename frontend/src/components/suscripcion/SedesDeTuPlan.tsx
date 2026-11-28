import { useEffect, useState } from "react";
import { describeError } from "../../api/client";
import type { CuentaPorSede } from "../../api/suscripcion";
import { getSedesDeMiPlan, type SedeDelPlan, type SedesDeMiPlan } from "../../api/sedesDelPlan";
import { usePlanStore } from "../../store/planStore";
import { useAuthStore } from "../../store/authStore";
import { pesos } from "../../utils/indicadores";
import { fechaLarga, nombreDelMes, primeroDelMesSiguiente, usoEnPalabras } from "../../utils/cobroPorSede";
import "../../plan.css";

/**
 * Ajustes › Cuenta › Suscripción › «Sedes de tu plan» (el cobro por sede,
 * 2026-11-27; dibujos 4a, 4b y 4c, con el mes calendario). Sólo el dueño: el
 * estado de cada sede, la próxima cuenta (contada hoy, como saldría) y el caso
 * en que sale en $ 0. Lo dice todo el servidor (`GET /clientes/mi-plan/sedes`).
 */
export function SedesDeTuPlan() {
  const [datos, setDatos] = useState<SedesDeMiPlan | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let vivo = true;
    getSedesDeMiPlan()
      .then((d) => { if (vivo) { setDatos(d); usePlanStore.getState().setSedes(d, useAuthStore.getState().token); } })
      .catch((e) => { if (vivo) setError(describeError(e, "No se pudieron leer las sedes de tu plan.")); });
    return () => { vivo = false; };
  }, []);
  if (error) return <div className="sp-mut" role="alert" style={{ color: "var(--danger)" }}>{error}</div>;
  if (!datos) return <div className="sp-mut">Leyendo las sedes de tu plan…</div>;
  if (!datos.aplica || !datos.hoy || !datos.periodo || !datos.fin_de_mes) return null;
  return <SedesDeTuPlanDe datos={datos} onAgregar={(s) => usePlanStore.getState().abrirSede(s)} />;
}

function detalleDe(s: SedeDelPlan, fin: string, mes: string): string {
  const hasta = `en tu plan hasta el ${fechaLarga(fin)}`;
  const como = s.origen === "agregada" || s.origen === "activacion"
    ? `agregada el ${fechaLarga(s.desde ?? "")}${s.mitad ? ", con el 50 %" : ""}`
    : s.origen === "cuenta"
      ? `en la cuenta de ${mes}`
      : s.origen === "al_encender"
        ? "en uso cuando empezó el cobro por sede"
        : s.origen === "operadora" ? `agregada por RECABRA el ${fechaLarga(s.desde ?? "")}` : "";
  return [como, hasta].filter(Boolean).join(" · ");
}

/** El bloque, dado lo que mandó el servidor (lo dibuja también la prueba). */
export function SedesDeTuPlanDe({ datos, onAgregar }: { datos: SedesDeMiPlan; onAgregar: (sede: string) => void }) {
  const hoy = datos.hoy ?? "";
  const fin = datos.fin_de_mes ?? "";
  const mes = nombreDelMes(datos.periodo ?? "");
  const proxMes = nombreDelMes(datos.proxima?.periodo ?? "");
  const primero = fechaLarga(primeroDelMesSiguiente(fin));
  const sedes = (datos.sedes ?? []).filter((s) => s.sede !== datos.sede_de_ejemplo);
  const enUso = new Set(datos.proxima?.sedes_en_uso ?? []);
  const cuenta = datos.proxima?.cuenta ?? null;
  const pendientes = new Map((datos.pendientes ?? []).map((p) => [p.sede, p]));
  const sinCobrar = sedes.filter((s) => !enUso.has(s.sede)).map((s) => s.sede);
  const conLinea = cuenta?.valor_sede_en_linea_cop != null && datos.en_linea;
  return (
    <div style={{ marginTop: 14 }} data-sedes-de-tu-plan>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-1)", marginBottom: 6 }}>Sedes de tu plan</div>
      <div className="sp-regla">
        Este mes ({mes}): una sede que agregas hasta el {datos.dia_de_la_mitad ?? 15} de {mes} paga el mes completo; desde
        el {(datos.dia_de_la_mitad ?? 15) + 1}, la mitad. Hoy es {fechaLarga(hoy)}.
      </div>
      <div className="sp-lista">
        {sedes.map((s) => {
          const usada = enUso.has(s.sede);
          const pedida = pendientes.get(s.sede);
          return (
            <div key={s.sede} className="sp-fila" data-sede-del-plan={s.sede} data-estado={s.en_plan ? (usada ? "en_plan" : "sin_uso") : "sin_pagar"}>
              <span className="sp-sede">{s.sede}</span>
              <span className={`sp-chip ${s.en_plan ? (usada ? "ok" : "") : "no"}`}>
                {s.en_plan ? (usada ? "En tu plan" : "Sin uso") : pedida ? "Pedida" : "Sin pagar"}
              </span>
              <span className="sp-det">
                {s.en_plan
                  ? usada
                    ? `${detalleDe(s, fin, mes)} · en uso: ${usoEnPalabras(s.en_uso)}`
                    : `${detalleDe(s, fin, mes)} · sin contratos, reservas ni planogramas · no se cobra en la próxima cuenta si sigue así`
                  : pedida
                    ? pedida.medio === "cotizacion"
                      ? `pediste la cotización${pedida.pedida_el ? ` el ${fechaLarga(pedida.pedida_el)}` : ""}`
                      : `pediste agregarla${pedida.pedida_el ? ` el ${fechaLarga(pedida.pedida_el)}` : ""}; queda en tu plan cuando RECABRA ve el pago`
                    : "dibujada; no puede guardar contratos, reservas ni planogramas"}
              </span>
              {!s.en_plan && !pedida
                ? <button type="button" className="aj-btn" onClick={() => onAgregar(s.sede)} data-agregar={s.sede}>Agregar</button>
                : <span />}
            </div>
          );
        })}
      </div>

      {cuenta && (
        <div className="sp-prox" data-proxima-cuenta data-plata>
          <div className="sp-tit">Tu próxima cuenta de cobro · {proxMes}</div>
          {cuenta.sedes === 0 ? (
            <>
              <div className="sp-cuenta"><span>Ninguna sede en uso: si el {primero} sigue así, tu próxima cuenta sale en</span><b>{pesos(0)}</b></div>
              <div className="sp-mut">
                Tu plan sigue activo. Desde el {primero}, para guardar un contrato, una reserva o un planograma en una sede,
                la agregas ese mes: completo hasta el día 15, la mitad desde el 16.
              </div>
            </>
          ) : cuenta.cotizar ? (
            <div className="sp-mut">Con {cuenta.sedes} sedes en uso, el valor se cotiza: RECABRA te escribe.</div>
          ) : (
            <>
              <div className="sp-cuenta">
                <span>{cuenta.sedes} {cuenta.sedes === 1 ? "sede" : "sedes"} en uso × {pesos(cuenta.valor_sede_transferencia_cop)}</span>
                <b>{pesos(cuenta.total_transferencia_cop)}</b>
              </div>
              <div className="sp-mut">
                por transferencia
                {conLinea ? `; en línea, ${cuenta.sedes} × ${pesos(cuenta.valor_sede_en_linea_cop ?? 0)} = ${pesos(cuenta.total_cop)}` : ""}.
                {cuenta.descuento_pct > 0 ? ` Con ${cuenta.sedes} sedes en uso, cada una con el ${cuenta.descuento_pct} % menos.` : ""}
                {sinCobrar.length > 0 ? ` ${sinCobrar.join(", ")} no se ${sinCobrar.length === 1 ? "cobra" : "cobran"}: no ${sinCobrar.length === 1 ? "está" : "están"} en uso.` : ""}
                {` Se cuenta el ${primero} con las sedes en uso ese día.`}
              </div>
            </>
          )}
        </div>
      )}
      <div className="sp-mut" style={{ marginTop: 6 }}>
        Cada cuenta cobra sólo las sedes en uso (con contratos, reservas o planogramas publicados) el día que sale. Lo ya
        pagado de un mes no se devuelve.
      </div>
      <div className="sp-mut" style={{ marginTop: 4 }} data-planogramas-se-cobran>
        Importante: una sede con un planograma publicado sigue en uso todos los meses, aunque nadie lo toque, y se cobra.
        Para dejar de pagarla, retíralo en Planogramas › «Distribuir la cara» › «Más» › «Retirar el planograma
        publicado» (lo hace quien administra); la versión no se borra y se puede volver a publicar.
      </div>
    </div>
  );
}

/** La cuenta de cobro con un renglón por sede en uso (dibujo 7). */
export function CuentaPorSedes({ cuenta }: { cuenta: CuentaPorSede }) {
  const unidad = cuenta.valor_sede_en_linea_cop ?? cuenta.valor_sede_transferencia_cop;
  return (
    <div style={{ borderTop: "1px solid var(--line-soft)", marginBottom: 6 }} data-cuenta-por-sede data-plata>
      {cuenta.detalle.map((d) => (
        <div key={d.sede} className="cc-ren" data-renglon-sede={d.sede}>
          <span>{d.sede} · en uso ({usoEnPalabras(d)})</span><b>{pesos(unidad)}</b>
        </div>
      ))}
      <div className="cc-ren tot">
        <span>Total · {cuenta.sedes_en_uso} {cuenta.sedes_en_uso === 1 ? "sede" : "sedes"} en uso × {pesos(unidad)}
          {cuenta.descuento_pct > 0 ? ` (con el ${cuenta.descuento_pct} % por ${cuenta.sedes_en_uso} sedes)` : ""}</span>
        <b>{pesos(cuenta.total_cop)}</b>
      </div>
      {cuenta.descuento_transferencia_cop > 0 && (
        <div className="cc-ren">
          <span>Si pagas por transferencia: descuento {cuenta.sedes_en_uso} × {pesos(cuenta.descuento_transferencia_cop / Math.max(cuenta.sedes_en_uso, 1))}</span>
          <b>− {pesos(cuenta.descuento_transferencia_cop)}</b>
          <span className="m">Por transferencia pagas <b>{pesos(cuenta.total_cop - cuenta.descuento_transferencia_cop)}</b>.</span>
        </div>
      )}
      {cuenta.ya_pagado.map((y) => (
        <div key={`${y.sede}-${y.periodo}`} className="cc-ren">
          <span>
            Ya pagado, no entra en esta cuenta: {y.sede} agregada el {fechaLarga(y.desde ?? "")}
            {y.mitad ? " con el 50 %" : ""}{y.numero_cuenta ? ` (${y.numero_cuenta}${y.medio === "en_linea" ? ", en línea" : ""})` : ""}
          </span>
          <b>{pesos(y.monto_cop)}</b>
        </div>
      ))}
      <div className="sp-mut" style={{ marginTop: 6 }}>
        Cada cuenta cobra sólo las sedes en uso (con contratos, reservas o planogramas publicados) el día que sale.
      </div>
    </div>
  );
}
