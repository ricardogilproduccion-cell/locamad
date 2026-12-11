// Mejora 24 (pedida como «Mejora 22»; ya había un mejora22.test.mjs): Plan de Rodaje y desglose de secuencias, Sala de
// Proyección y estado documental de la localización.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
let temporal;
let L;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora24-"));
  const entrada = join(temporal, "entrada.ts");
  const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    ["secuencias-localizacion", "plan-rodaje", "estado-documental", "sala-proyeccion", "panel-ejecutivo", "pack-operativo", "presupuesto-proyecto", "centro-mando", "expediente-plazos", "tramite-permiso", "privacidad", "presentacion-cliente", "historial-ficha", "jornada", "i18n"]
      .map((m) => `export * as ${m.replace(/-/g, "_")} from "${de(`lib/${m}`)}";`)
      .join("\n"),
  );
  const salida = join(temporal, "lib.mjs");
  await build({ entryPoints: [entrada], outfile: salida, bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json") });
  L = await import(pathToFileURL(salida).href);
});

after(() => rmSync(temporal, { recursive: true, force: true }));

const secuencia = (cambios = {}) => ({ id: "s1", numero: "12", efecto: "dia", ambientacion: "", minutos: 60, ...cambios });

const entradaDe = (id, nombre, cambios = {}) => ({
  id,
  nombre,
  estado: "APROBADA",
  tipoEspacio: "Palacio",
  estilo: null,
  direccion: "Calle Mayor 1",
  distritoBarrio: "Centro",
  municipio: "Madrid",
  latitud: 40.416,
  longitud: -3.703,
  esZbedepCentro: false,
  aparcamientoSer: null,
  ...cambios,
});

const sitio = (id, nombre, gestion = {}, cambios = {}) => ({
  id,
  nombre,
  latitud: 40.416,
  longitud: -3.703,
  exterior: false,
  zbedep: false,
  gestion,
  entrada: entradaDe(id, nombre),
  ...cambios,
});

const jornada = (id, fecha, ids, cambios = {}) => ({
  id,
  titulo: `Jornada ${id}`,
  fecha,
  horaInicio: "09:00",
  baseId: null,
  actualizada: "2026-01-01T00:00:00.000Z",
  paradas: ids.map((p) => ({ id: p, llegada: null, duracionMin: 45, nota: "", convocatoria: null, cargaDescarga: "", baseProd: "", acceso: "" })),
  ...cambios,
});

const paraRuta = (l) => ({ id: l.id, nombre: l.nombre, direccion: "", distrito: "", municipio: "Madrid", latitud: l.latitud, longitud: l.longitud, tipoEspacio: "", esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "", permisoEstado: "", permisoTipo: "", permisoFecha: "" });

const plan = (localizaciones, jornadas = [], proyectoId = "p1", catalogoCover = []) =>
  L.plan_rodaje.construirPlanRodaje({
    proyectoId,
    localizaciones,
    jornadas,
    catalogoJornada: localizaciones.map(paraRuta),
    catalogoCover,
    hoy: "2026-12-01",
  });

const CONCEDIDO = { permisoEstado: "APROBADO" };

describe("secuencias: campos del desglose", () => {
  test("lo guardado antes se lee igual, sin claves nuevas", () => {
    const [leida] = L.secuencias_localizacion.leerSecuencias([secuencia()]);
    assert.deepEqual(Object.keys(leida), ["id", "numero", "efecto", "ambientacion", "minutos"]);
  });

  test("conserva INT/EXT, octavos, sinopsis y referencias; descarta lo inválido", () => {
    const [leida] = L.secuencias_localizacion.leerSecuencias([secuencia({ ie: "ext", octavos: 11, sinopsis: "Llegada", coverSetId: "c", jornadaId: "j", proyectoId: "p" })]);
    assert.equal(leida.ie, "ext");
    assert.equal(leida.octavos, 11);
    assert.equal(leida.sinopsis, "Llegada");
    assert.deepEqual([leida.coverSetId, leida.jornadaId, leida.proyectoId], ["c", "j", "p"]);
    const [mala] = L.secuencias_localizacion.leerSecuencias([secuencia({ ie: "fuera", octavos: -3, sinopsis: "  ", coverSetId: 7 })]);
    assert.deepEqual(Object.keys(mala), ["id", "numero", "efecto", "ambientacion", "minutos"]);
  });

  test("páginas en octavos", () => {
    const { leerPaginas, formatoPaginas } = L.secuencias_localizacion;
    assert.deepEqual([leerPaginas("2"), leerPaginas("3/8"), leerPaginas("1 3/8"), leerPaginas("1,5")], [16, 3, 11, 12]);
    assert.deepEqual([leerPaginas(""), leerPaginas("abc"), leerPaginas("9/8"), leerPaginas("0")], [null, null, null, null]);
    assert.deepEqual([formatoPaginas(16), formatoPaginas(3), formatoPaginas(11)], ["2", "3/8", "1 3/8"]);
  });

  test("la línea de jornada incluye INT/EXT y sinopsis", () => {
    assert.equal(L.secuencias_localizacion.lineaSecuencia(secuencia({ ie: "int_ext", sinopsis: "Llegada", ambientacion: "Sin rótulos" })), "Sec. 12 · INT/EXT · Día · 1 h: Llegada — Sin rótulos");
  });
});

