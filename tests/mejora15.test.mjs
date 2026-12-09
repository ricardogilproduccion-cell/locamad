// Mejora 15: Orden de Rodaje / Call Sheet Express desde las Hojas de Jornada, galería por fases de producción con comparador
// antes / después, y margen inferior del catálogo para la barra flotante. Lógica pura más comprobaciones de privacidad: la Orden
// de Rodaje y las fases de foto son internas y nunca llegan a invitados, a la vista de cliente ni al Dossier de cliente.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora15-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as f from "${ruta("lib/fases-foto")}";`,
      `export * as oj from "${ruta("lib/orden-jornada")}";`,
      `export * as or from "${ruta("lib/orden-rodaje")}";`,
      `export * as j from "${ruta("lib/jornada")}";`,
      `export * as v from "${ruta("lib/privacidad")}";`,
      `export * as s from "${ruta("lib/secuencias-localizacion")}";`,
      `export * as cq from "${ruta("lib/croquis-logistico")}";`,
      `export * as pdf from "${ruta("app/components/documentoPdf")}";`,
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

// ---------------------------------------------------------------- Fases de foto
const FOTOS = ["https://x.test/a.jpg", "https://x.test/b.jpg", "https://x.test/c.jpg", "https://x.test/d.jpg"];

describe("fases de producción de las fotografías", () => {
  test("hay las cuatro fases pedidas, con Scouting inicial por defecto", () => {
    assert.deepEqual(L.f.FASES_FOTO.map((f) => f.etiqueta), ["Scouting inicial", "Prueba de luz / encuadre", "Ambientación / Arte", "Cierre / Wrap-out"]);
    assert.equal(L.f.FASE_POR_DEFECTO, "scouting");
  });

  test("las fotos que ya existían (sin datos) se muestran como Scouting inicial", () => {
    for (const foto of FOTOS) assert.equal(L.f.faseDe(undefined, foto), "scouting");
    assert.equal(L.f.faseDe({}, FOTOS[0]), "scouting");
    assert.deepEqual(L.f.contarPorFase(FOTOS, undefined), { scouting: 4, luz: 0, arte: 0, cierre: 0 });
  });

  test("asignar una fase la guarda y volver a Scouting la borra sin dejar rastro", () => {
    const mapa = L.f.asignarFase({}, FOTOS[1], "arte");
    assert.equal(L.f.faseDe(mapa, FOTOS[1]), "arte");
    assert.equal(L.f.faseDe(mapa, FOTOS[0]), "scouting");
    assert.deepEqual(L.f.asignarFase(mapa, FOTOS[1], "scouting"), {});
    assert.deepEqual(L.f.asignarFase(mapa, FOTOS[1], "inventada"), {}, "una fase desconocida equivale a la de por defecto");
  });

  test("asignar no modifica el mapa original", () => {
    const original = { [FOTOS[0]]: "luz" };
    L.f.asignarFase(original, FOTOS[1], "cierre");
    assert.deepEqual(original, { [FOTOS[0]]: "luz" });
  });

  test("leerFases valida lo que viene de almacenamiento", () => {
    assert.deepEqual(L.f.leerFases(null), {});
    assert.deepEqual(L.f.leerFases([]), {});
    assert.deepEqual(L.f.leerFases({ a: "luz", b: "scouting", c: "inventada", d: 3, e: "cierre" }), { a: "luz", e: "cierre" });
  });

  test("podar y migrar acompañan a las fotos", () => {
    const mapa = { [FOTOS[0]]: "luz", [FOTOS[1]]: "arte", [FOTOS[2]]: "cierre" };
    assert.deepEqual(L.f.podarFases(mapa, [FOTOS[0], FOTOS[2]]), { [FOTOS[0]]: "luz", [FOTOS[2]]: "cierre" });
    const migrado = L.f.migrarFases(mapa, [FOTOS[1]], ["https://nube.test/b.jpg"]);
    assert.equal(L.f.faseDe(migrado, "https://nube.test/b.jpg"), "arte");
    assert.equal(migrado[FOTOS[1]], undefined);
    assert.equal(L.f.faseDe(migrado, FOTOS[0]), "luz");
  });

  test("las fotos incrustadas (data URL) usan una huella estable como clave", () => {
    const data = `data:image/png;base64,${"A".repeat(900)}`;
    const mapa = L.f.asignarFase({}, data, "cierre");
    assert.ok(Object.keys(mapa)[0].startsWith("d:"));
    assert.equal(L.f.faseDe(mapa, data), "cierre");
  });

  test("filtrar por fase conserva el orden y cuenta cada fase", () => {
    const mapa = { [FOTOS[1]]: "arte", [FOTOS[3]]: "arte", [FOTOS[2]]: "cierre" };
    assert.deepEqual(L.f.fotosDeFase(FOTOS, mapa, "arte"), [FOTOS[1], FOTOS[3]]);
    assert.deepEqual(L.f.fotosDeFase(FOTOS, mapa, "scouting"), [FOTOS[0]]);
    assert.deepEqual(L.f.fotosDeFase(FOTOS, mapa, "todas"), FOTOS);
    assert.deepEqual(L.f.fotosDeFase(FOTOS, mapa, "luz"), []);
    assert.deepEqual(L.f.contarPorFase(FOTOS, mapa), { scouting: 1, luz: 0, arte: 2, cierre: 1 });
  });

  test("la pareja inicial del comparador es scouting frente a la fase más avanzada", () => {
    assert.deepEqual(L.f.parejaDeComparacion(FOTOS, { [FOTOS[2]]: "cierre", [FOTOS[1]]: "arte" }), [0, 2]);
    assert.deepEqual(L.f.parejaDeComparacion(FOTOS, { [FOTOS[3]]: "luz" }), [0, 3]);
    assert.deepEqual(L.f.parejaDeComparacion(FOTOS, undefined), [0, 1], "sin fases, las dos primeras");
    assert.deepEqual(L.f.parejaDeComparacion([FOTOS[0]], undefined), [0, 0]);
  });
});

