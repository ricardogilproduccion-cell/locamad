// Tipologías de localización de rodaje y de archivo (España) y los valores sugeridos al elegir cada una.
// La tipología es texto libre en la ficha: estas son sugerencias, y cualquier otro valor (de un archivo antiguo, de una
// localización singular) se conserva tal cual.
import type { AmbitoEspacio } from "./gestion-localizacion";

export interface Tipologia {
  etiqueta: string;
  grupo: string;
  ambito: AmbitoEspacio;
  galibo: number | null;
  potencia: number;
  base: boolean;
  agua: boolean;
  accesoCarga: boolean;
  estilos: string[];
  color: string;
  /** Aparece como botón rápido en el formulario. */
  rapida?: boolean;
}

const t = (
  grupo: string,
  etiqueta: string,
  ambito: AmbitoEspacio,
  galibo: number | null,
  potencia: number,
  [base, agua, accesoCarga]: [boolean, boolean, boolean],
  estilos: string[],
  color: string,
  rapida = false,
): Tipologia => ({ grupo, etiqueta, ambito, galibo, potencia, base, agua, accesoCarga, estilos, color, rapida });

export const TIPOLOGIAS: readonly Tipologia[] = [
  t("Viviendas y portales", "Vivienda", "Interior", null, 15, [false, true, false], [], "#a4724f", true),
  t("Viviendas y portales", "Piso años 70-80", "Interior", null, 15, [false, true, false], ["Años 70-80 / Vintage"], "#a4724f", true),
  t("Viviendas y portales", "Piso señorial / burgués", "Interior", null, 15, [false, true, false], ["Clásico / Histórico"], "#9a6b4a"),
  t("Viviendas y portales", "Portal / escalera clásica", "Interior", null, 0, [false, false, false], ["Clásico / Histórico"], "#8f6f55"),
  t("Viviendas y portales", "Palacete / casa señorial", "Mixto", 3.5, 50, [true, true, true], ["Clásico / Histórico"], "#8a6a4d"),
  t("Hostelería y comercio", "Bar / cafetería tradicional", "Interior", null, 15, [false, true, false], ["Castizo / Madrid antiguo"], "#b0613f", true),
  t("Hostelería y comercio", "Taberna / restaurante", "Interior", null, 15, [false, true, false], ["Castizo / Madrid antiguo"], "#a8583a"),
  t("Hostelería y comercio", "Local comercial / escaparate", "Interior", null, 15, [false, true, false], [], "#b0613f", true),
  t("Hostelería y comercio", "Hotel / vestíbulo", "Interior", null, 50, [true, true, true], [], "#9b6a52"),
  t("Instituciones y servicios", "Edificio institucional / despacho", "Mixto", 4, 50, [true, true, true], [], "#7b7466", true),
  t("Instituciones y servicios", "Colegio / instituto", "Mixto", 4, 50, [true, true, true], [], "#76705f"),
  t("Instituciones y servicios", "Hospital / clínica", "Interior", 4, 100, [true, true, true], [], "#6f7a7a"),
  t("Instituciones y servicios", "Comisaría / juzgado", "Interior", null, 50, [true, true, true], [], "#6b6f78"),
  t("Cultura y religioso", "Iglesia / claustro", "Interior", null, 0, [false, false, false], ["Clásico / Histórico"], "#7a6a58"),
  t("Cultura y religioso", "Teatro / cine antiguo", "Interior", null, 100, [true, true, true], ["Clásico / Histórico"], "#7d5a58"),
  t("Industria y campo", "Nave industrial / taller", "Mixto", 4.5, 50, [true, true, true], ["Industrial"], "#6b6f74", true),
  t("Industria y campo", "Cantera / descampado", "Exterior", null, 0, [true, false, true], [], "#7a735f"),
  t("Industria y campo", "Finca rústica / cortijo", "Exterior", null, 0, [true, false, true], ["Rústico"], "#5f7d4a", true),
  t("Vía pública y transporte", "Vía pública", "Exterior", null, 0, [false, false, true], [], "#4b7a9b", true),
  t("Vía pública y transporte", "Plaza / calle histórica", "Exterior", null, 0, [false, false, true], ["Clásico / Histórico"], "#4f7590"),
  t("Vía pública y transporte", "Carretera secundaria / puerto", "Exterior", null, 0, [true, false, true], [], "#4b6f8a"),
  t("Vía pública y transporte", "Estación / andén", "Mixto", null, 100, [false, true, true], [], "#566f87"),
  t("Vía pública y transporte", "Azotea / mirador", "Exterior", null, 0, [false, false, false], [], "#5d7f8c"),
  t("Vía pública y transporte", "Parque / jardín", "Exterior", null, 0, [false, true, true], [], "#5f7d4a"),
];

