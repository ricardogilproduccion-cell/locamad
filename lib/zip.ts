// Escritor mínimo de archivos ZIP (método «store», sin compresión): lo justo para empaquetar el PDF, el CSV y las
// imágenes (que ya van comprimidas) sin añadir dependencias. Nombres en UTF-8. Lógica pura, también usable desde pruebas.

export interface EntradaZip {
  /** Ruta dentro del ZIP con «/» como separador; las carpetas se crean solas. */
  nombre: string;
  datos: Uint8Array;
  fecha?: Date;
}

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

export function crc32(datos: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < datos.length; i += 1) c = TABLA_CRC[(c ^ datos[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const texto = (valor: string) => new TextEncoder().encode(valor);

/** Fecha y hora en el formato MS-DOS que usa ZIP (años desde 1980; mínimo 1980). */
function fechaDos(fecha: Date) {
  const anio = Math.max(1980, fecha.getFullYear());
  return {
    hora: (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | Math.floor(fecha.getSeconds() / 2),
    dia: ((anio - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate(),
  };
}

/** Normaliza una ruta: sin barras iniciales ni «..», sin caracteres reservados de Windows y con «/» como separador. */
export function rutaSegura(ruta: string): string {
  return ruta
    .replace(/\\/g, "/")
    .split("/")
    .map((parte) => parte.replace(/[<>:"|?*\u0000-\u001f]/g, "").replace(/[. ]+$/g, "").trim())
    .filter((parte) => parte !== "" && parte !== "." && parte !== "..")
    .join("/");
}

const MAX_ENTRADAS = 65_535;
const MAX_BYTES = 0xffffffff;

/** Construye el ZIP. Lanza si hay demasiadas entradas, nombres repetidos o más de 4 GB (sin soporte ZIP64). */
export function crearZip(entradas: readonly EntradaZip[], ahora: Date = new Date()): Uint8Array {
  if (entradas.length > MAX_ENTRADAS) throw new Error("Demasiados archivos para un ZIP.");
  const nombres = new Set<string>();
  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let desplazamiento = 0;

  for (const entrada of entradas) {
    const nombre = rutaSegura(entrada.nombre);
    if (!nombre) throw new Error("Nombre de archivo vacío en el ZIP.");
    if (nombres.has(nombre)) throw new Error(`Nombre repetido en el ZIP: ${nombre}`);
    nombres.add(nombre);
    const nombreBytes = texto(nombre);
    const { hora, dia } = fechaDos(entrada.fecha ?? ahora);
    const crc = crc32(entrada.datos);
    const tamano = entrada.datos.length;

    const local = new Uint8Array(30 + nombreBytes.length);
    const vl = new DataView(local.buffer);
    vl.setUint32(0, 0x04034b50, true);
    vl.setUint16(4, 20, true); // versión necesaria
    vl.setUint16(6, 0x0800, true); // bit 11: nombre en UTF-8
    vl.setUint16(8, 0, true); // store
    vl.setUint16(10, hora, true);
    vl.setUint16(12, dia, true);
    vl.setUint32(14, crc, true);
    vl.setUint32(18, tamano, true);
    vl.setUint32(22, tamano, true);
    vl.setUint16(26, nombreBytes.length, true);
    vl.setUint16(28, 0, true);
    local.set(nombreBytes, 30);

    const central = new Uint8Array(46 + nombreBytes.length);
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true);
    vc.setUint16(4, 20, true);
    vc.setUint16(6, 20, true);
    vc.setUint16(8, 0x0800, true);
    vc.setUint16(10, 0, true);
    vc.setUint16(12, hora, true);
    vc.setUint16(14, dia, true);
    vc.setUint32(16, crc, true);
    vc.setUint32(20, tamano, true);
    vc.setUint32(24, tamano, true);
    vc.setUint16(28, nombreBytes.length, true);
    vc.setUint32(42, desplazamiento, true);
    central.set(nombreBytes, 46);

    locales.push(local, entrada.datos);
    centrales.push(central);
    desplazamiento += local.length + tamano;
    if (desplazamiento > MAX_BYTES) throw new Error("El ZIP supera los 4 GB.");
  }

  const tamanoCentral = centrales.reduce((suma, c) => suma + c.length, 0);
  const fin = new Uint8Array(22);
  const vf = new DataView(fin.buffer);
  vf.setUint32(0, 0x06054b50, true);
  vf.setUint16(8, entradas.length, true);
  vf.setUint16(10, entradas.length, true);
  vf.setUint32(12, tamanoCentral, true);
  vf.setUint32(16, desplazamiento, true);

  const total = desplazamiento + tamanoCentral + fin.length;
  const salida = new Uint8Array(total);
  let posicion = 0;
  for (const bloque of [...locales, ...centrales, fin]) {
    salida.set(bloque, posicion);
    posicion += bloque.length;
  }
  return salida;
}
