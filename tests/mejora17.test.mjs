// Mejora 17 (Mejora 16 del plan): Cover Sets / Planes B de contingencia, Asistente de Scouting Express en campo y Matriz de distancias
// entre bases y sets. Lógica pura más comprobaciones de privacidad: todo es interno y nunca llega a invitados, a la vista de cliente ni
// al Dossier de cliente, y los datos nuevos viven en el JSONB existente sin tocar el esquema ni las políticas RLS.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora17-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as c from "${ruta("lib/cover-sets")}";`,
      `export * as s from "${ruta("lib/scouting-campo")}";`,
      `export * as m from "${ruta("lib/matriz-distancias")}";`,
      `export * as o from "${ruta("lib/orden-rodaje")}";`,
      `export * as j from "${ruta("lib/jornada")}";`,
      `export * as v from "${ruta("lib/privacidad")}";`,
      `export * as f from "${ruta("lib/fases-foto")}";`,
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
    external: ["@supabase/supabase-js", "@react-pdf/renderer", "react", "react/jsx-runtime"],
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

// ---------------------------------------------------------------- Cover Sets
const ent = (id, nombre, lat, lng, extra = {}) => ({ id, nombre, latitud: lat, longitud: lng, permisoEstado: "", ...extra });
const EXTERIOR = ent("ext", "Plaza exterior", 40.4168, -3.7038);
const NAVE = ent("nave", "Nave cubierta", 40.4530, -3.6883, { permisoEstado: "APROBADO", coverSet: { apta: true, planB: null } });
const LEJOS = ent("lejos", "Casa en Toledo", 39.8628, -4.0273, { coverSet: { apta: true } });
const SIN_GPS = ent("sin", "Sin ubicar", Number.NaN, Number.NaN, { sinUbicar: true });

