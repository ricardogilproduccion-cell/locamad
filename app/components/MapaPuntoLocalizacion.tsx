"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface CoordenadasPunto {
  latitud: number;
  longitud: number;
}

const iconoPin = () =>
  L.divIcon({
    className: "locamad-marker-icon",
    html: '<span style="position:absolute;left:7px;top:3px;width:19px;height:19px;background:#1769aa;border:2px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 5px #17201b66"></span>',
    iconSize: [32, 38],
    iconAnchor: [16, 36],
  });

export default function MapaPuntoLocalizacion({
  coordenadas,
  onChange,
  className = "h-40 w-full",
}: {
  coordenadas: CoordenadasPunto | null;
  // Si se indica, el pin se puede arrastrar y un clic en el mapa lo recoloca.
  onChange?: (coordenadas: CoordenadasPunto) => void;
  className?: string;
}) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const marcadorRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  // Evita re-centrar el mapa cuando el cambio viene del propio pin.
  const cambioDesdeMapaRef = useRef(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!contenedorRef.current || mapaRef.current) return;

    const mapa = L.map(contenedorRef.current, { scrollWheelZoom: false }).setView([40.4168, -3.7038], 11);
    mapaRef.current = mapa;
    // Mapa base claro y minimalista (CartoDB Positron) para que destaquen pines y capas de rodaje.
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution: "&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors &copy; <a href='https://carto.com/attributions'>CARTO</a>",
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(mapa);

    mapa.on("click", (evento: L.LeafletMouseEvent) => {
      if (!onChangeRef.current) return;
      cambioDesdeMapaRef.current = true;
      onChangeRef.current({ latitud: evento.latlng.lat, longitud: evento.latlng.lng });
    });

    return () => {
      mapa.remove();
      mapaRef.current = null;
      marcadorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;

    mapa.invalidateSize();
    if (!coordenadas) {
      marcadorRef.current?.remove();
      marcadorRef.current = null;
      mapa.setView([40.4168, -3.7038], 11);
      return;
    }

    const punto: L.LatLngExpression = [coordenadas.latitud, coordenadas.longitud];
    if (marcadorRef.current) {
      marcadorRef.current.setLatLng(punto);
    } else {
      const marcador = L.marker(punto, { draggable: Boolean(onChangeRef.current), icon: iconoPin() }).addTo(mapa);
      marcador.on("dragend", () => {
        const posicion = marcador.getLatLng();
        cambioDesdeMapaRef.current = true;
        onChangeRef.current?.({ latitud: posicion.lat, longitud: posicion.lng });
      });
      marcadorRef.current = marcador;
    }

    if (cambioDesdeMapaRef.current) {
      cambioDesdeMapaRef.current = false;
      return;
    }
    mapa.flyTo(punto, 17, { animate: true, duration: 0.6 });
  }, [coordenadas]);

  return (
    <div
      aria-label={onChange ? "Mapa: arrastra el pin o haz clic para ajustar la ubicación" : "Previsualización de la ubicación"}
      className={className}
      ref={contenedorRef}
      role="img"
    />
  );
}
