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
  Star,
  Trash2,
  Truck,
  X,
  Zap,
} from "lucide-react";
import type { CoordenadasPunto } from "./MapaPuntoLocalizacion";
import type { Localizacion, ProyectoCatalogo } from "./ExploradorLocalizaciones";
import { categoriaFiscalPorDistrito } from "./CalculadoraLogistica";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import { useIdioma } from "./IdiomaContexto";
import TarjetaNormativaMadrid from "./TarjetaNormativaMadrid";
import FotosDesdeInternet, { usePegarImagen } from "./FotosDesdeInternet";
import { verificarUrlImagen } from "@/lib/fotos-url";
import { buscarDuplicados, type CandidataDuplicado } from "@/lib/duplicados";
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
  parseImporte,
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

export type EstadoInicial = "PROPUESTA" | "PENDIENTE" | "APROBADA" | "DESCARTADA";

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
>;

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

const ESTILOS = [
  "Años 70-80 / Vintage", "Brutalismo", "Industrial", "Clásico / Histórico", "Contemporáneo",
  "Modernista", "Minimalista", "Rústico", "Castizo / Madrid antiguo",
];

const ETIQUETA_CATEGORIA: Record<CategoriaFiscal, string> = {
  1: "1ª · Centro / ejes principales",
  2: "2ª · Resto M-30",
  3: "3ª · Exterior M-30",
};

interface Plantilla {
  id: string;
  etiqueta: string;
  tipoEspacio: string;
  ambito: AmbitoEspacio;
  galibo: number | null;
  potencia: number;
  base: boolean;
  agua: boolean;
  accesoCarga: boolean;
  estilos: string[];
  color: string;
}

const PLANTILLAS: Plantilla[] = [
  { id: "via", etiqueta: "Vía Pública / Calle", tipoEspacio: "Vía pública", ambito: "Exterior", galibo: null, potencia: 0, base: false, agua: false, accesoCarga: true, estilos: [], color: "#4b7a9b" },
  { id: "nave", etiqueta: "Nave / Industrial", tipoEspacio: "Nave industrial", ambito: "Mixto", galibo: 4.5, potencia: 50, base: true, agua: true, accesoCarga: true, estilos: ["Industrial"], color: "#6b6f74" },
  { id: "vivienda", etiqueta: "Vivienda / Piso", tipoEspacio: "Vivienda", ambito: "Interior", galibo: null, potencia: 15, base: false, agua: true, accesoCarga: false, estilos: [], color: "#a4724f" },
  { id: "institucional", etiqueta: "Institucional / Brutalismo", tipoEspacio: "Edificio institucional", ambito: "Mixto", galibo: 4, potencia: 50, base: true, agua: true, accesoCarga: true, estilos: ["Brutalismo"], color: "#7b7466" },
  { id: "comercio", etiqueta: "Comercio / Hostelería", tipoEspacio: "Local comercial", ambito: "Interior", galibo: null, potencia: 15, base: false, agua: true, accesoCarga: false, estilos: [], color: "#b0613f" },
  { id: "finca", etiqueta: "Finca / Rústico", tipoEspacio: "Finca rústica", ambito: "Exterior", galibo: null, potencia: 0, base: true, agua: false, accesoCarga: true, estilos: ["Rústico"], color: "#5f7d4a" },
];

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

function plantillaDeTipo(tipoEspacio: string) {
  const tipo = tipoEspacio.toLocaleLowerCase("es");
  return (
    PLANTILLAS.find((plantilla) => plantilla.tipoEspacio.toLocaleLowerCase("es") === tipo) ??
    PLANTILLAS.find((plantilla) =>
      ({
        via: /exterior|v[ií]a|plaza|calle|parque/,
        nave: /nave|industrial|f[aá]brica|almac[eé]n/,
        vivienda: /vivienda|piso|palacete|casa|[aá]tico/,
        institucional: /institucional|hospital|comisar/,
        comercio: /comercial|tienda|local|hostel|bar|restaurante/,
        finca: /finca|r[uú]stic/,
      })[plantilla.id]?.test(tipo),
    ) ??
    null
  );
}

