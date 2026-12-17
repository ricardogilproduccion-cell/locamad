// El alta de cuenta nunca puede fallar en silencio: pase lo que pase (validación, red, servidor, página a medio cargar),
// quien pulsa «Crear cuenta» ve un aviso junto al botón o la confirmación en pantalla.
//
// Cómo ejecutarlo:  npm test
import { afterEach, after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const ruta = (r) => r.replace(/\\/g, "/");
let temporal;
let L; // lógica
let F; // formulario
let R; // ruta /api/registro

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

async function empaquetar(nombre, codigo, extra = {}) {
  const entrada = join(temporal, `${nombre}.tsx`);
  const salida = join(temporal, `${nombre}.mjs`);
  writeFileSync(entrada, codigo);
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    external: ["react/jsx-runtime", "lucide-react", "next-auth", "next-auth/react", "@supabase/supabase-js"],
    ...extra,
  });
  return import(pathToFileURL(salida).href);
}

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-alta-"));
  const vacio = join(temporal, "server-only.mjs");
  writeFileSync(vacio, "");
  L = await empaquetar(
    "logica",
    `export * from "${ruta(join(RAIZ, "lib/alta-cuenta"))}";
export { registrarEnSupabase, confirmacionDesactivada } from "${ruta(join(RAIZ, "lib/supabase-auth"))}";`,
    { alias: { "server-only": vacio } },
  );
  // La ruta, con la base de datos y Supabase sustituidos por lo que diga cada test en globalThis.__alta.
  const prismaDoble = join(temporal, "prisma-doble.mjs");
  writeFileSync(prismaDoble, "export const prisma = { usuario: { findUnique: async () => globalThis.__alta.delEquipo } };");
  const supabaseDoble = join(temporal, "supabase-doble.mjs");
  writeFileSync(
    supabaseDoble,
    "export const registrarEnSupabase = async () => globalThis.__alta.signUp;\nexport const confirmacionDesactivada = async () => globalThis.__alta.sinConfirmacion;",
  );
  R = await empaquetar("ruta", `export { POST } from "${ruta(join(RAIZ, "app/api/registro/route"))}";`, {
    plugins: [
      {
        name: "dobles",
        setup(b) {
          b.onResolve({ filter: /^@\/lib\/prisma$/ }, () => ({ path: prismaDoble }));
          b.onResolve({ filter: /^@\/lib\/supabase-auth$/ }, () => ({ path: supabaseDoble }));
        },
      },
    ],
  });
  const doble = join(temporal, "react-de-prueba.mjs");
  writeFileSync(doble, REACT_DE_PRUEBA);
  F = await empaquetar(
    "formulario",
    `export { FormularioRegistro } from "${ruta(join(RAIZ, "app/login/AccesoCuenta"))}";
export { reiniciar, empezar } from "${ruta(doble)}";`,
    {
      plugins: [
        {
          name: "react-de-prueba",
          setup(b) {
            b.onResolve({ filter: /^react$/ }, () => ({ path: doble }));
            b.onResolve({ filter: /^react-real$/ }, () => ({ path: "react", external: true }));
          },
        },
      ],
    },
  );
});

after(() => rmSync(temporal, { recursive: true, force: true }));

const fetchOriginal = globalThis.fetch;
const errorOriginal = console.error;
let peticiones;
const responder = (cuerpo, estado = 200) => {
  globalThis.fetch = async (url, opciones) => {
    peticiones.push({ url, cuerpo: JSON.parse(opciones.body) });
    return new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status: estado });
  };
};

