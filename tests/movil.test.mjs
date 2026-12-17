// En un móvil (360–430 px) la app no puede tener desplazamiento horizontal. Aquí no hay navegador que mida: se vigila
// que no vuelvan las causas concretas que lo provocaban.
//
// Cómo ejecutarlo:  npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");

/** Contenido de todos los bloques `@media` cuya condición contiene `condicion`, sin lo que hay fuera. */
function enMedia(css, condicion) {
  let salida = "";
  for (const inicio of css.matchAll(/@media[^{]*\{/g)) {
    if (!inicio[0].includes(condicion)) continue;
    let i = inicio.index + inicio[0].length;
    const desde = i;
    for (let abiertas = 1; i < css.length && abiertas > 0; i++) {
      if (css[i] === "{") abiertas++;
      else if (css[i] === "}") abiertas--;
    }
    salida += css.slice(desde, i - 1);
  }
  return salida;
}
const regla = (css, selector) => {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`(?:^|\\n)\\s*${escapado}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
};

const globales = fuente("app/globals.css");
const movil = enMedia(globales, "max-width: 767px");
const estrecho = enMedia(globales, "max-width: 639px");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");

describe("desplegables de la cabecera", () => {
  for (const [nombre, archivo, etiqueta] of [
    ["Radar de luz", "app/components/RadarLuz.tsx", 'aria-label="A caza de luz"'],
    ["menú de proyectos", "app/components/GestionProyectos.tsx", 'aria-label="Proyectos"'],
  ]) {
    test(`${nombre}: en móvil ocupa el ancho de la cabecera; el ancho fijo es solo de md en adelante`, () => {
      const codigo = fuente(archivo);
      const clases = codigo.slice(codigo.indexOf(etiqueta)).match(/className="([^"]+)"/)[1].split(/\s+/);
      assert.ok(clases.includes("max-md:inset-x-3"));
      assert.ok(clases.includes("md:left-0"));
      assert.equal(clases.includes("left-0"), false);
      assert.equal(clases.some((clase) => /^w-\[/.test(clase)), false);
    });
  }

  test("sus botones no son el ancla en móvil (sin `relative` por debajo de md)", () => {
    assert.match(explorador, /<div className="shrink-0 md:relative">\s*<button\s*aria-expanded=\{radarAbierto\}/);
    assert.match(explorador, /<div className="min-w-0 shrink md:relative md:shrink-0">\s*<button\s*aria-expanded=\{gestionProyectos\}/);
  });
});

describe("textos largos", () => {
  test("una URL o un correo sin espacios se parten en móvil", () => {
    assert.match(movil, /:where\([^)]*\bp\b[^)]*\)\s*\{\s*overflow-wrap: anywhere;/);
  });

  test("la insignia de jornada, que lleva texto libre, puede ocupar varias líneas", () => {
    const insignia = regla(movil, '.tarjeta-insignias > .insignia-tec[data-tono="jornada"]');
    assert.match(insignia, /white-space: normal/);
    assert.match(insignia, /height: auto/);
  });

  test("los campos no bajan de 16 px en táctil: con menos, Safari en iPhone amplía la página y hay que arrastrarla", () => {
    const tactil = enMedia(globales, "(max-width: 767px) and (pointer: coarse)");
    assert.match(tactil, /select,[\s\S]*textarea[^{]*\{\s*font-size: 16px !important;/);
    assert.doesNotMatch(fuente("app/layout.tsx"), /maximumScale|userScalable/, "no se arregla prohibiendo el zoom");
  });
});

describe("pestañas, filtros y botones", () => {
  test("pestañas de la ficha: todas a la vista, sin carril", () => {
    const pestanas = regla(estrecho, ".ficha-bloques");
    assert.match(pestanas, /display: grid/);
    assert.match(pestanas, /grid-auto-columns: minmax\(0, 1fr\)/);
    assert.match(pestanas, /overflow-x: visible/);
  });

  test("tablero: las columnas se apilan", () => {
    const tablero = regla(estrecho, ".tablero");
    assert.match(tablero, /grid-auto-flow: row/);
    assert.match(tablero, /overflow-x: visible/);
  });

  test("filtros de vista=cliente: envuelven", () => {
    const pildoras = regla(enMedia(fuente("app/presentacion.css"), "max-width: 767px"), ".presentacion .pr-pildoras");
    assert.match(pildoras, /flex-wrap: wrap/);
    assert.match(pildoras, /overflow-x: visible/);
  });

  test("chips de categorías y plantillas: envuelven", () => {
    for (const [archivo, patron] of [
      ["app/components/CapturaRapida.tsx", /className="([^"]+)" data-captura-categorias/],
      ["app/components/ModalFormularioLocalizacion.tsx", /className="([^"]+)">\s*\{TIPOLOGIAS\.filter\(\(tipologia\) => tipologia\.rapida\)/],
    ]) {
      assert.match(fuente(archivo).match(patron)[1], /max-md:flex-wrap/, archivo);
    }
  });

  test("grupos de opciones del dossier y del Centro de Mando: envuelven", () => {
    assert.match(regla(movil, ".segmento-movil"), /flex-wrap: wrap/);
    for (const etiqueta of ["Alcance del dossier", "Tema del dossier", "Formato del dossier"]) {
      const linea = explorador.split("\n").find((l) => l.includes(`aria-label={t("${etiqueta}")}`));
      assert.match(linea, /segmento-movil/, etiqueta);
    }
    assert.match(fuente("app/components/PanelControlProyecto.tsx"), /className="segmento-movil [^"]*" role="tablist"/);
  });
});

describe("la hoja del dossier", () => {
  // Área útil de la vista previa en un móvil de 360 px.
  const UTIL = 310;
  for (const archivo of ["app/components/DossierLujo.tsx", "app/components/DossierEditorial.tsx"]) {
    test(`${archivo}: la escala mínima deja caber la hoja en 360 px`, () => {
      const minimo = Number(fuente(archivo).match(/Math\.max\(([\d.]+), entrada\.contentRect\.width \/ 1123\)/)[1]);
      assert.ok(minimo * 1123 <= UTIL, `${minimo} × 1123 = ${Math.round(minimo * 1123)} px`);
    });
  }
});

describe("sin parches", () => {
  test("html y body no esconden el desbordamiento con overflow-x", () => {
    for (const archivo of ["app/globals.css", "app/presentacion.css"]) {
      for (const [, selector, cuerpo] of fuente(archivo).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (!/(^|[\s,])(html|body)\s*(,|$)/.test(selector.trim())) continue;
        assert.doesNotMatch(cuerpo, /overflow-x:\s*(hidden|clip)/, `${archivo}: ${selector.trim()}`);
      }
    }
    assert.doesNotMatch(fuente("app/layout.tsx"), /overflow-x-(hidden|clip)/);
  });
});
