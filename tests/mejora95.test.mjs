// Mejora 9.5: registro seguro con aislamiento de cuenta y Ventanilla de Permisos por municipio.
// Lógica pura (sin red ni base de datos) más comprobaciones sobre el código fuente de las superficies de privacidad.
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
  temporal = mkdtempSync(join(cache, "locamad-mejora95-"));
  const entrada = join(temporal, "entrada.ts");
  const vacio = join(temporal, "vacio.mjs");
  writeFileSync(vacio, "export {};\n");
  const ruta = (modulo) => join(RAIZ, "lib", modulo).replace(/\\/g, "/");
  writeFileSync(
    entrada,
    [
      `export * as espacio from "${ruta("espacio")}";`,
      `export * as auth from "${ruta("supabase-auth")}";`,
      `export * as inv from "${ruta("invitaciones")}";`,
      `export * as v from "${ruta("ventanilla-permisos")}";`,
      `export * as tramite from "${ruta("tramite-permiso")}";`,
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
    alias: { "server-only": vacio },
    external: ["@supabase/supabase-js"],
  });
  L = await import(pathToFileURL(salida).href);
});

after(() => {
  if (temporal) rmSync(temporal, { recursive: true, force: true });
});

const fuente = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const UUID_A = "3f2a9c1e-8b7d-4e5f-9a6b-1c2d3e4f5a6b";
const HEX_A = "3f2a9c1e8b7d4e5f9a6b1c2d3e4f5a6b";
const HEX_B = "aa11bb22cc334d448e55ff6677889900";

// ================================================================ Aislamiento de cuenta
describe("espacios de trabajo: aislamiento entre cuentas", () => {
  test("el espacio de una cuenta sale de su uuid y no de nada que escriba el usuario", () => {
    assert.equal(L.espacio.espacioDeUsuario(UUID_A), HEX_A);
    assert.equal(L.espacio.espacioDeUsuario(UUID_A.toUpperCase()), HEX_A);
    assert.equal(L.espacio.espacioDeUsuario("no-es-un-uuid"), null);
    assert.equal(L.espacio.espacioDeUsuario("principal"), null);
    assert.equal(L.espacio.espacioDeUsuario(""), null);
  });

  test("los datos existentes (sin marca) siguen siendo del espacio principal", () => {
    assert.equal(L.espacio.duenoDeId("loc-123"), "principal");
    assert.equal(L.espacio.duenoDeId(`loc-123-esp-${HEX_A}`), HEX_A);
    assert.equal(L.espacio.idEnEspacio("loc-123", "principal"), "loc-123");
  });

  test("idEnEspacio marca el id y es idempotente", () => {
    const marcado = L.espacio.idEnEspacio("loc-1", HEX_A);
    assert.equal(marcado, `loc-1-esp-${HEX_A}`);
    assert.equal(L.espacio.idEnEspacio(marcado, HEX_A), marcado);
    assert.equal(L.espacio.duenoDeId(marcado), HEX_A);
  });

  test("no se puede escribir en el espacio ajeno inventando el id", () => {
    assert.equal(L.espacio.escribeEnEspacio(HEX_A, `loc-1-esp-${HEX_A}`), true);
    assert.equal(L.espacio.escribeEnEspacio(HEX_A, `loc-1-esp-${HEX_B}`), false);
    assert.equal(L.espacio.escribeEnEspacio(HEX_A, "loc-1"), false, "una cuenta propia no escribe en el espacio principal");
    assert.equal(L.espacio.escribeEnEspacio("principal", `loc-1-esp-${HEX_A}`), false, "el equipo principal no escribe en cuentas propias");
    assert.equal(L.espacio.escribeEnEspacio("principal", "loc-1"), true);
    // La marca solo cuenta al final del id.
    assert.equal(L.espacio.duenoDeId(`loc-esp-${HEX_B}-x`), "principal");
  });

  test("un usuario nuevo no ve nada ajeno: ni proyectos ni localizaciones", () => {
    const nuevo = L.espacio.ambitoVacio(HEX_A);
    assert.equal(L.espacio.puedeLeerProyecto(nuevo, "proyecto-del-equipo"), false);
    assert.equal(L.espacio.puedeLeerProyecto(nuevo, `p-esp-${HEX_B}`), false);
    assert.equal(L.espacio.puedeLeerLocalizacion(nuevo, "loc-del-equipo", ["proyecto-del-equipo"]), false);
    assert.equal(L.espacio.puedeLeerProyecto(nuevo, `p-esp-${HEX_A}`), true);
  });

  test("una invitación da consulta de ese proyecto y sus localizaciones, y nada más", () => {
    const ambito = { espacio: HEX_A, invitados: new Map([["proyecto-x", "Dirección de Arte"]]) };
    assert.equal(L.espacio.puedeLeerProyecto(ambito, "proyecto-x"), true);
    assert.equal(L.espacio.puedeLeerProyecto(ambito, "proyecto-y"), false);
    assert.equal(L.espacio.puedeLeerLocalizacion(ambito, "loc-1", ["proyecto-x"]), true);
    assert.equal(L.espacio.puedeLeerLocalizacion(ambito, "loc-2", ["proyecto-y"]), false);
    assert.equal(L.espacio.puedeEscribirId(ambito, "proyecto-x"), false, "la invitación nunca escribe");
    assert.equal(L.espacio.nivelDeVista(ambito, "proyecto-x"), "consulta");
    assert.equal(L.espacio.nivelDeVista(ambito, `p-esp-${HEX_A}`), "propio");
  });

  test("los filtros de base de datos limitan la consulta al espacio (lo ajeno no sale de la base)", () => {
    assert.deepEqual(L.espacio.condicionIdDelEspacio("principal"), { NOT: { id: { contains: "-esp-" } } });
    assert.deepEqual(L.espacio.condicionIdDelEspacio(HEX_A), { id: { endsWith: `-esp-${HEX_A}` } });
    assert.deepEqual(L.espacio.filtroProyectos(L.espacio.ambitoVacio(HEX_A)), { id: { endsWith: `-esp-${HEX_A}` } });
    const conInvitacion = L.espacio.filtroProyectos({ espacio: HEX_A, invitados: new Map([["p1", "x"]]) });
    assert.deepEqual(conInvitacion, { OR: [{ id: { endsWith: `-esp-${HEX_A}` } }, { id: { in: ["p1"] } }] });
    const locs = L.espacio.filtroLocalizaciones({ espacio: HEX_A, invitados: new Map([["p1", "x"]]) });
    assert.ok(JSON.stringify(locs).includes('"proyectoId":{"in":["p1"]}'));
  });

  test("la sesión sin dato de espacio es la del equipo principal; un valor raro no abre otro espacio", () => {
    assert.equal(L.espacio.espacioDeSesion(null), "principal");
    assert.equal(L.espacio.espacioDeSesion({}), "principal");
    assert.equal(L.espacio.espacioDeSesion({ espacio: HEX_A }), HEX_A);
    assert.equal(L.espacio.espacioDeSesion({ espacio: "../../otro" }), "principal");
    assert.equal(L.espacio.espacioDeSesion({ espacio: 7 }), "principal");
  });
});

