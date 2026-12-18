"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as EventoPuntero, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { arcoSolar, proyectarPunto, puntoMasCercano, trazadoArco } from "@/lib/arco-solar";
import { fechaIsoMadrid } from "@/lib/solar";
import { FASES_FOTO, type FaseFoto } from "@/lib/fases-foto";
import type { TonoSemaforo } from "@/lib/gestion-localizacion";
import type { Led, TonoLed } from "@/lib/led-estado";
import { etiquetaEncuadre, razonEncuadre, type EncuadreMesa } from "@/lib/encuadre";
import type { Prioridad } from "@/lib/prioridad-candidato";
import { VALORES_CLIENTE, type ValorCliente } from "@/lib/valoracion-cliente";
import { VisorEncuadre } from "./CintaTecnica";
import { InsigniaPrioridad } from "./PrioridadFicha";
import { useIdioma } from "./IdiomaContexto";
import { TONO_SEMAFORO, tieneCifras, type Tono } from "./tonos";

// Los LED del panel se leen como etiquetas de la base común: verde correcto, ámbar pendiente, rojo zona restringida (aviso,
// como en las tarjetas), azul informativo y gris descartada (problema, como en el resto de la app).
const TONO_LED: Record<TonoLed, Tono> = { verde: "ok", ambar: "aviso", azul: "neutro", rojo: "aviso", gris: "problema" };
import ImagenSegura from "./ImagenSegura";
import PortadaArquitectonica from "./PortadaArquitectonica";

/**
 * Datos que el inspector enseña. PRIVACIDAD: todo lo interno (fases de foto, costes, secuencias, Cover Set, notas técnicas, radar de
 * anacronismos) vive en `interno`, que el Explorador deja a null con ?vista=cliente o sin permisos de gestión. El componente no
 * decide nada sobre privacidad: simplemente no recibe esos datos.
 */
export interface DatosInspector {
  id: string;
  nombre: string;
  tipo: string;
  zona: string;
  direccion: string;
  estilo: string;
  latitud: number | null;
  longitud: number | null;
  fotos: { url: string; fase: FaseFoto }[];
  leds: Led[];
  esZbedepCentro: boolean;
  esZbe: boolean;
  epoca: { etiqueta: string; tono: TonoSemaforo } | null;
  logistica: { etiqueta: string; valor: string }[];
  interno: {
    coste: { tasas: number; extra: number; fianza: number } | null;
    secuencias: string;
    cover: string;
    radar: string;
    notas: string[];
    prioridad: Prioridad | "";
    /** Última valoración recibida del cliente / dirección. */
    valoracion: { valor: ValorCliente | ""; nombre?: string; nota?: string; reacciones?: readonly string[] } | null;
    /** Avisos operativos vigentes (ZBEDEP, permiso por atender, fianza pendiente). */
    avisos: string[];
  } | null;
}

export interface AccionInspector {
  id: string;
  etiqueta: string;
  icono: ReactNode;
  onClick: () => void;
  principal?: boolean;
}

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

const ANCHO = 320;
const ALTO = 150;

