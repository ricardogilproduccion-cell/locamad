// Mejora visual · ajustes finales del catálogo en escritorio.
// - Pantallas de unos 1024 px: título y botones en la misma fila y tarjeta más baja (caben tres enteras).
// - Pantallas muy anchas (desde 1900 px): dos columnas de tarjetas.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const globals = fuente("app/globals.css");

test("desde 1900 px (118,75 rem) la lista pasa a dos columnas", () => {
  // En rem, como los demás saltos: en px, Tailwind la ordena antes que `md:grid-cols-1` y no se aplicaría.
  assert.ok(explorador.includes("md:grid-cols-1 md:gap-3 min-[118.75rem]:grid-cols-2"));
});

test("la tarjeta estrecha se usa a unos 1024 px y con dos columnas justas, y solo quita las coordenadas", () => {
  const desde = globals.indexOf("@media (min-width: 768px) and (max-width: 1199px), (min-width: 1900px) and (max-width: 2199px)");
  assert.ok(desde > 0);
  const regla = globals.slice(desde, globals.indexOf("/* Catálogo estrecho", desde));
  assert.match(regla, /> \[data-dato="GPS"\] \{\s*display: none;/);
  assert.equal(regla.match(/display: none/g).length, 1);
  assert.ok(explorador.includes("<div data-dato={dato.rotulo} key={dato.rotulo}>"));
});

test("con el catálogo estrecho, título y botones comparten fila", () => {
  assert.match(globals, /@container \(max-width: 30rem\) \{\s*\.catalogo-titulo \{[\s\S]*?\.catalogo-rotulo \{\s*display: contents;/);
  assert.ok(explorador.includes('className="catalogo-rotulo min-w-0"'));
});
