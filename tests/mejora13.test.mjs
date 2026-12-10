// Mejora 13: croquis logístico de set sobre el mapa (puntos tácticos en gestion.croquis) y Centro de Mando de Producción
// (estimado frente a comprometido, calendario unificado, CSV y PDF internos). Lógica pura más comprobaciones de privacidad:
// todo es interno y nunca llega a invitados, a la vista de cliente ni al Dossier de cliente.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora13-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as c from "${ruta("lib/croquis-logistico")}";`,
      `export * as m from "${ruta("lib/centro-mando")}";`,
      `export * as p from "${ruta("lib/presupuesto-proyecto")}";`,
      `export * as d from "${ruta("lib/documentos-rodaje")}";`,
      `export * as n from "${ruta("lib/madridNormativa")}";`,
      `export * as j from "${ruta("lib/jornada")}";`,
      `export * as v from "${ruta("lib/privacidad")}";`,
      `export * as pdf from "${ruta("app/components/cuadroControlPdf")}";`,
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

const CENTRO = { latitud: 40.4168, longitud: -3.7038 };
const punto = (id, tipo, extra = {}) => ({ id, tipo, latitud: CENTRO.latitud, longitud: CENTRO.longitud, nota: "", ...extra });

// ---------------------------------------------------------------- Croquis
describe("croquis logístico: datos", () => {
  test("hay los cinco tipos pedidos y los tres departamentos de camiones", () => {
    assert.deepEqual(L.c.TIPOS_PUNTO_CROQUIS.map((t) => t.id), ["set", "base", "camiones", "reserva", "corte"]);
    assert.deepEqual(L.c.SUBTIPOS_CAMION.map((s) => s.id), ["camara", "electricos", "arte"]);
    assert.equal(new Set(L.c.TIPOS_PUNTO_CROQUIS.map((t) => t.color)).size, 5);
  });

  test("leerCroquis descarta lo inválido y recorta lo que se pasa", () => {
    assert.deepEqual(L.c.leerCroquis(null).puntos, []);
    assert.deepEqual(L.c.leerCroquis({ puntos: "no" }).puntos, []);
    const c = L.c.leerCroquis({
      puntos: [
        punto("a", "set"),
        punto("a", "base"), // id repetido
        punto("b", "inventado"),
        { ...punto("c", "set"), latitud: Number.NaN },
        { ...punto("d", "set"), longitud: 999 },
        { ...punto("e", "reserva"), metros: 12.345, nota: "x".repeat(400) },
        { ...punto("f", "base"), metros: 30, subtipo: "arte" }, // metros y subtipo no aplican a una base
        { ...punto("g", "camiones"), subtipo: "electricos" },
        { ...punto("h", "camiones"), subtipo: "otro" },
        "basura",
      ],
    });
    assert.deepEqual(c.puntos.map((p) => p.id), ["a", "e", "f", "g", "h"]);
    const e = c.puntos.find((p) => p.id === "e");
    assert.equal(e.metros, 12.3);
    assert.equal(e.nota.length, L.c.MAX_NOTA_PUNTO);
    const f = c.puntos.find((p) => p.id === "f");
    assert.equal(f.metros, undefined);
    assert.equal(f.subtipo, undefined);
    assert.equal(c.puntos.find((p) => p.id === "g").subtipo, "electricos");
    assert.equal(c.puntos.find((p) => p.id === "h").subtipo, undefined);
  });

  test("no pasa de 40 puntos y los metros se acotan", () => {
    const muchos = Array.from({ length: 60 }, (_, i) => punto(`p${i}`, "set"));
    assert.equal(L.c.leerCroquis({ puntos: muchos }).puntos.length, L.c.MAX_PUNTOS_CROQUIS);
    assert.equal(L.c.leerCroquis({ puntos: [{ ...punto("r", "reserva"), metros: 99999 }] }).puntos[0].metros, L.c.MAX_METROS_PUNTO);
    let c = { puntos: muchos.slice(0, 40) };
    c = L.c.anadirPunto(c, punto("extra", "set"));
    assert.equal(c.puntos.length, 40, "al llegar al máximo no admite más");
  });

  test("añadir, cambiar y quitar son funciones puras y revalidan", () => {
    const vacio = L.c.CROQUIS_VACIO;
    const nuevo = L.c.nuevoPunto("camiones", CENTRO.latitud, CENTRO.longitud);
    assert.equal(nuevo.subtipo, "camara", "los camiones arrancan como camión de cámara");
    const uno = L.c.anadirPunto(vacio, nuevo);
    assert.equal(vacio.puntos.length, 0);
    assert.equal(uno.puntos.length, 1);
    const editado = L.c.cambiarPunto(uno, nuevo.id, { nota: "No entrar antes de las 7:00", subtipo: "electricos" });
    assert.equal(editado.puntos[0].nota, "No entrar antes de las 7:00");
    assert.equal(editado.puntos[0].subtipo, "electricos");
    assert.equal(uno.puntos[0].nota, "", "no muta el original");
    // En un punto que no usa metros, los metros se descartan al revalidar.
    const base = L.c.anadirPunto(vacio, L.c.nuevoPunto("base", CENTRO.latitud, CENTRO.longitud));
    assert.equal(L.c.cambiarPunto(base, base.puntos[0].id, { metros: 40 }).puntos[0].metros, undefined);
    assert.deepEqual(L.c.quitarPunto(editado, nuevo.id).puntos, []);
  });

  test("desplazar un punto 5 m lo mueve 5 m y los puntos nuevos no se pisan ni se alejan", () => {
    const movido = L.c.desplazarPunto(CENTRO, 5, 0);
    assert.ok(Math.abs(L.c.distanciaMetrosGeo(CENTRO, movido) - 5) < 0.1);
    const este = L.c.desplazarPunto(CENTRO, 0, 12);
    assert.ok(Math.abs(L.c.distanciaMetrosGeo(CENTRO, este) - 12) < 0.2);
    const existentes = [];
    for (let i = 0; i < 12; i += 1) {
      const posicion = L.c.posicionInicial(CENTRO, existentes);
      assert.ok(L.c.distanciaMetrosGeo(CENTRO, posicion) < 60, `punto ${i} cerca de la localización`);
      for (const otro of existentes) assert.ok(L.c.distanciaMetrosGeo(otro, posicion) > 5, `punto ${i} no pisa a otro`);
      existentes.push({ ...punto(`n${i}`, "set"), ...posicion });
    }
  });

  test("el resumen suma los metros de reserva y describe cada punto", () => {
    const c = {
      puntos: [
        punto("1", "set"),
        punto("2", "base", { nota: "Parking de la plaza" }),
        punto("3", "camiones", { subtipo: "electricos" }),
        punto("4", "reserva", { metros: 14, nota: "07:00–20:00" }),
        punto("5", "reserva", { metros: 8.5 }),
        punto("6", "corte", { nota: "Cinta en Calle Mayor" }),
      ],
    };
    const r = L.c.resumenCroquis(c);
    assert.equal(r.total, 6);
    assert.equal(r.metrosReserva, 22.5);
    assert.deepEqual(r.porTipo, { set: 1, base: 1, camiones: 1, reserva: 2, corte: 1 });
    assert.equal(r.lineas[1], "Base de Producción (Basecamp): Parking de la plaza");
    assert.equal(r.lineas[2], "Camiones técnicos · Eléctricos");
    assert.equal(r.lineas[3], "Reserva de estacionamiento / Carga y descarga (14 m): 07:00–20:00");
    assert.match(L.c.fraseResumenCroquis(r), /^6 puntos · 1 set · 1 base · 1 camiones · 2 reserva · 1 corte · 22,5 m de reserva$/);
    assert.equal(L.c.resumenCroquisOpcional({ puntos: [] }), undefined);
    assert.equal(L.c.resumenCroquisOpcional(c).total, 6);
  });
});

