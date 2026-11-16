'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import DocumentacionOperativa, { type PestanaDocumento } from './DocumentacionOperativa';
import type { DatosDocumento } from '@/lib/documentacion-operativa';

interface Vehiculo {
  id: string;
  nombre: string;
  longitud: number;
  cantidad: number;
  granAltura?: boolean;
}

export interface LocalizacionCalculadora {
  id: string;
  nombre: string;
  direccion: string;
  distritoBarrio: string | null;
  galiboCamionesM: number | null;
  potenciaElectricaKw: number | null;
  espacioBaseProd: boolean;
  esZbedepCentro: boolean;
  latitud?: number;
  longitud?: number;
  municipio?: string;
}

interface Alerta {
  nivel: 'roja' | 'ambar' | 'info';
  texto: string;
}

const GALIBO_MINIMO_M = 3.5;

// Estimación orientativa de tasas municipales (Ordenanza Fiscal, Ayuntamiento de Madrid).
// Valores orientativos: contrastar con la liquidación oficial antes de presupuestar.
type CategoriaFiscal = 1 | 2 | 3;
type CorteCarril = 'ninguno' | 'intermitente' | 'total';
const TASA_BASE_EXPEDIENTE_EUR = 48;
const TARIFA_M_DIA_EUR: Record<CategoriaFiscal, number> = { 1: 1.65, 2: 1.2, 3: 0.85 };
const ETIQUETA_CATEGORIA: Record<CategoriaFiscal, string> = {
  1: 'Categoría 1ª - Centro / Ejes principales',
  2: 'Categoría 2ª - Resto M-30',
  3: 'Categoría 3ª - Exterior M-30',
};
// Suplemento orientativo por día de corte (no fijado en la ordenanza consultada: ajustar aquí).
const SUPLEMENTO_CORTE_DIA_EUR: Record<CorteCarril, number> = { ninguno: 0, intermitente: 40, total: 90 };
const ETIQUETA_CORTE: Record<CorteCarril, string> = {
  ninguno: 'Sin corte de carril',
  intermitente: 'Corte intermitente de carril',
  total: 'Corte total de carril',
};

const sinTildes = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function categoriaFiscalPorDistrito(
  localizacion: Pick<LocalizacionCalculadora, 'distritoBarrio' | 'esZbedepCentro'>,
): CategoriaFiscal {
  const distrito = sinTildes(localizacion.distritoBarrio ?? '');
  if (
    localizacion.esZbedepCentro ||
    /centro|salamanca|chamberi|palacio|embajadores|cortes|justicia|universidad|\bsol\b/.test(distrito)
  ) {
    return 1;
  }
  if (/arganzuela|retiro|tetuan|chamartin/.test(distrito)) return 2;
  return 3;
}

const formatearEuros = (valor: number) =>
  valor.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const RESERVA_SIN_BASE_M = 25;

const VEHICULOS_INICIALES: Vehiculo[] = [
  { id: 'luz', nombre: 'Camión Iluminación / Grip', longitud: 11, cantidad: 0, granAltura: true },
  { id: 'gen', nombre: 'Grupo electrógeno', longitud: 9, cantidad: 0 },
  { id: 'cam', nombre: 'Camión Cámara / Maquinaria', longitud: 8, cantidad: 0 },
  { id: 'furg', nombre: 'Furgones técnicos (Sonido/Arte/Vest.)', longitud: 6, cantidad: 0 },
  { id: 'carav', nombre: 'Caravana / Make-up', longitud: 8, cantidad: 0 },
  { id: 'prod', nombre: 'Producción / Ligeros', longitud: 5, cantidad: 0 },
];

