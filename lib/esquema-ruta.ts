// Proyección de puntos (latitud, longitud) a un lienzo plano para el esquema de la ruta del día. Puro y con pruebas.

export interface PuntoGeo {
  clave: string;
  latitud: number;
  longitud: number;
}

export interface EsquemaProyectado {
  ancho: number;
  alto: number;
  puntos: Map<string, { x: number; y: number }>;
}

/**
 * Proyecta los puntos dentro de un lienzo `ancho × alto` con `margen`, conservando las proporciones (la longitud se corrige
 * con el coseno de la latitud media) y con el norte arriba. Un solo punto, o todos coincidentes, quedan centrados.
 */
export function proyectarEsquema(puntos: readonly PuntoGeo[], ancho: number, alto: number, margen: number): EsquemaProyectado {
  const validos = puntos.filter((p) => Number.isFinite(p.latitud) && Number.isFinite(p.longitud));
  const resultado = new Map<string, { x: number; y: number }>();
  if (validos.length === 0) return { ancho, alto, puntos: resultado };
  const latMedia = validos.reduce((suma, p) => suma + p.latitud, 0) / validos.length;
  const k = Math.cos((latMedia * Math.PI) / 180);
  const xs = validos.map((p) => p.longitud * k);
  const ys = validos.map((p) => p.latitud);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const anchoGeo = maxX - minX;
  const altoGeo = maxY - minY;
  const util = { ancho: Math.max(1, ancho - margen * 2), alto: Math.max(1, alto - margen * 2) };
  // Escala única para no deformar; con extensión nula no hay escala y todo va al centro.
  const escala = anchoGeo === 0 && altoGeo === 0 ? 0 : Math.min(anchoGeo > 0 ? util.ancho / anchoGeo : Infinity, altoGeo > 0 ? util.alto / altoGeo : Infinity);
  const ocupadoX = anchoGeo * escala;
  const ocupadoY = altoGeo * escala;
  const origenX = margen + (util.ancho - ocupadoX) / 2;
  const origenY = margen + (util.alto - ocupadoY) / 2;
  validos.forEach((p, i) => {
    resultado.set(p.clave, { x: origenX + (xs[i] - minX) * escala, y: origenY + (maxY - ys[i]) * escala });
  });
  return { ancho, alto, puntos: resultado };
}