// ---------------------------------------------------------------- Integración: memoria, jornada y presupuesto
const LOC = {
  nombre: "Casa del Jardín",
  direccion: "Calle Mayor 12",
  distrito: "Centro",
  municipio: "Madrid",
  latitud: CENTRO.latitud,
  longitud: CENTRO.longitud,
  potenciaKw: null,
  galiboM: null,
  baseEnSet: false,
  metrosReserva: 22.5,
  reservaEstacionamiento: true,
  vehiculos: [],
  notasScouting: "",
  proyectoActivo: "La Ciudad Dormida",
  productoraProyecto: "Luna Films",
  fechaRodaje: "2027-03-03",
  horario: "08:00 – 20:00",
  jornadas: 1,
};
const CONFIG = { nombre: "Luna Films SL", cif: "B1", titulo: "La Ciudad Dormida", jefatura: "Ana Ruiz", telefono24h: "600", email: "a@b.test" };
const EXTRAS = { fechaInicio: "2027-03-03", fechaFin: "2027-03-03", horario: "08:00 – 20:00", secuencia: "", seguridad: "", tipo: "ocupacion", metrosOcupacion: "", polizaRC: "" };

describe("el croquis alimenta la memoria técnica, la jornada y el presupuesto", () => {
  test("la memoria aprovecha los metros y lista los puntos marcados", () => {
    const croquis = L.c.resumenCroquis({ puntos: [punto("1", "base", { nota: "Parking" }), punto("2", "reserva", { metros: 22.5, nota: "07:00–20:00" })] });
    const loc = { ...LOC, croquis: { total: croquis.total, metrosReserva: croquis.metrosReserva, lineas: croquis.lineas } };
    const m = L.d.construirMemoria(CONFIG, loc, EXTRAS, L.n.evaluarNormativaMadrid(loc.latitud, loc.longitud, loc.distrito, loc.direccion));
    const objeto = m.secciones.find((s) => /Objeto de la solicitud/.test(s.titulo)).parrafos[0];
    assert.match(objeto, /22,5 metros lineales/);
    const filas = m.secciones.flatMap((s) => s.filas ?? []);
    const fila = filas.find(([k]) => k === "Puntos logísticos del croquis");
    assert.ok(fila);
    assert.match(fila[1], /Base de Producción \(Basecamp\): Parking/);
    assert.match(fila[1], /\(22,5 m\): 07:00–20:00/);
    assert.match(filas.find(([k]) => k === "Metros de ocupación estimados")[1], /22,5 metros lineales/);
    // Sin croquis, la memoria no inventa la fila.
    const sin = L.d.construirMemoria(CONFIG, LOC, EXTRAS, L.n.evaluarNormativaMadrid(LOC.latitud, LOC.longitud, LOC.distrito, LOC.direccion));
    assert.ok(!sin.secciones.flatMap((s) => s.filas ?? []).some(([k]) => k === "Puntos logísticos del croquis"));
  });

  test("la hoja de jornada en texto incluye el croquis solo en la versión interna", () => {
    const resumen = L.c.resumenCroquisOpcional({ puntos: [punto("1", "base", { nota: "Parking" }), punto("2", "reserva", { metros: 14 })] });
    const loc = {
      id: "l1", nombre: "Casa del Jardín", tipoEspacio: "Vivienda", direccion: "Calle Mayor 12", distrito: "Centro", municipio: "Madrid",
      latitud: CENTRO.latitud, longitud: CENTRO.longitud, esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "",
      permisoEstado: "", permisoTipo: "", permisoFecha: "",
      operativa: { estado: "APROBADA", potenciaKw: null, galiboM: null, baseProd: false, motivoPermiso: "via", verificacion: "", tieneContacto: false, croquis: resumen },
    };
    const jornada = L.j.anadirParadas(L.j.nuevaJornada("Día 1", "2027-03-03"), ["l1"]);
    const paradas = L.j.calcularRuta(jornada, [loc]);
    const interno = L.j.textoJornada("Proyecto", jornada, paradas, { interno: true });
    assert.match(interno, /Croquis logístico: 2 puntos · 1 base · 1 reserva · 14 m de reserva/);
    assert.match(interno, /· Base de Producción \(Basecamp\): Parking/);
    const externo = L.j.textoJornada("Proyecto", jornada, paradas, { interno: false });
    assert.doesNotMatch(externo, /Croquis/);
  });

  test("el Explorador usa los metros del croquis en el presupuesto y en el generador, y los pasa a la jornada solo para quien gestiona", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /resumenCroquis\(gestionLocal\[localizacion\.id\]\?\.croquis\)\.metrosReserva \|\|/);
    assert.match(e, /metrosReserva: croquis\.metrosReserva > 0 \? croquis\.metrosReserva : base\.metrosTotales/);
    const operativa = e.slice(e.indexOf("operativa: ocultarInterno"), e.indexOf("operativa: ocultarInterno") + 1400);
    assert.match(operativa, /\? undefined/);
    assert.match(operativa, /croquis: resumenCroquisOpcional\(/);
  });
});

