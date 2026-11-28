"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Copy, Printer, TriangleAlert, X } from "lucide-react";
import { useToast } from "./ToastContext";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import {
  SEGURIDAD_POR_DEFECTO,
  construirAviso,
  construirMemoria,
  guardarConfigProductora,
  leerConfigProductora,
  textoAvisoVecinos,
  textoMemoria,
  type AvisoVecinos,
  type ConfigProductora,
  type DatosLocalizacionDoc,
  type ExtrasRodaje,
  type MemoriaTecnica,
} from "@/lib/documentos-rodaje";

export type PestanaGenerador = "aviso" | "memoria";

const campo = "h-9 w-full rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]";
const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#A0784A]";

// ---------------------------------------------------------------- Hojas (vista previa e impresión)
function HojaAviso({ aviso }: { aviso: AvisoVecinos }) {
  const filas: Array<[string, string]> = [
    ["Calle", aviso.direccion],
    ["Barrio / Distrito", aviso.barrio],
    ["Fechas", aviso.periodo],
    ["Horario previsto", aviso.horario],
  ];
  return (
    <div className="locamad-hoja-rodaje locamad-hoja-cartel mx-auto flex min-h-[297mm] w-[210mm] flex-col bg-white p-[16mm] text-black shadow-lg">
      <p className="text-center text-[11pt] font-bold uppercase tracking-[0.35em]">Aviso a vecinos y comercios</p>
      <h2 className="mt-4 text-center text-[44pt] font-black uppercase leading-[1.02]">Rodaje<br />en su calle</h2>
      <div className="mx-auto my-6 h-1 w-28 bg-black" />
      <p className="text-center text-[18pt] font-semibold leading-tight">«{aviso.produccion}»</p>
      <p className="mt-1 text-center text-[12pt]">
        {aviso.productora}
        {aviso.cif ? ` · CIF ${aviso.cif}` : ""}
      </p>

      <table className="mt-8 w-full border-collapse text-[14pt]">
        <tbody>
          {filas.map(([titulo, valor]) => (
            <tr className="border-y border-black" key={titulo}>
              <th className="w-[38%] py-3 pr-3 text-left align-top text-[11pt] font-bold uppercase tracking-wide">{titulo}</th>
              <td className="py-3 align-top font-semibold">{valor}</td>
            </tr>
          ))}
          {aviso.reserva && (
            <tr className="border-b border-black">
              <th className="py-3 pr-3 text-left align-top text-[11pt] font-bold uppercase tracking-wide">Estacionamiento</th>
              <td className="py-3 align-top font-semibold">{aviso.reserva}</td>
            </tr>
          )}
        </tbody>
      </table>

      <p className="mt-8 text-[13pt] leading-relaxed">
        Esta actividad cuenta con la <strong>tramitación correspondiente ante el Ayuntamiento de Madrid</strong>. Lamentamos sinceramente las molestias
        que pueda ocasionar y agradecemos de antemano su comprensión y colaboración.
      </p>

      <div className="mt-auto border-2 border-black p-5">
        <p className="text-[11pt] font-bold uppercase tracking-wide">Incidencias · Departamento de Localizaciones</p>
        <p className="mt-2 text-[14pt] font-semibold">{aviso.contacto.jefatura || "(responsable de localizaciones)"}</p>
        <p className="mt-1 text-[22pt] font-black leading-none">{aviso.contacto.telefono || "(teléfono de guardia 24 h)"}</p>
        <p className="mt-1 text-[10pt]">Teléfono de guardia 24 horas{aviso.contacto.email ? ` · ${aviso.contacto.email}` : ""}</p>
      </div>
    </div>
  );
}

