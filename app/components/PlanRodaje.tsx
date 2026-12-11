"use client";

// Plan de Rodaje / Desglose de secuencias del proyecto activo. SOLO equipo de gestión: el llamador no lo monta en vista de
// cliente ni para invitados.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, Trash2, TriangleAlert, Umbrella, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { leerCoverSet } from "@/lib/cover-sets";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import { construirPlanRodaje, guardarSecuencia, type DatosPlanRodaje, type FilaPlan, type GrupoPlan } from "@/lib/plan-rodaje";
import {
  EFECTOS_SECUENCIA,
  INTERIOR_EXTERIOR,
  MAX_MINUTOS_SECUENCIA,
  MAX_NUMERO_SECUENCIA,
  MAX_SINOPSIS,
  etiquetaEfecto,
  etiquetaInteriorExterior,
  formatoDuracion,
  formatoPaginas,
  leerPaginas,
  leerSecuencias,
  nuevaSecuencia,
  quitarSecuencia,
  type EfectoSecuencia,
  type InteriorExterior,
  type SecuenciaLocalizacion,
} from "@/lib/secuencias-localizacion";

type Agrupacion = "jornada" | "localizacion";

interface Borrador {
  secuencia: SecuenciaLocalizacion;
  localizacionId: string;
  /** Localización en la que está guardada; null si es nueva. */
  origen: string | null;
  paginas: string;
}

const campo = "mt-1 h-10 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal text-[#111111] outline-none focus:border-[#718a72]";
const rotulo = "block text-[11px] font-semibold text-[#31382f]";
const CLASE_EFECTO: Record<EfectoSecuencia, string> = {
  dia: "bg-[#fbf0d2] text-[#8a6410]",
  noche: "bg-[#e3e8f1] text-[#33476b]",
  atardecer: "bg-[#f6e1d3] text-[#9a4a22]",
};

