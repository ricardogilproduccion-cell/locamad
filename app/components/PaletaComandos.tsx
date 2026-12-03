"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CornerDownLeft, MapPin, Search } from "lucide-react";

export interface ElementoPaleta {
  id: string;
  nombre: string;
  tipoEspacio: string;
  estilo: string | null;
  barrio: string | null;
  municipio: string | null;
  etiquetas: string[];
}

export interface AccionPaleta {
  id: string;
  etiqueta: string;
  icono: ReactNode;
  /** Palabras extra que también encuentran la acción. */
  claves?: string;
  ejecutar: () => void;
}

const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Paleta de comandos estilo Spotlight (Ctrl/Cmd + K): localizaciones por nombre, estilo, barrio o etiqueta, y acciones rápidas. */
export default function PaletaComandos({
  elementos,
  acciones,
  placeholder,
  etiquetaLocalizaciones,
  etiquetaAcciones,
  sinResultados,
  onElegir,
  onCerrar,
}: {
  elementos: readonly ElementoPaleta[];
  acciones: readonly AccionPaleta[];
  placeholder: string;
  etiquetaLocalizaciones: string;
  etiquetaAcciones: string;
  sinResultados: string;
  onElegir: (id: string) => void;
  onCerrar: () => void;
}) {
  const [consulta, setConsulta] = useState("");
  const [seleccion, setSeleccion] = useState(0);
  const listaRef = useRef<HTMLDivElement>(null);

  const q = sinAcentos(consulta.trim());

  const accionesFiltradas = useMemo(
    () => acciones.filter((accion) => !q || sinAcentos(`${accion.etiqueta} ${accion.claves ?? ""}`).includes(q)),
    [acciones, q],
  );
  const lugares = useMemo(() => {
    if (!q) return [];
    const palabras = q.split(/\s+/).filter(Boolean);
    return elementos
      .filter((elemento) => {
        const pajar = sinAcentos(
          [elemento.nombre, elemento.estilo, elemento.barrio, elemento.municipio, elemento.tipoEspacio, ...elemento.etiquetas].filter(Boolean).join(" "),
        );
        return palabras.every((palabra) => pajar.includes(palabra));
      })
      .slice(0, 8);
  }, [elementos, q]);

  const filas = useMemo(
    () => [
      ...lugares.map((lugar) => ({ tipo: "lugar" as const, lugar })),
      ...accionesFiltradas.map((accion) => ({ tipo: "accion" as const, accion })),
    ],
    [lugares, accionesFiltradas],
  );
  const indiceActivo = Math.min(seleccion, Math.max(0, filas.length - 1));

  useEffect(() => {
    listaRef.current?.querySelector<HTMLElement>("[data-activo='true']")?.scrollIntoView({ block: "nearest" });
  }, [indiceActivo, filas.length]);

  const ejecutar = (indice: number) => {
    const fila = filas[indice];
    if (!fila) return;
    if (fila.tipo === "lugar") onElegir(fila.lugar.id);
    else fila.accion.ejecutar();
    onCerrar();
  };

  return (
    <div
      aria-label="Paleta de comandos"
      aria-modal="true"
      className="fixed inset-0 z-[3500] flex items-start justify-center bg-[#0E1015]/55 px-4 pt-[14vh] backdrop-blur-sm"
      onClick={onCerrar}
      role="dialog"
    >
      <div
        className="locamad-paleta w-full max-w-xl overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-white shadow-[0_24px_80px_-12px_rgba(14,16,21,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#D6D3D1]/50 px-4">
          <Search className="shrink-0 text-[#6B6962]" size={17} />
          <input
            aria-label={placeholder}
            autoFocus
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-[#111111] outline-none placeholder:text-[#6B6962]"
            onChange={(event) => {
              setConsulta(event.target.value);
              setSeleccion(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setSeleccion((actual) => (filas.length === 0 ? 0 : (Math.min(actual, filas.length - 1) + 1) % filas.length));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setSeleccion((actual) => (filas.length === 0 ? 0 : (Math.min(actual, filas.length - 1) - 1 + filas.length) % filas.length));
              } else if (event.key === "Enter") {
                event.preventDefault();
                ejecutar(indiceActivo);
              } else if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                onCerrar();
              }
            }}
            placeholder={placeholder}
            value={consulta}
          />
          <kbd className="shrink-0 rounded-md border border-[#D6D3D1]/70 bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6B6962]">Esc</kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2" ref={listaRef} role="listbox">
          {filas.length === 0 && <p className="px-3 py-8 text-center text-sm text-[#6B6962]">{sinResultados}</p>}

          {lugares.length > 0 && <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{etiquetaLocalizaciones}</p>}
          {filas.map((fila, indice) => {
            const activo = indice === indiceActivo;
            const base = `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 ${
              activo ? "bg-[#14362B] text-white" : "text-[#111111] hover:bg-[#F4F1EA]"
            }`;
            const encabezadoAcciones =
              fila.tipo === "accion" && (indice === 0 || filas[indice - 1].tipo === "lugar") ? (
                <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]" key={`titulo-${indice}`}>
                  {etiquetaAcciones}
                </p>
              ) : null;
            return (
              <div key={fila.tipo === "lugar" ? `l-${fila.lugar.id}` : `a-${fila.accion.id}`}>
                {encabezadoAcciones}
                <button
                  aria-selected={activo}
                  className={base}
                  data-activo={activo}
                  onClick={() => ejecutar(indice)}
                  onMouseMove={() => setSeleccion(indice)}
                  role="option"
                  type="button"
                >
                  {fila.tipo === "lugar" ? (
                    <>
                      <MapPin className={activo ? "text-[#F2C27A]" : "text-[#7D5A30]"} size={16} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{fila.lugar.nombre}</span>
                        <span className={`block truncate text-[11px] ${activo ? "text-white/70" : "text-[#6B6962]"}`}>
                          {[fila.lugar.tipoEspacio, fila.lugar.estilo, fila.lugar.barrio || fila.lugar.municipio].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {fila.lugar.etiquetas.slice(0, 2).map((etiqueta) => (
                        <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline ${activo ? "bg-white/15 text-white" : "bg-[#EEF3EF] text-[#14362B]"}`} key={etiqueta}>
                          {etiqueta}
                        </span>
                      ))}
                    </>
                  ) : (
                    <>
                      <span className={activo ? "text-[#F2C27A]" : "text-[#14362B]"}>{fila.accion.icono}</span>
                      <span className="flex-1 text-sm font-medium">{fila.accion.etiqueta}</span>
                    </>
                  )}
                  {activo && <CornerDownLeft className="shrink-0 opacity-70" size={14} />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
