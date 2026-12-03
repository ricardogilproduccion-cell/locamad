"use client";

import { useMemo, useState } from "react";
import { CalendarCheck, ClipboardPlus, Map as MapaIcono } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { ORIENTACIONES, type Orientacion } from "@/lib/luz-solar";
import { calcularLuzSolar, cardinalDeAzimut, formatoHoraDecimal, formatoTramo, posicionSolarEnHora } from "@/lib/solar";
import { HORA_MAX, HORA_MIN, PASO_HORA, arcoSolar, fraseRumbos, franjaDelDia, horaDecimalMadrid, hoyEnMadrid, incidenciaSolar, puntoRosa, resumenSolar, rumbo16, type Incidencia } from "@/lib/estudio-solar";

export interface ConoSolar {
  id: string;
  azimut: number;
  elevacion: number;
  hora: string;
  /** Rumbos (azimut) por donde sale y se pone el sol ese día: el mapa los dibuja como rayos discontinuos. */
  salida?: number;
  puesta?: number;
}

const RADIO = 100;

const INCIDENCIA: Record<Incidencia, { titulo: string; detalle: string }> = {
  directa: { titulo: "Luz directa", detalle: "El sol da de frente a la fachada: modela bien; atención a reflejos en cristales." },
  rasante: { titulo: "Luz rasante", detalle: "El sol roza la fachada: marca textura y relieve, con sombras largas." },
  sombra: { titulo: "Fachada en sombra", detalle: "Luz suave y homogénea; el sol queda detrás de la fachada." },
  noche: { titulo: "Sin sol", detalle: "El sol está bajo el horizonte: solo luz ambiente o artificial." },
};

const trazo = (puntos: { azimut: number; elevacion: number }[]) =>
  puntos.map((p, i) => {
    const { x, y } = puntoRosa(p.azimut, p.elevacion, RADIO);
    return `${i === 0 ? "M" : "L"}${x} ${y}`;
  }).join(" ");