const fechaCorta = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export default function PlanRodaje({
  nombreProyecto,
  datos,
  editable,
  gestionDe,
  onCambiar,
  onAbrirLocalizacion,
  onNotificar,
  onClose,
}: {
  nombreProyecto: string | null;
  datos: DatosPlanRodaje;
  editable: boolean;
  gestionDe: (localizacionId: string) => Partial<GestionLocalizacion> | undefined;
  onCambiar: (localizacionId: string, secuencias: SecuenciaLocalizacion[]) => void;
  onAbrirLocalizacion: (localizacionId: string) => void;
  onNotificar: (mensaje: string) => void;
  onClose: () => void;
}) {
  const { t } = useIdioma();
  const [agrupacion, setAgrupacion] = useState<Agrupacion>("jornada");
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [porQuitar, setPorQuitar] = useState<string | null>(null);
  const plan = construirPlanRodaje(datos);
  const localizaciones = [...datos.localizaciones].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const grupos = agrupacion === "jornada" ? plan.porJornada : plan.porLocalizacion;
  const editando = borrador !== null;

  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      if (editando) setBorrador(null);
      else onClose();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onClose, editando]);

  const anadir = () => {
    if (localizaciones.length === 0) return;
    const proyecto = datos.proyectoId === "todos" ? {} : { proyectoId: datos.proyectoId };
    setBorrador({ secuencia: { ...nuevaSecuencia(), ie: "int", ...proyecto }, localizacionId: localizaciones[0].id, origen: null, paginas: "" });
  };
  const editar = (fila: FilaPlan) =>
    setBorrador({ secuencia: fila.secuencia, localizacionId: fila.localizacion.id, origen: fila.localizacion.id, paginas: fila.secuencia.octavos ? formatoPaginas(fila.secuencia.octavos) : "" });
  const cambiar = (cambios: Partial<SecuenciaLocalizacion>) => setBorrador((actual) => actual && { ...actual, secuencia: { ...actual.secuencia, ...cambios } });

  const guardar = () => {
    if (!borrador) return;
    const octavos = leerPaginas(borrador.paginas);
    if (borrador.paginas.trim() && octavos === null) return onNotificar("Páginas no válidas: escribe 2, 3/8 o 1 3/8.");
    const cambios = guardarSecuencia(gestionDe, { ...borrador.secuencia, octavos: octavos ?? undefined }, borrador.localizacionId, borrador.origen);
    if (!cambios) return onNotificar("Esa localización ya tiene el máximo de secuencias.");
    for (const cambio of cambios) onCambiar(cambio.localizacionId, cambio.secuencias);
    setBorrador(null);
  };
  const quitar = (fila: FilaPlan) => {
    onCambiar(fila.localizacion.id, quitarSecuencia(leerSecuencias(gestionDe(fila.localizacion.id)?.secuencias), fila.secuencia.id));
    setPorQuitar(null);
  };

  const jornadasDelBorrador = borrador ? datos.jornadas.filter((j) => j.paradas.some((p) => p.id === borrador.localizacionId)) : [];
  const planBHeredado = borrador ? leerCoverSet(gestionDe(borrador.localizacionId)?.coverSet).planB?.id : undefined;

  const resumenGrupo = (grupo: GrupoPlan) =>
    [
      `${grupo.filas.length} ${t(grupo.filas.length === 1 ? "secuencia" : "secuencias")}`,
      grupo.octavos > 0 ? `${formatoPaginas(grupo.octavos)} ${t("págs.")}` : "",
      grupo.minutos > 0 ? formatoDuracion(grupo.minutos) : "",
    ]
      .filter(Boolean)
      .join(" · ");

  const formulario = borrador && (
    <form
      aria-label={t(borrador.origen ? "Editar secuencia" : "Nueva secuencia")}
      className="rounded-2xl border border-[#C5A45D] bg-white p-4"
      data-plan-formulario=""
      onSubmit={(evento) => {
        evento.preventDefault();
        guardar();
      }}
    >
      <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{t(borrador.origen ? "Editar secuencia" : "Nueva secuencia")}</h3>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className={rotulo}>
          {t("Nº / código")}
          <input autoFocus className={campo} data-plan-campo="numero" maxLength={MAX_NUMERO_SECUENCIA} onChange={(e) => cambiar({ numero: e.target.value })} placeholder="12A" value={borrador.secuencia.numero} />
        </label>
        <label className={rotulo}>
          INT / EXT
          <select className={campo} data-plan-campo="ie" onChange={(e) => cambiar({ ie: (e.target.value || undefined) as InteriorExterior | undefined })} value={borrador.secuencia.ie ?? ""}>
            <option value="">{t("Sin indicar")}</option>
            {INTERIOR_EXTERIOR.map((o) => (
              <option key={o.id} value={o.id}>
                {o.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label className={rotulo}>
          {t("Efecto")}
          <select className={campo} data-plan-campo="efecto" onChange={(e) => cambiar({ efecto: e.target.value as EfectoSecuencia })} value={borrador.secuencia.efecto}>
            {EFECTOS_SECUENCIA.map((o) => (
              <option key={o.id} value={o.id}>
                {t(o.etiqueta)}
              </option>
            ))}
          </select>
        </label>
        <label className={rotulo}>
          {t("Páginas")}
          <input className={campo} data-plan-campo="paginas" maxLength={8} onChange={(e) => setBorrador({ ...borrador, paginas: e.target.value })} placeholder="1 3/8" value={borrador.paginas} />
        </label>
        <label className={rotulo}>
          {t("Duración (min)")}
          <input
            className={campo}
            data-plan-campo="minutos"
            inputMode="numeric"
            max={MAX_MINUTOS_SECUENCIA}
            min={0}
            onChange={(e) => cambiar({ minutos: Number(e.target.value) > 0 ? Number(e.target.value) : null })}
            type="number"
            value={borrador.secuencia.minutos ?? ""}
          />
        </label>
      </div>
      <label className={`${rotulo} mt-3`}>
        {t("Sinopsis breve")}
        <input className={campo} data-plan-campo="sinopsis" maxLength={MAX_SINOPSIS} onChange={(e) => cambiar({ sinopsis: e.target.value })} value={borrador.secuencia.sinopsis ?? ""} />
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className={rotulo}>
          {t("Localización principal")}
          <select className={campo} data-plan-campo="localizacion" onChange={(e) => setBorrador({ ...borrador, localizacionId: e.target.value, secuencia: { ...borrador.secuencia, jornadaId: undefined } })} value={borrador.localizacionId}>
            {localizaciones.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className={rotulo}>
          Cover Set ({t("opcional")})
          <select className={campo} data-plan-campo="cover" onChange={(e) => cambiar({ coverSetId: e.target.value || undefined })} value={borrador.secuencia.coverSetId ?? ""}>
            <option value="">
              {planBHeredado ? `${t("Plan B de la localización")}: ${datos.catalogoCover.find((c) => c.id === planBHeredado)?.nombre ?? "—"}` : t("Sin Cover Set")}
            </option>
            {localizaciones
              .filter((l) => l.id !== borrador.localizacionId)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                  {leerCoverSet(l.gestion?.coverSet).apta ? " ☂" : ""}
                </option>
              ))}
          </select>
        </label>
        <label className={rotulo}>
          {t("Jornada")}
          <select className={campo} data-plan-campo="jornada" disabled={jornadasDelBorrador.length === 0} onChange={(e) => cambiar({ jornadaId: e.target.value || undefined })} value={borrador.secuencia.jornadaId ?? ""}>
            <option value="">{t(jornadasDelBorrador.length === 0 ? "La localización no está en ninguna jornada" : "La primera de la localización")}</option>
            {jornadasDelBorrador.map((j) => (
              <option key={j.id} value={j.id}>
                {fechaCorta(j.fecha)}
                {j.titulo ? ` · ${j.titulo}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button className="h-10 rounded-full px-4 text-xs font-semibold text-[#4A4842] hover:bg-[#F0EEE9] sm:h-9" onClick={() => setBorrador(null)} type="button">
          {t("Cancelar")}
        </button>
        <button className="h-10 rounded-full bg-[#14362B] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F] sm:h-9" data-plan-guardar="" type="submit">
          {t("Guardar secuencia")}
        </button>
      </div>
    </form>
  );

  return createPortal(
    <div aria-label={t("Plan de Rodaje")} aria-modal="true" className="locamad-no-print fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4" data-plan-rodaje="" role="dialog">
      <div className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F5F3EE] shadow-xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#C5A45D]/60 bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
              {t("Desglose de secuencias")} · {nombreProyecto ?? t("Todos los proyectos")}
            </p>
            <h2 className="font-serif text-2xl font-normal tracking-tight text-[#14362B]">{t("Plan de Rodaje")}</h2>
          </div>
          <div className="flex items-center gap-2">
            {editable && (
              <button className="flex h-10 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F] disabled:opacity-50 sm:h-9" data-plan-anadir="" disabled={localizaciones.length === 0} onClick={anadir} type="button">
                <Plus aria-hidden="true" size={14} /> {t("Añadir secuencia")}
              </button>
            )}
            <button aria-label={t("Cerrar")} className="grid size-10 place-items-center rounded-full text-[#4A4842] hover:bg-[#F0EEE9] sm:size-9" onClick={onClose} type="button">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] text-[#31382f]" data-plan-totales="">
              {plan.totales.secuencias} {t("secuencias")} · {formatoPaginas(plan.totales.octavos)} {t("págs.")} · {formatoDuracion(plan.totales.minutos)}
              {plan.totales.conAvisos > 0 && (
                <span className="text-[#9a4338]">
                  {" "}
                  · {plan.totales.conAvisos} {t("con avisos")}
                </span>
              )}
            </p>
            <div aria-label={t("Agrupar por")} className="flex overflow-hidden rounded-full border border-[#14362B]/25 bg-white" role="group">
              {(
                [
                  ["jornada", "Por jornada"],
                  ["localizacion", "Por localización"],
                ] as const
              ).map(([id, etiqueta]) => (
                <button aria-pressed={agrupacion === id} className={`min-h-10 px-3.5 text-xs font-semibold sm:min-h-8 ${agrupacion === id ? "bg-[#14362B] text-white" : "text-[#14362B] hover:bg-[#F1F4F1]"}`} data-plan-agrupar={id} key={id} onClick={() => setAgrupacion(id)} type="button">
                  {t(etiqueta)}
                </button>
              ))}
            </div>
          </div>

          {formulario}

          {plan.totales.secuencias === 0 && !borrador && (
            <p className="rounded-2xl border border-dashed border-[#C5A45D] bg-white p-6 text-center text-xs text-[#5D645B]">
              {t(localizaciones.length === 0 ? "Asigna localizaciones al proyecto para desglosar sus secuencias." : "Todavía no hay secuencias en este proyecto.")}
            </p>
          )}

          {grupos.map((grupo) => (
            <section className="overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-white" data-plan-grupo={grupo.id} key={grupo.id}>
              <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-[#F0EEE9] px-4 py-2.5">
                <h3 className="font-serif text-base text-[#14362B]">
                  {agrupacion === "localizacion" ? (
                    grupo.titulo
                  ) : grupo.fecha ? (
                    <>
                      <span className="font-mono text-xs text-[#7D5A30]">{fechaCorta(grupo.fecha)}</span> {grupo.titulo}
                    </>
                  ) : (
                    t("Sin jornada")
                  )}
                </h3>
                <span className="font-mono text-[11px] text-[#5D645B]">{resumenGrupo(grupo)}</span>
                {grupo.luz && (
                  <p className={`w-full text-[11px] ${grupo.luz.necesarios > grupo.luz.disponibles ? "font-semibold text-[#9a4338]" : "text-[#5D645B]"}`} data-plan-luz="">
                    {t("Exteriores de día")}: {formatoDuracion(grupo.luz.necesarios)} · {t("luz disponible")}: {formatoDuracion(grupo.luz.disponibles)} ({t("ocaso")} {grupo.luz.ocaso})
                  </p>
                )}
              </header>
              <ul className="divide-y divide-[#F0EEE9]">
                {grupo.filas.map((fila) => {
                  const { secuencia } = fila;
                  const clave = `${fila.localizacion.id}-${secuencia.id}`;
                  return (
                    <li className="grid grid-cols-[2.75rem_1fr_auto] gap-2 px-3 py-3 sm:grid-cols-[3.25rem_1fr_auto] sm:gap-3 sm:px-4" data-plan-secuencia={secuencia.id} key={clave}>
                      <span className="font-mono text-base font-semibold text-[#14362B] [overflow-wrap:anywhere]">{secuencia.numero || "—"}</span>
                      <div className="min-w-0 text-xs text-[#31382f]">
                        <p className="flex flex-wrap items-center gap-1.5">
                          {secuencia.ie && <span className="rounded border border-[#14362B]/25 px-1.5 font-mono text-[10px] font-semibold">{etiquetaInteriorExterior(secuencia.ie)}</span>}
                          <span className={`rounded px-1.5 text-[10px] font-semibold uppercase ${CLASE_EFECTO[secuencia.efecto]}`}>{t(etiquetaEfecto(secuencia.efecto))}</span>
                          {agrupacion === "jornada" ? (
                            <button className="min-w-0 text-left font-semibold underline [overflow-wrap:anywhere]" onClick={() => onAbrirLocalizacion(fila.localizacion.id)} type="button">
                              {fila.localizacion.nombre}
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-[#5D645B]">{fila.jornada ? fechaCorta(fila.jornada.fecha) : t("Sin jornada")}</span>
                          )}
                          <span className="font-mono text-[11px] text-[#6B6962]">
                            {[secuencia.octavos ? `${formatoPaginas(secuencia.octavos)} ${t("págs.")}` : "", secuencia.minutos ? formatoDuracion(secuencia.minutos) : ""].filter(Boolean).join(" · ")}
                          </span>
                        </p>
                        {secuencia.sinopsis && <p className="mt-1 [overflow-wrap:anywhere]">{secuencia.sinopsis}</p>}
                        {fila.cover && (
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5D645B]" data-plan-cover="">
                            <Umbrella aria-hidden="true" size={11} /> Cover Set: {fila.cover.nombre}
                            <span className={fila.cover.permiso.nivel === "ok" ? "text-[#2c6b44]" : "text-[#8a6410]"}> · {t(fila.cover.permiso.etiqueta)}</span>
                          </p>
                        )}
                        {fila.avisos.length > 0 && (
                          <ul className="mt-1.5 flex flex-wrap gap-1.5">
                            {fila.avisos.map((aviso) => (
                              <li className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] ${aviso.nivel === "rojo" ? "bg-[#f1e3e0] text-[#9a4338]" : "bg-[#fbf0d2] text-[#8a6410]"}`} data-plan-aviso={aviso.tipo} key={`${aviso.tipo}-${aviso.texto}`}>
                                <TriangleAlert aria-hidden="true" className="shrink-0" size={11} /> {t(aviso.texto)} {aviso.detalle}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-1 sm:flex-row">
                        {editable &&
                          (porQuitar === clave ? (
                            <button className="min-h-9 rounded-full bg-[#f1e3e0] px-3 text-[11px] font-semibold text-[#9a4338]" data-plan-confirmar-quitar="" onBlur={() => setPorQuitar(null)} onClick={() => quitar(fila)} type="button">
                              {t("¿Quitar?")}
                            </button>
                          ) : (
                            <>
                              <button aria-label={`${t("Editar secuencia")} ${secuencia.numero}`} className="grid size-9 place-items-center rounded-full text-[#4A4842] hover:bg-[#F0EEE9]" data-plan-editar="" onClick={() => editar(fila)} type="button">
                                <Pencil size={14} />
                              </button>
                              <button aria-label={`${t("Quitar secuencia")} ${secuencia.numero}`} className="grid size-9 place-items-center rounded-full text-[#4A4842] hover:bg-[#F0EEE9]" data-plan-quitar="" onClick={() => setPorQuitar(clave)} type="button">
                                <Trash2 size={14} />
                              </button>
                            </>
                          ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
