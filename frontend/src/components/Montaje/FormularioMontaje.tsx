import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ChevronLeft, CloudOff, FileText, Image as ImageIcon, MapPin, Maximize2, X } from "lucide-react";
import { describeError } from "../../api/client";
import type { MountConfirmation, MountMotivo } from "../../api/mounts";
import MiniMapa, { describirUbicacion } from "../MiniMapa/MiniMapa";
import { prepararFoto, MAX_SUBIDA } from "../../utils/foto";
import { isDoubleGondola, type UnifiedFixture } from "../../types/fixtures";
import { codigoParaLeer } from "../../utils/codigoParaLeer";
import type { DibujoDeMontaje } from "../../api/montaje";
import MiZonaEnLaCara from "./MiZonaEnLaCara";
import VisorDeImagen from "./VisorDeImagen";
import "./formulario.css";
import {
  borrarBorrador, claveDeBorrador, cuandoSeGuardo, esErrorDeRed, guardarBorrador, leerBorrador, type BorradorDeMontaje,
} from "../../utils/borradorDeMontaje";

/**
 * La única pregunta del montaje: ¿lo montaste?
 *
 * Vive acá y no dentro de una pantalla porque hay DOS puertas al mismo acto —el
 * tablero, con sesión, y el enlace firmado que la mercaderista recibe por
 * correo— y las reglas de qué es un reporte válido tienen que ser una sola. Con
 * dos copias, la que se olvide de exigir la foto es justo la que usa quien
 * monta.
 *
 * Lo que cambia entre las dos puertas entra por props: a dónde se manda el
 * reporte, de dónde sale la planometría y si hay una lista a la que volver.
 *
 * Sin señal (2026-10-28): si el envío falla por la red, el reporte —con la
 * foto— queda guardado en el equipo (`utils/borradorDeMontaje`) y se manda
 * solo cuando vuelve la señal; si la página se cierra, al volver a abrir el
 * enlace se ofrece «Mandar ahora» o «Descartar». Un «no» del servidor (el
 * enlace venció, el contrato cambió) no se guarda: guardarlo no lo arregla.
 *
 * Los textos dicen «equipo» y «conexión», no «teléfono» y «señal»: el mismo
 * formulario se abre en el computador (Montajes, con cuenta), y «quedó
 * guardado en este teléfono» ahí no se entendía (recorrido de los manuales,
 * 2026-11-20).
 */

/** El espacio que hay que montar, tal como lo muestra el formulario. */
export interface EspacioAMontar {
  /** `SEDE-CODIGO`: el mismo que viaja en el enlace del correo y el que se
   *  reporta. El nombre corto se repite entre sedes y no sirve de llave. */
  code: string;
  /** Lo que se le muestra a quien monta: `PUN-01`, no `NAVE-PUN-01`. */
  corto: string;
  /** El código del MUEBLE en el plano, sin el sufijo de cara. La cara B se
   *  reporta como `PUN-01-B` pero en el plano no hay dos muebles: hay uno con
   *  dos caras, y es ese el que hay que señalar. */
  fixtureCode: string;
  sede: string;
  label: string;
  marca: string;
  proveedor: string;
  desde: string;
  hasta: string;
  /** El mueble tiene dos caras: el código se escribe con la letra de la cara
   *  («GON-02·A·PC1»). Sin saberlo, lo dice el plano (`vecinos`). */
  doble?: boolean;
  /** Vender por partes: qué parte del mueble es, dicho para quien la arma
   *  («Puerta 2 de 3, contando de izquierda a derecha mirando el frente»).
   *  Sin esto, el mueble o la cara entera. */
  parte?: string | null;
}

/** La planometría, ya resuelta a algo que un `<img>` puede abrir. */
export interface PlanoDelEspacio {
  url: string;
  tipo: string;
}

/** Lo que el formulario reporta. El espacio no va acá a propósito: por el
 *  enlace firmado lo pone el servidor desde el token, no el cliente. */
export interface DatosReporte {
  estado: "montado" | "no_montado";
  motivo?: MountMotivo;
  nota?: string;
  reportadoPor?: string;
  foto: File | null;
}

