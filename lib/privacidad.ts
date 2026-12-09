// Qué puede salir hacia quien no gestiona: la vista de cliente, los invitados y cualquier rol de solo consulta.
// Lógica pura: se aplica en el servidor para que lo privado no llegue al navegador.
import { anotacionesPublicas, leerAnotaciones } from "./anotaciones";
import { esDireccionDeCoordenadas } from "./direccion";
import { etiquetasPublicas } from "./etiquetas-foto";
import type { Jornada, PlanProyecto } from "./jornada";

// ---------- Textos libres ----------

const CORREO = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[a-z]{2,}/giu;
const IMPORTE = /(?:€|(?<![a-z])eur(?![a-z]))\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|euros?(?![a-z])|eur(?![a-z]))/giu;
const TELEFONO = /\+?\d(?:[\s.\-()]{0,2}\d){8,}/g;

/** Palabras que delatan una frase de dinero, propiedad o negociación. */
const MENCION_PRIVADA = new RegExp(
  [
    "€",
    "(?<!\\p{L})(?:eur|euros?|presupuest\\p{L}*|tarifa\\p{L}*|precios?|fianzas?|honorarios|cach[eé]s?|canon de|negocia\\p{L}*|propietari\\p{L}*|dueñ[oa]s?|arrendador\\p{L}*|contactar|llamar a|whats?app)(?!\\p{L})",
    "alquiler\\p{L}*[^.\\n]{0,40}?(?:(?:\\/|al |por )\\s*(?:d[ií]a|jornada|hora|mes)|diari|\\d)",
    "\\d\\s*\\/\\s*(?:d[ií]a|jornada|hora)",
  ].join("|"),
  "iu",
);

// Punto seguido, sin cortar tras las abreviaturas habituales.
const FIN_DE_FRASE = /(?<=[!?;])\s+|(?<=(?<!(?:^|[\s(])(?:sr|sra|srta|dr|dra|dª|c|av|avda|núm|num|tel|tlf|aprox))\.)\s+/iu;

/** Sustituye correos, importes y teléfonos. Para textos cortos: nombres, direcciones, categorías. */
export const depurarTexto = (texto: string) => texto.replace(CORREO, "[…]").replace(IMPORTE, "[…]").replace(TELEFONO, "[…]");

const nombra = (texto: string, nombres: readonly string[]) => {
  const bajo = texto.toLocaleLowerCase("es");
  return nombres.some((nombre) => nombre.trim().length >= 4 && bajo.includes(nombre.trim().toLocaleLowerCase("es")));
};

/**
 * Para texto escrito a mano (notas, descripciones, pies de foto): elimina enteras las frases que hablan de dinero,
 * propiedad o negociación, o que nombran a un contacto, y después depura el resto.
 */
export function depurarProsa(texto: string, nombres: readonly string[] = []): string {
  return texto
    .split(/\n+/)
    .map((linea) =>
      linea
        .split(FIN_DE_FRASE)
        .filter((frase) => !MENCION_PRIVADA.test(frase) && !nombra(frase, nombres))
        .join(" "),
    )
    .map((linea) => depurarTexto(linea).trim())
    .filter(Boolean)
    .join("\n");
}

// ---------- Registros ----------

type Registro = Record<string, unknown>;

const objeto = (valor: unknown): Registro => (typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Registro) : {});
const corto = (valor: unknown) => (typeof valor === "string" ? depurarTexto(valor) : valor);
const direccion = (valor: unknown) => (typeof valor === "string" && esDireccionDeCoordenadas(valor) ? valor : corto(valor));

/** De la gestión de una localización solo sale lo que está en estas listas: lo nuevo queda oculto por defecto. */
const GESTION_VISIBLE = [
  "sonido", "epoca", "ambito", "accesoCarga", "categoriaFiscal", "estimado", "verificacion", "orientacionFachada",
  "horaLuz", "planta", "jornadasRodaje", "jornadasMontaje", "corteTotal", "parquePatrimonio", "departamentos", "camionesOk",
  "corrienteDisponible", "silencioControlable", "entorno", "ubicacionPendiente",
] as const;
const GESTION_TEXTO = ["notaArte", "cargaDescarga", "vehiculosTecnicos", "parkingBase", "horario"] as const;
const FICHA_VISIBLE = [
  "aseosDisponibles", "metrosLineales", "desgloseVehiculos", "tipoEstacionamiento", "nivelRuidoDb", "esZbe", "aparcamientoSer", "valoracion",
] as const;
const FICHA_TEXTO = ["estilo", "afeccionTrafico", "orientacionLuz"] as const;