// ---------------------------------------------------------------- Centro de Mando
const HOY = "2027-03-24";
const entrada = (id, nombre, estado, extra = {}) => ({ id, nombre, estado, tipoEspacio: "Vivienda", distritoBarrio: "Chamberí", esZbedepCentro: false, afeccionTrafico: null, metrosReserva: 20, jornadasAsignadas: null, ...extra });
const fila = (e, g) => L.p.calcularFila(e, g, HOY);
const GESTION_A = { tarifaRodaje: "1000", jornadasRodaje: 2, jornadasMontaje: 0, fechaRodaje: "2027-04-20", costes: { tasas: "150", extra: "100", fianza: "500" } };
const GESTION_B = { tarifaRodaje: "500", jornadasRodaje: 1, jornadasMontaje: 0, fechaRodaje: "2027-04-10", costes: { extra: "50", fianza: "200" } };
const GESTION_C = { tarifaRodaje: "800", jornadasRodaje: 1, jornadasMontaje: 0, fechaRodaje: "2027-04-30" }; // aprobada sin tasas reales

function mando(objetivo = null) {
  const filas = [
    fila(entrada("a", "Casa A", "APROBADA"), GESTION_A),
    fila(entrada("b", "Casa B", "PENDIENTE"), GESTION_B),
    fila(entrada("c", "Casa C", "CONTRATADA"), GESTION_C),
  ];
  const mf = filas.map((f, i) => L.m.filaMando(f, [GESTION_A, GESTION_B, GESTION_C][i].costes));
  return { filas, resumen: L.m.resumenMando(mf, objetivo) };
}

