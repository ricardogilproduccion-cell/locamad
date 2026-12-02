"use client";

import { useEffect, useState } from "react";
import { Copy, Eye, Landmark, Map as MapIcon, MapPin, Navigation } from "lucide-react";
import { consultarCatastro, urlCatastroParcela, type ReferenciaCatastral } from "@/lib/catastro";
import { URL_VISOR_CATASTRO, direccionLimpia, esEnlaceCortoMaps, extraerCoordenadas, formatearKm, trasladoUrbano, urlGoogleMaps, urlRuta, urlStreetView } from "@/lib/direccion";
import type { DiagnosticoEntorno, PuntoReferencia } from "@/lib/entorno-rodaje";
import type { GestionLocalizacion } from "@/lib/gestion-localizacion";
import { useIdioma } from "./IdiomaContexto";

type Gestion = Partial<GestionLocalizacion>;

interface Lugar {
  latitud: number;
  longitud: number;
  direccion: string;
  municipio: string;
}

const claseChip =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D6D3D1]/70 bg-white px-3 text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA]";
const claseCampo = "mt-1 w-full rounded-lg border border-[#D6D3D1]/70 bg-white px-2.5 py-1.5 text-xs text-[#111111] outline-none focus:border-[#14362B]";
const claseEtiqueta = "block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6B6962]";
const claseTitulo = "font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500";

/** Referencia catastral de las coordenadas abiertas en la ficha (se consulta al abrirla). */
export function useReferenciaCatastral(latitud: number | undefined, longitud: number | undefined) {
  const valido = typeof latitud === "number" && typeof longitud === "number" && Number.isFinite(latitud) && Number.isFinite(longitud);
  const clave = valido ? `${latitud},${longitud}` : "";
  const [resultado, setResultado] = useState<{ clave: string; parcela: ReferenciaCatastral | null }>({ clave: "", parcela: null });
  useEffect(() => {
    if (!clave) return;
    let vigente = true;
    const [lat, lng] = clave.split(",").map(Number);
    void consultarCatastro(lat, lng).then((parcela) => {
      if (vigente) setResultado({ clave, parcela });
    });
    return () => {
      vigente = false;
    };
  }, [clave]);
  const alDia = resultado.clave === clave;
  return { cargando: Boolean(clave) && !alDia, parcela: alDia ? resultado.parcela : null };
}

/** Street View, Google Maps, ruta, Catastro y copiar: todo en pestaña nueva, sin salir de la app. */
export function AccesosCampo({ lugar, parcela, onCopiado }: { lugar: Lugar; parcela: ReferenciaCatastral | null; onCopiado: (mensaje: string) => void }) {
  const { t } = useIdioma();
  const coordenadas = `${lugar.latitud.toFixed(6)}, ${lugar.longitud.toFixed(6)}`;
  const direccion = direccionLimpia(lugar.direccion, lugar.municipio);
  const copiar = (texto: string, mensaje: string) =>
    void navigator.clipboard?.writeText(texto).then(
      () => onCopiado(mensaje),
      () => onCopiado("No se pudo copiar al portapapeles."),
    );
  const nueva = { rel: "noreferrer", target: "_blank" } as const;
  return (
    <div className="locamad-no-print mt-2 flex flex-wrap gap-1.5">
      <a {...nueva} className={claseChip} href={urlStreetView(lugar.latitud, lugar.longitud)}>
        <Eye size={12} /> Street View
      </a>
      <a {...nueva} className={claseChip} href={urlGoogleMaps({ latitud: lugar.latitud, longitud: lugar.longitud })}>
        <MapIcon size={12} /> Google Maps
      </a>
      <a {...nueva} className={claseChip} href={urlRuta(lugar)}>
        <Navigation size={12} /> {t("Cómo llegar")}
      </a>
      <a
        {...nueva}
        className={claseChip}
        href={parcela ? urlCatastroParcela(parcela.referencia) : URL_VISOR_CATASTRO}
        // Sin parcela identificada se abre el visor general con las coordenadas copiadas.
        onClick={parcela ? undefined : () => copiar(coordenadas, "Coordenadas copiadas: pégalas en el buscador del visor del Catastro.")}
        title={parcela ? `${t("Parcela")} ${parcela.referencia}` : t("Abre el visor del Catastro y copia las coordenadas")}
      >
        <Landmark size={12} /> {t("Catastro")}
      </a>
      <button className={claseChip} onClick={() => copiar(coordenadas, "Coordenadas copiadas al portapapeles.")} type="button">
        <Copy size={12} /> {t("Copiar coordenadas")}
      </button>
      {direccion && (
        <button className={claseChip} onClick={() => copiar(direccion, "Dirección copiada al portapapeles.")} type="button">
          <MapPin size={12} /> {t("Copiar dirección")}
        </button>
      )}
    </div>
  );
}

