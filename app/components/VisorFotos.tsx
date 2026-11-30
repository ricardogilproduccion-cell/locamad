"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { pieDe, type PiesFoto } from "@/lib/pies-foto";
import { useIdioma } from "./IdiomaContexto";

const UMBRAL_DESLIZAMIENTO = 50;

/** Visor a pantalla completa: flechas, teclado (← → Esc), deslizamiento táctil, contador y pie de foto. */
export default function VisorFotos({
  fotos,
  pies,
  titulo,
  inicio = 0,
  onCerrar,
}: {
  fotos: readonly string[];
  pies?: PiesFoto;
  titulo: string;
  inicio?: number;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const total = fotos.length;
  const [indice, setIndice] = useState(() => Math.min(Math.max(0, inicio), Math.max(0, total - 1)));
  const actual = Math.min(indice, Math.max(0, total - 1));
  const cajaRef = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const toqueRef = useRef<{ x: number; y: number } | null>(null);
  const deslizadoRef = useRef(false);
  const alCerrarRef = useRef(onCerrar);

  useEffect(() => {
    alCerrarRef.current = onCerrar;
  });

  const ir = useCallback((paso: number) => setIndice((previo) => (previo + paso + total) % total), [total]);

  // Teclado en fase de captura y sin propagar: Esc cierra el visor, no la ficha o el formulario que haya debajo.
  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") alCerrarRef.current();
      else if (evento.key === "ArrowLeft") ir(-1);
      else if (evento.key === "ArrowRight") ir(1);
      else if (evento.key === "Tab") {
        // El foco no sale del visor.
        const controles = Array.from(cajaRef.current?.querySelectorAll<HTMLElement>("button") ?? []);
        const posicion = controles.indexOf(document.activeElement as HTMLElement);
        controles[(posicion + (evento.shiftKey ? -1 : 1) + controles.length) % controles.length]?.focus();
      } else return;
      evento.preventDefault();
      evento.stopImmediatePropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [ir]);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();
    return () => {
      document.body.style.overflow = desbordamiento;
      anterior?.focus?.();
    };
  }, []);

  // Precarga de las fotos vecinas para que el paso sea inmediato.
  useEffect(() => {
    if (total < 2) return;
    for (const paso of [1, -1]) {
      const imagen = new window.Image();
      imagen.src = fotos[(actual + paso + total) % total];
    }
  }, [actual, fotos, total]);

  if (total === 0 || typeof document === "undefined") return null;
  const foto = fotos[actual];
  const pie = pieDe(pies, foto);

  const alPulsar = (evento: PointerEvent) => {
    toqueRef.current = { x: evento.clientX, y: evento.clientY };
    deslizadoRef.current = false;
  };
  const alSoltar = (evento: PointerEvent) => {
    const origen = toqueRef.current;
    toqueRef.current = null;
    if (!origen || total < 2) return;
    const dx = evento.clientX - origen.x;
    if (Math.abs(dx) < UMBRAL_DESLIZAMIENTO || Math.abs(dx) < Math.abs(evento.clientY - origen.y)) return;
    deslizadoRef.current = true;
    ir(dx < 0 ? 1 : -1);
  };

  return createPortal(
    <div aria-label={`${t("Fotografías de")} ${titulo}`} aria-modal="true" className="visor-fotos locamad-no-print" onClick={(evento) => evento.stopPropagation()} ref={cajaRef} role="dialog">
      <header className="visor-cabecera">
        <h2>{titulo}</h2>
        <span aria-live="polite" className="visor-contador">
          {actual + 1} / {total}
        </span>
        <button aria-label={t("Cerrar visor")} className="visor-boton" onClick={onCerrar} ref={cerrarRef} type="button">
          <X size={20} />
        </button>
      </header>

      {/* Un toque en el fondo cierra; en la foto, no. */}
      <div
        className="visor-escena"
        onClick={(evento) => {
          if (evento.target === evento.currentTarget && !deslizadoRef.current) onCerrar();
        }}
        onPointerCancel={() => (toqueRef.current = null)}
        onPointerDown={alPulsar}
        onPointerUp={alSoltar}
      >
        <ImagenSegura alt={pie || `${titulo}, ${t("fotografía")} ${actual + 1}`} className="visor-imagen" draggable={false} key={foto} src={foto} />
        {total > 1 && (
          <>
            <button aria-label={t("Fotografía anterior")} className="visor-boton visor-flecha visor-flecha-izquierda" onClick={() => ir(-1)} type="button">
              <ChevronLeft size={24} />
            </button>
            <button aria-label={t("Fotografía siguiente")} className="visor-boton visor-flecha visor-flecha-derecha" onClick={() => ir(1)} type="button">
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>

      <footer className="visor-pie">{pie && <p>{pie}</p>}</footer>
    </div>,
    document.body,
  );
}
