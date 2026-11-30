'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cardinalDeAzimut } from '@/lib/solar';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ANILLO_M30,
  PERIMETRO_ZBEDEP_CENTRO,
  TEXTO_M30,
  TEXTO_PARQUES,
  TEXTO_ZBEDEP,
  ZONAS_VERDES,
} from '@/lib/capas-madrid';

export type IdCapa = 'zbedep' | 'm30' | 'parques' | 'ruta';

const CAPAS: ReadonlyArray<{ id: IdCapa; etiqueta: string; color: string }> = [
  { id: 'zbedep', etiqueta: 'Perímetro ZBEDEP Distrito Centro', color: '#c0392b' },
  { id: 'm30', etiqueta: 'Anillo M-30 / Zona SER Fiscal', color: '#4f46e5' },
  { id: 'parques', etiqueta: 'Parques Históricos y Patrimonio', color: '#2e8b57' },
  { id: 'ruta', etiqueta: 'Ruta de Scouting / Dossier', color: '#1769aa' },
];

interface LocalizacionMapProps {
  id: string;
  nombre: string;
  latitud: number;
  longitud: number;
  esZbedepCentro: boolean;
  esZbe: boolean;
  distritoBarrio?: string | null;
  tipoEspacio: string;
  fotoPortada?: string | null;
  estadoProyecto?: string | null;
}

// Localización tal y como llega al mapa: admite latitud/longitud (app) o lat/lng (formato Supabase),
// como número o como texto, y puede venir incompleta.
type ItemMapaBruto = Omit<LocalizacionMapProps, 'latitud' | 'longitud'> & {
  latitud?: unknown;
  longitud?: unknown;
  lat?: unknown;
  lng?: unknown;
  /** Formato alternativo { coordenadas: { lat, lng } }. */
  coordenadas?: unknown;
};

const CENTRO_MADRID: L.LatLngTuple = [40.4168, -3.7038];
const ZOOM_INICIAL = 12;

// Convierte a número solo valores que lo son de verdad: null, '' o booleanos no valen (Number(null) sería 0).
function aCoordenada(valor: unknown): number {
  if (typeof valor === 'number') return valor;
  if (typeof valor === 'string' && valor.trim() !== '') return Number(valor.replace(',', '.'));
  return Number.NaN;
}

/**
 * Lee las coordenadas de un elemento (latitud/longitud, lat/lng o coordenadas.lat/coordenadas.lng).
 * Devuelve null si no son números finitos, salen de rango o son (0, 0), el valor típico de un dato vacío.
 */
