"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ClipboardPlus, Sun } from "lucide-react";
import {
  calcularLuzSolar,
  cardinalDeAzimut,
  fechaIsoMadrid,
  formatoHoraDecimal,
  formatoHoraMadrid,
  formatoTramo,
  posicionSolarEnHora,
} from "@/lib/solar";
import { useIdioma } from "./IdiomaContexto";

export interface ConoSolar {
  id: string;
  azimut: number;
  elevacion: number;
  hora: string;
}

interface Props {
  localizacionId: string;
  nombre: string;
  latitud: number;
  longitud: number;
  /** Fecha prevista de rodaje ya guardada en la ficha (YYYY-MM-DD). */
  fechaRodaje?: string;
  /** Si se pasa, al cambiar la fecha se guarda como fecha de rodaje de la ficha. */
  onGuardarFecha?: (fecha: string) => void;
  /** Cono solar para el mapa: se emite al mover el slider o cambiar la fecha (null = ocultarlo). */
  onCono: (cono: ConoSolar | null) => void;
  coneActivo: boolean;
  onAñadirANotas?: (texto: string) => void;
  /** Sección desplegada al montar (cuando está en su propia pestaña). */
  abierto?: boolean;
}

const HORA_MIN = 6;
const HORA_MAX = 22;

function Brujula({ azimut }: { azimut: number }) {
  return (
    <svg aria-hidden="true" className="size-20 shrink-0" viewBox="-50 -50 100 100">
      <circle className="fill-[#FBF3E6] stroke-[#E7D3AE]" r="44" strokeWidth="1.5" />
      {["N", "E", "S", "O"].map((letra, i) => (
        <text
          className="fill-[#8C8A82] text-[9px] font-bold"
          key={letra}
          textAnchor="middle"
          x={Math.round(Math.sin((i * 90 * Math.PI) / 180) * 36)}
          y={Math.round(-Math.cos((i * 90 * Math.PI) / 180) * 36) + 3}
        >
          {letra}
        </text>
      ))}
      <g transform={`rotate(${azimut})`}>
        <line stroke="#C27A2C" strokeLinecap="round" strokeWidth="3" x1="0" x2="0" y1="4" y2="-24" />
        <circle cx="0" cy="-26" fill="#E0A640" r="6" stroke="#C27A2C" strokeWidth="1.5" />
      </g>
      <circle fill="#14362B" r="3.5" />
    </svg>
  );
}

