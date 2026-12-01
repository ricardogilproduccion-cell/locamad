"use client";

import {
  HORAS_DOSSIER,
  ORIENTACIONES,
  formatoHora,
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
  /** Orientación editada a mano (id), si existe. */
  orientacionGuardada?: string;
}

export const TITULO_ESTADO: Record<EstadoLuz, string> = {
  directo: "Sol directo sobre la fachada",
  rasante: "Sol rasante / oblicuo",
  sombra: "Fachada en sombra",
  contraluz: "Contraluz: el sol queda a la espalda de la fachada",
  cenital: "Luz cenital",
  noche: "Sol bajo el horizonte",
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
  const hora = Number.isInteger(horaGuardada) && (horaGuardada as number) >= 6 && (horaGuardada as number) <= 22 ? (horaGuardada as number) : 12;
  return { orientacion, hora, estimada: !editada && base.estimada, editada: Boolean(editada) };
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
