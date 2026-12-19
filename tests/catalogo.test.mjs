// Mejora visual · Fase 3: el catálogo.
// - Controles en dos filas: título y acciones; ámbito, zona, filtros, encuadre y los filtros activos.
// - Tarjeta compacta en Lista y mapa (foto a la izquierda, acciones en «⋯»); la Mesa de Luz conserva la foto grande.
// - Etiquetas por urgencia y «+N» con las que no caben: nada desaparece.
// - Tablero con columnas vacías más estrechas; Comparador sin el nombre repetido y con los botones comunes.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const tablero = fuente("app/components/TableroEstados.tsx");
const comparador = fuente("app/components/ComparadorCaraACara.tsx");
let temporal;
let C;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-catalogo-"));
  const entrada = join(temporal, "componentes.tsx");
  const salida = join(temporal, "componentes.mjs");
  writeFileSync(
    entrada,
    `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FilaEtiquetas from "${de("app/components/FilaEtiquetas")}";
import { CintaTecnica } from "${de("app/components/CintaTecnica")}";
import { SelectorEncuadre } from "${de("app/components/MesaDeLuz")}";
export { ordenPorUrgencia, cuantasCaben } from "${de("app/components/FilaEtiquetas")}";
export { DICCIONARIO_EN } from "${de("lib/i18n")}";
const pintar = (componente, props, ...hijos) => renderToStaticMarkup(createElement(componente, props, ...hijos));
export const fila = (props, textos) => pintar(FilaEtiquetas, props, ...textos.map((texto) => createElement("span", { key: texto, className: "etiqueta" }, texto)));
export const cinta = (props) => pintar(CintaTecnica, props);
export const encuadre = (props) => pintar(SelectorEncuadre, props);`,
  );
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    external: ["react", "react-dom", "next", "lucide-react", "@supabase/supabase-js", "suncalc"],
  });
  C = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

describe("Etiquetas por urgencia", () => {
  test("primero los problemas, luego los avisos, después lo conforme y al final lo informativo", () => {
    assert.deepEqual(C.ordenPorUrgencia(["jornada", "ok", "zona", "problema", "neutro", "aviso"]), [3, 2, 5, 1, 0, 4]);
  });
  test("a igual urgencia se respeta el orden, y un tono desconocido no se cuela delante", () => {
    assert.deepEqual(C.ordenPorUrgencia(["problema", "problema"]), [0, 1]);
    assert.deepEqual(C.ordenPorUrgencia([null, "ok", undefined, "problema"]), [3, 1, 0, 2]);
    assert.deepEqual(C.ordenPorUrgencia([]), []);
  });
  test("se enseñan las que caben, dejando sitio a «+N» solo si hace falta", () => {
    assert.equal(C.cuantasCaben([100, 100, 100], 320, 10, 30), 3); // justas: sin «+N»
    assert.equal(C.cuantasCaben([100, 100, 100], 319, 10, 30), 2);
    // Dos etiquetas (210) más «+N» con su hueco (40) piden 250.
    assert.equal(C.cuantasCaben([100, 100, 100], 250, 10, 30), 2);
    assert.equal(C.cuantasCaben([100, 100, 100], 249, 10, 30), 1);
  });
  test("siempre queda al menos una a la vista", () => {
    assert.equal(C.cuantasCaben([300, 50], 120, 10, 30), 1);
    assert.equal(C.cuantasCaben([], 120, 10, 30), 0);
  });
  test("todas las etiquetas están en la página aunque no quepan", () => {
    const html = C.fila({ unaLinea: true, ordenar: true, etiqueta: "Etiquetas técnicas", final: "Limpiar todo" }, ["Uno", "Dos", "Tres"]);
    for (const texto of ["Uno", "Dos", "Tres", "Limpiar todo"]) assert.ok(html.includes(texto), texto);
    assert.ok(html.includes('aria-label="Etiquetas técnicas"'));
  });
});