/** Sección desplegable "Luz y Sol": horarios exactos del día y posición del sol a la hora elegida. */
export default function PanelLuzSol({ localizacionId, nombre, latitud, longitud, fechaRodaje, onGuardarFecha, onCono, coneActivo, onAñadirANotas, abierto = false }: Props) {
  const { t } = useIdioma();
  const [fecha, setFecha] = useState(fechaRodaje || fechaIsoMadrid());
  const [hora, setHora] = useState(17.5);

  const luz = useMemo(() => calcularLuzSolar(latitud, longitud, fecha), [latitud, longitud, fecha]);
  const sol = useMemo(() => posicionSolarEnHora(latitud, longitud, fecha, hora), [latitud, longitud, fecha, hora]);

  const emitir = (nuevaFecha: string, nuevaHora: number) => {
    const posicion = posicionSolarEnHora(latitud, longitud, nuevaFecha, nuevaHora);
    onCono(posicion ? { id: localizacionId, azimut: posicion.azimut, elevacion: posicion.elevacion, hora: formatoHoraDecimal(nuevaHora) } : null);
  };

  if (!luz || !sol) {
    return <p className="text-xs text-[#737a71]">{t("Sin coordenadas válidas para calcular la luz solar.")}</p>;
  }

  const cardinal = cardinalDeAzimut(sol.azimut);
  const filas: ReadonlyArray<readonly [string, string]> = [
    ["Amanecer", formatoHoraMadrid(luz.sunrise)],
    ["Hora azul (mañana)", formatoTramo(luz.blueHourMorning)],
    ["Hora dorada (mañana)", formatoTramo(luz.goldenHourMorning)],
    ["Hora dorada (tarde)", formatoTramo(luz.goldenHourEvening)],
    ["Atardecer", formatoHoraMadrid(luz.sunset)],
    ["Hora azul (tarde)", formatoTramo(luz.blueHourEvening)],
  ];

  const resumen = () =>
    [
      `Luz natural · ${nombre} · ${fecha.split("-").reverse().join("/")} (Madrid)`,
      `Amanecer ${formatoHoraMadrid(luz.sunrise)} · Atardecer ${formatoHoraMadrid(luz.sunset)}`,
      `Hora dorada: mañana ${formatoTramo(luz.goldenHourMorning)} · tarde ${formatoTramo(luz.goldenHourEvening)}`,
      `Hora azul: mañana ${formatoTramo(luz.blueHourMorning)} · tarde ${formatoTramo(luz.blueHourEvening)}`,
      `A las ${formatoHoraDecimal(hora)}: sol al ${cardinal} (${Math.round(sol.azimut)}°), elevación ${sol.elevacion.toFixed(0)}°${sol.elevacion <= 0 ? " (bajo el horizonte)" : ""}`,
    ].join("\n");

  return (
    <details open={abierto} className="locamad-no-print group rounded-xl border border-[#D6D3D1]/70 bg-white open:shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 text-sm font-semibold text-[#14362B] [&::-webkit-details-marker]:hidden">
        <Sun className="text-[#C27A2C]" size={16} />
        {t("Luz y Sol")}
        <span className="ml-auto font-mono text-[11px] font-normal text-[#737a71]">
          {formatoHoraMadrid(luz.sunrise)} → {formatoHoraMadrid(luz.sunset)}
        </span>
        <ChevronDown className="transition-transform group-open:rotate-180" size={15} />
      </summary>

      <div className="space-y-4 border-t border-[#D6D3D1]/50 px-3.5 pb-4 pt-3.5">
        <label className="flex items-center justify-between gap-3 text-xs font-medium text-[#50594f]">
          {t("Fecha prevista de rodaje")}
          <input
            className="h-9 rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]"
            onChange={(event) => {
              const valor = event.target.value;
              if (!valor) return;
              setFecha(valor);
              onGuardarFecha?.(valor);
              if (coneActivo) emitir(valor, hora);
            }}
            type="date"
            value={fecha}
          />
        </label>

        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[#50594f]">{t("Hora")}</span>
            <span className="font-mono text-2xl font-semibold text-[#14362B]">{formatoHoraDecimal(hora)}</span>
          </div>
          <input
            aria-label={t("Hora del día")}
            className="mt-1.5 w-full accent-[#C27A2C]"
            max={HORA_MAX}
            min={HORA_MIN}
            onChange={(event) => {
              const nueva = Number(event.target.value);
              if (!Number.isFinite(nueva)) return;
              setHora(nueva);
              emitir(fecha, nueva);
            }}
            step={0.25}
            type="range"
            value={hora}
          />
          <div className="flex justify-between font-mono text-[10px] text-[#8C8A82]">
            <span>06:00</span>
            <span>14:00</span>
            <span>22:00</span>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[#EBD3AE] bg-[#FBF3E6] p-3">
          <Brujula azimut={sol.azimut} />
          <div className="min-w-0 text-[#7A4E14]">
            <p className="text-lg font-semibold leading-tight">
              {t("Sol al")} {cardinal} <span className="font-mono text-sm font-medium">· {Math.round(sol.azimut)}°</span>
            </p>
            <p className="mt-0.5 text-xs">
              {t("Elevación")} <span className="font-mono font-semibold">{sol.elevacion.toFixed(1)}°</span>
              {sol.elevacion <= 0 && <span> · {t("bajo el horizonte")}</span>}
            </p>
            <p className="mt-1 text-[11px] text-[#7A5E1C]">
              {coneActivo ? t("Cono solar visible en el mapa") : t("Mueve el slider para ver el cono solar en el mapa")}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {filas.map(([etiqueta, valor]) => (
            <div className="flex items-baseline justify-between gap-2 border-b border-[#D6D3D1]/50 pb-1.5 text-xs" key={etiqueta}>
              <dt className="text-[#6B6962]">{t(etiqueta)}</dt>
              <dd className="font-mono font-semibold text-[#111111]">{valor}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-2">
          {onAñadirANotas && (
            <button
              className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F]"
              onClick={() => onAñadirANotas(resumen())}
              type="button"
            >
              <ClipboardPlus size={14} /> {t("Añadir datos de luz a notas de scouting")}
            </button>
          )}
          {coneActivo && (
            <button
              className="h-9 rounded-full border border-[#D6D3D1]/70 px-4 text-xs font-semibold text-[#6B6962] transition-colors hover:bg-[#F4F1EA]"
              onClick={() => onCono(null)}
              type="button"
            >
              {t("Ocultar cono del mapa")}
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
