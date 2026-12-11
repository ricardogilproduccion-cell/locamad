// Mejora 14: desglose de secuencias y ambientación por localización, pase operativo instantáneo para WhatsApp y acta de cierre
// (wrap-out) con seguimiento de fianza conectado al Centro de Mando. Lógica pura más comprobaciones de privacidad: todo es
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
  temporal = mkdtempSync(join(cache, "locamad-mejora14-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as s from "${ruta("lib/secuencias-localizacion")}";`,
      `export * as c from "${ruta("lib/cierre-localizacion")}";`,
      `export * as o from "${ruta("lib/pase-operativo")}";`,
      `export * as cq from "${ruta("lib/croquis-logistico")}";`,
      `export * as m from "${ruta("lib/centro-mando")}";`,
      `export * as p from "${ruta("lib/presupuesto-proyecto")}";`,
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

// ---------------------------------------------------------------- Secuencias
describe("secuencias y ambientación por localización", () => {
  test("hay los tres efectos pedidos: día, noche y atardecer", () => {
    assert.deepEqual(L.s.EFECTOS_SECUENCIA.map((e) => e.id), ["dia", "noche", "atardecer"]);
  });

  test("leerSecuencias valida lo que viene de fuera", () => {
    assert.deepEqual(L.s.leerSecuencias(null), []);
    assert.deepEqual(L.s.leerSecuencias({}), []);
    const lista = L.s.leerSecuencias([
      { id: "a", numero: " 12A ", efecto: "noche", ambientacion: "Ocultar la cartelería", minutos: 90.4 },
      { id: "a", numero: "dup" }, // id repetido
      { id: "b", numero: 7, efecto: "inventado", ambientacion: "x".repeat(900), minutos: -5 },
      { id: "c", numero: "123456789012345", minutos: 99999 },
      { numero: "sin id" },
      "basura",
    ]);
    assert.deepEqual(lista.map((s) => s.id), ["a", "b", "c"]);
    assert.equal(lista[0].numero, "12A");
    assert.equal(lista[0].efecto, "noche");
    assert.equal(lista[0].minutos, 90);
    assert.equal(lista[1].numero, "7", "un número suelto se guarda como texto");
    assert.equal(lista[1].efecto, "dia", "un efecto desconocido vuelve a día");
    assert.equal(lista[1].ambientacion.length, L.s.MAX_AMBIENTACION);
    assert.equal(lista[1].minutos, null, "un tiempo negativo no cuenta");
    assert.equal(lista[2].numero.length, L.s.MAX_NUMERO_SECUENCIA);
    assert.equal(lista[2].minutos, L.s.MAX_MINUTOS_SECUENCIA);
  });

  test("no pasa de 30 secuencias", () => {
    const muchas = Array.from({ length: 50 }, (_, i) => ({ id: `s${i}`, numero: String(i) }));
    assert.equal(L.s.leerSecuencias(muchas).length, L.s.MAX_SECUENCIAS);
    assert.equal(L.s.anadirSecuencia(muchas.slice(0, 30)).length, 30);
  });

  test("añadir, cambiar y quitar son funciones puras", () => {
    const vacia = [];
    const una = L.s.anadirSecuencia(vacia);
    assert.equal(vacia.length, 0);
    assert.equal(una.length, 1);
    assert.equal(una[0].efecto, "dia");
    const editada = L.s.cambiarSecuencia(una, una[0].id, { numero: "45", efecto: "atardecer", minutos: 120, ambientacion: "Farolas encendidas" });
    assert.equal(editada[0].numero, "45");
    assert.equal(editada[0].efecto, "atardecer");
    assert.equal(una[0].numero, "", "no muta la original");
    assert.deepEqual(L.s.quitarSecuencia(editada, una[0].id), []);
  });

  test("duración, línea y resumen", () => {
    assert.equal(L.s.formatoDuracion(45), "45 min");
    assert.equal(L.s.formatoDuracion(120), "2 h");
    assert.equal(L.s.formatoDuracion(90), "1 h 30 min");
    const lista = L.s.leerSecuencias([
      { id: "1", numero: "12", efecto: "dia", minutos: 90, ambientacion: "Quitar el cartel moderno" },
      { id: "2", numero: "12A", efecto: "noche", minutos: 60 },
      { id: "3", numero: "", efecto: "noche" },
    ]);
    assert.equal(L.s.lineaSecuencia(lista[0]), "Sec. 12 · Día · 1 h 30 min: Quitar el cartel moderno");
    assert.equal(L.s.lineaSecuencia(lista[2]), "Sec. sin número · Noche");
    const r = L.s.resumenSecuencias(lista);
    assert.equal(r.total, 3);
    assert.equal(r.minutos, 150);
    assert.equal(r.conTiempo, 2);
    assert.deepEqual(r.porEfecto, { dia: 1, noche: 2, atardecer: 0 });
    assert.equal(L.s.fraseResumenSecuencias(r, lista), "3 secuencias (12, 12A) · 2 h 30 min · Día / Noche");
    const compacto = L.s.resumenSecuenciasOpcional(lista);
    assert.equal(compacto.total, 3);
    assert.equal(compacto.lineas.length, 3);
    assert.equal(L.s.resumenSecuenciasOpcional([]), undefined);
  });
});

// ---------------------------------------------------------------- Acta de cierre
describe("acta de cierre (wrap-out) y estado de la fianza", () => {
  test("el checklist de entrega tiene los cuatro puntos pedidos y la fianza los cuatro estados", () => {
    assert.deepEqual(L.c.CHECKLIST_CIERRE.map((i) => i.id), ["limpieza", "estado", "llaves", "conformidad"]);
    assert.deepEqual(L.c.ESTADOS_FIANZA.map((e) => e.etiqueta), ["Sin fianza", "Depositada", "En revisión", "Devuelta"]);
  });

  test("leerCierre valida y por defecto no hay fianza", () => {
    assert.deepEqual(L.c.leerCierre(undefined), { checklist: [], incidencias: "", fianza: "sin" });
    const c = L.c.leerCierre({ checklist: ["llaves", "llaves", "inventado", 4], incidencias: "x".repeat(2000), fianza: "devuelta", fianzaFecha: "2027-03-15" });
    assert.deepEqual(c.checklist, ["llaves"]);
    assert.equal(c.incidencias.length, L.c.MAX_INCIDENCIAS);
    assert.equal(c.fianza, "devuelta");
    assert.equal(c.fianzaFecha, "2027-03-15");
    assert.equal(L.c.leerCierre({ fianza: "otra" }).fianza, "sin");
  });

  test("la fecha de devolución solo vive con la fianza devuelta y debe ser válida", () => {
    assert.equal(L.c.leerCierre({ fianza: "depositada", fianzaFecha: "2027-03-15" }).fianzaFecha, undefined);
    assert.equal(L.c.leerCierre({ fianza: "devuelta", fianzaFecha: "15/03/2027" }).fianzaFecha, undefined);
    assert.equal(L.c.leerCierre({ fianza: "devuelta", fianzaFecha: "2027-02-31" }).fianzaFecha, undefined);
    const devuelta = L.c.cambiarEstadoFianza({ fianza: "depositada" }, "devuelta", "2027-03-20");
    assert.equal(devuelta.fianza, "devuelta");
    assert.equal(devuelta.fianzaFecha, "2027-03-20", "propone la fecha de hoy");
    const cambiada = L.c.cambiarFechaFianza(devuelta, "2027-03-22");
    assert.equal(cambiada.fianzaFecha, "2027-03-22");
    const vuelta = L.c.cambiarEstadoFianza(cambiada, "revision", "2027-03-25");
    assert.equal(vuelta.fianza, "revision");
    assert.equal(vuelta.fianzaFecha, undefined, "al salir de «Devuelta» la fecha se borra");
    assert.equal(L.c.fianzaPendiente("depositada"), true);
    assert.equal(L.c.fianzaPendiente("revision"), true);
    assert.equal(L.c.fianzaPendiente("devuelta"), false);
    assert.equal(L.c.fianzaPendiente("sin"), false);
  });

  test("marcar casillas, escribir incidencias y resumir la entrega", () => {
    let c = L.c.alternarItemCierre(undefined, "limpieza");
    c = L.c.alternarItemCierre(c, "llaves");
    assert.deepEqual(c.checklist, ["limpieza", "llaves"]);
    c = L.c.alternarItemCierre(c, "limpieza");
    assert.deepEqual(c.checklist, ["llaves"]);
    assert.deepEqual(L.c.alternarItemCierre(c, "no-existe").checklist, ["llaves"]);
    c = L.c.cambiarIncidencias(c, "Mancha en la alfombra del salón");
    const r = L.c.resumenCierre(c);
    assert.deepEqual(r, { hechos: 1, total: 4, completo: false, conIncidencias: true });
    const completo = L.c.resumenCierre({ checklist: ["limpieza", "estado", "llaves", "conformidad"] });
    assert.equal(completo.completo, true);
    assert.equal(completo.conIncidencias, false);
  });
});

// ---------------------------------------------------------------- Pase operativo
const LUGAR = { nombre: "Casa del Jardín", direccion: "Calle Mayor 12", distrito: "Centro", municipio: "Madrid", latitud: 40.4168, longitud: -3.7038, esZbedepCentro: true };
const punto = (id, tipo, extra = {}) => ({ id, tipo, latitud: 40.4169, longitud: -3.7036, nota: "", ...extra });
const BASE_PASE = {
  lugar: LUGAR,
  proyecto: "La Ciudad Dormida",
  fecha: "2027-03-03",
  convocatoria: "07:30",
  galiboM: 3.8,
  potenciaKw: 63,
  puntos: [punto("b", "base", { nota: "Parking de la plaza" }), punto("c", "camiones", { subtipo: "electricos" }), punto("r", "reserva", { metros: 18.5, nota: "07-20h" }), punto("x", "corte", { nota: "Cinta en Calle Mayor" })],
  cargaDescarga: "Puerta de servicio",
  acceso: "Entrar por la calle lateral",
  contacto: { nombre: "Marta Ruiz", telefono: "600 123 456" },
};

describe("pase operativo para WhatsApp", () => {
  test("lleva lo que necesita el equipo técnico", () => {
    const t = L.o.textoPaseOperativo(BASE_PASE);
    assert.match(t, /^\*PASE OPERATIVO · Casa del Jardín\*/);
    assert.match(t, /La Ciudad Dormida · .*3 de marzo de 2027/);
    assert.match(t, /\*Dirección:\* Calle Mayor 12 \(Centro, Madrid\)/);
    assert.match(t, /\*Google Maps:\* https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=40\.416800,-3\.703800/);
    assert.match(t, /\*GPS:\* 40\.416800, -3\.703800/);
    assert.match(t, /\*Convocatoria:\* 07:30/);
    assert.match(t, /Potencia 63 kW · Gálibo 3,8 m/);
    assert.match(t, /- Basecamp \(Parking de la plaza\): https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=40\.416900,-3\.703600/);
    assert.match(t, /- Camiones eléctricos: https:/);
    assert.match(t, /- Reserva de estacionamiento \(18,5 m, 07-20h\): https:/);
    assert.match(t, /- Corte \/ control de acceso \(Cinta en Calle Mayor\): https:/);
    assert.match(t, /- Carga y descarga: Puerta de servicio/);
    assert.match(t, /- ZBEDEP Distrito Centro: gestionar el acceso/);
    assert.match(t, /- Acceso y estacionamiento: Entrar por la calle lateral/);
  });

  test("por defecto no incluye tarifas, fianzas, contratos ni al contacto; el interruptor lo añade", () => {
    const t = L.o.textoPaseOperativo(BASE_PASE);
    assert.doesNotMatch(t, /€|tarifa|fianza|contrato|permiso|propietari|Marta|600 123/i);
    const con = L.o.textoPaseOperativo(BASE_PASE, { incluirContacto: true });
    assert.match(con, /\*Contacto en set:\* Marta Ruiz · 600 123 456/);
    const sinDatos = L.o.textoPaseOperativo({ ...BASE_PASE, contacto: undefined }, { incluirContacto: true });
    assert.doesNotMatch(sinDatos, /Contacto en set/);
  });

  test("sin croquis ni convocatoria avisa de lo que falta y no inventa", () => {
    const t = L.o.textoPaseOperativo({ lugar: { ...LUGAR, esZbedepCentro: false, distrito: "Chamartín", latitud: 40.46, longitud: -3.68 }, galiboM: null, potenciaKw: null });
    assert.match(t, /\*Convocatoria:\* por confirmar/);
    assert.match(t, /Potencia sin confirmar · Gálibo sin medir/);
    assert.doesNotMatch(t, /Basecamp y camiones/);
    assert.doesNotMatch(t, /ZBEDEP/);
    const sinCoordenadas = L.o.textoPaseOperativo({ lugar: { ...LUGAR, latitud: Number.NaN, longitud: Number.NaN }, galiboM: null, potenciaKw: null });
    assert.doesNotMatch(sinCoordenadas, /Google Maps|GPS/);
  });

  test("el Basecamp escrito en la parada vale si no hay croquis, y los asteriscos no rompen el formato", () => {
    const t = L.o.textoPaseOperativo({ lugar: { ...LUGAR, nombre: "Casa *Roja*" }, galiboM: null, potenciaKw: null, baseProd: "Plaza del Ayuntamiento", acceso: "Llamar a *recepción*" });
    assert.match(t, /^\*PASE OPERATIVO · Casa Roja\*/);
    assert.match(t, /- Basecamp: Plaza del Ayuntamiento/);
    assert.match(t, /Acceso y estacionamiento: Llamar a recepción/);
  });
});

// ---------------------------------------------------------------- Hoja de jornada
describe("las secuencias aparecen en las hojas de jornada solo para el equipo", () => {
  const montar = () => {
  const sec = L.s.resumenSecuenciasOpcional([{ id: "1", numero: "12", efecto: "noche", minutos: 60, ambientacion: "Quitar cartelería" }]);
  const loc = {
    id: "l1", nombre: "Casa del Jardín", tipoEspacio: "Vivienda", direccion: "Calle Mayor 12", distrito: "Centro", municipio: "Madrid",
    latitud: 40.4168, longitud: -3.7038, esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "",
    permisoEstado: "", permisoTipo: "", permisoFecha: "",
    operativa: { estado: "APROBADA", potenciaKw: null, galiboM: null, baseProd: false, motivoPermiso: "via", verificacion: "", tieneContacto: false, secuencias: sec },
  };
  const jornada = L.j.anadirParadas(L.j.nuevaJornada("Día 1", "2027-03-03"), ["l1"]);
  return { jornada, paradas: L.j.calcularRuta(jornada, [loc]) };
  };

  test("textoJornada interno resume las secuencias y la versión externa no", () => {
    const { jornada, paradas } = montar();
    const interno = L.j.textoJornada("Proyecto", jornada, paradas, { interno: true });
    assert.match(interno, /Secuencias: 1 secuencia \(12\) · 1 h · Noche/);
    assert.match(interno, /· Sec\. 12 · Noche · 1 h: Quitar cartelería/);
    assert.doesNotMatch(L.j.textoJornada("Proyecto", jornada, paradas, { interno: false }), /Secuencias|cartelería/);
  });
});

// ---------------------------------------------------------------- Centro de Mando: fianzas
const HOY = "2027-03-24";
const entrada = (id, nombre, estado = "APROBADA") => ({ id, nombre, estado, tipoEspacio: "Vivienda", distritoBarrio: "Chamberí", esZbedepCentro: false, afeccionTrafico: null, metrosReserva: 20, jornadasAsignadas: null });
const fila = (e, g) => L.p.calcularFila(e, g, HOY);
const g = (fecha, jornadas = 1) => ({ tarifaRodaje: "500", jornadasRodaje: jornadas, jornadasMontaje: 0, fechaRodaje: fecha });

function mando() {
  const casos = [
    ["a", "Casa A", g("2027-03-10", 2), { fianza: "500" }, { fianza: "depositada" }], // rodaje terminado y sin recuperar
    ["b", "Casa B", g("2027-04-20"), { fianza: "300" }, { fianza: "revision" }], // rodaje por venir
    ["c", "Casa C", g("2027-03-01"), { fianza: "200" }, { fianza: "devuelta", fianzaFecha: "2027-03-15" }],
    ["d", "Casa D", g("2027-04-25"), { fianza: "150" }, undefined], // importe sin estado
    ["e", "Casa E", g("2027-05-01"), {}, undefined], // sin fianza
  ];
  const filas = casos.map(([id, nombre, gestion, costes, cierre]) => L.m.filaMando(fila(entrada(id, nombre), gestion), costes, cierre, HOY));
  return L.m.resumenMando(filas, null);
}

describe("Centro de Mando: seguimiento de fianzas", () => {
  test("clasifica cada fianza según su estado y la fecha de fin de rodaje", () => {
    const { filas } = mando();
    const nivel = Object.fromEntries(filas.map((f) => [f.id, f.fianza.nivel]));
    assert.deepEqual(nivel, { c: "devuelta", a: "recuperar", b: "vigilar", d: "sinRegistrar", e: "ninguna" });
    const a = filas.find((f) => f.id === "a");
    assert.equal(a.fianza.finRodaje, "2027-03-11", "10 de marzo más 2 jornadas");
    assert.equal(a.fianza.rodajeTerminado, true);
    assert.equal(filas.find((f) => f.id === "c").fianza.fecha, "2027-03-15");
  });

  test("el resumen suma lo que sigue por recuperar y señala las atrasadas", () => {
    const r = mando().fianzas;
    assert.equal(r.porRecuperar, 800, "depositada 500 + en revisión 300");
    assert.equal(r.enRevision, 300);
    assert.equal(r.devuelta, 200);
    assert.equal(r.atrasadas, 1);
    assert.equal(r.importeAtrasadas, 500);
    assert.equal(r.sinRegistrar, 1);
    assert.deepEqual(r.filas.map((f) => f.id), ["a", "b", "d", "c"], "primero lo que hay que recuperar; sin fianza no aparece");
  });

  test("una fianza viva con el rodaje por venir no se marca como atrasada", () => {
    assert.equal(L.m.seguimientoFianza(300, { fianza: "depositada" }, "2027-04-20", 1, HOY).nivel, "vigilar");
    assert.equal(L.m.seguimientoFianza(300, { fianza: "depositada" }, "2027-03-24", 1, HOY).nivel, "vigilar", "el último día de rodaje aún no ha terminado");
    assert.equal(L.m.seguimientoFianza(300, { fianza: "depositada" }, null, 1, HOY).nivel, "vigilar", "sin fecha de rodaje no se puede dar por terminado");
    assert.equal(L.m.seguimientoFianza(0, undefined, null, 1, HOY).nivel, "ninguna");
  });

  test("el CSV incluye el estado y la fecha de devolución de la fianza", () => {
    const csv = L.m.csvCuadroControl(mando());
    const lineas = csv.replace(/^﻿/, "").split("\r\n");
    for (const linea of lineas) assert.equal(linea.split(";").length, L.m.CABECERA_CSV_MANDO.length, linea);
    assert.ok(L.m.CABECERA_CSV_MANDO.includes("Estado de la fianza"));
    assert.ok(L.m.CABECERA_CSV_MANDO.includes("Devolución de la fianza"));
    assert.match(lineas.find((l) => l.startsWith("Casa A;")), /;Depositada;;/);
    assert.match(lineas.find((l) => l.startsWith("Casa C;")), /;Devuelta;2027-03-15;/);
    assert.match(lineas.find((l) => l.startsWith("Casa D;")), /;Sin registrar;;/);
    assert.match(lineas.at(-1), /;Por recuperar: 800;/);
  });

  test("el PDF interno lleva la tabla de fianzas", async () => {
    const resumen = mando();
    const euros = (v) => `${(Math.round(v * 100) / 100).toLocaleString("es-ES")} €`;
    const blob = await L.pdf.generarCuadroControlPdf({ proyecto: "La Ciudad Dormida", fecha: HOY, resumen, eventos: [], euros });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
    assert.ok(bytes.length > 3000);
    assert.match(fuente("app/components/cuadroControlPdf.tsx"), /Seguimiento de fianzas/);
  });
});

// ---------------------------------------------------------------- Privacidad
describe("todo lo nuevo es interno: nada llega a invitados, a la vista de cliente ni al Dossier de cliente", () => {
  const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
  const importadores = (patron, excluidos) => todos.filter((f) => !excluidos.includes(f) && patron.test(fuente(f))).sort();

  test("el servidor no entrega secuencias ni cierre a quien solo consulta (lista blanca)", () => {
    const privacidad = fuente("lib/privacidad.ts");
    const visibles = privacidad.slice(privacidad.indexOf("const GESTION_VISIBLE"), privacidad.indexOf("const GESTION_TEXTO"));
    assert.doesNotMatch(visibles, /secuencias|cierre|fianza/);
    const filaBd = {
      id: "l1",
      title: "Casa",
      extra: {
        gestion: {
          secuencias: [{ id: "1", numero: "12", efecto: "noche", ambientacion: "Quitar cartelería", minutos: 60 }],
          cierre: { checklist: ["llaves"], incidencias: "Mancha en la alfombra", fianza: "depositada" },
          costes: { fianza: "500" },
          horaLuz: 17,
        },
        ficha: {},
      },
    };
    const gestion = L.v.filaDeConsulta(filaBd).extra.gestion;
    assert.equal(gestion.secuencias, undefined);
    assert.equal(gestion.cierre, undefined);
    assert.equal(gestion.costes, undefined);
    assert.equal(gestion.horaLuz, 17, "lo público sigue pasando");
    assert.doesNotMatch(JSON.stringify(L.v.filaDeConsulta(filaBd)), /cartelería|alfombra|depositada|500/);
  });

  test("las secuencias, el cierre y el pase solo los conocen las pantallas internas", () => {
    assert.deepEqual(importadores(/secuencias-localizacion/, ["lib/secuencias-localizacion.ts"]), [
      "app/components/ExploradorLocalizaciones.tsx",
      // Plan de Rodaje (interno, ver mejora24).
      "app/components/PlanRodaje.tsx",
      "app/components/SecuenciasLocalizacion.tsx",
      "lib/gestion-localizacion.ts",
      "lib/historial-ficha.ts",
      "lib/jornada.ts",
      "lib/plan-rodaje.ts",
    ]);
    assert.deepEqual(importadores(/cierre-localizacion/, ["lib/cierre-localizacion.ts"]), [
      "app/components/CierreLocalizacion.tsx",
      "app/components/EstadoDocumental.tsx",
      "app/components/PanelControlProyecto.tsx",
      "app/components/cuadroControlPdf.tsx",
      "lib/centro-mando.ts",
      "lib/estado-documental.ts",
      "lib/filtros-rapidos.ts",
      "lib/gestion-localizacion.ts",
      "lib/historial-ficha.ts",
    ]);
    // lib/orden-rodaje.ts (Orden de Rodaje, interna) reutiliza los avisos de acceso y el enlace de mapas del pase.
    assert.deepEqual(importadores(/pase-operativo/, ["lib/pase-operativo.ts"]), ["app/components/ExploradorLocalizaciones.tsx", "app/components/PaseOperativo.tsx", "app/components/PlanJornada.tsx", "lib/orden-rodaje.ts"]);
  });

  test("las superficies de cliente y el servidor no mencionan secuencias, cierre ni pase", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/packProduccion.ts", "app/components/dossierPdf.tsx", "app/components/PresentacionCliente.tsx"]) {
      assert.doesNotMatch(fuente(f), /secuencias|cierre-localizacion|CierreLocalizacion|wrap-?out|pase-operativo|PaseOperativo/i, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /secuencias-localizacion|cierre-localizacion|pase-operativo/i, f);
  });

  test("en el Explorador, los tres bloques solo existen con ocultarInterno apagado", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /\{!ocultarInterno && \(\s*<SecuenciasLocalizacion/);
    assert.match(e, /\{!ocultarInterno && <PaseOperativo datos=\{datosPaseDe\(localizacionActiva\)\}/);
    // El cierre está dentro de la pestaña de permisos, que no se monta con ocultarInterno.
    const tabs = e.slice(e.indexOf("const PESTANAS_FICHA"), e.indexOf("const PESTANAS_FICHA") + 900);
    assert.match(tabs, /id: "permisos"[^}]*interna: true/);
    const cierre = e.indexOf("<CierreLocalizacionBloque");
    const apertura = e.lastIndexOf("{!ocultarInterno && (", cierre);
    assert.ok(apertura > e.indexOf('id="ficha-panel-visual"'), "el cierre cuelga de un bloque !ocultarInterno");
    assert.match(e, /operativa: ocultarInterno\s*\? undefined/);
    assert.match(e, /secuencias: resumenSecuenciasOpcional\(/);
  });

  test("en las hojas de jornada, el resumen de secuencias y el pase solo salen con ocultarInterno apagado", () => {
    const p = fuente("app/components/PlanJornada.tsx");
    assert.match(p, /\{!ocultarInterno && p\.loc\?\.operativa\?\.secuencias && \(/);
    assert.match(p, /\{!ocultarInterno && p\.loc\?\.operativa && \(\s*<div className="locamad-no-print mt-2">\s*<PaseOperativo/);
    // La hoja impresa lo lleva dentro del bloque interno.
    const impresa = p.slice(p.indexOf("function HojaImpresa"), p.indexOf("function FormularioJornada"));
    assert.ok(impresa.indexOf("data-secuencias-jornada-impresa") > impresa.indexOf("{!ocultarInterno && ("));
  });

  test("los datos nuevos viven en el JSONB existente: el esquema de Supabase no cambia", () => {
    assert.match(fuente("lib/gestion-localizacion.ts"), /secuencias\?: SecuenciaLocalizacion\[\];/);
    assert.match(fuente("lib/gestion-localizacion.ts"), /cierre\?: CierreLocalizacion;/);
    for (const f of ["lib/secuencias-localizacion.ts", "lib/cierre-localizacion.ts", "lib/pase-operativo.ts", "app/components/SecuenciasLocalizacion.tsx", "app/components/CierreLocalizacion.tsx", "app/components/PaseOperativo.tsx"]) {
      assert.doesNotMatch(fuente(f), /from "[^"]*supabase|fetch\(|localStorage\.|sessionStorage\./i, f);
    }
    const esquema = fuente("supabase/sync_schema.sql");
    assert.doesNotMatch(esquema, /secuencias|wrap|cierre_|pase_/i);
  });

  test("los bloques solo se editan con permiso de edición y el pase no copia nada sin pulsar", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /<SecuenciasLocalizacion\s+editable=\{puedeGestionar\}/);
    assert.match(e, /<CierreLocalizacionBloque\s+editable=\{puedeGestionar\}/);
    const pase = fuente("app/components/PaseOperativo.tsx");
    assert.match(pase, /useState\(false\);\s*\n\s*const \[hora/, "el contacto arranca apagado");
    assert.match(pase, /const \[incluirContacto, setIncluirContacto\] = useState\(false\)/);
  });

  test("traducciones al inglés de lo nuevo", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Secuencias y ambientación", "Copiar Pase Operativo", "Cierre de localización (wrap-out)", "Seguimiento de fianzas", "Estado de la fianza", "Incluir el contacto operativo de set"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });
});
