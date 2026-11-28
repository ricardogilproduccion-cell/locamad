"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, LoaderCircle, RefreshCw, Sun, Sunrise, Sunset, Wind } from "lucide-react";
import { cargarPrevision, describirCodigo, horaMagica, nivelLluvia, nivelViento, type DiaMeteo, type IconoTiempo, type NivelAviso } from "@/lib/meteo";
import { useIdioma } from "./IdiomaContexto";

const ICONOS: Record<IconoTiempo, typeof Sun> = {
  sol: Sun,
  parcial: CloudSun,
  nublado: Cloud,
  niebla: CloudFog,
  llovizna: CloudDrizzle,
  lluvia: CloudRain,
  nieve: CloudSnow,
  tormenta: CloudLightning,
};

const CLASE_AVISO: Record<NivelAviso, string> = {
  ok: "bg-[#E8F2EA] text-[#2C6B44]",
  atencion: "bg-[#FBF0D2] text-[#8A6410]",
  alto: "bg-[#F6E1DC] text-[#9A3B2C]",
};

interface Resultado {
  clave: string;
  intento: number;
  datos?: DiaMeteo[];
  error?: boolean;
}

export default function VentanaMeteo({ latitud, longitud }: { latitud: number; longitud: number }) {
  const { t, locale } = useIdioma();
  const clave = `${latitud.toFixed(5)},${longitud.toFixed(5)}`;
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    const control = new AbortController();
    cargarPrevision(latitud, longitud, control.signal)
      .then((datos) => setResultado({ clave, intento, datos }))
      .catch(() => {
        if (!control.signal.aborted) setResultado({ clave, intento, error: true });
      });
    return () => control.abort();
  }, [clave, intento, latitud, longitud]);

  const cargando = !resultado || resultado.clave !== clave || resultado.intento !== intento;
  const datos = !cargando ? resultado?.datos : undefined;
  const dia = (fecha: string, largo = false) =>
    new Intl.DateTimeFormat(locale, { weekday: largo ? "long" : "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${fecha}T12:00:00Z`));

  if (cargando) {
    return (
      <p className="mt-3 flex items-center gap-2 text-xs text-[#6B6962]" role="status">
        <LoaderCircle className="animate-spin" size={14} /> {t("Consultando la previsión...")}
      </p>
    );
  }

  if (!datos) {
    return (
      <div className="mt-3 rounded-xl border border-[#EBC2B9] bg-[#FBEDEA] p-3 text-xs text-[#8F3A2B]" role="alert">
        {t("No se pudo obtener la previsión meteorológica. Comprueba la conexión e inténtalo de nuevo.")}
        <button className="ml-2 inline-flex items-center gap-1 font-semibold underline underline-offset-2" onClick={() => setIntento((n) => n + 1)} type="button">
          <RefreshCw size={12} /> {t("Reintentar")}
        </button>
      </div>
    );
  }

  const hoy = datos[0];
  const magica = hoy.amanecer !== "—" && hoy.atardecer !== "—" ? horaMagica(hoy.amanecer, hoy.atardecer) : null;

  return (
    <div className="mt-3 space-y-2.5">
      <div className="overflow-x-auto rounded-2xl border border-[#D6D3D1]/70 bg-white">
        <table className="w-full min-w-[520px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#D6D3D1]/50 text-[9px] font-bold uppercase tracking-[0.1em] text-[#A0784A]">
              <th className="px-3 py-2">{t("Día")}</th>
              <th className="px-2 py-2">{t("Máx. / mín.")}</th>
              <th className="px-2 py-2">{t("Lluvia")}</th>
              <th className="px-2 py-2">{t("Viento")}</th>
              <th className="px-2 py-2">{t("Amanecer")}</th>
              <th className="px-2 py-2">{t("Atardecer")}</th>
            </tr>
          </thead>
          <tbody>
            {datos.map((d) => {
              const { icono, etiqueta } = describirCodigo(d.codigo);
              const Icono = ICONOS[icono];
              const viento = nivelViento(d.rachas, d.viento);
              const lluvia = nivelLluvia(d.lluvia);
              return (
                <tr className="border-b border-[#F7F6F3] last:border-b-0" key={d.fecha}>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <Icono aria-hidden="true" className="shrink-0 text-[#14362B]" size={18} />
                      <span>
                        <span className="block font-semibold capitalize text-[#111111]">{dia(d.fecha)}</span>
                        <span className="block text-[10px] text-[#8C8A82]">{t(etiqueta)}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-2 font-mono">
                    <span className="font-semibold text-[#111111]">{Math.round(d.tmax)}°</span>
                    <span className="text-[#8C8A82]"> / {Math.round(d.tmin)}°</span>
                  </td>
                  <td className="px-2 py-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${CLASE_AVISO[lluvia]}`}>
                      <Droplets size={11} /> {d.lluvia != null ? `${d.lluvia}%` : "—"}
                    </span>
                  </td>
                  <td className="px-2 py-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${CLASE_AVISO[viento]}`}
                      title={d.rachas != null ? `${t("Rachas")}: ${Math.round(d.rachas)} km/h` : undefined}
                    >
                      <Wind size={11} /> {d.viento != null ? Math.round(d.viento) : "—"} km/h
                    </span>
                    {d.rachas != null && <span className="ml-1 text-[10px] text-[#8C8A82]">({t("rachas")} {Math.round(d.rachas)})</span>}
                  </td>
                  <td className="px-2 py-2 font-mono font-semibold text-[#111111]">{d.amanecer}</td>
                  <td className="px-2 py-2 font-mono font-semibold text-[#111111]">{d.atardecer}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {magica && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-[11px] text-[#7A4E14]">
          <span className="font-bold uppercase tracking-[0.08em]">{t("Hora mágica de hoy (aprox.)")}</span>
          <span className="flex items-center gap-1 font-mono">
            <Sunrise size={13} /> {magica.mananaDesde}–{magica.mananaHasta}
          </span>
          <span className="flex items-center gap-1 font-mono">
            <Sunset size={13} /> {magica.tardeDesde}–{magica.tardeHasta}
          </span>
        </div>
      )}

      <p className="text-[10px] leading-4 text-[#8C8A82]">
        {t("Previsión Open-Meteo (modelo regional, resolución de varios km) para estas coordenadas. Viento: ≥ 25 km/h vigilar palios y banderas; ≥ 40 km/h no recomendable para drones, grúas ni plataformas. Orientativo: consulta AEMET antes del rodaje.")}
      </p>
    </div>
  );
}
