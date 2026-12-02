export function puedeGestionarLocalizaciones(rol?: string | null) {
  return rol === "ADMIN" || rol === "PRODUCCION" || rol === "LOCALIZACIONES";
}

/** Asistente IA con clave propia: los roles de gestión (nunca invitados, consulta ni vista de cliente). */
export function puedeUsarIA(rol?: string | null) {
  return puedeGestionarLocalizaciones(rol);
}

export function nombreRol(rol?: string | null) {
  switch (rol) {
    case "ADMIN":
      return "Administración";
    case "PRODUCCION":
      return "Producción";
    case "LOCALIZACIONES":
      return "Localizaciones";
    case "INVITADO":
      return "Invitado · solo consulta";
    default:
      return "Solo consulta";
  }
}
