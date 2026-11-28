import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { clienteServicio } from "@/lib/supabase-servidor";
import { BUCKET_FOTOS, TABLA_JORNADAS, TABLA_LOCALIZACIONES, TABLA_PROYECTOS, supabaseConfigurado } from "@/lib/supabase";

/**
 * Comprobación de arranque: ¿existen las tablas (locations, projects, hojas_jornada) y el bucket de fotos?
 * Solo devuelve booleanos. Requiere sesión; si falta la clave de servicio, lo indica.
 */
export async function GET() {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión." }, { status: 401 });

  const configurado = supabaseConfigurado;
  const supabase = clienteServicio();
  if (!configurado || !supabase) return Response.json({ configurado, servicio: Boolean(supabase), tablas: {}, bucket: false });

  // Se piden columnas concretas y sin HEAD: una petición HEAD a una tabla inexistente no devuelve error.
  const existe = async (tabla: string, columnas: string) => {
    const { error } = await supabase.from(tabla).select(columnas).limit(1);
    return !error;
  };
  const [locations, projects, jornadas, bucket] = await Promise.all([
    existe(TABLA_LOCALIZACIONES, "id"),
    existe(TABLA_PROYECTOS, "id,location_ids,invited_members"),
    existe(TABLA_JORNADAS, "project_id,fecha,visita_min,paradas"),
    supabase.storage.getBucket(BUCKET_FOTOS).then(({ data, error }) => !error && Boolean(data)),
  ]);
  return Response.json({
    configurado: true,
    servicio: true,
    tablas: { [TABLA_LOCALIZACIONES]: locations, [TABLA_PROYECTOS]: projects, [TABLA_JORNADAS]: jornadas },
    bucket,
  });
}
