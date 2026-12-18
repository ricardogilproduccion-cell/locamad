// Mejora visual · Fase 2: estructura de la pantalla (escritorio).
// - Barra de arriba en tres zonas: marca y proyecto a la izquierda, buscador ancho en el centro y, a la derecha,
//   «Nueva localización», Herramientas y el menú de cuenta.
// - Menú de cuenta: Sala Oscura, el idioma, la sincronización (sigue a la vista como un punto) y cerrar sesión.
// - Vistas en pestañas fijas bajo la barra de arriba: ya no flotan encima del contenido.
// - Mapa: «Capas de Madrid» empieza cerrado, regiones en un solo desplegable y una sola vista previa a la vez.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8").replace(/\r\n/g, "\n");
const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
const css = fuente("app/globals.css");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const mapa = fuente("app/components/MapaLocalizaciones.tsx");
const cabecera = explorador.slice(explorador.indexOf("<header className={`cine-cabecera"), explorador.indexOf("</header>"));
let temporal;
let C;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-estructura-"));
  const entrada = join(temporal, "componentes.tsx");
  const salida = join(temporal, "componentes.mjs");
  writeFileSync(
    entrada,
    `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MenuCuenta from "${de("app/components/MenuCuenta")}";
import { SelectorVista } from "${de("app/components/MesaDeLuz")}";
const pintar = (componente, props) => renderToStaticMarkup(createElement(componente, props));
export const cuenta = (props) => pintar(MenuCuenta, props);
export const vistas = (props) => pintar(SelectorVista, props);`,
  );
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    external: ["react", "react-dom", "next", "lucide-react", "@supabase/supabase-js", "suncalc"],
  });
  C = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

/** Bloque de una regla CSS (desde el selector hasta su llave de cierre). */
function bloque(texto, inicio) {
  const desde = texto.indexOf(inicio);
  assert.ok(desde >= 0, `falta ${inicio}`);
  let nivel = 0;
  for (let i = texto.indexOf("{", desde); i < texto.length; i += 1) {
    if (texto[i] === "{") nivel += 1;
    if (texto[i] === "}" && --nivel === 0) return texto.slice(desde, i + 1);
  }
  return texto.slice(desde);
}

