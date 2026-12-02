"use client";

import { useEffect, useRef } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";

/** Confirmación del borrado definitivo de una localización (fichas, tarjetas y tablero). */
export default function ConfirmarEliminarLocalizacion({
  nombre,
  eliminando,
  onConfirmar,
  onCancelar,
}: {
  nombre: string;
  eliminando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const { t } = useIdioma();
  const cancelar = useRef<HTMLButtonElement>(null);
  const alCancelar = useRef(onCancelar);

  useEffect(() => {
    alCancelar.current = onCancelar;
  });

  // Esc cierra la confirmación y no la ficha que haya debajo.
  useEffect(() => {
    cancelar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.stopImmediatePropagation();
      if (!eliminando) alCancelar.current();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [eliminando]);

  return (
    <div
      aria-describedby="eliminar-localizacion-texto"
      aria-label={t("Confirmar eliminación de la localización")}
      aria-modal="true"
      className="locamad-no-print fixed inset-0 z-[3600] flex items-center justify-center bg-[#0E1A15]/65 p-4"
      onClick={() => !eliminando && onCancelar()}
      role="alertdialog"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D6D3D1]/70 bg-white p-6 shadow-xl" onClick={(evento) => evento.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FBEDEA] text-[#A33C32]">
            <Trash2 aria-hidden="true" size={18} />
          </span>
          <div id="eliminar-localizacion-texto">
            <h2 className="font-serif text-xl leading-snug text-[#111111]">{t("¿Eliminar esta localización permanentemente?")}</h2>
            <p className="mt-1 text-sm font-semibold text-[#A33C32]">{t("Se borrarán también sus fotos y notas.")}</p>
            <p className="mt-3 font-serif text-base italic text-[#111111]">«{nombre}»</p>
            <ul className="mt-2 space-y-1 text-[13px] leading-5 text-[#6B6962]">
              <li>{t("Desaparece de todos los proyectos y de las hojas de jornada.")}</li>
              <li>{t("Esta acción no se puede deshacer.")}</li>
            </ul>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            className="h-10 rounded-md border border-[#D6D3D1]/70 bg-white px-4 text-sm font-medium text-[#111111] hover:bg-[#F1F0EC] disabled:opacity-50"
            disabled={eliminando}
            onClick={onCancelar}
            ref={cancelar}
            type="button"
          >
            {t("Cancelar")}
          </button>
          <button
            className="flex h-10 items-center gap-2 rounded-md bg-[#A33C32] px-4 text-sm font-semibold text-white hover:bg-[#8F3028] disabled:opacity-60"
            disabled={eliminando}
            onClick={onConfirmar}
            type="button"
          >
            {eliminando ? <LoaderCircle aria-hidden="true" className="animate-spin" size={15} /> : <Trash2 aria-hidden="true" size={15} />}
            {t(eliminando ? "Eliminando…" : "Eliminar localización")}
          </button>
        </div>
      </div>
    </div>
  );
}
