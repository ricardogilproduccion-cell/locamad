import "server-only";
import { createHmac } from "node:crypto";
import { clienteServicio } from "./supabase-servidor";
import { crearLimitador, type AlmacenAcceso, type RegistroAcceso } from "./limite-acceso";

const TABLA = "intentos_acceso";
const ESPERA_MS = 2000;

const secreto = () => process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET ?? "locamad-desarrollo";

/** Registros compartidos en Supabase (tabla intentos_acceso, ver supabase/sync_schema.sql). Si falta, no pasa nada. */
const almacenSupabase: AlmacenAcceso = {
  async leer(claves) {
    const supabase = clienteServicio();
    const salida = new Map<string, RegistroAcceso>();
    if (!supabase) return salida;
    const { data, error } = await supabase.from(TABLA).select("clave,fallos,bloqueado_hasta,ultimo").in("clave", claves).abortSignal(AbortSignal.timeout(ESPERA_MS));
    if (error) throw new Error(error.message);
    for (const fila of data ?? []) {
      salida.set(String(fila.clave), { fallos: Number(fila.fallos) || 0, bloqueadoHasta: Date.parse(String(fila.bloqueado_hasta ?? "")) || 0, ultimo: Date.parse(String(fila.ultimo ?? "")) || 0 });
    }
    return salida;
  },
  async guardar(registros) {
    const supabase = clienteServicio();
    if (!supabase) return;
    const filas = [...registros].map(([clave, r]) => ({ clave, fallos: r.fallos, bloqueado_hasta: r.bloqueadoHasta ? new Date(r.bloqueadoHasta).toISOString() : null, ultimo: new Date(r.ultimo).toISOString() }));
    const { error } = await supabase.from(TABLA).upsert(filas, { onConflict: "clave" }).abortSignal(AbortSignal.timeout(ESPERA_MS));
    if (error) throw new Error(error.message);
  },
  async borrar(claves) {
    const supabase = clienteServicio();
    if (!supabase) return;
    const { error } = await supabase.from(TABLA).delete().in("clave", claves).abortSignal(AbortSignal.timeout(ESPERA_MS));
    if (error) throw new Error(error.message);
  },
};

export const abrirIntentoDeAcceso = crearLimitador({
  almacen: almacenSupabase,
  huella: (texto) => createHmac("sha256", secreto()).update(texto).digest("hex"),
});
