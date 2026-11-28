"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Copy, CornerDownRight, Printer, Shuffle, TriangleAlert, X } from "lucide-react";
import { formatearKm } from "@/lib/direccion";
import { ORIENTACIONES } from "@/lib/luz-solar";
import {
  FRANJAS,
  ORDEN_FRANJAS,
  asignarParada,
  calcularJornada,
  fechaLargaJornada,
  franjaSugerida,
  hhmm,
  horarioFranjas,
  moverParada,
  quitarParada,
  textoJornada,
  type FranjaId,
  type JornadaProyecto,
  type LocalizacionJornada,
  type ParadaCalculada,
} from "@/lib/jornada";
import { useToast } from "./ToastContext";

const etiquetaMono = "font-mono text-[11px] uppercase tracking-wider text-stone-500";
const campo = "h-9 rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]";
const botonIcono =
  "grid size-8 place-items-center rounded-[2px] border border-[#D6D3D1]/70 bg-white text-[#111111] transition-colors duration-200 hover:bg-[#F1F0EC] disabled:opacity-30";

function Franja({ id, horario }: { id: FranjaId; horario: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#111111]/70 pb-2">
      <div className="flex items-baseline gap-3">
        <span className="font-serif text-3xl font-light leading-none text-stone-400">{FRANJAS[id].numero}</span>
        <h3 className="font-serif text-2xl tracking-tight text-[#111111]">{FRANJAS[id].titulo}</h3>
      </div>
      <p className={etiquetaMono}>{horario}</p>
    </div>
  );
}

/** Versión para imprimir / PDF: editorial, sin controles. */
function HojaImpresa({ proyecto, jornada, paradas }: { proyecto: string; jornada: JornadaProyecto; paradas: readonly ParadaCalculada[] }) {
  const horarios = horarioFranjas(jornada.fecha);
  return (
    <div className="font-serif text-[10pt] leading-snug text-black">
      <p className="font-mono text-[8pt] uppercase tracking-[0.2em]">LocaMAD · Hoja de jornada de scouting</p>
      <h1 className="mt-2 border-b-2 border-black pb-2 text-[22pt] font-normal leading-tight tracking-tight">{proyecto}</h1>
      <p className="mt-2 text-[12pt] first-letter:uppercase">{fechaLargaJornada(jornada.fecha)}</p>
      <p className="font-mono text-[8pt] uppercase tracking-wider">
        Visita estimada por parada {jornada.visitaMin} min · Ocaso {hhmm(horarios.ocaso)}
      </p>
      {ORDEN_FRANJAS.map((franja) => {
        const delas = paradas.filter((p) => p.franja === franja);
        if (delas.length === 0) return null;
        const h = horarios[franja];
        return (
          <section className="mt-5 break-inside-avoid-page" key={franja}>
            <h2 className="flex items-baseline justify-between border-b border-black pb-1 text-[13pt] font-normal">
              <span>
                {FRANJAS[franja].numero} · {FRANJAS[franja].titulo}
              </span>
              <span className="font-mono text-[8pt] uppercase tracking-wider">
                {hhmm(h.inicio)}
                {h.fin !== null ? `–${hhmm(h.fin)}` : " →"}
              </span>
            </h2>
            {delas.map((p) => {
              const n = paradas.indexOf(p) + 1;
              return (
                <article className="mt-2 break-inside-avoid border-b border-black/30 pb-2" key={p.loc.id}>
                  {p.traslado && (
                    <p className="font-mono text-[8pt] uppercase tracking-wider">
                      ↓ {p.traslado.minutos} min · {formatearKm(p.traslado.km)}
                    </p>
                  )}
                  <p className="flex items-baseline justify-between gap-3 text-[12pt]">
                    <span>
                      {String(n).padStart(2, "0")} · {p.loc.nombre}
                    </span>
                    <span className="font-mono text-[9pt]">
                      {hhmm(p.llegada)}–{hhmm(p.fin)}
                    </span>
                  </p>
                  <p className="font-mono text-[8pt] uppercase tracking-wider">
                    {p.loc.direccion}
                    {Number.isFinite(p.loc.latitud) && Number.isFinite(p.loc.longitud) ? ` · ${p.loc.latitud.toFixed(5)}, ${p.loc.longitud.toFixed(5)}` : ""}
                  </p>
                  {p.avisos.map((aviso) => (
                    <p className="text-[9pt]" key={aviso}>
                      ⚠ {aviso}
                    </p>
                  ))}
                  {p.nota.trim() && <p className="text-[9pt] italic">Nota: {p.nota.trim()}</p>}
                </article>
              );
            })}
          </section>
        );
      })}
      {paradas.length === 0 && <p className="mt-6">(Sin paradas asignadas)</p>}
    </div>
  );
}

