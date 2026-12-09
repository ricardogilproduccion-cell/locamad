"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Building2,
  Droplets,
  ExternalLink,
  ImagePlus,
  Link2,
  LoaderCircle,
  MapPin,
  PackageOpen,
  Save,
  Search,
  Truck,
  X,
  Zap,
} from "lucide-react";
import type { CoordenadasPunto } from "./MapaPuntoLocalizacion";
import type { Localizacion, ProyectoCatalogo } from "./ExploradorLocalizaciones";
import { categoriaFiscalPorDistrito } from "./CalculadoraLogistica";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import { SelectorTerritorio } from "./SelectorTerritorio";
import { SIN_FILTRO_TERRITORIO, comunidadPorId, capitalDeUnidad, encuadreDeFiltro, esMadridCapital, municipiosDeUnidad, territorioDe, type FiltroTerritorio } from "@/lib/territorio";
import { useIdioma } from "./IdiomaContexto";
import { CamposPropiedadPermisos } from "./PropiedadPermisos";
import { CamposLogisticaRodaje } from "./EntornoRodaje";
import GestorFotos from "./GestorFotos";
import TechScout from "./TechScout";
import PermisoRodaje from "./PermisoRodaje";
import CostesLocalizacion from "./CostesLocalizacion";
import { leerCostes } from "@/lib/costes-localizacion";
import { leerTramite } from "@/lib/tramite-permiso";
import { leerEtiquetas, leyendasFotos, podarEtiquetas, type EtiquetasFoto } from "@/lib/etiquetas-foto";
import { leerFases, podarFases, type FasesFoto } from "@/lib/fases-foto";
import { leerNotasDepartamento, leerTechScout } from "@/lib/tech-scout";
import VisorFotos from "./VisorFotos";
import { podarPies, type PiesFoto } from "@/lib/pies-foto";
import { MAX_NOTA_ARTE } from "@/lib/presentacion-cliente";
import { CLAVES_PROPIEDAD } from "@/lib/propiedad-permisos";
import TarjetaNormativaMadrid from "./TarjetaNormativaMadrid";
import FotosDesdeInternet, { usePegarImagen } from "./FotosDesdeInternet";
import { verificarUrlImagen } from "@/lib/fotos-url";
import { buscarDuplicados, type CandidataDuplicado } from "@/lib/duplicados";
import SelectorLibre from "./SelectorLibre";
import { BotonPulirNota, PanelAnalisisFotos } from "./AsistenteIAHerramientas";
import type { ConfigIA } from "@/lib/asistente-ia";
import { añadirLinea } from "@/lib/asistente-ia-tareas";
import { ENTORNOS, ESTILOS_FICHA, GRUPOS_TIPOLOGIA, ORIENTACIONES_LUZ, TIPOLOGIAS, tipologiaDe, type Tipologia } from "@/lib/tipologias";
import { ETIQUETA_SIN_UBICAR, TIPOLOGIA_POR_DEFECTO, TITULO_POR_DEFECTO, coordenadasOPorDefecto, estaSinUbicar } from "@/lib/ubicacion";
import { orientacionDeTexto } from "@/lib/luz-solar";
import {
  URL_VISOR_CATASTRO,
  direccionDesdeNominatim,
  esEnlaceCortoMaps,
  extraerCoordenadas,
  urlGoogleMaps,
  urlStreetView,
} from "@/lib/direccion";
import {
  OPCIONES_EPOCA,
  OPCIONES_SONIDO,
  SEGUROS_RC,
  clasesTonoSemaforo,
  type AmbitoEspacio,
  type CategoriaFiscal,
  type GestionLocalizacion,
  type NivelEpoca,
  type NivelSonido,
  type TonoSemaforo,
} from "@/lib/gestion-localizacion";

const MapaPuntoLocalizacion = dynamic(() => import("./MapaPuntoLocalizacion"), {
  ssr: false,
  loading: () => <div className="h-full min-h-48 animate-pulse bg-[#e7e9e3]" />,
});

export type EstadoInicial = "PROPUESTA" | "PENDIENTE" | "APROBADA" | "DESCARTADA" | "CONTRATADA";

export type CamposLocalizacion = Pick<
  Localizacion,
  | "nombre"
  | "tipoEspacio"
  | "estilo"
  | "direccion"
  | "municipio"
  | "distritoBarrio"
  | "latitud"
  | "longitud"
  | "potenciaElectricaKw"
  | "galiboCamionesM"
  | "espacioBaseProd"
  | "tomaAgua"
  | "esZbedepCentro"
  | "fotos"
> & {
  /** Orientación o carácter de la luz ("Sur", "Patio interior / luz cenital"…). */
  orientacionLuz?: string | null;
};

export interface ResultadoFormularioLocalizacion {
  datos: CamposLocalizacion;
  gestion: Partial<GestionLocalizacion>;
  estado: EstadoInicial;
  proyectoId: string | null;
  notasJefatura: string;
}

const DISTRITOS_MADRID = [
  "Centro", "Arganzuela", "Retiro", "Salamanca", "Chamartín", "Tetuán", "Chamberí",
  "Fuencarral-El Pardo", "Moncloa-Aravaca", "Latina", "Carabanchel", "Usera", "Puente de Vallecas",
  "Moratalaz", "Ciudad Lineal", "Hortaleza", "Villaverde", "Villa de Vallecas", "Vicálvaro",
  "San Blas-Canillejas", "Barajas",
];

const ETIQUETA_CATEGORIA: Record<CategoriaFiscal, string> = {
  1: "1ª · Centro / ejes principales",
  2: "2ª · Resto M-30",
  3: "3ª · Exterior M-30",
};

const GALIBOS: Array<{ etiqueta: string; valor: number | null }> = [
  { etiqueta: "Sin límite (Exterior)", valor: null },
  { etiqueta: "≥ 4.5m (Tráiler)", valor: 4.5 },
  { etiqueta: "3.5m (Carrozado)", valor: 3.5 },
  { etiqueta: "< 3.0m (Solo furgón)", valor: 2.8 },
];

const POTENCIAS: Array<{ etiqueta: string; valor: number }> = [
  { etiqueta: "0 kW (Requiere grupo)", valor: 0 },
  { etiqueta: "15 kW (Monofásico)", valor: 15 },
  { etiqueta: "50 kW (Trifásico 63A)", valor: 50 },
  { etiqueta: "+100 kW (Industrial)", valor: 100 },
];

const MAX_FOTOS = 8;
// Rectángulo aproximado de la Comunidad de Madrid para restringir Nominatim.
const VIEWBOX_CAM = "-4.58,41.17,-3.05,39.88";

interface Sugerencia {
  id: string;
  nombre: string;
  descripcion: string;
  latitud: number;
  longitud: number;
  address: Record<string, string>;
}

export function placeholderCategoria(tipoEspacio: string) {
  const tipologia = tipologiaDe(tipoEspacio);
  const color = tipologia?.color ?? "#5d6b5b";
  const texto = (tipologia?.etiqueta ?? (tipoEspacio || "Localización")).replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#1f2a22"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 110}" y1="800" x2="${i * 110 + 400}" y2="0"/>`).join("")}</g><text x="80" y="640" font-family="Arial, Helvetica, sans-serif" font-size="30" letter-spacing="8" fill="#ffffff" fill-opacity="0.7">LOCAMAD · SIN FOTOGRAFÍA</text><text x="80" y="710" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" fill="#ffffff">${texto}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const esPlaceholder = (foto: string) => foto.startsWith("data:image/svg+xml");

// Reduce la imagen (máx. 1280 px, JPEG) para que quepa en localStorage.
export function comprimirImagen(archivo: File, ladoMaximo = 1280, calidad = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const imagen = new window.Image();
    imagen.onload = () => {
      const escala = Math.min(1, ladoMaximo / Math.max(imagen.naturalWidth, imagen.naturalHeight));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(imagen.naturalWidth * escala);
      lienzo.height = Math.round(imagen.naturalHeight * escala);
      const contexto = lienzo.getContext("2d");
      URL.revokeObjectURL(url);
      if (!contexto) return reject(new Error("Sin canvas"));
      contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      resolve(lienzo.toDataURL("image/jpeg", calidad));
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Imagen no válida"));
    };
    imagen.src = url;
  });
}

