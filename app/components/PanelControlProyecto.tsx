"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Download, Printer, TriangleAlert, X } from "lucide-react";
import { formatoEuros } from "@/lib/gestion-localizacion";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import {
  CLASE_ESTADO_PLAZO,
  DIAS_PLAZO,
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
import { useIdioma } from "./IdiomaContexto";

type Pestana = "plazos" | "presupuesto";

const CLAVE_OBJETIVO = "locamad-presupuesto-objetivo-v1";

const leerObjetivos = (): Record<string, number> => {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(CLAVE_OBJETIVO) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(bruto).filter(([, valor]) => typeof valor === "number" && Number.isFinite(valor) && valor >= 0)) as Record<string, number>;
  } catch {
    return {};
  }
};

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
  onCambiarGestion: (id: string, cambios: Partial<GestionLocalizacion>) => void;
  onNotificar: (mensaje: string) => void;
  onClose: () => void;
}

export default function PanelControlProyecto({ proyectoId, nombreProyecto, entradas, gestion, onCambiarGestion, onNotificar, onClose }: Props) {
  const { t, locale } = useIdioma();
  const [pestana, setPestana] = useState<Pestana>("plazos");
  const [incluirPropuestas, setIncluirPropuestas] = useState(false);
  const [hoy] = useState(() => fechaMadridIso());
  const [objetivos, setObjetivos] = useState<Record<string, number>>(leerObjetivos);
  const objetivo = objetivos[proyectoId] ?? null;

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
    setObjetivos((actuales) => {
      const siguientes = { ...actuales };
      if (numero === null || !Number.isFinite(numero) || numero < 0) delete siguientes[proyectoId];
      else siguientes[proyectoId] = numero;
      try {
        window.localStorage.setItem(CLAVE_OBJETIVO, JSON.stringify(siguientes));
      } catch {
        // Sin almacenamiento: el objetivo solo dura mientras el panel está abierto.
      }
      return siguientes;
    });
  };

  const jornadas = (valor: string): number | undefined => {
    if (valor.trim() === "") return undefined;
    const numero = Math.floor(Number(valor));
    return Number.isFinite(numero) ? Math.min(MAX_JORNADAS, Math.max(0, numero)) : undefined;
  };

  const exportarCsv = () => {
    if (resumen.filas.length === 0) {
      onNotificar(t("No hay localizaciones para exportar."));
      return;
    }
    const celda = (valor: string | number | null | undefined) => {
      let texto = typeof valor === "number" ? String(Math.round(valor * 100) / 100).replace(".", ",") : String(valor ?? "");
      // Evita que Excel interprete texto como fórmula.
      if (typeof valor === "string" && /^[=+\-@]/.test(texto)) texto = `'${texto}`;
      return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
    };
    const cabecera = [
      "Localización", "Estado", "Fecha prevista de rodaje", "Motivo del plazo", "Días hábiles de antelación", "Fecha límite de presentación", "Semáforo",
      "Tarifa rodaje (€/día)", "Jornadas rodaje", "Tarifa montaje/desmontaje (€/día)", "Jornadas montaje", "Alquiler rodaje (€)", "Alquiler montaje (€)", "Total alquileres (€)",
      "Reserva (m)", "Categoría fiscal", "Tasa base (€)", "Reserva vía pública (€)", "Suplemento corte (€)", "Total tasas (€)", "Total localización (€)", "Desviación vs media (€)", "Desviación vs media (%)",
    ];
    const filas = resumen.filas.map((f) => [
      f.entrada.nombre, ETIQUETA_ESTADO[f.entrada.estado] ?? f.entrada.estado, f.plazo.fechaRodaje ?? "", ETIQUETA_MOTIVO[f.motivo], DIAS_PLAZO[f.motivo], f.plazo.limite ?? "", ETIQUETA_ESTADO_PLAZO[f.plazo.estado],
      f.tarifaRodaje ?? "", f.jornadasRodaje, f.tarifaMontaje ?? "", f.jornadasMontaje, f.alquilerRodaje, f.alquilerMontaje, f.alquiler,
      f.metros, f.categoria, f.tasas.tasaBase, f.tasas.reserva, f.tasas.suplementoCorte, f.tasas.total, f.total, f.desviacion, f.desviacionPct === null ? "" : f.desviacionPct,
    ]);
    const totales = ["TOTAL", "", "", "", "", "", "", "", "", "", "", resumen.totalAlquilerRodaje, resumen.totalAlquilerMontaje, resumen.totalAlquileres, "", "", "", "", "", resumen.totalTasas, resumen.total, "", ""];
    // BOM UTF-8 + separador ";" para que Excel (es-ES) muestre bien tildes y columnas.
    const contenido = `﻿${[cabecera, ...filas, totales].map((fila) => fila.map(celda).join(";")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([contenido], { type: "text/csv;charset=utf-8;" }));
    const enlace = document.createElement("a");
    const nombre = proyectoTitulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
    enlace.href = url;
    enlace.download = `presupuesto-localizaciones-${nombre || "proyecto"}-${hoy}.csv`;
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const campo = "h-8 w-full rounded-lg border border-[#E7E5E0] bg-white px-2 text-xs text-[#1F2420] outline-none focus:border-[#14362B]";
  const cabeceraTabla = "px-2 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-[#A0784A]";

  return (
    <>
      <div
        aria-label={t("Control de Permisos y Presupuesto de Proyecto")}
        aria-modal="true"
        className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4 print:hidden"
        onClick={onClose}
        role="dialog"
      >
        <div className="flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden border border-[#E7E5E0] bg-[#F8F8F6] shadow-2xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F0EEE9] bg-white px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">{t("Gestión de proyecto")} · {proyectoTitulo}</p>
              <h2 className="text-lg font-semibold tracking-tight text-[#14362B]">{t("Control de Permisos y Presupuesto de Proyecto")}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1]" onClick={exportarCsv} type="button">
                <Download size={14} /> {t("Exportar CSV")}
              </button>
              <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]" onClick={() => window.print()} type="button">
                <Printer size={14} /> {t("Exportar PDF")}
              </button>
              <button aria-label={t("Cerrar panel")} className="grid size-9 place-items-center rounded-full border border-[#E7E5E0] text-[#596158] hover:bg-[#F8F8F6]" onClick={onClose} type="button">
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#F0EEE9] bg-white px-4 py-2.5 sm:px-6">
            <div className="flex rounded-full border border-[#E7E5E0] bg-[#F8F8F6] p-0.5" role="tablist">
              {([["plazos", "Plazos de tramitación"], ["presupuesto", "Presupuesto"]] as const).map(([id, etiqueta]) => (
                <button
                  aria-selected={pestana === id}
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
            {resumen.filas.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#D8D5CE] bg-white p-8 text-center text-sm text-[#6B6962]">
                {t("No hay localizaciones aprobadas o en gestión en este proyecto. Cambia su estado desde la tarjeta o marca «Incluir propuestas».")}
              </p>
            ) : pestana === "plazos" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  {(["fuera", "urgente", "enPlazo", "sinFecha"] as const).map((estado) => (
                    <span className={`rounded-full px-3 py-1 ${CLASE_ESTADO_PLAZO[estado]}`} key={estado}>
                      {conteo(estado)} · {t(ETIQUETA_ESTADO_PLAZO[estado])}
                    </span>
                  ))}
                </div>
                <div className="overflow-x-auto rounded-2xl border border-[#E7E5E0] bg-white">
                  <table className="w-full min-w-[860px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F0EEE9]">
                        <th className={cabeceraTabla}>{t("Localización")}</th>
                        <th className={cabeceraTabla}>{t("Fecha prevista de rodaje")}</th>
                        <th className={cabeceraTabla}>{t("Antelación")}</th>
                        <th className={cabeceraTabla}>{t("Fecha límite de presentación")}</th>
                        <th className={cabeceraTabla}>{t("Semáforo")}</th>
                        <th className={cabeceraTabla}>{t("Condiciones")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasPlazo.map((fila) => {
                        const g = gestion[fila.entrada.id];
                        return (
                          <tr className="border-b border-[#F7F6F3] align-top last:border-b-0" key={fila.entrada.id}>
                            <td className="px-2 py-2">
                              <p className="font-semibold text-[#1F2420]">{fila.entrada.nombre}</p>
                              <p className="text-[10px] text-[#8C8A82]">{t(ETIQUETA_ESTADO[fila.entrada.estado] ?? fila.entrada.estado)}</p>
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
                              <p className="text-[10px] text-[#8C8A82]">{t(ETIQUETA_MOTIVO[fila.motivo])}</p>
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
                <p className="text-[10px] leading-4 text-[#8C8A82]">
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
                    <div className="rounded-2xl border border-[#E7E5E0] bg-white p-3.5" key={String(titulo)}>
                      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">{titulo}</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-[#14362B]">{euros(valor as number)}</p>
                      <p className="mt-0.5 text-[10px] text-[#8C8A82]">{detalle}</p>
                    </div>
                  ))}
                  <div className="rounded-2xl border border-[#E7E5E0] bg-white p-3.5">
                    <label className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">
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
                      <p className="mt-1 text-[10px] text-[#8C8A82]">{t("Opcional: calcula la desviación del total.")}</p>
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

                <div className="overflow-x-auto rounded-2xl border border-[#E7E5E0] bg-white">
                  <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F0EEE9]">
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
                              <p className="font-semibold text-[#1F2420]">{fila.entrada.nombre}</p>
                              <p className="text-[10px] text-[#8C8A82]">
                                {t(ETIQUETA_ESTADO[fila.entrada.estado] ?? fila.entrada.estado)} · {fila.metros > 0 ? `${fila.metros} m · ${t("cat.")} ${fila.categoria}` : t("sin reserva")}
                              </p>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input aria-label={`${t("Tarifa de rodaje")}: ${fila.entrada.nombre}`} className={`${campo} w-24`} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { tarifaRodaje: evento.target.value })} step="any" type="number" value={g?.tarifaRodaje ?? ""} />
                                <span className="text-[#8C8A82]">×</span>
                                <input aria-label={`${t("Jornadas de rodaje")}: ${fila.entrada.nombre}`} className={`${campo} w-14`} max={MAX_JORNADAS} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { jornadasRodaje: jornadas(evento.target.value) })} placeholder={String(fila.jornadasRodaje)} type="number" value={g?.jornadasRodaje ?? ""} />
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input aria-label={`${t("Tarifa de montaje")}: ${fila.entrada.nombre}`} className={`${campo} w-24`} min={0} onChange={(evento) => onCambiarGestion(fila.entrada.id, { tarifaMontaje: evento.target.value })} step="any" type="number" value={g?.tarifaMontaje ?? ""} />
                                <span className="text-[#8C8A82]">×</span>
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
                      <tr className="border-t border-[#E7E5E0] bg-[#F8F8F6] font-semibold">
                        <td className="px-2 py-2.5" colSpan={3}>{t("Total del proyecto")}</td>
                        <td className="px-2 py-2.5 text-right font-mono">{euros(resumen.totalAlquileres)}</td>
                        <td className="px-2 py-2.5 text-right font-mono">{euros(resumen.totalTasas)}</td>
                        <td className="px-2 py-2.5 text-right font-mono text-[#14362B]">{euros(resumen.total)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className="text-[10px] leading-4 text-[#8C8A82]">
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
            <h1>LocaMAD · {t("Control de Permisos y Presupuesto de Proyecto")}</h1>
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
    <div className="locamad-no-print mt-3 rounded-2xl border border-[#E7E5E0] bg-white p-3">
      <label className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#A0784A]">
        {t("Fecha prevista de rodaje")}
        <input
          className="mt-1 h-9 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#1F2420] outline-none focus:border-[#14362B] sm:w-56"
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
