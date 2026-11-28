"use client";

import { useEffect, useMemo, useState } from "react";
import { calcularLuzSolar, cardinalDeAzimut, fechaIsoMadrid, formatoHoraMadrid, posicionSolar } from "@/lib/solar";
import {
  ETIQUETA_TIPO_LUZ,
  calidadLuz,
  cuentaAtras,
  formatoCuentaAtras,
  trayectoriaDelDia,
  ventanasDelDia,
  type TonoCalidad,
} from "@/lib/radar-luz";
import { ORIENTACIONES, type Orientacion } from "@/lib/luz-solar";

const ANCHO = 320;
const ALTO = 124;
const HORIZONTE = 100;
const MARGEN = 18;

const claseCalidad: Record<TonoCalidad | "noche", string> = {
  frontal: "border-[#C27A2C]/60 text-[#8A5A1E]",
  lateral: "border-[#D6D3D1] text-stone-600",
  contraluz: "border-[#6B7FA8]/60 text-[#4A5E86]",
  noche: "border-[#D6D3D1] text-stone-500",
};

/** Cápsula astronómica en tiempo real: azimut, elevación, cuentas atrás y trayectoria del sol sobre la fachada. */
export default function CapsulaLuzSolar({ latitud, longitud, orientacion }: { latitud: number; longitud: number; orientacion: Orientacion }) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(new Date()), 1000);
    return () => window.clearInterval(intervalo);
  }, []);

  const fechaHoy = fechaIsoMadrid(ahora);
  const luz = useMemo(() => calcularLuzSolar(latitud, longitud, fechaHoy), [latitud, longitud, fechaHoy]);
  const trayectoria = useMemo(() => (luz ? trayectoriaDelDia(latitud, longitud, luz) : []), [latitud, longitud, luz]);
  const ventanas = useMemo(() => (luz ? ventanasDelDia(luz) : []), [luz]);

  const sol = posicionSolar(latitud, longitud, ahora);
  if (!luz || !sol || trayectoria.length < 2 || !luz.sunrise || !luz.sunset) {
    return <p className="text-xs text-stone-500">Sin coordenadas válidas para calcular el sol.</p>;
  }

  const t = ahora.getTime();
  const salida = luz.sunrise.getTime();
  const puesta = luz.sunset.getTime();
  const esDeDia = t >= salida && t <= puesta;
  const progreso = Math.min(1, Math.max(0, (t - salida) / (puesta - salida)));
  const cuenta = cuentaAtras(latitud, longitud, ahora);
  const calidad = calidadLuz(orientacion, sol.azimut, sol.elevacion);
  const ventanaActual = ventanas.find((v) => t >= v.inicio.getTime() && t <= v.fin.getTime());
  const nombreOrientacion = ORIENTACIONES.find((o) => o.id === orientacion)?.etiqueta ?? orientacion;

  const maxElevacion = Math.max(...trayectoria.map((p) => p.elevacion), 10);
  const x = (instante: number) => MARGEN + ((instante - salida) / (puesta - salida)) * (ANCHO - 2 * MARGEN);
  const y = (elevacion: number) => HORIZONTE - (Math.max(0, elevacion) / maxElevacion) * 78;
  const camino = (puntos: typeof trayectoria) => puntos.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.instante.getTime()).toFixed(1)},${y(p.elevacion).toFixed(1)}`).join(" ");
  const tramoGolden = (inicio: number, fin: number) => trayectoria.filter((p) => p.instante.getTime() >= inicio && p.instante.getTime() <= fin);
  const marcaX = esDeDia ? x(t) : t < salida ? MARGEN : ANCHO - MARGEN;
  const marcaY = esDeDia ? y(sol.elevacion) : HORIZONTE;

  return (
    <div className="rounded-sm border border-[#D6D3D1]/70 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">Sol ahora · {formatoHoraMadrid(ahora)} Madrid</p>
          <p className="mt-1 font-serif text-2xl leading-tight tracking-tight text-[#111111]">
            {cardinalDeAzimut(sol.azimut)} <span className="font-mono text-base text-stone-500">{Math.round(sol.azimut)}°</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-stone-600">
            Elevación {sol.elevacion.toFixed(1)}°{sol.elevacion <= 0 ? " · bajo el horizonte" : ""}
          </p>
        </div>
        <span className={`shrink-0 border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${claseCalidad[calidad.tono]}`}>{calidad.texto}</span>
      </div>

      <svg aria-label="Trayectoria del sol sobre la fachada" className="mt-3 h-auto w-full" role="img" viewBox={`0 0 ${ANCHO} ${ALTO}`}>
        <line className="stroke-[#B9B6AD]" strokeWidth="1" x1={MARGEN - 8} x2={ANCHO - MARGEN + 8} y1={HORIZONTE} y2={HORIZONTE} />
        <path className="fill-none stroke-[#B9B6AD]" d={camino(trayectoria)} strokeDasharray="3 3" strokeWidth="1.2" />
        {ventanas
          .filter((v) => v.tipo === "golden-manana" || v.tipo === "golden-tarde")
          .map((v) => {
            const puntos = tramoGolden(v.inicio.getTime(), v.fin.getTime());
            return puntos.length > 1 ? <path className="fill-none stroke-[#C27A2C]" d={camino(puntos)} key={v.tipo} strokeLinecap="round" strokeWidth="3" /> : null;
          })}
        {esDeDia && <line className="stroke-[#C27A2C]/40" strokeWidth="1" x1={marcaX} x2={marcaX} y1={marcaY} y2={HORIZONTE} />}
        <circle className={esDeDia ? "fill-[#C27A2C] stroke-[#FFFFFF]" : "fill-[#FFFFFF] stroke-[#9A948A]"} cx={marcaX} cy={marcaY} r="6" strokeWidth="2" />
        <text className="fill-[#8C8A82] font-mono" fontSize="9" textAnchor="start" x={MARGEN - 8} y={HORIZONTE + 14}>
          {formatoHoraMadrid(luz.sunrise)}
        </text>
        <text className="fill-[#8C8A82] font-mono" fontSize="9" textAnchor="end" x={ANCHO - MARGEN + 8} y={HORIZONTE + 14}>
          {formatoHoraMadrid(luz.sunset)}
        </text>
        <text className="fill-[#8C8A82] font-mono" fontSize="9" textAnchor="middle" x={ANCHO / 2} y={HORIZONTE + 14}>
          Fachada {nombreOrientacion.toLowerCase()}
        </text>
      </svg>

      <div className="mt-2" role="progressbar" aria-label="Progreso del día solar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={Math.round(progreso * 100)}>
        <div className="h-px w-full bg-[#D6D3D1]">
          <div className="h-px bg-[#C27A2C]" style={{ width: `${progreso * 100}%` }} />
        </div>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-stone-500">
          {esDeDia ? `Día solar al ${Math.round(progreso * 100)} %` : "Fuera del día solar"}
          {ventanaActual ? ` · ${ETIQUETA_TIPO_LUZ[ventanaActual.tipo]}` : ""}
        </p>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#D6D3D1]/50 pt-3">
        {cuenta.golden && (
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
              {cuenta.golden.enCurso ? `${cuenta.golden.etiqueta} · termina en` : `${cuenta.golden.etiqueta} en`}
            </dt>
            <dd className="mt-0.5 font-mono text-lg text-[#111111]">{formatoCuentaAtras(cuenta.golden.objetivo.getTime() - t)}</dd>
          </div>
        )}
        {cuenta.solar && (
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-stone-500">{cuenta.solar.etiqueta} en</dt>
            <dd className="mt-0.5 font-mono text-lg text-[#111111]">{formatoCuentaAtras(cuenta.solar.objetivo.getTime() - t)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
