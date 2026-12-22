// En el móvil (desde 375 px) el nombre del proyecto de la cabecera ocupa hasta dos líneas y usa el sitio del icono de carpeta.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("el nombre del proyecto se parte en dos líneas en vez de cortarse", () => {
  const css = fuente("app/globals.css");
  const bloque = css.slice(css.indexOf("El nombre del proyecto, en dos líneas"));
  assert.match(bloque, /@media \(min-width: 375px\) \{\s*header\.cine-cabecera \.boton > \.lucide-folder-open \{\s*display: none;/);
  assert.match(bloque, /> span\.truncate \{\s*display: -webkit-box;\s*-webkit-box-orient: vertical;\s*-webkit-line-clamp: 2;/);
});
