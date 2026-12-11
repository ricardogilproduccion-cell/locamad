// Tabla operativa completa de localizaciones para CSV. Las cabeceras principales coinciden con las que entiende
// el importador (lib/importacion.ts), así un CSV exportado se puede volver a cargar.
import type { Localizacion } from "@/app/components/ExploradorLocalizaciones";
import type { Celda } from "./csv";
import { urlGoogleMaps } from "./direccion";
import { diagnosticoEntorno } from "./entorno-rodaje";
import { CHECKLIST_SCOUTING, NIVELES_VERIFICACION, checklistMarcada, nivelVerificacion, parseImporte, type GestionLocalizacion } from "./gestion-localizacion";
import { desgloseCoste, grupoEconomico, leerCostes } from "./costes-localizacion";
import { etiquetaEstadoTramite, etiquetaOrganismo, evaluarTramite, leerTramite, tramiteSegunPermiso } from "./tramite-permiso";
import { PERMISO_ESTADOS, PERMISO_TIPOS, TARIFA_UNIDADES, emailPrincipal, telefonoPrincipal } from "./propiedad-permisos";

export interface EntradaTabla {
  localizacion: Localizacion;
  gestion: Partial<GestionLocalizacion>;
  estado: string;
  proyectos: string[];
  nota: string;
  notasProduccion: string;
  ordenDossier: number | null;
  base: { nombre: string; km: number } | null;
  plazoDias: number;
  /** Jornadas de rodaje previstas en la asignación al proyecto (para el coste estimado). */
  jornadasAsignadas?: number | null;
}

const desgloseDe = (e: EntradaTabla) => {
  const g = e.gestion;
  const jornadas = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null);
  return desgloseCoste({
    tarifaRodaje: parseImporte(g.tarifaRodaje),
    tarifaMontaje: parseImporte(g.tarifaMontaje),
    jornadasRodaje: jornadas(g.jornadasRodaje) ?? (e.jornadasAsignadas && e.jornadasAsignadas > 0 ? e.jornadasAsignadas : 1),
    jornadasMontaje: jornadas(g.jornadasMontaje) ?? 1,
    costes: g.costes,
  });
};
const GRUPOS: Record<string, string> = { aprobadas: "Aprobada / contratada", enGestion: "En gestión / valoración" };

const ESTADOS: Record<string, string> = { PROPUESTA: "Propuesta", PENDIENTE: "En trámite", APROBADA: "Aprobada", CONTRATADA: "Contratada", DESCARTADA: "Descartada" };
const si = (valor: unknown) => (valor ? "Sí" : "No");
const etiqueta = <T extends string>(lista: ReadonlyArray<readonly [T, string]>, id: unknown) => lista.find(([clave]) => clave === id)?.[1] ?? "";

