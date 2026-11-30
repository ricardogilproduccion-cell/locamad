// Datos de la Presentación de cliente (?vista=cliente). Es una LISTA BLANCA: cada campo se copia a mano desde las
// fuentes, de modo que contactos, propietarios, tarifas, permisos, direcciones y notas internas no llegan al navegador.
// Lógica pura (sin acceso a datos) que usa el servidor.
import { diagnosticoEntorno } from "./entorno-rodaje";
import { ORIENTACIONES } from "./luz-solar";
import { pieDe, claveFoto, type PiesFoto } from "./pies-foto";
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
  pies: PiesFoto;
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

// Segunda barrera para lo que alguien haya escrito a mano en un texto visible.
const CORREO = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[a-z]{2,}/giu;
const IMPORTE = /€\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|euros?(?![a-z])|eur(?![a-z]))/giu;
const TELEFONO = /\+?\d(?:[\s.\-()]{0,2}\d){8,}/g;

export const depurarTexto = (texto: string) => texto.replace(CORREO, "[…]").replace(IMPORTE, "[…]").replace(TELEFONO, "[…]");

const textoPublico = (valor: unknown, max = 200): string | null => {
  if (typeof valor !== "string") return null;
  const limpio = depurarTexto(valor).trim().slice(0, max);
  return limpio || null;
};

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
  for (const foto of fotos) {
    const pie = textoPublico(pieDe(objeto(gestion.piesFoto) as PiesFoto, foto), 80);
    if (pie) pies[claveFoto(foto)] = pie;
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
    estilo: textoPublico(ficha.estilo ?? base?.estilo),
    orientacion: ORIENTACIONES.find((o) => o.id === gestion.orientacionFachada)?.etiqueta ?? null,
    luz: textoPublico(ficha.orientacionLuz ?? base?.orientacionLuz),
    potenciaKw: typeof potencia === "number" && Number.isFinite(potencia) ? potencia : null,
    ambito: unoDe(gestion.ambito, ["Interior", "Exterior", "Mixto"] as const),
    epoca: unoDe(gestion.epoca, ["limpio", "leve", "dificil"] as const),
    // Las sospechas automáticas ("posible patrimonio") son trabajo interno y no se presentan.
    parque: entorno.parque ?? (entorno.patrimonioManual ? "Parque / patrimonio histórico" : null),
    zbedep: entorno.zbedep,
    ser: entorno.interiorM30 || /^SER_/.test(String(ficha.aparcamientoSer ?? base?.aparcamientoSer ?? "")),
    nota: textoPublico(gestion.notaArte, MAX_NOTA_ARTE),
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
