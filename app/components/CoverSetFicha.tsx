"use client";

import { CloudRain, TriangleAlert } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { clasesTonoSemaforo } from "@/lib/gestion-localizacion";
import { formatearKm } from "@/lib/direccion";
import { formatoMinutos } from "@/lib/matriz-distancias";
import {
  MAX_NOTA_COVER,
  avisoAmbito,
  cambiarNotaPlanB,
  leerCoverSet,
  marcarApta,
  quitarPlanB,
  vincularPlanB,
  type CandidatoPlanB,
  type ContextoCover,
  type CoverSet,
  type NivelPermisoCover,
} from "@/lib/cover-sets";

const TONO: Record<NivelPermisoCover, keyof typeof clasesTonoSemaforo> = { ok: "verde", aviso: "ambar", alerta: "rojo" };
const campo = "h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";

interface Props {
  /** Id de la localización de la ficha. */
  id: string;
  /** gestion.coverSet tal cual está guardado. */
  valor: unknown;
  /** Interior / Exterior / Mixto, si la ficha lo tiene. */
  ambito?: string;
  /** Localizaciones del proyecto que se pueden elegir como Plan B. */
  candidatos: readonly CandidatoPlanB[];
  /** Vínculos ya resueltos (distancia, permiso) para mostrarlos. */
  contexto: ContextoCover | undefined;
  editable: boolean;
  onCambiar: (cover: CoverSet) => void;
}

const etiquetaCandidato = (c: CandidatoPlanB) => `${c.nombre}${c.km !== null ? ` · ${formatearKm(c.km)}` : ""}`;

/**
 * Cover Set / Plan B de la ficha: marca «Apta como Cover Set» y vínculo a otra localización del proyecto con una nota breve de condiciones
 * o tiempo de activación. SOLO equipo interno: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function CoverSetFicha({ id, valor, ambito, candidatos, contexto, editable, onCambiar }: Props) {
  const { t } = useIdioma();
  const cover = leerCoverSet(valor);
  const aviso = avisoAmbito(ambito, cover);
  const planB = contexto?.planB ?? null;
  const aptas = candidatos.filter((c) => c.apta);
  const otras = candidatos.filter((c) => !c.apta);
  // Si el destino vinculado ya no está entre los candidatos (eliminado), el selector sigue mostrando que hay un vínculo roto.
  const valorSelector = cover.planB?.id ?? "";

  return (
    <section aria-label={t("Cover Set / Plan B")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-cover-set="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <CloudRain aria-hidden="true" size={13} /> {t("Cover Set / Plan B")}
        </h3>
        {cover.apta && (
          <span className={`px-2 py-1 text-[10px] font-semibold ${clasesTonoSemaforo.verde}`} data-cover-apta-insignia="">
            {t("Apta como Cover Set")}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Plan de contingencia (lluvia, viento, ruido). Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>

      <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 border border-[#D6D3D1]/70 bg-white px-3 py-2 text-xs font-semibold text-[#2B2F2A] has-[:checked]:border-[#14362B] has-[:checked]:bg-[#F4F1EA]">
        <input checked={cover.apta} className="size-4 accent-[#14362B]" data-cover-apta="" disabled={!editable} onChange={(evento) => onCambiar(marcarApta(cover, evento.target.checked))} type="checkbox" />
        {t("Apta como Cover Set (interior o cubierta)")}
      </label>

      <label className="mt-3 block text-[11px] font-semibold text-[#31382f]">
        {t("Plan B / Cover Set de esta localización")}
        <select
          className={`${campo} mt-1`}
          data-cover-plan-b=""
          disabled={!editable}
          onChange={(evento) => onCambiar(evento.target.value ? vincularPlanB(cover, evento.target.value, id) : quitarPlanB(cover))}
          value={valorSelector}
        >
          <option value="">{t("Sin Plan B")}</option>
          {valorSelector && !candidatos.some((c) => c.id === valorSelector) && <option value={valorSelector}>{t("Localización no disponible")}</option>}
          {aptas.length > 0 && (
            <optgroup label={t("Marcadas como aptas")}>
              {aptas.map((c) => (
                <option key={c.id} value={c.id}>
                  {etiquetaCandidato(c)}
                </option>
              ))}
            </optgroup>
          )}
          {otras.length > 0 && (
            <optgroup label={t("Otras localizaciones del proyecto")}>
              {otras.map((c) => (
                <option key={c.id} value={c.id}>
                  {etiquetaCandidato(c)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>

      {cover.planB && (
        <label className="mt-3 block text-[11px] font-semibold text-[#31382f]">
          {t("Condiciones o tiempo de activación")}
          <input
            className={`${campo} mt-1`}
            data-cover-nota=""
            disabled={!editable}
            maxLength={MAX_NOTA_COVER}
            onChange={(evento) => onCambiar(cambiarNotaPlanB(cover, evento.target.value))}
            placeholder={t("Si llueve antes de las 08:00 · avisar con 2 h")}
            value={cover.planB.nota}
          />
        </label>
      )}

      {planB && (
        <div className="mt-3 border border-[#e5e8e1] bg-[#FBFAF7] p-2.5 text-xs text-[#31382f]" data-cover-resumen="">
          <p className="font-semibold text-[#14362B]">{planB.nombre}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <span data-cover-distancia="">{planB.km !== null && planB.minutos !== null ? `${formatearKm(planB.km)} · ≈ ${formatoMinutos(planB.minutos)}` : t("Distancia sin estimar")}</span>
            <span className={`px-2 py-0.5 text-[10px] font-semibold ${clasesTonoSemaforo[TONO[planB.permiso.nivel]]}`} data-cover-permiso={planB.permiso.nivel}>
              {t(planB.permiso.etiqueta)}
            </span>
          </p>
          {planB.avisos.map((texto) => (
            <p className="mt-1 text-[#8a6410]" key={texto}>
              {t(texto)}
            </p>
          ))}
        </div>
      )}
      {contexto?.planBPerdido && (
        <p className="mt-3 flex items-start gap-1.5 border-l-4 border-[#9a4338] bg-[#f1e3e0] px-3 py-2 text-xs font-semibold text-[#9a4338]" data-cover-perdido="" role="status">
          <TriangleAlert aria-hidden="true" className="mt-px shrink-0" size={14} /> {t("El Plan B vinculado ya no está en el catálogo.")}
        </p>
      )}
      {contexto && contexto.esPlanBDe.length > 0 && (
        <p className="mt-3 text-xs text-[#31382f]" data-cover-inverso="">
          <b>{t("Es el Plan B de")}:</b> {contexto.esPlanBDe.map((d) => (d.nota ? `${d.nombre} (${d.nota})` : d.nombre)).join(" · ")}
        </p>
      )}
      {aviso && (
        <p className="mt-3 flex items-start gap-1.5 border-l-4 border-[#b68a3a] bg-[#fbf0d2] px-3 py-2 text-xs font-semibold text-[#8a6410]" data-cover-aviso="" role="status">
          <TriangleAlert aria-hidden="true" className="mt-px shrink-0" size={14} /> {t(aviso)}
        </p>
      )}
    </section>
  );
}