describe("las fases de foto son internas", () => {
  const fila = (extra) => ({ id: "l1", title: "Casa", category: "Vivienda", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", notes: null, checklist: [], extra });

  test("filaDeConsulta (invitados y vista de cliente) no deja pasar fasesFoto", () => {
    const gestion = L.v.filaDeConsulta(fila({ gestion: { sonido: "optimo", fasesFoto: { [FOTOS[0]]: "cierre" }, etiquetasFoto: { [FOTOS[0]]: ["exterior"] } } })).extra.gestion;
    assert.equal(gestion.sonido, "optimo");
    assert.equal("fasesFoto" in gestion, false);
    assert.deepEqual(gestion.etiquetasFoto, { [FOTOS[0]]: ["exterior"] }, "las etiquetas públicas siguen saliendo");
  });

  test("el catálogo de privacidad no incluye fasesFoto en ninguna lista blanca", () => {
    assert.doesNotMatch(fuente("lib/privacidad.ts"), /fasesFoto/);
  });

  test("ninguna superficie de cliente ni el servidor conocen las fases", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/PresentacionCliente.tsx", "app/components/Lookbook.tsx", "app/components/packProduccion.ts"]) {
      assert.doesNotMatch(fuente(f), /fases-foto|fasesFoto|GaleriaFases|ComparadorFases/, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /fases-foto|fasesFoto/, f);
  });

  test("en la ficha, la galería por fases solo se monta con ocultarInterno apagado y vive en gestion.fasesFoto", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /pestanaFichaActual === "visual" && !ocultarInterno && fotosDeFicha\.length > 0 && \(\s*<GaleriaFases/);
    assert.match(e, /const fasesDeFicha = \(id: string\): FasesFoto => \(ocultarInterno \? \{\} : leerFases/);
    assert.match(e, /onFases=\{puedeGestionar && !ocultarInterno/);
    assert.match(fuente("lib/gestion-localizacion.ts"), /fasesFoto\?: FasesFoto;/);
  });

  test("subir una foto a la nube y borrarla arrastran su fase", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /migrarFases\(leerFases\(gestion\.fasesFoto\), antes, urls\)/);
    assert.match(e, /podarFases\(leerFases\(gestionLocal\[id\]\?\.fasesFoto\), fotos\)/);
    assert.match(fuente("app/components/ModalFormularioLocalizacion.tsx"), /fasesFoto: podarFases\(fasesFoto, fotos\)/);
  });

  test("la galería ofrece filtro por fase y los dos modos de comparación", () => {
    const g = fuente("app/components/GaleriaFases.tsx");
    assert.match(g, /data-filtro-fase=/);
    assert.match(g, /Comparar dos fotos/);
    const c = fuente("app/components/ComparadorFases.tsx");
    assert.match(c, /Lado a lado/);
    assert.match(c, /Deslizador/);
    assert.match(c, /role="slider"/);
    // La galería usa las mismas cuatro fases y no inventa otras.
    assert.match(g, /FASES_FOTO\.map/);
  });
});

