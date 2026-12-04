// Pase operativo instantáneo: mensaje corto y limpio, en el formato de WhatsApp (negritas con asteriscos), para mandar al equipo
// técnico antes de ir a un set: nombre, dirección, enlace de Google Maps, coordenadas GPS, hora de convocatoria, potencia,
// gálibo, Basecamp y camiones (si hay croquis), y avisos de ZBEDEP y acceso.
// Por seguridad NO lleva tarifas, fianzas, contratos, permisos ni datos de la propiedad. El contacto operativo de set solo se
// añade si se pide expresamente. INTERNO: es un documento de producción; el llamador no lo ofrece a invitados ni en vista de cliente.
import { diagnosticoEntorno } from "./entorno-rodaje";
import { etiquetaSubtipo, etiquetaTipo, type PuntoCroquis } from "./croquis-logistico";

export interface LugarPase {
  nombre: string;
  direccion: string;
  distrito?: string;
  municipio?: string;
  latitud: number;
  longitud: number;
  esZbedepCentro?: boolean;
  aparcamientoSer?: string | null;
  parquePatrimonio?: boolean;
}

export interface DatosPase {
  lugar: LugarPase;
  proyecto?: string;
  /** YYYY-MM-DD */
  fecha?: string;
  /** "HH:MM" */
  convocatoria?: string | null;
  galiboM: number | null;
  potenciaKw: number | null;
  /** Puntos del croquis logístico (Basecamp, camiones, reserva y cortes). */
  puntos?: readonly PuntoCroquis[];
  cargaDescarga?: string;
  baseProd?: string;
  acceso?: string;
  /** Contacto operativo de set: solo sale con `incluirContacto`. */
  contacto?: { nombre: string; telefono: string };
}

