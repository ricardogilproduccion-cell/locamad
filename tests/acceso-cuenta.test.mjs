// Regresión del inicio de sesión en móvil: ni envíos nativos antes de cargar, ni «Validando…» para siempre, ni
// expulsiones a /api/auth/error, ni «contraseña incorrecta» cuando lo que falla es el servidor. El alta se cubre en
// alta-cuenta.test.mjs.
//
// Cómo ejecutarlo:  npm test
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const ruta = (r) => r.replace(/\\/g, "/");
let temporal;
let L; // petición y cliente de Supabase
let F; // formulario
let A; // auth.ts

// No hay DOM en la suite: el formulario se compila con los hooks de React sustituidos por unos mínimos, se llama como
// función y se le manda el mismo onSubmit que le mandaría el navegador.
const REACT_DE_PRUEBA = `
export * from "react-real";
let celdas = [], cursor = 0;
export function reiniciar() { celdas = []; }
export function empezar() { cursor = 0; }
export function useState(inicial) {
  const i = cursor++;
  if (!(i in celdas)) celdas[i] = inicial;
  return [celdas[i], (v) => { celdas[i] = typeof v === "function" ? v(celdas[i]) : v; }];
}
export function useRef(inicial) {
  const i = cursor++;
  if (!(i in celdas)) celdas[i] = { current: inicial };
  return celdas[i];
}
export const useEffect = () => {};
export const useSyncExternalStore = () => globalThis.__hidratado;
`;

function doble(nombre, codigo) {
  const archivo = join(temporal, nombre);
  writeFileSync(archivo, codigo);
  return archivo;
}

async function empaquetar(nombre, opciones) {
  const salida = join(temporal, `${nombre}.mjs`);
  await build({
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    ...opciones,
  });
  return import(pathToFileURL(salida).href);
}

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-acceso-"));
  const vacio = doble("server-only.mjs", "export {};\n");

  L = await empaquetar("logica", {
    entryPoints: [
      doble(
        "logica.ts",
        `export * from "${ruta(join(RAIZ, "lib/acceso-cuenta"))}";
export { accederConSupabase } from "${ruta(join(RAIZ, "lib/supabase-auth"))}";`,
      ),
    ],
    alias: { "server-only": vacio },
    external: ["@supabase/supabase-js"],
  });

  const react = doble("react-de-prueba.mjs", REACT_DE_PRUEBA);
  F = await empaquetar("formulario", {
    entryPoints: [
      doble(
        "formulario.tsx",
        `export { FormularioAcceso } from "${ruta(join(RAIZ, "app/login/AccesoCuenta"))}";
export { reiniciar, empezar } from "${ruta(react)}";`,
      ),
    ],
    external: ["react/jsx-runtime", "lucide-react", "next-auth", "next-auth/react"],
    plugins: [
      {
        name: "react-de-prueba",
        setup(b) {
          b.onResolve({ filter: /^react$/ }, () => ({ path: react }));
          b.onResolve({ filter: /^react-real$/ }, () => ({ path: "react", external: true }));
        },
      },
    ],
  });

  A = await empaquetar("auth", {
    entryPoints: [join(RAIZ, "auth.ts")],
    alias: {
      "server-only": vacio,
      "@/lib/prisma": doble("prisma.mjs", "export const prisma = { usuario: { findUnique: async (q) => globalThis.__usuario(q.where.email) } };\n"),
      bcryptjs: doble("bcrypt.mjs", "export const compare = async (a, b) => a === b;\n"),
      "@/lib/supabase-auth": doble("supabase-auth.mjs", "export const accederConSupabase = async () => globalThis.__acceso;\n"),
      "@/lib/supabase-servidor": doble("supabase.mjs", "export const clienteServicio = () => null;\n"),
      "next-auth/providers/credentials": doble("credentials.mjs", "export default (opciones) => opciones;\n"),
    },
  });
});

after(() => rmSync(temporal, { recursive: true, force: true }));

const BASE = "https://locamad.example";
const json = (cuerpo, estado = 200) => () => new Response(JSON.stringify(cuerpo), { status: estado });
const html = () => new Response("<h1>Acepta las condiciones del wifi</h1>");
const sinRed = () => {
  throw new TypeError("Load failed");
};
const colgada = (opciones) => new Promise((_ok, no) => opciones.signal.addEventListener("abort", () => no(opciones.signal.reason)));
const vuelta = (query, estado = 401) => json({ url: `${BASE}/api/auth/error?${query}` }, estado);

const fetchOriginal = globalThis.fetch;
const errorOriginal = console.error;
let peticiones;
let navegaciones;
/** Sustituye la red: qué contesta el token CSRF y qué contesta la comprobación de credenciales. */
function servidor({ csrf = json({ csrfToken: "token-1" }), callback = json({ url: `${BASE}/` }) } = {}) {
  globalThis.fetch = async (url, opciones) => {
    peticiones.push({ url, opciones });
    if (url === "/api/auth/csrf") return csrf(opciones);
    if (url === "/api/auth/callback/credentials") return callback(opciones);
    throw new Error(`petición inesperada: ${url}`);
  };
}

