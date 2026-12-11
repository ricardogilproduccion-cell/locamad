// Sala de Proyección / Pase de Reunión: lo que se enseña en la pared delante de dirección, arte o la propiedad. Es otra
// LISTA BLANCA encima de la de la vista de cliente: cada campo se copia a mano. No hay contactos, tarifas, permisos,
// expedientes, notas internas ni comentarios escritos.
import type { LocalizacionPresentacion } from "./presentacion-cliente";
import { leerValoraciones } from "./valoracion-cliente";

const ETIQUETA_ESTADO: Record<string, string> = { PROPUESTA: "Propuesta", PENDIENTE: "En gestión", APROBADA: "Aprobada", CONTRATADA: "Contratada", DESCARTADA: "Descartada" };

export interface DiapositivaSala {
  id: string;
  nombre: string;
  categoria: string;
  estilo: string | null;
  distrito: string | null;
  municipio: string;
  orientacion: string | null;
  luz: string | null;
  nota: string | null;
  fotos: string[];
  pies: LocalizacionPresentacion["pies"];
  /** Estado de la localización ("Aprobada"…). */
  estado: string;
  /** Recuento de lo que han marcado cliente y dirección; solo valores y reacciones fijas, nunca texto libre. */
  valoracion: { favorita: number; posible: number; descartada: number; reacciones: string[] };
}

/** `ficha` ya viene depurada por construirPresentacion; `valoraciones` es gestion.clienteFeedback. */
export function diapositivaSala(ficha: LocalizacionPresentacion, estado: string, valoraciones: unknown, proyectoId: string): DiapositivaSala {
  const lista = leerValoraciones(valoraciones).filter((v) => proyectoId === "todos" || v.proyecto === proyectoId);
  const cuantas = (valor: string) => lista.filter((v) => v.valor === valor).length;
  return {
    id: ficha.id,
    nombre: ficha.nombre,
    categoria: ficha.categoria,
    estilo: ficha.estilo,
    distrito: ficha.distrito,
    municipio: ficha.municipio,
    orientacion: ficha.orientacion,
    luz: ficha.luz,
    nota: ficha.nota,
    fotos: [...ficha.fotos],
    pies: ficha.pies,
    estado: ETIQUETA_ESTADO[estado] ?? "Propuesta",
    valoracion: {
      favorita: cuantas("favorita"),
      posible: cuantas("posible"),
      descartada: cuantas("descartada"),
      reacciones: [...new Set(lista.flatMap((v) => v.reacciones ?? []))].slice(0, 6),
    },
  };
}
