// Una sola regla en toda la app: con el permiso resuelto (concedido, concedido con condiciones o denegado, venga del
// trámite o del campo antiguo permisoEstado) no hay plazo que vigilar. Nada puede decir «fuera de plazo» ni «presentar
// antes del». El Panel, el Centro de Mando y la ficha se cubren en mejora24; aquí, el resto de sitios.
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
const de = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
let temporal;
let L;
let C;

async function empaquetar(nombre, codigo) {
  const entrada = join(temporal, `${nombre}.tsx`);
  const salida = join(temporal, `${nombre}.mjs`);
  writeFileSync(entrada, codigo);
  await build({
    entryPoints: [entrada],
    outfile: salida,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    jsx: "automatic",
    tsconfig: join(RAIZ, "tsconfig.json"),
    external: ["react", "react-dom", "next", "lucide-react", "@supabase/supabase-js", "suncalc"],
  });
  return import(pathToFileURL(salida).href);
}

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-permiso-"));
  L = await empaquetar(
    "lib",
    ["filtros-produccion", "filtros-rapidos", "tabla-localizaciones", "parte-localizaciones", "cover-sets", "preparacion", "jornada", "tramite-permiso", "centro-mando", "presupuesto-proyecto"]
      .map((m) => `export * as ${m.replace(/-/g, "_")} from "${de(`lib/${m}`)}";`)
      .join("\n"),
  );
  C = await empaquetar(
    "componentes",
    `import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InsigniaTramite } from "${de("app/components/InsigniaTramite")}";
import { DatosOperativos } from "${de("app/components/OperativaParada")}";
import DossierEditorial from "${de("app/components/DossierEditorial")}";
import ComparadorCaraACara from "${de("app/components/ComparadorCaraACara")}";
const pintar = (componente, props) => renderToStaticMarkup(createElement(componente, props));
export const insignia = (props) => pintar(InsigniaTramite, props);
export const operativos = (props) => pintar(DatosOperativos, props);
export const dossier = (props) => pintar(DossierEditorial, props);
export const comparador = (props) => pintar(ComparadorCaraACara, props);`,
  );
});

after(() => rmSync(temporal, { recursive: true, force: true }));

// Un trámite con la fecha límite superada hace años: sin permiso resuelto, siempre avisa.
const VENCIDO = { organismo: "ayuntamiento", fechaLimite: "2020-01-02" };
const SIN_RESOLVER = { permisoEstado: "", tramite: VENCIDO };
const CONCEDIDOS = [
  { permisoEstado: "APROBADO", tramite: VENCIDO },
  { permisoEstado: "CONDICIONADO", tramite: VENCIDO },
  { permisoEstado: "PENDIENTE", tramite: { ...VENCIDO, estado: "concedido" } },
];
const DENEGADOS = [
  { permisoEstado: "DENEGADO", tramite: { ...VENCIDO, estado: "presentado" } },
  { permisoEstado: "", tramite: { ...VENCIDO, estado: "denegado" } },
];
const RESUELTOS = [...CONCEDIDOS, ...DENEGADOS];
const FUERA = /fuera de plazo|plazo vencido|permiso vencido|presentar antes del|límite 02\/01\/2020/i;
const caso = (gestion) => JSON.stringify(gestion);

const localizacion = (id = "a", cambios = {}) => ({
  id,
  nombre: "Ateneo",
  estado: "APROBADA",
  tipoEspacio: "Palacio",
  estilo: null,
  direccion: "Calle del Prado 21",
  distritoBarrio: "Centro",
  distrito: "Centro",
  municipio: "Madrid",
  latitud: 40.416,
  longitud: -3.703,
  esZbedepCentro: true,
  esZbe: true,
  aparcamientoSer: null,
  fotos: [],
  espacioBaseProd: true,
  potenciaElectricaKw: 10,
  galiboCamionesM: 5,
  tomaAgua: true,
  afeccionTrafico: null,
  orientacionLuz: null,
  asignaciones: [],
  contactos: [],
  ...cambios,
});

const enJornada = (gestion) => ({
  ...localizacion(),
  contacto: "",
  telefono: "",
  email: "",
  permisoEstado: gestion.permisoEstado,
  permisoTipo: "",
  permisoFecha: gestion.tramite?.fechaLimite ?? "",
  operativa: { estado: "APROBADA", potenciaKw: 10, galiboM: 5, baseProd: true, motivoPermiso: "zbedep", verificacion: "visitado", tieneContacto: true, tramite: gestion.tramite },
});

