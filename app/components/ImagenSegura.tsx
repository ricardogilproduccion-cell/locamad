"use client";

import { useState, type ImgHTMLAttributes, type ReactNode } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "crossOrigin"> & {
  src: string;
  /** Contenido alternativo si la imagen no se puede cargar de ningún modo. */
  relleno?: ReactNode;
};

const esExterna = (src: string) => /^https?:\/\//i.test(src);

/**
 * Imagen para dossier y mesa de luz. Las externas se piden con crossOrigin="anonymous" (así quedan utilizables para
 * exportar); si la web no envía cabeceras CORS el navegador la bloquea, así que se reintenta sin crossOrigin
 * (para mostrar e imprimir basta) y, si aun así falla, se pinta un recuadro en vez de un icono roto.
 */
export default function ImagenSegura({ src, relleno, alt, ...resto }: Props) {
  const [estado, setEstado] = useState<{ src: string; fase: 0 | 1 | 2 }>({ src, fase: 0 });
  const fase = estado.src === src ? estado.fase : 0;
  const externa = esExterna(src);

  if (fase === 2) {
    return (
      <span
        aria-label={alt}
        className={`${resto.className ?? ""} grid place-items-center bg-[#EDECE8] text-[10px] font-semibold text-[#6B6962]`}
        role="img"
        style={resto.style}
      >
        {relleno ?? "Imagen no disponible"}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...resto}
      alt={alt}
      crossOrigin={externa && fase === 0 ? "anonymous" : undefined}
      key={`${src}-${fase}`}
      onError={() => setEstado({ src, fase: externa && fase === 0 ? 1 : 2 })}
      referrerPolicy={externa ? "no-referrer" : resto.referrerPolicy}
      src={src}
    />
  );
}
