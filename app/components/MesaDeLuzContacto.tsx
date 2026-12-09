"use client";

import { useState, type CSSProperties, type DragEvent } from "react";
import { GripVertical, X } from "lucide-react";
import { ENCUADRES, etiquetaEncuadre, type EncuadreMesa } from "@/lib/encuadre";
import { NOTAS_MESA, MAX_NOTAS_MESA, fotogramas, moverCandidato, quitarCandidato, type NotaMesa } from "@/lib/mesa-contacto";
import { VisorEncuadre } from "./CintaTecnica";
import { useIdioma } from "./IdiomaContexto";
import ImagenSegura from "./ImagenSegura";
import PortadaArquitectonica from "./PortadaArquitectonica";

/**
 * Una localización en la Mesa de Luz. PRIVACIDAD: `notas` solo llega con datos si quien mira es del equipo interno; el Explorador las
 * deja vacías (y no pasa `onNota`) con ?vista=cliente o sin permisos de gestión.
 */
export interface FichaMesa {
  id: string;
  nombre: string;
  tipo: string;
  fotos: string[];
  notas: string[];
  latitud: number;
  longitud: number;
}

/**
 * Mesa de Luz 35 mm: hoja de contactos con tiras de película numeradas, polaroids, notas técnicas rápidas, comparación de encuadres y una
 * bandeja de candidatas a la que se arrastran las localizaciones (la bandeja es la misma selección que alimenta el Dossier y la Ruta).
 */