beforeEach(() => {
  peticiones = [];
  console.error = () => {};
  globalThis.__hidratado = true;
  globalThis.window = { location: { search: "" } };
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
  return F.FormularioRegistro({ destino: () => "/", idBase: "t", irAAcceso: () => {} });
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
const BUENOS = { email: "ana@productora.es", password: "Rodaje2026Madrid", confirmar: "Rodaje2026Madrid" };
function rellenar(valores) {
  const sufijos = { email: "t-r-correo", password: "t-r-clave", confirmar: "t-r-confirmar" };
  for (const [campo, valor] of Object.entries(valores)) {
    nodos(pintar()).find((n) => n.props.id === sufijos[campo]).props.onChange({ target: { value: valor } });
  }
}
const enviar = () => nodos(pintar()).find((n) => n.type === "form").props.onSubmit({ preventDefault() {} });
/** El aviso que está justo encima del botón de envío, o null. */
function avisoJuntoAlBoton() {
  const hijos = [nodos(pintar()).find((n) => n.type === "form").props.children].flat().filter(Boolean);
  const i = hijos.findIndex((n) => n.props?.type === "submit");
  const previo = hijos[i - 1];
  return previo?.props?.role === "alert" ? texto(previo) : null;
}
const confirmacion = () => {
  const arbol = pintar();
  return arbol.props.role === "status" ? texto(arbol) : null;
};

describe("el formulario siempre enseña algo al pulsar «Crear cuenta»", () => {
  test("correo mal escrito: aviso junto al botón, no solo junto al campo", async () => {
    rellenar({ ...BUENOS, email: "ana@gmail" });
    await enviar();
    assert.match(avisoJuntoAlBoton(), /correo electrónico válido/);
    assert.equal(peticiones.length, 0);
  });

  test("formulario vacío", async () => {
    await enviar();
    assert.match(avisoJuntoAlBoton(), /correo electrónico válido/);
  });

  test("contraseñas distintas", async () => {
    rellenar({ ...BUENOS, confirmar: "OtraDistinta2026" });
    await enviar();
    assert.match(avisoJuntoAlBoton(), /no coinciden/);
  });

  test("excepción de red", async () => {
    globalThis.fetch = async () => {
      throw new TypeError("Load failed");
    };
    rellenar(BUENOS);
    await enviar();
    assert.match(avisoJuntoAlBoton(), /conexión/);
  });

  test("error de signUp devuelto por el servidor", async () => {
    responder({ error: "El registro no está disponible ahora mismo. Inténtalo más tarde." }, 503);
    rellenar(BUENOS);
    await enviar();
    assert.match(avisoJuntoAlBoton(), /no está disponible/);
  });

  test("error de campo devuelto por el servidor: también junto al botón", async () => {
    responder({ error: "Revisa los datos.", campos: { password: "Mínimo 10 caracteres." } }, 400);
    rellenar(BUENOS);
    await enviar();
    assert.match(avisoJuntoAlBoton(), /Mínimo 10 caracteres/);
  });

  test("500 sin cuerpo", async () => {
    responder("", 500);
    rellenar(BUENOS);
    await enviar();
    assert.ok(avisoJuntoAlBoton());
  });

  test("200 que no es nuestro (portal cautivo): no se da la cuenta por creada", async () => {
    responder("<h1>Acepta las condiciones del wifi</h1>");
    rellenar(BUENOS);
    await enviar();
    assert.equal(confirmacion(), null);
    assert.match(avisoJuntoAlBoton(), /no hemos recibido confirmación/i);
  });

  test("tras un fallo el botón vuelve a estar activo", async () => {
    responder("", 500);
    rellenar(BUENOS);
    await enviar();
    assert.equal(nodos(pintar()).find((n) => n.props.type === "submit").props.disabled, false);
  });

  test("éxito sin sesión: confirmación del correo de verificación en pantalla", async () => {
    responder({ ok: true });
    rellenar(BUENOS);
    await enviar();
    assert.match(confirmacion(), /Te hemos enviado un correo de verificación/);
  });

  test("el correo se envía sin los espacios que deja el autocompletado del móvil", async () => {
    responder({ ok: true });
    rellenar({ ...BUENOS, email: "  ana@productora.es  " });
    await enviar();
    assert.equal(peticiones[0]?.cuerpo.email, "ana@productora.es");
  });
});

describe("con «Confirm email» desactivado en Supabase", () => {
  test("no se habla de ningún correo: la cuenta está lista y se ofrece iniciar sesión", async () => {
    responder({ ok: true, confirmacion: false, mensaje: L.MENSAJE_SIN_CONFIRMACION });
    rellenar(BUENOS);
    await enviar();
    const pantalla = confirmacion();
    assert.match(pantalla, /Cuenta lista/);
    assert.match(pantalla, /Ya puedes iniciar sesión/);
    assert.match(pantalla, /Iniciar sesión/);
    assert.doesNotMatch(pantalla, /enviado|verificación|Confirma|confirmado|spam/i);
  });

  test("sin mensaje en la respuesta, el de reserva tampoco promete un correo", async () => {
    responder({ ok: true, confirmacion: false });
    rellenar(BUENOS);
    await enviar();
    assert.doesNotMatch(confirmacion(), /enviado|verificación|spam/i);
  });

  test("antes de enviar, el formulario no da por hecho que vaya a salir un correo", () => {
    assert.match(texto(pintar()), /Si hay que confirmar el correo, te enviaremos un enlace/);
  });

  test("con la confirmación activada, todo sigue como estaba", async () => {
    responder({ ok: true, confirmacion: true, mensaje: L.MENSAJE_VERIFICACION });
    rellenar(BUENOS);
    await enviar();
    assert.match(confirmacion(), /Confirma tu correo/);
    assert.match(confirmacion(), /spam/);
  });
});

describe("respuesta de /api/registro", () => {
  let ip = 0;
  const alta = async (estado, extra = {}) => {
    globalThis.__alta = { delEquipo: null, signUp: { ok: true }, sinConfirmacion: false, ...estado };
    const respuesta = await R.POST(
      new Request("http://localhost/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.0.${++ip}` },
        body: JSON.stringify({ ...BUENOS, nombre: "", ...extra }),
      }),
    );
    return respuesta.json();
  };
  const PENDIENTE = () => ({ ok: true, confirmacion: true, mensaje: L.MENSAJE_VERIFICACION });
  const LISTA = () => ({ ok: true, confirmacion: false, mensaje: L.MENSAJE_SIN_CONFIRMACION });

  test("signUp sin sesión: correo de verificación", async () => {
    assert.deepEqual(await alta({ signUp: { ok: true } }), PENDIENTE());
  });

  test("signUp con sesión: cuenta lista", async () => {
    assert.deepEqual(await alta({ signUp: { ok: true, sesion: true } }), LISTA());
  });

  test("un correo del equipo recibe la misma respuesta que uno nuevo, en los dos modos", async () => {
    assert.deepEqual(await alta({ delEquipo: { id: "u1" }, sinConfirmacion: false }), await alta({ signUp: { ok: true } }));
    assert.deepEqual(await alta({ delEquipo: { id: "u1" }, sinConfirmacion: true }), await alta({ signUp: { ok: true, sesion: true } }));
  });

  test("el campo trampa tampoco promete un correo que no existe", async () => {
    assert.deepEqual(await alta({ sinConfirmacion: true }, { web: "bot" }), LISTA());
  });
});

describe("ajuste «Confirm email» del proyecto", () => {
  const antes = {};
  beforeEach(() => {
    for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) antes[k] = process.env[k];
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://prueba.supabase.example/";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-publica";
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(antes)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const con = (cuerpo, estado = 200) => L.confirmacionDesactivada(async () => new Response(JSON.stringify(cuerpo), { status: estado }));

  test("se lee mailer_autoconfirm de los ajustes públicos", async () => {
    let pedido;
    const resultado = await L.confirmacionDesactivada(async (url, opciones) => ((pedido = { url, apikey: opciones.headers.apikey }), Response.json({ mailer_autoconfirm: true })));
    assert.equal(resultado, true);
    assert.deepEqual(pedido, { url: "https://prueba.supabase.example/auth/v1/settings", apikey: "clave-publica" });
    assert.equal(await con({ mailer_autoconfirm: false }), false);
  });

  test("si no se puede saber, se supone activada", async () => {
    assert.equal(await con({}), false);
    assert.equal(await con(null), false);
    assert.equal(await con({ mailer_autoconfirm: true }, 500), false);
    assert.equal(
      await L.confirmacionDesactivada(async () => {
        throw new TypeError("fetch failed");
      }),
      false,
    );
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    assert.equal(await con({ mailer_autoconfirm: true }), false);
  });
});

describe("página a medio cargar", () => {
  test("hasta que React está listo el botón no envía: un envío nativo recargaría la página sin decir nada", () => {
    globalThis.__hidratado = false;
    const boton = nodos(pintar()).find((n) => n.props.type === "submit");
    assert.equal(boton.props.disabled, true);
    assert.match(texto(boton), /Cargando/);
  });

  test("si no termina de cargar, sale un aviso sin depender de JavaScript", () => {
    globalThis.__hidratado = false;
    assert.match(texto(pintar()), /recarga la página/);
    assert.match(fuente("app/globals.css"), /\.aviso-sin-cargar\s*\{[^}]*animation:/);
  });

  test("ya cargada, el botón está activo y ese aviso desaparece", () => {
    const arbol = pintar();
    assert.equal(nodos(arbol).find((n) => n.props.type === "submit").props.disabled, false);
    assert.doesNotMatch(texto(arbol), /recarga la página/);
  });

  test("la validación es la propia: noValidate y sin pattern que bloquee el onSubmit", () => {
    const todos = nodos(pintar());
    assert.equal(todos.find((n) => n.type === "form").props.noValidate, true);
    assert.equal(todos.some((n) => n.props.pattern !== undefined), false);
  });
});

describe("petición de alta", () => {
  const datos = { ...BUENOS, nombre: "", web: "", destino: "/" };

  test("si el servidor no contesta, se corta y se avisa", async () => {
    globalThis.fetch = (_url, { signal }) => new Promise((_ok, no) => signal.addEventListener("abort", () => no(signal.reason)));
    const resultado = await L.solicitarAlta(datos, 30);
    assert.equal(resultado.ok, false);
    assert.match(resultado.error, /tardando demasiado/);
  });

  test("si llegan las cabeceras pero el cuerpo se queda colgado, también se corta", async () => {
    globalThis.fetch = async (_url, { signal }) => ({ ok: true, json: () => new Promise((_ok, no) => signal.addEventListener("abort", () => no(signal.reason))) });
    const resultado = await L.solicitarAlta(datos, 30);
    assert.match(resultado.error, /tardando demasiado/);
  });

  test("nunca lanza y nunca devuelve un error vacío", async () => {
    for (const [cuerpo, estado] of [["", 500], ["null", 400], ['{"error":""}', 400], ['{"error":"   "}', 429], ["<html>", 504], ["[]", 200], ['{"ok":false}', 200]]) {
      responder(cuerpo, estado);
      const resultado = await L.solicitarAlta(datos);
      assert.equal(resultado.ok, false, `${estado} ${cuerpo}`);
      assert.ok(resultado.error.trim().length > 10, `${estado} ${cuerpo}`);
    }
  });
});

describe("signUp en el servidor", () => {
  const datos = { email: "a@b.es", password: "Rodaje2026Madrid", nombre: "Ana", redirigirA: "https://app.example/login" };
  const con = (signUp) => L.registrarEnSupabase(datos, { auth: { signUp } });

  test("éxito pendiente de confirmar (sin session)", async () => {
    assert.deepEqual(await con(async () => ({ data: { user: { identities: [{}] }, session: null }, error: null })), { ok: true });
  });

  test("correo que ya existía (identities vacío): misma respuesta, sin revelarlo", async () => {
    assert.deepEqual(await con(async () => ({ data: { user: { identities: [] }, session: null }, error: null })), { ok: true });
  });

  test("éxito con sesión («Confirm email» desactivado)", async () => {
    assert.deepEqual(await con(async () => ({ data: { user: {}, session: { access_token: "x" } }, error: null })), { ok: true, sesion: true });
  });

  test("excepción de red", async () => {
    const resultado = await con(async () => {
      throw new TypeError("fetch failed");
    });
    assert.deepEqual(resultado, { ok: false, motivo: "no-disponible" });
  });

  test("Supabase inalcanzable, caído o sin poder enviar correos: no se le echa la culpa a los datos", async () => {
    for (const error of [
      { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" },
      { status: 500, code: "unexpected_failure", message: "Error sending confirmation email" },
      { status: 400, code: "email_address_not_authorized", message: "Email address not authorized" },
    ]) {
      assert.deepEqual(await con(async () => ({ data: {}, error })), { ok: false, motivo: "no-disponible" }, error.message);
    }
  });

  test("límite y rechazo siguen distinguiéndose", async () => {
    assert.equal((await con(async () => ({ data: {}, error: { status: 429, message: "email rate limit exceeded" } }))).motivo, "limite");
    assert.equal((await con(async () => ({ data: {}, error: { status: 422, code: "weak_password", message: "Password is too weak" } }))).motivo, "rechazado");
  });

  test("queda rastro en los logs, sin el correo ni la contraseña", async () => {
    const lineas = [];
    console.error = (...partes) => lineas.push(partes.join(" "));
    await con(async () => ({ data: {}, error: { status: 400, code: "email_address_not_authorized", message: "Email address a@b.es not authorized" } }));
    assert.match(lineas.join("\n"), /email_address_not_authorized/);
    assert.doesNotMatch(lineas.join("\n"), /a@b\.es|Rodaje2026Madrid/);
  });
});
