// Mejora visual · Fase 4: la ficha de localización.
// - Cuatro botones como mucho (Editar, Enviar a jornada, Dossier PDF y «Documentos ▾») y el resto en «⋯».
// - Pestañas fijas al bajar; foto con su proporción, sin franjas vacías ni recortes.
// - Móvil: a pantalla completa, con una barra (volver, nombre y «⋯») y un solo botón para cerrar.
// - La ficha del cliente no cambia.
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
const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
const ficha = explorador.slice(explorador.indexOf("const opcionesFicha: OpcionMenuAcciones[]"), explorador.indexOf("{/* Barra de navegación inferior móvil"));
const acciones = ficha.slice(ficha.indexOf('className="ficha-acciones'), ficha.indexOf('id="ficha-secciones"'));
const documentos = explorador.slice(explorador.indexOf("const opcionesDocumentos: OpcionMenuAcciones[]"), explorador.indexOf("const fotosDeFicha ="));
let temporal;
let C;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-ficha-"));
  const entrada = join(temporal, "componentes.tsx");
  const salida = join(temporal, "componentes.mjs");
  writeFileSync(
    entrada,
    `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MenuAcciones from "${de("app/components/MenuAcciones")}";
import PaseOperativo from "${de("app/components/PaseOperativo")}";
import EstudioFotografico from "${de("app/components/EstudioFotografico")}";
export { DICCIONARIO_EN } from "${de("lib/i18n")}";
const pintar = (componente, props) => renderToStaticMarkup(createElement(componente, props));
export const menu = (props) => pintar(MenuAcciones, props);
export const pase = (props) => pintar(PaseOperativo, props);
export const estudio = (props) => pintar(EstudioFotografico, props);`,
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

describe("acciones de la ficha", () => {
  test("cuatro botones como mucho, en este orden, con Editar como principal", () => {
    assert.equal((acciones.match(/<button/g) ?? []).length + (acciones.match(/<MenuAcciones/g) ?? []).length, 4);
    const puestos = ['t("Editar")', 't("Enviar a jornada")', 't("Dossier PDF")', 't("Documentos")'].map((texto) => acciones.indexOf(texto));
    assert.ok(puestos.every((puesto) => puesto > 0), JSON.stringify(puestos));
    assert.deepEqual([...puestos].sort((a, b) => a - b), puestos);
    assert.equal((acciones.match(/boton-principal/g) ?? []).length, 1);
  });

  test("«Documentos» reúne los cinco y solo existe para el equipo", () => {
    for (const texto of ["Pase operativo", "Orden de rodaje", "Aviso a vecinos", "Memoria del Ayuntamiento", "Contacto y permisos"]) assert.ok(documentos.includes(`t("${texto}")`), texto);
    assert.match(documentos, /localizacionActiva && !ocultarInterno\s*\? \[/);
    assert.match(acciones, /\{!ocultarInterno && <MenuAcciones/);
  });

  test("en «⋯» no falta nada de lo que había suelto, y duplicar y eliminar respetan los permisos", () => {
    const menu = ficha.slice(0, ficha.indexOf("        return ("));
    for (const texto of ["Hacer foto en campo", "Imprimir ficha", "Analizar fotos con IA", "Duplicar como sub-set", "Eliminar localización"]) assert.ok(menu.includes(`t("${texto}")`), texto);
    assert.match(menu, /\.\.\.\(puedeGestionar && !ocultarInterno\s*\? \[\s*\{\s*id: "duplicar"/);
    assert.match(menu, /\.\.\.\(puedeGestionar\s*\? \[\s*\{\s*id: "eliminar"/);
  });

  test("los accesos (Maps, Catastro, copiar…) siguen en la ficha, en Logística", () => {
    const logistica = ficha.slice(ficha.indexOf('id="ficha-panel-logistica"'), ficha.indexOf('id="ficha-panel-scout"'));
    assert.match(logistica, /<AccesosCampo/);
  });

  test("el menú con texto es un desplegable con nombre; sin texto sigue siendo «⋯»", () => {
    const conTexto = C.menu({ opciones: [], texto: "Documentos" });
    assert.match(conTexto, /aria-haspopup="menu"/);
    assert.match(conTexto, /aria-label="Documentos"/);
    assert.match(conTexto, /boton-secundario/);
    assert.match(C.menu({ opciones: [] }), /aria-label="Más acciones"[^>]*class="boton boton-discreto boton-icono/);
  });

  test("el pase operativo abierto desde el menú pinta solo su diálogo; en la jornada conserva sus botones", () => {
    const datos = { lugar: { nombre: "Nave 16", direccion: "Calle 1", municipio: "Madrid", distrito: "Arganzuela", latitud: 40.4, longitud: -3.7, esZbedepCentro: false }, galiboM: null, potenciaKw: null };
    const base = { datos, onCopiado() {} };
    assert.equal(C.pase({ ...base, abierto: false, onCerrar() {} }), "");
    const abierto = C.pase({ ...base, abierto: true, onCerrar() {} });
    assert.match(abierto, /role="dialog"/);
    assert.doesNotMatch(abierto, /data-pase-operativo/);
    assert.match(C.pase(base), /data-pase-operativo/);
  });
});

describe("foto de la ficha", () => {
  const props = { fotos: ["/a.jpg", "/b.jpg"], anotaciones: {}, titulo: "Nave 16", onAmpliar() {} };
  test("en la ficha interna la escena toma la proporción de la foto, que se ve entera", () => {
    assert.match(C.estudio({ ...props, ajustada: true }), /class="es-escena locamad-no-print" style="--es-razon:1\.5"/);
    assert.match(fuente("app/globals.css"), /aspect-ratio: var\(--es-razon, 1\.5\);/);
    assert.match(fuente("app/estudio.css"), /\.es-imagen \{[^}]*object-fit: contain;/);
    assert.match(ficha, /<EstudioFotografico\s*ajustada/);
  });
  test("la ficha del cliente no cambia", () => {
    assert.doesNotMatch(C.estudio(props), /es-razon|es-contador|es-relleno/);
    assert.doesNotMatch(fuente("app/components/FichaPresentacion.tsx"), /ajustada|ficha-interna|ficha-barra/);
  });
});

describe("pestañas y móvil", () => {
  test("las pestañas quedan fijas y, al cambiar, la sección empieza por su principio", () => {
    assert.match(ficha, /className="ficha-bloques locamad-no-print sticky top-0/);
    assert.equal((ficha.match(/elegirPestanaFicha\((?:id|destino)\)/g) ?? []).length, 2, "con el ratón y con el teclado");
  });
  test("a pantalla completa, con una barra de volver, nombre y «⋯»", () => {
    assert.match(ficha, /className="locamad-detail-overlay fixed inset-0 z-\[1000\]/);
    const barra = ficha.slice(ficha.indexOf('data-ficha-barra=""'), ficha.indexOf('className="es-columna-foto'));
    assert.match(barra, /aria-label=\{t\("Volver"\)\}/);
    assert.match(barra, /\{localizacionActiva\.nombre\}/);
    assert.match(barra, /<MenuAcciones opciones=\{opcionesFicha\}/);
    assert.equal((ficha.match(/<X size=\{18\}/g) ?? []).length, 1, "una sola ✕, la de escritorio");
  });
});

test("los textos nuevos tienen su traducción al inglés", () => {
  for (const texto of ["Volver", "Documentos", "Orden de rodaje", "Aviso a vecinos", "Memoria del Ayuntamiento", "Estado y avisos", "Ubicación"]) assert.ok(C.DICCIONARIO_EN[texto], texto);
});
