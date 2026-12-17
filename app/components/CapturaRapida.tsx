"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import dynamic from "next/dynamic";
import { Camera, CircleAlert, CloudCheck, CloudOff, ImagePlus, LoaderCircle, LocateFixed, Mic, ShieldAlert, Square, Warehouse, X } from "lucide-react";
import { direccionDesdeCoordenadas } from "@/lib/geocodificacion";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import { subirFotoDataUrl, supabaseConfigurado } from "@/lib/supabase";
import TarjetaNormativaMadrid from "./TarjetaNormativaMadrid";
import { categoriaFiscalPorDistrito } from "@/lib/tasas-madrid";
import SelectorLibre from "./SelectorLibre";
import { GRUPOS_TIPOLOGIA, TIPOLOGIAS } from "@/lib/tipologias";
import { MAX_FOTOS_LOCALIZACION } from "@/lib/fotos-url";
import {
  MAX_NOTA_CAPTURA,
  NOTAS_RAPIDAS,
  añadirNotaRapida,
  buscarEnCatalogo,
  formatoDistancia,
  localizacionesCercanas,
  type CandidataCercana,
} from "@/lib/captura-campo";
import {
  OPCIONES_ACCESO,
  OPCIONES_EPOCA_RAPIDA,
  SELECCION_RAPIDA_VACIA,
  alternarSeleccion,
  comunidadDe,
  gestionDeSeleccionRapida,
  proximidadBase,
  proximidadZbedep,
} from "@/lib/scouting-campo";
import { ETIQUETA_SIN_UBICAR, TIPOLOGIA_POR_DEFECTO, TITULO_POR_DEFECTO, coordenadasOPorDefecto } from "@/lib/ubicacion";
import type { EstadoInicial, ResultadoFormularioLocalizacion } from "./ModalFormularioLocalizacion";
import { comprimirImagen, placeholderCategoria } from "./imagenesLocalizacion";
import type { CoordenadasPunto } from "./MapaPuntoLocalizacion";
import { useIdioma } from "./IdiomaContexto";
import { SelectorTerritorio } from "./SelectorTerritorio";
import { SIN_FILTRO_TERRITORIO, capitalDeUnidad, encuadreDeFiltro, esMadridCapital, municipiosDeUnidad, territorioDe, type FiltroTerritorio } from "@/lib/territorio";

const MapaPuntoLocalizacion = dynamic(() => import("./MapaPuntoLocalizacion"), {
  ssr: false,
  loading: () => <div className="h-44 w-full animate-pulse rounded-xl bg-[#EDECE8]" />,
});

type EstadoGps = "sinPedir" | "buscando" | "ok" | "denegado" | "error" | "sinSoporte";

interface FotoCaptura {
  id: number;
  /** Copia en el teléfono para la miniatura (así no se vuelve a descargar tras subirla). */
  vista: string;
  url: string;
  /** "local": se queda en el teléfono y la sincronización la subirá cuando pueda. */
  estado: "subiendo" | "subida" | "local";
}

/** Reconocimiento de voz del navegador (Chrome y Safari); no está en los tipos del DOM. */
interface Dictado {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const constructorDictado = () => {
  if (typeof window === "undefined") return null;
  const ventana = window as unknown as { SpeechRecognition?: new () => Dictado; webkitSpeechRecognition?: new () => Dictado };
  return ventana.SpeechRecognition ?? ventana.webkitSpeechRecognition ?? null;
};

const ESTADOS: ReadonlyArray<readonly [EstadoInicial, string]> = [
  ["PROPUESTA", "Propuesta"],
  ["PENDIENTE", "En gestión"],
  ["APROBADA", "Aprobada"],
  ["CONTRATADA", "Contratada"],
  ["DESCARTADA", "Descartada"],
];
/** Captura múltiple: tantas tomas como admite una ficha. */
const MAX_FOTOS = MAX_FOTOS_LOCALIZACION;
/** Con datos móviles lentos, pasado este tiempo la foto se queda en el teléfono y se sube más tarde. */
const ESPERA_SUBIDA_MS = 40000;

const conLimite = <T,>(promesa: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const reloj = window.setTimeout(() => reject(new Error("Tiempo agotado")), ms);
    promesa.then(resolve, reject).finally(() => window.clearTimeout(reloj));
  });

/** Localización del catálogo a la que se pueden añadir tomas desde la calle. */
export interface DestinoCaptura extends CandidataCercana {
  /** Fotos reales que ya tiene (las nuevas se suman hasta el máximo de la ficha). */
  fotos: number;
  /** Es una base de producción: sirve para medir la proximidad desde el punto de captura. */
  baseProd?: boolean;
}

