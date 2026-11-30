// Columnas del Tablero de producción y reglas para mover una tarjeta entre ellas.
// "Pendiente de foto" NO es un estado de la base de datos (que solo admite PROPUESTA, PENDIENTE, APROBADA,
// DESCARTADA y CONTRATADA): es una columna automática con las propuestas que aún no tienen ninguna fotografía.

export type ColumnaTablero = "PROPUESTA" | "SIN_FOTO" | "PENDIENTE" | "APROBADA" | "DESCARTADA";
export type EstadoTablero = "PROPUESTA" | "PENDIENTE" | "APROBADA" | "DESCARTADA";

export const COLUMNAS_TABLERO: ReadonlyArray<{ id: ColumnaTablero; titulo: string; nota?: string }> = [
  { id: "PROPUESTA", titulo: "Propuesta" },
  { id: "SIN_FOTO", titulo: "Pendiente de foto", nota: "Automática: propuestas sin foto" },
  { id: "PENDIENTE", titulo: "En trámite" },
  { id: "APROBADA", titulo: "Aprobada" },
  { id: "DESCARTADA", titulo: "Descartada" },
];

export function columnaDe(estado: string, tieneFoto: boolean): ColumnaTablero {
  if (estado === "PENDIENTE" || estado === "DESCARTADA") return estado;
  if (estado === "APROBADA" || estado === "CONTRATADA") return "APROBADA";
  return tieneFoto ? "PROPUESTA" : "SIN_FOTO";
}

/** Qué ocurre al soltar una tarjeta en una columna: estado nuevo (o ninguno) y aviso para explicarlo. */
export function moverEnTablero(estado: string, tieneFoto: boolean, destino: ColumnaTablero): { estado: EstadoTablero | null; aviso: string | null } {
  if (columnaDe(estado, tieneFoto) === destino) return { estado: null, aviso: null };
  if (destino === "SIN_FOTO") {
    if (tieneFoto) return { estado: null, aviso: "«Pendiente de foto» se llena sola con las propuestas sin fotografía." };
    return { estado: "PROPUESTA", aviso: null };
  }
  if (destino === "PROPUESTA" && !tieneFoto) {
    return { estado: estado === "PROPUESTA" ? null : "PROPUESTA", aviso: "Queda en «Pendiente de foto» hasta que tenga una imagen." };
  }
  return { estado: destino, aviso: null };
}
