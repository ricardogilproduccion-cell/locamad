"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode, type SyntheticEvent } from "react";
import { ChevronLeft, ChevronRight, Expand, Eye, EyeOff, Lock, MapPinPlus, ScanLine, Trash2 } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { useIdioma } from "./IdiomaContexto";
import { pieDe, type PiesFoto } from "@/lib/pies-foto";
import { EJEMPLOS_ANOTACION, MAX_ANOTACIONES, MAX_TEXTO_ANOTACION, TIPOS_ANOTACION, anotacionesDe, totalAnotaciones, type Anotacion, type Anotaciones, type TipoAnotacion } from "@/lib/anotaciones";

const FORMATOS = [
  { id: "1.85", etiqueta: "1.85:1", razon: 1.85 },
  { id: "2.39", etiqueta: "2.39:1 Anamorphic", razon: 2.39 },
  { id: "16:9", etiqueta: "16:9", razon: 16 / 9 },
  { id: "4:3", etiqueta: "4:3", razon: 4 / 3 },
] as const;

type Formato = (typeof FORMATOS)[number]["id"];

interface Borrador {
  /** null = anotación nueva. */
  id: string | null;
  x: number;
  y: number;
  texto: string;
  tipo: TipoAnotacion;
  interna: boolean;
}

/** El mayor rectángulo de proporción `razon` que cabe en una caja de ancho × alto. */
const encajar = (ancho: number, alto: number, razon: number) =>
  ancho / alto > razon ? { ancho: alto * razon, alto } : { ancho, alto: ancho / razon };