interface Props {
  proyectoId: string | null;
  proyectos: ReadonlyArray<{ id: string; nombre: string }>;
  guardando: boolean;
  /** Catálogo para sugerir localizaciones cercanas y añadirles tomas en lugar de crear otra ficha. */
  existentes?: readonly DestinoCaptura[];
  onCerrar: () => void;
  onGuardar: (resultado: ResultadoFormularioLocalizacion) => void;
  /** Añade las tomas (y un apunte opcional) a una localización existente. */
  onAnadirTomas?: (id: string, datos: { fotos: string[]; nota: string }) => void;
}

const CATEGORIAS_RAPIDAS = TIPOLOGIAS.filter((tipologia) => tipologia.rapida);

/** Captura en calle, en una sola pantalla: foto, GPS con mapa, datos esenciales y nota dictada. */
export default function CapturaRapida({ proyectoId, proyectos, guardando, existentes = [], onCerrar, onGuardar, onAnadirTomas }: Props) {
  const { t, locale } = useIdioma();
  const camaraRef = useRef<HTMLInputElement | null>(null);
  const galeriaRef = useRef<HTMLInputElement | null>(null);

  const [gps, setGps] = useState<EstadoGps>(() => (typeof navigator !== "undefined" && "geolocation" in navigator ? "sinPedir" : "sinSoporte"));
  const [punto, setPunto] = useState<CoordenadasPunto | null>(null);
  const [precision, setPrecision] = useState<number | null>(null);
  const [resolviendo, setResolviendo] = useState(false);
  const [avisoDireccion, setAvisoDireccion] = useState("");
  const [direccion, setDireccion] = useState("");
  const [distrito, setDistrito] = useState("");
  const [municipio, setMunicipio] = useState("Madrid");
  // Territorio asignado a mano en el selector (null = el derivado del pin y el municipio).
  const [territorioElegido, setTerritorioElegido] = useState<FiltroTerritorio | null>(null);
  const [titulo, setTitulo] = useState("");
  const [tituloEscrito, setTituloEscrito] = useState(false);
  const [tipo, setTipo] = useState("Vía pública");
  const [estado, setEstado] = useState<EstadoInicial>("PROPUESTA");
  const [proyecto, setProyecto] = useState(proyectoId ?? "");
  const [notas, setNotas] = useState("");
  const [fotos, setFotos] = useState<FotoCaptura[]>([]);
  const [seleccion, setSeleccion] = useState(SELECCION_RAPIDA_VACIA);
  const [dictando, setDictando] = useState(false);
  const [fotoIlegible, setFotoIlegible] = useState(false);
  // «Nueva localización» o «Añadir tomas a una existente» (sugeridas por cercanía al GPS o buscadas por nombre).
  const [modo, setModo] = useState<"nueva" | "existente">("nueva");
  const [destinoId, setDestinoId] = useState<string | null>(null);
  const [busquedaDestino, setBusquedaDestino] = useState("");
  const puedeAnadir = existentes.length > 0 && Boolean(onAnadirTomas);
  const [puedeDictar] = useState(() => constructorDictado() !== null);
  const dictadoRef = useRef<Dictado | null>(null);
  const consultaRef = useRef(0);
  const siguienteFoto = useRef(0);
  const tituloEscritoRef = useRef(false);

  const hayDatos = fotos.length > 0 || notas.trim() !== "" || tituloEscrito;
  // Evita perder lo capturado por un toque accidental fuera del panel.
  const cerrar = useCallback(() => {
    if (!hayDatos || window.confirm(t("¿Descartar la captura? Se perderán la foto y las notas."))) onCerrar();
  }, [hayDatos, onCerrar, t]);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") cerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cerrar]);

  useEffect(() => () => dictadoRef.current?.stop(), []);

  /** Coloca el pin y sugiere título, dirección, distrito y municipio (OpenStreetMap Nominatim). */
  const fijarPunto = useCallback(
    (nuevo: CoordenadasPunto, margen: number | null) => {
      setPunto(nuevo);
      setPrecision(margen);
      setResolviendo(true);
      setAvisoDireccion("");
      const consulta = ++consultaRef.current;
      direccionDesdeCoordenadas(nuevo.latitud, nuevo.longitud)
        .then((resuelta) => {
          if (consulta !== consultaRef.current) return;
          setDireccion(resuelta.direccion);
          setDistrito(resuelta.distrito);
          setMunicipio(resuelta.municipio);
          setTerritorioElegido(null);
          if (!tituloEscritoRef.current) {
            const calle = resuelta.direccion.split(",")[0].trim();
            setTitulo(resuelta.nombre ?? (calle ? `${t("Visita")} · ${calle}` : ""));
          }
          if (resuelta.sinCalle) setAvisoDireccion("No se encontró la calle exacta: revisa la dirección.");
        })
        .catch(() => {
          if (consulta === consultaRef.current) setAvisoDireccion("No se pudo obtener la dirección: escríbela a mano.");
        })
        .finally(() => {
          if (consulta === consultaRef.current) setResolviendo(false);
        });
    },
    [t],
  );

  const usarGps = useCallback(() => {
    if (!("geolocation" in navigator)) return;
    setGps("buscando");
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        setGps("ok");
        fijarPunto({ latitud: posicion.coords.latitude, longitud: posicion.coords.longitude }, posicion.coords.accuracy);
      },
      (error) => setGps(error.code === error.PERMISSION_DENIED ? "denegado" : "error"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, [fijarPunto]);

  // La posición se toma al abrir: en móvil y en escritorio. Si el permiso está denegado se avisa y se puede tocar el mapa.
  const gpsAutomatico = useRef(false);
  useEffect(() => {
    if (gpsAutomatico.current) return;
    gpsAutomatico.current = true;
    Promise.resolve(navigator.permissions?.query({ name: "geolocation" }))
      .then((permiso) => {
        if (permiso?.state === "denied") setGps("denegado");
        else usarGps();
      })
      .catch(() => usarGps());
  }, [usarGps]);

  const cambiarFoto = (id: number, cambios: Partial<FotoCaptura>) =>
    setFotos((actuales) => actuales.map((foto) => (foto.id === id ? { ...foto, ...cambios } : foto)));

  /** Reduce la foto en el teléfono (de varios MB a unos cientos de KB) y la sube al bucket. */
  const procesarFoto = async (archivo: File) => {
    const id = ++siguienteFoto.current;
    // Volver a codificar también elimina los metadatos de la cámara (incluida su ubicación).
    const reducida = await comprimirImagen(archivo, 1600, 0.8).catch(() => null);
    setFotoIlegible(!reducida);
    if (!reducida) return;
    setFotos((actuales) => [...actuales, { id, vista: reducida, url: reducida, estado: "subiendo" as const }].slice(0, MAX_FOTOS));
    try {
      if (!supabaseConfigurado) throw new Error("Sin Supabase");
      cambiarFoto(id, { url: await conLimite(subirFotoDataUrl(reducida), ESPERA_SUBIDA_MS), estado: "subida" });
    } catch {
      // Copia más ligera para no llenar el almacenamiento del navegador mientras espera.
      cambiarFoto(id, { url: await comprimirImagen(archivo, 1280, 0.72).catch(() => reducida), estado: "local" });
    }
  };

  const anadirFotos = (evento: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(evento.target.files ?? []).filter((archivo) => archivo.type.startsWith("image/"));
    evento.target.value = "";
    for (const archivo of archivos.slice(0, Math.max(0, limiteFotos - fotos.length))) void procesarFoto(archivo);
  };

  const alternarDictado = () => {
    if (dictando) {
      dictadoRef.current?.stop();
      return;
    }
    const Reconocimiento = constructorDictado();
    if (!Reconocimiento) return;
    const dictado = new Reconocimiento();
    dictado.lang = locale.startsWith("en") ? "en-GB" : "es-ES";
    dictado.continuous = true;
    dictado.interimResults = false;
    dictado.onresult = (evento) => {
      const nuevo = Array.from(evento.results)
        .slice(evento.resultIndex)
        .map((resultado) => resultado[0].transcript.trim())
        .join(" ");
      setNotas((actual) => `${actual}${actual && !actual.endsWith(" ") ? " " : ""}${nuevo}`.slice(0, 500));
    };
    dictado.onerror = () => setDictando(false);
    dictado.onend = () => setDictando(false);
    dictadoRef.current = dictado;
    try {
      dictado.start();
      setDictando(true);
    } catch {
      setDictando(false);
    }
  };

  // Territorio derivado del pin y del municipio; el selector permite asignarlo a mano (sin GPS, por ejemplo en Canarias).
  const territorioDerivado = useMemo(
    () => territorioDe({ municipio, direccion, latitud: punto?.latitud, longitud: punto?.longitud }),
    [municipio, direccion, punto],
  );
  const valorTerritorio: FiltroTerritorio = territorioElegido ?? (territorioDerivado ? { comunidad: territorioDerivado.comunidad.id, unidad: territorioDerivado.unidad.id } : SIN_FILTRO_TERRITORIO);
  const enMadridCapital =
    esMadridCapital({ municipio, direccion, latitud: punto?.latitud, longitud: punto?.longitud }) && (!territorioElegido || territorioElegido.comunidad === "madrid" || territorioElegido.comunidad === "");
  const encuadreVacio = encuadreDeFiltro(valorTerritorio);
  const elegirTerritorio = (valor: FiltroTerritorio) => {
    setTerritorioElegido(valor);
    const capital = valor.unidad ? capitalDeUnidad(valor.unidad) : null;
    if (!capital) return;
    if (territorioDe({ municipio })?.unidad.id !== valor.unidad) setMunicipio(capital);
    if (valor.comunidad !== "madrid" && distrito.trim() === "") setDistrito(capital);
  };
  const normativa = useMemo(() => (punto && enMadridCapital ? evaluarNormativaMadrid(punto.latitud, punto.longitud, distrito, direccion) : null), [punto, direccion, distrito, enMadridCapital]);

  // Comprobación en el punto: comunidad autónoma, proximidad a la ZBEDEP y a la base de producción más cercana.
  const comunidad = useMemo(() => (territorioElegido ? "" : comunidadDe(punto, municipio, direccion)), [territorioElegido, punto, municipio, direccion]);
  const proximidadZona = useMemo(() => proximidadZbedep(punto, distrito, direccion), [punto, distrito, direccion]);
  const proximidadDeBase = useMemo(() => proximidadBase(punto, existentes.filter((item) => item.baseProd)), [punto, existentes]);

  const subiendo = fotos.some((foto) => foto.estado === "subiendo");
  const cercanas = useMemo(() => localizacionesCercanas(punto, existentes), [punto, existentes]);
  const encontradas = useMemo(() => buscarEnCatalogo(busquedaDestino, existentes), [busquedaDestino, existentes]);
  const destino = modo === "existente" ? (existentes.find((item) => item.id === destinoId) ?? null) : null;
  const huecoDestino = destino ? Math.max(0, MAX_FOTOS - destino.fotos) : MAX_FOTOS;
  const limiteFotos = Math.min(MAX_FOTOS, huecoDestino);
  // Sin GPS ni pin también se guarda: queda «pendiente de ubicar» y se coloca después.
  // Para añadir tomas hay que elegir antes la localización, y debe quedar sitio en su galería.
  const listo = !guardando && !subiendo && (modo === "nueva" || (destino !== null && fotos.length > 0 && huecoDestino > 0));

  const guardar = () => {
    if (!listo) return;
    dictadoRef.current?.stop();
    if (modo === "existente" && destino && onAnadirTomas) {
      onAnadirTomas(destino.id, { fotos: fotos.slice(0, huecoDestino).map((foto) => foto.url), nota: notas.trim() });
      return;
    }
    const ubicacion = coordenadasOPorDefecto(punto?.latitud, punto?.longitud);
    const { latitud, longitud } = ubicacion;
    const direccionFinal = direccion.trim() || (ubicacion.pendiente ? "" : `${latitud.toFixed(5)}, ${longitud.toFixed(5)}`);
    const distritoFinal = distrito.trim();
    const enMadrid = enMadridCapital;
    const esZbedepCentro = !ubicacion.pendiente && enMadrid && evaluarNormativaMadrid(latitud, longitud, distritoFinal, direccionFinal).enZbedep;
    const rapida = gestionDeSeleccionRapida(seleccion);
    const notaFinal = rapida.accesoNota && !notas.includes(rapida.accesoNota) ? [notas.trim(), rapida.accesoNota].filter(Boolean).join("\n") : notas.trim();
    const nombreAuto = direccionFinal ? `${t("Visita")} · ${direccionFinal.split(",")[0]}` : TITULO_POR_DEFECTO;
    onGuardar({
      datos: {
        nombre: titulo.trim() || nombreAuto,
        tipoEspacio: tipo.trim() || TIPOLOGIA_POR_DEFECTO,
        estilo: null,
        direccion: direccionFinal,
        municipio: municipio.trim() || (valorTerritorio.unidad && valorTerritorio.comunidad !== "madrid" ? (capitalDeUnidad(valorTerritorio.unidad) ?? "Madrid") : "Madrid"),
        distritoBarrio: distritoFinal || null,
        latitud,
        longitud,
        potenciaElectricaKw: null,
        galiboCamionesM: null,
        espacioBaseProd: false,
        tomaAgua: false,
        esZbedepCentro,
        fotos: fotos.length > 0 ? fotos.map((foto) => foto.url) : [placeholderCategoria(tipo)],
      },
      // "Visitado (Loc. Manager)": se ha estado en el sitio, pero aún sin scouting técnico del equipo.
      gestion: {
        verificacion: "visitado",
        estimado: false,
        ubicacionPendiente: ubicacion.pendiente,
        categoriaFiscal: categoriaFiscalPorDistrito({ distritoBarrio: distritoFinal, esZbedepCentro }),
        // Selectores de un toque (INTERNOS): adecuación de época y acceso de camiones. Solo se guardan los que se han tocado.
        ...(rapida.anacronismos ? { anacronismos: rapida.anacronismos } : {}),
        ...(rapida.camionesOk !== undefined ? { camionesOk: rapida.camionesOk } : {}),
      },
      estado,
      proyectoId: proyecto || null,
      notasJefatura: notaFinal,
    });
  };

  const campo = "mt-1 h-12 w-full rounded-xl border border-[#D6D3D1]/70 bg-white px-3 text-base font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7D5A30]";
  const pildora = (activa: boolean) =>
    `h-10 rounded-full border px-3.5 text-xs font-semibold transition-colors ${activa ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#4A4842]"}`;

  return (
    <div
      aria-label={t("Captura rápida")}
      aria-modal="true"
      className="locamad-no-print fixed inset-0 z-[3000] flex items-end justify-center bg-[#0E1A15]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={cerrar}
      role="dialog"
    >
      <div
        className="flex max-h-[96dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:rounded-3xl"
        onClick={(evento) => evento.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Modo Scouting en Calle")}</p>
            <h2 className="truncate font-serif text-xl text-[#14362B]">{t("Captura rápida")}</h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-11 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] active:bg-[#F1F0EC]" onClick={cerrar} type="button">
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          {/* 0 · Destino: ficha nueva o tomas para una localización que ya existe */}
          {puedeAnadir && (
            <section aria-label={t("Destino de la captura")} data-captura-destino="">
              <div aria-label={t("Destino de la captura")} className="grid grid-cols-2 gap-1.5" role="radiogroup">
                {(["nueva", "existente"] as const).map((valor) => (
                  <button aria-checked={modo === valor} className={`${pildora(modo === valor)} h-11`} data-modo={valor} key={valor} onClick={() => setModo(valor)} role="radio" type="button">
                    {t(valor === "nueva" ? "Nueva localización" : "Añadir a una existente")}
                  </button>
                ))}
              </div>
              {modo === "nueva" && cercanas.length > 0 && (
                <div className="mt-1.5 rounded-xl border border-[#E4CFA0] bg-[#FBF3DC] px-3 py-2" data-captura-aviso-cercana="" role="status">
                  <p className="text-[11px] text-[#7A4E14]">
                    {t("Ya hay localizaciones a menos de 250 m:")} {cercanas[0].localizacion.nombre} ({formatoDistancia(cercanas[0].metros)}).
                  </p>
                  <button
                    className="mt-1 min-h-11 w-full rounded-full border border-[#7A4E14]/40 bg-white px-3 text-xs font-semibold text-[#7A4E14] active:bg-[#F6EBC9]"
                    onClick={() => {
                      setModo("existente");
                      setDestinoId(cercanas[0].localizacion.id);
                    }}
                    type="button"
                  >
                    {t("Añadir las tomas a esa ficha")}
                  </button>
                </div>
              )}
              {modo === "existente" && (
                <div className="mt-2 space-y-2">
                  {cercanas.length > 0 && (
                    <div>
                      <p className={etiqueta}>{t("Cerca de ti")}</p>
                      <ul className="mt-1 space-y-1" data-captura-cercanas="">
                        {cercanas.map(({ localizacion, metros }) => (
                          <li key={localizacion.id}>
                            <button
                              aria-pressed={destinoId === localizacion.id}
                              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs ${destinoId === localizacion.id ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B]"}`}
                              data-destino={localizacion.id}
                              onClick={() => setDestinoId(localizacion.id)}
                              type="button"
                            >
                              <span className="min-w-0 truncate font-semibold">{localizacion.nombre}</span>
                              <span className="shrink-0 font-mono text-[11px] opacity-80">{formatoDistancia(metros)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {cercanas.length === 0 && <p className="text-[11px] text-[#7A4E14]">{t(punto ? "No hay localizaciones a menos de 250 m. Búscala por nombre:" : "Activa el GPS para ver las cercanas, o búscala por nombre:")}</p>}
                  <label className={etiqueta}>
                    {t("Buscar localización")}
                    <input className={campo} onChange={(evento) => setBusquedaDestino(evento.target.value)} placeholder={t("Nombre o dirección")} value={busquedaDestino} />
                  </label>
                  {encontradas.length > 0 && (
                    <ul className="space-y-1" data-captura-resultados="">
                      {encontradas.map((localizacion) => (
                        <li key={localizacion.id}>
                          <button
                            aria-pressed={destinoId === localizacion.id}
                            className={`flex min-h-11 w-full items-center rounded-xl border px-3 text-left text-xs font-semibold ${destinoId === localizacion.id ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B]"}`}
                            data-destino={localizacion.id}
                            onClick={() => setDestinoId(localizacion.id)}
                            type="button"
                          >
                            <span className="truncate">{localizacion.nombre}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {destino && (
                    <p className="text-[11px] text-[#31382f]" data-captura-destino-elegido="" role="status">
                      {t("Se añadirán las tomas a")} <strong>{destino.nombre}</strong> · {destino.fotos}/{MAX_FOTOS} {t("fotos")}
                      {huecoDestino === 0 && <span className="text-[#9A3B2C]"> · {t("Su galería está llena.")}</span>}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 1 · Foto */}
          <section aria-live="polite">
            <p className={etiqueta}>
              {t("Fotografía")} ({fotos.length}/{limiteFotos})
            </p>
            <p className="mt-0.5 text-[10px] text-[#6B6962]" data-captura-fase="scouting">
              {t("Las fotos se guardan en la fase «Scouting inicial».")}
            </p>
            <input accept="image/*" capture="environment" className="sr-only" onChange={anadirFotos} ref={camaraRef} type="file" />
            <input accept="image/*" className="sr-only" multiple onChange={anadirFotos} ref={galeriaRef} type="file" />
            <div className="mt-1.5 grid grid-cols-[2fr_1fr] gap-2">
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#14362B] text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= limiteFotos}
                onClick={() => camaraRef.current?.click()}
                type="button"
              >
                <Camera size={20} /> {t("Hacer foto")}
              </button>
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-[#14362B]/25 bg-white text-sm font-semibold text-[#14362B] active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= limiteFotos}
                onClick={() => galeriaRef.current?.click()}
                type="button"
              >
                <ImagePlus size={18} /> {t("Galería")}
              </button>
            </div>
            {fotoIlegible && (
              <p className="mt-1.5 text-[11px] text-[#9A3B2C]" role="alert">
                {t("No se pudo leer esa imagen. Prueba con «Hacer foto» o con un archivo JPG.")}
              </p>
            )}
            {fotos.length > 0 && (
              <>
                <ul className="mt-2 grid grid-cols-3 gap-2">
                  {fotos.map((foto, indice) => (
                    <li className="relative aspect-square overflow-hidden rounded-xl bg-[#EDECE8]" key={foto.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img alt={`${t("Foto")} ${indice + 1}`} className="size-full object-cover" src={foto.vista} />
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/60 py-1 text-[10px] font-semibold text-white" data-estado={foto.estado}>
                        {foto.estado === "subiendo" ? <LoaderCircle className="animate-spin" size={11} /> : foto.estado === "subida" ? <CloudCheck size={11} /> : <CloudOff size={11} />}
                        {t(foto.estado === "subiendo" ? "Subiendo…" : foto.estado === "subida" ? "En la nube" : "En el teléfono")}
                      </span>
                      <button
                        aria-label={`${t("Quitar foto")} ${indice + 1}`}
                        className="absolute right-1 top-1 grid size-9 place-items-center rounded-full bg-black/60 text-white"
                        onClick={() => setFotos((actuales) => actuales.filter((otra) => otra.id !== foto.id))}
                        type="button"
                      >
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
                {fotos.some((foto) => foto.estado === "local") && (
                  <p className="mt-1.5 text-[11px] text-[#7A4E14]">{t("No se pudo subir ahora: la foto queda en el teléfono y se subirá al sincronizar.")}</p>
                )}
              </>
            )}
          </section>

          {/* 2 · Ubicación (ayuda a encontrar la ficha cercana; no se modifica la de la localización existente) */}
          <section aria-live="polite" className="space-y-2.5">
            <button
              className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold active:scale-[0.98] disabled:opacity-60 ${
                punto ? "border border-[#14362B]/25 bg-white text-[#14362B]" : "bg-[#14362B] text-white shadow-sm"
              }`}
              disabled={gps === "buscando" || gps === "sinSoporte"}
              onClick={usarGps}
              type="button"
            >
              {gps === "buscando" ? <LoaderCircle className="animate-spin" size={20} /> : <LocateFixed size={20} />}
              {t(gps === "buscando" ? "Buscando señal GPS..." : "Usar mi ubicación GPS")}
            </button>
            {(gps === "denegado" || gps === "error" || gps === "sinSoporte") && (
              <p className="flex gap-1.5 text-xs text-[#9A3B2C]" role="alert">
                <CircleAlert className="mt-px shrink-0" size={14} />
                <span>
                  {t(
                    gps === "denegado"
                      ? "Permiso de ubicación denegado. Actívalo en los ajustes del navegador y reintenta."
                      : gps === "error"
                        ? "No se pudo obtener la posición GPS. Sal a cielo abierto y reintenta."
                        : "Tu dispositivo no soporta geolocalización.",
                  )}{" "}
                  {t("También puedes tocar el mapa para colocar el pin.")}
                </span>
              </p>
            )}
            <div className="relative h-44 overflow-hidden rounded-xl border border-[#D6D3D1]/70">
              <MapaPuntoLocalizacion centroVacio={encuadreVacio?.centro} className="absolute inset-0" coordenadas={punto} onChange={(nuevo) => fijarPunto(nuevo, null)} zoomVacio={encuadreVacio?.zoom} />
            </div>
            <p className="font-mono text-[11px] text-[#6B6962]">
              {punto ? `${punto.latitud.toFixed(5)}, ${punto.longitud.toFixed(5)}${precision !== null ? ` · ±${Math.round(precision)} m` : ""}` : `${t(ETIQUETA_SIN_UBICAR)} · ${t("usa el GPS o toca el mapa, o guarda sin ubicar.")}`}
            </p>
            <label className={etiqueta}>
              {t("Dirección")} {resolviendo && <LoaderCircle className="ml-1 inline animate-spin" size={11} />}
              <input className={campo} onChange={(evento) => setDireccion(evento.target.value)} placeholder={resolviendo ? t("Buscando dirección...") : t("Calle y número")} value={direccion} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={etiqueta}>
                {t("Distrito / barrio")}
                <input className={campo} onChange={(evento) => setDistrito(evento.target.value)} value={distrito} />
              </label>
              <label className={etiqueta}>
                {t("Municipio")}
                <input className={campo} list="captura-municipios-unidad" onChange={(evento) => { setMunicipio(evento.target.value); setTerritorioElegido(null); }} value={municipio} />
                <datalist id="captura-municipios-unidad">
                  {municipiosDeUnidad(valorTerritorio.unidad).map((nombreMunicipio) => <option key={nombreMunicipio} value={nombreMunicipio} />)}
                </datalist>
              </label>
            </div>
            <SelectorTerritorio claseCampo={campo} etiquetaClase={etiqueta} onChange={elegirTerritorio} prefijo="captura" valor={valorTerritorio} />
            {avisoDireccion && <p className="text-[11px] text-[#7A4E14]">{t(avisoDireccion)}</p>}
            {normativa?.enZbedep && (
              <p className="text-xs font-semibold text-[#8F3A2B]" role="status">
                {t("ZBEDEP detectada: se marcará automáticamente al guardar.")}
              </p>
            )}
            {punto && (
              <div className="space-y-1.5 rounded-xl border border-[#D6D3D1]/70 bg-white px-3 py-2.5 text-xs text-[#31382f]" data-captura-proximidad="" role="status">
                <p className={etiqueta}>{t("Comprobación en el punto")}</p>
                <p data-captura-comunidad="">
                  <b>{t("Comunidad autónoma")}:</b> {comunidad || valorTerritorio.comunidad ? (comunidad || t("Asignada a mano")) : t("Sin determinar")}
                  {municipio.trim() ? ` · ${municipio.trim()}` : ""}
                </p>
                <p className={`flex items-start gap-1.5 ${proximidadZona.dentro ? "font-semibold text-[#8F3A2B]" : proximidadZona.cerca ? "font-semibold text-[#7A4E14]" : ""}`} data-captura-zbedep={proximidadZona.dentro ? "dentro" : proximidadZona.cerca ? "cerca" : "fuera"}>
                  <ShieldAlert aria-hidden="true" className="mt-px shrink-0" size={13} /> <span>{t(proximidadZona.texto)}</span>
                </p>
                <p className="flex items-start gap-1.5" data-captura-base="">
                  <Warehouse aria-hidden="true" className="mt-px shrink-0" size={13} /> <span>{t(proximidadDeBase.texto)}</span>
                </p>
              </div>
            )}
            {normativa && <TarjetaNormativaMadrid compacta evaluacion={normativa} />}
          </section>

          {/* 3 · Datos esenciales */}
          <section className="space-y-3">
            {modo === "nueva" && (
            <>
            <label className={etiqueta}>
              {t("Título")}
              <input
                className={campo}
                maxLength={120}
                onChange={(evento) => {
                  setTitulo(evento.target.value);
                  tituloEscritoRef.current = evento.target.value.trim() !== "";
                  setTituloEscrito(tituloEscritoRef.current);
                }}
                placeholder={t("Se sugiere con la ubicación")}
                value={titulo}
              />
            </label>
            <div>
              <p className={etiqueta}>{t("Categoría")}</p>
              <div aria-label={t("Categorías habituales")} className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1 max-md:flex-wrap max-md:overflow-x-visible" data-captura-categorias="" role="group">
                {CATEGORIAS_RAPIDAS.map((categoria) => (
                  <button aria-pressed={tipo === categoria.etiqueta} className={`${pildora(tipo === categoria.etiqueta)} shrink-0 whitespace-nowrap`} key={categoria.etiqueta} onClick={() => setTipo(categoria.etiqueta)} type="button">
                    {t(categoria.etiqueta)}
                  </button>
                ))}
              </div>
              <div className="mt-1.5">
                <SelectorLibre
                  className={campo}
                  etiqueta={t("Categoría")}
                  grupos={GRUPOS_TIPOLOGIA.map((grupo) => ({ grupo, opciones: TIPOLOGIAS.filter((tipologia) => tipologia.grupo === grupo).map((tipologia) => tipologia.etiqueta) }))}
                  onChange={setTipo}
                  vacio="Sin clasificar"
                  valor={tipo}
                />
              </div>
            </div>
            <div>
              <p className={etiqueta}>{t("Estado")}</p>
              <div aria-label={t("Estado")} className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup">
                {ESTADOS.map(([valor, nombreEstado]) => (
                  <button aria-checked={estado === valor} className={pildora(estado === valor)} key={valor} onClick={() => setEstado(valor)} role="radio" type="button">
                    {t(nombreEstado)}
                  </button>
                ))}
              </div>
            </div>
            <div data-captura-rapida-selectores="">
              <p className={etiqueta}>{t("Adecuación de época")}</p>
              <div aria-label={t("Adecuación de época")} className="mt-1.5 grid grid-cols-3 gap-1.5" role="radiogroup">
                {OPCIONES_EPOCA_RAPIDA.map((opcion) => (
                  <button aria-checked={seleccion.epoca === opcion.id} className={`${pildora(seleccion.epoca === opcion.id)} h-11 px-2`} data-captura-epoca={opcion.id} key={opcion.id} onClick={() => setSeleccion((actual) => alternarSeleccion(actual, "epoca", opcion.id))} role="radio" type="button">
                    {t(opcion.etiqueta)}
                  </button>
                ))}
              </div>
              <p className={`${etiqueta} mt-3`}>{t("Acceso logístico")}</p>
              <div aria-label={t("Acceso logístico")} className="mt-1.5 grid grid-cols-3 gap-1.5" role="radiogroup">
                {OPCIONES_ACCESO.map((opcion) => (
                  <button aria-checked={seleccion.acceso === opcion.id} className={`${pildora(seleccion.acceso === opcion.id)} h-11 px-2`} data-captura-acceso={opcion.id} key={opcion.id} onClick={() => setSeleccion((actual) => alternarSeleccion(actual, "acceso", opcion.id))} role="radio" type="button">
                    {t(opcion.etiqueta)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-[#6B6962]">{t("Toca otra vez para quitar la opción. Se guardan como datos internos de la ficha.")}</p>
            </div>
            </>
            )}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className={etiqueta} htmlFor="captura-nota">
                  {t("Nota rápida")}
                </label>
                {puedeDictar && (
                  <button
                    aria-pressed={dictando}
                    className={`flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold ${dictando ? "border-[#9A4338] bg-[#F1E3E0] text-[#9A4338]" : "border-[#14362B]/25 bg-white text-[#14362B]"}`}
                    onClick={alternarDictado}
                    type="button"
                  >
                    {dictando ? <Square size={13} /> : <Mic size={14} />} {t(dictando ? "Parar" : "Dictar")}
                  </button>
                )}
              </div>
              <textarea
                className="mt-1 min-h-20 w-full rounded-xl border border-[#D6D3D1]/70 bg-white p-3 text-base text-[#111111] outline-none focus:border-[#14362B]"
                id="captura-nota"
                maxLength={MAX_NOTA_CAPTURA}
                onChange={(evento) => setNotas(evento.target.value)}
                placeholder={t("Accesos, luz, ruido, contacto visto…")}
                value={notas}
              />
              <div aria-label={t("Notas rápidas de campo")} className="mt-1.5 flex flex-wrap gap-1.5" data-captura-notas-rapidas="" role="group">
                {NOTAS_RAPIDAS.map((nota) => (
                  <button
                    className="min-h-9 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#4A4842] active:bg-[#F1F0EC]"
                    key={nota}
                    onClick={() => setNotas((actual) => añadirNotaRapida(actual, t(nota)))}
                    type="button"
                  >
                    + {t(nota)}
                  </button>
                ))}
              </div>
              {puedeDictar && <p className="text-[10px] text-[#6B6962]">{t("El dictado usa el servicio de voz de tu navegador.")}</p>}
            </div>
            {modo === "nueva" && (
              <label className={etiqueta}>
                {t("Proyecto")}
                <select className={campo} onChange={(evento) => setProyecto(evento.target.value)} value={proyecto}>
                  <option value="">{t("Sin proyecto")}</option>
                  {proyectos.map((opcion) => (
                    <option key={opcion.id} value={opcion.id}>
                      {opcion.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        </div>

        <footer className="shrink-0 border-t border-[#D6D3D1]/50 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3">
          <button
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#14362B] text-base font-semibold text-white shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={!listo}
            onClick={guardar}
            type="button"
          >
            {(guardando || subiendo) && <LoaderCircle className="animate-spin" size={18} />}
            {t(guardando ? "Guardando..." : subiendo ? "Subiendo foto…" : modo === "existente" ? "Añadir tomas a la ficha" : "Guardar localización")}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-[#6B6962]">
            {modo === "existente" ? t("Las fotos se suman a su galería y la nota queda en las notas de jefatura.") : t("Se guarda como «Visitado (Loc. Manager)»")}
            {modo === "nueva" && !punto ? ` · ${t(ETIQUETA_SIN_UBICAR)}` : ""}
          </p>
        </footer>
      </div>
    </div>
  );
}
