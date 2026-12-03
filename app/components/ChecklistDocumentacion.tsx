"use client";

// Checklist rápido de documentación habitual para preparar el expediente antes de entrar al formulario del trámite.
// SOLO equipo interno (lo montan la Ventanilla de Permisos y el gestor de permisos, que no se muestran a clientes).
import { useId, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { DOCUMENTOS_TRAMITE, type DocumentoTramite } from "@/lib/tramite-permiso";

export default function ChecklistDocumentacion({
  marcados,
  onCambiar,
  deshabilitado = false,
}: {
  /** Documentos ya preparados. Sin este valor la lista funciona con estado propio (no se guarda en ninguna ficha). */
  marcados?: readonly DocumentoTramite[];
  onCambiar?: (documento: DocumentoTramite, marcado: boolean) => void;
  deshabilitado?: boolean;
}) {
  const { t } = useIdioma();
  const base = useId();
  const [locales, setLocales] = useState<readonly DocumentoTramite[]>([]);
  const actuales = marcados ?? locales;
  const preparados = DOCUMENTOS_TRAMITE.filter((documento) => actuales.includes(documento.id)).length;

  const cambiar = (documento: DocumentoTramite, marcado: boolean) => {
    if (onCambiar) onCambiar(documento, marcado);
    else setLocales((previos) => (marcado ? [...previos.filter((id) => id !== documento), documento] : previos.filter((id) => id !== documento)));
  };

  return (
    <section aria-label={t("Documentación habitual")} className="border border-[#D6D3D1]/70 bg-white p-3" data-checklist-documentacion="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
          <ClipboardCheck aria-hidden="true" size={13} /> {t("Checklist de documentación")}
        </h4>
        <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${preparados === DOCUMENTOS_TRAMITE.length ? "bg-[#e1f0e5] text-[#2c6b44]" : "bg-[#fbf0d2] text-[#8a6410]"}`} data-checklist-progreso={preparados}>
          {preparados}/{DOCUMENTOS_TRAMITE.length} {t("listos")}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-4 text-[#5D645B]">{t("Prepara estos documentos antes de entrar al formulario.")}</p>
      <ul className="mt-2 space-y-1.5">
        {DOCUMENTOS_TRAMITE.map((documento) => {
          const id = `${base}-${documento.id}`;
          return (
            <li key={documento.id}>
              <label className="flex min-h-9 cursor-pointer items-start gap-2 text-xs leading-5 text-[#31382f]" htmlFor={id}>
                <input
                  checked={actuales.includes(documento.id)}
                  className="mt-0.5 size-4 shrink-0 accent-[#14362B]"
                  data-documento-tramite={documento.id}
                  disabled={deshabilitado}
                  id={id}
                  onChange={(evento) => cambiar(documento.id, evento.target.checked)}
                  type="checkbox"
                />
                <span className={actuales.includes(documento.id) ? "text-[#5D645B] line-through decoration-[#14362B]/40" : ""}>{t(documento.etiqueta)}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
