// Datos de la Presentación de cliente (?vista=cliente). Es una LISTA BLANCA: cada campo se copia a mano desde las
// fuentes, de modo que contactos, propietarios, tarifas, permisos, direcciones y notas internas no llegan al navegador.
// Lógica pura (sin acceso a datos) que usa el servidor.
import { anotacionesPublicas, leerAnotaciones, podarAnotaciones, type Anotaciones } from "./anotaciones";
import { diagnosticoEntorno } from "./entorno-rodaje";
import { ORIENTACIONES } from "./luz-solar";
import { etiquetasDe, etiquetasPublicas, textoEtiquetas, type EtiquetasFoto } from "./etiquetas-foto";
import { pieDe, claveFoto, type PiesFoto } from "./pies-foto";
import { depurarProsa, depurarTexto } from "./privacidad";
import { esFotoSincronizable, type FilaLocation } from "./supabase-mapeo";

export const MAX_NOTA_ARTE = 600;

export interface LocalizacionPresentacion {
  id: string;
  nombre: string;
  categoria: string;
  distrito: string | null;
  municipio: string;
  latitud: number;
  longitud: number;
  fotos: string[];
  /** Pie de cada toma, precedido por sus etiquetas públicas («Exterior · Noche · Fachada»). */
  pies: PiesFoto;
  /** Etiquetas públicas por toma (Exterior, Interior, Día, Noche, Contraplano). «Acceso / Base» no viaja. */
  etiquetas: EtiquetasFoto;
  /** Guardada sin coordenadas: no se pinta en el mapa (ver lib/ubicacion.ts). */
  sinUbicar: boolean;
  /** Notas sobre plano marcadas como visibles (las internas no viajan). */
  anotaciones: Anotaciones;
  estilo: string | null;
  /** Orientación de la fachada anotada en la ficha (etiqueta: "Sur", "Noreste"…). */
  orientacion: string | null;
  /** Descripción libre de la luz. */
  luz: string | null;
  potenciaKw: number | null;
  ambito: "Interior" | "Exterior" | "Mixto" | null;
  epoca: "limpio" | "leve" | "dificil" | null;
  /** Parque o jardín en el que cae el punto, o marca manual de parque / patrimonio. */
  parque: string | null;
  zbedep: "Distrito Centro" | "Plaza Elíptica" | null;
  /** Aparcamiento regulado (interior de la M-30 o plazas SER anotadas). */
  ser: boolean;
  /** Nota escrita expresamente para dirección y arte. */
  nota: string | null;
}

/** Lo que se lee de la base principal. `direccion` solo se usa en el servidor para detectar la ZBEDEP. */
export interface LocalizacionBase {
  id: string;
  nombre: string;
  tipoEspacio: string;
  estilo: string | null;
  direccion: string;
  municipio: string;
  distritoBarrio: string | null;
  latitud: number;
  longitud: number;
  potenciaElectricaKw: number | null;
  orientacionLuz: string | null;
  esZbedepCentro: boolean;
  aparcamientoSer?: string | null;
  estado: string;
  fotos: string[];
  asignaciones: { proyectoId: string; estadoScouting: string }[];
}

// ---------- Textos libres ----------

// Segunda barrera para lo que alguien haya escrito a mano en un texto visible (ver lib/privacidad.ts).
export { depurarTexto };

const limpiar = (valor: unknown, depurar: (texto: string) => string, max: number): string | null => {
  if (typeof valor !== "string") return null;
  return depurar(valor).trim().slice(0, max) || null;
};
/** Nombres, categorías y zonas. */
const textoPublico = (valor: unknown, max = 200) => limpiar(valor, depurarTexto, max);

// ---------- Construcción ----------

const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

const esRelleno = (foto: string) => foto.startsWith("data:image/svg+xml");

const unoDe = <T extends string>(valor: unknown, opciones: readonly T[]): T | null => opciones.find((opcion) => opcion === valor) ?? null;

