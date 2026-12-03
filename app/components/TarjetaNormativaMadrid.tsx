"use client";

import { Landmark, ShieldAlert, Truck } from "lucide-react";
import { evaluarNormativaMadrid, type EvaluacionNormativaMadrid, type TonoNormativa } from "@/lib/madridNormativa";
import { useIdioma } from "./IdiomaContexto";

const ESTILO: Record<TonoNormativa, { caja: string; titulo: string; insignia: string; punto: string }> = {
  // ZBEDEP: ámbar con insignia roja
  zbedep: {
    caja: "border-[#E9C9B8] bg-[#FBF1EB]",
    titulo: "text-[#8F3A2B]",
    insignia: "border-[#C4503F] bg-[#F6E1DC] text-[#9A3B2C]",
    punto: "bg-[#D9774F]",
  },
  // SER / interior M-30: azul piedra
  ser: {
    caja: "border-[#C9D8E2] bg-[#EEF3F6]",
    titulo: "text-[#2F5872]",
    insignia: "border-[#5E8BA6] bg-[#DDE8EF] text-[#2F5872]",
    punto: "bg-[#5E8BA6]",
  },
  // Exterior M-30 y resto de municipios: verde
  estandar: {
    caja: "border-[#B8D2BF] bg-[#E8F2EA]",
    titulo: "text-[#285C3E]",
    insignia: "border-[#5E9B73] bg-[#D6EBDB] text-[#285C3E]",
    punto: "bg-[#5E9B73]",
  },
};

/**
 * Evaluación de una localización guardada. Si la ficha tiene ZBEDEP marcada a mano pero la geometría
 * aproximada no la detecta, se respeta la marca del usuario (se evalúa como distrito Centro).
 */
export function evaluarLocalizacion(localizacion: {
  latitud: number;
  longitud: number;
  distritoBarrio: string | null;
  direccion: string;
  esZbedepCentro: boolean;
}): EvaluacionNormativaMadrid {
  const evaluacion = evaluarNormativaMadrid(localizacion.latitud, localizacion.longitud, localizacion.distritoBarrio ?? undefined, localizacion.direccion);
  if (localizacion.esZbedepCentro && !evaluacion.enZbedep) {
    return evaluarNormativaMadrid(localizacion.latitud, localizacion.longitud, "Centro", localizacion.direccion);
  }
  return evaluacion;
}

interface Props {
  evaluacion: EvaluacionNormativaMadrid;
  /** Versión resumida (formularios): sin restricciones ni aviso legal. */
  compacta?: boolean;
  className?: string;
}

/** Caja "Normativa y Permisos (Madrid)" con código de color según la zona. */
export default function TarjetaNormativaMadrid({ evaluacion, compacta = false, className = "" }: Props) {
  const { t } = useIdioma();
  const estilo = ESTILO[evaluacion.tono];
  const zonas = [
    evaluacion.enZbedepCentro && "ZBEDEP Distrito Centro",
    evaluacion.enZbedepPlazaEliptica && "ZBEDEP Plaza Elíptica",
    evaluacion.enInteriorM30 && "Interior M-30 (SER)",
  ].filter((zona): zona is string => Boolean(zona));

  return (
    <div className={`rounded-2xl border p-3.5 ${estilo.caja} ${className}`} role="group" aria-label={t("Normativa y Permisos (Madrid)")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] ${estilo.titulo}`}>
          {evaluacion.tono === "zbedep" ? <ShieldAlert size={14} /> : <Landmark size={14} />}
          {t("Normativa y Permisos (Madrid)")}
        </h4>
        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${estilo.insignia}`}>{t(evaluacion.nivelRestriccion)}</span>
      </div>

      {zonas.length > 0 && (
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          {zonas.map((zona) => (
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-semibold text-[#4A4842]" key={zona}>
              {t(zona)}
            </span>
          ))}
        </p>
      )}

      <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#6B6962]">{t("Permisos necesarios")}</p>
      <ul className="mt-1 space-y-1">
        {evaluacion.permisosRequeridos.map((permiso) => (
          <li className="flex items-start gap-2 text-[11px] leading-4 text-[#2B2F2A]" key={permiso}>
            <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${estilo.punto}`} />
            {t(permiso)}
          </li>
        ))}
      </ul>

      {evaluacion.antelacionDiasHabiles !== null && (
        <p className="mt-2 text-[11px] font-semibold text-[#2B2F2A]">
          {t("Plazo recomendado de solicitud")}: {evaluacion.antelacionDiasHabiles} {t("días hábiles")}
          {evaluacion.nivelRestriccion === "MEDIA (SER / M-30)" ? ` (${t("señalización con 48-72 h")})` : ""}
        </p>
      )}

      {!compacta && (
        <>
          <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#6B6962]">{t("Restricciones de tonelaje y etiqueta ambiental")}</p>
          <ul className="mt-1 space-y-1">
            {evaluacion.restricciones.map((restriccion) => (
              <li className="text-[11px] leading-4 text-[#4A4842]" key={restriccion}>
                {t(restriccion)}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-2.5 flex items-start gap-2 rounded-xl bg-white/70 px-2.5 py-2 text-[11px] leading-4 text-[#2B2F2A]">
        <Truck className={`mt-0.5 shrink-0 ${estilo.titulo}`} size={14} />
        <span>
          <b>{t("Basecamp")}:</b> {t(evaluacion.recomendacionBasecamp)}
        </span>
      </p>

      {!compacta && (
        <p className="mt-2 text-[10px] leading-4 text-[#6B6962]">
          {t("Información orientativa basada en zonas aproximadas: confirma trámites, plazos y restricciones con el Ayuntamiento de Madrid.")}
        </p>
      )}
    </div>
  );
}
