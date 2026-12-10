"use client";

import { useId } from "react";
import { ClipboardCheck } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { PERMISO_TIPOS } from "@/lib/propiedad-permisos";
import {
  CHECKS_VIABILIDAD,
  DEPARTAMENTOS_NOTAS,
  DEPARTAMENTOS_VISITA,
  ESTADOS_VIABILIDAD,
  MAX_NOTA_DEPARTAMENTO,
  avanceVisita,
  conCheck,
  conNotaDepartamento,
  conPermisoTipo,
  conPunto,
  leerNotasDepartamento,
  leerTechScout,
  resumenViabilidad,
  type DepartamentoNota,
} from "@/lib/tech-scout";

const clasesNivel = {
  neutro: "bg-[#eceee9] text-[#31382f]",
  verde: "bg-[#e1f0e5] text-[#2c6b44]",
  ambar: "bg-[#fbf0d2] text-[#8a6410]",
  rojo: "bg-[#f1e3e0] text-[#9a4338]",
} as const;

const etiquetaNivel = { neutro: "Sin valorar", verde: "Viable", ambar: "A revisar", rojo: "Con problemas" } as const;

/**
 * Tech Scout: notas por departamento y checklist de viabilidad técnica.
 * Solo se pinta para el equipo interno (el llamador no lo monta en vista de cliente ni para invitados),
 * y sus datos no están en ninguna lista blanca de salida.
 */
export default function TechScout({
  notas,
  techScout,
  onNotas,
  onTechScout,
  editable,
  prefijo,
}: {
  notas: unknown;
  techScout: unknown;
  onNotas: (notas: ReturnType<typeof leerNotasDepartamento>) => void;
  onTechScout: (techScout: ReturnType<typeof leerTechScout>) => void;
  editable: boolean;
  prefijo?: string;
}) {
  const { t } = useIdioma();
  const base = useId();
  const id = prefijo ?? base;
  const notasLeidas = leerNotasDepartamento(notas);
  const tech = leerTechScout(techScout);
  const resumen = resumenViabilidad(tech);
  const avance = avanceVisita(tech);
  const verificados = new Set(tech.puntos ?? []);

  return (
    <section aria-label={t("Tech Scout")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-tech-scout="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <ClipboardCheck aria-hidden="true" size={13} /> {t("Tech Scout")}
        </h3>
        <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${clasesNivel[resumen.nivel]}`} data-nivel-viabilidad={resumen.nivel}>
          {t(etiquetaNivel[resumen.nivel])} · {resumen.ok}/{resumen.total}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {DEPARTAMENTOS_NOTAS.map((departamento) => {
          const campo = `${id}-nota-${departamento.id}`;
          return (
            <label className="block text-[11px] font-semibold text-[#31382f]" htmlFor={campo} key={departamento.id}>
              {t(departamento.etiqueta)}
              <textarea
                className="mt-1 min-h-20 w-full resize-y border border-[#dfe3db] bg-white p-2 text-xs font-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]"
                disabled={!editable}
                id={campo}
                maxLength={MAX_NOTA_DEPARTAMENTO}
                onChange={(evento) => onNotas(conNotaDepartamento(notasLeidas, departamento.id as DepartamentoNota, evento.target.value))}
                placeholder={t(departamento.ayuda)}
                value={notasLeidas[departamento.id] ?? ""}
              />
            </label>
          );
        })}
      </div>

      <h4 className="mt-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Viabilidad técnica")}</h4>
      <ul className="mt-2 space-y-2">
        {CHECKS_VIABILIDAD.map((check) => {
          const actual = tech.checks[check.id];
          return (
            <li className="border border-[#e5e8e1] p-2" key={check.id}>
              <p className="text-xs font-semibold text-[#31382f]">{t(check.etiqueta)}</p>
              <p className="text-[11px] text-[#5D645B]">{t(check.ayuda)}</p>
              <div aria-label={t(check.etiqueta)} className="mt-1.5 flex flex-wrap gap-1.5" role="group">
                {ESTADOS_VIABILIDAD.map((estado) => (
                  <button
                    aria-pressed={actual === estado.id}
                    className={`min-h-8 rounded-full border px-3 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                      actual === estado.id ? `border-current ${clasesNivel[estado.tono]}` : "border-[#D6D3D1]/70 bg-white text-[#31382f] hover:bg-[#F4F1EA]"
                    }`}
                    data-check={`${check.id}:${estado.id}`}
                    disabled={!editable}
                    key={estado.id}
                    onClick={() => onTechScout(conCheck(tech, check.id, estado.id))}
                    type="button"
                  >
                    {t(estado.etiqueta)}
                  </button>
                ))}
              </div>
              {check.id === "permiso" && (
                <select
                  aria-label={t("Tipo de permiso requerido")}
                  className="mt-2 h-9 w-full border border-[#dfe3db] bg-white px-2 text-xs text-[#111111] disabled:bg-[#f4f1ea]"
                  disabled={!editable}
                  onChange={(evento) => onTechScout(conPermisoTipo(tech, evento.target.value))}
                  value={tech.permisoTipo ?? ""}
                >
                  <option value="">{t("Sin definir")}</option>
                  {PERMISO_TIPOS.map(([valor, etiqueta]) => (
                    <option key={valor} value={valor}>
                      {t(etiqueta)}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-baseline justify-between gap-3">
        <h4 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Visita técnica por departamento")}</h4>
        <span className="font-mono text-[11px] font-semibold text-[#14362B]" data-avance-visita={avance.porcentaje}>
          {avance.porcentaje}% · {avance.hechos}/{avance.total}
        </span>
      </div>
      <div aria-label={t("Porcentaje de revisión completado")} aria-valuemax={100} aria-valuemin={0} aria-valuenow={avance.porcentaje} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eceee9]" role="progressbar">
        <div className="h-full bg-[#C5A45D] transition-[width]" style={{ width: `${avance.porcentaje}%` }} />
      </div>
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
        {DEPARTAMENTOS_VISITA.map((departamento, indice) => (
          <fieldset className="border border-[#e5e8e1] p-2" data-departamento-visita={departamento.id} key={departamento.id}>
            <legend className="px-1 text-xs font-semibold text-[#31382f]">
              {t(departamento.etiqueta)} <span className="font-mono text-[10px] text-[#5D645B]">{avance.departamentos[indice].porcentaje}%</span>
            </legend>
            {departamento.puntos.map((punto) => (
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[11px] leading-4 text-[#31382f]" key={punto.id}>
                <input
                  checked={verificados.has(punto.id)}
                  className="size-4 shrink-0 accent-[#14362B]"
                  data-punto={punto.id}
                  disabled={!editable}
                  onChange={(evento) => onTechScout(conPunto(tech, punto.id, evento.target.checked))}
                  type="checkbox"
                />
                {t(punto.etiqueta)}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </section>
  );
}