const MOTIVOS: { id: MountMotivo; label: string }[] = [
  { id: "sin_material", label: "El proveedor no entregó el material" },
  { id: "sin_producto", label: "No llegó el producto" },
  { id: "espacio_ocupado", label: "El espacio está ocupado por otra cosa" },
  { id: "otro", label: "Otro motivo" },
];

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function fecha(iso: string, conAño: boolean): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `${d} ${MESES[m - 1]}${conAño ? ` ${y}` : ""}` : iso;
}

/** «Del 1 oct al 31 dic 2026»; si cruza de año, el año en las dos puntas:
 *  «Del 1 nov 2026 al 31 ene 2027». */
function rangoDeFechas(desde: string, hasta: string): string {
  if (!desde && !hasta) return "";
  if (!hasta) return `Desde el ${fecha(desde, true)}`;
  if (!desde) return `Hasta el ${fecha(hasta, true)}`;
  const cruza = desde.slice(0, 4) !== hasta.slice(0, 4);
  return `Del ${fecha(desde, cruza)} al ${fecha(hasta, true)}`;
}


export default function FormularioMontaje({
  item, vecinos, plano, dibujo, donde: dondeDelServidor, quienReporta, onEnviar, onCancel, onSaved, onDescartado,
  scrollPropio = true, modoInicial = null,
}: {
  /** La respuesta ya elegida al abrir: «No pude» desde «No coincide con la
   *  tienda» de la ficha (2026-11-24). Se puede cambiar como siempre. */
  modoInicial?: "montado" | "no_montado" | null;
  item: EspacioAMontar;
  /** Todos los muebles de la sede: el plano necesita el contexto, no solo el destino. */
  vecinos: UnifiedFixture[];
  /** Cómo debe quedar armada la exhibición, si el proveedor la mandó.
   *
   *  Llega resuelta como URL y no como id: los dos caminos la sirven desde
   *  endpoints distintos —el tablero por contrato, el enlace firmado por su
   *  propio token— y el formulario no tiene por qué saber cuál de los dos lo
   *  está usando. */
  plano?: PlanoDelEspacio | null;
  /** Una participación de cara con la distribución confirmada: SU zona sobre
   *  la cara, ya filtrada por el servidor (fase 2 · G1). Sólo la pasa la
   *  pantalla del enlace (`pages/Montaje.tsx`); el tablero no, y sin esto la
   *  tarjeta no sale. */
  dibujo?: DibujoDeMontaje | null;
  /** La frase de ubicación del servidor. Sólo se usa si el plano no se puede
   *  dibujar: cuando sí, la calcula MiniMapa con la misma regla. */
  donde?: string | null;
  /** Quién reporta, cuando hay sesión con cuenta propia: el servidor guarda
   *  esa cuenta y no hace falta escribir el nombre (2026-10-02). Sin cuenta
   *  —el enlace del correo— se sigue pidiendo «Tu nombre». */
  quienReporta?: string | null;
  /** Quién guarda el reporte. El tablero manda el suyo con sesión; el enlace
   *  del correo, con su token. Las reglas de qué es un reporte válido son las
   *  mismas y viven acá; a dónde va, no. */
  onEnviar: (datos: DatosReporte) => Promise<MountConfirmation>;
  onCancel?: () => void;
  onSaved: (m: MountConfirmation) => void;
  /** «Descartar» el reporte guardado en el equipo. La pantalla del enlace abre
   *  el formulario sólo por ese reporte cuando el espacio ya estaba reportado,
   *  y al descartarlo vuelve a mostrar el reporte que sí llegó. */
  onDescartado?: () => void;
  /** El formulario tiene su propio desplazamiento (Montajes, adentro del
   *  tablero). Por el enlace se desplaza la página entera: así la barra de
   *  «Confirmar» se pega abajo de la pantalla del celular. */
  scrollPropio?: boolean;
}) {
  const [foto, setFoto] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [quien, setQuien] = useState("");
  const [motivo, setMotivo] = useState<MountMotivo | null>(null);
  const [nota, setNota] = useState("");
  const [modo, setModo] = useState<"montado" | "no_montado" | null>(modoInicial);
  /** La foto se está achicando. Dura menos de un segundo, pero enviar en ese
   *  hueco subiría el archivo sin reducir. */
  const [preparando, setPreparando] = useState(false);
  const galeriaRef = useRef<HTMLInputElement>(null);
  /** La planometría en el visor de la página. */
  const [enGrande, setEnGrande] = useState(false);
  const cerrarVisor = useCallback(() => setEnGrande(false), []);
  /** «Dónde queda»: de cerca (lo que se usa frente al pasillo) o la tienda. */
  const [vistaMapa, setVistaMapa] = useState<"cerca" | "tienda">("cerca");
  const enviandoRef = useRef(false);

  // El mueble puede no estar en el layout: un contrato guardado sobre un
  // espacio que después se borró del plano deja el reporte válido pero sin
  // dónde dibujarlo. Mejor omitir el mapa que mostrar uno que no señala nada.
  const muebleDelPlano = useMemo(
    () => vecinos.find((f) => f.code.toUpperCase() === item.fixtureCode.trim().toUpperCase()) ?? null,
    [vecinos, item.fixtureCode],
  );
  const tieneMapa = useMemo(
    () => vecinos.some((f) => f.code.toUpperCase() === item.fixtureCode.trim().toUpperCase()),
    [vecinos, item.fixtureCode],
  );
  // El mueble de la zona, para las guías de sus entrepaños (sólo geometría:
  // los vecinos llegan sin nada comercial). Sin él, el dibujo va sin guías.
  const muebleDeLaZona = useMemo(
    () => (dibujo ? vecinos.find((f) => f.code.toUpperCase() === item.fixtureCode.trim().toUpperCase()) ?? null : null),
    [dibujo, vecinos, item.fixtureCode],
  );
  const ubicacion = useMemo(
    () => (tieneMapa ? describirUbicacion(vecinos, item.fixtureCode) : null) ?? dondeDelServidor ?? null,
    [tieneMapa, vecinos, item.fixtureCode, dondeDelServidor],
  );
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  /** El reporte de este montaje, guardado en el equipo: el de una visita
   *  anterior (`pendiente`, todavía no está en el formulario) o el que no
   *  pudo salir recién (`sinSenal`: cuándo se guardó). */
  const clave = claveDeBorrador(item);
  const [pendiente, setPendiente] = useState<BorradorDeMontaje | null>(null);
  const [sinSenal, setSinSenal] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void leerBorrador(clave).then((b) => { if (vivo) setPendiente(b); });
    return () => { vivo = false; };
  }, [clave]);

  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);

  async function elegirFoto(f: File | null) {
    if (vista) URL.revokeObjectURL(vista);
    if (!f) {
      setFoto(null);
      setVista(null);
      return;
    }
    // Se muestra la vista previa del archivo ORIGINAL: es instantánea y es lo
    // que la persona acaba de ver por la cámara. La reducción corre detrás.
    const vistaNueva = URL.createObjectURL(f);
    setVista(vistaNueva);
    setPreparando(true);
    setError("");
    try {
      const lista = await prepararFoto(f);
      if (lista.size > MAX_SUBIDA) {
        // Se limpia también la vista previa. Dejarla puesta mostraba la foto en
        // pantalla mientras la app insistía en que faltaba: parece un error de
        // la aplicación y no hay forma de darse cuenta de qué pasó.
        URL.revokeObjectURL(vistaNueva);
        setFoto(null);
        setVista(null);
        setError(
          "No se pudo achicar esta foto y pesa más de lo que el servidor acepta. " +
          "Tómala otra vez con la cámara en vez de elegirla de la galería, o elige una más liviana.",
        );
        return;
      }
      setFoto(lista);
    } finally {
      setPreparando(false);
    }
  }

  async function enviar() {
    if (!modo) return;
    // Ref y no estado: `enviando` es el MISMO valor de closure con el que se
    // calculó `disabled` en el render, así que dos toques seguidos antes del
    // siguiente render pasaban los dos, subían la foto dos veces por datos
    // móviles y creaban dos reportes del mismo montaje.
    if (enviandoRef.current) return;
    if (modo === "no_montado" && !motivo) {
      setError("Elige qué pasó.");
      return;
    }
    // El servidor también lo exige. Acá se repite para no gastarle al
    // mercaderista una subida y una espera para decirle que falta la foto.
    if (preparando) {
      setError("La foto se está preparando, un segundo.");
      return;
    }
    if (modo === "montado" && !foto) {
      setError("Falta la foto. Es la prueba de que la exhibición quedó armada.");
      return;
    }
    await mandar({
      estado: modo,
      motivo: modo === "no_montado" ? motivo! : undefined,
      nota: nota.trim() || undefined,
      reportadoPor: quienReporta ? undefined : quien.trim() || undefined,
      foto,
    });
  }

  /** Manda el reporte. Si no hay señal, lo guarda en el equipo. */
  async function mandar(datos: DatosReporte) {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    setError("");
    try {
      const saved = await onEnviar(datos);
      void borrarBorrador(clave);
      setSinSenal(null);
      onSaved(saved);
    } catch (e: any) {
      if (esErrorDeRed(e)) {
        const guardado = new Date().toISOString();
        const ok = await guardarBorrador(clave, {
          estado: datos.estado, motivo: datos.motivo, nota: datos.nota, quien: datos.reportadoPor,
          foto: datos.foto, fotoNombre: datos.foto?.name, guardado,
        });
        if (ok) setSinSenal(guardado);
        else setError("Sin conexión. Este navegador no deja guardar el reporte: no cierres esta página y vuelve a intentar.");
        enviandoRef.current = false;
        setEnviando(false);
        return;
      }
      // Un tiempo agotado no trae `detail`, y "No se pudo completar la
      // operación" no le dice a nadie qué hacer. Acá sí: reintentar sirve,
      // y el formulario quedó lleno.
      const timeout = e?.code === "ECONNABORTED" || /timeout/i.test(e?.message ?? "");
      setError(
        timeout
          ? "La subida tardó demasiado. Busca mejor señal y vuelve a intentar: no se perdió nada."
          : describeError(e),
      );
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  // Volvió la señal: el reporte guardado se manda solo.
  const reintentar = useRef<() => void>(() => {});
  reintentar.current = () => { void enviar(); };
  useEffect(() => {
    if (!sinSenal) return;
    const alVolver = () => reintentar.current();
    window.addEventListener("online", alVolver);
    return () => window.removeEventListener("online", alVolver);
  }, [sinSenal]);

  /** «Mandar ahora» del reporte de una visita anterior: vuelve al formulario
   *  tal como quedó y sale. */
  function mandarPendiente(b: BorradorDeMontaje) {
    const archivo = b.foto
      ? new File([b.foto], b.fotoNombre || "foto.jpg", { type: b.foto.type || "image/jpeg" })
      : null;
    if (vista) URL.revokeObjectURL(vista);
    setVista(archivo ? URL.createObjectURL(archivo) : null);
    setFoto(archivo);
    setModo(b.estado);
    setMotivo(b.motivo ?? null);
    setNota(b.nota ?? "");
    setQuien(b.quien ?? "");
    setPendiente(null);
    setSinSenal(b.guardado);
    void mandar({
      estado: b.estado, motivo: b.motivo, nota: b.nota,
      reportadoPor: quienReporta ? undefined : b.quien, foto: archivo,
    });
  }

  const campo: React.CSSProperties = {
    width: "100%", padding: "10px 12px", minHeight: 44, borderRadius: "var(--r-md)",
    border: "1px solid var(--line)", background: "var(--surface-2)",
    color: "var(--ink-1)", fontSize: 16, fontFamily: "inherit", outline: "none",
  };

  /** Hay referencia (planometría, zona o mapa): en el computador, dos columnas. */
  const conRef = !!plano || !!dibujo || tieneMapa;

  return (
    <div className={`fm${scrollPropio ? " fm-scroll" : ""}`} data-formulario-montaje>
      <div className={`fm-grid${conRef ? " con-ref" : ""}`}>
      {/* Sólo cuando hay a dónde volver. Por el enlace del correo se entra
          directo a este espacio: un "Volver" ahí no lleva a ninguna parte. */}
      {onCancel && (
        <button type="button" className="fm-volver" onClick={onCancel}>
          <ChevronLeft size={16} aria-hidden /> Volver
        </button>
      )}

      {/* El espacio, la pregunta y «Confirmar»: en el computador, la columna
          de la derecha; en el celular sus partes se ordenan con la referencia
          en el medio (`order`, `formulario.css`). */}
      <div className="fm-lado">
      <div className="fm-top fm-tarjeta" style={{ padding: 14 }}>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-3)" }}>
          {item.sede} · {codigoParaLeer(item.corto, item.doble ?? (muebleDelPlano ? isDoubleGondola(muebleDelPlano) : false))}
        </div>
        {/* Cuál puerta, contada desde dónde: con tres puertas iguales, es lo
            único que evita armar la exhibición en la equivocada. */}
        {item.parte && (
          <div data-parte-a-montar style={{ fontSize: 13.5, fontWeight: 700, color: "var(--accent-700)", marginTop: 4 }}>
            {item.parte}
          </div>
        )}
        <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2, letterSpacing: "-0.02em" }}>
          {item.proveedor || "Sin proveedor"}
        </div>
        <div style={{ fontSize: 13.5, color: "var(--ink-2)", marginTop: 2 }}>
          {item.marca && <>{item.marca} · </>}{item.label}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--ink-3)", marginTop: 6 }}>
          {rangoDeFechas(item.desde, item.hasta)}
        </div>
      </div>

      {/* El reporte que no llegó va primero: el trabajo ya está hecho, falta
          mandarlo, y es lo que se ve al abrir el enlace otra vez. */}
      {pendiente && (
        <div role="status" data-reporte-guardado className="fm-pend"
          style={{
            display: "grid", gap: 10, marginBottom: 16, padding: 14, borderRadius: "var(--r-lg)",
            background: "var(--entra-suave)", border: "1px solid var(--entra-borde)", color: "var(--ink-1)",
          }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 700 }}>
            <CloudOff size={17} aria-hidden style={{ color: "var(--entra-txt)" }} /> Tienes un reporte sin mandar
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 1.45, color: "var(--ink-2)" }}>
            «{pendiente.estado === "montado" ? "Lo monté" : "No pude"}»
            {pendiente.foto ? " · con foto" : ""}
            {pendiente.quien ? ` · ${pendiente.quien}` : ""} · guardado {cuandoSeGuardo(pendiente.guardado)} ·
            todavía no llegó al sistema.
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {/* En tinta y no amarillo: el amarillo de esta pantalla es
                «Confirmar» (uno por pantalla, `probar-tema`). */}
            <button type="button" onClick={() => mandarPendiente(pendiente)} disabled={enviando}
              style={{
                flex: 1, minHeight: 46, borderRadius: "var(--r-lg)", fontSize: 15, fontWeight: 700, fontFamily: "inherit",
                cursor: "pointer", border: "none", background: "var(--ink-1)", color: "var(--surface)",
              }}>
              {enviando ? "Enviando…" : "Mandar ahora"}
            </button>
            <button type="button" onClick={() => { void borrarBorrador(clave); setPendiente(null); onDescartado?.(); }} disabled={enviando}
              style={{
                minHeight: 46, padding: "0 16px", borderRadius: "var(--r-lg)", fontSize: 15, fontWeight: 600,
                fontFamily: "inherit", cursor: "pointer", border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink-2)",
              }}>
              Descartar
            </button>
          </div>
        </div>
      )}

      <div className="fm-accion">
      {/* La pregunta, en botones grandes para el pulgar */}
      <div className="fm-pregunta" role="group" aria-label="¿Lo montaste?">
        {([
          { id: "montado" as const, label: "Lo monté", icon: <Check size={17} aria-hidden /> },
          { id: "no_montado" as const, label: "No pude", icon: <X size={17} aria-hidden /> },
        ]).map((b) => (
          <button key={b.id} type="button" data-modo={b.id} aria-pressed={modo === b.id}
            onClick={() => { setModo(b.id); setError(""); }}>
            {b.icon} {b.label}
          </button>
        ))}
      </div>

      {modo === "no_montado" && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-2)", marginBottom: 7 }}>
            ¿Qué pasó?
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {MOTIVOS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={motivo === m.id}
                onClick={() => { setMotivo(m.id); setError(""); }}
                style={{
                  textAlign: "left", padding: "11px 12px", minHeight: 44, borderRadius: "var(--r-md)",
                  fontSize: 14, fontFamily: "inherit", cursor: "pointer",
                  border: `1px solid ${motivo === m.id ? "var(--accent)" : "var(--line)"}`,
                  background: motivo === m.id ? "var(--accent-50)" : "var(--surface)",
                  color: motivo === m.id ? "var(--accent-700)" : "var(--ink-1)",
                  fontWeight: motivo === m.id ? 600 : 400,
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {modo && (
        <>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-2)", marginBottom: 7 }}>
              Foto {modo === "montado" ? "del espacio armado" : "de cómo quedó"}
              <span style={{ fontWeight: 400, color: modo === "montado" ? "var(--accent-700)" : "var(--ink-3)" }}>
                {modo === "montado" ? " · obligatoria" : " · opcional"}
              </span>
            </div>
            {/* Dos entradas separadas a propósito. `capture` manda a la
                cámara de una, que es el camino rápido; pero en Android saca la
                opción de galería, y con la foto obligatoria eso deja atrapado
                a quien ya la tomó antes — por ejemplo cuando montó sin señal y
                volvió a reportar más tarde. */}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: "none" }}
              onChange={(e) => elegirFoto(e.target.files?.[0] ?? null)}
            />
            <input
              ref={galeriaRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => elegirFoto(e.target.files?.[0] ?? null)}
            />
            {vista ? (
              <div style={{ position: "relative" }}>
                <img
                  src={vista}
                  alt="Foto del montaje"
                  style={{
                    width: "100%", maxHeight: 260, objectFit: "cover",
                    borderRadius: "var(--r-lg)", border: "1px solid var(--line)", display: "block",
                  }}
                />
                <button type="button" className="fm-quitar" onClick={() => elegirFoto(null)} aria-label="Quitar foto">
                  <X size={18} aria-hidden />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                style={{
                  width: "100%", minHeight: 92, display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center", gap: 6,
                  borderRadius: "var(--r-lg)",
                  border: `1.5px dashed ${modo === "montado" ? "var(--accent-200)" : "var(--line-strong)"}`,
                  background: modo === "montado" ? "var(--accent-50)" : "var(--surface-2)",
                  color: modo === "montado" ? "var(--accent-700)" : "var(--ink-2)",
                  fontSize: 14, fontFamily: "inherit", cursor: "pointer",
                }}
              >
                <Camera size={22} aria-hidden />
                {preparando ? "Preparando…" : "Tomar foto"}
              </button>
            )}
            <button type="button" className="fm-galeria" onClick={() => galeriaRef.current?.click()}>
              {vista ? "Cambiar por otra de la galería" : "o elegir una de la galería"}
            </button>
          </div>

          {quienReporta ? (
            <div style={{ marginBottom: 12, fontSize: 12.5, color: "var(--ink-3)" }}>
              Reporta <span style={{ fontWeight: 600, color: "var(--ink-2)" }}>{quienReporta}</span>
            </div>
          ) : (
            <label style={{ display: "block", marginBottom: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 }}>
                Tu nombre
              </div>
              <input
                type="text"
                value={quien}
                onChange={(e) => setQuien(e.target.value)}
                placeholder="Quién reporta"
                autoComplete="name"
                style={campo}
              />
            </label>
          )}

          <label style={{ display: "block", marginBottom: 12 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-2)", marginBottom: 6 }}>
              Nota <span style={{ fontWeight: 400, color: "var(--ink-3)" }}>· opcional</span>
            </div>
            <textarea
              rows={2}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Algo que haya que saber"
              style={{ ...campo, resize: "none" }}
            />
          </label>

          {error && (
            <div role="alert" style={{ marginBottom: 10, fontSize: 13.5, color: "var(--danger)" }}>{error}</div>
          )}
          {sinSenal && !error && (
            <div role="status" data-sin-senal
              style={{
                display: "grid", gap: 4, marginBottom: 10, padding: "12px 14px", borderRadius: "var(--r-lg)",
                background: "var(--entra-suave)", border: "1px solid var(--entra-borde)", fontSize: 14, lineHeight: 1.45, color: "var(--ink-1)",
              }}>
              <b style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <CloudOff size={16} aria-hidden style={{ color: "var(--entra-txt)" }} /> Sin conexión: tu reporte quedó guardado en este equipo.
              </b>
              <span style={{ color: "var(--ink-2)" }}>
                La foto, tu nombre y la nota no se pierden aunque cierres la página. Se manda solo apenas vuelva la conexión.
              </span>
            </div>
          )}
        </>
      )}
      </div>
      {/* EL botón principal de la pantalla de montaje. «Lo monté» / «No
          pude» de más arriba NO son la acción: son una elección, y siguen
          en tinta con el color del estado en el ícono. La acción que
          cierra el trabajo es ésta, pegada abajo mientras se baja. */}
      {modo && (
        <div className="fm-confirmar" data-barra-confirmar>
          <button
            type="button"
            className="btn-principal"
            onClick={enviar}
            disabled={enviando}
            style={{
              width: "100%", minHeight: 50, borderRadius: "var(--r-lg)",
              fontSize: 16, fontFamily: "inherit",
            }}
          >
            {enviando ? "Enviando…" : sinSenal ? "Reintentar ahora" : "Confirmar"}
          </button>
          <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-3)", textAlign: "center" }}>
            {sinSenal
              ? `Guardado en este equipo ${cuandoSeGuardo(sinSenal)} · todavía no llegó al sistema.`
              : "La fecha y la hora las pone el sistema al recibir el reporte."}
          </p>
        </div>
      )}
      </div>
      {conRef && (
        <div className="fm-ref">
          {/* Cómo debe quedar. Va ARRIBA del mapa y de la cámara: es lo que hay
              que mirar antes de armar, no después. La imagen se abre en un
              visor DENTRO de la página (antes, pelada en otra pestaña). */}
          {plano && (
            <div className="fm-tarjeta" style={{ borderColor: "var(--accent-200)" }}>
              <div className="fm-rotulo" style={{ color: "var(--accent-700)" }}>
                <ImageIcon size={12} aria-hidden /> Así debe quedar
              </div>
              {plano.tipo === "application/pdf" ? (
                <a href={plano.url} target="_blank" rel="noreferrer"
                  style={{
                    display: "flex", alignItems: "center", gap: 9, minHeight: 48, padding: "12px 11px", textDecoration: "none",
                    borderRadius: "var(--r-md)", background: "var(--accent-50)",
                    color: "var(--accent-700)", fontSize: 13.5, fontWeight: 600,
                  }}>
                  <FileText size={17} aria-hidden />
                  Abrir la planometría (PDF)
                </a>
              ) : (
                <button type="button" className="fm-plano" onClick={() => setEnGrande(true)} data-ver-en-grande>
                  <img src={plano.url} alt="Cómo debe quedar la exhibición" />
                  <span><Maximize2 size={13} aria-hidden style={{ marginRight: 5 }} />Toca para verla en grande</span>
                </button>
              )}
            </div>
          )}

          {/* Tu zona en la cara (fase 2 · G1): entre «Así debe quedar» y «Dónde
              queda». Sólo la de quien monta, en gris lo demás; sin distribución
              confirmada no llega `dibujo` y no sale nada. */}
          {dibujo && <MiZonaEnLaCara dibujo={dibujo} mueble={muebleDeLaZona} />}

          {/* Dónde queda. Primero se camina hasta el mueble, después se responde.
              De cerca (el mueble y lo que tiene alrededor, con letra que se
              lee) o la tienda entera; si el destino no aparece en el plano se
              omite entero en vez de mostrar un plano sin señalar nada. */}
          {tieneMapa && (
            <div className="fm-tarjeta" data-donde-queda>
              <div className="fm-rotulo">
                <MapPin size={12} aria-hidden /> Dónde queda
                <span className="fm-rotulo-der fm-vista" role="group" aria-label="Qué mostrar del plano">
                  <button type="button" aria-pressed={vistaMapa === "cerca"} onClick={() => setVistaMapa("cerca")}>Cerca</button>
                  <button type="button" aria-pressed={vistaMapa === "tienda"} onClick={() => setVistaMapa("tienda")}>Toda la tienda</button>
                </span>
              </div>
              <MiniMapa fixtures={vecinos} targetCode={item.fixtureCode} cerca={vistaMapa === "cerca"} altoMax={vistaMapa === "cerca" ? 300 : 360} />
              {ubicacion && (
                <div style={{ fontSize: 13, color: "var(--ink-2)", marginTop: 8, textAlign: "center" }}>
                  {ubicacion}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      </div>
      {enGrande && plano && (
        <VisorDeImagen url={plano.url} titulo={`Así debe quedar · ${codigoParaLeer(item.corto, item.doble ?? (muebleDelPlano ? isDoubleGondola(muebleDelPlano) : false))}`} onCerrar={cerrarVisor} />
      )}
    </div>
  );
}
