// «Copiar» de la jornada: el mensaje para el equipo no lleva el contacto ni el teléfono de ninguna parada.
//
// Cómo ejecutarlo:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const salida = await build({ entryPoints: [fileURLToPath(new URL("../lib/jornada.ts", import.meta.url))], bundle: true, write: false, format: "esm", platform: "node", tsconfig: fileURLToPath(new URL("../tsconfig.json", import.meta.url)) });
const j = await import(`data:text/javascript;base64,${Buffer.from(salida.outputFiles[0].text).toString("base64")}`);

test("textoJornada no incluye contacto ni teléfono, tampoco para el equipo", () => {
  const loc = {
    id: "l1", nombre: "Casa del Jardín", tipoEspacio: "Vivienda", direccion: "Calle Mayor 12", distrito: "Centro", municipio: "Madrid",
    latitud: 40.4168, longitud: -3.7038, esZbedepCentro: false, aparcamientoSer: null, contacto: "Lucía Prueba", telefono: "600000000", email: "",
    permisoEstado: "", permisoTipo: "", permisoFecha: "",
  };
  const jornada = j.anadirParadas(j.nuevaJornada("Día 1", "2027-03-03"), ["l1"]);
  const paradas = j.calcularRuta(jornada, [loc]);
  for (const interno of [true, false]) {
    const texto = j.textoJornada("Proyecto", jornada, paradas, { interno });
    assert.match(texto, /Calle Mayor 12/);
    assert.doesNotMatch(texto, /Contacto|Lucía Prueba|600000000/);
  }
});
