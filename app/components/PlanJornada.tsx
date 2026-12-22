"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Building2, Clapperboard, Copy, CornerDownRight, GripVertical, Map as MapIcon, Navigation, Plus, Printer, RotateCcw, Trash2, TriangleAlert, X } from "lucide-react";
import { formatearKm, urlGoogleMaps } from "@/lib/direccion";
import {
  MAX_ACCESO,
  MAX_DATO_OPERATIVO,
  MAX_PARADAS,
  PUNTOS_POR_ENLACE,
  PUNTOS_POR_ENLACE_MOVIL,
  anadirParadas,
  calcularRuta,
  cambiarParada,
  eliminarJornada,
  fechaLargaJornada,
  guardarJornada,
  hhmm,
  lineaPermiso,
  moverParada,
  nuevaJornada,
  ocasoEn,
  permisosPorAtender,
  quitarParada,
  resumenAlertas,
  resumenRutaJornada,
  textoJornada,
  tieneCoordenadas,
  tramosRuta,
  urlRutaGoogle,
  type Jornada,
  type LocalizacionJornada,
  type ParadaCalculada,
  type PlanProyecto,
} from "@/lib/jornada";
import { enlaceLlamada, enlaceWhatsApp, mensajeContacto } from "@/lib/propiedad-permisos";
import { fechaIsoMadrid } from "@/lib/solar";
import { ETIQUETA_NIVEL, resumenNiveles } from "@/lib/preparacion";
import CoverSetParada, { textoCover } from "./CoverSetParada";
import { DatosOperativos, IndicadorPreparacion, InsigniaEstado, preparacionDe } from "./OperativaParada";
import { InsigniaPermiso } from "./PropiedadPermisos";
import { InsigniaTramite } from "./InsigniaTramite";
import { BotonTramitarPermiso } from "./VentanillaPermisos";
import { useToast } from "./ToastContext";
import PaseOperativo from "./PaseOperativo";
import OrdenRodajeJornada from "./OrdenRodaje";
import TramosJornada from "./TramosJornada";
import type { DatosPase } from "@/lib/pase-operativo";
import EsquemaRuta from "./EsquemaRuta";

const MIME = "application/x-locamad-parada";

const etiquetaMono = "font-mono text-[11px] uppercase tracking-wider text-stone-500";
const campo = "h-9 rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] disabled:opacity-60";
const botonIcono = "grid size-8 place-items-center rounded-[2px] border border-[#D6D3D1]/70 bg-white text-[#111111] transition-colors duration-200 hover:bg-[#F1F0EC] disabled:opacity-30";
const botonSecundario = "flex min-h-10 items-center justify-center gap-1.5 rounded-[2px] border border-[#D6D3D1]/70 bg-white px-3.5 font-mono text-[11px] uppercase tracking-wider text-[#111111] hover:bg-[#F1F0EC] disabled:opacity-40";

const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");
const direccionDe = (loc: LocalizacionJornada) => [loc.direccion, loc.distrito || loc.municipio].filter(Boolean).join(" · ");

