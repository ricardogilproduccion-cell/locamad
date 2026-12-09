// Mejora 19 (Mejora 18 del plan): pulido del blueprint y del margen inferior, historial de actividad ampliado (Cover Set, secuencias, época,
// cierre y fianza, prioridad) y filtros rápidos de prioridad / Cover Set / época / avisos. Lógica pura más comprobaciones de privacidad:
// todo es interno y nunca llega a invitados, a la vista de cliente ni al Dossier de cliente, y no se toca el esquema ni la RLS.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora19-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as h from "${ruta("lib/historial-ficha")}";`,
      `export * as p from "${ruta("lib/prioridad-candidato")}";`,
      `export * as f from "${ruta("lib/filtros-rapidos")}";`,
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
const ctx = (n = 0, autor = "Ana Producción") => ({ ahora: new Date(Date.UTC(2026, 11, 3, 10, n, 0)), autor });
/** Aplica un cambio como lo hace el Explorador: la gestión resultante lleva el historial actualizado. */
const aplicar = (gestion, cambios, n = 0) => ({ ...gestion, ...L.h.cambiosConHistorial(gestion, cambios, ctx(n)) });
const textos = (gestion) => (gestion.historial ?? []).map((e) => e.texto);

// ---------------------------------------------------------------- Prioridad
describe("Prioridad de los candidatos", () => {
  test("solo existen Alta, Media y Respaldo; lo demás se descarta", () => {
    assert.deepEqual(L.p.PRIORIDADES.map((x) => x.id), ["alta", "media", "respaldo"]);
    assert.equal(L.p.leerPrioridad("alta"), "alta");
    assert.equal(L.p.leerPrioridad("urgente"), "");
    assert.equal(L.p.leerPrioridad(7), "");
    assert.equal(L.p.leerPrioridad(undefined), "");
  });

  test("elegir la misma prioridad otra vez la quita y el orden va de Alta a Respaldo", () => {
    assert.equal(L.p.alternarPrioridad("", "alta"), "alta");
    assert.equal(L.p.alternarPrioridad("alta", "alta"), "");
    assert.equal(L.p.alternarPrioridad("alta", "media"), "media");
    assert.ok(L.p.ordenPrioridad("alta") < L.p.ordenPrioridad("media"));
    assert.ok(L.p.ordenPrioridad("media") < L.p.ordenPrioridad("respaldo"));
    assert.ok(L.p.ordenPrioridad("respaldo") < L.p.ordenPrioridad(""));
    assert.equal(L.p.etiquetaPrioridad(""), "Sin prioridad");
  });
});