// ---------------------------------------------------------------- Orden de Rodaje: datos guardados
describe("datos de la Orden de Rodaje en la jornada", () => {
  test("leerOrden valida y recorta lo que viene de fuera", () => {
    const o = L.oj.leerOrden({
      productora: "  Producciones del Sur  ",
      numeroDia: 3.4,
      totalDias: -2,
      convocatoriaGeneral: "07:30",
      puntoEncuentro: "x".repeat(500),
      hospital: "Hospital Clínico San Carlos",
      hospitalTelefono: "913 303 000",
      contactos: [
        { id: "a", nombre: "Ana", rol: "Jefa de producción", telefono: "600111222" },
        { id: "a", nombre: "Repetido" },
        { nombre: "Sin id", rol: "" },
        { nombre: "", rol: "", telefono: "" },
        "basura",
      ],
      notas: 42,
    });
    assert.equal(o.productora, "Producciones del Sur");
    assert.equal(o.numeroDia, 3);
    assert.equal(o.totalDias, null);
    assert.equal(o.convocatoriaGeneral, "07:30");
    assert.equal(o.puntoEncuentro.length, L.oj.MAX_TEXTO_ORDEN);
    assert.equal(o.contactos.length, 2);
    assert.deepEqual(o.contactos.map((c) => c.nombre), ["Ana", "Sin id"]);
    assert.equal(o.notas, "");
    assert.equal(L.oj.leerOrden({ convocatoriaGeneral: "25:99" }).convocatoriaGeneral, null);
  });

  test("no se pasa de 12 contactos", () => {
    const muchos = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, nombre: `N${i}` }));
    assert.equal(L.oj.leerOrden({ contactos: muchos }).contactos.length, L.oj.MAX_CONTACTOS_ORDEN);
  });

  test("una orden vacía no se guarda y una jornada sin Call Sheet queda idéntica", () => {
    assert.equal(L.oj.leerOrdenOpcional(undefined), undefined);
    assert.equal(L.oj.leerOrdenOpcional({}), undefined);
    assert.equal(L.oj.leerOrdenOpcional({ hospital: "" }), undefined);
    assert.ok(L.oj.leerOrdenOpcional({ hospital: "La Paz" }));
    const plan = L.j.leerPlan({ jornadas: [{ id: "j1", fecha: "2027-03-03", titulo: "Día 1", paradas: [], orden: {} }] });
    assert.equal("orden" in plan.jornadas[0], false);
    const antigua = { id: "j1", titulo: "Día 1", fecha: "2027-03-03", horaInicio: "09:00", paradas: [], baseId: null, actualizada: "2027-03-01T10:00:00.000Z" };
    assert.deepEqual(L.j.leerPlan({ jornadas: [antigua] }).jornadas[0], antigua, "las jornadas anteriores se leen exactamente igual");
  });

  test("la orden viaja dentro del documento JSONB de la jornada (sin columnas nuevas) y sobrevive a la fusión", () => {
    const base = L.j.nuevaJornada("Día 1", "2027-03-03");
    const conOrden = { ...base, orden: { ...L.oj.ORDEN_VACIA, hospital: "La Paz", contactos: [{ id: "c1", nombre: "Ana", rol: "Producción", telefono: "600" }] } };
    const plan = L.j.guardarJornada(L.j.planVacio(), conOrden);
    const documento = JSON.parse(JSON.stringify(L.j.documentoDePlan(plan)));
    assert.equal(documento.version, 2);
    assert.equal(documento.jornadas[0].orden.hospital, "La Paz");
    const leido = L.j.leerPlan(documento);
    assert.equal(leido.jornadas[0].orden.hospital, "La Paz");
    assert.equal(leido.jornadas[0].orden.contactos[0].nombre, "Ana");
    const fusion = L.j.fusionarPlanes(L.j.planVacio(), leido);
    assert.equal(fusion.jornadas[0].orden.hospital, "La Paz");
    assert.equal(L.j.mismoPlan(plan, leido), true);
  });

  test("planDeConsulta (invitados) quita la Orden de Rodaje y lo demás de la jornada sigue como antes", () => {
    const base = L.j.nuevaJornada("Día 1", "2027-03-03");
    const plan = L.j.guardarJornada(L.j.planVacio(), { ...base, baseId: "l1", orden: { ...L.oj.ORDEN_VACIA, hospital: "La Paz", puntoEncuentro: "Parking", contactos: [{ id: "c", nombre: "Ana", rol: "", telefono: "600123123" }] } });
    const vista = L.v.planDeConsulta(plan);
    assert.equal(vista.jornadas[0].orden, undefined);
    assert.equal(vista.jornadas[0].baseId, null);
    assert.doesNotMatch(JSON.stringify(vista), /La Paz|Parking|600123123|Ana/);
    assert.equal(plan.jornadas[0].orden.hospital, "La Paz", "no se modifica el plan original");
  });
});