const CAMPOS_LOGISTICA = [
  ["cargaDescarga", "Carga y descarga", "Zona habilitada, horario, montacargas, distancia hasta el set…"],
  ["vehiculosTecnicos", "Acceso de vehículos técnicos / camión de producción", "Gálibo, giros, calle peatonal, tonelaje, reserva necesaria…"],
  ["parkingBase", "Parking o campamento base cercano", "Aparcamiento, explanada, distancia a pie, contacto del parking…"],
] as const;

export function CamposLogisticaRodaje({ valor, onChange }: { valor: Gestion; onChange: (cambios: Gestion) => void }) {
  const { t } = useIdioma();
  return (
    <div className="space-y-3">
      {CAMPOS_LOGISTICA.map(([clave, etiqueta, ayuda]) => (
        <label className={claseEtiqueta} key={clave}>
          {t(etiqueta)}
          <textarea className={`${claseCampo} min-h-14 resize-y normal-case tracking-normal`} maxLength={600} onChange={(event) => onChange({ [clave]: event.target.value })} placeholder={t(ayuda)} value={valor[clave] ?? ""} />
        </label>
      ))}
    </div>
  );
}

function NotasLogisticaRodaje({ valor }: { valor: Gestion }) {
  const { t } = useIdioma();
  const rellenas = CAMPOS_LOGISTICA.filter(([clave]) => valor[clave]?.trim());
  if (rellenas.length === 0) return <p className="mt-2 text-xs text-[#737a71]">{t("Sin indicaciones logísticas.")}</p>;
  return (
    <dl className="mt-2 space-y-2">
      {rellenas.map(([clave, etiqueta]) => (
        <div key={clave}>
          <dt className={claseEtiqueta}>{t(etiqueta)}</dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-xs leading-5 text-[#2B2F2A]">{valor[clave]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Chips del diagnóstico automático. */
export function AvisosEntorno({ diagnostico, soloAlertas = false }: { diagnostico: DiagnosticoEntorno; soloAlertas?: boolean }) {
  const { t } = useIdioma();
  const alerta = "rounded-full border border-[#E9C9B8] bg-[#FBF1EB] px-2.5 py-1 text-[10px] font-bold text-[#A24E32]";
  const aviso = "rounded-full border border-[#E8DDB5] bg-[#FAF6E6] px-2.5 py-1 text-[10px] font-bold text-[#826A2C]";
  const libre = "rounded-full border border-[#D6D3D1]/70 bg-white px-2.5 py-1 text-[10px] font-bold text-[#6B6962]";
  const parque = diagnostico.parque ?? (diagnostico.patrimonioManual ? t("Parque / patrimonio histórico") : null);
  return (
    <>
      {diagnostico.zbedep ? <span className={alerta}>ZBEDEP {t(diagnostico.zbedep)}</span> : !soloAlertas && <span className={libre}>{t("Fuera de ZBEDEP")}</span>}
      {diagnostico.interiorM30 ? <span className={aviso}>{t("Zona SER (interior M-30)")}</span> : !soloAlertas && diagnostico.enMadrid && <span className={libre}>{t("Fuera de la M-30")}</span>}
      {diagnostico.aparcamiento && <span className={aviso}>{t(diagnostico.aparcamiento)}</span>}
      {parque && <span className={alerta}>{parque}</span>}
      {diagnostico.patrimonioPosible && <span className={aviso}>{t("Posible parque o patrimonio: confirmar")}</span>}
      {!soloAlertas && diagnostico.zbe && <span className={aviso}>{t("ZBE Madrid")}</span>}
      {!diagnostico.enMadrid && <span className={aviso}>{t("Municipio de")} {diagnostico.municipio}</span>}
    </>
  );
}

interface Referencia {
  punto: PuntoReferencia;
  /** "configurada" por el usuario o la base de producción más cercana del catálogo. */
  origen: "configurada" | "catalogo";
}

function DistanciaBase({
  lugar,
  nombreLugar,
  referencia,
  tieneBase,
  ambito,
  onGuardar,
}: {
  lugar: Lugar;
  nombreLugar: string;
  referencia: Referencia | null;
  tieneBase: boolean;
  /** Nombre del proyecto activo, o null si el punto es general. */
  ambito: string | null;
  onGuardar: (punto: PuntoReferencia | null) => void;
}) {
  const { t } = useIdioma();
  const [nombre, setNombre] = useState("");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const traslado = referencia ? trasladoUrbano(referencia.punto, lugar) : null;

  const guardar = async () => {
    setError("");
    let punto = extraerCoordenadas(texto);
    if (!punto && esEnlaceCortoMaps(texto)) {
      // Los enlaces cortos solo se pueden seguir desde el servidor (requiere sesión de gestión).
      setGuardando(true);
      try {
        const respuesta = await fetch("/api/geo/resolver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
        const datos = (await respuesta.json()) as { ok?: boolean; latitud?: number; longitud?: number };
        if (respuesta.ok && datos.ok && typeof datos.latitud === "number" && typeof datos.longitud === "number") {
          punto = { latitud: datos.latitud, longitud: datos.longitud, nombre: null };
        }
      } catch {
        // Sin conexión: se muestra el mismo aviso.
      } finally {
        setGuardando(false);
      }
    }
    if (!punto) {
      setError("Pega un enlace de Google Maps o coordenadas «lat, lng».");
      return;
    }
    onGuardar({ nombre: nombre.trim() || punto.nombre || "Base de producción", latitud: punto.latitud, longitud: punto.longitud });
    setTexto("");
    setNombre("");
  };

  return (
    <div className="mt-3 rounded-xl border border-[#D6D3D1]/70 bg-white p-3.5">
      {referencia && traslado ? (
        <>
          <p className={claseEtiqueta}>{t(referencia.origen === "configurada" ? "Desde el punto de referencia" : "Desde la base de producción más cercana del catálogo")}</p>
          <p className="mt-1 font-serif text-lg leading-tight text-[#14362B]">
            ≈ {formatearKm(traslado.km)} · ≈ {traslado.minutos} min
          </p>
          <p className="mt-0.5 text-xs text-[#6B6962]">{referencia.punto.nombre}</p>
          <p className="mt-1 text-[11px] text-[#8C8A82]">{t("Estimación orientativa en vehículo (incluye aparcamiento), sin tráfico en tiempo real.")}</p>
          <a className={`${claseChip} locamad-no-print mt-2`} href={urlRuta(lugar, referencia.punto)} rel="noreferrer" target="_blank">
            <Navigation size={12} /> {t("Ver ruta en Google Maps")}
          </a>
        </>
      ) : (
        <p className="text-xs text-[#6B6962]">{t(tieneBase ? "Sin punto de referencia configurado." : "Sin punto de referencia ni bases de producción en el catálogo.")}</p>
      )}
      {tieneBase && <p className="mt-2 text-[11px] font-semibold text-[#14362B]">{t("Esta localización dispone de base de producción propia.")}</p>}

      <details className="locamad-no-print mt-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#14362B]">{t("Configurar punto de referencia")}</summary>
        <p className="mt-1.5 text-[11px] text-[#8C8A82]">
          {ambito ? `${t("Se guarda para el proyecto")} «${ambito}».` : t("Se guarda como referencia general de este navegador.")}
        </p>
        <div className="mt-2 grid gap-2">
          <input aria-label={t("Nombre del punto")} className={claseCampo} maxLength={80} onChange={(event) => setNombre(event.target.value)} placeholder={t("Nombre (oficina, base, parking…)")} value={nombre} />
          <input aria-label={t("Enlace de Google Maps o coordenadas")} className={claseCampo} onChange={(event) => setTexto(event.target.value)} placeholder="40.41683, -3.70379" value={texto} />
          {error && (
            <p className="text-[11px] text-[#a33c32]" role="alert">
              {t(error)}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <button className={claseChip} disabled={!texto.trim() || guardando} onClick={() => void guardar()} type="button">
              {t("Guardar punto")}
            </button>
            <button className={claseChip} onClick={() => onGuardar({ nombre: nombreLugar, latitud: lugar.latitud, longitud: lugar.longitud })} type="button">
              {t("Usar esta localización")}
            </button>
            {referencia?.origen === "configurada" && (
              <button className={claseChip} onClick={() => onGuardar(null)} type="button">
                {t("Quitar punto")}
              </button>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}

/** Sección de la ficha: avisos automáticos, Catastro, distancia a la base e indicaciones de carga y parking. */
export default function BloqueEntorno({
  lugar,
  nombre,
  diagnostico,
  catastro,
  gestion,
  onGestion,
  referencia,
  tieneBase,
  ambito,
  onGuardarReferencia,
  soloLectura,
  sinUbicar = false,
}: {
  lugar: Lugar;
  nombre: string;
  diagnostico: DiagnosticoEntorno;
  catastro: { cargando: boolean; parcela: ReferenciaCatastral | null };
  gestion: Gestion;
  onGestion: (cambios: Gestion) => void;
  referencia: Referencia | null;
  tieneBase: boolean;
  ambito: string | null;
  onGuardarReferencia: (punto: PuntoReferencia | null) => void;
  /** Vista cliente: sin distancias de producción y sin edición. */
  soloLectura: boolean;
  /** Sin coordenadas propias: no hay zonas, Catastro ni distancia que calcular. */
  sinUbicar?: boolean;
}) {
  const { t } = useIdioma();
  return (
    <div>
      <h3 className={claseTitulo}>{t("Entorno y avisos automáticos")}</h3>
      {sinUbicar ? (
        <p className="mt-3 text-[11px] text-[#6B6962]">{t("Ubica la ficha para ver los avisos de zona, la parcela del Catastro y la distancia a la base.")}</p>
      ) : (
        <>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <AvisosEntorno diagnostico={diagnostico} />
      </div>
      {!diagnostico.enMadrid && <p className="mt-2 text-[11px] text-[#6B6962]">{t("Fuera del municipio de Madrid: consulta la ordenanza y los permisos de ese ayuntamiento.")}</p>}
      <p className="mt-2 text-[11px] text-[#6B6962]">
        {catastro.cargando
          ? t("Consultando el Catastro…")
          : catastro.parcela
            ? `${t("Referencia catastral")} ${catastro.parcela.referencia} · ${catastro.parcela.direccion}`
            : t("El Catastro no identifica una parcela en este punto.")}
      </p>
      <p className="mt-1 text-[10px] text-[#8C8A82]">{t("Zonas según geometrías aproximadas: confirma con la información oficial.")}</p>
        </>
      )}

      {!soloLectura && !sinUbicar && (
        <>
          <h3 className={`${claseTitulo} mt-5`}>{t("Distancia desde la base")}</h3>
          <DistanciaBase ambito={ambito} lugar={lugar} nombreLugar={nombre} onGuardar={onGuardarReferencia} referencia={referencia} tieneBase={tieneBase} />
        </>
      )}

      <h3 className={`${claseTitulo} mt-5`}>{t("Carga, vehículos técnicos y parking")}</h3>
      {soloLectura ? (
        <NotasLogisticaRodaje valor={gestion} />
      ) : (
        <div className="mt-3">
          <div className="locamad-no-print">
            <CamposLogisticaRodaje onChange={onGestion} valor={gestion} />
          </div>
          <div className="hidden print:block">
            <NotasLogisticaRodaje valor={gestion} />
          </div>
        </div>
      )}
    </div>
  );
}
