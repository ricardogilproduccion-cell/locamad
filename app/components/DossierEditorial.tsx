"use client";

import { useEffect, useRef, useState } from "react";
import ImagenSegura from "./ImagenSegura";
import * as SunCalc from "suncalc";
import { CHECKLIST_SCOUTING, NIVELES_VERIFICACION, checklistMarcada, nivelVerificacion, type GestionLocalizacion } from "@/lib/gestion-localizacion";
import { urlGoogleMaps, urlStreetView } from "@/lib/direccion";
import { diagnosticoEntorno } from "@/lib/entorno-rodaje";
import { ORIENTACIONES } from "@/lib/luz-solar";
import { DIAS_PLAZO, ETIQUETA_MOTIVO, calcularPlazo, fechaMadridIso, motivoPlazo } from "@/lib/plazos-tramitacion";
import type { Localizacion } from "./ExploradorLocalizaciones";
import { esPlaceholder } from "./imagenesLocalizacion";
import { resolverSunTrack } from "./SunTrack";
import { useIdioma } from "./IdiomaContexto";

export type TemaDossier = "claro" | "oscuro";
export type AlcanceDossier = "visibles" | "proyecto" | "finalistas" | "seleccion";

const ETIQUETA_ALCANCE: Record<AlcanceDossier, string> = {
  visibles: "Localizaciones visibles",
  proyecto: "Todas las del proyecto",
  finalistas: "Solo finalistas / aprobadas",
  seleccion: "Selección manual",
};

interface Props {
  localizaciones: Localizacion[];
  gestion: Record<string, Partial<GestionLocalizacion>>;
  notasJefatura: Record<string, string>;
  /** Sin estados de producción ni notas internas. */
  ocultarInterno?: boolean;
  /** Localizaciones con el permiso ya resuelto (solo equipo interno): en ellas no se pide presentar nada. */
  permisosResueltos?: Record<string, "concedido" | "denegado">;
  titulo: string;
  cliente: string;
  tema: TemaDossier;
  /** Metadatos del proyecto para la portada. */
  proyecto?: { estado?: string | null; epoca?: string | null; tipo?: string | null; notas?: string | null } | null;
  /** Qué incluye el dossier (se muestra en la portada). */
  alcance?: AlcanceDossier;
}

const ETIQUETA_ESTADO_PROYECTO: Record<string, string> = {
  ACTIVO: "Activo",
  PREPARACION: "Preparación",
  RODAJE: "Rodaje",
  POSTPRODUCCION: "Postproducción",
  CERRADO: "Cerrado",
};

const FILAS_INDICE = 14;

const par = (n: number) => String(n).padStart(2, "0");


const ETIQUETA_ESTADO: Record<string, string> = {
  PROPUESTA: "Propuesta",
  PENDIENTE: "En gestión",
  APROBADA: "Aprobada",
  DESCARTADA: "Descartada",
  CONTRATADA: "Contratada",
};

// Versión corta de cada punto del checklist para que quepa en la ficha.
const CHECKLIST_CORTO: Record<string, string> = {
  gaffer: "Grupo y manguera (Gaffer)",
  camiones: "Acceso de camiones y gálibo",
  mobiliario: "Mobiliario urbano a retirar",
  base: "Base, comedor y camerinos",
  cobertura: "Cobertura y zona DIT",
  permisos: "Permiso de propiedad y seguro RC",
};

const formatoHoraMadrid = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" });

function luzClave(latitud: number, longitud: number) {
  const t = SunCalc.getTimes(new Date(), latitud, longitud);
  const hora = (fecha: Date | null) => (!fecha || Number.isNaN(fecha.getTime()) ? "—" : formatoHoraMadrid.format(fecha));
  return {
    orto: hora(t.sunrise),
    doradaManana: `${hora(t.sunrise)} – ${hora(t.goldenHourEnd)}`,
    doradaTarde: `${hora(t.goldenHour)} – ${hora(t.sunset)}`,
    ocaso: hora(t.sunset),
  };
}

const sinValor = "—";

