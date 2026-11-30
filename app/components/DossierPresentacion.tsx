"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { useIdioma } from "./IdiomaContexto";
import { etiquetaEpoca, horaDorada, zonaCompleta } from "./FichaPresentacion";
import { pieDe } from "@/lib/pies-foto";
import { fechaMadridIso } from "@/lib/plazos-tramitacion";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";

const MAX_INDICE = 24;
const FOTOS_POR_HOJA = 4;

const par = (n: number) => String(n).padStart(2, "0");

/** Vista previa e impresión (A4 apaisado) del dossier de cliente. Solo usa los datos de la presentación. */
export default function DossierPresentacion({
  titulo,
  localizaciones,
  onCerrar,
}: {
  titulo: string;
  localizaciones: LocalizacionPresentacion[];
  onCerrar: () => void;
}) {
  const { t, locale } = useIdioma();
  const contenedor = useRef<HTMLDivElement | null>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const alCerrarRef = useRef(onCerrar);
  const [escala, setEscala] = useState(1);
  const [preparando, setPreparando] = useState(false);

  useEffect(() => {
    alCerrarRef.current = onCerrar;
  });

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") alCerrarRef.current();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = desbordamiento;
      anterior?.focus?.();
    };
  }, []);

  // La hoja mide 297 mm (≈ 1123 px): se ajusta al ancho de la pantalla; en impresión no se aplica.
  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => setEscala(Math.min(1, Math.max(0.3, entrada.contentRect.width / 1123))));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const imprimir = async () => {
    setPreparando(true);
    const imagenes = Array.from(contenedor.current?.querySelectorAll("img") ?? []);
    // Una foto que no responde no debe bloquear la impresión.
    await Promise.race([
      Promise.all(imagenes.map((imagen) => imagen.decode().catch(() => undefined))),
      new Promise((resolver) => window.setTimeout(resolver, 8000)),
    ]);
    setPreparando(false);
    const tituloPrevio = document.title;
    document.title = `Dossier - ${titulo} - ${fechaMadridIso()}`;
    window.addEventListener("afterprint", () => (document.title = tituloPrevio), { once: true });
    window.print();
  };

  const fecha = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const zonas = new Set(localizaciones.map((l) => l.distrito || l.municipio)).size;

  return createPortal(
    <div aria-label={t("Vista previa del dossier")} aria-modal="true" className="locamad-dossier-modal pr-modal pr-modal-dossier" role="dialog">
      <div className="locamad-dossier-frame pr-dossier-marco">
        <div className="locamad-dossier-toolbar pr-dossier-barra">
          <p>
            {t("Vista previa del dossier")} · {localizaciones.length} {t("Localizaciones").toLocaleLowerCase(locale)}
          </p>
          <button className="pr-boton-principal" disabled={preparando} onClick={() => void imprimir()} type="button">
            <Printer aria-hidden="true" size={15} /> {t("Guardar PDF / Imprimir")}
          </button>
          <button aria-label={t("Cerrar vista previa")} className="pr-boton-redondo" onClick={onCerrar} ref={cerrarRef} type="button">
            <X aria-hidden="true" size={16} />
          </button>
        </div>

        <div className="locamad-dossier-scroll pr-dossier-hojas">
          <div className="dsr-contenedor" ref={contenedor}>
            <div className="dsr-raiz" data-tema="claro" style={{ zoom: escala }}>
              <section className="dsr-hoja dsr-portada">
                <div className="dsr-portada-marca">
                  <span>LOCAMAD</span>
                  <span>{fecha}</span>
                </div>
                <div className="dsr-portada-centro">
                  <p className="dsr-kicker">{t("DOSSIER DE LOCALIZACIONES · MADRID")}</p>
                  <h1>{titulo}</h1>
                  <span className="dsr-regla" />
                  <dl className="dsr-resumen">
                    <div>
                      <dt>{t("Localizaciones")}</dt>
                      <dd>{par(localizaciones.length)}</dd>
                    </div>
                    <div>
                      <dt>{t("Zonas")}</dt>
                      <dd>{par(zonas)}</dd>
                    </div>
                  </dl>
                </div>
                <ol className="dsr-indice">
                  {localizaciones.slice(0, MAX_INDICE).map((l, i) => (
                    <li key={l.id}>
                      <span>{par(i + 1)}</span>
                      {l.nombre}
                      <em>{l.distrito || l.municipio}</em>
                    </li>
                  ))}
                  {localizaciones.length > MAX_INDICE && <li>+{localizaciones.length - MAX_INDICE}</li>}
                </ol>
              </section>

              {localizaciones.map((l, indice) => {
                const [principal, ...resto] = l.fotos;
                const secundarias = resto.slice(0, FOTOS_POR_HOJA - 1);
                const pies = l.fotos.slice(0, FOTOS_POR_HOJA).flatMap((foto, i) => (pieDe(l.pies, foto) ? [{ n: i + 1, texto: pieDe(l.pies, foto) }] : []));
                const epoca = etiquetaEpoca(l);
                return (
                  <section className="dsr-hoja dsr-ficha" key={l.id}>
                    <header className="dsr-cab">
                      <span className="dsr-num">{par(indice + 1)}</span>
                      <div className="dsr-cab-texto">
                        <p className="dsr-kicker">{l.categoria}</p>
                        <h2>{l.nombre}</h2>
                        <p className="dsr-direccion">{zonaCompleta(l)}</p>
                      </div>
                    </header>

                    <div className="dsr-cuerpo">
                      <div className="dsr-visual" data-mosaico={secundarias.length > 0}>
                        <figure className="dsr-principal">
                          {principal ? (
                            <ImagenSegura alt={l.nombre} loading="eager" src={principal} />
                          ) : (
                            <div className="dsr-placeholder">
                              <span className="dsr-placeholder-cuadricula" />
                              <div className="dsr-placeholder-texto">
                                <p>{t("Pendiente de foto")}</p>
                              </div>
                            </div>
                          )}
                        </figure>
                        {secundarias.length > 0 && (
                          <div className="dsr-mosaico">
                            {secundarias.map((foto, i) => (
                              <ImagenSegura alt={`${l.nombre} ${i + 2}`} key={i} loading="eager" src={foto} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="dsr-tecnico">
                        <div className="dsr-caja">
                          <h3>{t("Luz y orientación")}</h3>
                          <dl className="dsr-datos">
                            <div>
                              <dt>{t("Fachada")}</dt>
                              <dd>{l.orientacion ? t(l.orientacion) : t("Sin confirmar")}</dd>
                            </div>
                            {l.luz && (
                              <div>
                                <dt>{t("Luz")}</dt>
                                <dd>{l.luz}</dd>
                              </div>
                            )}
                            <div className="dsr-ancho">
                              <dt>{t("Hora dorada (hoy)")}</dt>
                              <dd>{horaDorada(l.latitud, l.longitud)}</dd>
                            </div>
                          </dl>
                        </div>
                        <div className="dsr-caja">
                          <h3>{t("Espacio")}</h3>
                          <dl className="dsr-datos">
                            <div>
                              <dt>{t("Potencia eléctrica")}</dt>
                              <dd>{l.potenciaKw !== null ? `${l.potenciaKw} kW` : t("Sin confirmar")}</dd>
                            </div>
                            {l.ambito && (
                              <div>
                                <dt>{t("Ambiente")}</dt>
                                <dd>{t(l.ambito)}</dd>
                              </div>
                            )}
                            {epoca && (
                              <div>
                                <dt>{t("Época")}</dt>
                                <dd>{t(epoca)}</dd>
                              </div>
                            )}
                            {l.estilo && (
                              <div className="dsr-ancho">
                                <dt>{t("Estilo")}</dt>
                                <dd>{l.estilo}</dd>
                              </div>
                            )}
                          </dl>
                        </div>
                        {(l.parque || l.zbedep) && (
                          <div className="dsr-caja">
                            <h3>{t("Capas del entorno")}</h3>
                            <p className="dsr-insignias">
                              {l.parque && <span className="dsr-aviso">{t(l.parque)}</span>}
                              {l.zbedep && <span className="dsr-alerta">ZBEDEP {t(l.zbedep)}</span>}
                            </p>
                          </div>
                        )}
                        {(l.nota || pies.length > 0) && (
                          <div className="dsr-caja dsr-caja-notas">
                            {l.nota && (
                              <>
                                <h3>{t("Notas de dirección y arte")}</h3>
                                <p className="dsr-notas pr-dsr-nota">{l.nota}</p>
                              </>
                            )}
                            {pies.length > 0 && (
                              <>
                                <h3>{t("Fotografías")}</h3>
                                <ol className="pr-dsr-pies">
                                  {pies.map((pie) => (
                                    <li key={pie.n}>
                                      <span>{pie.n}</span> {pie.texto}
                                    </li>
                                  ))}
                                </ol>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <footer className="dsr-pie">
                      <span>LocaMAD · {titulo}</span>
                      <span>
                        {par(indice + 1)} / {par(localizaciones.length)}
                      </span>
                    </footer>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
