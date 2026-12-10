"use client";

import { useEffect } from "react";
import { Lock } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { purgarCopiaSensible } from "./RegistroServiceWorker";

const DESTINO = "/login?caducada=1";

/** Sustituye a la app cuando la sesión ya no vale: borra la copia local sensible y lleva al acceso en cuanto haya red. */
export default function SesionCaducada() {
  const { t } = useIdioma();

  useEffect(() => {
    let vigente = true;
    const irAlAcceso = () => window.location.replace(DESTINO);
    void purgarCopiaSensible().then(() => {
      if (vigente && navigator.onLine) irAlAcceso();
    });
    window.addEventListener("online", irAlAcceso);
    return () => {
      vigente = false;
      window.removeEventListener("online", irAlAcceso);
    };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[#F5F3EE] px-5 text-[#111111]">
      <div className="w-full max-w-[420px] border border-[#D6D3D1] bg-[#FBFAF6] px-7 py-8 text-center shadow-sm">
        <Lock aria-hidden="true" className="mx-auto text-[#1B3B2B]" size={22} />
        <h1 className="mt-3 font-serif text-2xl leading-tight">{t("Tu sesión ha caducado")}</h1>
        <p className="mt-3 text-sm leading-6 text-[#4B4A45]">{t("Se ha borrado la copia de consulta de este dispositivo. Los cambios sin sincronizar se conservan y se enviarán al volver a entrar.")}</p>
        <a className="mt-6 flex h-11 items-center justify-center bg-[#1B3B2B] font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#14362B]" href={DESTINO}>
          {t("Volver a iniciar sesión")}
        </a>
      </div>
    </main>
  );
}
