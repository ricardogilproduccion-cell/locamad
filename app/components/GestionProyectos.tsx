"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Copy, FolderOpen, LoaderCircle, Pencil, Trash2, TriangleAlert, X } from "lucide-react";

export interface ProyectoFila {
  id: string;
  nombre: string;
  productora?: string | null;
  /** Etiqueta legible del estado (ya traducida). */
  estado: string;
  claseEstado: string;
  localizaciones: number;
}

export const ESTADOS_PROYECTO_EDICION: ReadonlyArray<{ id: string; etiqueta: string }> = [
  { id: "ACTIVO", etiqueta: "En Scouting" },
  { id: "PREPARACION", etiqueta: "Preproducción" },
  { id: "RODAJE", etiqueta: "Rodaje" },
  { id: "POSTPRODUCCION", etiqueta: "Postproducción" },
  { id: "CERRADO", etiqueta: "Archivado" },
];

const campo =
  "h-10 w-full rounded-md border border-[#D6D3D1]/70 bg-white px-3 text-sm text-[#111111] outline-none focus:border-[#14362B] placeholder:text-[#6B6962]";
const etiquetaCampo = "block font-mono text-[10px] uppercase tracking-[0.1em] text-stone-500";
const botonIcono =
  "grid w-10 shrink-0 place-items-center rounded-lg border border-[#D6D3D1]/70 bg-white text-[#6B6962] transition-colors duration-200";

