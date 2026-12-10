"use client";

import { useId, useState } from "react";
import { Check, Heart, MessageSquare, ThumbsDown, ThumbsUp } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { cambiarValoracion, fijarNombreRevisor, useEnvioValoracion, useNombreRevisor, type CanalValoracion } from "./useMisValoraciones";
import { ETIQUETAS_RAPIDAS, MAX_NOMBRE_REVISOR, MAX_NOTA_CLIENTE, VALORES_CLIENTE } from "@/lib/valoracion-cliente";
import { alternarReaccion } from "@/lib/mis-valoraciones";

// Selector de valoración para quien revisa (enlace de cliente, Lookbook o invitado de consulta). Solo conoce SU propia
// valoración: nunca recibe las de otras personas ni nada de la ficha. Cada cambio se guarda y se envía solo.

const ICONOS = { favorita: Heart, posible: ThumbsUp, descartada: ThumbsDown } as const;

const TEXTO_ESTADO = {
  local: "Guardada en este navegador. Producción aún no puede recibirla desde aquí.",
  pendiente: "Guardando…",
  enviando: "Guardando…",
  enviada: "Enviada a producción.",
} as const;

/** Qué ha pasado con mi valoración: enviada, pendiente, solo en este navegador o fallida (con reintento). */
export function EstadoEnvioValoracion({ canal, localizacionId, firmante = "", className }: { canal: CanalValoracion; localizacionId: string; firmante?: string; className: string }) {
  const { t } = useIdioma();
  const { estado, error, reintentar } = useEnvioValoracion(canal, localizacionId, firmante);
  return (
    <p aria-live="polite" className={className} data-estado={estado}>
      {estado === "error" ? (
        <>
          {t(error)}{" "}
          <button className="vc-reintentar" onClick={reintentar} type="button">
            {t("Reintentar")}
          </button>
        </>
      ) : estado === "vacia" ? (
        ""
      ) : (
        <>
          {estado === "enviada" && <Check aria-hidden="true" size={12} />} {t(TEXTO_ESTADO[estado])}
        </>
      )}
    </p>
  );
}

export default function SelectorValoracion({
  canal,
  localizacionId,
  nombre,
  compacto = false,
  firmante = "",
}: {
  canal: CanalValoracion;
  localizacionId: string;
  nombre: string;
  compacto?: boolean;
  /** Nombre por defecto de quien valora (el equipo con sesión). */
  firmante?: string;
}) {
  const { t } = useIdioma();
  const id = useId();
  const { entrada } = useEnvioValoracion(canal, localizacionId, firmante);
  const nombreGuardado = useNombreRevisor();
  const [abierto, setAbierto] = useState(false);
  const cambiar = (cambio: Parameters<typeof cambiarValoracion>[2]) => cambiarValoracion(canal, localizacionId, cambio, firmante);

  const hayComentario = Boolean(entrada.nota) || entrada.reacciones.length > 0;
  const detalle = abierto || (!compacto && Boolean(entrada.valor || hayComentario));

  return (
    <div className="vc locamad-no-print" data-compacto={compacto ? "true" : "false"} data-valoracion-cliente={localizacionId}>
      <div aria-label={`${t("Tu valoración de")} ${nombre}`} className="vc-opciones" role="group">
        {VALORES_CLIENTE.map((opcion) => {
          const Icono = ICONOS[opcion.id];
          const activa = entrada.valor === opcion.id;
          return (
            // Pulsar la ya marcada la quita.
            <button aria-pressed={activa} className="vc-opcion" data-valor={opcion.id} key={opcion.id} onClick={() => cambiar({ valor: activa ? "" : opcion.id })} type="button">
              <Icono aria-hidden="true" size={13} /> {t(compacto ? opcion.corta : opcion.etiqueta)}
            </button>
          );
        })}
        <button aria-expanded={detalle} className="vc-opcion vc-comentar" onClick={() => setAbierto(!detalle)} type="button">
          <MessageSquare aria-hidden="true" size={13} /> {t("Comentar")}
          {hayComentario && <span aria-hidden="true" className="vc-punto" />}
        </button>
      </div>

      {detalle && (
        <div className="vc-detalle">
          <div aria-label={t("Reacciones rápidas")} className="vc-reacciones" role="group">
            {ETIQUETAS_RAPIDAS.map((etiqueta) => (
              <button aria-pressed={entrada.reacciones.includes(etiqueta)} className="vc-reaccion" key={etiqueta} onClick={() => cambiar({ reacciones: alternarReaccion(entrada.reacciones, etiqueta) })} type="button">
                {t(etiqueta)}
              </button>
            ))}
          </div>
          <label htmlFor={`${id}-nota`}>
            {t("Nota creativa o visual (opcional)")}
            <textarea id={`${id}-nota`} maxLength={MAX_NOTA_CLIENTE} onChange={(evento) => cambiar({ nota: evento.target.value })} placeholder={t("Qué encaja o qué no: luz, textura, época, encuadre…")} rows={compacto ? 2 : 3} value={entrada.nota} />
          </label>
          <label htmlFor={`${id}-nombre`}>
            {t("Tu nombre (opcional)")}
            <input autoComplete="name" id={`${id}-nombre`} maxLength={MAX_NOMBRE_REVISOR} onChange={(evento) => fijarNombreRevisor(evento.target.value)} placeholder={firmante} type="text" value={nombreGuardado} />
          </label>
          <p className="vc-aviso-privacidad">{t("No incluyas datos personales ni económicos.")}</p>
        </div>
      )}

      <EstadoEnvioValoracion canal={canal} className="vc-aviso" firmante={firmante} localizacionId={localizacionId} />
    </div>
  );
}
