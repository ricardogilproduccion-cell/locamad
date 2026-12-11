"use client";

// Panel Ejecutivo de Proyecto y Pack de Producción. SOLO equipo de gestión: el llamador no lo monta en vista de cliente ni
// para invitados.

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, Download, Printer, TriangleAlert, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { formatoEuros } from "@/lib/gestion-localizacion";
import { csvSets, htmlPack, leemePack, setsDelPack, type DatosPack } from "@/lib/pack-operativo";
import { nombreSeguro } from "@/lib/pack-produccion";
import { REGLA_EMBUDO, SITUACIONES_PERMISO, construirPanel, type DatosPanel, type SituacionPermiso } from "@/lib/panel-ejecutivo";
import { etiquetaValorCliente } from "@/lib/valoracion-cliente";
import { crearZip } from "@/lib/zip";

const COLOR_PERMISO: Record<SituacionPermiso, string> = {
  concedido: "bg-[#2c6b44]",
  tramite: "bg-[#C5A45D]",
  sinIniciar: "bg-[#BDBAB2]",
  denegado: "bg-[#9a4338]",
};

const MAX_LISTA = 8;

const fechaCorta = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

function Tarjeta({ titulo, children, clase = "" }: { titulo: string; children: ReactNode; clase?: string }) {
  return (
    <section aria-label={titulo} className={`min-w-0 rounded-2xl border border-[#D6D3D1]/70 bg-white p-4 ${clase}`}>
      <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{titulo}</h3>
      {children}
    </section>
  );
}

