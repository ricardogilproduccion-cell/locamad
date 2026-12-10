// Límites de los envíos de sincronización, compartidos por el navegador y las rutas /api/supabase/*.

/**
 * Tope del JSON `extra` de una localización. Con todos los módulos al máximo (historial, secuencias, croquis,
 * anotaciones, radar de época, planta…) una ficha ronda los 70 000 caracteres: el tope deja margen sobre eso.
 */
export const MAX_EXTRA_CARACTERES = 100_000;
export const MAX_FILAS_LOTE = 25;
/** Tamaño a partir del cual el navegador parte un envío en dos. */
export const MAX_CARACTERES_LOTE = 300_000;
/** Tope de la petición en las rutas: cabe un lote completo y sigue por debajo del límite de la función (4,5 MB). */
export const MAX_BYTES_SINCRONIZACION = 2_000_000;

/** Primer lote de la lista: hasta `maxElementos` y sin pasar de `maxCaracteres`. Un elemento grande viaja solo. */
export function primerLote<T>(lista: readonly T[], medir: (elemento: T) => unknown, maxElementos: number, maxCaracteres = MAX_CARACTERES_LOTE): T[] {
  const lote: T[] = [];
  let total = 0;
  for (const elemento of lista) {
    const tamano = JSON.stringify(medir(elemento) ?? null).length;
    if (lote.length >= maxElementos || (lote.length > 0 && total + tamano > maxCaracteres)) break;
    lote.push(elemento);
    total += tamano;
  }
  return lote;
}