const numeroOVacio = (valor: number | null | undefined) => (valor == null ? "" : String(valor));

function separarEstilos(estilo: string | null | undefined) {
  return (estilo ?? "")
    .split(/[,·]/)
    .map((parte) => parte.trim())
    .filter(Boolean);
}

export default function ModalFormularioLocalizacion({
  modo,
  inicial,
  proyectos,
  catalogo,
  proyectoPorDefecto,
  guardando,
  ocultarPrivado = false,
  ia = null,
  pestanaInicial = "A",
  onCancel,
  onSave,
}: {
  modo: "crear" | "editar";
  inicial?: {
    localizacion: Localizacion;
    gestion?: Partial<GestionLocalizacion>;
    estado: string;
    notasJefatura?: string;
    proyectoId?: string | null;
  };
  proyectos: ProyectoCatalogo[];
  catalogo: CandidataDuplicado[];
  proyectoPorDefecto?: string | null;
  guardando: boolean;
  /** Vista cliente: no se muestran ni se tocan contactos, tarifas ni permisos. */
  ocultarPrivado?: boolean;
  /** Asistente IA con clave propia (solo Administración, Producción y Localizaciones, nunca en vista de cliente). */
  ia?: ConfigIA | null;
  pestanaInicial?: "A" | "B" | "C";
  onCancel: () => void;
  onSave: (resultado: ResultadoFormularioLocalizacion) => void;
}) {
  const base = inicial?.localizacion;
  const gestionInicial = inicial?.gestion ?? {};
  const { t } = useIdioma();

  // --- Ubicación
  const [consulta, setConsulta] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState("");
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([]);
  const [direccion, setDireccion] = useState(base?.direccion ?? "");
  const [municipio, setMunicipio] = useState(base?.municipio ?? "Madrid");
  const [distrito, setDistrito] = useState(base?.distritoBarrio ?? "");
  // Una ficha guardada sin ubicación lleva un punto por defecto que no es el suyo: se abre sin coordenadas.
  const sinUbicarInicial = estaSinUbicar(gestionInicial);
  const [coordenadas, setCoordenadas] = useState<CoordenadasPunto | null>(
    base && !sinUbicarInicial ? { latitud: base.latitud, longitud: base.longitud } : null,
  );
  // ZBEDEP se deduce solo de la ubicación (coordenadas, distrito y dirección); el usuario puede fijarla a mano.
  const [zbedepManual, setZbedepManual] = useState<boolean | null>(() => {
    if (!base || sinUbicarInicial) return null;
    const automatica = evaluarNormativaMadrid(base.latitud, base.longitud, base.distritoBarrio ?? undefined, base.direccion).enZbedep;
    // En una edición, solo se conserva la marca guardada si el usuario la había corregido respecto a la detección.
    return base.esZbedepCentro !== automatica ? base.esZbedepCentro : null;
  });
  const [categoria, setCategoria] = useState<CategoriaFiscal>(
    gestionInicial.categoriaFiscal ??
      (base ? categoriaFiscalPorDistrito({ distritoBarrio: base.distritoBarrio, esZbedepCentro: base.esZbedepCentro }) : 2),
  );
  const [aviso, setAviso] = useState("");

  // Territorio (comunidad y provincia o isla): se deriva del pin y del municipio; el usuario puede asignarlo a mano. Una ubicación
  // nueva (búsqueda, enlace o pin) vuelve a la detección automática.
  const [territorioElegido, setTerritorioElegido] = useState<FiltroTerritorio | null>(null);
  const territorioDerivado = useMemo(
    () => territorioDe({ municipio, direccion, latitud: coordenadas?.latitud, longitud: coordenadas?.longitud }),
    [municipio, direccion, coordenadas],
  );
  const valorTerritorio: FiltroTerritorio = territorioElegido ?? (territorioDerivado ? { comunidad: territorioDerivado.comunidad.id, unidad: territorioDerivado.unidad.id } : SIN_FILTRO_TERRITORIO);
  // ZBEDEP, M-30, SER y categoría fiscal por distrito son de Madrid capital: en otras comunidades no se muestran.
  const enMadridCapital = useMemo(
    () => esMadridCapital({ municipio, direccion, latitud: coordenadas?.latitud, longitud: coordenadas?.longitud }) && (!territorioElegido || territorioElegido.comunidad === "madrid" || territorioElegido.comunidad === ""),
    [municipio, direccion, coordenadas, territorioElegido],
  );
  const encuadreVacio = encuadreDeFiltro(valorTerritorio);
  // La búsqueda de direcciones se acota a la comunidad elegida (por defecto, Madrid).
  const comunidadBusqueda = comunidadPorId(valorTerritorio.comunidad || "madrid") ?? comunidadPorId("madrid");
  const elegirTerritorio = (valor: FiltroTerritorio) => {
    setTerritorioElegido(valor);
    const capital = valor.unidad ? capitalDeUnidad(valor.unidad) : null;
    if (!capital) return;
    // Al elegir provincia o isla se propone su capital como municipio (se puede corregir a mano).
    if (territorioDe({ municipio })?.unidad.id !== valor.unidad) setMunicipio(capital);
    if (valor.comunidad !== "madrid" && (distrito.trim() === "" || DISTRITOS_MADRID.includes(distrito))) setDistrito(capital);
  };

  // Diagnóstico normativo en vivo: se recalcula al cambiar coordenadas, pin, distrito o dirección.
  const normativa = useMemo(
    () => (coordenadas && enMadridCapital ? evaluarNormativaMadrid(coordenadas.latitud, coordenadas.longitud, distrito, direccion) : null),
    [coordenadas, direccion, distrito, enMadridCapital],
  );
  const zbedep = enMadridCapital && (zbedepManual ?? normativa?.enZbedep ?? false);
  const etiquetaZbedep = normativa?.enZbedepCentro
    ? "ZBEDEP Distrito Centro"
    : normativa?.enZbedepPlazaEliptica
      ? "ZBEDEP Plaza Elíptica"
      : "ZBEDEP";
  const setZbedep = setZbedepManual;

  // --- Sección A
  const [pestana, setPestana] = useState<"A" | "B" | "C">(pestanaInicial);
  const [nombre, setNombre] = useState(base?.nombre ?? "");
  const [proyectoId, setProyectoId] = useState(inicial?.proyectoId ?? proyectoPorDefecto ?? "");
  const [estado, setEstado] = useState<EstadoInicial>(
    inicial?.estado === "APROBADA" || inicial?.estado === "PENDIENTE" || inicial?.estado === "DESCARTADA" || inicial?.estado === "CONTRATADA" ? inicial.estado : "PROPUESTA",
  );
  const [tipoEspacio, setTipoEspacio] = useState(base?.tipoEspacio ?? "");
  const [ambito, setAmbito] = useState<AmbitoEspacio | "">(gestionInicial.ambito ?? "");
  const [estilos, setEstilos] = useState<string[]>(separarEstilos(base?.estilo));
  const [epoca, setEpoca] = useState<NivelEpoca | "">(gestionInicial.epoca ?? "");
  const [entorno, setEntorno] = useState(gestionInicial.entorno ?? "");
  const [orientacionLuz, setOrientacionLuz] = useState(base?.orientacionLuz ?? "");
  const [orientacionTocada, setOrientacionTocada] = useState(false);
  const [estiloNuevo, setEstiloNuevo] = useState("");

  // --- Sección B
  const [galibo, setGalibo] = useState(numeroOVacio(base?.galiboCamionesM));
  const [potencia, setPotencia] = useState(numeroOVacio(base?.potenciaElectricaKw));
  const [baseProduccion, setBaseProduccion] = useState(base?.espacioBaseProd ?? false);
  const [agua, setAgua] = useState(base?.tomaAgua ?? false);
  const [accesoCarga, setAccesoCarga] = useState(gestionInicial.accesoCarga ?? false);
  const [sonido, setSonido] = useState<NivelSonido | "">(gestionInicial.sonido ?? "");

  // --- Sección C
  const [fotos, setFotos] = useState<string[]>((base?.fotos ?? []).filter((foto) => !esPlaceholder(foto)));
  const [pies, setPies] = useState<PiesFoto>(gestionInicial.piesFoto ?? {});
  const [etiquetasFoto, setEtiquetasFoto] = useState<EtiquetasFoto>(leerEtiquetas(gestionInicial.etiquetasFoto));
  const [fasesFoto, setFasesFoto] = useState<FasesFoto>(leerFases(gestionInicial.fasesFoto));
  const [notasDepartamento, setNotasDepartamento] = useState(leerNotasDepartamento(gestionInicial.notasDepartamento));
  const [techScout, setTechScout] = useState(leerTechScout(gestionInicial.techScout));
  const [tramite, setTramite] = useState(leerTramite(gestionInicial.tramite));
  const [costes, setCostes] = useState(gestionInicial.costes ?? {});
  const [visorIndice, setVisorIndice] = useState<number | null>(null);
  const [procesandoFotos, setProcesandoFotos] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [propiedad, setPropiedad] = useState<Partial<GestionLocalizacion>>(() =>
    Object.fromEntries(CLAVES_PROPIEDAD.filter((clave) => gestionInicial[clave] !== undefined).map((clave) => [clave, gestionInicial[clave]])),
  );
  const [logistica, setLogistica] = useState<Partial<GestionLocalizacion>>({
    cargaDescarga: gestionInicial.cargaDescarga ?? "",
    vehiculosTecnicos: gestionInicial.vehiculosTecnicos ?? "",
    parkingBase: gestionInicial.parkingBase ?? "",
  });
  const [notas, setNotas] = useState(inicial?.notasJefatura ?? "");
  const [notaArte, setNotaArte] = useState(gestionInicial.notaArte ?? "");
  const [error, setError] = useState("");
  const inputArchivosRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onCancel]);

  const recalcularZona = useCallback(
    (datos: { direccion: string; codigoPostal?: string | null; distrito: string; municipio: string; punto: CoordenadasPunto }) => {
      const enMadrid = esMadridCapital({ municipio: datos.municipio, direccion: datos.direccion, latitud: datos.punto.latitud, longitud: datos.punto.longitud });
      const enZbedep =
        enMadrid &&
        evaluarNormativaMadrid(datos.punto.latitud, datos.punto.longitud, datos.distrito, `${datos.direccion} ${datos.codigoPostal ?? ""}`).enZbedep;
      // Una ubicación nueva (búsqueda, enlace o pin) vuelve a la detección automática.
      setZbedepManual(null);
      setCategoria(categoriaFiscalPorDistrito({ distritoBarrio: datos.distrito, esZbedepCentro: enZbedep }));
    },
    [],
  );

  const aplicarDireccion = useCallback(
    (address: Record<string, string>, punto: CoordenadasPunto, nombreSugerido: string | null) => {
      const postal = direccionDesdeNominatim(address);
      const calle = postal.calle ? `${postal.calle}${postal.numero ? `, ${postal.numero}` : ""}` : "";
      const enMadrid = postal.municipio.toLocaleLowerCase("es") === "madrid";
      const distritoOficial = enMadrid ? (address.city_district?.trim() || postal.distritoBarrio || "") : postal.municipio;
      setCoordenadas(punto);
      setTerritorioElegido(null);
      setDireccion(calle || postal.direccion);
      setMunicipio(postal.municipio);
      setDistrito(distritoOficial);
      if (nombreSugerido) setNombre((actual) => actual || nombreSugerido);
      setAviso(postal.sinCalle ? "No se encontró la calle exacta: revisa la dirección o ajusta el pin." : "");
      recalcularZona({
        direccion: calle || postal.direccion,
        codigoPostal: postal.codigoPostal,
        distrito: distritoOficial,
        municipio: postal.municipio,
        punto,
      });
    },
    [recalcularZona],
  );

  const geocodificarInversa = useCallback(
    async (punto: CoordenadasPunto, nombreSugerido: string | null) => {
      setBuscando(true);
      setErrorBusqueda("");
      try {
        const parametros = new URLSearchParams({
          format: "jsonv2",
          lat: String(punto.latitud),
          lon: String(punto.longitud),
          zoom: "18",
          addressdetails: "1",
          "accept-language": "es",
        });
        const respuesta = await fetch(`https://nominatim.openstreetmap.org/reverse?${parametros}`, {
          signal: AbortSignal.timeout(10000),
        });
        if (!respuesta.ok) throw new Error();
        const datos = (await respuesta.json()) as { address?: Record<string, string> };
        aplicarDireccion(datos.address ?? {}, punto, nombreSugerido);
      } catch {
        setCoordenadas(punto);
        setErrorBusqueda("Coordenadas fijadas, pero no se pudo obtener la dirección. Complétala a mano.");
      } finally {
        setBuscando(false);
      }
    },
    [aplicarDireccion],
  );

  // Alta rápida: enlace de Google Maps (completo o corto) o "lat, lng" → el servidor lo resuelve y geocodifica.
  const [enlaceRapido, setEnlaceRapido] = useState("");
  const [resolviendo, setResolviendo] = useState(false);
  const [errorEnlace, setErrorEnlace] = useState("");
  const resolverEnlace = async () => {
    const texto = enlaceRapido.trim();
    if (!texto || resolviendo) return;
    setResolviendo(true);
    setErrorEnlace("");
    try {
      const respuesta = await fetch("/api/geo/resolver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto }),
        signal: AbortSignal.timeout(25000),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        geocodificado?: boolean;
        latitud?: number;
        longitud?: number;
        nombre?: string | null;
        address?: Record<string, string>;
      };
      if (!respuesta.ok || !datos.ok || typeof datos.latitud !== "number" || typeof datos.longitud !== "number") {
        setErrorEnlace(datos.error ?? "No se pudo resolver el enlace.");
        return;
      }
      const punto = { latitud: datos.latitud, longitud: datos.longitud };
      if (datos.geocodificado) {
        aplicarDireccion(datos.address ?? {}, punto, datos.nombre ?? null);
      } else {
        setCoordenadas(punto);
        setZbedepManual(null);
        setErrorEnlace("Coordenadas fijadas, pero no se pudo obtener la dirección. Complétala a mano.");
      }
      setEnlaceRapido("");
    } catch {
      setErrorEnlace("No se pudo contactar con el servidor. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setResolviendo(false);
    }
  };

  const buscar = async () => {
    const texto = consulta.trim();
    if (!texto) return;
    setSugerencias([]);
    setErrorBusqueda("");

    const coordenadasPegadas = extraerCoordenadas(texto);
    if (coordenadasPegadas) {
      await geocodificarInversa(
        { latitud: coordenadasPegadas.latitud, longitud: coordenadasPegadas.longitud },
        coordenadasPegadas.nombre,
      );
      return;
    }
    if (esEnlaceCortoMaps(texto)) {
      setErrorBusqueda("Los enlaces cortos (maps.app.goo.gl) no se pueden leer: ábrelo y pega la URL completa o las coordenadas.");
      return;
    }

    setBuscando(true);
    try {
      const parametros = new URLSearchParams({
        q: texto,
        format: "jsonv2",
        addressdetails: "1",
        countrycodes: "es",
        limit: "6",
        viewbox: comunidadBusqueda?.viewbox ?? VIEWBOX_CAM,
        bounded: "1",
        "accept-language": "es",
      });
      const respuesta = await fetch(`https://nominatim.openstreetmap.org/search?${parametros}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (!respuesta.ok) throw new Error();
      const lugares = (await respuesta.json()) as Array<{
        osm_type: string;
        osm_id: number;
        name?: string;
        display_name: string;
        lat: string;
        lon: string;
        address?: Record<string, string>;
      }>;
      const resultado = lugares
        .map((lugar) => ({
          id: `${lugar.osm_type}-${lugar.osm_id}`,
          nombre: lugar.name?.trim() || lugar.display_name.split(",")[0].trim(),
          descripcion: direccionDesdeNominatim(lugar.address).direccion || lugar.display_name,
          latitud: Number(lugar.lat),
          longitud: Number(lugar.lon),
          address: lugar.address ?? {},
        }))
        .filter((lugar) => Number.isFinite(lugar.latitud) && Number.isFinite(lugar.longitud));
      if (resultado.length === 0) setErrorBusqueda(`Sin resultados en ${comunidadBusqueda?.nombre ?? "la Comunidad de Madrid"}. Prueba con calle y número o cambia la comunidad autónoma.`);
      setSugerencias(resultado);
    } catch {
      setErrorBusqueda("No se pudo consultar OpenStreetMap. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setBuscando(false);
    }
  };

  const moverPin = useCallback(
    (punto: CoordenadasPunto) => {
      setCoordenadas(punto);
      setTerritorioElegido(null);
      recalcularZona({ direccion, distrito, municipio, punto });
    },
    [direccion, distrito, municipio, recalcularZona],
  );

  const aplicarPlantilla = (plantilla: Tipologia) => {
    setTipoEspacio(plantilla.etiqueta);
    setAmbito(plantilla.ambito);
    setGalibo(numeroOVacio(plantilla.galibo));
    setPotencia(String(plantilla.potencia));
    setBaseProduccion(plantilla.base);
    setAgua(plantilla.agua);
    setAccesoCarga(plantilla.accesoCarga);
    if (plantilla.estilos.length > 0) {
      setEstilos((actuales) => Array.from(new Set([...actuales, ...plantilla.estilos])));
    }
  };

  const añadirArchivos = async (archivos: FileList | File[]) => {
    const imagenes = Array.from(archivos).filter((archivo) => archivo.type.startsWith("image/"));
    const hueco = MAX_FOTOS - fotos.length;
    if (imagenes.length === 0 || hueco <= 0) {
      if (hueco <= 0) setError(`Máximo ${MAX_FOTOS} fotografías por localización.`);
      return;
    }
    setProcesandoFotos(true);
    try {
      const comprimidas = await Promise.all(
        imagenes.slice(0, hueco).map((archivo) => comprimirImagen(archivo).catch(() => null)),
      );
      setFotos((actuales) => [...actuales, ...comprimidas.filter((foto): foto is string => Boolean(foto))].slice(0, MAX_FOTOS));
    } finally {
      setProcesandoFotos(false);
    }
  };

  const incorporarUrlFoto = (url: string) => {
    setFotos((actuales) => (actuales.includes(url) || actuales.length >= MAX_FOTOS ? actuales : [...actuales, url]));
    setError("");
  };

  // Ctrl + V con el modal abierto: imagen del portapapeles o URL de imagen.
  usePegarImagen(true, {
    onArchivo: (archivo) => {
      setPestana("C");
      void añadirArchivos([archivo]);
    },
    onUrl: (url) => {
      setPestana("C");
      void verificarUrlImagen(url).then((resultado) => {
        if (resultado.ok) incorporarUrlFoto(resultado.url);
        else setError(resultado.mensaje);
      });
    },
  });

  const duplicados = useMemo(
    () =>
      coordenadas
        ? buscarDuplicados(
            { id: base?.id, nombre, direccion, latitud: coordenadas.latitud, longitud: coordenadas.longitud },
            catalogo,
          )
        : [],
    [base?.id, catalogo, coordenadas, direccion, nombre],
  );

  const elegirTipologia = (valor: string) => {
    setTipoEspacio(valor);
    // Elegir una tipología conocida rellena los valores habituales; un valor propio no toca nada.
    const conocida = TIPOLOGIAS.find((tipologia) => tipologia.etiqueta === valor);
    if (conocida) aplicarPlantilla(conocida);
  };
  const añadirEstilo = () => {
    const nuevo = estiloNuevo.trim().slice(0, 60);
    if (nuevo) setEstilos((actuales) => (actuales.includes(nuevo) ? actuales : [...actuales, nuevo]));
    setEstiloNuevo("");
  };

  const placeholder = useMemo(() => placeholderCategoria(tipoEspacio || "Localización"), [tipoEspacio]);

  // Una ficha se puede guardar en cualquier momento: lo que falte se completa con valores por defecto y nada bloquea.
  const guardar = () => {
    const numero = (texto: string) => {
      if (texto.trim() === "") return null;
      const valor = Number(texto);
      return Number.isFinite(valor) && valor >= 0 ? valor : null;
    };
    const ubicacion = coordenadasOPorDefecto(coordenadas?.latitud, coordenadas?.longitud);
    const tipo = tipoEspacio.trim() || TIPOLOGIA_POR_DEFECTO;
    const cardinal = orientacionTocada ? orientacionDeTexto(orientacionLuz) : null;

    onSave({
      datos: {
        nombre: nombre.trim() || TITULO_POR_DEFECTO,
        tipoEspacio: tipo,
        estilo: estilos.length > 0 ? estilos.join(", ") : null,
        direccion: direccion.trim(),
        municipio: municipio.trim() || "Madrid",
        distritoBarrio: distrito.trim() || null,
        latitud: ubicacion.latitud,
        longitud: ubicacion.longitud,
        orientacionLuz: orientacionLuz.trim() || null,
        potenciaElectricaKw: numero(potencia),
        galiboCamionesM: numero(galibo),
        espacioBaseProd: baseProduccion,
        tomaAgua: agua,
        esZbedepCentro: zbedep,
        fotos: fotos.length > 0 ? fotos : [placeholderCategoria(tipo)],
      },
      gestion: {
        ...(ocultarPrivado ? {} : { contacto: "", telefono: "", tarifaRodaje: "", tarifaMontaje: "", horario: "", seguro: SEGUROS_RC[0], ...propiedad }),
        ...logistica,
        piesFoto: podarPies(pies, fotos),
        etiquetasFoto: podarEtiquetas(etiquetasFoto, fotos),
        fasesFoto: podarFases(fasesFoto, fotos),
        ...(ocultarPrivado ? {} : { notasDepartamento, techScout, tramite, costes: leerCostes(costes) }),
        notaArte: notaArte.trim(),
        sonido,
        epoca,
        ambito,
        entorno: entorno.trim(),
        ubicacionPendiente: ubicacion.pendiente,
        ...(cardinal ? { orientacionFachada: cardinal } : {}),
        accesoCarga,
        categoriaFiscal: categoria,
        estimado: false,
      },
      estado,
      proyectoId: proyectoId || null,
      notasJefatura: notas,
    });
  };

  const campo = "h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#718a72]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#5D645B]";
  const pildora = (activa: boolean) =>
    `border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
      activa ? "border-[#315d48] bg-[#315d48] text-white" : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
    }`;
  const plantillaActiva = TIPOLOGIAS.find((tipologia) => tipologia.etiqueta === tipoEspacio) ?? null;

  return (
    <div
      aria-label={modo === "crear" ? "Nueva localización" : "Editar localización"}
      aria-modal="true"
      className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={onCancel}
      role="dialog"
    >
      <div
        className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-[#f8f9f6] shadow-xl sm:h-auto sm:max-h-[94dvh]"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Cabecera */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#dfe3db] bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#728071]">
              {modo === "crear" ? "Asistente de alta" : "Edición"} · Jefatura de localizaciones
            </p>
            <h2 className="truncate text-lg font-semibold text-[#111111]">
              {modo === "crear" ? "Nueva localización" : `Editar: ${base?.nombre ?? ""}`}
            </h2>
          </div>
          <button aria-label="Cerrar" className="grid size-9 shrink-0 place-items-center text-[#596158] hover:bg-[#f0f2ed]" onClick={onCancel} type="button">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* 1 · Ubicación inteligente */}
          <section className="border-b border-[#e3e6df] bg-white px-4 py-4 sm:px-6">
            <form
              className="mb-3 flex flex-col gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                void resolverEnlace();
              }}
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">
                {t("Pegar enlace de Google Maps o coordenadas (lat, lng)")}
              </span>
              <div className="flex gap-2">
                <label className="flex h-11 min-w-0 flex-1 items-center gap-2 border border-[#cfd8cd] bg-[#f8f9f6] px-3 focus-within:border-[#315d48]">
                  <Link2 className="shrink-0 text-[#5D645B]" size={17} />
                  <input
                    aria-label={t("Pegar enlace de Google Maps o coordenadas (lat, lng)")}
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#5D645B]"
                    onChange={(event) => setEnlaceRapido(event.target.value)}
                    placeholder="https://maps.app.goo.gl/…  ·  40.41683, -3.70379"
                    value={enlaceRapido}
                  />
                </label>
                <button
                  className="flex h-11 shrink-0 items-center gap-2 border border-[#315d48] bg-white px-4 text-sm font-semibold text-[#315d48] hover:bg-[#f0f5ef] disabled:opacity-60"
                  disabled={resolviendo || !enlaceRapido.trim()}
                  type="submit"
                >
                  {resolviendo ? <LoaderCircle className="animate-spin" size={16} /> : <MapPin size={16} />}
                  <span className="hidden sm:inline">{t("Autocompletar")}</span>
                </button>
              </div>
              {errorEnlace && (
                <p className="text-xs text-[#a33c32]" role="alert">
                  {t(errorEnlace)}
                </p>
              )}
            </form>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void buscar();
              }}
            >
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 border border-[#cfd8cd] bg-[#f8f9f6] px-3 focus-within:border-[#315d48]">
                <Search className="shrink-0 text-[#5D645B]" size={17} />
                <input
                  aria-label="Buscar dirección, edificio o pegar enlace o coordenadas de Google Maps"
                  autoFocus={modo === "crear"}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#5D645B]"
                  onChange={(event) => setConsulta(event.target.value)}
                  placeholder={`Buscar dirección, edificio o pegar enlace/coordenadas de Google Maps en ${comunidadBusqueda?.corto ?? "Madrid"}`}
                  value={consulta}
                />
              </label>
              <button
                className="flex h-11 shrink-0 items-center gap-2 bg-[#315d48] px-4 text-sm font-semibold text-white hover:bg-[#244b39] disabled:opacity-60"
                disabled={buscando || !consulta.trim()}
                type="submit"
              >
                {buscando ? <LoaderCircle className="animate-spin" size={16} /> : <MapPin size={16} />}
                <span className="hidden sm:inline">Localizar</span>
              </button>
            </form>
            {errorBusqueda && <p className="mt-2 text-xs text-[#a33c32]" role="alert">{errorBusqueda}</p>}
            {sugerencias.length > 0 && (
              <ul className="mt-2 max-h-48 overflow-y-auto border border-[#dfe3db] bg-white">
                {sugerencias.map((sugerencia) => (
                  <li key={sugerencia.id}>
                    <button
                      className="flex w-full items-start gap-2 border-b border-[#edf0e9] px-3 py-2 text-left last:border-b-0 hover:bg-[#f0f5ef]"
                      onClick={() => {
                        setSugerencias([]);
                        aplicarDireccion(sugerencia.address, { latitud: sugerencia.latitud, longitud: sugerencia.longitud }, sugerencia.nombre);
                      }}
                      type="button"
                    >
                      <MapPin className="mt-0.5 shrink-0 text-[#315d48]" size={14} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[#111111]">{sugerencia.nombre}</span>
                        <span className="block truncate text-[11px] text-[#5D645B]">{sugerencia.descripcion}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="grid grid-cols-2 gap-3 content-start">
                <label className={`col-span-2 ${etiqueta}`}>
                  Calle y número
                  <input className={`mt-1 ${campo}`} onChange={(event) => setDireccion(event.target.value)} placeholder="Calle Mayor, 5" value={direccion} />
                </label>
                <label className={etiqueta}>
                  Distrito / municipio
                  <input className={`mt-1 ${campo}`} list={enMadridCapital ? "distritos-madrid" : undefined} onChange={(event) => setDistrito(event.target.value)} placeholder="Centro" value={distrito} />
                  <datalist id="distritos-madrid">
                    {DISTRITOS_MADRID.map((nombreDistrito) => <option key={nombreDistrito} value={nombreDistrito} />)}
                  </datalist>
                </label>
                <label className={etiqueta}>
                  Municipio
                  <input className={`mt-1 ${campo}`} list="municipios-unidad" onChange={(event) => { setMunicipio(event.target.value); setTerritorioElegido(null); }} value={municipio} />
                  <datalist id="municipios-unidad">
                    {municipiosDeUnidad(valorTerritorio.unidad).map((nombreMunicipio) => <option key={nombreMunicipio} value={nombreMunicipio} />)}
                  </datalist>
                </label>
                <SelectorTerritorio className="col-span-2 grid grid-cols-2 gap-3" claseCampo={campo} etiquetaClase={etiqueta} onChange={elegirTerritorio} prefijo="formulario" valor={valorTerritorio} />
                <div className="col-span-2 flex flex-wrap items-center gap-2 text-[11px] text-[#596158]">
                  {coordenadas ? (
                    <span className="font-mono">{`${coordenadas.latitud.toFixed(6)}, ${coordenadas.longitud.toFixed(6)}`}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[#8a6410]" data-sin-ubicar>
                      <MapPin aria-hidden="true" size={12} /> {t(ETIQUETA_SIN_UBICAR)}
                      <span className="font-normal text-[#6B6962]">· {t("Puedes guardar la ficha así y ubicarla después.")}</span>
                    </span>
                  )}
                  {coordenadas && (
                    <>
                      <a className="border border-[#dfe3db] bg-white px-2 py-1 font-semibold text-[#315d48] hover:bg-[#f5f6f3]" href={urlStreetView(coordenadas.latitud, coordenadas.longitud)} rel="noreferrer" target="_blank">
                        Abrir Street View
                      </a>
                      <a
                        className="border border-[#dfe3db] bg-white px-2 py-1 font-semibold text-[#596158] hover:bg-[#f5f6f3]"
                        href={URL_VISOR_CATASTRO}
                        onClick={() => void navigator.clipboard?.writeText(`${coordenadas.latitud}, ${coordenadas.longitud}`).catch(() => undefined)}
                        rel="noreferrer"
                        target="_blank"
                        title="Abre el visor y copia las coordenadas al portapapeles"
                      >
                        Sede del Catastro
                      </a>
                      <button
                        className="border border-[#dfe3db] bg-white px-2 py-1 font-semibold text-[#596158] hover:bg-[#f5f6f3] disabled:opacity-50"
                        disabled={buscando}
                        onClick={() => void geocodificarInversa(coordenadas, null)}
                        type="button"
                      >
                        Dirección desde el pin
                      </button>
                    </>
                  )}
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-3">
                  {enMadridCapital && (
                    <>
                      <Interruptor activo={zbedep} etiqueta={etiquetaZbedep} onChange={setZbedep} />
                      <label className="flex items-center gap-2 text-[11px] font-semibold text-[#465344]">
                        Categoría fiscal
                        <select className="h-8 border border-[#dfe3db] bg-white px-2 text-[11px]" onChange={(event) => setCategoria(Number(event.target.value) as CategoriaFiscal)} value={categoria}>
                          {([1, 2, 3] as CategoriaFiscal[]).map((valor) => <option key={valor} value={valor}>{ETIQUETA_CATEGORIA[valor]}</option>)}
                        </select>
                      </label>
                    </>
                  )}
                </div>
                {coordenadas && (
                  <div className="col-span-2 flex flex-wrap items-center gap-2 text-[11px]">
                    {normativa?.enZbedepCentro && (
                      <span className="border border-[#8F3A2B]/40 bg-[#F8E8E4] px-2 py-1 font-bold text-[#8F3A2B]">ZBEDEP Distrito Centro</span>
                    )}
                    {normativa?.enZbedepPlazaEliptica && (
                      <span className="border border-[#8F3A2B]/40 bg-[#F8E8E4] px-2 py-1 font-bold text-[#8F3A2B]">ZBEDEP Plaza Elíptica</span>
                    )}
                    <a
                      className="inline-flex items-center gap-1 border border-[#dfe3db] bg-white px-2 py-1 font-semibold text-[#315d48] hover:bg-[#f5f6f3]"
                      href={urlGoogleMaps({ latitud: coordenadas.latitud, longitud: coordenadas.longitud })}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <ExternalLink size={12} /> {t("Abrir en Google Maps")}
                    </a>
                  </div>
                )}
                {normativa && (
                  <div className="col-span-2">
                    {normativa.enZbedep && zbedepManual === null && (
                      <p className="mb-1.5 text-[11px] font-semibold text-[#8F3A2B]" role="status">
                        ZBEDEP detectada: se ha marcado automáticamente el interruptor.
                      </p>
                    )}
                    <TarjetaNormativaMadrid compacta evaluacion={normativa} />
                  </div>
                )}
                {aviso && <p className="col-span-2 text-[11px] text-[#8a6410]">{aviso}</p>}
                {duplicados.length > 0 && (
                  <div className="col-span-2 border border-[#d9a21b] bg-[#fbf0d2] px-3 py-2 text-[11px] text-[#6b4d12]" role="alert">
                    <p className="font-bold">Posible duplicado en tu catálogo</p>
                    <ul className="mt-1 space-y-0.5">
                      {duplicados.slice(0, 3).map((duplicado) => (
                        <li key={duplicado.id}>
                          {duplicado.nombre} · {duplicado.direccion} ({duplicado.motivos.join(", ")})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="relative h-56 overflow-hidden border border-[#dfe3db] md:h-auto md:min-h-56">
                <MapaPuntoLocalizacion centroVacio={encuadreVacio?.centro} className="absolute inset-0" coordenadas={coordenadas} onChange={moverPin} zoomVacio={encuadreVacio?.zoom} />
                <p className="pointer-events-none absolute bottom-1 left-1 z-[500] bg-white/90 px-1.5 py-0.5 text-[10px] text-[#596158]">
                  Arrastra el pin o haz clic para ajustar
                </p>
              </div>
            </div>
          </section>

          {/* 2 · Plantillas */}
          <section className="border-b border-[#e3e6df] px-4 py-3 sm:px-6">
            <p className={etiqueta}>{t("Plantillas rápidas de scouting")}</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {TIPOLOGIAS.filter((tipologia) => tipologia.rapida).map((plantilla) => (
                <button
                  className={`shrink-0 ${pildora(plantillaActiva?.etiqueta === plantilla.etiqueta)}`}
                  key={plantilla.etiqueta}
                  onClick={() => aplicarPlantilla(plantilla)}
                  type="button"
                >
                  {plantilla.etiqueta}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-[#6B6962]">{t("Todas las tipologías están en «Identidad y estética».")}</p>
          </section>

          {/* 3 · Pestañas */}
          <div className="sticky top-0 z-10 flex border-b border-[#dfe3db] bg-[#f8f9f6] px-4 sm:px-6" role="tablist">
            {([
              ["A", "Identidad y estética"],
              ["B", "Viabilidad técnica"],
              ["C", "Fotos, propiedad y notas"],
            ] as const).map(([id, titulo]) => (
              <button
                aria-selected={pestana === id}
                className={`-mb-px border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                  pestana === id ? "border-[#315d48] text-[#315d48]" : "border-transparent text-[#5D645B] hover:text-[#31382f]"
                }`}
                key={id}
                onClick={() => setPestana(id)}
                role="tab"
                type="button"
              >
                <span className="mr-1 font-mono">{id}</span>
                <span className="hidden sm:inline">· {titulo}</span>
              </button>
            ))}
          </div>

          <div className="px-4 py-5 sm:px-6">
            {pestana === "A" && (
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-3">
                  <label className={etiqueta}>
                    Nombre de la localización
                    <input className={`mt-1 ${campo}`} maxLength={200} onChange={(event) => setNombre(event.target.value)} placeholder={`Ej. Mercado de San Fernando · ${t("si lo dejas vacío: «Localización sin título»")}`} value={nombre} />
                  </label>
                  <label className={etiqueta}>
                    Proyecto asignado
                    <select className={`mt-1 ${campo}`} onChange={(event) => setProyectoId(event.target.value)} value={proyectoId}>
                      <option value="">Sin proyecto</option>
                      {proyectos.map((proyecto) => <option key={proyecto.id} value={proyecto.id}>{proyecto.nombre}</option>)}
                    </select>
                  </label>
                  <div>
                    <p className={etiqueta}>Estado inicial</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {([
                        ["PROPUESTA", "Propuesta"],
                        ["PENDIENTE", "En gestión"],
                        ["APROBADA", "Aprobada"],
                        ["CONTRATADA", "Contratada"],
                        ["DESCARTADA", "Descartada"],
                      ] as const).map(([id, texto]) => (
                        <button className={pildora(estado === id)} key={id} onClick={() => setEstado(id)} type="button">{texto}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className={etiqueta}>{t("Interior / exterior")}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(["Interior", "Exterior", "Mixto"] as const).map((opcion) => (
                        <button className={pildora(ambito === opcion)} key={opcion} onClick={() => setAmbito(ambito === opcion ? "" : opcion)} type="button">{opcion}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className={etiqueta}>{t("Tipología / categoría")}</p>
                    <div className="mt-1.5">
                      <SelectorLibre
                        className={campo}
                        etiqueta={t("Tipología / categoría")}
                        grupos={GRUPOS_TIPOLOGIA.map((grupo) => ({ grupo, opciones: TIPOLOGIAS.filter((tipologia) => tipologia.grupo === grupo).map((tipologia) => tipologia.etiqueta) }))}
                        onChange={elegirTipologia}
                        vacio="Sin clasificar"
                        valor={tipoEspacio}
                      />
                    </div>
                  </div>
                  <div>
                    <p className={etiqueta}>{t("Entorno")}</p>
                    <div className="mt-1.5">
                      <SelectorLibre className={campo} etiqueta={t("Entorno")} grupos={ENTORNOS.map((e) => ({ grupo: e.grupo, opciones: e.opciones }))} onChange={setEntorno} valor={entorno} />
                    </div>
                  </div>
                  <div>
                    <p className={etiqueta}>{t("Orientación y luz")}</p>
                    <div className="mt-1.5">
                      <SelectorLibre
                        className={campo}
                        etiqueta={t("Orientación y luz")}
                        grupos={ORIENTACIONES_LUZ.map((o) => ({ grupo: o.grupo, opciones: o.opciones }))}
                        onChange={(valor) => {
                          setOrientacionLuz(valor);
                          setOrientacionTocada(true);
                        }}
                        valor={orientacionLuz}
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <p className={etiqueta}>Estilo / época</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Array.from(new Set([...ESTILOS_FICHA, ...estilos])).map((estilo) => (
                        <button
                          aria-pressed={estilos.includes(estilo)}
                          className={pildora(estilos.includes(estilo))}
                          key={estilo}
                          onClick={() =>
                            setEstilos((actuales) =>
                              actuales.includes(estilo) ? actuales.filter((item) => item !== estilo) : [...actuales, estilo],
                            )
                          }
                          type="button"
                        >
                          {estilo}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <input
                        aria-label={t("Añadir otro estilo o época")}
                        className={campo}
                        maxLength={60}
                        onChange={(event) => setEstiloNuevo(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            añadirEstilo();
                          }
                        }}
                        placeholder={t("Otro estilo o época…")}
                        value={estiloNuevo}
                      />
                      <button className="h-9 shrink-0 border border-[#dfe3db] bg-white px-3 text-xs font-semibold text-[#315d48] hover:bg-[#f0f5ef] disabled:opacity-50" disabled={!estiloNuevo.trim()} onClick={añadirEstilo} type="button">
                        {t("Añadir")}
                      </button>
                    </div>
                  </div>
                  <Semaforo etiqueta="Ambientación de época" onChange={setEpoca} opciones={OPCIONES_EPOCA} valor={epoca} />
                  <label className={etiqueta}>
                    Nota para dirección y arte
                    <textarea
                      className="mt-1.5 min-h-24 w-full resize-y border border-[#dfe3db] bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72]"
                      maxLength={MAX_NOTA_ARTE}
                      onChange={(event) => setNotaArte(event.target.value)}
                      placeholder="Atmósfera, materiales, colores, encuadres posibles…"
                      value={notaArte}
                    />
                    <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-[#6B6962]">
                      Visible en el enlace de cliente. No incluyas nombres, contactos, precios ni condiciones.
                    </span>
                  </label>
                  {ia && !ocultarPrivado && <BotonPulirNota config={ia} onUsar={(texto) => setNotaArte(texto.slice(0, MAX_NOTA_ARTE))} texto={notaArte} />}
                </div>
              </div>
            )}

            {pestana === "B" && (
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-5">
                  <BloqueRapido
                    etiqueta="Gálibo / acceso camiones"
                    icono={<Truck size={15} />}
                    opciones={GALIBOS.map((opcion) => ({
                      etiqueta: opcion.etiqueta,
                      activa: opcion.valor === null ? galibo === "" : Number(galibo) === opcion.valor,
                      alPulsar: () => setGalibo(numeroOVacio(opcion.valor)),
                    }))}
                    sufijo="m"
                    valor={galibo}
                    onValor={setGalibo}
                    vacio="Sin límite"
                  />
                  <BloqueRapido
                    etiqueta="Potencia eléctrica"
                    icono={<Zap size={15} />}
                    opciones={POTENCIAS.map((opcion) => ({
                      etiqueta: opcion.etiqueta,
                      activa: potencia !== "" && Number(potencia) === opcion.valor,
                      alPulsar: () => setPotencia(String(opcion.valor)),
                    }))}
                    sufijo="kW"
                    valor={potencia}
                    onValor={setPotencia}
                    vacio="Sin dato"
                  />
                  <Semaforo etiqueta="Sonido directo" onChange={setSonido} opciones={OPCIONES_SONIDO} valor={sonido} />
                </div>
                <div className="grid content-start gap-2 sm:grid-cols-2">
                  <ToggleGrande activo={baseProduccion} etiqueta="Dispone de base de producción" icono={<Building2 size={20} />} onChange={setBaseProduccion} />
                  <ToggleGrande activo={agua} etiqueta="Toma de agua accesible" icono={<Droplets size={20} />} onChange={setAgua} />
                  <ToggleGrande activo={accesoCarga} etiqueta="Acceso directo de carga/descarga / Montacargas" icono={<PackageOpen size={20} />} onChange={setAccesoCarga} />
                  {enMadridCapital && <ToggleGrande activo={zbedep} etiqueta={etiquetaZbedep} icono={<MapPin size={20} />} onChange={setZbedep} />}
                </div>
                <div className="md:col-span-full">
                  <CamposLogisticaRodaje onChange={(cambios) => setLogistica((actual) => ({ ...actual, ...cambios }))} valor={logistica} />
                </div>
              </div>
            )}

            {pestana === "C" && (
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <p className={etiqueta}>Galería fotográfica ({fotos.length}/{MAX_FOTOS})</p>
                  <div
                    className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed px-4 py-5 text-center transition-colors ${
                      arrastrando ? "border-[#315d48] bg-[#e8f0e9]" : "border-[#cfd8cd] bg-white hover:border-[#9eac9d]"
                    }`}
                    onClick={() => inputArchivosRef.current?.click()}
                    onDragLeave={() => setArrastrando(false)}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setArrastrando(true);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setArrastrando(false);
                      void añadirArchivos(event.dataTransfer.files);
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    {procesandoFotos ? <LoaderCircle className="animate-spin text-[#315d48]" size={22} /> : <ImagePlus className="text-[#5D645B]" size={22} />}
                    <p className="text-xs font-semibold text-[#31382f]">Arrastra fotos aquí o haz clic para seleccionarlas</p>
                    <p className="text-[10px] text-[#5D645B]">Se comprimen automáticamente (máx. 1280 px) para guardarse en el navegador</p>
                    <input
                      accept="image/*"
                      className="hidden"
                      multiple
                      onChange={(event) => {
                        if (event.target.files) void añadirArchivos(event.target.files);
                        event.target.value = "";
                      }}
                      ref={inputArchivosRef}
                      type="file"
                    />
                  </div>
                  <div className="mt-3">
                    <FotosDesdeInternet fotosActuales={fotos.length} onAñadir={(url) => incorporarUrlFoto(url)} />
                  </div>
                  {ia && !ocultarPrivado && (
                    <div className="mt-3">
                      <PanelAnalisisFotos
                        aplicadores={{
                          categoria: setTipoEspacio,
                          ambito: setAmbito,
                          estilos: (nuevos) => setEstilos((actuales) => [...new Set([...actuales, ...nuevos])]),
                          epoca: setEpoca,
                          entorno: setEntorno,
                          orientacion: (valor) => {
                            setOrientacionLuz(valor);
                            setOrientacionTocada(true);
                          },
                          sonido: setSonido,
                          notaArte: (lineas) => setNotaArte((actual) => lineas.reduce((texto, linea) => añadirLinea(texto, linea, MAX_NOTA_ARTE), actual)),
                          notaLogistica: (lineas) => setNotas((actual) => lineas.reduce((texto, linea) => añadirLinea(texto, linea, 1500), actual)),
                        }}
                        config={ia}
                        fotos={fotos}
                      />
                    </div>
                  )}
                  <div className="mt-3">
                    {fotos.length > 0 ? (
                      <GestorFotos
                        editable
                        fotos={fotos}
                        etiquetas={etiquetasFoto}
                        fases={fasesFoto}
                        onFases={setFasesFoto}
                        onAmpliar={setVisorIndice}
                        onCambiar={(nuevas, nuevosPies) => {
                          setFotos(nuevas);
                          setPies(nuevosPies);
                        }}
                        onEtiquetas={setEtiquetasFoto}
                        pies={pies}
                      />
                    ) : (
                      <figure className="relative aspect-[4/3] w-40 overflow-hidden border border-[#dfe3db] bg-[#edf1ea]">
                        <Image alt="Placeholder automático" className="object-cover" fill sizes="160px" src={placeholder} unoptimized />
                        <figcaption className="absolute inset-x-0 bottom-0 bg-black/50 px-1 py-0.5 text-center text-[9px] text-white">Placeholder automático</figcaption>
                      </figure>
                    )}
                  </div>
                  {visorIndice !== null && <VisorFotos fotos={fotos} inicio={visorIndice} onCerrar={() => setVisorIndice(null)} pies={leyendasFotos(fotos, pies, etiquetasFoto)} titulo={nombre || "Localización"} />}
                </div>
                <div className="grid content-start grid-cols-2 gap-3">
                  {!ocultarPrivado && (
                    <div className="col-span-2">
                      <CamposPropiedadPermisos onChange={(cambios) => setPropiedad((actual) => ({ ...actual, ...cambios }))} prefijo="formulario" valor={propiedad} />
                    </div>
                  )}
                  {!ocultarPrivado && (
                    <div className="col-span-2 space-y-3">
                      <PermisoRodaje
                        editable
                        gestion={{ tramite, permisoEstado: propiedad.permisoEstado, permisoFecha: propiedad.permisoFecha }}
                        onChange={(cambios) => {
                          if (cambios.tramite) setTramite(cambios.tramite);
                          setPropiedad((actual) => ({ ...actual, permisoEstado: cambios.permisoEstado ?? actual.permisoEstado, permisoFecha: cambios.permisoFecha ?? actual.permisoFecha }));
                        }}
                        prefijo="formulario-permiso"
                        ubicacion={{ municipio, direccion, latitud: coordenadas?.latitud, longitud: coordenadas?.longitud, fechaRodaje: gestionInicial.fechaRodaje || undefined }}
                      />
                      <CostesLocalizacion
                        editable
                        gestion={{ tarifaRodaje: propiedad.tarifaRodaje, tarifaMontaje: propiedad.tarifaMontaje, costes }}
                        jornadasMontaje={gestionInicial.jornadasMontaje ?? 1}
                        jornadasRodaje={gestionInicial.jornadasRodaje ?? 1}
                        onChange={(cambios) => {
                          if (cambios.costes) setCostes(cambios.costes);
                          if (cambios.tarifaRodaje !== undefined) setPropiedad((actual) => ({ ...actual, tarifaRodaje: cambios.tarifaRodaje }));
                        }}
                        prefijo="formulario-costes"
                      />
                    </div>
                  )}
                  {!ocultarPrivado && (
                    <div className="col-span-2">
                      <TechScout editable notas={notasDepartamento} onNotas={setNotasDepartamento} onTechScout={setTechScout} prefijo="formulario" techScout={techScout} />
                    </div>
                  )}
                  <label className={`col-span-2 ${etiqueta}`}>
                    Notas logísticas de jefatura
                    <textarea
                      className="mt-1 min-h-24 w-full resize-y border border-[#dfe3db] bg-white p-2.5 text-sm text-[#111111] outline-none focus:border-[#718a72]"
                      maxLength={1500}
                      onChange={(event) => setNotas(event.target.value)}
                      placeholder="Accesos, vecinos, horarios de comunidad, puntos de enganche…"
                      value={notas}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pie */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#dfe3db] bg-white px-4 py-3 sm:px-6">
          <p className="min-w-0 text-xs text-[#a33c32]" role="alert">{error}</p>
          <div className="ml-auto flex gap-2">
            <button className="h-10 border border-[#dfe3db] px-4 text-sm font-semibold text-[#596158] hover:bg-[#f5f6f3]" onClick={onCancel} type="button">
              Cancelar
            </button>
            <button
              className="flex h-10 items-center gap-2 bg-[#1769aa] px-5 text-sm font-semibold text-white hover:bg-[#12558b] disabled:opacity-60"
              disabled={guardando || procesandoFotos}
              onClick={guardar}
              type="button"
            >
              {guardando ? <LoaderCircle className="animate-spin" size={16} /> : <Save size={16} />}
              {modo === "crear" ? "Guardar localización" : "Guardar cambios"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function Interruptor({ activo, etiqueta, onChange }: { activo: boolean; etiqueta: string; onChange: (valor: boolean) => void }) {
  return (
    <button aria-checked={activo} className="flex items-center gap-2 text-[11px] font-semibold text-[#465344]" onClick={() => onChange(!activo)} role="switch" type="button">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${activo ? "bg-[#a24e32]" : "bg-[#cfd5cb]"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${activo ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {etiqueta}
    </button>
  );
}

function ToggleGrande({ activo, etiqueta, icono, onChange }: { activo: boolean; etiqueta: string; icono: React.ReactNode; onChange: (valor: boolean) => void }) {
  return (
    <button
      aria-pressed={activo}
      className={`flex min-h-20 items-center gap-3 border-2 px-3 py-3 text-left text-xs font-semibold transition-colors ${
        activo ? "border-[#315d48] bg-[#e8f0e9] text-[#244b39]" : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
      }`}
      onClick={() => onChange(!activo)}
      type="button"
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${activo ? "bg-[#315d48] text-white" : "bg-[#f0f2ed] text-[#5D645B]"}`}>{icono}</span>
      <span>
        {etiqueta}
        <span className="mt-0.5 block text-[10px] font-normal opacity-75">{activo ? "Sí" : "No"}</span>
      </span>
    </button>
  );
}

function BloqueRapido({
  etiqueta,
  icono,
  opciones,
  valor,
  onValor,
  sufijo,
  vacio,
}: {
  etiqueta: string;
  icono: React.ReactNode;
  opciones: Array<{ etiqueta: string; activa: boolean; alPulsar: () => void }>;
  valor: string;
  onValor: (valor: string) => void;
  sufijo: string;
  vacio: string;
}) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#5D645B]">
        {icono} {etiqueta}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {opciones.map((opcion) => (
          <button
            className={`border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              opcion.activa ? "border-[#315d48] bg-[#315d48] text-white" : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
            }`}
            key={opcion.etiqueta}
            onClick={opcion.alPulsar}
            type="button"
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>
      <label className="mt-2 flex h-9 w-44 items-center gap-2 border border-[#dfe3db] bg-white px-2.5 focus-within:border-[#718a72]">
        <input
          aria-label={`${etiqueta} (valor exacto)`}
          className="w-full min-w-0 bg-transparent text-sm outline-none"
          inputMode="decimal"
          min={0}
          onChange={(event) => onValor(event.target.value)}
          placeholder={vacio}
          step="0.1"
          type="number"
          value={valor}
        />
        <span className="text-[11px] text-[#5D645B]">{sufijo}</span>
      </label>
    </div>
  );
}

function Semaforo<T extends string>({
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
  const puntos: Record<TonoSemaforo, string> = { verde: "bg-[#3f9a5f]", ambar: "bg-[#d9a21b]", rojo: "bg-[#c4503f]" };
  return (
    <div aria-label={etiqueta} role="radiogroup">
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#5D645B]">{etiqueta}</p>
      <div className="mt-1.5 grid gap-1">
        {opciones.map((opcion) => {
          const activa = valor === opcion.id;
          return (
            <button
              aria-checked={activa}
              className={`flex items-center gap-2 border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                activa ? `border-current font-semibold ${clasesTonoSemaforo[opcion.tono]}` : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
              }`}
              key={opcion.id}
              onClick={() => onChange(activa ? "" : opcion.id)}
              role="radio"
              type="button"
            >
              <span className={`size-2.5 shrink-0 rounded-full ${puntos[opcion.tono]}`} />
              {opcion.etiqueta}
            </button>
          );
        })}
      </div>
    </div>
  );
}
