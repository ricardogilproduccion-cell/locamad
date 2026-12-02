"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { DossierLujoAjustado } from "./DossierLujo";
import { useIdioma } from "./IdiomaContexto";
import { fechaMadridIso } from "@/lib/plazos-tramitacion";
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";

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
  const { t } = useIdioma();
  const hojas = useRef<HTMLDivElement | null>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const alCerrarRef = useRef(onCerrar);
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

  const imprimir = async () => {
    setPreparando(true);
    const imagenes = Array.from(hojas.current?.querySelectorAll("img") ?? []);
    // Una foto o una tesela del mapa que no responde no debe bloquear la impresión.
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

  return createPortal(
    <div aria-label={t("Vista previa del dossier")} aria-modal="true" className="locamad-dossier-modal pr-modal pr-modal-dossier" role="dialog">
      <div className="locamad-dossier-frame pr-dossier-marco">
        <div className="locamad-dossier-toolbar pr-dossier-barra">
          <p>
            {t("Vista previa del dossier")} · {localizaciones.length} {t("Localizaciones").toLocaleLowerCase()}
          </p>
          <button className="pr-boton-principal" disabled={preparando} onClick={() => void imprimir()} type="button">
            <Printer aria-hidden="true" size={15} /> {t("Guardar PDF / Imprimir")}
          </button>
          <button aria-label={t("Cerrar vista previa")} className="pr-boton-redondo" onClick={onCerrar} ref={cerrarRef} type="button">
            <X aria-hidden="true" size={16} />
          </button>
        </div>

        <div className="locamad-dossier-scroll pr-dossier-hojas" ref={hojas}>
          <DossierLujoAjustado localizaciones={localizaciones} titulo={titulo} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