// ---------------------------------------------------------------- Historial ampliado
describe("Historial de actividad ampliado", () => {
  test("anota el Cover Set: apta y Plan B (vinculado, cambiado, quitado)", () => {
    let g = aplicar({}, { coverSet: { apta: true, planB: null } }, 0);
    assert.deepEqual(textos(g), ["Cover Set: marcada como apta"]);
    g = aplicar(g, { coverSet: { apta: true, planB: { id: "nave", nota: "" } } }, 30);
    assert.equal(textos(g).at(-1), "Plan B vinculado");
    g = aplicar(g, { coverSet: { apta: true, planB: { id: "otra", nota: "" } } }, 60);
    assert.equal(textos(g).at(-1), "Plan B cambiado");
    g = aplicar(g, { coverSet: { apta: false, planB: null } }, 90);
    assert.ok(textos(g).includes("Plan B quitado"));
    assert.ok(textos(g).includes("Cover Set: ya no figura como apta"));
    assert.ok(g.historial.every((e) => e.tipo === "cover"));
  });

  test("anota las secuencias por número, sin copiar su contenido", () => {
    const s = (id, ambientacion = "") => ({ id, numero: id, efecto: "dia", ambientacion, minutos: null });
    let g = aplicar({}, { secuencias: [s("12")] });
    assert.deepEqual(textos(g), ["Secuencias: 0 → 1"]);
    g = aplicar(g, { secuencias: [s("12"), s("45")] }, 5);
    assert.equal(textos(g).at(-1), "Secuencias: 0 → 2", "los cambios seguidos del mismo campo se funden");
    g = aplicar(g, { secuencias: [s("12", "Cocina años 70 con tapetes de ganchillo SECRETO"), s("45")] }, 40);
    assert.ok(!JSON.stringify(g.historial).includes("SECRETO"), "la ambientación no se copia al historial");
  });

  test("anota el radar de época: cambio de nivel y elementos por corregir", () => {
    const radar = (nivel, corregir = []) => ({ nivel, referencia: "", aFavor: [], corregir });
    let g = aplicar({}, { anacronismos: radar("anacronismos") });
    assert.equal(textos(g)[0], "Época: Sin evaluar → Anacronismos marcados");
    assert.equal(g.historial[0].tipo, "epoca");
    const elemento = { id: "e1", texto: "Antena parabólica", categoria: "otro" };
    g = aplicar(g, { anacronismos: radar("anacronismos", [elemento]) }, 30);
    assert.equal(textos(g).at(-1), "Radar de época: 1 por corregir");
  });

  test("anota la fianza y el acta de cierre sin copiar las incidencias", () => {
    let g = aplicar({}, { cierre: { checklist: [], incidencias: "", fianza: "depositada" } });
    assert.equal(textos(g)[0], "Estado de la fianza: Sin fianza → Depositada");
    g = aplicar(g, { cierre: { checklist: ["limpieza", "llaves"], incidencias: "", fianza: "depositada" } }, 30);
    assert.equal(textos(g).at(-1), "Acta de cierre: 2/4 puntos");
    g = aplicar(g, { cierre: { checklist: ["limpieza", "llaves"], incidencias: "Rotura del cristal TELEFONO-9999", fianza: "depositada" } }, 60);
    assert.equal(textos(g).at(-1), "Incidencias de cierre actualizadas");
    assert.ok(!JSON.stringify(g.historial).includes("TELEFONO-9999"));
    assert.ok(g.historial.every((e) => e.tipo === "cierre"));
  });

  test("anota la prioridad y no cuenta nada si vuelve al valor de partida", () => {
    let g = aplicar({}, { prioridad: "media" });
    assert.equal(textos(g)[0], "Prioridad: Sin prioridad → Media");
    g = aplicar(g, { prioridad: "alta" }, 5);
    assert.equal(textos(g).at(-1), "Prioridad: Sin prioridad → Alta");
    g = aplicar(g, { prioridad: "" }, 8);
    assert.equal((g.historial ?? []).length, 0, "sin cambio neto no hay entrada");
  });

  test("lo que no es relevante no deja rastro y las entradas llevan marca de tiempo y autor", () => {
    const g = aplicar({}, { notaArte: "algo", notasMesa: ["Luz dura"] });
    assert.equal(g.historial, undefined);
    const h = aplicar({}, { prioridad: "alta" });
    assert.match(h.historial[0].t, /^2026-12-03T10:00:00/);
    assert.equal(h.historial[0].autor, "Ana Producción");
  });

  test("leerHistorial acepta los tipos nuevos y sigue descartando los desconocidos", () => {
    const t = "2026-12-03T10:00:00.000Z";
    const leido = L.h.leerHistorial(["cover", "secuencias", "epoca", "cierre", "prioridad", "inventado"].map((tipo) => ({ t, tipo, texto: `x ${tipo}` })));
    assert.deepEqual(leido.map((e) => e.tipo), ["cover", "secuencias", "epoca", "cierre", "prioridad"]);
  });
});