describe("Cover Sets / Planes B de contingencia", () => {
  test("leerCoverSet valida lo que viene de fuera y siempre devuelve un valor completo", () => {
    assert.deepEqual(L.c.leerCoverSet(undefined), L.c.COVER_VACIO);
    assert.deepEqual(L.c.leerCoverSet("basura"), L.c.COVER_VACIO);
    assert.deepEqual(L.c.leerCoverSet({ apta: "sí", planB: { id: 7 } }), { apta: false, planB: null });
    const c = L.c.leerCoverSet({ apta: true, planB: { id: "nave", nota: `  Si llueve   antes de las 08:00 ${"x".repeat(300)}` } });
    assert.equal(c.apta, true);
    assert.equal(c.planB.id, "nave");
    assert.equal(c.planB.nota.length, L.c.MAX_NOTA_COVER);
    assert.match(c.planB.nota, /^Si llueve antes de las 08:00/);
  });

  test("marcar, vincular, anotar y quitar son funciones puras; nadie es su propio Plan B", () => {
    const base = L.c.COVER_VACIO;
    const apta = L.c.marcarApta(base, true);
    assert.equal(base.apta, false);
    assert.equal(apta.apta, true);
    assert.equal(L.c.marcarApta(apta, true), apta);
    const con = L.c.vincularPlanB(base, "nave", "ext");
    assert.deepEqual(con.planB, { id: "nave", nota: "" });
    assert.equal(L.c.vincularPlanB(base, "ext", "ext"), base, "no se vincula a sí misma");
    const conNota = L.c.cambiarNotaPlanB(con, "  Avisar  2 h antes ");
    assert.equal(conNota.planB.nota, "Avisar 2 h antes");
    assert.equal(L.c.vincularPlanB(conNota, "otra", "ext").planB.nota, "Avisar 2 h antes", "al cambiar de destino se conserva la nota");
    assert.equal(L.c.cambiarNotaPlanB(base, "x"), base, "sin Plan B no hay nota");
    assert.equal(L.c.quitarPlanB(conNota).planB, null);
    assert.equal(L.c.quitarPlanB(base), base);
  });

  test("el resumen del Plan B lleva distancia, tiempo y estado del permiso", () => {
    const catalogo = [{ ...EXTERIOR, coverSet: { apta: false, planB: { id: "nave", nota: "Si llueve antes de las 08:00" } } }, NAVE];
    const ctx = L.c.contextoCover("ext", catalogo);
    assert.equal(ctx.planB.id, "nave");
    assert.ok(ctx.planB.km > 1 && ctx.planB.km < 15, `km ${ctx.planB.km}`);
    assert.ok(ctx.planB.minutos > 0);
    assert.equal(ctx.planB.apta, true);
    assert.deepEqual(ctx.planB.permiso, { etiqueta: "Permiso aprobado", nivel: "ok" });
    assert.equal(ctx.planB.nota, "Si llueve antes de las 08:00");
    assert.match(ctx.planB.frase, /^Plan B: Nave cubierta · \d+,\d km · ≈ \d+ min · Permiso aprobado · Si llueve antes de las 08:00$/);
    assert.deepEqual(ctx.planB.avisos, []);
    assert.equal(ctx.planBPerdido, false);
  });

  test("avisa si el Plan B no es apto, no tiene permiso, queda lejos o no se puede medir", () => {
    const apunta = (destino) => L.c.contextoCover("ext", [{ ...EXTERIOR, coverSet: { planB: { id: destino.id, nota: "" } } }, destino]).planB;
    const noApta = apunta(ent("n", "Casa normal", 40.42, -3.70, { permisoEstado: "PENDIENTE" }));
    assert.ok(noApta.avisos.some((a) => /no está marcada como apta/.test(a)));
    assert.equal(noApta.permiso.nivel, "aviso");
    assert.ok(noApta.avisos.some((a) => /Permiso pendiente en el Plan B/.test(a)));
    const lejos = apunta(LEJOS);
    assert.ok(lejos.minutos >= L.c.COVER_LEJOS_MIN);
    assert.ok(lejos.avisos.some((a) => /queda a .* activarlo con antelación/.test(a)));
    const denegado = apunta(ent("d", "Denegado", 40.42, -3.70, { permisoEstado: "DENEGADO", coverSet: { apta: true } }));
    assert.equal(denegado.permiso.nivel, "alerta");
    assert.ok(denegado.avisos.some((a) => /permiso en riesgo/.test(a)));
    const sinGps = apunta(SIN_GPS);
    assert.equal(sinGps.km, null);
    assert.match(sinGps.frase, /distancia sin estimar/);
    assert.ok(sinGps.avisos.some((a) => /distancia sin estimar/.test(a)));
  });

  test("el permiso del Plan B también mira el plazo del trámite", () => {
    const vencido = L.c.permisoDeCover({ permisoEstado: "", tramite: { organismo: "ayuntamiento", estado: "pendiente", fechaLimite: "2020-01-01" } });
    assert.equal(vencido.nivel, "alerta");
    assert.match(vencido.etiqueta, /fuera de plazo/);
    assert.deepEqual(L.c.permisoDeCover({ permisoEstado: "" }), { etiqueta: "Permiso sin registrar", nivel: "aviso" });
    assert.deepEqual(L.c.permisoDeCover({ permisoEstado: "CONDICIONADO" }), { etiqueta: "Permiso condicionado", nivel: "aviso" });
  });

  test("el vínculo inverso dice de quién es Plan B una localización, y un destino eliminado se detecta", () => {
    const catalogo = [
      { ...EXTERIOR, coverSet: { planB: { id: "nave", nota: "Lluvia" } } },
      { ...ent("ext2", "Calle exterior", 40.42, -3.69), coverSet: { planB: { id: "nave", nota: "" } } },
      NAVE,
    ];
    const ctx = L.c.contextoCover("nave", catalogo);
    assert.equal(ctx.planB, null);
    assert.deepEqual(ctx.esPlanBDe.map((d) => [d.id, d.nota]), [["ext", "Lluvia"], ["ext2", ""]]);
    assert.deepEqual(L.c.fichasQueApuntanA("nave", catalogo), ["ext", "ext2"]);
    const perdido = L.c.contextoCover("ext", [{ ...EXTERIOR, coverSet: { planB: { id: "borrada", nota: "" } } }]);
    assert.equal(perdido.planBPerdido, true);
    assert.equal(perdido.planB, null);
    assert.equal(L.c.contextoCover("ext", [EXTERIOR]), undefined, "sin vínculos no hay nada que mostrar");
    assert.equal(L.c.contextoCover("no-existe", [EXTERIOR]), undefined);
  });

  test("los candidatos a Plan B van primero los aptos y, dentro de cada grupo, los más cercanos; sin descartadas", () => {
    const cerca = ent("cerca", "Cerca no apta", 40.418, -3.704);
    const descartada = ent("desc", "Descartada", 40.417, -3.704, { estado: "DESCARTADA", coverSet: { apta: true } });
    const lista = L.c.candidatosPlanB("ext", [EXTERIOR, LEJOS, cerca, NAVE, descartada, SIN_GPS]);
    assert.deepEqual(lista.map((c) => c.id), ["nave", "lejos", "cerca", "sin"]);
    assert.equal(lista[0].apta, true);
    assert.equal(lista.at(-1).km, null, "las fichas sin ubicar van al final de su grupo");
    assert.deepEqual(L.c.candidatosPlanB("no-existe", [EXTERIOR]), []);
  });

  test("avisos según el ámbito de la ficha: orientan pero no bloquean", () => {
    assert.match(L.c.avisoAmbito("Exterior", { apta: true, planB: null }), /exterior.*zona cubierta/);
    assert.match(L.c.avisoAmbito("Interior", { apta: false, planB: { id: "x", nota: "" } }), /interior.*Plan B/);
    assert.equal(L.c.avisoAmbito("Exterior", { apta: false, planB: { id: "x", nota: "" } }), null);
    assert.equal(L.c.avisoAmbito("Interior", { apta: true, planB: null }), null);
    assert.equal(L.c.avisoAmbito(undefined, { apta: true, planB: { id: "x", nota: "" } }), null);
  });
});