export interface OpcionesPase {
  incluirContacto?: boolean;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const coma = (valor: number) => String(Math.round(valor * 100) / 100).replace(".", ",");
const coordenadasValidas = (lugar: Pick<LugarPase, "latitud" | "longitud">) =>
  Number.isFinite(lugar.latitud) && Number.isFinite(lugar.longitud) && !(lugar.latitud === 0 && lugar.longitud === 0);

/** Enlace directo de Google Maps a unas coordenadas. */
export const enlaceMapas = (latitud: number, longitud: number) => `https://www.google.com/maps/search/?api=1&query=${latitud.toFixed(6)},${longitud.toFixed(6)}`;

const fechaLarga = (fecha: string) => {
  const d = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

/** Texto de una sola línea: sin saltos ni asteriscos que rompan el formato de WhatsApp. */
const limpio = (texto: string) => texto.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();

/** Avisos de acceso que el equipo debe conocer antes de llegar (ZBEDEP, zona SER, parque o patrimonio). */
export function avisosAccesoPase(lugar: LugarPase): string[] {
  const entorno = diagnosticoEntorno(
    {
      nombre: lugar.nombre,
      tipoEspacio: "",
      direccion: lugar.direccion,
      municipio: lugar.municipio ?? "",
      distritoBarrio: lugar.distrito ?? null,
      latitud: lugar.latitud,
      longitud: lugar.longitud,
      esZbedepCentro: lugar.esZbedepCentro ?? false,
      esZbe: false,
      aparcamientoSer: lugar.aparcamientoSer ?? null,
      afeccionTrafico: null,
    },
    lugar.parquePatrimonio,
  );
  const avisos: string[] = [];
  if (entorno.zbedep || lugar.esZbedepCentro) avisos.push(`ZBEDEP ${entorno.zbedep ?? "Distrito Centro"}: gestionar el acceso de los vehículos antes de entrar.`);
  if (entorno.interiorM30 || entorno.aparcamiento) avisos.push(entorno.aparcamiento ?? "Zona SER (interior M-30): aparcamiento regulado.");
  if (entorno.parque || entorno.patrimonioManual) avisos.push(`${entorno.parque ?? "Parque / patrimonio histórico"}: requiere autorización específica.`);
  return avisos;
}

/** Mensaje listo para pegar en WhatsApp. */
export function textoPaseOperativo(datos: DatosPase, opciones: OpcionesPase = {}): string {
  const { lugar } = datos;
  const lineas: string[] = [`*PASE OPERATIVO · ${limpio(lugar.nombre) || "Localización"}*`];
  const cabecera = [datos.proyecto ? limpio(datos.proyecto) : "", datos.fecha ? fechaLarga(datos.fecha) : ""].filter(Boolean).join(" · ");
  if (cabecera) lineas.push(cabecera);
  lineas.push("");

  const zona = [lugar.distrito, lugar.municipio].map((v) => (v ?? "").trim()).filter(Boolean).filter((v, i, todos) => todos.indexOf(v) === i).join(", ");
  lineas.push(`*Dirección:* ${limpio(lugar.direccion)}${zona ? ` (${limpio(zona)})` : ""}`);
  if (coordenadasValidas(lugar)) {
    lineas.push(`*Google Maps:* ${enlaceMapas(lugar.latitud, lugar.longitud)}`);
    lineas.push(`*GPS:* ${lugar.latitud.toFixed(6)}, ${lugar.longitud.toFixed(6)}`);
  }
  lineas.push(`*Convocatoria:* ${datos.convocatoria && HORA.test(datos.convocatoria) ? datos.convocatoria : "por confirmar"}`);

  const tecnico = [datos.potenciaKw !== null ? `Potencia ${coma(datos.potenciaKw)} kW` : "Potencia sin confirmar", datos.galiboM !== null ? `Gálibo ${coma(datos.galiboM)} m` : "Gálibo sin medir"];
  lineas.push(`*Datos técnicos:* ${tecnico.join(" · ")}`);

  const puntos = datos.puntos ?? [];
  const base = puntos.filter((p) => p.tipo === "base");
  const camiones = puntos.filter((p) => p.tipo === "camiones");
  const reservas = puntos.filter((p) => p.tipo === "reserva");
  const cortes = puntos.filter((p) => p.tipo === "corte");
  const logistica: string[] = [];
  const conEnlace = (p: PuntoCroquis, rotulo: string) => {
    const detalle = [p.metros ? `${coma(p.metros)} m` : "", limpio(p.nota)].filter(Boolean).join(", ");
    return `- ${rotulo}${detalle ? ` (${detalle})` : ""}: ${enlaceMapas(p.latitud, p.longitud)}`;
  };
  for (const p of base) logistica.push(conEnlace(p, "Basecamp"));
  for (const p of camiones) logistica.push(conEnlace(p, `Camiones${p.subtipo ? ` ${etiquetaSubtipo(p.subtipo).toLowerCase()}` : ""}`));
  for (const p of reservas) logistica.push(conEnlace(p, etiquetaTipo("reserva").split(" / ")[0]));
  for (const p of cortes) logistica.push(conEnlace(p, "Corte / control de acceso"));
  if (logistica.length === 0 && datos.baseProd?.trim()) logistica.push(`- Basecamp: ${limpio(datos.baseProd)}`);
  else if (logistica.length > 0 && base.length === 0 && datos.baseProd?.trim()) logistica.unshift(`- Basecamp: ${limpio(datos.baseProd)}`);
  if (datos.cargaDescarga?.trim()) logistica.push(`- Carga y descarga: ${limpio(datos.cargaDescarga)}`);
  if (logistica.length > 0) lineas.push("", "*Basecamp y camiones*", ...logistica);

  const avisos = avisosAccesoPase(lugar);
  if (datos.acceso?.trim()) avisos.push(`Acceso y estacionamiento: ${limpio(datos.acceso)}`);
  if (avisos.length > 0) lineas.push("", "*Avisos de acceso*", ...avisos.map((a) => `- ${a}`));

  if (opciones.incluirContacto && datos.contacto && (datos.contacto.nombre.trim() || datos.contacto.telefono.trim())) {
    lineas.push("", `*Contacto en set:* ${[limpio(datos.contacto.nombre), limpio(datos.contacto.telefono)].filter(Boolean).join(" · ")}`);
  }
  return lineas.join("\n");
}
