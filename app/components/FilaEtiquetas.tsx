"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useIdioma } from "./IdiomaContexto";

/** Urgencia de cada tono: primero lo que obliga a actuar (permiso denegado, fuera de plazo) y al final lo informativo. */
const URGENCIA: Readonly<Record<string, number>> = { problema: 0, aviso: 1, zona: 1, ok: 2, base: 2, neutro: 3, jornada: 3 };

/** Posiciones de las etiquetas ordenadas por urgencia; a igual urgencia se respeta el orden de llegada. */
export function ordenPorUrgencia(tonos: readonly (string | null | undefined)[]): number[] {
  return tonos
    .map((tono, posicion) => ({ posicion, rango: URGENCIA[tono ?? ""] ?? 3 }))
    .sort((a, b) => a.rango - b.rango || a.posicion - b.posicion)
    .map(({ posicion }) => posicion);
}

/** Cuántas etiquetas caben en una línea, dejando sitio a «+N» si alguna se queda fuera. Siempre se ve al menos una. */
export function cuantasCaben(anchos: readonly number[], disponible: number, hueco: number, anchoMas: number): number {
  let usado = 0;
  for (let i = 0; i < anchos.length; i += 1) {
    const total = usado + (i > 0 ? hueco : 0) + anchos[i];
    const reserva = i < anchos.length - 1 ? hueco + anchoMas : 0;
    if (total + reserva > disponible + 0.5) return Math.max(1, i);
    usado = total;
  }
  return anchos.length;
}

/** Lo que tiene botones o enlaces: escondido, tampoco debe recibir el foco del teclado. */
const ENFOCABLE = "button, a[href], input, select, textarea, [tabindex]";

function esconder(elemento: HTMLElement, si: boolean) {
  elemento.toggleAttribute("data-oculta", si);
  if (elemento.querySelector(ENFOCABLE) || elemento.matches(ENFOCABLE)) elemento.inert = si;
}

/**
 * Fila de etiquetas (o de filtros activos). Con `ordenar`, lo urgente va primero según el tono de cada una; con `unaLinea`,
 * lo que no cabe se resume en «+N», que despliega el resto: nada desaparece. Las etiquetas que no caben siguen al alcance
 * de los lectores de pantalla y su texto aparece al pasar el ratón por «+N». `final` (p. ej. «Limpiar todo») va al final de
 * la fila si caben todas; si no, aparece al desplegar.
 */
