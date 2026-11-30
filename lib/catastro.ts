// Referencia catastral a partir de coordenadas, con el servicio público de la Dirección General del Catastro.
// El navegador lo llama directamente (admite CORS) y solo se envían la latitud y la longitud.

export interface ReferenciaCatastral {
  /** 14 caracteres: identifica la parcela. */
  referencia: string;
  /** Dirección oficial según el Catastro. */
  direccion: string;
}

const SERVICIO = "https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR";

export const urlCatastroParcela = (referencia: string) =>
  `https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx?refcat=${encodeURIComponent(referencia)}`;

interface Respuesta {
  Consulta_RCCOORResult?: { coordenadas?: { coord?: Array<{ pc?: { pc1?: string; pc2?: string }; ldt?: string }> } };
}

const cache = new Map<string, Promise<ReferenciaCatastral | null>>();

/** Devuelve la parcela bajo el punto, o null si no hay (plazas, calles, parques). Los fallos de red se reintentan. */
export function consultarCatastro(latitud: number, longitud: number): Promise<ReferenciaCatastral | null> {
  const clave = `${latitud.toFixed(6)},${longitud.toFixed(6)}`;
  let consulta = cache.get(clave);
  if (!consulta) {
    consulta = fetch(`${SERVICIO}?CoorX=${longitud}&CoorY=${latitud}&SRS=EPSG:4326`, { signal: AbortSignal.timeout(10000) })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const parcela = ((await respuesta.json()) as Respuesta).Consulta_RCCOORResult?.coordenadas?.coord?.[0];
        const referencia = `${parcela?.pc?.pc1 ?? ""}${parcela?.pc?.pc2 ?? ""}`;
        return /^[0-9A-Z]{14}$/i.test(referencia) ? { referencia, direccion: parcela?.ldt?.trim() ?? "" } : null;
      })
      .catch(() => {
        cache.delete(clave);
        return null;
      });
    cache.set(clave, consulta);
  }
  return consulta;
}
