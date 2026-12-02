"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, CornerDownRight, LoaderCircle, Plus, TriangleAlert, X } from "lucide-react";
import { MAX_PARADAS, anadirParadas, calcularRuta, guardarJornada, hhmm, nuevaJornada, type Jornada, type LocalizacionJornada, type PlanProyecto } from "@/lib/jornada";
import { formatearKm } from "@/lib/direccion";
import { fechaIsoMadrid } from "@/lib/solar";
import { DatosOperativos, IndicadorPreparacion, InsigniaEstado, preparacionDe } from "./OperativaParada";
import { useIdioma } from "./IdiomaContexto";

const campo = "h-10 w-full min-w-0 rounded-md border border-[#D6D3D1]/70 bg-white px-3 text-sm text-[#111111] outline-none focus:border-[#14362B]";
const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");

export interface ResultadoEnvio {
  plan: PlanProyecto;
  jornadaId: string;
  titulo: string;
  anadidas: number;
  yaEstaban: number;
  abrir: boolean;
}

/**
 * Envía una o varias localizaciones a una jornada (existente o nueva) del proyecto. Antes de confirmar enseña, para cada
 * una, dónde quedaría en la hoja: hora estimada, traslado desde la parada anterior, avisos y su nivel de preparación.
 */
export default function EnviarAJornada({
  ids,
  catalogo,
  plan,
  proyecto,
  onConfirmar,
  onCerrar,
}: {
  ids: readonly string[];
  catalogo: readonly LocalizacionJornada[];
  plan: PlanProyecto;
  proyecto: string;
  onConfirmar: (resultado: ResultadoEnvio) => void;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const hoy = fechaIsoMadrid();
  // Se propone la próxima jornada a la que aún no se hayan enviado todas; si todas las contienen, una nueva.
  const faltan = (j: Jornada) => ids.some((id) => !j.paradas.some((p) => p.id === id));
  const propuesta = plan.jornadas.find((j) => j.fecha >= hoy && faltan(j)) ?? plan.jornadas.find(faltan) ?? null;
  const [destino, setDestino] = useState<string>(propuesta?.id ?? "nueva");
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [enviando, setEnviando] = useState(false);
  const cerrar = useRef<HTMLButtonElement>(null);
  const alCerrar = useRef(onCerrar);

  useEffect(() => {
    alCerrar.current = onCerrar;
  });
  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.stopImmediatePropagation();
      alCerrar.current();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, []);

  const nueva = useMemo(() => nuevaJornada(titulo, fecha || hoy), [titulo, fecha, hoy]);
  const base: Jornada | null = destino === "nueva" ? nueva : (plan.jornadas.find((j) => j.id === destino) ?? null);
  const localizaciones = ids.map((id) => catalogo.find((l) => l.id === id)).filter((l): l is LocalizacionJornada => Boolean(l));
  const yaEstan = base ? localizaciones.filter((l) => base.paradas.some((p) => p.id === l.id)) : [];
  const nuevas = localizaciones.filter((l) => !yaEstan.includes(l));
  const simulada = base ? anadirParadas(base, nuevas.map((l) => l.id)) : null;
  const caben = simulada ? simulada.paradas.length - (base?.paradas.length ?? 0) : 0;
  const llena = nuevas.length > caben;
  const calculo = simulada ? calcularRuta(simulada, catalogo) : [];
  const vistaPrevia = calculo.filter((p) => nuevas.some((l) => l.id === p.parada.id));
  const puedeEnviar = Boolean(base) && caben > 0 && (destino !== "nueva" || Boolean(fecha));

  const enviar = (abrir: boolean) => {
    if (!simulada || !puedeEnviar || enviando) return;
    setEnviando(true);
    onConfirmar({ plan: guardarJornada(plan, simulada), jornadaId: simulada.id, titulo: simulada.titulo || `${t("Jornada")} ${fechaCorta(simulada.fecha)}`, anadidas: caben, yaEstaban: yaEstan.length, abrir });
  };

  return createPortal(
    <div className="locamad-no-print fixed inset-0 z-[3100] flex items-end justify-center bg-[#0E1A15]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onCerrar}>
      <div
        aria-label={t("Enviar a jornada")}
        aria-modal="true"
        className="flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:max-h-[92dvh] sm:rounded-2xl"
        onClick={(evento) => evento.stopPropagation()}
        role="dialog"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">
              {t("Hoja de jornada")} · {proyecto}
            </p>
            <h2 className="flex items-center gap-2 font-serif text-2xl text-[#14362B]">
              <CalendarClock aria-hidden="true" className="shrink-0 text-[#A0784A]" size={20} />
              {localizaciones.length === 1 ? t("Enviar a jornada") : `${t("Enviar a jornada")} (${localizaciones.length})`}
            </h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-10 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={onCerrar} ref={cerrar} type="button">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
          <section>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">{t("Jornada de destino")}</p>
            <div className="mt-1.5 grid gap-2">
              <select aria-label={t("Jornada de destino")} className={campo} onChange={(evento) => setDestino(evento.target.value)} value={destino}>
                {plan.jornadas.map((j) => (
                  <option key={j.id} value={j.id}>
                    {fechaCorta(j.fecha)} — {j.titulo || t("Sin título")} ({j.paradas.length})
                  </option>
                ))}
                <option value="nueva">{t("＋ Nueva jornada…")}</option>
              </select>
              {destino === "nueva" && (
                <div className="grid gap-2 rounded-xl border border-dashed border-[#D6D3D1] bg-white p-3 sm:grid-cols-[10rem_1fr]">
                  <label className="grid gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B6962]">
                    {t("Fecha")}
                    <input className={campo} onChange={(evento) => setFecha(evento.target.value)} required type="date" value={fecha} />
                  </label>
                  <label className="grid gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B6962]">
                    {t("Título")}
                    <input className={campo} maxLength={80} onChange={(evento) => setTitulo(evento.target.value)} placeholder="Scouting Centro – Retiro" value={titulo} />
                  </label>
                </div>
              )}
            </div>
          </section>

          <section>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A0784A]">{t("Cómo quedaría en la hoja")}</p>
            {yaEstan.length > 0 && (
              <p className="mt-1.5 text-xs text-[#6B6962]" role="status">
                {yaEstan.length === 1 ? `«${yaEstan[0].nombre}» ${t("ya está en esta jornada.")}` : `${yaEstan.length} ${t("localizaciones ya están en esta jornada.")}`}
              </p>
            )}
            {llena && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-[#A24E32]" role="alert">
                <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={13} /> {t("La jornada admite como máximo")} {MAX_PARADAS} {t("paradas")}.
              </p>
            )}
            <ul className="mt-2 space-y-2.5">
              {vistaPrevia.map((p) => {
                const desde = p.desdeId ? calculo.find((otra) => otra.parada.id === p.desdeId)?.loc?.nombre : null;
                const preparacion = preparacionDe(p.loc, simulada?.fecha);
                return (
                  <li className="rounded-xl border border-[#D6D3D1]/70 bg-white p-3" key={p.parada.id}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-serif text-lg leading-tight text-[#111111]">{p.loc?.nombre}</p>
                        <p className="mt-0.5 text-xs text-[#6B6962]">{[p.loc?.distrito || p.loc?.municipio, p.loc?.tipoEspacio].filter(Boolean).join(" · ")}</p>
                      </div>
                      <p className="shrink-0 font-mono text-[12px] uppercase tracking-wider text-[#111111]">
                        {hhmm(p.llegada)} – {hhmm(p.fin)}
                      </p>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-stone-500">
                      <CornerDownRight aria-hidden="true" size={12} />
                      {p.traslado ? (
                        <>
                          {p.traslado.minutos} min {t("en coche")} · {formatearKm(p.traslado.km)}
                          {desde ? <span className="normal-case tracking-normal"> · {t("desde")} «{desde}»</span> : null}
                        </>
                      ) : (
                        <span className="normal-case tracking-normal">{t("Primera parada de la jornada: sin traslado previo")}</span>
                      )}
                    </p>
                    {p.loc?.operativa && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <InsigniaEstado estado={p.loc.operativa.estado} />
                        {preparacion && <IndicadorPreparacion resultado={preparacion} />}
                      </div>
                    )}
                    {p.loc?.operativa && <DatosOperativos fechaJornada={simulada?.fecha} loc={p.loc} />}
                    {p.avisos.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {p.avisos.slice(0, 3).map((aviso) => (
                          <li className={`flex items-start gap-1.5 text-[12px] leading-5 ${aviso.tono === "alerta" ? "font-semibold text-[#A24E32]" : "text-[#8A5A1E]"}`} key={aviso.texto}>
                            <TriangleAlert aria-hidden="true" className="mt-1 shrink-0" size={12} />
                            {aviso.texto}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
              {vistaPrevia.length === 0 && yaEstan.length === 0 && <li className="text-sm text-[#6B6962]">{t("No hay localizaciones que enviar.")}</li>}
            </ul>
          </section>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#D6D3D1]/70 bg-white px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <button className="flex h-11 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-5 text-sm font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:opacity-40" disabled={!puedeEnviar || enviando} onClick={() => enviar(false)} type="button">
            {enviando ? <LoaderCircle aria-hidden="true" className="animate-spin" size={15} /> : <Plus aria-hidden="true" size={15} />} {t("Añadir a la jornada")}
          </button>
          <button className="flex h-11 items-center gap-1.5 rounded-full bg-[#14362B] px-5 text-sm font-semibold text-white hover:bg-[#0E271F] disabled:opacity-40" disabled={!puedeEnviar || enviando} onClick={() => enviar(true)} type="button">
            <CalendarClock aria-hidden="true" size={15} /> {t("Añadir y abrir la hoja")}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