describe("registro: validación y destino seguro", () => {
  const ok = { email: "ana@productora.es", nombre: "Ana · Localizadora", password: "Rodaje2026Madrid", confirmar: "Rodaje2026Madrid" };

  test("datos correctos no dan errores", () => assert.deepEqual(L.espacio.validarRegistro(ok), {}));

  test("exige correo válido, contraseña de 10+ con letras y número, y confirmación", () => {
    assert.ok(L.espacio.validarRegistro({ ...ok, email: "ana" }).email);
    assert.ok(L.espacio.validarRegistro({ ...ok, email: "a b@c.es" }).email);
    assert.ok(L.espacio.validarRegistro({ ...ok, password: "Corta1", confirmar: "Corta1" }).password);
    assert.ok(L.espacio.validarRegistro({ ...ok, password: "SoloLetrasLargas", confirmar: "SoloLetrasLargas" }).password);
    assert.ok(L.espacio.validarRegistro({ ...ok, password: "1234567890123", confirmar: "1234567890123" }).password);
    assert.ok(L.espacio.validarRegistro({ ...ok, confirmar: "OtraDistinta123" }).confirmar);
  });

  test("no deja usar el propio correo dentro de la contraseña ni nombres larguísimos", () => {
    assert.ok(L.espacio.validarRegistro({ ...ok, password: "xxAnaProd123456", confirmar: "xxAnaProd123456", email: "anaprod@productora.es" }).password);
    assert.ok(L.espacio.validarRegistro({ ...ok, nombre: "x".repeat(81) }).nombre);
    assert.ok(L.espacio.validarRegistro({ ...ok, password: `a1${"x".repeat(200)}`, confirmar: `a1${"x".repeat(200)}` }).password);
  });

  test("nombre/cargo es opcional", () => assert.deepEqual(L.espacio.validarRegistro({ ...ok, nombre: "" }), {}));

  test("destinoSeguro solo admite la portada con parámetros (sin redirecciones abiertas)", () => {
    assert.equal(L.espacio.destinoSeguro("/?proyecto=abc-123"), "/?proyecto=abc-123");
    assert.equal(L.espacio.destinoSeguro("https://malo.example/?x=1"), "/");
    assert.equal(L.espacio.destinoSeguro("//malo.example"), "/");
    assert.equal(L.espacio.destinoSeguro("/admin"), "/");
    assert.equal(L.espacio.destinoSeguro("/?a=<script>"), "/");
    assert.equal(L.espacio.destinoSeguro(undefined), "/");
  });
});

