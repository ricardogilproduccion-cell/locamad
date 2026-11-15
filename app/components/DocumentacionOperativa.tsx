"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, LoaderCircle, Printer, X } from "lucide-react";
import {
  ETIQUETA_AFECCION,
  ETIQUETA_CORTE,
  buscarEntorno,
  fechaLarga,
  textoAviso,
  textoMemoria,
  textoOrden,
  type AfeccionDocumento,
  type BaseCatalogo,
  type CorteDocumento,
  type DatosDocumento,
  type EntornoDocumento,
  type ExtrasDocumento,
} from "@/lib/documentacion-operativa";

export type PestanaDocumento = "aviso" | "memoria" | "orden";

const TITULOS: Record<PestanaDocumento, string> = {
  aviso: "Aviso a vecinos",
  memoria: "Memoria técnica Ayuntamiento",
  orden: "Anexo orden de rodaje",
};

const CLAVE_JEFATURA = "locamad-jefatura-v1";

function leerJefatura() {
  try {
    const bruto = window.localStorage.getItem(CLAVE_JEFATURA);
    if (!bruto) return { nombre: "", telefono: "" };
    const datos = JSON.parse(bruto) as { nombre?: unknown; telefono?: unknown };
    return {
      nombre: typeof datos.nombre === "string" ? datos.nombre : "",
      telefono: typeof datos.telefono === "string" ? datos.telefono : "",
    };
  } catch {
    return { nombre: "", telefono: "" };
  }
}

