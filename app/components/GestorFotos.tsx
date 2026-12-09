"use client";

import { useId } from "react";
import { ArrowLeft, ArrowRight, Star, Trash2 } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { ETIQUETAS_FOTO, alternarEtiqueta, etiquetasDe, textoEtiquetas, type EtiquetasFoto } from "@/lib/etiquetas-foto";
import { FASES_FOTO, asignarFase, faseDe, type FaseFoto, type FasesFoto } from "@/lib/fases-foto";
import { EJEMPLOS_PIE, MAX_PIE, conPie, pieDe, podarPies, type PiesFoto } from "@/lib/pies-foto";
import { PREFIJO_FOTOS_SUPABASE } from "@/lib/supabase";
import { useIdioma } from "./IdiomaContexto";

const origenDe = (foto: string) =>
  PREFIJO_FOTOS_SUPABASE && foto.startsWith(PREFIJO_FOTOS_SUPABASE) ? "En la nube" : foto.startsWith("data:") ? "En el dispositivo" : null;

/** Miniaturas con portada, pie de foto, orden y borrado. Lo usan la ficha (galería) y el formulario de edición. */
export default function GestorFotos({
  fotos,
  pies,
  etiquetas,
  editable,
  onCambiar,
  onEtiquetas,
  fases,
  onFases,
  onAmpliar,
}: {
  fotos: readonly string[];
  pies?: PiesFoto;
  /** Etiquetas de toma por foto; en solo lectura debe llegar ya filtrada a las públicas. */
  etiquetas?: EtiquetasFoto;
  editable: boolean;
  onCambiar: (fotos: string[], pies: PiesFoto) => void;
  onEtiquetas?: (etiquetas: EtiquetasFoto) => void;
  /** Fase de producción por foto (INTERNA). Solo se ofrece al equipo de gestión: sin `onFases` no se muestra el selector. */
  fases?: FasesFoto;
  onFases?: (fases: FasesFoto) => void;
  onAmpliar: (indice: number) => void;
}) {
  const { t } = useIdioma();
  const lista = useId();
  if (fotos.length === 0) return null;

  const reordenar = (copia: string[]) => onCambiar(copia, { ...(pies ?? {}) });
  const intercambiar = (a: number, b: number) => {
    const copia = [...fotos];
    [copia[a], copia[b]] = [copia[b], copia[a]];
    reordenar(copia);
  };
  const eliminar = (indice: number) => {
    if (!window.confirm(t("¿Eliminar esta foto de la localización?"))) return;
    const copia = fotos.filter((_, i) => i !== indice);
    onCambiar(copia, podarPies(pies, copia));
  };

  return (
    <>
      <ul className="gestor-fotos">
        {fotos.map((foto, indice) => {
          const pie = pieDe(pies, foto);
          const origen = origenDe(foto);
          return (
            <li className="gestor-foto" data-portada={indice === 0} key={foto.length > 200 ? `${indice}-${foto.length}-${foto.slice(-32)}` : foto}>
              <button aria-label={`${t("Ampliar fotografía")} ${indice + 1}`} className="gestor-miniatura" onClick={() => onAmpliar(indice)} type="button">
                <ImagenSegura alt={pie || `${t("Foto")} ${indice + 1}`} loading="lazy" src={foto} />
                {indice === 0 && (
                  <span className="gestor-insignia">
                    <Star aria-hidden="true" fill="currentColor" size={10} /> {t("Portada")}
                  </span>
                )}
                {editable && origen && <span className="gestor-origen">{t(origen)}</span>}
              </button>

              {editable ? (
                <div className="locamad-no-print mt-1.5 space-y-1.5">
                  <input
                    aria-label={`${t("Pie de foto")} ${indice + 1}`}
                    className="h-9 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 text-xs text-[#111111] outline-none focus:border-[#14362B]"
                    list={lista}
                    maxLength={MAX_PIE}
                    onChange={(evento) => onCambiar([...fotos], conPie(pies, foto, evento.target.value))}
                    placeholder={t("Pie de foto / tiro")}
                    value={pie}
                  />
                  {onEtiquetas && (
                    <div aria-label={`${t("Etiquetas de la toma")} ${indice + 1}`} className="flex flex-wrap gap-1" role="group">
                      {ETIQUETAS_FOTO.map((etiqueta) => {
                        const activa = etiquetasDe(etiquetas, foto).includes(etiqueta.id);
                        return (
                          <button
                            aria-pressed={activa}
                            className="gestor-etiqueta"
                            data-activa={activa}
                            key={etiqueta.id}
                            onClick={() => onEtiquetas(alternarEtiqueta(etiquetas, foto, etiqueta.id))}
                            title={etiqueta.publica ? undefined : t("Solo equipo interno")}
                            type="button"
                          >
                            {t(etiqueta.etiqueta)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {onFases && (
                    <select
                      aria-label={`${t("Fase de producción")} ${indice + 1}`}
                      className="h-8 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-1.5 text-[11px] text-[#111111] outline-none focus:border-[#14362B]"
                      data-fase-foto=""
                      onChange={(evento) => onFases(asignarFase(fases, foto, evento.target.value as FaseFoto))}
                      title={t("Solo equipo interno")}
                      value={faseDe(fases, foto)}
                    >
                      {FASES_FOTO.map((fase) => (
                        <option key={fase.id} value={fase.id}>
                          {t(fase.etiqueta)}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#14362B]/25 bg-white text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA] disabled:opacity-50"
                    disabled={indice === 0}
                    onClick={() => reordenar([foto, ...fotos.filter((_, i) => i !== indice)])}
                    type="button"
                  >
                    <Star aria-hidden="true" size={12} /> {t(indice === 0 ? "Es la portada" : "Usar como portada")}
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button aria-label={t("Mover a la izquierda")} className="gestor-boton" disabled={indice === 0} onClick={() => intercambiar(indice, indice - 1)} title={t("Mover a la izquierda")} type="button">
                        <ArrowLeft size={14} />
                      </button>
                      <button aria-label={t("Mover a la derecha")} className="gestor-boton" disabled={indice === fotos.length - 1} onClick={() => intercambiar(indice, indice + 1)} title={t("Mover a la derecha")} type="button">
                        <ArrowRight size={14} />
                      </button>
                    </div>
                    <button aria-label={t("Eliminar foto")} className="gestor-boton gestor-boton-peligro" onClick={() => eliminar(indice)} title={t("Eliminar foto")} type="button">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ) : (
                (pie || etiquetasDe(etiquetas, foto).length > 0) && (
                  <p className="mt-1.5 font-serif text-xs italic text-[#6B6962]">
                    {etiquetasDe(etiquetas, foto).length > 0 && <span className="mr-1 not-italic font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-[#1B3B2B]">{textoEtiquetas(etiquetasDe(etiquetas, foto))}</span>}
                    {pie}
                  </p>
                )
              )}
            </li>
          );
        })}
      </ul>
      <datalist id={lista}>
        {EJEMPLOS_PIE.map((ejemplo) => (
          <option key={ejemplo} value={t(ejemplo)} />
        ))}
      </datalist>
    </>
  );
}