describe("plan de rodaje", () => {
  test("agrupa por jornada y por localización, y deja aparte lo que no tiene jornada", () => {
    const a = sitio("a", "Ateneo", { ...CONCEDIDO, secuencias: [secuencia({ id: "s2", numero: "10" }), secuencia({ id: "s3", numero: "2", octavos: 4 })] });
    const b = sitio("b", "Bodega", { ...CONCEDIDO, secuencias: [secuencia({ id: "s4", numero: "5" })] });
    const r = plan([b, a], [jornada("j2", "2026-12-21", ["a"])]);
    assert.deepEqual(r.porJornada.map((g) => g.id), ["j2", "sin-jornada"]);
    assert.deepEqual(r.porJornada[0].filas.map((f) => f.secuencia.numero), ["2", "10"]);
    assert.deepEqual(r.porLocalizacion.map((g) => g.titulo), ["Ateneo", "Bodega"]);
    assert.deepEqual(r.totales, { secuencias: 3, minutos: 180, octavos: 4, conAvisos: 0, sinJornada: 1 });
  });

  test("solo entran las secuencias del proyecto activo y las que no tienen proyecto", () => {
    const a = sitio("a", "Ateneo", { secuencias: [secuencia({ id: "x" }), secuencia({ id: "y", proyectoId: "p1" }), secuencia({ id: "z", proyectoId: "p2" })] });
    assert.deepEqual(plan([a]).filas.map((f) => f.secuencia.id).sort(), ["x", "y"]);
    assert.equal(plan([a], [], "todos").filas.length, 3);
  });

  test("elige la jornada marcada si la localización está en varias", () => {
    const a = sitio("a", "Ateneo", { secuencias: [secuencia({ jornadaId: "j2" }), secuencia({ id: "s2", jornadaId: "borrada" })] });
    const r = plan([a], [jornada("j1", "2026-12-20", ["a"]), jornada("j2", "2026-12-21", ["a"])]);
    assert.deepEqual(r.filas.map((f) => f.jornada.id), ["j2", "j1"]);
  });

  test("avisa de permiso no concedido, ZBEDEP y plazo", () => {
    const a = sitio("a", "Ateneo", { secuencias: [secuencia()], tramite: { estado: "presentado", fechaLimite: "2026-11-20" } }, { zbedep: true });
    const avisos = plan([a], [jornada("j1", "2026-12-21", ["a"])]).filas[0].avisos;
    assert.ok(avisos.some((v) => v.tipo === "permiso"));
    assert.ok(avisos.some((v) => v.tipo === "zbedep"));
    assert.ok(avisos.some((v) => v.tipo === "plazo"), JSON.stringify(avisos));
    assert.deepEqual(plan([sitio("a", "Ateneo", { ...CONCEDIDO, secuencias: [secuencia()] })]).filas[0].avisos, []);
    const aprobadaZbedep = sitio("a", "Ateneo", { ...CONCEDIDO, secuencias: [secuencia()] }, { zbedep: true, entrada: entradaDe("a", "Ateneo", { esZbedepCentro: true }) });
    assert.deepEqual(plan([aprobadaZbedep], [jornada("j1", "2026-12-02", ["a"])]).filas[0].avisos.map((v) => v.tipo), ["zbedep"], "con el permiso concedido no hay plazo que avisar");
    const denegado = plan([sitio("a", "Ateneo", { permisoEstado: "DENEGADO", secuencias: [secuencia()] })]).filas[0].avisos;
    assert.equal(denegado.find((v) => v.tipo === "permiso").nivel, "rojo");
  });

  test("margen de luz natural: solo exteriores de día, sumando lo que se rueda en el mismo sitio", () => {
    const con = (secuencias, horaInicio = "09:00") =>
      plan([sitio("a", "Ateneo", { ...CONCEDIDO, secuencias }, { exterior: true })], [jornada("j1", "2026-12-21", ["a"], { horaInicio })]);
    const luz = (r) => r.filas.flatMap((f) => f.avisos.filter((v) => v.tipo === "luz"));
    // 21 de diciembre en Madrid: unas 9 h 15 min de luz desde las 09:00.
    assert.equal(luz(con([secuencia({ minutos: 60 })])).length, 0);
    assert.equal(luz(con([secuencia({ minutos: 250 }), secuencia({ id: "s2", minutos: 250 })]))[0].nivel, "ambar");
    assert.equal(luz(con([secuencia({ minutos: 600 })]))[0].nivel, "rojo");
    assert.equal(luz(con([secuencia({ minutos: 30 })], "20:00"))[0].texto, "Se llega sin luz natural");
    assert.equal(luz(con([secuencia({ minutos: 600, ie: "int" })])).length, 0);
    assert.equal(luz(con([secuencia({ minutos: 600, efecto: "noche" })])).length, 0);
    assert.equal(luz(con([secuencia({ minutos: 240, efecto: "atardecer" })]))[0].nivel, "rojo");
  });

  test("Cover Set propio de la secuencia o heredado del Plan B", () => {
    const catalogo = [
      { id: "c1", nombre: "Estudio", latitud: 40.4, longitud: -3.7, permisoEstado: "APROBADO" },
      { id: "c2", nombre: "Nave", latitud: 40.4, longitud: -3.7 },
    ];
    const a = sitio("a", "Ateneo", { coverSet: { apta: false, planB: { id: "c1", nota: "" } }, secuencias: [secuencia(), secuencia({ id: "s2", coverSetId: "c2" })] });
    const [heredada, propia] = plan([a], [], "p1", catalogo).filas;
    assert.deepEqual([heredada.cover.nombre, heredada.cover.heredado, heredada.cover.permiso.nivel], ["Estudio", true, "ok"]);
    assert.deepEqual([propia.cover.nombre, propia.cover.heredado], ["Nave", false]);
  });

  test("guardar, mover y respetar el tope", () => {
    const gestion = { a: { secuencias: [secuencia()] }, b: { secuencias: [] }, llena: { secuencias: Array.from({ length: 30 }, (_, i) => secuencia({ id: `n${i}` })) } };
    const { guardarSecuencia } = L.plan_rodaje;
    const movida = guardarSecuencia((id) => gestion[id], secuencia({ coverSetId: "b" }), "b", "a");
    assert.deepEqual(movida.map((c) => [c.localizacionId, c.secuencias.length]), [["b", 1], ["a", 0]]);
    assert.equal(movida[0].secuencias[0].coverSetId, undefined, "una localización no es su propio Cover Set");
    assert.equal(guardarSecuencia((id) => gestion[id], secuencia(), "llena", "a"), null);
  });
});

