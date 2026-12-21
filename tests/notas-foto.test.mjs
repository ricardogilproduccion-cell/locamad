// Tanda de mejora · Cambio 3: «Notas (0)» ya no sale marcado como activo cuando la foto no tiene notas.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("el botón de notas solo se marca cuando hay notas que enseñar", () => {
  const estudio = fuente("app/components/EstudioFotografico.tsx");
  assert.match(estudio, /<button aria-pressed=\{verNotas && notas\.length > 0\} onClick=\{\(\) => setVerNotas\(\(v\) => !v\)\} type="button">/);
  assert.match(estudio, /\{verNotas && notas\.length > 0 \? <Eye aria-hidden="true" size=\{14\} \/> : <EyeOff aria-hidden="true" size=\{14\} \/>\}/);
});
