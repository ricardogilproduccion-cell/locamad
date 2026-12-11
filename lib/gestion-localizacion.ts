import type { PlantaSet } from "./set-plotter";
import type { Anotaciones } from "./anotaciones";
import type { CostesLocalizacion } from "./costes-localizacion";
import type { TramitePermiso } from "./tramite-permiso";
import type { CroquisLogistico } from "./croquis-logistico";
import type { SecuenciaLocalizacion } from "./secuencias-localizacion";
import type { CierreLocalizacion } from "./cierre-localizacion";
import type { EstadoDocumental } from "./estado-documental";
import type { EntradaHistorial } from "./historial-ficha";
import type { ValoracionCliente } from "./valoracion-cliente";
import type { Prioridad } from "./prioridad-candidato";
import type { FasesFoto } from "./fases-foto";
import type { RadarEpoca } from "./epoca-anacronismos";
import type { CoverSet } from "./cover-sets";
import type { PermisoEstado, PermisoTipo, TarifaEstado, TarifaUnidad } from "./propiedad-permisos";
// Datos de gestión de una localización que solo viven en el navegador (localStorage).

export type NivelSonido = "optimo" | "medio" | "complejo";
export type NivelEpoca = "limpio" | "leve" | "dificil";
export type AmbitoEspacio = "Interior" | "Exterior" | "Mixto";
export type CategoriaFiscal = 1 | 2 | 3;

