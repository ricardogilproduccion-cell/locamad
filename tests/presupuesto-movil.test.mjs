// Tanda de mejora · Cambio 1: en el móvil, el resumen del presupuesto ocupa una sola línea («Total proyectado … · % consumido»)
// y se despliega al tocarlo. Desde 768 px se sigue viendo entero, como antes.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("en el móvil el presupuesto va plegado y en pantallas mayores se ve entero", () => {
  const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
  assert.match(explorador, /import PresupuestoPlegable from "\.\/PresupuestoPlegable";/);
  assert.match(explorador, /const Presupuesto = escritorio \? BarraPresupuesto : PresupuestoPlegable;/);
});

test("la línea plegada dice el total y se despliega al tocarla", () => {
  const plegable = fuente("app/components/PresupuestoPlegable.tsx");
  assert.match(plegable, /aria-expanded=\{abierto\}/);
  assert.match(plegable, /aria-controls=\{id\}/);
  assert.match(plegable, /t\("Total proyectado"\)/);
  assert.match(plegable, /t\("consumido"\)/);
  // Al desplegarse enseña el resumen completo de siempre, con todas sus acciones.
  assert.match(plegable, /\{abierto && \(\s*<div className="mt-2" id=\{id\}>\s*<BarraPresupuesto \{\.\.\.props\} \/>/);
});

test("la línea plegada tiene estilo propio y avisa en color si se pasa del objetivo", () => {
  const css = fuente("app/globals.css");
  assert.match(css, /\.presupuesto-plegable-boton \{/);
  assert.match(css, /\.presupuesto-plegable-consumo\[data-alerta="excedido"\] \{/);
  assert.match(css, /html\[data-theme="dark"\] \.presupuesto-plegable-consumo\[data-alerta="riesgo"\] \{/);
});
