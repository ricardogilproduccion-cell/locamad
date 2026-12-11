"use client";

import { Building2, Check, CircleAlert, Minus, ShieldAlert, Truck, X, Zap } from "lucide-react";
import { diagnosticoEntorno } from "@/lib/entorno-rodaje";
import { calcularPlazo, CLASE_ESTADO_PLAZO, DIAS_PLAZO, ETIQUETA_ESTADO_PLAZO } from "@/lib/plazos-tramitacion";
import { ETIQUETA_NIVEL, evaluarPreparacion, type ResultadoPreparacion } from "@/lib/preparacion";
import { alertasLogisticas, type LocalizacionJornada } from "@/lib/jornada";
import { permisoResuelto } from "@/lib/tramite-permiso";
import { useIdioma } from "./IdiomaContexto";

const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");

const ESTADOS: Record<string, { etiqueta: string; clase: string }> = {
  PROPUESTA: { etiqueta: "Propuesta", clase: "bg-[#fbf0d2] text-[#8a6410]" },
  PENDIENTE: { etiqueta: "En gestión", clase: "bg-[#e0ecf8] text-[#1f5c93]" },
  APROBADA: { etiqueta: "Aprobada", clase: "bg-[#e1f0e5] text-[#2c6b44]" },
  CONTRATADA: { etiqueta: "Contratada", clase: "bg-[#e1f0e5] text-[#2c6b44]" },
  DESCARTADA: { etiqueta: "Descartada", clase: "bg-[#f1e3e0] text-[#9a4338]" },
};

/** Preparación de una localización para una jornada; null si no hay datos operativos (invitados, vista de cliente). */
export function preparacionDe(loc: LocalizacionJornada | null, fechaJornada?: string | null): ResultadoPreparacion | null {
  const o = loc?.operativa;
  if (!loc || !o) return null;
  return evaluarPreparacion({ ...o, permisoEstado: loc.permisoEstado, fechaJornada });
}

/** Estado de la localización en el proyecto, con su color. */
export function InsigniaEstado({ estado }: { estado: string }) {
  const { t } = useIdioma();
  const datos = ESTADOS[estado] ?? { etiqueta: estado, clase: "bg-[#f0f2ed] text-[#5d675b]" };
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider ${datos.clase}`}>{t(datos.etiqueta)}</span>;
}

/** Nivel de preparación: medidor, etiqueta y, desplegable, qué está resuelto y qué falta. */
export function IndicadorPreparacion({ resultado }: { resultado: ResultadoPreparacion }) {
  const { t } = useIdioma();
  return (
    <details className="prep" data-nivel={resultado.nivel}>
      <summary>
        <span aria-hidden="true" className="prep-medidor">
          {Array.from({ length: resultado.total }, (_, i) => (
            <i data-lleno={i < resultado.hechos} key={i} />
          ))}
        </span>
        <span className="prep-nivel">{t(ETIQUETA_NIVEL[resultado.nivel])}</span>
        <span className="prep-cuenta">
          {resultado.hechos}/{resultado.total}
        </span>
      </summary>
      <ul className="prep-lista">
        {resultado.items.map((item) => (
          <li data-estado={item.estado} key={item.id}>
            {item.estado === "ok" ? <Check aria-hidden="true" size={12} /> : item.estado === "falta" ? <X aria-hidden="true" size={12} /> : item.estado === "alerta" ? <CircleAlert aria-hidden="true" size={12} /> : <Minus aria-hidden="true" size={12} />}
            <span>{t(item.etiqueta)}</span>
            <em>{t(item.detalle)}</em>
          </li>
        ))}
      </ul>
    </details>
  );
}

const ICONO_ALERTA = { zbedep: ShieldAlert, galibo: Truck, potencia: Zap, permiso: CircleAlert } as const;
const ESTADO_ALERTA = { ok: "ok", aviso: "falta", alerta: "alerta" } as const;

/**
 * Base de producción, ZBEDEP, gálibo, kW y permiso de un vistazo, con su nivel (alerta / por confirmar / resuelto), más el
 * plazo del permiso. Los datos de gálibo, kW y permiso solo existen con datos operativos (equipo de gestión).
 */
export function DatosOperativos({ loc, fechaJornada }: { loc: LocalizacionJornada; fechaJornada?: string | null }) {
  const { t } = useIdioma();
  const o = loc.operativa;
  if (!o) return null;
  const entorno = Number.isFinite(loc.latitud) ? diagnosticoEntorno({ ...loc, distritoBarrio: loc.distrito, afeccionTrafico: null }, loc.parquePatrimonio) : null;
  const otraZona = entorno?.zbedep ? null : (entorno?.parque ?? (entorno?.interiorM30 ? t("Zona SER") : null));
  const sinResolver = permisoResuelto({ tramite: o.tramite, permisoEstado: loc.permisoEstado }) === null;
  const plazo = DIAS_PLAZO[o.motivoPermiso] > 0 && sinResolver ? calcularPlazo(o.motivoPermiso, fechaJornada) : null;
  return (
    <ul aria-label={t("Datos operativos")} className="op-datos">
      <li data-estado={o.baseProd ? "ok" : "falta"}>
        <Building2 aria-hidden="true" size={12} /> {o.baseProd ? t("Base prod.") : t("Sin base")}
      </li>
      {alertasLogisticas(loc).map((alerta) => {
        const Icono = ICONO_ALERTA[alerta.tipo];
        return (
          <li className={alerta.tipo === "permiso" ? "op-plazo" : undefined} data-alerta={alerta.tipo} data-estado={ESTADO_ALERTA[alerta.nivel]} key={alerta.tipo} title={t(alerta.texto)}>
            <Icono aria-hidden="true" size={12} /> {alerta.tipo === "zbedep" ? alerta.corto : t(alerta.corto)}
          </li>
        );
      })}
      {otraZona && (
        <li data-estado="alerta">
          <ShieldAlert aria-hidden="true" size={12} /> {otraZona}
        </li>
      )}
      {plazo && plazo.estado !== "noAplica" && (
        <li className={`op-plazo ${CLASE_ESTADO_PLAZO[plazo.estado]}`}>
          {plazo.limite ? `${t("Permiso: presentar antes del")} ${fechaCorta(plazo.limite)} · ` : ""}
          {t(ETIQUETA_ESTADO_PLAZO[plazo.estado])}
        </li>
      )}
    </ul>
  );
}
