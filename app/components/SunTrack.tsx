"use client";

import { Compass, Sun } from "lucide-react";
import {
  HORAS_DOSSIER,
  HORAS_RODAJE,
  ORIENTACIONES,
  cardinalDeAzimut,
  formatoHora,
  lineaDelDia,
  luzEnHora,
  orientacionDeTexto,
  orientacionEstimada,
  type EstadoLuz,
  type Orientacion,
} from "@/lib/luz-solar";
import { useIdioma } from "./IdiomaContexto";

interface Props {
  latitud: number;
  longitud: number;
  /** Texto libre ya registrado en la ficha ("Sur", "Fachada oeste"...). */
  orientacionRegistrada: string | null;
  /** Orientación editada a mano (id) y hora elegida, si existen. */
  orientacionGuardada?: string;
  horaGuardada?: number;
  /** Sin esta función el bloque es de solo lectura. */
  onCambiar?: (cambios: { orientacionFachada?: string; horaLuz?: number }) => void;
}

const COLOR_ESTADO: Record<EstadoLuz, { tarjeta: string; barra: string }> = {
  directo: { tarjeta: "border-[#EBD3AE] bg-[#FBF3E6] text-[#7A4E14]", barra: "bg-[#E0A640]" },
  rasante: { tarjeta: "border-[#EBD9B5] bg-[#FBF6E8] text-[#7A5E1C]", barra: "bg-[#EBC879]" },
  cenital: { tarjeta: "border-[#EBC2B9] bg-[#FBEDEA] text-[#8F3A2B]", barra: "bg-[#D9774F]" },
  sombra: { tarjeta: "border-[#C9D8E2] bg-[#EEF3F6] text-[#2F5872]", barra: "bg-[#8FB0C4]" },
  contraluz: { tarjeta: "border-[#D3D2E0] bg-[#F1F0F7] text-[#4A4780]", barra: "bg-[#9A97C7]" },
  noche: { tarjeta: "border-[#D6D5D0] bg-[#F1F0EC] text-[#4A4842]", barra: "bg-[#BDBAB2]" },
};

export const TITULO_ESTADO: Record<EstadoLuz, string> = {
  directo: "Sol directo sobre la fachada",
  rasante: "Sol rasante / oblicuo",
  sombra: "Fachada en sombra",
  contraluz: "Contraluz: el sol queda a la espalda de la fachada",
  cenital: "Luz cenital",
  noche: "Sol bajo el horizonte",
};

export const DESCRIPCION_ESTADO: Record<EstadoLuz, string> = {
  directo: "Sol de frente a la fachada: buena modelación, atención a rebotes y reflejos en cristales.",
  rasante: "Sol oblicuo: relieve y textura en la fachada, sombras largas sobre la calle.",
  sombra: "Fachada en sombra: luz suave y homogénea; no hace falta controlar el sol.",
  contraluz: "Fachada a contraluz: luz de ambiente baja, útil para siluetas; necesitará rebote o aporte.",
  cenital: "Sol alto: sombras cortas y duras, ojeras en rostros y poca modelación.",
  noche: "No hay luz natural: solo luz artificial.",
};

const etiquetaOrientacion = (id: Orientacion) => ORIENTACIONES.find((o) => o.id === id)?.etiqueta ?? id;

/** Resuelve orientación y hora efectivas (guardadas > registradas > estimadas). */
export function resolverSunTrack(
  latitud: number,
  orientacionRegistrada: string | null,
  orientacionGuardada?: string,
  horaGuardada?: number,
) {
  const editada = orientacionDeTexto(orientacionGuardada);
  const base = orientacionEstimada(latitud, orientacionRegistrada);
  const orientacion: Orientacion = editada ?? base.id;
  const hora = (HORAS_RODAJE as readonly number[]).includes(horaGuardada ?? -1) ? (horaGuardada as number) : 12;
  return { orientacion, hora, estimada: !editada && base.estimada, editada: Boolean(editada) };
}

