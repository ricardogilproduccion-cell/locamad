"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as EventoTeclado, type PointerEvent as EventoPuntero } from "react";
import { ArrowLeftRight, ChevronsLeftRight, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { useIdioma } from "./IdiomaContexto";
import { pieDe, type PiesFoto } from "@/lib/pies-foto";
import { fotoConEtiqueta, type EtiquetasFoto } from "@/lib/etiquetas-foto";

const PASO = 3;
const PASO_GRANDE = 10;
const limitar = (valor: number) => Math.min(100, Math.max(0, valor));

/**
 * «Comparar tomas»: dos fotografías de una misma localización (día/noche, antes/después, ángulo abierto/cerrado…)
 * superpuestas con un deslizador horizontal. Se maneja con ratón, con el dedo o con el teclado.
 */
export default function ComparadorTomas({ fotos, pies, etiquetas, nombre, onCerrar }: { fotos: readonly string[]; pies: PiesFoto; etiquetas?: EtiquetasFoto; nombre: string; onCerrar: () => void }) {
  const { t } = useIdioma();
  // Con tomas etiquetadas como Día y Noche, la comparación arranca con ellas (A = día, B = noche).
  const [izquierda, setIzquierda] = useState(() => {
    const dia = fotoConEtiqueta(fotos, etiquetas, "dia");
    const noche = fotoConEtiqueta(fotos, etiquetas, "noche");
    return dia && noche ? fotos.indexOf(dia) : 0;
  });
  const [derecha, setDerecha] = useState(() => {
    const dia = fotoConEtiqueta(fotos, etiquetas, "dia");
    const noche = fotoConEtiqueta(fotos, etiquetas, "noche");
    return dia && noche ? fotos.indexOf(noche) : Math.min(1, fotos.length - 1);
  });
  const [posicion, setPosicion] = useState(50);
  const [arrastrando, setArrastrando] = useState(false);
  const marco = useRef<HTMLDivElement>(null);
  const alCerrar = useRef(onCerrar);

  useEffect(() => {
    alCerrar.current = onCerrar;
  });

  const desdePuntero = useCallback((evento: { clientX: number }) => {
    const caja = marco.current?.getBoundingClientRect();
    if (!caja || caja.width === 0) return;
    setPosicion(limitar(((evento.clientX - caja.left) / caja.width) * 100));
  }, []);

  // En fase de captura: con la comparación abierta, las flechas mueven el deslizador y Esc la cierra, sin que la
  // presentación pase de localización ni salga de pantalla completa.
  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      const destino = evento.target as HTMLElement | null;
      if (destino?.closest("select, input, textarea")) {
        if (evento.key === "Escape") destino.blur();
        else return;
      }
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (evento.key === "Escape") alCerrar.current();
      else if (evento.key === "ArrowLeft") setPosicion((actual) => limitar(actual - (evento.shiftKey ? PASO_GRANDE : PASO)));
      else if (evento.key === "ArrowRight") setPosicion((actual) => limitar(actual + (evento.shiftKey ? PASO_GRANDE : PASO)));
      else if (evento.key === "Home") setPosicion(0);
      else if (evento.key === "End") setPosicion(100);
      else if (evento.key.toLowerCase() === "c") alCerrar.current();
      else return;
      evento.preventDefault();
      evento.stopImmediatePropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, []);

  const alPulsar = (evento: EventoPuntero<HTMLDivElement>) => {
    // El gesto es del deslizador: no debe pasar la página de la presentación.
    evento.stopPropagation();
    if ((evento.target as HTMLElement).closest("button, select")) return;
    evento.currentTarget.setPointerCapture(evento.pointerId);
    setArrastrando(true);
    desdePuntero(evento);
  };
  const alMover = (evento: EventoPuntero<HTMLDivElement>) => {
    if (arrastrando) desdePuntero(evento);
  };
  const alSoltar = (evento: EventoPuntero<HTMLDivElement>) => {
    evento.stopPropagation();
    setArrastrando(false);
    if (evento.currentTarget.hasPointerCapture(evento.pointerId)) evento.currentTarget.releasePointerCapture(evento.pointerId);
  };
  const alTeclaAsa = (evento: EventoTeclado<HTMLDivElement>) => {
    // Respaldo para lectores de pantalla: el asa también responde a las flechas por sí misma.
    evento.stopPropagation();
  };

  const rotulo = (indice: number) => pieDe(pies, fotos[indice]) || `${t("Toma")} ${indice + 1}`;
  const opciones = fotos.map((_, indice) => (
    <option key={indice} value={indice}>
      {indice + 1}. {pieDe(pies, fotos[indice]) || nombre}
    </option>
  ));
  const intercambiar = () => {
    setIzquierda(derecha);
    setDerecha(izquierda);
  };

  return (
    <div aria-label={`${t("Comparar tomas")} · ${nombre}`} className="lb-comparar" role="group">
      <div className="lb-comparar-barra">
        <label>
          <span>A</span>
          <select aria-label={t("Toma de la izquierda")} onChange={(evento) => setIzquierda(Number(evento.target.value))} value={izquierda}>
            {opciones}
          </select>
        </label>
        <button aria-label={t("Intercambiar tomas")} className="lb-boton lb-boton-icono" onClick={intercambiar} type="button">
          <ArrowLeftRight aria-hidden="true" size={15} />
        </button>
        <label>
          <span>B</span>
          <select aria-label={t("Toma de la derecha")} onChange={(evento) => setDerecha(Number(evento.target.value))} value={derecha}>
            {opciones}
          </select>
        </label>
        <button className="lb-boton" onClick={onCerrar} type="button">
          <X aria-hidden="true" size={13} /> {t("Cerrar comparación")}
        </button>
      </div>

      <div
        className="lb-comparar-marco"
        data-arrastrando={arrastrando}
        onPointerCancel={alSoltar}
        onPointerDown={alPulsar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        ref={marco}
        style={{ ["--pos" as string]: `${posicion}%` }}
      >
        <ImagenSegura alt={rotulo(derecha)} className="lb-comparar-foto" draggable={false} key={fotos[derecha]} src={fotos[derecha]} />
        <div className="lb-comparar-superior">
          <ImagenSegura alt={rotulo(izquierda)} className="lb-comparar-foto" draggable={false} key={fotos[izquierda]} src={fotos[izquierda]} />
        </div>
        <span className="lb-comparar-rotulo lb-comparar-rotulo-a">
          <b>A</b> {rotulo(izquierda)}
        </span>
        <span className="lb-comparar-rotulo lb-comparar-rotulo-b">
          <b>B</b> {rotulo(derecha)}
        </span>
        <div
          aria-label={t("Deslizador de comparación")}
          aria-orientation="horizontal"
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={Math.round(posicion)}
          aria-valuetext={`${Math.round(posicion)}% A · ${Math.round(100 - posicion)}% B`}
          className="lb-comparar-asa"
          onKeyDown={alTeclaAsa}
          role="slider"
          tabIndex={0}
        >
          <span>
            <ChevronsLeftRight aria-hidden="true" size={18} />
          </span>
        </div>
      </div>
      <p className="lb-comparar-ayuda">{t("Arrastra el deslizador, o usa ← → (Mayús para saltos grandes). Esc o C para salir.")}</p>
    </div>
  );
}
