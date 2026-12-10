// Mejora 20 (Mejora 19 del plan): sala de aprobación del cliente / dirección, expediente de permisos con semáforo de plazos y
// checklist de Tech Scout por departamento. Lógica pura, la ruta pública de valoraciones (con dobles) y comprobaciones de
// privacidad: expediente, tasas, plazos y checklist no salen del equipo de gestión; no se toca el esquema ni la RLS.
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
let ruta;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora20-"));
  const entrada = join(temporal, "entrada.tsx");
  const doble = (nombre, contenido) => {
    const destino = join(temporal, nombre);
    writeFileSync(destino, contenido);
    return destino;
  };
  const vacio = doble("vacio.mjs", "export {};\n");
  const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    ["valoracion-cliente", "valoracion-registro", "firma-cliente", "supabase-mapeo", "privacidad", "presentacion-cliente", "tramite-permiso", "expediente-plazos", "tech-scout", "historial-ficha"]
      .map((m) => `export * as ${m.replace(/-/g, "_")} from "${de(`lib/${m}`)}";`)
      .join("\n"),
  );
  const comun = { bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json"), jsx: "automatic", external: ["@supabase/supabase-js", "react", "react/jsx-runtime"] };
  const salida = join(temporal, "lib.mjs");
  await build({ ...comun, entryPoints: [entrada], outfile: salida, alias: { "server-only": vacio } });
  L = await import(pathToFileURL(salida).href);

  // La firma del enlace se calcula con el secreto de sesión.
  process.env.NEXTAUTH_SECRET = "secreto-de-prueba";

  // La ruta pública, con la presentación, Supabase, la sesión y la lista de eliminadas sustituidas por dobles.
  const salidaRuta = join(temporal, "ruta.mjs");
  await build({
    ...comun,
    entryPoints: [join(RAIZ, "app/api/valoracion/route.ts")],
    outfile: salidaRuta,
    alias: {
      "server-only": vacio,
      "@/lib/supabase-servidor": doble("supabase.mjs", "export const clienteServicio = () => globalThis.__supabase;\n"),
      "@/lib/presentacion-servidor": doble("presentacion.mjs", "export const cargarPresentacion = async (id) => globalThis.__presentacion(id);\n"),
      "next-auth/next": doble("next-auth.mjs", "export const getServerSession = async () => globalThis.__sesion ?? null;\n"),
      "@/auth": doble("auth.mjs", "export const authOptions = {};\n"),
      "@/lib/espacio-servidor": doble("espacio-servidor.mjs", "export const ambitoDeSesionServidor = async () => globalThis.__ambito;\n"),
      "@/lib/eliminadas-servidor": doble("eliminadas.mjs", "export const leerEliminadas = async () => globalThis.__eliminadas ?? [];\n"),
    },
  });
  ruta = await import(pathToFileURL(salidaRuta).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const fuente = (r) => readFileSync(join(RAIZ, r), "utf8");
function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const completo = join(RAIZ, dir, nombre);
    if (statSync(completo).isDirectory()) salida.push(...ficherosDe(join(dir, nombre)));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, completo).replace(/\\/g, "/"));
  }
  return salida;
}

const REVISOR = "11111111-2222-3333-4444-555555555555";
const PETICION = { proyecto: "p1", localizacion: "loc1", revisor: REVISOR, nombre: "Marta", valor: "favorita", nota: "La luz de tarde es perfecta", reacciones: [] };
const AHORA = new Date(Date.UTC(2027, 2, 1, 10, 0, 0));

const FILA = {
  id: "loc1",
  title: "Palacete",
  category: "Interior",
  district: "Centro",
  address: "Calle Falsa 1",
  municipality: "Madrid",
  lat: 40.4,
  lng: -3.7,
  status: "APROBADA",
  project_id: "p1",
  power_kw: 15,
  clearance_m: null,
  has_basecamp: false,
  has_water: true,
  verification_status: "visitado",
  zbedep: false,
  photos: [],
  checklist: [],
  notes: "Nota interna del equipo",
  extra: {
    ficha: {},
    gestion: {
      tarifaRodaje: "900",
      contacto: "Pepe Propietario",
      tramite: { estado: "presentado", expediente: "EXP-77", ayuntamiento: "Junta de Centro", fechaPresentacion: "2027-03-01", plazoHabiles: 10 },
      costes: { tasas: "320" },
      techScout: { checks: {}, puntos: ["foto.sol"] },
    },
  },
};