describe("el plazo de presentación (tarjetas de la lista, dossier y paradas)", () => {
  test("se calcula con una única función, que lo apaga si el permiso está resuelto", () => {
    const plazo = (gestion) => L.tramite_permiso.plazoSegunPermiso("zbedep", "2026-12-02", gestion, "2026-12-01");
    assert.equal(plazo(SIN_RESOLVER).estado, "fuera");
    for (const gestion of RESUELTOS) {
      assert.equal(plazo(gestion).limite, null, caso(gestion));
      assert.match(plazo(gestion).estado, /^(concedido|denegado)$/, caso(gestion));
    }
  });

  test("las tarjetas de la lista usan esa función y la insignia mira también el campo antiguo", () => {
    const explorador = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.doesNotMatch(explorador, /\bcalcularPlazo\(/);
    assert.match(explorador, /plazoSegunPermiso\(/);
    assert.equal(explorador.match(/<InsigniaTramite[^>]*permisoEstado=\{/g)?.length, 2);
  });

  test("la insignia del trámite, renderizada", () => {
    assert.match(C.insignia({ ...SIN_RESOLVER }), /Permiso fuera de plazo/);
    for (const gestion of CONCEDIDOS) assert.equal(C.insignia({ ...gestion }), "", caso(gestion));
    for (const gestion of DENEGADOS) {
      assert.match(C.insignia({ ...gestion }), /Permiso denegado/, caso(gestion));
      assert.doesNotMatch(C.insignia({ ...gestion }), FUERA, caso(gestion));
    }
    // Sin trámite guardado manda la insignia del campo antiguo: no se duplica.
    assert.equal(C.insignia({ tramite: undefined, permisoEstado: "DENEGADO" }), "");
  });

  test("los datos operativos de cada parada, renderizados, incluido «Aprobado con condiciones»", () => {
    const pintar = (gestion) => C.operativos({ loc: enJornada(gestion), fechaJornada: "2020-01-15" });
    assert.match(pintar(SIN_RESOLVER), /Permiso: presentar antes del/);
    for (const gestion of RESUELTOS) assert.doesNotMatch(pintar(gestion), FUERA, caso(gestion));
    assert.match(pintar(CONCEDIDOS[1]), /Permiso condicionado/);
    assert.match(pintar(CONCEDIDOS[0]), /Permiso aprobado/);
    for (const gestion of DENEGADOS) assert.match(pintar(gestion), /Permiso denegado/, caso(gestion));
  });

  test("el dossier, renderizado: «Presentar antes del» solo sin resolver y solo para el equipo", () => {
    const pintar = (gestion, ocultarInterno = false) =>
      C.dossier({ localizaciones: [localizacion()], gestion: { a: { fechaRodaje: "2020-01-15", ...gestion } }, notasJefatura: {}, titulo: "Prueba", cliente: "", tema: "claro", proyecto: null, alcance: "visibles", ocultarInterno, permisosResueltos: L.tramite_permiso.permisosResueltos({ a: gestion }) });
    assert.match(pintar(SIN_RESOLVER), /Presentar antes del/);
    for (const gestion of CONCEDIDOS) {
      assert.doesNotMatch(pintar(gestion), /Presentar antes del/, caso(gestion));
      assert.match(pintar(gestion), /Permiso concedido/, caso(gestion));
    }
    for (const gestion of DENEGADOS) {
      assert.doesNotMatch(pintar(gestion), /Presentar antes del/, caso(gestion));
      assert.match(pintar(gestion), /Permiso denegado/, caso(gestion));
    }
    // En vista de cliente no sale ni la fecha de presentación ni la situación del permiso.
    for (const gestion of [SIN_RESOLVER, ...RESUELTOS]) {
      assert.doesNotMatch(pintar(gestion, true), /Presentar antes del|Permiso concedido|Permiso denegado/, caso(gestion));
    }
    // El explorador solo calcula la situación para el equipo, y el dossier sigue sin importar el módulo del trámite.
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /permisosResueltos=\{ocultarInterno \? undefined : permisosResueltos\(gestionLocal\)\}/);
    assert.doesNotMatch(fuente("app/components/DossierEditorial.tsx"), /tramite-permiso/);
  });
});

describe("plan de jornada y sus avisos", () => {
  const ruta = (gestion) =>
    L.jornada.calcularRuta({ id: "j", titulo: "J", fecha: "2026-12-15", horaInicio: "09:00", paradas: [{ id: "a", duracionMin: 45, llegada: "", nota: "" }] }, [enJornada(gestion)]);
  const avisos = (gestion) => ruta(gestion)[0].avisos.map((a) => a.texto).filter((t) => /permiso/i.test(t));

  test("avisos de la ruta", () => {
    assert.match(avisos(SIN_RESOLVER).join(), /fuera de plazo/i);
    for (const gestion of CONCEDIDOS) assert.deepEqual(avisos(gestion), [], caso(gestion));
    for (const gestion of DENEGADOS) assert.deepEqual(avisos(gestion), ["Permiso denegado"], caso(gestion));
    assert.deepEqual(avisos({ permisoEstado: "DENEGADO" }), ["Permiso denegado"]);
  });

  test("alertas logísticas", () => {
    const permiso = (gestion) => L.jornada.alertasLogisticas(enJornada(gestion)).find((a) => a.tipo === "permiso");
    assert.equal(permiso(SIN_RESOLVER).corto, "Permiso vencido");
    assert.equal(permiso(CONCEDIDOS[0]).corto, "Permiso aprobado");
    assert.equal(permiso(CONCEDIDOS[1]).corto, "Permiso condicionado");
    assert.equal(permiso(CONCEDIDOS[2]).corto, "Permiso aprobado");
    for (const gestion of DENEGADOS) assert.equal(permiso(gestion).corto, "Permiso denegado", caso(gestion));
  });

  test("aviso de paradas con permiso por atender: los denegados no cuentan como fuera de plazo", () => {
    const contar = (...gestiones) => L.jornada.permisosPorAtender(gestiones.map((g) => ({ loc: enJornada(g) })));
    assert.deepEqual([contar(SIN_RESOLVER).paradas.length, contar(SIN_RESOLVER).vencidos, contar(SIN_RESOLVER).denegados], [1, 1, 0]);
    assert.equal(contar(...CONCEDIDOS).paradas.length, 0);
    const denegados = contar(...DENEGADOS);
    assert.deepEqual([denegados.paradas.length, denegados.vencidos, denegados.denegados], [2, 0, 2]);
  });

  test("línea de permiso de la hoja de jornada", () => {
    assert.match(L.jornada.lineaPermiso(enJornada(SIN_RESOLVER)), /límite 02\/01\/2020.*⚠/);
    for (const gestion of RESUELTOS) assert.doesNotMatch(L.jornada.lineaPermiso(enJornada(gestion)), FUERA, caso(gestion));
    assert.match(L.jornada.lineaPermiso(enJornada(DENEGADOS[1])), /Permiso denegado/);
  });

  test("preparación logística de la jornada", () => {
    const item = (gestion) =>
      L.preparacion.evaluarPreparacion({ estado: "APROBADA", potenciaKw: 10, galiboM: 5, baseProd: true, motivoPermiso: "zbedep", permisoEstado: gestion.permisoEstado, tramite: gestion.tramite, fechaJornada: "2020-01-15", verificacion: "visitado", tieneContacto: true }).items.find((i) => i.id === "permiso");
    assert.match(item(SIN_RESOLVER).detalle, /fuera de plazo/i);
    assert.equal(item(CONCEDIDOS[0]).detalle, "Aprobado");
    assert.equal(item(CONCEDIDOS[1]).detalle, "Aprobado con condiciones");
    assert.equal(item(CONCEDIDOS[2]).detalle, "Aprobado");
    for (const gestion of DENEGADOS) assert.equal(item(gestion).detalle, "Denegado", caso(gestion));
  });

  test("permiso del Plan B", () => {
    const cover = (gestion) => L.cover_sets.permisoDeCover(gestion);
    assert.equal(cover(SIN_RESOLVER).nivel, "alerta");
    assert.equal(cover(CONCEDIDOS[0]).etiqueta, "Permiso aprobado");
    assert.match(cover(CONCEDIDOS[1]).etiqueta, /condicionado/i);
    assert.equal(cover(CONCEDIDOS[2]).etiqueta, "Permiso aprobado");
    for (const gestion of DENEGADOS) assert.equal(cover(gestion).etiqueta, "Permiso denegado", caso(gestion));
  });
});

describe("filtros, tabla, comparador, parte y calendario", () => {
  const cumple = (gestion, permiso) =>
    L.filtros_produccion.cumpleCriterios({ ...localizacion(), gestion }, { ...L.filtros_produccion.CRITERIOS_VACIOS, permisos: [permiso] }, { interno: true });

  test("filtros de producción", () => {
    assert.equal(cumple(SIN_RESOLVER, "vencido"), true);
    assert.equal(cumple(SIN_RESOLVER, "con_aviso"), true);
    for (const gestion of CONCEDIDOS) {
      assert.equal(cumple(gestion, "vencido"), false, caso(gestion));
      assert.equal(cumple(gestion, "con_aviso"), false, caso(gestion));
    }
    for (const gestion of DENEGADOS) {
      assert.equal(cumple(gestion, "vencido"), false, caso(gestion));
      assert.equal(cumple(gestion, "con_aviso"), true, caso(gestion));
    }
  });

  test("filtros rápidos", () => {
    const porAtender = (gestion) => L.filtros_rapidos.avisosActivos({ esZbedepCentro: false, gestion }).some((a) => a.id === "permiso");
    assert.equal(porAtender(SIN_RESOLVER), true);
    for (const gestion of CONCEDIDOS) assert.equal(porAtender(gestion), false, caso(gestion));
    for (const gestion of DENEGADOS) assert.equal(porAtender(gestion), true, caso(gestion));
  });

  test("columna «Aviso de permiso» de la tabla", () => {
    const aviso = (gestion) => {
      const [titulos, valores] = L.tabla_localizaciones.tablaDeLocalizaciones([{ localizacion: localizacion(), gestion, estado: "APROBADA", proyectos: [], nota: "", notasProduccion: "", ordenDossier: null, base: null, plazoDias: 7 }]);
      return valores[titulos.indexOf("Aviso de permiso")];
    };
    assert.match(aviso(SIN_RESOLVER), /fuera de plazo/i);
    for (const gestion of CONCEDIDOS) assert.equal(aviso(gestion), "", caso(gestion));
    for (const gestion of DENEGADOS) assert.equal(aviso(gestion), "Permiso denegado", caso(gestion));
  });

  test("parte de localizaciones", () => {
    const aviso = (gestion) =>
      L.parte_localizaciones.filaDeParte({ id: "a", nombre: "Ateneo", tipoEspacio: "Palacio", direccion: "Calle del Prado 21", municipio: "Madrid", latitud: 40.416, longitud: -3.703, estado: "Aprobada", gestion, notasProduccion: "", nota: "" }).aviso;
    assert.match(aviso(SIN_RESOLVER), /fuera de plazo/i);
    for (const gestion of CONCEDIDOS) assert.equal(aviso(gestion), "", caso(gestion));
    for (const gestion of DENEGADOS) assert.equal(aviso(gestion), "Permiso denegado", caso(gestion));
  });

  test("comparador, renderizado", () => {
    const pintar = (gestion) =>
      C.comparador({
        columnas: [localizacion()],
        candidatas: [],
        gestion: { a: gestion },
        ajustes: {},
        puedeGestionar: true,
        ocultarInterno: false,
        etiquetaEstado: (e) => e,
        colorEstado: () => "",
        relleno: () => null,
        datosDe: () => ({ orientacion: { id: "sur", estimada: true }, distancia: null, kmBaseCercana: null, diasTramite: 7, notasProduccion: [], coste: null }),
        onCambiar: () => {},
        onUsarSeleccion: null,
        onEstado: () => {},
        onAbrirFicha: () => {},
        onAmpliar: () => {},
      });
    assert.match(pintar(SIN_RESOLVER), /Fuera de plazo/);
    for (const gestion of CONCEDIDOS) {
      assert.doesNotMatch(pintar(gestion), FUERA, caso(gestion));
      assert.match(pintar(gestion), /Permiso concedido/, caso(gestion));
    }
    for (const gestion of DENEGADOS) {
      assert.doesNotMatch(pintar(gestion), FUERA, caso(gestion));
      assert.match(pintar(gestion), /Permiso denegado/, caso(gestion));
    }
  });

  test("el calendario del Centro de Mando no guarda vencimientos de un permiso resuelto", () => {
    const limites = (gestion) => {
      const fila = L.presupuesto_proyecto.calcularFila(localizacion("a", { metrosReserva: 0, jornadasAsignadas: null }), { fechaRodaje: "2026-12-15", ...gestion }, "2026-12-01");
      return L.centro_mando.eventosCalendario([fila], [], { a: L.tramite_permiso.tramiteSegunPermiso(gestion) }, "2026-12-01").filter((e) => e.tipo === "limite");
    };
    assert.ok(limites(SIN_RESOLVER).length > 0);
    for (const gestion of RESUELTOS) assert.deepEqual(limites(gestion), [], caso(gestion));
  });
});
