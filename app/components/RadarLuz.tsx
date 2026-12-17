"use client";

import { useEffect, useMemo, useState } from "react";
import { Sunset } from "lucide-react";
import { formatoHoraMadrid } from "@/lib/solar";
import {
  ETIQUETA_TIPO_LUZ,
  calidadLuz,
  cuentaAtras,
  estadoRadar,
  familiaLuz,
  formatoCuentaAtras,
  solEn,
  type VentanaLuz,
} from "@/lib/radar-luz";
import { ORIENTACIONES, type Orientacion } from "@/lib/luz-solar";

export interface PuntoRadar {
  id: string;
  nombre: string;
  barrio: string;
  latitud: number;
  longitud: number;
  orientacion: Orientacion;
  orientacionEstimada: boolean;
}

interface Fila {
  punto: PuntoRadar;
  ventana: VentanaLuz;
  minutos: number;
  calidad: ReturnType<typeof calidadLuz>;
}

type Grupo = "golden-ahora" | "golden-pronto" | "blue-ahora" | "blue-pronto";

const TITULO_GRUPO: Record<Grupo, string> = {
  "golden-ahora": "En Golden Hour ahora",
  "golden-pronto": "Golden Hour en la próxima hora",
  "blue-ahora": "En Hora azul ahora",
  "blue-pronto": "Hora azul en la próxima hora",
};
const ORDEN: Grupo[] = ["golden-ahora", "golden-pronto", "blue-ahora", "blue-pronto"];

/** Panel desplegable "A caza de luz": qué localizaciones del proyecto están o entran en luz mágica en la próxima hora. */
export default function RadarLuz({
  puntos,
  proyecto,
  onElegir,
  onCerrar,
}: {
  puntos: readonly PuntoRadar[];
  proyecto: string;
  onElegir: (id: string) => void;
  onCerrar: () => void;
}) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(new Date()), 20000);
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", cerrar);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener("keydown", cerrar);
    };
  }, [onCerrar]);

  const grupos = useMemo(() => {
    const resultado: Record<Grupo, Fila[]> = { "golden-ahora": [], "golden-pronto": [], "blue-ahora": [], "blue-pronto": [] };
    for (const punto of puntos) {
      const estado = estadoRadar(punto.latitud, punto.longitud, ahora, 60);
      const ventana = estado.enCurso ?? estado.proxima;
      if (!ventana) continue;
      const instante = estado.enCurso ? ahora : ventana.inicio;
      const posicion = solEn(punto.latitud, punto.longitud, instante);
      if (!posicion) continue;
      const familia = familiaLuz(ventana.tipo);
      const grupo = `${familia}-${estado.enCurso ? "ahora" : "pronto"}` as Grupo;
      resultado[grupo].push({
        punto,
        ventana,
        minutos: estado.enCurso ? (estado.minutosRestantes ?? 0) : (estado.minutosHasta ?? 0),
        calidad: calidadLuz(punto.orientacion, posicion.azimut, posicion.elevacion),
      });
    }
    // Primero las que tienen luz frontal.
    const peso = { frontal: 0, lateral: 1, contraluz: 2, noche: 3 } as const;
    for (const grupo of ORDEN) resultado[grupo].sort((a, b) => peso[a.calidad.tono] - peso[b.calidad.tono] || a.minutos - b.minutos);
    return resultado;
  }, [puntos, ahora]);

  const total = ORDEN.reduce((suma, grupo) => suma + grupos[grupo].length, 0);
  const madrid = cuentaAtras(40.4168, -3.7038, ahora);

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-40" onClick={onCerrar} />
      <div
        aria-label="A caza de luz"
        className="absolute top-full z-50 mt-2 flex max-h-[75vh] flex-col max-md:inset-x-3 md:left-0 md:w-[min(28rem,92vw)] overflow-hidden rounded-md border border-[#D6D3D1]/70 bg-white shadow-lg"
        role="dialog"
      >
        <div className="border-b border-[#D6D3D1]/50 px-5 py-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-stone-500">
            <Sunset size={12} /> A caza de luz · {formatoHoraMadrid(ahora)} Madrid
          </p>
          <h2 className="mt-1 font-serif text-2xl tracking-tight text-[#111111]">Radar de luz</h2>
          <p className="mt-0.5 truncate text-xs text-stone-600">{proyecto} · {puntos.length} localizaciones analizadas</p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {total === 0 ? (
            <div className="py-6 text-center">
              <Sunset className="mx-auto text-stone-400" size={26} />
              <p className="mt-3 font-serif text-lg text-[#111111]">Ninguna localización entra en luz mágica en la próxima hora</p>
              {madrid.golden && (
                <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-stone-500">
                  Próxima: {madrid.golden.etiqueta} {madrid.golden.enCurso ? "(termina" : "(en"} {formatoCuentaAtras(madrid.golden.objetivo.getTime() - ahora.getTime())})
                </p>
              )}
            </div>
          ) : (
            ORDEN.filter((grupo) => grupos[grupo].length > 0).map((grupo) => (
              <section className="mt-3 first:mt-0" key={grupo}>
                <h3 className="flex items-center gap-2 border-b border-[#D6D3D1]/50 pb-1.5 font-mono text-[10px] uppercase tracking-wider text-stone-500">
                  <span className={`size-2 rounded-full ${grupo.startsWith("golden") ? "bg-[#C27A2C]" : "bg-[#6B7FA8]"}`} />
                  {TITULO_GRUPO[grupo]} <span className="text-stone-600">({grupos[grupo].length})</span>
                </h3>
                <ul>
                  {grupos[grupo].map((fila) => (
                    <li key={fila.punto.id}>
                      <button
                        className="flex w-full items-center gap-3 border-b border-[#D6D3D1]/40 px-1 py-2.5 text-left transition-colors duration-200 hover:bg-[#F1F0EC]"
                        onClick={() => {
                          onElegir(fila.punto.id);
                          onCerrar();
                        }}
                        type="button"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-serif text-[16px] leading-tight text-[#111111]">{fila.punto.nombre}</span>
                          <span className="mt-0.5 block truncate font-mono text-[10px] uppercase tracking-wider text-stone-500">
                            {[
                              fila.punto.barrio,
                              `Fachada ${ORIENTACIONES.find((o) => o.id === fila.punto.orientacion)?.id}${fila.punto.orientacionEstimada ? " (est.)" : ""}`,
                              fila.calidad.texto,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="shrink-0 text-right font-mono text-[11px] uppercase tracking-wider text-stone-600">
                          {grupo.endsWith("ahora") ? `${fila.minutos} min` : `en ${fila.minutos} min`}
                          <span className="block text-[9px] text-stone-500">{ETIQUETA_TIPO_LUZ[fila.ventana.tipo].replace("Golden Hour de ", "G.H. ").replace("Hora azul de ", "H. azul ")}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <p className="border-t border-[#D6D3D1]/50 px-5 py-2 text-[10px] leading-4 text-stone-500">
          La orientación de cada fachada se toma de la ficha; si falta, se estima (est.) a partir de las coordenadas.
        </p>
      </div>
    </>
  );
}