// ---------------------------------------------------------------- Valoraciones: lógica
describe("Valoración del cliente / dirección", () => {
  test("solo existen Favorita, Posible y Descartada", () => {
    assert.deepEqual(L.valoracion_cliente.VALORES_CLIENTE.map((v) => v.etiqueta), ["Favorita / Encaja", "Posible", "Descartada"]);
  });

  test("la petición se valida y el texto ajeno se limpia y recorta", () => {
    const v = L.valoracion_cliente.validarValoracion({ ...PETICION, nombre: `  Marta\u0000\u202e  ${"x".repeat(80)}`, nota: `a\n\n   b${"y".repeat(400)}`, tarifa: "1" });
    assert.ok(v.nombre.startsWith("Marta x"));
    assert.equal(v.nombre.length, L.valoracion_cliente.MAX_NOMBRE_REVISOR);
    assert.ok(v.nota.startsWith("a b"));
    assert.equal(v.nota.length, L.valoracion_cliente.MAX_NOTA_CLIENTE);
    assert.equal("tarifa" in v, false);
    for (const mala of [{ ...PETICION, valor: "genial" }, { ...PETICION, proyecto: "a b" }, { ...PETICION, localizacion: "../x" }, { ...PETICION, revisor: "corto" }, null, []]) {
      assert.equal(L.valoracion_cliente.validarValoracion(mala), null);
    }
  });

  test("una por navegador y proyecto, con un tope por localización", () => {
    let lista = [];
    const con = (revisor, valor, n) => L.valoracion_cliente.conValoracion(lista, { proyecto: "p1", revisor, valor, t: new Date(Date.UTC(2027, 0, 1, 0, n)).toISOString() });
    lista = con(REVISOR, "posible", 0);
    lista = con(REVISOR, "descartada", 1);
    assert.deepEqual(lista.map((v) => v.valor), ["descartada"]);
    for (let i = 0; i < 30; i += 1) lista = con(`revisor-numero-${i}`, "favorita", 2 + i);
    assert.equal(lista.length, L.valoracion_cliente.MAX_VALORACIONES);
    assert.equal(L.valoracion_cliente.resumenValoraciones(lista).ultima.revisor, "revisor-numero-29");
  });

  test("escribir una valoración solo cambia clienteFeedback y el historial, sin copiar la nota a este", () => {
    const antes = structuredClone(FILA.extra);
    const extra = L.valoracion_registro.extraConValoracion(FILA.extra, PETICION, AHORA);
    assert.deepEqual(FILA.extra, antes, "no se modifica la entrada");
    assert.deepEqual(extra.ficha, antes.ficha);
    const { historial, ...gestion } = extra.gestion;
    assert.deepEqual(gestion, antes.gestion);
    assert.equal(historial.length, 1);
    assert.equal(historial[0].tipo, "cliente");
    assert.equal(historial[0].texto, "Valoración de Marta: Favorita");
    assert.doesNotMatch(JSON.stringify(historial), /luz de tarde/);
    assert.equal(extra.clienteFeedback[0].nota, PETICION.nota);
  });

  test("las valoraciones no pueden desplazar el historial del equipo", () => {
    let extra = { gestion: { historial: [{ t: "2027-01-01T00:00:00.000Z", tipo: "estado", texto: "Estado: A → B" }] } };
    for (let i = 0; i < 25; i += 1) extra = L.valoracion_registro.extraConValoracion(extra, { ...PETICION, revisor: `revisor-numero-${i}` }, new Date(Date.UTC(2027, 1, 1, i)));
    const historial = extra.gestion.historial;
    assert.equal(historial.filter((e) => e.tipo === "cliente").length, L.valoracion_registro.MAX_HISTORIAL_CLIENTE);
    assert.equal(historial.filter((e) => e.tipo === "estado").length, 1);
  });

  test("al guardar el equipo, las valoraciones del servidor se conservan y no se pueden inventar ni borrar", () => {
    const guardada = { extra: L.valoracion_registro.extraConValoracion(FILA.extra, PETICION, AHORA) };
    const falsa = { proyecto: "p1", revisor: "falsificado-000", valor: "favorita", t: AHORA.toISOString() };
    const entrante = {
      ...FILA,
      extra: {
        soloFeedback: true,
        clienteFeedback: [falsa],
        gestion: {
          clienteFeedback: [falsa],
          tarifaRodaje: "950",
          historial: [
            { t: "2027-03-02T10:00:00.000Z", tipo: "cliente", texto: "Valoración inventada: Favorita" },
            { t: "2027-03-02T11:00:00.000Z", tipo: "presupuesto", texto: "Tarifa de rodaje: 900 → 950" },
          ],
        },
      },
    };
    const fila = L.valoracion_registro.conservarValoracion(entrante, guardada);
    assert.deepEqual(fila.extra.clienteFeedback, guardada.extra.clienteFeedback);
    assert.equal("soloFeedback" in fila.extra, false);
    assert.equal("clienteFeedback" in fila.extra.gestion, false);
    assert.equal(fila.extra.gestion.tarifaRodaje, "950");
    assert.deepEqual(fila.extra.gestion.historial.map((e) => e.texto), ["Valoración de Marta: Favorita", "Tarifa de rodaje: 900 → 950"]);
    const nueva = L.valoracion_registro.conservarValoracion(entrante, undefined);
    assert.equal("clienteFeedback" in nueva.extra, false);
  });

  test("producción la recibe en gestion.clienteFeedback y nunca la vuelve a subir", () => {
    const fila = { ...FILA, extra: L.valoracion_registro.extraConValoracion(FILA.extra, PETICION, AHORA) };
    const { gestion } = L.supabase_mapeo.datosDesdeFila(fila);
    assert.equal(gestion.clienteFeedback[0].valor, "favorita");
    const subida = L.supabase_mapeo.localizacionAFila(L.supabase_mapeo.localizacionDesdeFila(fila), gestion, "APROBADA", "");
    assert.equal("clienteFeedback" in subida.extra.gestion, false);
    assert.equal("clienteFeedback" in subida.extra, false);
  });

  test("las ráfagas agrupadas en el servidor no se duplican en el historial local", () => {
    const una = L.valoracion_registro.extraConValoracion({}, PETICION, AHORA);
    const dos = L.valoracion_registro.extraConValoracion(una, { ...PETICION, valor: "posible" }, new Date(AHORA.getTime() + 60_000));
    const local = L.valoracion_registro.historialDesdeServidor(una.gestion.historial, dos.gestion.historial);
    assert.deepEqual(local.map((e) => e.texto), ["Valoración de Marta: Posible"]);
  });

  test("ni invitados ni el enlace de cliente reciben valoraciones, expediente, tasas, plazos ni checklist", () => {
    const fila = { ...FILA, extra: L.valoracion_registro.extraConValoracion(FILA.extra, PETICION, AHORA) };
    const secretos = /luz de tarde|Marta|EXP-77|Junta de Centro|2027-03-01|"320"|"900"|Pepe Propietario|Nota interna|foto\.sol|clienteFeedback|tramite|techScout|plazoHabiles/;
    assert.doesNotMatch(JSON.stringify(L.privacidad.filaDeConsulta(fila)), secretos);
    const presentacion = L.presentacion_cliente.construirPresentacion([], [fila], "p1");
    assert.equal(presentacion.length, 1);
    assert.doesNotMatch(JSON.stringify(presentacion), secretos);
  });
});

