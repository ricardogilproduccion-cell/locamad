"use client";

import { useEffect, useMemo, useState } from "react";
import { Route as RutaIcono, X } from "lucide-react";
import { formatearKm } from "@/lib/direccion";
import { agruparPorBase, formatoMinutos, matrizDistancias, ordenPorCercania, ordenarDestinos, type OrdenMatriz, type PuntoMatriz } from "@/lib/matriz-distancias";
import { useIdioma } from "./IdiomaContexto";

type Modo = "bases" | "sets";
const TODAS = "__todas";
/** Máximo de sets en la matriz cuadrada: más columnas dejan de ser legibles. */
const MAX_SETS_MATRIZ = 12;

interface Props {
  /** Bases de producción del proyecto (localizaciones marcadas como base y bases de las jornadas). */
  bases: readonly PuntoMatriz[];
  /** Localizaciones candidatas (las visibles en el mapa, sin descartadas). */
  candidatas: readonly PuntoMatriz[];
  /** Sets seleccionados (la selección actual del catálogo). */
  seleccion: readonly PuntoMatriz[];
  onCerrar: () => void;
  /** Lleva el mapa a una localización. */
  onVer?: (id: string) => void;
}

const boton = (activo: boolean) => `h-9 border px-3 text-xs font-semibold transition-colors ${activo ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#2B2F2A] hover:bg-[#F4F1EA]"}`;

function Celda({ traslado }: { traslado: { km: number; minutos: number } | null }) {
  if (!traslado) return <span className="text-[#6B6962]">—</span>;
  return (
    <span className="whitespace-nowrap">
      {formatearKm(traslado.km)} <span className="text-[#6B6962]">· {formatoMinutos(traslado.minutos)}</span>
    </span>
  );
}

/**
 * Matriz de distancias y tiempo estimado en vehículo técnico entre las bases de producción y las localizaciones candidatas, o entre
 * los sets seleccionados, ordenable por cercanía. INTERNO: planificación operativa; solo se monta con las herramientas del Mapa Pro
 * (equipo de gestión), nunca en vista de cliente ni para invitados.
 */
