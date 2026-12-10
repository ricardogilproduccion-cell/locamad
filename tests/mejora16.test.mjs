// Mejora 16: Radar de Anacronismos y Viabilidad de Época por ficha, control de tramos horarios y traslados en las hojas de jornada
// y exportador rápido del parte de localizaciones (CSV e imprimible / PDF). Lógica pura más comprobaciones de privacidad: todo es
// interno y nunca llega a invitados, a la vista de cliente ni al Dossier de cliente.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora16-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as e from "${ruta("lib/epoca-anacronismos")}";`,
      `export * as t from "${ruta("lib/tramos-jornada")}";`,
      `export * as p from "${ruta("lib/parte-localizaciones")}";`,
      `export * as j from "${ruta("lib/jornada")}";`,
      `export * as v from "${ruta("lib/privacidad")}";`,
      `export * as csv from "${ruta("lib/csv")}";`,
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

// ---------------------------------------------------------------- Radar de época
describe("radar de anacronismos y viabilidad de época", () => {
  test("hay los tres niveles pedidos y las cuatro categorías de elementos", () => {
    assert.deepEqual(L.e.NIVELES_ADECUACION.map((n) => n.etiqueta), ["Adecuada / limpia", "Requiere intervención / arte", "Anacronismos marcados"]);
    assert.deepEqual(L.e.CATEGORIAS_ELEMENTO.slice(0, 4).map((c) => c.etiqueta), ["Mobiliario urbano", "Señalética", "Carpinterías", "Instalaciones"]);
  });

  test("leerRadar valida lo que viene de fuera y siempre devuelve un radar completo", () => {
    assert.deepEqual(L.e.leerRadar(null), L.e.RADAR_VACIO);
    assert.deepEqual(L.e.leerRadar("basura"), L.e.RADAR_VACIO);
    const r = L.e.leerRadar({
      nivel: "intervencion",
      referencia: "  Años   70  ",
      aFavor: [{ id: "a", texto: " Carpintería original ", categoria: "carpinterias" }, { id: "a", texto: "repetido" }, { id: "b", texto: "", categoria: "otro" }, { texto: "sin id" }, "x"],
      corregir: [{ id: "c", texto: "x".repeat(400), categoria: "inventada" }],
    });
    assert.equal(r.nivel, "intervencion");
    assert.equal(r.referencia, "Años 70");
    assert.deepEqual(r.aFavor.map((e) => e.texto), ["Carpintería original"]);
    assert.equal(r.corregir[0].texto.length, L.e.MAX_TEXTO_ELEMENTO);
    assert.equal(r.corregir[0].categoria, "otro", "una categoría desconocida vuelve a «otro»");
    assert.equal(L.e.leerRadar({ nivel: "inventado" }).nivel, "");
  });

  test("añadir, quitar y cambiar son funciones puras", () => {
    const base = L.e.RADAR_VACIO;
    const con = L.e.anadirElemento(base, "corregir", "  Cabina telefónica   moderna ", "mobiliario");
    assert.equal(base.corregir.length, 0);
    assert.equal(con.corregir.length, 1);
    assert.equal(con.corregir[0].texto, "Cabina telefónica moderna");
    assert.equal(con.corregir[0].categoria, "mobiliario");
    assert.equal(L.e.anadirElemento(con, "corregir", "cabina telefónica moderna", "mobiliario"), con, "no repite el mismo elemento");
    assert.equal(L.e.anadirElemento(con, "corregir", "   "), con, "no añade un texto vacío");
    assert.equal(L.e.quitarElemento(con, "corregir", con.corregir[0].id).corregir.length, 0);
    assert.equal(L.e.cambiarNivel(con, "anacronismos").nivel, "anacronismos");
    assert.equal(L.e.cambiarNivel(con, "inventado").nivel, "", "un nivel desconocido no se aplica");
    assert.equal(L.e.cambiarReferencia(con, "x".repeat(99)).referencia.length, L.e.MAX_REFERENCIA_EPOCA);
  });

  test("no pasa de 30 elementos por lista", () => {
    let r = L.e.RADAR_VACIO;
    for (let i = 0; i < 40; i += 1) r = L.e.anadirElemento(r, "aFavor", `Elemento ${i}`);
    assert.equal(r.aFavor.length, L.e.MAX_ELEMENTOS_EPOCA);
    const muchos = Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, texto: `E${i}` }));
    assert.equal(L.e.leerRadar({ corregir: muchos }).corregir.length, L.e.MAX_ELEMENTOS_EPOCA);
  });

  test("el resumen cuenta elementos y agrupa lo que hay que corregir por categoría", () => {
    let r = L.e.cambiarReferencia(L.e.cambiarNivel(L.e.RADAR_VACIO, "intervencion"), "Años 70");
    r = L.e.anadirElemento(r, "corregir", "Cabina", "mobiliario");
    r = L.e.anadirElemento(r, "corregir", "Banco", "mobiliario");
    r = L.e.anadirElemento(r, "corregir", "Cartel LED", "senaletica");
    r = L.e.anadirElemento(r, "aFavor", "Ventanas de madera", "carpinterias");
    const s = L.e.resumenRadar(r);
    assert.equal(s.corregir, 3);
    assert.equal(s.aFavor, 1);
    assert.deepEqual(s.porCategoria.map((c) => [c.categoria, c.total]), [["mobiliario", 2], ["senaletica", 1]]);
    assert.equal(s.frase, "Requiere intervención / arte · Años 70 · 3 por corregir · 1 a favor");
    assert.equal(L.e.resumenRadar(undefined).frase, "Sin evaluar");
  });

  test("avisa cuando el nivel no cuadra con las listas", () => {
    const con = (nivel, n) => {
      let r = L.e.cambiarNivel(L.e.RADAR_VACIO, nivel);
      for (let i = 0; i < n; i += 1) r = L.e.anadirElemento(r, "corregir", `Elemento ${i}`);
      return r;
    };
    assert.match(L.e.avisoCoherencia(con("adecuada", 2)), /adecuada, pero hay 2 elementos/);
    assert.match(L.e.avisoCoherencia(con("", 1)), /elige un nivel/);
    assert.match(L.e.avisoCoherencia(con("anacronismos", 0)), /no has listado ninguno/);
    assert.equal(L.e.avisoCoherencia(con("anacronismos", 1)), null);
    assert.equal(L.e.avisoCoherencia(con("adecuada", 0)), null);
  });

  test("el filtro del catálogo distingue los tres niveles y las fichas sin evaluar", () => {
    const g = (nivel) => ({ anacronismos: { nivel, referencia: "", aFavor: [], corregir: [] } });
    assert.equal(L.e.cumpleEpoca(g("adecuada"), ["adecuada"], true), true);
    assert.equal(L.e.cumpleEpoca(g("adecuada"), ["anacronismos"], true), false);
    assert.equal(L.e.cumpleEpoca(g("intervencion"), ["adecuada", "intervencion"], true), true);
    assert.equal(L.e.cumpleEpoca({}, ["sin_evaluar"], true), true);
    assert.equal(L.e.cumpleEpoca(undefined, ["sin_evaluar"], true), true);
    assert.equal(L.e.cumpleEpoca(g("adecuada"), ["sin_evaluar"], true), false);
    assert.equal(L.e.cumpleEpoca(g("adecuada"), [], true), true, "sin filtros pasa todo");
  });

  test("quien solo consulta no puede deducir la valoración filtrando por ella", () => {
    assert.equal(L.e.cumpleEpoca({ anacronismos: { nivel: "anacronismos" } }, ["adecuada"], false), true);
    assert.equal(L.e.cumpleEpoca({}, ["anacronismos"], false), true);
  });
});

