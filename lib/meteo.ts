/** Previsión a 5 días de Open-Meteo (API gratuita, sin clave). Solo se envían las coordenadas. */

export interface DiaMeteo {
  /** AAAA-MM-DD en horario de Madrid. */
  fecha: string;
  codigo: number;
  tmax: number;
  tmin: number;
  lluvia: number | null;
  viento: number | null;
  rachas: number | null;
  /** HH:MM en horario de Madrid. */
  amanecer: string;
  atardecer: string;
}

export type IconoTiempo = "sol" | "parcial" | "nublado" | "niebla" | "llovizna" | "lluvia" | "nieve" | "tormenta";

export function describirCodigo(codigo: number): { icono: IconoTiempo; etiqueta: string } {
  if (codigo === 0) return { icono: "sol", etiqueta: "Despejado" };
  if (codigo === 1 || codigo === 2) return { icono: "parcial", etiqueta: "Poco nuboso" };
  if (codigo === 3) return { icono: "nublado", etiqueta: "Nublado" };
  if (codigo === 45 || codigo === 48) return { icono: "niebla", etiqueta: "Niebla" };
  if (codigo >= 51 && codigo <= 57) return { icono: "llovizna", etiqueta: "Llovizna" };
  if ((codigo >= 61 && codigo <= 67) || (codigo >= 80 && codigo <= 82)) return { icono: "lluvia", etiqueta: "Lluvia" };
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return { icono: "nieve", etiqueta: "Nieve" };
  if (codigo >= 95) return { icono: "tormenta", etiqueta: "Tormenta" };
  return { icono: "nublado", etiqueta: "Nublado" };
}

export type NivelAviso = "ok" | "atencion" | "alto";

/** Umbrales orientativos de viento para rodaje (racha máxima en km/h). */
export function nivelViento(rachas: number | null, viento: number | null): NivelAviso {
  const valor = Math.max(rachas ?? 0, viento ?? 0);
  if (valor >= 40) return "alto";
  if (valor >= 25) return "atencion";
  return "ok";
}

export function nivelLluvia(probabilidad: number | null): NivelAviso {
  if ((probabilidad ?? 0) >= 60) return "alto";
  if ((probabilidad ?? 0) >= 30) return "atencion";
  return "ok";
}

/** Hora mágica aproximada: la hora previa al ocaso y la posterior al orto. */
export function horaMagica(amanecer: string, atardecer: string) {
  const mover = (hhmm: string, minutos: number) => {
    const [h, m] = hhmm.split(":").map(Number);
    const total = (((h * 60 + m + minutos) % 1440) + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  return {
    mananaDesde: amanecer,
    mananaHasta: mover(amanecer, 60),
    tardeDesde: mover(atardecer, -60),
    tardeHasta: atardecer,
  };
}

const esNumero = (valor: unknown): valor is number => typeof valor === "number" && Number.isFinite(valor);
const hora = (iso: unknown) => (typeof iso === "string" && /T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : "—");

const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { momento: number; datos: DiaMeteo[] }>();

export async function cargarPrevision(latitud: number, longitud: number, senal?: AbortSignal): Promise<DiaMeteo[]> {
  const clave = `${latitud.toFixed(4)},${longitud.toFixed(4)}`;
  const guardado = cache.get(clave);
  if (guardado && Date.now() - guardado.momento < CACHE_MS) return guardado.datos;

  const parametros = new URLSearchParams({
    latitude: latitud.toFixed(5),
    longitude: longitud.toFixed(5),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset",
    timezone: "Europe/Madrid",
    forecast_days: "5",
    wind_speed_unit: "kmh",
  });
  const respuesta = await fetch(`https://api.open-meteo.com/v1/forecast?${parametros}`, { signal: senal });
  if (!respuesta.ok) throw new Error(`Open-Meteo ${respuesta.status}`);
  const cuerpo = (await respuesta.json()) as { daily?: Record<string, unknown[]> };
  const d = cuerpo.daily;
  if (!d || !Array.isArray(d.time)) throw new Error("Respuesta de previsión no válida");

  const datos: DiaMeteo[] = [];
  d.time.forEach((fecha, i) => {
    const tmax = d.temperature_2m_max?.[i];
    const tmin = d.temperature_2m_min?.[i];
    if (typeof fecha !== "string" || !esNumero(tmax) || !esNumero(tmin)) return;
    const codigo = d.weather_code?.[i];
    const lluvia = d.precipitation_probability_max?.[i];
    const viento = d.wind_speed_10m_max?.[i];
    const rachas = d.wind_gusts_10m_max?.[i];
    datos.push({
      fecha,
      codigo: esNumero(codigo) ? codigo : 3,
      tmax,
      tmin,
      lluvia: esNumero(lluvia) ? lluvia : null,
      viento: esNumero(viento) ? viento : null,
      rachas: esNumero(rachas) ? rachas : null,
      amanecer: hora(d.sunrise?.[i]),
      atardecer: hora(d.sunset?.[i]),
    });
  });
  if (datos.length === 0) throw new Error("Sin datos de previsión");
  cache.set(clave, { momento: Date.now(), datos });
  return datos;
}
