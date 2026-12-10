"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, ChevronLeft, ChevronRight, Download, FileText, Printer, TriangleAlert, X } from "lucide-react";
import { formatoEuros } from "@/lib/gestion-localizacion";
import { etiquetaEstadoFianza } from "@/lib/cierre-localizacion";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import {
  CLASE_ESTADO_PLAZO,
  ETIQUETA_ESTADO_PLAZO,
  ETIQUETA_MOTIVO,
  PRIORIDAD_PLAZO,
  fechaMadridIso,
  type EstadoPlazo,
} from "@/lib/plazos-tramitacion";
import {
  ESTADOS_PRESUPUESTO,
  MAX_JORNADAS,
  calcularFila,
  resumenPresupuesto,
  type EntradaPresupuesto,
  type FilaPresupuesto,
} from "@/lib/presupuesto-proyecto";
import {
  ETIQUETA_TIPO_EVENTO,
  csvCuadroControl,
  desplazarMes,
  etiquetaEstadoLocalizacion,
  eventosCalendario,
  eventosPorDia,
  filaMando,
  mesInicialCalendario,
  resumenMando,
  semanasDelMes,
  type NivelFianza,
  type SeguimientoFianza,
  vencimientosCriticos,
  type EventoCalendario,
  type JornadaCalendario,
  type NivelEvento,
  type ResumenMando,
} from "@/lib/centro-mando";
import { CLASE_SEMAFORO_EXPEDIENTE, ETIQUETA_SEMAFORO, evaluarExpediente, hayExpediente } from "@/lib/expediente-plazos";
import { etiquetaEstadoTramite, leerTramite } from "@/lib/tramite-permiso";
import { useIdioma } from "./IdiomaContexto";

type Pestana = "mando" | "calendario" | "plazos" | "presupuesto";

const ETIQUETA_ESTADO: Record<string, string> = {
  PROPUESTA: "Propuesta",
  PENDIENTE: "En gestión",
  APROBADA: "Aprobada",
  CONTRATADA: "Contratada",
  DESCARTADA: "Descartada",
};

