// Datos propios de la Orden de Rodaje (Call Sheet) de una jornada: lo que no se deduce de las paradas. Viajan dentro de la
// propia jornada (campo `orden` del documento JSONB de public.hojas_jornada.paradas), sin cambiar el esquema de Supabase.
// INTERNO: planDeConsulta (lib/privacidad.ts) los quita para invitados y no existen en vista=cliente ni en el Dossier de cliente.
// Este módulo no importa lib/jornada.ts para que jornada.ts pueda leerlos sin dependencias circulares.

export const MAX_CONTACTOS_ORDEN = 12;
export const MAX_TEXTO_ORDEN = 200;
export const MAX_NOTAS_ORDEN = 1000;
export const MAX_DIAS_RODAJE = 999;

export interface ContactoOrden {
  id: string;
  nombre: string;
  /** Cargo o departamento: "Jefatura de producción", "Localizaciones", "1.er ayudante"… */
  rol: string;
  telefono: string;
}

export interface OrdenJornada {
  /** Productora; si está vacía se usa la de la configuración de documentos. */
  productora: string;
  /** Número del día de rodaje y total de jornadas previstas; null = el que sale del orden de las jornadas del proyecto. */
  numeroDia: number | null;
  totalDias: number | null;
  /** Convocatoria general del equipo ("HH:MM"). */
  convocatoriaGeneral: string | null;
  /** Punto de encuentro o base principal, en texto libre ("Parking de la calle X, junto al camión de producción"). */
  puntoEncuentro: string;
  /** Hospital o centro de urgencias de referencia más cercano. */
  hospital: string;
  hospitalDireccion: string;
  hospitalTelefono: string;
  contactos: ContactoOrden[];
  notas: string;
}

export const ORDEN_VACIA: OrdenJornada = {
  productora: "",
  numeroDia: null,
  totalDias: null,
  convocatoriaGeneral: null,
  puntoEncuentro: "",
  hospital: "",
  hospitalDireccion: "",
  hospitalTelefono: "",
  contactos: [],
  notas: "",
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[A-Za-z0-9_-]{1,100}$/;

const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
const texto = (valor: unknown, maximo: number) => (typeof valor === "string" ? valor.trim().slice(0, maximo) : "");
const dia = (valor: unknown) =>
  typeof valor === "number" && Number.isFinite(valor) && valor >= 1 ? Math.min(MAX_DIAS_RODAJE, Math.round(valor)) : null;

export const nuevoIdContactoOrden = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function leerContacto(bruto: unknown, indice: number): ContactoOrden | null {
  const c = objeto(bruto);
  const contacto: ContactoOrden = {
    id: typeof c.id === "string" && ID.test(c.id) ? c.id : `c-${indice}`,
    nombre: texto(c.nombre, MAX_TEXTO_ORDEN),
    rol: texto(c.rol, MAX_TEXTO_ORDEN),
    telefono: texto(c.telefono, 40),
  };
  return contacto.nombre || contacto.rol || contacto.telefono ? contacto : null;
}

/** Normaliza lo que venga de almacenamiento. Siempre devuelve una orden completa. */
export function leerOrden(bruto: unknown): OrdenJornada {
  const o = objeto(bruto);
  const vistos = new Set<string>();
  const contactos = (Array.isArray(o.contactos) ? o.contactos : [])
    .map(leerContacto)
    .filter((c): c is ContactoOrden => c !== null && !vistos.has(c.id) && Boolean(vistos.add(c.id)))
    .slice(0, MAX_CONTACTOS_ORDEN);
  return {
    productora: texto(o.productora, MAX_TEXTO_ORDEN),
    numeroDia: dia(o.numeroDia),
    totalDias: dia(o.totalDias),
    convocatoriaGeneral: typeof o.convocatoriaGeneral === "string" && HORA.test(o.convocatoriaGeneral) ? o.convocatoriaGeneral : null,
    puntoEncuentro: texto(o.puntoEncuentro, MAX_TEXTO_ORDEN),
    hospital: texto(o.hospital, MAX_TEXTO_ORDEN),
    hospitalDireccion: texto(o.hospitalDireccion, MAX_TEXTO_ORDEN),
    hospitalTelefono: texto(o.hospitalTelefono, 40),
    contactos,
    notas: texto(o.notas, MAX_NOTAS_ORDEN),
  };
}

/** ¿Hay algo escrito? Una orden vacía no se guarda en la jornada. */
export const ordenVacia = (orden: OrdenJornada) =>
  JSON.stringify(leerOrden(orden)) === JSON.stringify(ORDEN_VACIA);

/** Lectura para la jornada: undefined si no hay nada, para no engordar el documento ni cambiar jornadas sin Call Sheet. */
export function leerOrdenOpcional(bruto: unknown): OrdenJornada | undefined {
  if (bruto === undefined || bruto === null) return undefined;
  const orden = leerOrden(bruto);
  return ordenVacia(orden) ? undefined : orden;
}

export const nuevoContactoOrden = (): ContactoOrden => ({ id: nuevoIdContactoOrden(), nombre: "", rol: "", telefono: "" });