export default function CalculadoraLogistica({
  onClose,
  localizaciones = [],
  proyectoNombre = null,
  productora = null,
}: {
  onClose?: () => void;
  localizaciones?: LocalizacionCalculadora[];
  proyectoNombre?: string | null;
  productora?: string | null;
}) {
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>(VEHICULOS_INICIALES);
  const [localizacionId, setLocalizacionId] = useState('');
  const [jornadas, setJornadas] = useState(1);
  const [categoria, setCategoria] = useState<CategoriaFiscal>(2);
  const [corte, setCorte] = useState<CorteCarril>('ninguno');
  const [documento, setDocumento] = useState<PestanaDocumento | null>(null);
  const localizacion = localizaciones.find((l) => l.id === localizacionId) ?? null;

  const actualizarCantidad = (id: string, delta: number) => {
    setVehiculos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, cantidad: Math.max(0, v.cantidad + delta) } : v))
    );
  };

  const metrosNetos = vehiculos.reduce((acc, v) => acc + v.longitud * v.cantidad, 0);
  const margenSeguridad = Math.round(metrosNetos * 0.15);
  const metrosTotales = metrosNetos + margenSeguridad;
  const plazasEquivalentes = Math.ceil(metrosTotales / 5);

  const tarifaMDia = TARIFA_M_DIA_EUR[categoria];
  const tasaBase = metrosTotales > 0 ? TASA_BASE_EXPEDIENTE_EUR : 0;
  const reservaAparcamiento = metrosTotales * tarifaMDia * jornadas;
  const suplementoCorte = metrosTotales > 0 ? SUPLEMENTO_CORTE_DIA_EUR[corte] * jornadas : 0;
  const totalEstimado = tasaBase + reservaAparcamiento + suplementoCorte;

  const alertas: Alerta[] = [];
  if (localizacion) {
    const hayGranAltura = vehiculos.some((v) => v.granAltura && v.cantidad > 0);
    if (hayGranAltura && localizacion.galiboCamionesM !== null && localizacion.galiboCamionesM < GALIBO_MINIMO_M) {
      alertas.push({
        nivel: 'roja',
        texto: `Restricción de altura: el gálibo de la localización es ${localizacion.galiboCamionesM} m y hay vehículos de gran altura (Camión Iluminación / Grip).`,
      });
    }
    if (localizacion.esZbedepCentro) {
      alertas.push({
        nivel: 'ambar',
        texto: 'ZBEDEP Centro: recuerda tramitar previamente las matrículas ante el Ayuntamiento de Madrid.',
      });
    }
    if (metrosTotales > RESERVA_SIN_BASE_M && !localizacion.espacioBaseProd) {
      alertas.push({
        nivel: 'info',
        texto: `La reserva supera ${RESERVA_SIN_BASE_M} m lineales y la localización no tiene base de producción: prever una base de producción externa.`,
      });
    }
  }
  const claseAlerta: Record<Alerta['nivel'], string> = {
    roja: 'bg-[#FBEDEA] border-[#EBC2B9] text-[#9A3B2C]',
    ambar: 'bg-[#FBF3E6] border-[#EBD3AE] text-[#8A5A1C]',
    info: 'bg-[#EEF3F6] border-[#C9D8E2] text-[#2F5872]',
  };

  const datosDocumento: DatosDocumento | null =
    localizacion && localizacion.latitud !== undefined && localizacion.longitud !== undefined
      ? {
          nombre: localizacion.nombre,
          direccion: localizacion.direccion,
          distrito: localizacion.distritoBarrio ?? '',
          municipio: localizacion.municipio ?? 'Madrid',
          latitud: localizacion.latitud,
          longitud: localizacion.longitud,
          zbedepCentro: localizacion.esZbedepCentro,
          galiboM: localizacion.galiboCamionesM,
          baseEnSet: localizacion.espacioBaseProd,
          vehiculos: vehiculos
            .filter((v) => v.cantidad > 0)
            .map((v) => ({ etiqueta: v.nombre, cantidad: v.cantidad, metrosUnidad: v.longitud })),
          metrosNetos,
          margenM: margenSeguridad,
          metrosTotales,
          categoriaFiscal: categoria,
          jornadas,
          corte,
          afeccion: 'calzada',
          proyecto: proyectoNombre ?? '',
          productora: productora ?? '',
        }
      : null;

  const catalogoBases = localizaciones.flatMap((l) =>
    l.latitud !== undefined && l.longitud !== undefined
      ? [{ id: l.id, nombre: l.nombre, direccion: l.direccion, latitud: l.latitud, longitud: l.longitud, espacioBaseProd: l.espacioBaseProd }]
      : [],
  );

  const imprimirDosier = () => {
    window.print();
  };

  return (
    <>
    {typeof document !== 'undefined' &&
      createPortal(
        <div className="locamad-calc-print" aria-hidden="true" style={{ fontFamily: 'Arial, Helvetica, sans-serif', padding: '8mm' }}>
          <div style={{ borderBottom: '2px solid #000', paddingBottom: 8, marginBottom: 16 }}>
            <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: 1 }}>LocaMAD</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>Ficha técnica · Calculadora Logística de Rodaje</div>
            <div style={{ fontSize: 11, marginTop: 2 }}>
              Reserva de vía pública según dotación técnica · {new Date().toLocaleDateString('es-ES')}
            </div>
          </div>
          {localizacion && (
            <div style={{ border: '1px solid #000', padding: 8, marginBottom: 16, fontSize: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Localización: {localizacion.nombre}</div>
              <div>Dirección: {localizacion.direccion}</div>
              <div>Distrito: {localizacion.distritoBarrio ?? '—'}</div>
              {alertas.length > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {alertas.map((a, i) => (
                    <li key={i}>{a.texto}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 20 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                <th style={{ padding: '6px 4px' }}>Vehículo</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Longitud / ud.</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Cantidad</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Metros</th>
              </tr>
            </thead>
            <tbody>
              {vehiculos.filter((v) => v.cantidad > 0).length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: '8px 4px' }}>Sin vehículos seleccionados.</td>
                </tr>
              )}
              {vehiculos
                .filter((v) => v.cantidad > 0)
                .map((v) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid #bbb' }}>
                    <td style={{ padding: '6px 4px' }}>{v.nombre}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.longitud} m</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.cantidad}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.longitud * v.cantidad} m</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <table style={{ width: '60%', marginLeft: 'auto', borderCollapse: 'collapse', fontSize: 13 }}>
            <tbody>
              <tr>
                <td style={{ padding: '4px' }}>Metros lineales netos</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{metrosNetos} m</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Margen de maniobra (+15%)</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{margenSeguridad} m</td>
              </tr>
              <tr style={{ borderTop: '2px solid #000', fontWeight: 700, fontSize: 15 }}>
                <td style={{ padding: '6px 4px' }}>Total reserva recomendada</td>
                <td style={{ padding: '6px 4px', textAlign: 'right' }}>{metrosTotales} m</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Equivalencia aproximada</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>~{plazasEquivalentes} plazas en línea</td>
              </tr>
            </tbody>
          </table>
          <table style={{ width: '60%', marginLeft: 'auto', borderCollapse: 'collapse', fontSize: 13, marginTop: 16 }}>
            <tbody>
              <tr>
                <td colSpan={2} style={{ padding: '4px', fontWeight: 700 }}>
                  Tasas municipales estimadas · {ETIQUETA_CATEGORIA[categoria]} · {jornadas} {jornadas === 1 ? 'jornada' : 'jornadas'}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Tasa base por expediente</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{formatearEuros(tasaBase)}</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>
                  Reserva de aparcamiento ({metrosTotales} m × {formatearEuros(tarifaMDia)}/m/día × {jornadas})
                </td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{formatearEuros(reservaAparcamiento)}</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Suplemento: {ETIQUETA_CORTE[corte]}</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{formatearEuros(suplementoCorte)}</td>
              </tr>
              <tr style={{ borderTop: '2px solid #000', fontWeight: 700, fontSize: 15 }}>
                <td style={{ padding: '6px 4px' }}>Presupuesto estimado</td>
                <td style={{ padding: '6px 4px', textAlign: 'right' }}>{formatearEuros(totalEstimado)}</td>
              </tr>
            </tbody>
          </table>
          <p style={{ marginTop: 8, fontSize: 10 }}>
            Estimación orientativa basada en tarifas de referencia; no sustituye la liquidación oficial del Ayuntamiento de Madrid.
          </p>
          {metrosTotales > 50 && (
            <p style={{ marginTop: 16, fontSize: 11 }}>
              Atención: supera los 50 metros lineales. Requiere tramitación con mayor antelación en el Ayuntamiento de Madrid.
            </p>
          )}
        </div>,
        document.body
      )}
    <div className="print:hidden bg-white text-[#1F2420] p-4 md:p-6 rounded-2xl border border-[#E7E5E0] max-w-2xl mx-auto shadow-2xl">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F0EEE9]">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-[#14362B] leading-tight">Calculadora Logística de Rodaje</h2>
          <p className="text-xs text-[#6B6962]">Reserva de vía pública según dotación técnica</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 print:hidden">
          <button
            onClick={imprimirDosier}
            type="button"
            className="bg-[#14362B] hover:bg-[#0E271F] text-white font-semibold px-4 py-2 rounded-full text-sm shadow-sm transition-colors cursor-pointer"
          >
            Exportar Dossier PDF
          </button>
          {onClose && (
            <button
              aria-label="Cerrar"
              onClick={onClose}
              type="button"
              className="w-9 h-9 rounded-full border border-[#E7E5E0] bg-white hover:bg-[#F8F8F6] text-[#6B6962] hover:text-[#14362B] flex items-center justify-center transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="py-2 space-y-2 border-b border-[#F0EEE9]">
        <label className="block text-xs text-[#6B6962]">
          Vincular a localización del catálogo - opcional
          <select
            value={localizacionId}
            onChange={(e) => {
              setLocalizacionId(e.target.value);
              const elegida = localizaciones.find((l) => l.id === e.target.value);
              if (elegida) setCategoria(categoriaFiscalPorDistrito(elegida));
            }}
            className="mt-1 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-2 text-sm text-[#1F2420] outline-none focus:border-[#14362B]"
          >
            <option value="">Sin vincular</option>
            {localizaciones.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        </label>
        {localizacion && (
          <div className="rounded-xl border border-[#E7E5E0] bg-[#F8F8F6] p-3 text-xs text-[#4A4842]">
            <p className="text-sm font-semibold text-[#1F2420]">{localizacion.nombre}</p>
            <p className="text-[#6B6962]">{localizacion.direccion}</p>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
              <span>Distrito: <span className="text-[#1F2420]">{localizacion.distritoBarrio ?? '—'}</span></span>
              <span>Gálibo máx.: <span className="text-[#1F2420]">{localizacion.galiboCamionesM !== null ? `${localizacion.galiboCamionesM} m` : '—'}</span></span>
              <span>Potencia: <span className="text-[#1F2420]">{localizacion.potenciaElectricaKw !== null ? `${localizacion.potenciaElectricaKw} kW` : '—'}</span></span>
              <span>Base de producción: <span className="text-[#1F2420]">{localizacion.espacioBaseProd ? 'Sí' : 'Sin base'}</span></span>
            </div>
          </div>
        )}
        {alertas.map((a, i) => (
          <div key={i} className={`p-2.5 border rounded-lg text-xs leading-relaxed ${claseAlerta[a.nivel]}`}>
            {a.nivel === 'roja' ? '⛔ ' : a.nivel === 'ambar' ? '⚠️ ' : 'ℹ️ '}
            {a.texto}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 py-2 border-b border-[#F0EEE9] print:hidden">
        <label className="block text-xs text-[#6B6962]">
          Número de jornadas de ocupación (días)
          <input
            type="number"
            min={1}
            max={60}
            value={jornadas}
            onChange={(e) => setJornadas(Math.min(60, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
            className="mt-1 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-2 text-sm text-[#1F2420] outline-none focus:border-[#14362B]"
          />
        </label>
        <label className="block text-xs text-[#6B6962]">
          Categoría fiscal de la calle
          <select
            value={categoria}
            onChange={(e) => setCategoria(Number(e.target.value) as CategoriaFiscal)}
            className="mt-1 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-2 text-sm text-[#1F2420] outline-none focus:border-[#14362B]"
          >
            {([1, 2, 3] as CategoriaFiscal[]).map((c) => (
              <option key={c} value={c}>
                {ETIQUETA_CATEGORIA[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 block text-xs text-[#6B6962]">
          Suplemento opcional por corte de carril
          <select
            value={corte}
            onChange={(e) => setCorte(e.target.value as CorteCarril)}
            className="mt-1 w-full rounded-lg border border-[#E7E5E0] bg-white px-2.5 py-2 text-sm text-[#1F2420] outline-none focus:border-[#14362B]"
          >
            {(Object.keys(ETIQUETA_CORTE) as CorteCarril[]).map((c) => (
              <option key={c} value={c}>
                {ETIQUETA_CORTE[c]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="divide-y divide-[#F0EEE9] my-2">
        {vehiculos.map((v) => (
          <div key={v.id} className="py-1.5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{v.nombre}</p>
              <p className="text-xs text-[#6B6962]">{v.longitud} m / unidad</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => actualizarCantidad(v.id, -1)}
                className="w-8 h-8 rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B] text-lg flex items-center justify-center font-bold"
              >
                -
              </button>
              <span className="w-5 text-center font-mono font-semibold">{v.cantidad}</span>
              <button
                type="button"
                onClick={() => actualizarCantidad(v.id, 1)}
                className="w-8 h-8 rounded-full border border-[#E7E5E0] bg-white text-[#14362B] hover:border-[#14362B] text-lg flex items-center justify-center font-bold"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-[#F8F8F6] p-4 rounded-xl border border-[#E7E5E0] space-y-1.5">
        <div className="flex justify-between text-sm text-[#6B6962]">
          <span>Metros lineales netos:</span>
          <span className="font-mono text-[#2B2F2A]">{metrosNetos} m</span>
        </div>
        <div className="flex justify-between text-sm text-[#6B6962]">
          <span>Margen maniobra (+15%):</span>
          <span className="font-mono text-[#2B2F2A]">{margenSeguridad} m</span>
        </div>
        <div className="flex justify-between text-base font-bold text-[#14362B] border-t border-[#F0EEE9] pt-2">
          <span>Total reserva recomendada:</span>
          <span className="font-mono">{metrosTotales} m</span>
        </div>
        <div className="flex justify-between text-xs text-[#6B6962]">
          <span>Equivalencia aproximada:</span>
          <span className="font-mono text-[#4A4842]">~{plazasEquivalentes} plazas en línea</span>
        </div>

        <div className="border-t border-[#F0EEE9] pt-1.5 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#A0784A]">
            Tasas municipales estimadas (orientativo)
          </p>
          <div className="flex justify-between text-xs text-[#6B6962]">
            <span>Tasa base por expediente:</span>
            <span className="font-mono text-[#2B2F2A]">{formatearEuros(tasaBase)}</span>
          </div>
          <div className="flex justify-between text-xs text-[#6B6962]">
            <span>
              Reserva de aparcamiento ({metrosTotales} m × {formatearEuros(tarifaMDia)} × {jornadas} d):
            </span>
            <span className="font-mono text-[#2B2F2A]">{formatearEuros(reservaAparcamiento)}</span>
          </div>
          <div className="flex justify-between text-xs text-[#6B6962]">
            <span>Suplemento por corte de carril:</span>
            <span className="font-mono text-[#2B2F2A]">{formatearEuros(suplementoCorte)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-[#14362B]">
            <span>Presupuesto estimado:</span>
            <span className="font-mono">{formatearEuros(totalEstimado)}</span>
          </div>
        </div>

        <div className="mt-2 border-t border-[#F0EEE9] pt-2 print:hidden">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#A0784A]">Documentación operativa</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {([
              ['aviso', 'Aviso Vecinos'],
              ['memoria', 'Memoria Técnica'],
              ['orden', 'Orden de Rodaje'],
            ] as const).map(([id, etiqueta]) => (
              <button
                key={id}
                type="button"
                disabled={!datosDocumento}
                onClick={() => setDocumento(id)}
                title={datosDocumento ? undefined : 'Vincula una localización del catálogo para generar el documento'}
                className="rounded-full border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs font-semibold text-[#14362B] hover:bg-[#F1F4F1] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {etiqueta}
              </button>
            ))}
          </div>
          {!datosDocumento && (
            <p className="mt-1 text-[10px] text-[#A0784A]">Vincula una localización para generar los documentos.</p>
          )}
        </div>

        {metrosTotales > 50 && (
          <div className="mt-2 p-2 bg-[#FBF3E6] border border-[#EBD3AE] rounded-lg text-[#8A5A1C] text-xs leading-relaxed">
            ⚠️ <strong>Atención:</strong> Supera los 50 metros lineales. Requiere tramitación con mayor antelación en el Ayuntamiento de Madrid al afectar a la movilidad urbana.
          </div>
        )}
      </div>
    </div>
    {documento && datosDocumento && (
      <DocumentacionOperativa
        catalogo={catalogoBases}
        datos={datosDocumento}
        onClose={() => setDocumento(null)}
        pestanaInicial={documento}
      />
    )}
    </>
  );
}