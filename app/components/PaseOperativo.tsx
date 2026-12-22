"use client";

import { useEffect, useState } from "react";
import { ClipboardCopy, SlidersHorizontal, X } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { textoPaseOperativo, type DatosPase } from "@/lib/pase-operativo";

/**
 * «Copiar Pase Operativo»: copia al portapapeles un mensaje limpio para WhatsApp con lo que el equipo técnico necesita para
 * llegar al set. Sin tarifas, contratos ni datos de la propiedad; el contacto operativo de set es opcional (apagado por defecto).
 * SOLO equipo interno: el llamador no lo monta para invitados ni en vista de cliente.
 */
export default function PaseOperativo({
  datos,
  onCopiado,
  clase = "boton boton-secundario",
  compacto = false,
  abierto: abiertoFuera = false,
  onCerrar,
}: {
  datos: DatosPase;
  onCopiado: (mensaje: string) => void;
  /** Clases del botón principal (por defecto, la píldora de la ficha). */
  clase?: string;
  /** Muestra solo el botón de copiar y el de ajustes en una línea compacta (tarjetas de jornada). */
  compacto?: boolean;
  /** Con `onCerrar`, quien lo monta decide cuándo se abre (menú «Documentos» de la ficha) y aquí solo se pinta el diálogo. */
  abierto?: boolean;
  onCerrar?: () => void;
}) {
  const { t } = useIdioma();
  const [interno, setInterno] = useState(false);
  const abierto = onCerrar ? abiertoFuera : interno;
  const [incluirContacto, setIncluirContacto] = useState(false);
  const [hora, setHora] = useState<string | null>(null);
  // El contacto se pide cada vez: al cerrar las opciones se desmarca, para que «Copiar» a un toque nunca lo lleve.
  const cerrarDialogo = () => {
    setIncluirContacto(false);
    if (onCerrar) onCerrar();
    else setInterno(false);
  };
  const horaActual = hora ?? datos.convocatoria ?? "";
  const hayContacto = Boolean(datos.contacto && (datos.contacto.nombre.trim() || datos.contacto.telefono.trim()));
  const texto = textoPaseOperativo({ ...datos, convocatoria: horaActual || null }, { incluirContacto: incluirContacto && hayContacto });

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      setIncluirContacto(false);
      setInterno(false);
      onCerrar?.();
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [abierto, onCerrar]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      onCopiado(t("Pase operativo copiado: listo para pegar en WhatsApp."));
    } catch {
      onCopiado(t("No se pudo copiar el pase operativo."));
    }
  };

  return (
    <>
      {!onCerrar && <span className="inline-flex shrink-0 items-center gap-1" data-pase-operativo="">
        <button className={clase} data-copiar-pase="" onClick={() => void copiar()} title={t("Mensaje listo para WhatsApp: sin tarifas ni datos de la propiedad")} type="button">
          <ClipboardCopy aria-hidden="true" size={13} /> {compacto ? t("Copiar pase") : t("Copiar Pase Operativo")}
        </button>
        <button
          aria-label={t("Opciones del pase operativo")}
          className={compacto ? "grid size-9 shrink-0 place-items-center rounded-full border border-[#14362B]/20 bg-white text-[#14362B] transition-colors hover:bg-[#F4F1EA]" : "boton boton-secundario boton-icono"}
          data-pase-opciones=""
          onClick={() => setInterno(true)}
          type="button"
        >
          <SlidersHorizontal aria-hidden="true" size={13} />
        </button>
      </span>}

      {abierto && (
        <div aria-label={t("Pase operativo")} aria-modal="true" className="fixed inset-0 z-[3000] flex items-center justify-center bg-[#0E1A15]/45 p-0 backdrop-blur-[2px] sm:p-4 print:hidden" onClick={cerrarDialogo} role="dialog">
          <div className="flex h-full max-h-[100dvh] w-full max-w-xl flex-col overflow-hidden border border-[#D6D3D1]/70 bg-[#F4F1EA] shadow-xl sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl" onClick={(evento) => evento.stopPropagation()}>
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6D3D1]/50 bg-white px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A30]">{t("Formato WhatsApp")}</p>
                <h2 className="truncate text-base font-semibold tracking-tight text-[#14362B]">{t("Pase operativo")} · {datos.lugar.nombre}</h2>
              </div>
              <button aria-label={t("Cerrar")} className="grid size-9 shrink-0 place-items-center rounded-full border border-[#D6D3D1]/70 text-[#596158] hover:bg-[#F4F1EA]" onClick={cerrarDialogo} type="button">
                <X size={18} />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              <label className="block text-[11px] font-semibold text-[#31382f]" htmlFor="pase-hora">
                {t("Hora de convocatoria")}
                <input
                  className="mt-1 h-10 w-full max-w-[10rem] border border-[#dfe3db] bg-white px-2.5 text-sm font-normal text-[#111111] outline-none focus:border-[#718a72]"
                  data-pase-hora=""
                  id="pase-hora"
                  onChange={(evento) => setHora(evento.target.value)}
                  type="time"
                  value={horaActual}
                />
              </label>
              <label className={`flex min-h-10 items-center gap-2.5 border border-[#e5e8e1] bg-white px-3 text-xs text-[#31382f] ${hayContacto ? "cursor-pointer" : "opacity-60"}`}>
                <input checked={incluirContacto && hayContacto} className="size-4 accent-[#14362B]" data-pase-contacto="" disabled={!hayContacto} onChange={(evento) => setIncluirContacto(evento.target.checked)} role="switch" type="checkbox" />
                <span>
                  {t("Incluir el contacto operativo de set")}
                  {!hayContacto && <span className="block text-[10px] text-[#5D645B]">{t("Esta localización no tiene contacto anotado.")}</span>}
                </span>
              </label>
              <p className="text-[11px] text-[#5D645B]">{t("Por defecto el pase no incluye tarifas, fianzas, contratos ni datos de la propiedad.")}</p>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border border-[#e5e8e1] bg-white p-3 font-mono text-[11px] leading-5 text-[#111111]" data-pase-vista="">
                {texto}
              </pre>
            </div>
            <footer className="flex shrink-0 justify-end gap-2 border-t border-[#D6D3D1]/50 bg-white px-4 py-3 sm:px-5">
              <button className="flex h-9 items-center rounded-full border border-[#14362B]/25 bg-white px-4 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1]" onClick={cerrarDialogo} type="button">
                {t("Cerrar")}
              </button>
              <button
                className="flex h-9 items-center gap-1.5 rounded-full bg-[#14362B] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0E271F]"
                data-copiar-pase-dialogo=""
                onClick={() => {
                  void copiar();
                  cerrarDialogo();
                }}
                type="button"
              >
                <ClipboardCopy aria-hidden="true" size={14} /> {t("Copiar Pase Operativo")}
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
