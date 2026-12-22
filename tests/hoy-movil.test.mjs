// Barra del móvil: «Hoy» abre la jornada del día del proyecto activo; si no hay, la próxima, y avisa.
// Solo para el equipo de gestión.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const e = fuente("app/components/ExploradorLocalizaciones.tsx");

test("«Hoy» solo se enseña al equipo de gestión", () => {
  assert.match(e, /const verHoy = puedeGestionar && !ocultarInterno;/);
  assert.match(e, /\{verHoy && \(\s*<button[\s\S]{0,400}?onClick=\{abrirHoy\}/);
});

test("«Hoy» busca la jornada de hoy o la próxima y avisa si no es la de hoy", () => {
  assert.match(e, /planActual\.jornadas\.find\(\(jornada\) => jornada\.fecha >= hoy\)/);
  assert.match(e, /if \(!destino\) setNotificacion\(t\("No hay ninguna jornada próxima en este proyecto\."\)\);\s*else if \(destino\.fecha !== hoy\)/);
});

test("«Catálogo» sale de la jornada", () => {
  assert.match(e, /if \(vista === "jornada"\) fijarVista\("dividida"\);/);
});

test("los textos nuevos están traducidos", () => {
  const i18n = fuente("lib/i18n.ts");
  for (const clave of ["Hoy", "No hay ninguna jornada próxima en este proyecto.", "Hoy no hay jornada. Se muestra la próxima"]) assert.ok(i18n.includes(`${JSON.stringify(clave)}:`), clave);
});