describe("estado documental", () => {
  const { leerDocumental, puntosDocumentales } = { leerDocumental: (v) => L.estado_documental.leerDocumental(v), puntosDocumentales: (...a) => L.estado_documental.puntosDocumentales(...a) };

  test("valores por defecto y entradas inválidas", () => {
    assert.deepEqual(leerDocumental(undefined), { contrato: "pendiente", poliza: "pendiente" });
    assert.deepEqual(leerDocumental({ contrato: "firmado", poliza: "x" }), { contrato: "firmado", poliza: "pendiente" });
  });

  test("fianza y entrega salen del acta de cierre", () => {
    const puntos = puntosDocumentales(
      { documental: { contrato: "firmado", poliza: "vigente" }, cierre: { checklist: ["limpieza", "estado", "llaves", "conformidad"], fianza: "devuelta", incidencias: "" } },
      "concedido",
    );
    assert.deepEqual(puntos.map((p) => p.tono), ["ok", "ok", "ok", "ok", "ok"]);
    const conFianza = puntosDocumentales({ costes: { fianza: "500" } }, "sinIniciar");
    assert.equal(conFianza.find((p) => p.id === "fianza").valor, "Sin depositar");
    assert.equal(puntosDocumentales({ cierre: { incidencias: "Rotura" } }, "concedido").at(-1).tono, "alerta");
  });

  test("el Panel Ejecutivo cuenta lo resuelto de las confirmadas o en gestión", () => {
    const set = (id, gestion) => ({ entrada: entradaDe(id, id), estadoScouting: "", gestion, direccion: "", municipio: "Madrid", latitud: 40.4, longitud: -3.7, potenciaKw: null, tomaAgua: false, galiboM: null, contactos: [] });
    const panel = L.panel_ejecutivo.construirPanel({
      proyectoId: "p1",
      sets: [set("a", { documental: { contrato: "firmado", poliza: "no_aplica" } }), set("b", {})],
      catalogoCover: [],
      jornadas: [],
      objetivo: null,
      hoy: "2026-12-01",
    });
    const punto = (id) => panel.documental.puntos.find((p) => p.id === id);
    assert.equal(panel.documental.base, 2);
    assert.deepEqual(punto("contrato").faltan, ["b"]);
    assert.equal(punto("poliza").resueltos, 1);
    assert.equal(punto("fianza").resueltos, 2);
    assert.equal(punto("entrega").resueltos, 0);
  });

  test("los cambios de contrato y póliza quedan en el historial; lo vacío no", () => {
    const contexto = { ahora: new Date("2026-12-01T10:00:00Z"), autor: "Equipo" };
    const entradas = L.historial_ficha.historialTrasCambioGestion({}, { documental: { contrato: "firmado", poliza: "pendiente" } }, contexto);
    assert.equal(entradas.length, 1);
    assert.match(JSON.stringify(entradas), /Contrato: Pendiente → Firmado/);
    assert.equal(L.historial_ficha.cambiosDeGestion({}, { documental: { contrato: "pendiente", poliza: "pendiente" } }).length, 0);
  });
});

