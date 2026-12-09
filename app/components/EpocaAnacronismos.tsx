"use client";

import { useId, useState } from "react";
import { History, Plus, TriangleAlert, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { clasesTonoSemaforo } from "@/lib/gestion-localizacion";
import {
  CATEGORIAS_ELEMENTO,
  MAX_ELEMENTOS_EPOCA,
  MAX_REFERENCIA_EPOCA,
  MAX_TEXTO_ELEMENTO,
  NIVELES_ADECUACION,
  anadirElemento,
  avisoCoherencia,
  cambiarNivel,
  cambiarReferencia,
  etiquetaCategoria,
  leerRadar,
  quitarElemento,
  resumenRadar,
  type CategoriaElemento,
  type ListaRadar,
  type NivelAdecuacion,
  type RadarEpoca,
} from "@/lib/epoca-anacronismos";

const DECADAS = ["Años 20", "Años 30", "Años 40", "Años 50", "Años 60", "Años 70", "Años 80", "Años 90", "Años 2000", "Siglo XIX", "Medieval"] as const;
const campo = "h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";

function ListaElementos({ titulo, ayuda, lista, radar, editable, tono, onCambiar }: { titulo: string; ayuda: string; lista: ListaRadar; radar: RadarEpoca; editable: boolean; tono: "favor" | "corregir"; onCambiar: (radar: RadarEpoca) => void }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState<CategoriaElemento>(tono === "favor" ? "otro" : "mobiliario");
  const elementos = radar[lista];
  const llena = elementos.length >= MAX_ELEMENTOS_EPOCA;
  const anadir = () => {
    const nuevo = anadirElemento(radar, lista, texto, categoria);
    if (nuevo !== radar) onCambiar(nuevo);
    setTexto("");
  };
  return (
    <div data-radar-lista={lista}>
      <p className={`text-[11px] font-bold uppercase tracking-[0.08em] ${tono === "favor" ? "text-[#2c6b44]" : "text-[#9a4338]"}`}>
        {t(titulo)} · {elementos.length}
      </p>
      <p className="text-[11px] text-[#5D645B]">{t(ayuda)}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {elementos.map((elemento) => (
          <li className={`flex max-w-full items-center gap-1 px-2 py-1 text-[11px] font-semibold ${tono === "favor" ? clasesTonoSemaforo.verde : clasesTonoSemaforo.rojo}`} data-radar-elemento={elemento.id} key={elemento.id}>
            <span className="font-mono text-[9px] uppercase tracking-wider opacity-70">{t(etiquetaCategoria(elemento.categoria))}</span>
            <span className="min-w-0 break-words">{elemento.texto}</span>
            {editable && (
              <button aria-label={`${t("Quitar")} ${elemento.texto}`} className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-black/10" onClick={() => onCambiar(quitarElemento(radar, lista, elemento.id))} type="button">
                <X aria-hidden="true" size={12} />
              </button>
            )}
          </li>
        ))}
        {elementos.length === 0 && <li className="text-[11px] text-[#5D645B]">{t("Nada anotado todavía.")}</li>}
      </ul>
      {editable && (
        <form
          className="mt-2 grid grid-cols-[1fr_auto] gap-1.5 sm:grid-cols-[1fr_9.5rem_auto]"
          onSubmit={(evento) => {
            evento.preventDefault();
            anadir();
          }}
        >
          <input aria-label={`${t("Añadir elemento")}: ${t(titulo)}`} className={`${campo} col-span-2 sm:col-span-1`} data-radar-texto="" disabled={llena} maxLength={MAX_TEXTO_ELEMENTO} onChange={(evento) => setTexto(evento.target.value)} placeholder={t(tono === "favor" ? "Ej.: carpintería de madera original" : "Ej.: cabina telefónica moderna, cartel LED")} value={texto} />
          <select aria-label={t("Categoría del elemento")} className={campo} onChange={(evento) => setCategoria(evento.target.value as CategoriaElemento)} value={categoria}>
            {CATEGORIAS_ELEMENTO.map((c) => (
              <option key={c.id} value={c.id}>
                {t(c.etiqueta)}
              </option>
            ))}
          </select>
          <button aria-label={t("Añadir")} className="grid h-9 w-9 place-items-center bg-[#14362B] text-white hover:bg-[#0E271F] disabled:opacity-50" data-radar-anadir="" disabled={!texto.trim() || llena} type="submit">
            <Plus aria-hidden="true" size={15} />
          </button>
        </form>
      )}
    </div>
  );
}

/**
 * Época y anacronismos de la ficha: nivel de adecuación, época o década de referencia y listas rápidas de elementos a favor y a
 * ocultar o corregir. SOLO equipo interno: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function EpocaAnacronismos({ valor, editable, onCambiar }: { valor: unknown; editable: boolean; onCambiar: (radar: RadarEpoca) => void }) {
  const { t } = useIdioma();
  const radar = leerRadar(valor);
  const resumen = resumenRadar(radar);
  const aviso = avisoCoherencia(radar);
  const listaDecadas = useId();
  const nivel = NIVELES_ADECUACION.find((n) => n.id === radar.nivel);

  return (
    <section aria-label={t("Época y anacronismos")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-epoca-anacronismos="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <History aria-hidden="true" size={13} /> {t("Época y anacronismos")}
        </h3>
        {nivel && (
          <span className={`px-2 py-1 text-[10px] font-semibold ${clasesTonoSemaforo[nivel.tono]}`} data-epoca-nivel={nivel.id}>
            {t(nivel.corta)}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente. Es independiente de la valoración pública «Ambientación de época».")}</p>

      <div aria-label={t("Nivel de adecuación a la época")} className="mt-3 grid gap-1.5 sm:grid-cols-3" role="radiogroup">
        {NIVELES_ADECUACION.map((opcion) => {
          const activa = radar.nivel === opcion.id;
          return (
            <button
              aria-checked={activa}
              className={`min-h-10 border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors disabled:cursor-default ${activa ? `${clasesTonoSemaforo[opcion.tono]} border-current` : "border-[#D6D3D1]/70 bg-white text-[#2B2F2A] hover:bg-[#F4F1EA]"}`}
              data-epoca-opcion={opcion.id}
              disabled={!editable}
              key={opcion.id}
              onClick={() => onCambiar(cambiarNivel(radar, activa ? "" : (opcion.id as NivelAdecuacion)))}
              role="radio"
              type="button"
            >
              {t(opcion.etiqueta)}
            </button>
          );
        })}
      </div>

      <label className="mt-3 block text-[11px] font-semibold text-[#31382f]" htmlFor={`${listaDecadas}-ref`}>
        {t("Época o década de referencia (opcional)")}
        <input className={`${campo} mt-1`} data-epoca-referencia="" disabled={!editable} id={`${listaDecadas}-ref`} list={listaDecadas} maxLength={MAX_REFERENCIA_EPOCA} onChange={(evento) => onCambiar(cambiarReferencia(radar, evento.target.value))} placeholder={t("Años 70, Madrid 1936…")} value={radar.referencia} />
        <datalist id={listaDecadas}>
          {DECADAS.map((decada) => (
            <option key={decada} value={t(decada)} />
          ))}
        </datalist>
      </label>

      {aviso && (
        <p className="mt-3 flex items-start gap-1.5 border-l-4 border-[#b68a3a] bg-[#fbf0d2] px-3 py-2 text-xs font-semibold text-[#8a6410]" data-epoca-aviso="" role="status">
          <TriangleAlert aria-hidden="true" className="mt-px shrink-0" size={14} /> {t(aviso)}
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <ListaElementos ayuda="Lo que ya encaja con la época: se conserva." editable={editable} lista="aFavor" onCambiar={onCambiar} radar={radar} titulo="Elementos a favor" tono="favor" />
        <ListaElementos ayuda="Mobiliario urbano, señalética, carpinterías o instalaciones que arte debe tapar o cambiar." editable={editable} lista="corregir" onCambiar={onCambiar} radar={radar} titulo="A ocultar o corregir" tono="corregir" />
      </div>
      {resumen.porCategoria.length > 0 && (
        <p className="mt-3 font-mono text-[11px] text-[#5D645B]" data-epoca-resumen="">
          {resumen.porCategoria.map((c) => `${t(c.etiqueta)}: ${c.total}`).join(" · ")}
        </p>
      )}
    </section>
  );
}
