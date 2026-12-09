"use client";

import { tipologiaPortada, type TipologiaPortada } from "@/lib/portada-arquitectonica";
import { useIdioma } from "./IdiomaContexto";

// Siluetas de línea (plano de alzado) por tipología, en un lienzo 240×135 (16:9). Todo es trazo fino, sin relleno,
// para que se lean como un plano de arquitecto sobre el verde bosque y no compitan con las fotografías reales.
const DIBUJOS: Record<TipologiaPortada, React.ReactNode> = {
  patio: (
    <>
      <path d="M40 120V44l80-22 80 22v76M40 44h160M62 120V62M178 120V62M62 62h116" />
      <path d="M84 120V86a14 14 0 0 1 28 0v34M128 120V86a14 14 0 0 1 28 0v34" />
      <path d="M62 78h22M156 78h22M96 56v6M144 56v6" />
      <circle cx="120" cy="104" r="6" />
      <path d="M20 120h200" />
    </>
  ),
  azotea: (
    <>
      <path d="M14 120h212M30 120V70h58v50M88 70h40v50M128 50h82v70" />
      <path d="M142 50V36h54v14M150 36v-8M188 36v-8" />
      <path d="M40 120V84h14v36M96 120V84h24v36M144 120V66M176 120V66M144 82h32M144 98h32" />
      <path d="M60 70l-6-14M72 70l6-18M80 70l8-10" />
      <circle cx="198" cy="26" r="8" />
    </>
  ),
  industrial: (
    <>
      <path d="M16 120h208M24 120V62l32-16v16l32-16v16l32-16v16l32-16v16l32-16v60" />
      <path d="M44 120V92h44v28M96 120V92h44v28M44 106h44M96 106h44" />
      <path d="M176 120V80h34v40M176 100h34" />
      <path d="M200 46V24h10v22M196 24h18" />
    </>
  ),
  comercio: (
    <>
      <path d="M26 120h188M34 120V44h172v76" />
      <path d="M34 62h172M34 54h172" />
      <path d="M48 62v-8M72 62v-8M96 62v-8M120 62v-8M144 62v-8M168 62v-8M192 62v-8" />
      <path d="M50 120V80h78v40M89 80v40M146 120V80h44v40" />
      <path d="M62 44V34h52v10" />
      <circle cx="168" cy="100" r="7" />
    </>
  ),
  vivienda: (
    <>
      <path d="M22 120h196M44 120V40h152v80" />
      <path d="M44 60h152M44 80h152M44 100h152M92 40v80M140 40v80" />
      <path d="M58 52h22M106 52h22M154 52h22M58 72h22M106 72h22M154 72h22M58 92h22M106 92h22" />
      <path d="M154 120v-20h22v20" />
      <path d="M52 40V30h136v10" />
    </>
  ),
  institucional: (
    <>
      <path d="M18 120h204M24 108h192M30 96h180" />
      <path d="M44 96V58h152v38M44 58l76-30 76 30" />
      <path d="M62 96V58M88 96V58M114 96V58M126 96V58M152 96V58M178 96V58" />
      <path d="M120 52a8 8 0 1 0 0 .1" />
      <path d="M104 120v-12M136 120v-12" />
    </>
  ),
  calle: (
    <>
      <path d="M10 120h220M10 128h220" />
      <path d="M28 120V54h56v66M52 54V42M28 78h56M28 98h56M120 120V30h64v90M152 30V18M120 56h64M120 84h64" />
      <path d="M196 120V70M196 70c-12 0-18-8-18-18M196 70c12 0 18-8 18-18" />
      <path d="M214 120V86h8v34" />
      <path d="M96 128h6M110 128h6M124 128h6" />
    </>
  ),
  parque: (
    <>
      <path d="M12 120h216" />
      <path d="M52 120V86M52 86c-18 0-26-14-26-28 0-12 10-22 26-22s26 10 26 22c0 14-8 28-26 28" />
      <path d="M130 120V80M130 80c-22 0-32-16-32-34 0-14 12-26 32-26s32 12 32 26c0 18-10 34-32 34" />
      <path d="M190 120V96M190 96c-12 0-18-8-18-18 0-9 7-16 18-16s18 7 18 16c0 10-6 18-18 18" />
      <path d="M72 120c14-6 40-6 56 0M150 120c12-4 26-4 36 0" />
    </>
  ),
  generica: (
    <>
      <path d="M20 120h200M52 120V50h72v70M124 120V74h64v46" />
      <path d="M52 50l36-20 36 20M66 66h44M66 82h44M66 98h44M138 90h38M138 104h38" />
      <path d="M88 120v-14" />
    </>
  ),
};