/** Hoja de jornada: reparte las localizaciones en franjas horarias con horarios, traslados y avisos de luz. */
export default function HojaJornada({
  proyecto,
  catalogo,
  idsProyecto,
  idsSeleccion,
  jornada,
  editable,
  onCambiar,
  onAbrirFicha,
}: {
  proyecto: string;
  catalogo: readonly LocalizacionJornada[];
  idsProyecto: readonly string[];
  idsSeleccion: readonly string[];
  jornada: JornadaProyecto;
  editable: boolean;
  onCambiar: (jornada: JornadaProyecto) => void;
  onAbrirFicha: (id: string) => void;
}) {
  const { avisar } = useToast();
  const [origen, setOrigen] = useState<"proyecto" | "seleccion">("proyecto");

  const horarios = useMemo(() => horarioFranjas(jornada.fecha), [jornada.fecha]);
  const paradas = useMemo(() => calcularJornada(jornada, catalogo), [jornada, catalogo]);
  const idsOrigen = origen === "seleccion" ? idsSeleccion : idsProyecto;
  const sinAsignar = useMemo(
    () => catalogo.filter((loc) => idsOrigen.includes(loc.id) && !jornada.paradas[loc.id]),
    [catalogo, idsOrigen, jornada.paradas],
  );
  const textoHorario = (franja: FranjaId) => {
    const h = horarios[franja];
    return `${hhmm(h.inicio)}${h.fin !== null ? ` – ${hhmm(h.fin)}` : " → cierre de jornada"}`;
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoJornada(proyecto, jornada, paradas));
      avisar("Hoja de jornada copiada: pégala en WhatsApp o en el correo al equipo.", "exito");
    } catch {
      avisar("No se pudo copiar. Revisa los permisos del portapapeles.", "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D6D3D1]/70 pb-5">
        <div>
          <p className={etiquetaMono}>Hoja de jornada · Scouting</p>
          <h2 className="mt-1 font-serif text-4xl font-normal leading-tight tracking-tight text-[#111111]">Jornada del día</h2>
          <p className="mt-1 font-serif text-lg italic text-stone-600 first-letter:uppercase">{fechaLargaJornada(jornada.fecha)}</p>
          <p className="mt-1 truncate font-mono text-[11px] uppercase tracking-wider text-stone-500">
            {proyecto} · {paradas.length} paradas · ocaso {hhmm(horarios.ocaso)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="flex h-9 items-center gap-1.5 rounded-[2px] border border-[#D6D3D1]/70 bg-white px-3.5 font-mono text-[11px] uppercase tracking-wider text-[#111111] hover:bg-[#F1F0EC]" onClick={() => void copiar()} type="button">
            <Copy size={13} /> Copiar hoja de jornada
          </button>
          <button className="flex h-9 items-center gap-1.5 rounded-[2px] bg-[#14362B] px-3.5 font-mono text-[11px] uppercase tracking-wider text-white hover:bg-[#0E271F]" onClick={() => window.print()} type="button">
            <Printer size={13} /> Imprimir / Guardar PDF
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className={`${etiquetaMono} flex flex-col gap-1`}>
          Fecha de scouting
          <input
            className={campo}
            disabled={!editable}
            onChange={(event) => event.target.value && onCambiar({ ...jornada, fecha: event.target.value })}
            type="date"
            value={jornada.fecha}
          />
        </label>
        <label className={`${etiquetaMono} flex flex-col gap-1`}>
          Visita por parada (min)
          <input
            className={`${campo} w-28`}
            disabled={!editable}
            max={480}
            min={5}
            onChange={(event) => onCambiar({ ...jornada, visitaMin: Math.min(480, Math.max(5, Math.floor(Number(event.target.value)) || jornada.visitaMin)) })}
            step={5}
            type="number"
            value={jornada.visitaMin}
          />
        </label>
      </div>

      {/* Franjas horarias */}
      <div className="mt-8 space-y-10">
        {ORDEN_FRANJAS.map((franja) => {
          const delas = paradas.filter((p) => p.franja === franja);
          return (
            <section aria-label={FRANJAS[franja].titulo} key={franja}>
              <Franja horario={textoHorario(franja)} id={franja} />
              <p className="mt-1.5 text-[12px] italic text-stone-500">{FRANJAS[franja].sugerencia}</p>
              {delas.length === 0 && (
                <p className="py-5 font-mono text-[11px] uppercase tracking-wider text-stone-400">Sin paradas en esta franja</p>
              )}
              {delas.map((p, indice) => {
                const numero = paradas.indexOf(p) + 1;
                return (
                  <div key={p.loc.id}>
                    {p.traslado && (
                      <p className="flex items-center gap-1.5 py-2 pl-12 font-mono text-[11px] uppercase tracking-wider text-stone-500">
                        <CornerDownRight size={12} /> {p.traslado.minutos} min en coche · {formatearKm(p.traslado.km)}
                      </p>
                    )}
                    <article className="border-b border-[#D6D3D1]/50 py-4">
                      <div className="flex gap-4">
                        <span className="w-8 shrink-0 font-serif text-3xl font-light leading-none text-stone-400">{String(numero).padStart(2, "0")}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <button
                              className="text-left font-serif text-xl leading-tight tracking-tight text-[#111111] underline decoration-stone-300 underline-offset-4 transition-colors hover:decoration-[#111111]"
                              onClick={() => onAbrirFicha(p.loc.id)}
                              type="button"
                            >
                              {p.loc.nombre}
                            </button>
                            <p className="font-mono text-[13px] uppercase tracking-wider text-[#111111]">
                              {hhmm(p.llegada)} – {hhmm(p.fin)}
                            </p>
                          </div>
                          <p className="mt-1 font-mono text-[11px] uppercase leading-5 tracking-wider text-stone-500">
                            {[p.loc.direccion, p.loc.distrito || p.loc.municipio].filter(Boolean).join(" · ")}
                            {Number.isFinite(p.loc.latitud) && Number.isFinite(p.loc.longitud) ? ` · ${p.loc.latitud.toFixed(4)}, ${p.loc.longitud.toFixed(4)}` : ""}
                          </p>
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-stone-500">
                            {[p.loc.esZbedepCentro ? "ZBEDEP" : null, p.loc.espacioBaseProd ? "Base prod." : "Sin base", `Fachada ${ORIENTACIONES.find((o) => o.id === p.loc.orientacion)?.id ?? ""}`]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {p.avisos.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {p.avisos.map((aviso) => (
                                <li className="flex items-start gap-1.5 text-[12px] leading-5 text-[#8A5A1E]" key={aviso}>
                                  <TriangleAlert className="mt-1 shrink-0" size={12} />
                                  {aviso}
                                </li>
                              ))}
                            </ul>
                          )}
                          {editable ? (
                            <input
                              aria-label={`Nota de la parada ${p.loc.nombre}`}
                              className={`${campo} mt-3 w-full`}
                              maxLength={500}
                              onChange={(event) =>
                                onCambiar({ ...jornada, paradas: { ...jornada.paradas, [p.loc.id]: { ...jornada.paradas[p.loc.id], nota: event.target.value } } })
                              }
                              placeholder="Nota de la parada: revisar acceso de furgonetas, pedir permiso de corte…"
                              value={p.nota}
                            />
                          ) : (
                            p.nota.trim() && <p className="mt-2 font-serif text-[14px] italic text-stone-600">«{p.nota.trim()}»</p>
                          )}
                        </div>
                        {editable && (
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <div className="flex gap-1">
                              <button aria-label="Subir parada" className={botonIcono} disabled={indice === 0} onClick={() => onCambiar(moverParada(jornada, p.loc.id, -1))} type="button">
                                <ArrowUp size={14} />
                              </button>
                              <button aria-label="Bajar parada" className={botonIcono} disabled={indice === delas.length - 1} onClick={() => onCambiar(moverParada(jornada, p.loc.id, 1))} type="button">
                                <ArrowDown size={14} />
                              </button>
                              <button aria-label="Quitar de la jornada" className={botonIcono} onClick={() => onCambiar(quitarParada(jornada, p.loc.id))} title="Quitar de la jornada" type="button">
                                <X size={14} />
                              </button>
                            </div>
                            <select
                              aria-label="Cambiar de franja"
                              className="h-8 rounded-[2px] border border-[#D6D3D1]/70 bg-white px-1.5 font-mono text-[10px] uppercase tracking-wider text-[#111111] outline-none focus:border-[#14362B]"
                              onChange={(event) => onCambiar(asignarParada(jornada, p.loc.id, event.target.value as FranjaId))}
                              value={p.franja}
                            >
                              {ORDEN_FRANJAS.map((id) => (
                                <option key={id} value={id}>{FRANJAS[id].corta}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </article>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      {/* Localizaciones sin asignar */}
      <section aria-label="Localizaciones sin asignar" className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#111111]/70 pb-2">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-3xl font-light leading-none text-stone-400">··</span>
            <h3 className="font-serif text-2xl tracking-tight text-[#111111]">Sin asignar</h3>
            <span className={etiquetaMono}>{sinAsignar.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div aria-label="Origen de las localizaciones" className="flex rounded-[2px] border border-[#D6D3D1]/70 bg-white p-0.5" role="group">
              {(
                [
                  ["proyecto", `Proyecto (${idsProyecto.length})`],
                  ["seleccion", `Selección (${idsSeleccion.length})`],
                ] as const
              ).map(([id, etiqueta]) => (
                <button
                  aria-pressed={origen === id}
                  className={`h-7 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-wider transition-colors duration-200 ${
                    origen === id ? "bg-[#14362B] text-white" : "text-stone-600 hover:text-[#111111]"
                  }`}
                  key={id}
                  onClick={() => setOrigen(id)}
                  type="button"
                >
                  {etiqueta}
                </button>
              ))}
            </div>
            {editable && sinAsignar.length > 0 && (
              <button
                className="flex h-8 items-center gap-1.5 rounded-[2px] border border-[#D6D3D1]/70 bg-white px-3 font-mono text-[10px] uppercase tracking-wider text-[#111111] hover:bg-[#F1F0EC]"
                onClick={() => onCambiar(sinAsignar.reduce((acumulada, loc) => asignarParada(acumulada, loc.id, franjaSugerida(loc.orientacion)), jornada))}
                title="Mañana: fachadas al este · Tarde: oeste y sur · Mediodía: el resto"
                type="button"
              >
                <Shuffle size={12} /> Repartir por orientación
              </button>
            )}
          </div>
        </div>
        {sinAsignar.length === 0 ? (
          <p className="py-5 font-mono text-[11px] uppercase tracking-wider text-stone-400">
            {idsOrigen.length === 0 ? (origen === "seleccion" ? "Marca localizaciones en el listado para usarlas aquí" : "Este proyecto aún no tiene localizaciones") : "Todas las localizaciones están asignadas"}
          </p>
        ) : (
          <ul>
            {sinAsignar.map((loc) => (
              <li className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6D3D1]/50 py-3" key={loc.id}>
                <div className="min-w-0">
                  <button className="text-left font-serif text-lg leading-tight text-[#111111] hover:underline" onClick={() => onAbrirFicha(loc.id)} type="button">
                    {loc.nombre}
                  </button>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                    {loc.distrito || loc.municipio} · Fachada {loc.orientacion} · sugerida: {FRANJAS[franjaSugerida(loc.orientacion)].corta}
                  </p>
                </div>
                {editable && (
                  <div className="flex gap-1" role="group" aria-label={`Asignar ${loc.nombre} a una franja`}>
                    {ORDEN_FRANJAS.map((id) => (
                      <button
                        className="h-8 rounded-[2px] border border-[#D6D3D1]/70 bg-white px-2.5 font-mono text-[10px] uppercase tracking-wider text-[#111111] transition-colors duration-200 hover:border-[#14362B] hover:bg-[#F1F0EC]"
                        key={id}
                        onClick={() => onCambiar(asignarParada(jornada, loc.id, id))}
                        type="button"
                      >
                        {FRANJAS[id].corta}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="locamad-doc-print locamad-doc-print-jornada">
            <HojaImpresa jornada={jornada} paradas={paradas} proyecto={proyecto} />
          </div>,
          document.body,
        )}
    </div>
  );
}