export interface GestionLocalizacion {
  contacto: string;
  telefono: string;
  tarifaRodaje: string;
  tarifaMontaje: string;
  seguro: string;
  horario: string;
  sonido: NivelSonido | "";
  epoca: NivelEpoca | "";
  ambito: AmbitoEspacio | "";
  accesoCarga: boolean;
  categoriaFiscal: CategoriaFiscal;
  // Datos técnicos inferidos automáticamente al guardar desde internet (pendientes de revisar).
  estimado: boolean;
  verificacion: NivelVerificacion;
  checklist: string[];
  // Sun Track: orientación editada de la fachada o calle (N, NE, E...) y hora de rodaje elegida.
  orientacionFachada?: string;
  horaLuz?: number;
  // Planta técnica de set (marcadores sobre satélite, mapa o foto), en fracciones del lienzo.
  planta?: PlantaSet;
  /** Croquis logístico sobre el mapa (puntos con coordenadas; ver lib/croquis-logistico.ts). INTERNO: no está en la lista blanca de privacidad. */
  croquis?: CroquisLogistico;
  /** Secuencias y ambientación asignadas a este set (ver lib/secuencias-localizacion.ts). INTERNO: no está en la lista blanca de privacidad. */
  secuencias?: SecuenciaLocalizacion[];
  /** Acta de cierre (wrap-out) y estado de la fianza (ver lib/cierre-localizacion.ts). INTERNO: no está en la lista blanca de privacidad. */
  cierre?: CierreLocalizacion;
  /** Estado del contrato y de la póliza/RC (ver lib/estado-documental.ts). INTERNO: no está en la lista blanca de privacidad. */
  documental?: EstadoDocumental;
  // Control de permisos y presupuesto del proyecto.
  fechaRodaje?: string;
  jornadasRodaje?: number;
  jornadasMontaje?: number;
  corteTotal?: boolean;
  parquePatrimonio?: boolean;
  // Notas rápidas de scouting: departamentos que solicitan o validan la localización e interruptores de campo.
  departamentos?: string[];
  camionesOk?: boolean;
  corrienteDisponible?: boolean;
  silencioControlable?: boolean;
  // Contacto principal, condiciones y permisos (datos privados; ver lib/propiedad-permisos.ts).
  contactoRol?: string;
  email?: string;
  tarifaUnidad?: TarifaUnidad;
  tarifaEstado?: TarifaEstado;
  /** Importe cuando se factura por hora o bloque (la tarifa por jornada sigue en tarifaRodaje). */
  tarifaOtra?: string;
  condicionesAcceso?: string;
  notasNegociacion?: string;
  permisoTipo?: PermisoTipo | "";
  permisoEstado?: PermisoEstado | "";
  permisoFecha?: string;
  permisoNota?: string;
  // Logística de rodaje (visible en la ficha y en el Dossier PDF).
  cargaDescarga?: string;
  vehiculosTecnicos?: string;
  parkingBase?: string;
  /** Pie de foto o descripción de tiro por imagen (ver lib/pies-foto.ts). */
  piesFoto?: Record<string, string>;
  /** Notas sobre plano por fotografía (ver lib/anotaciones.ts); las internas no salen del equipo de gestión. */
  anotaciones?: Anotaciones;
  /** Entorno de la localización (casco histórico, polígono industrial…). */
  entorno?: string;
  /** Guardada sin coordenadas: lleva un punto por defecto y no se pinta en el mapa (ver lib/ubicacion.ts). */
  ubicacionPendiente?: boolean;
  /** Nota escrita para dirección y arte: SÍ se muestra en el enlace de cliente. */
  notaArte?: string;
  /** Etiquetas de toma por foto (ver lib/etiquetas-foto.ts); solo las públicas salen del equipo de gestión. */
  etiquetasFoto?: Record<string, string[]>;
  /** Fase de producción por foto (Scouting, Luz, Arte, Cierre; ver lib/fases-foto.ts). INTERNO: no está en la lista blanca de privacidad. */
  fasesFoto?: FasesFoto;
  /** Radar de anacronismos y viabilidad de época (ver lib/epoca-anacronismos.ts). INTERNO: no está en la lista blanca de privacidad. */
  anacronismos?: RadarEpoca;
  /** Cover Set / Plan B de contingencia (ver lib/cover-sets.ts). INTERNO: no está en la lista blanca de privacidad. */
  coverSet?: CoverSet;
  /** Notas técnicas rápidas de la Mesa de Luz (ver lib/mesa-contacto.ts). INTERNO: no está en la lista blanca de privacidad. */
  notasMesa?: string[];
  /** Prioridad operativa del candidato: alta, media o respaldo (ver lib/prioridad-candidato.ts). INTERNO: no está en la lista blanca de privacidad. */
  prioridad?: Prioridad | "";
  /** Notas por departamento (ver lib/tech-scout.ts). INTERNAS: nunca salen del equipo de gestión. */
  notasDepartamento?: Partial<Record<"direccion" | "fotografia" | "arte" | "produccion", string>>;
  /** Checklist de viabilidad técnica (ver lib/tech-scout.ts). INTERNO. */
  techScout?: { checks: Partial<Record<"camiones" | "corriente" | "ruido" | "permiso", "ok" | "revisar" | "no">>; permisoTipo?: PermisoTipo; puntos?: string[] };
  /** Trámite del permiso de rodaje (organismo, estado, expediente y fecha límite; ver lib/tramite-permiso.ts). INTERNO. */
  tramite?: TramitePermiso;
  /** Tasas, fianza y costes extra (ver lib/costes-localizacion.ts). INTERNO. */
  costes?: CostesLocalizacion;
  /** Historial de actividad de la ficha (ver lib/historial-ficha.ts). INTERNO: nunca sale del equipo de gestión. */
  historial?: EntradaHistorial[];
  /** Valoraciones del cliente / dirección. Solo lectura: la escribe el servidor en extra.clienteFeedback y no se sube. */
  clienteFeedback?: ValoracionCliente[];
  /** Id de la localización de la que se duplicó como sub-set (mismo emplazamiento, otro decorado). */
  subsetDe?: string;
}

export const DEPARTAMENTOS_SCOUTING = ["Dirección", "Fotografía", "Arte", "Sonido", "Producción"] as const;

export const INTERRUPTORES_CAMPO = [
  ["camionesOk", "Acceso camiones OK"],
  ["corrienteDisponible", "Toma de corriente disponible"],
  ["silencioControlable", "Silencio acústico / Controlable"],
] as const;

export type NivelVerificacion = "estimado" | "visitado" | "verificado";

