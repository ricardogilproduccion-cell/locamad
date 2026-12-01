"use client";

import { Copy, Mail, MessageCircle, Phone } from "lucide-react";
import { SEGUROS_RC, parseImporte, type GestionLocalizacion } from "@/lib/gestion-localizacion";
import {
  PERMISO_ESTADOS,
  PERMISO_TIPOS,
  ROLES_CONTACTO,
  TARIFA_UNIDADES,
  emailPrincipal,
  enlaceLlamada,
  enlaceWhatsApp,
  mensajeContacto,
  permisoEstadoValido,
  telefonoPrincipal,
  type PermisoEstado,
  type PermisoTipo,
  type TarifaEstado,
  type TarifaUnidad,
} from "@/lib/propiedad-permisos";
import { useIdioma } from "./IdiomaContexto";

type Gestion = Partial<GestionLocalizacion>;

/** Insignia editorial del estado del permiso (colores propios, legibles en claro y en Sala Oscura). */
export function InsigniaPermiso({ estado, compacta = false }: { estado: unknown; compacta?: boolean }) {
  const { t } = useIdioma();
  const valido = permisoEstadoValido(estado);
  const etiqueta = PERMISO_ESTADOS.find(([id]) => id === valido)?.[1];
  return (
    <span className={`insignia-permiso ${compacta ? "insignia-permiso-compacta" : ""}`} data-estado={valido ?? "SIN"}>
      {t("Permiso")} · {t(etiqueta ?? "Sin registrar")}
    </span>
  );
}

