"use client";

import dynamic from "next/dynamic";
import type { IdCapa, RutaMapa } from "./MapaLocalizaciones";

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

export interface ConoSolarMapa {
  id: string;
  azimut: number;
  elevacion: number;
  hora: string;
}

interface MapaLocalizacionesClienteProps {
  solarCone?: ConoSolarMapa | null;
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
  soloCapas,
  etiquetaFicha,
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
      rutaSolicitada={rutaSolicitada}
      herramientasPro={herramientasPro}
      onEnviarAJornada={onEnviarAJornada}
      solarCone={solarCone}
      soloCapas={soloCapas}
      etiquetaFicha={etiquetaFicha}
    />
  );
}