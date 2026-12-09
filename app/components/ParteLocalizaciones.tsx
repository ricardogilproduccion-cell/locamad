"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileSpreadsheet, Printer, ShieldAlert, X } from "lucide-react";
import { useToast } from "./ToastContext";
import { descargarArchivo, generarCsv, nombreDeArchivo } from "@/lib/csv";
import {
  comunidadesPresentes,
  estadosPresentes,
  filtrarParte,
  resumenPorEstado,
  tablaParte,
  type FilaParte,
  type FiltroParte,
} from "@/lib/parte-localizaciones";

const chip = (activo: boolean) =>
  `flex h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors ${activo ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#14362B]/20 bg-white text-[#14362B] hover:bg-[#F4F1EA]"}`;

const alternar = (lista: readonly string[], valor: string) => (lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor]);

function TablaParte({ filas }: { filas: readonly FilaParte[] }) {
  return (
    <table className="parte-tabla" data-parte-tabla="">
      <thead>
        <tr>
          {["Nº", "Localización", "Municipio · comunidad", "Estado", "Permiso y disponibilidad", "Época", "Notas de producción"].map((titulo) => (
            <th key={titulo}>{titulo}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr data-parte-fila={f.id} key={f.id}>
            <td>{i + 1}</td>
            <td>
              <strong>{f.nombre}</strong>
              <span>{f.tipoEspacio}</span>
              <span>{f.direccion}</span>
            </td>
            <td>
              {f.municipio}
              <span>{f.comunidad}</span>
            </td>
            <td>{f.estado}</td>
            <td>
              {f.permiso}
              {f.aviso && <span className="parte-aviso">{f.aviso}</span>}
              {f.disponibilidad && <span>{f.disponibilidad}</span>}
            </td>
            <td>{f.epoca}</td>
            <td>{f.notas}</td>
          </tr>
        ))}
        {filas.length === 0 && (
          <tr>
            <td colSpan={7}>No hay localizaciones con estos filtros.</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/**
 * «Exportar parte»: resumen limpio de las localizaciones visibles o filtradas, en CSV o imprimible (PDF desde el diálogo de
 * impresión). Se puede acotar por estado y comunidad autónoma. SOLO equipo interno: lleva notas de producción y permisos; el
 * llamador no lo monta para invitados ni en vista de cliente. No incluye tarifas, fianzas ni contactos de la propiedad.
 */
export default function ParteLocalizaciones({ filas, proyecto, fecha, onCerrar }: { filas: readonly FilaParte[]; proyecto: string; fecha: string; onCerrar: () => void }) {
  const { avisar } = useToast();
  const [filtro, setFiltro] = useState<FiltroParte>({ estados: [], comunidades: [] });
  const estados = useMemo(() => estadosPresentes(filas), [filas]);
  const comunidades = useMemo(() => comunidadesPresentes(filas), [filas]);
  const visibles = useMemo(() => filtrarParte(filas, filtro), [filas, filtro]);
  const alcance = [filtro.estados.length > 0 ? `Estado: ${filtro.estados.join(", ")}` : "", filtro.comunidades.length > 0 ? `Comunidad: ${filtro.comunidades.map((c) => c || "sin determinar").join(", ")}` : ""].filter(Boolean).join(" · ");

  useEffect(() => {
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onCerrar]);

  const descargarCsv = () => {
    if (visibles.length === 0) {
      avisar("No hay localizaciones que exportar con estos filtros.", "error");
      return;
    }
    descargarArchivo(`parte-localizaciones-${nombreDeArchivo(proyecto) || "catalogo"}-${fecha}.csv`, generarCsv(tablaParte(visibles)), "text/csv;charset=utf-8");
    avisar(`Parte descargado: ${visibles.length} ${visibles.length === 1 ? "localización" : "localizaciones"}.`, "exito");
  };

  const cabecera = (
    <header className="parte-cabecera">
      <p className="parte-marca">LocaMAD · Parte de localizaciones</p>
      <h1>{proyecto}</h1>
      <p className="parte-datos">
        {fecha} · {visibles.length} {visibles.length === 1 ? "localización" : "localizaciones"}
        {resumenPorEstado(visibles) ? ` · ${resumenPorEstado(visibles)}` : ""}
      </p>
      {alcance && <p className="parte-datos">{alcance}</p>}
    </header>
  );

  return (
    <>
      <div aria-label="Parte de localizaciones" aria-modal="true" className="fixed inset-0 z-[3200] flex items-center justify-center bg-[#0E1A15]/55 p-0 backdrop-blur-[2px] sm:p-4 print:hidden" data-parte-dialogo="" onClick={onCerrar} role="dialog">
        <div className="flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
                <ShieldAlert aria-hidden="true" size={12} /> Solo equipo interno
              </p>
              <h2 className="truncate text-base font-semibold tracking-tight text-[#14362B]">Parte de localizaciones · {proyecto}</h2>
            </div>
            <button aria-label="Cerrar" className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={onCerrar} type="button">
              <X size={18} />
            </button>
          </header>

          <div className="shrink-0 space-y-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-3 sm:px-5">
            <p className="text-[11px] text-[#5D645B]">Se incluyen las localizaciones que ves ahora con los filtros del catálogo ({filas.length}). Puedes acotar más por estado o comunidad. Sin tarifas, fianzas ni contactos de la propiedad.</p>
            <div aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5" data-parte-filtro="estado" role="group">
              {estados.map((estado) => (
                <button aria-pressed={filtro.estados.includes(estado)} className={chip(filtro.estados.includes(estado))} key={estado} onClick={() => setFiltro((f) => ({ ...f, estados: alternar(f.estados, estado) }))} type="button">
                  {estado}
                </button>
              ))}
            </div>
            {comunidades.length > 1 && (
              <div aria-label="Filtrar por comunidad autónoma" className="flex flex-wrap gap-1.5" data-parte-filtro="comunidad" role="group">
                {comunidades.map((comunidad) => (
                  <button aria-pressed={filtro.comunidades.includes(comunidad)} className={chip(filtro.comunidades.includes(comunidad))} key={comunidad || "sin"} onClick={() => setFiltro((f) => ({ ...f, comunidades: alternar(f.comunidades, comunidad) }))} type="button">
                    {comunidad || "Sin determinar"}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#E7E5E0] p-3 sm:p-5">
            <div className="parte-hoja mx-auto" data-parte-vista="">
              {cabecera}
              <TablaParte filas={visibles} />
              <p className="parte-pie">Documento interno de producción: no compartir fuera del equipo. Comunidad deducida de las coordenadas de cada ficha.</p>
            </div>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#D6D3D1]/50 bg-white px-4 py-3 sm:px-5">
            <span className="mr-auto font-mono text-[11px] text-[#5D645B]">{visibles.length} de {filas.length}</span>
            <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:opacity-50" data-parte-csv="" disabled={visibles.length === 0} onClick={descargarCsv} type="button">
              <FileSpreadsheet aria-hidden="true" size={13} /> Descargar CSV
            </button>
            <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F] disabled:opacity-50" data-parte-imprimir="" disabled={visibles.length === 0} onClick={() => window.print()} type="button">
              <Printer aria-hidden="true" size={13} /> Imprimir / PDF
            </button>
          </footer>
        </div>
      </div>

      {/* Copia para imprimir: el CSS de impresión oculta el resto de la interfaz. Solo existe con el diálogo abierto. */}
      {typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="locamad-doc-print locamad-doc-print-parte" data-parte-impreso="">
            <div className="parte-hoja">
              {cabecera}
              <TablaParte filas={visibles} />
              <p className="parte-pie">Documento interno de producción: no compartir fuera del equipo. Comunidad deducida de las coordenadas de cada ficha.</p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