/** Mapa táctico: brújula, arco solar del día y estado de zona restringida, dibujados en SVG sin cargar ningún mapa. */
function MapaTactico({ latitud, longitud, zbedep, zbe }: { latitud: number | null; longitud: number | null; zbedep: boolean; zbe: boolean }) {
  const { t } = useIdioma();
  const [fecha] = useState(() => fechaIsoMadrid());
  const arco = useMemo(() => (latitud !== null && longitud !== null && Number.isFinite(latitud) && Number.isFinite(longitud) ? arcoSolar(latitud, longitud, fecha) : null), [latitud, longitud, fecha]);
  const ahora = useMemo(() => {
    if (!arco) return null;
    const d = new Date();
    return puntoMasCercano(arco.puntos, d.getHours() + d.getMinutes() / 60);
  }, [arco]);
  const marcaAhora = ahora ? proyectarPunto(ahora, ANCHO, ALTO) : null;
  const cenit = arco?.cenit ? proyectarPunto(arco.cenit, ANCHO, ALTO) : null;
  return (
    <div className="cine-tactico">
      <svg aria-label={t("Mapa táctico con el arco solar del día")} role="img" viewBox={`0 0 ${ANCHO} ${ALTO}`}>
        <g stroke="rgb(255 255 255 / 0.12)" strokeWidth="1">
          {[1, 2, 3].map((n) => (
            <line key={`v${n}`} x1={(ANCHO / 4) * n} x2={(ANCHO / 4) * n} y1="0" y2={ALTO} />
          ))}
          {[1, 2].map((n) => (
            <line key={`h${n}`} x1="0" x2={ANCHO} y1={(ALTO / 3) * n} y2={(ALTO / 3) * n} />
          ))}
        </g>
        <line stroke="rgb(197 164 93 / 0.6)" strokeDasharray="3 4" x1="8" x2={ANCHO - 8} y1={ALTO - 8} y2={ALTO - 8} />
        {[
          ["NE", 45],
          ["S", 180],
          ["NO", 315],
        ].map(([rotulo, azimut]) => {
          const { x } = proyectarPunto({ azimut: Number(azimut), elevacion: 0 }, ANCHO, ALTO);
          return (
            <text fill="rgb(233 229 218 / 0.7)" fontSize="8" key={rotulo} textAnchor="middle" x={x} y={ALTO - 12}>
              {rotulo}
            </text>
          );
        })}
        {arco && arco.puntos.length > 1 && <path className="cine-tactico-arco" d={trazadoArco(arco.puntos, ANCHO, ALTO)} />}
        {cenit && <circle cx={cenit.x} cy={cenit.y} fill="none" r="3" stroke="rgb(197 164 93)" />}
        {marcaAhora && <circle className="cine-tactico-sol" cx={marcaAhora.x} cy={marcaAhora.y} r="5.5" />}
        {/* Aguja norte */}
        <g transform={`translate(${ANCHO - 20} 22)`}>
          <circle fill="none" r="11" stroke="rgb(233 229 218 / 0.35)" />
          <path d="M0 -8L3 3L0 1L-3 3Z" fill="rgb(197 164 93)" />
          <text fill="rgb(233 229 218 / 0.8)" fontSize="7" textAnchor="middle" y="-13">
            N
          </text>
        </g>
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/10 px-3 py-2 text-[11.5px]">
        {arco && arco.puntos.length > 0 ? (
          <span>
            ☀ <span className="cifra">{arco.amanecer} → {arco.ocaso}</span> · {t("Hora dorada")} <span className="cifra">{arco.doradaTarde}</span>
          </span>
        ) : (
          <span>{t("Sin ubicación: arco solar no disponible")}</span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="cine-led" data-pulso={zbedep || zbe ? "true" : "false"} data-tono={zbedep || zbe ? "rojo" : "verde"} />
          {zbedep ? "ZBEDEP" : zbe ? t("Zona restringida (ZBE)") : t("Sin restricción de zona")}
        </span>
      </div>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="cine-inspector-seccion">
      <h3>{titulo}</h3>
      {children}
    </section>
  );
}

/** Carrusel inmersivo de fotos: desliza con el dedo (scroll con imán) o con las flechas; las fases solo se ofrecen al equipo interno. */
function Carrusel({ datos, encuadre, conFases }: { datos: DatosInspector; encuadre: EncuadreMesa; conFases: boolean }) {
  const { t } = useIdioma();
  const [fase, setFase] = useState<FaseFoto | "todas">("todas");
  const [indice, setIndice] = useState(0);
  const pista = useRef<HTMLDivElement>(null);
  const fotos = useMemo(() => (conFases && fase !== "todas" ? datos.fotos.filter((f) => f.fase === fase) : datos.fotos), [conFases, datos.fotos, fase]);
  const fasesConFotos = useMemo(() => FASES_FOTO.filter((f) => datos.fotos.some((foto) => foto.fase === f.id)), [datos.fotos]);

  const cambiarFase = (siguiente: FaseFoto | "todas") => {
    setFase(siguiente);
    setIndice(0);
    pista.current?.scrollTo({ left: 0 });
  };

  const ir = (destino: number) => {
    const el = pista.current;
    if (!el || fotos.length === 0) return;
    const siguiente = (destino + fotos.length) % fotos.length;
    el.scrollTo({ left: siguiente * el.clientWidth, behavior: "smooth" });
    setIndice(siguiente);
  };

  return (
    <div>
      <div className="cine-visor-caja relative overflow-hidden bg-[#0C0E0D]" style={{ aspectRatio: String(razonEncuadre("16:9")) }}>
        {fotos.length === 0 ? (
          <PortadaArquitectonica categoria={datos.tipo} latitud={datos.latitud} longitud={datos.longitud} nombre={datos.nombre} />
        ) : (
          <div
            className="flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
              setIndice((actual) => (actual === i ? actual : i));
            }}
            ref={pista}
          >
            {fotos.map((foto, i) => (
              <div className="relative size-full shrink-0 snap-center" key={`${i}-${foto.url.slice(-16)}`}>
                <ImagenSegura alt={`${datos.nombre} · ${i + 1}`} className="size-full object-cover" loading={i === 0 ? "eager" : "lazy"} src={foto.url} />
              </div>
            ))}
          </div>
        )}
        {fotos.length > 0 && <VisorEncuadre encuadre={encuadre} />}
        {fotos.length > 1 && (
          <>
            <button aria-label={t("Foto anterior")} className="cine-chip absolute left-2 top-1/2 size-8 -translate-y-1/2 justify-center !p-0" onClick={() => ir(indice - 1)} type="button">
              <ChevronLeft size={15} />
            </button>
            <button aria-label={t("Foto siguiente")} className="cine-chip absolute right-2 top-1/2 size-8 -translate-y-1/2 justify-center !p-0" onClick={() => ir(indice + 1)} type="button">
              <ChevronRight size={15} />
            </button>
            <span className="cine-mono absolute bottom-2 right-2 rounded-[2px] bg-black/55 px-1.5 py-0.5 text-[9px] text-white">
              {String(indice + 1).padStart(2, "0")} / {String(fotos.length).padStart(2, "0")}
            </span>
          </>
        )}
      </div>
      {conFases && fasesConFotos.length > 1 && (
        <div aria-label={t("Fases de la fotografía")} className="flex flex-wrap gap-1.5 px-4 pt-3" role="group">
          <button aria-pressed={fase === "todas"} className="cine-chip" onClick={() => cambiarFase("todas")} type="button">
            {t("Todas")}
          </button>
          {fasesConFotos.map((f) => (
            <button aria-pressed={fase === f.id} className="cine-chip" key={f.id} onClick={() => cambiarFase(f.id)} type="button">
              {t(f.corta)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Inspector cinemático (Quick Preview): cajón translúcido a la derecha en escritorio y hoja inferior táctil en móvil (arrastrar hacia
 * arriba para ampliar, hacia abajo para reducir o cerrar). No sustituye a la ficha completa: la acompaña con una vista rápida.
 */
export default function InspectorCinematico({ datos, encuadre, acciones, onCerrar }: { datos: DatosInspector; encuadre: EncuadreMesa; acciones: AccionInspector[]; onCerrar: () => void }) {
  const { t } = useIdioma();
  const [alta, setAlta] = useState(false);
  const [arrastre, setArrastre] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const inicio = useRef<number | null>(null);
  const interno = datos.interno;

  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onCerrar]);

  const alBajarAsa = (e: EventoPuntero<HTMLDivElement>) => {
    inicio.current = e.clientY;
    setArrastrando(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const alMoverAsa = (e: EventoPuntero<HTMLDivElement>) => {
    if (inicio.current === null) return;
    setArrastre(Math.max(0, e.clientY - inicio.current));
  };
  const alSoltarAsa = (e: EventoPuntero<HTMLDivElement>) => {
    if (inicio.current === null) return;
    const dy = e.clientY - inicio.current;
    inicio.current = null;
    setArrastrando(false);
    setArrastre(0);
    if (dy < -50) setAlta(true);
    else if (dy > 140) {
      if (alta) setAlta(false);
      else onCerrar();
    } else if (dy > 50) setAlta(false);
  };

  const cinta = (
    <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
      {datos.leds.map((led) => (
        <span className="etiqueta" data-led={led.id} data-tono={TONO_LED[led.tono]} key={led.id}>
          {t(led.etiqueta)}
        </span>
      ))}
      {interno?.prioridad ? <InsigniaPrioridad valor={interno.prioridad} /> : null}
      {datos.epoca && <span className="etiqueta" data-tono={TONO_SEMAFORO[datos.epoca.tono]}>{t(datos.epoca.etiqueta)}</span>}
    </div>
  );

  return (
    <aside
      aria-label={`${t("Vista rápida")} · ${datos.nombre}`}
      className="cine-inspector locamad-no-print"
      data-arrastrando={arrastrando ? "true" : "false"}
      data-inspector=""
      style={{ "--alto-hoja": alta ? "86dvh" : "46dvh", "--arrastre": `${arrastre}px` } as CSSProperties}
    >
      <div className="cine-inspector-asa" onPointerCancel={alSoltarAsa} onPointerDown={alBajarAsa} onPointerMove={alMoverAsa} onPointerUp={alSoltarAsa} />
      <header className="flex items-start gap-3 px-4 pb-2 pt-3 md:pt-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] opacity-70">{[datos.zona, datos.tipo].filter(Boolean).join(" · ")}</p>
          <h2 className="mt-0.5 line-clamp-2 font-serif text-2xl leading-tight">{datos.nombre}</h2>
          {datos.estilo && <p className="mt-0.5 line-clamp-1 font-serif text-sm italic opacity-70">{datos.estilo}</p>}
        </div>
        <button aria-label={t("Cerrar vista rápida")} className="boton boton-discreto boton-icono" onClick={onCerrar} type="button">
          <X size={16} />
        </button>
      </header>

      <div className="cine-inspector-cuerpo">
        <Carrusel conFases={Boolean(interno)} datos={datos} encuadre={encuadre} />
        {cinta}

        <Seccion titulo={t("Mapa táctico")}>
          <MapaTactico latitud={datos.latitud} longitud={datos.longitud} zbe={datos.esZbe} zbedep={datos.esZbedepCentro} />
          {datos.direccion && <p className="mt-2 text-[11.5px] opacity-75">{datos.direccion}</p>}
        </Seccion>

        {datos.logistica.length > 0 && (
          <Seccion titulo={t("Logística")}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {datos.logistica.map((fila) => (
                <div key={fila.etiqueta}>
                  <dt>{t(fila.etiqueta)}</dt>
                  <dd className={tieneCifras(fila.valor) ? "cifra" : undefined}>{fila.valor}</dd>
                </div>
              ))}
            </dl>
          </Seccion>
        )}

        {interno && (
          <>
            {interno.avisos.length > 0 && (
              <Seccion titulo={t("Avisos activos")}>
                <div className="flex flex-wrap gap-1.5">
                  {interno.avisos.map((aviso) => (
                    <span className="etiqueta" data-tono="aviso" key={aviso}>
                      {t(aviso)}
                    </span>
                  ))}
                </div>
              </Seccion>
            )}
            {interno.valoracion && (
              <Seccion titulo={t("Valoración del cliente / dirección")}>
                <p className="text-[12px] font-semibold">
                  {t(VALORES_CLIENTE.find((v) => v.id === interno.valoracion?.valor)?.etiqueta ?? "Comentario")}
                  {interno.valoracion.nombre ? ` · ${interno.valoracion.nombre}` : ""}
                </p>
                {interno.valoracion.reacciones && <p className="mt-1 text-[11px] opacity-75">{interno.valoracion.reacciones.map((r) => t(r)).join(" · ")}</p>}
                {interno.valoracion.nota && <p className="mt-1 text-[11.5px] opacity-75 [overflow-wrap:anywhere]">«{interno.valoracion.nota}»</p>}
              </Seccion>
            )}
            {interno.radar && (
              <Seccion titulo={t("Época y anacronismos")}>
                <p className="text-[12px] font-semibold">{interno.radar}</p>
              </Seccion>
            )}
            {interno.coste && (
              <Seccion titulo={t("Coste estimado")}>
                <dl className="grid grid-cols-3 gap-3">
                  <div>
                    <dt>{t("Tasas")}</dt>
                    <dd className="cifra">{euros.format(interno.coste.tasas)}</dd>
                  </div>
                  <div>
                    <dt>{t("Extras")}</dt>
                    <dd className="cifra">{euros.format(interno.coste.extra)}</dd>
                  </div>
                  <div>
                    <dt>{t("Fianza")}</dt>
                    <dd className="cifra">{euros.format(interno.coste.fianza)}</dd>
                  </div>
                </dl>
              </Seccion>
            )}
            {interno.secuencias && (
              <Seccion titulo={t("Secuencias")}>
                <p className="text-[12px] font-semibold">{interno.secuencias}</p>
              </Seccion>
            )}
            {interno.cover && (
              <Seccion titulo={t("Cover Set / Plan B")}>
                <p className="text-[12px] font-semibold">{interno.cover}</p>
              </Seccion>
            )}
            {interno.notas.length > 0 && (
              <Seccion titulo={t("Notas de la Mesa de Luz")}>
                <div className="flex flex-wrap gap-1.5">
                  {interno.notas.map((nota) => (
                    <span className="cine-chip" key={nota}>
                      {t(nota)}
                    </span>
                  ))}
                </div>
              </Seccion>
            )}
          </>
        )}
        <p className="px-4 pb-3 pt-1 text-[10px] opacity-50">{etiquetaEncuadre(encuadre)}</p>
      </div>

      <footer className="cine-inspector-pie">
        {acciones.map((accion) => (
          // Panel sobre el catálogo: la acción principal de la pantalla sigue siendo «Nueva localización», así que aquí todas son secundarias.
          <button className="boton boton-secundario flex-auto" data-principal={accion.principal ? "true" : "false"} key={accion.id} onClick={accion.onClick} type="button">
            {accion.icono}
            {accion.etiqueta}
          </button>
        ))}
      </footer>
    </aside>
  );
}