describe("Supabase Auth: acceso y alta con cliente simulado (sin red)", () => {
  const clienteAcceso = (respuesta) => ({ auth: { signInWithPassword: async () => respuesta } });
  const usuario = (extra = {}) => ({ id: UUID_A, email: "Ana@Productora.es", email_confirmed_at: "2026-01-01T00:00:00Z", user_metadata: { nombre: "Ana" }, ...extra });

  test("acepta solo cuentas con el correo confirmado y devuelve su espacio", async () => {
    const r = await L.auth.accederConSupabase("ana@productora.es", "x", clienteAcceso({ data: { user: usuario() }, error: null }));
    assert.equal(r.ok, true);
    assert.equal(r.cuenta.espacio, HEX_A);
    assert.equal(r.cuenta.email, "ana@productora.es");
    assert.equal(r.cuenta.nombre, "Ana");
  });

  test("correo sin confirmar: no entra, aunque Supabase devolviera usuario", async () => {
    const sinConfirmar = await L.auth.accederConSupabase("a@b.es", "x", clienteAcceso({ data: { user: usuario({ email_confirmed_at: null }) }, error: null }));
    assert.deepEqual(sinConfirmar, { ok: false, motivo: "sin-confirmar" });
    const porError = await L.auth.accederConSupabase("a@b.es", "x", clienteAcceso({ data: { user: null }, error: { message: "Email not confirmed", code: "email_not_confirmed", status: 400 } }));
    assert.deepEqual(porError, { ok: false, motivo: "sin-confirmar" });
  });

  test("credenciales erróneas, sin cliente o uuid raro: no entra", async () => {
    assert.equal((await L.auth.accederConSupabase("a@b.es", "x", clienteAcceso({ data: { user: null }, error: { message: "Invalid login credentials", status: 400 } }))).motivo, "credenciales");
    assert.equal((await L.auth.accederConSupabase("a@b.es", "x", null)).motivo, "no-disponible");
    assert.equal((await L.auth.accederConSupabase("a@b.es", "x", clienteAcceso({ data: { user: usuario({ id: "no-uuid" }) }, error: null }))).ok, false);
  });

  test("el alta pide el enlace de confirmación y distingue límite de envíos", async () => {
    let recibido;
    const cliente = { auth: { signUp: async (datos) => ((recibido = datos), { data: {}, error: null }) } };
    const r = await L.auth.registrarEnSupabase({ email: "a@b.es", password: "Rodaje2026Madrid", nombre: "Ana", redirigirA: "https://app.example/login" }, cliente);
    assert.equal(r.ok, true);
    assert.equal(recibido.options.emailRedirectTo, "https://app.example/login");
    assert.equal(recibido.options.data.nombre, "Ana");
    const limite = await L.auth.registrarEnSupabase({ email: "a@b.es", password: "x", nombre: "", redirigirA: "" }, { auth: { signUp: async () => ({ data: {}, error: { message: "email rate limit exceeded", status: 429 } }) } });
    assert.deepEqual(limite, { ok: false, motivo: "limite" });
    assert.equal((await L.auth.registrarEnSupabase({ email: "a@b.es", password: "x", nombre: "", redirigirA: "" }, null)).motivo, "no-disponible");
  });
});