describe("Controles del catálogo", () => {
  const barra = explorador.slice(explorador.indexOf('aria-label={t("Barra de herramientas del catálogo")}'));
  test("ámbito, zona, filtros, encuadre y filtros activos, en ese orden y en la misma barra", () => {
    const puestos = ["Ámbito de búsqueda", "data-filtro-territorio", "SelectorEncuadre", "filtros-activos"].map((texto) => barra.indexOf(texto));
    assert.ok(puestos.every((puesto) => puesto > 0), JSON.stringify(puestos));
    assert.deepEqual([...puestos].sort((a, b) => a - b), puestos);
  });
  test("exportar el dossier es un botón secundario", () => {
    const hasta = explorador.indexOf('{`${t("Exportar Dossier PDF")} (${filtradas.length})`}');
    assert.ok(hasta > 0);
    const boton = explorador.slice(explorador.lastIndexOf("<button", hasta), hasta);
    assert.match(boton, /className="boton boton-secundario"/);
  });
  test("el encuadre es un desplegable que enseña el formato elegido", () => {
    const html = C.encuadre({ ajustes: { encuadre: "16:9" }, onChange() {} });
    assert.equal((html.match(/<button/g) ?? []).length, 1);
    assert.match(html, /aria-label="Encuadre: 16:9/);
  });
});

describe("Tarjeta compacta", () => {
  test("solo en escritorio y fuera de la Mesa de Luz", () => {
    assert.match(explorador, /const tarjetasCompactas = escritorio && vista !== "galeria";/);
  });
  test("el menú «⋯» reúne todas las acciones, y eliminar solo aparece para quien puede gestionar", () => {
    const menu = explorador.slice(explorador.indexOf("const opcionesMenu: OpcionMenuAcciones[]"), explorador.indexOf("const menuTarjeta ="));
    for (const trozo of ['t("Ver ficha")', "accionesTarjeta.map", "urlGoogleMaps(", "urlStreetView(", "URL_VISOR_CATASTRO"]) assert.ok(menu.includes(trozo), trozo);
    assert.match(menu, /\.\.\.\(puedeGestionar\s*\?\s*\[\s*\{\s*id: "eliminar"/);
  });
  test("el estado interno no se pinta cuando hay que ocultar lo interno", () => {
    assert.match(explorador, /const pildoraEstado = ocultarInterno \? null : \(/);
  });
  test("en la foto pequeña quedan solo los LED, con su nombre accesible", () => {
    const props = { escena: "01", categoria: "Palacio", encuadre: "16:9", leds: [] };
    assert.equal(C.cinta({ ...props, soloLeds: true }), "");
    assert.ok(C.cinta(props).includes("Palacio"));
  });
});

describe("Tablero y Comparador", () => {
  test("las columnas vacías del Tablero siguen ahí, más estrechas", () => {
    assert.ok(tablero.includes('"minmax(15rem, 1fr)" : "minmax(9rem, 10rem)"'));
    assert.ok(tablero.includes('data-vacia={propias.length === 0 ? "" : undefined}'));
  });
  test("el Comparador lee el nombre una vez: el selector solo ofrece cambiarla", () => {
    assert.ok(comparador.includes('<option value="">{t("Cambiar por…")}</option>'));
    assert.doesNotMatch(comparador, /<option value=\{l\.id\}>/);
  });
  test("sus botones son los comunes y ninguno es el principal de la pantalla", () => {
    assert.equal((comparador.match(/className="boton boton-(secundario|discreto) comparador-accion/g) ?? []).length, 3);
    assert.ok(!comparador.includes("boton-principal"));
  });
});

test("los textos nuevos tienen su traducción al inglés", () => {
  for (const texto of ["Tu catálogo y, además, sitios nuevos en internet", "Solo las localizaciones guardadas", "Solo sitios nuevos en internet", "Ver todas las etiquetas", "Ver todos los filtros activos", "Quitar del Dossier/Ruta", "Cambiar por otra localización", "Cambiar por…"])
    assert.ok(C.DICCIONARIO_EN[texto], texto);
});
