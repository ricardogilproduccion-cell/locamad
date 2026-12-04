"use client";

import { useId } from "react";
import { ClipboardCheck } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { formatoEuros } from "@/lib/gestion-localizacion";
import { importe, leerCostes } from "@/lib/costes-localizacion";
import {
  CHECKLIST_CIERRE,
  ESTADOS_FIANZA,
  MAX_INCIDENCIAS,
  alternarItemCierre,
  cambiarEstadoFianza,
  cambiarFechaFianza,
  cambiarIncidencias,
  leerCierre,
  resumenCierre,
  type CierreLocalizacion,
  type EstadoFianza,
} from "@/lib/cierre-localizacion";

const campo = "mt-1 h-10 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";
const rotulo = "block text-[11px] font-semibold text-[#31382f]";

const CLASE_FIANZA: Record<EstadoFianza, string> = {
  sin: "bg-[#F0EEE9] text-[#4A4842]",
  depositada: "bg-[#fbf0d2] text-[#8a6410]",
  revision: "bg-[#f6e1d3] text-[#9a4a22]",
  devuelta: "bg-[#e1f0e5] text-[#2c6b44]",
};

/**
 * Acta de cierre (wrap-out) de la localización: checklist de entrega, incidencias y estado de la fianza. El importe de la
 * fianza se escribe en el Control económico; aquí se sigue su estado. SOLO equipo interno: el llamador no lo monta para
 * invitados ni en vista de cliente.
 */
export default function CierreLocalizacionBloque({
  valor,
  fianza,
  onCambiar,
  editable,
  hoy,
  prefijo,
}: {
  /** gestion.cierre tal como esté guardado. */
  valor: unknown;
  /** gestion.costes (de ahí sale el importe de la fianza). */
  fianza: unknown;
  onCambiar: (cierre: CierreLocalizacion) => void;
  editable: boolean;
  /** Fecha de hoy (YYYY-MM-DD) para proponer la de devolución. */
  hoy: string;
  prefijo?: string;
}) {
  const { t } = useIdioma();
  const base = useId();
  const id = prefijo ?? base;
  const cierre = leerCierre(valor);
  const resumen = resumenCierre(cierre);
  const importeFianza = importe(leerCostes(fianza).fianza);

  return (
    <section aria-label={t("Cierre de localización (wrap-out)")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-cierre-localizacion="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <ClipboardCheck aria-hidden="true" size={13} /> {t("Cierre de localización (wrap-out)")}
        </h3>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${resumen.completo ? "bg-[#e1f0e5] text-[#2c6b44]" : "bg-[#F0EEE9] text-[#4A4842]"}`} data-cierre-progreso="">
          {resumen.hechos}/{resumen.total} {t("entregado")}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>

      <fieldset className="mt-3">
        <legend className={rotulo}>{t("Checklist de entrega")}</legend>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
          {CHECKLIST_CIERRE.map((item) => (
            <label className="flex min-h-10 cursor-pointer items-center gap-2 border border-[#e5e8e1] bg-[#FBFAF7] px-2.5 text-xs text-[#31382f] has-[:disabled]:cursor-default" key={item.id}>
              <input
                checked={cierre.checklist.includes(item.id)}
                className="size-4 accent-[#14362B]"
                data-cierre-item={item.id}
                disabled={!editable}
                onChange={() => onCambiar(alternarItemCierre(cierre, item.id))}
                type="checkbox"
              />
              {t(item.etiqueta)}
            </label>
          ))}
        </div>
      </fieldset>

      <label className={`${rotulo} mt-3`} htmlFor={`${id}-incidencias`}>
        {t("Incidencias")}
        <textarea
          className="mt-1 min-h-20 w-full border border-[#dfe3db] bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]"
          data-cierre-incidencias=""
          disabled={!editable}
          id={`${id}-incidencias`}
          maxLength={MAX_INCIDENCIAS}
          onChange={(evento) => onCambiar(cambiarIncidencias(cierre, evento.target.value))}
          placeholder={t("Daños, pérdidas, quejas de vecinos, trabajos pendientes…")}
          rows={3}
          value={cierre.incidencias}
        />
      </label>

      <div className="mt-3 border-t border-[#e5e8e1] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={rotulo} id={`${id}-fianza`}>
            {t("Estado de la fianza")}
          </span>
          <span className="font-mono text-xs text-[#31382f]" data-cierre-importe-fianza="">
            {importeFianza > 0 ? formatoEuros.format(importeFianza) : t("Sin importe en el Control económico")}
          </span>
        </div>
        <div aria-labelledby={`${id}-fianza`} className="mt-1.5 grid grid-cols-2 overflow-hidden border border-[#dfe3db] sm:grid-cols-4" role="radiogroup">
          {ESTADOS_FIANZA.map((estado) => (
            <button
              aria-checked={cierre.fianza === estado.id}
              className={`min-h-10 px-2 text-xs font-semibold transition-colors disabled:cursor-default ${cierre.fianza === estado.id ? CLASE_FIANZA[estado.id] : "bg-white text-[#5D645B] hover:bg-[#F4F1EA]"}`}
              data-cierre-fianza={estado.id}
              disabled={!editable}
              key={estado.id}
              onClick={() => onCambiar(cambiarEstadoFianza(cierre, estado.id, hoy))}
              role="radio"
              type="button"
            >
              {t(estado.etiqueta)}
            </button>
          ))}
        </div>
        {cierre.fianza === "devuelta" && (
          <label className={`${rotulo} mt-2.5 max-w-[14rem]`} htmlFor={`${id}-fecha`}>
            {t("Fecha de devolución")}
            <input
              className={campo}
              data-cierre-fecha=""
              disabled={!editable}
              id={`${id}-fecha`}
              onChange={(evento) => onCambiar(evento.target.value ? cambiarFechaFianza(cierre, evento.target.value) : cambiarEstadoFianza(cierre, "devuelta", hoy))}
              type="date"
              value={cierre.fianzaFecha ?? ""}
            />
          </label>
        )}
        {cierre.fianza === "sin" && importeFianza > 0 && <p className="mt-2 text-[11px] text-[#8a6410]">{t("Hay una fianza anotada en el Control económico: indica si ya está depositada.")}</p>}
      </div>
    </section>
  );
}
