"use client";

import { Flag } from "lucide-react";
import { alternarPrioridad, leerPrioridad, PRIORIDADES, type Prioridad } from "@/lib/prioridad-candidato";
import { useIdioma } from "./IdiomaContexto";
import type { Tono } from "./tonos";

/** Tono de la etiqueta de prioridad (base común): Alta se lee como correcta, Media como por decidir y Respaldo, neutra. */
const TONO_PRIORIDAD: Record<Prioridad, Tono> = { alta: "ok", media: "aviso", respaldo: "neutro" };

/** Tono de cada prioridad: Alta en verde bosque, Media en dorado apagado y Respaldo en neutro. */
export const CLASES_PRIORIDAD: Record<Prioridad, string> = {
  alta: "bg-[#1B3B2B] text-[#F5F3EE]",
  media: "bg-[#C5A45D] text-[#0C0E0D]",
  respaldo: "bg-[#E7E5E0] text-[#2B2F2A]",
};

/** Insignia de la prioridad (para las tarjetas); no pinta nada si la ficha no tiene prioridad. */
export function InsigniaPrioridad({ valor }: { valor: unknown }) {
  const { t } = useIdioma();
  const prioridad = leerPrioridad(valor);
  if (!prioridad) return null;
  const etiqueta = PRIORIDADES.find((p) => p.id === prioridad)?.corta ?? prioridad;
  return (
    <span className="etiqueta" data-prioridad={prioridad} data-tono={TONO_PRIORIDAD[prioridad]} title={`${t("Prioridad")}: ${t(etiqueta)}`}>
      <Flag aria-hidden="true" size={10} /> {t(etiqueta)}
    </span>
  );
}

/**
 * Selector de prioridad del candidato (Alta, Media, Respaldo) para la ficha. SOLO equipo interno: el llamador no lo monta en vista de
 * cliente ni para invitados, y la prioridad no está en la lista blanca de privacidad del servidor.
 */
export default function PrioridadFicha({ valor, editable, onCambiar }: { valor: unknown; editable: boolean; onCambiar: (prioridad: Prioridad | "") => void }) {
  const { t } = useIdioma();
  const actual = leerPrioridad(valor);
  return (
    <section aria-label={t("Prioridad del candidato")} className="locamad-no-print border-t border-[#D6D3D1]/50 pt-4" data-prioridad-ficha="">
      <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
        <Flag aria-hidden="true" size={13} /> {t("Prioridad del candidato")}
      </h3>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group">
        {PRIORIDADES.map((p) => (
          <button
            aria-pressed={actual === p.id}
            className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors disabled:cursor-default ${
              actual === p.id ? `border-transparent ${CLASES_PRIORIDAD[p.id]}` : "border-[#D6D3D1]/70 bg-white text-[#2B2F2A] hover:border-[#1B3B2B]"
            }`}
            disabled={!editable}
            key={p.id}
            onClick={() => onCambiar(alternarPrioridad(actual, p.id))}
            type="button"
          >
            {t(p.etiqueta)}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-[#5D645B]">{t("Solo equipo interno: sirve para ordenar qué opciones empujar primero y cuáles quedan de respaldo.")}</p>
    </section>
  );
}
