// Tanda de mejora · Cambio 2: en la ficha del móvil, las herramientas de la foto van en una sola fila con rótulos cortos
// y sin miniaturas (las fotos se pasan con las flechas), para que las pestañas se vean nada más abrirla.
// El rótulo largo sigue ahí para los lectores de pantalla; desde 768 px todo queda como antes.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("cada herramienta tiene rótulo largo y corto", () => {
  const estudio = fuente("app/components/EstudioFotografico.tsx");
  assert.match(estudio, /<span className="es-largo">\{t\("Visor de cámara"\)\}<\/span>\s*<span aria-hidden="true" className="es-corto">\s*\{t\("Visor"\)\}/);
  assert.match(estudio, /<span className="es-largo">\{t\("Añadir nota sobre la foto"\)\}<\/span>\s*<span aria-hidden="true" className="es-corto">\s*\{t\("Añadir nota"\)\}/);
  const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
  assert.match(explorador, /<span className="es-largo">\{t\("Cambiar portada"\)\}<\/span>\s*<span aria-hidden="true" className="es-corto">\s*\{t\("Portada"\)\}/);
});

test("los rótulos cortos nuevos están traducidos", () => {
  const i18n = fuente("lib/i18n.ts");
  assert.match(i18n, /"Visor": "Viewfinder",/);
  assert.match(i18n, /"Añadir nota": "Add note",/);
});

test("en el móvil la barra va en una fila y sin miniaturas", () => {
  const css = fuente("app/globals.css");
  assert.match(css, /\.es-corto \{\n  display: none;\n\}/);
  const movil = css.slice(css.indexOf("las herramientas de la foto en una sola fila y sin miniaturas"));
  assert.match(movil, /\.ficha-interna \.es-tira \{\n    display: none;/);
  assert.match(movil, /\.ficha-interna \.es-bajo > \.es-barra:not\(\.es-barra-visor\) \{\n    flex-wrap: nowrap;/);
  assert.match(movil, /\.ficha-interna \.es-corto \{\n    display: inline;/);
  assert.match(movil, /\.ficha-interna \.es-largo \{\n    position: absolute;/);
});
