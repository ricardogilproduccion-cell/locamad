"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CornerDownLeft, Filter, MapPin, Search } from "lucide-react";
import { atajosFiltro, cumpleCriterios, hayCriterios, interpretarConsulta, type CriteriosProduccion, type DatosFiltrables } from "@/lib/filtros-produccion";
import { etiquetaPermisoCorta } from "@/lib/propiedad-permisos";
import { useIdioma } from "./IdiomaContexto";

export interface ElementoPaleta {
  id: string;
  nombre: string;
  tipoEspacio: string;
  estilo: string | null;
  barrio: string | null;
  municipio: string | null;
  etiquetas: string[];
  /** Datos para filtrar (permiso, gálibo, kW, base, ZBEDEP, verificación, departamentos). El permiso va vacío si no es equipo interno. */
  datos?: DatosFiltrables;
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
  interno = false,
  onAplicarFiltros,
  onElegir,
  onCerrar,
}: {
  /** Equipo de gestión: solo él puede filtrar por estado del permiso. */
  interno?: boolean;
  /** Lleva los filtros escritos (permiso:pendiente, galibo:4…) a los filtros del catálogo. */
  onAplicarFiltros?: (criterios: CriteriosProduccion, texto: string) => void;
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
  const { t } = useIdioma();

  // Filtros de producción escritos como clave:valor; el resto es búsqueda de texto libre.
  const interpretacion = useMemo(() => interpretarConsulta(consulta, { interno }), [consulta, interno]);
  const conFiltros = hayCriterios(interpretacion.criterios);
  const q = sinAcentos(interpretacion.texto.trim());

  const accionesFiltradas = useMemo(
    () => (conFiltros && !q ? [] : acciones.filter((accion) => !q || sinAcentos(`${accion.etiqueta} ${accion.claves ?? ""}`).includes(q))),
    [acciones, q, conFiltros],
  );
  const coincidencias = useMemo(() => {
    if (!q && !conFiltros) return [];
    const palabras = q.split(/\s+/).filter(Boolean);
    return elementos
      .filter((elemento) => {
        if (conFiltros && !cumpleCriterios(elemento.datos ?? {}, interpretacion.criterios, { interno })) return false;
        const pajar = sinAcentos(
          [elemento.nombre, elemento.estilo, elemento.barrio, elemento.municipio, elemento.tipoEspacio, ...elemento.etiquetas].filter(Boolean).join(" "),
        );
        return palabras.every((palabra) => pajar.includes(palabra));
      });
  }, [elementos, q, conFiltros, interpretacion.criterios, interno]);
  const lugares = useMemo(() => coincidencias.slice(0, conFiltros ? 12 : 8), [coincidencias, conFiltros]);

  const filas = useMemo(
    () => [
      ...lugares.map((lugar) => ({ tipo: "lugar" as const, lugar })),
      ...(conFiltros && onAplicarFiltros
        ? [
            {
              tipo: "accion" as const,
              accion: {
                id: "aplicar-filtros",
                etiqueta: `${t("Aplicar al catálogo")}: ${interpretacion.etiquetas.join(" · ")} (${coincidencias.length})`,
                icono: <Filter size={16} />,
                ejecutar: () => onAplicarFiltros(interpretacion.criterios, interpretacion.texto),
              } satisfies AccionPaleta,
            },
          ]
        : []),
      ...accionesFiltradas.map((accion) => ({ tipo: "accion" as const, accion })),
    ],
    [lugares, accionesFiltradas, conFiltros, onAplicarFiltros, interpretacion, coincidencias.length, t],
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
            id="paleta-entrada"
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

        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#D6D3D1]/50 px-4 py-2" data-atajos>
          {interpretacion.etiquetas.length > 0 ? (
            <>
              {interpretacion.etiquetas.map((etiqueta) => (
                <span className="inline-flex h-6 items-center rounded-full bg-[#14362B] px-2.5 text-[11px] font-semibold text-white" data-filtro-reconocido key={etiqueta}>
                  {t(etiqueta.split(":")[0])}{etiqueta.includes(":") ? `:${etiqueta.slice(etiqueta.indexOf(":") + 1)}` : ""}
                </span>
              ))}
              <span aria-live="polite" className="ml-auto font-mono text-[11px] text-[#6B6962]">
                {coincidencias.length} {coincidencias.length === 1 ? t("resultado") : t("resultados")}
              </span>
            </>
          ) : (
            <>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#6B6962]">{t("Filtros")}</span>
              {atajosFiltro(interno).map((atajo) => (
                <button
                  className="h-6 rounded-full border border-[#D6D3D1]/80 bg-white px-2.5 font-mono text-[11px] text-[#14362B] transition-colors hover:bg-[#F4F1EA]"
                  key={atajo}
                  onClick={() => {
                    setConsulta((actual) => `${actual.trim()} ${atajo}`.trim() + " ");
                    setSeleccion(0);
                    document.getElementById("paleta-entrada")?.focus();
                  }}
                  type="button"
                >
                  {atajo}
                </button>
              ))}
            </>
          )}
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
                      {conFiltros && fila.lugar.datos && (
                        <span className={`hidden shrink-0 font-mono text-[10px] sm:inline ${activo ? "text-white/80" : "text-[#6B6962]"}`} data-detalle-filtro>
                          {[
                            interno && etiquetaPermisoCorta(fila.lugar.datos.gestion?.permisoEstado) ? `${t("Permiso")} ${t(etiquetaPermisoCorta(fila.lugar.datos.gestion?.permisoEstado) ?? "")}` : null,
                            fila.lugar.datos.galiboCamionesM != null ? `${fila.lugar.datos.galiboCamionesM} m` : null,
                            fila.lugar.datos.potenciaElectricaKw != null ? `${fila.lugar.datos.potenciaElectricaKw} kW` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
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
