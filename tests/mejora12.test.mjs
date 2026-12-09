// Mejora 12: Memoria Técnica / Solicitud con tipo de actuación, borrador de Location Release y simulador solar con hitos y rumbos.
// Lógica pura más comprobaciones sobre el código fuente de privacidad (solo equipo interno, nunca en vista=cliente).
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
  temporal = mkdtempSync(join(cache, "locamad-mejora12-"));
  const entrada = join(temporal, "entrada.tsx");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as es from "${ruta("lib/estudio-solar")}";`,
      `export * as d from "${ruta("lib/documentos-rodaje")}";`,
      `export * as r from "${ruta("lib/location-release")}";`,
      `export * as n from "${ruta("lib/madridNormativa")}";`,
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

const MADRID = { lat: 40.4168, lng: -3.7038 };
const HORA = /^\d{2}:\d{2}$/;

// ---------------------------------------------------------------- Solar
describe("simulador solar: hitos del día y rumbos", () => {
  test("solsticio de verano en Madrid: sale por el ENE, se pone por el ONO y el cenit ronda los 73°", () => {
    const r = L.es.resumenSolar(MADRID.lat, MADRID.lng, "2026-06-21");
    assert.ok(r);
    for (const hora of [r.amanecer.hora, r.cenit.hora, r.atardecer.hora]) assert.match(hora, HORA);
    assert.ok(r.amanecer.azimut > 50 && r.amanecer.azimut < 70, `amanecer ${r.amanecer.azimut}`);
    assert.ok(r.atardecer.azimut > 290 && r.atardecer.azimut < 310, `atardecer ${r.atardecer.azimut}`);
    assert.ok(r.cenit.elevacion > 72 && r.cenit.elevacion < 74, `cenit ${r.cenit.elevacion}`);
    assert.ok(r.amanecer.hora < r.cenit.hora && r.cenit.hora < r.atardecer.hora, "orden amanecer < cenit < atardecer");
  });

  test("solsticio de invierno: sale por el ESE, se pone por el OSO y el cenit baja a ~26°", () => {
    const r = L.es.resumenSolar(MADRID.lat, MADRID.lng, "2026-12-21");
    assert.ok(r.amanecer.azimut > 110 && r.amanecer.azimut < 125, `amanecer ${r.amanecer.azimut}`);
    assert.ok(r.atardecer.azimut > 235 && r.atardecer.azimut < 250, `atardecer ${r.atardecer.azimut}`);
    assert.ok(r.cenit.elevacion > 25 && r.cenit.elevacion < 27.5, `cenit ${r.cenit.elevacion}`);
  });

  test("las dos horas doradas son tramos HH:MM coherentes y la matinal va antes del cenit y la vespertina después", () => {
    const r = L.es.resumenSolar(MADRID.lat, MADRID.lng, "2026-04-10");
    for (const tramo of [r.doradaManana, r.doradaTarde]) {
      assert.match(tramo.inicio, HORA);
      assert.match(tramo.fin, HORA);
      assert.ok(tramo.inicio < tramo.fin, `${tramo.inicio} < ${tramo.fin}`);
    }
    assert.ok(r.doradaManana.fin < r.cenit.hora);
    assert.ok(r.doradaTarde.inicio > r.cenit.hora);
  });

  test("coordenadas inválidas devuelven null y un polo en verano no revienta", () => {
    assert.equal(L.es.resumenSolar(Number.NaN, 0, "2026-06-21"), null);
    assert.doesNotThrow(() => L.es.resumenSolar(80, 10, "2026-06-21"));
    assert.doesNotThrow(() => L.es.resumenSolar(80, 10, "2026-12-21"));
  });

  test("rumbo16 nombra los 16 vientos y normaliza ángulos fuera de rango", () => {
    const casos = [[0, "N"], [90, "E"], [180, "S"], [270, "O"], [72, "ENE"], [288, "ONO"], [118, "ESE"], [359, "N"], [-90, "O"], [450, "E"]];
    for (const [azimut, esperado] of casos) assert.equal(L.es.rumbo16(azimut), esperado, String(azimut));
  });

  test("la frase de rumbos dice por dónde sale, dónde está a la hora de rodaje y por dónde se pone", () => {
    const r = L.es.resumenSolar(MADRID.lat, MADRID.lng, "2026-06-21");
    const frase = L.es.fraseRumbos(r, { texto: "17:00", azimut: 225 });
    assert.match(frase, /sale por el ENE/);
    assert.match(frase, /a las 17:00 está al SO \(225°\)/);
    assert.match(frase, /se pone por el ONO/);
    assert.doesNotMatch(L.es.fraseRumbos(r), /a las/);
  });
});

// ---------------------------------------------------------------- Memoria / Solicitud
const LOC = {
  nombre: "Palacio de Cristal",
  direccion: "Calle Mayor 12",
  distrito: "Centro",
  municipio: "Madrid",
  latitud: 40.4168,
  longitud: -3.7038,
  potenciaKw: 40,
  galiboM: 3.8,
  baseEnSet: false,
  metrosReserva: 24,
  reservaEstacionamiento: true,
  vehiculos: ["2 × Furgonetas técnicas"],
  notasScouting: "Plano general de la plaza.",
  proyectoActivo: "La Ciudad Dormida",
  productoraProyecto: "Luna Films",
  fechaRodaje: "2026-03-03",
  horario: "08:00 – 20:00",
  jornadas: 1,
  vehiculosTecnicos: "Camión de iluminación y grupo",
  parkingBase: "Parking de Plaza Mayor",
};
const CONFIG = { nombre: "Luna Films SL", cif: "B12345678", titulo: "La Ciudad Dormida", jefatura: "Ana Ruiz", telefono24h: "600 111 222", email: "loc@luna.test" };
const EXTRAS = { fechaInicio: "2026-03-03", fechaFin: "2026-03-04", horario: "08:00 – 20:00", secuencia: "Persecución a pie.", seguridad: "", metrosOcupacion: "24", duracionCorte: "máx. 3 minutos por corte", polizaRC: "Mapfre · 99-123 · 600.000 €" };
const memoria = (extras, loc = LOC) => L.d.construirMemoria(CONFIG, loc, { ...EXTRAS, ...extras }, L.n.evaluarNormativaMadrid(loc.latitud, loc.longitud, loc.distrito, loc.direccion));
const textoDe = (doc) => JSON.stringify(doc);

describe("memoria técnica y solicitud con tipo de actuación", () => {
  test("sin tipo se mantiene la memoria clásica de cinco apartados dirigida al Ayuntamiento de Madrid", () => {
    const m = memoria({});
    assert.equal(m.titulo, "Memoria técnica de rodaje en vía pública");
    assert.equal(m.destinatario, "Ayuntamiento de Madrid · Negociado de Autorizaciones");
    assert.equal(m.secciones.length, 5);
    assert.match(m.secciones[0].titulo, /^1\. Datos de la productora/);
  });

  test("hay exactamente tres tipos de actuación y cada uno adapta el objeto de la solicitud", () => {
    assert.deepEqual(L.d.TIPOS_ACTUACION.map((t) => t.id), ["camara", "ocupacion", "corte"]);
    const objeto = (tipo) => memoria({ tipo, seguridad: "" }).secciones.find((s) => /Objeto de la solicitud/.test(s.titulo)).parrafos[0];
    assert.match(objeto("camara"), /cámara en mano y\/o trípode, sin corte de tráfico/);
    assert.doesNotMatch(objeto("camara"), /reserva de estacionamiento de/);
    assert.match(objeto("ocupacion"), /ocupación temporal de la vía pública y la reserva de estacionamiento de 24 metros lineales/);
    assert.match(objeto("corte"), /corte puntual e intermitente/);
    assert.match(objeto("corte"), /máx\. 3 minutos por corte/);
    assert.match(objeto("corte"), /Policía Local/);
    assert.equal(new Set(["camara", "ocupacion", "corte"].map(objeto)).size, 3);
  });

  test("los datos de ficha se autorrellenan: productora, dirección, GPS, fechas, horario, vehículos, base y metros", () => {
    const m = memoria({ tipo: "ocupacion" });
    const todo = textoDe(m);
    for (const dato of ["Luna Films SL", "B12345678", "Calle Mayor 12", "40.416800, -3.703800", "3 de marzo", "4 de marzo", "08:00 – 20:00", "2 × Furgonetas técnicas", "Camión de iluminación y grupo", "Parking de Plaza Mayor", "24 metros lineales"]) {
      assert.ok(todo.includes(dato) || todo.toLowerCase().includes(dato.toLowerCase()), dato);
    }
  });

  test("cada tipo lleva la cláusula de Seguro de Responsabilidad Civil, con la póliza si se indica y con marcador si no", () => {
    for (const tipo of ["camara", "ocupacion", "corte"]) {
      const m = memoria({ tipo });
      const seccion = m.secciones.find((s) => /Seguro de responsabilidad civil/.test(s.titulo));
      assert.ok(seccion, tipo);
      assert.match(seccion.parrafos[0], /Seguro de Responsabilidad Civil/);
      assert.match(seccion.parrafos[0], /Mapfre · 99-123/);
    }
    assert.match(L.d.clausulaSeguroRC(""), /\(compañía aseguradora, número de póliza y capital asegurado\)/);
  });

  test("los apartados se numeran de forma consecutiva y la referencia a la reserva apunta al apartado técnico", () => {
    const m = memoria({ tipo: "ocupacion" }, { ...LOC, latitud: 40.4168, longitud: -3.7038 });
    m.secciones.forEach((s, i) => assert.match(s.titulo, new RegExp(`^${i + 1}\\. `)));
    assert.equal(m.secciones.length, 7);
    const tecnica = m.secciones.findIndex((s) => /Clasificación normativa/.test(s.titulo)) + 1;
    for (const aviso of m.secciones.flatMap((s) => s.avisos ?? [])) if (/apartado/.test(aviso)) assert.match(aviso, new RegExp(`apartado ${tecnica}\\b`));
  });

  test("en cámara en mano no hay ocupación; en corte se añade la duración de los cortes", () => {
    const filas = (tipo) => memoria({ tipo }).secciones.flatMap((s) => s.filas ?? []);
    assert.match(filas("camara").find(([k]) => k === "Metros de ocupación estimados")[1], /No procede/);
    assert.match(filas("ocupacion").find(([k]) => k === "Metros de ocupación estimados")[1], /24 metros lineales/);
    assert.ok(filas("corte").some(([k]) => k === "Duración y frecuencia de los cortes"));
    assert.ok(!filas("ocupacion").some(([k]) => k === "Duración y frecuencia de los cortes"));
  });

  test("el destinatario y el lugar de la firma siguen al municipio o al organismo de la ficha", () => {
    assert.equal(memoria({ tipo: "camara" }).destinatario, "Ayuntamiento de Madrid · Negociado de Autorizaciones");
    const alcala = memoria({ tipo: "camara" }, { ...LOC, municipio: "Alcalá de Henares" });
    assert.equal(alcala.destinatario, "Ayuntamiento de Alcalá de Henares");
    assert.equal(alcala.lugar, "En Alcalá de Henares, a la fecha de la solicitud.");
    assert.equal(memoria({ tipo: "camara" }, { ...LOC, organismo: "Patrimonio Nacional" }).destinatario, "Patrimonio Nacional");
  });

  test("las medidas de seguridad por defecto cambian con el tipo y solo se sustituyen si no se han tocado", () => {
    assert.equal(new Set(Object.values(L.d.SEGURIDAD_POR_TIPO)).size, 3);
    assert.equal(L.d.SEGURIDAD_POR_TIPO.ocupacion, L.d.SEGURIDAD_POR_DEFECTO);
    for (const texto of Object.values(L.d.SEGURIDAD_POR_TIPO)) assert.ok(L.d.esSeguridadPorDefecto(texto));
    assert.ok(!L.d.esSeguridadPorDefecto("Texto escrito a mano"));
    assert.match(memoria({ tipo: "corte", seguridad: "" }).secciones.at(-2).parrafos[0], /Policía Local/);
    assert.equal(memoria({ tipo: "corte", seguridad: "Mis medidas" }).secciones.at(-2).parrafos[0], "Mis medidas");
  });

  test("la vista previa es editable: las ediciones se aplican sin mutar el original, ignoran claves viejas y se pueden restaurar", () => {
    const m = memoria({ tipo: "camara" });
    const copia = JSON.stringify(m);
    const editado = L.d.aplicarEdiciones(m, {
      titulo: "TÍTULO A MANO",
      [L.d.claveParrafo(1, 0)]: "Objeto corregido a mano",
      [L.d.claveFila(0, 0)]: "Productora corregida",
      "s99.p0": "no existe",
    });
    assert.equal(editado.titulo, "TÍTULO A MANO");
    assert.equal(editado.secciones[1].parrafos[0], "Objeto corregido a mano");
    assert.equal(editado.secciones[0].filas[0][1], "Productora corregida");
    assert.equal(editado.secciones[0].filas[1][1], m.secciones[0].filas[1][1]);
    assert.equal(JSON.stringify(m), copia, "no muta el documento automático");
    assert.equal(L.d.aplicarEdiciones(m, {}), m, "sin ediciones devuelve el mismo documento");
    assert.match(L.d.textoMemoria(editado), /Objeto corregido a mano/);
  });

  test("el texto copiado incluye lugar y firma, y el HTML con formato escapa lo que se escriba", () => {
    const m = memoria({ tipo: "ocupacion" });
    const texto = L.d.textoMemoria(m);
    assert.match(texto, /En Madrid, a la fecha de la solicitud\./);
    assert.match(texto, /Fdo\.: Ana Ruiz/);
    const html = L.d.htmlDocumento(L.d.aplicarEdiciones(m, { titulo: "<script>alert(1)</script> & más" }));
    assert.ok(!html.includes("<script>"));
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; más/);
    assert.match(html, /<h3>1\. Datos de la productora/);
  });
});

// ---------------------------------------------------------------- Location Release
const RELEASE = {
  localizacion: "Casa del Jardín",
  direccion: "Calle del Olivo 5",
  municipio: "Pozuelo de Alarcón",
  latitud: 40.43,
  longitud: -3.8,
  proyecto: "La Ciudad Dormida",
  productoraProyecto: "Luna Films",
  propietario: "María López",
  propietarioRol: "Propietaria",
  propietarioTelefono: "611 222 333",
  propietarioEmail: "maria@casa.test",
  tarifa: "1800",
  tarifaUnidad: "jornada",
  tarifaMontaje: "600",
  fianza: "2500",
  condicionesAcceso: "No se accede a la planta alta. Se descalza en el salón.",
  fechaRodaje: "2026-03-02",
  jornadas: 3,
  jornadasMontaje: 1,
  horario: "09:00 – 19:00",
};

describe("borrador de Location Release", () => {
  const extras = () => L.r.extrasReleaseIniciales(RELEASE);
  const contrato = (cambios = {}, datos = RELEASE) => L.r.construirRelease(CONFIG, datos, { ...L.r.extrasReleaseIniciales(datos), ...cambios });

  test("los valores iniciales salen de la ficha: propietario, contacto, fechas por jornadas, tarifa, fianza y condiciones", () => {
    const e = extras();
    assert.equal(e.propietarioNombre, "María López");
    assert.equal(e.propietarioContacto, "611 222 333 · maria@casa.test");
    assert.equal(e.fechaInicio, "2026-03-02");
    assert.equal(e.fechaFin, "2026-03-04");
    assert.equal(e.horario, "09:00 – 19:00");
    assert.equal(e.tarifa, "1800");
    assert.equal(e.fianza, "2500");
    assert.match(e.condiciones, /planta alta/);
  });

  test("lleva productora, propiedad, dirección, fechas, horario, tarifa, fianza y las cláusulas pedidas", () => {
    const c = contrato();
    const todo = textoDe(c);
    for (const dato of ["Luna Films SL", "B12345678", "María López", "Calle del Olivo 5", "2 de marzo", "4 de marzo", "09:00 – 19:00", "La Ciudad Dormida"]) {
      assert.ok(todo.toLowerCase().includes(dato.toLowerCase()), dato);
    }
    const cuerpo = c.secciones.at(-1).parrafos.join("\n");
    assert.match(cuerpo, /PRIMERA\. Objeto/);
    assert.match(cuerpo, /Contraprestación\. La Productora abonará a la Propiedad 1\.?800 € por jornada de rodaje/);
    assert.match(cuerpo, /Fianza\. La Productora depositará 2\.?500 €/);
    assert.match(cuerpo, /Cuidado del inmueble/);
    assert.match(cuerpo, /Responsabilidad y seguro/);
    assert.match(cuerpo, /Seguro de Responsabilidad Civil/);
    assert.match(cuerpo, /Cesión de derechos de imagen de la localización/);
    assert.match(cuerpo, /Condiciones particulares de acceso y uso\. No se accede a la planta alta/);
    assert.match(cuerpo, /legislación española/);
    assert.match(cuerpo, /tribunales de Pozuelo de Alarcón/);
  });

  test("sin fianza lo dice; sin datos deja marcadores a rellenar y no inventa importes", () => {
    const sin = contrato({ fianza: "", tarifa: "", propietarioNombre: "", condiciones: "" });
    const cuerpo = sin.secciones.at(-1).parrafos.join("\n");
    assert.match(cuerpo, /No se pacta fianza/);
    assert.match(cuerpo, /\(importe por acordar\)/);
    assert.ok(!/Condiciones particulares/.test(cuerpo));
    assert.match(textoDe(sin), /\(nombre del propietario o razón social\)/);
  });

  test("es un documento de dos firmas con aviso de revisión jurídica y editable como cualquier otro", () => {
    const c = contrato();
    assert.deepEqual(c.firmas, ["Por la Productora", "Por la Propiedad"]);
    assert.match(c.pie, /asesoría jurídica/);
    assert.match(L.d.textoMemoria(c), /Por la Propiedad: _+/);
    const editado = L.d.aplicarEdiciones(c, { [L.d.claveParrafo(3, 0)]: "Primera cláusula reescrita" });
    assert.equal(editado.secciones[3].parrafos[0], "Primera cláusula reescrita");
  });

  test("importeTexto formatea cifras y respeta textos libres", () => {
    assert.match(L.r.importeTexto("10000"), /^10\.000 €$/);
    assert.match(L.r.importeTexto("1.200,50"), /^1.?200,5 €$/);
    assert.equal(L.r.importeTexto("a convenir"), "a convenir");
    assert.equal(L.r.importeTexto("   "), "(importe por acordar)");
  });
});

// ---------------------------------------------------------------- PDF
describe("PDF de documentos de rodaje", () => {
  test("el texto para PDF quita símbolos fuera de WinAnsi pero conserva tildes, comillas y €", () => {
    assert.equal(L.pdf.textoParaPdf("⚠ Zona ZBEDEP → aviso"), "Zona ZBEDEP  aviso");
    assert.equal(L.pdf.textoParaPdf("«Ñandú» · 1.200 € – ok"), "«Ñandú» · 1.200 € – ok");
  });

  test("genera un PDF real y válido de la memoria y del contrato", async () => {
    const m = memoria({ tipo: "corte" });
    const c = L.r.construirRelease(CONFIG, RELEASE, L.r.extrasReleaseIniciales(RELEASE));
    for (const doc of [m, c]) {
      const blob = await L.pdf.generarDocumentoPdf(doc, "LocaMAD · prueba");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
      assert.ok(bytes.length > 3000, `tamaño ${bytes.length}`);
    }
  });
});

// ---------------------------------------------------------------- Privacidad y cableado
describe("los generadores son solo para el equipo interno", () => {
  const todos = [...ficherosDe("app"), ...ficherosDe("lib")];
  const importadores = (patron, excluidos) => todos.filter((f) => !excluidos.includes(f) && patron.test(fuente(f)));

  test("el borrador de contrato, el PDF y el generador solo los importan las pantallas internas", () => {
    assert.deepEqual(importadores(/location-release/, ["lib/location-release.ts"]).sort(), ["app/components/ExploradorLocalizaciones.tsx", "app/components/GeneradorDocumentosRodaje.tsx"]);
    // La Orden de Rodaje (interna, solo en la hoja de jornada) reutiliza el mismo generador de PDF.
    assert.deepEqual(importadores(/documentoPdf/, ["app/components/documentoPdf.tsx"]), ["app/components/GeneradorDocumentosRodaje.tsx", "app/components/OrdenRodaje.tsx"]);
    assert.deepEqual(importadores(/GeneradorDocumentosRodaje/, ["app/components/GeneradorDocumentosRodaje.tsx"]), ["app/components/ExploradorLocalizaciones.tsx"]);
  });

  test("ninguna superficie de cliente conoce memorias, contratos ni PDF de documentos", () => {
    for (const f of ["app/components/FichaPresentacion.tsx", "lib/presentacion-cliente.ts", "app/components/packProduccion.ts", "app/components/dossierPdf.tsx"]) {
      assert.doesNotMatch(fuente(f), /location-release|documentos-rodaje|GeneradorDocumentosRodaje|documentoPdf/, f);
    }
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.doesNotMatch(fuente(f), /location-release|documentoPdf|GeneradorDocumentosRodaje/, f);
  });

  test("el Explorador monta el generador y pasa los dos botones solo para quien gestiona (nunca con ocultarInterno)", () => {
    const e = fuente("app/components/ExploradorLocalizaciones.tsx");
    const bloqueGenerador = e.slice(e.indexOf("{generadorDocs &&"));
    assert.match(bloqueGenerador.slice(0, 120), /!ocultarInterno/);
    for (const prop of ["onGenerarMemoria=", "onGenerarContrato="]) {
      const i = e.indexOf(prop);
      assert.ok(i > 0, prop);
      const previo = e.slice(Math.max(0, i - 4500), i);
      assert.ok(previo.lastIndexOf("{!ocultarInterno && (") > previo.lastIndexOf("ocultarInterno ?") || !previo.includes("ocultarInterno ?"), prop);
      assert.ok(previo.includes("{!ocultarInterno && ("), `${prop} dentro de un bloque !ocultarInterno`);
    }
  });

  test("los botones de PermisoRodaje y CostesLocalizacion existen, solo aparecen si se les pasa la acción y están traducidos", () => {
    const permiso = fuente("app/components/PermisoRodaje.tsx");
    const costes = fuente("app/components/CostesLocalizacion.tsx");
    assert.match(permiso, /\{onGenerarMemoria && \(/);
    assert.match(permiso, /Generar Memoria Técnica \/ Solicitud/);
    assert.match(costes, /\{onGenerarContrato && \(/);
    assert.match(costes, /Generar Contrato \/ Location Release/);
    const i18n = fuente("lib/i18n.ts");
    for (const clave of ["Generar Memoria Técnica / Solicitud", "Generar Contrato / Location Release", "Cenit solar", "Hora dorada matinal", "Hora dorada vespertina"]) {
      assert.ok(i18n.includes(JSON.stringify(clave) + ":"), clave);
    }
  });

  test("lib de contrato y PDF no usan red, Supabase ni almacenamiento propio", () => {
    for (const f of ["lib/location-release.ts", "app/components/documentoPdf.tsx"]) assert.doesNotMatch(fuente(f), /supabase|fetch\(|localStorage|sessionStorage|XMLHttpRequest/i, f);
  });

  test("no se toca el esquema ni las políticas RLS de Supabase", () => {
    const esquema = [fuente("supabase/sync_schema.sql"), fuente("supabase/schema.sql")].join("\n");
    assert.doesNotMatch(esquema, /location[_ ]release|memoria[_ ]tecnica|hitos[_ ]solares/i);
  });
});

describe("el estudio solar muestra los cinco hitos y los rumbos", () => {
  test("la ficha pinta amanecer, hora dorada matinal, cenit, hora dorada vespertina y atardecer", () => {
    const e = fuente("app/components/EstudioSolar.tsx");
    for (const id of ["amanecer", "dorada-manana", "cenit", "dorada-tarde", "atardecer"]) assert.match(e, new RegExp(`id: "${id}"`), id);
    for (const etiqueta of ["Amanecer", "Hora dorada matinal", "Cenit solar", "Hora dorada vespertina", "Atardecer"]) assert.ok(e.includes(`"${etiqueta}"`), etiqueta);
    assert.match(e, /es-rosa-rumbo/);
    assert.match(e, /data-rumbos-solares/);
  });

  test("el Mapa Pro dibuja los rayos de salida y puesta junto al cono y la ficha se los envía", () => {
    const mapa = fuente("app/components/MapaLocalizaciones.tsx");
    assert.match(mapa, /solarCone\.salida/);
    assert.match(mapa, /solarCone\.puesta/);
    assert.match(mapa, /locamad-rumbo-solar/);
    assert.match(fuente("app/components/MapaLocalizacionesCliente.tsx"), /salida\?: number/);
    assert.match(fuente("app/components/ExploradorLocalizaciones.tsx"), /salida: rumbos\?\.salida, puesta: rumbos\?\.puesta/);
  });

  test("el estudio solar solo usa coordenadas, fecha y hora: no importa nada de gestión interna", () => {
    for (const f of ["app/components/EstudioSolar.tsx", "lib/estudio-solar.ts"]) assert.doesNotMatch(fuente(f), /gestion-localizacion|propiedad-permisos|costes-localizacion|tramite-permiso|documentos-rodaje/, f);
  });
});
