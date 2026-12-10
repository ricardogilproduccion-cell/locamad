"use client";

import { useState } from "react";
import { ArrowLeftRight, CalendarPlus, CloudRain, Flag, History, Images, ListOrdered, MessageSquareHeart, PackageCheck, ScrollText, Wallet, Hourglass } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { leerHistorial, type TipoHistorial } from "@/lib/historial-ficha";

const ICONOS: Record<TipoHistorial, typeof History> = {
  estado: ArrowLeftRight,
  permiso: ScrollText,
  presupuesto: Wallet,
  jornada: CalendarPlus,
  galeria: Images,
  cover: CloudRain,
  secuencias: ListOrdered,
  epoca: Hourglass,
  cierre: PackageCheck,
  prioridad: Flag,
  cliente: MessageSquareHeart,
};
const ETIQUETAS: Record<TipoHistorial, string> = {
  estado: "Estado",
  permiso: "Permiso",
  presupuesto: "Presupuesto",
  jornada: "Jornada",
  galeria: "Galería",
  cover: "Cover Set",
  secuencias: "Secuencias",
  epoca: "Época",
  cierre: "Cierre",
  prioridad: "Prioridad",
  cliente: "Cliente",
};
const VISIBLES = 6;

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

/**
 * Historial de actividad reciente de la ficha (estado, permisos, presupuesto, cierre y fianza, Cover Set, secuencias, época, prioridad, jornada, galería y valoración del cliente).
 * SOLO equipo interno: el llamador no lo monta en vista de cliente ni para invitados, y el servidor tampoco envía estos datos.
 */
export default function HistorialFicha({ historial }: { historial: unknown }) {
  const { t } = useIdioma();
  const [todo, setTodo] = useState(false);
  // Más reciente primero.
  const entradas = [...leerHistorial(historial)].reverse();
  const visibles = todo ? entradas : entradas.slice(0, VISIBLES);

  return (
    <section aria-label={t("Historial de actividad")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-historial-ficha="">
      <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
        <History aria-hidden="true" size={13} /> {t("Historial de actividad")}
      </h3>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>
      {entradas.length === 0 ? (
        <p className="mt-3 text-xs text-[#5D645B]" data-historial-vacio="">
          {t("Aún no hay actividad registrada. Aquí verás los cambios de estado, permisos, presupuesto, cierre, Cover Set, secuencias, época y prioridad.")}
        </p>
      ) : (
        <ol className="mt-3 space-y-0">
          {visibles.map((entrada) => {
            const Icono = ICONOS[entrada.tipo];
            return (
              <li className="flex items-start gap-2.5 border-t border-[#e5e8e1] py-2 first:border-t-0" data-historial-tipo={entrada.tipo} key={`${entrada.t}-${entrada.texto}`}>
                <Icono aria-hidden="true" className="mt-0.5 shrink-0 text-[#14362B]" size={14} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-xs font-medium text-[#1d231f]">{entrada.texto}</p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#5D645B]">
                    {formatoFecha.format(new Date(entrada.t))}
                    {entrada.autor ? ` · ${entrada.autor}` : ""} · {t(ETIQUETAS[entrada.tipo])}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {entradas.length > VISIBLES && (
        <button className="mt-2 min-h-11 text-xs font-semibold text-[#14362B] underline underline-offset-2 sm:min-h-9" onClick={() => setTodo(!todo)} type="button">
          {todo ? t("Ver menos") : `${t("Ver todo")} (${entradas.length})`}
        </button>
      )}
    </section>
  );
}
