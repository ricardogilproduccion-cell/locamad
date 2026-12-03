// Dirección de arte editorial: marcas de encuadre, formato de metadatos técnicos, bloques de la ficha por perfil y portada
// arquitectónica. Lógica pura: lo importante es que lo interno siga sin existir para quien solo consulta.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora8-"));
  const entrada = join(temporal, "entrada.ts");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as encuadre from "${ruta("encuadre")}";`,
      `export * as formato from "${ruta("formato-tecnico")}";`,
      `export * as bloques from "${ruta("ficha-bloques")}";`,
      `export * as portada from "${ruta("portada-arquitectonica")}";`,
    ].join("\n"),
  );
  const salida = join(temporal, "lib.mjs");
  await build({ entryPoints: [entrada], outfile: salida, bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json") });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

describe("marcas de encuadre", () => {
  test("16:9 ocupa toda la caja y no dibuja bandas", () => {
    const m = L.encuadre.marcoDeFormato("16:9");
    assert.deepEqual([m.izquierda, m.arriba, m.ancho, m.alto, m.conBandas, m.orientacion], [0, 0, 100, 100, false, "completo"]);
  });

  test("2.39 y 1.85 son letterbox: bandas arriba y abajo, simétricas y de menor a mayor", () => {
    const scope = L.encuadre.marcoDeFormato("2.39");
    const flat = L.encuadre.marcoDeFormato("1.85");
    for (const m of [scope, flat]) {
      assert.equal(m.orientacion, "letterbox");
      assert.equal(m.ancho, 100);
      assert.equal(m.izquierda, 0);
      assert.ok(Math.abs(m.arriba * 2 + m.alto - 100) < 0.02, "el recuadro queda centrado");
    }
    assert.ok(scope.alto < flat.alto, "2.39 es más panorámico: deja menos altura que 1.85");
    // Comprobación geométrica: ancho/alto del recuadro (en una caja 16:9) es la proporción pedida.
    assert.ok(Math.abs(((16 / 9) * 100) / scope.alto - 2.39) < 0.01);
    assert.ok(Math.abs(((16 / 9) * 100) / flat.alto - 1.85) < 0.01);
  });

  test("4:3 es pillarbox: bandas laterales y altura completa", () => {
    const m = L.encuadre.marcoDeFormato("4:3");
    assert.equal(m.orientacion, "pillarbox");
    assert.equal(m.alto, 100);
    assert.equal(m.arriba, 0);
    assert.ok(Math.abs(m.izquierda * 2 + m.ancho - 100) < 0.02);
    assert.ok(Math.abs((m.ancho / 100) * (16 / 9) / 1 - 4 / 3) < 0.01);
  });

  test("valores no válidos no rompen nada", () => {
    assert.equal(L.encuadre.esEncuadre("2.39"), true);
    assert.equal(L.encuadre.esEncuadre("tercios"), false, "tercios ya no es un formato: es un interruptor aparte");
    assert.equal(L.encuadre.esEncuadre(undefined), false);
    assert.equal(L.encuadre.marcoEncuadre(NaN).conBandas, false);
    assert.equal(L.encuadre.marcoEncuadre(-3).conBandas, false);
    assert.equal(L.encuadre.etiquetaEncuadre("2.39"), "2.39:1");
  });

  test("el contador del botón cuenta solo lo que se aparta de los ajustes de partida", () => {
    const base = { encuadre: "16:9", tercios: false, cinta: true };
    assert.equal(L.encuadre.ajustesModificados(base), 0);
    assert.equal(L.encuadre.ajustesModificados({ ...base, encuadre: "1.85" }), 1);
    assert.equal(L.encuadre.ajustesModificados({ encuadre: "4:3", tercios: true, cinta: false }), 3);
  });
});

describe("metadatos técnicos en monoespaciado", () => {
  test("contadores con ceros y que crecen si hace falta", () => {
    assert.equal(L.formato.formatearContador(1, 6), "01/06");
    assert.equal(L.formato.formatearContador(7, 120), "007/120");
    assert.equal(L.formato.formatearContador(0, 0), "00/00");
  });

  test("coordenadas con hemisferio, y vacío si no son válidas", () => {
    assert.equal(L.formato.formatearCoordenadas(40.4168, -3.7038), "40.4168N 3.7038W");
    assert.equal(L.formato.formatearCoordenadas(-33.86, 151.2, 2), "33.86S 151.20E");
    for (const malo of [[NaN, 1], [91, 0], [0, 181], ["40", "-3"], [null, null], [undefined, 2]]) assert.equal(L.formato.formatearCoordenadas(...malo), "");
  });

  test("kW y gálibo: números limpios, nada si falta el dato", () => {
    assert.equal(L.formato.formatearPotencia(15), "15 kW");
    assert.equal(L.formato.formatearPotencia(7.5), "7.5 kW");
    assert.equal(L.formato.formatearPotencia(0), "0 kW");
    assert.equal(L.formato.formatearPotencia(null), "");
    assert.equal(L.formato.formatearGalibo(4), "4 m");
    assert.equal(L.formato.formatearGalibo(3.55), "3.55 m");
    assert.equal(L.formato.formatearGalibo(0), "");
    assert.equal(L.formato.formatearGalibo(undefined), "");
  });
});

describe("bloques de la ficha por perfil", () => {
  test("el equipo ve los cinco bloques, en orden", () => {
    assert.deepEqual(L.bloques.bloquesVisibles(false), ["visual", "logistica", "scout", "permisos", "historial"]);
  });

  test("quien solo consulta (invitado, vista de cliente) no tiene permisos, presupuesto ni historial", () => {
    assert.deepEqual(L.bloques.bloquesVisibles(true), ["visual", "logistica", "scout"]);
    assert.equal(L.bloques.bloqueValido("permisos", true), "visual");
    assert.equal(L.bloques.bloqueValido("historial", true), "visual");
    assert.equal(L.bloques.bloqueValido("permisos", false), "permisos");
    assert.equal(L.bloques.bloqueValido("scout", true), "scout");
  });

  test("las flechas recorren los bloques disponibles y dan la vuelta", () => {
    assert.equal(L.bloques.siguienteBloque("visual", "ArrowRight", false), "logistica");
    assert.equal(L.bloques.siguienteBloque("historial", "ArrowRight", false), "visual");
    assert.equal(L.bloques.siguienteBloque("visual", "ArrowLeft", false), "historial");
    assert.equal(L.bloques.siguienteBloque("scout", "ArrowRight", true), "visual", "para invitados el último bloque es Tech Scout");
    assert.equal(L.bloques.siguienteBloque("logistica", "End", true), "scout");
    assert.equal(L.bloques.siguienteBloque("scout", "Home", false), "visual");
    assert.equal(L.bloques.siguienteBloque("visual", "a", false), null);
  });

  test("el código de la ficha monta permisos e historial solo si no se oculta lo interno", () => {
    const fuente = readFileSync(join(RAIZ, "app", "components", "ExploradorLocalizaciones.tsx"), "utf8").replace(/\r\n/g, "\n");
    for (const id of ["permisos", "historial"]) {
      const i = fuente.indexOf(`id="ficha-panel-${id}"`);
      assert.ok(i > 0, `existe el panel ${id}`);
      assert.match(fuente.slice(Math.max(0, i - 420), i), /\{!ocultarInterno && \(/, `el panel ${id} solo se monta para el equipo`);
    }
    assert.match(fuente, /PESTANAS_FICHA\.filter\(\(\{ interna \}\) => !\(interna && ocultarInterno\)\)/, "la barra de bloques oculta los internos");
  });
});

describe("portada arquitectónica", () => {
  test("elige la silueta según el tipo de espacio, con o sin tildes", () => {
    const t = (c, n) => L.portada.tipologiaPortada(c, n);
    assert.equal(t("Patio"), "patio");
    assert.equal(t("Azotea"), "azotea");
    assert.equal(t("Ático con terraza"), "azotea");
    assert.equal(t("Nave industrial"), "industrial");
    assert.equal(t("Comercio"), "comercio");
    assert.equal(t("Farmacia"), "comercio");
    assert.equal(t("Comisaría"), "institucional");
    assert.equal(t("Vivienda"), "vivienda");
    assert.equal(t("Parque"), "parque");
    assert.equal(t("Calle"), "calle");
  });

  test("si la categoría no basta se mira el nombre, y nunca falla", () => {
    assert.equal(L.portada.tipologiaPortada("", "Nave de Villaverde"), "industrial");
    assert.equal(L.portada.tipologiaPortada("Otro", "Cualquier cosa"), "generica");
    assert.equal(L.portada.tipologiaPortada(null, undefined), "generica");
    assert.equal(L.portada.tipologiaPortada(undefined), "generica");
  });

  test("toda tipología tiene nombre y dibujo en el componente", () => {
    const dibujos = readFileSync(join(RAIZ, "app", "components", "PortadaArquitectonica.tsx"), "utf8");
    for (const tipologia of Object.keys(L.portada.NOMBRE_TIPOLOGIA)) assert.match(dibujos, new RegExp(`\\b${tipologia}: \\(`), `falta el dibujo de ${tipologia}`);
  });
});