export function leerCoordenadas(elemento: unknown): { lat: number; lng: number } | null {
  if (typeof elemento !== 'object' || elemento === null) return null;
  const bruto = elemento as ItemMapaBruto;
  const anidadas = typeof bruto.coordenadas === 'object' && bruto.coordenadas !== null ? (bruto.coordenadas as { lat?: unknown; lng?: unknown }) : null;
  const lat = aCoordenada(bruto.latitud ?? bruto.lat ?? anidadas?.lat);
  const lng = aCoordenada(bruto.longitud ?? bruto.lng ?? anidadas?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

const tuplaValida = (punto: unknown): punto is L.LatLngTuple =>
  Array.isArray(punto) && Number.isFinite(punto[0]) && Number.isFinite(punto[1]);

/** Normaliza lat/lng a latitud/longitud y descarta lo que no tenga coordenadas finitas y dentro de rango. */
export function normalizarItemsMapa(items: readonly ItemMapaBruto[]): LocalizacionMapProps[] {
  const validos: LocalizacionMapProps[] = [];
  for (const item of items) {
    if (!item) continue;
    const coordenadas = leerCoordenadas(item);
    if (!coordenadas) continue;
    const { lat: _lat, lng: _lng, coordenadas: _coordenadas, ...resto } = item;
    void _lat;
    void _lng;
    void _coordenadas;
    validos.push({ ...resto, latitud: coordenadas.lat, longitud: coordenadas.lng });
  }
  return validos;
}

export default function MapaLocalizaciones({
  items: itemsBrutos,
  activeId,
  focusedId,
  focusRequest,
  onSelect,
  hoverId = null,
  onHover,
  onPinSelect,
  rutaIds = [],
  solarCone = null,
  soloCapas,
  etiquetaFicha = 'Ver ficha técnica',
}: {
  /** Limita el panel a estas capas, todas activas de inicio. */
  soloCapas?: readonly IdCapa[];
  etiquetaFicha?: string;
  rutaIds?: string[];
  /** Cono de luz solar sobre la localización indicada (azimut desde el Norte y elevación en grados). */
  solarCone?: { id: string; azimut: number; elevacion: number; hora: string } | null;
  items: ItemMapaBruto[];
  activeId: string | null;
  focusedId: string | null;
  focusRequest: number;
  onSelect: (id: string) => void;
  /** Localización bajo el cursor (en el listado o en el mapa): solo se resalta, sin mover el zoom. */
  hoverId?: string | null;
  onHover: (id: string | null) => void;
  onPinSelect: (id: string) => void;
}) {
  // Solo se pintan localizaciones con coordenadas válidas: un dato incompleto no debe romper el mapa.
  const items = useMemo(() => normalizarItemsMapa(itemsBrutos), [itemsBrutos]);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const capasRef = useRef<Partial<Record<IdCapa, L.LayerGroup>>>({});
  const conoSolarRef = useRef<L.Polygon | null>(null);
  const [capasActivas, setCapasActivas] = useState<Record<IdCapa, boolean>>(() =>
    soloCapas
      ? { zbedep: soloCapas.includes('zbedep'), m30: soloCapas.includes('m30'), parques: soloCapas.includes('parques'), ruta: soloCapas.includes('ruta') }
      : { zbedep: true, m30: false, parques: false, ruta: true },
  );
  const [panelAbierto, setPanelAbierto] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Centro inicial en Madrid
    // Siempre arranca con un centro y zoom válidos (Madrid), antes de cualquier fitBounds o flyTo.
    const map = L.map(mapContainerRef.current, { center: CENTRO_MADRID, zoom: ZOOM_INICIAL }).setView(CENTRO_MADRID, ZOOM_INICIAL);
    mapInstanceRef.current = map;
    markerLayerRef.current = L.layerGroup().addTo(map);

    // El contenedor puede ocultarse y mostrarse (cambio de vista): Leaflet necesita recalcular su tamaño.
    const observador = new ResizeObserver(() => map.invalidateSize());
    observador.observe(mapContainerRef.current);

    const zbedep = L.layerGroup([
      L.polygon(PERIMETRO_ZBEDEP_CENTRO, {
        color: '#b23a2b',
        weight: 2,
        fillColor: '#d9534f',
        fillOpacity: 0.18,
      }).bindTooltip(TEXTO_ZBEDEP, { sticky: true, className: 'locamad-capa-tooltip' }),
    ]);

    const m30 = L.layerGroup([
      L.polygon(ANILLO_M30, { interactive: false, stroke: false, fillColor: '#6366f1', fillOpacity: 0.04 }),
      L.polygon(ANILLO_M30, { color: '#4f46e5', weight: 3, opacity: 0.7, dashArray: '10 8', fill: false }).bindTooltip(
        TEXTO_M30,
        { sticky: true, className: 'locamad-capa-tooltip' },
      ),
    ]);

    const parques = L.layerGroup();
    ZONAS_VERDES.forEach((zona) => {
      const estilo: L.PathOptions = { color: '#1f7a45', weight: 2, fillColor: '#2e8b57', fillOpacity: 0.3 };
      const puntosValidos = (zona.puntos ?? []).filter(tuplaValida);
      let figura: L.Path;
      if (zona.tipo === 'circulo' && zona.centro) {
        if (!tuplaValida(zona.centro)) return;
        figura = L.circle(zona.centro, { ...estilo, radius: zona.radioM ?? 300 });
      } else if (zona.tipo === 'linea' && zona.puntos) {
        if (puntosValidos.length < 2) return;
        figura = L.polyline(puntosValidos, { color: '#2e8b57', weight: 12, opacity: 0.45, lineCap: 'round' });
      } else {
        if (puntosValidos.length < 3) return;
        figura = L.polygon(puntosValidos, estilo);
      }
      const popup = document.createElement('div');
      popup.style.maxWidth = '220px';
      const titulo = document.createElement('strong');
      titulo.textContent = zona.nombre;
      const texto = document.createElement('p');
      texto.style.cssText = 'margin:4px 0 0;font-size:11px;color:#3f4a3d';
      texto.textContent = TEXTO_PARQUES;
      popup.append(titulo, texto);
      figura.bindPopup(popup).bindTooltip(zona.nombre, { sticky: true, className: 'locamad-capa-tooltip' });
      figura.addTo(parques);
    });

    capasRef.current = { zbedep, m30, parques, ruta: L.layerGroup() };

    // Teselas OSM estándar (sin clave ni marcas de agua) con filtro editorial cálido y desaturado,
    // aplicado solo a la capa base para que pines y capas de rodaje conserven su color.
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'locamad-tiles',
      maxZoom: 19,
    }).addTo(map);

    return () => {
      observador.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      capasRef.current = {};
    };
  }, []);

  // Activar / desactivar capas de rodaje.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    (Object.keys(capasActivas) as IdCapa[]).forEach((id) => {
      const capa = capasRef.current[id];
      if (!capa) return;
      if (capasActivas[id]) {
        if (!map.hasLayer(capa)) capa.addTo(map);
      } else if (map.hasLayer(capa)) {
        map.removeLayer(capa);
      }
    });
  }, [capasActivas]);

  // Ruta de scouting: línea discontinua con el orden exacto de selección y números junto a cada marcador.
  useEffect(() => {
    const capa = capasRef.current.ruta;
    if (!capa) return;
    capa.clearLayers();
    const puntos = rutaIds.flatMap((id, indice) => {
      const item = items.find((candidato) => candidato.id === id);
      const coordenadas = leerCoordenadas(item);
      return coordenadas ? [{ orden: indice + 1, posicion: [coordenadas.lat, coordenadas.lng] as L.LatLngTuple }] : [];
    });
    if (puntos.length < 2) return;
    L.polyline(
      puntos.map((punto) => punto.posicion),
      { color: '#1769aa', weight: 3, opacity: 0.85, dashArray: '9 8', interactive: false },
    ).addTo(capa);
    puntos.forEach(({ orden, posicion }) => {
      L.marker(posicion, {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        icon: L.divIcon({
          className: 'locamad-ruta-numero',
          html: `<span style="display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#1769aa;color:#fff;border:2px solid #fff;font:700 11px Arial,sans-serif;box-shadow:0 1px 4px #0006">${orden}</span>`,
          iconSize: [20, 20],
          iconAnchor: [-2, 44],
        }),
      }).addTo(capa);
    });
  }, [items, rutaIds]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    if (!map || !markerLayer) return;

    markerLayer.clearLayers();
    markersRef.current.clear();

    items.forEach((loc) => {
      const coordenadas = leerCoordenadas(loc);
      if (!coordenadas) return;
      const marker = L.marker([coordenadas.lat, coordenadas.lng], {
        icon: L.divIcon({
          className: 'locamad-marker-icon',
          html: `<span style="position:absolute;left:7px;top:3px;width:19px;height:19px;background:${loc.id === activeId || loc.id === focusedId ? '#C27A2C' : '#14362B'};border:2px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 5px #17201b66"></span>`,
          iconSize: [32, 38],
          iconAnchor: [16, 36],
          popupAnchor: [0, -32],
        }),
      }).addTo(markerLayer);

      const popup = document.createElement('div');
      popup.style.minWidth = '170px';
      if (loc.fotoPortada) {
        const cover = document.createElement('img');
        cover.src = loc.fotoPortada;
        cover.alt = `Foto de portada: ${loc.nombre}`;
        cover.loading = 'lazy';
        cover.style.cssText = 'display:block;width:100%;height:92px;margin-bottom:7px;object-fit:cover;border:1px solid #dfe3db';
        popup.append(cover);
      }
      const title = document.createElement('strong');
      title.textContent = loc.nombre;
      const detail = document.createElement('p');
      detail.style.cssText = 'margin:3px 0 0;font-size:11px;color:#64748b';
      detail.textContent = loc.distritoBarrio || loc.tipoEspacio;
      popup.append(title, detail);
      const detailsButton = document.createElement('button');
      detailsButton.type = 'button';
      detailsButton.textContent = etiquetaFicha;
      detailsButton.style.cssText = 'display:block;margin-top:8px;padding:5px 8px;border:0;background:#14362B;color:white;font-size:11px;font-weight:600;cursor:pointer';
      detailsButton.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelect(loc.id);
      });
      popup.append(detailsButton);

      const zone = loc.esZbedepCentro ? 'ZBEDEP Centro' : loc.esZbe ? 'ZBE Madrid' : '';
      if (zone) {
        const badge = document.createElement('p');
        badge.style.cssText = 'margin:5px 0 0;font-size:10px;font-weight:700;color:#8a5832';
        badge.textContent = zone;
        popup.append(badge);
      }

      if (loc.estadoProyecto) {
        const statusColors: Record<string, string> = {
          EN_VALORACION: '#3d5d84',
          PROPUESTA: '#806b2f',
          PERMISO_SOLICITADO: '#a24e32',
          APROBADA: '#38684a',
          PRESELECCIONADA: '#3d5d84',
          SCOUTING: '#806b2f',
          TRAMITANDO_PERMISO: '#a24e32',
          CONFIRMADA: '#38684a',
          DESCARTADA: '#666a64',
        };
        const statusLabels: Record<string, string> = {
          EN_VALORACION: 'En valoración',
          PROPUESTA: 'Propuesta',
          PERMISO_SOLICITADO: 'Permiso solicitado',
          APROBADA: 'Aprobada',
          PRESELECCIONADA: 'Preseleccionada',
          SCOUTING: 'Scouting',
          TRAMITANDO_PERMISO: 'Tramitando permiso',
          CONFIRMADA: 'Confirmada',
          DESCARTADA: 'Descartada',
        };
        const badge = document.createElement('span');
        badge.style.cssText = `display:inline-block;margin-top:5px;padding:2px 6px;border-radius:3px;background:#eef2f5;color:${statusColors[loc.estadoProyecto] ?? '#596158'};font-size:10px;font-weight:700`;
        badge.textContent = statusLabels[loc.estadoProyecto] ?? loc.estadoProyecto;
        popup.append(badge);
      }

      marker.bindPopup(popup);
      marker.on('click', () => onPinSelect(loc.id));
      marker.on('mouseover', () => onHover(loc.id));
      marker.on('mouseout', () => onHover(null));
      markersRef.current.set(loc.id, marker);
    });

    const itemEnfocado = items.find((item) => item.id === focusedId);
    const itemActivo = items.find((item) => item.id === activeId);

    if (!itemEnfocado && !itemActivo && items.length > 0) {
      map.fitBounds(
        L.latLngBounds(items.map((item) => [item.latitud, item.longitud])),
        { padding: [40, 40], maxZoom: 12 },
      );
    }

    const idEnfocado = itemEnfocado?.id ?? itemActivo?.id;
    const activa = itemEnfocado ?? itemActivo;
    const marcadorActivo = idEnfocado ? markersRef.current.get(idEnfocado) : null;
    if (activa && marcadorActivo) {
      // Guard estricto: sin coordenadas finitas reales (ni (0, 0)) Leaflet no se toca.
      const punto = leerCoordenadas(activa);
      if (!punto) return;
      const latNum = punto.lat;
      const lngNum = punto.lng;
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || (latNum === 0 && lngNum === 0)) return;
      map.invalidateSize();
      // Ni el zoom ni el centro previo del mapa pueden ser NaN: flyTo los usa para interpolar la animación.
      const zoomActual = Number(map.getZoom());
      const zoomSeguro = Number.isFinite(zoomActual) ? zoomActual : 13;
      const zoom = activa.id === "gps-posicion-usuario" ? 17 : Math.max(zoomSeguro, 14);
      try {
        const centro = map.getCenter();
        if (!centro || !Number.isFinite(centro.lat) || !Number.isFinite(centro.lng)) {
          map.setView([latNum, lngNum], zoom, { animate: false });
        } else {
          map.flyTo([latNum, lngNum], zoom, { animate: true, duration: 0.6 });
        }
      } catch {
        map.setView([latNum, lngNum], zoom, { animate: false });
      }
      marcadorActivo.openPopup();
    }
  }, [activeId, etiquetaFicha, focusedId, focusRequest, items, onHover, onPinSelect, onSelect]);

  // Resalte del pin bajo el cursor sin reconstruir los marcadores. Va después del efecto que los crea.
  useEffect(() => {
    const marcador = hoverId ? markersRef.current.get(hoverId) : null;
    if (!marcador) return;
    const elemento = marcador.getElement();
    elemento?.classList.add('locamad-pin-resaltado');
    marcador.setZIndexOffset(2000);
    // Solo se desplaza (con el mismo zoom) si el pin queda fuera de la vista.
    const map = mapInstanceRef.current;
    if (map && map.getSize().x > 0 && !map.getBounds().contains(marcador.getLatLng())) map.panTo(marcador.getLatLng());
    return () => {
      elemento?.classList.remove('locamad-pin-resaltado');
      marcador.setZIndexOffset(0);
    };
  }, [hoverId, activeId, focusedId, focusRequest, items]);

  // Cono solar: sector ámbar con el vértice en el pin y la abertura hacia el azimut del sol.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    conoSolarRef.current?.remove();
    conoSolarRef.current = null;
    if (!solarCone) return;

    const item = items.find((candidato) => candidato.id === solarCone.id);
    const azimut = Number(solarCone.azimut);
    const elevacion = Number(solarCone.elevacion);
    if (!item || !Number.isFinite(item.latitud) || !Number.isFinite(item.longitud) || !Number.isFinite(azimut) || !Number.isFinite(elevacion)) return;
    const { latitud, longitud } = item;

    const dibujar = () => {
      conoSolarRef.current?.remove();
      // Radio constante en pantalla (~110 px), convertido a metros según el zoom actual.
      const metrosPorPixel = (156543.03392 * Math.cos((latitud * Math.PI) / 180)) / 2 ** map.getZoom();
      const radio = 110 * metrosPorPixel;
      const puntos: L.LatLngTuple[] = [[latitud, longitud]];
      for (let paso = -16; paso <= 16; paso += 4) {
        const rumbo = ((azimut + paso) * Math.PI) / 180;
        const lat = latitud + (radio * Math.cos(rumbo)) / 111320;
        const lng = longitud + (radio * Math.sin(rumbo)) / (111320 * Math.cos((latitud * Math.PI) / 180));
        if (Number.isFinite(lat) && Number.isFinite(lng)) puntos.push([lat, lng]);
      }
      if (puntos.length < 3) return;
      const sobreHorizonte = elevacion > 0;
      const cardinal = cardinalDeAzimut(azimut);
      conoSolarRef.current = L.polygon(puntos, {
        interactive: false,
        color: sobreHorizonte ? '#C27A2C' : '#6B7FA8',
        weight: 1.5,
        dashArray: sobreHorizonte ? undefined : '5 5',
        fillColor: sobreHorizonte ? '#F5B83D' : '#8FA3C7',
        fillOpacity: sobreHorizonte ? 0.4 : 0.22,
      })
        .bindTooltip(`☀ ${solarCone.hora} · ${cardinal} ${Math.round(azimut)}° · elev. ${elevacion.toFixed(0)}°${sobreHorizonte ? '' : ' (bajo el horizonte)'}`, { sticky: true })
        .addTo(map);
    };

    dibujar();
    map.on('zoomend', dibujar);
    return () => {
      map.off('zoomend', dibujar);
      conoSolarRef.current?.remove();
      conoSolarRef.current = null;
    };
  }, [solarCone, items]);

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={mapContainerRef}
        className="z-0 h-full min-h-0 w-full rounded-sm border border-stone-300/40"
      />
      <div className="absolute right-3 top-3 z-[1000] w-56 border border-[#dfe2db] bg-white/95 shadow-md backdrop-blur-sm md:right-[5rem]">
        <button
          aria-expanded={panelAbierto}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-[#31382f]"
          onClick={() => setPanelAbierto((abierto) => !abierto)}
          type="button"
        >
          Capas de Rodaje (Madrid)
          <span aria-hidden="true">{panelAbierto ? '▴' : '▾'}</span>
        </button>
        {panelAbierto && (
          <ul className="space-y-0.5 border-t border-[#edf0e9] px-3 py-2">
            {CAPAS.filter((capa) => !soloCapas || soloCapas.includes(capa.id)).map((capa) => (
              <li key={capa.id}>
                <label className="flex cursor-pointer items-center gap-2 py-1 text-[11px] text-[#31382f]">
                  <input
                    checked={capasActivas[capa.id]}
                    className="size-3.5"
                    onChange={() => setCapasActivas((actuales) => ({ ...actuales, [capa.id]: !actuales[capa.id] }))}
                    style={{ accentColor: capa.color }}
                    type="checkbox"
                  />
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: capa.color }} />
                  {capa.etiqueta}
                </label>
              </li>
            ))}
            <li className="pt-1 text-[9px] leading-3 text-[#7b8179]">Trazados aproximados; no sustituyen a la cartografía oficial.</li>
          </ul>
        )}
      </div>
    </div>
  );
}
