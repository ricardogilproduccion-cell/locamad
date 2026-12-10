"use client";

import { useEffect } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";

/** Velo mientras llega el código de un diálogo (la primera vez que se abre y aún no está en caché). */
export function CargandoModal() {
  return (
    <div className="fixed inset-0 z-[3600] grid place-items-center bg-black/20 print:hidden" role="status">
      <LoaderCircle aria-hidden="true" className="animate-spin text-white" size={28} />
    </div>
  );
}

export function CargandoVista() {
  return (
    <div className="grid min-h-[240px] w-full place-items-center" role="status">
      <LoaderCircle aria-hidden="true" className="animate-spin text-[#6B6962]" size={24} />
    </div>
  );
}

/** Si el trozo no llega (sin red y sin copia, o una versión ya sustituida) se avisa en vez de romper la app. */
function FalloCarga() {
  const { t } = useIdioma();
  return (
    <div className="fixed inset-x-4 bottom-24 z-[3600] mx-auto flex max-w-md items-center gap-3 border border-[#EBD3AE] bg-white px-4 py-3 text-sm text-[#7A4E14] shadow-xl print:hidden" role="alert">
      <p className="min-w-0 flex-1">{t("No se pudo cargar esta parte de la aplicación.")}</p>
      <button className="flex h-9 shrink-0 items-center gap-1.5 bg-[#1B3B2B] px-3 text-xs font-semibold text-white" onClick={() => window.location.reload()} type="button">
        <RefreshCw aria-hidden="true" size={13} /> {t("Recargar")}
      </button>
    </div>
  );
}

/** Para el `.catch` de cada carga diferida. */
export const falloCarga = (): never => FalloCarga as never;

/** Con la app ya en marcha y el navegador libre, trae lo que más se usa para que abrirlo sea instantáneo. */
export function usePrecarga(cargas: ReadonlyArray<() => Promise<unknown>>) {
  useEffect(() => {
    const traer = () => {
      for (const carga of cargas) void carga().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const turno = window.requestIdleCallback(traer, { timeout: 8000 });
      return () => window.cancelIdleCallback(turno);
    }
    const temporizador = window.setTimeout(traer, 3000);
    return () => window.clearTimeout(temporizador);
  }, [cargas]);
}
