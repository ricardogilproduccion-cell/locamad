"use client";

import { useState } from "react";
import { useIdioma } from "./IdiomaContexto";

const OTRO = "\u0000otro";

/**
 * Desplegable con opciones agrupadas que además admite un valor propio: lo escribes en «Otro…», y si la ficha ya
 * traía un valor que no está en la lista (de un archivo antiguo) se conserva como opción más.
 */
export default function SelectorLibre({
  etiqueta,
  valor,
  onChange,
  grupos,
  vacio = "Sin especificar",
  marcador = "Escribe un valor propio",
  className,
}: {
  etiqueta: string;
  valor: string;
  onChange: (valor: string) => void;
  grupos: ReadonlyArray<{ grupo: string; opciones: readonly string[] }>;
  vacio?: string;
  marcador?: string;
  className: string;
}) {
  const { t } = useIdioma();
  const [escribiendo, setEscribiendo] = useState(false);
  const conocido = valor === "" || grupos.some((g) => g.opciones.includes(valor));

  return (
    <div className="space-y-1.5">
      <select
        aria-label={etiqueta}
        className={className}
        onChange={(evento) => {
          if (evento.target.value === OTRO) setEscribiendo(true);
          else {
            setEscribiendo(false);
            onChange(evento.target.value);
          }
        }}
        value={escribiendo ? OTRO : valor}
      >
        <option value="">{t(vacio)}</option>
        {!conocido && <option value={valor}>{valor} ({t("valor guardado")})</option>}
        {grupos.map((g) => (
          <optgroup key={g.grupo} label={t(g.grupo)}>
            {g.opciones.map((opcion) => (
              <option key={opcion} value={opcion}>
                {t(opcion)}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={OTRO}>{t("Otro (escribir)…")}</option>
      </select>
      {escribiendo && (
        <input aria-label={`${etiqueta}: ${t("valor propio")}`} autoFocus className={className} maxLength={120} onChange={(evento) => onChange(evento.target.value)} placeholder={t(marcador)} value={valor} />
      )}
    </div>
  );
}
