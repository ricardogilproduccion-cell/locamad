// Auditoría tras la Mejora 20: sincronización de fichas grandes, privacidad de texto libre y traducciones completas.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import ts from "typescript";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;
let ruta;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-auditoria-"));
  const doble = (nombre, codigo) => {
    const archivo = join(temporal, nombre);
    writeFileSync(archivo, codigo);
    return archivo;
  };
  const comun = { bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json"), external: ["@supabase/supabase-js"] };
  const alias = { "server-only": doble("vacio.mjs", "export {};\n") };

  const lib = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  const entrada = doble("entrada.ts", ["lotes-sync", "supabase-mapeo", "privacidad"].map((m) => `export * from "${lib(m)}";`).join("\n"));
  const salida = join(temporal, "lib.mjs");
  await build({ ...comun, entryPoints: [entrada], outfile: salida, alias });
  L = await import(pathToFileURL(salida).href);

  const salidaRuta = join(temporal, "ruta.mjs");
  await build({
    ...comun,
    entryPoints: [join(RAIZ, "app/api/supabase/localizaciones/route.ts")],
    outfile: salidaRuta,
    alias: {
      ...alias,
      "@/lib/supabase-servidor": doble("supabase.mjs", "export const clienteServicio = () => globalThis.__supabaseAuditoria;\n"),
      "next-auth/next": doble("next-auth.mjs", "export const getServerSession = async () => ({ user: { id: 'u', rol: 'PRODUCCION', espacio: 'principal' } });\n"),
      "@/auth": doble("auth.mjs", "export const authOptions = {};\n"),
      "@/lib/espacio-servidor": doble("ambito.mjs", "export const ambitoDeSesionServidor = async () => null;\n"),
      "@/lib/eliminadas-servidor": doble("eliminadas.mjs", "export const leerEliminadas = async () => [];\nexport const registrarEliminadasServidor = async () => {};\n"),
    },
  });
  ruta = await import(pathToFileURL(salidaRuta).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const letras = (n) => "a".repeat(n);

/** Gestión con los módulos que más ocupan al máximo de lo que admite cada uno. */
const gestionMaxima = () => ({
  historial: Array.from({ length: 40 }, () => ({ t: "2026-12-01T10:00:00.000Z", tipo: "presupuesto", texto: letras(160), autor: letras(40), campo: "tarifaRodaje", antes: letras(80), despues: letras(80) })),
  secuencias: Array.from({ length: 30 }, (_, i) => ({ id: `sec-${i}${letras(30)}`, numero: String(i), ambientacion: letras(300), minutos: 90 })),
  croquis: { puntos: Array.from({ length: 40 }, (_, i) => ({ id: `p${i}${letras(30)}`, tipo: "camion", latitud: 40.4167754, longitud: -3.7037902, nota: letras(140), metros: 120 })) },
  anacronismos: { referencia: letras(40), elementos: Array.from({ length: 30 }, (_, i) => ({ id: `e${i}${letras(30)}`, texto: letras(120), categoria: "otro" })) },
  planta: { marcadores: Array.from({ length: 30 }, (_, i) => ({ id: `m${i}${letras(30)}`, tipo: "camara", x: 0.123456, y: 0.654321 })) },
  anotaciones: { foto: Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, x: 0.5, y: 0.5, texto: letras(60), visible: false })) },
  notasDepartamento: { direccion: letras(800), fotografia: letras(800), arte: letras(800), produccion: letras(800) },
});

const localizacion = (id) => ({
  id, nombre: "Palacete", tipoEspacio: "Palacete", distritoBarrio: null, direccion: "", municipio: "Madrid", latitud: 40.4, longitud: -3.7,
  potenciaElectricaKw: null, galiboCamionesM: null, espacioBaseProd: false, tomaAgua: false, esZbedepCentro: false, fotos: [], asignaciones: [],
});

const fila = (id, gestion = {}) => L.localizacionAFila(localizacion(id), gestion, "PROPUESTA", undefined);

const baseFalsa = () => {
  const guardadas = [];
  globalThis.__supabaseAuditoria = {
    from: () => ({
      select: () => ({ in: async () => ({ data: [], error: null }) }),
      upsert: async (filas) => {
        guardadas.push(...filas);
        return { error: null };
      },
    }),
  };
  return guardadas;
};

const enviar = (filas) => ruta.POST(new Request("http://local/api/supabase/localizaciones", { method: "POST", body: JSON.stringify({ filas }) }));