describe("el Cover Set en la hoja de jornada y en la Orden de Rodaje", () => {
  const catalogoCover = [{ ...EXTERIOR, coverSet: { planB: { id: "nave", nota: "Si llueve antes de las 08:00" } } }, NAVE];
  const locJornada = (e) => ({
    id: e.id, nombre: e.nombre, tipoEspacio: "Vivienda", direccion: `Calle ${e.nombre} 1`, distrito: "Centro", municipio: "Madrid",
    latitud: e.latitud, longitud: e.longitud, esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "",
    permisoEstado: "", permisoTipo: "", permisoFecha: "",
    operativa: { estado: "APROBADA", potenciaKw: null, galiboM: null, baseProd: false, motivoPermiso: "ninguno", verificacion: "visitado", tieneContacto: false, cover: L.c.contextoCover(e.id, catalogoCover) },
  });
  let jornada;
  let catalogo;
  let paradas;
  before(() => {
    jornada = L.j.anadirParadas(L.j.nuevaJornada("Día 1", "2027-04-10"), ["ext", "nave"]);
    catalogo = [locJornada(EXTERIOR), locJornada(NAVE)];
    paradas = L.j.calcularRuta(jornada, catalogo);
  });

  test("la Orden de Rodaje indica el Plan B de cada set con distancia y permiso, y de quién es Cover", () => {
    const orden = L.o.construirOrdenRodaje({ proyecto: "Peli", jornada, paradas, base: null, posicion: { numero: 1, total: 1 } });
    const [exterior, nave] = orden.sets;
    assert.match(exterior.cover.frase, /^Nave cubierta · \d+,\d km · ≈ \d+ min · Permiso aprobado · Si llueve antes de las 08:00$/);
    assert.match(nave.cover.frase, /^este set es el Plan B de Plaza exterior$/);
    assert.deepEqual(nave.cover.lineas, ["Plaza exterior: Si llueve antes de las 08:00"]);
    const texto = L.o.textoOrdenRodaje(orden);
    assert.match(texto, /Plan B \/ Cover Set: Nave cubierta · /);
    assert.match(texto, /Plan B \/ Cover Set: este set es el Plan B de Plaza exterior/);
    const filas = L.o.documentoOrdenRodaje(orden).secciones.flatMap((s) => s.filas ?? []);
    assert.ok(filas.some(([etiqueta, valor]) => etiqueta === "Plan B / Cover Set" && /Nave cubierta/.test(valor)));
  });

  test("sin Cover Set no se añade nada a la Orden de Rodaje", () => {
    const sinCover = catalogo.map((l) => ({ ...l, operativa: { ...l.operativa, cover: undefined } }));
    const orden = L.o.construirOrdenRodaje({ proyecto: "Peli", jornada, paradas: L.j.calcularRuta(jornada, sinCover), base: null, posicion: { numero: 1, total: 1 } });
    assert.deepEqual(orden.sets.map((s) => s.cover), [null, null]);
    assert.doesNotMatch(L.o.textoOrdenRodaje(orden), /Cover Set/);
  });

  test("el texto de la hoja de ruta interna lleva el Plan B y el externo no", () => {
    assert.match(L.j.textoJornada("Peli", jornada, paradas, { interno: true }), /Plan B: Nave cubierta · .* · Permiso aprobado/);
    assert.match(L.j.textoJornada("Peli", jornada, paradas, { interno: true }), /Cover Set de: Plaza exterior/);
    assert.doesNotMatch(L.j.textoJornada("Peli", jornada, paradas, { interno: false }), /Plan B|Cover Set/);
  });
});

