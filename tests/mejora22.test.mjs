// Mejora 22: freno a la fuerza bruta en el acceso, copia local que caduca con la sesión, carga diferida y SQL único.
//
// Cómo ejecutarlo:  npm test
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;
let auth;
let navegador;

const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora22-"));
  const doble = (nombre, codigo) => {
    const archivo = join(temporal, nombre);
    writeFileSync(archivo, codigo);
    return archivo;
  };
  const comun = { bundle: true, platform: "node", format: "esm", logLevel: "silent", jsx: "automatic", tsconfig: join(RAIZ, "tsconfig.json") };
  const alias = { "server-only": doble("vacio.mjs", "export {};\n") };
  const cargar = async (nombre, opciones) => {
    const salida = join(temporal, nombre);
    await build({ ...comun, ...opciones, outfile: salida });
    return import(pathToFileURL(salida).href);
  };
  const ruta = (r) => join(RAIZ, r).replace(/\\/g, "/");

  L = await cargar("lib.mjs", { entryPoints: [doble("entrada.ts", ["lib/limite-acceso", "lib/sesion-local"].map((m) => `export * from "${ruta(m)}";`).join("\n"))], alias });

  auth = await cargar("auth.mjs", {
    entryPoints: [join(RAIZ, "auth.ts")],
    alias: {
      ...alias,
      "@/lib/prisma": doble("prisma.mjs", "export const prisma = { usuario: { findUnique: async (q) => globalThis.__usuario(q.where.email) } };\n"),
      bcryptjs: doble("bcrypt.mjs", "export const compare = async (a, b) => { globalThis.__comprobaciones += 1; return a === b; };\n"),
      "@/lib/supabase-auth": doble("supabase-auth.mjs", "export const accederConSupabase = async () => globalThis.__acceso;\n"),
      "@/lib/supabase-servidor": doble("supabase.mjs", "export const clienteServicio = () => null;\n"),
      "next-auth/providers/credentials": doble("credentials.mjs", "export default (opciones) => opciones;\n"),
    },
  });

  navegador = await cargar("navegador.mjs", {
    entryPoints: [doble("navegador.ts", `export { purgarCopiaSensible } from "${ruta("app/components/RegistroServiceWorker")}";\nexport * from "${ruta("app/components/sesionLocal")}";`)],
    external: ["react", "react/jsx-runtime"],
  });
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

// ================================================================ 1. Freno a la fuerza bruta
const MINUTO = 60_000;
const huella = (t) => t;

const almacenFalso = () => {
  const filas = new Map();
  return {
    filas,
    leer: async (claves) => new Map(claves.filter((c) => filas.has(c)).map((c) => [c, filas.get(c)])),
    guardar: async (registros) => registros.forEach((r, c) => filas.set(c, r)),
    borrar: async (claves) => claves.forEach((c) => filas.delete(c)),
  };
};

const fallar = async (abrir, veces, correo = "a@x.es", ip = "1.1.1.1") => {
  let ultimo;
  for (let i = 0; i < veces; i += 1) ultimo = await abrir(correo, ip);
  return ultimo;
};

