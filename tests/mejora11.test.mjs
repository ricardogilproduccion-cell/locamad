// Mejora 11: Film Offices y oficinas municipales de rodaje de la Comunidad de Madrid, enlaces a formularios y sedes electrónicas,
// organismos especiales (titulares singulares), detección inteligente en la ficha y checklist de documentación.
// Lógica pura más comprobaciones sobre el código fuente de privacidad.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora11-"));
  const entrada = join(temporal, "entrada.ts");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as o from "${ruta("oficinas-rodaje-madrid")}";`,
      `export * as fc from "${ruta("film-commissions")}";`,
      `export * as v from "${ruta("ventanilla-permisos")}";`,
      `export * as tr from "${ruta("tramite-permiso")}";`,
      `export * as t from "${ruta("territorio")}";`,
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
function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = join(RAIZ, dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(join(dir, nombre)));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta).replace(/\\/g, "/"));
  }
  return salida;
}

// Orden pedido para el bloque de la Comunidad de Madrid (tras Film Madrid y Madrid Film Office).
const ORDEN = [
  "alcala-de-henares", "aranjuez", "las-rozas", "pozuelo-de-alarcon", "boadilla-del-monte", "colmenar-viejo", "san-lorenzo-de-el-escorial",
  "el-escorial", "chinchon", "patones", "rivas-vaciamadrid", "alcobendas", "getafe", "leganes", "mostoles",
];
const CON_FILM_OFFICE = ["alcala-de-henares", "las-rozas", "alcobendas"];
const HTTP = [200, 302, 403];

describe("oficinas municipales de rodaje de la Comunidad de Madrid", () => {
  test("están las 15 pedidas, en el orden pedido y sin ids repetidos", () => {
    assert.deepEqual(L.o.OFICINAS_RODAJE_MADRID.map((o) => o.id), ORDEN);
    assert.equal(new Set(ORDEN).size, ORDEN.length);
  });

  test("solo Alcalá, Las Rozas y Alcobendas figuran con film office propia; el resto se rotula «Atención a rodajes»", () => {
    for (const o of L.o.OFICINAS_RODAJE_MADRID) {
      assert.equal(o.filmOffice, CON_FILM_OFFICE.includes(o.id), o.id);
      if (o.filmOffice) assert.ok(/Film Office/.test(o.nombreOficina), o.id);
      else assert.ok(o.nombreOficina.startsWith("Atención a rodajes") && !/Film Office/i.test(o.nombreOficina), `${o.id}: sin film office propia no puede llamarse Film Office`);
    }
  });

  test("cada una trae sede electrónica y web oficiales (https, código HTTP registrado), contacto y antelación", () => {
    for (const o of L.o.OFICINAS_RODAJE_MADRID) {
      for (const enlace of [o.sede, o.web, o.atencion, o.normativa].filter(Boolean)) {
        assert.equal(new URL(enlace.url).protocol, "https:", `${o.id}: ${enlace.url}`);
        assert.ok(HTTP.includes(enlace.http), `${o.id}: ${enlace.url}`);
        assert.ok(!/google\.|bing\./.test(new URL(enlace.url).hostname), o.id);
      }
      assert.ok(o.telefono.length > 5 && o.departamento.length > 3 && o.antelacion.length > 5 && o.como.length > 10, o.id);
      if (o.email) assert.ok(/^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(o.email), `${o.id}: ${o.email}`);
    }
  });

  test("los datos publicados se respetan tal cual (sin plazos inventados)", () => {
    const por = (id) => L.o.oficinaMadridPorId(id);
    assert.match(por("las-rozas").antelacion, /10 días hábiles/);
    assert.match(por("alcobendas").antelacion, /48 horas/);
    assert.match(por("pozuelo-de-alarcon").antelacion, /15 días hábiles/);
    assert.match(por("chinchon").antelacion, /10 días/);
    assert.match(por("mostoles").antelacion, /un mes/);
    assert.equal(por("rivas-vaciamadrid").email, undefined, "Rivas no publica correo: no se inventa");
    assert.ok(por("las-rozas").normativa?.url.includes("bocm.es"));
  });
});

describe("directorio de Film Commissions: Madrid con oficinas municipales", () => {
  const grupoMadrid = () => L.fc.filmCommissionsPorComunidad().find((g) => g.comunidad.id === "madrid");

  test("tras Film Madrid y Madrid Film Office vienen las 15 oficinas, en el orden pedido", () => {
    const ids = grupoMadrid().entradas.map((e) => e.id);
    assert.deepEqual(ids.slice(0, 2), ["film-madrid", "madrid-film-office"]);
    assert.deepEqual(ids.slice(2), ORDEN.map((id) => `oficina-${id}`));
  });

  test("cada oficina municipal muestra dos acciones distintas: Film Office / Atención y Formulario / Sede de Permisos", () => {
    const municipales = grupoMadrid().entradas.filter((e) => e.municipios);
    assert.equal(municipales.length, 15);
    for (const fc of municipales) {
      assert.equal(fc.ambito, "municipal");
      assert.equal(typeof fc.filmOffice, "boolean", fc.id);
      assert.ok(fc.enlace.url.startsWith("https://") && HTTP.includes(fc.enlace.http), fc.id);
      assert.ok(fc.permisos.url.startsWith("https://") && HTTP.includes(fc.permisos.http), fc.id);
      assert.notEqual(fc.permisos.url, fc.enlace.url, `${fc.id}: las dos acciones no pueden ser el mismo enlace`);
      assert.ok(fc.contacto.telefono && fc.contacto.departamento, fc.id);
      assert.equal(fc.filmOffice, CON_FILM_OFFICE.includes(fc.id.replace("oficina-", "")));
    }
    const madrid = L.fc.filmCommissionPorId("madrid-film-office");
    assert.equal(madrid.filmOffice, true);
    assert.equal(new URL(madrid.permisos.url).hostname, "sede.madrid.es");
    assert.equal(L.fc.filmCommissionPorId("film-madrid").permisos, undefined, "Film Madrid orienta, no tramita");
  });

  const ids = (datos) => L.fc.filmCommissionsDeFicha(datos).map((e) => e.id);

  test("una ficha ve la oficina de su municipio antes que Film Madrid, y nunca las de otros municipios ni la de la capital", () => {
    assert.deepEqual(ids({ municipio: "Las Rozas de Madrid", latitud: 40.4929, longitud: -3.8738 }), ["oficina-las-rozas", "film-madrid"]);
    assert.deepEqual(ids({ municipio: "Alcalá de Henares", latitud: 40.482, longitud: -3.3635 }), ["oficina-alcala-de-henares", "film-madrid"]);
    assert.deepEqual(ids({ municipio: "Alcorcón", latitud: 40.3458, longitud: -3.8249 }), ["film-madrid"]);
    assert.deepEqual(ids({ municipio: "Madrid", latitud: 40.4168, longitud: -3.7038 }), ["madrid-film-office", "film-madrid"]);
  });

  test("el municipio también se reconoce por la dirección y El Escorial no se confunde con San Lorenzo", () => {
    assert.deepEqual(ids({ municipio: "Madrid", direccion: "Calle Mayor, 4, Pozuelo de Alarcón, Madrid", latitud: 40.4358, longitud: -3.8139 }), ["oficina-pozuelo-de-alarcon", "film-madrid"]);
    assert.ok(ids({ municipio: "El Escorial", latitud: 40.5744, longitud: -4.1292 }).includes("oficina-el-escorial"));
    assert.ok(!ids({ municipio: "El Escorial", latitud: 40.5744, longitud: -4.1292 }).includes("oficina-san-lorenzo-de-el-escorial"));
    assert.ok(ids({ municipio: "San Lorenzo del Escorial", latitud: 40.5882, longitud: -4.1469 }).includes("oficina-san-lorenzo-de-el-escorial"));
  });

  test("las demás comunidades no cambian", () => {
    assert.deepEqual(ids({ municipio: "Valladolid", latitud: 41.6523, longitud: -4.7245 })[0], "valladolid-film-office");
    assert.ok(L.fc.FILM_COMMISSIONS.filter((f) => f.comunidad !== "madrid").every((f) => !f.municipios && !f.permisos));
  });
});

describe("Ventanilla de Permisos: municipios de Madrid con sede y oficina", () => {
  test("cada municipio pedido enlaza su sede electrónica (Formulario / Sede de Permisos) con los datos compartidos", () => {
    for (const id of ORDEN) {
      const entrada = L.v.entradaPorId(id);
      const oficina = L.o.oficinaMadridPorId(id);
      assert.ok(entrada, id);
      const accesos = L.v.accesosDeEntrada(entrada);
      assert.equal(accesos.sede?.url, oficina.sede.url, id);
      assert.equal(accesos.sede?.tipo, "sede");
      assert.equal(Boolean(accesos.filmOffice?.propia), oficina.filmOffice, `${id}: la film office solo es propia donde existe`);
      if (!oficina.filmOffice) assert.ok(accesos.filmOffice && !accesos.filmOffice.propia, `${id}: se ofrece la web municipal como atención a rodajes`);
      assert.equal(accesos.contacto?.telefono, oficina.telefono, id);
      assert.equal(entrada.atencion.filmOffice, oficina.filmOffice);
      // Los plazos propios siguen siendo genéricos: lo que publica el Ayuntamiento va en las notas, no se convierte en plazo.
      assert.equal(entrada.plazos.viaPublica.fiabilidad, "generico", id);
      assert.ok(entrada.notas.some((n) => n.startsWith("Plazo que publica el Ayuntamiento")), id);
    }
  });

  test("Madrid capital y las capitales de otras comunidades también exponen sus dos accesos", () => {
    const madrid = L.v.accesosDeEntrada(L.v.entradaPorId("madrid"));
    assert.equal(madrid.filmOffice?.url, "https://madridfilmoffice.com");
    assert.equal(madrid.sede?.url, "https://sede.madrid.es");
    const salamanca = L.v.accesosDeEntrada(L.v.entradaPorId("salamanca"));
    assert.ok(salamanca.filmOffice?.propia);
    assert.equal(salamanca.sede, null, "sin sede comprobada no se inventa: la interfaz ofrece la búsqueda");
  });

  test("los municipios con servicio de rodajes no pierden el resto de la ficha (ids, alias y resolución)", () => {
    assert.equal(L.v.resolverMunicipio("Rivas Vaciamadrid")?.id, "rivas-vaciamadrid");
    assert.equal(L.v.resolverMunicipio("Pozuelo")?.id, "pozuelo-de-alarcon");
    assert.equal(L.v.resolverMunicipio("Escorial")?.id, "el-escorial");
    assert.equal(L.v.resolverMunicipio("Patones de Arriba")?.id, "patones");
    assert.equal(L.v.resolverMunicipio("Madrid", "Calle Mayor, 4, Alcobendas, Madrid")?.id, "alcobendas");
  });
});

describe("Organismos Especiales y Titulares Singulares", () => {
  const TITULARES = ["patrimonio", "ferroviario", "metro", "aeropuerto", "naturaleza", "costas", "cuencas"];

  test("hay un grupo por tipo de titular, con todos los organismos pedidos", () => {
    const grupos = L.v.organismosEspeciales();
    assert.deepEqual(grupos.map((g) => g.titular), TITULARES);
    const ids = grupos.flatMap((g) => g.entradas.map((e) => e.id));
    for (const id of [
      "patrimonio-nacional", "adif", "metro-de-madrid", "aena", "parques-nacionales", "demarcacion-de-costas",
      "confederacion-hidrografica-del-tajo", "confederacion-hidrografica-del-duero", "confederacion-hidrografica-del-guadiana",
      "confederacion-hidrografica-del-ebro", "confederacion-hidrografica-del-cantabrico",
    ]) assert.ok(ids.includes(id), id);
    assert.equal(L.v.COMUNIDADES.find((c) => c.id === "estatal").nombre, "Organismos Especiales y Titulares Singulares");
  });

  test("Patrimonio Nacional enlaza su portal de rodajes y su contacto audiovisual; Parques Nacionales los 8 espacios pedidos", () => {
    const pn = L.v.entradaPorId("patrimonio-nacional");
    assert.ok(pn.enlaces.some((e) => e.tipo === "rodajes" && e.url === "https://www.patrimonionacional.es/rodajes-en-espacios-de-patrimonio-nacional"));
    assert.ok(pn.notas.some((n) => n.includes("comunicacion@patrimonionacional.es")));
    for (const sitio of ["Palacio Real", "El Pardo", "Aranjuez", "San Lorenzo de El Escorial", "La Granja"]) assert.ok(pn.notas.some((n) => n.includes(sitio)), sitio);
    const parques = L.v.entradaPorId("parques-nacionales").enlaces.map((e) => e.etiqueta).join("|");
    for (const parque of ["Guadarrama", "Picos de Europa", "Teide", "Timanfaya", "Garajonay", "Tablas de Daimiel", "Cabañeros", "Urdaibai"]) assert.ok(parques.includes(parque), parque);
    assert.ok(L.v.entradaPorId("adif").enlaces.some((e) => e.url.includes("renfe.com")), "ADIF / Renfe");
    assert.ok(L.v.entradaPorId("metro-de-madrid").enlaces.some((e) => e.url.includes("crtm.es")), "Metro / CRTM");
    assert.equal(L.v.entradaPorId("aena").enlaces[0].url, "https://www.aena.es");
    assert.match(L.v.entradaPorId("demarcacion-de-costas").organo, /Dirección General de la Costa y el Mar/);
    for (const cuenca of ["Tajo", "Duero", "Guadiana", "Ebro", "Cantábrico"]) assert.ok(L.v.CATALOGO.some((e) => e.nombre === `Confederación Hidrográfica del ${cuenca}`), cuenca);
  });

  test("todos los enlaces son https, no son buscadores y llevan el código HTTP comprobado; los plazos no se presentan como documentados sin fuente", () => {
    for (const entrada of L.v.CATALOGO.filter((e) => e.titular)) {
      for (const enlace of entrada.enlaces) {
        assert.equal(new URL(enlace.url).protocol, "https:", enlace.url);
        assert.ok(HTTP.includes(enlace.http), enlace.url);
        assert.ok(!/google\.|bing\./.test(new URL(enlace.url).hostname), enlace.url);
      }
      assert.ok(entrada.organismoTramite, entrada.id);
      if (entrada.id !== "confederacion-hidrografica-del-tajo" && entrada.id !== "metro-de-madrid") {
        assert.ok(Object.values(entrada.plazos).every((p) => p.fiabilidad === "orientativo" || p.fiabilidad === "documentado"), entrada.id);
      }
    }
    // Ninguna de las URLs descartadas (páginas que devuelven un error con código 200) aparece en el catálogo.
    const todas = L.v.CATALOGO.flatMap((e) => e.enlaces.map((x) => x.url));
    assert.ok(!todas.some((url) => /metromadrid\.es\/es\/rodajes|parques-nacionales\/picos-de-europa\.html|chcantabrico|parquenacionalpicosdeeuropa/.test(url)));
  });

  test("los organismos admitidos por el selector incluyen transporte y naturaleza, y cada especial usa uno válido", () => {
    const validos = new Set(L.tr.ORGANISMOS_TRAMITE.map((o) => o.id));
    assert.ok(validos.has("transporte") && validos.has("naturaleza"));
    for (const e of L.v.CATALOGO) assert.ok(validos.has(e.organismoTramite), e.id);
    assert.equal(L.v.entradaPorId("patrimonio-nacional").organismoTramite, "patrimonio");
    assert.equal(L.v.entradaPorId("aena").organismoTramite, "transporte");
    assert.equal(L.v.entradaPorId("demarcacion-de-costas").organismoTramite, "naturaleza");
  });
});

describe("detección inteligente de organismos especiales", () => {
  const titulares = (opciones) => L.v.organismosEspecialesSugeridos(opciones).map((s) => s.titular);

  test("patrimonio histórico y reales sitios → Patrimonio Nacional", () => {
    const r = L.v.organismosEspecialesSugeridos({ texto: "Palacio Real de Aranjuez, jardín histórico" });
    assert.deepEqual(r.map((s) => s.titular), ["patrimonio"]);
    assert.equal(r[0].entradas[0].id, "patrimonio-nacional");
    assert.equal(r[0].origen, "ficha");
    assert.equal(r[0].palabra, "palacio real");
    assert.ok(titulares({ texto: "Real Monasterio de El Escorial" }).includes("patrimonio"));
  });

  test("estaciones, metro, aeropuerto, parque natural, río o embalse y costa o playa", () => {
    assert.ok(titulares({ texto: "Estación de Atocha, andén 3" }).includes("ferroviario"));
    assert.ok(titulares({ texto: "Cercanías, estación de tren de Aranjuez" }).includes("ferroviario"));
    assert.ok(titulares({ texto: "Estación de Metro de Chamberí", comunidad: "madrid" }).includes("metro"));
    assert.ok(titulares({ texto: "Terminal 4 del Aeropuerto Adolfo Suárez Madrid-Barajas" }).includes("aeropuerto"));
    assert.ok(titulares({ texto: "Helipuerto del hospital" }).includes("aeropuerto"));
    assert.deepEqual(titulares({ texto: "Parque Nacional de la Sierra de Guadarrama" }), ["naturaleza"]);
    assert.ok(titulares({ texto: "Embalse de El Atazar", unidad: "madrid" }).includes("cuencas"));
    // La palabra detectada se cita con sus acentos tal como se escribió en la ficha.
    assert.equal(L.v.organismosEspecialesSugeridos({ texto: "Escena junto al río Henares" })[0].palabra, "río");
    assert.equal(L.v.organismosEspecialesSugeridos({ texto: "Estación de Chamartín" })[0].palabra, "estación de chamartín");
    assert.ok(titulares({ texto: "Playa de Las Canteras" }).includes("costas"));
    assert.ok(titulares({ texto: "Acantilado y faro" }).includes("costas"));
  });

  test("un texto corriente no dispara sugerencias (metros, calles, etc.)", () => {
    assert.deepEqual(titulares({ texto: "Nave industrial de 800 metros cuadrados, Calle de la Estación" }), []);
    assert.deepEqual(titulares({ texto: "" }), []);
    assert.deepEqual(titulares({}), []);
  });

  test("ríos y embalses sugieren la Confederación de su provincia, y en Canarias ninguna", () => {
    const ent = (opciones) => L.v.organismosEspecialesSugeridos(opciones).find((s) => s.titular === "cuencas")?.entradas.map((e) => e.id);
    assert.deepEqual(ent({ texto: "río Tajo", unidad: "toledo" }), ["confederacion-hidrografica-del-tajo"]);
    assert.deepEqual(ent({ texto: "río Duero", unidad: "valladolid" }), ["confederacion-hidrografica-del-duero"]);
    assert.deepEqual(ent({ texto: "embalse", unidad: "ciudad-real" }), ["confederacion-hidrografica-del-guadiana"]);
    assert.deepEqual(ent({ texto: "ría", unidad: "bizkaia" }), undefined, "«ría» no es un río detectado: no se adivina");
    assert.deepEqual(ent({ texto: "río Nervión", unidad: "bizkaia" }), ["confederacion-hidrografica-del-cantabrico"]);
    assert.deepEqual([...ent({ texto: "río", unidad: "alava" })].sort(), ["confederacion-hidrografica-del-cantabrico", "confederacion-hidrografica-del-ebro"]);
    assert.equal(ent({ texto: "embalse", unidad: "tenerife" }), undefined);
    assert.equal(ent({ texto: "embalse" }).length, 5, "sin territorio se ofrecen todas");
  });

  test("Metro de Madrid solo se sugiere en la Comunidad de Madrid", () => {
    assert.ok(titulares({ texto: "estación de metro", comunidad: "madrid" }).includes("metro"));
    assert.ok(!titulares({ texto: "estación de metro", comunidad: "pais-vasco" }).includes("metro"));
    assert.ok(!titulares({ organismoElegido: "transporte", comunidad: "canarias" }).includes("metro"));
  });

  test("elegir el tipo de organismo en el selector sugiere sus titulares", () => {
    assert.deepEqual(titulares({ organismoElegido: "patrimonio" }), ["patrimonio"]);
    assert.deepEqual(titulares({ organismoElegido: "transporte", comunidad: "madrid" }), ["ferroviario", "metro", "aeropuerto"]);
    assert.deepEqual(titulares({ organismoElegido: "naturaleza", unidad: "madrid" }), ["naturaleza", "costas", "cuencas"]);
    assert.deepEqual(titulares({ organismoElegido: "ayuntamiento" }), []);
    const r = L.v.organismosEspecialesSugeridos({ organismoElegido: "patrimonio" });
    assert.equal(r[0].origen, "selector");
    // Lo detectado en la ficha manda sobre el selector.
    assert.equal(L.v.organismosEspecialesSugeridos({ texto: "Palacio Real", organismoElegido: "patrimonio" })[0].origen, "ficha");
  });

  test("cada sugerencia trae un enlace directo de solicitud", () => {
    for (const titular of ["patrimonio", "ferroviario", "metro", "aeropuerto", "naturaleza", "costas", "cuencas"]) {
      const s = L.v.organismosEspecialesSugeridos({ organismoElegido: { patrimonio: "patrimonio", ferroviario: "transporte", metro: "transporte", aeropuerto: "transporte", naturaleza: "naturaleza", costas: "naturaleza", cuencas: "naturaleza" }[titular], comunidad: "madrid", unidad: "madrid" }).find((x) => x.titular === titular);
      assert.ok(s, titular);
      for (const entrada of s.entradas) assert.ok(L.v.enlaceSolicitud(entrada)?.url.startsWith("https://"), entrada.id);
    }
    assert.equal(L.v.enlaceSolicitud(L.v.entradaPorId("patrimonio-nacional")).tipo, "rodajes");
  });
});

describe("checklist de documentación habitual", () => {
  test("los cinco documentos pedidos, en orden", () => {
    assert.deepEqual(L.tr.DOCUMENTOS_TRAMITE.map((d) => d.etiqueta), [
      "Memoria descriptiva y plan de rodaje",
      "Seguro de Responsabilidad Civil y recibo al corriente",
      "Plano acotado de ocupación / reserva de estacionamiento",
      "Escrituras/poderes o DNI del solicitante",
      "Justificante de autoliquidación de tasa",
    ]);
  });

  test("se guarda dentro del trámite existente: ids conocidos, sin repetir y en el orden del checklist", () => {
    assert.deepEqual(L.tr.leerTramite({ documentos: ["tasa", "memoria", "memoria", "inventado", 3] }).documentos, ["memoria", "tasa"]);
    assert.deepEqual(L.tr.leerTramite({ documentos: [] }), {});
    assert.deepEqual(L.tr.leerTramite({ documentos: "memoria" }), {});
    let t = L.tr.conDocumento(undefined, "seguro", true);
    t = L.tr.conDocumento(t, "memoria", true);
    assert.deepEqual(t.documentos, ["memoria", "seguro"]);
    assert.deepEqual(L.tr.conDocumento(t, "memoria", false).documentos, ["seguro"]);
    assert.deepEqual(L.tr.conDocumento(L.tr.conDocumento(t, "memoria", false), "seguro", false), {});
  });

  test("marcar documentos no cuenta como iniciar el trámite ni genera avisos, y conserva el resto del trámite", () => {
    const solo = L.tr.conDocumento(undefined, "plano", true);
    assert.equal(L.tr.hayTramite(solo), false);
    assert.equal(L.tr.evaluarTramite(solo).nivel, "sin_datos");
    const con = L.tr.conDocumento({ organismo: "ayuntamiento", estado: "presentado", expediente: "EXP-1" }, "identidad", true);
    assert.deepEqual(con, { organismo: "ayuntamiento", estado: "presentado", expediente: "EXP-1", documentos: ["identidad"] });
    assert.equal(L.tr.hayTramite(con), true);
    // Un cambio de organismo posterior no borra los documentos.
    assert.deepEqual(L.tr.conTramite(con, { organismo: "patrimonio" }).documentos, ["identidad"]);
  });
});

describe("Mejora 11: solo equipo interno y sin tocar Supabase", () => {
  test("los módulos nuevos solo los importan los ficheros esperados (nunca cliente, dossier, presentación, API ni acciones)", () => {
    const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
    const oficinas = todos.filter((f) => /oficinas-rodaje-madrid/.test(fuente(f)));
    assert.deepEqual(oficinas.sort(), ["lib/film-commissions.ts", "lib/ventanilla-permisos.ts"]);
    const checklist = todos.filter((f) => /ChecklistDocumentacion/.test(fuente(f)));
    assert.deepEqual(checklist.sort(), ["app/components/ChecklistDocumentacion.tsx", "app/components/PermisoRodaje.tsx", "app/components/VentanillaPermisos.tsx"]);
    for (const prohibido of [
      "lib/presentacion-cliente.ts", "lib/privacidad.ts", "lib/presentacion-servidor.ts", "app/components/DossierPresentacion.tsx",
      "app/components/DossierEditorial.tsx", "app/components/MapaLocalizacionesCliente.tsx", "app/components/PresentacionCliente.tsx",
    ]) {
      assert.ok(!/oficinas-rodaje|ChecklistDocumentacion|organismosEspeciales|accesosDeEntrada|Titulares Singulares/.test(fuente(prohibido)), prohibido);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.ok(!/oficinas-rodaje|ChecklistDocumentacion|organismosEspeciales/.test(fuente(f)), f);
  });

  test("la detección y los accesos de la ficha viven en el gestor de permisos, que solo se monta fuera de la vista de cliente", () => {
    const p = fuente("app/components/PermisoRodaje.tsx");
    assert.ok(p.includes("organismosEspecialesSugeridos") && p.includes("data-permisos-accesos") && p.includes("data-organismo-sugerido"));
    assert.ok(p.includes("<ChecklistDocumentacion"));
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    const i = e.indexOf("<PermisoRodaje");
    assert.ok(i > 0 && /\{!ocultarInterno && \(/.test(e.slice(Math.max(0, i - 200), i)));
    assert.ok(e.slice(i, i + 1800).includes("textoFicha"), "el explorador pasa título, tipo de espacio y notas de la ficha");
  });

  test("todos los enlaces externos de la interfaz abren en pestaña nueva sin referrer ni opener", () => {
    for (const ruta of ["app/components/VentanillaPermisos.tsx", "app/components/PermisoRodaje.tsx", "app/components/FilmCommissions.tsx"]) {
      const s = fuente(ruta);
      const anclas = (s.match(/<a\b[\s\S]*?<\/a>/g) ?? []).filter((a) => !/mailto:/.test(a));
      assert.ok(anclas.length >= 2, ruta);
      for (const a of anclas) assert.ok(/target="_blank"/.test(a) && /rel="noopener noreferrer"/.test(a), `${ruta}: ${a.slice(0, 90)}`);
    }
  });

  test("el esquema de Supabase y las políticas RLS no se tocan: sin DDL nuevo para esta mejora", () => {
    const sql = fuente("supabase/sync_schema.sql");
    assert.ok(!/oficinas.rodaje|titular.singular|DOCUMENTOS_TRAMITE/i.test(sql));
    for (const nuevo of ["lib/oficinas-rodaje-madrid.ts", "app/components/ChecklistDocumentacion.tsx"]) assert.ok(!/supabase|createClient/i.test(fuente(nuevo)), nuevo);
  });

  test("los textos nuevos de la interfaz tienen su traducción", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of [
      "Film Office / Atención a rodajes", "Formulario / Sede Electrónica de Permisos", "Sin film office municipal propia", "Organismos Especiales y Titulares Singulares",
      "Checklist de documentación", "Organismo especial sugerido", "Memoria descriptiva y plan de rodaje", "Justificante de autoliquidación de tasa", "Transporte (ADIF, Metro, AENA)",
    ]) assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
  });
});
