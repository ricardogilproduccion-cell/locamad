// Cómo se escribe y se conserva en el servidor la valoración del cliente (locations.extra.clienteFeedback): la crea solo
// app/api/valoracion; al sincronizar, el equipo no puede inventarla ni borrarla. Lógica pura, sin acceso a datos.
import type { FilaLocation } from "./supabase-mapeo";
import { fusionarHistorial, leerHistorial, registrarEntrada, type EntradaHistorial } from "./historial-ficha";
import { VALORES_CLIENTE, conValoracion, leerValoraciones, valoracionVacia, type PeticionValoracion, type ValoracionCliente } from "./valoracion-cliente";

/** Las valoraciones no pueden desplazar el historial del equipo: como mucho estas entradas suyas. */
export const MAX_HISTORIAL_CLIENTE = 8;

const objeto = (valor: unknown): Record<string, unknown> => (typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {});

const esDeCliente = (entrada: EntradaHistorial) => entrada.tipo === "cliente";

/** El historial con a lo sumo MAX_HISTORIAL_CLIENTE entradas de cliente (las del equipo no se tocan). */
function acotarCliente(historial: EntradaHistorial[]): EntradaHistorial[] {
  const sobran = historial.filter(esDeCliente).length - MAX_HISTORIAL_CLIENTE;
  if (sobran <= 0) return historial;
  let quitadas = 0;
  return historial.filter((entrada) => !esDeCliente(entrada) || (quitadas += 1) > sobran);
}

/**
 * El `extra` de una fila tras recibir una valoración: solo cambian clienteFeedback y el historial (donde se anota quién
 * valoró y qué, sin copiar la nota). Todo lo demás queda como estaba.
 */
export function extraConValoracion(extra: unknown, peticion: PeticionValoracion, ahora: Date): Record<string, unknown> {
  const base = objeto(extra);
  const gestion = objeto(base.gestion);
  const nueva: ValoracionCliente = { proyecto: peticion.proyecto, revisor: peticion.revisor, valor: peticion.valor, t: ahora.toISOString() };
  if (peticion.nombre) nueva.nombre = peticion.nombre;
  if (peticion.nota) nueva.nota = peticion.nota;
  if (peticion.reacciones.length > 0) nueva.reacciones = peticion.reacciones;
  const corta = valoracionVacia(nueva) ? "retirada" : (VALORES_CLIENTE.find((v) => v.id === peticion.valor)?.corta ?? "comentario");
  const historial = registrarEntrada(gestion.historial, { tipo: "cliente", texto: `Valoración de ${peticion.nombre || "cliente / dirección"}: ${corta}`, campo: `cliente:${peticion.revisor}`.slice(0, 40) }, { ahora });
  return { ...base, clienteFeedback: conValoracion(base.clienteFeedback, nueva), gestion: { ...gestion, historial: acotarCliente(historial) } };
}

/**
 * Al guardar el equipo: las valoraciones y sus entradas de historial salen SIEMPRE de lo que ya había en el servidor.
 * Lo que traiga la petición se descarta (no se puede inventar ni borrar una valoración del cliente).
 */
export function conservarValoracion(nueva: FilaLocation, guardada: { extra?: unknown } | undefined): FilaLocation {
  const extra = { ...objeto(nueva.extra) };
  delete extra.clienteFeedback;
  delete extra.soloFeedback;
  const gestion = { ...objeto(extra.gestion) };
  delete gestion.clienteFeedback;

  const previo = objeto(guardada?.extra);
  const delServidor = leerHistorial(objeto(previo.gestion).historial).filter(esDeCliente);
  const delEquipo = leerHistorial(gestion.historial).filter((entrada) => !esDeCliente(entrada));
  const historial = fusionarHistorial(delEquipo, delServidor);
  if (historial.length > 0) gestion.historial = historial;
  else delete gestion.historial;

  const valoraciones = leerValoraciones(previo.clienteFeedback);
  if (valoraciones.length > 0) extra.clienteFeedback = valoraciones;
  if (extra.gestion !== undefined || Object.keys(gestion).length > 0) extra.gestion = gestion;
  return { ...nueva, extra };
}

/** Historial local al recibir la fila: las entradas de cliente son las del servidor (que agrupa las ráfagas). */
export function historialDesdeServidor(local: unknown, remoto: unknown): EntradaHistorial[] {
  return fusionarHistorial(
    leerHistorial(local).filter((entrada) => !esDeCliente(entrada)),
    remoto,
  );
}

// ---------- Fila para localizaciones que no estaban en Supabase ----------

/** La «portadora» de una localización que solo está en la base principal: guarda la valoración y nada más de la ficha. */
export function filaPortadora(datos: { id: string; nombre: string; latitud: number; longitud: number }, extra: Record<string, unknown>): FilaLocation {
  return {
    id: datos.id,
    title: datos.nombre.slice(0, 200) || "Localización",
    category: null,
    district: null,
    address: null,
    municipality: null,
    lat: Number.isFinite(datos.latitud) ? datos.latitud : 40.4168,
    lng: Number.isFinite(datos.longitud) ? datos.longitud : -3.7038,
    status: "PROPUESTA",
    project_id: null,
    power_kw: null,
    clearance_m: null,
    has_basecamp: false,
    has_water: false,
    verification_status: "estimado",
    zbedep: false,
    photos: [],
    checklist: [],
    notes: null,
    extra: { ...extra, soloFeedback: true },
  };
}
