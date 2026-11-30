import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Download, KeyRound, Plug } from "lucide-react";
import { describeError } from "../../api/client";
import {
  bajarColeccion, cuando, diaCorto, generarLlave, getTarjeta, miles, revocarLlave, type Tarjeta,
} from "../../api/integracion";
import { useAuthStore } from "../../store/authStore";
import { useIntegracion } from "../../store/integracionStore";
import { abrirActivarElPlan } from "../Plan/usePlan";
import "./integracion.css";

/**
 * Ajustes › Cuenta › «Integraciones» (2026-11-26; dibujos 5a y 5b, con el modelo
 * que pidió el dueño: «conectar cualquier ERP»). RECABRA no pide credenciales
 * del ERP: GENERA una llave de su propia API y el ERP la usa para mandar los
 * productos y las ventas y recoger los cobros. No hay «Enviar»: el ERP recoge
 * y contesta.
 *
 * Sólo el DUEÑO (el servidor lo exige: `require_owner`). Con la integración
 * apagada la tarjeta pide una vez, recibe 404 y no dibuja nada.
 *
 * **En plan gratis** (2026-11-26: la integración es del plan pago, sin costo
 * aparte) se ve igual y lo explica: no ofrece generar una llave sino «Activar
 * el plan». Las llaves de antes (quien bajó de pago a gratis) se ven, dicen que
 * no sirven hasta volver a pago, y se pueden revocar.
 */