// ---------------------------------------------------------------- Filtros rápidos
describe("Filtros rápidos operativos", () => {
  const ficha = (gestion = {}, esZbedepCentro = false) => ({ gestion, esZbedepCentro });
  const sinFiltros = [];

  test("Cover Set: solo las fichas marcadas como aptas", () => {
    assert.equal(L.f.cumpleRapidos(ficha({ coverSet: { apta: true, planB: null } }), ["cover"], sinFiltros, true), true);
    assert.equal(L.f.cumpleRapidos(ficha({ coverSet: { apta: false, planB: null } }), ["cover"], sinFiltros, true), false);
    assert.equal(L.f.cumpleRapidos(ficha({}), ["cover"], sinFiltros, true), false);
  });

  test("época: anacronismos marcados, elementos por corregir o época difícil", () => {
    const elemento = { id: "e1", texto: "Cableado visto", categoria: "instalaciones" };
    assert.equal(L.f.tieneAlertaEpoca({ anacronismos: { nivel: "anacronismos", referencia: "", aFavor: [], corregir: [] } }), true);
    assert.equal(L.f.tieneAlertaEpoca({ anacronismos: { nivel: "intervencion", referencia: "", aFavor: [], corregir: [elemento] } }), true);
    assert.equal(L.f.tieneAlertaEpoca({ epoca: "dificil" }), true);
    assert.equal(L.f.tieneAlertaEpoca({ anacronismos: { nivel: "adecuada", referencia: "", aFavor: [], corregir: [] } }), false);
    assert.equal(L.f.tieneAlertaEpoca(undefined), false);
  });

  test("avisos: ZBEDEP, permiso por atender y fianza pendiente, en ese orden", () => {
    const todo = ficha({ tramite: { estado: "presentado", fechaLimite: "2000-01-01" }, cierre: { checklist: [], incidencias: "", fianza: "revision" } }, true);
    assert.deepEqual(L.f.avisosActivos(todo).map((a) => a.id), ["zbedep", "permiso", "fianza"]);
    assert.deepEqual(L.f.avisosActivos(ficha({ tramite: { estado: "concedido" }, cierre: { checklist: [], incidencias: "", fianza: "devuelta" } })), []);
    assert.deepEqual(L.f.avisosActivos(ficha({ permisoEstado: "DENEGADO" })).map((a) => a.id), ["permiso"]);
    assert.equal(L.f.cumpleRapidos(ficha({}), ["avisos"], sinFiltros, true), false);
    assert.equal(L.f.cumpleRapidos(ficha({}, true), ["avisos"], sinFiltros, true), true);
  });

  test("varios filtros se suman (todos a la vez) y las prioridades se combinan con «o»", () => {
    const f = ficha({ coverSet: { apta: true, planB: null }, prioridad: "alta" });
    assert.equal(L.f.cumpleRapidos(f, ["cover"], ["alta", "media"], true), true);
    assert.equal(L.f.cumpleRapidos(f, ["cover", "epoca"], ["alta"], true), false);
    assert.equal(L.f.cumpleRapidos(f, [], ["respaldo"], true), false);
    assert.equal(L.f.cumpleRapidos(ficha({ prioridad: "x" }), [], ["alta"], true), false);
    assert.equal(L.f.cumpleRapidos(f, [], [], true), true);
    assert.equal(L.f.hayFiltrosRapidos([], []), false);
    assert.equal(L.f.hayFiltrosRapidos(["cover"], []), true);
  });

  test("sin permisos internos los filtros no se aplican ni revelan nada", () => {
    const f = ficha({ prioridad: "respaldo" });
    assert.equal(L.f.cumpleRapidos(f, ["cover", "epoca", "avisos"], ["alta"], false), true);
  });
});

