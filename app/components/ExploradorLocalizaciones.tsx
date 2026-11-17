"use client";

import {
  type ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
import * as SunCalc from "suncalc";
import { URL_VISOR_CATASTRO, distanciaUrbanaKm, formatearKm, urlGoogleMaps, urlStreetView } from "@/lib/direccion";
import { PRESETS_TIPOLOGIA, DISTRITOS_MADRID, MUNICIPIOS_CAM, ZONA_CAM } from "@/lib/zonas-madrid";
import { ETIQUETA_ESTIMADO, estimarDatosTecnicos } from "@/lib/estimacion-tecnica";
import { buscarDuplicados, resumenDuplicados } from "@/lib/duplicados";
import {
  CHECKLIST_SCOUTING,
  NIVELES_VERIFICACION,
  checklistMarcada,
  nivelVerificacion,
  OPCIONES_EPOCA,
  OPCIONES_SONIDO,
  SEGUROS_RC,
  clasesTonoSemaforo,
  esMapaDeObjetos,
  formatoEuros,
  parseImporte,
  type GestionLocalizacion,
  type TonoSemaforo,
} from "@/lib/gestion-localizacion";
import { nombreRol, puedeGestionarLocalizaciones } from "@/lib/roles";
import { IdiomaProvider, useIdioma } from "./IdiomaContexto";
import { ToastProvider, useToast } from "./ToastContext";
import { useTemaOscuro } from "./TemaContexto";
import { useVistaPantalla } from "./useVistaPantalla";
import { useEnLinea } from "./useEnLinea";
import { limpiarPaginasOffline } from "./RegistroServiceWorker";
import CapturaRapida from "./CapturaRapida";
import { CLAVE_FIRMAS_SUPABASE, useSupabaseSync, type RegistroSync } from "./useSupabaseSync";
import { supabaseConfigurado } from "@/lib/supabase";
import { datosDesdeFila, esFotoSincronizable, localizacionAFila, localizacionDesdeFila, type FilaLocation } from "@/lib/supabase-mapeo";
import SunTrack, { SunTrackImpresion } from "./SunTrack";
import SetPlotter, { SetPlotterImpresion } from "./SetPlotter";
import VentanaMeteo from "./VentanaMeteo";
import PanelControlProyecto, { FechaPrevistaRodaje } from "./PanelControlProyecto";
import { CLASE_ESTADO_PLAZO, ETIQUETA_ESTADO_PLAZO, calcularPlazo, fechaMadridIso, motivoPlazo } from "@/lib/plazos-tramitacion";
import type { EntradaPresupuesto } from "@/lib/presupuesto-proyecto";
import { leerPlanta } from "@/lib/set-plotter";
import {
  ArrowUpRight,
  Building2,
  Camera,
  Pencil,
  Check,
  ClipboardCopy,
  Calculator,
  Cloud,
  CloudOff,
  CloudUpload,
  Columns2,
  LayoutGrid,
  CalendarClock,
  ChevronDown,
  Compass,
  Crosshair,
  Download,
  FolderPlus,
  Droplets,
  Eye,
  ExternalLink,
  Globe2,
  Landmark,
  ImagePlus,
  List as ListIcon,
  LogOut,
  LoaderCircle,
  FileText,
  Megaphone,
  Mail,
  WifiOff,
  Moon,
  Map as MapIcon,
  MapPin,
  Plus,
  Phone,
  Printer,
  Route,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Truck,
  Upload,
  Volume2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import ModalProyectoLocal from "./ModalProyectoLocal";
import PlanificadorRuta from "./PlanificadorRuta";
import ModalFormularioLocalizacion, {
  comprimirImagen,
  esPlaceholder,
  type ResultadoFormularioLocalizacion,
} from "./ModalFormularioLocalizacion";
import { guardarAsignacionProyecto } from "../actions/proyectos";
import GaleriaFotosLocalizacion from "./GaleriaFotosLocalizacion";
import MapaLocalizacionesCliente from "./MapaLocalizacionesCliente";
import CalculadoraLogistica, { categoriaFiscalPorDistrito } from "./CalculadoraLogistica";
import DocumentacionOperativa, { type PestanaDocumento } from "./DocumentacionOperativa";
import type { CorteDocumento, DatosDocumento } from "@/lib/documentacion-operativa";
import { actualizarLogisticaLocalizacion } from "../actions/logisticaLocalizacion";
import { actualizarEstadoLocalizacion } from "../actions/estadoLocalizacion";
import {
  calcularMetrosLineales,
  normalizarDatosLogistica,
  parseDesgloseVehiculos,
  type DesgloseVehiculos,
} from "@/lib/logistica-localizacion";

interface ContactoLocalizacion {
  id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  rolCargo: string | null;
  notasTrato: string | null;
}

export interface ProyectoCatalogo {
  id: string;
  nombre: string;
  tipo: string;
  productora?: string | null;
  estado?: string;
  notas?: string | null;
}

interface ProyectoAsignacion {
  id: string;
  proyectoId: string;
  localizacionId: string;
  estadoScouting: string;
  diasRodajeEstimados: number | null;
  notasProduccion: string | null;
  proyecto: ProyectoCatalogo;
}

interface PermisoLocalizacion {
  id: string;
  tipo: string;
  estado: string;
  numeroRegistro: string | null;
  organismo: string;
  fechaSolicitud: Date | string | null;
  fechaRodajeInicio: Date | string;
  fechaRodajeFin: Date | string;
}

const sinSuscripcion = () => () => undefined;
const etiquetaAtajoCliente = () => (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K");
const etiquetaAtajoServidor = () => "Ctrl K";

export interface Localizacion {
  id: string;
  nombre: string;
  tipoEspacio: string;
  estilo: string | null;
  direccion: string;
  municipio: string;
  distritoBarrio: string | null;
  latitud: number;
  longitud: number;
  titularidad: string;
  potenciaElectricaKw: number | null;
  tomaAgua: boolean;
  aseosDisponibles: boolean;
  galiboCamionesM: number | null;
  espacioBaseProd: boolean;
  metrosLineales: number | null;
  desgloseVehiculos: unknown;
  tipoEstacionamiento: string | null;
  afeccionTrafico: string | null;
  notasPermisos: string | null;
  nivelRuidoDb: number | null;
  orientacionLuz: string | null;
  esZbe: boolean;
  esZbedepCentro: boolean;
  aparcamientoSer: string;
  fotos: string[];
  asignaciones: ProyectoAsignacion[];
  valoracion: number;
  estado: string;
  contactos: ContactoLocalizacion[];
  permisos: PermisoLocalizacion[];
}

interface ResultadoInternet {
  id: string;
  sinCalle?: boolean;
  nombre: string;
  direccion: string;
  lat: number;
  lng: number;
  municipio: string;
  distritoBarrio: string | null;
  tipoEspacio: string;
}

type AmbitoBusqueda = "todo" | "catalogo" | "internet";

const filtrosProduccion = [
  {
    id: "vintage",
    etiqueta: "Años 70-80 / Vintage",
    terminos: ["anos 70", "anos 80", "setenta", "ochenta", "vintage"],
  },
  {
    id: "brutalismo",
    etiqueta: "Brutalismo / Institucional",
    terminos: ["brutal", "institucional"],
  },
  {
    id: "industrial",
    etiqueta: "Nave / Industrial",
    terminos: ["nave", "industrial", "fabrica", "almacen"],
  },
  {
    id: "sanitario",
    etiqueta: "Hospital / Comisaría",
    terminos: ["hospital", "clinica", "comisaria", "policia"],
  },
  {
    id: "vivienda",
    etiqueta: "Vivienda / Ático",
    terminos: ["vivienda", "atico", "piso", "casa"],
  },
  {
    id: "comercial",
    etiqueta: "Comercial / Farmacia",
    terminos: ["comercial", "farmacia", "tienda", "local"],
  },
] as const;

const estadoLabel: Record<string, string> = {
  PROPUESTA: "Propuesta",
  PENDIENTE: "En gestión",
  APROBADA: "Aprobada",
  DESCARTADA: "Descartada",
  CONTRATADA: "Contratada",
};

const CLAVE_ALMACEN = "locamad-explorador-v1";
// Clave antigua del presupuesto previsto (guardado aparte); se migra al almacén principal al cargar.
const CLAVE_PRESUPUESTO_ANTIGUA = "locamad-presupuesto-objetivo-v1";

type PestanaFicha = "tecnica" | "permisos" | "propiedad";

const PESTANAS_FICHA: ReadonlyArray<readonly [PestanaFicha, string]> = [
  ["tecnica", "Técnica y Logística"],
  ["permisos", "Permisos, Luz y Checklist"],
  ["propiedad", "Propiedad y Notas"],
];

interface AlmacenLocal {
  proyectos: ProyectoCatalogo[];
  asignaciones: Record<string, string[]>;
  ediciones: Record<string, Partial<Localizacion>>;
  gestion: Record<string, Partial<GestionLocalizacion>>;
  estados: Record<string, string>;
  notas: Record<string, string>;
  nuevas: Localizacion[];
  seleccion: string[];
  /** Presupuesto previsto de localizaciones (€) por proyecto. */
  presupuestos: Record<string, number>;
}

const esMapaDeImportes = (valor: unknown): valor is Record<string, number> =>
  typeof valor === "object" &&
  valor !== null &&
  !Array.isArray(valor) &&
  Object.values(valor).every((importe) => typeof importe === "number" && Number.isFinite(importe) && importe >= 0);

const esMapaDeTexto = (valor: unknown): valor is Record<string, string> =>
  typeof valor === "object" &&
  valor !== null &&
  !Array.isArray(valor) &&
  Object.values(valor).every((item) => typeof item === "string");

const esMapaDeListas = (valor: unknown): valor is Record<string, string[]> =>
  typeof valor === "object" &&
  valor !== null &&
  !Array.isArray(valor) &&
  Object.values(valor).every((lista) => Array.isArray(lista) && lista.every((id) => typeof id === "string"));

// Valida un volcado de localStorage o de un archivo de copia de seguridad.
function leerAlmacen(bruto: unknown): Partial<AlmacenLocal> {
  const raiz = typeof bruto === "object" && bruto !== null ? (bruto as Record<string, unknown>) : {};
  const datos = (typeof raiz.datos === "object" && raiz.datos !== null ? raiz.datos : raiz) as Record<string, unknown>;
  const resultado: Partial<AlmacenLocal> = {};
  if (esMapaDeTexto(datos.estados)) resultado.estados = datos.estados;
  if (esMapaDeTexto(datos.notas)) resultado.notas = datos.notas;
  if (esMapaDeObjetos<GestionLocalizacion>(datos.gestion)) resultado.gestion = datos.gestion;
  if (esMapaDeObjetos<Localizacion>(datos.ediciones)) resultado.ediciones = datos.ediciones;
  if (esMapaDeListas(datos.asignaciones)) resultado.asignaciones = datos.asignaciones;
  if (esMapaDeImportes(datos.presupuestos)) resultado.presupuestos = datos.presupuestos;
  if (
    Array.isArray(datos.nuevas) &&
    datos.nuevas.every((item) => typeof item?.id === "string" && typeof item?.nombre === "string")
  ) {
    resultado.nuevas = datos.nuevas as Localizacion[];
  }
  if (
    Array.isArray(datos.proyectos) &&
    datos.proyectos.every((item) => typeof item?.id === "string" && typeof item?.nombre === "string")
  ) {
    resultado.proyectos = datos.proyectos as ProyectoCatalogo[];
  }
  if (Array.isArray(datos.seleccion) && datos.seleccion.every((id) => typeof id === "string")) {
    resultado.seleccion = datos.seleccion as string[];
  }
  return resultado;
}

const fusionarPorId = <T extends { id: string }>(actuales: T[], nuevos: T[]) => {
  const ids = new Set(nuevos.map((item) => item.id));
  return [...nuevos, ...actuales.filter((item) => !ids.has(item.id))];
};

const estadosEditables = ["PROPUESTA", "APROBADA", "PENDIENTE", "DESCARTADA"] as const;

function colorEstadoLocalizacion(estado: string) {
  switch (estado) {
    case "APROBADA":
    case "CONTRATADA":
      return "bg-[#e1f0e5] text-[#2c6b44]";
    case "PROPUESTA":
      return "bg-[#fbf0d2] text-[#8a6410]";
    case "PENDIENTE":
      return "bg-[#e0ecf8] text-[#1f5c93]";
    case "DESCARTADA":
      return "bg-[#f1e3e0] text-[#9a4338]";
    default:
      return "bg-[#f0f2ed] text-[#5d675b]";
  }
}

const aparcamientoLabel: Record<string, string> = {
  LIBRE: "Libre",
  SER_AZUL: "SER azul",
  SER_VERDE: "SER verde",
  PROHIBIDO: "Prohibido",
};

const estadoProyectoLabel: Record<string, string> = {
  EN_VALORACION: "En valoración",
  PROPUESTA: "Propuesta",
  PERMISO_SOLICITADO: "Permiso solicitado",
  APROBADA: "Aprobada",
  DESCARTADA: "Descartada",
  PRESELECCIONADA: "Propuesta",
  SCOUTING: "En valoración",
  TRAMITANDO_PERMISO: "Permiso solicitado",
  CONFIRMADA: "Aprobada",
};

const estadoGeneralProyectoLabel: Record<string, string> = {
  ACTIVO: "Activo",
  PREPARACION: "Preparación",
  RODAJE: "Rodaje",
  POSTPRODUCCION: "Postproducción",
  CERRADO: "Cerrado",
};

function colorEstadoProyecto(estado: string) {
  switch (estado) {
    case "EN_VALORACION":
    case "SCOUTING":
    case "PRESELECCIONADA":
      return "bg-[#e6edf7] text-[#3d5d84]";
    case "PROPUESTA":
      return "bg-[#f4f0dc] text-[#806b2f]";
    case "PERMISO_SOLICITADO":
    case "TRAMITANDO_PERMISO":
      return "bg-[#f9e9df] text-[#a24e32]";
    case "APROBADA":
    case "CONFIRMADA":
      return "bg-[#e5f0e7] text-[#38684a]";
    case "DESCARTADA":
      return "bg-[#ececea] text-[#666a64]";
    default:
      return "bg-[#f0f2ed] text-[#5d675b]";
  }
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function obtenerAzimutSolar(latitud: number, longitud: number) {
  // suncalc 2.x ya devuelve el azimut en grados desde el norte (sentido horario).
  const posicion = SunCalc.getPosition(new Date(), latitud, longitud);
  const azimut = ((posicion.azimuth % 360) + 360) % 360;
  const cardinales = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  return `${azimut.toFixed(0)}° (${cardinales[Math.round(azimut / 45) % cardinales.length]})`;
}

function ExploradorInterno({
  localizaciones,
  proyectos: proyectosServidor,
  usuario,
}: {
  localizaciones: Localizacion[];
  proyectos: ProyectoCatalogo[];
  usuario: { nombre: string; rol: string } | null;
}) {
  const router = useRouter();
  const { t, idioma, setIdioma, locale } = useIdioma();
  const puedeGestionar = puedeGestionarLocalizaciones(usuario?.rol);

  // Estados de vista móvil y utilidades en campo
  const [vistaMovil, setVistaMovil] = useState<"mapa" | "lista">("mapa");
  const [mostrarFiltrosMovil, setMostrarFiltrosMovil] = useState(false);
  const [posicionGps, setPosicionGps] = useState<{ lat: number; lng: number } | null>(null);
  const [obteniendoGps, setObteniendoGps] = useState(false);
  const camaraInputRef = useRef<HTMLInputElement | null>(null);

  const [camionesPesados, setCamionesPesados] = useState(0);
  const [camionesMedios, setCamionesMedios] = useState(0);
  const [furgonetas, setFurgonetas] = useState(0);
  const [guardandoReserva, setGuardandoReserva] = useState(false);
  const [mensajeReserva, setMensajeReserva] = useState("");
  const [proyectosLocales, setProyectosLocales] = useState<ProyectoCatalogo[]>([]);
  // Proyectos asignados por localización (anulan las asignaciones del servidor).
  const [asignacionesLocales, setAsignacionesLocales] = useState<Record<string, string[]>>({});
  const proyectos = useMemo(
    () => [...proyectosServidor, ...proyectosLocales],
    [proyectosServidor, proyectosLocales],
  );
  const [localizacionesNuevas, setLocalizacionesNuevas] = useState<Localizacion[]>([]);
  // Cambios hechos con "Editar localización" (y fotos/datos locales de las altas), guardados en el navegador.
  const [edicionesLocales, setEdicionesLocales] = useState<Record<string, Partial<Localizacion>>>({});
  const localizacionesCatalogo = useMemo(
    () =>
      [
        ...localizaciones,
        ...localizacionesNuevas.filter(
          (nueva) => !localizaciones.some((localizacion) => localizacion.id === nueva.id),
        ),
      ]
        .map((localizacion) =>
          edicionesLocales[localizacion.id] ? { ...localizacion, ...edicionesLocales[localizacion.id] } : localizacion,
        )
        .map((localizacion) => {
          const ids = asignacionesLocales[localizacion.id];
          if (!ids) return localizacion;
          const asignaciones = ids.flatMap((proyectoId) => {
            const existente = localizacion.asignaciones.find((asignacion) => asignacion.proyectoId === proyectoId);
            if (existente) return [existente];
            const proyecto = proyectos.find((item) => item.id === proyectoId);
            return proyecto
              ? [
                  {
                    id: `local-asig-${localizacion.id}-${proyectoId}`,
                    proyectoId,
                    localizacionId: localizacion.id,
                    estadoScouting: "EN_VALORACION",
                    diasRodajeEstimados: null,
                    notasProduccion: null,
                    proyecto: { id: proyecto.id, nombre: proyecto.nombre, tipo: proyecto.tipo },
                  },
                ]
              : [];
          });
          return { ...localizacion, asignaciones };
        }),
    [asignacionesLocales, edicionesLocales, localizaciones, localizacionesNuevas, proyectos],
  );
  const basesCercanas = useMemo(() => {
    const mapa = new Map<string, { nombre: string; km: number } | null>();
    for (const localizacion of localizacionesCatalogo) {
      if (!localizacion.espacioBaseProd) mapa.set(localizacion.id, baseMasCercana(localizacion, localizacionesCatalogo));
    }
    return mapa;
  }, [localizacionesCatalogo]);
  const textoBaseCercana = (localizacion: Localizacion) => {
    if (localizacion.espacioBaseProd) return null;
    const base = basesCercanas.get(localizacion.id);
    return base ? `Base más cercana: ${base.nombre} (~${formatearKm(base.km)})` : "Sin base de producción en el catálogo";
  };
  const [busqueda, setBusqueda] = useState("");
  const [filtroProduccionActivo, setFiltroProduccionActivo] = useState<string | null>(null);
  const [zonaId, setZonaId] = useState<string>(ZONA_CAM.id);
  const [presetActivo, setPresetActivo] = useState<string | null>(null);
  const [ambitoBusqueda, setAmbitoBusqueda] = useState<AmbitoBusqueda>("todo");
  const [resultadosInternet, setResultadosInternet] = useState<ResultadoInternet[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [errorInternet, setErrorInternet] = useState("");
  const [erroresGuardado, setErroresGuardado] = useState<Record<string, string>>({});
  const [idsGuardando, setIdsGuardando] = useState<string[]>([]);
  const [idsAñadidos, setIdsAñadidos] = useState<string[]>([]);
  const [soloZbedep, setSoloZbedep] = useState(false);
  const [soloBase, setSoloBase] = useState(false);
  const [estadosLocales, setEstadosLocales] = useState<Record<string, string>>({});
  const [menuEstadoId, setMenuEstadoId] = useState<string | null>(null);
  // Pestaña visible de la ficha lateral (vuelve a "Técnica y Logística" al cambiar de localización).
  const [pestanaFicha, setPestanaFicha] = useState<{ id: string; pestana: PestanaFicha }>({ id: "", pestana: "tecnica" });
  // Subida rápida de foto de portada (se guarda en este navegador, como el resto de ediciones locales).
  const inputFotoRapidaRef = useRef<HTMLInputElement | null>(null);
  const fotoRapidaDestinoRef = useRef<string | null>(null);
  const [subiendoFotoId, setSubiendoFotoId] = useState<string | null>(null);
  const [modalComparar, setModalComparar] = useState(false);
  const [localizacionEditando, setLocalizacionEditando] = useState<Localizacion | null>(null);
  const [modalRuta, setModalRuta] = useState(false);
  const [documentoActivo, setDocumentoActivo] = useState<{ id: string; pestana: PestanaDocumento } | null>(null);
  const [menuBackup, setMenuBackup] = useState(false);
  const inputImportarRef = useRef<HTMLInputElement | null>(null);
  const [guardandoFormulario, setGuardandoFormulario] = useState(false);
  const [gestionLocal, setGestionLocal] = useState<Record<string, Partial<GestionLocalizacion>>>({});
  const [ocultarImportes, setOcultarImportes] = useState(false);
  const [incluirChecklist, setIncluirChecklist] = useState(true);
  const [notasJefatura, setNotasJefatura] = useState<Record<string, string>>({});
  const [logSinZbedep, setLogSinZbedep] = useState(false);
  const [logGalibo4, setLogGalibo4] = useState(false);
  const [logConAgua, setLogConAgua] = useState(false);
  const [potenciaMinima, setPotenciaMinima] = useState("");
  const [localizacionActivaId, setLocalizacionActivaId] = useState<string | null>(null);
  const [localizacionEnfocadaId, setLocalizacionEnfocadaId] = useState<string | null>(null);
  const [localizacionResaltadaId, setLocalizacionResaltadaId] = useState<string | null>(null);
  const [solicitudFocoMapa, setSolicitudFocoMapa] = useState(0);
  const [modalNuevaLocalizacion, setModalNuevaLocalizacion] = useState(false);
  const [modalNuevoProyecto, setModalNuevoProyecto] = useState(false);
  const [modalCalculadora, setModalCalculadora] = useState(false);
  const [modalPanelProyecto, setModalPanelProyecto] = useState(false);
  const [capturaRapida, setCapturaRapida] = useState(false);
  const { vista, fijarVista } = useVistaPantalla();
  const enLinea = useEnLinea();
  const atajoBuscador = useSyncExternalStore(sinSuscripcion, etiquetaAtajoCliente, etiquetaAtajoServidor);
  const buscadorCabeceraRef = useRef<HTMLInputElement | null>(null);
  const buscadorPanelRef = useRef<HTMLInputElement | null>(null);
  const [presupuestosPrevistos, setPresupuestosPrevistos] = useState<Record<string, number>>({});
  // Los avisos son toasts flotantes (ToastContext); setNotificacion conserva su nombre para los llamadores existentes.
  const { avisar } = useToast();
  const setNotificacion = useCallback((mensaje: string) => avisar(mensaje), [avisar]);
  const { oscuro, fijarOscuro } = useTemaOscuro();
  const [proyectoActivoId, setProyectoActivoId] = useState("todos");
  const [localizacionesSeleccionadas, setLocalizacionesSeleccionadas] = useState<string[]>([]);
  const [almacenCargado, setAlmacenCargado] = useState(false);
  const [dossierLocalizaciones, setDossierLocalizaciones] = useState<Localizacion[] | null>(null);

  // Incorpora un volcado (localStorage o copia .json): lo recibido prevalece en caso de conflicto.
  const fusionarAlmacen = useCallback((datos: Partial<AlmacenLocal>) => {
    if (datos.estados) setEstadosLocales((actual) => ({ ...actual, ...datos.estados }));
    if (datos.notas) setNotasJefatura((actual) => ({ ...actual, ...datos.notas }));
    if (datos.gestion) {
      const gestionNueva = datos.gestion;
      setGestionLocal((actual) => {
        const copia = { ...actual };
        for (const [id, valores] of Object.entries(gestionNueva)) copia[id] = { ...copia[id], ...valores };
        return copia;
      });
    }
    if (datos.ediciones) {
      const edicionesNuevas = datos.ediciones;
      setEdicionesLocales((actual) => {
        const copia = { ...actual };
        for (const [id, valores] of Object.entries(edicionesNuevas)) copia[id] = { ...copia[id], ...valores };
        return copia;
      });
    }
    if (datos.asignaciones) setAsignacionesLocales((actual) => ({ ...actual, ...datos.asignaciones }));
    if (datos.presupuestos) setPresupuestosPrevistos((actual) => ({ ...actual, ...datos.presupuestos }));
    if (datos.nuevas) {
      const nuevas = datos.nuevas;
      setLocalizacionesNuevas((actual) => fusionarPorId(actual, nuevas));
    }
    if (datos.proyectos) {
      const proyectosNuevos = datos.proyectos;
      setProyectosLocales((actual) => fusionarPorId(actual, proyectosNuevos));
    }
    if (datos.seleccion) {
      const seleccion = datos.seleccion;
      setLocalizacionesSeleccionadas((actual) => Array.from(new Set([...actual, ...seleccion])));
    }
  }, []);

  // Restaura los cambios guardados en este navegador (solo en cliente, tras hidratar).
  useEffect(() => {
    try {
      const bruto = window.localStorage.getItem(CLAVE_ALMACEN);
      if (bruto) fusionarAlmacen(leerAlmacen(JSON.parse(bruto)));
      // Migra el presupuesto previsto guardado con la clave antigua, si existe.
      const antiguo = window.localStorage.getItem(CLAVE_PRESUPUESTO_ANTIGUA);
      if (antiguo) {
        const presupuestos = JSON.parse(antiguo) as unknown;
        if (esMapaDeImportes(presupuestos)) fusionarAlmacen({ presupuestos });
        window.localStorage.removeItem(CLAVE_PRESUPUESTO_ANTIGUA);
      }
    } catch {
      // Almacenamiento no disponible o datos corruptos: se arranca con el catálogo por defecto.
    }
    setAlmacenCargado(true);
  }, [fusionarAlmacen]);

  useEffect(() => {
    if (!almacenCargado) return;
    try {
      const datos: AlmacenLocal = {
        proyectos: proyectosLocales,
        asignaciones: asignacionesLocales,
        ediciones: edicionesLocales,
        gestion: gestionLocal,
        estados: estadosLocales,
        notas: notasJefatura,
        nuevas: localizacionesNuevas,
        seleccion: localizacionesSeleccionadas,
        presupuestos: presupuestosPrevistos,
      };
      window.localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(datos));
    } catch {
      setNotificacion("No se pudo guardar en este navegador: el almacenamiento está lleno. Reduce el número de fotos.");
    }
  }, [almacenCargado, asignacionesLocales, edicionesLocales, estadosLocales, gestionLocal, notasJefatura, localizacionesNuevas, localizacionesSeleccionadas, presupuestosPrevistos, proyectosLocales, setNotificacion]);

  // ---------- Supabase: catálogo compartido en tiempo real (si no está configurado, no hace nada) ----------
  // Se sincronizan las localizaciones con cambios o altas locales; el resto sigue viniendo de la base de datos principal.
  const registrosSync = useMemo<RegistroSync[]>(() => {
    if (!supabaseConfigurado) return [];
    const ids = new Set<string>([
      ...Object.keys(edicionesLocales),
      ...Object.keys(gestionLocal),
      ...Object.keys(estadosLocales),
      ...Object.keys(notasJefatura),
      ...localizacionesNuevas.map((localizacion) => localizacion.id),
    ]);
    const salida: RegistroSync[] = [];
    for (const id of ids) {
      const localizacion = localizacionesCatalogo.find((item) => item.id === id);
      if (!localizacion) continue;
      salida.push({
        id,
        fila: localizacionAFila(localizacion, gestionLocal[id], estadosLocales[id] ?? localizacion.estado, notasJefatura[id]),
      });
    }
    return salida;
  }, [edicionesLocales, estadosLocales, gestionLocal, localizacionesCatalogo, localizacionesNuevas, notasJefatura]);

  const aplicarFilasRemotas = (filas: FilaLocation[]) => {
    for (const fila of filas) {
      const { ficha, gestion, estado, notas } = datosDesdeFila(fila);
      const id = fila.id;
      const base = localizaciones.find((localizacion) => localizacion.id === id);

      if (base) {
        // Las fotos sin URL remota (rutas locales del servidor) se conservan junto a las de Storage.
        const fotosLocales = base.fotos.filter((foto) => !esFotoSincronizable(foto));
        setEdicionesLocales((actuales) => ({
          ...actuales,
          [id]: {
            ...actuales[id],
            ...ficha,
            fotos: fila.photos.length > 0 ? [...fila.photos, ...fotosLocales] : (actuales[id]?.fotos ?? base.fotos),
          },
        }));
      } else {
        const proyectoValido = fila.project_id !== null && proyectos.some((proyecto) => proyecto.id === fila.project_id);
        setLocalizacionesNuevas((actuales) => {
          const previa = actuales.find((localizacion) => localizacion.id === id);
          const nueva = { ...localizacionDesdeFila(fila), ...(previa ? { asignaciones: previa.asignaciones } : {}) };
          return previa ? actuales.map((localizacion) => (localizacion.id === id ? nueva : localizacion)) : [nueva, ...actuales];
        });
        setEdicionesLocales((actuales) => ({ ...actuales, [id]: { ...actuales[id], ...ficha } }));
        if (proyectoValido) {
          setAsignacionesLocales((actuales) => (actuales[id] ? actuales : { ...actuales, [id]: [fila.project_id as string] }));
        }
      }
      setGestionLocal((actuales) => ({ ...actuales, [id]: { ...actuales[id], ...gestion } }));
      setEstadosLocales((actuales) => ({ ...actuales, [id]: estado }));
      setNotasJefatura((actuales) => ({ ...actuales, [id]: notas }));
    }
  };

  const eliminarFilaRemota = (id: string) => {
    const sin = <T,>(registro: Record<string, T>) => {
      const copia = { ...registro };
      delete copia[id];
      return copia;
    };
    setLocalizacionesNuevas((actuales) => actuales.filter((localizacion) => localizacion.id !== id));
    setEdicionesLocales(sin);
    setGestionLocal(sin);
    setEstadosLocales(sin);
    setNotasJefatura(sin);
    setAsignacionesLocales(sin);
    setLocalizacionActivaId((activa) => (activa === id ? null : activa));
  };

  // Las fotos base64 se suben a Storage y se sustituyen por su URL pública (ahorra además espacio en localStorage).
  const sustituirFotosSubidas = (id: string, urls: string[]) => {
    const localizacion = localizacionesCatalogo.find((item) => item.id === id);
    if (!localizacion) return;
    setEdicionesLocales((actuales) => {
      const actuales_fotos = actuales[id]?.fotos ?? localizacion.fotos;
      return { ...actuales, [id]: { ...actuales[id], fotos: [...urls, ...actuales_fotos.filter((foto) => !esFotoSincronizable(foto))] } };
    });
  };

  const sincronizacion = useSupabaseSync({
    activo: almacenCargado,
    puedeEscribir: puedeGestionar,
    registros: registrosSync,
    alRecibir: aplicarFilasRemotas,
    alEliminar: eliminarFilaRemota,
    alSubirFotos: sustituirFotosSubidas,
    avisar,
  });

  // Descarta de la selección restaurada las localizaciones que ya no existen en el catálogo.
  useEffect(() => {
    if (!almacenCargado) return;
    setLocalizacionesSeleccionadas((actuales) => {
      const validas = actuales.filter((id) => localizacionesCatalogo.some((localizacion) => localizacion.id === id));
      return validas.length === actuales.length ? actuales : validas;
    });
  }, [almacenCargado, localizacionesCatalogo]);

  useEffect(() => {
    if (modalComparar && (localizacionesSeleccionadas.length < 2 || localizacionesSeleccionadas.length > 3)) {
      setModalComparar(false);
    }
  }, [modalComparar, localizacionesSeleccionadas.length]);

  const actualizarGestion = (id: string, cambios: Partial<GestionLocalizacion>) =>
    setGestionLocal((actual) => ({ ...actual, [id]: { ...actual[id], ...cambios } }));

  const exportarCopia = () => {
    const datos: AlmacenLocal = {
      proyectos: proyectosLocales,
      asignaciones: asignacionesLocales,
      ediciones: edicionesLocales,
      gestion: gestionLocal,
      estados: estadosLocales,
      notas: notasJefatura,
      nuevas: localizacionesNuevas,
      seleccion: localizacionesSeleccionadas,
      presupuestos: presupuestosPrevistos,
    };
    const contenido = JSON.stringify({ app: "locamad", version: 1, exportadoEn: new Date().toISOString(), datos }, null, 2);
    const url = URL.createObjectURL(new Blob([contenido], { type: "application/json" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `locamad-copia-${new Date().toISOString().slice(0, 10)}.json`;
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMenuBackup(false);
    setNotificacion("Copia de seguridad exportada con éxito.");
  };

  const importarCopia = async (archivo: File) => {
    setMenuBackup(false);
    try {
      const datos = leerAlmacen(JSON.parse(await archivo.text()));
      if (Object.keys(datos).length === 0) {
        setNotificacion("El archivo no parece una copia de LocaMad.");
        return;
      }
      if (!window.confirm("Se fusionará la copia con tus datos actuales (lo importado prevalece si hay conflictos). ¿Continuar?")) {
        return;
      }
      fusionarAlmacen(datos);
      setNotificacion("Copia importada y fusionada con tus datos.");
    } catch {
      setNotificacion("No se pudo leer el archivo: no es un JSON válido.");
    }
  };

  const datosDocumentoDe = (localizacion: Localizacion): DatosDocumento => {
    const desglose = parseDesgloseVehiculos(localizacion.desgloseVehiculos);
    const proyectoDocumento =
      proyectoActivoId !== "todos"
        ? proyectos.find((proyecto) => proyecto.id === proyectoActivoId)
        : proyectos.find((proyecto) => proyecto.id === localizacion.asignaciones[0]?.proyectoId);
    const afeccion = localizacion.afeccionTrafico ?? "";
    const corte: CorteDocumento = /total/i.test(afeccion) ? "total" : /corte|intermitente/i.test(afeccion) ? "intermitente" : "ninguno";
    return {
      nombre: localizacion.nombre,
      direccion: localizacion.direccion,
      distrito: localizacion.distritoBarrio ?? "",
      municipio: localizacion.municipio,
      latitud: localizacion.latitud,
      longitud: localizacion.longitud,
      zbedepCentro: localizacion.esZbedepCentro,
      galiboM: localizacion.galiboCamionesM,
      baseEnSet: localizacion.espacioBaseProd,
      vehiculos: desglose
        ? [
            { etiqueta: "Camiones pesados / grupos electrógenos en camión", cantidad: desglose.camionesPesados, metrosUnidad: null },
            { etiqueta: "Camiones medios / tráileres de vestuario y maquillaje", cantidad: desglose.camionesMedios, metrosUnidad: null },
            { etiqueta: "Furgonetas técnicas", cantidad: desglose.furgonetas, metrosUnidad: null },
          ]
        : [],
      metrosNetos: null,
      margenM: desglose && desglose.margenManiobraM > 0 ? desglose.margenManiobraM : null,
      metrosTotales: localizacion.metrosLineales ?? (desglose ? calcularMetrosLineales(desglose) : 0),
      categoriaFiscal: gestionLocal[localizacion.id]?.categoriaFiscal ?? categoriaFiscalPorDistrito(localizacion),
      jornadas: 1,
      corte,
      afeccion: "calzada",
      proyecto: proyectoDocumento?.nombre ?? "",
      productora: proyectoDocumento?.productora ?? "",
    };
  };

  const crearProyectoLocal = (datos: Pick<ProyectoCatalogo, "nombre" | "productora" | "estado">) => {
    const proyecto: ProyectoCatalogo = {
      id: `local-proj-${Date.now().toString(36)}`,
      tipo: "LOCAL",
      ...datos,
    };
    setProyectosLocales((actuales) => [...actuales, proyecto]);
    setModalNuevoProyecto(false);
    setProyectoActivoId(proyecto.id);
    setLocalizacionActivaId(null);
    setNotificacion(`Proyecto «${proyecto.nombre}» creado.`);
  };

  const alternarProyectoEnLocalizacion = (localizacion: Localizacion, proyectoId: string) => {
    const actuales = localizacion.asignaciones.map((asignacion) => asignacion.proyectoId);
    const siguientes = actuales.includes(proyectoId)
      ? actuales.filter((id) => id !== proyectoId)
      : [...actuales, proyectoId];
    setAsignacionesLocales((anteriores) => ({ ...anteriores, [localizacion.id]: siguientes }));
  };

  const fijarVerificacion = (id: string, nivel: (typeof NIVELES_VERIFICACION)[number]["id"]) =>
    actualizarGestion(id, nivel === "verificado" ? { verificacion: nivel, estimado: false } : { verificacion: nivel });

  const alternarChecklist = (id: string, itemId: string) =>
    setGestionLocal((actual) => {
      const marcadas = checklistMarcada(actual[id]?.checklist);
      const siguientes = marcadas.includes(itemId) ? marcadas.filter((marcada) => marcada !== itemId) : [...marcadas, itemId];
      return { ...actual, [id]: { ...actual[id], checklist: siguientes } };
    });

  const restaurarCatalogoOriginal = () => {
    if (
      !window.confirm(
        "¿Restaurar el catálogo original? Se borrarán los estados, notas, selección y localizaciones guardados en este navegador.",
      )
    ) {
      return;
    }
    try {
      window.localStorage.removeItem(CLAVE_ALMACEN);
      window.localStorage.removeItem(CLAVE_PRESUPUESTO_ANTIGUA);
      window.localStorage.removeItem(CLAVE_FIRMAS_SUPABASE);
    } catch {
      // Se ignora.
    }
    setPresupuestosPrevistos({});
    setEstadosLocales({});
    setProyectosLocales([]);
    setAsignacionesLocales({});
    setProyectoActivoId("todos");
    setEdicionesLocales({});
    setGestionLocal({});
    setNotasJefatura({});
    setLocalizacionesNuevas([]);
    setLocalizacionesSeleccionadas([]);
    setIdsAñadidos([]);
    setLocalizacionActivaId(null);
    setNotificacion("Catálogo original restaurado.");
  };
  const secuenciaBusqueda = useRef(0);
  const localizacionEnfocadaRef = useRef<string | null>(null);

  const enfocarLocalizacion = useCallback((id: string) => {
    if (localizacionEnfocadaRef.current === id) return;
    localizacionEnfocadaRef.current = id;
    setLocalizacionEnfocadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
  }, []);

  // Al abrir la ficha lateral no se desplaza el listado: conserva la posición de scroll del usuario.
  const omitirScrollListaRef = useRef(false);

  const seleccionarLocalizacion = useCallback((id: string) => {
    omitirScrollListaRef.current = true;
    localizacionEnfocadaRef.current = id;
    setLocalizacionActivaId(id);
    setLocalizacionEnfocadaId(id);
    setLocalizacionResaltadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
  }, []);

  const seleccionarPinMapa = useCallback((id: string) => {
    enfocarLocalizacion(id);
    setLocalizacionResaltadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
  }, [enfocarLocalizacion]);

  // Manejador de geolocalización GPS
  const activarGpsEnCampo = () => {
    if (!navigator.geolocation) {
      setNotificacion("Tu dispositivo no soporta geolocalización.");
      return;
    }
    setObteniendoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        localizacionEnfocadaRef.current = "gps-posicion-usuario";
        setPosicionGps(coords);
        setLocalizacionEnfocadaId("gps-posicion-usuario");
        setVistaMovil("mapa");
        setObteniendoGps(false);
        setNotificacion("Ubicación GPS fijada en el mapa.");
        setSolicitudFocoMapa((s) => s + 1);
      },
      (error) => {
        setObteniendoGps(false);
        setNotificacion(`Error GPS: ${error.message}`);
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  useEffect(() => {
    const query = busqueda.trim();
    const sequence = ++secuenciaBusqueda.current;

    if ((!query && !presetActivo) || ambitoBusqueda === "catalogo") {
      setResultadosInternet([]);
      setBuscando(false);
      setErrorInternet("");
      return;
    }

    const controller = new AbortController();
    setBuscando(true);
    setErrorInternet("");
    setResultadosInternet([]);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ zona: zonaId });
        if (query) params.set("q", query);
        else if (presetActivo) params.set("preset", presetActivo);
        const response = await fetch(`/api/scouting/search?${params}`, {
          signal: controller.signal,
        });
        const data = (await response.json()) as {
          results?: ResultadoInternet[];
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "No se pudo buscar en internet.");
        if (sequence === secuenciaBusqueda.current) {
          setResultadosInternet(data.results ?? []);
        }
      } catch (error) {
        if (controller.signal.aborted || sequence !== secuenciaBusqueda.current) return;
        setErrorInternet(
          error instanceof Error ? error.message : "No se pudo buscar en internet.",
        );
      } finally {
        if (sequence === secuenciaBusqueda.current) setBuscando(false);
      }
    }, 1100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [ambitoBusqueda, busqueda, presetActivo, zonaId]);

  const añadirAlCatalogo = async (lugar: ResultadoInternet) => {
    if (!puedeGestionar || idsGuardando.includes(lugar.id)) return;
    const duplicadosInternet = buscarDuplicados(
      { nombre: lugar.nombre, direccion: lugar.direccion, latitud: lugar.lat, longitud: lugar.lng },
      localizacionesCatalogo,
    );
    if (
      duplicadosInternet.length > 0 &&
      !window.confirm(`Posible duplicado en tu catálogo:\n${resumenDuplicados(duplicadosInternet)}\n\n¿Guardar de todos modos?`)
    ) {
      return;
    }
    setIdsGuardando((actuales) => [...actuales, lugar.id]);
    setErroresGuardado((actuales) => {
      const siguientes = { ...actuales };
      delete siguientes[lugar.id];
      return siguientes;
    });

    const estimacion = estimarDatosTecnicos(lugar.tipoEspacio, lugar.nombre);

    try {
      const response = await fetch("/api/localizaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: lugar.nombre,
          direccion: lugar.direccion,
          municipio: lugar.municipio || "Madrid",
          distritoBarrio: lugar.distritoBarrio,
          sinCalle: lugar.sinCalle === true,
          tipoEspacio: lugar.tipoEspacio,
          latitud: lugar.lat,
          longitud: lugar.lng,
          potenciaElectricaKw: estimacion?.potenciaElectricaKw ?? null,
          galiboCamionesM: estimacion?.galiboCamionesM ?? null,
          espacioBaseProd: estimacion?.espacioBaseProd ?? false,
          tomaAgua: estimacion?.tomaAgua ?? false,
        }),
      });
      const data = (await response.json()) as {
        localizacion?: Localizacion;
        creada?: boolean;
        error?: string;
      };
      if (!response.ok || !data.localizacion) {
        throw new Error(data.error || "No se pudo guardar la localización.");
      }

      const localizacionGuardada = data.localizacion;
      if (estimacion && data.creada) {
        // Marca los valores como estimados hasta que se revisen con "Editar localización".
        setGestionLocal((actual) => ({
          ...actual,
          [localizacionGuardada.id]: { ...actual[localizacionGuardada.id], estimado: true, ambito: estimacion.ambito },
        }));
      }
      setLocalizacionesNuevas((actuales) =>
        actuales.some((localizacion) => localizacion.id === localizacionGuardada.id)
          ? actuales
          : [localizacionGuardada, ...actuales],
      );
      setIdsAñadidos((actuales) => [...actuales, lugar.id]);
      setNotificacion(
        data.creada ? "Localización añadida al catálogo." : "Esta localización ya estaba en tu catálogo.",
      );
    } catch (error) {
      setErroresGuardado((actuales) => ({
        ...actuales,
        [lugar.id]: error instanceof Error ? error.message : "No se pudo guardar la localización.",
      }));
    } finally {
      setIdsGuardando((actuales) => actuales.filter((id) => id !== lugar.id));
    }
  };

  const termino = normalizar(busqueda.trim());
  const filtroProduccion = filtrosProduccion.find(
    (filtro) => filtro.id === filtroProduccionActivo,
  );
  const minimoKw = potenciaMinima === "" ? null : Number(potenciaMinima);
  const filtradas = useMemo(
    () => localizacionesCatalogo.filter((localizacion) => {
      const texto = normalizar(
        `${localizacion.nombre} ${localizacion.tipoEspacio} ${localizacion.estilo ?? ""} ${localizacion.direccion} ${localizacion.municipio} ${localizacion.distritoBarrio ?? ""}`,
      );

      return (
        ambitoBusqueda !== "internet" &&
        (!termino || texto.includes(termino)) &&
        (!filtroProduccion ||
          filtroProduccion.terminos.some((palabra) => texto.includes(normalizar(palabra)))) &&
        (!soloZbedep || localizacion.esZbedepCentro) &&
        (!soloBase || localizacion.espacioBaseProd) &&
        (!logSinZbedep || !localizacion.esZbedepCentro) &&
        (!logGalibo4 || localizacion.galiboCamionesM == null || localizacion.galiboCamionesM >= 4) &&
        (!logConAgua || localizacion.tomaAgua) &&
        (proyectoActivoId === "todos" ||
          localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId)) &&
        (minimoKw === null || (localizacion.potenciaElectricaKw ?? 0) >= minimoKw)
      );
    }),
    [
      ambitoBusqueda,
      filtroProduccion,
      localizacionesCatalogo,
      logConAgua,
      logGalibo4,
      logSinZbedep,
      minimoKw,
      proyectoActivoId,
      soloBase,
      soloZbedep,
      termino,
    ],
  );

  const localizacionActiva = useMemo(
    () => localizacionesCatalogo.find((localizacion) => localizacion.id === localizacionActivaId),
    [localizacionesCatalogo, localizacionActivaId],
  );

  useEffect(() => {
    if (!localizacionActiva) return;
    const desglose = parseDesgloseVehiculos(localizacionActiva.desgloseVehiculos);
    setCamionesPesados(desglose?.camionesPesados ?? 0);
    setCamionesMedios(desglose?.camionesMedios ?? 0);
    setFurgonetas(desglose?.furgonetas ?? 0);
    setMensajeReserva("");
  }, [localizacionActiva]);

  const guardarReserva = async () => {
    if (!localizacionActiva || !puedeGestionar || guardandoReserva) return;
    setGuardandoReserva(true);
    setMensajeReserva("");
    try {
      const datosActuales = normalizarDatosLogistica(localizacionActiva);
      const resultado = await actualizarLogisticaLocalizacion(localizacionActiva.id, {
        ...datosActuales,
        desgloseVehiculos: {
          camionesPesados,
          camionesMedios,
          furgonetas,
          margenManiobraM: 0,
        },
      });
      setMensajeReserva(resultado.message);
      if (resultado.status === "success") router.refresh();
    } catch (error) {
      console.error("Could not save location space reservation from the scouting panel.", error);
      setMensajeReserva("No se pudo guardar la reserva de espacio.");
    } finally {
      setGuardandoReserva(false);
    }
  };

  const enCentro = useMemo(
    () => localizacionesCatalogo.filter((localizacion) => localizacion.esZbedepCentro).length,
    [localizacionesCatalogo],
  );
  const conBase = useMemo(
    () => localizacionesCatalogo.filter((localizacion) => localizacion.espacioBaseProd).length,
    [localizacionesCatalogo],
  );

  const elementosMapa = useMemo(() => {
    const elementos = filtradas.map((localizacion) => ({
      id: localizacion.id,
      nombre: localizacion.nombre,
      latitud: localizacion.latitud,
      longitud: localizacion.longitud,
      esZbedepCentro: localizacion.esZbedepCentro,
      esZbe: localizacion.esZbe,
      distritoBarrio: localizacion.distritoBarrio,
      tipoEspacio: localizacion.tipoEspacio,
      fotoPortada: localizacion.fotos[0] ?? null,
      estadoProyecto: (
        proyectoActivoId === "todos"
          ? localizacion.asignaciones[0]
          : localizacion.asignaciones.find((asignacion) => asignacion.proyectoId === proyectoActivoId)
      )?.estadoScouting ?? null,
    }));

    if (posicionGps) {
      elementos.push({
        id: "gps-posicion-usuario",
        nombre: "📍 Tu ubicación actual (GPS)",
        latitud: posicionGps.lat,
        longitud: posicionGps.lng,
        esZbedepCentro: false,
        esZbe: false,
        distritoBarrio: "En campo",
        tipoEspacio: "Posición actual",
        fotoPortada: "",
        estadoProyecto: "CONFIRMADA",
      });
    }

    return elementos;
  }, [filtradas, posicionGps, proyectoActivoId]);

  useEffect(() => {
    if (!localizacionEnfocadaId) return;
    if (omitirScrollListaRef.current) {
      omitirScrollListaRef.current = false;
      return;
    }
    document.getElementById(`localizacion-${localizacionEnfocadaId}`)?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [localizacionEnfocadaId, solicitudFocoMapa]);

  useEffect(() => {
    if (!localizacionResaltadaId) return;
    const timer = window.setTimeout(() => setLocalizacionResaltadaId(null), 2600);
    return () => window.clearTimeout(timer);
  }, [localizacionResaltadaId]);

  const exportarDossierPdf = () => {
    void Promise.all(
      Array.from(
        document.querySelectorAll<HTMLImageElement>(".locamad-dossier-print img"),
      ).map((imagen) => imagen.decode().catch(() => undefined)),
    ).then(() => window.print());
  };

  useEffect(() => {
    if (!dossierLocalizaciones) return;
    const cerrarConEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDossierLocalizaciones(null);
    };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [dossierLocalizaciones]);

  // Escape cierra la capa superior: menú de herramientas, calculadora o, si no hay modales encima, la ficha lateral.
  // Los modales con su propio manejador (ruta, comparador, dossier, presupuesto, formularios) se cierran solos.
  useEffect(() => {
    const alPulsar = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuBackup) {
        setMenuBackup(false);
        return;
      }
      if (modalCalculadora) {
        setModalCalculadora(false);
        return;
      }
      const hayModalEncima =
        modalRuta ||
        modalComparar ||
        modalPanelProyecto ||
        capturaRapida ||
        modalNuevaLocalizacion ||
        modalNuevoProyecto ||
        Boolean(documentoActivo) ||
        Boolean(dossierLocalizaciones) ||
        Boolean(localizacionEditando);
      if (!hayModalEncima && localizacionActiva) setLocalizacionActivaId(null);
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [
    capturaRapida,
    documentoActivo,
    dossierLocalizaciones,
    localizacionActiva,
    localizacionEditando,
    menuBackup,
    modalCalculadora,
    modalComparar,
    modalNuevaLocalizacion,
    modalNuevoProyecto,
    modalPanelProyecto,
    modalRuta,
  ]);

  // ⌘K / Ctrl+K: enfoca el buscador principal (en móvil abre el catálogo y enfoca su buscador).
  useEffect(() => {
    const alPulsar = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setMenuBackup(false);
      setLocalizacionActivaId(null);
      const cabecera = buscadorCabeceraRef.current;
      if (cabecera && cabecera.offsetParent !== null) {
        cabecera.focus();
        cabecera.select();
        return;
      }
      setVistaMovil("lista");
      window.setTimeout(() => {
        buscadorPanelRef.current?.focus();
        buscadorPanelRef.current?.select();
      }, 60);
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  const asignarProyectoEnServidor = async (localizacionId: string, proyectoId: string) => {
    const formulario = new FormData();
    formulario.set("proyectoId", proyectoId);
    formulario.set("estadoScouting", "EN_VALORACION");
    const resultado = await guardarAsignacionProyecto(localizacionId, { status: "idle", message: "" }, formulario);
    return resultado.status === "success";
  };

  const asignacionLocal = (localizacionId: string, proyectoId: string): ProyectoAsignacion | null => {
    const proyecto = proyectos.find((item) => item.id === proyectoId);
    if (!proyecto) return null;
    return {
      id: `local-asig-${localizacionId}-${proyectoId}`,
      proyectoId,
      localizacionId,
      estadoScouting: "EN_VALORACION",
      diasRodajeEstimados: null,
      notasProduccion: null,
      proyecto: { id: proyecto.id, nombre: proyecto.nombre, tipo: proyecto.tipo },
    };
  };

  const guardarFormulario = async (resultado: ResultadoFormularioLocalizacion, opciones?: { rapido?: boolean }) => {
    if (guardandoFormulario) return;
    setGuardandoFormulario(true);
    try {
      const { datos, gestion, estado, proyectoId, notasJefatura: notas } = resultado;

      if (localizacionEditando) {
        const id = localizacionEditando.id;
        const esLocal = id.startsWith("local-");
        setEdicionesLocales((actuales) => ({ ...actuales, [id]: datos }));
        setGestionLocal((actuales) => ({ ...actuales, [id]: { ...actuales[id], ...gestion } }));
        setEstadosLocales((actuales) => ({ ...actuales, [id]: estado }));
        setNotasJefatura((actuales) => ({ ...actuales, [id]: notas }));
        let aviso = "Ficha guardada.";
        const proyectoLocal = Boolean(proyectoId?.startsWith("local-proj"));
        if (proyectoId && !localizacionEditando.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoId)) {
          if (proyectoLocal) {
            const base = localizacionEditando.asignaciones.map((asignacion) => asignacion.proyectoId);
            setAsignacionesLocales((anteriores) => ({ ...anteriores, [id]: [...base, proyectoId] }));
          } else if (esLocal) {
            const asignacion = asignacionLocal(id, proyectoId);
            if (asignacion) {
              setLocalizacionesNuevas((actuales) =>
                actuales.map((item) => (item.id === id ? { ...item, asignaciones: [...item.asignaciones, asignacion] } : item)),
              );
            }
          } else if (await asignarProyectoEnServidor(id, proyectoId)) {
            router.refresh();
          } else {
            aviso = "Cambios guardados, pero no se pudo asignar el proyecto.";
          }
        }
        setLocalizacionEditando(null);
        setNotificacion(aviso);
        return;
      }

      const duplicadosAlta = buscarDuplicados(
        { nombre: datos.nombre, direccion: datos.direccion, latitud: datos.latitud, longitud: datos.longitud },
        localizacionesCatalogo,
      );
      if (
        duplicadosAlta.length > 0 &&
        !window.confirm(`Posible duplicado en tu catálogo:\n${resumenDuplicados(duplicadosAlta)}\n\n¿Crear la localización de todos modos?`)
      ) {
        return;
      }

      // Alta: se intenta guardar en la base de datos; si no es posible, queda solo en este navegador.
      let creada: Localizacion | null = null;
      try {
        const respuesta = await fetch("/api/localizaciones", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre: datos.nombre,
            direccion: datos.direccion,
            municipio: datos.municipio,
            distritoBarrio: datos.distritoBarrio,
            tipoEspacio: datos.tipoEspacio,
            estilo: datos.estilo,
            latitud: datos.latitud,
            longitud: datos.longitud,
            potenciaElectricaKw: datos.potenciaElectricaKw,
            galiboCamionesM: datos.galiboCamionesM,
            espacioBaseProd: datos.espacioBaseProd,
            tomaAgua: datos.tomaAgua,
            esZbedepCentro: datos.esZbedepCentro,
            estado,
          }),
        });
        const cuerpo = (await respuesta.json()) as { localizacion?: Localizacion };
        if (respuesta.ok && cuerpo.localizacion) creada = cuerpo.localizacion;
      } catch {
        creada = null;
      }

      const enServidor = creada !== null;
      const id = creada?.id ?? `local-${Date.now().toString(36)}`;
      const proyectoLocal = Boolean(proyectoId?.startsWith("local-proj"));
      const asignacion = !enServidor && proyectoId && !proyectoLocal ? asignacionLocal(id, proyectoId) : null;
      const localizacion: Localizacion = creada ?? {
        id,
        ...datos,
        titularidad: "Por confirmar",
        aseosDisponibles: false,
        metrosLineales: null,
        desgloseVehiculos: null,
        tipoEstacionamiento: null,
        afeccionTrafico: null,
        notasPermisos: null,
        nivelRuidoDb: null,
        orientacionLuz: null,
        esZbe: datos.esZbedepCentro,
        aparcamientoSer: "LIBRE",
        asignaciones: asignacion ? [asignacion] : [],
        valoracion: 0,
        estado,
        contactos: [],
        permisos: [],
      };

      setLocalizacionesNuevas((actuales) => [localizacion, ...actuales.filter((item) => item.id !== id)]);
      setEdicionesLocales((actuales) => ({ ...actuales, [id]: datos }));
      setGestionLocal((actuales) => ({ ...actuales, [id]: gestion }));
      if (notas.trim()) setNotasJefatura((actuales) => ({ ...actuales, [id]: notas }));
      if (!enServidor) setEstadosLocales((actuales) => ({ ...actuales, [id]: estado }));

      let aviso = enServidor
        ? "Localización creada y guardada en el catálogo."
        : "Localización guardada solo en este navegador (no se pudo guardar en el servidor).";
      if (proyectoId && proyectoLocal) {
        setAsignacionesLocales((anteriores) => ({ ...anteriores, [id]: [proyectoId] }));
      } else if (enServidor && proyectoId && !(await asignarProyectoEnServidor(id, proyectoId))) {
        aviso = "Localización creada, pero no se pudo asignar el proyecto.";
      }

      if (opciones?.rapido) {
        // Captura en calle: se cierra el formulario exprés y se avisa, sin abrir la ficha ni cambiar filtros.
        setCapturaRapida(false);
        setNotificacion(aviso);
        if (enServidor) router.refresh();
        return;
      }

      setModalNuevaLocalizacion(false);
      setBusqueda("");
      setSoloZbedep(false);
      setLogSinZbedep(false);
      setSoloBase(false);
      setPotenciaMinima("");
      setLocalizacionActivaId(id);
      setNotificacion(aviso);
      if (enServidor) router.refresh();
    } finally {
      setGuardandoFormulario(false);
    }
  };

  const estadoActual = (localizacion: Localizacion) => estadosLocales[localizacion.id] ?? localizacion.estado;

  // Datos de una localización para el control de plazos y presupuesto del proyecto.
  const entradaPresupuesto = (localizacion: Localizacion): EntradaPresupuesto => {
    const desglose = parseDesgloseVehiculos(localizacion.desgloseVehiculos);
    const asignacion =
      proyectoActivoId === "todos"
        ? localizacion.asignaciones[0]
        : localizacion.asignaciones.find((item) => item.proyectoId === proyectoActivoId);
    return {
      id: localizacion.id,
      nombre: localizacion.nombre,
      estado: estadoActual(localizacion),
      tipoEspacio: localizacion.tipoEspacio,
      distritoBarrio: localizacion.distritoBarrio,
      esZbedepCentro: localizacion.esZbedepCentro,
      afeccionTrafico: localizacion.afeccionTrafico,
      metrosReserva: localizacion.metrosLineales ?? (desglose ? calcularMetrosLineales(desglose) : 0),
      jornadasAsignadas: asignacion?.diasRodajeEstimados ?? null,
    };
  };

  const cambiarEstado = async (localizacion: Localizacion, nuevoEstado: string) => {
    const anterior = estadoActual(localizacion);
    setMenuEstadoId(null);
    if (nuevoEstado === anterior) return;
    setEstadosLocales((actuales) => ({ ...actuales, [localizacion.id]: nuevoEstado }));
    // Las localizaciones que solo existen en este navegador o en Supabase (altas sin conexión o de otro
    // dispositivo) no están en la base de datos principal: su estado se guarda en local y se sincroniza.
    const soloLocalOSupabase =
      localizacion.id.startsWith("local-") ||
      (supabaseConfigurado && !localizaciones.some((item) => item.id === localizacion.id));
    if (soloLocalOSupabase) return;
    const resultado = await actualizarEstadoLocalizacion(localizacion.id, nuevoEstado);
    if (resultado.status === "error") {
      setEstadosLocales((actuales) => ({ ...actuales, [localizacion.id]: anterior }));
      setNotificacion(resultado.message);
    }
  };

  const hayFiltrosActivos =
    filtroProduccionActivo !== null ||
    soloZbedep ||
    soloBase ||
    potenciaMinima !== "" ||
    logSinZbedep ||
    logGalibo4 ||
    logConAgua;

  const limpiarFiltros = () => {
    setFiltroProduccionActivo(null);
    setSoloZbedep(false);
    setSoloBase(false);
    setPotenciaMinima("");
    setLogSinZbedep(false);
    setLogGalibo4(false);
    setLogConAgua(false);
    setLocalizacionActivaId(null);
  };

  // Un chip por cada filtro aplicado, para quitarlo con un clic sin reabrir menús.
  const chipsActivos: Array<{ id: string; etiqueta: string; quitar: () => void }> = [];
  if (proyectoActivoId !== "todos") {
    const nombreProyecto = proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? "";
    chipsActivos.push({
      id: "proyecto",
      etiqueta: `${t("Proyecto")}: ${nombreProyecto}`,
      quitar: () => {
        setProyectoActivoId("todos");
        setLocalizacionActivaId(null);
      },
    });
  }
  if (busqueda.trim()) {
    chipsActivos.push({ id: "busqueda", etiqueta: `«${busqueda.trim()}»`, quitar: () => { setBusqueda(""); setLocalizacionActivaId(null); } });
  }
  if (ambitoBusqueda !== "catalogo" && zonaId !== ZONA_CAM.id) {
    chipsActivos.push({
      id: "zona",
      etiqueta: zonaId.includes(":") ? zonaId.slice(zonaId.indexOf(":") + 1) : zonaId,
      quitar: () => setZonaId(ZONA_CAM.id),
    });
  }
  if (presetActivo) {
    const preset = PRESETS_TIPOLOGIA.find((item) => item.id === presetActivo);
    chipsActivos.push({ id: "preset", etiqueta: t(preset?.etiqueta ?? presetActivo), quitar: () => setPresetActivo(null) });
  }
  if (filtroProduccionActivo) {
    const filtro = filtrosProduccion.find((item) => item.id === filtroProduccionActivo);
    chipsActivos.push({
      id: "produccion",
      etiqueta: t(filtro?.etiqueta ?? filtroProduccionActivo),
      quitar: () => { setFiltroProduccionActivo(null); setLocalizacionActivaId(null); },
    });
  }
  if (soloZbedep) chipsActivos.push({ id: "zbedep", etiqueta: t("ZBEDEP Centro"), quitar: () => { setSoloZbedep(false); setLocalizacionActivaId(null); } });
  if (soloBase) chipsActivos.push({ id: "base", etiqueta: t("Base prod."), quitar: () => { setSoloBase(false); setLocalizacionActivaId(null); } });
  if (logSinZbedep) chipsActivos.push({ id: "sinzbedep", etiqueta: t("Sin ZBEDEP Centro"), quitar: () => { setLogSinZbedep(false); setLocalizacionActivaId(null); } });
  if (logGalibo4) chipsActivos.push({ id: "galibo", etiqueta: t("Gálibo ≥ 4 m (Camiones)"), quitar: () => { setLogGalibo4(false); setLocalizacionActivaId(null); } });
  if (logConAgua) chipsActivos.push({ id: "agua", etiqueta: t("Con toma de agua"), quitar: () => { setLogConAgua(false); setLocalizacionActivaId(null); } });
  if (potenciaMinima !== "") chipsActivos.push({ id: "potencia", etiqueta: `≥ ${potenciaMinima} kW`, quitar: () => { setPotenciaMinima(""); setLocalizacionActivaId(null); } });

  const quitarTodosLosFiltros = () => {
    limpiarFiltros();
    setBusqueda("");
    setPresetActivo(null);
    setZonaId(ZONA_CAM.id);
    setProyectoActivoId("todos");
  };

  const filtrosLogisticos = [
    { id: "base", etiqueta: "Con base de producción", activo: soloBase, alternar: () => setSoloBase((v) => !v) },
    { id: "zbedep", etiqueta: "Sin ZBEDEP Centro", activo: logSinZbedep,
      alternar: () => {
        setLogSinZbedep((v) => !v);
        setSoloZbedep(false);
      },
    },
    { id: "galibo", etiqueta: "Gálibo ≥ 4 m (Camiones)", activo: logGalibo4, alternar: () => setLogGalibo4((v) => !v) },
    { id: "agua", etiqueta: "Con toma de agua", activo: logConAgua, alternar: () => setLogConAgua((v) => !v) },
  ];


  // Filtros técnicos agrupados en el desplegable "Filtros avanzados".
  const filtrosAvanzadosActivos =
    [logSinZbedep, logGalibo4, logConAgua, potenciaMinima !== "", presetActivo !== null].filter(Boolean).length;

  const chipFiltro = (activo: boolean) =>
    `flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors ${
      activo
        ? "border-[#14362B] bg-[#14362B] text-white"
        : "border-[#E7E5E0] bg-white text-[#4A4842] hover:border-[#14362B]/40"
    }`;

  const descargarCsv = () => {
    const porId = new Map(localizacionesCatalogo.map((localizacion) => [localizacion.id, localizacion]));
    const seleccionadas = localizacionesSeleccionadas
      .map((id) => porId.get(id))
      .filter((localizacion): localizacion is Localizacion => Boolean(localizacion));
    const origen = seleccionadas.length > 0 ? seleccionadas : filtradas;
    if (origen.length === 0) {
      setNotificacion("No hay localizaciones para exportar.");
      return;
    }

    const escaparCelda = (valor: string | number | null | undefined) => {
      let texto = typeof valor === "number" ? String(valor).replace(".", ",") : String(valor ?? "");
      // Evita que Excel interprete celdas de texto como fórmulas.
      if (typeof valor === "string" && /^[=+\-@]/.test(texto)) texto = `'${texto}`;
      return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
    };

    const filas: (string | number | null | undefined)[][] = [
      [
        "ID",
        "Nombre",
        "Estado",
        "Orden en Dossier",
        "Distrito",
        "Dirección",
        "Categoría",
        "ZBEDEP Centro",
        "Potencia (kW)",
        "Gálibo (m)",
        "Base de producción",
        "Base más cercana",
        "Distancia a base (km)",
        "Toma de agua",
        "Plazo estimado de permisos municipales",
        "Notas de jefatura",
        "Tipo SER",
        "ZBE",
        "Contacto",
        "Teléfono",
        "Estado en proyecto",
        "Notas de producción",
        "Grado de verificación",
        "Scouting técnico",
      ],
      ...origen.map((localizacion) => {
        const posicion = localizacionesSeleccionadas.indexOf(localizacion.id);
        const base = localizacion.espacioBaseProd ? null : basesCercanas.get(localizacion.id);
        const { antelacionDias } = calcularTramitacionMunicipal(localizacion);
        const asignacion =
          proyectoActivoId === "todos"
            ? undefined
            : localizacion.asignaciones.find((item) => item.proyectoId === proyectoActivoId);
        return [
          `LOC-${String(localizacionesCatalogo.indexOf(localizacion) + 1).padStart(3, "0")}`,
          localizacion.nombre,
          estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion),
          posicion >= 0 ? posicion + 1 : "",
          localizacion.distritoBarrio || localizacion.municipio,
          localizacion.direccion,
          [localizacion.tipoEspacio, localizacion.estilo].filter(Boolean).join(" · "),
          localizacion.esZbedepCentro ? t("Sí") : "No",
          localizacion.potenciaElectricaKw,
          localizacion.galiboCamionesM,
          localizacion.espacioBaseProd ? t("Sí") : "No",
          localizacion.espacioBaseProd ? "Base propia" : base?.nombre ?? "Sin base en catálogo",
          base ? base.km.toFixed(1).replace(".", ",") : "",
          localizacion.tomaAgua ? t("Sí") : "No",
          antelacionDias > 0 ? `${antelacionDias} días hábiles` : "Sin plazo obligatorio",
          notasJefatura[localizacion.id] ?? "",
          localizacion.aparcamientoSer === "LIBRE"
            ? "No SER"
            : aparcamientoLabel[localizacion.aparcamientoSer] ?? localizacion.aparcamientoSer,
          localizacion.esZbe ? t("Sí") : "No",
          localizacion.contactos.map((contacto) => contacto.nombre).join(", "),
          localizacion.contactos.map((contacto) => contacto.telefono).filter(Boolean).join(", "),
          asignacion ? estadoProyectoLabel[asignacion.estadoScouting] ?? asignacion.estadoScouting : "",
          asignacion?.notasProduccion ?? "",
          (NIVELES_VERIFICACION.find((nivel) => nivel.id === nivelVerificacion(gestionLocal[localizacion.id]?.verificacion)) ?? NIVELES_VERIFICACION[0]).etiqueta,
          `${checklistMarcada(gestionLocal[localizacion.id]?.checklist).length}/${CHECKLIST_SCOUTING.length}`,
        ];
      }),
    ];

    // BOM UTF-8 + separador ";" para que Excel (es-ES) muestre tildes, eñes y columnas.
    const contenido = `\uFEFF${filas.map((fila) => fila.map(escaparCelda).join(";")).join("\r\n")}`;
    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    const proyecto = proyectos.find((item) => item.id === proyectoActivoId);
    const nombreArchivo = (proyecto?.nombre ?? "catalogo")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    enlace.href = url;
    enlace.download = `localizaciones-${nombreArchivo || "catalogo"}-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const abrirSubidaFoto = (localizacionId: string) => {
    fotoRapidaDestinoRef.current = localizacionId;
    inputFotoRapidaRef.current?.click();
  };

  const asignarFotoRapida = async (archivo: File) => {
    const id = fotoRapidaDestinoRef.current;
    fotoRapidaDestinoRef.current = null;
    if (!id) return;
    if (!archivo.type.startsWith("image/")) {
      setNotificacion("Selecciona un archivo de imagen (JPG, PNG o WebP).");
      return;
    }
    const localizacion = localizacionesCatalogo.find((item) => item.id === id);
    if (!localizacion) return;
    setSubiendoFotoId(id);
    try {
      const foto = await comprimirImagen(archivo);
      const reales = localizacion.fotos.filter((actual) => !esPlaceholder(actual));
      setEdicionesLocales((actuales) => ({
        ...actuales,
        [id]: { ...actuales[id], fotos: [foto, ...reales].slice(0, 8) },
      }));
      setNotificacion(`Foto de portada asignada a «${localizacion.nombre}» (guardada en este navegador).`);
    } catch {
      setNotificacion("No se pudo procesar la imagen seleccionada.");
    } finally {
      setSubiendoFotoId(null);
    }
  };

  const pestanaFichaActual: PestanaFicha =
    localizacionActiva && pestanaFicha.id === localizacionActiva.id ? pestanaFicha.pestana : "tecnica";

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#1F2420] pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:h-screen md:overflow-hidden md:pb-0 print:h-auto print:overflow-visible">
      {/* Input oculto para asignar en 1 clic la foto de portada de cualquier localización */}
      <input
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          const archivo = event.target.files?.[0];
          event.target.value = "";
          if (archivo) void asignarFotoRapida(archivo);
          else fotoRapidaDestinoRef.current = null;
        }}
        ref={inputFotoRapidaRef}
        type="file"
      />
      {/* Input de cámara nativo oculto para disparar foto en campo */}
      <input
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            setNotificacion(`Foto tomada: "${file.name}". Lista para adjuntar.`);
          }
        }}
        ref={camaraInputRef}
        type="file"
      />

      <header className={`relative ${menuBackup ? "z-[1100]" : "z-20"} flex h-16 shrink-0 items-center gap-3 border-b border-[#E7E5E0] bg-white px-4 sm:gap-5 sm:px-6`}>
        {/* Izquierda: marca */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="grid size-8 place-items-center rounded-md bg-[#14362B] text-white">
            <Compass size={17} strokeWidth={1.8} />
          </div>
          <div className="hidden sm:block">
            <p className="text-[14px] font-bold leading-none tracking-[0.18em] text-[#14362B]">LOCAMAD</p>
            <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-[#8C8A82]">{t("Estudio de localizaciones")}</p>
          </div>
        </div>

        {/* Centro: buscador principal + proyecto activo */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <label className="group hidden h-10 w-full max-w-[460px] items-center gap-2.5 rounded-md border border-[#E7E5E0] bg-[#F8F8F6] px-3 text-[#8C8A82] transition-colors focus-within:border-[#14362B] focus-within:bg-white md:flex">
            <Search aria-hidden="true" className="shrink-0" size={16} />
            <input
              aria-keyshortcuts="Control+K Meta+K"
              aria-label={t("Buscar negocios o localizaciones")}
              ref={buscadorCabeceraRef}
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#1F2420] outline-none placeholder:text-[#A09E96]"
              maxLength={120}
              onChange={(event) => {
                setBusqueda(event.target.value);
                setPresetActivo(null);
                setFiltroProduccionActivo(null);
                setLocalizacionActivaId(null);
              }}
              placeholder={t("Busca un lugar, negocio o categoría...")}
              type="search"
              value={busqueda}
            />
            {buscando && <LoaderCircle className="shrink-0 animate-spin text-[#14362B]" size={14} />}
            {!busqueda && (
              <kbd
                aria-hidden="true"
                className="shrink-0 rounded-md border border-[#E7E5E0] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#8C8A82] transition-opacity duration-200 group-focus-within:opacity-0"
              >
                {atajoBuscador}
              </kbd>
            )}
          </label>
          <label className="flex h-10 min-w-[8.5rem] max-w-[220px] items-center gap-2 rounded-md border border-[#E7E5E0] bg-white px-2.5 text-xs font-medium text-[#5E5C55] focus-within:border-[#14362B]">
            <span className="hidden text-[9px] font-bold uppercase tracking-[0.14em] text-[#A0784A] xl:inline">{t("Proyecto")}</span>
            <select
              aria-label={t("Filtrar por proyecto")}
              className="min-w-0 flex-1 bg-transparent text-[#2B2F2A] outline-none"
              onChange={(event) => {
                setProyectoActivoId(event.target.value);
                setLocalizacionActivaId(null);
              }}
              value={proyectoActivoId}
            >
              <option value="todos">{t("Todos los proyectos")}</option>
              {proyectos.map((proyecto) => (
                <option key={proyecto.id} value={proyecto.id}>
                  {proyecto.nombre} · {t(estadoGeneralProyectoLabel[proyecto.estado ?? ""] ?? "Activo")}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Derecha: acción primaria + herramientas + sesión */}
        <div className="flex shrink-0 items-center gap-2">
          {puedeGestionar && (
            <button
              className="hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#14362B] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0E271F] sm:flex"
              onClick={() => setModalNuevaLocalizacion(true)}
              type="button"
            >
              <Plus size={16} /> {t("Nueva localización")}
            </button>
          )}
          <div className="relative">
            <button
              aria-expanded={menuBackup}
              aria-haspopup="menu"
              className="flex h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E7E5E0] bg-white px-3 text-xs font-semibold text-[#2B2F2A] transition-colors hover:bg-[#F8F8F6]"
              onClick={() => setMenuBackup((abierto) => !abierto)}
              type="button"
            >
              <Wrench size={15} className="text-[#A0784A]" />
              <span className="hidden md:inline">{t("Herramientas")}</span>
              <ChevronDown size={14} className={`transition-transform ${menuBackup ? "rotate-180" : ""}`} />
            </button>
            {menuBackup && (
              <>
                <button
                  aria-label={t("Cerrar menú de herramientas")}
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setMenuBackup(false)}
                  tabIndex={-1}
                  type="button"
                />
                <div className="absolute right-0 top-full z-20 mt-2 w-64 overflow-hidden rounded-lg border border-[#E7E5E0] bg-white py-1 shadow-xl" role="menu">
                  <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Producción")}</p>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                    onClick={() => {
                      setMenuBackup(false);
                      setModalCalculadora(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <Calculator size={15} className="text-[#14362B]" /> {t("Calculadora Logística")}
                  </button>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                    onClick={() => {
                      setMenuBackup(false);
                      setModalPanelProyecto(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <CalendarClock size={15} className="text-[#14362B]" /> {t("Permisos y Presupuesto")}
                  </button>
                  {puedeGestionar && (
                    <button
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                      onClick={() => {
                        setMenuBackup(false);
                        setModalNuevoProyecto(true);
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <FolderPlus size={15} className="text-[#14362B]" /> {t("Nuevo proyecto")}
                    </button>
                  )}
                  <p className="mt-1 border-t border-[#F0EEE9] px-3 pb-1 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Exportar")}</p>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                    onClick={() => {
                      setMenuBackup(false);
                      descargarCsv();
                    }}
                    role="menuitem"
                    title={
                      localizacionesSeleccionadas.length > 0
                        ? `Descargar las ${localizacionesSeleccionadas.length} localizaciones seleccionadas`
                        : `Descargar las ${filtradas.length} localizaciones filtradas`
                    }
                    type="button"
                  >
                    <Download size={15} className="text-[#14362B]" /> {t("Descargar CSV")}
                    <span className="ml-auto font-mono text-[10px] text-[#8C8A82]">
                      {localizacionesSeleccionadas.length > 0 ? localizacionesSeleccionadas.length : filtradas.length}
                    </span>
                  </button>
                  <p className="mt-1 border-t border-[#F0EEE9] px-3 pb-1 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Datos / Backup JSON")}</p>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                    onClick={exportarCopia}
                    role="menuitem"
                    type="button"
                  >
                    <Download size={15} className="text-[#14362B]" /> {t("Exportar copia (.json)")}
                  </button>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F8F8F6]"
                    onClick={() => {
                      setMenuBackup(false);
                      inputImportarRef.current?.click();
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <Upload size={15} className="text-[#14362B]" /> {t("Importar copia (.json)")}
                  </button>
                </div>
              </>
            )}
          </div>
          {supabaseConfigurado && (
            <button
              aria-live="polite"
              className={`hidden h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-all duration-200 md:flex ${
                sincronizacion.estado === "sin-conexion"
                  ? "border-[#EBD3AE] bg-[#FBF3E6] text-[#7A4E14]"
                  : "border-[#E7E5E0] bg-white text-[#6B6962]"
              }`}
              onClick={sincronizacion.reintentar}
              title={
                sincronizacion.estado === "sin-conexion"
                  ? t("Sin conexión con Supabase: los cambios se guardan en este navegador y se reenviarán solos (clic para reintentar).")
                  : sincronizacion.estado === "solo-lectura"
                    ? t("Catálogo en tiempo real en modo solo lectura: inicia sesión con un rol de gestión para enviar cambios.")
                    : t("Catálogo sincronizado en tiempo real con Supabase.")
              }
              type="button"
            >
              {sincronizacion.estado === "sin-conexion" ? (
                <CloudOff size={15} />
              ) : sincronizacion.subiendo || sincronizacion.estado === "conectando" ? (
                <CloudUpload className="animate-pulse text-[#14362B]" size={15} />
              ) : (
                <Cloud className="text-[#14362B]" size={15} />
              )}
              <span className="hidden 2xl:inline">
                {sincronizacion.estado === "sin-conexion"
                  ? t("Sin conexión")
                  : sincronizacion.estado === "solo-lectura"
                    ? t("Solo lectura")
                    : sincronizacion.subiendo
                      ? t("Sincronizando...")
                      : sincronizacion.estado === "conectando"
                        ? t("Conectando...")
                        : t("Sincronizado")}
              </span>
            </button>
          )}
          {!enLinea && (
            <span
              aria-label={t("Modo Offline · Guardando en local")}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#EBD3AE] bg-[#FBF3E6] px-3 text-[11px] font-semibold text-[#7A4E14]"
              role="status"
              title={t("Modo Offline · Guardando en local")}
            >
              <WifiOff aria-hidden="true" size={15} />
              <span className="hidden xl:inline">{t("Modo Offline · Guardando en local")}</span>
            </span>
          )}
          <div aria-label={t("Vista")} className="hidden h-10 shrink-0 items-center rounded-full border border-[#E7E5E0] bg-white p-0.5 md:flex" role="group">
            {([
              ["dividida", "Dividida", Columns2],
              ["galeria", "Galería Lookbook", LayoutGrid],
              ["mapa", "Mapa", MapIcon],
            ] as const).map(([id, etiquetaVista, IconoVista]) => (
              <button
                aria-pressed={vista === id}
                className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-all duration-200 ${
                  vista === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
                }`}
                key={id}
                onClick={() => fijarVista(id)}
                title={t(etiquetaVista)}
                type="button"
              >
                <IconoVista aria-hidden="true" size={14} />
                <span className="hidden 2xl:inline">{t(etiquetaVista)}</span>
              </button>
            ))}
          </div>
          <button
            aria-label={oscuro ? t("Activar modo claro") : t("Activar modo nocturno")}
            aria-pressed={oscuro}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] transition-all duration-200 hover:bg-[#F8F8F6]"
            onClick={() => fijarOscuro(!oscuro)}
            title={oscuro ? t("Activar modo claro") : t("Activar modo nocturno")}
            type="button"
          >
            {oscuro ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <div aria-label={t("Idioma")} className="flex h-10 items-center rounded-full border border-[#E7E5E0] bg-white p-0.5" role="group">
            {(["es", "en"] as const).map((codigo) => (
              <button
                aria-pressed={idioma === codigo}
                className={`h-8 rounded-full px-2.5 text-[11px] font-bold tracking-wide transition-colors ${
                  idioma === codigo ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
                }`}
                key={codigo}
                onClick={() => setIdioma(codigo)}
                title={codigo === "es" ? "Español" : "English"}
                type="button"
              >
                {codigo.toUpperCase()}
              </button>
            ))}
          </div>
          {usuario && (
            <div className="hidden min-w-0 border-l border-[#E7E5E0] pl-3 text-right 2xl:block">
              <p className="max-w-[140px] truncate text-xs font-semibold text-[#2B2F2A]">{usuario.nombre}</p>
              <p className="text-[10px] text-[#8C8A82]">{nombreRol(usuario.rol)}</p>
            </div>
          )}
          {usuario ? (
            <button
              aria-label={t("Cerrar sesión")}
              className="grid size-10 place-items-center rounded-md border border-[#E7E5E0] text-[#5E5C55] transition-colors hover:bg-[#F8F8F6]"
              onClick={() => {
                limpiarPaginasOffline();
                void signOut({ callbackUrl: "/login" });
              }}
              title={t("Cerrar sesión")}
              type="button"
            >
              <LogOut size={15} />
            </button>
          ) : (
            <Link className="flex h-10 items-center rounded-md border border-[#E7E5E0] px-3 text-xs font-medium text-[#5E5C55] hover:bg-[#F8F8F6]" href="/login">
              {t("Iniciar sesión")}
            </Link>
          )}
        </div>
      </header>

      {/* Barra contextual flotante: acciones sobre las localizaciones marcadas */}
      {localizacionesSeleccionadas.length > 0 && (
        <div
          aria-label={t("Acciones sobre la selección")}
          className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[950] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-full border border-[#E7E5E0] bg-white/95 p-1.5 shadow-2xl backdrop-blur-sm md:bottom-6 print:hidden ${vista === "dividida" ? "md:left-[22.5vw]" : "md:left-1/2"}`}
          role="toolbar"
        >
          <span className="hidden shrink-0 pl-3 pr-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A0784A] sm:inline">
            {localizacionesSeleccionadas.length} {localizacionesSeleccionadas.length === 1 ? t("marcada") : t("marcadas")}
          </span>
          <button
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#14362B] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F]"
            onClick={() => {
              // Respeta el orden en que se marcaron los checkboxes.
              const seleccionadas = localizacionesSeleccionadas
                .map((id) => localizacionesCatalogo.find((localizacion) => localizacion.id === id))
                .filter((localizacion): localizacion is Localizacion => Boolean(localizacion))
                .map((localizacion) => ({ ...localizacion, estado: estadoActual(localizacion) }));
              if (seleccionadas.length === 0) {
                setNotificacion("Marca al menos una localización en el listado para generar el dossier.");
                return;
              }
              setModalCalculadora(false);
              setDossierLocalizaciones(seleccionadas);
            }}
            title={t("Vista previa del dossier de scouting")}
            type="button"
          >
            <Printer size={14} />
            <span>{t("Dossier")} ({localizacionesSeleccionadas.length})</span>
          </button>
          {localizacionesSeleccionadas.length >= 2 && localizacionesSeleccionadas.length <= 3 && (
            <button
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F1F4F1]"
              onClick={() => setModalComparar(true)}
              type="button"
            >
              <SlidersHorizontal size={14} /> {t("Comparar")} ({localizacionesSeleccionadas.length})
            </button>
          )}
          {localizacionesSeleccionadas.length >= 2 && (
            <button
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F1F4F1]"
              onClick={() => setModalRuta(true)}
              type="button"
            >
              <Route size={14} /> {t("Planificar Ruta")} ({localizacionesSeleccionadas.length})
            </button>
          )}
        </div>
      )}

      <main className={`grid min-h-[calc(100vh-64px-4rem-env(safe-area-inset-bottom,0px))] w-full grid-cols-1 md:h-[calc(100vh-64px)] md:min-h-0 ${vista === "dividida" ? "md:grid-cols-[45%_55%]" : "md:grid-cols-1"}`}>
        {/* Sección de Catálogo / Filtros: Visible en desktop o si en móvil se pulsa 'Lista' */}
        <section className={`${vistaMovil === "lista" ? "flex" : "hidden"} ${vista === "mapa" ? "md:hidden" : "md:flex"} min-h-[500px] flex-col ${vista === "dividida" ? "border-r border-[#E7E5E0]" : ""} bg-[#F8F8F6] md:h-full md:min-h-0 md:overflow-y-auto md:overscroll-contain`}>
          <div className="sticky top-0 z-10 max-h-[70vh] shrink-0 overflow-y-auto border-b border-[#E7E5E0] bg-[#F8F8F6] px-4 pb-3 pt-4 sm:px-6">
            {/* Título + barra de métricas compacta en una sola línea */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex items-baseline gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-[#14362B]">{t("Localizaciones")}</h1>
                <span className="font-mono text-xs text-[#8C8A82]">
                  {ambitoBusqueda === "internet"
                    ? String(resultadosInternet.length).padStart(2, "0")
                    : String(filtradas.length).padStart(2, "0")}
                  /{String(ambitoBusqueda === "internet" ? resultadosInternet.length : localizacionesCatalogo.length).padStart(2, "0")}
                </span>
              </div>
              <div
                aria-label={t("Métricas del catálogo")}
                className="flex items-center divide-x divide-[#E7E5E0] rounded-full border border-[#E7E5E0] bg-white py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6B6962]"
              >
                <span className="flex items-baseline gap-1 px-2.5">
                  <b className="font-mono text-xs text-[#14362B]">{localizacionesCatalogo.length}</b> {t("en catálogo")}
                </span>
                <span className="flex items-baseline gap-1 px-2.5">
                  <b className="font-mono text-xs text-[#A0784A]">{enCentro}</b> {t("ZBEDEP Centro")}
                </span>
                <span className="flex items-baseline gap-1 px-2.5">
                  <b className="font-mono text-xs text-[#14362B]">{conBase}</b> {t("base de prod.")}
                </span>
              </div>
            </div>

            <div aria-label={t("Buscador global de localizaciones")} className="mt-3">
              {/* En escritorio el buscador principal vive en la cabecera; aquí solo se muestra en móvil/tablet. */}
              <label className="mb-2.5 flex h-10 items-center gap-2.5 rounded-md border border-[#E7E5E0] bg-white px-3 text-[#8C8A82] focus-within:border-[#14362B] md:hidden">
                <Search aria-hidden="true" size={16} />
                <input
                  aria-label={t("Buscar negocios o localizaciones")}
                  ref={buscadorPanelRef}
                  className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#1F2420] outline-none placeholder:text-[#A09E96]"
                  maxLength={120}
                  onChange={(event) => {
                    setBusqueda(event.target.value);
                    setPresetActivo(null);
                    setFiltroProduccionActivo(null);
                    setLocalizacionActivaId(null);
                  }}
                  placeholder={t("Busca un lugar, negocio o categoría...")}
                  type="search"
                  value={busqueda}
                />
              </label>

              {/* Barra de modo de búsqueda + zona */}
              <div className="flex flex-wrap items-center gap-2">
                <fieldset>
                  <legend className="sr-only">{t("Ámbito de búsqueda")}</legend>
                  <div className="flex rounded-full border border-[#E7E5E0] bg-white p-0.5">
                    {([
                      ["todo", "Todo"],
                      ["catalogo", "En catálogo"],
                      ["internet", "En internet"],
                    ] as const).map(([ambito, etiqueta]) => (
                      <button
                        aria-pressed={ambitoBusqueda === ambito}
                        className={`h-7 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold transition-colors ${
                          ambitoBusqueda === ambito
                            ? "bg-[#14362B] text-white"
                            : "text-[#6B6962] hover:text-[#14362B]"
                        }`}
                        key={ambito}
                        onClick={() => {
                          setAmbitoBusqueda(ambito);
                        }}
                        type="button"
                      >
                        {t(etiqueta)}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {ambitoBusqueda !== "catalogo" && (
                  <label className="flex h-8 min-w-[150px] flex-1 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                    <MapPin aria-hidden="true" className="shrink-0 text-[#A0784A]" size={13} />
                    <span className="sr-only">{t("Zona de búsqueda en internet")}</span>
                    <select
                      aria-label={t("Zona de búsqueda en internet")}
                      className="w-full min-w-0 bg-transparent text-[11px] text-[#1F2420] outline-none"
                      onChange={(event) => setZonaId(event.target.value)}
                      value={zonaId}
                    >
                      <option value={ZONA_CAM.id}>{ZONA_CAM.nombre}</option>
                      <optgroup label={t("Distritos de Madrid")}>
                        {DISTRITOS_MADRID.map((nombre) => (
                          <option key={nombre} value={`distrito:${nombre}`}>{nombre}</option>
                        ))}
                      </optgroup>
                      <optgroup label={t("Municipios de la Comunidad de Madrid")}>
                        {MUNICIPIOS_CAM.map((nombre) => (
                          <option key={nombre} value={`municipio:${nombre}`}>{nombre}</option>
                        ))}
                      </optgroup>
                    </select>
                  </label>
                )}
                <span aria-live="polite" className="flex h-8 shrink-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#8C8A82]">
                  {buscando && <LoaderCircle className="animate-spin text-[#14362B]" size={12} />}
                  {ambitoBusqueda === "todo"
                    ? "Catálogo + internet"
                    : ambitoBusqueda === "internet"
                      ? "Internet"
                      : "Catálogo"}
                </span>
              </div>
            </div>

            {/* Fila única de filtros rápidos + desplegable de filtros avanzados */}
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                aria-controls="filtros-avanzados"
                aria-expanded={mostrarFiltrosMovil}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                  mostrarFiltrosMovil || filtrosAvanzadosActivos > 0
                    ? "border-[#14362B] bg-[#14362B] text-white"
                    : "border-[#E7E5E0] bg-white text-[#2B2F2A] hover:border-[#14362B]"
                }`}
                onClick={() => setMostrarFiltrosMovil((abierto) => !abierto)}
                type="button"
              >
                <SlidersHorizontal size={13} />
                {t("Filtros avanzados")}{filtrosAvanzadosActivos > 0 ? ` (${filtrosAvanzadosActivos})` : ""}
                <ChevronDown size={12} className={`transition-transform ${mostrarFiltrosMovil ? "rotate-180" : ""}`} />
              </button>
              <span aria-hidden="true" className="mx-0.5 h-4 shrink-0 border-l border-[#E7E5E0]" />
              <button
                aria-pressed={soloZbedep}
                className={chipFiltro(soloZbedep)}
                onClick={() => {
                  setSoloZbedep((activo) => !activo);
                  setLogSinZbedep(false);
                  setLocalizacionActivaId(null);
                }}
                type="button"
              >
                <MapPin size={12} /> {t("ZBEDEP Centro")}
              </button>
              <button
                aria-pressed={soloBase}
                className={chipFiltro(soloBase)}
                onClick={() => {
                  setSoloBase((activo) => !activo);
                  setLocalizacionActivaId(null);
                }}
                type="button"
              >
                <Building2 size={12} /> {t("Base prod.")}
              </button>
              {filtrosProduccion.map((filtro) => (
                <button
                  aria-pressed={filtroProduccionActivo === filtro.id}
                  className={chipFiltro(filtroProduccionActivo === filtro.id)}
                  key={filtro.id}
                  onClick={() => {
                    setBusqueda("");
                    setFiltroProduccionActivo((activo) => activo === filtro.id ? null : filtro.id);
                    setLocalizacionActivaId(null);
                  }}
                  type="button"
                >
                  {t(filtro.etiqueta)}
                </button>
              ))}
              {hayFiltrosActivos && (
                <button
                  className="flex h-8 shrink-0 items-center gap-1 px-1.5 text-[11px] font-medium text-[#8C8A82] underline-offset-2 transition-colors hover:text-[#14362B] hover:underline"
                  onClick={limpiarFiltros}
                  type="button"
                >
                  <X size={11} /> {t("Limpiar")}
                </button>
              )}
            </div>

            {chipsActivos.length > 0 && (
              <div aria-label={t("Filtros activos")} className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group">
                <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">{t("Filtros activos")}</span>
                {chipsActivos.map((chip) => (
                  <span
                    className="locamad-chip-filtro flex h-7 max-w-full items-center gap-1 rounded-full border border-[#14362B]/25 bg-white pl-2.5 pr-1 text-[11px] font-semibold text-[#14362B] transition-all duration-200"
                    key={chip.id}
                  >
                    <span className="truncate">{chip.etiqueta}</span>
                    <button
                      aria-label={`${t("Quitar filtro")}: ${chip.etiqueta}`}
                      className="grid size-5 shrink-0 place-items-center rounded-full text-[#6B6962] transition-all duration-200 hover:bg-[#14362B] hover:text-white"
                      onClick={chip.quitar}
                      type="button"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
                {chipsActivos.length > 1 && (
                  <button
                    className="h-7 rounded-full px-2 text-[11px] font-medium text-[#8C8A82] underline-offset-2 transition-all duration-200 hover:text-[#14362B] hover:underline"
                    onClick={quitarTodosLosFiltros}
                    type="button"
                  >
                    {t("Limpiar todo")}
                  </button>
                )}
              </div>
            )}

            {mostrarFiltrosMovil && (
              <div className="mt-2.5 rounded-xl border border-[#E7E5E0] bg-white p-3" id="filtros-avanzados">
                <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Técnicos y logísticos")}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {filtrosLogisticos
                    .filter((filtro) => filtro.id !== "base")
                    .map((filtro) => (
                      <button
                        aria-pressed={filtro.activo}
                        className={chipFiltro(filtro.activo)}
                        key={filtro.id}
                        onClick={() => {
                          filtro.alternar();
                          setLocalizacionActivaId(null);
                        }}
                        type="button"
                      >
                        {t(filtro.etiqueta)}
                      </button>
                    ))}
                  <label className="flex h-8 w-[130px] items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                    <Zap size={12} className="shrink-0 text-[#A0784A]" />
                    <span className="shrink-0 text-[11px]">{t("Mín.")}</span>
                    <input
                      aria-label={t("Potencia eléctrica mínima en kilovatios")}
                      className="w-full min-w-0 bg-transparent text-[11px] text-[#1F2420] outline-none placeholder:text-[#A09E96]"
                      min="0"
                      onChange={(event) => {
                        setPotenciaMinima(event.target.value);
                        setLocalizacionActivaId(null);
                      }}
                      placeholder="kW"
                      step="1"
                      type="number"
                      value={potenciaMinima}
                    />
                    <span className="text-[10px] text-[#A09E96]">kW</span>
                  </label>
                </div>
                <p className="mb-1.5 mt-3 border-t border-[#F0EEE9] pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">
                  {t("Búsqueda por tipología de rodaje")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS_TIPOLOGIA.map((preset) => (
                    <button
                      aria-pressed={presetActivo === preset.id}
                      className={chipFiltro(presetActivo === preset.id)}
                      key={preset.id}
                      onClick={() => {
                        setBusqueda("");
                        setFiltroProduccionActivo(null);
                        setLocalizacionActivaId(null);
                        if (ambitoBusqueda === "catalogo") setAmbitoBusqueda("todo");
                        setPresetActivo((activo) => (activo === preset.id ? null : preset.id));
                      }}
                      type="button"
                    >
                      {t(preset.etiqueta)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div aria-label={t("Resultados de localizaciones")} className="min-h-[240px] flex-1 overflow-y-auto px-4 py-4 sm:px-5 md:flex-none md:overflow-visible md:pb-24">
            {ambitoBusqueda !== "catalogo" && (busqueda.trim() || presetActivo) && (
              <section aria-labelledby="resultados-internet-titulo" className="mb-3 border border-[#dfe3db] bg-white p-3">
                <h2 className="text-xs font-bold text-[#14362B]" id="resultados-internet-titulo">
                  {t("Opciones en internet")}
                </h2>
                {buscando && (
                  <p className="mt-2 flex items-center gap-2 text-xs text-[#687166]" role="status">
                    <LoaderCircle className="animate-spin" size={14} /> Buscando en internet...
                  </p>
                )}
                {errorInternet && <p className="mt-2 text-xs text-[#a33c32]" role="alert">{errorInternet}</p>}
                {!buscando && !errorInternet && resultadosInternet.length === 0 && (
                  <p className="mt-2 text-xs text-[#747b72]">{t("No hay lugares encontrados en internet.")}</p>
                )}
                {resultadosInternet.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {resultadosInternet.map((lugar) => {
                      const añadido = idsAñadidos.includes(lugar.id);
                      const guardando = idsGuardando.includes(lugar.id);
                      const mapsUrl = urlGoogleMaps({
                        nombre: lugar.nombre,
                        direccion: lugar.direccion,
                        municipio: lugar.municipio,
                        latitud: lugar.lat,
                        longitud: lugar.lng,
                      });
                      return (
                        <li className="border-t border-[#edf0e9] pt-2" key={lugar.id}>
                          <p className="text-xs font-semibold text-[#30382f]">{lugar.nombre}</p>
                          <p className="mt-0.5 text-[11px] leading-4 text-[#747b72]">{lugar.direccion}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <a
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14362B] underline underline-offset-2"
                              href={mapsUrl}
                              rel="noreferrer"
                              target="_blank"
                            >
                              <ExternalLink size={12} /> {t("Ver en Maps")}
                            </a>
                            <EnlacesMapa
                              claseCatastro="text-[11px] font-medium text-[#858b82] underline underline-offset-2 hover:text-[#14362B]"
                              claseEnlace="inline-flex items-center gap-1 text-[11px] font-medium text-[#14362B] underline underline-offset-2"
                              incluirMaps={false}
                              lugar={{ ...lugar, latitud: lugar.lat, longitud: lugar.lng }}
                              onCatastro={() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
                            />
                            <button
                              aria-live="polite"
                              className={`inline-flex h-8 items-center gap-1.5 border px-2.5 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed ${
                                añadido
                                  ? "border-[#b8d2bf] bg-[#edf5ee] text-[#285c3e]"
                                  : "border-[#14362B] bg-[#14362B] text-white hover:bg-[#0E271F]"
                              } disabled:opacity-70`}
                              disabled={!puedeGestionar || añadido || guardando}
                              onClick={() => void añadirAlCatalogo(lugar)}
                              type="button"
                            >
                              {guardando ? <LoaderCircle className="animate-spin" size={13} /> : añadido ? <Check size={13} /> : null}
                              {guardando ? t("Guardando...") : añadido ? t("En tu catálogo") : t("+ Guardar en mi catálogo")}
                            </button>
                          </div>
                          {erroresGuardado[lugar.id] && (
                            <p className="mt-1 text-[11px] text-[#a33c32]" role="alert">
                              {erroresGuardado[lugar.id]}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <a
                  className="mt-2 inline-flex items-center gap-1 text-[10px] text-[#858b82] underline underline-offset-2"
                  href="https://www.openstreetmap.org/copyright"
                  rel="noreferrer"
                  target="_blank"
                >
                  <Globe2 size={11} /> Datos © OpenStreetMap contributors
                </a>
              </section>
            )}

            {ambitoBusqueda === "internet" && !busqueda.trim() && !presetActivo && (
              <div className="grid min-h-48 place-items-center border border-dashed border-[#cfd5cb] bg-white p-8 text-center">
                <p className="text-sm text-[#7b8179]">{t("Escribe en el buscador para ver lugares en internet.")}</p>
              </div>
            )}

            {ambitoBusqueda !== "internet" && (
              filtradas.length === 0 &&
              (ambitoBusqueda === "catalogo" || (!buscando && resultadosInternet.length === 0)) ? (
                <div className="grid min-h-48 place-items-center border border-dashed border-[#cfd5cb] bg-white p-8 text-center">
                  <div>
                    <MapPin className="mx-auto text-[#8b9788]" size={22} />
                    <p className="mt-3 text-sm font-medium">{t("No hay resultados")}</p>
                    <p className="mt-1 text-xs text-[#7b8179]">{t("Prueba a cambiar los filtros de búsqueda.")}</p>
                    <button
                      className="mt-3 text-xs font-semibold text-[#14362B] underline underline-offset-2"
                      onClick={() => {
                        setBusqueda("");
                        setSoloZbedep(false);
                        setLogSinZbedep(false);
                        setLogGalibo4(false);
                        setLogConAgua(false);
                        setSoloBase(false);
                        setPotenciaMinima("");
                        setProyectoActivoId("todos");
                        setFiltroProduccionActivo(null);
                        setLocalizacionActivaId(null);
                      }}
                      type="button"
                    >
                      {t("Limpiar filtros")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${vista === "galeria" ? "gap-5 lg:grid-cols-3 2xl:grid-cols-4" : "gap-4 md:grid-cols-1 2xl:grid-cols-2"}`}>
                  {filtradas.map((localizacion, index) => {
                    const activa = localizacion.id === localizacionActivaId;
                    const asignacionActiva = proyectoActivoId === "todos"
                      ? localizacion.asignaciones[0]
                      : localizacion.asignaciones.find(
                        (asignacion) => asignacion.proyectoId === proyectoActivoId,
                      );
                    const posicionSeleccion = localizacionesSeleccionadas.indexOf(localizacion.id);
                    const seleccionada = posicionSeleccion >= 0;
                    const verificacion =
                      NIVELES_VERIFICACION.find(
                        (nivel) => nivel.id === nivelVerificacion(gestionLocal[localizacion.id]?.verificacion),
                      ) ?? NIVELES_VERIFICACION[0];
                    const baseCercana = textoBaseCercana(localizacion);
                    const portada = localizacion.fotos.find((foto) => !esPlaceholder(foto));
                    return (
                      <article
                        aria-current={activa ? "true" : undefined}
                        aria-label={`Abrir ficha técnica de ${localizacion.nombre}`}
                        className={`group flex w-full scroll-mt-48 cursor-pointer flex-col rounded-2xl border bg-white p-2 text-left transition-all duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14362B] ${
                          activa
                            ? "border-[#14362B] shadow-md ring-2 ring-[#14362B]/20"
                            : localizacionResaltadaId === localizacion.id
                              ? "animate-pulse border-[#C27A2C] ring-2 ring-[#C27A2C]"
                              : "border-[#E7E5E0] hover:-translate-y-0.5 hover:border-[#D8D5CE] hover:shadow-lg"
                        }`}
                        id={`localizacion-${localizacion.id}`}
                        key={localizacion.id}
                        onClick={() => seleccionarLocalizacion(localizacion.id)}
                        onMouseEnter={() => enfocarLocalizacion(localizacion.id)}
                        onFocus={() => enfocarLocalizacion(localizacion.id)}
                        tabIndex={0}
                      >
                        {/* Fotografía panorámica 16:9 con controles flotantes */}
                        <div className="relative">
                          <div className="relative aspect-video overflow-hidden rounded-xl bg-[#EDECE8]">
                            {portada ? (
                              <Image
                                alt={`Foto de portada: ${localizacion.nombre}`}
                                className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                                fill
                                sizes="(min-width: 1536px) 22vw, (min-width: 1024px) 42vw, (min-width: 640px) 50vw, 100vw"
                                src={portada}
                                unoptimized
                              />
                            ) : (
                              <span className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-105">
                                <PortadaSinFoto categoria={localizacion.tipoEspacio} />
                              </span>
                            )}
                            {!portada && puedeGestionar && (
                              <span className="absolute inset-0 grid place-items-center opacity-100 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                <button
                                  aria-label={`Añadir foto a ${localizacion.nombre}`}
                                  className="flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-4 text-xs font-semibold text-[#14362B] shadow-lg backdrop-blur-sm transition-transform hover:scale-[1.04] disabled:cursor-wait"
                                  disabled={subiendoFotoId === localizacion.id}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    abrirSubidaFoto(localizacion.id);
                                  }}
                                  type="button"
                                >
                                  {subiendoFotoId === localizacion.id ? <LoaderCircle className="animate-spin" size={14} /> : <Plus size={14} />}
                                  {t("Añadir foto")}
                                </button>
                              </span>
                            )}
                            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/30 to-transparent" />
                          </div>

                          <label
                            className={`absolute left-2.5 top-2.5 flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 shadow-sm backdrop-blur-sm transition-colors ${
                              seleccionada ? "bg-[#14362B] text-white" : "bg-white/90 text-[#2B2F2A] hover:bg-white"
                            }`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <input
                              aria-label={`Añadir ${localizacion.nombre} al dossier`}
                              checked={seleccionada}
                              className="size-3.5 shrink-0 accent-[#C27A2C]"
                              onChange={(event) => {
                                setLocalizacionesSeleccionadas((seleccionadas) =>
                                  event.target.checked
                                    ? [...seleccionadas, localizacion.id]
                                    : seleccionadas.filter((id) => id !== localizacion.id),
                                );
                              }}
                              type="checkbox"
                            />
                            {seleccionada ? (
                              <span
                                aria-label={`Posición ${posicionSeleccion + 1} en el dossier`}
                                className="text-[11px] font-bold leading-none"
                              >
                                {posicionSeleccion + 1}º
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] font-semibold leading-none text-[#6B6962]">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                            )}
                          </label>

                          <span className="absolute right-2.5 top-2.5">
                            {puedeGestionar ? (
                              <button
                                aria-expanded={menuEstadoId === localizacion.id}
                                aria-haspopup="menu"
                                aria-label={`Cambiar estado de ${localizacion.nombre}`}
                                className={`flex h-8 items-center gap-1 rounded-full px-3 text-[10px] font-bold shadow-sm ${colorEstadoLocalizacion(estadoActual(localizacion))}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setMenuEstadoId((abierto) => (abierto === localizacion.id ? null : localizacion.id));
                                }}
                                type="button"
                              >
                                {t(estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion))}
                                <ChevronDown size={11} />
                              </button>
                            ) : (
                              <span className={`flex h-8 items-center rounded-full px-3 text-[10px] font-bold shadow-sm ${colorEstadoLocalizacion(estadoActual(localizacion))}`}>
                                {t(estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion))}
                              </span>
                            )}
                            {menuEstadoId === localizacion.id && (
                              <span className="absolute right-0 top-full z-20 mt-1.5 flex w-36 flex-col overflow-hidden rounded-lg border border-[#E7E5E0] bg-white py-1 shadow-xl" role="menu">
                                {estadosEditables.map((opcion) => (
                                  <button
                                    className="flex items-center gap-2 px-3 py-1.5 text-left text-[11px] font-semibold text-[#2B2F2A] hover:bg-[#F8F8F6]"
                                    key={opcion}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      void cambiarEstado(localizacion, opcion);
                                    }}
                                    role="menuitem"
                                    type="button"
                                  >
                                    <span className={`size-2 rounded-full ${colorEstadoLocalizacion(opcion)}`} />
                                    {t(estadoLabel[opcion])}
                                    {estadoActual(localizacion) === opcion && <Check className="ml-auto text-[#14362B]" size={12} />}
                                  </button>
                                ))}
                              </span>
                            )}
                          </span>
                        </div>

                        {/* Cuerpo de la tarjeta */}
                        <div className="flex flex-1 flex-col px-1.5 pt-3">
                          <h3 className="line-clamp-1 text-[15px] font-semibold leading-5 tracking-tight text-[#1F2420]">
                            {localizacion.nombre}
                          </h3>
                          <p className="mt-0.5 line-clamp-1 text-xs text-[#8C8A82]">
                            {localizacion.tipoEspacio}{localizacion.estilo ? ` · ${localizacion.estilo}` : ""}
                          </p>
                          <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#6B6962]">
                            <MapPin className="shrink-0 text-[#A0784A]" size={12} />
                            <span className="truncate font-medium" title={localizacion.direccion}>
                              {localizacion.distritoBarrio || localizacion.municipio}
                            </span>
                            {localizacion.esZbedepCentro && (
                              <span className="shrink-0 rounded-full border border-[#E9C9B8] bg-[#FBF1EB] px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.06em] text-[#A24E32]">
                                ZBEDEP
                              </span>
                            )}
                            {localizacion.esZbe && (
                              <span className="shrink-0 rounded-full border border-[#E8DDB5] bg-[#FAF6E6] px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.06em] text-[#826A2C]">
                                ZBE
                              </span>
                            )}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-[#F0EEE9] pt-2.5 text-[11px] text-[#4A4842]">
                            <span className="flex items-center gap-1" title={t("Potencia eléctrica")}>
                              <Zap size={13} className="text-[#C27A2C]" />
                              <span className="font-mono">{localizacion.potenciaElectricaKw ?? "—"}</span> kW
                            </span>
                            <span className="flex items-center gap-1" title={t("Gálibo para camiones")}>
                              <Truck size={13} className="text-[#14362B]" />
                              <span className="font-mono">{localizacion.galiboCamionesM ?? "—"}</span> m
                            </span>
                            <span className="flex items-center gap-1" title={localizacion.espacioBaseProd ? "Con base de producción" : "Sin base de producción"}>
                              <Building2 size={13} className={localizacion.espacioBaseProd ? "text-[#14362B]" : "text-[#BDBAB2]"} />
                              {localizacion.espacioBaseProd ? "Base" : t("Sin base")}
                            </span>
                            <span className="flex items-center gap-1" title={localizacion.tomaAgua ? "Toma de agua disponible" : "Sin toma de agua"}>
                              <Droplets size={13} className={localizacion.tomaAgua ? "text-[#3D6F8A]" : "text-[#BDBAB2]"} />
                              {localizacion.tomaAgua ? "Agua" : "Sin agua"}
                            </span>
                            <span
                              className={`flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-bold ${
                                verificacion.tono === "neutro" ? "bg-[#F0EEE9] text-[#6B6962]" : clasesTonoSemaforo[verificacion.tono]
                              }`}
                              title={t(verificacion.etiqueta)}
                            >
                              <ShieldCheck size={12} /> {t(verificacion.corta)}
                            </span>
                          </div>

                          {baseCercana && (
                            <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#6B6962]">
                              <Route size={12} className="shrink-0 text-[#14362B]" />
                              <span className="truncate">{baseCercana}</span>
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                            <BadgesSemaforo gestion={gestionLocal[localizacion.id]} sinVerificacion />
                            {(() => {
                              const g = gestionLocal[localizacion.id];
                              if (!g?.fechaRodaje) return null;
                              const plazo = calcularPlazo(motivoPlazo(localizacion, g), g.fechaRodaje, fechaMadridIso());
                              if (!plazo.limite || (plazo.estado !== "enPlazo" && plazo.estado !== "urgente" && plazo.estado !== "fuera")) return null;
                              const limite = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${plazo.limite}T12:00:00Z`));
                              return (
                                <span
                                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${CLASE_ESTADO_PLAZO[plazo.estado]}`}
                                  title={t("Fecha límite de presentación en el Ayuntamiento")}
                                >
                                  <CalendarClock size={11} /> {t(ETIQUETA_ESTADO_PLAZO[plazo.estado])} · {t("límite")} {limite}
                                </span>
                              );
                            })()}
                            {asignacionActiva && (
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${colorEstadoProyecto(asignacionActiva.estadoScouting)}`}>
                                {t(estadoProyectoLabel[asignacionActiva.estadoScouting] ?? asignacionActiva.estadoScouting)}
                              </span>
                            )}
                          </div>

                          {/* Pie: accesos rápidos a cartografía */}
                          <div className="mt-auto flex items-center gap-1 border-t border-[#F0EEE9] pb-0.5 pt-2">
                            <EnlacesMapa
                              claseCatastro="grid size-8 place-items-center rounded-full text-[#6B6962] transition-colors hover:bg-[#F1F4F1] hover:text-[#14362B]"
                              claseEnlace="grid size-8 place-items-center rounded-full text-[#6B6962] transition-colors hover:bg-[#F1F4F1] hover:text-[#14362B]"
                              compacto
                              lugar={localizacion}
                              onCatastro={() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
                            />
                            <button
                              className="ml-auto flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F1F4F1]"
                              onClick={(event) => {
                                event.stopPropagation();
                                seleccionarLocalizacion(localizacion.id);
                              }}
                              type="button"
                            >
                              {t("Ver ficha")} <ArrowUpRight size={14} />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            )}
          </div>
          <div className="relative flex shrink-0 items-center justify-between border-t border-[#e3e6df] px-5 py-2 sm:px-7">
            <input
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const archivo = event.target.files?.[0];
                if (archivo) void importarCopia(archivo);
                event.target.value = "";
              }}
              ref={inputImportarRef}
              type="file"
            />
            <span className="text-[10px] text-[#A09E96]">{t("Copias JSON en Herramientas")}</span>
            <button
              className="text-[10px] font-medium text-[#8a9188] underline-offset-2 transition-colors hover:text-[#a33c32] hover:underline"
              onClick={restaurarCatalogoOriginal}
              type="button"
            >
              {t("Restaurar catálogo original")}
            </button>
          </div>
        </section>

        {/* Sección de Mapa: Visible en desktop o si en móvil se pulsa 'Mapa' */}
        <section aria-label={t("Mapa de localizaciones")} className={`${vistaMovil === "mapa" ? "flex" : "hidden"} ${vista === "galeria" ? "md:hidden" : "md:flex"} relative h-[calc(100vh-64px-4rem-env(safe-area-inset-bottom,0px))] min-h-0 flex-col overflow-hidden bg-[#EDECE8] md:h-full`}>
          {/* Indicador superior del mapa */}
          <div className="absolute left-4 top-4 z-[400] flex items-center gap-2 border border-[#dfe2db] bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur-sm sm:left-6 sm:top-6">
            <span className="size-2 rounded-full bg-[#4b8c68]" />
            <span className="text-xs font-semibold">{filtradas.length} localizaciones</span>
            <span className="mx-1 h-3 border-l border-[#dfe2db]" />
            <span className="text-[10px] text-[#747b72]">Madrid</span>
          </div>

          {/* Botones flotantes de campo sobre el mapa (GPS y cámara rápida) */}
          <div className="absolute right-4 bottom-6 md:bottom-auto md:top-6 z-[400] flex flex-col gap-2.5">
            <button
              aria-label={t("Ubicar mi posición actual con GPS")}
              className="grid size-12 place-items-center rounded-full border border-[#dfe2db] bg-white text-[#183d32] shadow-lg transition-transform active:scale-95 hover:bg-[#f0f4ef]"
              disabled={obteniendoGps}
              onClick={activarGpsEnCampo}
              title={t("Mi posición GPS")}
              type="button"
            >
              {obteniendoGps ? (
                <LoaderCircle className="animate-spin text-[#183d32]" size={22} />
              ) : (
                <Crosshair size={22} strokeWidth={2.2} />
              )}
            </button>
            <button
              aria-label={t("Tomar fotografía con cámara en campo")}
              className="grid size-12 place-items-center rounded-full border border-[#dfe2db] bg-white text-[#14362B] shadow-lg transition-transform active:scale-95 hover:bg-[#f0f4ef] sm:hidden"
              onClick={() => camaraInputRef.current?.click()}
              title={t("Cámara rápida")}
              type="button"
            >
              <Camera size={22} />
            </button>
          </div>

          <div className="min-h-0 w-full flex-1 overflow-hidden">
            <MapaLocalizacionesCliente
              activeId={localizacionActivaId}
              focusedId={localizacionEnfocadaId}
              focusRequest={solicitudFocoMapa}
              items={elementosMapa}
              onSelect={seleccionarLocalizacion}
              onFocus={enfocarLocalizacion}
              onPinSelect={seleccionarPinMapa}
              rutaIds={localizacionesSeleccionadas}
            />
          </div>
        </section>
      </main>

      {/* Ficha técnica: panel lateral deslizable (slide-over) en escritorio / bottom sheet en móvil */}
      {localizacionActiva && (
        <div className="locamad-detail-overlay fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[1000] flex items-end justify-center bg-[#0E1A15]/35 backdrop-blur-[2px] transition-all duration-200 md:inset-0 md:items-stretch md:justify-end" role="presentation">
          <button
            className="locamad-no-print absolute inset-0 size-full cursor-default"
            aria-label={t("Cerrar ficha")}
            onClick={() => setLocalizacionActivaId(null)}
            tabIndex={-1}
            type="button"
          />
          <aside
            aria-labelledby="ficha-titulo"
            aria-modal="true"
            className="locamad-detail-panel relative z-10 flex h-[90%] max-h-full w-full flex-col overflow-y-auto overscroll-contain rounded-t-3xl bg-white transition-all duration-200 ease-out shadow-[0_0_80px_-12px_rgba(14,26,21,0.55)] md:h-full md:max-w-2xl md:rounded-l-3xl md:rounded-tr-none"
            role="dialog"
          >
            <button
              aria-label={t("Cerrar ficha")}
              className="locamad-no-print flex w-full shrink-0 items-center justify-center pb-1 pt-2.5 md:hidden"
              onClick={() => setLocalizacionActivaId(null)}
              type="button"
            >
              <span className="h-1.5 w-12 rounded-full bg-[#DAD7CF]" />
            </button>

            {/* Cabecera fija con acciones principales */}
            <div className="sticky top-0 z-20 shrink-0 border-b border-[#F0EEE9] bg-white/95 px-5 pb-3 pt-3 backdrop-blur-md sm:px-7 sm:pt-5 print:static">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#A0784A]">
                    {t("Ficha de localización")} · {localizacionActiva.tipoEspacio}
                  </p>
                  <h2 className="mt-1 truncate text-xl font-semibold leading-tight tracking-tight text-[#14362B] sm:text-2xl" id="ficha-titulo">
                    {localizacionActiva.nombre}
                  </h2>
                  <p className="mt-1 flex items-start gap-1.5 text-xs leading-5 text-[#6B6962]">
                    <MapPin className="mt-0.5 shrink-0 text-[#A0784A]" size={13} />
                    <span className="line-clamp-1">
                      {localizacionActiva.direccion}, {localizacionActiva.distritoBarrio || localizacionActiva.municipio}
                    </span>
                  </p>
                </div>
                <div className="locamad-no-print flex shrink-0 items-center gap-1.5">
                  <button
                    aria-label={t("Disparar foto con cámara")}
                    className="grid size-9 place-items-center rounded-full border border-[#E7E5E0] text-[#14362B] transition-colors hover:bg-[#F8F8F6]"
                    onClick={() => camaraInputRef.current?.click()}
                    title={t("Hacer foto en campo")}
                    type="button"
                  >
                    <Camera size={16} />
                  </button>
                  <button
                    aria-label={t("Imprimir ficha")}
                    className="hidden size-9 place-items-center rounded-full border border-[#E7E5E0] text-[#6B6962] transition-colors hover:bg-[#F8F8F6] sm:grid"
                    onClick={() => window.print()}
                    title={t("Imprimir ficha")}
                    type="button"
                  >
                    <Printer size={16} />
                  </button>
                  <button
                    aria-label={t("Cerrar ficha")}
                    className="grid size-9 place-items-center rounded-full bg-[#F1F0EC] text-[#2B2F2A] transition-colors hover:bg-[#E7E5E0]"
                    onClick={() => setLocalizacionActivaId(null)}
                    type="button"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="locamad-no-print mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
                {puedeGestionar && (
                  <button
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0E271F]"
                    onClick={() => setLocalizacionEditando(localizacionActiva)}
                    title={t("Editar localización")}
                    type="button"
                  >
                    <Pencil size={13} /> {t("Editar")}
                  </button>
                )}
                {([
                  ["aviso", "Aviso Vecinos", Megaphone],
                  ["memoria", "Memoria Ayuntamiento", FileText],
                  ["orden", "Copiar Orden Rodaje", ClipboardCopy],
                ] as const).map(([pestana, etiqueta, Icono]) => (
                  <button
                    className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#14362B]/20 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F1F4F1]"
                    key={pestana}
                    onClick={() => setDocumentoActivo({ id: localizacionActiva.id, pestana })}
                    title={t("Plantilla lista para copiar o imprimir en PDF a partir de los datos de esta ficha")}
                    type="button"
                  >
                    <Icono size={13} /> {t(etiqueta)}
                  </button>
                ))}
              </div>
            </div>

            {/* Galería fotográfica amplia */}
            <div className="shrink-0 px-5 pt-5 sm:px-7">
              {(() => {
                const fotosReales = localizacionActiva.fotos.filter((foto) => !esPlaceholder(foto));
                return (
                  <div className="relative">
                    <CarruselFotos
                      categoria={localizacionActiva.tipoEspacio}
                      fotos={fotosReales}
                      key={`${localizacionActiva.id}-${fotosReales.length}`}
                      nombre={localizacionActiva.nombre}
                      onAñadirFoto={puedeGestionar ? () => abrirSubidaFoto(localizacionActiva.id) : undefined}
                    />
                    {puedeGestionar && fotosReales.length > 0 && (
                      <button
                        className="locamad-no-print absolute right-3 top-3 flex h-8 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[11px] font-semibold text-[#14362B] shadow-md backdrop-blur-sm transition-transform hover:scale-[1.03] disabled:cursor-wait"
                        disabled={subiendoFotoId === localizacionActiva.id}
                        onClick={() => abrirSubidaFoto(localizacionActiva.id)}
                        type="button"
                      >
                        {subiendoFotoId === localizacionActiva.id ? <LoaderCircle className="animate-spin" size={13} /> : <ImagePlus size={13} />}
                        {t("Cambiar portada")}
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${colorEstadoLocalizacion(estadoActual(localizacionActiva))}`}>
                  {t(estadoLabel[estadoActual(localizacionActiva)] ?? estadoActual(localizacionActiva))}
                </span>
                {localizacionActiva.esZbedepCentro && <span className="rounded-full border border-[#E9C9B8] bg-[#FBF1EB] px-2.5 py-1 text-[10px] font-bold text-[#A24E32]">{t("ZBEDEP Centro")}</span>}
                {localizacionActiva.esZbe && <span className="rounded-full border border-[#E8DDB5] bg-[#FAF6E6] px-2.5 py-1 text-[10px] font-bold text-[#826A2C]">{t("ZBE Madrid")}</span>}
                <BadgesSemaforo gestion={gestionLocal[localizacionActiva.id]} />
              </div>
            </div>
            <div className="px-5 pb-10 pt-5 sm:px-7">
              <div aria-label={t("Secciones de la ficha")} className="locamad-no-print grid grid-cols-3 gap-1 rounded-2xl border border-[#E7E5E0] bg-[#F8F8F6] p-1" role="tablist">
                {PESTANAS_FICHA.map(([id, etiqueta]) => (
                  <button
                    aria-controls={`ficha-panel-${id}`}
                    aria-selected={pestanaFichaActual === id}
                    className={`min-h-9 rounded-xl px-2 py-1.5 text-[11px] font-semibold leading-tight transition-all duration-200 sm:text-xs ${
                      pestanaFichaActual === id
                        ? "bg-white text-[#14362B] shadow-sm ring-1 ring-[#E7E5E0]"
                        : "text-[#6B6962] hover:text-[#14362B]"
                    }`}
                    id={`ficha-tab-${id}`}
                    key={id}
                    onClick={() => setPestanaFicha({ id: localizacionActiva.id, pestana: id })}
                    role="tab"
                    type="button"
                  >
                    {t(etiqueta)}
                  </button>
                ))}
              </div>

              <div
                aria-labelledby={`ficha-tab-tecnica`}
                className={`${pestanaFichaActual === "tecnica" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-tecnica"
                role="tabpanel"
              >
                <section>
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">{t("Espacio")}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Detail label={t("Tipo")} value={localizacionActiva.tipoEspacio} />
                    <Detail label={t("Estilo")} value={localizacionActiva.estilo} />
                    <Detail label={t("Titularidad")} value={localizacionActiva.titularidad} />
                    <Detail label={t("Municipio")} value={localizacionActiva.municipio} />
                    <Detail label={t("Distrito / barrio")} value={localizacionActiva.distritoBarrio} />
                    <Detail label={t("Coordenadas")} value={`${localizacionActiva.latitud.toFixed(5)}, ${localizacionActiva.longitud.toFixed(5)}`} />
                    <Detail label={t("Valoración")} value={`${localizacionActiva.valoracion} / 5`} />
                  </dl>
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Logística y accesos")}
                    {gestionLocal[localizacionActiva.id]?.estimado && (
                      <span className="ml-2 font-semibold normal-case tracking-normal text-[#8a6410]">{ETIQUETA_ESTIMADO}</span>
                    )}
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Detail icon={<Zap size={14} />} label={t("Potencia eléctrica")} value={localizacionActiva.potenciaElectricaKw != null ? `${localizacionActiva.potenciaElectricaKw} kW` : null} />
                    <Detail
                      icon={<Route size={14} />}
                      label={t("Acceso de camiones / gálibo")}
                      value={localizacionActiva.galiboCamionesM != null ? `Gálibo registrado: ${localizacionActiva.galiboCamionesM} m` : null}
                    />
                    <Detail label={t("Grupo electrógeno")} value="Acceso por verificar en visita técnica" />
                    <Detail icon={<Droplets size={14} />} label={t("Toma de agua")} value={localizacionActiva.tomaAgua ? t("Disponible") : t("No disponible")} />
                    <Detail icon={<Check size={14} />} label={t("Aseos")} value={localizacionActiva.aseosDisponibles ? t("Disponibles") : t("No disponibles")} />
                    <Detail icon={<Building2 size={14} />} label={t("Base de producción")} value={localizacionActiva.espacioBaseProd ? t("Disponible") : t("No disponible")} />
                    {textoBaseCercana(localizacionActiva) && (
                      <Detail icon={<Route size={14} />} label={t("Proximidad de base")} value={textoBaseCercana(localizacionActiva)} />
                    )}
                    <Detail label={t("Aparcamiento SER")} value={t(aparcamientoLabel[localizacionActiva.aparcamientoSer] ?? localizacionActiva.aparcamientoSer)} />
                  </dl>
                  
                  {/* Calculadora Reserva de Espacio */}
                  <div className="my-4 rounded-xl border border-[#E7E5E0] bg-[#F8F8F6] p-3.5">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">
                      {t("Calculadora Reserva de Espacio (Vía Pública)")}
                    </div>

                    <div className="space-y-2 text-sm text-[#2B2F2A]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Camión pesado / Grupo (14m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setCamionesPesados(Math.max(0, camionesPesados - 1))} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{camionesPesados}</span>
                          <button type="button" onClick={() => setCamionesPesados(camionesPesados + 1)} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Camión medio / Grip (10m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setCamionesMedios(Math.max(0, camionesMedios - 1))} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{camionesMedios}</span>
                          <button type="button" onClick={() => setCamionesMedios(camionesMedios + 1)} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Furgonetas rodaje (6m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setFurgonetas(Math.max(0, furgonetas - 1))} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{furgonetas}</span>
                          <button type="button" onClick={() => setFurgonetas(furgonetas + 1)} className="grid size-7 place-items-center rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#E7E5E0] pt-3 text-xs">
                      <div>
                        <span className="text-[#6B6962]">{t("Total")}: </span>
                        <span className="text-sm font-bold text-[#14362B]">
                          {(camionesPesados * 14) + (camionesMedios * 10) + (furgonetas * 6)} m
                        </span>
                      </div>
                      <div className="text-[#6B6962]">
                        ~{Math.ceil(((camionesPesados * 14) + (camionesMedios * 10) + (furgonetas * 6)) / 5)} plazas cordón
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <p aria-live="polite" className="text-xs text-[#6B6962]">{mensajeReserva}</p>
                      {puedeGestionar && (
                        <button
                          className="rounded-full bg-[#14362B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E271F] disabled:cursor-wait disabled:opacity-60"
                          disabled={guardandoReserva}
                          onClick={guardarReserva}
                          type="button"
                        >
                          {guardandoReserva ? t("Guardando...") : t("Guardar reserva")}
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Planta de Implantación y Logística")}
                  </h3>
                  <SetPlotter
                    fotoPortada={localizacionActiva.fotos.find((foto) => !esPlaceholder(foto)) ?? null}
                    key={localizacionActiva.id}
                    latitud={localizacionActiva.latitud}
                    longitud={localizacionActiva.longitud}
                    nombre={localizacionActiva.nombre}
                    onCambiar={(planta) => actualizarGestion(localizacionActiva.id, { planta })}
                    planta={leerPlanta(gestionLocal[localizacionActiva.id]?.planta)}
                  />
                </section>
              </div>

              <div
                aria-labelledby={`ficha-tab-permisos`}
                className={`${pestanaFichaActual === "permisos" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-permisos"
                role="tabpanel"
              >
                <section>
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Tramitación y Permisos Municipales (Madrid)")}
                  </h3>
                  <TramitacionMunicipal localizacion={localizacionActiva} />
                  <FechaPrevistaRodaje
                    entrada={entradaPresupuesto(localizacionActiva)}
                    gestion={gestionLocal[localizacionActiva.id]}
                    onCambiar={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                  />
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Permisos y gestión")}
                  </h3>
                  {localizacionActiva.permisos.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {localizacionActiva.permisos.map((permiso) => (
                        <article className="rounded-xl border border-[#E7E5E0] bg-white p-3" key={permiso.id}>
                          <p className="text-xs font-semibold">{permiso.tipo.replaceAll("_", " ")}</p>
                          <p className="mt-1 text-[11px] text-[#737a71]">
                            {permiso.organismo} · {permiso.estado.replaceAll("_", " ")}
                            {permiso.numeroRegistro ? ` · ${permiso.numeroRegistro}` : ""}
                          </p>
                          <p className="mt-1 text-[11px] text-[#737a71]">
                            Rodaje: {new Date(permiso.fechaRodajeInicio).toLocaleDateString(locale)} – {new Date(permiso.fechaRodajeFin).toLocaleDateString(locale)}
                          </p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#737a71]">{t("No hay permisos registrados para esta localización.")}</p>
                  )}
                  {localizacionActiva.asignaciones.some((asignacion) => asignacion.notasProduccion) ||
                  localizacionActiva.contactos.some((contacto) => contacto.notasTrato) ? (
                    <div className="mt-3 space-y-2">
                      {localizacionActiva.asignaciones
                        .filter((asignacion) => asignacion.notasProduccion)
                        .map((asignacion) => (
                          <p className="border-l-2 border-[#b88b43] bg-[#faf8f0] px-3 py-2 text-xs leading-5 text-[#5f6258]" key={asignacion.id}>
                            {asignacion.notasProduccion}
                          </p>
                        ))}
                      {localizacionActiva.contactos
                        .filter((contacto) => contacto.notasTrato)
                        .map((contacto) => (
                          <p className="border-l-2 border-[#b88b43] bg-[#faf8f0] px-3 py-2 text-xs leading-5 text-[#5f6258]" key={contacto.id}>
                            {contacto.notasTrato}
                          </p>
                        ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#737a71]">{t("Sin notas de permisos o producción.")}</p>
                  )}
                </section>

                {pestanaFichaActual === "permisos" && (
                  <section className="border-t border-[#F0EEE9] pt-5">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                      {t("Ventana Meteorológica (5 días)")}
                    </h3>
                    <VentanaMeteo
                      key={localizacionActiva.id}
                      latitud={localizacionActiva.latitud}
                      longitud={localizacionActiva.longitud}
                    />
                  </section>
                )}

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Orientación y Luz Solar")}
                  </h3>
                  <SunTrack
                    horaGuardada={gestionLocal[localizacionActiva.id]?.horaLuz}
                    key={localizacionActiva.id}
                    latitud={localizacionActiva.latitud}
                    longitud={localizacionActiva.longitud}
                    onCambiar={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                    orientacionGuardada={gestionLocal[localizacionActiva.id]?.orientacionFachada}
                    orientacionRegistrada={localizacionActiva.orientacionLuz}
                  />
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Luz Solar en Madrid (Fecha actual)")}
                  </h3>
                  <LuzSolarMadrid tipoEspacio={localizacionActiva.tipoEspacio} />
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">{t("Luz y sonido")}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Detail icon={<Sun size={14} />} label={t("Orientación solar")} value={localizacionActiva.orientacionLuz} />
                    <Detail
                      icon={<Compass size={14} />}
                      label={t("Azimut solar aprox. ahora")}
                      value={obtenerAzimutSolar(localizacionActiva.latitud, localizacionActiva.longitud)}
                    />
                    <Detail icon={<Volume2 size={14} />} label={t("Nivel de ruido")} value={localizacionActiva.nivelRuidoDb != null ? `${localizacionActiva.nivelRuidoDb} dB` : null} />
                  </dl>
                  <div className="locamad-no-print mt-3 flex flex-wrap gap-2">
                    <a
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                      href={`https://www.sunsurveyor.com/?latitude=${localizacionActiva.latitud}&longitude=${localizacionActiva.longitud}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <ExternalLink size={12} /> Sun Surveyor
                    </a>
                    <a
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                      href={`https://app.photoephemeris.com/?ll=${localizacionActiva.latitud},${localizacionActiva.longitud}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <ExternalLink size={12} /> Calcular luz solar
                    </a>
                    <a
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                      href={`https://www.google.com/maps/@?api=1&map_action=map&center=${localizacionActiva.latitud},${localizacionActiva.longitud}&zoom=19&basemap=satellite&tilt=45`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <ExternalLink size={12} /> Google Maps 3D
                    </a>
                    <EnlacesMapa
                      claseCatastro="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[11px] font-semibold text-[#747b72] hover:bg-[#f5f6f3]"
                      claseEnlace="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                      lugar={localizacionActiva}
                      onCatastro={() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
                    />
                  </div>
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Grado de verificación y scouting técnico")}
                  </h3>
                  {(() => {
                    const gestion = gestionLocal[localizacionActiva.id];
                    const nivel = nivelVerificacion(gestion?.verificacion);
                    const marcadas = checklistMarcada(gestion?.checklist);
                    const progreso = Math.round((marcadas.length / CHECKLIST_SCOUTING.length) * 100);
                    return (
                      <div className="mt-3 space-y-3">
                        <div aria-label={t("Grado de verificación técnica")} className="grid gap-1" role="radiogroup">
                          {NIVELES_VERIFICACION.map((opcion) => {
                            const activa = nivel === opcion.id;
                            return (
                              <button
                                aria-checked={activa}
                                className={`flex items-center gap-2 border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                                  activa
                                    ? `border-current font-semibold ${opcion.tono === "neutro" ? "bg-[#eceee9] text-[#31382f]" : clasesTonoSemaforo[opcion.tono]}`
                                    : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
                                }`}
                                key={opcion.id}
                                onClick={() => fijarVerificacion(localizacionActiva.id, opcion.id)}
                                role="radio"
                                type="button"
                              >
                                <span className={`size-2.5 shrink-0 rounded-full ${activa ? "bg-current" : "border border-[#b9c2b6]"}`} />
                                {t(opcion.etiqueta)}
                              </button>
                            );
                          })}
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#31382f]">
                            <span>Scouting técnico: {marcadas.length}/{CHECKLIST_SCOUTING.length} completado</span>
                            <span className="text-[#788276]">{progreso}%</span>
                          </div>
                          <div aria-hidden="true" className="mt-1 h-1.5 w-full bg-[#e3e6df]">
                            <div className={`h-full transition-all ${progreso === 100 ? "bg-[#3f9a5f]" : "bg-[#b68a3a]"}`} style={{ width: `${progreso}%` }} />
                          </div>
                          <ul className="mt-2.5 space-y-1.5">
                            {CHECKLIST_SCOUTING.map((item) => (
                              <li key={item.id}>
                                <label className="flex cursor-pointer items-start gap-2 text-xs leading-4 text-[#31382f]">
                                  <input
                                    checked={marcadas.includes(item.id)}
                                    className="mt-0.5 size-4 shrink-0 accent-[#14362B]"
                                    onChange={() => alternarChecklist(localizacionActiva.id, item.id)}
                                    type="checkbox"
                                  />
                                  {t(item.etiqueta)}
                                </label>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    );
                  })()}
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Evaluación rápida de rodaje")}
                  </h3>
                  <div className="mt-3 space-y-3">
                    <SemaforoSelector
                      etiqueta="Sonido directo"
                      onChange={(valor) => actualizarGestion(localizacionActiva.id, { sonido: valor })}
                      opciones={OPCIONES_SONIDO}
                      valor={gestionLocal[localizacionActiva.id]?.sonido ?? ""}
                    />
                    <SemaforoSelector
                      etiqueta="Ambientación de época"
                      onChange={(valor) => actualizarGestion(localizacionActiva.id, { epoca: valor })}
                      opciones={OPCIONES_EPOCA}
                      valor={gestionLocal[localizacionActiva.id]?.epoca ?? ""}
                    />
                  </div>
                </section>
              </div>

              <div
                aria-labelledby={`ficha-tab-propiedad`}
                className={`${pestanaFichaActual === "propiedad" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-propiedad"
                role="tabpanel"
              >
                <section>
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                    {t("Gestión de Propiedad y Contratación")}
                  </h3>
                  {(() => {
                    const gestion = gestionLocal[localizacionActiva.id] ?? {};
                    const campo = "mt-1 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-1.5 text-xs text-[#20251f] outline-none focus:border-[#718a72]";
                    const etiqueta = "block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#788276]";
                    return (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label className={`col-span-2 ${etiqueta}`}>
                          {t("Contacto / Administrador")}
                          <input
                            className={campo}
                            maxLength={200}
                            onChange={(event) => actualizarGestion(localizacionActiva.id, { contacto: event.target.value })}
                            placeholder={t("Nombre, teléfono o email")}
                            type="text"
                            value={gestion.contacto ?? ""}
                          />
                        </label>
                        <label className={etiqueta}>
                          Tarifa jornada de rodaje (€/día)
                          <input
                            className={campo}
                            inputMode="decimal"
                            min={0}
                            onChange={(event) => actualizarGestion(localizacionActiva.id, { tarifaRodaje: event.target.value })}
                            step="any"
                            type="number"
                            value={gestion.tarifaRodaje ?? ""}
                          />
                        </label>
                        <label className={etiqueta}>
                          Montaje / desmontaje (€/día)
                          <div className="flex gap-1">
                            <input
                              className={campo}
                              inputMode="decimal"
                              min={0}
                              onChange={(event) => actualizarGestion(localizacionActiva.id, { tarifaMontaje: event.target.value })}
                              step="any"
                              type="number"
                              value={gestion.tarifaMontaje ?? ""}
                            />
                            <button
                              className="mt-1 shrink-0 border border-[#14362B] px-2 text-[10px] font-semibold text-[#14362B] hover:bg-[#f5f6f3] disabled:opacity-40"
                              disabled={parseImporte(gestion.tarifaRodaje) === null}
                              onClick={() => {
                                const rodaje = parseImporte(gestion.tarifaRodaje);
                                if (rodaje !== null) {
                                  actualizarGestion(localizacionActiva.id, { tarifaMontaje: String(rodaje / 2) });
                                }
                              }}
                              title={t("Rellena la tarifa de montaje con el 50% de la de rodaje")}
                              type="button"
                            >
                              {t("50% de rodaje")}
                            </button>
                          </div>
                        </label>
                        <label className={etiqueta}>
                          {t("Seguro de RC mínimo exigido")}
                          <select
                            className={campo}
                            onChange={(event) => actualizarGestion(localizacionActiva.id, { seguro: event.target.value })}
                            value={gestion.seguro ?? SEGUROS_RC[0]}
                          >
                            {SEGUROS_RC.map((seguro) => (
                              <option key={seguro} value={seguro}>
                                {seguro}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={etiqueta}>
                          {t("Horario de carga/descarga o ruido")}
                          <input
                            className={campo}
                            maxLength={200}
                            onChange={(event) => actualizarGestion(localizacionActiva.id, { horario: event.target.value })}
                            placeholder="Ej. 8:00-20:00, sin ruido tras 22:00"
                            type="text"
                            value={gestion.horario ?? ""}
                          />
                        </label>
                      </div>
                    );
                  })()}
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">
                      {t("Notas de jefatura de localizaciones")}
                    </span>
                    <textarea
                      className="mt-3 min-h-20 w-full resize-y rounded-xl border border-[#E7E5E0] bg-white p-2.5 text-xs text-[#20251f] outline-none focus:border-[#718a72]"
                      maxLength={1500}
                      onChange={(event) =>
                        setNotasJefatura((notas) => ({ ...notas, [localizacionActiva.id]: event.target.value }))
                      }
                      placeholder={t("Notas rápidas de scouting (se incluyen en la ficha del dossier)")}
                      value={notasJefatura[localizacionActiva.id] ?? ""}
                    />
                  </label>
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">{t("Contactos responsables")}</h3>
                    <span className="font-mono text-[11px] text-[#798176]">{localizacionActiva.contactos.length}</span>
                  </div>
                  {localizacionActiva.contactos.length === 0 ? (
                    <p className="mt-3 text-xs text-[#737a71]">{t("No hay contactos registrados.")}</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {localizacionActiva.contactos.map((contacto) => (
                        <article className="rounded-xl border border-[#E7E5E0] bg-white p-3.5" key={contacto.id}>
                          <p className="text-sm font-semibold">{contacto.nombre}</p>
                          {contacto.rolCargo && <p className="mt-0.5 text-xs text-[#737a71]">{contacto.rolCargo}</p>}
                          {contacto.telefono && (
                            <a className="mt-2 flex items-center gap-2 text-xs text-[#14362B] hover:underline" href={`tel:${contacto.telefono}`}>
                              <Phone size={13} /> {contacto.telefono}
                            </a>
                          )}
                          {contacto.email && (
                            <a className="mt-1.5 flex items-center gap-2 text-xs text-[#14362B] hover:underline" href={`mailto:${contacto.email}`}>
                              <Mail size={13} /> {contacto.email}
                            </a>
                          )}
                          {contacto.notasTrato && (
                            <div className="mt-3 border-l-2 border-[#b88b43] bg-[#faf8f0] px-3 py-2">
                              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#84724b]">{t("Notas de acceso / acometida")}</p>
                              <p className="mt-1 text-xs leading-5 text-[#5f6258]">{contacto.notasTrato}</p>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="border-t border-[#F0EEE9] pt-5">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A0784A]">{t("Proyectos")}</h3>
                  {proyectos.length === 0 ? (
                    <p className="mt-3 text-xs text-[#747b72]">Crea un proyecto con «+ Nuevo proyecto» para asignarle localizaciones.</p>
                  ) : (
                    <ul className="mt-3 space-y-1.5">
                      {proyectos.map((proyecto) => {
                        const asignado = localizacionActiva.asignaciones.some((asignacion) => asignacion.proyectoId === proyecto.id);
                        return (
                          <li key={proyecto.id}>
                            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#31382f]">
                              <input
                                checked={asignado}
                                className="size-4 accent-[#14362B]"
                                disabled={!puedeGestionar}
                                onChange={() => alternarProyectoEnLocalizacion(localizacionActiva, proyecto.id)}
                                type="checkbox"
                              />
                              <span className="min-w-0 truncate">{proyecto.nombre}</span>
                              <span className="shrink-0 text-[10px] text-[#7b8179]">
                                {t(estadoGeneralProyectoLabel[proyecto.estado ?? ""] ?? "Activo")}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {puedeGestionar && (
                  <GaleriaFotosLocalizacion
                    fotosIniciales={localizacionActiva.fotos}
                    key={localizacionActiva.id}
                    localizacionId={localizacionActiva.id}
                  />
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Barra de navegación inferior móvil fija (Bottom Navigation Bar) */}
      <nav
        aria-label={t("Navegación móvil")}
        className={`fixed bottom-0 left-0 right-0 z-50 grid items-end border-t border-[#294236] bg-[#142921] px-2 pb-[env(safe-area-inset-bottom,0px)] text-white shadow-2xl md:hidden ${
          puedeGestionar ? "grid-cols-[1fr_auto_1fr]" : "grid-cols-2"
        }`}
      >
        <button
          aria-pressed={vistaMovil === "lista"}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 py-1 text-xs font-medium transition-all duration-200 active:scale-95 ${
            vistaMovil === "lista" ? "font-bold text-emerald-400" : "text-neutral-400 hover:text-white"
          }`}
          onClick={() => {
            setVistaMovil("lista");
            setLocalizacionActivaId(null);
          }}
          type="button"
        >
          <ListIcon size={24} />
          <span>{t("Catálogo")}</span>
        </button>

        {puedeGestionar && (
          <button
            aria-label={t("Captura rápida")}
            className="-mt-5 mb-1 flex min-w-[8.5rem] flex-col items-center justify-center gap-0.5 rounded-3xl border-4 border-[#142921] bg-emerald-600 px-4 py-2 text-white shadow-lg transition-all duration-200 active:scale-95"
            onClick={() => setCapturaRapida(true)}
            type="button"
          >
            <Plus size={26} strokeWidth={2.4} />
            <span className="text-[11px] font-bold leading-none">{t("Captura Rápida")}</span>
          </button>
        )}

        <button
          aria-pressed={vistaMovil === "mapa"}
          className={`flex min-h-16 flex-col items-center justify-center gap-1 py-1 text-xs font-medium transition-all duration-200 active:scale-95 ${
            vistaMovil === "mapa" ? "font-bold text-emerald-400" : "text-neutral-400 hover:text-white"
          }`}
          onClick={() => {
            setVistaMovil("mapa");
            setLocalizacionActivaId(null);
          }}
          type="button"
        >
          <MapIcon size={24} />
          <span>{t("Mapa")}</span>
        </button>
      </nav>

      {(modalNuevaLocalizacion || localizacionEditando) && puedeGestionar && (
        <ModalFormularioLocalizacion
          guardando={guardandoFormulario}
          inicial={
            localizacionEditando
              ? {
                  localizacion: localizacionEditando,
                  gestion: gestionLocal[localizacionEditando.id],
                  estado: estadoActual(localizacionEditando),
                  notasJefatura: notasJefatura[localizacionEditando.id],
                  proyectoId: localizacionEditando.asignaciones[0]?.proyectoId ?? null,
                }
              : undefined
          }
          key={localizacionEditando?.id ?? "nueva"}
          modo={localizacionEditando ? "editar" : "crear"}
          onCancel={() => {
            setModalNuevaLocalizacion(false);
            setLocalizacionEditando(null);
          }}
          onSave={(resultado) => void guardarFormulario(resultado)}
          proyectoPorDefecto={proyectoActivoId === "todos" ? null : proyectoActivoId}
          catalogo={localizacionesCatalogo}
          proyectos={proyectos}
        />
      )}

      {capturaRapida && puedeGestionar && (
        <CapturaRapida
          guardando={guardandoFormulario}
          onCerrar={() => setCapturaRapida(false)}
          onGuardar={(resultado) => void guardarFormulario(resultado, { rapido: true })}
          proyectoId={proyectoActivoId === "todos" ? null : proyectoActivoId}
          proyectoNombre={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
        />
      )}

      {modalNuevoProyecto && puedeGestionar && (
        <ModalProyectoLocal onCancel={() => setModalNuevoProyecto(false)} onSave={crearProyectoLocal} />
      )}

      {documentoActivo &&
        (() => {
          const localizacion = localizacionesCatalogo.find((item) => item.id === documentoActivo.id);
          if (!localizacion) return null;
          return (
            <DocumentacionOperativa
              catalogo={localizacionesCatalogo}
              datos={datosDocumentoDe(localizacion)}
              key={`${localizacion.id}-${documentoActivo.pestana}`}
              onClose={() => setDocumentoActivo(null)}
              pestanaInicial={documentoActivo.pestana}
            />
          );
        })()}

      {modalRuta && localizacionesSeleccionadas.length >= 2 && (
        <PlanificadorRuta
          gestion={gestionLocal}
          localizaciones={localizacionesSeleccionadas
            .map((id) => localizacionesCatalogo.find((localizacion) => localizacion.id === id))
            .filter((localizacion): localizacion is Localizacion => Boolean(localizacion))}
          onClose={() => setModalRuta(false)}
        />
      )}

      {modalCalculadora && (
        <div
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setModalCalculadora(false)}
        >
          <div
            className="max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <CalculadoraLogistica
              localizaciones={localizacionesCatalogo}
              onClose={() => setModalCalculadora(false)}
              productora={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.productora ?? null}
              proyectoNombre={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
            />
          </div>
        </div>
      )}

      {modalPanelProyecto && (
        <PanelControlProyecto
          entradas={localizacionesCatalogo
            .filter(
              (localizacion) =>
                proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId),
            )
            .map(entradaPresupuesto)}
          gestion={gestionLocal}
          nombreProyecto={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
          objetivo={presupuestosPrevistos[proyectoActivoId] ?? null}
          onCambiarGestion={actualizarGestion}
          onCambiarObjetivo={(valor) =>
            setPresupuestosPrevistos((actuales) => {
              const siguientes = { ...actuales };
              if (valor === null) delete siguientes[proyectoActivoId];
              else siguientes[proyectoActivoId] = valor;
              return siguientes;
            })
          }
          onClose={() => setModalPanelProyecto(false)}
          onNotificar={setNotificacion}
          proyectoId={proyectoActivoId}
        />
      )}

      {modalComparar &&
        createPortal(
          <ComparadorLocalizaciones
            basesCercanas={basesCercanas}
            gestion={gestionLocal}
            localizaciones={localizacionesSeleccionadas
              .map((id) => localizacionesCatalogo.find((localizacion) => localizacion.id === id))
              .filter((localizacion): localizacion is Localizacion => Boolean(localizacion))
              .map((localizacion) => ({ ...localizacion, estado: estadoActual(localizacion) }))}
            onClose={() => setModalComparar(false)}
          />,
          document.body,
        )}

      {dossierLocalizaciones &&
        createPortal(
          <div
            aria-label={t("Vista previa del dossier de scouting")}
            aria-modal="true"
            className="locamad-dossier-modal fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-2 backdrop-blur-[2px] sm:p-4"
            onClick={() => setDossierLocalizaciones(null)}
            role="dialog"
          >
            <div
              className="locamad-dossier-frame flex max-h-[95dvh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-[#F1F0EC] shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="locamad-dossier-toolbar flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#F0EEE9] bg-white px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#A0784A]">{t("Vista previa")}</p>
                  <p className="truncate text-sm font-semibold tracking-tight text-[#14362B] sm:text-base">
                    Dossier de scouting ({dossierLocalizaciones.length})
                  </p>
                </div>
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#465344]">
                  <input
                    checked={ocultarImportes}
                    className="size-3.5 accent-[#14362B]"
                    onChange={(event) => setOcultarImportes(event.target.checked)}
                    type="checkbox"
                  />
                  {t("Ocultar importes económicos")}
                </label>
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#465344]">
                  <input
                    checked={incluirChecklist}
                    className="size-3.5 accent-[#14362B]"
                    onChange={(event) => setIncluirChecklist(event.target.checked)}
                    type="checkbox"
                  />
                  {t("Incluir checklist de scouting técnico")}
                </label>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0E271F]"
                    onClick={exportarDossierPdf}
                    type="button"
                  >
                    <Printer size={14} /> {t("Exportar Dossier PDF")}
                  </button>
                  <button
                    aria-label={t("Cerrar vista previa")}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E5E0] text-[#465344] transition-colors hover:bg-[#F8F8F6]"
                    onClick={() => setDossierLocalizaciones(null)}
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="locamad-dossier-scroll min-h-0 flex-1 overflow-y-auto p-2 sm:p-6">
                <DossierScouting
                  localizaciones={dossierLocalizaciones}
                  gestion={gestionLocal}
                  notasJefatura={notasJefatura}
                  incluirChecklist={incluirChecklist}
                  ocultarImportes={ocultarImportes}
                  proyectoId={proyectoActivoId === "todos" ? null : proyectoActivoId}
                  proyectoNombre={
                    proyectoActivoId === "todos"
                      ? null
                      : proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null
                  }
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function Detail({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string | null;
}) {
  const { t } = useIdioma();
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.05em] text-[#838a80]">
        {icon && <span className="text-[#687c67]">{icon}</span>}{t(label)}
      </dt>
      <dd className="mt-1 break-words text-xs font-medium leading-5 text-[#31382f]">{value ?? t("No especificado")}</dd>
    </div>
  );
}

// Portada editorial para localizaciones sin fotografía: degradado verde bosque, retícula de plano y categoría.
function PortadaSinFoto({ categoria, grande = false }: { categoria: string; grande?: boolean }) {
  const { t } = useIdioma();
  return (
    <span aria-hidden="true" className="absolute inset-0 overflow-hidden bg-gradient-to-br from-[#14362B] via-[#193F32] to-[#234E3F]">
      <span
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)",
          backgroundSize: grande ? "96px 96px, 96px 96px, 24px 24px, 24px 24px" : "64px 64px, 64px 64px, 16px 16px, 16px 16px",
          backgroundPosition: "-1px -1px",
        }}
      />
      <span className="absolute -right-6 -top-10 size-48 rounded-full border border-white/10" />
      <span className="absolute -right-2 -top-6 size-32 rounded-full border border-dashed border-white/10" />
      <Building2
        className={`absolute text-white/[0.09] ${grande ? "-bottom-6 right-6 size-56" : "-bottom-4 right-3 size-32"}`}
        strokeWidth={0.9}
      />
      <span className={`absolute left-0 top-0 flex items-center gap-1.5 text-white/55 ${grande ? "p-5" : "p-3 pt-14"}`}>
        <Camera size={grande ? 18 : 14} strokeWidth={1.6} />
        <span className="text-[9px] font-semibold uppercase tracking-[0.22em]">{t("Pendiente de foto")}</span>
      </span>
      <span className={`absolute inset-x-0 bottom-0 ${grande ? "p-6" : "p-3.5"}`}>
        <span className="block text-[9px] font-semibold uppercase tracking-[0.28em] text-[#D9B98C]">{t("LocaMAD · Localización")}</span>
        <span
          className={`mt-1 line-clamp-2 block font-serif italic leading-tight text-white ${grande ? "text-3xl" : "text-xl"}`}
        >
          {categoria || "Localización"}
        </span>
      </span>
    </span>
  );
}

function CarruselFotos({
  fotos,
  nombre,
  categoria,
  onAñadirFoto,
}: {
  fotos: string[];
  nombre: string;
  categoria: string;
  onAñadirFoto?: () => void;
}) {
  const { t } = useIdioma();
  const [indice, setIndice] = useState(0);
  const [visorAbierto, setVisorAbierto] = useState(false);

  useEffect(() => {
    if (!visorAbierto) return;
    // En fase de captura y deteniendo la propagación: Escape cierra el visor y no la ficha que hay debajo.
    const cerrarConEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setVisorAbierto(false);
    };
    window.addEventListener("keydown", cerrarConEscape, true);
    return () => window.removeEventListener("keydown", cerrarConEscape, true);
  }, [visorAbierto]);

  if (fotos.length === 0) {
    return (
      <div className="relative aspect-[16/8] overflow-hidden rounded-2xl">
        <PortadaSinFoto categoria={categoria} grande />
        <span className="sr-only">{t("No hay fotografías registradas")}</span>
        {onAñadirFoto && (
          <button
            className="locamad-no-print absolute bottom-4 right-4 flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#14362B] shadow-lg transition-transform hover:scale-[1.03]"
            onClick={onAñadirFoto}
            type="button"
          >
            <ImagePlus size={14} /> {t("Subir foto de portada")}
          </button>
        )}
      </div>
    );
  }

  const indiceVisible = indice % fotos.length;

  return (
    <figure className="relative overflow-hidden rounded-2xl bg-[#EDECE8]">
      <button
        aria-label={`Ampliar fotografía ${indiceVisible + 1} de ${nombre}`}
        className="block w-full cursor-zoom-in"
        onClick={() => setVisorAbierto(true)}
        type="button"
      >
        <Image
          alt={`${nombre}, fotografía ${indiceVisible + 1}`}
          className="aspect-[16/8] w-full object-cover"
          height={800}
          loading="eager"
          unoptimized
          src={fotos[indiceVisible]}
          width={1600}
        />
      </button>
      {fotos.length > 1 && (
        <>
          <button
            aria-label={t("Fotografía anterior")}
            className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#14362B] shadow"
            onClick={() => setIndice((actual) => (actual - 1 + fotos.length) % fotos.length)}
            type="button"
          >
            ‹
          </button>
          <button
            aria-label={t("Fotografía siguiente")}
            className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#14362B] shadow"
            onClick={() => setIndice((actual) => (actual + 1) % fotos.length)}
            type="button"
          >
            ›
          </button>
          <figcaption className="absolute bottom-3 left-3 rounded-full bg-[#0E1A15]/70 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
            {indiceVisible + 1} / {fotos.length}
          </figcaption>
        </>
      )}
      {visorAbierto && typeof document !== "undefined" && createPortal(
        <div
          aria-label={`Fotografía ampliada de ${nombre}`}
          aria-modal="true"
          className="fixed inset-0 z-[1400] flex items-center justify-center bg-[#101613]/95 p-4 sm:p-8"
          onClick={() => setVisorAbierto(false)}
          role="dialog"
        >
          <button
            aria-label={t("Cerrar visor")}
            className="absolute right-4 top-4 z-10 grid size-10 place-items-center border border-white/30 bg-black/40 text-white hover:bg-black/70"
            onClick={() => setVisorAbierto(false)}
            type="button"
          >
            <X size={20} />
          </button>
          <div className="relative h-full max-h-[90vh] w-full max-w-6xl" onClick={(event) => event.stopPropagation()}>
            <Image alt={`${nombre}, fotografía ampliada`} className="object-contain" fill sizes="100vw" src={fotos[indiceVisible]} unoptimized />
          </div>
        </div>,
        document.body,
      )}
    </figure>
  );
}

function BadgesSemaforo({
  gestion,
  sinVerificacion = false,
}: {
  gestion: Partial<GestionLocalizacion> | undefined;
  sinVerificacion?: boolean;
}) {
  const { t } = useIdioma();
  const verificacion = NIVELES_VERIFICACION.find((nivel) => nivel.id === nivelVerificacion(gestion?.verificacion)) ?? NIVELES_VERIFICACION[0];
  const sonido = OPCIONES_SONIDO.find((opcion) => opcion.id === gestion?.sonido);
  const epoca = OPCIONES_EPOCA.find((opcion) => opcion.id === gestion?.epoca);
  return (
    <>
      {!sinVerificacion && <span
        className={`px-2 py-1 text-[10px] font-bold tracking-wide ${
          verificacion.tono === "neutro" ? "bg-[#eceee9] text-[#5d675b]" : clasesTonoSemaforo[verificacion.tono]
        }`}
        title={t(verificacion.etiqueta)}
      >
        {t(verificacion.corta)}
      </span>}
      {gestion?.estimado && verificacion.id !== "estimado" && (
        <span className="bg-[#fbf0d2] px-2 py-1 text-[10px] font-semibold text-[#8a6410]" title="Gálibo, potencia y base inferidos del tipo de lugar">
          {ETIQUETA_ESTIMADO}
        </span>
      )}
      {sonido && <span className={`px-2 py-1 text-[10px] font-semibold ${clasesTonoSemaforo[sonido.tono]}`}>{t(sonido.corta)}</span>}
      {epoca && <span className={`px-2 py-1 text-[10px] font-semibold ${clasesTonoSemaforo[epoca.tono]}`}>{t(epoca.corta)}</span>}
    </>
  );
}

function SemaforoSelector<T extends string>({
  etiqueta,
  opciones,
  valor,
  onChange,
}: {
  etiqueta: string;
  opciones: ReadonlyArray<{ id: T; etiqueta: string; tono: TonoSemaforo }>;
  valor: T | "";
  onChange: (valor: T | "") => void;
}) {
  const { t } = useIdioma();
  const puntos: Record<TonoSemaforo, string> = { verde: "bg-[#3f9a5f]", ambar: "bg-[#d9a21b]", rojo: "bg-[#c4503f]" };
  return (
    <div role="radiogroup" aria-label={t(etiqueta)}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#788276]">{t(etiqueta)}</p>
      <div className="mt-1.5 flex flex-col gap-1">
        {opciones.map((opcion) => {
          const activa = valor === opcion.id;
          return (
            <button
              aria-checked={activa}
              className={`flex items-center gap-2 border px-2 py-1.5 text-left text-[11px] transition-colors ${
                activa ? `border-current font-semibold ${clasesTonoSemaforo[opcion.tono]}` : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
              }`}
              key={opcion.id}
              onClick={() => onChange(activa ? "" : opcion.id)}
              role="radio"
              type="button"
            >
              <span className={`size-2.5 shrink-0 rounded-full ${puntos[opcion.tono]}`} />
              {t(opcion.etiqueta)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EnlacesMapa({
  lugar,
  incluirMaps = true,
  compacto = false,
  claseEnlace,
  claseCatastro,
  onCatastro,
}: {
  lugar: { nombre: string; direccion: string; municipio?: string | null; latitud: number; longitud: number };
  incluirMaps?: boolean;
  /** Muestra solo iconos (con etiqueta accesible) en lugar de texto. */
  compacto?: boolean;
  claseEnlace: string;
  claseCatastro: string;
  onCatastro: () => void;
}) {
  const { t } = useIdioma();
  return (
    <>
      {incluirMaps && (
        <a
          className={claseEnlace}
          href={urlGoogleMaps(lugar)}
          onClick={(event) => event.stopPropagation()}
          rel="noreferrer"
          target="_blank"
          title={t("Abrir en Google Maps")}
        >
          {compacto ? <><MapIcon aria-hidden="true" size={15} /><span className="sr-only">Maps</span></> : "Maps"}
        </a>
      )}
      <a
        className={claseEnlace}
        href={urlStreetView(lugar.latitud, lugar.longitud)}
        onClick={(event) => event.stopPropagation()}
        rel="noreferrer"
        target="_blank"
        title="Street View (tiro de cámara): aceras, arbolado, bolardos y gálibos"
      >
        {compacto ? <><Eye aria-hidden="true" size={15} /><span className="sr-only">Street View</span></> : "Street View"}
      </a>
      <a
        className={claseCatastro}
        href={URL_VISOR_CATASTRO}
        onClick={(event) => {
          event.stopPropagation();
          void navigator.clipboard?.writeText(`${lugar.latitud}, ${lugar.longitud}`).then(onCatastro, () => undefined);
        }}
        rel="noreferrer"
        target="_blank"
        title="Abre el visor del Catastro y copia las coordenadas para localizar la parcela"
      >
        {compacto ? <><Landmark aria-hidden="true" size={15} /><span className="sr-only">{t("Sede del Catastro")}</span></> : "Sede del Catastro"}
      </a>
    </>
  );
}

function ComparadorLocalizaciones({
  localizaciones,
  basesCercanas,
  gestion,
  onClose,
}: {
  localizaciones: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  basesCercanas: Map<string, { nombre: string; km: number } | null>;
  onClose: () => void;
}) {
  const { t } = useIdioma();
  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onClose]);

  const datos = localizaciones.map((localizacion) => {
    const base = localizacion.espacioBaseProd ? null : basesCercanas.get(localizacion.id) ?? null;
    const galibo = localizacion.galiboCamionesM;
    const puntosLogistica =
      (localizacion.espacioBaseProd ? 3 : 0) +
      (galibo != null ? (galibo >= 4 ? 2 : galibo >= 3.5 ? 1 : 0) : 0) +
      (localizacion.tomaAgua ? 0.5 : 0) -
      (localizacion.espacioBaseProd ? 0 : Math.min(base?.km ?? 10, 10) / 20);
    return {
      localizacion,
      base,
      puntosLogistica,
      dias: calcularTramitacionMunicipal(localizacion).antelacionDias,
    };
  });
  const mejorLogistica = Math.max(...datos.map((dato) => dato.puntosLogistica));
  const menosDias = Math.min(...datos.map((dato) => dato.dias));
  const mejorGalibo = Math.max(...datos.map((dato) => dato.localizacion.galiboCamionesM ?? -1));
  const mejorPotencia = Math.max(...datos.map((dato) => dato.localizacion.potenciaElectricaKw ?? -1));
  const hayEmpateLogistica = datos.every((dato) => dato.puntosLogistica === mejorLogistica);
  const hayEmpateDias = datos.every((dato) => dato.dias === menosDias);

  const bueno = "bg-[#e1f0e5] font-semibold text-[#2c6b44]";
  const filas: Array<{ etiqueta: string; celda: (dato: (typeof datos)[number]) => { texto: React.ReactNode; mejor?: boolean } }> = [
    {
      etiqueta: "Distrito / ZBEDEP",
      celda: ({ localizacion }) => ({
        texto: (
          <>
            {localizacion.distritoBarrio || localizacion.municipio}
            <span className={`ml-1.5 px-1.5 py-0.5 text-[10px] font-bold ${localizacion.esZbedepCentro ? "bg-[#f9e9df] text-[#a24e32]" : "bg-[#f0f2ed] text-[#5d675b]"}`}>
              {localizacion.esZbedepCentro ? "ZBEDEP Centro" : "Sin ZBEDEP"}
            </span>
          </>
        ),
      }),
    },
    {
      etiqueta: "Potencia (kW)",
      celda: ({ localizacion }) => ({
        texto: localizacion.potenciaElectricaKw != null ? `${localizacion.potenciaElectricaKw} kW` : "—",
        mejor: localizacion.potenciaElectricaKw != null && localizacion.potenciaElectricaKw === mejorPotencia,
      }),
    },
    {
      etiqueta: "Gálibo máximo",
      celda: ({ localizacion }) => ({
        texto: localizacion.galiboCamionesM != null ? `${localizacion.galiboCamionesM} m` : "—",
        mejor: localizacion.galiboCamionesM != null && localizacion.galiboCamionesM === mejorGalibo,
      }),
    },
    {
      etiqueta: "Base de producción",
      celda: ({ localizacion, base }) => ({
        texto: localizacion.espacioBaseProd
          ? "Base propia"
          : base
            ? `Más cercana: ${base.nombre} (~${formatearKm(base.km)})`
            : "Sin base en catálogo",
        mejor: localizacion.espacioBaseProd,
      }),
    },
    {
      etiqueta: "Toma de agua",
      celda: ({ localizacion }) => ({ texto: localizacion.tomaAgua ? t("Sí") : "No", mejor: localizacion.tomaAgua }),
    },
    {
      etiqueta: "Plazo de permisos municipales",
      celda: ({ dias }) => ({
        texto: dias > 0 ? `${dias} días hábiles` : "Sin plazo obligatorio",
        mejor: !hayEmpateDias && dias === menosDias,
      }),
    },
    {
      etiqueta: "Sonido directo",
      celda: ({ localizacion }) => {
        const opcion = OPCIONES_SONIDO.find((item) => item.id === gestion[localizacion.id]?.sonido);
        return {
          texto: opcion ? <span className={`px-2 py-0.5 text-[11px] font-semibold ${clasesTonoSemaforo[opcion.tono]}`}>{t(opcion.corta)}</span> : "—",
          mejor: opcion?.tono === "verde",
        };
      },
    },
    {
      etiqueta: "Ambientación de época",
      celda: ({ localizacion }) => {
        const opcion = OPCIONES_EPOCA.find((item) => item.id === gestion[localizacion.id]?.epoca);
        return {
          texto: opcion ? <span className={`px-2 py-0.5 text-[11px] font-semibold ${clasesTonoSemaforo[opcion.tono]}`}>{t(opcion.corta)}</span> : "—",
          mejor: opcion?.tono === "verde",
        };
      },
    },
    {
      etiqueta: "Estado",
      celda: ({ localizacion }) => ({
        texto: (
          <span className={`px-2 py-0.5 text-[11px] font-semibold ${colorEstadoLocalizacion(localizacion.estado)}`}>
            {t(estadoLabel[localizacion.estado] ?? localizacion.estado)}
          </span>
        ),
      }),
    },
    {
      etiqueta: "Veredicto",
      celda: ({ puntosLogistica, dias }) => {
        const etiquetas = [
          !hayEmpateLogistica && puntosLogistica === mejorLogistica ? "Mejor logística" : null,
          !hayEmpateDias && dias === menosDias ? "Menos trámites" : null,
        ].filter(Boolean);
        return {
          texto: etiquetas.length > 0 ? etiquetas.join(" · ") : "—",
          mejor: etiquetas.length > 0,
        };
      },
    },
  ];

  return (
    <div
      aria-label={t("Comparador técnico de localizaciones")}
      aria-modal="true"
      className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-2 backdrop-blur-[2px] sm:p-4 print:hidden"
      onClick={onClose}
      role="dialog"
    >
      <div
        className="flex max-h-[95dvh] w-full max-w-[1000px] flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#F0EEE9] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#A0784A]">{t("Comparador cara a cara")}</p>
            <p className="truncate text-sm font-semibold tracking-tight text-[#14362B] sm:text-base">{t("Matriz técnica de viabilidad")}</p>
          </div>
          <button
            aria-label={t("Cerrar comparador")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E7E5E0] text-[#465344] hover:bg-[#F8F8F6]"
            onClick={onClose}
            type="button"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#dfe3db] align-bottom">
                <th className="w-36 p-2 text-[10px] font-bold uppercase tracking-wider text-[#788276]">{t("Localización")}</th>
                {datos.map(({ localizacion }) => (
                  <th className="p-2 align-top" key={localizacion.id}>
                    <div className="relative mb-2 aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#EDECE8]">
                      {localizacion.fotos.some((foto) => !esPlaceholder(foto)) ? (
                        <Image
                          alt={`Foto de ${localizacion.nombre}`}
                          className="object-cover"
                          fill
                          sizes="300px"
                          src={localizacion.fotos.find((foto) => !esPlaceholder(foto)) ?? ""}
                          unoptimized
                        />
                      ) : (
                        <PortadaSinFoto categoria={localizacion.tipoEspacio} />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#20251f]">{localizacion.nombre}</p>
                    <p className="text-[11px] font-normal text-[#747b72]">{localizacion.direccion}</p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr className="border-b border-[#edf0e9]" key={fila.etiqueta}>
                  <th className="p-2 text-[11px] font-semibold text-[#596158]">{t(fila.etiqueta)}</th>
                  {datos.map((dato) => {
                    const { texto, mejor } = fila.celda(dato);
                    return (
                      <td className={`p-2 ${mejor ? bueno : "text-[#31382f]"}`} key={dato.localizacion.id}>
                        {texto}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="shrink-0 border-t border-[#dfe3db] px-3 py-2 text-[10px] text-[#747b72]">
          En verde: mejor valor entre las localizaciones comparadas. Veredicto orientativo (base de producción, gálibo, agua y plazo de permisos).
        </p>
      </div>
    </div>
  );
}

const MADRID = { latitud: 40.4168, longitud: -3.7038 };
const formatoHoraMadrid = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

function calcularLuzSolarMadrid(fecha: Date) {
  const t = SunCalc.getTimes(fecha, MADRID.latitud, MADRID.longitud);
  const { sunrise, goldenHourEnd, goldenHour, sunset } = t;
  const valido = (d: Date | null): d is Date => d !== null && !Number.isNaN(d.getTime());
  if (!valido(sunrise) || !valido(goldenHourEnd) || !valido(goldenHour) || !valido(sunset)) return null;
  const minutosLuz = Math.round((sunset.getTime() - sunrise.getTime()) / 60000);
  return {
    orto: formatoHoraMadrid.format(sunrise),
    doradaMananaFin: formatoHoraMadrid.format(goldenHourEnd),
    doradaTardeInicio: formatoHoraMadrid.format(goldenHour),
    ocaso: formatoHoraMadrid.format(sunset),
    horasLuz: `${Math.floor(minutosLuz / 60)} h ${String(minutosLuz % 60).padStart(2, "0")} min`,
  };
}

function LuzSolarMadrid({ tipoEspacio, impresion = false }: { tipoEspacio: string; impresion?: boolean }) {
  const { t } = useIdioma();
  const luz = calcularLuzSolarMadrid(new Date());
  const exterior = ESPACIO_VIA_PUBLICA.test(tipoEspacio);
  if (!luz) return <p className="locamad-dossier-muted mt-3 text-[11px] text-[#596158]">{t("Sin datos de luz solar para hoy.")}</p>;
  const filas: Array<[string, string]> = [
    ["Orto (salida del sol)", luz.orto],
    ["Hora dorada de mañana", `${luz.orto} – ${luz.doradaMananaFin}`],
    ["Hora dorada de tarde", `${luz.doradaTardeInicio} – ${luz.ocaso}`],
    ["Ocaso (puesta de sol)", luz.ocaso],
    ["Luz útil del día", luz.horasLuz],
  ];
  const nota = exterior
    ? "Localización exterior: la luz natural condiciona directamente el plan de rodaje."
    : "Localización interior: la luz natural afecta solo a ventanas y accesos.";

  if (impresion) {
    return (
      <div className="locamad-dossier-sun">
        <dl>
          {filas.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt>{t(etiqueta)}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
        <p>{nota}</p>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {filas.map(([etiqueta, valor]) => (
          <div className="border border-[#dfe3db] bg-white px-2 py-1.5" key={etiqueta}>
            <p className="text-[9px] uppercase tracking-[0.06em] text-[#7b8179]">{t(etiqueta)}</p>
            <p className="mt-0.5 text-xs font-bold text-[#183d32]">{valor}</p>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-[#596158]">
        <span className="mr-1.5 border border-[#14362B] px-1.5 py-0.5 text-[10px] font-bold text-[#14362B]">
          {exterior ? "EXTERIOR" : "INTERIOR"}
        </span>
        {nota}
      </p>
    </div>
  );
}

function baseMasCercana(localizacion: Localizacion, catalogo: Localizacion[]) {
  let mejor: { nombre: string; km: number } | null = null;
  for (const candidata of catalogo) {
    if (!candidata.espacioBaseProd || candidata.id === localizacion.id) continue;
    const km = distanciaUrbanaKm(localizacion, candidata);
    if (!mejor || km < mejor.km) mejor = { nombre: candidata.nombre, km };
  }
  return mejor;
}

interface RequisitoTramitacion {
  clave: string;
  plazo: string;
  titulo: string;
  detalle: string;
  tono: "alto" | "medio" | "info";
}

const ESPACIO_VIA_PUBLICA = /exterior|v[ií]a|plaza|calle|parque|paseo|avenida/i;

const GALIBO_MINIMO_TRAMITACION_M = 3.5;
const AFECCION_CORTE_EMT = /corte|emt|autob[uú]s/i;

// Antelación en días hábiles según el tipo de espacio y la zona ZBEDEP.
function calcularTramitacionMunicipal(
  localizacion: Pick<
    Localizacion,
    "tipoEspacio" | "esZbedepCentro" | "espacioBaseProd" | "galiboCamionesM" | "afeccionTrafico"
  >,
): { requisitos: RequisitoTramitacion[]; antelacionDias: number } {
  const requisitos: RequisitoTramitacion[] = [];
  let antelacionDias = 0;

  if (localizacion.esZbedepCentro) {
    requisitos.push({
      clave: "zbedep",
      plazo: "5-7 días hábiles",
      titulo: "ZBEDEP Distrito Centro",
      detalle:
        "Tramitación obligatoria de matrículas (mín. 5-7 días hábiles). Restricción de acceso sin autorización previa del Ayuntamiento de Madrid.",
      tono: "alto",
    });
    antelacionDias = Math.max(antelacionDias, 7);
  }

  if (ESPACIO_VIA_PUBLICA.test(localizacion.tipoEspacio)) {
    const requiereCorte = AFECCION_CORTE_EMT.test(localizacion.afeccionTrafico ?? "");
    requisitos.push({
      clave: "via",
      plazo: requiereCorte ? "20 días hábiles" : "10-15 días hábiles",
      titulo: "Ocupación de vía pública",
      detalle:
        "Solicitud de ocupación de vía pública / reserva de estacionamiento (mín. 10-15 días hábiles). 20 días hábiles si requiere corte de tráfico o afección a EMT.",
      tono: "alto",
    });
    antelacionDias = Math.max(antelacionDias, requiereCorte ? 20 : 15);
  } else {
    requisitos.push({
      clave: "privado",
      plazo: "7-10 días hábiles (si hay reserva)",
      titulo: "Espacio privado / interior",
      detalle:
        "Sin permiso municipal de ocupación en interior; si requiere reserva de aparcamiento técnico en calle, tramitar con mín. 7-10 días hábiles.",
      tono: "info",
    });
  }

  const galiboBajo =
    localizacion.galiboCamionesM != null && localizacion.galiboCamionesM < GALIBO_MINIMO_TRAMITACION_M;
  if (!localizacion.espacioBaseProd || galiboBajo) {
    const motivos = [
      !localizacion.espacioBaseProd ? "no tiene base de producción" : null,
      galiboBajo ? `el gálibo es inferior a ${GALIBO_MINIMO_TRAMITACION_M} m` : null,
    ].filter(Boolean);
    requisitos.push({
      clave: "descarga",
      plazo: "Nota preventiva",
      titulo: "Descarga y vehículo lanzadera",
      detalle: `La localización ${motivos.join(" y ")}: contemplar zona de descarga rápida o vehículo lanzadera en la solicitud.`,
      tono: "medio",
    });
  }

  return { requisitos, antelacionDias };
}

const clasesTonoTramitacion: Record<RequisitoTramitacion["tono"], string> = {
  alto: "border-[#c9a15a] bg-[#faf5e8] text-[#6b4d12]",
  medio: "border-[#c9a15a] bg-[#faf5e8] text-[#6b4d12]",
  info: "border-[#cfd8cd] bg-white text-[#465344]",
};

function TramitacionMunicipal({ localizacion }: { localizacion: Localizacion }) {
  const { requisitos, antelacionDias } = calcularTramitacionMunicipal(localizacion);
  return (
    <div className="mt-3 space-y-2">
      <p className="text-[11px] text-[#596158]">
        {antelacionDias > 0
          ? `Antelación mínima recomendada: ${antelacionDias} días hábiles antes del rodaje.`
          : "Sin plazo obligatorio de tramitación municipal."}
      </p>
      {requisitos.map((requisito) => (
        <div
          className={`border px-2.5 py-2 text-[11px] leading-4 ${clasesTonoTramitacion[requisito.tono]}`}
          key={requisito.clave}
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <strong>{requisito.titulo}</strong>
            <span className="border border-current px-1.5 py-0.5 text-[10px] font-bold">{requisito.plazo}</span>
          </div>
          <p className="mt-1">{requisito.detalle}</p>
        </div>
      ))}
    </div>
  );
}

function DossierScouting({
  localizaciones,
  gestion,
  incluirChecklist,
  ocultarImportes,
  notasJefatura,
  proyectoId,
  proyectoNombre,
}: {
  localizaciones: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  incluirChecklist: boolean;
  ocultarImportes: boolean;
  notasJefatura: Record<string, string>;
  proyectoId: string | null;
  proyectoNombre: string | null;
}) {
  const { t, locale } = useIdioma();
  const generado = new Date().toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const totalZbedep = localizaciones.filter((localizacion) => localizacion.esZbedepCentro).length;
  const tramos = localizaciones.slice(1).map((destino, i) => ({
    desde: localizaciones[i].nombre,
    hasta: destino.nombre,
    km: distanciaUrbanaKm(localizaciones[i], destino),
  }));
  const totalKm = tramos.reduce((suma, tramo) => suma + tramo.km, 0);
  const alquileres = localizaciones.flatMap((localizacion) => {
    const importe = parseImporte(gestion[localizacion.id]?.tarifaRodaje);
    return importe === null ? [] : [{ nombre: localizacion.nombre, importe }];
  });
  const totalAlquileres = alquileres.reduce((suma, item) => suma + item.importe, 0);

  return (
    <main className="locamad-dossier-print">
      <section className="locamad-dossier-cover">
        <div className="locamad-dossier-brand">LOCAMAD</div>
        <p className="locamad-dossier-kicker">{t("Producción audiovisual · Madrid")}</p>
        <h1>{t("Dossier de scouting")}</h1>
        <p className="locamad-dossier-subtitle">
          {proyectoNombre ? `${t("Proyecto")}: ${proyectoNombre}` : t("Selección de localizaciones para dirección y producción")}
        </p>
        <div className="locamad-dossier-cover-rule" />
        <div className="locamad-dossier-summary">
          <div>
            <strong>{localizaciones.length}</strong>
            <span>{localizaciones.length === 1 ? t("Localización incluida") : t("Localizaciones incluidas")}</span>
          </div>
          <div>
            <strong>{totalZbedep}</strong>
            <span>{t("En ZBEDEP Centro")}</span>
          </div>
        </div>
        {!ocultarImportes && alquileres.length > 0 && (
          <div className="locamad-dossier-route">
            <h3>{t("Resumen económico estimado")}</h3>
            <p className="locamad-dossier-route-total">
              {t("Alquileres privados (1 jornada de rodaje):")} {formatoEuros.format(totalAlquileres)}{" "}
              <span>
                ({alquileres.length} {t("de")} {localizaciones.length} {t("localizaciones con tarifa informada")})
              </span>
            </p>
            <ol>
              {alquileres.map((item, i) => (
                <li key={i}>
                  <span>{item.nombre}</span>
                  <strong>{formatoEuros.format(item.importe)}</strong>
                </li>
              ))}
            </ol>
          </div>
        )}
        {tramos.length > 0 && (
          <div className="locamad-dossier-route">
            <h3>{t("Logística entre sets")}</h3>
            <p className="locamad-dossier-route-total">
              {t("Distancia total aproximada:")} {formatearKm(totalKm)} <span>{t("(trayecto urbano estimado, en el orden de selección)")}</span>
            </p>
            <ol>
              {tramos.map((tramo, i) => (
                <li key={i}>
                  <span>{tramo.desde} → {tramo.hasta}</span>
                  <strong>{formatearKm(tramo.km)}</strong>
                </li>
              ))}
            </ol>
          </div>
        )}
        <p>{t("Generado el")} {generado}</p>
        <footer>{t("LocaMad · Fichas técnicas y datos para scouting")}</footer>
      </section>

      {localizaciones.map((localizacion, indice) => {
        const desglose = parseDesgloseVehiculos(localizacion.desgloseVehiculos);
        const logistica = normalizarDatosLogistica(localizacion);
        const metrosLineales =
          localizacion.metrosLineales ??
          (desglose ? calcularMetrosLineales(desglose) : null);
        const tramitacion = calcularTramitacionMunicipal(localizacion);
        const asignacionProyecto = proyectoId
          ? localizacion.asignaciones.find((asignacion) => asignacion.proyectoId === proyectoId)
          : undefined;
        const estado = asignacionProyecto
          ? t(estadoProyectoLabel[asignacionProyecto.estadoScouting] ?? asignacionProyecto.estadoScouting)
          : t(estadoLabel[localizacion.estado] ?? localizacion.estado);
        const vehiculos: Array<[keyof DesgloseVehiculos, string]> = [
          ["camionesPesados", "Camiones pesados / grupos electrógenos en camión"],
          ["camionesMedios", "Camiones medios / tráileres de vestuario y maquillaje"],
          ["furgonetas", "Furgonetas técnicas"],
        ];

        return (
          <article className="locamad-dossier-location" key={localizacion.id}>
            <header className="locamad-dossier-header">
              <strong>LOCAMAD</strong>
              <span>{t("FICHA DE SCOUTING")} · {String(indice + 1).padStart(2, "0")}</span>
            </header>
            <div className="locamad-dossier-title-row">
              <h2>{localizacion.nombre}</h2>
              <span style={{ display: "flex", gap: "2mm" }}>
                <span className="locamad-dossier-status">{estado}</span>
                <span className="locamad-dossier-status">
                  {t((NIVELES_VERIFICACION.find((nivel) => nivel.id === nivelVerificacion(gestion[localizacion.id]?.verificacion)) ?? NIVELES_VERIFICACION[0]).corta)}
                </span>
              </span>
            </div>
            <p className="locamad-dossier-address">
              {localizacion.direccion}
              {localizacion.distritoBarrio ? `, ${localizacion.distritoBarrio}` : ""} · {localizacion.municipio}
            </p>
            <p className="locamad-dossier-type">
              {localizacion.tipoEspacio}{localizacion.estilo ? ` · ${localizacion.estilo}` : ""}
            </p>

            <dl className="locamad-dossier-tech">
              <div><dt>{t("Potencia eléctrica")}</dt><dd>{localizacion.potenciaElectricaKw != null ? `${localizacion.potenciaElectricaKw} kW` : "—"}</dd></div>
              <div><dt>{t("Gálibo máximo")}</dt><dd>{localizacion.galiboCamionesM != null ? `${localizacion.galiboCamionesM} m` : "—"}</dd></div>
              <div><dt>{t("Base de producción")}</dt><dd>{localizacion.espacioBaseProd ? t("Disponible") : t("Sin base")}</dd></div>
              <div><dt>{t("Toma de agua")}</dt><dd>{localizacion.tomaAgua ? t("Sí") : t("No")}</dd></div>
            </dl>
            {localizacion.esZbedepCentro && (
              <p className="locamad-dossier-note">
                <strong>{t("ZBEDEP Centro")}:</strong> {t("acceso restringido a vehículos. Tramitar previamente las matrículas ante el Ayuntamiento de Madrid.")}
              </p>
            )}

            {localizacion.fotos.length > 0 ? (
              <div className="locamad-dossier-photo-layout">
                <figure className="locamad-dossier-cover-photo">
                  <Image
                    alt={`${localizacion.nombre}, foto de portada`}
                    height={800}
                    loading="eager"
                    src={localizacion.fotos[0]}
                    unoptimized
                    width={1200}
                  />
                  <figcaption>{t("Foto de portada")}</figcaption>
                </figure>
                {localizacion.fotos.length > 1 && (
                  <div className="locamad-dossier-photos">
                    {localizacion.fotos.slice(1, 7).map((foto, fotoIndice) => (
                      <Image
                        alt={`${localizacion.nombre}, fotografía ${fotoIndice + 2}`}
                        height={600}
                        key={`${foto}-${fotoIndice}`}
                        loading="eager"
                        src={foto}
                        unoptimized
                        width={900}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="locamad-dossier-no-photo">{t("Sin fotografías disponibles")}</div>
            )}

            <h3>{t("Ficha logística")}</h3>
            <dl className="locamad-dossier-grid">
              <div><dt>{t("Municipio")}</dt><dd>{localizacion.municipio}</dd></div>
              <div><dt>{t("Distrito / barrio")}</dt><dd>{localizacion.distritoBarrio || t("No especificado")}</dd></div>
              <div><dt>{t("Coordenadas")}</dt><dd>{localizacion.latitud.toFixed(5)}, {localizacion.longitud.toFixed(5)}</dd></div>
              <div><dt>{t("Potencia eléctrica")}</dt><dd>{localizacion.potenciaElectricaKw != null ? `${localizacion.potenciaElectricaKw} kW` : t("No especificada")}</dd></div>
              <div><dt>{t("Gálibo de camiones")}</dt><dd>{localizacion.galiboCamionesM != null ? `${localizacion.galiboCamionesM} m` : t("No especificado")}</dd></div>
              <div><dt>{t("Grupo electrógeno")}</dt><dd>{t("Acceso por verificar en visita")}</dd></div>
              <div><dt>{t("ZBEDEP / Distrito Centro")}</dt><dd>{localizacion.esZbedepCentro ? t("Sí") : t("No")}</dd></div>
              <div><dt>{t("Base de producción")}</dt><dd>{localizacion.espacioBaseProd ? t("Disponible") : t("No disponible")}</dd></div>
              <div><dt>{t("Orientación solar")}</dt><dd>{localizacion.orientacionLuz || t("No especificada")}</dd></div>
              <div><dt>{t("Azimut solar aprox. ahora")}</dt><dd>{obtenerAzimutSolar(localizacion.latitud, localizacion.longitud)}</dd></div>
            </dl>

            <h3>{t("Logística y Ocupación de Vía Pública")}</h3>
            <dl className="locamad-dossier-grid">
              <div>
                <dt>{t("Reserva estimada")}</dt>
                <dd>{metrosLineales != null ? `${metrosLineales} m lineales` : "No estimada"}</dd>
              </div>
              <div>
                <dt>{t("Tipo de estacionamiento")}</dt>
                <dd>{logistica.tipoEstacionamiento ?? t("No especificado")}</dd>
              </div>
              <div>
                <dt>{t("Afección de tráfico / corte")}</dt>
                <dd>{logistica.afeccionTrafico ?? t("No especificada")}</dd>
              </div>
            </dl>
            <ul className="locamad-dossier-notes">
              {desglose && vehiculos.some(([key]) => desglose[key] > 0) ? (
                vehiculos.filter(([key]) => desglose[key] > 0).map(([key, etiqueta]) => (
                  <li key={key}>{desglose[key]} × {t(etiqueta)}</li>
                ))
              ) : (
                <li>{t("Sin vehículos registrados.")}</li>
              )}
              {desglose && desglose.margenManiobraM > 0 && (
                <li>{t("Margen de maniobra y seguridad:")} {desglose.margenManiobraM} m</li>
              )}
            </ul>
            <p className="locamad-dossier-note">
              <strong>{t("Requerimientos y observaciones para la solicitud municipal:")}</strong>{" "}
              {logistica.notasPermisos || t("Sin requerimientos especiales indicados.")}
            </p>

            <h3>{t("Tramitación y Permisos Municipales (Madrid)")}</h3>
            <div className="locamad-dossier-tramite">
              <p className="locamad-dossier-tramite-resumen">
                {tramitacion.antelacionDias > 0
                  ? `${t("Antelación mínima recomendada:")} ${tramitacion.antelacionDias} ${t("días hábiles antes del rodaje.")}`
                  : t("Sin plazo obligatorio de tramitación municipal.")}
              </p>
              {tramitacion.requisitos.map((requisito) => (
                <div className="locamad-dossier-tramite-item" key={requisito.clave}>
                  <div>
                    <strong>{requisito.titulo}</strong>
                    <p>{requisito.detalle}</p>
                  </div>
                  <span className="locamad-dossier-tramite-plazo">{requisito.plazo}</span>
                </div>
              ))}
            </div>

            <h3>{t("Luz Solar en Madrid (Fecha actual)")}</h3>
            <LuzSolarMadrid impresion tipoEspacio={localizacion.tipoEspacio} />

            {notasJefatura[localizacion.id]?.trim() && (
              <>
                <h3>{t("Notas de jefatura de localizaciones")}</h3>
                <p className="locamad-dossier-note locamad-dossier-prewrap">{notasJefatura[localizacion.id]}</p>
              </>
            )}

            {incluirChecklist && (() => {
              const marcadas = checklistMarcada(gestion[localizacion.id]?.checklist);
              return (
                <>
                  <h3>{t("Scouting técnico (jefes de equipo)")}</h3>
                  <ul className="locamad-dossier-notes">
                    {CHECKLIST_SCOUTING.map((item) => (
                      <li key={item.id}>{marcadas.includes(item.id) ? "[x]" : "[ ]"} {t(item.etiqueta)}</li>
                    ))}
                    <li><strong>Scouting técnico: {marcadas.length}/{CHECKLIST_SCOUTING.length} completado</strong></li>
                  </ul>
                </>
              );
            })()}

            <h3>{t("Gestión de propiedad y contratación")}</h3>
            <dl className="locamad-dossier-grid">
              <div><dt>{t("Contacto / administrador")}</dt><dd>{gestion[localizacion.id]?.contacto?.trim() || t("No informado")}</dd></div>
              {!ocultarImportes && (
                <>
                  <div>
                    <dt>{t("Tarifa jornada de rodaje")}</dt>
                    <dd>{parseImporte(gestion[localizacion.id]?.tarifaRodaje) !== null ? `${formatoEuros.format(parseImporte(gestion[localizacion.id]?.tarifaRodaje) ?? 0)} / día` : "No informada"}</dd>
                  </div>
                  <div>
                    <dt>{t("Tarifa montaje / desmontaje")}</dt>
                    <dd>{parseImporte(gestion[localizacion.id]?.tarifaMontaje) !== null ? `${formatoEuros.format(parseImporte(gestion[localizacion.id]?.tarifaMontaje) ?? 0)} / día` : "No informada"}</dd>
                  </div>
                </>
              )}
              <div><dt>{t("Seguro de RC mínimo exigido")}</dt><dd>{gestion[localizacion.id]?.seguro ?? SEGUROS_RC[0]}</dd></div>
              <div><dt>{t("Horario de carga/descarga y ruido")}</dt><dd>{gestion[localizacion.id]?.horario?.trim() || t("No informado")}</dd></div>
              <div>
                <dt>{t("Sonido directo")}</dt>
                <dd>{OPCIONES_SONIDO.find((opcion) => opcion.id === gestion[localizacion.id]?.sonido)?.etiqueta ?? "Sin evaluar"}</dd>
              </div>
              <div>
                <dt>{t("Ambientación de época")}</dt>
                <dd>{OPCIONES_EPOCA.find((opcion) => opcion.id === gestion[localizacion.id]?.epoca)?.etiqueta ?? "Sin evaluar"}</dd>
              </div>
            </dl>

            <h3>{t("Permisos y notas de producción")}</h3>
            {localizacion.permisos.length > 0 ? (
              <ul className="locamad-dossier-notes">
                {localizacion.permisos.map((permiso) => (
                  <li key={permiso.id}>
                    {permiso.tipo.replaceAll("_", " ")} · {permiso.organismo} · {permiso.estado.replaceAll("_", " ")}
                    {permiso.numeroRegistro ? ` · ${permiso.numeroRegistro}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="locamad-dossier-muted">{t("Sin permisos registrados.")}</p>
            )}
            {localizacion.asignaciones.filter((asignacion) => asignacion.notasProduccion).map((asignacion) => (
              <p className="locamad-dossier-note" key={asignacion.id}>{asignacion.notasProduccion}</p>
            ))}
            {localizacion.contactos.filter((contacto) => contacto.notasTrato).map((contacto) => (
              <p className="locamad-dossier-note" key={contacto.id}>{contacto.notasTrato}</p>
            ))}

            {leerPlanta(gestion[localizacion.id]?.planta).marcadores.length > 0 && (
              <>
                <h3>{t("Planta de Implantación y Logística")}</h3>
                <SetPlotterImpresion
                  fotoPortada={localizacion.fotos.find((foto) => !esPlaceholder(foto)) ?? null}
                  latitud={localizacion.latitud}
                  longitud={localizacion.longitud}
                  nombre={localizacion.nombre}
                  planta={leerPlanta(gestion[localizacion.id]?.planta)}
                />
              </>
            )}

            <h3>{t("Orientación y Luz Solar")}</h3>
            <SunTrackImpresion
              latitud={localizacion.latitud}
              longitud={localizacion.longitud}
              orientacionGuardada={gestion[localizacion.id]?.orientacionFachada}
              orientacionRegistrada={localizacion.orientacionLuz}
            />

            <h3>{t("Coordenadas y scouting solar")}</h3>
            <div className="locamad-dossier-links">
              <a href={urlGoogleMaps(localizacion)}>
                {t("Abrir en Google Maps")}
              </a>
              <a href={`https://app.photoephemeris.com/?ll=${localizacion.latitud},${localizacion.longitud}`}>
                The Photographer&apos;s Ephemeris
              </a>
              <a href={`https://www.sunsurveyor.com/?latitude=${localizacion.latitud}&longitude=${localizacion.longitud}`}>
                Sun Surveyor
              </a>
            </div>
            <footer className="locamad-dossier-footer">{t("LocaMad · Documento de trabajo para producción")}</footer>
          </article>
        );
      })}
    </main>
  );
}

export default function ExploradorLocalizaciones(props: ComponentProps<typeof ExploradorInterno>) {
  return (
    <IdiomaProvider>
      <ToastProvider>
        <ExploradorInterno {...props} />
      </ToastProvider>
    </IdiomaProvider>
  );
}
