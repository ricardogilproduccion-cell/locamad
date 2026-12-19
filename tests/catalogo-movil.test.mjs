// Mejora visual · Fase 5: móvil.
// - Al bajar por el catálogo solo se quedan fijos el buscador, «Filtros» y la vista.
// - Filtros en un panel que sube desde abajo, con la zona dentro, «Limpiar» y «Ver N resultados».
// - Foto de la tarjeta limpia: acciones en «⋯» y puntos en lugar de miniaturas.
// - Barra de abajo opaca. Etiquetas con recuadro y color en la ficha impresa.
//
// Cómo ejecutarlo:  npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const popover = fuente("app/components/PopoverBarra.tsx");
const mapa = fuente("app/components/MapaLocalizaciones.tsx");
const globals = fuente("app/globals.css");
const cinematic = fuente("app/cinematic.css");
const movil = globals.slice(globals.indexOf("Móvil (fase 5 de la mejora visual)"));

describe("Catálogo en móvil", () => {
  test("solo se fija la barra del buscador, y solo cuando hay tarjetas debajo", () => {
    assert.match(movil, /\.catalogo-cabecera \{\s*display: contents;/);
    assert.match(movil, /\.catalogo-fijo\[data-fijo\] \{\s*position: sticky;\s*top: 0;/);
    assert.match(explorador, /data-fijo=\{filtradas\.length > 0 && vista !== "comparador" && vista !== "jornada" && vista !== "tablero" \? "" : undefined\}/);
  });

  test("la vista se elige en un desplegable que el cliente no ve, y el tablero interno no sale en modo revisión", () => {
    assert.match(explorador, /\{!vistaCliente && \(\s*<PopoverBarra\s+abierto=\{menuVistaMovil\}/);
    assert.ok(explorador.includes('OPCIONES_VISTA_MOVIL.filter(([id]) => !ocultarInterno || id !== "tablero")'));
  });
});

describe("Panel de filtros", () => {
  test("«Ver N resultados» y «Limpiar», con el número real de la lista", () => {
    assert.ok(explorador.includes('const numeroResultados = ambitoBusqueda === "internet" ? resultadosInternet.length : filtradas.length;'));
    assert.ok(explorador.includes('accion: `${t("Ver")} ${numeroResultados} ${t(numeroResultados === 1 ? "resultado" : "resultados")}`'));
    assert.ok(explorador.includes("alLimpiar: chipsActivos.length > 0 ? quitarTodosLosFiltros : undefined"));
    assert.match(popover, /className="hoja-pie">[\s\S]*?\{t\("Limpiar"\)\}[\s\S]*?\{hoja\.accion\}/);
    assert.match(fuente("lib/i18n.ts"), /"?Ver"?: "Show"/);
  });

  test("la zona y el ámbito van dentro del panel", () => {
    assert.match(explorador, /\{!escritorio && \(\s*<>[\s\S]{0,1200}?\{panelZona\}\s*\{listaAmbito\}/);
  });

  test("es un diálogo: retiene el foco y se cierra con el fondo sin que el toque llegue a la tarjeta", () => {
    assert.match(popover, /aria-modal="true" className="hoja-movil"/);
    assert.match(popover, /className="hoja-fondo" onClick=\{\(\) => fijar\(false\)\}/);
    assert.match(popover, /if \(!abierto \|\| !comoHoja\) return;[\s\S]*?document\.body\.style\.overflow = "hidden";/);
  });

  test("elegir zona con el mapa oculto no lo anima: daría coordenadas NaN y la app se caería", () => {
    assert.match(mapa, /if \(ancho > 0 && alto > 0\) map\.flyTo\(centro, encuadre\.zoom,[^\n]+\n\s*else map\.setView\(centro, encuadre\.zoom, \{ animate: false \}\);/);
  });
});

describe("Tarjeta y barra de abajo", () => {
  test("en móvil la foto no lleva botones de acción ni miniaturas, solo puntos", () => {
    assert.ok(explorador.includes("const accionesEnMenu = tarjetasCompactas || !escritorio;"));
    assert.ok(explorador.includes("{!accionesEnMenu && fotosCard.length > 1 && ("));
    assert.ok(explorador.includes("{accionesEnMenu && fotosCard.length > 1 && ("));
    assert.ok(explorador.includes("{accionesEnMenu && menuTarjeta}"));
  });

  test("la barra de abajo es opaca", () => {
    const regla = cinematic.match(/nav\.cine-nav-movil \{[^}]+\}/)?.[0] ?? "";
    assert.ok(regla.includes("var(--ui-superficie)"));
    assert.ok(!/gradient|backdrop-filter: blur/.test(regla));
  });
});

test("la ficha impresa pinta las etiquetas con recuadro y color", () => {
  const impresion = movil.slice(movil.indexOf("@media print"));
  assert.match(impresion, /\.locamad-detail-panel \.etiqueta \{[^}]*border: 1px solid[^}]*print-color-adjust: exact;/);
  for (const tono of ["ok", "aviso", "problema"]) assert.ok(impresion.includes(`[data-tono="${tono}"]`), tono);
});
