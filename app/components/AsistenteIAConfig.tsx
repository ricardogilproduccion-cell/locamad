"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, KeyRound, LoaderCircle, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";
import { ErrorIA, PROVEEDORES, claveValida, enmascarar, modeloValido, probarConexionIA, type ConfigIA, type ProveedorIA } from "@/lib/asistente-ia";
import CampoContrasena from "./CampoContrasena";
import { useIdioma } from "./IdiomaContexto";

const campo = "h-10 w-full min-w-0 rounded-md border border-[#D6D3D1]/70 bg-white px-3 text-sm text-[#111111] outline-none focus:border-[#14362B]";
const secundario = "flex h-10 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-4 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:opacity-40";
const principal = "flex h-10 items-center gap-1.5 rounded-full bg-[#14362B] px-5 text-sm font-semibold text-white hover:bg-[#0E271F] disabled:opacity-40";

/** Configuración del Asistente IA: proveedor, clave propia y modelo. La clave solo se guarda en este navegador. */
export default function AsistenteIAConfig({
  config,
  onGuardar,
  onBorrar,
  onCerrar,
}: {
  config: ConfigIA | null;
  onGuardar: (config: ConfigIA) => boolean;
  onBorrar: () => void;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const [proveedor, setProveedor] = useState<ProveedorIA>(config?.proveedor ?? "anthropic");
  const [clave, setClave] = useState("");
  const [modelo, setModelo] = useState(config?.modelo ?? PROVEEDORES[config?.proveedor ?? "anthropic"].modeloPorDefecto);
  const [probando, setProbando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [sugeridos, setSugeridos] = useState<string[]>([]);
  const entrada = useRef<HTMLInputElement>(null);
  const idClave = useId();
  const datos = PROVEEDORES[proveedor];
  // Si ya hay una clave guardada para este proveedor y no se escribe otra, se reutiliza.
  const claveEfectiva = clave.trim() || (config && config.proveedor === proveedor ? config.clave : "");
  const hayCambios = Boolean(clave.trim()) || !config || config.proveedor !== proveedor || config.modelo !== modelo;
  const completo = claveValida(claveEfectiva) && modeloValido(modelo);

  useEffect(() => {
    entrada.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const elegirProveedor = (nuevo: ProveedorIA) => {
    if (nuevo === proveedor) return;
    setProveedor(nuevo);
    setClave("");
    setModelo(PROVEEDORES[nuevo].modeloPorDefecto);
    setResultado(null);
    setSugeridos([]);
  };

  const probar = async () => {
    if (!completo || probando) return;
    setProbando(true);
    setResultado(null);
    try {
      const prueba = await probarConexionIA({ proveedor, clave: claveEfectiva, modelo });
      if (prueba.modelos) setSugeridos(prueba.modelos.slice(0, 12));
      setResultado({ ok: true, texto: `${t("Conexión correcta")} · ${prueba.modelo}` });
    } catch (error) {
      setResultado({ ok: false, texto: error instanceof ErrorIA ? error.message : t("No se pudo probar la conexión.") });
    } finally {
      setProbando(false);
    }
  };

  const guardar = () => {
    if (!completo) return;
    if (onGuardar({ proveedor, clave: claveEfectiva, modelo })) {
      onCerrar();
    } else {
      setResultado({ ok: false, texto: t("Este navegador no permite guardar la clave (¿modo privado?).") });
    }
  };

  return createPortal(
    <div className="locamad-no-print fixed inset-0 z-[3200] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4" onClick={onCerrar}>
      <div
        aria-label={t("Asistente IA (API Key)")}
        aria-modal="true"
        className="flex h-full max-h-[100dvh] w-full max-w-lg flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl"
        onClick={(evento) => evento.stopPropagation()}
        role="dialog"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Opcional · tu propia clave")}</p>
            <h2 className="flex items-center gap-2 font-serif text-2xl text-[#14362B]">
              <Sparkles aria-hidden="true" className="text-[#7D5A30]" size={20} /> {t("Asistente IA")}
            </h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={onCerrar} type="button">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-6 text-[#2B2F2A]">
            {t("Analiza fotos, pule notas para el dossier y extrae localizaciones de un guion con el modelo que elijas. Es opcional: sin clave, LocaMAD funciona exactamente igual.")}
          </p>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Proveedor")}</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("Proveedor")}>
              {(Object.keys(PROVEEDORES) as ProveedorIA[]).map((id) => (
                <button
                  aria-checked={proveedor === id}
                  className={`rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                    proveedor === id ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
                  }`}
                  key={id}
                  onClick={() => elegirProveedor(id)}
                  role="radio"
                  type="button"
                >
                  {PROVEEDORES[id].nombre}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]" htmlFor={idClave}>
              <KeyRound aria-hidden="true" size={12} /> API Key
            </label>
            <div className="mt-1.5">
            <CampoContrasena
              aria-describedby={`${idClave}-ayuda`}
              autoComplete="off"
              className={`${campo} !h-11 font-mono`}
              etiquetaMostrar="Mostrar clave API"
              etiquetaOcultar="Ocultar clave API"
              id={idClave}
              maxLength={400}
              name="locamad-ia-clave"
              onChange={(evento) => {
                setClave(evento.target.value.trim());
                setResultado(null);
              }}
              placeholder={config && config.proveedor === proveedor ? `${t("Guardada")} ${enmascarar(config.clave)} · ${t("pega otra para sustituirla")}` : datos.ayudaClave}
              ref={entrada}
              value={clave}
            />
            </div>
            <span className="mt-1 block text-[11px] text-[#6B6962]" id={`${idClave}-ayuda`}>{datos.ayudaClave}</span>
          </div>

          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Modelo")}</span>
            <input
              className={`mt-1.5 ${campo}`}
              list="locamad-ia-modelos"
              maxLength={80}
              onChange={(evento) => {
                setModelo(evento.target.value.trim());
                setResultado(null);
              }}
              spellCheck={false}
              value={modelo}
            />
            <datalist id="locamad-ia-modelos">
              {[...datos.modelos.map((m) => m.id), ...sugeridos].map((id, indice) => (
                <option key={`${id}-${indice}`} value={id}>
                  {datos.modelos.find((m) => m.id === id)?.etiqueta ?? id}
                </option>
              ))}
            </datalist>
            <span className="mt-1 block text-[11px] text-[#6B6962]">{datos.modelos.map((m) => m.etiqueta).join(" · ")}</span>
          </label>

          {resultado && (
            <p
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${resultado.ok ? "border-[#BFD9C7] bg-[#E8F2EA] text-[#2C6B44]" : "border-[#EBD3AE] bg-[#FBF3E6] text-[#7A4E14]"}`}
              role={resultado.ok ? "status" : "alert"}
            >
              {resultado.ok && <CheckCircle2 aria-hidden="true" className="mt-px shrink-0" size={14} />}
              {resultado.texto}
            </p>
          )}

          <div className="flex items-start gap-2.5 rounded-lg border border-[#D6D3D1]/70 bg-white px-3 py-2.5 text-[11px] leading-5 text-[#4A4F48]">
            <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-[#14362B]" size={15} />
            <ul className="space-y-1">
              <li>{t("La clave se guarda solo en este navegador. Nunca viaja a los servidores de LocaMAD ni a Supabase.")}</li>
              <li>{t("Se borra al cerrar sesión o al abrir la vista de cliente. En un equipo compartido, bórrala al terminar.")}</li>
              <li>{t("Las fotos (reducidas) y los textos que envíes van directamente de tu navegador al proveedor, con tu clave y bajo sus condiciones. Nunca se envían contactos, tarifas ni notas internas.")}</li>
              <li>{t("Solo Administración, Producción y Localizaciones. Invitados y vista de cliente no tienen asistente.")}</li>
            </ul>
          </div>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#D6D3D1]/70 bg-white px-5 py-3">
          <div className="flex flex-wrap gap-2">
            <button className={secundario} disabled={!completo || probando} onClick={() => void probar()} type="button">
              {probando ? <LoaderCircle aria-hidden="true" className="animate-spin" size={14} /> : <CheckCircle2 aria-hidden="true" size={14} />} {t("Probar conexión")}
            </button>
            {config && (
              <button
                className={`${secundario} border-[#A33C32]/30 text-[#A33C32] hover:bg-[#FBEDEA]`}
                onClick={() => {
                  onBorrar();
                  onCerrar();
                }}
                type="button"
              >
                <Trash2 aria-hidden="true" size={14} /> {t("Borrar clave")}
              </button>
            )}
          </div>
          <button className={principal} disabled={!completo || !hayCambios} onClick={guardar} type="button">
            {t("Guardar")}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
