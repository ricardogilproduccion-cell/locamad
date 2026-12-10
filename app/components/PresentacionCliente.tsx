"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Download, Images, Map as MapaIcono, Moon, Search, Sun, X, Zap } from "lucide-react";
import type { DatosPresentacion, LocalizacionPresentacion } from "@/lib/presentacion-cliente";
import { IdiomaProvider, useIdioma } from "./IdiomaContexto";
import { useTemaOscuro } from "./TemaContexto";
import ImagenSegura from "./ImagenSegura";
import MapaLocalizacionesCliente from "./MapaLocalizacionesCliente";
import VisorFotos from "./VisorFotos";
import FichaPresentacion, { zonaCompleta } from "./FichaPresentacion";
import DossierPresentacion from "./DossierPresentacion";
import Lookbook from "./Lookbook";
import { limpiarPaginasOffline } from "./RegistroServiceWorker";
import { limpiarResiduos } from "@/lib/limpieza-navegador";
import SelectorValoracion from "./SelectorValoracion";
import { useVaciarPendientes, type CanalValoracion } from "./useMisValoraciones";

type Vista = "galeria" | "mapa";

const CAPAS_CLIENTE = ["zbedep", "parques"] as const;

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es");

const zonaDe = (localizacion: LocalizacionPresentacion) => localizacion.distrito || localizacion.municipio;

const sinAccion = () => undefined;

/** Vista de cliente (?vista=cliente): presentación para dirección y arte. Todo es de lectura salvo su propia valoración. */
export default function PresentacionCliente({
  datos,
  sesionDeGestion = false,
  canal = null,
}: {
  datos: DatosPresentacion | null;
  sesionDeGestion?: boolean;
  /** Dónde guarda y envía sus valoraciones quien revisa; null si el enlace no apunta a un proyecto. */
  canal?: CanalValoracion | null;
}) {
  // En un equipo compartido no debe quedar nada de quien lo usó antes.
  useEffect(() => {
    limpiarResiduos({ soloSelecciones: sesionDeGestion });
    if (!sesionDeGestion) limpiarPaginasOffline();
  }, [sesionDeGestion]);

  return (
    <IdiomaProvider>
      <Presentacion canal={canal} datos={datos} />
    </IdiomaProvider>
  );
}

function Pildoras({
  etiqueta,
  opciones,
  activa,
  total,
  onElegir,
}: {
  etiqueta: string;
  opciones: { valor: string; cuenta: number }[];
  activa: string | null;
  total: number;
  onElegir: (valor: string | null) => void;
}) {
  const { t } = useIdioma();
  if (opciones.length === 0) return null;
  return (
    <div aria-label={etiqueta} className="pr-pildoras" role="group">
      <span className="pr-pildoras-etiqueta">{etiqueta}</span>
      <button aria-pressed={activa === null} className="pr-pildora" onClick={() => onElegir(null)} type="button">
        {t("Todas")} <small>{total}</small>
      </button>
      {opciones.map(({ valor, cuenta }) => (
        <button
          aria-pressed={activa === valor}
          className="pr-pildora"
          disabled={cuenta === 0 && activa !== valor}
          key={valor}
          onClick={() => onElegir(activa === valor ? null : valor)}
          type="button"
        >
          {valor} <small>{cuenta}</small>
        </button>
      ))}
    </div>
  );
}

