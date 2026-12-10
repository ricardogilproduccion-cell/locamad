// Mejora 18 (Mejora 17 del plan): Cinematic Studio UI. Lógica pura (LED de estado, arco solar, Mesa de Luz de contactos) y comprobaciones
// de privacidad y de alcance: todo es diseño y experiencia de cliente, así que no toca el esquema de Supabase ni las políticas RLS, y
// lo interno (estado, Cover Set, fases, costes, notas técnicas) no llega a la vista de cliente.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora18-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as led from "${ruta("lib/led-estado")}";`,
      `export * as arco from "${ruta("lib/arco-solar")}";`,
      `export * as mesa from "${ruta("lib/mesa-contacto")}";`,
      `export * as enc from "${ruta("lib/encuadre")}";`,
    ].join("\n"),
  );
  const salida = join(temporal, "lib.mjs");
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    tsconfig: join(RAIZ, "tsconfig.json"),
    jsx: "automatic",
    alias: { "server-only": vacio },
    external: ["@supabase/supabase-js", "react", "react/jsx-runtime"],
  });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = join(RAIZ, dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(join(dir, nombre)));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta).replace(/\\/g, "/"));
  }
  return salida;
}
const importadoresDe = (patron, excepto) => [...ficherosDe("app"), ...ficherosDe("lib")].filter((f) => patron.test(fuente(f)) && f !== excepto).sort();

// ---------------------------------------------------------------- LED de estado
const base = { estado: "PROPUESTA", esZbedepCentro: false, esZbe: false, cover: null, interno: true };

describe("LED de estado de las tarjetas", () => {
  test("verde confirmada, ámbar en gestión o valoración, gris descartada", () => {
    assert.deepEqual(L.led.ledDeEstado("APROBADA"), { id: "estado", tono: "verde", etiqueta: "Confirmada", pulso: false });
    assert.equal(L.led.ledDeEstado("CONTRATADA").tono, "verde");
    assert.equal(L.led.ledDeEstado("PENDIENTE").etiqueta, "En gestión");
    assert.equal(L.led.ledDeEstado("PENDIENTE").tono, "ambar");
    assert.equal(L.led.ledDeEstado("PROPUESTA").etiqueta, "En valoración");
    assert.equal(L.led.ledDeEstado("PROPUESTA").pulso, true);
    assert.equal(L.led.ledDeEstado("DESCARTADA").tono, "gris");
    assert.equal(L.led.ledDeEstado("RARO"), null);
  });

  test("azul para Cover Set / Plan B y rojo para ZBEDEP o zona restringida", () => {
    const leds = L.led.ledsDeLocalizacion({ ...base, estado: "APROBADA", esZbedepCentro: true, cover: { apta: false, planB: true, esPlanBDe: false } });
    assert.deepEqual(leds.map((l) => [l.id, l.tono, l.etiqueta]), [
      ["estado", "verde", "Confirmada"],
      ["cover", "azul", "Tiene Plan B"],
      ["zona", "rojo", "ZBEDEP"],
    ]);
    assert.equal(L.led.ledsDeLocalizacion({ ...base, esZbe: true }).at(-1).etiqueta, "Zona restringida (ZBE)");
    assert.equal(L.led.ledsDeLocalizacion({ ...base, cover: { apta: true, planB: false, esPlanBDe: false } })[1].etiqueta, "Apta como Cover Set");
    assert.equal(L.led.ledsDeLocalizacion({ ...base, cover: { apta: false, planB: false, esPlanBDe: true } })[1].etiqueta, "Es Plan B de otra");
  });

  test("sin permisos internos solo sale la zona restringida (pública)", () => {
    const publico = L.led.ledsDeLocalizacion({ ...base, estado: "APROBADA", interno: false, esZbedepCentro: true, cover: { apta: true, planB: true, esPlanBDe: true } });
    assert.deepEqual(publico.map((l) => l.id), ["zona"]);
    assert.deepEqual(L.led.ledsDeLocalizacion({ ...base, estado: "APROBADA", interno: false }), []);
  });
});