// ---------------------------------------------------------------- Scouting en campo
const SOL = { latitud: 40.4168, longitud: -3.7038 };
const TOLEDO = { latitud: 39.8628, longitud: -4.0273 };

describe("asistente de scouting express en campo", () => {
  test("la ZBEDEP se detecta dentro, cerca y lejos", () => {
    const dentro = L.s.proximidadZbedep(SOL);
    assert.equal(dentro.dentro, true);
    assert.equal(dentro.zona, "ZBEDEP Distrito Centro");
    assert.equal(dentro.metros, 0);
    assert.match(dentro.texto, /Dentro de la ZBEDEP Distrito Centro/);
    const eliptica = L.s.proximidadZbedep({ latitud: 40.3846, longitud: -3.7176 });
    assert.equal(eliptica.dentro, true);
    assert.equal(eliptica.zona, "ZBEDEP Plaza Elíptica");
    const fuera = L.s.proximidadZbedep({ latitud: 40.4452, longitud: -3.6820 });
    assert.equal(fuera.dentro, false);
    assert.ok(fuera.metros > 0 && fuera.metros < 5000, `metros ${fuera.metros}`);
    assert.match(fuera.texto, /^A .* de la ZBEDEP/);
    const lejos = L.s.proximidadZbedep(TOLEDO);
    assert.equal(lejos.zona, null);
    assert.equal(lejos.cerca, false);
    assert.match(lejos.texto, /Fuera del entorno de las ZBEDEP/);
  });

  test("junto a la zona (sin estar dentro) se avisa de revisar el itinerario", () => {
    // Busca un punto justo al norte de la ZBEDEP: la distancia exacta depende del polígono, así que se ajusta con el propio cálculo.
    let punto = null;
    for (let lat = 40.4168; lat < 40.44; lat += 0.0005) {
      const p = L.s.proximidadZbedep({ latitud: lat, longitud: -3.7038 });
      if (!p.dentro) {
        punto = p;
        break;
      }
    }
    assert.ok(punto && punto.metros < 1000);
    assert.equal(punto.cerca, punto.metros <= L.s.UMBRAL_PROXIMIDAD_ZBEDEP_M);
    if (punto.cerca) assert.match(punto.texto, /revisar el itinerario/);
  });

  test("sin posición no se comprueba nada y no se inventan resultados", () => {
    for (const p of [null, undefined, { latitud: Number.NaN, longitud: 1 }]) {
      assert.equal(L.s.proximidadZbedep(p).zona, null);
      assert.match(L.s.proximidadZbedep(p).texto, /Sin posición/);
      assert.equal(L.s.proximidadBase(p, []).base, null);
    }
    assert.equal(L.s.comunidadDe(null), "");
  });

  test("la base de producción más cercana ignora las fichas sin ubicar", () => {
    const bases = [
      { id: "a", nombre: "Base Centro", latitud: 40.418, longitud: -3.704 },
      { id: "b", nombre: "Base Norte", latitud: 40.48, longitud: -3.68 },
      { id: "c", nombre: "Sin ubicar", latitud: 40.4168, longitud: -3.7038, sinUbicar: true },
    ];
    const p = L.s.proximidadBase(SOL, bases);
    assert.equal(p.base.id, "a");
    assert.equal(p.cerca, true);
    assert.match(p.texto, /^Base más cercana: Base Centro, a /);
    const lejos = L.s.proximidadBase(TOLEDO, bases);
    assert.equal(lejos.cerca, false);
    assert.match(lejos.texto, /lejos para una base a mano/);
    assert.match(L.s.proximidadBase(SOL, []).texto, /No hay bases de producción/);
  });

  test("autodetecta la comunidad autónoma del punto", () => {
    assert.equal(L.s.comunidadDe(SOL, "Madrid"), "Comunidad de Madrid");
    assert.equal(L.s.comunidadDe(TOLEDO, "Toledo"), "Castilla-La Mancha");
    assert.equal(L.s.comunidadDe({ latitud: 43.263, longitud: -2.935 }, "Bilbao"), "País Vasco");
  });

  test("los selectores de un toque se activan y se desactivan y producen datos internos de la ficha", () => {
    let s = L.s.SELECCION_RAPIDA_VACIA;
    assert.deepEqual(L.s.gestionDeSeleccionRapida(s), {}, "sin tocar nada no se guarda nada");
    s = L.s.alternarSeleccion(s, "epoca", "intervencion");
    assert.equal(s.epoca, "intervencion");
    assert.equal(L.s.alternarSeleccion(s, "epoca", "intervencion").epoca, "", "volver a tocar desmarca");
    assert.equal(L.s.alternarSeleccion(s, "epoca", "anacronismos").epoca, "anacronismos");
    const g = L.s.gestionDeSeleccionRapida(L.s.alternarSeleccion(s, "acceso", "dificil"));
    assert.equal(g.anacronismos.nivel, "intervencion");
    assert.deepEqual([g.anacronismos.aFavor, g.anacronismos.corregir], [[], []]);
    assert.equal(g.camionesOk, false);
    assert.match(g.accesoNota, /difícil/);
    assert.equal(L.s.gestionDeSeleccionRapida({ epoca: "", acceso: "facil" }).camionesOk, true);
    const justo = L.s.gestionDeSeleccionRapida({ epoca: "", acceso: "justo" });
    assert.equal(justo.camionesOk, undefined, "«justo» no es ni sí ni no: solo deja la nota");
    assert.match(justo.accesoNota, /justo/);
  });

  test("las fotos de campo entran en la fase «Scouting inicial», que es la de por defecto", () => {
    assert.equal(L.f.FASE_POR_DEFECTO, "scouting");
    assert.equal(L.f.etiquetaFase("scouting"), "Scouting inicial");
    assert.equal(L.f.faseDe({}, "data:image/jpeg;base64,AAAA"), "scouting");
    assert.deepEqual(L.f.leerFases({ x: "scouting" }), {}, "la fase por defecto nunca se anota: la foto ya es Scouting inicial");
  });
});