function HojaMemoria({ memoria }: { memoria: MemoriaTecnica }) {
  return (
    <div className="locamad-hoja-rodaje mx-auto min-h-[297mm] w-[210mm] bg-white p-[16mm] text-[10.5pt] leading-snug text-black shadow-lg">
      <p className="text-[9pt] font-bold uppercase tracking-[0.2em]">{memoria.destinatario}</p>
      <h2 className="mt-2 border-b-2 border-black pb-2 text-[18pt] font-bold uppercase leading-tight">{memoria.titulo}</h2>
      {memoria.secciones.map((seccion) => (
        <section className="mt-5 break-inside-avoid" key={seccion.titulo}>
          <h3 className="text-[11pt] font-bold uppercase">{seccion.titulo}</h3>
          {seccion.filas && (
            <table className="mt-1.5 w-full border-collapse text-[10pt]">
              <tbody>
                {seccion.filas.map(([titulo, valor]) => (
                  <tr className="border-b border-black/40" key={titulo}>
                    <th className="w-[38%] py-1 pr-2 text-left align-top font-semibold">{titulo}</th>
                    <td className="py-1 align-top">{valor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {seccion.avisos?.map((aviso) => (
            <p className="mt-2 border-l-4 border-black bg-neutral-100 px-2 py-1.5 text-[10pt] font-semibold" key={aviso}>
              ⚠ {aviso}
            </p>
          ))}
          {seccion.parrafos?.map((parrafo, indice) => (
            <p className="mt-1.5 whitespace-pre-wrap text-[10pt]" key={indice}>
              {parrafo}
            </p>
          ))}
        </section>
      ))}
      <div className="mt-8 flex items-end justify-between gap-8 break-inside-avoid text-[10pt]">
        <p>En Madrid, a la fecha de la solicitud.</p>
        <div className="w-64 border-t border-black pt-1 text-center">Fdo.: {memoria.firma || "(responsable de localizaciones)"}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Generador
export default function GeneradorDocumentosRodaje({
  localizacion,
  pestanaInicial,
  onClose,
}: {
  localizacion: DatosLocalizacionDoc;
  pestanaInicial: PestanaGenerador;
  onClose: () => void;
}) {
  const { avisar } = useToast();
  const [pestana, setPestana] = useState<PestanaGenerador>(pestanaInicial);
  const [config, setConfig] = useState<ConfigProductora>(() => leerConfigProductora());
  const [extras, setExtras] = useState<ExtrasRodaje>(() => {
    const inicio = localizacion.fechaRodaje || "";
    let fin = inicio;
    if (inicio && localizacion.jornadas > 1) {
      const d = new Date(`${inicio}T12:00:00`);
      if (!Number.isNaN(d.getTime())) {
        d.setDate(d.getDate() + localizacion.jornadas - 1);
        fin = d.toISOString().slice(0, 10);
      }
    }
    return {
      fechaInicio: inicio,
      fechaFin: fin,
      horario: localizacion.horario || "08:00 – 20:00",
      secuencia: localizacion.notasScouting,
      seguridad: SEGURIDAD_POR_DEFECTO,
    };
  });

  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onClose]);

  const cambiarConfig = (cambios: Partial<ConfigProductora>) => {
    const nueva = { ...config, ...cambios };
    setConfig(nueva);
    guardarConfigProductora(nueva); // guardado automático
  };
  const cambiarExtras = (cambios: Partial<ExtrasRodaje>) => setExtras((actual) => ({ ...actual, ...cambios }));

  const normativa = useMemo(
    () => evaluarNormativaMadrid(localizacion.latitud, localizacion.longitud, localizacion.distrito, localizacion.direccion),
    [localizacion],
  );
  const aviso = useMemo(() => construirAviso(config, localizacion, extras), [config, localizacion, extras]);
  const memoria = useMemo(() => construirMemoria(config, localizacion, extras, normativa), [config, localizacion, extras, normativa]);
  const textoActual = pestana === "aviso" ? textoAvisoVecinos(aviso) : textoMemoria(memoria);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoActual);
      avisar("Texto copiado: pégalo en el formulario o correo.", "exito");
    } catch {
      avisar("No se pudo copiar. Revisa los permisos del portapapeles.", "error");
    }
  };

  const avisoNormativo = normativa.enZbedepCentro || normativa.enZbedepPlazaEliptica;
  const configIncompleta = !config.nombre.trim() && !config.jefatura.trim() && !config.telefono24h.trim();

  return (
    <>
      <div
        aria-label="Generador de documentación de rodaje"
        aria-modal="true"
        className="fixed inset-0 z-[3200] flex items-center justify-center bg-[#0E1015]/60 p-0 backdrop-blur-[2px] sm:p-4 print:hidden"
        onClick={onClose}
        role="dialog"
      >
        <div
          className="flex h-full max-h-[100dvh] w-full max-w-[1400px] flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:rounded-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#D6D3D1]/50 bg-white px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A0784A]">Documentación de rodaje</p>
              <h2 className="truncate text-lg font-semibold tracking-tight text-[#14362B]">{localizacion.nombre}</h2>
            </div>
            <div className="flex rounded-full border border-[#D6D3D1]/70 bg-[#F4F1EA] p-0.5" role="tablist">
              {([
                ["aviso", "A) Aviso a vecinos"],
                ["memoria", "B) Memoria técnica"],
              ] as const).map(([id, nombre]) => (
                <button
                  aria-selected={pestana === id}
                  className={`h-8 rounded-full px-4 text-xs font-semibold transition-all duration-200 ${
                    pestana === id ? "bg-[#14362B] text-white shadow-sm" : "text-[#6B6962] hover:text-[#14362B]"
                  }`}
                  key={id}
                  onClick={() => setPestana(id)}
                  role="tab"
                  type="button"
                >
                  {nombre}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA]"
                onClick={() => void copiar()}
                type="button"
              >
                <Copy size={14} /> Copiar texto
              </button>
              <button
                className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]"
                onClick={() => window.print()}
                type="button"
              >
                <Printer size={14} /> Imprimir / Guardar PDF
              </button>
              <button
                aria-label="Cerrar generador"
                className="grid size-9 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]"
                onClick={onClose}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)]">
            {/* Formulario */}
            <div className="min-h-0 space-y-4 overflow-y-auto border-b border-[#D6D3D1]/70 bg-white p-4 lg:border-b-0 lg:border-r">
              <details className="group rounded-xl border border-[#D6D3D1]/70" open={configIncompleta}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-3 text-sm font-semibold text-[#14362B] [&::-webkit-details-marker]:hidden">
                  Datos de Productora y Proyecto
                  <ChevronDown className="transition-transform group-open:rotate-180" size={15} />
                </summary>
                <div className="grid grid-cols-2 gap-3 border-t border-[#D6D3D1]/50 p-3.5">
                  <label className={`col-span-2 ${etiqueta}`}>
                    Nombre de la productora
                    <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => cambiarConfig({ nombre: e.target.value })} value={config.nombre} />
                  </label>
                  <label className={etiqueta}>
                    CIF
                    <input className={`mt-1 ${campo}`} maxLength={20} onChange={(e) => cambiarConfig({ cif: e.target.value })} value={config.cif} />
                  </label>
                  <label className={etiqueta}>
                    Teléfono guardia 24 h
                    <input className={`mt-1 ${campo}`} maxLength={40} onChange={(e) => cambiarConfig({ telefono24h: e.target.value })} type="tel" value={config.telefono24h} />
                  </label>
                  <label className={`col-span-2 ${etiqueta}`}>
                    Título del proyecto
                    <input
                      className={`mt-1 ${campo}`}
                      maxLength={160}
                      onChange={(e) => cambiarConfig({ titulo: e.target.value })}
                      placeholder={localizacion.proyectoActivo || "Proyecto activo"}
                      value={config.titulo}
                    />
                  </label>
                  <label className={`col-span-2 ${etiqueta}`}>
                    Jefe/a de Localizaciones
                    <input className={`mt-1 ${campo}`} maxLength={120} onChange={(e) => cambiarConfig({ jefatura: e.target.value })} value={config.jefatura} />
                  </label>
                  <label className={`col-span-2 ${etiqueta}`}>
                    Email de contacto
                    <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => cambiarConfig({ email: e.target.value })} type="email" value={config.email} />
                  </label>
                  <p className="col-span-2 text-[10px] text-[#8C8A82]">Se guarda automáticamente en este navegador y se reutiliza en todas las localizaciones.</p>
                </div>
              </details>

              <div className="grid grid-cols-2 gap-3">
                <label className={etiqueta}>
                  Primer día de rodaje
                  <input className={`mt-1 ${campo}`} onChange={(e) => cambiarExtras({ fechaInicio: e.target.value })} type="date" value={extras.fechaInicio} />
                </label>
                <label className={etiqueta}>
                  Último día
                  <input className={`mt-1 ${campo}`} min={extras.fechaInicio} onChange={(e) => cambiarExtras({ fechaFin: e.target.value })} type="date" value={extras.fechaFin} />
                </label>
                <label className={`col-span-2 ${etiqueta}`}>
                  Horario previsto
                  <input className={`mt-1 ${campo}`} maxLength={80} onChange={(e) => cambiarExtras({ horario: e.target.value })} placeholder="08:00 – 20:00" value={extras.horario} />
                </label>
              </div>

              {pestana === "memoria" && (
                <>
                  {(avisoNormativo || normativa.enInteriorM30) && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#E9C9B8] bg-[#FBF1EB] p-3 text-xs font-medium text-[#A24E32]" role="note">
                      <TriangleAlert className="mt-px shrink-0" size={15} />
                      <span>
                        {normativa.enZbedepCentro && "ZBEDEP Distrito Centro. "}
                        {normativa.enZbedepPlazaEliptica && "ZBEDEP Plaza Elíptica. "}
                        {avisoNormativo ? "Necesitas autorización de acceso de vehículos técnicos. " : ""}
                        {normativa.enInteriorM30 && "Zona SER: reserva de estacionamiento. "}
                        Detectado automáticamente desde el mapa y recogido en la memoria.
                      </span>
                    </div>
                  )}
                  <label className={etiqueta}>
                    Secuencia y operativa en vía pública
                    <textarea
                      className="mt-1 min-h-28 w-full resize-y rounded-md border border-[#D6D3D1]/70 bg-white p-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]"
                      onChange={(e) => cambiarExtras({ secuencia: e.target.value })}
                      placeholder="Describe la secuencia, equipos y operativa. Se rellena con las Notas de Scouting."
                      value={extras.secuencia}
                    />
                  </label>
                  <label className={etiqueta}>
                    Medidas de seguridad vial y paso peatonal
                    <textarea
                      className="mt-1 min-h-36 w-full resize-y rounded-md border border-[#D6D3D1]/70 bg-white p-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]"
                      onChange={(e) => cambiarExtras({ seguridad: e.target.value })}
                      value={extras.seguridad}
                    />
                  </label>
                </>
              )}
            </div>

            {/* Vista previa A4 */}
            <div className="min-h-0 overflow-auto bg-[#E7E5E0] p-4 sm:p-6">
              <div className="mx-auto w-max [zoom:0.5] sm:[zoom:0.7] xl:[zoom:0.85] 2xl:[zoom:1]">
                {pestana === "aviso" ? <HojaAviso aviso={aviso} /> : <HojaMemoria memoria={memoria} />}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Copia para imprimir: el CSS de impresión oculta el resto de la interfaz y deja solo este bloque */}
      {typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="locamad-doc-print locamad-doc-print-rodaje">
            {pestana === "aviso" ? <HojaAviso aviso={aviso} /> : <HojaMemoria memoria={memoria} />}
          </div>,
          document.body,
        )}
    </>
  );
}