beforeEach(() => {
  peticiones = [];
  navegaciones = [];
  console.error = () => {};
  globalThis.__hidratado = true;
  globalThis.window = { location: { search: "", assign: (url) => navegaciones.push(url) } };
  servidor();
  F.reiniciar();
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
  console.error = errorOriginal;
  delete globalThis.window;
});

// ---- Manejo del formulario ----

const pintar = () => {
  F.empezar();
  return F.FormularioAcceso({ destino: () => "/?proyecto=p1", idBase: "t" });
};
function nodos(arbol, salida = []) {
  if (Array.isArray(arbol)) for (const hijo of arbol) nodos(hijo, salida);
  else if (arbol && typeof arbol === "object" && arbol.props) {
    salida.push(arbol);
    nodos(arbol.props.children, salida);
  }
  return salida;
}
const texto = (nodo) => {
  if (nodo === null || nodo === undefined || typeof nodo === "boolean") return "";
  if (typeof nodo === "string" || typeof nodo === "number") return String(nodo);
  if (Array.isArray(nodo)) return nodo.map(texto).join("");
  return texto(nodo.props?.children);
};
const BUENOS = { email: "ana@productora.es", password: "Rodaje2026Madrid" };
function rellenar(valores) {
  const ids = { email: "t-correo", password: "t-clave" };
  for (const [campo, valor] of Object.entries(valores)) {
    nodos(pintar()).find((n) => n.props.id === ids[campo]).props.onChange({ target: { value: valor } });
  }
}
const enviar = () => nodos(pintar()).find((n) => n.type === "form").props.onSubmit({ preventDefault() {} });
const boton = () => nodos(pintar()).find((n) => n.props.type === "submit");
/** El aviso que está justo encima del botón de envío, o null. */
function aviso() {
  const hijos = [nodos(pintar()).find((n) => n.type === "form").props.children].flat().filter(Boolean);
  const previo = hijos[hijos.findIndex((n) => n.props?.type === "submit") - 1];
  return previo?.props?.role === "alert" ? texto(previo) : null;
}
async function intentar(red = {}, valores = BUENOS) {
  servidor(red);
  rellenar(valores);
  await enviar();
  return aviso();
}

describe("página a medio cargar", () => {
  test("hasta que React está listo, «Acceder» no envía", () => {
    globalThis.__hidratado = false;
    assert.equal(boton().props.disabled, true);
    assert.match(texto(boton()), /Cargando/);
  });

  test("si no termina de cargar, se pide recargar", () => {
    globalThis.__hidratado = false;
    assert.match(texto(pintar()), /recarga la página/);
  });

  test("ya cargada, el botón está activo y ese aviso no está", () => {
    assert.equal(boton().props.disabled, false);
    assert.doesNotMatch(texto(pintar()), /recarga la página/);
  });
});

describe("validación propia, con aviso junto al botón", () => {
  test("noValidate: la burbuja nativa del navegador no puede tragarse el envío", () => {
    assert.equal(nodos(pintar()).find((n) => n.type === "form").props.noValidate, true);
  });

  for (const [caso, valores, esperado] of [
    ["todo vacío", {}, /correo y tu contraseña/],
    ["correo sin arroba", { email: "ana", password: "x" }, /correo electrónico válido/],
    ["sin contraseña", { email: "ana@productora.es" }, /Escribe tu contraseña/],
  ]) {
    test(caso, async () => {
      assert.match(await intentar({}, valores), esperado);
      assert.equal(peticiones.length, 0);
    });
  }
});

describe("errores reales en pantalla", () => {
  for (const [caso, red, esperado] of [
    ["contraseña incorrecta", { callback: vuelta("error=CredentialsSignin") }, /^Correo o contraseña incorrectos\.$/],
    ["correo sin confirmar", { callback: vuelta("error=EMAIL_SIN_CONFIRMAR") }, /no has confirmado tu correo/],
    ["bloqueo por intentos", { callback: vuelta(`error=${encodeURIComponent("ACCESO_BLOQUEADO:120")}`) }, /vuelve a probar en 2 minutos/],
    ["base de datos o Supabase caídos", { callback: vuelta("error=SERVICIO_NO_DISPONIBLE") }, /no está disponible ahora mismo/],
    ["error interno: no se enseña el texto técnico", { callback: vuelta(`error=${encodeURIComponent("Can't reach database server at db:5432")}`) }, /^(?!.*5432).*problema en el servidor/],
    ["token CSRF rechazado", { callback: json({ url: `${BASE}/api/auth/signin?csrf=true` }) }, /Recarga la página/],
    ["sin red al pedir el token", { csrf: sinRed }, /contactar con el servidor/],
    ["sin red al enviar", { callback: sinRed }, /contactar con el servidor/],
    ["500 sin cuerpo", { callback: () => new Response("", { status: 500 }) }, /problema en el servidor/],
    ["token con 503", { csrf: () => new Response("", { status: 503 }) }, /problema en el servidor/],
    ["portal cautivo en el token", { csrf: html }, /no hemos recibido respuesta de LocaMAD/i],
    ["portal cautivo en el envío", { callback: html }, /no hemos recibido respuesta de LocaMAD/i],
  ]) {
    test(caso, async () => {
      assert.match(await intentar(red), esperado);
      assert.deepEqual(navegaciones, [], "un fallo no saca a nadie del login");
      assert.equal(boton().props.disabled, false, "se puede reintentar");
    });
  }

  test("acceso correcto: va a su destino y no enseña ningún aviso", async () => {
    assert.equal(await intentar(), null);
    assert.deepEqual(navegaciones, ["/?proyecto=p1"]);
  });

  test("manda a next-auth lo mismo que mandaba signIn: correo, contraseña, token y destino", async () => {
    await intentar();
    const envio = peticiones.find((p) => p.url === "/api/auth/callback/credentials").opciones;
    assert.equal(envio.method, "POST");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(envio.body)), { ...BUENOS, csrfToken: "token-1", callbackUrl: "/?proyecto=p1", json: "true" });
  });
});

