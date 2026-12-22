// Pase operativo: el contacto no se queda marcado y la ficha no manda fechas pasadas.
// Cabecera del móvil: una palabra larga del nombre del proyecto termina en «…», no se parte.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("el contacto se desmarca al cerrar las opciones del pase, también con Escape", () => {
  const pase = fuente("app/components/PaseOperativo.tsx");
  assert.match(pase, /const cerrarDialogo = \(\) => \{\s*setIncluirContacto\(false\);/);
  assert.match(pase, /if \(evento\.key !== "Escape"\) return;\s*setIncluirContacto\(false\);/);
});

test("desde la ficha solo salen fecha y convocatoria de hoy en adelante", () => {
  const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
  assert.match(explorador, /const fechaFicha = gestion\?\.fechaRodaje && gestion\.fechaRodaje >= hoyIso \? gestion\.fechaRodaje : undefined;/);
  assert.match(explorador, /fecha: proxima\?\.fecha \?\? fechaFicha,\s*convocatoria: proxima \? \(parada\?\.convocatoria \?\? null\) : null,/);
});

test("desde una jornada concreta el pase conserva la fecha de esa jornada", () => {
  assert.match(fuente("app/components/PlanJornada.tsx"), /fecha: jornada\.fecha,\s*convocatoria: p\.parada\.convocatoria,/);
});

test("el nombre del proyecto no parte palabras por la mitad", () => {
  const css = fuente("app/globals.css");
  const bloque = css.slice(css.indexOf("El nombre del proyecto, en dos líneas"), css.indexOf(".catalogo-fijo {", css.indexOf("El nombre del proyecto, en dos líneas")));
  assert.match(bloque, /overflow-wrap: normal;/);
  assert.doesNotMatch(bloque, /anywhere|break-all/);
});
