"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";

export type TipoToast = "exito" | "error" | "aviso" | "info";

interface Toast {
  id: number;
  mensaje: string;
  tipo: TipoToast;
  saliendo: boolean;
}

interface ValorToast {
  /** Muestra un aviso flotante. Si no se indica el tipo, se deduce del texto. */
  avisar: (mensaje: string, tipo?: TipoToast) => void;
}

const ToastContext = createContext<ValorToast>({ avisar: () => undefined });

const MAX_VISIBLES = 4;
const DURACION_MS: Record<TipoToast, number> = { exito: 4000, info: 4000, aviso: 5500, error: 6500 };
const DURACION_SALIDA_MS = 200;

/** Deduce el tipo a partir del texto de los avisos existentes (la mayoría confirman acciones). */
export function tipoDeMensaje(mensaje: string): TipoToast {
  if (/no se pudo|error|no es un json|no parece|est[aá] lleno|no soporta|denegad/i.test(mensaje)) return "error";
  if (/^(marca|selecciona)|no hay |sin /i.test(mensaje)) return "aviso";
  return "exito";
}

const ICONO: Record<TipoToast, typeof Info> = { exito: CircleCheck, error: CircleAlert, aviso: TriangleAlert, info: Info };
const ESTILO: Record<TipoToast, string> = {
  exito: "border-[#B8D2BF] text-[#285C3E]",
  error: "border-[#EBC2B9] text-[#9A3B2C]",
  aviso: "border-[#EBD3AE] text-[#7A4E14]",
  info: "border-[#C9D8E2] text-[#2F5872]",
};

let contador = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const cerrar = useCallback((id: number) => {
    setToasts((actuales) => actuales.map((toast) => (toast.id === id ? { ...toast, saliendo: true } : toast)));
    window.setTimeout(() => setToasts((actuales) => actuales.filter((toast) => toast.id !== id)), DURACION_SALIDA_MS);
  }, []);

  const avisar = useCallback((mensaje: string, tipo?: TipoToast) => {
    if (!mensaje.trim()) return;
    const tipoFinal = tipo ?? tipoDeMensaje(mensaje);
    setToasts((actuales) => {
      // Un aviso idéntico no se apila: se sustituye por el nuevo para reiniciar su temporizador.
      const sinRepetido = actuales.filter((toast) => !(toast.mensaje === mensaje && !toast.saliendo));
      contador += 1;
      return [...sinRepetido, { id: contador, mensaje, tipo: tipoFinal, saliendo: false }].slice(-MAX_VISIBLES);
    });
  }, []);

  const valor = useMemo(() => ({ avisar }), [avisar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] right-4 z-[3500] flex w-[min(24rem,calc(100vw-2rem))] flex-col items-end gap-2 lg:bottom-6 lg:right-6 print:hidden"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} onCerrar={cerrar} toast={toast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onCerrar }: { toast: Toast; onCerrar: (id: number) => void }) {
  const { t } = useIdioma();
  const [pausado, setPausado] = useState(false);
  const Icono = ICONO[toast.tipo];

  useEffect(() => {
    if (pausado || toast.saliendo) return;
    const temporizador = window.setTimeout(() => onCerrar(toast.id), DURACION_MS[toast.tipo]);
    return () => window.clearTimeout(temporizador);
  }, [onCerrar, pausado, toast.id, toast.saliendo, toast.tipo]);

  return (
    <div
      className={`locamad-toast pointer-events-auto flex w-full items-start gap-3 rounded-2xl border bg-white px-4 py-3 text-sm shadow-xl ${ESTILO[toast.tipo]} ${toast.saliendo ? "locamad-toast-saliendo" : ""}`}
      onBlur={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      role={toast.tipo === "error" ? "alert" : "status"}
    >
      <Icono aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
      <p className="min-w-0 flex-1 break-words font-medium leading-5">{t(toast.mensaje)}</p>
      <button
        aria-label={t("Cerrar notificación")}
        className="-mr-1 grid size-6 shrink-0 place-items-center rounded-full text-[#6B6962] transition-all duration-200 hover:bg-[#F1F0EC] hover:text-[#111111]"
        onClick={() => onCerrar(toast.id)}
        type="button"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export const useToast = () => useContext(ToastContext);
