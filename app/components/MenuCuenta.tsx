"use client";

import { Check, LogOut, Moon, RefreshCw, UserRound } from "lucide-react";
import { useId, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { useIdioma } from "./IdiomaContexto";
import { useMenuFlotante } from "./MenuAcciones";

/** Estado de la sincronización tal y como lo enseñaba la pastilla de la cabecera (etiqueta y ayuda ya traducidas). */
export type SincronizacionCuenta = {
  /** ok: catálogo al día; trabajando: enviando o conectando; local: se guarda en este navegador; lectura: solo lectura. */
  estado: "ok" | "trabajando" | "local" | "lectura";
  etiqueta: string;
  ayuda: string;
  /** Solo con Supabase configurado. */
  reintentar?: () => void;
};

const iniciales = (nombre: string) =>
  nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toLocaleUpperCase("es"))
    .join("");

/**
 * Menú de cuenta de la barra de arriba: quién ha entrado, el estado de la sincronización (con Resincronizar), Sala Oscura,
 * el idioma y cerrar sesión. Con el menú cerrado, el punto del botón sigue enseñando la sincronización.
 */
export default function MenuCuenta({
  usuario,
  sincronizacion,
  oscuro,
  onTema,
  onCerrarSesion,
}: {
  /** Nombre y rol ya listo para leer; sin sesión, el menú solo ofrece el tema y el idioma. */
  usuario: { nombre: string; rol: string } | null;
  sincronizacion: SincronizacionCuenta | null;
  oscuro: boolean;
  onTema: (oscuro: boolean) => void;
  onCerrarSesion?: () => void;
}) {
  const { t, idioma, setIdioma } = useIdioma();
  const { abierto, posicion, boton, menu, cerrar, alternar, alTeclearMenu } = useMenuFlotante();
  const id = useId();
  const idResumen = useId();
  const nombre = t("Cuenta y preferencias");
  const trabajando = sincronizacion?.estado === "trabajando";

  // El menú va en un portal: lo que pasa dentro no debe subir hasta la cabecera.
  const aislar = (evento: SyntheticEvent) => evento.stopPropagation();

  return (
    <>
      <button
        aria-controls={abierto ? id : undefined}
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label={usuario ? `${nombre}: ${usuario.nombre}` : nombre}
        className="boton boton-secundario boton-icono relative"
        data-menu-cuenta=""
        onClick={() => alternar()}
        onKeyDown={(evento) => {
          if ((evento.key === "ArrowDown" || evento.key === "ArrowUp") && !abierto) {
            evento.preventDefault();
            alternar(true);
          }
        }}
        ref={boton}
        title={[usuario?.nombre ?? nombre, sincronizacion?.etiqueta].filter(Boolean).join(" · ")}
        type="button"
      >
        {usuario ? <span className="menu-cuenta-iniciales">{iniciales(usuario.nombre) || <UserRound aria-hidden="true" size={16} />}</span> : <UserRound aria-hidden="true" size={16} />}
        {sincronizacion && <span aria-hidden="true" className="menu-cuenta-punto" data-estado={sincronizacion.estado} />}
      </button>
      {sincronizacion && (
        <span aria-live="polite" className="sr-only" role="status">
          {sincronizacion.etiqueta}
        </span>
      )}
      {abierto &&
        createPortal(
          <div
            aria-describedby={usuario || sincronizacion ? idResumen : undefined}
            aria-label={nombre}
            className="menu-acciones menu-cuenta locamad-no-print"
            data-menu-cuenta-lista=""
            id={id}
            onClick={aislar}
            onKeyDown={alTeclearMenu}
            onPointerDown={aislar}
            ref={menu}
            role="menu"
            style={posicion}
          >
            {(usuario || sincronizacion) && (
              <div id={idResumen} role="none">
                {usuario && (
                  <div className="menu-cuenta-persona">
                    <span aria-hidden="true" className="menu-cuenta-avatar">
                      {iniciales(usuario.nombre) || <UserRound size={16} />}
                    </span>
                    <span className="min-w-0">
                      <span className="menu-cuenta-nombre">{usuario.nombre}</span>
                      <span className="menu-cuenta-rol">{usuario.rol}</span>
                    </span>
                  </div>
                )}
                {sincronizacion && (
                  <div className="menu-cuenta-estado" data-estado={sincronizacion.estado}>
                    <span aria-hidden="true" className="menu-cuenta-luz" />
                    <span className="min-w-0">
                      <span className="menu-cuenta-estado-texto">{sincronizacion.etiqueta}</span>
                      <span className="menu-cuenta-ayuda">{sincronizacion.ayuda}</span>
                    </span>
                  </div>
                )}
              </div>
            )}
            {sincronizacion?.reintentar && (
              <button className="menu-acciones-opcion" onClick={sincronizacion.reintentar} role="menuitem" tabIndex={-1} type="button">
                <RefreshCw aria-hidden="true" className={trabajando ? "animate-spin" : undefined} size={15} />
                <span className="min-w-0 flex-1 truncate">{t("Resincronizar")}</span>
              </button>
            )}
            {(usuario || sincronizacion) && <div className="menu-cuenta-separador" role="separator" />}
            <button aria-checked={oscuro} className="menu-acciones-opcion" onClick={() => onTema(!oscuro)} role="menuitemcheckbox" tabIndex={-1} type="button">
              <Moon aria-hidden="true" size={15} />
              <span className="min-w-0 flex-1 truncate">{t("Sala Oscura")}</span>
              <span aria-hidden="true" className="menu-cuenta-interruptor" />
            </button>
            <div className="menu-cuenta-separador" role="separator" />
            <div aria-label={t("Idioma")} role="group">
              <p aria-hidden="true" className="menu-cuenta-grupo">
                {t("Idioma")}
              </p>
              {(["es", "en"] as const).map((codigo) => (
                <button aria-checked={idioma === codigo} className="menu-acciones-opcion" key={codigo} lang={codigo} onClick={() => setIdioma(codigo)} role="menuitemradio" tabIndex={-1} type="button">
                  <span className="min-w-0 flex-1 truncate">{codigo === "es" ? "Español" : "English"}</span>
                  {idioma === codigo && <Check aria-hidden="true" size={15} />}
                </button>
              ))}
            </div>
            {onCerrarSesion && (
              <>
                <div className="menu-cuenta-separador" role="separator" />
                <button
                  className="menu-acciones-opcion"
                  onClick={() => {
                    cerrar(true);
                    onCerrarSesion();
                  }}
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                >
                  <LogOut aria-hidden="true" size={15} />
                  <span className="min-w-0 flex-1 truncate">{t("Cerrar sesión")}</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