describe("la captura rápida solo la usa el equipo de gestión y guarda datos internos", () => {
  const c = fuente("app/components/CapturaRapida.tsx");

  test("los selectores, la comprobación del punto y la fase están en la pantalla móvil", () => {
    for (const marca of ["data-captura-rapida-selectores", "data-captura-epoca", "data-captura-acceso", "data-captura-proximidad", "data-captura-comunidad", "data-captura-zbedep", "data-captura-base", 'data-captura-fase="scouting"']) {
      assert.ok(c.includes(marca), marca);
    }
    assert.match(c, /Usar mi ubicación GPS/);
    assert.match(c, /Las fotos se guardan en la fase «Scouting inicial»\./);
  });

  test("lo que se toca va a la gestión interna de la ficha: radar de época y acceso de camiones", () => {
    assert.match(c, /\.\.\.\(rapida\.anacronismos \? \{ anacronismos: rapida\.anacronismos \} : \{\}\)/);
    assert.match(c, /\.\.\.\(rapida\.camionesOk !== undefined \? \{ camionesOk: rapida\.camionesOk \} : \{\}\)/);
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /\{capturaRapida && puedeGestionar && \(\s*<CapturaRapida/);
    assert.doesNotMatch(c, /fetch\(|localStorage|supabase\.from|rpc\(/, "no escribe por su cuenta: devuelve el resultado al Explorador");
  });

  test("los botones táctiles miden al menos 44 px (h-11)", () => {
    assert.match(c, /\$\{pildora\(seleccion\.epoca === opcion\.id\)\} h-11/);
    assert.match(c, /\$\{pildora\(seleccion\.acceso === opcion\.id\)\} h-11/);
  });
});

// ---------------------------------------------------------------- Matriz de distancias
const P = (id, nombre, lat, lng) => ({ id, nombre, latitud: lat, longitud: lng });
const BASE1 = P("b1", "Base Centro", 40.4168, -3.7038);
const BASE2 = P("b2", "Base Norte", 40.5, -3.68);
const C1 = P("c1", "Cerca de Centro", 40.42, -3.70);
const C2 = P("c2", "Cerca del Norte", 40.49, -3.68);
const C3 = P("c3", "Media", 40.45, -3.69);
const C4 = P("c4", "Sin ubicar", Number.NaN, Number.NaN);

describe("matriz de distancias y agrupación geográfica", () => {
  test("celdaEntre mide km y minutos y devuelve null si falta una ubicación o es el mismo sitio", () => {
    const c = L.m.celdaEntre(BASE1, C1);
    assert.ok(c.km > 0 && c.km < 1);
    assert.ok(c.minutos >= 10, "incluye los 10 min de aparcamiento");
    assert.equal(L.m.celdaEntre(BASE1, BASE1), null);
    assert.equal(L.m.celdaEntre(BASE1, C4), null);
    assert.equal(L.m.celdaEntre(P("z", "Cero", 0, 0), BASE1), null);
    assert.deepEqual(L.m.celdaEntre(BASE1, C3), L.m.celdaEntre(BASE1, C3));
  });

  test("la matriz tiene una fila por origen y una celda por destino, y es simétrica", () => {
    const m = L.m.matrizDistancias([BASE1, BASE2], [C1, C2, C3]);
    assert.equal(m.length, 2);
    assert.deepEqual(m[0].celdas.map((x) => x.destino.id), ["c1", "c2", "c3"]);
    assert.equal(L.m.celdaEntre(BASE1, C2).km, L.m.celdaEntre(C2, BASE1).km);
  });

  test("ordenarDestinos ordena por cercanía (sin medir al final) o por nombre, sin repetir el origen", () => {
    const porCercania = L.m.ordenarDestinos(BASE1, [C2, C4, C1, C3, BASE1]);
    assert.deepEqual(porCercania.map((f) => f.destino.id), ["c1", "c3", "c2", "c4"]);
    assert.equal(porCercania.at(-1).traslado, null);
    assert.deepEqual(L.m.ordenarDestinos(BASE1, [C2, C1, C3], "nombre").map((f) => f.destino.nombre), ["Cerca de Centro", "Cerca del Norte", "Media"]);
  });

  test("agruparPorBase reparte cada candidata con su base más cercana y aparta las que no se pueden medir", () => {
    const { grupos, sinMedir } = L.m.agruparPorBase([BASE1, BASE2], [C2, C1, C3, C4, BASE1]);
    const ids = (g) => g.candidatas.map((x) => x.destino.id);
    assert.deepEqual(ids(grupos[0]), ["c1", "c3"]);
    assert.deepEqual(ids(grupos[1]), ["c2"]);
    assert.deepEqual(sinMedir.map((p) => p.id), ["c4"]);
    assert.ok(grupos[0].candidatas[0].traslado.km < grupos[0].candidatas[1].traslado.km);
    assert.deepEqual(L.m.agruparPorBase([], [C1]).sinMedir.map((p) => p.id), ["c1"]);
  });

  test("el orden por cercanía parte de la base, encadena vecinos y deja al final los sets sin coordenadas", () => {
    const r = L.m.ordenPorCercania([C2, C3, C1, C4], BASE1);
    assert.deepEqual(r.orden.map((p) => p.id), ["c1", "c3", "c2", "c4"]);
    assert.ok(r.km > 0 && r.minutos > 0);
    const esperado = L.m.celdaEntre(BASE1, C1).km + L.m.celdaEntre(C1, C3).km + L.m.celdaEntre(C3, C2).km;
    assert.ok(Math.abs(r.km - esperado) < 1e-9);
    const sinBase = L.m.ordenPorCercania([C3, C1, C2]);
    assert.equal(sinBase.orden[0].id, "c3", "sin base parte del primer set");
    assert.deepEqual(L.m.ordenPorCercania([]).orden, []);
  });

  test("formatoMinutos", () => {
    assert.equal(L.m.formatoMinutos(25), "25 min");
    assert.equal(L.m.formatoMinutos(75), "1 h 15 min");
  });
});

// ---------------------------------------------------------------- Privacidad
describe("Cover Sets, scouting de campo y matriz son internos", () => {
  const fila = (extra) => ({ id: "l1", title: "Casa", category: "Vivienda", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", notes: null, checklist: [], extra });

  test("filaDeConsulta (invitados y vista de cliente) no deja pasar coverSet, anacronismos ni camionesOk de campo", () => {
    const original = fila({ gestion: { epoca: "limpio", coverSet: { apta: true, planB: { id: "nave", nota: "Si llueve antes de las 08:00" } }, anacronismos: { nivel: "anacronismos" } } });
    const salida = L.v.filaDeConsulta(original);
    assert.equal(salida.extra.gestion.epoca, "limpio", "la valoración pública sigue saliendo");
    assert.equal("coverSet" in salida.extra.gestion, false);
    assert.doesNotMatch(JSON.stringify(salida), /Si llueve antes de las 08:00|planB/);
  });

  test("las listas blancas de privacidad no mencionan los datos nuevos", () => {
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /coverSet|cover-sets|scouting-campo|matriz-distancias/);
    assert.match(fuente("lib/gestion-localizacion.ts"), /coverSet\?: CoverSet;/);
  });

  test("las superficies de cliente y el servidor no conocen los módulos nuevos", () => {
    const nuevos = /cover-sets|CoverSet|scouting-campo|matriz-distancias|MatrizDistancias/;
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/DossierPresentacion.tsx", "app/components/PresentacionCliente.tsx", "app/components/Lookbook.tsx", "app/components/packProduccion.ts", "app/components/MapaLocalizacionesCliente.tsx"]) {
      assert.doesNotMatch(fuente(f), nuevos, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), nuevos, f);
  });

  test("quién importa cada módulo", () => {
    assert.deepEqual(importadoresDe(/from "[^"]*[/]cover-sets"/, "lib/cover-sets.ts"), [
      "app/components/CoverSetFicha.tsx",
      "app/components/CoverSetParada.tsx",
      "app/components/ExploradorLocalizaciones.tsx",
      // Plan de Rodaje (interno, ver mejora24).
      "app/components/PlanRodaje.tsx",
      "lib/filtros-rapidos.ts",
      "lib/gestion-localizacion.ts",
      "lib/historial-ficha.ts",
      "lib/jornada.ts",
      "lib/orden-rodaje.ts",
      // Panel Ejecutivo y Pack de Producción (internos): cobertura de planes B.
      "lib/pack-operativo.ts",
      "lib/panel-ejecutivo.ts",
      "lib/plan-rodaje.ts",
    ]);
    assert.deepEqual(importadoresDe(/from ["'][^"']*[/]MatrizDistancias["']/, ""), ["app/components/MapaLocalizaciones.tsx"]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]scouting-campo"/, "lib/scouting-campo.ts"), ["app/components/CapturaRapida.tsx"]);
    assert.deepEqual(importadoresDe(/from "[^"]*[/]CoverSetFicha"/, ""), ["app/components/ExploradorLocalizaciones.tsx"]);
  });

  test("la ficha y los operativos solo reciben el Cover Set con ocultarInterno apagado", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{!ocultarInterno && \(\s*<CoverSetFicha/);
    assert.match(e, /ocultarInterno\s*\?\s*\[\]\s*:\s*localizacionesCatalogo\.map\(\(localizacion\) => \(\{\s*id: localizacion\.id,[\s\S]*?coverSet: gestionLocal/);
    // operativa (donde viaja el contexto) es undefined cuando ocultarInterno.
    assert.match(e, /operativa: ocultarInterno\s*\?\s*undefined\s*:\s*\{[\s\S]*?cover: contextoCover\(localizacion\.id, entradasCover\)/);
    const p = fuente("app/components/PlanJornada.tsx");
    assert.match(p, /\{!ocultarInterno && p\.loc\?\.operativa\?\.cover && <CoverSetParada cover=\{p\.loc\.operativa\.cover\} \/>\}/);
    // En la hoja impresa el Plan B va dentro del bloque !ocultarInterno.
    const bloque = p.slice(p.indexOf("function HojaImpresa") > 0 ? p.indexOf("function HojaImpresa") : 0);
    const interno = bloque.indexOf("{!ocultarInterno && (");
    assert.ok(interno >= 0 && bloque.indexOf("data-cover-jornada-impresa") > interno);
  });

  test("la matriz solo se monta con herramientasPro y el Mapa Pro solo las recibe con ocultarInterno apagado", () => {
    const m = fuente("app/components/MapaLocalizaciones.tsx");
    assert.match(m, /\{herramientasPro && matrizAbierta && \(\s*<MatrizDistancias/);
    assert.match(m, /if \(!herramientasPro\) return \{ basesMatriz/);
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /herramientasPro=\{!ocultarInterno\}/);
  });

  test("la Orden de Rodaje sigue sin ofrecerse a invitados ni a vista de cliente", () => {
    assert.deepEqual(importadoresDe(/from "[^"]*[/]OrdenRodaje"/, "").length > 0, true);
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /cover/i);
  });

  test("los datos nuevos viven en el JSONB existente: ni esquema ni RLS cambian y no hay accesos directos a red o almacenamiento", () => {
    for (const f of ["lib/cover-sets.ts", "lib/scouting-campo.ts", "lib/matriz-distancias.ts", "app/components/CoverSetFicha.tsx", "app/components/CoverSetParada.tsx", "app/components/MatrizDistancias.tsx"]) {
      assert.doesNotMatch(fuente(f), /from "[^"]*supabase|fetch\(|localStorage\.|sessionStorage\./i, f);
    }
    assert.doesNotMatch(fuente("supabase/sync_schema.sql"), /cover_?set|plan_?b|matriz_?distancias|scouting_?campo/i);
    const sentencias = fuente("supabase/sync_schema.sql").split("\n").filter((linea) => !linea.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(sentencias, /drop\s+table|truncate|delete\s+from/i);
  });

  test("traducciones al inglés de lo nuevo", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Cover Set / Plan B", "Apta como Cover Set", "Sin Plan B", "Condiciones o tiempo de activación", "Adecuación de época", "Acceso logístico", "Comprobación en el punto", "Matriz de distancias", "Bases → candidatas", "Entre sets seleccionados", "Orden sugerido por cercanía"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });
});
