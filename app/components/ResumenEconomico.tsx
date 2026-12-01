"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { Wallet } from "lucide-react";
import BarraPresupuesto from "./BarraPresupuesto";
import { useIdioma } from "./IdiomaContexto";

/** Botón de la barra superior que despliega el resumen económico del proyecto activo. Solo roles de gestión. */
export default function ResumenEconomico({
  abierto,
  fijarAbierto,
  ...props
}: ComponentProps<typeof BarraPresupuesto> & {
  abierto: boolean;
  /** Lo controla la cabecera, que debe ponerse por encima del mapa mientras está desplegado. */
  fijarAbierto: (abierto: boolean) => void;
}) {
  const { t } = useIdioma();
  const raiz = useRef<HTMLDivElement>(null);
  const { comprometido } = props.compromiso;
  const porcentaje = props.maximo !== null && props.maximo > 0 ? Math.round((comprometido / props.maximo) * 100) : null;
  const excedido = porcentaje !== null && comprometido > (props.maximo as number);
  const enRiesgo = porcentaje !== null && !excedido && props.compromiso.total > (props.maximo as number);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (evento: PointerEvent) => {
      if (!raiz.current?.contains(evento.target as Node)) fijarAbierto(false);
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      // Esc cierra el desplegable, no la ficha que haya debajo.
      evento.stopImmediatePropagation();
      fijarAbierto(false);
    };
    document.addEventListener("pointerdown", fuera);
    window.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      window.removeEventListener("keydown", tecla, true);
    };
  }, [abierto, fijarAbierto]);

  return (
    <div className="relative hidden shrink-0 xl:block" ref={raiz}>
      <button
        aria-expanded={abierto}
        aria-haspopup="dialog"
        aria-label={`${t("Presupuesto de localizaciones")}${porcentaje !== null ? `: ${porcentaje}% ${t("consumido")}` : ""}`}
        className="relative flex h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]"
        onClick={() => fijarAbierto(!abierto)}
        title={t("Presupuesto de localizaciones")}
        type="button"
      >
        <Wallet aria-hidden="true" size={16} />
        <span className="hidden min-[1536px]:inline">{porcentaje !== null ? `${porcentaje}%` : t("Presupuesto")}</span>
        {/* Alerta discreta: rojo si ya se ha superado, ámbar si se superaría al cerrar lo que está en negociación. */}
        {(excedido || enRiesgo) && <span aria-hidden="true" className={`absolute -right-1 -top-1 size-2.5 rounded-full ${excedido ? "bg-[#A24E32]" : "bg-[#C27A2C]"}`} data-alerta={excedido ? "excedido" : "riesgo"} />}
      </button>
      {abierto && (
        <div aria-label={t("Presupuesto de localizaciones")} className="absolute left-0 top-full z-30 mt-2 w-[26rem] max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-xl" role="dialog">
          <BarraPresupuesto
            {...props}
            onDetalle={() => {
              fijarAbierto(false);
              props.onDetalle();
            }}
          />
        </div>
      )}
    </div>
  );
}