function useEscape(activo: boolean, alPulsar: () => void) {
  useEffect(() => {
    if (!activo) return;
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") alPulsar();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [activo, alPulsar]);
}

function Marco({
  titulo,
  subtitulo,
  ancho = "max-w-lg",
  z = "z-[3000]",
  onCerrar,
  children,
}: {
  titulo: string;
  subtitulo: string;
  ancho?: string;
  z?: string;
  onCerrar: () => void;
  children: ReactNode;
}) {
  useEscape(true, onCerrar);
  return (
    <div aria-label={titulo} aria-modal="true" className={`fixed inset-0 ${z} flex items-center justify-center bg-[#0E1015]/60 p-4`} onClick={onCerrar} role="dialog">
      <div
        className={`flex max-h-[88vh] w-full ${ancho} flex-col overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-white shadow-xl`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D6D3D1]/50 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">{subtitulo}</p>
            <h2 className="mt-1 font-serif text-xl text-[#111111]">{titulo}</h2>
          </div>
          <button aria-label="Cerrar" className="grid size-9 place-items-center rounded-full text-[#111111] hover:bg-black/5" onClick={onCerrar} type="button">
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Selector rápido de proyectos: cambiar, editar, duplicar y eliminar (las acciones no seleccionan el proyecto). */
export function ModalGestionProyectos({
  variante = "modal",
  proyectos,
  totalLocalizaciones,
  proyectoActivoId,
  puedeGestionar,
  onSeleccionar,
  onEditar,
  onDuplicar,
  onEliminar,
  onCerrar,
}: {
  /** "desplegable": panel anclado bajo el elemento que lo abre (debe estar dentro de un contenedor relative). */
  variante?: "modal" | "desplegable";
  proyectos: readonly ProyectoFila[];
  totalLocalizaciones: number;
  proyectoActivoId: string;
  puedeGestionar: boolean;
  onSeleccionar: (id: string) => void;
  onEditar: (id: string) => void;
  onDuplicar: (id: string) => void;
  onEliminar: (id: string) => void;
  onCerrar: () => void;
}) {
  const filaBase = (activo: boolean) =>
    `flex min-w-0 flex-1 items-center gap-3 rounded-lg border px-3.5 py-3 text-left text-[#111111] transition-colors duration-200 ${
      activo ? "border-[#14362B] bg-[#EEF3EF]" : "border-[#D6D3D1]/70 bg-white hover:bg-[#F1F0EC]"
    }`;
  useEscape(variante === "desplegable", onCerrar);
  const lista = (
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <li className="flex items-stretch gap-1.5">
          <button aria-current={proyectoActivoId === "todos" ? "true" : undefined} className={filaBase(proyectoActivoId === "todos")} onClick={() => onSeleccionar("todos")} type="button">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">Todos los proyectos</span>
              <span className="block truncate text-[11px] text-[#6B6962]">{totalLocalizaciones} localizaciones en el catálogo</span>
            </span>
            {proyectoActivoId === "todos" && <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-[#14362B]">Activo</span>}
          </button>
        </li>
        {proyectos.length === 0 && (
          <li className="flex flex-col items-center gap-2 py-6 text-center text-sm text-[#6B6962]">
            <FolderOpen size={26} />
            Aún no hay proyectos. Crea uno desde Herramientas.
          </li>
        )}
        {proyectos.map((proyecto) => {
          const activo = proyecto.id === proyectoActivoId;
          return (
            <li className="flex items-stretch gap-1.5" key={proyecto.id}>
              <button aria-current={activo ? "true" : undefined} className={filaBase(activo)} onClick={() => onSeleccionar(proyecto.id)} type="button">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{proyecto.nombre}</span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-[#6B6962]">
                    <span className={`shrink-0 rounded-sm px-1.5 py-px text-[10px] font-semibold ${proyecto.claseEstado}`}>{proyecto.estado}</span>
                    <span className="truncate">
                      {[proyecto.productora, `${proyecto.localizaciones} localizaciones`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </span>
                {activo && <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-[#14362B]">Activo</span>}
              </button>
              {puedeGestionar && (
                <>
                  <button
                    aria-label={`Editar el proyecto ${proyecto.nombre}`}
                    className={`${botonIcono} hover:border-[#14362B]/50 hover:bg-[#F1F0EC] hover:text-[#111111]`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onEditar(proyecto.id);
                    }}
                    title="Editar proyecto"
                    type="button"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    aria-label={`Duplicar el proyecto ${proyecto.nombre}`}
                    className={`${botonIcono} hover:border-[#14362B]/50 hover:bg-[#F1F0EC] hover:text-[#111111]`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDuplicar(proyecto.id);
                    }}
                    title="Duplicar proyecto"
                    type="button"
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    aria-label={`Eliminar el proyecto ${proyecto.nombre}`}
                    className={`${botonIcono} hover:border-[#A33C32]/50 hover:bg-[#FBEDEA] hover:text-[#A33C32]`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onEliminar(proyecto.id);
                    }}
                    title="Eliminar proyecto"
                    type="button"
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
  );

  if (variante === "desplegable") {
    return (
      <>
        <div aria-hidden="true" className="fixed inset-0 z-40" onClick={onCerrar} />
        <div
          aria-label="Proyectos"
          className="absolute top-full z-50 mt-2 flex max-h-[70vh] flex-col max-md:inset-x-3 md:left-0 md:w-[min(30rem,92vw)] overflow-hidden rounded-md border border-[#D6D3D1]/70 bg-white shadow-lg"
          role="dialog"
        >
          <p className="border-b border-[#D6D3D1]/50 px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-stone-500">Proyectos</p>
          {lista}
        </div>
      </>
    );
  }
  return (
    <Marco onCerrar={onCerrar} subtitulo="Producciones" titulo="Proyectos">
      {lista}
    </Marco>
  );
}

export interface DatosProyectoEditables {
  nombre: string;
  productora: string;
  epoca: string;
  notas: string;
  estado: string;
}

/** Edición rápida de los metadatos del proyecto. */
export function ModalEditarProyecto({
  inicial,
  guardando,
  onGuardar,
  onCancelar,
}: {
  inicial: DatosProyectoEditables;
  guardando: boolean;
  onGuardar: (datos: DatosProyectoEditables) => void;
  onCancelar: () => void;
}) {
  const [datos, setDatos] = useState(inicial);
  const [error, setError] = useState("");
  const estados = ESTADOS_PROYECTO_EDICION.some((estado) => estado.id === inicial.estado)
    ? ESTADOS_PROYECTO_EDICION
    : [...ESTADOS_PROYECTO_EDICION, { id: inicial.estado, etiqueta: inicial.estado }];
  const cambiar = (cambios: Partial<DatosProyectoEditables>) => setDatos((actual) => ({ ...actual, ...cambios }));

  return (
    <Marco ancho="max-w-xl" onCerrar={() => !guardando && onCancelar()} subtitulo="Producción" titulo="Editar proyecto" z="z-[3600]">
      <form
        className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!datos.nombre.trim()) {
            setError("Indica el título del proyecto.");
            return;
          }
          onGuardar({ ...datos, nombre: datos.nombre.trim() });
        }}
      >
        <label className={etiquetaCampo}>
          Título del proyecto
          <input autoFocus className={`mt-1 ${campo}`} maxLength={120} onChange={(e) => cambiar({ nombre: e.target.value })} value={datos.nombre} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={etiquetaCampo}>
            Productora / cliente
            <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => cambiar({ productora: e.target.value })} value={datos.productora} />
          </label>
          <label className={etiquetaCampo}>
            Estado
            <select className={`mt-1 ${campo}`} onChange={(e) => cambiar({ estado: e.target.value })} value={datos.estado}>
              {estados.map((estado) => (
                <option key={estado.id} value={estado.id}>{estado.etiqueta}</option>
              ))}
            </select>
          </label>
        </div>
        <label className={etiquetaCampo}>
          Época o ambientación
          <input
            className={`mt-1 ${campo}`}
            maxLength={120}
            onChange={(e) => cambiar({ epoca: e.target.value })}
            placeholder="Ej. Madrid años 80, posguerra, contemporáneo…"
            value={datos.epoca}
          />
        </label>
        <label className={etiquetaCampo}>
          Notas de producción
          <textarea
            className="mt-1 min-h-28 w-full resize-y rounded-md border border-[#D6D3D1]/70 bg-white p-3 text-sm text-[#111111] outline-none placeholder:text-[#6B6962] focus:border-[#14362B]"
            maxLength={2000}
            onChange={(e) => cambiar({ notas: e.target.value })}
            value={datos.notas}
          />
        </label>
        {error && <p className="text-xs text-[#A33C32]" role="alert">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-[#D6D3D1]/50 pt-4">
          <button className="h-10 rounded-md border border-[#D6D3D1]/70 bg-white px-4 text-sm font-medium text-[#111111] hover:bg-[#F1F0EC] disabled:opacity-50" disabled={guardando} onClick={onCancelar} type="button">
            Cancelar
          </button>
          <button className="flex h-10 items-center gap-1.5 rounded-md bg-[#14362B] px-5 text-sm font-semibold text-white hover:bg-[#0E271F] disabled:opacity-60" disabled={guardando} type="submit">
            {guardando && <LoaderCircle className="animate-spin" size={14} />} Guardar cambios
          </button>
        </div>
      </form>
    </Marco>
  );
}

/** Duplicar un proyecto como plantilla de una nueva producción. */
export function ModalDuplicarProyecto({
  nombre,
  localizaciones,
  onConfirmar,
  onCancelar,
}: {
  nombre: string;
  localizaciones: number;
  onConfirmar: (clonarLocalizaciones: boolean) => void;
  onCancelar: () => void;
}) {
  const [clonar, setClonar] = useState(localizaciones > 0);
  return (
    <Marco ancho="max-w-md" onCerrar={onCancelar} subtitulo="Plantilla" titulo="Duplicar proyecto" z="z-[3600]">
      <div className="space-y-4 p-5">
        <p className="text-sm leading-6 text-[#111111]">
          Se creará <strong>«{nombre} (Copia)»</strong> con la misma productora, estado, ambientación y notas.
        </p>
        <label
          className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-sm text-[#111111] transition-colors duration-200 ${
            clonar ? "border-[#14362B] bg-[#EEF3EF]" : "border-[#D6D3D1]/70 bg-white hover:bg-[#F1F0EC]"
          } ${localizaciones === 0 ? "opacity-60" : ""}`}
        >
          <input
            checked={clonar}
            className="mt-0.5 size-4 accent-[#14362B]"
            disabled={localizaciones === 0}
            onChange={(event) => setClonar(event.target.checked)}
            type="checkbox"
          />
          <span>
            Clonar también sus localizaciones guardadas ({localizaciones})
            <span className="mt-0.5 block text-[12px] text-[#6B6962]">
              {localizaciones === 0
                ? "Este proyecto no tiene localizaciones: la copia se creará vacía."
                : "Las localizaciones del catálogo se vinculan a la copia (no se duplican). Sin marcar, la copia se crea vacía."}
            </span>
          </span>
        </label>
        <div className="flex justify-end gap-2 border-t border-[#D6D3D1]/50 pt-4">
          <button className="h-10 rounded-md border border-[#D6D3D1]/70 bg-white px-4 text-sm font-medium text-[#111111] hover:bg-[#F1F0EC]" onClick={onCancelar} type="button">
            Cancelar
          </button>
          <button className="flex h-10 items-center gap-1.5 rounded-md bg-[#14362B] px-5 text-sm font-semibold text-white hover:bg-[#0E271F]" onClick={() => onConfirmar(clonar && localizaciones > 0)} type="button">
            <Copy size={14} /> Crear copia
          </button>
        </div>
      </div>
    </Marco>
  );
}

/** Confirmación de borrado: texto claro, con el efecto exacto sobre las localizaciones. */
export function ConfirmarEliminarProyecto({
  nombre,
  exclusivas,
  compartidas,
  eliminando,
  onConfirmar,
  onCancelar,
}: {
  nombre: string;
  /** Localizaciones que solo pertenecen a este proyecto (se eliminan). */
  exclusivas: number;
  /** Localizaciones también presentes en otros proyectos (se conservan, solo se desvinculan). */
  compartidas: number;
  eliminando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  useEscape(!eliminando, onCancelar);

  return (
    <div
      aria-describedby="eliminar-proyecto-texto"
      aria-label="Confirmar eliminación del proyecto"
      aria-modal="true"
      className="fixed inset-0 z-[3600] flex items-center justify-center bg-[#0E1015]/65 p-4"
      onClick={() => !eliminando && onCancelar()}
      role="alertdialog"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D6D3D1]/70 bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FBEDEA] text-[#A33C32]">
            <TriangleAlert size={18} />
          </span>
          <div id="eliminar-proyecto-texto">
            <h2 className="font-serif text-xl leading-snug text-[#111111]">¿Eliminar este proyecto y todas sus localizaciones vinculadas?</h2>
            <p className="mt-1 text-sm font-semibold text-[#A33C32]">Esta acción no se puede deshacer.</p>
            <p className="mt-3 text-sm text-[#111111]">«{nombre}»</p>
            <ul className="mt-2 space-y-1 text-[13px] leading-5 text-[#6B6962]">
              <li>
                Se eliminarán <strong className="text-[#111111]">{exclusivas}</strong> {exclusivas === 1 ? "localización que solo pertenece" : "localizaciones que solo pertenecen"} a este proyecto.
              </li>
              {compartidas > 0 && (
                <li>
                  {compartidas} {compartidas === 1 ? "localización compartida" : "localizaciones compartidas"} con otros proyectos se conservarán (solo se desvinculan).
                </li>
              )}
              <li>También se borran sus permisos, presupuestos e invitaciones.</li>
            </ul>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            autoFocus
            className="h-10 rounded-md border border-[#D6D3D1]/70 bg-white px-4 text-sm font-medium text-[#111111] hover:bg-[#F1F0EC] disabled:opacity-50"
            disabled={eliminando}
            onClick={onCancelar}
            type="button"
          >
            Cancelar
          </button>
          <button
            className="flex h-10 items-center gap-1.5 rounded-md bg-[#A33C32] px-4 text-sm font-semibold text-white hover:bg-[#8A3029] disabled:opacity-60"
            disabled={eliminando}
            onClick={onConfirmar}
            type="button"
          >
            {eliminando ? <LoaderCircle className="animate-spin" size={14} /> : <Trash2 size={14} />}
            Eliminar proyecto
          </button>
        </div>
      </div>
    </div>
  );
}