function Presentacion({ datos, canal }: { datos: DatosPresentacion | null; canal: CanalValoracion | null }) {
  // Lo que quedó sin enviar en una visita anterior sale ahora.
  useVaciarPendientes(canal ? [canal] : []);
  const { t, idioma, setIdioma } = useIdioma();
  const { oscuro, fijarOscuro } = useTemaOscuro();
  const [vista, setVista] = useState<Vista>("galeria");
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [zona, setZona] = useState<string | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [visor, setVisor] = useState<{ id: string; indice: number } | null>(null);
  const [dossierAbierto, setDossierAbierto] = useState(false);
  const [lookbook, setLookbook] = useState(false);

  const todas = useMemo(() => datos?.localizaciones ?? [], [datos]);
  const titulo = datos?.titulo ?? "";

  useEffect(() => {
    if (titulo) document.title = `${titulo} · LocaMAD`;
  }, [titulo]);

  // Cada grupo de píldoras cuenta con los demás filtros aplicados, para que el número sea el que se verá al pulsar.
  const { visibles, categorias, zonas, totalCategorias, totalZonas } = useMemo(() => {
    const termino = normalizar(busqueda.trim());
    const porTexto = todas.filter((l) => !termino || normalizar(`${l.nombre} ${l.distrito ?? ""} ${l.municipio}`).includes(termino));
    const sinCategoria = porTexto.filter((l) => !zona || zonaDe(l) === zona);
    const sinZona = porTexto.filter((l) => !categoria || l.categoria === categoria);
    const opciones = (valorDe: (l: LocalizacionPresentacion) => string, base: LocalizacionPresentacion[]) =>
      [...new Set(todas.map(valorDe).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "es"))
        .map((valor) => ({ valor, cuenta: base.filter((l) => valorDe(l) === valor).length }));
    return {
      visibles: sinCategoria.filter((l) => !categoria || l.categoria === categoria),
      categorias: opciones((l) => l.categoria, sinCategoria),
      zonas: opciones(zonaDe, sinZona),
      totalCategorias: sinCategoria.length,
      totalZonas: sinZona.length,
    };
  }, [todas, busqueda, categoria, zona]);

  const hayFiltros = Boolean(busqueda.trim() || categoria || zona);
  const quitarFiltros = () => {
    setBusqueda("");
    setCategoria(null);
    setZona(null);
  };

  const puntos = useMemo(
    () =>
      visibles.filter((l) => !l.sinUbicar).map((l) => ({
        id: l.id,
        nombre: l.nombre,
        latitud: l.latitud,
        longitud: l.longitud,
        esZbedepCentro: l.zbedep === "Distrito Centro",
        esZbe: false,
        distritoBarrio: zonaDe(l),
        tipoEspacio: l.categoria,
        fotoPortada: l.fotos[0] ?? null,
      })),
    [visibles],
  );
  const abrirFicha = useCallback((id: string) => setFichaId(id), []);

  const ficha = todas.find((l) => l.id === fichaId) ?? null;
  const enVisor = todas.find((l) => l.id === visor?.id) ?? null;

  const controles = (
    <div className="pr-controles">
      <div aria-label={t("Idioma")} className="pr-segmento pr-segmento-menudo" role="group">
        {(["es", "en"] as const).map((codigo) => (
          <button aria-pressed={idioma === codigo} key={codigo} onClick={() => setIdioma(codigo)} type="button">
            {codigo.toUpperCase()}
          </button>
        ))}
      </div>
      <button aria-label={oscuro ? t("Modo Claro") : t("Sala Oscura")} className="pr-boton-redondo" onClick={() => fijarOscuro(!oscuro)} type="button">
        {oscuro ? <Sun aria-hidden="true" size={16} /> : <Moon aria-hidden="true" size={16} />}
      </button>
    </div>
  );

  if (!datos) {
    return (
      <main className="presentacion pr-aviso-pagina">
        {controles}
        <p className="pr-kicker">LocaMAD</p>
        <h1>{t("Esta presentación no está disponible")}</h1>
        <p>{t("Pide un enlace nuevo a la persona que te lo envió.")}</p>
      </main>
    );
  }

  return (
    <div className="presentacion">
      <header className="pr-cabecera locamad-no-print">
        <div className="pr-cabecera-marca">
          <p className="pr-kicker">LocaMAD · {t("Presentación de localizaciones")}</p>
          {controles}
        </div>
        <h1>{titulo}</h1>
        <div className="pr-cabecera-pie">
          <p className="pr-total">
            <strong>{String(todas.length).padStart(2, "0")}</strong>
            {t(todas.length === 1 ? "localización seleccionada" : "localizaciones seleccionadas")}
          </p>
          <div className="pr-acciones">
            <button className="pr-boton-principal pr-boton-lookbook" disabled={visibles.length === 0} onClick={() => setLookbook(true)} type="button">
              <BookOpen aria-hidden="true" size={16} /> {t("Ver Lookbook")}
            </button>
            <div aria-label={t("Vista")} className="pr-segmento" role="group">
              <button aria-pressed={vista === "galeria"} onClick={() => setVista("galeria")} type="button">
                <Images aria-hidden="true" size={15} /> {t("Galería")}
              </button>
              <button aria-pressed={vista === "mapa"} onClick={() => setVista("mapa")} type="button">
                <MapaIcono aria-hidden="true" size={15} /> {t("Mapa")}
              </button>
            </div>
            <button className="pr-boton-secundario" disabled={visibles.length === 0} onClick={() => setDossierAbierto(true)} type="button">
              <Download aria-hidden="true" size={15} /> {t("Descargar Dossier PDF")}
              <small>{visibles.length}</small>
            </button>
          </div>
        </div>
        {datos.incompleta && (
          <p className="pr-incompleta" role="status">
            {t("Puede faltar algún cambio reciente. Recarga la página en unos minutos.")}
          </p>
        )}
      </header>

      {todas.length > 0 && (
        <div className="pr-filtros locamad-no-print">
          <div className="pr-filtros-fila">
            <label className="pr-buscador">
              <Search aria-hidden="true" size={15} />
              <input
                aria-label={t("Buscar por nombre o zona")}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder={t("Buscar por nombre o zona")}
                type="search"
                value={busqueda}
              />
            </label>
            <p aria-live="polite" className="pr-cuenta">
              {t("Mostrando")} <strong>{visibles.length}</strong> {t("de")} {todas.length}
            </p>
            {hayFiltros && (
              <button className="pr-enlace" onClick={quitarFiltros} type="button">
                <X aria-hidden="true" size={13} /> {t("Quitar filtros")}
              </button>
            )}
          </div>
          <Pildoras activa={categoria} etiqueta={t("Categoría")} onElegir={setCategoria} opciones={categorias} total={totalCategorias} />
          <Pildoras activa={zona} etiqueta={t("Zona")} onElegir={setZona} opciones={zonas} total={totalZonas} />
        </div>
      )}

      <main className="pr-contenido locamad-no-print">
        {visibles.length === 0 ? (
          <div className="pr-vacio">
            <p>{t(todas.length === 0 ? "Todavía no hay localizaciones en esta presentación." : "Ninguna localización coincide con la búsqueda.")}</p>
            {hayFiltros && (
              <button className="pr-enlace" onClick={quitarFiltros} type="button">
                {t("Quitar filtros")}
              </button>
            )}
          </div>
        ) : vista === "mapa" ? (
          <div className="pr-mapa">
            <MapaLocalizacionesCliente
              activeId={null}
              etiquetaFicha={t("Ver ficha")}
              focusedId={null}
              focusRequest={0}
              items={puntos}
              onHover={sinAccion}
              onPinSelect={sinAccion}
              onSelect={abrirFicha}
              soloCapas={CAPAS_CLIENTE}
            />
          </div>
        ) : (
          <ul className="pr-galeria">
            {visibles.map((l) => (
              <li className="pr-tarjeta" data-id={l.id} key={l.id}>
                <button
                  aria-label={`${t(l.fotos.length > 0 ? "Ver fotografías de" : "Ver ficha")} ${l.nombre}`}
                  className="pr-portada"
                  onClick={() => (l.fotos.length > 0 ? setVisor({ id: l.id, indice: 0 }) : setFichaId(l.id))}
                  type="button"
                >
                  {l.fotos.length > 0 ? (
                    <ImagenSegura alt="" loading="lazy" src={l.fotos[0]} />
                  ) : (
                    <span className="pr-sin-foto">{t("Pendiente de foto")}</span>
                  )}
                  {l.fotos.length > 1 && (
                    <span className="pr-n-fotos">
                      <Images aria-hidden="true" size={12} /> {l.fotos.length}
                    </span>
                  )}
                </button>
                <div className="pr-tarjeta-texto">
                  <p className="pr-kicker">{l.categoria}</p>
                  <h2>
                    <button onClick={() => setFichaId(l.id)} type="button">
                      {l.nombre}
                    </button>
                  </h2>
                  <p className="pr-zona">{zonaCompleta(l)}</p>
                  <ul className="pr-chips">
                    {(l.orientacion || l.luz) && (
                      <li>
                        <Sun aria-hidden="true" size={12} /> {l.orientacion ? `${t("Fachada")} ${t(l.orientacion)}` : l.luz}
                      </li>
                    )}
                    {l.potenciaKw !== null && (
                      <li>
                        <Zap aria-hidden="true" size={12} /> {l.potenciaKw} kW
                      </li>
                    )}
                    {l.parque && <li className="pr-chip-capa">{t(l.parque)}</li>}
                    {l.zbedep && <li className="pr-chip-capa">ZBEDEP {t(l.zbedep)}</li>}
                  </ul>
                  {l.nota && <p className="pr-nota">{l.nota}</p>}
                  <button className="pr-enlace" onClick={() => setFichaId(l.id)} type="button">
                    {t("Ver ficha")} →
                  </button>
                  {canal && <SelectorValoracion canal={canal} compacto localizacionId={l.id} nombre={l.nombre} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      {ficha && (
        <FichaPresentacion
          localizacion={ficha}
          onAmpliar={(indice) => setVisor({ id: ficha.id, indice })}
          onCerrar={() => setFichaId(null)}
          valoracion={canal && <SelectorValoracion canal={canal} key={ficha.id} localizacionId={ficha.id} nombre={ficha.nombre} />}
        />
      )}

      {enVisor && enVisor.fotos.length > 0 && (
        <VisorFotos fotos={enVisor.fotos} inicio={visor?.indice ?? 0} key={`${visor?.id}-${visor?.indice}`} onCerrar={() => setVisor(null)} pies={enVisor.pies} titulo={enVisor.nombre} />
      )}

      {lookbook && visibles.length > 0 && <Lookbook canalDe={() => canal ?? { proyecto: "local", envio: false }} diapositivas={visibles} onCerrar={() => setLookbook(false)} titulo={titulo} />}

      {dossierAbierto && <DossierPresentacion localizaciones={visibles} onCerrar={() => setDossierAbierto(false)} titulo={titulo} />}
    </div>
  );
}
