"use client";

import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import ImagenSegura from "./ImagenSegura";
import * as SunCalc from "suncalc";
import { Aperture, BookOpen, Check, Columns2, Columns3, Film, Map as MapIcon, Sun, CalendarClock, SquareKanban } from "lucide-react";
import PopoverBarra from "./PopoverBarra";
import { useIdioma } from "./IdiomaContexto";
import type { VistaPantalla } from "./useVistaPantalla";
import { ajustesModificados, etiquetaEncuadre, marcoDeFormato, type EncuadreMesa } from "@/lib/encuadre";

// =====================================================================================
// Ajustes de la Mesa de Luz (se comparten con el comparador, en ComparadorCaraACara.tsx)
// =====================================================================================

export type { EncuadreMesa };
export type LuzMesa = "natural" | "golden" | "bn";

export interface AjustesMesa {
  /** Formato cinematográfico: dibuja marcas de encuadre (letterbox / frame lines) sobre las fotos. */
  encuadre: EncuadreMesa;
  /** Guías de tercios superpuestas a la fotografía (independientes del formato). */
  tercios: boolean;
  luz: LuzMesa;
  /** Cinta de contacto: el ratón recorre las fotos de la galería como una tira de negativo. */
  cinta: boolean;
}

export const AJUSTES_MESA_INICIALES: AjustesMesa = { encuadre: "16:9", tercios: false, luz: "natural", cinta: true };

const FILTRO_LUZ: Record<LuzMesa, string | undefined> = {
  natural: undefined,
  golden: "sepia(0.3) saturate(1.3) brightness(1.04) hue-rotate(-8deg)",
  bn: "grayscale(1) contrast(1.25)",
};

const formatoHoraMadrid = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" });

/** Hora dorada de la tarde (y ocaso) de hoy para unas coordenadas. */
export function horaDoradaTarde(latitud: number, longitud: number) {
  const t = SunCalc.getTimes(new Date(), latitud, longitud);
  const hora = (fecha: Date | null) => (!fecha || Number.isNaN(fecha.getTime()) ? "—" : formatoHoraMadrid.format(fecha));
  return { inicio: hora(t.goldenHour), ocaso: hora(t.sunset) };
}

// =====================================================================================
// Selector de vista (junto al contador de localizaciones)
// =====================================================================================

const OPCIONES_VISTA: ReadonlyArray<{ id: VistaPantalla | "lookbook"; etiqueta: string; corta: string; icono: typeof Film }> = [
  { id: "dividida", etiqueta: "Split (Mapa + Lista)", corta: "Split", icono: Columns2 },
  { id: "tablero", etiqueta: "Tablero (por estado de producción)", corta: "Tablero", icono: SquareKanban },
  { id: "galeria", etiqueta: "Mesa de Luz (Grid 16:9)", corta: "Mesa de Luz", icono: Film },
  { id: "comparador", etiqueta: "Comparador (Cara a Cara)", corta: "Comparador", icono: Columns3 },
  { id: "jornada", etiqueta: "Hoja de Jornada (Franjas horarias)", corta: "Jornada", icono: CalendarClock },
  { id: "mapa", etiqueta: "Mapa Pro (mesa de operaciones de Madrid)", corta: "Mapa Pro", icono: MapIcon },
  { id: "lookbook", etiqueta: "Sala de Proyección (Lookbook)", corta: "Sala de Proyección", icono: BookOpen },
];