// ---------------------------------------------------------------- Arco solar
describe("Arco solar del mapa táctico", () => {
  const MADRID = [40.4168, -3.7038];

  test("el arco de un día de junio en Madrid sube alto y cuadra con el amanecer y el ocaso", () => {
    const a = L.arco.arcoSolar(MADRID[0], MADRID[1], "2026-06-21");
    assert.ok(a.puntos.length > 30, `puntos ${a.puntos.length}`);
    assert.ok(a.cenit.elevacion > 65 && a.cenit.elevacion < 80, `cénit ${a.cenit.elevacion}`);
    assert.ok(a.puntos.every((p) => p.elevacion >= 0));
    assert.match(a.amanecer, /^\d{2}:\d{2}$/);
    assert.match(a.ocaso, /^\d{2}:\d{2}$/);
  });

  test("en diciembre el sol queda más bajo y el día es más corto", () => {
    const junio = L.arco.arcoSolar(MADRID[0], MADRID[1], "2026-06-21");
    const diciembre = L.arco.arcoSolar(MADRID[0], MADRID[1], "2026-12-21");
    assert.ok(diciembre.cenit.elevacion < junio.cenit.elevacion - 20);
    assert.ok(diciembre.puntos.length < junio.puntos.length);
  });

  test("coordenadas inválidas o paso absurdo devuelven un arco vacío sin romper", () => {
    assert.equal(L.arco.arcoSolar(Number.NaN, 0, "2026-06-21").puntos.length, 0);
    assert.equal(L.arco.arcoSolar(40, -3, "2026-06-21", 0).puntos.length, 0);
  });

  test("la proyección queda dentro del lienzo y el trazado es un camino SVG", () => {
    const a = L.arco.arcoSolar(MADRID[0], MADRID[1], "2026-06-21");
    for (const p of a.puntos) {
      const { x, y } = L.arco.proyectarPunto(p, 320, 150);
      assert.ok(x >= 8 && x <= 312, `x ${x}`);
      assert.ok(y >= 8 && y <= 142, `y ${y}`);
    }
    const d = L.arco.trazadoArco(a.puntos, 320, 150);
    assert.match(d, /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+)+$/);
    assert.equal(L.arco.trazadoArco([], 320, 150), "");
  });

  test("el marcador «ahora» solo existe si el sol está sobre el horizonte", () => {
    const a = L.arco.arcoSolar(MADRID[0], MADRID[1], "2026-06-21");
    assert.ok(L.arco.puntoMasCercano(a.puntos, 13));
    assert.equal(L.arco.puntoMasCercano(a.puntos, 2), null);
  });
});

