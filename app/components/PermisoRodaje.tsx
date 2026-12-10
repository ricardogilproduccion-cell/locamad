"use client";

import { useId } from "react";
import { ArrowUpRight, CircleAlert, FileCheck2, FileText } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { BotonTramitarPermiso, type ContextoVentanilla } from "./VentanillaPermisos";
import { BotonFilmCommissions } from "./FilmCommissions";
import ChecklistDocumentacion from "./ChecklistDocumentacion";
import {
  accesosDeEntrada,
  cambiosDeSugerencia,
  enlaceBusquedaSede,
  enlaceSolicitud,
  nombreMunicipioFicha,
  organismosEspecialesSugeridos,
  resolverMunicipio,
} from "@/lib/ventanilla-permisos";
import { territorioDe } from "@/lib/territorio";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import {
  ESTADOS_TRAMITE,
  MAX_AYUNTAMIENTO,
  MAX_EXPEDIENTE,
  MAX_PLAZO_HABILES,
  ORGANISMOS_TRAMITE,
  cambiosDeTramite,
  conDocumento,
  conTramite,
  evaluarTramite,
  leerTramite,
  type NivelAlertaTramite,
} from "@/lib/tramite-permiso";
import { CLASE_SEMAFORO_EXPEDIENTE, ETIQUETA_SEMAFORO, PRESETS_PLAZO, evaluarExpediente } from "@/lib/expediente-plazos";
import { conCoste } from "@/lib/costes-localizacion";

const claseNivel: Record<NivelAlertaTramite, string> = {
  sin_datos: "bg-[#eceee9] text-[#31382f]",
  ok: "bg-[#e1f0e5] text-[#2c6b44]",
  pendiente: "bg-[#fbf0d2] text-[#8a6410]",
  urgente: "bg-[#f8e6cf] text-[#8a4a10]",
  vencido: "bg-[#f1e3e0] text-[#9a4338]",
};

