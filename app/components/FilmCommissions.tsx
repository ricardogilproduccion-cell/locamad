"use client";

// Directorio de Film Commissions: organismos oficiales por comunidad autónoma, con territorio, ámbito, puntos clave y enlace
// oficial. SOLO equipo interno: quien lo monta es responsable de no mostrarlo en ?vista=cliente, a invitados ni en el Dossier de
// cliente (hay una prueba que lo vigila).
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Clapperboard, Search, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import {
  ETIQUETA_AMBITO,
  ETIQUETA_PUNTO,
  FECHA_VERIFICACION_FC,
  filmCommissionsDeFicha,
  filmCommissionsPorComunidad,
  type FilmCommission,
} from "@/lib/film-commissions";
import { etiquetaTerritorio, territorioDe, type DatosTerritorio } from "@/lib/territorio";

const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");
const rotuloMono = "font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500";

const claseEnlace = "inline-flex min-h-10 items-center gap-1.5 border border-[#14362B]/30 bg-white px-3 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]";

const claseAmbito: Record<FilmCommission["ambito"], string> = {
  autonomico: "bg-[#e1f0e5] text-[#2c6b44]",
  provincial: "bg-[#e6ecf4] text-[#2d4f7c]",
  insular: "bg-[#e6ecf4] text-[#2d4f7c]",
  municipal: "bg-[#fbf0d2] text-[#8a6410]",
};

