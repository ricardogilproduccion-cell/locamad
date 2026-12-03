// Diagnóstico logístico automático de una localización (lo comparten la ficha y el Dossier PDF) y punto de referencia
// de producción. Usa las geometrías APROXIMADAS de las capas del mapa: sirve para planificar, no es información oficial.
import { evaluarNormativaMadrid, zonaVerdeEn } from "./madridNormativa";
import { detectarCondiciones, type DatosPlazo } from "./plazos-tramitacion";
import { esMadridCapital } from "./territorio";

export interface DatosEntorno extends DatosPlazo {
  latitud: number;
  longitud: number;
  direccion?: string | null;
  distritoBarrio?: string | null;
  municipio?: string | null;
  aparcamientoSer?: string | null;
  esZbe?: boolean;
}

export interface DiagnosticoEntorno {
  /** Municipio de Madrid (ZBEDEP, SER y ZBE solo aplican aquí). */
  enMadrid: boolean;
  municipio: string;
  zbedep: "Distrito Centro" | "Plaza Elíptica" | null;
  zbe: boolean;
  interiorM30: boolean;
  /** Etiqueta del aparcamiento regulado anotado en la ficha, si lo hay. */
  aparcamiento: string | null;
  /** Nombre del parque o zona verde en la que cae el punto. */
  parque: string | null;
  /** Marcado a mano como parque o patrimonio. */
  patrimonioManual: boolean;
  /** Solo lo sugiere el nombre o la categoría: hay que confirmarlo. */
  patrimonioPosible: boolean;
}

const ETIQUETA_APARCAMIENTO: Record<string, string> = {
  SER_AZUL: "SER azul",
  SER_VERDE: "SER verde",
  PROHIBIDO: "Aparcamiento prohibido",
};

export function diagnosticoEntorno(l: DatosEntorno, parqueManual?: boolean): DiagnosticoEntorno {
  const municipio = l.municipio?.trim() ?? "";
  // Comparación exacta: "Rivas-Vaciamadrid" no es el municipio de Madrid. Y si el mapa dice que la ficha está en otra comunidad
  // (Valladolid, Tenerife, Bilbao…), ZBEDEP, ZBE, SER y M-30 no se muestran aunque el municipio esté en blanco.
  const enMadrid = esMadridCapital({ municipio, direccion: l.direccion, latitud: l.latitud, longitud: l.longitud });
  const normativa = enMadrid ? evaluarNormativaMadrid(l.latitud, l.longitud, l.distritoBarrio ?? undefined, l.direccion ?? undefined) : null;
  const parque = zonaVerdeEn(l.latitud, l.longitud);
  return {
    enMadrid,
    municipio: municipio || "Madrid",
    zbedep: !normativa ? null : normativa.enZbedepCentro || l.esZbedepCentro ? "Distrito Centro" : normativa.enZbedepPlazaEliptica ? "Plaza Elíptica" : null,
    zbe: enMadrid && Boolean(l.esZbe),
    interiorM30: normativa?.enInteriorM30 ?? false,
    aparcamiento: ETIQUETA_APARCAMIENTO[l.aparcamientoSer ?? ""] ?? null,
    parque,
    patrimonioManual: parqueManual === true,
    patrimonioPosible: parqueManual === undefined && !parque && detectarCondiciones(l).parquePatrimonio,
  };
}

// ---------- Punto de referencia (base de producción, oficina…) ----------

export interface PuntoReferencia {
  nombre: string;
  latitud: number;
  longitud: number;
}

/** Lee del almacén local o de una copia los puntos de referencia (clave: id de proyecto o "todos"). */
export function leerReferencias(valor: unknown): Record<string, PuntoReferencia> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return {};
  const salida: Record<string, PuntoReferencia> = {};
  for (const [clave, bruto] of Object.entries(valor)) {
    const p = bruto as Partial<PuntoReferencia> | null;
    if (!p || typeof p.latitud !== "number" || typeof p.longitud !== "number") continue;
    if (Math.abs(p.latitud) > 90 || Math.abs(p.longitud) > 180) continue;
    salida[clave] = { nombre: typeof p.nombre === "string" && p.nombre.trim() ? p.nombre.slice(0, 80) : "Base de producción", latitud: p.latitud, longitud: p.longitud };
  }
  return salida;
}