function Vista({
  pestana,
  datos,
  extras,
  texto,
}: {
  pestana: PestanaDocumento;
  datos: DatosDocumento;
  extras: ExtrasDocumento;
  texto: string;
}) {
  if (pestana === "aviso") {
    const contacto = [extras.jefaturaNombre, extras.jefaturaTelefono].filter(Boolean).join(" · ");
    return (
      <div className="mx-auto max-w-[170mm] bg-white p-8 text-[#111] sm:p-10">
        <p className="text-center text-xs font-bold uppercase tracking-[0.3em]">Aviso importante</p>
        <h2 className="mt-3 text-center text-3xl font-bold uppercase leading-tight">Rodaje en su calle</h2>
        <div className="mx-auto my-6 h-0.5 w-24 bg-black" />
        <p className="text-lg leading-relaxed">Estimados vecinos y comercios de la zona:</p>
        <p className="mt-4 text-lg leading-relaxed">
          Les informamos de que el <strong>{fechaLarga(extras.fecha)}</strong> se realizará un rodaje
          {extras.proyecto ? (
            <>
              {" "}de la producción <strong>«{extras.proyecto}»</strong>
            </>
          ) : null}{" "}
          en <strong>{datos.direccion}</strong> ({datos.distrito || datos.municipio}).
        </p>
        <table className="mt-6 w-full border-collapse text-base">
          <tbody>
            <tr className="border-y border-black">
              <th className="w-1/2 py-2 text-left font-semibold">Fecha prevista</th>
              <td className="py-2">{fechaLarga(extras.fecha)}</td>
            </tr>
            <tr className="border-b border-black">
              <th className="py-2 text-left font-semibold">Horario estimado</th>
              <td className="py-2">{extras.horario}</td>
            </tr>
            <tr className="border-b border-black">
              <th className="py-2 text-left font-semibold">Reserva de estacionamiento</th>
              <td className="py-2">{String(Math.round(extras.metrosReserva * 10) / 10).replace(".", ",")} metros lineales</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-6 text-lg leading-relaxed">
          Esta actividad cuenta con la <strong>tramitación correspondiente ante el Ayuntamiento de Madrid</strong>.
          Lamentamos sinceramente las molestias que pueda ocasionar y les agradecemos de antemano su comprensión y colaboración.
        </p>
        <div className="mt-8 border border-black p-4 text-base">
          <p className="font-semibold">Jefatura de Localizaciones</p>
          <p className="mt-1">{contacto || "(indicar contacto)"}</p>
          <p className="mt-1 text-sm">Para cualquier consulta o incidencia, no duden en contactarnos.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[190mm] bg-white p-6 text-[#111] sm:p-8">
      <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed">{texto}</pre>
    </div>
  );
}

export default function DocumentacionOperativa({
  datos,
  catalogo,
  pestanaInicial,
  onClose,
}: {
  datos: DatosDocumento;
  catalogo: BaseCatalogo[];
  pestanaInicial: PestanaDocumento;
  onClose: () => void;
}) {
  const [pestana, setPestana] = useState<PestanaDocumento>(pestanaInicial);
  const [extras, setExtras] = useState<ExtrasDocumento>(() => ({
    fecha: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    horario: "08:00 - 20:00",
    jefaturaNombre: leerJefatura().nombre,
    jefaturaTelefono: leerJefatura().telefono,
    metrosReserva: datos.metrosTotales,
    jornadas: datos.jornadas,
    corte: datos.corte,
    afeccion: datos.afeccion,
    proyecto: datos.proyecto,
    productora: datos.productora,
  }));
  const [ordenVisitada, setOrdenVisitada] = useState(pestanaInicial === "orden");
  const [resultadoEntorno, setResultadoEntorno] = useState<Pick<EntornoDocumento, "metro" | "parking"> | "error" | null>(null);
  const entorno = useMemo<EntornoDocumento>(
    () =>
      !ordenVisitada
        ? { estado: "idle", metro: null, parking: null }
        : resultadoEntorno === null
          ? { estado: "cargando", metro: null, parking: null }
          : resultadoEntorno === "error"
            ? { estado: "error", metro: null, parking: null }
            : { estado: "listo", ...resultadoEntorno },
    [ordenVisitada, resultadoEntorno],
  );
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CLAVE_JEFATURA,
        JSON.stringify({ nombre: extras.jefaturaNombre, telefono: extras.jefaturaTelefono }),
      );
    } catch {
      // Almacenamiento no disponible.
    }
  }, [extras.jefaturaNombre, extras.jefaturaTelefono]);

  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [onClose]);

  useEffect(() => {
    if (!mensaje) return;
    const temporizador = window.setTimeout(() => setMensaje(""), 3000);
    return () => window.clearTimeout(temporizador);
  }, [mensaje]);

  // Metro y parking: solo se consultan al abrir la orden de rodaje.
  useEffect(() => {
    if (!ordenVisitada) return;
    let activo = true;
    buscarEntorno({ latitud: datos.latitud, longitud: datos.longitud })
      .then((resultado) => {
        if (activo) setResultadoEntorno(resultado);
      })
      .catch(() => {
        if (activo) setResultadoEntorno("error");
      });
    return () => {
      activo = false;
    };
  }, [ordenVisitada, datos.latitud, datos.longitud]);

  const texto = useMemo(() => {
    if (pestana === "aviso") return textoAviso(datos, extras);
    if (pestana === "memoria") return textoMemoria(datos, extras);
    return textoOrden(datos, extras, catalogo, entorno);
  }, [catalogo, datos, entorno, extras, pestana]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setMensaje("Texto copiado al portapapeles.");
    } catch {
      setMensaje("No se pudo copiar. Revisa los permisos del portapapeles.");
    }
  };

  const cambiar = <K extends keyof ExtrasDocumento>(campo: K, valor: ExtrasDocumento[K]) =>
    setExtras((actual) => ({ ...actual, [campo]: valor }));

  const campo = "mt-1 h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm text-[#20251f] outline-none focus:border-[#718a72]";
  const etiqueta = "block text-[10px] font-bold uppercase tracking-[0.08em] text-[#71806f]";
  const esperandoEntorno = pestana === "orden" && entorno.estado === "cargando";

  const contenido = (
    <>
      <div
        aria-label="Documentación operativa de rodaje"
        aria-modal="true"
        className="fixed inset-0 z-[3200] flex items-center justify-center bg-black/60 p-0 sm:p-4 print:hidden"
        onClick={onClose}
        role="dialog"
      >
        <div
          className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-[#f8f9f6] shadow-2xl sm:h-auto sm:max-h-[94dvh]"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#dfe3db] bg-white px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#728071]">Documentación operativa de rodaje</p>
              <h2 className="truncate text-lg font-semibold text-[#20251f]">{datos.nombre}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="flex h-9 items-center gap-1.5 border border-[#315d48] bg-white px-3 text-xs font-semibold text-[#315d48] hover:bg-[#f5f6f3] disabled:opacity-50" disabled={esperandoEntorno} onClick={() => void copiar()} type="button">
                {esperandoEntorno ? <LoaderCircle className="animate-spin" size={14} /> : <Copy size={14} />}
                {pestana === "orden" ? "Copiar Bloque Orden de Rodaje" : "Copiar texto"}
              </button>
              <button className="flex h-9 items-center gap-1.5 bg-[#315d48] px-3 text-xs font-semibold text-white hover:bg-[#244b39]" onClick={() => window.print()} type="button">
                <Printer size={14} /> Imprimir PDF
              </button>
              <button aria-label="Cerrar" className="grid size-9 place-items-center text-[#596158] hover:bg-[#f0f2ed]" onClick={onClose} type="button">
                <X size={18} />
              </button>
            </div>
          </header>

          <div className="flex shrink-0 border-b border-[#dfe3db] bg-[#f8f9f6] px-4 sm:px-6" role="tablist">
            {(Object.keys(TITULOS) as PestanaDocumento[]).map((id) => (
              <button
                aria-selected={pestana === id}
                className={`-mb-px border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                  pestana === id ? "border-[#315d48] text-[#315d48]" : "border-transparent text-[#747b72] hover:text-[#31382f]"
                }`}
                key={id}
                onClick={() => {
                  setPestana(id);
                  if (id === "orden") setOrdenVisitada(true);
                }}
                role="tab"
                type="button"
              >
                {TITULOS[id]}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <section className="grid grid-cols-2 gap-3 border-b border-[#e3e6df] bg-white px-4 py-4 sm:grid-cols-4 sm:px-6">
              <label className={etiqueta}>
                Fecha prevista
                <input className={campo} onChange={(event) => event.target.value && cambiar("fecha", event.target.value)} type="date" value={extras.fecha} />
              </label>
              <label className={etiqueta}>
                Horario estimado
                <input className={campo} maxLength={60} onChange={(event) => cambiar("horario", event.target.value)} value={extras.horario} />
              </label>
              <label className={etiqueta}>
                Metros de reserva
                <input className={campo} min={0} onChange={(event) => cambiar("metrosReserva", Math.max(0, Number(event.target.value) || 0))} step="any" type="number" value={extras.metrosReserva} />
              </label>
              <label className={etiqueta}>
                Jornadas
                <input className={campo} max={60} min={1} onChange={(event) => cambiar("jornadas", Math.min(60, Math.max(1, Math.floor(Number(event.target.value)) || 1)))} type="number" value={extras.jornadas} />
              </label>
              <label className={etiqueta}>
                Proyecto
                <input className={campo} maxLength={120} onChange={(event) => cambiar("proyecto", event.target.value)} value={extras.proyecto} />
              </label>
              <label className={etiqueta}>
                Productora
                <input className={campo} maxLength={160} onChange={(event) => cambiar("productora", event.target.value)} value={extras.productora} />
              </label>
              <label className={etiqueta}>
                Jefatura (nombre)
                <input className={campo} maxLength={120} onChange={(event) => cambiar("jefaturaNombre", event.target.value)} value={extras.jefaturaNombre} />
              </label>
              <label className={etiqueta}>
                Jefatura (teléfono)
                <input className={campo} maxLength={60} onChange={(event) => cambiar("jefaturaTelefono", event.target.value)} type="tel" value={extras.jefaturaTelefono} />
              </label>
              {pestana === "memoria" && (
                <>
                  <label className={`${etiqueta} sm:col-span-2`}>
                    Corte de carril
                    <select className={campo} onChange={(event) => cambiar("corte", event.target.value as CorteDocumento)} value={extras.corte}>
                      {(Object.keys(ETIQUETA_CORTE) as CorteDocumento[]).map((id) => <option key={id} value={id}>{ETIQUETA_CORTE[id]}</option>)}
                    </select>
                  </label>
                  <label className={`${etiqueta} sm:col-span-2`}>
                    Zona afectada
                    <select className={campo} onChange={(event) => cambiar("afeccion", event.target.value as AfeccionDocumento)} value={extras.afeccion}>
                      {(Object.keys(ETIQUETA_AFECCION) as AfeccionDocumento[]).map((id) => <option key={id} value={id}>{ETIQUETA_AFECCION[id]}</option>)}
                    </select>
                  </label>
                </>
              )}
            </section>

            {pestana === "orden" && entorno.estado === "cargando" && (
              <p className="flex items-center gap-2 bg-[#fbf0d2] px-4 py-2 text-xs text-[#8a6410] sm:px-6">
                <LoaderCircle className="animate-spin" size={13} /> Buscando metro y parking público cercanos (puede tardar unos segundos)…
              </p>
            )}
            {pestana === "orden" && entorno.estado !== "cargando" && entorno.estado !== "idle" && (!entorno.metro || !entorno.parking) && (
              <p className="bg-[#f1f3ee] px-4 py-2 text-xs text-[#596158] sm:px-6">
                {entorno.estado === "error" || (!entorno.metro && !entorno.parking)
                  ? "No se pudo obtener el metro y el parking cercanos automáticamente; el texto incluye enlaces de búsqueda en Google Maps."
                  : "Parte del entorno no se pudo obtener; el texto incluye un enlace de búsqueda para ese dato."}
              </p>
            )}

            <div className="bg-[#e6e8e2] px-2 py-4 sm:px-6">
              <Vista datos={datos} extras={extras} pestana={pestana} texto={texto} />
            </div>
          </div>

          <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[#dfe3db] bg-white px-4 py-2 text-[11px] text-[#747b72] sm:px-6">
            <span>Borrador generado a partir de los datos de la ficha: revísalo antes de enviarlo o presentarlo.</span>
            {mensaje && <span className="font-semibold text-[#285c3e]" role="status">{mensaje}</span>}
          </footer>
        </div>
      </div>

      <div aria-hidden="true" className="locamad-doc-print">
        <Vista datos={datos} extras={extras} pestana={pestana} texto={texto} />
      </div>
    </>
  );

  return typeof document === "undefined" ? null : createPortal(contenido, document.body);
}