describe("tiempo máximo", () => {
  const datos = { ...BUENOS, destino: "/" };

  for (const [caso, red] of [
    ["el token no llega", { csrf: colgada }],
    ["la comprobación no contesta", { callback: colgada }],
    ["llegan las cabeceras y no el cuerpo", { callback: (o) => ({ ok: true, status: 200, json: () => colgada(o) }) }],
  ]) {
    test(caso, async () => {
      servidor(red);
      const resultado = await L.solicitarAcceso(datos, 30);
      assert.equal(resultado.ok, false);
      assert.match(resultado.error, /tardando demasiado/);
    });
  }

  test("el límite es uno para todo el intento, no uno por petición", async () => {
    servidor();
    await L.solicitarAcceso(datos);
    assert.equal(peticiones.length, 2);
    assert.ok(peticiones[0].opciones.signal);
    assert.equal(peticiones[0].opciones.signal, peticiones[1].opciones.signal);
  });
});

describe("Supabase distingue «caído» de «contraseña mala»", () => {
  const con = (signInWithPassword) => L.accederConSupabase("ana@productora.es", "x", { auth: { signInWithPassword } });
  const falla = (error) => con(async () => ({ data: { user: null }, error }));

  test("excepción de red", async () => {
    assert.deepEqual(
      await con(async () => {
        throw new TypeError("fetch failed");
      }),
      { ok: false, motivo: "caido" },
    );
  });

  test("inalcanzable o 5xx", async () => {
    assert.equal((await falla({ name: "AuthRetryableFetchError", status: 0, message: "fetch failed" })).motivo, "caido");
    assert.equal((await falla({ status: 503, message: "Service unavailable" })).motivo, "caido");
  });

  test("429", async () => {
    assert.equal((await falla({ status: 429, message: "Request rate limit reached" })).motivo, "limite");
  });

  test("credenciales inválidas y correo sin confirmar, como antes", async () => {
    assert.equal((await falla({ status: 400, message: "Invalid login credentials" })).motivo, "credenciales");
    assert.equal((await falla({ status: 400, code: "email_not_confirmed", message: "Email not confirmed" })).motivo, "sin-confirmar");
  });
});

describe("authorize", () => {
  const autorizar = (email, password = "mala") => A.authOptions.providers[0].authorize({ email, password }, { headers: { "x-real-ip": "9.9.9.9" } });

  beforeEach(() => {
    globalThis.__usuario = () => null;
    globalThis.__acceso = { ok: false, motivo: "credenciales" };
  });

  test("Supabase caído: se dice, y esos intentos no bloquean a nadie", async () => {
    globalThis.__acceso = { ok: false, motivo: "caido" };
    for (let i = 0; i < 12; i += 1) await assert.rejects(autorizar("caida@x.es"), /^Error: SERVICIO_NO_DISPONIBLE$/);
  });

  test("base de datos caída: se dice, sin filtrar el error interno y sin contar intentos", async () => {
    globalThis.__usuario = () => {
      throw new Error("Can't reach database server at db:5432");
    };
    for (let i = 0; i < 12; i += 1) await assert.rejects(autorizar("bd@x.es"), /^Error: SERVICIO_NO_DISPONIBLE$/);
  });

  test("un 429 de Supabase se enseña como espera y sigue contando para el freno", async () => {
    globalThis.__acceso = { ok: false, motivo: "limite" };
    for (let i = 0; i < 5; i += 1) await assert.rejects(autorizar("prisa@x.es"), /^Error: ACCESO_BLOQUEADO:60$/);
    globalThis.__acceso = { ok: false, motivo: "credenciales" };
    await assert.rejects(autorizar("prisa@x.es"), /ACCESO_BLOQUEADO/);
  });

  test("contraseña mala sigue siendo null", async () => {
    assert.equal(await autorizar("normal@x.es"), null);
  });
});

test("el formulario ya no depende de signIn, que no admite tiempo máximo", () => {
  assert.doesNotMatch(readFileSync(join(RAIZ, "app/login/AccesoCuenta.tsx"), "utf8"), /next-auth\/react/);
});
