// Etiquetas de toma por fotografía (Exterior, Interior, Día, Noche…). Como los pies de foto, se guardan en la gestión
// de la localización (extra.gestion.etiquetasFoto) ligadas a la FOTO y no a su posición, para sobrevivir al reordenar.
// «Acceso / Base» es información logística: solo la ve el equipo de gestión; el resto puede salir en el enlace de cliente.
import { claveFoto } from "./pies-foto";

export interface EtiquetaFoto {
  id: string;
  etiqueta: string;
  /** Puede mostrarse en ?vista=cliente, para invitados y en el Dossier de cliente. */
  publica: boolean;
}

export const ETIQUETAS_FOTO: readonly EtiquetaFoto[] = [
  { id: "exterior", etiqueta: "Exterior", publica: true },
  { id: "interior", etiqueta: "Interior", publica: true },
  { id: "acceso", etiqueta: "Acceso / Base", publica: false },
  { id: "dia", etiqueta: "Día", publica: true },
  { id: "noche", etiqueta: "Noche", publica: true },
  { id: "contraplano", etiqueta: "Contraplano", publica: true },
];

export type EtiquetasFoto = Record<string, string[]>;

const IDS = new Set(ETIQUETAS_FOTO.map((e) => e.id));
const PUBLICAS = new Set(ETIQUETAS_FOTO.filter((e) => e.publica).map((e) => e.id));

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Normaliza lo que venga de almacenamiento: solo etiquetas conocidas, sin repetidas y en el orden del catálogo. */
export function leerEtiquetas(valor: unknown): EtiquetasFoto {
  if (!esObjeto(valor)) return {};
  const salida: EtiquetasFoto = {};
  for (const [clave, lista] of Object.entries(valor)) {
    if (!Array.isArray(lista)) continue;
    const ids = ETIQUETAS_FOTO.filter((e) => lista.includes(e.id)).map((e) => e.id);
    if (ids.length > 0) salida[clave] = ids;
  }
  return salida;
}

export const etiquetasDe = (mapa: EtiquetasFoto | undefined, url: string): string[] => {
  const lista = mapa?.[claveFoto(url)];
  return Array.isArray(lista) ? lista.filter((id) => IDS.has(id)) : [];
};

/** Marca o desmarca una etiqueta en una foto. Día y Noche son excluyentes entre sí. */
export function alternarEtiqueta(mapa: EtiquetasFoto | undefined, url: string, id: string): EtiquetasFoto {
  if (!IDS.has(id)) return { ...(mapa ?? {}) };
  const copia: EtiquetasFoto = { ...(mapa ?? {}) };
  const clave = claveFoto(url);
  const actuales = etiquetasDe(mapa, url);
  let nuevas: string[];
  if (actuales.includes(id)) nuevas = actuales.filter((x) => x !== id);
  else {
    nuevas = [...actuales, id];
    if (id === "dia") nuevas = nuevas.filter((x) => x !== "noche");
    if (id === "noche") nuevas = nuevas.filter((x) => x !== "dia");
  }
  const ordenadas = ETIQUETAS_FOTO.filter((e) => nuevas.includes(e.id)).map((e) => e.id);
  if (ordenadas.length > 0) copia[clave] = ordenadas;
  else delete copia[clave];
  return copia;
}

/** Deja solo las etiquetas de las fotos indicadas. */
export function podarEtiquetas(mapa: EtiquetasFoto | undefined, fotos: readonly string[]): EtiquetasFoto {
  const copia: EtiquetasFoto = {};
  for (const foto of fotos) {
    const ids = etiquetasDe(mapa, foto);
    if (ids.length > 0) copia[claveFoto(foto)] = ids;
  }
  return copia;
}

/** Al subir una foto cambia su URL (data → bucket): sus etiquetas la acompañan. */
export function migrarEtiquetas(mapa: EtiquetasFoto | undefined, antes: readonly string[], despues: readonly string[]): EtiquetasFoto {
  const copia: EtiquetasFoto = { ...(mapa ?? {}) };
  antes.forEach((foto, i) => {
    const nueva = despues[i];
    const ids = etiquetasDe(mapa, foto);
    if (nueva && nueva !== foto && ids.length > 0) {
      copia[claveFoto(nueva)] = ids;
      delete copia[claveFoto(foto)];
    }
  });
  return copia;
}

/** Solo las etiquetas que pueden salir del equipo de gestión. */
export function etiquetasPublicas(mapa: unknown): EtiquetasFoto {
  const salida: EtiquetasFoto = {};
  for (const [clave, ids] of Object.entries(leerEtiquetas(mapa))) {
    const visibles = ids.filter((id) => PUBLICAS.has(id));
    if (visibles.length > 0) salida[clave] = visibles;
  }
  return salida;
}

/** Texto corto para pies y leyendas: «Exterior · Noche». */
export const textoEtiquetas = (ids: readonly string[]) =>
  ETIQUETAS_FOTO.filter((e) => ids.includes(e.id)).map((e) => e.etiqueta).join(" · ");

/** Primera foto con la etiqueta indicada (para elegir el «Día» y la «Noche» del comparador). */
export const fotoConEtiqueta = (fotos: readonly string[], mapa: EtiquetasFoto | undefined, id: string): string | null =>
  fotos.find((foto) => etiquetasDe(mapa, foto).includes(id)) ?? null;

/** Pies de foto con sus etiquetas por delante («Exterior · Noche · Fachada principal»), listos para visores y estudios. */
export function leyendasFotos(fotos: readonly string[], pies: Record<string, string> | undefined, etiquetas: EtiquetasFoto | undefined): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const foto of fotos) {
    const pie = typeof pies?.[claveFoto(foto)] === "string" ? pies[claveFoto(foto)] : "";
    const leyenda = [textoEtiquetas(etiquetasDe(etiquetas, foto)), pie].filter(Boolean).join(" · ");
    if (leyenda) salida[claveFoto(foto)] = leyenda;
  }
  return salida;
}
