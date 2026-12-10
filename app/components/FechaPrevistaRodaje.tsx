"use client";

import { CalendarClock } from "lucide-react";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import { CLASE_ESTADO_PLAZO, ETIQUETA_ESTADO_PLAZO, ETIQUETA_MOTIVO, fechaMadridIso } from "@/lib/plazos-tramitacion";
import { calcularFila, type EntradaPresupuesto } from "@/lib/presupuesto-proyecto";
import { useIdioma } from "./IdiomaContexto";

/** Campo "Fecha prevista de rodaje" de la ficha, con la fecha límite y el semáforo resultantes. */
export default function FechaPrevistaRodaje({
  entrada,
  gestion,
  onCambiar,
}: {
  entrada: EntradaPresupuesto;
  gestion: Partial<GestionLocalizacion> | undefined;
  onCambiar: (cambios: Partial<GestionLocalizacion>) => void;
}) {
  const { t, locale } = useIdioma();
  const fila = calcularFila(entrada, gestion, fechaMadridIso());
  const { plazo } = fila;
  const formato = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="locamad-no-print mt-3 rounded-2xl border border-[#D6D3D1]/70 bg-white p-3">
      <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#7D5A30]">
        {t("Fecha prevista de rodaje")}
        <input
          className="mt-1 h-9 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] sm:w-56"
          onChange={(evento) => onCambiar({ fechaRodaje: evento.target.value || undefined })}
          type="date"
          value={gestion?.fechaRodaje ?? ""}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${CLASE_ESTADO_PLAZO[plazo.estado]}`}>
          <CalendarClock size={12} /> {t(ETIQUETA_ESTADO_PLAZO[plazo.estado])}
        </span>
        {plazo.limite && (
          <span className="text-[#4A4842]">
            {t("Presentar en el Ayuntamiento antes del")} <b className="capitalize">{formato.format(new Date(`${plazo.limite}T12:00:00Z`))}</b> ({plazo.dias} {t("días hábiles")} · {t(ETIQUETA_MOTIVO[fila.motivo])})
          </span>
        )}
      </div>
    </div>
  );
}
