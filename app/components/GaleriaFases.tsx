"use client";

import { useState } from "react";
import { GitCompareArrows, Layers } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import ComparadorFases from "./ComparadorFases";
import { FASES_FOTO, contarPorFase, etiquetaCortaFase, faseDe, type FaseFoto, type FasesFoto, type FiltroFase } from "@/lib/fases-foto";
import { pieDe, type PiesFoto } from "@/lib/pies-foto";

/**
 * Galería de la ficha por fases de producción (Scouting inicial, Prueba de luz, Ambientación / Arte, Cierre / Wrap-out):
 * filtro por fase, cambio de fase de cada foto y comparador de dos fotos. INTERNA: el llamador no la monta en vista de cliente
 * ni para invitados, y las fases no salen del equipo de gestión.
 */
export default function GaleriaFases({
  fotos,
  fases,
  pies,
  nombre,
  editable,
  onFase,
  onAmpliar,
}: {
  fotos: readonly string[];
  fases: FasesFoto;
  pies?: PiesFoto;
  nombre: string;
  editable: boolean;
  onFase?: (foto: string, fase: FaseFoto) => void;
  /** Abre el visor en la foto con ese índice dentro de `fotos`. */
  onAmpliar: (indice: number) => void;
}) {
  const [filtro, setFiltro] = useState<FiltroFase>("todas");
  const [comparando, setComparando] = useState(false);
  const cuenta = contarPorFase(fotos, fases);
  // Si la fase filtrada se queda sin fotos (se reasignaron todas), vuelve a verse todo.
  const activo: FiltroFase = filtro !== "todas" && cuenta[filtro] === 0 ? "todas" : filtro;
  const visibles = fotos.map((foto, indice) => ({ foto, indice })).filter(({ foto }) => activo === "todas" || faseDe(fases, foto) === activo);

  const chip = (activa: boolean) =>
    `flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors ${activa ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#14362B]/20 bg-white text-[#14362B] hover:bg-[#F4F1EA]"}`;

  return (
    <section className="locamad-no-print border-t border-[#D6D3D1]/50 pt-5" data-galeria-fases="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <Layers aria-hidden="true" size={12} /> Galería por fases
        </h3>
        <button
          className="flex h-8 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:cursor-not-allowed disabled:opacity-50"
          data-comparar-fotos=""
          disabled={fotos.length < 2}
          onClick={() => setComparando((actual) => !actual)}
          type="button"
        >
          <GitCompareArrows aria-hidden="true" size={13} /> {comparando ? "Cerrar comparación" : "Comparar dos fotos"}
        </button>
      </div>

      <div aria-label="Filtrar fotos por fase" className="mt-3 flex flex-wrap gap-1.5" role="group">
        <button aria-pressed={activo === "todas"} className={chip(activo === "todas")} data-filtro-fase="todas" onClick={() => setFiltro("todas")} type="button">
          Todas · {fotos.length}
        </button>
        {FASES_FOTO.map((fase) => (
          <button aria-pressed={activo === fase.id} className={chip(activo === fase.id)} data-filtro-fase={fase.id} disabled={cuenta[fase.id] === 0 && activo !== fase.id} key={fase.id} onClick={() => setFiltro(fase.id)} type="button">
            {fase.etiqueta} · {cuenta[fase.id]}
          </button>
        ))}
      </div>

      {comparando && fotos.length >= 2 && <ComparadorFases fases={fases} fotos={fotos} nombre={nombre} onCerrar={() => setComparando(false)} pies={pies} />}

      <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-fases-miniaturas="">
        {visibles.map(({ foto, indice }) => {
          const fase = faseDe(fases, foto);
          const pie = pieDe(pies, foto);
          return (
            <li key={foto.length > 200 ? `${indice}-${foto.length}-${foto.slice(-32)}` : foto}>
              <button aria-label={`Ampliar fotografía ${indice + 1} (${etiquetaCortaFase(fase)})`} className="relative block aspect-[4/3] w-full overflow-hidden bg-[#EDECE8]" onClick={() => onAmpliar(indice)} type="button">
                <ImagenSegura alt={pie || `Foto ${indice + 1}`} className="size-full object-cover" loading="lazy" src={foto} />
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white" data-fase-insignia={fase}>
                  {etiquetaCortaFase(fase)}
                </span>
              </button>
              {editable && onFase && (
                <select
                  aria-label={`Fase de la fotografía ${indice + 1}`}
                  className="mt-1 h-8 w-full rounded-md border border-[#D6D3D1]/70 bg-white px-1.5 text-[11px] text-[#111111] outline-none focus:border-[#14362B]"
                  data-fase-selector=""
                  onChange={(evento) => onFase(foto, evento.target.value as FaseFoto)}
                  value={fase}
                >
                  {FASES_FOTO.map((opcion) => (
                    <option key={opcion.id} value={opcion.id}>
                      {opcion.etiqueta}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>
      {visibles.length === 0 && <p className="mt-3 text-xs text-[#6B6962]">No hay fotos en esta fase.</p>}
      <p className="mt-2 text-[11px] text-[#5D645B]">Las fotos sin fase cuentan como «Scouting inicial». Las fases son internas: no salen en la vista de cliente ni en el dossier.</p>
    </section>
  );
}
