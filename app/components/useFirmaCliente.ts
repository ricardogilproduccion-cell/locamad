"use client";

// La firma del enlace de cliente la calcula el servidor y solo la entrega a quien gestiona el proyecto. Se pide en cuanto
// hay un proyecto elegido, no al pulsar «Copiar»: así el portapapeles se escribe dentro del mismo gesto.
import { useEffect, useState } from "react";

export function useFirmaCliente(proyectoId: string, activo = true): string {
  const [firmas, setFirmas] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!activo || !proyectoId) return;
    let vigente = true;
    fetch(`/api/valoracion/firma?proyecto=${encodeURIComponent(proyectoId)}`, { cache: "no-store" })
      .then((respuesta) => (respuesta.ok ? (respuesta.json() as Promise<{ firma?: unknown }>) : null))
      .then((cuerpo) => {
        const firma = cuerpo?.firma;
        if (vigente && typeof firma === "string") setFirmas((previas) => ({ ...previas, [proyectoId]: firma }));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [proyectoId, activo]);
  return firmas[proyectoId] ?? "";
}