describe("Centro de Mando: estimado frente a comprometido", () => {
  test("solo las aprobadas o contratadas tienen coste comprometido; las demás quedan como estimación abierta", () => {
    const { resumen } = mando();
    const por = Object.fromEntries(resumen.filas.map((f) => [f.id, f]));
    assert.equal(por.a.cerrada, true);
    assert.equal(por.c.cerrada, true);
    assert.equal(por.b.cerrada, false);
    assert.equal(por.b.comprometido, null);
    assert.equal(por.b.desviacion, null);
    assert.equal(resumen.cerradas, 2);
    assert.equal(resumen.abiertas, 1);
  });

  test("desglosa alquiler, tasas, extras y fianza, con las tasas reales cuando existen", () => {
    const { resumen } = mando();
    const a = resumen.filas.find((f) => f.id === "a");
    assert.equal(a.estimado.alquiler, 2000);
    assert.equal(a.estimado.extras, 100);
    assert.equal(a.estimado.fianza, 500);
    assert.ok(a.estimado.tasas > 0, "hay estimación municipal de tasas");
    assert.equal(a.comprometido.alquiler, 2000);
    assert.equal(a.comprometido.tasas, 150, "tasas reales de la ficha");
    assert.equal(a.tasasReales, true);
    assert.equal(a.comprometido.extras, 100);
    assert.equal(a.comprometido.fianza, 500);
    assert.equal(a.comprometido.total, 2250, "la fianza no suma al coste");
    assert.equal(a.desviacion, Math.round((2250 - a.estimado.total) * 100) / 100);
    const c = resumen.filas.find((f) => f.id === "c");
    assert.equal(c.tasasReales, false);
    assert.equal(c.comprometido.tasas, c.estimado.tasas, "sin importe real se mantiene la estimación");
    assert.equal(c.desviacion, 0);
    assert.equal(resumen.tasasSinImporteReal, 1);
  });

  test("el total acumulado va por fecha de rodaje y los totales y la desviación cuadran", () => {
    const { resumen } = mando(4000);
    assert.deepEqual(resumen.filas.map((f) => f.id), ["b", "a", "c"], "orden por fecha de rodaje");
    const [b, a, c] = resumen.filas;
    assert.equal(b.acumulado, 0, "una localización abierta no suma al acumulado");
    assert.equal(a.acumulado, a.comprometido.total);
    assert.equal(c.acumulado, Math.round((a.comprometido.total + c.comprometido.total) * 100) / 100);
    assert.equal(resumen.comprometido.total, c.acumulado);
    assert.equal(resumen.pendiente.total, b.estimado.total);
    assert.equal(resumen.estimado.total, Math.round((a.estimado.total + b.estimado.total + c.estimado.total) * 100) / 100);
    assert.equal(resumen.desviacion, Math.round((a.desviacion + c.desviacion) * 100) / 100);
    assert.equal(resumen.previsionTotal, Math.round((resumen.comprometido.total + resumen.pendiente.total) * 100) / 100);
    assert.equal(resumen.desviacionObjetivo, Math.round((resumen.previsionTotal - 4000) * 100) / 100);
    assert.equal(resumen.comprometido.fianza, 500);
    assert.equal(mando().resumen.desviacionObjetivo, null);
  });

  test("el CSV es limpio: BOM, punto y coma, coma decimal, una fila por localización y totales", () => {
    const { resumen } = mando();
    const csv = L.m.csvCuadroControl(resumen);
    assert.ok(csv.startsWith("﻿"), "BOM UTF-8 para Excel");
    const lineas = csv.replace(/^﻿/, "").split("\r\n");
    assert.equal(lineas.length, 1 + 3 + 1);
    assert.equal(lineas[0].split(";").length, L.m.CABECERA_CSV_MANDO.length);
    for (const linea of lineas) assert.equal(linea.split(";").length, L.m.CABECERA_CSV_MANDO.length, linea);
    assert.match(lineas[0], /^Localización;Estado;Situación;/);
    assert.match(lineas.at(-1), /^TOTAL;/);
    const a = lineas.find((l) => l.startsWith("Casa A;"));
    assert.match(a, /;Cerrada \/ comprometida;2027-04-20;/);
    assert.match(a, /;2250;/);
    assert.match(a, /;Real;/);
    assert.ok(lineas.find((l) => l.startsWith("Casa B;")).includes(";Estimada;"));
  });

  test("el CSV neutraliza fórmulas en los nombres de localización", () => {
    const e = entrada("x", "=HYPERLINK(\"http://malo\")", "APROBADA");
    const f = L.m.filaMando(fila(e, GESTION_A), GESTION_A.costes);
    const csv = L.m.csvCuadroControl(L.m.resumenMando([f], null));
    assert.ok(csv.includes("\"'=HYPERLINK("), csv);
  });
});