const claseAccion =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-[#14362B]/20 bg-white px-3 text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]";

interface PropsAcciones {
  nombre: string;
  rol?: string | null;
  telefono: string;
  email: string;
  titulo: string;
  direccion: string;
  onCopiado: (mensaje: string) => void;
}

/** Llamar, WhatsApp con mensaje prellenado, correo y copiar los datos del contacto. */
export function AccionesContacto({ nombre, rol, telefono, email, titulo, direccion, onCopiado }: PropsAcciones) {
  const { t } = useIdioma();
  const llamada = enlaceLlamada(telefono);
  const whatsapp = enlaceWhatsApp(telefono, mensajeContacto(nombre, titulo, direccion));
  if (!nombre && !telefono && !email) return null;
  const copiar = () => {
    const texto = [
      [nombre, rol].filter(Boolean).join(" · "),
      telefono && `${t("Teléfono")}: ${telefono}`,
      email && `Email: ${email}`,
      `${titulo}${direccion ? ` — ${direccion}` : ""}`,
    ]
      .filter(Boolean)
      .join("\n");
    void navigator.clipboard?.writeText(texto).then(
      () => onCopiado("Datos de contacto copiados al portapapeles."),
      () => onCopiado("No se pudo copiar al portapapeles."),
    );
  };
  return (
    <div className="locamad-no-print mt-2.5 flex flex-wrap gap-1.5">
      {llamada && (
        <a className={claseAccion} href={llamada}>
          <Phone size={12} /> {t("Llamar")}
        </a>
      )}
      {whatsapp && (
        <a className={claseAccion} href={whatsapp} rel="noreferrer" target="_blank">
          <MessageCircle size={12} /> WhatsApp
        </a>
      )}
      {email && (
        <a className={claseAccion} href={`mailto:${email}?subject=${encodeURIComponent(`Localización: ${titulo}`)}`}>
          <Mail size={12} /> Email
        </a>
      )}
      <button className={claseAccion} onClick={copiar} type="button">
        <Copy size={12} /> {t("Copiar datos")}
      </button>
    </div>
  );
}

interface PropsCampos {
  valor: Gestion;
  onChange: (cambios: Gestion) => void;
  /** Evita ids repetidos cuando la ficha y el formulario están abiertos a la vez. */
  prefijo: string;
}

const claseCampo = "mt-1 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 py-1.5 text-xs text-[#111111] outline-none focus:border-[#14362B]";
const claseEtiqueta = "block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6B6962]";
const claseGrupo = "col-span-2 mt-2 border-b border-[#D6D3D1]/50 pb-1 font-serif text-sm text-[#14362B]";

/** Campos de contacto, condiciones económicas y permisos (los usan la ficha y el formulario de edición). */
export function CamposPropiedadPermisos({ valor, onChange, prefijo }: PropsCampos) {
  const { t } = useIdioma();
  const unidad: TarifaUnidad = valor.tarifaUnidad ?? "jornada";
  // La tarifa por jornada es la que usa el presupuesto; las de hora o bloque van aparte para no mezclarlas.
  const claveImporte = unidad === "jornada" ? "tarifaRodaje" : "tarifaOtra";
  const texto = (clave: "contacto" | "contactoRol" | "telefono" | "email" | "horario" | "permisoNota", extra: Record<string, string | number>) => (
    <input className={claseCampo} maxLength={200} onChange={(event) => onChange({ [clave]: event.target.value })} value={valor[clave] ?? ""} {...extra} />
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      <p className={claseGrupo}>{t("Contacto principal")}</p>
      <label className={`col-span-2 sm:col-span-1 ${claseEtiqueta}`}>
        {t("Nombre")}
        {texto("contacto", { placeholder: t("Nombre del responsable") })}
      </label>
      <label className={`col-span-2 sm:col-span-1 ${claseEtiqueta}`}>
        {t("Rol / relación")}
        {texto("contactoRol", { list: `${prefijo}-roles`, placeholder: t("Propietario, administrador…") })}
        <datalist id={`${prefijo}-roles`}>
          {ROLES_CONTACTO.map((rol) => (
            <option key={rol} value={t(rol)} />
          ))}
        </datalist>
      </label>
      <label className={`col-span-2 sm:col-span-1 ${claseEtiqueta}`}>
        {t("Teléfono")}
        {texto("telefono", { inputMode: "tel", placeholder: "600 000 000" })}
      </label>
      <label className={`col-span-2 sm:col-span-1 ${claseEtiqueta}`}>
        {t("Correo electrónico")}
        {texto("email", { type: "email", placeholder: "nombre@correo.es" })}
      </label>

      <p className={claseGrupo}>{t("Condiciones económicas y contratación")}</p>
      <label className={claseEtiqueta}>
        {t("Facturación")}
        <select className={claseCampo} onChange={(event) => onChange({ tarifaUnidad: event.target.value as TarifaUnidad })} value={unidad}>
          {TARIFA_UNIDADES.map(([id, etiqueta]) => (
            <option key={id} value={id}>
              {t(etiqueta)}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        {t("Tipo de tarifa")}
        <select className={claseCampo} onChange={(event) => onChange({ tarifaEstado: event.target.value as TarifaEstado })} value={valor.tarifaEstado ?? "orientativa"}>
          <option value="orientativa">{t("Orientativa")}</option>
          <option value="acordada">{t("Acordada")}</option>
        </select>
      </label>
      <label className={claseEtiqueta}>
        {t("Tarifa de rodaje")} (€)
        <input
          className={claseCampo}
          inputMode="decimal"
          min={0}
          onChange={(event) => onChange({ [claveImporte]: event.target.value })}
          step="any"
          type="number"
          value={valor[claveImporte] ?? ""}
        />
      </label>
      <label className={claseEtiqueta}>
        {t("Montaje / desmontaje (€/día)")}
        <span className="flex gap-1">
          <input className={claseCampo} inputMode="decimal" min={0} onChange={(event) => onChange({ tarifaMontaje: event.target.value })} step="any" type="number" value={valor.tarifaMontaje ?? ""} />
          <button
            className="mt-1 shrink-0 rounded-lg border border-[#14362B]/25 px-2 text-[10px] font-semibold text-[#14362B] disabled:opacity-40"
            disabled={unidad !== "jornada" || parseImporte(valor.tarifaRodaje) === null}
            onClick={() => {
              const rodaje = parseImporte(valor.tarifaRodaje);
              if (rodaje !== null) onChange({ tarifaMontaje: String(rodaje / 2) });
            }}
            title={t("Rellena la tarifa de montaje con el 50% de la de rodaje")}
            type="button"
          >
            50%
          </button>
        </span>
      </label>
      <label className={claseEtiqueta}>
        {t("Seguro de RC mínimo exigido")}
        <select className={claseCampo} onChange={(event) => onChange({ seguro: event.target.value })} value={valor.seguro ?? SEGUROS_RC[0]}>
          {SEGUROS_RC.map((seguro) => (
            <option key={seguro} value={seguro}>
              {seguro}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        {t("Horario de carga/descarga o ruido")}
        {texto("horario", { placeholder: "8:00-20:00" })}
      </label>
      <label className={`col-span-2 ${claseEtiqueta}`}>
        {t("Condiciones de acceso, fianza y seguro")}
        <textarea className={`${claseCampo} min-h-14 resize-y`} maxLength={1000} onChange={(event) => onChange({ condicionesAcceso: event.target.value })} value={valor.condicionesAcceso ?? ""} />
      </label>
      <label className={`col-span-2 ${claseEtiqueta}`}>
        {t("Notas de negociación")}
        <textarea className={`${claseCampo} min-h-14 resize-y`} maxLength={1000} onChange={(event) => onChange({ notasNegociacion: event.target.value })} value={valor.notasNegociacion ?? ""} />
      </label>

      <p className={claseGrupo}>{t("Estado de permisos")}</p>
      <label className={claseEtiqueta}>
        {t("Tipo de permiso")}
        <select className={claseCampo} onChange={(event) => onChange({ permisoTipo: event.target.value as PermisoTipo | "" })} value={valor.permisoTipo ?? ""}>
          <option value="">{t("Sin registrar")}</option>
          {PERMISO_TIPOS.map(([id, etiqueta]) => (
            <option key={id} value={id}>
              {t(etiqueta)}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        {t("Estado")}
        <select className={claseCampo} onChange={(event) => onChange({ permisoEstado: event.target.value as PermisoEstado | "" })} value={valor.permisoEstado ?? ""}>
          <option value="">{t("Sin registrar")}</option>
          {PERMISO_ESTADOS.map(([id, etiqueta]) => (
            <option key={id} value={id}>
              {t(etiqueta)}
            </option>
          ))}
        </select>
      </label>
      <label className={claseEtiqueta}>
        {t("Fecha de seguimiento")}
        <input className={claseCampo} onChange={(event) => onChange({ permisoFecha: event.target.value })} type="date" value={valor.permisoFecha ?? ""} />
      </label>
      <label className={claseEtiqueta}>
        {t("Nota de seguimiento")}
        {texto("permisoNota", { placeholder: t("Nº de registro, a quién reclamar…") })}
      </label>
    </div>
  );
}

/** Línea de resumen del permiso: insignia, tipo y seguimiento. */
export function ResumenPermiso({ gestion }: { gestion: Gestion }) {
  const { t, locale } = useIdioma();
  const tipo = PERMISO_TIPOS.find(([id]) => id === gestion.permisoTipo)?.[1];
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(gestion.permisoFecha ?? "")
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${gestion.permisoFecha}T12:00:00Z`))
    : "";
  const seguimiento = [fecha, gestion.permisoNota?.trim()].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B6962]">
      <InsigniaPermiso estado={gestion.permisoEstado} />
      {tipo && <span className="font-semibold">{t(tipo)}</span>}
      {seguimiento && <span>{seguimiento}</span>}
    </div>
  );
}

/** Bloque de la ficha: resumen con acciones rápidas y, debajo, los campos editables. */
export default function BloquePropiedadPermisos({
  gestion,
  onChange,
  titulo,
  direccion,
  onCopiado,
  soloConsulta = false,
}: {
  /** Roles sin gestión: sin tarifas ni condiciones, y sin editar. */
  soloConsulta?: boolean;
  gestion: Gestion;
  onChange: (cambios: Gestion) => void;
  titulo: string;
  direccion: string;
  onCopiado: (mensaje: string) => void;
}) {
  const { t } = useIdioma();
  const nombre = gestion.contacto?.trim() ?? "";
  const rol = gestion.contactoRol?.trim() ?? "";
  const telefono = telefonoPrincipal(gestion);
  const email = emailPrincipal(gestion);
  const unidad = gestion.tarifaUnidad ?? "jornada";
  const importe = parseImporte(unidad === "jornada" ? gestion.tarifaRodaje : gestion.tarifaOtra);
  const etiquetaUnidad = unidad === "jornada" ? t("jornada") : unidad === "hora" ? t("hora") : t("bloque");
  return (
    <div className="mt-3">
      <div className="rounded-xl border border-[#D6D3D1]/70 bg-white p-3.5">
        <ResumenPermiso gestion={gestion} />
        <p className="mt-3 font-serif text-lg leading-tight text-[#14362B]">{nombre || t("Sin contacto principal")}</p>
        {(rol || telefono || email) && <p className="mt-0.5 text-xs text-[#6B6962]">{[rol, telefono, email].filter(Boolean).join(" · ")}</p>}
        {importe !== null && !soloConsulta && (
          <p className="mt-1.5 text-xs font-semibold text-[#2B2F2A]">
            {new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(importe)} / {etiquetaUnidad} · {t(gestion.tarifaEstado === "acordada" ? "Acordada" : "Orientativa")}
          </p>
        )}
        <AccionesContacto direccion={direccion} email={email} nombre={nombre} onCopiado={onCopiado} rol={rol} telefono={telefono} titulo={titulo} />
      </div>
      {!soloConsulta && (
        <details className="locamad-no-print mt-3" open={!nombre && !telefono && !gestion.permisoEstado}>
          <summary className="cursor-pointer text-xs font-semibold text-[#14362B]">{t("Editar contacto, tarifas y permisos")}</summary>
          <div className="mt-3">
            <CamposPropiedadPermisos onChange={onChange} prefijo="ficha" valor={gestion} />
          </div>
        </details>
      )}
    </div>
  );
}
