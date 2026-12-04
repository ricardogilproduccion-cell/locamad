"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Map as MapaIcono, Satellite, Trash2 } from "lucide-react";
import {
  MAX_METROS_PUNTO,
  MAX_NOTA_PUNTO,
  MAX_PUNTOS_CROQUIS,
  SUBTIPOS_CAMION,
  TIPOS_PUNTO_CROQUIS,
  anadirPunto,
  cambiarPunto,
  colorTipo,
  desplazarPunto,
  fraseResumenCroquis,
  lineaPunto,
  nuevoPunto,
  posicionInicial,
  quitarPunto,
  resumenCroquis,
  usaMetros,
  type CroquisLogistico as Croquis,
  type SubtipoCamion,
} from "@/lib/croquis-logistico";
import { useIdioma } from "./IdiomaContexto";

type Capa = "mapa" | "satelite";

const PASO_AJUSTE_M = 5;

function crearIcono(sigla: string, color: string, seleccionado: boolean, id: string): L.DivIcon {
  const marca = document.createElement("span");
  marca.dataset.puntoCroquis = id;
  marca.textContent = sigla;
  Object.assign(marca.style, {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    background: color,
    color: "#fff",
    font: "700 12px/1 ui-monospace, Menlo, monospace",
    border: seleccionado ? "3px solid #fff" : "2px solid #fff",
    boxShadow: seleccionado ? `0 0 0 2px ${color}, 0 3px 8px #17201b88` : "0 2px 5px #17201b77",
  });
  return L.divIcon({ className: "locamad-croquis-punto", html: marca, iconSize: [28, 28], iconAnchor: [14, 14] });
}

