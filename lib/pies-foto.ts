// Pies de foto (descripción de tiro) por imagen. Se guardan en la gestión de la localización
// (locations.extra.gestion.piesFoto), ligados a la FOTO y no a su posición, para que sobrevivan al reordenar.
// Se muestran también en ?vista=cliente: no son un campo privado.

export type PiesFoto = Record<string, string>;

export const MAX_PIE = 80;

export const EJEMPLOS_PIE = ["Contraplano calle", "Interior despacho", "Acceso camiones", "Fachada principal", "Plano general", "Tiro desde la puerta"] as const;

/** Clave estable de una foto: su URL, o una huella si es una imagen incrustada (data URL). */
export function claveFoto(url: string) {
  if (!url.startsWith("data:") && url.length <= 600) return url;
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `d:${(h >>> 0).toString(16)}-${url.length}`;
}

export const pieDe = (pies: PiesFoto | undefined, url: string) => {
  const valor = pies?.[claveFoto(url)];
  return typeof valor === "string" ? valor : "";
};

export function conPie(pies: PiesFoto | undefined, url: string, texto: string): PiesFoto {
  const copia = { ...(pies ?? {}) };
  if (texto.trim()) copia[claveFoto(url)] = texto.slice(0, MAX_PIE);
  else delete copia[claveFoto(url)];
  return copia;
}

/** Deja solo los pies de las fotos indicadas. */
export function podarPies(pies: PiesFoto | undefined, fotos: readonly string[]): PiesFoto {
  const copia: PiesFoto = {};
  for (const foto of fotos) {
    const pie = pieDe(pies, foto).trim();
    if (pie) copia[claveFoto(foto)] = pie.slice(0, MAX_PIE);
  }
  return copia;
}

/** Al subir una foto cambia su URL (data → bucket): el pie la acompaña. */
export function migrarPies(pies: PiesFoto | undefined, antes: readonly string[], despues: readonly string[]): PiesFoto {
  const copia = { ...(pies ?? {}) };
  antes.forEach((foto, i) => {
    const nueva = despues[i];
    const pie = pieDe(pies, foto);
    if (nueva && nueva !== foto && pie) {
      copia[claveFoto(nueva)] = pie;
      delete copia[claveFoto(foto)];
    }
  });
  return copia;
}
