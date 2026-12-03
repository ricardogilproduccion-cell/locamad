"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { createPortal } from "react-dom";
import { Ban, ChevronLeft, ChevronRight, ClipboardList, Columns2, GalleryThumbnails, Maximize2, MessageSquare, Minimize2, Star, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import VisorFotos from "./VisorFotos";
import { useIdioma } from "./IdiomaContexto";
import { etiquetaEpoca, zonaCompleta } from "./FichaPresentacion";
import ComparadorTomas from "./ComparadorTomas";
import { pieDe } from "@/lib/pies-foto";
import {
  ETIQUETAS_RAPIDAS,
  MAX_COMENTARIO,
  VALORACIONES_VACIAS,
  alternarDescartada,
  alternarEtiqueta,
  fijarComentario,
  leerValoraciones,
  resumenDeReunion,
  type Valoraciones,
} from "@/lib/valoraciones-lookbook";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";

/**
 * Una diapositiva solo admite la ficha publicable (la misma lista blanca de la vista de cliente): aquí no llegan
 * contactos, propietarios, tarifas ni notas internas. `permiso` es el único dato interno y solo lo envía producción.
 */
export type Diapositiva = LocalizacionPresentacion & { permiso?: string };

type Nivel = "limpia" | "notas" | "tecnica";

const NIVELES: ReadonlyArray<readonly [Nivel, string]> = [
  ["limpia", "Limpia"],
  ["notas", "Notas"],
  ["tecnica", "Técnica"],
];

const SECUNDARIAS = 3;
const ESPERA_CONTROLES_MS = 2800;
const PAUSA_RUEDA_MS = 650;

const leerFavoritas = (clave: string): string[] => {
  try {
    const guardado = JSON.parse(window.sessionStorage.getItem(clave) ?? "[]") as unknown;
    return Array.isArray(guardado) ? guardado.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};

const leerValoracionesGuardadas = (clave: string): Valoraciones => {
  try {
    return leerValoraciones(JSON.parse(window.sessionStorage.getItem(clave) ?? "null") as unknown);
  } catch {
    return VALORACIONES_VACIAS;
  }
};

const par = (n: number) => String(n).padStart(2, "0");

/** ¿La pulsación va a un campo de texto? Entonces no es una orden de la presentación. */
const enCampoDeTexto = (destino: EventTarget | null) => destino instanceof HTMLElement && destino.closest("textarea, input, select") !== null;

/** ¿Hay algo entre el punto tocado y la presentación que se desplace de verdad en ese eje? */
function seDesplaza(destino: EventTarget | null, eje: "x" | "y") {
  for (let el = destino as HTMLElement | null; el && !el.classList.contains("lb"); el = el.parentElement) {
    const estilo = window.getComputedStyle(el);
    const desbordado = eje === "x" ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight + 1;
    if (desbordado && /auto|scroll/.test(eje === "x" ? estilo.overflowX : estilo.overflowY)) return true;
  }
  return false;
}

const luzDe = (l: Diapositiva, t: (texto: string) => string) => [l.orientacion ? `${t("Fachada")} ${t(l.orientacion)}` : null, l.luz].filter(Boolean).join(" · ");

function FichaTecnica({ l }: { l: Diapositiva }) {
  const { t } = useIdioma();
  const pies = l.fotos.flatMap((foto, i) => (pieDe(l.pies, foto) ? [{ n: i + 1, texto: pieDe(l.pies, foto) }] : []));
  return (
    <aside aria-label={t("Ficha técnica")} className="lb-tecnica">
      <dl>
        <div>
          <dt>{t("Potencia eléctrica")}</dt>
          <dd>{l.potenciaKw !== null ? `${l.potenciaKw} kW` : t("Sin confirmar")}</dd>
        </div>
        <div>
          <dt>ZBEDEP</dt>
          <dd>{l.zbedep ? t(l.zbedep) : t("No")}</dd>
        </div>
        <div>
          <dt>SER</dt>
          <dd>{l.ser ? t("Aparcamiento regulado") : t("No")}</dd>
        </div>
        {l.permiso !== undefined && (
          <div data-permiso>
            <dt>{t("Estado del permiso")}</dt>
            <dd>{t(l.permiso)}</dd>
          </div>
        )}
        {l.parque && (
          <div>
            <dt>{t("Capas del entorno")}</dt>
            <dd>{t(l.parque)}</dd>
          </div>
        )}
      </dl>
      {pies.length > 0 && (
        <ol>
          {pies.map((pie) => (
            <li key={pie.n}>
              <span>{pie.n}</span> {pie.texto}
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

/** Presentación en sala: una localización por doble página, a pantalla completa. */
export default function Lookbook({
  titulo,
  diapositivas,
  claveFavoritas,
  onCerrar,
}: {
  titulo: string;
  diapositivas: readonly Diapositiva[];
  /** Las preseleccionadas duran lo que la sesión del navegador. */
  claveFavoritas: string;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const almacen = `locamad-favoritas:${claveFavoritas}`;
  const [favoritas, setFavoritas] = useState<string[]>(() => (typeof window === "undefined" ? [] : leerFavoritas(almacen)));
  const almacenValoraciones = `locamad-valoraciones:${claveFavoritas}`;
  const [valoraciones, setValoraciones] = useState<Valoraciones>(() => (typeof window === "undefined" ? VALORACIONES_VACIAS : leerValoracionesGuardadas(almacenValoraciones)));
  const [comparando, setComparando] = useState(false);
  const [comentando, setComentando] = useState(false);
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [soloFavoritas, setSoloFavoritas] = useState(false);
  const [actualId, setActualId] = useState(diapositivas[0]?.id ?? "");
  const [sentido, setSentido] = useState<1 | -1>(1);
  const [sala, setSala] = useState(false);
  const [nivel, setNivel] = useState<Nivel>("notas");
  const [tira, setTira] = useState(false);
  const [foto, setFoto] = useState(0);
  const [visor, setVisor] = useState<number | null>(null);
  const [controles, setControles] = useState(true);
  const raizRef = useRef<HTMLDivElement>(null);
  const tiraRef = useRef<HTMLUListElement>(null);
  const toqueRef = useRef<{ x: number; y: number } | null>(null);
  const deslizadoRef = useRef(false);
  const ruedaRef = useRef({ suma: 0, hasta: 0, ultimo: 0 });
  const ocultarRef = useRef(0);
  const pantallaRef = useRef(false);

  const filtradas = soloFavoritas ? diapositivas.filter((d) => favoritas.includes(d.id)) : diapositivas;
  // Si al filtrar no queda ninguna, se muestran todas.
  const lista = filtradas.length > 0 ? filtradas : diapositivas;
  const indice = Math.max(0, lista.findIndex((d) => d.id === actualId));
  const actual = lista[indice];
  const esFavorita = actual ? favoritas.includes(actual.id) : false;
  const esDescartada = actual ? valoraciones.descartadas.includes(actual.id) : false;
  const fotos = actual?.fotos ?? [];
  const fotoActual = Math.min(foto, Math.max(0, fotos.length - 1));

  const irA = useCallback(
    (destino: number) => {
      const siguiente = lista[destino];
      if (!siguiente || destino === indice) return;
      setSentido(destino > indice ? 1 : -1);
      setActualId(siguiente.id);
      setFoto(0);
      setComparando(false);
      setComentando(false);
    },
    [lista, indice],
  );
  const avanzar = useCallback((paso: number) => irA(indice + paso), [irA, indice]);

  const guardarValoraciones = useCallback(
    (siguientes: Valoraciones) => {
      setValoraciones(siguientes);
      try {
        window.sessionStorage.setItem(almacenValoraciones, JSON.stringify(siguientes));
      } catch {
        // Sin almacenamiento: las valoraciones duran lo que la presentación abierta.
      }
    },
    [almacenValoraciones],
  );

  const alternarFavorita = useCallback(() => {
    if (!actual) return;
    // Preseleccionar una localización descartada la rescata.
    if (!favoritas.includes(actual.id) && valoraciones.descartadas.includes(actual.id)) guardarValoraciones(alternarDescartada(valoraciones, actual.id));
    const siguientes = favoritas.includes(actual.id) ? favoritas.filter((id) => id !== actual.id) : [...favoritas, actual.id];
    // Quitar la actual mientras solo se ven favoritas lleva a la vecina.
    if (soloFavoritas && !siguientes.includes(actual.id)) {
      const vecina = lista[indice + 1] ?? lista[indice - 1];
      if (vecina) setActualId(vecina.id);
      if (siguientes.length === 0) setSoloFavoritas(false);
      setFoto(0);
    }
    setFavoritas(siguientes);
    try {
      window.sessionStorage.setItem(almacen, JSON.stringify(siguientes));
    } catch {
      // Sin almacenamiento: las marcas duran lo que la presentación abierta.
    }
  }, [actual, favoritas, soloFavoritas, lista, indice, almacen, valoraciones, guardarValoraciones]);

  const descartarActual = useCallback(() => {
    if (!actual) return;
    const marcando = !valoraciones.descartadas.includes(actual.id);
    guardarValoraciones(alternarDescartada(valoraciones, actual.id));
    // Descartar una favorita le quita la estrella.
    if (marcando && favoritas.includes(actual.id)) {
      const siguientes = favoritas.filter((id) => id !== actual.id);
      setFavoritas(siguientes);
      if (soloFavoritas && siguientes.length === 0) setSoloFavoritas(false);
      try {
        window.sessionStorage.setItem(almacen, JSON.stringify(siguientes));
      } catch {
        // Sin almacenamiento: las marcas duran lo que la presentación abierta.
      }
    }
  }, [actual, valoraciones, favoritas, soloFavoritas, almacen, guardarValoraciones]);

  const textoResumen = resumenAbierto
    ? resumenDeReunion(titulo, diapositivas, favoritas, valoraciones, {
        favoritas: t("Favoritas"),
        descartadas: t("Descartadas"),
        comentarios: t("Comentarios"),
        sinValoraciones: t("Sin valoraciones todavía."),
      })
    : "";
  const copiarResumen = async () => {
    try {
      await navigator.clipboard.writeText(textoResumen);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      // Sin portapapeles: el texto sigue a la vista para copiarlo a mano.
    }
  };

  const alternarSoloFavoritas = () => {
    if (!soloFavoritas && !diapositivas.some((d) => favoritas.includes(d.id))) return;
    if (!soloFavoritas && !esFavorita) {
      setActualId(diapositivas.find((d) => favoritas.includes(d.id))?.id ?? actualId);
      setFoto(0);
    }
    setSoloFavoritas(!soloFavoritas);
  };

  const mostrarControles = useCallback(() => {
    setControles(true);
    window.clearTimeout(ocultarRef.current);
    ocultarRef.current = window.setTimeout(() => setControles(false), ESPERA_CONTROLES_MS);
  }, []);

  const entrarSala = useCallback(() => {
    setSala(true);
    setTira(false);
    mostrarControles();
    // En iPhone no existe la pantalla completa de elementos: la sala ocupa igualmente toda la ventana.
    // Se pide para la página entera, así el visor de fotos sigue viéndose encima.
    const raiz = document.documentElement;
    if (raiz.requestFullscreen && !document.fullscreenElement) {
      raiz
        .requestFullscreen()
        .then(() => (pantallaRef.current = true))
        .catch(() => undefined);
    }
  }, [mostrarControles]);

  const salirSala = useCallback(() => {
    setSala(false);
    setControles(true);
    window.clearTimeout(ocultarRef.current);
    pantallaRef.current = false;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);

  // El navegador sale de pantalla completa con Esc sin avisar a la página: la sala se cierra a la vez.
  useEffect(() => {
    const cambio = () => {
      if (!document.fullscreenElement && pantallaRef.current) {
        pantallaRef.current = false;
        setSala(false);
        setControles(true);
        window.clearTimeout(ocultarRef.current);
      }
    };
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    raizRef.current?.focus();
    return () => {
      document.body.style.overflow = desbordamiento;
      window.clearTimeout(ocultarRef.current);
      if (pantallaRef.current && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      anterior?.focus?.();
    };
  }, []);

  // Teclado. El visor de fotos captura antes: con él abierto estas teclas no llegan.
  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const destino = evento.target as HTMLElement;
      const clave = evento.key.toLowerCase();
      // Escribiendo un comentario (o eligiendo en un desplegable) las teclas son del campo, no de la presentación.
      if (enCampoDeTexto(destino)) {
        if (clave === "escape") (destino as HTMLElement).blur();
        else return;
      } else if (clave === "escape") {
        if (resumenAbierto) setResumenAbierto(false);
        else if (comentando) setComentando(false);
        else if (tira) setTira(false);
        else if (sala) salirSala();
        else onCerrar();
      } else if (clave === "arrowright" || clave === "pagedown") avanzar(1);
      else if (clave === "arrowleft" || clave === "pageup") avanzar(-1);
      else if (clave === " ") {
        // Un botón al que se ha llegado con el teclado conserva su pulsación con Espacio.
        if (destino.matches("button:focus-visible")) return;
        avanzar(evento.shiftKey ? -1 : 1);
      } else if (clave === "arrowdown" && fotos.length > 1) setFoto((fotoActual + 1) % fotos.length);
      else if (clave === "arrowup" && fotos.length > 1) setFoto((fotoActual - 1 + fotos.length) % fotos.length);
      else if (clave === "home") irA(0);
      else if (clave === "end") irA(lista.length - 1);
      else if (clave === "f") {
        if (sala) salirSala();
        else entrarSala();
      } else if (clave === "p") alternarFavorita();
      else if (clave === "d") descartarActual();
      else if (clave === "c" && fotos.length > 1) setComparando(true);
      else if (clave === "t") setNivel((previo) => (previo === "tecnica" ? "notas" : "tecnica"));
      else if (clave === "tab") {
        // El foco no sale de la presentación.
        const controlesVisibles = Array.from(raizRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);
        const posicion = controlesVisibles.indexOf(document.activeElement as HTMLElement);
        controlesVisibles[(posicion + (evento.shiftKey ? -1 : 1) + controlesVisibles.length) % controlesVisibles.length]?.focus();
        if (sala) mostrarControles();
      } else return;
      evento.preventDefault();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [tira, sala, salirSala, entrarSala, onCerrar, avanzar, irA, lista.length, fotos.length, fotoActual, alternarFavorita, descartarActual, mostrarControles, resumenAbierto, comentando]);

  // La miniatura actual queda a la vista y se precargan las portadas vecinas.
  useEffect(() => {
    tiraRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tira, actualId]);
  useEffect(() => {
    for (const vecina of [lista[indice + 1], lista[indice - 1]]) {
      if (vecina?.fotos[0]) new window.Image().src = vecina.fotos[0];
    }
  }, [lista, indice]);

  // Un gesto de rueda o de trackpad pasa una sola página.
  const alRodar = (evento: WheelEvent) => {
    if (visor !== null || evento.ctrlKey) return;
    const horizontal = Math.abs(evento.deltaX) > Math.abs(evento.deltaY);
    if (seDesplaza(evento.target, horizontal ? "x" : "y")) return;
    const ahora = Date.now();
    const delta = horizontal ? evento.deltaX : evento.deltaY;
    if (ahora < ruedaRef.current.hasta) {
      // Mientras dure la inercia del trackpad no se acumula otro paso.
      ruedaRef.current.hasta = Math.max(ruedaRef.current.hasta, ahora + 120);
      return;
    }
    // Un empujón pequeño y aislado no se guarda para sumarse al siguiente gesto.
    if (ahora - ruedaRef.current.ultimo > 300) ruedaRef.current.suma = 0;
    ruedaRef.current.ultimo = ahora;
    ruedaRef.current.suma += delta;
    if (Math.abs(ruedaRef.current.suma) >= 60) {
      avanzar(ruedaRef.current.suma > 0 ? 1 : -1);
      ruedaRef.current = { suma: 0, hasta: ahora + PAUSA_RUEDA_MS, ultimo: ahora };
    }
  };

  const alPulsar = (evento: PointerEvent) => {
    deslizadoRef.current = false;
    if (sala) mostrarControles();
    // El deslizamiento lateral pasa página, salvo sobre algo que ya se desplaza en horizontal (las miniaturas).
    toqueRef.current = evento.pointerType === "mouse" || enCampoDeTexto(evento.target) || seDesplaza(evento.target, "x") ? null : { x: evento.clientX, y: evento.clientY };
  };
  const alSoltar = (evento: PointerEvent) => {
    const origen = toqueRef.current;
    toqueRef.current = null;
    if (!origen) return;
    const dx = evento.clientX - origen.x;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(evento.clientY - origen.y)) return;
    deslizadoRef.current = true;
    avanzar(dx < 0 ? 1 : -1);
  };
  const ampliar = (i: number) => {
    if (!deslizadoRef.current) setVisor(i);
  };

  if (typeof document === "undefined" || !actual) return null;

  const luz = luzDe(actual, t);
  const secundarias = fotos.slice(1, 1 + SECUNDARIAS);
  const restantes = fotos.length - 1 - secundarias.length;
  const totalFavoritas = diapositivas.filter((d) => favoritas.includes(d.id)).length;

  const botonFavorita = (
    <button aria-pressed={esFavorita} className="lb-favorita" onClick={alternarFavorita} title="P" type="button">
      <Star aria-hidden="true" size={15} fill={esFavorita ? "currentColor" : "none"} />
      {t(esFavorita ? "Favorita de la reunión" : "Preseleccionar")}
    </button>
  );
  const botonDescartar = (
    <button aria-pressed={esDescartada} className="lb-descartar" onClick={descartarActual} title="D" type="button">
      <Ban aria-hidden="true" size={14} />
      {t(esDescartada ? "Descartada" : "Descartar")}
    </button>
  );
  const botonComparar =
    fotos.length > 1 ? (
      <button aria-pressed={comparando} className="lb-boton" onClick={() => setComparando((abierto) => !abierto)} title="C" type="button">
        <Columns2 aria-hidden="true" size={13} /> {t("Comparar tomas")}
      </button>
    ) : null;
  const etiquetasVisuales = [actual.ambito ? t(actual.ambito) : null, etiquetaEpoca(actual) ? t(etiquetaEpoca(actual) as string) : null, actual.parque ? t(actual.parque) : null].filter((etiqueta): etiqueta is string => Boolean(etiqueta));
  const botonSoloFavoritas = (
    <button aria-pressed={soloFavoritas} className="lb-boton" disabled={!soloFavoritas && totalFavoritas === 0} onClick={alternarSoloFavoritas} type="button">
      <Star aria-hidden="true" size={13} fill="currentColor" /> {t("Solo favoritas")} ({totalFavoritas})
    </button>
  );
  const flechas = comparando ? null : (
    <>
      <button aria-label={t("Localización anterior")} className="lb-flecha lb-flecha-izquierda" disabled={indice === 0} onClick={() => avanzar(-1)} type="button">
        <ChevronLeft size={26} />
      </button>
      <button aria-label={t("Localización siguiente")} className="lb-flecha lb-flecha-derecha" disabled={indice === lista.length - 1} onClick={() => avanzar(1)} type="button">
        <ChevronRight size={26} />
      </button>
    </>
  );

  return createPortal(
    <div
      aria-label={`Lookbook · ${titulo}`}
      aria-modal="true"
      className="lb locamad-no-print"
      data-controles={controles}
      data-sala={sala}
      onClick={(evento) => evento.stopPropagation()}
      onPointerCancel={() => (toqueRef.current = null)}
      onPointerDown={alPulsar}
      onPointerMove={sala ? mostrarControles : undefined}
      onPointerUp={alSoltar}
      onWheel={alRodar}
      ref={raizRef}
      role="dialog"
      tabIndex={-1}
    >
      {!sala && (
        <header className="lb-barra">
          <p className="lb-marca">
            <span>Lookbook</span> {titulo}
          </p>
          <p aria-live="polite" className="lb-contador">
            {par(indice + 1)} / {par(lista.length)}
          </p>
          <div className="lb-acciones">
            <button className="lb-boton" onClick={() => setResumenAbierto(true)} type="button">
              <ClipboardList aria-hidden="true" size={13} /> {t("Resumen")}
            </button>
            {botonSoloFavoritas}
            <button className="lb-boton" onClick={entrarSala} title="F" type="button">
              <Maximize2 aria-hidden="true" size={13} /> {t("Proyectar")}
            </button>
            <button aria-label={t("Cerrar Lookbook")} className="lb-boton lb-boton-icono" onClick={onCerrar} type="button">
              <X size={16} />
            </button>
          </div>
        </header>
      )}

      <div className="lb-escena">
        {sala ? (
          // ---------- Proyección: solo la fotografía y lo imprescindible ----------
          <article className="lb-proyeccion" data-id={actual.id} data-sentido={sentido} key={actual.id}>
            {fotos.length > 0 ? (
              <ImagenSegura alt={pieDe(actual.pies, fotos[fotoActual]) || actual.nombre} className="lb-proyeccion-foto" draggable={false} key={fotos[fotoActual]} src={fotos[fotoActual]} />
            ) : (
              <p className="lb-sin-foto">{t("Pendiente de foto")}</p>
            )}
            <div className="lb-velo">
              <h2>
                {esFavorita && <Star aria-label={t("Favorita de la reunión")} className="lb-marcada" fill="currentColor" size={26} />}
                {actual.nombre}
              </h2>
              {nivel !== "limpia" && (
                <>
                  <p className="lb-zona">{zonaCompleta(actual)}</p>
                  {luz && <p className="lb-luz">{luz}</p>}
                  {actual.nota && <p className="lb-nota">{actual.nota}</p>}
                </>
              )}
            </div>
            {nivel === "tecnica" && <FichaTecnica l={actual} />}
          </article>
        ) : (
          // ---------- Doble página ----------
          <article className="lb-pagina" data-descartada={esDescartada} data-espejo={indice % 2 === 1} data-id={actual.id} data-sentido={sentido} data-solo={secundarias.length === 0} key={actual.id}>
            <div className="lb-principal">
              {fotos.length > 0 ? (
                <button aria-label={`${t("Ver fotografías de")} ${actual.nombre}`} onClick={() => ampliar(0)} type="button">
                  <ImagenSegura alt={pieDe(actual.pies, fotos[0]) || actual.nombre} draggable={false} src={fotos[0]} />
                </button>
              ) : (
                <p className="lb-sin-foto">{t("Pendiente de foto")}</p>
              )}
              {esFavorita && (
                <span className="lb-sello">
                  <Star aria-hidden="true" fill="currentColor" size={13} /> {t("Favorita")}
                </span>
              )}
              {esDescartada && (
                <span className="lb-sello lb-sello-descartada">
                  <Ban aria-hidden="true" size={13} /> {t("Descartada")}
                </span>
              )}
            </div>

            <div className="lb-texto">
              <p className="lb-categoria">{[actual.categoria, actual.estilo].filter(Boolean).join(" · ")}</p>
              <h2>{actual.nombre}</h2>
              <p className="lb-zona">{zonaCompleta(actual)}</p>
              {luz && <p className="lb-luz">{luz}</p>}
              {etiquetasVisuales.length > 0 && (
                <ul aria-label={t("Etiquetas visuales")} className="lb-etiquetas">
                  {etiquetasVisuales.map((etiqueta) => (
                    <li key={etiqueta}>{etiqueta}</li>
                  ))}
                </ul>
              )}
              {actual.nota && <p className="lb-nota">{actual.nota}</p>}
              <div className="lb-texto-acciones">
                {botonFavorita}
                {botonDescartar}
                <button aria-expanded={comentando} className="lb-boton" onClick={() => setComentando((abierto) => !abierto)} type="button">
                  <MessageSquare aria-hidden="true" size={13} /> {t("Comentar")}
                  {(valoraciones.comentarios[actual.id] || valoraciones.etiquetas[actual.id]?.length) && <span aria-hidden="true" className="lb-punto" />}
                </button>
                {botonComparar}
                <button aria-expanded={nivel === "tecnica"} className="lb-boton" onClick={() => setNivel(nivel === "tecnica" ? "notas" : "tecnica")} title="T" type="button">
                  {t("Ficha técnica")}
                </button>
              </div>
              {comentando && (
                <div className="lb-comentario">
                  <div aria-label={t("Reacciones rápidas")} className="lb-chips" role="group">
                    {ETIQUETAS_RAPIDAS.map((etiqueta) => (
                      <button aria-pressed={valoraciones.etiquetas[actual.id]?.includes(etiqueta) ?? false} key={etiqueta} onClick={() => guardarValoraciones(alternarEtiqueta(valoraciones, actual.id, etiqueta))} type="button">
                        {t(etiqueta)}
                      </button>
                    ))}
                  </div>
                  <textarea
                    aria-label={t("Comentario sobre esta localización")}
                    maxLength={MAX_COMENTARIO}
                    onChange={(evento) => guardarValoraciones(fijarComentario(valoraciones, actual.id, evento.target.value))}
                    placeholder={t("Un comentario visual: qué te gusta, qué cambiarías…")}
                    rows={3}
                    value={valoraciones.comentarios[actual.id] ?? ""}
                  />
                  <p>
                    {(valoraciones.comentarios[actual.id] ?? "").length}/{MAX_COMENTARIO} · {t("Solo se guarda en esta sesión de tu navegador. No incluyas datos personales ni económicos.")}
                  </p>
                </div>
              )}
              {nivel === "tecnica" && <FichaTecnica l={actual} />}
            </div>

            {secundarias.length > 0 && (
              <ul className="lb-mosaico" data-n={secundarias.length}>
                {secundarias.map((url, i) => (
                  <li key={`${i}-${url.slice(-40)}`}>
                    <button aria-label={`${t("Ver fotografías de")} ${actual.nombre}: ${i + 2}`} onClick={() => ampliar(i + 1)} type="button">
                      <ImagenSegura alt={pieDe(actual.pies, url) || `${actual.nombre} ${i + 2}`} draggable={false} src={url} />
                      {restantes > 0 && i === secundarias.length - 1 && <span className="lb-mas">+{restantes}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}
        {comparando && fotos.length > 1 && <ComparadorTomas fotos={fotos} key={actual.id} etiquetas={actual.etiquetas} nombre={actual.nombre} onCerrar={() => setComparando(false)} pies={actual.pies} />}
        {flechas}
      </div>

      {sala ? (
        <div className="lb-mando">
          {botonFavorita}
          {botonDescartar}
          {botonComparar}
          <div aria-label={t("Información en pantalla")} className="lb-segmento" role="group">
            {NIVELES.map(([id, etiqueta]) => (
              <button aria-pressed={nivel === id} key={id} onClick={() => setNivel(id)} type="button">
                {t(etiqueta)}
              </button>
            ))}
          </div>
          {fotos.length > 1 && (
            <button className="lb-boton" onClick={() => setFoto((fotoActual + 1) % fotos.length)} type="button">
              {t("Foto")} {fotoActual + 1}/{fotos.length}
            </button>
          )}
          {botonSoloFavoritas}
          <span className="lb-contador">
            {par(indice + 1)} / {par(lista.length)}
          </span>
          <button className="lb-boton" onClick={salirSala} title="F" type="button">
            <Minimize2 aria-hidden="true" size={13} /> {t("Salir de la proyección")}
          </button>
        </div>
      ) : (
        <footer className="lb-pie">
          <button aria-expanded={tira} className="lb-boton" onClick={() => setTira((abierta) => !abierta)} type="button">
            <GalleryThumbnails aria-hidden="true" size={14} /> {t("Miniaturas")}
          </button>
          <p className="lb-ayuda">{t("← → o Espacio para pasar · F proyectar · P preseleccionar · D descartar · C comparar tomas · T ficha técnica · Esc salir")}</p>
          {tira && (
            <ul aria-label={t("Miniaturas")} className="lb-tira" ref={tiraRef}>
              {lista.map((d, i) => (
                <li key={d.id}>
                  <button aria-current={d.id === actual.id} data-descartada={valoraciones.descartadas.includes(d.id)} onClick={() => irA(i)} type="button">
                    {d.fotos[0] ? <ImagenSegura alt="" draggable={false} loading="lazy" src={d.fotos[0]} /> : <span className="lb-tira-hueco" />}
                    <span>
                      {favoritas.includes(d.id) && <Star aria-label={t("Favorita")} fill="currentColor" size={10} />} {d.nombre}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </footer>
      )}

      {resumenAbierto && (
        <div aria-label={t("Resumen de la reunión")} aria-modal="true" className="lb-resumen" role="dialog">
          <div>
            <h3>{t("Resumen de la reunión")}</h3>
            <pre>{textoResumen}</pre>
            <p>{t("Se queda en tu navegador: nada de esto se envía a nadie.")}</p>
            <div>
              <button className="lb-boton" onClick={() => void copiarResumen()} type="button">
                {copiado ? t("Copiado") : t("Copiar resumen")}
              </button>
              <button className="lb-boton" onClick={() => setResumenAbierto(false)} type="button">
                {t("Cerrar")}
              </button>
            </div>
          </div>
        </div>
      )}

      {visor !== null && fotos.length > 0 && <VisorFotos fotos={fotos} inicio={visor} onCerrar={() => setVisor(null)} pies={actual.pies} titulo={actual.nombre} />}
    </div>,
    document.body,
  );
}
