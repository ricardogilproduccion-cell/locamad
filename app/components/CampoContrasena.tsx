"use client";

import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { crearTraductor } from "@/lib/i18n";
import { useIdiomaGuardado } from "./IdiomaContexto";

type Props = Omit<ComponentProps<"input">, "type"> & {
  /** Textos del botón en español (se traducen). Para secretos que no son una contraseña, como una clave de API. */
  etiquetaMostrar?: string;
  etiquetaOcultar?: string;
};

/**
 * Campo de contraseña con el ojo de mostrar / ocultar dentro, a la derecha. Admite los mismos atributos que un <input>;
 * `className` es la del propio campo. No debe ir dentro de un <label>: el texto del botón pasaría al nombre del campo.
 */
export default function CampoContrasena({ etiquetaMostrar = "Mostrar contraseña", etiquetaOcultar = "Ocultar contraseña", className = "", id, ...resto }: Props) {
  const [visible, setVisible] = useState(false);
  const idPropio = useId();
  // Se lee el idioma guardado y no el del contexto: el login se pinta fuera de IdiomaProvider.
  const t = crearTraductor(useIdiomaGuardado());
  const etiqueta = t(visible ? etiquetaOcultar : etiquetaMostrar);
  const idCampo = id ?? idPropio;
  const Icono = visible ? EyeOff : Eye;

  return (
    <div className="relative flex w-full min-w-0 items-center">
      <input
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...resto}
        className={`w-full min-w-0 ${className} pr-12 [&::-ms-reveal]:hidden`}
        id={idCampo}
        type={visible ? "text" : "password"}
      />
      <button
        aria-controls={idCampo}
        aria-label={etiqueta}
        aria-pressed={visible}
        // El color del estado va como clase normal: el generador de la Sala Oscura no traduce variantes aria-*.
        className={`absolute right-0 grid size-11 touch-manipulation place-items-center transition-colors hover:text-[#1B3B2B] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#C5A45D] ${visible ? "text-[#1B3B2B]" : "text-[#6B6962]"}`}
        onClick={() => setVisible((actual) => !actual)}
        // Con ratón, el foco se queda en el campo para poder seguir escribiendo.
        onMouseDown={(evento) => evento.preventDefault()}
        title={etiqueta}
        type="button"
      >
        <Icono aria-hidden="true" size={18} strokeWidth={1.75} />
      </button>
    </div>
  );
}
