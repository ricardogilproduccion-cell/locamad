"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ExternalLink, ListChecks, Plus, Trophy, X } from "lucide-react";
import type { Localizacion } from "./ExploradorLocalizaciones";
import { esPlaceholder } from "./imagenesLocalizacion";
import { FotoCinematografica, horaDoradaTarde, type AjustesMesa } from "./MesaDeLuz";
import { AvisosEntorno } from "./EntornoRodaje";
import { InsigniaPermiso } from "./PropiedadPermisos";
import { useIdioma } from "./IdiomaContexto";
import { TONO_NIVEL_TRAMITE, TONO_SEMAFORO, enLetraNormal, tonoEstadoLocalizacion } from "./tonos";
import { formatearKm, urlGoogleMaps, urlStreetView } from "@/lib/direccion";
import { diagnosticoEntorno } from "@/lib/entorno-rodaje";
import { NIVELES_VERIFICACION, OPCIONES_EPOCA, OPCIONES_SONIDO, nivelVerificacion, type GestionLocalizacion, type TonoSemaforo } from "@/lib/gestion-localizacion";
import { ORIENTACIONES, type Orientacion } from "@/lib/luz-solar";
import { PERMISO_TIPOS } from "@/lib/propiedad-permisos";
import { formatoEuros } from "@/lib/gestion-localizacion";
import type { DesgloseCoste } from "@/lib/costes-localizacion";
import { evaluarTramite, leerTramite, tramiteSegunPermiso } from "@/lib/tramite-permiso";
import { MAX_COMPARADAS } from "@/lib/comparador";


/** Datos calculados por el explorador para una columna. */
export interface DatosColumna {
  orientacion: { id: Orientacion; estimada: boolean };
  /** Desde el punto de referencia configurado o, si no lo hay, desde la base de producción más cercana. */
  distancia: { km: number; minutos: number; origen: string } | null;
  /** Kilómetros a la base más cercana del catálogo (para el veredicto de logística). */
  kmBaseCercana: number | null;
  diasTramite: number;
  notasProduccion: string[];
  /** Coste estimado de la ficha (alquiler + tasas + extras) y fianza. Solo equipo interno: null en vista de cliente e invitados. */
  coste: DesgloseCoste | null;
}

interface Props {
  columnas: Localizacion[];
  /** Localizaciones que se pueden elegir (respetan los filtros del listado). */
  candidatas: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  ajustes: AjustesMesa;
  puedeGestionar: boolean;
  /** Sin estados, permisos ni notas internas. */
  ocultarInterno: boolean;
  etiquetaEstado: (estado: string) => string;
  relleno: (localizacion: Localizacion) => ReactNode;
  datosDe: (localizacion: Localizacion) => DatosColumna;
  onCambiar: (ids: string[]) => void;
  /** Vuelve a las marcadas en el listado; null si ya se están comparando. */
  onUsarSeleccion: (() => void) | null;
  onEstado: (localizacion: Localizacion, estado: "APROBADA" | "DESCARTADA") => void;
  onAbrirFicha: (id: string) => void;
  onAmpliar: (id: string, indice: number) => void;
}

interface Fila {
  id: string;
  etiqueta: string;
  /** Contenido y puntuación por columna; una puntuación null no compite. */
  celdas: Array<{ contenido: ReactNode; puntos: number | null }>;
  /** Qué puntuación gana. Sin valor: la fila es informativa. */
  mejor?: "max" | "min";
}

/** Índices con la mejor puntuación; ninguno si no hay dos valores comparables o todos empatan. */
function ganadoras(fila: Fila): Set<number> {
  if (!fila.mejor) return new Set();
  const valores = fila.celdas.map((celda, i) => ({ i, p: celda.puntos })).filter((v): v is { i: number; p: number } => v.p !== null);
  if (valores.length < 2) return new Set();
  const mejor = fila.mejor === "max" ? Math.max(...valores.map((v) => v.p)) : Math.min(...valores.map((v) => v.p));
  const empatadas = valores.filter((v) => v.p === mejor);
  return empatadas.length === valores.length ? new Set() : new Set(empatadas.map((v) => v.i));
}