export const GRUPOS_TIPOLOGIA = [...new Set(TIPOLOGIAS.map((tipologia) => tipologia.grupo))];

const normal = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es").trim();

// Para fichas antiguas con etiquetas que ya no están en la lista ("Nave industrial", "Local comercial"…).
const PARECIDOS: Array<[RegExp, string]> = [
  [/exterior|v[ií]a|calle|paseo|avenida/, "Vía pública"],
  [/plaza/, "Plaza / calle histórica"],
  [/parque|jard[ií]n/, "Parque / jardín"],
  [/nave|industrial|f[aá]brica|almac[eé]n|taller/, "Nave industrial / taller"],
  [/palacete|palacio|casa se[ñn]orial/, "Palacete / casa señorial"],
  [/vivienda|piso|casa|[aá]tico/, "Vivienda"],
  [/hospital|cl[ií]nica/, "Hospital / clínica"],
  [/comisar|juzgado/, "Comisaría / juzgado"],
  [/colegio|instituto|escuela/, "Colegio / instituto"],
  [/institucional|despacho|oficina|ministerio/, "Edificio institucional / despacho"],
  [/iglesia|claustro|convento|catedral/, "Iglesia / claustro"],
  [/teatro|cine/, "Teatro / cine antiguo"],
  [/hotel/, "Hotel / vestíbulo"],
  [/taberna|restaurante/, "Taberna / restaurante"],
  [/bar|cafeter/, "Bar / cafetería tradicional"],
  [/comercial|tienda|local|escaparate/, "Local comercial / escaparate"],
  [/finca|r[uú]stic|cortijo/, "Finca rústica / cortijo"],
  [/estaci[oó]n|and[eé]n/, "Estación / andén"],
  [/azotea|mirador/, "Azotea / mirador"],
  [/cantera|descampado|solar/, "Cantera / descampado"],
  [/carretera|puerto/, "Carretera secundaria / puerto"],
];

/** La tipología que corresponde a un texto (exacta o parecida), o null si es un valor propio. */
export function tipologiaDe(valor: string | null | undefined): Tipologia | null {
  const texto = normal(valor ?? "");
  if (!texto) return null;
  const exacta = TIPOLOGIAS.find((tipologia) => normal(tipologia.etiqueta) === texto);
  if (exacta) return exacta;
  const parecido = PARECIDOS.find(([patron]) => patron.test(texto))?.[1];
  return TIPOLOGIAS.find((tipologia) => tipologia.etiqueta === parecido) ?? null;
}

export const ESTILOS_FICHA = [
  "Años 50-60",
  "Años 70-80 / Vintage",
  "Años 90",
  "Posguerra / años 40-50",
  "Brutalismo",
  "Industrial",
  "Clásico / Histórico",
  "Isabelino / siglo XIX",
  "Barroco / Habsburgo",
  "Modernista / Art déco",
  "Racionalista",
  "Contemporáneo",
  "Minimalista",
  "Rústico",
  "Castizo / Madrid antiguo",
  "Decadente / abandonado",
  "Lujo / burgués",
] as const;

/** Entorno de la localización (se guarda en la gestión de la ficha). */
export const ENTORNOS = [
  { grupo: "Ciudad", opciones: ["Casco histórico", "Ensanche / barrio residencial", "Barrio obrero / periferia urbana", "Zona de oficinas / negocios"] },
  { grupo: "Fuera de la ciudad", opciones: ["Polígono industrial", "Periurbano / extrarradio", "Pueblo / casco antiguo", "Rural / campo", "Sierra / montaña", "Costa / puerto"] },
] as const;

/** Orientación y carácter de la luz (se guarda como orientación de la ficha). */
export const ORIENTACIONES_LUZ = [
  { grupo: "Orientación principal", opciones: ["Norte", "Noreste", "Este", "Sureste", "Sur", "Suroeste", "Oeste", "Noroeste"] },
  { grupo: "Carácter de la luz", opciones: ["Varias orientaciones", "Patio interior / luz cenital", "Luz filtrada / contraluz", "Sin luz natural / interior oscuro"] },
] as const;