/** Fondo de plano (retícula + cotas) y silueta arquitectónica de la tipología; sustituye a la foto cuando no la hay. */
export default function PortadaArquitectonica({ categoria, nombre, grande = false, latitud, longitud }: { categoria: string; nombre?: string; grande?: boolean; latitud?: number | null; longitud?: number | null }) {
  const { t } = useIdioma();
  const tipologia = tipologiaPortada(categoria, nombre);
  const coordenadas = Number.isFinite(latitud) && Number.isFinite(longitud) ? `${Math.abs(latitud as number).toFixed(4)}° ${(latitud as number) >= 0 ? "N" : "S"} · ${Math.abs(longitud as number).toFixed(4)}° ${(longitud as number) >= 0 ? "E" : "O"}` : null;
  return (
    <span aria-hidden="true" className="portada-arq absolute inset-0 overflow-hidden bg-[#183327]" data-tipologia={tipologia}>
      <span
        className="absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.9) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)",
          backgroundSize: grande ? "96px 96px, 96px 96px, 24px 24px, 24px 24px" : "64px 64px, 64px 64px, 16px 16px, 16px 16px",
          backgroundPosition: "-1px -1px",
        }}
      />
      <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,rgba(217,185,140,0.10),transparent_60%)]" />
      {/* Retícula de cámara: tercios, cruz central, marcas de encuadre y escala de coordenadas A–H / 1–6 */}
      <svg aria-hidden="true" className="plano-camara" fill="none" preserveAspectRatio="none" stroke="currentColor" strokeWidth="1" viewBox="0 0 240 135" vectorEffect="non-scaling-stroke">
        <path d="M80 0V135M160 0V135M0 45H240M0 90H240" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" opacity="0.55" />
        <path d="M120 62V73M114.5 67.5H125.5" vectorEffect="non-scaling-stroke" />
        <path d="M8 20V8H20M220 8H232V20M232 115V127H220M20 127H8V115" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="plano-barrido" />
      {["A", "B", "C", "D", "E", "F", "G", "H"].map((letra, i) => (
        <span className="plano-etiqueta" key={letra} style={{ left: `${6 + i * 11.8}%`, top: "2.5%" }}>
          {letra}
        </span>
      ))}
      {[1, 2, 3, 4, 5, 6].map((numero, i) => (
        <span className="plano-etiqueta" key={numero} style={{ right: "1.5%", top: `${14 + i * 14}%` }}>
          {numero}
        </span>
      ))}
      <svg
        className={`plano-dibujo absolute text-[#D9B98C]/70 ${grande ? "bottom-8 right-6 h-[72%]" : "bottom-6 right-3 h-[62%]"} w-auto`}
        fill="none"
        preserveAspectRatio="xMaxYMax meet"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
        viewBox="0 0 240 135"
      >
        {DIBUJOS[tipologia]}
      </svg>
      {/* Cota de plano: línea fina con extremos y rótulo técnico */}
      <span className={`plano-cota absolute inset-x-0 flex items-center gap-2 text-white/40 ${grande ? "bottom-5 px-6" : "bottom-3 px-3.5"}`}>
        <span className="h-2 w-px bg-current" />
        <span className="h-px flex-1 bg-current opacity-60" />
        <span className="meta-tecnica plano-rec plano-rotulo text-[8.5px] font-semibold tracking-[0.2em]">{t("Pendiente de foto")}</span>
        <span className="h-px w-6 bg-current opacity-60" />
        <span className="h-2 w-px bg-current" />
      </span>
      <span className={`absolute left-0 top-0 ${grande ? "p-5" : "p-3 pt-14"}`}>
        <span className="meta-tecnica block text-[9px] font-semibold tracking-[0.24em] text-[#D9B98C]">{t("LocaMAD · Localización")}</span>
        <span className={`mt-1 line-clamp-2 block pb-[0.12em] font-serif italic leading-[1.2] text-white ${grande ? "text-3xl" : "text-xl"}`}>{categoria || t("Localización")}</span>
        {coordenadas && <span className="meta-tecnica mt-1 block text-[8px] font-medium tracking-[0.18em] text-white/50">{coordenadas}</span>}
      </span>
    </span>
  );
}
