// Fase de producción de cada fotografía de una localización: Scouting inicial, Prueba de luz / encuadre, Ambientación / Arte
// y Cierre / Wrap-out. Sirve para comparar el estado original del espacio con las pruebas, la ambientación y la entrega.
// Como los pies y las etiquetas de toma, se guarda en la gestión de la localización (extra.gestion.fasesFoto), ligada a la
// FOTO y no a su posición. Solo se anotan las fases distintas de la de por defecto: las fotos que ya existían son
// «Scouting inicial» sin tocar nada. INTERNO: fasesFoto no está en la lista blanca de privacidad, así que no sale para
// invitados, vista=cliente ni el Dossier de cliente.
import { claveFoto } from "./pies-foto";

export type FaseFoto = "scouting" | "luz" | "arte" | "cierre";

export interface DefinicionFase {
  id: FaseFoto;
  etiqueta: string;
  /** Rótulo breve para chips y leyendas. */
  corta: string;
}

export const FASE_POR_DEFECTO: FaseFoto = "scouting";

export const FASES_FOTO: readonly DefinicionFase[] = [
  { id: "scouting", etiqueta: "Scouting inicial", corta: "Scouting" },
  { id: "luz", etiqueta: "Prueba de luz / encuadre", corta: "Luz / encuadre" },
  { id: "arte", etiqueta: "Ambientación / Arte", corta: "Arte" },
  { id: "cierre", etiqueta: "Cierre / Wrap-out", corta: "Cierre" },
];

/** Fase de cada foto; solo contiene las que no son la de por defecto. */
export type FasesFoto = Record<string, FaseFoto>;

const FASES_VALIDAS = new Set<string>(FASES_FOTO.map((fase) => fase.id));
const esFase = (valor: unknown): valor is FaseFoto => typeof valor === "string" && FASES_VALIDAS.has(valor);
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Normaliza lo que venga de almacenamiento: solo fases conocidas y distintas de la de por defecto. */
export function leerFases(valor: unknown): FasesFoto {
  if (!esObjeto(valor)) return {};
  const salida: FasesFoto = {};
  for (const [clave, fase] of Object.entries(valor)) if (esFase(fase) && fase !== FASE_POR_DEFECTO) salida[clave] = fase;
  return salida;
}

export const etiquetaFase = (fase: FaseFoto) => FASES_FOTO.find((f) => f.id === fase)?.etiqueta ?? fase;
export const etiquetaCortaFase = (fase: FaseFoto) => FASES_FOTO.find((f) => f.id === fase)?.corta ?? fase;

/** Fase de una foto: «Scouting inicial» si nunca se etiquetó. */
export const faseDe = (mapa: FasesFoto | undefined, url: string): FaseFoto => {
  const fase = mapa?.[claveFoto(url)];
  return esFase(fase) ? fase : FASE_POR_DEFECTO;
};

/** Asigna la fase a una foto. Volver a la de por defecto borra la entrada. */
export function asignarFase(mapa: FasesFoto | undefined, url: string, fase: FaseFoto): FasesFoto {
  const copia: FasesFoto = { ...(mapa ?? {}) };
  const clave = claveFoto(url);
  if (!esFase(fase) || fase === FASE_POR_DEFECTO) delete copia[clave];
  else copia[clave] = fase;
  return copia;
}

/** Deja solo las fases de las fotos indicadas. */
export function podarFases(mapa: FasesFoto | undefined, fotos: readonly string[]): FasesFoto {
  const copia: FasesFoto = {};
  for (const foto of fotos) {
    const fase = faseDe(mapa, foto);
    if (fase !== FASE_POR_DEFECTO) copia[claveFoto(foto)] = fase;
  }
  return copia;
}

/** Al subir una foto cambia su URL (data → bucket): su fase la acompaña. */
export function migrarFases(mapa: FasesFoto | undefined, antes: readonly string[], despues: readonly string[]): FasesFoto {
  const copia: FasesFoto = { ...(mapa ?? {}) };
  antes.forEach((foto, i) => {
    const nueva = despues[i];
    const fase = faseDe(mapa, foto);
    if (nueva && nueva !== foto && fase !== FASE_POR_DEFECTO) {
      copia[claveFoto(nueva)] = fase;
      delete copia[claveFoto(foto)];
    }
  });
  return copia;
}

export type FiltroFase = FaseFoto | "todas";

/** Fotos de una fase (o todas), conservando el orden de la galería. */
export const fotosDeFase = (fotos: readonly string[], mapa: FasesFoto | undefined, filtro: FiltroFase): string[] =>
  filtro === "todas" ? [...fotos] : fotos.filter((foto) => faseDe(mapa, foto) === filtro);

/** Cuántas fotos hay en cada fase. */
export function contarPorFase(fotos: readonly string[], mapa: FasesFoto | undefined): Record<FaseFoto, number> {
  const cuenta: Record<FaseFoto, number> = { scouting: 0, luz: 0, arte: 0, cierre: 0 };
  for (const foto of fotos) cuenta[faseDe(mapa, foto)] += 1;
  return cuenta;
}

/**
 * Pareja inicial del comparador: la primera foto del scouting inicial frente a la más avanzada de las demás fases
 * (cierre, después arte, después luz). Si solo hay una fase, las dos primeras fotos. Índices dentro de `fotos`.
 */
export function parejaDeComparacion(fotos: readonly string[], mapa: FasesFoto | undefined): [number, number] {
  if (fotos.length < 2) return [0, 0];
  const original = fotos.findIndex((foto) => faseDe(mapa, foto) === "scouting");
  if (original >= 0) {
    for (const fase of ["cierre", "arte", "luz"] as const) {
      const otra = fotos.findIndex((foto) => faseDe(mapa, foto) === fase);
      if (otra >= 0) return [original, otra];
    }
  }
  return [0, 1];
}
