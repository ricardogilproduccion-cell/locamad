// Contacto principal, condiciones económicas y estado de permisos de una localización.
// Son campos opcionales de GestionLocalizacion: se guardan en el navegador y en locations.extra.gestion (sin migraciones).
// Son DATOS PRIVADOS: no se muestran en ?vista=cliente ni están en la lista blanca de la presentación (lib/presentacion-cliente.ts).
import type { GestionLocalizacion } from "./gestion-localizacion";

export type PermisoTipo = "privado" | "municipal" | "ambos" | "comunidad" | "patrimonio" | "institucional" | "religioso" | "otro";
export type PermisoEstado = "PENDIENTE" | "EN_TRAMITE" | "APROBADO" | "CONDICIONADO" | "DENEGADO";
export type TarifaUnidad = "jornada" | "hora" | "bloque";
export type TarifaEstado = "orientativa" | "acordada";

export const ROLES_CONTACTO = [
  "Propietario",
  "Administrador de fincas",
  "Gerente",
  "Comunidad de propietarios",
  "Conserje / Portería",
  "Responsable municipal",
  "Encargado/a del local",
  "Director/a del centro",
  "Gerente de hotel",
  "Párroco / sacristán",
  "Responsable de patrimonio",
  "Representante / agente",
] as const;

export const PERMISO_TIPOS: ReadonlyArray<readonly [PermisoTipo, string]> = [
  ["privado", "Permiso privado / propiedad"],
  ["municipal", "Permiso municipal / vía pública"],
  ["ambos", "Ambos permisos"],
  ["comunidad", "Comunidad de propietarios"],
  ["patrimonio", "Patrimonio / Parques y Jardines"],
  ["institucional", "Organismo o titular institucional"],
  ["religioso", "Titular religioso (obispado, orden)"],
  ["otro", "Otro (detállalo en la nota)"],
];

export const PERMISO_ESTADOS: ReadonlyArray<readonly [PermisoEstado, string]> = [
  ["PENDIENTE", "Pendiente"],
  ["EN_TRAMITE", "En trámite"],
  ["APROBADO", "Aprobado"],
  ["CONDICIONADO", "Condicionado"],
  ["DENEGADO", "Denegado"],
];

/** Etiqueta del estado del permiso, o null si no es un estado válido. */
export const etiquetaPermisoCorta = (valor: unknown): string | null => PERMISO_ESTADOS.find(([id]) => id === valor)?.[1] ?? null;

export const TARIFA_UNIDADES: ReadonlyArray<readonly [TarifaUnidad, string]> = [
  ["jornada", "Por jornada"],
  ["hora", "Por hora"],
  ["bloque", "Por bloque"],
];

/** Claves de la ficha de propiedad y permisos dentro de la gestión de una localización. */
export const CLAVES_PROPIEDAD = [
  "contacto",
  "contactoRol",
  "telefono",
  "email",
  "tarifaRodaje",
  "tarifaMontaje",
  "tarifaOtra",
  "tarifaUnidad",
  "tarifaEstado",
  "seguro",
  "horario",
  "condicionesAcceso",
  "notasNegociacion",
  "permisoTipo",
  "permisoEstado",
  "permisoFecha",
  "permisoNota",
] as const satisfies ReadonlyArray<keyof GestionLocalizacion>;

export const permisoEstadoValido = (valor: unknown): PermisoEstado | null =>
  PERMISO_ESTADOS.find(([id]) => id === valor)?.[0] ?? null;

const PATRON_EMAIL = /[^\s@·,;/|<>]+@[^\s@·,;/|<>]+\.[^\s@·,;/|<>]+/;
const PATRON_TELEFONO = /\+?\d[\d\s().-]{7,}\d/;

/** El campo antiguo "Teléfono / Email" podía llevar ambos juntos: se separan al usarlos. */
export const telefonoPrincipal = (g: Partial<GestionLocalizacion>) =>
  (g.telefono ?? "").replace(PATRON_EMAIL, " ").match(PATRON_TELEFONO)?.[0].trim() ?? "";

export const emailPrincipal = (g: Partial<GestionLocalizacion>) =>
  (g.email?.trim() || g.telefono?.match(PATRON_EMAIL)?.[0]) ?? "";

export const enlaceLlamada = (telefono: string) => {
  const limpio = telefono.replace(/[^\d+]/g, "");
  return limpio.replace(/\D/g, "").length >= 9 ? `tel:${limpio}` : null;
};

/** wa.me exige el número en formato internacional sin "+": a los españoles de 9 cifras se les antepone 34. */
export function enlaceWhatsApp(telefono: string, mensaje: string) {
  const limpio = telefono.replace(/[^\d+]/g, "");
  let numero = limpio.replace(/\D/g, "");
  if (limpio.startsWith("00")) numero = numero.slice(2);
  else if (!limpio.startsWith("+") && /^[6789]\d{8}$/.test(numero)) numero = `34${numero}`;
  return numero.length >= 10 && numero.length <= 15 ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}` : null;
}

export const mensajeContacto = (nombre: string, titulo: string, direccion: string) =>
  `Hola${nombre.trim() ? ` ${nombre.trim()}` : ""}, te escribo desde el equipo de localizaciones sobre «${titulo}»${direccion.trim() ? ` (${direccion.trim()})` : ""}. `;