function recortar(origen: Registro, visibles: readonly string[], textos: readonly string[], nombres: readonly string[]) {
  const salida: Registro = {};
  for (const clave of visibles) if (clave in origen) salida[clave] = origen[clave];
  for (const clave of textos) if (typeof origen[clave] === "string") salida[clave] = depurarProsa(origen[clave] as string, nombres);
  return salida;
}

/** Fila de Supabase sin contactos, tarifas, permisos ni notas internas. */
export function filaDeConsulta(fila: Registro): Registro {
  const extra = objeto(fila.extra);
  const gestionCompleta = objeto(extra.gestion);
  const nombres = typeof gestionCompleta.contacto === "string" ? [gestionCompleta.contacto] : [];
  const gestion = recortar(gestionCompleta, GESTION_VISIBLE, GESTION_TEXTO, nombres);
  const pies = Object.entries(objeto(gestionCompleta.piesFoto)).flatMap(([clave, pie]) => (typeof pie === "string" ? [[clave, depurarProsa(pie, nombres)]] : []));
  if (pies.length > 0) gestion.piesFoto = Object.fromEntries(pies);
  // Etiquetas de toma: solo las públicas (Exterior, Día…); «Acceso / Base» es logística interna.
  const etiquetas = etiquetasPublicas(gestionCompleta.etiquetasFoto);
  if (Object.keys(etiquetas).length > 0) gestion.etiquetasFoto = etiquetas;
  // Notas sobre plano: solo las marcadas como visibles, y filtradas.
  const anotaciones = anotacionesPublicas(leerAnotaciones(gestionCompleta.anotaciones), (texto) => depurarProsa(texto, nombres));
  if (Object.keys(anotaciones).length > 0) gestion.anotaciones = anotaciones;
  return {
    ...fila,
    title: corto(fila.title),
    category: corto(fila.category),
    district: corto(fila.district),
    address: direccion(fila.address),
    municipality: corto(fila.municipality),
    notes: null,
    // El checklist de scouting técnico es trabajo interno del equipo.
    checklist: [],
    extra: { ficha: recortar(objeto(extra.ficha), FICHA_VISIBLE, FICHA_TEXTO, nombres), gestion },
  };
}

interface LocalizacionCompleta {
  nombre: string;
  tipoEspacio: string;
  estilo: string | null;
  direccion: string;
  distritoBarrio: string | null;
  titularidad: string;
  orientacionLuz: string | null;
  afeccionTrafico: string | null;
  notasPermisos: string | null;
  contactos: { nombre: string }[];
  permisos: unknown[];
  asignaciones: { notasProduccion: string | null }[];
}

/** Ficha de la base principal para quien solo consulta. */
export function localizacionDeConsulta<T extends LocalizacionCompleta>(localizacion: T): T {
  const nombres = localizacion.contactos.map((contacto) => contacto.nombre);
  const prosa = (valor: string | null) => (valor === null ? null : depurarProsa(valor, nombres) || null);
  return {
    ...localizacion,
    nombre: depurarTexto(localizacion.nombre),
    tipoEspacio: depurarTexto(localizacion.tipoEspacio),
    direccion: direccion(localizacion.direccion) as string,
    distritoBarrio: localizacion.distritoBarrio === null ? null : depurarTexto(localizacion.distritoBarrio),
    estilo: prosa(localizacion.estilo),
    orientacionLuz: prosa(localizacion.orientacionLuz),
    afeccionTrafico: prosa(localizacion.afeccionTrafico),
    titularidad: "",
    notasPermisos: null,
    contactos: [],
    permisos: [],
    asignaciones: localizacion.asignaciones.map((asignacion) => ({ ...asignacion, notasProduccion: null })),
  };
}

/** La Orden de Rodaje (contactos internos, hospital, punto de encuentro, convocatoria) nunca sale del equipo de gestión. */
const sinOrden = (jornada: Jornada): Jornada => {
  const copia = { ...jornada };
  delete copia.orden;
  return copia;
};

/**
 * Jornadas para quien solo consulta: sin las notas operativas ni los datos operativos de set (convocatoria, carga y descarga,
 * base de producción, acceso y estacionamiento), ni la base de la jornada ni la Orden de Rodaje. Lo interno no sale del servidor.
 */
export const planDeConsulta = (plan: PlanProyecto): PlanProyecto => ({
  ...plan,
  jornadas: plan.jornadas.map((jornada) => ({
    ...sinOrden(jornada),
    titulo: depurarTexto(jornada.titulo),
    baseId: null,
    paradas: jornada.paradas.map((parada) => ({ ...parada, nota: "", convocatoria: null, cargaDescarga: "", baseProd: "", acceso: "" })),
  })),
});
