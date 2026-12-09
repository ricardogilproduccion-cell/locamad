"use client";

import { CloudRain } from "lucide-react";
import type { ContextoCover, NivelPermisoCover } from "@/lib/cover-sets";
import { clasesTonoSemaforo } from "@/lib/gestion-localizacion";
import { formatearKm } from "@/lib/direccion";
import { formatoMinutos } from "@/lib/matriz-distancias";
import { useIdioma } from "./IdiomaContexto";

const TONO: Record<NivelPermisoCover, keyof typeof clasesTonoSemaforo> = { ok: "verde", aviso: "ambar", alerta: "rojo" };

/** Plan B de una parada en una sola línea (hoja impresa y texto): nombre, distancia, permiso y condiciones. */
export function textoCover(cover: ContextoCover): string {
  if (cover.planB) return cover.planB.frase.replace(/^Plan B: /, "");
  if (cover.planBPerdido) return "el Plan B vinculado ya no está en el catálogo";
  return `este set es el Plan B de ${cover.esPlanBDe.map((d) => d.nombre).join(", ")}`;
}

/**
 * Plan B / Cover Set de una parada de la hoja de jornada, con la distancia y el estado del permiso. INTERNO: el llamador solo lo monta
 * con los datos operativos (equipo de gestión), nunca en vista de cliente ni para invitados.
 */
export default function CoverSetParada({ cover }: { cover: ContextoCover }) {
  const { t } = useIdioma();
  const { planB } = cover;
  return (
    <div className="mt-2 border border-[#e5e8e1] bg-[#FBFAF7] p-2.5 text-xs text-[#31382f]" data-cover-jornada="">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-stone-500">
        <CloudRain aria-hidden="true" size={12} /> {t("Plan B / Cover Set")}
        {planB && <span className="font-sans text-xs font-semibold normal-case tracking-normal text-[#14362B]">{planB.nombre}</span>}
      </p>
      {planB && (
        <>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <span data-cover-distancia="">{planB.km !== null && planB.minutos !== null ? `${formatearKm(planB.km)} · ≈ ${formatoMinutos(planB.minutos)}` : t("Distancia sin estimar")}</span>
            <span className={`px-2 py-0.5 text-[10px] font-semibold ${clasesTonoSemaforo[TONO[planB.permiso.nivel]]}`} data-cover-permiso={planB.permiso.nivel}>
              {t(planB.permiso.etiqueta)}
            </span>
          </p>
          {planB.nota && <p className="mt-1 italic">{planB.nota}</p>}
          {planB.avisos.map((aviso) => (
            <p className="mt-1 text-[#8a6410]" key={aviso}>
              {t(aviso)}
            </p>
          ))}
        </>
      )}
      {cover.planBPerdido && <p className="mt-1.5 text-[#9a4338]">{t("El Plan B vinculado ya no está en el catálogo.")}</p>}
      {cover.esPlanBDe.length > 0 && (
        <p className="mt-1.5" data-cover-inverso="">
          {t("Es el Plan B de")}: {cover.esPlanBDe.map((d) => d.nombre).join(", ")}
        </p>
      )}
    </div>
  );
}