export const NIVELES_VERIFICACION: ReadonlyArray<{
  id: NivelVerificacion;
  etiqueta: string;
  corta: string;
  tono: TonoSemaforo | "neutro";
}> = [
  { id: "estimado", etiqueta: "Estimado (Escritorio)", corta: "ESTIMADO / PENDIENTE", tono: "neutro" },
  { id: "visitado", etiqueta: "Visitado (Loc. Manager)", corta: "VISITADO", tono: "ambar" },
  { id: "verificado", etiqueta: "Verificado en Scouting Técnico (Equipos)", corta: "VERIFICADO EN SET", tono: "verde" },
];

export const CHECKLIST_SCOUTING: ReadonlyArray<{ id: string; etiqueta: string }> = [
  { id: "gaffer", etiqueta: "Tiro de grupo electrógeno / distancia de manguera validada por Gaffer" },
  { id: "camiones", etiqueta: "Acceso de camiones, giro de calle y gálibo medidos in situ" },
  { id: "mobiliario", etiqueta: "Mobiliario urbano a retirar (bolardos, señales, contenedores, terrazas) identificado" },
  { id: "base", etiqueta: "Espacio para Base / Comedor / Camerinos confirmado" },
  { id: "cobertura", etiqueta: "Cobertura móvil / Wi-Fi y zona de carga para Video Assist / DIT comprobadas" },
  { id: "permisos", etiqueta: "Permiso de propiedad / comunidad y seguro RC hablados" },
];

export const nivelVerificacion = (valor: unknown): NivelVerificacion =>
  valor === "visitado" || valor === "verificado" ? valor : "estimado";

// Casillas marcadas (solo ids conocidos).
export const checklistMarcada = (valor: unknown): string[] =>
  Array.isArray(valor)
    ? valor.filter((id): id is string => typeof id === "string" && CHECKLIST_SCOUTING.some((item) => item.id === id))
    : [];

export type TonoSemaforo = "verde" | "ambar" | "rojo";

export const clasesTonoSemaforo: Record<TonoSemaforo, string> = {
  verde: "bg-[#e1f0e5] text-[#2c6b44]",
  ambar: "bg-[#fbf0d2] text-[#8a6410]",
  rojo: "bg-[#f1e3e0] text-[#9a4338]",
};

export const OPCIONES_SONIDO: ReadonlyArray<{ id: NivelSonido; etiqueta: string; corta: string; tono: TonoSemaforo }> = [
  { id: "optimo", etiqueta: "Óptimo (silencioso)", corta: "Sonido óptimo", tono: "verde" },
  { id: "medio", etiqueta: "Medio (tráfico moderado)", corta: "Sonido medio", tono: "ambar" },
  { id: "complejo", etiqueta: "Complejo (arteria principal, terrazas o ruta aérea)", corta: "Sonido complejo", tono: "rojo" },
];

export const OPCIONES_EPOCA: ReadonlyArray<{ id: NivelEpoca; etiqueta: string; corta: string; tono: TonoSemaforo }> = [
  { id: "limpio", etiqueta: "Limpio (sin elementos modernos)", corta: "Época limpia", tono: "verde" },
  {
    id: "leve",
    etiqueta: "Requiere intervención leve (retirada de señales, bolardos o contenedores)",
    corta: "Época: intervención leve",
    tono: "ambar",
  },
  { id: "dificil", etiqueta: "Difícil (mobiliario moderno fijo)", corta: "Época difícil", tono: "rojo" },
];

export const SEGUROS_RC = ["600.000 €", "1.200.000 €"] as const;

export const formatoEuros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function parseImporte(valor: string | undefined) {
  if (!valor?.trim()) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

export const esMapaDeObjetos = <T extends object>(valor: unknown): valor is Record<string, Partial<T>> =>
  typeof valor === "object" &&
  valor !== null &&
  !Array.isArray(valor) &&
  Object.values(valor).every((item) => typeof item === "object" && item !== null && !Array.isArray(item));
