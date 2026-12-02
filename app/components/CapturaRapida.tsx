"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import dynamic from "next/dynamic";
import { Camera, CircleAlert, CloudCheck, CloudOff, ImagePlus, LoaderCircle, LocateFixed, Mic, Square, X } from "lucide-react";
import { direccionDesdeCoordenadas } from "@/lib/geocodificacion";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import { subirFotoDataUrl, supabaseConfigurado } from "@/lib/supabase";
import TarjetaNormativaMadrid from "./TarjetaNormativaMadrid";
import { categoriaFiscalPorDistrito } from "@/lib/tasas-madrid";
import SelectorLibre from "./SelectorLibre";
import { GRUPOS_TIPOLOGIA, TIPOLOGIAS } from "@/lib/tipologias";
import { ETIQUETA_SIN_UBICAR, TIPOLOGIA_POR_DEFECTO, TITULO_POR_DEFECTO, coordenadasOPorDefecto } from "@/lib/ubicacion";
import { comprimirImagen, placeholderCategoria, type EstadoInicial, type ResultadoFormularioLocalizacion } from "./ModalFormularioLocalizacion";
import type { CoordenadasPunto } from "./MapaPuntoLocalizacion";
import { useIdioma } from "./IdiomaContexto";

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
const MAX_FOTOS = 3;
/** Con datos móviles lentos, pasado este tiempo la foto se queda en el teléfono y se sube más tarde. */
const ESPERA_SUBIDA_MS = 40000;

const conLimite = <T,>(promesa: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const reloj = window.setTimeout(() => reject(new Error("Tiempo agotado")), ms);
    promesa.then(resolve, reject).finally(() => window.clearTimeout(reloj));
  });

interface Props {
  proyectoId: string | null;
  proyectos: ReadonlyArray<{ id: string; nombre: string }>;
  guardando: boolean;
  onCerrar: () => void;
  onGuardar: (resultado: ResultadoFormularioLocalizacion) => void;
}

/** Captura en calle, en una sola pantalla: foto, GPS con mapa, datos esenciales y nota dictada. */
export default function CapturaRapida({ proyectoId, proyectos, guardando, onCerrar, onGuardar }: Props) {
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
  const [titulo, setTitulo] = useState("");
  const [tituloEscrito, setTituloEscrito] = useState(false);
  const [tipo, setTipo] = useState("Vía pública");
  const [estado, setEstado] = useState<EstadoInicial>("PROPUESTA");
  const [proyecto, setProyecto] = useState(proyectoId ?? "");
  const [notas, setNotas] = useState("");
  const [fotos, setFotos] = useState<FotoCaptura[]>([]);
  const [dictando, setDictando] = useState(false);
  const [fotoIlegible, setFotoIlegible] = useState(false);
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

  // Si el permiso ya estaba concedido, la posición se toma al abrir (sin preguntar nada).
  const gpsAutomatico = useRef(false);
  useEffect(() => {
    if (gpsAutomatico.current) return;
    gpsAutomatico.current = true;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((permiso) => {
        if (permiso.state === "granted") usarGps();
      })
      .catch(() => undefined);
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
    for (const archivo of archivos.slice(0, Math.max(0, MAX_FOTOS - fotos.length))) void procesarFoto(archivo);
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

  const normativa = useMemo(() => (punto ? evaluarNormativaMadrid(punto.latitud, punto.longitud, distrito, direccion) : null), [punto, direccion, distrito]);

  const subiendo = fotos.some((foto) => foto.estado === "subiendo");
  // Sin GPS ni pin también se guarda: queda «pendiente de ubicar» y se coloca después.
  const listo = !guardando && !subiendo;

  const guardar = () => {
    if (!listo) return;
    dictadoRef.current?.stop();
    const ubicacion = coordenadasOPorDefecto(punto?.latitud, punto?.longitud);
    const { latitud, longitud } = ubicacion;
    const direccionFinal = direccion.trim() || (ubicacion.pendiente ? "" : `${latitud.toFixed(5)}, ${longitud.toFixed(5)}`);
    const distritoFinal = distrito.trim();
    const enMadrid = municipio.trim() === "" || municipio.trim().toLocaleLowerCase("es") === "madrid";
    const esZbedepCentro = !ubicacion.pendiente && enMadrid && evaluarNormativaMadrid(latitud, longitud, distritoFinal, direccionFinal).enZbedep;
    const nombreAuto = direccionFinal ? `${t("Visita")} · ${direccionFinal.split(",")[0]}` : TITULO_POR_DEFECTO;
    onGuardar({
      datos: {
        nombre: titulo.trim() || nombreAuto,
        tipoEspacio: tipo.trim() || TIPOLOGIA_POR_DEFECTO,
        estilo: null,
        direccion: direccionFinal,
        municipio: municipio.trim() || "Madrid",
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
      },
      estado,
      proyectoId: proyecto || null,
      notasJefatura: notas.trim(),
    });
  };

  const campo = "mt-1 h-12 w-full rounded-xl border border-[#D6D3D1]/70 bg-white px-3 text-base font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A0784A]";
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
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Modo Scouting en Calle")}</p>
            <h2 className="truncate font-serif text-xl text-[#14362B]">{t("Captura rápida")}</h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-11 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] active:bg-[#F1F0EC]" onClick={cerrar} type="button">
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          {/* 1 · Foto */}
          <section aria-live="polite">
            <p className={etiqueta}>
              {t("Fotografía")} ({fotos.length}/{MAX_FOTOS})
            </p>
            <input accept="image/*" capture="environment" className="sr-only" onChange={anadirFotos} ref={camaraRef} type="file" />
            <input accept="image/*" className="sr-only" multiple onChange={anadirFotos} ref={galeriaRef} type="file" />
            <div className="mt-1.5 grid grid-cols-[2fr_1fr] gap-2">
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#14362B] text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= MAX_FOTOS}
                onClick={() => camaraRef.current?.click()}
                type="button"
              >
                <Camera size={20} /> {t("Hacer foto")}
              </button>
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-[#14362B]/25 bg-white text-sm font-semibold text-[#14362B] active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= MAX_FOTOS}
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

          {/* 2 · Ubicación */}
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
              <MapaPuntoLocalizacion className="absolute inset-0" coordenadas={punto} onChange={(nuevo) => fijarPunto(nuevo, null)} />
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
                <input className={campo} onChange={(evento) => setMunicipio(evento.target.value)} value={municipio} />
              </label>
            </div>
            {avisoDireccion && <p className="text-[11px] text-[#7A4E14]">{t(avisoDireccion)}</p>}
            {normativa?.enZbedep && (
              <p className="text-xs font-semibold text-[#8F3A2B]" role="status">
                {t("ZBEDEP detectada: se marcará automáticamente al guardar.")}
              </p>
            )}
            {normativa && <TarjetaNormativaMadrid compacta evaluacion={normativa} />}
          </section>

          {/* 3 · Datos esenciales */}
          <section className="space-y-3">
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
                maxLength={500}
                onChange={(evento) => setNotas(evento.target.value)}
                placeholder={t("Accesos, luz, ruido, contacto visto…")}
                value={notas}
              />
              {puedeDictar && <p className="text-[10px] text-[#8C8A82]">{t("El dictado usa el servicio de voz de tu navegador.")}</p>}
            </div>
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
            {t(guardando ? "Guardando..." : subiendo ? "Subiendo foto…" : "Guardar localización")}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-[#8C8A82]">{t("Se guarda como «Visitado (Loc. Manager)»")}{punto ? "" : ` · ${t(ETIQUETA_SIN_UBICAR)}`}</p>
        </footer>
      </div>
    </div>
  );
}