function Tarjeta({ fc, destacada = false }: { fc: FilmCommission; destacada?: boolean }) {
  const { t } = useIdioma();
  return (
    <article
      aria-label={fc.nombre}
      className={`border bg-white p-4 ${destacada ? "border-[#14362B]/60" : "border-[#D6D3D1]/70"}`}
      data-film-commission={fc.id}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-base font-semibold text-[#14362B]">{fc.nombre}</h4>
          <p className="mt-0.5 text-xs text-[#5D645B]">
            <span className="font-semibold">{t("Territorio")}:</span> {t(fc.territorio)}
          </p>
        </div>
        <span className={`shrink-0 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${claseAmbito[fc.ambito]}`} data-film-commission-ambito={fc.ambito}>
          {t(ETIQUETA_AMBITO[fc.ambito])}
        </span>
      </header>
      <ul className="mt-3 space-y-1.5">
        {fc.puntos.map((punto) => (
          <li className="flex gap-2 text-xs leading-5 text-[#31382f]" key={`${punto.tipo}-${punto.texto}`}>
            <span className="mt-0.5 w-[6.2rem] shrink-0 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-[#7D5A30]">{t(ETIQUETA_PUNTO[punto.tipo])}</span>
            <span>{t(punto.texto)}</span>
          </li>
        ))}
      </ul>
      {fc.permisos ? (
        // Dos acciones distintas: la oficina que asesora y la sede donde se presenta la solicitud.
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2" data-film-commission-acciones="">
          <div>
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-[#7D5A30]">{t("Film Office / Atención a rodajes")}</p>
            <a className={`mt-1 ${claseEnlace}`} data-film-commission-enlace="" href={fc.enlace.url} rel="noopener noreferrer" target="_blank">
              {fc.filmOffice ? t("Ir a la Film Office") : t("Atención a rodajes (web municipal)")} <ArrowUpRight aria-hidden="true" size={13} />
            </a>
            {fc.filmOffice === false && <p className="mt-1 text-[10px] leading-4 text-[#8a6410]">{t("Sin film office municipal propia")}</p>}
          </div>
          <div>
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-[#7D5A30]">{t("Formulario / Sede Electrónica de Permisos")}</p>
            <a className={`mt-1 ${claseEnlace}`} data-film-commission-permisos="" href={fc.permisos.url} rel="noopener noreferrer" target="_blank">
              {t("Abrir la sede de permisos")} <ArrowUpRight aria-hidden="true" size={13} />
            </a>
          </div>
        </div>
      ) : (
        <a className={`mt-3 ${claseEnlace}`} data-film-commission-enlace="" href={fc.enlace.url} rel="noopener noreferrer" target="_blank">
          {fc.enlaceDeRed ? t("Ver en la red de film offices") : t("Web oficial")} <ArrowUpRight aria-hidden="true" size={13} />
        </a>
      )}
      {fc.contacto && (
        <p className="mt-2.5 text-[11px] leading-4 text-[#5D645B]" data-film-commission-contacto="">
          <span className="font-semibold">{t("Contacto")}:</span> {fc.contacto.departamento} · {fc.contacto.telefono}
          {fc.contacto.email && (
            <>
              {" · "}
              <a className="underline decoration-[#14362B]/30 underline-offset-2 hover:text-[#14362B]" href={`mailto:${fc.contacto.email}`}>
                {fc.contacto.email}
              </a>
            </>
          )}
        </p>
      )}
      {fc.normativa && (
        <a className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#14362B] underline decoration-[#14362B]/30 underline-offset-2" data-film-commission-normativa="" href={fc.normativa.url} rel="noopener noreferrer" target="_blank">
          {t(fc.normativa.etiqueta)} <ArrowUpRight aria-hidden="true" size={11} />
        </a>
      )}
    </article>
  );
}

/** Ventana del directorio de Film Commissions. Con `contexto` abre filtrada por la comunidad de la ficha. */
export function ModalFilmCommissions({ contexto, onCerrar }: { contexto?: DatosTerritorio; onCerrar: () => void }) {
  const { t } = useIdioma();
  const territorioFicha = useMemo(() => (contexto ? territorioDe(contexto) : null), [contexto]);
  const deLaFicha = useMemo(() => (contexto ? filmCommissionsDeFicha(contexto) : []), [contexto]);
  const [busqueda, setBusqueda] = useState("");
  const [comunidadFiltro, setComunidadFiltro] = useState<string>(territorioFicha?.comunidad.id ?? "");

  useEffect(() => {
    // Captura: Escape cierra solo esta ventana y no la ficha que haya debajo.
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", cerrar, true);
    return () => window.removeEventListener("keydown", cerrar, true);
  }, [onCerrar]);

  const todos = useMemo(() => filmCommissionsPorComunidad(), []);
  const grupos = useMemo(() => {
    const consulta = busqueda
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
    return todos
      .filter((grupo) => !comunidadFiltro || grupo.comunidad.id === comunidadFiltro)
      .map((grupo) => ({
        ...grupo,
        entradas: grupo.entradas.filter(
          (fc) =>
            !consulta ||
            `${fc.nombre} ${fc.territorio} ${fc.municipios?.join(" ") ?? ""} ${fc.contacto?.departamento ?? ""} ${fc.puntos.map((punto) => punto.texto).join(" ")}`
              .normalize("NFD")
              .replace(/[̀-ͯ]/g, "")
              .toLowerCase()
              .includes(consulta),
        ),
      }))
      .filter((grupo) => grupo.entradas.length > 0);
  }, [todos, busqueda, comunidadFiltro]);

  return createPortal(
    <div
      aria-label={t("Film Commissions")}
      aria-modal="true"
      className="locamad-no-print fixed inset-0 z-[3100] flex items-center justify-center bg-[#0E1A15]/55 p-3 backdrop-blur-[2px] sm:p-5"
      data-film-commissions=""
      onClick={onCerrar}
      role="dialog"
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D6D3D1]/70 bg-[#F5F3EE] shadow-xl" onClick={(evento) => evento.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#D6D3D1]/70 bg-white px-5 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]">{t("Solo equipo interno")}</p>
            <h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-[#14362B]">
              <Clapperboard aria-hidden="true" size={18} /> {t("Film Commissions")}
            </h2>
          </div>
          <button aria-label={t("Cerrar")} className="grid size-9 place-items-center rounded-full bg-[#F1F0EC] text-[#2B2F2A] hover:bg-[#E7E5E0]" onClick={onCerrar} type="button">
            <X size={17} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {contexto && (
            <section className="border-l-4 border-[#14362B] bg-[#EEF3EF] p-3" data-film-commissions-ficha="">
              <h3 className="text-xs font-semibold text-[#14362B]">
                {territorioFicha ? `${t("Para esta localización")} · ${t(etiquetaTerritorio(territorioFicha))}` : t("Para esta localización")}
              </h3>
              {deLaFicha.length > 0 ? (
                <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                  {deLaFicha.map((fc) => (
                    <Tarjeta destacada fc={fc} key={fc.id} />
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs leading-5 text-[#31382f]">{t("Esta localización está fuera de las comunidades del directorio. Consulta el directorio completo.")}</p>
              )}
            </section>
          )}

          <div className="flex flex-wrap gap-2">
            <label className="relative block min-w-[12rem] flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
              <input
                aria-label={t("Buscar film commission")}
                className="h-10 w-full border border-[#D6D3D1]/70 bg-white pl-8 pr-2.5 text-sm text-[#111111] outline-none focus:border-[#14362B]"
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder={t("Buscar film commission")}
                type="search"
                value={busqueda}
              />
            </label>
            <select
              aria-label={t("Comunidad autónoma")}
              className="h-10 min-w-[12rem] border border-[#D6D3D1]/70 bg-white px-2 text-sm text-[#111111] outline-none focus:border-[#14362B]"
              data-film-commissions-comunidad=""
              onChange={(evento) => setComunidadFiltro(evento.target.value)}
              value={comunidadFiltro}
            >
              <option value="">{t("Todas las comunidades")}</option>
              {todos.map((grupo) => (
                <option key={grupo.comunidad.id} value={grupo.comunidad.id}>
                  {t(grupo.comunidad.nombre)}
                </option>
              ))}
            </select>
          </div>

          {grupos.map((grupo) => (
            <section data-film-commissions-grupo={grupo.comunidad.id} key={grupo.comunidad.id}>
              <h3 className={rotuloMono}>{t(grupo.comunidad.nombre)}</h3>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                {grupo.entradas.map((fc) => (
                  <Tarjeta fc={fc} key={fc.id} />
                ))}
              </div>
            </section>
          ))}
          {grupos.length === 0 && <p className="text-sm text-[#5D645B]">{t("Ninguna film commission coincide con la búsqueda.")}</p>}

          <p className="text-[11px] leading-4 text-[#6B6962]">
            {t("Enlaces comprobados el")} {fechaCorta(FECHA_VERIFICACION_FC)}. {t("Los incentivos fiscales y los plazos cambian: confirma su vigencia con la oficina antes de presupuestar.")}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Botón contextual de la ficha: abre el directorio con las film commissions de su comunidad, provincia o isla. */
export function BotonFilmCommissions({ contexto, compacto = false }: { contexto: DatosTerritorio; compacto?: boolean }) {
  const { t } = useIdioma();
  const [abierta, setAbierta] = useState(false);
  const territorio = territorioDe(contexto);
  if (!territorio) return null;
  return (
    <>
      <button
        className={`inline-flex items-center gap-1.5 border border-[#14362B]/30 bg-white font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA] ${compacto ? "min-h-8 px-2.5 text-[11px]" : "min-h-10 px-3.5 text-xs"}`}
        data-boton-film-commissions={territorio.comunidad.id}
        onClick={() => setAbierta(true)}
        type="button"
      >
        <Clapperboard aria-hidden="true" size={compacto ? 12 : 14} /> {t("Film Commissions de")} {territorio.comunidad.corto}
      </button>
      {abierta && <ModalFilmCommissions contexto={contexto} onCerrar={() => setAbierta(false)} />}
    </>
  );
}