describe("Centro de Mando: calendario unificado de jornadas y permisos", () => {
  const filas = () => {
    // Rodaje el 2027-03-26 con 7 días hábiles de antelación: el plazo ya venció. Otro rodaje lejano: en plazo.
    const urgente = fila(entrada("u", "Piso urgente", "APROBADA", { esZbedepCentro: true }), { tarifaRodaje: "100", fechaRodaje: "2027-03-26" });
    const lejano = fila(entrada("l", "Casa lejana", "PENDIENTE", { esZbedepCentro: true }), { tarifaRodaje: "100", fechaRodaje: "2027-06-15" });
    return [urgente, lejano];
  };
  const jornadas = [{ titulo: "Día de scouting", fecha: "2027-03-29", localizaciones: ["Piso urgente", "Casa lejana"] }, { titulo: "Sin fecha válida", fecha: "mañana", localizaciones: [] }];
  const tramites = { u: { estado: "presentado", fechaLimite: "2027-03-27" }, l: { estado: "concedido", fechaLimite: "2027-03-25" } };

  test("cruza jornadas, rodajes y plazos, ordenados por fecha", () => {
    const eventos = L.m.eventosCalendario(filas(), jornadas, tramites, HOY);
    assert.deepEqual([...eventos].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((e) => e.fecha), eventos.map((e) => e.fecha));
    assert.ok(eventos.some((e) => e.tipo === "jornada" && e.titulo === "Día de scouting" && /Piso urgente · Casa lejana/.test(e.detalle)));
    assert.ok(!eventos.some((e) => e.titulo === "Sin fecha válida"), "una jornada con fecha inválida no entra");
    assert.equal(eventos.filter((e) => e.tipo === "rodaje").length, 2);
    assert.ok(eventos.some((e) => e.tipo === "limite" && /^Presentar permiso: Piso urgente/.test(e.titulo)));
  });

  test("destaca los permisos pendientes vencidos o próximos a vencer y no avisa de los concedidos", () => {
    const eventos = L.m.eventosCalendario(filas(), jornadas, tramites, HOY);
    const presentar = eventos.find((e) => /^Presentar permiso: Piso urgente/.test(e.titulo));
    assert.equal(presentar.nivel, "fuera", "el plazo de presentación ya pasó");
    const tramite = eventos.find((e) => /^Trámite del permiso: Piso urgente/.test(e.titulo));
    assert.equal(tramite.nivel, "urgente", "faltan 3 días para la fecha límite del trámite");
    assert.ok(!eventos.some((e) => /^Trámite del permiso: Casa lejana/.test(e.titulo)), "concedido: sin vencimiento");
    const criticos = L.m.vencimientosCriticos(eventos);
    assert.ok(criticos.length >= 2);
    assert.equal(criticos[0].nivel, "fuera", "lo vencido va primero");
    assert.ok(criticos.every((e) => e.tipo === "limite" && (e.nivel === "fuera" || e.nivel === "urgente")));
    const lejano = eventos.find((e) => /^Presentar permiso: Casa lejana/.test(e.titulo));
    assert.equal(lejano.nivel, "enPlazo");
  });

  test("las semanas del mes empiezan en lunes y cubren todos los días", () => {
    const semanas = L.m.semanasDelMes("2027-03");
    assert.ok(semanas.every((s) => s.length === 7));
    assert.equal(semanas[0][0], "2027-03-01", "1 de marzo de 2027 es lunes");
    assert.equal(semanas.flat().filter(Boolean).length, 31);
    const feb = L.m.semanasDelMes("2027-02");
    assert.equal(feb[0].filter(Boolean)[0], "2027-02-01");
    assert.equal(feb[0].indexOf("2027-02-01"), 0, "febrero de 2027 también empieza en lunes");
    assert.deepEqual(L.m.semanasDelMes("2027-13"), []);
    assert.equal(L.m.desplazarMes("2026-12", 1), "2027-01");
    assert.equal(L.m.desplazarMes("2027-01", -1), "2026-12");
    assert.equal(L.m.mesInicialCalendario([], "2027-03-24"), "2027-03");
    assert.equal(L.m.mesInicialCalendario([{ fecha: "2027-01-05" }, { fecha: "2027-08-02" }], "2027-03-24"), "2027-08");
  });
});

