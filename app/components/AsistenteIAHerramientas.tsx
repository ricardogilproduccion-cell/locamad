"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, LoaderCircle, PenLine, ScanText, Sparkles } from "lucide-react";
import { ErrorIA, PROVEEDORES, consultarIA, prepararFotos, type ConfigIA } from "@/lib/asistente-ia";
import {
  MAX_FOTOS_IA,
  MAX_NOTA,
  analisisVacio,
  interpretarAnalisisFotos,
  interpretarExtraccion,
  interpretarNotaPulida,
  prepararNota,
  prepararTextoExtraccion,
  tareaAnalisisFotos,
  tareaExtraerLocalizaciones,
  tareaPulirNota,
  type ExtraccionLocalizaciones,
  type NotaPulida,
  type SugerenciasFotos,
} from "@/lib/asistente-ia-tareas";
import { OPCIONES_EPOCA, OPCIONES_SONIDO, type AmbitoEspacio, type NivelEpoca, type NivelSonido } from "@/lib/gestion-localizacion";
import { useIdioma } from "./IdiomaContexto";

const boton = "flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F4F1EA] disabled:opacity-40";
const botonPrimario = "flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-3.5 text-xs font-semibold text-white hover:bg-[#0E271F] disabled:opacity-40";

const mensajeDe = (error: unknown, respaldo: string) => (error instanceof ErrorIA ? error.message : respaldo);

/** Evita aplicar la respuesta de una consulta ya superada (cambio de fotos, cierre del panel…). */
function useConsultaVigente() {
  const turno = useRef(0);
  useEffect(() => {
    const actual = turno;
    return () => {
      actual.current += 1;
    };
  }, []);
  const nueva = useCallback(() => ++turno.current, []);
  const vigente = useCallback((numero: number) => numero === turno.current, []);
  return { nueva, vigente };
}

// ---------- 1. Analizar fotos ----------

export interface AplicadoresFicha {
  categoria: (valor: string) => void;
  ambito: (valor: AmbitoEspacio) => void;
  estilos: (valores: string[]) => void;
  epoca: (valor: NivelEpoca) => void;
  entorno: (valor: string) => void;
  orientacion: (valor: string) => void;
  sonido: (valor: NivelSonido) => void;
  /** Texto que va a la nota para dirección y arte (visible en el enlace de cliente). */
  notaArte: (lineas: string[]) => void;
  /** Texto que va a las notas logísticas de jefatura (internas). */
  notaLogistica: (lineas: string[]) => void;
}

interface Sugerencia {
  id: string;
  etiqueta: string;
  valor: string;
  /** Va a un campo visible para el cliente. */
  publica?: boolean;
  aplicar: () => void;
}

function sugerenciasDe(s: SugerenciasFotos, a: AplicadoresFicha): Sugerencia[] {
  const filas: Array<Sugerencia | null> = [
    s.categoria ? { id: "categoria", etiqueta: "Tipología / categoría", valor: s.categoria, aplicar: () => a.categoria(s.categoria as string) } : null,
    s.ambito ? { id: "ambito", etiqueta: "Interior / exterior", valor: s.ambito, aplicar: () => a.ambito(s.ambito as AmbitoEspacio) } : null,
    s.estilos.length > 0 ? { id: "estilos", etiqueta: "Estilo / época", valor: s.estilos.join(" · "), aplicar: () => a.estilos(s.estilos) } : null,
    s.epoca ? { id: "epoca", etiqueta: "Ambientación de época", valor: OPCIONES_EPOCA.find((o) => o.id === s.epoca)?.etiqueta ?? s.epoca, aplicar: () => a.epoca(s.epoca as NivelEpoca) } : null,
    s.entorno ? { id: "entorno", etiqueta: "Entorno", valor: s.entorno, aplicar: () => a.entorno(s.entorno as string) } : null,
    s.orientacion ? { id: "orientacion", etiqueta: "Orientación y luz", valor: s.orientacion, aplicar: () => a.orientacion(s.orientacion as string) } : null,
    s.luz ? { id: "luz", etiqueta: "Luz natural", valor: s.luz, publica: true, aplicar: () => a.notaArte([`Luz natural: ${s.luz}`]) } : null,
    s.sonido ? { id: "sonido", etiqueta: "Acústica", valor: `${OPCIONES_SONIDO.find((o) => o.id === s.sonido)?.etiqueta ?? s.sonido}${s.acustica ? ` — ${s.acustica}` : ""}`, aplicar: () => a.sonido(s.sonido as NivelSonido) } : null,
    !s.sonido && s.acustica ? { id: "acustica", etiqueta: "Acústica", valor: s.acustica, aplicar: () => a.notaLogistica([`Acústica: ${s.acustica}`]) } : null,
    s.retosArte.length > 0 ? { id: "retos-arte", etiqueta: "Retos de arte", valor: s.retosArte.join(" · "), publica: true, aplicar: () => a.notaArte([`Arte: ${s.retosArte.join("; ")}`]) } : null,
    s.retosLogistica.length > 0 ? { id: "retos-logistica", etiqueta: "Retos de logística", valor: s.retosLogistica.join(" · "), aplicar: () => a.notaLogistica([`Logística: ${s.retosLogistica.join("; ")}`]) } : null,
  ];
  return filas.filter((fila): fila is Sugerencia => fila !== null);
}

