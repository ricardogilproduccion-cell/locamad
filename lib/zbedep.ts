// Autodetección aproximada de ZBEDEP (Distrito Centro y Plaza Elíptica) de Madrid.
// La geometría y las reglas viven en lib/madridNormativa.ts.
import { evaluarNormativaMadrid } from "./madridNormativa";
import { esComunidadDeMadrid } from "./territorio";

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

interface DatosZbedep {
  direccion?: string | null;
  distritoBarrio?: string | null;
  municipio?: string | null;
  latitud: number;
  longitud: number;
}

// Un punto que el mapa sitúa en otra comunidad (Toledo, Valladolid, Tenerife…) tampoco es ZBEDEP.
const enOtraComunidad = (datos: DatosZbedep) => !esComunidadDeMadrid({ municipio: datos.municipio, direccion: datos.direccion, latitud: datos.latitud, longitud: datos.longitud });

// Un municipio distinto de Madrid nunca es ZBEDEP (aunque tenga un distrito llamado "Centro").
function esMadrid(municipio?: string | null) {
  const normal = normalizar(municipio ?? "");
  return normal === "" || normal.includes("madrid");
}

/** ZBEDEP Distrito Centro (perímetro aproximado, distrito "Centro" o código postal de la zona). */
export function detectarZbedepCentro(datos: DatosZbedep): boolean {
  if (!esMadrid(datos.municipio) || enOtraComunidad(datos)) return false;
  return evaluarNormativaMadrid(datos.latitud, datos.longitud, datos.distritoBarrio ?? undefined, datos.direccion ?? undefined).enZbedepCentro;
}

/** Cualquiera de las ZBEDEP: Distrito Centro o entorno de Plaza Elíptica. */
export function detectarZbedep(datos: DatosZbedep): boolean {
  if (!esMadrid(datos.municipio) || enOtraComunidad(datos)) return false;
  return evaluarNormativaMadrid(datos.latitud, datos.longitud, datos.distritoBarrio ?? undefined, datos.direccion ?? undefined).enZbedep;
}
