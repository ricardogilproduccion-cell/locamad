// Historial de ficha, caché de campo y comparador: lógica pura y, sobre todo, que lo interno no salga del equipo de gestión
// y que nada sensible acabe en una caché persistente.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora7-"));
  const entrada = join(temporal, "entrada.ts");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as historial from "${ruta("historial-ficha")}";`,
      `export * as campo from "${ruta("cache-campo")}";`,
      `export * as privacidad from "${ruta("privacidad")}";`,
      `export * as presentacion from "${ruta("presentacion-cliente")}";`,
      `export * as supabaseMapeo from "${ruta("supabase-mapeo")}";`,
      `export * as tramite from "${ruta("tramite-permiso")}";`,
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

const minutos = (n) => new Date(Date.UTC(2026, 11, 3, 10, n, 0));
const ctx = (n = 0, autor = "Ana Producción") => ({ ahora: minutos(n), autor });

describe("historial de ficha", () => {
  test("detecta cambios de permiso y de presupuesto, y solo esos", () => {
    const antes = { tarifaRodaje: "500", tramite: { estado: "sin_iniciar" }, permisoEstado: "PENDIENTE", notaArte: "x" };
    const cambios = L.historial.cambiosDeGestion(antes, { ...antes, tarifaRodaje: "600", costes: { fianza: "1000" }, tramite: { estado: "presentado" }, permisoEstado: "EN_TRAMITE", notaArte: "otra" });
    assert.deepEqual(cambios.map((c) => c.campo).sort(), ["costes.fianza", "tarifaRodaje", "tramite.estado"], "el estado antiguo del permiso no se cuenta dos veces");
    assert.deepEqual(L.historial.cambiosDeGestion(antes, { ...antes, notaArte: "otra" }), []);
  });

  test("redacta el cambio con etiquetas y euros, y no repite el expediente", () => {
    const h = L.historial.historialTrasCambioGestion(
      { tarifaRodaje: "500" },
      { tarifaRodaje: "650", tramite: { organismo: "patrimonio", estado: "presentado", expediente: "EXP-SECRETO-1", fechaLimite: "2026-12-20" } },
      ctx(),
    );
    const textos = h.map((e) => e.texto);
    assert.ok(textos.some((t) => /^Tarifa de rodaje: 500,00.€ → 650,00.€$/.test(t)), textos.join(" | "));
    assert.ok(textos.includes("Permiso: — → Presentado"));
    assert.ok(textos.includes("Organismo tramitador: — → Patrimonio"));
    assert.ok(textos.includes("Fecha límite del permiso: — → 20/12/2026"));
    assert.ok(textos.includes("Referencia de expediente actualizada"));
    assert.equal(JSON.stringify(h).includes("EXP-SECRETO-1"), false, "el número de expediente no se copia al historial");
    assert.ok(h.every((e) => e.autor === "Ana Producción" && e.t === minutos(0).toISOString()));
    assert.deepEqual([...new Set(h.map((e) => e.tipo))].sort(), ["permiso", "presupuesto"]);
  });

  test("teclear una tarifa letra a letra deja una sola entrada, y volver al valor de partida la borra", () => {
    let gestion = { tarifaRodaje: "500" };
    for (const [i, valor] of ["6", "60", "600"].entries()) {
      const cambios = L.historial.cambiosConHistorial(gestion, { tarifaRodaje: valor }, ctx(i));
      gestion = { ...gestion, ...cambios };
    }
    assert.equal(gestion.historial.length, 1);
    assert.match(gestion.historial[0].texto, /500,00.€ → 600,00.€/);
    const vuelta = { ...gestion, ...L.historial.cambiosConHistorial(gestion, { tarifaRodaje: "500" }, ctx(4)) };
    assert.equal(vuelta.historial.length, 0, "no hay cambio neto: no se cuenta nada");
  });

  test("no se funden cambios de otra persona ni pasada la ventana", () => {
    let h = L.historial.registrarEntrada([], { tipo: "presupuesto", texto: "Tarifa de rodaje: 500 € → 600 €", campo: "tarifaRodaje", antes: "500", despues: "600" }, ctx(0));
    h = L.historial.registrarEntrada(h, { tipo: "presupuesto", texto: "Tarifa de rodaje: 600 € → 700 €", campo: "tarifaRodaje", antes: "600", despues: "700" }, ctx(1, "Otra Persona"));
    assert.equal(h.length, 2);
    h = L.historial.registrarEntrada(h, { tipo: "presupuesto", texto: "Tarifa de rodaje: 700 € → 800 €", campo: "tarifaRodaje", antes: "700", despues: "800" }, ctx(40, "Otra Persona"));
    assert.equal(h.length, 3, "pasados 10 minutos es otra entrada");
  });

  test("estado, jornada y galería", () => {
    const etiquetas = { PROPUESTA: "Propuesta", APROBADA: "Aprobada" };
    assert.equal(L.historial.entradaDeEstado("PROPUESTA", "APROBADA", (e) => etiquetas[e]).texto, "Estado: Propuesta → Aprobada");
    assert.equal(L.historial.entradaDeJornada("Día 1", "2026-12-08").texto, "Enviada a la jornada «Día 1» (08/12/2026)");
    const g = (a, d) => L.historial.entradasDeGaleria(a, d).map((e) => e.texto);
    assert.deepEqual(g(["a"], ["a", "b", "c"]), ["Galería: 2 fotos añadidas"]);
    assert.deepEqual(g(["a", "b"], ["a"]), ["Galería: 1 foto quitada"]);
    assert.deepEqual(g(["a", "b", "c"], ["b", "a", "c"]), ["Galería: portada cambiada"]);
    assert.deepEqual(g(["a", "b", "c"], ["a", "c", "b"]), ["Galería: fotos reordenadas"]);
    assert.deepEqual(g(["a", "b"], ["a", "b"]), []);
  });

  test("lo guardado se normaliza: tipos conocidos, 40 entradas como mucho y orden cronológico", () => {
    const basura = [{ t: "no", tipo: "estado", texto: "x" }, { t: minutos(0).toISOString(), tipo: "inventado", texto: "x" }, { t: minutos(0).toISOString(), tipo: "estado", texto: "   " }, "texto", null];
    assert.deepEqual(L.historial.leerHistorial(basura), []);
    assert.deepEqual(L.historial.leerHistorial("texto"), []);
    const muchas = Array.from({ length: 60 }, (_, i) => ({ t: minutos(i).toISOString(), tipo: "galeria", texto: `Galería: ${i}` }));
    const leidas = L.historial.leerHistorial([...muchas].reverse());
    assert.equal(leidas.length, L.historial.MAX_ENTRADAS_HISTORIAL);
    assert.equal(leidas.at(-1).texto, "Galería: 59");
    assert.ok(leidas.every((e, i) => i === 0 || Date.parse(leidas[i - 1].t) <= Date.parse(e.t)));
    assert.equal(L.historial.leerHistorial([{ t: minutos(0).toISOString(), tipo: "estado", texto: "x".repeat(500) }])[0].texto.length, L.historial.MAX_TEXTO_HISTORIAL);
  });

  test("al sincronizar se unen el historial local y el de otro dispositivo sin duplicar", () => {
    const e = (n, texto) => ({ t: minutos(n).toISOString(), tipo: "estado", texto });
    const unido = L.historial.fusionarHistorial([e(0, "A"), e(2, "C")], [e(0, "A"), e(1, "B")]);
    assert.deepEqual(unido.map((x) => x.texto), ["A", "B", "C"]);
  });
});

describe("caché de campo", () => {
  const ORIGEN = "https://locamad.example";
  const A = "https://x.supabase.co/storage/v1/object/public/locamad-photos/a.jpg";

  test("solo se guardan fotos públicas: nada de data:, blob:, credenciales ni URLs firmadas", () => {
    const ok = (u) => L.campo.esFotoGuardable(u, ORIGEN);
    assert.equal(ok(A), true);
    assert.equal(ok("/uploads/foto.jpg"), true, "las fotos propias van por /uploads");
    assert.equal(ok("/api/uploads/privada"), false, "nada de /api");
    assert.equal(ok("/login"), false);
    assert.equal(ok("data:image/jpeg;base64,AAAA"), false);
    assert.equal(ok("blob:https://locamad.example/1"), false);
    assert.equal(ok("https://usuario:clave@x.com/a.jpg"), false);
    assert.equal(ok(`${A}?token=abc`), false);
    assert.equal(ok(`${A}?X-Amz-Signature=abc`), false);
    assert.equal(ok(`${A}?apikey=abc`), false);
    assert.equal(ok(`${A}?v=2`), true);
    assert.equal(ok("javascript:alert(1)"), false);
    assert.equal(ok("no es una url"), false, "una ruta relativa que no es /uploads tampoco");
  });

  test("se reparte por rondas: todas las fichas conservan su portada aunque se llegue al tope", () => {
    const fichas = [["a1", "a2", "a3"], ["b1", "b2"], ["c1"]].map((fotos) => fotos.map((f) => `https://cdn.example/${f}.jpg`));
    const urls = L.campo.urlsParaCampo(fichas, ORIGEN, 4);
    assert.deepEqual(urls.map((u) => u.split("/").pop()), ["a1.jpg", "b1.jpg", "c1.jpg", "a2.jpg"]);
    assert.equal(L.campo.urlsParaCampo([[A, A], [A]], ORIGEN).length, 1, "sin repetidas");
    assert.deepEqual(L.campo.urlsParaCampo([], ORIGEN), []);
    assert.equal(L.campo.urlsParaCampo([Array.from({ length: 500 }, (_, i) => `https://cdn.example/${i}.jpg`)], ORIGEN).length, L.campo.MAX_FOTOS_CAMPO);
  });

  test("lee el estado guardado con cuidado y decide cuándo refrescar", () => {
    const bueno = { proyectoId: "p1", guardadoEn: minutos(0).toISOString(), fichas: 3, jornadas: 2, fotos: 5, fotosTotal: 6, urls: [A, 7, "x".repeat(700)] };
    const leido = L.campo.leerEstadoCampo(bueno);
    assert.deepEqual(leido.urls, [A]);
    assert.equal(leido.fotosTotal, 6);
    assert.equal(L.campo.leerEstadoCampo({ ...bueno, guardadoEn: "ayer" }), null);
    assert.equal(L.campo.leerEstadoCampo({ ...bueno, proyectoId: "" }), null);
    assert.equal(L.campo.leerEstadoCampo(null), null);
    const tras = (horas) => new Date(minutos(0).getTime() + horas * 3_600_000);
    assert.equal(L.campo.debeRefrescarCampo(leido, "p1", tras(1)), false);
    assert.equal(L.campo.debeRefrescarCampo(leido, "p1", tras(7)), true);
    assert.equal(L.campo.debeRefrescarCampo(leido, "p2", tras(99)), false, "otro proyecto: no se guardó");
    assert.equal(L.campo.debeRefrescarCampo(null, "p1", tras(99)), false, "nunca se refresca lo que no se guardó a propósito");
  });

  test("tiempo transcurrido", () => {
    const desde = minutos(0).toISOString();
    const hace = (min) => L.campo.tiempoTranscurrido(new Date(minutos(0).getTime() + min * 60_000), desde);
    assert.deepEqual(hace(0), { n: 0, unidad: "ahora" });
    assert.deepEqual(hace(5), { n: 5, unidad: "min" });
    assert.deepEqual(hace(150), { n: 2, unidad: "h" });
    assert.deepEqual(hace(60 * 24 * 3), { n: 3, unidad: "d" });
  });

  test("el service worker no intercepta /api ni guarda sesión, y la caché de campo no toca localStorage de claves", () => {
    const sw = readFileSync(join(RAIZ, "scripts", "sw-fuente.js"), "utf8");
    assert.equal(/\/api\b/.test(sw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), false, "ninguna ruta del SW menciona /api");
    assert.equal(/Authorization|set-cookie|apikey/i.test(sw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), false);
    const navegador = readFileSync(join(RAIZ, "app", "components", "cacheCampo.ts"), "utf8");
    assert.match(navegador, /credentials: "omit"/, "las fotos se piden sin credenciales");
    assert.equal(/locamad-asistente|CLAVE_ASISTENTE/i.test(navegador), false);
    const limpieza = readFileSync(join(RAIZ, "app", "components", "RegistroServiceWorker.tsx"), "utf8");
    assert.match(limpieza, /limpiarCampo\(\)/, "al cerrar sesión se retira lo guardado para campo");
  });
});