// ---------------------------------------------------------------- Ruta pública
function baseDeDatos(inicial) {
  const estado = { fila: inicial, escrituras: [], conflictos: 0 };
  const tabla = {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: estado.fila ? structuredClone(estado.fila) : null, error: null }) }) }),
    update(cambios) {
      const filtros = {};
      const consulta = {
        eq: (campo, valor) => ((filtros[campo] = valor), consulta),
        select: async () => {
          if (estado.conflictos > 0) {
            estado.conflictos -= 1;
            return { data: [], error: null };
          }
          estado.escrituras.push({ tipo: "update", cambios, filtros });
          return { data: [{ id: filtros.id }], error: null };
        },
      };
      return consulta;
    },
    insert(fila) {
      return { select: async () => (estado.escrituras.push({ tipo: "insert", fila }), { data: [{ id: fila.id }], error: null }) };
    },
  };
  estado.cliente = { from: () => tabla };
  return estado;
}

let ip = 0;
async function enviar(cuerpo, { origen = "http://app.test", direccion } = {}) {
  const peticion = new Request("http://app.test/api/valoracion", {
    method: "POST",
    headers: { "Content-Type": "application/json", host: "app.test", "x-forwarded-for": direccion ?? `10.1.0.${(ip += 1)}`, ...(origen ? { origin: origen } : {}) },
    // Salvo que el caso diga otra cosa, el envío llega desde el enlace firmado de su proyecto.
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify({ firma: L.firma_cliente.firmarProyecto(cuerpo.proyecto), ...cuerpo }),
  });
  const respuesta = await ruta.POST(peticion);
  return { estado: respuesta.status, cuerpo: await respuesta.json() };
}

