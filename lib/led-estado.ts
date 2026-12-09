// Indicadores LED de las tarjetas del catálogo: verde = confirmada, ámbar = en gestión o en valoración, azul = Cover Set / Plan B y
// rojo = ZBEDEP o zona restringida. Lógica pura, sin navegador, para poder verificarla con pruebas.
//
// PRIVACIDAD: el estado de la localización y el Cover Set son datos INTERNOS. Con `interno` apagado (vista=cliente, invitados sin
// permisos) solo puede salir el LED de zona restringida, que es información pública del lugar.

export type TonoLed = "verde" | "ambar" | "azul" | "rojo" | "gris";
export type IdLed = "estado" | "cover" | "zona";

export interface Led {
  id: IdLed;
  tono: TonoLed;
  etiqueta: string;
  /** Parpadeo suave: pide atención (pendiente de gestionar o restringido). */
  pulso: boolean;
}

export interface EntradaLed {
  /** Estado de la localización: PROPUESTA, PENDIENTE, APROBADA, CONTRATADA o DESCARTADA. */
  estado: string;
  esZbedepCentro: boolean;
  esZbe: boolean;
  /** Vínculos de Cover Set (solo se miran con `interno`). */
  cover?: { apta: boolean; planB: boolean; esPlanBDe: boolean } | null;
  /** Equipo interno: solo así salen el estado y el Cover Set. */
  interno: boolean;
}

/** LED de estado: etiqueta y tono por estado, o null si el estado no se reconoce. */
export function ledDeEstado(estado: string): Led | null {
  switch (estado) {
    case "APROBADA":
    case "CONTRATADA":
    case "CONFIRMADA":
      return { id: "estado", tono: "verde", etiqueta: "Confirmada", pulso: false };
    case "PENDIENTE":
    case "PERMISO_SOLICITADO":
    case "TRAMITANDO_PERMISO":
      return { id: "estado", tono: "ambar", etiqueta: "En gestión", pulso: true };
    case "PROPUESTA":
    case "EN_VALORACION":
    case "PRESELECCIONADA":
    case "SCOUTING":
      return { id: "estado", tono: "ambar", etiqueta: "En valoración", pulso: true };
    case "DESCARTADA":
      return { id: "estado", tono: "gris", etiqueta: "Descartada", pulso: false };
    default:
      return null;
  }
}

/** Los LED de una tarjeta, siempre en el mismo orden: estado, Cover Set, zona. */
export function ledsDeLocalizacion(e: EntradaLed): Led[] {
  const leds: Led[] = [];
  if (e.interno) {
    const estado = ledDeEstado(e.estado);
    if (estado) leds.push(estado);
    const c = e.cover;
    if (c && (c.apta || c.planB || c.esPlanBDe)) {
      leds.push({ id: "cover", tono: "azul", etiqueta: c.planB ? "Tiene Plan B" : c.esPlanBDe ? "Es Plan B de otra" : "Apta como Cover Set", pulso: false });
    }
  }
  if (e.esZbedepCentro) leds.push({ id: "zona", tono: "rojo", etiqueta: "ZBEDEP", pulso: true });
  else if (e.esZbe) leds.push({ id: "zona", tono: "rojo", etiqueta: "Zona restringida (ZBE)", pulso: true });
  return leds;
}
