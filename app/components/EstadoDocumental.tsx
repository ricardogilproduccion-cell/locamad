"use client";

import { useId } from "react";
import { FileCheck2 } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { ESTADOS_FIANZA, cambiarEstadoFianza, leerCierre, type EstadoFianza } from "@/lib/cierre-localizacion";
import { ESTADOS_CONTRATO, ESTADOS_POLIZA, leerDocumental, puntosDocumentales, type EstadoContrato, type EstadoPoliza, type TonoDocumental } from "@/lib/estado-documental";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import { situacionPermiso } from "@/lib/panel-ejecutivo";

const CLASE_TONO: Record<TonoDocumental, string> = {
  ok: "bg-[#e1f0e5] text-[#2c6b44]",
  aviso: "bg-[#fbf0d2] text-[#8a6410]",
  alerta: "bg-[#f1e3e0] text-[#9a4338]",
  neutro: "bg-[#F0EEE9] text-[#4A4842]",
};

const selector = "h-10 w-full border border-[#dfe3db] bg-white px-2 text-xs font-semibold text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea] sm:h-9";

/**
 * Resumen operativo de cierre de la ficha: permiso, contrato, póliza/RC, fianza y entrega del espacio. SOLO equipo interno:
 * el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function EstadoDocumental({
  gestion,
  onCambiar,
  editable,
  hoy,
}: {
  gestion: Partial<GestionLocalizacion> | undefined;
  onCambiar: (cambios: Partial<GestionLocalizacion>) => void;
  editable: boolean;
  /** Fecha de hoy (YYYY-MM-DD), para la de devolución de la fianza. */
  hoy: string;
}) {
  const { t } = useIdioma();
  const id = useId();
  const documental = leerDocumental(gestion?.documental);
  const puntos = puntosDocumentales(gestion, situacionPermiso(gestion));

  const control = (punto: (typeof puntos)[number]["id"]) => {
    if (punto === "contrato" || punto === "poliza") {
      const opciones = punto === "contrato" ? ESTADOS_CONTRATO : ESTADOS_POLIZA;
      return (
        <select
          aria-labelledby={`${id}-${punto}`}
          className={selector}
          data-documental={punto}
          disabled={!editable}
          onChange={(evento) => onCambiar({ documental: { ...documental, [punto]: evento.target.value as EstadoContrato & EstadoPoliza } })}
          value={documental[punto]}
        >
          {opciones.map((opcion) => (
            <option key={opcion.id} value={opcion.id}>
              {t(opcion.etiqueta)}
            </option>
          ))}
        </select>
      );
    }
    if (punto === "fianza") {
      return (
        <select
          aria-labelledby={`${id}-fianza`}
          className={selector}
          data-documental="fianza"
          disabled={!editable}
          onChange={(evento) => onCambiar({ cierre: cambiarEstadoFianza(gestion?.cierre, evento.target.value as EstadoFianza, hoy) })}
          value={leerCierre(gestion?.cierre).fianza}
        >
          {ESTADOS_FIANZA.map((estado) => (
            <option key={estado.id} value={estado.id}>
              {t(estado.etiqueta)}
            </option>
          ))}
        </select>
      );
    }
    return <span className="text-[11px] text-[#5D645B]">{t(punto === "permiso" ? "Según el trámite del permiso" : "Se marca en el acta de cierre")}</span>;
  };

  return (
    <section aria-label={t("Estado documental")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-estado-documental="">
      <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
        <FileCheck2 aria-hidden="true" size={13} /> {t("Estado documental")}
      </h3>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>
      <ul className="mt-2 divide-y divide-[#F0EEE9]">
        {puntos.map((punto) => (
          <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 py-2 sm:grid-cols-[9rem_8rem_1fr]" data-documental-punto={punto.id} key={punto.id}>
            <span className="text-xs font-semibold text-[#31382f]" id={`${id}-${punto.id}`}>
              {t(punto.etiqueta)}
            </span>
            <span className={`justify-self-end rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:justify-self-start ${CLASE_TONO[punto.tono]}`}>{t(punto.valor)}</span>
            <div className="col-span-2 sm:col-span-1">{control(punto.id)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
