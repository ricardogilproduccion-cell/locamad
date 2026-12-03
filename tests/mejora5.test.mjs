// Scouting de campo, galería pro y Tech Scout: lógica pura y, sobre todo, que lo interno no salga del equipo de gestión.
// Los módulos reales de lib/ se empaquetan con esbuild y se ejecutan tal cual.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L; // módulos de lib/

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora5-"));
  const entrada = join(temporal, "entrada.ts");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as etiquetas from "${ruta("etiquetas-foto")}";`,
      `export * as tech from "${ruta("tech-scout")}";`,
      `export * as campo from "${ruta("captura-campo")}";`,
      `export * as privacidad from "${ruta("privacidad")}";`,
      `export * as presentacion from "${ruta("presentacion-cliente")}";`,
      `export * as pies from "${ruta("pies-foto")}";`,
      `export * as supabaseMapeo from "${ruta("supabase-mapeo")}";`,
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
    external: ["@prisma/client", "@supabase/supabase-js"],
  });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const FOTO_A = "https://ejemplo.supabase.co/storage/v1/object/public/locamad-photos/fotos/a.jpg";
const FOTO_B = "https://ejemplo.supabase.co/storage/v1/object/public/locamad-photos/fotos/b.jpg";
const FOTO_C = "https://ejemplo.supabase.co/storage/v1/object/public/locamad-photos/fotos/c.jpg";

describe("etiquetas de toma", () => {
  test("alternar marca, desmarca y mantiene el orden del catálogo", () => {
    let mapa = L.etiquetas.alternarEtiqueta({}, FOTO_A, "noche");
    mapa = L.etiquetas.alternarEtiqueta(mapa, FOTO_A, "exterior");
    assert.deepEqual(L.etiquetas.etiquetasDe(mapa, FOTO_A), ["exterior", "noche"]);
    mapa = L.etiquetas.alternarEtiqueta(mapa, FOTO_A, "noche");
    assert.deepEqual(L.etiquetas.etiquetasDe(mapa, FOTO_A), ["exterior"]);
    mapa = L.etiquetas.alternarEtiqueta(mapa, FOTO_A, "exterior");
    assert.deepEqual(mapa, {}, "sin etiquetas no queda ninguna clave");
  });

  test("Día y Noche son excluyentes", () => {
    let mapa = L.etiquetas.alternarEtiqueta({}, FOTO_A, "dia");
    mapa = L.etiquetas.alternarEtiqueta(mapa, FOTO_A, "noche");
    assert.deepEqual(L.etiquetas.etiquetasDe(mapa, FOTO_A), ["noche"]);
  });

  test("una etiqueta desconocida se ignora", () => {
    assert.deepEqual(L.etiquetas.alternarEtiqueta({}, FOTO_A, "inventada"), {});
    assert.deepEqual(L.etiquetas.leerEtiquetas({ x: ["inventada", "dia"], y: "no-lista", z: [] }), { x: ["dia"] });
    assert.deepEqual(L.etiquetas.leerEtiquetas("texto"), {});
  });

  test("sobreviven al reordenar (van ligadas a la foto) y se podan al borrar", () => {
    const mapa = L.etiquetas.alternarEtiqueta(L.etiquetas.alternarEtiqueta({}, FOTO_A, "dia"), FOTO_B, "interior");
    // Reordenar no cambia nada: la clave es la foto, no su posición.
    assert.deepEqual(L.etiquetas.etiquetasDe(mapa, FOTO_B), ["interior"]);
    const podado = L.etiquetas.podarEtiquetas(mapa, [FOTO_B]);
    assert.deepEqual(Object.keys(podado), [L.pies.claveFoto(FOTO_B)]);
  });

  test("al subir una foto (data → URL) sus etiquetas la acompañan", () => {
    const local = "data:image/jpeg;base64,AAAA";
    const mapa = L.etiquetas.alternarEtiqueta({}, local, "contraplano");
    const migrado = L.etiquetas.migrarEtiquetas(mapa, [local], [FOTO_A]);
    assert.deepEqual(L.etiquetas.etiquetasDe(migrado, FOTO_A), ["contraplano"]);
    assert.deepEqual(L.etiquetas.etiquetasDe(migrado, local), []);
  });

  test("«Acceso / Base» no es público", () => {
    const mapa = { [L.pies.claveFoto(FOTO_A)]: ["exterior", "acceso", "dia"], [L.pies.claveFoto(FOTO_B)]: ["acceso"] };
    const publicas = L.etiquetas.etiquetasPublicas(mapa);
    assert.deepEqual(publicas[L.pies.claveFoto(FOTO_A)], ["exterior", "dia"]);
    assert.equal(L.pies.claveFoto(FOTO_B) in publicas, false);
  });

  test("las leyendas anteponen las etiquetas al pie y el comparador encuentra día y noche", () => {
    const pies = { [L.pies.claveFoto(FOTO_A)]: "Fachada" };
    let mapa = L.etiquetas.alternarEtiqueta({}, FOTO_A, "exterior");
    mapa = L.etiquetas.alternarEtiqueta(mapa, FOTO_B, "noche");
    const leyendas = L.etiquetas.leyendasFotos([FOTO_A, FOTO_B, FOTO_C], pies, mapa);
    assert.equal(leyendas[L.pies.claveFoto(FOTO_A)], "Exterior · Fachada");
    assert.equal(leyendas[L.pies.claveFoto(FOTO_B)], "Noche");
    assert.equal(L.pies.claveFoto(FOTO_C) in leyendas, false);
    assert.equal(L.etiquetas.fotoConEtiqueta([FOTO_A, FOTO_B], mapa, "noche"), FOTO_B);
    assert.equal(L.etiquetas.fotoConEtiqueta([FOTO_A, FOTO_B], mapa, "dia"), null);
  });
});

describe("Tech Scout", () => {
  test("las notas por departamento solo admiten departamentos conocidos y texto no vacío", () => {
    const notas = L.tech.leerNotasDepartamento({ direccion: "Plano secuencia", arte: "  ", intruso: "x", produccion: 5 });
    assert.deepEqual(notas, { direccion: "Plano secuencia" });
    assert.deepEqual(L.tech.conNotaDepartamento(notas, "arte", "Quitar bolardos"), { direccion: "Plano secuencia", arte: "Quitar bolardos" });
    assert.deepEqual(L.tech.conNotaDepartamento(notas, "direccion", ""), {});
    assert.equal(L.tech.leerNotasDepartamento({ arte: "a".repeat(2000) }).arte.length, L.tech.MAX_NOTA_DEPARTAMENTO);
  });

  test("el checklist de viabilidad resume su estado", () => {
    assert.equal(L.tech.resumenViabilidad(undefined).nivel, "neutro");
    let t = L.tech.conCheck(undefined, "camiones", "ok");
    t = L.tech.conCheck(t, "corriente", "ok");
    t = L.tech.conCheck(t, "ruido", "ok");
    assert.equal(L.tech.resumenViabilidad(t).nivel, "ambar", "falta valorar el permiso");
    t = L.tech.conCheck(t, "permiso", "ok");
    assert.equal(L.tech.resumenViabilidad(t).nivel, "verde");
    t = L.tech.conCheck(t, "ruido", "no");
    assert.equal(L.tech.resumenViabilidad(t).nivel, "rojo");
    // Pulsar el estado ya marcado lo quita.
    assert.equal(L.tech.leerTechScout(L.tech.conCheck(t, "ruido", "no")).checks.ruido, undefined);
  });

  test("el tipo de permiso solo admite los conocidos", () => {
    assert.equal(L.tech.leerTechScout(L.tech.conPermisoTipo(undefined, "municipal")).permisoTipo, "municipal");
    assert.equal(L.tech.leerTechScout(L.tech.conPermisoTipo({ checks: {}, permisoTipo: "municipal" }, "inventado")).permisoTipo, undefined);
    assert.deepEqual(L.tech.leerTechScout({ checks: { ruido: "quizá", camiones: "ok" } }).checks, { camiones: "ok" });
  });

  test("un sub-set hereda emplazamiento y logística base, pero no lo que pertenece al decorado", () => {
    const origen = {
      id: "loc-1", nombre: "Palacio", tipoEspacio: "Edificio histórico", estilo: "Barroco", direccion: "Calle Mayor 1", municipio: "Madrid",
      distritoBarrio: "Centro", latitud: 40.4155, longitud: -3.7074, potenciaElectricaKw: 50, galiboCamionesM: 4.5, espacioBaseProd: true,
      tomaAgua: true, esZbedepCentro: true, orientacionLuz: "Sur",
    };
    const gestion = {
      contacto: "Ana Pérez", telefono: "600123123", email: "ana@ejemplo.es", tarifaRodaje: "4500", seguro: "1.200.000 €", permisoEstado: "APROBADO",
      permisoNota: "interna", notasNegociacion: "no pasar de 4000", condicionesAcceso: "llaves con el conserje", piesFoto: { x: "pie" },
      etiquetasFoto: { x: ["dia"] }, anotaciones: { x: [] }, notaArte: "nota", notasDepartamento: { arte: "secreto" },
      techScout: { checks: { ruido: "no" } }, checklist: ["gaffer"], verificacion: "verificado",
      cargaDescarga: "Puerta lateral", vehiculosTecnicos: "2 tráileres", parkingBase: "Plaza de Oriente", camionesOk: true, corrienteDisponible: true,
      silencioControlable: false, accesoCarga: true, ambito: "Interior", categoriaFiscal: 1, entorno: "Casco histórico",
    };
    const { datos, gestion: heredada } = L.tech.construirSubset(origen, gestion, "  Palacio · Salón del trono  ", "data:image/svg+xml,relleno");
    assert.equal(datos.nombre, "Palacio · Salón del trono");
    assert.equal(datos.direccion, origen.direccion);
    assert.equal(datos.latitud, origen.latitud);
    assert.equal(datos.potenciaElectricaKw, 50);
    assert.equal(datos.galiboCamionesM, 4.5);
    assert.deepEqual(datos.fotos, ["data:image/svg+xml,relleno"], "no se copian las fotos");
    assert.equal(heredada.cargaDescarga, "Puerta lateral");
    assert.equal(heredada.parkingBase, "Plaza de Oriente");
    assert.equal(heredada.camionesOk, true);
    assert.equal(heredada.subsetDe, "loc-1");
    assert.equal(heredada.verificacion, "estimado");
    const texto = JSON.stringify({ datos, heredada });
    for (const privado of ["Ana Pérez", "600123123", "ana@ejemplo.es", "4500", "1.200.000", "APROBADO", "no pasar de 4000", "conserje", "secreto", "pie", "gaffer"]) {
      assert.equal(texto.includes(privado), false, `el sub-set no debe heredar «${privado}»`);
    }
    // Sin nombre se propone uno a partir del original.
    assert.equal(L.tech.construirSubset(origen, undefined, "   ", "x").datos.nombre, "Palacio · Sub-set");
  });
});

describe("captura rápida en campo", () => {
  const catalogo = [
    { id: "a", nombre: "Plaza Mayor", direccion: "Plaza Mayor", latitud: 40.41546, longitud: -3.70742 },
    { id: "b", nombre: "Bar Casa Labra", direccion: "Calle Tetuán 12", latitud: 40.41700, longitud: -3.70500 },
    { id: "c", nombre: "Lejos", direccion: "Vallecas", latitud: 40.38, longitud: -3.65 },
    { id: "d", nombre: "Sin ubicar", direccion: "", latitud: 40.41546, longitud: -3.70742, sinUbicar: true },
  ];

  test("sugiere las cercanas por distancia y descarta lejanas y sin ubicar", () => {
    const cercanas = L.campo.localizacionesCercanas({ latitud: 40.41548, longitud: -3.70745 }, catalogo);
    assert.deepEqual(cercanas.map((c) => c.localizacion.id), ["a"]);
    assert.ok(cercanas[0].metros < 10);
    const ampliadas = L.campo.localizacionesCercanas({ latitud: 40.41548, longitud: -3.70745 }, catalogo, { radioM: 400 });
    assert.deepEqual(ampliadas.map((c) => c.localizacion.id), ["a", "b"]);
    assert.deepEqual(L.campo.localizacionesCercanas(null, catalogo), []);
    assert.deepEqual(L.campo.localizacionesCercanas({ latitud: Number.NaN, longitud: 0 }, catalogo), []);
  });

  test("busca por nombre o dirección", () => {
    assert.deepEqual(L.campo.buscarEnCatalogo("labra", catalogo).map((l) => l.id), ["b"]);
    assert.deepEqual(L.campo.buscarEnCatalogo("TETUÁN", catalogo).map((l) => l.id), ["b"]);
    assert.deepEqual(L.campo.buscarEnCatalogo("a", catalogo), [], "menos de dos letras no busca");
  });

  test("las notas rápidas no se repiten ni superan el límite", () => {
    let texto = L.campo.añadirNotaRapida("", "Buena luz natural");
    texto = L.campo.añadirNotaRapida(texto, "Sin toma de corriente");
    assert.equal(texto, "Buena luz natural\nSin toma de corriente");
    assert.equal(L.campo.añadirNotaRapida(texto, "Buena luz natural"), texto);
    assert.equal(L.campo.añadirNotaRapida("x".repeat(495), "Buena luz natural"), "x".repeat(495));
  });

  test("las tomas nuevas se suman sin repetir y respetando el máximo", () => {
    const { fotos, anadidas } = L.campo.fotosTrasAnadir([FOTO_A, FOTO_B], [FOTO_B, FOTO_C, "d", "e"], 4);
    assert.deepEqual(fotos, [FOTO_A, FOTO_B, FOTO_C, "d"]);
    assert.equal(anadidas, 2);
    assert.equal(L.campo.fotosTrasAnadir([FOTO_A], [], 8).anadidas, 0);
  });

  test("el apunte se añade a las notas existentes, nunca las sustituye", () => {
    const dia = new Date(2026, 11, 3);
    assert.equal(L.campo.notaConApunte(undefined, "Buena luz", dia), "[03/12/2026] Buena luz");
    assert.equal(L.campo.notaConApunte("Nota previa", "Más ruido", dia), "Nota previa\n[03/12/2026] Más ruido");
    assert.equal(L.campo.notaConApunte("Nota previa", "   ", dia), "Nota previa");
  });
});

describe("lo interno no sale del equipo de gestión", () => {
  const SECRETOS = ["SECRETO-DIRECCION", "SECRETO-FOTO", "SECRETO-ARTE", "SECRETO-PRODUCCION", "SECRETO-SUBSET", "Marta Contacto", "999888777", "TARIFA-1234"];
  const crear = () => {
  const gestion = {
    contacto: "Marta Contacto", telefono: "999888777", tarifaRodaje: "TARIFA-1234", notaArte: "Patio con mucha luz",
    notasDepartamento: { direccion: "SECRETO-DIRECCION", fotografia: "SECRETO-FOTO", arte: "SECRETO-ARTE", produccion: "SECRETO-PRODUCCION" },
    techScout: { checks: { camiones: "no", corriente: "ok", ruido: "revisar", permiso: "ok" }, permisoTipo: "SECRETO-PERMISO" },
    subsetDe: "SECRETO-SUBSET",
    piesFoto: { [L.pies.claveFoto(FOTO_A)]: "Fachada principal" },
    etiquetasFoto: { [L.pies.claveFoto(FOTO_A)]: ["exterior", "noche", "acceso"], [L.pies.claveFoto(FOTO_B)]: ["acceso"] },
  };
  const fila = {
    id: "loc-1", title: "Patio", category: "Patio", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", lat: 40.4155, lng: -3.7074,
    status: "PROPUESTA", project_id: "p1", power_kw: 15, clearance_m: null, has_basecamp: false, has_water: false, verification_status: "visitado",
    zbedep: false, photos: [FOTO_A, FOTO_B], checklist: ["gaffer"], notes: "SECRETO-NOTA", extra: { ficha: {}, gestion },
  };
  return { gestion, fila };
  };

  test("la fila para invitados no lleva notas de departamento, checklist técnico, sub-set ni etiquetas internas", () => {
    const { fila } = crear();
    const salida = L.privacidad.filaDeConsulta(fila);
    const texto = JSON.stringify(salida);
    for (const secreto of SECRETOS) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe llegar a un invitado`);
    assert.equal("notasDepartamento" in salida.extra.gestion, false);
    assert.equal("techScout" in salida.extra.gestion, false);
    assert.equal("subsetDe" in salida.extra.gestion, false);
    assert.equal(salida.notes, null);
    assert.deepEqual(salida.checklist, [], "el checklist de scouting técnico es interno");
    assert.equal("checklist" in salida.extra.gestion, false);
    // Las etiquetas públicas sí viajan; «Acceso / Base» no.
    assert.deepEqual(salida.extra.gestion.etiquetasFoto, { [L.pies.claveFoto(FOTO_A)]: ["exterior", "noche"] });
    assert.equal(texto.includes("acceso"), false);
  });

  test("la presentación de cliente no lleva datos internos y sí las etiquetas públicas en las leyendas", () => {
    const { fila } = crear();
    const [ficha] = L.presentacion.construirPresentacion([], [fila], "p1");
    assert.ok(ficha, "la localización forma parte de la presentación");
    const texto = JSON.stringify(ficha);
    for (const secreto of SECRETOS) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe salir en la vista de cliente`);
    for (const clave of ["notasDepartamento", "techScout", "subsetDe", "checklist", "camiones"]) assert.equal(texto.includes(clave), false, `«${clave}» no debe viajar`);
    assert.equal(ficha.pies[L.pies.claveFoto(FOTO_A)], "Exterior · Noche · Fachada principal");
    assert.deepEqual(ficha.etiquetas, { [L.pies.claveFoto(FOTO_A)]: ["exterior", "noche"] });
    assert.equal(L.pies.claveFoto(FOTO_B) in ficha.pies, false, "la toma solo con «Acceso / Base» no lleva leyenda");
    assert.equal(texto.toLowerCase().includes("acceso"), false);
  });

  test("el orden de las fotos y la portada de la ficha se respetan en la presentación", () => {
    const { fila } = crear();
    const invertida = { ...fila, photos: [FOTO_B, FOTO_A] };
    const [ficha] = L.presentacion.construirPresentacion([], [invertida], "p1");
    assert.deepEqual(ficha.fotos, [FOTO_B, FOTO_A], "la primera es la portada");
  });

  test("las claves nuevas viajan a Supabase dentro de extra.gestion (sin columnas nuevas) y vuelven intactas", () => {
    const { gestion } = crear();
    const localizacion = {
      id: "loc-1", nombre: "Patio", tipoEspacio: "Patio", estilo: null, direccion: "Calle Mayor 1", municipio: "Madrid", distritoBarrio: "Centro",
      latitud: 40.4155, longitud: -3.7074, potenciaElectricaKw: null, galiboCamionesM: null, espacioBaseProd: false, tomaAgua: false,
      esZbedepCentro: false, fotos: [FOTO_A], asignaciones: [],
    };
    const filaSync = L.supabaseMapeo.localizacionAFila(localizacion, gestion, "PROPUESTA", undefined);
    assert.deepEqual(filaSync.extra.gestion.notasDepartamento, gestion.notasDepartamento);
    assert.deepEqual(filaSync.extra.gestion.techScout, gestion.techScout);
    assert.equal(filaSync.extra.gestion.subsetDe, "SECRETO-SUBSET");
    assert.deepEqual(Object.keys(filaSync).filter((k) => /departamento|tech|subset|etiqueta/i.test(k)), [], "ninguna columna nueva");
  });
});