export function placeholderCategoria(tipoEspacio: string) {
  const plantilla = plantillaDeTipo(tipoEspacio);
  const color = plantilla?.color ?? "#5d6b5b";
  const texto = (plantilla?.etiqueta ?? tipoEspacio ?? "Localización").replace(/[<>&"]/g, "");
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
  const [coordenadas, setCoordenadas] = useState<CoordenadasPunto | null>(
    base ? { latitud: base.latitud, longitud: base.longitud } : null,
  );
  // ZBEDEP se deduce solo de la ubicación (coordenadas, distrito y dirección); el usuario puede fijarla a mano.
  const [zbedepManual, setZbedepManual] = useState<boolean | null>(() => {
    if (!base) return null;
    const automatica = evaluarNormativaMadrid(base.latitud, base.longitud, base.distritoBarrio ?? undefined, base.direccion).enZbedep;
    // En una edición, solo se conserva la marca guardada si el usuario la había corregido respecto a la detección.
    return base.esZbedepCentro !== automatica ? base.esZbedepCentro : null;
  });
  const [categoria, setCategoria] = useState<CategoriaFiscal>(
    gestionInicial.categoriaFiscal ??
      (base ? categoriaFiscalPorDistrito({ distritoBarrio: base.distritoBarrio, esZbedepCentro: base.esZbedepCentro }) : 2),
  );
  const [aviso, setAviso] = useState("");

  // Diagnóstico normativo en vivo: se recalcula al cambiar coordenadas, pin, distrito o dirección.
  const normativa = useMemo(
    () => (coordenadas ? evaluarNormativaMadrid(coordenadas.latitud, coordenadas.longitud, distrito, direccion) : null),
    [coordenadas, direccion, distrito],
  );
  const zbedep = zbedepManual ?? normativa?.enZbedep ?? false;
  const etiquetaZbedep = normativa?.enZbedepCentro
    ? "ZBEDEP Distrito Centro"
    : normativa?.enZbedepPlazaEliptica
      ? "ZBEDEP Plaza Elíptica"
      : "ZBEDEP";
  const setZbedep = setZbedepManual;

  // --- Sección A
  const [pestana, setPestana] = useState<"A" | "B" | "C">("A");
  const [nombre, setNombre] = useState(base?.nombre ?? "");
  const [proyectoId, setProyectoId] = useState(inicial?.proyectoId ?? proyectoPorDefecto ?? "");
  const [estado, setEstado] = useState<EstadoInicial>(
    inicial?.estado === "APROBADA" || inicial?.estado === "PENDIENTE" ? inicial.estado : "PROPUESTA",
  );
  const [tipoEspacio, setTipoEspacio] = useState(base?.tipoEspacio ?? "");
  const [ambito, setAmbito] = useState<AmbitoEspacio | "">(gestionInicial.ambito ?? "");
  const [estilos, setEstilos] = useState<string[]>(separarEstilos(base?.estilo));
  const [epoca, setEpoca] = useState<NivelEpoca | "">(gestionInicial.epoca ?? "");

  // --- Sección B
  const [galibo, setGalibo] = useState(numeroOVacio(base?.galiboCamionesM));
  const [potencia, setPotencia] = useState(numeroOVacio(base?.potenciaElectricaKw));
  const [baseProduccion, setBaseProduccion] = useState(base?.espacioBaseProd ?? false);
  const [agua, setAgua] = useState(base?.tomaAgua ?? false);
  const [accesoCarga, setAccesoCarga] = useState(gestionInicial.accesoCarga ?? false);
  const [sonido, setSonido] = useState<NivelSonido | "">(gestionInicial.sonido ?? "");

  // --- Sección C
  const [fotos, setFotos] = useState<string[]>((base?.fotos ?? []).filter((foto) => !esPlaceholder(foto)));
  const [procesandoFotos, setProcesandoFotos] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [contacto, setContacto] = useState(gestionInicial.contacto ?? "");
  const [telefono, setTelefono] = useState(gestionInicial.telefono ?? "");
  const [tarifaRodaje, setTarifaRodaje] = useState(gestionInicial.tarifaRodaje ?? "");
  const [tarifaMontaje, setTarifaMontaje] = useState(gestionInicial.tarifaMontaje ?? "");
  const [seguro, setSeguro] = useState(gestionInicial.seguro ?? SEGUROS_RC[0]);
  const [horario, setHorario] = useState(gestionInicial.horario ?? "");
  const [notas, setNotas] = useState(inicial?.notasJefatura ?? "");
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
      const enMadrid = datos.municipio.trim() === "" || datos.municipio.toLocaleLowerCase("es").includes("madrid");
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
        viewbox: VIEWBOX_CAM,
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
      if (resultado.length === 0) setErrorBusqueda("Sin resultados en la Comunidad de Madrid. Prueba con calle y número.");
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
      recalcularZona({ direccion, distrito, municipio, punto });
    },
    [direccion, distrito, municipio, recalcularZona],
  );

  const aplicarPlantilla = (plantilla: Plantilla) => {
    setTipoEspacio(plantilla.tipoEspacio);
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

  const placeholder = useMemo(() => placeholderCategoria(tipoEspacio || "Localización"), [tipoEspacio]);

  const guardar = () => {
    if (!nombre.trim()) return fallo("A", "Indica el nombre de la localización.");
    if (!coordenadas) return fallo("A", "Busca la dirección o pega unas coordenadas para fijar la ubicación.");
    if (!direccion.trim()) return fallo("A", "Indica la calle y el número.");
    if (!tipoEspacio.trim()) return fallo("A", "Elige una plantilla o tipo de espacio.");

    const potenciaNumero = potencia.trim() === "" ? null : Number(potencia);
    const galiboNumero = galibo.trim() === "" ? null : Number(galibo);
    if ((potenciaNumero !== null && (!Number.isFinite(potenciaNumero) || potenciaNumero < 0)) ||
      (galiboNumero !== null && (!Number.isFinite(galiboNumero) || galiboNumero < 0))) {
      return fallo("B", "La potencia y el gálibo deben ser números iguales o mayores que cero.");
    }

    onSave({
      datos: {
        nombre: nombre.trim(),
        tipoEspacio: tipoEspacio.trim(),
        estilo: estilos.length > 0 ? estilos.join(", ") : null,
        direccion: direccion.trim(),
        municipio: municipio.trim() || "Madrid",
        distritoBarrio: distrito.trim() || null,
        latitud: coordenadas.latitud,
        longitud: coordenadas.longitud,
        potenciaElectricaKw: potenciaNumero,
        galiboCamionesM: galiboNumero,
        espacioBaseProd: baseProduccion,
        tomaAgua: agua,
        esZbedepCentro: zbedep,
        fotos: fotos.length > 0 ? fotos : [placeholder],
      },
      gestion: {
        contacto: contacto.trim(),
        telefono: telefono.trim(),
        tarifaRodaje,
        tarifaMontaje,
        seguro,
        horario: horario.trim(),
        sonido,
        epoca,
        ambito,
        accesoCarga,
        categoriaFiscal: categoria,
        estimado: false,
      },
      estado,
      proyectoId: proyectoId || null,
      notasJefatura: notas,
    });
  };

  function fallo(seccion: "A" | "B" | "C", mensaje: string) {
    setPestana(seccion);
    setError(mensaje);
  }

  const campo = "h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#718a72]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#71806f]";
  const pildora = (activa: boolean) =>
    `border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
      activa ? "border-[#315d48] bg-[#315d48] text-white" : "border-[#dfe3db] bg-white text-[#596158] hover:border-[#9eac9d]"
    }`;
  const plantillaActiva = plantillaDeTipo(tipoEspacio);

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
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">
                {t("Pegar enlace de Google Maps o coordenadas (lat, lng)")}
              </span>
              <div className="flex gap-2">
                <label className="flex h-11 min-w-0 flex-1 items-center gap-2 border border-[#cfd8cd] bg-[#f8f9f6] px-3 focus-within:border-[#315d48]">
                  <Link2 className="shrink-0 text-[#71806f]" size={17} />
                  <input
                    aria-label={t("Pegar enlace de Google Maps o coordenadas (lat, lng)")}
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#8a9188]"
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
                <Search className="shrink-0 text-[#71806f]" size={17} />
                <input
                  aria-label="Buscar dirección, edificio o pegar enlace o coordenadas de Google Maps"
                  autoFocus={modo === "crear"}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#8a9188]"
                  onChange={(event) => setConsulta(event.target.value)}
                  placeholder="Buscar dirección, edificio o pegar enlace/coordenadas de Google Maps en Madrid"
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
                        <span className="block truncate text-[11px] text-[#747b72]">{sugerencia.descripcion}</span>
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
                  <input className={`mt-1 ${campo}`} list="distritos-madrid" onChange={(event) => setDistrito(event.target.value)} placeholder="Centro" value={distrito} />
                  <datalist id="distritos-madrid">
                    {DISTRITOS_MADRID.map((nombreDistrito) => <option key={nombreDistrito} value={nombreDistrito} />)}
                  </datalist>
                </label>
                <label className={etiqueta}>
                  Municipio
                  <input className={`mt-1 ${campo}`} onChange={(event) => setMunicipio(event.target.value)} value={municipio} />
                </label>
                <div className="col-span-2 flex flex-wrap items-center gap-2 text-[11px] text-[#596158]">
                  <span className="font-mono">
                    {coordenadas ? `${coordenadas.latitud.toFixed(6)}, ${coordenadas.longitud.toFixed(6)}` : "Sin coordenadas"}
                  </span>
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
                  <Interruptor activo={zbedep} etiqueta={etiquetaZbedep} onChange={setZbedep} />
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-[#465344]">
                    Categoría fiscal
                    <select className="h-8 border border-[#dfe3db] bg-white px-2 text-[11px]" onChange={(event) => setCategoria(Number(event.target.value) as CategoriaFiscal)} value={categoria}>
                      {([1, 2, 3] as CategoriaFiscal[]).map((valor) => <option key={valor} value={valor}>{ETIQUETA_CATEGORIA[valor]}</option>)}
                    </select>
                  </label>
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
                <MapaPuntoLocalizacion className="absolute inset-0" coordenadas={coordenadas} onChange={moverPin} />
                <p className="pointer-events-none absolute bottom-1 left-1 z-[500] bg-white/90 px-1.5 py-0.5 text-[10px] text-[#596158]">
                  Arrastra el pin o haz clic para ajustar
                </p>
              </div>
            </div>
          </section>

          {/* 2 · Plantillas */}
          <section className="border-b border-[#e3e6df] px-4 py-3 sm:px-6">
            <p className={etiqueta}>Plantillas rápidas de scouting</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {PLANTILLAS.map((plantilla) => (
                <button
                  className={`shrink-0 ${pildora(plantillaActiva?.id === plantilla.id)}`}
                  key={plantilla.id}
                  onClick={() => aplicarPlantilla(plantilla)}
                  type="button"
                >
                  {plantilla.etiqueta}
                </button>
              ))}
            </div>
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
                  pestana === id ? "border-[#315d48] text-[#315d48]" : "border-transparent text-[#747b72] hover:text-[#31382f]"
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
                    <input className={`mt-1 ${campo}`} maxLength={200} onChange={(event) => setNombre(event.target.value)} placeholder="Ej. Mercado de San Fernando" value={nombre} />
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
                      ] as const).map(([id, texto]) => (
                        <button className={pildora(estado === id)} key={id} onClick={() => setEstado(id)} type="button">{texto}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className={etiqueta}>Tipo de espacio</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(["Interior", "Exterior", "Mixto"] as const).map((opcion) => (
                        <button className={pildora(ambito === opcion)} key={opcion} onClick={() => setAmbito(ambito === opcion ? "" : opcion)} type="button">{opcion}</button>
                      ))}
                    </div>
                    <input
                      aria-label="Categoría del espacio"
                      className={`mt-2 ${campo}`}
                      maxLength={120}
                      onChange={(event) => setTipoEspacio(event.target.value)}
                      placeholder="Categoría (rellenada por la plantilla)"
                      value={tipoEspacio}
                    />
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <p className={etiqueta}>Estilo / época</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Array.from(new Set([...ESTILOS, ...estilos])).map((estilo) => (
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
                  </div>
                  <Semaforo etiqueta="Ambientación de época" onChange={setEpoca} opciones={OPCIONES_EPOCA} valor={epoca} />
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
                  <ToggleGrande activo={zbedep} etiqueta={etiquetaZbedep} icono={<MapPin size={20} />} onChange={setZbedep} />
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
                    {procesandoFotos ? <LoaderCircle className="animate-spin text-[#315d48]" size={22} /> : <ImagePlus className="text-[#71806f]" size={22} />}
                    <p className="text-xs font-semibold text-[#31382f]">Arrastra fotos aquí o haz clic para seleccionarlas</p>
                    <p className="text-[10px] text-[#7b8179]">Se comprimen automáticamente (máx. 1280 px) para guardarse en el navegador</p>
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
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {(fotos.length > 0 ? fotos : [placeholder]).map((foto, indice) => (
                      <figure className="group relative aspect-[4/3] overflow-hidden border border-[#dfe3db] bg-[#edf1ea]" key={`${indice}-${foto.slice(-24)}`}>
                        <Image alt={`Foto ${indice + 1}`} className="object-cover" fill sizes="160px" src={foto} unoptimized />
                        {fotos.length === 0 ? (
                          <figcaption className="absolute inset-x-0 bottom-0 bg-black/50 px-1 py-0.5 text-center text-[9px] text-white">Placeholder automático</figcaption>
                        ) : (
                          <>
                            {indice === 0 && <figcaption className="absolute left-0 top-0 bg-[#315d48] px-1.5 py-0.5 text-[9px] font-bold text-white">PORTADA</figcaption>}
                            <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/60 p-1">
                              {indice > 0 && (
                                <button
                                  aria-label="Marcar como portada"
                                  className="grid size-6 place-items-center bg-white/90 text-[#8a6410]"
                                  onClick={() => setFotos((actuales) => [actuales[indice], ...actuales.filter((_, i) => i !== indice)])}
                                  title="Marcar como portada principal"
                                  type="button"
                                >
                                  <Star size={12} />
                                </button>
                              )}
                              <button
                                aria-label="Eliminar foto"
                                className="grid size-6 place-items-center bg-white/90 text-[#a33c32]"
                                onClick={() => setFotos((actuales) => actuales.filter((_, i) => i !== indice))}
                                type="button"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </figure>
                    ))}
                  </div>
                </div>
                <div className="grid content-start grid-cols-2 gap-3">
                  <label className={`col-span-2 ${etiqueta}`}>
                    Contacto / Administrador
                    <input className={`mt-1 ${campo}`} maxLength={200} onChange={(event) => setContacto(event.target.value)} placeholder="Nombre del responsable" value={contacto} />
                  </label>
                  <label className={`col-span-2 ${etiqueta}`}>
                    Teléfono / Email
                    <input className={`mt-1 ${campo}`} maxLength={200} onChange={(event) => setTelefono(event.target.value)} placeholder="600 000 000 · nombre@correo.es" value={telefono} />
                  </label>
                  <label className={etiqueta}>
                    Tarifa rodaje (€/día)
                    <input className={`mt-1 ${campo}`} inputMode="decimal" min={0} onChange={(event) => setTarifaRodaje(event.target.value)} step="any" type="number" value={tarifaRodaje} />
                  </label>
                  <label className={etiqueta}>
                    Montaje / desmontaje (€/día)
                    <div className="mt-1 flex gap-1">
                      <input className={campo} inputMode="decimal" min={0} onChange={(event) => setTarifaMontaje(event.target.value)} step="any" type="number" value={tarifaMontaje} />
                      <button
                        className="shrink-0 border border-[#315d48] px-2 text-[10px] font-semibold text-[#315d48] hover:bg-[#f5f6f3] disabled:opacity-40"
                        disabled={parseImporte(tarifaRodaje) === null}
                        onClick={() => {
                          const rodaje = parseImporte(tarifaRodaje);
                          if (rodaje !== null) setTarifaMontaje(String(rodaje / 2));
                        }}
                        type="button"
                      >
                        50%
                      </button>
                    </div>
                  </label>
                  <label className={etiqueta}>
                    Seguro RC mínimo
                    <select className={`mt-1 ${campo}`} onChange={(event) => setSeguro(event.target.value)} value={seguro}>
                      {SEGUROS_RC.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
                    </select>
                  </label>
                  <label className={etiqueta}>
                    Horario carga / ruido
                    <input className={`mt-1 ${campo}`} maxLength={200} onChange={(event) => setHorario(event.target.value)} placeholder="8:00-20:00" value={horario} />
                  </label>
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
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${activo ? "bg-[#315d48] text-white" : "bg-[#f0f2ed] text-[#71806f]"}`}>{icono}</span>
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
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#71806f]">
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
        <span className="text-[11px] text-[#7b8179]">{sufijo}</span>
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
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#71806f]">{etiqueta}</p>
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
