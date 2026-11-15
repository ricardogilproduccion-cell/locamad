// Autodetección aproximada de ZBEDEP Distrito Centro (Madrid).

const CODIGOS_POSTALES_CENTRO = ["28004", "28005", "28012", "28013", "28014"];

// Perímetro aproximado (rectángulo) de Distrito Centro.
const PERIMETRO_CENTRO = {
  latMin: 40.4025,
  latMax: 40.4285,
  lngMin: -3.726,
  lngMax: -3.6865,
};

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function detectarZbedepCentro(datos: {
  direccion?: string | null;
  distritoBarrio?: string | null;
  municipio?: string | null;
  latitud: number;
  longitud: number;
}): boolean {
  const direccion = datos.direccion ?? "";
  const distrito = datos.distritoBarrio ?? "";
  const municipio = normalizar(datos.municipio ?? "");

  if (CODIGOS_POSTALES_CENTRO.some((codigo) => direccion.includes(codigo))) return true;

  const enMadrid = municipio === "" || municipio.includes("madrid");
  if (enMadrid && /\bcentro\b/.test(normalizar(`${direccion} ${distrito}`))) return true;

  return (
    datos.latitud >= PERIMETRO_CENTRO.latMin &&
    datos.latitud <= PERIMETRO_CENTRO.latMax &&
    datos.longitud >= PERIMETRO_CENTRO.lngMin &&
    datos.longitud <= PERIMETRO_CENTRO.lngMax
  );
}