function construirUna(base: LocalizacionBase | undefined, fila: FilaLocation | undefined): LocalizacionPresentacion | null {
  const id = fila?.id ?? base?.id;
  if (!id) return null;
  const extra = objeto(fila?.extra);
  const ficha = objeto(extra.ficha);
  const gestion = objeto(extra.gestion);
  // Descripciones, pies y nota: fuera las frases de dinero, propiedad o contacto.
  const nombres = typeof gestion.contacto === "string" ? [gestion.contacto] : [];
  const prosa = (valor: unknown, max = 200) => limpiar(valor, (texto) => depurarProsa(texto, nombres), max);

  // La fila sincronizada recoge las ediciones más recientes y manda sobre la base principal.
  const nombre = textoPublico(fila?.title ?? base?.nombre) ?? "Localización";
  const categoria = textoPublico(fila ? fila.category : base?.tipoEspacio) ?? "";
  const distrito = textoPublico(fila ? fila.district : base?.distritoBarrio);
  const municipio = textoPublico((fila ? fila.municipality : base?.municipio) ?? base?.municipio) ?? "Madrid";
  const latitud = fila?.lat ?? base?.latitud ?? 0;
  const longitud = fila?.lng ?? base?.longitud ?? 0;

  const remotas = (fila?.photos ?? []).filter((foto) => !esRelleno(foto));
  const propias = (base?.fotos ?? []).filter((foto) => !esRelleno(foto));
  // Las rutas relativas de la base principal no viajan a Supabase: se conservan detrás.
  const fotos = remotas.length > 0 ? [...remotas, ...propias.filter((foto) => !esFotoSincronizable(foto) && !remotas.includes(foto))] : propias;

  const pies: PiesFoto = {};
  const etiquetas = etiquetasPublicas(gestion.etiquetasFoto);
  for (const foto of fotos) {
    const pie = prosa(pieDe(objeto(gestion.piesFoto) as PiesFoto, foto), 80);
    const leyenda = [textoEtiquetas(etiquetasDe(etiquetas, foto)), pie].filter(Boolean).join(" · ");
    if (leyenda) pies[claveFoto(foto)] = leyenda;
  }

  const entorno = diagnosticoEntorno(
    {
      nombre,
      tipoEspacio: categoria,
      afeccionTrafico: null,
      latitud,
      longitud,
      direccion: fila?.address ?? base?.direccion,
      distritoBarrio: distrito,
      municipio,
      esZbedepCentro: fila?.zbedep ?? base?.esZbedepCentro ?? false,
    },
    typeof gestion.parquePatrimonio === "boolean" ? gestion.parquePatrimonio : undefined,
  );
  const potencia = fila ? fila.power_kw : (base?.potenciaElectricaKw ?? null);

  return {
    id,
    nombre,
    categoria,
    distrito,
    municipio,
    latitud,
    longitud,
    fotos,
    pies,
    etiquetas: Object.fromEntries(fotos.flatMap((foto) => { const ids = etiquetasDe(etiquetas, foto); return ids.length > 0 ? [[claveFoto(foto), ids]] : []; })),
    sinUbicar: gestion.ubicacionPendiente === true,
    anotaciones: anotacionesPublicas(podarAnotaciones(leerAnotaciones(gestion.anotaciones), fotos), (texto) => depurarProsa(texto, nombres)),
    estilo: prosa(ficha.estilo ?? base?.estilo),
    orientacion: ORIENTACIONES.find((o) => o.id === gestion.orientacionFachada)?.etiqueta ?? null,
    luz: prosa(ficha.orientacionLuz ?? base?.orientacionLuz),
    potenciaKw: typeof potencia === "number" && Number.isFinite(potencia) ? potencia : null,
    ambito: unoDe(gestion.ambito, ["Interior", "Exterior", "Mixto"] as const),
    epoca: unoDe(gestion.epoca, ["limpio", "leve", "dificil"] as const),
    // Las sospechas automáticas ("posible patrimonio") son trabajo interno y no se presentan.
    parque: entorno.parque ?? (entorno.patrimonioManual ? "Parque / patrimonio histórico" : null),
    zbedep: entorno.zbedep,
    ser: entorno.interiorM30 || /^SER_/.test(String(ficha.aparcamientoSer ?? base?.aparcamientoSer ?? "")),
    nota: prosa(gestion.notaArte, MAX_NOTA_ARTE),
  };
}

/** Une la base principal con las filas sincronizadas. Las descartadas no forman parte de la presentación. */
export function construirPresentacion(bases: readonly LocalizacionBase[], filas: readonly FilaLocation[], proyectoId: string) {
  const porIdBase = new Map(bases.map((base) => [base.id, base]));
  const porIdFila = new Map(filas.map((fila) => [fila.id, fila]));
  const salida: LocalizacionPresentacion[] = [];
  for (const id of new Set([...porIdBase.keys(), ...porIdFila.keys()])) {
    const base = porIdBase.get(id);
    const fila = porIdFila.get(id);
    if ((fila?.status ?? base?.estado) === "DESCARTADA") continue;
    if (base?.asignaciones.some((a) => a.proyectoId === proyectoId && a.estadoScouting === "DESCARTADA")) continue;
    const localizacion = construirUna(base, fila);
    if (localizacion) salida.push(localizacion);
  }
  return salida.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export interface DatosPresentacion {
  titulo: string;
  localizaciones: LocalizacionPresentacion[];
  /** Alguna de las fuentes no respondió: puede faltar algún cambio reciente. */
  incompleta: boolean;
}