describe("el radar de época es interno", () => {
  const fila = (extra) => ({ id: "l1", title: "Casa", category: "Vivienda", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", notes: null, checklist: [], extra });

  test("filaDeConsulta (invitados y vista de cliente) no deja pasar anacronismos", () => {
    const gestion = L.v.filaDeConsulta(fila({ gestion: { epoca: "limpio", anacronismos: { nivel: "anacronismos", corregir: [{ id: "a", texto: "Cabina moderna", categoria: "mobiliario" }] } } })).extra.gestion;
    assert.equal(gestion.epoca, "limpio", "la valoración pública sigue saliendo");
    assert.equal("anacronismos" in gestion, false);
    assert.doesNotMatch(JSON.stringify(L.v.filaDeConsulta(fila({ gestion: { anacronismos: { nivel: "anacronismos", corregir: [{ id: "a", texto: "Cabina moderna" }] } } }))), /Cabina moderna/);
  });

  test("ninguna lista blanca de privacidad menciona anacronismos y los datos viven en gestion.anacronismos", () => {
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /anacronismos/);
    assert.match(fuente("lib/gestion-localizacion.ts"), /anacronismos\?: RadarEpoca;/);
  });

  test("las superficies de cliente y el servidor no conocen el radar", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/DossierPresentacion.tsx", "app/components/PresentacionCliente.tsx", "app/components/Lookbook.tsx", "app/components/packProduccion.ts"]) {
      assert.doesNotMatch(fuente(f), /epoca-anacronismos|EpocaAnacronismos|anacronismos/i, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /epoca-anacronismos|anacronismos/i, f);
  });

  test("en la ficha y en los filtros solo existe con ocultarInterno apagado, y solo se edita con permiso", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{!ocultarInterno && \(\s*<EpocaAnacronismos\s+editable=\{puedeGestionar\}/);
    assert.match(e, /cumpleEpoca\(gestionLocal\[localizacion\.id\], filtroEpoca, !ocultarInterno\)/);
    // El bloque de filtros de época está dentro del bloque !ocultarInterno de los permisos.
    const filtros = e.indexOf('data-filtro="epoca"');
    const apertura = e.lastIndexOf("{!ocultarInterno && (", filtros);
    assert.ok(apertura > 0 && e.indexOf('data-filtro="permiso"') > apertura && filtros > e.indexOf('data-filtro="permiso"'));
    assert.match(e, /if \(!ocultarInterno\)\s*for \(const epoca of filtroEpoca\)/);
    assert.deepEqual(ficherosDe("app/components").filter((f) => /EpocaAnacronismos/.test(fuente(f)) && f !== "app/components/EpocaAnacronismos.tsx"), ["app/components/ExploradorLocalizaciones.tsx"]);
  });

  test("el catálogo no recarga las tarjetas: el radar no entra en las tarjetas ni en los semáforos", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    const semaforo = e.slice(e.indexOf("function BadgesSemaforo"), e.indexOf("function SemaforoSelector"));
    assert.doesNotMatch(semaforo, /anacronismos|Radar/);
  });
});

