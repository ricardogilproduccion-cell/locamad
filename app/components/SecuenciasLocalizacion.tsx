"use client";

import { useId } from "react";
import { Clapperboard, Plus, Trash2 } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import {
  EFECTOS_SECUENCIA,
  INTERIOR_EXTERIOR,
  MAX_AMBIENTACION,
  MAX_SINOPSIS,
  MAX_MINUTOS_SECUENCIA,
  MAX_NUMERO_SECUENCIA,
  MAX_SECUENCIAS,
  anadirSecuencia,
  cambiarSecuencia,
  formatoDuracion,
  fraseResumenSecuencias,
  quitarSecuencia,
  resumenSecuencias,
  type EfectoSecuencia,
  type InteriorExterior,
  type SecuenciaLocalizacion,
} from "@/lib/secuencias-localizacion";

const campo = "mt-1 h-10 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";
const rotulo = "block text-[11px] font-semibold text-[#31382f]";

const CLASE_EFECTO: Record<EfectoSecuencia, string> = {
  dia: "bg-[#fbf0d2] text-[#8a6410]",
  noche: "bg-[#e3e8f1] text-[#33476b]",
  atardecer: "bg-[#f6e1d3] text-[#9a4a22]",
};

/**
 * Desglose de secuencias y ambientación de la localización: número de secuencia, efecto (día / noche / atardecer), notas de
 * arte y tiempo estimado de rodaje. SOLO equipo interno: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function SecuenciasLocalizacion({
  secuencias,
  onCambiar,
  editable,
  prefijo,
}: {
  secuencias: readonly SecuenciaLocalizacion[];
  onCambiar: (secuencias: SecuenciaLocalizacion[]) => void;
  editable: boolean;
  prefijo?: string;
}) {
  const { t } = useIdioma();
  const base = useId();
  const id = prefijo ?? base;
  const resumen = resumenSecuencias(secuencias);
  const llena = secuencias.length >= MAX_SECUENCIAS;

  return (
    <section aria-label={t("Secuencias y ambientación")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-secuencias-localizacion="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <Clapperboard aria-hidden="true" size={13} /> {t("Secuencias y ambientación")}
        </h3>
        {resumen.total > 0 && (
          <span className="font-mono text-[11px] text-[#14362B]" data-secuencias-resumen="">
            {fraseResumenSecuencias(resumen, secuencias)}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente. Se resume en la tarjeta de la hoja de jornada.")}</p>

      {secuencias.length === 0 && <p className="mt-3 text-xs text-[#5D645B]">{t("Sin secuencias asignadas a este set.")}</p>}

      <ul className="mt-3 space-y-2.5">
        {secuencias.map((secuencia, indice) => (
          <li className="border border-[#e5e8e1] bg-[#FBFAF7] p-3" data-secuencia={secuencia.id} key={secuencia.id}>
            <div className="grid gap-2.5 sm:grid-cols-[7rem_1fr_8rem]">
              <label className={rotulo} htmlFor={`${id}-${secuencia.id}-numero`}>
                {t("Nº de secuencia")}
                <input
                  className={campo}
                  data-secuencia-numero=""
                  disabled={!editable}
                  id={`${id}-${secuencia.id}-numero`}
                  maxLength={MAX_NUMERO_SECUENCIA}
                  onChange={(evento) => onCambiar(cambiarSecuencia(secuencias, secuencia.id, { numero: evento.target.value }))}
                  placeholder="12A"
                  value={secuencia.numero}
                />
              </label>
              <div>
                <span className={rotulo} id={`${id}-${secuencia.id}-efecto`}>
                  {t("Efecto")}
                </span>
                <div aria-labelledby={`${id}-${secuencia.id}-efecto`} className="mt-1 flex h-10 overflow-hidden border border-[#dfe3db]" role="radiogroup">
                  {EFECTOS_SECUENCIA.map((efecto) => (
                    <button
                      aria-checked={secuencia.efecto === efecto.id}
                      className={`flex-1 px-2 text-xs font-semibold transition-colors disabled:cursor-default ${secuencia.efecto === efecto.id ? CLASE_EFECTO[efecto.id] : "bg-white text-[#5D645B] hover:bg-[#F4F1EA]"}`}
                      data-secuencia-efecto={efecto.id}
                      disabled={!editable}
                      key={efecto.id}
                      onClick={() => onCambiar(cambiarSecuencia(secuencias, secuencia.id, { efecto: efecto.id }))}
                      role="radio"
                      type="button"
                    >
                      {t(efecto.etiqueta)}
                    </button>
                  ))}
                </div>
              </div>
              <label className={rotulo} htmlFor={`${id}-${secuencia.id}-minutos`}>
                {t("Tiempo estimado (min)")}
                <input
                  className={campo}
                  data-secuencia-minutos=""
                  disabled={!editable}
                  id={`${id}-${secuencia.id}-minutos`}
                  inputMode="numeric"
                  max={MAX_MINUTOS_SECUENCIA}
                  min={0}
                  onChange={(evento) => {
                    const valor = evento.target.value.trim() === "" ? null : Number(evento.target.value);
                    onCambiar(cambiarSecuencia(secuencias, secuencia.id, { minutos: valor !== null && Number.isFinite(valor) ? valor : null }));
                  }}
                  placeholder="90"
                  type="number"
                  value={secuencia.minutos ?? ""}
                />
                {secuencia.minutos !== null && secuencia.minutos >= 60 && <span className="mt-0.5 block text-[10px] font-normal text-[#5D645B]">{formatoDuracion(secuencia.minutos)}</span>}
              </label>
            </div>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[7rem_1fr]">
              <label className={rotulo} htmlFor={`${id}-${secuencia.id}-ie`}>
                INT / EXT
                <select
                  className={campo}
                  data-secuencia-ie=""
                  disabled={!editable}
                  id={`${id}-${secuencia.id}-ie`}
                  onChange={(evento) => onCambiar(cambiarSecuencia(secuencias, secuencia.id, { ie: (evento.target.value || undefined) as InteriorExterior | undefined }))}
                  value={secuencia.ie ?? ""}
                >
                  <option value="">{t("Sin indicar")}</option>
                  {INTERIOR_EXTERIOR.map((opcion) => (
                    <option key={opcion.id} value={opcion.id}>
                      {opcion.etiqueta}
                    </option>
                  ))}
                </select>
              </label>
              <label className={rotulo} htmlFor={`${id}-${secuencia.id}-sinopsis`}>
                {t("Sinopsis breve")}
                <input
                  className={campo}
                  data-secuencia-sinopsis=""
                  disabled={!editable}
                  id={`${id}-${secuencia.id}-sinopsis`}
                  maxLength={MAX_SINOPSIS}
                  onChange={(evento) => onCambiar(cambiarSecuencia(secuencias, secuencia.id, { sinopsis: evento.target.value }))}
                  value={secuencia.sinopsis ?? ""}
                />
              </label>
            </div>
            <label className={`${rotulo} mt-2.5`} htmlFor={`${id}-${secuencia.id}-arte`}>
              {t("Época, ambientación y arte")}
              <textarea
                className="mt-1 min-h-16 w-full border border-[#dfe3db] bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]"
                data-secuencia-ambientacion=""
                disabled={!editable}
                id={`${id}-${secuencia.id}-arte`}
                maxLength={MAX_AMBIENTACION}
                onChange={(evento) => onCambiar(cambiarSecuencia(secuencias, secuencia.id, { ambientacion: evento.target.value }))}
                placeholder={t("Elementos a ocultar, cartelería, intervención, época…")}
                rows={2}
                value={secuencia.ambientacion}
              />
            </label>
            {editable && (
              <button
                aria-label={`${t("Quitar secuencia")} ${indice + 1}`}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#A33C32] hover:underline"
                data-secuencia-quitar=""
                onClick={() => onCambiar(quitarSecuencia(secuencias, secuencia.id))}
                type="button"
              >
                <Trash2 aria-hidden="true" size={12} /> {t("Quitar secuencia")}
              </button>
            )}
          </li>
        ))}
      </ul>

      {editable && (
        <button
          className="mt-3 inline-flex min-h-10 items-center gap-1.5 border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F1F4F1] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
          data-secuencia-anadir=""
          disabled={llena}
          onClick={() => onCambiar(anadirSecuencia(secuencias))}
          type="button"
        >
          <Plus aria-hidden="true" size={14} /> {t("Añadir secuencia")}
        </button>
      )}
    </section>
  );
}
