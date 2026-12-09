// Matriz de distancias y agrupación geográfica: kilómetros y tiempo estimado en vehículo técnico entre las bases de producción y las
// localizaciones candidatas, o entre los sets seleccionados, ordenables por cercanía para optimizar las jornadas. Lógica pura.
//
// Las estimaciones son orientativas (distancia en línea recta × factor urbano, sin tráfico en tiempo real). INTERNO: es planificación
// operativa; el llamador solo la ofrece a quien gestiona (herramientas del Mapa Pro), nunca en vista=cliente ni a invitados.
import { trasladoUrbano } from "./direccion";

export interface PuntoMatriz {
  id: string;
  nombre: string;
  latitud: number;
  longitud: number;
}

export interface CeldaMatriz {
  km: number;
  minutos: number;
}

const ubicado = (p: PuntoMatriz) => Number.isFinite(p.latitud) && Number.isFinite(p.longitud) && !(p.latitud === 0 && p.longitud === 0);

/** Traslado entre dos puntos; null si alguno no tiene coordenadas o son el mismo sitio. */
export function celdaEntre(a: PuntoMatriz, b: PuntoMatriz): CeldaMatriz | null {
  if (a.id === b.id || !ubicado(a) || !ubicado(b)) return null;
  const { km, minutos } = trasladoUrbano(a, b);
  return { km, minutos };
}

export interface FilaMatriz {
  origen: PuntoMatriz;
  celdas: Array<{ destino: PuntoMatriz; traslado: CeldaMatriz | null }>;
}

/** Matriz completa: una fila por origen y una celda por destino. */
export const matrizDistancias = (origenes: readonly PuntoMatriz[], destinos: readonly PuntoMatriz[]): FilaMatriz[] =>
  origenes.map((origen) => ({ origen, celdas: destinos.map((destino) => ({ destino, traslado: celdaEntre(origen, destino) })) }));

export type OrdenMatriz = "cercania" | "nombre";

/** Destinos ordenados por cercanía a un origen (los que no se pueden medir, al final) o por nombre. */
export function ordenarDestinos(origen: PuntoMatriz, destinos: readonly PuntoMatriz[], orden: OrdenMatriz = "cercania"): Array<{ destino: PuntoMatriz; traslado: CeldaMatriz | null }> {
  const filas = destinos.filter((d) => d.id !== origen.id).map((destino) => ({ destino, traslado: celdaEntre(origen, destino) }));
  return filas.sort((a, b) =>
    orden === "nombre"
      ? a.destino.nombre.localeCompare(b.destino.nombre, "es")
      : (a.traslado?.km ?? Infinity) - (b.traslado?.km ?? Infinity) || a.destino.nombre.localeCompare(b.destino.nombre, "es"),
  );
}

export interface AgrupacionBase {
  base: PuntoMatriz;
  /** Candidatas cuya base más cercana es esta, de la más próxima a la más lejana. */
  candidatas: Array<{ destino: PuntoMatriz; traslado: CeldaMatriz }>;
}

/** Reparte las candidatas entre las bases: cada una va con la que le queda más cerca. Las que no se pueden medir salen aparte. */
export function agruparPorBase(bases: readonly PuntoMatriz[], candidatas: readonly PuntoMatriz[]): { grupos: AgrupacionBase[]; sinMedir: PuntoMatriz[] } {
  const grupos: AgrupacionBase[] = bases.map((base) => ({ base, candidatas: [] }));
  const sinMedir: PuntoMatriz[] = [];
  const idsBase = new Set(bases.map((b) => b.id));
  for (const destino of candidatas) {
    if (idsBase.has(destino.id)) continue;
    let mejor: { grupo: AgrupacionBase; traslado: CeldaMatriz } | null = null;
    for (const grupo of grupos) {
      const traslado = celdaEntre(grupo.base, destino);
      if (traslado && (!mejor || traslado.km < mejor.traslado.km)) mejor = { grupo, traslado };
    }
    if (mejor) mejor.grupo.candidatas.push({ destino, traslado: mejor.traslado });
    else sinMedir.push(destino);
  }
  for (const grupo of grupos) grupo.candidatas.sort((a, b) => a.traslado.km - b.traslado.km || a.destino.nombre.localeCompare(b.destino.nombre, "es"));
  return { grupos, sinMedir };
}

export interface OrdenSugerido {
  /** Sets en el orden propuesto (vecino más cercano), los que no tienen coordenadas al final. */
  orden: PuntoMatriz[];
  km: number;
  minutos: number;
}

/**
 * Orden de visita por vecino más cercano partiendo de la base (o del primer set si no hay base). No es el óptimo exacto, pero es estable,
 * rápido y muy cercano en trayectos de una jornada.
 */
export function ordenPorCercania(sets: readonly PuntoMatriz[], base: PuntoMatriz | null = null): OrdenSugerido {
  const medibles = sets.filter(ubicado);
  const sinMedir = sets.filter((s) => !ubicado(s));
  const pendientes = [...medibles];
  const orden: PuntoMatriz[] = [];
  let actual: PuntoMatriz | null = base && ubicado(base) ? base : null;
  if (!actual && pendientes.length > 0) {
    actual = pendientes.shift() as PuntoMatriz;
    orden.push(actual);
  }
  let km = 0;
  let minutos = 0;
  while (pendientes.length > 0 && actual) {
    let indice = 0;
    let menor = Infinity;
    pendientes.forEach((candidato, i) => {
      const traslado = celdaEntre(actual as PuntoMatriz, candidato);
      const distancia = traslado?.km ?? (actual?.id === candidato.id ? 0 : Infinity);
      if (distancia < menor) {
        menor = distancia;
        indice = i;
      }
    });
    const [siguiente] = pendientes.splice(indice, 1);
    const traslado = celdaEntre(actual, siguiente);
    km += traslado?.km ?? 0;
    minutos += traslado?.minutos ?? 0;
    orden.push(siguiente);
    actual = siguiente;
  }
  return { orden: [...orden, ...sinMedir], km, minutos };
}

export const formatoMinutos = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`);
