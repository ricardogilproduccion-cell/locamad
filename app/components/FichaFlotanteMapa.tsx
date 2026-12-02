"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, Building2, CalendarPlus, ShieldAlert, Sun, X, Zap } from "lucide-react";
import ImagenSegura from "./ImagenSegura";

/**
 * Lo único que enseña la tarjeta flotante del mapa: nombre, tipo, distrito, foto, luz, potencia, base y zona.
 * Nada de tarifas, contactos, permisos ni notas internas, tampoco para quien no gestiona ni en la vista de cliente.
 */
export interface DatosFichaMapa {
  id: string;
  nombre: string;
  tipoEspacio: string;
  distritoBarrio?: string | null;
  fotoPortada?: string | null;
  potenciaKw?: number | null;
  luz?: string | null;
  baseProduccion?: boolean;
  /** Zona restringida en la que cae («ZBEDEP Distrito Centro», «ZBEDEP Plaza Elíptica»), si cae en alguna. */
  zona?: string | null;
  /** Etiqueta del estado en el proyecto (solo para quien gestiona). */
  estado?: { etiqueta: string; color: string } | null;
}

/** Acción de producción (solo para quien gestiona), por ejemplo «Enviar a jornada». */
export interface AccionFichaMapa {
  etiqueta: string;
  alPulsar: () => void;
}

export interface TextosFichaMapa {
  verFicha: string;
  cerrar: string;
  baseProd: string;
  permisoAcceso: string;
  sinFoto: string;
}

export default function FichaFlotanteMapa({ datos, textos, onVer, onCerrar, accion }: { datos: DatosFichaMapa; textos: TextosFichaMapa; onVer: () => void; onCerrar: () => void; accion?: AccionFichaMapa }) {
  const meta: Array<{ icono: ReactNode; texto: string }> = [];
  if (datos.luz) meta.push({ icono: <Sun aria-hidden="true" size={12} />, texto: datos.luz });
  if (typeof datos.potenciaKw === "number") meta.push({ icono: <Zap aria-hidden="true" size={12} />, texto: `${datos.potenciaKw} kW` });
  if (datos.baseProduccion) meta.push({ icono: <Building2 aria-hidden="true" size={12} />, texto: textos.baseProd });

  return (
    <article aria-label={datos.nombre} className="ficha-mapa" data-ficha-mapa={datos.id}>
      <div className="ficha-mapa-foto">
        {datos.fotoPortada ? (
          <ImagenSegura alt={`${datos.nombre}`} className="size-full object-cover" loading="lazy" src={datos.fotoPortada} />
        ) : (
          <span className="ficha-mapa-sin-foto">{textos.sinFoto}</span>
        )}
        <span aria-hidden="true" className="ficha-mapa-velo" />
        <button aria-label={textos.cerrar} className="ficha-mapa-cerrar" onClick={onCerrar} type="button">
          <X aria-hidden="true" size={14} />
        </button>
        {datos.estado && <span className={`ficha-mapa-estado ${datos.estado.color}`}>{datos.estado.etiqueta}</span>}
      </div>
      <div className="ficha-mapa-cuerpo">
        <p className="ficha-mapa-sobre">{[datos.distritoBarrio, datos.tipoEspacio].filter(Boolean).join(" · ")}</p>
        <h3 className="ficha-mapa-titulo">{datos.nombre}</h3>
        {meta.length > 0 && (
          <ul className="ficha-mapa-meta">
            {meta.map((m) => (
              <li key={m.texto}>
                {m.icono}
                {m.texto}
              </li>
            ))}
          </ul>
        )}
        {datos.zona && (
          <p className="ficha-mapa-zona" role="note">
            <ShieldAlert aria-hidden="true" size={13} /> {datos.zona} · {textos.permisoAcceso}
          </p>
        )}
        <div className="ficha-mapa-pie">
          <button className="ficha-mapa-ver" onClick={onVer} type="button">
            {textos.verFicha} <ArrowUpRight aria-hidden="true" size={14} />
          </button>
          {accion && (
            <button className="ficha-mapa-accion" onClick={accion.alPulsar} type="button">
              <CalendarPlus aria-hidden="true" size={13} /> {accion.etiqueta}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
