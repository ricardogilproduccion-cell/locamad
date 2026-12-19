"use client";

import { useState, type CSSProperties, type DragEvent } from "react";
import { GripVertical, ImageOff, Trash2 } from "lucide-react";
import FilaEtiquetas from "./FilaEtiquetas";
import ImagenSegura from "./ImagenSegura";
import MenuAcciones from "./MenuAcciones";
import { InsigniaPermiso } from "./PropiedadPermisos";
import { esPlaceholder } from "./imagenesLocalizacion";
import type { Localizacion } from "./ExploradorLocalizaciones";
import { diagnosticoEntorno } from "@/lib/entorno-rodaje";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import { permisoEstadoValido } from "@/lib/propiedad-permisos";
import { COLUMNAS_TABLERO, columnaDe, moverEnTablero, type ColumnaTablero, type EstadoTablero } from "@/lib/tablero";
import { useIdioma } from "./IdiomaContexto";

const MIME = "application/x-locamad-localizacion";

interface Props {
  localizaciones: Localizacion[];
  estadoDe: (localizacion: Localizacion) => string;
  gestion: Record<string, Partial<GestionLocalizacion>>;
  editable: boolean;
  onCambiarEstado: (localizacion: Localizacion, estado: EstadoTablero) => void;
  onAbrirFicha: (id: string) => void;
  onAviso: (mensaje: string) => void;
  /** Eliminar la localización (con confirmación en quien lo usa). */
  onEliminar?: (localizacion: Localizacion) => void;
}