export default function MesaDeLuzContacto({
  fichas,
  candidatos,
  onCandidatos,
  encuadre,
  onEncuadre,
  onAbrir,
  onAmpliar,
  onNota,
}: {
  fichas: FichaMesa[];
  candidatos: string[];
  onCandidatos: (ids: string[]) => void;
  encuadre: EncuadreMesa;
  onEncuadre: (encuadre: EncuadreMesa) => void;
  onAbrir: (id: string) => void;
  onAmpliar?: (id: string, indice: number) => void;
  onNota?: (id: string, nota: NotaMesa) => void;
}) {
  const { t } = useIdioma();
  const [comparado, setComparado] = useState<EncuadreMesa | null>(null);
  const [arrastrado, setArrastrado] = useState<string | null>(null);
  const [sobreBandeja, setSobreBandeja] = useState(false);
  const porId = new Map(fichas.map((f) => [f.id, f]));
  const enBandeja = candidatos.map((id) => porId.get(id)).filter((f): f is FichaMesa => Boolean(f));

  const empezar = (evento: DragEvent, id: string) => {
    evento.dataTransfer.setData("text/plain", id);
    evento.dataTransfer.effectAllowed = "move";
    setArrastrado(id);
  };
  const soltar = (evento: DragEvent, destino: string | null) => {
    evento.preventDefault();
    evento.stopPropagation();
    const id = evento.dataTransfer.getData("text/plain") || arrastrado;
    setArrastrado(null);
    setSobreBandeja(false);
    if (id && porId.has(id)) onCandidatos(moverCandidato(candidatos, id, destino));
  };

  return (
    <div className="cine-mesa" data-mesa-35mm="">
      <div className="cine-mesa-cabecera">
        <div>
          <h2 className="font-serif text-2xl leading-none">{t("Mesa de Luz 35 mm")}</h2>
          <p className="cine-mono mt-1 text-[10px] uppercase tracking-[0.16em] opacity-60">
            {fichas.length} {t("tiras")} · {enBandeja.length} {t("candidatas")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div aria-label={t("Formato del visor")} className="cine-aspecto cine-mono" role="group">
            {ENCUADRES.map((opcion) => (
              <button aria-pressed={encuadre === opcion.id} key={opcion.id} onClick={() => onEncuadre(opcion.id)} type="button">
                {opcion.corta}
              </button>
            ))}
          </div>
          <label className="cine-mono flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em]">
            {t("Comparar con")}
            <select
              className="cine-chip !pr-2"
              onChange={(e) => setComparado(e.target.value === "" ? null : (e.target.value as EncuadreMesa))}
              value={comparado ?? ""}
            >
              <option value="">{t("Sin comparar")}</option>
              {ENCUADRES.filter((o) => o.id !== encuadre).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.etiqueta}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div
        aria-label={t("Bandeja de candidatas")}
        className="cine-bandeja mb-5"
        data-sobre={sobreBandeja ? "true" : "false"}
        onDragLeave={() => setSobreBandeja(false)}
        onDragOver={(e) => {
          e.preventDefault();
          setSobreBandeja(true);
        }}
        onDrop={(e) => soltar(e, null)}
      >
        <p className="cine-mono mb-2 text-[9.5px] uppercase tracking-[0.18em] opacity-70">{t("Candidatas · arrastra aquí las tiras o las polaroids")}</p>
        {enBandeja.length === 0 ? (
          <p className="text-[12px] italic opacity-60">{t("Sin candidatas todavía.")}</p>
        ) : (
          <ol className="flex flex-wrap gap-4">
            {enBandeja.map((ficha, i) => (
              <li
                className="relative w-32"
                key={ficha.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => soltar(e, ficha.id)}
              >
                <button
                  aria-label={`${t("Abrir vista rápida")} · ${ficha.nombre}`}
                  className="cine-polaroid w-full text-left"
                  data-arrastrando={arrastrado === ficha.id ? "true" : "false"}
                  draggable
                  onClick={() => onAbrir(ficha.id)}
                  onDragEnd={() => setArrastrado(null)}
                  onDragStart={(e) => empezar(e, ficha.id)}
                  type="button"
                >
                  <span className="relative block aspect-[4/3] overflow-hidden bg-[#0C0E0D]">
                    {ficha.fotos[0] ? <ImagenSegura alt="" className="size-full object-cover" loading="lazy" src={ficha.fotos[0]} /> : <PortadaArquitectonica categoria={ficha.tipo} latitud={ficha.latitud} longitud={ficha.longitud} nombre={ficha.nombre} />}
                  </span>
                  <span className="cine-polaroid-pie">
                    {i + 1}. {ficha.nombre}
                  </span>
                </button>
                <button
                  aria-label={`${t("Quitar de candidatas")} · ${ficha.nombre}`}
                  className="cine-chip absolute -right-2 -top-2 z-10 size-6 justify-center !p-0"
                  onClick={() => onCandidatos(quitarCandidato(candidatos, ficha.id))}
                  type="button"
                >
                  <X size={11} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {fichas.map((ficha, indiceFicha) => {
          const fotos = fotogramas(ficha.fotos);
          const esCandidata = candidatos.includes(ficha.id);
          return (
            <article
              aria-label={ficha.nombre}
              className="cine-tira cine-entrada"
              data-arrastrando={arrastrado === ficha.id ? "true" : "false"}
              draggable
              key={ficha.id}
              onDragEnd={() => setArrastrado(null)}
              onDragStart={(e) => empezar(e, ficha.id)}
              style={{ "--i": indiceFicha } as CSSProperties}
            >
              <div className="cine-tira-borde cine-mono">
                <span className="inline-flex items-center gap-1">
                  <GripVertical aria-hidden="true" size={10} /> {String(indiceFicha + 1).padStart(2, "0")} · {ficha.nombre}
                </span>
                <span>{ficha.tipo} · {etiquetaEncuadre(encuadre)}</span>
              </div>
              <div className="cine-fotogramas">
                {fotos.length === 0 ? (
                  <div className="cine-fotograma cine-visor-caja">
                    <PortadaArquitectonica categoria={ficha.tipo} latitud={ficha.latitud} longitud={ficha.longitud} nombre={ficha.nombre} />
                  </div>
                ) : (
                  fotos.map((f) => (
                    <button
                      aria-label={`${ficha.nombre} · ${f.numero}`}
                      className="cine-fotograma"
                      key={`${f.indice}-${f.foto.slice(-16)}`}
                      onClick={() => (onAmpliar ? onAmpliar(ficha.id, f.indice) : onAbrir(ficha.id))}
                      type="button"
                    >
                      <ImagenSegura alt="" className="size-full object-cover" draggable={false} loading="lazy" src={f.foto} />
                      <VisorEncuadre encuadre={encuadre} etiqueta={false} />
                      {comparado && <VisorEncuadre comparado encuadre={comparado} />}
                      <span className="cine-fotograma-num cine-mono">{f.numero}</span>
                    </button>
                  ))
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
                <button
                  aria-pressed={esCandidata}
                  className="cine-chip"
                  onClick={() => onCandidatos(esCandidata ? quitarCandidato(candidatos, ficha.id) : moverCandidato(candidatos, ficha.id, null))}
                  type="button"
                >
                  {esCandidata ? t("Candidata") : t("Marcar candidata")}
                </button>
                <button className="cine-chip" onClick={() => onAbrir(ficha.id)} type="button">
                  {t("Vista rápida")}
                </button>
                {onNota
                  ? NOTAS_MESA.map((nota) => {
                      const activa = ficha.notas.includes(nota);
                      return (
                        <button
                          aria-pressed={activa}
                          className="cine-nota-mesa"
                          disabled={!activa && ficha.notas.length >= MAX_NOTAS_MESA}
                          key={nota}
                          onClick={() => onNota(ficha.id, nota)}
                          type="button"
                        >
                          {t(nota)}
                        </button>
                      );
                    })
                  : null}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