function preparar(fila = null) {
  const db = baseDeDatos(fila);
  globalThis.__supabase = db.cliente;
  globalThis.__eliminadas = [];
  globalThis.__presentacion = (id) => (id === "p1" ? { localizaciones: [{ id: "loc1", nombre: "Palacete", latitud: 40.4, longitud: -3.7 }] } : null);
  return db;
}

describe("POST /api/valoracion (pública, sin sesión)", () => {
  test("solo escribe extra, condicionado a que nadie haya guardado entre medias, y no devuelve nada guardado", async () => {
    const db = preparar({ id: "loc1", extra: FILA.extra, updated_at: "2027-03-01T09:00:00Z" });
    const r = await enviar(PETICION);
    assert.equal(r.estado, 200);
    assert.deepEqual(Object.keys(r.cuerpo).sort(), ["ok"]);
    assert.doesNotMatch(JSON.stringify(r.cuerpo), /EXP-77|900|Pepe/);
    assert.equal(db.escrituras.length, 1);
    assert.deepEqual(Object.keys(db.escrituras[0].cambios), ["extra"]);
    assert.deepEqual(db.escrituras[0].filtros, { id: "loc1", updated_at: "2027-03-01T09:00:00Z" });
    assert.equal(db.escrituras[0].cambios.extra.gestion.tarifaRodaje, "900");
  });

  test("si la ficha cambió mientras tanto, se vuelve a leer y se reintenta", async () => {
    const db = preparar({ id: "loc1", extra: {}, updated_at: "x" });
    db.conflictos = 1;
    assert.equal((await enviar(PETICION)).estado, 200);
    assert.equal(db.escrituras.length, 1);
  });

  test("sin fila en Supabase crea una portadora, que no aporta datos a la presentación", async () => {
    const db = preparar(null);
    assert.equal((await enviar(PETICION)).estado, 200);
    const { fila } = db.escrituras[0];
    assert.equal(db.escrituras[0].tipo, "insert");
    assert.equal(fila.project_id, null);
    assert.deepEqual(fila.photos, []);
    assert.ok(L.valoracion_cliente.esFilaPortadora(fila));
    assert.match(fuente("lib/presentacion-servidor.ts"), /!esFilaPortadora\(fila\)/);
  });

  test("solo se valora lo que el enlace enseña", async () => {
    for (const cambio of [{ localizacion: "otra" }, { proyecto: "p2" }]) {
      const db = preparar();
      assert.equal((await enviar({ ...PETICION, ...cambio })).estado, 404);
      assert.equal(db.escrituras.length, 0);
    }
    const db = preparar();
    globalThis.__eliminadas = ["loc1"];
    assert.equal((await enviar(PETICION)).estado, 404);
    assert.equal(db.escrituras.length, 0);
  });

  test("rechaza otro origen, cuerpos inválidos o enormes y la falta de Supabase", async () => {
    const db = preparar();
    assert.equal((await enviar(PETICION, { origen: "http://otra.test" })).estado, 403);
    assert.equal((await enviar(PETICION, { origen: null })).estado, 403);
    assert.equal((await enviar("no es json")).estado, 400);
    assert.equal((await enviar({ ...PETICION, valor: "x" })).estado, 400);
    assert.equal((await enviar({ ...PETICION, nota: "n".repeat(5000) })).estado, 413);
    assert.equal(db.escrituras.length, 0);
    globalThis.__supabase = null;
    assert.equal((await enviar(PETICION)).estado, 503);
  });

  test("freno por IP", async () => {
    preparar();
    let ultimo;
    for (let i = 0; i < 152; i += 1) ultimo = await enviar("x", { direccion: "10.9.9.9" });
    assert.equal(ultimo.estado, 429);
  });

  test("solo expone POST", () => {
    assert.deepEqual([...fuente("app/api/valoracion/route.ts").matchAll(/export async function (\w+)/g)].map((m) => m[1]), ["POST"]);
  });
});

