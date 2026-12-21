// Tanda de mejora · Bloque 3: el aviso de las zonas del mapa (ZBEDEP, Plaza Elíptica…) no se sale de la pantalla.
// Leaflet carga su hoja después y no deja partir líneas: con las dos clases, la regla propia gana. Leaflet pone el aviso a un
// lado del dedo según la mitad del mapa en que esté; si nunca pasa de media pantalla, cabe siempre.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("el aviso de zona parte líneas y no pasa de media pantalla", () => {
  const css = fuente("app/globals.css");
  const regla = css.match(/\.leaflet-tooltip\.locamad-capa-tooltip \{[^}]+\}/)?.[0] ?? "";
  assert.match(regla, /max-width: min\(260px, calc\(50vw - 1\.5rem\)\);/);
  assert.match(regla, /white-space: normal;/);
  assert.match(fuente("app/components/MapaLocalizaciones.tsx"), /bindTooltip\(TEXTO_ZBEDEP, \{ sticky: true, className: 'locamad-capa-tooltip' \}\)/);
});