// ---------------------------------------------------------------- Orden de Rodaje: contenido
const croquisDe = () =>
  L.cq.resumenCroquisOpcional({
  puntos: [
    { id: "p1", tipo: "base", latitud: 40.4172, longitud: -3.7041, nota: "Plaza lateral" },
    { id: "p2", tipo: "camiones", subtipo: "electricos", latitud: 40.4173, longitud: -3.7042, nota: "" },
  ],
  });
const secuenciasDe = () => L.s.resumenSecuenciasOpcional([{ id: "s1", numero: "12", efecto: "noche", minutos: 60, ambientacion: "Quitar cartelería" }]);

const loc = (id, nombre, extra = {}) => ({
  id, nombre, tipoEspacio: "Vivienda", direccion: `Calle ${nombre} 1`, distrito: "Centro", municipio: "Madrid",
  latitud: 40.4168, longitud: -3.7038, esZbedepCentro: true, aparcamientoSer: null, contacto: "Marta Ruiz", telefono: "600999888", email: "", permisoEstado: "", permisoTipo: "", permisoFecha: "",
  operativa: { estado: "APROBADA", potenciaKw: 30, galiboM: 3.2, baseProd: false, motivoPermiso: "via", verificacion: "", tieneContacto: true, croquis: croquisDe(), secuencias: secuenciasDe(), logistica: { cargaDescarga: "Puerta de servicio", parkingBase: "Garaje" } },
  ...extra,
});

function montar({ orden, paradasCambios, config } = {}) {
  const catalogo = [loc("l1", "Casa Roja"), loc("l2", "Casa Azul", { latitud: 40.45, longitud: -3.69, esZbedepCentro: false, distrito: "Chamartín" })];
  let jornada = L.j.anadirParadas(L.j.nuevaJornada("Día de rodaje", "2027-06-21"), ["l1", "l2"]);
  if (paradasCambios) jornada = paradasCambios(jornada);
  if (orden) jornada = { ...jornada, orden: { ...L.oj.ORDEN_VACIA, ...orden } };
  const paradas = L.j.calcularRuta(jornada, catalogo);
  const base = catalogo[0];
  const posicion = L.or.posicionDeJornada([jornada, { id: "otra", fecha: "2027-06-20" }], jornada.id);
  return { jornada, paradas, catalogo, resultado: L.or.construirOrdenRodaje({ proyecto: "La Película", jornada, paradas, base, posicion, config }) };
}

