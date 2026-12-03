"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { Download, LoaderCircle, MapPin, Upload, X } from "lucide-react";
import { decodificarTexto, descargarArchivo, generarCsv } from "@/lib/csv";
import { buscarDuplicados, type CandidataDuplicado } from "@/lib/duplicados";
import { puntoDesdeDireccion } from "@/lib/geocodificacion";
import { BotonExtraerLocalizaciones } from "./AsistenteIAHerramientas";
import type { ConfigIA } from "@/lib/asistente-ia";
import { CAMPOS_ASIGNABLES, MAX_IMPORTACION, PLANTILLA_IMPORTACION, analizarColumnas, interpretarListado, type Asignacion, type Campo, type Columnas, type FilaImportada, type Listado } from "@/lib/importacion";

/** Una fila lista para importar: sin coordenadas se guarda «pendiente de ubicar». */
export type FilaLista = FilaImportada;

type Situacion = "pendiente" | "buscando" | "localizada" | "coordenadas" | "no-encontrada" | "editada" | "error";

interface FilaPrevia {
  clave: number;
  datos: FilaImportada;
  situacion: Situacion;
  /** Lo que devolvió el mapa, para comprobar que es el sitio correcto. */
  hallada: string;
  incluir: boolean;
}

// Nominatim admite como máximo una petición por segundo.
const PAUSA_MS = 1100;

const tieneCoordenadas = (f: FilaImportada): f is FilaImportada & { latitud: number; longitud: number } => f.latitud !== null && f.longitud !== null;

const campo = "h-8 w-full min-w-0 rounded-md border border-[#D6D3D1]/70 bg-white px-2 text-xs text-[#111111] outline-none focus:border-[#14362B]";
const secundario = "flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:opacity-40";
const principal = "flex h-10 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-sm font-semibold text-white hover:bg-[#0E271F] disabled:opacity-40";

