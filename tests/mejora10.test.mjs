// Mejora 10: expansión territorial (Castilla y León, Castilla-La Mancha, Canarias y País Vasco), directorio de Film
// Commissions y Ventanilla de Permisos ampliada. Lógica pura más comprobaciones sobre el código fuente de privacidad.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora10-"));
  const entrada = join(temporal, "entrada.ts");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as t from "${ruta("territorio")}";`,
      `export * as fc from "${ruta("film-commissions")}";`,
      `export * as v from "${ruta("ventanilla-permisos")}";`,
      `export * as plazos from "${ruta("plazos-tramitacion")}";`,
      `export * as entorno from "${ruta("entorno-rodaje")}";`,
      `export * as zbedep from "${ruta("zbedep")}";`,
      `export * as zonas from "${ruta("zonas-madrid")}";`,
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
    alias: { "server-only": vacio },
    external: ["@supabase/supabase-js"],
  });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const unidadDe = (datos) => L.t.territorioDe(datos)?.unidad.id ?? null;
const comunidadDe = (datos) => L.t.territorioDe(datos)?.comunidad.id ?? null;

// Puntos reales (centro urbano aproximado).
const PUNTOS = {
  madrid: { latitud: 40.4168, longitud: -3.7038 },
  puertaDelSol: { latitud: 40.4169, longitud: -3.7035 },
  aranjuez: { latitud: 40.031, longitud: -3.602 },
  toledo: { latitud: 39.8628, longitud: -4.0273 },
  sesena: { latitud: 40.107, longitud: -3.698 },
  valladolid: { latitud: 41.6523, longitud: -4.7245 },
  segovia: { latitud: 40.9429, longitud: -4.1088 },
  teide: { latitud: 28.27, longitud: -16.64 },
  santaCruz: { latitud: 28.4636, longitud: -16.2518 },
  laspalmas: { latitud: 28.1235, longitud: -15.4363 },
  arrecife: { latitud: 28.963, longitud: -13.5477 },
  bilbao: { latitud: 43.263, longitud: -2.935 },
  donostia: { latitud: 43.3183, longitud: -1.9812 },
  vitoria: { latitud: 42.8467, longitud: -2.6716 },
  barcelona: { latitud: 41.3874, longitud: 2.1686 },
  atlantico: { latitud: 35.0, longitud: -20.0 },
};

// ================================================================ Territorio
describe("territorio: comunidades, provincias e islas", () => {
  test("las cinco comunidades pedidas, con encuadre del mapa", () => {
    assert.deepEqual(
      L.t.COMUNIDADES_TERRITORIO.map((c) => c.id),
      ["madrid", "castilla-y-leon", "castilla-la-mancha", "canarias", "pais-vasco"],
    );
    for (const c of L.t.COMUNIDADES_TERRITORIO) {
      assert.ok(c.nombre && c.corto, c.id);
      assert.ok(Number.isFinite(c.centro[0]) && Number.isFinite(c.centro[1]) && c.zoom >= 5 && c.zoom <= 12, c.id);
      assert.equal(c.viewbox.split(",").length, 4, c.id);
    }
  });

  test("provincias de CyL (9), CLM (5), País Vasco (3), Madrid (1) e islas de Canarias (7)", () => {
    const cuenta = (id) => L.t.unidadesDe(id).length;
    assert.equal(cuenta("castilla-y-leon"), 9);
    assert.equal(cuenta("castilla-la-mancha"), 5);
    assert.equal(cuenta("pais-vasco"), 3);
    assert.equal(cuenta("madrid"), 1);
    assert.equal(cuenta("canarias"), 7);
    for (const isla of L.t.unidadesDe("canarias")) {
      assert.equal(isla.tipo, "isla", isla.id);
      assert.ok(["Las Palmas", "Santa Cruz de Tenerife"].includes(isla.provincia), isla.id);
    }
    for (const principal of ["tenerife", "gran-canaria", "lanzarote", "fuerteventura", "la-palma"]) {
      assert.ok(L.t.unidadPorId(principal), principal);
    }
    assert.equal(L.t.ETIQUETA_UNIDAD.canarias, "Isla");
    assert.equal(L.t.SALTOS_CANARIAS.length, 7);
  });

  test("integridad: cada unidad pertenece a una comunidad real y se reconoce por el nombre de su capital", () => {
    for (const unidad of L.t.UNIDADES) {
      assert.ok(L.t.comunidadPorId(unidad.comunidad), unidad.id);
      assert.ok(unidad.zoom >= 8 && unidad.zoom <= 12, unidad.id);
      const capital = L.t.capitalDeUnidad(unidad.id);
      assert.ok(capital, `${unidad.id} sin localidad de referencia`);
      assert.equal(unidadDe({ municipio: capital }), unidad.id, `${capital} debería ser ${unidad.id}`);
      assert.ok(L.t.municipiosDeUnidad(unidad.id).length >= 1);
    }
  });

  test("por coordenadas: cada capital y la isla correcta", () => {
    assert.equal(unidadDe(PUNTOS.madrid), "madrid");
    assert.equal(unidadDe(PUNTOS.valladolid), "valladolid");
    assert.equal(unidadDe(PUNTOS.segovia), "segovia");
    assert.equal(unidadDe(PUNTOS.toledo), "toledo");
    assert.equal(unidadDe(PUNTOS.teide), "tenerife");
    assert.equal(unidadDe(PUNTOS.santaCruz), "tenerife");
    assert.equal(unidadDe(PUNTOS.laspalmas), "gran-canaria");
    assert.equal(unidadDe(PUNTOS.arrecife), "lanzarote");
    assert.equal(unidadDe(PUNTOS.bilbao), "bizkaia");
    assert.equal(unidadDe(PUNTOS.donostia), "gipuzkoa");
    assert.equal(unidadDe(PUNTOS.vitoria), "alava");
    assert.equal(comunidadDe(PUNTOS.teide), "canarias");
    assert.equal(comunidadDe(PUNTOS.bilbao), "pais-vasco");
  });

  test("la frontera Madrid–Toledo: Aranjuez es Madrid; Seseña y Toledo son Castilla-La Mancha", () => {
    assert.equal(comunidadDe(PUNTOS.aranjuez), "madrid");
    assert.equal(comunidadDe(PUNTOS.sesena), "castilla-la-mancha");
    assert.equal(comunidadDe(PUNTOS.toledo), "castilla-la-mancha");
  });

  test("fuera del ámbito no se adivina: Barcelona, mar abierto, coordenadas inválidas y sin datos", () => {
    assert.equal(L.t.territorioDe(PUNTOS.barcelona), null);
    assert.equal(L.t.territorioDe(PUNTOS.atlantico), null);
    assert.equal(L.t.unidadPorCoordenadas(Number.NaN, 0), null);
    assert.equal(L.t.unidadPorCoordenadas(95, 0), null);
    assert.equal(L.t.territorioDe({}), null);
    assert.equal(L.t.territorioDe({ municipio: "Barcelona", direccion: "Passeig de Gràcia, 1, Barcelona" }), null);
  });

  test("por municipio, alias y dirección (sin coordenadas)", () => {
    assert.equal(unidadDe({ municipio: "Santa Cruz de Tenerife" }), "tenerife");
    assert.equal(unidadDe({ municipio: "Donostia" }), "gipuzkoa");
    assert.equal(unidadDe({ municipio: "Vitoria" }), "alava");
    assert.equal(unidadDe({ municipio: "Las Palmas" }), "gran-canaria");
    assert.equal(unidadDe({ municipio: "Tenerife" }), "tenerife");
    assert.equal(unidadDe({ municipio: "Álava" }), "alava");
    assert.equal(unidadDe({ municipio: "", direccion: "Calle Real, 3, Segovia" }), "segovia");
    assert.equal(L.t.territorioDe({ municipio: "Bilbao" })?.origen, "municipio");
    assert.equal(L.t.territorioDe({ municipio: "", direccion: "Plaza Mayor, Cuenca" })?.origen, "direccion");
  });

  test("el mapa manda sobre el municipio escrito: «Madrid» con coordenadas en Tenerife es Tenerife", () => {
    const datos = { municipio: "Madrid", ...PUNTOS.teide };
    assert.equal(comunidadDe(datos), "canarias");
    assert.equal(L.t.territorioDe(datos)?.origen, "coordenadas");
  });

  test("etiqueta legible", () => {
    assert.equal(L.t.etiquetaTerritorio(null), "");
    assert.equal(L.t.etiquetaTerritorio(L.t.territorioDe(PUNTOS.madrid)), "Comunidad de Madrid");
    assert.equal(L.t.etiquetaTerritorio(L.t.territorioDe(PUNTOS.teide)), "Canarias · Tenerife");
  });
});

describe("territorio: filtros y encuadre del mapa", () => {
  const fichas = {
    madrid: { municipio: "Madrid", ...PUNTOS.madrid },
    valladolid: { municipio: "Valladolid", ...PUNTOS.valladolid },
    tenerife: { municipio: "Santa Cruz de Tenerife", ...PUNTOS.santaCruz },
    grancanaria: { municipio: "Las Palmas de Gran Canaria", ...PUNTOS.laspalmas },
    bilbao: { municipio: "Bilbao", ...PUNTOS.bilbao },
    barcelona: { municipio: "Barcelona", ...PUNTOS.barcelona },
  };
  const filtrar = (filtro) => Object.entries(fichas).filter(([, ficha]) => L.t.cumpleTerritorio(ficha, filtro)).map(([id]) => id);

  test("sin filtro pasa todo, incluida una ficha de fuera del ámbito", () => {
    assert.equal(filtrar(L.t.SIN_FILTRO_TERRITORIO).length, 6);
  });

  test("filtra por comunidad y por provincia o isla", () => {
    assert.deepEqual(filtrar({ comunidad: "canarias", unidad: "" }), ["tenerife", "grancanaria"]);
    assert.deepEqual(filtrar({ comunidad: "canarias", unidad: "tenerife" }), ["tenerife"]);
    assert.deepEqual(filtrar({ comunidad: "castilla-y-leon", unidad: "" }), ["valladolid"]);
    assert.deepEqual(filtrar({ comunidad: "madrid", unidad: "" }), ["madrid"]);
    assert.deepEqual(filtrar({ comunidad: "pais-vasco", unidad: "bizkaia" }), ["bilbao"]);
    assert.deepEqual(filtrar({ comunidad: "pais-vasco", unidad: "gipuzkoa" }), []);
  });

  test("una ficha fuera del ámbito no pasa ningún filtro territorial", () => {
    for (const c of L.t.COMUNIDADES_TERRITORIO) assert.equal(L.t.cumpleTerritorio(fichas.barcelona, { comunidad: c.id, unidad: "" }), false);
  });

  test("encuadre: la unidad manda sobre la comunidad; sin filtro no hay encuadre", () => {
    assert.equal(L.t.encuadreDeFiltro(L.t.SIN_FILTRO_TERRITORIO), null);
    const canarias = L.t.encuadreDeFiltro({ comunidad: "canarias", unidad: "" });
    const tenerife = L.t.encuadreDeFiltro({ comunidad: "canarias", unidad: "tenerife" });
    assert.ok(canarias && tenerife);
    assert.deepEqual([...canarias.centro], [...L.t.comunidadPorId("canarias").centro]);
    assert.deepEqual([...tenerife.centro], [...L.t.unidadPorId("tenerife").centro]);
    assert.ok(tenerife.zoom > canarias.zoom, "una isla se ve más cerca que el archipiélago");
    // El centro de cada isla cae sobre esa isla.
    for (const isla of L.t.SALTOS_CANARIAS) assert.equal(unidadDe({ latitud: isla.centro[0], longitud: isla.centro[1] }), isla.id, isla.id);
  });
});

// ================================================================ Alertas exclusivas de Madrid
describe("alertas de Madrid: solo en Madrid capital", () => {
  const base = { nombre: "Calle", tipoEspacio: "Vía pública", esZbedepCentro: false, afeccionTrafico: null };

  test("diagnóstico de entorno: ZBEDEP, ZBE, SER y M-30 solo en la capital", () => {
    const sol = L.entorno.diagnosticoEntorno({ ...base, municipio: "Madrid", ...PUNTOS.puertaDelSol, esZbe: true });
    assert.equal(sol.enMadrid, true);
    assert.equal(sol.zbedep, "Distrito Centro");
    for (const [municipio, punto] of [["Valladolid", PUNTOS.valladolid], ["Santa Cruz de Tenerife", PUNTOS.santaCruz], ["Bilbao", PUNTOS.bilbao], ["Toledo", PUNTOS.toledo]]) {
      const d = L.entorno.diagnosticoEntorno({ ...base, municipio, ...punto, esZbe: true, esZbedepCentro: true });
      assert.equal(d.enMadrid, false, municipio);
      assert.equal(d.zbedep, null, municipio);
      assert.equal(d.zbe, false, municipio);
      assert.equal(d.interiorM30, false, municipio);
    }
  });

  test("con el municipio en blanco pero el mapa en otra comunidad tampoco aparece nada de Madrid", () => {
    const d = L.entorno.diagnosticoEntorno({ ...base, municipio: "", ...PUNTOS.teide, esZbe: true });
    assert.equal(d.enMadrid, false);
    assert.equal(d.zbe, false);
    assert.equal(d.zbedep, null);
  });

  test("un municipio de la Comunidad de Madrid que no es la capital sigue sin ZBEDEP", () => {
    const d = L.entorno.diagnosticoEntorno({ ...base, municipio: "Alcobendas", latitud: 40.5475, longitud: -3.6419 });
    assert.equal(d.enMadrid, false);
    assert.equal(d.zbedep, null);
  });

  test("detectarZbedep: nunca fuera de Madrid, aunque el municipio venga en blanco", () => {
    assert.equal(L.zbedep.detectarZbedep({ municipio: "", direccion: "", distritoBarrio: "Centro", ...PUNTOS.valladolid }), false);
    assert.equal(L.zbedep.detectarZbedepCentro({ municipio: "", direccion: "", distritoBarrio: "Centro", ...PUNTOS.teide }), false);
    assert.equal(L.zbedep.detectarZbedepCentro({ municipio: "Madrid", direccion: "Puerta del Sol", ...PUNTOS.puertaDelSol }), true);
  });

  test("semáforo de plazos: los plazos del Ayuntamiento de Madrid no se aplican fuera de la Comunidad de Madrid", () => {
    assert.equal(L.plazos.motivoPlazo({ ...base }), "via", "sin datos de territorio: comportamiento anterior");
    assert.equal(L.plazos.motivoPlazo({ ...base, municipio: "Madrid", ...PUNTOS.madrid }), "via");
    assert.equal(L.plazos.motivoPlazo({ ...base, municipio: "Alcobendas", latitud: 40.5475, longitud: -3.6419 }), "via");
    for (const [municipio, punto] of [["Valladolid", PUNTOS.valladolid], ["Santa Cruz de Tenerife", PUNTOS.santaCruz], ["Bilbao", PUNTOS.bilbao], ["Toledo", PUNTOS.toledo]]) {
      assert.equal(L.plazos.motivoPlazo({ ...base, municipio, ...punto }, { corteTotal: true, parquePatrimonio: true }), "ninguno", municipio);
    }
    assert.equal(L.plazos.calcularPlazo("ninguno", "2027-05-18", "2027-01-01").estado, "noAplica");
  });

  test("zonas de búsqueda: las comunidades ampliadas no heredan distritos ni municipios de Madrid", () => {
    const zona = L.zonas.resolverZona("unidad:tenerife");
    assert.equal(zona.tipo, "unidad");
    assert.equal(zona.comunidad, "canarias");
    assert.equal(zona.municipioPorDefecto, "Santa Cruz de Tenerife");
    assert.equal(L.zonas.resolverZona("comunidad:pais-vasco").tipo, "comunidad");
    assert.equal(L.zonas.resolverZona("cam").tipo, "cam");
    assert.equal(L.zonas.resolverZona("distrito:Centro").tipo, "distrito");
    // Madrid ya tiene sus zonas propias y un id inventado cae en texto libre.
    assert.equal(L.zonas.resolverZona("comunidad:madrid").tipo, "texto");
    assert.equal(L.zonas.resolverZona("unidad:inventada").tipo, "texto");
    assert.equal(L.zonas.COMUNIDADES_AMPLIADAS.length, 4);
  });
});

// ================================================================ Film Commissions
const NOMBRES_PEDIDOS = {
  madrid: ["Madrid Film Office", "Film Madrid"],
  "castilla-y-leon": ["Castilla y León Film Commission", "Salamanca Film Commission", "Valladolid Film Office", "Segovia Film Office (Prodestur)", "Burgos Film Commission", "Ávila Film Office"],
  "castilla-la-mancha": ["Castilla-La Mancha Film Commission"],
  canarias: ["Canary Islands Film", "Tenerife Film Commission", "Gran Canaria Film Commission", "Lanzarote Film Commission", "Fuerteventura Film Commission", "La Palma Film Commission"],
  "pais-vasco": ["Basque Audiovisual (Euskadi)", "Bilbao Bizkaia Film Commission", "San Sebastián-Gipuzkoa Film Commission", "Vitoria-Gasteiz Film Office (Araba Film Commission)"],
};

describe("Film Commissions: directorio", () => {
  test("incluye todos los organismos pedidos, por comunidad", () => {
    for (const [comunidad, nombres] of Object.entries(NOMBRES_PEDIDOS)) {
      const reales = L.fc.FILM_COMMISSIONS.filter((fc) => fc.comunidad === comunidad).map((fc) => fc.nombre);
      for (const nombre of nombres) assert.ok(reales.includes(nombre), `${comunidad}: falta ${nombre}`);
    }
  });

  test("ids únicos, ámbito válido y cada entrada con territorio, puntos clave y enlace https comprobado", () => {
    const ids = L.fc.FILM_COMMISSIONS.map((fc) => fc.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const fc of L.fc.FILM_COMMISSIONS) {
      assert.ok(["autonomico", "provincial", "insular", "municipal"].includes(fc.ambito), fc.id);
      assert.ok(fc.territorio.length > 3, fc.id);
      assert.ok(fc.puntos.length >= 1, fc.id);
      for (const punto of fc.puntos) {
        assert.ok(L.fc.ETIQUETA_PUNTO[punto.tipo], `${fc.id}: tipo de punto ${punto.tipo}`);
        assert.ok(punto.texto.length > 10, fc.id);
      }
      assert.ok(fc.enlace.url.startsWith("https://"), fc.id);
      assert.doesNotThrow(() => new URL(fc.enlace.url), fc.id);
      assert.ok([200, 302, 403].includes(fc.enlace.http), fc.id);
      assert.ok(L.t.comunidadPorId(fc.comunidad), fc.id);
      if (fc.unidad) assert.equal(L.t.unidadPorId(fc.unidad)?.comunidad, fc.comunidad, `${fc.id}: unidad de otra comunidad`);
      assert.ok(L.fc.ETIQUETA_AMBITO[fc.ambito], fc.id);
    }
  });

  test("los ámbitos tienen sentido: las insulares solo en Canarias, una autonómica por comunidad", () => {
    for (const fc of L.fc.FILM_COMMISSIONS) {
      if (fc.ambito === "insular") assert.equal(fc.comunidad, "canarias", fc.id);
      if (fc.ambito === "insular") assert.equal(L.t.unidadPorId(fc.unidad)?.tipo, "isla", fc.id);
    }
    for (const c of L.t.COMUNIDADES_TERRITORIO) {
      assert.ok(L.fc.FILM_COMMISSIONS.filter((fc) => fc.comunidad === c.id && fc.ambito === "autonomico").length >= 1, c.id);
    }
    assert.equal(L.fc.FILM_COMMISSIONS.filter((fc) => fc.comunidad === "canarias" && fc.ambito === "insular").length, 5);
  });

  test("hay puntos clave de permisos, catálogo e incentivos en el conjunto y cada organismo trae al menos uno", () => {
    const tipos = new Set(L.fc.FILM_COMMISSIONS.flatMap((fc) => fc.puntos.map((p) => p.tipo)));
    for (const tipo of ["permisos", "catalogo", "incentivos"]) assert.ok(tipos.has(tipo), tipo);
  });

  test("agrupado por comunidad en orden, con lo autonómico primero", () => {
    const grupos = L.fc.filmCommissionsPorComunidad();
    assert.deepEqual(grupos.map((g) => g.comunidad.id), ["madrid", "castilla-y-leon", "castilla-la-mancha", "canarias", "pais-vasco"]);
    for (const g of grupos) assert.equal(g.entradas[0].ambito, "autonomico", g.comunidad.id);
  });

  test("sin cifras inventadas: los incentivos citan su fuente y piden confirmar la vigencia", () => {
    for (const fc of L.fc.FILM_COMMISSIONS) {
      for (const punto of fc.puntos.filter((p) => p.tipo === "incentivos" && /\d+\s?%/.test(p.texto))) {
        assert.ok(/según su web|confirma|consulta/i.test(punto.texto), `${fc.id}: porcentaje sin cautela`);
      }
    }
    assert.match(L.fc.FECHA_VERIFICACION_FC, /^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("Film Commissions: enlace contextual desde la ficha", () => {
  const ids = (datos) => L.fc.filmCommissionsDeFicha(datos).map((fc) => fc.id);

  test("Madrid capital: Madrid Film Office primero y luego Film Madrid", () => {
    assert.deepEqual(ids({ municipio: "Madrid", ...PUNTOS.madrid }), ["madrid-film-office", "film-madrid"]);
  });

  test("un municipio de la Comunidad de Madrid ve Film Madrid y, si la tiene, su oficina municipal, nunca la de la capital", () => {
    // Alcobendas tiene oficina de rodajes propia (Mejora 11): va primero, y luego Film Madrid.
    assert.deepEqual(ids({ municipio: "Alcobendas", latitud: 40.5475, longitud: -3.6419 }), ["oficina-alcobendas", "film-madrid"]);
    // Alcorcón no está entre las oficinas municipales del directorio: solo Film Madrid.
    assert.deepEqual(ids({ municipio: "Alcorcón", latitud: 40.3458, longitud: -3.8249 }), ["film-madrid"]);
  });

  test("Valladolid: su oficina y la de Castilla y León, sin otras provincias", () => {
    const r = ids({ municipio: "Valladolid", ...PUNTOS.valladolid });
    assert.equal(r[0], "valladolid-film-office");
    assert.ok(r.includes("castilla-y-leon-film-commission"));
    assert.ok(!r.includes("salamanca-film-commission") && !r.includes("burgos-film-commission"));
  });

  test("Tenerife: Tenerife Film Commission y Canary Islands Film, sin las otras islas", () => {
    const r = ids({ municipio: "Santa Cruz de Tenerife", ...PUNTOS.santaCruz });
    assert.deepEqual(r, ["tenerife-film-commission", "canary-islands-film"]);
  });

  test("Castilla-La Mancha: solo la autonómica (no hay oficinas provinciales verificadas)", () => {
    assert.deepEqual(ids({ municipio: "Toledo", ...PUNTOS.toledo }), ["castilla-la-mancha-film-commission"]);
    assert.deepEqual(ids({ municipio: "Cuenca" }), ["castilla-la-mancha-film-commission"]);
  });

  test("País Vasco: la de su territorio histórico y la autonómica", () => {
    assert.deepEqual(ids({ municipio: "Bilbao", ...PUNTOS.bilbao }), ["bilbao-bizkaia-film-commission", "basque-audiovisual"]);
    assert.equal(ids({ municipio: "Donostia" })[0], "san-sebastian-gipuzkoa-film-commission");
    assert.equal(ids({ municipio: "Vitoria" })[0], "vitoria-gasteiz-film-office");
  });

  test("fuera de las cinco comunidades no se sugiere ninguna", () => {
    assert.deepEqual(ids({ municipio: "Barcelona", ...PUNTOS.barcelona }), []);
    assert.deepEqual(ids({}), []);
  });
});

// ================================================================ Ventanilla ampliada
describe("Ventanilla de Permisos: capitales, islas y organismos de las nuevas comunidades", () => {
  const entrada = (nombre) => L.v.resolverMunicipio(nombre);

  test("capitales de provincia de CyL (9), CLM (5) y País Vasco (3) y capitales de las islas principales", () => {
    const esperadas = {
      "castilla-y-leon": ["Ávila", "Burgos", "León", "Palencia", "Salamanca", "Segovia", "Soria", "Valladolid", "Zamora"],
      "castilla-la-mancha": ["Albacete", "Ciudad Real", "Cuenca", "Guadalajara", "Toledo"],
      canarias: ["Santa Cruz de Tenerife", "Las Palmas de Gran Canaria", "Arrecife", "Puerto del Rosario", "Santa Cruz de La Palma"],
      "pais-vasco": ["Bilbao", "San Sebastián", "Vitoria-Gasteiz"],
    };
    for (const [ccaa, nombres] of Object.entries(esperadas)) {
      for (const nombre of nombres) {
        const e = entrada(nombre);
        assert.ok(e, `falta ${nombre}`);
        assert.equal(e.ccaa, ccaa, nombre);
        assert.equal(e.tipo, "municipio", nombre);
        assert.ok(e.unidad && L.t.unidadPorId(e.unidad), nombre);
      }
    }
  });

  test("alias frecuentes", () => {
    assert.equal(entrada("Donostia")?.id, "donostia-san-sebastian");
    assert.equal(entrada("Vitoria")?.id, "vitoria-gasteiz");
    assert.equal(entrada("Las Palmas")?.id, "las-palmas-de-gran-canaria");
    assert.equal(entrada("Santa Cruz")?.id, "santa-cruz-de-tenerife");
  });

  test("Cabildos, Diputaciones, Costas y Parques Nacionales", () => {
    for (const isla of ["tenerife", "gran-canaria", "lanzarote", "fuerteventura", "la-palma", "la-gomera", "el-hierro"]) {
      const e = L.v.entradaPorId(`cabildo-${isla}`);
      assert.ok(e, `cabildo ${isla}`);
      assert.equal(e.tipo, "organismo");
      assert.equal(e.ccaa, "canarias");
      assert.equal(e.unidad, isla);
    }
    assert.ok(L.v.entradaPorId("diputaciones-castilla-y-leon"));
    assert.ok(L.v.entradaPorId("diputaciones-castilla-la-mancha"));
    for (const t of ["bizkaia", "gipuzkoa", "alava"]) assert.equal(L.v.entradaPorId(`diputacion-foral-${t}`)?.ccaa, "pais-vasco", t);
    assert.equal(L.v.entradaPorId("demarcacion-de-costas")?.tipo, "organismo");
    assert.equal(L.v.entradaPorId("parques-nacionales")?.tipo, "organismo");
    assert.ok(L.v.entradaPorId("junta-castilla-y-leon") && L.v.entradaPorId("junta-castilla-la-mancha") && L.v.entradaPorId("gobierno-de-canarias") && L.v.entradaPorId("gobierno-vasco"));
  });

  test("integridad del catálogo ampliado: ids únicos, comunidad válida, unidad coherente y enlaces https comprobados", () => {
    const ids = L.v.CATALOGO.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length);
    const comunidades = new Set(L.v.COMUNIDADES.map((c) => c.id));
    for (const e of L.v.CATALOGO) {
      assert.ok(comunidades.has(e.ccaa), `${e.id}: comunidad ${e.ccaa}`);
      if (e.unidad) {
        const unidad = L.t.unidadPorId(e.unidad);
        assert.ok(unidad, `${e.id}: unidad ${e.unidad}`);
        if (e.ccaa !== "estatal") assert.equal(unidad.comunidad, e.ccaa, `${e.id}: unidad de otra comunidad`);
      }
      assert.ok(e.organo.length > 10 && e.requisitos.length >= 1 && e.notas.length >= 1, e.id);
      for (const enlace of e.enlaces) {
        assert.ok(enlace.url.startsWith("https://"), `${e.id}: ${enlace.url}`);
        assert.ok([200, 302, 403].includes(enlace.http), `${e.id}: ${enlace.url}`);
      }
    }
  });

  test("honestidad de plazos: solo Madrid capital figura como documentado; las demás, orientativo o genérico", () => {
    const nuevas = L.v.CATALOGO.filter((c) => !["madrid", "estatal"].includes(c.ccaa) || ["demarcacion-de-costas", "parques-nacionales"].includes(c.id));
    assert.ok(nuevas.length >= 40);
    for (const e of nuevas) {
      for (const plazo of [e.plazos.viaPublica, e.plazos.corteOEstacionamiento]) {
        assert.ok(["orientativo", "generico"].includes(plazo.fiabilidad), `${e.id}: ${plazo.fiabilidad}`);
      }
    }
  });

  test("seis grupos en la ventana: Madrid, CyL, CLM, Canarias, País Vasco y estatales", () => {
    assert.deepEqual(L.v.entradasPorComunidad().map((g) => g.comunidad.id), ["madrid", "castilla-y-leon", "castilla-la-mancha", "canarias", "pais-vasco", "estatal"]);
  });

  test("las entradas de Madrid no cambian: ids y plazos documentados de la capital", () => {
    const madrid = L.v.entradaPorId("madrid");
    assert.equal(madrid.plazos.viaPublica.dias, 15);
    assert.equal(madrid.plazos.corteOEstacionamiento.dias, 20);
    assert.equal(madrid.plazos.viaPublica.fiabilidad, "documentado");
    assert.equal(L.v.entradaPorId("alcobendas")?.ccaa, "madrid");
  });

  test("una ficha de Valladolid o de Tenerife propone su organismo y fecha límite", () => {
    for (const nombre of ["Valladolid", "Santa Cruz de Tenerife", "Bilbao"]) {
      const e = entrada(nombre);
      const s = L.v.sugerirTramite(e, { fechaRodaje: "2027-05-18" });
      assert.equal(s.organismo, e.organismoTramite);
      assert.match(s.fechaLimite, /^2027-0[45]-\d\d$/);
      assert.ok(s.fechaLimite < "2027-05-18", nombre);
    }
  });
});

// ================================================================ Privacidad y despliegue (código fuente)
function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = join(RAIZ, dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(join(dir, nombre)));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta).replace(/\\/g, "/"));
  }
  return salida;
}

describe("Film Commissions: solo equipo interno", () => {
  test("solo las importan su ventana, el gestor de permisos y el explorador (nunca cliente, dossier, presentación, API ni acciones)", () => {
    const permitidos = new Set([
      "app/components/FilmCommissions.tsx",
      "app/components/PermisoRodaje.tsx",
      "app/components/ExploradorLocalizaciones.tsx",
      "lib/film-commissions.ts",
    ]);
    const importadores = [...ficherosDe("app"), ...ficherosDe("lib")].filter((f) => /film-commissions|FilmCommissions/.test(fuente(f)));
    for (const f of importadores) assert.ok(permitidos.has(f), `${f} no debería conocer las Film Commissions`);
    for (const prohibido of ["lib/presentacion-cliente.ts", "lib/privacidad.ts", "lib/presentacion-servidor.ts", "app/components/DossierPresentacion.tsx", "app/components/DossierEditorial.tsx", "app/components/MapaLocalizacionesCliente.tsx", "app/components/PresentacionCliente.tsx"]) {
      assert.ok(!/film.?commission/i.test(fuente(prohibido)), prohibido);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.ok(!/film.?commission/i.test(fuente(f)), f);
  });

  test("en el explorador, el menú y la ventana van detrás de ocultarInterno (vista=cliente e invitados)", () => {
    const s = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.ok(/\{modalFilmCommissions && !ocultarInterno &&/.test(s));
    const iMenu = s.indexOf("data-menu-film-commissions");
    assert.ok(iMenu > 0);
    const abre = s.lastIndexOf("{!ocultarInterno && (", iMenu);
    assert.ok(abre > 0 && s.slice(abre, iMenu).includes("Calculadora Logística"), "el elemento del menú comparte el bloque !ocultarInterno de la Calculadora");
    assert.ok(s.slice(abre, iMenu).includes("data-menu-ventanilla"), "junto a la Ventanilla");
  });

  test("el botón contextual vive en el gestor de permisos, que solo se monta fuera de la vista de cliente", () => {
    const p = fuente("app/components/PermisoRodaje.tsx");
    assert.ok(/<BotonFilmCommissions contexto=\{ubicacion\} \/>/.test(p));
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    const i = e.indexOf("<PermisoRodaje");
    assert.ok(i > 0 && /\{!ocultarInterno && \(/.test(e.slice(Math.max(0, i - 200), i)));
  });

  test("los enlaces externos del directorio abren en pestaña nueva sin referrer ni opener", () => {
    const s = fuente("app/components/FilmCommissions.tsx");
    const anclas = s.match(/<a\b[\s\S]*?<\/a>/g) ?? [];
    assert.ok(anclas.length >= 1);
    // Los enlaces mailto: (correo de contacto de una oficina municipal) no abren una web externa.
    for (const a of anclas.filter((ancla) => !/href={`mailto:/.test(ancla))) assert.ok(/target="_blank"/.test(a) && /rel="noopener noreferrer"/.test(a), a.slice(0, 80));
  });
});

