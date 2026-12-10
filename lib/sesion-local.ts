// Caducidad de la sesión en el dispositivo: cuándo deja de valer la copia local. Parte pura, compartida con el
// service worker (scripts/sw-fuente.js).

export const CLAVE_CADUCIDAD = "locamad-sesion-caduca";
export const CACHE_SESION = "locamad-sesion";
export const URL_MARCA_CADUCIDAD = "/__locamad-sesion-caduca";

/** ¿Ha pasado ya la hora anotada? Sin marca (o ilegible) no se da nada por caducado. */
export const sesionVencida = (caduca: unknown, ahora: number) => {
  const hasta = Number(caduca);
  return Number.isFinite(hasta) && hasta > 0 && ahora >= hasta;
};

/** «cerrada»: el servidor dice que no hay sesión; «desconocida»: no se ha podido preguntar (sin red o fallo). */
export type EstadoSesion = "activa" | "cerrada" | "desconocida";

/** Sin respuesta del servidor manda el reloj; con respuesta, manda el servidor (un reloj mal puesto no borra nada). */
export const sesionPerdida = (estado: EstadoSesion, vencidaPorReloj: boolean) => estado === "cerrada" || (estado === "desconocida" && vencidaPorReloj);
