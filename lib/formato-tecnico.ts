// Formato de los metadatos técnicos que se muestran en estilo monoespaciado (coordenadas, kW, gálibo, contadores 01/01).
// Puro y con pruebas: la interfaz solo coloca el texto.

const relleno = (n: number, digitos = 2) => String(Math.max(0, Math.trunc(n))).padStart(digitos, "0");

/** "03/12": posición sobre total con ceros a la izquierda (mínimo dos dígitos, más si el total lo exige). */
export function formatearContador(posicion: number, total: number): string {
  const digitos = Math.max(2, String(Math.max(0, Math.trunc(total))).length);
  return `${relleno(posicion, digitos)}/${relleno(total, digitos)}`;
}

/** Coordenadas en grados decimales con hemisferio: "40.4168N 3.7038W". Cadena vacía si no son válidas. */
export function formatearCoordenadas(latitud: unknown, longitud: unknown, decimales = 4): string {
  if (typeof latitud !== "number" || typeof longitud !== "number" || !Number.isFinite(latitud) || !Number.isFinite(longitud)) return "";
  if (Math.abs(latitud) > 90 || Math.abs(longitud) > 180) return "";
  const lat = `${Math.abs(latitud).toFixed(decimales)}${latitud >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(longitud).toFixed(decimales)}${longitud >= 0 ? "E" : "W"}`;
  return `${lat} ${lon}`;
}

const numeroLimpio = (valor: number) => (Number.isInteger(valor) ? String(valor) : String(Math.round(valor * 100) / 100));

/** "15 kW" o cadena vacía si no hay dato. */
export function formatearPotencia(kw: number | null | undefined): string {
  return typeof kw === "number" && Number.isFinite(kw) && kw >= 0 ? `${numeroLimpio(kw)} kW` : "";
}

/** "4 m" (altura libre máxima para camiones) o cadena vacía si no hay dato. */
export function formatearGalibo(metros: number | null | undefined): string {
  return typeof metros === "number" && Number.isFinite(metros) && metros > 0 ? `${numeroLimpio(metros)} m` : "";
}
