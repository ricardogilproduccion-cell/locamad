"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Camera, CircleAlert, ImagePlus, LoaderCircle, LocateFixed, MapPin, RefreshCw, X } from "lucide-react";
import { direccionDesdeCoordenadas } from "@/lib/geocodificacion";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import TarjetaNormativaMadrid from "./TarjetaNormativaMadrid";
import { categoriaFiscalPorDistrito } from "@/lib/tasas-madrid";
import { comprimirImagen, placeholderCategoria, type ResultadoFormularioLocalizacion } from "./ModalFormularioLocalizacion";
import { useIdioma } from "./IdiomaContexto";

type EstadoGps = "buscando" | "ok" | "denegado" | "error" | "sinSoporte";

interface PuntoGps {
  latitud: number;
  longitud: number;
  precision: number;
}

const TIPOS = ["Exterior / vía pública", "Vivienda", "Local comercial", "Nave industrial", "Edificio institucional"] as const;
const MAX_FOTOS = 3;

interface Props {
  proyectoId: string | null;
  proyectoNombre: string | null;
  guardando: boolean;
  onCerrar: () => void;
  onGuardar: (resultado: ResultadoFormularioLocalizacion) => void;
}

/** Formulario exprés para scouting a pie de calle: GPS, dirección, foto y estado en un solo vistazo. */
export default function CapturaRapida({ proyectoId, proyectoNombre, guardando, onCerrar, onGuardar }: Props) {
  const { t } = useIdioma();
  const camaraRef = useRef<HTMLInputElement | null>(null);
  const galeriaRef = useRef<HTMLInputElement | null>(null);

  const [gps, setGps] = useState<{ estado: EstadoGps; punto: PuntoGps | null }>(() => ({
    estado: typeof navigator !== "undefined" && "geolocation" in navigator ? "buscando" : "sinSoporte",
    punto: null,
  }));
  const [intento, setIntento] = useState(0);
  const [resolviendo, setResolviendo] = useState(false);
  const [avisoDireccion, setAvisoDireccion] = useState("");
  const [direccion, setDireccion] = useState("");
  const [distrito, setDistrito] = useState("");
  const [municipio, setMunicipio] = useState("Madrid");
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>(TIPOS[0]);
  const [estado, setEstado] = useState<"PROPUESTA" | "DESCARTADA">("PROPUESTA");
  const [notas, setNotas] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [procesandoFoto, setProcesandoFoto] = useState(false);

  useEffect(() => {
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onCerrar]);

  // Captura GPS al abrir (y en cada reintento). Todos los setState ocurren en las respuestas asíncronas.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    let vigente = true;
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        if (!vigente) return;
        const punto: PuntoGps = { latitud: posicion.coords.latitude, longitud: posicion.coords.longitude, precision: posicion.coords.accuracy };
        setGps({ estado: "ok", punto });
        setResolviendo(true);
        direccionDesdeCoordenadas(punto.latitud, punto.longitud)
          .then((resuelta) => {
            if (!vigente) return;
            setDireccion(resuelta.direccion);
            setDistrito(resuelta.distrito);
            setMunicipio(resuelta.municipio);
            setAvisoDireccion(resuelta.sinCalle ? "No se encontró la calle exacta: revisa la dirección." : "");
          })
          .catch(() => {
            if (vigente) setAvisoDireccion("No se pudo obtener la dirección: escríbela a mano.");
          })
          .finally(() => {
            if (vigente) setResolviendo(false);
          });
      },
      (error) => {
        if (vigente) setGps({ estado: error.code === error.PERMISSION_DENIED ? "denegado" : "error", punto: null });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
    return () => {
      vigente = false;
    };
  }, [intento]);

  const reintentarGps = () => {
    setGps({ estado: "buscando", punto: null });
    setDireccion("");
    setDistrito("");
    setAvisoDireccion("");
    setIntento((n) => n + 1);
  };

  const anadirFotos = async (evento: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(evento.target.files ?? []).filter((archivo) => archivo.type.startsWith("image/"));
    evento.target.value = "";
    const hueco = MAX_FOTOS - fotos.length;
    if (archivos.length === 0 || hueco <= 0) return;
    setProcesandoFoto(true);
    try {
      const comprimidas = await Promise.all(archivos.slice(0, hueco).map((archivo) => comprimirImagen(archivo).catch(() => null)));
      setFotos((actuales) => [...actuales, ...comprimidas.filter((foto): foto is string => Boolean(foto))].slice(0, MAX_FOTOS));
    } finally {
      setProcesandoFoto(false);
    }
  };

  // Diagnóstico normativo en vivo con la posición GPS, el distrito y la dirección (editables).
  const normativa = useMemo(
    () => (gps.punto ? evaluarNormativaMadrid(gps.punto.latitud, gps.punto.longitud, distrito, direccion) : null),
    [gps.punto, direccion, distrito],
  );

  const sugerencia = direccion.trim() ? direccion.split(",")[0].trim() : t("Captura rápida");
  const listo = gps.estado === "ok" && gps.punto !== null && !guardando && !procesandoFoto;

  const guardar = () => {
    if (!listo || !gps.punto) return;
    const { latitud, longitud } = gps.punto;
    const direccionFinal = direccion.trim() || `${latitud.toFixed(5)}, ${longitud.toFixed(5)}`;
    const distritoFinal = distrito.trim();
    const enMadrid = municipio.trim() === "" || municipio.toLocaleLowerCase("es").includes("madrid");
    const esZbedepCentro = enMadrid && evaluarNormativaMadrid(latitud, longitud, distritoFinal, direccionFinal).enZbedep;
    onGuardar({
      datos: {
        nombre: nombre.trim() || `${t("Visita")} · ${sugerencia}`,
        tipoEspacio: tipo,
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
        fotos: fotos.length > 0 ? fotos : [placeholderCategoria(tipo)],
      },
      // "Visitado (Loc. Manager)": se ha estado en el sitio, pero aún sin scouting técnico del equipo.
      gestion: {
        verificacion: "visitado",
        estimado: false,
        categoriaFiscal: categoriaFiscalPorDistrito({ distritoBarrio: distritoFinal, esZbedepCentro }),
      },
      estado,
      proyectoId,
      notasJefatura: notas.trim(),
    });
  };

  const campo = "h-12 w-full rounded-xl border border-[#D6D3D1]/70 bg-white px-3 text-base text-[#111111] outline-none focus:border-[#14362B]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.12em] text-[#A0784A]";

  return (
    <div
      aria-label={t("Captura rápida")}
      aria-modal="true"
      className="fixed inset-0 z-[3000] flex items-end justify-center bg-[#0E1A15]/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onCerrar}
      role="dialog"
    >
      <div
        className="flex max-h-[96dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:rounded-3xl"
        onClick={(evento) => evento.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Modo Scouting en Calle")}</p>
            <h2 className="truncate text-lg font-semibold tracking-tight text-[#14362B]">{t("Captura rápida")}</h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-11 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] active:bg-[#F1F0EC]" onClick={onCerrar} type="button">
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* GPS y dirección */}
          <section aria-live="polite" className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5">
            <div className="flex items-start gap-3">
              <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${gps.estado === "ok" ? "bg-[#E1F0E5] text-[#2C6B44]" : gps.estado === "buscando" ? "bg-[#F1F0EC] text-[#6B6962]" : "bg-[#F6E1DC] text-[#9A3B2C]"}`}>
                {gps.estado === "buscando" ? <LoaderCircle className="animate-spin" size={18} /> : gps.estado === "ok" ? <LocateFixed size={18} /> : <CircleAlert size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                {gps.estado === "buscando" && <p className="text-sm font-semibold text-[#111111]">{t("Buscando señal GPS...")}</p>}
                {gps.estado === "ok" && gps.punto && (
                  <>
                    <p className="text-sm font-semibold text-[#111111]">{t("Posición fijada")}</p>
                    <p className="font-mono text-[11px] text-[#6B6962]">
                      {gps.punto.latitud.toFixed(5)}, {gps.punto.longitud.toFixed(5)} · ±{Math.round(gps.punto.precision)} m
                    </p>
                  </>
                )}
                {gps.estado === "denegado" && <p className="text-sm font-semibold text-[#9A3B2C]">{t("Permiso de ubicación denegado. Actívalo en los ajustes del navegador y reintenta.")}</p>}
                {gps.estado === "error" && <p className="text-sm font-semibold text-[#9A3B2C]">{t("No se pudo obtener la posición GPS. Sal a cielo abierto y reintenta.")}</p>}
                {gps.estado === "sinSoporte" && <p className="text-sm font-semibold text-[#9A3B2C]">{t("Tu dispositivo no soporta geolocalización.")}</p>}
              </div>
              {gps.estado !== "buscando" && gps.estado !== "sinSoporte" && (
                <button aria-label={t("Reintentar GPS")} className="grid size-11 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#14362B] active:bg-[#F1F0EC]" onClick={reintentarGps} type="button">
                  <RefreshCw size={16} />
                </button>
              )}
            </div>

            {gps.estado === "ok" && (
              <div className="mt-3 space-y-2.5">
                <label className={etiqueta}>
                  {t("Dirección")} {resolviendo && <LoaderCircle className="ml-1 inline animate-spin" size={11} />}
                  <input className={`${campo} mt-1`} onChange={(evento) => setDireccion(evento.target.value)} placeholder={resolviendo ? t("Buscando dirección...") : t("Calle y número")} type="text" value={direccion} />
                </label>
                <label className={etiqueta}>
                  {t("Distrito / barrio")}
                  <input className={`${campo} mt-1`} onChange={(evento) => setDistrito(evento.target.value)} placeholder="Centro, Retiro, Vallecas..." type="text" value={distrito} />
                </label>
                {avisoDireccion && <p className="flex items-center gap-1.5 text-[11px] text-[#7A4E14]"><MapPin size={12} /> {t(avisoDireccion)}</p>}
              </div>
            )}
          </section>

          {normativa && (
            <section>
              {normativa.enZbedep && (
                <p className="mb-1.5 text-xs font-semibold text-[#8F3A2B]" role="status">
                  {t("ZBEDEP detectada: se marcará automáticamente al guardar.")}
                </p>
              )}
              <TarjetaNormativaMadrid compacta evaluacion={normativa} />
            </section>
          )}

          {/* Foto */}
          <section>
            <p className={etiqueta}>{t("Fotografía")} ({fotos.length}/{MAX_FOTOS})</p>
            <input accept="image/*" capture="environment" className="sr-only" onChange={(evento) => void anadirFotos(evento)} ref={camaraRef} type="file" />
            <input accept="image/*" className="sr-only" multiple onChange={(evento) => void anadirFotos(evento)} ref={galeriaRef} type="file" />
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#14362B] text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= MAX_FOTOS || procesandoFoto}
                onClick={() => camaraRef.current?.click()}
                type="button"
              >
                {procesandoFoto ? <LoaderCircle className="animate-spin" size={18} /> : <Camera size={18} />} {t("Hacer foto")}
              </button>
              <button
                className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-[#14362B]/25 bg-white text-sm font-semibold text-[#14362B] active:scale-[0.98] disabled:opacity-50"
                disabled={fotos.length >= MAX_FOTOS || procesandoFoto}
                onClick={() => galeriaRef.current?.click()}
                type="button"
              >
                <ImagePlus size={18} /> {t("Adjuntar")}
              </button>
            </div>
            {fotos.length > 0 && (
              <ul className="mt-2 grid grid-cols-3 gap-2">
                {fotos.map((foto, indice) => (
                  <li className="relative aspect-square overflow-hidden rounded-xl bg-[#EDECE8]" key={indice}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt={`${t("Foto")} ${indice + 1}`} className="size-full object-cover" src={foto} />
                    <button
                      aria-label={`${t("Quitar foto")} ${indice + 1}`}
                      className="absolute right-1 top-1 grid size-8 place-items-center rounded-full bg-black/60 text-white"
                      onClick={() => setFotos((actuales) => actuales.filter((_, i) => i !== indice))}
                      type="button"
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Tipo de espacio y nombre */}
          <section className="space-y-2.5">
            <div>
              <p className={etiqueta}>{t("Tipo de espacio")}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TIPOS.map((opcion) => (
                  <button
                    aria-pressed={tipo === opcion}
                    className={`h-10 rounded-full border px-3.5 text-xs font-semibold transition-all duration-200 ${tipo === opcion ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#4A4842]"}`}
                    key={opcion}
                    onClick={() => setTipo(opcion)}
                    type="button"
                  >
                    {t(opcion)}
                  </button>
                ))}
              </div>
            </div>
            <label className={etiqueta}>
              {t("Nombre")}
              <input className={`${campo} mt-1`} maxLength={120} onChange={(evento) => setNombre(evento.target.value)} placeholder={`${t("Visita")} · ${sugerencia}`} type="text" value={nombre} />
            </label>
            <label className={etiqueta}>
              {t("Notas")}
              <textarea className="mt-1 min-h-16 w-full rounded-xl border border-[#D6D3D1]/70 bg-white p-3 text-base text-[#111111] outline-none focus:border-[#14362B]" maxLength={500} onChange={(evento) => setNotas(evento.target.value)} placeholder={t("Opcional")} value={notas} />
            </label>
          </section>

          {/* Estado rápido */}
          <section>
            <p className={etiqueta}>{t("Estado")}</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("Estado")}>
              {([["PROPUESTA", "Propuesta"], ["DESCARTADA", "Descartada"]] as const).map(([valor, etiquetaEstado]) => (
                <button
                  aria-checked={estado === valor}
                  className={`h-14 rounded-2xl border text-sm font-semibold transition-all duration-200 ${
                    estado === valor
                      ? valor === "PROPUESTA"
                        ? "border-[#8A6410] bg-[#FBF0D2] text-[#8A6410]"
                        : "border-[#9A4338] bg-[#F1E3E0] text-[#9A4338]"
                      : "border-[#D6D3D1]/70 bg-white text-[#6B6962]"
                  }`}
                  key={valor}
                  onClick={() => setEstado(valor)}
                  role="radio"
                  type="button"
                >
                  {t(etiquetaEstado)}
                </button>
              ))}
            </div>
          </section>
        </div>

        <footer className="shrink-0 border-t border-[#D6D3D1]/50 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3">
          <button
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#14362B] text-base font-semibold text-white shadow-md transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={!listo}
            onClick={guardar}
            type="button"
          >
            {guardando ? <LoaderCircle className="animate-spin" size={18} /> : null}
            {guardando ? t("Guardando...") : t("Guardar en el catálogo")}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-[#8C8A82]">
            {t("Se guarda como «Visitado (Loc. Manager)»")}
            {proyectoNombre ? ` · ${proyectoNombre}` : ""}
          </p>
        </footer>
      </div>
    </div>
  );
}
