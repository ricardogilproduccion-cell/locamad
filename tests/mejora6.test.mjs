// Permisos de rodaje, control económico y Pack ZIP: lógica pura y, sobre todo, que lo interno no salga del equipo de gestión.
// Los módulos reales de lib/ se empaquetan con esbuild y se ejecutan tal cual.
//
// Cómo ejecutarlo:  npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
let temporal;
let L;

before(async () => {
  const cache = join(RAIZ, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  temporal = mkdtempSync(join(cache, "locamad-mejora6-"));
  const entrada = join(temporal, "entrada.ts");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as tramite from "${ruta("tramite-permiso")}";`,
      `export * as costes from "${ruta("costes-localizacion")}";`,
      `export * as zip from "${ruta("zip")}";`,
      `export * as pack from "${ruta("pack-produccion")}";`,
      `export * as preparacion from "${ruta("preparacion")}";`,
      `export * as presupuesto from "${ruta("presupuesto-proyecto")}";`,
      `export * as economia from "${ruta("economia")}";`,
      `export * as jornada from "${ruta("jornada")}";`,
      `export * as privacidad from "${ruta("privacidad")}";`,
      `export * as presentacion from "${ruta("presentacion-cliente")}";`,
      `export * as supabaseMapeo from "${ruta("supabase-mapeo")}";`,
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
    external: ["@prisma/client", "@supabase/supabase-js"],
  });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const HOY = "2026-12-03";

describe("trámite del permiso", () => {
  test("solo admite organismos y estados conocidos, fechas reales y recorta el expediente", () => {
    const t = L.tramite.leerTramite({ organismo: "patrimonio", estado: "presentado", expediente: `  ${"X".repeat(100)} `, fechaLimite: "2026-12-10" });
    assert.equal(t.organismo, "patrimonio");
    assert.equal(t.estado, "presentado");
    assert.equal(t.expediente.length, L.tramite.MAX_EXPEDIENTE);
    assert.deepEqual(L.tramite.leerTramite({ organismo: "inventado", estado: "raro", expediente: "  ", fechaLimite: "2026-02-31" }), {});
    assert.deepEqual(L.tramite.leerTramite("texto"), {});
    assert.deepEqual(L.tramite.leerTramite(null), {});
  });

  test("conTramite aplica cambios parciales y un texto vacío borra el campo", () => {
    let t = L.tramite.conTramite(undefined, { organismo: "ayuntamiento", expediente: "EXP-1" });
    t = L.tramite.conTramite(t, { estado: "tasa_pagada" });
    assert.deepEqual(t, { organismo: "ayuntamiento", estado: "tasa_pagada", expediente: "EXP-1" });
    assert.deepEqual(L.tramite.conTramite(t, { expediente: "" }), { organismo: "ayuntamiento", estado: "tasa_pagada" });
  });

  test("los campos antiguos se derivan del trámite y respetan una denegación manual", () => {
    const presentado = L.tramite.leerTramite({ estado: "presentado", fechaLimite: "2026-12-20" });
    assert.deepEqual(L.tramite.camposLegadoDe(presentado, undefined), { permisoEstado: "EN_TRAMITE", permisoFecha: "2026-12-20" });
    assert.equal(L.tramite.camposLegadoDe(L.tramite.leerTramite({ estado: "sin_iniciar" }), undefined).permisoEstado, "PENDIENTE");
    assert.equal(L.tramite.camposLegadoDe(L.tramite.leerTramite({ estado: "concedido" }), undefined).permisoEstado, "APROBADO");
    assert.equal(L.tramite.camposLegadoDe(presentado, { permisoEstado: "DENEGADO", permisoFecha: "" }).permisoEstado, "DENEGADO");
    assert.equal(L.tramite.camposLegadoDe(L.tramite.leerTramite({ estado: "concedido" }), { permisoEstado: "DENEGADO", permisoFecha: "" }).permisoEstado, "APROBADO");
    assert.equal(L.tramite.camposLegadoDe({}, { permisoEstado: "APROBADO", permisoFecha: "" }).permisoEstado, "APROBADO", "sin estado de trámite no se toca lo anterior");
    assert.equal(L.tramite.cambiosDeTramite(presentado, undefined).tramite, presentado);
  });

  test("alertas: sin datos, concedido, pendiente, urgente y fuera de plazo", () => {
    const nivel = (t) => L.tramite.evaluarTramite(t, HOY);
    assert.equal(nivel(undefined).nivel, "sin_datos");
    assert.equal(nivel(undefined).requiereAtencion, false);
    assert.equal(nivel({ estado: "concedido", fechaLimite: "2020-01-01" }).requiereAtencion, false, "concedido nunca avisa, aunque la fecha haya pasado");
    assert.equal(nivel({ estado: "presentado", fechaLimite: "2026-12-30" }).nivel, "pendiente");
    assert.equal(nivel({ organismo: "privado" }).nivel, "pendiente", "sin estado cuenta como sin iniciar");
    assert.equal(nivel({ estado: "presentado" }).dias, null);
    const urgente = nivel({ estado: "tasa_pagada", fechaLimite: "2026-12-10" });
    assert.equal(urgente.nivel, "urgente");
    assert.equal(urgente.dias, 7);
    assert.equal(nivel({ estado: "sin_iniciar", fechaLimite: "2026-12-11" }).nivel, "pendiente", "8 días ya no es urgente");
    assert.match(nivel({ estado: "sin_iniciar", fechaLimite: HOY }).texto, /vence hoy/);
    assert.match(nivel({ estado: "sin_iniciar", fechaLimite: "2026-12-04" }).texto, /vence mañana/);
    const vencido = nivel({ estado: "presentado", fechaLimite: "2026-12-02" });
    assert.equal(vencido.nivel, "vencido");
    assert.equal(vencido.dias, -1);
    assert.match(vencido.texto, /fuera de plazo/i);
    assert.match(vencido.texto, /02\/12\/2026/);
  });

  test("etiquetas de organismo y estado", () => {
    assert.equal(L.tramite.etiquetaOrganismo("ayuntamiento"), "Ayuntamiento de Madrid");
    assert.equal(L.tramite.etiquetaEstadoTramite("tasa_pagada"), "Tasa pagada");
    assert.equal(L.tramite.etiquetaOrganismo("x"), "");
    assert.equal(L.tramite.ORGANISMOS_TRAMITE.length, 7);
    assert.equal(L.tramite.ESTADOS_TRAMITE.length, 4);
  });
});

describe("preparación y Hoja de Jornada con el trámite", () => {
  const base = { estado: "APROBADA", potenciaKw: 20, galiboM: 4, baseProd: true, motivoPermiso: "ninguno", permisoEstado: "", verificacion: "verificado", tieneContacto: true, hoy: HOY };

  test("un permiso fuera de plazo bloquea y uno urgente alerta", () => {
    const vencido = L.preparacion.evaluarPreparacion({ ...base, tramite: { estado: "presentado", fechaLimite: "2026-12-01" } });
    assert.equal(vencido.nivel, "bloqueada");
    assert.ok(vencido.bloqueos.some((b) => /tr.mite.*vencida/i.test(b)));
    const urgente = L.preparacion.evaluarPreparacion({ ...base, tramite: { estado: "presentado", fechaLimite: "2026-12-05" } });
    assert.notEqual(urgente.nivel, "lista");
    assert.equal(urgente.items.find((i) => i.id === "permiso").estado, "alerta");
    const concedido = L.preparacion.evaluarPreparacion({ ...base, permisoEstado: "APROBADO", tramite: { estado: "concedido", fechaLimite: "2026-12-01" } });
    assert.equal(concedido.bloqueos.length, 0);
  });

  test("la Hoja de Jornada avisa solo si la localización lleva datos operativos (internos)", () => {
    const loc = (operativa) => ({
      id: "a", nombre: "Patio", tipoEspacio: "Patio", direccion: "Calle Mayor 1", distrito: "Centro", municipio: "Madrid",
      latitud: 40.4155, longitud: -3.7074, esZbedepCentro: false, aparcamientoSer: null, contacto: "", telefono: "", email: "",
      permisoEstado: "", permisoTipo: "", permisoFecha: "", operativa,
    });
    const jornada = { id: "j", titulo: "Día 1", fecha: "2099-01-10", horaInicio: "09:00", paradas: [{ id: "a", duracionMin: 45 }] };
    const operativaBase = { estado: "APROBADA", potenciaKw: null, galiboM: null, baseProd: false, motivoPermiso: "ninguno", verificacion: "visitado", tieneContacto: false };
    const textos = (operativa) => L.jornada.calcularRuta(jornada, [loc(operativa)])[0].avisos.map((a) => a.texto).join(" | ");
    assert.match(textos({ ...operativaBase, tramite: { estado: "presentado", fechaLimite: "2020-01-01" } }), /fuera de plazo/i);
    assert.match(textos({ ...operativaBase, tramite: { estado: "sin_iniciar" } }), /Permiso pendiente/);
    assert.doesNotMatch(textos({ ...operativaBase, tramite: { estado: "concedido" } }), /Permiso/);
    assert.doesNotMatch(textos(undefined), /Permiso/, "sin datos operativos (invitado o cliente) no hay aviso de permiso");
  });
});

describe("control económico", () => {
  test("solo guarda importes válidos y admite coma decimal", () => {
    let c = L.costes.conCoste(undefined, "tasas", "125,5");
    c = L.costes.conCoste(c, "fianza", "1000");
    c = L.costes.conCoste(c, "extra", "abc");
    assert.equal(L.costes.leerCostes(c).tasas, "125.5");
    assert.equal(L.costes.leerCostes(c).fianza, "1000");
    assert.equal(L.costes.leerCostes(c).extra, undefined, "un importe inválido se descarta");
    assert.equal(L.costes.leerCostes(L.costes.conCoste(c, "extraConcepto", "x".repeat(300))).extraConcepto.length, L.costes.MAX_CONCEPTO);
    assert.deepEqual(L.costes.leerCostes("texto"), {});
  });

  test("el desglose suma alquiler, tasas y extras, y la fianza va aparte", () => {
    const d = L.costes.desgloseCoste({ tarifaRodaje: 500, tarifaMontaje: 200, jornadasRodaje: 2, jornadasMontaje: 1, costes: { tasas: "150", extra: "75.5", fianza: "1000" } });
    assert.equal(d.alquilerRodaje, 1000);
    assert.equal(d.alquilerMontaje, 200);
    assert.equal(d.coste, 1000 + 200 + 150 + 75.5);
    assert.equal(d.fianza, 1000);
    assert.equal(d.sinTarifa, false);
    const sin = L.costes.desgloseCoste({ tarifaRodaje: null, tarifaMontaje: null, jornadasRodaje: 1, jornadasMontaje: 1, costes: undefined });
    assert.equal(sin.coste, 0);
    assert.equal(sin.sinTarifa, true);
  });

  test("las aprobadas se separan de las que están en gestión o valoración y las descartadas no cuentan", () => {
    const d = (tarifa, fianza) => L.costes.desgloseCoste({ tarifaRodaje: tarifa, tarifaMontaje: null, jornadasRodaje: 1, jornadasMontaje: 0, costes: { fianza } });
    assert.equal(L.costes.grupoEconomico("CONTRATADA"), "aprobadas");
    assert.equal(L.costes.grupoEconomico("PROPUESTA"), "enGestion");
    assert.equal(L.costes.grupoEconomico("DESCARTADA"), null);
    const r = L.costes.resumenEconomicoProyecto([
      { estado: "APROBADA", desglose: d(1000, "500") },
      { estado: "CONTRATADA", desglose: d(2000, "") },
      { estado: "PENDIENTE", desglose: d(300, "100") },
      { estado: "DESCARTADA", desglose: d(9999, "9999") },
      { estado: "PROPUESTA", desglose: d(null, "") },
    ]);
    assert.equal(r.aprobadas.n, 2);
    assert.equal(r.aprobadas.coste, 3000);
    assert.equal(r.aprobadas.fianza, 500);
    assert.equal(r.enGestion.n, 2);
    assert.equal(r.enGestion.coste, 300);
    assert.equal(r.enGestion.sinTarifa, 1);
    assert.equal(r.total.coste, 3300);
    assert.equal(r.total.fianza, 600);
  });

  test("el presupuesto del proyecto incluye tasas y extras reales y separa las fianzas", () => {
    const entrada = (id, estado) => ({ id, nombre: id, estado, tipoEspacio: "Patio", distritoBarrio: "Centro", esZbedepCentro: false, afeccionTrafico: null, metrosReserva: 0, jornadasAsignadas: null });
    const r = L.presupuesto.resumenCompromiso(
      [entrada("a", "APROBADA"), entrada("b", "PENDIENTE"), entrada("c", "DESCARTADA")],
      {
        a: { tarifaRodaje: "1000", jornadasRodaje: 2, costes: { tasas: "100", extra: "50", fianza: "400" } },
        b: { tarifaRodaje: "500", jornadasRodaje: 1, costes: { fianza: "200" } },
        c: { tarifaRodaje: "7777", costes: { fianza: "7777" } },
      },
    );
    assert.equal(r.comprometido, 2000 + 100 + 50);
    assert.equal(r.negociacion, 500);
    assert.equal(r.fianzaComprometida, 400);
    assert.equal(r.fianzaNegociacion, 200);
    assert.equal(r.total, 2650);
  });
});

describe("ZIP y Pack de producción", () => {
  /** Lector mínimo de ZIP (directorio central) para comprobar lo que escribe crearZip. */
  function leerZip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let fin = bytes.length - 22;
    assert.equal(v.getUint32(fin, true), 0x06054b50, "firma de fin de directorio");
    const total = v.getUint16(fin + 10, true);
    let pos = v.getUint32(fin + 16, true);
    const salida = new Map();
    for (let i = 0; i < total; i += 1) {
      assert.equal(v.getUint32(pos, true), 0x02014b50);
      const flags = v.getUint16(pos + 8, true);
      const crc = v.getUint32(pos + 16, true);
      const tamano = v.getUint32(pos + 20, true);
      const largo = v.getUint16(pos + 28, true);
      const desplazamiento = v.getUint32(pos + 42, true);
      const nombre = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + largo));
      assert.equal(flags & 0x0800, 0x0800, "nombre UTF-8");
      assert.equal(v.getUint32(desplazamiento, true), 0x04034b50);
      const largoLocal = v.getUint16(desplazamiento + 26, true);
      const extraLocal = v.getUint16(desplazamiento + 28, true);
      const inicio = desplazamiento + 30 + largoLocal + extraLocal;
      const datos = bytes.slice(inicio, inicio + tamano);
      assert.equal(L.zip.crc32(datos), crc, `CRC de ${nombre}`);
      salida.set(nombre, datos);
      pos += 46 + largo;
    }
    return salida;
  }
  const bytesDe = (texto) => new TextEncoder().encode(texto);

  test("crc32 conocido", () => {
    assert.equal(L.zip.crc32(bytesDe("123456789")), 0xcbf43926);
    assert.equal(L.zip.crc32(new Uint8Array()), 0);
  });

  test("el ZIP se puede releer: nombres con tildes y contenido binario intactos", () => {
    const binario = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) % 256);
    const zip = L.zip.crearZip([
      { nombre: "Carpeta/Ñandú café.txt", datos: bytesDe("hola ✓") },
      { nombre: "Carpeta/foto.jpg", datos: binario },
      { nombre: "vacio.txt", datos: new Uint8Array() },
    ]);
    const leido = leerZip(zip);
    assert.deepEqual([...leido.keys()], ["Carpeta/Ñandú café.txt", "Carpeta/foto.jpg", "vacio.txt"]);
    assert.equal(new TextDecoder().decode(leido.get("Carpeta/Ñandú café.txt")), "hola ✓");
    assert.deepEqual(leido.get("Carpeta/foto.jpg"), binario);
    assert.equal(leido.get("vacio.txt").length, 0);
  });

  test("rechaza nombres repetidos o vacíos y neutraliza rutas peligrosas", () => {
    assert.throws(() => L.zip.crearZip([{ nombre: "a.txt", datos: bytesDe("1") }, { nombre: "a.txt", datos: bytesDe("2") }]), /repetido/i);
    assert.throws(() => L.zip.crearZip([{ nombre: "../..", datos: bytesDe("1") }]), /vac/i);
    assert.equal(L.zip.rutaSegura("../../etc/passwd"), "etc/passwd");
    assert.equal(L.zip.rutaSegura("C:\\Windows\\x?.txt"), "C/Windows/x.txt");
  });

  test("nombres de carpetas: numeradas, seguras y sin repetirse", () => {
    const carpetas = L.pack.carpetasDeSets([
      { id: "1", nombre: "Patio de la Casa/Real" },
      { id: "2", nombre: "Patio de la Casa/Real" },
      { id: "3", nombre: "???" },
      { id: "4", nombre: "Nombre. " },
    ]);
    assert.equal(carpetas.get("1"), "01 - Patio de la Casa Real");
    assert.equal(carpetas.get("2"), "02 - Patio de la Casa Real");
    assert.equal(carpetas.get("3"), "03 - Set");
    assert.equal(carpetas.get("4"), "04 - Nombre");
    assert.equal(new Set([...carpetas.values()].map((c) => c.toLowerCase())).size, 4);
    assert.equal(L.pack.nombreSeguro("a:b*c"), "a b c");
  });

  test("extensiones y nombres de imagen", () => {
    assert.equal(L.pack.extensionImagen("image/png"), "png");
    assert.equal(L.pack.extensionImagen("image/webp; charset=x"), "webp");
    assert.equal(L.pack.extensionImagen("", "https://x/y/foto.JPEG?v=1"), "jpg");
    assert.equal(L.pack.extensionImagen(null, "https://x/y/sin-extension"), "jpg");
    assert.equal(L.pack.nombreImagen(0, "jpg"), "01 portada.jpg");
    assert.equal(L.pack.nombreImagen(2, "png"), "03.png");
  });

  test("el pack lleva LEEME, Dossier limpio, CSV interno e imágenes en subcarpetas por set", () => {
    const zip = L.pack.crearPackZip({
      proyecto: "Spot Primavera",
      fecha: "2026-12-03",
      sets: [{ id: "a", nombre: "Patio" }, { id: "b", nombre: "Azotea" }],
      pdf: bytesDe("%PDF-1.7 prueba"),
      csv: "Nombre;Tarifa\r\nPatio;500\r\n",
      imagenes: [
        { set: "b", indice: 0, extension: "jpg", datos: bytesDe("B0") },
        { set: "a", indice: 1, extension: "png", datos: bytesDe("A1") },
        { set: "a", indice: 0, extension: "jpg", datos: bytesDe("A0") },
      ],
      omitidas: [{ set: "b", indice: 1, motivo: "enlace roto" }],
    });
    const leido = leerZip(zip);
    const raiz = "Pack-produccion - Spot Primavera - 2026-12-03";
    assert.deepEqual([...leido.keys()], [
      `${raiz}/LEEME.txt`,
      `${raiz}/Dossier_cliente.pdf`,
      `${raiz}/Resumen_produccion.csv`,
      `${raiz}/Imagenes/01 - Patio/01 portada.jpg`,
      `${raiz}/Imagenes/01 - Patio/02.png`,
      `${raiz}/Imagenes/02 - Azotea/01 portada.jpg`,
    ]);
    assert.equal(new TextDecoder().decode(leido.get(`${raiz}/Imagenes/01 - Patio/02.png`)), "A1");
    const leeme = new TextDecoder().decode(leido.get(`${raiz}/LEEME.txt`));
    assert.match(leeme, /INTERNO/);
    assert.match(leeme, /Imágenes que no se pudieron incluir \(1\)/);
    assert.match(leeme, /02 - Azotea, foto 2: enlace roto/);
    assert.equal(L.pack.nombreArchivoPack("Spot Primavera", "2026-12-03"), "LocaMAD-pack-Spot-Primavera-2026-12-03.zip");
  });
});

describe("lo interno no sale del equipo de gestión", () => {
  const SECRETOS = ["EXP-SECRETO-77", "FIANZA-SECRETA", "TASAS-SECRETAS", "EXTRA-SECRETO", "TARIFA-1234", "Marta Contacto", "999888777"];
  const FOTO = "https://ejemplo.supabase.co/storage/v1/object/public/locamad-photos/fotos/a.jpg";
  const crear = () => {
    const gestion = {
      contacto: "Marta Contacto", telefono: "999888777", tarifaRodaje: "TARIFA-1234", notaArte: "Patio con mucha luz",
      permisoEstado: "EN_TRAMITE", permisoFecha: "2026-12-10",
      tramite: { organismo: "patrimonio", estado: "presentado", expediente: "EXP-SECRETO-77", fechaLimite: "2026-12-10" },
      costes: { tasas: "TASAS-SECRETAS", fianza: "FIANZA-SECRETA", extra: "EXTRA-SECRETO", extraConcepto: "Vigilancia nocturna" },
    };
    const fila = {
      id: "loc-1", title: "Patio", category: "Patio", district: "Centro", address: "Calle Mayor 1", municipality: "Madrid", lat: 40.4155, lng: -3.7074,
      status: "APROBADA", project_id: "p1", power_kw: 15, clearance_m: null, has_basecamp: false, has_water: false, verification_status: "visitado",
      zbedep: false, photos: [FOTO], checklist: [], notes: "", extra: { ficha: {}, gestion },
    };
    return { gestion, fila };
  };

  test("la fila para invitados no lleva trámite, costes, fianza ni expediente", () => {
    const { fila } = crear();
    const salida = L.privacidad.filaDeConsulta(fila);
    const texto = JSON.stringify(salida);
    for (const secreto of SECRETOS) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe llegar a un invitado`);
    for (const clave of ["tramite", "costes", "fianza", "expediente", "permisoEstado", "permisoFecha", "Vigilancia"]) assert.equal(texto.includes(clave), false, `«${clave}» no debe viajar`);
  });

  test("la presentación de cliente (enlace ?vista=cliente y Dossier) no los lleva tampoco", () => {
    const { fila } = crear();
    const [ficha] = L.presentacion.construirPresentacion([], [fila], "p1");
    assert.ok(ficha);
    const texto = JSON.stringify(ficha);
    for (const secreto of SECRETOS) assert.equal(texto.includes(secreto), false, `«${secreto}» no debe salir en la vista de cliente`);
    for (const clave of ["tramite", "costes", "fianza", "expediente", "organismo", "patrimonio", "presentado"]) assert.equal(texto.toLowerCase().includes(clave), false, `«${clave}» no debe viajar`);
  });

  test("las claves nuevas viajan a Supabase dentro de extra.gestion (sin columnas nuevas)", () => {
    const { gestion } = crear();
    const localizacion = {
      id: "loc-1", nombre: "Patio", tipoEspacio: "Patio", estilo: null, direccion: "Calle Mayor 1", municipio: "Madrid", distritoBarrio: "Centro",
      latitud: 40.4155, longitud: -3.7074, potenciaElectricaKw: null, galiboCamionesM: null, espacioBaseProd: false, tomaAgua: false,
      esZbedepCentro: false, fotos: [FOTO], asignaciones: [],
    };
    const fila = L.supabaseMapeo.localizacionAFila(localizacion, gestion, "APROBADA", undefined);
    assert.deepEqual(fila.extra.gestion.tramite, gestion.tramite);
    assert.deepEqual(fila.extra.gestion.costes, gestion.costes);
    assert.deepEqual(Object.keys(fila).filter((k) => /tramite|costes|fianza|expediente/i.test(k)), [], "ninguna columna nueva");
  });

  test("el servidor conserva trámite y costes si llega una copia recortada", () => {
    const { fila } = crear();
    const recortada = { id: "loc-1", extra: { ficha: {}, gestion: { notaArte: "x" } } };
    const fusion = L.economia.conservarEconomia(recortada, fila);
    assert.deepEqual(fusion.extra.gestion.tramite, fila.extra.gestion.tramite);
    assert.deepEqual(fusion.extra.gestion.costes, fila.extra.gestion.costes);
  });
});
