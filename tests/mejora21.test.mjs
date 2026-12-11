// Mejora 21 (Mejora 20 del plan): Lookbook y valoraciones del enlace de cliente unificados, enlace firmado, Panel Ejecutivo
// de Proyecto y Pack de Producción. Lógica pura, la ruta de valoraciones (con dobles) y comprobaciones de privacidad.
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
let rutaFirma;

before(async () => {
  process.env.NEXTAUTH_SECRET = "secreto-de-prueba";
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora21-"));
  const doble = (nombre, contenido) => {
    const destino = join(temporal, nombre);
    writeFileSync(destino, contenido);
    return destino;
  };
  const vacio = doble("vacio.mjs", "export {};\n");
  const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  const entrada = doble(
    "entrada.ts",
    ["valoracion-cliente", "mis-valoraciones", "firma-cliente", "invitaciones", "panel-ejecutivo", "pack-operativo", "eliminadas"]
      .map((m) => `export * as ${m.replace(/-/g, "_")} from "${de(`lib/${m}`)}";`)
      .join("\n"),
  );
  const comun = { bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json"), jsx: "automatic", external: ["@supabase/supabase-js", "react", "react/jsx-runtime"] };
  const salida = join(temporal, "lib.mjs");
  await build({ ...comun, entryPoints: [entrada], outfile: salida, alias: { "server-only": vacio } });
  L = await import(pathToFileURL(salida).href);

  const sesion = {
    "next-auth/next": doble("next-auth.mjs", "export const getServerSession = async () => globalThis.__sesion ?? null;\n"),
    "@/auth": doble("auth.mjs", "export const authOptions = {};\n"),
    "@/lib/espacio-servidor": doble("espacio-servidor.mjs", "export const ambitoDeSesionServidor = async () => globalThis.__ambito;\nexport const espacioDeSesion = () => globalThis.__espacio;\n"),
    "server-only": vacio,
  };
  const compilar = async (archivo, alias) => {
    const destino = join(temporal, archivo.replace(/[^A-Za-z0-9]+/g, "_") + ".mjs");
    await build({ ...comun, entryPoints: [join(RAIZ, archivo)], outfile: destino, alias });
    return import(pathToFileURL(destino).href);
  };
  ruta = await compilar("app/api/valoracion/route.ts", {
    ...sesion,
    "@/lib/supabase-servidor": doble("supabase.mjs", "export const clienteServicio = () => globalThis.__supabase;\n"),
    "@/lib/presentacion-servidor": doble("presentacion.mjs", "export const cargarPresentacion = async () => ({ localizaciones: [{ id: 'loc1', nombre: 'Palacete' }] });\n"),
    "@/lib/eliminadas-servidor": doble("eliminadas.mjs", "export const leerEliminadas = async () => [];\n"),
  });
  rutaFirma = await compilar("app/api/valoracion/firma/route.ts", sesion);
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

// ---------------------------------------------------------------- Un solo esquema
describe("Lookbook y enlace de cliente comparten esquema", () => {
  test("reacciones o nota sin valor son una valoración; todo vacío equivale a retirarla", () => {
    const v = L.valoracion_cliente;
    const base = { proyecto: "p1", localizacion: "loc1", revisor: REVISOR };
    const soloReaccion = v.validarValoracion({ ...base, valor: "", reacciones: ["Me encanta la luz", "inventada"] });
    assert.deepEqual(soloReaccion.reacciones, ["Me encanta la luz"]);
    assert.equal(v.valoracionVacia(soloReaccion), false);
    assert.equal(v.valoracionVacia(v.validarValoracion({ ...base, valor: "", nota: "  " })), true);
    const lista = v.conValoracion([], { proyecto: "p1", revisor: REVISOR, valor: "favorita", t: "2027-01-01T00:00:00.000Z" });
    assert.deepEqual(v.conValoracion(lista, { proyecto: "p1", revisor: REVISOR, valor: "", t: "2027-01-02T00:00:00.000Z" }), []);
  });

  test("una entrada por proyecto y localización, con revisiones para saber qué falta por enviar", () => {
    const m = L.mis_valoraciones;
    let todas = m.conCambio({}, "p1", "loc1", { valor: "favorita" });
    todas = m.conCambio(todas, "p1", "loc1", { valor: "descartada", nota: "<b>Mucho</b> ruido" });
    assert.deepEqual(Object.keys(todas.p1), ["loc1"]);
    assert.equal(todas.p1.loc1.valor, "descartada");
    assert.equal(todas.p1.loc1.nota.trim(), "Mucho ruido");
    assert.deepEqual(m.pendientesDe(todas, "p1"), ["loc1"]);
    todas = m.trasEnvio(todas, "p1", "loc1", todas.p1.loc1.rev);
    assert.deepEqual(m.pendientesDe(todas, "p1"), []);
    // Al retirarla se conserva la entrada vacía hasta que producción lo sepa; entonces desaparece.
    todas = m.conCambio(todas, "p1", "loc1", { valor: "", nota: "" });
    assert.deepEqual(m.pendientesDe(todas, "p1"), ["loc1"]);
    assert.deepEqual(m.leerMisValoraciones(JSON.parse(JSON.stringify(todas))), todas);
    assert.deepEqual(m.trasEnvio(todas, "p1", "loc1", todas.p1.loc1.rev), {});
  });

  test("el resumen de la reunión sale del mismo almacén", () => {
    const m = L.mis_valoraciones;
    let todas = m.conCambio({}, "p1", "a", { valor: "favorita" });
    todas = m.conCambio(todas, "p1", "b", { valor: "posible", reacciones: ["Buscar alternativa"], nota: "Quizá" });
    const texto = m.resumenDeReunion("Serie", [{ id: "a", nombre: "Palacio" }, { id: "b", nombre: "Nave" }], (id) => m.miValoracion(todas, "p1", id));
    assert.match(texto, /★ Favoritas \(1\)\n {2}· Palacio/);
    assert.match(texto, /◆ Posibles \(1\)\n {2}· Nave/);
    assert.match(texto, /Nave \[Buscar alternativa\]: Quizá/);
  });

  test("el Lookbook ya no usa un almacén aparte", () => {
    const l = fuente("app/components/Lookbook.tsx");
    assert.match(l, /useMisValoraciones/);
    assert.match(l, /cambiarValoracion\(canalDe\(/);
    assert.doesNotMatch(l, /sessionStorage|valoraciones-lookbook/);
    assert.equal(ficherosDe("lib").includes("lib/valoraciones-lookbook.ts"), false);
  });
});

// ---------------------------------------------------------------- Enlace firmado
describe("Enlace de cliente firmado", () => {
  test("la firma es del proyecto y no sirve para otro", () => {
    const f = L.firma_cliente;
    const firma = f.firmarProyecto("p1");
    assert.equal(firma.length, 32);
    assert.equal(f.firmaValida("p1", firma), true);
    for (const [proyecto, mala] of [["p2", firma], ["p1", `${firma.slice(0, -1)}_x`], ["p1", ""], ["p1", undefined]]) assert.equal(f.firmaValida(proyecto, mala), false);
  });

  test("viaja en el enlace de revisión", () => {
    assert.equal(L.invitaciones.enlaceRevision("https://a.test", "p1", "abc"), "https://a.test/?proyecto=p1&vista=cliente&firma=abc");
    assert.equal(L.invitaciones.enlaceRevision("https://a.test", "p1"), "https://a.test/?proyecto=p1&vista=cliente");
  });

  test("solo la entrega a quien gestiona el espacio del proyecto", async () => {
    const pedir = async (sesion, proyecto = "p1") => {
      globalThis.__sesion = sesion;
      globalThis.__espacio = "";
      const r = await rutaFirma.GET(new Request(`http://app.test/api/valoracion/firma?proyecto=${proyecto}`));
      return { estado: r.status, cuerpo: await r.json() };
    };
    assert.equal((await pedir(null)).estado, 401);
    assert.equal((await pedir({ user: { rol: "Cliente / Productora" } })).estado, 403);
  });

  test("sin firma ni sesión en el proyecto no se escribe nada", async () => {
    const escrituras = [];
    globalThis.__supabase = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        insert: (fila) => ({ select: async () => (escrituras.push(fila), { data: [{ id: fila.id }], error: null }) }),
      }),
    };
    let ip = 0;
    const enviar = async (extra) => {
      const cuerpo = { proyecto: "p1", localizacion: "loc1", revisor: REVISOR, valor: "favorita", ...extra };
      const r = await ruta.POST(new Request("http://app.test/api/valoracion", { method: "POST", headers: { host: "app.test", origin: "http://app.test", "x-forwarded-for": `10.2.0.${(ip += 1)}` }, body: JSON.stringify(cuerpo) }));
      return r.status;
    };
    globalThis.__sesion = null;
    assert.equal(await enviar({}), 403);
    assert.equal(await enviar({ firma: L.firma_cliente.firmarProyecto("p2") }), 403);
    globalThis.__sesion = { user: {} };
    globalThis.__ambito = { espacio: "otra-cuenta", invitadoEn: new Set(), proyectosInvitados: new Set(), proyectos: new Set() };
    assert.equal(escrituras.length, 0);
    globalThis.__sesion = null;
    assert.equal(await enviar({ firma: L.firma_cliente.firmarProyecto("p1") }), 200);
    assert.equal(escrituras.length, 1);
    // Retirar lo que no existe no crea filas.
    assert.equal(await enviar({ firma: L.firma_cliente.firmarProyecto("p1"), valor: "" }), 200);
    assert.equal(escrituras.length, 1);
  });
});

// ---------------------------------------------------------------- Panel Ejecutivo y Pack
const HOY = "2027-03-01";
const set = (id, estado, gestion = {}, extra = {}) => ({
  entrada: { id, nombre: `Set ${id}`, estado, tipoEspacio: "Interior", distritoBarrio: "Centro", esZbedepCentro: false, afeccionTrafico: null, metrosReserva: 0, jornadasAsignadas: null },
  estadoScouting: "EN_VALORACION",
  gestion,
  direccion: "Calle Mayor 1",
  municipio: "Madrid",
  latitud: 40.4,
  longitud: -3.7,
  potenciaKw: 15,
  tomaAgua: true,
  galiboM: null,
  contactos: [],
  ...extra,
});

const datos = () => {
  const sets = [
    set("confirmada", "APROBADA", { tarifaRodaje: "1000", jornadasRodaje: 2, permisoEstado: "APROBADO", contacto: "Pepe <Dueño>", telefono: "600111222", ambito: "Exterior", costes: { fianza: "300" }, cierre: { fianza: "depositada" } }),
    set("gestion", "PENDIENTE", { fechaRodaje: "2027-03-02", tramite: { estado: "presentado", expediente: "EXP-9", fechaPresentacion: "2027-02-26", plazoHabiles: 15 }, ambito: "Exterior", coverSet: { apta: false, planB: { id: "confirmada", nota: "Si llueve" } } }),
    set("valorada", "PROPUESTA", { clienteFeedback: [{ proyecto: "p1", revisor: REVISOR, valor: "favorita", nota: "Sí", t: "2027-02-27T10:00:00.000Z" }] }),
    set("ajena", "PROPUESTA", { clienteFeedback: [{ proyecto: "p2", revisor: REVISOR, valor: "favorita", t: "2027-02-27T10:00:00.000Z" }] }),
    set("fuera", "DESCARTADA", { fechaRodaje: "2027-01-01" }),
  ];
  return {
    proyectoId: "p1",
    sets,
    catalogoCover: sets.map((s) => ({ id: s.entrada.id, nombre: s.entrada.nombre, latitud: 40.4, longitud: -3.7, estado: s.entrada.estado, coverSet: s.gestion.coverSet })),
    jornadas: [{ titulo: "Día 1", fecha: "2027-03-05", localizaciones: ["gestion"] }],
    objetivo: 1000,
    hoy: HOY,
  };
};

describe("Panel Ejecutivo", () => {
  test("embudo, permisos y alertas", () => {
    const p = L.panel_ejecutivo.construirPanel(datos());
    assert.deepEqual(p.embudo.map((e) => [e.etiqueta, e.cantidad]), [["Propuesta", 1], ["En valoración", 1], ["En gestión", 1], ["Confirmada", 1], ["Descartada", 1]]);
    assert.deepEqual([p.permisos.base, p.permisos.concedido, p.permisos.tramite, p.permisos.pctConcedido, p.permisos.pctTramite], [2, 1, 1, 50, 50]);
    assert.deepEqual(p.alertas.map((a) => [a.id, a.nivel]), [["gestion", "rojo"]], "la descartada no alerta");
  });

  test("dinero como el Centro de Mando, cobertura y valoraciones del proyecto", () => {
    const p = L.panel_ejecutivo.construirPanel(datos());
    assert.equal(p.finanzas.comprometido.alquiler, 2000);
    assert.equal(p.finanzas.fianzas.porRecuperar, 300);
    assert.equal(p.finanzas.objetivo, 1000);
    assert.ok(p.finanzas.desviacionObjetivo > 0);
    assert.deepEqual(p.cobertura.confirmadasSinJornada, ["Set confirmada"]);
    assert.deepEqual([p.cobertura.exteriores, p.cobertura.cubiertos, p.cobertura.descubiertos], [2, 1, ["Set confirmada"]]);
    assert.deepEqual(p.valoraciones.recientes.map((v) => v.localizacionId), ["valorada"]);
    assert.equal(L.panel_ejecutivo.construirPanel({ ...datos(), proyectoId: "todos" }).valoraciones.total, 2);
  });

  test("el pack lleva solo confirmadas y en gestión, escapado, y el dinero solo si se pide", () => {
    const d = datos();
    const pack = { proyecto: "Serie <x>", hoy: HOY, panel: L.panel_ejecutivo.construirPanel(d), catalogoCover: d.catalogoCover, conEconomico: false };
    assert.deepEqual(L.pack_operativo.setsDelPack(pack.panel).map((f) => f.set.entrada.id), ["confirmada", "gestion"]);
    const html = L.pack_operativo.htmlPack(pack);
    assert.match(html, /Serie &lt;x&gt;/);
    assert.match(html, /Pepe &lt;Dueño&gt; · 600111222/);
    assert.match(html, /EXP-9/);
    assert.match(html, /Plan B: Set confirmada/);
    assert.doesNotMatch(html, /<Dueño>|Resumen económico|€|1000/);
    assert.match(L.pack_operativo.htmlPack({ ...pack, conEconomico: true }), /Resumen económico/);
    const csv = L.pack_operativo.csvSets(pack);
    assert.equal(csv.split("\r\n").length, 3);
    assert.doesNotMatch(csv, /Set fuera|Set valorada|€/);
  });
});

// ---------------------------------------------------------------- Privacidad
describe("Panel y Pack son internos", () => {
  const x = () => fuente("app/components/ExploradorLocalizaciones.tsx");

  test("solo se montan y se abren para quien gestiona, fuera de la vista de cliente", () => {
    assert.match(x(), /\{modalEjecutivo && !ocultarInterno && \(\s*<PanelEjecutivo/);
    assert.match(x(), /!ocultarInterno && \{ id: "panel-ejecutivo"/);
    const boton = x().indexOf('data-abrir-panel-ejecutivo=""');
    assert.match(x().slice(boton - 900, boton), /!vistaCliente && \([\s\S]*puedeGestionarReal && \(/);
  });

  test("quién importa cada módulo", () => {
    const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
    const importadores = (nombre) => todos.filter((f) => new RegExp(`(?:from |import\\()"[^"]*[/]${nombre}"`).test(fuente(f))).sort();
    assert.deepEqual(importadores("PanelEjecutivo"), ["app/components/ExploradorLocalizaciones.tsx"]);
    assert.deepEqual(importadores("pack-operativo"), ["app/components/PanelEjecutivo.tsx"]);
    // Estado documental y Plan de Rodaje (internos, ver mejora24).
    assert.deepEqual(importadores("panel-ejecutivo"), ["app/components/EstadoDocumental.tsx", "app/components/ExploradorLocalizaciones.tsx", "app/components/PanelEjecutivo.tsx", "lib/estado-documental.ts", "lib/pack-operativo.ts", "lib/plan-rodaje.ts"]);
    assert.deepEqual(importadores("firma-cliente"), ["app/api/valoracion/firma/route.ts", "app/api/valoracion/route.ts", "app/page.tsx"]);
  });

  test("la presentación de cliente no importa nada interno ni se toca la RLS", () => {
    for (const f of ["app/components/PresentacionCliente.tsx", "app/components/SelectorValoracion.tsx", "app/components/useMisValoraciones.ts", "lib/mis-valoraciones.ts", "app/components/Lookbook.tsx"]) {
      assert.doesNotMatch(fuente(f), /clienteFeedback|panel-ejecutivo|pack-operativo|centro-mando|tramite-permiso|expediente-plazos|costes-localizacion|firma-cliente/, f);
    }
    for (const f of readdirSync(join(RAIZ, "supabase")).filter((n) => n.endsWith(".sql"))) assert.doesNotMatch(fuente(`supabase/${f}`), /clienteFeedback|reacciones/i, f);
  });
});
