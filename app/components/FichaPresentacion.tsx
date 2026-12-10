"use client";

import { useEffect, useRef, type ReactNode } from "react";
import * as SunCalc from "suncalc";
import { X } from "lucide-react";
import EstudioFotografico from "./EstudioFotografico";
import EstudioSolar from "./EstudioSolar";
import { useIdioma } from "./IdiomaContexto";
import { OPCIONES_EPOCA } from "@/lib/gestion-localizacion";
import { ORIENTACIONES, orientacionEstimada } from "@/lib/luz-solar";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";

export const zonaCompleta = (l: LocalizacionPresentacion) => [...new Set([l.distrito, l.municipio].filter(Boolean))].join(" · ");

export const etiquetaEpoca = (l: LocalizacionPresentacion) => OPCIONES_EPOCA.find((opcion) => opcion.id === l.epoca)?.corta ?? null;

const horaMadrid = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" });

/** Horas doradas de hoy (mañana · tarde) según las coordenadas. */
export function horaDorada(latitud: number, longitud: number) {
  const horas = SunCalc.getTimes(new Date(), latitud, longitud);
  const hora = (fecha: Date | null) => (!fecha || Number.isNaN(fecha.getTime()) ? "—" : horaMadrid.format(fecha));
  return `${hora(horas.sunrise)}–${hora(horas.goldenHourEnd)} · ${hora(horas.goldenHour)}–${hora(horas.sunset)}`;
}

/** Ficha creativa: estudio fotográfico, identificación, estudio solar, potencia, capas del entorno y notas de arte. */
export default function FichaPresentacion({
  localizacion: l,
  onAmpliar,
  onCerrar,
  valoracion,
}: {
  localizacion: LocalizacionPresentacion;
  onAmpliar: (indice: number) => void;
  onCerrar: () => void;
  /** Selector de valoración de quien revisa, si el enlace admite valoraciones. */
  valoracion?: ReactNode;
}) {
  const { t } = useIdioma();
  const panelRef = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const alCerrarRef = useRef(onCerrar);

  useEffect(() => {
    alCerrarRef.current = onCerrar;
  });

  // El visor de fotos captura las teclas antes: con él abierto, Esc no cierra también la ficha.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") alCerrarRef.current();
      if (evento.key !== "Tab") return;
      const controles = Array.from(panelRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, textarea") ?? []).filter((control) => control.getClientRects().length > 0);
      const posicion = controles.indexOf(document.activeElement as HTMLElement);
      controles[(posicion + (evento.shiftKey ? -1 : 1) + controles.length) % controles.length]?.focus();
      evento.preventDefault();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = desbordamiento;
      anterior?.focus?.();
    };
  }, []);

  const epoca = etiquetaEpoca(l);
  const registrada = ORIENTACIONES.find((o) => o.etiqueta === l.orientacion)?.id;
  const orientacion = registrada ? { id: registrada, estimada: false } : orientacionEstimada(l.latitud, l.luz);
  const datos: [string, string | null][] = [
    ["Fachada", l.orientacion ? t(l.orientacion) : null],
    ["Luz", l.luz],
    ["Hora dorada (hoy)", horaDorada(l.latitud, l.longitud)],
    ["Potencia eléctrica", l.potenciaKw !== null ? `${l.potenciaKw} kW` : null],
    ["Ambiente", l.ambito ? t(l.ambito) : null],
    ["Estilo", l.estilo],
    ["Época", epoca ? t(epoca) : null],
  ];

  return (
    <div className="pr-modal locamad-no-print" onClick={onCerrar}>
      <div aria-label={l.nombre} aria-modal="true" className="pr-ficha es-ficha" onClick={(evento) => evento.stopPropagation()} ref={panelRef} role="dialog">
        <header className="pr-ficha-cabecera">
          <div>
            <p className="pr-kicker">{l.categoria}</p>
            <h2>{l.nombre}</h2>
            <p className="pr-zona">{zonaCompleta(l)}</p>
          </div>
          <button aria-label={t("Cerrar ficha")} className="pr-boton-redondo" onClick={onCerrar} ref={cerrarRef} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="pr-ficha-cuerpo">
          <div className="es-columna-foto">
            <EstudioFotografico anotaciones={l.anotaciones} fotos={l.fotos} onAmpliar={onAmpliar} pies={l.pies} titulo={l.nombre} />
          </div>

          <div className="pr-ficha-info">
            {valoracion}
            {l.nota && (
              <section>
                <h3>{t("Notas de dirección y arte")}</h3>
                <p className="pr-nota-completa">{l.nota}</p>
              </section>
            )}
            <dl>
              {datos
                .filter(([, valor]) => valor)
                .map(([etiqueta, valor]) => (
                  <div key={etiqueta}>
                    <dt>{t(etiqueta)}</dt>
                    <dd>{valor}</dd>
                  </div>
                ))}
            </dl>
            {(l.parque || l.zbedep) && (
              <section>
                <h3>{t("Capas del entorno")}</h3>
                <ul className="pr-chips">
                  {l.parque && <li className="pr-chip-capa">{t(l.parque)}</li>}
                  {l.zbedep && <li className="pr-chip-capa">ZBEDEP {t(l.zbedep)}</li>}
                </ul>
              </section>
            )}
            <EstudioSolar estimada={orientacion.estimada} latitud={l.latitud} longitud={l.longitud} nombre={l.nombre} orientacion={orientacion.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