export default function SunTrack({ latitud, longitud, orientacionRegistrada, orientacionGuardada, horaGuardada, onCambiar }: Props) {
  const { t } = useIdioma();
  const { orientacion, hora, estimada, editada } = resolverSunTrack(latitud, orientacionRegistrada, orientacionGuardada, horaGuardada);
  const luz = luzEnHora(latitud, longitud, orientacion, hora);
  const color = COLOR_ESTADO[luz.estado];
  const dia = lineaDelDia(latitud, longitud, orientacion);
  const editable = Boolean(onCambiar);
  const mostrarOpuesta = luz.estado === "sombra" || luz.estado === "contraluz";

  return (
    <div className="mt-3 space-y-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B6962]">{t("Hora de rodaje")}</p>
        <div aria-label={t("Hora de rodaje")} className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup">
          {HORAS_RODAJE.map((h) => (
            <button
              aria-checked={h === hora}
              className={`h-8 rounded-full border px-3 font-mono text-[11px] font-semibold transition-colors disabled:cursor-default ${
                h === hora ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#4A4842] hover:border-[#14362B]/50"
              }`}
              disabled={!editable}
              key={h}
              onClick={() => onCambiar?.({ horaLuz: h })}
              role="radio"
              type="button"
            >
              {formatoHora(h)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B6962]">{t("Orientación de la fachada / calle")}</p>
          <span className="flex items-center gap-2 text-[10px] text-[#8C8A82]">
            <span className="rounded-full bg-[#F1F0EC] px-2 py-0.5 font-semibold">{editada ? t("Editada") : estimada ? t("Estimada") : t("Registrada")}</span>
            {editable && editada && (
              <button className="font-semibold text-[#14362B] underline underline-offset-2" onClick={() => onCambiar?.({ orientacionFachada: "" })} type="button">
                {t("Restablecer")}
              </button>
            )}
          </span>
        </div>
        <div aria-label={t("Orientación de la fachada")} className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-8" role="radiogroup">
          {ORIENTACIONES.map((o) => (
            <button
              aria-checked={o.id === orientacion}
              className={`flex h-9 flex-col items-center justify-center rounded-lg border text-[11px] font-bold leading-none transition-colors disabled:cursor-default ${
                o.id === orientacion ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#4A4842] hover:border-[#14362B]/50"
              }`}
              disabled={!editable}
              key={o.id}
              onClick={() => onCambiar?.({ orientacionFachada: o.id })}
              role="radio"
              title={t(o.etiqueta)}
              type="button"
            >
              {o.id}
              <span className="mt-0.5 text-[8px] font-medium opacity-70">{o.grados}°</span>
            </button>
          ))}
        </div>
        {estimada && (
          <p className="mt-1.5 text-[10px] leading-4 text-[#8C8A82]">
            {t("Orientación estimada según la ubicación; confírmala en la visita técnica o edítala aquí.")}
          </p>
        )}
      </div>

      <div aria-live="polite" className={`rounded-2xl border p-3.5 ${color.tarjeta}`}>
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-white/70">
            <Sun size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-snug">
              {t(TITULO_ESTADO[luz.estado])} · <span className="font-mono">{formatoHora(hora)}</span>
            </p>
            <p className="mt-1 text-[11px] leading-4 opacity-90">{t(DESCRIPCION_ESTADO[luz.estado])}</p>
            {mostrarOpuesta && (
              <p className="mt-1 text-[11px] font-medium leading-4">
                {t("La fachada opuesta (orientada al")} {t(etiquetaOrientacion(luz.opuesta))}) {t("sí recibe el sol.")}
              </p>
            )}
            {luz.dorada && <p className="mt-1 text-[11px] font-semibold">{t("Hora dorada: luz cálida y baja.")}</p>}
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-current/15 pt-2.5 text-[11px]">
          <div>
            <dt className="text-[9px] uppercase tracking-[0.08em] opacity-70">{t("Altura solar")}</dt>
            <dd className="font-mono font-semibold">{luz.altura.toFixed(0)}°</dd>
          </div>
          <div>
            <dt className="text-[9px] uppercase tracking-[0.08em] opacity-70">{t("Azimut")}</dt>
            <dd className="flex items-center gap-1 font-mono font-semibold">
              <Compass size={11} /> {luz.azimut.toFixed(0)}° {cardinalDeAzimut(luz.azimut)}
            </dd>
          </div>
          <div>
            <dt className="text-[9px] uppercase tracking-[0.08em] opacity-70">{t("Orientación de la fachada")}</dt>
            <dd className="font-semibold">{t(etiquetaOrientacion(orientacion))}</dd>
          </div>
        </dl>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B6962]">{t("Luz durante el día")}</p>
        <div className="mt-1.5 flex gap-0.5">
          {dia.map((paso) => (
            <button
              aria-label={`${formatoHora(paso.hora)} · ${t(TITULO_ESTADO[paso.estado])}`}
              className={`h-6 min-w-0 flex-1 rounded-sm ${COLOR_ESTADO[paso.estado].barra} ${paso.hora === hora ? "ring-2 ring-[#14362B] ring-offset-1" : "opacity-80"} disabled:cursor-default`}
              disabled={!editable || !(HORAS_RODAJE as readonly number[]).includes(paso.hora)}
              key={paso.hora}
              onClick={() => onCambiar?.({ horaLuz: paso.hora })}
              title={`${formatoHora(paso.hora)} · ${t(TITULO_ESTADO[paso.estado])}`}
              type="button"
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] text-[#8C8A82]">
          <span>07:00</span>
          <span>14:00</span>
          <span>21:00</span>
        </div>
      </div>
      <p className="text-[10px] leading-4 text-[#8C8A82]">
        {t("Cálculo astronómico para hoy en horario de Madrid. Orientación de la fachada, no del rodaje.")}
      </p>
    </div>
  );
}

/** Versión para el dossier impreso: horas clave con la orientación vigente. */
export function SunTrackImpresion({
  latitud,
  longitud,
  orientacionRegistrada,
  orientacionGuardada,
}: Pick<Props, "latitud" | "longitud" | "orientacionRegistrada" | "orientacionGuardada">) {
  const { t } = useIdioma();
  const { orientacion, estimada } = resolverSunTrack(latitud, orientacionRegistrada, orientacionGuardada);
  return (
    <div className="locamad-dossier-sun">
      <dl>
        <div>
          <dt>{t("Orientación de la fachada")}</dt>
          <dd>
            {t(etiquetaOrientacion(orientacion))} ({orientacion}){estimada ? ` · ${t("Estimada")}` : ""}
          </dd>
        </div>
        {HORAS_DOSSIER.map((h) => {
          const luz = luzEnHora(latitud, longitud, orientacion, h);
          return (
            <div key={h}>
              <dt>{formatoHora(h)}</dt>
              <dd>
                {t(TITULO_ESTADO[luz.estado])} · {luz.altura.toFixed(0)}° / {luz.azimut.toFixed(0)}°
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