// ---------------------------------------------------------------- Mesa de Luz: contactos
describe("Mesa de Luz 35 mm", () => {
  test("las notas técnicas se validan, no se repiten y respetan el máximo", () => {
    assert.deepEqual(L.mesa.leerNotasMesa(undefined), []);
    assert.deepEqual(L.mesa.leerNotasMesa(["Luz dura", "Luz dura", "inventada", 4]), ["Luz dura"]);
    assert.equal(L.mesa.leerNotasMesa(L.mesa.NOTAS_MESA).length, L.mesa.MAX_NOTAS_MESA);
  });

  test("alternar añade, quita y no pasa del máximo", () => {
    const una = L.mesa.alternarNotaMesa([], "Luz blanda");
    assert.deepEqual(una, ["Luz blanda"]);
    assert.deepEqual(L.mesa.alternarNotaMesa(una, "Luz blanda"), []);
    const llena = L.mesa.NOTAS_MESA.slice(0, L.mesa.MAX_NOTAS_MESA);
    assert.deepEqual(L.mesa.alternarNotaMesa(llena, L.mesa.NOTAS_MESA.at(-1)), llena);
  });

  test("los fotogramas se numeran como un negativo (01A, 02A…) y se limitan", () => {
    assert.equal(L.mesa.numeroFotograma(0), "01A");
    assert.equal(L.mesa.numeroFotograma(11), "12A");
    const f = L.mesa.fotogramas(Array.from({ length: 12 }, (_, i) => `f${i}`));
    assert.equal(f.length, 8);
    assert.deepEqual(f[2], { foto: "f2", numero: "03A", indice: 2 });
  });

  test("arrastrar candidatas: añade, reordena, manda al final y quita", () => {
    assert.deepEqual(L.mesa.moverCandidato(["a", "b"], "c", null), ["a", "b", "c"]);
    assert.deepEqual(L.mesa.moverCandidato(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
    assert.deepEqual(L.mesa.moverCandidato(["a", "b", "c"], "a", null), ["b", "c", "a"]);
    assert.deepEqual(L.mesa.moverCandidato(["a", "b"], "b", null), ["a", "b"], "sin cambios devuelve la misma lista");
    assert.deepEqual(L.mesa.moverCandidato(["a", "b"], "z", "no-esta"), ["a", "b", "z"]);
    assert.deepEqual(L.mesa.quitarCandidato(["a", "b", "c"], "b"), ["a", "c"]);
  });

  test("el formato del visor existe en el catálogo de encuadres", () => {
    assert.deepEqual(L.enc.ENCUADRES.map((e) => e.id), ["16:9", "2.39", "1.85", "4:3"]);
  });
});

// ---------------------------------------------------------------- Privacidad y alcance
describe("Privacidad, esquema y RLS", () => {
  test("lo nuevo no entra en las listas blancas de salida ni en las superficies de cliente", () => {
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /notasMesa|led-estado|arco-solar|mesa-contacto/);
    const nuevos = /InspectorCinematico|MesaDeLuzContacto|CintaTecnica|led-estado|mesa-contacto|notasMesa/;
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/DossierPresentacion.tsx", "app/components/PresentacionCliente.tsx", "app/components/Lookbook.tsx", "app/components/MapaLocalizacionesCliente.tsx"]) {
      assert.doesNotMatch(fuente(f), nuevos, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), nuevos, f);
  });

  test("el Explorador solo pasa lo interno al inspector, a los LED y a la mesa con permisos de gestión", () => {
    const x = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(x, /interno: !ocultarInterno,/, "los LED de estado y Cover Set son internos");
    assert.match(x, /interno: ocultarInterno\s*\? null/, "el inspector no recibe nada interno con vista cliente");
    assert.match(x, /notas: ocultarInterno \? \[\] : leerNotasMesa/, "las notas de la mesa no salen en vista cliente");
    assert.match(x, /puedeGestionar && !ocultarInterno\s*\? \(id, nota\)/, "solo el equipo interno edita las notas");
    assert.match(x, /const cover = ocultarInterno \? null : contextoCover/);
    assert.match(x, /const radar = ocultarInterno \? "" : resumenRadar/);
  });

  test("las fases y la comparación interna del inspector dependen de recibir datos internos", () => {
    const i = fuente("app/components/InspectorCinematico.tsx");
    assert.match(i, /conFases=\{Boolean\(interno\)\}/);
    assert.match(i, /\{interno && \(/);
    assert.doesNotMatch(i, /fetch\(|supabase|localStorage/i, "el inspector es solo presentación");
  });

  test("quién importa cada componente nuevo", () => {
    assert.deepEqual(importadoresDe(/from "[^"]*[/]InspectorCinematico"/, ""), ["app/components/ExploradorLocalizaciones.tsx"]);
    assert.deepEqual(importadoresDe(/(?:from |import\()"[^"]*[/]MesaDeLuzContacto"/, ""), ["app/components/ExploradorLocalizaciones.tsx"]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]CintaTecnica"/, ""), [
      "app/components/ExploradorLocalizaciones.tsx",
      "app/components/InspectorCinematico.tsx",
      "app/components/MesaDeLuzContacto.tsx",
    ]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]arco-solar"/, "lib/arco-solar.ts"), ["app/components/InspectorCinematico.tsx"]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]led-estado"/, "lib/led-estado.ts"), ["app/components/CintaTecnica.tsx", "app/components/ExploradorLocalizaciones.tsx", "app/components/InspectorCinematico.tsx"]);
  });

  test("no se toca el esquema de Supabase ni las políticas RLS", () => {
    for (const f of readdirSync(join(RAIZ, "supabase")).filter((n) => n.endsWith(".sql"))) {
      assert.doesNotMatch(fuente(`supabase/${f}`), /notasMesa|cinematic|led-estado|arco-solar|mesa-contacto/, f);
    }
    for (const f of ["lib/led-estado.ts", "lib/arco-solar.ts", "lib/mesa-contacto.ts", "app/components/InspectorCinematico.tsx", "app/components/MesaDeLuzContacto.tsx", "app/components/CintaTecnica.tsx"]) {
      assert.doesNotMatch(fuente(f), /create table|alter table|create policy|ENABLE ROW LEVEL/i, f);
    }
    assert.match(fuente("lib/gestion-localizacion.ts"), /notasMesa\?: string\[\];/, "las notas viven en el JSONB de la gestión");
  });
});

// ---------------------------------------------------------------- Sistema de diseño
describe("Design System 2.0", () => {
  const css = fuente("app/cinematic.css");

  test("la hoja de estilos está cargada y usa la paleta editorial", () => {
    assert.match(fuente("app/layout.tsx"), /import "\.\/cinematic\.css";/);
    for (const color of ["#F5F3EE", "#1B3B2B", "#C5A45D", "#0C0E0D"]) assert.match(css, new RegExp(color, "i"), color);
    assert.match(fuente("app/globals.css"), /--background: #F5F3EE;/);
    assert.match(fuente("app/globals.css"), /--background: #0C0E0D;/);
  });

  test("cristal, visor animado, LED y respeto por prefers-reduced-motion", () => {
    assert.match(css, /backdrop-filter: blur/);
    assert.match(css, /@property --razon/);
    assert.match(css, /\.cine-led\[data-tono="rojo"\]|\.cine-led\[data-tono=rojo\]/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(css, /@media print/);
  });

  test("la portada sin foto es un plano técnico animado con retícula y coordenadas", () => {
    const p = fuente("app/components/PortadaArquitectonica.tsx");
    assert.match(p, /plano-camara/);
    assert.match(p, /plano-barrido/);
    assert.match(p, /latitud\?: number \| null/);
  });

  test("las tarjetas llevan visor, retícula, cinta técnica y entrada escalonada", () => {
    const x = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(x, /cine-entrada/);
    assert.match(x, /<VisorEncuadre encuadre=\{ajustesMesa\.encuadre\}/);
    assert.match(x, /<CintaTecnica/);
    assert.match(x, /onClick=\{\(\) => abrirInspector\(localizacion\.id\)\}/);
  });

  test("el inspector es un cajón en escritorio y una hoja táctil en móvil", () => {
    assert.match(css, /\.cine-inspector \{[\s\S]*backdrop-filter/);
    assert.match(css, /@media \(max-width: 767px\)[\s\S]*\.cine-inspector-asa/);
    const i = fuente("app/components/InspectorCinematico.tsx");
    assert.match(i, /onPointerDown=\{alBajarAsa\}/);
    assert.match(i, /Escape/);
  });
});
