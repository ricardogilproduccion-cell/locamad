"use client";

import { useEffect, useRef, useState } from "react";
import { Link2, LoaderCircle } from "lucide-react";
import { MAX_FOTOS_LOCALIZACION, extraerUrl, verificarUrlImagen } from "@/lib/fotos-url";

/**
 * Pegar con Ctrl+V: una imagen del portapapeles (archivo) o una URL de imagen.
 * Las imágenes se capturan siempre; las URLs solo si no se está escribiendo en un campo de texto.
 */
export function usePegarImagen(activo: boolean, alPegar: { onUrl: (url: string) => void; onArchivo: (archivo: File) => void }) {
  const manejadores = useRef(alPegar);
  useEffect(() => {
    manejadores.current = alPegar;
  });
  useEffect(() => {
    if (!activo) return;
    const alPegarEvento = (event: ClipboardEvent) => {
      const datos = event.clipboardData;
      if (!datos) return;
      const archivo = Array.from(datos.files).find((candidato) => candidato.type.startsWith("image/"));
      if (archivo) {
        event.preventDefault();
        manejadores.current.onArchivo(archivo);
        return;
      }
      const destino = event.target as HTMLElement | null;
      if (destino?.closest("input, textarea, select, [contenteditable='true']")) return;
      const url = extraerUrl(datos.getData("text/plain"));
      if (url) {
        event.preventDefault();
        manejadores.current.onUrl(url);
      }
    };
    document.addEventListener("paste", alPegarEvento);
    return () => document.removeEventListener("paste", alPegarEvento);
  }, [activo]);
}

/** Barra compacta "Añadir desde internet (URL)": valida la URL y comprueba que la imagen carga antes de añadirla. */
export default function FotosDesdeInternet({
  fotosActuales,
  onAñadir,
  deshabilitado = false,
}: {
  fotosActuales: number;
  onAñadir: (url: string, sincronizable: boolean) => void;
  deshabilitado?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [comprobando, setComprobando] = useState(false);
  const [error, setError] = useState("");
  const llena = fotosActuales >= MAX_FOTOS_LOCALIZACION;

  const añadir = async () => {
    if (llena) {
      setError(`Máximo ${MAX_FOTOS_LOCALIZACION} fotografías por localización.`);
      return;
    }
    setError("");
    setComprobando(true);
    const resultado = await verificarUrlImagen(texto);
    setComprobando(false);
    if (!resultado.ok) {
      setError(resultado.mensaje);
      return;
    }
    onAñadir(resultado.url, resultado.sincronizable);
    setTexto("");
  };

  return (
    <div className="locamad-no-print">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#71806f]">
        <Link2 size={12} /> Añadir desde internet (URL)
      </p>
      <div className="mt-1.5 flex gap-1.5">
        <input
          aria-label="URL de una imagen"
          className="h-9 min-w-0 flex-1 border border-[#dfe3db] bg-white px-3 text-xs text-[#111111] outline-none focus:border-[#718a72] disabled:opacity-50"
          disabled={deshabilitado || llena || comprobando}
          onChange={(event) => setTexto(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void añadir();
            }
          }}
          placeholder="Pega aquí la URL de una imagen (https://...)"
          type="url"
          value={texto}
        />
        <button
          className="flex h-9 shrink-0 items-center gap-1.5 bg-[#14362B] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F] disabled:opacity-50"
          disabled={deshabilitado || llena || comprobando || !texto.trim()}
          onClick={() => void añadir()}
          type="button"
        >
          {comprobando ? <LoaderCircle className="animate-spin" size={13} /> : null} + Añadir URL
        </button>
      </div>
      <p className="mt-1 text-[10px] text-[#858b82]">
        {llena ? `Has llegado al máximo de ${MAX_FOTOS_LOCALIZACION} fotos.` : "También puedes pegar una imagen o una URL con Ctrl + V."}
      </p>
      {error && <p className="mt-1 text-xs text-[#9b422d]" role="alert">{error}</p>}
    </div>
  );
}
