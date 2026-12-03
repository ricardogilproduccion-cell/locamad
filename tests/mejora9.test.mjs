// Mejora 9: planificador de rutas en jornada, datos operativos de set (solo interno) y filtros de producción (Ctrl K).
// Lógica pura: lo importante es que lo operativo e interno no exista para invitados ni para la vista de cliente.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora9-"));
  const entrada = join(temporal, "entrada.ts");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as jornada from "${ruta("jornada")}";`,
      `export * as privacidad from "${ruta("privacidad")}";`,
      `export * as filtros from "${ruta("filtros-produccion")}";`,
      `export * as esquema from "${ruta("esquema-ruta")}";`,
    ].join("\n"),
  );
  const salida = join(temporal, "lib.mjs");
  await build({ entryPoints: [entrada], outfile: salida, bundle: true, platform: "node", format: "esm", logLevel: "silent", tsconfig: join(RAIZ, "tsconfig.json") });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

// ---------------------------------------------------------------- datos de prueba
const loc = (id, extra = {}) => ({
  id,
  nombre: `Lugar ${id}`,
  tipoEspacio: "Calle",
  direccion: `Calle ${id}, 1`,
  distrito: "Salamanca",
  municipio: "Madrid",
  latitud: 40.43,
  longitud: -3.68,
  esZbedepCentro: false,
  aparcamientoSer: null,
  contacto: "Ana Propietaria",
  telefono: "600123123",
  email: "ana@example.com",
  permisoEstado: "",
  permisoTipo: "",
  permisoFecha: "",
  ...extra,
});

const operativa = (extra = {}) => ({
  estado: "DISPONIBLE",
  potenciaKw: null,
  galiboM: null,
  baseProd: false,
  motivoPermiso: "ninguno",
  verificacion: "estimado",
  tieneContacto: true,
  ...extra,
});

const parada = (id, extra = {}) => ({ id, llegada: null, duracionMin: 45, nota: "", convocatoria: null, cargaDescarga: "", baseProd: "", acceso: "", ...extra });

const jornadaBase = (extra = {}) => ({
  id: "j1",
  titulo: "Jornada 1",
  fecha: "2026-06-10",
  horaInicio: "09:00",
  paradas: [parada("a"), parada("b")],
  baseId: null,
  actualizada: "2026-06-01T10:00:00.000Z",
  ...extra,
});

const HOY = "2026-06-01";

// ---------------------------------------------------------------- datos operativos de set
describe("datos operativos de set en la jornada", () => {
  test("la lectura conserva convocatoria, carga/descarga, base, acceso y baseId", () => {
    const plan = L.jornada.leerPlan({
      version: 2,
      jornadas: [
        {
          id: "j1",
          fecha: "2026-06-10",
          baseId: "base-1",
          paradas: [{ id: "a", convocatoria: "07:30", cargaDescarga: "Puerta de servicio", baseProd: "Parking P-2", acceso: "Entrar por la calle trasera" }],
        },
      ],
    });
    const j = plan.jornadas[0];
    assert.equal(j.baseId, "base-1");
    assert.deepEqual(
      [j.paradas[0].convocatoria, j.paradas[0].cargaDescarga, j.paradas[0].baseProd, j.paradas[0].acceso],
      ["07:30", "Puerta de servicio", "Parking P-2", "Entrar por la calle trasera"],
    );
  });

  test("valores inválidos se descartan y los textos largos se recortan", () => {
    const plan = L.jornada.leerPlan({
      jornadas: [
        {
          id: "j1",
          fecha: "2026-06-10",
          baseId: "no valido!",
          paradas: [{ id: "a", convocatoria: "25:99", cargaDescarga: "x".repeat(900), baseProd: 5, acceso: "y".repeat(2000) }],
        },
      ],
    });
    const j = plan.jornadas[0];
    assert.equal(j.baseId, null);
    assert.equal(j.paradas[0].convocatoria, null);
    assert.equal(j.paradas[0].cargaDescarga.length, L.jornada.MAX_DATO_OPERATIVO);
    assert.equal(j.paradas[0].baseProd, "");
    assert.equal(j.paradas[0].acceso.length, L.jornada.MAX_ACCESO);
  });

  test("sobreviven al documento guardado y a la fusión de dos versiones", () => {
    const j = jornadaBase({ baseId: "base-1", paradas: [parada("a", { convocatoria: "08:00", acceso: "Rampa norte" })] });
    const ida = L.jornada.leerPlan(L.jornada.documentoDePlan({ jornadas: [j], borradas: {} }));
    assert.equal(ida.jornadas[0].paradas[0].acceso, "Rampa norte");
    const nueva = { ...j, actualizada: "2026-06-02T10:00:00.000Z", paradas: [parada("a", { convocatoria: "08:15", acceso: "Rampa sur" })] };
    const fusion = L.jornada.fusionarPlanes(ida, { jornadas: [nueva], borradas: {} });
    assert.equal(fusion.jornadas[0].paradas[0].convocatoria, "08:15");
    assert.equal(fusion.jornadas[0].baseId, "base-1");
  });

  test("una jornada guardada antes de la mejora (sin los campos nuevos) sigue siendo válida", () => {
    const plan = L.jornada.leerPlan({ jornadas: [{ id: "vieja", fecha: "2026-05-01", paradas: [{ id: "a", llegada: "10:00", duracionMin: 30, nota: "n" }] }] });
    const p = plan.jornadas[0].paradas[0];
    assert.deepEqual([p.convocatoria, p.cargaDescarga, p.baseProd, p.acceso], [null, "", "", ""]);
    assert.equal(plan.jornadas[0].baseId, null);
  });

  test("nuevas jornadas y paradas añadidas nacen con los campos vacíos", () => {
    const nueva = L.jornada.nuevaJornada("Día 1", "2026-06-10");
    assert.equal(nueva.baseId, null);
    const con = L.jornada.anadirParadas(nueva, ["x"]);
    assert.deepEqual([con.paradas[0].convocatoria, con.paradas[0].acceso], [null, ""]);
  });
});

// ---------------------------------------------------------------- privacidad
describe("privacidad de lo operativo", () => {
  const plan = {
    borradas: {},
    jornadas: [
      jornadaBase({
        titulo: "Rodaje, tarifa 450 €",
        baseId: "base-1",
        paradas: [parada("a", { nota: "Llamar al 600123123", convocatoria: "07:30", cargaDescarga: "Muelle 3", baseProd: "Parking P-2", acceso: "Contacto: ana@example.com" })],
      }),
    ],
  };

  test("planDeConsulta vacía convocatoria, carga, base, acceso, nota y baseId", () => {
    const visto = L.privacidad.planDeConsulta(plan);
    const j = visto.jornadas[0];
    assert.equal(j.baseId, null);
    const p = j.paradas[0];
    assert.deepEqual([p.nota, p.convocatoria, p.cargaDescarga, p.baseProd, p.acceso], ["", null, "", "", ""]);
  });

  test("lo que ve un invitado no contiene teléfonos, correos, tarifas ni datos de set", () => {
    const texto = JSON.stringify(L.privacidad.planDeConsulta(plan));
    for (const secreto of ["600123123", "ana@example.com", "450", "Muelle 3", "Parking P-2", "07:30", "base-1"]) {
      assert.ok(!texto.includes(secreto), `no debe aparecer «${secreto}»`);
    }
  });

  test("no se modifica el plan original (la vista de consulta es una copia)", () => {
    L.privacidad.planDeConsulta(plan);
    assert.equal(plan.jornadas[0].paradas[0].acceso, "Contacto: ana@example.com");
    assert.equal(plan.jornadas[0].baseId, "base-1");
  });

  test("el texto para copiar/compartir omite lo interno cuando no es interno", () => {
    const j = plan.jornadas[0];
    const calculadas = L.jornada.calcularRuta(j, [loc("a", { operativa: operativa() })]);
    const interno = L.jornada.textoJornada("Proyecto", j, calculadas, { interno: true });
    const externo = L.jornada.textoJornada("Proyecto", j, calculadas, { interno: false });
    assert.match(interno, /Convocatoria: 07:30/);
    assert.match(interno, /Carga \/ descarga: Muelle 3/);
    assert.match(interno, /Base de producción: Parking P-2/);
    assert.match(interno, /600123123/);
    for (const secreto of ["Convocatoria:", "Muelle 3", "Parking P-2", "600123123", "Ana Propietaria", "Llamar al"]) {
      assert.ok(!externo.includes(secreto), `el texto externo no debe incluir «${secreto}»`);
    }
  });

  test("vista=cliente: la presentación del servidor no trata las jornadas ni los datos operativos", () => {
    for (const fichero of ["presentacion-cliente.ts", "presentacion-servidor.ts"]) {
      const fuente = readFileSync(join(RAIZ, "lib", fichero), "utf8");
      for (const palabra of ["jornada", "convocatoria", "cargaDescarga", "baseProd", "baseId"]) {
        assert.ok(!fuente.toLowerCase().includes(palabra.toLowerCase()), `${fichero} no debe mencionar «${palabra}»`);
      }
    }
  });

  test("la API de jornadas aplica planDeConsulta a quien no gestiona", () => {
    const fuente = readFileSync(join(RAIZ, "app", "api", "supabase", "jornadas", "route.ts"), "utf8");
    // Ve el plan completo solo quien gestiona Y es de su propio espacio: un invitado a un proyecto ajeno recibe la vista de consulta.
    assert.match(fuente, /puedeGestionarLocalizaciones\([^)]*\)\s*&&\s*esDelEspacio\([^)]*\)\)\s*\?\s*planDeConsulta\(plan\)\s*:\s*plan/);
  });

  test("sync_schema.sql documenta los campos sin tocar RLS ni borrar nada", () => {
    const sql = readFileSync(join(RAIZ, "supabase", "sync_schema.sql"), "utf8");
    assert.match(sql, /Mejora 9/);
    assert.match(sql, /alter table public\.hojas_jornada enable row level security;/);
    // Sin contar comentarios, no hay borrados de tablas ni de columnas (las vistas antiguas y los triggers se recrean, no los datos).
    const sinComentarios = sql.split(/\r?\n/).filter((linea) => !linea.trim().startsWith("--")).join(" ");
    assert.ok(!/drop table|drop column|truncate/i.test(sinComentarios));
  });
});

// ---------------------------------------------------------------- alertas logísticas
describe("alertas logísticas de la jornada", () => {
  test("sin datos operativos solo puede salir ZBEDEP (dato público)", () => {
    assert.deepEqual(L.jornada.alertasLogisticas(loc("a")), []);
    const z = L.jornada.alertasLogisticas(loc("z", { esZbedepCentro: true }));
    assert.deepEqual(z.map((a) => [a.tipo, a.nivel]), [["zbedep", "alerta"]]);
    assert.deepEqual(L.jornada.alertasLogisticas(null), []);
  });

  test("gálibo: bajo = alerta, sin medir = aviso, suficiente = ok", () => {
    const nivel = (galiboM) => L.jornada.alertasLogisticas(loc("a", { operativa: operativa({ galiboM }) })).find((a) => a.tipo === "galibo");
    assert.equal(nivel(3.2).nivel, "alerta");
    assert.equal(nivel(3.2).corto, "Gálibo 3.2 m");
    assert.equal(nivel(null).nivel, "aviso");
    assert.equal(nivel(4).nivel, "ok");
    assert.equal(nivel(5.5).nivel, "ok");
  });

  test("potencia: sin confirmar = aviso, con kW = ok", () => {
    const p = (potenciaKw) => L.jornada.alertasLogisticas(loc("a", { operativa: operativa({ potenciaKw }) })).find((a) => a.tipo === "potencia");
    assert.equal(p(null).nivel, "aviso");
    assert.equal(p(30).nivel, "ok");
    assert.equal(p(30).corto, "30 kW");
  });

  test("permiso: estados simples y trámites pendientes o fuera de plazo", () => {
    const permiso = (permisoEstado, tramite) => L.jornada.alertasLogisticas(loc("a", { permisoEstado, operativa: operativa({ tramite }) })).find((a) => a.tipo === "permiso");
    assert.equal(permiso("APROBADO").nivel, "ok");
    assert.equal(permiso("DENEGADO").nivel, "alerta");
    assert.equal(permiso("PENDIENTE").nivel, "aviso");
    assert.equal(permiso("CONDICIONADO").corto, "Permiso condicionado");
    assert.equal(permiso("").corto, "Permiso sin registrar");
    // El plazo se evalúa con la fecha de hoy: una fecha límite pasada siempre está vencida.
    const vencido = permiso("PENDIENTE", { estado: "presentado", fechaLimite: "2020-01-01" });
    assert.equal(vencido.nivel, "alerta");
    assert.equal(vencido.corto, "Permiso vencido");
    const lejano = permiso("PENDIENTE", { estado: "presentado", fechaLimite: "2999-01-01" });
    assert.equal(lejano.nivel, "aviso");
    assert.equal(lejano.corto, "Permiso pendiente");
  });

  test("resumenAlertas cuenta paradas por tipo y separa las limpias", () => {
    const limpia = loc("ok", { permisoEstado: "APROBADO", operativa: operativa({ galiboM: 5, potenciaKw: 50 }) });
    const baja = loc("baja", { permisoEstado: "APROBADO", operativa: operativa({ galiboM: 3, potenciaKw: 50 }) });
    const zb = loc("zb", { esZbedepCentro: true });
    const r = L.jornada.resumenAlertas([{ loc: limpia }, { loc: baja }, { loc: zb }, { loc: null }]);
    assert.equal(r.total, 4);
    assert.equal(r.alertas.galibo, 1);
    assert.equal(r.alertas.zbedep, 1);
    assert.equal(r.limpias, 2); // la limpia y la parada sin localización
  });
});

// ---------------------------------------------------------------- ruta con base
describe("ruta de la jornada con base de producción", () => {
  const a = loc("a", { latitud: 40.416, longitud: -3.703 });
  const b = loc("b", { latitud: 40.45, longitud: -3.69 });
  const base = loc("base", { latitud: 40.4, longitud: -3.7 });

  test("sin base, los totales son los de los tramos entre paradas", () => {
    const calculadas = L.jornada.calcularRuta(jornadaBase(), [a, b]);
    const r = L.jornada.resumenRutaJornada(calculadas, null);
    assert.equal(r.salida, null);
    assert.equal(r.regreso, null);
    assert.equal(r.salidaBase, null);
    assert.equal(r.km, calculadas[1].traslado.km);
  });

  test("con base se suman la salida y el regreso y se calculan las horas de salida/regreso", () => {
    const calculadas = L.jornada.calcularRuta(jornadaBase(), [a, b]);
    const sin = L.jornada.resumenRutaJornada(calculadas, null);
    const r = L.jornada.resumenRutaJornada(calculadas, base);
    assert.ok(r.salida && r.regreso);
    assert.ok(r.km > sin.km);
    assert.ok(r.minutosCoche > sin.minutosCoche);
    assert.equal(r.salidaBase, calculadas[0].llegada - r.salida.minutos);
    assert.equal(r.regresoBase, calculadas[1].fin + r.regreso.minutos);
    assert.ok(Math.abs(r.km - (calculadas[1].traslado.km + r.salida.km + r.regreso.km)) < 1e-9);
  });

  test("una base sin coordenadas no rompe el resumen", () => {
    const calculadas = L.jornada.calcularRuta(jornadaBase(), [a, b]);
    const r = L.jornada.resumenRutaJornada(calculadas, { ...base, latitud: Number.NaN, longitud: Number.NaN });
    assert.equal(r.salida, null);
    assert.equal(r.regreso, null);
  });

  test("la convocatoria anterior a la llegada calculada genera una alerta; sin convocatoria no", () => {
    const j = jornadaBase({ paradas: [parada("a", { convocatoria: "08:00" }), parada("b")] });
    const calculadas = L.jornada.calcularRuta(j, [a, b]);
    assert.match(calculadas[0].avisos[0].texto, /^Convocatoria a las 08:00: llegas a las 09:00/);
    assert.ok(!calculadas[1].avisos.some((x) => x.texto.startsWith("Convocatoria")));
    const holgada = L.jornada.calcularRuta(jornadaBase({ paradas: [parada("a", { convocatoria: "09:30" })] }), [a]);
    assert.ok(!holgada[0].avisos.some((x) => x.texto.startsWith("Convocatoria")));
  });

  test("una jornada con paradas sin los campos nuevos se calcula igual (compatibilidad)", () => {
    const antigua = { ...jornadaBase(), paradas: [{ id: "a", llegada: null, duracionMin: 45, nota: "" }] };
    const calculadas = L.jornada.calcularRuta(antigua, [a]);
    assert.equal(calculadas.length, 1);
    assert.ok(!calculadas[0].avisos.some((x) => x.texto.startsWith("Convocatoria")));
  });
});

// ---------------------------------------------------------------- esquema
describe("esquema de la ruta", () => {
  test("proyecta dentro del lienzo, con el norte arriba y sin deformar", () => {
    const e = L.esquema.proyectarEsquema(
      [
        { clave: "sur", latitud: 40.4, longitud: -3.7 },
        { clave: "norte", latitud: 40.5, longitud: -3.7 },
        { clave: "este", latitud: 40.45, longitud: -3.6 },
      ],
      640,
      210,
      30,
    );
    for (const { x, y } of e.puntos.values()) {
      assert.ok(x >= 30 - 1e-6 && x <= 610 + 1e-6, `x=${x}`);
      assert.ok(y >= 30 - 1e-6 && y <= 180 + 1e-6, `y=${y}`);
    }
    assert.ok(e.puntos.get("norte").y < e.puntos.get("sur").y, "el norte queda más arriba");
    assert.ok(e.puntos.get("este").x > e.puntos.get("sur").x, "el este queda a la derecha");
  });

  test("un solo punto (o varios coincidentes) queda centrado y sin puntos no falla", () => {
    const uno = L.esquema.proyectarEsquema([{ clave: "a", latitud: 40.4, longitud: -3.7 }], 640, 210, 30);
    assert.deepEqual(uno.puntos.get("a"), { x: 320, y: 105 });
    assert.equal(L.esquema.proyectarEsquema([], 640, 210, 30).puntos.size, 0);
    const iguales = L.esquema.proyectarEsquema([{ clave: "a", latitud: 40.4, longitud: -3.7 }, { clave: "b", latitud: 40.4, longitud: -3.7 }], 640, 210, 30);
    assert.deepEqual(iguales.puntos.get("b"), { x: 320, y: 105 });
  });

  test("ignora puntos con coordenadas no finitas", () => {
    const e = L.esquema.proyectarEsquema([{ clave: "mal", latitud: Number.NaN, longitud: 0 }, { clave: "bien", latitud: 40, longitud: -3 }], 100, 100, 10);
    assert.ok(!e.puntos.has("mal"));
    assert.ok(e.puntos.has("bien"));
  });
});

// ---------------------------------------------------------------- filtros de producción
describe("filtros de producción (criterios)", () => {
  const datos = (extra = {}) => ({ esZbedepCentro: false, espacioBaseProd: false, galiboCamionesM: null, potenciaElectricaKw: null, gestion: {}, ...extra });
  const C = (extra = {}) => ({ ...L.filtros.CRITERIOS_VACIOS, ...extra });
  const ok = (d, c, interno = true) => L.filtros.cumpleCriterios(d, c, { interno, hoy: HOY });

  test("sin criterios todo cumple y hayCriterios es falso", () => {
    assert.equal(L.filtros.hayCriterios(L.filtros.CRITERIOS_VACIOS), false);
    assert.equal(ok(datos(), L.filtros.CRITERIOS_VACIOS), true);
    assert.equal(L.filtros.hayCriterios(C({ base: true })), true);
  });

  test("permiso: cada estado y el grupo «o» entre varios", () => {
    const g = (permisoEstado, tramite) => datos({ gestion: { permisoEstado, tramite } });
    assert.equal(ok(g("APROBADO"), C({ permisos: ["aprobado"] })), true);
    assert.equal(ok(g("PENDIENTE"), C({ permisos: ["aprobado"] })), false);
    assert.equal(ok(g("PENDIENTE"), C({ permisos: ["pendiente"] })), true);
    assert.equal(ok(g("EN_TRAMITE"), C({ permisos: ["pendiente"] })), true);
    assert.equal(ok(g("EN_TRAMITE"), C({ permisos: ["en_tramite"] })), true);
    assert.equal(ok(g("DENEGADO"), C({ permisos: ["denegado"] })), true);
    assert.equal(ok(g(undefined), C({ permisos: ["sin_registrar"] })), true);
    assert.equal(ok(g("APROBADO"), C({ permisos: ["sin_registrar"] })), false);
    assert.equal(ok(g("DENEGADO"), C({ permisos: ["aprobado", "denegado"] })), true);
    assert.equal(ok(g("CONDICIONADO"), C({ permisos: ["condicionado"] })), true);
  });

  test("permiso: vencido y con aviso dependen de la fecha límite del trámite", () => {
    const g = (fechaLimite) => datos({ gestion: { permisoEstado: "PENDIENTE", tramite: { estado: "presentado", fechaLimite } } });
    assert.equal(ok(g("2026-05-20"), C({ permisos: ["vencido"] })), true);
    assert.equal(ok(g("2026-12-31"), C({ permisos: ["vencido"] })), false);
    assert.equal(ok(g("2026-06-03"), C({ permisos: ["con_aviso"] })), true); // urgente
    assert.equal(ok(g("2026-12-31"), C({ permisos: ["con_aviso"] })), true); // pendiente
  });

  test("quien no es interno ignora los criterios de permiso (no se filtra por un dato que no ve)", () => {
    const d = datos({ gestion: { permisoEstado: "DENEGADO" } });
    assert.equal(ok(d, C({ permisos: ["aprobado"] }), true), false);
    assert.equal(ok(d, C({ permisos: ["aprobado"] }), false), true);
  });

  test("gálibo: por debajo del mínimo se excluye; sin medir se mantiene", () => {
    assert.equal(ok(datos({ galiboCamionesM: 3.5 }), C({ galiboMin: 4 })), false);
    assert.equal(ok(datos({ galiboCamionesM: 4 }), C({ galiboMin: 4 })), true);
    assert.equal(ok(datos({ galiboCamionesM: null }), C({ galiboMin: 4 })), true);
  });

  test("potencia: exige el mínimo y sin dato no cumple", () => {
    assert.equal(ok(datos({ potenciaElectricaKw: 30 }), C({ potenciaMin: 30 })), true);
    assert.equal(ok(datos({ potenciaElectricaKw: 29 }), C({ potenciaMin: 30 })), false);
    assert.equal(ok(datos(), C({ potenciaMin: 10 })), false);
  });

  test("base de producción y ZBEDEP", () => {
    assert.equal(ok(datos({ espacioBaseProd: true }), C({ base: true })), true);
    assert.equal(ok(datos(), C({ base: true })), false);
    assert.equal(ok(datos({ esZbedepCentro: true }), C({ zbedep: "con" })), true);
    assert.equal(ok(datos(), C({ zbedep: "con" })), false);
    assert.equal(ok(datos({ esZbedepCentro: true }), C({ zbedep: "sin" })), false);
    assert.equal(ok(datos(), C({ zbedep: "sin" })), true);
  });

  test("verificación por departamento: nivel (un dato ausente cuenta como estimado) y departamento marcado", () => {
    assert.equal(ok(datos(), C({ verificacion: ["estimado"] })), true);
    assert.equal(ok(datos({ gestion: { verificacion: "visitado" } }), C({ verificacion: ["estimado"] })), false);
    assert.equal(ok(datos({ gestion: { verificacion: "verificado" } }), C({ verificacion: ["visitado", "verificado"] })), true);
    assert.equal(ok(datos({ gestion: { departamentos: ["Arte", "Sonido"] } }), C({ departamentos: ["Arte"] })), true);
    assert.equal(ok(datos({ gestion: { departamentos: ["Sonido"] } }), C({ departamentos: ["Arte"] })), false);
    assert.equal(ok(datos(), C({ departamentos: ["Arte"] })), false);
    assert.equal(ok(datos({ gestion: { verificacion: "verificado", departamentos: ["Arte"] } }), C({ verificacion: ["verificado"], departamentos: ["Arte"] })), true);
  });

  test("todos los permisos del catálogo de filtros tienen etiqueta y ayuda", () => {
    assert.equal(new Set(L.filtros.PERMISO_FILTROS.map((p) => p.id)).size, 8);
    for (const p of L.filtros.PERMISO_FILTROS) assert.ok(p.etiqueta && p.ayuda);
  });
});

describe("Ctrl K: interpretación de la consulta", () => {
  const I = (texto, interno = true) => L.filtros.interpretarConsulta(texto, { interno });

  test("sin filtros devuelve el texto tal cual", () => {
    const r = I("plaza mayor");
    assert.equal(r.texto, "plaza mayor");
    assert.equal(L.filtros.hayCriterios(r.criterios), false);
    assert.deepEqual(r.etiquetas, []);
  });

  test("reconoce gálibo, kW, base y ZBEDEP y deja el resto como texto", () => {
    const r = I("azotea galibo:4 kw:30 base:si zbedep:si");
    assert.equal(r.texto, "azotea");
    assert.equal(r.criterios.galiboMin, 4);
    assert.equal(r.criterios.potenciaMin, 30);
    assert.equal(r.criterios.base, true);
    assert.equal(r.criterios.zbedep, "con");
    assert.equal(r.etiquetas.length, 4);
  });

  test("admite alias, comas decimales y unidades", () => {
    assert.equal(I("altura:3,5m").criterios.galiboMin, 3.5);
    assert.equal(I("potencia:20kw").criterios.potenciaMin, 20);
    assert.equal(I("zbedep:no").criterios.zbedep, "sin");
    assert.equal(I("sin:zbedep").criterios.zbedep, "sin");
  });

  test("permiso: alias y varios valores; no se interpreta si no es interno", () => {
    assert.deepEqual(I("permiso:pendiente").criterios.permisos, ["pendiente"]);
    assert.deepEqual(I("permiso:caducado").criterios.permisos, ["vencido"]);
    assert.deepEqual(I("permiso:aprobado").criterios.permisos, ["aprobado"]);
    const externo = I("permiso:pendiente calle", false);
    assert.deepEqual(externo.criterios.permisos, []);
    assert.equal(externo.etiquetas.length, 0);
  });

  test("verificación y departamento", () => {
    assert.deepEqual(I("verif:visitado").criterios.verificacion, ["visitado"]);
    assert.deepEqual(I("verificacion:verificado").criterios.verificacion, ["verificado"]);
    assert.deepEqual(I("depto:arte").criterios.departamentos, ["Arte"]);
    assert.deepEqual(I("departamento:foto").criterios.departamentos, ["Fotografía"]);
  });

  test("valores no válidos no activan filtros", () => {
    const r = I("galibo:abc kw:-5 verif:nada depto:z permiso:zzz");
    assert.equal(L.filtros.hayCriterios(r.criterios), false);
  });

  test("la consulta completa del enunciado se interpreta entera", () => {
    const r = I("permiso:pendiente galibo:4 kw:30 base:si zbedep:si verif:visitado depto:arte");
    assert.deepEqual(r.criterios, {
      permisos: ["pendiente"],
      galiboMin: 4,
      potenciaMin: 30,
      base: true,
      zbedep: "con",
      verificacion: ["visitado"],
      departamentos: ["Arte"],
    });
    assert.equal(r.texto, "");
  });

  test("los atajos ofrecidos al equipo interno incluyen permiso; a los demás no", () => {
    assert.ok(L.filtros.atajosFiltro(true).some((a) => a.startsWith("permiso:")));
    assert.ok(!L.filtros.atajosFiltro(false).some((a) => a.startsWith("permiso:")));
  });
});
