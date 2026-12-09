"use client";

import { ArrowDown, TriangleAlert } from "lucide-react";
import { formatearKm } from "@/lib/direccion";
import { hhmm, type ParadaCalculada } from "@/lib/jornada";
import { MARGEN_AJUSTADO_MIN, resumenTramos, tramosDeJornada, type NivelTramo } from "@/lib/tramos-jornada";

const CLASE: Record<NivelTramo, string> = {
  alerta: "border-[#9a4338] bg-[#f1e3e0] text-[#9a4338]",
  aviso: "border-[#b68a3a] bg-[#fbf0d2] text-[#8a6410]",
  ok: "border-[#2c6b44] bg-[#e1f0e5] text-[#2c6b44]",
  info: "border-[#D6D3D1] bg-[#F4F1EA] text-[#4A4842]",
};

const ROTULO: Record<NivelTramo, string> = { alerta: "Revisar", aviso: "Ajustado", ok: "Holgado", info: "Encadenado" };

/**
 * Encadenamiento de los sets del día: horario de cada bloque, traslado estimado entre sets consecutivos y margen que sobra,
 * con avisos de solapamientos y de márgenes muy justos. SOLO equipo interno (tiempos operativos): el llamador no lo monta
 * para invitados ni en vista de cliente.
 */
export default function TramosJornada({ paradas }: { paradas: readonly ParadaCalculada[] }) {
  if (paradas.length < 2) return null;
  const tramos = tramosDeJornada(paradas);
  const resumen = resumenTramos(tramos);
  const nombre = (p: ParadaCalculada) => p.loc?.nombre ?? "Localización no disponible";

  return (
    <section aria-label="Tramos horarios y traslados" className="locamad-no-print mt-4 border border-[#D6D3D1]/70 bg-white p-3.5" data-tramos-jornada="">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-mono text-[11px] uppercase tracking-wider text-stone-500">Tramos y traslados del día</h3>
        <p className="font-mono text-[11px] text-[#14362B]" data-tramos-resumen="">
          {resumen.trasladoMin} min en coche · {formatearKm(resumen.km)}
          {resumen.alertas > 0 ? ` · ${resumen.alertas} ${resumen.alertas === 1 ? "alerta" : "alertas"}` : ""}
          {resumen.avisos > 0 ? ` · ${resumen.avisos} ${resumen.avisos === 1 ? "aviso" : "avisos"}` : ""}
        </p>
      </div>

      <ol className="mt-3">
        {paradas.map((p, i) => {
          const tramo = i > 0 ? tramos[i - 1] : null;
          return (
            <li key={p.parada.id}>
              {tramo && (
                <div className={`my-1.5 ml-3 border-l-4 px-3 py-2 text-xs ${CLASE[tramo.nivel]}`} data-tramo={tramo.estado} data-nivel={tramo.nivel}>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] uppercase tracking-wider">
                    {tramo.nivel === "alerta" || tramo.nivel === "aviso" ? <TriangleAlert aria-hidden="true" size={12} /> : <ArrowDown aria-hidden="true" size={12} />}
                    <span className="font-semibold">{ROTULO[tramo.nivel]}</span>
                    {tramo.traslado ? <span>{tramo.traslado.minutos} min · {formatearKm(tramo.traslado.km)}</span> : <span>Traslado sin estimar</span>}
                    {tramo.margenMin !== null && tramo.estado !== "encadenado" && (
                      <span>{tramo.margenMin >= 0 ? `margen ${tramo.margenMin} min` : `faltan ${Math.abs(tramo.margenMin)} min`}</span>
                    )}
                  </p>
                  <p className="mt-0.5 normal-case tracking-normal">{tramo.texto}</p>
                </div>
              )}
              <p className="flex flex-wrap items-baseline gap-x-2 py-1 text-sm text-[#111111]">
                <span className="font-mono text-[12px] text-[#14362B]" data-tramo-horario="">
                  {hhmm(p.llegada)}–{hhmm(p.fin)}
                </span>
                <span className="font-serif text-base">{nombre(p)}</span>
                <span className="font-mono text-[11px] text-stone-500">{p.parada.duracionMin} min</span>
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[11px] text-[#5D645B]">
        Traslados estimados con las coordenadas, sin tráfico en tiempo real. Se avisa de solapamientos y de márgenes de menos de {MARGEN_AJUSTADO_MIN} min cuando la llegada está fijada a mano.
      </p>
    </section>
  );
}
