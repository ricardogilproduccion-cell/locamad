// «Hoy» baja hasta la primera parada: se pide solo desde ese botón y una sola vez.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const plan = fuente("app/components/PlanJornada.tsx");

test("solo «Hoy» pide bajar, y solo si hay jornada de hoy o próxima", () => {
  assert.equal(explorador.match(/bajar: Boolean\(destino\)/g)?.length, 1);
  assert.doesNotMatch(explorador, /bajar: true/);
  assert.match(explorador, /bajarAParadas=\{jornadaFoco\?\.bajar\}\s*onBajado=\{jornadaBajada\}/);
});

test("se baja una vez, solo si hay paradas, y se avisa de que ya está", () => {
  assert.match(plan, /if \(hayParadas\) listaParadas\.current\?\.scrollIntoView\(\{ block: "start" \}\);\s*onBajado\?\.\(\);/);
  assert.match(explorador, /const jornadaBajada = useCallback\(\(\) => setJornadaFoco\(\(foco\) => foco && \{ \.\.\.foco, bajar: false \}\), \[\]\);/);
});

test("la parada queda arriba con un pequeño margen en el móvil", () => {
  assert.match(fuente("app/globals.css"), /\[data-paradas-jornada\] \{\s*scroll-margin-top: calc\(1rem \+ env\(safe-area-inset-top, 0px\)\);/);
});