describe("límite de intentos de acceso", () => {
  test("al quinto fallo se bloquea y cada bloqueo siguiente dura más", async () => {
    let ahora = 1_000_000;
    const abrir = L.crearLimitador({ huella, ahora: () => ahora });
    assert.equal((await fallar(abrir, 5)).espera, 0);
    assert.equal((await abrir("a@x.es", "1.1.1.1")).espera, 60);
    const esperas = [];
    for (let i = 0; i < 4; i += 1) {
      ahora += 61 * MINUTO;
      assert.equal((await abrir("a@x.es", "1.1.1.1")).espera, 0);
      esperas.push((await abrir("a@x.es", "1.1.1.1")).espera / 60);
    }
    assert.deepEqual(esperas, [5, 15, 60, 60]);
  });

  test("un acierto olvida los fallos de la cuenta, pero no limpia el contador de la IP", async () => {
    const abrir = L.crearLimitador({ huella });
    await fallar(abrir, 4);
    await (await abrir("a@x.es", "1.1.1.1")).acierto();
    assert.equal((await fallar(abrir, 5)).espera, 0);

    const porIp = L.crearLimitador({ huella });
    for (let i = 0; i < 29; i += 1) await porIp(`${i}@x.es`, "2.2.2.2");
    await (await porIp("propia@x.es", "2.2.2.2")).acierto();
    assert.equal((await porIp("otra@x.es", "2.2.2.2")).espera, 0);
    assert.ok((await porIp("mas@x.es", "2.2.2.2")).espera > 0, "30 fallos desde una IP la bloquean aunque cambie el correo");
  });

  test("desde otra IP la cuenta no queda bloqueada enseguida (nadie deja fuera a otra persona con cinco fallos)", async () => {
    const abrir = L.crearLimitador({ huella });
    await fallar(abrir, 6, "a@x.es", "9.9.9.9");
    assert.equal((await abrir("a@x.es", "1.1.1.1")).espera, 0);
    for (let i = 0; i < 20; i += 1) await abrir("a@x.es", `3.3.3.${i}`);
    assert.ok((await abrir("a@x.es", "4.4.4.4")).espera > 0, "un ataque repartido entre muchas IP acaba bloqueando la cuenta");
  });

  test("una ráfaga en paralelo no cuela más comprobaciones que el umbral", async () => {
    const abrir = L.crearLimitador({ huella, almacen: almacenFalso() });
    const intentos = await Promise.all(Array.from({ length: 20 }, () => abrir("a@x.es", "1.1.1.1")));
    assert.equal(intentos.filter((i) => i.espera === 0).length, 5);
  });

  test("el almacén compartido bloquea también en otra instancia, y si falla se sigue frenando en memoria", async () => {
    const almacen = almacenFalso();
    await fallar(L.crearLimitador({ huella, almacen }), 5);
    assert.ok((await L.crearLimitador({ huella, almacen })("a@x.es", "1.1.1.1")).espera > 0);

    const roto = { leer: async () => Promise.reject(new Error("sin tabla")), guardar: async () => Promise.reject(new Error("sin tabla")), borrar: async () => Promise.reject(new Error("sin tabla")) };
    const abrir = L.crearLimitador({ huella, almacen: roto });
    await fallar(abrir, 5);
    assert.ok((await abrir("a@x.es", "1.1.1.1")).espera > 0);
  });

  test("un intento anulado (servicio caído) no cuenta y a las 24 h sin fallos se empieza de cero", async () => {
    let ahora = 1_000_000;
    const abrir = L.crearLimitador({ huella, ahora: () => ahora });
    for (let i = 0; i < 10; i += 1) await (await abrir("a@x.es", "1.1.1.1")).anular();
    assert.equal((await fallar(abrir, 4)).espera, 0);
    ahora += 25 * 60 * MINUTO;
    assert.equal((await fallar(abrir, 5)).espera, 0);
  });

  test("el mensaje dice cuánto esperar y la IP sale de las cabeceras de la plataforma", () => {
    assert.match(L.mensajeDeBloqueo(L.errorDeBloqueo(61)), /vuelve a probar en 2 minutos\./);
    assert.match(L.mensajeDeBloqueo(L.errorDeBloqueo(30)), /1 minuto\./);
    assert.equal(L.mensajeDeBloqueo("CredentialsSignin"), null);
    assert.equal(L.ipDeCabeceras({ "x-forwarded-for": "5.5.5.5, 10.0.0.1" }), "5.5.5.5");
    assert.equal(L.ipDeCabeceras({ "x-real-ip": "6.6.6.6", "x-forwarded-for": "5.5.5.5" }), "6.6.6.6");
    assert.equal(L.ipDeCabeceras({}), null);
  });
});

describe("authorize con el límite puesto", () => {
  const autorizar = (email, password) => auth.authOptions.providers[0].authorize({ email, password }, { headers: { "x-real-ip": "7.7.7.7" } });

  beforeEach(() => {
    globalThis.__comprobaciones = 0;
    globalThis.__usuario = (email) => (email.startsWith("equipo") ? { id: "u1", email, nombre: "Equipo", rol: "ADMIN", password: "correcta" } : null);
    globalThis.__acceso = { ok: false, motivo: "credenciales" };
  });

  test("tras cinco fallos ni la contraseña correcta se comprueba", async () => {
    for (let i = 0; i < 5; i += 1) assert.equal(await autorizar("equipo1@x.es", "mala"), null);
    await assert.rejects(autorizar("equipo1@x.es", "correcta"), /ACCESO_BLOQUEADO:\d+/);
    assert.equal(globalThis.__comprobaciones, 5);
  });

  test("acertar antes del límite entra y reinicia la cuenta", async () => {
    for (let i = 0; i < 4; i += 1) await autorizar("equipo2@x.es", "mala");
    assert.equal((await autorizar("equipo2@x.es", "correcta")).id, "u1");
    for (let i = 0; i < 4; i += 1) assert.equal(await autorizar("equipo2@x.es", "mala"), null);
  });

  test("las cuentas propias también tienen límite y un Supabase caído no cuenta", async () => {
    globalThis.__acceso = { ok: false, motivo: "no-disponible" };
    for (let i = 0; i < 8; i += 1) assert.equal(await autorizar("propia@x.es", "x"), null);
    globalThis.__acceso = { ok: false, motivo: "credenciales" };
    for (let i = 0; i < 5; i += 1) await autorizar("propia@x.es", "x");
    await assert.rejects(autorizar("propia@x.es", "x"), /ACCESO_BLOQUEADO/);
  });

  test("la sesión informa de cuándo caduca la cookie", async () => {
    const sesion = await auth.authOptions.callbacks.session({ session: { user: {} }, token: { sub: "u1", rol: "ADMIN", exp: 2_000_000_000 } });
    assert.equal(sesion.caduca, 2_000_000_000_000);
  });
});

