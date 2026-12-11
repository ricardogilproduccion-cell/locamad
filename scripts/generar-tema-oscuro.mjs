/**
 * Genera app/tema-oscuro.css ("Sala Oscura (negro tinta)") a partir de los colores que usan las clases
 * Tailwind del proyecto. Recorre app/ y lib/, localiza utilidades de color con valor arbitrario
 * (bg-[#F8F8F6], text-[#1F2420], border-[#E7E5E0]/50, hover:bg-[#F1F4F1]...) y emite una regla
 * equivalente bajo html[data-theme="dark"], solo para pantalla (la impresión sigue en claro).
 *
 * Uso:  npm run tema:generar     (repetir si se añaden colores nuevos a las clases)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const SALIDA = join(RAIZ, "app", "tema-oscuro.css");

// ---------- Paleta de destino ----------
const PAGINA = "#0C0E0D";
const TARJETA = "#121614";
const ELEVADO = "#181E1B";
const ELEVADO_2 = "#1E2522";
// Filetes translúcidos (#rrggbbaa): blanco para separar, dorado apagado #C5A45D para el borde de tarjeta.
const BORDE_SUAVE = "#ffffff12";
const BORDE = "#ffffff1a";
const BORDE_FUERTE = "#c5a45d29";
const BORDE_CONTROL = "#ffffff2e";
const ACENTO = "#1F5440";
const ACENTO_OSCURO = "#1B3B2B";
const ACENTO_LINEA = "#46B58A";
const TEXTO_ACENTO = "#7FDDB3";

const MARCA = new Set(["#14362b", "#0e271f", "#183d32", "#315d48", "#244b39", "#1f4a3a", "#285c3e", "#2c6b44"]);

// ---------- Utilidades de color ----------
const normalizar = (hex) => {
  let h = hex.toLowerCase();
  if (h.length === 4) h = "#" + [...h.slice(1)].map((c) => c + c).join("");
  return h.slice(0, 7);
};
const aRgb = (hex) => {
  const h = normalizar(hex);
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const aHsl = (hex) => {
  const [r, g, b] = aRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};
const deHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("");
};

/** Devuelve el color oscuro equivalente (hex) o null si el color ya funciona sobre fondo oscuro. */
function mapear(util, hexOriginal) {
  const hex = normalizar(hexOriginal);
  const [h, s, l] = aHsl(hex);
  const neutro = s < 0.2;
  const esMarca = MARCA.has(hex);

  if (util === "bg") {
    if (hex === "#f4f1ea" || hex === "#f5f3ee") return PAGINA; // fondos de papel: en sala, la base
    if (hex === "#fbf9f6") return TARJETA;
    if (esMarca) return hex === "#0e271f" ? ACENTO_OSCURO : ACENTO;
    if (l >= 0.99) return TARJETA;
    if (l >= 0.965 && neutro) return PAGINA;
    if (l >= 0.965 && h >= 30 && h <= 75) return TARJETA; // papel cálido casi blanco: es una tarjeta, no un aviso
    if (l >= 0.92 && neutro) return ELEVADO;
    if (l >= 0.86 && neutro) return ELEVADO_2;
    if (l >= 0.8) return deHsl(h, Math.min(0.5, s * 0.55), 0.13 + (1 - l) * 0.6);
    return null; // medios y oscuros (puntos, barras, superposiciones) se mantienen
  }
  if (util === "text" || util === "fill" || util === "stroke" || util === "decoration" || util === "caret") {
    if (l >= 0.9) return null; // blanco sobre fondos de color: se mantiene
    if (esMarca) return TEXTO_ACENTO;
    if (neutro) {
      if (l < 0.2) return "#F4F1EA";
      if (l < 0.35) return "#D9D5CB";
      if (l < 0.5) return "#B0AB9F";
      return "#8F8A7F";
    }
    if (l < 0.55) return deHsl(h, Math.min(0.65, Math.max(0.35, s)), 0.72);
    return null;
  }
  if (util === "border" || util === "divide" || util === "outline" || util === "ring") {
    if (esMarca) return ACENTO_LINEA;
    if (neutro) {
      if (l >= 0.92) return BORDE_SUAVE;
      if (l >= 0.86) return BORDE;
      if (l >= 0.78) return BORDE_FUERTE;
      if (l >= 0.55) return BORDE_CONTROL;
      return null; // bordes oscuros (escala del mapa, etc.)
    }
    if (l >= 0.7) return deHsl(h, Math.min(0.4, s * 0.5), 0.27);
    return null;
  }
  if (util === "accent") return esMarca ? ACENTO_LINEA : null;
  return null;
}

// ---------- Selectores ----------
const escapar = (texto) => texto.replace(/[^A-Za-z0-9_-]/g, (c) => "\\" + c);
const PROPIEDAD = {
  bg: "background-color",
  text: "color",
  border: "border-color",
  divide: "border-color",
  outline: "outline-color",
  ring: "--tw-ring-color",
  accent: "accent-color",
  fill: "fill",
  stroke: "stroke",
  decoration: "text-decoration-color",
  caret: "caret-color",
};
const BREAKPOINTS = { sm: "40rem", md: "48rem", lg: "64rem", xl: "80rem", "2xl": "96rem" };
const PSEUDO = {
  hover: ":hover",
  focus: ":focus",
  "focus-visible": ":focus-visible",
  "focus-within": ":focus-within",
  active: ":active",
  disabled: ":disabled",
  first: ":first-child",
  last: ":last-child",
  empty: ":empty",
  placeholder: "::placeholder",
};
const GRUPO = { "group-hover": ":hover", "group-focus": ":focus", "group-focus-within": ":focus-within" };

