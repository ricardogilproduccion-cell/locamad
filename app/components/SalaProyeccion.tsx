"use client";

// Sala de Proyección / Pase de Reunión: fotografía a pantalla completa y lo imprescindible, sin ningún control de edición.
// Solo recibe DiapositivaSala (lista blanca de lib/sala-proyeccion.ts).

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Star, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { useIdioma } from "./IdiomaContexto";
import { useMisValoraciones, type CanalValoracion } from "./useMisValoraciones";
import { miValoracion } from "@/lib/mis-valoraciones";
import { pieDe } from "@/lib/pies-foto";
import type { DiapositivaSala } from "@/lib/sala-proyeccion";

const ESPERA_CONTROLES_MS = 2800;
const par = (n: number) => String(n).padStart(2, "0");

export default function SalaProyeccion({
  titulo,
  diapositivas,
  inicioId,
  canalDe,
  onCerrar,
}: {
  titulo: string;
  diapositivas: readonly DiapositivaSala[];
  inicioId?: string;
  canalDe: (localizacionId: string) => CanalValoracion;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const mias = useMisValoraciones();
  const [indice, setIndice] = useState(() => Math.max(0, diapositivas.findIndex((d) => d.id === inicioId)));
  const [foto, setFoto] = useState(0);
  const [limpia, setLimpia] = useState(false);
  const [completa, setCompleta] = useState(false);
  const [controles, setControles] = useState(true);
  const raiz = useRef<HTMLDivElement>(null);
  const reloj = useRef(0);
  const toque = useRef<number | null>(null);

  const posicion = Math.min(indice, diapositivas.length - 1);
  const actual = diapositivas[posicion];
  const fotos = actual?.fotos ?? [];
  const fotoActual = Math.min(foto, Math.max(0, fotos.length - 1));

  const mostrarControles = useCallback(() => {
    setControles(true);
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => setControles(false), ESPERA_CONTROLES_MS);
  }, []);

  const avanzar = useCallback(
    (paso: number) => {
      setIndice((previo) => Math.min(diapositivas.length - 1, Math.max(0, Math.min(previo, diapositivas.length - 1) + paso)));
      setFoto(0);
    },
    [diapositivas.length],
  );

  const alternarCompleta = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    raiz.current?.focus();
    reloj.current = window.setTimeout(() => setControles(false), ESPERA_CONTROLES_MS);
    const cambio = () => setCompleta(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", cambio);
    return () => {
      document.removeEventListener("fullscreenchange", cambio);
      document.body.style.overflow = desbordamiento;
      window.clearTimeout(reloj.current);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      anterior?.focus?.();
    };
  }, []);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const clave = evento.key.toLowerCase();
      if (clave === "escape") onCerrar();
      else if (clave === "arrowright" || clave === "pagedown") avanzar(1);
      else if (clave === "arrowleft" || clave === "pageup") avanzar(-1);
      else if (clave === " ") {
        // Un botón al que se ha llegado con el teclado conserva su pulsación con Espacio.
        if ((evento.target as HTMLElement).matches("button:focus-visible")) return;
        avanzar(evento.shiftKey ? -1 : 1);
      } else if (clave === "arrowdown" && fotos.length > 1) setFoto((fotoActual + 1) % fotos.length);
      else if (clave === "arrowup" && fotos.length > 1) setFoto((fotoActual - 1 + fotos.length) % fotos.length);
      else if (clave === "l") setLimpia((previa) => !previa);
      else if (clave === "f") alternarCompleta();
      else if (clave === "tab") {
        // El foco no sale del pase.
        const botones = Array.from(raiz.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);
        const donde = botones.indexOf(document.activeElement as HTMLElement);
        botones[(donde + (evento.shiftKey ? -1 : 1) + botones.length) % botones.length]?.focus();
        mostrarControles();
      } else return;
      evento.preventDefault();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar, avanzar, fotos.length, fotoActual, alternarCompleta, mostrarControles]);

  const alSoltar = (evento: PointerEvent) => {
    const origen = toque.current;
    toque.current = null;
    if (origen !== null && Math.abs(evento.clientX - origen) >= 60) avanzar(evento.clientX < origen ? 1 : -1);
  };

  if (typeof document === "undefined" || !actual) return null;

  const propia = miValoracion(mias, canalDe(actual.id).proyecto, actual.id).valor;
  const { favorita, posible, descartada, reacciones } = actual.valoracion;
  const marcas = (
    [
      [favorita, "Favorita"],
      [posible, "Posible"],
      [descartada, "Descartada"],
    ] as const
  ).filter(([n]) => n > 0);
  const lugar = [actual.distrito, actual.municipio].filter(Boolean).join(" · ");
  const luz = [actual.orientacion ? `${t("Fachada")} ${t(actual.orientacion)}` : null, actual.luz].filter(Boolean).join(" · ");
  const pie = fotos.length > 0 ? pieDe(actual.pies, fotos[fotoActual]) : "";

  return createPortal(
    <div
      aria-label={`${t("Sala de Proyección")} · ${titulo}`}
      aria-modal="true"
      className="sala locamad-no-print"
      data-controles={controles}
      data-sala-proyeccion=""
      onClick={(evento) => evento.stopPropagation()}
      onPointerDown={(evento) => {
        mostrarControles();
        toque.current = evento.pointerType === "mouse" ? null : evento.clientX;
      }}
      onPointerMove={mostrarControles}
      onPointerUp={alSoltar}
      ref={raiz}
      role="dialog"
      tabIndex={-1}
    >
      {fotos.length > 0 ? (
        <ImagenSegura alt={pie || actual.nombre} className="sala-foto" draggable={false} key={fotos[fotoActual]} src={fotos[fotoActual]} />
      ) : (
        <p className="sala-sin-foto">{t("Pendiente de foto")}</p>
      )}

      {!limpia && (
        <>
          <div className="sala-valoracion" data-sala-valoracion="">
            <span className="sala-pildora">{t(actual.estado)}</span>
            {propia === "favorita" && (
              <span className="sala-pildora sala-pildora-oro">
                <Star aria-hidden="true" fill="currentColor" size={12} /> {t("Favorita de la reunión")}
              </span>
            )}
            {marcas.map(([n, etiqueta]) => (
              <span className="sala-pildora" key={etiqueta}>
                {t(etiqueta)} · {n}
              </span>
            ))}
          </div>
          <div className="sala-rotulo" key={actual.id}>
            <p className="sala-categoria">{[actual.categoria, actual.estilo].filter(Boolean).join(" · ")}</p>
            <h2>{actual.nombre}</h2>
            <p className="sala-lugar">{lugar}</p>
            {luz && <p className="sala-luz">{luz}</p>}
            {actual.nota && <p className="sala-nota">{actual.nota}</p>}
            {reacciones.length > 0 && <p className="sala-reacciones">{reacciones.map((r) => t(r)).join(" · ")}</p>}
            {pie && <p className="sala-pie-foto">{pie}</p>}
          </div>
        </>
      )}

      <nav aria-label={t("Controles del pase")} className="sala-mando">
        <button aria-label={t("Localización anterior")} disabled={posicion === 0} onClick={() => avanzar(-1)} type="button">
          <ChevronLeft size={18} />
        </button>
        <span aria-live="polite">
          {par(posicion + 1)} / {par(diapositivas.length)}
        </span>
        <button aria-label={t("Localización siguiente")} disabled={posicion === diapositivas.length - 1} onClick={() => avanzar(1)} type="button">
          <ChevronRight size={18} />
        </button>
        {fotos.length > 1 && (
          <button onClick={() => setFoto((fotoActual + 1) % fotos.length)} type="button">
            {t("Foto")} {fotoActual + 1}/{fotos.length}
          </button>
        )}
        <button aria-pressed={limpia} onClick={() => setLimpia((previa) => !previa)} title="L" type="button">
          {t("Solo foto")}
        </button>
        <button aria-label={t(completa ? "Salir de pantalla completa" : "Pantalla completa")} onClick={alternarCompleta} title="F" type="button">
          {completa ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button aria-label={t("Cerrar el pase")} onClick={onCerrar} title="Esc" type="button">
          <X size={18} />
        </button>
      </nav>
    </div>,
    document.body,
  );
}