/**
 * Croquis logístico de set sobre mapa o satélite: puntos tácticos arrastrables alrededor de la localización, con nota corta
 * y metros en las reservas. SOLO equipo de gestión: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function CroquisLogistico({
  latitud,
  longitud,
  nombre,
  croquis,
  onCambiar,
  editable,
  altura = "h-80",
}: {
  latitud: number;
  longitud: number;
  nombre: string;
  croquis: Croquis;
  onCambiar: (croquis: Croquis) => void;
  editable: boolean;
  altura?: string;
}) {
  const { t } = useIdioma();
  const [capa, setCapa] = useState<Capa>("mapa");
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const baseRef = useRef<L.TileLayer | null>(null);
  const marcasRef = useRef<L.LayerGroup | null>(null);
  const croquisRef = useRef(croquis);
  const onCambiarRef = useRef(onCambiar);

  useEffect(() => {
    croquisRef.current = croquis;
    onCambiarRef.current = onCambiar;
  }, [croquis, onCambiar]);

  // El mapa se crea una sola vez; el llamador lo remonta (key) al cambiar de localización.
  useEffect(() => {
    if (!contenedorRef.current || mapaRef.current) return;
    const mapa = L.map(contenedorRef.current, { scrollWheelZoom: false }).setView([latitud, longitud], 18);
    mapaRef.current = mapa;
    marcasRef.current = L.layerGroup().addTo(mapa);
    // Punto de la localización: referencia fija para colocar el resto alrededor.
    L.circleMarker([latitud, longitud], { radius: 5, color: "#fff", weight: 2, fillColor: "#111", fillOpacity: 1, interactive: false }).addTo(mapa);
    // El contenedor puede cambiar de tamaño tras montarse (pestañas, paneles, ventana): el mapa lo recalcula.
    const observador = new ResizeObserver(() => mapa.invalidateSize());
    observador.observe(contenedorRef.current);
    return () => {
      observador.disconnect();
      mapa.remove();
      mapaRef.current = null;
      baseRef.current = null;
      marcasRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo la primera vez: el centro inicial no se recoloca
  }, []);

  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;
    baseRef.current?.remove();
    baseRef.current =
      capa === "satelite"
        ? L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
            maxZoom: 20,
            maxNativeZoom: 19,
          }).addTo(mapa)
        : L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors", className: "locamad-tiles", maxZoom: 20, maxNativeZoom: 19 }).addTo(mapa);
    baseRef.current.bringToBack();
  }, [capa]);

  useEffect(() => {
    const grupo = marcasRef.current;
    if (!grupo) return;
    grupo.clearLayers();
    for (const punto of croquis.puntos) {
      const tipo = TIPOS_PUNTO_CROQUIS.find((candidato) => candidato.id === punto.tipo);
      const marcador = L.marker([punto.latitud, punto.longitud], {
        icon: crearIcono(tipo?.sigla ?? "?", colorTipo(punto.tipo), punto.id === seleccionado, punto.id),
        draggable: editable,
        title: lineaPunto(punto),
        keyboard: true,
        zIndexOffset: punto.id === seleccionado ? 1000 : 0,
      });
      marcador.on("click", () => setSeleccionado(punto.id));
      marcador.on("dragend", () => {
        const posicion = marcador.getLatLng();
        setSeleccionado(punto.id);
        onCambiarRef.current(cambiarPunto(croquisRef.current, punto.id, { latitud: posicion.lat, longitud: posicion.lng }));
      });
      marcador.addTo(grupo);
    }
  }, [croquis.puntos, seleccionado, editable]);

  const puntoSeleccionado = croquis.puntos.find((punto) => punto.id === seleccionado) ?? null;
  const resumen = resumenCroquis(croquis);
  const lleno = croquis.puntos.length >= MAX_PUNTOS_CROQUIS;
  const campo = "h-9 w-full border border-[#dfe3db] bg-white px-2.5 text-sm font-normal text-[#111111] outline-none focus:border-[#718a72] disabled:bg-[#f4f1ea]";

  const anadir = (tipo: (typeof TIPOS_PUNTO_CROQUIS)[number]["id"]) => {
    if (lleno) return;
    const posicion = posicionInicial({ latitud, longitud }, croquis.puntos);
    const punto = nuevoPunto(tipo, posicion.latitud, posicion.longitud);
    onCambiar(anadirPunto(croquis, punto));
    setSeleccionado(punto.id);
  };
  const cambiar = (cambios: Parameters<typeof cambiarPunto>[2]) => puntoSeleccionado && onCambiar(cambiarPunto(croquis, puntoSeleccionado.id, cambios));
  const ajustar = (norteM: number, esteM: number) => puntoSeleccionado && cambiar(desplazarPunto(puntoSeleccionado, norteM, esteM));
  const quitar = () => {
    if (!puntoSeleccionado) return;
    onCambiar(quitarPunto(croquis, puntoSeleccionado.id));
    setSeleccionado(null);
  };

  return (
    <div className="space-y-3" data-croquis-logistico="">
      {editable && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Añadir punto al croquis")}>
          {TIPOS_PUNTO_CROQUIS.map((tipo) => (
            <button
              className="inline-flex min-h-9 items-center gap-1.5 border border-[#14362B]/30 bg-white px-2.5 text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#F4F1EA] disabled:opacity-50"
              data-croquis-anadir={tipo.id}
              disabled={lleno}
              key={tipo.id}
              onClick={() => anadir(tipo.id)}
              title={t(tipo.etiqueta)}
              type="button"
            >
              <span aria-hidden="true" className="grid size-4 place-items-center rounded-full font-mono text-[9px] text-white" style={{ background: tipo.color }}>
                {tipo.sigla}
              </span>
              {t(tipo.corta)}
            </button>
          ))}
          <span className="ml-auto flex" role="group" aria-label={t("Capa del mapa")}>
            {([["mapa", "Mapa", MapaIcono], ["satelite", "Satélite", Satellite]] as const).map(([id, etiqueta, Icono]) => (
              <button
                aria-pressed={capa === id}
                className={`inline-flex min-h-9 items-center gap-1 border px-2.5 text-[11px] font-semibold ${capa === id ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"}`}
                key={id}
                onClick={() => setCapa(id)}
                type="button"
              >
                <Icono aria-hidden="true" size={12} /> {t(etiqueta)}
              </button>
            ))}
          </span>
        </div>
      )}

      <div
        aria-label={`${t("Croquis logístico de")} ${nombre}`}
        className={`${altura} w-full border border-[#D6D3D1]/70`}
        ref={contenedorRef}
        role="application"
      />

      <p className="text-[11px] text-[#5D645B]" data-croquis-resumen="">
        {resumen.total > 0 ? fraseResumenCroquis(resumen) : t(editable ? "Sin puntos: añade el set, la base, los camiones, la reserva o los cortes y arrástralos sobre el mapa." : "Sin puntos en el croquis.")}
      </p>

      {resumen.total > 0 && (
        <ul className="grid gap-1 sm:grid-cols-2" data-croquis-lista="">
          {croquis.puntos.map((punto) => (
            <li key={punto.id}>
              <button
                aria-pressed={punto.id === seleccionado}
                className={`flex w-full items-start gap-2 border px-2 py-1.5 text-left text-[11px] ${punto.id === seleccionado ? "border-[#14362B] bg-[#14362B]/5" : "border-[#e5e8e1] bg-white hover:bg-[#F4F1EA]"}`}
                data-croquis-punto-fila={punto.tipo}
                onClick={() => setSeleccionado(punto.id === seleccionado ? null : punto.id)}
                type="button"
              >
                <span aria-hidden="true" className="mt-0.5 size-2.5 shrink-0 rounded-full" style={{ background: colorTipo(punto.tipo) }} />
                <span className="min-w-0 break-words">{lineaPunto(punto)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {puntoSeleccionado && (
        <div className="space-y-2.5 border border-[#D6D3D1]/70 bg-[#FBFAF7] p-3" data-croquis-editor={puntoSeleccionado.id}>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-stone-500">
            {t(TIPOS_PUNTO_CROQUIS.find((tipo) => tipo.id === puntoSeleccionado.tipo)?.etiqueta ?? puntoSeleccionado.tipo)}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {puntoSeleccionado.tipo === "camiones" && (
              <label className="block text-[11px] font-semibold text-[#31382f]">
                {t("Departamento")}
                <select
                  className={`${campo} mt-1`}
                  disabled={!editable}
                  onChange={(evento) => cambiar({ subtipo: evento.target.value as SubtipoCamion })}
                  value={puntoSeleccionado.subtipo ?? "camara"}
                >
                  {SUBTIPOS_CAMION.map((subtipo) => (
                    <option key={subtipo.id} value={subtipo.id}>
                      {t(subtipo.etiqueta)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {usaMetros(puntoSeleccionado.tipo) && (
              <label className="block text-[11px] font-semibold text-[#31382f]">
                {t("Metros lineales estimados")}
                <input
                  className={`${campo} mt-1`}
                  data-croquis-metros=""
                  disabled={!editable}
                  inputMode="decimal"
                  max={MAX_METROS_PUNTO}
                  min={0}
                  onChange={(evento) => {
                    const numero = Number(evento.target.value.replace(",", "."));
                    cambiar({ metros: evento.target.value.trim() === "" || !Number.isFinite(numero) || numero <= 0 ? undefined : numero });
                  }}
                  step="any"
                  type="number"
                  value={puntoSeleccionado.metros ?? ""}
                />
              </label>
            )}
            <label className="block text-[11px] font-semibold text-[#31382f] sm:col-span-2">
              {t("Nota corta")}
              <input
                className={`${campo} mt-1`}
                data-croquis-nota=""
                disabled={!editable}
                maxLength={MAX_NOTA_PUNTO}
                onChange={(evento) => cambiar({ nota: evento.target.value })}
                placeholder={t("Horario de ocupación, restricción de acceso, metros…")}
                value={puntoSeleccionado.nota}
              />
            </label>
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#5D645B]">{t("Ajustar posición")} ({PASO_AJUSTE_M} m)</span>
              {([
                ["Norte", ArrowUp, PASO_AJUSTE_M, 0],
                ["Sur", ArrowDown, -PASO_AJUSTE_M, 0],
                ["Oeste", ArrowLeft, 0, -PASO_AJUSTE_M],
                ["Este", ArrowRight, 0, PASO_AJUSTE_M],
              ] as const).map(([nombreDireccion, Icono, norte, este]) => (
                <button
                  aria-label={`${t("Mover al")} ${t(nombreDireccion)}`}
                  className="grid size-9 place-items-center border border-[#D6D3D1]/70 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
                  key={nombreDireccion}
                  onClick={() => ajustar(norte, este)}
                  type="button"
                >
                  <Icono aria-hidden="true" size={14} />
                </button>
              ))}
              <button className="ml-auto inline-flex min-h-9 items-center gap-1.5 border border-[#9a4338]/40 bg-white px-2.5 text-[11px] font-semibold text-[#9a4338] hover:bg-[#fbeeec]" data-croquis-quitar="" onClick={quitar} type="button">
                <Trash2 aria-hidden="true" size={13} /> {t("Quitar punto")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