// ---------------------------------------------------------------- Privacidad, esquema y RLS
describe("Privacidad, esquema y RLS", () => {
  test("historial, prioridad y filtros no están en las listas blancas ni en las superficies de cliente", () => {
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /prioridad|historial|filtros-rapidos/);
    const nuevos = /prioridad-candidato|PrioridadFicha|InsigniaPrioridad|filtros-rapidos|gestion\??\.prioridad/;
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/DossierPresentacion.tsx", "app/components/PresentacionCliente.tsx", "app/components/Lookbook.tsx", "app/components/MapaLocalizacionesCliente.tsx"]) {
      assert.doesNotMatch(fuente(f), nuevos, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), nuevos, f);
  });

  test("quién importa cada módulo nuevo", () => {
    assert.deepEqual(importadoresDe(/from "[^"]*[/]prioridad-candidato"/, "lib/prioridad-candidato.ts"), [
      "app/components/ExploradorLocalizaciones.tsx",
      "app/components/InspectorCinematico.tsx",
      "app/components/PrioridadFicha.tsx",
      "lib/filtros-rapidos.ts",
      "lib/gestion-localizacion.ts",
      "lib/historial-ficha.ts",
    ]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]filtros-rapidos"/, "lib/filtros-rapidos.ts"), ["app/components/ExploradorLocalizaciones.tsx"]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]PrioridadFicha"/, ""), ["app/components/ExploradorLocalizaciones.tsx", "app/components/InspectorCinematico.tsx"]);
  });

  test("el Explorador monta la prioridad, los filtros y los chips solo fuera de la vista de cliente", () => {
    const x = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(x, /\{!ocultarInterno && \(\s*<PrioridadFicha/);
    assert.match(x, /\{!ocultarInterno && \(\s*<section className="border-t border-\[#D6D3D1\]\/50 pt-3" data-filtros-rapidos=""/);
    assert.match(x, /cumpleRapidos\(\{ gestion: gestionLocal\[localizacion\.id\], esZbedepCentro: localizacion\.esZbedepCentro \}, filtrosRapidos, filtroPrioridad, !ocultarInterno\)/);
    assert.match(x, /\{!ocultarInterno && leerPrioridad\(gestionLocal\[localizacion\.id\]\?\.prioridad\) && \(/);
    assert.match(x, /prioridad: leerPrioridad\(gestion\?\.prioridad\),/);
    assert.match(x, /interno: ocultarInterno\s*\? null/);
    // «Limpiar todo» y los chips también reinician lo nuevo.
    assert.ok((x.match(/setFiltrosRapidos\(\[\]\)/g) ?? []).length >= 3);
  });

  test("el historial solo se escribe con permisos de gestión y se monta solo en la pestaña interna", () => {
    const x = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(x, /puedeGestionarReal \? cambiosConHistorial\(actual\[id\], cambios, contexto\) : cambios/);
    assert.match(fuente("app/components/HistorialFicha.tsx"), /Solo equipo interno/);
  });

  test("no se toca el esquema de Supabase ni las políticas RLS", () => {
    for (const f of readdirSync(join(RAIZ, "supabase")).filter((n) => n.endsWith(".sql"))) {
      assert.doesNotMatch(fuente(`supabase/${f}`), /prioridad|filtros-rapidos|historial-ficha/i, f);
    }
    for (const f of ["lib/prioridad-candidato.ts", "lib/filtros-rapidos.ts", "lib/historial-ficha.ts", "app/components/PrioridadFicha.tsx"]) {
      assert.doesNotMatch(fuente(f), /create table|alter table|create policy|ENABLE ROW LEVEL/i, f);
    }
    assert.match(fuente("lib/gestion-localizacion.ts"), /prioridad\?: Prioridad \| "";/, "la prioridad vive en el JSONB de la gestión");
  });
});

// ---------------------------------------------------------------- Pulido visual
describe("Pulido del blueprint y del margen inferior", () => {
  const css = fuente("app/cinematic.css");

  test("la cota y el dibujo del plano suben sobre la cinta técnica: texto limpio, sin cortes ni solapes", () => {
    assert.match(fuente("app/components/PortadaArquitectonica.tsx"), /plano-cota/);
    assert.match(fuente("app/components/PortadaArquitectonica.tsx"), /plano-rotulo/);
    assert.match(css, /:has\(> \.cine-cinta\) \.plano-cota\s*\{\s*bottom: 2\.45rem;/);
    assert.match(css, /:has\(> \.cine-cinta\) \.plano-dibujo/);
    assert.match(css, /\.plano-rotulo\s*\{[^}]*white-space: nowrap;[^}]*background: #183327;/);
    assert.match(css, /\.portada-arq\s*\{[^}]*text-rendering: geometricPrecision;/);
  });

  test("el margen inferior del catálogo es mayor: 11 rem en móvil y 13 rem en escritorio", () => {
    const g = fuente("app/globals.css");
    assert.match(g, /\.margen-barra-flotante\s*\{\s*padding-bottom: calc\(11rem \+ env\(safe-area-inset-bottom, 0px\)\);/);
    assert.match(g, /@media \(min-width: 768px\)\s*\{\s*\.margen-barra-flotante\s*\{\s*padding-bottom: 13rem;/);
  });
});
