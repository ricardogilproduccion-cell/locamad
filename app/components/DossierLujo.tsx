"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import MapaSituacion from "./MapaSituacion";
import { etiquetaEpoca, horaDorada, zonaCompleta } from "./FichaPresentacion";
import { useIdioma } from "./IdiomaContexto";
import { urlGoogleMaps } from "@/lib/direccion";
import { pieDe } from "@/lib/pies-foto";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";

const FILAS_INDICE = 10;
const SECUNDARIAS = 3;

const par = (n: number) => String(n).padStart(2, "0");

interface PropiedadesDossierLujo {
  titulo: string;
  cliente?: string;
  localizaciones: readonly LocalizacionPresentacion[];
  tema?: "claro" | "oscuro";
  fecha?: Date;
  /** Ajuste de la vista previa al ancho de la pantalla (en impresión no se aplica). */
  escala?: number;
}

/** La hoja mide 297 mm (≈ 1123 px): en pantalla se reduce al ancho disponible; en impresión no se aplica. */
export function DossierLujoAjustado(propiedades: Omit<PropiedadesDossierLujo, "escala">) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => setEscala(Math.min(1, Math.max(0.25, entrada.contentRect.width / 1123))));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  return (
    <div className="dsr-contenedor" ref={contenedor}>
      <DossierLujo {...propiedades} escala={escala} />
    </div>
  );
}

/**
 * Dossier de presentación para Dirección y Cliente (A4 apaisado, listo para «Guardar como PDF»): portada con fotografía,
 * índice numerado con miniaturas y una lámina por localización con la fotografía a sangre, descripción editorial,
 * datos de luz y arte y mapa de situación. Solo recibe la ficha publicable (la lista blanca de la vista de cliente):
 * ni tarifas, ni contactos, ni direcciones, ni notas internas pueden llegar hasta aquí.
 */