/** Rosa de orientación con el arco solar del día, deslizador horario y lectura de la luz sobre la fachada. */
export default function EstudioSolar({
  latitud,
  longitud,
  nombre,
  orientacion,
  estimada,
  fechaPrevista,
  horaPrevista,
  onOrientacion,
  onGuardarPrevision,
  onAnadirANotas,
  onVerEnMapa,
}: {
  latitud: number;
  longitud: number;
  nombre: string;
  orientacion: Orientacion;
  /** La orientación es una suposición (no hay dato registrado). */
  estimada: boolean;
  fechaPrevista?: string;
  horaPrevista?: number;
  /** Sin estas funciones el estudio es de solo consulta. */
  onOrientacion?: (orientacion: Orientacion) => void;
  onGuardarPrevision?: (fecha: string, hora: number) => void;
  onAnadirANotas?: (texto: string) => void;
  onVerEnMapa?: (azimut: number, elevacion: number, hora: string, rumbos?: { salida: number; puesta: number }) => void;
}) {
  const { t } = useIdioma();
  const [fecha, setFecha] = useState(() => fechaPrevista || hoyEnMadrid());
  const [hora, setHora] = useState(() => (horaPrevista !== undefined && horaPrevista >= HORA_MIN && horaPrevista <= HORA_MAX ? horaPrevista : 17));
  // Sin permiso para guardarla, la orientación que se prueba es solo de esta consulta.
  const [prueba, setPrueba] = useState<Orientacion | null>(null);
  const activa = (!onOrientacion && prueba) || orientacion;
  const azimutFachada = ORIENTACIONES.find((o) => o.id === activa)?.grados ?? 180;

  const luz = useMemo(() => calcularLuzSolar(latitud, longitud, fecha), [latitud, longitud, fecha]);
  const franja = useMemo(() => franjaDelDia(latitud, longitud, fecha, azimutFachada), [latitud, longitud, fecha, azimutFachada]);
  const arco = useMemo(() => arcoSolar(latitud, longitud, luz?.sunrise ?? null, luz?.sunset ?? null), [latitud, longitud, luz]);
  const dorada = useMemo(
    () => arcoSolar(latitud, longitud, luz?.goldenHourEvening.inicio ?? null, luz?.goldenHourEvening.fin ?? null, 12),
    [latitud, longitud, luz],
  );
  const sol = useMemo(() => posicionSolarEnHora(latitud, longitud, fecha, hora), [latitud, longitud, fecha, hora]);
  const resumenDia = useMemo(() => resumenSolar(latitud, longitud, fecha), [latitud, longitud, fecha]);

  if (!luz || !sol || !resumenDia) return <p className="es-nota-pie">{t("Sin coordenadas válidas para calcular la luz solar.")}</p>;

  const incidencia = incidenciaSolar(sol.azimut, sol.elevacion, azimutFachada);
  const punto = puntoRosa(sol.azimut, sol.elevacion, RADIO);
  const fachada = ORIENTACIONES.find((o) => o.id === activa);
  const sector = [azimutFachada - 60, azimutFachada + 60].map((grados) => puntoRosa(grados, 0, RADIO));
  const rumboTexto = (azimut: number | null) => (azimut === null ? "" : `${rumbo16(azimut)} ${Math.round(azimut)}°`);
  // Los cinco hitos del día; cada uno lleva el deslizador a su hora.
  const hitos = [
    { id: "amanecer", etiqueta: "Amanecer", instante: luz.sunrise, texto: resumenDia.amanecer.hora, detalle: resumenDia.amanecer.azimut !== null ? `${t("sale por")} ${rumboTexto(resumenDia.amanecer.azimut)}` : "" },
    { id: "dorada-manana", etiqueta: "Hora dorada matinal", instante: luz.goldenHourMorning.inicio, texto: formatoTramo(luz.goldenHourMorning), detalle: "" },
    { id: "cenit", etiqueta: "Cenit solar", instante: luz.solarNoon, texto: resumenDia.cenit.hora, detalle: resumenDia.cenit.elevacion !== null ? `${resumenDia.cenit.elevacion.toFixed(0)}° ${t("de altura")}` : "" },
    { id: "dorada-tarde", etiqueta: "Hora dorada vespertina", instante: luz.goldenHourEvening.inicio, texto: formatoTramo(luz.goldenHourEvening), detalle: "" },
    { id: "atardecer", etiqueta: "Atardecer", instante: luz.sunset, texto: resumenDia.atardecer.hora, detalle: resumenDia.atardecer.azimut !== null ? `${t("se pone por")} ${rumboTexto(resumenDia.atardecer.azimut)}` : "" },
  ];
  const otrasHoras = [
    { etiqueta: "Hora azul (mañana)", texto: formatoTramo(luz.blueHourMorning) },
    { etiqueta: "Hora azul (tarde)", texto: formatoTramo(luz.blueHourEvening) },
  ];
  const rumbos = resumenDia.amanecer.azimut !== null && resumenDia.atardecer.azimut !== null ? { salida: resumenDia.amanecer.azimut, puesta: resumenDia.atardecer.azimut } : undefined;
  const resumen = () =>
    [
      `Luz natural · ${nombre} · ${fecha.split("-").reverse().join("/")} (Madrid)`,
      `Amanecer ${hitos[0].texto} · Cenit ${hitos[2].texto} · Atardecer ${hitos[4].texto}`,
      `Hora dorada: matinal ${hitos[1].texto} · vespertina ${hitos[3].texto}`,
      `Hora azul: mañana ${otrasHoras[0].texto} · tarde ${otrasHoras[1].texto}`,
      fraseRumbos(resumenDia, { texto: formatoHoraDecimal(hora), azimut: sol.azimut }),
      `A las ${formatoHoraDecimal(hora)}: sol al ${cardinalDeAzimut(sol.azimut)} (${Math.round(sol.azimut)}°), elevación ${sol.elevacion.toFixed(0)}°. Fachada ${activa}: ${INCIDENCIA[incidencia].titulo.toLowerCase()}.`,
    ].join("\n");

  return (
    <section aria-label={t("Estudio solar")} className="es-sol">
      <header className="es-sol-cabecera">
        <div>
          <p className="es-antetitulo">{t("Estudio solar · hora de Madrid")}</p>
          <h3>{t("Trayectoria del sol")}</h3>
        </div>
        <label className="es-fecha">
          <span>{t("Fecha")}</span>
          <input onChange={(evento) => evento.target.value && setFecha(evento.target.value)} type="date" value={fecha} />
        </label>
      </header>

      <div className="es-sol-cuerpo">
        <svg aria-label={`${t("Rosa de orientación")}: ${t("sol al")} ${cardinalDeAzimut(sol.azimut)}, ${Math.round(sol.azimut)}°`} className="es-rosa" role="img" viewBox="-124 -124 248 248">
          <circle className="es-rosa-cielo" r={RADIO} />
          <circle className="es-rosa-anillo" r={(RADIO * 2) / 3} />
          <circle className="es-rosa-anillo" r={RADIO / 3} />
          <line className="es-rosa-anillo" x1={-RADIO} x2={RADIO} y1="0" y2="0" />
          <line className="es-rosa-anillo" x1="0" x2="0" y1={-RADIO} y2={RADIO} />
          {/* Abanico desde el que el sol da de frente a la fachada. */}
          <path className="es-rosa-sector" d={`M0 0 L${sector[0].x} ${sector[0].y} A${RADIO} ${RADIO} 0 0 1 ${sector[1].x} ${sector[1].y} Z`} />
          <g transform={`rotate(${azimutFachada})`}>
            <rect className="es-rosa-fachada" height="7" rx="1.5" width="46" x="-23" y="-14" />
            <path className="es-rosa-fachada" d="M0 -30 L6 -19 L-6 -19 Z" />
          </g>
          {arco.length > 0 && <path className="es-rosa-arco" d={trazo(arco)} />}
          {dorada.length > 0 && <path className="es-rosa-dorada" d={trazo(dorada)} />}
          {[arco[0], arco[arco.length - 1]].map(
            (extremo, i) => extremo && <circle className="es-rosa-hito" cx={puntoRosa(extremo.azimut, 0, RADIO).x} cy={puntoRosa(extremo.azimut, 0, RADIO).y} key={i} r="3.5" />,
          )}
          {luz.solarNoon && (() => {
            const cenit = posicionSolarEnHora(latitud, longitud, fecha, horaDecimalMadrid(luz.solarNoon));
            const p = cenit ? puntoRosa(cenit.azimut, cenit.elevacion, RADIO) : null;
            return p ? <circle className="es-rosa-hito" cx={p.x} cy={p.y} r="3.5" /> : null;
          })()}
          {rumbos && (
            <>
              <line className="es-rosa-rumbo-linea" x1="0" x2={puntoRosa(rumbos.salida, 0, RADIO).x} y1="0" y2={puntoRosa(rumbos.salida, 0, RADIO).y} />
              <line className="es-rosa-rumbo-linea" x1="0" x2={puntoRosa(rumbos.puesta, 0, RADIO).x} y1="0" y2={puntoRosa(rumbos.puesta, 0, RADIO).y} />
              {([[rumbos.salida, "↑"], [rumbos.puesta, "↓"]] as const).map(([azimut, flecha]) => {
                const p = puntoRosa(azimut, 0, RADIO * 0.8);
                return (
                  <text className="es-rosa-rumbo" key={flecha} textAnchor="middle" x={p.x} y={p.y + 3}>
                    {flecha} {rumbo16(azimut)} {Math.round(azimut)}°
                  </text>
                );
              })}
            </>
          )}
          {sol.elevacion > 0 && <line className="es-rosa-rayo" x1="0" x2={punto.x} y1="0" y2={punto.y} />}
          <circle className="es-rosa-sol" cx={punto.x} cy={punto.y} data-bajo={sol.elevacion <= 0} r="9" />
          {(["N", "E", "S", "O"] as const).map((letra, i) => (
            <text className="es-rosa-cardinal" key={letra} textAnchor="middle" x={Math.round(Math.sin((i * Math.PI) / 2) * 113)} y={Math.round(-Math.cos((i * Math.PI) / 2) * 113) + 4}>
              {letra}
            </text>
          ))}
        </svg>

        <div aria-live="polite" className="es-lectura" data-incidencia={incidencia}>
          <p className="es-hora">{formatoHoraDecimal(hora)}</p>
          <dl>
            <div>
              <dt>{t("Azimut")}</dt>
              <dd>
                {Math.round(sol.azimut)}° <small>{cardinalDeAzimut(sol.azimut)}</small>
              </dd>
            </div>
            <div>
              <dt>{t("Elevación")}</dt>
              <dd>{sol.elevacion.toFixed(1)}°</dd>
            </div>
          </dl>
          <p className="es-veredicto">{t(INCIDENCIA[incidencia].titulo)}</p>
          <p className="es-veredicto-detalle">{t(INCIDENCIA[incidencia].detalle)}</p>
        </div>
      </div>

      <p className="es-rumbos" data-rumbos-solares="">
        {fraseRumbos(resumenDia, { texto: formatoHoraDecimal(hora), azimut: sol.azimut })}
        {longitud < -13 && <em> {t("Horas en hora de Madrid: en Canarias, una hora menos en el reloj local.")}</em>}
      </p>

      <div className="es-deslizador">
        <div aria-hidden="true" className="es-franja">
          {franja.map((tramo, i) => (
            <span data-incidencia={tramo} key={i} />
          ))}
        </div>
        <input aria-label={t("Hora del día")} aria-valuetext={`${formatoHoraDecimal(hora)} · ${t(INCIDENCIA[incidencia].titulo)}`} max={HORA_MAX} min={HORA_MIN} onChange={(evento) => setHora(Number(evento.target.value))} step={PASO_HORA} type="range" value={hora} />
        <div aria-hidden="true" className="es-escala">
          <span>06:00</span>
          <span>10:00</span>
          <span>14:00</span>
          <span>18:00</span>
          <span>22:00</span>
        </div>
      </div>

      <dl className="es-hitos">
        {hitos.map((hito) => (
          <div key={hito.id}>
            <dt>{t(hito.etiqueta)}</dt>
            <dd data-hito-solar={hito.id}>
              <button
                disabled={!hito.instante}
                onClick={() => hito.instante && setHora(Math.min(HORA_MAX, Math.max(HORA_MIN, Math.round(horaDecimalMadrid(hito.instante) / PASO_HORA) * PASO_HORA)))}
                title={t("Llevar el deslizador a esta hora")}
                type="button"
              >
                {hito.texto}
              </button>
              {hito.detalle && <small>{hito.detalle}</small>}
            </dd>
          </div>
        ))}
      </dl>

      <details className="es-mas-horas">
        <summary>{t("Horas azules")}</summary>
        <dl>
          {otrasHoras.map((hora) => (
            <div key={hora.etiqueta}>
              <dt>{t(hora.etiqueta)}</dt>
              <dd>{hora.texto}</dd>
            </div>
          ))}
        </dl>
      </details>

      <fieldset className="es-orientacion">
        <legend>
          {t("Orientación de la fachada")} · <b>{fachada ? t(fachada.etiqueta) : activa}</b>
          {estimada && !prueba && <em> {t("(estimada: confírmala en la visita)")}</em>}
        </legend>
        <div>
          {ORIENTACIONES.map((o) => (
            <button aria-pressed={o.id === activa} key={o.id} onClick={() => (onOrientacion ? onOrientacion(o.id) : setPrueba(o.id))} title={t(o.etiqueta)} type="button">
              {o.id}
            </button>
          ))}
        </div>
      </fieldset>

      {(onGuardarPrevision || onAnadirANotas || onVerEnMapa) && (
        <div className="es-acciones locamad-no-print">
          {onGuardarPrevision && (
            <button className="es-boton-principal" onClick={() => onGuardarPrevision(fecha, Math.round(hora))} type="button">
              <CalendarCheck aria-hidden="true" size={14} /> {t("Fijar como previsión de rodaje")}
            </button>
          )}
          {onAnadirANotas && (
            <button className="es-boton" onClick={() => onAnadirANotas(resumen())} type="button">
              <ClipboardPlus aria-hidden="true" size={14} /> {t("Añadir datos de luz a notas de scouting")}
            </button>
          )}
          {onVerEnMapa && (
            <button className="es-boton" onClick={() => onVerEnMapa(sol.azimut, sol.elevacion, formatoHoraDecimal(hora), rumbos)} type="button">
              <MapaIcono aria-hidden="true" size={14} /> {t("Ver el sol en el mapa")}
            </button>
          )}
        </div>
      )}
      <p className="es-nota-pie">{t("Cálculo astronómico para las coordenadas de la localización. No considera edificios, arbolado ni nubes.")}</p>
    </section>
  );
}
