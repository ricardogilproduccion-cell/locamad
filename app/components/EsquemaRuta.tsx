"use client";

import { useMemo } from "react";
import { alertasLogisticas, tieneCoordenadas, type LocalizacionJornada, type ParadaCalculada } from "@/lib/jornada";
import { proyectarEsquema } from "@/lib/esquema-ruta";
import { formatearKm } from "@/lib/direccion";
import { useIdioma } from "./IdiomaContexto";

/**
 * Esquema de la ruta del día: base de producción, paradas numeradas en orden y tramos. Cada parada se colorea según su peor
 * alerta logística (ZBEDEP, gálibo, kW, permiso). Es una vista esquemática (sin mapa de fondo) para entender el día de un vistazo.
 */
export default function EsquemaRuta({ paradas, base, km, minutos }: { paradas: readonly ParadaCalculada[]; base: LocalizacionJornada | null; km: number; minutos: number }) {
  const { t } = useIdioma();
  const esquema = useMemo(() => {
    const puntos = [
      ...(tieneCoordenadas(base) ? [{ clave: "base", latitud: base.latitud, longitud: base.longitud }] : []),
      ...paradas.flatMap((p, i) => (tieneCoordenadas(p.loc) ? [{ clave: `p${i}`, latitud: p.loc.latitud, longitud: p.loc.longitud }] : [])),
    ];
    return proyectarEsquema(puntos, 640, 210, 30);
  }, [paradas, base]);

  const nivelDe = (loc: LocalizacionJornada | null) => {
    const lista = alertasLogisticas(loc);
    return lista.some((a) => a.nivel === "alerta") ? "alerta" : lista.some((a) => a.nivel === "aviso") ? "aviso" : "ok";
  };

  const paradasConPunto = paradas.map((p, i) => ({ p, i, punto: esquema.puntos.get(`p${i}`) })).filter((x) => x.punto);
  if (paradasConPunto.length === 0) return null;
  const basePunto = esquema.puntos.get("base");
  const secuencia = [...(basePunto ? [basePunto] : []), ...paradasConPunto.map((x) => x.punto!), ...(basePunto ? [basePunto] : [])];
  const trazado = secuencia.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");

  return (
    <figure className="esquema-ruta" data-esquema-ruta>
      <svg aria-label={`${t("Esquema de la ruta")}: ${paradasConPunto.length} ${t("paradas")}${basePunto ? ` · ${t("con base de producción")}` : ""}`} role="img" viewBox={`0 0 ${esquema.ancho} ${esquema.alto}`}>
        <polyline className="esquema-ruta-linea" fill="none" points={trazado} />
        {basePunto && (
          <g transform={`translate(${basePunto.x.toFixed(1)} ${basePunto.y.toFixed(1)})`}>
            <rect className="esquema-ruta-base" height="22" rx="3" width="22" x="-11" y="-11" />
            <text className="esquema-ruta-texto" dy="4" textAnchor="middle">B</text>
          </g>
        )}
        {paradasConPunto.map(({ p, i, punto }) => (
          <g data-nivel={nivelDe(p.loc)} key={p.parada.id} transform={`translate(${punto!.x.toFixed(1)} ${punto!.y.toFixed(1)})`}>
            <title>{`${i + 1}. ${p.loc?.nombre ?? ""}`}</title>
            <circle className="esquema-ruta-nodo" r="12" />
            <text className="esquema-ruta-texto" dy="4" textAnchor="middle">{i + 1}</text>
          </g>
        ))}
      </svg>
      <figcaption>
        <span>
          <i data-nivel="ok" /> {t("Sin alertas")}
        </span>
        <span>
          <i data-nivel="aviso" /> {t("Por confirmar")}
        </span>
        <span>
          <i data-nivel="alerta" /> {t("Requiere acción")}
        </span>
        {minutos > 0 && (
          <strong>
            {formatearKm(km)} · {minutos} min
          </strong>
        )}
      </figcaption>
    </figure>
  );
}