export default function MatrizDistancias({ bases, candidatas, seleccion, onCerrar, onVer }: Props) {
  const { t } = useIdioma();
  const [modo, setModo] = useState<Modo>(bases.length > 0 || seleccion.length < 2 ? "bases" : "sets");
  const [baseId, setBaseId] = useState<string>(TODAS);
  const [orden, setOrden] = useState<OrdenMatriz>("cercania");

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const baseElegida = bases.find((b) => b.id === baseId) ?? null;
  const delOrigen = useMemo(() => (baseElegida ? ordenarDestinos(baseElegida, candidatas.filter((c) => !bases.some((b) => b.id === c.id)), orden) : []), [baseElegida, candidatas, bases, orden]);
  const agrupadas = useMemo(() => agruparPorBase(bases, candidatas), [bases, candidatas]);
  const sets = seleccion.slice(0, MAX_SETS_MATRIZ);
  const matriz = useMemo(() => matrizDistancias(sets, sets), [sets]);
  const sugerido = useMemo(() => ordenPorCercania(seleccion, baseElegida ?? bases[0] ?? null), [seleccion, baseElegida, bases]);

  const ver = (id: string) => onVer?.(id);
  const nombreCorto = (nombre: string) => (nombre.length > 18 ? `${nombre.slice(0, 17)}…` : nombre);

  return (
    <div aria-label={t("Matriz de distancias")} aria-modal="true" className="locamad-no-print fixed inset-0 z-[3000] flex items-end justify-center bg-[#0E1A15]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" data-matriz-distancias="" onClick={onCerrar} role="dialog">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl" onClick={(evento) => evento.stopPropagation()}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Mapa Pro · Herramientas")}</p>
            <h2 className="flex items-center gap-2 font-serif text-xl text-[#14362B]">
              <RutaIcono aria-hidden="true" size={18} /> {t("Matriz de distancias")}
            </h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-10 shrink-0 place-items-center border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F1F0EC]" onClick={onCerrar} type="button">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div aria-label={t("Tipo de matriz")} className="grid grid-cols-2 gap-1.5 sm:max-w-md" role="radiogroup">
            <button aria-checked={modo === "bases"} className={boton(modo === "bases")} data-matriz-modo="bases" onClick={() => setModo("bases")} role="radio" type="button">
              {t("Bases → candidatas")}
            </button>
            <button aria-checked={modo === "sets"} className={boton(modo === "sets")} data-matriz-modo="sets" onClick={() => setModo("sets")} role="radio" type="button">
              {t("Entre sets seleccionados")}
            </button>
          </div>

          {modo === "bases" && (
            <section data-matriz-bases="">
              {bases.length === 0 ? (
                <p className="border border-[#E4CFA0] bg-[#FBF3DC] px-3 py-2 text-xs text-[#7A4E14]">{t("No hay bases de producción con ubicación. Marca una localización como base o asigna una base a una jornada.")}</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="text-[11px] font-semibold text-[#31382f]">
                      {t("Base de producción")}
                      <select className="mt-1 block h-9 min-w-56 border border-[#dfe3db] bg-white px-2.5 text-sm font-normal text-[#111111] outline-none focus:border-[#718a72]" data-matriz-base="" onChange={(evento) => setBaseId(evento.target.value)} value={baseId}>
                        <option value={TODAS}>{t("Todas: cada candidata con su base más cercana")}</option>
                        {bases.map((base) => (
                          <option key={base.id} value={base.id}>
                            {base.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    {baseElegida && (
                      <div aria-label={t("Ordenar por")} className="flex gap-1.5" role="radiogroup">
                        <button aria-checked={orden === "cercania"} className={boton(orden === "cercania")} data-matriz-orden="cercania" onClick={() => setOrden("cercania")} role="radio" type="button">
                          {t("Más cercanas primero")}
                        </button>
                        <button aria-checked={orden === "nombre"} className={boton(orden === "nombre")} data-matriz-orden="nombre" onClick={() => setOrden("nombre")} role="radio" type="button">
                          {t("Por nombre")}
                        </button>
                      </div>
                    )}
                  </div>

                  {baseElegida ? (
                    <table className="mt-3 w-full border-collapse bg-white text-xs" data-matriz-tabla="base">
                      <thead>
                        <tr className="border-b border-[#D6D3D1]/70 text-left font-mono text-[10px] uppercase tracking-wider text-stone-500">
                          <th className="px-2.5 py-2">#</th>
                          <th className="px-2.5 py-2">{t("Localización")}</th>
                          <th className="px-2.5 py-2">{t("Distancia · tiempo")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {delOrigen.map(({ destino, traslado }, i) => (
                          <tr className="border-b border-[#D6D3D1]/40" data-matriz-fila={destino.id} key={destino.id}>
                            <td className="px-2.5 py-1.5 font-mono text-[#6B6962]">{i + 1}</td>
                            <td className="px-2.5 py-1.5">
                              <button className="text-left font-semibold text-[#14362B] hover:underline" onClick={() => ver(destino.id)} type="button">
                                {destino.nombre}
                              </button>
                            </td>
                            <td className="px-2.5 py-1.5">
                              <Celda traslado={traslado} />
                            </td>
                          </tr>
                        ))}
                        {delOrigen.length === 0 && (
                          <tr>
                            <td className="px-2.5 py-3 text-[#6B6962]" colSpan={3}>
                              {t("No hay localizaciones candidatas.")}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <div className="mt-3 space-y-3" data-matriz-tabla="agrupada">
                      {agrupadas.grupos.map(({ base, candidatas: cercanas }) => (
                        <div className="border border-[#D6D3D1]/70 bg-white" key={base.id}>
                          <p className="border-b border-[#D6D3D1]/50 bg-[#EDECE8] px-2.5 py-1.5 text-xs font-semibold text-[#14362B]">
                            {base.nombre} <span className="font-normal text-[#6B6962]">· {cercanas.length} {t("localizaciones")}</span>
                          </p>
                          <ul className="divide-y divide-[#D6D3D1]/40 text-xs">
                            {cercanas.map(({ destino, traslado }) => (
                              <li className="flex items-center justify-between gap-3 px-2.5 py-1.5" data-matriz-fila={destino.id} key={destino.id}>
                                <button className="min-w-0 truncate text-left font-semibold text-[#14362B] hover:underline" onClick={() => ver(destino.id)} type="button">
                                  {destino.nombre}
                                </button>
                                <Celda traslado={traslado} />
                              </li>
                            ))}
                            {cercanas.length === 0 && <li className="px-2.5 py-2 text-[#6B6962]">{t("Ninguna candidata más cerca de esta base.")}</li>}
                          </ul>
                        </div>
                      ))}
                      {agrupadas.sinMedir.length > 0 && (
                        <p className="text-[11px] text-[#7A4E14]" data-matriz-sin-medir="">
                          {t("Sin ubicación, no se pueden medir")}: {agrupadas.sinMedir.map((p) => p.nombre).join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {modo === "sets" && (
            <section data-matriz-sets="">
              {seleccion.length < 2 ? (
                <p className="border border-[#E4CFA0] bg-[#FBF3DC] px-3 py-2 text-xs text-[#7A4E14]">{t("Marca dos o más localizaciones en el catálogo para ver la matriz entre sets.")}</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse bg-white text-xs" data-matriz-tabla="sets">
                      <thead>
                        <tr className="border-b border-[#D6D3D1]/70 font-mono text-[10px] uppercase tracking-wider text-stone-500">
                          <th className="px-2 py-2 text-left" />
                          {sets.map((s) => (
                            <th className="px-2 py-2 text-left" key={s.id} scope="col" title={s.nombre}>
                              {nombreCorto(s.nombre)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {matriz.map((fila) => (
                          <tr className="border-b border-[#D6D3D1]/40" key={fila.origen.id}>
                            <th className="whitespace-nowrap px-2 py-1.5 text-left font-semibold text-[#14362B]" scope="row" title={fila.origen.nombre}>
                              {nombreCorto(fila.origen.nombre)}
                            </th>
                            {fila.celdas.map(({ destino, traslado }) => (
                              <td className={`px-2 py-1.5 ${destino.id === fila.origen.id ? "bg-[#EDECE8]" : ""}`} data-matriz-celda={`${fila.origen.id}>${destino.id}`} key={destino.id}>
                                <Celda traslado={traslado} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {seleccion.length > MAX_SETS_MATRIZ && <p className="mt-1 text-[11px] text-[#6B6962]">{t("Se muestran los primeros")} {MAX_SETS_MATRIZ} {t("sets de la selección.")}</p>}
                  <div className="mt-3 border border-[#D6D3D1]/70 bg-white p-3 text-xs text-[#31382f]" data-matriz-orden-sugerido="">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">{t("Orden sugerido por cercanía")}</p>
                    <p className="mt-1 font-semibold text-[#14362B]">{sugerido.orden.map((p) => p.nombre).join(" → ")}</p>
                    <p className="mt-1 text-[#6B6962]">
                      {formatearKm(sugerido.km)} · {formatoMinutos(sugerido.minutos)} {t("entre paradas")}
                      {(baseElegida ?? bases[0]) ? ` · ${t("saliendo de")} ${(baseElegida ?? bases[0]).nombre}` : ""}
                    </p>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
        <footer className="shrink-0 border-t border-[#D6D3D1]/50 bg-white px-4 py-2 text-[10px] text-[#6B6962]">{t("Trazados y tiempos aproximados; no sustituyen a la cartografía oficial ni al tráfico real.")}</footer>
      </div>
    </div>
  );
}

