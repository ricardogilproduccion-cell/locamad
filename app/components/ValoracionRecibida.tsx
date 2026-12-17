"use client";

import { Heart, MessageSquare, ThumbsDown, ThumbsUp } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { VALORES_CLIENTE, leerValoraciones, resumenValoraciones, type ValorCliente } from "@/lib/valoracion-cliente";
import { TONO_VALORACION } from "./tonos";

// Lo que ha opinado el cliente / dirección, visto por producción. SOLO equipo de gestión: el llamador no lo monta en vista
// de cliente ni para invitados.

const ICONOS = { favorita: Heart, posible: ThumbsUp, descartada: ThumbsDown } as const;

// Sin valor (solo se dejó un comentario o una reacción) la etiqueta va en tono neutro.
const corta = (valor: ValorCliente | "") => VALORES_CLIENTE.find((v) => v.id === valor)?.corta ?? "Comentario";
const fecha = new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

/** Chip con la valoración más reciente (y cuántas hay). Nada si nadie ha valorado. */
export function InsigniaValoracion({ valoraciones, compacta = false }: { valoraciones: unknown; compacta?: boolean }) {
  const { t } = useIdioma();
  const { ultima, ultimoValor, total } = resumenValoraciones(valoraciones);
  if (!ultima) return null;
  const valor = ultimoValor ?? "";
  const Icono = valor ? ICONOS[valor] : MessageSquare;
  return (
    <span
      className="etiqueta"
      data-tono={TONO_VALORACION[valor || "comentario"]}
      data-valoracion-insignia={valor || "comentario"}
      title={t("Valoración del cliente / dirección")}
    >
      <Icono aria-hidden="true" size={compacta ? 10 : 12} /> {t("Cliente")}: {t(corta(valor))}
      {total > 1 && <span> · {total}</span>}
    </span>
  );
}

/** Detalle en la ficha: recuento y cada valoración con su nota. */
export default function ValoracionRecibida({ valoraciones }: { valoraciones: unknown }) {
  const { t } = useIdioma();
  const resumen = resumenValoraciones(valoraciones);
  if (!resumen.ultima) return null;
  // La más reciente primero.
  const lista = [...leerValoraciones(valoraciones)].reverse();
  return (
    <section aria-label={t("Valoración del cliente / dirección")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-valoracion-recibida="">
      <h3 className="text-[11px] font-semibold text-stone-500">{t("Valoración del cliente / dirección")}</h3>
      <p className="mt-1 text-[11px] text-[#5D645B]">
        {VALORES_CLIENTE.map((v) => `${t(v.corta)}: ${resumen[v.id]}`).join(" · ")}
      </p>
      <ul className="mt-2 space-y-2">
        {lista.map((v) => (
          <li className="border-l-2 border-[#C5A45D] pl-2.5" key={`${v.proyecto}-${v.revisor}`}>
            <p className="flex flex-wrap items-center gap-2 text-xs">
              <span className="etiqueta" data-tono={TONO_VALORACION[v.valor || "comentario"]}>{t(corta(v.valor))}</span>
              <span className="font-semibold text-[#31382f]">{v.nombre || t("Cliente / dirección")}</span>
              <span className="font-mono text-[10px] text-[#6B6962]">{fecha.format(new Date(v.t))}</span>
            </p>
            {v.reacciones && <p className="mt-1 text-[11px] text-[#5D645B]">{v.reacciones.map((r) => t(r)).join(" · ")}</p>}
            {v.nota && <p className="mt-1 text-xs leading-5 text-[#31382f] [overflow-wrap:anywhere]">«{v.nota}»</p>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] leading-4 text-[#6B6962]">{t("La envía quien tiene el enlace o la invitación: el nombre es el que haya escrito.")}</p>
    </section>
  );
}