/** Aviso corto de un permiso pendiente o fuera de plazo (nada si está concedido o sin datos). Solo equipo interno. */
export function InsigniaTramite({ tramite, compacta = false }: { tramite: unknown; compacta?: boolean }) {
  const { t } = useIdioma();
  const alerta = evaluarTramite(tramite);
  if (!alerta.requiereAtencion) return null;
  const estado = leerTramite(tramite).estado;
  const corto =
    estado === "denegado" ? "Permiso denegado" : alerta.nivel === "vencido" ? "Permiso fuera de plazo" : estado === "subsanacion" ? "Subsanación" : alerta.nivel === "urgente" ? "Permiso urgente" : "Permiso pendiente";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 font-mono text-[10px] font-semibold uppercase tracking-wider ${compacta ? "h-5" : "h-6"} ${claseNivel[alerta.nivel]}`}
      data-tramite-insignia={alerta.nivel}
      title={t(alerta.texto)}
    >
      <CircleAlert aria-hidden="true" size={compacta ? 10 : 12} /> {t(corto)}
    </span>
  );
}

const campo = "mt-1 h-10 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal normal-case tracking-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";
const rotulo = "block text-[11px] font-semibold text-[#31382f]";

/**
 * Gestor de permisos de rodaje: organismo tramitador, estado del trámite, expediente y fecha límite, con aviso visible si
 * está pendiente o fuera de plazo. SOLO equipo interno (el llamador no lo monta para invitados ni en vista de cliente).
 * Al editar guarda también permisoEstado y permisoFecha, para que insignias, tablero, jornadas y filtros sigan coherentes.
 */
export default function PermisoRodaje({
  gestion,
  onChange,
  editable,
  prefijo,
  ubicacion,
  onGenerarMemoria,
  plazoSugerido,
}: {
  gestion: Partial<GestionLocalizacion>;
  onChange: (cambios: Partial<GestionLocalizacion>) => void;
  editable: boolean;
  prefijo?: string;
  /** Municipio de la ficha: activa el botón «Tramitar permiso en [Municipio]» de la Ventanilla de Permisos. */
  ubicacion?: Pick<ContextoVentanilla, "municipio" | "direccion" | "latitud" | "longitud" | "fechaRodaje" | "corteOEstacionamiento" | "textoFicha">;
  /** Abre el generador de Memoria Técnica / Solicitud de esta ficha (documento interno: solo se pasa a equipo de gestión). */
  onGenerarMemoria?: () => void;
  /** Plazo orientativo según la tipología de la ficha, si no se anota otro. */
  plazoSugerido?: number;
}) {
  const { t } = useIdioma();
  const base = useId();
  const id = prefijo ?? base;
  const tramite = leerTramite(gestion.tramite);
  const alerta = evaluarTramite(tramite);
  const expediente = evaluarExpediente(tramite, gestion.fechaRodaje, undefined, plazoSugerido);
  const fechaLarga = (iso: string) => iso.split("-").reverse().join("/");
  const cambiar = (cambios: Parameters<typeof conTramite>[1]) => onChange(cambiosDeTramite(conTramite(tramite, cambios), gestion));
  const marcarDocumento = (documento: Parameters<typeof conDocumento>[1], marcado: boolean) => onChange(cambiosDeTramite(conDocumento(tramite, documento, marcado), gestion));

  // Detección inteligente (solo reglas sobre texto, sin red): accesos del municipio y organismos especiales que corresponden.
  const entradaMunicipio = ubicacion ? resolverMunicipio(ubicacion.municipio, ubicacion.direccion) : null;
  const accesos = entradaMunicipio ? accesosDeEntrada(entradaMunicipio) : null;
  const territorio = ubicacion ? territorioDe(ubicacion) : null;
  const sugerencias = ubicacion
    ? organismosEspecialesSugeridos({ texto: ubicacion.textoFicha, organismoElegido: tramite.organismo, comunidad: territorio?.comunidad.id, unidad: territorio?.unidad.id })
    : [];
  const claseAcceso = "inline-flex min-h-9 items-center gap-1.5 border border-[#14362B]/30 bg-white px-2.5 text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]";
  const rotuloAcceso = "font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-[#7D5A30]";

  return (
    <section aria-label={t("Expediente y plazos administrativos")} className="locamad-no-print border border-[#D6D3D1]/70 bg-white p-3.5" data-permiso-rodaje="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <FileCheck2 aria-hidden="true" size={13} /> {t("Expediente y plazos administrativos")}
        </h3>
        {alerta.nivel !== "sin_datos" && (
          <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${claseNivel[alerta.nivel]}`} data-nivel-tramite={alerta.nivel}>
            {tramite.estado === "denegado" ? t("Denegado") : alerta.nivel === "ok" ? t("Concedido") : alerta.nivel === "vencido" ? t("Fuera de plazo") : alerta.nivel === "urgente" ? t("Urgente") : t("Pendiente")}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] text-[#5D645B]">{t("Solo equipo interno: no aparece en el enlace de cliente, ni para invitados, ni en el Dossier de cliente.")}</p>

      {alerta.requiereAtencion && (
        <p className={`mt-2.5 flex items-start gap-1.5 border-l-4 px-2.5 py-2 text-xs font-semibold ${claseNivel[alerta.nivel]} ${alerta.nivel === "vencido" ? "border-[#9a4338]" : "border-[#b68a3a]"}`} data-aviso-tramite={alerta.nivel} role="status">
          <CircleAlert aria-hidden="true" className="mt-px shrink-0" size={14} /> {t(alerta.texto)}
        </p>
      )}

      <div className={`mt-2.5 px-2.5 py-2 ${CLASE_SEMAFORO_EXPEDIENTE[expediente.semaforo]}`} data-semaforo-expediente={expediente.semaforo} role="status">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em]">
            <i aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-current" />
            {t(ETIQUETA_SEMAFORO[expediente.semaforo])}
          </span>
          {expediente.diasHastaRodaje !== null && expediente.diasHastaRodaje >= 0 && (
            <span className="font-mono text-[11px] font-semibold">
              {expediente.diasHastaRodaje} {t("días hábiles hasta el rodaje")}
            </span>
          )}
        </p>
        <p className="mt-1 text-xs font-semibold">
          {t(expediente.texto)}
          {expediente.fecha && ` ${fechaLarga(expediente.fecha)}`}
        </p>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <label className={rotulo} htmlFor={`${id}-organismo`}>
          {t("Organismo tramitador")}
          <select className={campo} disabled={!editable} id={`${id}-organismo`} onChange={(evento) => cambiar({ organismo: evento.target.value })} value={tramite.organismo ?? ""}>
            <option value="">{t("Sin definir")}</option>
            {ORGANISMOS_TRAMITE.map((organismo) => (
              <option key={organismo.id} value={organismo.id}>
                {t(organismo.etiqueta)}
              </option>
            ))}
          </select>
        </label>
        <label className={rotulo} htmlFor={`${id}-ayuntamiento`}>
          {t("Ayuntamiento u oficina")}
          <input className={campo} disabled={!editable} id={`${id}-ayuntamiento`} maxLength={MAX_AYUNTAMIENTO} onChange={(evento) => cambiar({ ayuntamiento: evento.target.value })} placeholder={t("Distrito, concejalía o registro")} value={tramite.ayuntamiento ?? ""} />
        </label>
        <label className={rotulo} htmlFor={`${id}-presentacion`}>
          {t("Presentado en sede electrónica")}
          <input className={campo} disabled={!editable} id={`${id}-presentacion`} onChange={(evento) => cambiar({ fechaPresentacion: evento.target.value })} type="date" value={tramite.fechaPresentacion ?? ""} />
        </label>
        <label className={rotulo} htmlFor={`${id}-fecha`}>
          {t("Fecha límite de tramitación")}
          <input className={campo} disabled={!editable} id={`${id}-fecha`} onChange={(evento) => cambiar({ fechaLimite: evento.target.value })} type="date" value={tramite.fechaLimite ?? ""} />
        </label>
        <label className={`${rotulo} sm:col-span-2`} htmlFor={`${id}-expediente`}>
          {t("Referencia de expediente")}
          <input
            className={campo}
            disabled={!editable}
            id={`${id}-expediente`}
            maxLength={MAX_EXPEDIENTE}
            onChange={(evento) => cambiar({ expediente: evento.target.value })}
            placeholder={t("Nº de expediente o registro")}
            value={tramite.expediente ?? ""}
          />
        </label>
        <label className={rotulo} htmlFor={`${id}-plazo`}>
          {t("Plazo legal estimado (días hábiles)")}
          <input
            className={campo}
            disabled={!editable}
            id={`${id}-plazo`}
            inputMode="numeric"
            max={MAX_PLAZO_HABILES}
            min={1}
            onChange={(evento) => cambiar({ plazoHabiles: evento.target.value && String(Math.min(Number(evento.target.value), MAX_PLAZO_HABILES)) })}
            placeholder={plazoSugerido ? `${t("Orientativo")}: ${plazoSugerido}` : ""}
            type="number"
            value={tramite.plazoHabiles ?? ""}
          />
        </label>
        <label className={rotulo} htmlFor={`${id}-tasa`}>
          {t("Tasa municipal / ocupación (€)")}
          <input
            className={campo}
            disabled={!editable}
            id={`${id}-tasa`}
            inputMode="decimal"
            min={0}
            onChange={(evento) => onChange({ costes: conCoste(gestion.costes, "tasas", evento.target.value) })}
            step="any"
            type="number"
            value={gestion.costes?.tasas ?? ""}
          />
        </label>
        <div aria-label={t("Plazos orientativos")} className="flex flex-wrap gap-1.5 sm:col-span-2" role="group">
          {PRESETS_PLAZO.map((preset) => (
            <button
              aria-pressed={tramite.plazoHabiles === preset.dias}
              className={`min-h-9 rounded-full border px-3 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                tramite.plazoHabiles === preset.dias ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
              }`}
              data-preset-plazo={preset.dias}
              disabled={!editable}
              key={preset.dias}
              onClick={() => cambiar({ plazoHabiles: String(preset.dias) })}
              type="button"
            >
              {preset.dias} {t("días")} · {t(preset.etiqueta)}
            </button>
          ))}
        </div>
        <p className="text-[10px] leading-4 text-[#6B6962] sm:col-span-2">{t("Plazos orientativos: confirma el plazo real con la administración que tramita.")}</p>
      </div>

      {ubicacion && (
        <div className="mt-3 flex flex-wrap items-center gap-2" data-tramitar-contexto="">
          <BotonTramitarPermiso
            contexto={{
              ...ubicacion,
              onAplicar: editable ? (sugerencia) => cambiar(cambiosDeSugerencia(sugerencia)) : undefined,
              documentos: tramite.documentos ?? [],
              onDocumento: editable ? marcarDocumento : undefined,
            }}
          />
          <BotonFilmCommissions contexto={ubicacion} />
        </div>
      )}

      {ubicacion && (
        <div className="mt-3 space-y-2.5 border-t border-[#D6D3D1]/60 pt-3" data-permisos-accesos="">
          <div className="grid gap-2.5 sm:grid-cols-2" data-permisos-municipio={entradaMunicipio?.id ?? "generico"}>
            <div>
              <p className={rotuloAcceso}>{t("Film Office / Atención a rodajes")}</p>
              {accesos?.filmOffice ? (
                <>
                  <a className={`mt-1 ${claseAcceso}`} data-acceso-film-office="" href={accesos.filmOffice.url} rel="noopener noreferrer" target="_blank">
                    {t(accesos.filmOffice.etiqueta)} <ArrowUpRight aria-hidden="true" size={12} />
                  </a>
                  {!accesos.filmOffice.propia && <p className="mt-1 text-[10px] leading-4 text-[#8a6410]">{t("Sin film office municipal propia")}</p>}
                </>
              ) : (
                <p className="mt-1 text-[11px] leading-4 text-[#5D645B]">{t("Sin film office municipal conocida: consulta la web del Ayuntamiento.")}</p>
              )}
            </div>
            <div>
              <p className={rotuloAcceso}>{t("Formulario / Sede Electrónica de Permisos")}</p>
              {accesos?.sede ? (
                <a className={`mt-1 ${claseAcceso}`} data-acceso-sede="" href={accesos.sede.url} rel="noopener noreferrer" target="_blank">
                  {t(accesos.sede.etiqueta)} <ArrowUpRight aria-hidden="true" size={12} />
                </a>
              ) : (
                <a className={`mt-1 ${claseAcceso} border-dashed`} data-acceso-sede="busqueda" href={enlaceBusquedaSede(entradaMunicipio?.nombre ?? (nombreMunicipioFicha(ubicacion.municipio) || "Madrid"))} rel="noopener noreferrer" target="_blank">
                  {t("Buscar su Sede Electrónica")} <ArrowUpRight aria-hidden="true" size={12} />
                </a>
              )}
            </div>
          </div>

          {sugerencias.map((sugerencia) => (
            <div className="border-l-4 border-[#b68a3a] bg-[#FBF6E8] p-2.5" data-organismo-sugerido={sugerencia.titular} key={sugerencia.titular}>
              <p className="text-xs font-semibold text-[#14362B]">
                {t("Organismo especial sugerido")}: {t(sugerencia.etiqueta)}
              </p>
              <p className="mt-0.5 text-[11px] leading-4 text-[#5D645B]">
                {sugerencia.origen === "ficha" ? `${t("Detectado en la ficha")}: «${sugerencia.palabra}»` : t("Según el organismo elegido en el selector")}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {sugerencia.entradas.map((entrada) => {
                  const enlace = enlaceSolicitud(entrada);
                  return enlace ? (
                    <a className={claseAcceso} data-organismo-sugerido-enlace={entrada.id} href={enlace.url} key={entrada.id} rel="noopener noreferrer" target="_blank">
                      {entrada.nombre} <ArrowUpRight aria-hidden="true" size={12} />
                    </a>
                  ) : null;
                })}
              </div>
              {editable && sugerencia.entradas[0] && tramite.organismo !== sugerencia.entradas[0].organismoTramite && (
                <button
                  className="mt-1.5 text-[11px] font-semibold text-[#14362B] underline decoration-[#14362B]/30 underline-offset-2"
                  data-organismo-sugerido-aplicar={sugerencia.titular}
                  onClick={() => cambiar({ organismo: sugerencia.entradas[0].organismoTramite })}
                  type="button"
                >
                  {t("Usar como organismo tramitador")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div aria-label={t("Estado del permiso")} className="mt-3 flex flex-wrap gap-1.5" role="group">
        {ESTADOS_TRAMITE.map((estado) => {
          const activo = tramite.estado === estado.id;
          return (
            <button
              aria-pressed={activo}
              className={`min-h-11 sm:min-h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                activo ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
              }`}
              data-estado-tramite={estado.id}
              disabled={!editable}
              key={estado.id}
              onClick={() => cambiar({ estado: activo ? "" : estado.id })}
              type="button"
            >
              {t(estado.etiqueta)}
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        <ChecklistDocumentacion deshabilitado={!editable} marcados={tramite.documentos ?? []} onCambiar={marcarDocumento} />
      </div>

      {onGenerarMemoria && (
        <div className="mt-3 border-t border-[#e5e8e1] pt-3">
          <button
            className="inline-flex min-h-10 items-center gap-2 bg-[#14362B] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0E271F] sm:min-h-9"
            data-generar-memoria=""
            onClick={onGenerarMemoria}
            type="button"
          >
            <FileText aria-hidden="true" size={14} /> {t("Generar Memoria Técnica / Solicitud")}
          </button>
          <p className="mt-1.5 text-[11px] text-[#5D645B]">{t("Borrador con los datos de la ficha, editable y descargable en PDF. Para tramitar el permiso con el organismo.")}</p>
        </div>
      )}
    </section>
  );
}