interface Props {
  proyectoId: string;
  nombreProyecto: string | null;
  entradas: EntradaPresupuesto[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  /** Presupuesto previsto del proyecto (€); se guarda con el resto de datos y entra en el backup. */
  objetivo: number | null;
  onCambiarObjetivo: (valor: number | null) => void;
  /** Hojas de jornada del proyecto activo (fecha, título y localizaciones) para el calendario. */
  jornadas?: readonly JornadaCalendario[];
  onCambiarGestion: (id: string, cambios: Partial<GestionLocalizacion>) => void;
  onNotificar: (mensaje: string) => void;
  onClose: () => void;
}

export default function PanelControlProyecto({ proyectoId, nombreProyecto, entradas, gestion, objetivo, onCambiarObjetivo, jornadas: jornadasProyecto = [], onCambiarGestion, onNotificar, onClose }: Props) {
  const { t, locale } = useIdioma();
  const [pestana, setPestana] = useState<Pestana>("mando");
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [incluirPropuestas, setIncluirPropuestas] = useState(false);
  const [hoy] = useState(() => fechaMadridIso());

  useEffect(() => {
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onClose]);

  const incluidas = useMemo(
    () => entradas.filter((e) => (ESTADOS_PRESUPUESTO as readonly string[]).includes(e.estado) || (incluirPropuestas && e.estado === "PROPUESTA")),
    [entradas, incluirPropuestas],
  );
  const filasBase = useMemo(() => incluidas.map((entrada) => calcularFila(entrada, gestion[entrada.id], hoy)), [incluidas, gestion, hoy]);
  const resumen = useMemo(() => resumenPresupuesto(filasBase, objetivo), [filasBase, objetivo]);
  const filasPlazo = useMemo(
    () => [...resumen.filas].sort((a, b) => PRIORIDAD_PLAZO[a.plazo.estado] - PRIORIDAD_PLAZO[b.plazo.estado] || (a.plazo.limite ?? "9").localeCompare(b.plazo.limite ?? "9")),
    [resumen.filas],
  );
  // Centro de Mando: estimado frente a comprometido y calendario unificado de jornadas y permisos.
  const mando = useMemo(() => resumenMando(filasBase.map((fila) => filaMando(fila, gestion[fila.entrada.id]?.costes, gestion[fila.entrada.id]?.cierre, hoy)), objetivo), [filasBase, gestion, objetivo, hoy]);
  const eventos = useMemo(() => {
    const tramites: Record<string, unknown> = {};
    for (const fila of filasBase) tramites[fila.entrada.id] = gestion[fila.entrada.id]?.tramite;
    return eventosCalendario(filasBase, jornadasProyecto, tramites, hoy);
  }, [filasBase, gestion, jornadasProyecto, hoy]);
  const [mes, setMes] = useState(() => mesInicialCalendario(eventos, hoy));
  // Expedientes que van justos o vencidos: se avisa en cualquier pestaña.
  const alertasExpediente = useMemo(() => {
    const semaforos = resumen.filas
      .filter((fila) => fila.plazo.dias > 0 || hayExpediente(gestion[fila.entrada.id]?.tramite))
      .map((fila) => evaluarExpediente(gestion[fila.entrada.id]?.tramite, gestion[fila.entrada.id]?.fechaRodaje, hoy, fila.plazo.dias).semaforo);
    return { rojo: semaforos.filter((s) => s === "rojo").length, ambar: semaforos.filter((s) => s === "ambar").length };
  }, [resumen.filas, gestion, hoy]);
  const conteo = (estado: EstadoPlazo) => resumen.filas.filter((f) => f.plazo.estado === estado).length;

  const formatoFecha = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), [locale]);
  const fecha = (iso: string | null) => (iso ? formatoFecha.format(new Date(`${iso}T12:00:00Z`)) : "—");
  const euros = (valor: number) => formatoEuros.format(valor);
  const proyectoTitulo = nombreProyecto ?? t("Todos los proyectos");

  const textoPlazo = (fila: FilaPresupuesto) => {
    const { estado, diasHabiles } = fila.plazo;
    if (estado === "enPlazo" || estado === "urgente") {
      if (diasHabiles === 0) return t("Hoy es el último día");
      return `${t("Quedan")} ${diasHabiles} ${diasHabiles === 1 ? t("día hábil") : t("días hábiles")}`;
    }
    if (estado === "fuera") return `${t("Vencido hace")} ${diasHabiles} ${diasHabiles === 1 ? t("día hábil") : t("días hábiles")}`;
    return "";
  };

  const guardarObjetivo = (valor: string) => {
    const numero = valor.trim() === "" ? null : Number(valor);
    onCambiarObjetivo(numero === null || !Number.isFinite(numero) || numero < 0 ? null : numero);
  };

  const jornadas = (valor: string): number | undefined => {
    if (valor.trim() === "") return undefined;
    const numero = Math.floor(Number(valor));
    return Number.isFinite(numero) ? Math.min(MAX_JORNADAS, Math.max(0, numero)) : undefined;
  };

  const nombreArchivo = (prefijo: string, extension: string) => {
    const nombre = proyectoTitulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
    return `${prefijo}-${nombre || "proyecto"}-${hoy}.${extension}`;
  };
  const descargar = (blob: Blob, archivo: string) => {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = archivo;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  // Cuadro de control económico en CSV limpio (UTF-8 con BOM, «;» y coma decimal): una fila por localización y una de totales.
  const exportarCsv = () => {
    if (mando.filas.length === 0) {
      onNotificar(t("No hay localizaciones para exportar."));
      return;
    }
    descargar(new Blob([csvCuadroControl(mando)], { type: "text/csv;charset=utf-8;" }), nombreArchivo("centro-de-mando", "csv"));
  };

  // PDF interno de producción (A4 apaisado), generado en el navegador.
  const exportarPdf = async () => {
    if (mando.filas.length === 0) {
      onNotificar(t("No hay localizaciones para exportar."));
      return;
    }
    setGenerandoPdf(true);
    try {
      const { generarCuadroControlPdf } = await import("./cuadroControlPdf");
      descargar(await generarCuadroControlPdf({ proyecto: proyectoTitulo, fecha: hoy, resumen: mando, eventos, euros }), nombreArchivo("centro-de-mando", "pdf"));
    } catch {
      onNotificar(t("No se pudo generar el PDF. Prueba con Imprimir."));
    } finally {
      setGenerandoPdf(false);
    }
  };

  const campo = "h-8 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2 text-xs text-[#111111] outline-none focus:border-[#14362B]";
  const cabeceraTabla = "px-2 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-[#7D5A30]";

  return (
    <>
      <div
        aria-label={t("Centro de Mando de Producción")}
        aria-modal="true"
        className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4 print:hidden"
        onClick={onClose}
        role="dialog"
      >
        <div className="flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Gestión de proyecto")} · {proyectoTitulo}</p>
              <h2 className="text-lg font-semibold tracking-tight text-[#14362B]">{t("Centro de Mando de Producción")}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1]" data-exportar-csv-mando="" onClick={exportarCsv} type="button">
                <Download size={14} /> {t("Exportar CSV")}
              </button>
              <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F] disabled:opacity-60" data-exportar-pdf-mando="" disabled={generandoPdf} onClick={() => void exportarPdf()} type="button">
                <FileText size={14} /> {generandoPdf ? t("Generando PDF…") : t("Exportar PDF")}
              </button>
              <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1]" onClick={() => window.print()} type="button">
                <Printer size={14} /> {t("Imprimir")}
              </button>
              <button aria-label={t("Cerrar panel")} className="grid size-9 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={onClose} type="button">
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-4 py-2.5 sm:px-6">
            <div className="flex rounded-full border border-[#D6D3D1]/70 bg-[#F4F1EA] p-0.5" role="tablist">
              {([["mando", "Estimado vs comprometido"], ["calendario", "Calendario"], ["plazos", "Plazos de tramitación"], ["presupuesto", "Presupuesto"]] as const).map(([id, etiqueta]) => (
                <button
                  aria-selected={pestana === id}
                  data-pestana-mando={id}
                  className={`h-8 rounded-full px-4 text-xs font-semibold transition-colors ${pestana === id ? "bg-white text-[#14362B] shadow-sm ring-1 ring-[#E7E5E0]" : "text-[#6B6962] hover:text-[#14362B]"}`}
                  key={id}
                  onClick={() => setPestana(id)}
                  role="tab"
                  type="button"
                >
                  {t(etiqueta)}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4A4842]">
              <input checked={incluirPropuestas} className="size-4 accent-[#14362B]" onChange={(evento) => setIncluirPropuestas(evento.target.checked)} type="checkbox" />
              {t("Incluir propuestas")}
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            {(alertasExpediente.rojo > 0 || alertasExpediente.ambar > 0) && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold" data-alertas-expediente="" role="status">
                <span className="text-[#14362B]">{t("Expedientes y permisos")}:</span>
                {alertasExpediente.rojo > 0 && <span className={`rounded-full px-3 py-1 ${CLASE_SEMAFORO_EXPEDIENTE.rojo}`}>{alertasExpediente.rojo} · {t("vencidos o en alerta")}</span>}
                {alertasExpediente.ambar > 0 && <span className={`rounded-full px-3 py-1 ${CLASE_SEMAFORO_EXPEDIENTE.ambar}`}>{alertasExpediente.ambar} · {t("con el plazo justo")}</span>}
                {pestana !== "plazos" && (
                  <button className="underline underline-offset-2" onClick={() => setPestana("plazos")} type="button">
                    {t("Ver plazos")}
                  </button>
                )}
              </div>
            )}
            {resumen.filas.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#D8D5CE] bg-white p-8 text-center text-sm text-[#6B6962]">
                {t("No hay localizaciones aprobadas o en gestión en este proyecto. Cambia su estado desde la tarjeta o marca «Incluir propuestas».")}
              </p>
            ) : pestana === "mando" ? (
              <TablaMando euros={euros} fecha={fecha} mando={mando} />
            ) : pestana === "calendario" ? (
              <CalendarioMando eventos={eventos} hoy={hoy} locale={locale} mes={mes} onMes={setMes} />
            ) : pestana === "plazos" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  {(["fuera", "urgente", "enPlazo", "sinFecha"] as const).map((estado) => (
                    <span className={`rounded-full px-3 py-1 ${CLASE_ESTADO_PLAZO[estado]}`} key={estado}>
                      {conteo(estado)} · {t(ETIQUETA_ESTADO_PLAZO[estado])}
                    </span>
                  ))}
                </div>
                <div className="overflow-x-auto rounded-2xl border border-[#D6D3D1]/70 bg-white">
                  <table className="w-full min-w-[1080px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D6D3D1]/50">
                        <th className={cabeceraTabla}>{t("Localización")}</th>
                        <th className={cabeceraTabla}>{t("Fecha prevista de rodaje")}</th>
                        <th className={cabeceraTabla}>{t("Antelación")}</th>
                        <th className={cabeceraTabla}>{t("Fecha límite de presentación")}</th>
                        <th className={cabeceraTabla}>{t("Semáforo")}</th>
                        <th className={cabeceraTabla}>{t("Expediente")}</th>
                        <th className={cabeceraTabla}>{t("Condiciones")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasPlazo.map((fila) => {
                        const g = gestion[fila.entrada.id];
                        return (
                          <tr className="border-b border-[#F7F6F3] align-top last:border-b-0" key={fila.entrada.id}>
                            <td className="px-2 py-2">
                              <p className="font-semibold text-[#111111]">{fila.entrada.nombre}</p>
                              <p className="text-[10px] text-[#6B6962]">{t(ETIQUETA_ESTADO[fila.entrada.estado] ?? fila.entrada.estado)}</p>
                            </td>
                            <td className="w-40 px-2 py-2">
                              <input
                                aria-label={`${t("Fecha prevista de rodaje")}: ${fila.entrada.nombre}`}
                                className={campo}
                                onChange={(evento) => onCambiarGestion(fila.entrada.id, { fechaRodaje: evento.target.value || undefined })}
                                type="date"
                                value={g?.fechaRodaje ?? ""}
                              />
                            </td>
                            <td className="px-2 py-2">
                              <p className="font-mono font-semibold">{fila.plazo.dias > 0 ? `${fila.plazo.dias} ${t("días hábiles")}` : "—"}</p>
                              <p className="text-[10px] text-[#6B6962]">{t(ETIQUETA_MOTIVO[fila.motivo])}</p>
                            </td>
                            <td className="px-2 py-2 font-medium capitalize">{fecha(fila.plazo.limite)}</td>
                            <td className="px-2 py-2">
                              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${CLASE_ESTADO_PLAZO[fila.plazo.estado]}`}>
                                {fila.plazo.estado === "fuera" && <TriangleAlert size={12} />}
                                {fila.plazo.estado === "urgente" && <CalendarClock size={12} />}
                                {t(ETIQUETA_ESTADO_PLAZO[fila.plazo.estado])}
                              </span>
                              <p className="mt-0.5 text-[10px] text-[#6B6962]">{textoPlazo(fila)}</p>
                            </td>
                            <td className="w-56 px-2 py-2">
                              <CeldaExpediente gestion={g} plazoSugerido={fila.plazo.dias} />
                            </td>
                            <td className="px-2 py-2">
                              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#4A4842]">
                                <input
                                  checked={fila.corteTotal}
                                  className="size-3.5 accent-[#14362B]"
                                  onChange={() => onCambiarGestion(fila.entrada.id, { corteTotal: !fila.corteTotal })}
                                  type="checkbox"
                                />
                                {t("Corte total de calle")}
                              </label>
                              <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-[11px] text-[#4A4842]">
                                <input
                                  checked={fila.motivo === "parque"}
                                  className="size-3.5 accent-[#14362B]"
                                  onChange={() => onCambiarGestion(fila.entrada.id, { parquePatrimonio: fila.motivo !== "parque" })}
                                  type="checkbox"
                                />
                                {t("Parque histórico / patrimonio")}
                              </label>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] leading-4 text-[#6B6962]">
                  {t("La fecha límite resta los días hábiles de antelación a la fecha de rodaje (lunes a viernes, sin festivos fijos de Madrid ni traslados de festivos a lunes). Urgente: menos de 3 días hábiles para presentar. Orientativo: confirma plazos y calendario con el Ayuntamiento.")}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  {[
                    [t("Alquileres privados"), resumen.totalAlquileres, `${t("Alquiler rodaje")} ${euros(resumen.totalAlquilerRodaje)} · ${t("Montaje")} ${euros(resumen.totalAlquilerMontaje)}`],
                    [t("Tasas municipales (est.)"), resumen.totalTasas, t("Ocupación de vía pública, Ayto. de Madrid")],
                    [t("Total estimado"), resumen.total, `${resumen.filas.length} ${t("localizaciones")} · ${t("media")} ${euros(resumen.media)}`],
                  ].map(([titulo, valor, detalle]) => (
                    <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5" key={String(titulo)}>
                      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{titulo}</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-[#14362B]">{euros(valor as number)}</p>
                      <p className="mt-0.5 text-[10px] text-[#6B6962]">{detalle}</p>
                    </div>
                  ))}
                  <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5">
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">
                      {t("Presupuesto previsto (€)")}
                      <input
                        className={`${campo} mt-1`}
                        defaultValue={objetivo ?? ""}
                        inputMode="decimal"
                        key={proyectoId}
                        min={0}
                        onChange={(evento) => guardarObjetivo(evento.target.value)}
                        step="any"
                        type="number"
                      />
                    </label>
                    {resumen.desviacionObjetivo !== null ? (
                      <p className={`mt-1 text-[11px] font-semibold ${resumen.desviacionObjetivo > 0 ? "text-[#9A3B2C]" : "text-[#2C6B44]"}`}>
                        {resumen.desviacionObjetivo > 0 ? "+" : ""}
                        {euros(resumen.desviacionObjetivo)} {resumen.desviacionObjetivo > 0 ? t("sobre el previsto") : t("bajo el previsto")}
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-[#6B6962]">{t("Opcional: calcula la desviación del total.")}</p>
                    )}
                  </div>
                </div>

                {(resumen.sinTarifa > 0 || resumen.sinMetros > 0) && (
                  <p className="flex items-start gap-2 rounded-xl border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-[11px] text-[#7A4E14]" role="status">
                    <TriangleAlert className="mt-0.5 shrink-0" size={13} />
                    <span>
                      {resumen.sinTarifa > 0 && `${resumen.sinTarifa} ${t("localizaciones sin tarifa de rodaje")}. `}
                      {resumen.sinMetros > 0 && `${resumen.sinMetros} ${t("sin reserva de vía pública calculada (sus tasas figuran a 0 €)")}.`}
                    </span>
                  </p>
                )}

                <div className="overflow-x-auto rounded-2xl border border-[#D6D3D1]/70 bg-white">
                  <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D6D3D1]/50">
                        <th className={cabeceraTabla}>{t("Localización")}</th>
                        <th className={cabeceraTabla}>{t("Rodaje (€/día × jornadas)")}</th>
                        <th className={cabeceraTabla}>{t("Montaje / desm. (€/día × jornadas)")}</th>
                        <th className={`${cabeceraTabla} text-right`}>{t("Alquiler")}</th>
                        <th className={`${cabeceraTabla} text-right`}>{t("Tasas")}</th>
                        <th className={`${cabeceraTabla} text-right`}>{t("Total")}</th>
                        <th className={cabeceraTabla}>{t("Frente a la media")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...resumen.filas].sort((a, b) => b.total - a.total).map((fila) => {
                        const g = gestion[fila.entrada.id];
                        const maxima = Math.max(1, ...resumen.filas.map((f) => Math.abs(f.desviacion)));
                        const anchura = (Math.abs(fila.desviacion) / maxima) * 50;
                        return (
                          <tr className="border-b border-[#F7F6F3] align-top last:border-b-0" key={fila.entrada.id}>
                            <td className="px-2 py-2">
                              <p className="font-semibold text-[#111111]">{fila.entrada.nombre}</p>
                              <p className="text-[10px] text-[#6B6962]">
                                {t(ETIQUETA_ESTADO[fila.entrada.estado] ?? fila.entrada.estado)} · {fila.metros > 0 ? `${fila.metros} m · ${t("cat.")} ${fila.categoria}` : t("sin reserva")}
                              </p>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input aria-label={`${t("Tarifa de rodaje")}: ${fila.entrada.nombre}`} className={`${campo} w-24`} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { tarifaRodaje: evento.target.value })} step="any" type="number" value={g?.tarifaRodaje ?? ""} />
                                <span className="text-[#6B6962]">×</span>
                                <input aria-label={`${t("Jornadas de rodaje")}: ${fila.entrada.nombre}`} className={`${campo} w-14`} max={MAX_JORNADAS} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { jornadasRodaje: jornadas(evento.target.value) })} placeholder={String(fila.jornadasRodaje)} type="number" value={g?.jornadasRodaje ?? ""} />
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input aria-label={`${t("Tarifa de montaje")}: ${fila.entrada.nombre}`} className={`${campo} w-24`} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { tarifaMontaje: evento.target.value })} step="any" type="number" value={g?.tarifaMontaje ?? ""} />
                                <span className="text-[#6B6962]">×</span>
                                <input aria-label={`${t("Jornadas de montaje")}: ${fila.entrada.nombre}`} className={`${campo} w-14`} max={MAX_JORNADAS} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { jornadasMontaje: jornadas(evento.target.value) })} placeholder={String(fila.jornadasMontaje)} type="number" value={g?.jornadasMontaje ?? ""} />
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono">{euros(fila.alquiler)}</td>
                            <td className="px-2 py-2 text-right font-mono" title={`${t("Base")} ${euros(fila.tasas.tasaBase)} · ${t("Reserva")} ${euros(fila.tasas.reserva)} · ${t("Corte")} ${euros(fila.tasas.suplementoCorte)}`}>
                              {euros(fila.tasas.total)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono font-semibold text-[#14362B]">{euros(fila.total)}</td>
                            <td className="w-48 px-2 py-2">
                              <div aria-hidden="true" className="relative h-2 rounded-full bg-[#F0EEE9]">
                                <span className="absolute inset-y-0 left-1/2 w-px bg-[#BDBAB2]" />
                                <span className={`absolute inset-y-0 rounded-full ${fila.desviacion > 0 ? "bg-[#D9774F]" : "bg-[#5E9B73]"}`} style={fila.desviacion > 0 ? { left: "50%", width: `${anchura}%` } : { right: "50%", width: `${anchura}%` }} />
                              </div>
                              <p className={`mt-1 font-mono text-[10px] font-semibold ${fila.desviacion > 0 ? "text-[#9A3B2C]" : "text-[#2C6B44]"}`}>
                                {fila.desviacion > 0 ? "+" : ""}
                                {euros(fila.desviacion)}
                                {fila.desviacionPct !== null && ` (${fila.desviacion > 0 ? "+" : ""}${fila.desviacionPct.toFixed(0)}%)`}
                              </p>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[#D6D3D1]/70 bg-[#F4F1EA] font-semibold">
                        <td className="px-2 py-2.5" colSpan={3}>{t("Total del proyecto")}</td>
                        <td className="px-2 py-2.5 text-right font-mono">{euros(resumen.totalAlquileres)}</td>
                        <td className="px-2 py-2.5 text-right font-mono">{euros(resumen.totalTasas)}</td>
                        <td className="px-2 py-2.5 text-right font-mono text-[#14362B]">{euros(resumen.total)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className="text-[10px] leading-4 text-[#6B6962]">
                  {t("Alquiler = tarifa × jornadas de rodaje + tarifa de montaje × jornadas. Las tasas aplican la estimación de la Calculadora Logística a la reserva de cada localización durante rodaje y montaje, con corte total si procede. Importes orientativos: no sustituyen la liquidación oficial.")}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="locamad-presupuesto-print">
            <h1>LocaMAD · {t("Centro de Mando de Producción")}</h1>
            <p className="locamad-presupuesto-sub">
              {proyectoTitulo} · {fecha(hoy)}
            </p>
            <table>
              <thead>
                <tr>
                  <th>{t("Alquileres privados")}</th>
                  <th>{t("Tasas municipales (est.)")}</th>
                  <th>{t("Total estimado")}</th>
                  <th>{t("Presupuesto previsto (€)")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{euros(resumen.totalAlquileres)}</td>
                  <td>{euros(resumen.totalTasas)}</td>
                  <td>{euros(resumen.total)}</td>
                  <td>{objetivo !== null ? `${euros(objetivo)} (${(resumen.desviacionObjetivo ?? 0) > 0 ? "+" : ""}${euros(resumen.desviacionObjetivo ?? 0)})` : "—"}</td>
                </tr>
              </tbody>
            </table>
            <h2>{t("Presupuesto")}</h2>
            <table>
              <thead>
                <tr>
                  <th>{t("Localización")}</th>
                  <th>{t("Rodaje (€/día × jornadas)")}</th>
                  <th>{t("Montaje / desm. (€/día × jornadas)")}</th>
                  <th>{t("Alquiler")}</th>
                  <th>{t("Tasas")}</th>
                  <th>{t("Total")}</th>
                  <th>{t("Frente a la media")}</th>
                </tr>
              </thead>
              <tbody>
                {[...resumen.filas].sort((a, b) => b.total - a.total).map((f) => (
                  <tr key={f.entrada.id}>
                    <td>{f.entrada.nombre}</td>
                    <td>{f.tarifaRodaje !== null ? `${euros(f.tarifaRodaje)} × ${f.jornadasRodaje}` : "—"}</td>
                    <td>{f.tarifaMontaje !== null ? `${euros(f.tarifaMontaje)} × ${f.jornadasMontaje}` : "—"}</td>
                    <td>{euros(f.alquiler)}</td>
                    <td>{euros(f.tasas.total)}</td>
                    <td>{euros(f.total)}</td>
                    <td>{f.desviacion > 0 ? "+" : ""}{euros(f.desviacion)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={3}><strong>{t("Total del proyecto")}</strong></td>
                  <td><strong>{euros(resumen.totalAlquileres)}</strong></td>
                  <td><strong>{euros(resumen.totalTasas)}</strong></td>
                  <td><strong>{euros(resumen.total)}</strong></td>
                  <td />
                </tr>
              </tbody>
            </table>
            <h2>{t("Plazos de tramitación")}</h2>
            <table>
              <thead>
                <tr>
                  <th>{t("Localización")}</th>
                  <th>{t("Fecha prevista de rodaje")}</th>
                  <th>{t("Antelación")}</th>
                  <th>{t("Fecha límite de presentación")}</th>
                  <th>{t("Semáforo")}</th>
                </tr>
              </thead>
              <tbody>
                {filasPlazo.map((f) => (
                  <tr key={f.entrada.id}>
                    <td>{f.entrada.nombre}</td>
                    <td>{fecha(f.plazo.fechaRodaje)}</td>
                    <td>{f.plazo.dias > 0 ? `${f.plazo.dias} ${t("días hábiles")} · ${t(ETIQUETA_MOTIVO[f.motivo])}` : t(ETIQUETA_MOTIVO[f.motivo])}</td>
                    <td>{fecha(f.plazo.limite)}</td>
                    <td>{t(ETIQUETA_ESTADO_PLAZO[f.plazo.estado])} {textoPlazo(f)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="locamad-presupuesto-sub">
              {t("Importes orientativos: no sustituyen la liquidación oficial del Ayuntamiento de Madrid.")}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Semáforo del expediente de una localización en la tabla de plazos: estado, número y qué hay que hacer. */
function CeldaExpediente({ gestion, plazoSugerido }: { gestion: Partial<GestionLocalizacion> | undefined; plazoSugerido: number }) {
  const { t } = useIdioma();
  if (plazoSugerido === 0 && !hayExpediente(gestion?.tramite)) return <p className="text-[10px] text-[#6B6962]">{t("Sin expediente")}</p>;
  const tramite = leerTramite(gestion?.tramite);
  const expediente = evaluarExpediente(tramite, gestion?.fechaRodaje, undefined, plazoSugerido);
  return (
    <div data-celda-expediente={expediente.semaforo}>
      <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${CLASE_SEMAFORO_EXPEDIENTE[expediente.semaforo]}`}>{t(ETIQUETA_SEMAFORO[expediente.semaforo])}</span>
      <p className="mt-0.5 text-[10px] font-semibold text-[#31382f]">
        {t(etiquetaEstadoTramite(tramite.estado) || "Borrador")}
        {tramite.expediente && ` · ${tramite.expediente}`}
      </p>
      <p className="text-[10px] leading-4 text-[#6B6962]">
        {t(expediente.texto)}
        {expediente.fecha && ` ${expediente.fecha.split("-").reverse().join("/")}`}
      </p>
    </div>
  );
}

/** Campo "Fecha prevista de rodaje" de la ficha, con la fecha límite y el semáforo resultantes. */
export function FechaPrevistaRodaje({
  entrada,
  gestion,
  onCambiar,
}: {
  entrada: EntradaPresupuesto;
  gestion: Partial<GestionLocalizacion> | undefined;
  onCambiar: (cambios: Partial<GestionLocalizacion>) => void;
}) {
  const { t, locale } = useIdioma();
  const fila = calcularFila(entrada, gestion, fechaMadridIso());
  const { plazo } = fila;
  const formato = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="locamad-no-print mt-3 rounded-2xl border border-[#D6D3D1]/70 bg-white p-3">
      <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#7D5A30]">
        {t("Fecha prevista de rodaje")}
        <input
          className="mt-1 h-9 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] sm:w-56"
          onChange={(evento) => onCambiar({ fechaRodaje: evento.target.value || undefined })}
          type="date"
          value={gestion?.fechaRodaje ?? ""}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${CLASE_ESTADO_PLAZO[plazo.estado]}`}>
          <CalendarClock size={12} /> {t(ETIQUETA_ESTADO_PLAZO[plazo.estado])}
        </span>
        {plazo.limite && (
          <span className="text-[#4A4842]">
            {t("Presentar en el Ayuntamiento antes del")} <b className="capitalize">{formato.format(new Date(`${plazo.limite}T12:00:00Z`))}</b> ({plazo.dias} {t("días hábiles")} · {t(ETIQUETA_MOTIVO[fila.motivo])})
          </span>
        )}
      </div>
    </div>
  );
}

const CLASE_EVENTO: Record<string, string> = {
  jornada: "bg-[#14362B] text-white",
  rodaje: "bg-[#E8DCC4] text-[#5b4217]",
  "limite-enPlazo": "bg-[#E1F0E5] text-[#2C6B44]",
  "limite-neutro": "bg-[#E1F0E5] text-[#2C6B44]",
  "limite-urgente": "bg-[#FBF0D2] text-[#8A6410] ring-1 ring-[#8A6410]/40",
  "limite-fuera": "bg-[#F6E1DC] text-[#9A3B2C] ring-1 ring-[#9A3B2C]/40",
};
const claseEvento = (evento: EventoCalendario) => CLASE_EVENTO[evento.tipo === "limite" ? `limite-${evento.nivel}` : evento.tipo] ?? CLASE_EVENTO.jornada;
const TEXTO_NIVEL: Record<NivelEvento, string> = { fuera: "Vencido", urgente: "Urgente", enPlazo: "En plazo", neutro: "" };

/** Costes por localización: presupuesto estimado frente a coste cerrado o comprometido, con total acumulado y desviación. */
const CLASE_NIVEL_FIANZA: Record<NivelFianza, string> = {
  recuperar: "bg-[#FBEDEA] text-[#8E3328]",
  vigilar: "bg-[#fbf0d2] text-[#8a6410]",
  sinRegistrar: "bg-[#F0EEE9] text-[#4A4842]",
  devuelta: "bg-[#e1f0e5] text-[#2c6b44]",
  ninguna: "bg-[#F0EEE9] text-[#4A4842]",
};

/** «Recuperar ya», «Depositada», «En revisión», «Devuelta 12 ene», «Sin registrar». */
function etiquetaNivelFianza(f: SeguimientoFianza, t: (texto: string) => string, fecha: (iso: string | null) => string): string {
  if (f.nivel === "devuelta") return f.fecha ? `${t("Devuelta")} · ${fecha(f.fecha)}` : t("Devuelta");
  if (f.nivel === "sinRegistrar") return t("Sin registrar");
  const base = t(etiquetaEstadoFianza(f.estado));
  return f.nivel === "recuperar" ? `${base} · ${t("recuperar ya")}` : base;
}

function TablaMando({ mando, euros, fecha }: { mando: ResumenMando; euros: (valor: number) => string; fecha: (iso: string | null) => string }) {
  const { t, locale } = useIdioma();
  const signo = (valor: number) => `${valor > 0 ? "+" : ""}${euros(valor)}`;
  const colorDesviacion = (valor: number | null) => (valor === null || valor === 0 ? "text-[#4A4842]" : valor > 0 ? "text-[#9A3B2C]" : "text-[#2C6B44]");
  const cabecera = "px-2 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-[#7D5A30]";
  const maximo = Math.max(1, mando.estimado.total, mando.comprometido.total + mando.pendiente.total);
  const segmentos = [
    ["Alquiler", "alquiler", "bg-[#14362B]"],
    ["Tasas municipales", "tasas", "bg-[#C27A2C]"],
    ["Extras", "extras", "bg-[#7A5C8F]"],
  ] as const;
  const barra = (rotulo: string, bloque: ResumenMando["estimado"], clave: string) => (
    <div data-barra-mando={clave}>
      <div className="mb-1 flex items-baseline justify-between text-[11px]">
        <span className="font-semibold text-[#31382f]">{t(rotulo)}</span>
        <span className="font-mono font-semibold text-[#14362B]">{euros(bloque.total)}</span>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-[#F0EEE9]" style={{ width: `${(bloque.total / maximo) * 100}%`, minWidth: bloque.total > 0 ? "2%" : 0 }}>
        {segmentos.map(([, campo, color]) => (
          <span className={color} key={campo} style={{ width: `${bloque.total > 0 ? (bloque[campo] / bloque.total) * 100 : 0}%` }} />
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3" data-centro-mando-resumen="">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        {[
          ["Presupuesto estimado", euros(mando.estimado.total), `${mando.filas.length} ${t("localizaciones")}`, "estimado"],
          ["Coste cerrado / comprometido", euros(mando.comprometido.total), `${mando.cerradas} ${t("aprobadas o contratadas")}`, "comprometido"],
          ["Pendiente de cerrar (est.)", euros(mando.pendiente.total), `${mando.abiertas} ${t("en gestión o propuestas")}`, "pendiente"],
          ["Desviación de lo cerrado", signo(mando.desviacion), mando.desviacionPct === null ? t("sin base de comparación") : `${mando.desviacion > 0 ? "+" : ""}${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mando.desviacionPct)} %`, "desviacion"],
          ["Previsión total", euros(mando.previsionTotal), mando.desviacionObjetivo === null ? t("sin presupuesto previsto") : `${signo(mando.desviacionObjetivo)} ${t("frente al previsto")}`, "prevision"],
        ].map(([titulo, valor, detalle, clave]) => (
          <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5" data-kpi-mando={clave} key={clave}>
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t(titulo)}</p>
            <p className={`mt-1 font-mono text-lg font-semibold ${clave === "desviacion" ? colorDesviacion(mando.desviacion) : "text-[#14362B]"}`}>{valor}</p>
            <p className="mt-0.5 text-[10px] text-[#6B6962]">{detalle}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5">
        {barra("Estimado", mando.estimado, "estimado")}
        {barra("Cerrado / comprometido", mando.comprometido, "comprometido")}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#6B6962]">
          {segmentos.map(([rotulo, , color]) => (
            <span className="inline-flex items-center gap-1.5" key={rotulo}>
              <span aria-hidden="true" className={`size-2 rounded-full ${color}`} /> {t(rotulo)}
            </span>
          ))}
        </div>
      </div>

      {(mando.tasasSinImporteReal > 0 || mando.sinTarifa > 0) && (
        <p className="flex items-start gap-2 rounded-xl border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-[11px] text-[#7A4E14]" role="status">
          <TriangleAlert className="mt-0.5 shrink-0" size={13} />
          <span>
            {mando.tasasSinImporteReal > 0 && `${mando.tasasSinImporteReal} ${t("localizaciones cerradas usan la estimación municipal de tasas: introduce el importe real en su Control económico")}. `}
            {mando.sinTarifa > 0 && `${mando.sinTarifa} ${t("sin alquiler registrado")}.`}
          </span>
        </p>
      )}

      {mando.fianzas.filas.length > 0 && (
        <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5" data-fianzas-mando="">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Seguimiento de fianzas")}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[#14362B]" data-fianzas-por-recuperar="">
                {euros(mando.fianzas.porRecuperar)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#6B6962]">
                {t("por recuperar")}
                {mando.fianzas.enRevision > 0 && ` · ${euros(mando.fianzas.enRevision)} ${t("en revisión")}`}
                {mando.fianzas.devuelta > 0 && ` · ${euros(mando.fianzas.devuelta)} ${t("devuelta")}`}
              </p>
            </div>
            {mando.fianzas.atrasadas > 0 && (
              <p className="flex max-w-sm items-start gap-2 rounded-xl border border-[#E3BDB6] bg-[#FBEDEA] px-3 py-2 text-[11px] text-[#8E3328]" data-fianzas-atrasadas="" role="status">
                <TriangleAlert className="mt-0.5 shrink-0" size={13} />
                <span>
                  {mando.fianzas.atrasadas} {t(mando.fianzas.atrasadas === 1 ? "fianza sigue sin recuperar con el rodaje terminado" : "fianzas siguen sin recuperar con el rodaje terminado")} ({euros(mando.fianzas.importeAtrasadas)}).
                </span>
              </p>
            )}
          </div>
          <ul className="mt-3 divide-y divide-[#F0EEE9] border-t border-[#F0EEE9] text-xs">
            {mando.fianzas.filas.map((f) => (
              <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2" data-fianza-fila={f.id} data-fianza-nivel={f.fianza.nivel} key={f.id}>
                <span className="min-w-0 font-semibold text-[#111111]">{f.nombre}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{euros(f.fianza.importe)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${CLASE_NIVEL_FIANZA[f.fianza.nivel]}`}>{etiquetaNivelFianza(f.fianza, t, fecha)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-[#D6D3D1]/70 bg-white">
        <table className="w-full min-w-[1000px] border-collapse text-left text-xs" data-tabla-mando="">
          <thead>
            <tr className="border-b border-[#D6D3D1]/50">
              <th className={cabecera}>{t("Localización")}</th>
              <th className={cabecera}>{t("Rodaje")}</th>
              <th className={`${cabecera} text-right`}>{t("Estimado")}</th>
              <th className={`${cabecera} text-right`}>{t("Comprometido")}</th>
              <th className={`${cabecera} text-right`}>{t("Fianza")}</th>
              <th className={`${cabecera} text-right`}>{t("Desviación")}</th>
              <th className={`${cabecera} text-right`}>{t("Acumulado")}</th>
            </tr>
          </thead>
          <tbody>
            {mando.filas.map((f) => (
              <tr className="border-b border-[#F7F6F3] align-top last:border-b-0" data-fila-mando={f.cerrada ? "cerrada" : "abierta"} key={f.id}>
                <td className="px-2 py-2">
                  <p className="font-semibold text-[#111111]">{f.nombre}</p>
                  <p className="text-[10px] text-[#6B6962]">{t(etiquetaEstadoLocalizacion(f.estado))}</p>
                </td>
                <td className="px-2 py-2 capitalize">{fecha(f.fechaRodaje)}</td>
                <td className="px-2 py-2 text-right">
                  <p className="font-mono font-semibold">{euros(f.estimado.total)}</p>
                  <p className="text-[10px] text-[#6B6962]">
                    {t("Alq.")} {euros(f.estimado.alquiler)} · {t("Tasas")} {euros(f.estimado.tasas)} · {t("Extras")} {euros(f.estimado.extras)}
                  </p>
                </td>
                <td className="px-2 py-2 text-right">
                  {f.comprometido ? (
                    <>
                      <p className="font-mono font-semibold text-[#14362B]">{euros(f.comprometido.total)}</p>
                      <p className="text-[10px] text-[#6B6962]">
                        {t("Alq.")} {euros(f.comprometido.alquiler)} · {t("Tasas")} {euros(f.comprometido.tasas)}
                        {f.tasasReales ? "" : ` (${t("est.")})`} · {t("Extras")} {euros(f.comprometido.extras)}
                      </p>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#6B6962]">{t("sin cerrar")}</span>
                  )}
                </td>
                <td className="px-2 py-2 text-right">
                  <p className="font-mono">{euros(f.comprometido ? f.comprometido.fianza : f.estimado.fianza)}</p>
                  {f.fianza.nivel !== "ninguna" && <span className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${CLASE_NIVEL_FIANZA[f.fianza.nivel]}`}>{etiquetaNivelFianza(f.fianza, t, fecha)}</span>}
                </td>
                <td className={`px-2 py-2 text-right font-mono font-semibold ${colorDesviacion(f.desviacion)}`}>
                  {f.desviacion === null ? "—" : signo(f.desviacion)}
                  {f.desviacionPct !== null && f.desviacion !== 0 && <span className="block text-[10px] font-normal">{`${f.desviacion! > 0 ? "+" : ""}${f.desviacionPct.toFixed(0)}%`}</span>}
                </td>
                <td className="px-2 py-2 text-right font-mono">{f.cerrada ? euros(f.acumulado) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#D6D3D1]/70 bg-[#F4F1EA] font-semibold">
              <td className="px-2 py-2.5" colSpan={2}>{t("Total del proyecto")}</td>
              <td className="px-2 py-2.5 text-right font-mono">{euros(mando.estimado.total)}</td>
              <td className="px-2 py-2.5 text-right font-mono text-[#14362B]">{euros(mando.comprometido.total)}</td>
              <td className="px-2 py-2.5 text-right font-mono">{euros(mando.comprometido.fianza + mando.pendiente.fianza)}</td>
              <td className={`px-2 py-2.5 text-right font-mono ${colorDesviacion(mando.desviacion)}`}>{signo(mando.desviacion)}</td>
              <td className="px-2 py-2.5 text-right font-mono">{euros(mando.comprometido.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-[10px] leading-4 text-[#6B6962]">
        {t("Estimado = alquiler (tarifa × jornadas) + tasas municipales estimadas + extras. Comprometido = lo mismo con las tasas reales cuando están introducidas, solo en localizaciones aprobadas o contratadas. La fianza se devuelve y no se suma al coste. La desviación compara lo cerrado con su estimación. Importes orientativos.")}
      </p>
    </div>
  );
}

/** Calendario unificado: hojas de jornada, rodajes previstos y plazos de permisos, con los vencimientos críticos arriba. */
function CalendarioMando({ eventos, hoy, locale, mes, onMes }: { eventos: readonly EventoCalendario[]; hoy: string; locale: string; mes: string; onMes: (mes: string) => void }) {
  const { t } = useIdioma();
  const porDia = useMemo(() => eventosPorDia(eventos), [eventos]);
  const criticos = useMemo(() => vencimientosCriticos(eventos), [eventos]);
  const semanas = semanasDelMes(mes);
  const etiquetaMes = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T12:00:00Z`));
  const formatoDia = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const diaTexto = (iso: string) => formatoDia.format(new Date(`${iso}T12:00:00Z`));
  const nombresDia = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i, 12))));
  const delMes = eventos.filter((e) => e.fecha.startsWith(mes));

  return (
    <div className="space-y-3" data-calendario-mando="">
      {criticos.length > 0 && (
        <div className="rounded-2xl border border-[#E9C9B8] bg-[#FBF1EB] p-3.5" data-vencimientos-criticos="" role="status">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A24E32]">
            <TriangleAlert size={13} /> {t("Permisos pendientes próximos a vencer")} ({criticos.length})
          </p>
          <ul className="mt-2 space-y-1 text-xs text-[#4A4842]">
            {criticos.map((evento, i) => (
              <li className="flex flex-wrap items-baseline gap-x-2" key={`${evento.fecha}-${i}`}>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${claseEvento(evento)}`}>{t(TEXTO_NIVEL[evento.nivel])}</span>
                <span className="font-mono capitalize">{diaTexto(evento.fecha)}</span>
                <span className="font-semibold">{t(evento.titulo.split(":")[0])}: {evento.titulo.split(":").slice(1).join(":").trim()}</span>
                {evento.detalle && <span className="text-[11px] text-[#6B6962]">· {t(evento.detalle)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <button aria-label={t("Mes anterior")} className="grid size-8 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#14362B] hover:bg-[#F4F1EA]" data-mes-anterior="" onClick={() => onMes(desplazarMes(mes, -1))} type="button">
            <ChevronLeft size={16} />
          </button>
          <p className="text-sm font-semibold text-[#14362B] first-letter:uppercase" data-mes-calendario={mes}>{etiquetaMes}</p>
          <button aria-label={t("Mes siguiente")} className="grid size-8 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#14362B] hover:bg-[#F4F1EA]" data-mes-siguiente="" onClick={() => onMes(desplazarMes(mes, 1))} type="button">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="mb-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
          {(["jornada", "rodaje"] as const).map((tipo) => (
            <span className={`rounded-full px-2 py-0.5 ${CLASE_EVENTO[tipo]}`} key={tipo}>{t(ETIQUETA_TIPO_EVENTO[tipo])}</span>
          ))}
          <span className={`rounded-full px-2 py-0.5 ${CLASE_EVENTO["limite-enPlazo"]}`}>{t("Plazo en regla")}</span>
          <span className={`rounded-full px-2 py-0.5 ${CLASE_EVENTO["limite-urgente"]}`}>{t("Plazo urgente")}</span>
          <span className={`rounded-full px-2 py-0.5 ${CLASE_EVENTO["limite-fuera"]}`}>{t("Plazo vencido")}</span>
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-[#E7E5E0] bg-[#E7E5E0] text-[10px]" role="grid">
          {nombresDia.map((dia, i) => (
            <div className="bg-[#F4F1EA] px-1 py-1 text-center font-bold uppercase text-[#7D5A30]" key={i} role="columnheader">
              {dia}
            </div>
          ))}
          {semanas.flat().map((dia, i) => {
            const delDia = dia ? (porDia.get(dia) ?? []) : [];
            return (
              <div className={`min-h-[64px] bg-white p-1 ${dia === hoy ? "ring-2 ring-inset ring-[#14362B]" : ""}`} data-dia-calendario={dia ?? undefined} key={i} role="gridcell">
                {dia && <span className="font-mono text-[10px] text-[#6B6962]">{Number(dia.slice(8))}</span>}
                <div className="mt-0.5 space-y-0.5">
                  {delDia.slice(0, 3).map((evento, j) => (
                    <span className={`block truncate rounded px-1 py-px text-[9px] font-semibold ${claseEvento(evento)}`} data-evento-calendario={evento.tipo} data-nivel={evento.nivel} key={j} title={`${t(ETIQUETA_TIPO_EVENTO[evento.tipo])}: ${evento.titulo}`}>
                      {evento.titulo}
                    </span>
                  ))}
                  {delDia.length > 3 && <span className="block text-[9px] text-[#6B6962]">+{delDia.length - 3}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-[#D6D3D1]/70 bg-white p-3.5">
        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Agenda del mes")}</p>
        {delMes.length === 0 ? (
          <p className="mt-2 text-xs text-[#6B6962]">{t("Sin jornadas ni plazos este mes. Fija la fecha de rodaje de una localización o crea una hoja de jornada.")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-[#F0EEE9] text-xs" data-agenda-mando="">
            {delMes.map((evento, i) => (
              <li className="flex flex-wrap items-baseline gap-x-2 py-1.5" key={`${evento.fecha}-${i}`}>
                <span className="w-24 font-mono capitalize text-[#4A4842]">{diaTexto(evento.fecha)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${claseEvento(evento)}`}>{t(ETIQUETA_TIPO_EVENTO[evento.tipo])}</span>
                <span className="font-semibold text-[#111111]">{evento.titulo}</span>
                {evento.detalle && <span className="text-[11px] text-[#6B6962]">· {t(evento.detalle)}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