function Cifra({ rotulo, valor, detalle }: { rotulo: string; valor: string; detalle: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[#D6D3D1]/70 bg-white p-4">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">{rotulo}</p>
      <p className="mt-1 font-serif text-3xl font-normal tracking-tight text-[#14362B] [overflow-wrap:anywhere]">{valor}</p>
      <p className="text-[11px] text-[#5D645B]">{detalle}</p>
    </div>
  );
}

export default function PanelEjecutivo({
  nombreProyecto,
  datos,
  onAbrirLocalizacion,
  onAbrirMando,
  onNotificar,
  onClose,
}: {
  nombreProyecto: string | null;
  datos: DatosPanel;
  onAbrirLocalizacion: (id: string) => void;
  onAbrirMando: () => void;
  onNotificar: (mensaje: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useIdioma();
  const [conEconomico, setConEconomico] = useState(false);
  const panel = construirPanel(datos);
  const titulo = nombreProyecto ?? t("Todos los proyectos");
  const euros = (valor: number) => formatoEuros.format(valor);
  const pack = (): DatosPack => ({ proyecto: titulo, hoy: datos.hoy, panel, catalogoCover: datos.catalogoCover, conEconomico });

  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [onClose]);

  const exportar = () => {
    const contenido = pack();
    const texto = new TextEncoder();
    const carpeta = nombreSeguro(`Pack ${titulo} ${datos.hoy}`, "Pack de producción");
    const bytes = crearZip([
      { nombre: `${carpeta}/resumen-y-sets.html`, datos: texto.encode(htmlPack(contenido)) },
      { nombre: `${carpeta}/sets.csv`, datos: texto.encode(csvSets(contenido)) },
      { nombre: `${carpeta}/LEEME.txt`, datos: texto.encode(leemePack(contenido)) },
    ]);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `${carpeta}.zip`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    onNotificar(`${t("Pack de producción descargado")}: ${setsDelPack(panel).length} ${t("sets")}.`);
  };

  // El mismo documento del ZIP, en un marco oculto: se imprime (o guarda como PDF) sin el resto de la app.
  const imprimir = () => {
    document.querySelector("iframe[data-pack-impresion]")?.remove();
    const marco = document.createElement("iframe");
    marco.setAttribute("data-pack-impresion", "");
    marco.setAttribute("aria-hidden", "true");
    marco.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
    marco.onload = () => marco.contentWindow?.print();
    marco.srcdoc = htmlPack(pack());
    document.body.appendChild(marco);
  };

  const { permisos, cobertura, finanzas, valoraciones, alertas, documental } = panel;
  const rojas = alertas.filter((a) => a.nivel === "rojo").length;
  const maximoEtapa = Math.max(1, ...panel.embudo.map((e) => e.cantidad));
  const botonSecundario = "flex h-9 items-center gap-1.5 rounded-full border border-[#14362B]/25 bg-white px-3.5 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1]";

  return createPortal(
    <div aria-label={t("Panel Ejecutivo de Proyecto")} aria-modal="true" className="locamad-no-print fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4" data-panel-ejecutivo="" onClick={onClose} role="dialog">
      <div className="flex h-full max-h-[100dvh] w-full max-w-5xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F5F3EE] shadow-xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#C5A45D]/60 bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">
              {t("Resumen global de producción")} · {titulo}
            </p>
            <h2 className="font-serif text-2xl font-normal tracking-tight text-[#14362B]">{t("Panel Ejecutivo de Proyecto")}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-[#4A4842]">
              <input checked={conEconomico} className="accent-[#14362B]" onChange={(evento) => setConEconomico(evento.target.checked)} type="checkbox" />
              {t("Incluir resumen económico")}
            </label>
            <button className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]" data-exportar-pack="" onClick={exportar} type="button">
              <Download aria-hidden="true" size={14} /> {t("Exportar Pack de Producción")}
            </button>
            <button className={botonSecundario} data-imprimir-pack="" onClick={imprimir} type="button">
              <Printer aria-hidden="true" size={14} /> {t("Imprimir pack")}
            </button>
            <button aria-label={t("Cerrar")} className="grid size-9 place-items-center rounded-full text-[#4A4842] hover:bg-[#F0EEE9]" onClick={onClose} type="button">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cifra detalle={`${panel.embudo.find((e) => e.id === "confirmada")?.cantidad ?? 0} ${t("confirmadas")}`} rotulo={t("Localizaciones")} valor={String(panel.total)} />
            <Cifra detalle={`${permisos.concedido} ${t("de")} ${permisos.base} ${t("confirmadas o en gestión")}`} rotulo={t("Permiso concedido")} valor={`${permisos.pctConcedido} %`} />
            <Cifra detalle={`${rojas} ${t("en rojo")} · ${panel.zbedep.sinPermiso} ${t("ZBEDEP sin permiso")}`} rotulo={t("Alertas de plazo")} valor={String(alertas.length)} />
            <Cifra detalle={finanzas.objetivo === null ? t("Sin presupuesto previsto") : `${t("Previsto")}: ${euros(finanzas.objetivo)}`} rotulo={t("Previsión de coste")} valor={euros(finanzas.previsionTotal)} />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Tarjeta titulo={t("Embudo de localizaciones")}>
              <ul className="mt-3 space-y-2">
                {panel.embudo.map((etapa) => (
                  <li className="grid grid-cols-[96px_1fr_28px] items-center gap-2 text-xs" data-etapa={etapa.id} key={etapa.id}>
                    <span className="truncate text-[#31382f]">{t(etapa.etiqueta)}</span>
                    <span aria-hidden="true" className="h-3">
                      <span className={`block h-full rounded-r ${etapa.id === "descartada" ? "bg-[#BDBAB2]" : "bg-[#1B3B2B]"}`} style={{ width: `${(etapa.cantidad / maximoEtapa) * 100}%` }} />
                    </span>
                    <span className="text-right font-mono font-semibold text-[#14362B]">{etapa.cantidad}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[10px] leading-4 text-[#6B6962]">{t(REGLA_EMBUDO)}</p>
            </Tarjeta>

            <Tarjeta titulo={t("Permisos y plazos")}>
              {permisos.base === 0 ? (
                <p className="mt-3 text-xs text-[#5D645B]">{t("Todavía no hay localizaciones confirmadas ni en gestión.")}</p>
              ) : (
                <>
                  <div aria-hidden="true" className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded">
                    {SITUACIONES_PERMISO.filter((s) => permisos[s.id] > 0).map((s) => (
                      <span className={`h-full ${COLOR_PERMISO[s.id]}`} key={s.id} style={{ flexGrow: permisos[s.id] }} />
                    ))}
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {SITUACIONES_PERMISO.map((s) => (
                      <li className="flex items-center gap-1.5 text-[11px] text-[#31382f]" key={s.id}>
                        <span aria-hidden="true" className={`size-2 rounded-full ${COLOR_PERMISO[s.id]}`} />
                        {t(s.etiqueta)} <b className="font-mono">{permisos[s.id]}</b>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-[#31382f]">
                    <b>{permisos.pctConcedido} %</b> {t("concedido")} · <b>{permisos.pctTramite} %</b> {t("en trámite")}
                  </p>
                </>
              )}
              <p className="mt-2 text-[11px] text-[#5D645B]">
                ZBEDEP: {panel.zbedep.total} · {panel.zbedep.sinPermiso} {t("sin permiso concedido")}
              </p>
              {alertas.length > 0 ? (
                <ul className="mt-2 space-y-1.5" data-alertas-panel="">
                  {alertas.slice(0, MAX_LISTA).map((a) => (
                    <li className={`flex gap-2 rounded-lg px-2.5 py-1.5 text-[11px] ${a.nivel === "rojo" ? "bg-[#f1e3e0] text-[#9a4338]" : "bg-[#fbf0d2] text-[#8a6410]"}`} key={a.id}>
                      <TriangleAlert aria-label={t(a.nivel === "rojo" ? "Alerta" : "Aviso")} className="mt-0.5 shrink-0" size={12} />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <button className="font-semibold underline" onClick={() => onAbrirLocalizacion(a.id)} type="button">
                          {a.nombre}
                        </button>
                        {a.zbedep && " · ZBEDEP"}: {t(a.texto)} {a.fecha ? fechaCorta(a.fecha) : ""}
                      </span>
                    </li>
                  ))}
                  {alertas.length > MAX_LISTA && <li className="text-[11px] text-[#6B6962]">+{alertas.length - MAX_LISTA} {t("más")}</li>}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-[#2c6b44]">{t("Sin alertas de plazo.")}</p>
              )}
            </Tarjeta>

            <Tarjeta titulo={t("Resumen financiero")}>
              <dl className="mt-2 divide-y divide-[#F0EEE9] text-xs">
                {(
                  [
                    ["Estimado", finanzas.estimado.total],
                    ["Comprometido", finanzas.comprometido.total],
                    ["Pendiente de cerrar", finanzas.pendiente.total],
                    ["Tasas municipales (estimadas)", finanzas.estimado.tasas],
                    ["Fianzas por recuperar", finanzas.fianzas.porRecuperar],
                  ] as const
                ).map(([rotulo, valor]) => (
                  <div className="flex items-baseline justify-between gap-3 py-1.5" key={rotulo}>
                    <dt className="text-[#4A4842]">{t(rotulo)}</dt>
                    <dd className="font-mono font-semibold text-[#14362B]">{euros(valor)}</dd>
                  </div>
                ))}
              </dl>
              {finanzas.desviacionObjetivo !== null && (
                <p className={`mt-2 text-[11px] font-semibold ${finanzas.desviacionObjetivo > 0 ? "text-[#9a4338]" : "text-[#2c6b44]"}`}>
                  {euros(Math.abs(finanzas.desviacionObjetivo))} {t(finanzas.desviacionObjetivo > 0 ? "por encima del presupuesto previsto" : "de margen sobre el presupuesto previsto")}
                </p>
              )}
              {finanzas.fianzas.atrasadas > 0 && <p className="mt-1 text-[11px] text-[#9a4338]">{finanzas.fianzas.atrasadas} {t("fianzas con el rodaje ya terminado")} · {euros(finanzas.fianzas.importeAtrasadas)}</p>}
              <button className={`${botonSecundario} mt-3`} onClick={onAbrirMando} type="button">
                <CalendarClock aria-hidden="true" size={13} /> {t("Abrir Centro de Mando")}
              </button>
            </Tarjeta>

            <Tarjeta titulo={t("Jornadas y planes B")}>
              <p className="mt-2 text-xs text-[#31382f]">
                <b>{cobertura.jornadas}</b> {t("jornadas")} · <b>{cobertura.proximas}</b> {t("por rodar")}
                {cobertura.proximaFecha ? ` · ${t("la próxima")}: ${fechaCorta(cobertura.proximaFecha)}` : ""}
              </p>
              {cobertura.exteriores === 0 ? (
                <p className="mt-2 text-xs text-[#5D645B]">{t("No hay exteriores que cubrir.")}</p>
              ) : (
                <>
                  <p className="mt-3 text-xs text-[#31382f]">
                    {t("Exteriores con Plan B")}: <b>{cobertura.cubiertos}</b> {t("de")} <b>{cobertura.exteriores}</b>
                  </p>
                  <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded bg-[#F0EEE9]">
                    <span className="block h-full bg-[#1B3B2B]" style={{ width: `${(cobertura.cubiertos / cobertura.exteriores) * 100}%` }} />
                  </div>
                </>
              )}
              {(
                [
                  ["Exteriores sin Plan B", cobertura.descubiertos],
                  ["Confirmadas sin jornada", cobertura.confirmadasSinJornada],
                ] as const
              ).map(([rotulo, nombres]) =>
                nombres.length > 0 ? (
                  <div className="mt-3" key={rotulo}>
                    <p className="text-[11px] font-semibold text-[#8a6410]">
                      {t(rotulo)} ({nombres.length})
                    </p>
                    <p className="text-[11px] leading-5 text-[#4A4842] [overflow-wrap:anywhere]">
                      {nombres.slice(0, MAX_LISTA).join(" · ")}
                      {nombres.length > MAX_LISTA ? ` · +${nombres.length - MAX_LISTA}` : ""}
                    </p>
                  </div>
                ) : null,
              )}
            </Tarjeta>

            <Tarjeta clase="md:col-span-2" titulo={t("Cierre documental")}>
              {documental.base === 0 ? (
                <p className="mt-2 text-xs text-[#5D645B]">{t("Todavía no hay localizaciones confirmadas ni en gestión.")}</p>
              ) : (
                <ul className="mt-2 grid gap-2 sm:grid-cols-5" data-documental-panel="">
                  {documental.puntos.map((punto) => (
                    <li className="min-w-0 border-l-2 border-[#C5A45D] pl-2.5" data-documental-resumen={punto.id} key={punto.id}>
                      <p className="text-[11px] text-[#4A4842]">{t(punto.etiqueta)}</p>
                      <p className="font-mono text-sm font-semibold text-[#14362B]">
                        {punto.resueltos}/{documental.base}
                      </p>
                      {punto.faltan.length > 0 && (
                        <p className="text-[10px] leading-4 text-[#8a6410] [overflow-wrap:anywhere]">
                          {t("Falta")}: {punto.faltan.slice(0, 3).join(" · ")}
                          {punto.faltan.length > 3 ? ` · +${punto.faltan.length - 3}` : ""}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>

            <Tarjeta clase="md:col-span-2" titulo={t("Valoraciones recientes del cliente / dirección")}>
              {valoraciones.total === 0 ? (
                <p className="mt-2 text-xs text-[#5D645B]">{t("Sin valoraciones todavía.")}</p>
              ) : (
                <>
                  <p className="mt-1 text-[11px] text-[#5D645B]">
                    {t("Favorita")}: {valoraciones.favorita} · {t("Posible")}: {valoraciones.posible} · {t("Descartada")}: {valoraciones.descartada}
                  </p>
                  <ul className="mt-2 grid gap-2 md:grid-cols-2">
                    {valoraciones.recientes.map((v) => (
                      <li className="min-w-0 border-l-2 border-[#C5A45D] pl-2.5 text-xs" key={`${v.localizacionId}-${v.proyecto}-${v.revisor}`}>
                        <p>
                          <button className="font-semibold text-[#14362B] underline" onClick={() => onAbrirLocalizacion(v.localizacionId)} type="button">
                            {v.localizacion}
                          </button>
                          <span className="text-[#31382f]"> · {t(etiquetaValorCliente(v.valor) || "Comentario")}</span>
                        </p>
                        <p className="font-mono text-[10px] text-[#6B6962]">
                          {v.nombre || t("Cliente / dirección")} · {new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(v.t))}
                        </p>
                        {v.reacciones && <p className="text-[11px] text-[#5D645B]">{v.reacciones.map((r) => t(r)).join(" · ")}</p>}
                        {v.nota && <p className="leading-5 text-[#31382f] [overflow-wrap:anywhere]">«{v.nota}»</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Tarjeta>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
