// Parte de localizaciones: resumen limpio y compacto (CSV o vista imprimible / PDF) de las localizaciones visibles o filtradas, con
// datos clave, municipio y comunidad, estado, permisos y disponibilidad, época y notas de producción. Lógica pura.
// INTERNO: lleva notas de producción y estado de permisos; el llamador no lo ofrece a invitados ni en vista de cliente.
// A propósito NO incluye tarifas, fianzas, costes ni datos de contacto de la propiedad (para eso está el CSV de catálogo).
import type { Celda } from "./csv";
import type { GestionLocalizacion } from "./gestion-localizacion";
import { PERMISO_TIPOS, etiquetaPermisoCorta } from "./propiedad-permisos";
import { evaluarTramite, tramiteSegunPermiso } from "./tramite-permiso";
import { territorioDe } from "./territorio";
import { leerRadar, resumenRadar } from "./epoca-anacronismos";

export interface EntradaParte {
  id: string;
  nombre: string;
  tipoEspacio: string;
  direccion: string;
  municipio: string;
  distrito?: string | null;
  latitud: number;
  longitud: number;
  /** Etiqueta del estado en el proyecto ("Aprobada", "Propuesta"…). */
  estado: string;
  gestion: Partial<GestionLocalizacion>;
  /** Notas de producción de la asignación al proyecto y nota de jefatura. */
  notasProduccion: string;
  nota: string;
}

export interface FilaParte {
  id: string;
  nombre: string;
  tipoEspacio: string;
  direccion: string;
  municipio: string;
  comunidad: string;
  estado: string;
  permiso: string;
  aviso: string;
  disponibilidad: string;
  epoca: string;
  notas: string;
}

const limpio = (texto: string | null | undefined) => (texto ?? "").replace(/\s+/g, " ").trim();

/** Una fila del parte por localización, con el territorio deducido de las coordenadas. */
export function filaDeParte(e: EntradaParte, hoy?: string): FilaParte {
  const g = e.gestion;
  const territorio = territorioDe({ municipio: e.municipio, direccion: e.direccion, latitud: g.ubicacionPendiente ? null : e.latitud, longitud: g.ubicacionPendiente ? null : e.longitud });
  const permisoEstado = etiquetaPermisoCorta(g.permisoEstado) ?? "Sin registrar";
  const permisoTipo = PERMISO_TIPOS.find(([id]) => id === g.permisoTipo)?.[1] ?? "";
  const alerta = evaluarTramite(tramiteSegunPermiso(g), hoy);
  const disponibilidad = [g.fechaRodaje ? `Rodaje ${g.fechaRodaje}` : "", limpio(g.horario), g.jornadasRodaje ? `${g.jornadasRodaje} ${g.jornadasRodaje === 1 ? "jornada" : "jornadas"}` : ""].filter(Boolean).join(" · ");
  const radar = leerRadar(g.anacronismos);
  const epoca = radar.nivel === "" && radar.corregir.length === 0 ? "" : resumenRadar(radar).frase;
  return {
    id: e.id,
    nombre: limpio(e.nombre),
    tipoEspacio: limpio(e.tipoEspacio),
    direccion: limpio(e.direccion),
    municipio: limpio(e.municipio),
    comunidad: territorio ? territorio.comunidad.nombre : "",
    estado: e.estado,
    permiso: [permisoEstado, permisoTipo].filter(Boolean).join(" · "),
    aviso: alerta.requiereAtencion ? alerta.texto : "",
    disponibilidad,
    epoca,
    notas: [limpio(e.notasProduccion), limpio(e.nota)].filter(Boolean).join(" · "),
  };
}

export interface FiltroParte {
  /** Etiquetas de estado a incluir; vacío = todas. */
  estados: readonly string[];
  /** Nombres de comunidad a incluir; vacío = todas. "" selecciona las sin comunidad conocida. */
  comunidades: readonly string[];
}

export const FILTRO_PARTE_VACIO: FiltroParte = { estados: [], comunidades: [] };

export function filtrarParte(filas: readonly FilaParte[], filtro: FiltroParte): FilaParte[] {
  return filas.filter((f) => (filtro.estados.length === 0 || filtro.estados.includes(f.estado)) && (filtro.comunidades.length === 0 || filtro.comunidades.includes(f.comunidad)));
}

/** Valores presentes (sin repetir y ordenados) para ofrecer como filtros. */
export const estadosPresentes = (filas: readonly FilaParte[]) => [...new Set(filas.map((f) => f.estado))].sort((a, b) => a.localeCompare(b, "es"));
export const comunidadesPresentes = (filas: readonly FilaParte[]) => [...new Set(filas.map((f) => f.comunidad))].sort((a, b) => a.localeCompare(b, "es"));

export const COLUMNAS_PARTE = ["Nº", "Localización", "Categoría", "Dirección", "Municipio", "Comunidad", "Estado", "Permiso", "Aviso de permiso", "Disponibilidad", "Época y anacronismos", "Notas de producción"] as const;

/** Tabla del parte lista para generarCsv (UTF-8 con BOM, «;» y coma decimal). */
export const tablaParte = (filas: readonly FilaParte[]): Celda[][] => [
  [...COLUMNAS_PARTE],
  ...filas.map((f, i) => [i + 1, f.nombre, f.tipoEspacio, f.direccion, f.municipio, f.comunidad, f.estado, f.permiso, f.aviso, f.disponibilidad, f.epoca, f.notas]),
];

/** Resumen por estado: "3 Aprobada · 2 Propuesta". */
export function resumenPorEstado(filas: readonly FilaParte[]): string {
  const cuenta = new Map<string, number>();
  for (const f of filas) cuenta.set(f.estado, (cuenta.get(f.estado) ?? 0) + 1);
  return [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([estado, n]) => `${n} ${estado}`).join(" · ");
}
