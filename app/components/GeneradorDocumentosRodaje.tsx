"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Copy, Download, Printer, RotateCcw, TriangleAlert, X } from "lucide-react";
import { useToast } from "./ToastContext";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import {
  SEGURIDAD_POR_TIPO,
  TIPOS_ACTUACION,
  aplicarEdiciones,
  claveAviso,
  claveFila,
  claveParrafo,
  construirAviso,
  construirMemoria,
  esSeguridadPorDefecto,
  guardarConfigProductora,
  htmlDocumento,
  leerConfigProductora,
  textoAvisoVecinos,
  textoMemoria,
  type AvisoVecinos,
  type ConfigProductora,
  type DatosLocalizacionDoc,
  type DocumentoRodaje,
  type EdicionesDocumento,
  type ExtrasRodaje,
  type TipoActuacion,
} from "@/lib/documentos-rodaje";
import { construirRelease, extrasReleaseIniciales, type DatosRelease, type ExtrasRelease, type UnidadTarifaRelease } from "@/lib/location-release";

export type PestanaGenerador = "aviso" | "memoria" | "contrato";

const campo = "h-9 w-full rounded-md border border-[#D6D3D1]/70 bg-white px-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]";
const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#7D5A30]";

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

/** Texto de la vista previa que se puede corregir a mano (solo en pantalla; la copia de impresión no es editable). */
function Editable({ valor, onCommit, activo, bloque = false }: { valor: string; onCommit?: (nuevo: string) => void; activo: boolean; bloque?: boolean }) {
  if (!activo || !onCommit) return <>{valor}</>;
  return (
    <span
      className={`locamad-editable cursor-text whitespace-pre-wrap rounded-sm outline-none hover:bg-[#14362B]/5 focus:bg-[#14362B]/10 focus:ring-1 focus:ring-[#14362B]/40 ${bloque ? "block" : ""}`}
      contentEditable="plaintext-only"
      key={valor}
      onBlur={(evento) => {
        const nuevo = evento.currentTarget.innerText.replace(/\n+$/, "");
        if (nuevo !== valor) onCommit(nuevo);
      }}
      spellCheck
      suppressContentEditableWarning
    >
      {valor}
    </span>
  );
}

