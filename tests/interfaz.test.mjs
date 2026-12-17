// Mejora visual · Fase 1: base común de la interfaz interna.
// - Botones en tres niveles (principal, secundario, discreto) con el mismo alto: 40 px en escritorio y 44 px en táctil.
// - Etiquetas en un solo formato con cuatro tonos (neutro, ok, aviso, problema); la monoespaciada, solo para cifras.
// - Eliminar vive en un menú «⋯» (con su confirmación de siempre), nunca como botón rojo suelto.
// - Avisos de uno en uno con «+N»; silueta de carga en la app interna (el enlace de cliente conserva su aviso).
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
const css = fuente("app/globals.css");
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
let temporal;
let C;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-interfaz-"));
  const entrada = join(temporal, "componentes.tsx");
  const salida = join(temporal, "componentes.mjs");
  writeFileSync(
    entrada,
    `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InsigniaTramite } from "${de("app/components/InsigniaTramite")}";
import { InsigniaPermiso } from "${de("app/components/PropiedadPermisos")}";
import { InsigniaValoracion } from "${de("app/components/ValoracionRecibida")}";
import { InsigniaPrioridad } from "${de("app/components/PrioridadFicha")}";
import { AvisosEntorno } from "${de("app/components/EntornoRodaje")}";
import MenuAcciones from "${de("app/components/MenuAcciones")}";
import EsqueletoCarga from "${de("app/components/EsqueletoCarga")}";
export { avisoVisible } from "${de("app/components/ToastContext")}";
export * as tonos from "${de("app/components/tonos")}";
const pintar = (componente, props) => renderToStaticMarkup(createElement(componente, props));
export const tramite = (props) => pintar(InsigniaTramite, props);
export const permiso = (props) => pintar(InsigniaPermiso, props);
export const valoracion = (props) => pintar(InsigniaValoracion, props);
export const prioridad = (props) => pintar(InsigniaPrioridad, props);
export const entorno = (props) => pintar(AvisosEntorno, props);
export const menu = (props) => pintar(MenuAcciones, props);
export const esqueleto = () => pintar(EsqueletoCarga, {});`,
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

describe("botones en tres niveles y con un alto común", () => {
  test("principal, secundario y discreto miden lo mismo: 40 px en escritorio, 44 px en móvil o pantalla táctil", () => {
    const capa = bloque(css, "@layer components {");
    for (const clase of [".boton {", ".boton-principal {", ".boton-secundario {", ".boton-discreto {", ".boton-icono {"]) assert.ok(capa.includes(clase), clase);
    assert.match(bloque(capa, ".boton {"), /height: var\(--ui-alto\);/);
    assert.match(css, /--ui-alto: 2\.5rem;/);
    assert.match(bloque(css, "@media screen and (max-width: 767px), screen and (pointer: coarse) {"), /--ui-alto: 2\.75rem;/);
  });

  test("una sola acción principal en la pantalla del catálogo y otra en la ficha", () => {
    const principales = [...explorador.matchAll(/boton boton-principal/g)];
    assert.equal(principales.length, 2);
    assert.match(explorador, /className="boton boton-principal hidden px-3 sm:inline-flex xl:px-4"\s*onClick=\{\(\) => setModalNuevaLocalizacion\(true\)\}/);
    assert.match(explorador, /className="boton boton-principal"\s*onClick=\{\(\) => \{\s*setPestanaFormulario\("A"\);\s*setLocalizacionEditando\(localizacionActiva\);/);
  });

  test("los botones de la base común no llevan colores de Tailwind (mandaría el tema oscuro generado)", () => {
    for (const archivo of ["app/components/ExploradorLocalizaciones.tsx", "app/components/InspectorCinematico.tsx", "app/components/PaseOperativo.tsx", "app/components/EntornoRodaje.tsx"]) {
      for (const [, clases] of fuente(archivo).matchAll(/className=\{?[`"]([^`"]*\bboton\b[^`"]*)[`"]/g)) {
        assert.doesNotMatch(clases, /\b(?:bg|text)-\[#|\bbg-white\b/, `${archivo}: ${clases}`);
      }
    }
  });
});

describe("etiquetas: un formato y cuatro tonos", () => {
  test("cada tono tiene su color en claro y en Sala Oscura", () => {
    for (const tono of ["ok", "aviso", "problema"]) {
      assert.match(css, new RegExp(`\\.etiqueta(?::is\\(\\[data-tono="${tono}"\\][^)]*\\)|\\[data-tono="${tono}"\\]) \\{`), tono);
      assert.match(css, new RegExp(`html\\[data-theme="dark"\\] \\.etiqueta(?::is\\(\\[data-tono="${tono}"\\][^)]*\\)|\\[data-tono="${tono}"\\]) \\{`), `${tono} oscuro`);
    }
    assert.match(css, /\.etiqueta:is\(\[data-tono="neutro"\], \[data-tono="jornada"\]\) \{/);
  });

  test("las insignias compartidas usan la etiqueta común con el tono de su significado", () => {
    const vencido = { organismo: "ayuntamiento", fechaLimite: "2020-01-02" };
    assert.match(C.tramite({ permisoEstado: "", tramite: { ...vencido, estado: "denegado" } }), /class="etiqueta" data-tono="problema"[^>]*>.*Permiso denegado/);
    assert.match(C.tramite({ permisoEstado: "", tramite: vencido }), /class="etiqueta" data-tono="problema"[^>]*>.*Permiso fuera de plazo/);
    assert.match(C.permiso({ estado: "APROBADO" }), /class="insignia-permiso etiqueta[^"]*" data-estado="APROBADO" data-tono="ok"/);
    assert.match(C.permiso({ estado: "DENEGADO" }), /data-tono="problema"/);
    const favorita = [{ proyecto: "p1", revisor: "revisor-0001", valor: "favorita", t: "2026-11-01T10:00:00.000Z" }];
    assert.match(C.valoracion({ valoraciones: favorita }), /class="etiqueta" data-tono="ok" data-valoracion-insignia="favorita"/);
    assert.match(C.prioridad({ valor: "alta" }), /class="etiqueta" data-prioridad="alta" data-tono="ok"/);
    const diagnostico = { enMadrid: true, municipio: "Madrid", zbedep: "Distrito Centro", zbe: true, interiorM30: true, aparcamiento: null, parque: null, patrimonioManual: false, patrimonioPosible: false };
    const avisos = C.entorno({ diagnostico, soloAlertas: true });
    assert.match(avisos, /<span class="etiqueta" data-tono="aviso">ZBEDEP Distrito Centro<\/span>/);
    assert.match(avisos, /<span class="etiqueta" data-tono="neutro">Zona SER \(interior M-30\)<\/span>/);
  });

  test("el comparador pinta el estado, el trámite y la ZBEDEP con la etiqueta común", () => {
    const comparador = fuente("app/components/ComparadorCaraACara.tsx");
    assert.match(comparador, /<span className="etiqueta" data-tono=\{tonoEstadoLocalizacion\(l\.estado\)\}>\{etiquetaEstado\(l\.estado\)\}<\/span>/);
    assert.match(comparador, /<span className="etiqueta" data-comparador-tramite=\{alerta\.nivel\} data-tono=\{denegado \? "problema" : TONO_NIVEL_TRAMITE\[alerta\.nivel\]\}>/);
    assert.match(comparador, /<span className="etiqueta" data-comparador-zbedep="" data-tono="aviso">\s*ZBEDEP \{zbedep\}/);
    // Ninguna pastilla con el formato antiguo (mayúsculas espaciadas, colores sueltos).
    assert.doesNotMatch(comparador, /<span className=\{?[`"][^`"]*\bpy-0\.5\b/);
  });

  test("ningún tono inventado: en el código solo aparecen los cuatro (y los alias de las insignias técnicas)", () => {
    const permitidos = new Set(["neutro", "ok", "aviso", "problema", "zona", "base", "jornada"]);
    const carpeta = join(RAIZ, "app", "components");
    for (const nombre of readdirSync(carpeta).filter((n) => n.endsWith(".tsx"))) {
      const texto = fuente(`app/components/${nombre}`);
      for (const [, tono] of texto.matchAll(/className="[^"]*\betiqueta\b[^"]*"[^>]*?data-tono="([a-z]+)"/g)) assert.ok(permitidos.has(tono), `${nombre}: ${tono}`);
    }
  });

  test("tonos y letra: los significados se conservan y las mayúsculas se leen en letra normal", () => {
    const { tonos } = C;
    assert.equal(tonos.TONO_PLAZO.fuera, "problema");
    assert.equal(tonos.TONO_PLAZO.urgente, "aviso");
    assert.equal(tonos.TONO_PERMISO.APROBADO, "ok");
    assert.equal(tonos.TONO_SEMAFORO.rojo, "problema");
    assert.equal(tonos.tonoEstadoLocalizacion("CONTRATADA"), "ok");
    assert.equal(tonos.tonoEstadoLocalizacion("DESCARTADA"), "problema");
    assert.equal(tonos.tonoEstadoProyecto("PERMISO_SOLICITADO"), "aviso");
    assert.equal(tonos.enLetraNormal("ESTIMADO / PENDIENTE"), "Estimado / pendiente");
    assert.equal(tonos.enLetraNormal("VERIFICADO EN SET"), "Verificado en set");
    assert.equal(tonos.enLetraNormal("Sonido óptimo"), "Sonido óptimo");
    assert.equal(tonos.tieneCifras("4,5 m"), true);
    assert.equal(tonos.tieneCifras("Sur"), false);
  });

  test("la monoespaciada queda para las cifras en tarjetas, catálogo y ficha", () => {
    assert.equal((explorador.match(/<dd className=\{tieneCifras\(dato\.valor\) \? "cifra" : undefined\}>/g) ?? []).length, 2);
    assert.match(explorador, /<p className="tarjeta-meta">/);
    const metricas = explorador.slice(explorador.indexOf('aria-label={t("Métricas del catálogo")}'), explorador.indexOf('{t("base de prod.")}'));
    assert.doesNotMatch(metricas, /uppercase|font-mono/);
    assert.match(metricas, /className="cifra font-semibold/);
    const base = css.slice(css.indexOf("Base común de la interfaz (fase 1"));
    for (const regla of [".tarjeta-tecnica {", ".ficha-tecnica {", ".ficha-bloque {"]) assert.match(bloque(base, regla), /text-transform: none;/, regla);
  });
});

describe("eliminar, dentro del menú «⋯»", () => {
  test("el botón del menú es accesible y no abre nada hasta pulsarlo", () => {
    const html = C.menu({ opciones: [{ id: "eliminar", etiqueta: "Eliminar localización", peligro: true, alElegir: () => undefined }] });
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /aria-haspopup="menu"/);
    assert.match(html, /aria-label="Más acciones"/);
    assert.doesNotMatch(html, /role="menu"/);
    const menu = fuente("app/components/MenuAcciones.tsx");
    for (const tecla of ['"Escape"', '"ArrowDown"', '"ArrowUp"', '"Home"', '"End"']) assert.ok(menu.includes(tecla), tecla);
    assert.match(menu, /role="menuitem"/);
    assert.match(menu, /createPortal\(/);
    assert.match(menu, /data-peligro=\{opcion\.peligro \? "true" : undefined\}/);
  });

  test("ninguna tarjeta, ficha ni columna del Tablero tiene un botón rojo de eliminar suelto", () => {
    const llamadas = [...explorador.matchAll(/setLocalizacionPorEliminar\(([^)]*)\)/g)].map((m) => m[0]);
    assert.deepEqual(
      llamadas.filter((llamada) => !/\(null\)$/.test(llamada)),
      ["setLocalizacionPorEliminar(localizacion.id)", "setLocalizacionPorEliminar(localizacion.id)", "setLocalizacionPorEliminar(localizacionActiva.id)"],
    );
    assert.equal((explorador.match(/alElegir: \(\) => setLocalizacionPorEliminar\(/g) ?? []).length, 2, "tarjeta y ficha, desde el menú");
    assert.match(explorador, /onEliminar=\{\(localizacion\) => setLocalizacionPorEliminar\(localizacion\.id\)\}/, "el Tablero recibe la acción");
    const tablero = fuente("app/components/TableroEstados.tsx");
    assert.match(tablero, /<MenuAcciones[\s\S]*?peligro: true, alElegir: \(\) => onEliminar\(localizacion\)/);
    assert.doesNotMatch(tablero, /text-\[#A33C32\]/);
    assert.match(explorador, /<ConfirmarEliminarLocalizacion/, "la confirmación de siempre sigue ahí");
  });
});

describe("avisos de uno en uno", () => {
  const aviso = (id, tipo, saliendo = false) => ({ id, tipo, saliendo });

  test("se ve el más importante y, a igual importancia, el más reciente", () => {
    assert.equal(C.avisoVisible([aviso(1, "exito"), aviso(2, "error"), aviso(3, "exito")]).id, 2);
    assert.equal(C.avisoVisible([aviso(1, "exito"), aviso(2, "info")]).id, 2);
    assert.equal(C.avisoVisible([aviso(1, "aviso"), aviso(2, "exito")]).id, 1);
    assert.equal(C.avisoVisible([aviso(1, "exito", true), aviso(2, "error")]).id, 1, "el que sale termina su animación");
    assert.equal(C.avisoVisible([]), undefined);
  });

  test("solo se pinta uno, con el contador de los que esperan", () => {
    const toast = fuente("app/components/ToastContext.tsx");
    assert.match(toast, /\{visible && <ToastItem enCola=\{enCola\} key=\{visible\.id\}/);
    assert.doesNotMatch(toast, /toasts\.map\(\(toast\) => \(\s*<ToastItem/);
    assert.match(toast, /className="toast-mas"/);
    assert.match(toast, /bottom-\[calc\(5rem\+env\(safe-area-inset-bottom,0px\)\)\]/, "en el móvil, por encima de la barra inferior");
  });
});

describe("silueta de carga", () => {
  test("la app interna espera con su silueta y el enlace de cliente conserva su aviso", () => {
    const pagina = fuente("app/page.tsx");
    assert.match(pagina, /const cliente = \[parametros\.vista\]\.flat\(\)\.includes\("cliente"\);/);
    assert.match(pagina, /cliente \? \(\s*<div className="grid min-h-screen place-items-center bg-\[#f2f3ef\] text-sm text-\[#62685f\]">\s*Cargando localizaciones\.\.\.\s*<\/div>\s*\) : \(\s*<EsqueletoCarga \/>/);
    assert.match(pagina, /<CatalogoLocalizaciones searchParams=\{searchParams\} \/>/);
    const html = C.esqueleto();
    assert.match(html, /role="status"/);
    assert.match(html, /Cargando localizaciones…/);
    assert.match(html, /class="esqueleto/);
  });

  test("la presentación de cliente no recibe nada de la base nueva", () => {
    for (const f of ["app/components/PresentacionCliente.tsx", "app/components/FichaPresentacion.tsx"]) {
      assert.doesNotMatch(fuente(f), /EsqueletoCarga|MenuAcciones|from "\.\/tonos"/, f);
    }
  });

  test("traducciones de lo nuevo", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Más acciones", "Más avisos en cola"]) assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
  });
});