// ---------------------------------------------------------------- Expediente y plazos
describe("Expediente y plazos administrativos", () => {
  const HOY = "2027-03-01"; // lunes
  const RODAJE = "2027-03-22"; // quince días hábiles después
  const evaluar = (tramite, rodaje = RODAJE, sugerido) => L.expediente_plazos.evaluarExpediente(tramite, rodaje, HOY, sugerido);

  test("estados: Borrador, Presentado, Subsanación, Concedido y Denegado (se conserva «Tasa pagada»)", () => {
    assert.deepEqual(L.tramite_permiso.ESTADOS_TRAMITE.map((e) => e.etiqueta), ["Borrador", "Presentado", "Tasa pagada", "Subsanación", "Concedido", "Denegado"]);
  });

  test("normaliza los campos nuevos", () => {
    const t = L.tramite_permiso.leerTramite({ ayuntamiento: "Junta de Centro", fechaPresentacion: "2027-02-30", plazoHabiles: "15" });
    assert.deepEqual(t, { ayuntamiento: "Junta de Centro", plazoHabiles: 15 });
    for (const plazo of [0, -1, 1.5, 500, "abc"]) assert.equal(L.tramite_permiso.leerTramite({ plazoHabiles: plazo }).plazoHabiles, undefined);
  });

  test("denegado y subsanación se reflejan en los campos antiguos y se deshacen al cambiar de estado", () => {
    const denegado = L.tramite_permiso.cambiosDeTramite({ estado: "denegado" }, {});
    assert.equal(denegado.permisoEstado, "DENEGADO");
    assert.equal(L.tramite_permiso.cambiosDeTramite({ estado: "subsanacion" }, denegado).permisoEstado, "EN_TRAMITE");
    assert.equal(L.tramite_permiso.cambiosDeTramite({}, denegado).permisoEstado, "");
    assert.equal(L.tramite_permiso.cambiosDeTramite({ estado: "presentado" }, { permisoEstado: "DENEGADO" }).permisoEstado, "DENEGADO", "lo anotado a mano se respeta");
    assert.equal(L.tramite_permiso.evaluarTramite({ estado: "denegado" }, HOY).texto, "Permiso denegado");
    assert.equal(L.tramite_permiso.evaluarTramite({ estado: "subsanacion" }, HOY).nivel, "urgente");
  });

  test("semáforo antes de presentar", () => {
    assert.equal(evaluar({}, undefined).semaforo, "neutro");
    assert.deepEqual([evaluar({ plazoHabiles: 10 }).semaforo, evaluar({ plazoHabiles: 10 }).fecha], ["verde", "2027-03-08"]);
    assert.equal(evaluar({ plazoHabiles: 15 }).semaforo, "ambar", "hoy es el último día");
    assert.equal(evaluar({ plazoHabiles: 30 }).semaforo, "rojo");
    assert.equal(evaluar({}, RODAJE, 10).plazo, 10, "usa el plazo orientativo de la ficha");
    assert.equal(evaluar({ plazoHabiles: 10 }, "2027-02-01").semaforo, "rojo", "rodaje pasado sin permiso");
    assert.equal(evaluar({ plazoHabiles: 10 }).diasHastaRodaje, 15);
  });

  test("semáforo una vez presentado", () => {
    const presentado = (plazoHabiles, extra = {}) => evaluar({ estado: "presentado", fechaPresentacion: HOY, plazoHabiles, ...extra });
    assert.deepEqual([presentado(10).semaforo, presentado(10).resolucionPrevista], ["verde", "2027-03-15"]);
    assert.equal(presentado(13).semaforo, "ambar");
    assert.equal(presentado(20).semaforo, "rojo");
    assert.equal(presentado(10, { estado: "subsanacion" }).semaforo, "ambar");
    assert.equal(evaluar({ estado: "concedido" }).semaforo, "verde");
    assert.equal(evaluar({ estado: "denegado" }).semaforo, "rojo");
  });

  test("los cambios del expediente quedan en el historial", () => {
    const cambios = L.historial_ficha.cambiosConHistorial({}, { tramite: { fechaPresentacion: HOY, plazoHabiles: 15, ayuntamiento: "Junta de Centro" } }, { ahora: AHORA });
    assert.deepEqual(cambios.historial.map((e) => e.campo).sort(), ["tramite.ayuntamiento", "tramite.fechaPresentacion", "tramite.plazoHabiles"]);
    assert.ok(cambios.historial.some((e) => e.texto === "Plazo legal estimado: — → 15 días hábiles"));
  });
});

