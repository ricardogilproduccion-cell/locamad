// Tanda de mejora · Bloque 1: el inspector no tapa el mapa en la vista dividida.
// - El mapa mide cuánto lo tapa el inspector y centra y encuadra en la parte que queda a la vista.
// - «Capas», el GPS y el indicador se apartan a la izquierda del inspector y vuelven al cerrarlo.
// - De 768 a 1439 px el inspector es más estrecho.
//
// Cómo ejecutarlo:  npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const mapa = fuente("app/components/MapaLocalizaciones.tsx");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const globals = fuente("app/globals.css");
const cinematic = fuente("app/cinematic.css");

describe("El mapa sabe cuánto lo tapa el inspector", () => {
  test("solo mide en escritorio y con el inspector abierto (sin tarjeta flotante)", () => {
    assert.match(mapa, /const panel = !fichaFlotante && window\.innerWidth >= 768 \? document\.querySelector<HTMLElement>\('\.cine-inspector'\) : null;/);
    // offsetLeft, y no getBoundingClientRect: la animación de entrada del inspector no falsea la medida.
    assert.match(mapa, /caja\.right - panel\.offsetLeft \+ 12/);
    assert.match(mapa, /window\.addEventListener\('resize', medir\);\s*return \(\) => window\.removeEventListener\('resize', medir\);/);
  });

  test("centra la localización en la parte visible y encuadra sin contar la tapada", () => {
    assert.match(mapa, /map\.project\(punto, zoom\)\.add\(\[margen \/ 2, 0\]\)/);
    assert.match(mapa, /map\.flyTo\(centroVisible\(map, \[latNum, lngNum\], zoom\), zoom,/);
    assert.match(mapa, /map\.setView\(centroVisible\(map, \[latNum, lngNum\], zoom\), zoom, \{ animate: false \}\)/);
    assert.match(mapa, /paddingBottomRight: \[40 \+ margenPanelRef\.current, 40\]/);
  });

  test("la vista del cliente no cambia: sin indicarlo, el mapa sigue con su tarjeta flotante y nada que apartar", () => {
    assert.match(mapa, /fichaFlotante = true,/);
    assert.match(explorador, /fichaFlotante=\{!\(datosInspector && !localizacionActiva\)\}/);
  });
});

describe("Los controles se apartan", () => {
  test("«Capas», el GPS y el indicador se mueven con la medida del mapa", () => {
    assert.match(globals, /\.mapa-capas,\s*\.mapa-flotantes-derecha \{\s*translate: calc\(-1 \* var\(--margen-panel, 0px\)\) 0;/);
    assert.ok(explorador.includes('className="mapa-flotantes-derecha absolute right-4'));
    assert.ok(explorador.includes('className="mapa-indicador absolute left-4'));
    assert.match(globals, /\[data-panel-abierto\] \.mapa-capas \{\s*top: 4\.25rem;/);
  });

  test("en la franja estrecha, «Capas» se queda en su icono y se despliega con su ancho normal", () => {
    assert.match(mapa, /toggleAttribute\('data-mapa-estrecho', valor > 0 && \(caja\?\.width \?\? 0\) - valor < 288\)/);
    assert.match(globals, /\[data-mapa-estrecho\] \.mapa-capas:has\(\.mapa-capas-cuerpo\) \{[^}]*z-index: 970;[^}]*width: 17\.5rem;/);
  });

  test("de 768 a 1439 px el inspector es más estrecho", () => {
    assert.match(cinematic, /@media \(min-width: 768px\) and \(max-width: 1439px\) \{\s*\.cine-inspector \{\s*width: 22\.5rem;/);
  });
});