export function SelectorVista({
  vista,
  onChange,
  className = "",
  ocultas = [],
}: {
  vista: VistaPantalla;
  /** "lookbook" no es una vista guardada: abre la presentación. */
  onChange: (vista: VistaPantalla | "lookbook") => void;
  className?: string;
  /** Vistas que no se ofrecen (p. ej. el tablero en la vista de cliente). */
  ocultas?: readonly (VistaPantalla | "lookbook")[];
}) {
  const { t, idioma } = useIdioma();
  const contenedor = useRef<HTMLDivElement>(null);
  const indicador = useRef<HTMLSpanElement>(null);
  const clave = ocultas.join(",");

  // El fondo verde se desliza hasta la vista activa (solo se tocan estilos del DOM: no hay estado ni renders extra).
  useLayoutEffect(() => {
    const caja = contenedor.current;
    const pastilla = indicador.current;
    if (!caja || !pastilla) return;
    const ajustar = () => {
      const activo = caja.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!activo) {
        pastilla.style.opacity = "0";
        return;
      }
      pastilla.style.opacity = "1";
      pastilla.style.width = `${activo.offsetWidth}px`;
      pastilla.style.transform = `translateX(${activo.offsetLeft}px)`;
    };
    ajustar();
    // La etiqueta de la vista activa aparece con una transición: se sigue el tamaño hasta que se asienta.
    const observador = new ResizeObserver(ajustar);
    caja.querySelectorAll("button").forEach((boton) => observador.observe(boton));
    return () => observador.disconnect();
  }, [vista, clave, idioma]);

  // Teclado: flechas e Inicio/Fin recorren las vistas (Intro o Espacio activan la enfocada, como cualquier botón).
  const recorrerConTeclado = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(evento.key)) return;
    const botones = Array.from(contenedor.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    if (botones.length === 0) return;
    const actual = botones.indexOf(document.activeElement as HTMLButtonElement);
    const siguiente =
      evento.key === "Home" ? 0 : evento.key === "End" ? botones.length - 1 : (Math.max(0, actual) + (evento.key === "ArrowLeft" || evento.key === "ArrowUp" ? botones.length - 1 : 1)) % botones.length;
    evento.preventDefault();
    botones[siguiente]?.focus();
  };

  return (
    <div aria-label={t("Vista")} className={`selector-vista items-center rounded-full border border-[#D6D3D1]/70 bg-white/90 p-1 backdrop-blur-md ${className}`} onKeyDown={recorrerConTeclado} ref={contenedor} role="group">
      <span aria-hidden="true" className="selector-vista-fondo" ref={indicador} />
      {OPCIONES_VISTA.filter(({ id }) => !ocultas.includes(id)).map(({ id, etiqueta, corta, icono: Icono }) => (
        <button
          aria-pressed={vista === id}
          aria-label={t(corta)}
          className={`selector-vista-opcion relative z-10 flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-[color,background-color,transform] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14362B] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:px-3.5 ${
            vista === id ? "text-white" : "text-[#4f4c46] hover:bg-[#14362B]/[0.07] hover:text-[#14362B]"
          }`}
          data-vista={id}
          key={id}
          onClick={() => onChange(id)}
          title={t(etiqueta)}
          type="button"
        >
          <Icono aria-hidden="true" size={14} />
          <span className={`selector-vista-texto ${vista === id ? "selector-vista-texto-activo" : "hidden min-[1600px]:inline"}`}>{t(corta)}</span>
        </button>
      ))}
    </div>
  );
}

// =====================================================================================
// Barra de controles de cámara y luz
// =====================================================================================

