"use client";

import type { CSSProperties } from "react";
import { etiquetaEncuadre, razonEncuadre, type EncuadreMesa } from "@/lib/encuadre";
import type { Led } from "@/lib/led-estado";
import { useIdioma } from "./IdiomaContexto";

/**
 * Guías de visor de cámara con la relación de aspecto elegida (16:9, 2.39:1, 1.85:1, 4:3) sobre cualquier caja. La caja que lo contiene
 * debe llevar la clase `cine-visor-caja`; el recuadro se inscribe en ella (sea cual sea su proporción) y oscurece lo que queda fuera.
 */
export function VisorEncuadre({ encuadre, tercios = false, etiqueta = true, comparado = false }: { encuadre: EncuadreMesa; tercios?: boolean; etiqueta?: boolean; comparado?: boolean }) {
  return (
    <div aria-hidden="true" className="cine-visor" data-comparado={comparado ? "true" : undefined} data-encuadre={encuadre}>
      <div className="cine-visor-marco" style={{ "--razon": razonEncuadre(encuadre) } as CSSProperties}>
        <span className="cine-visor-esquina" data-p="tl" />
        <span className="cine-visor-esquina" data-p="tr" />
        <span className="cine-visor-esquina" data-p="bl" />
        <span className="cine-visor-esquina" data-p="br" />
        <span className="cine-visor-cruz" />
        {tercios && <span className="cine-visor-tercios" />}
        {etiqueta && <span className="cine-visor-rotulo cine-mono">{etiquetaEncuadre(encuadre)}</span>}
      </div>
    </div>
  );
}

/** Un LED de estado con su rótulo: verde confirmada, ámbar en gestión o valoración, azul Cover Set, rojo ZBEDEP o zona restringida. */
export function LedEstado({ led, rotulo = true }: { led: Led; rotulo?: boolean }) {
  const { t } = useIdioma();
  const etiqueta = t(led.etiqueta);
  return (
    <span className="cine-led-rotulo cine-mono" data-led={led.id} data-tono={led.tono} title={etiqueta}>
      <i aria-hidden="true" className="cine-led" data-pulso={led.pulso ? "true" : "false"} data-tono={led.tono} />
      {rotulo ? <span className="max-[420px]:sr-only">{etiqueta}</span> : <span className="sr-only">{etiqueta}</span>}
    </span>
  );
}

/**
 * Cinta técnica sobre la parte baja de la fotografía: claqueta con el número de escena, categoría, formato y LED de estado.
 * Con `soloLeds` (foto pequeña de la tarjeta compacta) quedan solo los LED, con su rótulo para lectores de pantalla y al pasar el
 * ratón: el número, la categoría y el formato ya están junto a la foto.
 */
export function CintaTecnica({ escena, categoria, encuadre, leds, soloLeds = false }: { escena: string; categoria: string; encuadre: EncuadreMesa; leds: readonly Led[]; soloLeds?: boolean }) {
  const { t } = useIdioma();
  if (soloLeds) {
    return leds.length > 0 ? (
      <span aria-label={t("Indicadores de estado")} className="cine-cinta-leds" data-cinta-tecnica="" role="group">
        {leds.map((led) => (
          <LedEstado key={led.id} led={led} rotulo={false} />
        ))}
      </span>
    ) : null;
  }
  return (
    <div className="cine-cinta cine-mono" data-cinta-tecnica="">
      <span aria-label={`${t("Escena")} ${escena}`} className="cine-claqueta">
        <span>{escena}</span>
      </span>
      <span className="cine-cinta-texto">
        {categoria || t("Localización")} · {etiquetaEncuadre(encuadre)}
      </span>
      {leds.length > 0 && (
        <span aria-label={t("Indicadores de estado")} className="cine-leds" role="group">
          {leds.map((led) => (
            <LedEstado key={led.id} led={led} />
          ))}
        </span>
      )}
    </div>
  );
}
