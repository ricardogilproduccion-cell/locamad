"use client";

import { useEffect, useState } from "react";
import { Check, ClipboardCopy, Mail, UserPlus, X } from "lucide-react";
import {
  ROLES_INVITACION,
  añadirInvitados,
  enlaceMailto,
  enlacesProyecto,
  extraerCorreos,
  textoParaCopiar,
  type MiembroInvitado,
} from "@/lib/invitaciones";
import { useFirmaCliente } from "./useFirmaCliente";

const campo = "h-10 rounded-md border border-[#D6D3D1]/70 bg-white px-3 text-sm text-[#111111] outline-none focus:border-[#14362B]";

/** Editor de invitados: correos (coma o Enter), rol audiovisual y lista con estado y opción de quitar. */
export function EditorInvitados({
  miembros,
  onCambiar,
  deshabilitado = false,
}: {
  miembros: readonly MiembroInvitado[];
  onCambiar: (miembros: MiembroInvitado[]) => void;
  deshabilitado?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [rol, setRol] = useState<string>(ROLES_INVITACION[0]);
  const [error, setError] = useState("");

  const añadir = () => {
    const { validos, invalidos } = extraerCorreos(texto);
    if (validos.length === 0) {
      setError(invalidos.length > 0 ? `Correo no válido: ${invalidos[0]}` : "Escribe al menos un correo electrónico.");
      return;
    }
    onCambiar(añadirInvitados(miembros, validos, rol));
    setTexto(invalidos.join(", "));
    setError(invalidos.length > 0 ? `No se añadió: ${invalidos.join(", ")}` : "");
  };

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="Correos electrónicos"
          className={`${campo} min-w-0 flex-1`}
          disabled={deshabilitado}
          onChange={(event) => setTexto(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              añadir();
            }
          }}
          placeholder="correo@productora.es, otro@correo.es"
          type="text"
          value={texto}
        />
        <select aria-label="Rol en el proyecto" className={campo} disabled={deshabilitado} onChange={(event) => setRol(event.target.value)} value={rol}>
          {ROLES_INVITACION.map((opcion) => (
            <option key={opcion} value={opcion}>{opcion}</option>
          ))}
        </select>
        <button
          className="h-10 shrink-0 rounded-md bg-[#14362B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0E271F] disabled:opacity-50"
          disabled={deshabilitado}
          onClick={añadir}
          type="button"
        >
          + Añadir
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-[#a33c32]" role="alert">{error}</p>}

      {miembros.length > 0 && (
        <ul className="mt-3 space-y-1.5" aria-label="Personas invitadas">
          {miembros.map((miembro) => (
            <li className="flex items-center gap-2 rounded-lg border border-[#D6D3D1]/70 bg-white px-3 py-2" key={miembro.email}>
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#111111]">{miembro.email}</span>
              <span className="shrink-0 rounded-full border border-[#14362B]/20 bg-[#EEF3EF] px-2 py-0.5 text-[10px] font-bold text-[#14362B]">{miembro.rol}</span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  miembro.estado === "aceptada" ? "bg-[#DDEFE3] text-[#1F6B3F]" : "bg-[#FBF1D9] text-[#8A6516]"
                }`}
              >
                {miembro.estado === "aceptada" ? "Aceptada" : "Pendiente"}
              </span>
              <button
                aria-label={`Quitar a ${miembro.email}`}
                className="grid size-6 shrink-0 place-items-center rounded-full text-[#6B6962] transition-colors hover:bg-[#F1F0EC] disabled:opacity-50"
                disabled={deshabilitado}
                onClick={() => onCambiar(miembros.filter((otro) => otro.email !== miembro.email))}
                type="button"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MarcoModal({ titulo, subtitulo, onCerrar, children }: { titulo: string; subtitulo: string; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onCerrar]);
  return (
    <div aria-label={titulo} aria-modal="true" className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/60 p-4" onClick={onCerrar} role="dialog">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#D6D3D1]/70 bg-white px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{subtitulo}</p>
            <h2 className="mt-1 text-lg font-semibold text-[#14362B]">{titulo}</h2>
          </div>
          <button aria-label="Cerrar" className="grid size-9 place-items-center rounded-full bg-[#F1F0EC] text-[#2B2F2A] hover:bg-[#E7E5E0]" onClick={onCerrar} type="button">
            <X size={17} />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

/** Gestión de invitados de un proyecto existente (desde el selector de proyectos de la barra superior). */
export function ModalInvitaciones({
  nombreProyecto,
  miembros,
  onCambiar,
  onEnviar,
  onCerrar,
}: {
  nombreProyecto: string;
  miembros: readonly MiembroInvitado[];
  onCambiar: (miembros: MiembroInvitado[]) => void;
  onEnviar: () => void;
  onCerrar: () => void;
}) {
  return (
    <MarcoModal onCerrar={onCerrar} subtitulo={nombreProyecto} titulo="Invitar equipo al proyecto">
      <EditorInvitados miembros={miembros} onCambiar={onCambiar} />
      <div className="flex justify-end gap-2 border-t border-[#D6D3D1]/70 pt-4">
        <button className="h-10 rounded-md border border-[#D6D3D1]/70 px-4 text-sm font-medium text-[#596158] hover:bg-white" onClick={onCerrar} type="button">Cerrar</button>
        <button
          className="flex h-10 items-center gap-1.5 rounded-md bg-[#14362B] px-5 text-sm font-semibold text-white hover:bg-[#0E271F] disabled:opacity-50"
          disabled={miembros.length === 0}
          onClick={onEnviar}
          type="button"
        >
          <Mail size={15} /> Enviar invitaciones
        </button>
      </div>
    </MarcoModal>
  );
}

/** Resumen de confirmación con acciones: abrir en el gestor de correo y copiar enlace + mensaje. */
export function ResumenInvitacion({
  proyectoId,
  nombreProyecto,
  miembros,
  estadoSync,
  onCerrar,
}: {
  proyectoId: string;
  nombreProyecto: string;
  miembros: readonly MiembroInvitado[];
  estadoSync: string | null;
  onCerrar: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const enlaces = enlacesProyecto(window.location.origin, proyectoId, useFirmaCliente(proyectoId));
  const mensaje = textoParaCopiar(nombreProyecto, miembros, enlaces);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      // Sin permiso de portapapeles: el mensaje queda visible abajo para copiarlo a mano.
    }
  };

  return (
    <MarcoModal onCerrar={onCerrar} subtitulo={nombreProyecto} titulo="Invitaciones listas para enviar">
      <p className="text-sm text-[#2B2F2A]">
        {miembros.length === 1 ? "1 persona pendiente de invitar" : `${miembros.length} personas pendientes de invitar`}. Envía el enlace desde tu correo o por WhatsApp de producción.
      </p>
      <ul className="space-y-1.5">
        {miembros.map((miembro) => (
          <li className="flex items-center gap-2 rounded-lg border border-[#D6D3D1]/70 bg-white px-3 py-2 text-xs" key={miembro.email}>
            <span className="min-w-0 flex-1 truncate font-medium">{miembro.email}</span>
            <span className="shrink-0 rounded-full border border-[#14362B]/20 bg-[#EEF3EF] px-2 py-0.5 text-[10px] font-bold text-[#14362B]">{miembro.rol}</span>
            <span className="shrink-0 rounded-full bg-[#FBF1D9] px-2 py-0.5 text-[10px] font-bold text-[#8A6516]">Pendiente</span>
          </li>
        ))}
      </ul>
      <label className="block text-xs font-medium text-[#50594f]">
        Enlace Equipo completo
        <input className={`${campo} mt-1.5 w-full font-mono text-xs`} onFocus={(event) => event.currentTarget.select()} readOnly value={enlaces.equipo} />
      </label>
      <label className="block text-xs font-medium text-[#50594f]">
        Enlace Revisión (Dirección / Cliente)
        <input className={`${campo} mt-1.5 w-full font-mono text-xs`} onFocus={(event) => event.currentTarget.select()} readOnly value={enlaces.revision} />
      </label>
      <label className="block text-xs font-medium text-[#50594f]">
        Mensaje
        <textarea className="mt-1.5 h-36 w-full resize-y rounded-md border border-[#D6D3D1]/70 bg-white p-3 text-xs leading-5 text-[#111111] outline-none" readOnly value={mensaje} />
      </label>
      {estadoSync && <p className="text-[11px] text-[#5D645B]">{estadoSync}</p>}
      <div className="flex flex-col gap-2 border-t border-[#D6D3D1]/70 pt-4 sm:flex-row sm:justify-end">
        <button
          className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#14362B]/30 bg-white px-4 text-sm font-semibold text-[#14362B] hover:bg-[#F4F1EA]"
          onClick={() => void copiar()}
          type="button"
        >
          {copiado ? <Check size={15} /> : <ClipboardCopy size={15} />} {copiado ? "¡Copiado!" : "Copiar enlace e invitación"}
        </button>
        <a
          className="flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#14362B] px-4 text-sm font-semibold text-white hover:bg-[#0E271F]"
          href={enlaceMailto(nombreProyecto, miembros, enlaces)}
        >
          <UserPlus size={15} /> Abrir en mi correo (mailto:)
        </a>
      </div>
    </MarcoModal>
  );
}
