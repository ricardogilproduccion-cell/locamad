// Mejora 23 (Mejora 21 del plan): dirección de arte cinemática. Comprobaciones sobre las fuentes: capas de superficie de Sala
// Oscura, grano sin imágenes externas, visor de las tarjetas, dock, foco y que el cambio sea solo de presentación en pantalla.
//
// Cómo ejecutarlo:  npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");
const css = fuente("app/direccion-arte.css");

describe("superficies y paleta", () => {
  test("se carga la última, sin recursos externos", () => {
    assert.match(fuente("app/layout.tsx"), /import "\.\/cinematic\.css";\nimport "\.\/direccion-arte\.css";/);
    assert.doesNotMatch(css, /url\((?!"data:image\/svg\+xml|%23g\))/);
    assert.doesNotMatch(css, /@import/);
  });

  test("base, tarjeta y panel elevado de Sala Oscura", () => {
    assert.match(css, /--sup-base: #0c0e0d;\s*--sup-tarjeta: #121614;\s*--sup-panel: #181e1b;/);
    const tema = fuente("app/tema-oscuro.css");
    assert.match(tema, /\.bg-white \{ background-color: #121614; \}/i);
    assert.match(tema, /\.bg-\\\[\\#FBFAF6\\\] \{ background-color: #121614; \}/);
    assert.match(tema, /\.bg-\\\[\\#F5F3EE\\\] \{ background-color: #0C0E0D; \}/);
  });

  test("filetes translúcidos: dorado en las tarjetas y blanco para separar", () => {
    const tema = fuente("app/tema-oscuro.css");
    assert.match(tema, /\.border-\\\[\\#D6D3D1\\\] \{ border-color: #c5a45d29; \}/);
    assert.match(tema, /border-color: #ffffff(12|1a)\b/);
    assert.match(tema, /\.border-\\\[\\#D6D3D1\\\]\\\/70 \{ border-color: rgb\(197 164 93 \/ 0\.1\d?\); \}/);
  });

  test("las hojas escritas a mano ya no usan las superficies antiguas", () => {
    for (const hoja of ["globals", "estudio", "jornada", "lookbook", "presentacion"]) {
      assert.doesNotMatch(fuente(`app/${hoja}.css`), /#(0d0d0c|161614|1b1b19|20201e|262321)\b/i, hoja);
    }
  });
});

describe("visor, insignias y dock", () => {
  test("grano en el fondo, nunca como capa encima del contenido", () => {
    assert.match(css, /--grano: url\("data:image\/svg\+xml,[^"]*feTurbulence/);
    assert.doesNotMatch(css, /body::(before|after)/);
  });

  test("las escuadras y el degradado quedan dentro de la foto y no reciben el puntero", () => {
    assert.match(css, /\.tarjeta-foto-caja,\n  \.foto-cine-caja \{\n    isolation: isolate;/);
    assert.match(css, /\.tarjeta-foto-caja::before,[\s\S]*?pointer-events: none;/);
    assert.match(css, /\.tarjeta-foto-caja::after,[\s\S]*?pointer-events: none;/);
    assert.match(fuente("app/components/MesaDeLuz.tsx"), /foto-cine-caja/);
  });

  test("la selección se marca en dorado y la elevación respeta reducir movimiento", () => {
    assert.match(css, /:is\(\.tarjeta-activa, \[data-seleccionada\]\)/);
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /data-seleccionada=\{seleccionada \? "" : undefined\}/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*transform: none;/);
  });

  test("la vista activa del dock va en dorado", () => {
    assert.match(css, /\.selector-vista-opcion\[aria-pressed="true"\],[\s\S]*?color: var\(--oro\);/);
  });
});

describe("solo pantalla y sin pisar a los componentes", () => {
  test("todas las reglas van en pantalla o en reducir movimiento: la impresión no cambia", () => {
    const fuera = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(layer base|media screen|media \(prefers-reduced-motion: reduce\)) \{[\s\S]*?\n\}/g, "");
    assert.equal(fuera.trim(), "");
  });

  test("transiciones y foco van en la capa base, por debajo de las utilidades", () => {
    assert.match(css, /@layer base \{[\s\S]*transition:[\s\S]*180ms[\s\S]*:focus-visible \{\s*outline: 2px solid var\(--foco\);/);
  });
});