describe("regresión: «Plazo vencido» con el permiso ya resuelto", () => {
  const HOY = "2026-12-01";
  const conRodaje = (gestion) => ({ fechaRodaje: "2026-12-02", ...gestion });
  const set = (gestion) => ({
    entrada: entradaDe("a", "Ateneo", { esZbedepCentro: true }),
    estadoScouting: "",
    gestion,
    direccion: "",
    municipio: "Madrid",
    latitud: 40.416,
    longitud: -3.703,
    potenciaKw: null,
    tomaAgua: false,
    galiboM: null,
    contactos: [],
  });
  const panel = (gestion) => L.panel_ejecutivo.construirPanel({ proyectoId: "p1", sets: [set(gestion)], catalogoCover: [], jornadas: [], objetivo: null, hoy: HOY });
  const plazosDelPlan = (gestion) =>
    L.plan_rodaje
      .construirPlanRodaje({
        proyectoId: "p1",
        localizaciones: [sitio("a", "Ateneo", { ...gestion, secuencias: [secuencia()] }, { zbedep: true, entrada: entradaDe("a", "Ateneo", { esZbedepCentro: true }) })],
        jornadas: [],
        catalogoJornada: [],
        catalogoCover: [],
        hoy: HOY,
      })
      .filas[0].avisos.filter((v) => v.tipo === "plazo");
  const semaforoDelPack = (gestion) => Object.fromEntries(L.pack_operativo.permisoDe(panel(gestion).filas[0], HOY))["Semáforo"] ?? "";

  test("sin permiso, el plazo vencido se sigue avisando en el Panel, el Pack y el Plan", () => {
    const sinPermiso = conRodaje({ tramite: { organismo: "ayuntamiento", plazoHabiles: 10 } });
    assert.match(panel(sinPermiso).alertas[0].texto, /Plazo vencido/);
    assert.match(semaforoDelPack(sinPermiso), /Plazo vencido/);
    assert.equal(plazosDelPlan(sinPermiso).length, 1);
  });

  test("aprobado o condicionado en el campo antiguo, o concedido en el trámite: no hay plazo que avisar", () => {
    for (const gestion of [{ permisoEstado: "APROBADO" }, { permisoEstado: "CONDICIONADO" }, { tramite: { estado: "concedido" } }, { permisoEstado: "APROBADO", tramite: { organismo: "ayuntamiento", fechaLimite: "2026-11-20" } }]) {
      const resuelto = conRodaje(gestion);
      assert.deepEqual(panel(resuelto).alertas, [], JSON.stringify(gestion));
      assert.doesNotMatch(semaforoDelPack(resuelto), /Plazo|Alerta/, JSON.stringify(gestion));
      assert.deepEqual(plazosDelPlan(resuelto), [], JSON.stringify(gestion));
    }
  });

  test("denegado en el campo antiguo: se avisa de la denegación, no de un plazo", () => {
    const denegado = conRodaje({ permisoEstado: "DENEGADO" });
    assert.equal(panel(denegado).alertas[0].nivel, "rojo");
    assert.match(panel(denegado).alertas[0].texto, /^Permiso denegado/);
    assert.match(semaforoDelPack(denegado), /Permiso denegado/);
    assert.deepEqual(plazosDelPlan(denegado), []);
  });
});