describe("invitaciones: enlace para quien aún no tiene cuenta", () => {
  test("incluye un enlace de registro que vuelve al proyecto tras confirmar", () => {
    const enlaces = L.inv.enlacesProyecto("https://app.example", "proy 1");
    assert.equal(enlaces.equipo, "https://app.example/?proyecto=proy%201");
    assert.ok(enlaces.registro.startsWith("https://app.example/login?modo=registro&destino="));
    const destino = new URL(enlaces.registro).searchParams.get("destino");
    assert.equal(destino, "/?proyecto=proy%201");
    assert.equal(L.espacio.destinoSeguro(destino), destino, "el destino pasa la comprobación de redirección segura");
    const cuerpo = L.inv.cuerpoInvitacion("Mi peli", [{ email: "x@y.es", rol: "Dirección", estado: "pendiente", fechaInvitacion: "2026-01-01" }], enlaces);
    assert.ok(cuerpo.includes(enlaces.registro));
  });
});

// ================================================================ Ventanilla de Permisos
const MUNICIPIOS = [
  "Alcalá de Henares", "Alcobendas", "Alcorcón", "Aranjuez", "Boadilla del Monte", "Chinchón", "Colmenar Viejo", "Coslada", "El Escorial",
  "Fuenlabrada", "Getafe", "Las Rozas", "Leganés", "Majadahonda", "Manzanares el Real", "Móstoles", "Navalcarnero", "Parla", "Patones",
  "Pinto", "Pozuelo de Alarcón", "Rascafría", "Rivas-Vaciamadrid", "San Lorenzo de El Escorial", "San Sebastián de los Reyes",
  "Torrejón de Ardoz", "Tres Cantos", "Valdemoro", "Villaviciosa de Odón",
];
const ORGANISMOS = ["Madrid Film Office", "Film Madrid", "Comunidad de Madrid · Medio Ambiente / Carreteras", "Patrimonio Nacional", "ADIF", "Metro de Madrid", "Confederación Hidrográfica del Tajo"];

describe("Ventanilla de Permisos: catálogo", () => {
  test("incluye Madrid capital, los 29 municipios pedidos y los 7 organismos", () => {
    const nombres = new Set(L.v.CATALOGO.map((e) => e.nombre));
    assert.ok(nombres.has("Madrid"));
    for (const m of MUNICIPIOS) {
      const nombre = m === "Las Rozas" ? "Las Rozas de Madrid" : m;
      assert.ok(nombres.has(nombre) || nombres.has(m), `falta ${m}`);
    }
    for (const o of ORGANISMOS) assert.ok(nombres.has(o), `falta ${o}`);
    // La Mejora 10 amplía el catálogo a otras comunidades: los de Madrid siguen siendo exactamente los de la Mejora 9.5.
    assert.equal(L.v.municipiosDelCatalogo().filter((e) => e.ccaa === "madrid").length, 30);
    assert.equal(L.v.organismosDelCatalogo().filter((e) => ORGANISMOS.includes(e.nombre)).length, 7);
  });

  test("ids únicos y cada entrada trae órgano, requisitos, notas, plazos y al menos un enlace (salvo ninguno inventado)", () => {
    const ids = L.v.CATALOGO.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const e of L.v.CATALOGO) {
      assert.ok(e.organo.length > 10, e.id);
      assert.ok(e.requisitos.length >= 1, e.id);
      assert.ok(e.notas.length >= 1, e.id);
      assert.ok(e.enlaces.length >= 1, `${e.id} sin ningún enlace verificado`);
      for (const clave of ["viaPublica", "corteOEstacionamiento"]) {
        const p = e.plazos[clave];
        assert.ok(Number.isInteger(p.dias) && p.dias >= 0 && p.dias <= 60, `${e.id}.${clave}`);
        assert.ok(["documentado", "orientativo", "generico"].includes(p.fiabilidad));
        assert.ok(p.fuente.length > 5);
      }
      assert.ok(e.plazos.corteOEstacionamiento.dias >= e.plazos.viaPublica.dias || e.id === "comunidad-medio-ambiente-carreteras", `${e.id}: el corte no puede pedir menos antelación que la vía pública`);
    }
  });

  test("todos los enlaces son https, de dominio oficial comprobado, con código HTTP registrado", () => {
    const urls = new Set();
    for (const e of L.v.CATALOGO) {
      for (const enlace of e.enlaces) {
        const url = new URL(enlace.url);
        assert.equal(url.protocol, "https:", enlace.url);
        assert.ok([200, 302, 403].includes(enlace.http), enlace.url);
        assert.ok(["sede", "rodajes", "web"].includes(enlace.tipo));
        assert.ok(!/google\.|bing\./.test(url.hostname), "los enlaces del catálogo son de la sede o la web oficial, no de buscadores");
        urls.add(enlace.url);
      }
    }
    assert.ok(urls.size >= 40);
  });

  test("los plazos del Ayuntamiento de Madrid están documentados y los municipios sin ordenanza se marcan genéricos", () => {
    const madrid = L.v.entradaPorId("madrid");
    assert.equal(madrid.plazos.viaPublica.fiabilidad, "documentado");
    assert.equal(madrid.organismoTramite, "ayuntamiento");
    for (const m of L.v.municipiosDelCatalogo().filter((e) => e.tipo === "municipio")) {
      assert.equal(m.plazos.viaPublica.fiabilidad, "generico", m.id);
      assert.equal(m.organismoTramite, "otros", `${m.id}: no es el Ayuntamiento de Madrid`);
    }
  });

  test("se agrupa por comunidad autónoma: municipios primero, luego organismos", () => {
    const grupos = L.v.entradasPorComunidad();
    assert.equal(grupos[0].comunidad.id, "madrid");
    assert.equal(grupos[0].entradas[0].id, "madrid");
    const tipos = grupos[0].entradas.map((e) => e.tipo);
    assert.ok(tipos.lastIndexOf("municipio") < tipos.indexOf("organismo"));
    assert.ok(grupos.some((g) => g.comunidad.id === "estatal" && g.entradas.some((e) => e.id === "adif")));
  });

  test("el organismo de cada entrada es un valor admitido por el gestor de permisos", () => {
    const validos = new Set(L.tramite.ORGANISMOS_TRAMITE.map((o) => o.id));
    for (const e of L.v.CATALOGO) assert.ok(validos.has(e.organismoTramite), e.id);
  });
});

