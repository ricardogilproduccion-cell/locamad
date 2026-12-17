// Mostrar / ocultar contraseña: el ojo de todos los campos de contraseña de la app.
//
// Cómo ejecutarlo:  npm test
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
let temporal;
let campo;

// No hay DOM en la suite: el componente se compila con tres hooks de React sustituidos por unos mínimos, se llama como
// función y se pulsa su botón de verdad (el onClick que recibiría el navegador).
const REACT_DE_PRUEBA = `
export * from "react-real";
let estados = [], cursor = 0;
export function reiniciar() { estados = []; }
export function empezar() { cursor = 0; }
export function useState(inicial) {
  const i = cursor++;
  if (!(i in estados)) estados[i] = inicial;
  return [estados[i], (v) => { estados[i] = typeof v === "function" ? v(estados[i]) : v; }];
}
export const useId = () => "campo";
export const useSyncExternalStore = () => globalThis.__idiomaDePrueba;
`;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-contrasena-"));
  const doble = join(temporal, "react-de-prueba.mjs");
  writeFileSync(doble, REACT_DE_PRUEBA);
  const entrada = join(temporal, "entrada.tsx");
  const ruta = (r) => r.replace(/\\/g, "/");
  writeFileSync(
    entrada,
    `export { default as CampoContrasena } from "${ruta(join(RAIZ, "app/components/CampoContrasena"))}";
export { reiniciar, empezar } from "${ruta(doble)}";`,
  );
  const salida = join(temporal, "campo.mjs");
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    external: ["react/jsx-runtime", "lucide-react"],
    plugins: [
      {
        name: "react-de-prueba",
        setup(b) {
          b.onResolve({ filter: /^react$/ }, () => ({ path: doble }));
          b.onResolve({ filter: /^react-real$/ }, () => ({ path: "react", external: true }));
        },
      },
    ],
  });
  campo = await import(pathToFileURL(salida).href);
});

after(() => rmSync(temporal, { recursive: true, force: true }));

function pintar(props = {}) {
  campo.empezar();
  const raiz = campo.CampoContrasena(props);
  const hijos = [raiz.props.children].flat();
  const input = hijos.find((h) => h.type === "input");
  const boton = hijos.find((h) => h.type === "button");
  return { input: input.props, boton: boton.props, icono: boton.props.children.type.displayName };
}

beforeEach(() => {
  campo.reiniciar();
  globalThis.__idiomaDePrueba = "es";
});

describe("cambio de visibilidad", () => {
  test("empieza oculta, con el ojo abierto", () => {
    const { input, icono } = pintar();
    assert.equal(input.type, "password");
    assert.equal(icono, "Eye");
  });

  test("al pulsar se ve y el ojo se tacha; al volver a pulsar se oculta", () => {
    pintar().boton.onClick();
    let vista = pintar();
    assert.equal(vista.input.type, "text");
    assert.equal(vista.icono, "EyeOff");
    vista.boton.onClick();
    vista = pintar();
    assert.equal(vista.input.type, "password");
    assert.equal(vista.icono, "Eye");
  });

  test("alternar no toca el valor ni el resto de atributos del campo", () => {
    const onChange = () => {};
    const props = { value: "secreto1", onChange, autoComplete: "current-password", required: true, id: "clave", name: "clave" };
    const antes = pintar(props);
    antes.boton.onClick();
    const despues = pintar(props);
    for (const clave of Object.keys(props)) assert.equal(despues.input[clave], props[clave], clave);
  });

  test("visible, el texto no pasa por el corrector ni se autocapitaliza", () => {
    pintar().boton.onClick();
    const { input } = pintar();
    assert.equal(input.spellCheck, false);
    assert.equal(input.autoCapitalize, "none");
    assert.equal(input.autoCorrect, "off");
  });
});

describe("accesibilidad e idioma", () => {
  test("no envía el formulario", () => {
    assert.equal(pintar().boton.type, "button");
  });

  test("aria-label, title y aria-pressed en español", () => {
    let { boton } = pintar();
    assert.deepEqual([boton["aria-label"], boton.title, boton["aria-pressed"]], ["Mostrar contraseña", "Mostrar contraseña", false]);
    boton.onClick();
    ({ boton } = pintar());
    assert.deepEqual([boton["aria-label"], boton.title, boton["aria-pressed"]], ["Ocultar contraseña", "Ocultar contraseña", true]);
  });

  test("aria-label, title y aria-pressed en inglés", () => {
    globalThis.__idiomaDePrueba = "en";
    let { boton } = pintar();
    assert.deepEqual([boton["aria-label"], boton.title, boton["aria-pressed"]], ["Show password", "Show password", false]);
    boton.onClick();
    ({ boton } = pintar());
    assert.deepEqual([boton["aria-label"], boton.title, boton["aria-pressed"]], ["Hide password", "Hide password", true]);
  });

  test("la clave de la API no se anuncia como contraseña", () => {
    const props = { etiquetaMostrar: "Mostrar clave API", etiquetaOcultar: "Ocultar clave API" };
    assert.equal(pintar(props).boton["aria-label"], "Mostrar clave API");
    globalThis.__idiomaDePrueba = "en";
    assert.equal(pintar(props).boton["aria-label"], "Show API key");
    pintar(props).boton.onClick();
    assert.equal(pintar(props).boton["aria-label"], "Hide API key");
  });

  test("el botón apunta a su campo y el icono es decorativo", () => {
    const { input, boton } = pintar({ id: "clave" });
    assert.equal(boton["aria-controls"], "clave");
    assert.equal(input.id, "clave");
    assert.equal(boton.children.props["aria-hidden"], "true");
  });
});

describe("ergonomía", () => {
  test("área táctil de 44 px y hueco a la derecha para que el texto no quede debajo", () => {
    const { input, boton } = pintar({ className: "h-11 px-3" });
    assert.match(boton.className, /\bsize-11\b/);
    assert.match(input.className, /\bpr-12\b/);
    assert.match(input.className, /\bh-11 px-3\b/);
  });

  test("sin el ojo propio de Edge, que saldría duplicado", () => {
    assert.match(pintar().input.className, /\[&::-ms-reveal\]:hidden/);
  });
});

describe("toda la app", () => {
  const ficheros = (carpeta) =>
    readdirSync(join(RAIZ, carpeta), { recursive: true })
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => relative(RAIZ, join(RAIZ, carpeta, f)).replace(/\\/g, "/"));

  test("ningún campo de contraseña se pinta fuera de CampoContrasena", () => {
    const sueltos = ficheros("app").filter((f) => f !== "app/components/CampoContrasena.tsx" && /type=(\{\s*)?["']password["']/.test(fuente(f)));
    assert.deepEqual(sueltos, []);
  });

  test("inicio de sesión, registro (los dos campos) y clave del Asistente IA lo usan", () => {
    assert.equal(fuente("app/login/AccesoCuenta.tsx").match(/<CampoContrasena\b/g)?.length, 3);
    assert.equal(fuente("app/components/AsistenteIAConfig.tsx").match(/<CampoContrasena\b/g)?.length, 1);
  });

  test("el botón queda fuera de los <label>, para no colarse en el nombre del campo", () => {
    for (const f of ["app/login/AccesoCuenta.tsx", "app/components/AsistenteIAConfig.tsx"]) {
      for (const etiqueta of fuente(f).match(/<label\b[\s\S]*?<\/label>/g) ?? []) assert.doesNotMatch(etiqueta, /<CampoContrasena\b/, f);
    }
  });
});