describe("regresión: Centro de Mando y ficha siguen el mismo criterio que el Panel", () => {
  const HOY = "2026-12-01";
  const zbedep = () => entradaDe("a", "Ateneo", { esZbedepCentro: true });
  const gestionDe = (cambios) => ({ fechaRodaje: "2026-12-02", ...cambios });
  const fila = (gestion) => L.presupuesto_proyecto.calcularFila(zbedep(), gestion, HOY);
  const limites = (gestion) =>
    L.centro_mando.eventosCalendario([fila(gestion)], [], { a: L.tramite_permiso.tramiteSegunPermiso(gestion) }, HOY).filter((e) => e.tipo === "limite");
  const RESUELTOS = [{ permisoEstado: "APROBADO" }, { permisoEstado: "CONDICIONADO" }, { tramite: { estado: "concedido" } }, { permisoEstado: "APROBADO", tramite: { organismo: "ayuntamiento", fechaLimite: "2026-11-20" } }];

  test("sin permiso, el Centro de Mando sigue marcando el plazo vencido", () => {
    const sinPermiso = gestionDe({});
    assert.equal(fila(sinPermiso).plazo.estado, "fuera");
    assert.equal(limites(sinPermiso).length, 1);
  });

  test("con el permiso concedido no hay estado «fuera de plazo», ni límite en el calendario, ni en el CSV", () => {
    for (const cambios of RESUELTOS) {
      const gestion = gestionDe(cambios);
      assert.equal(fila(gestion).plazo.estado, "concedido", JSON.stringify(cambios));
      assert.equal(fila(gestion).plazo.limite, null, JSON.stringify(cambios));
      assert.deepEqual(limites(gestion), [], JSON.stringify(cambios));
      const resumen = L.centro_mando.resumenMando([L.centro_mando.filaMando(fila(gestion), undefined, undefined, HOY)], null);
      const csv = L.centro_mando.csvCuadroControl(resumen);
      assert.match(csv, /Permiso concedido/);
      assert.doesNotMatch(csv, /Fuera de plazo/);
      const expediente = L.expediente_plazos.evaluarExpediente(L.tramite_permiso.tramiteSegunPermiso(gestion), gestion.fechaRodaje, HOY, fila(gestion).plazo.dias);
      assert.equal(expediente.semaforo, "verde", JSON.stringify(cambios));
    }
  });

  test("denegado en el campo antiguo: el plazo dice «denegado», no «fuera de plazo»", () => {
    const denegado = gestionDe({ permisoEstado: "DENEGADO" });
    assert.equal(fila(denegado).plazo.estado, "denegado");
    assert.deepEqual(limites(denegado), []);
  });

  test("el semáforo de la ficha, renderizado, no contradice al Panel", async () => {
    const entrada = join(temporal, "ficha.tsx");
    writeFileSync(
      entrada,
      `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PermisoRodaje from "${join(RAIZ, "app/components/PermisoRodaje").replace(/\\/g, "/")}";
export const pintar = (gestion) => renderToStaticMarkup(createElement(PermisoRodaje, { gestion, onChange: () => {}, editable: true, plazoSugerido: 7 }));`,
    );
    const salida = join(temporal, "ficha.mjs");
    await build({ entryPoints: [entrada], outfile: salida, bundle: true, platform: "node", format: "esm", logLevel: "silent", jsx: "automatic", tsconfig: join(RAIZ, "tsconfig.json"), external: ["react", "react-dom", "next", "lucide-react", "@supabase/supabase-js"] });
    const { pintar } = await import(pathToFileURL(salida).href);
    const semaforo = (html) => /data-semaforo-expediente="([a-z]+)"/.exec(html)?.[1];

    const sinPermiso = pintar({ fechaRodaje: "2020-01-02" });
    assert.equal(semaforo(sinPermiso), "rojo");
    const aprobado = pintar({ fechaRodaje: "2020-01-02", permisoEstado: "APROBADO", tramite: { organismo: "ayuntamiento", fechaLimite: "2019-12-20" } });
    assert.equal(semaforo(aprobado), "verde");
    assert.match(aprobado, /Permiso concedido/);
    assert.doesNotMatch(aprobado, /Plazo vencido|Fuera de plazo|data-aviso-tramite/);
  });

  test("el Centro de Mando alimenta sus semáforos y su calendario con el mismo criterio", () => {
    const centro = fuente("app/components/PanelControlProyecto.tsx");
    assert.doesNotMatch(centro, /evaluarExpediente\(gestion[^,]*\?\.tramite,/);
    assert.equal(centro.match(/tramiteSegunPermiso\(/g).length >= 3, true);
  });
});

const INTERNO = {
  contacto: "Marta Propietaria",
  telefono: "600123123",
  tarifaRodaje: "3500",
  secuencias: [secuencia({ sinopsis: "SINOPSIS-INTERNA", ie: "ext", coverSetId: "c1" })],
  documental: { contrato: "firmado", poliza: "vigente" },
  cierre: { fianza: "depositada", checklist: [], incidencias: "INCIDENCIA-INTERNA" },
  tramite: { estado: "presentado", expediente: "EXP-2026-999" },
  clienteFeedback: [{ proyecto: "p1", revisor: "revisor-0001", valor: "favorita", reacciones: [], nota: "Nos cuesta 9.000 €", t: "2026-11-01T10:00:00.000Z", nombre: "Dir" }],
};
const SENSIBLE = /Marta|600123123|3500|SINOPSIS|INCIDENCIA|EXP-2026|9\.000|firmado|vigente|depositada/i;

describe("blindaje de cliente e invitados", () => {
  test("las secuencias y el estado documental no salen del servidor", () => {
    const fila = L.privacidad.filaDeConsulta({ id: "a", title: "Ateneo", extra: { gestion: INTERNO } });
    for (const clave of ["secuencias", "documental", "cierre", "tramite", "contacto"]) assert.equal(fila.extra.gestion[clave], undefined, clave);
    assert.doesNotMatch(JSON.stringify(fila), SENSIBLE);
  });

  test("la diapositiva de la sala no lleva datos sensibles ni texto libre del cliente", () => {
    const base = { ...entradaDe("a", "Ateneo"), potenciaElectricaKw: 40, orientacionLuz: null, fotos: ["https://x/f.jpg"], asignaciones: [] };
    const [ficha] = L.presentacion_cliente.construirPresentacion([base], [{ id: "a", title: "Ateneo", status: "APROBADA", extra: { gestion: INTERNO } }], "p1");
    const diapositiva = L.sala_proyeccion.diapositivaSala({ ...ficha, permiso: "Aprobado", contacto: "Marta" }, "APROBADA", INTERNO.clienteFeedback, "p1");
    assert.equal(diapositiva.estado, "Aprobada");
    assert.deepEqual(diapositiva.valoracion, { favorita: 1, posible: 0, descartada: 0, reacciones: [] });
    assert.equal("permiso" in diapositiva, false);
    assert.doesNotMatch(JSON.stringify(diapositiva), SENSIBLE);
    assert.equal(L.sala_proyeccion.diapositivaSala(ficha, "APROBADA", INTERNO.clienteFeedback, "otro").valoracion.favorita, 0);
  });

  test("las herramientas internas solo se montan para el equipo", () => {
    const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(explorador, /modalPlanRodaje && !ocultarInterno && \(/);
    assert.match(explorador, /salaDesde !== null && !ocultarInterno && \(/);
    assert.match(explorador, /onPaseReunion=\{ocultarInterno \? undefined : abrirSala\}/);
    assert.doesNotMatch(fuente("app/components/PresentacionCliente.tsx"), /PlanRodaje|SalaProyeccion|EstadoDocumental|onPaseReunion/);
  });

  test("la sala no ofrece edición", () => {
    assert.doesNotMatch(fuente("app/components/SalaProyeccion.tsx"), /<textarea|<input|<select|cambiarValoracion/);
  });
});

describe("traducciones", () => {
  test("los textos nuevos tienen inglés", () => {
    const t = L.i18n.crearTraductor("en");
    for (const texto of ["Plan de Rodaje", "Sala de Proyección", "Pase de reunión", "Estado documental", "Cierre documental", "Sinopsis breve", "Permiso no concedido: en trámite", "Póliza / RC", "Solo foto"]) {
      assert.notEqual(t(texto), texto, texto);
    }
  });
});
