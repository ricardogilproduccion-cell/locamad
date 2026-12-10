// Autenticación de las rutas internas de app/api/: ninguna atiende a un anónimo, y las que son de gestión tampoco a los
// roles de solo consulta. Cada ruta se empaqueta con esbuild y se llama de verdad, con la sesión, la base de datos, el
// almacenamiento y la red sustituidos por dobles que anotan cualquier acceso: una petición denegada no debe tocar nada.
//
// Cómo ejecutarlo:  npm test
//
// Si añades una ruta o un método HTTP nuevo en app/api/, el primer test falla hasta que lo registres en RUTAS: así no
// queda ningún endpoint sin su comprobación de sesión.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const API = join(RAIZ, "app", "api");

// Roles que gestionan (ver lib/roles.ts) y roles de solo consulta que existen en la base de datos.
const ROLES_SIN_PERMISO = ["INVITADO", "SCOUT", "DIRECCION_ARTE", undefined];
const ROL_GESTION = "PRODUCCION";

/**
 * rol: "sesion" = basta con haber iniciado sesión; "gestion" = además hace falta un rol de gestión.
 * contexto: segundo argumento de los manejadores con parámetros de ruta.
 */
const RUTAS = [
  { archivo: "sesion/route.ts", url: "/api/sesion", metodos: { GET: { rol: "sesion" } } },
  { archivo: "geo/resolver/route.ts", url: "/api/geo/resolver", metodos: { POST: { rol: "gestion" } } },
  { archivo: "localizaciones/route.ts", url: "/api/localizaciones", metodos: { GET: { rol: "sesion" }, POST: { rol: "gestion" } } },
  { archivo: "localizaciones/[id]/route.ts", url: "/api/localizaciones/x", metodos: { DELETE: { rol: "gestion", contexto: { params: Promise.resolve({ id: "x" }) } } } },
  { archivo: "valoracion/firma/route.ts", url: "/api/valoracion/firma?proyecto=p1", metodos: { GET: { rol: "gestion" } } },
  { archivo: "proyectos/route.ts", url: "/api/proyectos", metodos: { GET: { rol: "sesion" }, POST: { rol: "gestion" } } },
  { archivo: "proyectos/[proyectoId]/localizaciones/route.ts", url: "/api/proyectos/p1/localizaciones", metodos: { POST: { rol: "gestion", contexto: { params: Promise.resolve({ proyectoId: "p1" }) } } } },
  {
    archivo: "proyectos/[proyectoId]/presupuesto/route.ts",
    url: "/api/proyectos/p1/presupuesto",
    metodos: { GET: { rol: "gestion", contexto: { params: Promise.resolve({ proyectoId: "p1" }) } }, PUT: { rol: "gestion", contexto: { params: Promise.resolve({ proyectoId: "p1" }) } } },
  },
  // Búsqueda de lugares en internet: proxy de Nominatim con cola compartida; cualquier sesión, nunca un anónimo.
  { archivo: "scouting/search/route.ts", url: "/api/scouting/search?q=bar&zona=cam", metodos: { GET: { rol: "sesion" } } },
  { archivo: "supabase/estado/route.ts", url: "/api/supabase/estado", metodos: { GET: { rol: "sesion" } } },
  { archivo: "supabase/jornadas/route.ts", url: "/api/supabase/jornadas?proyecto=p1", metodos: { GET: { rol: "sesion" }, POST: { rol: "gestion" }, DELETE: { rol: "gestion" } } },
  { archivo: "supabase/localizaciones/route.ts", url: "/api/supabase/localizaciones", metodos: { GET: { rol: "sesion" }, POST: { rol: "gestion" }, DELETE: { rol: "gestion" } } },
  { archivo: "supabase/proyectos/route.ts", url: "/api/supabase/proyectos", metodos: { POST: { rol: "gestion" }, DELETE: { rol: "gestion" } } },
  { archivo: "supabase/subida/route.ts", url: "/api/supabase/subida", metodos: { POST: { rol: "gestion" } } },
  { archivo: "uploads/route.ts", url: "/api/uploads", metodos: { GET: { rol: "gestion" }, POST: { rol: "gestion" } } },
];