function HojaDocumento({ documento, onEditar }: { documento: DocumentoRodaje; onEditar?: (clave: string, valor: string) => void }) {
  const activo = Boolean(onEditar);
  const editar = (clave: string) => (onEditar ? (valor: string) => onEditar(clave, valor) : undefined);
  return (
    <div className="locamad-hoja-rodaje mx-auto min-h-[297mm] w-[210mm] bg-white p-[16mm] text-[10.5pt] leading-snug text-black shadow-lg">
      <p className="text-[9pt] font-bold uppercase tracking-[0.2em]">
        <Editable activo={activo} onCommit={editar("destinatario")} valor={documento.destinatario} />
      </p>
      <h2 className="mt-2 border-b-2 border-black pb-2 text-[18pt] font-bold uppercase leading-tight">
        <Editable activo={activo} onCommit={editar("titulo")} valor={documento.titulo} />
      </h2>
      {documento.secciones.map((seccion, i) => (
        <section className="mt-5 break-inside-avoid" key={seccion.titulo}>
          <h3 className="text-[11pt] font-bold uppercase">{seccion.titulo}</h3>
          {seccion.filas && (
            <table className="mt-1.5 w-full border-collapse text-[10pt]">
              <tbody>
                {seccion.filas.map(([titulo, valor], j) => (
                  <tr className="border-b border-black/40" key={titulo}>
                    <th className="w-[38%] py-1 pr-2 text-left align-top font-semibold">{titulo}</th>
                    <td className="py-1 align-top">
                      <Editable activo={activo} onCommit={editar(claveFila(i, j))} valor={valor} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {seccion.avisos?.map((aviso, j) => (
            <p className="mt-2 border-l-4 border-black bg-neutral-100 px-2 py-1.5 text-[10pt] font-semibold" key={aviso}>
              ⚠ <Editable activo={activo} onCommit={editar(claveAviso(i, j))} valor={aviso} />
            </p>
          ))}
          {seccion.parrafos?.map((parrafo, j) => (
            <p className="mt-1.5 whitespace-pre-wrap text-[10pt]" key={j}>
              <Editable activo={activo} bloque onCommit={editar(claveParrafo(i, j))} valor={parrafo} />
            </p>
          ))}
        </section>
      ))}
      <div className="mt-8 break-inside-avoid text-[10pt]">
        <p>{documento.lugar ?? "En Madrid, a la fecha de la solicitud."}</p>
        {documento.firmas?.length ? (
          <div className="mt-12 flex items-end justify-between gap-8">
            {documento.firmas.map((firma) => (
              <div className="flex-1 border-t border-black pt-1 text-center" key={firma}>
                {firma}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 flex justify-end">
            <div className="w-64 border-t border-black pt-1 text-center">Fdo.: {documento.firma || "(responsable de localizaciones)"}</div>
          </div>
        )}
        {documento.pie && <p className="mt-6 text-[8.5pt] italic text-neutral-600">{documento.pie}</p>}
      </div>
    </div>
  );
}

const nombreArchivo = (prefijo: string, nombre: string) =>
  `${prefijo}-${nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "localizacion"}.pdf`;

// ---------------------------------------------------------------- Formulario del contrato
function FormularioContrato({ extras, onCambio }: { extras: ExtrasRelease; onCambio: (cambios: Partial<ExtrasRelease>) => void }) {
  const area = "mt-1 w-full resize-y rounded-md border border-[#D6D3D1]/70 bg-white p-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]";
  return (
    <div className="space-y-3" data-formulario-contrato="">
      <p className={etiqueta}>Propiedad (cedente)</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={`col-span-2 ${etiqueta}`}>
          Propietario o razón social
          <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => onCambio({ propietarioNombre: e.target.value })} value={extras.propietarioNombre} />
        </label>
        <label className={etiqueta}>
          DNI / CIF
          <input className={`mt-1 ${campo}`} maxLength={20} onChange={(e) => onCambio({ propietarioDni: e.target.value })} value={extras.propietarioDni} />
        </label>
        <label className={etiqueta}>
          Contacto
          <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => onCambio({ propietarioContacto: e.target.value })} value={extras.propietarioContacto} />
        </label>
        <label className={`col-span-2 ${etiqueta}`}>
          Domicilio a efectos de notificaciones
          <input className={`mt-1 ${campo}`} maxLength={200} onChange={(e) => onCambio({ propietarioDomicilio: e.target.value })} value={extras.propietarioDomicilio} />
        </label>
      </div>

      <p className={etiqueta}>Fechas y horario</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>
          Primer día
          <input className={`mt-1 ${campo}`} onChange={(e) => onCambio({ fechaInicio: e.target.value })} type="date" value={extras.fechaInicio} />
        </label>
        <label className={etiqueta}>
          Último día
          <input className={`mt-1 ${campo}`} min={extras.fechaInicio} onChange={(e) => onCambio({ fechaFin: e.target.value })} type="date" value={extras.fechaFin} />
        </label>
        <label className={`col-span-2 ${etiqueta}`}>
          Horario de uso
          <input className={`mt-1 ${campo}`} maxLength={80} onChange={(e) => onCambio({ horario: e.target.value })} placeholder="08:00 – 20:00" value={extras.horario} />
        </label>
      </div>

      <p className={etiqueta}>Economía</p>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>
          Tarifa pactada
          <input className={`mt-1 ${campo}`} maxLength={40} onChange={(e) => onCambio({ tarifa: e.target.value })} placeholder="1200" value={extras.tarifa} />
        </label>
        <label className={etiqueta}>
          Unidad
          <select className={`mt-1 ${campo}`} onChange={(e) => onCambio({ tarifaUnidad: e.target.value as UnidadTarifaRelease })} value={extras.tarifaUnidad}>
            <option value="">Por jornada</option>
            <option value="jornada">Por jornada de rodaje</option>
            <option value="hora">Por hora</option>
            <option value="bloque">Por bloque horario</option>
          </select>
        </label>
        <label className={etiqueta}>
          Montaje / desmontaje
          <input className={`mt-1 ${campo}`} maxLength={40} onChange={(e) => onCambio({ tarifaMontaje: e.target.value })} value={extras.tarifaMontaje} />
        </label>
        <label className={etiqueta}>
          Fianza
          <input className={`mt-1 ${campo}`} maxLength={40} onChange={(e) => onCambio({ fianza: e.target.value })} placeholder="Sin fianza" value={extras.fianza} />
        </label>
        <label className={`col-span-2 ${etiqueta}`}>
          Forma de pago
          <input className={`mt-1 ${campo}`} maxLength={200} onChange={(e) => onCambio({ formaPago: e.target.value })} value={extras.formaPago} />
        </label>
        <label className={etiqueta}>
          Devolución de la fianza
          <input className={`mt-1 ${campo}`} maxLength={60} onChange={(e) => onCambio({ plazoDevolucionFianza: e.target.value })} value={extras.plazoDevolucionFianza} />
        </label>
        <label className={etiqueta}>
          Cancelación sin coste
          <input className={`mt-1 ${campo}`} maxLength={60} onChange={(e) => onCambio({ plazoCancelacion: e.target.value })} value={extras.plazoCancelacion} />
        </label>
      </div>

      <label className={etiqueta}>
        Seguro de Responsabilidad Civil (compañía y póliza)
        <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => onCambio({ polizaRC: e.target.value })} placeholder="Aseguradora · nº de póliza · capital" value={extras.polizaRC} />
      </label>
      <label className={etiqueta}>
        Condiciones particulares de acceso y uso
        <textarea className={`${area} min-h-24`} onChange={(e) => onCambio({ condiciones: e.target.value })} placeholder="Zonas excluidas, horarios de ruido, accesos, llaves…" value={extras.condiciones} />
      </label>
    </div>
  );
}

// ---------------------------------------------------------------- Generador
export default function GeneradorDocumentosRodaje({
  localizacion,
  release,
  pestanaInicial,
  onClose,
}: {
  localizacion: DatosLocalizacionDoc;
  /** Datos del borrador de Location Release; sin ellos no hay pestaña de contrato. */
  release?: DatosRelease;
  pestanaInicial: PestanaGenerador;
  onClose: () => void;
}) {
  const { avisar } = useToast();
  const [pestana, setPestana] = useState<PestanaGenerador>(pestanaInicial === "contrato" && !release ? "memoria" : pestanaInicial);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [edicionesMemoria, setEdicionesMemoria] = useState<EdicionesDocumento>({});
  const [edicionesContrato, setEdicionesContrato] = useState<EdicionesDocumento>({});
  const [extrasRelease, setExtrasRelease] = useState<ExtrasRelease | null>(() => (release ? extrasReleaseIniciales(release) : null));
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
    const tipo: TipoActuacion = localizacion.reservaEstacionamiento ? "ocupacion" : "camara";
    return {
      fechaInicio: inicio,
      fechaFin: fin,
      horario: localizacion.horario || "08:00 – 20:00",
      secuencia: localizacion.notasScouting,
      seguridad: SEGURIDAD_POR_TIPO[tipo],
      tipo,
      metrosOcupacion: localizacion.metrosReserva > 0 ? String(Math.round(localizacion.metrosReserva * 10) / 10).replace(".", ",") : "",
      duracionCorte: "",
      polizaRC: "",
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
  const cambiarRelease = (cambios: Partial<ExtrasRelease>) => setExtrasRelease((actual) => (actual ? { ...actual, ...cambios } : actual));
  // Al cambiar de tipo de actuación se sustituyen las medidas de seguridad si seguían siendo las de por defecto,
  // y se descartan las ediciones a mano de la memoria (el texto cambia de estructura).
  const elegirTipo = (tipo: TipoActuacion) => {
    setExtras((actual) => ({ ...actual, tipo, seguridad: esSeguridadPorDefecto(actual.seguridad) ? SEGURIDAD_POR_TIPO[tipo] : actual.seguridad }));
    setEdicionesMemoria({});
  };

  const normativa = useMemo(
    () => evaluarNormativaMadrid(localizacion.latitud, localizacion.longitud, localizacion.distrito, localizacion.direccion),
    [localizacion],
  );
  const aviso = useMemo(() => construirAviso(config, localizacion, extras), [config, localizacion, extras]);
  const memoria = useMemo(
    () => aplicarEdiciones(construirMemoria(config, localizacion, extras, normativa), edicionesMemoria),
    [config, localizacion, extras, normativa, edicionesMemoria],
  );
  const contrato = useMemo(
    () => (release && extrasRelease ? aplicarEdiciones(construirRelease(config, release, extrasRelease), edicionesContrato) : null),
    [config, release, extrasRelease, edicionesContrato],
  );
  const documentoActual: DocumentoRodaje | null = pestana === "memoria" ? memoria : pestana === "contrato" ? contrato : null;
  const textoActual = documentoActual ? textoMemoria(documentoActual) : textoAvisoVecinos(aviso);
  const edicionesActuales = pestana === "memoria" ? edicionesMemoria : pestana === "contrato" ? edicionesContrato : {};
  const numeroEdiciones = Object.keys(edicionesActuales).length;
  const editarDocumento = (clave: string, valor: string) => (pestana === "contrato" ? setEdicionesContrato : setEdicionesMemoria)((actuales) => ({ ...actuales, [clave]: valor }));
  const restaurarTexto = () => (pestana === "contrato" ? setEdicionesContrato : setEdicionesMemoria)({});

  const copiar = async () => {
    try {
      // En memorias y contratos se copia también con formato (HTML) para pegar en Word, Gmail o Docs; si el navegador no lo admite, texto plano.
      if (documentoActual && typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([htmlDocumento(documentoActual)], { type: "text/html" }),
            "text/plain": new Blob([textoActual], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(textoActual);
      }
      avisar(documentoActual ? "Texto copiado con formato: pégalo en Word, Docs o un correo." : "Texto copiado: pégalo en el formulario o correo.", "exito");
    } catch {
      avisar("No se pudo copiar. Revisa los permisos del portapapeles.", "error");
    }
  };

  const descargarPdf = async () => {
    if (!documentoActual) return;
    setGenerandoPdf(true);
    try {
      const { generarDocumentoPdf } = await import("./documentoPdf");
      const blob = await generarDocumentoPdf(documentoActual, `LocaMAD · ${localizacion.nombre}`);
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombreArchivo(pestana === "contrato" ? "location-release" : "memoria-rodaje", localizacion.nombre);
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      avisar("PDF descargado.", "exito");
    } catch {
      avisar("No se pudo generar el PDF. Prueba con Imprimir / Guardar PDF.", "error");
    } finally {
      setGenerandoPdf(false);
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
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">Documentación de rodaje</p>
              <h2 className="truncate text-lg font-semibold tracking-tight text-[#14362B]">{localizacion.nombre}</h2>
            </div>
            <div className="flex rounded-full border border-[#D6D3D1]/70 bg-[#F4F1EA] p-0.5" role="tablist">
              {([
                ["aviso", "A) Aviso a vecinos"],
                ["memoria", "B) Memoria técnica / Solicitud"],
                ...(release ? ([["contrato", "C) Contrato / Location Release"]] as const) : []),
              ] as ReadonlyArray<readonly [PestanaGenerador, string]>).map(([id, nombre]) => (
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                className="flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA]"
                onClick={() => void copiar()}
                type="button"
              >
                <Copy size={14} /> {documentoActual ? "Copiar texto formateado" : "Copiar texto"}
              </button>
              {documentoActual && (
                <button
                  className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F] disabled:opacity-60"
                  disabled={generandoPdf}
                  onClick={() => void descargarPdf()}
                  type="button"
                >
                  <Download size={14} /> {generandoPdf ? "Generando PDF…" : "Descargar PDF"}
                </button>
              )}
              <button
                className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold ${
                  documentoActual ? "border border-[#14362B]/25 bg-white text-[#14362B] hover:bg-[#F4F1EA]" : "bg-[#14362B] text-white shadow-sm hover:bg-[#0E271F]"
                }`}
                onClick={() => window.print()}
                type="button"
              >
                <Printer size={14} /> {documentoActual ? "Imprimir" : "Imprimir / Guardar PDF"}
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
                  <p className="col-span-2 text-[10px] text-[#6B6962]">Se guarda automáticamente en este navegador y se reutiliza en todas las localizaciones.</p>
                </div>
              </details>

              {pestana === "contrato" && extrasRelease && (
                <FormularioContrato extras={extrasRelease} onCambio={cambiarRelease} />
              )}

              {pestana !== "contrato" && (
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
              )}

              {pestana === "memoria" && (
                <>
                  <fieldset className="space-y-1.5">
                    <legend className={etiqueta}>Tipo de actuación</legend>
                    {TIPOS_ACTUACION.map((tipo) => (
                      <label
                        className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          extras.tipo === tipo.id ? "border-[#14362B] bg-[#14362B]/5 text-[#14362B]" : "border-[#D6D3D1]/70 text-[#3d423b] hover:border-[#14362B]/50"
                        }`}
                        key={tipo.id}
                      >
                        <input checked={extras.tipo === tipo.id} className="mt-0.5 accent-[#14362B]" name="tipo-actuacion" onChange={() => elegirTipo(tipo.id)} type="radio" />
                        <span>{tipo.etiqueta}</span>
                      </label>
                    ))}
                  </fieldset>
                  {extras.tipo !== "camara" && (
                    <label className={etiqueta}>
                      Metros de ocupación estimados
                      <input className={`mt-1 ${campo}`} inputMode="decimal" maxLength={20} onChange={(e) => cambiarExtras({ metrosOcupacion: e.target.value })} placeholder="p. ej. 24" value={extras.metrosOcupacion ?? ""} />
                    </label>
                  )}
                  {extras.tipo === "corte" && (
                    <label className={etiqueta}>
                      Duración y frecuencia de los cortes
                      <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => cambiarExtras({ duracionCorte: e.target.value })} placeholder="máx. 3 min por corte, intermitente" value={extras.duracionCorte ?? ""} />
                    </label>
                  )}
                  <label className={etiqueta}>
                    Seguro de Responsabilidad Civil (compañía y póliza)
                    <input className={`mt-1 ${campo}`} maxLength={160} onChange={(e) => cambiarExtras({ polizaRC: e.target.value })} placeholder="Aseguradora · nº de póliza · capital" value={extras.polizaRC ?? ""} />
                  </label>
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
              {documentoActual && (
                <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 text-[11px] text-[#5D645B]" data-edicion-documento="">
                  <span>Vista previa editable: pulsa sobre cualquier valor o párrafo para corregirlo antes de copiar o descargar.</span>
                  {numeroEdiciones > 0 && (
                    <button
                      className="flex items-center gap-1 rounded-full border border-[#14362B]/25 bg-white px-2.5 py-1 font-semibold text-[#14362B] hover:bg-[#F4F1EA]"
                      onClick={restaurarTexto}
                      type="button"
                    >
                      <RotateCcw size={12} /> Restaurar texto automático ({numeroEdiciones})
                    </button>
                  )}
                </div>
              )}
              <div className="mx-auto w-max [zoom:0.5] sm:[zoom:0.7] xl:[zoom:0.85] 2xl:[zoom:1]">
                {documentoActual ? <HojaDocumento documento={documentoActual} onEditar={editarDocumento} /> : <HojaAviso aviso={aviso} />}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Copia para imprimir: el CSS de impresión oculta el resto de la interfaz y deja solo este bloque */}
      {typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden="true" className="locamad-doc-print locamad-doc-print-rodaje">
            {documentoActual ? <HojaDocumento documento={documentoActual} /> : <HojaAviso aviso={aviso} />}
          </div>,
          document.body,
        )}
    </>
  );
}