const claseSelect = "h-9 min-w-0 rounded-lg border border-[#D6D3D1]/70 bg-white px-2 text-xs font-semibold text-[#14362B] outline-none focus:border-[#14362B]";
const claseSecundario = "text-[11px] font-normal text-[#6B6962]";
const claseEnlace = "inline-flex items-center gap-1 text-[11px] font-semibold text-[#14362B] underline-offset-2 hover:underline";

/** Comparador cara a cara: hasta tres localizaciones en columnas paralelas, agrupadas por bloques. */
export default function ComparadorCaraACara({
  columnas,
  candidatas,
  gestion,
  ajustes,
  puedeGestionar,
  ocultarInterno,
  etiquetaEstado,
  relleno,
  datosDe,
  onCambiar,
  onUsarSeleccion,
  onEstado,
  onAbrirFicha,
  onAmpliar,
}: Props) {
  const { t } = useIdioma();
  const ids = columnas.map((l) => l.id);
  const libres = candidatas.filter((candidata) => !ids.includes(candidata.id));
  // Los nombres que acompañan al desplazarse solo aparecen cuando las cabeceras (con el nombre) ya no se ven: así no se repiten.
  const rejillaRef = useRef<HTMLDivElement>(null);
  const [nombresFijos, setNombresFijos] = useState(false);
  useEffect(() => {
    const cabecera = rejillaRef.current?.querySelector(".comparador-columna");
    if (!cabecera || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(([entrada]) => setNombresFijos(!entrada.isIntersecting && entrada.boundingClientRect.top < window.innerHeight / 2));
    observador.observe(cabecera);
    return () => observador.disconnect();
  }, [columnas.length]);
  const datos = columnas.map(datosDe);

  const si = (valor: boolean) => (valor ? t("Sí") : t("No"));
  const nada = <span className="font-normal text-[#6B6962]">—</span>;
  const semaforo = (opcion: { corta: string; tono: TonoSemaforo } | undefined) =>
    opcion ? <span className="etiqueta" data-tono={TONO_SEMAFORO[opcion.tono]}>{t(opcion.corta)}</span> : nada;
  const fila = (id: string, etiqueta: string, celda: (l: Localizacion, i: number) => ReactNode, puntos?: (l: Localizacion, i: number) => number | null, mejor?: "max" | "min"): Fila => ({
    id,
    etiqueta,
    mejor,
    celdas: columnas.map((l, i) => ({ contenido: celda(l, i), puntos: puntos ? puntos(l, i) : null })),
  });

  // Veredicto orientativo: base de producción, gálibo, agua y plazo de permisos.
  const puntosLogistica = columnas.map(
    (l, i) =>
      (l.espacioBaseProd ? 3 : 0) +
      (l.galiboCamionesM != null ? (l.galiboCamionesM >= 4 ? 2 : l.galiboCamionesM >= 3.5 ? 1 : 0) : 0) +
      (l.tomaAgua ? 0.5 : 0) -
      (l.espacioBaseProd ? 0 : Math.min(datos[i].kmBaseCercana ?? 10, 10) / 20),
  );
  const veredicto = columnas.map((_, i) => {
    const dias = datos.map((dato) => dato.diasTramite);
    return [
      new Set(puntosLogistica).size > 1 && puntosLogistica[i] === Math.max(...puntosLogistica) ? t("Mejor logística") : null,
      new Set(dias).size > 1 && dias[i] === Math.min(...dias) ? t("Menos trámites") : null,
    ]
      .filter(Boolean)
      .join(" · ");
  });

  const bloques: Array<{ titulo: string; filas: Fila[]; oculto?: boolean }> = [
    {
      titulo: "Ubicación",
      filas: [
        fila("zona", "Distrito / municipio", (l) => [...new Set([l.distritoBarrio, l.municipio].filter(Boolean))].join(" · ")),
        fila("coordenadas", "Coordenadas", (l) => (
          <span className="flex flex-col gap-1">
            <span className="font-mono text-xs">
              {l.latitud.toFixed(5)}, {l.longitud.toFixed(5)}
            </span>
            <span className="flex flex-wrap gap-x-3">
              <a className={claseEnlace} href={urlGoogleMaps({ latitud: l.latitud, longitud: l.longitud })} rel="noreferrer" target="_blank">
                Google Maps <ExternalLink aria-hidden="true" size={11} />
              </a>
              <a className={claseEnlace} href={urlStreetView(l.latitud, l.longitud)} rel="noreferrer" target="_blank">
                Street View <ExternalLink aria-hidden="true" size={11} />
              </a>
            </span>
          </span>
        )),
        fila(
          "distancia",
          "Distancia desde la base",
          (l, i) => {
            const distancia = datos[i].distancia;
            return (
              <span className="flex flex-col">
                {distancia ? (
                  <>
                    <span>
                      ≈ {formatearKm(distancia.km)} · ≈ {distancia.minutos} min
                    </span>
                    <span className={claseSecundario}>{distancia.origen}</span>
                  </>
                ) : (
                  <span className={claseSecundario}>{t(l.espacioBaseProd ? "Base propia" : "Sin punto de referencia")}</span>
                )}
                {distancia && l.espacioBaseProd && <span className={claseSecundario}>{t("Dispone de base propia")}</span>}
              </span>
            );
          },
          (l, i) => datos[i].distancia?.km ?? (l.espacioBaseProd ? 0 : null),
          "min",
        ),
      ],
    },
    {
      titulo: "Estado",
      oculto: ocultarInterno,
      filas: [
        fila("produccion", "Estado de producción", (l) => <span className="etiqueta" data-tono={tonoEstadoLocalizacion(l.estado)}>{etiquetaEstado(l.estado)}</span>),
        fila("permiso", "Estado del permiso", (l) => {
          const g = gestion[l.id];
          const tipo = PERMISO_TIPOS.find(([id]) => id === g?.permisoTipo)?.[1];
          return (
            <span className="flex flex-col items-start gap-1">
              <InsigniaPermiso estado={g?.permisoEstado} />
              {tipo && <span className={claseSecundario}>{t(tipo)}</span>}
              {g?.permisoFecha && <span className={claseSecundario}>{g.permisoFecha.split("-").reverse().join("/")}</span>}
            </span>
          );
        }),
        fila("tramite", "Trámite del permiso", (l) => {
          const mostrado = tramiteSegunPermiso(gestion[l.id]);
          const alerta = evaluarTramite(mostrado);
          const denegado = leerTramite(mostrado).estado === "denegado";
          if (alerta.nivel === "sin_datos") return nada;
          return (
            <span className="etiqueta" data-comparador-tramite={alerta.nivel} data-tono={denegado ? "problema" : TONO_NIVEL_TRAMITE[alerta.nivel]}>
              {t(denegado ? "Permiso denegado" : alerta.nivel === "ok" ? "Permiso concedido" : alerta.nivel === "vencido" ? "Fuera de plazo" : alerta.nivel === "urgente" ? "Urgente" : "Pendiente")}
            </span>
          );
        }),
        fila(
          "coste",
          "Coste estimado",
          (_, i) => {
            const coste = datos[i].coste;
            if (!coste) return nada;
            return (
              <span className="flex flex-col" data-comparador-coste="">
                <span>{coste.sinTarifa && coste.coste === 0 ? "—" : formatoEuros.format(coste.coste)}</span>
                {coste.fianza > 0 && <span className={claseSecundario}>{t("Fianza")}: {formatoEuros.format(coste.fianza)}</span>}
                {coste.sinTarifa && <span className={claseSecundario}>{t("Sin tarifa base")}</span>}
              </span>
            );
          },
          (_, i) => {
            const coste = datos[i].coste;
            return coste && !coste.sinTarifa ? coste.coste : null;
          },
          "min",
        ),
      ],
    },
    {
      titulo: "Luz",
      filas: [
        fila("orientacion", "Orientación", (l, i) => {
          const { id, estimada } = datos[i].orientacion;
          return (
            <span className="flex flex-col">
              <span>
                {t(ORIENTACIONES.find((o) => o.id === id)?.etiqueta ?? id)}
                {estimada && <span className={claseSecundario}> · {t("estimada")}</span>}
              </span>
              {l.orientacionLuz && <span className={claseSecundario}>{l.orientacionLuz}</span>}
            </span>
          );
        }),
        fila("dorada", "Hora dorada (hoy)", (l) => {
          const hora = horaDoradaTarde(l.latitud, l.longitud);
          return `${hora.inicio} – ${hora.ocaso}`;
        }),
      ],
    },
    {
      titulo: "Ficha técnica",
      filas: [
        fila("potencia", "Potencia eléctrica", (l) => (l.potenciaElectricaKw !== null ? `${l.potenciaElectricaKw} kW` : nada), (l) => l.potenciaElectricaKw, "max"),
        fila("galibo", "Gálibo", (l) => (l.galiboCamionesM !== null ? `${l.galiboCamionesM} m` : nada), (l) => l.galiboCamionesM, "max"),
        fila("basecamp", "Base de producción", (l) => si(l.espacioBaseProd), (l) => (l.espacioBaseProd ? 1 : 0), "max"),
        fila("agua", "Toma de agua", (l) => si(l.tomaAgua), (l) => (l.tomaAgua ? 1 : 0), "max"),
        fila("sonido", "Sonido directo", (l) => semaforo(OPCIONES_SONIDO.find((o) => o.id === gestion[l.id]?.sonido))),
        fila("epoca", "Ambientación de época", (l) => semaforo(OPCIONES_EPOCA.find((o) => o.id === gestion[l.id]?.epoca))),
        fila("verificacion", "Verificación", (l) => {
          const nivel = NIVELES_VERIFICACION.find((n) => n.id === nivelVerificacion(gestion[l.id]?.verificacion)) ?? NIVELES_VERIFICACION[0];
          return enLetraNormal(t(nivel.corta));
        }),
      ],
    },
    {
      titulo: "Logística y permisos",
      filas: [
        fila("avisos", "Avisos de zona", (l) => {
          const entorno = diagnosticoEntorno(l, gestion[l.id]?.parquePatrimonio);
          const hay = entorno.zbedep || entorno.interiorM30 || entorno.aparcamiento || entorno.parque || entorno.patrimonioManual || entorno.patrimonioPosible || !entorno.enMadrid;
          return hay ? (
            <span className="flex flex-wrap gap-1.5">
              <AvisosEntorno diagnostico={entorno} soloAlertas />
            </span>
          ) : (
            <span className={claseSecundario}>{t("Sin avisos de zona")}</span>
          );
        }),
        fila(
          "plazo",
          "Plazo de permisos municipales",
          (_, i) => (datos[i].diasTramite > 0 ? `${datos[i].diasTramite} ${t("días háb.")}` : t("Sin plazo obligatorio")),
          (_, i) => datos[i].diasTramite,
          "min",
        ),
        ...(columnas.length > 1 ? [fila("veredicto", "Veredicto orientativo", (_, i) => veredicto[i] || nada)] : []),
      ],
    },
    {
      titulo: "Notas clave",
      filas: [
        ...(ocultarInterno
          ? []
          : [
              fila("produccion-notas", "Producción", (_, i) =>
                datos[i].notasProduccion.length > 0 ? <span className="whitespace-pre-wrap text-xs font-normal leading-5">{datos[i].notasProduccion.join("\n")}</span> : nada,
              ),
            ]),
        fila("arte", "Dirección y arte", (l) => {
          const nota = gestion[l.id]?.notaArte?.trim();
          return nota ? <span className="whitespace-pre-wrap font-serif text-[13px] font-normal italic leading-5">{nota}</span> : nada;
        }),
        fila("logistica-notas", "Carga y parking", (l) => {
          const g = gestion[l.id];
          const notas = (
            [
              ["Carga y descarga", g?.cargaDescarga],
              ["Vehículos técnicos / camión", g?.vehiculosTecnicos],
              ["Parking / campamento base", g?.parkingBase],
            ] as const
          ).filter(([, texto]) => texto?.trim());
          return notas.length > 0 ? (
            <span className="flex flex-col gap-1.5 text-xs font-normal leading-5">
              {notas.map(([etiqueta, texto]) => (
                <span className="whitespace-pre-wrap" key={etiqueta}>
                  <b className="font-semibold">{t(etiqueta)}:</b> {texto}
                </span>
              ))}
            </span>
          ) : (
            nada
          );
        }),
      ],
    },
  ];

  const barra = (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <p aria-live="polite" className="mr-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">
        {t("Comparando")} {columnas.length} {t("de")} {MAX_COMPARADAS}
      </p>
      {columnas.length < MAX_COMPARADAS && libres.length > 0 && (
        <label className="flex min-w-0 items-center gap-1.5">
          <Plus aria-hidden="true" className="shrink-0 text-[#14362B]" size={14} />
          <select aria-label={t("Añadir al comparador")} className={`${claseSelect} max-w-[16rem]`} onChange={(evento) => evento.target.value && onCambiar([...ids, evento.target.value])} value="">
            <option value="">{t("Añadir al comparador")}…</option>
            {libres.map((candidata) => (
              <option key={candidata.id} value={candidata.id}>
                {candidata.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      {onUsarSeleccion && (
        <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA]" onClick={onUsarSeleccion} type="button">
          <ListChecks aria-hidden="true" size={14} /> {t("Comparar las marcadas")}
        </button>
      )}
    </div>
  );

  if (columnas.length === 0) {
    return (
      <div className="margen-barra-flotante">
        {barra}
        <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-[#D8D5CE] bg-white p-8 text-center text-sm text-[#6B6962]">
          {t("Elige hasta 3 localizaciones aquí o márcalas en el listado.")}
        </div>
      </div>
    );
  }

  const rejilla = { "--columnas": columnas.length } as CSSProperties;

  return (
    <div className="margen-barra-flotante">
      {barra}
      {columnas.length < 2 && <p className="mb-2 text-xs text-[#6B6962]">{t("Añade otra localización para compararlas.")}</p>}
      <div className="comparador-marco">
        <div className="comparador-rejilla" data-nombres-fijos={nombresFijos ? "" : undefined} ref={rejillaRef} style={rejilla}>
          {/* Cabeceras: selector, portada (abre el visor), título y categoría */}
          <div className="comparador-etiqueta bg-[#F4F1EA]" />
          {columnas.map((l, indice) => (
            <div className="comparador-columna min-w-0 rounded-2xl border border-[#D6D3D1]/70 bg-white p-2" data-columna={l.id} key={l.id}>
              <div className="mb-2 flex items-center justify-end gap-1.5">
                {/* El nombre se lee una vez, en el título: el selector solo ofrece cambiarla por otra. */}
                {libres.length > 0 && (
                  <select
                    aria-label={`${t("Cambiar por otra localización")}: ${l.nombre}`}
                    className={`${claseSelect} flex-1`}
                    onChange={(evento) => evento.target.value && onCambiar(ids.map((id, i) => (i === indice ? evento.target.value : id)))}
                    value=""
                  >
                    <option value="">{t("Cambiar por…")}</option>
                    {libres.map((candidata) => (
                      <option key={candidata.id} value={candidata.id}>
                        {candidata.nombre}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  aria-label={`${t("Quitar del comparador")}: ${l.nombre}`}
                  className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#D6D3D1]/70 text-[#6B6962] hover:bg-[#F4F1EA]"
                  onClick={() => onCambiar(ids.filter((id) => id !== l.id))}
                  title={t("Quitar del comparador")}
                  type="button"
                >
                  <X aria-hidden="true" size={14} />
                </button>
              </div>
              <FotoCinematografica
                ajustes={ajustes}
                fotos={l.fotos.filter((foto) => !esPlaceholder(foto))}
                latitud={l.latitud}
                longitud={l.longitud}
                nombre={l.nombre}
                onAmpliar={(foto) => onAmpliar(l.id, foto)}
                relleno={relleno(l)}
              />
              <h2 className="mt-2 break-words font-serif text-[1.3rem] leading-tight text-[#111111]">{l.nombre}</h2>
              <p className="text-[11px] text-[#6B6962]">{l.tipoEspacio}</p>
              {(() => {
                const zbedep = diagnosticoEntorno(l, gestion[l.id]?.parquePatrimonio).zbedep;
                return zbedep ? (
                  <p className="mt-1.5">
                    <span className="etiqueta" data-comparador-zbedep="" data-tono="aviso">
                      ZBEDEP {zbedep}
                    </span>
                  </p>
                ) : null;
              })()}
            </div>
          ))}

          {/* Nombres que acompañan al desplazarse (en escritorio) */}
          <div className="comparador-etiqueta comparador-fijo bg-[#F4F1EA]" />
          {columnas.map((l) => (
            <div aria-hidden="true" className="comparador-fijo truncate border-b border-[#D6D3D1] bg-[#F4F1EA] py-1.5 font-serif text-sm italic text-[#14362B]" key={`nombre-${l.id}`}>
              {l.nombre}
            </div>
          ))}

          {bloques.filter((bloque) => !bloque.oculto).map((bloque) => (
            <Fragment key={bloque.titulo}>
              <h3 className="comparador-bloque border-b border-[#D6D3D1]/70 pb-1 pt-3 font-serif text-base text-[#14362B]">
                <span>{t(bloque.titulo)}</span>
              </h3>
              {bloque.filas.map((f) => {
                const mejores = ganadoras(f);
                return (
                  <Fragment key={f.id}>
                    <div className="comparador-etiqueta flex items-center bg-[#F4F1EA] text-[10px] font-bold uppercase tracking-[0.1em] text-[#7D5A30]">{t(f.etiqueta)}</div>
                    {f.celdas.map((celda, i) => {
                      const gana = mejores.has(i);
                      return (
                        <div
                          className={`flex min-h-11 min-w-0 items-center justify-between gap-2 break-words rounded-xl border px-3 py-2 text-sm font-semibold ${
                            gana ? "border-[#B8D2BF] bg-[#E1F0E5] text-[#2C6B44]" : "border-[#D6D3D1]/70 bg-white text-[#111111]"
                          }`}
                          data-fila={f.id}
                          data-mejor={gana}
                          key={columnas[i].id}
                        >
                          <div className="min-w-0">{celda.contenido}</div>
                          {gana && <Check aria-label={t("Mejor opción")} className="shrink-0" size={15} />}
                        </div>
                      );
                    })}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}

          {/* Acciones rápidas */}
          <div className="comparador-etiqueta bg-[#F4F1EA]" />
          {columnas.map((l) => (
            <div className="flex min-w-0 flex-col gap-1.5 pt-2" key={`acciones-${l.id}`}>
              {puedeGestionar && (
                <>
                  {/* Botones de la base común: ninguno es la acción principal de la pantalla. */}
                  <button
                    className="boton boton-secundario comparador-accion"
                    disabled={l.estado === "APROBADA"}
                    onClick={() => onEstado(l, "APROBADA")}
                    type="button"
                  >
                    <Trophy aria-hidden="true" className="shrink-0" size={14} /> {t("Marcar como Ganadora / Aprobada")}
                  </button>
                  <button
                    className="boton boton-discreto comparador-accion comparador-descartar"
                    disabled={l.estado === "DESCARTADA"}
                    onClick={() => onEstado(l, "DESCARTADA")}
                    type="button"
                  >
                    <X aria-hidden="true" size={14} /> {t("Descartar")}
                  </button>
                </>
              )}
              <button
                className="boton boton-discreto comparador-accion"
                onClick={() => onAbrirFicha(l.id)}
                type="button"
              >
                <ExternalLink aria-hidden="true" size={13} /> {t("Ver ficha")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