describe("sincronización de fichas grandes", () => {
  test("una ficha con todos los módulos al máximo sigue siendo válida", () => {
    const grande = fila("loc-grande", gestionMaxima());
    const tamano = JSON.stringify(grande.extra).length;
    assert.ok(tamano > 40_000, `la prueba debe superar el límite antiguo (${tamano})`);
    assert.ok(tamano < L.MAX_EXTRA_CARACTERES);
    assert.ok(L.validarFila(grande));
  });

  test("una fila inválida no bloquea al resto del lote: se guardan las buenas y se devuelve 422 con su id", async () => {
    const guardadas = baseFalsa();
    const mala = fila("loc-mala", { notasNegociacion: letras(L.MAX_EXTRA_CARACTERES) });
    const respuesta = await enviar([fila("loc-buena"), mala]);
    assert.equal(respuesta.status, 422);
    const cuerpo = await respuesta.json();
    assert.deepEqual(cuerpo.invalidas, ["loc-mala"]);
    assert.equal(cuerpo.guardadas, 1);
    assert.deepEqual(guardadas.map((f) => f.id), ["loc-buena"]);
  });

  test("si ninguna es válida no se escribe nada", async () => {
    const guardadas = baseFalsa();
    const respuesta = await enviar([{ id: "loc-rota" }, null]);
    assert.equal(respuesta.status, 422);
    assert.deepEqual((await respuesta.json()).invalidas, ["loc-rota", ""]);
    assert.equal(guardadas.length, 0);
  });

  test("un lote correcto responde como antes", async () => {
    const guardadas = baseFalsa();
    const respuesta = await enviar([fila("loc-1"), fila("loc-2")]);
    assert.equal(respuesta.status, 200);
    assert.equal((await respuesta.json()).guardadas, 2);
    assert.equal(guardadas.length, 2);
  });

  test("los envíos se parten por número y por tamaño, y un elemento enorme viaja solo", () => {
    const medir = (x) => x;
    assert.equal(L.primerLote(Array.from({ length: 60 }, () => "a"), medir, 25).length, 25);
    assert.equal(L.primerLote([letras(60), letras(60), letras(60)], medir, 25, 130).length, 2);
    assert.equal(L.primerLote([letras(500), "a"], medir, 25, 130).length, 1);
    assert.equal(L.primerLote([], medir, 25).length, 0);
    // Un lote lleno cabe siempre en lo que admite la ruta.
    assert.ok(L.MAX_CARACTERES_LOTE + L.MAX_EXTRA_CARACTERES < L.MAX_BYTES_SINCRONIZACION);
  });
});

describe("privacidad del texto libre", () => {
  test("el entorno escrito a mano se depura antes de llegar a quien consulta", () => {
    const salida = L.filaDeConsulta({ extra: { gestion: { entorno: "Casco histórico. El propietario pide 900 € al día." } } });
    assert.equal(salida.extra.gestion.entorno, "Casco histórico.");
    assert.equal(L.filaDeConsulta({ extra: { gestion: { entorno: "Polígono industrial" } } }).extra.gestion.entorno, "Polígono industrial");
  });
});

describe("traducciones", () => {
  test("todo texto literal pasado a t() o a un aviso tiene versión en inglés", () => {
    const arbol = (archivo) => ts.createSourceFile(archivo, readFileSync(archivo, "utf8"), ts.ScriptTarget.Latest, true, archivo.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const recorrer = (nodo, ver) => {
      ver(nodo);
      ts.forEachChild(nodo, (hijo) => recorrer(hijo, ver));
    };
    const claves = new Set();
    recorrer(arbol(join(RAIZ, "lib/i18n.ts")), (n) => {
      if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isIdentifier(n.name))) claves.add(n.name.text);
    });
    const literales = (e) => {
      if (!e) return [];
      if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e.text];
      if (ts.isConditionalExpression(e)) return [...literales(e.whenTrue), ...literales(e.whenFalse)];
      if (ts.isParenthesizedExpression(e)) return literales(e.expression);
      return [];
    };
    const archivos = [];
    const andar = (carpeta) => {
      for (const nombre of readdirSync(carpeta)) {
        const camino = join(carpeta, nombre);
        if (statSync(camino).isDirectory()) andar(camino);
        else if (/\.tsx?$/.test(nombre) && nombre !== "i18n.ts") archivos.push(camino);
      }
    };
    andar(join(RAIZ, "app"));
    andar(join(RAIZ, "lib"));
    // Etiquetas de registro del servidor: no llegan a la interfaz.
    const ignorar = new Set(["la base principal", "Supabase"]);
    const faltan = new Set();
    for (const archivo of archivos) {
      recorrer(arbol(archivo), (n) => {
        if (!ts.isCallExpression(n)) return;
        const nombre = n.expression.getText().split(".").pop();
        if (!["t", "tr", "avisar", "setNotificacion"].includes(nombre)) return;
        for (const s of literales(n.arguments[0])) if (/\p{L}{2}/u.test(s) && !claves.has(s) && !ignorar.has(s)) faltan.add(s);
      });
    }
    assert.deepEqual([...faltan], []);
  });
});
