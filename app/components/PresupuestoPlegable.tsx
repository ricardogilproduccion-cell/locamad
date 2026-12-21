"use client";

import { useId, useState, type ComponentProps } from "react";
import { ChevronDown, Wallet } from "lucide-react";
import { formatoEuros } from "@/lib/gestion-localizacion";
import BarraPresupuesto from "./BarraPresupuesto";
import { useIdioma } from "./IdiomaContexto";

/**
 * En el teléfono, el presupuesto del proyecto cabe en una línea: el total proyectado y, si hay objetivo, lo consumido.
 * Al tocarla se despliega el resumen completo de siempre. Solo roles de gestión (quien lo monta ya lo comprueba).
 */
export default function PresupuestoPlegable(props: ComponentProps<typeof BarraPresupuesto>) {
  const { t } = useIdioma();
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const { compromiso, maximo } = props;
  const porcentaje = maximo !== null && maximo > 0 ? Math.round((compromiso.comprometido / maximo) * 100) : null;
  // Mismo aviso que el botón de escritorio: rojo si ya se ha superado el objetivo, ámbar si se superaría.
  const alerta = maximo === null || porcentaje === null ? null : compromiso.comprometido > maximo ? "excedido" : compromiso.total > maximo ? "riesgo" : null;

  return (
    <div className="presupuesto-plegable">
      <button aria-controls={id} aria-expanded={abierto} className="presupuesto-plegable-boton" onClick={() => setAbierto((valor) => !valor)} type="button">
        <Wallet aria-hidden="true" className="shrink-0" size={15} />
        <span className="presupuesto-plegable-rotulo">{t("Total proyectado")}</span>
        <span className="cifra font-semibold">{formatoEuros.format(compromiso.total)}</span>
        {porcentaje !== null && (
          <span className="presupuesto-plegable-consumo" data-alerta={alerta ?? undefined}>
            {porcentaje}% {t("consumido")}
          </span>
        )}
        <ChevronDown aria-hidden="true" className={`ml-auto shrink-0 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} size={15} />
      </button>
      {abierto && (
        <div className="mt-2" id={id}>
          <BarraPresupuesto {...props} />
        </div>
      )}
    </div>
  );
}