// ---------------------------------------------------------------- Tramos y traslados
const loc = (id, nombre, latitud = 40.4168, longitud = -3.7038, extra = {}) => ({
  id, nombre, tipoEspacio: "Vivienda", direccion: `Calle ${nombre} 1`, distrito: "Centro", municipio: "Madrid",
  latitud, longitud, esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "", permisoEstado: "", permisoTipo: "", permisoFecha: "", ...extra,
});
const A = loc("a", "Casa A", 40.4168, -3.7038);
const B = loc("b", "Casa B", 40.4530, -3.6883); // a pocos km de A
const C = loc("c", "Casa C", 39.8628, -4.0273); // Toledo: lejos

function ruta(catalogo, cambios) {
  let jornada = L.j.anadirParadas(L.j.nuevaJornada("Día", "2027-04-10"), catalogo.map((l) => l.id));
  for (const [id, c] of Object.entries(cambios ?? {})) jornada = L.j.cambiarParada(jornada, id, c);
  return L.j.calcularRuta(jornada, catalogo);
}

describe("tramos horarios y traslados de la jornada", () => {
  test("encadenado por defecto: traslado estimado y sin margen añadido", () => {
    const [t] = L.t.tramosDeJornada(ruta([A, B]));
    assert.equal(t.estado, "encadenado");
    assert.equal(t.nivel, "info");
    assert.ok(t.traslado && t.traslado.minutos > 0 && t.traslado.km > 0);
    assert.equal(t.hueco, t.traslado.minutos);
    assert.equal(t.margenMin, 0);
    assert.equal(t.fijada, false);
    assert.match(t.texto, /Encadenado/);
    assert.match(t.texto, /No hay margen de seguridad/);
  });

  test("llegada fijada con margen amplio: holgado", () => {
    const base = L.t.tramosDeJornada(ruta([A, B]))[0];
    const t = L.t.tramosDeJornada(ruta([A, B], { b: { llegada: "13:00" } }))[0];
    assert.equal(t.estado, "holgado");
    assert.equal(t.nivel, "ok");
    assert.ok(t.margenMin > 60, `margen ${t.margenMin} (traslado ${base.traslado.minutos})`);
    assert.equal(t.fijada, true);
  });

  test("llegada fijada con margen justo: aviso de margen ajustado", () => {
    const lista = ruta([A, B]);
    const { traslado } = lista[1];
    // La primera parada acaba a las 09:45; se fija la llegada para que sobren 5 minutos tras el traslado.
    const llegada = lista[0].fin + traslado.minutos + 5;
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const t = L.t.tramosDeJornada(ruta([A, B], { b: { llegada: hhmm(llegada) } }))[0];
    assert.equal(t.estado, "ajustado");
    assert.equal(t.nivel, "aviso");
    assert.equal(t.margenMin, 5);
    assert.match(t.texto, /Margen muy justo: sobran 5 min/);
  });

  test("el margen justo justo en el umbral ya no avisa", () => {
    const lista = ruta([A, B]);
    const llegada = lista[0].fin + lista[1].traslado.minutos + L.t.MARGEN_AJUSTADO_MIN;
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    assert.equal(L.t.tramosDeJornada(ruta([A, B], { b: { llegada: hhmm(llegada) } }))[0].estado, "holgado");
  });

  test("el traslado no cabe: alerta con los minutos que faltan", () => {
    const lista = ruta([A, B]);
    const llegada = lista[0].fin + 2; // solo 2 minutos de hueco para un traslado mayor
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const t = L.t.tramosDeJornada(ruta([A, B], { b: { llegada: hhmm(llegada) } }))[0];
    assert.equal(t.estado, "no-llega");
    assert.equal(t.nivel, "alerta");
    assert.equal(t.margenMin, 2 - lista[1].traslado.minutos);
    assert.match(t.texto, /Faltan \d+ min: el traslado \(\d+ min\) no cabe/);
  });

  test("solapamiento: el segundo set empieza antes de que termine el primero", () => {
    const t = L.t.tramosDeJornada(ruta([A, B], { b: { llegada: "09:30" } }))[0]; // A termina a las 09:45
    assert.equal(t.estado, "solape");
    assert.equal(t.nivel, "alerta");
    assert.equal(t.hueco, -15);
    assert.match(t.texto, /Se solapa 15 min con «Casa A»/);
  });

  test("sin coordenadas no inventa un traslado: lo dice y da el hueco", () => {
    const sin = loc("s", "Sin GPS", Number.NaN, Number.NaN);
    const [t] = L.t.tramosDeJornada(ruta([A, sin], { s: { llegada: "09:55" } }));
    assert.equal(t.estado, "sin-estimar");
    assert.equal(t.traslado, null);
    assert.equal(t.margenMin, null);
    assert.equal(t.hueco, 10);
    assert.equal(t.nivel, "aviso", "llegada fijada con menos de 15 min de hueco");
    assert.match(t.texto, /Sin coordenadas para estimar el traslado/);
  });

  test("un traslado largo se avisa aunque haya margen", () => {
    const t = L.t.tramosDeJornada(ruta([A, C], { c: { llegada: "16:00" } }))[0];
    assert.equal(t.largo, true);
    assert.ok(t.traslado.minutos >= L.t.TRASLADO_LARGO_MIN);
    assert.equal(t.nivel, "aviso");
    assert.match(t.texto, /Traslado largo/);
  });

  test("con una sola parada no hay tramos y el resumen suma los traslados", () => {
    assert.deepEqual(L.t.tramosDeJornada(ruta([A])), []);
    assert.deepEqual(L.t.tramosDeJornada([]), []);
    const tramos = L.t.tramosDeJornada(ruta([A, B, C], { c: { llegada: "09:50" } }));
    assert.equal(tramos.length, 2);
    const r = L.t.resumenTramos(tramos);
    assert.equal(r.total, 2);
    assert.equal(r.trasladoMin, tramos[0].traslado.minutos + tramos[1].traslado.minutos);
    assert.ok(r.alertas >= 1, "el último tramo no se puede hacer");
    assert.ok(r.km > 0);
  });

  test("los tramos siguen el orden de la jornada y nombran los dos sets", () => {
    const tramos = L.t.tramosDeJornada(ruta([A, B, C]));
    assert.deepEqual(tramos.map((t) => [t.desdeNombre, t.hastaNombre]), [["Casa A", "Casa B"], ["Casa B", "Casa C"]]);
    assert.deepEqual(tramos.map((t) => [t.desdeId, t.hastaId]), [["a", "b"], ["b", "c"]]);
  });
});

