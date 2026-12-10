"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Heart, ThumbsDown, ThumbsUp } from "lucide-react";
import { useIdioma } from "./IdiomaContexto";
import { MAX_NOMBRE_REVISOR, MAX_NOTA_CLIENTE, VALORES_CLIENTE, esValorCliente, type ValorCliente } from "@/lib/valoracion-cliente";

// Selector de valoración para quien revisa (enlace de cliente o invitado de consulta). Solo conoce SU propia valoración,
// que guarda en este navegador para volver a verla: nunca recibe las de otras personas ni nada de la ficha.

const CLAVE_REVISOR = "locamad-sala:revisor";
const CLAVE_NOMBRE = "locamad-sala:nombre";
const claveMias = (proyecto: string) => `locamad-sala:mias:${proyecto}`;
const CAMBIO = "locamad-sala:cambio";

const ICONOS = { favorita: Heart, posible: ThumbsUp, descartada: ThumbsDown } as const;

interface Mia {
  valor: ValorCliente;
  nota: string;
}

const leer = (clave: string): string => {
  try {
    return window.localStorage.getItem(clave) ?? "";
  } catch {
    return "";
  }
};

const guardar = (clave: string, valor: string) => {
  try {
    window.localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento: la valoración llega igual a producción, solo no se recordará aquí.
  }
};

const suscribir = (avisar: () => void) => {
  window.addEventListener(CAMBIO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(CAMBIO, avisar);
    window.removeEventListener("storage", avisar);
  };
};

const mapaDe = (texto: string): Record<string, unknown> => {
  try {
    const valor = JSON.parse(texto || "{}") as unknown;
    return typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

function idRevisor(): string {
  const previo = leer(CLAVE_REVISOR);
  if (/^[A-Za-z0-9-]{8,40}$/.test(previo)) return previo;
  const nuevo = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  guardar(CLAVE_REVISOR, nuevo);
  return nuevo;
}

export default function SelectorValoracion({ proyectoId, localizacionId, nombre, compacto = false }: { proyectoId: string; localizacionId: string; nombre: string; compacto?: boolean }) {
  const { t } = useIdioma();
  const id = useId();
  const textoMias = useSyncExternalStore(suscribir, () => leer(claveMias(proyectoId)), () => "");
  const nombreGuardado = useSyncExternalStore(suscribir, () => leer(CLAVE_NOMBRE), () => "");
  const guardada = useMemo<Mia | null>(() => {
    const mia = mapaDe(textoMias)[localizacionId] as Partial<Mia> | undefined;
    return mia && esValorCliente(mia.valor) ? { valor: mia.valor, nota: typeof mia.nota === "string" ? mia.nota : "" } : null;
  }, [textoMias, localizacionId]);

  // Lo que se está editando y aún no se ha enviado.
  const [borrador, setBorrador] = useState<{ valor: ValorCliente; nota: string } | null>(null);
  const [firma, setFirma] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const actual = borrador ?? guardada;
  const quien = firma ?? nombreGuardado;

  const elegir = (valor: ValorCliente) => {
    setAviso(null);
    setBorrador({ valor, nota: actual?.nota ?? "" });
  };

  const enviar = async () => {
    if (!borrador || enviando) return;
    setEnviando(true);
    setAviso(null);
    try {
      const respuesta = await fetch("/api/valoracion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proyecto: proyectoId, localizacion: localizacionId, revisor: idRevisor(), nombre: quien.trim(), valor: borrador.valor, nota: borrador.nota.trim() }),
      });
      const cuerpo = (await respuesta.json().catch(() => ({}))) as { error?: string };
      if (!respuesta.ok) {
        setAviso({ tipo: "error", texto: cuerpo.error ?? "No se pudo guardar la valoración. Inténtalo de nuevo." });
        return;
      }
      guardar(CLAVE_NOMBRE, quien.trim());
      guardar(claveMias(proyectoId), JSON.stringify({ ...mapaDe(leer(claveMias(proyectoId))), [localizacionId]: { valor: borrador.valor, nota: borrador.nota.trim() } }));
      window.dispatchEvent(new Event(CAMBIO));
      setBorrador(null);
      setAviso({ tipo: "ok", texto: "Valoración enviada a producción." });
    } catch {
      setAviso({ tipo: "error", texto: "Sin conexión: no se pudo enviar. Inténtalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="vc locamad-no-print" data-compacto={compacto ? "true" : "false"} data-valoracion-cliente={localizacionId}>
      <div aria-label={`${t("Tu valoración de")} ${nombre}`} className="vc-opciones" role="group">
        {VALORES_CLIENTE.map((opcion) => {
          const Icono = ICONOS[opcion.id];
          return (
            <button aria-pressed={actual?.valor === opcion.id} className="vc-opcion" data-valor={opcion.id} key={opcion.id} onClick={() => elegir(opcion.id)} type="button">
              <Icono aria-hidden="true" size={13} /> {t(compacto ? opcion.corta : opcion.etiqueta)}
            </button>
          );
        })}
      </div>

      {borrador ? (
        <div className="vc-detalle">
          <label htmlFor={`${id}-nota`}>
            {t("Nota creativa o visual (opcional)")}
            <textarea
              id={`${id}-nota`}
              maxLength={MAX_NOTA_CLIENTE}
              onChange={(evento) => setBorrador({ ...borrador, nota: evento.target.value })}
              placeholder={t("Qué encaja o qué no: luz, textura, época, encuadre…")}
              rows={compacto ? 2 : 3}
              value={borrador.nota}
            />
          </label>
          <label htmlFor={`${id}-nombre`}>
            {t("Tu nombre (opcional)")}
            <input autoComplete="name" id={`${id}-nombre`} maxLength={MAX_NOMBRE_REVISOR} onChange={(evento) => setFirma(evento.target.value)} type="text" value={quien} />
          </label>
          <div className="vc-acciones">
            <button className="vc-enviar" disabled={enviando} onClick={() => void enviar()} type="button">
              {t(enviando ? "Enviando…" : "Enviar valoración")}
            </button>
            <button className="vc-cancelar" onClick={() => setBorrador(null)} type="button">
              {t("Cancelar")}
            </button>
          </div>
        </div>
      ) : (
        guardada && (
          <p className="vc-enviada">
            <Check aria-hidden="true" size={12} /> {t("Tu valoración")}: {t(VALORES_CLIENTE.find((v) => v.id === guardada.valor)?.corta ?? "")}
            {guardada.nota && <span> · «{guardada.nota}»</span>}
          </p>
        )
      )}
      <p aria-live="polite" className="vc-aviso" data-tipo={aviso?.tipo}>
        {aviso ? t(aviso.texto) : ""}
      </p>
    </div>
  );
}