describe("territorio en la interfaz y Madrid exclusivo", () => {
  test("el salto rápido del mapa solo existe si se le pasa onTerritorio: la presentación de cliente no lo recibe", () => {
    const m = fuente("app/components/MapaLocalizaciones.tsx");
    assert.ok(/\{onTerritorio && \(/.test(m));
    assert.ok(m.includes("data-mapa-islas") && m.includes("SALTOS_CANARIAS"), "chips de islas de Canarias");
    assert.ok(!/onTerritorio|territorio=/.test(fuente("app/components/PresentacionCliente.tsx")));
  });

  test("el formulario y la captura rápida ocultan ZBEDEP y categoría fiscal fuera de Madrid capital", () => {
    const f = fuente("app/components/ModalFormularioLocalizacion.tsx");
    assert.ok(/\{enMadridCapital && \(\s*<>\s*<Interruptor/.test(f));
    assert.ok(/\{enMadridCapital && <ToggleGrande/.test(f));
    assert.ok(f.includes("SelectorTerritorio"));
    const c = fuente("app/components/CapturaRapida.tsx");
    assert.ok(c.includes("enMadridCapital") && c.includes("SelectorTerritorio"));
    assert.ok(/const enMadrid = enMadridCapital;/.test(c));
  });

  test("el geocodificador no evalúa la normativa de Madrid para un punto de otra comunidad", () => {
    const r = fuente("app/api/geo/resolver/route.ts");
    assert.ok(r.includes("esComunidadDeMadrid"));
    assert.ok(r.includes("territorio:"));
  });

  test("el aviso «Capas de Madrid» y las alertas de entorno siguen condicionadas a Madrid", () => {
    assert.ok(/esMadridCapital\(/.test(fuente("lib/entorno-rodaje.ts")));
    assert.ok(/esComunidadDeMadrid\(/.test(fuente("lib/zbedep.ts")));
    assert.ok(/esComunidadDeMadrid\(/.test(fuente("lib/plazos-tramitacion.ts")));
  });

  test("supabase/sync_schema.sql: sin cambios destructivos ni políticas nuevas, y sigue siendo idempotente", () => {
    const lineas = fuente("supabase/sync_schema.sql").split(/\r?\n/).filter((l) => !l.trim().startsWith("--"));
    const sql = lineas.join("\n").toLowerCase();
    assert.ok(!/\bcreate\s+policy\b/.test(sql), "no crea políticas RLS");
    assert.ok(!/\bdrop\s+(table|column|schema|type|index)\b/.test(sql), "no borra tablas ni columnas");
    assert.ok(!/\btruncate\b/.test(sql) && !/\bdelete\s+from\b/.test(sql), "no borra filas");
    // Toda alteración de columnas es «if not exists»: segura de repetir.
    for (const linea of lineas.filter((l) => /add column/i.test(l))) assert.ok(/if not exists/i.test(linea), linea.trim());
    assert.ok(/enable row level security/i.test(sql) || /row level security/i.test(fuente("supabase/sync_schema.sql")));
  });
});
