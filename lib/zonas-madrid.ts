// Zonas de búsqueda y tipologías de rodaje para el buscador externo (cliente y servidor).

export const DISTRITOS_MADRID = [
  "Centro", "Arganzuela", "Retiro", "Salamanca", "Chamartín", "Tetuán", "Chamberí",
  "Fuencarral-El Pardo", "Moncloa-Aravaca", "Latina", "Carabanchel", "Usera", "Puente de Vallecas",
  "Moratalaz", "Ciudad Lineal", "Hortaleza", "Villaverde", "Villa de Vallecas", "Vicálvaro",
  "San Blas-Canillejas", "Barajas",
] as const;

export const MUNICIPIOS_CAM = [
  "Alcobendas", "Alcalá de Henares", "Boadilla del Monte", "Colmenar Viejo", "Coslada", "Getafe",
  "Leganés", "Las Rozas de Madrid", "Majadahonda", "Móstoles", "Pozuelo de Alarcón", "Rivas-Vaciamadrid",
  "San Sebastián de los Reyes", "Torrejón de Ardoz", "Tres Cantos", "Aranjuez", "San Lorenzo de El Escorial",
] as const;

export interface ZonaBusqueda {
  id: string;
  nombre: string;
  tipo: "cam" | "distrito" | "municipio" | "texto";
}

export const ZONA_CAM: ZonaBusqueda = { id: "cam", nombre: "Toda la Comunidad de Madrid", tipo: "cam" };

export function resolverZona(id: string): ZonaBusqueda {
  const valor = id.trim();
  if (!valor || valor === ZONA_CAM.id) return ZONA_CAM;
  const distrito = DISTRITOS_MADRID.find((nombre) => `distrito:${nombre}` === valor);
  if (distrito) return { id: valor, nombre: distrito, tipo: "distrito" };
  const municipio = MUNICIPIOS_CAM.find((nombre) => `municipio:${nombre}` === valor);
  if (municipio) return { id: valor, nombre: municipio, tipo: "municipio" };
  // Texto libre (compatibilidad con búsquedas anteriores).
  return { id: valor, nombre: valor, tipo: "texto" };
}

export interface PresetTipologia {
  id: string;
  etiqueta: string;
  tipoEspacio: string;
  // Términos que se lanzan (uno por consulta) en la zona elegida.
  terminos: string[];
  // Si la zona es toda la CAM, cada término se empareja con una de estas zonas.
  zonasPreferentes?: string[];
}

export const PRESETS_TIPOLOGIA: PresetTipologia[] = [
  {
    id: "naves",
    etiqueta: "Naves y Polígonos",
    tipoEspacio: "Nave industrial",
    terminos: ["nave industrial", "taller", "fábrica", "almacén"],
    zonasPreferentes: ["Carabanchel", "Villaverde", "Puente de Vallecas", "Coslada"],
  },
  {
    id: "institucional",
    etiqueta: "Institucional / Brutalismo",
    tipoEspacio: "Edificio institucional",
    terminos: ["ministerio", "facultad universidad", "edificio de oficinas", "centro cultural"],
  },
  {
    id: "palacetes",
    etiqueta: "Palacetes y Clásico",
    tipoEspacio: "Palacete",
    terminos: ["palacio", "edificio histórico", "embajada", "teatro", "biblioteca"],
  },
  {
    id: "bares",
    etiqueta: "Bares y Tabernas Castizas",
    tipoEspacio: "Local comercial",
    terminos: ["café histórico", "taberna", "restaurante clásico", "bar castizo"],
  },
  {
    id: "calles",
    etiqueta: "Calles y Plazas con Carácter",
    tipoEspacio: "Vía pública",
    terminos: ["plaza peatonal", "pasaje", "escalinata", "viaducto", "mirador"],
  },
  {
    id: "estaciones",
    etiqueta: "Estaciones y Parking",
    tipoEspacio: "Estación / Parking",
    terminos: ["aparcamiento subterráneo", "estación", "túnel", "gasolinera"],
  },
];