// El manejador de NextAuth es el propio inicio de sesión: no se protege con una sesión.
// /api/registro es pública por diseño (crear una cuenta no puede exigir sesión): tiene sus propias pruebas más abajo.
const EXENTAS = new Set(["auth/[...nextauth]/route.ts", "registro/route.ts", "valoracion/route.ts"]);

const HTTP = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function rutasEnDisco(directorio = API, salida = []) {
  for (const nombre of readdirSync(directorio)) {
    const completo = join(directorio, nombre);
    if (statSync(completo).isDirectory()) rutasEnDisco(completo, salida);
    else if (nombre === "route.ts") salida.push(relative(API, completo).split(sep).join("/"));
  }
  return salida.sort();
}

function metodosExportados(texto) {
  const encontrados = new Set();
  for (const metodo of HTTP) {
    if (new RegExp(`export\\s+(?:async\\s+)?function\\s+${metodo}\\b|export\\s+const\\s+${metodo}\\s*=|export\\s*\\{[^}]*\\b${metodo}\\b[^}]*\\}`).test(texto)) encontrados.add(metodo);
  }
  return [...encontrados].sort();
}

// ---------------------------------------------------------------- Dobles
const DOBLES = {
  "sesion.mjs": `export const getServerSession = async () => globalThis.__sesion ?? null;\n`,
  "auth.mjs": `export const authOptions = {};\n`,
  "cache.mjs": `const tocar = (n) => (...a) => { globalThis.__toques.push("next/cache." + n); };\nexport const revalidatePath = tocar("revalidatePath");\nexport const revalidateTag = tocar("revalidateTag");\n`,
  // Cualquier acceso a la base de datos, a Supabase o al almacenamiento queda anotado y falla.
  "prisma.mjs": `export const prisma = new Proxy({}, { get(_, p) { globalThis.__toques.push("prisma." + String(p)); throw new Error("tocó la base de datos"); } });\n`,
  "supabase.mjs": `export const clienteServicio = () => { globalThis.__toques.push("supabase"); throw new Error("tocó Supabase"); };\n`,
  "blob.mjs": `const tocar = (n) => async () => { globalThis.__toques.push("blob." + n); throw new Error("tocó el almacenamiento"); };\nexport const put = tocar("put");\nexport const del = tocar("del");\nexport const list = tocar("list");\n`,
  "vacio.mjs": `export {};
`,
  "blob-cliente.mjs": `export const handleUpload = async () => { globalThis.__toques.push("blob.handleUpload"); throw new Error("tocó el almacenamiento"); };\n`,
};

let temporal;
const modulos = new Map();

