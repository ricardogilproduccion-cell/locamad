"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";

export type TipoToast = "exito" | "error" | "aviso" | "info";

interface Toast {
  id: number;
  mensaje: string;
  tipo: TipoToast;
  /** Momento en que se pidió (ms): una confirmación que lleva mucho esperando en la cola ya no se enseña. */
  creado: number;
  saliendo: boolean;
}

interface ValorToast {
  /** Muestra un aviso flotante. Si no se indica el tipo, se deduce del texto. */
  avisar: (mensaje: string, tipo?: TipoToast) => void;
}

const ToastContext = createContext<ValorToast>({ avisar: () => undefined });

// Se ve un aviso cada vez; el resto espera en la cola (se indica con «+N»).
const MAX_EN_COLA = 5;
const DURACION_MS: Record<TipoToast, number> = { exito: 4000, info: 4000, aviso: 5500, error: 6500 };
const DURACION_SALIDA_MS = 200;
const CADUCIDAD_MS = 10000;
const PRIORIDAD: Record<TipoToast, number> = { error: 3, aviso: 2, exito: 1, info: 1 };
const esConfirmacion = (tipo: TipoToast) => tipo === "exito" || tipo === "info";

/** Deduce el tipo a partir del texto de los avisos existentes (la mayoría confirman acciones). */
export function tipoDeMensaje(mensaje: string): TipoToast {
  if (/no se pudo|error|no es un json|no parece|est[aá] lleno|no soporta|denegad/i.test(mensaje)) return "error";
  if (/^(marca|selecciona)|no hay |sin /i.test(mensaje)) return "aviso";
  return "exito";
}

/** El aviso que se enseña: el que está saliendo (termina su animación) o, si no, el más importante y el más reciente. */
export function avisoVisible<T extends { id: number; tipo: TipoToast; saliendo: boolean }>(cola: readonly T[]): T | undefined {
  const saliendo = cola.find((aviso) => aviso.saliendo);
  if (saliendo) return saliendo;
  let elegido: T | undefined;
  for (const aviso of cola) {
    const masImportante = elegido ? PRIORIDAD[aviso.tipo] - PRIORIDAD[elegido.tipo] : 1;
    if (masImportante > 0 || (masImportante === 0 && elegido && aviso.id > elegido.id)) elegido = aviso;
  }
  return elegido;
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
    window.setTimeout(() => {
      const ahora = Date.now();
      // Al irse, también se descartan las confirmaciones que llevan demasiado en la cola: ya no dicen nada nuevo.
      setToasts((actuales) => actuales.filter((toast) => toast.id !== id && !(esConfirmacion(toast.tipo) && ahora - toast.creado > CADUCIDAD_MS)));
    }, DURACION_SALIDA_MS);
  }, []);

  const avisar = useCallback((mensaje: string, tipo?: TipoToast) => {
    if (!mensaje.trim()) return;
    const tipoFinal = tipo ?? tipoDeMensaje(mensaje);
    const creado = Date.now();
    setToasts((actuales) => {
      // Un aviso idéntico no se apila: se sustituye por el nuevo para reiniciar su temporizador.
      const sinRepetido = actuales.filter((toast) => !(toast.mensaje === mensaje && !toast.saliendo));
      contador += 1;
      const antes = avisoVisible(sinRepetido);
      let cola = [...sinRepetido, { id: contador, mensaje, tipo: tipoFinal, creado, saliendo: false }];
      // Una confirmación que estaba a la vista y queda tapada por un aviso nuevo ya no vuelve a salir.
      if (antes && !antes.saliendo && avisoVisible(cola) !== antes && esConfirmacion(antes.tipo)) cola = cola.filter((toast) => toast !== antes);
      return cola.slice(-MAX_EN_COLA);
    });
  }, []);

  const valor = useMemo(() => ({ avisar }), [avisar]);
  const visible = avisoVisible(toasts);
  const enCola = toasts.filter((toast) => toast !== visible && !toast.saliendo).length;

  return (
    <ToastContext.Provider value={valor}>
      {children}
      {/* En el móvil, a lo ancho y por encima de la barra inferior; desde tablet, en la esquina. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[3500] flex justify-center sm:inset-x-auto sm:right-4 sm:w-[22rem] lg:bottom-6 lg:right-6 print:hidden"
      >
        {visible && <ToastItem enCola={enCola} key={visible.id} onCerrar={cerrar} toast={visible} />}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, enCola, onCerrar }: { toast: Toast; enCola: number; onCerrar: (id: number) => void }) {
  const { t } = useIdioma();
  const [pausado, setPausado] = useState(false);
  const Icono = ICONO[toast.tipo];

  // Solo corre el tiempo del aviso que se ve: los de la cola empiezan a contar cuando les toca.
  useEffect(() => {
    if (pausado || toast.saliendo) return;
    const temporizador = window.setTimeout(() => onCerrar(toast.id), DURACION_MS[toast.tipo]);
    return () => window.clearTimeout(temporizador);
  }, [onCerrar, pausado, toast.id, toast.saliendo, toast.tipo]);

  return (
    <div
      className={`locamad-toast pointer-events-auto flex w-full items-start gap-2.5 border bg-white py-2.5 pl-3.5 pr-2.5 text-[13px] shadow-xl ${ESTILO[toast.tipo]} ${toast.saliendo ? "locamad-toast-saliendo" : ""}`}
      onBlur={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      role={toast.tipo === "error" ? "alert" : "status"}
    >
      <Icono aria-hidden="true" className="mt-px shrink-0" size={16} />
      <p className="min-w-0 flex-1 break-words font-medium leading-[1.15rem]">{t(toast.mensaje)}</p>
      {enCola > 0 && (
        <span className="toast-mas" title={t("Más avisos en cola")}>
          <span aria-hidden="true">+{enCola}</span>
          <span className="sr-only">
            {t("Más avisos en cola")}: {enCola}
          </span>
        </span>
      )}
      <button
        aria-label={t("Cerrar notificación")}
        className="grid size-6 shrink-0 place-items-center rounded-full text-[#6B6962] transition-all duration-200 hover:bg-[#F1F0EC] hover:text-[#111111]"
        onClick={() => onCerrar(toast.id)}
        type="button"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export const useToast = () => useContext(ToastContext);
