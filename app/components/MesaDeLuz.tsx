"use client";

import { useMemo, useState, type PointerEvent, type ReactNode } from "react";
import ImagenSegura from "./ImagenSegura";
import * as SunCalc from "suncalc";
import { Check, Columns2, Columns3, ExternalLink, Film, Map as MapIcon, Sun, Trophy, X, CalendarClock, SquareKanban } from "lucide-react";
import { distanciaMetros, type NivelRestriccion } from "@/lib/madridNormativa";
import { NIVELES_VERIFICACION, nivelVerificacion, type GestionLocalizacion } from "@/lib/gestion-localizacion";
import type { Localizacion } from "./ExploradorLocalizaciones";
import { esPlaceholder } from "./ModalFormularioLocalizacion";
import { evaluarLocalizacion } from "./TarjetaNormativaMadrid";
import { useIdioma } from "./IdiomaContexto";
import type { VistaPantalla } from "./useVistaPantalla";

// =====================================================================================
// Ajustes de la Mesa de Luz (se comparten con el comparador)
// =====================================================================================

export type EncuadreMesa = "16:9" | "2.39" | "tercios";
export type LuzMesa = "natural" | "golden" | "bn";

export interface AjustesMesa {
  encuadre: EncuadreMesa;
  luz: LuzMesa;
  /** Cinta de contacto: el ratón recorre las fotos de la galería como una tira de negativo. */
  cinta: boolean;
}

export const AJUSTES_MESA_INICIALES: AjustesMesa = { encuadre: "16:9", luz: "natural", cinta: true };

const FILTRO_LUZ: Record<LuzMesa, string | undefined> = {
  natural: undefined,
  golden: "sepia(0.3) saturate(1.3) brightness(1.04) hue-rotate(-8deg)",
  bn: "grayscale(1) contrast(1.25)",
};

const formatoHoraMadrid = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" });

/** Hora dorada de la tarde (y ocaso) de hoy para unas coordenadas. */
export function horaDoradaTarde(latitud: number, longitud: number) {
  const t = SunCalc.getTimes(new Date(), latitud, longitud);
  const hora = (fecha: Date | null) => (!fecha || Number.isNaN(fecha.getTime()) ? "—" : formatoHoraMadrid.format(fecha));
  return { inicio: hora(t.goldenHour), ocaso: hora(t.sunset) };
}

const fotosReales = (localizacion: Localizacion) => localizacion.fotos.filter((foto) => !esPlaceholder(foto));

// =====================================================================================
// Selector de vista (junto al contador de localizaciones)
// =====================================================================================

const OPCIONES_VISTA: ReadonlyArray<{ id: VistaPantalla; etiqueta: string; corta: string; icono: typeof Film }> = [
  { id: "dividida", etiqueta: "Split (Mapa + Lista)", corta: "Split", icono: Columns2 },
  { id: "tablero", etiqueta: "Tablero (por estado de producción)", corta: "Tablero", icono: SquareKanban },
  { id: "galeria", etiqueta: "Mesa de Luz (Grid 16:9)", corta: "Mesa de Luz", icono: Film },
  { id: "comparador", etiqueta: "Comparador (Cara a Cara)", corta: "Comparador", icono: Columns3 },
  { id: "jornada", etiqueta: "Hoja de Jornada (Franjas horarias)", corta: "Jornada", icono: CalendarClock },
  { id: "mapa", etiqueta: "Mapa", corta: "Mapa", icono: MapIcon },
];

