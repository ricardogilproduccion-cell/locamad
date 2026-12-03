"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import { Construction, Image as ImageIcon, Map as MapIcon, Satellite, Tent, Trash2, Truck, Video, Zap } from "lucide-react";
import {
  ATRIBUCION,
  LIENZO,
  MAX_MARCADORES,
  TIPOS_MARCADOR,
  anchoEscalaPorcentaje,
  enlacesGenerador,
  mosaicoTeselas,
  nuevoIdMarcador,
  type FondoPlanta,
  type MarcadorSet,
  type PlantaSet,
  type TipoMarcador,
} from "@/lib/set-plotter";
import { useIdioma } from "./IdiomaContexto";

const ICONO_TIPO: Record<TipoMarcador, typeof Video> = {
  camara: Video,
  generador: Zap,
  camiones: Truck,
  base: Tent,
  corte: Construction,
};

const colorDe = (tipo: TipoMarcador) => TIPOS_MARCADOR.find((t) => t.id === tipo)?.color ?? "#14362B";
const acotar = (valor: number) => Math.min(1, Math.max(0, valor));
// Los colores de los marcadores deben imprimirse tal cual en el dossier.
const FORZAR_COLOR: CSSProperties = { printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as CSSProperties;

interface LienzoProps {
  latitud: number;
  longitud: number;
  fotoPortada: string | null;
  nombre: string;
  fondo: FondoPlanta;
  marcadores: MarcadorSet[];
  seleccionado?: string | null;
  onPointerDown?: (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => void;
  onPointerMove?: (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => void;
  onPointerUp?: (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => void;
  onKeyDown?: (evento: KeyboardEvent<HTMLButtonElement>, marcador: MarcadorSet) => void;
  lienzoRef?: React.RefObject<HTMLDivElement | null>;
}

function Lienzo({ latitud, longitud, fotoPortada, nombre, fondo, marcadores, seleccionado, onPointerDown, onPointerMove, onPointerUp, onKeyDown, lienzoRef }: LienzoProps) {
  const { t } = useIdioma();
  const planta: PlantaSet = { fondo, marcadores };
  const enlaces = enlacesGenerador(planta, latitud);
  const editable = Boolean(onPointerDown);
  const hayEscala = fondo !== "foto";
  const metrosEscala = 20;
  const teselas = fondo === "foto" ? [] : mosaicoTeselas(latitud, longitud, fondo);

  return (
    <div
      className="relative w-full select-none overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-[#EDECE8]"
      ref={lienzoRef}
      style={{ aspectRatio: `${LIENZO.ancho} / ${LIENZO.alto}`, ...FORZAR_COLOR }}
    >
      {fondo === "foto" && fotoPortada ? (
        <Image alt={`${t("Foto de portada")}: ${nombre}`} className="object-cover" fill sizes="(min-width: 1024px) 640px, 100vw" src={fotoPortada} unoptimized />
      ) : (
        teselas.map((tesela) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt=""
            className="pointer-events-none absolute max-w-none"
            draggable={false}
            height={256}
            key={tesela.clave}
            src={tesela.url}
            style={{
              left: `${tesela.izquierda}%`,
              top: `${tesela.arriba}%`,
              width: `${tesela.ancho + 0.25}%`,
              height: `${tesela.alto + 0.4}%`,
            }}
            width={256}
          />
        ))
      )}

      {/* Líneas generador -> set con su distancia */}
      {enlaces.length > 0 && (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100">
          {enlaces.map(({ generador, set }) => (
            <line
              key={generador.id}
              stroke="#C27A2C"
              strokeDasharray="4 3"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              x1={generador.x * 100}
              x2={set.x * 100}
              y1={generador.y * 100}
              y2={set.y * 100}
            />
          ))}
        </svg>
      )}
      {enlaces.map(({ generador, set, metros }) => (
        <span
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C27A2C] px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow"
          key={`d-${generador.id}`}
          style={{ left: `${((generador.x + set.x) / 2) * 100}%`, top: `${((generador.y + set.y) / 2) * 100}%`, ...FORZAR_COLOR }}
        >
          {Math.round(metros)} m
        </span>
      ))}

      {marcadores.map((marcador) => {
        const Icono = ICONO_TIPO[marcador.tipo];
        const etiqueta = t(TIPOS_MARCADOR.find((tipo) => tipo.id === marcador.tipo)?.etiqueta ?? marcador.tipo);
        const activo = seleccionado === marcador.id;
        return (
          <button
            aria-label={etiqueta}
            className={`absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-white shadow-lg ${
              editable ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-default"
            } ${activo ? "ring-4 ring-white/80" : ""}`}
            key={marcador.id}
            onKeyDown={onKeyDown ? (evento) => onKeyDown(evento, marcador) : undefined}
            onPointerDown={onPointerDown ? (evento) => onPointerDown(evento, marcador) : undefined}
            onPointerMove={onPointerMove ? (evento) => onPointerMove(evento, marcador) : undefined}
            onPointerUp={onPointerUp ? (evento) => onPointerUp(evento, marcador) : undefined}
            style={{ left: `${marcador.x * 100}%`, top: `${marcador.y * 100}%`, backgroundColor: colorDe(marcador.tipo), ...FORZAR_COLOR }}
            tabIndex={editable ? 0 : -1}
            title={etiqueta}
            type="button"
          >
            <Icono aria-hidden="true" size={17} />
          </button>
        );
      })}

      {hayEscala && (
        // El ancho de la barra (en % del lienzo) equivale a 20 m reales a esta latitud.
        <div className="pointer-events-none absolute bottom-3 left-3" style={{ width: `${anchoEscalaPorcentaje(metrosEscala, latitud)}%`, ...FORZAR_COLOR }}>
          <span className="block h-1.5 border-x-2 border-b-2 border-[#14362B] bg-white/30" />
          <span className="mt-0.5 inline-block rounded bg-white/85 px-1 font-mono text-[9px] font-bold leading-tight text-[#111111]">{metrosEscala} m</span>
        </div>
      )}
      <span className="pointer-events-none absolute bottom-1 right-1.5 rounded bg-white/80 px-1 text-[8px] text-[#4A4842]">
        {fondo === "foto" ? t("Foto de portada") : ATRIBUCION[fondo]}
      </span>
    </div>
  );
}

interface Props {
  latitud: number;
  longitud: number;
  fotoPortada: string | null;
  nombre: string;
  planta: PlantaSet;
  onCambiar: (planta: PlantaSet) => void;
}

/** Lienzo interactivo: arrastra marcadores técnicos sobre satélite, mapa o foto de portada. */
export default function SetPlotter({ latitud, longitud, fotoPortada, nombre, planta, onCambiar }: Props) {
  const { t } = useIdioma();
  const lienzoRef = useRef<HTMLDivElement | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [arrastre, setArrastre] = useState<{ id: string; x: number; y: number } | null>(null);

  // Sin foto real, el fondo "foto" no existe y se usa el satélite.
  const fondo: FondoPlanta = planta.fondo === "foto" && !fotoPortada ? "satelite" : planta.fondo;
  const marcadores = planta.marcadores.map((m) => (arrastre?.id === m.id ? { ...m, x: arrastre.x, y: arrastre.y } : m));
  const enlaces = enlacesGenerador({ fondo, marcadores }, latitud);

  const actualizar = (cambios: Partial<PlantaSet>) => onCambiar({ ...planta, fondo, ...cambios });

  const añadir = (tipo: TipoMarcador) => {
    if (planta.marcadores.length >= MAX_MARCADORES) return;
    const repetidos = planta.marcadores.filter((m) => m.tipo === tipo).length;
    const orden = TIPOS_MARCADOR.findIndex((item) => item.id === tipo);
    // Se reparten por el lienzo para que no se apilen al añadir varios.
    const x = acotar(0.5 + ((repetidos % 4) - 1.5) * 0.08 + (orden - 2) * 0.12);
    const y = acotar(0.5 + Math.floor(repetidos / 4) * 0.1 + (orden % 2 === 0 ? -0.1 : 0.1));
    const marcador: MarcadorSet = { id: nuevoIdMarcador(), tipo, x, y };
    setSeleccion(marcador.id);
    actualizar({ marcadores: [...planta.marcadores, marcador] });
  };

  const quitar = (id: string) => {
    setSeleccion(null);
    actualizar({ marcadores: planta.marcadores.filter((m) => m.id !== id) });
  };

  const posicionDesdePuntero = (evento: PointerEvent<HTMLButtonElement>) => {
    const caja = lienzoRef.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || caja.height === 0) return null;
    return { x: acotar((evento.clientX - caja.left) / caja.width), y: acotar((evento.clientY - caja.top) / caja.height) };
  };

  const alBajarPuntero = (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => {
    evento.preventDefault();
    evento.currentTarget.setPointerCapture(evento.pointerId);
    setSeleccion(marcador.id);
    setArrastre({ id: marcador.id, x: marcador.x, y: marcador.y });
  };

  const alMoverPuntero = (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => {
    if (arrastre?.id !== marcador.id) return;
    const posicion = posicionDesdePuntero(evento);
    if (posicion) setArrastre({ id: marcador.id, ...posicion });
  };

  // La posición solo se guarda al soltar, para no reescribir localStorage en cada movimiento.
  const alSoltarPuntero = (evento: PointerEvent<HTMLButtonElement>, marcador: MarcadorSet) => {
    if (arrastre?.id !== marcador.id) return;
    if (evento.currentTarget.hasPointerCapture(evento.pointerId)) evento.currentTarget.releasePointerCapture(evento.pointerId);
    const final = posicionDesdePuntero(evento) ?? arrastre;
    setArrastre(null);
    actualizar({ marcadores: planta.marcadores.map((m) => (m.id === marcador.id ? { ...m, x: final.x, y: final.y } : m)) });
  };

  const alPulsarTecla = (evento: KeyboardEvent<HTMLButtonElement>, marcador: MarcadorSet) => {
    if (evento.key === "Delete" || evento.key === "Backspace") {
      evento.preventDefault();
      quitar(marcador.id);
      return;
    }
    const paso = evento.shiftKey ? 0.05 : 0.01;
    const movimiento: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] };
    const delta = movimiento[evento.key];
    if (!delta) return;
    evento.preventDefault();
    actualizar({
      marcadores: planta.marcadores.map((m) => (m.id === marcador.id ? { ...m, x: acotar(m.x + delta[0]), y: acotar(m.y + delta[1]) } : m)),
    });
  };

  const fondos: Array<[FondoPlanta, string, typeof Satellite]> = [
    ["satelite", "Satélite", Satellite],
    ["mapa", "Mapa", MapIcon],
    ["foto", "Foto de portada", ImageIcon],
  ];
  const seleccionado = planta.marcadores.find((m) => m.id === seleccion);

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-label={t("Fondo de la planta")} className="flex rounded-full border border-[#D6D3D1]/70 bg-white p-0.5" role="group">
          {fondos.map(([id, etiqueta, Icono]) => (
            <button
              aria-pressed={fondo === id}
              className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                fondo === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
              }`}
              disabled={id === "foto" && !fotoPortada}
              key={id}
              onClick={() => actualizar({ fondo: id })}
              title={id === "foto" && !fotoPortada ? t("Sube una foto de portada para usarla como fondo") : undefined}
              type="button"
            >
              <Icono size={12} /> {t(etiqueta)}
            </button>
          ))}
        </div>
        <span className="font-mono text-[10px] text-[#6B6962]">
          {planta.marcadores.length}/{MAX_MARCADORES}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label={t("Añadir marcador")}>
        {TIPOS_MARCADOR.map((tipo) => {
          const Icono = ICONO_TIPO[tipo.id];
          return (
            <button
              className="flex h-9 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#2B2F2A] transition-colors hover:border-[#14362B]/50 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={planta.marcadores.length >= MAX_MARCADORES}
              key={tipo.id}
              onClick={() => añadir(tipo.id)}
              type="button"
            >
              <span className="grid size-5 place-items-center rounded-full text-white" style={{ backgroundColor: tipo.color }}>
                <Icono aria-hidden="true" size={11} />
              </span>
              {t(tipo.etiqueta)}
            </button>
          );
        })}
      </div>

      <Lienzo
        fondo={fondo}
        fotoPortada={fotoPortada}
        latitud={latitud}
        lienzoRef={lienzoRef}
        longitud={longitud}
        marcadores={marcadores}
        nombre={nombre}
        onKeyDown={alPulsarTecla}
        onPointerDown={alBajarPuntero}
        onPointerMove={alMoverPuntero}
        onPointerUp={alSoltarPuntero}
        seleccionado={seleccion}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="min-w-0 space-y-0.5 text-[#4A4842]">
          {enlaces.map(({ generador, metros }) => (
            <p className="flex items-center gap-1.5" key={generador.id}>
              <Zap className="text-[#C27A2C]" size={12} />
              <span>
                {t("Grupo electrógeno → Set principal")}: <b className="font-mono">{Math.round(metros)} m</b>
              </span>
            </p>
          ))}
          {fondo === "foto" && <p className="text-[#6B6962]">{t("Sobre una foto no hay escala: usa satélite o mapa para medir distancias.")}</p>}
          {fondo !== "foto" && planta.marcadores.some((m) => m.tipo === "generador") && !planta.marcadores.some((m) => m.tipo === "camara") && (
            <p className="text-[#6B6962]">{t("Coloca el marcador de cámara para medir la distancia del grupo electrógeno.")}</p>
          )}
        </div>
        {seleccionado && (
          <button className="flex h-8 items-center gap-1.5 rounded-full border border-[#EBC2B9] bg-[#FBEDEA] px-3 font-semibold text-[#9A3B2C]" onClick={() => quitar(seleccionado.id)} type="button">
            <Trash2 size={12} /> {t("Quitar marcador")}
          </button>
        )}
      </div>
      <p className="text-[10px] leading-4 text-[#6B6962]">
        {t("Arrastra los marcadores (o usa las flechas del teclado; Supr para quitar). La distancia es en planta, sin holgura de cable. Se guarda en este navegador.")}
      </p>
    </div>
  );
}

/** Versión estática para el dossier imprimible. */
export function SetPlotterImpresion({ latitud, longitud, fotoPortada, nombre, planta }: Omit<Props, "onCambiar">) {
  const { t } = useIdioma();
  const fondo: FondoPlanta = planta.fondo === "foto" && !fotoPortada ? "satelite" : planta.fondo;
  const enlaces = enlacesGenerador({ fondo, marcadores: planta.marcadores }, latitud);
  return (
    <div className="locamad-dossier-plotter" style={{ breakInside: "avoid" }}>
      <Lienzo fondo={fondo} fotoPortada={fotoPortada} latitud={latitud} longitud={longitud} marcadores={planta.marcadores} nombre={nombre} />
      <ul style={{ display: "flex", flexWrap: "wrap", gap: "2mm 5mm", marginTop: "2mm", fontSize: "8pt", listStyle: "none", padding: 0 }}>
        {TIPOS_MARCADOR.filter((tipo) => planta.marcadores.some((m) => m.tipo === tipo.id)).map((tipo) => (
          <li key={tipo.id} style={{ display: "flex", alignItems: "center", gap: "1.5mm" }}>
            <span style={{ width: "3mm", height: "3mm", borderRadius: "50%", backgroundColor: tipo.color, display: "inline-block", ...FORZAR_COLOR }} />
            {t(tipo.etiqueta)} ({planta.marcadores.filter((m) => m.tipo === tipo.id).length})
          </li>
        ))}
        {enlaces.map(({ generador, metros }) => (
          <li key={generador.id} style={{ fontWeight: 700 }}>
            {t("Grupo electrógeno → Set principal")}: {Math.round(metros)} m
          </li>
        ))}
      </ul>
    </div>
  );
}
