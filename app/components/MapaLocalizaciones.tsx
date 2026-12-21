'use client';

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cardinalDeAzimut } from '@/lib/solar';
import { rumbo16 } from '@/lib/estudio-solar';
import { TIPOS_PUNTO_CROQUIS, colorTipo, lineaPunto, type PuntoCroquis } from '@/lib/croquis-logistico';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, ChevronDown, Layers, MapPin, Navigation, Route as RutaIcono, Table2 } from 'lucide-react';
import {
  ANILLO_M30,
  PERIMETRO_ZBEDEP_CENTRO,
  TEXTO_M30,
  TEXTO_PARQUES,
  TEXTO_ZBEDEP,
  ZONAS_VERDES,
} from '@/lib/capas-madrid';
import { RADIOS_KM, PERIMETRO_ZBEDEP_ELIPTICA, dentroDelRadio, enPlazaEliptica, etiquetaTramo, formatoDuracion, puntoAlNorte, tramosDeRuta, type RadioKm } from '@/lib/geo-mapa';
import { formatearKm } from '@/lib/direccion';
import FichaFlotanteMapa from './FichaFlotanteMapa';
import MatrizDistancias from './MatrizDistancias';
import type { PuntoMatriz } from '@/lib/matriz-distancias';
import { useIdioma } from './IdiomaContexto';
import { COMUNIDADES_TERRITORIO, SALTOS_CANARIAS, SIN_FILTRO_TERRITORIO, comunidadPorId, encuadreDeFiltro, unidadPorId, type FiltroTerritorio } from '@/lib/territorio';

export type IdCapa = 'zbedep' | 'eliptica' | 'm30' | 'parques' | 'ruta';

const COLOR_ZBEDEP = '#b23a2b';
const COLOR_ELIPTICA = '#C27A2C';
const COLOR_RUTA = '#1B3B2B';

const CAPAS: ReadonlyArray<{ id: IdCapa; etiqueta: string; color: string; grupo: 'zonas' | 'referencias' }> = [
  { id: 'zbedep', etiqueta: 'ZBEDEP Distrito Centro', color: COLOR_ZBEDEP, grupo: 'zonas' },
  { id: 'eliptica', etiqueta: 'ZBEDEP Plaza Elíptica', color: COLOR_ELIPTICA, grupo: 'zonas' },
  { id: 'm30', etiqueta: 'Anillo M-30 / Zona SER', color: '#4f46e5', grupo: 'referencias' },
  { id: 'parques', etiqueta: 'Parques y patrimonio', color: '#2e8b57', grupo: 'referencias' },
];

const TEXTO_ELIPTICA =
  'ZBEDEP Plaza Elíptica: requiere gestionar el permiso de acceso (matrículas de los vehículos de rodaje) antes de entrar.';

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
  /** Datos técnicos de la tarjeta flotante (opcionales; la vista de cliente no los envía). */
  potenciaKw?: number | null;
  luz?: string | null;
  baseProduccion?: boolean;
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

export interface RutaMapa {
  id: string;
  etiqueta: string;
  ids: string[];
  /** Puntos de la ruta con sus coordenadas (jornadas): así no dependen de los filtros del catálogo. */
  puntos?: ReadonlyArray<{ id: string; latitud: number; longitud: number }>;
  /** Base de producción: origen y regreso de la ruta (solo equipo de gestión). */
  base?: { nombre: string; latitud: number; longitud: number };
}

const CENTRO_MADRID: L.LatLngTuple = [40.4168, -3.7038];
const ZOOM_INICIAL = 12;
const ID_GPS = 'gps-posicion-usuario';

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

const COLORES_ESTADO: Record<string, { etiqueta: string; color: string }> = {
  EN_VALORACION: { etiqueta: 'En valoración', color: 'ficha-mapa-estado-azul' },
  PROPUESTA: { etiqueta: 'Propuesta', color: 'ficha-mapa-estado-ambar' },
  PERMISO_SOLICITADO: { etiqueta: 'Permiso solicitado', color: 'ficha-mapa-estado-rojo' },
  APROBADA: { etiqueta: 'Aprobada', color: 'ficha-mapa-estado-verde' },
  PRESELECCIONADA: { etiqueta: 'Preseleccionada', color: 'ficha-mapa-estado-azul' },
  SCOUTING: { etiqueta: 'Scouting', color: 'ficha-mapa-estado-ambar' },
  TRAMITANDO_PERMISO: { etiqueta: 'Tramitando permiso', color: 'ficha-mapa-estado-rojo' },
  CONFIRMADA: { etiqueta: 'Confirmada', color: 'ficha-mapa-estado-verde' },
  DESCARTADA: { etiqueta: 'Descartada', color: 'ficha-mapa-estado-gris' },
};

const zonaDe = (item: LocalizacionMapProps): string | null => {
  if (item.esZbedepCentro) return 'ZBEDEP Distrito Centro';
  return item.id !== ID_GPS && enPlazaEliptica({ latitud: item.latitud, longitud: item.longitud }) ? 'ZBEDEP Plaza Elíptica' : null;
};

