"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ProyectoCatalogo } from "./ExploradorLocalizaciones";
import type { MiembroInvitado } from "@/lib/invitaciones";
import { EditorInvitados } from "./InvitacionesProyecto";

export const ESTADOS_PROYECTO: ReadonlyArray<{ id: string; etiqueta: string }> = [
  { id: "ACTIVO", etiqueta: "En Scouting" },
  { id: "PREPARACION", etiqueta: "Preproducción" },
  { id: "RODAJE", etiqueta: "Rodaje" },
  { id: "POSTPRODUCCION", etiqueta: "Postproducción" },
  { id: "CERRADO", etiqueta: "Archivado" },
];

export default function ModalProyectoLocal({
  onCancel,
  onSave,
}: {
  onCancel: () => void;
  onSave: (proyecto: Pick<ProyectoCatalogo, "nombre" | "productora" | "estado"> & { miembrosInvitados: MiembroInvitado[] }) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [productora, setProductora] = useState("");
  const [estado, setEstado] = useState("ACTIVO");
  const [error, setError] = useState("");
  const [invitados, setInvitados] = useState<MiembroInvitado[]>([]);

  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onCancel]);

  const campo = "h-10 w-full border border-[#dfe3db] bg-white px-3 text-sm text-[#111111] outline-none focus:border-[#718a72]";

  return (
    <div
      aria-label="Nuevo proyecto"
      aria-modal="true"
      className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/60 p-4"
      onClick={onCancel}
      role="dialog"
    >
      <form
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#dfe2db] bg-[#f8f9f6] shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          if (!nombre.trim()) {
            setError("Indica el nombre de la producción.");
            return;
          }
          onSave({ nombre: nombre.trim(), productora: productora.trim() || null, estado, miembrosInvitados: invitados });
        }}
      >
        <div className="flex items-center justify-between border-b border-[#e1e4dd] bg-white px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5D645B]">Producción</p>
            <h2 className="mt-1 text-lg font-semibold">Nuevo proyecto</h2>
          </div>
          <button aria-label="Cerrar" className="grid size-9 place-items-center border border-[#e1e4dd] text-[#596158] hover:bg-[#f5f6f3]" onClick={onCancel} type="button">
            <X size={17} />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#50594f]">
            Nombre de la producción
            <input autoFocus className={campo} maxLength={120} onChange={(event) => setNombre(event.target.value)} placeholder="Nombre del rodaje" value={nombre} />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#50594f]">
            Productora
            <input className={campo} maxLength={160} onChange={(event) => setProductora(event.target.value)} placeholder="Nombre de la productora" value={productora} />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#50594f]">
            Estado
            <select className={campo} onChange={(event) => setEstado(event.target.value)} value={estado}>
              {ESTADOS_PROYECTO.map((opcion) => (
                <option key={opcion.id} value={opcion.id}>{opcion.etiqueta}</option>
              ))}
            </select>
          </label>
          <fieldset className="border-t border-[#e1e4dd] pt-4">
            <legend className="pr-2 text-xs font-bold uppercase tracking-[0.12em] text-[#7D5A30]">Invitar equipo al proyecto</legend>
            <p className="mb-2.5 text-[11px] text-[#5D645B]">Opcional. Añade correos (coma o Enter) con su rol; al crear el proyecto podrás enviar las invitaciones.</p>
            <EditorInvitados miembros={invitados} onCambiar={setInvitados} />
          </fieldset>
          <p className="text-[11px] text-[#5D645B]">El proyecto se guarda en este navegador.</p>
          {error && <p className="text-xs text-[#a33c32]" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-[#e1e4dd] pt-4">
            <button className="h-10 border border-[#dfe3db] px-4 text-sm font-medium text-[#596158] hover:bg-white" onClick={onCancel} type="button">Cancelar</button>
            <button className="h-10 bg-[#1769aa] px-5 text-sm font-semibold text-white hover:bg-[#12558b]" type="submit">Crear proyecto</button>
          </div>
        </div>
      </form>
    </div>
  );
}