describe("lo interno no sale del equipo de gestión", () => {
  const FOTO = "https://ejemplo.supabase.co/storage/v1/object/public/locamad-photos/fotos/a.jpg";
  const historial = [{ t: minutos(0).toISOString(), tipo: "presupuesto", texto: "Tarifa de rodaje: 500 € → HISTORIAL-SECRETO", autor: "Marta Interna" }];
  const crear = () => {
    const gestion = { contacto: "Marta Contacto", tarifaRodaje: "TARIFA-1234", notaArte: "Patio con luz", historial, tramite: { estado: "presentado", expediente: "EXP-SECRETO-77" } };
    const fila = {
      id: "loc-1", title: "Patio", category: "Patio", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", lat: 40.4155, lng: -3.7074,
      status: "APROBADA", project_id: "p1", power_kw: 15, clearance_m: 4, has_basecamp: true, has_water: false, verification_status: "visitado",
      zbedep: true, photos: [FOTO], checklist: [], notes: "", extra: { ficha: {}, gestion },
    };
    return { gestion, fila };
  };
  const PROHIBIDO = ["HISTORIAL-SECRETO", "Marta Interna", "historial", "TARIFA-1234", "EXP-SECRETO-77"];

  test("la fila para invitados no lleva el historial", () => {
    const texto = JSON.stringify(L.privacidad.filaDeConsulta(crear().fila));
    for (const secreto of PROHIBIDO) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe llegar a un invitado`);
  });

  test("la presentación de cliente tampoco", () => {
    const [ficha] = L.presentacion.construirPresentacion([], [crear().fila], "p1");
    assert.ok(ficha);
    const texto = JSON.stringify(ficha);
    for (const secreto of PROHIBIDO) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe salir en la vista de cliente`);
  });

  test("viaja a Supabase dentro de extra.gestion (sin columnas nuevas) y vuelve intacto", () => {
    const { gestion } = crear();
    const localizacion = {
      id: "loc-1", nombre: "Patio", tipoEspacio: "Patio", estilo: null, direccion: "Calle Mayor 1", municipio: "Madrid", distritoBarrio: "Centro",
      latitud: 40.4155, longitud: -3.7074, potenciaElectricaKw: null, galiboCamionesM: null, espacioBaseProd: false, tomaAgua: false,
      esZbedepCentro: false, fotos: [FOTO], asignaciones: [],
    };
    const fila = L.supabaseMapeo.localizacionAFila(localizacion, gestion, "APROBADA", undefined);
    assert.deepEqual(fila.extra.gestion.historial, historial);
    assert.deepEqual(Object.keys(fila).filter((k) => /historial/i.test(k)), [], "ninguna columna nueva");
    assert.deepEqual(L.historial.leerHistorial(fila.extra.gestion.historial), historial);
  });
});

describe("historial: expediente", () => {
  test("editar el expediente varias veces seguidas deja una entrada, no la borra", () => {
    let gestion = { tramite: { estado: "presentado", expediente: "A" } };
    for (const [i, valor] of ["AB", "ABC"].entries()) {
      gestion = { ...gestion, ...L.historial.cambiosConHistorial(gestion, { tramite: { ...gestion.tramite, expediente: valor } }, ctx(i)) };
    }
    assert.equal(gestion.historial.length, 1);
    assert.equal(gestion.historial[0].texto, "Referencia de expediente actualizada");
    assert.equal(JSON.stringify(gestion.historial).includes("ABC"), false);
  });
});