// ---------------------------------------------------------------- Tech Scout
describe("Visita técnica por departamento", () => {
  test("cuatro departamentos, con puntos únicos", () => {
    const d = L.tech_scout.DEPARTAMENTOS_VISITA;
    assert.deepEqual(d.map((x) => x.etiqueta), ["Fotografía / Eléctricos", "Sonido Directo", "Arte / Ambientación", "Localizaciones / Accesos"]);
    const ids = d.flatMap((x) => x.puntos.map((p) => p.id));
    assert.equal(new Set(ids).size, ids.length);
  });

  test("marca, desmarca y calcula el porcentaje", () => {
    let t = L.tech_scout.conPunto(undefined, "foto.sol", true);
    t = L.tech_scout.conPunto(t, "sonido.ruido", true);
    t = L.tech_scout.conPunto(t, "inventado", true);
    assert.deepEqual(t.puntos, ["foto.sol", "sonido.ruido"]);
    const avance = L.tech_scout.avanceVisita(t);
    assert.deepEqual([avance.hechos, avance.total, avance.porcentaje], [2, 12, 17]);
    assert.equal(avance.departamentos[0].porcentaje, 33);
    assert.deepEqual(L.tech_scout.conPunto(t, "foto.sol", false).puntos, ["sonido.ruido"]);
    assert.deepEqual(L.tech_scout.conCheck(t, "ruido", "ok").puntos, t.puntos, "la viabilidad no borra la visita");
  });
});

// ---------------------------------------------------------------- Privacidad en la interfaz
describe("Privacidad y compatibilidad", () => {
  const x = () => fuente("app/components/ExploradorLocalizaciones.tsx");

  test("las valoraciones recibidas solo se muestran a quien gestiona", () => {
    for (const marca of ["<InsigniaValoracion", "<ValoracionRecibida"]) {
      const posiciones = [...x().matchAll(new RegExp(marca, "g"))].map((m) => m.index);
      assert.ok(posiciones.length > 0, marca);
      for (const i of posiciones) assert.match(x().slice(Math.max(0, i - 200), i), /!ocultarInterno/, marca);
    }
    assert.match(x(), /valoracion: resumenValoraciones\(gestion\?\.clienteFeedback\)\.ultima,/);
  });

  test("la presentación de cliente no recibe valoraciones ni importa nada interno nuevo", () => {
    for (const f of ["app/components/PresentacionCliente.tsx", "app/components/FichaPresentacion.tsx", "app/components/SelectorValoracion.tsx", "lib/presentacion-cliente.ts", "app/components/DossierPresentacion.tsx", "app/components/DossierEditorial.tsx"]) {
      assert.doesNotMatch(fuente(f), /clienteFeedback|ValoracionRecibida|valoracion-registro|expediente-plazos|tramite-permiso|tech-scout|costes-localizacion/, f);
    }
    assert.doesNotMatch(fuente("lib/valoracion-cliente.ts"), /^import /m, "el módulo que llega al cliente no arrastra nada");
    for (const f of ["lib/expediente-plazos.ts"]) {
      const importadores = [...ficherosDe("app"), ...ficherosDe("lib")].filter((a) => new RegExp(`from "[^"]*[/]${f.slice(4, -3)}"`).test(fuente(a))).sort();
      assert.deepEqual(importadores, ["app/components/PanelControlProyecto.tsx", "app/components/PermisoRodaje.tsx", "lib/pack-operativo.ts", "lib/panel-ejecutivo.ts"]);
    }
  });

  test("la sincronización del equipo conserva lo del servidor y oculta las portadoras a quien consulta", () => {
    const r = fuente("app/api/supabase/localizaciones/route.ts");
    assert.match(r, /conservarValoracion\(conservarEconomia\(fila, guardada\), guardada\)/);
    assert.match(r, /esFilaPortadora\(fila\) \? \[\] : \[filaDeConsulta\(fila\)\]/);
  });

  test("no se toca el esquema de Supabase ni las políticas RLS", () => {
    for (const f of readdirSync(join(RAIZ, "supabase")).filter((n) => n.endsWith(".sql"))) {
      assert.doesNotMatch(fuente(`supabase/${f}`), /clienteFeedback|soloFeedback|fechaPresentacion|plazoHabiles/i, f);
    }
  });
});