/** «Analizar fotos con IA»: manda las fotos visibles de la ficha al modelo y propone rellenar la ficha. */
export function PanelAnalisisFotos({ config, fotos, aplicadores }: { config: ConfigIA; fotos: string[]; aplicadores: AplicadoresFicha }) {
  const { t } = useIdioma();
  const consulta = useConsultaVigente();
  const [estado, setEstado] = useState<"reposo" | "analizando" | "listo" | "error">("reposo");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<SugerenciasFotos | null>(null);
  const [aviso, setAviso] = useState("");
  const [aplicadas, setAplicadas] = useState<Set<string>>(new Set());
  const enviadas = Math.min(fotos.length, MAX_FOTOS_IA);
  const empresa = PROVEEDORES[config.proveedor].empresa;

  const analizar = async () => {
    if (estado === "analizando" || fotos.length === 0) return;
    const turno = consulta.nueva();
    setEstado("analizando");
    setError("");
    setAviso("");
    setAplicadas(new Set());
    try {
      const { imagenes, noLegibles } = await prepararFotos(fotos);
      if (!consulta.vigente(turno)) return;
      if (imagenes.length === 0) throw new ErrorIA("peticion", t("No se ha podido leer ninguna foto. Prueba con fotos subidas desde este equipo."));
      const analisis = interpretarAnalisisFotos(await consultarIA(config, { ...tareaAnalisisFotos(), imagenes }));
      if (!consulta.vigente(turno)) return;
      if (analisisVacio(analisis)) throw new ErrorIA("respuesta", t("Las fotos no han permitido sacar conclusiones. Prueba con otras más claras."));
      setResultado(analisis);
      setAviso(noLegibles > 0 ? `${noLegibles} ${t("fotos no se han podido leer y no se han enviado.")}` : "");
      setEstado("listo");
    } catch (fallo) {
      if (!consulta.vigente(turno)) return;
      setError(mensajeDe(fallo, t("No se pudo analizar las fotos.")));
      setEstado("error");
    }
  };

  const filas = resultado ? sugerenciasDe(resultado, aplicadores) : [];
  const marcar = (fila: Sugerencia) => {
    fila.aplicar();
    setAplicadas((actuales) => new Set(actuales).add(fila.id));
  };
  const pendientes = filas.filter((fila) => !aplicadas.has(fila.id));

  return (
    <section aria-label={t("Analizar fotos con IA")} className="border border-[#D6D3D1]/70 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">
          <Sparkles aria-hidden="true" size={12} /> {t("Asistente IA")}
        </p>
        <button className={botonPrimario} disabled={estado === "analizando" || fotos.length === 0} onClick={() => void analizar()} type="button">
          {estado === "analizando" ? <LoaderCircle aria-hidden="true" className="animate-spin" size={14} /> : <Camera aria-hidden="true" size={14} />}
          {estado === "analizando" ? t("Analizando…") : estado === "listo" ? t("Analizar de nuevo") : t("Analizar fotos con IA")}
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-4 text-[#6B6962]">
        {fotos.length === 0
          ? t("Añade al menos una foto para poder analizarla.")
          : `${t("Fotos que se enviarán")}: ${enviadas} → ${empresa}. ${t("Se reducen de tamaño y no se envía el nombre, la dirección, los contactos ni las notas.")}`}
      </p>

      {estado === "error" && (
        <p className="mt-2 rounded-lg border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-xs text-[#7A4E14]" role="alert">
          {error}
        </p>
      )}
      {aviso && <p className="mt-2 text-[11px] text-[#7A4E14]">{aviso}</p>}

      {estado === "listo" && resultado && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#6B6962]">
              {t("Sugerencias del modelo")} · {t("confianza")} {t(resultado.confianza)}. {t("Revísalas: nada se aplica hasta que lo pidas.")}
            </p>
            {pendientes.length > 1 && (
              <button className={boton} onClick={() => pendientes.forEach(marcar)} type="button">
                <Check aria-hidden="true" size={13} /> {t("Aplicar todo")}
              </button>
            )}
          </div>
          <ul className="mt-2 space-y-1.5">
            {filas.map((fila) => {
              const hecha = aplicadas.has(fila.id);
              return (
                <li className="flex items-start gap-2 rounded-lg border border-[#D6D3D1]/60 bg-[#FAF8F3] px-2.5 py-2" key={fila.id}>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B6962]">
                      {t(fila.etiqueta)}
                      {fila.publica && <span className="ml-1.5 font-semibold normal-case tracking-normal text-[#7D5A30]">· {t("irá a la nota para arte")}</span>}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-[#111111]">{fila.valor}</p>
                  </div>
                  <button aria-label={`${t("Aplicar")}: ${t(fila.etiqueta)}`} className={`${boton} shrink-0`} disabled={hecha} onClick={() => marcar(fila)} type="button">
                    {hecha ? <Check aria-hidden="true" size={13} /> : null} {hecha ? t("Aplicado") : t("Aplicar")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------- 2. Pulir nota ----------

/** «Pulir nota para Dossier / Cliente»: reescribe los apuntes sin datos internos y deja elegir si se usa el resultado. */
export function BotonPulirNota({ config, texto, onUsar }: { config: ConfigIA; texto: string; onUsar: (texto: string) => void }) {
  const { t } = useIdioma();
  const consulta = useConsultaVigente();
  const [estado, setEstado] = useState<"reposo" | "pulido" | "error">("reposo");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const [propuesta, setPropuesta] = useState<(NotaPulida & { omitidas: number }) | null>(null);
  const hayTexto = texto.trim().length > 0;

  const pulir = async () => {
    if (!hayTexto || trabajando) return;
    const turno = consulta.nueva();
    setTrabajando(true);
    setError("");
    setPropuesta(null);
    try {
      const { enviar, omitidas } = prepararNota(texto);
      if (!enviar) throw new ErrorIA("peticion", t("Tras quitar los datos internos no queda texto que pulir."));
      const pulida = interpretarNotaPulida(await consultarIA(config, tareaPulirNota(enviar)));
      if (!consulta.vigente(turno)) return;
      if (!pulida.texto) throw new ErrorIA("respuesta", t("El modelo no ha devuelto un texto utilizable. Inténtalo de nuevo."));
      setPropuesta({ ...pulida, omitidas });
      setEstado("pulido");
    } catch (fallo) {
      if (!consulta.vigente(turno)) return;
      setError(mensajeDe(fallo, t("No se pudo pulir la nota.")));
      setEstado("error");
    } finally {
      if (consulta.vigente(turno)) setTrabajando(false);
    }
  };

  return (
    <div className="mt-2">
      <button className={boton} disabled={!hayTexto || trabajando} onClick={() => void pulir()} title={t("Reescribe tus apuntes en una descripción editorial, sin precios ni datos internos")} type="button">
        {trabajando ? <LoaderCircle aria-hidden="true" className="animate-spin" size={14} /> : <PenLine aria-hidden="true" size={14} />}
        {trabajando ? t("Puliendo…") : t("Pulir nota para Dossier / Cliente")}
      </button>
      {estado === "error" && (
        <p className="mt-2 rounded-lg border border-[#EBD3AE] bg-[#FBF3E6] px-3 py-2 text-xs text-[#7A4E14]" role="alert">
          {error}
        </p>
      )}
      {estado === "pulido" && propuesta && (
        <div className="mt-2 border border-[#D6D3D1]/70 bg-[#FAF8F3] p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Propuesta")}</p>
          <p className="mt-1.5 whitespace-pre-wrap font-serif text-sm italic leading-6 text-[#111111]">{propuesta.texto}</p>
          <p className="mt-1.5 text-[11px] text-[#6B6962]">
            {propuesta.texto.length}/{MAX_NOTA}
            {propuesta.omitidas > 0 && ` · ${propuesta.omitidas} ${propuesta.omitidas === 1 ? t("frase con datos internos no se envió al modelo") : t("frases con datos internos no se enviaron al modelo")}`}
            {propuesta.quitado.length > 0 && ` · ${t("Quitado")}: ${propuesta.quitado.join(", ")}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className={botonPrimario}
              onClick={() => {
                onUsar(propuesta.texto);
                setPropuesta(null);
                setEstado("reposo");
              }}
              type="button"
            >
              <Check aria-hidden="true" size={13} /> {t("Usar este texto")}
            </button>
            <button
              className={boton}
              onClick={() => {
                setPropuesta(null);
                setEstado("reposo");
              }}
              type="button"
            >
              {t("Descartar")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- 3. Extraer localizaciones de un texto ----------

/** «Extraer localizaciones con IA»: propone las fichas de un guion o una lista de necesidades para revisarlas en lote. */
export function BotonExtraerLocalizaciones({
  config,
  texto,
  onExtraidas,
  onError,
}: {
  config: ConfigIA;
  texto: string;
  onExtraidas: (extraccion: ExtraccionLocalizaciones) => void;
  onError: (mensaje: string) => void;
}) {
  const { t } = useIdioma();
  const consulta = useConsultaVigente();
  const [trabajando, setTrabajando] = useState(false);
  const enviar = prepararTextoExtraccion(texto);
  const empresa = PROVEEDORES[config.proveedor].empresa;

  const extraer = async () => {
    if (!enviar || trabajando) return;
    const turno = consulta.nueva();
    setTrabajando(true);
    try {
      const extraccion = interpretarExtraccion(await consultarIA(config, tareaExtraerLocalizaciones(enviar)));
      if (!consulta.vigente(turno)) return;
      if (extraccion.filas.length === 0) throw new ErrorIA("respuesta", t("No se han encontrado localizaciones en el texto."));
      onExtraidas(extraccion);
    } catch (fallo) {
      if (consulta.vigente(turno)) onError(mensajeDe(fallo, t("No se pudieron extraer las localizaciones.")));
    } finally {
      if (consulta.vigente(turno)) setTrabajando(false);
    }
  };

  return (
    <div className="mt-3 border-t border-[#D6D3D1]/50 pt-3">
      <button className={botonPrimario} disabled={!enviar || trabajando} onClick={() => void extraer()} type="button">
        {trabajando ? <LoaderCircle aria-hidden="true" className="animate-spin" size={14} /> : <ScanText aria-hidden="true" size={14} />}
        {trabajando ? t("Extrayendo…") : t("Extraer localizaciones con IA")}
      </button>
      <p className="mt-1.5 text-[11px] leading-4 text-[#6B6962]">
        {t("Pega un fragmento de guion o una lista de necesidades. El texto se enviará al proveedor que has configurado, sin correos, teléfonos ni importes, y verás las fichas propuestas antes de guardar nada.")} ({empresa})
      </p>
    </div>
  );
}