export function SelectorVista({
  vista,
  onChange,
  className = "",
  ocultas = [],
}: {
  vista: VistaPantalla;
  onChange: (vista: VistaPantalla) => void;
  className?: string;
  /** Vistas que no se ofrecen (p. ej. el tablero en la vista de cliente). */
  ocultas?: readonly VistaPantalla[];
}) {
  const { t } = useIdioma();
  return (
    <div aria-label={t("Vista")} className={`items-center rounded-full border border-[#D6D3D1]/70 bg-white p-0.5 ${className}`} role="group">
      {OPCIONES_VISTA.filter(({ id }) => !ocultas.includes(id)).map(({ id, etiqueta, corta, icono: Icono }) => (
        <button
          aria-pressed={vista === id}
          className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-all duration-200 ${
            vista === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
          }`}
          key={id}
          onClick={() => onChange(id)}
          title={t(etiqueta)}
          type="button"
        >
          <Icono aria-hidden="true" size={13} />
          <span className={vista === id ? "hidden xl:inline" : "hidden min-[1800px]:inline"}>{t(corta)}</span>
        </button>
      ))}
    </div>
  );
}

// =====================================================================================
// Barra de controles de cámara y luz
// =====================================================================================

function Segmentos<T extends string>({ etiqueta, valor, opciones, onChange }: { etiqueta: string; valor: T; opciones: ReadonlyArray<readonly [T, string]>; onChange: (valor: T) => void }) {
  const { t } = useIdioma();
  return (
    <div className="flex items-center gap-2">
      <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">{t(etiqueta)}</span>
      <div aria-label={t(etiqueta)} className="flex rounded-full border border-[#D6D3D1]/70 bg-white p-0.5" role="radiogroup">
        {opciones.map(([id, texto]) => (
          <button
            aria-checked={valor === id}
            className={`h-7 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-all duration-200 ${
              valor === id ? "bg-[#14362B] text-white" : "text-[#6B6962] hover:text-[#14362B]"
            }`}
            key={id}
            onClick={() => onChange(id)}
            role="radio"
            type="button"
          >
            {t(texto)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BarraControlesMesa({ ajustes, onChange }: { ajustes: AjustesMesa; onChange: (ajustes: AjustesMesa) => void }) {
  const { t } = useIdioma();
  return (
    <div aria-label={t("Controles de cámara y luz")} className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2" role="toolbar">
      <Segmentos
        etiqueta="Encuadre"
        onChange={(encuadre) => onChange({ ...ajustes, encuadre })}
        opciones={[
          ["16:9", "16:9 (TV / Streaming)"],
          ["2.39", "2.39:1 Scope"],
          ["tercios", "Guías de tercios"],
        ]}
        valor={ajustes.encuadre}
      />
      <Segmentos
        etiqueta="Luz"
        onChange={(luz) => onChange({ ...ajustes, luz })}
        opciones={[
          ["natural", "Luz Natural"],
          ["golden", "Golden Hour"],
          ["bn", "B&N Contraste"],
        ]}
        valor={ajustes.luz}
      />
      <button
        aria-checked={ajustes.cinta}
        className="flex items-center gap-2 text-[11px] font-semibold text-[#465344]"
        onClick={() => onChange({ ...ajustes, cinta: !ajustes.cinta })}
        role="switch"
        type="button"
      >
        <span className={`relative h-5 w-9 rounded-full transition-colors ${ajustes.cinta ? "bg-[#14362B]" : "bg-[#CFD5CB]"}`}>
          <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${ajustes.cinta ? "left-[18px]" : "left-0.5"}`} />
        </span>
        {t("Cinta de contacto")}
      </button>
    </div>
  );
}

// =====================================================================================
// Foto cinematográfica: encuadre, simulador de luz y cinta de contacto
// =====================================================================================

interface PropsFoto {
  fotos: string[];
  nombre: string;
  ajustes: AjustesMesa;
  latitud: number;
  longitud: number;
  /** Se muestra cuando no hay fotos (portada arquitectónica). */
  relleno: ReactNode;
  /** Superposiciones adicionales (por ejemplo, el botón "Añadir foto"). */
  children?: ReactNode;
  /** Si se indica, un clic en la fotografía la abre en el visor. */
  onAmpliar?: (indice: number) => void;
}

export function FotoCinematografica({ fotos, nombre, ajustes, latitud, longitud, relleno, children, onAmpliar }: PropsFoto) {
  const { t } = useIdioma();
  const [indice, setIndice] = useState(0);
  const total = fotos.length;
  const actual = Math.min(indice, Math.max(0, total - 1));
  const golden = useMemo(() => (ajustes.luz === "golden" ? horaDoradaTarde(latitud, longitud) : null), [ajustes.luz, latitud, longitud]);

  const alMover = (evento: PointerEvent<HTMLDivElement>) => {
    if (!ajustes.cinta || total < 2) return;
    const caja = evento.currentTarget.getBoundingClientRect();
    if (caja.width === 0) return;
    const x = Math.min(0.9999, Math.max(0, (evento.clientX - caja.left) / caja.width));
    setIndice(Math.floor(x * total));
  };

  // Con la cinta apagada solo se carga la primera foto; con ella, todas (apiladas para fundir suavemente).
  const visibles = ajustes.cinta ? fotos : fotos.slice(0, 1);

  return (
    <div>
      <div
        className={`relative aspect-video overflow-hidden rounded-xl bg-black ${onAmpliar && total > 0 ? "cursor-zoom-in" : ""}`}
        onClick={(evento) => {
          // Los botones superpuestos conservan su función.
          if (!onAmpliar || total === 0 || (evento.target as HTMLElement).closest("button, a")) return;
          evento.stopPropagation();
          onAmpliar(actual);
        }}
        onPointerLeave={() => setIndice(0)}
        onPointerMove={alMover}
      >
        <div className={ajustes.encuadre === "2.39" ? "absolute inset-x-0 top-1/2 aspect-[2.39/1] -translate-y-1/2 overflow-hidden" : "absolute inset-0"}>
          <div className="absolute inset-0 transition-[filter] duration-300" style={{ filter: FILTRO_LUZ[ajustes.luz] }}>
            {total === 0 ? (
              relleno
            ) : (
              visibles.map((foto, i) => (
                <ImagenSegura
                  alt={i === actual ? nombre : ""}
                  className="absolute inset-0 size-full object-cover transition-opacity duration-150"
                  draggable={false}
                  key={foto}
                  loading="lazy"
                  src={foto}
                  style={{ opacity: i === actual || (!ajustes.cinta && i === 0) ? 1 : 0 }}
                />
              ))
            )}
          </div>
          {ajustes.luz === "golden" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: "linear-gradient(180deg, rgba(255,180,80,0.10) 0%, rgba(224,120,40,0.34) 100%)", mixBlendMode: "soft-light" }}
            />
          )}
        </div>

        {ajustes.encuadre === "tercios" && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-white/75">
            <span className="absolute inset-y-0 left-1/3 w-px bg-current" />
            <span className="absolute inset-y-0 left-2/3 w-px bg-current" />
            <span className="absolute inset-x-0 top-1/3 h-px bg-current" />
            <span className="absolute inset-x-0 top-2/3 h-px bg-current" />
            <span className="absolute left-1/2 top-1/2 h-4 w-px -translate-x-1/2 -translate-y-1/2 bg-current" />
            <span className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 -translate-y-1/2 bg-current" />
            <span className="absolute left-2 top-2 size-4 border-l-2 border-t-2 border-current" />
            <span className="absolute right-2 top-2 size-4 border-r-2 border-t-2 border-current" />
            <span className="absolute bottom-2 left-2 size-4 border-b-2 border-l-2 border-current" />
            <span className="absolute bottom-2 right-2 size-4 border-b-2 border-r-2 border-current" />
          </div>
        )}

        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/30 to-transparent" />
        {golden && (
          <span className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FFD08A] backdrop-blur-sm">
            <Sun aria-hidden="true" size={11} /> {t("Golden Hour")} {golden.inicio}–{golden.ocaso}
          </span>
        )}
        {children}
      </div>

      {ajustes.cinta && (
        <div aria-live="off" className="mt-1.5 flex items-center gap-2">
          <span className="font-mono text-[10px] font-semibold text-[#6B6962]">
            {String(total === 0 ? 0 : actual + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
          <span aria-hidden="true" className="flex flex-1 gap-0.5">
            {Array.from({ length: Math.max(total, 1) }, (_, i) => (
              <span className={`h-1 flex-1 rounded-sm transition-colors duration-150 ${total > 0 && i === actual ? "bg-[#14362B]" : "bg-[#E1DED6]"}`} key={i} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

// =====================================================================================
// Comparador cara a cara
// =====================================================================================

interface PropsComparador {
  columnas: Localizacion[];
  candidatas: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  ajustes: AjustesMesa;
  puedeGestionar: boolean;
  etiquetaEstado: (estado: string) => string;
  relleno: (localizacion: Localizacion) => ReactNode;
  onCambiarColumna: (indice: number, id: string) => void;
  onEstado: (localizacion: Localizacion, estado: "APROBADA" | "DESCARTADA") => void;
  onAbrirFicha: (id: string) => void;
  onAmpliar: (id: string, indice: number) => void;
}

const CENTRO_MADRID = { latitud: 40.4168, longitud: -3.7038 } as const;
const RANGO_RESTRICCION: Record<NivelRestriccion, number> = { "ESTÁNDAR": 0, "MEDIA (SER / M-30)": 1, "ALTA (ZBEDEP)": 2 };

interface FilaComparada {
  id: string;
  etiqueta: string;
  /** Texto y puntuación por columna; una puntuación null no compite. */
  celdas: Array<{ texto: string; puntos: number | null }>;
  /** Qué puntuación gana. Sin valor: la fila es informativa. */
  mejor?: "max" | "min";
}

/** Índices con la mejor puntuación; ninguno si no hay dos valores comparables o todos empatan. */
function ganadoras(fila: FilaComparada): Set<number> {
  if (!fila.mejor) return new Set();
  const valores = fila.celdas.map((celda, i) => ({ i, p: celda.puntos })).filter((v): v is { i: number; p: number } => v.p !== null);
  if (valores.length < 2) return new Set();
  const mejor = fila.mejor === "max" ? Math.max(...valores.map((v) => v.p)) : Math.min(...valores.map((v) => v.p));
  const empatadas = valores.filter((v) => v.p === mejor);
  return empatadas.length === valores.length ? new Set() : new Set(empatadas.map((v) => v.i));
}

export function ComparadorCaraACara({ columnas, candidatas, gestion, ajustes, puedeGestionar, etiquetaEstado, relleno, onCambiarColumna, onEstado, onAbrirFicha, onAmpliar }: PropsComparador) {
  const { t } = useIdioma();
  const si = (valor: boolean) => (valor ? t("Sí") : t("No"));

  if (columnas.length < 2) {
    return (
      <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-[#D8D5CE] bg-white p-8 text-center text-sm text-[#6B6962]">
        {t("Necesitas al menos 2 localizaciones para comparar: marca 2 o 3 en el listado.")}
      </div>
    );
  }

  const filas: FilaComparada[] = [
    {
      id: "galibo",
      etiqueta: "Gálibo",
      mejor: "max",
      celdas: columnas.map((l) => ({ texto: l.galiboCamionesM !== null ? `${l.galiboCamionesM} m` : "—", puntos: l.galiboCamionesM })),
    },
    {
      id: "potencia",
      etiqueta: "Potencia eléctrica",
      mejor: "max",
      celdas: columnas.map((l) => ({ texto: l.potenciaElectricaKw !== null ? `${l.potenciaElectricaKw} kW` : "—", puntos: l.potenciaElectricaKw })),
    },
    {
      id: "basecamp",
      etiqueta: "Base de producción",
      mejor: "max",
      celdas: columnas.map((l) => ({ texto: si(l.espacioBaseProd), puntos: l.espacioBaseProd ? 1 : 0 })),
    },
    {
      id: "agua",
      etiqueta: "Toma de agua",
      mejor: "max",
      celdas: columnas.map((l) => ({ texto: si(l.tomaAgua), puntos: l.tomaAgua ? 1 : 0 })),
    },
    {
      id: "permisos",
      etiqueta: "ZBEDEP / Permisos",
      mejor: "min",
      celdas: columnas.map((l) => {
        const evaluacion = evaluarLocalizacion(l);
        const plazo = evaluacion.antelacionDiasHabiles !== null ? ` · ${evaluacion.antelacionDiasHabiles} ${t("días háb.")}` : "";
        return { texto: `${t(evaluacion.nivelRestriccion)}${plazo}`, puntos: RANGO_RESTRICCION[evaluacion.nivelRestriccion] };
      }),
    },
    {
      id: "centro",
      etiqueta: "Distancia al centro",
      mejor: "min",
      celdas: columnas.map((l) => {
        const km = distanciaMetros(l.latitud, l.longitud, CENTRO_MADRID.latitud, CENTRO_MADRID.longitud) / 1000;
        return { texto: `${km.toFixed(1)} km`, puntos: km };
      }),
    },
    {
      id: "verificacion",
      etiqueta: "Verificación",
      celdas: columnas.map((l) => {
        const nivel = NIVELES_VERIFICACION.find((n) => n.id === nivelVerificacion(gestion[l.id]?.verificacion)) ?? NIVELES_VERIFICACION[0];
        return { texto: t(nivel.corta), puntos: null };
      }),
    },
  ];

  const plantilla = { gridTemplateColumns: `minmax(7.5rem,9rem) repeat(${columnas.length}, minmax(15rem, 1fr))` };

  return (
    <div className="overflow-x-auto pb-24">
      <div className="grid min-w-max gap-x-3 gap-y-2.5 md:min-w-0" style={plantilla}>
        {/* Cabeceras: selector de localización, foto y estado */}
        <div />
        {columnas.map((localizacion, indice) => {
          const fotos = fotosReales(localizacion);
          return (
            <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-2" key={`${localizacion.id}-${indice}`}>
              <select
                aria-label={`${t("Localización")} ${indice + 1}`}
                className="mb-2 h-8 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2 text-xs font-semibold text-[#14362B] outline-none focus:border-[#14362B]"
                onChange={(evento) => onCambiarColumna(indice, evento.target.value)}
                value={localizacion.id}
              >
                {candidatas.map((candidata) => (
                  <option disabled={columnas.some((c, i) => i !== indice && c.id === candidata.id)} key={candidata.id} value={candidata.id}>
                    {candidata.nombre}
                  </option>
                ))}
              </select>
              <FotoCinematografica
                ajustes={ajustes}
                fotos={fotos}
                latitud={localizacion.latitud}
                longitud={localizacion.longitud}
                nombre={localizacion.nombre}
                onAmpliar={(indice) => onAmpliar(localizacion.id, indice)}
                relleno={relleno(localizacion)}
              />
              <div className="mt-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-serif text-[15px] italic leading-tight text-[#111111]">{localizacion.nombre}</p>
                  <p className="truncate text-[11px] text-[#8C8A82]">
                    {localizacion.tipoEspacio}
                    {localizacion.distritoBarrio ? ` · ${localizacion.distritoBarrio}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F1F0EC] px-2.5 py-0.5 text-[10px] font-bold text-[#4A4842]">{etiquetaEstado(localizacion.estado)}</span>
              </div>
            </div>
          );
        })}

        {/* Filas comparadas: el verde marca la mejor opción */}
        {filas.map((fila) => {
          const mejores = ganadoras(fila);
          return (
            <div className="contents" key={fila.id}>
              <div className="flex items-center text-[10px] font-bold uppercase tracking-[0.1em] text-[#A0784A]">{t(fila.etiqueta)}</div>
              {fila.celdas.map((celda, i) => {
                const gana = mejores.has(i);
                return (
                  <div
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors duration-200 ${
                      gana ? "border-[#B8D2BF] bg-[#E1F0E5] text-[#2C6B44]" : "border-[#D6D3D1]/70 bg-white text-[#111111]"
                    }`}
                    data-mejor={gana}
                    key={i}
                  >
                    <span>{celda.texto}</span>
                    {gana && <Check aria-label={t("Mejor opción")} className="shrink-0" size={15} />}
                  </div>
                );
              })}
            </div>
          );
        })}

        {/* Acciones rápidas */}
        <div />
        {columnas.map((localizacion) => (
          <div className="flex flex-col gap-1.5" key={`acciones-${localizacion.id}`}>
            {puedeGestionar && (
              <>
                <button
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#14362B] px-3 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0E271F] disabled:opacity-50"
                  disabled={localizacion.estado === "APROBADA"}
                  onClick={() => onEstado(localizacion, "APROBADA")}
                  type="button"
                >
                  <Trophy size={14} /> {t("Marcar como Ganadora / Aprobada")}
                </button>
                <button
                  className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#EBC2B9] bg-[#FBEDEA] px-3 text-xs font-semibold text-[#9A3B2C] transition-all duration-200 hover:bg-[#F6E1DC] disabled:opacity-50"
                  disabled={localizacion.estado === "DESCARTADA"}
                  onClick={() => onEstado(localizacion, "DESCARTADA")}
                  type="button"
                >
                  <X size={14} /> {t("Descartar")}
                </button>
              </>
            )}
            <button
              className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-xs font-semibold text-[#14362B] transition-all duration-200 hover:bg-[#F4F1EA]"
              onClick={() => onAbrirFicha(localizacion.id)}
              type="button"
            >
              <ExternalLink size={13} /> {t("Ver ficha")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