before(async () => {
  // Dentro del proyecto (node_modules/.cache, ignorado por git) para que los paquetes externos se resuelvan igual que en la app.
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-api-auth-"));
  const dobles = join(temporal, "dobles");
  mkdirSync(dobles);
  for (const [nombre, contenido] of Object.entries(DOBLES)) writeFileSync(join(dobles, nombre), contenido);
  const alias = {
    "next-auth/next": join(dobles, "sesion.mjs"),
    "@/auth": join(dobles, "auth.mjs"),
    "next/cache": join(dobles, "cache.mjs"),
    "@/lib/prisma": join(dobles, "prisma.mjs"),
    "@/lib/supabase-servidor": join(dobles, "supabase.mjs"),
    "@vercel/blob": join(dobles, "blob.mjs"),
    "@vercel/blob/client": join(dobles, "blob-cliente.mjs"),
    "server-only": join(dobles, "vacio.mjs"),
  };
  for (const ruta of RUTAS) {
    const salida = join(temporal, ruta.archivo.replace(/[^A-Za-z0-9]+/g, "_") + ".mjs");
    await build({
      entryPoints: [join(API, ruta.archivo)],
      outfile: salida,
      bundle: true,
      platform: "node",
      format: "esm",
      logLevel: "silent",
      tsconfig: join(RAIZ, "tsconfig.json"),
      alias,
      external: ["@prisma/client", "@supabase/supabase-js"],
    });
    modulos.set(ruta.archivo, await import(pathToFileURL(salida).href));
  }
  // Ruta pública de alta de cuentas (fuera de RUTAS: no exige sesión).
  const registro = join(temporal, "registro.mjs");
  await build({ entryPoints: [join(API, "registro/route.ts")], outfile: registro, bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json"), alias, external: ["@prisma/client", "@supabase/supabase-js"] });
  modulos.set("registro/route.ts", await import(pathToFileURL(registro).href));
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

// ---------------------------------------------------------------- Utilidades
const fetchReal = globalThis.fetch;

function entorno(sesion) {
  globalThis.__sesion = sesion;
  globalThis.__toques = [];
  globalThis.__salidas = [];
  // Cualquier salida a la red (Nominatim, Supabase, Vercel Blob…) queda anotada y falla.
  globalThis.fetch = async (destino) => {
    globalThis.__salidas.push(String(destino));
    throw new Error("salida a la red no permitida en el test");
  };
}

function restaurar() {
  globalThis.fetch = fetchReal;
  delete globalThis.__sesion;
  delete globalThis.__toques;
  delete globalThis.__salidas;
}

async function llamar(ruta, metodo, { sesion = null, cabeceras = {}, url = ruta.url } = {}) {
  const definicion = ruta.metodos[metodo];
  entorno(sesion);
  try {
    const conCuerpo = metodo !== "GET";
    const peticion = new Request(`http://localhost${url}`, {
      method: metodo,
      headers: { "Content-Type": "application/json", ...cabeceras },
      ...(conCuerpo ? { body: "{}" } : {}),
    });
    const respuesta = await modulos.get(ruta.archivo)[metodo](peticion, definicion.contexto);
    const cuerpo = await respuesta.json().catch(() => null);
    return { estado: respuesta.status, cuerpo, toques: [...globalThis.__toques], salidas: [...globalThis.__salidas] };
  } finally {
    restaurar();
  }
}

const parejas = RUTAS.flatMap((ruta) => Object.entries(ruta.metodos).map(([metodo, definicion]) => ({ ruta, metodo, definicion })));
const etiqueta = ({ ruta, metodo }) => `${metodo} ${ruta.url.split("?")[0]}`;

// ---------------------------------------------------------------- Pruebas
describe("inventario de rutas internas", () => {
  test("todas las rutas y métodos de app/api/ están registrados en este test", () => {
    const enDisco = rutasEnDisco().filter((archivo) => !EXENTAS.has(archivo));
    const registradas = RUTAS.map((ruta) => ruta.archivo).sort();
    assert.deepEqual(enDisco, registradas, "Hay rutas en app/api/ que no están en RUTAS (o al revés). Regístralas con el rol que exigen.");
    for (const ruta of RUTAS) {
      const exportados = metodosExportados(readFileSync(join(API, ruta.archivo), "utf8"));
      assert.deepEqual(exportados, Object.keys(ruta.metodos).sort(), `${ruta.archivo}: los métodos exportados no coinciden con los registrados.`);
    }
  });

  test("cada ruta registrada comprueba la sesión en el servidor", () => {
    for (const ruta of RUTAS) {
      const texto = readFileSync(join(API, ruta.archivo), "utf8");
      assert.match(texto, /getServerSession\(authOptions\)/, `${ruta.archivo} no llama a getServerSession(authOptions)`);
    }
  });
});

describe("peticiones anónimas: 401 y sin tocar nada", () => {
  for (const pareja of parejas) {
    test(etiqueta(pareja), async () => {
      const r = await llamar(pareja.ruta, pareja.metodo);
      assert.equal(r.estado, 401, `se esperaba 401 y fue ${r.estado}`);
      assert.equal(typeof r.cuerpo?.error, "string");
      assert.deepEqual(r.toques, [], `tocó: ${r.toques.join(", ")}`);
      assert.deepEqual(r.salidas, [], `salió a la red: ${r.salidas.join(", ")}`);
    });
  }
});

describe("peticiones anónimas con vista=cliente: también 401", () => {
  // `vista=cliente` es un modo de la interfaz: el servidor no lo distingue de otro acceso. Quien llega por el enlace de
  // cliente no tiene sesión y recibe 401; los datos del cliente salen por una vía aparte (lib/presentacion-servidor.ts).
  for (const pareja of parejas) {
    test(etiqueta(pareja), async () => {
      const separador = pareja.ruta.url.includes("?") ? "&" : "?";
      const r = await llamar(pareja.ruta, pareja.metodo, {
        url: `${pareja.ruta.url}${separador}vista=cliente&proyecto=p1`,
        cabeceras: { Referer: "http://localhost/?vista=cliente&proyecto=p1" },
      });
      assert.equal(r.estado, 401);
      assert.deepEqual(r.toques, []);
      assert.deepEqual(r.salidas, []);
    });
  }
});

describe("rutas de gestión: 403 para los roles de solo consulta", () => {
  for (const pareja of parejas.filter((p) => p.definicion.rol === "gestion")) {
    for (const rol of ROLES_SIN_PERMISO) {
      test(`${etiqueta(pareja)} con rol ${rol ?? "(sin rol)"}`, async () => {
        const r = await llamar(pareja.ruta, pareja.metodo, { sesion: { user: { rol } } });
        assert.equal(r.estado, 403, `se esperaba 403 y fue ${r.estado}`);
        assert.deepEqual(r.toques, [], `tocó: ${r.toques.join(", ")}`);
        assert.deepEqual(r.salidas, []);
      });
    }
  }
});

describe("búsqueda en internet (/api/scouting/search)", () => {
  const ruta = RUTAS.find((candidata) => candidata.archivo === "scouting/search/route.ts");

  test("la sesión se comprueba antes de validar la consulta: un anónimo con parámetros inválidos recibe 401, no 400", async () => {
    const r = await llamar(ruta, "GET", { url: "/api/scouting/search" });
    assert.equal(r.estado, 401);
  });

  for (const rol of [ROL_GESTION, ...ROLES_SIN_PERMISO]) {
    test(`con sesión (${rol ?? "sin rol"}) la petición pasa la puerta y llega a la validación (400, sin salir a la red)`, async () => {
      const r = await llamar(ruta, "GET", { sesion: { user: { rol } }, url: "/api/scouting/search" });
      assert.equal(r.estado, 400);
      assert.deepEqual(r.salidas, []);
      assert.deepEqual(r.toques, []);
    });
  }

  test("una consulta demasiado larga también se rechaza con sesión (la validación sigue activa)", async () => {
    const r = await llamar(ruta, "GET", { sesion: { user: { rol: ROL_GESTION } }, url: `/api/scouting/search?q=${"a".repeat(130)}` });
    assert.equal(r.estado, 400);
  });
});

describe("alta de cuentas (/api/registro): pública, pero sin filtrar nada y sin tocar datos con peticiones inválidas", () => {
  const registrar = async (cuerpo, ip = "10.0.0.1") => {
    entorno(null);
    try {
      const respuesta = await modulos.get("registro/route.ts").POST(new Request("http://localhost/api/registro", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": ip }, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));
      return { estado: respuesta.status, cuerpo: await respuesta.json().catch(() => null), toques: [...globalThis.__toques], salidas: [...globalThis.__salidas] };
    } finally {
      restaurar();
    }
  };
  const valido = { email: "nueva@productora.es", nombre: "Ana", password: "Rodaje2026Madrid", confirmar: "Rodaje2026Madrid" };

  test("datos inválidos: 400 con los campos a corregir, sin base de datos ni red", async () => {
    const r = await registrar({ ...valido, password: "corta", confirmar: "corta" }, "10.0.0.2");
    assert.equal(r.estado, 400);
    assert.equal(typeof r.cuerpo.campos.password, "string");
    assert.deepEqual(r.toques, []);
    assert.deepEqual(r.salidas, []);
  });

  test("cuerpo que no es JSON: 400 sin tocar nada", async () => {
    const r = await registrar("esto no es json", "10.0.0.3");
    assert.equal(r.estado, 400);
    assert.deepEqual(r.toques, []);
  });

  test("campo trampa relleno: responde como si hubiera ido bien, sin crear nada", async () => {
    const r = await registrar({ ...valido, web: "http://spam.example" }, "10.0.0.4");
    assert.equal(r.estado, 200);
    assert.deepEqual(r.toques, []);
    assert.deepEqual(r.salidas, []);
  });

  test("freno por IP: tras varios intentos responde 429", async () => {
    let ultimo;
    for (let i = 0; i < 8; i += 1) ultimo = await registrar({ ...valido, password: "x", confirmar: "x" }, "10.9.9.9");
    assert.equal(ultimo.estado, 429);
  });
});
