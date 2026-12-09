"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ClipboardList, Copy, Download, LoaderCircle, Plus, Printer, ShieldAlert, Trash2, X } from "lucide-react";
import { useToast } from "./ToastContext";
import { leerConfigProductora } from "@/lib/documentos-rodaje";
import type { Jornada, LocalizacionJornada, ParadaCalculada } from "@/lib/jornada";
import { MAX_CONTACTOS_ORDEN, MAX_NOTAS_ORDEN, MAX_TEXTO_ORDEN, ORDEN_VACIA, nuevoContactoOrden, type ContactoOrden, type OrdenJornada } from "@/lib/orden-jornada";
import { TELEFONO_EMERGENCIAS, construirOrdenRodaje, documentoOrdenRodaje, posicionDeJornada, textoOrdenRodaje, type OrdenRodaje } from "@/lib/orden-rodaje";

const etiquetaMono = "font-mono text-[11px] uppercase tracking-wider text-stone-500";
const campo = "h-9 w-full rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] disabled:opacity-60";
const botonPildora = "flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA] disabled:cursor-not-allowed disabled:opacity-50";

// ---------------------------------------------------------------- Hoja (vista previa, impresión y PDF comparten contenido)
function Enlace({ href, children }: { href: string | null; children: ReactNode }) {
  return href ? (
    <a href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  ) : (
    <>{children}</>
  );
}