describe("Ventanilla de Permisos: municipio de la ficha y sugerencia", () => {
  test("resuelve el municipio ignorando acentos, mayúsculas y alias", () => {
    assert.equal(L.v.resolverMunicipio("Madrid")?.id, "madrid");
    assert.equal(L.v.resolverMunicipio("MADRID, España")?.id, "madrid");
    assert.equal(L.v.resolverMunicipio("alcala de henares")?.id, "alcala-de-henares");
    assert.equal(L.v.resolverMunicipio("Rivas Vaciamadrid")?.id, "rivas-vaciamadrid");
    assert.equal(L.v.resolverMunicipio("Sanse")?.id, "san-sebastian-de-los-reyes");
    assert.equal(L.v.resolverMunicipio("San Lorenzo de El Escorial")?.id, "san-lorenzo-de-el-escorial");
    assert.equal(L.v.resolverMunicipio("El Escorial")?.id, "el-escorial");
    assert.equal(L.v.resolverMunicipio("Las Rozas")?.id, "las-rozas");
    assert.equal(L.v.resolverMunicipio("Pozuelo")?.id, "pozuelo-de-alarcon");
  });

  test("el valor por defecto «Madrid» no tapa un municipio concreto de la dirección", () => {
    assert.equal(L.v.resolverMunicipio("Madrid", "Calle Mayor, 4, Alcobendas, Madrid")?.id, "alcobendas");
    assert.equal(L.v.resolverMunicipio("Madrid", "Calle de Alcalá, 10, Madrid")?.id, "madrid");
    assert.equal(L.v.resolverMunicipio("", "Plaza Mayor, Chinchón")?.id, "chinchon");
  });

  test("un municipio fuera del catálogo no se adivina", () => {
    assert.equal(L.v.resolverMunicipio("Barcelona"), null);
    assert.equal(L.v.resolverMunicipio("", ""), null);
    assert.equal(L.v.resolverMunicipio(null, undefined), null);
    assert.equal(L.v.resolverMunicipio("Comunidad de Madrid"), null);
  });

  test("fallback: búsqueda de la sede electrónica con el nombre codificado", () => {
    const url = L.v.enlaceBusquedaSede("Toledo & Más");
    assert.ok(url.startsWith("https://"));
    assert.ok(url.includes("Toledo%20%26%20M%C3%A1s"));
    assert.ok(!url.includes("& M"));
    const generica = L.v.entradaGenerica("Toledo");
    assert.equal(generica.enlaces.length, 0);
    assert.equal(generica.plazos.viaPublica.fiabilidad, "generico");
    assert.equal(generica.organismoTramite, "otros");
  });

  test("sugerencia: organismo de la entrada y fecha límite = rodaje menos plazo en días hábiles", () => {
    const madrid = L.v.entradaPorId("madrid");
    const via = L.v.sugerirTramite(madrid, { fechaRodaje: "2027-03-31" });
    assert.equal(via.organismo, "ayuntamiento");
    assert.equal(via.caso, "viaPublica");
    assert.equal(via.dias, 15);
    assert.ok(via.fechaLimite < "2027-03-31");
    const corte = L.v.sugerirTramite(madrid, { fechaRodaje: "2027-03-31", corteOEstacionamiento: true });
    assert.equal(corte.dias, 20);
    assert.ok(corte.fechaLimite < via.fechaLimite, "el corte de calle exige más antelación");
    // 15 días hábiles son al menos 3 semanas naturales.
    const dif = (Date.parse("2027-03-31") - Date.parse(via.fechaLimite)) / 86_400_000;
    assert.ok(dif >= 21 && dif <= 25, `diferencia ${dif}`);
  });

  test("sin fecha de rodaje (o con una inválida) solo se propone el organismo y no se borra la fecha existente", () => {
    const e = L.v.entradaPorId("getafe");
    for (const fecha of [undefined, null, "", "mañana", "2027-13-45x"]) {
      const s = L.v.sugerirTramite(e, { fechaRodaje: fecha });
      assert.equal(s.fechaLimite, null);
      const cambios = L.v.cambiosDeSugerencia(s);
      assert.deepEqual(Object.keys(cambios), ["organismo"]);
      const previo = { organismo: "ayuntamiento", fechaLimite: "2027-02-01", estado: "presentado", expediente: "EXP-1" };
      const nuevo = L.tramite.conTramite(previo, cambios);
      assert.equal(nuevo.fechaLimite, "2027-02-01", "la fecha límite previa se conserva");
      assert.equal(nuevo.estado, "presentado", "el estado no se toca");
      assert.equal(nuevo.expediente, "EXP-1", "el expediente no se toca");
      assert.equal(nuevo.organismo, "otros");
    }
  });

  test("aplicar con fecha de rodaje fija organismo y fecha límite, y el gestor deriva permisoFecha", () => {
    const s = L.v.sugerirTramite(L.v.entradaPorId("madrid"), { fechaRodaje: "2027-05-18" });
    const tramite = L.tramite.conTramite({}, L.v.cambiosDeSugerencia(s));
    assert.equal(tramite.organismo, "ayuntamiento");
    assert.equal(tramite.fechaLimite, s.fechaLimite);
    const cambios = L.tramite.cambiosDeTramite(tramite, {});
    assert.equal(cambios.permisoFecha, s.fechaLimite);
  });
});