describe("barra de arriba en tres zonas", () => {
  test("marca y proyecto a la izquierda, buscador ancho en el centro, y acción principal, herramientas y cuenta a la derecha", () => {
    const orden = {
      marca: cabecera.indexOf("<b>LocaMAD</b>"),
      proyecto: cabecera.indexOf("aria-expanded={gestionProyectos}"),
      radar: cabecera.indexOf("aria-expanded={radarAbierto}"),
      buscador: cabecera.indexOf('aria-label={t("Buscar negocios o localizaciones")}'),
      nueva: cabecera.indexOf("onClick={() => setModalNuevaLocalizacion(true)}"),
      herramientas: cabecera.indexOf('aria-label={t("Herramientas")}'),
      cuenta: cabecera.indexOf("<MenuCuenta"),
    };
    for (const [nombre, posicion] of Object.entries(orden)) assert.ok(posicion > 0, nombre);
    const posiciones = Object.values(orden);
    assert.deepEqual(posiciones, [...posiciones].sort((a, b) => a - b), "en este orden, de izquierda a derecha");
    assert.match(cabecera, /className="buscador-cabecera group hidden h-10 min-w-\[10rem\] max-w-\[560px\] flex-1 /);
  });

  test("Sala Oscura, el idioma, la sincronización y cerrar sesión pasan al menú de cuenta: no desaparece nada", () => {
    assert.doesNotMatch(cabecera, /aria-pressed=\{oscuro\}/);
    assert.doesNotMatch(cabecera, /aria-label=\{t\("Idioma"\)\}/);
    assert.doesNotMatch(cabecera, /aria-label=\{t\("Cerrar sesión"\)\}/);
    assert.doesNotMatch(cabecera, /onClick=\{sincronizacion\.reintentar\}/);
    assert.match(cabecera, /onCerrarSesion=\{usuario \? pedirCierre : undefined\}/);
    assert.match(cabecera, /onTema=\{fijarOscuro\}/);
    assert.match(cabecera, /reintentar: supabaseConfigurado \? sincronizacion\.reintentar : undefined/);
    assert.match(cabecera, /usuario=\{usuario \? \{ nombre: usuario\.nombre, rol: nombreRol\(usuario\.rol\) \} : null\}/);
    assert.match(cabecera, /data-indicador-sin-conexion=""/, "el aviso «sin conexión» sigue a la vista");
    assert.match(cabecera, /href="\/login"/, "sin sesión, «Iniciar sesión» sigue en la barra");
  });

  test("el menú de cuenta, renderizado: iniciales y punto de sincronización, y nada abierto hasta pulsarlo", () => {
    const html = C.cuenta({
      usuario: { nombre: "Ana Pérez", rol: "Producción" },
      sincronizacion: { estado: "local", etiqueta: "Modo local (offline)", ayuda: "Todo se guarda en este navegador." },
      oscuro: false,
      onTema: () => undefined,
      onCerrarSesion: () => undefined,
    });
    assert.match(html, /aria-haspopup="menu"/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /data-menu-cuenta=""/);
    assert.match(html, /class="menu-cuenta-iniciales">AP</);
    assert.match(html, /class="menu-cuenta-punto" data-estado="local"/);
    assert.match(html, /role="status">Modo local \(offline\)</);
    assert.doesNotMatch(html, /role="menu"/);
    const sinSesion = C.cuenta({ usuario: null, sincronizacion: null, oscuro: true, onTema: () => undefined });
    assert.match(sinSesion, /aria-label="Cuenta y preferencias"/);
    assert.doesNotMatch(sinSesion, /menu-cuenta-punto/);
  });

  test("el menú de cuenta ofrece las cuatro cosas y se maneja con el teclado igual que el menú «⋯»", () => {
    const cuenta = fuente("app/components/MenuCuenta.tsx");
    assert.match(cuenta, /aria-checked=\{oscuro\}[^\n]*role="menuitemcheckbox"/);
    assert.match(cuenta, /t\("Sala Oscura"\)/);
    assert.match(cuenta, /aria-checked=\{idioma === codigo\}[^>]*onClick=\{\(\) => setIdioma\(codigo\)\} role="menuitemradio"/);
    assert.match(cuenta, /t\("Resincronizar"\)/);
    assert.match(cuenta, /t\("Cerrar sesión"\)/);
    assert.match(cuenta, /useMenuFlotante\(\)/);
    const acciones = fuente("app/components/MenuAcciones.tsx");
    assert.match(acciones, /const OPCIONES = '\[role\^="menuitem"\]:not\(\[aria-disabled="true"\]\)';/);
    assert.match(acciones, /export default function MenuAcciones[\s\S]*useMenuFlotante\(\)/);
  });

  test("el lema de la marca solo sale cuando sobra sitio (el proyecto va ahora junto a la marca)", () => {
    assert.match(fuente("app/cinematic.css"), /@media \(min-width: 1800px\) \{\n  \.cine-marca-sub \{\n    display: inline-flex;/);
  });

  test("en teléfonos de 360 a 430 px nada se pisa: el centro no baja del ancho de «A caza de luz»", () => {
    // El centro solo puede encogerse del todo en escritorio, donde lleva el buscador; en el teléfono lleva el radar.
    assert.match(cabecera, /<div className="flex flex-1 items-center justify-end gap-1 sm:gap-2 md:min-w-0 md:justify-center">/);
    // Por debajo de 400 px: sin el número del botón de proyecto ni la flecha de Herramientas, y la marca un punto menor.
    assert.match(cabecera, /className="cifra hidden shrink-0 text-\[11px\] text-stone-500 min-\[400px\]:inline" title=\{t\("Localizaciones"\)\}>\{totalCabecera\}/);
    assert.match(cabecera, /<ChevronDown size=\{14\} className=\{`hidden transition-transform min-\[400px\]:block /);
    assert.match(css, /@media \(max-width: 399px\) \{\n    header\.cine-cabecera \.cine-marca \{\n      gap: 0\.45rem;\n      font-size: 1\.2rem;/);
  });
});

describe("vistas en pestañas fijas", () => {
  test("van bajo la barra de arriba y ya no hay dock flotante", () => {
    assert.match(explorador, /<\/header>\s*\{\/\*[^*]*\*\/\}\s*<nav aria-label=\{t\("Vistas"\)\} className="barra-vistas locamad-no-print hidden shrink-0 md:flex print:hidden">\s*<SelectorVista /);
    assert.equal((explorador.match(/<SelectorVista /g) ?? []).length, 1);
    assert.doesNotMatch(explorador, /fixed bottom-6 left-1\/2 z-\[940\]/);
  });

  test("cada pestaña lleva icono y nombre, y la activa se subraya en dorado", () => {
    const html = C.vistas({ vista: "mapa", onChange: () => undefined });
    const pestanas = [...html.matchAll(/<button[^>]*class="selector-vista-opcion"[^>]*>([\s\S]*?)<\/button>/g)];
    assert.equal(pestanas.length, 7);
    for (const [, contenido] of pestanas) {
      assert.match(contenido, /<svg/);
      assert.match(contenido, /<span>[^<]+<\/span>/);
    }
    assert.match(html, /aria-pressed="true" class="selector-vista-opcion" data-vista="mapa"/);
    const subrayado = bloque(css, ".selector-vista-fondo {");
    assert.match(subrayado, /height: 2px;/);
    assert.match(subrayado, /background: var\(--oro-trazo, #96782f\);/);
    assert.equal([...C.vistas({ vista: "dividida", onChange: () => undefined, ocultas: ["tablero"] }).matchAll(/class="selector-vista-opcion"/g)].length, 6, "sin Tablero cuando se oculta lo interno");
  });

  test("el inspector empieza bajo las pestañas", () => {
    assert.match(fuente("app/cinematic.css"), /\.cine-inspector \{\n  position: fixed;\n  z-index: 960;\n  top: 7\.75rem;/);
  });
});

describe("mapa", () => {
  test("«Capas de Madrid» empieza cerrado en la app interna, con el número de capas activas a la vista", () => {
    assert.match(explorador, /capasAbiertas=\{false\}/);
    assert.match(mapa, /useState\(\(\) => capasAbiertas \?\? \(typeof window === 'undefined' \|\| window\.innerWidth >= 1024\)\)/);
    assert.match(mapa, /\{activasContadas > 0 && <b className="mapa-capas-contador">\{activasContadas\}<\/b>\}/);
    assert.doesNotMatch(bloque(css, ".mapa-capas-boton {"), /uppercase/);
  });

  test("las comunidades y las islas de Canarias van en un solo desplegable", () => {
    const regiones = mapa.slice(mapa.indexOf("{onTerritorio && ("), mapa.indexOf('<div className="mapa-capas">'));
    assert.match(regiones, /<select\s+aria-label=\{t\('Ir a una región'\)\}/);
    assert.match(regiones, /<option value="">\{t\('Todas las comunidades'\)\}<\/option>/);
    assert.match(regiones, /<optgroup data-mapa-islas="" label=\{t\('Islas de Canarias'\)\}>/);
    assert.doesNotMatch(regiones, /<button/);
    assert.match(regiones, /const comunidad = comunidadPorId\(idComunidad\);/, "solo se aceptan comunidades conocidas");
  });

  test("nunca salen dos vistas previas a la vez", () => {
    assert.match(explorador, /fichaFlotante=\{!\(datosInspector && !localizacionActiva\)\}/);
    assert.match(explorador, /const seleccionarPinMapa = useCallback\(\(id: string\) => \{[^}]*?setInspectorId\(null\);/);
    assert.match(mapa, /if \(!fichaFlotante && fichaAbierta !== null\) setFichaAbierta\(null\);/);
    assert.match(mapa, /fichaFlotante = true,/, "sin indicarlo (vista de cliente), la tarjeta flotante sigue igual");
  });

  test("la vista de cliente no cambia: ni menú de cuenta ni opciones nuevas del mapa", () => {
    assert.doesNotMatch(fuente("app/components/PresentacionCliente.tsx"), /MenuCuenta|capasAbiertas|fichaFlotante|onTerritorio/);
    assert.doesNotMatch(fuente("app/components/FichaPresentacion.tsx"), /MenuCuenta/);
  });

  test("la tarjeta flotante y la tira del inspector, en letra normal: la monoespaciada queda para las cifras", () => {
    for (const regla of [".ficha-mapa-estado {", ".ficha-mapa-sobre {", ".ficha-mapa-meta {"]) assert.doesNotMatch(bloque(css, regla), /uppercase|monospace/, regla);
    const inspector = fuente("app/components/InspectorCinematico.tsx");
    const tira = inspector.slice(inspector.indexOf('t("Hora dorada")') - 400, inspector.indexOf('t("Sin restricción de zona")'));
    assert.doesNotMatch(tira, /cine-mono/);
    assert.match(tira, /<span className="cifra">\{arco\.amanecer\} → \{arco\.ocaso\}<\/span>/);
  });
});
