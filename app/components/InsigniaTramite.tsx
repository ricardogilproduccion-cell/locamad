"use client";

import { CircleAlert } from "lucide-react";
import { evaluarTramite, hayTramite, leerTramite, tramiteSegunPermiso, type NivelAlertaTramite } from "@/lib/tramite-permiso";
import { useIdioma } from "./IdiomaContexto";

export const claseNivel: Record<NivelAlertaTramite, string> = {
  sin_datos: "bg-[#eceee9] text-[#31382f]",
  ok: "bg-[#e1f0e5] text-[#2c6b44]",
  pendiente: "bg-[#fbf0d2] text-[#8a6410]",
  urgente: "bg-[#f8e6cf] text-[#8a4a10]",
  vencido: "bg-[#f1e3e0] text-[#9a4338]",
};

/**
 * Aviso corto de un permiso pendiente, denegado o fuera de plazo (nada si está concedido o sin trámite: entonces manda la
 * insignia del campo antiguo). Solo equipo interno.
 */
export function InsigniaTramite({ tramite, permisoEstado, compacta = false }: { tramite: unknown; permisoEstado?: string; compacta?: boolean }) {
  const { t } = useIdioma();
  const mostrado = tramiteSegunPermiso({ tramite, permisoEstado });
  const alerta = evaluarTramite(mostrado);
  if (!hayTramite(tramite) || !alerta.requiereAtencion) return null;
  const estado = leerTramite(mostrado).estado;
  const corto =
    estado === "denegado" ? "Permiso denegado" : alerta.nivel === "vencido" ? "Permiso fuera de plazo" : estado === "subsanacion" ? "Subsanación" : alerta.nivel === "urgente" ? "Permiso urgente" : "Permiso pendiente";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 font-mono text-[10px] font-semibold uppercase tracking-wider ${compacta ? "h-5" : "h-6"} ${claseNivel[alerta.nivel]}`}
      data-tramite-insignia={alerta.nivel}
      title={t(alerta.texto)}
    >
      <CircleAlert aria-hidden="true" size={compacta ? 10 : 12} /> {t(corto)}
    </span>
  );
}
