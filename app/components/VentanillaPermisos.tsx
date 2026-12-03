"use client";

// Ventanilla de Permisos: guía de tramitación por municipio y organismo, con enlaces a su sede electrónica y, desde una ficha,
// aplicación en un clic del organismo tramitador y la fecha límite sugerida. SOLO equipo interno: quien la monta es
// responsable de no mostrarla en ?vista=cliente, a invitados ni en el Dossier de cliente.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Check, FileCheck2, Landmark, Search, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import {
  ETIQUETA_FIABILIDAD,
  FECHA_VERIFICACION,
  enlaceBusquedaSede,
  entradaGenerica,
  entradasPorComunidad,
  nombreMunicipioFicha,
  normalizarNombre,
  resolverMunicipio,
  sugerirTramite,
  type EntradaVentanilla,
  type Fiabilidad,
  type SugerenciaTramite,
} from "@/lib/ventanilla-permisos";
import { etiquetaOrganismo } from "@/lib/tramite-permiso";
import { territorioDe } from "@/lib/territorio";

export interface ContextoVentanilla {
  /** Municipio de la ficha (texto libre) y dirección, para localizarlo en el catálogo. */
  municipio: string;
  direccion?: string;
  /** Coordenadas de la ficha (si están ubicadas): deciden la comunidad autónoma y la provincia o isla. */
  latitud?: number | null;
  longitud?: number | null;
  /** Fecha prevista de rodaje (YYYY-MM-DD), si la hay. */
  fechaRodaje?: string;
  /** La ficha implica corte de calle o reserva de estacionamiento. */
  corteOEstacionamiento?: boolean;
  /** Aplica organismo y fecha límite a la ficha. Sin esta función solo se muestra la guía. */
  onAplicar?: (sugerencia: SugerenciaTramite) => void;
}

const claseFiabilidad: Record<Fiabilidad, string> = {
  documentado: "bg-[#e1f0e5] text-[#2c6b44]",
  orientativo: "bg-[#fbf0d2] text-[#8a6410]",
  generico: "bg-[#f1e3e0] text-[#9a4338]",
};

const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");
const rotuloMono = "font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500";

function Plazo({ titulo, plazo }: { titulo: string; plazo: EntradaVentanilla["plazos"]["viaPublica"] }) {
  const { t } = useIdioma();
  return (
    <div className="border border-[#D6D3D1]/70 bg-white p-3">
      <p className={rotuloMono}>{titulo}</p>
      <p className="mt-1 text-lg font-semibold text-[#14362B]">{plazo.dias === 0 ? t("Sin plazo propio") : `${plazo.dias} ${t("días hábiles")}`}</p>
      <span className={`mt-1 inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${claseFiabilidad[plazo.fiabilidad]}`}>{t(ETIQUETA_FIABILIDAD[plazo.fiabilidad])}</span>
      <p className="mt-1.5 text-[11px] leading-4 text-[#5D645B]">{plazo.fuente}</p>
    </div>
  );
}

