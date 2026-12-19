"use client";

import { ChevronDown, Ellipsis } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { useIdioma } from "./IdiomaContexto";

export type OpcionMenuAcciones = {
  id: string;
  etiqueta: string;
  icono?: ReactNode;
  /** Acción destructiva (eliminar): se pinta en rojo. La confirmación la sigue pidiendo quien la ejecuta. */
  peligro?: boolean;
  deshabilitada?: boolean;
  alElegir: () => void;
};

const MARGEN = 8;
const SEPARACION = 6;
// Primer pintado fuera de la pantalla (pero visible, para poder enfocar la primera opción): se mide y se coloca antes de
// que el navegador lo enseñe.
const FUERA: CSSProperties = { top: -9999, left: -9999 };
// Opciones que se recorren con el teclado: las normales y las de marcar (tema, idioma), salvo las deshabilitadas.
const OPCIONES = '[role^="menuitem"]:not([aria-disabled="true"])';

/**
 * Lo común de los menús flotantes (el «⋯» de acciones y el menú de cuenta): van en un portal junto a su botón, se cierran
 * al pulsar fuera, cuando otra cosa se lleva el foco, al desplazar la página o al cambiar el tamaño de la ventana, y se
 * recorren con el teclado: flechas, Inicio y Fin; Escape o Tab cierran y devuelven el foco al botón.
 */
export function useMenuFlotante() {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<CSSProperties>(FUERA);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const cerrar = useCallback((devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus({ preventScroll: true });
  }, []);

  const alternar = useCallback((valor?: boolean) => {
    setPosicion(FUERA);
    setAbierto((actual) => valor ?? !actual);
  }, []);

  // Coloca el menú bajo el botón, alineado a su derecha; si no cabe debajo, se abre hacia arriba.
  useLayoutEffect(() => {
    if (!abierto) return;
    const disparador = boton.current?.getBoundingClientRect();
    const caja = menu.current?.getBoundingClientRect();
    if (!disparador || !caja) return;
    const cabeDebajo = disparador.bottom + SEPARACION + caja.height <= window.innerHeight - MARGEN;
    const top = cabeDebajo ? disparador.bottom + SEPARACION : Math.max(MARGEN, disparador.top - SEPARACION - caja.height);
    const left = Math.min(Math.max(MARGEN, disparador.right - caja.width), window.innerWidth - caja.width - MARGEN);
    setPosicion({ top, left });
    menu.current?.querySelector<HTMLElement>(OPCIONES)?.focus({ preventScroll: true });
  }, [abierto]);

  // Se cierra al pulsar fuera, cuando otra cosa se lleva el foco (la paleta de comandos, un diálogo), al desplazar la
  // página o al cambiar el tamaño de la ventana.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (evento: Event) => {
      const destino = evento.target as Node;
      if (menu.current?.contains(destino) || boton.current?.contains(destino)) return;
      cerrar(false);
    };
    const alDesplazar = (evento: Event) => {
      if (evento.target instanceof Node && menu.current?.contains(evento.target)) return;
      cerrar(false);
    };
    const alRedimensionar = () => cerrar(false);
    document.addEventListener("pointerdown", fuera, true);
    document.addEventListener("focusin", fuera);
    window.addEventListener("scroll", alDesplazar, true);
    window.addEventListener("resize", alRedimensionar);
    return () => {
      document.removeEventListener("pointerdown", fuera, true);
      document.removeEventListener("focusin", fuera);
      window.removeEventListener("scroll", alDesplazar, true);
      window.removeEventListener("resize", alRedimensionar);
    };
  }, [abierto, cerrar]);

  const alTeclearMenu = (evento: KeyboardEvent<HTMLDivElement>) => {
    evento.stopPropagation();
    const items = [...(menu.current?.querySelectorAll<HTMLElement>(OPCIONES) ?? [])];
    if (items.length === 0) return;
    const actual = items.indexOf(document.activeElement as HTMLElement);
    const ir = (indice: number) => items[(indice + items.length) % items.length]?.focus({ preventScroll: true });
    if (evento.key === "Escape") {
      evento.preventDefault();
      cerrar(true);
    } else if (evento.key === "Tab") {
      evento.preventDefault();
      cerrar(true);
    } else if (evento.key === "ArrowDown") {
      evento.preventDefault();
      ir(actual + 1);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      ir(actual - 1);
    } else if (evento.key === "Home") {
      evento.preventDefault();
      ir(0);
    } else if (evento.key === "End") {
      evento.preventDefault();
      ir(items.length - 1);
    }
  };

  return { abierto, posicion, boton, menu, cerrar, alternar, alTeclearMenu };
}

/**
 * Con `texto`, el botón es un desplegable con nombre («Documentos ▾») en lugar de «⋯».
 * Botón «⋯» con un menú de acciones secundarias (Duplicar, Eliminar…). Así una acción destructiva nunca queda como un
 * botón rojo suelto. Teclado: flechas, Inicio y Fin recorren las opciones; Escape cierra y devuelve el foco al botón.
 */
export default function MenuAcciones({ opciones, etiqueta, texto, icono, className = "" }: { opciones: OpcionMenuAcciones[]; etiqueta?: string; texto?: string; icono?: ReactNode; className?: string }) {
  const { t } = useIdioma();
  const { abierto, posicion, boton, menu, cerrar, alternar, alTeclearMenu } = useMenuFlotante();
  const id = useId();
  const nombre = etiqueta ?? texto ?? t("Más acciones");

  // El menú va en un portal, pero los eventos de React siguen subiendo por el árbol: la tarjeta o la ficha que lo
  // contiene no deben enterarse de lo que pasa dentro.
  const aislar = (evento: SyntheticEvent) => evento.stopPropagation();

  const elegir = (opcion: OpcionMenuAcciones) => {
    if (opcion.deshabilitada) return;
    cerrar(true);
    opcion.alElegir();
  };

  return (
    <>
      <button
        aria-controls={abierto ? id : undefined}
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label={nombre}
        className={`boton ${texto ? "boton-secundario" : "boton-discreto boton-icono"} ${className}`}
        data-menu-acciones=""
        onClick={(evento) => {
          evento.stopPropagation();
          alternar();
        }}
        onKeyDown={(evento) => {
          if (evento.key === "ArrowDown" || evento.key === "ArrowUp" || evento.key === "Enter" || evento.key === " ") evento.stopPropagation();
          if ((evento.key === "ArrowDown" || evento.key === "ArrowUp") && !abierto) {
            evento.preventDefault();
            alternar(true);
          }
        }}
        ref={boton}
        title={nombre}
        type="button"
      >
        {texto ? (
          <>
            {icono} {texto} <ChevronDown aria-hidden="true" size={14} />
          </>
        ) : (
          <Ellipsis aria-hidden="true" size={18} />
        )}
      </button>
      {abierto &&
        createPortal(
          <div
            aria-label={nombre}
            className="menu-acciones locamad-no-print"
            id={id}
            onClick={aislar}
            onKeyDown={alTeclearMenu}
            onPointerDown={aislar}
            ref={menu}
            role="menu"
            style={posicion}
          >
            {opciones.map((opcion) => (
              <button
                aria-disabled={opcion.deshabilitada ? "true" : undefined}
                className="menu-acciones-opcion"
                data-peligro={opcion.peligro ? "true" : undefined}
                key={opcion.id}
                onClick={() => elegir(opcion)}
                role="menuitem"
                tabIndex={-1}
                type="button"
              >
                {opcion.icono}
                <span className="min-w-0 flex-1 truncate">{opcion.etiqueta}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