/** Asistente para dar de alta varias localizaciones desde un CSV o un listado, con vista previa. */
export default function ImportarListado({
  proyecto,
  catalogo,
  onImportar,
  onCerrar,
  ia = null,
}: {
  proyecto: string;
  catalogo: CandidataDuplicado[];
  onImportar: (filas: FilaLista[], progreso: (hechas: number) => void) => Promise<void>;
  onCerrar: () => void;
  /** Asistente IA con clave propia: permite extraer las localizaciones de un guion o una lista de necesidades. */
  ia?: ConfigIA | null;
}) {
  const [texto, setTexto] = useState("");
  const [listado, setListado] = useState<Listado | null>(null);
  const [columnas, setColumnas] = useState<Columnas | null>(null);
  const [filas, setFilas] = useState<FilaPrevia[]>([]);
  const [guardadas, setGuardadas] = useState<number | null>(null);
  const [aviso, setAviso] = useState("");
  const archivoRef = useRef<HTMLInputElement>(null);
  const ultimaConsulta = useRef(0);
  // En una referencia: una sincronización de fondo no debe reiniciar la búsqueda en curso.
  const catalogoRef = useRef(catalogo);
  useEffect(() => {
    catalogoRef.current = catalogo;
  });
  const guardando = guardadas !== null;

  const cerrar = useCallback(() => {
    if (guardando) return;
    if (filas.length > 0 && !window.confirm("¿Cerrar sin importar? Se perderá la vista previa.")) return;
    onCerrar();
  }, [filas.length, guardando, onCerrar]);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") cerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cerrar]);

  // Localiza una a una las filas pendientes, respetando el ritmo que pide el servicio de mapas.
  const siguiente = filas.find((f) => f.situacion === "pendiente" || f.situacion === "buscando");
  const claveSiguiente = siguiente?.clave;
  const consulta = siguiente ? JSON.stringify([siguiente.datos.direccion, siguiente.datos.municipio]) : "";
  useEffect(() => {
    if (claveSiguiente === undefined) return;
    const control = new AbortController();
    const [direccion, municipio] = JSON.parse(consulta) as [string, string];
    let limite = 0;
    const anotar = (cambios: Partial<FilaPrevia>, datos: Partial<FilaImportada> = {}) =>
      setFilas((actuales) => actuales.map((f) => (f.clave === claveSiguiente ? { ...f, ...cambios, datos: { ...f.datos, ...datos } } : f)));
    const temporizador = window.setTimeout(
      () => {
        anotar({ situacion: "buscando" });
        ultimaConsulta.current = Date.now();
        // Sin AbortSignal.any, que falta en iPhones algo antiguos.
        const peticion = new AbortController();
        control.signal.addEventListener("abort", () => peticion.abort());
        limite = window.setTimeout(() => peticion.abort(), 10000);
        puntoDesdeDireccion(direccion, municipio, peticion.signal)
          .then((punto) => {
            if (control.signal.aborted) return;
            if (!punto) return anotar({ situacion: "no-encontrada" });
            setFilas((actuales) =>
              actuales.map((f) => {
                if (f.clave !== claveSiguiente) return f;
                const datos = {
                  ...f.datos,
                  latitud: punto.latitud,
                  longitud: punto.longitud,
                  municipio: f.datos.municipio || punto.municipio,
                  distrito: f.datos.distrito || punto.distrito,
                };
                const repetida = buscarDuplicados({ nombre: datos.nombre, direccion: datos.direccion, latitud: punto.latitud, longitud: punto.longitud }, catalogoRef.current);
                return { ...f, datos, situacion: "localizada", hallada: [punto.direccion, punto.distrito].filter(Boolean).join(" · "), incluir: repetida.length === 0 };
              }),
            );
          })
          .catch(() => {
            if (!control.signal.aborted) anotar({ situacion: "error" });
          });
      },
      Math.max(0, ultimaConsulta.current + PAUSA_MS - Date.now()),
    );
    return () => {
      window.clearTimeout(temporizador);
      window.clearTimeout(limite);
      control.abort();
    };
  }, [claveSiguiente, consulta]);

  /** Con varias columnas, primero se eligen sus destinos; una lista simple pasa directa a la vista previa. */
  const revisar = (contenido: string, esArchivo = false) => {
    const tabla = analizarColumnas(contenido, esArchivo);
    if (tabla) {
      setAviso("");
      setColumnas(tabla);
    } else previsualizar(contenido);
  };

  const previsualizar = (contenido: string, asignacion?: Asignacion) => mostrarListado(interpretarListado(contenido, asignacion));

  /** Pasa a la vista previa: las filas sin coordenadas se localizan una a una en el mapa. */
  const mostrarListado = (leido: Listado) => {
    if (leido.filas.length === 0) {
      setAviso("No se ha encontrado ninguna localización en el texto.");
      return;
    }
    setAviso("");
    setListado(leido);
    setFilas(
      leido.filas.map((datos, clave) => {
        const conPunto = tieneCoordenadas(datos);
        const sinDireccion = datos.direccion.trim() === "";
        const completos = { ...datos, direccion: datos.direccion || (conPunto ? `${datos.latitud}, ${datos.longitud}` : "") };
        const repetida = conPunto && buscarDuplicados({ nombre: completos.nombre, direccion: completos.direccion, latitud: datos.latitud, longitud: datos.longitud }, catalogo).length > 0;
        return {
          clave,
          datos: { ...completos, nombre: completos.nombre || completos.direccion },
          situacion: conPunto ? "coordenadas" : sinDireccion ? "no-encontrada" : "pendiente",
          hallada: "",
          incluir: !repetida,
        };
      }),
    );
  };

  const leerArchivo = async (evento: ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;
    if (archivo.size > 500_000) {
      setAviso("El archivo es demasiado grande (máximo 500 KB).");
      return;
    }
    const contenido = decodificarTexto(await archivo.arrayBuffer());
    setTexto(contenido);
    revisar(contenido, true);
  };

  const editar = (clave: number, cambios: Partial<FilaImportada>) =>
    setFilas((actuales) =>
      actuales.map((f) => {
        if (f.clave !== clave) return f;
        const datos = { ...f.datos, ...cambios };
        const buscada = f.situacion === "localizada" || f.situacion === "editada" || f.situacion === "no-encontrada" || f.situacion === "error";
        if (cambios.direccion === undefined || !buscada) return { ...f, datos };
        return { ...f, datos: { ...datos, latitud: null, longitud: null, distrito: "" }, situacion: "editada", hallada: "" };
      }),
    );
  const volverABuscar = (clave: number) =>
    setFilas((actuales) =>
      actuales.map((f) => (f.clave === clave ? { ...f, situacion: "pendiente", incluir: true, hallada: "", datos: { ...f.datos, latitud: null, longitud: null, distrito: "" } } : f)),
    );

  const listas = filas.filter((f) => f.incluir && (f.datos.nombre.trim() || f.datos.direccion.trim())).map((f) => f.datos);
  const sinUbicar = listas.filter((f) => !tieneCoordenadas(f)).length;
  const pendientes = filas.filter((f) => f.situacion === "pendiente" || f.situacion === "buscando").length;

  const guardar = async () => {
    setGuardadas(0);
    try {
      await onImportar(listas, setGuardadas);
      onCerrar();
    } catch {
      setAviso("No se pudo completar la importación.");
      setGuardadas(null);
    }
  };


  const asignar = (indice: number, campo: Campo | null) =>
    setColumnas((actual) => actual && { ...actual, campos: actual.campos.map((previo, i) => (i === indice ? campo : previo)) });
  const utilizable = columnas?.campos.some((campo) => campo === "nombre" || campo === "direccion" || campo === "coordenadas" || campo === "latitud") ?? false;

  const etiquetaSituacion: Record<Situacion, string> = {
    pendiente: "En cola",
    buscando: "Buscando…",
    localizada: "Localizada",
    coordenadas: "Con coordenadas",
    "no-encontrada": "No encontrada: se importará pendiente de ubicar",
    editada: "Dirección cambiada: pulsa Buscar o se importará pendiente de ubicar",
    error: "El mapa no responde: reintenta o se importará pendiente de ubicar",
  };

  return createPortal(
    <div className="locamad-no-print fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4">
      <div aria-label="Importar localizaciones" aria-modal="true" className="flex h-full max-h-[100dvh] w-full max-w-4xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl" role="dialog">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">Proyecto · {proyecto}</p>
            <h2 className="font-serif text-2xl text-[#14362B]">Importar desde CSV o listado</h2>
          </div>
          <button aria-label="Cerrar importación" className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA] disabled:opacity-40" disabled={guardando} onClick={cerrar} type="button">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {aviso && (
            <p className="mb-3 rounded-lg border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-xs text-[#7A4E14]" role="alert">
              {aviso}
            </p>
          )}

          {!listado && columnas ? (
            <>
              <p className="text-sm text-[#2B2F2A]">Indica qué es cada columna. Las que dejes en «No importar» se descartan.</p>
              <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#14362B]">
                <input checked={columnas.conCabecera} className="size-4 accent-[#14362B]" onChange={(evento) => setColumnas({ ...columnas, conCabecera: evento.target.checked })} type="checkbox" />
                La primera fila son los nombres de las columnas
              </label>
              <ul className="mt-3 space-y-2">
                {columnas.campos.map((campoElegido, i) => (
                  <li className="grid items-center gap-2 rounded-xl border border-[#D6D3D1]/70 bg-white p-2.5 sm:grid-cols-[1fr_14rem]" key={i}>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#111111]">{columnas.conCabecera ? columnas.primeraFila[i] || `Columna ${i + 1}` : `Columna ${i + 1}`}</p>
                      <p className="truncate text-[11px] text-[#6B6962]">Ejemplo: {(columnas.conCabecera ? columnas.segundaFila[i] : columnas.primeraFila[i]) || "(vacío)"}</p>
                    </div>
                    <select aria-label={`Destino de la columna ${i + 1}`} className={campo} onChange={(evento) => asignar(i, (evento.target.value || null) as Campo | null)} value={campoElegido ?? ""}>
                      <option value="">No importar</option>
                      {CAMPOS_ASIGNABLES.map(([id, etiqueta]) => (
                        <option key={id} value={id}>
                          {etiqueta}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              {!utilizable && <p className="mt-2 text-xs text-[#7A4E14]">Asigna al menos el título, la dirección o las coordenadas.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={principal} disabled={!utilizable} onClick={() => previsualizar(texto, columnas)} type="button">
                  Ver vista previa
                </button>
                <button className={secundario} onClick={() => setColumnas(null)} type="button">
                  Volver al texto
                </button>
              </div>
            </>
          ) : !listado ? (
            <>
              <p className="text-sm text-[#2B2F2A]">
                Pega una lista (una dirección por línea, o «Nombre; Dirección») o un CSV con cabeceras. Hasta {MAX_IMPORTACION} localizaciones por vez. Las direcciones sin coordenadas se buscan en OpenStreetMap.
              </p>
              <textarea
                aria-label="Listado o CSV"
                className="mt-3 min-h-48 w-full resize-y rounded-lg border border-[#D6D3D1]/70 bg-white p-3 font-mono text-xs text-[#111111] outline-none focus:border-[#14362B]"
                onChange={(evento) => setTexto(evento.target.value)}
                placeholder={"Farmacia de la calle Mayor; Calle Mayor 12\nCalle de Alcalá 42\n…"}
                value={texto}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={principal} disabled={!texto.trim()} onClick={() => revisar(texto)} type="button">
                  Revisar
                </button>
                <button className={secundario} onClick={() => archivoRef.current?.click()} type="button">
                  <Upload size={14} /> Elegir archivo CSV
                </button>
                <button className={secundario} onClick={() => descargarArchivo("plantilla-localizaciones.csv", generarCsv(PLANTILLA_IMPORTACION), "text/csv;charset=utf-8")} type="button">
                  <Download size={14} /> Descargar plantilla
                </button>
                <input accept=".csv,.txt,text/csv,text/plain" aria-label="Archivo CSV" className="hidden" onChange={(evento) => void leerArchivo(evento)} ref={archivoRef} type="file" />
              </div>
              {ia && (
                <BotonExtraerLocalizaciones
                  config={ia}
                  onError={setAviso}
                  onExtraidas={({ filas: propuestas, sobrantes }) => mostrarListado({ filas: propuestas, reconocidas: [], ignoradas: [], sobrantes })}
                  texto={texto}
                />
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-[#6B6962]" role="status">
                {filas.length} filas · {listas.length} listas para importar{sinUbicar > 0 && ` (${sinUbicar} pendientes de ubicar)`}
                {pendientes > 0 && ` · buscando ${pendientes}…`}
                {listado.sobrantes > 0 && ` · ${listado.sobrantes} fuera del máximo de ${MAX_IMPORTACION}`}
              </p>
              {listado.ignoradas.length > 0 && <p className="mt-1 text-[11px] text-[#7A4E14]">Columnas que no se importan: {listado.ignoradas.join(", ")}.</p>}

              <ul className="mt-3 space-y-2">
                {filas.map((fila) => {
                  const { datos } = fila;
                  const punto = tieneCoordenadas(datos) ? datos : null;
                  const repetida = punto && !guardando ? buscarDuplicados({ nombre: datos.nombre, direccion: datos.direccion, latitud: punto.latitud, longitud: punto.longitud }, catalogo)[0] : undefined;
                  const extras = [
                    datos.categoria,
                    [datos.municipio, datos.distrito].filter(Boolean).join(" / "),
                    datos.notas && `Notas: ${datos.notas.slice(0, 60)}`,
                    datos.contacto,
                    datos.telefono,
                    datos.email,
                    datos.tarifaRodaje && `${datos.tarifaRodaje} €`,
                    datos.potenciaKw !== null && `${datos.potenciaKw} kW`,
                    datos.estado !== "PROPUESTA" && datos.estado.toLocaleLowerCase("es"),
                  ].filter(Boolean);
                  return (
                    <li className="rounded-xl border border-[#D6D3D1]/70 bg-white p-2.5" data-fila={fila.clave} data-situacion={fila.situacion} key={fila.clave}>
                      <div className="flex gap-2.5">
                        <input
                          aria-label={`Importar ${datos.nombre}`}
                          checked={fila.incluir}
                          className="mt-2 size-4 shrink-0 accent-[#14362B]"
                          disabled={guardando}
                          onChange={(evento) => setFilas((actuales) => actuales.map((f) => (f.clave === fila.clave ? { ...f, incluir: evento.target.checked } : f)))}
                          type="checkbox"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                            <input aria-label="Nombre" className={campo} disabled={guardando} maxLength={200} onChange={(evento) => editar(fila.clave, { nombre: evento.target.value })} value={datos.nombre} />
                            <input aria-label="Dirección" className={campo} disabled={guardando} maxLength={200} onChange={(evento) => editar(fila.clave, { direccion: evento.target.value })} value={datos.direccion} />
                            <button className={`${secundario} h-8 justify-center`} disabled={guardando || !datos.direccion.trim() || fila.situacion === "buscando"} onClick={() => volverABuscar(fila.clave)} type="button">
                              <MapPin size={13} /> Buscar
                            </button>
                          </div>
                          <p className={`mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] ${punto ? "text-[#2C6B44]" : "text-[#7A4E14]"}`}>
                            {fila.situacion === "buscando" && <LoaderCircle className="animate-spin" size={12} />}
                            <span className="font-semibold">{etiquetaSituacion[fila.situacion]}</span>
                            {fila.hallada && <span className="text-[#6B6962]">{fila.hallada}</span>}
                            {repetida && <span className="font-semibold text-[#9A3B2C]">Posible duplicado de «{repetida.nombre}»</span>}
                          </p>
                          {extras.length > 0 && <p className="text-[11px] text-[#6B6962]">{extras.join(" · ")}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {listado && (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#D6D3D1]/70 bg-white px-4 py-3 sm:px-6">
            <button
              className={secundario}
              disabled={guardando}
              onClick={() => {
                setListado(null);
                setFilas([]);
              }}
              type="button"
            >
              {columnas ? "Volver a las columnas" : "Volver al texto"}
            </button>
            <button className={principal} disabled={guardando || pendientes > 0 || listas.length === 0} onClick={() => void guardar()} type="button">
              {guardando ? (
                <>
                  <LoaderCircle className="animate-spin" size={15} /> Guardando {guardadas}/{listas.length}…
                </>
              ) : (
                `Guardar ${listas.length} ${listas.length === 1 ? "localización" : "localizaciones"}`
              )}
            </button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