/** Línea operativa para la hoja impresa (solo quien gestiona): base, potencia, gálibo y preparación. */
const textoOperativo = (loc: LocalizacionJornada, fecha: string) => {
  const o = loc.operativa;
  if (!o) return "";
  const preparacion = preparacionDe(loc, fecha);
  return [
    o.baseProd ? "base de producción" : "sin base",
    o.potenciaKw !== null ? `${o.potenciaKw} kW` : "kW sin confirmar",
    o.galiboM !== null ? `gálibo ${o.galiboM} m` : "gálibo sin medir",
    preparacion ? `preparación ${preparacion.hechos}/${preparacion.total} (${ETIQUETA_NIVEL[preparacion.nivel].toLowerCase()})` : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

interface Resumen {
  km: number;
  minutosCoche: number;
  inicio: number | null;
  fin: number | null;
  ocaso: number | null;
  /** Base de producción de la jornada (solo equipo de gestión): nombre y horas de salida y regreso. */
  baseNombre: string | null;
  salidaBase: number | null;
  regresoBase: number | null;
}

/** ¿Tiene la parada algún dato operativo de set? */
const hayDatosDeSet = (parada: { convocatoria: string | null; cargaDescarga: string; baseProd: string; acceso: string }) =>
  Boolean(parada.convocatoria || parada.cargaDescarga || parada.baseProd || parada.acceso);

const CLASE_ALERTA = {
  alerta: "bg-[#f1e3e0] text-[#9a4338]",
  aviso: "bg-[#fbf0d2] text-[#8a6410]",
  ok: "bg-[#e1f0e5] text-[#2c6b44]",
} as const;

/** Versión para imprimir / PDF (ver app/jornada.css). Para el equipo de gestión incluye contactos y permisos. */
/** Pase operativo de una parada (INTERNO): sin tarifas ni datos de la propiedad. La convocatoria es la fijada en la parada. */
function datosPaseDe(p: ParadaCalculada, jornada: Jornada, proyecto: string): DatosPase {
  const loc = p.loc;
  const o = loc?.operativa;
  return {
    lugar: {
      nombre: loc?.nombre ?? "Localización",
      direccion: loc?.direccion ?? "",
      distrito: loc?.distrito,
      municipio: loc?.municipio,
      latitud: loc?.latitud ?? Number.NaN,
      longitud: loc?.longitud ?? Number.NaN,
      esZbedepCentro: loc?.esZbedepCentro,
      aparcamientoSer: loc?.aparcamientoSer,
      parquePatrimonio: loc?.parquePatrimonio,
    },
    proyecto,
    fecha: jornada.fecha,
    convocatoria: p.parada.convocatoria,
    galiboM: o?.galiboM ?? null,
    potenciaKw: o?.potenciaKw ?? null,
    puntos: o?.croquis?.puntos ?? [],
    cargaDescarga: p.parada.cargaDescarga || o?.logistica?.cargaDescarga || "",
    baseProd: p.parada.baseProd || o?.logistica?.parkingBase || "",
    acceso: p.parada.acceso,
    contacto: loc && (loc.contacto || loc.telefono) ? { nombre: loc.contacto, telefono: loc.telefono } : undefined,
  };
}

function HojaImpresa({ proyecto, jornada, paradas, resumen, enlaces, ocultarInterno }: { proyecto: string; jornada: Jornada; paradas: readonly ParadaCalculada[]; resumen: Resumen; enlaces: string[]; ocultarInterno: boolean }) {
  return (
    // La tabla repite cabecera y pie vacíos en cada página: son los márgenes, con el papel crema hasta el borde.
    <table className="hr-pagina">
      <thead>
        <tr>
          <td className="hr-margen" />
        </tr>
      </thead>
      <tfoot>
        <tr>
          <td className="hr-margen" />
        </tr>
      </tfoot>
      <tbody>
        <tr>
          <td>
            <header className="hr-cabecera">
              <p className="hr-marca">LocaMAD · Hoja de ruta de scouting</p>
              <h1>{jornada.titulo}</h1>
              <p className="hr-fecha">{fechaLargaJornada(jornada.fecha)}</p>
              <p className="hr-datos">
                {proyecto} · {paradas.length} {paradas.length === 1 ? "parada" : "paradas"}
                {resumen.inicio !== null && resumen.fin !== null ? ` · ${hhmm(resumen.inicio)}–${hhmm(resumen.fin)}` : ""}
                {resumen.minutosCoche > 0 ? ` · ${formatearKm(resumen.km)} y ${resumen.minutosCoche} min en coche` : ""}
                {resumen.ocaso !== null ? ` · ocaso ${hhmm(resumen.ocaso)}` : ""}
              </p>
              {!ocultarInterno && resumen.baseNombre && (
                <p className="hr-datos">
                  Base de producción: {resumen.baseNombre}
                  {resumen.salidaBase !== null ? ` · salida ${hhmm(resumen.salidaBase)}` : ""}
                  {resumen.regresoBase !== null ? ` · regreso ${hhmm(resumen.regresoBase)}` : ""}
                </p>
              )}
              {enlaces.map((enlace, i) => (
                <p className="hr-enlace" key={enlace}>
                  <a href={enlace}>{enlaces.length > 1 ? `Abrir en Google Maps, tramo ${i + 1} de ${enlaces.length}` : "Abrir la ruta en Google Maps"} ↗</a>
                </p>
              ))}
            </header>

            {paradas.map((p, i) => (
              <div className="hr-bloque" key={p.parada.id}>
                {p.traslado && (
                  <p className="hr-traslado">
                    ↓ {p.traslado.minutos} min en coche · {formatearKm(p.traslado.km)}
                  </p>
                )}
                <article className="hr-parada">
                  <div className="hr-hora">
                    <strong>{hhmm(p.llegada)}</strong>
                    <span>hasta {hhmm(p.fin)}</span>
                    <span>{p.parada.duracionMin} min</span>
                  </div>
                  <div>
                    <h2>
                      <em>{String(i + 1).padStart(2, "0")}</em> {p.loc?.nombre ?? "Localización no disponible en este dispositivo"}
                    </h2>
                    {p.loc && (
                      <>
                        <p>{direccionDe(p.loc)}</p>
                        {tieneCoordenadas(p.loc) && (
                          <p className="hr-suave">
                            <a href={urlGoogleMaps(p.loc)}>
                              {p.loc.latitud.toFixed(5)}, {p.loc.longitud.toFixed(5)} ↗
                            </a>
                          </p>
                        )}
                        {!ocultarInterno && (
                          <>
                            <p>
                              <b>Contacto:</b> {[p.loc.contacto, p.loc.telefono, p.loc.email].filter(Boolean).join(" · ") || "Sin registrar"}
                            </p>
                            <p>
                              <b>Permiso:</b> {lineaPermiso(p.loc)}
                            </p>
                            {p.loc.operativa && (
                              <p>
                                <b>Operativa:</b> {textoOperativo(p.loc, jornada.fecha)}
                              </p>
                            )}
                            {p.parada.convocatoria && (
                              <p>
                                <b>Convocatoria:</b> {p.parada.convocatoria}
                              </p>
                            )}
                            {p.parada.cargaDescarga && (
                              <p>
                                <b>Carga / descarga:</b> {p.parada.cargaDescarga}
                              </p>
                            )}
                            {p.parada.baseProd && (
                              <p>
                                <b>Base de producción:</b> {p.parada.baseProd}
                              </p>
                            )}
                            {p.parada.acceso && (
                              <p>
                                <b>Acceso y estacionamiento:</b> {p.parada.acceso}
                              </p>
                            )}
                            {p.loc?.operativa?.croquis && (
                              <p data-croquis-jornada="">
                                <b>Croquis logístico:</b> {p.loc.operativa.croquis.frase}
                              </p>
                            )}
                            {p.loc?.operativa?.cover && (
                              <p data-cover-jornada-impresa="">
                                <b>Plan B / Cover Set:</b> {textoCover(p.loc.operativa.cover)}
                              </p>
                            )}
                            {p.loc?.operativa?.secuencias && (
                              <p data-secuencias-jornada-impresa="">
                                <b>Secuencias:</b> {p.loc.operativa.secuencias.frase}
                              </p>
                            )}
                          </>
                        )}
                      </>
                    )}
                    {p.avisos.map((aviso) => (
                      <p className={`hr-aviso hr-aviso-${aviso.tono}`} key={aviso.texto}>
                        {aviso.texto}
                      </p>
                    ))}
                    {!ocultarInterno && p.parada.nota.trim() && <p className="hr-nota">{p.parada.nota.trim()}</p>}
                  </div>
                </article>
              </div>
            ))}
            {paradas.length === 0 && <p>Sin paradas.</p>}
            <p className="hr-pie">Tiempos de traslado estimados a partir de las coordenadas (sin tráfico en tiempo real). Zonas según geometrías aproximadas: confirmar con la información oficial.{ocultarInterno ? "" : " Documento interno de producción."}</p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function FormularioJornada({ onCrear, onCancelar }: { onCrear: (titulo: string, fecha: string) => void; onCancelar: (() => void) | null }) {
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(() => fechaIsoMadrid());
  const crear = (evento: FormEvent) => {
    evento.preventDefault();
    if (fecha) onCrear(titulo, fecha);
  };
  return (
    <form aria-label="Nueva jornada" className="flex flex-wrap items-end gap-3 rounded-md border border-dashed border-[#D6D3D1] bg-white p-3.5" onSubmit={crear}>
      <label className={`${etiquetaMono} flex flex-col gap-1`}>
        Fecha
        <input className={campo} onChange={(event) => setFecha(event.target.value)} required type="date" value={fecha} />
      </label>
      <label className={`${etiquetaMono} flex min-w-[14rem] flex-1 flex-col gap-1`}>
        Título
        <input className={campo} maxLength={80} onChange={(event) => setTitulo(event.target.value)} placeholder="Scouting Centro – Retiro" value={titulo} />
      </label>
      <button className="flex h-9 items-center gap-1.5 rounded-[2px] bg-[#14362B] px-4 font-mono text-[11px] uppercase tracking-wider text-white hover:bg-[#0E271F]" type="submit">
        <Plus size={13} /> Crear jornada
      </button>
      {onCancelar && (
        <button className={`${botonSecundario} min-h-9`} onClick={onCancelar} type="button">
          Cancelar
        </button>
      )}
    </form>
  );
}

/** Planificador de ruta de scouting por jornadas: paradas en orden, horarios, traslados, Google Maps y hoja impresa. */
export default function PlanJornada({
  proyecto,
  catalogo,
  idsProyecto,
  idsSeleccion,
  plan,
  editable,
  ocultarInterno,
  sincronizacion,
  onCambiar,
  onReintentar,
  onAbrirFicha,
  onVerEnMapa,
  jornadaInicialId = null,
  bajarAParadas = false,
  onBajado,
}: {
  /** Al abrir, baja hasta la primera parada (botón «Hoy» del móvil). Se pide una vez: `onBajado` avisa de que ya está. */
  bajarAParadas?: boolean;
  onBajado?: () => void;
  /** Jornada que se abre primero (por ejemplo, la que acaba de recibir una localización). */
  jornadaInicialId?: string | null;
  proyecto: string;
  catalogo: readonly LocalizacionJornada[];
  idsProyecto: readonly string[];
  idsSeleccion: readonly string[];
  plan: PlanProyecto;
  editable: boolean;
  /** Sin contactos, permisos ni notas operativas. */
  ocultarInterno: boolean;
  /** "local": sin Supabase o sin permiso de envío; "error": el último envío falló. */
  sincronizacion: "activa" | "local" | "error";
  onCambiar: (plan: PlanProyecto) => void;
  onReintentar: () => void;
  onAbrirFicha: (id: string) => void;
  /** Lleva la ruta de esta jornada al Mapa Pro. */
  onVerEnMapa?: (jornadaId: string) => void;
}) {
  const { avisar } = useToast();
  const [elegida, setElegida] = useState<string | null>(jornadaInicialId);
  const [creando, setCreando] = useState(false);
  const [arrastrada, setArrastrada] = useState<number | null>(null);
  const [destino, setDestino] = useState<number | null>(null);

  // Sin elegir ninguna: la próxima por fecha y, si todas pasaron, la última.
  const hoy = fechaIsoMadrid();
  const jornada = plan.jornadas.find((j) => j.id === elegida) ?? plan.jornadas.find((j) => j.fecha >= hoy) ?? plan.jornadas[plan.jornadas.length - 1] ?? null;

  const paradas = jornada ? calcularRuta(jornada, catalogo) : [];
  const listaParadas = useRef<HTMLOListElement>(null);
  const hayParadas = paradas.length > 0;
  useEffect(() => {
    if (!bajarAParadas) return;
    // Un cuadro después: para entonces la pantalla ya tiene su altura definitiva.
    const cuadro = requestAnimationFrame(() => {
      if (hayParadas) listaParadas.current?.scrollIntoView({ block: "start" });
      onBajado?.();
    });
    return () => cancelAnimationFrame(cuadro);
  }, [bajarAParadas, hayParadas, onBajado]);
  const puntos = paradas.map((p) => p.loc).filter(tieneCoordenadas);
  const tramos = tramosRuta(puntos, PUNTOS_POR_ENLACE).map(urlRutaGoogle);
  const tramosMovil = puntos.length > PUNTOS_POR_ENLACE_MOVIL ? tramosRuta(puntos, PUNTOS_POR_ENLACE_MOVIL).map(urlRutaGoogle) : [];
  // La base de producción de la jornada es un dato interno: sin ella no hay tramos de salida ni de regreso.
  const baseLoc = !ocultarInterno && jornada?.baseId ? (catalogo.find((l) => l.id === jornada.baseId) ?? null) : null;
  const ruta = resumenRutaJornada(paradas, baseLoc);
  const alertas = resumenAlertas(paradas);
  const resumen: Resumen = {
    km: ruta.km,
    minutosCoche: ruta.minutosCoche,
    inicio: paradas[0]?.llegada ?? null,
    fin: paradas.length > 0 ? paradas[paradas.length - 1].fin : null,
    ocaso: jornada && puntos[0] ? ocasoEn(puntos[0].latitud, puntos[0].longitud, jornada.fecha) : null,
    baseNombre: baseLoc?.nombre ?? null,
    salidaBase: ruta.salidaBase,
    regresoBase: ruta.regresoBase,
  };
  const basesDisponibles = catalogo.filter((l) => l.operativa?.baseProd || l.id === jornada?.baseId).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const enJornada = new Set(jornada?.paradas.map((p) => p.id));
  const disponibles = catalogo.filter((l) => idsProyecto.includes(l.id) && !enJornada.has(l.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const marcadas = idsSeleccion.filter((id) => !enJornada.has(id) && catalogo.some((l) => l.id === id));
  const llena = (jornada?.paradas.length ?? 0) >= MAX_PARADAS;

  const cambiar = (nueva: Jornada) => onCambiar(guardarJornada(plan, nueva));

  const crear = (titulo: string, fecha: string) => {
    const nueva = nuevaJornada(titulo, fecha);
    onCambiar(guardarJornada(plan, nueva));
    setElegida(nueva.id);
    setCreando(false);
  };

  const borrar = () => {
    if (!jornada || !window.confirm(`¿Eliminar la jornada «${jornada.titulo}»? Se quitará también en los demás dispositivos.`)) return;
    onCambiar(eliminarJornada(plan, jornada.id));
    setElegida(null);
  };

  const copiar = async () => {
    if (!jornada) return;
    try {
      await navigator.clipboard.writeText(textoJornada(proyecto, jornada, paradas, { interno: !ocultarInterno }));
      avisar("Hoja de ruta copiada: pégala en WhatsApp o en el correo al equipo.", "exito");
    } catch {
      avisar("No se pudo copiar. Revisa los permisos del portapapeles.", "error");
    }
  };

  const sobre = (evento: DragEvent, indice: number) => {
    if (!editable || !evento.dataTransfer.types.includes(MIME)) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = "move";
    setDestino(indice);
  };

  return (
    <div className="margen-barra-flotante mx-auto w-full max-w-4xl px-4 pt-6 sm:px-8">
      <div className="border-b border-[#D6D3D1]/70 pb-5">
        <p className={etiquetaMono}>Planificador de ruta · Scouting</p>
        <h2 className="mt-1 font-serif text-4xl font-normal leading-tight tracking-tight text-[#111111]">Hoja de jornada</h2>
        <p className={`${etiquetaMono} mt-1 truncate`}>{proyecto}</p>
        <p className="mt-1 text-[11px] text-[#6B6962]" role="status">
          {sincronizacion === "activa" && "Se sincroniza con Supabase: podrás abrirla desde el móvil."}
          {sincronizacion === "local" && "Solo en este dispositivo: no se envía a Supabase."}
          {sincronizacion === "error" && (
            <>
              No se pudo sincronizar. De momento queda en este dispositivo.{" "}
              <button className="font-semibold text-[#14362B] underline" onClick={onReintentar} type="button">
                Reintentar
              </button>
            </>
          )}
        </p>
      </div>

      {/* Jornadas del proyecto */}
      {plan.jornadas.length > 0 && !creando && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className={`${etiquetaMono} flex min-w-0 flex-1 flex-col gap-1`}>
            Jornada
            <select aria-label="Jornada" className={campo} onChange={(event) => setElegida(event.target.value)} value={jornada?.id ?? ""}>
              {plan.jornadas.map((j) => (
                <option key={j.id} value={j.id}>
                  {fechaCorta(j.fecha)} — {j.titulo} ({j.paradas.length})
                </option>
              ))}
            </select>
          </label>
          {editable && (
            <button className={`${botonSecundario} min-h-9`} onClick={() => setCreando(true)} type="button">
              <Plus size={13} /> Nueva jornada
            </button>
          )}
        </div>
      )}
      {editable && (creando || plan.jornadas.length === 0) && (
        <div className="mt-4">
          <FormularioJornada onCancelar={plan.jornadas.length > 0 ? () => setCreando(false) : null} onCrear={crear} />
        </div>
      )}
      {plan.jornadas.length === 0 && !editable && <p className="mt-6 text-sm text-[#6B6962]">Este proyecto todavía no tiene jornadas.</p>}

      {jornada && !creando && (
        <>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className={`${etiquetaMono} flex min-w-[14rem] flex-1 flex-col gap-1`}>
              Título
              <input className={campo} disabled={!editable} maxLength={80} onChange={(event) => cambiar({ ...jornada, titulo: event.target.value })} value={jornada.titulo} />
            </label>
            <label className={`${etiquetaMono} flex flex-col gap-1`}>
              Fecha
              <input className={campo} disabled={!editable} onChange={(event) => event.target.value && cambiar({ ...jornada, fecha: event.target.value })} type="date" value={jornada.fecha} />
            </label>
            <label className={`${etiquetaMono} flex flex-col gap-1`}>
              Salida
              <input className={campo} disabled={!editable} onChange={(event) => event.target.value && cambiar({ ...jornada, horaInicio: event.target.value })} type="time" value={jornada.horaInicio} />
            </label>
            {!ocultarInterno && (editable || baseLoc) && (
              <label className={`${etiquetaMono} flex min-w-[12rem] flex-col gap-1`} data-base-jornada>
                Base de producción
                <select
                  aria-label="Base de producción de la jornada"
                  className={campo}
                  disabled={!editable}
                  onChange={(event) => cambiar({ ...jornada, baseId: event.target.value || null })}
                  value={jornada.baseId ?? ""}
                >
                  <option value="">{basesDisponibles.length === 0 ? "Sin bases en el catálogo" : "Sin base"}</option>
                  {basesDisponibles.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {editable && (
              <button aria-label="Eliminar jornada" className={`${botonIcono} size-9`} onClick={borrar} title="Eliminar jornada" type="button">
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <p className={`${etiquetaMono} mt-4`} data-resumen>
            {paradas.length} {paradas.length === 1 ? "parada" : "paradas"}
            {resumen.inicio !== null && resumen.fin !== null ? ` · ${hhmm(resumen.inicio)}–${hhmm(resumen.fin)}` : ""}
            {resumen.minutosCoche > 0 ? ` · ${formatearKm(resumen.km)} · ${resumen.minutosCoche} min en coche` : ""}
            {resumen.ocaso !== null ? ` · ocaso ${hhmm(resumen.ocaso)}` : ""}
          </p>
          {resumen.baseNombre && (
            <p className={`${etiquetaMono} mt-1 flex flex-wrap items-center gap-x-2`} data-base-resumen>
              <Building2 aria-hidden="true" size={12} /> {resumen.baseNombre}
              {ruta.salida ? ` · salida ${hhmm(resumen.salidaBase ?? 0)} (${formatearKm(ruta.salida.km)} · ${ruta.salida.minutos} min)` : " · sin coordenadas para medir la salida"}
              {ruta.regreso ? ` · regreso ${hhmm(resumen.regresoBase ?? 0)} (${formatearKm(ruta.regreso.km)} · ${ruta.regreso.minutos} min)` : ""}
            </p>
          )}

          {/* Alertas logísticas del día de un vistazo */}
          {paradas.length > 0 && (() => {
            const chips: Array<{ id: string; nivel: keyof typeof CLASE_ALERTA; texto: string }> = [];
            const en = (n: number) => `${n} ${n === 1 ? "parada" : "paradas"}`;
            if (alertas.alertas.zbedep > 0) chips.push({ id: "zbedep", nivel: "alerta", texto: `ZBEDEP · ${en(alertas.alertas.zbedep)}` });
            if (alertas.alertas.galibo > 0) chips.push({ id: "galibo", nivel: "alerta", texto: `Gálibo < 4 m · ${en(alertas.alertas.galibo)}` });
            if (alertas.avisos.galibo > 0) chips.push({ id: "galibo-aviso", nivel: "aviso", texto: `Gálibo sin medir · ${en(alertas.avisos.galibo)}` });
            if (alertas.avisos.potencia > 0) chips.push({ id: "potencia", nivel: "aviso", texto: `kW sin confirmar · ${en(alertas.avisos.potencia)}` });
            if (alertas.alertas.permiso > 0) chips.push({ id: "permiso-alerta", nivel: "alerta", texto: `Permiso urgente o vencido · ${en(alertas.alertas.permiso)}` });
            if (alertas.avisos.permiso > 0) chips.push({ id: "permiso-aviso", nivel: "aviso", texto: `Permiso pendiente · ${en(alertas.avisos.permiso)}` });
            if (chips.length === 0) chips.push({ id: "limpio", nivel: "ok", texto: "Sin alertas logísticas" });
            return (
              <ul aria-label="Alertas logísticas de la jornada" className="mt-3 flex flex-wrap gap-1.5" data-resumen-alertas role="status">
                {chips.map((chip) => (
                  <li className={`flex h-6 items-center gap-1 rounded-sm px-2 font-mono text-[10px] font-semibold uppercase tracking-wider ${CLASE_ALERTA[chip.nivel]}`} data-nivel={chip.nivel} key={chip.id}>
                    {chip.nivel !== "ok" && <TriangleAlert aria-hidden="true" size={11} />} {chip.texto}
                  </li>
                ))}
              </ul>
            );
          })()}

          <EsquemaRuta base={baseLoc} km={ruta.km} minutos={ruta.minutosCoche} paradas={paradas} />

          {/* Tramos y márgenes entre sets: tiempos operativos internos, nunca para invitados ni en vista de cliente. */}
          {!ocultarInterno && <TramosJornada paradas={paradas} />}

          {!ocultarInterno && (() => {
            const niveles = paradas.flatMap((p) => {
              const resultado = preparacionDe(p.loc, jornada.fecha);
              return resultado ? [resultado.nivel] : [];
            });
            if (niveles.length === 0) return null;
            const cuenta = resumenNiveles(niveles);
            return (
              <p aria-label="Preparación de la jornada" className="prep-resumen" role="status">
                {(["lista", "casi", "pendiente", "bloqueada"] as const)
                  .filter((nivel) => cuenta[nivel] > 0)
                  .map((nivel) => (
                    <span data-nivel={nivel} key={nivel}>
                      {cuenta[nivel]} {ETIQUETA_NIVEL[nivel].toLowerCase()}
                    </span>
                  ))}
              </p>
            );
          })()}

          {!ocultarInterno && (() => {
            const { paradas: porAtender, vencidos, denegados } = permisosPorAtender(paradas);
            if (porAtender.length === 0) return null;
            const conAviso = porAtender.map(({ loc }) => ({ nombre: loc.nombre, municipio: loc.municipio, direccion: loc.direccion }));
            const grave = vencidos > 0 || denegados > 0;
            const detalle = [vencidos > 0 ? `${vencidos} fuera de plazo` : "", denegados > 0 ? `${denegados} ${denegados === 1 ? "denegado" : "denegados"}` : ""].filter(Boolean).join(", ");
            return (
              <div className="mt-3">
              <p className={`flex items-start gap-1.5 border-l-4 px-3 py-2 text-xs font-semibold ${grave ? "border-[#9a4338] bg-[#f1e3e0] text-[#9a4338]" : "border-[#b68a3a] bg-[#fbf0d2] text-[#8a6410]"}`} data-aviso-permisos-jornada={vencidos > 0 ? "vencido" : denegados > 0 ? "denegado" : "pendiente"} role="status">
                <TriangleAlert aria-hidden="true" className="mt-px shrink-0" size={14} />
                <span>
                  {conAviso.length} {conAviso.length === 1 ? "parada con permiso por atender" : "paradas con permiso por atender"}{detalle ? ` (${detalle})` : ""}: {conAviso.map((c) => c.nombre).join(", ")}
                </span>
              </p>
              <div className="locamad-no-print mt-1.5 flex flex-wrap gap-1.5" data-tramitar-jornada="">
                {conAviso.map((c) => (
                  <BotonTramitarPermiso compacto contexto={{ municipio: c.municipio, direccion: c.direccion, fechaRodaje: jornada.fecha }} key={c.nombre} />
                ))}
              </div>
              </div>
            );
          })()}

          {/* Salida a calle */}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {tramos.length > 0 ? (
              tramos.map((enlace, i) => (
                <a
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[2px] bg-[#14362B] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#0E271F]"
                  data-ruta="completa"
                  href={enlace}
                  key={enlace}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Navigation size={16} /> {tramos.length > 1 ? `Abrir ruta en Google Maps · tramo ${i + 1} de ${tramos.length}` : "Abrir ruta completa en Google Maps"}
                </a>
              ))
            ) : (
              <p className="text-xs text-[#6B6962]">Añade paradas con coordenadas para abrir la ruta en Google Maps.</p>
            )}
            {onVerEnMapa && (
              <button className={botonSecundario} data-ver-en-mapa disabled={puntos.length < 2} onClick={() => onVerEnMapa(jornada.id)} title="Abre el Mapa Pro con la ruta de esta jornada" type="button">
                <MapIcon size={13} /> Ver en el mapa
              </button>
            )}
            <button className={botonSecundario} disabled={paradas.length === 0} onClick={() => window.print()} type="button">
              <Printer size={13} /> Imprimir / PDF Hoja de Ruta
            </button>
            {/* Call sheet con contactos, hospital y logística: solo equipo interno (nunca en vista de cliente ni para invitados). */}
            {!ocultarInterno && (
              <span className="locamad-no-print inline-flex" data-orden-rodaje-acceso="">
                <OrdenRodajeJornada
                  base={baseLoc}
                  deshabilitado={paradas.length === 0}
                  editable={editable}
                  jornada={jornada}
                  jornadas={plan.jornadas}
                  onCambiar={(orden) => cambiar({ ...jornada, orden })}
                  paradas={paradas}
                  proyecto={proyecto}
                />
              </span>
            )}
            <button className={botonSecundario} disabled={paradas.length === 0} onClick={() => void copiar()} type="button">
              <Copy size={13} /> Copiar
            </button>
          </div>
          {tramosMovil.length > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B6962]">
              Si el móvil abre Maps en el navegador, solo admite 3 paradas intermedias. Por tramos:
              {tramosMovil.map((enlace, i) => (
                <a className="font-semibold text-[#14362B] underline" data-ruta="movil" href={enlace} key={enlace} rel="noreferrer" target="_blank">
                  Tramo {i + 1}
                </a>
              ))}
            </p>
          )}

          {/* Paradas en orden */}
          <ol aria-label="Paradas de la jornada" className="mt-6" data-paradas-jornada="" ref={listaParadas}>
            {paradas.map((p, indice) => {
              const nombre = p.loc?.nombre ?? "Localización no disponible";
              const llamada = p.loc ? enlaceLlamada(p.loc.telefono) : null;
              const whatsapp = p.loc ? enlaceWhatsApp(p.loc.telefono, mensajeContacto(p.loc.contacto, p.loc.nombre, p.loc.direccion)) : null;
              const desdeNombre = p.desdeId ? paradas.find((otra) => otra.parada.id === p.desdeId)?.loc?.nombre : undefined;
              const preparacion = preparacionDe(p.loc, jornada.fecha);
              return (
                <li
                  className={`${arrastrada === indice ? "opacity-50" : ""} ${destino === indice && arrastrada !== indice ? "parada-destino" : ""}`}
                  data-parada={p.parada.id}
                  key={p.parada.id}
                  onDragOver={(event) => sobre(event, indice)}
                  onDrop={(event) => {
                    event.preventDefault();
                    const origen = Number(event.dataTransfer.getData(MIME));
                    setArrastrada(null);
                    setDestino(null);
                    if (Number.isInteger(origen)) cambiar(moverParada(jornada, origen, indice));
                  }}
                >
                  {p.traslado && (
                    <p className="flex items-center gap-1.5 py-2 pl-12 font-mono text-[11px] uppercase tracking-wider text-stone-500" data-traslado>
                      <CornerDownRight size={12} /> {p.traslado.minutos} min en coche · {formatearKm(p.traslado.km)}
                      {desdeNombre ? <span className="normal-case tracking-normal"> · desde «{desdeNombre}»</span> : null}
                    </p>
                  )}
                  <article className="border-b border-[#D6D3D1]/70 py-4">
                    <div className="flex gap-3 sm:gap-4">
                      <div className="flex w-8 shrink-0 flex-col items-center gap-2">
                        <span className="font-serif text-3xl font-light leading-none text-stone-500">{String(indice + 1).padStart(2, "0")}</span>
                        {editable && (
                          <span
                            aria-hidden="true"
                            className="hidden cursor-grab text-stone-400 md:block"
                            draggable
                            onDragEnd={() => {
                              setArrastrada(null);
                              setDestino(null);
                            }}
                            onDragStart={(event) => {
                              event.dataTransfer.setData(MIME, String(indice));
                              event.dataTransfer.effectAllowed = "move";
                              const fila = event.currentTarget.closest("li");
                              if (fila) event.dataTransfer.setDragImage(fila, 20, 20);
                              setArrastrada(indice);
                            }}
                            title="Arrastrar para reordenar"
                          >
                            <GripVertical size={16} />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            {p.loc ? (
                              <button
                                className="text-left font-serif text-xl leading-tight tracking-tight text-[#111111] underline decoration-stone-300 underline-offset-4 hover:decoration-[#111111]"
                                onClick={() => onAbrirFicha(p.parada.id)}
                                type="button"
                              >
                                {nombre}
                              </button>
                            ) : (
                              <p className="font-serif text-xl leading-tight text-stone-500">{nombre}</p>
                            )}
                            {p.loc && <p className="mt-1 text-xs text-[#6B6962]">{direccionDe(p.loc)}</p>}
                            {p.loc?.operativa && (
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <InsigniaEstado estado={p.loc.operativa.estado} />
                                {preparacion && <IndicadorPreparacion resultado={preparacion} />}
                              </div>
                            )}
                            {p.loc?.operativa && <DatosOperativos fechaJornada={jornada.fecha} loc={p.loc} />}
                            {!ocultarInterno && p.loc?.operativa?.secuencias && (
                              <div className="mt-2 border border-[#e5e8e1] bg-[#FBFAF7] p-2.5 text-xs text-[#31382f]" data-secuencias-jornada="">
                                <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-stone-500">
                                  <Clapperboard aria-hidden="true" size={12} /> Secuencias · {p.loc.operativa.secuencias.frase}
                                </p>
                                <ul className="mt-1 list-disc pl-4">
                                  {p.loc.operativa.secuencias.lineas.map((linea, posicion) => (
                                    <li key={posicion}>{linea}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {!ocultarInterno && p.loc?.operativa?.cover && <CoverSetParada cover={p.loc.operativa.cover} />}
                            {!ocultarInterno && p.loc?.operativa && (
                              <div className="locamad-no-print mt-2">
                                <PaseOperativo clase="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#14362B]/20 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]" compacto datos={datosPaseDe(p, jornada, proyecto)} onCopiado={(mensaje) => avisar(mensaje, "exito")} />
                              </div>
                            )}
                          </div>
                          {editable && (
                            <div className="flex shrink-0 gap-1">
                              <button aria-label={`Subir ${nombre}`} className={botonIcono} disabled={indice === 0} onClick={() => cambiar(moverParada(jornada, indice, indice - 1))} type="button">
                                <ArrowUp size={14} />
                              </button>
                              <button aria-label={`Bajar ${nombre}`} className={botonIcono} disabled={indice === paradas.length - 1} onClick={() => cambiar(moverParada(jornada, indice, indice + 1))} type="button">
                                <ArrowDown size={14} />
                              </button>
                              <button aria-label={`Quitar ${nombre} de la jornada`} className={botonIcono} onClick={() => cambiar(quitarParada(jornada, p.parada.id))} type="button">
                                <X size={14} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <label className={`${etiquetaMono} flex flex-col gap-1`}>
                            Llegada {p.parada.llegada ? "(fijada)" : "(calculada)"}
                            <span className="flex gap-1">
                              <input
                                aria-label={`Hora de llegada a ${nombre}`}
                                className={campo}
                                disabled={!editable}
                                onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { llegada: event.target.value || null }))}
                                type="time"
                                value={p.parada.llegada ?? hhmm(p.llegada)}
                              />
                              {editable && p.parada.llegada && (
                                <button aria-label={`Volver a calcular la llegada a ${nombre}`} className={`${botonIcono} size-9`} onClick={() => cambiar(cambiarParada(jornada, p.parada.id, { llegada: null }))} title="Volver a la hora calculada" type="button">
                                  <RotateCcw size={13} />
                                </button>
                              )}
                            </span>
                          </label>
                          <label className={`${etiquetaMono} flex flex-col gap-1`}>
                            Duración (min)
                            <input
                              aria-label={`Minutos en ${nombre}`}
                              className={`${campo} w-24`}
                              defaultValue={p.parada.duracionMin}
                              disabled={!editable}
                              key={p.parada.duracionMin}
                              max={480}
                              min={5}
                              // Se aplica al salir del campo para no corregir la cifra a medio escribir.
                              onBlur={(event) => {
                                const minutos = Math.min(480, Math.max(5, Math.round(Number(event.target.value)) || p.parada.duracionMin));
                                event.target.value = String(minutos);
                                if (minutos !== p.parada.duracionMin) cambiar(cambiarParada(jornada, p.parada.id, { duracionMin: minutos }));
                              }}
                              onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
                              step={5}
                              type="number"
                            />
                          </label>
                          <p className="pb-2 font-mono text-[12px] uppercase tracking-wider text-[#111111]" data-horario>
                            {hhmm(p.llegada)} – {hhmm(p.fin)}
                          </p>
                        </div>

                        {p.avisos.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {p.avisos.map((aviso) => (
                              <li className={`flex items-start gap-1.5 text-[12px] leading-5 ${aviso.tono === "alerta" ? "font-semibold text-[#A24E32]" : "text-[#8A5A1E]"}`} key={aviso.texto}>
                                <TriangleAlert className="mt-1 shrink-0" size={12} />
                                {aviso.texto}
                              </li>
                            ))}
                          </ul>
                        )}

                        {p.loc && !ocultarInterno && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#2B2F2A]" data-contacto>
                            <InsigniaPermiso compacta estado={p.loc.permisoEstado} />
                            <InsigniaTramite compacta permisoEstado={p.loc.permisoEstado} tramite={p.loc.operativa?.tramite} />
                            <span>{[p.loc.contacto, p.loc.telefono].filter(Boolean).join(" · ") || "Sin contacto registrado"}</span>
                            {llamada && (
                              <a className="font-semibold text-[#14362B] underline" href={llamada}>
                                Llamar
                              </a>
                            )}
                            {whatsapp && (
                              <a className="font-semibold text-[#14362B] underline" href={whatsapp} rel="noreferrer" target="_blank">
                                WhatsApp
                              </a>
                            )}
                          </div>
                        )}

                        {!ocultarInterno && (editable || hayDatosDeSet(p.parada) || Boolean(p.loc?.operativa?.croquis)) && (
                          <details className="mt-3 rounded-md border border-[#D6D3D1]/70 bg-white" data-datos-set>
                            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[#111111]">
                              Datos operativos de set
                              <span className="ml-auto flex flex-wrap gap-1 normal-case tracking-normal text-[#4A4842]">
                                {p.parada.convocatoria && <span>Convoc. {p.parada.convocatoria}</span>}
                                {p.parada.cargaDescarga && <span>· Carga</span>}
                                {p.parada.acceso && <span>· Acceso</span>}
                              </span>
                            </summary>
                            <div className="grid gap-3 border-t border-[#D6D3D1]/50 p-3 sm:grid-cols-2">
                              {p.loc?.operativa?.croquis && (
                                <div className="sm:col-span-2 border border-[#e5e8e1] bg-[#FBFAF7] p-2.5 text-xs normal-case tracking-normal text-[#31382f]" data-croquis-jornada-detalle="">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">Croquis logístico · {p.loc.operativa.croquis.frase}</p>
                                  <ul className="mt-1 list-disc pl-4">
                                    {p.loc.operativa.croquis.lineas.map((linea, indice) => (
                                      <li key={indice}>{linea}</li>
                                    ))}
                                  </ul>
                                  <p className="mt-1 text-[11px] text-[#5D645B]">Se edita en la ficha, bloque Logística.</p>
                                </div>
                              )}
                              <label className={`${etiquetaMono} flex flex-col gap-1`}>
                                Convocatoria (hora prevista)
                                <input
                                  aria-label={`Hora de convocatoria en ${nombre}`}
                                  className={campo}
                                  disabled={!editable}
                                  onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { convocatoria: event.target.value || null }))}
                                  type="time"
                                  value={p.parada.convocatoria ?? ""}
                                />
                              </label>
                              <label className={`${etiquetaMono} flex flex-col gap-1`}>
                                Punto de carga / descarga
                                <input
                                  aria-label={`Punto de carga y descarga de ${nombre}`}
                                  className={campo}
                                  disabled={!editable}
                                  maxLength={MAX_DATO_OPERATIVO}
                                  onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { cargaDescarga: event.target.value }))}
                                  placeholder="Puerta de servicio, calle lateral…"
                                  value={p.parada.cargaDescarga}
                                />
                              </label>
                              <label className={`${etiquetaMono} flex flex-col gap-1 sm:col-span-2`}>
                                Base de producción en este set
                                <input
                                  aria-label={`Base de producción en ${nombre}`}
                                  className={campo}
                                  disabled={!editable}
                                  maxLength={MAX_DATO_OPERATIVO}
                                  onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { baseProd: event.target.value }))}
                                  placeholder="Dónde se monta la base, comedor y camerinos"
                                  value={p.parada.baseProd}
                                />
                              </label>
                              <label className={`${etiquetaMono} flex flex-col gap-1 sm:col-span-2`}>
                                Acceso y estacionamiento de vehículos técnicos
                                <textarea
                                  aria-label={`Acceso y estacionamiento de vehículos técnicos en ${nombre}`}
                                  className="min-h-16 rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] disabled:opacity-60"
                                  disabled={!editable}
                                  maxLength={MAX_ACCESO}
                                  onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { acceso: event.target.value }))}
                                  placeholder="Altura de acceso, giro de camiones, dónde aparcar, llaves y a quién avisar…"
                                  value={p.parada.acceso}
                                />
                              </label>
                            </div>
                          </details>
                        )}

                        {editable ? (
                          <input
                            aria-label={`Nota operativa de ${nombre}`}
                            className={`${campo} mt-3 w-full`}
                            maxLength={500}
                            onChange={(event) => cambiar(cambiarParada(jornada, p.parada.id, { nota: event.target.value }))}
                            placeholder="Nota operativa: acceso de furgonetas, llaves, a quién preguntar…"
                            value={p.parada.nota}
                          />
                        ) : (
                          !ocultarInterno && p.parada.nota.trim() && <p className="mt-2 font-serif text-[14px] italic text-stone-600">«{p.parada.nota.trim()}»</p>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
          {paradas.length === 0 && <p className="py-6 text-center text-sm text-[#6B6962]">Sin paradas todavía.</p>}

          {editable && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <select
                aria-label="Añadir parada"
                className={`${campo} min-w-0 max-w-full flex-1 sm:max-w-sm`}
                disabled={llena || disponibles.length === 0}
                onChange={(event) => event.target.value && cambiar(anadirParadas(jornada, [event.target.value]))}
                value=""
              >
                <option value="">{llena ? `Máximo ${MAX_PARADAS} paradas` : disponibles.length === 0 ? "No quedan localizaciones del proyecto" : "Añadir parada del proyecto…"}</option>
                {disponibles.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.nombre} · {loc.distrito || loc.municipio}
                  </option>
                ))}
              </select>
              {marcadas.length > 0 && !llena && (
                <button className={`${botonSecundario} min-h-9`} onClick={() => cambiar(anadirParadas(jornada, marcadas))} type="button">
                  <Plus size={13} /> Añadir marcadas ({marcadas.length})
                </button>
              )}
            </div>
          )}
        </>
      )}

      {jornada &&
        typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="hoja-ruta-impresa">
            <HojaImpresa ocultarInterno={ocultarInterno} enlaces={tramos} jornada={jornada} paradas={paradas} proyecto={proyecto} resumen={resumen} />
          </div>,
          document.body,
        )}
    </div>
  );
}
