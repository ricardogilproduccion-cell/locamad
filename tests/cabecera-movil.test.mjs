// Tanda de mejora · Bloque 2: móvil (390–430 px).
// - Título del catálogo y «PDF» en una fila; las métricas, en una línea baja debajo (más sitio para las tarjetas al abrir).
// - Cabecera: el nombre del proyecto ocupa el sitio libre, cortado con «…», desde 375 px; botones de 40 px.
//
// Cómo ejecutarlo:  npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fuente = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const globals = fuente("app/globals.css");
const movil = globals.slice(globals.indexOf("Móvil (fase 5 de la mejora visual)"));

describe("Título del catálogo en móvil", () => {
  test("título y botón comparten fila; las métricas van debajo, en una sola línea", () => {
    assert.match(movil, /\.catalogo-rotulo \{\s*display: contents;/);
    assert.match(movil, /\.catalogo-rotulo > p \{\s*order: 1;\s*flex-basis: 100%;[^}]*white-space: nowrap;/);
  });

  test("el botón dice «PDF» y conserva el nombre completo para lectores de pantalla", () => {
    assert.ok(explorador.includes('<span className="max-md:sr-only">{t("Dossier PDF")}</span><span aria-hidden="true" className="md:hidden">PDF</span>'));
  });
});

describe("Cabecera en móvil", () => {
  test("el proyecto ocupa el sitio libre y su nombre se ve desde 375 px, cortado con «…»", () => {
    assert.match(movil, /header\.cine-cabecera > div:has\(\.lucide-sunset\) \{\s*flex: 0 0 auto;/);
    assert.match(movil, /header\.cine-cabecera div:has\(> \.boton > \.lucide-folder-open\) \{\s*flex: 1 1 0;/);
    assert.ok(explorador.includes("max-w-[130px] justify-start gap-2 px-2.5 text-left max-md:max-w-none"));
    assert.ok(explorador.includes('className="hidden min-w-0 flex-1 truncate text-xs font-semibold text-[#111111] min-[375px]:inline"'));
    // El número de localizaciones del proyecto y la flecha de Herramientas, solo en escritorio: el sitio es para el nombre.
    assert.match(movil, /\.boton:has\(> \.lucide-folder-open\) > \.cifra,\s*header\.cine-cabecera \.boton:has\(> \.lucide-wrench\) > \.lucide-chevron-down \{\s*display: none;/);
  });

  test("los botones de la cabecera miden 40 px en el teléfono", () => {
    assert.match(movil, /header\.cine-cabecera \.boton \{\s*min-width: 2\.5rem;\s*height: 2\.5rem;/);
  });
});
