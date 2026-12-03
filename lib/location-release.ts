// Borrador de acuerdo con la propiedad (Location Release): cesión temporal de un inmueble para rodaje.
// Funciones puras: las usan la vista previa, la copia de texto y el PDF. Es un BORRADOR orientativo, no asesoramiento jurídico.
// INTERNO: el contrato lleva tarifa, fianza y datos del propietario, así que solo se monta para el equipo de gestión.

import { clausulaSeguroRC, periodoRodaje, type ConfigProductora, type DocumentoRodaje, type ExtrasRodaje } from "./documentos-rodaje";

export type UnidadTarifaRelease = "jornada" | "hora" | "bloque" | "";

/** Datos de la ficha que alimentan el borrador (todos opcionales en origen: aquí ya vienen normalizados). */
export interface DatosRelease {
  localizacion: string;
  direccion: string;
  municipio: string;
  latitud: number;
  longitud: number;
  proyecto: string;
  productoraProyecto: string;
  propietario: string;
  propietarioRol: string;
  propietarioTelefono: string;
  propietarioEmail: string;
  tarifa: string;
  tarifaUnidad: UnidadTarifaRelease;
  tarifaMontaje: string;
  fianza: string;
  condicionesAcceso: string;
  fechaRodaje: string;
  jornadas: number;
  jornadasMontaje: number;
  horario: string;
}

/** Lo que se edita en el formulario del contrato. */
export interface ExtrasRelease {
  propietarioNombre: string;
  propietarioDni: string;
  propietarioDomicilio: string;
  propietarioContacto: string;
  fechaInicio: string;
  fechaFin: string;
  horario: string;
  tarifa: string;
  tarifaUnidad: UnidadTarifaRelease;
  tarifaMontaje: string;
  fianza: string;
  formaPago: string;
  condiciones: string;
  polizaRC: string;
  plazoDevolucionFianza: string;
  plazoCancelacion: string;
}

const UNIDAD: Record<Exclude<UnidadTarifaRelease, "">, string> = { jornada: "por jornada de rodaje", hora: "por hora", bloque: "por bloque horario" };

/** "1200" → "1.200 €"; un texto libre ("a convenir") se respeta; vacío → marcador a rellenar. */
export function importeTexto(valor: string, vacio = "(importe por acordar)"): string {
  const limpio = valor.trim();
  if (!limpio) return vacio;
  const numero = Number(limpio.replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (Number.isFinite(numero) && /^[\d\s.,]+€?$/.test(limpio)) {
    return `${numero.toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;
  }
  return limpio;
}

/** Fechas de la ficha → valores iniciales del formulario del contrato. */
export function extrasReleaseIniciales(datos: DatosRelease): ExtrasRelease {
  const inicio = datos.fechaRodaje || "";
  let fin = inicio;
  if (inicio && datos.jornadas > 1) {
    const d = new Date(`${inicio}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      d.setDate(d.getDate() + datos.jornadas - 1);
      fin = d.toISOString().slice(0, 10);
    }
  }
  return {
    propietarioNombre: datos.propietario,
    propietarioDni: "",
    propietarioDomicilio: "",
    propietarioContacto: [datos.propietarioTelefono, datos.propietarioEmail].filter(Boolean).join(" · "),
    fechaInicio: inicio,
    fechaFin: fin,
    horario: datos.horario || "",
    tarifa: datos.tarifa,
    tarifaUnidad: datos.tarifaUnidad,
    tarifaMontaje: datos.tarifaMontaje,
    fianza: datos.fianza,
    formaPago: "Transferencia bancaria en los 15 días siguientes a la recepción de la factura",
    condiciones: datos.condicionesAcceso,
    polizaRC: "",
    plazoDevolucionFianza: "15 días naturales",
    plazoCancelacion: "48 horas",
  };
}

const ORDINALES = ["PRIMERA", "SEGUNDA", "TERCERA", "CUARTA", "QUINTA", "SEXTA", "SÉPTIMA", "OCTAVA", "NOVENA", "DÉCIMA", "UNDÉCIMA", "DUODÉCIMA"] as const;

