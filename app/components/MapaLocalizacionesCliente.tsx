"use client";

import type { PuntoCroquis } from "@/lib/croquis-logistico";
import dynamic from "next/dynamic";
import type { IdCapa, RutaMapa } from "./MapaLocalizaciones";
import type { FiltroTerritorio } from "@/lib/territorio";

interface LocalizacionMapItem {
  id: string;
  nombre: string;
  // Admite también lat/lng (formato Supabase), como número o texto; el mapa descarta las que no sean válidas.
  latitud?: unknown;
  longitud?: unknown;
  lat?: unknown;
  lng?: unknown;
  esZbedepCentro: boolean;
  esZbe: boolean;
  distritoBarrio: string | null;
  tipoEspacio: string;
  fotoPortada?: string | null;
  estadoProyecto?: string | null;
  /** Datos técnicos de la tarjeta flotante. */
  potenciaKw?: number | null;
  luz?: string | null;
  baseProduccion?: boolean;
}

/** Croquis logístico de la localización abierta (INTERNO: solo se pasa a quien gestiona). */
export interface CroquisMapa {
  id: string;
  puntos: readonly PuntoCroquis[];
  editable: boolean;
}

export interface ConoSolarMapa {
  id: string;
  azimut: number;
  elevacion: number;
  hora: string;
  salida?: number;
  puesta?: number;
}

interface MapaLocalizacionesClienteProps {
  solarCone?: ConoSolarMapa | null;
  croquis?: CroquisMapa | null;
  onCroquisMover?: (puntoId: string, latitud: number, longitud: number) => void;
  items: LocalizacionMapItem[];
  activeId: string | null;
  focusedId: string | null;
  focusRequest: number;
  onSelect: (id: string) => void;
  hoverId?: string | null;
  onHover: (id: string | null) => void;
  onPinSelect: (id: string) => void;
  rutaIds?: string[];
  rutasDisponibles?: readonly RutaMapa[];
  rutaSolicitada?: { id: string; n: number } | null;
  herramientasPro?: boolean;
  onEnviarAJornada?: (id: string) => void;
  soloCapas?: readonly IdCapa[];
  etiquetaFicha?: string;
  /** Territorio filtrado y salto rápido entre comunidades (y entre islas de Canarias): solo para el equipo de gestión. */
  territorio?: FiltroTerritorio;
  onTerritorio?: (territorio: FiltroTerritorio) => void;
  /** Panel de capas abierto de inicio (sin indicarlo: abierto en pantallas anchas). */
  capasAbiertas?: boolean;
  /** Tarjeta flotante al pulsar un pin (sin indicarlo: sí). */
  fichaFlotante?: boolean;
}

const MapaLocalizaciones = dynamic(() => import("./MapaLocalizaciones"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[480px] items-center justify-center bg-[#e7e9e3] text-sm text-[#62685f]">
      Cargando mapa de Madrid...
    </div>
  ),
});

export default function MapaLocalizacionesCliente({
  items,
  activeId,
  focusedId,
  focusRequest,
  onSelect,
  hoverId,
  onHover,
  onPinSelect,
  rutaIds,
  rutasDisponibles,
  rutaSolicitada,
  herramientasPro,
  onEnviarAJornada,
  solarCone,
  croquis,
  onCroquisMover,
  soloCapas,
  etiquetaFicha,
  territorio,
  onTerritorio,
  capasAbiertas,
  fichaFlotante,
}: MapaLocalizacionesClienteProps) {
  return (
    <MapaLocalizaciones
      activeId={activeId}
      focusedId={focusedId}
      focusRequest={focusRequest}
      items={items}
      onSelect={onSelect}
      hoverId={hoverId}
      onHover={onHover}
      onPinSelect={onPinSelect}
      rutaIds={rutaIds}
      rutasDisponibles={rutasDisponibles}
      territorio={territorio}
      onTerritorio={onTerritorio}
      capasAbiertas={capasAbiertas}
      fichaFlotante={fichaFlotante}
      rutaSolicitada={rutaSolicitada}
      herramientasPro={herramientasPro}
      onEnviarAJornada={onEnviarAJornada}
      solarCone={solarCone}
      croquis={croquis}
      onCroquisMover={onCroquisMover}
      soloCapas={soloCapas}
      etiquetaFicha={etiquetaFicha}
    />
  );
}