describe("los tramos son tiempos operativos internos", () => {
  test("solo los importa la hoja de jornada y solo se montan con ocultarInterno apagado", () => {
    const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
    assert.deepEqual(todos.filter((f) => /from "[^"]*[/]TramosJornada"/.test(fuente(f))), ["app/components/PlanJornada.tsx"]);
    assert.deepEqual(todos.filter((f) => /from "[^"]*[/]tramos-jornada"/.test(fuente(f)) && f !== "lib/tramos-jornada.ts"), ["app/components/TramosJornada.tsx"]);
    assert.match(fuente("app/components/PlanJornada.tsx"), /\{!ocultarInterno && <TramosJornada paradas=\{paradas\} \/>\}/);
    const impresa = fuente("app/components/PlanJornada.tsx");
    assert.doesNotMatch(impresa.slice(impresa.indexOf("function HojaImpresa"), impresa.indexOf("function FormularioJornada")), /Tramos/);
  });

  test("las superficies de cliente y el servidor no los conocen", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/PresentacionCliente.tsx", "app/components/packProduccion.ts"]) {
      assert.doesNotMatch(fuente(f), /tramos-jornada|TramosJornada/, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /tramos-jornada/, f);
  });
});

// ---------------------------------------------------------------- Parte de localizaciones
const entrada = (id, nombre, extra = {}) => ({
  id, nombre, tipoEspacio: "Vivienda", direccion: `Calle ${nombre} 1`, municipio: "Madrid", distrito: "Centro",
  latitud: 40.4168, longitud: -3.7038, estado: "Aprobada", gestion: {}, notasProduccion: "", nota: "", ...extra,
});

describe("parte de localizaciones", () => {
  test("una fila por localización con comunidad deducida de las coordenadas", () => {
    const madrid = L.p.filaDeParte(entrada("1", "Casa Madrid"));
    const toledo = L.p.filaDeParte(entrada("2", "Casa Toledo", { municipio: "Toledo", latitud: 39.8628, longitud: -4.0273 }));
    const bilbao = L.p.filaDeParte(entrada("3", "Casa Bilbao", { municipio: "Bilbao", latitud: 43.263, longitud: -2.935 }));
    assert.equal(madrid.comunidad, "Comunidad de Madrid");
    assert.equal(toledo.comunidad, "Castilla-La Mancha");
    assert.equal(bilbao.comunidad, "País Vasco");
    assert.equal(madrid.estado, "Aprobada");
  });

  test("una ficha sin ubicar no se coloca en una comunidad por su punto por defecto", () => {
    const f = L.p.filaDeParte(entrada("4", "Sin ubicar", { municipio: "Pueblo Desconocido", direccion: "", gestion: { ubicacionPendiente: true } }));
    assert.equal(f.comunidad, "");
  });

  test("lleva permiso, aviso de plazo, disponibilidad, época y notas de producción", () => {
    const f = L.p.filaDeParte(
      entrada("5", "Completa", {
        gestion: {
          permisoEstado: "EN_TRAMITE",
          permisoTipo: "municipal",
          tramite: { organismo: "ayuntamiento", estado: "pendiente", fechaLimite: "2027-03-01" },
          fechaRodaje: "2027-04-10",
          horario: "08:00–20:00",
          jornadasRodaje: 2,
          anacronismos: { nivel: "intervencion", referencia: "Años 70", aFavor: [], corregir: [{ id: "a", texto: "Cabina", categoria: "mobiliario" }] },
        },
        notasProduccion: "Llaves en portería",
        nota: "Confirmar con el administrador",
      }),
      "2027-03-20",
    );
    assert.match(f.permiso, /^En trámite · /);
    assert.match(f.aviso, /\w/, "el plazo vencido sale como aviso");
    assert.equal(f.disponibilidad, "Rodaje 2027-04-10 · 08:00–20:00 · 2 jornadas");
    assert.equal(f.epoca, "Requiere intervención / arte · Años 70 · 1 por corregir");
    assert.equal(f.notas, "Llaves en portería · Confirmar con el administrador");
    assert.equal(L.p.filaDeParte(entrada("6", "Vacía")).permiso, "Sin registrar");
    assert.equal(L.p.filaDeParte(entrada("6", "Vacía")).epoca, "");
  });

  test("se filtra por estado y por comunidad autónoma", () => {
    const filas = [
      L.p.filaDeParte(entrada("1", "A", { estado: "Aprobada" })),
      L.p.filaDeParte(entrada("2", "B", { estado: "Propuesta", municipio: "Toledo", latitud: 39.8628, longitud: -4.0273 })),
      L.p.filaDeParte(entrada("3", "C", { estado: "Propuesta" })),
    ];
    assert.deepEqual(L.p.estadosPresentes(filas), ["Aprobada", "Propuesta"]);
    assert.deepEqual(L.p.comunidadesPresentes(filas), ["Castilla-La Mancha", "Comunidad de Madrid"]);
    assert.deepEqual(L.p.filtrarParte(filas, { estados: ["Propuesta"], comunidades: [] }).map((f) => f.nombre), ["B", "C"]);
    assert.deepEqual(L.p.filtrarParte(filas, { estados: ["Propuesta"], comunidades: ["Comunidad de Madrid"] }).map((f) => f.nombre), ["C"]);
    assert.deepEqual(L.p.filtrarParte(filas, L.p.FILTRO_PARTE_VACIO).length, 3);
    assert.equal(L.p.resumenPorEstado(filas), "2 Propuesta · 1 Aprobada");
  });

  test("el CSV es limpio: cabecera, una fila por localización, BOM y celdas protegidas", () => {
    const filas = [L.p.filaDeParte(entrada("1", "=Casa; \"rara\"", { notasProduccion: "Nota\ncon salto" })), L.p.filaDeParte(entrada("2", "B"))];
    const csv = L.csv.generarCsv(L.p.tablaParte(filas));
    assert.ok(csv.startsWith("﻿Nº;Localización;Categoría;Dirección;Municipio;Comunidad;Estado;Permiso;"));
    const leidas = L.csv.leerCsv(csv, ";");
    assert.equal(leidas.length, 3);
    assert.equal(leidas[1][0], "1");
    assert.equal(leidas[1][1], "=Casa; \"rara\"", "se recupera el texto original tras proteger la fórmula");
    assert.match(csv, /'=Casa/);
  });

  test("no incluye tarifas, fianzas, costes ni contactos de la propiedad", () => {
    const sensibles = entrada("1", "A", { gestion: { tarifaRodaje: "1500", contacto: "Marta Ruiz", telefono: "600123123", email: "m@x.es", costes: { fianza: "900", tasas: "120" }, notasNegociacion: "Rebaja 10%" } });
    const csv = L.csv.generarCsv(L.p.tablaParte([L.p.filaDeParte(sensibles)]));
    assert.doesNotMatch(csv, /1500|Marta|600123123|m@x\.es|900|120|Rebaja/);
    assert.doesNotMatch(L.p.COLUMNAS_PARTE.join(" "), /tarifa|fianza|coste|contacto|tel[eé]fono|correo|negociaci/i);
  });

  test("el nombre del archivo se limpia y el parte vacío solo trae la cabecera", () => {
    assert.equal(L.csv.nombreDeArchivo("Mi Película: Día 1"), "mi-pelicula-dia-1");
    assert.equal(L.p.tablaParte([]).length, 1);
  });
});

describe("el parte de localizaciones es solo para el equipo interno", () => {
  test("solo lo importa el Explorador y solo se abre con ocultarInterno apagado y permiso de gestión", () => {
    const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
    assert.deepEqual(todos.filter((f) => /(?:from |import\()"[^"]*[/]ParteLocalizaciones"/.test(fuente(f))), ["app/components/ExploradorLocalizaciones.tsx"]);
    assert.deepEqual(todos.filter((f) => /from "[^"]*[/]parte-localizaciones"/.test(fuente(f)) && f !== "lib/parte-localizaciones.ts").sort(), ["app/components/ExploradorLocalizaciones.tsx", "app/components/ParteLocalizaciones.tsx"]);
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{parteAbierto && !ocultarInterno && puedeGestionarReal && \(\s*<ParteLocalizaciones/);
    // La acción del menú vive dentro del bloque !ocultarInterno.
    const accion = e.indexOf("data-exportar-parte");
    const apertura = e.lastIndexOf("{!ocultarInterno && (", accion);
    assert.ok(apertura > e.lastIndexOf("{puedeGestionarReal && (", accion) && accion - apertura < 400);
  });

  test("exporta lo que se ve: las localizaciones ya filtradas del catálogo", () => {
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /filas=\{filtradas\.map\(\(localizacion\) =>\s*filaDeParte\(/);
  });

  test("la copia imprimible solo existe con el diálogo abierto y se oculta en pantalla", () => {
    const c = fuente("app/components/ParteLocalizaciones.tsx");
    assert.match(c, /print:hidden/);
    assert.match(c, /locamad-doc-print locamad-doc-print-parte/);
    assert.match(c, /Escape/);
  });

  test("las superficies de cliente y el servidor no conocen el parte", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/PresentacionCliente.tsx", "app/components/packProduccion.ts"]) {
      assert.doesNotMatch(fuente(f), /parte-localizaciones|ParteLocalizaciones/, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /parte-localizaciones/, f);
  });

  test("los datos nuevos viven en el JSONB existente: el esquema de Supabase y sus políticas no cambian", () => {
    for (const f of ["lib/epoca-anacronismos.ts", "lib/tramos-jornada.ts", "lib/parte-localizaciones.ts", "app/components/EpocaAnacronismos.tsx", "app/components/TramosJornada.tsx", "app/components/ParteLocalizaciones.tsx"]) {
      assert.doesNotMatch(fuente(f), /from "[^"]*supabase|fetch\(|localStorage\.|sessionStorage\./i, f);
    }
    for (const f of ["supabase/sync_schema.sql", "supabase/schema.sql"]) assert.doesNotMatch(fuente(f), /anacronismos|parte_localizaciones|tramos_jornada/i, f);
    const sentencias = fuente("supabase/sync_schema.sql").split("\n").filter((linea) => !linea.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(sentencias, /drop\s+table|truncate|delete\s+from/i);
  });

  test("traducciones al inglés de lo nuevo", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Época y anacronismos", "Nivel de adecuación a la época", "Adecuada / limpia", "Requiere intervención / arte", "Anacronismos marcados", "Elementos a favor", "A ocultar o corregir", "Exportar parte de localizaciones"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });
});
