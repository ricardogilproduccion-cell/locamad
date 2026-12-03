"use client";

import { useEffect, useRef } from "react";
import { Download, LogOut } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";

/** Aviso antes de cerrar sesión cuando hay trabajo que solo existe en este navegador y se va a borrar. */
export default function DialogoCierreSesion({
  soloAqui,
  ocupado,
  onDescargar,
  onSinCopia,
  onCancelar,
}: {
  soloAqui: string[];
  ocupado: boolean;
  onDescargar: () => void;
  onSinCopia: () => void;
  onCancelar: () => void;
}) {
  const { t } = useIdioma();
  const cancelar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.stopImmediatePropagation();
      onCancelar();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [onCancelar]);

  return (
    <div className="locamad-no-print fixed inset-0 z-[3200] flex items-center justify-center bg-[#0E1A15]/55 p-4 backdrop-blur-[2px]" onClick={onCancelar}>
      <div
        aria-labelledby="cierre-titulo"
        aria-modal="true"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#D6D3D1]/70 bg-[#F5F3EE] p-5 shadow-xl sm:p-6"
        onClick={(evento) => evento.stopPropagation()}
        role="dialog"
      >
        <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#7D5A30]">{t("Cerrar sesión")}</p>
        <h2 className="mt-1 font-serif text-2xl leading-tight text-[#14362B]" id="cierre-titulo">
          {t("Hay trabajo que solo está en este navegador")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#4A4842]">{t("Al cerrar sesión se borra todo de este equipo. Esto no se podrá recuperar sin una copia:")}</p>
        <ul className="mt-3 space-y-1 border-y border-[#D6D3D1]/70 py-3 text-sm text-[#2B2F2A]">
          {soloAqui.map((linea) => (
            <li className="flex gap-2" key={linea}>
              <span aria-hidden="true" className="text-[#7D5A30]">·</span>
              {linea}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-2">
          <button
            className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#14362B] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0E271F] disabled:opacity-60"
            disabled={ocupado}
            onClick={onDescargar}
            type="button"
          >
            <Download aria-hidden="true" size={15} /> {t("Descargar respaldo y cerrar sesión")}
          </button>
          <button
            className="flex h-10 items-center justify-center gap-2 rounded-full border border-[#EBC2B9] bg-[#FBEDEA] px-4 text-xs font-semibold text-[#9A3B2C] hover:bg-[#F6E1DC] disabled:opacity-60"
            disabled={ocupado}
            onClick={onSinCopia}
            type="button"
          >
            <LogOut aria-hidden="true" size={14} /> {t("Cerrar sesión sin copia")}
          </button>
          <button className="h-10 rounded-full border border-[#D6D3D1]/70 bg-white px-4 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA]" onClick={onCancelar} ref={cancelar} type="button">
            {t("Cancelar")}
          </button>
        </div>
      </div>
    </div>
  );
}
