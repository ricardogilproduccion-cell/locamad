"use client";

import { useState, type FormEvent } from "react";
import { formatoEuros } from "@/lib/gestion-localizacion";
import type { Compromiso } from "@/lib/presupuesto-proyecto";
import { useIdioma } from "./IdiomaContexto";

const euros = (valor: number) => formatoEuros.format(valor);
const rotulo = "text-[9px] font-bold uppercase tracking-[0.14em] text-[#7D5A30]";
const cifra = "font-serif text-lg leading-tight text-[#14362B]";

/** Resumen discreto de las tarifas del proyecto activo, con presupuesto máximo opcional. Solo roles de gestión. */
export default function BarraPresupuesto({
  compromiso,
  maximo,
  onCambiarMaximo,
  onDetalle,
  guardadoEnProyecto,
}: {
  compromiso: Compromiso;
  maximo: number | null;
  guardadoEnProyecto: boolean;
  onCambiarMaximo: (valor: number | null) => void;
  onDetalle: () => void;
}) {
  const { t } = useIdioma();
  const [editando, setEditando] = useState(false);
  const { comprometido, negociacion } = compromiso;
  const margen = maximo !== null ? maximo - comprometido : null;
  const porcentaje = maximo !== null && maximo > 0 ? Math.round((comprometido / maximo) * 100) : null;
  const ancho = (valor: number) => (maximo !== null && maximo > 0 ? Math.min(100, (valor / maximo) * 100) : 0);
  const excedido = margen !== null && margen < 0;

  const guardar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const texto = String(new FormData(evento.currentTarget).get("maximo") ?? "").trim();
    const numero = Number(texto);
    onCambiarMaximo(texto === "" || !Number.isFinite(numero) || numero <= 0 ? null : numero);
    setEditando(false);
  };

  return (
    <section aria-label={t("Presupuesto de localizaciones")} className="rounded-xl border border-[#D6D3D1]/70 bg-white px-3.5 py-2.5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-1.5">
        <p data-comprometido>
          <span className={`block ${rotulo}`}>
            {t("Aprobadas")} · {compromiso.aprobadas}
          </span>
          <span className={cifra}>{euros(comprometido)}</span>
        </p>
        <p data-negociacion>
          <span className={`block ${rotulo}`}>
            {t("En gestión / valoración")} · {compromiso.enNegociacion}
          </span>
          <span className={`${cifra} text-[#6B6962]`}>{euros(negociacion)}</span>
        </p>
        <p data-total>
          <span className={`block ${rotulo}`}>{t("Total proyectado")}</span>
          <span className={cifra}>{euros(compromiso.total)}</span>
        </p>
        <div className="ml-auto flex items-center gap-3 text-[11px] font-semibold text-[#14362B]">
          {!editando && (
            <button className="underline underline-offset-2" onClick={() => setEditando(true)} type="button">
              {maximo === null ? t("Fijar presupuesto objetivo") : `${t("Objetivo")} ${euros(maximo)}`}
            </button>
          )}
          <button className="underline underline-offset-2" onClick={onDetalle} type="button">
            {t("Detalle")}
          </button>
        </div>
      </div>

      {editando && (
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={guardar}>
          <label className={`flex flex-col gap-1 ${rotulo}`}>
            {t("Presupuesto objetivo de localizaciones (€)")}
            <input
              autoFocus
              className="h-8 w-44 rounded-md border border-[#D6D3D1]/70 bg-white px-2 text-sm font-normal text-[#111111] outline-none focus:border-[#14362B]"
              defaultValue={maximo ?? ""}
              min={0}
              name="maximo"
              step="any"
              type="number"
            />
          </label>
          <button className="h-8 rounded-md bg-[#14362B] px-3 text-xs font-semibold text-white" type="submit">
            {t("Guardar")}
          </button>
          <button className="h-8 rounded-md border border-[#D6D3D1]/70 px-3 text-xs font-semibold text-[#14362B]" onClick={() => setEditando(false)} type="button">
            {t("Cancelar")}
          </button>
          <span className="text-[10px] text-[#6B6962]">{t("Déjalo vacío para quitarlo.")}</span>
        </form>
      )}

      {porcentaje !== null && margen !== null && (
        <div className="mt-2">
          <div aria-label={`${t("Consumido")} ${porcentaje}%`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={Math.min(100, porcentaje)} className="barra-presupuesto" role="progressbar">
            <span className="barra-presupuesto-negociacion" style={{ width: `${ancho(comprometido + negociacion)}%` }} />
            <span className={excedido ? "barra-presupuesto-excedido" : "barra-presupuesto-comprometido"} style={{ width: `${ancho(comprometido)}%` }} />
          </div>
          <p className="mt-1 flex flex-wrap justify-between gap-x-3 text-[11px]" data-margen>
            <span className="font-semibold text-[#2B2F2A]">
              {porcentaje}% {t("consumido")}
            </span>
            <span className={`font-semibold ${excedido ? "text-[#9A3B2C]" : "text-[#2C6B44]"}`}>
              {excedido ? `${t("Excedido en")} ${euros(-margen)}` : `${t("Margen disponible")} ${euros(margen)}`}
            </span>
          </p>
          {!excedido && negociacion > margen && <p className="text-[11px] text-[#7A4E14]">{t("El total proyectado supera el objetivo.")}</p>}
        </div>
      )}

      {(compromiso.fianzaComprometida > 0 || compromiso.fianzaNegociacion > 0) && (
        <p className="mt-1.5 text-[11px] text-[#2B2F2A]" data-fianzas>
          <span className={rotulo}>{t("Fianzas a depositar")}</span>{" "}
          {euros(compromiso.fianzaComprometida)} {t("aprobadas")}
          {compromiso.fianzaNegociacion > 0 ? ` · ${euros(compromiso.fianzaNegociacion)} ${t("en gestión / valoración")}` : ""} · {t("se devuelven: no cuentan en el total")}
        </p>
      )}

      <p className="mt-1.5 text-[10px] text-[#6B6962]">
        {t("Tarifas por jornadas, tasas reales y costes extra registrados en cada ficha.")}
        {compromiso.sinTarifa > 0 && ` ${compromiso.sinTarifa} ${t("sin tarifa.")}`}
        {compromiso.porHoraOBloque > 0 && ` ${compromiso.porHoraOBloque} ${t("con tarifa por hora o bloque, sin sumar.")}`}
        {maximo !== null && ` ${t(guardadoEnProyecto ? "Objetivo guardado en el proyecto." : "Objetivo guardado solo en este navegador.")}`}
      </p>
    </section>
  );
}
