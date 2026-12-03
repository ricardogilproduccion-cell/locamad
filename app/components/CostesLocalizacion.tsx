"use client";

import { useId } from "react";
import { FileSignature, Wallet } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { formatoEuros, parseImporte, type GestionLocalizacion } from "@/lib/gestion-localizacion";
import { MAX_CONCEPTO, conCoste, desgloseCoste, leerCostes } from "@/lib/costes-localizacion";

const campo = "mt-1 h-10 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";
const rotulo = "block text-[11px] font-semibold text-[#31382f]";
const euros = (valor: number) => formatoEuros.format(valor);

/**
 * Control económico de la localización: tarifa base por jornada, tasas y ocupación de vía pública, fianza y costes extra.
 * SOLO roles internos autorizados: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function CostesLocalizacion({
  gestion,
  onChange,
  editable,
  jornadasRodaje,
  jornadasMontaje,
  estimacionTasas,
  prefijo,
  onGenerarContrato,
}: {
  gestion: Partial<GestionLocalizacion>;
  onChange: (cambios: Partial<GestionLocalizacion>) => void;
  editable: boolean;
  jornadasRodaje: number;
  jornadasMontaje: number;
  /** Estimación municipal de tasas (la del panel de Permisos y Presupuesto), solo como referencia. */
  estimacionTasas?: number | null;
  prefijo?: string;
  /** Abre el generador de Contrato / Location Release de esta ficha (documento interno: solo se pasa a equipo de gestión). */
  onGenerarContrato?: () => void;
}) {
  const { t } = useIdioma();
  const base = useId();
  const id = prefijo ?? base;
  const costes = leerCostes(gestion.costes);
  const desglose = desgloseCoste({
    tarifaRodaje: parseImporte(gestion.tarifaRodaje),
    tarifaMontaje: parseImporte(gestion.tarifaMontaje),
    jornadasRodaje,
    jornadasMontaje,
    costes: gestion.costes,
  });
  // Se edita el texto tal cual se escribe; leerCostes descarta lo que no sea un importe al guardar o sumar.
  const texto = (campoCoste: "tasas" | "fianza" | "extra") => (gestion.costes as Record<string, string> | undefined)?.[campoCoste] ?? "";
  const cambiar = (campoCoste: "tasas" | "fianza" | "extra" | "extraConcepto", valor: string) => onChange({ costes: conCoste(gestion.costes, campoCoste, valor) });

  return (
    <section aria-label={t("Control económico")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-costes-localizacion="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <Wallet aria-hidden="true" size={13} /> {t("Control económico")}
        </h3>
        <span className="font-serif text-lg leading-none text-[#14362B]" data-coste-total>
          {euros(desglose.coste)}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <label className={rotulo} htmlFor={`${id}-tarifa`}>
          {t("Tarifa base por jornada (€)")}
          <input
            className={campo}
            disabled={!editable}
            id={`${id}-tarifa`}
            inputMode="decimal"
            min={0}
            onChange={(evento) => onChange({ tarifaRodaje: evento.target.value })}
            placeholder="0"
            type="number"
            value={gestion.tarifaRodaje ?? ""}
          />
        </label>
        <label className={rotulo} htmlFor={`${id}-tasas`}>
          {t("Tasas y ocupación de vía pública (€)")}
          <input className={campo} disabled={!editable} id={`${id}-tasas`} inputMode="decimal" min={0} onChange={(evento) => cambiar("tasas", evento.target.value)} placeholder="0" type="number" value={texto("tasas")} />
          {typeof estimacionTasas === "number" && estimacionTasas > 0 && (
            <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-normal text-[#5D645B]">
              {t("Estimación municipal")}: {euros(estimacionTasas)}
              {editable && texto("tasas") === "" && (
                <button className="font-semibold text-[#14362B] underline" data-usar-estimacion="" onClick={() => cambiar("tasas", String(Math.round(estimacionTasas * 100) / 100))} type="button">
                  {t("Usar")}
                </button>
              )}
            </span>
          )}
        </label>
        <label className={rotulo} htmlFor={`${id}-fianza`}>
          {t("Fianza (€)")}
          <input className={campo} disabled={!editable} id={`${id}-fianza`} inputMode="decimal" min={0} onChange={(evento) => cambiar("fianza", evento.target.value)} placeholder="0" type="number" value={texto("fianza")} />
          <span className="mt-1 block text-[11px] font-normal text-[#5D645B]">{t("Se devuelve: no cuenta como coste, pero hay que depositarla.")}</span>
        </label>
        <label className={rotulo} htmlFor={`${id}-extra`}>
          {t("Costes extra de localización (€)")}
          <input className={campo} disabled={!editable} id={`${id}-extra`} inputMode="decimal" min={0} onChange={(evento) => cambiar("extra", evento.target.value)} placeholder="0" type="number" value={texto("extra")} />
        </label>
        <label className={`${rotulo} sm:col-span-2`} htmlFor={`${id}-concepto`}>
          {t("Concepto de los costes extra")}
          <input
            className={campo}
            disabled={!editable}
            id={`${id}-concepto`}
            maxLength={MAX_CONCEPTO}
            onChange={(evento) => cambiar("extraConcepto", evento.target.value)}
            placeholder={t("Limpieza, vigilancia, seguridad, daños…")}
            value={costes.extraConcepto ?? ""}
          />
        </label>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-[#e5e8e1] pt-2.5 text-xs text-[#31382f]" data-desglose-coste="">
        <dt>
          {t("Alquiler")} ({desglose.jornadasRodaje} {t(desglose.jornadasRodaje === 1 ? "jornada" : "jornadas")})
        </dt>
        <dd className="text-right font-mono">{euros(desglose.alquilerRodaje + desglose.alquilerMontaje)}</dd>
        <dt>{t("Tasas y vía pública")}</dt>
        <dd className="text-right font-mono">{euros(desglose.tasas)}</dd>
        <dt>{t("Costes extra")}</dt>
        <dd className="text-right font-mono">{euros(desglose.extra)}</dd>
        <dt className="font-semibold">{t("Coste estimado")}</dt>
        <dd className="text-right font-mono font-semibold">{euros(desglose.coste)}</dd>
        <dt>{t("Fianza a depositar")}</dt>
        <dd className="text-right font-mono" data-fianza>
          {euros(desglose.fianza)}
        </dd>
      </dl>
      {desglose.sinTarifa && <p className="mt-2 text-[11px] text-[#8a6410]">{t("Sin tarifa base: el coste está incompleto.")}</p>}
      {onGenerarContrato && (
        <div className="mt-3 border-t border-[#e5e8e1] pt-3">
          <button
            className="inline-flex min-h-10 items-center gap-2 bg-[#14362B] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F] sm:min-h-9"
            data-generar-contrato=""
            onClick={onGenerarContrato}
            type="button"
          >
            <FileSignature aria-hidden="true" size={14} /> {t("Generar Contrato / Location Release")}
          </button>
          <p className="mt-1.5 text-[11px] text-[#5D645B]">{t("Borrador con tarifa, fianza y fechas de esta ficha, listo para revisar y descargar en PDF.")}</p>
        </div>
      )}
    </section>
  );
}