export default function FilaEtiquetas({
  children,
  className = "",
  ordenar = false,
  unaLinea = false,
  etiqueta,
  etiquetaMas,
  final,
  role,
}: {
  children: ReactNode;
  className?: string;
  ordenar?: boolean;
  unaLinea?: boolean;
  /** Nombre del grupo para lectores de pantalla. */
  etiqueta?: string;
  /** Qué despliega «+N» («Ver todas las etiquetas»). */
  etiquetaMas?: string;
  final?: ReactNode;
  role?: string;
}) {
  const { t } = useIdioma();
  const caja = useRef<HTMLDivElement>(null);
  const firma = useRef("");
  const ancho = useRef(0);
  const [abierta, setAbierta] = useState(false);
  const [ocultas, setOcultas] = useState({ cuantas: 0, texto: "" });
  const recortar = unaLinea && !abierta;

  const medir = useCallback(
    (forzar: boolean) => {
      const contenedor = caja.current;
      if (!contenedor) return;
      const hijos = Array.from(contenedor.children).filter((elemento): elemento is HTMLElement => elemento instanceof HTMLElement);
      const elementos = hijos.filter((elemento) => !elemento.hasAttribute("data-etiquetas-mas") && !elemento.hasAttribute("data-etiquetas-final"));
      const boton = hijos.find((elemento) => elemento.hasAttribute("data-etiquetas-mas")) ?? null;
      const cola = hijos.find((elemento) => elemento.hasAttribute("data-etiquetas-final")) ?? null;
      // Leer textos y tonos no obliga al navegador a recolocar nada: si no ha cambiado nada, no se mide otra vez.
      const tonos = elementos.map((elemento) => elemento.getAttribute("data-tono") ?? elemento.querySelector("[data-tono]")?.getAttribute("data-tono") ?? null);
      const nueva = `${recortar}|${ordenar}|${ancho.current}|${boton?.textContent ?? ""}|${cola?.textContent ?? ""}|${elementos.map((elemento, i) => `${tonos[i]}:${elemento.textContent}`).join("|")}`;
      if (!forzar && nueva === firma.current) return;
      firma.current = nueva;

      const orden = ordenar ? ordenPorUrgencia(tonos) : elementos.map((_, i) => i);
      orden.forEach((posicion, rango) => {
        elementos[posicion].style.order = ordenar ? String(rango) : "";
      });
      for (const elemento of [...elementos, ...(cola ? [cola] : [])]) {
        esconder(elemento, false);
        elemento.removeAttribute("data-encoge");
      }
      const ordenados = orden.map((posicion) => elementos[posicion]).filter((elemento) => elemento.getBoundingClientRect().width > 0);
      if (!recortar || ordenados.length === 0) {
        setOcultas((actual) => (actual.cuantas === 0 && actual.texto === "" ? actual : { cuantas: 0, texto: "" }));
        return;
      }
      const estilo = getComputedStyle(contenedor);
      const hueco = Number.parseFloat(estilo.columnGap) || 0;
      const disponible = contenedor.clientWidth - (Number.parseFloat(estilo.paddingLeft) || 0) - (Number.parseFloat(estilo.paddingRight) || 0);
      const anchos = ordenados.map((elemento) => elemento.getBoundingClientRect().width);
      const anchoMas = boton ? boton.getBoundingClientRect().width : 36;
      // Con todas a la vista, el final cabe detrás; si no, cede su sitio a las etiquetas y espera al desplegable.
      const todas = anchos.reduce((suma, valor) => suma + valor, 0) + hueco * (anchos.length - 1);
      const conCola = cola ? hueco + cola.getBoundingClientRect().width : 0;
      const cabeTodo = todas + conCola <= disponible + 0.5;
      const justas = cabeTodo ? anchos.length : cuantasCaben(anchos, disponible, hueco, anchoMas);
      // Si solo se queda fuera el final, la última etiqueta pasa a «+N»: así siempre hay un botón que lo enseña.
      const caben = cola && !cabeTodo && justas > 1 ? Math.min(justas, anchos.length - 1) : justas;
      const fuera = ordenados.slice(caben);
      for (const elemento of fuera) esconder(elemento, true);
      if (cola && !cabeTodo) esconder(cola, true);
      // Si ni la primera cabe junto a «+N», se estrecha ella (con puntos suspensivos) para que «+N» siga a la vista.
      if (anchos[0] + (fuera.length > 0 ? hueco + anchoMas : 0) > disponible) ordenados[0].setAttribute("data-encoge", "");
      const texto = fuera.map((elemento) => elemento.textContent?.trim() ?? "").filter(Boolean).join(" · ");
      setOcultas((actual) => (actual.cuantas === fuera.length && actual.texto === texto ? actual : { cuantas: fuera.length, texto }));
    },
    [ordenar, recortar],
  );

  // Tras cada pintado (las etiquetas llegan de componentes que deciden por su cuenta si se muestran).
  useLayoutEffect(() => {
    medir(false);
  });

  // Y cuando cambia el ancho disponible.
  useEffect(() => {
    const contenedor = caja.current;
    if (!contenedor || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(([entrada]) => {
      const nuevo = Math.round(entrada.contentRect.width);
      if (nuevo === ancho.current) return;
      ancho.current = nuevo;
      medir(true);
    });
    observador.observe(contenedor);
    return () => observador.disconnect();
  }, [medir]);

  return (
    <div
      aria-label={etiqueta}
      className={`fila-etiquetas ${className}`}
      data-abierta={abierta ? "" : undefined}
      data-una-linea={recortar ? "" : undefined}
      ref={caja}
      role={role}
    >
      {children}
      {unaLinea && (abierta || ocultas.cuantas > 0) && (
        <button
          aria-expanded={abierta}
          aria-label={abierta ? t("Ver menos") : `${etiquetaMas ?? t("Ver todas las etiquetas")} (+${ocultas.cuantas})`}
          className="etiqueta fila-etiquetas-mas locamad-no-print"
          data-etiquetas-mas=""
          data-tono="neutro"
          onClick={(evento) => {
            evento.stopPropagation();
            setAbierta((valor) => !valor);
          }}
          title={abierta ? undefined : ocultas.texto}
          type="button"
        >
          {abierta ? t("Ver menos") : `+${ocultas.cuantas}`}
        </button>
      )}
      {final && (
        <span className="fila-etiquetas-final" data-etiquetas-final="">
          {final}
        </span>
      )}
    </div>
  );
}