function Ficha({ entrada, contexto, aplicada, onAplicar }: { entrada: EntradaVentanilla; contexto?: ContextoVentanilla; aplicada: boolean; onAplicar: (sugerencia: SugerenciaTramite) => void }) {
  const { t } = useIdioma();
  const [corte, setCorte] = useState(Boolean(contexto?.corteOEstacionamiento));
  const sugerencia = useMemo(() => sugerirTramite(entrada, { fechaRodaje: contexto?.fechaRodaje, corteOEstacionamiento: corte }), [entrada, contexto?.fechaRodaje, corte]);
  const sinEnlaceDeSede = !entrada.enlaces.some((enlace) => enlace.tipo === "sede");
  const puedeAplicar = Boolean(contexto?.onAplicar) && entrada.plazos.viaPublica.dias > 0;

  return (
    <article aria-label={entrada.nombre} className="space-y-4" data-ventanilla-ficha={entrada.id}>
      <header>
        <p className={rotuloMono}>{entrada.tipo === "organismo" ? t("Organismo") : entrada.tipo === "capital" ? t("Capital") : t("Municipio")}</p>
        <h3 className="mt-1 text-xl font-semibold text-[#14362B]">{entrada.nombre}</h3>
        <p className="mt-1 text-xs leading-5 text-[#31382f]">
          <span className="font-semibold">{t("Órgano tramitador")}:</span> {entrada.organo}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {entrada.enlaces.map((enlace) => (
          <a
            className="inline-flex min-h-10 items-center gap-1.5 border border-[#14362B]/30 bg-white px-3 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]"
            data-ventanilla-enlace={enlace.tipo}
            href={enlace.url}
            key={enlace.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t(enlace.etiqueta)} <ArrowUpRight aria-hidden="true" size={13} />
          </a>
        ))}
        {sinEnlaceDeSede && entrada.tipo !== "organismo" && (
          <a
            className="inline-flex min-h-10 items-center gap-1.5 border border-dashed border-[#D6D3D1] bg-white px-3 text-xs font-semibold text-[#5D645B] hover:bg-[#F4F1EA]"
            data-ventanilla-enlace="busqueda"
            href={enlaceBusquedaSede(entrada.nombre)}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t("Buscar su Sede Electrónica")} <ArrowUpRight aria-hidden="true" size={13} />
          </a>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Plazo plazo={entrada.plazos.viaPublica} titulo={t("Vía pública básica")} />
        <Plazo plazo={entrada.plazos.corteOEstacionamiento} titulo={t("Corte de calle / estacionamiento")} />
      </div>

      <section>
        <h4 className={rotuloMono}>{t("Requisitos habituales")}</h4>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-[#31382f]">
          {entrada.requisitos.map((requisito) => (
            <li key={requisito}>{requisito}</li>
          ))}
        </ul>
      </section>

      <section>
        <h4 className={rotuloMono}>{t("Notas prácticas")}</h4>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-[#31382f]">
          {entrada.notas.map((nota) => (
            <li key={nota}>{nota}</li>
          ))}
        </ul>
      </section>

      <p className="text-[11px] text-[#6B6962]">
        {t("Enlaces comprobados el")} {fechaCorta(FECHA_VERIFICACION)}. {t("Los plazos son orientativos: confirma siempre con el organismo.")}
      </p>

      {puedeAplicar && (
        <section className="border-l-4 border-[#14362B] bg-[#EEF3EF] p-3" data-ventanilla-aplicar="">
          <h4 className="text-xs font-semibold text-[#14362B]">{t("Aplicar a esta localización")}</h4>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[#31382f]">
            <input checked={corte} className="size-4 accent-[#14362B]" onChange={(evento) => setCorte(evento.target.checked)} type="checkbox" />
            {t("Hay corte de calle o reserva de estacionamiento")}
          </label>
          <p className="mt-2 text-xs leading-5 text-[#31382f]">
            {t("Organismo tramitador")}: <strong>{t(etiquetaOrganismo(sugerencia.organismo))}</strong>
            <br />
            {sugerencia.fechaLimite ? (
              <>
                {t("Fecha límite sugerida")}: <strong>{fechaCorta(sugerencia.fechaLimite)}</strong> ({sugerencia.dias} {t("días hábiles antes del rodaje")})
              </>
            ) : (
              t("Añade la fecha de rodaje de la ficha para calcular la fecha límite: de momento solo se aplicará el organismo.")
            )}
          </p>
          <button
            className="mt-2.5 inline-flex min-h-10 items-center gap-1.5 bg-[#14362B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F]"
            data-ventanilla-aplicar-boton=""
            onClick={() => onAplicar(sugerencia)}
            type="button"
          >
            {aplicada ? <Check aria-hidden="true" size={14} /> : <FileCheck2 aria-hidden="true" size={14} />} {aplicada ? t("Aplicado a la ficha") : t("Aplicar organismo y fecha límite")}
          </button>
        </section>
      )}
    </article>
  );
}

/** Ventana de la Ventanilla de Permisos. Con `contexto` abre directamente el municipio de la ficha. */
export function ModalVentanilla({ contexto, onCerrar }: { contexto?: ContextoVentanilla; onCerrar: () => void }) {
  const { t } = useIdioma();
  const resuelta = useMemo(() => (contexto ? resolverMunicipio(contexto.municipio, contexto.direccion) : null), [contexto]);
  const genericaDeFicha = useMemo(() => (contexto && !resuelta ? entradaGenerica(contexto.municipio) : null), [contexto, resuelta]);
  const [idElegido, setIdElegido] = useState<string>(resuelta?.id ?? (contexto ? "generico" : "madrid"));
  const [busqueda, setBusqueda] = useState("");
  // Comunidad autónoma (vacío = todas): la ventana reúne ya cinco comunidades.
  const [comunidadFiltro, setComunidadFiltro] = useState("");
  const [aplicada, setAplicada] = useState(false);

  useEffect(() => {
    // Captura: Escape cierra solo esta ventana y no la ficha o el formulario que haya debajo.
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", cerrar, true);
    return () => window.removeEventListener("keydown", cerrar, true);
  }, [onCerrar]);

  const grupos = useMemo(() => {
    const consulta = normalizarNombre(busqueda);
    return entradasPorComunidad()
      .filter((grupo) => !comunidadFiltro || grupo.comunidad.id === comunidadFiltro)
      .map((grupo) => ({ ...grupo, entradas: grupo.entradas.filter((entrada) => !consulta || normalizarNombre(`${entrada.nombre} ${entrada.alias?.join(" ") ?? ""} ${entrada.organo}`).includes(consulta)) }))
      .filter((grupo) => grupo.entradas.length > 0);
  }, [busqueda, comunidadFiltro]);
  const todasLasComunidades = useMemo(() => entradasPorComunidad().map((grupo) => grupo.comunidad), []);

  const entradaActiva = (idElegido === "generico" ? genericaDeFicha : grupos.flatMap((g) => g.entradas).find((e) => e.id === idElegido) ?? resuelta) ?? grupos[0]?.entradas[0] ?? null;
  const entradaDelContexto = Boolean(contexto) && (entradaActiva?.id === resuelta?.id || entradaActiva?.id === "generico");

  // Solo se monta tras una acción del usuario, así que document existe.
  return createPortal(
    <div
      aria-label={t("Ventanilla de Permisos")}
      aria-modal="true"
      className="locamad-no-print fixed inset-0 z-[3100] flex items-center justify-center bg-[#0E1A15]/55 p-3 backdrop-blur-[2px] sm:p-5"
      data-ventanilla=""
      onClick={onCerrar}
      role="dialog"
    >
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-[#F5F3EE] shadow-xl" onClick={(evento) => evento.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#D6D3D1]/70 bg-white px-5 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Solo equipo interno")}</p>
            <h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-[#14362B]">
              <Landmark aria-hidden="true" size={18} /> {t("Ventanilla de Permisos")}
            </h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-9 place-items-center rounded-full bg-[#F1F0EC] text-[#2B2F2A] hover:bg-[#E7E5E0]" onClick={onCerrar} type="button">
            <X size={17} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[17rem_1fr] md:overflow-hidden">
          <nav aria-label={t("Municipios y organismos")} className="max-h-56 overflow-y-auto border-b border-[#D6D3D1]/70 bg-[#FBFAF7] md:max-h-none md:border-b-0 md:border-r">
            <div className="sticky top-0 z-10 border-b border-[#D6D3D1]/50 bg-[#FBFAF7] p-2.5">
              <label className="relative block">
                <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                <input
                  aria-label={t("Buscar municipio u organismo")}
                  className="h-10 w-full border border-[#D6D3D1]/70 bg-white pl-8 pr-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]"
                  onChange={(evento) => setBusqueda(evento.target.value)}
                  placeholder={t("Buscar municipio u organismo")}
                  type="search"
                  value={busqueda}
                />
              </label>
              <select
                aria-label={t("Comunidad autónoma")}
                className="mt-2 h-10 w-full border border-[#D6D3D1]/70 bg-white px-2 text-sm text-[#111111] outline-none focus:border-[#14362B]"
                data-ventanilla-comunidad=""
                onChange={(evento) => setComunidadFiltro(evento.target.value)}
                value={comunidadFiltro}
              >
                <option value="">{t("Todas las comunidades")}</option>
                {todasLasComunidades.map((comunidad) => (
                  <option key={comunidad.id} value={comunidad.id}>
                    {t(comunidad.nombre)}
                  </option>
                ))}
              </select>
            </div>
            {genericaDeFicha && (
              <ul className="p-1.5">
                <li>
                  <button
                    aria-current={idElegido === "generico"}
                    className={`flex min-h-10 w-full items-center px-2.5 text-left text-xs font-semibold ${idElegido === "generico" ? "bg-[#14362B] text-white" : "text-[#31382f] hover:bg-[#F1F0EC]"}`}
                    onClick={() => setIdElegido("generico")}
                    type="button"
                  >
                    {genericaDeFicha.nombre} · {t("sin ficha todavía")}
                  </button>
                </li>
              </ul>
            )}
            {grupos.map((grupo) => (
              <section key={grupo.comunidad.id}>
                <h3 className="px-3 pb-1 pt-3 text-[9px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t(grupo.comunidad.nombre)}</h3>
                <ul className="px-1.5 pb-2">
                  {grupo.entradas.map((entrada) => {
                    const activa = entrada.id === entradaActiva?.id;
                    return (
                      <li key={entrada.id}>
                        <button
                          aria-current={activa}
                          className={`flex min-h-9 w-full items-center justify-between gap-2 px-2.5 text-left text-xs font-medium ${activa ? "bg-[#14362B] text-white" : "text-[#31382f] hover:bg-[#F1F0EC]"}`}
                          data-ventanilla-entrada={entrada.id}
                          onClick={() => {
                            setIdElegido(entrada.id);
                            setAplicada(false);
                          }}
                          type="button"
                        >
                          <span className="truncate">{entrada.nombre}</span>
                          {entrada.tipo === "organismo" && <span className={`shrink-0 text-[9px] uppercase tracking-wider ${activa ? "text-white/70" : "text-stone-400"}`}>{t("Organismo")}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {grupos.length === 0 && <p className="p-4 text-xs text-[#5D645B]">{t("Ningún municipio ni organismo coincide con la búsqueda.")}</p>}
          </nav>

          <div className="min-h-0 p-5 md:overflow-y-auto">
            {entradaActiva ? (
              <Ficha
                aplicada={aplicada}
                contexto={entradaDelContexto ? contexto : undefined}
                entrada={entradaActiva}
                key={entradaActiva.id}
                onAplicar={(sugerencia) => {
                  contexto?.onAplicar?.(sugerencia);
                  setAplicada(true);
                }}
              />
            ) : (
              <p className="text-sm text-[#5D645B]">{t("Elige un municipio u organismo.")}</p>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Botón contextual de la ficha o de una alerta de jornada: «Tramitar permiso en [Municipio]». Abre la guía del municipio de
 * la ficha (o, si aún no está en el catálogo, un perfil genérico con la búsqueda de su sede electrónica).
 */
export function BotonTramitarPermiso({ contexto, compacto = false }: { contexto: ContextoVentanilla; compacto?: boolean }) {
  const { t } = useIdioma();
  const [abierta, setAbierta] = useState(false);
  const entrada = resolverMunicipio(contexto.municipio, contexto.direccion);
  const territorio = territorioDe(contexto);
  const nombre = entrada && entrada.tipo !== "organismo" ? entrada.nombre : nombreMunicipioFicha(contexto.municipio) || (territorio && territorio.comunidad.id !== "madrid" ? territorio.unidad.nombre : "Madrid");
  return (
    <>
      <button
        className={`inline-flex items-center gap-1.5 border border-[#14362B]/30 bg-white font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA] ${compacto ? "min-h-8 px-2.5 text-[11px]" : "min-h-10 px-3.5 text-xs"}`}
        data-tramitar-permiso={entrada?.id ?? "generico"}
        onClick={() => setAbierta(true)}
        type="button"
      >
        <Landmark aria-hidden="true" size={compacto ? 12 : 14} /> {t("Tramitar permiso en")} {nombre}
      </button>
      {abierta && <ModalVentanilla contexto={contexto} onCerrar={() => setAbierta(false)} />}
    </>
  );
}
