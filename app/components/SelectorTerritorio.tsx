"use client";

// Selector de comunidad autónoma y provincia / isla (Canarias, por islas). Sirve para filtrar el catálogo y para asignar el
// territorio en los formularios. No guarda nada por sí mismo: el territorio se deriva de las coordenadas y el municipio.
import { COMUNIDADES_TERRITORIO, ETIQUETA_UNIDAD, comunidadPorId, unidadesDe, type ComunidadId, type FiltroTerritorio } from "@/lib/territorio";
import { useIdioma } from "./IdiomaContexto";

export function SelectorTerritorio({
  valor,
  onChange,
  claseCampo,
  etiquetaClase,
  conTodas = false,
  prefijo = "territorio",
  className = "grid grid-cols-2 gap-3",
}: {
  valor: FiltroTerritorio;
  onChange: (valor: FiltroTerritorio) => void;
  claseCampo: string;
  etiquetaClase?: string;
  /** En filtros: «Todas las comunidades» / «Todas». En formularios no hay vacío. */
  conTodas?: boolean;
  prefijo?: string;
  className?: string;
}) {
  const { t } = useIdioma();
  const unidades = valor.comunidad ? unidadesDe(valor.comunidad) : [];
  const etiquetaUnidad = valor.comunidad ? ETIQUETA_UNIDAD[valor.comunidad] : "Provincia / isla";
  return (
    <div className={className} data-selector-territorio={prefijo}>
      <label className={etiquetaClase}>
        {t("Comunidad autónoma")}
        <select
          className={`mt-1 ${claseCampo}`}
          data-territorio-comunidad=""
          onChange={(evento) => onChange({ comunidad: evento.target.value as ComunidadId | "", unidad: "" })}
          value={valor.comunidad}
        >
          {conTodas && <option value="">{t("Todas las comunidades")}</option>}
          {!conTodas && valor.comunidad === "" && <option value="">{t("Sin asignar")}</option>}
          {COMUNIDADES_TERRITORIO.map((comunidad) => (
            <option key={comunidad.id} value={comunidad.id}>
              {t(comunidad.nombre)}
            </option>
          ))}
        </select>
      </label>
      <label className={etiquetaClase}>
        {t(etiquetaUnidad)}
        <select
          className={`mt-1 ${claseCampo}`}
          data-territorio-unidad=""
          disabled={!valor.comunidad}
          onChange={(evento) => onChange({ comunidad: valor.comunidad, unidad: evento.target.value })}
          value={valor.unidad}
        >
          <option value="">{conTodas ? t("Todas") : t("Sin asignar")}</option>
          {unidades.map((unidad) => (
            <option key={unidad.id} value={unidad.id}>
              {unidad.nombre}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export const nombreComunidad = (id: string) => comunidadPorId(id)?.nombre ?? "";