describe("PDF interno del cuadro de control", () => {
  test("genera un PDF real con resumen, tabla y calendario", async () => {
    const { filas, resumen } = mando(4000);
    const eventos = L.m.eventosCalendario(filas, [{ titulo: "Día 1", fecha: "2027-04-12", localizaciones: ["Casa A"] }], { a: GESTION_A.tramite }, HOY);
    const euros = (v) => `${(Math.round(v * 100) / 100).toLocaleString("es-ES")} €`;
    const blob = await L.pdf.generarCuadroControlPdf({ proyecto: "La Ciudad Dormida", fecha: HOY, resumen, eventos, euros });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
    assert.ok(bytes.length > 3000, `tamaño ${bytes.length}`);
  });
});

// ---------------------------------------------------------------- Privacidad
describe("todo lo nuevo es interno: nada llega a invitados, a la vista de cliente ni al Dossier de cliente", () => {
  const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
  const importadores = (patron, excluidos) => todos.filter((f) => !excluidos.includes(f) && patron.test(fuente(f))).sort();

  test("el servidor no entrega el croquis ni los costes a quien solo consulta (lista blanca)", () => {
    const privacidad = fuente("lib/privacidad.ts");
    const visibles = privacidad.slice(privacidad.indexOf("const GESTION_VISIBLE"), privacidad.indexOf("const GESTION_TEXTO"));
    assert.doesNotMatch(visibles, /croquis|costes|tramite|tarifa/);
    const fila = {
      id: "l1",
      title: "Casa",
      extra: {
        gestion: {
          croquis: { puntos: [punto("1", "base"), punto("2", "reserva", { metros: 20 })] },
          costes: { tasas: "150", fianza: "500" },
          tarifaRodaje: "1000",
          tramite: { estado: "presentado" },
          horaLuz: 17,
        },
        ficha: {},
      },
    };
    const gestion = L.v.filaDeConsulta(fila).extra.gestion;
    assert.equal(gestion.croquis, undefined);
    assert.equal(gestion.costes, undefined);
    assert.equal(gestion.tarifaRodaje, undefined);
    assert.equal(gestion.tramite, undefined);
    assert.equal(gestion.horaLuz, 17, "lo público sigue pasando");
    assert.doesNotMatch(JSON.stringify(L.v.filaDeConsulta(fila)), /reserva|150|1000/);
  });

  test("el croquis y el Centro de Mando solo los conocen las pantallas internas", () => {
    assert.deepEqual(importadores(/croquis-logistico/, ["lib/croquis-logistico.ts"]), [
      "app/components/CroquisLogistico.tsx",
      "app/components/ExploradorLocalizaciones.tsx",
      "app/components/MapaLocalizaciones.tsx",
      "app/components/MapaLocalizacionesCliente.tsx",
      "lib/gestion-localizacion.ts",
      "lib/jornada.ts",
      "lib/pase-operativo.ts",
    ]);
    assert.deepEqual(importadores(/centro-mando/, ["lib/centro-mando.ts"]), ["app/components/PanelControlProyecto.tsx", "app/components/cuadroControlPdf.tsx", "lib/panel-ejecutivo.ts"]);
    assert.deepEqual(importadores(/cuadroControlPdf/, ["app/components/cuadroControlPdf.tsx"]), ["app/components/PanelControlProyecto.tsx"]);
  });

  test("las superficies de cliente y el servidor no mencionan croquis, centro de mando ni el PDF del cuadro", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/packProduccion.ts", "app/components/dossierPdf.tsx", "app/components/PresentacionCliente.tsx"]) {
      assert.doesNotMatch(fuente(f), /croquis|centro-mando|cuadroControl|CentroMando/i, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /croquis|centro-mando|cuadroControl/i, f);
  });

  test("en el Explorador, el croquis (ficha y mapa) y el Centro de Mando solo existen con ocultarInterno apagado y rol gestor", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{!ocultarInterno && !fichaSinUbicar && \(\s*<section[^>]*data-bloque-croquis/);
    const mapa = e.slice(e.indexOf("const croquisMapa = useMemo"), e.indexOf("const croquisMapa = useMemo") + 400);
    assert.match(mapa, /if \(ocultarInterno \|\| !localizacionActiva \|\| fichaSinUbicar\) return null/);
    assert.match(e, /\{modalPanelProyecto && puedeGestionarReal && \(\s*<PanelControlProyecto/);
    const menu = e.slice(e.indexOf("{puedeGestionarReal && (\n                  <button"), e.indexOf("{t(\"Centro de Mando\")}") + 30);
    assert.match(menu, /setModalPanelProyecto\(true\)/);
    assert.match(e, /t\("Centro de Mando"\)/);
    // Cliente: el menú de Herramientas de la vista de cliente no ofrece el panel.
    assert.match(e, /\{!vistaCliente && \(\s*<>\s*\{puedeGestionarReal && \(/);
  });

  test("el croquis solo es editable si se puede gestionar y el estado nuevo no toca Supabase", () => {
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /editable=\{puedeGestionar\}\s+key=\{`croquis-/);
    assert.match(fuente("lib/gestion-localizacion.ts"), /INTERNO: no está en la lista blanca de privacidad/);
    for (const f of ["lib/croquis-logistico.ts", "lib/centro-mando.ts", "app/components/CroquisLogistico.tsx", "app/components/cuadroControlPdf.tsx"]) {
      assert.doesNotMatch(fuente(f), /from "[^"]*supabase|fetch\(|localStorage\.|sessionStorage\./i, f);
    }
    const esquema = [fuente("supabase/sync_schema.sql"), fuente("supabase/schema.sql")].join("\n");
    assert.doesNotMatch(esquema, /croquis|centro[_ ]mando/i);
  });

  test("el mapa pinta los puntos del croquis y los arrastra solo si es editable", () => {
    const mapa = fuente("app/components/MapaLocalizaciones.tsx");
    assert.match(mapa, /draggable: croquis\.editable/);
    assert.match(mapa, /onCroquisMoverRef\.current\?\.\(punto\.id/);
    assert.match(fuente("app/components/CroquisLogistico.tsx"), /draggable: editable/);
  });

  test("el panel ofrece las cuatro pestañas y la exportación a CSV y PDF", () => {
    const p = fuente("app/components/PanelControlProyecto.tsx");
    for (const id of ["mando", "calendario", "plazos", "presupuesto"]) assert.match(p, new RegExp(`\\["${id}", "`), id);
    assert.match(p, /data-exportar-csv-mando/);
    assert.match(p, /data-exportar-pdf-mando/);
    assert.match(p, /csvCuadroControl\(mando\)/);
    assert.match(p, /import\("\.\/cuadroControlPdf"\)/);
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Centro de Mando", "Centro de Mando de Producción", "Croquis logístico de set", "Estimado vs comprometido", "Calendario", "Permisos pendientes próximos a vencer"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });
});