/** Documento editorial de la Orden de Rodaje: papel crema, verde bosque y tipografía serif. */
export function HojaOrden({ orden }: { orden: OrdenRodaje }) {
  const seg = orden.seguridad;
  const hospital = [seg.hospital.nombre, seg.hospital.direccion, seg.hospital.telefono].filter(Boolean).join(" · ");
  return (
    <div className="orden-hoja" data-orden-hoja="">
      <header className="orden-cabecera">
        <p className="orden-marca">LocaMAD · Orden de rodaje / Call sheet</p>
        <h1>{orden.titulo}</h1>
        <p className="orden-fecha">{orden.fechaLarga}</p>
        <dl className="orden-datos">
          <div>
            <dt>Proyecto</dt>
            <dd>{orden.proyecto || "—"}</dd>
          </div>
          <div>
            <dt>Productora</dt>
            <dd>{orden.productora || "—"}</dd>
          </div>
          <div>
            <dt>Día de rodaje</dt>
            <dd data-orden-dia="">{orden.dia.texto}</dd>
          </div>
          <div className="orden-convocatoria">
            <dt>Convocatoria general</dt>
            <dd data-orden-convocatoria="">{orden.convocatoriaGeneral ?? "Por confirmar"}</dd>
          </div>
        </dl>
      </header>

      {orden.luz && (
        <section className="orden-bloque" data-orden-luz="">
          <h2>Ventana solar · {orden.luz.referencia}</h2>
          <dl className="orden-luz">
            <div>
              <dt>Amanecer</dt>
              <dd>{orden.luz.amanecer}</dd>
            </div>
            <div>
              <dt>Hora dorada (mañana)</dt>
              <dd>{orden.luz.doradaManana}</dd>
            </div>
            <div>
              <dt>Mediodía solar</dt>
              <dd>{orden.luz.mediodiaSolar}</dd>
            </div>
            <div>
              <dt>Hora dorada (tarde)</dt>
              <dd>{orden.luz.doradaTarde}</dd>
            </div>
            <div>
              <dt>Ocaso</dt>
              <dd>{orden.luz.ocaso}</dd>
            </div>
            <div>
              <dt>Hora azul (tarde)</dt>
              <dd>{orden.luz.azulTarde}</dd>
            </div>
          </dl>
        </section>
      )}

      <section className="orden-bloque">
        <h2>Sets del día · orden cronológico</h2>
        {orden.sets.length === 0 && <p className="orden-suave">Sin sets en esta jornada.</p>}
        {orden.sets.map((s) => (
          <article className="orden-set" data-orden-set="" key={`${s.numero}-${s.nombre}`}>
            <div className="orden-hora">
              <strong>{s.llegada}</strong>
              <span>hasta {s.fin}</span>
              <span>{s.duracionMin} min</span>
            </div>
            <div>
              <h3>
                <em>{String(s.numero).padStart(2, "0")}</em> {s.nombre}
              </h3>
              {s.direccion && <p>{s.direccion}</p>}
              {s.gps && (
                <p className="orden-suave">
                  GPS <Enlace href={s.enlaceMapa}>{s.gps} ↗</Enlace>
                </p>
              )}
              {s.convocatoria && (
                <p>
                  <b>Convocatoria en el set:</b> {s.convocatoria}
                </p>
              )}
              {s.secuencias && (
                <p data-orden-secuencias="">
                  <b>Secuencias:</b> {s.secuencias.frase}
                  {s.secuencias.lineas.length > 0 && ` — ${s.secuencias.lineas.join(" · ")}`}
                </p>
              )}
              {s.croquis && (
                <p data-orden-croquis="">
                  <b>Croquis logístico:</b> {s.croquis.frase}
                  {s.croquis.lineas.length > 0 && ` — ${s.croquis.lineas.join(" · ")}`}
                </p>
              )}
              {s.cover && (
                <p data-orden-cover="">
                  <b>Plan B / Cover Set:</b> {s.cover.frase}
                  {s.cover.lineas.length > 0 && ` — ${s.cover.lineas.join(" · ")}`}
                </p>
              )}
              {s.logistica.map((linea) => (
                <p key={linea}>{linea}</p>
              ))}
              {s.tecnica && <p className="orden-suave">{s.tecnica}</p>}
              {s.contacto && (
                <p>
                  <b>Contacto en el espacio:</b> {s.contacto}
                </p>
              )}
              {s.avisos.map((aviso) => (
                <p className="orden-aviso" key={aviso}>
                  {aviso}
                </p>
              ))}
              {s.nota && <p className="orden-nota">{s.nota}</p>}
            </div>
          </article>
        ))}
      </section>

      <section className="orden-bloque" data-orden-seguridad="">
        <h2>Seguridad y logística crítica</h2>
        <dl className="orden-seguridad">
          <div>
            <dt>Punto de encuentro</dt>
            <dd>{seg.puntoEncuentro || "Por confirmar"}</dd>
          </div>
          {seg.base && (
            <div>
              <dt>Base principal</dt>
              <dd>
                <Enlace href={seg.base.enlaceMapa}>{seg.base.nombre}</Enlace>
                {seg.base.direccion ? ` · ${seg.base.direccion}` : ""}
              </dd>
            </div>
          )}
          <div>
            <dt>Urgencias de referencia</dt>
            <dd data-orden-hospital="">
              {hospital || "Por confirmar"}
              {seg.hospital.enlaceMapa && (
                <>
                  {" "}
                  <Enlace href={seg.hospital.enlaceMapa}>{hospital ? "Ver en el mapa ↗" : "Buscar hospitales cercanos ↗"}</Enlace>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>Emergencias</dt>
            <dd>{TELEFONO_EMERGENCIAS}</dd>
          </div>
        </dl>
        {seg.restricciones.map((r) => (
          <p className="orden-aviso" key={r}>
            {r}
          </p>
        ))}
        {seg.contactos.length > 0 && (
          <>
            <h3 className="orden-subtitulo">Contactos clave</h3>
            <ul className="orden-contactos" data-orden-contactos="">
              {seg.contactos.map((c) => (
                <li key={c.id}>
                  <strong>{c.nombre || c.rol}</strong>
                  {c.nombre && c.rol ? <span> · {c.rol}</span> : null}
                  {c.telefono ? <span> · {c.telefono}</span> : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {orden.notas && (
        <section className="orden-bloque">
          <h2>Notas</h2>
          <p className="orden-notas-texto">{orden.notas}</p>
        </section>
      )}

      <p className="orden-pie">Documento interno de producción: no compartir fuera del equipo. Zonas y traslados estimados a partir de datos aproximados; confirmar con la información oficial.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Formulario
function Formulario({ orden, config, posicion, editable, onCambiar }: { orden: OrdenJornada; config: { productora: string }; posicion: { numero: number; total: number }; editable: boolean; onCambiar: (cambios: Partial<OrdenJornada>) => void }) {
  const cambiarContacto = (id: string, cambios: Partial<ContactoOrden>) => onCambiar({ contactos: orden.contactos.map((c) => (c.id === id ? { ...c, ...cambios } : c)) });
  const numero = (valor: string) => {
    const n = Math.round(Number(valor));
    return valor && Number.isFinite(n) && n >= 1 ? n : null;
  };
  return (
    <div className="space-y-3" data-orden-formulario="">
      {!editable && <p className="text-[11px] text-[#5D645B]">Solo lectura: tu rol no permite editar la jornada.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={`${etiquetaMono} flex flex-col gap-1 sm:col-span-2`}>
          Productora
          <input className={campo} disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => onCambiar({ productora: e.target.value })} placeholder={config.productora || "Nombre de la productora"} value={orden.productora} />
        </label>
        <label className={`${etiquetaMono} flex flex-col gap-1`}>
          Convocatoria general
          <input className={campo} disabled={!editable} onChange={(e) => onCambiar({ convocatoriaGeneral: e.target.value || null })} type="time" value={orden.convocatoriaGeneral ?? ""} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={`${etiquetaMono} flex flex-col gap-1`}>
            Día de rodaje
            <input className={campo} disabled={!editable} min={1} onChange={(e) => onCambiar({ numeroDia: numero(e.target.value) })} placeholder={String(posicion.numero)} type="number" value={orden.numeroDia ?? ""} />
          </label>
          <label className={`${etiquetaMono} flex flex-col gap-1`}>
            De un total de
            <input className={campo} disabled={!editable} min={1} onChange={(e) => onCambiar({ totalDias: numero(e.target.value) })} placeholder={String(posicion.total)} type="number" value={orden.totalDias ?? ""} />
          </label>
        </div>
        <label className={`${etiquetaMono} flex flex-col gap-1 sm:col-span-2`}>
          Punto de encuentro / base principal
          <input className={campo} disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => onCambiar({ puntoEncuentro: e.target.value })} placeholder="Dónde se reúne el equipo y se monta la base" value={orden.puntoEncuentro} />
        </label>
      </div>

      <fieldset className="rounded-md border border-[#D6D3D1]/70 bg-white p-3">
        <legend className="px-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9a4338]">Hospital / urgencias de referencia</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`${etiquetaMono} flex flex-col gap-1 sm:col-span-2`}>
            Hospital o centro de urgencias más cercano
            <input className={campo} data-orden-hospital-campo="" disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => onCambiar({ hospital: e.target.value })} placeholder="Nombre del hospital" value={orden.hospital} />
          </label>
          <label className={`${etiquetaMono} flex flex-col gap-1`}>
            Dirección
            <input className={campo} disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => onCambiar({ hospitalDireccion: e.target.value })} value={orden.hospitalDireccion} />
          </label>
          <label className={`${etiquetaMono} flex flex-col gap-1`}>
            Teléfono
            <input className={campo} disabled={!editable} maxLength={40} onChange={(e) => onCambiar({ hospitalTelefono: e.target.value })} type="tel" value={orden.hospitalTelefono} />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-[#5D645B]">Si lo dejas vacío, la hoja incluye un enlace para buscar hospitales con urgencias cerca del primer set. Emergencias: {TELEFONO_EMERGENCIAS}.</p>
      </fieldset>

      <fieldset className="rounded-md border border-[#D6D3D1]/70 bg-white p-3">
        <legend className="px-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-stone-500">Contactos clave del equipo</legend>
        <ul className="space-y-2">
          {orden.contactos.map((c, i) => (
            <li className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1.2fr_1fr_0.9fr_auto]" key={c.id}>
              <input aria-label={`Nombre del contacto ${i + 1}`} className={campo} disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => cambiarContacto(c.id, { nombre: e.target.value })} placeholder="Nombre" value={c.nombre} />
              <input aria-label={`Cargo del contacto ${i + 1}`} className={campo} disabled={!editable} maxLength={MAX_TEXTO_ORDEN} onChange={(e) => cambiarContacto(c.id, { rol: e.target.value })} placeholder="Cargo o departamento" value={c.rol} />
              <input aria-label={`Teléfono del contacto ${i + 1}`} className={`${campo} col-span-2 sm:col-span-1`} disabled={!editable} maxLength={40} onChange={(e) => cambiarContacto(c.id, { telefono: e.target.value })} placeholder="Teléfono" type="tel" value={c.telefono} />
              {editable && (
                <button aria-label={`Quitar el contacto ${i + 1}`} className="grid size-9 place-items-center rounded-md border border-[#D6D3D1]/70 bg-white text-[#596158] hover:bg-[#F4F1EA]" onClick={() => onCambiar({ contactos: orden.contactos.filter((x) => x.id !== c.id) })} type="button">
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {orden.contactos.length === 0 && <p className="text-[11px] text-[#5D645B]">Añade jefatura de producción, 1.er ayudante, localizaciones… El responsable de localizaciones de la configuración de documentos se incluye solo.</p>}
        {editable && (
          <button className={`${botonPildora} mt-2`} data-orden-anadir-contacto="" disabled={orden.contactos.length >= MAX_CONTACTOS_ORDEN} onClick={() => onCambiar({ contactos: [...orden.contactos, nuevoContactoOrden()] })} type="button">
            <Plus size={13} /> Añadir contacto
          </button>
        )}
      </fieldset>

      <label className={`${etiquetaMono} flex flex-col gap-1`}>
        Notas para el equipo
        <textarea className="min-h-20 rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 py-2 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#14362B] disabled:opacity-60" disabled={!editable} maxLength={MAX_NOTAS_ORDEN} onChange={(e) => onCambiar({ notas: e.target.value })} placeholder="Comida, vestuario, indicaciones de última hora…" value={orden.notas} />
      </label>
    </div>
  );
}

// ---------------------------------------------------------------- Botón y diálogo
/**
 * «Generar Orden de Rodaje / Call Sheet»: abre una vista previa editable de la jornada con toda su operativa y permite
 * copiarla, imprimirla o descargarla en PDF. SOLO equipo interno: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function OrdenRodajeJornada({
  proyecto,
  jornada,
  jornadas,
  paradas,
  base,
  editable,
  deshabilitado = false,
  onCambiar,
}: {
  proyecto: string;
  jornada: Jornada;
  /** Todas las jornadas del proyecto: dan el número de día de rodaje. */
  jornadas: readonly Pick<Jornada, "id" | "fecha">[];
  paradas: readonly ParadaCalculada[];
  base: LocalizacionJornada | null;
  editable: boolean;
  deshabilitado?: boolean;
  onCambiar: (orden: OrdenJornada) => void;
}) {
  const { avisar } = useToast();
  const [abierto, setAbierto] = useState(false);
  const [vistaMovil, setVistaMovil] = useState<"datos" | "hoja">("datos");
  const [generandoPdf, setGenerandoPdf] = useState(false);
  // La configuración de documentos vive en el navegador: solo se lee con el diálogo abierto.
  const config = useMemo(() => (abierto ? leerConfigProductora() : null), [abierto]);

  const orden = useMemo<OrdenJornada>(() => ({ ...ORDEN_VACIA, ...(jornada.orden ?? {}) }), [jornada.orden]);
  const posicion = useMemo(() => posicionDeJornada(jornadas, jornada.id), [jornadas, jornada.id]);
  const resultado = useMemo(
    () =>
      abierto
        ? construirOrdenRodaje({ proyecto, jornada, paradas, base, posicion, config: { productora: config?.nombre, responsable: config?.jefatura, telefono: config?.telefono24h } })
        : null,
    [abierto, proyecto, jornada, paradas, base, posicion, config],
  );

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [abierto]);

  const cambiar = (cambios: Partial<OrdenJornada>) => onCambiar({ ...orden, ...cambios });

  const copiar = async () => {
    if (!resultado) return;
    try {
      await navigator.clipboard.writeText(textoOrdenRodaje(resultado));
      avisar("Orden de rodaje copiada: pégala en WhatsApp o en el correo al equipo.", "exito");
    } catch {
      avisar("No se pudo copiar. Revisa los permisos del portapapeles.", "error");
    }
  };

  const descargarPdf = async () => {
    if (!resultado) return;
    setGenerandoPdf(true);
    try {
      const { generarDocumentoPdf } = await import("./documentoPdf");
      const blob = await generarDocumentoPdf(documentoOrdenRodaje(resultado), `LocaMAD · ${proyecto}`);
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `orden-de-rodaje-${jornada.fecha}.pdf`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      avisar("PDF de la orden de rodaje descargado.", "exito");
    } catch {
      avisar("No se pudo generar el PDF. Prueba con Imprimir / Guardar PDF.", "error");
    } finally {
      setGenerandoPdf(false);
    }
  };

  return (
    <>
      <button className={botonPildora} data-generar-orden-rodaje="" disabled={deshabilitado} onClick={() => setAbierto(true)} title="Call sheet del día: sets, secuencias, croquis, luz, seguridad y contactos" type="button">
        <ClipboardList aria-hidden="true" size={13} /> Generar Orden de Rodaje / Call Sheet
      </button>

      {abierto && resultado && (
        <>
          <div aria-label="Orden de rodaje" aria-modal="true" className="fixed inset-0 z-[3200] flex items-center justify-center bg-[#0E1A15]/55 p-0 backdrop-blur-[2px] sm:p-4 print:hidden" data-orden-dialogo="" onClick={() => setAbierto(false)} role="dialog">
            <div className="flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
                    <ShieldAlert aria-hidden="true" size={12} /> Solo equipo interno
                  </p>
                  <h2 className="truncate text-base font-semibold tracking-tight text-[#14362B]">Orden de rodaje · {resultado.titulo}</h2>
                </div>
                <button aria-label="Cerrar" className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={() => setAbierto(false)} type="button">
                  <X size={18} />
                </button>
              </header>

              <div className="flex shrink-0 gap-1 border-b border-[#D6D3D1]/50 bg-white px-4 py-2 lg:hidden" role="tablist">
                {(["datos", "hoja"] as const).map((vista) => (
                  <button aria-selected={vistaMovil === vista} className={`h-8 rounded-full px-3.5 text-xs font-semibold ${vistaMovil === vista ? "bg-[#14362B] text-white" : "border border-[#14362B]/20 bg-white text-[#14362B]"}`} key={vista} onClick={() => setVistaMovil(vista)} role="tab" type="button">
                    {vista === "datos" ? "Datos" : "Vista previa"}
                  </button>
                ))}
              </div>

              <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
                <div className={`${vistaMovil === "datos" ? "block" : "hidden"} min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 lg:block lg:border-r lg:border-[#D6D3D1]/50`}>
                  <Formulario config={{ productora: config?.nombre ?? "" }} editable={editable} onCambiar={cambiar} orden={orden} posicion={posicion} />
                </div>
                <div className={`${vistaMovil === "hoja" ? "block" : "hidden"} min-h-0 overflow-auto overscroll-contain bg-[#E7E5E0] p-3 sm:p-5 lg:block`}>
                  <div className="orden-vista mx-auto w-full max-w-[210mm]">
                    <HojaOrden orden={resultado} />
                  </div>
                </div>
              </div>

              <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#D6D3D1]/50 bg-white px-4 py-3 sm:px-5">
                <button className={botonPildora} data-orden-copiar="" onClick={() => void copiar()} type="button">
                  <Copy aria-hidden="true" size={13} /> Copiar texto
                </button>
                <button className={botonPildora} data-orden-pdf="" disabled={generandoPdf} onClick={() => void descargarPdf()} type="button">
                  {generandoPdf ? <LoaderCircle aria-hidden="true" className="animate-spin" size={13} /> : <Download aria-hidden="true" size={13} />} Descargar PDF
                </button>
                <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]" data-orden-imprimir="" onClick={() => window.print()} type="button">
                  <Printer aria-hidden="true" size={13} /> Imprimir / PDF
                </button>
              </footer>
            </div>
          </div>

          {/* Copia para imprimir: el CSS de impresión oculta el resto de la interfaz y deja solo esta hoja. Solo existe con el diálogo abierto. */}
          {typeof document !== "undefined" &&
            createPortal(
              <div aria-hidden="true" className="locamad-doc-print locamad-doc-print-orden" data-orden-impresa="">
                <HojaOrden orden={resultado} />
              </div>,
              document.body,
            )}
        </>
      )}
    </>
  );
}