function ListaOpciones<T extends string>({ etiqueta, valor, opciones, onChange }: { etiqueta: string; valor: T; opciones: ReadonlyArray<readonly [T, string, string]>; onChange: (valor: T) => void }) {
  const { t } = useIdioma();
  return (
    <div aria-label={t(etiqueta)} role="radiogroup">
      <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t(etiqueta)}</p>
      <ul className="space-y-1">
        {opciones.map(([id, texto, detalle]) => (
          <li key={id}>
            <button
              aria-checked={valor === id}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors duration-200 ${
                valor === id ? "border-[#14362B] bg-[#14362B]/[0.06]" : "border-transparent hover:bg-[#F4F1EA]"
              }`}
              onClick={() => onChange(id)}
              role="radio"
              type="button"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-[#111111]">{t(texto)}</span>
                <span className="block text-[11px] leading-4 text-[#6B6962]">{t(detalle)}</span>
              </span>
              {valor === id && <Check aria-hidden="true" className="shrink-0 text-[#14362B]" size={15} />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const NOMBRE_LUZ: Record<LuzMesa, string> = { natural: "Natural", golden: "Golden Hour", bn: "B&N" };

/** Encuadre / Óptica y Luz de la Mesa de Luz: dos botones de la barra contextual que despliegan sus opciones. */
export function BarraControlesMesa({ ajustes, onChange }: { ajustes: AjustesMesa; onChange: (ajustes: AjustesMesa) => void }) {
  const { t } = useIdioma();
  return (
    <>
      <PopoverBarra
        ancho={340}
        contador={ajustesModificados(ajustes)}
        etiqueta={t("Encuadre / Óptica")}
        icono={<Aperture aria-hidden="true" size={13} />}
        resumen={etiquetaEncuadre(ajustes.encuadre)}
      >
        <ListaOpciones
          etiqueta="Encuadre"
          onChange={(encuadre) => onChange({ ...ajustes, encuadre })}
          opciones={[
            ["16:9", "16:9 (TV / Streaming)", "Panorámica estándar de televisión y plataformas"],
            ["2.39", "2.39:1 Scope", "Cine anamórfico: barras superior e inferior"],
            ["1.85", "1.85:1 Flat", "Cine estándar: ligeras barras superior e inferior"],
            ["4:3", "4:3 Clásico", "Formato académico y cámara de fotos: barras laterales"],
          ]}
          valor={ajustes.encuadre}
        />
        <button
          aria-checked={ajustes.tercios}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border-t border-[#E7E5E0] px-3 pt-3 text-left text-xs font-semibold text-[#111111]"
          onClick={() => onChange({ ...ajustes, tercios: !ajustes.tercios })}
          role="switch"
          type="button"
        >
          <span>
            {t("Guías de tercios")}
            <span className="block text-[11px] font-normal leading-4 text-[#6B6962]">{t("Rejilla de composición sobre la fotografía")}</span>
          </span>
          <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${ajustes.tercios ? "bg-[#14362B]" : "bg-[#CFD5CB]"}`}>
            <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${ajustes.tercios ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
        <button
          aria-checked={ajustes.cinta}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border-t border-[#E7E5E0] px-3 pt-3 text-left text-xs font-semibold text-[#111111]"
          onClick={() => onChange({ ...ajustes, cinta: !ajustes.cinta })}
          role="switch"
          type="button"
        >
          <span>
            {t("Cinta de contacto")}
            <span className="block text-[11px] font-normal leading-4 text-[#6B6962]">{t("El ratón recorre las fotos de cada localización")}</span>
          </span>
          <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${ajustes.cinta ? "bg-[#14362B]" : "bg-[#CFD5CB]"}`}>
            <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${ajustes.cinta ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
      </PopoverBarra>
      <PopoverBarra ancho={320} contador={ajustes.luz !== "natural" ? 1 : 0} etiqueta={t("Luz")} icono={<Sun aria-hidden="true" size={13} />} resumen={NOMBRE_LUZ[ajustes.luz]}>
        <ListaOpciones
          etiqueta="Luz"
          onChange={(luz) => onChange({ ...ajustes, luz })}
          opciones={[
            ["natural", "Luz Natural", "Las fotografías tal y como se tomaron"],
            ["golden", "Golden Hour", "Calidez de la hora dorada de la tarde"],
            ["bn", "B&N Contraste", "Blanco y negro para juzgar volúmenes y texturas"],
          ]}
          valor={ajustes.luz}
        />
      </PopoverBarra>
    </>
  );
}

// =====================================================================================
// Marcas de encuadre: letterbox sutil, líneas del recuadro, esquinas y guías de tercios
// =====================================================================================

/** Se superpone a una caja 16:9 (la fotografía o la tarjeta): oscurece lo que queda fuera del formato y dibuja el recuadro. */
export function MarcasEncuadre({ encuadre, tercios, etiqueta = true }: { encuadre: EncuadreMesa; tercios: boolean; etiqueta?: boolean }) {
  const marco = marcoDeFormato(encuadre);
  const recuadro = { left: `${marco.izquierda}%`, top: `${marco.arriba}%`, width: `${marco.ancho}%`, height: `${marco.alto}%` };
  const sombra = "absolute bg-black/45";
  return (
    <div aria-hidden="true" className="marcas-encuadre pointer-events-none absolute inset-0 text-white/85" data-encuadre={encuadre}>
      {marco.conBandas && marco.orientacion === "letterbox" && (
        <>
          <span className={`${sombra} inset-x-0 top-0`} style={{ height: `${marco.arriba}%` }} />
          <span className={`${sombra} inset-x-0 bottom-0`} style={{ height: `${marco.arriba}%` }} />
        </>
      )}
      {marco.conBandas && marco.orientacion === "pillarbox" && (
        <>
          <span className={`${sombra} inset-y-0 left-0`} style={{ width: `${marco.izquierda}%` }} />
          <span className={`${sombra} inset-y-0 right-0`} style={{ width: `${marco.izquierda}%` }} />
        </>
      )}
      <div className="absolute" style={recuadro}>
        {marco.conBandas && <span className="absolute inset-0 border border-white/45" />}
        {/* Esquinas del visor */}
        <span className="absolute left-1.5 top-1.5 size-3 border-l-[1.5px] border-t-[1.5px] border-current" />
        <span className="absolute right-1.5 top-1.5 size-3 border-r-[1.5px] border-t-[1.5px] border-current" />
        <span className="absolute bottom-1.5 left-1.5 size-3 border-b-[1.5px] border-l-[1.5px] border-current" />
        <span className="absolute bottom-1.5 right-1.5 size-3 border-b-[1.5px] border-r-[1.5px] border-current" />
        {tercios && (
          <>
            <span className="absolute inset-y-0 left-1/3 w-px bg-current opacity-70" />
            <span className="absolute inset-y-0 left-2/3 w-px bg-current opacity-70" />
            <span className="absolute inset-x-0 top-1/3 h-px bg-current opacity-70" />
            <span className="absolute inset-x-0 top-2/3 h-px bg-current opacity-70" />
            <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-current" />
            <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-current" />
          </>
        )}
        {etiqueta && marco.conBandas && (
          <span className="meta-tecnica absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm bg-black/55 px-1.5 py-px text-[9px] font-semibold leading-4 tracking-[0.14em] text-white/90">
            {etiquetaEncuadre(encuadre)}
          </span>
        )}
      </div>
    </div>
  );
}

// =====================================================================================
// Foto cinematográfica: encuadre, simulador de luz y cinta de contacto
// =====================================================================================

interface PropsFoto {
  fotos: string[];
  nombre: string;
  ajustes: AjustesMesa;
  latitud: number;
  longitud: number;
  /** Se muestra cuando no hay fotos (portada arquitectónica). */
  relleno: ReactNode;
  /** Superposiciones adicionales (por ejemplo, el botón "Añadir foto"). */
  children?: ReactNode;
  /** Si se indica, un clic en la fotografía la abre en el visor. */
  onAmpliar?: (indice: number) => void;
  /** Cinta técnica (claqueta y LED de estado) sobre la parte baja de la fotografía. */
  cinta?: ReactNode;
}

export function FotoCinematografica({ fotos, nombre, ajustes, latitud, longitud, relleno, children, onAmpliar, cinta }: PropsFoto) {
  const { t } = useIdioma();
  const [indice, setIndice] = useState(0);
  const total = fotos.length;
  const actual = Math.min(indice, Math.max(0, total - 1));
  const golden = useMemo(() => (ajustes.luz === "golden" ? horaDoradaTarde(latitud, longitud) : null), [ajustes.luz, latitud, longitud]);

  const alMover = (evento: PointerEvent<HTMLDivElement>) => {
    if (!ajustes.cinta || total < 2) return;
    const caja = evento.currentTarget.getBoundingClientRect();
    if (caja.width === 0) return;
    const x = Math.min(0.9999, Math.max(0, (evento.clientX - caja.left) / caja.width));
    setIndice(Math.floor(x * total));
  };

  // Con la cinta apagada solo se carga la primera foto; con ella, todas (apiladas para fundir suavemente).
  const visibles = ajustes.cinta ? fotos : fotos.slice(0, 1);

  return (
    <div>
      <div
        className={`foto-cine-caja relative aspect-video overflow-hidden rounded-xl bg-black ${onAmpliar && total > 0 ? "cursor-zoom-in" : ""}`}
        onClick={(evento) => {
          // Los botones superpuestos conservan su función.
          if (!onAmpliar || total === 0 || (evento.target as HTMLElement).closest("button, a")) return;
          evento.stopPropagation();
          onAmpliar(actual);
        }}
        onPointerLeave={() => setIndice(0)}
        onPointerMove={alMover}
      >
        <div className="absolute inset-0">
          <div className="absolute inset-0 transition-[filter] duration-300" style={{ filter: FILTRO_LUZ[ajustes.luz] }}>
            {total === 0 ? (
              relleno
            ) : (
              visibles.map((foto, i) => (
                <ImagenSegura
                  alt={i === actual ? nombre : ""}
                  className="absolute inset-0 size-full object-cover transition-opacity duration-150"
                  draggable={false}
                  key={foto}
                  loading="lazy"
                  src={foto}
                  style={{ opacity: i === actual || (!ajustes.cinta && i === 0) ? 1 : 0 }}
                />
              ))
            )}
          </div>
          {ajustes.luz === "golden" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: "linear-gradient(180deg, rgba(255,180,80,0.10) 0%, rgba(224,120,40,0.34) 100%)", mixBlendMode: "soft-light" }}
            />
          )}
        </div>

        <MarcasEncuadre encuadre={ajustes.encuadre} tercios={ajustes.tercios} />
        {cinta}

        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/30 to-transparent" />
        {golden && (
          <span className="pointer-events-none absolute bottom-9 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FFD08A] backdrop-blur-sm">
            <Sun aria-hidden="true" size={11} /> {t("Golden Hour")} {golden.inicio}–{golden.ocaso}
          </span>
        )}
        {children}
      </div>

      {ajustes.cinta && (
        <div aria-live="off" className="mt-1.5 flex items-center gap-2">
          <span className="font-mono text-[10px] font-semibold text-[#6B6962]">
            {String(total === 0 ? 0 : actual + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
          <span aria-hidden="true" className="flex flex-1 gap-0.5">
            {Array.from({ length: Math.max(total, 1) }, (_, i) => (
              <span className={`h-1 flex-1 rounded-sm transition-colors duration-150 ${total > 0 && i === actual ? "bg-[#14362B]" : "bg-[#E1DED6]"}`} key={i} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