describe("Orden de Rodaje: contenido del documento", () => {
  test("cabecera: proyecto, productora, fecha, día de rodaje y convocatoria general", () => {
    const { resultado } = montar({ orden: { productora: "Sur Films", convocatoriaGeneral: "07:00" } });
    assert.equal(resultado.proyecto, "La Película");
    assert.equal(resultado.productora, "Sur Films");
    assert.match(resultado.fechaLarga, /21 de junio de 2027/);
    assert.equal(resultado.dia.texto, "Día 2 de 2", "es la segunda jornada del proyecto por fecha");
    assert.equal(resultado.convocatoriaGeneral, "07:00");
  });

  test("el día de rodaje y el total pueden fijarse a mano", () => {
    const { resultado } = montar({ orden: { numeroDia: 5, totalDias: 20 } });
    assert.equal(resultado.dia.texto, "Día 5 de 20");
    assert.equal(montar({ orden: { numeroDia: 9 } }).resultado.dia.total, 9, "el total nunca es menor que el día");
  });

  test("sin convocatoria general usa la más temprana de los sets, y si no hay ninguna lo dice", () => {
    const conConvocatorias = montar({ paradasCambios: (j) => L.j.cambiarParada(L.j.cambiarParada(j, "l1", { convocatoria: "08:15" }), "l2", { convocatoria: "07:45" }) });
    assert.equal(conConvocatorias.resultado.convocatoriaGeneral, "07:45");
    assert.equal(montar().resultado.convocatoriaGeneral, null);
    assert.match(L.or.textoOrdenRodaje(montar().resultado), /Convocatoria general: por confirmar/);
  });

  test("la productora sale de la configuración de documentos si no se escribe", () => {
    assert.equal(montar({ config: { productora: "Productora Config" } }).resultado.productora, "Productora Config");
    assert.equal(montar({ config: { productora: "Config" }, orden: { productora: "Propia" } }).resultado.productora, "Propia");
  });

  test("los sets salen en orden cronológico con dirección, GPS, enlace a mapa y horario", () => {
    // La segunda parada con llegada fijada a las 07:00 pasa a ser el primer set del día.
    const { resultado } = montar({ paradasCambios: (j) => L.j.cambiarParada(j, "l2", { llegada: "07:00" }) });
    assert.deepEqual(resultado.sets.map((s) => s.nombre), ["Casa Azul", "Casa Roja"]);
    assert.deepEqual(resultado.sets.map((s) => s.numero), [1, 2]);
    const roja = resultado.sets[1];
    assert.match(roja.direccion, /Calle Casa Roja 1 · Centro/);
    assert.equal(roja.gps, "40.416800, -3.703800");
    assert.equal(roja.enlaceMapa, "https://www.google.com/maps/search/?api=1&query=40.416800,-3.703800");
    assert.match(roja.llegada, /^\d\d:\d\d$/);
    assert.ok(roja.llegada > resultado.sets[0].llegada);
  });

  test("cada set lleva las secuencias (Mejora 13) y el resumen del croquis logístico (Mejora 12)", () => {
    const { resultado } = montar();
    const set = resultado.sets[0];
    assert.match(set.secuencias.frase, /1 secuencia/);
    assert.ok(set.secuencias.lineas.some((l) => /Quitar cartelería/.test(l)));
    assert.match(set.croquis.frase, /\w/);
    assert.ok(set.croquis.lineas.length > 0);
    const texto = L.or.textoOrdenRodaje(resultado);
    assert.match(texto, /Secuencias: 1 secuencia/);
    assert.match(texto, /Croquis logístico:/);
  });

  test("lleva la logística de cada set: carga y descarga, base y datos técnicos", () => {
    const { resultado } = montar({ paradasCambios: (j) => L.j.cambiarParada(j, "l1", { acceso: "Entrar por la calle lateral" }) });
    const set = resultado.sets[0];
    assert.ok(set.logistica.includes("Carga y descarga: Puerta de servicio"));
    assert.ok(set.logistica.includes("Base / basecamp: Garaje"));
    assert.ok(set.logistica.includes("Acceso y estacionamiento: Entrar por la calle lateral"));
    assert.equal(set.tecnica, "Potencia 30 kW · Gálibo 3.2 m");
  });

  test("ventana solar del día: amanecer, ocaso y horas doradas del 21 de junio en Madrid", () => {
    const { resultado } = montar();
    assert.ok(resultado.luz);
    assert.match(resultado.luz.amanecer, /^0[67]:\d\d$/);
    assert.match(resultado.luz.ocaso, /^2[12]:\d\d$/);
    assert.match(resultado.luz.doradaTarde, /^\d\d:\d\d–\d\d:\d\d$/);
    assert.equal(resultado.luz.referencia, "Casa Roja");
    assert.match(L.or.textoOrdenRodaje(resultado), /LUZ DEL DÍA \(Casa Roja\)/);
  });

  test("sin coordenadas no hay ventana solar ni enlaces inventados", () => {
    const sin = { ...loc("l1", "Casa Roja"), latitud: Number.NaN, longitud: Number.NaN };
    const jornada = L.j.anadirParadas(L.j.nuevaJornada("Día", "2027-06-21"), ["l1"]);
    const paradas = L.j.calcularRuta(jornada, [sin]);
    const r = L.or.construirOrdenRodaje({ proyecto: "P", jornada, paradas, base: null, posicion: { numero: 1, total: 1 } });
    assert.equal(r.luz, null);
    assert.equal(r.sets[0].gps, null);
    assert.equal(r.sets[0].enlaceMapa, null);
    assert.equal(r.seguridad.hospital.enlaceMapa, null);
  });

  test("seguridad: punto de encuentro, base, ZBEDEP, contactos clave y hospital editable", () => {
    const { resultado } = montar({
      orden: { puntoEncuentro: "Parking de la calle Mayor", hospital: "Hospital Clínico", hospitalDireccion: "Calle Profesor Martín Lagos", hospitalTelefono: "913 303 000", contactos: [{ id: "c1", nombre: "Ana", rol: "1.ª AD", telefono: "611" }] },
      config: { responsable: "Luis", telefono: "699" },
    });
    const s = resultado.seguridad;
    assert.equal(s.puntoEncuentro, "Parking de la calle Mayor");
    assert.equal(s.base.nombre, "Casa Roja");
    assert.ok(s.base.enlaceMapa);
    assert.ok(s.restricciones.some((r) => /Casa Roja: ZBEDEP/.test(r)), "avisa de la ZBEDEP");
    assert.ok(s.restricciones.some((r) => /gálibo de 3.2 m/.test(r)), "avisa del gálibo insuficiente");
    assert.deepEqual(s.contactos.map((c) => c.nombre), ["Luis", "Ana"], "el responsable de localizaciones de la configuración va primero");
    assert.equal(s.hospital.nombre, "Hospital Clínico");
    assert.match(s.hospital.enlaceMapa, /query=Hospital%20Cl%C3%ADnico%2C%20Calle%20Profesor/);
  });

  test("sin hospital escrito, ofrece una búsqueda de urgencias cerca del primer set y 112", () => {
    const { resultado } = montar();
    assert.equal(resultado.seguridad.hospital.nombre, "");
    assert.match(resultado.seguridad.hospital.enlaceMapa, /^https:\/\/www\.google\.com\/maps\/search\/hospital\+urgencias\/@40\.416800,-3\.703800,14z$/);
    const texto = L.or.textoOrdenRodaje(resultado);
    assert.match(texto, /Urgencias de referencia: por confirmar/);
    assert.match(texto, /Emergencias: 112/);
  });

  test("el contacto del espacio sale en cada set y no se duplican avisos", () => {
    const { resultado } = montar();
    assert.equal(resultado.sets[0].contacto, "Marta Ruiz · 600999888");
    const avisos = resultado.sets.flatMap((s) => s.avisos);
    assert.equal(new Set(resultado.sets[0].avisos).size, resultado.sets[0].avisos.length);
    assert.ok(avisos.length > 0);
  });

  test("posicionDeJornada ordena por fecha", () => {
    const js = [{ id: "c", fecha: "2027-03-05" }, { id: "a", fecha: "2027-03-01" }, { id: "b", fecha: "2027-03-03" }];
    assert.deepEqual(L.or.posicionDeJornada(js, "b"), { numero: 2, total: 3 });
    assert.deepEqual(L.or.posicionDeJornada(js, "no-existe"), { numero: 1, total: 3 });
    assert.deepEqual(L.or.posicionDeJornada([], "x"), { numero: 1, total: 1 });
  });

  test("el documento para PDF lleva todas las secciones y no lleva firma", () => {
    const { resultado } = montar({ orden: { notas: "Comida a las 14:00" } });
    const doc = L.or.documentoOrdenRodaje(resultado);
    const titulos = doc.secciones.map((s) => s.titulo);
    assert.ok(titulos.includes("Datos de la jornada"));
    assert.ok(titulos.includes("Ventana solar del día"));
    assert.ok(titulos.includes("Seguridad y logística crítica"));
    assert.ok(titulos.includes("Notas"));
    assert.equal(titulos.filter((t) => /^Set \d/.test(t)).length, 2);
    assert.equal(doc.sinFirma, true);
    assert.match(doc.destinatario, /Documento interno/);
  });

  test("genera un PDF real y válido de la orden de rodaje", async () => {
    const { resultado } = montar({ orden: { hospital: "La Paz", contactos: [{ id: "c1", nombre: "Ana", rol: "Producción", telefono: "611" }] } });
    const blob = await L.pdf.generarDocumentoPdf(L.or.documentoOrdenRodaje(resultado), "LocaMAD · prueba");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
    assert.ok(bytes.length > 3000, `tamaño ${bytes.length}`);
  });
});

