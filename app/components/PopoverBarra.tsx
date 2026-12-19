"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import { useAnchoMinimo } from "./useAnchoMinimo";
import { useIdioma } from "./IdiomaContexto";

/**
 * Botón de la barra contextual que despliega un panel limpio (popover). El panel se pinta fuera del contenedor con
 * posición fija: las cabeceras con scroll no lo recortan. Se cierra con Esc, al pulsar fuera o al desplazar la página.
 * Con `hoja`, en móvil es un panel que sube desde abajo, con sus botones siempre a la vista («Limpiar» y «Ver N resultados»).
 */
export default function PopoverBarra({
  etiqueta,
  etiquetaAccesible,
  resumen,
  icono,
  contador = 0,
  ancho = 360,
  abierto: abiertoControlado,
  onAbiertoChange,
  clase = "",
  hoja,
  children,
}: {
  etiqueta: string;
  /** Nombre completo para lectores de pantalla y para el aviso al pasar el ratón, si el botón solo enseña el valor («Encuadre: 16:9»). */
  etiquetaAccesible?: string;
  /** Valor actual, en pequeño junto a la etiqueta («16:9»). */
  resumen?: string;
  icono?: ReactNode;
  /** Filtros o ajustes activos: se muestra como una insignia numérica. */
  contador?: number;
  ancho?: number;
  abierto?: boolean;
  onAbiertoChange?: (abierto: boolean) => void;
  /** Clases extra del botón (p. ej. para que solo exista en móvil o en escritorio). */
  clase?: string;
  hoja?: { accion: string; alLimpiar?: () => void };
  children: ReactNode;
}) {
  const [interno, setInterno] = useState(false);
  const abierto = abiertoControlado ?? interno;
  const fijar = useCallback(
    (valor: boolean) => {
      setInterno(valor);
      onAbiertoChange?.(valor);
    },
    [onAbiertoChange],
  );
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [posicion, setPosicion] = useState<{ top: number; left: number; maxAlto: number } | null>(null);
  const id = useId();
  const { t } = useIdioma();
  const escritorio = useAnchoMinimo(768);
  const comoHoja = Boolean(hoja) && !escritorio;

  // La posición se mide al abrir (y al cambiar el tamaño de la ventana), junto al botón.
  const medir = useCallback(() => {
    const caja = boton.current?.getBoundingClientRect();
    if (!caja) return;
    const margen = 10;
    const anchoReal = Math.min(ancho, window.innerWidth - margen * 2);
    const left = Math.min(Math.max(margen, caja.left), window.innerWidth - anchoReal - margen);
    const top = caja.bottom + 8;
    setPosicion({ top, left, maxAlto: Math.max(200, window.innerHeight - top - margen) });
  }, [ancho]);

  // Panel del móvil: la página de detrás no se mueve y el foco entra en él y no sale con el tabulador.
  useEffect(() => {
    if (!abierto || !comoHoja) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus({ preventScroll: true });
    const alTabular = (evento: KeyboardEvent) => {
      if (evento.key !== "Tab" || !panel.current) return;
      const campos = [...panel.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select")].filter((campo) => campo.getClientRects().length > 0);
      const destino = evento.shiftKey ? campos[0] : campos[campos.length - 1];
      const fuera = !panel.current.contains(document.activeElement) || document.activeElement === panel.current;
      if (document.activeElement !== destino && !(fuera && evento.shiftKey)) return;
      evento.preventDefault();
      campos[evento.shiftKey ? campos.length - 1 : 0]?.focus();
    };
    document.addEventListener("keydown", alTabular);
    return () => {
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", alTabular);
    };
  }, [abierto, comoHoja]);

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (evento: PointerEvent) => {
      // En el panel del móvil cierra su fondo, al soltar: si se cerrara al tocar, el toque llegaría a la tarjeta de detrás.
      if (comoHoja) return;
      const destino = evento.target as Node;
      if (panel.current?.contains(destino) || boton.current?.contains(destino)) return;
      fijar(false);
    };
    const alTecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      fijar(false);
      boton.current?.focus();
    };
    const alDesplazar = (evento: Event) => {
      if (comoHoja) return;
      if (panel.current && evento.target instanceof Node && panel.current.contains(evento.target)) return;
      fijar(false);
    };
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", alDesplazar, true);
    document.addEventListener("pointerdown", alPulsar);
    document.addEventListener("keydown", alTecla);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", alDesplazar, true);
      document.removeEventListener("pointerdown", alPulsar);
      document.removeEventListener("keydown", alTecla);
    };
  }, [abierto, comoHoja, fijar, medir]);

  return (
    <>
      <button
        aria-controls={abierto ? id : undefined}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        aria-label={etiquetaAccesible}
        className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-all duration-200 ${
          abierto || contador > 0 ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#2B2F2A] hover:border-[#14362B]"
        } ${clase}`}
        onClick={() => {
          medir();
          fijar(!abierto);
        }}
        ref={boton}
        title={etiquetaAccesible}
        type="button"
      >
        {icono}
        {etiqueta}
        {resumen && <span className={`font-mono text-[10px] ${abierto || contador > 0 ? "text-white/75" : "text-[#6B6962]"}`}>{resumen}</span>}
        {contador > 0 && (
          <span className="grid min-w-[1.1rem] place-items-center rounded-full bg-white px-1 text-[10px] font-bold leading-[1.1rem] text-[#14362B]" data-contador-filtros="">{contador}</span>
        )}
        <ChevronDown aria-hidden="true" className={`transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} size={12} />
      </button>
      {abierto &&
        comoHoja &&
        hoja &&
        createPortal(
          <div className="locamad-no-print">
            <div aria-hidden="true" className="hoja-fondo" onClick={() => fijar(false)} />
            <div aria-label={etiquetaAccesible ?? etiqueta} aria-modal="true" className="hoja-movil" id={id} ref={panel} role="dialog" tabIndex={-1}>
              <div className="hoja-cabecera">
                <p className="font-serif text-xl">{etiqueta}</p>
                <button aria-label={t("Cerrar")} className="boton boton-discreto boton-icono" onClick={() => fijar(false)} type="button">
                  <X aria-hidden="true" size={18} />
                </button>
              </div>
              <div className="hoja-cuerpo">{children}</div>
              <div className="hoja-pie">
                <button className="boton boton-secundario" disabled={!hoja.alLimpiar} onClick={hoja.alLimpiar} type="button">
                  {t("Limpiar")}
                </button>
                <button className="boton boton-principal" onClick={() => fijar(false)} type="button">
                  {hoja.accion}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {abierto &&
        !comoHoja &&
        posicion &&
        createPortal(
          <div
            aria-label={etiquetaAccesible ?? etiqueta}
            className="popover-barra locamad-no-print fixed z-[2500] overflow-y-auto overscroll-contain rounded-2xl border border-[#D6D3D1]/70 bg-white p-4 shadow-2xl"
            id={id}
            ref={panel}
            role="dialog"
            style={{ top: posicion.top, left: posicion.left, width: Math.min(ancho, window.innerWidth - 20), maxHeight: posicion.maxAlto }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