// ================================================================ Privacidad (código fuente)
function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = join(RAIZ, dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(join(dir, nombre)));
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(relative(RAIZ, ruta).replace(/\\/g, "/"));
  }
  return salida;
}

describe("Ventanilla de Permisos: solo equipo interno", () => {
  test("solo la importan el gestor de permisos, la hoja de jornada y el explorador (nunca cliente, dossier ni presentación)", () => {
    const permitidos = new Set([
      "app/components/VentanillaPermisos.tsx",
      "app/components/PermisoRodaje.tsx",
      "app/components/PlanJornada.tsx",
      "app/components/ExploradorLocalizaciones.tsx",
      "lib/ventanilla-permisos.ts",
    ]);
    const importadores = [...ficherosDe("app"), ...ficherosDe("lib")].filter((f) => /ventanilla-permisos|VentanillaPermisos/.test(fuente(f)));
    for (const f of importadores) assert.ok(permitidos.has(f), `${f} no debería conocer la Ventanilla`);
    for (const prohibido of ["lib/presentacion-cliente.ts", "lib/privacidad.ts", "lib/presentacion-servidor.ts", "app/components/DossierPresentacion.tsx", "app/components/DossierEditorial.tsx", "app/components/MapaLocalizacionesCliente.tsx"]) {
      assert.ok(!/ventanilla/i.test(fuente(prohibido)), prohibido);
    }
  });

  test("ninguna ruta de API ni acción del servidor expone la Ventanilla", () => {
    for (const f of [...ficherosDe("app/api"), ...ficherosDe("app/actions")]) assert.ok(!/ventanilla/i.test(fuente(f)), f);
  });

  test("en el explorador, el menú y el modal van detrás de ocultarInterno (vista=cliente e invitados)", () => {
    const s = fuente("app/components/ExploradorLocalizaciones.tsx");
    assert.ok(/\{modalVentanilla && !ocultarInterno &&/.test(s));
    const iMenu = s.indexOf("data-menu-ventanilla");
    assert.ok(iMenu > 0);
    const abre = s.lastIndexOf("{!ocultarInterno && (", iMenu);
    assert.ok(abre > 0 && s.slice(abre, iMenu).includes("Calculadora Logística"), "el elemento del menú comparte el bloque !ocultarInterno de la Calculadora");
    assert.ok(/const ocultarInterno = vistaCliente \|\| !puedeGestionarReal;/.test(s));
  });

  test("el gestor de permisos con su botón solo se monta fuera de la vista de cliente y la hoja de jornada lo oculta a invitados", () => {
    const s = fuente("app/components/ExploradorLocalizaciones.tsx");
    const i = s.indexOf("<PermisoRodaje");
    assert.ok(i > 0);
    const previo = s.slice(Math.max(0, i - 200), i);
    assert.ok(/\{!ocultarInterno && \(/.test(previo), "PermisoRodaje está dentro de !ocultarInterno");
    const j = fuente("app/components/PlanJornada.tsx");
    const k = j.indexOf("<BotonTramitarPermiso");
    assert.ok(k > 0);
    assert.ok(j.lastIndexOf("{!ocultarInterno && (() => {", k) > j.lastIndexOf("const conAviso", k) - 200, "el botón de la jornada está en el bloque !ocultarInterno");
  });

  test("los enlaces externos de la Ventanilla abren en pestaña nueva sin referrer ni opener", () => {
    const s = fuente("app/components/VentanillaPermisos.tsx");
    // Los enlaces mailto: (correo de contacto del servicio municipal) no abren una web externa.
    const anclas = (s.match(/<a\b[\s\S]*?<\/a>/g) ?? []).filter((ancla) => !/mailto:/.test(ancla));
    assert.ok(anclas.length >= 2);
    for (const a of anclas) {
      assert.ok(/target="_blank"/.test(a) && /rel="noopener noreferrer"/.test(a), a.slice(0, 80));
    }
  });
});

describe("registro: rutas del servidor", () => {
  test("las rutas y acciones que escriben comprueban el espacio de la sesión", () => {
    for (const f of [
      "app/actions/crearProyecto.ts", "app/actions/crearLocalizacion.ts", "app/actions/actualizarProyecto.ts", "app/actions/eliminarProyecto.ts",
      "app/actions/estadoLocalizacion.ts", "app/actions/fotosLocalizacion.ts", "app/actions/logisticaLocalizacion.ts",
      "app/api/localizaciones/[id]/route.ts", "app/api/supabase/localizaciones/route.ts", "app/api/supabase/proyectos/route.ts", "app/api/supabase/jornadas/route.ts",
    ]) {
      assert.ok(/lib\/espacio/.test(fuente(f)), `${f} no usa la política de espacios`);
    }
  });

  test("el registro responde igual exista o no el correo y no devuelve el error de Supabase", () => {
    const s = fuente("app/api/registro/route.ts");
    assert.ok(/MENSAJE_OK/.test(s));
    assert.ok(!/Response\.json\([^)]*error\.message/.test(s), "no devuelve al navegador mensajes de Supabase o de la base de datos");
    assert.ok(/web/.test(s), "campo trampa");
    assert.ok(/429/.test(s), "freno de intentos");
  });

  test("sync_schema.sql sigue siendo idempotente y sin cambios destructivos", () => {
    const s = fuente("supabase/sync_schema.sql").split("\n").filter((linea) => !linea.trim().startsWith("--")).join("\n");
    assert.ok(!/\bdrop\s+(table|column|schema)\b/i.test(s));
    for (const drop of s.match(/\bdrop\s+\w+[^;]*;/gi) ?? []) assert.ok(/if\s+exists/i.test(drop), `drop sin «if exists»: ${drop}`);
    assert.ok(!/\bdelete\s+from\b/i.test(s));
    assert.ok(!/\btruncate\b/i.test(s));
    assert.ok(!/create\s+policy/i.test(s), "no se añaden políticas RLS: las tablas siguen con RLS activado y sin políticas");
  });
});