// ---------------------------------------------------------------- Privacidad y cableado de la Orden de Rodaje
describe("la Orden de Rodaje es solo para el equipo interno", () => {
  const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
  const importadores = (patron, excluidos) => todos.filter((f) => !excluidos.includes(f) && patron.test(fuente(f)));

  test("solo la importa la hoja de jornada, y sus módulos de lógica solo ella y las pantallas internas", () => {
    assert.deepEqual(importadores(/OrdenRodaje/, ["app/components/OrdenRodaje.tsx", "lib/orden-rodaje.ts"]), ["app/components/PlanJornada.tsx"]);
    assert.deepEqual(importadores(/from "[^"]*[/]orden-rodaje"/,["lib/orden-rodaje.ts"]), ["app/components/OrdenRodaje.tsx"]);
    assert.deepEqual(importadores(/from "[^"]*[/]orden-jornada"/,["lib/orden-jornada.ts"]), ["app/components/OrdenRodaje.tsx", "lib/jornada.ts", "lib/orden-rodaje.ts"]);
  });

  test("el botón solo se monta con ocultarInterno apagado (vista de cliente, invitados y sin permisos quedan fuera)", () => {
    const p = fuente("app/components/PlanJornada.tsx");
    assert.match(p, /\{!ocultarInterno && \(\s*<span className="locamad-no-print inline-flex" data-orden-rodaje-acceso=""\>\s*<OrdenRodajeJornada/);
    assert.match(p, /editable=\{editable\}/);
    // No existe en la hoja impresa de la ruta ni en ninguna otra versión visible para el cliente.
    const impresa = p.slice(p.indexOf("function HojaImpresa"), p.indexOf("function FormularioJornada"));
    assert.doesNotMatch(impresa, /OrdenRodaje/);
    // El Explorador solo tiene `ocultarInterno = vistaCliente || !puedeGestionarReal`.
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /const ocultarInterno = vistaCliente \|\| !puedeGestionarReal;/);
  });

  test("las superficies de cliente, el Dossier y el servidor no mencionan la Orden de Rodaje", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "lib/presentacion-servidor.ts", "app/components/dossierPdf.tsx", "app/components/DossierEditorial.tsx", "app/components/DossierLujo.tsx", "app/components/DossierPresentacion.tsx", "app/components/PresentacionCliente.tsx", "app/components/packProduccion.ts"]) {
      assert.doesNotMatch(fuente(f), /orden-rodaje|orden-jornada|OrdenRodaje|call sheet/i, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /orden-rodaje|OrdenRodaje/, f);
  });

  test("la copia imprimible solo existe con el diálogo abierto, para no salir al imprimir la hoja de ruta", () => {
    const o = fuente("app/components/OrdenRodaje.tsx");
    const apertura = o.indexOf("{abierto && resultado && (");
    assert.ok(apertura > 0);
    assert.ok(o.indexOf("locamad-doc-print-orden") > apertura, "el portal de impresión está dentro del bloque abierto");
    assert.match(o, /print:hidden/);
  });

  test("solo se edita con permiso de edición y el servidor filtra a quien solo consulta", () => {
    assert.match(fuente("app/components/OrdenRodaje.tsx"), /disabled=\{!editable\}/);
    assert.match(fuente("lib/privacidad.ts"), /delete copia\.orden/);
    const ruta = fuente("app/api/supabase/jornadas/route.ts");
    assert.match(ruta, /planDeConsulta\(plan\)/);
  });

  test("los datos nuevos viven en el JSONB existente: el esquema de Supabase y sus políticas no cambian", () => {
    for (const f of ["lib/orden-jornada.ts", "lib/orden-rodaje.ts", "lib/fases-foto.ts", "app/components/OrdenRodaje.tsx", "app/components/GaleriaFases.tsx", "app/components/ComparadorFases.tsx"]) {
      assert.doesNotMatch(fuente(f), /from "[^"]*supabase|fetch\(|sessionStorage\./i, f);
    }
    for (const f of ["supabase/sync_schema.sql", "supabase/schema.sql"]) {
      assert.doesNotMatch(fuente(f), /orden_rodaje|call_sheet|fases_foto|fasesFoto|ordenRodaje/i, f);
    }
    // sync_schema.sql sigue siendo idempotente: sin drop table ni delete.
    const sentencias = fuente("supabase/sync_schema.sql").split("\n").filter((linea) => !linea.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(sentencias, /drop\s+table|truncate|delete\s+from/i);
  });

  test("traducciones al inglés de las fases", () => {
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Fase de producción", "Scouting inicial", "Prueba de luz / encuadre", "Ambientación / Arte", "Cierre / Wrap-out"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });
});

// ---------------------------------------------------------------- Margen inferior
describe("margen inferior del catálogo para la barra flotante", () => {
  test("la clase deja al menos 7,5 rem en móvil y 10 rem en escritorio, por encima de las dos barras apiladas", () => {
    const css = fuente("app/globals.css");
    assert.match(css, /\.margen-barra-flotante\s*\{\s*padding-bottom: calc\(7\.5rem \+ env\(safe-area-inset-bottom, 0px\)\);/);
    assert.match(css, /@media \(min-width: 768px\)\s*\{\s*\.margen-barra-flotante\s*\{\s*padding-bottom: 10rem;/);
    // La barra de selección queda a 4,75 rem del borde y mide 3 rem: su techo está a 7,75 rem, por debajo de los 10 rem de margen.
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.match(e, /md:bottom-\[4\.75rem\]/);
  });

  test("lo aplican el listado, la galería, el tablero, el comparador y la hoja de jornada", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    const aplicaciones = e.match(/margen-barra-flotante/g) ?? [];
    assert.equal(aplicaciones.length, 3, "listado/galería, tablero y comparador");
    assert.match(e, /aria-label=\{t\("Resultados de localizaciones"\)\} className="margen-barra-flotante/);
    assert.doesNotMatch(e, /md:pb-24/);
    assert.equal((fuente("app/components/ComparadorCaraACara.tsx").match(/margen-barra-flotante/g) ?? []).length, 2);
    assert.match(fuente("app/components/PlanJornada.tsx"), /className="margen-barra-flotante mx-auto/);
  });

  test("no se imprime con el margen", () => {
    assert.match(fuente("app/globals.css"), /@media print\s*\{\s*\.margen-barra-flotante\s*\{\s*padding-bottom: 0;/);
  });
});