/** Convierte las variantes de una clase en { media, antes, despues }; null si no se soportan. */
function resolverVariantes(variantes) {
  const media = [];
  let antes = "";
  let despues = "";
  for (const variante of variantes) {
    if (BREAKPOINTS[variante]) media.push(`(min-width: ${BREAKPOINTS[variante]})`);
    else if (PSEUDO[variante]) despues += PSEUDO[variante];
    else if (GRUPO[variante]) antes += `.group${GRUPO[variante]} `;
    else return null; // print:, sm:max, etc.: no se generan
  }
  return { media, antes, despues };
}

function colorCss(hex, alfa) {
  if (alfa === undefined) return hex;
  const [r, g, b] = aRgb(hex);
  // En un color ya translúcido (#rrggbbaa) el modificador de la clase solo lo atenúa a medias: multiplicado se perdería el filete.
  const opacidad = hex.length === 9 ? (parseInt(hex.slice(7), 16) / 255) * (0.5 + alfa / 200) : alfa / 100;
  return `rgb(${r} ${g} ${b} / ${opacidad.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")})`;
}

// ---------- Recorrido de ficheros ----------
function listar(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) {
      if (nombre === "node_modules" || nombre === ".next") continue;
      salida.push(...listar(ruta));
    } else if (/\.(tsx?|jsx?)$/.test(nombre)) salida.push(ruta);
  }
  return salida;
}

const fuentes = [...listar(join(RAIZ, "app")), ...listar(join(RAIZ, "lib"))];
const patronHex = /(?<![\w\[\]#-])((?:[\w-]+:)*)(bg|text|border|ring|divide|accent|outline|fill|stroke|decoration|caret)-\[(#[0-9a-fA-F]{3,8})\](?:\/(\d{1,3}))?(?![\w-])/g;
const patronBlanco = /(?<![\w\[\]#-])((?:[\w-]+:)*)bg-white(?:\/(\d{1,3}))?(?![\w-])/g;

const reglas = new Map(); // clave de clase -> { selector, media, declaracion }

function registrar(variantes, util, hex, alfaTexto, claseCompleta) {
  const resuelto = resolverVariantes(variantes);
  if (!resuelto) return;
  const oscuro = mapear(util, hex);
  if (!oscuro) return;
  const alfa = alfaTexto === undefined ? undefined : Number(alfaTexto);
  const clase = "." + escapar(claseCompleta);
  const base = util === "divide" ? `${clase} > :not(:last-child)` : clase;
  const selector = `html[data-theme="dark"] ${resuelto.antes}${base}${resuelto.despues}`;
  const declaracion = `${PROPIEDAD[util]}: ${colorCss(oscuro, alfa)};`;
  reglas.set(claseCompleta, { selector, media: resuelto.media, declaracion });
}

for (const ruta of fuentes) {
  const texto = readFileSync(ruta, "utf8");
  for (const m of texto.matchAll(patronHex)) {
    const [completa, variantesTexto, util, hex, alfa] = m;
    const variantes = variantesTexto ? variantesTexto.split(":").filter(Boolean) : [];
    registrar(variantes, util, hex, alfa, completa);
  }
  for (const m of texto.matchAll(patronBlanco)) {
    const [completa, variantesTexto, alfa] = m;
    const variantes = variantesTexto ? variantesTexto.split(":").filter(Boolean) : [];
    registrar(variantes, "bg", "#ffffff", alfa, completa);
  }
}

// ---------- Emisión ----------
const ordenadas = [...reglas.entries()].sort(([a], [b]) => a.localeCompare(b));
const sinMedia = ordenadas.filter(([, r]) => r.media.length === 0);
const conMedia = ordenadas.filter(([, r]) => r.media.length > 0);

// Las reglas con variantes de pseudo-clase deben ir después de las base para ganar por orden.
const peso = ([, r]) => (r.selector.includes(":hover") || r.selector.includes(":focus") || r.selector.includes(":active") ? 1 : 0);
sinMedia.sort((a, b) => peso(a) - peso(b));

const lineas = [
  "/* GENERADO por scripts/generar-tema-oscuro.mjs: no editar a mano (npm run tema:generar). */",
  "/* Tema \"Verde Noche Profundo\". Solo pantalla: la impresión conserva la paleta clara. */",
  `/* Página ${PAGINA} · Tarjetas ${TARJETA} · Bordes ${BORDE} */`,
  "@media screen {",
];
for (const [, r] of sinMedia) lineas.push(`  ${r.selector} { ${r.declaracion} }`);
for (const [, r] of conMedia) {
  lineas.push(`  @media ${r.media.join(" and ")} { ${r.selector} { ${r.declaracion} } }`);
}
lineas.push("}", "");

writeFileSync(SALIDA, lineas.join("\n"));
console.log(`${relative(RAIZ, SALIDA)}: ${reglas.size} reglas desde ${fuentes.length} ficheros`);
