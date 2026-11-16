'use client';

import { useEffect, useRef, useState } from 'react';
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

type IdCapa = 'zbedep' | 'm30' | 'parques' | 'ruta';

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

export default function MapaLocalizaciones({
  items,
  activeId,
  focusedId,
  focusRequest,
  onSelect,
  onFocus,
  onPinSelect,
  rutaIds = [],
}: {
  rutaIds?: string[];
  items: LocalizacionMapProps[];
  activeId: string | null;
  focusedId: string | null;
  focusRequest: number;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onPinSelect: (id: string) => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const capasRef = useRef<Partial<Record<IdCapa, L.LayerGroup>>>({});
  const [capasActivas, setCapasActivas] = useState<Record<IdCapa, boolean>>({
    zbedep: true,
    m30: false,
    parques: false,
    ruta: true,
  });
  const [panelAbierto, setPanelAbierto] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Centro inicial en Madrid
    const map = L.map(mapContainerRef.current).setView([40.4168, -3.7038], 11);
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
      let figura: L.Path;
      if (zona.tipo === 'circulo' && zona.centro) {
        figura = L.circle(zona.centro, { ...estilo, radius: zona.radioM ?? 300 });
      } else if (zona.tipo === 'linea' && zona.puntos) {
        figura = L.polyline(zona.puntos, { color: '#2e8b57', weight: 12, opacity: 0.45, lineCap: 'round' });
      } else {
        figura = L.polygon(zona.puntos ?? [], estilo);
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
      return item ? [{ orden: indice + 1, posicion: [item.latitud, item.longitud] as L.LatLngTuple }] : [];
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
      const marker = L.marker([loc.latitud, loc.longitud], {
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
      detailsButton.textContent = 'Ver ficha técnica';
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
      marker.on('mouseover', () => onFocus(loc.id));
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
      map.invalidateSize();
      const zoom = activa.id === "gps-posicion-usuario" ? 17 : Math.max(map.getZoom(), 14);
      map.flyTo([activa.latitud, activa.longitud], zoom, {
        animate: true,
        duration: 0.6,
      });
      marcadorActivo.openPopup();
    }
  }, [activeId, focusedId, focusRequest, items, onFocus, onPinSelect, onSelect]);

  return (
    <div className="relative h-full min-h-0 w-full">
      <div
        ref={mapContainerRef}
        className="z-0 h-full min-h-0 w-full rounded-xl border border-slate-200 shadow-inner"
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
            {CAPAS.map((capa) => (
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