export function construirRelease(config: ConfigProductora, datos: DatosRelease, extras: ExtrasRelease): DocumentoRodaje {
  const productora = config.nombre.trim() || datos.productoraProyecto || "(productora)";
  const proyecto = config.titulo.trim() || datos.proyecto || "(título del proyecto)";
  const propietario = extras.propietarioNombre.trim() || "(nombre del propietario o razón social)";
  const direccion = datos.direccion || "(dirección del inmueble)";
  const periodoExtras: Pick<ExtrasRodaje, "fechaInicio" | "fechaFin"> = { fechaInicio: extras.fechaInicio, fechaFin: extras.fechaFin };
  const periodo = periodoRodaje({ ...periodoExtras, horario: "", secuencia: "", seguridad: "" });
  const horario = extras.horario.trim() || "(por confirmar)";
  const tarifa = importeTexto(extras.tarifa);
  const unidad = extras.tarifaUnidad ? UNIDAD[extras.tarifaUnidad] : "por jornada de rodaje";
  const fianza = extras.fianza.trim();
  const municipio = datos.municipio.trim() || "Madrid";

  const partes: Array<[string, string]> = [
    ["Productora (cesionaria)", `${productora}${config.cif.trim() ? ` · CIF ${config.cif.trim()}` : ""}`],
    ["Representada por", config.jefatura.trim() || "(responsable de localizaciones)"],
    ["Contacto de la productora", [config.telefono24h.trim(), config.email.trim()].filter(Boolean).join(" · ") || "(teléfono y email)"],
    ["Propiedad (cedente)", `${propietario}${extras.propietarioDni.trim() ? ` · DNI/CIF ${extras.propietarioDni.trim()}` : " · DNI/CIF (por completar)"}`],
    ["Domicilio de la propiedad", extras.propietarioDomicilio.trim() || "(domicilio a efectos de notificaciones)"],
    ["Contacto de la propiedad", extras.propietarioContacto.trim() || "(teléfono y email)"],
  ];

  const inmueble: Array<[string, string]> = [
    ["Localización", datos.localizacion || "(nombre de la localización)"],
    ["Dirección del inmueble", `${direccion}${datos.municipio ? `, ${datos.municipio}` : ""}`],
    ["Coordenadas GPS (WGS84)", Number.isFinite(datos.latitud) && Number.isFinite(datos.longitud) ? `${datos.latitud.toFixed(6)}, ${datos.longitud.toFixed(6)}` : "(sin coordenadas)"],
    ["Producción", `«${proyecto}»`],
  ];

  const montaje = datos.jornadasMontaje > 0 ? ` Se prevén ${datos.jornadasMontaje} jornada${datos.jornadasMontaje === 1 ? "" : "s"} de montaje y desmontaje${extras.tarifaMontaje.trim() ? `, a razón de ${importeTexto(extras.tarifaMontaje)}` : ""}.` : extras.tarifaMontaje.trim() ? ` Las jornadas de montaje y desmontaje se abonarán a ${importeTexto(extras.tarifaMontaje)}.` : "";

  const clausulas: string[] = [
    `Objeto. La Propiedad cede a la Productora, con carácter temporal, el uso del inmueble sito en ${direccion} para el montaje, rodaje y desmontaje de la producción «${proyecto}», incluidas las zonas de acceso y las que se acuerden por escrito para base de producción, y siempre dentro de las condiciones de esta cláusula y de las particulares que figuran más abajo.`,
    `Fechas y horarios. El uso se extenderá ${periodo}, en horario ${horario}. Cualquier ampliación de fechas u horario requerirá el acuerdo previo y por escrito de la Propiedad y se abonará en proporción a la tarifa pactada.`,
    `Contraprestación. La Productora abonará a la Propiedad ${tarifa} ${unidad}.${montaje} La forma de pago será: ${extras.formaPago.trim() || "(forma y plazo de pago)"}. Los importes se entienden sin impuestos, que se añadirán conforme a la legislación vigente.`,
    fianza
      ? `Fianza. La Productora depositará ${importeTexto(fianza)} en concepto de fianza antes del primer día de uso. Se devolverá en el plazo de ${extras.plazoDevolucionFianza.trim() || "15 días naturales"} desde el desmontaje y la comprobación conjunta del estado del inmueble, una vez deducido, en su caso, el importe de los daños no reparados.`
      : `Fianza. No se pacta fianza. Ello no exime a la Productora de reparar los daños que cause al inmueble.`,
    `Cuidado del inmueble. La Productora protegerá suelos, paredes, carpinterías y mobiliario durante todo el uso; no alterará ni retirará elementos del inmueble sin autorización escrita; documentará con fotografías el estado inicial y final del inmueble junto con la Propiedad; respetará las zonas excluidas del rodaje; mantendrá la limpieza, retirará residuos y equipos al terminar, y devolverá el inmueble en el mismo estado en que lo recibió. Respetará los horarios de descanso y las normas de convivencia del edificio y del vecindario.`,
    `Responsabilidad y seguro. La Productora responderá de los daños personales y materiales que cause su equipo o su actividad en el inmueble y en sus accesos. ${clausulaSeguroRC(extras.polizaRC).split("\n").join(" ")} La Propiedad declara ser titular del inmueble o tener facultades suficientes para cederlo, y que no existen cargas, arrendatarios u otros derechos que impidan el uso pactado. La Propiedad no responderá de los equipos y bienes de la Productora, salvo por su culpa o negligencia.`,
    `Cesión de derechos de imagen de la localización. La Propiedad autoriza a la Productora a captar imágenes y sonidos del inmueble, interior y exterior, y a reproducirlos, distribuirlos y comunicarlos públicamente como parte de la producción «${proyecto}» y de su promoción, en cualquier medio o soporte y en todo el mundo, durante el plazo de vigencia de los derechos sobre la obra, sin más contraprestación que la pactada en este acuerdo. La Productora podrá mostrar el inmueble tal cual es o caracterizado, y no estará obligada a mencionar su nombre ni su dirección. La Productora no utilizará la imagen del inmueble como marca ni de forma denigrante.`,
    `Cancelación y fuerza mayor. Si cualquiera de las partes cancela con menos de ${extras.plazoCancelacion.trim() || "48 horas"} de antelación a una jornada, abonará a la otra los gastos justificados que se le hayan ocasionado. Las causas de fuerza mayor o la meteorología adversa darán lugar a la reprogramación de la jornada, sin penalización, previo acuerdo de las partes.`,
    `Protección de datos. Cada parte tratará los datos personales de la otra únicamente para la ejecución de este acuerdo, conforme al Reglamento (UE) 2016/679 y a la normativa española de protección de datos.`,
    `Legislación y jurisdicción. Este acuerdo se rige por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales de ${municipio}, salvo que la norma imperativa disponga otro fuero.`,
  ];

  const particulares = extras.condiciones.trim();
  if (particulares) clausulas.push(`Condiciones particulares de acceso y uso. ${particulares}`);

  const secciones = [
    { titulo: "Reunidos", filas: partes },
    { titulo: "Inmueble y producción", filas: inmueble },
    {
      titulo: "Exponen",
      parrafos: [
        `Que la Productora desarrolla la producción audiovisual «${proyecto}» y necesita un inmueble para su rodaje, y que la Propiedad está dispuesta a cederlo para ese fin. Ambas partes se reconocen capacidad para obligarse y acuerdan las siguientes cláusulas.`,
      ],
    },
    { titulo: "Cláusulas", parrafos: clausulas.map((texto, indice) => `${ORDINALES[indice] ?? `${indice + 1}ª`}. ${texto}`) },
  ];

  return {
    titulo: "Acuerdo de cesión de localización (Location Release)",
    destinatario: `${datos.localizacion || "Localización"} · ${direccion}`,
    secciones,
    firma: "",
    lugar: `En ${municipio}, a ___ de ______________ de ______.`,
    firmas: ["Por la Productora", "Por la Propiedad"],
    pie: "Borrador orientativo generado por LocaMAD: revísalo con asesoría jurídica antes de firmarlo.",
  };
}