type OrigenRadio = 'activa' | 'punto' | `base:${string}`;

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
  rutasDisponibles,
  rutaSolicitada = null,
  solarCone = null,
  croquis = null,
  onCroquisMover,
  soloCapas,
  herramientasPro = false,
  onEnviarAJornada,
  etiquetaFicha = 'Ver ficha técnica',
  territorio,
  onTerritorio,
  capasAbiertas,
  fichaFlotante = true,
}: {
  /** Panel de capas abierto de inicio; sin indicarlo, abierto en pantallas anchas. */
  capasAbiertas?: boolean;
  /** Tarjeta flotante al pulsar un pin o elegir una localización. Si quien usa el mapa enseña ya su propia vista previa,
   *  la apaga: nunca salen dos a la vez. */
  fichaFlotante?: boolean;
  /** Territorio filtrado: al cambiar, el mapa se encuadra en su provincia, isla o comunidad. */
  territorio?: FiltroTerritorio;
  /** Salto rápido entre comunidades y entre islas de Canarias (solo equipo de gestión). */
  onTerritorio?: (territorio: FiltroTerritorio) => void;
  /** Limita el panel a estas capas, todas activas de inicio. */
  soloCapas?: readonly IdCapa[];
  /** Radios desde la base y tiempos de traslado: solo para quien gestiona (nunca en la vista de cliente). */
  herramientasPro?: boolean;
  /** Envía una localización a una hoja de jornada (solo para quien gestiona). */
  onEnviarAJornada?: (id: string) => void;
  etiquetaFicha?: string;
  rutaIds?: string[];
  /** Rutas entre las que elegir (selección, jornadas del proyecto…); sin ellas se usa `rutaIds`. */
  rutasDisponibles?: readonly RutaMapa[];
  /** Pide mostrar una ruta concreta (y encuadrarla). `n` cambia en cada petición. */
  rutaSolicitada?: { id: string; n: number } | null;
  /** Croquis logístico de la localización abierta, con sus puntos arrastrables (INTERNO: solo equipo de gestión). */
  croquis?: { id: string; puntos: readonly PuntoCroquis[]; editable: boolean } | null;
  onCroquisMover?: (puntoId: string, latitud: number, longitud: number) => void;
  /** Cono de luz solar sobre la localización indicada (azimut desde el Norte y elevación en grados). */
  solarCone?: { id: string; azimut: number; elevacion: number; hora: string; salida?: number; puesta?: number } | null;
  items: ItemMapaBruto[];
  activeId: string | null;
  focusedId: string | null;
  focusRequest: number;
  onSelect: (id: string) => void;
  /** Localización bajo el cursor (en el listado o en el mapa): se resalta y el mapa la acerca con suavidad. */
  hoverId?: string | null;
  onHover: (id: string | null) => void;
  onPinSelect: (id: string) => void;
}) {
  const { t } = useIdioma();
  // Solo se pintan localizaciones con coordenadas válidas: un dato incompleto no debe romper el mapa.
  const items = useMemo(() => normalizarItemsMapa(itemsBrutos), [itemsBrutos]);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const capasRef = useRef<Partial<Record<IdCapa, L.LayerGroup>>>({});
  const radiosRef = useRef<L.LayerGroup | null>(null);
  const conoSolarRef = useRef<L.LayerGroup | null>(null);
  const croquisRef = useRef<L.LayerGroup | null>(null);
  const onCroquisMoverRef = useRef(onCroquisMover);
  const [capasActivas, setCapasActivas] = useState<Record<IdCapa, boolean>>(() =>
    soloCapas
      ? { zbedep: soloCapas.includes('zbedep'), eliptica: soloCapas.includes('eliptica'), m30: soloCapas.includes('m30'), parques: soloCapas.includes('parques'), ruta: soloCapas.includes('ruta') }
      : { zbedep: true, eliptica: true, m30: false, parques: false, ruta: true },
  );
  const [panelAbierto, setPanelAbierto] = useState(() => capasAbiertas ?? (typeof window === 'undefined' || window.innerWidth >= 1024));

  // ---------- Tarjeta flotante: se abre al pulsar un pin o al seleccionar una tarjeta del catálogo ----------
  const [fichaAbierta, setFichaAbierta] = useState<string | null>(null);
  const claveFoco = `${focusedId ?? activeId ?? ''}|${focusRequest}`;
  const [claveVista, setClaveVista] = useState(claveFoco);
  if (claveFoco !== claveVista) {
    setClaveVista(claveFoco);
    setFichaAbierta(fichaFlotante ? (focusedId ?? activeId ?? null) : null);
  }
  // Una sola vista previa a la vez: mientras quien usa el mapa enseña la suya, la tarjeta flotante queda cerrada.
  if (!fichaFlotante && fichaAbierta !== null) setFichaAbierta(null);
  const itemFicha = fichaAbierta ? items.find((item) => item.id === fichaAbierta) ?? null : null;

  // ---------- Inspector abierto en escritorio ----------
  // Sin tarjeta flotante, quien usa el mapa tiene abierto su inspector, que tapa la parte derecha. Se mide cuánto tapa: el mapa
  // centra y encuadra en lo que queda a la vista, y sus botones de la derecha (y los de la página sobre el mapa) se apartan.
  const margenPanelRef = useRef(0);
  useLayoutEffect(() => {
    const medir = () => {
      const contenedor = mapContainerRef.current;
      // offsetLeft no cuenta la animación de entrada del inspector: da su sitio final.
      const panel = !fichaFlotante && window.innerWidth >= 768 ? document.querySelector<HTMLElement>('.cine-inspector') : null;
      const caja = contenedor?.getBoundingClientRect();
      const valor = caja && panel ? Math.max(0, Math.round(caja.right - panel.offsetLeft + 12)) : 0;
      margenPanelRef.current = valor;
      const seccion = contenedor?.closest('section');
      seccion?.style.setProperty('--margen-panel', `${valor}px`);
      seccion?.style.setProperty('--ancho-visible', `${Math.round((caja?.width ?? 0) - valor)}px`);
      seccion?.toggleAttribute('data-panel-abierto', valor > 0);
      // Franja muy estrecha (pantallas de unos 1024 px): «Capas» se queda en su icono.
      seccion?.toggleAttribute('data-mapa-estrecho', valor > 0 && (caja?.width ?? 0) - valor < 288);
    };
    medir();
    if (fichaFlotante) return;
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [fichaFlotante]);
  /** Punto que hay que poner en el centro del mapa para que `punto` quede en el centro de la parte que se ve. */
  const centroVisible = (map: L.Map, punto: L.LatLngTuple, zoom: number): L.LatLng => {
    const margen = margenPanelRef.current;
    if (!margen) return L.latLng(punto);
    return map.unproject(map.project(punto, zoom).add([margen / 2, 0]), zoom);
  };

  // ---------- Radios desde la base o un punto de referencia ----------
  const [radios, setRadios] = useState<readonly RadioKm[]>([]);
  const [origen, setOrigen] = useState<OrigenRadio>('activa');
  const [puntoReferencia, setPuntoReferencia] = useState<{ latitud: number; longitud: number } | null>(null);
  const bases = useMemo(() => items.filter((item) => item.baseProduccion).slice(0, 8), [items]);
  const itemOrigenActiva = items.find((item) => item.id === (focusedId ?? activeId ?? fichaAbierta));
  const centroRadios = useMemo(() => {
    if (origen === 'punto') return puntoReferencia ? { id: '', ...puntoReferencia } : null;
    if (origen === 'activa') return itemOrigenActiva ? { id: itemOrigenActiva.id, latitud: itemOrigenActiva.latitud, longitud: itemOrigenActiva.longitud } : null;
    const base = bases.find((candidata) => `base:${candidata.id}` === origen);
    return base ? { id: base.id, latitud: base.latitud, longitud: base.longitud } : null;
  }, [origen, puntoReferencia, itemOrigenActiva, bases]);
  // ---------- Matriz de distancias (INTERNO: solo con las herramientas Pro) ----------
  const [matrizAbierta, setMatrizAbierta] = useState(false);
  const datosMatriz = useMemo(() => {
    if (!herramientasPro) return { basesMatriz: [] as PuntoMatriz[], candidatasMatriz: [] as PuntoMatriz[], seleccionMatriz: [] as PuntoMatriz[] };
    const punto = (item: LocalizacionMapProps): PuntoMatriz => ({ id: item.id, nombre: item.nombre, latitud: item.latitud, longitud: item.longitud });
    const basesMatriz = items.filter((item) => item.baseProduccion && item.id !== ID_GPS).map(punto);
    // Bases asignadas a jornadas que no estén ya como base del catálogo (a menos de 50 m cuenta como la misma).
    for (const ruta of rutasDisponibles ?? []) {
      const base = ruta.base;
      if (!base || basesMatriz.some((b) => Math.abs(b.latitud - base.latitud) < 0.0005 && Math.abs(b.longitud - base.longitud) < 0.0007)) continue;
      basesMatriz.push({ id: `base-ruta:${ruta.id}`, nombre: base.nombre, latitud: base.latitud, longitud: base.longitud });
    }
    const idsBases = new Set(basesMatriz.map((b) => b.id));
    const candidatasMatriz = items.filter((item) => item.id !== ID_GPS && !idsBases.has(item.id) && item.estadoProyecto !== 'DESCARTADA').map(punto);
    const seleccionMatriz = rutaIds.flatMap((id) => {
      const item = items.find((candidato) => candidato.id === id && candidato.id !== ID_GPS);
      return item ? [punto(item)] : [];
    });
    return { basesMatriz, candidatasMatriz, seleccionMatriz };
  }, [herramientasPro, items, rutasDisponibles, rutaIds]);
  const puntosConsulta = useMemo(() => items.filter((item) => item.id !== ID_GPS).map((item) => ({ id: item.id, latitud: item.latitud, longitud: item.longitud })), [items]);
  const origenRef = useRef(origen);
  useEffect(() => {
    origenRef.current = origen;
  }, [origen]);

  // ---------- Ruta (selección o jornada) con tiempos de traslado ----------
  const opcionesRuta = useMemo<readonly RutaMapa[]>(
    () => (rutasDisponibles && rutasDisponibles.length > 0 ? rutasDisponibles : [{ id: 'seleccion', etiqueta: 'Selección', ids: rutaIds }]),
    [rutasDisponibles, rutaIds],
  );
  const [rutaElegida, setRutaElegida] = useState('seleccion');
  const rutaActual = opcionesRuta.find((opcion) => opcion.id === rutaElegida) ?? opcionesRuta[0];
  const resumenRuta = useMemo(() => {
    const puntos =
      rutaActual?.puntos ??
      (rutaActual?.ids ?? []).flatMap((id) => {
        const item = items.find((candidato) => candidato.id === id);
        return item ? [{ id, latitud: item.latitud, longitud: item.longitud }] : [];
      });
    const base = rutaActual?.base && puntos.length >= 2 ? rutaActual.base : null;
    // Con base: sale de ella, recorre las paradas y vuelve.
    const camino = base ? [{ id: '__base', ...base }, ...puntos, { id: '__base-regreso', ...base }] : puntos;
    return { puntos, base, camino, ...tramosDeRuta(camino) };
  }, [rutaActual, items]);

  // Petición desde la hoja de jornada: se muestra esa ruta, con la capa activa, y el mapa la encuadra.
  const [solicitudAtendida, setSolicitudAtendida] = useState(0);
  if (rutaSolicitada && rutaSolicitada.n !== solicitudAtendida) {
    setSolicitudAtendida(rutaSolicitada.n);
    setRutaElegida(rutaSolicitada.id);
    setCapasActivas((actuales) => ({ ...actuales, ruta: true }));
  }
  const resumenRutaRef = useRef(resumenRuta);
  useEffect(() => {
    resumenRutaRef.current = resumenRuta;
  });
  useEffect(() => {
    const mapa = mapInstanceRef.current;
    const camino = resumenRutaRef.current.camino;
    if (!solicitudAtendida || !mapa || camino.length < 2) return;
    // Al llegar desde la hoja de jornada el mapa acaba de mostrarse: se recalcula su tamaño antes de encuadrar y se deja
    // margen para la cabecera, el dock de vistas y el panel de capas, de modo que ninguna parada (ni la base) quede tapada.
    const limites = L.latLngBounds(camino.map((punto) => [punto.latitud, punto.longitud] as L.LatLngTuple));
    const encuadrar = () => {
      mapa.invalidateSize();
      mapa.fitBounds(limites, { paddingTopLeft: [70, 90], paddingBottomRight: [70, 110], maxZoom: 15, animate: false });
    };
    encuadrar();
    const temporizador = window.setTimeout(encuadrar, 450);
    return () => window.clearTimeout(temporizador);
  }, [solicitudAtendida]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Centro inicial en Madrid
    // Siempre arranca con un centro y zoom válidos (Madrid), antes de cualquier fitBounds o flyTo.
    const map = L.map(mapContainerRef.current, { center: CENTRO_MADRID, zoom: ZOOM_INICIAL, zoomSnap: 0.5, zoomDelta: 0.5 }).setView(CENTRO_MADRID, ZOOM_INICIAL);
    mapInstanceRef.current = map;
    markerLayerRef.current = L.layerGroup().addTo(map);
    radiosRef.current = L.layerGroup().addTo(map);

    // El contenedor puede ocultarse y mostrarse (cambio de vista): Leaflet necesita recalcular su tamaño.
    const observador = new ResizeObserver(() => map.invalidateSize());
    observador.observe(mapContainerRef.current);

    const zbedep = L.layerGroup([
      L.polygon(PERIMETRO_ZBEDEP_CENTRO, {
        color: COLOR_ZBEDEP,
        weight: 2,
        fillColor: '#d9534f',
        fillOpacity: 0.16,
      }).bindTooltip(TEXTO_ZBEDEP, { sticky: true, className: 'locamad-capa-tooltip' }),
    ]);

    const eliptica = L.layerGroup([
      L.polygon(PERIMETRO_ZBEDEP_ELIPTICA, {
        color: COLOR_ELIPTICA,
        weight: 2,
        dashArray: '6 4',
        fillColor: '#E0A04E',
        fillOpacity: 0.2,
      }).bindTooltip(TEXTO_ELIPTICA, { sticky: true, className: 'locamad-capa-tooltip' }),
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

    capasRef.current = { zbedep, eliptica, m30, parques, ruta: L.layerGroup() };

    // Teselas OSM estándar (sin clave ni marcas de agua) con filtro editorial cálido y desaturado (claro) o
    // invertido y apagado (Sala Oscura), aplicado solo a la capa base para que pines y capas conserven su color.
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'locamad-tiles',
      maxZoom: 19,
    }).addTo(map);

    // Un clic en el mapa cierra la tarjeta flotante o, en modo «punto de referencia», fija el origen de los radios.
    map.on('click', (evento: L.LeafletMouseEvent) => {
      if (origenRef.current === 'punto') setPuntoReferencia({ latitud: evento.latlng.lat, longitud: evento.latlng.lng });
      else setFichaAbierta(null);
    });

    return () => {
      observador.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      radiosRef.current = null;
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

  // Cursor de cruz mientras se elige un punto de referencia.
  useEffect(() => {
    const contenedor = mapContainerRef.current;
    if (!contenedor) return;
    contenedor.classList.toggle('locamad-mapa-eligiendo', herramientasPro && origen === 'punto' && radios.length > 0);
  }, [herramientasPro, origen, radios.length]);

  // Radios de 1, 3 y 5 km desde la base o el punto de referencia (círculos con su etiqueta).
  useEffect(() => {
    const capa = radiosRef.current;
    if (!capa) return;
    capa.clearLayers();
    if (!herramientasPro || !centroRadios || radios.length === 0) return;
    const centro: L.LatLngTuple = [centroRadios.latitud, centroRadios.longitud];
    L.circleMarker(centro, { radius: 5, color: '#fff', weight: 2, fillColor: '#C27A2C', fillOpacity: 1, interactive: false }).addTo(capa);
    [...radios].sort((a, b) => a - b).forEach((km) => {
      L.circle(centro, { radius: km * 1000, color: '#C27A2C', weight: 1.6, dashArray: '3 7', fillColor: '#C27A2C', fillOpacity: 0.035, interactive: false }).addTo(capa);
      L.marker(puntoAlNorte(centroRadios, km), {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ className: 'locamad-radio-etiqueta', html: `<span>${km} km</span>`, iconSize: [44, 18], iconAnchor: [22, 9] }),
      }).addTo(capa);
    });
  }, [herramientasPro, centroRadios, radios]);

  // Ruta: línea punteada en el orden elegido, números en los pines y, para quien gestiona, tiempo y distancia de cada tramo.
  useEffect(() => {
    const capa = capasRef.current.ruta;
    if (!capa) return;
    capa.clearLayers();
    const { puntos, tramos, camino, base } = resumenRuta;
    if (puntos.length < 2) return;
    L.polyline(
      camino.map((punto) => [punto.latitud, punto.longitud] as L.LatLngTuple),
      { color: COLOR_RUTA, weight: 3, opacity: 0.85, dashArray: '9 8', interactive: false, className: 'locamad-ruta-linea' },
    ).addTo(capa);
    puntos.forEach((punto, indice) => {
      L.marker([punto.latitud, punto.longitud], {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        icon: L.divIcon({
          className: 'locamad-ruta-numero',
          html: `<span class="locamad-ruta-chip">${indice + 1}</span>`,
          iconSize: [20, 20],
          iconAnchor: [-2, 44],
        }),
      }).addTo(capa);
    });
    if (base) {
      L.marker([base.latitud, base.longitud], {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1100,
        icon: L.divIcon({
          className: 'locamad-ruta-numero',
          html: `<span class="locamad-ruta-chip locamad-ruta-base" title="Base de producción">B</span>`,
          iconSize: [20, 20],
          iconAnchor: [-2, 44],
        }),
      }).addTo(capa);
    }
    if (herramientasPro) {
      tramos.forEach((tramo) => {
        L.marker(tramo.medio, {
          interactive: false,
          keyboard: false,
          zIndexOffset: 900,
          icon: L.divIcon({ className: 'locamad-tramo', html: `<span>${etiquetaTramo(tramo)}</span>`, iconSize: [96, 22], iconAnchor: [48, 11] }),
        }).addTo(capa);
      });
    }
  }, [resumenRuta, herramientasPro]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    if (!map || !markerLayer) return;

    markerLayer.clearLayers();
    markersRef.current.clear();

    items.forEach((loc) => {
      const coordenadas = leerCoordenadas(loc);
      if (!coordenadas) return;
      const resaltado = loc.id === activeId || loc.id === focusedId;
      const marker = L.marker([coordenadas.lat, coordenadas.lng], {
        icon: L.divIcon({
          className: 'locamad-marker-icon',
          html: `<span style="position:absolute;left:7px;top:3px;width:19px;height:19px;background:${resaltado ? '#C27A2C' : '#14362B'};border:2px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 5px #17201b66"></span>`,
          iconSize: [32, 38],
          iconAnchor: [16, 36],
        }),
        title: loc.nombre,
        alt: loc.nombre,
      }).addTo(markerLayer);

      marker.on('click', (evento: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(evento);
        setFichaAbierta(loc.id);
        onPinSelect(loc.id);
      });
      marker.on('mouseover', () => onHover(loc.id));
      marker.on('mouseout', () => onHover(null));
      markersRef.current.set(loc.id, marker);
    });

    const itemEnfocado = items.find((item) => item.id === focusedId);
    const itemActivo = items.find((item) => item.id === activeId);

    if (!itemEnfocado && !itemActivo && items.length > 0) {
      map.fitBounds(
        L.latLngBounds(items.map((item) => [item.latitud, item.longitud])),
        { paddingTopLeft: [40, 40], paddingBottomRight: [40 + margenPanelRef.current, 40], maxZoom: 12 },
      );
    }

    const activa = itemEnfocado ?? itemActivo;
    if (activa && markersRef.current.get(activa.id)) {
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
      const zoom = activa.id === ID_GPS ? 17 : Math.max(zoomSeguro, 14);
      try {
        const centro = map.getCenter();
        if (!centro || !Number.isFinite(centro.lat) || !Number.isFinite(centro.lng)) {
          map.setView(centroVisible(map, [latNum, lngNum], zoom), zoom, { animate: false });
        } else {
          map.flyTo(centroVisible(map, [latNum, lngNum], zoom), zoom, { animate: true, duration: 0.7, easeLinearity: 0.2 });
          // En pantallas estrechas la tarjeta flotante ocupa la parte baja: el pin queda un poco más arriba.
          if (window.innerWidth < 640) map.once('moveend', () => map.panBy([0, 110], { animate: true, duration: 0.3 }));
        }
      } catch {
        map.setView([latNum, lngNum], zoom, { animate: false });
      }
    }
  }, [activeId, focusedId, focusRequest, items, onHover, onPinSelect]);

  // Cambio de región (filtro o salto rápido): el mapa se encuadra en la provincia, isla o comunidad elegida, haya o no fichas.
  const claveTerritorio = territorio ? `${territorio.comunidad}|${territorio.unidad}` : '';
  useEffect(() => {
    const map = mapInstanceRef.current;
    const encuadre = territorio ? encuadreDeFiltro(territorio) : null;
    if (!map || !encuadre) return;
    map.invalidateSize();
    map.stop();
    const centro: L.LatLngTuple = [encuadre.centro[0], encuadre.centro[1]];
    // En el catálogo del móvil el mapa está oculto (mide cero) y la animación daría coordenadas NaN: se coloca sin animar.
    const { x: ancho, y: alto } = map.getSize();
    if (ancho > 0 && alto > 0) map.flyTo(centro, encuadre.zoom, { animate: true, duration: 0.8, easeLinearity: 0.25 });
    else map.setView(centro, encuadre.zoom, { animate: false });
    // Solo debe reaccionar a un cambio de región, no a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveTerritorio]);

  // Resalte del pin bajo el cursor y desplazamiento suave hasta él si queda fuera de la zona central del mapa.
  useEffect(() => {
    const marcador = hoverId ? markersRef.current.get(hoverId) : null;
    if (!marcador) return;
    const elemento = marcador.getElement();
    elemento?.classList.add('locamad-pin-resaltado');
    marcador.setZIndexOffset(2000);
    const map = mapInstanceRef.current;
    if (map && map.getSize().x > 0 && !map.getBounds().pad(-0.18).contains(marcador.getLatLng())) {
      map.panTo(marcador.getLatLng(), { animate: true, duration: 0.55, easeLinearity: 0.25 });
    }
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
      const grupo = L.layerGroup();
      L.polygon(puntos, {
        interactive: false,
        color: sobreHorizonte ? '#C27A2C' : '#6B7FA8',
        weight: 1.5,
        dashArray: sobreHorizonte ? undefined : '5 5',
        fillColor: sobreHorizonte ? '#F5B83D' : '#8FA3C7',
        fillOpacity: sobreHorizonte ? 0.4 : 0.22,
      })
        .bindTooltip(`☀ ${solarCone.hora} · ${cardinal} ${Math.round(azimut)}° · elev. ${elevacion.toFixed(0)}°${sobreHorizonte ? '' : ' (bajo el horizonte)'}`, { sticky: true })
        .addTo(grupo);
      // Arco del día: rayos discontinuos hacia el rumbo por donde sale y por donde se pone el sol.
      const rayos: Array<[number | undefined, string]> = [
        [solarCone.salida, 'Sale'],
        [solarCone.puesta, 'Se pone'],
      ];
      for (const [rumboDia, etiqueta] of rayos) {
        const rumboNum = Number(rumboDia);
        if (rumboDia === undefined || !Number.isFinite(rumboNum)) continue;
        const rad = (rumboNum * Math.PI) / 180;
        const fin: L.LatLngTuple = [
          latitud + (radio * 1.15 * Math.cos(rad)) / 111320,
          longitud + (radio * 1.15 * Math.sin(rad)) / (111320 * Math.cos((latitud * Math.PI) / 180)),
        ];
        if (!Number.isFinite(fin[0]) || !Number.isFinite(fin[1])) continue;
        L.polyline([[latitud, longitud], fin], { interactive: false, color: '#C27A2C', weight: 1.5, dashArray: '2 6', opacity: 0.9 })
          .bindTooltip(`☀ ${etiqueta} · ${rumbo16(rumboNum)} ${Math.round(rumboNum)}°`, { permanent: true, direction: 'center', className: 'locamad-rumbo-solar' })
          .addTo(grupo);
      }
      conoSolarRef.current = grupo.addTo(map);
    };

    dibujar();
    map.on('zoomend', dibujar);
    return () => {
      map.off('zoomend', dibujar);
      conoSolarRef.current?.remove();
      conoSolarRef.current = null;
    };
  }, [solarCone, items]);

  useEffect(() => {
    onCroquisMoverRef.current = onCroquisMover;
  }, [onCroquisMover]);

  // Croquis logístico: puntos tácticos de la localización abierta (la edición también es posible aquí arrastrándolos).
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    croquisRef.current?.remove();
    croquisRef.current = null;
    if (!croquis || croquis.puntos.length === 0) return;
    const grupo = L.layerGroup();
    for (const punto of croquis.puntos) {
      const sigla = TIPOS_PUNTO_CROQUIS.find((tipo) => tipo.id === punto.tipo)?.sigla ?? '?';
      const marca = document.createElement('span');
      marca.dataset.puntoCroquisMapa = punto.id;
      marca.textContent = sigla;
      Object.assign(marca.style, {
        display: 'grid',
        placeItems: 'center',
        width: '24px',
        height: '24px',
        borderRadius: '50%',
        background: colorTipo(punto.tipo),
        color: '#fff',
        font: '700 11px/1 ui-monospace, Menlo, monospace',
        border: '2px solid #fff',
        boxShadow: '0 2px 5px #17201b77',
      });
      const marcador = L.marker([punto.latitud, punto.longitud], {
        icon: L.divIcon({ className: 'locamad-croquis-punto', html: marca, iconSize: [24, 24], iconAnchor: [12, 12] }),
        draggable: croquis.editable,
        title: lineaPunto(punto),
        zIndexOffset: 900,
      });
      marcador.bindTooltip(lineaPunto(punto), { direction: 'top', offset: [0, -10] });
      marcador.on('dragend', () => {
        const posicion = marcador.getLatLng();
        onCroquisMoverRef.current?.(punto.id, posicion.lat, posicion.lng);
      });
      marcador.addTo(grupo);
    }
    croquisRef.current = grupo.addTo(map);
    return () => {
      croquisRef.current?.remove();
      croquisRef.current = null;
    };
  }, [croquis]);

  const capasVisibles = CAPAS.filter((capa) => !soloCapas || soloCapas.includes(capa.id));
  const activasContadas = capasVisibles.filter((capa) => capasActivas[capa.id]).length + (herramientasPro && radios.length > 0 ? 1 : 0);
  const mostrarRuta = !soloCapas || soloCapas.includes('ruta');
  const alternarCapa = (id: IdCapa) => setCapasActivas((actuales) => ({ ...actuales, [id]: !actuales[id] }));
  const alternarRadio = (km: RadioKm) => setRadios((actuales) => (actuales.includes(km) ? actuales.filter((r) => r !== km) : [...actuales, km]));
  const grupos: ReadonlyArray<{ id: 'zonas' | 'referencias'; titulo: string }> = [
    { id: 'zonas', titulo: 'Zonas restringidas' },
    { id: 'referencias', titulo: 'Referencias' },
  ];

  // Salto entre regiones en un solo desplegable: comunidades, islas de Canarias y, si el filtro del catálogo ha elegido una
  // provincia, también esa provincia (bajo su comunidad), para que el desplegable diga siempre dónde está el mapa.
  const unidadElegida = territorio?.unidad ? unidadPorId(territorio.unidad) : null;
  const provinciaElegida = unidadElegida && unidadElegida.tipo !== 'isla' ? unidadElegida : null;
  const valorRegion = territorio?.comunidad ? (unidadElegida ? `${territorio.comunidad}:${unidadElegida.id}` : territorio.comunidad) : '';

  const datosFicha = itemFicha
    ? {
        id: itemFicha.id,
        nombre: itemFicha.nombre,
        tipoEspacio: itemFicha.tipoEspacio,
        distritoBarrio: itemFicha.distritoBarrio,
        fotoPortada: itemFicha.fotoPortada,
        potenciaKw: itemFicha.potenciaKw,
        luz: itemFicha.luz,
        baseProduccion: itemFicha.baseProduccion,
        zona: zonaDe(itemFicha),
        estado: itemFicha.estadoProyecto && COLORES_ESTADO[itemFicha.estadoProyecto] ? { ...COLORES_ESTADO[itemFicha.estadoProyecto], etiqueta: t(COLORES_ESTADO[itemFicha.estadoProyecto].etiqueta) } : null,
      }
    : null;

  return (
    <div className="relative h-full min-h-0 w-full">
      <div ref={mapContainerRef} className="z-0 h-full min-h-0 w-full rounded-sm border border-stone-300/40" />

      {onTerritorio && (
        <div className="mapa-regiones" data-mapa-regiones="">
          <Navigation aria-hidden="true" className="mapa-regiones-icono" size={13} />
          <select
            aria-label={t('Ir a una región')}
            className="mapa-regiones-select"
            onChange={(evento) => {
              const [idComunidad = '', unidad = ''] = evento.target.value.split(':');
              const comunidad = comunidadPorId(idComunidad);
              onTerritorio(comunidad ? { comunidad: comunidad.id, unidad } : SIN_FILTRO_TERRITORIO);
            }}
            title={t('Ir a una región')}
            value={valorRegion}
          >
            <option value="">{t('Todas las comunidades')}</option>
            {COMUNIDADES_TERRITORIO.map((comunidad) => (
              <Fragment key={comunidad.id}>
                <option data-mapa-region={comunidad.id} value={comunidad.id}>
                  {t(comunidad.nombre)}
                </option>
                {provinciaElegida?.comunidad === comunidad.id && <option value={`${comunidad.id}:${provinciaElegida.id}`}>{`\u00a0\u00a0${provinciaElegida.nombre}`}</option>}
              </Fragment>
            ))}
            <optgroup data-mapa-islas="" label={t('Islas de Canarias')}>
              {SALTOS_CANARIAS.map((isla) => (
                <option data-mapa-isla={isla.id} key={isla.id} value={`canarias:${isla.id}`}>
                  {isla.nombre}
                </option>
              ))}
            </optgroup>
          </select>
          <ChevronDown aria-hidden="true" className="mapa-regiones-flecha" size={13} />
        </div>
      )}

      <div className="mapa-capas">
        <button aria-expanded={panelAbierto} className="mapa-capas-boton" onClick={() => setPanelAbierto((abierto) => !abierto)} type="button">
          <Layers aria-hidden="true" size={14} />
          <span>{t('Capas de Madrid')}</span>
          {activasContadas > 0 && <b className="mapa-capas-contador">{activasContadas}</b>}
          <ChevronDown aria-hidden="true" className={`ml-auto transition-transform duration-200 ${panelAbierto ? 'rotate-180' : ''}`} size={14} />
        </button>
        {panelAbierto && (
          <div className="mapa-capas-cuerpo">
            {grupos.map((grupo) => {
              const delGrupo = capasVisibles.filter((capa) => capa.grupo === grupo.id);
              if (delGrupo.length === 0) return null;
              return (
                <section key={grupo.id}>
                  <p className="mapa-capas-grupo">{t(grupo.titulo)}</p>
                  <ul>
                    {delGrupo.map((capa) => (
                      <li key={capa.id}>
                        <label className="mapa-capas-fila">
                          <input checked={capasActivas[capa.id]} onChange={() => alternarCapa(capa.id)} style={{ accentColor: capa.color }} type="checkbox" />
                          <span aria-hidden="true" className="mapa-capas-punto" style={{ background: capa.color }} />
                          {t(capa.etiqueta)}
                        </label>
                        {(capa.id === 'zbedep' || capa.id === 'eliptica') && capasActivas[capa.id] && (
                          <p className="mapa-capas-aviso">
                            <AlertTriangle aria-hidden="true" size={11} /> {t('Requiere gestionar el permiso de acceso')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}

            {mostrarRuta && (
              <section>
                <p className="mapa-capas-grupo">{t('Producción')}</p>
                <label className="mapa-capas-fila">
                  <input checked={capasActivas.ruta} onChange={() => alternarCapa('ruta')} style={{ accentColor: COLOR_RUTA }} type="checkbox" />
                  <span aria-hidden="true" className="mapa-capas-punto" style={{ background: COLOR_RUTA }} />
                  {herramientasPro ? t('Ruta y tiempos de traslado') : t('Ruta de scouting')}
                </label>
                {herramientasPro && capasActivas.ruta && (
                  <div className="mapa-capas-sub">
                    {opcionesRuta.length > 1 && (
                      <select aria-label={t('Ruta a mostrar')} className="mapa-capas-select" onChange={(evento) => setRutaElegida(evento.target.value)} value={rutaActual?.id}>
                        {opcionesRuta.map((opcion) => (
                          <option key={opcion.id} value={opcion.id}>
                            {opcion.etiqueta} ({opcion.ids.length})
                          </option>
                        ))}
                      </select>
                    )}
                    {resumenRuta.tramos.length > 0 ? (
                      <p className="mapa-capas-resumen" role="status">
                        <RutaIcono aria-hidden="true" size={12} /> {resumenRuta.puntos.length} {t('paradas')} · {formatearKm(resumenRuta.km)} · ≈ {formatoDuracion(resumenRuta.minutos)}
                      </p>
                    ) : (
                      <p className="mapa-capas-nota">{t('Marca dos o más localizaciones, o elige una jornada, para ver la ruta.')}</p>
                    )}
                  </div>
                )}
                {herramientasPro && (
                  <div className="mapa-capas-sub">
                    <p className="mapa-capas-subtitulo">{t('Radio de distancia desde')}</p>
                    <select aria-label={t('Origen de los radios')} className="mapa-capas-select" onChange={(evento) => setOrigen(evento.target.value as OrigenRadio)} value={origen}>
                      {bases.map((base) => (
                        <option key={base.id} value={`base:${base.id}`}>
                          {t('Base de producción')}: {base.nombre}
                        </option>
                      ))}
                      <option value="activa">{t('Localización seleccionada')}</option>
                      <option value="punto">{t('Punto en el mapa (haz clic)')}</option>
                    </select>
                    <div aria-label={t('Radios')} className="mapa-radios" role="group">
                      {RADIOS_KM.map((km) => (
                        <button aria-pressed={radios.includes(km)} className="mapa-radio" key={km} onClick={() => alternarRadio(km)} type="button">
                          {km} km
                        </button>
                      ))}
                    </div>
                    <button className="mapa-radio mt-2 flex items-center gap-1.5" data-abrir-matriz="" onClick={() => setMatrizAbierta(true)} type="button">
                      <Table2 aria-hidden="true" size={12} /> {t('Matriz de distancias')}
                    </button>
                    {radios.length > 0 &&
                      (centroRadios ? (
                        <ul className="mapa-radios-cuenta" role="status">
                          {[...radios].sort((a, b) => a - b).map((km) => (
                            <li key={km}>
                              <MapPin aria-hidden="true" size={11} /> {km} km · {dentroDelRadio(centroRadios, puntosConsulta, km).length} {t('localizaciones')}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mapa-capas-nota">{origen === 'punto' ? t('Haz clic en el mapa para fijar el punto de referencia.') : t('Selecciona una localización para medir desde ella.')}</p>
                      ))}
                  </div>
                )}
              </section>
            )}
            <p className="mapa-capas-pie">{t('Trazados y tiempos aproximados; no sustituyen a la cartografía oficial ni al tráfico real.')}</p>
          </div>
        )}
      </div>

      {herramientasPro && matrizAbierta && (
        <MatrizDistancias
          bases={datosMatriz.basesMatriz}
          candidatas={datosMatriz.candidatasMatriz}
          onCerrar={() => setMatrizAbierta(false)}
          onVer={(id) => {
            setMatrizAbierta(false);
            onSelect(id);
          }}
          seleccion={datosMatriz.seleccionMatriz}
        />
      )}

      {datosFicha && (
        <FichaFlotanteMapa
          datos={datosFicha}
          onCerrar={() => setFichaAbierta(null)}
          accion={onEnviarAJornada && datosFicha.id !== ID_GPS ? { etiqueta: t('Enviar a jornada'), alPulsar: () => onEnviarAJornada(datosFicha.id) } : undefined}
          onVer={() => onSelect(datosFicha.id)}
          textos={{ verFicha: etiquetaFicha, cerrar: t('Cerrar'), baseProd: t('Base prod.'), permisoAcceso: t('gestionar permiso de acceso'), sinFoto: t('Pendiente de foto') }}
        />
      )}
    </div>
  );
}