const nuevoId = () => `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const colorDe = (tipo: TipoAnotacion) => TIPOS_ANOTACION.find((t) => t.id === tipo)?.color ?? "#5E5C55";

/** Máscara de formato, tercios, centro óptico y zonas seguras, en píxeles de la foto visible. */
function Visor({ ancho, alto, formato, tercios, centro, segura }: { ancho: number; alto: number; formato: Formato; tercios: boolean; centro: boolean; segura: boolean }) {
  const razon = FORMATOS.find((f) => f.id === formato)!.razon;
  const cuadro = encajar(ancho, alto, razon);
  const x = (ancho - cuadro.ancho) / 2;
  const y = (alto - cuadro.alto) / 2;
  const zona = (margen: number, clase: string) => (
    <rect className={clase} height={cuadro.alto * (1 - margen * 2)} width={cuadro.ancho * (1 - margen * 2)} x={x + cuadro.ancho * margen} y={y + cuadro.alto * margen} />
  );
  const cx = ancho / 2;
  const cy = alto / 2;
  return (
    <svg aria-hidden="true" className="es-visor" data-formato={formato} height={alto} viewBox={`0 0 ${ancho} ${alto}`} width={ancho}>
      <path className="es-mascara" d={`M0 0H${ancho}V${alto}H0Z M${x} ${y}V${y + cuadro.alto}H${x + cuadro.ancho}V${y}Z`} fillRule="evenodd" />
      <rect className="es-cuadro" height={cuadro.alto} width={cuadro.ancho} x={x} y={y} />
      {tercios &&
        [1, 2].map((i) => (
          <g className="es-tercios" key={i}>
            <line x1={x + (cuadro.ancho * i) / 3} x2={x + (cuadro.ancho * i) / 3} y1={y} y2={y + cuadro.alto} />
            <line x1={x} x2={x + cuadro.ancho} y1={y + (cuadro.alto * i) / 3} y2={y + (cuadro.alto * i) / 3} />
          </g>
        ))}
      {centro && (
        <g className="es-centro">
          <line x1={cx - 14} x2={cx - 4} y1={cy} y2={cy} />
          <line x1={cx + 4} x2={cx + 14} y1={cy} y2={cy} />
          <line x1={cx} x2={cx} y1={cy - 14} y2={cy - 4} />
          <line x1={cx} x2={cx} y1={cy + 4} y2={cy + 14} />
          <circle cx={cx} cy={cy} r="2" />
        </g>
      )}
      {segura && (
        <>
          {zona(0.05, "es-segura")}
          {zona(0.1, "es-segura es-segura-titulos")}
        </>
      )}
      <text className="es-rotulo" x={x + 8} y={y + 16}>
        {FORMATOS.find((f) => f.id === formato)!.etiqueta}
      </text>
    </svg>
  );
}

/**
 * Galería protagonista de la ficha: foto grande, tira de miniaturas, visor de cámara opcional y notas sobre plano.
 * Sin `onAnotar` es de solo lectura.
 */
export default function EstudioFotografico({
  fotos,
  pies,
  anotaciones,
  titulo,
  onAnotar,
  onAmpliar,
  vacio,
  acciones,
  ajustada = false,
}: {
  fotos: readonly string[];
  pies?: PiesFoto;
  anotaciones: Anotaciones;
  titulo: string;
  onAnotar?: (foto: string, lista: Anotacion[]) => void;
  onAmpliar: (indice: number) => void;
  /** Lo que se muestra cuando no hay fotografías. */
  vacio?: ReactNode;
  /** Botones propios de quien lo usa (cámara, portada…). */
  acciones?: ReactNode;
  /**
   * Ficha interna: la escena toma la proporción de la foto (sin franjas vacías ni recortes). Si la foto es tan alta que no
   * cabe, los lados se rellenan con la propia foto desenfocada.
   */
  ajustada?: boolean;
}) {
  const { t } = useIdioma();
  const [elegida, setElegida] = useState(0);
  const [visor, setVisor] = useState(false);
  const [formato, setFormato] = useState<Formato>("2.39");
  const [tercios, setTercios] = useState(true);
  const [centro, setCentro] = useState(true);
  const [segura, setSegura] = useState(false);
  const [verNotas, setVerNotas] = useState(true);
  const [anotando, setAnotando] = useState(false);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [activa, setActiva] = useState<string | null>(null);
  const [naturales, setNaturales] = useState<Record<string, number>>({});
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const observador = useRef<ResizeObserver | null>(null);

  const total = fotos.length;
  const indice = Math.min(elegida, Math.max(0, total - 1));
  const foto = fotos[indice];
  const notas = foto ? anotacionesDe(anotaciones, foto) : [];
  const pie = foto ? pieDe(pies, foto) : "";
  const razon = (foto && naturales[foto]) || 3 / 2;
  const marco = caja.ancho > 0 && caja.alto > 0 ? encajar(caja.ancho, caja.alto, razon) : null;
  const conRelleno = ajustada && marco !== null && (caja.ancho - marco.ancho > 2 || caja.alto - marco.alto > 2);
  const lleno = totalAnotaciones(anotaciones) >= MAX_ANOTACIONES;

  // La foto se ajusta entera a la escena: así los pines y las máscaras caen sobre la imagen y no sobre el fondo.
  const medir = useCallback((escena: HTMLDivElement | null) => {
    observador.current?.disconnect();
    if (!escena) return;
    observador.current = new ResizeObserver(([entrada]) => setCaja({ ancho: entrada.contentRect.width, alto: entrada.contentRect.height }));
    observador.current.observe(escena);
  }, []);

  const cerrarNota = () => {
    setBorrador(null);
    setAnotando(false);
  };

  const ir = useCallback(
    (nuevo: number) => {
      setElegida((nuevo + total) % total);
      setBorrador(null);
      setActiva(null);
    },
    [total],
  );

  // ← → cambian de foto (salvo al escribir) y Esc sale del modo de anotar sin cerrar la ficha.
  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape" && (anotando || borrador)) {
        evento.preventDefault();
        evento.stopImmediatePropagation();
        setBorrador(null);
        setAnotando(false);
        return;
      }
      if ((evento.key !== "ArrowLeft" && evento.key !== "ArrowRight") || total < 2 || evento.defaultPrevented) return;
      if ((evento.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      ir(indice + (evento.key === "ArrowLeft" ? -1 : 1));
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [anotando, borrador, indice, ir, total]);

  if (!foto) return <div className="es-foto es-foto-vacia">{vacio ?? <p>{t("Pendiente de foto")}</p>}</div>;

  const alCargar = (evento: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = evento.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) setNaturales((actuales) => ({ ...actuales, [foto]: naturalWidth / naturalHeight }));
  };

  const colocar = (evento: MouseEvent<HTMLDivElement>) => {
    if (!anotando && !borrador) return;
    const rect = evento.currentTarget.getBoundingClientRect();
    // Con el teclado no hay coordenadas: se coloca en el centro y se puede mover después con un clic.
    const conPuntero = evento.clientX !== 0 || evento.clientY !== 0;
    const x = conPuntero ? Math.min(1, Math.max(0, (evento.clientX - rect.left) / rect.width)) : 0.5;
    const y = conPuntero ? Math.min(1, Math.max(0, (evento.clientY - rect.top) / rect.height)) : 0.5;
    setBorrador((actual) => (actual ? { ...actual, x, y } : { id: null, x, y, texto: "", tipo: "nota", interna: true }));
  };

  const guardar = (evento: FormEvent) => {
    evento.preventDefault();
    const texto = borrador?.texto.trim().slice(0, MAX_TEXTO_ANOTACION);
    if (!borrador || !texto || !onAnotar) return;
    const nota: Anotacion = { ...borrador, texto, id: borrador.id ?? nuevoId() };
    onAnotar(foto, borrador.id ? notas.map((n) => (n.id === borrador.id ? nota : n)) : [...notas, nota]);
    setActiva(nota.id);
    setVerNotas(true);
    cerrarNota();
  };

  const eliminar = () => {
    if (!borrador?.id || !onAnotar) return;
    onAnotar(foto, notas.filter((n) => n.id !== borrador.id));
    cerrarNota();
  };

  const pulsarNota = (nota: Anotacion) => {
    setActiva(nota.id);
    if (onAnotar) {
      setBorrador({ ...nota });
      setAnotando(false);
    }
  };

  const visibles = verNotas ? notas.filter((n) => n.id !== borrador?.id) : [];

  return (
    <div className="es-foto">
      <div className="es-escena locamad-no-print" ref={medir} style={ajustada ? ({ "--es-razon": razon } as CSSProperties) : undefined}>
        {conRelleno && <ImagenSegura alt="" aria-hidden="true" className="es-relleno" draggable={false} key={`relleno-${foto}`} src={foto} />}
        <div
          className="es-marco"
          data-anotando={anotando || Boolean(borrador)}
          style={marco ? { width: marco.ancho, height: marco.alto } : { width: "100%", height: "100%" }}
        >
          <ImagenSegura alt={pie || `${titulo}, ${t("fotografía")} ${indice + 1}`} className="es-imagen" draggable={false} key={foto} onLoad={alCargar} src={foto} />
          {visor && marco && <Visor alto={marco.alto} ancho={marco.ancho} centro={centro} formato={formato} segura={segura} tercios={tercios} />}
          {(anotando || borrador) && (
            <div aria-label={t("Pulsa sobre la foto para colocar la nota")} className="es-capa-anotar" onClick={colocar} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} role="button" tabIndex={0} />
          )}
          {visibles.map((nota) => (
            <button
              aria-label={`${t("Nota")} ${notas.indexOf(nota) + 1}: ${nota.texto}${nota.interna ? ` (${t("interna")})` : ""}`}
              className="es-pin"
              data-activa={activa === nota.id}
              data-borde={nota.x > 0.62 ? "derecha" : "izquierda"}
              data-interna={nota.interna}
              key={nota.id}
              onClick={() => pulsarNota(nota)}
              style={{ left: `${nota.x * 100}%`, top: `${nota.y * 100}%` }}
              type="button"
            >
              <i style={{ background: colorDe(nota.tipo) }}>{notas.indexOf(nota) + 1}</i>
              <span>
                {nota.interna && onAnotar && <Lock aria-hidden="true" size={10} />}
                {nota.texto}
              </span>
            </button>
          ))}
          {borrador && (
            <span aria-hidden="true" className="es-pin es-pin-borrador" style={{ left: `${borrador.x * 100}%`, top: `${borrador.y * 100}%` }}>
              <i style={{ background: colorDe(borrador.tipo) }}>+</i>
            </span>
          )}
          {!anotando && !borrador && (
            <button aria-label={t("Ampliar fotografía")} className="es-ampliar" onClick={() => onAmpliar(indice)} title={t("Ampliar fotografía")} type="button">
              <Expand aria-hidden="true" size={15} />
            </button>
          )}
        </div>
        {ajustada && total > 1 && (
          <span aria-hidden="true" className="es-contador">
            {indice + 1} / {total}
          </span>
        )}
        {total > 1 && (
          <>
            <button aria-label={t("Fotografía anterior")} className="es-flecha es-flecha-izquierda" onClick={() => ir(indice - 1)} type="button">
              <ChevronLeft aria-hidden="true" size={20} />
            </button>
            <button aria-label={t("Fotografía siguiente")} className="es-flecha es-flecha-derecha" onClick={() => ir(indice + 1)} type="button">
              <ChevronRight aria-hidden="true" size={20} />
            </button>
          </>
        )}
      </div>

      <div className="es-bajo locamad-no-print">
        <p className="es-pie-foto">
          <span>
            {indice + 1} / {total}
          </span>
          {pie}
        </p>

        <div aria-label={t("Herramientas de la fotografía")} className="es-barra" role="toolbar">
          <button aria-pressed={visor} onClick={() => setVisor((v) => !v)} type="button">
            {/* En el móvil la barra va en una sola fila: se ve el rótulo corto y el largo queda para los lectores de pantalla. */}
            <ScanLine aria-hidden="true" size={14} /> <span className="es-largo">{t("Visor de cámara")}</span>
            <span aria-hidden="true" className="es-corto">
              {t("Visor")}
            </span>
          </button>
          {(notas.length > 0 || onAnotar) && (
            // Sin notas no hay nada que enseñar u ocultar: el botón no se marca como activo hasta que haya alguna.
            <button aria-pressed={verNotas && notas.length > 0} onClick={() => setVerNotas((v) => !v)} type="button">
              {verNotas && notas.length > 0 ? <Eye aria-hidden="true" size={14} /> : <EyeOff aria-hidden="true" size={14} />} {t("Notas")} ({notas.length})
            </button>
          )}
          {onAnotar && (
            <button
              aria-pressed={anotando}
              disabled={lleno && !anotando}
              onClick={() => {
                setBorrador(null);
                setAnotando((v) => !v);
              }}
              title={lleno ? `${t("Máximo de notas por localización")}: ${MAX_ANOTACIONES}` : undefined}
              type="button"
            >
              <MapPinPlus aria-hidden="true" size={14} /> <span className="es-largo">{t("Añadir nota sobre la foto")}</span>
              <span aria-hidden="true" className="es-corto">
                {t("Añadir nota")}
              </span>
            </button>
          )}
          {acciones}
        </div>

        {visor && (
          <div aria-label={t("Ajustes del visor")} className="es-barra es-barra-visor" role="group">
            {FORMATOS.map((f) => (
              <button aria-pressed={formato === f.id} key={f.id} onClick={() => setFormato(f.id)} type="button">
                {f.etiqueta}
              </button>
            ))}
            <span aria-hidden="true" className="es-separador" />
            <button aria-pressed={tercios} onClick={() => setTercios((v) => !v)} type="button">
              {t("Tercios")}
            </button>
            <button aria-pressed={centro} onClick={() => setCentro((v) => !v)} type="button">
              {t("Centro óptico")}
            </button>
            <button aria-pressed={segura} onClick={() => setSegura((v) => !v)} type="button">
              {t("Zona segura")}
            </button>
          </div>
        )}

        {anotando && !borrador && <p className="es-aviso-anotar">{t("Pulsa sobre la foto para colocar la nota. Esc para salir.")}</p>}

        {borrador && (
          <form aria-label={t(borrador.id ? "Editar nota" : "Nueva nota")} className="es-formulario" onSubmit={guardar}>
            <input
              aria-label={t("Texto de la nota")}
              autoFocus
              maxLength={MAX_TEXTO_ANOTACION}
              onChange={(e) => setBorrador({ ...borrador, texto: e.target.value })}
              placeholder={t("Texto breve de la nota")}
              value={borrador.texto}
            />
            {!borrador.id && (
              <div className="es-ejemplos">
                {EJEMPLOS_ANOTACION.map((ejemplo) => (
                  <button key={ejemplo} onClick={() => setBorrador({ ...borrador, texto: t(ejemplo) })} type="button">
                    {t(ejemplo)}
                  </button>
                ))}
              </div>
            )}
            <div aria-label={t("Tipo de nota")} className="es-tipos" role="radiogroup">
              {TIPOS_ANOTACION.map((tipo) => (
                <button aria-checked={borrador.tipo === tipo.id} key={tipo.id} onClick={() => setBorrador({ ...borrador, tipo: tipo.id })} role="radio" type="button">
                  <i style={{ background: tipo.color }} /> {t(tipo.etiqueta)}
                </button>
              ))}
            </div>
            <label className="es-visibilidad">
              <input checked={!borrador.interna} onChange={(e) => setBorrador({ ...borrador, interna: !e.target.checked })} type="checkbox" />
              <span>
                {t("Visible en la vista de cliente")}
                <small>{t(borrador.interna ? "Ahora es interna: solo la ve el equipo de gestión." : "La verán dirección, arte e invitados.")}</small>
              </span>
            </label>
            <div className="es-formulario-acciones">
              <button className="es-boton-principal" disabled={!borrador.texto.trim()} type="submit">
                {t("Guardar nota")}
              </button>
              <button className="es-boton" onClick={cerrarNota} type="button">
                {t("Cancelar")}
              </button>
              {borrador.id && (
                <button className="es-boton es-boton-borrar" onClick={eliminar} type="button">
                  <Trash2 aria-hidden="true" size={13} /> {t("Eliminar")}
                </button>
              )}
              <small>{t("Un clic en la foto mueve el pin.")}</small>
            </div>
          </form>
        )}

        {total > 1 && (
          <ul aria-label={t("Miniaturas")} className="es-tira">
            {fotos.map((miniatura, i) => {
              const cuantas = anotacionesDe(anotaciones, miniatura).length;
              return (
                <li key={`${i}-${miniatura.slice(-40)}`}>
                  <button aria-current={i === indice} aria-label={`${t("Ver fotografía")} ${i + 1}`} onClick={() => ir(i)} type="button">
                    <ImagenSegura alt="" loading="eager" src={miniatura} />
                    {cuantas > 0 && <span>{cuantas}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Al imprimir la ficha salen todas las fotografías con su pie. */}
      <div className="locamad-print-gallery es-impresion">
        {fotos.map((impresa, i) => (
          <figure key={`${i}-${impresa.slice(-40)}`}>
            <ImagenSegura alt={pieDe(pies, impresa) || `${titulo} ${i + 1}`} loading="eager" src={impresa} />
            {pieDe(pies, impresa) && <figcaption>{pieDe(pies, impresa)}</figcaption>}
          </figure>
        ))}
      </div>
    </div>
  );
}
