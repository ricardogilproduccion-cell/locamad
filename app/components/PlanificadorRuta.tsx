"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import * as SunCalc from "suncalc";
import { ArrowDown, ArrowUp, Copy, Printer, X } from "lucide-react";
import type { Localizacion } from "./ExploradorLocalizaciones";
import { distanciaUrbanaKm, formatearKm, urlGoogleMaps, type PuntoGeo } from "@/lib/direccion";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";

const VELOCIDAD_URBANA_KMH = 28;
const APARCAMIENTO_MIN = 10;
const MADRID: PuntoGeo = { latitud: 40.4168, longitud: -3.7038 };
const DURACION_POR_DEFECTO_MIN = 45;

const formatoMinutosMadrid = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Europe/Madrid",
});

function minutosMadrid(fecha: Date) {
  const partes = formatoMinutosMadrid.formatToParts(fecha);
  const hora = Number(partes.find((parte) => parte.type === "hour")?.value ?? 0) % 24;
  const minuto = Number(partes.find((parte) => parte.type === "minute")?.value ?? 0);
  return hora * 60 + minuto;
}

const hhmm = (minutos: number) =>
  `${String(Math.floor(minutos / 60) % 24).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

function aMinutos(hora: string) {
  const [h, m] = hora.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9 * 60;
}

type TonoLuz = "dia" | "dorada" | "noche" | "desconocida";

// Estado de la luz solar en Madrid en el minuto indicado del día elegido.
function estadoLuz(fechaISO: string, minutos: number): { texto: string; tono: TonoLuz } {
  const t = SunCalc.getTimes(new Date(`${fechaISO}T12:00:00`), MADRID.latitud, MADRID.longitud);
  const convertir = (fecha: Date | null) => (fecha && !Number.isNaN(fecha.getTime()) ? minutosMadrid(fecha) : null);
  const orto = convertir(t.sunrise);
  const doradaManana = convertir(t.goldenHourEnd);
  const doradaTarde = convertir(t.goldenHour);
  const ocaso = convertir(t.sunset);
  if (orto === null || doradaManana === null || doradaTarde === null || ocaso === null) {
    return { texto: "Sin datos de luz", tono: "desconocida" };
  }
  if (minutos < orto) return { texto: `Noche (orto ${hhmm(orto)})`, tono: "noche" };
  if (minutos <= doradaManana) return { texto: "Hora dorada de mañana", tono: "dorada" };
  if (minutos < doradaTarde) return { texto: "Luz de día", tono: "dia" };
  if (minutos <= ocaso) return { texto: "Hora dorada de tarde", tono: "dorada" };
  return { texto: `Noche (ocaso ${hhmm(ocaso)})`, tono: "noche" };
}

const clasesLuz: Record<TonoLuz, string> = {
  dia: "bg-[#e1f0e5] text-[#2c6b44]",
  dorada: "bg-[#fbf0d2] text-[#8a6410]",
  noche: "bg-[#f1e3e0] text-[#9a4338]",
  desconocida: "bg-[#f0f2ed] text-[#5d675b]",
};

interface Parada {
  localizacion: Localizacion;
  traslado: { minutos: number; km: number } | null;
  llegada: number;
  fin: number;
  duracion: number;
  luz: { texto: string; tono: TonoLuz };
  contacto: string;
}

export default function PlanificadorRuta({
  localizaciones,
  gestion,
  onClose,
}: {
  localizaciones: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  onClose: () => void;
}) {
  const [orden, setOrden] = useState<string[]>(() => localizaciones.map((localizacion) => localizacion.id));
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [horaInicio, setHoraInicio] = useState("09:00");
  const [salida, setSalida] = useState<"primera" | "oficina">("primera");
  const [duracionBase, setDuracionBase] = useState(DURACION_POR_DEFECTO_MIN);
  const [duraciones, setDuraciones] = useState<Record<string, number>>({});
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onClose]);

  useEffect(() => {
    if (!mensaje) return;
    const temporizador = window.setTimeout(() => setMensaje(""), 3000);
    return () => window.clearTimeout(temporizador);
  }, [mensaje]);

  const ordenadas = useMemo(
    () =>
      orden
        .map((id) => localizaciones.find((localizacion) => localizacion.id === id))
        .filter((localizacion): localizacion is Localizacion => Boolean(localizacion)),
    [localizaciones, orden],
  );

  const paradas: Parada[] = useMemo(() => {
    const resultado: Parada[] = [];
    let reloj = aMinutos(horaInicio);
    let anterior: PuntoGeo | null = salida === "oficina" ? MADRID : null;

    for (const localizacion of ordenadas) {
      let traslado: Parada["traslado"] = null;
      if (anterior) {
        const km = distanciaUrbanaKm(anterior, localizacion);
        traslado = { km, minutos: Math.round((km / VELOCIDAD_URBANA_KMH) * 60 + APARCAMIENTO_MIN) };
        reloj += traslado.minutos;
      }
      const duracion = duraciones[localizacion.id] ?? duracionBase;
      const detalle = gestion[localizacion.id];
      const contactoBd = localizacion.contactos[0];
      const contacto =
        [detalle?.contacto, detalle?.telefono].filter(Boolean).join(" · ") ||
        [contactoBd?.nombre, contactoBd?.telefono].filter(Boolean).join(" · ");
      resultado.push({
        localizacion,
        traslado,
        llegada: reloj,
        fin: reloj + duracion,
        duracion,
        luz: estadoLuz(fecha, reloj),
        contacto,
      });
      reloj += duracion;
      anterior = localizacion;
    }
    return resultado;
  }, [duracionBase, duraciones, fecha, gestion, horaInicio, ordenadas, salida]);

  const mover = (indice: number, desplazamiento: -1 | 1) =>
    setOrden((actual) => {
      const destino = indice + desplazamiento;
      if (destino < 0 || destino >= actual.length) return actual;
      const copia = [...actual];
      [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
      return copia;
    });

  const fechaLarga = new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const totalKm = paradas.reduce((suma, parada) => suma + (parada.traslado?.km ?? 0), 0);
  const finJornada = paradas.length > 0 ? paradas[paradas.length - 1].fin : aMinutos(horaInicio);

  const textoWhatsApp = () => {
    const lineas: string[] = [
      `*Ruta de scouting · ${fechaLarga}*`,
      `Salida ${horaInicio}${salida === "oficina" ? " desde Oficina / Base Madrid" : ""} · ${paradas.length} paradas · fin estimado ${hhmm(finJornada)}`,
      "",
    ];
    paradas.forEach((parada, indice) => {
      if (parada.traslado) {
        lineas.push(`🚗 Traslado: ${parada.traslado.minutos} min (${formatearKm(parada.traslado.km)})`);
      }
      lineas.push(`*${indice + 1}. ${hhmm(parada.llegada)}–${hhmm(parada.fin)} · ${parada.localizacion.nombre}*`);
      lineas.push(`📍 ${parada.localizacion.direccion}`);
      lineas.push(`🗺️ ${urlGoogleMaps(parada.localizacion)}`);
      if (parada.contacto) lineas.push(`👤 ${parada.contacto}`);
      lineas.push(`☀️ ${parada.luz.texto}`);
      lineas.push("");
    });
    lineas.push(`Distancia total de traslados: ~${formatearKm(totalKm)} (estimación urbana)`);
    return lineas.join("\n");
  };

  const copiarWhatsApp = async () => {
    const texto = textoWhatsApp();
    try {
      await navigator.clipboard.writeText(texto);
      setMensaje("Ruta copiada: pégala en el grupo de WhatsApp.");
    } catch {
      setMensaje("No se pudo copiar. Revisa los permisos del portapapeles.");
    }
  };

  const campo = "h-9 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 text-sm text-[#20251f] outline-none focus:border-[#14362B]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#A0784A]";

  return (
    <>
      <div
        aria-label="Planificador de ruta de scouting"
        aria-modal="true"
        className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4 print:hidden"
        onClick={onClose}
        role="dialog"
      >
        <div
          className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden border border-[#E7E5E0] bg-[#F8F8F6] shadow-2xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F0EEE9] bg-white px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">Jornada de scouting · Recce sheet</p>
              <h2 className="text-lg font-semibold capitalize tracking-tight text-[#14362B]">{fechaLarga}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#f5f6f3]" onClick={() => void copiarWhatsApp()} type="button">
                <Copy size={14} /> Copiar ruta para WhatsApp
              </button>
              <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]" onClick={() => window.print()} type="button">
                <Printer size={14} /> Imprimir Hoja de Ruta PDF
              </button>
              <button aria-label="Cerrar planificador" className="grid size-9 place-items-center rounded-full border border-[#E7E5E0] text-[#596158] hover:bg-[#F8F8F6]" onClick={onClose} type="button">
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <section className="grid grid-cols-2 gap-3 border-b border-[#e3e6df] bg-white px-4 py-4 sm:grid-cols-4 sm:px-6">
              <label className={etiqueta}>
                Fecha de la visita
                <input className={`mt-1 ${campo}`} onChange={(event) => event.target.value && setFecha(event.target.value)} type="date" value={fecha} />
              </label>
              <label className={etiqueta}>
                Hora de inicio
                <input className={`mt-1 ${campo}`} onChange={(event) => event.target.value && setHoraInicio(event.target.value)} type="time" value={horaInicio} />
              </label>
              <label className={etiqueta}>
                Punto de salida
                <select className={`mt-1 ${campo}`} onChange={(event) => setSalida(event.target.value as "primera" | "oficina")} value={salida}>
                  <option value="primera">Primera localización</option>
                  <option value="oficina">Oficina / Base Madrid (centro)</option>
                </select>
              </label>
              <label className={etiqueta}>
                Visita por parada (min)
                <input
                  className={`mt-1 ${campo}`}
                  max={480}
                  min={5}
                  onChange={(event) => setDuracionBase(Math.min(480, Math.max(5, Math.floor(Number(event.target.value)) || DURACION_POR_DEFECTO_MIN)))}
                  step={5}
                  type="number"
                  value={duracionBase}
                />
              </label>
            </section>

            <ol className="space-y-3 px-4 py-4 sm:px-6">
              {paradas.map((parada, indice) => (
                <li key={parada.localizacion.id}>
                  {parada.traslado && (
                    <p className="mb-2 flex items-center gap-2 pl-4 text-[11px] text-[#747b72]">
                      <span aria-hidden="true">↓</span>
                      Traslado urbano: ~{parada.traslado.minutos} min · {formatearKm(parada.traslado.km)}
                      <span className="text-[10px]">(28 km/h + {APARCAMIENTO_MIN} min de aparcamiento)</span>
                    </p>
                  )}
                  <article className="flex gap-3 border border-[#dfe3db] bg-white p-3">
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <span className="grid size-8 place-items-center rounded-md bg-[#14362B] font-mono text-sm font-bold text-white">{indice + 1}</span>
                      <button aria-label="Subir parada" className="grid size-7 place-items-center border border-[#dfe3db] text-[#596158] hover:bg-[#f5f6f3] disabled:opacity-30" disabled={indice === 0} onClick={() => mover(indice, -1)} type="button">
                        <ArrowUp size={14} />
                      </button>
                      <button aria-label="Bajar parada" className="grid size-7 place-items-center border border-[#dfe3db] text-[#596158] hover:bg-[#f5f6f3] disabled:opacity-30" disabled={indice === paradas.length - 1} onClick={() => mover(indice, 1)} type="button">
                        <ArrowDown size={14} />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#20251f]">{parada.localizacion.nombre}</h3>
                        <p className="font-mono text-sm font-bold text-[#183d32]">
                          {hhmm(parada.llegada)} – {hhmm(parada.fin)}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-[#596158]">{parada.localizacion.direccion}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#596158]">
                        <span className={`px-2 py-0.5 font-semibold ${clasesLuz[parada.luz.tono]}`}>☀ {parada.luz.texto}</span>
                        <span>👤 {parada.contacto || "Sin contacto de propiedad"}</span>
                        <label className="flex items-center gap-1.5">
                          Visita
                          <input
                            aria-label={`Minutos de visita en ${parada.localizacion.nombre}`}
                            className="h-7 w-16 border border-[#dfe3db] bg-white px-1.5 text-xs outline-none focus:border-[#14362B]"
                            max={480}
                            min={5}
                            onChange={(event) =>
                              setDuraciones((actuales) => ({
                                ...actuales,
                                [parada.localizacion.id]: Math.min(480, Math.max(5, Math.floor(Number(event.target.value)) || duracionBase)),
                              }))
                            }
                            step={5}
                            type="number"
                            value={parada.duracion}
                          />
                          min
                        </label>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#dfe3db] bg-white px-4 py-3 text-xs text-[#596158] sm:px-6">
            <span>
              {paradas.length} paradas · fin estimado <strong>{hhmm(finJornada)}</strong> · traslados ~{formatearKm(totalKm)}
            </span>
            {mensaje && <span className="font-semibold text-[#285c3e]" role="status">{mensaje}</span>}
          </footer>
        </div>
      </div>

      {typeof document !== "undefined" &&
        createPortal(
          <div className="locamad-ruta-print" aria-hidden="true">
            <h1>LocaMAD · Hoja de ruta de scouting</h1>
            <p className="locamad-ruta-sub">
              {fechaLarga} · salida {horaInicio}
              {salida === "oficina" ? " desde Oficina / Base Madrid" : ""} · fin estimado {hhmm(finJornada)}
            </p>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Horario</th>
                  <th>Localización y dirección</th>
                  <th>Contacto</th>
                  <th>Traslado</th>
                  <th>Luz</th>
                </tr>
              </thead>
              <tbody>
                {paradas.map((parada, indice) => (
                  <tr key={parada.localizacion.id}>
                    <td>{indice + 1}</td>
                    <td>
                      {hhmm(parada.llegada)}–{hhmm(parada.fin)}
                      <br />({parada.duracion} min)
                    </td>
                    <td>
                      <strong>{parada.localizacion.nombre}</strong>
                      <br />
                      {parada.localizacion.direccion}
                    </td>
                    <td>{parada.contacto || "—"}</td>
                    <td>{parada.traslado ? `${parada.traslado.minutos} min · ${formatearKm(parada.traslado.km)}` : "—"}</td>
                    <td>{parada.luz.texto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="locamad-ruta-sub">
              Traslados estimados: distancia en línea recta × 1,3 a {VELOCIDAD_URBANA_KMH} km/h + {APARCAMIENTO_MIN} min de aparcamiento.
              Total ~{formatearKm(totalKm)}.
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
