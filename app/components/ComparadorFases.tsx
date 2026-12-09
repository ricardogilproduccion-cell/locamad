"use client";

import { useRef, useState, type KeyboardEvent as EventoTeclado, type PointerEvent as EventoPuntero } from "react";
import { ArrowLeftRight, ChevronsLeftRight, Columns2, SplitSquareHorizontal, X } from "lucide-react";
import ImagenSegura from "./ImagenSegura";
import { etiquetaFase, faseDe, parejaDeComparacion, type FasesFoto } from "@/lib/fases-foto";
import { pieDe, type PiesFoto } from "@/lib/pies-foto";

const PASO = 3;
const PASO_GRANDE = 10;
const limitar = (valor: number) => Math.min(100, Math.max(0, valor));

type Modo = "lado" | "deslizador";

/**
 * «Comparar dos fotos»: contrasta el estado original del espacio con las pruebas de luz, la ambientación o la entrega final.
 * Dos modos: lado a lado, o un deslizador sobre las dos fotos superpuestas (ratón, dedo o flechas del teclado).
 * Arranca con la primera foto del scouting inicial frente a la fase más avanzada que tenga fotos.
 */
export default function ComparadorFases({ fotos, fases, pies, nombre, onCerrar }: { fotos: readonly string[]; fases: FasesFoto; pies?: PiesFoto; nombre: string; onCerrar: () => void }) {
  const [inicial] = useState(() => parejaDeComparacion(fotos, fases));
  const [izquierda, setIzquierda] = useState(inicial[0]);
  const [derecha, setDerecha] = useState(inicial[1]);
  const [modo, setModo] = useState<Modo>("lado");
  const [posicion, setPosicion] = useState(50);
  const [arrastrando, setArrastrando] = useState(false);
  const marco = useRef<HTMLDivElement>(null);

  const a = Math.min(izquierda, fotos.length - 1);
  const b = Math.min(derecha, fotos.length - 1);
  const rotulo = (indice: number) => {
    const foto = fotos[indice];
    return foto ? `${etiquetaFase(faseDe(fases, foto))}${pieDe(pies, foto) ? ` · ${pieDe(pies, foto)}` : ""}` : "";
  };
  const opciones = fotos.map((foto, indice) => (
    <option key={indice} value={indice}>
      {indice + 1}. {etiquetaFase(faseDe(fases, foto))}
      {pieDe(pies, foto) ? ` · ${pieDe(pies, foto)}` : ""}
    </option>
  ));

  const desdePuntero = (evento: { clientX: number }) => {
    const caja = marco.current?.getBoundingClientRect();
    if (caja && caja.width > 0) setPosicion(limitar(((evento.clientX - caja.left) / caja.width) * 100));
  };
  const alPulsar = (evento: EventoPuntero<HTMLDivElement>) => {
    evento.currentTarget.setPointerCapture(evento.pointerId);
    setArrastrando(true);
    desdePuntero(evento);
  };
  const alSoltar = (evento: EventoPuntero<HTMLDivElement>) => {
    setArrastrando(false);
    if (evento.currentTarget.hasPointerCapture(evento.pointerId)) evento.currentTarget.releasePointerCapture(evento.pointerId);
  };
  const alTecla = (evento: EventoTeclado<HTMLDivElement>) => {
    const paso = evento.shiftKey ? PASO_GRANDE : PASO;
    if (evento.key === "ArrowLeft") setPosicion((actual) => limitar(actual - paso));
    else if (evento.key === "ArrowRight") setPosicion((actual) => limitar(actual + paso));
    else if (evento.key === "Home") setPosicion(0);
    else if (evento.key === "End") setPosicion(100);
    else return;
    evento.preventDefault();
  };

  const clase = "h-9 rounded-md border border-[#D6D3D1]/70 bg-white px-2 text-xs text-[#111111] outline-none focus:border-[#14362B]";
  const boton = "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors";

  return (
    <div aria-label={`Comparar fotos · ${nombre}`} className="mt-3 border border-[#D6D3D1]/70 bg-white p-3" data-comparador-fases="" role="group">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#31382f]">
          <span className="grid size-5 place-items-center rounded-full bg-[#14362B] text-[10px] text-white">A</span>
          <select aria-label="Foto A" className={`${clase} max-w-[40vw] sm:max-w-[14rem]`} data-comparador-a="" onChange={(e) => setIzquierda(Number(e.target.value))} value={a}>
            {opciones}
          </select>
        </label>
        <button
          aria-label="Intercambiar las dos fotos"
          className="grid size-9 place-items-center rounded-full border border-[#14362B]/20 bg-white text-[#14362B] hover:bg-[#F4F1EA]"
          onClick={() => {
            setIzquierda(b);
            setDerecha(a);
          }}
          type="button"
        >
          <ArrowLeftRight aria-hidden="true" size={14} />
        </button>
        <label className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#31382f]">
          <span className="grid size-5 place-items-center rounded-full bg-[#14362B] text-[10px] text-white">B</span>
          <select aria-label="Foto B" className={`${clase} max-w-[40vw] sm:max-w-[14rem]`} data-comparador-b="" onChange={(e) => setDerecha(Number(e.target.value))} value={b}>
            {opciones}
          </select>
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button aria-pressed={modo === "lado"} className={`${boton} ${modo === "lado" ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#14362B]/20 bg-white text-[#14362B] hover:bg-[#F4F1EA]"}`} data-modo-lado="" onClick={() => setModo("lado")} type="button">
            <Columns2 aria-hidden="true" size={13} /> Lado a lado
          </button>
          <button aria-pressed={modo === "deslizador"} className={`${boton} ${modo === "deslizador" ? "border-[#14362B] bg-[#14362B] text-white" : "border-[#14362B]/20 bg-white text-[#14362B] hover:bg-[#F4F1EA]"}`} data-modo-deslizador="" onClick={() => setModo("deslizador")} type="button">
            <SplitSquareHorizontal aria-hidden="true" size={13} /> Deslizador
          </button>
          <button className={`${boton} border-[#D6D3D1]/70 bg-white text-[#596158] hover:bg-[#F4F1EA]`} onClick={onCerrar} type="button">
            <X aria-hidden="true" size={13} /> Cerrar
          </button>
        </div>
      </div>

      {modo === "lado" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2" data-comparador-lado="">
          {[a, b].map((indice, posicionFoto) => (
            <figure className="m-0" key={`${posicionFoto}-${indice}`}>
              <div className="relative aspect-[4/3] overflow-hidden bg-[#EDECE8]">
                <ImagenSegura alt={rotulo(indice)} className="size-full object-cover" draggable={false} src={fotos[indice]} />
                <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  <b className="mr-1 text-[#E6B878]">{posicionFoto === 0 ? "A" : "B"}</b>
                  {etiquetaFase(faseDe(fases, fotos[indice]))}
                </span>
              </div>
              {pieDe(pies, fotos[indice]) && <figcaption className="mt-1 font-serif text-xs italic text-[#6B6962]">{pieDe(pies, fotos[indice])}</figcaption>}
            </figure>
          ))}
        </div>
      ) : (
        <div className="mt-3" data-comparador-deslizador="">
          <div
            className="relative aspect-[4/3] max-h-[70vh] w-full cursor-ew-resize touch-pan-y select-none overflow-hidden bg-black sm:aspect-[16/10]"
            onPointerCancel={alSoltar}
            onPointerDown={alPulsar}
            onPointerMove={(evento) => arrastrando && desdePuntero(evento)}
            onPointerUp={alSoltar}
            ref={marco}
          >
            <ImagenSegura alt={rotulo(b)} className="pointer-events-none absolute inset-0 size-full object-cover" draggable={false} key={fotos[b]} src={fotos[b]} />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - posicion}% 0 0)` }}>
              <ImagenSegura alt={rotulo(a)} className="pointer-events-none absolute inset-0 size-full object-cover" draggable={false} key={fotos[a]} src={fotos[a]} />
            </div>
            <span className="pointer-events-none absolute left-2 top-2 max-w-[44%] truncate rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white">
              <b className="mr-1 text-[#E6B878]">A</b>
              {rotulo(a)}
            </span>
            <span className="pointer-events-none absolute right-2 top-2 max-w-[44%] truncate rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white">
              <b className="mr-1 text-[#E6B878]">B</b>
              {rotulo(b)}
            </span>
            <div
              aria-label="Deslizador de comparación"
              aria-orientation="horizontal"
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={Math.round(posicion)}
              aria-valuetext={`${Math.round(posicion)} % A · ${Math.round(100 - posicion)} % B`}
              className="absolute inset-y-0 w-11 -translate-x-1/2 outline-none"
              onKeyDown={alTecla}
              role="slider"
              style={{ left: `${posicion}%` }}
              tabIndex={0}
            >
              <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgb(0_0_0/0.55)]" />
              <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#1B3B2B] shadow-lg">
                <ChevronsLeftRight aria-hidden="true" size={18} />
              </span>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-[#5D645B]">Arrastra el deslizador o usa ← → (Mayús para saltos grandes).</p>
        </div>
      )}
    </div>
  );
}