function Placeholder({ localizacion, categoria }: { localizacion: Localizacion; categoria: string }) {
  return (
    <div className="dsr-placeholder">
      <span className="dsr-placeholder-cuadricula" />
      <span className="dsr-placeholder-anillo" />
      <div className="dsr-placeholder-texto">
        <p>{categoria || "Localización"}</p>
        <strong>
          {localizacion.latitud.toFixed(5)}, {localizacion.longitud.toFixed(5)}
        </strong>
      </div>
    </div>
  );
}

/** Dossier editorial apaisado (A4): portada + una ficha lookbook por localización. */
export default function DossierEditorial({ localizaciones, gestion, notasJefatura, titulo, cliente, tema, proyecto, alcance, ocultarInterno = false, permisosResueltos }: Props) {
  const { t, locale } = useIdioma();
  const contenedor = useRef<HTMLDivElement | null>(null);
  const [escala, setEscala] = useState(1);

  // Ajusta la vista previa al ancho disponible (la hoja mide 297 mm ≈ 1123 px). En impresión no se aplica.
  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      setEscala(Math.min(1, Math.max(0.25, entrada.contentRect.width / 1123)));
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const hoy = fechaMadridIso();
  const fecha = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const conBase = localizaciones.filter((l) => l.espacioBaseProd).length;
  const zonas = localizaciones.map((l) => diagnosticoEntorno(l).zbedep);
  const enZbedep = zonas.filter(Boolean).length;
  const conPermiso = localizaciones.filter((l) => DIAS_PLAZO[motivoPlazo(l, { corteTotal: gestion[l.id]?.corteTotal, parquePatrimonio: gestion[l.id]?.parquePatrimonio })] > 0).length;
  const paginasIndice = Array.from({ length: Math.max(1, Math.ceil(localizaciones.length / FILAS_INDICE)) }, (_, i) =>
    localizaciones.slice(i * FILAS_INDICE, (i + 1) * FILAS_INDICE),
  );
  const potencias = localizaciones.map((l) => l.potenciaElectricaKw).filter((p): p is number => p !== null);
  const rangoPotencia = potencias.length === 0 ? sinValor : `${Array.from(new Set([Math.min(...potencias), Math.max(...potencias)])).join("–")} kW`;
  const tituloFinal = titulo.trim() || t("Localizaciones de rodaje");

  return (
    <div className="dsr-contenedor" ref={contenedor}>
      <div className="dsr-raiz" data-tema={tema} style={{ zoom: escala }}>
        {/* ---------- Portada ---------- */}
        <section className="dsr-hoja dsr-portada">
          <div className="dsr-portada-marca">
            <span>LOCAMAD</span>
            <span>{fecha}</span>
          </div>
          <div className="dsr-portada-centro">
            <p className="dsr-kicker">{t("DOSSIER DE LOCALIZACIONES DE RODAJE · MADRID")}</p>
            <h1>{tituloFinal}</h1>
            {cliente.trim() && <p className="dsr-cliente">{cliente.trim()}</p>}
            <span className="dsr-regla" />
            <dl className="dsr-resumen">
              <div>
                <dt>{t("Localizaciones")}</dt>
                <dd>{String(localizaciones.length).padStart(2, "0")}</dd>
              </div>
              <div>
                <dt>{t("Con base de producción")}</dt>
                <dd>
                  {conBase}/{localizaciones.length}
                </dd>
              </div>
              <div>
                <dt>{t("En ZBEDEP")}</dt>
                <dd>
                  {enZbedep}/{localizaciones.length}
                </dd>
              </div>
              <div>
                <dt>{t("Potencia eléctrica")}</dt>
                <dd>{rangoPotencia}</dd>
              </div>
            </dl>
          </div>
          <dl className="dsr-meta">
            {!ocultarInterno && proyecto?.estado && (
              <div>
                <dt>{t("Estado")}</dt>
                <dd>{t(ETIQUETA_ESTADO_PROYECTO[proyecto.estado] ?? proyecto.estado)}</dd>
              </div>
            )}
            {proyecto?.tipo && (
              <div>
                <dt>{t("Tipo")}</dt>
                <dd>{proyecto.tipo}</dd>
              </div>
            )}
            {proyecto?.epoca && (
              <div>
                <dt>{t("Época")}</dt>
                <dd>{proyecto.epoca}</dd>
              </div>
            )}
            <div>
              <dt>{t("Incluye")}</dt>
              <dd>{t(ETIQUETA_ALCANCE[alcance ?? "visibles"])}</dd>
            </div>
          </dl>
        </section>

        {/* ---------- Hoja índice: resumen logístico ---------- */}
        {localizaciones.length > 1 && paginasIndice.map((filas, pagina) => (
          <section className="dsr-hoja dsr-ficha dsr-hoja-indice" key={`indice-${pagina}`}>
            <header className="dsr-cab">
              <div className="dsr-cab-texto">
                <p className="dsr-kicker">{t("Índice y resumen logístico")}</p>
                <h2>{tituloFinal}</h2>
                <p className="dsr-direccion">
                  {conPermiso}/{localizaciones.length} {t("con permiso de ocupación")} · {enZbedep}/{localizaciones.length} ZBEDEP · {conBase}/{localizaciones.length} {t("con base de producción")}
                </p>
              </div>
            </header>
            <table className="dsr-tabla">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>{t("Localización")}</th>
                  <th>{t("Distrito")}</th>
                  {!ocultarInterno && <th>{t("Estado")}</th>}
                  <th>{t("Permisos")}</th>
                  <th>ZBEDEP</th>
                  <th>{t("Base prod.")}</th>
                  <th>kW</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((l, i) => {
                  const numero = pagina * FILAS_INDICE + i;
                  const g = gestion[l.id];
                  const dias = DIAS_PLAZO[motivoPlazo(l, { corteTotal: g?.corteTotal, parquePatrimonio: g?.parquePatrimonio })];
                  const zona = zonas[numero];
                  return (
                    <tr key={l.id}>
                      <td className="dsr-tabla-num">{par(numero + 1)}</td>
                      <td>{l.nombre}</td>
                      <td>{l.distritoBarrio || l.municipio}</td>
                      {!ocultarInterno && <td>{t(ETIQUETA_ESTADO[l.estado] ?? l.estado)}</td>}
                      <td>{dias > 0 ? `${dias} ${t("días háb.")}` : t("Sin permiso")}</td>
                      <td>{zona ? zona : sinValor}</td>
                      <td>{l.espacioBaseProd ? t("Sí") : t("No")}</td>
                      <td>{l.potenciaElectricaKw !== null ? l.potenciaElectricaKw : sinValor}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <footer className="dsr-pie">
              <span>LocaMAD · {tituloFinal}</span>
              <span>
                {t("Índice")} {pagina + 1} / {paginasIndice.length}
              </span>
            </footer>
          </section>
        ))}

        {/* ---------- Una ficha por localización ---------- */}
        {localizaciones.map((localizacion, indice) => {
          const g = gestion[localizacion.id];
          const fotos = localizacion.fotos.filter((foto) => !esPlaceholder(foto));
          const [principal, ...resto] = fotos;
          const secundarias = resto.slice(0, 3);
          const verificacion = NIVELES_VERIFICACION.find((nivel) => nivel.id === nivelVerificacion(g?.verificacion)) ?? NIVELES_VERIFICACION[0];
          const marcadas = checklistMarcada(g?.checklist);
          const luz = luzClave(localizacion.latitud, localizacion.longitud);
          const sol = resolverSunTrack(localizacion.latitud, localizacion.orientacionLuz, g?.orientacionFachada, g?.horaLuz);
          const orientacion = ORIENTACIONES.find((o) => o.id === sol.orientacion);
          const motivo = motivoPlazo(localizacion, { corteTotal: g?.corteTotal, parquePatrimonio: g?.parquePatrimonio });
          // La fecha de presentación y la situación del permiso son internas: el dossier de cliente no las lleva.
          const resuelto = ocultarInterno ? undefined : permisosResueltos?.[localizacion.id];
          const plazo = calcularPlazo(motivo, ocultarInterno ? undefined : g?.fechaRodaje, hoy);
          // Quien solo consulta ve la nota de dirección y arte en lugar de las internas.
          const notas = (ocultarInterno ? [g?.notaArte] : [notasJefatura[localizacion.id], ...localizacion.asignaciones.map((a) => a.notasProduccion)])
            .map((n) => n?.trim())
            .filter((n): n is string => Boolean(n))
            .join(" · ");
          const si = (valor: boolean) => (valor ? t("Sí") : t("No"));
          const entorno = diagnosticoEntorno(localizacion, g?.parquePatrimonio);
          const avisoParque = entorno.parque ?? (entorno.patrimonioManual ? t("Parque / patrimonio histórico") : entorno.patrimonioPosible ? t("Posible parque o patrimonio: confirmar") : null);
          const logistica = (
            [
              ["Carga y descarga", g?.cargaDescarga],
              ["Vehículos técnicos / camión", g?.vehiculosTecnicos],
              ["Parking / campamento base", g?.parkingBase],
            ] as const
          ).filter(([, texto]) => texto?.trim());
          const mapsCoordenadas = urlGoogleMaps({ latitud: localizacion.latitud, longitud: localizacion.longitud });

          return (
            <section className="dsr-hoja dsr-ficha" key={localizacion.id}>
              <header className="dsr-cab">
                <span className="dsr-num">{par(indice + 1)}</span>
                <div className="dsr-cab-texto">
                  <p className="dsr-kicker">{localizacion.tipoEspacio || t("Localización")}</p>
                  <h2>{localizacion.nombre}</h2>
                  <p className="dsr-direccion">{localizacion.direccion || sinValor}</p>
                  <p className="dsr-direccion">
                    {t("Distrito")}: {localizacion.distritoBarrio || sinValor} · {t("Municipio")}: {localizacion.municipio || sinValor}
                    {g?.ubicacionPendiente ? (
                      <> · {t("Pendiente de ubicar en el mapa")}</>
                    ) : (
                      <>
                        {" · GPS "}
                        <a href={mapsCoordenadas} rel="noreferrer" target="_blank">
                          {localizacion.latitud.toFixed(5)}, {localizacion.longitud.toFixed(5)} ↗
                        </a>
                        {" · "}
                        <a href={urlStreetView(localizacion.latitud, localizacion.longitud)} rel="noreferrer" target="_blank">
                          Street View ↗
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <span className="dsr-estados">
                  {!ocultarInterno && (
                    <span className="dsr-estado" data-estado={localizacion.estado}>
                      {t(ETIQUETA_ESTADO[localizacion.estado] ?? localizacion.estado)}
                    </span>
                  )}
                  {fotos.length === 0 && <span className="dsr-estado">{t("Pendiente de foto")}</span>}
                </span>
              </header>

              <div className="dsr-cuerpo">
                <div className="dsr-visual" data-logistica={logistica.length > 0} data-mosaico={secundarias.length > 0}>
                  <figure className="dsr-principal">
                    {principal ? (
                      <ImagenSegura alt={`${localizacion.nombre}`} loading="eager" src={principal} />
                    ) : (
                      <Placeholder categoria={localizacion.tipoEspacio} localizacion={localizacion} />
                    )}
                  </figure>
                  {secundarias.length > 0 && (
                    <div className="dsr-mosaico" data-n={secundarias.length}>
                      {secundarias.map((foto, i) => (
                        <ImagenSegura alt={`${localizacion.nombre} ${i + 2}`} key={i} loading="eager" src={foto} />
                      ))}
                    </div>
                  )}
                  {logistica.length > 0 && (
                    <dl className="dsr-logistica">
                      {logistica.map(([etiqueta, texto]) => (
                        <div key={etiqueta}>
                          <dt>{t(etiqueta)}</dt>
                          <dd>{texto}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>

                <div className="dsr-tecnico">
                  <div className="dsr-caja">
                    <h3>{t("Logística y camiones")}</h3>
                    <dl className="dsr-datos">
                      <div>
                        <dt>{t("Gálibo")}</dt>
                        <dd>{localizacion.galiboCamionesM !== null ? `${localizacion.galiboCamionesM} m` : sinValor}</dd>
                      </div>
                      <div>
                        <dt>{t("Potencia eléctrica")}</dt>
                        <dd>{localizacion.potenciaElectricaKw !== null ? `${localizacion.potenciaElectricaKw} kW` : sinValor}</dd>
                      </div>
                      <div>
                        <dt>{t("Base de producción")}</dt>
                        <dd>{si(localizacion.espacioBaseProd)}</dd>
                      </div>
                      <div>
                        <dt>{t("Toma de agua")}</dt>
                        <dd>{si(localizacion.tomaAgua)}</dd>
                      </div>
                      <div className="dsr-ancho">
                        <dt>{t("Verificación")}</dt>
                        <dd>{t(verificacion.etiqueta)}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="dsr-caja">
                    <h3>{t("Avisos de rodaje")}</h3>
                    <p className="dsr-insignias">
                      <span className={zonas[indice] ? "dsr-alerta" : "dsr-ok"}>
                        {zonas[indice] ? `ZBEDEP ${zonas[indice] === "Plaza Elíptica" ? "Plaza Elíptica" : t("Distrito Centro")}` : t("Fuera de ZBEDEP")}
                      </span>
                      <span className={localizacion.esZbe ? "dsr-aviso" : "dsr-ok"}>{localizacion.esZbe ? t("ZBE Madrid") : t("Fuera de ZBE")}</span>
                      {entorno.interiorM30 && <span className="dsr-aviso">{t("Zona SER (interior M-30)")}</span>}
                      {entorno.aparcamiento && <span className="dsr-aviso">{t(entorno.aparcamiento)}</span>}
                      {avisoParque && <span className={entorno.patrimonioPosible ? "dsr-aviso" : "dsr-alerta"}>{avisoParque}</span>}
                    </p>
                    {(entorno.parque || entorno.patrimonioManual) && <p className="dsr-texto">{t("Requiere autorización específica de Parques y Jardines / Patrimonio.")}</p>}
                    <p className="dsr-texto">
                      {resuelto
                        ? `${t(resuelto === "concedido" ? "Permiso concedido" : "Permiso denegado")}.`
                        : DIAS_PLAZO[motivo] > 0
                        ? `${t("Permiso de ocupación: presentar con")} ${DIAS_PLAZO[motivo]} ${t("días hábiles")} ${t("de antelación")} (${t(ETIQUETA_MOTIVO[motivo])}).`
                        : t("Sin permiso municipal de ocupación previsto; si hay reserva de aparcamiento técnico, tramítala con antelación.")}
                      {!resuelto && plazo.limite && ` ${t("Presentar antes del")} ${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${plazo.limite}T12:00:00Z`))}.`}
                    </p>
                  </div>

                  <div className="dsr-caja">
                    <h3>{t("Orientación y luz solar")}</h3>
                    <dl className="dsr-datos">
                      <div>
                        <dt>{t("Fachada")}</dt>
                        <dd>{orientacion ? t(orientacion.etiqueta) : sinValor}{sol.estimada ? " *" : ""}</dd>
                      </div>
                      <div>
                        <dt>{t("Orto / ocaso")}</dt>
                        <dd>
                          {luz.orto} / {luz.ocaso}
                        </dd>
                      </div>
                      <div className="dsr-ancho">
                        <dt>{t("Hora dorada (hoy)")}</dt>
                        <dd>
                          {luz.doradaManana} · {luz.doradaTarde}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="dsr-caja dsr-caja-notas">
                    <h3>{t(ocultarInterno ? "Notas de scouting" : "Notas de scouting y checklist")}</h3>
                    {notas && <p className="dsr-notas">{notas}</p>}
                    {/* El checklist técnico es interno: no sale en el dossier de quien solo consulta. */}
                    {!ocultarInterno && (
                    <ul className="dsr-checklist">
                      {CHECKLIST_SCOUTING.map((item) => (
                        <li data-hecho={marcadas.includes(item.id)} key={item.id}>
                          <span aria-hidden="true">{marcadas.includes(item.id) ? "✓" : "○"}</span>
                          {t(CHECKLIST_CORTO[item.id] ?? item.etiqueta)}
                        </li>
                      ))}
                    </ul>
                    )}
                  </div>
                </div>
              </div>

              <footer className="dsr-pie">
                <span>LocaMAD · {tituloFinal}</span>
                <span>
                  {par(indice + 1)} / {par(localizaciones.length)}
                </span>
              </footer>
            </section>
          );
        })}
      </div>
    </div>
  );
}