const COLUMNAS: ReadonlyArray<readonly [string, (e: EntradaTabla) => Celda]> = [
  ["ID", (e) => e.localizacion.id],
  ["Nombre", (e) => e.localizacion.nombre],
  ["Estado", (e) => ESTADOS[e.estado] ?? e.estado],
  ["Proyectos", (e) => e.proyectos.join(", ")],
  ["Orden en Dossier", (e) => e.ordenDossier],
  ["Categoría", (e) => e.localizacion.tipoEspacio],
  ["Estilo", (e) => e.localizacion.estilo],
  ["Dirección", (e) => e.localizacion.direccion],
  ["Distrito", (e) => e.localizacion.distritoBarrio],
  ["Municipio", (e) => e.localizacion.municipio],
  // Una ficha sin ubicar lleva un punto por defecto que no es suyo: no se exporta como si lo fuera.
  ["Latitud", (e) => (e.gestion.ubicacionPendiente ? "" : e.localizacion.latitud)],
  ["Longitud", (e) => (e.gestion.ubicacionPendiente ? "" : e.localizacion.longitud)],
  ["Google Maps", (e) => (e.gestion.ubicacionPendiente ? "" : urlGoogleMaps({ latitud: e.localizacion.latitud, longitud: e.localizacion.longitud }))],
  ["ZBEDEP", (e) => diagnosticoEntorno(e.localizacion, e.gestion.parquePatrimonio).zbedep ?? "No"],
  ["ZBE", (e) => si(e.localizacion.esZbe)],
  ["Zona SER (interior M-30)", (e) => si(diagnosticoEntorno(e.localizacion).interiorM30)],
  ["Tipo SER", (e) => (e.localizacion.aparcamientoSer === "LIBRE" ? "No SER" : e.localizacion.aparcamientoSer)],
  ["Parque / patrimonio", (e) => {
    const entorno = diagnosticoEntorno(e.localizacion, e.gestion.parquePatrimonio);
    return entorno.parque ?? (entorno.patrimonioManual ? "Sí" : "No");
  }],
  ["Potencia (kW)", (e) => e.localizacion.potenciaElectricaKw],
  ["Gálibo (m)", (e) => e.localizacion.galiboCamionesM],
  ["Base de producción", (e) => si(e.localizacion.espacioBaseProd)],
  ["Base más cercana", (e) => (e.localizacion.espacioBaseProd ? "Base propia" : (e.base?.nombre ?? ""))],
  ["Distancia a base (km)", (e) => (e.base && !e.localizacion.espacioBaseProd ? Math.round(e.base.km * 10) / 10 : null)],
  ["Toma de agua", (e) => si(e.localizacion.tomaAgua)],
  ["Contacto", (e) => e.gestion.contacto || e.localizacion.contactos.map((c) => c.nombre).join(", ")],
  ["Rol del contacto", (e) => e.gestion.contactoRol],
  ["Teléfono", (e) => telefonoPrincipal(e.gestion) || e.localizacion.contactos.map((c) => c.telefono).filter(Boolean).join(", ")],
  ["Correo", (e) => emailPrincipal(e.gestion) || e.localizacion.contactos.map((c) => c.email).filter(Boolean).join(", ")],
  ["Facturación", (e) => etiqueta(TARIFA_UNIDADES, e.gestion.tarifaUnidad ?? "jornada")],
  ["Tarifa rodaje (€)", (e) => parseImporte(e.gestion.tarifaRodaje)],
  ["Tarifa montaje (€)", (e) => parseImporte(e.gestion.tarifaMontaje)],
  ["Tarifa por hora o bloque (€)", (e) => parseImporte(e.gestion.tarifaOtra)],
  ["Situación de la tarifa", (e) => (e.gestion.tarifaEstado === "acordada" ? "Acordada" : parseImporte(e.gestion.tarifaRodaje) !== null ? "Orientativa" : "")],
  ["Jornadas de rodaje", (e) => e.gestion.jornadasRodaje],
  ["Jornadas de montaje", (e) => e.gestion.jornadasMontaje],
  ["Fecha de rodaje", (e) => e.gestion.fechaRodaje],
  ["Seguro RC", (e) => e.gestion.seguro],
  ["Horario", (e) => e.gestion.horario],
  ["Condiciones de acceso", (e) => e.gestion.condicionesAcceso],
  ["Notas de negociación", (e) => e.gestion.notasNegociacion],
  ["Tipo de permiso", (e) => etiqueta(PERMISO_TIPOS, e.gestion.permisoTipo)],
  ["Estado del permiso", (e) => etiqueta(PERMISO_ESTADOS, e.gestion.permisoEstado)],
  ["Seguimiento del permiso", (e) => e.gestion.permisoFecha],
  ["Nota del permiso", (e) => e.gestion.permisoNota],
  ["Plazo estimado de permisos municipales", (e) => (e.plazoDias > 0 ? `${e.plazoDias} días hábiles` : "Sin plazo obligatorio")],
  ["Carga y descarga", (e) => e.gestion.cargaDescarga],
  ["Vehículos técnicos", (e) => e.gestion.vehiculosTecnicos],
  ["Parking / base", (e) => e.gestion.parkingBase],
  ["Orientación de fachada", (e) => e.gestion.orientacionFachada],
  ["Nota dirección y arte", (e) => e.gestion.notaArte],
  ["Notas de jefatura", (e) => e.nota],
  ["Notas de producción", (e) => e.notasProduccion],
  ["Número de fotos", (e) => e.localizacion.fotos.filter((foto) => !foto.startsWith("data:image/svg+xml")).length],
  ["Portada", (e) => e.localizacion.fotos.find((foto) => /^https?:\/\//i.test(foto)) ?? ""],
  // Gestor de permisos y control económico (internos).
  ["Organismo tramitador", (e) => etiquetaOrganismo(leerTramite(e.gestion.tramite).organismo)],
  ["Estado del trámite", (e) => etiquetaEstadoTramite(leerTramite(e.gestion.tramite).estado)],
  ["Expediente", (e) => leerTramite(e.gestion.tramite).expediente],
  ["Fecha límite de tramitación", (e) => leerTramite(e.gestion.tramite).fechaLimite],
  ["Aviso de permiso", (e) => {
    const alerta = evaluarTramite(tramiteSegunPermiso(e.gestion));
    return alerta.requiereAtencion ? alerta.texto : "";
  }],
  ["Tasas y vía pública (€)", (e) => parseImporte(leerCostes(e.gestion.costes).tasas)],
  ["Fianza (€)", (e) => parseImporte(leerCostes(e.gestion.costes).fianza)],
  ["Costes extra (€)", (e) => parseImporte(leerCostes(e.gestion.costes).extra)],
  ["Concepto de los extras", (e) => leerCostes(e.gestion.costes).extraConcepto],
  ["Coste estimado (€)", (e) => (grupoEconomico(e.estado) ? desgloseDe(e).coste : null)],
  ["Grupo económico", (e) => GRUPOS[grupoEconomico(e.estado) ?? ""] ?? ""],
  ["Grado de verificación", (e) => (NIVELES_VERIFICACION.find((n) => n.id === nivelVerificacion(e.gestion.verificacion)) ?? NIVELES_VERIFICACION[0]).etiqueta],
  ["Scouting técnico", (e) => `${checklistMarcada(e.gestion.checklist).length}/${CHECKLIST_SCOUTING.length}`],
];

export const tablaDeLocalizaciones = (entradas: readonly EntradaTabla[]): Celda[][] => [
  COLUMNAS.map(([titulo]) => titulo),
  ...entradas.map((entrada) => COLUMNAS.map(([, valor]) => valor(entrada) ?? "")),
];