/** Tablero por estado de producción: arrastrar y soltar o el menú «Mover a» (móvil y teclado). */
export default function TableroEstados({ localizaciones, estadoDe, gestion, editable, onCambiarEstado, onAbrirFicha, onAviso, onEliminar }: Props) {
  const { t } = useIdioma();
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [destino, setDestino] = useState<ColumnaTablero | null>(null);

  const tarjetas = localizaciones.map((localizacion) => {
    const estado = estadoDe(localizacion);
    const portada = localizacion.fotos.find((foto) => !esPlaceholder(foto)) ?? null;
    return { localizacion, estado, portada, columna: columnaDe(estado, portada !== null) };
  });

  const mover = (id: string, columna: ColumnaTablero) => {
    const tarjeta = tarjetas.find((candidata) => candidata.localizacion.id === id);
    if (!tarjeta || !editable) return;
    const resultado = moverEnTablero(tarjeta.estado, tarjeta.portada !== null, columna);
    if (resultado.estado) onCambiarEstado(tarjeta.localizacion, resultado.estado);
    if (resultado.aviso) onAviso(resultado.aviso);
  };

  const sobre = (evento: DragEvent, columna: ColumnaTablero) => {
    if (!editable || !evento.dataTransfer.types.includes(MIME)) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = "move";
    setDestino(columna);
  };

  // Las columnas vacías ocupan menos: siguen ahí para soltar tarjetas, pero dejan el sitio a las que tienen.
  const plantilla = COLUMNAS_TABLERO.map(({ id }) => (tarjetas.some((tarjeta) => tarjeta.columna === id) ? "minmax(15rem, 1fr)" : "minmax(9rem, 10rem)")).join(" ");

  return (
    <div className="tablero" role="list" aria-label={t("Tablero de producción")} style={{ "--tablero-columnas": plantilla } as CSSProperties}>
      {COLUMNAS_TABLERO.map(({ id, titulo, nota }) => {
        const propias = tarjetas.filter((tarjeta) => tarjeta.columna === id);
        return (
          <section
            aria-label={`${t(titulo)}: ${propias.length}`}
            className={`tablero-columna rounded-xl border bg-[#F1F0EC] ${destino === id ? "border-[#14362B]" : "border-[#D6D3D1]/70"}`}
            data-columna={id}
            data-vacia={propias.length === 0 ? "" : undefined}
            key={id}
            onDragLeave={(evento) => {
              if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setDestino((actual) => (actual === id ? null : actual));
            }}
            onDragOver={(evento) => sobre(evento, id)}
            onDrop={(evento) => {
              evento.preventDefault();
              setDestino(null);
              mover(evento.dataTransfer.getData(MIME), id);
            }}
            role="listitem"
          >
            <header className="border-b border-[#D6D3D1]/70 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-serif text-base text-[#14362B]">{t(titulo)}</h2>
                <span className="font-mono text-xs font-semibold text-[#7D5A30]" data-contador>
                  {String(propias.length).padStart(2, "0")}
                </span>
              </div>
              {nota && <p className="text-[10px] text-[#6B6962]">{t(nota)}</p>}
            </header>

            <ul className="space-y-2 p-2">
              {propias.length === 0 && <li className="px-1 py-3 text-center text-[11px] text-[#6B6962]">{t("Sin localizaciones")}</li>}
              {propias.map(({ localizacion, estado, portada }) => {
                const g = gestion[localizacion.id];
                const entorno = diagnosticoEntorno(localizacion, g?.parquePatrimonio);
                const zonaSer = entorno.aparcamiento ?? (entorno.interiorM30 ? "Zona SER (interior M-30)" : null);
                return (
                  <li
                    className={`tablero-tarjeta ${arrastrada === localizacion.id ? "opacity-50" : ""}`}
                    data-id={localizacion.id}
                    draggable={editable}
                    key={localizacion.id}
                    onDragEnd={() => {
                      setArrastrada(null);
                      setDestino(null);
                    }}
                    onDragStart={(evento) => {
                      evento.dataTransfer.setData(MIME, localizacion.id);
                      evento.dataTransfer.effectAllowed = "move";
                      setArrastrada(localizacion.id);
                    }}
                  >
                    {/* Mismo estilo que la tarjeta compacta del catálogo: foto a la izquierda; zona, nombre y tipo a la derecha. */}
                    <button className="flex w-full cursor-pointer gap-2.5 p-2 text-left" onClick={() => onAbrirFicha(localizacion.id)} type="button">
                      <span className="tablero-foto grid size-[4.5rem] shrink-0 place-items-center overflow-hidden bg-[#EDECE8] text-[#6B6962]">
                        {portada ? <ImagenSegura alt="" className="size-full object-cover" draggable={false} loading="lazy" src={portada} /> : <ImageOff aria-hidden="true" size={18} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] text-[#6B6962]">{[localizacion.distritoBarrio, localizacion.municipio].filter(Boolean).join(" · ")}</span>
                        <span className="mt-0.5 line-clamp-2 font-serif text-[15px] leading-tight text-[#111111]">{localizacion.nombre}</span>
                        <span className="mt-0.5 block truncate font-serif text-[12px] italic text-[#6B6962]">{localizacion.tipoEspacio}</span>
                      </span>
                    </button>
                    {/* Lo urgente primero y, si no cabe, «+N» con el resto. */}
                    <FilaEtiquetas className="flex gap-1 px-2 pb-2 empty:hidden" etiqueta={t("Etiquetas técnicas")} ordenar unaLinea>
                      {permisoEstadoValido(g?.permisoEstado) && <InsigniaPermiso compacta estado={g?.permisoEstado} />}
                      {entorno.zbedep && <span className="etiqueta" data-tono="aviso">ZBEDEP {t(entorno.zbedep)}</span>}
                      {zonaSer && <span className="etiqueta" data-tono="neutro">{t(zonaSer === "Zona SER (interior M-30)" ? "SER" : zonaSer)}</span>}
                      {!portada && id !== "SIN_FOTO" && <span className="etiqueta" data-tono="aviso">{t("Pendiente de foto")}</span>}
                      {estado === "CONTRATADA" && <span className="etiqueta" data-tono="ok">{t("Contratada")}</span>}
                    </FilaEtiquetas>
                    {editable && (
                      <div className="flex items-center border-t border-[#D6D3D1]/50 pr-1">
                      <label className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium text-[#6B6962]">
                        <GripVertical aria-hidden="true" className="hidden shrink-0 md:block" size={13} />
                        {t("Mover a")}
                        <select
                          aria-label={`${t("Mover a")}: ${localizacion.nombre}`}
                          className="h-8 min-w-0 flex-1 rounded-md border border-[#D6D3D1]/70 bg-white px-2 text-[11px] font-semibold normal-case tracking-normal text-[#14362B]"
                          onChange={(evento) => mover(localizacion.id, evento.target.value as ColumnaTablero)}
                          value={id}
                        >
                          {COLUMNAS_TABLERO.filter((columna) => columna.id !== "SIN_FOTO" || id === "SIN_FOTO").map((columna) => (
                            <option key={columna.id} value={columna.id}>
                              {t(columna.titulo)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {onEliminar && (
                        <MenuAcciones
                          etiqueta={`${t("Más acciones")}: ${localizacion.nombre}`}
                          opciones={[{ id: "eliminar", etiqueta: t("Eliminar localización"), icono: <Trash2 aria-hidden="true" size={15} />, peligro: true, alElegir: () => onEliminar(localizacion) }]}
                        />
                      )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
