"use client";

import {
  type ComponentProps,
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
import * as SunCalc from "suncalc";
import { URL_VISOR_CATASTRO, distanciaUrbanaKm, formatearKm, trasladoUrbano, urlGoogleMaps, urlStreetView } from "@/lib/direccion";
import { PRESETS_TIPOLOGIA, DISTRITOS_MADRID, MUNICIPIOS_CAM, ZONA_CAM, COMUNIDADES_AMPLIADAS, resolverZona, unidadesAmpliadas } from "@/lib/zonas-madrid";
import { COMUNIDADES_TERRITORIO, ETIQUETA_UNIDAD, SIN_FILTRO_TERRITORIO, comunidadPorId, cumpleTerritorio, unidadPorId, unidadesDe, type ComunidadId, type FiltroTerritorio } from "@/lib/territorio";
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
  DEPARTAMENTOS_SCOUTING,
  INTERRUPTORES_CAMPO,
  type GestionLocalizacion,
  type NivelVerificacion,
  type TonoSemaforo,
} from "@/lib/gestion-localizacion";
import { PERMISO_FILTROS, cumpleCriterios, type CriteriosProduccion, type PermisoFiltro } from "@/lib/filtros-produccion";
import { nombreRol, puedeGestionarLocalizaciones } from "@/lib/roles";
import { IdiomaProvider, useIdioma } from "./IdiomaContexto";
import { ToastProvider, useToast } from "./ToastContext";
import { useTemaOscuro } from "./TemaContexto";
import { useVistaPantalla } from "./useVistaPantalla";
import { useEnLinea } from "./useEnLinea";
import { limpiarPaginasOffline } from "./RegistroServiceWorker";
import { borrarCachesSensibles } from "./sesionLocal";
import { useCaducidadSesion } from "./useCaducidadSesion";
import SesionCaducada from "./SesionCaducada";
import { ESPACIO_PRINCIPAL, escribeEnEspacio, idEnEspacio } from "@/lib/espacio";
import type { AlcanceDossier, TemaDossier } from "./DossierEditorial";
import type { ResultadoEnvio } from "./EnviarAJornada";
import TarjetaNormativaMadrid, { evaluarLocalizacion } from "./TarjetaNormativaMadrid";
import PortadaArquitectonica from "./PortadaArquitectonica";
import { CintaTecnica, VisorEncuadre } from "./CintaTecnica";
import InspectorCinematico, { type DatosInspector } from "./InspectorCinematico";
import { ledsDeLocalizacion } from "@/lib/led-estado";
import { AJUSTES_MESA_INICIALES, BarraControlesMesa, FotoCinematografica, ListaOpciones, OPCIONES_ENCUADRE, SelectorEncuadre, SelectorVista, type AjustesMesa } from "./MesaDeLuz";
import { MAX_COMPARADAS } from "@/lib/comparador";
import { CargandoModal, CargandoVista, falloCarga, usePrecarga } from "./diferido";
import FechaPrevistaRodaje from "./FechaPrevistaRodaje";
import { InsigniaTramite } from "./InsigniaTramite";
import MenuAcciones, { type OpcionMenuAcciones } from "./MenuAcciones";
import FilaEtiquetas from "./FilaEtiquetas";
import { useAnchoMinimo } from "./useAnchoMinimo";
import MenuCuenta, { type SincronizacionCuenta } from "./MenuCuenta";
import { TONO_PLAZO, TONO_SEMAFORO, enLetraNormal, tieneCifras, tonoEstadoLocalizacion, tonoEstadoProyecto } from "./tonos";
import { useSupabaseSync, type RegistroSync } from "./useSupabaseSync";
import DialogoCierreSesion from "./DialogoCierreSesion";
import {
  CLAVE_ALMACEN,
  CLAVE_CIERRE,
  CLAVE_FIRMAS_JORNADAS,
  CLAVE_FIRMAS_PROYECTOS,
  CLAVE_FIRMAS_SUPABASE,
  CLAVE_PRESUPUESTO_ANTIGUA,
  borrarTodoElTrabajo,
  aislarNavegadorPorEspacio,
  hayDatosDeProductora,
  jornadaSincronizada,
  leerJson,
  leerPendientes,
  limpiarResiduos,
} from "@/lib/limpieza-navegador";
import { subirFotoDataUrl, supabaseConfigurado } from "@/lib/supabase";
import { useSyncRemota } from "./useSyncRemota";
import BloquePropiedadPermisos, { AccionesContacto, InsigniaPermiso, ResumenPermiso } from "./PropiedadPermisos";
import { permisoEstadoValido, emailPrincipal, telefonoPrincipal } from "@/lib/propiedad-permisos";
import { etiquetaOrganismo, evaluarTramite, permisosResueltos, plazoSegunPermiso } from "@/lib/tramite-permiso";
import { bloqueValido, siguienteBloque, type PestanaFicha } from "@/lib/ficha-bloques";
import { formatearContador, formatearCoordenadas, formatearGalibo, formatearPotencia } from "@/lib/formato-tecnico";
import BloqueEntorno, { AccesosCampo, AvisosEntorno, useReferenciaCatastral } from "./EntornoRodaje";
import { diagnosticoEntorno, leerReferencias, type PuntoReferencia } from "@/lib/entorno-rodaje";
import { datosDesdeFila, esFotoDataUrl, esFotoSincronizable, localizacionAFila, localizacionDesdeFila, type FilaLocation } from "@/lib/supabase-mapeo";
import { SunTrackImpresion } from "./SunTrack";
import SetPlotter, { SetPlotterImpresion } from "./SetPlotter";
import dynamic from "next/dynamic";
import VentanaMeteo from "./VentanaMeteo";
import type { DatosPanel } from "@/lib/panel-ejecutivo";
import { DIAS_PLAZO, ETIQUETA_ESTADO_PLAZO, detectarCondiciones, fechaMadridIso, motivoPlazo } from "@/lib/plazos-tramitacion";
import { calcularFila, resumenCompromiso, type EntradaPresupuesto } from "@/lib/presupuesto-proyecto";
import HistorialFicha from "./HistorialFicha";
import { desgloseCoste, importe, leerCostes } from "@/lib/costes-localizacion";
import { tiempoTranscurrido } from "@/lib/cache-campo";
import { useCampo } from "./useCampo";
import { cambiosConHistorial, entradaDeEstado, entradaDeJornada, entradasDeGaleria, gestionConEntradas, type NuevaEntrada } from "@/lib/historial-ficha";
import { esFilaPortadora, resumenValoraciones } from "@/lib/valoracion-cliente";
import ValoracionRecibida, { InsigniaValoracion } from "./ValoracionRecibida";
import SelectorValoracion from "./SelectorValoracion";
import type { CanalValoracion } from "./useMisValoraciones";
import { useFirmaCliente } from "./useFirmaCliente";
import { historialDesdeServidor } from "@/lib/valoracion-registro";
import CostesLocalizacion from "./CostesLocalizacion";
import { leerPlanta } from "@/lib/set-plotter";
import { cambiarPunto, leerCroquis, resumenCroquis, resumenCroquisOpcional } from "@/lib/croquis-logistico";
import { leerSecuencias, resumenSecuenciasOpcional } from "@/lib/secuencias-localizacion";
import type { DatosPase } from "@/lib/pase-operativo";
import SecuenciasLocalizacion from "./SecuenciasLocalizacion";
import CierreLocalizacionBloque from "./CierreLocalizacion";
import EstadoDocumental from "./EstadoDocumental";
import type { DatosPlanRodaje } from "@/lib/plan-rodaje";
import { diapositivaSala, type DiapositivaSala } from "@/lib/sala-proyeccion";
import { esExterior } from "@/lib/panel-ejecutivo";
import PaseOperativo from "./PaseOperativo";
import {
  ClipboardList,
  FileSpreadsheet,
  Link2,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Camera,
  CircleCheck,
  ClipboardCheck,
  CircleDashed,
  CircleDot,
  Pencil,
  Check,
  ClipboardCopy,
  Calculator,
  CalendarClock,
  LayoutDashboard,
  CalendarPlus,
  Copy,
  ChevronDown,
  Crosshair,
  Download,
  FolderOpen,
  FolderPlus,
  Droplets,
  Eye,
  ExternalLink,
  Globe2,
  Landmark,
  Clapperboard,
  ImagePlus,
  List as ListIcon,
  LogIn,
  LoaderCircle,
  PackageOpen,
  CloudDownload,
  FileText,
  History,
  Images,
  Megaphone,
  CloudUpload,
  Sunrise,
  Sunset,
  Film,
  ListPlus,
  LocateFixed,
  Trash2,
  UserPlus,
  WifiOff,
  Moon,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Plus,
  Printer,
  Route,
  Search,
  SlidersHorizontal,
  Sparkles,
  SquareKanban,
  Sun,
  Upload,
  Volume2,
  Wrench,
  X,
  Wallet,
  Zap,
  type LucideIcon,
  ListVideo,
  Presentation,
} from "lucide-react";
import ModalProyectoLocal from "./ModalProyectoLocal";
import EstudioSolar, { type ConoSolar } from "./EstudioSolar";
import EstudioFotografico from "./EstudioFotografico";
import { ETIQUETA_SIN_UBICAR, coordenadasOPorDefecto, estaSinUbicar } from "@/lib/ubicacion";
import ConfirmarEliminarLocalizacion from "./ConfirmarEliminarLocalizacion";
import { CLAVE_ELIMINADAS, CLAVE_ELIMINADAS_PENDIENTES, leerLista, limpiarValoraciones, registrarEliminada, resolverPendiente, sinEliminadas } from "@/lib/eliminadas";
import { anotacionesPublicas, conAnotaciones, leerAnotaciones, migrarAnotaciones, podarAnotaciones, type Anotacion } from "@/lib/anotaciones";
import type { AccionPaleta } from "./PaletaComandos";
import type { PuntoRadar } from "./RadarLuz";
import type { Diapositiva } from "./Lookbook";
import { construirPresentacion } from "@/lib/presentacion-cliente";
import { PERMISO_ESTADOS } from "@/lib/propiedad-permisos";
import BarraPresupuesto from "./BarraPresupuesto";
import PresupuestoPlegable from "./PresupuestoPlegable";
import ResumenEconomico from "./ResumenEconomico";
import { usePresupuestoRemoto } from "./usePresupuestoRemoto";
import { detectarZbedep } from "@/lib/zbedep";
import type { FilaLista } from "./ImportarListado";
import PopoverBarra from "./PopoverBarra";
import { useAsistenteIA } from "./useAsistenteIA";
import { decodificarTexto, descargarArchivo, generarCsv, nombreDeArchivo } from "@/lib/csv";
import { recortarAlmacen } from "@/lib/respaldo";
import { tablaDeLocalizaciones } from "@/lib/tabla-localizaciones";
import { quitarLocalizacionDePlan, documentoDePlan, fusionarPlanes, leerPlan, leerPlanes, mismoPlan, fechaLargaJornada, planDesdeHojaAntigua, planVacio, tieneCoordenadas, type LocalizacionJornada, type PlanProyecto } from "@/lib/jornada";
import { ORIENTACIONES, orientacionEstimada, type Orientacion } from "@/lib/luz-solar";
import type { PestanaGenerador } from "./GeneradorDocumentosRodaje";
import type { DatosProyectoEditables } from "./GestionProyectos";
import { actualizarProyecto as actualizarProyectoEnServidor } from "../actions/actualizarProyecto";
import { eliminarProyecto as eliminarProyectoEnServidor } from "../actions/eliminarProyecto";
import type { DatosLocalizacionDoc } from "@/lib/documentos-rodaje";
import type { DatosRelease } from "@/lib/location-release";
import FotosDesdeInternet, { usePegarImagen } from "./FotosDesdeInternet";
import ImagenSegura from "./ImagenSegura";
import { MAX_FOTOS_LOCALIZACION, verificarUrlImagen } from "@/lib/fotos-url";
import { ModalInvitaciones, ResumenInvitacion } from "./InvitacionesProyecto";
import { enlaceRevision, leerInvitados, type MiembroInvitado } from "@/lib/invitaciones";
import type { ResultadoFormularioLocalizacion } from "./ModalFormularioLocalizacion";
import { comprimirImagen, esPlaceholder, placeholderCategoria } from "./imagenesLocalizacion";
import { guardarAsignacionProyecto } from "../actions/proyectos";
import GaleriaFotosLocalizacion from "./GaleriaFotosLocalizacion";
import GestorFotos from "./GestorFotos";
import GaleriaFases from "./GaleriaFases";
import EpocaAnacronismos from "./EpocaAnacronismos";
import CoverSetFicha from "./CoverSetFicha";
import { candidatosPlanB, contextoCover, leerCoverSet, type EntradaCover } from "@/lib/cover-sets";
import { migrarPies, podarPies, type PiesFoto } from "@/lib/pies-foto";
import TechScout from "./TechScout";
import { fotosTrasAnadir, notaConApunte } from "@/lib/captura-campo";
import { construirSubset } from "@/lib/tech-scout";
import { etiquetasPublicas, leerEtiquetas, leyendasFotos, migrarEtiquetas, podarEtiquetas, type EtiquetasFoto } from "@/lib/etiquetas-foto";
import { asignarFase, faseDe, leerFases, migrarFases, podarFases, type FasesFoto } from "@/lib/fases-foto";
import { FILTROS_EPOCA, cumpleEpoca, resumenRadar, type FiltroEpoca } from "@/lib/epoca-anacronismos";
import { alternarNotaMesa, leerNotasMesa } from "@/lib/mesa-contacto";
import { FILTROS_RAPIDOS, avisosActivos, cumpleRapidos, type FiltroRapido } from "@/lib/filtros-rapidos";
import { PRIORIDADES, leerPrioridad, type Prioridad } from "@/lib/prioridad-candidato";
import PrioridadFicha, { InsigniaPrioridad } from "./PrioridadFicha";
import { filaDeParte } from "@/lib/parte-localizaciones";
import MapaLocalizacionesCliente from "./MapaLocalizacionesCliente";
import { categoriaFiscalPorDistrito } from "@/lib/tasas-madrid";
import type { PestanaDocumento } from "./DocumentacionOperativa";
import type { CorteDocumento, DatosDocumento } from "@/lib/documentacion-operativa";
import { actualizarLogisticaLocalizacion } from "../actions/logisticaLocalizacion";
import { actualizarEstadoLocalizacion } from "../actions/estadoLocalizacion";
import {
  calcularMetrosLineales,
  normalizarDatosLogistica,
  parseDesgloseVehiculos,
  type DesgloseVehiculos,
} from "@/lib/logistica-localizacion";


// Carga diferida: modales, paneles, vistas alternativas y exportadores se descargan al abrirlos, no con el catálogo.
const ModalFormularioLocalizacion = dynamic(() => import("./ModalFormularioLocalizacion").catch(falloCarga), { ssr: false, loading: CargandoModal });
const CapturaRapida = dynamic(() => import("./CapturaRapida").catch(falloCarga), { ssr: false, loading: CargandoModal });
const PaletaComandos = dynamic(() => import("./PaletaComandos").catch(falloCarga), { ssr: false, loading: CargandoModal });
const VisorFotos = dynamic(() => import("./VisorFotos").catch(falloCarga), { ssr: false, loading: CargandoModal });
const Lookbook = dynamic(() => import("./Lookbook").catch(falloCarga), { ssr: false, loading: CargandoModal });
const PlanificadorRuta = dynamic(() => import("./PlanificadorRuta").catch(falloCarga), { ssr: false, loading: CargandoModal });
const EnviarAJornada = dynamic(() => import("./EnviarAJornada").catch(falloCarga), { ssr: false, loading: CargandoModal });
const RadarLuz = dynamic(() => import("./RadarLuz").catch(falloCarga), { ssr: false, loading: CargandoModal });
const ImportarListado = dynamic(() => import("./ImportarListado").catch(falloCarga), { ssr: false, loading: CargandoModal });
const AsistenteIAConfig = dynamic(() => import("./AsistenteIAConfig").catch(falloCarga), { ssr: false, loading: CargandoModal });
const ParteLocalizaciones = dynamic(() => import("./ParteLocalizaciones").catch(falloCarga), { ssr: false, loading: CargandoModal });
const GeneradorDocumentosRodaje = dynamic(() => import("./GeneradorDocumentosRodaje").catch(falloCarga), { ssr: false, loading: CargandoModal });
const DocumentacionOperativa = dynamic(() => import("./DocumentacionOperativa").catch(falloCarga), { ssr: false, loading: CargandoModal });
const CalculadoraLogistica = dynamic(() => import("./CalculadoraLogistica").catch(falloCarga), { ssr: false, loading: CargandoModal });
const PanelControlProyecto = dynamic(() => import("./PanelControlProyecto").catch(falloCarga), { ssr: false, loading: CargandoModal });
const PanelEjecutivo = dynamic(() => import("./PanelEjecutivo").catch(falloCarga), { ssr: false, loading: CargandoModal });
const PlanRodaje = dynamic(() => import("./PlanRodaje").catch(falloCarga), { ssr: false, loading: CargandoModal });
const SalaProyeccion = dynamic(() => import("./SalaProyeccion").catch(falloCarga), { ssr: false, loading: CargandoModal });
const ModalVentanilla = dynamic(() => import("./VentanillaPermisos").then((m) => m.ModalVentanilla).catch(falloCarga), { ssr: false, loading: CargandoModal });
const ModalFilmCommissions = dynamic(() => import("./FilmCommissions").then((m) => m.ModalFilmCommissions).catch(falloCarga), { ssr: false, loading: CargandoModal });
const ModalGestionProyectos = dynamic(() => import("./GestionProyectos").then((m) => m.ModalGestionProyectos).catch(falloCarga), { ssr: false, loading: CargandoModal });
const ModalEditarProyecto = dynamic(() => import("./GestionProyectos").then((m) => m.ModalEditarProyecto).catch(falloCarga), { ssr: false, loading: CargandoModal });
const ModalDuplicarProyecto = dynamic(() => import("./GestionProyectos").then((m) => m.ModalDuplicarProyecto).catch(falloCarga), { ssr: false, loading: CargandoModal });
const ConfirmarEliminarProyecto = dynamic(() => import("./GestionProyectos").then((m) => m.ConfirmarEliminarProyecto).catch(falloCarga), { ssr: false, loading: CargandoModal });
const PermisoRodaje = dynamic(() => import("./PermisoRodaje").catch(falloCarga), { ssr: false, loading: CargandoVista });
const TableroEstados = dynamic(() => import("./TableroEstados").catch(falloCarga), { ssr: false, loading: CargandoVista });
const PlanJornada = dynamic(() => import("./PlanJornada").catch(falloCarga), { ssr: false, loading: CargandoVista });
const ComparadorCaraACara = dynamic(() => import("./ComparadorCaraACara").catch(falloCarga), { ssr: false, loading: CargandoVista });
const MesaDeLuzContacto = dynamic(() => import("./MesaDeLuzContacto").catch(falloCarga), { ssr: false, loading: CargandoVista });
const DossierEditorial = dynamic(() => import("./DossierEditorial").catch(falloCarga), { ssr: false, loading: CargandoVista });
const DossierLujoAjustado = dynamic(() => import("./DossierLujo").then((m) => m.DossierLujoAjustado).catch(falloCarga), { ssr: false, loading: CargandoVista });

// Lo más usado en campo se trae en cuanto el navegador queda libre.
const PRECARGA_FRECUENTE = [
  () => import("./ModalFormularioLocalizacion"),
  () => import("./CapturaRapida"),
  () => import("./PaletaComandos"),
  () => import("./VisorFotos"),
  () => import("./PermisoRodaje"),
];

// Leaflet solo existe en el navegador: el croquis se carga sin render en servidor.
const CroquisLogistico = dynamic(() => import("./CroquisLogistico"), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="h-80 w-full animate-pulse border border-[#D6D3D1]/70 bg-[#F5F3EE]" />,
});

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
  /** Época o ambientación (se guarda en el navegador para todos los proyectos). */
  epoca?: string | null;
  /** Colaboradores invitados por correo (se guardan aparte, por proyecto, en el almacén local y en Supabase). */
  miembrosInvitados?: MiembroInvitado[];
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

const NOMBRE_AMBITO: Record<AmbitoBusqueda, string> = { todo: "Todo", catalogo: "En catálogo", internet: "En internet" };
const OPCIONES_AMBITO: ReadonlyArray<readonly [AmbitoBusqueda, string, string]> = [
  ["todo", "Todo", "Tu catálogo y, además, sitios nuevos en internet"],
  ["catalogo", "En catálogo", "Solo las localizaciones guardadas"],
  ["internet", "En internet", "Solo sitios nuevos en internet"],
];

/** Vistas que se pueden elegir en móvil (en escritorio son las pestañas de arriba). */
const OPCIONES_VISTA_MOVIL: ReadonlyArray<readonly ["dividida" | "tablero" | "comparador" | "jornada" | "lookbook", string, string]> = [
  ["dividida", "Lista", ""],
  ["tablero", "Tablero", ""],
  ["comparador", "Comparar", ""],
  ["jornada", "Jornada", ""],
  ["lookbook", "Lookbook", ""],
];

/** Nombre corto para un botón de la barra: el completo va en su etiqueta accesible. */
const recortarNombre = (texto: string, maximo = 18) => (texto.length > maximo ? `${texto.slice(0, maximo - 1).trimEnd()}…` : texto);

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

// Máximo de localizaciones filtradas que viajan en el enlace de presentación.
const MAX_EN_ENLACE = 60;

// Navegación por bloques de la ficha. Los internos (permisos, presupuesto e historial) no existen para quien solo consulta.
const PESTANAS_FICHA: ReadonlyArray<{ id: PestanaFicha; etiqueta: string; corta: string; icono: LucideIcon; interna: boolean }> = [
  { id: "visual", etiqueta: "Galería y Look", corta: "Look", icono: Images, interna: false },
  { id: "logistica", etiqueta: "Logística Madrid", corta: "Logística", icono: MapPinned, interna: false },
  { id: "scout", etiqueta: "Tech Scout por departamentos", corta: "Tech Scout", icono: ClipboardCheck, interna: false },
  { id: "permisos", etiqueta: "Permisos y presupuesto", corta: "Permisos", icono: Wallet, interna: true },
  { id: "historial", etiqueta: "Historial", corta: "Historial", icono: History, interna: true },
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
  /** Invitados por proyecto (también para proyectos del servidor, que no se pueden ampliar en local). */
  invitaciones: Record<string, MiembroInvitado[]>;
  /** Época o ambientación por proyecto. */
  epocas: Record<string, string>;
  /** Jornadas de scouting (rutas) por proyecto. */
  rutas: Record<string, PlanProyecto>;
  /** Punto de referencia de producción por proyecto ("todos" = general). */
  referencias: Record<string, PuntoReferencia>;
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
  if (esMapaDeTexto(datos.epocas)) resultado.epocas = datos.epocas;
  if (typeof datos.rutas === "object" || typeof datos.jornadas === "object") {
    const rutas = leerPlanes(datos.rutas);
    for (const [clave, antigua] of Object.entries(leerPlanes(datos.jornadas, planDesdeHojaAntigua))) rutas[clave] = fusionarPlanes(rutas[clave] ?? planVacio(), antigua);
    resultado.rutas = rutas;
  }
  if (typeof datos.referencias === "object" && datos.referencias !== null) resultado.referencias = leerReferencias(datos.referencias);
  if (typeof datos.invitaciones === "object" && datos.invitaciones !== null && !Array.isArray(datos.invitaciones)) {
    const invitaciones: Record<string, MiembroInvitado[]> = {};
    for (const [id, lista] of Object.entries(datos.invitaciones)) {
      const validos = leerInvitados(lista);
      if (validos.length > 0) invitaciones[id] = validos;
    }
    resultado.invitaciones = invitaciones;
  }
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

const estadosEditables = ["PROPUESTA", "APROBADA", "PENDIENTE", "CONTRATADA", "DESCARTADA"] as const;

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
  ACTIVO: "En Scouting",
  PREPARACION: "Preproducción",
  RODAJE: "Rodaje",
  POSTPRODUCCION: "Postproducción",
  CERRADO: "Archivado",
};

const claseEstadoGeneral = (estado?: string | null) =>
  ({
    ACTIVO: "bg-[#E1F0E5] text-[#2C6B44]",
    PREPARACION: "bg-[#FBF3E6] text-[#7A4E14]",
    RODAJE: "bg-[#FBEDEA] text-[#8F3A2B]",
    POSTPRODUCCION: "bg-[#EEF3F6] text-[#2F5872]",
    CERRADO: "bg-[#F0EEE9] text-[#6B6962]",
  })[estado ?? ""] ?? "bg-[#F0EEE9] text-[#6B6962]";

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
  usuario: { nombre: string; rol: string; espacio?: string; sesionCaduca?: number | null } | null;
}) {
  const router = useRouter();
  const { t, locale } = useIdioma();
  const puedeGestionarReal = puedeGestionarLocalizaciones(usuario?.rol);
  // Espacio de trabajo de esta cuenta: lo que crea lleva su marca en el id, y solo eso se escribe en el servidor.
  const espacioPropio = usuario?.espacio ?? ESPACIO_PRINCIPAL;
  const haySesion = Boolean(usuario);
  // Modo Revisión (?vista=cliente): oculta altas, ediciones y borrados; el cambio de estado sigue operativo.
  const [vistaCliente, setVistaCliente] = useState(false);
  const [edicionBloqueada, setEdicionBloqueada] = useState(false);
  const puedeGestionar = puedeGestionarReal && !edicionBloqueada;
  // Contactos, propietarios, importes, permisos, estados y notas internas: ni se pintan para quien no gestiona.
  // (El servidor tampoco se los envía: ver lib/privacidad.ts.)
  const ocultarInterno = vistaCliente || !puedeGestionarReal;
  // Asistente IA con clave propia: solo Administración, Producción y Localizaciones, nunca en vista de cliente ni para invitados.
  const asistenteIA = useAsistenteIA({ rol: usuario?.rol, vistaCliente });
  const [modalIA, setModalIA] = useState(false);
  // Enviar localizaciones a una jornada (ids) y jornada que se abre al terminar.
  const [envioJornada, setEnvioJornada] = useState<string[] | null>(null);
  const [jornadaFoco, setJornadaFoco] = useState<{ id: string; clave: number; bajar?: boolean } | null>(null);
  const jornadaBajada = useCallback(() => setJornadaFoco((foco) => foco && { ...foco, bajar: false }), []);
  const [pestanaFormulario, setPestanaFormulario] = useState<"A" | "B" | "C">("A");
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  usePrecarga(PRECARGA_FRECUENTE);
  const [avisoCierre, setAvisoCierre] = useState<string[] | null>(null);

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
  // Proyectos y localizaciones eliminados en esta sesión (se ocultan al instante, hasta que el servidor refresca).
  const [proyectosEliminados, setProyectosEliminados] = useState<string[]>([]);
  const [visor, setVisor] = useState<{ id: string; indice: number } | null>(null);
  const [localizacionesEliminadas, setLocalizacionesEliminadas] = useState<string[]>([]);
  const [gestionProyectos, setGestionProyectos] = useState(false);
  const [proyectoEditando, setProyectoEditando] = useState<string | null>(null);
  const [proyectoDuplicando, setProyectoDuplicando] = useState<string | null>(null);
  const [guardandoProyecto, setGuardandoProyecto] = useState(false);
  // Cambios de proyectos del servidor hechos en esta sesión (hasta que el servidor refresca) y época por proyecto.
  const [edicionesProyecto, setEdicionesProyecto] = useState<Record<string, Partial<ProyectoCatalogo>>>({});
  const [epocasProyecto, setEpocasProyecto] = useState<Record<string, string>>({});
  const [rutas, setRutas] = useState<Record<string, PlanProyecto>>({});
  const [referencias, setReferencias] = useState<Record<string, PuntoReferencia>>({});
  const [proyectoPorEliminar, setProyectoPorEliminar] = useState<string | null>(null);
  const [localizacionPorEliminar, setLocalizacionPorEliminar] = useState<string | null>(null);
  const [eliminandoLocalizacion, setEliminandoLocalizacion] = useState(false);
  // Ids eliminados (lista persistente «deleted_location_ids»): nada de lo que llegue después los vuelve a meter.
  const excluidasRef = useRef<Set<string>>(new Set());
  const externoDeRef = useRef<Record<string, string>>({});
  const [eliminandoProyecto, setEliminandoProyecto] = useState(false);
  // Proyectos asignados por localización (anulan las asignaciones del servidor).
  const [asignacionesLocales, setAsignacionesLocales] = useState<Record<string, string[]>>({});
  const [invitacionesLocales, setInvitacionesLocales] = useState<Record<string, MiembroInvitado[]>>({});
  const proyectos = useMemo(
    () =>
      [...proyectosServidor, ...proyectosLocales]
        .filter((proyecto) => !proyectosEliminados.includes(proyecto.id))
        .map((proyecto) => ({
          ...proyecto,
          ...(edicionesProyecto[proyecto.id] ?? {}),
          epoca: epocasProyecto[proyecto.id] ?? proyecto.epoca ?? null,
          miembrosInvitados: invitacionesLocales[proyecto.id] ?? proyecto.miembrosInvitados ?? [],
        })),
    [proyectosServidor, proyectosLocales, invitacionesLocales, proyectosEliminados, edicionesProyecto, epocasProyecto],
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
        .filter((localizacion) => !localizacionesEliminadas.includes(localizacion.id))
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
        })
        .map((localizacion) =>
          proyectosEliminados.length === 0
            ? localizacion
            : { ...localizacion, asignaciones: localizacion.asignaciones.filter((asignacion) => !proyectosEliminados.includes(asignacion.proyectoId)) },
        ),
    [asignacionesLocales, edicionesLocales, localizaciones, localizacionesEliminadas, localizacionesNuevas, proyectos, proyectosEliminados],
  );
  const [busqueda, setBusqueda] = useState("");
  const [filtroProduccionActivo, setFiltroProduccionActivo] = useState<string | null>(null);
  const [zonaId, setZonaId] = useState<string>(ZONA_CAM.id);
  // Territorio del catálogo: comunidad autónoma y provincia o isla (se deriva de las coordenadas de cada ficha).
  const [filtroTerritorio, setFiltroTerritorio] = useState<FiltroTerritorio>(SIN_FILTRO_TERRITORIO);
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
  // Hoja de jornada → Mapa Pro: ruta que el mapa debe mostrar y encuadrar.
  const [rutaSolicitada, setRutaSolicitada] = useState<{ id: string; n: number } | null>(null);
  const [filtroPermisos, setFiltroPermisos] = useState<PermisoFiltro[]>([]);
  // Época y anacronismos (INTERNO): el filtro solo se aplica con ocultarInterno apagado.
  const [filtroEpoca, setFiltroEpoca] = useState<FiltroEpoca[]>([]);
  // Filtros rápidos operativos y prioridad del candidato (internos: no se aplican con vista=cliente ni sin permisos).
  const [filtrosRapidos, setFiltrosRapidos] = useState<FiltroRapido[]>([]);
  const [filtroPrioridad, setFiltroPrioridad] = useState<Prioridad[]>([]);
  const [parteAbierto, setParteAbierto] = useState(false);
  // Filtros de producción: gálibo mínimo (m), verificación y departamento que valida.
  const [galiboMinimo, setGaliboMinimo] = useState("");
  const [filtroVerificacion, setFiltroVerificacion] = useState<NivelVerificacion[]>([]);
  const [filtroDepartamentos, setFiltroDepartamentos] = useState<string[]>([]);
  const [estadosLocales, setEstadosLocales] = useState<Record<string, string>>({});
  const [menuEstadoId, setMenuEstadoId] = useState<string | null>(null);
  // Pestaña visible de la ficha lateral (vuelve a "Técnica y Logística" al cambiar de localización).
  // Ficha con el pase operativo abierto (se abre desde «Documentos»).
  const [paseDeId, setPaseDeId] = useState<string | null>(null);
  const [menuVistaMovil, setMenuVistaMovil] = useState(false);
  const [pestanaFicha, setPestanaFicha] = useState<{ id: string; pestana: PestanaFicha }>({ id: "", pestana: "visual" });
  // Subida rápida de foto de portada (se guarda en este navegador, como el resto de ediciones locales).
  const inputFotoRapidaRef = useRef<HTMLInputElement | null>(null);
  const fotoRapidaDestinoRef = useRef<string | null>(null);
  const [subiendoFotoId, setSubiendoFotoId] = useState<string | null>(null);
  const [comparacion, setComparacion] = useState<{ seleccion: string; ids: string[] } | null>(null);
  const [localizacionEditando, setLocalizacionEditando] = useState<Localizacion | null>(null);
  const [modalRuta, setModalRuta] = useState(false);
  // Orden de la ruta de scouting elegido en el planificador (el mapa lo dibuja numerado).
  const [ordenRuta, setOrdenRuta] = useState<string[]>([]);
  const [documentoActivo, setDocumentoActivo] = useState<{ id: string; pestana: PestanaDocumento } | null>(null);
  const [menuBackup, setMenuBackup] = useState(false);
  const inputImportarRef = useRef<HTMLInputElement | null>(null);
  const [guardandoFormulario, setGuardandoFormulario] = useState(false);
  const [gestionLocal, setGestionLocal] = useState<Record<string, Partial<GestionLocalizacion>>>({});
  // Las fichas guardadas sin coordenadas llevan un punto por defecto que no es suyo: no cuentan para el mapa, las
  // distancias ni los duplicados (ver lib/ubicacion.ts).
  const localizacionesUbicadas = useMemo(
    () => localizacionesCatalogo.filter((localizacion) => !estaSinUbicar(gestionLocal[localizacion.id])),
    [localizacionesCatalogo, gestionLocal],
  );
  const basesCercanas = useMemo(() => {
    const mapa = new Map<string, { nombre: string; km: number } | null>();
    for (const localizacion of localizacionesUbicadas) {
      if (!localizacion.espacioBaseProd) mapa.set(localizacion.id, baseMasCercana(localizacion, localizacionesUbicadas));
    }
    return mapa;
  }, [localizacionesUbicadas]);
  const textoBaseCercana = (localizacion: Localizacion) => {
    if (localizacion.espacioBaseProd || estaSinUbicar(gestionLocal[localizacion.id])) return null;
    const base = basesCercanas.get(localizacion.id);
    return base ? `Base más cercana: ${base.nombre} (~${formatearKm(base.km)})` : "Sin base de producción en el catálogo";
  };
  // Dossier editorial: título y cliente de la portada, tema de la vista y formato (editorial apaisado o ficha técnica completa).
  const [tituloDossier, setTituloDossier] = useState("");
  const [clienteDossier, setClienteDossier] = useState("");
  const [temaDossier, setTemaDossier] = useState<TemaDossier>("claro");
  // «presentacion»: dossier para Dirección y Cliente (solo ficha publicable); «editorial» y «tecnico» son de producción.
  const [formatoDossier, setFormatoDossier] = useState<"presentacion" | "editorial" | "tecnico">("presentacion");
  const [ocultarImportes, setOcultarImportes] = useState(false);
  const [incluirChecklist, setIncluirChecklist] = useState(true);
  const [notasJefatura, setNotasJefatura] = useState<Record<string, string>>({});
  const [logSinZbedep, setLogSinZbedep] = useState(false);
  const [logConAgua, setLogConAgua] = useState(false);
  const [potenciaMinima, setPotenciaMinima] = useState("");
  const [localizacionActivaId, setLocalizacionActivaId] = useState<string | null>(null);
  const [localizacionEnfocadaId, setLocalizacionEnfocadaId] = useState<string | null>(null);
  const [localizacionResaltadaId, setLocalizacionResaltadaId] = useState<string | null>(null);
  const [solicitudFocoMapa, setSolicitudFocoMapa] = useState(0);
  const [modalNuevaLocalizacion, setModalNuevaLocalizacion] = useState(false);
  const [modalNuevoProyecto, setModalNuevoProyecto] = useState(false);
  const [paletaAbierta, setPaletaAbierta] = useState(false);
  const [radarAbierto, setRadarAbierto] = useState(false);
  // Filtro rápido por luz: fachadas con sol de tarde (O/SO/S) o de mañana (E/SE/NE).
  const [filtroLuz, setFiltroLuz] = useState<"" | "tarde" | "manana">("");
  const [generadorDocs, setGeneradorDocs] = useState<{ id: string; pestana: PestanaGenerador } | null>(null);
  // Miniatura de cada tarjeta que se está previsualizando (tira de miniaturas al pasar el ratón).
  const [miniaturaCard, setMiniaturaCard] = useState<Record<string, number>>({});
  // Lista y mapa en escritorio: tarjetas compactas (foto a la izquierda, acciones en «⋯»). La Mesa de Luz y el móvil conservan las grandes.
  const escritorio = useAnchoMinimo(768);
  // Cono de luz solar del mapa (lo mueve el slider de "Luz y Sol") y texto de luz pendiente de volcar a las notas.
  const [conoSolar, setConoSolar] = useState<ConoSolar | null>(null);
  const [anexoNota, setAnexoNota] = useState<{ id: string; n: number; texto: string } | null>(null);
  const [invitacionAbierta, setInvitacionAbierta] = useState<{ id: string; vista: "gestion" | "resumen" } | null>(null);
  const [estadoSyncInvitacion, setEstadoSyncInvitacion] = useState<string | null>(null);
  const [modalCalculadora, setModalCalculadora] = useState(false);
  const [modalVentanilla, setModalVentanilla] = useState(false);
  const [modalFilmCommissions, setModalFilmCommissions] = useState(false);
  const [modalPanelProyecto, setModalPanelProyecto] = useState(false);
  const [modalEjecutivo, setModalEjecutivo] = useState(false);
  const [modalPlanRodaje, setModalPlanRodaje] = useState(false);
  // Sala de Proyección / Pase de Reunión: localización por la que empieza ("" = la primera).
  const [salaDesde, setSalaDesde] = useState<string | null>(null);
  const [importandoListado, setImportandoListado] = useState(false);
  const [lookbookAbierto, setLookbookAbierto] = useState(false);
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [capturaRapida, setCapturaRapida] = useState(false);
  const { vista: vistaElegida, fijarVista } = useVistaPantalla();
  const vista = ocultarInterno && vistaElegida === "tablero" ? "dividida" : vistaElegida;
  const [idSobrevolado, setIdSobrevolado] = useState<string | null>(null);
  // Mesa de Luz: encuadre, simulador de luz y cinta de contacto (compartidos con el comparador).
  const [ajustesMesa, setAjustesMesa] = useState<AjustesMesa>(AJUSTES_MESA_INICIALES);
  // Inspector cinemático (vista rápida): la ficha completa sigue siendo `localizacionActivaId`.
  const [inspectorId, setInspectorId] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  // Mesa de Luz: tarjetas (por defecto) u hoja de contactos 35 mm.
  const [mesaContacto, setMesaContacto] = useState(false);
  // Transición suave entre vistas (clase temporal sobre <main>, sin remontar el mapa).
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    el.classList.remove("cine-vista-transicion");
    void el.offsetWidth;
    el.classList.add("cine-vista-transicion");
    const id = window.setTimeout(() => el.classList.remove("cine-vista-transicion"), 520);
    return () => window.clearTimeout(id);
  }, [vista]);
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
  // La firma del enlace de cliente del proyecto activo (solo la recibe quien gestiona).
  const firmaCliente = useFirmaCliente(proyectoActivoId, puedeGestionarReal && proyectoActivoId !== "todos");
  const [localizacionesSeleccionadas, setLocalizacionesSeleccionadas] = useState<string[]>([]);
  const [almacenCargado, setAlmacenCargado] = useState(false);
  const [dossierLocalizaciones, setDossierLocalizaciones] = useState<Localizacion[] | null>(null);
  // `dossierLocalizaciones` es el conjunto con el que se abrió (lo visible o una selección). Al abrir desde la barra con
  // un proyecto activo se guarda además el proyecto completo, para poder cambiar de alcance sin cerrar.
  const [dossierDelProyecto, setDossierDelProyecto] = useState<Localizacion[]>([]);
  const [alcanceDossier, setAlcanceDossier] = useState<AlcanceDossier>("visibles");
  const dossierVisibles = useMemo(() => {
    if (!dossierLocalizaciones) return null;
    const completo = dossierDelProyecto.length > 0 ? dossierDelProyecto : dossierLocalizaciones;
    if (alcanceDossier === "proyecto") return completo;
    if (alcanceDossier === "finalistas") return completo.filter((localizacion) => localizacion.estado === "APROBADA" || localizacion.estado === "CONTRATADA");
    return dossierLocalizaciones;
  }, [dossierLocalizaciones, dossierDelProyecto, alcanceDossier]);

  // Incorpora un volcado (localStorage o copia .json): lo recibido prevalece en caso de conflicto.
  const fusionarAlmacen = useCallback((recibidos: Partial<AlmacenLocal>) => {
    const datos = sinEliminadas(recibidos, excluidasRef.current);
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
    if (datos.invitaciones) setInvitacionesLocales((actual) => ({ ...actual, ...datos.invitaciones }));
    if (datos.epocas) setEpocasProyecto((actual) => ({ ...actual, ...datos.epocas }));
    if (datos.rutas) {
      const entrantes = datos.rutas;
      setRutas((actual) => {
        const copia = { ...actual };
        for (const [clave, plan] of Object.entries(entrantes)) copia[clave] = fusionarPlanes(copia[clave] ?? planVacio(), plan);
        return copia;
      });
    }
    if (datos.referencias) setReferencias((actual) => ({ ...actual, ...datos.referencias }));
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
    // Si en este navegador había trabajo de otra cuenta, se borra antes de leer nada: cada cuenta empieza con lo suyo.
    if (haySesion && aislarNavegadorPorEspacio(espacioPropio)) limpiarPaginasOffline();
    // La lista de fichas eliminadas se lee antes que nada: lo guardado en este navegador no puede devolverlas.
    const eliminadas = leerLista(CLAVE_ELIMINADAS);
    excluidasRef.current = new Set(eliminadas);
    setLocalizacionesEliminadas(eliminadas);
    // Quien solo consulta no lee ni guarda el trabajo que haya en este equipo, y se limpia lo que no deba quedar.
    if (!puedeGestionarReal) {
      limpiarResiduos();
      limpiarPaginasOffline();
      setAlmacenCargado(true);
      return;
    }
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
  }, [espacioPropio, fusionarAlmacen, haySesion, puedeGestionarReal]);

  useEffect(() => {
    if (!almacenCargado || !puedeGestionarReal || cerrandoSesion) return;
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
        invitaciones: invitacionesLocales,
        epocas: epocasProyecto,
        rutas,
        referencias,
      };
      window.localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(datos));
    } catch {
      setNotificacion("No se pudo guardar en este navegador: el almacenamiento está lleno. Reduce el número de fotos.");
    }
  }, [almacenCargado, asignacionesLocales, cerrandoSesion, edicionesLocales, epocasProyecto, estadosLocales, gestionLocal, invitacionesLocales, puedeGestionarReal, rutas, notasJefatura, localizacionesNuevas, localizacionesSeleccionadas, presupuestosPrevistos, proyectosLocales, referencias, setNotificacion]);

  // Al cerrar sesión en otra pestaña, esta también suelta los datos. Y con «atrás» el navegador puede devolver la
  // página entera desde memoria: se vuelve a pedir.
  useEffect(() => {
    const alCerrar = (evento: StorageEvent) => {
      if (evento.key !== CLAVE_CIERRE) return;
      setCerrandoSesion(true);
      window.location.replace("/login");
    };
    const alVolver = (evento: PageTransitionEvent) => {
      if (evento.persisted) window.location.reload();
    };
    window.addEventListener("storage", alCerrar);
    window.addEventListener("pageshow", alVolver);
    return () => {
      window.removeEventListener("storage", alCerrar);
      window.removeEventListener("pageshow", alVolver);
    };
  }, []);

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
      // Lo ajeno (compartido por invitación) no se sube: el servidor solo admite escrituras en el propio espacio.
      if (!escribeEnEspacio(espacioPropio, id)) continue;
      salida.push({
        id,
        fila: localizacionAFila(localizacion, gestionLocal[id], estadosLocales[id] ?? localizacion.estado, notasJefatura[id]),
      });
    }
    return salida;
  }, [edicionesLocales, espacioPropio, estadosLocales, gestionLocal, localizacionesCatalogo, localizacionesNuevas, notasJefatura]);

  const aplicarFilasRemotas = (filas: FilaLocation[]) => {
    for (const fila of filas) {
      if (excluidasRef.current.has(fila.id)) continue;
      const { ficha, gestion, estado, notas } = datosDesdeFila(fila);
      const id = fila.id;
      const base = localizaciones.find((localizacion) => localizacion.id === id);
      const recibirValoracion = () =>
        setGestionLocal((actuales) => ({
          ...actuales,
          [id]: { ...actuales[id], clienteFeedback: gestion.clienteFeedback, historial: historialDesdeServidor(actuales[id]?.historial, gestion.historial) },
        }));
      // Una fila que solo guarda la valoración del cliente no trae ficha, estado ni notas: no se aplica nada más.
      if (esFilaPortadora(fila)) {
        if (localizacionesCatalogo.some((localizacion) => localizacion.id === id)) recibirValoracion();
        continue;
      }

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
      setGestionLocal((actuales) => ({
        ...actuales,
        [id]: {
          ...actuales[id],
          ...gestion,
          // Las valoraciones del cliente y sus entradas son las del servidor.
          ...(actuales[id]?.clienteFeedback || gestion.clienteFeedback ? { clienteFeedback: gestion.clienteFeedback } : {}),
          ...(actuales[id]?.historial || gestion.historial ? { historial: historialDesdeServidor(actuales[id]?.historial, gestion.historial) } : {}),
        },
      }));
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
    const antes = localizacion.fotos.filter(esFotoSincronizable);
    // Los pies y las notas sobre plano acompañan a la foto a su nueva dirección.
    setGestionLocal((actuales) => {
      const gestion = actuales[id];
      if (!gestion?.piesFoto && !gestion?.anotaciones && !gestion?.etiquetasFoto && !gestion?.fasesFoto) return actuales;
      return {
        ...actuales,
        [id]: {
          ...gestion,
          ...(gestion.piesFoto ? { piesFoto: migrarPies(gestion.piesFoto, antes, urls) } : {}),
          ...(gestion.etiquetasFoto ? { etiquetasFoto: migrarEtiquetas(gestion.etiquetasFoto, antes, urls) } : {}),
          ...(gestion.fasesFoto ? { fasesFoto: migrarFases(leerFases(gestion.fasesFoto), antes, urls) } : {}),
          ...(gestion.anotaciones ? { anotaciones: migrarAnotaciones(leerAnotaciones(gestion.anotaciones), antes, urls) } : {}),
        },
      };
    });
    setEdicionesLocales((actuales) => {
      const actuales_fotos = actuales[id]?.fotos ?? localizacion.fotos;
      return { ...actuales, [id]: { ...actuales[id], fotos: [...urls, ...actuales_fotos.filter((foto) => !esFotoSincronizable(foto))] } };
    });
  };

  // Proyectos y hojas de jornada: se guardan en localStorage (arriba) y, con Supabase configurado, también en la nube.
  const avisoEsquemaMostrado = useRef(false);
  const alFallarEsquema = useCallback(() => {
    if (avisoEsquemaMostrado.current) return;
    avisoEsquemaMostrado.current = true;
    avisar("Faltan tablas o columnas en Supabase: ejecuta supabase/sync_schema.sql en el SQL Editor. Tus datos siguen guardados en este navegador.", "aviso");
  }, [avisar]);
  const sincronizacionRemotaActiva = almacenCargado && supabaseConfigurado && puedeGestionarReal && !vistaCliente && !cerrandoSesion;
  const itemsProyectosSync = useMemo(
    () =>
      proyectos
        .filter((proyecto) => escribeEnEspacio(espacioPropio, proyecto.id))
        .map((proyecto) => ({
          clave: proyecto.id,
          payload: {
            id: proyecto.id,
            nombre: proyecto.nombre,
            productora: proyecto.productora ?? "",
            estado: proyecto.estado ?? "ACTIVO",
            notas: proyecto.notas ?? "",
            epoca: proyecto.epoca ?? "",
            tipo: proyecto.tipo,
            location_ids: localizacionesCatalogo
              .filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyecto.id) && escribeEnEspacio(espacioPropio, localizacion.id))
              .map((localizacion) => localizacion.id)
              .sort(),
            // Las invitaciones solo se envían si este dispositivo las tiene (así no borra las de otro).
            ...(invitacionesLocales[proyecto.id] ? { miembros: invitacionesLocales[proyecto.id] } : {}),
          },
        })),
    [proyectos, localizacionesCatalogo, invitacionesLocales, espacioPropio],
  );
  const syncProyectos = useSyncRemota({
    activo: sincronizacionRemotaActiva,
    alFallarEsquema,
    claveFirmas: CLAVE_FIRMAS_PROYECTOS,
    endpoint: "/api/supabase/proyectos",
    items: itemsProyectosSync,
  });
  const itemsJornadasSync = useMemo(
    () => Object.entries(rutas).filter(([proyectoId]) => escribeEnEspacio(espacioPropio, proyectoId)).map(([proyectoId, plan]) => ({ clave: proyectoId, payload: { project_id: proyectoId, plan: documentoDePlan(plan) } })),
    [rutas, espacioPropio],
  );
  const syncJornadas = useSyncRemota({
    activo: sincronizacionRemotaActiva,
    alFallarEsquema,
    claveFirmas: CLAVE_FIRMAS_JORNADAS,
    endpoint: "/api/supabase/jornadas",
    items: itemsJornadasSync,
  });

  // Al arrancar con Supabase configurado: ¿existen las tablas y el bucket de fotos? Si no, se avisa una sola vez.
  const esquemaComprobado = useRef(false);
  useEffect(() => {
    if (!sincronizacionRemotaActiva || esquemaComprobado.current) return;
    esquemaComprobado.current = true;
    void fetch("/api/supabase/estado")
      .then((respuesta) => (respuesta.ok ? (respuesta.json() as Promise<{ servicio?: boolean; tablas?: Record<string, boolean>; bucket?: boolean }>) : null))
      .then((estado) => {
        if (!estado) return;
        if (!estado.servicio) {
          avisar("Falta SUPABASE_SERVICE_ROLE_KEY en .env.local: sin ella LocaMAD solo puede leer de Supabase, no guardar.", "aviso");
          return;
        }
        const faltan = [
          ...Object.entries(estado.tablas ?? {}).filter(([, existe]) => !existe).map(([tabla]) => `tabla ${tabla}`),
          ...(estado.bucket ? [] : ["bucket locamad-photos"]),
        ];
        if (faltan.length > 0) avisar(`Supabase: faltan ${faltan.join(", ")}. Ejecuta supabase/sync_schema.sql en el SQL Editor.`, "aviso");
      })
      .catch(() => undefined);
  }, [sincronizacionRemotaActiva, avisar]);

  /** El servidor tiene anotadas como eliminadas estas fichas (borradas desde otro dispositivo): se limpian aquí. */
  const descartarEliminadasDelServidor = (ids: string[]) => {
    for (const id of ids) {
      if (excluidasRef.current.has(id)) continue;
      quitarLocalizacionDelEstado(id);
      registrarEliminada(id, false);
    }
  };

  const sincronizacion = useSupabaseSync({
    activo: almacenCargado && Boolean(usuario) && !cerrandoSesion,
    puedeEscribir: puedeGestionarReal,
    registros: registrosSync,
    alRecibir: aplicarFilasRemotas,
    alEliminar: eliminarFilaRemota,
    alEliminadasEnServidor: descartarEliminadasDelServidor,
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

  // Historial de actividad de la ficha (interno): solo lo escribe quien gestiona; el sello se toma aquí, fuera de las funciones de estado.
  const contextoHistorial = () => ({ ahora: new Date(), autor: usuario?.nombre });
  const anotarHistorial = (id: string, entradas: readonly NuevaEntrada[]) => {
    if (!puedeGestionarReal || entradas.length === 0) return;
    const contexto = contextoHistorial();
    setGestionLocal((actual) => ({ ...actual, [id]: gestionConEntradas(actual[id], entradas, contexto) }));
  };
  const actualizarGestion = (id: string, cambios: Partial<GestionLocalizacion>) => {
    const contexto = contextoHistorial();
    setGestionLocal((actual) => ({ ...actual, [id]: { ...actual[id], ...(puedeGestionarReal ? cambiosConHistorial(actual[id], cambios, contexto) : cambios) } }));
  };

  // La nota se guarda en el estado local y, con Supabase conectado, viaja en el campo notes de la fila.
  const guardarNotaScouting = (id: string, texto: string, manual: boolean) => {
    setNotasJefatura((actual) => ({ ...actual, [id]: texto }));
    if (manual) setNotificacion(supabaseConfigurado ? "Nota guardada y sincronizada." : "Nota guardada en este dispositivo.");
  };

  // Respaldo del proyecto activo (o de todo): mismo formato que «Restaurar respaldo» sabe leer.
  const exportarRespaldo = async (alcance: string = proyectoActivoId) => {
    if (!puedeGestionarReal) return;
    setMenuBackup(false);
    setExportando(true);
    try {
      const todos = alcance === "todos";
      const delProyecto = localizacionesCatalogo.filter(
        (localizacion) => todos || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === alcance),
      );
      // Las jornadas preparadas en otros dispositivos pueden no haberse traído todavía.
      const planes = { ...rutas };
      let jornadasSinComprobar = false;
      if (supabaseConfigurado && usuario) {
        const claves = todos ? [...new Set(["todos", ...proyectos.map((proyecto) => proyecto.id), ...Object.keys(rutas)])] : [alcance];
        for (const clave of claves) {
          try {
            const respuesta = await fetch(`/api/supabase/jornadas?proyecto=${encodeURIComponent(clave)}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
            const cuerpo = (await respuesta.json()) as { ok?: boolean; plan?: unknown };
            if (!respuesta.ok || !cuerpo.ok) throw new Error("sin jornadas");
            if (cuerpo.plan) planes[clave] = fusionarPlanes(planes[clave] ?? planVacio(), leerPlan(cuerpo.plan));
          } catch {
            jornadasSinComprobar = true;
            break;
          }
        }
      }
      const almacen: AlmacenLocal = {
        proyectos: proyectosLocales,
        asignaciones: asignacionesLocales,
        ediciones: edicionesLocales,
        gestion: gestionLocal,
        estados: estadosLocales,
        notas: notasJefatura,
        nuevas: localizacionesNuevas,
        seleccion: localizacionesSeleccionadas,
        presupuestos: presupuestosPrevistos,
        invitaciones: invitacionesLocales,
        epocas: epocasProyecto,
        rutas: planes,
        referencias,
      };
      const fichas = delProyecto.map((localizacion) => ({ ...localizacion, estado: estadoActual(localizacion) }));
      const datos = recortarAlmacen(almacen, fichas, todos ? null : alcance);
      const proyecto = todos ? null : (proyectos.find((candidato) => candidato.id === alcance) ?? null);
      const contenido = {
        app: "locamad",
        version: 1,
        exportadoEn: new Date().toISOString(),
        alcance: proyecto?.nombre ?? "Todos los proyectos",
        proyecto: proyecto ? { ...proyecto, presupuestoMaximo: presupuestosPrevistos[proyecto.id] ?? null } : null,
        resumen: { localizaciones: fichas.length, jornadas: Object.values(datos.rutas).reduce((suma, plan) => suma + plan.jornadas.length, 0) },
        datos,
      };
      descargarArchivo(
        `locamad-respaldo-${nombreDeArchivo(proyecto?.nombre ?? "todos") || "proyecto"}-${fechaMadridIso()}.json`,
        JSON.stringify(contenido, null, 2),
        "application/json",
      );
      setNotificacion(
        jornadasSinComprobar
          ? "Respaldo descargado. No se pudieron comprobar las jornadas en Supabase: incluye las de este dispositivo."
          : `Respaldo descargado: ${fichas.length} ${fichas.length === 1 ? "localización" : "localizaciones"}.`,
      );
    } finally {
      setExportando(false);
    }
  };

  const importarCopia = async (archivo: File) => {
    setMenuBackup(false);
    if (!puedeGestionarReal) return;
    try {
      const bruto = JSON.parse(decodificarTexto(await archivo.arrayBuffer())) as { alcance?: unknown; exportadoEn?: unknown };
      const datos = leerAlmacen(bruto);
      if (Object.keys(datos).length === 0) {
        setNotificacion("El archivo no parece una copia de LocaMad.");
        return;
      }
      // Las fichas que siguen en la base principal no se duplican como altas locales.
      if (datos.nuevas) datos.nuevas = datos.nuevas.filter((nueva) => !localizaciones.some((localizacion) => localizacion.id === nueva.id));
      delete datos.seleccion;
      const origen = [
        typeof bruto.alcance === "string" ? `de «${bruto.alcance}»` : null,
        typeof bruto.exportadoEn === "string" ? `del ${bruto.exportadoEn.slice(0, 10).split("-").reverse().join("/")}` : null,
      ]
        .filter(Boolean)
        .join(" ");
      if (!window.confirm(`Se fusionará el respaldo ${origen} con tus datos actuales (lo importado prevalece si hay conflictos). ¿Continuar?`)) {
        return;
      }
      fusionarAlmacen(datos);
      for (const [id, maximo] of Object.entries(datos.presupuestos ?? {})) presupuestoRemoto.fijar(id, maximo);
      setNotificacion("Respaldo restaurado y fusionado con tus datos.");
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

  // Datos de la ficha para el generador de documentación de rodaje (aviso a vecinos y memoria técnica).
  const datosGeneradorDe = (localizacion: Localizacion): DatosLocalizacionDoc => {
    const base = datosDocumentoDe(localizacion);
    const gestion = gestionLocal[localizacion.id];
    const croquis = resumenCroquis(gestion?.croquis);
    const reservaEstacionamiento = base.metrosTotales > 0 || croquis.metrosReserva > 0 || croquis.porTipo.reserva > 0 || /calzada|estacion|corte|reserva/i.test(localizacion.afeccionTrafico ?? "");
    return {
      nombre: localizacion.nombre,
      direccion: localizacion.direccion,
      distrito: localizacion.distritoBarrio ?? "",
      municipio: localizacion.municipio,
      latitud: localizacion.latitud,
      longitud: localizacion.longitud,
      potenciaKw: localizacion.potenciaElectricaKw,
      galiboM: localizacion.galiboCamionesM,
      baseEnSet: localizacion.espacioBaseProd,
      // Los metros marcados en el croquis mandan sobre la estimación por vehículos.
      metrosReserva: croquis.metrosReserva > 0 ? croquis.metrosReserva : base.metrosTotales,
      reservaEstacionamiento,
      croquis: croquis.total > 0 ? { total: croquis.total, metrosReserva: croquis.metrosReserva, lineas: croquis.lineas } : undefined,
      vehiculos: base.vehiculos.filter((vehiculo) => vehiculo.cantidad > 0).map((vehiculo) => `${vehiculo.cantidad} × ${vehiculo.etiqueta}`),
      notasScouting: notasJefatura[localizacion.id] ?? "",
      proyectoActivo: base.proyecto,
      productoraProyecto: base.productora,
      fechaRodaje: gestion?.fechaRodaje ?? "",
      horario: gestion?.horario ?? "",
      jornadas: gestion?.jornadasRodaje ?? 1,
      organismo: etiquetaOrganismo(gestion?.tramite?.organismo),
      vehiculosTecnicos: gestion?.vehiculosTecnicos ?? "",
      parkingBase: gestion?.parkingBase ?? "",
    };
  };

  // Datos de la ficha para el borrador de Location Release (INTERNO: lleva tarifa, fianza y contacto de la propiedad).
  const datosReleaseDe = (localizacion: Localizacion): DatosRelease => {
    const gestion = gestionLocal[localizacion.id];
    const base = datosDocumentoDe(localizacion);
    const contactoPrincipal = localizacion.contactos[0];
    return {
      localizacion: localizacion.nombre,
      direccion: localizacion.direccion,
      municipio: localizacion.municipio,
      latitud: localizacion.latitud,
      longitud: localizacion.longitud,
      proyecto: base.proyecto,
      productoraProyecto: base.productora,
      propietario: gestion?.contacto || contactoPrincipal?.nombre || "",
      propietarioRol: gestion?.contactoRol || contactoPrincipal?.rolCargo || "",
      propietarioTelefono: telefonoPrincipal(gestion ?? {}) || contactoPrincipal?.telefono || "",
      propietarioEmail: emailPrincipal(gestion ?? {}) || contactoPrincipal?.email || "",
      tarifa: gestion?.tarifaUnidad && gestion.tarifaUnidad !== "jornada" ? gestion.tarifaOtra || gestion.tarifaRodaje || "" : gestion?.tarifaRodaje || "",
      tarifaUnidad: gestion?.tarifaUnidad ?? "",
      tarifaMontaje: gestion?.tarifaMontaje ?? "",
      fianza: leerCostes(gestion?.costes).fianza ?? "",
      condicionesAcceso: gestion?.condicionesAcceso ?? "",
      fechaRodaje: gestion?.fechaRodaje ?? "",
      jornadas: gestion?.jornadasRodaje ?? 1,
      jornadasMontaje: gestion?.jornadasMontaje ?? 0,
      horario: gestion?.horario ?? "",
    };
  };

  // Guarda los invitados en Supabase (tabla projects, columna JSONB invited_members) sin bloquear ni romper nada:
  // si no hay conexión, sesión o tabla, la lista sigue en el navegador y se devuelve un texto explicándolo.
  const sincronizarInvitados = async (id: string, nombre: string, miembros: MiembroInvitado[]): Promise<string> => {
    if (!supabaseConfigurado) return "Guardado en este navegador (Supabase no está configurado).";
    try {
      const respuesta = await fetch("/api/supabase/proyectos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, nombre, miembros }),
      });
      const resultado = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; motivo?: string };
      if (respuesta.ok && resultado.ok) return "Invitaciones guardadas y sincronizadas con Supabase.";
      if (resultado.motivo === "sin-columna") return "Guardado en este navegador. Falta la columna invited_members en projects: ejecuta supabase/sync_schema.sql.";
      if (resultado.motivo === "sin-tabla") return "Guardado en este navegador. Falta crear la tabla projects en Supabase: ejecuta supabase/sync_schema.sql.";
    } catch {
      // Sin conexión: se mantiene la copia local.
    }
    return "Guardado en este navegador; no se pudo sincronizar con Supabase.";
  };

  const temporizadorInvitados = useRef<number | null>(null);
  const cambiarInvitados = (proyectoId: string, nombre: string, miembros: MiembroInvitado[]) => {
    setInvitacionesLocales((actual) => ({ ...actual, [proyectoId]: miembros }));
    if (temporizadorInvitados.current !== null) window.clearTimeout(temporizadorInvitados.current);
    temporizadorInvitados.current = window.setTimeout(() => void sincronizarInvitados(proyectoId, nombre, miembros), 900);
  };

  const enviarInvitaciones = async (proyectoId: string, nombre: string, miembros: MiembroInvitado[]) => {
    setEstadoSyncInvitacion(null);
    setInvitacionAbierta({ id: proyectoId, vista: "resumen" });
    setEstadoSyncInvitacion(await sincronizarInvitados(proyectoId, nombre, miembros));
  };

  // Migración en un clic: sube a Supabase los proyectos, localizaciones y jornadas de este navegador (upsert por id: sin duplicados).
  const [migrando, setMigrando] = useState(false);
  const migrarAlmacenLocal = async () => {
    if (!supabaseConfigurado || migrando) return;
    if (!puedeGestionarReal || edicionBloqueada) {
      avisar("Para sincronizar con Supabase inicia sesión con un rol de gestión (Producción o Localizaciones). El servidor comprueba el rol antes de escribir.", "aviso");
      setMenuBackup(false);
      return;
    }
    setMigrando(true);
    setMenuBackup(false);
    try {
      const proyectosSubidos = await syncProyectos.enviarTodo();
      const jornadasSubidas = await syncJornadas.enviarTodo();
      let localizacionesSubidas = 0;
      for (let i = 0; i < registrosSync.length; i += 25) {
        const filas: FilaLocation[] = [];
        for (const { id, fila } of registrosSync.slice(i, i + 25)) {
          let photos = fila.photos;
          if (photos.some(esFotoDataUrl)) {
            photos = await Promise.all(photos.map((foto) => (esFotoDataUrl(foto) ? subirFotoDataUrl(foto) : Promise.resolve(foto))));
            sustituirFotosSubidas(id, photos);
          }
          filas.push({ ...fila, photos });
        }
        const respuesta = await fetch("/api/supabase/localizaciones", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filas }),
        });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        localizacionesSubidas += filas.length;
      }
      sincronizacion.reintentar();
      setNotificacion(
        `Sincronizado con Supabase: ${proyectosSubidos} proyectos, ${localizacionesSubidas} localizaciones y ${jornadasSubidas} jornadas.`,
      );
    } catch {
      setNotificacion("No se pudo completar la sincronización con Supabase. Tus datos siguen guardados en este navegador.");
    } finally {
      setMigrando(false);
    }
  };

  const guardarEdicionProyecto = async (proyectoId: string, datos: DatosProyectoEditables) => {
    const proyecto = proyectos.find((candidato) => candidato.id === proyectoId);
    if (!proyecto || !puedeGestionar) return;
    setGuardandoProyecto(true);
    try {
      if (proyectosLocales.some((candidato) => candidato.id === proyectoId)) {
        setProyectosLocales((actuales) =>
          actuales.map((candidato) =>
            candidato.id === proyectoId
              ? { ...candidato, nombre: datos.nombre, productora: datos.productora.trim() || null, estado: datos.estado, notas: datos.notas.trim() || null }
              : candidato,
          ),
        );
      } else {
        const resultado = await actualizarProyectoEnServidor(proyectoId, {
          nombre: datos.nombre,
          productora: datos.productora,
          notas: datos.notas,
          estado: datos.estado,
        });
        if (resultado.status === "error") {
          setNotificacion(resultado.message);
          return;
        }
        setEdicionesProyecto((actuales) => ({
          ...actuales,
          [proyectoId]: { nombre: datos.nombre, productora: datos.productora.trim() || null, estado: datos.estado, notas: datos.notas.trim() || null },
        }));
        router.refresh();
      }
      setEpocasProyecto((actuales) => {
        const copia = { ...actuales };
        if (datos.epoca.trim()) copia[proyectoId] = datos.epoca.trim();
        else delete copia[proyectoId];
        return copia;
      });
      const miembros = invitacionesLocales[proyectoId];
      if (miembros && miembros.length > 0) void sincronizarInvitados(proyectoId, datos.nombre, miembros);
      setProyectoEditando(null);
      setNotificacion(`Proyecto «${datos.nombre}» actualizado.`);
    } finally {
      setGuardandoProyecto(false);
    }
  };

  const duplicarProyecto = (proyectoId: string, clonarLocalizaciones: boolean) => {
    const origen = proyectos.find((candidato) => candidato.id === proyectoId);
    if (!origen || !puedeGestionar) return;
    const copia: ProyectoCatalogo = {
      id: idEnEspacio(`local-proj-${Date.now().toString(36)}`, espacioPropio),
      tipo: "LOCAL",
      nombre: `${origen.nombre} (Copia)`,
      productora: origen.productora ?? null,
      estado: origen.estado,
      notas: origen.notas ?? null,
    };
    setProyectosLocales((actuales) => [...actuales, copia]);
    if (origen.epoca) setEpocasProyecto((actuales) => ({ ...actuales, [copia.id]: origen.epoca as string }));
    let vinculadas = 0;
    if (clonarLocalizaciones) {
      // Las localizaciones son del catálogo compartido: se vinculan a la copia, no se duplican.
      const delOrigen = localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoId));
      vinculadas = delOrigen.length;
      setAsignacionesLocales((actuales) => {
        const siguiente = { ...actuales };
        for (const localizacion of delOrigen) {
          const base = siguiente[localizacion.id] ?? localizacion.asignaciones.map((asignacion) => asignacion.proyectoId);
          siguiente[localizacion.id] = Array.from(new Set([...base, copia.id]));
        }
        return siguiente;
      });
    }
    setProyectoDuplicando(null);
    setGestionProyectos(false);
    setProyectoActivoId(copia.id);
    setLocalizacionActivaId(null);
    setNotificacion(`Proyecto «${copia.nombre}» creado${clonarLocalizaciones ? ` con ${vinculadas} ${vinculadas === 1 ? "localización" : "localizaciones"}` : " vacío"}.`);
  };

  // Plan de borrado: localizaciones que solo pertenecen al proyecto (se eliminan) y compartidas (solo se desvinculan).
  const planEliminacion = (proyectoId: string) => {
    const vinculadas = localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoId));
    const exclusivas = vinculadas.filter((localizacion) => localizacion.asignaciones.every((asignacion) => asignacion.proyectoId === proyectoId));
    return { exclusivas, compartidas: vinculadas.length - exclusivas.length };
  };

  const eliminarProyectoConfirmado = async (proyectoId: string) => {
    const proyecto = proyectos.find((candidato) => candidato.id === proyectoId);
    if (!proyecto || !puedeGestionar) {
      setProyectoPorEliminar(null);
      return;
    }
    const { exclusivas } = planEliminacion(proyectoId);
    const esLocal = proyectosLocales.some((candidato) => candidato.id === proyectoId);
    // Del catálogo del servidor solo borra el propio servidor; en un proyecto local nunca se tocan localizaciones del servidor.
    const idsLocales = exclusivas
      .filter((localizacion) => localizacionesNuevas.some((nueva) => nueva.id === localizacion.id) && !localizaciones.some((servidor) => servidor.id === localizacion.id))
      .map((localizacion) => localizacion.id);
    let idsEliminadas = idsLocales;

    setEliminandoProyecto(true);
    try {
      if (!esLocal) {
        const resultado = await eliminarProyectoEnServidor(proyectoId);
        if (resultado.status === "error") {
          setNotificacion(resultado.message);
          return;
        }
        idsEliminadas = Array.from(new Set([...idsLocales, ...resultado.idsEliminadas]));
      }

      // Siguiente proyecto disponible si se borra el activo.
      if (proyectoActivoId === proyectoId) {
        const restantes = proyectos.filter((candidato) => candidato.id !== proyectoId);
        const posicion = proyectos.findIndex((candidato) => candidato.id === proyectoId);
        setProyectoActivoId((restantes[posicion] ?? restantes[restantes.length - 1])?.id ?? "todos");
      }
      setLocalizacionActivaId((activa) => (activa && idsEliminadas.includes(activa) ? null : activa));

      const sinClave = <T,>(registro: Record<string, T>) => {
        const copia = { ...registro };
        for (const id of idsEliminadas) delete copia[id];
        return copia;
      };
      setProyectosEliminados((actuales) => [...actuales, proyectoId]);
      setRutas((actuales) => {
        const copia = { ...actuales };
        delete copia[proyectoId];
        return copia;
      });
      setLocalizacionesEliminadas((actuales) => [...actuales, ...idsEliminadas]);
      for (const idEliminada of idsEliminadas) registrarEliminada(idEliminada, false);
      excluidasRef.current = new Set([...excluidasRef.current, ...idsEliminadas]);
      setProyectosLocales((actuales) => actuales.filter((candidato) => candidato.id !== proyectoId));
      setInvitacionesLocales((actuales) => {
        const copia = { ...actuales };
        delete copia[proyectoId];
        return copia;
      });
      setReferencias((actuales) => {
        const copia = { ...actuales };
        delete copia[proyectoId];
        return copia;
      });
      setPresupuestosPrevistos((actuales) => {
        const copia = { ...actuales };
        delete copia[proyectoId];
        return copia;
      });
      setAsignacionesLocales((actuales) =>
        Object.fromEntries(
          Object.entries(sinClave(actuales)).map(([id, lista]) => [id, lista.filter((candidato) => candidato !== proyectoId)]),
        ),
      );
      setLocalizacionesNuevas((actuales) => actuales.filter((nueva) => !idsEliminadas.includes(nueva.id)));
      setEdicionesLocales(sinClave);
      setGestionLocal(sinClave);
      setEstadosLocales(sinClave);
      setNotasJefatura(sinClave);
      setLocalizacionesSeleccionadas((actuales) => actuales.filter((id) => !idsEliminadas.includes(id)));

      // Supabase (si está conectado): filas de localizaciones y fila del proyecto; sin bloquear si falla.
      if (supabaseConfigurado) {
        const cabeceras = { "Content-Type": "application/json" };
        if (idsEliminadas.length > 0) {
          void fetch("/api/supabase/localizaciones", { method: "DELETE", headers: cabeceras, body: JSON.stringify({ ids: idsEliminadas.slice(0, 200) }) }).catch(() => undefined);
        }
        void fetch("/api/supabase/proyectos", { method: "DELETE", headers: cabeceras, body: JSON.stringify({ id: proyectoId }) }).catch(() => undefined);
        void fetch("/api/supabase/jornadas", { method: "DELETE", headers: cabeceras, body: JSON.stringify({ id: proyectoId }) }).catch(() => undefined);
        syncProyectos.olvidar(proyectoId);
        syncJornadas.olvidar(proyectoId);
      }
      if (!esLocal) router.refresh();
      setNotificacion(
        `Proyecto «${proyecto.nombre}» eliminado${idsEliminadas.length > 0 ? ` junto con ${idsEliminadas.length} ${idsEliminadas.length === 1 ? "localización" : "localizaciones"}` : ""}.`,
      );
    } finally {
      setEliminandoProyecto(false);
      setProyectoPorEliminar(null);
    }
  };

  /** Quita una ficha de todo el estado de esta sesión y del navegador (memoria, jornadas, selección, favoritas). */
  const quitarLocalizacionDelEstado = (id: string) => {
    const sinClave = <T,>(registro: Record<string, T>) => {
      const copia = { ...registro };
      delete copia[id];
      return copia;
    };
    excluidasRef.current = new Set([...excluidasRef.current, id]);
    setLocalizacionesEliminadas((actuales) => (actuales.includes(id) ? actuales : [...actuales, id]));
    setLocalizacionesNuevas((actuales) => actuales.filter((localizacion) => localizacion.id !== id));
    setEdicionesLocales(sinClave);
    setGestionLocal(sinClave);
    setEstadosLocales(sinClave);
    setNotasJefatura(sinClave);
    setAsignacionesLocales(sinClave);
    setMiniaturaCard(sinClave);
    setLocalizacionesSeleccionadas((actuales) => actuales.filter((seleccionada) => seleccionada !== id));
    setOrdenRuta((actuales) => actuales.filter((enRuta) => enRuta !== id));
    setRutas((actuales) => {
      const nuevas = Object.fromEntries(Object.entries(actuales).map(([clave, plan]) => [clave, quitarLocalizacionDePlan(plan, id)]));
      return Object.entries(nuevas).some(([clave, plan]) => plan !== actuales[clave]) ? nuevas : actuales;
    });
    setComparacion((actual) => (actual ? { ...actual, ids: actual.ids.filter((enComparador) => enComparador !== id) } : actual));
    setLocalizacionActivaId((actual) => (actual === id ? null : actual));
    setLocalizacionEnfocadaId((actual) => (actual === id ? null : actual));
    setLocalizacionResaltadaId((actual) => (actual === id ? null : actual));
    setVisor((actual) => (actual?.id === id ? null : actual));
    setDossierLocalizaciones((actuales) => (actuales ? actuales.filter((localizacion) => localizacion.id !== id) : actuales));
    setDossierDelProyecto((actuales) => actuales.filter((localizacion) => localizacion.id !== id));
    const externo = externoDeRef.current[id];
    if (externo) setIdsAñadidos((actuales) => actuales.filter((añadido) => añadido !== externo));
    limpiarValoraciones(id);
  };

  const eliminarLocalizacionConfirmada = async (id: string) => {
    if (!puedeGestionar) {
      setLocalizacionPorEliminar(null);
      return;
    }
    setEliminandoLocalizacion(true);
    let pendiente = false;
    try {
      try {
        const respuesta = await fetch(`/api/localizaciones/${encodeURIComponent(id)}`, { method: "DELETE", signal: AbortSignal.timeout(30000) });
        if (!respuesta.ok) {
          // El servidor no ha podido borrarla: no se oculta nada, para no aparentar un borrado que no ha ocurrido.
          const cuerpo = (await respuesta.json().catch(() => ({}))) as { error?: string };
          setNotificacion(cuerpo.error ?? "No se pudo eliminar la localización. No se ha borrado nada.");
          return;
        }
      } catch {
        pendiente = true;
      }
      quitarLocalizacionDelEstado(id);
      registrarEliminada(id, pendiente);
      setNotificacion(
        pendiente
          ? "Sin conexión: la localización se ha quitado de este dispositivo y se borrará del servidor en cuanto haya red."
          : "Localización eliminada con sus fotos y notas.",
      );
      if (!pendiente) router.refresh();
    } finally {
      setEliminandoLocalizacion(false);
      setLocalizacionPorEliminar(null);
    }
  };

  // Los borrados que no pudieron llegar al servidor se reintentan al volver la conexión.
  useEffect(() => {
    if (!almacenCargado || !puedeGestionarReal || !enLinea) return;
    const pendientes = leerLista(CLAVE_ELIMINADAS_PENDIENTES);
    if (pendientes.length === 0) return;
    void (async () => {
      for (const id of pendientes) {
        try {
          const respuesta = await fetch(`/api/localizaciones/${encodeURIComponent(id)}`, { method: "DELETE" });
          if (respuesta.ok) resolverPendiente(id);
          else if (respuesta.status === 401 || respuesta.status === 403) break;
        } catch {
          break;
        }
      }
    })();
  }, [almacenCargado, puedeGestionarReal, enLinea]);

  const crearProyectoLocal = (datos: Pick<ProyectoCatalogo, "nombre" | "productora" | "estado"> & { miembrosInvitados: MiembroInvitado[] }) => {
    const { miembrosInvitados, ...resto } = datos;
    const proyecto: ProyectoCatalogo = {
      id: idEnEspacio(`local-proj-${Date.now().toString(36)}`, espacioPropio),
      tipo: "LOCAL",
      ...resto,
    };
    setProyectosLocales((actuales) => [...actuales, proyecto]);
    setModalNuevoProyecto(false);
    setProyectoActivoId(proyecto.id);
    setLocalizacionActivaId(null);
    setNotificacion(`Proyecto «${proyecto.nombre}» creado.`);
    if (miembrosInvitados.length > 0) {
      setInvitacionesLocales((actual) => ({ ...actual, [proyecto.id]: miembrosInvitados }));
      void enviarInvitaciones(proyecto.id, proyecto.nombre, miembrosInvitados);
    }
  };

  // Enlace de invitación ?proyecto=ID: al abrir la app se selecciona ese proyecto en el filtro superior.
  const parametroProyectoAplicado = useRef(false);
  useEffect(() => {
    if (!almacenCargado || parametroProyectoAplicado.current) return;
    parametroProyectoAplicado.current = true;
    try {
      const parametros = new URLSearchParams(window.location.search);
      if (parametros.get("vista") === "cliente") {
        setVistaCliente(true);
        setEdicionBloqueada(true);
      }
      const id = parametros.get("proyecto");
      if (!id) return;
      const proyecto = proyectos.find((candidato) => candidato.id === id);
      if (proyecto) {
        setProyectoActivoId(proyecto.id);
        setLocalizacionActivaId(null);
        setNotificacion(`Proyecto «${proyecto.nombre}» abierto desde la invitación.`);
      } else {
        setNotificacion("El proyecto de la invitación no está disponible en este dispositivo.");
      }
    } catch {
      // URL no legible: se ignora.
    }
  }, [almacenCargado, proyectos, setNotificacion]);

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
    setInvitacionesLocales({});
    setEpocasProyecto({});
    setRutas({});
    setReferencias({});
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
    setInspectorId(null);
    omitirScrollListaRef.current = true;
    localizacionEnfocadaRef.current = id;
    setLocalizacionActivaId(id);
    setLocalizacionEnfocadaId(id);
    setLocalizacionResaltadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
  }, []);

  const seleccionarPinMapa = useCallback((id: string) => {
    // Una sola vista previa a la vez: al pulsar un pin manda su tarjeta del mapa y se cierra el inspector.
    setInspectorId(null);
    // El desplazamiento centrado se hace aquí; se omite el genérico del foco.
    omitirScrollListaRef.current = true;
    localizacionEnfocadaRef.current = id;
    setLocalizacionEnfocadaId(id);
    setLocalizacionResaltadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
    window.setTimeout(() => {
      const tarjeta = document.getElementById(`localizacion-${id}`);
      if (tarjeta) llevarTarjetaALaVista(tarjeta);
    }, 80);
  }, []);

  // Manejador de geolocalización GPS
  const activarGpsEnCampo = () => {
    if (!navigator.geolocation) {
      setNotificacion("Tu dispositivo no soporta geolocalización.");
      return;
    }
    setObteniendoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: Number(pos.coords.latitude), lng: Number(pos.coords.longitude) };
        if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
          setObteniendoGps(false);
          setNotificacion("Error GPS: coordenadas no válidas.");
          return;
        }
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
      externoDeRef.current[localizacionGuardada.id] = lugar.id;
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
  // Orientación de la fachada: la editada en la ficha, la registrada en el texto o una estimada por coordenadas.
  const orientacionDe = useCallback(
    (localizacion: Localizacion): { id: Orientacion; estimada: boolean } => {
      const editada = ORIENTACIONES.find((o) => o.id === gestionLocal[localizacion.id]?.orientacionFachada)?.id;
      if (editada) return { id: editada, estimada: false };
      return orientacionEstimada(localizacion.latitud, localizacion.orientacionLuz);
    },
    [gestionLocal],
  );

  // Permiso, gálibo mínimo, verificación y departamento: una función pura (lib/filtros-produccion) decide si cumple.
  const criteriosProduccion = useMemo<CriteriosProduccion>(() => {
    const galibo = Number(galiboMinimo.replace(",", "."));
    return {
      permisos: filtroPermisos,
      galiboMin: galiboMinimo.trim() !== "" && Number.isFinite(galibo) && galibo > 0 ? galibo : null,
      potenciaMin: null,
      base: false,
      zbedep: null,
      verificacion: filtroVerificacion,
      departamentos: filtroDepartamentos,
    };
  }, [filtroDepartamentos, filtroPermisos, filtroVerificacion, galiboMinimo]);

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
        cumpleTerritorio(localizacion, filtroTerritorio) &&
        cumpleCriterios(
          { gestion: gestionLocal[localizacion.id], galiboCamionesM: localizacion.galiboCamionesM },
          criteriosProduccion,
          { interno: !ocultarInterno },
        ) &&
        cumpleEpoca(gestionLocal[localizacion.id], filtroEpoca, !ocultarInterno) &&
        cumpleRapidos({ gestion: gestionLocal[localizacion.id], esZbedepCentro: localizacion.esZbedepCentro }, filtrosRapidos, filtroPrioridad, !ocultarInterno) &&
        (!filtroLuz || (filtroLuz === "tarde" ? ["O", "SO", "S"] : ["E", "SE", "NE"]).includes(orientacionDe(localizacion).id)) &&
        (!logSinZbedep || !localizacion.esZbedepCentro) &&
        (!logConAgua || localizacion.tomaAgua) &&
        (proyectoActivoId === "todos" ||
          localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId)) &&
        (minimoKw === null || (localizacion.potenciaElectricaKw ?? 0) >= minimoKw)
      );
    }),
    [
      ambitoBusqueda,
      filtroEpoca,
      filtrosRapidos,
      filtroPrioridad,
      filtroLuz,
      filtroTerritorio,
      criteriosProduccion,
      filtroProduccion,
      gestionLocal,
      ocultarInterno,
      localizacionesCatalogo,
      orientacionDe,
      logConAgua,
      logSinZbedep,
      minimoKw,
      proyectoActivoId,
      soloBase,
      soloZbedep,
      termino,
    ],
  );

  // Cover Sets / Planes B (INTERNO): lo mínimo de cada ficha para resolver vínculos, distancias y estado del permiso.
  const entradasCover = useMemo<EntradaCover[]>(
    () =>
      ocultarInterno
        ? []
        : localizacionesCatalogo.map((localizacion) => ({
            id: localizacion.id,
            nombre: localizacion.nombre,
            latitud: Number(localizacion.latitud),
            longitud: Number(localizacion.longitud),
            sinUbicar: estaSinUbicar(gestionLocal[localizacion.id]),
            permisoEstado: gestionLocal[localizacion.id]?.permisoEstado ?? "",
            tramite: gestionLocal[localizacion.id]?.tramite,
            coverSet: gestionLocal[localizacion.id]?.coverSet,
            estado: estadosLocales[localizacion.id] ?? localizacion.estado,
          })),
    [localizacionesCatalogo, gestionLocal, ocultarInterno, estadosLocales],
  );

  // Panel Ejecutivo y Pack de Producción (INTERNO): las localizaciones y jornadas del proyecto activo.
  const datosPanel = (): DatosPanel => ({
    proyectoId: proyectoActivoId,
    hoy: fechaMadridIso(),
    objetivo: presupuestosPrevistos[proyectoActivoId] ?? null,
    catalogoCover: entradasCover,
    jornadas: (proyectoActivoId === "todos" ? Object.values(rutas).flatMap((plan) => plan.jornadas) : (rutas[proyectoActivoId] ?? planVacio()).jornadas).map((jornada) => ({
      titulo: jornada.titulo,
      fecha: jornada.fecha,
      localizaciones: jornada.paradas.map((parada) => parada.id),
    })),
    sets: localizacionesCatalogo
      .filter((localizacion) => proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId))
      .map((localizacion) => {
        const gestion = gestionLocal[localizacion.id];
        const sinUbicar = estaSinUbicar(gestion);
        return {
          entrada: entradaPresupuesto(localizacion),
          estadoScouting: localizacion.asignaciones.find((asignacion) => asignacion.proyectoId === proyectoActivoId)?.estadoScouting ?? "",
          gestion,
          direccion: localizacion.direccion,
          municipio: localizacion.municipio ?? "",
          latitud: sinUbicar ? null : Number(localizacion.latitud),
          longitud: sinUbicar ? null : Number(localizacion.longitud),
          potenciaKw: localizacion.potenciaElectricaKw,
          tomaAgua: localizacion.tomaAgua,
          galiboM: localizacion.galiboCamionesM,
          contactos: localizacion.contactos.map((c) => ({ nombre: c.nombre, rol: c.rolCargo ?? "", telefono: c.telefono ?? "", email: c.email ?? "" })),
        };
      }),
  });

  // Plan de Rodaje (INTERNO): las secuencias, localizaciones y jornadas del proyecto activo.
  const datosPlanRodaje = (): DatosPlanRodaje => ({
    proyectoId: proyectoActivoId,
    hoy: fechaMadridIso(),
    catalogoCover: entradasCover,
    catalogoJornada,
    jornadas: proyectoActivoId === "todos" ? Object.values(rutas).flatMap((plan) => plan.jornadas) : (rutas[proyectoActivoId] ?? planVacio()).jornadas,
    localizaciones: localizacionesCatalogo
      .filter((localizacion) => proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId))
      // Una descartada solo sigue en el plan si tiene secuencias que reubicar.
      .filter((localizacion) => estadoActual(localizacion) !== "DESCARTADA" || leerSecuencias(gestionLocal[localizacion.id]?.secuencias).length > 0)
      .map((localizacion) => {
        const gestion = gestionLocal[localizacion.id];
        const sinUbicar = estaSinUbicar(gestion);
        const entrada = entradaPresupuesto(localizacion);
        return {
          id: localizacion.id,
          nombre: localizacion.nombre,
          latitud: sinUbicar ? null : Number(localizacion.latitud),
          longitud: sinUbicar ? null : Number(localizacion.longitud),
          exterior: esExterior({ gestion, entrada }),
          zbedep: entrada.esZbedepCentro,
          gestion,
          entrada,
        };
      }),
  });

  // Hoja de jornada: catálogo en formato reducido y jornada del proyecto activo.
  const catalogoJornada = useMemo<LocalizacionJornada[]>(
    () =>
      localizacionesCatalogo.map((localizacion) => ({
        id: localizacion.id,
        nombre: localizacion.nombre,
        direccion: localizacion.direccion,
        distrito: localizacion.distritoBarrio ?? "",
        municipio: localizacion.municipio,
        // Sin ubicar: sin coordenadas, para que la ruta no cuente traslados hasta un punto que no es suyo.
        latitud: estaSinUbicar(gestionLocal[localizacion.id]) ? Number.NaN : localizacion.latitud,
        longitud: estaSinUbicar(gestionLocal[localizacion.id]) ? Number.NaN : localizacion.longitud,
        tipoEspacio: localizacion.tipoEspacio,
        esZbedepCentro: localizacion.esZbedepCentro,
        aparcamientoSer: localizacion.aparcamientoSer,
        parquePatrimonio: gestionLocal[localizacion.id]?.parquePatrimonio,
        // La ficha local manda; si no tiene contacto, el de la base de datos.
        contacto: ocultarInterno ? "" : gestionLocal[localizacion.id]?.contacto || localizacion.contactos[0]?.nombre || "",
        telefono: ocultarInterno ? "" : telefonoPrincipal(gestionLocal[localizacion.id] ?? {}) || localizacion.contactos[0]?.telefono || "",
        email: ocultarInterno ? "" : emailPrincipal(gestionLocal[localizacion.id] ?? {}) || localizacion.contactos[0]?.email || "",
        permisoEstado: ocultarInterno ? "" : (gestionLocal[localizacion.id]?.permisoEstado ?? ""),
        permisoTipo: ocultarInterno ? "" : (gestionLocal[localizacion.id]?.permisoTipo ?? ""),
        permisoFecha: ocultarInterno ? "" : (gestionLocal[localizacion.id]?.permisoFecha ?? ""),
        // Datos operativos de preparación: internos, solo para quien gestiona.
        operativa: ocultarInterno
          ? undefined
          : {
              estado: estadosLocales[localizacion.id] ?? localizacion.estado,
              potenciaKw: localizacion.potenciaElectricaKw,
              galiboM: localizacion.galiboCamionesM,
              baseProd: localizacion.espacioBaseProd,
              motivoPermiso: motivoPlazo(localizacion, { corteTotal: gestionLocal[localizacion.id]?.corteTotal, parquePatrimonio: gestionLocal[localizacion.id]?.parquePatrimonio }),
              verificacion: nivelVerificacion(gestionLocal[localizacion.id]?.verificacion),
              tramite: gestionLocal[localizacion.id]?.tramite,
              croquis: resumenCroquisOpcional(gestionLocal[localizacion.id]?.croquis),
              secuencias: resumenSecuenciasOpcional(gestionLocal[localizacion.id]?.secuencias),
              logistica: { cargaDescarga: gestionLocal[localizacion.id]?.cargaDescarga ?? "", parkingBase: gestionLocal[localizacion.id]?.parkingBase ?? "" },
              cover: contextoCover(localizacion.id, entradasCover),
              tieneContacto: Boolean(gestionLocal[localizacion.id]?.contacto || telefonoPrincipal(gestionLocal[localizacion.id] ?? {}) || emailPrincipal(gestionLocal[localizacion.id] ?? {}) || localizacion.contactos.length > 0),
            },
      })),
    [localizacionesCatalogo, gestionLocal, ocultarInterno, estadosLocales, entradasCover],
  );
  // LED de la tarjeta: estado y Cover Set solo para el equipo interno; zona restringida es pública.
  const ledsTarjeta = (localizacion: Localizacion) => {
    const cover = ocultarInterno ? null : contextoCover(localizacion.id, entradasCover);
    return ledsDeLocalizacion({
      estado: estadosLocales[localizacion.id] ?? localizacion.estado,
      esZbedepCentro: localizacion.esZbedepCentro,
      esZbe: localizacion.esZbe,
      cover: ocultarInterno ? null : { apta: leerCoverSet(gestionLocal[localizacion.id]?.coverSet).apta, planB: Boolean(cover?.planB || cover?.planBPerdido), esPlanBDe: (cover?.esPlanBDe.length ?? 0) > 0 },
      interno: !ocultarInterno,
    });
  };

  const abrirInspector = (id: string) => {
    omitirScrollListaRef.current = true;
    localizacionEnfocadaRef.current = id;
    setLocalizacionEnfocadaId(id);
    setLocalizacionResaltadaId(id);
    setSolicitudFocoMapa((solicitud) => solicitud + 1);
    setInspectorId(id);
  };

  const datosInspector = useMemo<DatosInspector | null>(() => {
    const localizacion = inspectorId ? localizacionesCatalogo.find((l) => l.id === inspectorId) : undefined;
    if (!localizacion) return null;
    const gestion = gestionLocal[localizacion.id];
    const fotos = localizacion.fotos.filter((foto) => !esPlaceholder(foto));
    const fases = leerFases(gestion?.fasesFoto);
    const epoca = OPCIONES_EPOCA.find((opcion) => opcion.id === gestion?.epoca);
    const cover = ocultarInterno ? undefined : contextoCover(localizacion.id, entradasCover);
    const costes = ocultarInterno ? null : leerCostes(gestion?.costes);
    const secuencias = ocultarInterno ? undefined : resumenSecuenciasOpcional(gestion?.secuencias);
    const radar = ocultarInterno ? "" : resumenRadar(gestion?.anacronismos).frase;
    const sinUbicar = estaSinUbicar(gestion);
    const logistica = [
      localizacion.potenciaElectricaKw !== null ? { etiqueta: "Potencia", valor: `${localizacion.potenciaElectricaKw} kW` } : null,
      localizacion.galiboCamionesM !== null ? { etiqueta: "Gálibo", valor: `${localizacion.galiboCamionesM} m` } : null,
      { etiqueta: "Base de producción", valor: localizacion.espacioBaseProd ? "Sí" : "No" },
      { etiqueta: "Toma de agua", valor: localizacion.tomaAgua ? "Sí" : "No" },
      localizacion.orientacionLuz ? { etiqueta: "Orientación", valor: localizacion.orientacionLuz } : null,
      gestion?.cargaDescarga ? { etiqueta: "Carga y descarga", valor: gestion.cargaDescarga } : null,
      gestion?.parkingBase ? { etiqueta: "Parking de base", valor: gestion.parkingBase } : null,
    ].filter((fila): fila is { etiqueta: string; valor: string } => fila !== null);
    return {
      id: localizacion.id,
      nombre: localizacion.nombre,
      tipo: localizacion.tipoEspacio,
      zona: localizacion.distritoBarrio || localizacion.municipio,
      direccion: localizacion.direccion,
      estilo: localizacion.estilo ?? "",
      latitud: sinUbicar ? null : localizacion.latitud,
      longitud: sinUbicar ? null : localizacion.longitud,
      fotos: fotos.map((url) => ({ url, fase: faseDe(fases, url) })),
      leds: ledsTarjeta(localizacion),
      esZbedepCentro: localizacion.esZbedepCentro,
      esZbe: localizacion.esZbe,
      epoca: epoca ? { etiqueta: epoca.corta, tono: epoca.tono } : null,
      logistica,
      interno: ocultarInterno
        ? null
        : {
            coste: costes ? { tasas: importe(costes.tasas), extra: importe(costes.extra), fianza: importe(costes.fianza) } : null,
            secuencias: secuencias?.frase ?? "",
            cover: cover?.planB?.frase ?? (cover && cover.esPlanBDe.length > 0 ? `Plan B de: ${cover.esPlanBDe.map((v) => v.nombre).join(", ")}` : leerCoverSet(gestion?.coverSet).apta ? "Apta como Cover Set" : ""),
            radar,
            notas: leerNotasMesa(gestion?.notasMesa),
            prioridad: leerPrioridad(gestion?.prioridad),
            valoracion: resumenValoraciones(gestion?.clienteFeedback).ultima,
            avisos: avisosActivos({ gestion, esZbedepCentro: localizacion.esZbedepCentro }).map((aviso) => aviso.etiqueta),
          },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectorId, localizacionesCatalogo, gestionLocal, ocultarInterno, entradasCover, estadosLocales]);

  const idsProyectoJornada = useMemo(
    () =>
      localizacionesCatalogo
        .filter((localizacion) => proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId))
        .map((localizacion) => localizacion.id),
    [localizacionesCatalogo, proyectoActivoId],
  );
  const planActual = rutas[proyectoActivoId] ?? planVacio();
  // «Hoy» (barra del móvil, solo equipo de gestión): abre la jornada del día del proyecto activo; si no hay, la próxima, y lo dice.
  const verHoy = puedeGestionar && !ocultarInterno;
  const abrirHoy = () => {
    const hoy = fechaMadridIso();
    const destino = planActual.jornadas.find((jornada) => jornada.fecha >= hoy);
    setVistaMovil("lista");
    setLocalizacionActivaId(null);
    setJornadaFoco({ id: destino?.id ?? "", clave: Date.now(), bajar: Boolean(destino) });
    fijarVista("jornada");
    if (!destino) setNotificacion(t("No hay ninguna jornada próxima en este proyecto."));
    else if (destino.fecha !== hoy) setNotificacion(`${t("Hoy no hay jornada. Se muestra la próxima")}: ${fechaLargaJornada(destino.fecha, locale)}.`);
  };
  // Pase operativo de la ficha (INTERNO): sin tarifas ni datos de la propiedad. La convocatoria sale de la próxima hoja de jornada
  // del proyecto activo que incluya la localización.
  const datosPaseDe = (localizacion: Localizacion): DatosPase => {
    const gestion = gestionLocal[localizacion.id];
    const hoyIso = fechaMadridIso();
    const conLocalizacion = planActual.jornadas.filter((jornada) => jornada.paradas.some((parada) => parada.id === localizacion.id));
    const proxima = conLocalizacion.find((candidata) => candidata.fecha >= hoyIso);
    // De una jornada pasada solo se aprovecha la logística (acceso, carga, base): nunca su fecha ni su convocatoria.
    const jornada = proxima ?? conLocalizacion[conLocalizacion.length - 1];
    const parada = jornada?.paradas.find((candidata) => candidata.id === localizacion.id);
    const fechaFicha = gestion?.fechaRodaje && gestion.fechaRodaje >= hoyIso ? gestion.fechaRodaje : undefined;
    const sinUbicar = estaSinUbicar(gestion);
    const contacto = gestion?.contacto || localizacion.contactos[0]?.nombre || "";
    const telefono = telefonoPrincipal(gestion ?? {}) || localizacion.contactos[0]?.telefono || "";
    return {
      lugar: {
        nombre: localizacion.nombre,
        direccion: localizacion.direccion,
        distrito: localizacion.distritoBarrio ?? "",
        municipio: localizacion.municipio,
        latitud: sinUbicar ? Number.NaN : localizacion.latitud,
        longitud: sinUbicar ? Number.NaN : localizacion.longitud,
        esZbedepCentro: localizacion.esZbedepCentro,
        aparcamientoSer: localizacion.aparcamientoSer,
        parquePatrimonio: gestion?.parquePatrimonio,
      },
      proyecto: proyectoActivoId === "todos" ? undefined : proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre,
      fecha: proxima?.fecha ?? fechaFicha,
      convocatoria: proxima ? (parada?.convocatoria ?? null) : null,
      galiboM: localizacion.galiboCamionesM,
      potenciaKw: localizacion.potenciaElectricaKw,
      puntos: leerCroquis(gestion?.croquis).puntos,
      cargaDescarga: parada?.cargaDescarga || gestion?.cargaDescarga || "",
      baseProd: parada?.baseProd || gestion?.parkingBase || "",
      acceso: parada?.acceso ?? "",
      contacto: contacto || telefono ? { nombre: contacto, telefono } : undefined,
    };
  };
  // Caché de campo: fotos del proyecto activo guardadas en el dispositivo para seguir si se corta la red (solo equipo de gestión).
  const fotosPorFichaCampo = useMemo(
    () =>
      proyectoActivoId === "todos"
        ? []
        : localizacionesCatalogo
            .filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId) && (estadosLocales[localizacion.id] ?? localizacion.estado) !== "DESCARTADA")
            .map((localizacion) => localizacion.fotos.filter((foto) => !esPlaceholder(foto))),
    [estadosLocales, localizacionesCatalogo, proyectoActivoId],
  );
  const campo = useCampo({
    activo: almacenCargado && puedeGestionarReal && !vistaCliente && !cerrandoSesion,
    alTerminar: setNotificacion,
    enLinea,
    fotosPorFicha: fotosPorFichaCampo,
    jornadas: planActual.jornadas.length,
    proyectoId: proyectoActivoId,
  });
  const describirCampo = (g: NonNullable<typeof campo.algoGuardado>) => {
    const { n, unidad } = tiempoTranscurrido(new Date(), g.guardadoEn);
    const hace = unidad === "ahora" ? t("hace un momento") : `${t("hace")} ${n} ${unidad === "min" ? "min" : unidad === "h" ? "h" : t(n === 1 ? "día" : "días")}`;
    return `${t("Guardado")} ${hace} · ${g.fichas} ${t("fichas")} · ${g.fotos}/${g.fotosTotal} ${t("fotos")} · ${g.jornadas} ${t(g.jornadas === 1 ? "jornada" : "jornadas")}`;
  };
  const textoCampo = campo.guardado
    ? describirCampo(campo.guardado)
    : t(proyectoActivoId === "todos" ? "Elige un proyecto para guardarlo para trabajo sin conexión." : "Aún no guardado en este dispositivo.");
  // Enviar a jornada: producción y administración; nunca en la vista de cliente ni para invitados.
  const puedeEnviarAJornada = puedeGestionar && !ocultarInterno && !vistaCliente;
  const tarjetasCompactas = escritorio && vista !== "galeria";
  // En móvil la tarjeta conserva la foto grande, pero limpia: sus acciones van en «⋯» y las miniaturas son puntos, como en la compacta.
  const accionesEnMenu = tarjetasCompactas || !escritorio;
  const abrirEnvioJornada = (ids: string[]) => {
    if (puedeEnviarAJornada && ids.length > 0) setEnvioJornada(ids);
  };
  const confirmarEnvioJornada = (resultado: ResultadoEnvio) => {
    const jornadaEnviada = resultado.plan.jornadas.find((jornada) => jornada.id === resultado.jornadaId);
    const yaEnJornada = new Set(planActual.jornadas.find((jornada) => jornada.id === resultado.jornadaId)?.paradas.map((parada) => parada.id));
    for (const id of envioJornada ?? []) {
      if (!yaEnJornada.has(id) && jornadaEnviada?.paradas.some((parada) => parada.id === id)) anotarHistorial(id, [entradaDeJornada(resultado.titulo, jornadaEnviada.fecha)]);
    }
    setRutas((actuales) => ({ ...actuales, [proyectoActivoId]: resultado.plan }));
    setEnvioJornada(null);
    setNotificacion(
      `${resultado.anadidas === 1 ? "Localización añadida" : `${resultado.anadidas} localizaciones añadidas`} a «${resultado.titulo}»${resultado.yaEstaban > 0 ? ` (${resultado.yaEstaban} ya estaba${resultado.yaEstaban === 1 ? "" : "n"} en la jornada)` : ""}.`,
    );
    if (resultado.abrir) {
      setJornadaFoco({ id: resultado.jornadaId, clave: Date.now() });
      fijarVista("jornada");
    }
  };
  // Jornadas en las que ya está cada localización (indicador de las tarjetas, solo producción).
  const jornadasPorLocalizacion = useMemo(() => {
    const mapa = new Map<string, Array<{ id: string; fecha: string; titulo: string }>>();
    if (ocultarInterno) return mapa;
    for (const jornada of planActual.jornadas) {
      for (const parada of jornada.paradas) mapa.set(parada.id, [...(mapa.get(parada.id) ?? []), { id: jornada.id, fecha: jornada.fecha, titulo: jornada.titulo }]);
    }
    return mapa;
  }, [planActual, ocultarInterno]);
  const idsProyectosServidor = useMemo(() => proyectosServidor.map((proyecto) => proyecto.id), [proyectosServidor]);
  const avisarPresupuestoLocal = useCallback(() => avisar("No se pudo guardar el presupuesto en el proyecto: queda en este navegador.", "aviso"), [avisar]);
  const presupuestoRemoto = usePresupuestoRemoto({
    activo: almacenCargado && Boolean(usuario) && puedeGestionarReal,
    alFallar: avisarPresupuestoLocal,
    fijarValores: setPresupuestosPrevistos,
    proyectoId: proyectoActivoId,
    proyectosServidor: idsProyectosServidor,
    valores: presupuestosPrevistos,
  });

  // ---------- Cierre de sesión ----------
  /** Lo que se perdería al borrar este navegador porque no está en el servidor. */
  const loSoloAqui = () => {
    const lineas: string[] = [];
    const contar = (etiqueta: string, cuantos: number) => {
      if (cuantos > 0) lineas.push(`${t(etiqueta)}: ${cuantos}`);
    };
    contar("Proyectos creados en este navegador", proyectosLocales.length);
    const pendientes = supabaseConfigurado ? leerPendientes() : null;
    contar("Localizaciones sin sincronizar", registrosSync.filter((registro) => pendientes === null || pendientes.includes(registro.id)).length);
    const firmas = (leerJson(CLAVE_FIRMAS_JORNADAS) ?? {}) as Record<string, unknown>;
    contar(
      "Proyectos con jornadas sin sincronizar",
      Object.entries(rutas).filter(([id, plan]) => plan.jornadas.length > 0 && !(supabaseConfigurado && jornadaSincronizada(id, plan, firmas))).length,
    );
    contar(
      "Asignaciones a proyectos hechas aquí",
      Object.entries(asignacionesLocales).filter(([id, ids]) => {
        const delServidor = localizaciones.find((localizacion) => localizacion.id === id);
        if (!delServidor) return ids.length > 1 || (ids.length === 1 && !idsProyectosServidor.includes(ids[0]));
        const originales = delServidor.asignaciones.map((asignacion) => asignacion.proyectoId);
        return ids.length !== originales.length || ids.some((proyectoId) => !originales.includes(proyectoId));
      }).length,
    );
    contar("Puntos de referencia y épocas de proyecto", Object.keys(referencias).length + Object.keys(epocasProyecto).length);
    if (hayDatosDeProductora()) lineas.push(t("Datos de productora de los documentos (no van en la copia)"));
    return lineas;
  };

  const salir = () => {
    setCerrandoSesion(true);
    setAvisoCierre(null);
    // El trabajo de otra persona que haya en el equipo no lo borra quien solo consulta.
    if (puedeGestionarReal) borrarTodoElTrabajo();
    else limpiarResiduos();
    // Fotos guardadas y marca de caducidad, antes de salir.
    void Promise.allSettled([limpiarPaginasOffline(), borrarCachesSensibles()]).then(() => signOut({ callbackUrl: "/login" }));
  };

  const pedirCierre = () => {
    // Sin el trabajo guardado ya cargado parecería que no hay nada que proteger y se borraría sin avisar.
    if (puedeGestionarReal && !almacenCargado) return;
    if (!navigator.onLine) {
      setNotificacion("Sin conexión: no se puede cerrar la sesión ahora.");
      return;
    }
    const soloAqui = puedeGestionarReal ? loSoloAqui() : [];
    if (soloAqui.length > 0) setAvisoCierre(soloAqui);
    else salir();
  };

  // Al abrir la vista (y al volver a la pestaña) se traen las jornadas preparadas en otros dispositivos.
  useEffect(() => {
    if (vista !== "jornada" || !almacenCargado || !supabaseConfigurado || !usuario) return;
    let vigente = true;
    const traer = () =>
      void fetch(`/api/supabase/jornadas?proyecto=${encodeURIComponent(proyectoActivoId)}`, { cache: "no-store" })
        .then((respuesta) => (respuesta.ok ? (respuesta.json() as Promise<{ plan?: unknown }>) : null))
        .then((cuerpo) => {
          if (!vigente || !cuerpo?.plan) return;
          const remoto = leerPlan(cuerpo.plan);
          setRutas((actual) => {
            const local = actual[proyectoActivoId] ?? planVacio();
            const unido = fusionarPlanes(local, remoto);
            return mismoPlan(local, unido) ? actual : { ...actual, [proyectoActivoId]: unido };
          });
        })
        .catch(() => undefined);
    traer();
    window.addEventListener("focus", traer);
    const cadaMinuto = window.setInterval(traer, 60_000);
    return () => {
      vigente = false;
      window.removeEventListener("focus", traer);
      window.clearInterval(cadaMinuto);
    };
  }, [vista, almacenCargado, proyectoActivoId, usuario]);

  const localizacionActiva = useMemo(
    () => localizacionesCatalogo.find((localizacion) => localizacion.id === localizacionActivaId),
    [localizacionesCatalogo, localizacionActivaId],
  );
  const fichaSinUbicar = estaSinUbicar(localizacionActiva ? gestionLocal[localizacionActiva.id] : undefined);
  // Croquis logístico de la ficha abierta sobre el mapa (INTERNO: nunca para invitados ni en vista de cliente).
  const croquisMapa = useMemo(() => {
    if (ocultarInterno || !localizacionActiva || fichaSinUbicar) return null;
    const puntos = leerCroquis(gestionLocal[localizacionActiva.id]?.croquis).puntos;
    return puntos.length > 0 ? { id: localizacionActiva.id, puntos, editable: puedeGestionar } : null;
  }, [ocultarInterno, localizacionActiva, fichaSinUbicar, gestionLocal, puedeGestionar]);
  const moverPuntoCroquis = (puntoId: string, latitud: number, longitud: number) => {
    if (!localizacionActiva || !puedeGestionar) return;
    actualizarGestion(localizacionActiva.id, { croquis: cambiarPunto(leerCroquis(gestionLocal[localizacionActiva.id]?.croquis), puntoId, { latitud, longitud }) });
  };
  const catastro = useReferenciaCatastral(fichaSinUbicar ? undefined : localizacionActiva?.latitud, fichaSinUbicar ? undefined : localizacionActiva?.longitud);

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

  const rutaMapa = useMemo(
    () => [
      ...ordenRuta.filter((id) => localizacionesSeleccionadas.includes(id)),
      ...localizacionesSeleccionadas.filter((id) => !ordenRuta.includes(id)),
    ],
    [ordenRuta, localizacionesSeleccionadas],
  );

  // Rutas que el Mapa Pro puede medir: la selección actual y cada jornada del proyecto con al menos dos paradas.
  const rutasDelMapa = useMemo(
    () =>
      ocultarInterno
        ? undefined
        : [
            { id: "seleccion", etiqueta: t("Selección"), ids: rutaMapa },
            ...planActual.jornadas
              .filter((jornada) => jornada.paradas.length >= 2)
              .map((jornada) => {
                const porId = new Map(catalogoJornada.map((loc) => [loc.id, loc]));
                const base = jornada.baseId ? porId.get(jornada.baseId) : undefined;
                return {
                  id: jornada.id,
                  etiqueta: jornada.titulo?.trim() || `${t("Jornada")} ${jornada.fecha}`,
                  ids: jornada.paradas.map((parada) => parada.id),
                  // Coordenadas propias de la ruta: no dependen de los filtros del catálogo.
                  puntos: jornada.paradas.flatMap((parada) => {
                    const loc = porId.get(parada.id);
                    return loc && tieneCoordenadas(loc) ? [{ id: loc.id, latitud: loc.latitud, longitud: loc.longitud }] : [];
                  }),
                  base: base && tieneCoordenadas(base) ? { nombre: base.nombre, latitud: base.latitud, longitud: base.longitud } : undefined,
                };
              }),
          ],
    [catalogoJornada, ocultarInterno, planActual, rutaMapa, t],
  );

  const elementosMapa = useMemo(() => {
    const elementos = filtradas
      .filter((localizacion) => !estaSinUbicar(gestionLocal[localizacion.id]) && Number.isFinite(Number(localizacion.latitud)) && Number.isFinite(Number(localizacion.longitud)))
      .map((localizacion) => ({
      id: localizacion.id,
      nombre: localizacion.nombre,
      latitud: Number(localizacion.latitud),
      longitud: Number(localizacion.longitud),
      esZbedepCentro: localizacion.esZbedepCentro,
      esZbe: localizacion.esZbe,
      distritoBarrio: localizacion.distritoBarrio,
      tipoEspacio: localizacion.tipoEspacio,
      fotoPortada: localizacion.fotos.find((foto) => !esPlaceholder(foto)) ?? null,
      potenciaKw: localizacion.potenciaElectricaKw,
      luz: localizacion.orientacionLuz,
      baseProduccion: localizacion.espacioBaseProd,
      estadoProyecto: ocultarInterno
        ? null
        : (proyectoActivoId === "todos"
            ? localizacion.asignaciones[0]
            : localizacion.asignaciones.find((asignacion) => asignacion.proyectoId === proyectoActivoId)
          )?.estadoScouting ?? null,
    }));

    if (posicionGps && Number.isFinite(posicionGps.lat) && Number.isFinite(posicionGps.lng)) {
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
        potenciaKw: null,
        luz: null,
        baseProduccion: false,
        estadoProyecto: "CONFIRMADA",
      });
    }

    return elementos;
  }, [filtradas, gestionLocal, ocultarInterno, posicionGps, proyectoActivoId]);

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

  const mostrarDossier = (base: Localizacion[], delProyecto: Localizacion[], alcance: AlcanceDossier) => {
    if (base.length === 0 && delProyecto.length === 0) {
      setNotificacion("No hay localizaciones para el dossier: ajusta los filtros o marca alguna en el listado.");
      return;
    }
    const conEstado = (lista: Localizacion[]) => lista.map((localizacion) => ({ ...localizacion, estado: estadoActual(localizacion) }));
    setMenuBackup(false);
    setModalCalculadora(false);
    setAlcanceDossier(alcance);
    setDossierDelProyecto(conEstado(delProyecto));
    setDossierLocalizaciones(conEstado(base));
  };

  /** Barra de herramientas y cabecera: lo visible según proyecto y filtros. */
  const abrirDossier = (alcance: AlcanceDossier = "visibles") => {
    const delProyecto =
      proyectoActivoId === "todos"
        ? []
        : localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId));
    mostrarDossier(filtradas, delProyecto, alcance);
  };

  /** Ficha, Mesa de Luz y barra de selección: exactamente las localizaciones indicadas. */
  const abrirDossierDe = (ids: string[]) => {
    const porId = new Map(localizacionesCatalogo.map((localizacion) => [localizacion.id, localizacion]));
    mostrarDossier(
      ids.map((id) => porId.get(id)).filter((localizacion): localizacion is Localizacion => Boolean(localizacion)),
      [],
      "seleccion",
    );
  };

  const exportarDossierPdf = () => {
    // Una foto o una tesela del mapa de situación que no responde no debe bloquear la exportación.
    // Antes de imprimir, el código del dossier ha de estar cargado y pintado.
    void Promise.allSettled([import("./DossierEditorial"), import("./DossierLujo")])
      .then(() => new Promise((resolver) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolver))))
      .then(() =>
        Promise.race([
          Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".locamad-dossier-print img, .dsr-raiz img")).map((imagen) => imagen.decode().catch(() => undefined))),
          new Promise((resolver) => window.setTimeout(resolver, 8000)),
        ]),
      )
      .then(() => {
      const tituloPrevio = document.title;
      const nombre = tituloDossier.trim() || proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre || dossierVisibles?.[0]?.nombre || "Localizaciones";
      document.title = `Dossier - ${nombre} - ${fechaMadridIso()}`;
      window.addEventListener("afterprint", () => (document.title = tituloPrevio), { once: true });
      window.print();
    });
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
  // Los modales con su propio manejador (ruta, dossier, presupuesto, formularios) se cierran solos.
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
        modalPanelProyecto ||
        modalEjecutivo ||
        importandoListado ||
        lookbookAbierto ||
        capturaRapida ||
        modalNuevaLocalizacion ||
        modalNuevoProyecto ||
        paletaAbierta ||
        radarAbierto ||
        gestionProyectos ||
        Boolean(proyectoEditando) ||
        Boolean(proyectoDuplicando) ||
        Boolean(proyectoPorEliminar) ||
        Boolean(localizacionPorEliminar) ||
        Boolean(generadorDocs) ||
        Boolean(invitacionAbierta) ||
        Boolean(documentoActivo) ||
        Boolean(paseDeId) ||
        Boolean(dossierLocalizaciones) ||
        Boolean(localizacionEditando);
      if (!hayModalEncima && localizacionActiva) setLocalizacionActivaId(null);
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [
    capturaRapida,
    documentoActivo,
    paseDeId,
    dossierLocalizaciones,
    generadorDocs,
    gestionProyectos,
    proyectoEditando,
    proyectoDuplicando,
    proyectoPorEliminar,
    localizacionPorEliminar,
    invitacionAbierta,
    localizacionActiva,
    localizacionEditando,
    menuBackup,
    modalCalculadora,
    modalNuevaLocalizacion,
    modalNuevoProyecto,
    modalPanelProyecto,
    modalEjecutivo,
    importandoListado,
    lookbookAbierto,
    modalRuta,
    paletaAbierta,
    radarAbierto,
  ]);

  // ⌘K / Ctrl+K: abre o cierra la paleta de comandos (búsqueda instantánea y acciones rápidas).
  useEffect(() => {
    const alPulsar = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setMenuBackup(false);
      setPaletaAbierta((abierta) => !abierta);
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

  /** Alta de una localización: en la base de datos y, si no es posible, solo en este navegador. */
  const darDeAlta = async (
    datos: ResultadoFormularioLocalizacion["datos"],
    gestion: Partial<GestionLocalizacion>,
    estado: string,
    proyectoId: string | null,
    notas: string,
  ) => {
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
        // En la calle, una red lenta no debe dejar el alta esperando indefinidamente.
        signal: AbortSignal.timeout(25000),
      });
      const cuerpo = (await respuesta.json()) as { localizacion?: Localizacion };
      if (respuesta.ok && cuerpo.localizacion) creada = cuerpo.localizacion;
    } catch {
      creada = null;
    }

    const enServidor = creada !== null;
    const id = creada?.id ?? idEnEspacio(`local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, espacioPropio);
    const proyectoLocal = Boolean(proyectoId?.startsWith("local-proj"));
    // La fila que va a Supabase lleva el proyecto desde el primer envío (project_id no se reenvía después).
    const asignacion = proyectoId && !proyectoLocal ? asignacionLocal(id, proyectoId) : null;
    const localizacion: Localizacion = creada ? { ...creada, asignaciones: asignacion ? [asignacion] : creada.asignaciones } : {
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
      esZbe: datos.esZbedepCentro,
      aparcamientoSer: "LIBRE",
      orientacionLuz: datos.orientacionLuz ?? null,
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

    let sinAsignar = false;
    if (proyectoId && proyectoLocal) {
      setAsignacionesLocales((anteriores) => ({ ...anteriores, [id]: [proyectoId] }));
    } else if (enServidor && proyectoId) {
      sinAsignar = !(await asignarProyectoEnServidor(id, proyectoId).catch(() => false));
    }
    return { id, enServidor, sinAsignar };
  };

  const importarFilas = async (filas: FilaLista[], progreso: (hechas: number) => void) => {
    if (!puedeGestionar || proyectoActivoId === "todos") return;
    let enServidor = 0;
    let sinAsignar = 0;
    for (const [indice, fila] of filas.entries()) {
      const tipoEspacio = fila.categoria.trim() || "Localización";
      const alta = await darDeAlta(
        {
          nombre: fila.nombre.trim(),
          tipoEspacio,
          estilo: null,
          direccion: fila.direccion.trim() || (fila.latitud !== null && fila.longitud !== null ? `${fila.latitud}, ${fila.longitud}` : ""),
          municipio: fila.municipio.trim() || "Madrid",
          distritoBarrio: fila.distrito.trim() || null,
          ...coordenadasOPorDefecto(fila.latitud, fila.longitud),
          potenciaElectricaKw: fila.potenciaKw,
          galiboCamionesM: fila.galiboM,
          espacioBaseProd: false,
          tomaAgua: false,
          esZbedepCentro: fila.latitud !== null && fila.longitud !== null && detectarZbedep({ latitud: fila.latitud, longitud: fila.longitud, direccion: fila.direccion, distritoBarrio: fila.distrito, municipio: fila.municipio }),
          fotos: [placeholderCategoria(tipoEspacio)],
        },
        {
          ubicacionPendiente: fila.latitud === null || fila.longitud === null,
          ...(fila.contacto ? { contacto: fila.contacto } : {}),
          ...(fila.telefono ? { telefono: fila.telefono } : {}),
          ...(fila.email ? { email: fila.email } : {}),
          ...(fila.tarifaRodaje ? { tarifaRodaje: fila.tarifaRodaje } : {}),
          ...(fila.tarifaMontaje ? { tarifaMontaje: fila.tarifaMontaje } : {}),
          estimado: true,
        },
        fila.estado,
        proyectoActivoId,
        fila.notas,
      );
      if (alta.enServidor) enServidor += 1;
      if (alta.sinAsignar) sinAsignar += 1;
      progreso(indice + 1);
    }
    const soloLocales = filas.length - enServidor;
    setNotificacion(
      `${filas.length} ${filas.length === 1 ? "localización importada" : "localizaciones importadas"}.${soloLocales > 0 ? ` ${soloLocales} solo en este navegador (sin respuesta del servidor).` : ""}${sinAsignar > 0 ? ` ${sinAsignar} sin asignar al proyecto.` : ""}`,
    );
    if (enServidor > 0) router.refresh();
  };

  const guardarFormulario = async (resultado: ResultadoFormularioLocalizacion, opciones?: { rapido?: boolean }) => {
    if (guardandoFormulario) return;
    setGuardandoFormulario(true);
    try {
      const { datos, gestion, estado, proyectoId, notasJefatura: notas } = resultado;

      if (localizacionEditando) {
        const id = localizacionEditando.id;
        const esLocal = id.startsWith("local-");
        const contexto = contextoHistorial();
        const entradasFicha: NuevaEntrada[] = [
          ...(estado !== estadoActual(localizacionEditando) ? [entradaDeEstado(estadoActual(localizacionEditando), estado, (valor) => estadoLabel[valor] ?? valor)] : []),
          ...entradasDeGaleria(localizacionEditando.fotos.filter((foto) => !esPlaceholder(foto)), datos.fotos.filter((foto) => !esPlaceholder(foto))),
        ];
        setEdicionesLocales((actuales) => ({ ...actuales, [id]: datos }));
        setGestionLocal((actuales) => {
          const siguiente = { ...actuales[id], ...cambiosConHistorial(actuales[id], gestion, contexto) };
          return { ...actuales, [id]: gestionConEntradas(siguiente, entradasFicha, contexto) };
        });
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

      const sinUbicarAlta = gestion.ubicacionPendiente === true;
      const duplicadosAlta = buscarDuplicados(
        { nombre: datos.nombre, direccion: datos.direccion, latitud: sinUbicarAlta ? Number.NaN : datos.latitud, longitud: sinUbicarAlta ? Number.NaN : datos.longitud },
        localizacionesUbicadas,
      );
      if (
        duplicadosAlta.length > 0 &&
        !window.confirm(`Posible duplicado en tu catálogo:\n${resumenDuplicados(duplicadosAlta)}\n\n¿Crear la localización de todos modos?`)
      ) {
        return;
      }

      const { id, enServidor, sinAsignar } = await darDeAlta(datos, gestion, estado, proyectoId, notas);
      let aviso = enServidor
        ? "Localización creada y guardada en el catálogo."
        : "Localización guardada solo en este navegador (no se pudo guardar en el servidor).";
      if (sinAsignar) aviso = "Localización creada, pero no se pudo asignar el proyecto.";

      if (opciones?.rapido) {
        // Captura en calle: se cierra el formulario exprés y se avisa, sin abrir la ficha ni cambiar filtros.
        setCapturaRapida(false);
        setNotificacion(supabaseConfigurado ? `${aviso} Sincronizando con Supabase…` : aviso);
        if (enServidor) router.refresh();
        return;
      }

      setModalNuevaLocalizacion(false);
      setBusqueda("");
      setSoloZbedep(false);
      setLogSinZbedep(false);
      setSoloBase(false);
      setFiltroPermisos([]);
      setFiltroEpoca([]);
      setFiltrosRapidos([]);
      setFiltroPrioridad([]);
      setGaliboMinimo("");
      setFiltroVerificacion([]);
      setFiltroDepartamentos([]);
      setPotenciaMinima("");
      setLocalizacionActivaId(id);
      setNotificacion(aviso);
      if (enServidor) router.refresh();
    } finally {
      setGuardandoFormulario(false);
    }
  };

  /** Sub-set: otro decorado en el mismo emplazamiento. Hereda ubicación y logística base, y arranca sin fotos, contactos, tarifas ni notas. */
  const duplicarComoSubset = async (origen: Localizacion) => {
    if (!puedeGestionar || ocultarInterno || guardandoFormulario) return;
    const nombre = window.prompt(t("Nombre del sub-set"), `${origen.nombre} · ${t("Sub-set")}`);
    if (nombre === null) return;
    const { datos, gestion } = construirSubset(origen, gestionLocal[origen.id], nombre, placeholderCategoria(origen.tipoEspacio));
    const proyectoId = proyectoActivoId === "todos" ? (origen.asignaciones[0]?.proyectoId ?? null) : proyectoActivoId;
    setGuardandoFormulario(true);
    try {
      const alta = await darDeAlta(datos, gestion, "PROPUESTA", proyectoId, "");
      setLocalizacionActivaId(alta.id);
      setNotificacion(alta.enServidor ? "Sub-set creado en el mismo emplazamiento." : "Sub-set guardado solo en este navegador (no se pudo guardar en el servidor).");
      if (alta.enServidor) router.refresh();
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
      // Los metros de reserva marcados en el croquis logístico mandan sobre la estimación por vehículos.
      metrosReserva: resumenCroquis(gestionLocal[localizacion.id]?.croquis).metrosReserva || (localizacion.metrosLineales ?? (desglose ? calcularMetrosLineales(desglose) : 0)),
      jornadasAsignadas: asignacion?.diasRodajeEstimados ?? null,
    };
  };

  // Tarifas del proyecto activo (solo roles de gestión).
  const compromisoActual =
    puedeGestionarReal && !vistaCliente && proyectoActivoId !== "todos"
      ? resumenCompromiso(
          localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId)).map(entradaPresupuesto),
          gestionLocal,
        )
      : null;

  /** Presupuesto objetivo del proyecto activo (el mismo «previsto» del panel de Permisos y Presupuesto). */
  const fijarPresupuesto = (valor: number | null) => presupuestoRemoto.fijar(proyectoActivoId, valor);

  // Muestra en el Mapa Pro la ruta de una jornada (con la base de producción si la tiene).
  const verJornadaEnMapa = (jornadaId: string) => {
    setRutaSolicitada((actual) => ({ id: jornadaId, n: (actual?.n ?? 0) + 1 }));
    setLocalizacionActivaId(null);
    setVistaMovil("mapa");
    fijarVista("mapa");
  };

  const elegirVista = (elegida: Parameters<typeof fijarVista>[0] | "lookbook") => {
    if (elegida !== "lookbook") return fijarVista(elegida);
    if (diapositivas().length === 0) {
      setNotificacion("No hay localizaciones para presentar con los filtros actuales.");
      return;
    }
    setLocalizacionActivaId(null);
    setLookbookAbierto(true);
  };

  /**
   * Diapositivas del Lookbook: lo que muestra el listado, pasado por la misma lista blanca que la vista de cliente,
   * porque se proyecta delante de otras personas. Lo único interno que se añade es el estado del permiso.
   */
  const diapositivas = (): Diapositiva[] =>
    filtradas.flatMap((localizacion) => {
      const gestion = gestionLocal[localizacion.id];
      const estado = estadoActual(localizacion);
      const [ficha] = construirPresentacion([{ ...localizacion, estado }], [localizacionAFila(localizacion, gestion, estado, undefined)], proyectoActivoId);
      if (!ficha) return [];
      return [ocultarInterno ? ficha : { ...ficha, permiso: PERMISO_ESTADOS.find(([id]) => id === gestion?.permisoEstado)?.[1] ?? "Sin registrar" }];
    });

  /** Pase de reunión: lo que muestra el listado, por la lista blanca de cliente y la de la sala (sin permisos ni tarifas). */
  const diapositivasSala = (): DiapositivaSala[] =>
    filtradas.flatMap((localizacion) => {
      const gestion = gestionLocal[localizacion.id];
      const estado = estadoActual(localizacion);
      return construirPresentacion([{ ...localizacion, estado }], [localizacionAFila(localizacion, gestion, estado, undefined)], proyectoActivoId).map((ficha) =>
        diapositivaSala(ficha, estado, gestion?.clienteFeedback, proyectoActivoId),
      );
    });
  const abrirSala = (inicioId = "") => {
    if (diapositivasSala().length === 0) {
      setNotificacion("No hay localizaciones para presentar con los filtros actuales.");
      return;
    }
    setLocalizacionActivaId(null);
    setLookbookAbierto(false);
    setSalaDesde(inicioId);
  };

  /** Fichas publicables de un conjunto de localizaciones (la misma lista blanca que la vista de cliente), en su orden. */
  const presentacionDe = (lista: readonly Localizacion[] | null) =>
    (lista ?? []).flatMap((localizacion) => {
      const estado = estadoActual(localizacion);
      return construirPresentacion([{ ...localizacion, estado }], [localizacionAFila(localizacion, gestionLocal[localizacion.id], estado, undefined)], proyectoActivoId);
    });

  // Dónde va la valoración propia de una localización: al proyecto activo o, sin él, al primero que la tiene asignada.
  const canalValoracion = (id: string): CanalValoracion => {
    const asignadas = localizacionesCatalogo.find((localizacion) => localizacion.id === id)?.asignaciones ?? [];
    const proyecto = (asignadas.find((a) => a.proyectoId === proyectoActivoId) ?? asignadas[0])?.proyectoId;
    // Un proyecto que solo existe en este navegador no tiene a dónde enviar.
    return proyecto ? { proyecto, envio: supabaseConfigurado && haySesion && !proyectosLocales.some((p) => p.id === proyecto) } : { proyecto: "local", envio: false };
  };

  const cambiarEstado = async (localizacion: Localizacion, nuevoEstado: string) => {
    const anterior = estadoActual(localizacion);
    setMenuEstadoId(null);
    if (nuevoEstado === anterior) return;
    setEstadosLocales((actuales) => ({ ...actuales, [localizacion.id]: nuevoEstado }));
    anotarHistorial(localizacion.id, [entradaDeEstado(anterior, nuevoEstado, (estado) => estadoLabel[estado] ?? estado)]);
    // Las localizaciones que solo existen en este navegador o en Supabase (altas sin conexión o de otro
    // dispositivo) no están en la base de datos principal: su estado se guarda en local y se sincroniza.
    const soloLocalOSupabase =
      localizacion.id.startsWith("local-") ||
      (supabaseConfigurado && !localizaciones.some((item) => item.id === localizacion.id));
    if (soloLocalOSupabase) return;
    try {
      const resultado = await actualizarEstadoLocalizacion(localizacion.id, nuevoEstado);
      if (resultado.status === "error") {
        setEstadosLocales((actuales) => ({ ...actuales, [localizacion.id]: anterior }));
        setNotificacion(resultado.message);
      }
    } catch {
      setNotificacion("Sin conexión: el estado queda en este dispositivo y se sincronizará con Supabase.");
    }
  };

  // Comparador: lo elegido en la propia vista; si no, las marcadas; y sin marcadas, las 2 primeras del listado.
  const claveSeleccion = localizacionesSeleccionadas.join(",");
  const columnasComparador = (() => {
    const porId = new Map(localizacionesCatalogo.map((localizacion) => [localizacion.id, localizacion]));
    const buscar = (ids: string[]) => ids.map((id) => porId.get(id)).filter((localizacion): localizacion is Localizacion => Boolean(localizacion));
    const marcadas = buscar(localizacionesSeleccionadas);
    const origen =
      comparacion?.seleccion === claveSeleccion ? buscar(comparacion.ids) : marcadas.length > 0 ? marcadas : filtradas.slice(0, 2);
    return origen.slice(0, MAX_COMPARADAS).map((localizacion) => ({ ...localizacion, estado: estadoActual(localizacion) }));
  })();

  const abrirComparador = () => {
    setComparacion(null);
    setLocalizacionActivaId(null);
    setVistaMovil("lista");
    fijarVista("comparador");
  };

  const datosComparador = (localizacion: Localizacion) => {
    const sinUbicar = estaSinUbicar(gestionLocal[localizacion.id]);
    // Coste y fianza son internos: quien solo consulta (o la vista de cliente) no los recibe.
    const filaCoste = ocultarInterno ? null : calcularFila(entradaPresupuesto(localizacion), gestionLocal[localizacion.id]);
    const punto = sinUbicar ? null : (referencias[proyectoActivoId] ?? referencias.todos ?? baseMasCercana(localizacion, localizacionesUbicadas));
    return {
      orientacion: orientacionDe(localizacion),
      distancia: punto ? { ...trasladoUrbano(punto, localizacion), origen: punto.nombre } : null,
      kmBaseCercana: basesCercanas.get(localizacion.id)?.km ?? null,
      diasTramite: calcularTramitacionMunicipal(localizacion).antelacionDias,
      coste: filaCoste
        ? desgloseCoste({ tarifaRodaje: filaCoste.tarifaRodaje, tarifaMontaje: filaCoste.tarifaMontaje, jornadasRodaje: filaCoste.jornadasRodaje, jornadasMontaje: filaCoste.jornadasMontaje, costes: gestionLocal[localizacion.id]?.costes })
        : null,
      notasProduccion: [
        ...new Set(
          [
            notasJefatura[localizacion.id],
            ...localizacion.asignaciones
              .filter((asignacion) => proyectoActivoId === "todos" || asignacion.proyectoId === proyectoActivoId)
              .map((asignacion) => asignacion.notasProduccion),
          ]
            .map((nota) => nota?.trim())
            .filter((nota): nota is string => Boolean(nota)),
        ),
      ],
    };
  };

  // Enlace de la presentación del proyecto activo. Con filtros puestos, se limita a lo que queda a la vista.
  const copiarEnlaceCliente = async () => {
    if (proyectoActivoId === "todos") return;
    const presentable = (localizacion: Localizacion) => estadoActual(localizacion) !== "DESCARTADA";
    const delProyecto = localizacionesCatalogo
      .filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId))
      .filter(presentable);
    const aLaVista = ambitoBusqueda === "internet" ? delProyecto : filtradas.filter(presentable);
    const recortado = aLaVista.length < delProyecto.length;
    if (recortado && aLaVista.length === 0) {
      setNotificacion(t("No hay localizaciones con los filtros actuales: no se ha copiado el enlace."));
      return;
    }
    // Un enlace con demasiados identificadores deja de ser manejable.
    const conFiltro = recortado && aLaVista.length <= MAX_EN_ENLACE;
    const enlace = enlaceRevision(window.location.origin, proyectoActivoId, firmaCliente) + (conFiltro ? `&loc=${aLaVista.map((localizacion) => localizacion.id).join(".")}` : "");
    try {
      await navigator.clipboard.writeText(enlace);
    } catch {
      // Sin permiso de portapapeles: se muestra para copiarlo a mano.
      window.prompt(t("Copia el enlace de presentación:"), enlace);
      return;
    }
    const detalle = conFiltro
      ? ` · ${aLaVista.length} ${t(aLaVista.length === 1 ? "localización filtrada" : "localizaciones filtradas")}`
      : recortado
        ? ` · ${t("completo: hay demasiadas localizaciones filtradas")}`
        : "";
    const sinFirma = firmaCliente ? "" : ` · ${t("sin firma: quien lo abra no podrá enviar valoraciones")}`;
    avisar(`${t("Enlace de presentación copiado")}${detalle}${sinFirma}`, "exito");
  };

  const marcarDesdeComparador = (localizacion: Localizacion, estado: "APROBADA" | "DESCARTADA") => {
    void cambiarEstado(localizacion, estado);
    setNotificacion(
      estado === "APROBADA" ? `«${localizacion.nombre}» marcada como ganadora / aprobada.` : `«${localizacion.nombre}» descartada.`,
    );
  };

  // Cambia el territorio del catálogo y alinea con él la zona de la búsqueda en internet (Madrid conserva sus distritos y municipios).
  const aplicarTerritorio = (valor: FiltroTerritorio) => {
    setFiltroTerritorio(valor);
    setLocalizacionActivaId(null);
    setZonaId(valor.comunidad && valor.comunidad !== "madrid" ? (valor.unidad ? `unidad:${valor.unidad}` : `comunidad:${valor.comunidad}`) : ZONA_CAM.id);
  };

  const limpiarFiltros = () => {
    setFiltroProduccionActivo(null);
    setSoloZbedep(false);
    setSoloBase(false);
    setFiltroPermisos([]);
    setFiltroEpoca([]);
      setFiltrosRapidos([]);
      setFiltroPrioridad([]);
    setFiltroLuz("");
    setPotenciaMinima("");
    setLogSinZbedep(false);
    setGaliboMinimo("");
    setFiltroVerificacion([]);
    setFiltroDepartamentos([]);
    setLogConAgua(false);
    setFiltroTerritorio(SIN_FILTRO_TERRITORIO);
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
      etiqueta: resolverZona(zonaId).nombre,
      quitar: () => setZonaId(ZONA_CAM.id),
    });
  }
  if (filtroTerritorio.comunidad || filtroTerritorio.unidad) {
    const unidadFiltro = filtroTerritorio.unidad ? unidadPorId(filtroTerritorio.unidad) : null;
    const comunidadFiltro = comunidadPorId(filtroTerritorio.comunidad || unidadFiltro?.comunidad || "");
    chipsActivos.push({
      id: "territorio",
      etiqueta: unidadFiltro ? `${t(ETIQUETA_UNIDAD[unidadFiltro.comunidad])}: ${unidadFiltro.nombre}` : `${t("Comunidad")}: ${t(comunidadFiltro?.nombre ?? "")}`,
      quitar: () => aplicarTerritorio(SIN_FILTRO_TERRITORIO),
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
  if (filtroLuz) chipsActivos.push({ id: "luz", etiqueta: filtroLuz === "tarde" ? t("Luz de tarde (O/S)") : t("Luz de mañana (E)"), quitar: () => { setFiltroLuz(""); setLocalizacionActivaId(null); } });
  if (!ocultarInterno)
    for (const permiso of filtroPermisos) {
      chipsActivos.push({ id: `permiso-${permiso}`, etiqueta: t(PERMISO_FILTROS.find((p) => p.id === permiso)?.etiqueta ?? permiso), quitar: () => setFiltroPermisos((actuales) => actuales.filter((p) => p !== permiso)) });
    }
  if (!ocultarInterno)
    for (const epoca of filtroEpoca) {
      chipsActivos.push({ id: `epoca-${epoca}`, etiqueta: `${t("Época")}: ${t(FILTROS_EPOCA.find((f) => f.id === epoca)?.etiqueta ?? epoca)}`, quitar: () => setFiltroEpoca((actuales) => actuales.filter((f) => f !== epoca)) });
    }
  if (!ocultarInterno) {
    for (const rapido of filtrosRapidos) {
      chipsActivos.push({ id: `rapido-${rapido}`, etiqueta: t(FILTROS_RAPIDOS.find((f) => f.id === rapido)?.etiqueta ?? rapido), quitar: () => { setFiltrosRapidos((actuales) => actuales.filter((f) => f !== rapido)); setLocalizacionActivaId(null); } });
    }
    for (const prioridad of filtroPrioridad) {
      chipsActivos.push({ id: `prioridad-${prioridad}`, etiqueta: `${t("Prioridad")}: ${t(PRIORIDADES.find((q) => q.id === prioridad)?.etiqueta ?? prioridad)}`, quitar: () => { setFiltroPrioridad((actuales) => actuales.filter((q) => q !== prioridad)); setLocalizacionActivaId(null); } });
    }
  }
  for (const nivel of filtroVerificacion) {
    chipsActivos.push({ id: `verif-${nivel}`, etiqueta: `${t("Verificación")}: ${t(NIVELES_VERIFICACION.find((n) => n.id === nivel)?.corta ?? nivel)}`, quitar: () => setFiltroVerificacion((actuales) => actuales.filter((n) => n !== nivel)) });
  }
  for (const departamento of filtroDepartamentos) {
    chipsActivos.push({ id: `depto-${departamento}`, etiqueta: `${t("Departamento")}: ${t(departamento)}`, quitar: () => setFiltroDepartamentos((actuales) => actuales.filter((d) => d !== departamento)) });
  }
  if (soloBase) chipsActivos.push({ id: "base", etiqueta: t("Base prod."), quitar: () => { setSoloBase(false); setLocalizacionActivaId(null); } });
  if (logSinZbedep) chipsActivos.push({ id: "sinzbedep", etiqueta: t("Sin ZBEDEP Centro"), quitar: () => { setLogSinZbedep(false); setLocalizacionActivaId(null); } });
  if (criteriosProduccion.galiboMin !== null) chipsActivos.push({ id: "galibo", etiqueta: galiboMinimo.trim() === "4" ? t("Gálibo ≥ 4 m (Camiones)") : `${t("Gálibo")} ≥ ${criteriosProduccion.galiboMin} m`, quitar: () => { setGaliboMinimo(""); setLocalizacionActivaId(null); } });
  if (logConAgua) chipsActivos.push({ id: "agua", etiqueta: t("Con toma de agua"), quitar: () => { setLogConAgua(false); setLocalizacionActivaId(null); } });
  if (potenciaMinima !== "") chipsActivos.push({ id: "potencia", etiqueta: `≥ ${potenciaMinima} kW`, quitar: () => { setPotenciaMinima(""); setLocalizacionActivaId(null); } });

  // Ctrl K: lleva los filtros escritos (permiso:pendiente galibo:4 kw:30 base:si zbedep:si verif:visitado) a los filtros del catálogo.
  const aplicarCriteriosPaleta = (criterios: CriteriosProduccion, texto: string) => {
    if (criterios.permisos.length > 0 && !ocultarInterno) setFiltroPermisos(criterios.permisos);
    if (criterios.galiboMin !== null) setGaliboMinimo(String(criterios.galiboMin));
    if (criterios.potenciaMin !== null) setPotenciaMinima(String(criterios.potenciaMin));
    if (criterios.base) setSoloBase(true);
    if (criterios.zbedep === "con") {
      setSoloZbedep(true);
      setLogSinZbedep(false);
    }
    if (criterios.zbedep === "sin") {
      setLogSinZbedep(true);
      setSoloZbedep(false);
    }
    if (criterios.verificacion.length > 0) setFiltroVerificacion(criterios.verificacion);
    if (criterios.departamentos.length > 0) setFiltroDepartamentos(criterios.departamentos);
    setBusqueda(texto.trim());
    setAmbitoBusqueda((ambito) => (ambito === "internet" ? "todo" : ambito));
    setLocalizacionActivaId(null);
    setLocalizacionEnfocadaId(null);
  };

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
    { id: "galibo", etiqueta: "Gálibo ≥ 4 m (Camiones)", activo: galiboMinimo.trim() === "4", alternar: () => setGaliboMinimo((v) => (v.trim() === "4" ? "" : "4")) },
    { id: "agua", etiqueta: "Con toma de agua", activo: logConAgua, alternar: () => setLogConAgua((v) => !v) },
  ];


  const chipFiltro = (activo: boolean) =>
    `flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors ${
      activo
        ? "border-[#14362B] bg-[#14362B] text-white"
        : "border-[#D6D3D1]/70 bg-white text-[#4A4842] hover:border-[#14362B]/40"
    }`;

  // Catálogo del proyecto activo (todas, sin importar los filtros) o, si hay marcadas, solo esas.
  const delCatalogo = () =>
    localizacionesCatalogo.filter((localizacion) => proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId));
  const tablaCsv = (origen: Localizacion[]) =>
    tablaDeLocalizaciones(
      origen.map((localizacion) => {
        const posicion = localizacionesSeleccionadas.indexOf(localizacion.id);
        return {
          localizacion,
          gestion: gestionLocal[localizacion.id] ?? {},
          estado: estadoActual(localizacion),
          proyectos: localizacion.asignaciones.map((asignacion) => proyectos.find((p) => p.id === asignacion.proyectoId)?.nombre ?? asignacion.proyecto.nombre),
          nota: notasJefatura[localizacion.id] ?? "",
          notasProduccion: localizacion.asignaciones
            .filter((asignacion) => proyectoActivoId === "todos" || asignacion.proyectoId === proyectoActivoId)
            .map((asignacion) => asignacion.notasProduccion)
            .filter(Boolean)
            .join(" · "),
          ordenDossier: posicion >= 0 ? posicion + 1 : null,
          base: localizacion.espacioBaseProd ? null : (basesCercanas.get(localizacion.id) ?? null),
          plazoDias: calcularTramitacionMunicipal(localizacion).antelacionDias,
          jornadasAsignadas: entradaPresupuesto(localizacion).jornadasAsignadas,
        };
      }),
    );

  // Pack completo de producción (.zip): Dossier PDF limpio + ficha resumen CSV + imágenes por set. Solo roles de gestión.
  const [generandoPack, setGenerandoPack] = useState(false);
  const descargarPack = async () => {
    if (!puedeGestionarReal || ocultarInterno || vistaCliente || generandoPack) return;
    if (proyectoActivoId === "todos") {
      setNotificacion("Elige primero un proyecto para descargar su pack de producción.");
      return;
    }
    const proyecto = proyectos.find((candidato) => candidato.id === proyectoActivoId);
    const origen = delCatalogo();
    if (origen.length === 0) {
      setNotificacion("No hay localizaciones en el proyecto activo.");
      return;
    }
    setGenerandoPack(true);
    try {
      // El Dossier y las imágenes salen de la lista blanca de cliente; el CSV es la ficha interna de producción.
      const { descargarBytes, generarPackProduccion } = await import("./packProduccion");
      const resultado = await generarPackProduccion({
        proyecto: proyecto?.nombre ?? "Proyecto",
        cliente: proyecto?.productora ?? "",
        fecha: fechaMadridIso(),
        localizaciones: presentacionDe(origen),
        csv: generarCsv(tablaCsv(origen)),
        alProgreso: setNotificacion,
      });
      descargarBytes(resultado.nombre, resultado.bytes, "application/zip");
      setNotificacion(resultado.omitidas.length > 0 ? `Pack descargado. ${resultado.omitidas.length} imágenes no se pudieron incluir (consta en el LEEME).` : "Pack de producción descargado.");
    } catch {
      setNotificacion("No se pudo generar el pack. Inténtalo de nuevo.");
    } finally {
      setGenerandoPack(false);
    }
  };

  const descargarCsv = () => {
    if (!puedeGestionarReal) return;
    const porId = new Map(localizacionesCatalogo.map((localizacion) => [localizacion.id, localizacion]));
    const seleccionadas = localizacionesSeleccionadas
      .map((id) => porId.get(id))
      .filter((localizacion): localizacion is Localizacion => Boolean(localizacion));
    const origen = seleccionadas.length > 0 ? seleccionadas : delCatalogo();
    if (origen.length === 0) {
      setNotificacion("No hay localizaciones para exportar.");
      return;
    }
    const tabla = tablaCsv(origen);
    const proyecto = proyectos.find((candidato) => candidato.id === proyectoActivoId);
    descargarArchivo(`localizaciones-${nombreDeArchivo(proyecto?.nombre ?? "catalogo") || "catalogo"}-${fechaMadridIso()}.csv`, generarCsv(tabla), "text/csv;charset=utf-8");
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

  const verSolEnMapa = (cono: ConoSolar) => {
    setConoSolar(cono);
    setLocalizacionActivaId(null);
    setVistaMovil("mapa");
    if (vista !== "dividida" && vista !== "mapa") fijarVista("dividida");
    enfocarLocalizacion(cono.id);
  };

  const pestanaFichaActual: PestanaFicha = bloqueValido(
    localizacionActiva && pestanaFicha.id === localizacionActiva.id ? pestanaFicha.pestana : "visual",
    ocultarInterno,
  );

  // Fotos de la galería: se guardan en el mismo array de fotos de la ficha (localStorage + Supabase si es https).
  const fotosRealesDe = (id: string) =>
    (localizacionesCatalogo.find((item) => item.id === id)?.fotos ?? []).filter((foto) => !esPlaceholder(foto));
  const piesDe = (id: string): PiesFoto => gestionLocal[id]?.piesFoto ?? {};
  // Etiquetas de toma: el equipo de gestión ve todas; quien solo consulta, únicamente las públicas.
  const etiquetasDeFicha = (id: string): EtiquetasFoto => (ocultarInterno ? etiquetasPublicas(gestionLocal[id]?.etiquetasFoto) : leerEtiquetas(gestionLocal[id]?.etiquetasFoto));
  // Fase de producción de cada foto (INTERNA): sin datos para quien solo consulta.
  const fasesDeFicha = (id: string): FasesFoto => (ocultarInterno ? {} : leerFases(gestionLocal[id]?.fasesFoto));
  const leyendasDe = (id: string): PiesFoto => leyendasFotos(fotosRealesDe(id), piesDe(id), etiquetasDeFicha(id));
  const fijarFotosLocalizacion = (id: string, fotos: string[]) => {
    anotarHistorial(id, entradasDeGaleria(fotosRealesDe(id), fotos.slice(0, MAX_FOTOS_LOCALIZACION).filter((foto) => !esPlaceholder(foto))));
    setEdicionesLocales((actuales) => ({ ...actuales, [id]: { ...actuales[id], fotos: fotos.slice(0, MAX_FOTOS_LOCALIZACION) } }));
    // La tarjeta vuelve a enseñar la portada.
    setMiniaturaCard((actuales) => ({ ...actuales, [id]: 0 }));
  };
  const anotacionesDeFicha = (id: string) => {
    const todas = leerAnotaciones(gestionLocal[id]?.anotaciones);
    // El servidor ya no envía las internas a quien solo consulta; aquí se vuelven a filtrar.
    return ocultarInterno ? anotacionesPublicas(todas) : todas;
  };
  const guardarAnotaciones = (id: string, foto: string, lista: Anotacion[]) =>
    setGestionLocal((actual) => ({ ...actual, [id]: { ...actual[id], anotaciones: conAnotaciones(leerAnotaciones(actual[id]?.anotaciones), foto, lista) } }));
  // Cambia de sección. Si la barra de pestañas ya está fija arriba, la sección nueva empieza por su principio.
  const elegirPestanaFicha = (pestana: PestanaFicha) => {
    if (!localizacionActiva) return;
    setPestanaFicha({ id: localizacionActiva.id, pestana });
    window.requestAnimationFrame(() => {
      const secciones = document.getElementById("ficha-secciones");
      const barra = secciones?.querySelector('[role="tablist"]');
      if (secciones && barra && secciones.getBoundingClientRect().top < barra.getBoundingClientRect().top - 1) secciones.scrollIntoView({ block: "start" });
    });
  };
  // «Documentos ▾»: solo para el equipo (el menú no se monta si hay que ocultar lo interno).
  const opcionesDocumentos: OpcionMenuAcciones[] =
    localizacionActiva && !ocultarInterno
      ? [
          { id: "pase", etiqueta: t("Pase operativo"), icono: <ClipboardCopy aria-hidden="true" size={15} />, alElegir: () => setPaseDeId(localizacionActiva.id) },
          { id: "orden", etiqueta: t("Orden de rodaje"), icono: <Clapperboard aria-hidden="true" size={15} />, alElegir: () => setDocumentoActivo({ id: localizacionActiva.id, pestana: "orden" }) },
          { id: "aviso", etiqueta: t("Aviso a vecinos"), icono: <Megaphone aria-hidden="true" size={15} />, alElegir: () => setGeneradorDocs({ id: localizacionActiva.id, pestana: "aviso" }) },
          { id: "memoria", etiqueta: t("Memoria del Ayuntamiento"), icono: <Landmark aria-hidden="true" size={15} />, alElegir: () => setGeneradorDocs({ id: localizacionActiva.id, pestana: "memoria" }) },
          {
            id: "contacto",
            etiqueta: t("Contacto y permisos"),
            icono: <FileText aria-hidden="true" size={15} />,
            alElegir: () => {
              setPestanaFicha({ id: localizacionActiva.id, pestana: "permisos" });
              window.setTimeout(() => document.getElementById("ficha-bloque-propiedad")?.scrollIntoView({ block: "start" }), 80);
            },
          },
        ]
      : [];

  const fotosDeFicha = localizacionActiva ? localizacionActiva.fotos.filter((foto) => !esPlaceholder(foto)) : [];
  const guardarGaleria = (id: string, fotos: string[], pies: PiesFoto) => {
    const antes = fotosRealesDe(id);
    // Escribir un pie no cambia las fotos: no se reescribe la lista en cada pulsación.
    if (fotos.join("\n") !== antes.join("\n")) fijarFotosLocalizacion(id, fotos);
    const notasFoto = gestionLocal[id]?.anotaciones;
    actualizarGestion(id, { piesFoto: podarPies(pies, fotos), ...(gestionLocal[id]?.etiquetasFoto ? { etiquetasFoto: podarEtiquetas(gestionLocal[id]?.etiquetasFoto, fotos) } : {}), ...(gestionLocal[id]?.fasesFoto ? { fasesFoto: podarFases(leerFases(gestionLocal[id]?.fasesFoto), fotos) } : {}), ...(notasFoto ? { anotaciones: podarAnotaciones(leerAnotaciones(notasFoto), fotos) } : {}) });
  };
  /** Captura rápida sobre una localización existente: suma las tomas a su galería y el apunte a las notas de jefatura. */
  const anadirTomasCaptura = (id: string, datos: { fotos: string[]; nota: string }) => {
    if (!puedeGestionar) return;
    const { fotos, anadidas } = fotosTrasAnadir(fotosRealesDe(id), datos.fotos, MAX_FOTOS_LOCALIZACION);
    if (anadidas > 0) fijarFotosLocalizacion(id, fotos);
    if (datos.nota) setNotasJefatura((actual) => ({ ...actual, [id]: notaConApunte(actual[id], datos.nota, new Date()) }));
    setCapturaRapida(false);
    setNotificacion(anadidas > 0 ? `${anadidas} ${anadidas === 1 ? "toma añadida" : "tomas añadidas"} a la localización.` : datos.nota ? "Nota añadida a la localización." : "No había tomas nuevas que añadir.");
  };
  const incorporarFoto = (id: string, foto: string, aviso: string) => {
    const reales = fotosRealesDe(id);
    if (reales.includes(foto)) {
      setNotificacion("Esa foto ya está en la galería.");
      return;
    }
    if (reales.length >= MAX_FOTOS_LOCALIZACION) {
      setNotificacion(`Máximo ${MAX_FOTOS_LOCALIZACION} fotografías por localización.`);
      return;
    }
    fijarFotosLocalizacion(id, [...reales, foto]);
    setNotificacion(aviso);
  };
  const añadirFotoDesdeUrl = (id: string, url: string, sincronizable: boolean) =>
    incorporarFoto(id, url, sincronizable ? "Foto añadida desde internet." : "Foto añadida (enlace http: solo se guarda en este navegador).");
  const añadirFotoPegada = async (id: string, archivo: File) => {
    try {
      incorporarFoto(id, await comprimirImagen(archivo), "Imagen pegada añadida a la galería.");
    } catch {
      setNotificacion("No se pudo procesar la imagen pegada.");
    }
  };
  usePegarImagen(Boolean(localizacionActiva) && pestanaFichaActual === "visual" && puedeGestionar, {
    onArchivo: (archivo) => {
      if (localizacionActiva) void añadirFotoPegada(localizacionActiva.id, archivo);
    },
    onUrl: (url) => {
      const id = localizacionActiva?.id;
      if (!id) return;
      void verificarUrlImagen(url).then((resultado) => {
        if (resultado.ok) añadirFotoDesdeUrl(id, resultado.url, resultado.sincronizable);
        else setNotificacion(resultado.mensaje);
      });
    },
  });

  return (
    <div className="lienzo min-h-screen bg-[#F4F1EA] text-[#111111] pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:flex md:h-screen md:flex-col md:overflow-hidden md:pb-0 print:h-auto print:overflow-visible">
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

      <header className={`cine-cabecera relative ${menuBackup || radarAbierto || gestionProyectos || resumenAbierto ? "z-[1100]" : "z-30"} flex h-16 shrink-0 items-center gap-1.5 border-b border-[#D6D3D1]/70 bg-[#FBF9F6] px-3 sm:gap-3 sm:px-4 xl:gap-5 xl:px-6`}>
        {/* Izquierda: marca y proyecto activo, con lo que depende del proyecto (presupuesto, enlace de cliente, invitar) */}
        <div className="flex min-w-0 shrink items-center gap-1 max-md:flex-1 sm:gap-2 md:shrink-0">
          <div className="flex shrink-0 items-center gap-3">
            <p className="cine-marca uppercase">
              <i aria-hidden="true" className="cine-marca-led" />
              <b>LocaMAD</b>
            </p>
            <p className="cine-marca-sub cine-mono uppercase tracking-[0.2em]">{t("Estudio de localizaciones")}</p>
          </div>
          <span aria-hidden="true" className="cabecera-separador hidden sm:block" />
          {(() => {
            const proyectoCabecera = proyectos.find((candidato) => candidato.id === proyectoActivoId);
            const totalCabecera = proyectoCabecera
              ? localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoCabecera.id)).length
              : localizacionesCatalogo.length;
            return (
              <div className="min-w-0 shrink md:relative md:shrink-0">
              <button
                aria-expanded={gestionProyectos}
                aria-haspopup="dialog"
                aria-label={t("Cambiar de proyecto")}
                className={`boton boton-secundario w-full min-w-0 max-w-[130px] justify-start gap-2 px-2.5 text-left max-md:max-w-none max-md:gap-1.5 lg:max-w-[175px] 2xl:max-w-[220px] ${proyectoCabecera ? "border-[var(--ui-borde-fuerte)]" : ""}`}
                onClick={() => setGestionProyectos(true)}
                title={t("Cambiar de proyecto")}
                type="button"
              >
                <FolderOpen className="shrink-0 text-[#14362B]" size={15} />
                <span className="hidden min-w-0 flex-1 truncate text-xs font-semibold text-[#111111] min-[375px]:inline">{proyectoCabecera?.nombre ?? t("Todos los proyectos")}</span>
                {proyectoCabecera && (
                  <span className={`hidden shrink-0 rounded-sm px-1.5 py-px text-[10px] font-semibold min-[1800px]:inline ${claseEstadoGeneral(proyectoCabecera.estado)}`}>
                    {t(estadoGeneralProyectoLabel[proyectoCabecera.estado ?? ""] ?? "En Scouting")}
                  </span>
                )}
                <span className="cifra hidden shrink-0 text-[11px] text-stone-500 min-[400px]:inline" title={t("Localizaciones")}>{totalCabecera}</span>
                <ChevronDown className="shrink-0 text-stone-500" size={12} />
              </button>
              {gestionProyectos && (
                <ModalGestionProyectos
                  onCerrar={() => setGestionProyectos(false)}
                  onDuplicar={(id) => setProyectoDuplicando(id)}
                  onEditar={(id) => setProyectoEditando(id)}
                  onEliminar={(id) => setProyectoPorEliminar(id)}
                  onSeleccionar={(id) => {
                    setProyectoActivoId(id);
                    setLocalizacionActivaId(null);
                    setGestionProyectos(false);
                  }}
                  proyectoActivoId={proyectoActivoId}
                  proyectos={proyectos.map((proyecto) => ({
                    id: proyecto.id,
                    nombre: proyecto.nombre,
                    productora: proyecto.productora,
                    estado: t(estadoGeneralProyectoLabel[proyecto.estado ?? ""] ?? "En Scouting"),
                    claseEstado: claseEstadoGeneral(proyecto.estado),
                    localizaciones: localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyecto.id)).length,
                  }))}
                  puedeGestionar={puedeGestionar}
                  totalLocalizaciones={localizacionesCatalogo.length}
                  variante="desplegable"
                />
              )}
              </div>
            );
          })()}
          {compromisoActual && (
            <ResumenEconomico
              abierto={resumenAbierto}
              fijarAbierto={setResumenAbierto}
              compromiso={compromisoActual}
              guardadoEnProyecto={presupuestoRemoto.guardadoEnProyecto}
              key={proyectoActivoId}
              maximo={presupuestosPrevistos[proyectoActivoId] ?? null}
              onCambiarMaximo={fijarPresupuesto}
              onDetalle={() => setModalPanelProyecto(true)}
            />
          )}
          {puedeGestionar && !vistaCliente && proyectoActivoId !== "todos" && (
            <button
              aria-label={t("Copiar enlace cliente")}
              className="boton boton-secundario hidden px-2.5 lg:inline-flex min-[1700px]:px-4"
              onClick={() => void copiarEnlaceCliente()}
              title={t("Copiar enlace cliente")}
              type="button"
            >
              <Link2 aria-hidden="true" size={16} /> <span className="hidden min-[1700px]:inline">{t("Enlace cliente")}</span>
            </button>
          )}
          {puedeGestionar && !vistaCliente && proyectoActivoId !== "todos" && (
            <button
              aria-label={t("Invitar equipo al proyecto")}
              className="boton boton-secundario boton-icono hidden sm:inline-flex"
              onClick={() => setInvitacionAbierta({ id: proyectoActivoId, vista: "gestion" })}
              title={t("Invitar equipo al proyecto")}
              type="button"
            >
              <UserPlus size={16} />
            </button>
          )}
        </div>

        {/* Centro: buscador ancho, con «A caza de luz» a su izquierda (su panel se abre hacia la derecha y cabe entero).
            En el teléfono no baja del ancho de «A caza de luz»: si falta sitio, lo cede el nombre del proyecto. */}
        <div className="flex flex-1 items-center justify-end gap-1 sm:gap-2 md:min-w-0 md:justify-center">
          <div className="shrink-0 md:relative">
            <button
              aria-expanded={radarAbierto}
              aria-haspopup="dialog"
              aria-label={t("A caza de luz")}
              className="boton boton-secundario boton-icono"
              onClick={() => setRadarAbierto((abierto) => !abierto)}
              title={t("A caza de luz")}
              type="button"
            >
              <Sunset size={16} />
            </button>
            {radarAbierto && (
              <RadarLuz
                onCerrar={() => setRadarAbierto(false)}
                onElegir={seleccionarLocalizacion}
                proyecto={proyectos.find((candidato) => candidato.id === proyectoActivoId)?.nombre ?? t("Todos los proyectos")}
                puntos={localizacionesCatalogo
                  .filter((localizacion) => proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId))
                  .filter((localizacion) => Number.isFinite(localizacion.latitud) && Number.isFinite(localizacion.longitud))
                  .map((localizacion): PuntoRadar => {
                    const orientacion = orientacionDe(localizacion);
                    return {
                      id: localizacion.id,
                      nombre: localizacion.nombre,
                      barrio: localizacion.distritoBarrio || localizacion.municipio,
                      latitud: localizacion.latitud,
                      longitud: localizacion.longitud,
                      orientacion: orientacion.id,
                      orientacionEstimada: orientacion.estimada,
                    };
                  })}
              />
            )}
          </div>
          <label className="buscador-cabecera group hidden h-10 min-w-[10rem] max-w-[560px] flex-1 items-center gap-2.5 rounded-full border border-[#D6D3D1]/70 bg-[#F4F1EA] px-4 text-[#6B6962] transition-colors focus-within:border-[#14362B] focus-within:bg-white md:flex">
            <Search aria-hidden="true" className="shrink-0" size={16} />
            <input
              aria-keyshortcuts="Control+K Meta+K"
              aria-label={t("Buscar negocios o localizaciones")}
              ref={buscadorCabeceraRef}
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#111111] outline-none placeholder:text-[#6B6962]"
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
                className="hidden shrink-0 rounded-md border border-[#D6D3D1]/70 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6B6962] transition-opacity duration-200 group-focus-within:opacity-0 xl:inline"
              >
                {atajoBuscador}
              </kbd>
            )}
          </label>
        </div>

        {/* Derecha: acción principal, herramientas y menú de cuenta (Sala Oscura, idioma, sincronización y sesión) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {puedeGestionar && (
            <button
              aria-label={t("Nueva localización")}
              title={t("Nueva localización")}
              className="boton boton-principal hidden px-3 sm:inline-flex xl:px-4"
              onClick={() => setModalNuevaLocalizacion(true)}
              type="button"
            >
              <Plus size={16} /> <span className="hidden xl:inline">{t("Nueva localización")}</span>
            </button>
          )}
          <div className="relative">
            <button
              aria-expanded={menuBackup}
              aria-haspopup="menu"
              aria-label={t("Herramientas")}
              className="boton boton-secundario gap-1 px-2.5 sm:gap-1.5 sm:px-3.5"
              onClick={() => setMenuBackup((abierto) => !abierto)}
              type="button"
            >
              <Wrench size={15} className="text-[#7D5A30]" />
              <span className="hidden min-[1440px]:inline">{t("Herramientas")}</span>
              <ChevronDown size={14} className={`hidden transition-transform min-[400px]:block ${menuBackup ? "rotate-180" : ""}`} />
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
                <div className="absolute right-0 top-full z-20 mt-2 max-h-[calc(100dvh-9rem)] w-64 overflow-y-auto overscroll-contain rounded-lg border border-[#D6D3D1]/70 bg-white py-1 shadow-xl" role="menu">
                  {/* En el teléfono, Invitar va aquí (Sala Oscura y el idioma están en el menú de cuenta). */}
                  {puedeGestionar && !vistaCliente && proyectoActivoId !== "todos" && (
                    <div className="border-b border-[#D6D3D1]/50 pb-1 sm:hidden">
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                        onClick={() => {
                          setMenuBackup(false);
                          setInvitacionAbierta({ id: proyectoActivoId, vista: "gestion" });
                        }}
                        role="menuitem"
                        type="button"
                      >
                        <UserPlus size={15} className="text-[#14362B]" /> {t("Invitar equipo al proyecto")}
                      </button>
                    </div>
                  )}
                  {puedeGestionar && !vistaCliente && proyectoActivoId !== "todos" && (
                    <button
                      className="flex w-full items-center gap-2.5 border-b border-[#D6D3D1]/50 px-3 py-2.5 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] lg:hidden"
                      onClick={() => {
                        setMenuBackup(false);
                        void copiarEnlaceCliente();
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <Link2 size={15} className="text-[#14362B]" /> {t("Copiar enlace cliente")}
                    </button>
                  )}
                  <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Producción")}</p>
                  {!ocultarInterno && (
                    <>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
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
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                    data-menu-ventanilla=""
                    onClick={() => {
                      setMenuBackup(false);
                      setModalVentanilla(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <Landmark size={15} className="text-[#14362B]" /> {t("Ventanilla de Permisos")}
                  </button>
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                    data-menu-film-commissions=""
                    onClick={() => {
                      setMenuBackup(false);
                      setModalFilmCommissions(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <Clapperboard size={15} className="text-[#14362B]" /> {t("Film Commissions")}
                  </button>
                    </>
                  )}
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                    onClick={() => abrirDossier()}
                    role="menuitem"
                    type="button"
                  >
                    <Printer size={15} className="text-[#14362B]" /> {t("Exportar Dossier PDF")}
                    <span className="ml-auto font-mono text-[10px] text-[#6B6962]">{filtradas.length}</span>
                  </button>
                  {!ocultarInterno && (
                    <button
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                      onClick={() => abrirDossier("finalistas")}
                      role="menuitem"
                      type="button"
                    >
                      <Printer size={15} className="text-[#14362B]" /> {t("Dossier · Solo Finalistas / Aprobadas")}
                    </button>
                  )}
                  {!vistaCliente && (
                    <>
                  {puedeGestionarReal && (
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                    data-abrir-panel-ejecutivo=""
                    onClick={() => {
                      setMenuBackup(false);
                      setModalEjecutivo(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <LayoutDashboard size={15} className="text-[#14362B]" /> {t("Panel Ejecutivo de Proyecto")}
                  </button>
                  )}
                  {puedeGestionarReal && (
                    <>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                        data-abrir-plan-rodaje=""
                        onClick={() => {
                          setMenuBackup(false);
                          setModalPlanRodaje(true);
                        }}
                        role="menuitem"
                        type="button"
                      >
                        <ListVideo size={15} className="text-[#14362B]" /> {t("Plan de Rodaje")}
                      </button>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                        data-abrir-sala=""
                        onClick={() => {
                          setMenuBackup(false);
                          abrirSala();
                        }}
                        role="menuitem"
                        type="button"
                      >
                        <Presentation size={15} className="text-[#14362B]" /> {t("Sala de Proyección")}
                      </button>
                    </>
                  )}
                  {puedeGestionarReal && (
                  <button
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                    onClick={() => {
                      setMenuBackup(false);
                      setModalPanelProyecto(true);
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <CalendarClock size={15} className="text-[#14362B]" /> {t("Centro de Mando")}
                  </button>
                  )}
                  {puedeGestionar && (
                    <button
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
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
                  {asistenteIA.permitido && (
                    <button
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA]"
                      onClick={() => {
                        setMenuBackup(false);
                        setModalIA(true);
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <Sparkles size={15} className="text-[#14362B]" /> {t("Asistente IA (API Key)")}
                      {asistenteIA.config && <span className="ml-auto rounded-full bg-[#E8F2EA] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#2C6B44]">{t("Activo")}</span>}
                    </button>
                  )}
                  {puedeGestionarReal && !vistaCliente && (
                    <>
                      <p className="mt-1 border-t border-[#D6D3D1]/50 px-3 pb-1 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Trabajo sin conexión")}</p>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                        data-guardar-campo=""
                        disabled={proyectoActivoId === "todos" || !enLinea || campo.progreso !== null}
                        onClick={() => void campo.guardar()}
                        role="menuitem"
                        title={t("Guarda en este dispositivo las fotos del proyecto activo; las fichas y las jornadas ya se guardan en el navegador.")}
                        type="button"
                      >
                        {campo.progreso ? <LoaderCircle className="animate-spin text-[#14362B]" size={15} /> : <CloudDownload size={15} className="text-[#14362B]" />} {t("Guardar proyecto para campo")}
                        {campo.progreso && <span className="ml-auto font-mono text-[10px] text-[#6B6962]">{campo.progreso.hechas}/{campo.progreso.total}</span>}
                      </button>
                      <p aria-live="polite" className="px-3 pb-1.5 text-[10px] text-[#6B6962]" data-estado-campo="" role="status">
                        {!enLinea && proyectoActivoId !== "todos" ? `${t("Sin conexión")} · ` : ""}
                        {textoCampo}
                      </p>
                    </>
                  )}
                  {puedeGestionarReal && (
                    <>
                      <p className="mt-1 border-t border-[#D6D3D1]/50 px-3 pb-1 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Copias de seguridad e importación")}</p>
                      <button className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50" disabled={exportando} onClick={() => void exportarRespaldo()} role="menuitem" title={t("Proyecto activo: localizaciones, contactos, tarifas, permisos, logística, fotos y jornadas")} type="button">
                        <Download size={15} className="text-[#14362B]" /> {t("Exportar respaldo completo (JSON)")}
                      </button>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                        onClick={() => {
                          setMenuBackup(false);
                          descargarCsv();
                        }}
                        role="menuitem"
                        title={t(localizacionesSeleccionadas.length > 0 ? "Las localizaciones marcadas" : "Todas las del proyecto activo")}
                        type="button"
                      >
                        <FileSpreadsheet size={15} className="text-[#14362B]" /> {t("Exportar catálogo (CSV)")}
                        <span className="ml-auto font-mono text-[10px] text-[#6B6962]">
                          {localizacionesSeleccionadas.length > 0 ? localizacionesSeleccionadas.length : delCatalogo().length}
                        </span>
                      </button>
                      {!ocultarInterno && (
                        <>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                        data-exportar-parte=""
                        disabled={filtradas.length === 0}
                        onClick={() => {
                          setMenuBackup(false);
                          setParteAbierto(true);
                        }}
                        role="menuitem"
                        title={t("Parte limpio (CSV o PDF) de las localizaciones que ves con los filtros actuales")}
                        type="button"
                      >
                        <ClipboardList size={15} className="text-[#14362B]" /> {t("Exportar parte de localizaciones")}
                        <span className="ml-auto font-mono text-[10px] text-[#6B6962]">{filtradas.length}</span>
                      </button>
                      <button
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                        data-pack-produccion=""
                        disabled={proyectoActivoId === "todos" || generandoPack}
                        onClick={() => {
                          setMenuBackup(false);
                          void descargarPack();
                        }}
                        role="menuitem"
                        title={t("Dossier PDF limpio, ficha resumen CSV e imágenes por set, en un ZIP")}
                        type="button"
                      >
                        {generandoPack ? <LoaderCircle className="animate-spin text-[#14362B]" size={15} /> : <PackageOpen size={15} className="text-[#14362B]" />} {t("Pack completo de producción (.zip)")}
                      </button>
                      {proyectoActivoId === "todos" && <p className="px-3 pb-1 text-[10px] text-[#6B6962]">{t("Elige un proyecto para descargar su pack.")}</p>}
                        </>
                      )}
                      {puedeGestionar && (
                        <button
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                          disabled={proyectoActivoId === "todos"}
                          onClick={() => {
                            setMenuBackup(false);
                            setImportandoListado(true);
                          }}
                          role="menuitem"
                          type="button"
                        >
                          <ListPlus size={15} className="text-[#14362B]" /> {t("Importar desde CSV / listado")}
                        </button>
                      )}
                      {puedeGestionar && proyectoActivoId === "todos" && <p className="px-3 pb-1 text-[10px] text-[#6B6962]">{t("Para importar, elige primero un proyecto.")}</p>}
                      {puedeGestionar && (
                        <button
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                          onClick={() => {
                            setMenuBackup(false);
                            inputImportarRef.current?.click();
                          }}
                          role="menuitem"
                          type="button"
                        >
                          <Upload size={15} className="text-[#14362B]" /> {t("Restaurar respaldo (.json)")}
                        </button>
                      )}
                    </>
                  )}
                  {supabaseConfigurado && puedeGestionarReal && (
                    <button
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#2B2F2A] hover:bg-[#F4F1EA] disabled:opacity-50"
                      disabled={migrando}
                      onClick={() => void migrarAlmacenLocal()}
                      role="menuitem"
                      type="button"
                    >
                      <CloudUpload size={15} className="text-[#14362B]" /> {t("Sincronizar datos locales → Supabase")}
                    </button>
                  )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
          {!enLinea && (
            <span
              aria-label={t("Modo Offline · Guardando en local")}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#EBD3AE] bg-[#FBF3E6] px-3 text-[11px] font-semibold text-[#7A4E14]"
              data-indicador-sin-conexion=""
              role="status"
              title={`${t("Modo Offline · Guardando en local")}${campo.algoGuardado ? ` · ${describirCampo(campo.algoGuardado)}` : ""}`}
            >
              <WifiOff aria-hidden="true" size={15} />
              <span className="hidden min-[1700px]:inline">{t("Modo Offline · Guardando en local")}</span>
            </span>
          )}
          <MenuCuenta
            onCerrarSesion={usuario ? pedirCierre : undefined}
            onTema={fijarOscuro}
            oscuro={oscuro}
            sincronizacion={((): SincronizacionCuenta | null => {
              if (!usuario) return null;
              const local = !supabaseConfigurado || sincronizacion.estado === "sin-conexion" || !enLinea;
              const trabajando = !local && (sincronizacion.subiendo || sincronizacion.estado === "conectando");
              const etiqueta = local
                ? t("Modo local (offline)")
                : trabajando
                  ? t("Sincronizando...")
                  : sincronizacion.estado === "solo-lectura"
                    ? t("Supabase · solo lectura")
                    : t("Supabase conectado");
              const ayuda = !supabaseConfigurado
                ? t("Supabase no está configurado: todo se guarda en este navegador.")
                : local
                  ? `${t("Sin conexión con Supabase: los cambios se guardan en este navegador y se reenviarán solos.")}${sincronizacion.detalleError ? ` · ${sincronizacion.detalleError}` : ""}`
                  : sincronizacion.estado === "solo-lectura"
                    ? t("Catálogo en modo solo lectura: inicia sesión con un rol de gestión para enviar cambios.")
                    : t("Catálogo sincronizado con Supabase (se actualiza cada 20 segundos).");
              return {
                estado: local ? "local" : trabajando ? "trabajando" : sincronizacion.estado === "conectado" ? "ok" : "lectura",
                etiqueta,
                ayuda,
                reintentar: supabaseConfigurado ? sincronizacion.reintentar : undefined,
              };
            })()}
            usuario={usuario ? { nombre: usuario.nombre, rol: nombreRol(usuario.rol) } : null}
          />
          {!usuario && (
            <Link aria-label={t("Iniciar sesión")} className="boton boton-secundario px-2.5 sm:px-3.5" href="/login">
              <LogIn aria-hidden="true" className="sm:hidden" size={15} />
              <span className="hidden sm:inline">{t("Iniciar sesión")}</span>
            </Link>
          )}
        </div>
      </header>

      {/* Vistas en pestañas fijas bajo la barra de arriba (escritorio): Split, Tablero, Mesa de Luz, Comparador, Jornada, Mapa Pro y Sala de Proyección */}
      <nav aria-label={t("Vistas")} className="barra-vistas locamad-no-print hidden shrink-0 md:flex print:hidden">
        <SelectorVista ocultas={ocultarInterno ? ["tablero"] : []} onChange={elegirVista} vista={vista} />
      </nav>

      {vistaCliente && (
        <div className="locamad-no-print flex shrink-0 items-center justify-center gap-3 border-b border-[#E8DDB5] bg-[#FAF6E6] px-4 py-1.5 text-xs text-[#6B5A22]" role="status">
          <span className="font-semibold">{edicionBloqueada ? t("Modo Revisión (Dirección / Cliente)") : t("Edición activada")}</span>
          {puedeGestionarReal && (
            <button
              className="rounded-full border border-[#6B5A22]/30 bg-white px-3 py-0.5 text-[11px] font-semibold text-[#6B5A22] transition-colors hover:bg-[#FFFDF5]"
              onClick={() => setEdicionBloqueada((actual) => !actual)}
              type="button"
            >
              {edicionBloqueada ? t("Activar edición") : t("Volver a modo revisión")}
            </button>
          )}
        </div>
      )}

      {/* Barra contextual flotante: acciones sobre las localizaciones marcadas */}
      {localizacionesSeleccionadas.length > 0 && (
        <div
          aria-label={t("Acciones sobre la selección")}
          className={`barra-seleccion fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[950] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-full border border-[#D6D3D1]/70 bg-white/95 p-1.5 shadow-xl backdrop-blur-sm md:bottom-[4.75rem] print:hidden ${vista === "dividida" ? "md:left-[22.5vw] md:max-w-[calc(45vw-1.5rem)]" : "md:left-1/2"}`}
          role="toolbar"
        >
          <span className="hidden shrink-0 pl-3 pr-1 text-[12px] font-semibold text-[#7D5A30] sm:inline">
            <span className="cifra">{localizacionesSeleccionadas.length}</span> {localizacionesSeleccionadas.length === 1 ? t("marcada") : t("marcadas")}
          </span>
          <button
            className="boton boton-secundario"
            onClick={() => abrirDossierDe(localizacionesSeleccionadas)}
            title={t("Vista previa del dossier de scouting")}
            type="button"
          >
            <Printer size={14} />
            <span>{t("Dossier")} ({localizacionesSeleccionadas.length})</span>
          </button>
          {localizacionesSeleccionadas.length >= 2 && localizacionesSeleccionadas.length <= 3 && (
            <button
              className="boton boton-secundario"
              onClick={abrirComparador}
              type="button"
            >
              <SlidersHorizontal size={14} /> {t("Comparar")} ({localizacionesSeleccionadas.length})
            </button>
          )}
          {localizacionesSeleccionadas.length >= 2 && !ocultarInterno && (
            <button
              className="boton boton-secundario"
              onClick={() => setModalRuta(true)}
              type="button"
            >
              <Route size={14} /> {t("Ruta Scouting")} ({localizacionesSeleccionadas.length})
            </button>
          )}
          {puedeEnviarAJornada && (
            <button
              className="boton boton-secundario"
              onClick={() => abrirEnvioJornada(localizacionesSeleccionadas)}
              type="button"
            >
              <CalendarPlus size={14} /> {t("A jornada")} ({localizacionesSeleccionadas.length})
            </button>
          )}
        </div>
      )}

      {datosInspector && !localizacionActiva && (
        <InspectorCinematico
          acciones={[
            { id: "ficha", etiqueta: t("Ver ficha completa"), icono: <FileText size={14} />, principal: true, onClick: () => seleccionarLocalizacion(datosInspector.id) },
            {
              id: "mesa",
              etiqueta: t("Mesa de Luz"),
              icono: <Film size={14} />,
              onClick: () => {
                const id = datosInspector.id;
                setInspectorId(null);
                enfocarLocalizacion(id);
                fijarVista("galeria");
                window.setTimeout(() => document.getElementById(`localizacion-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 200);
              },
            },
            {
              id: "mapa",
              etiqueta: t("Centrar en mapa"),
              icono: <LocateFixed size={14} />,
              onClick: () => {
                localizacionEnfocadaRef.current = datosInspector.id;
                setLocalizacionEnfocadaId(datosInspector.id);
                setSolicitudFocoMapa((solicitud) => solicitud + 1);
                setVistaMovil("mapa");
              },
            },
            ...(puedeEnviarAJornada ? [{ id: "jornada", etiqueta: t("Enviar a jornada"), icono: <CalendarPlus size={14} />, onClick: () => abrirEnvioJornada([datosInspector.id]) }] : []),
          ]}
          datos={datosInspector}
          encuadre={ajustesMesa.encuadre}
          key={datosInspector.id}
          onCerrar={() => setInspectorId(null)}
        />
      )}

      <main ref={mainRef} className={`grid min-h-[calc(100vh-64px-4rem-env(safe-area-inset-bottom,0px))] w-full grid-cols-1 md:h-auto md:min-h-0 md:flex-1 md:grid-rows-[minmax(0,1fr)] ${vista === "dividida" ? "md:grid-cols-[45%_55%]" : "md:grid-cols-1"}`}>
        {/* Sección de Catálogo / Filtros: Visible en desktop o si en móvil se pulsa 'Lista' */}
        <section className={`${vistaMovil === "lista" ? "flex" : "hidden"} ${vista === "mapa" ? "md:hidden" : "md:flex"} min-h-[500px] flex-col ${vista === "dividida" ? "border-r border-[#D6D3D1]/70" : ""} bg-[#F4F1EA] md:h-full md:min-h-0 md:overflow-y-auto md:overscroll-contain`}>
          <div className={`${vista === "comparador" || vista === "jornada" ? "" : vista === "tablero" ? "md:sticky md:max-h-[70vh] md:overflow-y-auto" : `sticky max-h-[70vh] overflow-y-auto ${filtradas.length === 0 ? "max-md:static max-md:max-h-none max-md:overflow-visible" : ""} ${filtradas.length === 0 && chipsActivos.every((chip) => chip.id === "busqueda") ? "max-md:[&_[data-contador-filtros]]:hidden" : ""}`} catalogo-cabecera @container top-0 z-10 shrink-0 border-b border-[#D6D3D1]/70 bg-[#F4F1EA] px-4 pb-2.5 pt-3 sm:px-6`}>
            {/* Cabecera editorial: título, métricas en una línea y las dos acciones principales */}
            <div className="catalogo-titulo flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="catalogo-rotulo min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h1 className="font-serif text-[1.6rem] font-normal leading-none tracking-tight text-[#14362B] sm:text-[1.9rem]">{t("Localizaciones")}</h1>
                  <span className="cifra text-xs text-[#6B6962]">
                    {ambitoBusqueda === "internet"
                      ? String(resultadosInternet.length).padStart(2, "0")
                      : String(filtradas.length).padStart(2, "0")}
                    /{String(ambitoBusqueda === "internet" ? resultadosInternet.length : localizacionesCatalogo.length).padStart(2, "0")}
                  </span>
                </div>
                <p
                  aria-label={t("Métricas del catálogo")}
                  className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-[#6B6962]"
                >
                  <span>
                    <b className="cifra font-semibold text-[#14362B]">{localizacionesCatalogo.length}</b> {t("en catálogo")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <b className="cifra font-semibold text-[#7D5A30]">{enCentro}</b> {t("ZBEDEP Centro")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <b className="cifra font-semibold text-[#14362B]">{conBase}</b> {t("base de prod.")}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
              {puedeGestionar && (
                <button
                  aria-label={t("Captura rápida")}
                  className="boton boton-secundario hidden md:inline-flex @max-[46rem]:px-0"
                  onClick={() => setCapturaRapida(true)}
                  title={t("Captura rápida")}
                  type="button"
                >
                  <Camera aria-hidden="true" size={15} />
                  <span className="@max-[46rem]:hidden">{t("Captura rápida")}</span>
                </button>
              )}
              {(() => {
                // En Mesa de Luz se exportan las marcadas; en el Comparador, las comparadas.
                const propias = vista === "comparador" ? columnasComparador.map((localizacion) => localizacion.id) : vista === "galeria" ? localizacionesSeleccionadas : [];
                const soloMarcadas = propias.length > 0;
                return (
                  <button
                    className="boton boton-secundario"
                    disabled={!soloMarcadas && filtradas.length === 0}
                    onClick={() => (soloMarcadas ? abrirDossierDe(propias) : abrirDossier())}
                    type="button"
                  >
                    <Printer aria-hidden="true" size={15} />
                    {soloMarcadas ? (
                      `${t("Dossier PDF")} · ${propias.length} ${t(vista === "comparador" ? "comparadas" : "marcadas")}`
                    ) : (
                      <>
                        <span className="@max-[46rem]:hidden">{`${t("Exportar Dossier PDF")} (${filtradas.length})`}</span>
                        <span className="@min-[46rem]:hidden"><span className="max-md:sr-only">{t("Dossier PDF")}</span><span aria-hidden="true" className="md:hidden">PDF</span><span className="max-md:hidden @max-[30rem]:hidden">{` (${filtradas.length})`}</span></span>
                      </>
                    )}
                  </button>
                );
              })()}
              </div>
            </div>

            <div
              aria-label={t("Buscador global de localizaciones")}
              className="catalogo-fijo mt-3"
              data-fijo={filtradas.length > 0 && vista !== "comparador" && vista !== "jornada" && vista !== "tablero" ? "" : undefined}
            >
              {/* En escritorio el buscador principal vive en la cabecera; aquí solo se muestra en móvil/tablet. */}
              <label className="mb-2.5 flex h-10 items-center gap-2.5 rounded-md border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B] md:hidden">
                <Search aria-hidden="true" size={16} />
                <input
                  aria-label={t("Buscar negocios o localizaciones")}
                  ref={buscadorPanelRef}
                  className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#111111] outline-none placeholder:text-[#6B6962]"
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

              {/* Barra contextual única: ámbito y zona, filtros, y los controles de cámara y luz de la Mesa de Luz */}
              <div aria-label={t("Barra de herramientas del catálogo")} className="barra-herramientas flex flex-wrap items-center gap-2" role="toolbar">
                {(() => {
                  const listaAmbito = <ListaOpciones etiqueta="Ámbito de búsqueda" onChange={setAmbitoBusqueda} opciones={OPCIONES_AMBITO} valor={ambitoBusqueda} />;
                  // Una sola «Zona»: el territorio del catálogo y, si se busca fuera, la zona de la búsqueda en internet.
                  const unidadElegida = filtroTerritorio.unidad ? unidadPorId(filtroTerritorio.unidad) : null;
                  const comunidadElegida = filtroTerritorio.comunidad ? comunidadPorId(filtroTerritorio.comunidad) : null;
                  const zonaElegida =
                    unidadElegida?.nombre ??
                    (comunidadElegida ? t(comunidadElegida.nombre) : ambitoBusqueda !== "catalogo" && zonaId !== ZONA_CAM.id ? resolverZona(zonaId).nombre : null);
                  const panelZona = (
                      <div className="space-y-4">
                        <div className="space-y-1.5" data-filtro-territorio="">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Territorio")}</p>
                          <label className="flex h-9 items-center gap-2 rounded-lg border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                            <MapPin aria-hidden="true" className="shrink-0 text-[#7D5A30]" size={13} />
                            <select
                              aria-label={t("Comunidad autónoma")}
                              className="min-w-0 flex-1 bg-transparent text-xs text-[#111111] outline-none"
                              data-territorio-comunidad=""
                              onChange={(event) => aplicarTerritorio({ comunidad: event.target.value as ComunidadId | "", unidad: "" })}
                              value={filtroTerritorio.comunidad}
                            >
                              <option value="">{t("Todas las comunidades")}</option>
                              {COMUNIDADES_TERRITORIO.map((comunidad) => (
                                <option key={comunidad.id} value={comunidad.id}>{t(comunidad.nombre)}</option>
                              ))}
                            </select>
                          </label>
                          {filtroTerritorio.comunidad && (
                            <label className="flex h-9 items-center rounded-lg border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                              <select
                                aria-label={t(ETIQUETA_UNIDAD[filtroTerritorio.comunidad])}
                                className="min-w-0 flex-1 bg-transparent text-xs text-[#111111] outline-none"
                                data-territorio-unidad=""
                                onChange={(event) => aplicarTerritorio({ comunidad: filtroTerritorio.comunidad, unidad: event.target.value })}
                                value={filtroTerritorio.unidad}
                              >
                                <option value="">{t("Todas")} ({t(ETIQUETA_UNIDAD[filtroTerritorio.comunidad]).toLocaleLowerCase("es")})</option>
                                {unidadesDe(filtroTerritorio.comunidad).map((unidad) => (
                                  <option key={unidad.id} value={unidad.id}>{unidad.nombre}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                        {ambitoBusqueda !== "catalogo" && (
                          <div className="space-y-1.5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Zona de búsqueda en internet")}</p>
                            <label className="flex h-9 items-center gap-2 rounded-lg border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                              <Search aria-hidden="true" className="shrink-0 text-[#7D5A30]" size={13} />
                              <select
                                aria-label={t("Zona de búsqueda en internet")}
                                className="min-w-0 flex-1 bg-transparent text-xs text-[#111111] outline-none"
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
                                {COMUNIDADES_AMPLIADAS.map((comunidad) => (
                                  <optgroup key={comunidad.id} label={t(comunidad.nombre)}>
                                    <option value={`comunidad:${comunidad.id}`}>{t("Toda")} {t(comunidad.nombre)}</option>
                                    {unidadesAmpliadas(comunidad.id).map((unidad) => (
                                      <option key={unidad.id} value={`unidad:${unidad.id}`}>{unidad.nombre}</option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                      </div>
                  );
                  const numeroResultados = ambitoBusqueda === "internet" ? resultadosInternet.length : filtradas.length;
                  // En escritorio, ámbito y zona tienen su desplegable; en móvil van dentro del panel de filtros.
                  return (
                    <>
                <PopoverBarra
                  ancho={340}
                  clase="max-md:hidden"
                  etiqueta={t(NOMBRE_AMBITO[ambitoBusqueda])}
                  etiquetaAccesible={`${t("Ámbito de búsqueda")}: ${t(NOMBRE_AMBITO[ambitoBusqueda])}`}
                  icono={<Search aria-hidden="true" size={13} />}
                >
                  {listaAmbito}
                </PopoverBarra>
                <PopoverBarra
                  ancho={340}
                  clase="max-md:hidden"
                  etiqueta={zonaElegida ? recortarNombre(zonaElegida) : t("Zona")}
                  etiquetaAccesible={`${t("Zona")}: ${zonaElegida ?? t("Todas")}`}
                  icono={<MapPin aria-hidden="true" size={13} />}
                >
                  {panelZona}
                </PopoverBarra>
                <PopoverBarra
                  abierto={mostrarFiltrosMovil}
                  ancho={420}
                  contador={chipsActivos.length}
                  etiqueta={t("Filtros")}
                  icono={<SlidersHorizontal aria-hidden="true" size={13} />}
                  hoja={{
                    accion: `${t("Ver")} ${numeroResultados} ${t(numeroResultados === 1 ? "resultado" : "resultados")}`,
                    alLimpiar: chipsActivos.length > 0 ? quitarTodosLosFiltros : undefined,
                  }}
                  onAbiertoChange={setMostrarFiltrosMovil}
                >
                  <div className="space-y-4" id="filtros-avanzados">
                    {!escritorio && (
                      <>
                        {chipsActivos.length > 0 && (
                          <ul aria-label={t("Filtros activos")} className="hoja-chips">
                            {chipsActivos.map((chip) => (
                              <li key={chip.id}>
                                <button aria-label={`${t("Quitar filtro")}: ${chip.etiqueta}`} onClick={chip.quitar} type="button">
                                  <span className="truncate">{chip.etiqueta}</span> <X aria-hidden="true" size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {panelZona}
                        {listaAmbito}
                      </>
                    )}
                    <div className="flex items-center justify-between gap-3 max-md:hidden">
                      <p className="font-serif text-xl text-[#14362B]">{t("Filtros")}</p>
                      {chipsActivos.length > 0 && (
                        <button className="text-[11px] font-medium text-[#6B6962] underline underline-offset-2 transition-colors hover:text-[#14362B]" onClick={quitarTodosLosFiltros} type="button">
                          {t("Limpiar todo")} ({chipsActivos.length})
                        </button>
                      )}
                    </div>
                    <section>
                      <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Rápidos")}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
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
              <button
                aria-pressed={filtroLuz === "tarde"}
                className={chipFiltro(filtroLuz === "tarde")}
                onClick={() => {
                  setFiltroLuz((actual) => (actual === "tarde" ? "" : "tarde"));
                  setLocalizacionActivaId(null);
                }}
                title={t("Fachadas orientadas al oeste o al sur: luz de última hora de la tarde")}
                type="button"
              >
                <Sunset size={12} /> {t("Luz de tarde (O/S)")}
              </button>
              <button
                aria-pressed={filtroLuz === "manana"}
                className={chipFiltro(filtroLuz === "manana")}
                onClick={() => {
                  setFiltroLuz((actual) => (actual === "manana" ? "" : "manana"));
                  setLocalizacionActivaId(null);
                }}
                title={t("Fachadas orientadas al este: luz de primera hora de la mañana")}
                type="button"
              >
                <Sunrise size={12} /> {t("Luz de mañana (E)")}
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
                      </div>
                    </section>
                    {!ocultarInterno && (
                      <section className="border-t border-[#D6D3D1]/50 pt-3" data-filtros-rapidos="">
                        <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Prioridad y avisos")}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {PRIORIDADES.map((prioridad) => (
                            <button
                              aria-pressed={filtroPrioridad.includes(prioridad.id)}
                              className={chipFiltro(filtroPrioridad.includes(prioridad.id))}
                              key={prioridad.id}
                              onClick={() => {
                                setFiltroPrioridad((actuales) => (actuales.includes(prioridad.id) ? actuales.filter((q) => q !== prioridad.id) : [...actuales, prioridad.id]));
                                setLocalizacionActivaId(null);
                              }}
                              type="button"
                            >
                              {t("Prioridad")}: {t(prioridad.etiqueta)}
                            </button>
                          ))}
                          {FILTROS_RAPIDOS.map((filtro) => (
                            <button
                              aria-pressed={filtrosRapidos.includes(filtro.id)}
                              className={chipFiltro(filtrosRapidos.includes(filtro.id))}
                              key={filtro.id}
                              onClick={() => {
                                setFiltrosRapidos((actuales) => (actuales.includes(filtro.id) ? actuales.filter((f) => f !== filtro.id) : [...actuales, filtro.id]));
                                setLocalizacionActivaId(null);
                              }}
                              title={t(filtro.ayuda)}
                              type="button"
                            >
                              {t(filtro.etiqueta)}
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                    <section className="border-t border-[#D6D3D1]/50 pt-3">
                <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Técnicos y logísticos")}</p>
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
                  <label className="flex h-8 w-[130px] items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]">
                    <Zap size={12} className="shrink-0 text-[#7D5A30]" />
                    <span className="shrink-0 text-[11px]">{t("Mín.")}</span>
                    <input
                      aria-label={t("Potencia eléctrica mínima en kilovatios")}
                      className="w-full min-w-0 bg-transparent text-[11px] text-[#111111] outline-none placeholder:text-[#6B6962]"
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
                    <span className="text-[10px] text-[#6B6962]">kW</span>
                  </label>
                  <label className="flex h-8 w-[142px] items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[#6B6962] focus-within:border-[#14362B]" title={t("Las localizaciones sin gálibo medido se mantienen")}>
                    <Route size={12} className="shrink-0 text-[#7D5A30]" />
                    <span className="shrink-0 text-[11px]">{t("Gálibo")}</span>
                    <input
                      aria-label={t("Gálibo mínimo en metros")}
                      className="w-full min-w-0 bg-transparent text-[11px] text-[#111111] outline-none placeholder:text-[#6B6962]"
                      min="0"
                      onChange={(event) => {
                        setGaliboMinimo(event.target.value);
                        setLocalizacionActivaId(null);
                      }}
                      placeholder="m"
                      step="0.1"
                      type="number"
                      value={galiboMinimo}
                    />
                    <span className="text-[10px] text-[#6B6962]">m</span>
                  </label>
                </div>
                {!ocultarInterno && (
                  <>
                    <p className="mb-1.5 mt-3 border-t border-[#D6D3D1]/50 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Permiso de rodaje")}</p>
                    <div aria-label={t("Permiso de rodaje")} className="flex flex-wrap gap-1.5" data-filtro="permiso" role="group">
                      {PERMISO_FILTROS.map((filtro) => (
                        <button
                          aria-pressed={filtroPermisos.includes(filtro.id)}
                          className={chipFiltro(filtroPermisos.includes(filtro.id))}
                          key={filtro.id}
                          onClick={() => {
                            setFiltroPermisos((actuales) => (actuales.includes(filtro.id) ? actuales.filter((p) => p !== filtro.id) : [...actuales, filtro.id]));
                            setLocalizacionActivaId(null);
                          }}
                          title={t(filtro.ayuda)}
                          type="button"
                        >
                          {t(filtro.etiqueta)}
                        </button>
                      ))}
                    </div>
                    <p className="mb-1.5 mt-3 border-t border-[#D6D3D1]/50 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Época y anacronismos")}</p>
                    <div aria-label={t("Época y anacronismos")} className="flex flex-wrap gap-1.5" data-filtro="epoca" role="group">
                      {FILTROS_EPOCA.map((filtro) => (
                        <button
                          aria-pressed={filtroEpoca.includes(filtro.id)}
                          className={chipFiltro(filtroEpoca.includes(filtro.id))}
                          key={filtro.id}
                          onClick={() => {
                            setFiltroEpoca((actuales) => (actuales.includes(filtro.id) ? actuales.filter((f) => f !== filtro.id) : [...actuales, filtro.id]));
                            setLocalizacionActivaId(null);
                          }}
                          type="button"
                        >
                          {t(filtro.etiqueta)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <p className="mb-1.5 mt-3 border-t border-[#D6D3D1]/50 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Verificación por departamento")}</p>
                <div aria-label={t("Grado de verificación técnica")} className="flex flex-wrap gap-1.5" data-filtro="verificacion" role="group">
                  {NIVELES_VERIFICACION.map((nivel) => (
                    <button
                      aria-pressed={filtroVerificacion.includes(nivel.id)}
                      className={chipFiltro(filtroVerificacion.includes(nivel.id))}
                      key={nivel.id}
                      onClick={() => {
                        setFiltroVerificacion((actuales) => (actuales.includes(nivel.id) ? actuales.filter((n) => n !== nivel.id) : [...actuales, nivel.id]));
                        setLocalizacionActivaId(null);
                      }}
                      title={t(nivel.etiqueta)}
                      type="button"
                    >
                      {t(nivel.corta.split(" / ")[0].charAt(0) + nivel.corta.split(" / ")[0].slice(1).toLowerCase())}
                    </button>
                  ))}
                </div>
                <div aria-label={t("Departamentos")} className="mt-1.5 flex flex-wrap gap-1.5" data-filtro="departamento" role="group">
                  {DEPARTAMENTOS_SCOUTING.map((departamento) => (
                    <button
                      aria-pressed={filtroDepartamentos.includes(departamento)}
                      className={chipFiltro(filtroDepartamentos.includes(departamento))}
                      key={departamento}
                      onClick={() => {
                        setFiltroDepartamentos((actuales) => (actuales.includes(departamento) ? actuales.filter((d) => d !== departamento) : [...actuales, departamento]));
                        setLocalizacionActivaId(null);
                      }}
                      type="button"
                    >
                      {t(departamento)}
                    </button>
                  ))}
                </div>
                <p className="mb-1.5 mt-3 border-t border-[#D6D3D1]/50 pt-2.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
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
                    </section>
                    {!escritorio && vista !== "galeria" && vista !== "comparador" && (
                      <section className="border-t border-[#D6D3D1]/50 pt-3">
                        <ListaOpciones etiqueta="Encuadre" onChange={(encuadre) => setAjustesMesa({ ...ajustesMesa, encuadre })} opciones={OPCIONES_ENCUADRE} valor={ajustesMesa.encuadre} />
                      </section>
                    )}
                  </div>
                </PopoverBarra>
                    </>
                  );
                })()}
                {!vistaCliente && (
                  <PopoverBarra
                    abierto={menuVistaMovil}
                    ancho={260}
                    clase="md:hidden"
                    etiqueta={t(OPCIONES_VISTA_MOVIL.find(([id]) => id === vista)?.[1] ?? "Lista")}
                    etiquetaAccesible={`${t("Vista")}: ${t(OPCIONES_VISTA_MOVIL.find(([id]) => id === vista)?.[1] ?? "Lista")}`}
                    icono={<LayoutDashboard aria-hidden="true" size={13} />}
                    onAbiertoChange={setMenuVistaMovil}
                  >
                    <ListaOpciones
                      etiqueta="Vista"
                      onChange={(id) => {
                        setMenuVistaMovil(false);
                        elegirVista(id);
                      }}
                      opciones={OPCIONES_VISTA_MOVIL.filter(([id]) => !ocultarInterno || id !== "tablero")}
                      valor={OPCIONES_VISTA_MOVIL.find(([id]) => id === vista)?.[0] ?? "dividida"}
                    />
                  </PopoverBarra>
                )}
                {(vista === "galeria" || vista === "comparador") && (
                  // Controles de cámara y luz: en pantallas medias forman una segunda fila ordenada (no un salto accidental); con espacio, siguen en la misma línea.
                  <div className="flex flex-wrap items-center gap-2 max-xl:w-full max-xl:border-t max-xl:border-[#E7E5E0] max-xl:pt-2 xl:contents">
                    <BarraControlesMesa ajustes={ajustesMesa} onChange={setAjustesMesa} />
                    {vista === "galeria" && (
                      <button aria-pressed={mesaContacto} className="cine-chip cine-mono uppercase tracking-[0.1em]" onClick={() => setMesaContacto((actual) => !actual)} title={t("Hoja de contactos 35 mm")} type="button">
                        <Film size={12} /> {t("Contactos 35 mm")}
                      </button>
                    )}
                  </div>
                )}
                {vista !== "galeria" && vista !== "comparador" && vista !== "tablero" && vista !== "jornada" && <SelectorEncuadre ajustes={ajustesMesa} clase="max-md:hidden" onChange={setAjustesMesa} />}
                {/* Filtros activos en la misma fila: los que caben y «+N» con el resto */}
                {chipsActivos.length > 0 && (
                  <div aria-label={t("Filtros activos")} className={`filtros-activos flex min-w-0 flex-[1_1_5rem] items-center gap-1.5 ${filtradas.length === 0 && chipsActivos.every((chip) => chip.id === "busqueda") ? "max-md:hidden" : ""}`} role="group">
                    <FilaEtiquetas
                      className="flex min-w-0 flex-1 items-center gap-1.5"
                      etiquetaMas={t("Ver todos los filtros activos")}
                      final={
                        chipsActivos.length > 1 ? (
                          <button
                            className="h-7 shrink-0 rounded-full px-2 text-[11px] font-medium text-[#6B6962] underline-offset-2 transition-all duration-200 hover:text-[#14362B] hover:underline"
                            onClick={quitarTodosLosFiltros}
                            type="button"
                          >
                            {t("Limpiar todo")}
                          </button>
                        ) : undefined
                      }
                      unaLinea
                    >
                      {chipsActivos.map((chip) => (
                        <span
                          className="locamad-chip-filtro flex h-7 max-w-full items-center gap-1 rounded-full border border-[#14362B]/25 bg-white pl-2.5 pr-1 text-[11px] font-semibold text-[#14362B] transition-all duration-200"
                          key={chip.id}
                        >
                          <span className="truncate" title={chip.etiqueta}>{chip.etiqueta}</span>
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
                    </FilaEtiquetas>
                  </div>
                )}
                <span aria-live="polite" className={`indicador-ambito h-8 shrink-0 items-center gap-1.5 text-[12px] font-medium text-[#6B6962] ${buscando ? `flex ${filtradas.length === 0 ? "max-md:hidden" : ""}` : "hidden xl:flex"}`}>
                  {buscando && <LoaderCircle className="animate-spin text-[#14362B]" size={12} />}
                  <span className={buscando ? "hidden sm:inline" : "sr-only"}>
                    {ambitoBusqueda === "todo"
                      ? "Catálogo + internet"
                      : ambitoBusqueda === "internet"
                        ? "Internet"
                        : "Catálogo"}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* En pantallas estrechas no cabe en la barra superior: va bajo los filtros, sin quitar altura al listado. */}
          {compromisoActual && (
            <div className="shrink-0 px-4 pt-3.5 sm:px-5 xl:hidden">
              {/* En el teléfono, en una línea que se despliega al tocarla: deja la pantalla para las tarjetas. */}
              {(() => {
                const Presupuesto = escritorio ? BarraPresupuesto : PresupuestoPlegable;
                return (
                  <Presupuesto
                    compromiso={compromisoActual}
                    guardadoEnProyecto={presupuestoRemoto.guardadoEnProyecto}
                    key={proyectoActivoId}
                    maximo={presupuestosPrevistos[proyectoActivoId] ?? null}
                    onCambiarMaximo={fijarPresupuesto}
                    onDetalle={() => setModalPanelProyecto(true)}
                  />
                );
              })()}
            </div>
          )}

          {vista === "tablero" ? (
            <div className="margen-barra-flotante min-h-[240px] flex-1 overflow-auto px-3 pt-3 sm:px-5 md:flex-none md:overflow-visible">
              <TableroEstados
                editable={puedeGestionar}
                estadoDe={estadoActual}
                gestion={gestionLocal}
                localizaciones={filtradas}
                onAbrirFicha={seleccionarLocalizacion}
                onAviso={setNotificacion}
                onCambiarEstado={(localizacion, estado) => void cambiarEstado(localizacion, estado)}
                onEliminar={(localizacion) => setLocalizacionPorEliminar(localizacion.id)}
              />
            </div>
          ) : vista === "jornada" ? (
            <div className="min-h-[240px] flex-1 md:flex-none">
              <PlanJornada
                catalogo={catalogoJornada}
                editable={puedeGestionar}
                idsProyecto={idsProyectoJornada}
                idsSeleccion={localizacionesSeleccionadas}
                jornadaInicialId={jornadaFoco?.id ?? null}
                bajarAParadas={jornadaFoco?.bajar}
                onBajado={jornadaBajada}
                key={`${proyectoActivoId}-${jornadaFoco?.clave ?? 0}`}
                onAbrirFicha={seleccionarLocalizacion}
                onVerEnMapa={ocultarInterno ? undefined : verJornadaEnMapa}
                onCambiar={(plan) => setRutas((actuales) => ({ ...actuales, [proyectoActivoId]: plan }))}
                onReintentar={syncJornadas.reintentar}
                plan={planActual}
                proyecto={proyectos.find((candidato) => candidato.id === proyectoActivoId)?.nombre ?? "Todos los proyectos"}
                ocultarInterno={ocultarInterno}
                sincronizacion={!sincronizacionRemotaActiva ? "local" : syncJornadas.fallo ? "error" : "activa"}
              />
            </div>
          ) : vista === "comparador" ? (
            <div className="margen-barra-flotante min-h-[240px] flex-1 overflow-y-auto px-4 pt-4 sm:px-5 md:flex-none md:overflow-visible">
              <ComparadorCaraACara
                ajustes={ajustesMesa}
                candidatas={filtradas}
                columnas={columnasComparador}
                datosDe={datosComparador}
                etiquetaEstado={(estado) => t(estadoLabel[estado] ?? estado)}
                gestion={gestionLocal}
                onAbrirFicha={seleccionarLocalizacion}
                onAmpliar={(id, indice) => setVisor({ id, indice })}
                onCambiar={(ids) => setComparacion({ seleccion: claveSeleccion, ids })}
                ocultarInterno={ocultarInterno}
                onEstado={marcarDesdeComparador}
                onUsarSeleccion={
                  comparacion?.seleccion === claveSeleccion && localizacionesSeleccionadas.length > 0 ? () => setComparacion(null) : null
                }
                puedeGestionar={puedeGestionarReal}
                relleno={(localizacion) => <PortadaSinFoto categoria={localizacion.tipoEspacio} latitud={localizacion.latitud} longitud={localizacion.longitud} nombre={localizacion.nombre} />}
              />
            </div>
          ) : (
          <div aria-label={t("Resultados de localizaciones")} className="margen-barra-flotante min-h-[240px] flex-1 overflow-y-auto px-4 pt-4 max-md:has-[[data-catalogo-vacio]]:flex max-md:has-[[data-catalogo-vacio]]:flex-col sm:px-5 md:flex-none md:overflow-visible">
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
                  <p className="mt-2 text-xs text-[#5D645B]">{t("No hay lugares encontrados en internet.")}</p>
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
                          <p className="mt-0.5 text-[11px] leading-4 text-[#5D645B]">{lugar.direccion}</p>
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
                              claseCatastro="text-[11px] font-medium text-[#5D645B] underline underline-offset-2 hover:text-[#14362B]"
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
                  className="mt-2 inline-flex items-center gap-1 text-[10px] text-[#5D645B] underline underline-offset-2"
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
                <p className="text-sm text-[#5D645B]">{t("Escribe en el buscador para ver lugares en internet.")}</p>
              </div>
            )}

            {ambitoBusqueda !== "internet" && (
              filtradas.length === 0 &&
              (ambitoBusqueda === "catalogo" || resultadosInternet.length === 0) ? (
                <div className={`grid min-h-48 place-items-center border border-dashed border-[#cfd5cb] bg-white p-8 text-center max-md:order-first max-md:mb-3 ${buscando ? "md:hidden" : ""}`} data-catalogo-vacio="">
                  <div>
                    <svg aria-hidden="true" className="mx-auto h-16 w-24 text-[#B9B6AD]" fill="none" viewBox="0 0 96 64">
                      <rect height="40" rx="6" stroke="currentColor" strokeWidth="2" width="76" x="10" y="16" />
                      <path d="M10 28h76M24 16l-6 12M42 16l-6 12M60 16l-6 12M78 16l-6 12" stroke="currentColor" strokeWidth="2" />
                      <circle cx="48" cy="44" r="7" stroke="#C27A2C" strokeWidth="2" />
                      <path d="m53 49 7 7" stroke="#C27A2C" strokeLinecap="round" strokeWidth="2" />
                    </svg>
                    <p className="mt-3 text-sm font-medium">{t("No hay resultados")}</p>
                    <p className="mt-1 text-xs text-[#5D645B]">{t(buscando ? "Buscando en internet..." : "Prueba a cambiar los filtros de búsqueda.")}</p>
                    {puedeGestionar && (
                      <button
                        className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white transition-all duration-200 hover:bg-[#0E271F]"
                        onClick={() => setModalNuevaLocalizacion(true)}
                        type="button"
                      >
                        <Plus size={14} /> {t("Nueva localización")}
                      </button>
                    )}
                    <button
                      className="mt-3 text-xs font-semibold text-[#14362B] underline underline-offset-2 max-md:mx-auto max-md:mt-1 max-md:flex max-md:min-h-10 max-md:items-center max-md:px-3"
                      onClick={() => {
                        setBusqueda("");
                        setSoloZbedep(false);
                        setLogSinZbedep(false);
                        setGaliboMinimo("");
                        setFiltroVerificacion([]);
                        setFiltroDepartamentos([]);
                        setLogConAgua(false);
                        setSoloBase(false);
                        setFiltroPermisos([]);
                        setFiltroEpoca([]);
      setFiltrosRapidos([]);
      setFiltroPrioridad([]);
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
              ) : vista === "galeria" && mesaContacto ? (
                <MesaDeLuzContacto
                  candidatos={localizacionesSeleccionadas}
                  encuadre={ajustesMesa.encuadre}
                  fichas={filtradas.map((localizacion) => ({
                    id: localizacion.id,
                    nombre: localizacion.nombre,
                    tipo: localizacion.tipoEspacio,
                    fotos: localizacion.fotos.filter((foto) => !esPlaceholder(foto)),
                    notas: ocultarInterno ? [] : leerNotasMesa(gestionLocal[localizacion.id]?.notasMesa),
                    latitud: localizacion.latitud,
                    longitud: localizacion.longitud,
                  }))}
                  onAbrir={abrirInspector}
                  onAmpliar={(id, indice) => setVisor({ id, indice })}
                  onCandidatos={setLocalizacionesSeleccionadas}
                  onEncuadre={(encuadre) => setAjustesMesa((actual) => ({ ...actual, encuadre }))}
                  onNota={
                    puedeGestionar && !ocultarInterno
                      ? (id, nota) => actualizarGestion(id, { notasMesa: alternarNotaMesa(leerNotasMesa(gestionLocal[id]?.notasMesa), nota) })
                      : undefined
                  }
                />
              ) : (
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${vista === "galeria" ? "gap-5 lg:grid-cols-3 2xl:grid-cols-4" : "gap-x-8 gap-y-10 md:grid-cols-1 md:gap-3 min-[118.75rem]:grid-cols-2"}`}>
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
                    const botonAnadirFoto =
                      !portada && puedeGestionar ? (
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
                                                  ) : null;
                    // Acciones rápidas: sobre la foto en la tarjeta grande y dentro del menú «⋯» en la compacta.
                    const accionesTarjeta = ([
                      [
                        "Mesa de Luz",
                        <Film key="mesa" size={14} />,
                        () => {
                          enfocarLocalizacion(localizacion.id);
                          fijarVista("galeria");
                          window.setTimeout(() => document.getElementById(`localizacion-${localizacion.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 200);
                        },
                      ],
                      [
                        "Centrar en mapa",
                        <LocateFixed key="centrar" size={14} />,
                        () => {
                          localizacionEnfocadaRef.current = localizacion.id;
                          setLocalizacionEnfocadaId(localizacion.id);
                          setSolicitudFocoMapa((solicitud) => solicitud + 1);
                          setVistaMovil("mapa");
                        },
                      ],
                      [
                        "Enviar a jornada",
                        <CalendarPlus key="jornada" size={14} />,
                        () => abrirEnvioJornada([localizacion.id]),
                      ],
                      [
                        "Marcar para Dossier/Ruta",
                        seleccionada ? <Check key="marcar" size={14} /> : <ListPlus key="marcar" size={14} />,
                        () =>
                          setLocalizacionesSeleccionadas((seleccionadas) =>
                            seleccionadas.includes(localizacion.id)
                              ? seleccionadas.filter((id) => id !== localizacion.id)
                              : [...seleccionadas, localizacion.id],
                          ),
                      ],
                    ] as const).filter(([etiquetaBoton]) => etiquetaBoton !== "Enviar a jornada" || puedeEnviarAJornada);
                    // Estado (con su menú para cambiarlo): sobre la foto en la tarjeta grande; junto al título en la compacta.
                    const pildoraEstado = ocultarInterno ? null : (
                      <span className={accionesEnMenu ? "relative shrink-0" : "absolute right-2.5 top-2.5"}>
                        {puedeGestionarReal ? (
                          <button
                            aria-expanded={menuEstadoId === localizacion.id}
                            aria-haspopup="menu"
                            aria-label={`Cambiar estado de ${localizacion.nombre}`}
                            className="pildora-estado etiqueta"
                            data-tono={tonoEstadoLocalizacion(estadoActual(localizacion))}
                            onClick={(event) => {
                              event.stopPropagation();
                              setMenuEstadoId((abierto) => (abierto === localizacion.id ? null : localizacion.id));
                            }}
                            type="button"
                          >
                            {t(estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion))}
                            <ChevronDown aria-hidden="true" size={12} />
                          </button>
                        ) : (
                          <span className="pildora-estado etiqueta" data-tono={tonoEstadoLocalizacion(estadoActual(localizacion))}>
                            {t(estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion))}
                          </span>
                        )}
                        {menuEstadoId === localizacion.id && (
                          <span className="absolute right-0 top-full z-20 mt-1.5 flex w-44 flex-col overflow-hidden rounded-lg border border-[#D6D3D1]/70 bg-white p-1 shadow-xl" role="menu">
                            {estadosEditables.map((opcion) => (
                              <button
                                className="flex min-h-9 items-center gap-2 rounded-md px-2 text-left hover:bg-[#F4F1EA]"
                                key={opcion}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void cambiarEstado(localizacion, opcion);
                                }}
                                role="menuitem"
                                type="button"
                              >
                                <span className="etiqueta" data-tono={tonoEstadoLocalizacion(opcion)}>{t(estadoLabel[opcion])}</span>
                                {estadoActual(localizacion) === opcion && <Check aria-hidden="true" className="ml-auto text-[#14362B]" size={14} />}
                              </button>
                            ))}
                          </span>
                        )}
                      </span>
                    );
                    const opcionesMenu: OpcionMenuAcciones[] = [
                      ...(accionesEnMenu
                        ? [
                            {
                              id: "ficha",
                              etiqueta: t("Ver ficha"),
                              icono: <ArrowUpRight aria-hidden="true" size={15} />,
                              alElegir: () => seleccionarLocalizacion(localizacion.id),
                            },
                            ...accionesTarjeta.map(([etiquetaBoton, icono, accion]) => ({
                              id: etiquetaBoton,
                              etiqueta: t(etiquetaBoton === "Marcar para Dossier/Ruta" && seleccionada ? "Quitar del Dossier/Ruta" : etiquetaBoton),
                              icono,
                              alElegir: accion,
                            })),
                            {
                              id: "maps",
                              etiqueta: t("Abrir en Google Maps"),
                              icono: <MapIcon aria-hidden="true" size={15} />,
                              alElegir: () => {
                                window.open(urlGoogleMaps(localizacion), "_blank", "noopener,noreferrer");
                              },
                            },
                            {
                              id: "street-view",
                              etiqueta: "Street View",
                              icono: <Eye aria-hidden="true" size={15} />,
                              alElegir: () => {
                                window.open(urlStreetView(localizacion.latitud, localizacion.longitud), "_blank", "noopener,noreferrer");
                              },
                            },
                            {
                              id: "catastro",
                              etiqueta: t("Sede del Catastro"),
                              icono: <Landmark aria-hidden="true" size={15} />,
                              alElegir: () => {
                                // Primero se copian las coordenadas (con la página aún enfocada) y luego se abre el visor.
                                void navigator.clipboard
                                  ?.writeText(`${localizacion.latitud}, ${localizacion.longitud}`)
                                  .then(() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro."), () => undefined);
                                window.open(URL_VISOR_CATASTRO, "_blank", "noopener,noreferrer");
                              },
                            },
                          ]
                        : []),
                      ...(puedeGestionar
                        ? [
                            {
                              id: "eliminar",
                              etiqueta: t("Eliminar localización"),
                              icono: <Trash2 aria-hidden="true" size={15} />,
                              peligro: true,
                              alElegir: () => setLocalizacionPorEliminar(localizacion.id),
                            },
                          ]
                        : []),
                    ];
                    const menuTarjeta =
                      opcionesMenu.length > 0 ? <MenuAcciones etiqueta={`${t("Más acciones")}: ${localizacion.nombre}`} opciones={opcionesMenu} /> : null;
                    return (
                      <article
                        aria-current={activa ? "true" : undefined}
                        aria-label={`Abrir ficha técnica de ${localizacion.nombre}`}
                        className={`group tarjeta-cine cine-entrada flex w-full scroll-mt-48 cursor-pointer flex-col pb-2 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14362B] ${tarjetasCompactas ? "tarjeta-compacta" : ""} ${menuEstadoId === localizacion.id ? "relative z-30" : ""} ${
                          activa
                            ? "tarjeta-activa"
                            : localizacionResaltadaId === localizacion.id
                              ? "tarjeta-resaltada"
                              : idSobrevolado === localizacion.id
                                ? "tarjeta-sobrevolada"
                                : ""
                        }`}
                        id={`localizacion-${localizacion.id}`}
                        key={localizacion.id}
                        data-seleccionada={seleccionada ? "" : undefined}
                        onClick={() => abrirInspector(localizacion.id)}
                        style={{ "--i": index } as CSSProperties}
                        onMouseEnter={() => setIdSobrevolado(localizacion.id)}
                        onMouseLeave={() => setIdSobrevolado(null)}
                        onFocus={() => setIdSobrevolado(localizacion.id)}
                        onBlur={() => setIdSobrevolado(null)}
                        tabIndex={0}
                      >
                        {/* Fotografía panorámica 16:9 con controles flotantes */}
                        <div className="tarjeta-visor relative">
                          {vista === "galeria" ? (
                            <FotoCinematografica
                              ajustes={ajustesMesa}
                              cinta={<CintaTecnica categoria={localizacion.tipoEspacio} encuadre={ajustesMesa.encuadre} escena={String(index + 1).padStart(2, "0")} leds={ledsTarjeta(localizacion)} />}
                              onAmpliar={vistaCliente ? (indice) => setVisor({ id: localizacion.id, indice }) : undefined}
                              fotos={localizacion.fotos.filter((foto) => !esPlaceholder(foto))}
                              latitud={localizacion.latitud}
                              longitud={localizacion.longitud}
                              nombre={localizacion.nombre}
                              relleno={<PortadaSinFoto categoria={localizacion.tipoEspacio} latitud={localizacion.latitud} longitud={localizacion.longitud} nombre={localizacion.nombre} />}
                            >
                              {botonAnadirFoto}
                            </FotoCinematografica>
                          ) : (
                          (() => {
                            const fotosCard = localizacion.fotos.filter((foto) => !esPlaceholder(foto));
                            const indiceMini = Math.min(miniaturaCard[localizacion.id] ?? 0, Math.max(0, fotosCard.length - 1));
                            const fotoMostrada = fotosCard[indiceMini] ?? portada;
                            const visibleAlHover =
                              "opacity-0 transition-all duration-200 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100";
                            return (
                              <div className="tarjeta-foto-caja cine-visor-caja relative aspect-[3/2] overflow-hidden rounded-2xl bg-[#EDECE8]">
                                {fotoMostrada ? (
                                  <Image
                                    alt={`Foto de ${localizacion.nombre}`}
                                    className="tarjeta-foto object-cover"
                                    fill
                                    key={fotoMostrada}
                                    sizes="(min-width: 1536px) 22vw, (min-width: 1024px) 42vw, (min-width: 640px) 50vw, 100vw"
                                    src={fotoMostrada}
                                    unoptimized
                                  />
                                ) : (
                                  <span className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-105">
                                    <PortadaSinFoto categoria={localizacion.tipoEspacio} latitud={localizacion.latitud} longitud={localizacion.longitud} nombre={localizacion.nombre} />
                                  </span>
                                )}
                                <span aria-hidden="true" className="tarjeta-velo pointer-events-none absolute inset-0" />
                                <span aria-hidden="true" className="cine-reticula" />
                                <VisorEncuadre encuadre={ajustesMesa.encuadre} etiqueta={false} tercios={ajustesMesa.tercios} />
                                <CintaTecnica
                                  categoria={localizacion.tipoEspacio}
                                  encuadre={ajustesMesa.encuadre}
                                  escena={String(index + 1).padStart(2, "0")}
                                  leds={ledsTarjeta(localizacion)}
                                  soloLeds={accionesEnMenu}
                                />
                                {vistaCliente && fotosCard.length > 0 && (
                                  <button
                                    aria-label={`${t("Ampliar fotografía")} · ${localizacion.nombre}`}
                                    className="absolute inset-0 cursor-zoom-in"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setVisor({ id: localizacion.id, indice: indiceMini });
                                    }}
                                    type="button"
                                  />
                                )}
                                {botonAnadirFoto}

                                {!accionesEnMenu && fotosCard.length > 1 && (
                                  <span className={`absolute bottom-9 left-2 z-[3] flex max-w-[60%] gap-1 [@media(pointer:coarse)]:max-w-[88%] ${visibleAlHover}`}>
                                    {fotosCard.slice(0, 5).map((foto, indice) => (
                                      <button
                                        aria-label={`Ver foto ${indice + 1} de ${localizacion.nombre}`}
                                        className={`h-7 w-10 shrink-0 overflow-hidden rounded-md ring-2 transition-all duration-150 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-12 ${
                                          indice === indiceMini ? "ring-white" : "opacity-80 ring-transparent hover:opacity-100 hover:ring-white/70"
                                        }`}
                                        key={`${indice}-${foto.slice(-16)}`}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setMiniaturaCard((actual) => ({ ...actual, [localizacion.id]: indice }));
                                        }}
                                        onMouseEnter={() => setMiniaturaCard((actual) => (actual[localizacion.id] === indice ? actual : { ...actual, [localizacion.id]: indice }))}
                                        type="button"
                                      >
                                        <ImagenSegura alt="" className="size-full object-cover" loading="lazy" src={foto} />
                                      </button>
                                    ))}
                                  </span>
                                )}
                                {accionesEnMenu && fotosCard.length > 1 && (
                                  <span className="tarjeta-puntos">
                                    {fotosCard.slice(0, 5).map((foto, indice) => (
                                      <button
                                        aria-label={`Ver foto ${indice + 1} de ${localizacion.nombre}`}
                                        aria-pressed={indice === indiceMini}
                                        className="tarjeta-punto"
                                        key={`${indice}-${foto.slice(-16)}`}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setMiniaturaCard((actual) => ({ ...actual, [localizacion.id]: indice }));
                                        }}
                                        onMouseEnter={() => setMiniaturaCard((actual) => (actual[localizacion.id] === indice ? actual : { ...actual, [localizacion.id]: indice }))}
                                        type="button"
                                      />
                                    ))}
                                  </span>
                                )}

                                {!accionesEnMenu && (
                                <span className={`absolute right-2 top-1/2 flex -translate-y-1/2 flex-col gap-1.5 ${visibleAlHover}`}>
                                  {accionesTarjeta.map(([etiquetaBoton, icono, accion]) => (
                                    <button
                                      aria-label={t(etiquetaBoton)}
                                      className="grid size-8 place-items-center rounded-[2px] bg-white/90 text-[#14362B] transition-colors duration-200 hover:bg-white [@media(pointer:coarse)]:size-11"
                                      key={etiquetaBoton}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        accion();
                                      }}
                                      title={t(etiquetaBoton)}
                                      type="button"
                                    >
                                      {icono}
                                    </button>
                                  ))}
                                </span>
                                )}
                              </div>
                            );
                          })()
                          )}

                          <label
                            className={`absolute left-2.5 top-2.5 flex h-7 cursor-pointer items-center gap-1.5 rounded-[2px] px-2.5 transition-colors [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:px-3.5 ${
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

                          {!accionesEnMenu && pildoraEstado}
                          {!ocultarInterno && leerPrioridad(gestionLocal[localizacion.id]?.prioridad) && (
                            <span className={accionesEnMenu ? "hidden" : "absolute right-2.5 top-11 z-[3]"}>
                              <InsigniaPrioridad valor={gestionLocal[localizacion.id]?.prioridad} />
                            </span>
                          )}
                        </div>

                        {/* Ficha editorial compacta */}
                        <div className="tarjeta-datos flex flex-1 flex-col pt-4">
                          <div className="tarjeta-cabeza">
                            <p className="tarjeta-meta">
                              <span className="truncate" title={localizacion.direccion || t("Dirección pendiente")}>
                                {[localizacion.distritoBarrio || localizacion.municipio, localizacion.tipoEspacio].filter(Boolean).join(" · ")}
                              </span>
                              <span className="cifra shrink-0 font-semibold text-stone-700">{formatearContador(index + 1, filtradas.length)}</span>
                            </p>
                            {accionesEnMenu && pildoraEstado}
                            {accionesEnMenu && menuTarjeta}
                          </div>
                          <h3 className="tarjeta-titulo mt-1.5 line-clamp-2 font-serif text-[1.65rem] font-normal leading-[1.1] tracking-tight text-[#111111] transition-colors duration-300 group-hover:text-[#14362B]">
                            {localizacion.nombre}
                          </h3>
                          {localizacion.estilo && <p className="tarjeta-estilo mt-1 line-clamp-1 font-serif text-sm italic text-stone-600">{localizacion.estilo}</p>}
                          {/* Franja técnica: rótulo en letra normal; el valor en cifras solo si es un número (kW, gálibo, coordenadas) */}
                          {(() => {
                            const datos = [
                              localizacion.orientacionLuz ? { rotulo: t("Luz"), valor: localizacion.orientacionLuz } : null,
                              formatearPotencia(localizacion.potenciaElectricaKw) ? { rotulo: t("Potencia"), valor: formatearPotencia(localizacion.potenciaElectricaKw) } : null,
                              formatearGalibo(localizacion.galiboCamionesM) ? { rotulo: t("Gálibo"), valor: formatearGalibo(localizacion.galiboCamionesM) } : null,
                              formatearCoordenadas(localizacion.latitud, localizacion.longitud, 3) ? { rotulo: "GPS", valor: formatearCoordenadas(localizacion.latitud, localizacion.longitud, 3) } : null,
                            ].filter((dato): dato is { rotulo: string; valor: string } => dato !== null);
                            return datos.length > 0 ? (
                              <dl aria-label={t("Datos técnicos")} className="tarjeta-tecnica mt-3">
                                {datos.map((dato) => (
                                  <div data-dato={dato.rotulo} key={dato.rotulo}>
                                    <dt>{dato.rotulo}</dt>
                                    <dd className={tieneCifras(dato.valor) ? "cifra" : undefined}>{dato.valor}</dd>
                                  </div>
                                ))}
                              </dl>
                            ) : null;
                          })()}
                          {estaSinUbicar(gestionLocal[localizacion.id]) && (
                            <p className="mt-2 text-[12px] font-medium text-[#8a5a1a]">{t(ETIQUETA_SIN_UBICAR)}</p>
                          )}

                          {/* Insignias de lectura rápida: primero lo urgente (permiso denegado, fuera de plazo); en la tarjeta compacta, una línea y «+N» con el resto */}
                          {(() => {
                            const g = gestionLocal[localizacion.id];
                            let plazoInsignia: ReactElement | null = null;
                            if (!ocultarInterno && g?.fechaRodaje) {
                              const plazo = plazoSegunPermiso(motivoPlazo(localizacion, g), g.fechaRodaje, g, fechaMadridIso());
                              if (plazo.limite && (plazo.estado === "enPlazo" || plazo.estado === "urgente" || plazo.estado === "fuera")) {
                                const limite = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${plazo.limite}T12:00:00Z`));
                                plazoInsignia = (
                                  <span className="insignia-plazo etiqueta" data-tono={TONO_PLAZO[plazo.estado]} title={t("Fecha límite de presentación en el Ayuntamiento")}>
                                    <CalendarClock aria-hidden="true" size={12} /> {t(ETIQUETA_ESTADO_PLAZO[plazo.estado])} · <span className="cifra">{limite}</span>
                                  </span>
                                );
                              }
                            }
                            const jornadas = (jornadasPorLocalizacion.get(localizacion.id) ?? []).slice(0, 2);
                            const etiquetaEstado = t(estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion));
                            const etiquetaAsignacion = asignacionActiva ? t(estadoProyectoLabel[asignacionActiva.estadoScouting] ?? asignacionActiva.estadoScouting) : "";
                            // El estado de la asignación solo se repite si aporta algo distinto al estado de gestión que ya muestra la foto.
                            const mostrarAsignacion = !ocultarInterno && !!asignacionActiva && etiquetaAsignacion.trim().toLowerCase() !== etiquetaEstado.trim().toLowerCase();
                            const hayInsignias =
                              localizacion.esZbedepCentro || localizacion.esZbe || localizacion.espacioBaseProd || !!plazoInsignia || mostrarAsignacion || jornadas.length > 0 ||
                              (!ocultarInterno && (permisoEstadoValido(g?.permisoEstado) || evaluarTramite(g?.tramite).requiereAtencion || !!g?.clienteFeedback?.length)) ||
                              (accionesEnMenu && !ocultarInterno && !!leerPrioridad(g?.prioridad));
                            return hayInsignias ? (
                              <FilaEtiquetas className="tarjeta-insignias mt-2.5" etiqueta={t("Etiquetas técnicas")} ordenar unaLinea={accionesEnMenu}>
                                {accionesEnMenu && !ocultarInterno && <InsigniaPrioridad valor={g?.prioridad} />}
                                {localizacion.esZbedepCentro && <span className="insignia-tec etiqueta" data-tono="zona">ZBEDEP</span>}
                                {localizacion.esZbe && <span className="insignia-tec etiqueta" data-tono="aviso">ZBE</span>}
                                {localizacion.espacioBaseProd && <span className="insignia-tec etiqueta" data-tono="base">{t("Base prod.")}</span>}
                                {!ocultarInterno && permisoEstadoValido(g?.permisoEstado) && <InsigniaPermiso compacta estado={g?.permisoEstado} />}
                                {!ocultarInterno && <InsigniaTramite compacta permisoEstado={g?.permisoEstado} tramite={g?.tramite} />}
                                {!ocultarInterno && <InsigniaValoracion compacta valoraciones={g?.clienteFeedback} />}
                                {plazoInsignia}
                                {mostrarAsignacion && asignacionActiva && (
                                  <span className="insignia-plazo etiqueta" data-tono={tonoEstadoProyecto(asignacionActiva.estadoScouting)}>{etiquetaAsignacion}</span>
                                )}
                                {jornadas.map((jornada) => (
                                  <span className="insignia-tec etiqueta" data-tono="jornada" key={jornada.id} title={t("Está en la hoja de jornada")}>
                                    <CalendarClock aria-hidden="true" size={12} /> <span className="cifra">{jornada.fecha.split("-").reverse().join("/")}</span>
                                    {jornada.titulo ? ` · ${jornada.titulo}` : ""}
                                  </span>
                                ))}
                              </FilaEtiquetas>
                            ) : null;
                          })()}

                          {/* Verificación y departamentos: una sola línea tenue, sin competir con las insignias */}
                          {(() => {
                            const departamentos = gestionLocal[localizacion.id]?.departamentos ?? [];
                            const IconoVerificacion = verificacion.id === "verificado" ? CircleCheck : verificacion.id === "visitado" ? CircleDot : CircleDashed;
                            return (
                              <p aria-label={t("Verificación por departamentos")} className="tarjeta-verificacion mt-2.5">
                                <span className="tarjeta-verificacion-nivel" data-nivel={verificacion.id} title={t(verificacion.etiqueta)}>
                                  <IconoVerificacion aria-hidden="true" size={13} />
                                  {enLetraNormal(t(verificacion.corta))}
                                </span>
                                {departamentos.length > 0 && <span className="tarjeta-verificacion-deptos">{departamentos.map((departamento) => t(departamento)).join(" · ")}</span>}
                              </p>
                            );
                          })()}

                          {baseCercana && (
                            <p className="tarjeta-base mt-2 flex min-w-0 items-center gap-1.5 text-[11px] text-stone-600">
                              <Route aria-hidden="true" size={12} className="shrink-0" />
                              <span className="truncate" title={baseCercana}>{baseCercana}</span>
                            </p>
                          )}

                          {/* Pie: accesos a cartografía y ficha. En la tarjeta compacta todo esto vive en el menú «⋯» */}
                          {!tarjetasCompactas && (
                            <div className="mt-auto flex items-center gap-1 pt-4">
                              {!accionesEnMenu && (
                                <EnlacesMapa
                                  claseCatastro="boton boton-discreto boton-icono"
                                  claseEnlace="boton boton-discreto boton-icono"
                                  compacto
                                  lugar={localizacion}
                                  onCatastro={() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
                                />
                              )}
                              <button
                                className="boton boton-secundario ml-auto"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  seleccionarLocalizacion(localizacion.id);
                                }}
                                type="button"
                              >
                                {t("Ver ficha")} <ArrowUpRight aria-hidden="true" size={15} />
                              </button>
                              {!accionesEnMenu && menuTarjeta}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            )}
          </div>
          )}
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
            <span className="text-[10px] text-[#6B6962]">{puedeGestionarReal ? t("Copias JSON en Herramientas") : ""}</span>
            {puedeGestionarReal && !edicionBloqueada && (
              <button
                className="text-[10px] font-medium text-[#5D645B] underline-offset-2 transition-colors hover:text-[#a33c32] hover:underline"
                onClick={restaurarCatalogoOriginal}
                type="button"
              >
                {t("Restaurar catálogo original")}
              </button>
            )}
          </div>
        </section>

        {/* Sección de Mapa: Visible en desktop o si en móvil se pulsa 'Mapa' */}
        <section aria-label={t("Mapa de localizaciones")} className={`${vistaMovil === "mapa" ? "flex" : "hidden"} ${vista === "galeria" || vista === "comparador" || vista === "jornada" || vista === "tablero" ? "md:hidden" : "md:flex"} relative h-[calc(100vh-64px-4rem-env(safe-area-inset-bottom,0px))] min-h-0 flex-col overflow-hidden bg-[#EDECE8] md:h-full`}>
          {/* Indicador superior del mapa */}
          <div className="mapa-indicador absolute left-4 top-4 z-[400] flex items-center gap-2 border border-[#dfe2db] bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur-sm sm:left-6 sm:top-6">
            <span className="size-2 rounded-full bg-[#4b8c68]" />
            <span className="text-xs font-semibold">{filtradas.length} localizaciones</span>
            <span className="mx-1 h-3 border-l border-[#dfe2db]" />
            <span className="text-[10px] text-[#5D645B]">Madrid</span>
            {conoSolar && !localizacionActivaId && (
              <button className="ml-1 border-l border-[#dfe2db] pl-2 text-[11px] font-semibold text-[#8a6410]" onClick={() => setConoSolar(null)} type="button">
                {t("Sol")} {conoSolar.hora} · {t("Quitar")}
              </button>
            )}
          </div>

          {/* Botones flotantes de campo sobre el mapa (GPS y cámara rápida) */}
          <div className="mapa-flotantes-derecha absolute right-4 bottom-6 md:bottom-auto md:top-6 z-[400] flex flex-col gap-2.5">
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

          <div className="min-h-0 w-full flex-1 overflow-hidden p-0 md:p-6">
            <MapaLocalizacionesCliente
              activeId={localizacionActivaId}
              focusedId={localizacionEnfocadaId}
              hoverId={idSobrevolado}
              onHover={setIdSobrevolado}
              focusRequest={solicitudFocoMapa}
              items={elementosMapa}
              onSelect={seleccionarLocalizacion}
              onPinSelect={seleccionarPinMapa}
              herramientasPro={!ocultarInterno}
              onEnviarAJornada={puedeEnviarAJornada ? (id) => abrirEnvioJornada([id]) : undefined}
              rutaIds={rutaMapa}
              rutasDisponibles={rutasDelMapa}
              rutaSolicitada={rutaSolicitada}
              territorio={filtroTerritorio}
              onTerritorio={aplicarTerritorio}
              capasAbiertas={false}
              fichaFlotante={!(datosInspector && !localizacionActiva)}
              solarCone={conoSolar && (!localizacionActivaId || conoSolar.id === localizacionActivaId) ? conoSolar : null}
              croquis={croquisMapa}
              onCroquisMover={moverPuntoCroquis}
            />
          </div>
        </section>
      </main>

      {/* Ficha de localización: estudio fotográfico a la izquierda y pestañas técnico-artísticas a la derecha. */}
      {localizacionActiva && (() => {
        // Menú «⋯» de la ficha (el mismo en la barra del móvil y junto al título en escritorio).
        const opcionesFicha: OpcionMenuAcciones[] = [
          { id: "camara", etiqueta: t("Hacer foto en campo"), icono: <Camera aria-hidden="true" size={15} />, alElegir: () => camaraInputRef.current?.click() },
          // Se imprime cuando el menú ya se ha cerrado.
          { id: "imprimir", etiqueta: t("Imprimir ficha"), icono: <Printer aria-hidden="true" size={15} />, alElegir: () => void window.setTimeout(() => window.print(), 60) },
          ...(puedeGestionar && asistenteIA.config && !vistaCliente && localizacionActiva.fotos.some((foto) => !esPlaceholder(foto))
            ? [
                {
                  id: "analizar",
                  etiqueta: t("Analizar fotos con IA"),
                  icono: <Sparkles aria-hidden="true" size={15} />,
                  alElegir: () => {
                    setPestanaFormulario("C");
                    setLocalizacionEditando(localizacionActiva);
                  },
                },
              ]
            : []),
          ...(puedeGestionar && !ocultarInterno
            ? [
                {
                  id: "duplicar",
                  etiqueta: t("Duplicar como sub-set"),
                  icono: <Copy aria-hidden="true" size={15} />,
                  deshabilitada: guardandoFormulario,
                  alElegir: () => void duplicarComoSubset(localizacionActiva),
                },
              ]
            : []),
          ...(puedeGestionar
            ? [
                {
                  id: "eliminar",
                  etiqueta: t("Eliminar localización"),
                  icono: <Trash2 aria-hidden="true" size={15} />,
                  peligro: true,
                  alElegir: () => setLocalizacionPorEliminar(localizacionActiva.id),
                },
              ]
            : []),
        ];
        return (
        <div className="locamad-detail-overlay fixed inset-0 z-[1000] flex bg-[#0E1A15]/55 backdrop-blur-[2px] md:p-3" role="presentation">
          <button
            className="locamad-no-print absolute inset-0 hidden size-full cursor-default md:block"
            aria-label={t("Cerrar ficha")}
            onClick={() => setLocalizacionActivaId(null)}
            tabIndex={-1}
            type="button"
          />
          <aside
            aria-labelledby="ficha-titulo"
            aria-modal="true"
            className="locamad-detail-panel es-ficha ficha-interna relative z-10 flex size-full min-h-0 flex-col overflow-y-auto overscroll-contain bg-white shadow-xl md:rounded-2xl lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(420px,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
            role="dialog"
          >
            {/* Móvil y tableta: una barra con volver, el nombre y «⋯». En escritorio, «⋯» y cerrar van junto al título. */}
            <div className="ficha-barra locamad-no-print lg:hidden" data-ficha-barra="">
              <button aria-label={t("Volver")} className="boton boton-discreto boton-icono" onClick={() => setLocalizacionActivaId(null)} type="button">
                <ArrowLeft aria-hidden="true" size={20} />
              </button>
              <p aria-hidden="true" className="ficha-barra-nombre">{localizacionActiva.nombre}</p>
              <MenuAcciones opciones={opcionesFicha} />
            </div>
            <div className="es-columna-foto shrink-0">
              <EstudioFotografico
                ajustada
                acciones={
                  puedeGestionar && fotosDeFicha.length > 0 ? (
                    <button disabled={subiendoFotoId === localizacionActiva.id} onClick={() => abrirSubidaFoto(localizacionActiva.id)} type="button">
                      {subiendoFotoId === localizacionActiva.id ? <LoaderCircle className="animate-spin" size={13} /> : <ImagePlus size={13} />}
                      <span className="es-largo">{t("Cambiar portada")}</span>
                      <span aria-hidden="true" className="es-corto">
                        {t("Portada")}
                      </span>
                    </button>
                  ) : null
                }
                anotaciones={anotacionesDeFicha(localizacionActiva.id)}
                fotos={fotosDeFicha}
                key={localizacionActiva.id}
                onAmpliar={(indice) => setVisor({ id: localizacionActiva.id, indice })}
                onAnotar={puedeGestionar ? (foto, lista) => guardarAnotaciones(localizacionActiva.id, foto, lista) : undefined}
                pies={leyendasDe(localizacionActiva.id)}
                titulo={localizacionActiva.nombre}
                vacio={
                  <>
                    <div className="relative mx-auto mb-3 aspect-video w-full max-w-xl overflow-hidden rounded-xl">
                      <PortadaSinFoto categoria={localizacionActiva.tipoEspacio} grande latitud={localizacionActiva.latitud} longitud={localizacionActiva.longitud} nombre={localizacionActiva.nombre} />
                    </div>
                    <p>{localizacionActiva.tipoEspacio} · {t("Pendiente de foto")}</p>
                    {puedeGestionar && (
                      <button className="es-boton-principal" onClick={() => abrirSubidaFoto(localizacionActiva.id)} type="button">
                        <ImagePlus size={14} /> {t("Añadir fotografía")}
                      </button>
                    )}
                  </>
                }
              />
            </div>
            <div className="es-columna-info min-w-0 shrink-0 bg-white lg:min-h-0 lg:shrink lg:overflow-y-auto lg:overscroll-contain">
            {/* Página de monografía: número de archivo, título grande y panorámica */}
            <div className="ficha-cabecera shrink-0 bg-white px-5 pb-3 pt-4 sm:px-7 print:bg-white">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12.5px] text-stone-600">
                  <span className="font-semibold text-[#111111]">{t("Archivo")} <span className="cifra">{formatearContador(Math.max(0, filtradas.findIndex((item) => item.id === localizacionActiva.id)) + 1, filtradas.length)}</span></span> · {localizacionActiva.municipio || "Madrid"} · {localizacionActiva.tipoEspacio}
                </p>
                <div className="locamad-no-print flex shrink-0 items-center gap-1">
                  {ocultarInterno ? null : puedeGestionarReal ? (
                    <label className="relative inline-flex">
                      <select
                        aria-label={t("Estado de la localización")}
                        className="etiqueta etiqueta-control cursor-pointer appearance-none"
                        data-tono={tonoEstadoLocalizacion(estadoActual(localizacionActiva))}
                        onChange={(event) => void cambiarEstado(localizacionActiva, event.target.value)}
                        value={estadoActual(localizacionActiva)}
                      >
                        {(estadosEditables as readonly string[]).includes(estadoActual(localizacionActiva))
                          ? null
                          : <option value={estadoActual(localizacionActiva)}>{t(estadoLabel[estadoActual(localizacionActiva)] ?? estadoActual(localizacionActiva))}</option>}
                        {estadosEditables.map((opcion) => (
                          <option key={opcion} value={opcion}>{t(estadoLabel[opcion])}</option>
                        ))}
                      </select>
                      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-70" size={14} />
                    </label>
                  ) : (
                    <span className="etiqueta" data-tono={tonoEstadoLocalizacion(estadoActual(localizacionActiva))}>
                      {t(estadoLabel[estadoActual(localizacionActiva)] ?? estadoActual(localizacionActiva))}
                    </span>
                  )}
                  <div className="hidden items-center lg:flex">
                    <MenuAcciones opciones={opcionesFicha} />
                    <button
                      aria-label={t("Cerrar ficha")}
                      className="boton boton-discreto boton-icono"
                      onClick={() => setLocalizacionActivaId(null)}
                      title="Esc"
                      type="button"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <h2 className="mt-2 font-serif text-3xl font-normal leading-[1.06] tracking-tight text-[#111111] sm:text-4xl" id="ficha-titulo">
                {localizacionActiva.nombre}
              </h2>
              <button
                className="group/dir mt-1.5 flex max-w-full items-center gap-1.5 text-left font-serif text-[15px] italic leading-6 text-stone-600 transition-colors hover:text-[#111111]"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText([localizacionActiva.direccion, localizacionActiva.distritoBarrio || localizacionActiva.municipio].filter(Boolean).join(", "));
                    setNotificacion("Dirección copiada.");
                  } catch {
                    setNotificacion("No se pudo copiar la dirección.");
                  }
                }}
                title={t("Copiar dirección")}
                type="button"
              >
                <span className="truncate">
                  {[localizacionActiva.direccion || t("Dirección pendiente"), localizacionActiva.distritoBarrio || localizacionActiva.municipio].filter(Boolean).join(", ")}
                </span>
                <ClipboardCopy className="shrink-0 opacity-50 transition-opacity group-hover/dir:opacity-100" size={12} />
              </button>
              {fichaSinUbicar ? (
                <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#8a6410]" data-sin-ubicar>
                  <MapPin aria-hidden="true" size={12} /> {t(ETIQUETA_SIN_UBICAR)}
                  {puedeGestionar && <span className="font-normal text-stone-500">· {t("Edita la ficha para ubicarla.")}</span>}
                </p>
              ) : (
                Number.isFinite(localizacionActiva.latitud) &&
                Number.isFinite(localizacionActiva.longitud) && (
                  <p className="sr-only">
                    {localizacionActiva.latitud.toFixed(5)}, {localizacionActiva.longitud.toFixed(5)}
                  </p>
                )
              )}
              {(() => {
                const g = gestionLocal[localizacionActiva.id];
                const datos = [
                  !fichaSinUbicar && formatearCoordenadas(localizacionActiva.latitud, localizacionActiva.longitud, 5) ? { rotulo: t("Coordenadas"), valor: formatearCoordenadas(localizacionActiva.latitud, localizacionActiva.longitud, 5) } : null,
                  formatearPotencia(localizacionActiva.potenciaElectricaKw) ? { rotulo: t("Potencia"), valor: formatearPotencia(localizacionActiva.potenciaElectricaKw) } : null,
                  formatearGalibo(localizacionActiva.galiboCamionesM) ? { rotulo: t("Gálibo"), valor: formatearGalibo(localizacionActiva.galiboCamionesM) } : null,
                  localizacionActiva.orientacionLuz ? { rotulo: t("Luz"), valor: localizacionActiva.orientacionLuz } : null,
                  g?.fechaRodaje && !ocultarInterno ? { rotulo: t("Rodaje"), valor: g.fechaRodaje.split("-").reverse().join("/") } : null,
                ].filter((dato): dato is { rotulo: string; valor: string } => dato !== null);
                return datos.length > 0 ? (
                  <dl aria-label={t("Datos técnicos")} className="ficha-tecnica">
                    {datos.map((dato) => (
                      <div key={dato.rotulo}>
                        <dt>{dato.rotulo}</dt>
                        <dd className={tieneCifras(dato.valor) ? "cifra" : undefined}>{dato.valor}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null;
              })()}
              {/* Lo urgente primero y, si no cabe, «+N» con el resto. */}
              <FilaEtiquetas className="mt-3 flex flex-wrap gap-1.5 empty:hidden" etiqueta={t("Estado y avisos")} ordenar unaLinea>
                <AvisosEntorno diagnostico={diagnosticoEntorno(localizacionActiva, gestionLocal[localizacionActiva.id]?.parquePatrimonio)} soloAlertas />
                {localizacionActiva.esZbe && <span className="etiqueta" data-tono="aviso">{t("ZBE Madrid")}</span>}
                {!ocultarInterno && permisoEstadoValido(gestionLocal[localizacionActiva.id]?.permisoEstado) && (
                  <InsigniaPermiso estado={gestionLocal[localizacionActiva.id]?.permisoEstado} />
                )}
                {!ocultarInterno && <InsigniaTramite permisoEstado={gestionLocal[localizacionActiva.id]?.permisoEstado} tramite={gestionLocal[localizacionActiva.id]?.tramite} />}
                {!ocultarInterno && <InsigniaValoracion valoraciones={gestionLocal[localizacionActiva.id]?.clienteFeedback} />}
                <BadgesSemaforo gestion={gestionLocal[localizacionActiva.id]} />
              </FilaEtiquetas>
            </div>

            {/* Acciones: cuatro botones como mucho; lo demás, en «Documentos» y en «⋯» */}
            <div className="ficha-acciones locamad-no-print shrink-0 border-b border-[#D6D3D1]/50 bg-white px-5 pb-4 pt-1 sm:px-7">
              {puedeGestionar && (
                <button
                  className="boton boton-principal"
                  onClick={() => {
                    setPestanaFormulario("A");
                    setLocalizacionEditando(localizacionActiva);
                  }}
                  title={t("Editar localización")}
                  type="button"
                >
                  <Pencil size={15} /> {t("Editar")}
                </button>
              )}
              {puedeEnviarAJornada && (
                <button
                  className="boton boton-secundario"
                  onClick={() => abrirEnvioJornada([localizacionActiva.id])}
                  title={t("Añade la localización a una hoja de jornada")}
                  type="button"
                >
                  <CalendarPlus aria-hidden="true" size={15} /> {t("Enviar a jornada")}
                </button>
              )}
              <button
                className="boton boton-secundario"
                onClick={() => abrirDossierDe([localizacionActiva.id])}
                title={t("Vista previa del dossier de scouting")}
                type="button"
              >
                <Printer aria-hidden="true" size={15} /> {t("Dossier PDF")}
              </button>
              {!ocultarInterno && <MenuAcciones icono={<FileText aria-hidden="true" size={15} />} opciones={opcionesDocumentos} texto={t("Documentos")} />}
            </div>

            <div className="ficha-cuerpo px-5 pb-10 sm:px-7" id="ficha-secciones">
              <div aria-label={t("Secciones de la ficha")} className="ficha-bloques locamad-no-print sticky top-0 z-20 -mx-5 flex gap-0.5 overflow-x-auto border-b border-[#D6D3D1]/50 bg-white/95 px-5 backdrop-blur-md sm:-mx-7 sm:px-7" role="tablist">
                {PESTANAS_FICHA.filter(({ interna }) => !(interna && ocultarInterno)).map(({ id, etiqueta, corta, icono: Icono }, posicion) => (
                  <button
                    aria-controls={`ficha-panel-${id}`}
                    aria-selected={pestanaFichaActual === id}
                    className="ficha-bloque"
                    data-activo={pestanaFichaActual === id}
                    id={`ficha-tab-${id}`}
                    key={id}
                    onClick={(evento) => {
                      elegirPestanaFicha(id);
                      // La barra solo se desplaza en horizontal: centra la pestaña elegida.
                      const pestana = evento.currentTarget;
                      pestana.parentElement?.scrollTo({ left: pestana.offsetLeft - (pestana.parentElement.clientWidth - pestana.offsetWidth) / 2, behavior: "smooth" });
                    }}
                    onKeyDown={(evento) => {
                      const destino = siguienteBloque(pestanaFichaActual, evento.key, ocultarInterno);
                      if (!destino) return;
                      evento.preventDefault();
                      elegirPestanaFicha(destino);
                      document.getElementById(`ficha-tab-${destino}`)?.focus({ preventScroll: true });
                    }}
                    role="tab"
                    tabIndex={pestanaFichaActual === id ? 0 : -1}
                    title={t(etiqueta)}
                    type="button"
                  >
                    <span aria-hidden="true" className="ficha-bloque-num">{String(posicion + 1).padStart(2, "0")}</span>
                    <Icono aria-hidden="true" className="ficha-bloque-icono" size={13} />
                    <span className="ficha-bloque-texto">
                      <span className="ficha-bloque-largo">{t(etiqueta)}</span>
                      <span className="ficha-bloque-corto">{t(corta)}</span>
                    </span>
                  </button>
                ))}
              </div>

              <div
                aria-labelledby="ficha-tab-visual"
                className={`${pestanaFichaActual === "visual" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-visual"
                role="tabpanel"
              >
                {!ocultarInterno && gestionLocal[localizacionActiva.id]?.clienteFeedback?.length ? (
                  <div>
                    <ValoracionRecibida valoraciones={gestionLocal[localizacionActiva.id]?.clienteFeedback} />
                  </div>
                ) : null}
                {(() => {
                  // Invitados de consulta (y lo compartido desde otro espacio): pueden valorar, sin ver las valoraciones ajenas.
                  const consulta = !vistaCliente && supabaseConfigurado && (!puedeGestionarReal || !escribeEnEspacio(espacioPropio, localizacionActiva.id));
                  const canal = canalValoracion(localizacionActiva.id);
                  return consulta && canal.envio ? (
                    <div>
                      <SelectorValoracion canal={canal} firmante={usuario?.nombre} key={`${canal.proyecto}-${localizacionActiva.id}`} localizacionId={localizacionActiva.id} nombre={localizacionActiva.nombre} />
                    </div>
                  ) : null;
                })()}
                {gestionLocal[localizacionActiva.id]?.notaArte?.trim() && (
                  <section className="border-l-2 border-[#A0784A] pl-4">
                    <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Dirección y arte")}</h3>
                    <p className="mt-1.5 whitespace-pre-wrap font-serif text-base italic leading-7 text-[#111111]">{gestionLocal[localizacionActiva.id]?.notaArte}</p>
                  </section>
                )}

                {!ocultarInterno && (
                  <SecuenciasLocalizacion
                    editable={puedeGestionar}
                    key={`secuencias-${localizacionActiva.id}`}
                    onCambiar={(secuencias) => actualizarGestion(localizacionActiva.id, { secuencias })}
                    prefijo={`ficha-secuencias-${localizacionActiva.id}`}
                    secuencias={leerSecuencias(gestionLocal[localizacionActiva.id]?.secuencias)}
                  />
                )}

                <EstudioSolar
                  estimada={orientacionDe(localizacionActiva).estimada}
                  fechaPrevista={gestionLocal[localizacionActiva.id]?.fechaRodaje}
                  horaPrevista={gestionLocal[localizacionActiva.id]?.horaLuz}
                  key={localizacionActiva.id}
                  latitud={localizacionActiva.latitud}
                  longitud={localizacionActiva.longitud}
                  nombre={localizacionActiva.nombre}
                  onAnadirANotas={
                    ocultarInterno
                      ? undefined
                      : (texto) => {
                          setAnexoNota({ id: localizacionActiva.id, n: Date.now(), texto });
                          setNotificacion("Datos de luz añadidos a las notas de scouting.");
                        }
                  }
                  onGuardarPrevision={
                    puedeGestionar
                      ? (fecha, hora) => {
                          actualizarGestion(localizacionActiva.id, { fechaRodaje: fecha, horaLuz: hora });
                          setNotificacion("Previsión de rodaje guardada.");
                        }
                      : undefined
                  }
                  onOrientacion={puedeGestionar ? (orientacionFachada) => actualizarGestion(localizacionActiva.id, { orientacionFachada }) : undefined}
                  onVerEnMapa={fichaSinUbicar ? undefined : (azimut, elevacion, hora, rumbos) => verSolEnMapa({ id: localizacionActiva.id, azimut, elevacion, hora, salida: rumbos?.salida, puesta: rumbos?.puesta })}
                  orientacion={orientacionDe(localizacionActiva).id}
                />

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Luz y sonido")}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Detail icon={<Sun size={14} />} label={t("Orientación solar")} value={localizacionActiva.orientacionLuz} />
                    <Detail icon={<Volume2 size={14} />} label={t("Nivel de ruido")} value={localizacionActiva.nivelRuidoDb != null ? `${localizacionActiva.nivelRuidoDb} dB` : null} />
                  </dl>
                  {!fichaSinUbicar && (
                    <div className="locamad-no-print mt-3 flex flex-wrap gap-2">
                      <a
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                        href={`https://www.sunsurveyor.com/?latitude=${localizacionActiva.latitud}&longitude=${localizacionActiva.longitud}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <ExternalLink size={12} /> Sun Surveyor
                      </a>
                      <a
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                        href={`https://app.photoephemeris.com/?ll=${localizacionActiva.latitud},${localizacionActiva.longitud}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <ExternalLink size={12} /> Calcular luz solar
                      </a>
                      <a
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                        href={`https://www.google.com/maps/@?api=1&map_action=map&center=${localizacionActiva.latitud},${localizacionActiva.longitud}&zoom=19&basemap=satellite&tilt=45`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <ExternalLink size={12} /> Google Maps 3D
                      </a>
                      <EnlacesMapa
                        claseCatastro="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#5D645B] hover:bg-[#f5f6f3]"
                        claseEnlace="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#14362B] hover:bg-[#f5f6f3]"
                        lugar={localizacionActiva}
                        onCatastro={() => setNotificacion("Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
                      />
                    </div>
                  )}
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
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

                {!ocultarInterno && (
                  <EpocaAnacronismos
                    editable={puedeGestionar}
                    key={`epoca-${localizacionActiva.id}`}
                    onCambiar={(radar) => actualizarGestion(localizacionActiva.id, { anacronismos: radar })}
                    valor={gestionLocal[localizacionActiva.id]?.anacronismos}
                  />
                )}

                {!ocultarInterno && (
                  <PrioridadFicha
                    editable={puedeGestionar}
                    key={`prioridad-${localizacionActiva.id}`}
                    onCambiar={(prioridad) => actualizarGestion(localizacionActiva.id, { prioridad })}
                    valor={gestionLocal[localizacionActiva.id]?.prioridad}
                  />
                )}

                {!ocultarInterno && (
                  <CoverSetFicha
                    ambito={gestionLocal[localizacionActiva.id]?.ambito}
                    candidatos={candidatosPlanB(localizacionActiva.id, entradasCover).filter((candidato) => idsProyectoJornada.includes(candidato.id) || candidato.id === gestionLocal[localizacionActiva.id]?.coverSet?.planB?.id)}
                    contexto={contextoCover(localizacionActiva.id, entradasCover)}
                    editable={puedeGestionar}
                    id={localizacionActiva.id}
                    key={`cover-${localizacionActiva.id}`}
                    onCambiar={(cover) => actualizarGestion(localizacionActiva.id, { coverSet: cover })}
                    valor={gestionLocal[localizacionActiva.id]?.coverSet}
                  />
                )}

                {pestanaFichaActual === "visual" && (
                  <section className="border-t border-[#D6D3D1]/50 pt-5">
                    <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                      {t("Ventana Meteorológica (5 días)")}
                    </h3>
                    <VentanaMeteo
                      key={localizacionActiva.id}
                      latitud={localizacionActiva.latitud}
                      longitud={localizacionActiva.longitud}
                    />
                  </section>
                )}

                {pestanaFichaActual === "visual" && !ocultarInterno && fotosDeFicha.length > 0 && (
                  <GaleriaFases
                    editable={puedeGestionar}
                    fases={fasesDeFicha(localizacionActiva.id)}
                    fotos={fotosDeFicha}
                    key={`fases-${localizacionActiva.id}`}
                    nombre={localizacionActiva.nombre}
                    onAmpliar={(indice) => setVisor({ id: localizacionActiva.id, indice })}
                    onFase={(foto, fase) => actualizarGestion(localizacionActiva.id, { fasesFoto: asignarFase(fasesDeFicha(localizacionActiva.id), foto, fase) })}
                    pies={piesDe(localizacionActiva.id)}
                  />
                )}

                {puedeGestionar && (
                  <details className="locamad-no-print group border-t border-[#D6D3D1]/50 pt-4">
                    <summary className="cursor-pointer text-sm font-semibold text-[#14362B]">{t("Gestionar fotografías: orden, pies y nuevas")}</summary>
                    <div className="mt-3 space-y-4">
                {(() => {
                  const id = localizacionActiva.id;
                  const fotosGaleria = localizacionActiva.fotos.filter((foto) => !esPlaceholder(foto));
                  return (
                    <>
                      <GestorFotos
                        editable={puedeGestionar}
                        fotos={fotosGaleria}
                        onAmpliar={(indice) => setVisor({ id, indice })}
                        etiquetas={etiquetasDeFicha(id)}
                        onCambiar={(fotos, pies) => guardarGaleria(id, fotos, pies)}
                        onEtiquetas={puedeGestionar ? (nuevas) => actualizarGestion(id, { etiquetasFoto: nuevas }) : undefined}
                        fases={fasesDeFicha(id)}
                        onFases={puedeGestionar && !ocultarInterno ? (nuevas) => actualizarGestion(id, { fasesFoto: nuevas }) : undefined}
                        pies={piesDe(id)}
                      />
                      {puedeGestionar && (
                        <FotosDesdeInternet
                          fotosActuales={fotosGaleria.length}
                          onAñadir={(url, sincronizable) => añadirFotoDesdeUrl(id, url, sincronizable)}
                        />
                      )}
                    </>
                  );
                })()}
                {puedeGestionar && (
                  <GaleriaFotosLocalizacion
                    fotosIniciales={localizacionActiva.fotos}
                    key={`${localizacionActiva.id}-${localizacionActiva.fotos.map((foto) => foto.slice(-12)).join("")}`}
                    localizacionId={localizacionActiva.id}
                    onGuardado={(fotos) => fijarFotosLocalizacion(localizacionActiva.id, fotos)}
                  />
                )}
                    </div>
                  </details>
                )}
              </div>

              <div
                aria-labelledby="ficha-tab-logistica"
                className={`${pestanaFichaActual === "logistica" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-logistica"
                role="tabpanel"
              >
                {!fichaSinUbicar && Number.isFinite(localizacionActiva.latitud) && Number.isFinite(localizacionActiva.longitud) && (
                  <section className="locamad-no-print">
                    <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Ubicación")}</h3>
                    <AccesosCampo lugar={localizacionActiva} onCopiado={setNotificacion} parcela={catastro.parcela} />
                  </section>
                )}
                <section>
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Espacio")}</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Detail label={t("Tipo")} value={localizacionActiva.tipoEspacio} />
                    <Detail label={t("Estilo")} value={localizacionActiva.estilo} />
                    {!ocultarInterno && <Detail label={t("Titularidad")} value={localizacionActiva.titularidad} />}
                    <Detail label={t("Municipio")} value={localizacionActiva.municipio} />
                    <Detail label={t("Distrito / barrio")} value={localizacionActiva.distritoBarrio} />
                    <Detail label={t("Coordenadas")} value={fichaSinUbicar ? t(ETIQUETA_SIN_UBICAR) : `${localizacionActiva.latitud.toFixed(5)}, ${localizacionActiva.longitud.toFixed(5)}`} />
                    <Detail label={t("Valoración")} value={`${localizacionActiva.valoracion} / 5`} />
                  </dl>
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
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
                  <div className="my-4 rounded-xl border border-[#D6D3D1]/70 bg-[#F4F1EA] p-3.5">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
                      {t("Calculadora Reserva de Espacio (Vía Pública)")}
                    </div>

                    <div className="space-y-2 text-sm text-[#2B2F2A]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Camión pesado / Grupo (14m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setCamionesPesados(Math.max(0, camionesPesados - 1))} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{camionesPesados}</span>
                          <button type="button" onClick={() => setCamionesPesados(camionesPesados + 1)} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Camión medio / Grip (10m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setCamionesMedios(Math.max(0, camionesMedios - 1))} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{camionesMedios}</span>
                          <button type="button" onClick={() => setCamionesMedios(camionesMedios + 1)} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm">{t("Furgonetas rodaje (6m)")}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setFurgonetas(Math.max(0, furgonetas - 1))} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">-</button>
                          <span className="w-6 text-center font-bold">{furgonetas}</span>
                          <button type="button" onClick={() => setFurgonetas(furgonetas + 1)} className="grid size-7 place-items-center rounded-full border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:border-[#14362B]">+</button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#D6D3D1]/70 pt-3 text-xs">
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

                {!ocultarInterno && !fichaSinUbicar && (
                  <section className="border-t border-[#D6D3D1]/50 pt-5" data-bloque-croquis="">
                    <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Croquis logístico de set")}</h3>
                    <p className="mb-3 mt-1 text-[11px] text-[#5D645B]">
                      {t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente. Los metros de reserva pasan a la hoja de jornada y a la memoria técnica.")}
                    </p>
                    <CroquisLogistico
                      croquis={leerCroquis(gestionLocal[localizacionActiva.id]?.croquis)}
                      editable={puedeGestionar}
                      key={`croquis-${localizacionActiva.id}`}
                      latitud={localizacionActiva.latitud}
                      longitud={localizacionActiva.longitud}
                      nombre={localizacionActiva.nombre}
                      onCambiar={(croquis) => actualizarGestion(localizacionActiva.id, { croquis })}
                    />
                  </section>
                )}

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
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

                <section>
                  {(() => {
                    const claveReferencia = referencias[proyectoActivoId] ? proyectoActivoId : "todos";
                    const configurada = referencias[claveReferencia];
                    const cercana = configurada ? null : baseMasCercana(localizacionActiva, localizacionesCatalogo);
                    return (
                      <BloqueEntorno
                        ambito={proyectoActivoId === "todos" ? null : (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null)}
                        catastro={catastro}
                        diagnostico={diagnosticoEntorno(localizacionActiva, gestionLocal[localizacionActiva.id]?.parquePatrimonio)}
                        gestion={gestionLocal[localizacionActiva.id] ?? {}}
                        key={localizacionActiva.id}
                        lugar={localizacionActiva}
                        nombre={localizacionActiva.nombre}
                        onGestion={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                        onGuardarReferencia={(punto) =>
                          setReferencias((actuales) => {
                            const copia = { ...actuales };
                            // "Quitar" borra el punto que se está usando; guardar usa el proyecto activo (o el general).
                            if (!punto) delete copia[claveReferencia];
                            else copia[proyectoActivoId] = punto;
                            return copia;
                          })
                        }
                        referencia={
                          configurada
                            ? { origen: "configurada", punto: configurada }
                            : cercana
                              ? { origen: "catalogo", punto: cercana }
                              : null
                        }
                        sinUbicar={fichaSinUbicar}
                        soloLectura={ocultarInterno}
                        tieneBase={localizacionActiva.espacioBaseProd}
                      />
                    );
                  })()}
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  {fichaSinUbicar ? (
                    <p className="text-[11px] text-[#6B6962]">{t("Ubica la ficha para evaluar la normativa de zona (ZBEDEP, SER, parques).")}</p>
                  ) : (
                    <TarjetaNormativaMadrid evaluacion={evaluarLocalizacion(localizacionActiva)} />
                  )}
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                    {t("Tramitación y Permisos Municipales (Madrid)")}
                  </h3>
                  <TramitacionMunicipal localizacion={localizacionActiva} />
                  {!ocultarInterno && (
                    <FechaPrevistaRodaje
                      entrada={entradaPresupuesto(localizacionActiva)}
                      gestion={gestionLocal[localizacionActiva.id]}
                      onCambiar={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                    />
                  )}
                </section>
              </div>

              <div
                aria-labelledby="ficha-tab-scout"
                className={`${pestanaFichaActual === "scout" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                id="ficha-panel-scout"
                role="tabpanel"
              >
                {!ocultarInterno && (
                  <>
                    <h3 className="border-b border-[#D6D3D1]/50 pb-2 text-sm font-semibold tracking-tight text-[#14362B]">
                      {t("Notas de Scouting y Validación por Departamento")}
                    </h3>
                    <section>
                      <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Notas de Scouting")}</h3>
                      <NotaScouting
                        anexo={anexoNota?.id === localizacionActiva.id ? anexoNota : null}
                        key={localizacionActiva.id}
                        onGuardar={(texto, manual) => guardarNotaScouting(localizacionActiva.id, texto, manual)}
                        sincronizada={supabaseConfigurado}
                        valor={notasJefatura[localizacionActiva.id] ?? ""}
                      />
                    </section>
                    <TechScout
                      editable={puedeGestionar}
                      key={`tech-${localizacionActiva.id}`}
                      notas={gestionLocal[localizacionActiva.id]?.notasDepartamento}
                      onNotas={(notasDepartamento) => actualizarGestion(localizacionActiva.id, { notasDepartamento })}
                      onTechScout={(techScout) => actualizarGestion(localizacionActiva.id, { techScout })}
                      prefijo={`ficha-${localizacionActiva.id}`}
                      techScout={gestionLocal[localizacionActiva.id]?.techScout}
                    />
                  </>
                )}

                <section className="locamad-no-print">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Departamentos")}</h3>
                  <p className="mt-1 text-[11px] text-[#5D645B]">{t("Quién solicita o valida esta localización")}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label={t("Departamentos")}>
                    {DEPARTAMENTOS_SCOUTING.map((departamento) => {
                      const marcados = gestionLocal[localizacionActiva.id]?.departamentos ?? [];
                      const activo = marcados.includes(departamento);
                      return (
                        <button
                          aria-pressed={activo}
                          className={`h-8 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                            activo
                              ? "border-[#14362B] bg-[#14362B] text-white"
                              : "border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
                          }`}
                          disabled={!puedeGestionar}
                          key={departamento}
                          onClick={() =>
                            actualizarGestion(localizacionActiva.id, {
                              departamentos: activo ? marcados.filter((d) => d !== departamento) : [...marcados, departamento],
                            })
                          }
                          type="button"
                        >
                          {t(departamento)}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="locamad-no-print">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Campo")}</h3>
                  <div className="mt-2.5 space-y-1.5">
                    {INTERRUPTORES_CAMPO.map(([clave, etiqueta]) => {
                      const activo = Boolean(gestionLocal[localizacionActiva.id]?.[clave]);
                      return (
                        <button
                          aria-checked={activo}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#D6D3D1]/70 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F4F1EA] disabled:opacity-60"
                          disabled={!puedeGestionar}
                          key={clave}
                          onClick={() => actualizarGestion(localizacionActiva.id, { [clave]: !activo })}
                          role="switch"
                          type="button"
                        >
                          <span>{t(etiqueta)}</span>
                          <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${activo ? "bg-[#14362B]" : "bg-[#DAD7CF]"}`}>
                            <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${activo ? "left-[1.1rem]" : "left-0.5"}`} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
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
                        {/* El checklist técnico es interno: quien solo consulta no lo recibe ni lo ve. */}
                        {!ocultarInterno && (
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#31382f]">
                            <span>Scouting técnico: {marcadas.length}/{CHECKLIST_SCOUTING.length} completado</span>
                            <span className="text-[#5D645B]">{progreso}%</span>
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
                        )}
                      </div>
                    );
                  })()}
                </section>

                <section className="border-t border-[#D6D3D1]/50 pt-5">
                  <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Proyectos")}</h3>
                  {proyectos.length === 0 ? (
                    <p className="mt-3 text-xs text-[#5D645B]">Crea un proyecto con «+ Nuevo proyecto» para asignarle localizaciones.</p>
                  ) : (
                    <ul className="mt-3 space-y-1.5">
                      {proyectos.map((proyecto) => {
                        const asignado = localizacionActiva.asignaciones.some((asignacion) => asignacion.proyectoId === proyecto.id);
                        return (
                          <li className="flex items-stretch gap-1.5" key={proyecto.id}>
                            <label
                              className={`min-w-0 flex-1 flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs text-[#111111] transition-colors duration-200 ${
                                asignado ? "border-[#14362B] bg-[#EEF3EF]" : "border-[#D6D3D1]/70 bg-white hover:bg-[#F1F0EC]"
                              }`}
                            >
                              <input
                                checked={asignado}
                                className="size-4 accent-[#14362B]"
                                disabled={!puedeGestionar}
                                onChange={() => alternarProyectoEnLocalizacion(localizacionActiva, proyecto.id)}
                                type="checkbox"
                              />
                              <span className="min-w-0 flex-1 truncate font-medium">{proyecto.nombre}</span>
                              <span className="shrink-0 text-[10px] text-[#6B6962]">
                                {t(estadoGeneralProyectoLabel[proyecto.estado ?? ""] ?? "Activo")}
                              </span>
                            </label>
                            {puedeGestionar && (
                              <button
                                aria-label={`${t("Eliminar proyecto")}: ${proyecto.nombre}`}
                                className="locamad-no-print grid w-9 shrink-0 place-items-center rounded-lg border border-[#D6D3D1]/70 bg-white text-[#6B6962] transition-colors duration-200 hover:border-[#A33C32]/50 hover:bg-[#FBEDEA] hover:text-[#A33C32]"
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  setProyectoPorEliminar(proyecto.id);
                                }}
                                title={t("Eliminar proyecto")}
                                type="button"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {!ocultarInterno && (
                <div
                  aria-labelledby="ficha-tab-permisos"
                  className={`${pestanaFichaActual === "permisos" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                  id="ficha-panel-permisos"
                  role="tabpanel"
                >
                    {!ocultarInterno && (
                  <section className="border-t border-[#D6D3D1]/50 pt-5">
                    <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                      {t("Permisos y gestión")}
                    </h3>
                    <div className="mt-3">
                      <ResumenPermiso gestion={gestionLocal[localizacionActiva.id] ?? {}} />
                    </div>
                    {localizacionActiva.permisos.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {localizacionActiva.permisos.map((permiso) => (
                          <article className="rounded-xl border border-[#D6D3D1]/70 bg-white p-3" key={permiso.id}>
                            <p className="text-xs font-semibold">{permiso.tipo.replaceAll("_", " ")}</p>
                            <p className="mt-1 text-[11px] text-[#5D645B]">
                              {permiso.organismo} · {permiso.estado.replaceAll("_", " ")}
                              {permiso.numeroRegistro ? ` · ${permiso.numeroRegistro}` : ""}
                            </p>
                            <p className="mt-1 text-[11px] text-[#5D645B]">
                              Rodaje: {new Date(permiso.fechaRodajeInicio).toLocaleDateString(locale)} – {new Date(permiso.fechaRodajeFin).toLocaleDateString(locale)}
                            </p>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#5D645B]">{t("No hay permisos registrados para esta localización.")}</p>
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
                      <p className="mt-2 text-xs text-[#5D645B]">{t("Sin notas de permisos o producción.")}</p>
                    )}
                  </section>
                  )}
  
                  {!ocultarInterno && (
                    <>
                      <PermisoRodaje
                        editable={puedeGestionar}
                        gestion={gestionLocal[localizacionActiva.id] ?? {}}
                        key={`permiso-${localizacionActiva.id}`}
                        onChange={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                        onGenerarMemoria={() => setGeneradorDocs({ id: localizacionActiva.id, pestana: "memoria" })}
                        plazoSugerido={DIAS_PLAZO[motivoPlazo(localizacionActiva, gestionLocal[localizacionActiva.id])]}
                        prefijo={`ficha-permiso-${localizacionActiva.id}`}
                        ubicacion={{
                          municipio: localizacionActiva.municipio,
                          direccion: localizacionActiva.direccion,
                          ...(gestionLocal[localizacionActiva.id]?.ubicacionPendiente ? {} : { latitud: localizacionActiva.latitud, longitud: localizacionActiva.longitud }),
                          fechaRodaje: gestionLocal[localizacionActiva.id]?.fechaRodaje || undefined,
                          textoFicha: [localizacionActiva.nombre, localizacionActiva.tipoEspacio, localizacionActiva.estilo, localizacionActiva.titularidad, localizacionActiva.notasPermisos].filter(Boolean).join(" "),
                          corteOEstacionamiento: detectarCondiciones({ nombre: localizacionActiva.nombre, tipoEspacio: localizacionActiva.tipoEspacio, esZbedepCentro: localizacionActiva.esZbedepCentro, afeccionTrafico: localizacionActiva.afeccionTrafico }).corteTotal,
                        }}
                      />
                      {(() => {
                        const fila = calcularFila(entradaPresupuesto(localizacionActiva), gestionLocal[localizacionActiva.id]);
                        return (
                          <CostesLocalizacion
                            editable={puedeGestionar}
                            estimacionTasas={fila.tasas.total}
                            gestion={gestionLocal[localizacionActiva.id] ?? {}}
                            jornadasMontaje={fila.jornadasMontaje}
                            jornadasRodaje={fila.jornadasRodaje}
                            key={`costes-${localizacionActiva.id}`}
                            onChange={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                            onGenerarContrato={() => setGeneradorDocs({ id: localizacionActiva.id, pestana: "contrato" })}
                            prefijo={`ficha-costes-${localizacionActiva.id}`}
                          />
                        );
                      })()}
                      <EstadoDocumental
                        editable={puedeGestionar}
                        gestion={gestionLocal[localizacionActiva.id]}
                        hoy={fechaMadridIso()}
                        key={`documental-${localizacionActiva.id}`}
                        onCambiar={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                      />
                      <CierreLocalizacionBloque
                        editable={puedeGestionar}
                        fianza={gestionLocal[localizacionActiva.id]?.costes}
                        hoy={fechaMadridIso()}
                        key={`cierre-${localizacionActiva.id}`}
                        onCambiar={(cierre) => actualizarGestion(localizacionActiva.id, { cierre })}
                        prefijo={`ficha-cierre-${localizacionActiva.id}`}
                        valor={gestionLocal[localizacionActiva.id]?.cierre}
                      />
                      <section className="scroll-mt-14" id="ficha-bloque-propiedad">
                        <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Propiedad, tarifas y permisos")}</h3>
                        <BloquePropiedadPermisos
                          direccion={localizacionActiva.direccion}
                          gestion={gestionLocal[localizacionActiva.id] ?? {}}
                          key={localizacionActiva.id}
                          onChange={(cambios) => actualizarGestion(localizacionActiva.id, cambios)}
                          onCopiado={setNotificacion}
                          titulo={localizacionActiva.nombre}
                        />
                      </section>
  
                      {localizacionActiva.contactos.length > 0 && (
                        <section className="border-t border-[#D6D3D1]/50 pt-5">
                          <div className="flex items-center justify-between">
                            <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t("Contactos responsables")}</h3>
                            <span className="font-mono text-[11px] text-[#5D645B]">{localizacionActiva.contactos.length}</span>
                          </div>
                          <div className="mt-3 space-y-2">
                            {localizacionActiva.contactos.map((contacto) => (
                              <article className="rounded-xl border border-[#D6D3D1]/70 bg-white p-3.5" key={contacto.id}>
                                <p className="text-sm font-semibold">{contacto.nombre}</p>
                                <p className="mt-0.5 text-xs text-[#5D645B]">{[contacto.rolCargo, contacto.telefono, contacto.email].filter(Boolean).join(" · ")}</p>
                                <AccionesContacto
                                  direccion={localizacionActiva.direccion}
                                  email={contacto.email ?? ""}
                                  nombre={contacto.nombre}
                                  onCopiado={setNotificacion}
                                  rol={contacto.rolCargo}
                                  telefono={contacto.telefono ?? ""}
                                  titulo={localizacionActiva.nombre}
                                />
                                {contacto.notasTrato && (
                                  <div className="mt-3 border-l-2 border-[#b88b43] bg-[#faf8f0] px-3 py-2">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#84724b]">{t("Notas de acceso / acometida")}</p>
                                    <p className="mt-1 text-xs leading-5 text-[#5f6258]">{contacto.notasTrato}</p>
                                  </div>
                                )}
                              </article>
                            ))}
                          </div>
                        </section>
                      )}
                    </>
                  )}
  
                  </div>
                )}

              {!ocultarInterno && (
                <div
                  aria-labelledby="ficha-tab-historial"
                  className={`${pestanaFichaActual === "historial" ? "block locamad-tab-panel" : "hidden"} space-y-5 pt-5 print:block`}
                  id="ficha-panel-historial"
                  role="tabpanel"
                >
                    <HistorialFicha historial={gestionLocal[localizacionActiva.id]?.historial} key={`historial-${localizacionActiva.id}`} />
                </div>
              )}
            </div>
            </div>
            {!ocultarInterno && <PaseOperativo datos={datosPaseDe(localizacionActiva)} abierto={paseDeId === localizacionActiva.id} key={`pase-${localizacionActiva.id}`} onCerrar={() => setPaseDeId(null)} onCopiado={setNotificacion} />}
          </aside>
        </div>
        );
      })()}

      {/* Barra de navegación inferior móvil fija (Bottom Navigation Bar) */}
      <nav
        aria-label={t("Navegación móvil")}
        className={`cine-nav-movil fixed bottom-0 left-0 right-0 z-50 grid items-end px-2 md:hidden ${
          verHoy ? "grid-cols-[1fr_1fr_auto_1fr]" : puedeGestionar ? "grid-cols-[1fr_auto_1fr]" : "grid-cols-2"
        }`}
      >
        <button
          aria-pressed={vistaMovil === "lista" && !(verHoy && vista === "jornada")}
          className="flex min-h-16 flex-col items-center justify-center gap-1 py-1 text-xs font-medium transition-transform duration-200 active:scale-95"
          onClick={() => {
            setVistaMovil("lista");
            setLocalizacionActivaId(null);
            if (vista === "jornada") fijarVista("dividida");
          }}
          type="button"
        >
          <ListIcon size={24} />
          <span>{t("Catálogo")}</span>
        </button>

        {verHoy && (
          <button
            aria-pressed={vistaMovil === "lista" && vista === "jornada"}
            className="nav-movil-hoy flex min-h-16 flex-col items-center justify-center gap-1 py-1 text-xs font-medium transition-transform duration-200 active:scale-95"
            onClick={abrirHoy}
            type="button"
          >
            <CalendarClock size={24} />
            <span>{t("Hoy")}</span>
          </button>
        )}

        {puedeGestionar && (
          <button
            aria-label={t("Captura rápida")}
            className="nav-movil-captura -mt-5 mb-1 flex min-w-[8.5rem] flex-col items-center justify-center gap-0.5 rounded-3xl border-4 px-4 py-2 transition-transform duration-200 active:scale-95"
            onClick={() => setCapturaRapida(true)}
            type="button"
          >
            <Camera size={26} strokeWidth={2.2} />
            <span className="text-[11px] font-bold leading-none">{t("Captura rápida")}</span>
          </button>
        )}

        <button
          aria-pressed={vistaMovil === "mapa"}
          className="flex min-h-16 flex-col items-center justify-center gap-1 py-1 text-xs font-medium transition-transform duration-200 active:scale-95"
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
          ia={vistaCliente ? null : asistenteIA.config}
          key={`${localizacionEditando?.id ?? "nueva"}-${localizacionEditando ? pestanaFormulario : "A"}`}
          modo={localizacionEditando ? "editar" : "crear"}
          onCancel={() => {
            setModalNuevaLocalizacion(false);
            setLocalizacionEditando(null);
            setPestanaFormulario("A");
          }}
          ocultarPrivado={vistaCliente}
          pestanaInicial={localizacionEditando ? pestanaFormulario : "A"}
          onSave={(resultado) => void guardarFormulario(resultado)}
          proyectoPorDefecto={proyectoActivoId === "todos" ? null : proyectoActivoId}
          catalogo={localizacionesUbicadas}
          proyectos={proyectos}
        />
      )}

      {parteAbierto && !ocultarInterno && puedeGestionarReal && (
        <ParteLocalizaciones
          fecha={fechaMadridIso()}
          filas={filtradas.map((localizacion) =>
            filaDeParte({
              id: localizacion.id,
              nombre: localizacion.nombre,
              tipoEspacio: localizacion.tipoEspacio,
              direccion: localizacion.direccion,
              municipio: localizacion.municipio,
              distrito: localizacion.distritoBarrio,
              latitud: localizacion.latitud,
              longitud: localizacion.longitud,
              estado: estadoLabel[estadoActual(localizacion)] ?? estadoActual(localizacion),
              gestion: gestionLocal[localizacion.id] ?? {},
              notasProduccion: localizacion.asignaciones
                .filter((asignacion) => proyectoActivoId === "todos" || asignacion.proyectoId === proyectoActivoId)
                .map((asignacion) => asignacion.notasProduccion)
                .filter(Boolean)
                .join(" · "),
              nota: notasJefatura[localizacion.id] ?? "",
            }),
          )}
          onCerrar={() => setParteAbierto(false)}
          proyecto={proyectos.find((candidato) => candidato.id === proyectoActivoId)?.nombre ?? "Todos los proyectos"}
        />
      )}

      {visor && (() => {
        const localizacion = localizacionesCatalogo.find((item) => item.id === visor.id);
        const fotos = localizacion?.fotos.filter((foto) => !esPlaceholder(foto)) ?? [];
        return localizacion && fotos.length > 0 ? (
          <VisorFotos fotos={fotos} inicio={visor.indice} key={`${visor.id}-${visor.indice}`} onCerrar={() => setVisor(null)} pies={leyendasDe(visor.id)} titulo={localizacion.nombre} />
        ) : null;
      })()}

      {capturaRapida && puedeGestionar && (
        <CapturaRapida
          existentes={localizacionesCatalogo.map((localizacion) => ({
            id: localizacion.id,
            nombre: localizacion.nombre,
            direccion: localizacion.direccion,
            latitud: localizacion.latitud,
            longitud: localizacion.longitud,
            sinUbicar: estaSinUbicar(gestionLocal[localizacion.id]),
            fotos: localizacion.fotos.filter((foto) => !esPlaceholder(foto)).length,
            baseProd: localizacion.espacioBaseProd,
          }))}
          guardando={guardandoFormulario}
          onAnadirTomas={anadirTomasCaptura}
          onCerrar={() => setCapturaRapida(false)}
          onGuardar={(resultado) => void guardarFormulario(resultado, { rapido: true })}
          proyectoId={proyectoActivoId === "todos" ? null : proyectoActivoId}
          proyectos={proyectos}
        />
      )}

      {proyectoEditando &&
        puedeGestionar &&
        (() => {
          const proyecto = proyectos.find((candidato) => candidato.id === proyectoEditando);
          if (!proyecto) return null;
          return (
            <ModalEditarProyecto
              guardando={guardandoProyecto}
              inicial={{
                nombre: proyecto.nombre,
                productora: proyecto.productora ?? "",
                epoca: proyecto.epoca ?? "",
                notas: proyecto.notas ?? "",
                estado: proyecto.estado ?? "ACTIVO",
              }}
              key={proyecto.id}
              onCancelar={() => setProyectoEditando(null)}
              onGuardar={(datos) => void guardarEdicionProyecto(proyecto.id, datos)}
            />
          );
        })()}

      {proyectoDuplicando &&
        puedeGestionar &&
        (() => {
          const proyecto = proyectos.find((candidato) => candidato.id === proyectoDuplicando);
          if (!proyecto) return null;
          return (
            <ModalDuplicarProyecto
              localizaciones={localizacionesCatalogo.filter((localizacion) => localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyecto.id)).length}
              nombre={proyecto.nombre}
              onCancelar={() => setProyectoDuplicando(null)}
              onConfirmar={(clonar) => duplicarProyecto(proyecto.id, clonar)}
            />
          );
        })()}

      {proyectoPorEliminar &&
        puedeGestionar &&
        (() => {
          const proyecto = proyectos.find((candidato) => candidato.id === proyectoPorEliminar);
          if (!proyecto) return null;
          const plan = planEliminacion(proyecto.id);
          return (
            <ConfirmarEliminarProyecto
              compartidas={plan.compartidas}
              eliminando={eliminandoProyecto}
              exclusivas={plan.exclusivas.length}
              nombre={proyecto.nombre}
              onCancelar={() => setProyectoPorEliminar(null)}
              onConfirmar={() => void eliminarProyectoConfirmado(proyecto.id)}
            />
          );
        })()}

      {localizacionPorEliminar &&
        puedeGestionar &&
        (() => {
          const localizacion = localizacionesCatalogo.find((candidata) => candidata.id === localizacionPorEliminar);
          if (!localizacion) return null;
          return (
            <ConfirmarEliminarLocalizacion
              eliminando={eliminandoLocalizacion}
              nombre={localizacion.nombre}
              onCancelar={() => setLocalizacionPorEliminar(null)}
              onConfirmar={() => void eliminarLocalizacionConfirmada(localizacion.id)}
            />
          );
        })()}

      {paletaAbierta && (
        <PaletaComandos
          acciones={(
            [
              puedeGestionar && {
                id: "nueva",
                etiqueta: t("+ Nueva localización"),
                claves: "crear añadir alta",
                icono: <Plus size={16} />,
                ejecutar: () => setModalNuevaLocalizacion(true),
              },
              puedeGestionar && { id: "captura", etiqueta: t("Captura rápida"), claves: "foto calle gps scouting movil", icono: <Camera size={16} />, ejecutar: () => setCapturaRapida(true) },
              !ocultarInterno && { id: "tablero", etiqueta: t("Abrir Tablero"), claves: "kanban estados columnas produccion", icono: <SquareKanban size={16} />, ejecutar: () => fijarVista("tablero") },
              !ocultarInterno && { id: "panel-ejecutivo", etiqueta: t("Panel Ejecutivo de Proyecto"), claves: "resumen global embudo pack produccion exportar direccion", icono: <LayoutDashboard size={16} />, ejecutar: () => setModalEjecutivo(true) },
              !ocultarInterno && { id: "plan-rodaje", etiqueta: t("Plan de Rodaje"), claves: "desglose secuencias guion jornadas cover set", icono: <ListVideo size={16} />, ejecutar: () => setModalPlanRodaje(true) },
              !ocultarInterno && { id: "sala", etiqueta: t("Sala de Proyección"), claves: "pase reunion presentacion pantalla completa", icono: <Presentation size={16} />, ejecutar: () => abrirSala() },
              { id: "mesa", etiqueta: t("Abrir Mesa de Luz"), claves: "galeria grid fotos", icono: <Film size={16} />, ejecutar: () => fijarVista("galeria") },
              { id: "comparador", etiqueta: t("Abrir Comparador"), claves: "comparar cara a cara", icono: <SlidersHorizontal size={16} />, ejecutar: () => fijarVista("comparador") },
              puedeGestionar && !vistaCliente && proyectoActivoId !== "todos" && { id: "enlace-cliente", etiqueta: t("Copiar enlace cliente"), claves: "presentacion compartir direccion arte url", icono: <Link2 size={16} />, ejecutar: () => void copiarEnlaceCliente() },
              { id: "lookbook", etiqueta: t("Abrir Lookbook"), claves: "presentacion sala proyeccion reunion libro", icono: <Film size={16} />, ejecutar: () => elegirVista("lookbook") },
              { id: "jornada", etiqueta: t("Abrir Hoja de Jornada"), claves: "franjas horarias scouting dia parte", icono: <CalendarClock size={16} />, ejecutar: () => fijarVista("jornada") },
              { id: "dividida", etiqueta: t("Vista dividida"), claves: "listado mapa split", icono: <MapPin size={16} />, ejecutar: () => fijarVista("dividida") },
              { id: "dossier", etiqueta: t("Exportar Dossier PDF"), claves: "imprimir pdf", icono: <Printer size={16} />, ejecutar: () => abrirDossier() },
              !ocultarInterno && localizacionesSeleccionadas.length >= 2 && {
                id: "ruta",
                etiqueta: t("Ruta Scouting"),
                claves: "planificar ruta",
                icono: <Route size={16} />,
                ejecutar: () => setModalRuta(true),
              },
              { id: "tema", etiqueta: t("Alternar Sala Oscura"), claves: "tema oscuro claro modo noche", icono: oscuro ? <Sun size={16} /> : <Moon size={16} />, ejecutar: () => fijarOscuro(!oscuro) },
            ] as Array<AccionPaleta | false>
          ).filter((accion): accion is AccionPaleta => accion !== false)}
          elementos={localizacionesCatalogo.map((localizacion) => ({
            id: localizacion.id,
            nombre: localizacion.nombre,
            tipoEspacio: localizacion.tipoEspacio,
            estilo: localizacion.estilo ?? null,
            barrio: localizacion.distritoBarrio ?? null,
            municipio: localizacion.municipio ?? null,
            etiquetas: [...(gestionLocal[localizacion.id]?.departamentos ?? []), ...(localizacion.esZbedepCentro ? ["ZBEDEP"] : [])],
            // El estado del permiso y el trámite son internos: quien solo consulta no los recibe en la paleta.
            datos: {
              esZbedepCentro: localizacion.esZbedepCentro,
              espacioBaseProd: localizacion.espacioBaseProd,
              galiboCamionesM: localizacion.galiboCamionesM,
              potenciaElectricaKw: localizacion.potenciaElectricaKw,
              gestion: ocultarInterno
                ? { verificacion: gestionLocal[localizacion.id]?.verificacion, departamentos: gestionLocal[localizacion.id]?.departamentos }
                : gestionLocal[localizacion.id],
            },
          }))}
          interno={!ocultarInterno}
          onAplicarFiltros={aplicarCriteriosPaleta}
          etiquetaAcciones={t("Acciones")}
          etiquetaLocalizaciones={t("Localizaciones")}
          onCerrar={() => setPaletaAbierta(false)}
          onElegir={seleccionarLocalizacion}
          placeholder={t("Buscar localizaciones o acciones…")}
          sinResultados={t("Sin coincidencias")}
        />
      )}

      {modalNuevoProyecto && puedeGestionar && (
        <ModalProyectoLocal onCancel={() => setModalNuevoProyecto(false)} onSave={crearProyectoLocal} />
      )}

      {invitacionAbierta && puedeGestionar && !vistaCliente && (() => {
        const proyectoInvitacion = proyectos.find((proyecto) => proyecto.id === invitacionAbierta.id);
        if (!proyectoInvitacion) return null;
        const miembros = proyectoInvitacion.miembrosInvitados ?? [];
        return invitacionAbierta.vista === "gestion" ? (
          <ModalInvitaciones
            miembros={miembros}
            nombreProyecto={proyectoInvitacion.nombre}
            onCambiar={(nuevos) => cambiarInvitados(proyectoInvitacion.id, proyectoInvitacion.nombre, nuevos)}
            onCerrar={() => setInvitacionAbierta(null)}
            onEnviar={() => void enviarInvitaciones(proyectoInvitacion.id, proyectoInvitacion.nombre, miembros)}
          />
        ) : (
          <ResumenInvitacion
            estadoSync={estadoSyncInvitacion}
            miembros={miembros}
            nombreProyecto={proyectoInvitacion.nombre}
            onCerrar={() => setInvitacionAbierta(null)}
            proyectoId={proyectoInvitacion.id}
          />
        );
      })()}

      {generadorDocs &&
        !ocultarInterno &&
        (() => {
          const localizacion = localizacionesCatalogo.find((item) => item.id === generadorDocs.id);
          if (!localizacion) return null;
          return (
            <GeneradorDocumentosRodaje
              key={`${localizacion.id}-${generadorDocs.pestana}`}
              localizacion={datosGeneradorDe(localizacion)}
              onClose={() => setGeneradorDocs(null)}
              release={datosReleaseDe(localizacion)}
              pestanaInicial={generadorDocs.pestana}
            />
          );
        })()}

      {documentoActivo &&
        !ocultarInterno &&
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

      {modalRuta && !ocultarInterno && localizacionesSeleccionadas.length >= 2 && (
        <PlanificadorRuta
          gestion={gestionLocal}
          localizaciones={rutaMapa
            .map((id) => localizacionesCatalogo.find((localizacion) => localizacion.id === id))
            .filter((localizacion): localizacion is Localizacion => Boolean(localizacion))}
          onClose={() => setModalRuta(false)}
          onOrden={setOrdenRuta}
        />
      )}

      {modalVentanilla && !ocultarInterno && <ModalVentanilla onCerrar={() => setModalVentanilla(false)} />}
      {modalFilmCommissions && !ocultarInterno && <ModalFilmCommissions onCerrar={() => setModalFilmCommissions(false)} />}

      {modalCalculadora && !ocultarInterno && (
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

      {lookbookAbierto && (
        <Lookbook
          canalDe={canalValoracion}
          firmante={usuario?.nombre}
          diapositivas={diapositivas()}
          onCerrar={() => setLookbookAbierto(false)}
          onPaseReunion={ocultarInterno ? undefined : abrirSala}
          titulo={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? t("Todos los proyectos")}
        />
      )}

      {avisoCierre && (
        <DialogoCierreSesion
          ocupado={exportando || cerrandoSesion}
          onCancelar={() => setAvisoCierre(null)}
          onDescargar={() => void exportarRespaldo("todos").then(salir)}
          onSinCopia={salir}
          soloAqui={avisoCierre}
        />
      )}

      {envioJornada && puedeEnviarAJornada && (
        <EnviarAJornada
          catalogo={catalogoJornada}
          ids={envioJornada}
          onCerrar={() => setEnvioJornada(null)}
          onConfirmar={confirmarEnvioJornada}
          plan={planActual}
          proyecto={proyectos.find((candidato) => candidato.id === proyectoActivoId)?.nombre ?? "Todos los proyectos"}
        />
      )}

      {modalIA && asistenteIA.permitido && (
        <AsistenteIAConfig config={asistenteIA.config} onBorrar={asistenteIA.borrar} onCerrar={() => setModalIA(false)} onGuardar={asistenteIA.guardar} />
      )}

      {importandoListado && puedeGestionar && proyectoActivoId !== "todos" && (
        <ImportarListado
          catalogo={localizacionesUbicadas}
          ia={vistaCliente ? null : asistenteIA.config}
          onCerrar={() => setImportandoListado(false)}
          onImportar={importarFilas}
          proyecto={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? ""}
        />
      )}

      {modalPanelProyecto && puedeGestionarReal && (
        <PanelControlProyecto
          entradas={localizacionesCatalogo
            .filter(
              (localizacion) =>
                proyectoActivoId === "todos" || localizacion.asignaciones.some((asignacion) => asignacion.proyectoId === proyectoActivoId),
            )
            .map(entradaPresupuesto)}
          gestion={gestionLocal}
          jornadas={(proyectoActivoId === "todos" ? Object.values(rutas).flatMap((plan) => plan.jornadas) : planActual.jornadas).map((jornada) => ({
            titulo: jornada.titulo,
            fecha: jornada.fecha,
            localizaciones: jornada.paradas.map((parada) => localizacionesCatalogo.find((localizacion) => localizacion.id === parada.id)?.nombre ?? "").filter(Boolean),
          }))}
          nombreProyecto={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
          objetivo={presupuestosPrevistos[proyectoActivoId] ?? null}
          onCambiarGestion={actualizarGestion}
          onCambiarObjetivo={fijarPresupuesto}
          onClose={() => setModalPanelProyecto(false)}
          onNotificar={setNotificacion}
          proyectoId={proyectoActivoId}
        />
      )}

      {salaDesde !== null && !ocultarInterno && (
        <SalaProyeccion
          canalDe={canalValoracion}
          diapositivas={diapositivasSala()}
          inicioId={salaDesde}
          onCerrar={() => setSalaDesde(null)}
          titulo={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? t("Todos los proyectos")}
        />
      )}

      {modalPlanRodaje && !ocultarInterno && (
        <PlanRodaje
          datos={datosPlanRodaje()}
          editable={puedeGestionar}
          gestionDe={(id) => gestionLocal[id]}
          nombreProyecto={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
          onAbrirLocalizacion={(id) => {
            setModalPlanRodaje(false);
            seleccionarLocalizacion(id);
          }}
          onCambiar={(id, secuencias) => actualizarGestion(id, { secuencias })}
          onClose={() => setModalPlanRodaje(false)}
          onNotificar={setNotificacion}
        />
      )}

      {modalEjecutivo && !ocultarInterno && (
        <PanelEjecutivo
          datos={datosPanel()}
          nombreProyecto={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? null}
          onAbrirLocalizacion={(id) => {
            setModalEjecutivo(false);
            seleccionarLocalizacion(id);
          }}
          onAbrirMando={() => {
            setModalEjecutivo(false);
            setModalPanelProyecto(true);
          }}
          onClose={() => setModalEjecutivo(false)}
          onNotificar={setNotificacion}
        />
      )}

      {dossierLocalizaciones &&
        createPortal(
          <div
            aria-label={t("Vista previa del dossier de scouting")}
            aria-modal="true"
            className="locamad-dossier-modal fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/60 p-2 backdrop-blur-[2px] sm:p-4"
            onClick={() => setDossierLocalizaciones(null)}
            role="dialog"
          >
            <div
              className={`locamad-dossier-frame flex max-h-[96dvh] w-full max-w-[1240px] flex-col overflow-hidden rounded-2xl border shadow-xl ${
                temaDossier === "oscuro" && formatoDossier !== "tecnico" ? "border-[#2A3A32] bg-[#0B120E]" : "border-[#D6D3D1]/70 bg-[#F1F0EC]"
              }`}
              onClick={(event) => event.stopPropagation()}
            >
              {/* Barra de controles (se oculta al imprimir) */}
              <div className="locamad-dossier-toolbar flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-3 max-md:max-h-[45dvh] max-md:overflow-y-auto sm:px-5">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#7D5A30]">{t("Vista previa")}</p>
                  <p className="truncate text-sm font-semibold tracking-tight text-[#14362B] sm:text-base">
                    {t("Dossier de Scouting")} ({dossierVisibles?.length ?? 0})
                  </p>
                </div>

                <div aria-label={t("Alcance del dossier")} className={`segmento-movil shrink-0 rounded-full border border-[#D6D3D1]/70 bg-white p-0.5 ${alcanceDossier === "seleccion" ? "hidden" : "flex"}`} role="group">
                  {(
                    [
                      ["visibles", "Visibles / filtradas"],
                      ["proyecto", "Todas las del proyecto"],
                      ["finalistas", "Solo Finalistas / Aprobadas"],
                    ] as const
                  ).filter(([id]) => (id !== "proyecto" || dossierDelProyecto.length > 0) && (id !== "finalistas" || !ocultarInterno)).map(([id, etiquetaAlcance]) => (
                    <button
                      aria-pressed={alcanceDossier === id}
                      className={`h-8 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold transition-all duration-200 ${
                        alcanceDossier === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
                      }`}
                      key={id}
                      onClick={() => setAlcanceDossier(id)}
                      type="button"
                    >
                      {t(etiquetaAlcance)}
                    </button>
                  ))}
                </div>

                {formatoDossier !== "tecnico" && (
                  <>
                    <label className="flex min-w-[10rem] flex-1 flex-col gap-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#7D5A30] sm:max-w-[16rem]">
                      {t("Título de la portada")}
                      <input
                        className="h-8 rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 text-xs font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B]"
                        maxLength={80}
                        onChange={(event) => setTituloDossier(event.target.value)}
                        placeholder={
                          proyectoActivoId === "todos"
                            ? t("Localizaciones de rodaje")
                            : (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? t("Localizaciones de rodaje"))
                        }
                        type="text"
                        value={tituloDossier}
                      />
                    </label>
                    <label className="flex min-w-[8rem] flex-1 flex-col gap-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#7D5A30] sm:max-w-[12rem]">
                      {t("Cliente / productora")}
                      <input
                        className="h-8 rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 text-xs font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B]"
                        maxLength={80}
                        onChange={(event) => setClienteDossier(event.target.value)}
                        placeholder={proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.productora ?? t("Opcional")}
                        type="text"
                        value={clienteDossier}
                      />
                    </label>
                    <div aria-label={t("Tema del dossier")} className="segmento-movil flex shrink-0 rounded-full border border-[#D6D3D1]/70 bg-white p-0.5" role="group">
                      {(
                        [
                          ["claro", "Editorial Claro"],
                          ["oscuro", "Lookbook Oscuro"],
                        ] as const
                      ).map(([id, etiquetaTema]) => (
                        <button
                          aria-pressed={temaDossier === id}
                          className={`h-8 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold transition-all duration-200 ${
                            temaDossier === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
                          }`}
                          key={id}
                          onClick={() => setTemaDossier(id)}
                          type="button"
                        >
                          {t(etiquetaTema)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div aria-label={t("Formato del dossier")} className={`${ocultarInterno ? "hidden" : "flex"} segmento-movil shrink-0 rounded-full border border-[#D6D3D1]/70 bg-white p-0.5`} role="group">
                  {(
                    [
                      ["presentacion", "Presentación (dirección / cliente)"],
                      ["editorial", "Editorial de producción"],
                      ["tecnico", "Ficha técnica completa"],
                    ] as const
                  ).map(([id, etiquetaFormato]) => (
                    <button
                      aria-pressed={formatoDossier === id}
                      className={`h-8 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold transition-all duration-200 ${
                        formatoDossier === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
                      }`}
                      key={id}
                      onClick={() => setFormatoDossier(id)}
                      type="button"
                    >
                      {t(etiquetaFormato)}
                    </button>
                  ))}
                </div>

                {formatoDossier === "tecnico" && !ocultarInterno && (
                  <>
                    {puedeGestionarReal && (
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#465344]">
                      <input
                        checked={ocultarImportes}
                        className="size-3.5 accent-[#14362B]"
                        onChange={(event) => setOcultarImportes(event.target.checked)}
                        type="checkbox"
                      />
                      {t("Ocultar importes económicos")}
                    </label>
                    )}
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#465344]">
                      <input
                        checked={incluirChecklist}
                        className="size-3.5 accent-[#14362B]"
                        onChange={(event) => setIncluirChecklist(event.target.checked)}
                        type="checkbox"
                      />
                      {t("Incluir checklist de scouting técnico")}
                    </label>
                  </>
                )}

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    className="flex h-10 items-center gap-2 rounded-full bg-[#14362B] px-5 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:bg-[#0E271F]"
                    onClick={exportarDossierPdf}
                    type="button"
                  >
                    <Printer size={15} /> {t("Guardar PDF / Imprimir")}
                  </button>
                  <button
                    aria-label={t("Cerrar vista previa")}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6D3D1]/70 text-[#465344] transition-colors hover:bg-[#F4F1EA]"
                    onClick={() => setDossierLocalizaciones(null)}
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="locamad-dossier-scroll min-h-0 flex-1 overflow-y-auto p-2 sm:p-6">
                {!dossierVisibles || dossierVisibles.length === 0 ? (
                  <p className="mx-auto max-w-md py-16 text-center text-sm text-[#6B6962]">
                    {t(alcanceDossier === "finalistas" ? "No hay localizaciones aprobadas o contratadas. Cambia el alcance." : "No hay localizaciones visibles con los filtros actuales. Cambia el alcance.")}
                  </p>
                ) : formatoDossier === "presentacion" || ocultarInterno ? (
                  <DossierLujoAjustado
                    cliente={clienteDossier || (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.productora ?? "")}
                    localizaciones={presentacionDe(dossierVisibles)}
                    tema={temaDossier}
                    titulo={
                      tituloDossier ||
                      (proyectoActivoId === "todos" ? "" : (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? ""))
                    }
                  />
                ) : formatoDossier === "editorial" ? (
                  <DossierEditorial
                    alcance={alcanceDossier}
                    proyecto={proyectoActivoId === "todos" ? null : (proyectos.find((proyecto) => proyecto.id === proyectoActivoId) ?? null)}
                    cliente={clienteDossier || (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.productora ?? "")}
                    gestion={gestionLocal}
                    localizaciones={dossierVisibles}
                    notasJefatura={notasJefatura}
                    ocultarInterno={ocultarInterno}
                    permisosResueltos={ocultarInterno ? undefined : permisosResueltos(gestionLocal)}
                    tema={temaDossier}
                    titulo={
                      tituloDossier ||
                      (proyectoActivoId === "todos" ? "" : (proyectos.find((proyecto) => proyecto.id === proyectoActivoId)?.nombre ?? ""))
                    }
                  />
                ) : (
                  <DossierScouting
                    localizaciones={dossierVisibles}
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
                )}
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
      <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-stone-500">
        {icon && <span className="text-stone-400">{icon}</span>}{t(label)}
      </dt>
      <dd className="mt-1 break-words font-serif text-[15px] leading-6 text-[#111111]">{value ?? t("No especificado")}</dd>
    </div>
  );
}

// Portada editorial para localizaciones sin fotografía: plano arquitectónico según el tipo de espacio.
function PortadaSinFoto({ categoria, nombre, grande = false, latitud, longitud }: { categoria: string; nombre?: string; grande?: boolean; latitud?: number | null; longitud?: number | null }) {
  return <PortadaArquitectonica categoria={categoria} grande={grande} latitud={latitud} longitud={longitud} nombre={nombre} />;
}

/** Editor de nota con borrador local: guarda al perder el foco, al cerrar la ficha o con el botón rápido. */
function NotaScouting({
  valor,
  sincronizada,
  onGuardar,
  anexo = null,
}: {
  /** Texto que se añade al final de la nota (p. ej. el resumen de luz); se aplica una vez por cada n nuevo. */
  anexo?: { n: number; texto: string } | null;
  valor: string;
  sincronizada: boolean;
  onGuardar: (texto: string, manual: boolean) => void;
}) {
  const { t } = useIdioma();
  const [borrador, setBorrador] = useState(valor);
  const borradorRef = useRef(borrador);
  const valorRef = useRef(valor);
  const guardarRef = useRef(onGuardar);
  useEffect(() => {
    borradorRef.current = borrador;
    valorRef.current = valor;
    guardarRef.current = onGuardar;
  });
  const anexoAplicado = useRef(anexo?.n ?? 0);
  useEffect(() => {
    if (!anexo || anexo.n === anexoAplicado.current) return;
    anexoAplicado.current = anexo.n;
    const base = borradorRef.current.trimEnd();
    const nuevo = base ? `${base}\n\n${anexo.texto}` : anexo.texto;
    setBorrador(nuevo);
    guardarRef.current(nuevo, false);
  }, [anexo]);
  // Al desmontar (Esc o cambio de ficha) no se pierde lo escrito.
  useEffect(
    () => () => {
      if (borradorRef.current !== valorRef.current) guardarRef.current(borradorRef.current, false);
    },
    [],
  );
  const pendiente = borrador !== valor;
  return (
    <div className="mt-2.5">
      <textarea
        aria-label={t("Notas de Scouting")}
        className="min-h-36 w-full resize-y rounded-xl border border-[#D6D3D1]/70 bg-white p-3 text-sm leading-6 text-[#111111] outline-none focus:border-[#718a72]"
        maxLength={1500}
        onBlur={() => {
          if (borrador !== valor) onGuardar(borrador, false);
        }}
        onChange={(event) => setBorrador(event.target.value)}
        placeholder={t("Notas rápidas de scouting (se incluyen en la ficha del dossier)")}
        value={borrador}
      />
      <div className="locamad-no-print mt-2 flex items-center justify-between gap-3">
        <span className="text-[11px] text-[#5D645B]">
          {pendiente ? t("Cambios sin guardar") : sincronizada ? t("Guardado y sincronizado") : t("Guardado en este dispositivo")}
        </span>
        <button
          className="h-8 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F] disabled:opacity-40"
          disabled={!pendiente}
          onClick={() => onGuardar(borrador, true)}
          type="button"
        >
          {t("Guardar nota")}
        </button>
      </div>
    </div>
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
      {!sinVerificacion && (
        <span className="etiqueta" data-tono={TONO_SEMAFORO[verificacion.tono]} title={t(verificacion.etiqueta)}>
          {enLetraNormal(t(verificacion.corta))}
        </span>
      )}
      {gestion?.estimado && verificacion.id !== "estimado" && (
        <span className="etiqueta" data-tono="aviso" title="Gálibo, potencia y base inferidos del tipo de lugar">
          {ETIQUETA_ESTIMADO}
        </span>
      )}
      {sonido && <span className="etiqueta" data-tono={TONO_SEMAFORO[sonido.tono]}>{t(sonido.corta)}</span>}
      {epoca && <span className="etiqueta" data-tono={TONO_SEMAFORO[epoca.tono]}>{t(epoca.corta)}</span>}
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
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5D645B]">{t(etiqueta)}</p>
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
            <p className="text-[9px] uppercase tracking-[0.06em] text-[#5D645B]">{t(etiqueta)}</p>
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
  let mejor: { nombre: string; km: number; latitud: number; longitud: number } | null = null;
  for (const candidata of catalogo) {
    if (!candidata.espacioBaseProd || candidata.id === localizacion.id) continue;
    const km = distanciaUrbanaKm(localizacion, candidata);
    if (!mejor || km < mejor.km) mejor = { nombre: candidata.nombre, km, latitud: candidata.latitud, longitud: candidata.longitud };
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
              {localizacion.direccion || t("Dirección pendiente")}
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
                  <ImagenSegura alt={`${localizacion.nombre}, foto de portada`} loading="eager" src={localizacion.fotos[0]} />
                  <figcaption>{t("Foto de portada")}</figcaption>
                </figure>
                {localizacion.fotos.length > 1 && (
                  <div className="locamad-dossier-photos">
                    {localizacion.fotos.slice(1, 7).map((foto, fotoIndice) => (
                      <ImagenSegura alt={`${localizacion.nombre}, fotografía ${fotoIndice + 2}`} key={`${foto}-${fotoIndice}`} loading="eager" src={foto} />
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
              <div><dt>{t("Coordenadas")}</dt><dd>{gestion[localizacion.id]?.ubicacionPendiente ? t(ETIQUETA_SIN_UBICAR) : `${localizacion.latitud.toFixed(5)}, ${localizacion.longitud.toFixed(5)}`}</dd></div>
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

/**
 * Centra una tarjeta en la columna del listado, por debajo de los filtros fijos. Solo desplaza esa columna:
 * `scrollIntoView` movería además la página y sacaría la cabecera de la pantalla.
 */
function llevarTarjetaALaVista(tarjeta: HTMLElement) {
  const lista = tarjeta.closest("section");
  if (!lista || lista.scrollHeight <= lista.clientHeight) {
    tarjeta.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return;
  }
  const filtros = lista.firstElementChild instanceof HTMLElement ? lista.firstElementChild.offsetHeight : 0;
  const caja = tarjeta.getBoundingClientRect();
  const hueco = Math.max(0, lista.clientHeight - filtros - caja.height) / 2;
  const destino = lista.scrollTop + caja.top - lista.getBoundingClientRect().top - filtros - hueco;
  lista.scrollTo({ top: destino, behavior: "smooth" });
  // Mientras el mapa se mueve, el desplazamiento suave puede quedarse sin avanzar: si no ha llegado, se salta.
  window.setTimeout(() => {
    if (Math.abs(lista.scrollTop - Math.max(0, Math.min(destino, lista.scrollHeight - lista.clientHeight))) > 40) lista.scrollTo({ top: destino });
  }, 900);
}

export default function ExploradorLocalizaciones(props: ComponentProps<typeof ExploradorInterno>) {
  // Con la sesión caducada la app se desmonta entera: nada vuelve a escribir en el dispositivo mientras se limpia.
  const caducada = useCaducidadSesion(props.usuario?.sesionCaduca ?? null);
  return (
    <IdiomaProvider>
      {caducada ? (
        <SesionCaducada />
      ) : (
        <ToastProvider>
          <ExploradorInterno {...props} />
        </ToastProvider>
      )}
    </IdiomaProvider>
  );
}