export default function TarjetaDeIntegraciones({ titulo, incrustada = false }: {
  titulo: React.CSSProperties;
  /** Dentro de «Integraciones» con el conector Siesa (2026-11-30): sólo la
   *  caja, sin el título ni la nota, que ya están arriba del camino. */
  incrustada?: boolean;
}) {
  const token = useAuthStore((s) => s.token);
  const recargarDisponible = useIntegracion((s) => s.cargar);
  const [t, setT] = useState<Tarjeta | null>(null);
  const [apagada, setApagada] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [haciendo, setHaciendo] = useState(false);
  const [nueva, setNueva] = useState<{ nombre: string; llave: string } | null>(null);
  const [copiada, setCopiada] = useState<"llave" | "api" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const leer = useCallback(() => {
    getTarjeta()
      .then((x) => { setT(x); setError(null); })
      .catch((e) => {
        const st = (e as { response?: { status?: number } })?.response?.status;
        if (st === 404 || st === 403) setApagada(true);
        else setError(describeError(e, "No se pudo leer la integración: prueba de nuevo en un rato."));
      });
  }, []);
  useEffect(() => { leer(); }, [leer]);

  if (apagada) return null;
  if (!t) {
    return error ? (
      <div className="aj-bloque" data-bloque-ajustes="integraciones">
        <div style={titulo}>Integraciones</div>
        <p className="aj-error" role="alert">{error}</p>
      </div>
    ) : null;
  }

  const gratis = t.plan === "gratis";
  const usada = t.llaves.some((l) => l.ultimo_uso_en);
  const usoMasReciente = t.llaves.map((l) => l.ultimo_uso_en).filter(Boolean).sort().pop() ?? null;
  const r = t.recibido;

  async function generar() {
    const limpio = nombre.trim();
    if (!limpio || haciendo) { setAviso("Ponle un nombre a la llave: «ERP», «Pruebas en Postman»…"); return; }
    setHaciendo(true);
    setAviso(null);
    try {
      const g = await generarLlave(limpio);
      setNueva({ nombre: g.nombre, llave: g.llave });
      setNombre("");
      setCopiada(null);
      leer();
      recargarDisponible(token, true);
    } catch (e) {
      setAviso(describeError(e, "No se pudo generar la llave."));
    } finally {
      setHaciendo(false);
    }
  }

  async function revocar(id: number, cual: string) {
    if (!confirm(`¿Revocar la llave «${cual}»? Lo que la use deja de funcionar en ese momento y no tiene vuelta atrás: para volver a conectarlo, genera otra.`)) return;
    try {
      await revocarLlave(id);
      if (nueva && t?.llaves.find((l) => l.id === id)?.nombre === nueva.nombre) setNueva(null);
      setAviso(`Llave «${cual}» revocada.`);
      leer();
      recargarDisponible(token, true);
    } catch (e) {
      setAviso(describeError(e, "No se pudo revocar la llave."));
    }
  }

  async function copiar(texto: string, que: "llave" | "api") {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiada(que);
    } catch {
      setAviso("No se pudo copiar: selecciónala y cópiala a mano.");
    }
  }

  async function coleccion() {
    try {
      const blob = await bajarColeccion();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "recabra.postman_collection.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setAviso(describeError(e, "No se pudo descargar la colección."));
    }
  }

  const productos = r.productos.activos > 0
    ? { cifra: `${miles(r.productos.activos)} producto${r.productos.activos === 1 ? "" : "s"}`, nota: `el último llegó ${cuando(r.productos.ultimo_recibido_en)}` }
    : { cifra: "Todavía ninguno", nota: "llegan con PUT /productos" };
  const ventas = r.ventas.ultima_fecha
    ? { cifra: `Ventas hasta el ${diaCorto(r.ventas.ultima_fecha)}`, nota: `recibidas ${cuando(r.ventas.ultimo_recibido_en)}` }
    : { cifra: "Todavía ninguna", nota: "llegan con PUT /ventas" };
  const c = r.cobros_del_mes;
  const cobros = {
    cifra: c.registrados > 0 ? `${c.registrados} registrado${c.registrados === 1 ? "" : "s"} este mes` : "Ninguno registrado este mes",
    nota: c.rechazados > 0 ? `${c.rechazados} rechazado${c.rechazados === 1 ? "" : "s"} · míralo en Indicadores › Contratos` : "tu ERP los recoge con GET /cobros",
    alerta: c.rechazados > 0,
  };

  const caja = (
      <div className="int-caja" data-integraciones={incrustada ? "" : undefined}>
        <div className="int-cab">
          <span className="int-ico" aria-hidden><Plug size={16} strokeWidth={1.75} /></span>
          <div className="int-cab-txt">
            <b>Tu ERP</b>
            <span>El sistema de inventario, ventas y contabilidad de tu supermercado</span>
          </div>
          <div className="int-cab-der">
            {gratis
              ? <span className="int-chip" data-estado-conexion="plan-pago">Del plan pago</span>
              : usada
              ? <span className="int-chip ok" data-estado-conexion="conectado"><Check size={13} aria-hidden /> Conectado</span>
              : <span className="int-chip" data-estado-conexion="sin-conectar">Sin conectar</span>}
            {usoMasReciente && <small>último pedido {cuando(usoMasReciente)}</small>}
          </div>
        </div>

        {gratis && (
          <p className="aj-nota" style={{ margin: 0 }} data-integracion-plan-gratis>
            La integración con el ERP es del plan pago, sin costo aparte. Con el plan activo generas aquí la llave
            con la que tu ERP manda los productos y las ventas y recoge lo que se le cobra a cada proveedor.
            {t.llaves.length > 0 && " Tus llaves no se borraron: no sirven mientras el plan esté en gratis y vuelven a servir al activarlo. Puedes revocarlas."}
          </p>
        )}

        {!gratis && t.llaves.length === 0 && !nueva && (
          <p className="aj-nota" style={{ margin: 0 }}>
            Tu ERP se conecta con una llave que generas aquí. Entrégala a quien administra el ERP en tu empresa (o a
            quien lo integre): con ella manda los productos y las ventas y recoge lo que se le cobra a cada
            proveedor. Puedes probarla primero en Postman.
          </p>
        )}

        {nueva && (
          <div className="int-nueva" role="status" data-llave-nueva>
            <p><b>Llave «{nueva.nombre}» generada.</b> Cópiala ahora y guárdala en un lugar seguro: no se vuelve a mostrar.
              Quien la tenga puede mandar datos a RECABRA en nombre de tu supermercado.</p>
            <code className="int-mono" data-la-llave>{nueva.llave}</code>
            <div className="aj-acciones" style={{ marginTop: 0 }}>
              <button type="button" className="aj-btn principal" onClick={() => void copiar(nueva.llave, "llave")}>
                {copiada === "llave" ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                {copiada === "llave" ? "Copiada" : "Copiar la llave"}
              </button>
              <button type="button" className="aj-btn" onClick={() => setNueva(null)}>Listo, ya está guardada</button>
            </div>
          </div>
        )}

        <div className="int-dir">
          <span style={{ fontSize: "var(--t-xs)", color: "var(--ink-2)", fontWeight: 500 }}>Dirección de la API</span>
          <code data-direccion-api>{t.api}</code>
          <button type="button" className="aj-btn" style={{ height: 28 }} onClick={() => void copiar(t.api, "api")}>
            {copiada === "api" ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
            {copiada === "api" ? "Copiada" : "Copiar"}
          </button>
        </div>

        <div className="int-filas" data-lo-recibido>
          <div className="int-fila" data-fila="productos">
            <div><b>Productos</b><span>Para buscar el producto de tu ERP al planificar una cara.</span></div>
            <div className="der"><b>{productos.cifra}</b><span>{productos.nota}</span></div>
          </div>
          <div className="int-fila" data-fila="ventas">
            <div><b>Ventas</b><span>Para los contratos que se cobran por % de las ventas.</span></div>
            <div className="der"><b>{ventas.cifra}</b><span>{ventas.nota}</span></div>
          </div>
          <div className="int-fila" data-fila="cobros">
            <div><b>Cobros</b><span>Tu ERP recoge lo que se le cobra a cada proveedor y contesta con su documento.</span></div>
            <div className="der"><b>{cobros.cifra}</b><span className={cobros.alerta ? "alerta" : undefined}>{cobros.nota}</span></div>
          </div>
        </div>

        {t.llaves.length > 0 && (
          <div>
            <div style={{ fontSize: "var(--t-xs)", fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 }}>
              Llaves ({t.llaves.length} de {t.tope})
            </div>
            <ul className="int-llaves" data-llaves>
              {t.llaves.map((l) => (
                <li key={l.id} data-llave={l.nombre}>
                  <KeyRound size={15} strokeWidth={1.75} aria-hidden style={{ color: "var(--ink-3)", flexShrink: 0 }} />
                  <div>
                    <b>{l.nombre}</b><span className="int-mono" style={{ padding: "1px 6px" }}>{l.pista}</span>
                    <small>Creada {cuando(l.creada_en)} · {l.ultimo_uso_en ? `último uso ${cuando(l.ultimo_uso_en)}` : "sin usar todavía"}</small>
                  </div>
                  <button type="button" className="aj-btn" style={{ color: "var(--ocupado-txt)" }} onClick={() => void revocar(l.id, l.nombre)}
                    aria-label={`Revocar la llave ${l.nombre}`}>
                    Revocar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="int-pie">
          {gratis ? (
            <button type="button" className="aj-btn principal" onClick={abrirActivarElPlan} data-activar-desde-integraciones>
              <KeyRound size={14} aria-hidden /> Activar el plan
            </button>
          ) : t.llaves.length < t.tope ? (
            <form className="int-generar" onSubmit={(e) => { e.preventDefault(); void generar(); }}>
              <label>
                Nombre de la llave
                <input className="aj-campo" value={nombre} maxLength={60} placeholder="ERP, Pruebas en Postman…"
                  onChange={(e) => setNombre(e.target.value)} style={{ width: 220 }} />
              </label>
              <button type="submit" className="aj-btn principal" disabled={haciendo}>
                <KeyRound size={14} aria-hidden /> {haciendo ? "Generando…" : "Generar una llave"}
              </button>
            </form>
          ) : (
            <p className="aj-nota" style={{ margin: 0 }}>Tienes {t.tope} llaves: revoca una que no uses para generar otra.</p>
          )}
          <button type="button" className="aj-btn" onClick={() => void coleccion()} data-coleccion-postman>
            <Download size={14} aria-hidden /> Descargar la colección de Postman
          </button>
        </div>
        {aviso && <p className="aj-ok" role="status" style={{ margin: 0, color: "var(--ink-2)" }}>{aviso}</p>}
      </div>
  );
  if (incrustada) return caja;
  return (
    <div className="aj-bloque" data-bloque-ajustes="integraciones" data-integraciones>
      <div style={titulo}>Integraciones</div>
      <p className="aj-nota">Conecta RECABRA con el sistema de tu supermercado para no escribir dos veces lo mismo.</p>
      {caja}
    </div>
  );
}