// ================================================================ 2. Copia local ligada a la sesión
const almacenamiento = (inicial = {}) => {
  const datos = new Map(Object.entries(inicial));
  const base = {
    getItem: (c) => (datos.has(c) ? datos.get(c) : null),
    setItem: (c, v) => datos.set(c, String(v)),
    removeItem: (c) => datos.delete(c),
    datos,
  };
  return new Proxy(base, { ownKeys: () => [...datos.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
};

describe("caducidad de la sesión en el dispositivo", () => {
  test("manda el servidor; sin respuesta, manda el reloj", () => {
    assert.equal(L.sesionVencida("1000", 999), false);
    assert.equal(L.sesionVencida("1000", 1000), true);
    assert.equal(L.sesionVencida(null, 1000), false);
    assert.equal(L.sesionPerdida("cerrada", false), true);
    assert.equal(L.sesionPerdida("activa", true), false);
    assert.equal(L.sesionPerdida("desconocida", false), false);
    assert.equal(L.sesionPerdida("desconocida", true), true);
  });

  test("la purga borra lo recuperable y las cachés, y conserva lo que aún no se ha sincronizado", async () => {
    const local = almacenamiento({
      "locamad-explorador-v1": JSON.stringify({ gestion: { subida: { contacto: "Ana" }, pendiente: { contacto: "Luis" } }, notas: { subida: "tarifa 900" }, seleccion: ["subida"] }),
      "locamad-pendientes-v1": JSON.stringify(["pendiente"]),
      "locamad-asistente-ia-v1": "clave",
      "locamad-sesion-caduca": "1",
    });
    const borradas = [];
    globalThis.window = { localStorage: local, sessionStorage: almacenamiento() };
    globalThis.caches = { delete: async (n) => (borradas.push(n), true), open: async () => ({ put: async () => {}, delete: async () => {} }) };
    try {
      await navegador.purgarCopiaSensible();
    } finally {
      delete globalThis.window;
      delete globalThis.caches;
    }
    const almacen = JSON.parse(local.getItem("locamad-explorador-v1"));
    assert.deepEqual(Object.keys(almacen.gestion), ["pendiente"]);
    assert.deepEqual(almacen.notas, {});
    assert.equal(local.getItem("locamad-asistente-ia-v1"), null);
    assert.equal(local.getItem("locamad-sesion-caduca"), null);
    for (const nombre of ["locamad-paginas", "locamad-fotos", "locamad-sesion"]) assert.ok(borradas.includes(nombre), `falta borrar ${nombre}`);
  });

  test("al caducar no se pierden presupuestos ni invitaciones que no llegaron al servidor", async () => {
    const miembros = [{ email: "a@x.es" }];
    const local = almacenamiento({
      "locamad-explorador-v1": JSON.stringify({ presupuestos: { subido: 100, sinSubir: 200 }, invitaciones: { enviada: miembros, sinEnviar: miembros } }),
      "locamad-presupuestos-pendientes-v1": JSON.stringify(["sinSubir"]),
      "locamad-supabase-firmas-proyectos-v1": JSON.stringify({ enviada: JSON.stringify({ id: "enviada", miembros }) }),
    });
    globalThis.window = { localStorage: local, sessionStorage: almacenamiento() };
    try {
      await navegador.purgarCopiaSensible();
    } finally {
      delete globalThis.window;
    }
    const almacen = JSON.parse(local.getItem("locamad-explorador-v1"));
    assert.deepEqual(almacen.presupuestos, { sinSubir: 200 });
    assert.deepEqual(Object.keys(almacen.invitaciones), ["sinEnviar"]);
  });

  test("el service worker no sirve páginas guardadas con la sesión vencida", () => {
    const sw = fuente("scripts/sw-fuente.js");
    assert.match(sw, /cachedResponseWillBeUsed/);
    assert.match(sw, /from "\.\.\/lib\/sesion-local"/);
    assert.match(sw, /caches\.delete\("locamad-paginas"\)/);
  });

  test("con la sesión caducada el explorador se desmonta antes de limpiar", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{caducada \? \(\s*<SesionCaducada \/>/);
    assert.match(fuente("app/page.tsx"), /sesionCaduca: session\.caduca/);
    assert.match(fuente("app/login/page.tsx"), /<LimpiezaSinSesion \/>/);
  });
});

// ================================================================ 3. Carga diferida
describe("el paquete inicial no arrastra lo pesado", () => {
  const explorador = () => fuente("app/components/ExploradorLocalizaciones.tsx");
  const DIFERIDOS = [
    "ModalFormularioLocalizacion", "CapturaRapida", "PanelControlProyecto", "PanelEjecutivo", "MesaDeLuzContacto", "ComparadorCaraACara", "PlanJornada",
    "TableroEstados", "Lookbook", "DossierEditorial", "DossierLujo", "GeneradorDocumentosRodaje", "DocumentacionOperativa", "CalculadoraLogistica",
    "VentanillaPermisos", "FilmCommissions", "PermisoRodaje", "GestionProyectos", "PlanificadorRuta", "ParteLocalizaciones", "ImportarListado", "packProduccion",
  ];

  test("el explorador no importa de forma estática ningún panel ni exportador (los tipos sí valen)", () => {
    const estaticos = [...explorador().matchAll(/^import (?!type )[^;]*?from "\.\/([A-Za-z]+)";/gms)].map((m) => m[1]);
    assert.ok(estaticos.length > 20);
    for (const modulo of DIFERIDOS) {
      assert.ok(!estaticos.includes(modulo), `${modulo} vuelve a estar en el paquete inicial`);
      assert.ok(explorador().includes(`import("./${modulo}")`), `${modulo} no se carga de forma diferida`);
    }
  });

  test("los SDK de subida se descargan al usarlos", () => {
    assert.doesNotMatch(fuente("lib/supabase.ts"), /^import \{[^}]*\} from "@supabase\/supabase-js"/m);
    assert.doesNotMatch(fuente("app/components/SelectorFotos.tsx"), /^import \{ upload \}/m);
  });
});

// ================================================================ 4. Un único script de actualización
describe("SQL: solo supabase/sync_schema.sql", () => {
  const recorrer = (carpeta, salida = []) => {
    for (const nombre of readdirSync(join(RAIZ, carpeta))) {
      const camino = join(carpeta, nombre);
      if (statSync(join(RAIZ, camino)).isDirectory()) recorrer(camino, salida);
      else if (/\.(tsx?|md|sql|mjs|js)$/.test(nombre)) salida.push(relative(RAIZ, join(RAIZ, camino)).replace(/\\/g, "/"));
    }
    return salida;
  };

  test("el script antiguo no existe ni se menciona", () => {
    assert.equal(existsSync(join(RAIZ, "supabase_schema_update.sql")), false);
    for (const f of [...recorrer("app"), ...recorrer("lib"), ...recorrer("supabase"), "README.md"]) assert.doesNotMatch(fuente(f), /supabase_schema_update/, f);
  });

  test("el único esquema del repositorio es sync_schema.sql y todas las referencias apuntan a él", () => {
    assert.deepEqual(recorrer("supabase").filter((f) => f.endsWith(".sql")), ["supabase/sync_schema.sql"]);
    assert.deepEqual(readdirSync(RAIZ).filter((f) => f.endsWith(".sql")), []);
    for (const f of [...recorrer("app"), ...recorrer("lib"), ...recorrer("supabase"), ...recorrer("tests"), ...recorrer("scripts"), "README.md", "AGENTS.md"]) {
      for (const [, nombre] of fuente(f).matchAll(/supabase\/([\w-]+)\.sql/g)) assert.equal(nombre, "sync_schema", `${f} apunta a otro esquema`);
    }
    // Nada de lo que se pega en el SQL Editor puede vaciar ni borrar una tabla.
    const sentencias = fuente("supabase/sync_schema.sql").split("\n").filter((linea) => !linea.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(sentencias, /drop\s+table|truncate|delete\s+from/i);
  });

  test("sync_schema.sql cubre lo que hacía y la tabla de intentos nace cerrada", () => {
    const sql = fuente("supabase/sync_schema.sql");
    assert.match(sql, /alter table public\.locations add column if not exists title\s+text;/);
    assert.match(sql, /create table if not exists public\.intentos_acceso/);
    assert.match(sql, /alter table public\.intentos_acceso enable row level security;/);
    assert.match(sql, /revoke all on public\.intentos_acceso from anon, authenticated;/);
    assert.doesNotMatch(sql, /create policy/i);
  });
});