export default function DossierLujo({ titulo, cliente = "", localizaciones, tema = "claro", fecha, escala = 1 }: PropiedadesDossierLujo) {
  const { t, locale } = useIdioma();
  const fechaLarga = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(fecha ?? new Date());
  const zonas = new Set(localizaciones.map((l) => l.distrito || l.municipio)).size;
  const portada = localizaciones.find((l) => l.fotos.length > 0)?.fotos[0] ?? null;
  const paginasIndice = Array.from({ length: Math.max(1, Math.ceil(localizaciones.length / FILAS_INDICE)) }, (_, i) =>
    localizaciones.slice(i * FILAS_INDICE, (i + 1) * FILAS_INDICE),
  );
  const tituloFinal = titulo.trim() || t("Localizaciones de rodaje");

  return (
    <div className="dsr-raiz dsl-raiz" data-formato="lujo" data-tema={tema} style={{ zoom: escala }}>
      {/* ---------- Portada ---------- */}
      <section className="dsr-hoja dsl-hoja dsl-portada">
        <div className="dsl-portada-foto">
          {portada ? <ImagenSegura alt="" loading="eager" src={portada} /> : <span aria-hidden="true" className="dsl-portada-vacia" />}
        </div>
        <div className="dsl-portada-panel">
          <div className="dsl-marca">
            <span>LOCAMAD</span>
            <span>Madrid</span>
          </div>
          <div>
            <p className="dsr-kicker">{t("DOSSIER DE LOCALIZACIONES · MADRID")}</p>
            <h1>{tituloFinal}</h1>
            {cliente.trim() && <p className="dsl-cliente">{cliente.trim()}</p>}
            <span className="dsr-regla" />
            <p className="dsl-fecha">{fechaLarga}</p>
          </div>
          <dl className="dsl-resumen">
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
      </section>

      {/* ---------- Índice numerado ---------- */}
      {paginasIndice.map((filas, pagina) => (
        <section className="dsr-hoja dsl-hoja dsl-indice" key={`indice-${pagina}`}>
          <header>
            <p className="dsr-kicker">{t("Índice")}</p>
            <h2>{tituloFinal}</h2>
          </header>
          <ol className="dsl-indice-lista" start={pagina * FILAS_INDICE + 1}>
            {filas.map((l, i) => (
              <li key={l.id}>
                <span className="dsl-indice-num">{par(pagina * FILAS_INDICE + i + 1)}</span>
                {l.fotos[0] ? <ImagenSegura alt="" loading="eager" src={l.fotos[0]} /> : <span aria-hidden="true" className="dsl-indice-hueco" />}
                <span className="dsl-indice-texto">
                  <strong>{l.nombre}</strong>
                  <em>{[zonaCompleta(l), l.categoria].filter(Boolean).join(" · ")}</em>
                </span>
              </li>
            ))}
          </ol>
          <footer className="dsl-pie dsl-pie-indice">
            <span>LocaMAD · {tituloFinal}</span>
            <span>
              {t("Índice")} {pagina + 1} / {paginasIndice.length}
            </span>
          </footer>
        </section>
      ))}

      {/* ---------- Una lámina por localización ---------- */}
      {localizaciones.map((l, indice) => {
        const [principal, ...resto] = l.fotos;
        const secundarias = resto.slice(0, SECUNDARIAS);
        const epoca = etiquetaEpoca(l);
        const etiquetas = [l.ambito ? t(l.ambito) : null, epoca ? t(epoca) : null, l.parque ? t(l.parque) : null, l.zbedep ? `ZBEDEP ${t(l.zbedep)}` : null].filter((e): e is string => Boolean(e));
        const pie = principal ? pieDe(l.pies, principal) : "";
        const ubicada = !l.sinUbicar && Number.isFinite(l.latitud) && Number.isFinite(l.longitud) && !(l.latitud === 0 && l.longitud === 0);
        return (
          <section className="dsr-hoja dsl-hoja dsl-ficha" data-id={l.id} key={l.id}>
            <div className="dsl-visual">
              <figure className="dsl-principal">
                {principal ? (
                  <ImagenSegura alt={pie || l.nombre} loading="eager" src={principal} />
                ) : (
                  <div className="dsr-placeholder">
                    <span className="dsr-placeholder-cuadricula" />
                    <div className="dsr-placeholder-texto">
                      <p>{t("Pendiente de foto")}</p>
                    </div>
                  </div>
                )}
                {pie && <figcaption>{pie}</figcaption>}
              </figure>
              {secundarias.length > 0 && (
                <div className="dsl-tira" style={{ ["--n" as string]: secundarias.length }}>
                  {secundarias.map((foto, i) => (
                    <ImagenSegura alt={pieDe(l.pies, foto) || `${l.nombre} ${i + 2}`} key={`${i}-${foto.slice(-24)}`} loading="eager" src={foto} />
                  ))}
                </div>
              )}
            </div>

            <div className="dsl-texto">
              <header>
                <span className="dsl-num">{par(indice + 1)}</span>
                <p className="dsr-kicker">{[l.categoria, l.estilo].filter(Boolean).join(" · ")}</p>
                <h2>{l.nombre}</h2>
                <p className="dsl-zona">{zonaCompleta(l)}</p>
              </header>

              {l.nota && <p className="dsl-nota">{l.nota}</p>}

              <dl className="dsl-datos">
                <div>
                  <dt>{t("Fachada")}</dt>
                  <dd>{l.orientacion ? t(l.orientacion) : t("Sin confirmar")}</dd>
                </div>
                <div>
                  <dt>{t("Potencia eléctrica")}</dt>
                  <dd>{l.potenciaKw !== null ? `${l.potenciaKw} kW` : t("Sin confirmar")}</dd>
                </div>
                {l.luz && (
                  <div className="dsl-ancho">
                    <dt>{t("Luz")}</dt>
                    <dd>{l.luz}</dd>
                  </div>
                )}
                {ubicada && (
                  <div className="dsl-ancho">
                    <dt>{t("Hora dorada (hoy)")}</dt>
                    <dd>{horaDorada(l.latitud, l.longitud)}</dd>
                  </div>
                )}
              </dl>

              {etiquetas.length > 0 && (
                <ul className="dsl-etiquetas">
                  {etiquetas.map((etiqueta) => (
                    <li key={etiqueta}>{etiqueta}</li>
                  ))}
                </ul>
              )}

              <div className="dsl-situacion">
                {ubicada ? (
                  <>
                    <MapaSituacion etiqueta={`${t("Mapa de situación")}: ${l.nombre}`} latitud={l.latitud} longitud={l.longitud} />
                    <a className="dsl-enlace" href={urlGoogleMaps({ latitud: l.latitud, longitud: l.longitud })} rel="noreferrer" target="_blank">
                      {t("Abrir en Google Maps")} <ExternalLink aria-hidden="true" size={9} />
                    </a>
                  </>
                ) : (
                  <p className="dsl-sin-mapa">{t("Pendiente de ubicar en el mapa")}</p>
                )}
              </div>
            </div>

            <footer className="dsl-pie">
              <span>LocaMAD · {tituloFinal}</span>
              <span>
                {par(indice + 1)} / {par(localizaciones.length)}
              </span>
            </footer>
          </section>
        );
      })}
    </div>
  );
}
